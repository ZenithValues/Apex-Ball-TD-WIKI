// ============================================================================
// SEARCH MENU V2, unified search engine over EVERY page surface: wiki units,
// values, unit comparison, artifacts, crates, gamepasses, the trade
// calculator, "what can I afford?", and every editor. Fuzzy index + typo
// corpus make every query survive misspellings ("templebal", "templebll").
// Pure functions, fully unit-testable.
// ============================================================================

/** Damerau-Levenshtein distance (restricted; typo tolerance core). */
export function editDistance(a, b, max = 3) {
  const s = String(a || '').toLowerCase();
  const t = String(b || '').toLowerCase();
  if (s === t) return 0;
  if (Math.abs(s.length - t.length) > max) return max + 1;
  // Three rolling rows: the transposition step needs row i-2.
  let prev2 = null;
  let prev = new Array(t.length + 1);
  let cur = new Array(t.length + 1);
  for (let j = 0; j <= t.length; j += 1) prev[j] = j;
  for (let i = 1; i <= s.length; i += 1) {
    cur[0] = i;
    let rowMin = cur[0];
    for (let j = 1; j <= t.length; j += 1) {
      const cost = s[i - 1] === t[j - 1] ? 0 : 1;
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
      // transposition (Damerau): swap of s[i-1..i] vs t[j-1..j]
      if (i > 1 && j > 1 && s[i - 1] === t[j - 2] && s[i - 2] === t[j - 1]) {
        cur[j] = Math.min(cur[j], prev2[j - 2] + 1);
      }
      if (cur[j] < rowMin) rowMin = cur[j];
    }
    if (rowMin > max) return max + 1;
    prev2 = prev;
    prev = cur;
    cur = new Array(t.length + 1);
  }
  return prev[t.length];
}

// Typo corpus: common Ball TD misspellings / slang -> canonical tokens.
export const TYPO_CORPUS = {
  templebal: 'templeball', templebll: 'templeball', tmpball: 'templeball',
  korupt: 'corrupt', corruptmalwar: 'corruptmalware', malwere: 'malware',
  overclcoked: 'overclocked', oco: 'overclockedoverlord', wukon: 'wukong',
  kyng: 'king', kingbll: 'kingball', brainbal: 'brainball', richbal: 'richball',
  partymann: 'partyman', lasergun: 'laserminigunner', golen: 'golem',
  shiny: 'shiny', shyny: 'shiny', valeus: 'values', vlaues: 'values',
  calc: 'calculator', calcualtor: 'calculator', calulator: 'calculator',
  aford: 'afford', compar: 'compare', cratez: 'crates', gampasses: 'gamepasses',
  achivements: 'achievements', acheivements: 'achievements', minigamse: 'minigames',
  inventor: 'inventory', invenotry: 'inventory', serch: 'search', serchmenu: 'search',
};

export function normalizeQuery(q) {
  let s = String(q || '').trim().toLowerCase().replace(/\s+/g, ' ');
  if (TYPO_CORPUS[s]) s = TYPO_CORPUS[s];
  // second pass for multi-word queries
  s = s.split(' ').map((w) => TYPO_CORPUS[w] || w).join(' ');
  return s;
}

