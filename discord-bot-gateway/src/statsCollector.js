// Daily stats snapshots for the Bot Dashboard charts: member growth, XP
// totals, and moderation action counts. Counter values are deltas since the
// previous snapshot; snapshots persist to the worker KV bucket `stats`
// (last 90 days) so charts survive restarts and deploys.
import { getRemoteState, putRemoteState } from './remoteState.js';

const SNAPSHOT_INTERVAL_MS = 6 * 60 * 60 * 1000;
const MAX_DAYS = 90;
const COUNTER_KEYS = ['warns', 'kicks', 'bans', 'timeouts', 'automod'];

let counters = Object.fromEntries(COUNTER_KEYS.map((key) => [key, 0]));
let timer = null;
let runtime = null;

export function recordStat(key, amount = 1) {
  if (key in counters) counters[key] += Math.max(0, Number(amount) || 0);
}

export function resetStatsForTests() {
  counters = Object.fromEntries(COUNTER_KEYS.map((key) => [key, 0]));
  if (timer) clearTimeout(timer);
  timer = null;
  runtime = null;
}

function todayStamp() {
  return new Date().toISOString().slice(0, 10);
}

export async function snapshotNow() {
  if (!runtime) return null;
  const { stateStore, memberCounter, leveling, guildId, logger } = runtime;
  try {
    const stats = (await stateStore.get('stats')) && typeof (await stateStore.get('stats')) === 'object'
      ? await stateStore.get('stats')
      : { days: [] };
    if (!Array.isArray(stats.days)) stats.days = [];
    const today = todayStamp();
    let day = stats.days.find((entry) => entry.d === today);
    if (!day) {
      day = { d: today, members: 0, totalXp: 0, ...Object.fromEntries(COUNTER_KEYS.map((key) => [key, 0])) };
      stats.days.push(day);
    }
    const memberCount = memberCounter?.getCount?.(guildId);
    if (Number.isFinite(memberCount)) day.members = memberCount;
    const xpSummary = leveling?.summarizeXp?.(guildId);
    if (xpSummary && Number.isFinite(xpSummary.totalXp)) {
      day.totalXp = xpSummary.totalXp;
      day.xpMembers = xpSummary.members;
    }
    for (const key of COUNTER_KEYS) {
      day[key] = (Number(day[key]) || 0) + counters[key];
      counters[key] = 0;
    }
    stats.days = stats.days.slice(-MAX_DAYS);
    stats.updatedAt = new Date().toISOString();
    await stateStore.put('stats', stats);
    return stats;
  } catch (error) {
    logger?.warn?.(`[APEX Bot] Stats snapshot failed: ${error.message}`);
    return null;
  }
}

export function startStatsCollector({ stateStore = { get: getRemoteState, put: putRemoteState }, memberCounter = null, leveling = null, guildId = '', logger = console } = {}) {
  runtime = { stateStore, memberCounter, leveling, guildId: String(guildId || ''), logger };
  snapshotNow();
  if (timer) clearInterval(timer);
  timer = setInterval(() => { snapshotNow(); }, SNAPSHOT_INTERVAL_MS);
  timer.unref?.();
  return runtime;
}

export function stopStatsCollector() {
  if (timer) clearInterval(timer);
  timer = null;
  runtime = null;
}
