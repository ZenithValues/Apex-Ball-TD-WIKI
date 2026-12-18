// Temporary bans: entries live in the worker KV bucket `pendingBans` so an
// auto-unban still fires after gateway restarts/deploys. Timers are chunked
// below the Node setTimeout ceiling (~24.8 days) for long durations.
import { getRemoteState, putRemoteState } from './remoteState.js';

const MAX_CHUNK_MS = 20 * 24 * 60 * 60 * 1000;
const activeTimers = new Set();

function isSameBan(a, b) {
  return a && b && a.guildId === b.guildId && a.userId === b.userId && a.until === b.until;
}

export async function loadPendingBans() {
  const value = await getRemoteState('pendingBans');
  return Array.isArray(value) ? value : [];
}

export async function persistPendingBans(list) {
  return putRemoteState('pendingBans', Array.isArray(list) ? list : []);
}

async function removeBanEntry(entry) {
  const current = await loadPendingBans();
  await persistPendingBans(current.filter((ban) => !isSameBan(ban, entry)));
}

export function scheduleBanTimer(entry, { client, logger = console, onDone } = {}) {
  if (!entry?.until || !entry?.userId || !entry?.guildId) return null;
  const remaining = Math.max(0, Number(entry.until) - Date.now());
  const wait = Math.min(remaining, MAX_CHUNK_MS);
  const timer = setTimeout(async () => {
    activeTimers.delete(timer);
    if (Date.now() < Number(entry.until)) {
      scheduleBanTimer(entry, { client, logger, onDone });
      return;
    }
    try {
      const guild = await client?.guilds?.fetch?.(entry.guildId);
      if (guild?.members?.unban) {
        await guild.members.unban(entry.userId, entry.reason || 'Temporary ban expired').catch(() => {});
        logger.info?.(`[APEX Bot] Auto-unbanned ${entry.userId} in ${entry.guildId} (temporary ban expired).`);
      }
    } catch (error) {
      logger.warn?.(`[APEX Bot] Auto-unban failed for ${entry.userId}: ${error.message}`);
    }
    try {
      if (typeof onDone === 'function') await onDone(entry);
      else await removeBanEntry(entry);
    } catch (error) {
      logger.warn?.(`[APEX Bot] Could not clear pending ban for ${entry.userId}: ${error.message}`);
    }
  }, wait);
  timer.unref?.();
  activeTimers.add(timer);
  return timer;
}

export async function restorePendingBans({ client, logger = console } = {}) {
  const list = await loadPendingBans();
  for (const entry of list) scheduleBanTimer(entry, { client, logger });
  if (list.length) logger.info?.(`[APEX Bot] Restored ${list.length} pending temporary ban(s).`);
  return list.length;
}

export function stopPendingBanTimers() {
  for (const timer of activeTimers) clearTimeout(timer);
  activeTimers.clear();
}
