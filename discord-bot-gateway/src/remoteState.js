// Remote bot state buckets (warns, pendingBans, giveaways, stats) stored in
// the Cloudflare Worker KV so they survive gateway restarts and deploys.
const STATE_KEYS = new Set(['warns', 'pendingBans', 'giveaways', 'stats']);

function baseUrl() {
  return String(process.env.APEX_DB_URL || 'https://apex-db.apexballtd-admin.workers.dev').replace(/\/+$/, '');
}

function stateHeaders() {
  return {
    Accept: 'application/json',
    'Content-Type': 'application/json',
    'X-Bot-Secret': process.env.DISCORD_BOT_SECRET || '',
  };
}

export function isStateKey(key) {
  return STATE_KEYS.has(String(key));
}

export async function getRemoteState(key, { fetchImpl = fetch } = {}) {
  if (!isStateKey(key)) return null;
  try {
    const res = await fetchImpl(`${baseUrl()}/discord-bot/state-bucket?key=${encodeURIComponent(key)}`, {
      headers: stateHeaders(),
    });
    if (!res.ok) return null;
    const data = await res.json();
    return data?.value ?? null;
  } catch {
    return null;
  }
}

export async function putRemoteState(key, value, { fetchImpl = fetch } = {}) {
  if (!isStateKey(key)) return false;
  try {
    const res = await fetchImpl(`${baseUrl()}/discord-bot/state-bucket`, {
      method: 'POST',
      headers: stateHeaders(),
      body: JSON.stringify({ key, value }),
    });
    return res.ok;
  } catch {
    return false;
  }
}
