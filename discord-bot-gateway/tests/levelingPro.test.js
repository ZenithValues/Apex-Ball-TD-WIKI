import test from 'node:test';
import assert from 'node:assert/strict';
import {
  LevelingHandler,
  currentMonthStart,
  currentWeekStart,
  getLevelProgress,
  normalizeLevelRecord,
  xpForNextLevel,
} from '../src/leveling.js';

const GUILD_ID = '1530341352905379910';
const USER_ID = '444444444444444444';

function makeSync() {
  return {
    stats: {},
    async loadLevelState() { return { users: {} }; },
    async saveLevelState() { return true; },
    queueLog() {},
  };
}

function makeMember(id, roleIds = []) {
  const held = new Set(roleIds);
  return {
    id,
    user: { id, bot: false },
    roles: {
      cache: {
        has: (roleId) => held.has(String(roleId)),
        keys: () => held.keys(),
      },
      async add(roleId) { held.add(String(roleId)); },
      async remove(roleId) { held.delete(String(roleId)); },
    },
    get held() { return held; },
  };
}

test('Arcane curves: linear/exponential/flat with multipliers invert cleanly', () => {
  assert.equal(xpForNextLevel(0), 75);
  assert.equal(xpForNextLevel(10), 1075);
  assert.equal(xpForNextLevel(20, { curve: 'exponential' }), 3075);
  assert.equal(xpForNextLevel(0, { curve: 'flat' }), 1000);
  assert.equal(xpForNextLevel(10, { curveMultiplier: 2 }), 2150);

  assert.equal(getLevelProgress(0, { curve: 'flat' }).neededXp, 1000);
  assert.equal(getLevelProgress(1000, { curve: 'flat' }).level, 1);
  assert.equal(getLevelProgress(149, { curveMultiplier: 2 }).level, 0);
  assert.equal(getLevelProgress(150, { curveMultiplier: 2 }).level, 1);
  const exp = getLevelProgress(Number.MAX_SAFE_INTEGER, { curve: 'exponential' });
  assert.ok(exp.level > 1000, 'exponential curve still levels high totals');
  assert.ok(exp.currentXp >= 0 && exp.currentXp < exp.neededXp);
});

test('weekly and monthly XP buckets roll over at UTC boundaries', () => {
  const now = Date.now();
  const stale = normalizeLevelRecord({ xp: 500, weekXp: 120, weekStamp: now - 10 * 86400_000, monthXp: 300, monthStamp: now - 40 * 86400_000 }, now);
  assert.equal(stale.weekXp, 0);
  assert.equal(stale.weekStamp, currentWeekStart(now));
  assert.equal(stale.monthXp, 0);
  assert.equal(stale.monthStamp, currentMonthStart(now));

  const fresh = normalizeLevelRecord({ xp: 500, weekXp: 120, weekStamp: currentWeekStart(now), monthXp: 300, monthStamp: currentMonthStart(now) }, now);
  assert.equal(fresh.weekXp, 120);
  assert.equal(fresh.monthXp, 300);
});

test('per-word XP mode counts qualifying words and boosters multiply awards', async () => {
  const leveling = new LevelingHandler({ sync: makeSync(), random: () => 0, logger: { info() {}, warn() {} } });
  const config = {
    enabled: true,
    guildId: GUILD_ID,
    leveling: {
      enabled: true,
      xpMode: 'perWord',
      xpMin: 5,
      xpMax: 10,
      xpCooldownSeconds: 0,
      roleBoosters: [{ roleId: '555555555555555555', percent: 50 }],
      channelBoosters: [{ channelId: '666666666666666666', percent: 20 }],
      stackBoosters: true,
    },
  };
  const member = makeMember(USER_ID, ['555555555555555555']);
  const message = {
    guild: { id: GUILD_ID, members: { cache: new Map([[USER_ID, member]]) } },
    channelId: '666666666666666666',
    channel: { id: '666666666666666666', name: 'chat', send: async () => {} },
    member,
    author: { id: USER_ID, username: 'Wordsmith', bot: false },
    content: 'hello world this is quite the active discussion', // 7 qualifying words
  };
  const client = { channels: { fetch: async () => null } };
  const result = await leveling.handleMessage(message, config, client);
  assert.equal(result.awarded, true);
  // 7 words × 10 XP = 70, then ×1.7 stacked boosters = 119
  assert.equal(result.xpEarned, 119);
  assert.equal(leveling.getXpMultiplier(member, '666666666666666666', config.leveling), 1.7);

  // Highest-only boosters pick the single best rate (50%).
  const highestOnly = leveling.getXpMultiplier(member, '666666666666666666', { ...config.leveling, stackBoosters: false });
  assert.equal(highestOnly, 1.5);
});

test('role rewards assign on level-up: stacking keeps all, non-stacking keeps highest', async () => {
  const leveling = new LevelingHandler({ sync: makeSync(), random: () => 0, logger: { info() {}, warn() {} } });
  const rewards = [
    { level: 1, roleId: '700000000000000001' },
    { level: 5, roleId: '700000000000000002' },
  ];
  const settings = { roleRewards: rewards, stackRoleRewards: false };

  // Member already holds the level-1 reward but qualifies for level 5 only.
  const member = makeMember(USER_ID, ['700000000000000001']);
  const result = await leveling.applyRoleRewards(member, 5, settings);
  assert.deepEqual(result.added, ['700000000000000002']);
  assert.deepEqual(result.removed, ['700000000000000001']);
  assert.ok(member.held.has('700000000000000002'));
  assert.ok(!member.held.has('700000000000000001'));

  const stacked = makeMember(USER_ID, ['700000000000000001']);
  const stackedResult = await leveling.applyRoleRewards(stacked, 5, { ...settings, stackRoleRewards: true });
  assert.deepEqual(stackedResult.added, ['700000000000000002']);
  assert.deepEqual(stackedResult.removed, []);
  assert.ok(stacked.held.has('700000000000000001'), 'stacking keeps earlier rewards');
});

