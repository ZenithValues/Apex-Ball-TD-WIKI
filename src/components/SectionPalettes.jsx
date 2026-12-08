import { useEffect, useState } from 'react';
import { playSfx } from '../utils/sfx';
import './SectionPalettes.css';

// ============================================================================
// THEME STUDIO V2 — PER-SECTION PALETTES (2026-12-07).
// Each chrome section (Top Bar, Hero, Cards, Buttons, Footer) gets its OWN
// palette (bg, accent, text) with a live preview. Saved palettes apply
// site-wide through --sec-* CSS variables (see SectionPalettes.css) and are
// exported with themes via localStorage key `apex-section-palettes-v1`.
// ============================================================================

const SECTIONS = [
  { id: 'nav', label: 'Top Bar & Navigation', icon: '🧭', vars: ['--sec-nav-bg', '--sec-nav-accent', '--sec-nav-text'] },
  { id: 'hero', label: 'Hero & Headlines', icon: '🚀', vars: ['--sec-hero-bg', '--sec-hero-accent', '--sec-hero-text'] },
  { id: 'cards', label: 'Cards & Panels', icon: '🃏', vars: ['--sec-cards-bg', '--sec-cards-accent', '--sec-cards-text'] },
  { id: 'buttons', label: 'Buttons & Chips', icon: '🔘', vars: ['--sec-buttons-bg', '--sec-buttons-accent', '--sec-buttons-text'] },
  { id: 'footer', label: 'Footer', icon: '⬇️', vars: ['--sec-footer-bg', '--sec-footer-accent', '--sec-footer-text'] },
];

const PRESETS = {
  'Rose Neon': { bg: '#12060a', accent: '#fb7185', text: '#ffe4e9' },
  'Abyss': { bg: '#0b0616', accent: '#a855f7', text: '#eadcff' },
  'Mint': { bg: '#04120c', accent: '#34d399', text: '#d7fff0' },
  'Gold': { bg: '#120d02', accent: '#fbbf24', text: '#fff3cf' },
  'Glacier': { bg: '#04101c', accent: '#38bdf8', text: '#d9f1ff' },
  'Mono': { bg: '#0c0c10', accent: '#e4e4e7', text: '#fafafa' },
};

const STORAGE_KEY = 'apex-section-palettes-v1';

function loadAll() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
  } catch {
    return {};
  }
}

function applyPalettes(all) {
  for (const s of SECTIONS) {
    const p = all[s.id];
    const root = document.documentElement;
    if (p) {
      root.style.setProperty(s.vars[0], p.bg);
      root.style.setProperty(s.vars[1], p.accent);
      root.style.setProperty(s.vars[2], p.text);
    }
  }
}

export default function SectionPalettes() {
  const [palettes, setPalettes] = useState(loadAll);
  const [active, setActive] = useState('nav');

  useEffect(() => { applyPalettes(palettes); }, [palettes]);

  function update(sectionId, key, value) {
    setPalettes((prev) => {
      const base = prev[sectionId] || PRESETS['Rose Neon'];
      const next = { ...prev, [sectionId]: { ...base, [key]: value } };
      try { localStorage.setItem(STORAGE_KEY, JSON.stringify(next)); } catch { /* ignore */ }
      return next;
    });
    playSfx('hover');
  }

  function applyPreset(sectionId, presetName) {
    update(sectionId, 'bg', PRESETS[presetName].bg);
    setTimeout(() => {
      setPalettes((prev) => {
        const next = { ...prev, [sectionId]: { ...PRESETS[presetName] } };
        try { localStorage.setItem(STORAGE_KEY, JSON.stringify(next)); } catch { /* ignore */ }
        return next;
      });
    }, 0);
    playSfx('coin');
  }

  function resetAll() {
    setPalettes({});
    try { localStorage.removeItem(STORAGE_KEY); } catch { /* ignore */ }
    for (const s of SECTIONS) {
      document.documentElement.style.removeProperty(s.vars[0]);
      document.documentElement.style.removeProperty(s.vars[1]);
      document.documentElement.style.removeProperty(s.vars[2]);
    }
    playSfx('flip');
  }

  const current = palettes[active] || PRESETS['Rose Neon'];

  return (
    <div className="sec-pal" data-testid="section-palettes">
      <h2>Per-Section Palettes</h2>
      <p className="sec-pal-sub">Each chrome section gets its own palette — with a live preview that mirrors the real layout.</p>

      <div className="sec-pal-tabs">
        {SECTIONS.map((s) => (
          <button
            key={s.id}
            type="button"
            className={active === s.id ? 'active' : ''}
            onClick={() => setActive(s.id)}
          >
            {s.icon} {s.label}
          </button>
        ))}
      </div>

      <div className="sec-pal-editor">
        <div className="sec-pal-colors">
          {['bg', 'accent', 'text'].map((key) => (
            <label key={key}>
              {key}
              <input
                type="color"
                value={current[key]}
                onChange={(e) => update(active, key, e.target.value)}
              />
            </label>
          ))}
          <div className="sec-pal-presets">
            {Object.keys(PRESETS).map((p) => (
              <button
                key={p}
                type="button"
                style={{ background: PRESETS[p].bg, color: PRESETS[p].accent, borderColor: PRESETS[p].accent }}
                onClick={() => applyPreset(active, p)}
              >
                {p}
              </button>
            ))}
          </div>
        </div>

        {/* LIVE PREVIEW — per-section mock of the real component */}
        <div
          className={`sec-pal-preview sec-pal-${active}`}
          style={{
            '--pv-bg': current.bg,
            '--pv-accent': current.accent,
            '--pv-text': current.text,
          }}
        >
          {active === 'nav' && (
            <div className="pv-nav">
              <strong>APEX</strong>
              <span>WIKI</span><span>VALUES</span><span>MINIGAMES</span>
              <button type="button">Sign in</button>
            </div>
          )}
          {active === 'hero' && (
            <div className="pv-hero">
              <h3>Ball Tower Defense</h3>
              <p>values · wiki · tools</p>
              <button type="button">Open calculator</button>
            </div>
          )}
          {active === 'cards' && (
            <div className="pv-cards">
              <div className="pv-card"><strong>TempleBall</strong><span>19.5M</span></div>
              <div className="pv-card"><strong>Cube</strong><span>2.4M</span></div>
            </div>
          )}
          {active === 'buttons' && (
            <div className="pv-buttons">
              <button type="button" className="pv-btn">Primary</button>
              <button type="button" className="pv-chip">Chip</button>
              <span className="pv-chip-soft">badge</span>
            </div>
          )}
          {active === 'footer' && (
            <div className="pv-footer">
              <strong>APEX Wiki & Values</strong>
              <span>© 2026 · not affiliated with Roblox</span>
            </div>
          )}
        </div>
      </div>

      <button type="button" className="sec-pal-reset" onClick={resetAll}>Reset all section palettes</button>
    </div>
  );
}
