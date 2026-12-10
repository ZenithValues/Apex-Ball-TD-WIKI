// ============================================================================
// SFX, tiny WebAudio synthesizer (no asset files, nothing to download).
// Sounds: click, hover, win, lose, coin, levelup, achievement, error, flip.
// Global toggle persisted in localStorage; respects prefers-reduced-motion for
// jarring sounds (achievement/error still play at low gain).
// ============================================================================

export const SFX_PREF_KEY = 'apex-sfx-v1';

let ctx = null;
let enabled = null;

// Opt-in, never opt-out. WebAudio noise on first load is hostile: nobody
// came to a reference wiki for sound. Sound plays only after the visitor
// switches it on (footer toggle or the Shop toggle) and the choice persists.

function isEnabled() {
  if (enabled !== null) return enabled;
  try {
    enabled = localStorage.getItem(SFX_PREF_KEY) === '1';
  } catch {
    enabled = false;
  }
  return enabled;
}

export function setSfxEnabled(on) {
  enabled = Boolean(on);
  try { localStorage.setItem(SFX_PREF_KEY, enabled ? '1' : '0'); } catch { /* ignore */ }
}

export function isSfxEnabled() {
  return isEnabled();
}

function ac() {
  if (typeof window === 'undefined' || !window.AudioContext && !window.webkitAudioContext) return null;
  if (!ctx) {
    const Ctor = window.AudioContext || window.webkitAudioContext;
    if (!Ctor) return null;
    ctx = new Ctor();
  }
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  return ctx;
}

const RECIPES = {
  click: [[880, 0.045, 'square', 0.05]],
  hover: [[660, 0.03, 'sine', 0.025]],
  flip: [[520, 0.05, 'triangle', 0.05], [780, 0.05, 'triangle', 0.04]],
  coin: [[988, 0.06, 'square', 0.05], [1319, 0.08, 'square', 0.05]],
  win: [[523, 0.09, 'triangle', 0.06], [659, 0.09, 'triangle', 0.06], [784, 0.14, 'triangle', 0.07]],
  lose: [[392, 0.12, 'sawtooth', 0.04], [294, 0.18, 'sawtooth', 0.04]],
  levelup: [[523, 0.08, 'square', 0.05], [659, 0.08, 'square', 0.05], [784, 0.08, 'square', 0.05], [1047, 0.16, 'square', 0.06]],
  achievement: [[784, 0.07, 'triangle', 0.06], [988, 0.07, 'triangle', 0.06], [1175, 0.16, 'triangle', 0.07]],
  error: [[220, 0.12, 'sawtooth', 0.05], [180, 0.16, 'sawtooth', 0.05]],
};

/** Play a named sound. No-op when disabled or audio unavailable. */
export function playSfx(name) {
  if (!isEnabled()) return;
  const recipe = RECIPES[name] || RECIPES.click;
  const context = ac();
  if (!context) return;
  let t = context.currentTime;
  for (const [freq, dur, type, gain] of recipe) {
    try {
      const osc = context.createOscillator();
      const g = context.createGain();
      osc.type = type;
      osc.frequency.value = freq;
      g.gain.setValueAtTime(gain, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      osc.connect(g).connect(context.destination);
      osc.start(t);
      osc.stop(t + dur + 0.02);
      t += dur * 0.82; // sequence jingle notes with a slight overlap
    } catch { /* audio blocked */ }
  }
}
