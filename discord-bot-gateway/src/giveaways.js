// Giveaway system — Giveaway Boat Tier-2 style: button or reaction entries,
// role/level requirements, bonus entries, weighted winners, optional claim
// window with auto-reroll, winner roles, DMs and a log channel. State lives in
// the worker KV bucket `giveaways` so running giveaways survive restarts.
import { ActionRowBuilder, ButtonBuilder, ButtonStyle } from 'discord.js';
import { getRemoteState, putRemoteState } from './remoteState.js';
import { sendBotLog } from './logging.js';
import { getLevelProgress } from './leveling.js';
import { scrubReply } from './safety.js';

const MAX_CHUNK_MS = 20 * 24 * 60 * 60 * 1000;
const MAX_POOL = 1000;
const DEFAULT_EMOJI = '🎉';

let runtime = null;

export function initGiveaways({ client = null, leveling = null, logger = console, stateStore = null } = {}) {
  runtime = {
    client: client || runtime?.client || null,
    leveling: leveling || runtime?.leveling || null,
    logger: logger || runtime?.logger || console,
    stateStore: stateStore || runtime?.stateStore || { get: getRemoteState, put: putRemoteState },
    logConfig: runtime?.logConfig || {},
    timers: runtime?.timers || new Set(),
  };
  return runtime;
}

export function getGiveawayRuntime() {
  return runtime;
}

function ensureRuntime(client = null, leveling = null) {
  if (!runtime) initGiveaways({ client, leveling });
  else {
    if (client) runtime.client = client;
    if (leveling) runtime.leveling = leveling;
  }
  return runtime;
}

export function parseDuration(input) {
  const match = /^(\d{1,4})([smhdw])$/i.exec(String(input || '').trim());
  if (!match) return null;
  const unitMs = { s: 1000, m: 60_000, h: 3_600_000, d: 86_400_000, w: 604_800_000 }[match[2].toLowerCase()];
  const total = Number(match[1]) * unitMs;
  if (!Number.isFinite(total) || total < 30_000 || total > 365 * 86_400_000) return null;
  return total;
}

export function parseIdList(raw) {
  return [...new Set(String(raw || '')
    .split(/[\s,]+/)
    .map((token) => (token.match(/\d{17,20}/) || [])[0])
    .filter(Boolean))];
}

export function parseBonusRoles(raw) {
  const out = [];
  for (const pair of String(raw || '').split(/[\s,]+/).filter(Boolean)) {
    const [idRaw, countRaw] = pair.split(/[:=]/);
    const roleId = (String(idRaw).match(/\d{17,20}/) || [])[0];
    const entries = Math.min(250, Math.max(1, Number(countRaw) || 1));
    if (roleId) out.push({ roleId, entries });
  }
  return out;
}

function parseWinnerRoles(raw) {
  return parseIdList(raw).slice(0, 10);
}

function shortId() {
  return Math.random().toString(36).slice(2, 8);
}

async function loadState() {
  const value = await runtime.stateStore.get('giveaways');
  const state = value && typeof value === 'object' ? value : {};
  if (!Array.isArray(state.active)) state.active = [];
  if (!Array.isArray(state.ended)) state.ended = [];
  if (!state.settings || typeof state.settings !== 'object') state.settings = {};
  return state;
}

async function saveState(state) {
  state.ended = state.ended.slice(0, 50);
  return runtime.stateStore.put('giveaways', state);
}

function findActive(state, guildId, key) {
  return state.active.find((gw) =>
    gw.guildId === String(guildId) && (gw.id === key || gw.messageId === key)) || null;
}

function findEnded(state, guildId, key) {
  return state.ended.find((gw) =>
    gw.guildId === String(guildId) && (gw.id === key || gw.messageId === key)) || null;
}

export function entryModeRow(gw) {
  if (gw.entryMode === 'reaction') return [];
  const button = new ButtonBuilder()
    .setCustomId(`gw:enter:${gw.id}`)
    .setLabel(`Enter · ${gw.entrants.length}`)
    .setEmoji(gw.emoji && gw.emoji.length <= 4 ? gw.emoji : DEFAULT_EMOJI)
    .setStyle(ButtonStyle.Primary);
  return [new ActionRowBuilder().addComponents(button)];
}

