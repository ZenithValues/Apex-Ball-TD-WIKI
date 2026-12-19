import { isValidSnowflake, scrubReply } from './safety.js';

export const LEVELING_CURVES = Object.freeze(['linear', 'exponential', 'flat']);

export const DEFAULT_LEVELING_CONFIG = Object.freeze({
  enabled: true,
  xpMin: 15,
  xpMax: 25,
  xpCooldownSeconds: 60,
  xpMode: 'random',
  curve: 'linear',
  curveMultiplier: 1,
  levelUpEnabled: true,
  levelUpMessage: '🎉 {user.mention} reached **Level {user.level}**! ({user.xp} XP)',
  levelUpChannelId: '',
  allowedChannelIds: [],
  ignoredChannelIds: [],
  ignoredRoleIds: [],
  roleRewards: [],
  stackRoleRewards: false,
  roleBoosters: [],
  channelBoosters: [],
  stackBoosters: false,
  reactionXp: { enabled: false, min: 10, max: 20, cooldownSeconds: 300, targets: 'both' },
  voiceXp: { enabled: false, min: 10, max: 25, intervalSeconds: 60, minParticipants: 2 },
});

export function resolveLevelingSettings(raw = {}) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const reactionXp = src.reactionXp && typeof src.reactionXp === 'object' ? src.reactionXp : {};
  const voiceXp = src.voiceXp && typeof src.voiceXp === 'object' ? src.voiceXp : {};
  return {
    ...DEFAULT_LEVELING_CONFIG,
    ...src,
    reactionXp: { ...DEFAULT_LEVELING_CONFIG.reactionXp, ...reactionXp },
    voiceXp: { ...DEFAULT_LEVELING_CONFIG.voiceXp, ...voiceXp },
  };
}

function curveMultiplier(raw) {
  const value = Number(raw);
  if (!Number.isFinite(value) || value <= 0) return 1;
  return Math.min(1000, value);
}

function curveName(raw) {
  return LEVELING_CURVES.includes(String(raw)) ? String(raw) : 'linear';
}

// XP required to advance FROM `level` TO `level + 1`, Arcane-style formulas
// scaled by the configured multiplier: linear (L*100)+75,
// exponential 5*L^2 + 50*L + 75, flat 1000.
export function xpForNextLevel(level, settings = {}) {
  const safeLevel = Math.max(0, Math.floor(Number(level) || 0));
  const multiplier = curveMultiplier(settings.curveMultiplier);
  const curve = curveName(settings.curve);
  let base;
  if (curve === 'exponential') base = 5 * safeLevel * safeLevel + 50 * safeLevel + 75;
  else if (curve === 'flat') base = 1000;
  else base = safeLevel * 100 + 75;
  return Math.max(1, Math.round(base * multiplier));
}

// Closed-form cumulative XP needed to REACH `level` from level 0.
function totalXpForLevel(level, settings = {}) {
  const safeLevel = Math.max(0, Math.floor(Number(level) || 0));
  const multiplier = curveMultiplier(settings.curveMultiplier);
  const curve = curveName(settings.curve);
  let total;
  if (curve === 'exponential') {
    // sum_{l=0}^{L-1} (5l^2 + 50l + 75)
    total = (5 / 6) * safeLevel * (safeLevel - 1) * (2 * safeLevel - 1)
      + 25 * safeLevel * (safeLevel - 1)
      + 75 * safeLevel;
  } else if (curve === 'flat') {
    total = 1000 * safeLevel;
  } else {
    // sum_{l=0}^{L-1} (100l + 75)
    total = 50 * safeLevel * (safeLevel - 1) + 75 * safeLevel;
  }
  return Math.round(total * multiplier);
}

