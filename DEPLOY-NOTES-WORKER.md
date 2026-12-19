# APEX Worker Deployment Notes (2026-12-07)

Server-side pieces ship with this build (the Discord bot routes now ship
inside the main worker — see §2). `push.cmd` deploys the **Pages**
site only — workers deploy with `wrangler` (operator action). Nothing here
contains secrets; supply env vars via `wrangler secret put`.

## 1. Main DB worker upgrade (`scripts/cloudflare-proxy-worker.js`)
New routes added to the existing `apex-db` worker:
- `GET /api/wiki/overview|units|units/:slug|values/:slug|items/:group/:slug|search?q=` —
  WIKI API v2: structured per-page data for the Discord bot (public, read-only,
  CORS `*`). Serves the baked dataset merged with LIVE overrides.
- `GET|PUT /inventory` — per-IP saved unit collections (Inventory Manager).
  IP is hashed (SHA-256, truncated) before KV storage.
- `PUT /admin/api-dataset` — owner/admin uploads the baked dataset.

Deploy:
```bash
cd "APEX Code"          # or the repo root
npx wrangler deploy scripts/cloudflare-proxy-worker.js
# then upload the dataset (needs owner email + passcode env, never commit):
APEX_ADMIN_EMAIL=... APEX_ADMIN_PASSCODE=... node scripts/generate-wiki-api-dataset.mjs --upload
```
Re-bake + upload after every data-affecting deploy (`npm run build` writes
`dist/wiki-api-dataset.json` automatically).

## 2. Discord bot (MERGED into the main worker, 2026-12-17)
The standalone `scripts/apex-discord-bot-worker.js` was merged into
`scripts/cloudflare-proxy-worker.js` — one worker, one deploy:
- `POST /interactions` — Ed25519-verified slash commands: `/value <unit>`,
  `/verify offer_a="2x Cube" offer_b="1x X"`, `/sessions`.
  `/verify` = automatic trade verification: both offers scored with the same
  value data as the site; verdict stamped with a session id.
- `GET /anti-raid/status` — anti-raid engine heartbeat (`evaluateRaid`:
  join-rate, message-flood, alt-wave heuristics → watch / slowmode+purge /
  full lockdown, automatic).

Deploy (same command as the main worker — there is no second worker):
```bash
npx wrangler deploy scripts/cloudflare-proxy-worker.js
npx wrangler secret put DISCORD_PUBLIC_KEY
```
**Current (2026-12-19): the live endpoint is the Render gateway**
`https://apex-test-bot.onrender.com/interactions` (all slash commands served
by `discord-bot-gateway/src/httpInteractions.js`). This Worker route stays
deployed as a valid alternate for value/verify/sessions/ping.
`DISCORD_BOT_TOKEN` / `DISCORD_APP_ID` are not used by these routes.
Never commit tokens/keys. The bot NEVER shuts down: pure HTTP, every request
is served cold or warm, always online.

## 3. Role matrix note (rolesResolution.js)
The web UI enforces the matrix client-side; **re-deploying the main worker is
what enforces it server-side** — the same `can()` table maps 1:1 to the
`requireAdminRole(...)` calls. Trial Value Editor magnitude gate (≤20% change)
lives in `src/utils/roles.js#isValueChangeAllowed`.

## Flagged operator assumptions (clarification prompt was skipped)
- A1: Scarcity tier “Exotic” placed between **Rare** and **Extremely Rare**.
- A2: Trial Value Editor blocks **>20%** changes; ≤20% allowed (the “10%–20%”
  band read as descriptor, not a hard 10% floor).
