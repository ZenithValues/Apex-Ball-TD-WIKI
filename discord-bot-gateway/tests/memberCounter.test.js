import test from 'node:test';
import assert from 'node:assert/strict';
import { MemberCounter } from '../src/memberCounter.js';

test('voice counter channel is renamed to "Members: N"', async () => {
  let renamed = null;
  const channel = {
    name: 'members-60',
    async setName(next) { renamed = next; },
  };
  const client = { channels: { async fetch() { return channel; } } };
  const counter = new MemberCounter({
    client,
    channelId: '1530530387095326820',
    debounceMs: 1,
    logger: { info() {}, warn() {} },
  });
  counter.scheduleRename({ id: '1530341352905379910' }, 60, '1530530387095326820');
  await new Promise((resolve) => setTimeout(resolve, 25));
  assert.equal(renamed, 'Members: 60');
  counter.stop();
});

test('no rename call happens when the name is already correct', async () => {
  let calls = 0;
  const channel = { name: 'Members: 60', async setName() { calls += 1; } };
  const client = { channels: { async fetch() { return channel; } } };
  const counter = new MemberCounter({ client, debounceMs: 1, logger: { info() {}, warn() {} } });
  counter.scheduleRename({ id: '1530341352905379910' }, 60, '1530530387095326820');
  await new Promise((resolve) => setTimeout(resolve, 25));
  assert.equal(calls, 0);
  counter.stop();
});