export function getLevelProgress(totalXp, settings = {}) {
  const numericXp = Number(totalXp);
  const xp = Number.isFinite(numericXp) ? Math.min(Number.MAX_SAFE_INTEGER, Math.max(0, Math.floor(numericXp))) : 0;
  // Binary search over the monotone cumulative curve — works for every
  // supported curve and stays cheap for uncapped, very large XP totals.
  let lo = 0;
  let hi = 1;
  while (totalXpForLevel(hi, settings) <= xp && hi < Number.MAX_SAFE_INTEGER / 4) hi *= 2;
  while (lo < hi) {
    const mid = Math.floor((lo + hi + 1) / 2);
    if (totalXpForLevel(mid, settings) <= xp) lo = mid;
    else hi = mid - 1;
  }
  const level = lo;
  const currentXp = xp - totalXpForLevel(level, settings);
  const neededXp = xpForNextLevel(level, settings);
  return { level, currentXp, neededXp, progress: neededXp ? currentXp / neededXp : 0 };
}

export function currentWeekStart(now = Date.now()) {
  const date = new Date(now);
  const daysSinceMonday = (date.getUTCDay() + 6) % 7;
  return Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate() - daysSinceMonday);
}

export function currentMonthStart(now = Date.now()) {
  const date = new Date(now);
  return Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1);
}

export function normalizeLevelRecord(raw = {}, now = Date.now()) {
  const xp = Number(raw.xp);
  const messages = Number(raw.messages);
  const lastAwardAt = Number(raw.lastAwardAt);
  const lastVoiceAwardAt = Number(raw.lastVoiceAwardAt);
  const lastReactionAwardAt = Number(raw.lastReactionAwardAt);
  const weekStart = currentWeekStart(now);
  const monthStart = currentMonthStart(now);
  const rawWeekStamp = Number(raw.weekStamp);
  const rawMonthStamp = Number(raw.monthStamp);
  const weekXp = Number(raw.weekXp);
  const monthXp = Number(raw.monthXp);
  return {
    xp: Number.isSafeInteger(xp) && xp > 0 ? xp : 0,
    messages: Number.isSafeInteger(messages) && messages > 0 ? messages : 0,
    lastAwardAt: Number.isFinite(lastAwardAt) && lastAwardAt > 0 ? lastAwardAt : 0,
    lastVoiceAwardAt: Number.isFinite(lastVoiceAwardAt) && lastVoiceAwardAt > 0 ? lastVoiceAwardAt : 0,
    lastReactionAwardAt: Number.isFinite(lastReactionAwardAt) && lastReactionAwardAt > 0 ? lastReactionAwardAt : 0,
    // Weekly / monthly buckets roll over lazily at UTC boundaries.
    weekXp: rawWeekStamp === weekStart && Number.isFinite(weekXp) && weekXp > 0 ? weekXp : 0,
    weekStamp: weekStart,
    monthXp: rawMonthStamp === monthStart && Number.isFinite(monthXp) && monthXp > 0 ? monthXp : 0,
    monthStamp: monthStart,
  };
}

function interpolateLevelUpMessage(template, context) {
  return String(template || '').replace(/\{([a-zA-Z][a-zA-Z0-9_.]*)\}/g, (match, key) => {
    const replacement = context[key];
    return replacement === undefined || replacement === null ? match : String(replacement);
  });
}

export class LevelingHandler {
  constructor({ sync, random = Math.random, logger = console } = {}) {
    this.sync = sync;
    this.random = random;
    this.logger = logger;
    this.guildId = '';
    this.scores = {};
    this.loaded = false;
    this.dirty = false;
    this.loadInFlight = null;
    this.loadingGuildId = '';
    this.loadRetryAt = 0;
    this.saveInFlight = null;
    this.activeSettings = resolveLevelingSettings();
  }

  setSettings(raw) {
    this.activeSettings = resolveLevelingSettings(raw);
    return this.activeSettings;
  }

