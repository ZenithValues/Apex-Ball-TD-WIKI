import { useState } from 'react';
import { COSMETIC_CATALOG, loadTips, buyCosmetic, loadCosmetics, awardTips } from '../utils/tips';
import { playSfx, isSfxEnabled, setSfxEnabled } from '../utils/sfx';
import './Shop.css';

// COSMETIC REWARDS SHOP — spend tips (earned in every minigame EXCEPT endless
// variants) on themes, effects and special effects.

export default function Shop() {
  const [tips, setTips] = useState(() => loadTips());
  const [owned, setOwned] = useState(() => loadCosmetics());
  const [msg, setMsg] = useState('');
  const [sfxOn, setSfxOn] = useState(() => isSfxEnabled());

  function buy(id) {
    const res = buyCosmetic(id);
    setTips(res.balance ?? loadTips());
    if (res.ok) {
      setOwned(loadCosmetics());
      setMsg('Unlocked!');
      playSfx('achievement');
    } else {
      setMsg(res.error === 'not enough tips' ? `Not enough tips — need ${COSMETIC_CATALOG.find((c) => c.id === id)?.price}` : res.error);
      playSfx('error');
    }
  }

  return (
    <main className="page-shell shop-page">
      <header className="shop-head">
        <h1>Cosmetic Rewards Shop</h1>
        <p className="shop-sub">
          Tips are earned in every minigame except its endless variants.
          <span className="shop-tips">💰 {tips} tips</span>
        </p>
        <div className="shop-tools">
          <button type="button" onClick={() => { awardTips(5); setTips(loadTips()); playSfx('coin'); }} title="Demo: grant 5 tips">+5 tips (demo)</button>
          <button type="button" onClick={() => { setSfxEnabled(!sfxOn); setSfxOn(!sfxOn); }}>
            SFX: {sfxOn ? 'ON' : 'OFF'}
          </button>
        </div>
        {msg && <p className="shop-msg">{msg}</p>}
      </header>

      <section className="shop-grid">
        {COSMETIC_CATALOG.map((item) => {
          const has = owned.includes(item.id);
          return (
            <article key={item.id} className={`card shop-card ${has ? 'owned' : ''}`}>
              <div className="shop-swatch" style={{ background: item.accent || 'linear-gradient(135deg,#fb7185,#a855f7)' }} />
              <h3>{item.label}</h3>
              <span className="badge">{item.kind}</span>
              <button
                type="button"
                className={has ? 'shop-owned-btn' : 'filled'}
                disabled={has}
                onClick={() => buy(item.id)}
              >
                {has ? 'Owned ✓' : `Unlock · ${item.price} tips`}
              </button>
            </article>
          );
        })}
      </section>
    </main>
  );
}
