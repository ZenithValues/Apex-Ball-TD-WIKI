import { useEffect, useMemo, useState } from 'react';
import { fetchActiveAnnouncements, fetchWorkerVersion } from '../../utils/apexClient';
import { EXPECTED_WORKER_VERSION } from '../../config/workerVersion';
import CoolIcon from '../CoolIcon';
import ThemeCutout from '../ThemeCutout';
import KineticText from '../KineticText';
import AdminGuide from './AdminGuide';
import AdminTeamPanel from './AdminTeamPanel';
import CollapsiblePanel from './CollapsiblePanel';
import { BUILD_STAMP } from '../../generated/buildStamp.js';
import { formatSiteDate } from '../../utils/formatNumber';

const EDIT_ICON_NAMES = { values: 'bag', wiki: 'book-open', map: 'map', crate: 'box', material: 'stone', skin: 'palette', system: 'key' };

const SECTION_LABELS = {
  value: 'Values', values: 'Values', wiki: 'WIKI', map: 'Maps', crate: 'Crates',
  material: 'Materials', skin: 'Skins', announcements: 'Announcements',
  maintenance: 'Maintenance', bundle: 'Full publishes', 'test-realm-gate': 'Test Realm gate',
};

/** Last 7 local days, oldest first, with one bucket per day. */
function buildWeek(feed) {
  const days = [];
  const now = new Date();
  for (let i = 6; i >= 0; i -= 1) {
    const date = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
    days.push({
      key: `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`,
      label: date.toLocaleDateString(undefined, { weekday: 'short' }),
      count: 0,
    });
  }
  const index = new Map(days.map((d, i) => [d.key, i]));
  for (const entry of feed) {
    const t = new Date(entry?.at || 0).getTime();
    if (!t) continue;
    const d = new Date(t);
    const i = index.get(`${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`);
    if (i !== undefined) days[i].count += 1;
  }
  return days;
}

/** Change feed grouped by section (the area that changed, not the action). */
function buildSections(feed) {
  const counts = new Map();
  for (const entry of feed) {
    const key = String(entry?.section || 'other');
    counts.set(key, (counts.get(key) || 0) + 1);
  }
  const rows = [...counts.entries()]
    .map(([key, count]) => ({ key, label: SECTION_LABELS[key] || key, count }))
    .sort((a, b) => b.count - a.count);
  const top = rows.slice(0, 5);
  const rest = rows.slice(5);
  if (rest.length) top.push({ key: 'other', label: 'Other', count: rest.reduce((n, r) => n + r.count, 0) });
  return top;
}

