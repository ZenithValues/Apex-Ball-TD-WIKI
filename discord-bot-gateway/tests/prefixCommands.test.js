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
