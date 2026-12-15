import test from 'node:test';
import assert from 'node:assert/strict';
import { SLASH_COMMANDS, handleSlashCommand } from '../src/slashCommands.js';

test('requested commands are registered and value lookups autocomplete', () => {
  for (const name of ['value', 'price', 'demand', 'scarcity', 'wiki', 'afford', 'purge', 'slowmode']) assert.ok(SLASH_COMMANDS.some((c) => c.name === name), name);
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