export function buildGiveawayEmbed(gw, { ended = false } = {}) {
  const fields = [];
  fields.push({
    name: ended ? 'Ended' : 'Ends in',
    value: ended
      ? `<t:${Math.floor(gw.endsAt / 1000)}:f>`
      : `<t:${Math.floor(gw.endsAt / 1000)}:R>`,
    inline: true,
  });
  fields.push({ name: 'Winners', value: String(gw.winnerCount), inline: true });
  fields.push({ name: 'Entries', value: String(gw.entrants.length), inline: true });
  if (gw.hostTag) fields.push({ name: 'Hosted by', value: scrubReply(gw.hostTag, 100), inline: true });
  const requirements = [];
  if (gw.requiredRoleIds?.length) requirements.push(`Requires: ${gw.requiredRoleIds.map((id) => `<@&${id}>`).join(', ')}`);
  if (gw.excludedRoleIds?.length) requirements.push(`Excluded: ${gw.excludedRoleIds.map((id) => `<@&${id}>`).join(', ')}`);
  if (gw.minLevel) requirements.push(`Minimum level: ${gw.minLevel}`);
  if (gw.bonusRoles?.length) requirements.push(`Bonus entries: ${gw.bonusRoles.map((b) => `<@&${b.roleId}> ×${b.entries}`).join(', ')}`);
  if (requirements.length) fields.push({ name: 'Requirements', value: requirements.join('\n').slice(0, 1024), inline: false });
  if (ended && gw.winners?.length) {
    fields.push({ name: 'Winner(s)', value: gw.winners.map((id) => `<@${id}>`).join(', '), inline: false });
  }
  const embed = {
    title: `${ended ? '🎉 Ended' : '🎉 Giveaway'}: ${scrubReply(gw.prize, 200)}`,
    description: gw.description ? scrubReply(gw.description, 400) : undefined,
    color: ended ? 0x9ca3af : (Number.isFinite(gw.color) ? gw.color : 0xf5c542),
    fields,
    footer: {
      text: ended
        ? `Giveaway ${gw.id}${gw.claimMinutes ? ' · claim window open' : ''}`
        : `Giveaway ${gw.id} · ${gw.entryMode === 'reaction' ? `react ${gw.emoji || DEFAULT_EMOJI} to enter` : 'use the Enter button'}`,
    },
    timestamp: new Date(gw.createdAt || Date.now()).toISOString(),
  };
  if (ended && gw.claimMinutes && gw.claimEndsAt) {
    embed.footer.text = `Giveaway ${gw.id} · claim by <t:${Math.floor(gw.claimEndsAt / 1000)}:R>`;
  }
  return embed;
}

function claimRow(gw) {
  if (!gw.claimMinutes || !gw.winners?.length || gw.winners.length > 5) return [];
  const buttons = gw.winners.map((userId) =>
    new ButtonBuilder()
      .setCustomId(`gw:claim:${gw.id}:${userId}`)
      .setLabel('Claim prize')
      .setStyle(ButtonStyle.Success));
  return [new ActionRowBuilder().addComponents(buttons)];
}

async function resolveMember(guildId, userId) {
  const guild = await runtime.client?.guilds?.fetch?.(guildId).catch(() => null);
  if (!guild) return null;
  return guild.members?.fetch?.(userId).catch(() => null) || null;
}

export async function checkRequirements(gw, member) {
  if (!member) return { ok: false, reason: 'I could not read your roles — try again in a moment.' };
  const cache = member?.roles?.cache;
  const hasRole = (id) => (typeof cache?.has === 'function' ? cache.has(id) : false);
  if (gw.excludedRoleIds?.some((id) => hasRole(id))) return { ok: false, reason: 'Your roles are excluded from this giveaway.' };
  if (gw.requiredRoleIds?.length && !gw.requiredRoleIds.some((id) => hasRole(id))) {
    return { ok: false, reason: `You need one of: ${gw.requiredRoleIds.map((id) => `<@&${id}>`).join(', ')}` };
  }
  if (gw.minLevel && runtime.leveling) {
    const record = runtime.leveling.getRecord?.(gw.guildId, member.id);
    const xp = record ? Math.max(0, Number(record.xp) || 0) : 0;
    const progress = getLevelProgress(xp, runtime.leveling.activeSettings || {});
    if (Number(progress.level || 0) < gw.minLevel) {
      return { ok: false, reason: `You need level ${gw.minLevel}+ to enter.` };
    }
  }
  return { ok: true };
}

