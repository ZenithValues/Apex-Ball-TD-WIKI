// ============================================================================
// MINIGAME ANTI-CHEAT ENGINE — deterministic daily seeds (so answers cannot be
// regenerated differently per client), tamper-evident score stamps (checksum),
// timing floors (bots answer instantly), and replay protection (one attempt
// stamp per day/round id). Pure functions where possible for strict tests.
// ============================================================================

/** FNV-1a 32-bit hash -> unsigned int. */
export function fnv1a(str) {
  let h = 0x811c9dc5;
  const s = String(str);
  for (let i = 0; i < s.length; i += 1) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** Deterministic seed for a minigame on a given day (UTC date string). */
export function dailySeed(game, dateStr = new Date().toISOString().slice(0, 10)) {
  return fnv1a(`${game}|${dateStr}|apex-salt-v2`);
}

/** mulberry32 PRNG — fast, deterministic, well-distributed. */
export function makeRng(seed) {
  let a = seed >>> 0;
  return function rng() {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Seeded Fisher-Yates shuffle (pure: returns a new array). */
export function seededShuffle(arr, seed) {
  const rng = makeRng(seed);
  const out = [...arr];
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** Seeded pick of n distinct items. */
export function seededSample(arr, n, seed) {
  return seededShuffle(arr, seed).slice(0, n);
}

// --- Score stamps -----------------------------------------------------------

const MIN_ANSWER_MS = 250; // humans cannot answer meaningful questions faster

/**
 * Create a tamper-evident score stamp. `answers` is the answer log:
 * [{ ms, correct }]. Timing floors make automated answer floods detectable.
 */
export function scoreStamp(game, dateStr, score, answers = []) {
  const tooFast = answers.filter((a) => Number(a.ms) < MIN_ANSWER_MS).length;
  const integrity = tooFast === 0 && answers.every((a) => typeof a.correct === 'boolean');
  const payload = `${game}|${dateStr}|${score}|${answers.length}|${tooFast}|int${integrity ? 1 : 0}`;
  return {
    game,
    date: dateStr,
    score,
    rounds: answers.length,
    tooFast,
    integrity,
    checksum: fnv1a(payload).toString(16),
  };
}

/** Verify a stamp recomputes its checksum and integrity flags. */
export function verifyStamp(stamp) {
  if (!stamp || typeof stamp !== 'object') return false;
  const expected = scoreStamp(stamp.game, stamp.date, stamp.score,
    Array.from({ length: stamp.rounds || 0 }, (_, i) => ({ ms: (i < (stamp.tooFast || 0)) ? 0 : MIN_ANSWER_MS + 1, correct: true })));
  // Rebuild with identical parameters: rounds/tooFast/integrity feed the hash.
  const payload = `${stamp.game}|${stamp.date}|${stamp.score}|${stamp.rounds}|${stamp.tooFast}|int${stamp.integrity ? 1 : 0}`;
  return fnv1a(payload).toString(16) === stamp.checksum && stamp.integrity === true;
}

/**
 * Replay protection: a game/day id can be scored once. Returns true when the
 * submission is fresh (and records it), false on replay.
 */
export function claimAttempt(game, dateStr) {
  try {
    const key = `apex-anticheat-${game}-${dateStr}`;
    if (localStorage.getItem(key)) return false;
    localStorage.setItem(key, String(Date.now()));
    return true;
  } catch {
    return true; // storage unavailable — do not block play
  }
}

export const MIN_ANSWER_MS_EXPORT = MIN_ANSWER_MS;
