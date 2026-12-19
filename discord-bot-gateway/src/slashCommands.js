import { sendBotLog } from './logging.js';
import {
  findCatalogEntry,
  formatCompactNumber,
  searchCatalogEntries,
} from './apexSync.js';
import { buildValueEmbed, buildWikiEmbed } from './autoAnswer.js';
import { scrubReply } from './safety.js';
import {
  initGiveaways,
  getGiveawayRuntime,
  getGiveawayManager,
  parseDuration,
  parseIdList as parseRoleIdList,
  parseBonusRoles,
  buildGiveawayEmbed,
  entryModeRow,
} from './giveaways.js';

export const SLASH_COMMANDS = [
  {
    name: 'value',
    description: 'Look up a live unit trade value, gems, coins, and demand from apex-db',
    options: [
      {
        name: 'unit',
        description: 'Unit name or slug (e.g. "Shiny Ball", "LMG", "CrusherBall")',
        type: 3, // STRING
        required: true,
        autocomplete: true,
      },
    ],
  },
  ...['price', 'demand', 'scarcity'].map((name) => ({
    name, description: `Look up a unit's ${name}`,
    options: [{ name: 'unit', description: 'Unit name or slug', type: 3, required: true, autocomplete: true }],
  })),
  {
    name: 'afford', description: 'Find units within your gem or coin budget',
    options: [
      { name: 'budget', description: 'Budget, for example 20M', type: 3, required: true },
      { name: 'currency', description: 'Currency (default: gems)', type: 3, required: false, choices: [{ name: 'Gems', value: 'gems' }, { name: 'Coins', value: 'coins' }] },
    ],
  },
  { name: 'purge', description: 'Delete recent messages (Manage Messages required)', default_member_permissions: '8192', dm_permission: false,
    options: [{ name: 'count', description: 'Number of messages (1–100)', type: 4, required: true, min_value: 1, max_value: 100 }] },
  { name: 'slowmode', description: 'Set channel slowmode (Manage Channels required)', default_member_permissions: '16', dm_permission: false,
    options: [{ name: 'seconds', description: 'Seconds between messages (0 disables)', type: 4, required: true, min_value: 0, max_value: 21600 }] },
  {
    name: 'wiki',
    description: 'Look up unit, map, item, or crate stats and obtain methods from the WIKI',
    options: [
      {
        name: 'entry',
        description: 'Unit, map, crate, or item name',
        type: 3,
        required: true,
        autocomplete: true,
      },
    ],
  },
  {
    name: 'search',
    description: 'Search units, rarities, items, crates, and maps in apex-db',
    options: [
      {
        name: 'query',
        description: 'Name, rarity, or unit role',
        type: 3,
        required: true,
      },
    ],
  },
  {
    name: 'top',
    description: 'Show the highest valued units in the live value database',
    options: [
      {
        name: 'count',
        description: 'How many units to display (default 10, max 20)',
        type: 4, // INTEGER
        required: false,
      },
    ],
  },
  {
    name: 'bot-status',
    description: 'Check live sync health and database coverage for APEX Bot',
  },
  {
    name: 'rank',
    description: 'Show a member’s level, XP, and server rank',
    options: [
      {
        name: 'member',
        description: 'The member to check, defaulting to you',
        type: 6,
        required: false,
      },
    ],
  },
  {
    name: 'leaderboard',
    description: 'Show the server level leaderboard',
    options: [
      {
        name: 'count',
        description: 'How many members to show, up to 20',
        type: 4,
        required: false,
      },
      {
        name: 'period',
        description: 'Which XP window to rank',
        type: 3,
        required: false,
        choices: [
          { name: 'All-time', value: 'all' },
          { name: 'This week', value: 'weekly' },
          { name: 'This month', value: 'monthly' },
        ],
      },
    ],
  },
  {
    name: 'rewards',
    description: 'List the configured level-up role rewards',
  },
  {
    name: 'xp',
    description: 'Add, remove, set, or reset a member’s XP (Manage Server required)',
    default_member_permissions: '32',
    dm_permission: false,
    options: [
      {
        name: 'action',
        description: 'What to do',
        type: 3,
        required: true,
        choices: [
          { name: 'Add XP', value: 'add' },
          { name: 'Remove XP', value: 'remove' },
          { name: 'Set XP', value: 'set' },
          { name: 'Reset XP', value: 'reset' },
        ],
      },
      {
        name: 'member',
        description: 'The member to adjust',
        type: 6,
        required: true,
      },
      {
        name: 'amount',
        description: 'XP amount (ignored for reset)',
        type: 4,
        required: false,
        min_value: 0,
      },
    ],
  },
  {
    name: 'giveaway',
    description: 'Run giveaways — create, end, reroll, delete, list',
    default_member_permissions: '8192',
    dm_permission: false,
    options: [
      { type: 1, name: 'create', description: 'Start a new giveaway', options: [
        { type: 3, name: 'prize', description: 'What the winners receive', required: true },
        { type: 3, name: 'duration', description: 'Length, e.g. 10m, 2h, 1d (30s-365d)', required: true },
        { type: 4, name: 'winners', description: 'How many winners (default 1)', required: false, min_value: 1, max_value: 100 },
        { type: 7, name: 'channel', description: 'Where to post it (default: this channel)', required: false, channel_types: [0] },
        { type: 3, name: 'description', description: 'Extra details in the embed', required: false },
        { type: 3, name: 'entry_mode', description: 'Button (default) or reaction entry', required: false, choices: [{ name: 'Button', value: 'button' }, { name: 'Reaction', value: 'reaction' }] },
        { type: 3, name: 'emoji', description: 'Entry emoji for reaction mode (default party popper)', required: false },
        { type: 3, name: 'required_roles', description: 'Roles required to enter (mentions or IDs, comma-separated)', required: false },
        { type: 3, name: 'excluded_roles', description: 'Roles blocked from entering', required: false },
        { type: 3, name: 'bonus_roles', description: 'Bonus entries - roleId:count, roleId:count', required: false },
        { type: 4, name: 'min_level', description: 'Minimum level to enter', required: false, min_value: 1 },
        { type: 4, name: 'claim_minutes', description: 'Claim window in minutes before auto-reroll; 0 = off', required: false, min_value: 0, max_value: 43200 },
        { type: 3, name: 'winner_roles', description: 'Roles given to winners (max 10)', required: false },
      ] },
      { type: 1, name: 'end', description: 'End a running giveaway now', options: [{ type: 3, name: 'message', description: 'Giveaway message ID, link, or giveaway ID', required: true }] },
      { type: 1, name: 'reroll', description: 'Pick new winners for an ended giveaway', options: [{ type: 3, name: 'message', description: 'Giveaway message ID, link, or giveaway ID', required: true }] },
      { type: 1, name: 'delete', description: 'Remove a giveaway message entirely', options: [{ type: 3, name: 'message', description: 'Giveaway message ID, link, or giveaway ID', required: true }] },
      { type: 1, name: 'list', description: 'List running giveaways', options: [] },
    ],
  },
];

