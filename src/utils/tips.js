// ============================================================================
// TIPS ECONOMY + COSMETIC REWARDS — tips are earned in every minigame EXCEPT
// its endless variant (operator rule). Tips buy themes, effects and special
// effects in the Cosmetic Rewards Shop. Pure localStorage state.
// ============================================================================

export const TIPS_KEY = 'apex-tips-v1';
export const COSMETICS_KEY = 'apex-cosmetics-v1';

// Catalog — id, label, price, kind, preview hint.
export const COSMETIC_CATALOG = [
  { id: 'theme-rose-neon', label: 'Rose Neon Theme', price: 25, kind: 'theme', accent: '#fb7185' },
  { id: 'theme-abyss', label: 'Abyss Purple Theme', price: 25, kind: 'theme', accent: '#a855f7' },
  { id: 'theme-mint', label: 'Mint Circuit Theme', price: 25, kind: 'theme', accent: '#34d399' },
  { id: 'theme-gold', label: 'Gilded Apex Theme', price: 60, kind: 'theme', accent: '#fbbf24' },
  { id: 'fx-confetti', label: 'Confetti Burst FX', price: 15, kind: 'effect' },
  { id: 'fx-sparkle', label: 'Sparkle Trail FX', price: 15, kind: 'effect' },
  { id: 'fx-glow', label: 'Title Glow FX', price: 20, kind: 'effect' },
  { id: 'fx-ripple', label: 'Click Ripple FX', price: 20, kind: 'effect' },
  { id: 'sfx-gold', label: 'Golden Click SFX', price: 30, kind: 'special' },
  { id: 'sfx-levelup', label: 'Level-Up Fanfare SFX', price: 30, kind: 'special' },
  { id: 'special-card-foil', label: 'Foil Card Finish', price: 50, kind: 'special' },
  { id: 'special-kinetic-rainbow', label: 'Rainbow Kinetic Titles', price: 80, kind: 'special' },
];

export function loadTips() {
  try {
    const raw = localStorage.getItem(TIPS_KEY);
    const n = raw ? Number(raw) : 0;
    return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
  } catch {
    return 0;
  }
}

export function saveTips(amount) {
  try { localStorage.setItem(TIPS_KEY, String(Math.max(0, Math.floor(amount)))); } catch { /* ignore */ }
}

/**
 * Award tips for a minigame result. `variant` must NOT be endless — the
 * operator rule grants tips in every minigame except its endless variant.
 * Returns the new balance (unchanged for endless).
 */
export function awardTips(base, { endless = false } = {}) {
  if (endless) return loadTips();
  const gained = Math.max(0, Math.floor(base));
  const next = loadTips() + gained;
  saveTips(next);
  if (gained > 0) {
    try {
      // Lazy import avoids a cycle at module load; achievements tracks tips_earned.
      import('./achievements').then((m) => {
        m.incrementStat?.('tips_earned', gained);
        m.checkUnlocks?.();
      }).catch(() => {});
    } catch { /* achievements optional */ }
  }
  return next;
}

export function spendTips(amount) {
  const cost = Math.max(0, Math.floor(amount));
  const balance = loadTips();
  if (balance < cost) return { ok: false, balance };
  saveTips(balance - cost);
  return { ok: true, balance: balance - cost };
}

export function loadCosmetics() {
  try {
    const raw = localStorage.getItem(COSMETICS_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function ownsCosmetic(id) {
  return loadCosmetics().includes(id);
}

/** Buy a cosmetic with tips. Returns { ok, balance, owned }. */
export function buyCosmetic(id) {
  const item = COSMETIC_CATALOG.find((c) => c.id === id);
  if (!item) return { ok: false, error: 'unknown cosmetic' };
  if (ownsCosmetic(id)) return { ok: false, error: 'already owned', owned: true };
  const paid = spendTips(item.price);
  if (!paid.ok) return { ok: false, error: 'not enough tips', balance: paid.balance };
  const owned = [...loadCosmetics(), id];
  try { localStorage.setItem(COSMETICS_KEY, JSON.stringify(owned)); } catch { /* ignore */ }
  try {
    import('./achievements').then((m) => {
      m.setStat?.('cosmetics_owned', owned.length);
      m.checkUnlocks?.();
    }).catch(() => {});
  } catch { /* optional */ }
  return { ok: true, balance: paid.balance, owned };
}
