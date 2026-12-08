// ============================================================================
// STRICT SUITE — SCARCITY TIERS (item 6) + LOGS V2 (item 20) +
// SINGLE-EDIT OPTIMIZER (item 14) + TIPS ECONOMY (item 24) + INVENTORY (item 4).
// ============================================================================
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import {
  SCARCITY, SCARCITY_COLORS, SCARCITY_ALIASES, normalizeScarcity,
} from '../data/taxonomy';
import { summarizeLogs, activitySeries } from './logsV2';
import { diffPatch, applyPatch, mergeSectionWrites, enqueueEdit } from './editOptimizer';
import {
  awardTips, spendTips, loadTips, buyCosmetic, ownsCosmetic,
  loadCosmetics, COSMETIC_CATALOG,
} from './tips';
import {
  upsertInventoryItem, removeInventoryItem, exportInventory, importInventory,
} from './inventory';

describe('SCARCITY — operator ladder (A1: Exotic between Rare and Extremely Rare)', () => {
  it('ladder order and multipliers are monotonic except the N/A sentinel', () => {
    const ladder = ['Flooded', 'Very Common', 'Standard', 'Limited', 'Rare', 'Exotic', 'Extremely Rare', '1/1'];
    const values = ladder.map((k) => SCARCITY[k]);
    for (const k of ladder) expect(typeof SCARCITY[k]).toBe('number');
    for (let i = 1; i < values.length; i += 1) expect(values[i]).toBeGreaterThanOrEqual(values[i - 1]);
    expect(SCARCITY['N/A']).toBe(1.0); // neutral sentinel
    expect(Object.keys(SCARCITY)).toHaveLength(9);
  });
  it('"Common" legacy alias resolves to Very Common but is not a tier', () => {
    expect(SCARCITY.Common).toBeUndefined();
    expect(normalizeScarcity('Common')).toBe('Very Common');
    expect(SCARCITY_ALIASES.Common).toBe('Very Common');
    expect(normalizeScarcity('Rare')).toBe('Rare');
  });
  it('every tier has a color', () => {
    for (const key of Object.keys(SCARCITY)) {
      expect(typeof SCARCITY_COLORS[key]).toBe('string');
      expect(SCARCITY_COLORS[key]).toMatch(/^#/);
    }
  });
  it('Exotic sits between Rare and Extremely Rare (flagged assumption A1)', () => {
    expect(SCARCITY.Rare).toBeLessThan(SCARCITY.Exotic);
    expect(SCARCITY.Exotic).toBeLessThan(SCARCITY['Extremely Rare']);
  });
});

describe('LOGS V2 — dynamic contribution analytics', () => {
  const entries = [
    { author: 'ada', at: '2026-12-01T10:00:00Z', kind: 'value', slug: 'cube', oldValue: 100, newValue: 150 },
    { author: 'ada', at: '2026-12-02T10:00:00Z', kind: 'value', slug: 'temple', oldValue: 1000, newValue: 2000 },
    { author: 'bob', at: '2026-12-02T11:00:00Z', kind: 'wiki', slug: 'cube' },
    { author: 'bob', at: '2026-12-03T11:00:00Z', kind: 'wiki', slug: 'temple' },
  ];

  it('computes % contribution that sums to ~100% across editors', () => {
    const s = summarizeLogs(entries);
    expect(s.totalEdits).toBe(4);
    const sum = s.contributors.reduce((n, c) => n + c.editSharePct, 0);
    expect(sum).toBeGreaterThan(99);
    expect(sum).toBeLessThan(101);
    expect(s.contributors[0].author).toBe('ada'); // 2 edits tie? ada 2, bob 2 -> tiebreak movement
  });
  it('value movement shares reflect |delta| magnitude', () => {
    const s = summarizeLogs(entries, { domain: 'value' });
    expect(s.totalValueMovement).toBe(50 + 1000);
    const ada = s.contributors.find((c) => c.author === 'ada');
    expect(ada.valueSharePct).toBe(100);
    expect(ada.valueEdits).toBe(2);
  });
  it('domain filter isolates wiki contributors', () => {
    const s = summarizeLogs(entries, { domain: 'wiki' });
    expect(s.contributors.map((c) => c.author)).toEqual(['bob']);
    expect(s.totalEdits).toBe(2);
    expect(s.contributors[0].wikiEdits).toBe(2);
  });
  it('activeDays and uniqueSlugs aggregate correctly', () => {
    const s = summarizeLogs(entries);
    const ada = s.contributors.find((c) => c.author === 'ada');
    expect(ada.activeDays).toBe(2);
    expect(ada.uniqueSlugs).toBe(2);
    expect(ada.lastActive).toBe('2026-12-02T10:00:00Z');
  });
  it('activitySeries buckets exactly `days` days and counts kinds', () => {
    const series = activitySeries(entries, 30);
    expect(series).toHaveLength(30);
    const total = series.reduce((n, d) => n + d.value + d.wiki, 0);
    expect(total).toBe(4);
  });
});

describe('SINGLE-EDIT OPTIMIZER — delta patches (KV/D1 weight = changed fields only)', () => {
  it('diffPatch emits only changed keys; applyPatch roundtrips', () => {
    const before = { a: 1, b: 2, c: 3 };
    const after = { a: 1, b: 20, d: 4 };
    const patch = diffPatch(before, after);
    expect(patch).toEqual({ b: 20, c: null, d: 4 });
    expect(applyPatch(before, patch)).toEqual(after);
  });
  it('null deletes keys, missing before patches everything', () => {
    expect(applyPatch({ x: 1, y: 2 }, { x: null })).toEqual({ y: 2 });
    expect(diffPatch(null, { a: 1 })).toEqual({ a: 1 });
    expect(diffPatch({ a: 1 }, { a: 1 })).toEqual({});
  });
  it('mergeSectionWrites collapses per-slug entries per section (one write per section)', () => {
    const merged = mergeSectionWrites([
      { section: 'values', slug: 'cube', patch: { value: 5 }, at: 1 },
      { section: 'values', slug: 'cube', patch: { demand: 2 }, at: 2 },
      { section: 'values', slug: 'temple', patch: { value: 9 }, at: 3 },
      { section: 'wiki', slug: 'cube', patch: { desc: 'x' }, at: 4 },
    ]);
    expect(Object.keys(merged)).toHaveLength(2);
    expect(merged.values.cube.patch).toEqual({ value: 5, demand: 2 });
    expect(merged.values.temple.patch).toEqual({ value: 9 });
    expect(merged.wiki.cube.patch).toEqual({ desc: 'x' });
  });
  it('enqueueEdit stores the delta, not the full row (when base known)', () => {
    const queue = enqueueEdit({
      section: 'values', slug: 'cube',
      before: { value: 10, demand: 'high', name: 'Cube' },
      after: { value: 12, demand: 'high', name: 'Cube' },
    });
    expect(queue[0].patch).toEqual({ value: 12 });
    expect(queue[0].row).toBeNull();
  });
});

describe('TIPS ECONOMY — every minigame EXCEPT endless awards tips', () => {
  let store;
  beforeEach(() => {
    store = new Map();
    vi.stubGlobal('localStorage', {
      getItem: (k) => store.get(k) ?? null,
      setItem: (k, v) => store.set(k, String(v)),
      removeItem: (k) => store.delete(k),
    });
    vi.stubGlobal('window', { dispatchEvent: () => {} });
  });
  afterEach(() => vi.unstubAllGlobals());

  it('endless runs award NOTHING (operator rule)', () => {
    expect(awardTips(100, { endless: true })).toBe(0);
    expect(loadTips()).toBe(0);
  });
  it('non-endless runs award and accumulate', () => {
    awardTips(10, { endless: false });
    expect(awardTips(5, { endless: false })).toBe(15);
  });
  it('spend/buy: insufficient balance is rejected without state change', () => {
    awardTips(3, { endless: false });
    const res = buyCosmetic(COSMETIC_CATALOG[0].id); // 25 tips
    expect(res.ok).toBe(false);
    expect(res.error).toMatch(/not enough/);
    expect(loadTips()).toBe(3);
    expect(ownsCosmetic(COSMETIC_CATALOG[0].id)).toBe(false);
  });
  it('buy succeeds once, then reports already-owned', () => {
    awardTips(100, { endless: false });
    const first = buyCosmetic(COSMETIC_CATALOG[0].id);
    expect(first.ok).toBe(true);
    expect(loadTips()).toBe(100 - COSMETIC_CATALOG[0].price);
    expect(loadCosmetics()).toContain(COSMETIC_CATALOG[0].id);
    const second = buyCosmetic(COSMETIC_CATALOG[0].id);
    expect(second.ok).toBe(false);
    expect(second.owned).toBe(true);
    expect(loadTips()).toBe(100 - COSMETIC_CATALOG[0].price); // no double charge
  });
  it('spendTips never goes negative', () => {
    expect(spendTips(10).ok).toBe(false);
    expect(loadTips()).toBe(0);
  });
  it('catalog is unique and well-formed', () => {
    const ids = COSMETIC_CATALOG.map((c) => c.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const c of COSMETIC_CATALOG) {
      expect(c.price).toBeGreaterThan(0);
      expect(['theme', 'effect', 'special']).toContain(c.kind);
    }
  });
});

describe('INVENTORY — pure collection operations + export format', () => {
  it('upsert adds, counts and merges by slug', () => {
    let items = upsertInventoryItem([], { slug: 'cube', name: 'Cube', rarity: 'Normie' });
    items = upsertInventoryItem(items, { slug: 'cube', name: 'Cube', rarity: 'Normie', count: 2 });
    expect(items).toHaveLength(1);
    expect(items[0].count).toBe(3);
    items = upsertInventoryItem(items, { slug: 'temple', name: 'TempleBall', rarity: 'Omegas' });
    expect(items).toHaveLength(2);
  });
  it('remove works by slug and is safe on unknown slugs', () => {
    const items = upsertInventoryItem([], { slug: 'cube', name: 'Cube' });
    expect(removeInventoryItem(items, 'cube')).toEqual([]);
    expect(removeInventoryItem(items, 'nope')).toHaveLength(1);
    expect(removeInventoryItem('bad', 'x')).toEqual([]);
  });
  it('export/import roundtrips and REJECTS invalid payloads', () => {
    const items = [{ slug: 'cube', name: 'Cube', rarity: 'Normie', count: 2, imageUrl: null }];
    const json = exportInventory(items, 'Tester');
    expect(JSON.parse(json).format).toBe('apex-inventory-v1');
    expect(importInventory(json)).toEqual(items);
    expect(() => importInventory('{"nope":1}')).toThrow(/Invalid/);
    expect(() => importInventory('not json')).toThrow();
    // filters malformed entries instead of crashing
    const mixed = importInventory(JSON.stringify({ items: [{ slug: 'ok', name: 'Ok' }, { bad: true }, null] }));
    expect(mixed).toHaveLength(1);
  });
});