export async function handleAutocomplete(interaction, sync) {
  const focused = interaction.options?.getFocused?.() || '';
  const matches = searchCatalogEntries(sync?.catalog, focused || 'ball', 20);
  await interaction.respond(
    matches.map((entry) => ({
      name: `${entry.name}${entry.rarity ? ` (${entry.rarity})` : ''}`.slice(0, 100),
      value: entry.slug.slice(0, 100),
    }))
  );
}

export function buildAffordPage(sync, budget, currency, requestedPage = 0) {
  const siteBase = sync?.siteBaseUrl || 'https://zenithvalues.github.io/Apex-Ball-TD-WIKI';
  const ranked = (sync?.catalog?.allEntries || []).filter((entry) => {
    const amount = Number(entry.value?.[currency]);
    return entry.kind === 'unit' && Number.isFinite(amount) && amount > 0 && amount <= budget;
  }).sort((a, b) => Number(b.value[currency]) - Number(a.value[currency]));
  const pageCount = Math.max(1, Math.ceil(ranked.length / 10));
  const page = Math.max(0, Math.min(pageCount - 1, requestedPage));
  const lines = ranked.slice(page * 10, page * 10 + 10).map((entry) => `• **${scrubReply(entry.name, 70)}** — ${formatCompactNumber(entry.value[currency])}`);
  return {
    embeds: [{ title: `Units within ${formatCompactNumber(budget)} ${currency}`, description: lines.join('\n') || 'No matching units found.', color: 0x38bdf8, url: `${siteBase}/values/afford`, footer: { text: `${ranked.length} matching units · Page ${page + 1} of ${pageCount}` } }],
    components: pageCount > 1 ? [{ type: 1, components: [
      { type: 2, style: 2, label: 'Previous', custom_id: `afford:${currency}:${budget}:${page - 1}`, disabled: page === 0 },
      { type: 2, style: 2, label: 'Next', custom_id: `afford:${currency}:${budget}:${page + 1}`, disabled: page >= pageCount - 1 },
    ] }] : [],
  };
}

