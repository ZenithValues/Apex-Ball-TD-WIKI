// ============================================================================
// SFX — DISABLED (site-wide, by request).
// Sound effects and every SFX option (footer toggle, shop toggle) are gone:
// playSfx is a hard no-op, isSfxEnabled always reports off, and setSfxEnabled
// can no longer turn sound back on. Kept as a stub so existing call sites
// (achievements, lessons, search) keep compiling without sound.
// ============================================================================

export const SFX_PREF_KEY = 'apex-sfx-v1';

/** No-op: sound is disabled. */
export function setSfxEnabled() { /* disabled */ }

/** Always false: sound is disabled. */
export function isSfxEnabled() { return false; }

/** Play a named sound. Hard no-op: sound is disabled site-wide. */
export function playSfx() { /* disabled */ }