  async load(guildId) {
    const cleanGuildId = String(guildId || '');
    if (!isValidSnowflake(cleanGuildId)) return false;
    if (this.loaded) return this.guildId === cleanGuildId;
    if (this.loadInFlight) return this.loadingGuildId === cleanGuildId ? this.loadInFlight : false;
    if (this.loadRetryAt > Date.now()) return false;

    this.guildId = cleanGuildId;
    this.loadingGuildId = cleanGuildId;
    const hasRemoteReader = typeof this.sync?.loadLevelState === 'function';
    this.loadInFlight = (async () => {
      try {
        const remote = hasRemoteReader ? await this.sync.loadLevelState(cleanGuildId) : { users: {} };
        if (!remote || !remote.users || typeof remote.users !== 'object' || Array.isArray(remote.users)) {
          this.loadRetryAt = Date.now() + 30_000;
          this.logger.warn?.('[APEX Bot] Level storage is unavailable; XP awards are paused until the saved state can be loaded.');
          return false;
        }
        this.scores = Object.fromEntries(
          Object.entries(remote.users)
            .filter(([userId]) => isValidSnowflake(userId))
            .map(([userId, record]) => [userId, normalizeLevelRecord(record)])
        );
        this.loaded = true;
        this.loadRetryAt = 0;
        this.logger.info?.(`[APEX Bot] Loaded levels for ${Object.keys(this.scores).length} members in ${cleanGuildId}.`);
        return true;
      } catch (error) {
        this.loadRetryAt = Date.now() + 30_000;
        this.logger.warn?.(`[APEX Bot] Could not load level data: ${error.message}`);
        return false;
      }
    })();
    try {
      return await this.loadInFlight;
    } finally {
      this.loadInFlight = null;
      this.loadingGuildId = '';
    }
  }

  getRecord(guildId, userId) {
    if (String(guildId || '') !== this.guildId || !isValidSnowflake(userId)) return normalizeLevelRecord();
    return this.scores[String(userId)] || normalizeLevelRecord();
  }

  getLeaderboard(guildId, limit = 10, period = 'all', settings = null) {
    if (String(guildId || '') !== this.guildId) return [];
    const resolved = settings ? resolveLevelingSettings(settings) : this.activeSettings;
    const max = Math.min(25, Math.max(1, Number(limit) || 10));
    const now = Date.now();
    const scoreOf = period === 'week'
      ? (record) => record.weekXp
      : period === 'month'
        ? (record) => record.monthXp
        : (record) => record.xp;
    return Object.entries(this.scores)
      .map(([userId, record]) => {
        const normalized = normalizeLevelRecord(record, now);
        return { userId, ...normalized, ...getLevelProgress(normalized.xp, resolved) };
      })
      .sort((a, b) => scoreOf(b) - scoreOf(a) || a.userId.localeCompare(b.userId))
      .slice(0, max)
      .map((entry) => ({ ...entry, periodXp: scoreOf(entry) }));
  }

  summarizeXp(guildId) {
    if (String(guildId || '') !== this.guildId) return { members: 0, totalXp: 0 };
    let totalXp = 0;
    const members = Object.keys(this.scores).length;
    for (const record of Object.values(this.scores)) {
      totalXp += Math.max(0, Number(normalizeLevelRecord(record, Date.now()).xp) || 0);
    }
    return { members, totalXp };
  }

  getRank(guildId, userId, settings = null) {
    if (String(guildId || '') !== this.guildId) return null;
    const resolved = settings ? resolveLevelingSettings(settings) : this.activeSettings;
    const entries = Object.entries(this.scores).sort((a, b) => b[1].xp - a[1].xp || a[0].localeCompare(b[0]));
    const index = entries.findIndex(([id]) => id === String(userId));
    const record = this.getRecord(guildId, userId);
    return {
      rank: index < 0 ? entries.length + 1 : index + 1,
      ...record,
      ...getLevelProgress(record.xp, resolved),
      weekXp: normalizeLevelRecord(record).weekXp,
    };
  }

  getGuildStats(guildId) {
    if (String(guildId || '') !== this.guildId) return { levels: 0, messages: 0, xp: 0 };
    const records = Object.values(this.scores);
    return records.reduce((total, record) => {
      total.levels += getLevelProgress(record.xp, this.activeSettings).level;
      total.messages += record.messages;
      total.xp += record.xp;
      return total;
    }, { levels: 0, messages: 0, xp: 0 });
  }

  memberRoleIds(member) {
    const roles = member?.roles;
    if (!roles) return [];
    if (Array.isArray(roles)) return roles.map((r) => String(typeof r === 'string' ? r : r?.id || '')).filter(Boolean);
    if (roles.cache && typeof roles.cache.keys === 'function') return [...roles.cache.keys()].map(String);
    return [];
  }

