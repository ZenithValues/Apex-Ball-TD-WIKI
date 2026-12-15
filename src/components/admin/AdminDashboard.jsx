import { iconText as __iconText } from "../IconText";import { useEffect, useState } from 'react';
import 'framer-motion';
import { fetchActiveAnnouncements, fetchWorkerInfo, fetchWorkerVersion } from '../../utils/apexClient';
import { EXPECTED_WORKER_VERSION } from '../../config/workerVersion';
import AdminGuide from './AdminGuide';
import AdminTeamPanel from './AdminTeamPanel';
import CollapsiblePanel from './CollapsiblePanel';
import { BUILD_STAMP } from '../../generated/buildStamp.js';
import { quotaState } from '../../utils/kvQuota';
import { listPublishes } from '../../utils/publishOutbox';
import { formatSiteDate, formatSiteNumber } from '../../utils/formatNumber';

const EDIT_ICONS = { values: '💰', wiki: '📖', map: '🗺️', crate: '📦', material: '🧪', skin: '🎨', system: '⚙️' };

export default function AdminDashboard({
  stats, wikiCount, shinyCount, edits24h, role,
  wikiAllowed, valueAllowed, maintenance, onToggleMaintenance,
  recentEdits, onNavigate
}) {
  const canManage = role === 'owner' || role === 'admin';
  // Cloudflare free plan: 1,000 KV writes/day. Every publish costs ~4 of them
  // (a full bundle publish costs more), so this meter is what stops an editor
  // from discovering the limit by getting a failed save.
  const budget = quotaState();
  const queued = listPublishes().length;
  const [announcementCount, setAnnouncementCount] = useState(null);
  const [worker, setWorker] = useState({ version: null, loading: true });
  const [batchLive, setBatchLive] = useState(null);

  useEffect(() => {
    let alive = true;
    fetchWorkerVersion().
    then((v) => {if (alive) setWorker({ version: v, loading: false });}).
    catch(() => {if (alive) setWorker({ version: null, loading: false });});
    return () => {alive = false;};
  }, []);

  // Is the deployed worker new enough to accept ONE commit for many rows? A
  // stale worker silently falls back to one publish per row, which is the exact
  // thing that burns the 1,000/day allowance, so say it out loud.
  useEffect(() => {
    let alive = true;
    fetchWorkerInfo().
    then((info) => {if (alive) setBatchLive(info.capabilities.includes('batch-commit'));}).
    catch(() => {if (alive) setBatchLive(null);});
    return () => {alive = false;};
  }, []);

  useEffect(() => {
    let alive = true;
    fetchActiveAnnouncements().
    then((list) => {if (alive) setAnnouncementCount(Array.isArray(list) ? list.length : 0);}).
    catch(() => {});
    const onUpdated = () =>
    fetchActiveAnnouncements().
    then((list) => {if (alive) setAnnouncementCount(Array.isArray(list) ? list.length : 0);}).
    catch(() => {});
    window.addEventListener('apex-announcements-updated', onUpdated);
    return () => {
      alive = false;
      window.removeEventListener('apex-announcements-updated', onUpdated);
    };
  }, []);

  // One tone per metric so the grid reads as a status board rather than a
  // wall of identical cards.
  const metrics = [
  { label: 'Edits in 24h', value: edits24h ?? '·', icon: '🕒', tone: 'var(--ad-accent)', note: 'From the latest 200 shared changes.' },
  { label: 'Units', value: stats.units, icon: '⚔️', tone: '#7c8cff' },
  { label: 'Value overrides', value: stats.values, icon: '💰', tone: 'var(--ad-good)' },
  { label: 'WIKI overrides', value: wikiCount, icon: '📖', tone: '#5eead4' },
  { label: 'Shiny units', value: shinyCount, icon: '🌟', tone: 'var(--ad-warn)' },
  { label: 'Announcements live', value: announcementCount === null ? '·' : `${announcementCount}/5`, icon: '📢', tone: 'var(--ad-bad)' }];


  return (
    <div className="admin-dashboard-shell">
      <div className="admin-page-head">
        <div>
          <span className="admin-kicker">Editor · {role}</span>
          <h1>Mission control</h1>
          <p>
            Everything you publish here lands on the Test Realm and the live site within about a
            minute. Start with the actions below, or jump straight into a section.
          </p>
        </div>
      </div>

      <section className="admin-metrics" aria-label="Site totals">
        {metrics.map((m) =>
        <article key={m.label} className="admin-metric" style={{ '--ad-metric-tone': m.tone }}>
            <span className="admin-metric-icon" aria-hidden="true">{__iconText(m.icon)}</span>
            <span className="admin-metric-label">{__iconText(m.label)}</span>
            <strong className="admin-metric-value">{m.value}</strong>
            {m.note && <span className="admin-metric-note">{m.note}</span>}
          </article>
        )}
      </section>

      <section className="admin-panel" aria-label="Quick actions">
        <div className="admin-section-head">
          <div>
            <h2>Jump in</h2>
            <p className="admin-section-sub">The six things editors do most. Each one opens its screen directly.</p>
          </div>
        </div>
        <div className="admin-quick-grid">
          {valueAllowed &&
          <button type="button" className="admin-quick-btn" onClick={() => onNavigate('values')}>
              {__iconText("\uD83D\uDCB0")} <span>Values<small>Trade value, demand, scarcity</small></span>
            </button>
          }
          {wikiAllowed &&
          <button type="button" className="admin-quick-btn" onClick={() => onNavigate('wiki')}>
              {__iconText("\uD83D\uDCD6")} <span>WIKI<small>Stats, descriptions, images</small></span>
            </button>
          }
          {wikiAllowed &&
          <button type="button" className="admin-quick-btn" onClick={() => onNavigate('create')}>
              {__iconText("\u2728")} <span>Add new<small>Unit, map, crate, material</small></span>
            </button>
          }
          <button type="button" className="admin-quick-btn" onClick={() => onNavigate('logs')}>
            {__iconText("\uD83D\uDD52")} <span>Change history<small>Who changed what, and undo</small></span>
          </button>
          {canManage &&
          <button type="button" className="admin-quick-btn" onClick={() => onNavigate('announcements')}>
              {__iconText("\uD83D\uDCE2")} <span>Site banner<small>Message every visitor sees</small></span>
            </button>
          }
          {canManage &&
          <button type="button" className="admin-quick-btn" onClick={() => onNavigate('bot')}>
              {__iconText("\uD83E\uDD16")} <span>Bot dashboard<small>Discord gateway, honeypot, FAQ</small></span>
            </button>
          }
        </div>
      </section>

      <AdminGuide role={role} valueAllowed={valueAllowed} wikiAllowed={wikiAllowed} />
      <CollapsiblePanel
        title="Team & access"
        icon="👥"
        subtitle="Invite, rename, re-role or remove accounts, and edit Shiny O/C ranks"
      >
        <AdminTeamPanel role={role} />
      </CollapsiblePanel>

      <div className="admin-columns">
        {/* System controls */}
        <section className="admin-panel">
          <div className="admin-section-head">
            <div>
              <h2>{__iconText("\uD83D\uDEE0\uFE0F")} Site status</h2>
              <p className="admin-muted admin-section-sub">Whether the site is open, which server version is running, and who can get in.</p>
            </div>
          </div>
          <div className="admin-status-row">
            <div>
              <strong>Maintenance Mode</strong>
              <p className="admin-muted admin-status-copy">
                {maintenance?.on ?
                'ON, visitors see the maintenance page. Team keeps access.' :
                'OFF, the site is open to everyone.'}
              </p>
            </div>
            {canManage ?
            <button
              type="button"
              className={maintenance?.on ? 'filled admin-btn-danger-fill' : 'ghost'}
              onClick={onToggleMaintenance}
              disabled={maintenance?.loading}
            >
                {maintenance?.loading ? '…' : maintenance?.on ? 'Turn OFF' : 'Turn ON'}
              </button> :

            <span className="admin-count-badge">{maintenance?.on ? 'ON' : 'OFF'}</span>
            }
          </div>
          <div className="admin-status-row" data-admin-build-row="">
            <div>
              <strong>{__iconText("\uD83E\uDDF1")} Front-end build (this page)</strong>
              <p className="admin-muted admin-status-copy">
                {__iconText(BUILD_STAMP.label)} · built{' '}
                {formatSiteDate(BUILD_STAMP.builtAt, 'full')} · id <code>{BUILD_STAMP.id}</code>
                <br />
                Nothing here updates the live site: GitHub Pages only changes after the ZIP is
                pushed. After a deploy, open <code>/build.json</code> on the site, if its id
                matches this one, the deploy really landed.
              </p>
            </div>
            <span className="admin-status-pill" data-admin-build-id={BUILD_STAMP.id}>
              {BUILD_STAMP.hash}
            </span>
          </div>
          <div className="admin-status-row" data-admin-quota-row="" data-quota-level={budget.level}>
            <div>
              <strong>{__iconText("\u270D\uFE0F")} Cloudflare write budget (free plan)</strong>
              <p className="admin-muted admin-status-copy">
                ~{formatSiteNumber(budget.used)} / {formatSiteNumber(budget.limit)} KV writes used today
                (estimate from this browser) · resets in {budget.resetIn} (00:00 UTC).
                {queued > 0 ? ` ${queued} edit${queued === 1 ? '' : 's'} queued locally, they publish on the next retry.` : ''}
                {' '}Bulk saves go out as ONE commit, so a 40-row spreadsheet save costs ~4 writes instead of ~160.
                {batchLive === true &&
                <span data-admin-batch-capability="live" className="admin-status-pill good">
                    ✓ Batch commits are live on the deployed worker.
                  </span>
                }
                {batchLive === false &&
                <span data-admin-batch-capability="missing" className="admin-status-pill warn">
                    {__iconText("\u26A0")} The deployed worker predates batch commits (needs 2026-11-03.1), saves fall back to one
                    publish per row, ~4 writes each. Deploy the worker before bulk editing.
                  </span>
                }
              </p>
            </div>
            <span
              className={`admin-status-pill ${budget.level === 'exhausted' ? 'bad' : budget.level === 'warning' ? 'warn' : 'good'}`}
            >
              {__iconText(budget.level === 'exhausted' ? '⚠ Limit reached' : `${formatSiteNumber(budget.remaining)} left`)}
            </span>
          </div>
          <div className="admin-status-row">
            <div>
              <strong>{__iconText("\u2601\uFE0F")} Worker (database server)</strong>
              <p className="admin-muted admin-status-copy">
                {worker.loading ?
                'Checking deploy status…' :
                worker.version === null ?
                'Could not reach the worker, edits stay local until it is back.' :
                worker.version === EXPECTED_WORKER_VERSION ?
                `Up to date (${worker.version}), server-side features live. This only describes the worker, NOT the front-end build below.` :
                `Outdated (${worker.version || 'old'}), deploy pending (${EXPECTED_WORKER_VERSION}). Some features wait on wrangler deploy.`}
              </p>
            </div>
            {__iconText(!worker.loading &&
            <span
              className={`admin-status-pill ${worker.version === EXPECTED_WORKER_VERSION ? 'good' : 'warn'}`}
            >
                {__iconText(worker.loading ? '…' : worker.version === EXPECTED_WORKER_VERSION ? '✓ Current' : '⚠ Deploy due')}
              </span>)
            }
          </div>
          <div className="admin-status-row">
            <div>
              <strong>{__iconText("\uD83D\uDD12")} Test Realm Gate</strong>
              <p className="admin-muted admin-status-copy">
                Active, the Test Realm asks for an admin account before letting anyone in.
              </p>
            </div>
            <span className="admin-status-pill good">ON</span>
          </div>
        </section>

        {/* Recent activity */}
        <section className="admin-panel">
          <div className="admin-section-head">
            <div>
              <h2>{__iconText("\uD83D\uDD52")} Units you edited lately</h2>
              <p className="admin-muted admin-section-sub">Click one to jump back to that editor.</p>
            </div>
          </div>
          {recentEdits && recentEdits.length ?
          <div className="admin-recent-list">
              {recentEdits.slice(0, 8).map((e) =>
            <button
              key={`${e.slug}-${e.kind}`}
              type="button"
              className="admin-recent-item"
              onClick={() => onNavigate(e.kind === 'values' ? 'values' : 'wiki')}
            >
                  <span className="admin-recent-icon">{EDIT_ICONS[e.kind] || '•'}</span>
                  <span className="admin-recent-name">{e.name || e.slug}</span>
                  <span className="admin-recent-kind">{e.kind}</span>
                </button>
            )}
            </div> :

          <p className="admin-muted">
              No recent edits yet.
            </p>
          }
        </section>
      </div>
    </div>);

}