export default function AdminDashboard({
  stats, wikiCount, shinyCount, edits24h, role,
  wikiAllowed, valueAllowed, maintenance, onToggleMaintenance,
  testRealmGate, onToggleTestRealmGate,
  serverEdits, feedError,
  recentEdits, onNavigate,
}) {
  const canManage = role === 'owner' || role === 'admin';
  const [announcementCount, setAnnouncementCount] = useState(null);
  const [worker, setWorker] = useState({ version: null, loading: true });

  useEffect(() => {
    let alive = true;
    fetchWorkerVersion()
      .then((v) => { if (alive) setWorker({ version: v, loading: false }); })
      .catch(() => { if (alive) setWorker({ version: null, loading: false }); });
    return () => { alive = false; };
  }, []);

  useEffect(() => {
    let alive = true;
    const load = () =>
      fetchActiveAnnouncements()
        .then((list) => { if (alive) setAnnouncementCount(Array.isArray(list) ? list.length : 0); })
        .catch(() => {});
    load();
    window.addEventListener('apex-announcements-updated', load);
    return () => {
      alive = false;
      window.removeEventListener('apex-announcements-updated', load);
    };
  }, []);

  const week = useMemo(() => buildWeek(serverEdits || []), [serverEdits]);
  const weekMax = Math.max(1, ...week.map((d) => d.count));
  const weekTotal = week.reduce((n, d) => n + d.count, 0);
  const sections = useMemo(() => buildSections(serverEdits || []), [serverEdits]);
  const sectionMax = Math.max(1, ...sections.map((s) => s.count));

  const quickActions = [
    valueAllowed && { view: 'values', icon: 'bag', label: 'Values', sub: 'Trade value, demand, scarcity' },
    wikiAllowed && { view: 'wiki', icon: 'book-open', label: 'WIKI', sub: 'Stats, descriptions, images' },
    wikiAllowed && { view: 'create', icon: 'sparkles', label: 'Add new', sub: 'Unit, map, crate, material' },
    { view: 'logs', icon: 'activity', label: 'Change history', sub: 'Who changed what, and undo' },
    canManage && { view: 'announcements', icon: 'bulb', label: 'Site banner', sub: 'Message every visitor sees' },
    canManage && { view: 'bot', icon: 'bolt', label: 'Bot dashboard', sub: 'Discord gateway, honeypot, FAQ' },
  ].filter(Boolean);

  const cells = [
    { label: 'Edits in 24h', value: edits24h ?? '·', icon: 'activity', lead: true, note: 'Counted from the latest 200 shared changes.' },
    { label: 'Units', value: stats.units, icon: 'ball' },
    { label: 'Value overrides', value: stats.values, icon: 'bag' },
    { label: 'WIKI overrides', value: wikiCount, icon: 'book-open' },
    { label: 'Shiny units', value: shinyCount, icon: 'sparkles' },
    { label: 'Announcements live', value: announcementCount === null ? '·' : `${announcementCount}/5`, icon: 'bulb' },
  ];

  return (
    <div className="admin-dashboard-shell">
      <header className="admin-dash-head">
        <div className="admin-dash-head-copy">
          <KineticText as="h1" text="Mission control" />
          <p className="admin-dash-sub">
            Everything you publish here lands on the Test Realm and the live site within about a minute.
          </p>
          <div className="admin-dash-meta">
            <span className="admin-role-chip">Editor · {role}</span>
          </div>
        </div>
        <ThemeCutout variant="overlord" floating className="admin-dash-cutout" />
      </header>

      {/* The one chart on this screen: real change-feed data, last 7 days. */}
      <section className="admin-act admin-panel card" aria-label="Publishing activity">
        <div className="admin-section-head">
          <div>
            <h2>Publishing activity</h2>
            <p className="admin-muted admin-section-sub">Changes saved across values and WIKI, last 7 days.</p>
          </div>
        </div>

        {feedError ? (
          <p className="ad-state" role="status">Activity feed unreachable. Counts return when the worker responds.</p>
        ) : (
          <>
            <div className={`ad-chart${serverEdits ? '' : ' is-loading'}`}>
              <div className="ad-plot">
                <span className="ad-gridline" style={{ top: '25%' }} aria-hidden="true" />
                <span className="ad-gridline" style={{ top: '50%' }} aria-hidden="true" />
                <span className="ad-gridline" style={{ top: '75%' }} aria-hidden="true" />
                <ol className="ad-bars" aria-label="Changes per day, last 7 days">
                  {week.map((d) => (
                    <li key={d.key} className="ad-bar-col">
                      <span className="ad-bar-val">{serverEdits ? d.count : ''}</span>
                      <span className="ad-bar" style={{ '--ad-bar-h': `${Math.round((d.count / weekMax) * 100)}%` }} />
                    </li>
                  ))}
                </ol>
              </div>
              <div className="ad-days">
                {week.map((d) => <span key={d.key}>{d.label}</span>)}
              </div>
            </div>

            {!serverEdits && <p className="ad-state" role="status">Loading activity…</p>}
            {serverEdits && weekTotal === 0 && (
              <p className="ad-state" role="status">No changes in the last 7 days.</p>
            )}

            {serverEdits && weekTotal > 0 && (
              <div className="ad-sect">
                <h3>Last 200 changes by section</h3>
                <ul className="ad-sect-list">
                  {sections.map((s) => (
                    <li key={s.key} className="ad-sect-row">
                      <span className="ad-sect-label">{s.label}</span>
                      <span className="ad-sect-track">
                        <span className="ad-sect-fill" style={{ '--ad-w': `${Math.round((s.count / sectionMax) * 100)}%` }} />
                      </span>
                      <span className="ad-sect-count">{s.count}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </>
        )}
      </section>

      {/* One card of compact totals; hairline cells instead of a wall of equal cards. */}
      <section className="admin-stat-strip card" aria-label="Site totals">
        {cells.map((c) => (
          <div key={c.label} className={`ad-cell${c.lead ? ' is-lead' : ''}`}>
            <span className="ad-cell-label"><CoolIcon name={c.icon} size={14} />{c.label}</span>
            <strong className="ad-cell-value">{c.value}</strong>
            {c.note && <span className="ad-cell-note">{c.note}</span>}
          </div>
        ))}
      </section>

      <section className="admin-panel" aria-label="Quick actions">
        <div className="admin-section-head">
          <div>
            <h2>Jump in</h2>
            <p className="admin-muted admin-section-sub">The six things editors do most. Each one opens its screen directly.</p>
          </div>
        </div>
        <div className="admin-quick-grid">
          {quickActions.map((a) => (
            <button key={a.view} type="button" className="admin-quick-btn" onClick={() => onNavigate(a.view)}>
              <CoolIcon name={a.icon} size={16} />
              <span>{a.label}<small>{a.sub}</small></span>
            </button>
          ))}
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

      <div className="admin-dashboard-columns">
        {/* System controls */}
        <section className="admin-panel admin-panel-card card">
          <div className="admin-section-head">
            <div>
              <h2>Site status</h2>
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
              <strong>Front-end build (this page)</strong>
              <p className="admin-muted admin-status-copy">
                {BUILD_STAMP.label} · built{' '}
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
          <div className="admin-status-row">
            <div>
              <strong>Worker (database server)</strong>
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
            {!worker.loading &&
            <span
              className={`admin-status-pill ${worker.version === EXPECTED_WORKER_VERSION ? 'good' : 'warn'}`}
            >
                {worker.version === EXPECTED_WORKER_VERSION ? '✓ Current' : '⚠ Deploy due'}
              </span>}
          </div>
          <div className="admin-status-row">
            <div>
              <strong>Test Realm Gate</strong>
              <p className="admin-muted admin-status-copy">
                {testRealmGate?.on ?
                'ON, the Test Realm asks for an admin account before letting anyone in.' :
                'OFF, the Test Realm is open to everyone.'}
              </p>
            </div>
            {canManage ?
            <button
              type="button"
              className={testRealmGate?.on ? 'ghost' : 'filled'}
              onClick={onToggleTestRealmGate}
              disabled={testRealmGate?.loading}
            >
                {testRealmGate?.loading ? '…' : testRealmGate?.on ? 'Turn OFF' : 'Turn ON'}
              </button> :

            <span className={`admin-status-pill ${testRealmGate?.on ? 'good' : 'warn'}`}>
                {testRealmGate?.on ? 'ON' : 'OFF'}
              </span>
            }
          </div>
        </section>

        {/* Recent activity */}
        <section className="admin-panel admin-panel-card card">
          <div className="admin-section-head">
            <div>
              <h2>Units you edited lately</h2>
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
                  <span className="admin-recent-icon"><CoolIcon name={EDIT_ICON_NAMES[e.kind] || 'activity'} size={14} /></span>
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
    </div>
  );

}