  // Arcane-style boosters: role and channel XP multipliers, either stacked or
  // highest-only. Percent is additive (20 = +20%).
  getXpMultiplier(member, channelId, settings = this.activeSettings) {
    let bestRole = 0;
    let bestChannel = 0;
    let roleSum = 0;
    let channelSum = 0;
    const memberRoles = new Set(this.memberRoleIds(member));
    for (const booster of Array.isArray(settings.roleBoosters) ? settings.roleBoosters : []) {
      const pct = Number(booster?.percent) || 0;
      if (pct <= 0 || !memberRoles.has(String(booster?.roleId))) continue;
      roleSum += pct;
      bestRole = Math.max(bestRole, pct);
    }
    for (const booster of Array.isArray(settings.channelBoosters) ? settings.channelBoosters : []) {
      const pct = Number(booster?.percent) || 0;
      if (pct <= 0 || String(booster?.channelId) !== String(channelId || '')) continue;
      channelSum += pct;
      bestChannel = Math.max(bestChannel, pct);
    }
    const totalPct = settings.stackBoosters === false
      ? Math.max(bestRole, bestChannel)
      : roleSum + channelSum;
    return 1 + Math.max(0, totalPct) / 100;
  }

  hasIgnoredRole(member, settings = this.activeSettings) {
    if (!Array.isArray(settings.ignoredRoleIds) || !settings.ignoredRoleIds.length) return false;
    const exempt = new Set(settings.ignoredRoleIds.map(String));
    return this.memberRoleIds(member).some((roleId) => exempt.has(roleId));
  }

  async _announceLevelUp(guild, userId, level, totalXp, settings, fallbackChannel, client) {
    const destinationId = isValidSnowflake(settings.levelUpChannelId) ? settings.levelUpChannelId : '';
    const channel = destinationId
      ? await client?.channels?.fetch?.(destinationId).catch(() => null)
      : fallbackChannel;
    const rank = this.getRank(this.guildId, userId, settings);
    const member = guild?.members?.cache?.get?.(userId) || null;
    const content = interpolateLevelUpMessage(settings.levelUpMessage, {
      'user.mention': `<@${userId}>`,
      'user.level': level,
      'user.xp': totalXp,
      'user.rank': rank?.rank ?? '',
      'server.name': guild?.name || 'APEX Server',
      'channel': fallbackChannel?.name ? `#${fallbackChannel.name}` : '',
    });
    if (channel?.send) {
      await channel.send({
        content: content || `🎉 <@${userId}> reached **Level ${level}**!`,
        allowedMentions: { users: [userId] },
      }).catch(() => {});
    }
    if (member) await this.applyRoleRewards(member, level, settings);
    return Boolean(channel?.send);
  }

  // Assigns level reward roles the way Arcane does: on level-up, when a
  // member runs /rank, and when they rejoin. With stacking off only the
  // highest earned reward stays; lower configured rewards are removed.
  async applyRoleRewards(member, level, settings = this.activeSettings) {
    const rewards = (Array.isArray(settings.roleRewards) ? settings.roleRewards : [])
      .filter((reward) => isValidSnowflake(reward?.roleId) && Number.isFinite(Number(reward?.level)))
      .map((reward) => ({ level: Math.max(0, Math.floor(Number(reward.level))), roleId: String(reward.roleId) }))
      .sort((a, b) => a.level - b.level);
    if (!rewards.length || !member || typeof member.roles?.add !== 'function') return { added: [], removed: [] };

    const earned = rewards.filter((reward) => level >= reward.level);
    const targetLevels = settings.stackRoleRewards === true
      ? earned
      : earned.slice(-1);
    const targetIds = new Set(targetIdsOf(targetLevels));
    const added = [];
    const removed = [];

    for (const reward of earned) {
      if (!targetIds.has(reward.roleId)) continue;
      try {
        if (member.roles.cache?.has?.(reward.roleId)) continue;
        await member.roles.add(reward.roleId, `APEX level reward (level ${level})`);
        added.push(reward.roleId);
      } catch (error) {
        this.logger.warn?.(`[APEX Bot] Could not assign level role ${reward.roleId}: ${error.message}`);
      }
    }
    if (settings.stackRoleRewards !== true) {
      const targetLevel = targetLevels.length ? targetLevels[targetLevels.length - 1].level : -1;
      for (const reward of rewards) {
        if (reward.level > targetLevel || targetIds.has(reward.roleId)) continue;
        try {
          if (!member.roles.cache?.has?.(reward.roleId)) continue;
          await member.roles.remove(reward.roleId, `APEX level reward replaced by level ${targetLevel}`);
          removed.push(reward.roleId);
        } catch (error) {
          this.logger.warn?.(`[APEX Bot] Could not remove old level role ${reward.roleId}: ${error.message}`);
        }
      }
    }
    if (added.length || removed.length) {
      this.sync?.queueLog?.({
        level: 'info',
        category: 'role_reward',
        userId: String(member.id || ''),
        action: `Level ${level} rewards: +${added.length} / -${removed.length}`,
        detail: `stack=${settings.stackRoleRewards === true}`,
      });
    }
    return { added, removed };
  }

