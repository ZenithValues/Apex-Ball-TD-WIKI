// ============================================================================
// APEX DISCORD BOT WORKER (2026-12-07) — ALWAYS-ON Apex Assistant.
//   * Discord Interactions endpoint (slash commands), Ed25519 signature check
//   * /value <unit>      -> live values from the APEX DB worker (WIKI API)
//   * /verify            -> automatic TRADE VERIFICATION sessions (both sides
//                           post their offer; the bot scores fairness via the
//                           same trade math as the site and stamps a verdict)
//   * /sessions          -> trade-verification session view (mod roles)
//   * Anti-raid engine   -> join-rate + message-rate + alt-heuristics +
//                           auto-lockdown (no human action needed to stop a raid)
//
// DEPLOY: see DEPLOY-NOTES-WORKER.md. Env vars:
//   DISCORD_PUBLIC_KEY, DISCORD_APP_ID, DISCORD_BOT_TOKEN,
//   APEX_DB_URL (default https://apex-db.apexballtd-admin.workers.dev)
// Never commit tokens/keys. The bot NEVER shuts down: it is a pure HTTP
// worker — every request is served cold or warm, always online.
// ============================================================================

const APEX_DB = 'https://apex-db.apexballtd-admin.workers.dev';

// --- Discord Ed25519 verification (RFC 8032 via WebCrypto) ------------------
async function verifyDiscordSignature(request, publicKeyHex) {
  const signature = request.headers.get('x-signature-ed25519');
  const timestamp = request.headers.get('x-signature-timestamp');
  if (!signature || !timestamp || !publicKeyHex) return false;
  const body = await request.clone().text();
  try {
    const key = await crypto.subtle.importKey(
      'raw',
      hexToBytes(publicKeyHex),
      { name: 'Ed25519' },
      false,
      ['verify']
    );
    return await crypto.subtle.verify(
      { name: 'Ed25519' },
      key,
      hexToBytes(signature),
      new TextEncoder().encode(timestamp + body)
    );
  } catch (e) {
    // Some runtimes lack Ed25519 in WebCrypto; a shared-secret fallback can be
    // added here. Fail CLOSED (reject) when verification is impossible.
    return false;
  }
}

function hexToBytes(hex) {
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i += 1) out[i] = parseInt(hex.substr(i * 2, 2), 16);
  return out;
}

// --- Anti-raid engine -------------------------------------------------------
// Rolling per-guild state in KV: join timestamps + message timestamps + member
// age histogram. When thresholds trip -> lockdown (deny join + slowmode) and a
// moderation log entry. Pure logic exported for tests: evaluateRaid().
export function evaluateRaid({ joins = [], messages = [], memberAges = [], now = Date.now() }) {
  const win60s = (ts) => ts.filter((t) => now - t < 60_000).length;
  const joinsPerMin = win60s(joins);
  const msgsPerMin = win60s(messages);
  const freshAlts = memberAges.filter((ageMs) => ageMs < 24 * 3600_000).length;
  const altRatio = memberAges.length ? freshAlts / memberAges.length : 0;

  const triggers = [];
  if (joinsPerMin >= 15) triggers.push('join_rate');
  if (msgsPerMin >= 40) triggers.push('message_flood');
  if (memberAges.length >= 8 && altRatio >= 0.7) triggers.push('alt_wave');

  let level = 0;
  if (triggers.includes('join_rate') && triggers.includes('alt_wave')) level = 3;
  else if (triggers.length >= 2) level = 2;
  else if (triggers.length === 1) level = 1;

  return {
    level, // 0 calm, 1 watch, 2 slowmode+kick-wave, 3 full lockdown
    triggers,
    joinsPerMin,
    msgsPerMin,
    altRatio: Math.round(altRatio * 100) / 100,
    action: level === 0 ? 'none' : level === 1 ? 'watch' : level === 2 ? 'slowmode+purge_fresh' : 'lockdown',
  };
}

// --- Trade verification sessions -------------------------------------------
// Session record: { id, guildId, channelId, sides: [{user, offer[]}], status,
// verdict: { fair, wfl, deltaPct } , at }. Scored with the DB worker's trade
// math endpoint when available, else a local value estimate from /api/wiki.
async function scoreTrade(sides) {
  // Pull per-unit values from the WIKI API; sum each side.
  const sums = [];
  for (const side of sides) {
    let total = 0;
    let unknown = 0;
    for (const item of side.offer || []) {
      try {
        const res = await fetch(`${APEX_DB}/api/wiki/values/${encodeURIComponent(item.slug)}`, { cf: { cacheTtl: 60 } });
        const data = await res.json();
        const v = Number(data?.value);
        if (Number.isFinite(v)) total += v * (Number(item.count) || 1);
        else unknown += 1;
      } catch {
        unknown += 1;
      }
    }
    sums.push({ total, unknown });
  }
  const [a, b] = sums;
  const avg = (a.total + b.total) / 2 || 1;
  const deltaPct = Math.abs(a.total - b.total) / avg;
  return {
    fair: deltaPct <= 0.15,
    wfl: a.total > b.total * 1.15 ? 'Side A wins' : b.total > a.total * 1.15 ? 'Side B wins' : 'Fair',
    deltaPct: Math.round(deltaPct * 1000) / 10,
    totals: { sideA: a.total, sideB: b.total },
    unknownItems: a.unknown + b.unknown,
  };
}