export async function handleAffordButton(interaction, sync) {
  const match = /^afford:(gems|coins):([\d.e+]+):(-?\d+)$/i.exec(interaction.customId || '');
  if (!match) return false;
  const budget = Number(match[2]); const page = Number(match[3]);
  if (!Number.isFinite(budget) || budget <= 0 || !Number.isSafeInteger(page)) return false;
  await interaction.update(buildAffordPage(sync, budget, match[1].toLowerCase(), page));
  return true;
}

export async function handleSlashCommand(interaction, sync, leveling = null) {
  const siteBase = sync?.siteBaseUrl || 'https://zenithvalues.github.io/Apex-Ball-TD-WIKI';
  const name = interaction.commandName;

  if (name === 'giveaway') {
    initGiveaways({ client: interaction.client, leveling });
    const rt = getGiveawayRuntime();
    rt.logConfig = sync?.config || {};
    const manager = getGiveawayManager();
    const sub = interaction.options.getSubcommand();
    const canManage = Boolean(interaction.inGuild?.() && interaction.memberPermissions?.has('ManageMessages'));
    if (sub !== 'list' && !canManage) {
      await interaction.reply({ content: 'You need the Manage Messages permission to run this.', ephemeral: true });
      return;
    }
    try {
      if (sub === 'create') {
        const durationMs = parseDuration(interaction.options.getString('duration', true));
        if (!durationMs) {
          await interaction.reply({ content: 'Use a duration like 30s, 10m, 2h, or 1d (max 365d).', ephemeral: true });
          return;
        }
        const channel = interaction.options.getChannel('channel') || interaction.channel;
        const emojiRaw = String(interaction.options.getString('emoji') || '\ud83c\udf89');
        const emojiMatch = emojiRaw.match(/<a?:([A-Za-z0-9_]+):(\d{17,20})>/);
        const gw = await manager.create({
          guildId: interaction.guildId,
          channelId: channel.id,
          prize: interaction.options.getString('prize', true),
          description: interaction.options.getString('description') || '',
          winnerCount: interaction.options.getInteger('winners') || 1,
          hostId: interaction.user.id,
          hostTag: interaction.user.tag,
          guildName: interaction.guild?.name || '',
          durationMs,
          entryMode: interaction.options.getString('entry_mode') || 'button',
          emoji: emojiMatch ? emojiMatch[1] : emojiRaw,
          emojiId: emojiMatch ? emojiMatch[2] : null,
          requiredRoleIds: parseRoleIdList(interaction.options.getString('required_roles')),
          excludedRoleIds: parseRoleIdList(interaction.options.getString('excluded_roles')),
          bonusRoles: parseBonusRoles(interaction.options.getString('bonus_roles')),
          minLevel: interaction.options.getInteger('min_level') || 0,
          claimMinutes: interaction.options.getInteger('claim_minutes') || 0,
          winnerRoleIds: parseRoleIdList(interaction.options.getString('winner_roles')).slice(0, 10),
        });
        const sent = await channel.send({ embeds: [buildGiveawayEmbed(gw)], components: entryModeRow(gw), allowedMentions: { parse: [] } });
        await manager.attachMessage(gw, sent);
        manager.scheduleEnd(gw);
        await interaction.reply({ content: `\ud83c\udf89 Giveaway started in <#${channel.id}> - ID \`${gw.id}\``, ephemeral: true });
        return;
      }
      const rawKey = String(interaction.options.getString('message', true) || '');
      const key = (rawKey.match(/\d{17,20}/) || [])[0] || rawKey.trim();
      if (sub === 'end') {
        const result = await manager.endByKey(interaction.guildId, key);
        await interaction.reply({ content: result.ok ? `Giveaway \`${result.gw.id}\` ended.` : result.reason, ephemeral: true });
        return;
      }
      if (sub === 'reroll') {
        const result = await manager.reroll(interaction.guildId, key);
        const winnerList = result.ok ? (result.gw.winners || []).map((id) => `<@${id}>`).join(', ') || 'no valid entries' : '';
        await interaction.reply({ content: result.ok ? `Rerolled \`${key}\` - new winner(s): ${winnerList}` : result.reason, ephemeral: true, allowedMentions: { parse: [] } });
        return;
      }
      if (sub === 'delete') {
        const result = await manager.remove(interaction.guildId, key);
        await interaction.reply({ content: result.ok ? 'Giveaway removed.' : result.reason, ephemeral: true });
        return;
      }
      if (sub === 'list') {
        const active = await manager.list(interaction.guildId);
        const lines = active.map((gw) => `\u2022 \`${gw.id}\` **${gw.prize}** - <t:${Math.floor(gw.endsAt / 1000)}:R> in <#${gw.channelId}> (${gw.entrants.length} entries)`);
        await interaction.reply({
          embeds: [{
            title: 'Active giveaways',
            description: lines.length ? lines.join('\n') : 'No giveaways running. Use `/giveaway create`.',
            color: 0xf5c542,
          }],
          ephemeral: true,
        });
        return;
      }
    } catch (error) {
      await interaction.reply({ content: `Giveaway error: ${error.message}`, ephemeral: true }).catch(() => {});
    }
    return;
  }

  if (['value', 'price', 'demand', 'scarcity'].includes(name)) {
    const query = interaction.options.getString('unit', true);
    const entry = findCatalogEntry(sync?.catalog, query);
    if (!entry || !entry.value) {
      await interaction.reply({
        content: `No live trade value entry matched **${scrubReply(query, 80)}**. Try \`/search\` to browse matching units.`,
        ephemeral: true,
      });
      return;
    }
    await interaction.reply({ embeds: [buildValueEmbed(entry, siteBase)] });
    return;
  }

  if (name === 'afford') {
    const raw = interaction.options.getString('budget', true).replace(/[,\s]/g, '');
    const match = /^(\d+(?:\.\d+)?)([kmbt]?)$/i.exec(raw);
    const budget = match ? Number(match[1]) * ({ k: 1e3, m: 1e6, b: 1e9, t: 1e12 }[match[2].toLowerCase()] || 1) : NaN;
    if (!Number.isFinite(budget) || budget <= 0) {
      await interaction.reply({ content: 'Enter a positive budget, such as 20M.', ephemeral: true }); return;
    }
    const currency = interaction.options.getString('currency') === 'coins' ? 'coins' : 'gems';
    await interaction.reply(buildAffordPage(sync, budget, currency));
    return;
  }

  if (name === 'purge' || name === 'slowmode') {
    const permission = name === 'purge' ? 'ManageMessages' : 'ManageChannels';
    if (!interaction.inGuild?.() || !interaction.memberPermissions?.has(permission)) {
      await interaction.reply({ content: `You need ${permission} permission to use this command.`, ephemeral: true }); return;
    }
    const channel = interaction.channel;
    const amount = interaction.options.getInteger(name === 'purge' ? 'count' : 'seconds', true);
    if (!Number.isInteger(amount) || amount < (name === 'purge' ? 1 : 0) || amount > (name === 'purge' ? 100 : 21600)) {
      await interaction.reply({ content: 'Invalid amount.', ephemeral: true }); return;
    }
    if (name === 'purge' && typeof channel?.bulkDelete === 'function') {
      const deleted = await channel.bulkDelete(amount, true);
      await interaction.reply({ content: `Deleted ${deleted.size} recent messages. Messages older than 14 days cannot be bulk deleted.`, ephemeral: true });
    } else if (name === 'slowmode' && typeof channel?.setRateLimitPerUser === 'function') {
      await channel.setRateLimitPerUser(amount, `Requested by ${interaction.user.id}`);
      await interaction.reply({ content: `Slowmode set to ${amount} seconds.`, ephemeral: true });
    } else {
      await interaction.reply({ content: 'This channel does not support that action.', ephemeral: true }); return;
    }
    const logged = await sendBotLog(interaction.client, sync?.config, { content: `Moderation: /${name} by user ${interaction.user.id} in channel ${channel.id}; requested ${amount}.` });
    if (!logged) console.warn(`[APEX Bot] Could not send moderation log for /${name} by ${interaction.user.id} in ${channel.id}.`);
    return;
  }

  if (name === 'wiki') {
    const query = interaction.options.getString('entry', true);
    const entry = findCatalogEntry(sync?.catalog, query);
    if (!entry || (!entry.wiki && !entry.extra)) {
      await interaction.reply({
        content: `No live WIKI entry matched **${scrubReply(query, 80)}**. Try \`/search\` to find exact spellings.`,
        ephemeral: true,
      });
      return;
    }
    await interaction.reply({ embeds: [buildWikiEmbed(entry, siteBase)] });
    return;
  }

  if (name === 'search') {
    const query = interaction.options.getString('query', true);
    const results = searchCatalogEntries(sync?.catalog, query, 10);
    if (!results.length) {
      await interaction.reply({
        content: `No units or WIKI entries matched **${scrubReply(query, 80)}**.`,
        ephemeral: true,
      });
      return;
    }
    const lines = results.map((item) => {
      const val = item.value ? ` · Value: **${formatCompactNumber(item.value.baseValue ?? item.value.base_value)}**` : '';
      return `• **${scrubReply(item.name, 70)}**${item.rarity ? ` (${scrubReply(item.rarity, 30)})` : ''}${val}`;
    });
    await interaction.reply({
      embeds: [{
        title: `🔍 Results for "${scrubReply(query, 60)}"`,
        description: lines.join('\n'),
        color: 0x38bdf8,
        footer: { text: `${sync?.catalog?.allEntries?.length || 0} indexed apex-db entries` },
      }],
    });
    return;
  }

  if (name === 'top') {
    const count = Math.min(20, Math.max(3, interaction.options.getInteger('count') || 10));
    const ranked = (sync?.catalog?.allEntries || [])
      .filter((entry) => {
        const num = Number(entry.value?.baseValue ?? entry.value?.base_value);
        return Number.isFinite(num) && num > 0;
      })
      .sort((a, b) => Number(b.value?.baseValue ?? b.value?.base_value) - Number(a.value?.baseValue ?? a.value?.base_value))
      .slice(0, count);

    if (!ranked.length) {
      await interaction.reply({ content: 'No numeric unit values are indexed yet.', ephemeral: true });
      return;
    }
    const lines = ranked.map((entry, idx) => {
      const val = formatCompactNumber(entry.value?.baseValue ?? entry.value?.base_value);
      return `**#${idx + 1}** ${scrubReply(entry.name, 60)} — **${val}** (${scrubReply(entry.value?.demand || 'N/A', 24)})`;
    });
    await interaction.reply({
      embeds: [{
        title: `🏆 Top ${ranked.length} Valued Units`,
        description: lines.join('\n'),
        color: 0xf59e0b,
        url: `${siteBase}/values`,
      }],
    });
    return;
  }

  if (name === 'rank') {
    if (!leveling || sync?.config?.leveling?.enabled === false) {
      await interaction.reply({ content: 'The leveling system is currently disabled.', ephemeral: true });
      return;
    }
    if (!leveling.loaded) {
      await interaction.reply({ content: 'Level data is still loading for this server.', ephemeral: true });
      return;
    }
    const targetUser = interaction.options.getUser('member') || interaction.user;
    await leveling.rankReply(interaction, targetUser.id, sync?.config?.leveling);
    return;
  }

  if (name === 'rewards') {
    const settings = sync?.config?.leveling || {};
    const rewards = (Array.isArray(settings.roleRewards) ? settings.roleRewards : [])
      .filter((reward) => reward?.roleId)
      .sort((a, b) => Number(a.level) - Number(b.level));
    if (!rewards.length) {
      await interaction.reply({ content: 'No level-up role rewards are configured yet. Add them in the Admin Panel → Bot Dashboard → Server Systems.', ephemeral: true });
      return;
    }
    const lines = rewards.map((reward) => `Level **${Number(reward.level)}** → <@&${reward.roleId}>${settings.stackRoleRewards === true ? '' : ' *(highest earned stays)*'}`);
    await interaction.reply({
      embeds: [{
        title: '🎁 Level-Up Role Rewards',
        description: lines.join('\n').slice(0, 4000),
        color: 0x8b5cf6,
        footer: { text: settings.stackRoleRewards === true ? 'Stacking: ON — all earned rewards are kept' : 'Stacking: OFF — only the highest earned reward is kept' },
      }],
      allowedMentions: { parse: [] },
    });
    return;
  }

  if (name === 'xp') {
    if (!interaction.inGuild?.() || !interaction.memberPermissions?.has('ManageGuild')) {
      await interaction.reply({ content: 'You need Manage Server permission to use this command.', ephemeral: true });
      return;
    }
    if (!leveling || sync?.config?.leveling?.enabled === false) {
      await interaction.reply({ content: 'The leveling system is currently disabled.', ephemeral: true });
      return;
    }
    if (!leveling.loaded) {
      await interaction.reply({ content: 'Level data is still loading for this server.', ephemeral: true });
      return;
    }
    const action = interaction.options.getString('action', true);
    const target = interaction.options.getUser('member', true);
    const amount = interaction.options.getInteger('amount') ?? 0;
    const result = await leveling.adminAdjustXp(interaction.guildId, target.id, action, amount);
    if (!result) {
      await interaction.reply({ content: 'That XP adjustment could not be applied.', ephemeral: true });
      return;
    }
    await interaction.reply({
      content: `✅ \`${action}\` for <@${target.id}>: **${result.previousXp.toLocaleString()} → ${result.xp.toLocaleString()} XP** (level ${result.level}).`,
      ephemeral: true,
      allowedMentions: { parse: [] },
    });
    return;
  }

  if (name === 'leaderboard') {
    if (!leveling || sync?.config?.leveling?.enabled === false) {
      await interaction.reply({ content: 'The leveling system is currently disabled.', ephemeral: true });
      return;
    }
    if (!leveling.loaded) {
      await interaction.reply({ content: 'Level data is still loading for this server.', ephemeral: true });
      return;
    }
    const count = Math.min(20, Math.max(3, interaction.options.getInteger('count') || 10));
    const periodArg = interaction.options.getString('period') || 'all';
    const period = periodArg === 'weekly' ? 'week' : periodArg === 'monthly' ? 'month' : 'all';
    const top = leveling.getLeaderboard(interaction.guildId, count, period, sync?.config?.leveling);
    if (!top.length) {
      await interaction.reply({ content: 'No one has earned XP yet.', ephemeral: true });
      return;
    }
    const lines = top.map((entry, index) => {
      const xpShown = period === 'all' ? entry.xp : entry.periodXp;
      return `**#${index + 1}** <@${entry.userId}> — Level **${entry.level}** · ${Number(xpShown || 0).toLocaleString()} XP`;
    });
    const periodLabel = period === 'week' ? 'Weekly ' : period === 'month' ? 'Monthly ' : '';
    await interaction.reply({
      embeds: [{ title: `🏆 ${periodLabel}Level Leaderboard`, description: lines.join('\n'), color: 0xf59e0b }],
      allowedMentions: { parse: [] },
    });
    return;
  }

  if (name === 'bot-status') {
    const cfg = sync?.config || {};
    const status = sync?.configStatus || {};
    const me = interaction.guild?.members?.me;
    const perms = me?.permissions;
    const hasPerm = (name) => { try { return Boolean(perms?.has?.(name)); } catch { return false; } };
    const missingPerms = ['ManageMessages', 'ModerateMembers', 'ManageRoles'].filter((perm) => !hasPerm(perm));
    const fetchedAt = sync?.bundleFetchedAt ? `<t:${Math.floor(sync.bundleFetchedAt / 1000)}:R>` : 'not yet';
    await interaction.reply({
      ephemeral: true,
      embeds: [{
        title: '🤖 APEX Gateway Bot Status',
        color: status.synced ? 0x34d399 : 0xf97316,
        fields: [
          { name: 'Indexed Entries', value: String(sync?.catalog?.allEntries?.length || 0), inline: true },
          { name: 'DB Version', value: `v${sync?.catalog?.version || 0}`, inline: true },
          { name: 'Values Bundle', value: fetchedAt, inline: true },
          { name: 'Dashboard Config', value: status.synced ? 'Synced' : `⚠️ ${status.error || 'not synced'}`, inline: true },
          { name: 'Honeypot', value: cfg.honeypot?.enabled ? `Armed (<#${cfg.honeypot.channelId}>)` : 'Off', inline: true },
          { name: 'Automod', value: cfg.moderation?.enabled !== false ? `Active (mild ${cfg.moderation?.mildTimeoutMinutes ?? 0}m / standard ${cfg.moderation?.timeoutMinutes ?? 10}m / severe ${cfg.moderation?.severeTimeoutMinutes ?? 1440}m)` : 'Off', inline: false },
          { name: 'Leveling', value: cfg.leveling?.enabled !== false ? `On · ${cfg.leveling?.curve || 'linear'} ×${cfg.leveling?.curveMultiplier ?? 1} · rewards ${(cfg.leveling?.roleRewards || []).length}` : 'Off', inline: true },
          { name: 'Bot Permissions', value: missingPerms.length ? `⚠️ Missing ${missingPerms.join(', ')}` : 'All key permissions present', inline: false },
        ],
        footer: { text: 'Prefix commands work too — type !help' },
      }],
    });
  }
}
