import { iconText as __iconText } from "../IconText";import { useCallback, useEffect, useState } from 'react';
import {
  listAdminAccounts, createAdminInvite, resetAdminPasscode, mutateAdminRoster } from
'../../utils/adminAccounts';
import { registerRuntimeTeamMember } from '../../utils/teamMembers';
import { allRoleRows, PERMISSION_KEYS } from '../../utils/rolesResolution';
import OCRankEditor from './OCRankEditor';
import './AdminTeamPanel.css';

import Dropdown from '../Dropdown';
// Full role list (the 10-role matrix plus the plain Editor default).
const ROLE_OPTIONS = [
['owner', 'Owner'],
['admin', 'Admin'],
['lead_value_editor', 'Lead Value Editor'],
['lead_wiki_editor', 'Lead Wiki Editor'],
['value_editor', 'Value Editor'],
['wiki_editor', 'Wiki Editor'],
['trial_value_editor', 'Trial Value Editor'],
['trial_wiki_editor', 'Trial Wiki Editor'],
['head_moderator', 'Head Moderator'],
['moderator', 'Moderator'],
['editor', 'Editor']];


const PERM_LABELS = {
  valueEdit: 'Values', wikiEdit: 'Wiki', announce: 'Announce',
  valueLogs: 'Value Logs', wikiLogs: 'Wiki Logs', botDash: 'Bot Dash',
  botMod: 'Trade Mod', tradeSessions: 'Trade Sessions', trialGate: 'Trial Gate'
};