  async handleMemberJoin(member, config) {
    if (!member || config?.enabled === false || config?.leveling?.enabled === false) return { applied: false };
    const settings = this.setSettings(config.leveling);
    if (!settings.roleRewards?.length) return { applied: false };
    const guildId = member.guild?.id || '';
    if (!this.loaded && !(await this.load(guildId))) return { applied: false };
    const record = this.getRecord(guildId, member.id);
    const level = getLevelProgress(record.xp, settings).level;
    if (level < 1) return { applied: false };
    const result = await this.applyRoleRewards(member, level, settings);
    return { applied: true, level, ...result };
  }

  async _grant(guildId, userId, xpEarned, { settings, client, sourceChannel, guild, countMessage = false, now = Date.now(), detail = '' } = {}) {
    const previous = normalizeLevelRecord(this.scores[userId] || {}, now);
    const oldLevel = getLevelProgress(previous.xp, settings).level;
    const next = {
      ...previous,
      xp: Math.min(Number.MAX_SAFE_INTEGER, previous.xp + xpEarned),
      messages: previous.messages + (countMessage ? 1 : 0),
      weekXp: previous.weekXp + xpEarned,
      monthXp: previous.monthXp + xpEarned,
    };
    this.scores[userId] = next;
    this.dirty = true;
    const level = getLevelProgress(next.xp, settings).level;
    if (this.sync?.stats) {
      this.sync.stats.levelXpAwarded = (Number(this.sync.stats.levelXpAwarded) || 0) + xpEarned;
      if (level > oldLevel) this.sync.stats.levelUps = (Number(this.sync.stats.levelUps) || 0) + 1;
    }
    const leveledUp = level > oldLevel;
    if (leveledUp && settings.levelUpEnabled !== false) {
      await this._announceLevelUp(guild, userId, level, next.xp, settings, sourceChannel, client);
    } else if (leveledUp && memberHasRewards(settings)) {
      const member = guild?.members?.cache?.get?.(userId);
      if (member) await this.applyRoleRewards(member, level, settings);
    }
    this.sync?.queueLog?.({
      level: 'info',
      category: leveledUp ? 'level_up' : 'xp',
      userId,
      channelId: String(sourceChannel?.id || ''),
      action: leveledUp ? `Reached level ${level}` : `Earned ${xpEarned} XP`,
      detail: detail || `Total: ${next.xp} XP.`,
    });
    return { awarded: true, xpEarned, totalXp: next.xp, level, leveledUp };
  }

