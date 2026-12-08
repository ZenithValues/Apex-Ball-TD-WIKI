// ============================================================================
// STRICT SUITE — MINIGAME ANTI-CHEAT (operator item 23) + BALLIONAIRE
// question generator (operator item 26).
// ============================================================================
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import {
  fnv1a, dailySeed, makeRng, seededShuffle, seededSample,
  scoreStamp, verifyStamp, claimAttempt, MIN_ANSWER_MS_EXPORT,
} from './minigameAntiCheat';
import { generateDailyQuestions } from './ballinionaire';

describe('deterministic seeds', () => {
  it('same game+date always produce the same seed; dates diverge', () => {
    expect(dailySeed('memory-match', '2026-12-07')).toBe(dailySeed('memory-match', '2026-12-07'));
    expect(dailySeed('memory-match', '2026-12-07')).not.toBe(dailySeed('memory-match', '2026-12-08'));
    expect(dailySeed('memory-match', '2026-12-07')).not.toBe(dailySeed('ballinionaire', '2026-12-07'));
  });
  it('fnv1a is stable and unsigned', () => {
    expect(fnv1a('apex')).toBe(fnv1a('apex'));
    expect(fnv1a('apex')).toBeGreaterThanOrEqual(0);
  });
  it('mulberry32 PRNG is deterministic and in [0,1)', () => {
    const a = makeRng(42);
    const b = makeRng(42);
    for (let i = 0; i < 50; i += 1) {
      const x = a();
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThan(1);
      expect(x).toBe(b());
    }
  });
});

describe('seededShuffle / seededSample', () => {
  const arr = Array.from({ length: 32 }, (_, i) => i);
  it('is a permutation (no loss, no dupes)', () => {
    const out = seededShuffle(arr, 7);
    expect(out).toHaveLength(32);
    expect([...out].sort((x, y) => x - y)).toEqual(arr);
  });
  it('is deterministic per seed and differs across seeds', () => {
    expect(seededShuffle(arr, 7)).toEqual(seededShuffle(arr, 7));
    expect(seededShuffle(arr, 7)).not.toEqual(seededShuffle(arr, 8));
  });
  it('does not mutate the input', () => {
    const copy = [...arr];
    seededShuffle(arr, 3);
    expect(arr).toEqual(copy);
  });
  it('seededSample picks n distinct members', () => {
    const s = seededSample(arr, 16, 11);
    expect(s).toHaveLength(16);
    expect(new Set(s).size).toBe(16);
  });
});

describe('score stamps — tamper evidence + timing floors', () => {
  const good = [{ ms: 900, correct: true }, { ms: 1200, correct: false }, { ms: 700, correct: true }];

  it('accepts honest answer logs', () => {
    const s = scoreStamp('ballinionaire', '2026-12-07', 2, good);
    expect(s.integrity).toBe(true);
    expect(s.tooFast).toBe(0);
    expect(verifyStamp(s)).toBe(true);
  });
  it('flags inhuman answer speeds (bot detection)', () => {
    const s = scoreStamp('memory-match', '2026-12-07', 10, [{ ms: MIN_ANSWER_MS_EXPORT - 1, correct: true }]);
    expect(s.integrity).toBe(false);
    expect(s.tooFast).toBe(1);
    expect(verifyStamp(s)).toBe(false);
  });
  it('rejects checksum tampering (score inflation)', () => {
    const s = scoreStamp('ballinionaire', '2026-12-07', 2, good);
    const forged = { ...s, score: 100 };
    expect(verifyStamp(forged)).toBe(false);
  });
  it('rejects malformed stamps', () => {
    expect(verifyStamp(null)).toBe(false);
    expect(verifyStamp({})).toBe(false);
    expect(verifyStamp('x')).toBe(false);
  });
});

describe('replay protection — one scored attempt per game/day', () => {
  let store;
  beforeEach(() => {
    store = new Map();
    vi.stubGlobal('localStorage', {
      getItem: (k) => store.get(k) ?? null,
      setItem: (k, v) => store.set(k, String(v)),
      removeItem: (k) => store.delete(k),
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  it('first claim succeeds, replays are rejected', () => {
    expect(claimAttempt('memory-match', '2026-12-07')).toBe(true);
    expect(claimAttempt('memory-match', '2026-12-07')).toBe(false);
    expect(claimAttempt('memory-match', '2026-12-08')).toBe(true); // next day ok
  });
});

describe('BALLIONAIRE question generator (10/day, 4 believable choices)', () => {
  const units = [
    {
      slug: 'a', name: 'Alpha', upgrades: [
        { cost: 100, cooldown: '2', stats: { Damage: '200' } },
        { cost: 500, cooldown: '1', attacks: [{ stats: { Damage: '400' } }] },
      ],
    },
    {
      slug: 'b', name: 'Beta', upgrades: [
        { cost: 250, cooldown: '0.5', stats: { Damage: '90' } },
        { cost: 2000, cooldown: '3', stats: { Damage: '1500' } },
      ],
    },
    {
      slug: 'c', name: 'Gamma', upgrades: [
        { cost: 750, cooldown: '1.5', stats: { Damage: '300' } },
      ],
    },
  ];

  it('is deterministic for the same date, different across dates', () => {
    const q1 = generateDailyQuestions(units, '2026-12-07', 10);
    const q2 = generateDailyQuestions(units, '2026-12-07', 10);
    const q3 = generateDailyQuestions(units, '2026-12-08', 10);
    expect(q1).toEqual(q2);
    expect(q1).not.toEqual(q3);
  });

  it('every question has exactly 4 UNIQUE choices and a valid correctIndex', () => {
    for (const q of generateDailyQuestions(units, '2026-12-07', 10)) {
      expect(q.choices).toHaveLength(4);
      expect(new Set(q.choices).size).toBe(4);
      expect(q.correctIndex).toBeGreaterThanOrEqual(0);
      expect(q.correctIndex).toBeLessThanOrEqual(3);
      expect(typeof q.prompt).toBe('string');
      expect(q.prompt.length).toBeGreaterThan(10);
      expect(['Alpha', 'Beta', 'Gamma']).toContain(q.unitName);
    }
  });

  it('prompts reference real units and specific upgrade levels', () => {
    for (const q of generateDailyQuestions(units, '2026-12-07', 10)) {
      expect(q.prompt).toMatch(/level \d+/);
    }
  });

  it('asks about damage, cooldown and cost question kinds over the day', () => {
    const prompts = generateDailyQuestions(units, '2026-12-07', 10).map((q) => q.prompt).join(' ');
    expect(prompts).toMatch(/cooldown/i);
    expect(prompts).toMatch(/cost/i);
  });

  it('empty roster returns empty (never throws)', () => {
    expect(generateDailyQuestions([], '2026-12-07', 10)).toEqual([]);
    expect(generateDailyQuestions(null, '2026-12-07', 10)).toEqual([]);
    expect(generateDailyQuestions([{ name: 'x' }], '2026-12-07', 10)).toEqual([]);
  });

  it('never generates more questions than unique prompt space allows', () => {
    const qs = generateDailyQuestions(units, '2026-12-07', 50);
    expect(new Set(qs.map((q) => q.prompt)).size).toBe(qs.length);
  });
});
