import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  clearDiscordBotLogs,
  fetchDiscordBotConfig,
  fetchDiscordBotState,
  fetchDiscordBotStats,
  saveDiscordBotConfig,
} from '../../utils/apexClient';
import Dropdown from '../Dropdown';
import './DiscordBotStudio.css';
import { formatSiteDate } from '../../utils/formatNumber';

const SNOWFLAKE_RE = /^\d{17,22}$/;

const DEFAULT_CONFIG = {
  enabled: true,
  guildId: '1530341352905379910',
  loggingChannelId: '1530396596183765103',
  memberCountChannelId: '1530530387095326820',
  modLogChannelId: '',
  honeypot: {
    enabled: false,
    channelId: '',
    mode: 'kick_dm',
    deleteMessages: true,
    purgeSeconds: 3600,
    exemptRoleIds: [],
    dmTitle: 'Security Notice: Automated Honeypot Triggered',
    dmAdvice: [
      'You posted in an automated anti-compromise honeypot channel and were removed from the server to protect members from hijacked-account spam.',
      'If your account was compromised: 1) Change your Discord password immediately. 2) Enable or verify Two-Factor Authentication (2FA). 3) Remove suspicious Authorized Apps and sign out unknown Devices in Discord Settings. 4) Scan your device for malware before rejoining.',
    ].join('\n\n'),
  },
  moderation: {
    enabled: true,
    exemptRoleIds: [],
    exemptChannelIds: [],
    blockScamLinks: true,
    blockDiscordInvites: true,
    blockInternetSlop: true,
    blockedWords: [],
    maxMentions: 5,
    antiSpamEnabled: true,
    spamMaxMessages: 6,
    spamWindowSeconds: 8,
    timeoutMinutes: 10,
    mildTimeoutMinutes: 0,
    severeTimeoutMinutes: 1440,
  },
  autoAnswer: {
    enabled: true,
    allowedChannelIds: [],
    ignoredChannelIds: [],
    cooldownSeconds: 10,
    replyOnQuestionOnly: true,
    allowValueQueries: true,
    allowWikiQueries: true,
    faqRules: [],
  },
  autoReact: {
    enabled: true,
    wflEnabled: true,
    wflEmojis: ['🇼', '🇫', '🇱'],
    rules: [],
  },
  starboard: {
    enabled: true,
    channelId: '1531181687415771288',
    threshold: 5,
  },
  leveling: {
    enabled: true,
    xpMin: 15,
    xpMax: 25,
    xpCooldownSeconds: 60,
    xpMode: 'random',
    curve: 'linear',
    curveMultiplier: 1,
    levelUpEnabled: true,
    levelUpMessage: '🎉 {user.mention} reached **Level {user.level}**! ({user.xp} XP)',
    levelUpChannelId: '',
    allowedChannelIds: [],
    ignoredChannelIds: [],
    ignoredRoleIds: [],
    roleRewards: [],
    stackRoleRewards: false,
    roleBoosters: [],
    channelBoosters: [],
    stackBoosters: false,
    reactionXp: { enabled: false, min: 10, max: 20, cooldownSeconds: 300, targets: 'both' },
    voiceXp: { enabled: false, min: 10, max: 25, intervalSeconds: 60, minParticipants: 2 },
  },
  autoEmbeds: {
    enabled: true,
    refreshSeconds: 60,
    targets: [
      { id: 'embed-1', channelId: '1530347147885674589', messageId: '1530511326005166263', enabled: true },
      { id: 'embed-2', channelId: '1530347093045149917', messageId: '1530515936581517443', enabled: true },
      { id: 'embed-3', channelId: '1530347545547636796', messageId: '1530384554425192569', enabled: true },
      { id: 'embed-4', channelId: '1530351986879238154', messageId: '1530382920433406064', enabled: true },
    ],
  },
};

function mergeConfig(incoming) {
  const src = incoming && typeof incoming === 'object' ? incoming : {};
  return {
    ...DEFAULT_CONFIG,
    ...src,
    guildId: SNOWFLAKE_RE.test(String(src.guildId || '')) ? String(src.guildId) : DEFAULT_CONFIG.guildId,
    honeypot: { ...DEFAULT_CONFIG.honeypot, ...(src.honeypot || {}) },
    moderation: { ...DEFAULT_CONFIG.moderation, ...(src.moderation || {}) },
    autoAnswer: { ...DEFAULT_CONFIG.autoAnswer, ...(src.autoAnswer || {}) },
    autoReact: { ...DEFAULT_CONFIG.autoReact, ...(src.autoReact || {}) },
    starboard: { ...DEFAULT_CONFIG.starboard, ...(src.starboard || {}) },
    leveling: {
      ...DEFAULT_CONFIG.leveling,
      ...(src.leveling || {}),
      reactionXp: { ...DEFAULT_CONFIG.leveling.reactionXp, ...((src.leveling || {}).reactionXp || {}) },
      voiceXp: { ...DEFAULT_CONFIG.leveling.voiceXp, ...((src.leveling || {}).voiceXp || {}) },
    },
    autoEmbeds: {
      ...DEFAULT_CONFIG.autoEmbeds,
      ...(src.autoEmbeds || {}),
      targets: Array.isArray(src.autoEmbeds?.targets) ? src.autoEmbeds.targets : DEFAULT_CONFIG.autoEmbeds.targets,
    },
  };
}

function formatUptime(seconds) {
  const s = Number(seconds) || 0;
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  const d = Math.floor(h / 24);
  return d > 0 ? `${d}d ${h % 24}h` : `${h}h ${m % 60}m`;
}

/* ------------------------------------------------------------------ *
 * BdxIcon — self-contained stroke icon set for the new dashboard UI. *
 * ------------------------------------------------------------------ */
const BDX_ICON_PATHS = {
  grid: (
    <>
      <rect x="3.5" y="3.5" width="7" height="7" rx="1.6" />
      <rect x="13.5" y="3.5" width="7" height="7" rx="1.6" />
      <rect x="3.5" y="13.5" width="7" height="7" rx="1.6" />
      <rect x="13.5" y="13.5" width="7" height="7" rx="1.6" />
    </>
  ),
  flask: (
    <>
      <path d="M9 3h6M10 3v6.5L4.8 17.6A2 2 0 0 0 6.5 20.5h11a2 2 0 0 0 1.7-2.9L14 9.5V3" />
      <path d="M7.5 15.5h9" />
    </>
  ),
  shield: <path d="M12 3l7.5 3v5.2c0 4.6-3 8.2-7.5 10-4.5-1.8-7.5-5.4-7.5-10V6z" />,
  chat: (
    <>
      <path d="M4 5.5h16v10.5H9.5L4 20.5z" />
      <path d="M8 10h8M8 13h5" />
    </>
  ),
  zap: <path d="M13 2 4.5 13.5H11L10 22l8.5-11.5H12L13 2z" />,
  star: <path d="M12 3.5l2.5 5.2 5.5.7-4 3.9 1 5.6-5-2.7-5 2.7 1-5.6-4-3.9 5.5-.7z" />,
  chart: (
    <>
      <path d="M4 20V10M10 20V4M16 20v-7M21 20H3" />
    </>
  ),
  list: (
    <>
      <path d="M8 6h13M8 12h13M8 18h13" />
      <circle cx="4" cy="6" r="1.2" fill="currentColor" stroke="none" />
      <circle cx="4" cy="12" r="1.2" fill="currentColor" stroke="none" />
      <circle cx="4" cy="18" r="1.2" fill="currentColor" stroke="none" />
    </>
  ),
  refresh: (
    <>
      <path d="M20 5v5h-5" />
      <path d="M19.4 10a8 8 0 1 0-.7 6.5" />
    </>
  ),
  gear: (
    <>
      <circle cx="12" cy="12" r="3.2" />
      <path d="M12 3.5v2.2M12 18.3v2.2M3.5 12h2.2M18.3 12h2.2M6 6l1.6 1.6M16.4 16.4 18 18M18 6l-1.6 1.6M7.6 16.4 6 18" />
    </>
  ),
  save: (
    <>
      <path d="M5 3h11l3 3v15H5z" />
      <path d="M8 3v6h7V3M8 14h8v7H8z" />
    </>
  ),
  x: <path d="M6 6l12 12M18 6 6 18" />,
  plus: <path d="M12 5v14M5 12h14" />,
};

function BdxIcon({ name, size = 20 }) {
  const path = BDX_ICON_PATHS[name] || BDX_ICON_PATHS.grid;
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {path}
    </svg>
  );
}

/* --------------------------- UI primitives --------------------------- */

