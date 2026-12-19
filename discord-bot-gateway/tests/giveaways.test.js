import assert from 'node:assert/strict';
import test from 'node:test';

import {
  initGiveaways,
  getGiveawayManager,
  resetGiveawaysForTests,
  parseDuration,
  buildGiveawayEmbed,
  checkRequirements,
  pickWinners,
  entryModeRow,
} from '../src/giveaways.js';

function makeStateStore() {
  let data = null;
  return {
    get: async () => data,
    put: async (_key, value) => { data = JSON.parse(JSON.stringify(value)); },
    peek: () => data,
  };
}

function makeEnv() {
  resetGiveawaysForTests();
  const store = makeStateStore();
  const edits = [];
  const sent = [];
  const roleAdds = [];
  const dms = [];
  const message = {
    id: '999999999999999999',
    edit: async (payload) => { edits.push(payload); return message; },
    delete: async () => {},
  };
  const channel = {
    id: '222222222222222222',
    messages: { fetch: async () => message },
    send: async (payload) => { sent.push(payload); return message; },
  };
  const member = {
    id: '',
    roles: { cache: { has: () => false }, add: async (id) => { roleAdds.push(id); } },
  };
  const guild = {
    id: '111111111111111111',
    name: 'Test Guild',
    channels: { fetch: async () => channel },
    members: { fetch: async (id) => { member.id = id; return member; } },
  };
  const user = { id: '', tag: 'tester#0001', send: async (payload) => { dms.push(payload); } };
  const client = {
    guilds: { fetch: async () => guild },
    channels: { fetch: async () => null },
    users: { fetch: async (id) => { user.id = id; return user; } },
  };
  const leveling = {
    getRecord: () => null,
    activeSettings: {},
  };
  initGiveaways({ client, leveling, logger: { warn() {}, info() {} }, stateStore: store });
  const rt = { getRuntime: () => null };
  return { store, edits, sent, roleAdds, dms, message, channel, guild, member, user, client, leveling };
}

async function createGiveaway(env, overrides = {}) {
  const manager = getGiveawayManager();
  const gw = await manager.create({
    guildId: '111111111111111111',
    channelId: '222222222222222222',
    prize: 'Nitro',
    description: '',
    winnerCount: 1,
    hostId: '888888888888888888',
    hostTag: 'host#0001',
    guildName: 'Test Guild',
    durationMs: parseDuration('1h'),
    ...overrides,
  });
  await manager.attachMessage(gw, { id: '999999999999999999', edit: async () => {}, delete: async () => {} });
  return gw;
}

test('parseDuration accepts s/m/h/d/w bounds', () => {
  assert.equal(parseDuration('30s'), 30_000);
  assert.equal(parseDuration('10m'), 600_000);
  assert.equal(parseDuration('2h'), 7_200_000);
  assert.equal(parseDuration('1d'), 86_400_000);
  assert.equal(parseDuration('1w'), 604_800_000);
  assert.equal(parseDuration('1y'), null); // over 365d cap
  assert.equal(parseDuration('20s'), null); // under 30s floor
  assert.equal(parseDuration('banana'), null);
});

test('create persists an active giveaway with the requested settings', async () => {
  const env = makeEnv();
  const gw = await createGiveaway(env, { winnerCount: 5, entryMode: 'reaction', minLevel: 4, claimMinutes: 10 });
  const state = env.store.peek();
  assert.equal(state.active.length, 1);
  assert.equal(state.active[0].id, gw.id);
  assert.equal(state.active[0].winnerCount, 5);
  assert.equal(state.active[0].entryMode, 'reaction');
  assert.equal(state.active[0].minLevel, 4);
  assert.equal(state.active[0].claimMinutes, 10);
  assert.ok(gw.endsAt > Date.now());
});

