import { useEffect, useRef, useState } from 'react';
import { ALL_UNITS } from '../../data/units';
import { CARD_THEMES, FRAME_STYLES, drawTradeCard, exportCardPng } from '../../utils/tradeCard';
import { playSfx } from '../../utils/sfx';
import './TradeCardGenerator.css';

// TRADING CARD GENERATOR — fully customizable: theme colors, frame design,
// unit art (auto from the roster), and free text blocks like "LF x" / "NLF x".
// Export PNG. Foil finish is a Cosmetic Shop unlock.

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
    <main className="page-shell tcg-page">
      <header>
        <h1>Trading Card Generator</h1>
        <p className="tcg-sub">Colors, frame, unit art, custom text — export a PNG and post it anywhere.</p>
      </header>

      <div className="tcg-layout">
        <section className="card tcg-controls">
          <label>Theme
            <select value={themeKey} onChange={(e) => setThemeKey(e.target.value)}>
              {Object.entries(CARD_THEMES).map(([k, v]) => <option key={k} value={k}>{v.name}</option>)}
            </select>
          </label>
          <label>Frame style
            <select value={frameStyle} onChange={(e) => setFrameStyle(e.target.value)}>
              {FRAME_STYLES.map((f) => <option key={f} value={f}>{f}</option>)}
            </select>
          </label>
          <label>Unit
            <input value={unitQuery} onChange={(e) => setUnitQuery(e.target.value)} placeholder="Search roster…" />
          </label>
          {matches.length > 0 && (
            <ul className="tcg-matches">
              {matches.map((u) => (
                <li key={u.slug}><button type="button" onClick={() => pickUnit(u)}>{u.name} · {u.rarity}</button></li>
              ))}
            </ul>
          )}
          <label>Title<input value={title} onChange={(e) => setTitle(e.target.value)} /></label>
          <label>Subtitle<input value={subtitle} onChange={(e) => setSubtitle(e.target.value)} /></label>
          <label>Rarity label<input value={rarityLabel} onChange={(e) => setRarityLabel(e.target.value)} /></label>

          <fieldset>
            <legend>Text lines (LF x / NLF x / notes)</legend>
            {texts.map((t, i) => (
              <div key={i} className="tcg-textrow">
                <input
                  value={t}
                  onChange={(e) => setTexts(texts.map((x, j) => (j === i ? e.target.value : x)))}
                  placeholder={i === 0 ? 'LF: Cube' : 'NLF: lowballs'}
                />
                <button type="button" onClick={() => setTexts(texts.filter((_, j) => j !== i))}>×</button>
              </div>
            ))}
            <button type="button" className="tcg-add" onClick={() => setTexts([...texts, ''])}>+ Add line</button>
          </fieldset>

          <fieldset>
            <legend>Stats</legend>
            {stats.map((s, i) => (
              <div key={i} className="tcg-textrow">
                <input value={s.label} onChange={(e) => setStats(stats.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))} placeholder="Label" />
                <input value={s.value} onChange={(e) => setStats(stats.map((x, j) => (j === i ? { ...x, value: e.target.value } : x)))} placeholder="Value" />
                <button type="button" onClick={() => setStats(stats.filter((_, j) => j !== i))}>×</button>
              </div>
            ))}
            <button type="button" className="tcg-add" onClick={() => setStats([...stats, { label: '', value: '' }])}>+ Add stat</button>
          </fieldset>

          <label className="tcg-foil">
            <input type="checkbox" checked={foil} onChange={(e) => setFoil(e.target.checked)} />
            Foil finish (Cosmetic Shop unlock)
          </label>

          <button type="button" className="filled tcg-download" onClick={download}>Download PNG</button>
        </section>

        <section className="tcg-preview">
          <canvas ref={canvasRef} width={720} height={1000} aria-label="Trading card preview" />
        </section>
      </div>
    </main>
  );
}