export function entrantEntries(gw, member) {
  let entries = 1;
  for (const bonus of gw.bonusRoles || []) {
    const roleIds = member?.roles?.cache?.keys?.() || [];
    const held = [...roleIds].includes(bonus.roleId) || member?.roles?.cache?.has?.(bonus.roleId);
    if (held) entries += Number(bonus.entries) || 1;
  }
  return Math.min(entries, 1000);
}

export function pickWinners(gw, count, rng = Math.random) {
  const pool = [];
  for (const entrant of gw.entrants || []) {
    const weight = Math.max(1, Math.min(1000, Number(entrant.entries) || 1));
    for (let i = 0; i < weight && pool.length < MAX_POOL; i += 1) pool.push(entrant.userId);
  }
  const winners = [];
  const seen = new Set();
  let guard = 0;
  while (winners.length < Math.min(count, gw.entrants?.length || 0) && guard < MAX_POOL * 4) {
    guard += 1;
    if (!pool.length) break;
    const pick = pool[Math.floor(rng() * pool.length)];
    if (pick && !seen.has(pick)) {
      seen.add(pick);
      winners.push(pick);
    }
  }
  return winners;
}

function scheduleTimer(gw, fire, delayMs) {
  const wait = Math.max(0, Math.min(delayMs, MAX_CHUNK_MS));
  const timer = setTimeout(async () => {
    runtime.timers.delete(timer);
    if (Date.now() + wait < gw.endsAt && delayMs > MAX_CHUNK_MS) {
      scheduleTimer(gw, fire, gw.endsAt - Date.now());
      return;
    }
    try {
      await fire();
    } catch (error) {
      runtime.logger.warn?.(`[APEX Bot] Giveaway timer failed (${gw.id}): ${error.message}`);
    }
  }, wait);
  timer.unref?.();
  runtime.timers.add(timer);
  return timer;
}

async function announceEnd(gw, { rerolled = false } = {}) {
  const guild = await runtime.client?.guilds?.fetch?.(gw.guildId).catch(() => null);
  const channel = await guild?.channels?.fetch?.(gw.channelId).catch(() => null);
  if (!channel?.send) return;
  const winnersText = gw.winners?.length ? gw.winners.map((id) => `<@${id}>`).join(', ') : 'No valid entries';
  const rows = claimRow(gw);
  await channel.send({
    content: `${gw.emoji || DEFAULT_EMOJI} **${rerolled ? 'Reroll — ' : ''}Giveaway ended!** Prize: **${scrubReply(gw.prize, 150)}** — winners: ${winnersText}`,
    components: rows,
    allowedMentions: { parse: [] },
  }).catch(() => {});
}

async function dmWinners(gw, { rerolled = false } = {}) {
  for (const userId of gw.winners || []) {
    const user = await runtime.client?.users?.fetch?.(userId).catch(() => null);
    if (!user?.send) continue;
    await user.send({
      content: `${rerolled ? 'Rerolled — ' : ''}🎉 You won **${scrubReply(gw.prize, 150)}** in **${scrubReply(gw.guildName || 'the server', 80)}**!${gw.claimMinutes ? ' Claim in the giveaway channel.' : ''}`,
    }).catch(() => {});
  }
  if (gw.hostId) {
    const host = await runtime.client?.users?.fetch?.(gw.hostId).catch(() => null);
    if (host?.send) {
      await host.send(`🎉 Your giveaway **${scrubReply(gw.prize, 150)}** ended with ${gw.winners?.length || 0} winner(s).`).catch(() => {});
    }
  }
}

async function grantWinnerRoles(guild, gw) {
  if (!gw.winnerRoleIds?.length || !gw.winners?.length) return;
  for (const userId of gw.winners) {
    const member = await guild?.members?.fetch?.(userId).catch(() => null);
    if (!member?.roles?.add) continue;
    for (const roleId of gw.winnerRoleIds) {
      await member.roles.add(roleId, 'Giveaway win').catch(() => {});
    }
  }
}

async function giveAwayLog(gw, title, color, extra = []) {
  await sendBotLog(runtime.client, runtime.logConfig || {}, {
    embeds: [{
      title,
      color,
      fields: [
        { name: 'Prize', value: scrubReply(gw.prize, 200), inline: true },
        { name: 'Winners', value: gw.winners?.length ? gw.winners.map((id) => `<@${id}>`).join(', ') : '—', inline: false },
        ...extra,
      ],
    }],
  }).catch(() => {});
}

export class GiveawayManager {
  constructor(rt) {
    this.rt = rt;
  }

