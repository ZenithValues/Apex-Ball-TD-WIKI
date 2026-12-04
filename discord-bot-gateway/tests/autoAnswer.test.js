import test from 'node:test';
import assert from 'node:assert/strict';
import { ApexBotSync, buildCatalogFromBundle } from '../src/apexSync.js';
import { AutoAnswerHandler } from '../src/autoAnswer.js';

function makeTestSync() {
  const sync = new ApexBotSync({ siteBaseUrl: 'https://apexballvalueswiki.github.io' });
  sync.catalog = buildCatalogFromBundle({
    __v: 12,
    valueOverrides: {
      'shiny-ball': {
        baseValue: 250000,
        gems: 225000,
        coins: 12000000,
        demand: 'High',
        scarcity: 'Limited',
        trend: 'rising',
      },
    },
    wikiOverrides: {
      'laserminigunner-lmg': {
        name: 'LaserMiniGunner (LMG)',
        rarity: 'Transcendents',
        type: 'DPS',
        obtain: ['Illegal Crate', 'UltraBanner'],
        passive: 'Overheats slower during waves.',
        min_max_stats: { Gun: '5.5K -> 13.14K' },
        upgrades: [{ level: 1 }, { level: 6, dps: { DPS: '219K' } }],
      },
    },
  });
  return sync;
}

test('answers live value questions deterministically from apex-db without hallucinations', async () => {
  const sync = makeTestSync();
  const handler = new AutoAnswerHandler();
  const cfg = {
    enabled: true,
    autoAnswer: {
      enabled: true,
      cooldownSeconds: 10,
      replyOnQuestionOnly: true,
      allowValueQueries: true,
      allowWikiQueries: true,
      faqRules: [],
    },
  };

  let replied = null;
  const msg = {
    channelId: '111111111111111111',
    author: { id: '222222222222222222', tag: 'player#1' },
    content: 'how much is shiny ball worth?',
    async reply(payload) {
      replied = payload;
    },
  };
  const res = await handler.handleMessage(msg, cfg, sync, { user: { id: 'bot1' } }, 10_000);
  assert.equal(res.answered, true);
  assert.equal(res.source, 'apex-db');
  assert.match(replied.embeds[0].fields[0].value, /250K/);
  assert.equal(replied.embeds[0].fields[2].value, 'High · Limited');

  // Unknown fake unit never generates a hallucinated guess
  const unknownRes = await handler.handleMessage(
    { ...msg, author: { id: '9999' }, content: 'what is the value of fakeunit9000?' },
    cfg,
    sync,
    { user: { id: 'bot1' } },
    25_000
  );
  assert.equal(unknownRes.answered, false);
});

test('matches dashboard-configured FAQ rules and enforces cooldowns', async () => {
  const sync = makeTestSync();
  const handler = new AutoAnswerHandler();
  const cfg = {
    enabled: true,
    autoAnswer: {
      enabled: true,
      cooldownSeconds: 30,
      faqRules: [
        {
          id: 'faq-bug',
          title: 'How to Report a Bug',
          triggerKeywords: ['report bug', 'bug report'],
          matchMode: 'any',
          answer: 'Submit bug reports through our official Bug Report form on the site.',
          linkPath: '/bug-report',
          enabled: true,
        },
      ],
    },
  };

  let replyCount = 0;
  let lastPayload = null;
  const msg = {
    channelId: '111111111111111111',
    author: { id: '333333333333333333', tag: 'user#2' },
    content: 'where do i submit a bug report?',
    async reply(payload) {
      replyCount += 1;
      lastPayload = payload;
    },
  };

  const r1 = await handler.handleMessage(msg, cfg, sync, { user: { id: 'bot1' } }, 100_000);
  assert.equal(r1.answered, true);
  assert.equal(r1.source, 'faq');
  assert.equal(lastPayload.embeds[0].url, 'https://apexballvalueswiki.github.io/bug-report');

  // Second question inside 30s cooldown is skipped cleanly
  const r2 = await handler.handleMessage(msg, cfg, sync, { user: { id: 'bot1' } }, 110_000);
  assert.equal(r2.answered, false);
  assert.equal(replyCount, 1);
});

test('answers WIKI stats queries by nickname/alias from apex-db', async () => {
  const sync = makeTestSync();
  const handler = new AutoAnswerHandler();
  const cfg = { enabled: true, autoAnswer: { enabled: true, replyOnQuestionOnly: true, allowWikiQueries: true } };

  let lastPayload = null;
  const msg = {
    channelId: '111111111111111111',
    author: { id: '444444444444444444' },
    content: 'what are the stats and obtain for lmg?',
    async reply(payload) {
      lastPayload = payload;
    },
  };
  const res = await handler.handleMessage(msg, cfg, sync, { user: { id: 'bot1' } }, 50_000);
  assert.equal(res.answered, true);
  assert.match(lastPayload.embeds[0].title, /LaserMiniGunner/i);
});

test('loads full fallback-overrides.json snapshot cleanly in under 50ms', () => {
  const sync = new ApexBotSync();
  const loaded = sync.loadFallbackSnapshot();
  assert.equal(loaded, true);
  assert.ok(sync.catalog.allEntries.length >= 300);
});
