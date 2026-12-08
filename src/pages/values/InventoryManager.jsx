import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ALL_UNITS } from '../../data/units';
import {
  loadInventory, saveInventory, upsertInventoryItem, removeInventoryItem,
  exportInventory, importInventory, flushInventoryOutbox,
} from '../../utils/inventory';
import { playSfx } from '../../utils/sfx';
import './InventoryManager.css';

// INVENTORY MANAGER — insert every unit you own; the collection saves per-IP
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
    <main className="page-shell inv-page">
      <header className="inv-head">
        <h1>Inventory Manager</h1>
        <p className="inv-sub">
          Every unit you own — saved <strong>per-IP</strong> on the APEX server (browser fallback + background sync).
          Storage: <span className="badge">{storage === 'ip' ? 'server (per-IP)' : 'this browser'}</span>
        </p>
      </header>

      <section className="card inv-add">
        <input
          className="inv-search"
          placeholder="Search a unit to add… (e.g. TempleBall)"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          aria-label="Search units"
        />
        {matches.length > 0 && (
          <ul className="inv-matches">
            {matches.map((u) => (
              <li key={u.slug}>
                <button type="button" onClick={() => addUnit(u)}>
                  <strong>{u.name}</strong> <span className="badge">{u.rarity}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="inv-meta card">
        <label>
          Display name
          <input value={ownerName} onChange={(e) => { setOwnerName(e.target.value); try { localStorage.setItem('apex-inv-name', e.target.value); } catch { /* ignore */ } }} placeholder="Anonymous" />
        </label>
        <div className="inv-totals">
          <span><strong>{totals.count}</strong> units</span>
          <span><strong>{totals.unique}</strong> unique</span>
        </div>
        <div className="inv-actions">
          <button type="button" className="filled" onClick={exportJson}>Export JSON</button>
          <label className="inv-filebtn">
            Import JSON
            <input type="file" accept="application/json" onChange={(e) => e.target.files?.[0] && importJson(e.target.files[0])} />
          </label>
        </div>
      </section>

      {status && <p className="inv-status">{status}</p>}

      <section className="inv-grid">
        {items.length === 0 && (
          <div className="card inv-empty">
            <p>No units yet — search above to start your collection.</p>
            <Link to="/values" className="btn">Browse values →</Link>
          </div>
        )}
        {items.map((it) => (
          <article key={it.slug} className="card inv-card">
            <h3>{it.name}</h3>
            <span className="badge">{it.rarity}</span>
            <div className="inv-count">
              <button type="button" onClick={() => bump(it.slug, -1)} aria-label="decrease">−</button>
              <strong>{it.count || 1}</strong>
              <button type="button" onClick={() => bump(it.slug, 1)} aria-label="increase">+</button>
            </div>
            <button type="button" className="inv-remove" onClick={() => persist(removeInventoryItem(items, it.slug))}>Remove</button>
          </article>
        ))}
      </section>
    </main>
  );
}
