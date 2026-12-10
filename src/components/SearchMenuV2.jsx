import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { BASE_UNITS } from '../data/units';
import { useData } from '../context/DataContext';
import { buildSearchIndex, searchIndex, normalizeQuery } from '../utils/unifiedSearch';
import { playSfx } from '../utils/sfx';
import '../styles/site-panels.css';
import './SearchMenuV2.css';

// SEARCH MENU V2, unified fuzzy search over every page, tool, editor, unit,
// value and item. Typo-corpus backed ("templebal" finds TempleBall).
// Open with Ctrl/Cmd+K or from /search.

const KIND_PILL = {
  page: '#7dd3fc', tool: '#fbbf24', editor: '#c084fc',
  unit: '#fb7185', value: '#34d399', item: '#f472b6', crate: '#f59e0b',
};

export function useSearchHotkey(onOpen) {
  useEffect(() => {
    function handler(e) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        onOpen();
      }
    }
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [onOpen]);
}

export default function SearchMenuV2({ embedded = false, onClose }) {
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [cursor, setCursor] = useState(0);
  const inputRef = useRef(null);

  // Same roster the unit search pages see (live overrides included), so the
  // Ctrl+K menu and /search can never disagree about what exists.
  const { unitValues = [], itemValueEntries = [] } = useData();
  const units = unitValues.length ? unitValues : BASE_UNITS;
  const index = useMemo(
    () => buildSearchIndex({ units, values: units, items: itemValueEntries || [] }),
    [units, itemValueEntries],
  );
  const results = useMemo(() => searchIndex(index, query, 14), [index, query]);

  useEffect(() => { inputRef.current?.focus(); }, []);
  useEffect(() => { setCursor(0); }, [query]);

  function go(entry) {
    if (!entry) return;
    playSfx('click');
    try {
      // Achievement wiring: every search counts; a typo-corpus correction
      // (normalizeQuery changed the raw input) unlocks Typo Whisperer.
      const corrected = normalizeQuery(query) !== String(query || '').trim().toLowerCase();
      import('../utils/achievements').then((m) => {
        m.incrementStat?.('searches_made', 1);
        if (corrected && query.trim()) m.incrementStat?.('search_typo_used', 1);
        m.checkUnlocks?.();
      }).catch(() => {});
    } catch { /* optional */ }
    navigate(entry.to);
    onClose?.();
  }

  function onKeyDown(e) {
    if (e.key === 'ArrowDown') { e.preventDefault(); setCursor((c) => Math.min(c + 1, results.length - 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setCursor((c) => Math.max(c - 1, 0)); }
    else if (e.key === 'Enter') { e.preventDefault(); go(results[cursor]); }
    else if (e.key === 'Escape') { onClose?.(); }
  }

  const body = (
    <div className={`sv2-wrap ${embedded ? 'embedded' : 'overlay-root'}`} role="dialog" aria-label="Search">
      <div className="apx-panel sv2-panel">
        <div className="apx-panel-head">
          <div>
            <div className="apx-kicker">Unified search</div>
            <div className="apx-title"><span className="apx-dot" />Find anything fast</div>
          </div>
          <span className="apx-pill" style={{ '--pill-glow': '#7dd3fc' }}>Fuzzy · typo tolerant</span>
        </div>

        <div className="apx-search sv2-search">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={onKeyDown}
            placeholder="Search everything: units, values, tools, editors (fuzzy + typo tolerant)"
            aria-label="Search"
          />
        </div>

        <ul className="sv2-results">
          {results.map((r, i) => (
            <li key={r.id}>
              <button
                type="button"
                className={`apx-wing sv2-row ${i === cursor ? 'active' : ''}`}
                onMouseEnter={() => setCursor(i)}
                onClick={() => go(r)}
              >
                <span className="apx-pill" style={{ '--pill-glow': KIND_PILL[r.kind] || '#ffffff' }}>{r.kind}</span>
                <span className="sv2-names">
                  <span className="sv2-title">{r.title}</span>
                  <span className="sv2-sub">{r.subtitle}</span>
                </span>
                <span className="sv2-score">{r.score}</span>
              </button>
            </li>
          ))}
          {query && results.length === 0 && <li className="sv2-empty">No matches. Try fewer letters, it is typo tolerant.</li>}
          {!query && <li className="sv2-hint">Try: templebal, calc, invenotry, achivements.</li>}
        </ul>
      </div>
    </div>
  );

  if (embedded) return body;
  return (
    <div className="sv2-backdrop" onClick={(e) => { if (e.target === e.currentTarget) onClose?.(); }} role="presentation">
      {body}
    </div>
  );
}