test('reaction XP honors targets, cooldowns, and disabled state', async () => {
  const leveling = new LevelingHandler({ sync: makeSync(), random: () => 0, logger: { info() {}, warn() {} } });
  await leveling.load(GUILD_ID);
  const author = { id: '888888888888888888', bot: false };
  const reactor = { id: USER_ID, bot: false };
  const guild = { id: GUILD_ID, members: { cache: new Map() } };
  const reaction = { message: { guild, channelId: '999999999999999999', channel: { id: '999999999999999999' }, author } };

  const disabled = await leveling.handleReaction(reaction, reactor, { enabled: true, guildId: GUILD_ID, leveling: { enabled: true, reactionXp: { enabled: false } } }, null);
  assert.equal(disabled.awarded, false);

  const config = {
    enabled: true,
    guildId: GUILD_ID,
    leveling: {
      enabled: true,
      xpCooldownSeconds: 0,
      reactionXp: { enabled: true, min: 10, max: 10, cooldownSeconds: 60, targets: 'both' },
    },
  };
  const first = await leveling.handleReaction(reaction, reactor, config, null);
  assert.equal(first.awarded, true);
  const authorRecord = leveling.getRecord(GUILD_ID, author.id);
  assert.equal(authorRecord.xp, 10, 'author receives XP when targets=both');
  assert.equal(leveling.getRecord(GUILD_ID, USER_ID).xp, 10);

  const second = await leveling.handleReaction(reaction, reactor, config, null);
  assert.equal(second.awarded, false, 'cooldown blocks immediate re-award');
});

test('voice XP tick requires enough humans and respects the interval', async () => {
  const leveling = new LevelingHandler({ sync: makeSync(), random: () => 0, logger: { info() {}, warn() {} } });
  await leveling.load(GUILD_ID);
  const makeVoiceMember = (id, overrides = {}) => ({
    id,
    user: { id, bot: false },
    roles: { cache: { has: () => false, keys: () => [].values() } },
    voice: { channelId: 'voice1', selfMuted: false, selfDeaf: false, serverMuted: false, serverDeaf: false, ...overrides },
  });
  const lone = makeVoiceMember(USER_ID);
  const buddy = makeVoiceMember('888888888888888889');
  const guild = {
    id: GUILD_ID,
    members: { cache: new Map([[USER_ID, lone]]) },
  };
  const config = {
    enabled: true,
    guildId: GUILD_ID,
    leveling: {
      enabled: true,
      xpCooldownSeconds: 0,
      voiceXp: { enabled: true, min: 10, max: 10, intervalSeconds: 60, minParticipants: 2 },
    },
  };

  const alone = await leveling.tickVoice(guild, config, null);
  assert.equal(alone.awarded, 0, 'a single human never earns voice XP with minParticipants=2');

  guild.members.cache.set('888888888888888889', buddy);
  const together = await leveling.tickVoice(guild, config, null);
  assert.equal(together.awarded, 2, 'both humans earn XP once a second human joins');
  assert.ok(leveling.getRecord(GUILD_ID, USER_ID).lastVoiceAwardAt > 0);

  const again = await leveling.tickVoice(guild, config, null);
  assert.equal(again.awarded, 0, 'interval cooldown blocks a second award');

  const muted = makeVoiceMember(USER_ID, { selfMuted: true });
  guild.members.cache.set(USER_ID, muted);
  leveling.scores[USER_ID].lastVoiceAwardAt = 0;
  leveling.scores['888888888888888889'].lastVoiceAwardAt = 0;
  const mutedTick = await leveling.tickVoice(guild, config, null);
  assert.equal(mutedTick.awarded, 1, 'muted members are skipped while their buddy still earns');
  assert.equal(leveling.getRecord(GUILD_ID, USER_ID).lastVoiceAwardAt, 0);
});

test('/xp admin adjustments add, set, remove, and reset XP', async () => {
  const leveling = new LevelingHandler({ sync: makeSync(), random: () => 0, logger: { info() {}, warn() {} } });
  await leveling.load(GUILD_ID);
  assert.equal((await leveling.adminAdjustXp(GUILD_ID, USER_ID, 'add', 500)).xp, 500);
  assert.equal((await leveling.adminAdjustXp(GUILD_ID, USER_ID, 'set', 100)).xp, 100);
  assert.equal((await leveling.adminAdjustXp(GUILD_ID, USER_ID, 'remove', 40)).xp, 60);
  assert.equal((await leveling.adminAdjustXp(GUILD_ID, USER_ID, 'reset')).xp, 0);
  assert.equal(await leveling.adminAdjustXp(GUILD_ID, USER_ID, 'nonsense', 10), null);
  assert.equal(await leveling.adminAdjustXp('999999999999999999', USER_ID, 'add', 10), null);
});
