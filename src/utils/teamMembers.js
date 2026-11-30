// TEAM ROSTER — must mirror TEAM_ROLES in scripts/cloudflare-proxy-worker.js
// exactly (same addresses, same roles). The worker is the source of truth
// for authentication; this file drives the client UI (role badges, gates).
// Roles: owner | admin | editor. Editors can edit both Values and WIKI;
// admins additionally manage announcements, bug reports and maintenance.
// Verified against the worker by src/utils/teamMembers.test.js.
export const TEAM_MEMBERS = {
  'gustavo.rb1410@gmail.com': { name: 'JustABacon', roleKey: 'owner', roleLabel: 'Owner', icon: '👑' },
  'bananatempest25@gmail.com': { name: 'Nemuiito', roleKey: 'admin', roleLabel: 'Co-Owner', icon: '👑' },
  'johnmustard129@gmail.com': { name: 'Silly Goober', roleKey: 'admin', roleLabel: 'Admin', icon: '🎩' },
  'hellfiregamingytt@gmail.com': { name: 'Hellfire', roleKey: 'admin', roleLabel: 'Admin', icon: '🔥' },
  'bigbig4780@gmail.com': { name: 'HorrenBalls', roleKey: 'editor', roleLabel: 'Editor', icon: '📃' },
  // Corrected email: mnight (with an i), confirmed by the operator 2026-11-11.
  'mnightapexhelper@gmail.com': { name: 'Moonlight', roleKey: 'editor', roleLabel: 'Editor', icon: '🌙' },
  'knwasdo@gmail.com': { name: 'Marshadow', roleKey: 'editor', roleLabel: 'Editor', icon: '📝' },
};

const DYNAMIC_TEAM_MEMBERS = new Map();
const ROLE_LABELS = { owner: 'Owner', admin: 'Admin', editor: 'Editor' };
const ROLE_ICONS = { owner: '👑', admin: '🎩', editor: '📝' };

export function registerRuntimeTeamMember(email, { name, roleKey } = {}) {
  if (!email) return;
  const clean = String(email).trim().toLowerCase();
  if (!clean || TEAM_MEMBERS[clean]) return;
  const prev = DYNAMIC_TEAM_MEMBERS.get(clean) || {};
  const cleanRole = ROLE_LABELS[roleKey] ? roleKey : (prev.roleKey || 'editor');
  const cleanName = String(name || '').trim() || prev.name || clean.split('@')[0];
  DYNAMIC_TEAM_MEMBERS.set(clean, {
    name: cleanName,
    roleKey: cleanRole,
    roleLabel: ROLE_LABELS[cleanRole] || 'Editor',
    icon: ROLE_ICONS[cleanRole] || '👤',
  });
}

export function getTeamMember(email) {
  if (!email) return { name: 'Anonymous', roleLabel: 'Editor', icon: '👤' };
  const clean = String(email).trim().toLowerCase();
  return TEAM_MEMBERS[clean] || DYNAMIC_TEAM_MEMBERS.get(clean) || { name: clean.split('@')[0], roleLabel: 'Editor', icon: '👤' };
}

export function getDisplayName(email, withRole = false) {
  const m = getTeamMember(email);
  return withRole ? `${m.name} ${m.icon} (${m.roleLabel})` : `${m.name} ${m.icon}`;
}