  async handleMessage(message, config, client) {
    const settings = this.setSettings(config?.leveling);
    if (config?.enabled === false || settings.enabled === false) return { awarded: false, reason: 'disabled' };
    if (!message?.guild?.id || !message?.author?.id || message.author.bot || message.author.system) return { awarded: false, reason: 'not_member_message' };
    if (config.guildId && String(message.guild.id) !== String(config.guildId)) return { awarded: false, reason: 'wrong_guild' };

    const channelId = String(message.channelId || '');
    if (Array.isArray(settings.ignoredChannelIds) && settings.ignoredChannelIds.includes(channelId)) return { awarded: false, reason: 'ignored_channel' };
    if (Array.isArray(settings.allowedChannelIds) && settings.allowedChannelIds.length && !settings.allowedChannelIds.includes(channelId)) {
      return { awarded: false, reason: 'not_allowed_channel' };
    }
    if (this.hasIgnoredRole(message.member, settings)) return { awarded: false, reason: 'ignored_role' };
    const rawContent = String(message.content || '');
    if (!rawContent.trim() && !(message.attachments?.size || message.attachments?.length)) {
      return { awarded: false, reason: 'empty_message' };
    }

    if (!this.loaded && !(await this.load(message.guild.id))) {
      return { awarded: false, reason: 'storage_unavailable' };
    }
    if (this.guildId !== String(message.guild.id)) return { awarded: false, reason: 'levels_not_loaded' };

    const userId = String(message.author.id);
    const now = Date.now();
    const previous = normalizeLevelRecord(this.scores[userId], now);
    const cooldownMs = Math.min(3600, Math.max(0, Number(settings.xpCooldownSeconds) || 0)) * 1000;
    if (cooldownMs && now - previous.lastAwardAt < cooldownMs) {
      this.scores[userId] = { ...previous, messages: previous.messages + 1 };
      this.dirty = true;
      return { awarded: false, reason: 'cooldown' };
    }

    const min = Math.min(1000, Math.max(1, Number(settings.xpMin) || DEFAULT_LEVELING_CONFIG.xpMin));
    const max = Math.min(1000, Math.max(min, Number(settings.xpMax) || DEFAULT_LEVELING_CONFIG.xpMax));
    let baseXp;
    if (settings.xpMode === 'perWord') {
      const words = rawContent.split(/\s+/)
        .map((word) => word.replace(/[^\p{L}\p{N}]/gu, ''))
        .filter((word) => word.length >= 3);
      if (!words.length) {
        this.scores[userId] = { ...previous, messages: previous.messages + 1, lastAwardAt: now };
        this.dirty = true;
        return { awarded: false, reason: 'no_qualifying_words' };
      }
      baseXp = words.length * max;
    } else {
      baseXp = min + Math.floor(this.random() * (max - min + 1));
    }
    const multiplier = this.getXpMultiplier(message.member, channelId, settings);
    const xpEarned = Math.max(1, Math.round(baseXp * multiplier));

    this.scores[userId] = { ...normalizeLevelRecord(this.scores[userId], now), lastAwardAt: now };
    this.dirty = true;
    const result = await this._grant(String(message.guild.id), userId, xpEarned, {
      settings,
      client,
      guild: message.guild,
      sourceChannel: message.channel,
      countMessage: true,
      now,
      detail: `Message XP${multiplier !== 1 ? ` (×${multiplier.toFixed(2)} booster)` : ''}.`,
    });
    return result;
  }

