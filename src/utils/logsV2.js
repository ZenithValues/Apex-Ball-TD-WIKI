// ============================================================================
// LOGS V2 — dynamic change-log analytics: per-editor contribution (% of all
// edits, % of total value movement), domain splits (VALUE vs WIKI), streaks
// and activity timeline. Pure functions over a changelog array so the panel
// and strict tests share one implementation.
// Entry shape: { author, at (ISO), kind: 'value'|'wiki', slug, oldValue?, newValue? }
// ============================================================================

export function summarizeLogs(entries = [], { domain = 'all' } = {}) {
  const rows = (domain === 'all' ? entries : entries.filter((e) => e.kind === domain));
  const byAuthor = new Map();
  let totalValueMovement = 0;

  for (const e of rows) {
    const author = e.author || 'unknown';
    const stat = byAuthor.get(author) || {
      author, edits: 0, valueEdits: 0, wikiEdits: 0,
      valueMovement: 0, days: new Set(), lastActive: null, slugs: new Set(),
    };
    stat.edits += 1;
    if (e.kind === 'value') {
      stat.valueEdits += 1;
      const delta = Math.abs(Number(e.newValue) - Number(e.oldValue));
      if (Number.isFinite(delta)) {
        stat.valueMovement += delta;
        totalValueMovement += delta;
      }
    } else {
      stat.wikiEdits += 1;
    }
    if (e.at) {
      stat.days.add(String(e.at).slice(0, 10));
      if (!stat.lastActive || e.at > stat.lastActive) stat.lastActive = e.at;
    }
    if (e.slug) stat.slugs.add(e.slug);
    byAuthor.set(author, stat);
  }

  const totalEdits = rows.length;
  const list = [...byAuthor.values()].map((s) => ({
    author: s.author,
    edits: s.edits,
    valueEdits: s.valueEdits,
    wikiEdits: s.wikiEdits,
    editSharePct: totalEdits ? Math.round((s.edits / totalEdits) * 1000) / 10 : 0,
    valueMovement: s.valueMovement,
    valueSharePct: totalValueMovement ? Math.round((s.valueMovement / totalValueMovement) * 1000) / 10 : 0,
    activeDays: s.days.size,
    uniqueSlugs: s.slugs.size,
    lastActive: s.lastActive,
  }));

  list.sort((a, b) => b.edits - a.edits || b.valueMovement - a.valueMovement);
  return {
    totalEdits,
    totalValueMovement,
    domain,
    contributors: list,
    generatedAt: new Date().toISOString(),
  };
}

/** Daily activity series for sparkline/timeline rendering. */
export function activitySeries(entries = [], days = 14) {
  const today = new Date();
  const buckets = [];
  for (let i = days - 1; i >= 0; i -= 1) {
    const d = new Date(today);
    d.setUTCDate(d.getUTCDate() - i);
    buckets.push({ date: d.toISOString().slice(0, 10), value: 0, wiki: 0 });
  }
  const map = new Map(buckets.map((b) => [b.date, b]));
  for (const e of entries) {
    const key = String(e.at || '').slice(0, 10);
    const bucket = map.get(key);
    if (bucket) bucket[e.kind === 'wiki' ? 'wiki' : 'value'] += 1;
  }
  return buckets;
}