  async restore() {
    const state = await loadState();
    for (const gw of state.active) {
      this.scheduleEnd(gw, { silent: true });
      if (gw.claimEndsAt && gw.claimEndsAt > Date.now()) {
        scheduleTimer({ ...gw, endsAt: gw.claimEndsAt }, async () => this.finishClaim(await loadState(), gw.id), gw.claimEndsAt - Date.now());
      }
    }
    if (state.active.length) runtime.logger.info?.(`[APEX Bot] Restored ${state.active.length} running giveaway(s).`);
    return state.active.length;
  }

  async create(data) {
    const state = await loadState();
    const gw = {
      id: shortId(),
      guildId: String(data.guildId),
      channelId: String(data.channelId),
      messageId: '',
      prize: scrubReply(String(data.prize || '').trim(), 250),
      description: data.description ? scrubReply(String(data.description), 400) : '',
      winnerCount: Math.min(100, Math.max(1, Number(data.winnerCount) || 1)),
      hostId: String(data.hostId || ''),
      hostTag: String(data.hostTag || ''),
      guildName: String(data.guildName || ''),
      endsAt: Date.now() + Number(data.durationMs),
      entryMode: data.entryMode === 'reaction' ? 'reaction' : 'button',
      emoji: String(data.emoji || DEFAULT_EMOJI).slice(0, 64) || DEFAULT_EMOJI,
      emojiId: data.emojiId || null,
      requiredRoleIds: data.requiredRoleIds || [],
      excludedRoleIds: data.excludedRoleIds || [],
      bonusRoles: data.bonusRoles || [],
      minLevel: Math.max(0, Number(data.minLevel) || 0),
      winnerRoleIds: data.winnerRoleIds || [],
      claimMinutes: Math.max(0, Math.min(43_200, Number(data.claimMinutes) || 0)),
      color: Number.isFinite(data.color) ? data.color : 0xf5c542,
      entrants: [],
      winners: [],
      claimed: [],
      claimRounds: 0,
      createdAt: Date.now(),
    };
    if (!gw.prize) throw new Error('A prize is required.');
    state.active.push(gw);
    await saveState(state);
    return gw;
  }

  async attachMessage(gw, message) {
    gw.messageId = String(message.id);
    const state = await loadState();
    const stored = findActive(state, gw.guildId, gw.id);
    if (stored) stored.messageId = gw.messageId;
    await saveState(state);
  }

  async enter(guildId, key, member) {
    const state = await loadState();
    const gw = findActive(state, guildId, key);
    if (!gw) return { ok: false, reason: 'That giveaway is not running.' };
    if (gw.endsAt <= Date.now()) return { ok: false, reason: 'That giveaway already ended.' };
    if (gw.entrants.some((e) => e.userId === member.id)) return { ok: false, reason: 'You are already entered!' };
    const check = await checkRequirements(gw, member);
    if (!check.ok) return { ok: false, reason: check.reason };
    gw.entrants.push({ userId: member.id, entries: entrantEntries(gw, member) });
    await saveState(state);
    return { ok: true, gw, entries: gw.entrants[gw.entrants.length - 1].entries };
  }

  async leave(guildId, key, userId) {
    const state = await loadState();
    const gw = findActive(state, guildId, key);
    if (!gw) return { ok: false };
    const before = gw.entrants.length;
    gw.entrants = gw.entrants.filter((e) => e.userId !== userId);
    if (gw.entrants.length === before) return { ok: false };
    await saveState(state);
    return { ok: true, gw };
  }

  async refreshMessage(gw) {
    if (!gw.messageId || !runtime.client) return;
    const guild = await runtime.client.guilds?.fetch?.(gw.guildId).catch(() => null);
    const channel = await guild?.channels?.fetch?.(gw.channelId).catch(() => null);
    const message = await channel?.messages?.fetch?.(gw.messageId).catch(() => null);
    if (!message?.edit) return;
    await message.edit({
      embeds: [buildGiveawayEmbed(gw)],
      components: entryModeRow(gw),
    }).catch(() => {});
  }

  scheduleEnd(gw, opts = {}) {
    const remaining = Number(gw.endsAt) - Date.now();
    return scheduleTimer(gw, async () => {
      const fresh = await loadState();
      await this.end(fresh, gw.id, opts);
    }, remaining <= 0 ? 1_000 : remaining);
  }

