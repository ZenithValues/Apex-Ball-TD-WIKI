import test from 'node:test';
import assert from 'node:assert/strict';
import { buildCatalogFromBundle } from '../src/apexSync.js';
import { handlePrefixCommand, parsePrefixCommand, COMMAND_PREFIX } from '../src/prefixCommands.js';

const catalog = buildCatalogFromBundle({
  valueOverrides: {
    nightmare: {
      name: 'Nightmare',
      rarity: 'Mythic',
      baseValue: 2500000,
      gems: 2500000,
      coins: 5000,
      demand: 'High',
      scarcity: 'Limited',
      trend: 'Rising',
      getsOverpays: 'Yes',
      getsUnderpays: 'No',
    },
  },
});

function makeMessage(content, channelId = '222222222222222222') {
  const replies = [];
  return {
    replies,
    content,
    channelId,
    author: { id: '333333333333333333', tag: 'tester#1', username: 'tester', bot: false },
    guild: { id: '1530341352905379910', members: { fetch: async () => null } },
    channel: { name: 'general' },
    async reply(payload) { replies.push(payload); },
  };
}

const sync = { catalog, siteBaseUrl: 'https://example.test', apexDbUrl: 'https://db.test', stats: { answersSent: 0 }, queueLog() {}, config: { leveling: { enabled: true } }, configStatus: { synced: true, lastSyncAt: new Date().toISOString(), error: '' } };

test('parses only known ! commands and keeps unknown text for auto-answer', () => {
  assert.deepEqual(parsePrefixCommand('!value nightmare'), { command: 'value', args: 'nightmare' });
  assert.deepEqual(parsePrefixCommand('  !help  '), { command: 'help', args: '' });
  assert.equal(parsePrefixCommand('what is nightmare worth?'), null);
  assert.equal(parsePrefixCommand('!'), null);
  assert.equal(parsePrefixCommand('!!value'), null);
});

test('!value replies with the live value embed (rich answer kept for the ! prefix)', async () => {
  const message = makeMessage('!value nightmare');
  const result = await handlePrefixCommand(message, { sync });
  assert.equal(result.handled, true);
  assert.equal(result.replied, true);
  assert.equal(message.replies.length, 1);
  const embed = message.replies[0].embeds[0];
  assert.match(embed.title, /Nightmare/);
  assert.match(embed.fields[0].value, /2\.5M/);
  assert.equal(message.replies[0].allowedMentions.parse.length, 0);
});

test('!help lists commands and unknown !text falls through untouched', async () => {
  const helpMsg = makeMessage('!help');
  const helpRes = await handlePrefixCommand(helpMsg, { sync });
  assert.equal(helpRes.handled, true);
  assert.match(helpMsg.replies[0].embeds[0].description, /leaderboard/);

  const unknownMsg = makeMessage('!definitelynotacommand something');
  const unknownRes = await handlePrefixCommand(unknownMsg, { sync });
  assert.equal(unknownRes.handled, false);
  assert.equal(unknownMsg.replies.length, 0);
});

test('!afford parses budgets with suffixes and !top ranks values', async () => {
  const affordMsg = makeMessage('!afford 3M gems');
  await handlePrefixCommand(affordMsg, { sync });
  assert.match(affordMsg.replies[0].embeds[0].title, /within 3M gems/);

  const topMsg = makeMessage('!top 5');
  await handlePrefixCommand(topMsg, { sync });
  assert.match(topMsg.replies[0].embeds[0].description, /Nightmare/);
});

test('prefix commands honor a per-channel cooldown', async () => {
  const first = makeMessage('!value nightmare', '333000000000000001');
  const second = makeMessage('!value nightmare', '333000000000000001');
  const res1 = await handlePrefixCommand(first, { sync });
  const res2 = await handlePrefixCommand(second, { sync });
  assert.equal(res1.replied, true);
  assert.equal(res2.replied, false, 'second lookup inside the cooldown is swallowed');
  assert.equal(second.replies.length, 0);
});

test('prefix constant stays the classic ! character', () => {
  assert.equal(COMMAND_PREFIX, '!');
});

function makeModHarness(content, channelId = '555000000000000001', { canModerate = true } = {}) {
  const replies = [];
  const kicked = [];
  const banned = [];
  const target = {
    id: '444444444444444444',
    user: { tag: 'bad#2', username: 'bad', bot: false },
    roles: { highest: { comparePositionTo: () => -1 } },
    async kick(reason) { kicked.push(reason); },
    async ban(options) { banned.push(options); },
  };
  const message = {
    content,
    channelId,
    author: { id: '333333333333333333', tag: 'mod#1', username: 'mod', bot: false },
    guild: { id: '1530341352905379910', members: { fetch: async (id) => {
      if (String(id) === target.id) return target;
      if (String(id) === '333333333333333333') return { id: '333333333333333333', user: { tag: 'mod#1', bot: false }, roles: { highest: { comparePositionTo: () => 1 } } };
      return null;
    } } },
    mentions: { members: { first: () => target } },
    member: {
      permissions: { has: () => canModerate },
      roles: { highest: { comparePositionTo: () => 1 } },
    },
    channel: { name: 'mod-channel' },
    async reply(payload) { replies.push(payload); },
  };
  const state = {
    store: {},
    async get(key) { return this.store[key] ?? null; },
    async put(key, value) { this.store[key] = value; return true; },
  };
  const client = { user: { id: '999999999999999999' }, channels: { async fetch() { return null; } } };
  return { message, state, client, kicked, banned, target, replies };
}

