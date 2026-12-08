// ============================================================================
// INVENTORY MANAGER storage — per-IP saved unit collections.
// Primary store: the shared APEX worker (/inventory, keyed server-side by the
// caller's IP). Fallback: localStorage (per-browser) so the feature works even
// when the worker endpoint is unreachable or not yet deployed. Writes go
// through a small outbox so offline / quota-limited edits are retried in the
// background (Background Sync requirement).
// ============================================================================

import { APEX_KV_URL } from './apexClient';

export const INVENTORY_LOCAL_KEY = 'apex-inventory-v1';
export const INVENTORY_OUTBOX_KEY = 'apex-inventory-outbox-v1';

function readLocal() {
  try {
    const raw = localStorage.getItem(INVENTORY_LOCAL_KEY);
    const parsed = raw ? JSON.parse(raw) : null;
    return Array.isArray(parsed?.items) ? parsed : { items: [], savedAt: null, storage: 'local' };
  } catch {
    return { items: [], savedAt: null, storage: 'local' };
  }
}

function writeLocal(state) {
  try {
    localStorage.setItem(INVENTORY_LOCAL_KEY, JSON.stringify({ ...state, savedAt: new Date().toISOString() }));
    return true;
  } catch {
    return false;
  }
}

function readOutbox() {
  try {
    const raw = localStorage.getItem(INVENTORY_OUTBOX_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeOutbox(queue) {
  try { localStorage.setItem(INVENTORY_OUTBOX_KEY, JSON.stringify(queue.slice(-20))); } catch { /* quota */ }
}

/** Load the inventory: remote (per-IP) first, local fallback. */
export async function loadInventory() {
  try {
    const res = await fetch(`${APEX_KV_URL}/inventory`, { cache: 'no-store' });
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data?.items)) {
        writeLocal({ items: data.items, storage: 'ip' });
        return { items: data.items, storage: 'ip' };
      }
    }
  } catch { /* offline — fall through */ }
  return readLocal();
}

/**
 * Save the inventory. Optimistic local write, then remote best-effort; on
 * failure the payload is queued and retried by flushInventoryOutbox().
 */
export async function saveInventory(items) {
  const safe = Array.isArray(items) ? items : [];
  writeLocal({ items: safe, storage: readLocal().storage });
  const payload = JSON.stringify({ items: safe, savedAt: new Date().toISOString() });
  try {
    const res = await fetch(`${APEX_KV_URL}/inventory`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: payload,
    });
    if (res.ok) {
      writeLocal({ items: safe, storage: 'ip' });
      return { ok: true, storage: 'ip' };
    }
    throw new Error(`HTTP ${res.status}`);
  } catch {
    const queue = readOutbox();
    queue.push({ at: Date.now(), payload });
    writeOutbox(queue);
    return { ok: true, storage: 'local', queued: true };
  }
}

/** Retry queued saves (background sync). Returns how many flushed. */
export async function flushInventoryOutbox() {
  const queue = readOutbox();
  if (!queue.length) return 0;
  let flushed = 0;
  const remaining = [];
  for (const job of queue) {
    try {
      const res = await fetch(`${APEX_KV_URL}/inventory`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: job.payload,
      });
      if (res.ok) flushed += 1;
      else remaining.push(job);
    } catch {
      remaining.push(job);
    }
  }
  writeOutbox(remaining);
  return flushed;
}

/** Merge an item into the inventory (by unit slug), returns new items array. */
export function upsertInventoryItem(items, { slug, name, rarity, count = 1, imageUrl = null }) {
  const safe = Array.isArray(items) ? [...items] : [];
  const idx = safe.findIndex((it) => it.slug === slug);
  if (idx >= 0) {
    safe[idx] = { ...safe[idx], count: Math.max(1, (safe[idx].count || 1) + count), name, rarity, imageUrl: imageUrl ?? safe[idx].imageUrl ?? null };
  } else {
    safe.push({ slug, name, rarity, count: Math.max(1, count), imageUrl });
  }
  return safe;
}

export function removeInventoryItem(items, slug) {
  return (Array.isArray(items) ? items : []).filter((it) => it.slug !== slug);
}

/** Serialized export (download / share). */
export function exportInventory(items, ownerName = 'Anonymous') {
  return JSON.stringify({ format: 'apex-inventory-v1', owner: ownerName, exportedAt: new Date().toISOString(), items }, null, 2);
}

/** Parse an exported inventory; throws on invalid payload. */
export function importInventory(json) {
  const data = typeof json === 'string' ? JSON.parse(json) : json;
  if (!data || !Array.isArray(data.items)) throw new Error('Invalid inventory file');
  return data.items
    .filter((it) => it && it.slug)
    .map((it) => ({ slug: it.slug, name: it.name || it.slug, rarity: it.rarity || '', count: Math.max(1, Number(it.count) || 1), imageUrl: it.imageUrl || null }));
}
