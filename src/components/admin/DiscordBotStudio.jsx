import { iconText as __iconText } from "../IconText";import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  clearDiscordBotLogs,
  fetchDiscordBotConfig,
  fetchDiscordBotState,
  fetchDiscordBotStats,
  saveDiscordBotConfig } from
'../../utils/apexClient';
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
    'If your account was compromised: 1) Change your Discord password immediately. 2) Enable or verify Two-Factor Authentication (2FA). 3) Remove suspicious Authorized Apps and sign out unknown Devices in Discord Settings. 4) Scan your device for malware before rejoining.'].
    join('\n\n')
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
    severeTimeoutMinutes: 1440
  },
  autoAnswer: {
    enabled: true,
    allowedChannelIds: [],
    ignoredChannelIds: [],
    cooldownSeconds: 10,
    replyOnQuestionOnly: true,
    allowValueQueries: true,
    allowWikiQueries: true,
    faqRules: []
  },
  autoReact: {
    enabled: true,
    wflEnabled: true,
    wflEmojis: ['🇼', '🇫', '🇱'],
    rules: []
  },
  starboard: {
    enabled: true,
    channelId: '1531181687415771288',
    threshold: 5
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
    levelUpMessage: '\ud83c\udf89 {user.mention} reached **Level {user.level}**! ({user.xp} XP)',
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
    { id: 'embed-4', channelId: '1530351986879238154', messageId: '1530382920433406064', enabled: true }]

  }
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
      targets: Array.isArray(src.autoEmbeds?.targets) ? src.autoEmbeds.targets : DEFAULT_CONFIG.autoEmbeds.targets
    }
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

function LevelRewardRows({ rewards = [], roles = [], onChange }) {
  const roleOptions = [{ value: '', label: '\u2014 select role \u2014' }, ...roles.map((r) => ({ value: r.id, label: `@${r.name}` }))];
  return (
    <div className="bot-field">
      <span>Level-Up Role Rewards</span>
      {rewards.length === 0 && <small>No reward roles yet — members only get cosmetic level-ups.</small>}
      {rewards.map((reward, idx) => (
        <div key={idx} style={{ display: 'flex', gap: 8, marginBottom: 6, alignItems: 'center' }}>
          <input
            type="number"
            min={1}
            max={10000}
            style={{ width: 90 }}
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
          <button type="button" onClick={() => onChange(rewards.filter((_, i) => i !== idx))} aria-label="Remove reward">✕</button>
        </div>
      ))}
      <button type="button" onClick={() => onChange([...rewards, { level: (rewards.length ? rewards[rewards.length - 1].level : 0) + 5, roleId: '' }])}>+ Add level reward</button>
    </div>
  );
}

function BoosterRows({ kind, label, items = [], roles = [], channels = [], onChange }) {
  const list = kind === 'role' ? roles : channels;
  const options = [{ value: '', label: '\u2014 select \u2014' }, ...list.map((item) => ({ value: item.id, label: kind === 'role' ? `@${item.name}` : `#${item.name}` }))];
  const idKey = kind === 'role' ? 'roleId' : 'channelId';
  return (
    <div className="bot-field">
      <span>{label}</span>
      {items.length === 0 && <small>No boosters configured — everyone earns base XP.</small>}
      {items.map((item, idx) => (
        <div key={idx} style={{ display: 'flex', gap: 8, marginBottom: 6, alignItems: 'center' }}>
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
              type="text"
              style={{ flex: 1 }}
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
            type="number"
            min={1}
            max={1000}
            style={{ width: 80 }}
            value={item.percent ?? 10}
            onChange={(e) => {
              const next = [...items];
              next[idx] = { ...item, percent: Number(e.target.value) || 1 };
              onChange(next);
            }}
          />
          <small>% XP</small>
          <button type="button" onClick={() => onChange(items.filter((_, i) => i !== idx))} aria-label="Remove booster">✕</button>
        </div>
      ))}
      <button type="button" onClick={() => onChange([...items, kind === 'role' ? { roleId: '', percent: 10 } : { channelId: '', percent: 10 } ])}>+ Add {kind} booster</button>
    </div>
  );
}

function ChannelPicker({ label, value, onChange, channels = [], placeholder = 'Discord Channel ID (17-22 digits)' }) {
  return (
    <div className="bot-field">
      <label>{__iconText(label)}</label>
      {channels.length > 0 &&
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
          label: `#${ch.name}${ch.parentName ? ` (${ch.parentName})` : ''}`
        }))]
        }
      />
      }
      <input
        type="text"
        value={value || ''}
        onChange={(e) => onChange(e.target.value.trim())}
        placeholder={placeholder}
      />
    </div>);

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
    <div className="bot-field">
      <span>{__iconText(label)}</span>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        {items.length > 0 &&
        <div style={{ flex: '1 1 200px' }}>
            <Dropdown
            ariaLabel="Add from synced server list"
            value={picked}
            onChange={(val) => {setPicked(val);if (val) addId(val);}}
            placeholder="+ Add from synced server list…"
            searchable
            searchPlaceholder="Search server items…"
            options={[
            { value: '', label: '— none —' },
            ...items.map((it) => ({ value: it.id, label: it.name || it.id }))]
            }
          />
          </div>
        }
        <input
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder={placeholder}
          style={{ flex: '1 1 200px' }}
        />
        <button type="button" onClick={() => addId(draft)} disabled={!SNOWFLAKE_RE.test(draft.trim())}>
          Add ID
        </button>
      </div>
      {ids.length > 0 &&
      <div className="bot-chips">
          {ids.map((id) =>
        <span key={id} className="bot-chip">
              {itemPrefix}{nameMap.get(id) || id}
              <button type="button" aria-label={`Remove ${id}`} onClick={() => onChange(ids.filter((x) => x !== id))}>×</button>
            </span>
        )}
        </div>
      }
    </div>);

}