function SectionShell({ icon, title, desc, enabled, onToggle, children }) {
  return (
    <div className="bdx-section">
      <header className="bdx-section-head">
        <span className="bdx-section-icon">
          <BdxIcon name={icon} size={22} />
        </span>
        <div className="bdx-section-title">
          <h3>{title}</h3>
          <p>{desc}</p>
        </div>
        {onToggle && (
          <label className="bdx-switch bdx-switch-lg">
            <input
              type="checkbox"
              checked={enabled}
              onChange={(e) => onToggle(e.target.checked)}
              aria-label={`Enable ${title}`}
            />
            <span className="bdx-switch-track" />
          </label>
        )}
      </header>
      <div className="bdx-section-body">{children}</div>
    </div>
  );
}

function OptionRow({ checked, onChange, label, desc }) {
  return (
    <label className="bdx-option">
      <span className="bdx-option-copy">
        <strong>{label}</strong>
        {desc && <small>{desc}</small>}
      </span>
      <span className="bdx-switch">
        <input type="checkbox" checked={checked} onChange={onChange} aria-label={label} />
        <span className="bdx-switch-track" />
      </span>
    </label>
  );
}

/* --------------------- config row helpers (same logic) --------------------- */

function LevelRewardRows({ rewards = [], roles = [], onChange }) {
  const roleOptions = [{ value: '', label: '— select role —' }, ...roles.map((r) => ({ value: r.id, label: `@${r.name}` }))];
  return (
    <div className="bdx-field">
      <span className="bdx-label">Level-Up Role Rewards</span>
      {rewards.length === 0 && <small className="bdx-hint">No reward roles yet — members only get cosmetic level-ups.</small>}
      {rewards.map((reward, idx) => (
        <div key={idx} className="bdx-inline-row">
          <input
            className="bdx-input bdx-input-level"
            type="number"
            min={1}
            max={10000}
            value={reward.level ?? 1}
            onChange={(e) => {
              const next = [...rewards];
              next[idx] = { ...reward, level: Number(e.target.value) || 1 };
              onChange(next);
            }}
          />
          {roles.length > 0 ? (
            <Dropdown
              ariaLabel="Reward role"
              value={reward.roleId || ''}
              onChange={(v) => {
                const next = [...rewards];
                next[idx] = { ...reward, roleId: v };
                onChange(next);
              }}
              options={roleOptions}
              placeholder="Select role"
            />
          ) : (
            <input
              className="bdx-input"
              type="text"
              value={reward.roleId || ''}
              placeholder="Role ID"
              onChange={(e) => {
                const next = [...rewards];
                next[idx] = { ...reward, roleId: e.target.value.trim() };
                onChange(next);
              }}
            />
          )}
          <button
            type="button"
            className="bdx-icon-btn"
            onClick={() => onChange(rewards.filter((_, i) => i !== idx))}
            aria-label="Remove reward"
          >
            <BdxIcon name="x" size={14} />
          </button>
        </div>
      ))}
      <button
        type="button"
        className="bdx-ghost-btn"
        onClick={() => onChange([...rewards, { level: (rewards.length ? rewards[rewards.length - 1].level : 0) + 5, roleId: '' }])}
      >
        <BdxIcon name="plus" size={14} /> Add level reward
      </button>
    </div>
  );
}

function BoosterRows({ kind, label, items = [], roles = [], channels = [], onChange }) {
  const list = kind === 'role' ? roles : channels;
  const options = [{ value: '', label: '— select —' }, ...list.map((item) => ({ value: item.id, label: kind === 'role' ? `@${item.name}` : `#${item.name}` }))];
  const idKey = kind === 'role' ? 'roleId' : 'channelId';
  return (
    <div className="bdx-field">
      <span className="bdx-label">{label}</span>
      {items.length === 0 && <small className="bdx-hint">No boosters configured — everyone earns base XP.</small>}
      {items.map((item, idx) => (
        <div key={idx} className="bdx-inline-row">
          {list.length > 0 ? (
            <Dropdown
              ariaLabel={label}
              value={item[idKey] || ''}
              onChange={(v) => {
                const next = [...items];
                next[idx] = { ...item, [idKey]: v };
                onChange(next);
              }}
              options={options}
              placeholder="Select"
            />
          ) : (
            <input
              className="bdx-input bdx-inline-grow"
              type="text"
              value={item[idKey] || ''}
              placeholder={kind === 'role' ? 'Role ID' : 'Channel ID'}
              onChange={(e) => {
                const next = [...items];
                next[idx] = { ...item, [idKey]: e.target.value.trim() };
                onChange(next);
              }}
            />
          )}
          <input
            className="bdx-input bdx-input-percent"
            type="number"
            min={1}
            max={1000}
            value={item.percent ?? 10}
            onChange={(e) => {
              const next = [...items];
              next[idx] = { ...item, percent: Number(e.target.value) || 1 };
              onChange(next);
            }}
          />
          <small className="bdx-hint">% XP</small>
          <button
            type="button"
            className="bdx-icon-btn"
            onClick={() => onChange(items.filter((_, i) => i !== idx))}
            aria-label="Remove booster"
          >
            <BdxIcon name="x" size={14} />
          </button>
        </div>
      ))}
      <button
        type="button"
        className="bdx-ghost-btn"
        onClick={() => onChange([...items, kind === 'role' ? { roleId: '', percent: 10 } : { channelId: '', percent: 10 }])}
      >
        <BdxIcon name="plus" size={14} /> Add {kind} booster
      </button>
    </div>
  );
}

function ChannelPicker({ label, value, onChange, channels = [], placeholder = 'Discord Channel ID (17-22 digits)' }) {
  return (
    <div className="bdx-field">
      <label>{label}</label>
      {channels.length > 0 && (
        <Dropdown
          ariaLabel="Synced channel"
          value={channels.some((c) => c.id === value) ? value : ''}
          onChange={(v) => onChange(v)}
          placeholder="Select synced channel or paste ID below"
          searchable
          searchPlaceholder="Search channels…"
          options={[
            { value: '', label: '— none —' },
            ...channels.map((ch) => ({
              value: ch.id,
              label: `#${ch.name}${ch.parentName ? ` (${ch.parentName})` : ''}`,
            })),
          ]}
        />
      )}
      <input
        className="bdx-input"
        type="text"
        value={value || ''}
        onChange={(e) => onChange(e.target.value.trim())}
        placeholder={placeholder}
      />
    </div>
  );
}

