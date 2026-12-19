import { findCatalogEntry, formatCompactNumber, searchCatalogEntries } from './apexSync.js';
import { buildValueEmbed, buildWikiEmbed } from './autoAnswer.js';
import { buildAffordPage } from './slashCommands.js';
import { scrubReply, SlidingWindowLimiter } from './safety.js';

import { sendBotLog } from './logging.js';
import { getRemoteState, putRemoteState } from './remoteState.js';
import { scheduleBanTimer } from './pendingBans.js';
import { recordStat } from './statsCollector.js';

export const COMMAND_PREFIX = '!';

const cooldowns = new SlidingWindowLimiter(5000);
const QUERY_COMMANDS = new Set(['value', 'price', 'demand', 'scarcity', 'wiki', 'search', 'afford', 'top']);

export const PREFIX_COMMANDS_HELP = [
  `**${COMMAND_PREFIX}value <unit>** — live trade value (also ${COMMAND_PREFIX}price / ${COMMAND_PREFIX}demand / ${COMMAND_PREFIX}scarcity)`,
  `**${COMMAND_PREFIX}wiki <unit>** — WIKI stats and obtain methods`,
  `**${COMMAND_PREFIX}search <query>** — browse matching units and entries`,
  `**${COMMAND_PREFIX}top [count]** — highest valued units`,
  `**${COMMAND_PREFIX}afford <budget> [gems|coins]** — units inside your budget`,
  `**${COMMAND_PREFIX}rank [@user]** — level, XP progress, and server rank`,
  `**${COMMAND_PREFIX}leaderboard [count] [all|weekly|monthly]** — XP leaderboards`,
  `**${COMMAND_PREFIX}bot-status** — live sync and feature status`,
  `**${COMMAND_PREFIX}kick @user [reason]** — kick a member (moderators)`,
  `**${COMMAND_PREFIX}ban @user [duration] [reason]** — ban; duration like 10m/2h/7d auto-unbans (moderators)`,
  `**${COMMAND_PREFIX}warn @user [reason]** — record a warning (moderators)`,
  `**${COMMAND_PREFIX}warnings [@user]** — review recorded warnings (moderators)`,
  `**${COMMAND_PREFIX}help** — this list`,
];

export function parsePrefixCommand(content) {
  const text = String(content || '').trim();
  if (!text.startsWith(COMMAND_PREFIX)) return null;
  const body = text.slice(COMMAND_PREFIX.length).trim();
  if (!body) return null;
  const match = /^([a-zA-Z0-9_-]+)(?:\s+([\s\S]*))?$/.exec(body);
  if (!match) return null;
  return { command: match[1].toLowerCase(), args: String(match[2] || '').trim() };
}

function budgetToNumber(raw) {
  const cleaned = String(raw || '').replace(/[,.\s]/g, '');
  const match = /^(\d+(?:\.\d+)?)([kmbt]?)$/i.exec(cleaned);
  if (!match) return NaN;
  return Number(match[1]) * ({ k: 1e3, m: 1e6, b: 1e9, t: 1e12 }[match[2].toLowerCase()] || 1);
}

function rankEmbed(leveling, guildId, userId, displayName, settings) {
  const rank = leveling.getRank(guildId, userId, settings);
  if (!rank) return null;
  const size = 12;
  const filled = Math.round(rank.progress * size);
  const bar = `${'█'.repeat(filled)}${'░'.repeat(size - filled)}`;
  return {
    title: `${scrubReply(displayName, 70)} · Level ${rank.level}`,
    description: `${bar}\n**${rank.currentXp} / ${rank.neededXp} XP** to next level`,
    color: 0x8b5cf6,
    fields: [
      { name: 'Server Rank', value: `#${rank.rank}`, inline: true },
      { name: 'Total XP', value: rank.xp.toLocaleString(), inline: true },
      { name: 'Weekly XP', value: (rank.weekXp || 0).toLocaleString(), inline: true },
      { name: 'Messages', value: rank.messages.toLocaleString(), inline: true },
    ],
  };
}

/**
 * Handles `!` prefix commands (kept alongside slash commands). Returns
 * { handled, replied } — when handled is true the message was a known
 * command and the caller must not run auto-answer on it.
 */
const MOD_PERMISSION = { kick: 'KickMembers', ban: 'BanMembers', warn: 'ModerateMembers', warnings: 'ModerateMembers' };

