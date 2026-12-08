// ROLE GATES v2 - entry-safe module (kept out of the initial bundle; utils/
// adminForms re-exports these symbols for existing admin callers).
//
// OPERATOR ROLE MATRIX (2026-12-07). Raw roles:
//   owner, admin, lead_value_editor, lead_wiki_editor, value_editor, wiki_editor,
//   trial_value_editor, trial_wiki_editor, head_moderator, moderator
// LEGACY aliases kept: admin_plus -> admin, editor -> value_editor.
//
// Perms summary (see rolesResolution.js for the numeric matrix):
//   Owner / Admin              -> EVERYTHING (incl. Bot Dash, webhooks, announcements, all logs)
//   Lead Value Editor          -> value edits + announcements + VALUE logs. NO wiki edit, NO Bot Dash.
//   Lead WIKI Editor           -> wiki edits  + announcements + WIKI logs.  NO value edit, NO Bot Dash.
//   Value Editor               -> value edits ONLY (no wiki, no Bot Dash, no announcements/logs).
//   WIKI Editor                -> wiki edits ONLY (symmetric).
//   Trial Value Editor         -> value edits ONLY, magnitude gated (see isValueChangeAllowed).
//                                 BLOCKED from everything else.
//   Trial WIKI Editor          -> wiki edits ONLY. BLOCKED from everything else.
//   Head Moderator             -> Bot Dash MODERATION scope only: trade-verification sessions +
//                                 their logs. NO webhooks / auto-react / auto-answer controls.
//   Moderator                  -> trade-verification sessions VIEW ONLY.
//
// FLAGGED ASSUMPTIONS (operator absent from clarification prompt):
//   A1: "Exotic" scarcity tier placed between Rare and Extremely Rare.
//   A2: Trial Value Editor blocks >20% changes; <=20% allowed (the 10% lower
//       bound read as descriptor, not a hard floor).
// ============================================================================

const LEGACY_ROLE_MAP = {
  admin_plus: 'admin',
  editor: 'value_editor',
};

export function normalizeRole(role) {
  if (!role) return null;
  const r = String(role).toLowerCase().trim();
  return LEGACY_ROLE_MAP[r] || r;
}

const ALL_ROLES_RAW = [
  'owner', 'admin', 'admin_plus',
  'lead_value_editor', 'lead_wiki_editor',
  'value_editor', 'wiki_editor', 'editor',
  'trial_value_editor', 'trial_wiki_editor',
  'head_moderator', 'moderator',
];

export const VALUE_ROLES = ['owner', 'admin_plus', 'admin', 'lead_value_editor', 'value_editor', 'editor', 'trial_value_editor'];
export const WIKI_ROLES = ['owner', 'admin_plus', 'admin', 'lead_wiki_editor', 'wiki_editor', 'editor', 'trial_wiki_editor'];
export const FANART_ROLES = ['owner', 'admin_plus', 'admin', 'fanart_editor', 'editor'];

export function canEditValue(role) {
  if (!role) return false;
  const raw = String(role).toLowerCase().trim();
  return VALUE_ROLES.includes(normalizeRole(role)) || VALUE_ROLES.includes(raw);
}

export function canEditWiki(role) {
  if (!role) return false;
  const raw = String(role).toLowerCase().trim();
  return WIKI_ROLES.includes(normalizeRole(role)) || WIKI_ROLES.includes(raw);
}

export function canEditFanart(role) {
  if (!role) return false;
  const raw = String(role).toLowerCase().trim();
  return FANART_ROLES.includes(normalizeRole(role)) || FANART_ROLES.includes(raw);
}

export function canEditAnnouncements(role) {
  return ['owner', 'admin', 'lead_value_editor', 'lead_wiki_editor'].includes(normalizeRole(role));
}

/** LOGS V2 visibility: leads see their domain logs only; owner/admin see all. */
export function canViewLogs(role, domain = 'all') {
  const r = normalizeRole(role);
  if (['owner', 'admin'].includes(r)) return true;
  if (r === 'lead_value_editor') return domain === 'value';
  if (r === 'lead_wiki_editor') return domain === 'wiki';
  return false;
}

export function canViewValueLogs(role) {
  const r = normalizeRole(role);
  return ['owner', 'admin', 'lead_value_editor'].includes(r);
}

export function canViewWikiLogs(role) {
  const r = normalizeRole(role);
  return ['owner', 'admin', 'lead_wiki_editor'].includes(r);
}

/** Bot Dash access gate. Moderators get a restricted scope. */
export function canAccessBotDash(role) {
  return ['owner', 'admin', 'head_moderator', 'moderator'].includes(normalizeRole(role));
}

/** Full Bot Dash control (webhooks, auto-react, auto-answer). Owner/Admin only. */
export function canControlBotDash(role) {
  return ['owner', 'admin'].includes(normalizeRole(role));
}

/** Head Moderator: moderation scope — sessions + logs of trade verification. */
export function canModerateTrades(role) {
  return ['owner', 'admin', 'head_moderator'].includes(normalizeRole(role));
}

/** Moderator tier: view sessions only (no logs write, no controls). */
export function canViewTradeSessions(role) {
  return ['owner', 'admin', 'head_moderator', 'moderator'].includes(normalizeRole(role));
}

/**
 * Trial Value Editor magnitude gate (FLAGGED ASSUMPTION A2):
 * - change pct = |new - old| / max(|old|, 1)
 * - pct > 20%  -> BLOCKED for trial_value_editor (allowed for everyone else)
 * - pct <= 20% -> allowed
 * Returns { allowed, pct, reason }.
 */
export function isValueChangeAllowed(role, oldValue, newValue) {
  const r = normalizeRole(role);
  const o = Number(oldValue);
  const n = Number(newValue);
  if (!Number.isFinite(o) || !Number.isFinite(n)) {
    return r === 'trial_value_editor'
      ? { allowed: false, pct: null, reason: 'trial editors may only edit numeric values' }
      : { allowed: true, pct: null, reason: null };
  }
  const pct = Math.abs(n - o) / Math.max(Math.abs(o), 1);
  if (r === 'trial_value_editor' && pct > 0.20) {
    return { allowed: false, pct, reason: `trial value editors may not change values by more than 20% (this change is ${(pct * 100).toFixed(1)}%)` };
  }
  return { allowed: true, pct, reason: null };
}

/** Trial editors cannot switch domains at all. */
export function canCrossDomains(role) {
  return !['trial_value_editor', 'trial_wiki_editor'].includes(normalizeRole(role));
}

export const KNOWN_ROLES = ALL_ROLES_RAW;