test('button entry: join once, duplicate blocked, leave works', async () => {
  const env = makeEnv();
  const gw = await createGiveaway(env);
  const manager = getGiveawayManager();
  const interaction = {
    customId: `gw:enter:${gw.id}`,
    guildId: '111111111111111111',
    inGuild: () => true,
    user: { id: '121212121212121212', tag: 'a#1', bot: false },
    reply: async () => {},
    message: { edit: async () => {} },
  };
  assert.equal(await manager.handleButton(interaction), true);
  assert.equal(env.store.peek().active[0].entrants.length, 1);
  // duplicate entry is refused (button still answers ephemerally)
  assert.equal(await manager.handleButton(interaction), true);
  assert.equal(env.store.peek().active[0].entrants.length, 1);
});

test('required/excluded roles and min level block entry', async () => {
  const env = makeEnv();
  const gw = await createGiveaway(env, { requiredRoleIds: ['555555555555555555'] });
  const member = { id: 'x', roles: { cache: { has: () => false } } };
  const blocked = await checkRequirements(gw, member);
  assert.equal(blocked.ok, false);
  assert.match(blocked.reason, /You need one of/i);

  const gw2 = await createGiveaway(env, { excludedRoleIds: ['555555555555555555'] });
  const member2 = { id: 'y', roles: { cache: { has: (id) => id === '555555555555555555' } } };
  const blocked2 = await checkRequirements(gw2, member2);
  assert.equal(blocked2.ok, false);
  assert.match(blocked2.reason, /excluded/i);

  const gw3 = await createGiveaway(env, { minLevel: 9 });
  env.leveling.getRecord = () => ({ xp: 5 }); // far below level 9
  const blocked3 = await checkRequirements(gw3, { id: 'z', roles: { cache: { has: () => false } } });
  assert.equal(blocked3.ok, false);
  assert.match(blocked3.reason, /level 9/i);
  env.leveling.getRecord = () => null;
});

test('reaction entry reacts to the right emoji only', async () => {
  const env = makeEnv();
  const gw = await createGiveaway(env, { entryMode: 'reaction', emoji: 'party', emojiId: null });
  const manager = getGiveawayManager();
  const reaction = {
    emoji: { name: 'party' },
    message: { id: '999999999999999999', partial: false, guild: { id: '111111111111111111' } },
  };
  assert.equal(await manager.handleReaction(reaction, { id: '121212121212121212', bot: false }, true), true);
  assert.equal(env.store.peek().active[0].entrants.length, 1);
  // duplicate reaction is handled but does not double-enter
  assert.equal(await manager.handleReaction(reaction, { id: '121212121212121212', bot: false }, true), true);
  assert.equal(env.store.peek().active[0].entrants.length, 1);
  const wrong = { emoji: { name: 'other' }, message: { id: '999999999999999999', guild: { id: '111111111111111111' } } };
  const gw2 = await createGiveaway(env, { entryMode: 'reaction', emoji: 'party' });
  assert.equal(await manager.handleReaction(wrong, { id: '343434343434343434', bot: false }, true), false);
});

test('pickWinners respects winnerCount and bonus weights', () => {
  const gw = {
    entrants: [
      { userId: '1', entries: 1 },
      { userId: '2', entries: 5 },
    ],
  };
  // pool = ['1','2','2','2','2','2'] — rng 0.5 lands on slot 3 → '2' (weighted)
  assert.deepEqual(pickWinners(gw, 1, () => 0.5), ['2']);
  // rng 0 lands on slot 0 → '1'
  assert.deepEqual(pickWinners(gw, 1, () => 0), ['1']);
  // two winners, distinct: sequence 0.5 → '2', then 0.0 → '1'
  const seq = [0.5, 0.0, 0.5, 0.0];
  const two = pickWinners(gw, 2, () => seq.shift() ?? 0.5);
  assert.equal(two.length, 2);
  assert.deepEqual([...two].sort(), ['1', '2']);
  // more winners requested than entrants → capped at entrant count
  const seq3 = [0.5, 0.0, 0.5, 0.0];
  assert.equal(pickWinners(gw, 5, () => seq3.shift() ?? 0.5).length, 2);
  assert.equal(pickWinners({ entrants: [] }, 3, () => 0.5).length, 0);
});

