import { useEffect, useState } from 'react';
import { canEditValue, canEditWiki } from '../utils/roles';
import { TEAM_MEMBERS, registerRuntimeTeamMember } from '../utils/teamMembers';
import { APEX_KV_URL, getAdminHeaders } from '../utils/apexClient';
import { getAdminCredentials, getAdminRole, getAdminSessionToken, saveAdminRole } from '../utils/adminSession';

const ADMIN_ROLES = new Set(['owner', 'admin_plus', 'admin', 'lead_value_editor', 'lead_wiki_editor', 'value_editor', 'wiki_editor', 'editor']);
export function isAdminRole(role) {
  if (!role) return false;
  return ADMIN_ROLES.has(role.toLowerCase()) || canEditValue(role) || canEditWiki(role);
}

const NOT_LOGGED_IN = { loading: false, isAdmin: false, role: null, email: null };
const CHECK_INTERVAL_MS = 60000;
let verification = null;
let cached = null;

// Shared across all hook instances: Header, mobile nav, announcements and App
// must not each trigger a separate verification on every render. This is a UI
// gate only: public static files still need real server/edge access control.
async function verifySavedCredentials() {
  let email;
  let passcode;
  try {
    const credentials = getAdminCredentials();
    email = credentials.email;
    passcode = credentials.passcode;
  } catch { return NOT_LOGGED_IN; }
  const token = getAdminSessionToken();
  if (!email || (!token && (!passcode || passcode === 'apex2026'))) return NOT_LOGGED_IN;
  const cachedRole = getAdminRole();
  const staticRole = TEAM_MEMBERS[email]?.roleKey || null;
  const key = `${email}\0${token || passcode}\0${cachedRole || ''}`;
  if (cached?.key === key && Date.now() < cached.expires) return cached.result;
  if (verification?.key === key) return verification.promise;

  const promise = (async () => {
    const headers = getAdminHeaders();
    // Ask the worker's live roster (/roles) first so dynamically added team
    // members (created via /admin -> Team & access) resolve their live role
    // without needing a client-side code update.
    const rolesRes = await fetch(`${APEX_KV_URL}/roles`, { headers, cache: 'no-store' }).catch(() => null);
    let result = NOT_LOGGED_IN;
    let verified = false;

    if (rolesRes?.ok) {
      const rolesMap = await rolesRes.json().catch(() => null);
      if (rolesMap && typeof rolesMap === 'object' && !Array.isArray(rolesMap)) {
        const normalized = Object.fromEntries(
          Object.entries(rolesMap).map(([k, v]) => [String(k).trim().toLowerCase(), String(v || '').trim().toLowerCase()]),
        );
        const liveRole = normalized[email];
        if (liveRole) {
          saveAdminRole(liveRole);
          registerRuntimeTeamMember(email, { roleKey: liveRole });
          result = { loading: false, isAdmin: true, role: liveRole, email };
          verified = true;
        }
      }
    } else if (!rolesRes || rolesRes.status === 404) {
      // Fallback for older workers / local mocks that expose /changes only.
      const changesRes = await fetch(`${APEX_KV_URL}/changes`, { headers, cache: 'no-store' }).catch(() => null);
      if (changesRes?.body) changesRes.body.cancel().catch(() => {});
      if (changesRes?.ok) {
        const fallbackRole = cachedRole || staticRole || 'editor';
        if (fallbackRole) saveAdminRole(fallbackRole);
        result = { loading: false, isAdmin: true, role: fallbackRole, email };
        verified = true;
      }
    } else if (rolesRes.body) {
      rolesRes.body.cancel().catch(() => {});
    }

    cached = { key, result, expires: Date.now() + (verified ? CHECK_INTERVAL_MS : 5000) };
    return result;
  })().finally(() => { if (verification?.key === key) verification = null; });
  verification = { key, promise };
  return promise;
}

export function notifyAdminAuthChange() {
  cached = null;
  window.dispatchEvent(new CustomEvent('apex-admin-auth-changed'));
}

export function useAdminStatus() {
  const [state, setState] = useState({ loading: true, isAdmin: false, role: null, email: null });
  useEffect(() => {
    let active = true;
    let generation = 0;
    const refresh = async () => {
      const check = ++generation;
      const result = await verifySavedCredentials();
      if (active && check === generation) setState(result);
    };
    const onStorage = (event) => {
      if (!event.key || event.key === 'apex-admin-email-v1' || event.key === 'apex-admin-passcode-v1' || event.key === 'apex-admin-session-v1' || event.key === 'apex-admin-role-v1') refresh();
    };
    refresh();
    const timer = window.setInterval(refresh, CHECK_INTERVAL_MS);
    window.addEventListener('apex-admin-auth-changed', refresh);
    window.addEventListener('storage', onStorage);
    return () => {
      active = false;
      window.clearInterval(timer);
      window.removeEventListener('apex-admin-auth-changed', refresh);
      window.removeEventListener('storage', onStorage);
    };
  }, []);
  return state;
}