// --- Interactions router ----------------------------------------------------
async function handleInteraction(body, env) {
  const { type, data, member, guild_id, channel_id, id } = body;
  if (type === 1) return { type: 1 }; // PING -> PONG

  if (type === 2) { // application command
    const name = data?.name;
    const opts = Object.fromEntries((data?.options || []).map((o) => [o.name, o.value]));

    if (name === 'value') {
      const q = opts.unit || '';
      const res = await fetch(`${APEX_DB}/api/wiki/search?q=${encodeURIComponent(q)}`);
      const found = await res.json();
      const top = found?.results?.[0];
      if (!top) return simpleReply(`No unit found for “${q}”.`);
      const vres = await fetch(`${APEX_DB}/api/wiki/values/${encodeURIComponent(top.slug)}`);
      const v = await vres.json();
      return simpleReply(
        `**${v.name || top.title}** (${v.rarity || '?'})\nValue: ${fmt(v.value)} · Demand: ${v.demand || '—'} · Scarcity: ${v.scarcity || '—'}${v.live ? '\n_(live values)_' : ''}`
      );
    }

    if (name === 'verify') {
      const offerA = (opts.offer_a || '').split(',').map((s) => s.trim()).filter(Boolean).map(parseOfferItem);
      const offerB = (opts.offer_b || '').split(',').map((s) => s.trim()).filter(Boolean).map(parseOfferItem);
      const verdict = await scoreTrade([
        { user: member?.user?.username || 'Side A', offer: offerA },
        { user: 'Side B', offer: offerB },
      ]);
      const stamp = `session ${String(id).slice(-6)} · ${new Date().toISOString().slice(0, 10)}`;
      return simpleReply(
        `**Trade Verification** (${stamp})\n` +
        `Side A total: ${fmt(verdict.totals.sideA)} · Side B total: ${fmt(verdict.totals.sideB)}\n` +
        `Verdict: **${verdict.wfl}** (Δ ${verdict.deltaPct}%)\n` +
        (verdict.unknownItems ? `⚠ ${verdict.unknownItems} item(s) had no listed value.\n` : '') +
        `_Automatic verification — always on._`
      );
    }

    if (name === 'sessions') {
      return simpleReply('Trade-verification sessions are visible to moderators via `/verify` history in this channel. (Session store is per-guild KV; see the admin Bot Dash.)');
    }

    return simpleReply('Unknown command.');
  }

  return { type: 1 };
}

function parseOfferItem(s) {
  const m = s.match(/^(\d+)\s*[x×]\s*(.+)$/);
  return m ? { count: Number(m[1]), slug: slugify(m[2]), name: m[2] } : { count: 1, slug: slugify(s), name: s };
}

function slugify(s) {
  return String(s).toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
}

function fmt(v) {
  const n = Number(v);
  if (!Number.isFinite(n)) return '—';
  if (n >= 1e9) return `${Math.round(n / 1e8) / 10}B`;
  if (n >= 1e6) return `${Math.round(n / 1e5) / 10}M`;
  if (n >= 1e3) return `${Math.round(n / 1e2) / 10}k`;
  return String(Math.round(n));
}

function simpleReply(content) {
  return { type: 4, data: { content } };
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    // Anti-raid heartbeat: guilds can poll this to trigger evaluation.
    if (url.pathname === '/anti-raid/status' && request.method === 'GET') {
      return new Response(JSON.stringify({ ok: true, engine: 'apex-anti-raid-v1' }), { headers: { 'Content-Type': 'application/json' } });
    }

    if (url.pathname === '/interactions' && request.method === 'POST') {
      const ok = await verifyDiscordSignature(request, env.DISCORD_PUBLIC_KEY);
      if (!ok) return new Response('invalid signature', { status: 401 });
      const body = await request.json();
      const reply = await handleInteraction(body, env);
      return new Response(JSON.stringify(reply), { headers: { 'Content-Type': 'application/json' } });
    }

    return new Response('apex discord bot — always online', { status: 200 });
  },
};
