import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAdminStatus } from '../hooks/useAdminStatus';
import { fetchDiscordBotState } from '../utils/apexClient';
import DiscordBotStudio from '../components/admin/DiscordBotStudio';
import './BotDashboardPage.css';

/* Self-contained stroke icons (24x24) — works in both repos without
   depending on CoolIcon/IconText registries. */
const ICON_PATHS = {
  bolt: <path d="M13 2 4.5 13.5H11L10 22l8.5-11.5H12L13 2z" />,
  users: (
    <>
      <circle cx="9" cy="8" r="3.5" />
      <path d="M3.5 20v-1.5A3.5 3.5 0 0 1 7 15h4a3.5 3.5 0 0 1 3.5 3.5V20" />
      <path d="M16 5.2a3.5 3.5 0 0 1 0 6.6M17.5 15.2a3.5 3.5 0 0 1 3 3.3V20" />
    </>
  ),
  activity: <path d="M3 12h4l3-8 4 16 3-8h4" />,
  save: (
    <>
      <path d="M5 3h11l3 3v15H5z" />
      <path d="M8 3v6h7V3M8 14h8v7H8z" />
    </>
  ),
  bulb: (
    <>
      <path d="M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z" />
      <path d="M9.5 18.5h5M10.5 21h3" />
    </>
  ),
  key: (
    <>
      <circle cx="8" cy="8.5" r="4.5" />
      <path d="M11.5 11.5 21 21M16.5 16.5l2-2M19 19l1.5-1.5" />
    </>
  ),
  sparkles: (
    <>
      <path d="M11 3l1.7 4.3L17 9l-4.3 1.7L11 15l-1.7-4.3L5 9l4.3-1.7z" />
      <path d="M18.5 14.5l.9 2.1 2.1.9-2.1.9-.9 2.1-.9-2.1-2.1-.9 2.1-.9z" />
    </>
  ),
};

function BotIcon({ name, size = 20 }) {
  const path = ICON_PATHS[name] || ICON_PATHS.bolt;
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {path}
    </svg>
  );
}

function formatUptime(totalSeconds) {
  const seconds = Math.max(0, Number(totalSeconds) || 0);
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor((seconds % 86400) / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  if (days > 0) return `${days}d ${hours}h`;
  if (hours > 0) return `${hours}h ${minutes}m`;
  return `${minutes}m`;
}

function KpiCard({ icon, label, value, hint, tone = '' }) {
  return (
    <article className={`botdash-kpi ${tone ? `botdash-kpi-${tone}` : ''}`}>
      <span className="botdash-kpi-icon">
        <BotIcon name={icon} size={20} />
      </span>
      <div className="botdash-kpi-body">
        <span className="botdash-kpi-label">{label}</span>
        <strong className="botdash-kpi-value">{value}</strong>
        <span className="botdash-kpi-hint">{hint}</span>
      </div>
    </article>
  );
}

/**
 * Full-page Bot Dashboard — its own top-bar tab (/bot).
 * Hero + live KPI cards on top, then the full DiscordBotStudio control center.
 */
export default function BotDashboardPage() {
  const { isAdmin, loading } = useAdminStatus();
  const [snap, setSnap] = useState({
    loading: true,
    online: false,
    state: null,
    logs: [],
    botSecretConfigured: false,
  });

  useEffect(() => {
    if (!isAdmin) return undefined;
    let alive = true;
    const load = () => {
      fetchDiscordBotState()
        .then((result) => {
          if (alive) setSnap({ loading: false, ...result });
        })
        .catch(() => {
          if (alive) setSnap((prev) => ({ ...prev, loading: false }));
        });
    };
    load();
    const timer = setInterval(load, 30000);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, [isAdmin]);

  if (loading) {
    return (
      <div className="botdash botdash-centered" aria-busy="true">
        <span className="botdash-spinner" aria-hidden="true" />
        <p className="botdash-muted">Checking admin access…</p>
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div className="botdash botdash-centered">
        <div className="botdash-gate">
          <span className="botdash-gate-icon">
            <BotIcon name="key" size={28} />
          </span>
          <h1>Bot Dashboard is admin-only</h1>
          <p>
            This page controls the live Discord gateway bot — automod, honeypot, FAQ,
            server systems and activity logs. Sign in with an admin account to open it.
          </p>
          <Link to="/admin" className="botdash-gate-btn">
            Go to Admin Dashboard →
          </Link>
        </div>
      </div>
    );
  }

  const state = snap.state || {};
  const online = Boolean(snap.online);
  const secretSet = Boolean(snap.botSecretConfigured);

  return (
    <div className="botdash">
      <header className="botdash-hero">
        <div className="botdash-hero-main">
          <span className="botdash-avatar" aria-hidden="true">🤖</span>
          <div className="botdash-title-block">
            <span className="botdash-kicker">Discord Operations</span>
            <h1>Bot Dashboard</h1>
            <p className="botdash-sub">
              Apex Assistant — gateway, automod, server systems &amp; activity logs
            </p>
          </div>
        </div>
        <div className="botdash-hero-pills" aria-live="polite">
          <span className={`botdash-live ${online ? 'on' : 'off'}`}>
            <span className="botdash-live-dot" aria-hidden="true" />
            {online ? 'Gateway Online' : 'Gateway Offline'}
          </span>
          {state.guildName && (
            <span className="botdash-chip">
              <BotIcon name="users" size={14} />
              {state.guildName}
              {typeof state.memberCount === 'number' ? ` · ${state.memberCount} members` : ''}
            </span>
          )}
          {state.botTag && <span className="botdash-chip">{state.botTag}</span>}
          {state.uptimeSeconds > 0 && (
            <span className="botdash-chip">⏱ {formatUptime(state.uptimeSeconds)} uptime</span>
          )}
        </div>
      </header>

      <section className="botdash-kpis" aria-label="Live bot status">
        <KpiCard
          icon="bolt"
          label="Gateway"
          value={snap.loading ? '…' : online ? 'Online' : 'Offline'}
          hint={online ? 'Connected to Discord' : 'Waiting for connection'}
          tone={online ? 'good' : 'bad'}
        />
        <KpiCard
          icon="users"
          label="Members"
          value={typeof state.memberCount === 'number' ? state.memberCount : '—'}
          hint={state.guildName || 'Primary guild'}
        />
        <KpiCard
          icon="activity"
          label="Uptime"
          value={state.uptimeSeconds > 0 ? formatUptime(state.uptimeSeconds) : '—'}
          hint="Since last restart"
        />
        <KpiCard
          icon="save"
          label="DB Entries"
          value={state.stats?.dbEntryCount > 0 ? state.stats.dbEntryCount : '—'}
          hint="Live apex-db records"
        />
        <KpiCard
          icon="bulb"
          label="Log Events"
          value={snap.logs.length}
          hint="Stored gateway activity lines"
        />
        <KpiCard
          icon="key"
          label="Worker Secret"
          value={snap.loading ? '…' : secretSet ? 'Set' : 'Missing'}
          hint="DISCORD_BOT_SECRET"
          tone={secretSet ? 'good' : 'bad'}
        />
      </section>

      <div className="botdash-section-head">
        <div>
          <h2>Control Center</h2>
          <p>Honeypot · Automod · Auto-Answer &amp; FAQ · Auto-Reactions · Server Systems · Charts · Logs</p>
        </div>
        <span className="botdash-section-badge">
          <BotIcon name="sparkles" size={14} />
          Live config
        </span>
      </div>

      <div className="botdash-studio">
        <DiscordBotStudio />
      </div>
    </div>
  );
}