  async endByKey(guildId, key, opts = {}) {
    const state = await loadState();
    const gw = state.active.find((g) => g.guildId === String(guildId) && (g.id === key || g.messageId === key));
    if (!gw) return { ok: false, reason: 'Giveaway not found (or it already ended).' };
    return this.end(state, gw.id, opts);
  }

  async end(state, key, { silent = false } = {}) {
    const gw = state.active.find((g) => g.id === key || g.messageId === key);
    if (!gw) return { ok: false, reason: 'Giveaway not found.' };
    gw.winners = pickWinners(gw, gw.winnerCount);
    gw.endedAt = Date.now();
    if (gw.claimMinutes && gw.winners.length) {
      gw.claimEndsAt = Date.now() + gw.claimMinutes * 60_000;
      gw.claimRounds = 1;
      scheduleTimer({ ...gw, endsAt: gw.claimEndsAt }, async () => this.finishClaim(await loadState(), gw.id), gw.claimEndsAt - Date.now());
    }
    state.active = state.active.filter((g) => g !== gw);
    state.ended.unshift(gw);
    await saveState(state);

    const guild = await runtime.client?.guilds?.fetch?.(gw.guildId).catch(() => null);
    if (gw.messageId) {
      const channel = await guild?.channels?.fetch?.(gw.channelId).catch(() => null);
      const message = await channel?.messages?.fetch?.(gw.messageId).catch(() => null);
      if (message?.edit) {
        await message.edit({
          embeds: [buildGiveawayEmbed(gw, { ended: true })],
          components: claimRow(gw),
        }).catch(() => {});
      }
    }
    await grantWinnerRoles(guild, gw);
    if (!silent) {
      await announceEnd(gw);
      await dmWinners(gw);
      await giveAwayLog(gw, '🎉 Giveaway ended', 0xf5c542);
    } else if (gw.winners.length) {
      await announceEnd(gw);
      await dmWinners(gw);
    }
    return { ok: true, gw };
  }

  async finishClaim(statePromise, key) {
    const state = await statePromise;
    const gw = state.ended.find((g) => g.id === key);
    if (!gw || !gw.claimMinutes) return;
    const unclaimed = (gw.winners || []).filter((id) => !(gw.claimed || []).includes(id));
    if (!unclaimed.length || gw.claimRounds >= 3 || !gw.entrants.length) return;
    const excluded = new Set([...(gw.winners || [])]);
    const freshPool = { ...gw, entrants: gw.entrants.filter((e) => !excluded.has(e.userId)) };
    const replacements = pickWinners(freshPool, unclaimed.length);
    if (!replacements.length) return;
    gw.winners = (gw.winners || []).filter((id) => !unclaimed.includes(id)).concat(replacements);
    gw.claimRounds += 1;
    gw.claimEndsAt = Date.now() + gw.claimMinutes * 60_000;
    await saveState(state);
    scheduleTimer({ ...gw, endsAt: gw.claimEndsAt }, async () => this.finishClaim(await loadState(), gw.id), gw.claimEndsAt - Date.now());

    const guild = await runtime.client?.guilds?.fetch?.(gw.guildId).catch(() => null);
    const channel = await guild?.channels?.fetch?.(gw.channelId).catch(() => null);
    const message = gw.messageId ? await channel?.messages?.fetch?.(gw.messageId).catch(() => null) : null;
    if (message?.edit) {
      await message.edit({ embeds: [buildGiveawayEmbed(gw, { ended: true })], components: claimRow(gw) }).catch(() => {});
    }
    await announceEnd(gw, { rerolled: true });
    await dmWinners(gw, { rerolled: true });
    await giveAwayLog(gw, '🎉 Giveaway rerolled (claim timeout)', 0xf97316);
  }

  async claim(guildId, key, userId) {
    const state = await loadState();
    const gw = findEnded(state, guildId, key);
    if (!gw || !gw.claimMinutes) return { ok: false, reason: 'No claim window is open for that giveaway.' };
    if (!gw.winners?.includes(userId)) return { ok: false, reason: 'Only the announced winners can claim.' };
    if (gw.claimEndsAt && gw.claimEndsAt < Date.now()) return { ok: false, reason: 'The claim window closed.' };
    gw.claimed = gw.claimed || [];
    if (gw.claimed.includes(userId)) return { ok: false, reason: 'You already claimed.' };
    gw.claimed.push(userId);
    await saveState(state);
    return { ok: true };
  }

