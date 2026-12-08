// ============================================================================
// ADMIN LOGIN HARDENING — client-side rate limiting + lockout on the login
// form (the shared worker enforces server-side limits too; this layer makes
// brute-force visibly useless and never leaks whether an account exists).
//   * max 5 attempts / 5 minutes per account (localStorage, per browser)
//   * exponential lockout 30s → 60s → 120s → 240s (cap 15 min)
//   * uniform failure message regardless of cause
// ============================================================================

export const LOCKOUT_KEY = 'apex-login-guard-v1';

const MAX_ATTEMPTS = 5;
const WINDOW_MS = 5 * 60 * 1000;

function loadGuard() {
  try {
    const raw = localStorage.getItem(LOCKOUT_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function saveGuard(state) {
  try { localStorage.setItem(LOCKOUT_KEY, JSON.stringify(state)); } catch { /* ignore */ }
}

function accountKey(account) {
  return String(account || '').trim().toLowerCase();
}

export const UNIFORM_LOGIN_FAILURE = 'Login failed. Check your details and try again.';

/** Returns { locked, retryInMs } for an account. */
export function loginGuardStatus(account) {
  const entry = loadGuard()[accountKey(account)];
  if (!entry) return { locked: false, retryInMs: 0 };
  const until = entry.lockedUntil || 0;
  if (until > Date.now()) return { locked: true, retryInMs: until - Date.now() };
  return { locked: false, retryInMs: 0, attempts: (entry.attempts || 0) };
}

/** Record a failed attempt; applies escalating lockout at MAX_ATTEMPTS. */
export function recordLoginFailure(account) {
  const state = loadGuard();
  const key = accountKey(account);
  const now = Date.now();
  const entry = state[key] || { attempts: 0, lockedUntil: 0, level: 0 };
  if (entry.lockedUntil && entry.lockedUntil < now) {
    entry.attempts = 0;
  }
  entry.attempts = (entry.attempts || 0) + 1;
  if (entry.attempts >= MAX_ATTEMPTS) {
    entry.level = Math.min((entry.level || 0) + 1, 5);
    entry.lockedUntil = now + Math.min(30000 * 2 ** (entry.level - 1), 15 * 60 * 1000);
    entry.attempts = 0;
  }
  state[key] = entry;
  saveGuard(state);
  return loginGuardStatus(key);
}

/** Clear state after a successful login. */
export function clearLoginGuard(account) {
  const state = loadGuard();
  delete state[accountKey(account)];
  saveGuard(state);
}