function relative(iso) {
  if (!iso) return 'never';
  const diff = Date.now() - new Date(iso).getTime();
  if (!Number.isFinite(diff)) return 'unknown';
  const mins = Math.round(diff / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.round(hours / 24)}d ago`;
}

/**
 * Self-service team management. The owner can create, rename, re-role and
 * remove accounts right here, no worker deploy, no code change, no asking
 * anyone. Presence (joined / online) comes from the worker's heartbeat.
 */
export default function AdminTeamPanel({ role }) {
  const [accounts, setAccounts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');
  const [result, setResult] = useState(null);
  const [copied, setCopied] = useState(false);
  const [canEditRanks, setCanEditRanks] = useState(false);
  const [newEmail, setNewEmail] = useState('');
  const [newName, setNewName] = useState('');
  const [newRole, setNewRole] = useState('editor');
  const isOwner = role === 'owner';

  const load = useCallback(async () => {
    const res = await listAdminAccounts();
    if (res.ok && Array.isArray(res.accounts)) {
      res.accounts.forEach((a) => registerRuntimeTeamMember(a.email, { name: a.name, roleKey: a.role }));
      setAccounts(res.accounts);
      setCanEditRanks(Boolean(res.canEditRanks));
      setError('');
    } else {
      setError(res.status === 404 ?
      'The database server still needs its 2026-11-02.5 update. Deploy scripts/cloudflare-proxy-worker.js to enable account management.' :
      res.error || 'Could not load team accounts.');
    }
    setLoading(false);
  }, []);

  useEffect(() => {load();}, [load]);

  async function invite(email) {
    setBusy(email);setResult(null);setError('');
    const res = await createAdminInvite(email, 60);
    if (!res.ok) setError(res.error || 'Could not create an invite.');else
    {
      setResult({
        kind: 'invite', email,
        title: 'Invite link ready, send it privately',
        body: `${window.location.origin}${res.claimPath}`,
        note: 'Works once, expires in 60 minutes. Never post this link publicly.'
      });
    }
    setBusy('');
  }

  async function reset(email) {
    if (!window.confirm(`Reset the passcode for ${email}? Their old passcode and all active sessions will stop working immediately.`)) return;
    setBusy(email);setResult(null);setError('');
    const res = await resetAdminPasscode(email);
    if (!res.ok) setError(res.error || 'Could not reset the passcode.');else
    {
      setResult({ kind: 'reset', email, title: 'New passcode, shown once', body: res.passcode, note: 'Copy this and give it to the editor privately.' });
      await load();
    }
    setBusy('');
  }

  function changeRole(account, nextRole) {
    if (nextRole === 'owner' && account.role !== 'owner' && !window.confirm(
      `Transfer OWNER to ${account.email}? They will be able to create, remove and re-role every account.`
    )) return;
    mutate('role', account.email, { role: nextRole });
  }

  async function mutate(action, email, extra = {}) {
    if (action === 'remove' && !window.confirm(`Remove ${email} from the team? Their passcode and sessions stop working immediately.`)) return;
    setBusy(email);setError('');
    const res = await mutateAdminRoster(action, email, extra);
    if (!res.ok) setError(res.error || `Could not ${action} that account.`);else
    await load();
    setBusy('');
  }

  async function create() {
    setBusy('create');setError('');
    const res = await mutateAdminRoster('create', newEmail.trim(), { role: newRole, name: newName.trim() });
    if (!res.ok) setError(res.error || 'Could not create that account.');else
    {setNewEmail('');setNewName('');setNewRole('editor');await load();}
    setBusy('');
  }

  async function copy() {
    if (!result) return;
    try {await navigator.clipboard.writeText(result.body);setCopied(true);setTimeout(() => setCopied(false), 2200);}
    catch {/* selectable */}
  }

  if (role !== 'owner' && role !== 'admin') return null;

  return (
    <section className="admin-team" aria-label="Team accounts and access">
      <div className="admin-team-head">
        <div>
          <h2>{__iconText("\uD83D\uDC65")} Team & access</h2>
          <p>Create accounts yourself, no code changes needed. Passcodes are generated with a one-time invite link.</p>
        </div>
        <button type="button" className="admin-team-refresh" onClick={load} aria-label="Refresh account list">↻ Refresh</button>
      </div>

      {error && <p className="admin-team-error" role="alert">{error}</p>}

      {__iconText(isOwner &&
      <div className="admin-team-create">
          <input type="email" value={newEmail} onChange={(e) => setNewEmail(e.target.value)} placeholder="neweditor@email.com" aria-label="New account email" />
          <input value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="Display name" aria-label="Display name" />
          <div style={{ minWidth: 150 }}>
            <Dropdown
            ariaLabel="New account role"
            value={newRole}
            onChange={setNewRole}
            options={ROLE_OPTIONS.map(([value, label]) => ({ value, label }))}
          />
          </div>
          <button type="button" className="filled" onClick={create} disabled={busy === 'create' || !newEmail.trim()}>
            {__iconText(busy === 'create' ? 'Working…' : '➕ Create account')}
          </button>
        </div>)
      }

      <div className="admin-team-list">
        {loading && <p className="admin-team-empty">Loading accounts…</p>}
        {__iconText(!loading && accounts.map((account) =>
        <div className="admin-team-row" key={account.email}>
            <div className="admin-team-person">
              <span className={`admin-team-dot ${account.online ? 'online' : account.provisioned ? 'ready' : 'pending'}`} aria-hidden="true" />
              <div>
                <strong>{account.name || account.email}</strong>
                <small>{account.email}</small>
                <small className="admin-team-meta">
                  {__iconText(account.online ? '🟢 Online now' : `⚪ Offline · seen ${relative(account.lastSeenAt)}`)}
                  {' · '}Joined {relative(account.joinedAt)}
                </small>
              </div>
            </div>
            {isOwner &&
          <div className="admin-team-edit">
                <input
              defaultValue={account.name || ''}
              key={`name-${account.name}`}
              aria-label={`Display name for ${account.email}`}
              onBlur={(e) => {if (e.target.value !== account.name) mutate('name', account.email, { name: e.target.value });}}
              onKeyDown={(e) => {if (e.key === 'Enter') e.target.blur();}}
            />
                <div style={{ width: 132 }}>
                  <Dropdown
                ariaLabel={`Role for ${account.email}`}
                value={account.role}
                disabled={account.role === 'owner'}
                onChange={(value) => changeRole(account, value)}
                options={[
                { value: 'owner', label: 'Owner' },
                ...ROLE_OPTIONS.filter(([v]) => v !== 'owner').map(([value, label]) => ({ value, label }))]
                }
              />
                </div>
              </div>
          }
            <div className="admin-team-actions">
              <button type="button" disabled={busy === account.email} onClick={() => invite(account.email)}>{__iconText("\uD83D\uDD17")} Invite</button>
              <button type="button" disabled={busy === account.email} onClick={() => reset(account.email)}>{__iconText("\uD83D\uDD04")} Reset</button>
              {isOwner && account.role !== 'owner' &&
            <button type="button" className="admin-btn-danger" disabled={busy === account.email} onClick={() => mutate('remove', account.email)}>{__iconText("\uD83D\uDDD1\uFE0F")} Remove</button>
            }
            </div>
          </div>
        ))}
      </div>

      {result &&
      <div className="admin-team-result">
          <div className="admin-team-result-head">
            <strong>{__iconText(result.title)}</strong>
            <button type="button" onClick={() => {setResult(null);setCopied(false);}} aria-label="Dismiss">✕</button>
          </div>
          <p>{result.email}</p>
          <code>{result.body}</code>
          <div className="admin-team-result-actions">
            <button type="button" onClick={copy}>{copied ? '✓ Copied' : 'Copy'}</button>
            <span>{result.note}</span>
          </div>
        </div>
      }
      {canEditRanks && <OCRankEditor />}
      <p className="admin-team-foot">Only the owner can create, remove, rename or re-role accounts. Every change is written to the admin audit log.</p>

      <div className="admin-roles-matrix" data-testid="roles-matrix">
        <h3>Roles matrix</h3>
        <p className="admin-roles-matrix-note">What each role can do. Trial roles block edits that would change more than 20% of the values table.</p>
        <div className="admin-roles-matrix-scroll">
          <table>
            <thead>
              <tr>
                <th>Role</th>
                {PERMISSION_KEYS.map((key) => <th key={key}>{PERM_LABELS[key] || key}</th>)}
              </tr>
            </thead>
            <tbody>
              {__iconText(Object.entries(allRoleRows()).map(([role, row]) =>
              <tr key={role}>
                  <td>{(ROLE_OPTIONS.find(([v]) => v === role) || [role, role])[1]}</td>
                  {PERMISSION_KEYS.map((key) =>
                <td key={key} title={PERM_LABELS[key] || key}>
                      {__iconText(row[key] >= 2 ? '✅' : row[key] === 1 ? '◐' : '🚫')}
                    </td>
                )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </section>);

}