  async reroll(guildId, key) {
    const state = await loadState();
    const gw = findEnded(state, guildId, key);
    if (!gw) return { ok: false, reason: 'That giveaway has already ended — use the giveaway message with /giveaway reroll.' };
    gw.winners = pickWinners(gw, gw.winnerCount);
    gw.claimed = [];
    await saveState(state);
    const guild = await runtime.client?.guilds?.fetch?.(gw.guildId).catch(() => null);
    if (gw.messageId) {
      const channel = await guild?.channels?.fetch?.(gw.channelId).catch(() => null);
      const message = await channel?.messages?.fetch?.(gw.messageId).catch(() => null);
      if (message?.edit) {
        await message.edit({ embeds: [buildGiveawayEmbed(gw, { ended: true })], components: [] }).catch(() => {});
      }
    }
    await grantWinnerRoles(guild, gw);
    await announceEnd(gw, { rerolled: true });
    await dmWinners(gw, { rerolled: true });
    await giveAwayLog(gw, '🎉 Giveaway rerolled', 0xf97316);
    return { ok: true, gw };
  }

  async remove(guildId, key) {
    const state = await loadState();
    const gw = findActive(state, guildId, key) || findEnded(state, guildId, key);
    if (!gw) return { ok: false, reason: 'Giveaway not found.' };
    state.active = state.active.filter((g) => g !== gw);
    state.ended = state.ended.filter((g) => g !== gw);
    await saveState(state);
    const guild = await runtime.client?.guilds?.fetch?.(gw.guildId).catch(() => null);
    const channel = await guild?.channels?.fetch?.(gw.channelId).catch(() => null);
    const message = gw.messageId ? await channel?.messages?.fetch?.(gw.messageId).catch(() => null) : null;
    if (message?.delete) await message.delete().catch(() => {});
    return { ok: true, gw };
  }

  async list(guildId) {
    const state = await loadState();
    return state.active.filter((gw) => gw.guildId === String(guildId));
  }

  async handleButton(interaction) {
    const match = /^gw:(enter|claim):([a-z0-9]+)(?::(\d{17,20}))?$/i.exec(interaction.customId || '');
    if (!match) return false;
    const [, kind, key, winnerId] = match;
    if (kind === 'enter') {
      const member = interaction.member || await resolveMember(interaction.guildId, interaction.user.id);
      const result = await this.enter(interaction.guildId, key, member);
      if (!result.ok) {
        await interaction.reply({ content: result.reason, ephemeral: true }).catch(() => {});
        return true;
      }
      await this.refreshMessage(result.gw);
      await interaction.reply({
        content: `🎉 You're entered with **${result.entries}** entr${result.entries === 1 ? 'y' : 'ies'}!`,
        ephemeral: true,
      }).catch(() => {});
      return true;
    }
    const result = await this.claim(interaction.guildId, key, winnerId || interaction.user.id);
    await interaction.reply({
      content: result.ok ? '✅ Claim recorded — enjoy your prize!' : result.reason,
      ephemeral: true,
    }).catch(() => {});
    return true;
  }

  async handleReaction(reaction, user, added) {
    if (user?.bot) return false;
    if (reaction?.partial && typeof reaction.fetch === 'function') await reaction.fetch().catch(() => null);
    let message = reaction?.message;
    if (message?.partial && typeof message.fetch === 'function') message = await message.fetch().catch(() => null);
    if (!message?.guild) return false;
    const state = await loadState();
    const gw = findActive(state, message.guild.id, message.id) ||
      state.active.find((g) => g.messageId === String(message.id));
    if (!gw || gw.entryMode !== 'reaction') return false;
    const emojiMatch = reaction.emoji?.name === gw.emoji ||
      (gw.emojiId && reaction.emoji?.id === gw.emojiId);
    if (!emojiMatch) return false;
    if (added) {
      const member = await resolveMember(gw.guildId, user.id);
      if (!member) return true;
      const result = await this.enter(gw.guildId, gw.id, member);
      if (result.ok) await this.refreshMessage(gw);
    } else {
      const result = await this.leave(gw.guildId, gw.id, user.id);
      if (result.ok) await this.refreshMessage(result.gw);
    }
    return true;
  }
}

let managerSingleton = null;

export function getGiveawayManager() {
  if (!managerSingleton) managerSingleton = new GiveawayManager(ensureRuntime());
  return managerSingleton;
}

export function resetGiveawaysForTests() {
  managerSingleton = null;
  runtime = null;
}
