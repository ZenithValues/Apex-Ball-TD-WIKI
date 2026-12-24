// ============================================================================
// TIP WALLET, the ONE currency used by every minigame (a score that carries.
//
// History: there used to be two wallets. `hints.js` kept an in-game "hint"
// balance under 'apex-hints-v1' and `tips.js` kept an "apex-tips-v1" balance
// spent in the shop, so a player could own 12 tips in the shop and see 0 in
// Ball Knowledge. The operator confirmed they are the SAME currency, so this
// module is now the only wallet and `hints.js` is a thin alias over it
// (balance = tips, spend 1 tip = 1 hint).
//
// Storage: 'apex-tips-v1' (integer). The legacy hint wallet is migrated once on
// first read so nobody loses a balance they already earned.
// ============================================================================

export const TIPS_KEY = 'apex-tips-v1';
export const COSMETICS_KEY = 'apex-cosmetics-v1';
export const TIPS_EVENT = 'apex-tips-changed';
// Old in-game wallet, folded into TIPS_KEY on first read.
const LEGACY_HINTS_KEY = 'apex-hints-v1';

function storage() {
  try { return typeof localStorage === 'undefined' ? null : localStorage; } catch { return null; }
}

function readRaw() {
  const store = storage();
  if (!store) return 0;
  try {
    const raw = store.getItem(TIPS_KEY);
    const n = raw === null ? NaN : Number(raw);
    if (Number.isFinite(n)) return Math.max(0, Math.floor(n));
  } catch { /* blocked */ }
  // One-time migration from the retired hint wallet.
  try {
    const legacy = JSON.parse(store.getItem(LEGACY_HINTS_KEY) || 'null');
    const carried = Number(legacy?.balance);
    if (Number.isFinite(carried) && carried > 0) {
      store.setItem(TIPS_KEY, String(Math.floor(carried)));
      store.removeItem(LEGACY_HINTS_KEY);
      return Math.floor(carried);
    }
  } catch { /* nothing to migrate */ }
  return 0;
}

function emit(balance) {
  try {
    window.dispatchEvent(new CustomEvent(TIPS_EVENT, { detail: { balance } }));
  } catch { /* no window (SSR / tests) */ }
}

export function loadTips() {
  return readRaw();
}

export function saveTips(amount) {
  const next = Math.max(0, Math.floor(Number(amount) || 0));
  const store = storage();
  try { store?.setItem(TIPS_KEY, String(next)); } catch { /* quota */ }
  emit(next);
  return next;
}

/**
 * Award tips for a minigame result. `variant` must NOT be endless, the
 * operator rule grants tips in every minigame except its endless variant.
 * Returns the new balance (unchanged for endless).
 */
export function awardTips(base, { endless = false } = {}) {
  if (endless) return loadTips();
  const gained = Math.max(0, Math.floor(Number(base) || 0));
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
  const cost = Math.max(0, Math.floor(Number(amount) || 0));
  const balance = loadTips();
  if (balance < cost) return { ok: false, balance };
  return { ok: true, balance: saveTips(balance - cost) };
}

// ---------------------------------------------------------------------------
// COSMETIC CATALOG, what tips could buy (the Rewards Shop was removed).
// id, label, price in tips, kind, optional accent for the swatch preview.
// ---------------------------------------------------------------------------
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
