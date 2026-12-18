import test from 'node:test';
import assert from 'node:assert/strict';
import { defaultBotConfig } from '../src/apexSync.js';
import { handleAutoReactions } from '../src/autoReact.js';
import { ModerationHandler } from '../src/moderation.js';

test('moderates scam links and rapid spam while strictly exempting staff', async () => {
  const mod = new ModerationHandler();
  const base = defaultBotConfig();
  const cfg = {
    ...base,
    modLogChannelId: '222222222222222222',
    moderation: {
      ...base.moderation,
      enabled: true,
      blockScamLinks: true,
      blockDiscordInvites: true,
      blockedWords: ['badscam'],
      maxMentions: 3,
      spamMaxMessages: 3,
      spamWindowSeconds: 5,
    },
  };

  const sync = { stats: { modActions: 0 }, queueLog() {} };
  let deleted = false;
  let timedOut = false;
  let modLogPayload = null;
  const client = {
    channels: {
      async fetch() {
        return { async send(payload) { modLogPayload = payload; } };
      },
    },
  };

  const scamRes = await mod.handleMessage(
    {
      channelId: '111111111111111111',
      channel: { name: 'general' },
      content: 'claim free nitro https://dlscord.com/gift',
      author: { id: '999', tag: 'spammer#1' },
      member: {
        id: '999',
        user: { id: '999' },
        guild: { ownerId: '1' },
        permissions: { has: () => false },
        moderatable: true,
        async timeout() {
          timedOut = true;
        },
      },
      async delete() {
        deleted = true;
      },
    },
    cfg,
    sync,
    client,
    10_000
  );

  assert.equal(scamRes.moderated, true);
  assert.equal(scamRes.violation.rule, 'scam_phish');
  assert.equal(deleted, true);
  assert.equal(timedOut, true);
  assert.equal(sync.stats.modActions, 1);
  const moderationEmbed = modLogPayload.embeds[0];
  assert.equal(moderationEmbed.color, 0xef4444);
  assert.ok(moderationEmbed.fields.filter((field) => field.name !== 'Severity').every((field) => field.inline === false));
  assert.equal(moderationEmbed.fields[3].name, 'Severity');
  assert.match(moderationEmbed.fields[3].value, /Moderate/);
  assert.match(moderationEmbed.fields[4].value, /🟢 Deleted/);
  assert.match(moderationEmbed.fields[4].value, /🔴 Timed out/);

  // Staff member posting discord.gg invite is never moderated
  const staffRes = await mod.handleMessage(
    {
      channelId: '111111111111111111',
      content: 'Join our partner discord.gg/apex',
      author: { id: '2', tag: 'mod#1' },
      member: {
        id: '2',
        user: { id: '2' },
        guild: { ownerId: '1' },
        permissions: { has: (p) => p === 'Administrator' },
      },
      async delete() {
        throw new Error('Should never delete staff messages');
      },
    },
    cfg,
    sync,
    null,
    11_000
  );
  assert.equal(staffRes.moderated, false);
});

test('auto-reacts with configured emojis and creates discussion thread when enabled', async () => {
  const cfg = {
    enabled: true,
    autoReact: {
      enabled: true,
      rules: [
        {
          id: 'suggestions',
          channelId: '123456789012345678',
          emojis: ['👍', '👎'],
          keywordFilter: '',
          createThread: true,
          threadNamePrefix: 'Suggestion',
          enabled: true,
        },
      ],
    },
  };

  const added = [];
  let threadTitle = '';
  const sync = { stats: { reactionsAdded: 0 } };
  const res = await handleAutoReactions(
    {
      channelId: '123456789012345678',
      content: 'Add a shiny trade filter!',
      author: { bot: false, username: 'PlayerOne' },
      async react(e) {
        added.push(e);
      },
      async startThread(opts) {
        threadTitle = opts.name;
      },
    },
    cfg,
    sync
  );

  assert.equal(res.reacted, true);
  assert.deepEqual(added, ['👍', '👎']);
  assert.equal(res.threadCreated, true);
  assert.match(threadTitle, /^Suggestion:/);
  assert.equal(sync.stats.reactionsAdded, 2);
});

test('different severities get different timeouts: mild deletes only, severe gets 24h', async () => {
  const mod = new ModerationHandler();
  const cfg = defaultBotConfig();
  const sync = { stats: { modActions: 0 }, queueLog() {} };
  const client = { channels: { async fetch() { return { async send() {} }; } } };
  const timeouts = [];
  const makeMessage = (content) => ({
    channelId: '111111111111111111',
    channel: { name: 'general' },
    content,
    author: { id: '998', tag: 'user#2' },
    member: {
      id: '998',
      user: { id: '998' },
      guild: { ownerId: '1' },
      permissions: { has: () => false },
      moderatable: true,
      async timeout(ms) { timeouts.push(ms); },
    },
    async delete() {},
  });

  const mildRes = await mod.handleMessage(makeMessage('well damn it'), cfg, sync, client, 20_000);
  assert.equal(mildRes.moderated, true);
  assert.equal(mildRes.violation.tier, 'mild');
  assert.equal(mildRes.timedOut, false, 'mild tier deletes without a timeout by default');

  const severeRes = await mod.handleMessage(makeMessage('you are a ch1nk'), cfg, sync, client, 30_000);
  assert.equal(severeRes.moderated, true);
  assert.equal(severeRes.violation.tier, 'severe');
  assert.equal(severeRes.timedOut, true, 'severe tier must timeout');
  assert.equal(timeouts[0], 1440 * 60_000, 'severe default is 24 hours');

  const standardRes = await mod.handleMessage(makeMessage('what the fuck'), cfg, sync, client, 40_000);
  assert.equal(standardRes.violation.tier, 'moderate');
  assert.equal(standardRes.timedOut, true);
  assert.equal(timeouts[1], 10 * 60_000, 'standard tier keeps the configured 10 minutes');

  // Dashboard overrides win over defaults.
  assert.equal(mod.resolveTimeoutMinutes({ tier: 'severe' }, { moderation: { severeTimeoutMinutes: 60 } }), 60);
  assert.equal(mod.resolveTimeoutMinutes({ tier: 'mild' }, { moderation: { mildTimeoutMinutes: 5 } }), 5);
  assert.equal(mod.resolveTimeoutMinutes({ tier: 'moderate' }, { moderation: { timeoutMinutes: 3 } }), 3);
});