function parseDurationMs(raw) {
  const match = /^(\d{1,4})([smhdw])$/i.exec(String(raw || '').trim());
  if (!match) return null;
  const unitMs = { s: 1000, m: 60_000, h: 3_600_000, d: 86_400_000, w: 604_800_000 }[match[2].toLowerCase()];
  const total = Number(match[1]) * unitMs;
  if (!Number.isFinite(total) || total <= 0 || total > 30 * 86_400_000) return null;
  return total;
}

async function resolveModerationTarget(message, rest) {
  const match = /^(?:<@!?(\d{17,20})>|(\d{17,20}))(?:\s+([\s\S]*))?$/.exec(String(rest || '').trim());
  if (!match) return null;
  const userId = match[1] || match[2];
  const tail = String(match[3] || '').trim();
  let member = message.mentions?.members?.first?.() || null;
  if (!member || String(member.id) !== userId) {
    member = await message.guild?.members?.fetch?.(userId).catch(() => null) || null;
  }
  return { userId, member, tail };
}

async function handleModerationCommand(command, args, { message, reply, sync, client, state }) {
  const stateStore = state || { get: getRemoteState, put: putRemoteState };
  const needed = MOD_PERMISSION[command];
  const perms = message.member?.permissions;
  if (typeof perms?.has !== 'function' || !perms.has(needed)) {
    await reply({ content: `You need the **${needed}** permission to use \`${COMMAND_PREFIX}${command}\`.` });
    return { handled: true, replied: true };
  }

  if (command === 'warnings') {
    const target = await resolveModerationTarget(message, args);
    if (!target) {
      await reply({ content: `Usage: \`${COMMAND_PREFIX}warnings @user\`` });
      return { handled: true, replied: true };
    }
    const all = (await stateStore.get('warns')) || {};
    const list = all[String(message.guild?.id || '')]?.[target.userId] || [];
    if (!list.length) {
      await reply({ content: `No warnings recorded for <@${target.userId}>.` });
      return { handled: true, replied: true };
    }
    const lines = list.slice(-15).map((warn, index) =>
      `#${index + 1} · <t:${Math.floor(Number(warn.ts || Date.now()) / 1000)}:f> · by <@${warn.by || 'unknown'}> · ${scrubReply(warn.reason || 'No reason', 120)}`);
    await reply({
      embeds: [{
        title: `⚠️ Warnings for ${target.userId}`,
        description: lines.join('\n'),
        color: 0xf97316,
        footer: { text: `${list.length} total warning(s)` },
      }],
    });
    return { handled: true, replied: true };
  }

  const target = await resolveModerationTarget(message, args);
  if (!target || !target.member) {
    const usage = command === 'ban' ? '@user [duration] [reason]' : '@user [reason]';
    await reply({ content: `Usage: \`${COMMAND_PREFIX}${command} ${usage}\`` });
    return { handled: true, replied: true };
  }
  const member = target.member;
  const tag = member.user?.tag || member.id;

  if (member.id === message.author?.id) {
    await reply({ content: 'You cannot use this command on yourself.' });
    return { handled: true, replied: true };
  }
  if (member.user?.bot || (client?.user?.id && member.id === client.user.id)) {
    await reply({ content: 'This action cannot be used on bots.' });
    return { handled: true, replied: true };
  }
  const myTop = message.member?.roles?.highest?.comparePositionTo?.(member?.roles?.highest);
  if (typeof myTop === 'number' && myTop <= 0) {
    await reply({ content: 'Your highest role must be above theirs to use this command.' });
    return { handled: true, replied: true };
  }

  let durationMs = null;
  let reasonText = target.tail;
  if (command === 'ban') {
    const parts = target.tail.split(/\s+/).filter(Boolean);
    if (parts[0]) {
      const parsed = parseDurationMs(parts[0]);
      if (parsed) {
        durationMs = parsed;
        reasonText = parts.slice(1).join(' ').trim();
      }
    }
  }
  const reason = scrubReply(reasonText || 'No reason provided', 400);

  if (command === 'kick') {
    await member.kick(reason);
    await reply({ content: `\u2705 Kicked **${tag}** — ${reason}` });
    await sendBotLog(client, sync?.config, {
      embeds: [{
        title: '\ud83d\udd28 Prefix Kick',
        color: 0xf97316,
        fields: [
          { name: 'Member', value: `${tag} (${member.id})`, inline: false },
          { name: 'By', value: message.author?.tag || 'Unknown', inline: true },
          { name: 'Reason', value: reason, inline: false },
        ],
      }],
    });
    return { handled: true, replied: true };
  }

  if (command === 'ban') {
    await member.ban({ reason });
    let unbanNote = '';
    if (durationMs) {
      const list = (await stateStore.get('pendingBans')) || [];
      const entry = {
        guildId: String(message.guild?.id || ''),
        userId: String(member.id),
        until: Date.now() + durationMs,
        reason,
        by: String(message.author?.id || ''),
      };
      const next = list.filter((ban) => !(ban.guildId === entry.guildId && ban.userId === entry.userId));
      next.push(entry);
      await stateStore.put('pendingBans', next);
      scheduleBanTimer(entry, {
        client,
        onDone: async (fired) => {
          const current = (await stateStore.get('pendingBans')) || [];
          await stateStore.put('pendingBans', current.filter((ban) => !(ban.guildId === fired.guildId && ban.userId === fired.userId && ban.until === fired.until)));
        },
      });
      unbanNote = ` Auto-unban <t:${Math.floor(entry.until / 1000)}:f>.`;
    }
    await reply({ content: `\u2705 Banned **${tag}** — ${reason}${unbanNote}` });
    await sendBotLog(client, sync?.config, {
      embeds: [{
        title: '\ud83d\udd28 Prefix Ban',
        color: 0xef4444,
        fields: [
          { name: 'Member', value: `${tag} (${member.id})`, inline: false },
          { name: 'By', value: message.author?.tag || 'Unknown', inline: true },
          { name: 'Duration', value: durationMs ? `<t:${Math.floor((Date.now() + durationMs) / 1000)}:f>` : 'Permanent', inline: true },
          { name: 'Reason', value: reason, inline: false },
        ],
      }],
    });
    return { handled: true, replied: true };
  }

  // warn
  const all = (await stateStore.get('warns')) || {};
  const guildId = String(message.guild?.id || '');
  const guildWarns = all[guildId] || {};
  const userWarns = Array.isArray(guildWarns[member.id]) ? guildWarns[member.id] : [];
  userWarns.push({ ts: Date.now(), by: String(message.author?.id || ''), reason });
  guildWarns[member.id] = userWarns;
  all[guildId] = guildWarns;
  await stateStore.put('warns', all);
  await reply({ content: `\u26a0\ufe0f Warned **${tag}** — ${reason}\nThey now have **${userWarns.length}** warning(s).` });
  await sendBotLog(client, sync?.config, {
    embeds: [{
      title: '\u26a0\ufe0f Prefix Warn',
      color: 0xeab308,
      fields: [
        { name: 'Member', value: `${tag} (${member.id})`, inline: false },
        { name: 'By', value: message.author?.tag || 'Unknown', inline: true },
        { name: 'Total warns', value: String(userWarns.length), inline: true },
        { name: 'Reason', value: reason, inline: false },
      ],
    }],
  });
  return { handled: true, replied: true };
}