function SnowflakeChipsField({ label, ids = [], onChange, items = [], itemPrefix = '', placeholder = 'Paste Discord ID and press Add' }) {
  const [draft, setDraft] = useState('');
  const [picked, setPicked] = useState('');
  const nameMap = useMemo(() => new Map(items.map((item) => [item.id, item.name])), [items]);

  const addId = (raw) => {
    const clean = String(raw || '').trim();
    if (!SNOWFLAKE_RE.test(clean)) return;
    if (!ids.includes(clean)) onChange([...ids, clean]);
    setDraft('');
    setPicked('');
  };

  return (
    <div className="bdx-field">
      <span className="bdx-label">{label}</span>
      <div className="bdx-inline-row bdx-inline-wrap">
        {items.length > 0 && (
          <div className="bdx-inline-grow">
            <Dropdown
              ariaLabel="Add from synced server list"
              value={picked}
              onChange={(val) => {
                setPicked(val);
                if (val) addId(val);
              }}
              placeholder="+ Add from synced server list…"
              searchable
              searchPlaceholder="Search server items…"
              options={[
                { value: '', label: '— none —' },
                ...items.map((it) => ({ value: it.id, label: it.name || it.id })),
              ]}
            />
          </div>
        )}
        <input
          className="bdx-input bdx-inline-grow"
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder={placeholder}
        />
        <button type="button" className="bdx-ghost-btn" onClick={() => addId(draft)} disabled={!SNOWFLAKE_RE.test(draft.trim())}>
          Add ID
        </button>
      </div>
      {ids.length > 0 && (
        <div className="bdx-chips">
          {ids.map((id) => (
            <span key={id} className="bdx-chip">
              {itemPrefix}
              {nameMap.get(id) || id}
              <button type="button" aria-label={`Remove ${id}`} onClick={() => onChange(ids.filter((x) => x !== id))}>
                ×
              </button>
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

/* ------------------------------ charts ------------------------------ */

function Bars({ values, color, height = 130, title, subtitle }) {
  const max = Math.max(...values, 1);
  const n = Math.max(values.length, 1);
  const barW = 100 / n;
  return (
    <div className="bdx-bars">
      <div className="bdx-bars-head">
        <strong>{title}</strong>
        <small>{subtitle}</small>
      </div>
      {values.length === 0 ? (
        <div className="bdx-bars-empty" style={{ height }}>
          No snapshots yet — the bot saves one every 6 hours.
        </div>
      ) : (
        <svg viewBox={`0 0 100 ${height}`} preserveAspectRatio="none" style={{ width: '100%', height, display: 'block' }} role="img" aria-label={title}>
          {values.map((v, i) => {
            const h = Math.max((v / max) * (height - 8), v > 0 ? 2 : 0);
            return <rect key={i} x={i * barW + barW * 0.18} y={height - h} width={barW * 0.64} height={h} fill={color} rx="0.6" opacity="0.9" />;
          })}
        </svg>
      )}
      <div className="bdx-bars-foot">
        <span>{values.length ? '14d ago' : ''}</span>
        <span>{values.length ? `max ${max.toLocaleString()}` : ''}</span>
        <span>{values.length ? 'today' : ''}</span>
      </div>
    </div>
  );
}

function BotChartsPanel() {
  const [snap, setSnap] = useState({ days: [], loading: true, error: '', updatedAt: null });
  const load = useCallback(async () => {
    setSnap((prev) => ({ ...prev, loading: true }));
    const res = await fetchDiscordBotStats();
    setSnap({
      days: Array.isArray(res.days) ? res.days : [],
      loading: false,
      error: res.ok ? '' : res.error || `HTTP ${res.status}`,
      updatedAt: res.updatedAt,
    });
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  const days = snap.days;
  const recent = days.slice(-14);
  const memberSeries = recent.map((d) => Number(d.members) || 0);
  const xpDeltas = days
    .map((d, i) => (i === 0 ? 0 : Math.max(0, (Number(d.totalXp) || 0) - (Number(days[i - 1].totalXp) || 0))))
    .slice(-14);
  const modTotals = recent.map(
    (d) => (Number(d.warns) || 0) + (Number(d.kicks) || 0) + (Number(d.bans) || 0) + (Number(d.timeouts) || 0) + (Number(d.automod) || 0),
  );
  const sum7 = (key) => days.slice(-7).reduce((acc, d) => acc + (Number(d[key]) || 0), 0);
  const currentMembers = memberSeries.length ? memberSeries[memberSeries.length - 1] : 0;
  const xp7 = xpDeltas.slice(-7).reduce((a, b) => a + b, 0);
  const mod7 = sum7('warns') + sum7('kicks') + sum7('bans') + sum7('timeouts') + sum7('automod');

  return (
    <div className="bdx-section">
      <header className="bdx-section-head">
        <span className="bdx-section-icon">
          <BdxIcon name="chart" size={22} />
        </span>
        <div className="bdx-section-title">
          <h3>Dashboard Charts</h3>
          <p>
            Daily snapshots from the gateway — member growth, XP activity, moderation actions
            {snap.updatedAt ? ` · updated ${formatSiteDate(snap.updatedAt)}` : ''}
          </p>
        </div>
        <button type="button" className="bdx-ghost-btn" onClick={load} disabled={snap.loading}>
          <BdxIcon name="refresh" size={14} /> {snap.loading ? 'Loading…' : 'Refresh'}
        </button>
      </header>
      <div className="bdx-section-body">
        {snap.error && <div className="bdx-error">Could not load stats: {snap.error}</div>}
        <div className="bdx-tiles">
          {[
            { label: 'Members now', value: currentMembers.toLocaleString() },
            { label: 'XP gained (7d)', value: xp7.toLocaleString() },
            { label: 'Mod actions (7d)', value: mod7.toLocaleString() },
            { label: 'Snapshot days', value: String(days.length) },
          ].map((tile) => (
            <div key={tile.label} className="bdx-tile">
              <span>{tile.label}</span>
              <strong>{tile.value}</strong>
            </div>
          ))}
        </div>
        <div className="bdx-bars-row">
          <Bars values={memberSeries} color="#38bdf8" title="Member growth" subtitle="Human members at each daily snapshot" />
          <Bars values={xpDeltas} color="#4ade80" title="XP activity" subtitle="XP earned per day (leveling)" />
          <Bars values={modTotals} color="#f59e0b" title="Moderation actions" subtitle="Warns + kicks + bans + timeouts + automod per day" />
        </div>
        {days.length > 0 && (
          <div className="bdx-legend">
            <span>🟡 warns {sum7('warns')}</span>
            <span>👢 kicks {sum7('kicks')}</span>
            <span>🔨 bans {sum7('bans')}</span>
            <span>⏱ timeouts {sum7('timeouts')}</span>
            <span>🛡 automod {sum7('automod')}</span>
            <span className="bdx-legend-dim">(last 7 days)</span>
          </div>
        )}
      </div>
    </div>
  );
}

/* ------------------------------ main ------------------------------ */

export default function DiscordBotStudio({ onStatus }) {
  const [tab, setTab] = useState('overview');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [savedConfig, setSavedConfig] = useState(() => mergeConfig({}));
  const [form, setForm] = useState(() => mergeConfig({}));
  const [botState, setBotState] = useState({ online: false, state: null, logs: [], botSecretConfigured: false });
  const [updatedMeta, setUpdatedMeta] = useState({ updatedAt: null, updatedByName: null });
  const [showSetup, setShowSetup] = useState(false);
  const [wordDraft, setWordDraft] = useState('');
  const [logFilter, setLogFilter] = useState('all');

  const dirty = useMemo(() => JSON.stringify(form) !== JSON.stringify(savedConfig), [form, savedConfig]);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [cfgRes, stateRes] = await Promise.all([fetchDiscordBotConfig(), fetchDiscordBotState()]);
      if (!cfgRes.ok) {
        setError(cfgRes.error || 'Could not load Discord bot configuration from apex-db.');
      } else {
        const merged = mergeConfig(cfgRes.config);
        setSavedConfig(merged);
        setForm(merged);
        setUpdatedMeta({ updatedAt: cfgRes.updatedAt, updatedByName: cfgRes.updatedByName });
      }
      if (stateRes.ok) {
        setBotState({
          online: stateRes.online,
          state: stateRes.state,
          logs: stateRes.logs,
          botSecretConfigured: stateRes.botSecretConfigured,
        });
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const channels = botState.state?.channels || [];
  const roles = botState.state?.roles || [];

  async function handleSave() {
    setSaving(true);
    setError('');
    const res = await saveDiscordBotConfig(form);
    setSaving(false);
    if (!res.ok) {
      setError(res.error || 'Failed to save bot configuration.');
      return;
    }
    const merged = mergeConfig(res.config);
    setSavedConfig(merged);
    setForm(merged);
    setUpdatedMeta((prev) => ({ ...prev, updatedAt: res.updatedAt || new Date().toISOString() }));
    if (onStatus) onStatus('🤖 Saved Discord Bot settings, the 24/7 Gateway bot syncs them within 60 seconds.');
  }

  async function handleClearLogs() {
    const res = await clearDiscordBotLogs();
    if (!res.ok) {
      setError(res.error || 'Failed to clear bot logs.');
      return;
    }
    setBotState((prev) => ({ ...prev, logs: [] }));
    if (onStatus) onStatus('🧹 Cleared stored Discord Bot activity logs.');
  }

  const updateSection = (section, patch) => {
    setForm((prev) => ({ ...prev, [section]: { ...prev[section], ...patch } }));
  };

  const filteredLogs = useMemo(() => {
    if (logFilter === 'all') return botState.logs;
    return botState.logs.filter((row) => row.level === logFilter || row.category === logFilter);
  }, [botState.logs, logFilter]);

  const online = Boolean(botState.online);
  const secretSet = Boolean(botState.botSecretConfigured);
  const st = botState.state || {};

  const navItems = [
    { id: 'overview', icon: 'grid', label: 'Overview' },
    { id: 'honeypot', icon: 'flask', label: 'Honeypot', on: form.honeypot.enabled },
    { id: 'moderation', icon: 'shield', label: 'Automod', on: form.moderation.enabled },
    { id: 'autoAnswer', icon: 'chat', label: 'Auto-Answer & FAQ', on: form.autoAnswer.enabled },
    { id: 'autoReact', icon: 'zap', label: 'Auto-Reactions', on: form.autoReact.enabled },
    {
      id: 'systems',
      icon: 'star',
      label: 'Server Systems',
      on: form.starboard.enabled !== false || form.leveling.enabled !== false,
    },
    { id: 'charts', icon: 'chart', label: 'Charts' },
    { id: 'logs', icon: 'list', label: 'Activity Logs', count: botState.logs.length },
  ];

  return (
    <section className="bdx" aria-label="Discord Bot Dashboard">
      {/* ---------- status bar ---------- */}
      <div className="bdx-statusbar">
        <div className="bdx-status-left">
          <span className={`bdx-live ${online ? 'on' : 'off'}`}>
            <span className="bdx-live-dot" aria-hidden="true" />
            {online ? 'Gateway online' : 'Gateway offline'}
          </span>
          <span className={`bdx-chip ${secretSet ? '' : 'warn'}`}>
            Worker secret {secretSet ? 'set' : 'missing'}
          </span>
          {st.guildName && (
            <span className="bdx-chip">
              🏠 {st.guildName}
              {typeof st.memberCount === 'number' ? ` · ${st.memberCount} members` : ''}
            </span>
          )}
          {st.stats?.dbEntryCount > 0 && <span className="bdx-chip">🗄 {st.stats.dbEntryCount} live db entries</span>}
          {st.uptimeSeconds > 0 && <span className="bdx-chip">⏱ {formatUptime(st.uptimeSeconds)} uptime</span>}
        </div>
        <div className="bdx-status-right">
          <small className="bdx-meta">
            {st.botTag ? `Connected as ${st.botTag} · ` : ''}
            {updatedMeta.updatedAt
              ? `Saved ${formatSiteDate(updatedMeta.updatedAt)}${updatedMeta.updatedByName ? ` by ${updatedMeta.updatedByName}` : ''}`
              : 'Using safe defaults'}
          </small>
          <button type="button" className="bdx-ghost-btn" onClick={() => setShowSetup((v) => !v)}>
            <BdxIcon name="gear" size={14} /> {showSetup ? 'Hide setup' : 'Setup guide'}
          </button>
          <button type="button" className="bdx-ghost-btn" onClick={loadAll} disabled={loading}>
            <BdxIcon name="refresh" size={14} /> {loading ? 'Refreshing…' : 'Refresh'}
          </button>
        </div>
      </div>

      {(showSetup || !secretSet) && (
        <div className="bdx-setup">
          <strong>24/7 Gateway Bot Connection Checklist</strong>
          <ol>
            <li>
              Generate a shared secret and add it to Cloudflare Workers: <code>npx wrangler secret put DISCORD_BOT_SECRET</code>
            </li>
            <li>
              In Discord Developer Portal → Bot, enable <strong>Server Members Intent</strong> and <strong>Message Content Intent</strong>.
            </li>
            <li>
              Host the <code>discord-bot-gateway/</code> folder on Render with <code>DISCORD_TOKEN</code>, <code>DISCORD_CLIENT_ID</code>,{' '}
              <code>APEX_DB_URL</code>, and <code>DISCORD_BOT_SECRET</code>.
            </li>
            <li>Once the bot connects, your Discord channels and roles automatically populate in the dropdowns below.</li>
          </ol>
        </div>
      )}

      {error && (
        <div className="bdx-error" role="alert">
          ⚠️ {error}
        </div>
      )}

      {/* ---------- two-column layout ---------- */}
      <div className="bdx-layout">
        <nav className="bdx-nav" role="tablist" aria-label="Bot dashboard sections">
          {navItems.map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={tab === item.id}
              className={`bdx-nav-item${tab === item.id ? ' active' : ''}`}
              onClick={() => setTab(item.id)}
            >
              <span className="bdx-nav-icon">
                <BdxIcon name={item.icon} size={17} />
              </span>
              <span className="bdx-nav-label">{item.label}</span>
              {typeof item.count === 'number' && <span className="bdx-nav-count">{item.count}</span>}
              {typeof item.on === 'boolean' && <span className={`bdx-nav-dot${item.on ? ' on' : ''}`} aria-hidden="true" />}
            </button>
          ))}
        </nav>

        <div className="bdx-content" role="tabpanel">
          {/* ---------- overview ---------- */}
          {tab === 'overview' && (
            <div className="bdx-section">
              <header className="bdx-section-head">
                <span className="bdx-section-icon">
                  <BdxIcon name="grid" size={22} />
                </span>
                <div className="bdx-section-title">
                  <h3>Overview & Connection</h3>
                  <p>Master switch and core channel wiring for the 24/7 gateway bot.</p>
                </div>
                <label className="bdx-switch bdx-switch-lg">
                  <input
                    type="checkbox"
                    checked={form.enabled}
                    onChange={(e) => setForm((prev) => ({ ...prev, enabled: e.target.checked }))}
                    aria-label="Master Bot Active Switch"
                  />
                  <span className="bdx-switch-track" />
                </label>
              </header>
              <div className="bdx-section-body">
                <div className="bdx-option bdx-option-static">
                  <span className="bdx-option-copy">
                    <strong>Master Bot Active Switch</strong>
                    <small>
                      Turn off to pause all automated chat actions (honeypot, automod, auto-answer, auto-react) without taking the bot offline.
                    </small>
                  </span>
                </div>
                <div className="bdx-grid">
                  <div className="bdx-field">
                    <label>Target Guild (Server) ID</label>
                    <input
                      className="bdx-input"
                      type="text"
                      value={form.guildId}
                      onChange={(e) => setForm((prev) => ({ ...prev, guildId: e.target.value.trim() }))}
                      placeholder={st.guildId || 'Auto-detect primary guild'}
                    />
                  </div>
                  <ChannelPicker
                    label="Bot Logging Channel"
                    value={form.loggingChannelId}
                    onChange={(val) => setForm((prev) => ({ ...prev, loggingChannelId: val }))}
                    channels={channels}
                    placeholder="1530396596183765103"
                  />
                  <ChannelPicker
                    label="Human Member Count Channel"
                    value={form.memberCountChannelId}
                    onChange={(val) => setForm((prev) => ({ ...prev, memberCountChannelId: val }))}
                    channels={channels}
                    placeholder="1530530387095326820"
                  />
                </div>
              </div>
            </div>
          )}

          {/* ---------- honeypot ---------- */}
          {tab === 'honeypot' && (
            <SectionShell
              icon="flask"
              title="Anti-Compromise Honeypot"
              desc="Trap channel enforcement — delete, DM security guidance, then remove compromised accounts."
              enabled={form.honeypot.enabled}
              onToggle={(v) => updateSection('honeypot', { enabled: v })}
            >
              <div className="bdx-note">
                <strong>Built-in safety guarantees:</strong> Bots, webhooks, the Server Owner, Administrators, staff with moderation permissions
                (<code>ManageMessages</code>, <code>ModerateMembers</code>, <code>KickMembers</code>, <code>BanMembers</code>), and any role in{' '}
                <strong>Exempt Roles</strong> are strictly immune — never kicked or deleted by the honeypot.
              </div>
              <div className="bdx-grid">
                <ChannelPicker
                  label="Honeypot Trap Channel"
                  value={form.honeypot.channelId}
                  onChange={(val) => updateSection('honeypot', { channelId: val })}
                  channels={channels}
                  placeholder="Dedicated trap channel ID"
                />
                <div className="bdx-field">
                  <label>Enforcement Mode</label>
                  <Dropdown
                    ariaLabel="Enforcement mode"
                    value={form.honeypot.mode}
                    onChange={(v) => updateSection('honeypot', { mode: v })}
                    options={[
                      { value: 'kick_dm', label: 'Delete + Security DM → Kick account' },
                      { value: 'timeout_dm', label: 'Delete + Security DM → 1-hour timeout' },
                      { value: 'ban_dm', label: 'Delete + Security DM → Soft/hard ban' },
                      { value: 'log_only', label: 'Log only (no kick/ban/timeout)' },
                    ]}
                  />
                </div>
              </div>
              <OptionRow
                label="Delete the triggering message"
                desc="Turn this off during a safe log-only test if you want the test message to remain visible."
                checked={form.honeypot.deleteMessages !== false}
                onChange={(e) => updateSection('honeypot', { deleteMessages: e.target.checked })}
              />
              <SnowflakeChipsField
                label="Exempt Role IDs (never targeted by Honeypot)"
                ids={form.honeypot.exemptRoleIds}
                onChange={(next) => updateSection('honeypot', { exemptRoleIds: next })}
                items={roles}
                itemPrefix="@"
                placeholder="Paste Role ID"
              />
              <div className="bdx-field">
                <label>Security DM Title (sent BEFORE kick)</label>
                <input
                  className="bdx-input"
                  type="text"
                  value={form.honeypot.dmTitle}
                  onChange={(e) => updateSection('honeypot', { dmTitle: e.target.value })}
                />
              </div>
              <div className="bdx-field">
                <label>Security DM Message & Recovery Steps</label>
                <textarea
                  className="bdx-textarea"
                  rows={4}
                  value={form.honeypot.dmAdvice}
                  onChange={(e) => updateSection('honeypot', { dmAdvice: e.target.value })}
                />
              </div>
            </SectionShell>
          )}

          {/* ---------- automod ---------- */}
          {tab === 'moderation' && (
            <SectionShell
              icon="shield"
              title="Automod Guard"
              desc="Scam links, spam floods, mass pings and the built-in multilingual word filter."
              enabled={form.moderation.enabled}
              onToggle={(v) => updateSection('moderation', { enabled: v })}
            >
              <div className="bdx-note">
                <strong>Built-in word filter:</strong> A 20,330-entry multilingual profanity list, then leetspeak, Unicode lookalikes, punctuation,
                repeated letters and spaced-letter bypasses. A separate phrase filter covers current meme spam. Exact-word matching avoids blocking
                ordinary words just because they contain a shorter term.
              </div>
              <div className="bdx-grid">
                <OptionRow
                  label="Block Scam / Phishing Links"
                  desc="Blocks lookalike Discord/Steam/Roblox gift lures."
                  checked={form.moderation.blockScamLinks}
                  onChange={(e) => updateSection('moderation', { blockScamLinks: e.target.checked })}
                />
                <OptionRow
                  label="Block Discord Invites"
                  desc="Deletes unauthorized discord.gg links."
                  checked={form.moderation.blockDiscordInvites}
                  onChange={(e) => updateSection('moderation', { blockDiscordInvites: e.target.checked })}
                />
                <OptionRow
                  label="Block Current Meme Spam Phrases"
                  desc="Filters a short list of current brainrot phrases without blocking common words by themselves."
                  checked={form.moderation.blockInternetSlop !== false}
                  onChange={(e) => updateSection('moderation', { blockInternetSlop: e.target.checked })}
                />
              </div>
              <div className="bdx-grid">
                <div className="bdx-field">
                  <label>Max Mentions per Message</label>
                  <input
                    className="bdx-input"
                    type="number"
                    min={2}
                    max={30}
                    value={form.moderation.maxMentions}
                    onChange={(e) => updateSection('moderation', { maxMentions: Number(e.target.value) || 5 })}
                  />
                </div>
                <div className="bdx-field">
                  <label>Standard Timeout (minutes) — moderate terms</label>
                  <input
                    className="bdx-input"
                    type="number"
                    min={1}
                    max={40320}
                    value={form.moderation.timeoutMinutes}
                    onChange={(e) => updateSection('moderation', { timeoutMinutes: Number(e.target.value) || 10 })}
                  />
                </div>
                <div className="bdx-field">
                  <label>Severe Slur Timeout (minutes)</label>
                  <input
                    className="bdx-input"
                    type="number"
                    min={1}
                    max={40320}
                    value={form.moderation.severeTimeoutMinutes ?? 1440}
                    onChange={(e) => updateSection('moderation', { severeTimeoutMinutes: Number(e.target.value) || 1440 })}
                  />
                </div>
                <div className="bdx-field">
                  <label>Mild Term Timeout (0 = delete only)</label>
                  <input
                    className="bdx-input"
                    type="number"
                    min={0}
                    max={40320}
                    value={form.moderation.mildTimeoutMinutes ?? 0}
                    onChange={(e) => updateSection('moderation', { mildTimeoutMinutes: Math.max(0, Number(e.target.value) || 0) })}
                  />
                </div>
                <div className="bdx-field">
                  <label>Anti-Spam Max Messages</label>
                  <input
                    className="bdx-input"
                    type="number"
                    min={3}
                    max={20}
                    value={form.moderation.spamMaxMessages}
                    onChange={(e) => updateSection('moderation', { spamMaxMessages: Number(e.target.value) || 6 })}
                  />
                </div>
                <div className="bdx-field">
                  <label>Anti-Spam Window (seconds)</label>
                  <input
                    className="bdx-input"
                    type="number"
                    min={3}
                    max={60}
                    value={form.moderation.spamWindowSeconds}
                    onChange={(e) => updateSection('moderation', { spamWindowSeconds: Number(e.target.value) || 8 })}
                  />
                </div>
              </div>
              <div className="bdx-field">
                <span className="bdx-label">Blocked Words / Phrases</span>
                <div className="bdx-inline-row">
                  <input
                    className="bdx-input bdx-inline-grow"
                    type="text"
                    value={wordDraft}
                    onChange={(e) => setWordDraft(e.target.value)}
                    placeholder="Add blocked word or domain…"
                    onKeyDown={(e) => {
                      if (e.key !== 'Enter') return;
                      e.preventDefault();
                      const clean = wordDraft.trim().toLowerCase();
                      if (clean.length < 2) return;
                      if (!form.moderation.blockedWords.includes(clean)) {
                        updateSection('moderation', { blockedWords: [...form.moderation.blockedWords, clean] });
                      }
                      setWordDraft('');
                    }}
                  />
                  <button
                    type="button"
                    className="bdx-ghost-btn"
                    onClick={() => {
                      const clean = wordDraft.trim().toLowerCase();
                      if (clean.length < 2) return;
                      if (!form.moderation.blockedWords.includes(clean)) {
                        updateSection('moderation', { blockedWords: [...form.moderation.blockedWords, clean] });
                      }
                      setWordDraft('');
                    }}
                  >
                    Add
                  </button>
                </div>
                {form.moderation.blockedWords.length > 0 && (
                  <div className="bdx-chips">
                    {form.moderation.blockedWords.map((word) => (
                      <span key={word} className="bdx-chip">
                        {word}
                        <button
                          type="button"
                          onClick={() => updateSection('moderation', { blockedWords: form.moderation.blockedWords.filter((w) => w !== word) })}
                        >
                          ×
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>
              <SnowflakeChipsField
                label="Automod Exempt Roles"
                ids={form.moderation.exemptRoleIds}
                onChange={(next) => updateSection('moderation', { exemptRoleIds: next })}
                items={roles}
                itemPrefix="@"
              />
              <SnowflakeChipsField
                label="Automod Exempt Channels"
                ids={form.moderation.exemptChannelIds}
                onChange={(next) => updateSection('moderation', { exemptChannelIds: next })}
                items={channels}
                itemPrefix="#"
              />
            </SectionShell>
          )}

          {/* ---------- auto-answer ---------- */}
          {tab === 'autoAnswer' && (
            <SectionShell
              icon="chat"
              title="Auto-Answer & FAQ"
              desc="Live deterministic replies — unit lookups, site shortcuts and custom verified FAQ rules."
              enabled={form.autoAnswer.enabled}
              onToggle={(v) => updateSection('autoAnswer', { enabled: v })}
            >
              <div className="bdx-note">
                <strong>Live, deterministic replies:</strong> Unit/item lookups read your <code>apex-db</code> database first; built-in shortcuts link
                every public site page and rarity list, and custom verified FAQ rules are checked afterward. No external AI API is used.
              </div>
              <div className="bdx-grid">
                <OptionRow
                  label="Question Cues Required"
                  desc={'Wait for ?, "worth", "value", "stats", or @mention.'}
                  checked={form.autoAnswer.replyOnQuestionOnly}
                  onChange={(e) => updateSection('autoAnswer', { replyOnQuestionOnly: e.target.checked })}
                />
                <OptionRow
                  label="Live Value Lookups"
                  desc="Answer trade value, gems, coins, demand & trend."
                  checked={form.autoAnswer.allowValueQueries}
                  onChange={(e) => updateSection('autoAnswer', { allowValueQueries: e.target.checked })}
                />
                <OptionRow
                  label="Live WIKI Lookups"
                  desc="Answer unit passives, abilities, upgrades & obtain info."
                  checked={form.autoAnswer.allowWikiQueries}
                  onChange={(e) => updateSection('autoAnswer', { allowWikiQueries: e.target.checked })}
                />
                <div className="bdx-field">
                  <label>Reply Cooldown per User/Channel (seconds)</label>
                  <input
                    className="bdx-input"
                    type="number"
                    min={3}
                    max={300}
                    value={form.autoAnswer.cooldownSeconds}
                    onChange={(e) => updateSection('autoAnswer', { cooldownSeconds: Number(e.target.value) || 10 })}
                  />
                </div>
              </div>
              <SnowflakeChipsField
                label="Allowed Channels (leave empty to allow all non-ignored channels)"
                ids={form.autoAnswer.allowedChannelIds}
                onChange={(next) => updateSection('autoAnswer', { allowedChannelIds: next })}
                items={channels}
                itemPrefix="#"
              />
              <SnowflakeChipsField
                label="Ignored Channels"
                ids={form.autoAnswer.ignoredChannelIds}
                onChange={(next) => updateSection('autoAnswer', { ignoredChannelIds: next })}
                items={channels}
                itemPrefix="#"
              />

              <div className="bdx-group-head">
                <h4>Verified FAQ Rules ({form.autoAnswer.faqRules.length})</h4>
                <button
                  type="button"
                  className="bdx-primary-btn"
                  onClick={() =>
                    updateSection('autoAnswer', {
                      faqRules: [
                        ...form.autoAnswer.faqRules,
                        {
                          id: `faq-${Date.now().toString(36)}`,
                          title: 'New FAQ Answer',
                          triggerKeywords: ['example keyword'],
                          matchMode: 'any',
                          answer: '',
                          linkPath: '',
                          enabled: true,
                        },
                      ],
                    })
                  }
                >
                  <BdxIcon name="plus" size={14} /> Add FAQ Rule
                </button>
              </div>

              {form.autoAnswer.faqRules.map((rule, idx) => (
                <div key={rule.id || idx} className="bdx-rule">
                  <div className="bdx-rule-head">
                    <strong>{rule.title || `FAQ #${idx + 1}`}</strong>
                    <div className="bdx-rule-actions">
                      <label className="bdx-inline-check">
                        <input
                          type="checkbox"
                          checked={rule.enabled !== false}
                          onChange={(e) => {
                            const next = [...form.autoAnswer.faqRules];
                            next[idx] = { ...rule, enabled: e.target.checked };
                            updateSection('autoAnswer', { faqRules: next });
                          }}
                        />
                        Enabled
                      </label>
                      <button
                        type="button"
                        className="bdx-danger-btn"
                        onClick={() => updateSection('autoAnswer', { faqRules: form.autoAnswer.faqRules.filter((_, i) => i !== idx) })}
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                  <div className="bdx-grid">
                    <div className="bdx-field">
                      <label>Rule Title</label>
                      <input
                        className="bdx-input"
                        type="text"
                        value={rule.title}
                        onChange={(e) => {
                          const next = [...form.autoAnswer.faqRules];
                          next[idx] = { ...rule, title: e.target.value };
                          updateSection('autoAnswer', { faqRules: next });
                        }}
                      />
                    </div>
                    <div className="bdx-field">
                      <label>Match Mode</label>
                      <Dropdown
                        ariaLabel="Match mode"
                        value={rule.matchMode || 'any'}
                        onChange={(v) => {
                          const next = [...form.autoAnswer.faqRules];
                          next[idx] = { ...rule, matchMode: v };
                          updateSection('autoAnswer', { faqRules: next });
                        }}
                        options={[
                          { value: 'any', label: 'Match ANY keyword' },
                          { value: 'all', label: 'Match ALL keywords' },
                          { value: 'exact', label: 'Exact message match' },
                        ]}
                      />
                    </div>
                    <div className="bdx-field">
                      <label>Trigger Keywords (comma-separated)</label>
                      <input
                        className="bdx-input"
                        type="text"
                        value={Array.isArray(rule.triggerKeywords) ? rule.triggerKeywords.join(', ') : rule.triggerKeywords}
                        onChange={(e) => {
                          const next = [...form.autoAnswer.faqRules];
                          next[idx] = {
                            ...rule,
                            triggerKeywords: e.target.value
                              .split(',')
                              .map((s) => s.trim())
                              .filter(Boolean),
                          };
                          updateSection('autoAnswer', { faqRules: next });
                        }}
                        placeholder="how to trade, trade calculator"
                      />
                    </div>
                    <div className="bdx-field">
                      <label>Site Page Link (relative path, e.g. /values/calculator)</label>
                      <input
                        className="bdx-input"
                        type="text"
                        value={rule.linkPath || ''}
                        onChange={(e) => {
                          const next = [...form.autoAnswer.faqRules];
                          next[idx] = { ...rule, linkPath: e.target.value.trim() };
                          updateSection('autoAnswer', { faqRules: next });
                        }}
                        placeholder="/values/calculator"
                      />
                    </div>
                  </div>
                  <div className="bdx-field">
                    <label>Verified Answer Text</label>
                    <textarea
                      className="bdx-textarea"
                      rows={2}
                      value={rule.answer}
                      onChange={(e) => {
                        const next = [...form.autoAnswer.faqRules];
                        next[idx] = { ...rule, answer: e.target.value };
                        updateSection('autoAnswer', { faqRules: next });
                      }}
                    />
                  </div>
                </div>
              ))}
            </SectionShell>
          )}

          {/* ---------- auto-reactions ---------- */}
          {tab === 'autoReact' && (
            <SectionShell
              icon="zap"
              title="Auto-Reactions & Threads"
              desc="React in selected channels and create public discussion threads automatically."
              enabled={form.autoReact.enabled}
              onToggle={(v) => updateSection('autoReact', { enabled: v })}
            >
              <OptionRow
                label="Auto React to W/L Messages"
                desc="Detects W/L, W-L, W L, WL and punctuation/spacing variants. Defaults to 🇼, 🇫, 🇱 — replace them with this server's custom emojis."
                checked={form.autoReact.wflEnabled !== false}
                onChange={(e) => updateSection('autoReact', { wflEnabled: e.target.checked })}
              />
              <div className="bdx-field">
                <label>W / F / L Reaction Emojis (comma-separated, in that order)</label>
                <input
                  className="bdx-input"
                  type="text"
                  value={(form.autoReact.wflEmojis || []).join(', ')}
                  onChange={(e) =>
                    updateSection('autoReact', {
                      wflEmojis: e.target.value
                        .split(',')
                        .map((value) => value.trim())
                        .filter(Boolean)
                        .slice(0, 3),
                    })
                  }
                  placeholder="🇼, 🇫, 🇱"
                />
                <small className="bdx-hint">
                  Enter W, F, L in order, comma-separated. Custom server emoji may be entered as <code>{'<:name:emojiId>'}</code> (or{' '}
                  <code>{'<a:name:emojiId>'}</code> for animated emoji).
                </small>
              </div>

              <div className="bdx-group-head">
                <h4>Channel Rules ({form.autoReact.rules.length})</h4>
                <button
                  type="button"
                  className="bdx-primary-btn"
                  onClick={() =>
                    updateSection('autoReact', {
                      rules: [
                        ...form.autoReact.rules,
                        {
                          id: `react-${Date.now().toString(36)}`,
                          channelId: '',
                          emojis: ['👍', '👎'],
                          keywordFilter: '',
                          createThread: false,
                          threadNamePrefix: 'Discussion',
                          enabled: true,
                        },
                      ],
                    })
                  }
                >
                  <BdxIcon name="plus" size={14} /> Add Reaction Rule
                </button>
              </div>

              {form.autoReact.rules.map((rule, idx) => (
                <div key={rule.id || idx} className="bdx-rule">
                  <div className="bdx-rule-head">
                    <strong>Rule #{idx + 1}</strong>
                    <div className="bdx-rule-actions">
                      <label className="bdx-inline-check">
                        <input
                          type="checkbox"
                          checked={rule.enabled !== false}
                          onChange={(e) => {
                            const next = [...form.autoReact.rules];
                            next[idx] = { ...rule, enabled: e.target.checked };
                            updateSection('autoReact', { rules: next });
                          }}
                        />
                        Enabled
                      </label>
                      <button
                        type="button"
                        className="bdx-danger-btn"
                        onClick={() => updateSection('autoReact', { rules: form.autoReact.rules.filter((_, i) => i !== idx) })}
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                  <div className="bdx-grid">
                    <ChannelPicker
                      label="Channel"
                      value={rule.channelId}
                      onChange={(val) => {
                        const next = [...form.autoReact.rules];
                        next[idx] = { ...rule, channelId: val };
                        updateSection('autoReact', { rules: next });
                      }}
                      channels={channels}
                    />
                    <div className="bdx-field">
                      <label>Emojis (comma or space separated, max 8)</label>
                      <input
                        className="bdx-input"
                        type="text"
                        value={Array.isArray(rule.emojis) ? rule.emojis.join(' ') : rule.emojis}
                        onChange={(e) => {
                          const next = [...form.autoReact.rules];
                          next[idx] = {
                            ...rule,
                            emojis: e.target.value
                              .split(/[,\s]+/)
                              .map((s) => s.trim())
                              .filter(Boolean),
                          };
                          updateSection('autoReact', { rules: next });
                        }}
                        placeholder="👍 👎"
                      />
                    </div>
                    <div className="bdx-field">
                      <label>Optional Keyword Filter (empty = react to all messages)</label>
                      <input
                        className="bdx-input"
                        type="text"
                        value={rule.keywordFilter || ''}
                        onChange={(e) => {
                          const next = [...form.autoReact.rules];
                          next[idx] = { ...rule, keywordFilter: e.target.value };
                          updateSection('autoReact', { rules: next });
                        }}
                      />
                    </div>
                    <div className="bdx-field">
                      <label>Auto-Thread Prefix (when thread creation is on)</label>
                      <input
                        className="bdx-input"
                        type="text"
                        value={rule.threadNamePrefix || ''}
                        onChange={(e) => {
                          const next = [...form.autoReact.rules];
                          next[idx] = { ...rule, threadNamePrefix: e.target.value };
                          updateSection('autoReact', { rules: next });
                        }}
                      />
                    </div>
                  </div>
                  <label className="bdx-inline-check">
                    <input
                      type="checkbox"
                      checked={Boolean(rule.createThread)}
                      onChange={(e) => {
                        const next = [...form.autoReact.rules];
                        next[idx] = { ...rule, createThread: e.target.checked };
                        updateSection('autoReact', { rules: next });
                      }}
                    />
                    Automatically create a public discussion thread on each message
                  </label>
                </div>
              ))}
            </SectionShell>
          )}

          {/* ---------- server systems ---------- */}
          {tab === 'systems' && (
            <div className="bdx-section">
              <header className="bdx-section-head">
                <span className="bdx-section-icon">
                  <BdxIcon name="star" size={22} />
                </span>
                <div className="bdx-section-title">
                  <h3>Server Systems</h3>
                  <p>Starboard, XP leveling with role rewards, and auto-updating embeds.</p>
                </div>
              </header>
              <div className="bdx-section-body">
                {/* starboard */}
                <div className="bdx-group">
                  <div className="bdx-group-head">
                    <h4>⭐ Starboard</h4>
                  </div>
                  <OptionRow
                    label="Enable Starboard"
                    desc="Post a message to the starboard after it receives the set number of ⭐ reactions. The post updates as the count changes."
                    checked={form.starboard.enabled !== false}
                    onChange={(e) => updateSection('starboard', { enabled: e.target.checked })}
                  />
                  <div className="bdx-grid">
                    <ChannelPicker
                      label="Starboard Channel"
                      value={form.starboard.channelId}
                      onChange={(val) => updateSection('starboard', { channelId: val })}
                      channels={channels}
                      placeholder="1531181687415771288"
                    />
                    <div className="bdx-field">
                      <label>Stars Needed</label>
                      <input
                        className="bdx-input"
                        type="number"
                        min={2}
                        max={100}
                        value={form.starboard.threshold}
                        onChange={(e) => updateSection('starboard', { threshold: Number(e.target.value) || 5 })}
                      />
                    </div>
                  </div>
                </div>

                {/* leveling */}
                <div className="bdx-group">
                  <div className="bdx-group-head">
                    <h4>⭐ XP Leveling</h4>
                  </div>
                  <OptionRow
                    label="Enable Leveling"
                    desc="Unlimited levels with saved XP, a 60 second anti-spam cooldown, and no daily XP cap."
                    checked={form.leveling.enabled !== false}
                    onChange={(e) => updateSection('leveling', { enabled: e.target.checked })}
                  />
                  <div className="bdx-grid">
                    <div className="bdx-field">
                      <label>XP per Message, Minimum</label>
                      <input
                        className="bdx-input"
                        type="number"
                        min={1}
                        max={1000}
                        value={form.leveling.xpMin}
                        onChange={(e) => updateSection('leveling', { xpMin: Number(e.target.value) || 15 })}
                      />
                    </div>
                    <div className="bdx-field">
                      <label>XP per Message, Maximum</label>
                      <input
                        className="bdx-input"
                        type="number"
                        min={1}
                        max={1000}
                        value={form.leveling.xpMax}
                        onChange={(e) => updateSection('leveling', { xpMax: Number(e.target.value) || 25 })}
                      />
                    </div>
                    <div className="bdx-field">
                      <label>XP Cooldown in Seconds</label>
                      <input
                        className="bdx-input"
                        type="number"
                        min={0}
                        max={3600}
                        value={form.leveling.xpCooldownSeconds}
                        onChange={(e) => updateSection('leveling', { xpCooldownSeconds: Number(e.target.value) || 0 })}
                      />
                    </div>
                    <ChannelPicker
                      label="Level Up Announcement Channel (optional)"
                      value={form.leveling.levelUpChannelId}
                      onChange={(val) => updateSection('leveling', { levelUpChannelId: val })}
                      channels={channels}
                    />
                    <div className="bdx-field">
                      <label>XP Curve (Arcane style)</label>
                      <Dropdown
                        ariaLabel="XP curve"
                        value={form.leveling.curve || 'linear'}
                        onChange={(v) => updateSection('leveling', { curve: v })}
                        options={[
                          { value: 'linear', label: 'Linear — (level × 100) + 75' },
                          { value: 'exponential', label: 'Exponential — 5×level² + 50×level + 75' },
                          { value: 'flat', label: 'Flat — 1,000 per level' },
                        ]}
                      />
                    </div>
                    <div className="bdx-field">
                      <label>Curve Multiplier</label>
                      <input
                        className="bdx-input"
                        type="number"
                        step="0.1"
                        min={0.1}
                        max={1000}
                        value={form.leveling.curveMultiplier ?? 1}
                        onChange={(e) => updateSection('leveling', { curveMultiplier: Number(e.target.value) || 1 })}
                      />
                    </div>
                    <div className="bdx-field">
                      <label>Message XP Mode</label>
                      <Dropdown
                        ariaLabel="Message XP mode"
                        value={form.leveling.xpMode || 'random'}
                        onChange={(v) => updateSection('leveling', { xpMode: v })}
                        options={[
                          { value: 'random', label: 'Random — min…max per message' },
                          { value: 'perWord', label: 'Per word — max XP per word (3+ letters)' },
                        ]}
                      />
                    </div>
                    <div className="bdx-field">
                      <label>Level-Up Announcement Text</label>
                      <input
                        className="bdx-input"
                        type="text"
                        value={form.leveling.levelUpMessage || ''}
                        onChange={(e) => updateSection('leveling', { levelUpMessage: e.target.value })}
                      />
                      <small className="bdx-hint">
                        Tokens: <code>{'{user.mention}'}</code>, <code>{'{user.level}'}</code>, <code>{'{user.xp}'}</code>, <code>{'{user.rank}'}</code>,{' '}
                        <code>{'{server.name}'}</code>
                      </small>
                    </div>
                  </div>
                  <OptionRow
                    label="Send Level-Up Messages"
                    desc="Announce each level-up in the selected channel (or the current channel when empty)."
                    checked={form.leveling.levelUpEnabled !== false}
                    onChange={(e) => updateSection('leveling', { levelUpEnabled: e.target.checked })}
                  />
                  <SnowflakeChipsField
                    label="No-XP Roles (blacklist)"
                    ids={form.leveling.ignoredRoleIds || []}
                    onChange={(next) => updateSection('leveling', { ignoredRoleIds: next })}
                    items={roles}
                    itemPrefix="@"
                    placeholder="Paste Role ID"
                  />
                  <LevelRewardRows
                    rewards={form.leveling.roleRewards || []}
                    roles={roles}
                    onChange={(next) => updateSection('leveling', { roleRewards: next })}
                  />
                  <OptionRow
                    label="Stack Level Rewards"
                    desc="On: keep every earned reward role. Off: only the highest earned reward stays (lower configured rewards are removed)."
                    checked={form.leveling.stackRoleRewards === true}
                    onChange={(e) => updateSection('leveling', { stackRoleRewards: e.target.checked })}
                  />
                  <BoosterRows
                    kind="role"
                    label="Role XP Boosters"
                    items={form.leveling.roleBoosters || []}
                    roles={roles}
                    onChange={(next) => updateSection('leveling', { roleBoosters: next })}
                  />
                  <BoosterRows
                    kind="channel"
                    label="Channel XP Boosters"
                    items={form.leveling.channelBoosters || []}
                    channels={channels}
                    onChange={(next) => updateSection('leveling', { channelBoosters: next })}
                  />
                  <OptionRow
                    label="Stack XP Boosters"
                    desc="On: all matching boosters add up. Off: only the highest single booster applies."
                    checked={form.leveling.stackBoosters === true}
                    onChange={(e) => updateSection('leveling', { stackBoosters: e.target.checked })}
                  />
                  <div className="bdx-grid">
                    <OptionRow
                      label="Reaction XP"
                      desc="Award XP for adding reactions, with its own cooldown."
                      checked={form.leveling.reactionXp?.enabled === true}
                      onChange={(e) =>
                        updateSection('leveling', { reactionXp: { ...(form.leveling.reactionXp || {}), enabled: e.target.checked } })
                      }
                    />
                    <OptionRow
                      label="Voice XP"
                      desc="Reward unmuted, undeafened members in voice channels — no call is ever joined."
                      checked={form.leveling.voiceXp?.enabled === true}
                      onChange={(e) => updateSection('leveling', { voiceXp: { ...(form.leveling.voiceXp || {}), enabled: e.target.checked } })}
                    />
                    <div className="bdx-field">
                      <label>Reaction XP — Min / Max / Cooldown (s)</label>
                      <div className="bdx-inline-row">
                        <input
                          className="bdx-input"
                          type="number"
                          min={1}
                          max={1000}
                          value={form.leveling.reactionXp?.min ?? 10}
                          onChange={(e) => updateSection('leveling', { reactionXp: { ...(form.leveling.reactionXp || {}), min: Number(e.target.value) || 10 } })}
                        />
                        <input
                          className="bdx-input"
                          type="number"
                          min={1}
                          max={1000}
                          value={form.leveling.reactionXp?.max ?? 20}
                          onChange={(e) => updateSection('leveling', { reactionXp: { ...(form.leveling.reactionXp || {}), max: Number(e.target.value) || 20 } })}
                        />
                        <input
                          className="bdx-input"
                          type="number"
                          min={0}
                          max={86400}
                          value={form.leveling.reactionXp?.cooldownSeconds ?? 300}
                          onChange={(e) =>
                            updateSection('leveling', { reactionXp: { ...(form.leveling.reactionXp || {}), cooldownSeconds: Number(e.target.value) || 300 } })
                          }
                        />
                      </div>
                    </div>
                    <div className="bdx-field">
                      <label>Reaction XP Recipients</label>
                      <Dropdown
                        ariaLabel="Reaction XP recipients"
                        value={form.leveling.reactionXp?.targets || 'both'}
                        onChange={(v) => updateSection('leveling', { reactionXp: { ...(form.leveling.reactionXp || {}), targets: v } })}
                        options={[
                          { value: 'both', label: 'Reactor and author' },
                          { value: 'reactor', label: 'Reactor only' },
                          { value: 'author', label: 'Message author only' },
                        ]}
                      />
                    </div>
                    <div className="bdx-field">
                      <label>Voice XP — Min / Max / Interval (s) / Min humans</label>
                      <div className="bdx-inline-row">
                        <input
                          className="bdx-input"
                          type="number"
                          min={1}
                          max={1000}
                          value={form.leveling.voiceXp?.min ?? 10}
                          onChange={(e) => updateSection('leveling', { voiceXp: { ...(form.leveling.voiceXp || {}), min: Number(e.target.value) || 10 } })}
                        />
                        <input
                          className="bdx-input"
                          type="number"
                          min={1}
                          max={1000}
                          value={form.leveling.voiceXp?.max ?? 25}
                          onChange={(e) => updateSection('leveling', { voiceXp: { ...(form.leveling.voiceXp || {}), max: Number(e.target.value) || 25 } })}
                        />
                        <input
                          className="bdx-input"
                          type="number"
                          min={10}
                          max={3600}
                          value={form.leveling.voiceXp?.intervalSeconds ?? 60}
                          onChange={(e) =>
                            updateSection('leveling', { voiceXp: { ...(form.leveling.voiceXp || {}), intervalSeconds: Number(e.target.value) || 60 } })
                          }
                        />
                        <input
                          className="bdx-input"
                          type="number"
                          min={1}
                          max={50}
                          value={form.leveling.voiceXp?.minParticipants ?? 2}
                          onChange={(e) =>
                            updateSection('leveling', { voiceXp: { ...(form.leveling.voiceXp || {}), minParticipants: Number(e.target.value) || 2 } })
                          }
                        />
                      </div>
                    </div>
                  </div>
                </div>

                {/* auto embeds */}
                <div className="bdx-group">
                  <div className="bdx-group-head">
                    <h4>Auto-Updating Embeds</h4>
                  </div>
                  <OptionRow
                    label="Enable Auto Updating Embeds"
                    desc="Refreshes these four messages when supported placeholders are present. The messages must be posted by this bot so Discord allows edits."
                    checked={form.autoEmbeds.enabled !== false}
                    onChange={(e) => updateSection('autoEmbeds', { enabled: e.target.checked })}
                  />
                  <div className="bdx-field">
                    <label>Refresh Interval in Seconds</label>
                    <input
                      className="bdx-input"
                      type="number"
                      min={30}
                      max={3600}
                      value={form.autoEmbeds.refreshSeconds}
                      onChange={(e) => updateSection('autoEmbeds', { refreshSeconds: Number(e.target.value) || 60 })}
                    />
                    <small className="bdx-hint">
                      Placeholders: <code>{'{{humanMembers}}'}</code>, <code>{'{{serverName}}'}</code>, <code>{'{{botStatus}}'}</code>,{' '}
                      <code>{'{{botUptime}}'}</code>, <code>{'{{autoModStatus}}'}</code>, <code>{'{{totalMessages}}'}</code>,{' '}
                      <code>{'{{topLevelMembers}}'}</code>, <code>{'{{starboardChannel}}'}</code>, <code>{'{{updatedAt}}'}</code>.
                    </small>
                  </div>
                  <div className="bdx-note">
                    <strong>Configured message targets:</strong> 4 messages from the supplied Discord links. If any is authored by another user or bot,
                    Discord will not let this bot edit it. Post the embed from this bot and include the placeholders above to make it live.
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ---------- charts ---------- */}
          {tab === 'charts' && <BotChartsPanel />}

          {/* ---------- logs ---------- */}
          {tab === 'logs' && (
            <div className="bdx-section">
              <header className="bdx-section-head">
                <span className="bdx-section-icon">
                  <BdxIcon name="list" size={22} />
                </span>
                <div className="bdx-section-title">
                  <h3>Activity Logs</h3>
                  <p>Everything the gateway bot has recorded — honeypot, automod and auto-answer actions.</p>
                </div>
                <button type="button" className="bdx-danger-btn" onClick={handleClearLogs} disabled={!botState.logs.length}>
                  Clear logs
                </button>
              </header>
              <div className="bdx-section-body">
                <div className="bdx-seg" role="group" aria-label="Log filter">
                  {[
                    { id: 'all', label: 'All' },
                    { id: 'honeypot', label: 'Honeypot' },
                    { id: 'mod', label: 'Automod' },
                    { id: 'answer', label: 'Auto-Answer' },
                  ].map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      className={logFilter === f.id ? 'active' : ''}
                      onClick={() => setLogFilter(f.id)}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>

                {filteredLogs.length === 0 ? (
                  <p className="bdx-empty">No recorded bot activity logs in this view yet.</p>
                ) : (
                  <div className="bdx-logs">
                    {filteredLogs.map((entry, i) => (
                      <div key={entry.id || i} className="bdx-log">
                        <div className="bdx-log-top">
                          <span className={`bdx-log-level lv-${(entry.level || 'info').toLowerCase()}`}>{entry.level?.toUpperCase() || 'INFO'}</span>
                          <strong>{entry.action}</strong>
                          <span className="bdx-log-meta">
                            {entry.userTag && <span>· {entry.userTag}</span>}
                            {entry.channelName && <span>· #{entry.channelName}</span>}
                            {typeof entry.dmSent === 'boolean' && <span>· {entry.dmSent ? 'DM sent' : 'DM closed'}</span>}
                            <span>· {formatSiteDate(entry.at)}</span>
                          </span>
                        </div>
                        {entry.detail && <div className="bdx-log-detail">{entry.detail}</div>}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* ---------- save bar ---------- */}
      {dirty && (
        <div className="bdx-savebar" role="region" aria-label="Unsaved bot changes">
          <span className="bdx-savebar-dot" aria-hidden="true" />
          <span className="bdx-savebar-text">Unsaved Discord bot settings</span>
          <div className="bdx-savebar-actions">
            <button type="button" className="bdx-ghost-btn" onClick={() => setForm(savedConfig)} disabled={saving}>
              Discard
            </button>
            <button type="button" className="bdx-primary-btn" onClick={handleSave} disabled={saving}>
              <BdxIcon name="save" size={14} /> {saving ? 'Saving…' : 'Save Bot Settings'}
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
