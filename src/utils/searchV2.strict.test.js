// ============================================================================
// STRICT SUITE, SEARCH MENU V2 (operator item 9): fuzzy index + typo corpus.
// ============================================================================
import { describe, it, expect } from 'vitest';
import {
  editDistance, normalizeQuery, fuzzyScore, buildSearchIndex, searchIndex,
  TYPO_CORPUS, SEARCH_TARGETS,
} from './unifiedSearch';

describe('editDistance (Damerau-Levenshtein with transpositions)', () => {
  it('exact = 0, single edits = 1', () => {
    expect(editDistance('temple', 'temple')).toBe(0);
    expect(editDistance('temple', 'tempel')).toBe(1); // transposition
    expect(editDistance('temple', 'templee')).toBe(1);
    expect(editDistance('temple', 'tample')).toBe(1);
    expect(editDistance('temple', 'tmpl')).toBe(2);
  });
  it('bails out beyond max', () => {
    expect(editDistance('abc', 'zzzzzzzz', 3)).toBe(4);
  });
});

describe('typo corpus normalization', () => {
  it('fixes known misspellings including inside multi-word queries', () => {
    expect(normalizeQuery('templebal')).toBe('templeball');
    expect(normalizeQuery('templebll')).toBe('templeball');
    expect(normalizeQuery('achivements page')).toBe('achievements page');
    expect(normalizeQuery('vlaues calc')).toBe('values calculator');
    expect(normalizeQuery('invenotry')).toBe('inventory');
  });
  it('leaves clean queries alone', () => {
    expect(normalizeQuery('TempleBall')).toBe('templeball');
    expect(normalizeQuery('  Trade   Calculator ')).toBe('trade calculator');
  });
  it('corpus keys are all lowercase strings mapping to strings', () => {
    for (const [k, v] of Object.entries(TYPO_CORPUS)) {
      expect(typeof k).toBe('string');
      expect(k).toBe(k.toLowerCase());
      expect(typeof v).toBe('string');
    }
  });
});

describe('fuzzyScore', () => {
  it('ranks exact > prefix > substring > near-miss', () => {
    const exact = fuzzyScore('cube', 'Cube');
    const prefix = fuzzyScore('cu', 'Cube');
    const substr = fuzzyScore('ub', 'Cube');
    const typo = fuzzyScore('cub', 'Cube');
    expect(exact).toBe(100);
    expect(prefix).toBeGreaterThan(substr);
    expect(typo).toBeGreaterThanOrEqual(substr);
    expect(typo).toBeGreaterThan(40); // typo still surfaces
  });
  it('word-level typos score well ("templebal" -> "TempleBall")', () => {
    expect(fuzzyScore('templebal', 'TempleBall')).toBeGreaterThan(55);
    expect(fuzzyScore('wukon', 'Wukong')).toBeGreaterThan(40);
    expect(fuzzyScore('golen', 'Frost Golem')).toBeGreaterThan(30);
  });
  it('empty inputs score 0', () => {
    expect(fuzzyScore('', 'x')).toBe(0);
    expect(fuzzyScore('x', '')).toBe(0);
    expect(fuzzyScore(null, null)).toBe(0);
  });
  it('unrelated strings stay below the surfacing threshold', () => {
    expect(fuzzyScore('zzzqqq', 'TempleBall')).toBeLessThan(30);
    expect(fuzzyScore('xyzzy', 'Calculator')).toBeLessThan(30);
  });
});

describe('index + query, every product surface is reachable', () => {
  const units = [
    { slug: 'templeball', name: 'TempleBall', rarity: 'Omegas' },
    { slug: 'cube', name: 'Cube', rarity: 'Normie' },
    { slug: 'shiny-templeball', name: 'TempleBall', rarity: 'Shiny Omegas' },
  ];
  const items = [{ slug: 'frost-key', name: 'Frost Key', group: 'artifacts' }];
  const index = buildSearchIndex({ units, values: units, items });

  it('covers tools, editors, games and both data domains', () => {
    const targets = SEARCH_TARGETS.map((t) => t.to);
    for (const must of ['/values/calculator', '/values/afford', '/values/inventory', '/values/card', '/theme-editor?tab=shop',
      '/minigames/ballinionaire', '/minigames/memory-match', '/admin', '/search', '/wiki/compare']) {
      expect(targets).toContain(must);
    }
    expect(index.some((e) => e.subtitle?.startsWith('WIKI'))).toBe(true);
    expect(index.some((e) => e.subtitle?.startsWith('VALUES'))).toBe(true);
    expect(index.some((e) => e.subtitle?.startsWith('ITEM'))).toBe(true);
    expect(index.some((e) => e.subtitle === 'editor')).toBe(true);
  });

  it('finds units through typos and tools through aliases', () => {
    expect(searchIndex(index, 'templebal')[0].title).toBe('TempleBall');
    expect(searchIndex(index, 'calc')[0].to).toBe('/values/calculator');
    expect(searchIndex(index, 'invenotry')[0].to).toBe('/values/inventory');
    expect(searchIndex(index, 'achivements')[0].to).toBe('/achievements');
  });

  it('ranked results are score-descending, capped at limit, deduped ids', () => {
    const res = searchIndex(index, 'templeball', 5);
    expect(res.length).toBeLessThanOrEqual(5);
    for (let i = 1; i < res.length; i += 1) expect(res[i - 1].score).toBeGreaterThanOrEqual(res[i].score);
    expect(new Set(res.map((r) => r.id)).size).toBe(res.length);
  });

  it('no-hit queries return empty (never garbage)', () => {
    expect(searchIndex(index, 'qqqzzzjjj')).toEqual([]);
  });

  it('value pages and wiki pages for the same unit are distinct entries', () => {
    const res = searchIndex(index, 'cube', 10);
    const tos = res.map((r) => r.to);
    expect(tos).toContain('/values/units/Normie/cube');
    expect(tos).toContain('/wiki/units/Normie/cube');
  });
});

describe('typos on the tail of a concatenated unit name', () => {
  // Ball TD names run the root into a suffix ("KrampusBall"), so a typo in the
  // last letter of the root leaves the full name several edits away. These are
  // the queries players actually type.
  it('still surfaces the unit', () => {
    expect(fuzzyScore('krampuss', 'KrampusBall')).toBeGreaterThanOrEqual(30);
    expect(fuzzyScore('krampuss', 'TempleBall')).toBeLessThan(30);
    expect(fuzzyScore('templebals', 'TempleBall')).toBeGreaterThanOrEqual(30);
  });

  it('keeps obvious non-matches at zero', () => {
    expect(fuzzyScore('zzzqqq', 'TempleBall')).toBe(0);
  });
});