export async function handlePrefixCommand(message, { sync, leveling, client, state } = {}) {
  const parsed = parsePrefixCommand(message?.content);
  if (!parsed) return { handled: false, replied: false };
  const { command, args } = parsed;
  const known = QUERY_COMMANDS.has(command) || ['rank', 'leaderboard', 'bot-status', 'help', 'commands', 'kick', 'ban', 'warn', 'warnings', 'giveaway'].includes(command);
  if (!known) return { handled: false, replied: false };

  const channelId = String(message.channelId || '');
  const cooldownMs = QUERY_COMMANDS.has(command) ? 10_000 : 3_000;
  const cooldownKey = `prefix:${command}:${channelId}:${message.author?.id || 'anon'}`;
  if (cooldowns.isCoolingDown(cooldownKey, cooldownMs)) return { handled: true, replied: false };

  const reply = async (payload) => {
    cooldowns.setCooldown(cooldownKey, cooldownMs);
    if (typeof message.reply === 'function') {
      await message.reply({ ...payload, allowedMentions: { parse: [], repliedUser: false } });
    }
    if (sync?.stats) sync.stats.answersSent += 1;
    if (typeof sync?.queueLog === 'function') {
      sync.queueLog({
        level: 'answer',
        category: 'prefix',
        userId: String(message.author?.id || ''),
        userTag: scrubReply(message.author?.tag || message.author?.username || '', 64),
        channelId,
        channelName: scrubReply(message.channel?.name || '', 64),
        action: `Prefix: ${command}`,
        detail: scrubReply(message.content || '', 160),
      });
    }
  };

  const siteBase = String(sync?.siteBaseUrl || '').replace(/\/+$/, '');
  const catalog = sync?.catalog;

  if (['value', 'price', 'demand', 'scarcity'].includes(command)) {
    if (!args) {
      await reply({ content: `Usage: \`${COMMAND_PREFIX}${command} <unit>\` — for example \`${COMMAND_PREFIX}${command} Nightmare\`.` });
      return { handled: true, replied: true };
    }
    const entry = findCatalogEntry(catalog, args);
    if (!entry || !entry.value) {
      await reply({ content: `No live trade value entry matched **${scrubReply(args, 80)}**. Try \`${COMMAND_PREFIX}search ${scrubReply(args, 40)}\` to browse matches.` });
      return { handled: true, replied: true };
    }
    await reply({ embeds: [buildValueEmbed(entry, siteBase, sync?.apexDbUrl)] });
    return { handled: true, replied: true };
  }

  if (command === 'wiki') {
    if (!args) {
      await reply({ content: `Usage: \`${COMMAND_PREFIX}wiki <unit>\` — for example \`${COMMAND_PREFIX}wiki Nightmare\`.` });
      return { handled: true, replied: true };
    }
    const entry = findCatalogEntry(catalog, args);
    if (!entry || (!entry.wiki && !entry.extra)) {
      await reply({ content: `No live WIKI entry matched **${scrubReply(args, 80)}**.` });
      return { handled: true, replied: true };
    }
    await reply({ embeds: [buildWikiEmbed(entry, siteBase, sync?.apexDbUrl)] });
    return { handled: true, replied: true };
  }

  if (command === 'search') {
    const results = searchCatalogEntries(catalog, args || 'ball', 10);
    if (!results.length) {
      await reply({ content: `No units or WIKI entries matched **${scrubReply(args, 80)}**.` });
      return { handled: true, replied: true };
    }
    const lines = results.map((item) => {
      const val = item.value ? ` · Value: **${formatCompactNumber(item.value.baseValue ?? item.value.base_value)}**` : '';
      return `• **${scrubReply(item.name, 70)}**${item.rarity ? ` (${scrubReply(item.rarity, 30)})` : ''}${val}`;
    });
    await reply({
      embeds: [{
        title: `🔍 Results for "${scrubReply(args, 60)}"`,
        description: lines.join('\n'),
        color: 0x38bdf8,
        footer: { text: `${catalog?.allEntries?.length || 0} indexed apex-db entries` },
      }],
    });
    return { handled: true, replied: true };
  }

  if (command === 'top') {
    const count = Math.min(20, Math.max(3, Number.parseInt(args, 10) || 10));
    const ranked = (catalog?.allEntries || [])
      .filter((entry) => {
        const num = Number(entry.value?.baseValue ?? entry.value?.base_value);
        return entry.kind === 'unit' && Number.isFinite(num) && num > 0;
      })
      .sort((a, b) => Number(b.value?.baseValue ?? b.value?.base_value) - Number(a.value?.baseValue ?? a.value?.base_value))
      .slice(0, count);
    if (!ranked.length) {
      await reply({ content: 'No numeric unit values are indexed yet.' });
      return { handled: true, replied: true };
    }
    const lines = ranked.map((entry, idx) => `**#${idx + 1}** ${scrubReply(entry.name, 60)} — **${formatCompactNumber(entry.value?.baseValue ?? entry.value?.base_value)}** (${scrubReply(entry.value?.demand || 'N/A', 24)})`);
    await reply({
      embeds: [{
        title: `🏆 Top ${ranked.length} Valued Units`,
        description: lines.join('\n'),
        color: 0xf59e0b,
        url: siteBase ? `${siteBase}/values` : undefined,
      }],
    });
    return { handled: true, replied: true };
  }

  if (command === 'afford') {
    const parts = args.split(/\s+/).filter(Boolean);
    const budget = budgetToNumber(parts[0]);
    if (!Number.isFinite(budget) || budget <= 0) {
      await reply({ content: `Usage: \`${COMMAND_PREFIX}afford <budget> [gems|coins]\` — for example \`${COMMAND_PREFIX}afford 20M gems\`.` });
      return { handled: true, replied: true };
    }
    const currency = String(parts[1] || '').toLowerCase() === 'coins' ? 'coins' : 'gems';
    await reply(buildAffordPage(sync, budget, currency, 0));
    return { handled: true, replied: true };
  }

  if (command === 'rank') {
    if (!leveling || sync?.config?.leveling?.enabled === false) {
      await reply({ content: 'The leveling system is currently disabled.' });
      return { handled: true, replied: true };
    }
    if (!leveling.loaded) {
      await reply({ content: 'Level data is still loading for this server.' });
      return { handled: true, replied: true };
    }
    const mention = args.match(/^<@!?(\d+)>$/);
    const targetId = mention ? mention[1] : (args.match(/^\d{17,22}$/) ? args : message.author.id);
    const member = await message.guild?.members?.fetch?.(targetId).catch(() => null);
    const embed = rankEmbed(leveling, message.guild.id, targetId, member?.displayName || member?.user?.username || targetId, sync?.config?.leveling);
    if (!embed) {
      await reply({ content: 'No level data found for that member.' });
      return { handled: true, replied: true };
    }
    await reply({ embeds: [embed] });
    return { handled: true, replied: true };
  }

  if (command === 'leaderboard') {
    if (!leveling || sync?.config?.leveling?.enabled === false) {
      await reply({ content: 'The leveling system is currently disabled.' });
      return { handled: true, replied: true };
    }
    if (!leveling.loaded) {
      await reply({ content: 'Level data is still loading for this server.' });
      return { handled: true, replied: true };
    }
    const parts = args.split(/\s+/).filter(Boolean);
    const periodArg = parts.find((part) => ['all', 'weekly', 'monthly'].includes(part.toLowerCase()));
    const countArg = parts.find((part) => /^\d+$/.test(part));
    const period = periodArg ? (periodArg.toLowerCase() === 'weekly' ? 'week' : periodArg.toLowerCase() === 'monthly' ? 'month' : 'all') : 'all';
    const count = Math.min(20, Math.max(3, Number.parseInt(countArg, 10) || 10));
    const top = leveling.getLeaderboard(message.guild.id, count, period, sync?.config?.leveling);
    if (!top.length) {
      await reply({ content: 'No one has earned XP yet.' });
      return { handled: true, replied: true };
    }
    const periodLabel = period === 'week' ? 'Weekly ' : period === 'month' ? 'Monthly ' : '';
    const lines = top.map((entry, index) => {
      const xpShown = period === 'all' ? entry.xp : entry.periodXp;
      return `**#${index + 1}** <@${entry.userId}> — Level **${entry.level}** · ${Number(xpShown || 0).toLocaleString()} XP`;
    });
    await reply({
      embeds: [{
        title: `🏆 ${periodLabel}Level Leaderboard`,
        description: lines.join('\n'),
        color: 0xf59e0b,
      }],
      allowedMentions: { parse: [] },
    });
    return { handled: true, replied: true };
  }

  if (command === 'bot-status') {
    const cfg = sync?.config || {};
    const status = sync?.configStatus || {};
    await reply({
      embeds: [{
        title: '🤖 APEX Gateway Bot Status',
        color: status.synced ? 0x34d399 : 0xf97316,
        fields: [
          { name: 'Indexed Entries', value: String(sync?.catalog?.allEntries?.length || 0), inline: true },
          { name: 'DB Version', value: `v${sync?.catalog?.version || 0}`, inline: true },
          { name: 'Values Synced', value: status.synced ? `Yes <t:${Math.floor(Date.parse(status.lastSyncAt || Date.now()) / 1000)}:R>` : `⚠️ ${status.error || 'not synced'}`, inline: true },
          { name: 'Automod', value: cfg.moderation?.enabled !== false ? 'Active' : 'Off', inline: true },
          { name: 'Honeypot', value: cfg.honeypot?.enabled ? 'Armed' : 'Off', inline: true },
          { name: 'Leveling', value: cfg.leveling?.enabled !== false ? `On (${cfg.leveling?.curve || 'linear'})` : 'Off', inline: true },
        ],
        footer: { text: `Prefix commands: ${COMMAND_PREFIX}help · Slash commands also available` },
      }],
    });
    return { handled: true, replied: true };
  }

  if (command === 'giveaway') {
    await reply({ content: 'Giveaways run from the slash command `/giveaway` - try `/giveaway create` or `/giveaway list`.' });
    return { handled: true, replied: true };
  }

  if (['kick', 'ban', 'warn', 'warnings'].includes(command)) {
    const outcome = await handleModerationCommand(command, args, { message, reply, sync, client, state });
    const statKey = command === 'kick' ? 'kicks' : command === 'ban' ? 'bans' : command === 'warn' ? 'warns' : null;
    if (statKey && outcome) recordStat(statKey);
    return outcome;
  }

  // help / commands
  await reply({
    embeds: [{
      title: '🧾 APEX Bot Commands',
      description: PREFIX_COMMANDS_HELP.map((line) => `• ${line}`).join('\n'),
      color: 0x38bdf8,
      footer: { text: 'Slash commands (/value, /wiki, /rank …) work too' },
    }],
  });
  return { handled: true, replied: true };
}