  // Reaction XP (Arcane-style): award the reactor, the message author, or
  // both, each with its own cooldown.
  async handleReaction(reaction, user, config, client) {
    const settings = this.setSettings(config?.leveling);
    if (config?.enabled === false || settings.enabled === false) return { awarded: false, reason: 'disabled' };
    const rx = settings.reactionXp || {};
    if (rx.enabled !== true) return { awarded: false, reason: 'reaction_xp_disabled' };
    if (!user || user.bot || user.system) return { awarded: false, reason: 'bot' };
    const message = reaction?.message;
    const guild = message?.guild;
    if (!guild) return { awarded: false, reason: 'no_guild' };
    if (config.guildId && String(guild.id) !== String(config.guildId)) return { awarded: false, reason: 'wrong_guild' };
    if (!this.loaded && !(await this.load(guild.id))) return { awarded: false, reason: 'storage_unavailable' };

    const targets = ['reactor', 'author', 'both'].includes(String(rx.targets)) ? String(rx.targets) : 'both';
    const recipients = [];
    if (targets === 'reactor' || targets === 'both') recipients.push(String(user.id));
    const authorId = String(message.author?.id || '');
    if ((targets === 'author' || targets === 'both') && authorId && authorId !== String(user.id) && !message.author?.bot) recipients.push(authorId);

    const now = Date.now();
    const cooldownMs = Math.min(86400, Math.max(0, Number(rx.cooldownSeconds) || 0)) * 1000;
    const min = Math.min(1000, Math.max(1, Number(rx.min) || 10));
    const max = Math.min(1000, Math.max(min, Number(rx.max) || 20));
    let awardedAny = false;
    for (const recipientId of recipients) {
      const previous = normalizeLevelRecord(this.scores[recipientId], now);
      if (cooldownMs && now - previous.lastReactionAwardAt < cooldownMs) continue;
      const member = guild.members?.cache?.get?.(recipientId) || null;
      const multiplier = this.getXpMultiplier(member, message.channelId, settings);
      const baseXp = min + Math.floor(this.random() * (max - min + 1));
      const xpEarned = Math.max(1, Math.round(baseXp * multiplier));
      this.scores[recipientId] = { ...previous, lastReactionAwardAt: now };
      this.dirty = true;
      await this._grant(String(guild.id), recipientId, xpEarned, {
        settings,
        client,
        guild,
        sourceChannel: message.channel,
        now,
        detail: 'Reaction XP.',
      });
      awardedAny = true;
    }
    return { awarded: awardedAny };
  }

  // Voice XP tick (Arcane-style, no voice connection): members sitting in a
  // voice channel earn XP per interval while unmuted, undeafened, and with
  // enough humans present.
  async tickVoice(guild, config, client, now = Date.now()) {
    const settings = this.setSettings(config?.leveling);
    if (config?.enabled === false || settings.enabled === false) return { awarded: 0 };
    const vx = settings.voiceXp || {};
    if (vx.enabled !== true) return { awarded: 0 };
    if (!guild || !this.loaded || this.guildId !== String(guild.id)) return { awarded: 0 };

    const intervalMs = Math.min(3600, Math.max(10, Number(vx.intervalSeconds) || 60)) * 1000;
    const minParticipants = Math.max(1, Math.min(50, Number(vx.minParticipants) || 2));
    const min = Math.min(1000, Math.max(1, Number(vx.min) || 10));
    const max = Math.min(1000, Math.max(min, Number(vx.max) || 25));

    const humansByChannel = new Map();
    for (const member of guild.members.cache.values()) {
      if (member.user?.bot || member.user?.system) continue;
      const channelId = member.voice?.channelId;
      if (!channelId) continue;
      humansByChannel.set(channelId, (humansByChannel.get(channelId) || 0) + 1);
    }

    let awarded = 0;
    for (const member of guild.members.cache.values()) {
      if (member.user?.bot || member.user?.system) continue;
      const voice = member.voice;
      const channelId = voice?.channelId;
      if (!channelId) continue;
      if ((humansByChannel.get(channelId) || 0) < minParticipants) continue;
      if (voice.selfMuted || voice.selfDeaf || voice.serverMuted || voice.serverDeaf) continue;
      if (this.hasIgnoredRole(member, settings)) continue;
      const userId = String(member.id);
      const previous = normalizeLevelRecord(this.scores[userId], now);
      if (previous.lastVoiceAwardAt && now - previous.lastVoiceAwardAt < intervalMs) continue;
      const multiplier = this.getXpMultiplier(member, channelId, settings);
      const baseXp = min + Math.floor(this.random() * (max - min + 1));
      const xpEarned = Math.max(1, Math.round(baseXp * multiplier));
      this.scores[userId] = { ...previous, lastVoiceAwardAt: now };
      this.dirty = true;
      await this._grant(String(guild.id), userId, xpEarned, {
        settings,
        client,
        guild,
        sourceChannel: null,
        now,
        detail: 'Voice XP.',
      });
      awarded += 1;
    }
    return { awarded };
  }