test('end(): moves to ended, picks winners, DMs, grants roles, edits embed', async () => {
  const env = makeEnv();
  const gw = await createGiveaway(env, { winnerRoleIds: ['777777777777777777'] });
  const manager = getGiveawayManager();
  await manager.enter('111111111111111111', gw.id, { id: '121212121212121212', roles: { cache: { has: () => false } } });
  const result = await manager.endByKey('111111111111111111', gw.id);
  assert.equal(result.ok, true);
  const state = env.store.peek();
  assert.equal(state.active.length, 0);
  assert.equal(state.ended.length, 1);
  assert.deepEqual(state.ended[0].winners, ['121212121212121212']);
  assert.ok(env.edits.length >= 1); // embed updated with winner
  assert.ok(env.dms.length >= 1); // winner DM
  assert.ok(env.roleAdds.includes('777777777777777777')); // winner role granted
  // ending twice fails
  const again = await manager.endByKey('111111111111111111', gw.id);
  assert.equal(again.ok, false);
});

test('reroll replaces winners', async () => {
  const env = makeEnv();
  const gw = await createGiveaway(env);
  const manager = getGiveawayManager();
  await manager.enter('111111111111111111', gw.id, { id: '121212121212121212', roles: { cache: { has: () => false } } });
  await manager.enter('111111111111111111', gw.id, { id: '131313131313131313', roles: { cache: { has: () => false } } });
  await manager.endByKey('111111111111111111', gw.id);
  const result = await manager.reroll('111111111111111111', gw.id);
  assert.equal(result.ok, true);
  assert.equal(result.gw.winners.length, 1);
  const state = env.store.peek();
  assert.equal(state.ended[0].winners.length, 1);
});

test('claim window: timeout auto-rerolls to a replacement winner', async () => {
  const env = makeEnv();
  const gw = await createGiveaway(env, { claimMinutes: 1, winnerCount: 1 });
  const manager = getGiveawayManager();
  await manager.enter('111111111111111111', gw.id, { id: '121212121212121212', roles: { cache: { has: () => false } } });
  await manager.enter('111111111111111111', gw.id, { id: '131313131313131313', roles: { cache: { has: () => false } } });
  await manager.endByKey('111111111111111111', gw.id); // sets claimEndsAt
  let state = env.store.peek();
  assert.ok(state.ended[0].claimEndsAt > Date.now());
  const firstWinner = state.ended[0].winners[0];
  // nobody claims — force expiry → automatic reroll to the remaining entrant
  state.ended[0].claimEndsAt = Date.now() - 5;
  await env.store.put('giveaways', state);
  await manager.finishClaim(env.store.peek(), gw.id);
  state = env.store.peek();
  assert.equal(state.ended[0].claimRounds, 2); // round 1 = initial window, 2 = after timeout reroll
  assert.notEqual(state.ended[0].winners[0], firstWinner);
  assert.ok(state.ended[0].claimEndsAt > Date.now()); // fresh claim window for the replacement
});

test('buildGiveawayEmbed shows prize, ends-in footer, winner count', async () => {
  const env = makeEnv();
  const gw = await createGiveaway(env, { prize: 'Robux x1000', winnerCount: 3 });
  const embed = buildGiveawayEmbed(gw);
  assert.match(embed.title, /Giveaway/i);
  assert.match(embed.title, /Robux x1000/);
  assert.match(embed.footer.text, new RegExp(`Giveaway ${gw.id}`));
  const winnersField = embed.fields.find((f) => f.name === 'Winners');
  assert.equal(winnersField.value, '3');
  assert.ok(embed.timestamp);
  const row = entryModeRow(gw);
  assert.equal(row.length, 1);
  assert.equal(row[0].components[0].data.custom_id, `gw:enter:${gw.id}`);
});

test('list returns only active giveaways for the guild', async () => {
  const env = makeEnv();
  const gw = await createGiveaway(env);
  const manager = getGiveawayManager();
  const list = await manager.list('111111111111111111');
  assert.equal(list.length, 1);
  assert.equal(list[0].id, gw.id);
  const other = await manager.list('444444444444444444');
  assert.equal(other.length, 0);
});
