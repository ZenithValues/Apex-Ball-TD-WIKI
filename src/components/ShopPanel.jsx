import { iconText as __iconText } from "./IconText";import { useEffect, useState } from 'react';
import { COSMETIC_CATALOG, loadTips, buyCosmetic, loadCosmetics, TIPS_EVENT } from '../utils/tips';
import { playSfx, isSfxEnabled, setSfxEnabled } from '../utils/sfx';
import '../styles/site-panels.css';
import './ShopPanel.css';

// REWARDS SHOP. Owns the cosmetic economy: tips, themes, effects, finishes.
// Lives under THEME (first entry) and is still reachable at
// /theme-editor?tab=shop for old links. It is NOT part of VALUES: values are
// market data, cosmetics are rewards, and mixing them made the Values menu
// look like a storefront.

const SWATCH = {
  'theme-rose-neon': ['#1a0b12', '#fb7185'],
  'theme-abyss': ['#120a1e', '#a855f7'],
  'theme-mint': ['#04140d', '#34d399'],
  'theme-gold': ['#191204', '#fbbf24'],
  'fx-confetti': ['#2a1020', '#f472b6'],
  'fx-sparkle': ['#101a2e', '#7dd3fc'],
  'fx-glow': ['#241428', '#c084fc'],
  'fx-ripple': ['#0c1f22', '#22d3ee'],
  'sfx-gold': ['#201a08', '#fbbf24'],
  'sfx-levelup': ['#1b0f28', '#a78bfa'],
  'special-card-foil': ['#241a06', '#fde68a'],
  'special-kinetic-rainbow': ['#1c0d22', '#fb7185']
};

export default function ShopPanel() {
  const [tips, setTips] = useState(() => loadTips());
  // Tips are earned in the games and spent here, one wallet: keep the header
  // counter live so a run finished in another tab is already accounted for.
  useEffect(() => {
    const sync = () => setTips(loadTips());
    window.addEventListener(TIPS_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(TIPS_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, []);
  const [owned, setOwned] = useState(() => loadCosmetics());
  const [msg, setMsg] = useState('');
  const [sfxOn, setSfxOn] = useState(() => isSfxEnabled());

  function buy(id) {
    const res = buyCosmetic(id);
    setTips(res.balance ?? loadTips());
    if (res.ok) {
      setOwned(loadCosmetics());
      setMsg('Unlocked and ready to use.');
      playSfx('achievement');
    } else {
      const item = COSMETIC_CATALOG.find((c) => c.id === id);
      setMsg(res.error === 'not enough tips' ? `You need ${item?.price} tips for that.` : res.error);
      playSfx('error');
    }
  }

  return (
    <section className="shop-v2" data-testid="rewards-shop">
      <div className="apx-panel-head shop-v2-head">
        <div>
          <div className="apx-kicker">Cosmetic rewards</div>
          <div className="apx-title"><span className="apx-dot" />Rewards shop · {owned.length}/{COSMETIC_CATALOG.length} unlocked</div>
        </div>
        <div className="shop-v2-balance">
          <div className="apx-cell accent" style={{ '--matrix-accent': '#fbbf24' }}>
            <span className="apx-cell-label">Your tips</span>
            <span className="apx-cell-value">{tips}</span>
          </div>
          <button
            type="button"
            className="apx-tool-btn"
            onClick={() => {setSfxEnabled(!sfxOn);setSfxOn(!sfxOn);}}
          >
            SFX {sfxOn ? 'on' : 'off'}
          </button>
        </div>
      </div>

      <p className="shop-v2-note">Tips drop from every minigame except endless modes. Spend them here on themes, effects and special finishes.</p>
      {msg && <p className="shop-v2-msg">{msg}</p>}

      <div className="shop-v2-grid">
        {__iconText(COSMETIC_CATALOG.map((item) => {
          const has = owned.includes(item.id);
          const [swBg, swAccent] = SWATCH[item.id] || ['#141420', '#fb7185'];
          return (
            <article key={item.id} className={`apx-panel shop-v2-card ${has ? 'owned' : ''}`}>
              <div className="shop-v2-swatch" style={{ background: `radial-gradient(120% 120% at 20% 15%, ${swAccent}55, ${swBg} 68%)`, borderColor: `${swAccent}66` }}>
                <span style={{ color: swAccent }}>{__iconText(item.kind === 'theme' ? '🎨' : item.kind === 'effect' ? '✨' : '⭐')}</span>
              </div>
              <div className="shop-v2-info">
                <span className="apx-pill" style={{ '--pill-glow': swAccent }}>{item.kind}</span>
                <h3>{__iconText(item.label)}</h3>
              </div>
              <button
                type="button"
                className={has ? 'apx-tool-btn active' : 'hero-btn primary shop-v2-buy'}
                disabled={has}
                onClick={() => buy(item.id)}
              >
                {has ? 'Owned' : `Unlock · ${item.price}`}
              </button>
            </article>);

        }))}
      </div>
    </section>);

}