  // Manual XP management for /xp (Arcane-style): add, remove, set, reset.
  async adminAdjustXp(guildId, userId, action, amount = 0) {
    if (String(guildId || '') !== this.guildId || !isValidSnowflake(userId)) return null;
    const now = Date.now();
    const previous = normalizeLevelRecord(this.scores[String(userId)] || {}, now);
    const delta = Number.isFinite(Number(amount)) ? Math.max(0, Math.floor(Number(amount))) : 0;
    let nextXp;
    if (action === 'add') nextXp = Math.min(Number.MAX_SAFE_INTEGER, previous.xp + delta);
    else if (action === 'remove') nextXp = Math.max(0, previous.xp - delta);
    else if (action === 'set') nextXp = delta;
    else if (action === 'reset') nextXp = 0;
    else return null;
    const oldLevel = getLevelProgress(previous.xp, this.activeSettings).level;
    this.scores[String(userId)] = { ...previous, xp: nextXp };
    this.dirty = true;
    const level = getLevelProgress(nextXp, this.activeSettings).level;
    this.sync?.queueLog?.({
      level: 'info',
      category: 'xp_adjust',
      userId: String(userId),
      action: `/xp ${action} ${delta}`,
      detail: `${previous.xp} → ${nextXp} XP (level ${oldLevel} → ${level}).`,
    });
    return { xp: nextXp, level, previousXp: previous.xp };
  }

  async save() {
    if (!this.dirty || !isValidSnowflake(this.guildId) || typeof this.sync?.saveLevelState !== 'function') return false;
    if (this.saveInFlight) return this.saveInFlight;
    const now = Date.now();
    const snapshot = JSON.parse(JSON.stringify(
      Object.fromEntries(Object.entries(this.scores).map(([userId, record]) => [userId, normalizeLevelRecord(record, now)]))
    ));
    this.saveInFlight = this.sync.saveLevelState(this.guildId, snapshot)
      .then((ok) => {
        if (ok && JSON.stringify(snapshot) === JSON.stringify(this.scores)) this.dirty = false;
        return ok;
      })
      .catch((error) => {
        this.logger.warn?.(`[APEX Bot] Could not save level data: ${error.message}`);
        return false;
      })
      .finally(() => { this.saveInFlight = null; });
    return this.saveInFlight;
  }

  async rankReply(interaction, userId, settingsRaw = null) {
    if (!this.loaded || String(interaction.guildId || '') !== this.guildId) {
      await interaction.reply({ content: 'Level data is still loading for this server.', ephemeral: true });
      return;
    }
    const settings = settingsRaw ? this.setSettings(settingsRaw) : this.activeSettings;
    const rank = this.getRank(interaction.guildId, userId, settings);
    if (!rank) {
      await interaction.reply({ content: 'Level data is still loading for this server.', ephemeral: true });
      return;
    }
    const progressBarSize = 12;
    const filled = Math.round(rank.progress * progressBarSize);
    const bar = `${'█'.repeat(filled)}${'░'.repeat(progressBarSize - filled)}`;
    const member = await interaction.guild?.members?.fetch?.(userId).catch(() => null);
    const displayName = scrubReply(member?.displayName || member?.user?.username || userId, 80);
    if (member) await this.applyRoleRewards(member, rank.level, settings);
    await interaction.reply({
      embeds: [{
        title: `${displayName} · Level ${rank.level}`,
        description: `${bar}\n**${rank.currentXp} / ${rank.neededXp} XP** to next level`,
        color: 0x8b5cf6,
        fields: [
          { name: 'Server Rank', value: `#${rank.rank}`, inline: true },
          { name: 'Total XP', value: rank.xp.toLocaleString(), inline: true },
          { name: 'Weekly XP', value: (rank.weekXp || 0).toLocaleString(), inline: true },
          { name: 'Messages', value: rank.messages.toLocaleString(), inline: true },
        ],
        footer: { text: `Curve: ${settings.curve}${settings.curveMultiplier !== 1 ? ` ×${settings.curveMultiplier}` : ''} · React/voice XP ${settings.reactionXp?.enabled || settings.voiceXp?.enabled ? 'on' : 'off'}` },
      }],
    });
  }
}

function targetIdsOf(rewards) {
  return rewards.map((reward) => reward.roleId);
}

function memberHasRewards(settings) {
  return Array.isArray(settings.roleRewards) && settings.roleRewards.length > 0;
}