function Bars({ values, color, height = 110, title, subtitle }) {
  const max = Math.max(...values, 1);
  const n = Math.max(values.length, 1);
  const barW = 100 / n;
  return (
    <div style={{ flex: '1 1 260px', minWidth: 240 }}>
      <div style={{ fontWeight: 700, fontSize: 13 }}>{title}</div>
      <div style={{ fontSize: 11, opacity: 0.7, marginBottom: 6 }}>{subtitle}</div>
      {values.length === 0 ? (
        <div style={{ height, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 12, opacity: 0.6, border: '1px dashed rgba(148,163,184,.5)', borderRadius: 8 }}>
          No snapshots yet — the bot saves one every 6 hours.
        </div>
      ) : (
        <svg viewBox={`0 0 100 ${height}`} preserveAspectRatio="none" style={{ width: '100%', height, display: 'block' }} role="img" aria-label={title}>
          {values.map((v, i) => {
            const h = Math.max((v / max) * (height - 8), v > 0 ? 2 : 0);
            return <rect key={i} x={i * barW + barW * 0.18} y={height - h} width={barW * 0.64} height={h} fill={color} rx="0.6" />;
          })}
        </svg>
      )}
      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10, opacity: 0.65, marginTop: 4 }}>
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
      error: res.ok ? '' : (res.error || `HTTP ${res.status}`),
      updatedAt: res.updatedAt,
    });
  }, []);
  useEffect(() => { load(); }, [load]);

  const days = snap.days;
  const recent = days.slice(-14);
  const memberSeries = recent.map((d) => Number(d.members) || 0);
  const xpDeltas = days.map((d, i) => (i === 0 ? 0 : Math.max(0, (Number(d.totalXp) || 0) - (Number(days[i - 1].totalXp) || 0)))).slice(-14);
  const modTotals = recent.map((d) => (Number(d.warns) || 0) + (Number(d.kicks) || 0) + (Number(d.bans) || 0) + (Number(d.timeouts) || 0) + (Number(d.automod) || 0));
  const sum7 = (key) => days.slice(-7).reduce((acc, d) => acc + (Number(d[key]) || 0), 0);
  const currentMembers = memberSeries.length ? memberSeries[memberSeries.length - 1] : 0;
  const xp7 = xpDeltas.slice(-7).reduce((a, b) => a + b, 0);
  const mod7 = sum7('warns') + sum7('kicks') + sum7('bans') + sum7('timeouts') + sum7('automod');

  return (
    <div className="card bot-panel">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 12 }}>
        <div>
          <div style={{ fontWeight: 800 }}>📊 Dashboard Charts</div>
          <div style={{ fontSize: 12, opacity: 0.7 }}>
            Daily snapshots from the gateway (member growth, XP activity, moderation actions)
            {snap.updatedAt ? ` · updated ${formatSiteDate(snap.updatedAt)}` : ''}
          </div>
        </div>
        <button type="button" onClick={load} disabled={snap.loading}>
          {snap.loading ? 'Loading…' : '⟳ Refresh'}
        </button>
      </div>
      {snap.error && <div style={{ color: '#f87171', fontSize: 12, marginBottom: 10 }}>Could not load stats: {snap.error}</div>}
      <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', marginBottom: 16 }}>
        {[
          { label: 'Members now', value: currentMembers.toLocaleString() },
          { label: 'XP gained (7d)', value: xp7.toLocaleString() },
          { label: 'Mod actions (7d)', value: mod7.toLocaleString() },
          { label: 'Snapshot days', value: String(days.length) },
        ].map((tile) => (
          <div key={tile.label} style={{ flex: '1 1 140px', minWidth: 130, background: 'rgba(148,163,184,.12)', border: '1px solid rgba(148,163,184,.25)', borderRadius: 10, padding: '10px 12px' }}>
            <div style={{ fontSize: 11, opacity: 0.75 }}>{tile.label}</div>
            <div style={{ fontSize: 20, fontWeight: 800 }}>{tile.value}</div>
          </div>
        ))}
      </div>
      <div style={{ display: 'flex', gap: 18, flexWrap: 'wrap' }}>
        <Bars values={memberSeries} color="#38bdf8" title="Member growth" subtitle="Human members at each daily snapshot" />
        <Bars values={xpDeltas} color="#4ade80" title="XP activity" subtitle="XP earned per day (leveling)" />
        <Bars values={modTotals} color="#f59e0b" title="Moderation actions" subtitle="Warns + kicks + bans + timeouts + automod per day" />
      </div>
      {days.length > 0 && (
        <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', fontSize: 12, opacity: 0.8, marginTop: 14 }}>
          <span>🟡 warns {sum7('warns')}</span>
          <span>👢 kicks {sum7('kicks')}</span>
          <span>🔨 bans {sum7('bans')}</span>
          <span>⏱ timeouts {sum7('timeouts')}</span>
          <span>🛡 automod {sum7('automod')}</span>
          <span style={{ opacity: 0.6 }}>(last 7 days)</span>
        </div>
      )}
    </div>
  );
}