/** Fuzzy score 0..100 for query vs text (100 = exact). */
export function fuzzyScore(query, text) {
  const q = normalizeQuery(query);
  const t = String(text || '').toLowerCase();
  if (!q || !t) return 0;
  if (t === q) return 100;
  if (t.startsWith(q)) return 92;
  if (t.includes(q)) return 80;
  const words = t.split(/[\s\-_/'’(),]+/).filter(Boolean);
  let best = 0;
  for (const w of words) {
    const d = editDistance(q, w, 2);
    if (d === 0) best = Math.max(best, 88);
    else if (d === 1) best = Math.max(best, 66);
    else if (d === 2) best = Math.max(best, 44);
    if (d <= 2 && q.length >= 4) {
      // prefix-ish match on longer words
      const pref = Math.min(q.length, w.length) - d;
      if (pref >= 3) best = Math.max(best, 50 + pref * 4);
    }
  }
  if (best === 0 && q.length >= 4) {
    // Prefix window. Unit names in Ball TD are concatenated ("krampusball",
    // "templeball"), so a typo in the last letter of the root leaves the whole
    // name 4 edits away and the query scores nothing. Compare the query with
    // the SAME-LENGTH prefix of the text. One trailing extra character is
    // forgiven ("krampus1" -> "krampus") because the name continues past the
    // root; two are not ("krampuss" is a real typo, not a prefix).
    const window = t.slice(0, Math.min(t.length, q.length + 1));
    const d = editDistance(q, window, 2);
    if (d <= 2) best = 55 - d * 8;
  }
  return best;
}

// Page-type registry: every searchable surface of the product.
export const SEARCH_TARGETS = [
  { kind: 'page', label: 'Home', to: '/', keywords: 'home landing apex main' },
  { kind: 'page', label: 'WIKI Hub', to: '/wiki', keywords: 'wiki units stats upgrades' },
  { kind: 'page', label: 'Values Hub', to: '/values', keywords: 'values market estimates demand scarcity' },
  { kind: 'tool', label: 'Unit Comparison', to: '/wiki/compare', keywords: 'compare comparison side by side stats' },
  { kind: 'tool', label: 'Trade Calculator', to: '/values/calculator', keywords: 'trade calculator fair wfl nfl' },
  { kind: 'tool', label: 'What Can I Afford?', to: '/values/afford', keywords: 'afford budget reverse finder' },
  { kind: 'tool', label: 'Inventory Manager', to: '/values/inventory', keywords: 'inventory collection manager my units' },
  { kind: 'tool', label: 'Trading Card Generator', to: '/values/card', keywords: 'card generator trading card png lf nfl' },
  { kind: 'tool', label: 'Rewards Shop', to: '/theme-editor?tab=shop', keywords: 'shop cosmetics tips rewards themes effects unlocks' },
  { kind: 'page', label: 'Achievements', to: '/achievements', keywords: 'achievements trophies badges progress' },
  { kind: 'page', label: 'Theme Studio', to: '/theme-editor', keywords: 'theme studio colors palette customize' },
  { kind: 'page', label: 'Minigames Hub', to: '/minigames', keywords: 'minigames arcade play' },
  { kind: 'game', label: 'Ball Knowledge', to: '/minigames/ball-knowledge', keywords: 'ball knowledge quiz guess unit' },
  { kind: 'game', label: 'Ballonomics', to: '/minigames/ballonomics', keywords: 'ballonomics higher lower market' },
  { kind: 'game', label: 'Balling', to: '/minigames/balling', keywords: 'balling pixel icon guess' },
  { kind: 'game', label: "Ballinionaire's Show", to: '/minigames/ballinionaire', keywords: 'ballinionaire rich ball trivia daily questions' },
  { kind: 'game', label: 'Memory Match', to: '/minigames/memory-match', keywords: 'memory match pairs pairs daily' },
  { kind: 'editor', label: 'Admin Panel (WIKI + Values editors)', to: '/admin', keywords: 'admin editor wiki editor value editor logs announcements' },
  { kind: 'page', label: 'Search (this menu)', to: '/search', keywords: 'search menu find fuzzy typo' },
  { kind: 'page', label: 'Changelog', to: '/changelog', keywords: 'changelog updates history' },
  { kind: 'page', label: 'Credits', to: '/credits', keywords: 'credits team people' },
  { kind: 'page', label: 'Bug Report', to: '/bug-report', keywords: 'bug report issue problem' },
];

/**
 * Build searchable entries from dynamic rosters (units wiki + values,
 * artifacts, crates, gamepasses) plus the static target registry.
 */
export function buildSearchIndex({ units = [], values = [], items = [] } = {}) {
  const idx = [];
  for (const t of SEARCH_TARGETS) {
    idx.push({ id: `target:${t.to}`, title: t.label, subtitle: t.kind, to: t.to, haystack: `${t.label} ${t.keywords}` });
  }
  for (const u of units) idx.push(unitToEntry(u, 'wiki'));
  for (const v of values) idx.push(unitToEntry(v, 'values'));
  for (const it of items) idx.push(itemToEntry(it));
  return idx;
}

/** Run a query against the index. Results sorted by score desc. */
export function searchIndex(index, query, limit = 12) {
  const scored = [];
  for (const entry of index) {
    const score = Math.max(fuzzyScore(query, entry.title), fuzzyScore(query, entry.haystack) * 0.92);
    if (score >= 30) scored.push({ ...entry, score: Math.round(score) });
  }
  scored.sort((a, b) => b.score - a.score || a.title.localeCompare(b.title));
  return scored.slice(0, limit);
}

// ---------------------------------------------------------------------------
// Canonical entry mappers.
//
// ONE place that knows how a data row becomes a searchable entry. SearchMenuV2,
// UnitSearchPanel, the values/wiki /search pages and anything added later all
// build their index through these, so a unit cannot be labelled "WIKI" in one
// surface and "VALUES" in another, and cannot rank differently per surface.
// ---------------------------------------------------------------------------

/** Map a unit row (wiki or values domain) to an index entry. */
export function unitToEntry(u, domain = 'wiki') {
  const rarity = u?.rarity || 'Normie';
  const label = domain === 'values' ? 'VALUES' : 'WIKI';
  return {
    id: `${domain}:${u?.slug}`,
    kind: domain === 'values' ? 'value' : 'unit',
    title: u?.name || u?.slug || 'Unknown unit',
    subtitle: `${label} · ${rarity}`,
    to: `/${domain}/units/${encodeURIComponent(rarity)}/${u?.slug}`,
    haystack: `${u?.name || ''} ${u?.slug || ''} ${rarity} ${domain === 'wiki' ? 'wiki unit stats upgrades dps' : 'values price trade demand scarcity'}`,
  };
}

/** Map a non-unit entity (artifact / crate / gamepass / material row). */
export function itemToEntry(it, group = null) {
  const grp = group || it?.group || it?.section || 'artifacts';
  return {
    id: `item:${grp}:${it?.slug}`,
    kind: 'item',
    title: it?.name || it?.slug || 'Unknown item',
    subtitle: `ITEM · ${grp}`,
    to: `/wiki/items/${encodeURIComponent(grp)}/${it?.slug}`,
    haystack: `${it?.name || ''} ${it?.slug || ''} ${grp} item artifact crate gamepass`,
  };
}
