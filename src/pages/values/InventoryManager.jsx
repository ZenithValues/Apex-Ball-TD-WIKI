import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ALL_UNITS } from '../../data/units';
import {
  loadInventory, saveInventory, upsertInventoryItem, removeInventoryItem,
  exportInventory, importInventory, flushInventoryOutbox,
} from '../../utils/inventory';
import { playSfx } from '../../utils/sfx';
import PageIntro from '../../components/PageIntro';
import '../../styles/site-panels.css';
import './InventoryManager.css';

// INVENTORY MANAGER, insert every unit you own; the collection saves per-IP
// through the APEX worker with a localStorage fallback and a background-sync
// outbox for offline edits.

export default function InventoryManager() {
  const [items, setItems] = useState([]);
  const [storage, setStorage] = useState('local');
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('');
  const [ownerName, setOwnerName] = useState(() => {
    try { return (typeof localStorage !== 'undefined' && localStorage.getItem('apex-inv-name')) || ''; } catch { return ''; }
  });

  useEffect(() => {
    let alive = true;
    loadInventory().then((state) => {
      if (!alive) return;
      setItems(state.items);
      setStorage(state.storage);
      setStatus(state.storage === 'ip' ? 'Saved to your IP on the APEX server' : 'Saved in this browser (server unreachable)');
    });
    flushInventoryOutbox().then((n) => { if (n > 0) setStatus(`Background sync flushed ${n} queued save(s)`); });
    return () => { alive = false; };
  }, []);

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    return ALL_UNITS
      .filter((u) => (u.name || u.slug).toLowerCase().includes(q))
      .slice(0, 8);
  }, [query]);

  const totals = useMemo(() => {
    let count = 0;
    const slugs = new Set();
    for (const it of items) { count += it.count || 1; slugs.add(it.slug); }
    return { count, unique: slugs.size };
  }, [items]);

  async function persist(next) {
    setItems(next);
    const res = await saveInventory(next);
    setStorage(res.storage);
  }

  function addUnit(unit) {
    playSfx('coin');
    persist(upsertInventoryItem(items, { slug: unit.slug, name: unit.name, rarity: unit.rarity, imageUrl: unit.imageUrl || null }));
    setQuery('');
    import('../../utils/achievements').then((m) => { m.incrementStat?.('inv_units_added', 1); m.checkUnlocks?.(); }).catch(() => {});
  }

  function bump(slug, delta) {
    const next = items.map((it) => (it.slug === slug ? { ...it, count: Math.max(1, (it.count || 1) + delta) } : it));
    persist(next);
  }

  function exportJson() {
    const blob = new Blob([exportInventory(items, ownerName || 'Anonymous')], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'apex-inventory.json';
    a.click();
    URL.revokeObjectURL(a.href);
    import('../../utils/achievements').then((m) => { m.incrementStat?.('inv_exported', 1); m.checkUnlocks?.(); }).catch(() => {});
  }

  function importJson(file) {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const imported = importInventory(String(reader.result));
        persist(imported);
        setStatus(`Imported ${imported.length} unit(s)`);
        playSfx('win');
      } catch {
        setStatus('Import failed: invalid inventory file');
        playSfx('error');
      }
    };
    reader.readAsText(file);
  }

  return (
    <main id="main-content" className="mg-page inv-page">
      <PageIntro
        eyebrow="Collection vault"
        title="Inventory Manager"
        actions={(
          <>
            <button type="button" className="hero-btn primary" onClick={exportJson}>Export JSON</button>
            <label className="hero-btn secondary" style={{ cursor: 'pointer' }}>
              Import
              <input type="file" accept="application/json" hidden onChange={(e) => e.target.files?.[0] && importJson(e.target.files[0])} />
            </label>
            <Link className="hero-btn secondary" to="/values/card">Make a trade card</Link>
          </>
        )}
      >
        Track every unit you own. Your collection saves per-IP on the APEX server with a browser fallback and background sync.
      </PageIntro>

      <section className="apx-panel inv-vault">
        <div className="apx-panel-head">
          <div>
            <div className="apx-kicker">RNG discovery vault</div>
            <div className="apx-title"><span className="apx-dot" />Inventory manager · {totals.count} units</div>
          </div>
          <div className="inv-stats">
            <div className="apx-cell"><span className="apx-cell-label">Total units</span><span className="apx-cell-value">{totals.count}</span></div>
            <div className="apx-cell"><span className="apx-cell-label">Unique</span><span className="apx-cell-value">{totals.unique}</span></div>
            <div className="apx-cell"><span className="apx-cell-label">Storage</span><span className="apx-cell-value" style={{ fontSize: '0.82rem' }}>{storage === 'ip' ? 'Server (per-IP)' : 'This browser'}</span></div>
          </div>
        </div>

        <div className="inv-add-row">
          <div className="apx-search inv-search">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
            <input
              placeholder="Search a unit to add (e.g. TempleBall)"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              aria-label="Search units"
            />
          </div>
          {matches.length > 0 && (
            <ul className="inv-matches">
              {matches.map((u) => (
                <li key={u.slug}>
                  <button type="button" className="inv-match" onClick={() => addUnit(u)}>
                    <strong>{u.name}</strong> <span className="apx-pill" style={{ '--pill-glow': '#fb7185' }}>{u.rarity}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        {status && <p className="inv-status">{status}</p>}

        <div className="inv-grid">
          {items.length === 0 && (
            <p className="inv-empty">No units yet. Search above to add your first one.</p>
          )}
          {items.map((it) => (
            <article key={it.slug} className="apx-wing inv-card">
              <div className="inv-card-top">
                {it.imageUrl
                  ? <img src={it.imageUrl} alt="" className="inv-img" loading="lazy" />
                  : <div className="inv-img inv-img-fallback">{(it.name || '?').slice(0, 2)}</div>}
                <div className="inv-card-names">
                  <span className="apx-pill" style={{ '--pill-glow': '#fb7185' }}>{it.rarity || 'unit'}</span>
                  <h3>{it.name}</h3>
                </div>
              </div>
              <div className="inv-card-foot">
                <div className="inv-stepper">
                  <button type="button" className="apx-tool-btn" aria-label={`Remove one ${it.name}`} onClick={() => bump(it.slug, -1)}>−</button>
                  <span className="inv-count">{it.count || 1}</span>
                  <button type="button" className="apx-tool-btn" aria-label={`Add one ${it.name}`} onClick={() => bump(it.slug, 1)}>+</button>
                </div>
                <button
                  type="button"
                  className="apx-tool-btn"
                  onClick={() => { playSfx('error'); persist(removeInventoryItem(items, it.slug)); }}
                >
                  Remove
                </button>
              </div>
            </article>
          ))}
        </div>
      </section>
    </main>
  );
}