export default function DiscordBotStudio({ onStatus }) {
  const [tab, setTab] = useState('honeypot');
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
          botSecretConfigured: stateRes.botSecretConfigured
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

  return (
    <section className="bot-studio" aria-label="Discord Bot Dashboard">
      <div className="card bot-status-card">
        <div className="bot-status-left">
          <div className="bot-status-pills">
            <span className={`bot-pill ${botState.online ? 'online' : 'offline'}`}>
              <span className="bot-dot" aria-hidden="true" />
              {botState.online ? 'Gateway Bot Online' : 'Gateway Bot Offline / Waiting'}
            </span>
            <span className={`bot-pill ${botState.botSecretConfigured ? 'online' : 'danger'}`}>
              {botState.botSecretConfigured ? 'Worker Secret Set' : 'Missing DISCORD_BOT_SECRET'}
            </span>
            {botState.state?.guildName &&
            <span className="bot-pill">
                {__iconText("\uD83C\uDFE0")} {botState.state.guildName} · {botState.state.memberCount || 0} members
              </span>
            }
            {botState.state?.stats?.dbEntryCount > 0 &&
            <span className="bot-pill">
                {__iconText("\uD83D\uDDC4\uFE0F")} {botState.state.stats.dbEntryCount} live apex-db entries
              </span>
            }
            {botState.state?.uptimeSeconds > 0 &&
            <span className="bot-pill">{__iconText("\u23F1\uFE0F")} Uptime {formatUptime(botState.state.uptimeSeconds)}</span>
            }
          </div>
          <small className="admin-muted">
            {botState.state?.botTag ? `Connected as ${botState.state.botTag} · ` : ''}
            {updatedMeta.updatedAt ?
            `Last config save: ${formatSiteDate(updatedMeta.updatedAt)}${updatedMeta.updatedByName ? ` by ${updatedMeta.updatedByName}` : ''}` :
            'No saved config override yet, using safe defaults'}
          </small>
        </div>

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button type="button" onClick={() => setShowSetup((v) => !v)}>
            {__iconText(showSetup ? 'Hide Setup Guide' : '⚙️ Setup Guide')}
          </button>
          <button type="button" onClick={loadAll} disabled={loading}>
            {__iconText(loading ? 'Refreshing…' : '🔄 Refresh Status')}
          </button>
        </div>
      </div>

      {(showSetup || !botState.botSecretConfigured) &&
      <div className="card bot-panel">
          <h3>24/7 Gateway Bot Connection Checklist</h3>
          <ol style={{ margin: 0, paddingLeft: 20, display: 'grid', gap: 6, fontSize: '0.88rem', lineHeight: 1.5 }}>
            <li>Generate a shared secret and add it to Cloudflare Workers: <code>npx wrangler secret put DISCORD_BOT_SECRET</code></li>
            <li>In Discord Developer Portal → Bot, enable <strong>Server Members Intent</strong> and <strong>Message Content Intent</strong>.</li>
            <li>Host the <code>discord-bot-gateway/</code> folder on Render, Koyeb, Railway, Fly.io, or a VPS with <code>DISCORD_TOKEN</code>, <code>DISCORD_CLIENT_ID</code>, <code>APEX_DB_URL</code>, and <code>DISCORD_BOT_SECRET</code>.</li>
            <li>Once the bot connects, your Discord channels and roles automatically populate in the dropdowns below.</li>
          </ol>
        </div>
      }

      {error &&
      <div className="admin-message" role="alert">
          {__iconText("\u26A0\uFE0F")} {error}
        </div>
      }

      <div className="card bot-panel">
        <div className="bot-toggle-row">
          <div className="bot-toggle-copy">
            <strong>Master Bot Active Switch</strong>
            <small>Turn off to pause all automated chat actions (honeypot, automod, auto-answer, auto-react) without taking the bot offline.</small>
          </div>
          <input
            type="checkbox"
            checked={form.enabled}
            onChange={(e) => setForm((prev) => ({ ...prev, enabled: e.target.checked }))}
            aria-label="Master Bot Active Switch"
          />
        </div>

        <div className="bot-grid-2">
          <div className="bot-field">
            <label>Target Guild (Server) ID</label>
            <input
              type="text"
              value={form.guildId}
              onChange={(e) => setForm((prev) => ({ ...prev, guildId: e.target.value.trim() }))}
              placeholder={botState.state?.guildId || 'Auto-detect primary guild'}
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

      <div className="bot-subtabs" role="tablist" aria-label="Discord bot feature modules">
        {__iconText([
        { id: 'honeypot', label: '🍯 Honeypot' },
        { id: 'moderation', label: '🛡️ Automod' },
        { id: 'autoAnswer', label: '💬 Auto-Answer & FAQ' },
        { id: 'autoReact', label: '⚡ Auto-Reactions' },
        { id: 'systems', label: '⭐ Server Systems' },
        { id: 'charts', label: '📊 Charts' },
        { id: 'logs', label: `📜 Activity Logs (${botState.logs.length})` }].
        map((item) =>
        <button
          key={item.id}
          type="button"
          role="tab"
          aria-selected={tab === item.id}
          className={`bot-subtab ${tab === item.id ? 'active' : ''}`}
          onClick={() => setTab(item.id)}
        >
            {__iconText(item.label)}
          </button>
        ))}
      </div>

      {tab === 'honeypot' &&
      <div className="card bot-panel">
          <div className="bot-safety-note">
            <strong>Built-In Safety Guarantees:</strong> Bots, webhooks, the Server Owner, Administrators, staff with moderation permissions (<code>ManageMessages</code>, <code>ModerateMembers</code>, <code>KickMembers</code>, <code>BanMembers</code>), and any role listed in <strong>Exempt Roles</strong> are <strong>strictly immune</strong> and will never be kicked or deleted by the honeypot.
          </div>

          <div className="bot-toggle-row">
            <div className="bot-toggle-copy">
              <strong>Enable Automatic Anti-Compromise Honeypot</strong>
              <small>Any non-exempt account posting inside the trap channel has their message deleted, receives a security DM BEFORE removal, and is removed automatically.</small>
            </div>
            <input
            type="checkbox"
            checked={form.honeypot.enabled}
            onChange={(e) => updateSection('honeypot', { enabled: e.target.checked })}
            aria-label="Enable Automatic Honeypot"
          />
          </div>

          <div className="bot-grid-2">
            <ChannelPicker
            label="Honeypot Trap Channel"
            value={form.honeypot.channelId}
            onChange={(val) => updateSection('honeypot', { channelId: val })}
            channels={channels}
            placeholder="Dedicated trap channel ID"
          />
            <div className="bot-field">
              <label>Enforcement Mode</label>
              <Dropdown
              ariaLabel="Enforcement mode"
              value={form.honeypot.mode}
              onChange={(v) => updateSection('honeypot', { mode: v })}
              options={[
              { value: 'kick_dm', label: 'Delete + Security DM → Kick account' },
              { value: 'timeout_dm', label: 'Delete + Security DM → 1-hour timeout' },
              { value: 'ban_dm', label: 'Delete + Security DM → Soft/hard ban' },
              { value: 'log_only', label: 'Log only (no kick/ban/timeout)' }]
              }
            />
            </div>
          </div>

          <label className="bot-toggle-row">
            <span className="bot-toggle-copy">
              <strong>Delete the triggering message</strong>
              <small>Turn this off during a safe log-only test if you want the test message to remain visible.</small>
            </span>
            <input
            type="checkbox"
            checked={form.honeypot.deleteMessages !== false}
            onChange={(e) => updateSection('honeypot', { deleteMessages: e.target.checked })}
            aria-label="Delete the triggering honeypot message"
          />
          </label>

          <SnowflakeChipsField
          label="Exempt Role IDs (never targeted by Honeypot)"
          ids={form.honeypot.exemptRoleIds}
          onChange={(next) => updateSection('honeypot', { exemptRoleIds: next })}
          items={roles}
          itemPrefix="@"
          placeholder="Paste Role ID"
        />

          <div className="bot-field">
            <label>Security DM Title (sent BEFORE kick)</label>
            <input
            type="text"
            value={form.honeypot.dmTitle}
            onChange={(e) => updateSection('honeypot', { dmTitle: e.target.value })}
          />
          </div>

          <div className="bot-field">
            <label>Security DM Message & Recovery Steps</label>
            <textarea
            rows={4}
            value={form.honeypot.dmAdvice}
            onChange={(e) => updateSection('honeypot', { dmAdvice: e.target.value })}
          />
          </div>
        </div>
      }

      {tab === 'moderation' &&
      <div className="card bot-panel">
          <div className="bot-toggle-row">
            <div className="bot-toggle-copy">
              <strong>Enable Automod Guard</strong>
              <small>Protects public channels against scam links, spam floods, mass pings, and a built-in profanity/explicit-content filter (staff and exempt roles/channels are bypassed).</small>
            </div>
            <input
            type="checkbox"
            checked={form.moderation.enabled}
            onChange={(e) => updateSection('moderation', { enabled: e.target.checked })}
            aria-label="Enable Automod Guard"
          />
          </div>

          <div className="bot-safety-note">
            <strong>Built-in word filter:</strong> The bot loads a 20,330-entry multilingual profanity list, then checks leetspeak, Unicode lookalikes, punctuation, repeated letters, and spaced-letter bypasses. A separate phrase filter covers current meme spam. Exact-word matching avoids blocking ordinary words just because they contain a shorter term.
          </div>

          <div className="bot-grid-2">
            <label className="bot-toggle-row">
              <span className="bot-toggle-copy">
                <strong>Block Scam / Phishing Links</strong>
                <small>Blocks lookalike Discord/Steam/Roblox gift lures.</small>
              </span>
              <input
              type="checkbox"
              checked={form.moderation.blockScamLinks}
              onChange={(e) => updateSection('moderation', { blockScamLinks: e.target.checked })}
            />
            </label>
            <label className="bot-toggle-row">
              <span className="bot-toggle-copy">
                <strong>Block Discord Invites</strong>
                <small>Deletes unauthorized <code>discord.gg</code> links.</small>
              </span>
              <input
              type="checkbox"
              checked={form.moderation.blockDiscordInvites}
              onChange={(e) => updateSection('moderation', { blockDiscordInvites: e.target.checked })}
            />
            </label>
            <label className="bot-toggle-row">
              <span className="bot-toggle-copy">
                <strong>Block Current Meme Spam Phrases</strong>
                <small>Filters a short list of current brainrot phrases without blocking common words like “rizz” by themselves.</small>
              </span>
              <input
              type="checkbox"
              checked={form.moderation.blockInternetSlop !== false}
              onChange={(e) => updateSection('moderation', { blockInternetSlop: e.target.checked })}
            />
            </label>
          </div>

          <div className="bot-grid-2">
            <div className="bot-field">
              <label>Max Mentions per Message</label>
              <input
              type="number"
              min={2}
              max={30}
              value={form.moderation.maxMentions}
              onChange={(e) => updateSection('moderation', { maxMentions: Number(e.target.value) || 5 })}
            />
            </div>
            <div className="bot-field">
              <label>Standard Timeout (minutes) — moderate terms</label>
              <input
              type="number"
              min={1}
              max={40320}
              value={form.moderation.timeoutMinutes}
              onChange={(e) => updateSection('moderation', { timeoutMinutes: Number(e.target.value) || 10 })}
            />
            </div>
            <div className="bot-field">
              <label>Severe Slur Timeout (minutes)</label>
              <input
              type="number"
              min={1}
              max={40320}
              value={form.moderation.severeTimeoutMinutes ?? 1440}
              onChange={(e) => updateSection('moderation', { severeTimeoutMinutes: Number(e.target.value) || 1440 })}
            />
            </div>
            <div className="bot-field">
              <label>Mild Term Timeout (0 = delete only)</label>
              <input
              type="number"
              min={0}
              max={40320}
              value={form.moderation.mildTimeoutMinutes ?? 0}
              onChange={(e) => updateSection('moderation', { mildTimeoutMinutes: Math.max(0, Number(e.target.value) || 0) })}
            />
            </div>
            <div className="bot-field">
              <label>Anti-Spam Max Messages</label>
              <input
              type="number"
              min={3}
              max={20}
              value={form.moderation.spamMaxMessages}
              onChange={(e) => updateSection('moderation', { spamMaxMessages: Number(e.target.value) || 6 })}
            />
            </div>
            <div className="bot-field">
              <label>Anti-Spam Window (seconds)</label>
              <input
              type="number"
              min={3}
              max={60}
              value={form.moderation.spamWindowSeconds}
              onChange={(e) => updateSection('moderation', { spamWindowSeconds: Number(e.target.value) || 8 })}
            />
            </div>
          </div>

          <div className="bot-field">
            <span>Blocked Words / Phrases</span>
            <div style={{ display: 'flex', gap: 8 }}>
              <input
              type="text"
              value={wordDraft}
              onChange={(e) => setWordDraft(e.target.value)}
              placeholder="Add blocked word or domain…"
            />
              <button
              type="button"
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
            {form.moderation.blockedWords.length > 0 &&
          <div className="bot-chips">
                {form.moderation.blockedWords.map((word) =>
            <span key={word} className="bot-chip">
                    {word}
                    <button
                type="button"
                onClick={() => updateSection('moderation', { blockedWords: form.moderation.blockedWords.filter((w) => w !== word) })}
              >
                      ×
                    </button>
                  </span>
            )}
              </div>
          }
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
        </div>
      }

      {tab === 'autoAnswer' &&
      <div className="card bot-panel">
          <div className="bot-safety-note">
            <strong>Live, deterministic replies:</strong> Unit/item lookups read your <code>apex-db</code> database first; built-in shortcuts link every public site page and rarity list, and custom verified FAQ rules are checked afterward. No external AI API is used.
          </div>

          <div className="bot-grid-2">
            <label className="bot-toggle-row">
              <span className="bot-toggle-copy">
                <strong>Enable Auto-Answer</strong>
                <small>Reply automatically to matching questions.</small>
              </span>
              <input
              type="checkbox"
              checked={form.autoAnswer.enabled}
              onChange={(e) => updateSection('autoAnswer', { enabled: e.target.checked })}
            />
            </label>
            <label className="bot-toggle-row">
              <span className="bot-toggle-copy">
                <strong>Question Cues Required</strong>
                <small>Wait for <code>?</code>, "worth", "value", "stats", or @mention.</small>
              </span>
              <input
              type="checkbox"
              checked={form.autoAnswer.replyOnQuestionOnly}
              onChange={(e) => updateSection('autoAnswer', { replyOnQuestionOnly: e.target.checked })}
            />
            </label>
            <label className="bot-toggle-row">
              <span className="bot-toggle-copy">
                <strong>Live Value Lookups</strong>
                <small>Answer trade value, gems, coins, demand & trend.</small>
              </span>
              <input
              type="checkbox"
              checked={form.autoAnswer.allowValueQueries}
              onChange={(e) => updateSection('autoAnswer', { allowValueQueries: e.target.checked })}
            />
            </label>
            <label className="bot-toggle-row">
              <span className="bot-toggle-copy">
                <strong>Live WIKI Lookups</strong>
                <small>Answer unit passives, abilities, upgrades & obtain info.</small>
              </span>
              <input
              type="checkbox"
              checked={form.autoAnswer.allowWikiQueries}
              onChange={(e) => updateSection('autoAnswer', { allowWikiQueries: e.target.checked })}
            />
            </label>
          </div>

          <div className="bot-grid-2">
            <div className="bot-field">
              <label>Reply Cooldown per User/Channel (seconds)</label>
              <input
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

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 6 }}>
            <h3>Verified FAQ Rules ({form.autoAnswer.faqRules.length})</h3>
            <button
            type="button"
            className="filled"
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
                enabled: true
              }]

            })
            }
          >
              + Add FAQ Rule
            </button>
          </div>

          {form.autoAnswer.faqRules.map((rule, idx) =>
        <div key={rule.id || idx} className="bot-rule-card">
              <div className="bot-rule-head">
                <strong>{rule.title || `FAQ #${idx + 1}`}</strong>
                <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
                  <label style={{ display: 'flex', gap: 6, alignItems: 'center', fontSize: '0.82rem' }}>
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
                onClick={() =>
                updateSection('autoAnswer', {
                  faqRules: form.autoAnswer.faqRules.filter((_, i) => i !== idx)
                })
                }
              >
                    Delete
                  </button>
                </div>
              </div>

              <div className="bot-grid-2">
                <div className="bot-field">
                  <label>Rule Title</label>
                  <input
                type="text"
                value={rule.title}
                onChange={(e) => {
                  const next = [...form.autoAnswer.faqRules];
                  next[idx] = { ...rule, title: e.target.value };
                  updateSection('autoAnswer', { faqRules: next });
                }}
              />
                </div>
                <div className="bot-field">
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
                { value: 'exact', label: 'Exact message match' }]
                }
              />
                </div>
                <div className="bot-field">
                  <label>Trigger Keywords (comma-separated)</label>
                  <input
                type="text"
                value={Array.isArray(rule.triggerKeywords) ? rule.triggerKeywords.join(', ') : rule.triggerKeywords}
                onChange={(e) => {
                  const next = [...form.autoAnswer.faqRules];
                  next[idx] = {
                    ...rule,
                    triggerKeywords: e.target.value.split(',').map((s) => s.trim()).filter(Boolean)
                  };
                  updateSection('autoAnswer', { faqRules: next });
                }}
                placeholder="how to trade, trade calculator"
              />
                </div>
                <div className="bot-field">
                  <label>Site Page Link (optional relative path only, e.g. /values/calculator)</label>
                  <input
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

              <div className="bot-field">
                <label>Verified Answer Text</label>
                <textarea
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
        )}
        </div>
      }

      {__iconText(tab === 'autoReact' &&
      <div className="card bot-panel">
          <div className="bot-toggle-row">
            <div className="bot-toggle-copy">
              <strong>Enable Channel Auto-Reactions & Auto-Threads</strong>
              <small>Configured rules can react in selected channels and create public discussion threads. W/F/L detection has its own switch below.</small>
            </div>
            <input
            type="checkbox"
            checked={form.autoReact.enabled}
            onChange={(e) => updateSection('autoReact', { enabled: e.target.checked })}
          />
          </div>

          <label className="bot-toggle-row">
            <span className="bot-toggle-copy">
              <strong>Auto React to W/L Messages</strong>
              <small>Detects W/L, W-L, W L, WL, and punctuation/spacing variants. Defaults to 🇼, 🇫, 🇱, and you can replace them with this server’s custom emojis.</small>
            </span>
            <input
            type="checkbox"
            checked={form.autoReact.wflEnabled !== false}
            onChange={(e) => updateSection('autoReact', { wflEnabled: e.target.checked })}
          />
          </label>

          <div className="bot-field">
            <label>W / F / L Reaction Emojis (comma-separated, in that order)</label>
            <input
            type="text"
            value={(form.autoReact.wflEmojis || []).join(', ')}
            onChange={(e) => updateSection('autoReact', {
              wflEmojis: e.target.value.split(',').map((value) => value.trim()).filter(Boolean).slice(0, 3)
            })}
            placeholder="🇼, 🇫, 🇱"
          />
            <small>Enter W, F, L in order, comma-separated. Custom server emoji may be entered as <code>&lt;:name:emojiId&gt;</code> (or <code>&lt;a:name:emojiId&gt;</code> for animated emoji).</small>
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <h3>Channel Rules ({form.autoReact.rules.length})</h3>
            <button
            type="button"
            className="filled"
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
                enabled: true
              }]

            })
            }
          >
              + Add Reaction Rule
            </button>
          </div>

          {form.autoReact.rules.map((rule, idx) =>
        <div key={rule.id || idx} className="bot-rule-card">
              <div className="bot-rule-head">
                <strong>Rule #{idx + 1}</strong>
                <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
                  <label style={{ display: 'flex', gap: 6, alignItems: 'center', fontSize: '0.82rem' }}>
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
                onClick={() =>
                updateSection('autoReact', {
                  rules: form.autoReact.rules.filter((_, i) => i !== idx)
                })
                }
              >
                    Delete
                  </button>
                </div>
              </div>

              <div className="bot-grid-2">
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
                <div className="bot-field">
                  <label>Emojis (comma or space separated, max 8)</label>
                  <input
                type="text"
                value={Array.isArray(rule.emojis) ? rule.emojis.join(' ') : rule.emojis}
                onChange={(e) => {
                  const next = [...form.autoReact.rules];
                  next[idx] = {
                    ...rule,
                    emojis: e.target.value.split(/[,\s]+/).map((s) => s.trim()).filter(Boolean)
                  };
                  updateSection('autoReact', { rules: next });
                }}
                placeholder="👍 👎"
              />
                </div>
                <div className="bot-field">
                  <label>Optional Keyword Filter (leave empty to react to all messages)</label>
                  <input
                type="text"
                value={rule.keywordFilter || ''}
                onChange={(e) => {
                  const next = [...form.autoReact.rules];
                  next[idx] = { ...rule, keywordFilter: e.target.value };
                  updateSection('autoReact', { rules: next });
                }}
              />
                </div>
                <div className="bot-field">
                  <label>Auto-Thread Prefix (when thread creation is on)</label>
                  <input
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

              <label style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: '0.85rem' }}>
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
        )}
        </div>)
      }

      {tab === 'systems' &&
      <div className="card bot-panel">
          <h3>Server Systems</h3>
          <div className="bot-toggle-row">
            <span className="bot-toggle-copy">
              <strong>Starboard</strong>
              <small>Post a message to the starboard after it receives the set number of {__iconText("\u2B50")} reactions. The post updates as the count changes.</small>
            </span>
            <input
            type="checkbox"
            checked={form.starboard.enabled !== false}
            onChange={(e) => updateSection('starboard', { enabled: e.target.checked })}
          />
          </div>
          <div className="bot-grid-2">
            <ChannelPicker
            label="Starboard Channel"
            value={form.starboard.channelId}
            onChange={(val) => updateSection('starboard', { channelId: val })}
            channels={channels}
            placeholder="1531181687415771288"
          />
            <div className="bot-field">
              <label>Stars Needed</label>
              <input
              type="number"
              min={2}
              max={100}
              value={form.starboard.threshold}
              onChange={(e) => updateSection('starboard', { threshold: Number(e.target.value) || 5 })}
            />
            </div>
          </div>

          <div className="bot-toggle-row">
            <span className="bot-toggle-copy">
              <strong>Leveling</strong>
              <small>Unlimited levels with saved XP, a 60 second anti-spam cooldown, and no daily XP cap.</small>
            </span>
            <input
            type="checkbox"
            checked={form.leveling.enabled !== false}
            onChange={(e) => updateSection('leveling', { enabled: e.target.checked })}
          />
          </div>
          <div className="bot-grid-2">
            <div className="bot-field">
              <label>XP per Message, Minimum</label>
              <input
              type="number"
              min={1}
              max={1000}
              value={form.leveling.xpMin}
              onChange={(e) => updateSection('leveling', { xpMin: Number(e.target.value) || 15 })}
            />
            </div>
            <div className="bot-field">
              <label>XP per Message, Maximum</label>
              <input
              type="number"
              min={1}
              max={1000}
              value={form.leveling.xpMax}
              onChange={(e) => updateSection('leveling', { xpMax: Number(e.target.value) || 25 })}
            />
            </div>
            <div className="bot-field">
              <label>XP Cooldown in Seconds</label>
              <input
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
          </div>

          <div className="bot-grid-2">
            <div className="bot-field">
              <label>XP Curve (Arcane style)</label>
              <Dropdown
                ariaLabel="XP curve"
                value={form.leveling.curve || 'linear'}
                onChange={(v) => updateSection('leveling', { curve: v })}
                options={[
                  { value: 'linear', label: 'Linear \u2014 (level \u00d7 100) + 75' },
                  { value: 'exponential', label: 'Exponential \u2014 5\u00d7level\u00b2 + 50\u00d7level + 75' },
                  { value: 'flat', label: 'Flat \u2014 1,000 per level' },
                ]}
              />
            </div>
            <div className="bot-field">
              <label>Curve Multiplier</label>
              <input
                type="number"
                step="0.1"
                min={0.1}
                max={1000}
                value={form.leveling.curveMultiplier ?? 1}
                onChange={(e) => updateSection('leveling', { curveMultiplier: Number(e.target.value) || 1 })}
              />
            </div>
            <div className="bot-field">
              <label>Message XP Mode</label>
              <Dropdown
                ariaLabel="Message XP mode"
                value={form.leveling.xpMode || 'random'}
                onChange={(v) => updateSection('leveling', { xpMode: v })}
                options={[
                  { value: 'random', label: 'Random \u2014 min\u2026max per message' },
                  { value: 'perWord', label: 'Per word \u2014 max XP per word (3+ letters)' },
                ]}
              />
            </div>
            <div className="bot-field">
              <label>Level-Up Announcement Text</label>
              <input
                type="text"
                value={form.leveling.levelUpMessage || ''}
                onChange={(e) => updateSection('leveling', { levelUpMessage: e.target.value })}
              />
              <small>Tokens: <code>{'{user.mention}'}</code>, <code>{'{user.level}'}</code>, <code>{'{user.xp}'}</code>, <code>{'{user.rank}'}</code>, <code>{'{server.name}'}</code></small>
            </div>
          </div>

          <label className="bot-toggle-row">
            <span className="bot-toggle-copy">
              <strong>Send Level-Up Messages</strong>
              <small>Announce each level-up in the selected channel (or the current channel when empty).</small>
            </span>
            <input
              type="checkbox"
              checked={form.leveling.levelUpEnabled !== false}
              onChange={(e) => updateSection('leveling', { levelUpEnabled: e.target.checked })}
            />
          </label>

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
          <label className="bot-toggle-row">
            <span className="bot-toggle-copy">
              <strong>Stack Level Rewards</strong>
              <small>On: keep every earned reward role. Off: only the highest earned reward stays (lower configured rewards are removed).</small>
            </span>
            <input
              type="checkbox"
              checked={form.leveling.stackRoleRewards === true}
              onChange={(e) => updateSection('leveling', { stackRoleRewards: e.target.checked })}
            />
          </label>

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
          <label className="bot-toggle-row">
            <span className="bot-toggle-copy">
              <strong>Stack XP Boosters</strong>
              <small>On: all matching boosters add up. Off: only the highest single booster applies.</small>
            </span>
            <input
              type="checkbox"
              checked={form.leveling.stackBoosters === true}
              onChange={(e) => updateSection('leveling', { stackBoosters: e.target.checked })}
            />
          </label>

          <div className="bot-grid-2">
            <label className="bot-toggle-row">
              <span className="bot-toggle-copy">
                <strong>Reaction XP</strong>
                <small>Award XP for adding reactions, with its own cooldown.</small>
              </span>
              <input
                type="checkbox"
                checked={form.leveling.reactionXp?.enabled === true}
                onChange={(e) => updateSection('leveling', { reactionXp: { ...(form.leveling.reactionXp || {}), enabled: e.target.checked } })}
              />
            </label>
            <label className="bot-toggle-row">
              <span className="bot-toggle-copy">
                <strong>Voice XP</strong>
                <small>Reward unmuted, undeafened members in voice channels — no call is ever joined.</small>
              </span>
              <input
                type="checkbox"
                checked={form.leveling.voiceXp?.enabled === true}
                onChange={(e) => updateSection('leveling', { voiceXp: { ...(form.leveling.voiceXp || {}), enabled: e.target.checked } })}
              />
            </label>
            <div className="bot-field">
              <label>Reaction XP — Min / Max / Cooldown (s)</label>
              <div style={{ display: 'flex', gap: 8 }}>
                <input type="number" min={1} max={1000} value={form.leveling.reactionXp?.min ?? 10} onChange={(e) => updateSection('leveling', { reactionXp: { ...(form.leveling.reactionXp || {}), min: Number(e.target.value) || 10 } })} />
                <input type="number" min={1} max={1000} value={form.leveling.reactionXp?.max ?? 20} onChange={(e) => updateSection('leveling', { reactionXp: { ...(form.leveling.reactionXp || {}), max: Number(e.target.value) || 20 } })} />
                <input type="number" min={0} max={86400} value={form.leveling.reactionXp?.cooldownSeconds ?? 300} onChange={(e) => updateSection('leveling', { reactionXp: { ...(form.leveling.reactionXp || {}), cooldownSeconds: Number(e.target.value) || 300 } })} />
              </div>
            </div>
            <div className="bot-field">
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
            <div className="bot-field">
              <label>Voice XP — Min / Max / Interval (s) / Min humans</label>
              <div style={{ display: 'flex', gap: 8 }}>
                <input type="number" min={1} max={1000} value={form.leveling.voiceXp?.min ?? 10} onChange={(e) => updateSection('leveling', { voiceXp: { ...(form.leveling.voiceXp || {}), min: Number(e.target.value) || 10 } })} />
                <input type="number" min={1} max={1000} value={form.leveling.voiceXp?.max ?? 25} onChange={(e) => updateSection('leveling', { voiceXp: { ...(form.leveling.voiceXp || {}), max: Number(e.target.value) || 25 } })} />
                <input type="number" min={10} max={3600} value={form.leveling.voiceXp?.intervalSeconds ?? 60} onChange={(e) => updateSection('leveling', { voiceXp: { ...(form.leveling.voiceXp || {}), intervalSeconds: Number(e.target.value) || 60 } })} />
                <input type="number" min={1} max={50} value={form.leveling.voiceXp?.minParticipants ?? 2} onChange={(e) => updateSection('leveling', { voiceXp: { ...(form.leveling.voiceXp || {}), minParticipants: Number(e.target.value) || 2 } })} />
              </div>
            </div>
          </div>


          <div className="bot-toggle-row">
            <span className="bot-toggle-copy">
              <strong>Auto Updating Embeds</strong>
              <small>Refreshes these four messages when supported placeholders are present. The messages must be posted by this bot so Discord allows edits.</small>
            </span>
            <input
            type="checkbox"
            checked={form.autoEmbeds.enabled !== false}
            onChange={(e) => updateSection('autoEmbeds', { enabled: e.target.checked })}
          />
          </div>
          <div className="bot-field">
            <label>Refresh Interval in Seconds</label>
            <input
            type="number"
            min={30}
            max={3600}
            value={form.autoEmbeds.refreshSeconds}
            onChange={(e) => updateSection('autoEmbeds', { refreshSeconds: Number(e.target.value) || 60 })}
          />
            <small>Placeholders: <code>{'{{humanMembers}}'}</code>, <code>{'{{serverName}}'}</code>, <code>{'{{botStatus}}'}</code>, <code>{'{{botUptime}}'}</code>, <code>{'{{autoModStatus}}'}</code>, <code>{'{{totalMessages}}'}</code>, <code>{'{{topLevelMembers}}'}</code>, <code>{'{{starboardChannel}}'}</code>, <code>{'{{updatedAt}}'}</code>.</small>
          </div>
          <div className="bot-safety-note">
            <strong>Configured message targets:</strong> 4 messages from the supplied Discord links. If any is authored by another user or bot, Discord will not let this bot edit it. Post the embed from this bot and include the placeholders above to make it live.
          </div>
        </div>
      }

      {tab === 'charts' && <BotChartsPanel />}

      {__iconText(tab === 'logs' &&
      <div className="card bot-panel">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {__iconText([
            { id: 'all', label: 'All' },
            { id: 'honeypot', label: '🍯 Honeypot' },
            { id: 'mod', label: '🛡️ Automod' },
            { id: 'answer', label: '💬 Auto-Answer' }].
            map((f) =>
            <button
              key={f.id}
              type="button"
              className={logFilter === f.id ? 'filled' : ''}
              onClick={() => setLogFilter(f.id)}
            >
                  {__iconText(f.label)}
                </button>
            ))}
            </div>
            <button type="button" onClick={handleClearLogs} disabled={!botState.logs.length}>
              {__iconText("\uD83D\uDDD1\uFE0F")} Clear Logs
            </button>
          </div>

          {filteredLogs.length === 0 ?
        <p className="admin-muted">No recorded bot activity logs in this view yet.</p> :

        <div className="bot-logs-list">
              {filteredLogs.map((entry, i) =>
          <div key={entry.id || i} className="bot-log-item">
                  <div className="bot-log-meta">
                    <strong>{entry.level?.toUpperCase() || 'INFO'}</strong>
                    <span>{entry.action}</span>
                    {entry.userTag && <span>· User: {entry.userTag}</span>}
                    {entry.channelName && <span>· #{entry.channelName}</span>}
                    {typeof entry.dmSent === 'boolean' &&
              <span>· {entry.dmSent ? 'DM sent' : 'DM closed'}</span>
              }
                    <span>· {formatSiteDate(entry.at)}</span>
                  </div>
                  {entry.detail && <div>{entry.detail}</div>}
                </div>
          )}
            </div>
        }
        </div>)
      }

      {__iconText(dirty &&
      <div className="bot-save-bar" role="region" aria-label="Unsaved bot changes">
          <span>● Unsaved Discord bot settings</span>
          <div style={{ display: 'flex', gap: 10 }}>
            <button type="button" onClick={() => setForm(savedConfig)} disabled={saving}>
              Discard
            </button>
            <button type="button" className="filled" onClick={handleSave} disabled={saving}>
              {__iconText(saving ? 'Saving…' : '💾 Save Bot Settings')}
            </button>
          </div>
        </div>)
      }
    </section>);

}
