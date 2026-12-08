// ============================================================================
// ROLES RESOLUTION ENGINE v2 — the authoritative numeric permission matrix.
// Every route, component and API decision resolves through can() below.
// Values: 2 = full control, 1 = scoped/granted, 0 = DENIED (403).
// The UI and the Wiki API both read this table; adding a role = one row.
// ============================================================================

import { normalizeRole } from './roles';

//                            valueEdit wikiEdit announce valueLogs wikiLogs botDash botMod tradeSessions trialGate
const MATRIX = {
  owner:               { valueEdit: 2, wikiEdit: 2, announce: 2, valueLogs: 2, wikiLogs: 2, botDash: 2, botMod: 2, tradeSessions: 2, trialGate: 0 },
  admin:               { valueEdit: 2, wikiEdit: 2, announce: 2, valueLogs: 2, wikiLogs: 2, botDash: 2, botMod: 2, tradeSessions: 2, trialGate: 0 },
  lead_value_editor:   { valueEdit: 2, wikiEdit: 0, announce: 1, valueLogs: 2, wikiLogs: 0, botDash: 0, botMod: 0, tradeSessions: 0, trialGate: 0 },
  lead_wiki_editor:    { valueEdit: 0, wikiEdit: 2, announce: 1, valueLogs: 0, wikiLogs: 2, botDash: 0, botMod: 0, tradeSessions: 0, trialGate: 0 },
  value_editor:        { valueEdit: 1, wikiEdit: 0, announce: 0, valueLogs: 0, wikiLogs: 0, botDash: 0, botMod: 0, tradeSessions: 0, trialGate: 0 },
  wiki_editor:         { valueEdit: 0, wikiEdit: 1, announce: 0, valueLogs: 0, wikiLogs: 0, botDash: 0, botMod: 0, tradeSessions: 0, trialGate: 0 },
  trial_value_editor:  { valueEdit: 1, wikiEdit: 0, announce: 0, valueLogs: 0, wikiLogs: 0, botDash: 0, botMod: 0, tradeSessions: 0, trialGate: 1 },
  trial_wiki_editor:   { valueEdit: 0, wikiEdit: 1, announce: 0, valueLogs: 0, wikiLogs: 0, botDash: 0, botMod: 0, tradeSessions: 0, trialGate: 1 },
  head_moderator:      { valueEdit: 0, wikiEdit: 0, announce: 0, valueLogs: 0, wikiLogs: 0, botDash: 1, botMod: 2, tradeSessions: 2, trialGate: 0 },
  moderator:           { valueEdit: 0, wikiEdit: 0, announce: 0, valueLogs: 0, wikiLogs: 0, botDash: 1, botMod: 0, tradeSessions: 1, trialGate: 0 },
};

export const PERMISSION_KEYS = [
  'valueEdit', 'wikiEdit', 'announce', 'valueLogs', 'wikiLogs', 'botDash', 'botMod', 'tradeSessions', 'trialGate',
];

/**
 * Central permission check.
 * @param {string} role raw role id (legacy aliases normalized)
 * @param {'valueEdit'|'wikiEdit'|'announce'|'valueLogs'|'wikiLogs'|'botDash'|'botMod'|'tradeSessions'|'trialGate'} permission
 * @param {'full'|'scoped'} [scope] 'scoped' accepts level-1 grants as well; default 'full' (level 2)
 * @returns {boolean}
 */
export function can(role, permission, scope = 'full') {
  const r = normalizeRole(role);
  const row = MATRIX[r];
  if (!row) return false;
  const level = row[permission] ?? 0;
  if (level === 0) return false;
  return scope === 'scoped' ? level >= 1 : level >= (scope === 'full' ? 2 : 1);
}

/** Numeric level (0/1/2) for dashboards and the Roles matrix UI. */
export function levelOf(role, permission) {
  const row = MATRIX[normalizeRole(role)];
  return row ? (row[permission] ?? 0) : 0;
}

/** Full row for UI rendering (read-only display of the matrix). */
export function roleRow(role) {
  return { ...(MATRIX[normalizeRole(role)] || Object.fromEntries(PERMISSION_KEYS.map((k) => [k, 0]))) };
}

export function allRoleRows() {
  return Object.fromEntries(Object.entries(MATRIX).map(([k, v]) => [k, { ...v }]));
}

/**
 * Resolve an authenticated user's effective access map — used by useAdminStatus
 * and by the Wiki API worker to decide 200 vs 403 per endpoint.
 */
export function resolveAccess(role) {
  const r = normalizeRole(role);
  return {
    role: r,
    valueEdit: can(r, 'valueEdit', 'scoped'),
    valueEditFull: can(r, 'valueEdit'),
    wikiEdit: can(r, 'wikiEdit', 'scoped'),
    wikiEditFull: can(r, 'wikiEdit'),
    announcements: can(r, 'announce', 'scoped'),
    valueLogs: can(r, 'valueLogs', 'scoped'),
    wikiLogs: can(r, 'wikiLogs', 'scoped'),
    botDash: can(r, 'botDash', 'scoped'),
    botDashControl: can(r, 'botDash'),
    tradeModeration: can(r, 'botMod', 'scoped'),
    tradeSessions: can(r, 'tradeSessions', 'scoped'),
    trial: levelOf(r, 'trialGate') === 1,
  };
}

export { normalizeRole };
