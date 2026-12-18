import test from 'node:test';
import assert from 'node:assert/strict';
import { SLASH_COMMANDS, handleSlashCommand } from '../src/slashCommands.js';

test('requested commands are registered and value lookups autocomplete', () => {
  for (const name of ['value', 'price', 'demand', 'scarcity', 'wiki', 'afford', 'purge', 'slowmode', 'xp', 'rewards', 'leaderboard']) assert.ok(SLASH_COMMANDS.some((c) => c.name === name), name);
  for (const name of ['value', 'price', 'demand', 'scarcity']) assert.equal(SLASH_COMMANDS.find((c) => c.name === name).options[0].autocomplete, true);
});

test('afford ranks matching currency within budget and skips special values', async () => {
  let reply;
  const interaction = { commandName: 'afford', options: { getString: (key) => key === 'budget' ? '2M' : 'gems' }, reply: async (r) => { reply = r; } };
  const catalog = { allEntries: [{ kind:'unit', name:'A', value:{ gems: 1000000 } }, {kind:'unit', name:'B', value:{gems: 3000000}}, {kind:'unit', name:'C', value:{gems:'O/C'}}] };
  await handleSlashCommand(interaction, { catalog });
  assert.match(reply.embeds[0].description, /A/);
  assert.doesNotMatch(reply.embeds[0].description, /B|C/);
});

test('moderation refuses a user without the needed permission', async () => {
  let reply;
  await handleSlashCommand({ commandName: 'purge', inGuild: () => true, memberPermissions: { has: () => false }, reply: async (r) => { reply = r; } }, {});
  assert.equal(reply.ephemeral, true);
  assert.match(reply.content, /ManageMessages/);
});

test('afford pagination shows other units on subsequent pages', async () => {
  const { buildAffordPage } = await import('../src/slashCommands.js');
  const entries = Array.from({ length: 12 }, (_, i) => ({ kind: 'unit', name: `Unit ${i}`, value: { gems: i + 1 } }));
  const first = buildAffordPage({ catalog: { allEntries: entries } }, 100, 'gems');
  assert.equal(first.components[0].components[0].disabled, true);
  assert.match(first.embeds[0].footer.text, /Page 1 of 2/);
  const second = buildAffordPage({ catalog: { allEntries: entries } }, 100, 'gems', 1);
  assert.match(second.embeds[0].footer.text, /Page 2 of 2/);
  assert.equal(second.components[0].components[1].disabled, true);
});

test('Arcane-style leveling commands are registered with periods and rewards', () => {
  const leaderboard = SLASH_COMMANDS.find((c) => c.name === 'leaderboard');
  const period = leaderboard.options.find((o) => o.name === 'period');
  assert.ok(period, 'leaderboard gains a period option');
  assert.deepEqual(period.choices.map((c) => c.value), ['all', 'weekly', 'monthly']);
  assert.ok(SLASH_COMMANDS.some((c) => c.name === 'rewards'));
  const xp = SLASH_COMMANDS.find((c) => c.name === 'xp');
  assert.ok(xp, '/xp exists');
  assert.equal(xp.default_member_permissions, '32', 'Manage Server required');
  assert.deepEqual(xp.options.find((o) => o.name === 'action').choices.map((c) => c.value), ['add', 'remove', 'set', 'reset']);
});

test('/xp refuses non-managers and applies adjustments for managers', async () => {
  let reply;
  const leveling = {
    loaded: true,
    async adminAdjustXp(guildId, userId, action, amount) {
      assert.equal(guildId, '123123123123123123');
      assert.equal(action, 'add');
      assert.equal(amount, 250);
      return { xp: 250, level: 1, previousXp: 0 };
    },
  };
  const denied = {
    commandName: 'xp',
    inGuild: () => true,
    memberPermissions: { has: () => false },
    reply: async (r) => { reply = r; },
  };
  await handleSlashCommand(denied, {}, leveling);
  assert.match(reply.content, /Manage Server/);

  const allowed = {
    commandName: 'xp',
    guildId: '123123123123123123',
    inGuild: () => true,
    memberPermissions: { has: () => true },
    options: {
      getString: (key, req) => (key === 'action' ? 'add' : null),
      getUser: (key, req) => (key === 'member' ? { id: '444444444444444444' } : null),
      getInteger: (key) => (key === 'amount' ? 250 : null),
    },
    reply: async (r) => { reply = r; },
  };
  await handleSlashCommand(allowed, {}, leveling);
  assert.match(reply.content, /250/);
});

test('/rewards lists configured role rewards', async () => {
  let reply;
  const sync = { config: { leveling: { enabled: true, roleRewards: [{ level: 5, roleId: '700000000000000002' }, { level: 1, roleId: '700000000000000001' }] } } };
  await handleSlashCommand({ commandName: 'rewards', reply: async (r) => { reply = r; } }, sync, { loaded: true });
  const description = reply.embeds[0].description;
  assert.match(description, /Level \*\*1\*\*/);
  assert.ok(description.indexOf('Level **1**') < description.indexOf('Level **5**'), 'rewards sort by level');
});