test('!kick requires the Kick Members permission and kicks with the reason', async () => {
  const denied = makeModHarness('!kick <@444444444444444444> spam', '555000000000000010', { canModerate: false });
  const deniedRes = await handlePrefixCommand(denied.message, { sync, client: denied.client, state: denied.state });
  assert.equal(deniedRes.replied, true);
  assert.match(denied.replies[0].content, /KickMembers/);
  assert.equal(denied.kicked.length, 0);

  const ok = makeModHarness('!kick <@444444444444444444> raid spam', '555000000000000011');
  const okRes = await handlePrefixCommand(ok.message, { sync, client: ok.client, state: ok.state });
  assert.equal(okRes.handled, true);
  assert.deepEqual(ok.kicked, ['raid spam']);
  assert.match(ok.replies[0].content, /Kicked \*\*bad#2\*\*/);
});

test('!kick without a target shows usage and self-targeting is refused', async () => {
  const usage = makeModHarness('!kick', '555000000000000012');
  await handlePrefixCommand(usage.message, { sync, client: usage.client, state: usage.state });
  assert.match(usage.replies[0].content, /Usage:/);

  const self = makeModHarness('!kick <@333333333333333333> nope', '555000000000000013');
  await handlePrefixCommand(self.message, { sync, client: self.client, state: self.state });
  assert.match(self.replies[0].content, /yourself/);
  assert.equal(self.kicked.length, 0);
});

test('!ban with a duration persists a pending auto-unban and keeps the reason', async () => {
  const h = makeModHarness('!ban <@444444444444444444> 10m raiding', '555000000000000014');
  const before = Date.now();
  const res = await handlePrefixCommand(h.message, { sync, client: h.client, state: h.state });
  assert.equal(res.handled, true);
  assert.equal(h.banned.length, 1);
  assert.equal(h.banned[0].reason, 'raiding');
  const pending = h.state.store.pendingBans;
  assert.equal(pending.length, 1);
  assert.equal(pending[0].userId, '444444444444444444');
  assert.ok(pending[0].until >= before + 600000 && pending[0].until <= Date.now() + 600000 + 5000);
  assert.match(h.replies[0].content, /Auto-unban/);
});

test('!ban without a duration is permanent and stores no pending entry', async () => {
  const h = makeModHarness('!ban <@444444444444444444> token scam', '555000000000000015');
  await handlePrefixCommand(h.message, { sync, client: h.client, state: h.state });
  assert.equal(h.banned[0].reason, 'token scam');
  assert.equal(h.state.store.pendingBans, undefined);
  assert.doesNotMatch(h.replies[0].content, /Auto-unban/);
});

test('!warn records warnings and !warnings lists them', async () => {
  const h = makeModHarness('!warn <@444444444444444444> advertising', '555000000000000016');
  const res = await handlePrefixCommand(h.message, { sync, client: h.client, state: h.state });
  assert.equal(res.handled, true);
  const stored = h.state.store.warns['1530341352905379910']['444444444444444444'];
  assert.equal(stored.length, 1);
  assert.equal(stored[0].reason, 'advertising');
  assert.equal(stored[0].by, '333333333333333333');
  assert.match(h.replies[0].content, /\*\*1\*\* warning/);

  const list = makeModHarness('!warnings <@444444444444444444>', '555000000000000017');
  list.state.store = JSON.parse(JSON.stringify(h.state.store));
  const listRes = await handlePrefixCommand(list.message, { sync, client: list.client, state: list.state });
  assert.equal(listRes.replied, true);
  const embed = list.replies[0].embeds[0];
  assert.match(embed.description, /advertising/);
  assert.match(embed.footer.text, /1 total/);
});

test('!help now lists the moderation commands', async () => {
  const h = makeModHarness('!help', '555000000000000018');
  await handlePrefixCommand(h.message, { sync, client: h.client, state: h.state });
  const embed = h.replies[0].embeds[0];
  assert.match(embed.description, /!kick/);
  assert.match(embed.description, /!ban/);
  assert.match(embed.description, /!warn/);
  assert.match(embed.description, /!warnings/);
});
