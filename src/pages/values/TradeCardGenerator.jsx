import { useEffect, useRef, useState } from 'react';
import { ALL_UNITS } from '../../data/units';
import { CARD_THEMES, FRAME_STYLES, drawTradeCard, exportCardPng } from '../../utils/tradeCard';
import { playSfx } from '../../utils/sfx';
import Dropdown from '../../components/Dropdown';
import PageIntro from '../../components/PageIntro';
import '../../styles/site-panels.css';
import './TradeCardGenerator.css';

// TRADING CARD GENERATOR, fully customizable: theme colors, frame design,
// unit art (auto from the roster), and free text blocks like "LF x" / "NLF x".
// Export PNG. Foil finish is a Rewards Shop unlock.

export default function TradeCardGenerator() {
  const canvasRef = useRef(null);
  const imgRef = useRef(null);
  const [themeKey, setThemeKey] = useState('rose-neon');
  const [frameStyle, setFrameStyle] = useState('classic');
  const [title, setTitle] = useState('TempleBall');
  const [subtitle, setSubtitle] = useState('Trading Card');
  const [rarityLabel, setRarityLabel] = useState('Omegas');
  const [texts, setTexts] = useState(['LF: Cube', 'NLF: lowballs']);
  const [stats, setStats] = useState([
    { label: 'Value', value: '19.5M' },
    { label: 'Demand', value: 'Above Average' },
    { label: 'Scarcity', value: 'Limited' },
  ]);
  const [foil, setFoil] = useState(false);
  const [unitQuery, setUnitQuery] = useState('');

  const theme = CARD_THEMES[themeKey];

  // Live redraw
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    drawTradeCard(ctx, {
      width: canvas.width,
      height: canvas.height,
      theme,
      frameStyle,
      title,
      subtitle,
      rarityLabel,
      stats,
      texts,
      foil,
      images: [{ img: imgRef.current, x: 70, y: 240, w: 580, h: 380 }],
    });
  }, [theme, frameStyle, title, subtitle, rarityLabel, stats, texts, foil]);

  function pickUnit(u) {
    setTitle(u.name);
    setRarityLabel(u.rarity);
    setUnitQuery('');
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => { imgRef.current = img; setFoil((f) => f); };
    img.src = u.imageUrl || '';
    playSfx('flip');
  }

  const matches = unitQuery.trim()
    ? ALL_UNITS.filter((u) => (u.name || u.slug).toLowerCase().includes(unitQuery.trim().toLowerCase())).slice(0, 6)
    : [];

  function download() {
    playSfx('win');
    const a = document.createElement('a');
    a.href = exportCardPng(canvasRef.current);
    a.download = `apex-card-${title.replace(/\s+/g, '-').toLowerCase()}.png`;
    a.click();
    import('../../utils/achievements').then((m) => {
      m.incrementStat?.('cards_generated', 1);
      if (foil) m.incrementStat?.('cards_foil', 1);
      m.checkUnlocks?.();
    }).catch(() => {});
  }

  return (
    <main id="main-content" className="mg-page tcg-page">
      <PageIntro
        eyebrow="Trading card studio"
        title="Trading Card Generator"
        actions={(
          <>
            <button type="button" className="hero-btn primary" onClick={download}>Download PNG</button>
            <button type="button" className="hero-btn secondary" onClick={() => setFoil((f) => !f)}>
              Foil {foil ? 'on' : 'off'}
            </button>
          </>
        )}
      >
        Colors, frame, unit art and custom text lines. Export a PNG and post it anywhere. Foil finish is a Rewards Shop unlock.
      </PageIntro>

      <div className="tcg-layout">
        <section className="apx-panel tcg-controls">
          <div className="apx-panel-head">
            <div>
              <div className="apx-kicker">Card studio</div>
              <div className="apx-title"><span className="apx-dot" />Design controls</div>
            </div>
          </div>

          <div className="tcg-fields">
            <div className="apx-field">
              <span>Theme</span>
              <Dropdown
                ariaLabel="Card theme"
                value={themeKey}
                onChange={setThemeKey}
                options={Object.entries(CARD_THEMES).map(([k, v]) => ({ value: k, label: v.name }))}
              />
            </div>
            <div className="apx-field">
              <span>Frame style</span>
              <Dropdown
                ariaLabel="Frame style"
                value={frameStyle}
                onChange={setFrameStyle}
                options={FRAME_STYLES.map((f) => ({ value: f, label: f }))}
              />
            </div>
            <label className="apx-field tcg-unit-field">
              <span>Unit</span>
              <input value={unitQuery} onChange={(e) => setUnitQuery(e.target.value)} placeholder="Search roster" />
            </label>
            {matches.length > 0 && (
              <ul className="tcg-matches">
                {matches.map((u) => (
                  <li key={u.slug}>
                    <button type="button" className="inv-match" onClick={() => pickUnit(u)}>
                      <strong>{u.name}</strong> <span className="apx-pill" style={{ '--pill-glow': '#fb7185' }}>{u.rarity}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <label className="apx-field"><span>Title</span><input value={title} onChange={(e) => setTitle(e.target.value)} /></label>
            <label className="apx-field"><span>Subtitle</span><input value={subtitle} onChange={(e) => setSubtitle(e.target.value)} /></label>
            <label className="apx-field"><span>Rarity label</span><input value={rarityLabel} onChange={(e) => setRarityLabel(e.target.value)} /></label>
          </div>

          <fieldset className="tcg-lines">
            <legend>Text lines (LF x / NLF x / notes)</legend>
            {texts.map((t, i) => (
              <div key={i} className="tcg-textrow">
                <input
                  value={t}
                  onChange={(e) => setTexts(texts.map((x, j) => (j === i ? e.target.value : x)))}
                  placeholder={i === 0 ? 'LF: Cube' : 'NLF: lowballs'}
                />
                <button type="button" className="apx-tool-btn" aria-label="Remove line" onClick={() => setTexts(texts.filter((_, j) => j !== i))}>×</button>
              </div>
            ))}
            <button type="button" className="apx-tool-btn tcg-add" onClick={() => setTexts([...texts, ''])}>+ Add line</button>
          </fieldset>

          <fieldset className="tcg-lines">
            <legend>Stat cells</legend>
            {stats.map((s, i) => (
              <div key={i} className="tcg-statrow">
                <input
                  value={s.label}
                  onChange={(e) => setStats(stats.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))}
                  placeholder="Label"
                  className="tcg-stat-label"
                />
                <input
                  value={s.value}
                  onChange={(e) => setStats(stats.map((x, j) => (j === i ? { ...x, value: e.target.value } : x)))}
                  placeholder="Value"
                />
                <button type="button" className="apx-tool-btn" aria-label="Remove stat" onClick={() => setStats(stats.filter((_, j) => j !== i))}>×</button>
              </div>
            ))}
            <button type="button" className="apx-tool-btn tcg-add" onClick={() => setStats([...stats, { label: 'Stat', value: '' }])}>+ Add stat</button>
          </fieldset>
        </section>

        <section className="apx-feature tcg-stage">
          <div className="apx-kicker">Live preview</div>
          <canvas ref={canvasRef} width={720} height={920} className="tcg-canvas" />
          <div className="tcg-stage-foot">
            <span className="apx-pill" style={{ '--pill-glow': theme?.accent || '#fb7185' }}>{theme?.name || themeKey}</span>
            <span className="apx-pill" style={{ '--pill-glow': foil ? '#fde68a' : '#72727e' }}>{foil ? 'Foil finish' : 'Standard finish'}</span>
          </div>
        </section>
      </div>
    </main>
  );
}
