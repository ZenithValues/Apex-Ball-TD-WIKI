import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ALL_UNITS, BASE_UNITS } from '../data/units';
import { buildSearchIndex, searchIndex, normalizeQuery } from '../utils/unifiedSearch';
import { playSfx } from '../utils/sfx';
import './SearchMenuV2.css';

// SEARCH MENU V2 — unified fuzzy search over every page, tool, editor, unit,
// value and item. Typo-corpus backed ("templebal" finds TempleBall).
// Open with Ctrl/Cmd+K or from /search.

export default function SearchMenuV2({ embedded = false, onClose }) {
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [cursor, setCursor] = useState(0);
  const inputRef = useRef(null);

  const index = useMemo(() => buildSearchIndex({ units: BASE_UNITS, values: BASE_UNITS, items: [] }), []);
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
    <div className={`sfx-menu ${embedded ? 'embedded' : 'overlay-root'}`} role="dialog" aria-label="Search">
      <div className="sfx-panel">
        <input
          ref={inputRef}
          className="sfx-input"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={onKeyDown}
          placeholder="Search everything — units, values, tools, editors… (fuzzy + typo tolerant)"
          aria-label="Search"
        />
        <ul className="sfx-results">
          {results.map((r, i) => (
            <li key={r.id}>
              <button
                type="button"
                className={i === cursor ? 'active' : ''}
                onMouseEnter={() => setCursor(i)}
                onClick={() => go(r)}
              >
                <span className="sfx-title">{r.title}</span>
                <span className="sfx-sub">{r.subtitle}</span>
                <span className="sfx-score">{r.score}</span>
              </button>
            </li>
          ))}
          {query && results.length === 0 && <li className="sfx-empty">No matches — try fewer letters (typo tolerant).</li>}
          {!query && <li className="sfx-hint">Try: “templebal”, “calc”, “invenotry”, “achivements”…</li>}
        </ul>
      </div>
    </div>
  );

  if (embedded) return body;
  return (
    <div className="sfx-scrim" onClick={onClose}>
      {body}
    </div>
  );
}

/** Global Ctrl+K hook. Mounted once in App. */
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
