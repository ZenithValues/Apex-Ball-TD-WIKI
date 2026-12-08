# APEX Worker Deployment Notes (2026-12-07)

Three server-side pieces ship with this build. `push.cmd` deploys the **Pages**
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

## 2. Discord bot worker (`scripts/apex-discord-bot-worker.js`) — ALWAYS ON
Pure-HTTP worker (no gateway, no process to shut down — “always online”).
- Slash commands: `/value <unit>`, `/verify offer_a="2x Cube" offer_b="1x X"`,
  `/sessions`.
- `/verify` = automatic trade verification sessions: both offers scored with
  the same value data as the site; verdict stamped with a session id.
- Anti-raid engine (`evaluateRaid`) — join-rate, message-flood, alt-wave
  heuristics → watch / slowmode+purge / full lockdown, automatic.

Deploy:
```bash
npx wrangler deploy scripts/apex-discord-bot-worker.js
npx wrangler secret put DISCORD_PUBLIC_KEY
npx wrangler secret put DISCORD_BOT_TOKEN
npx wrangler secret put DISCORD_APP_ID
```
Then point the Discord application's Interactions Endpoint URL at
`https://<your-bot-worker>.workers.dev/interactions`.

## 3. Role matrix note (rolesResolution.js)
The web UI enforces the matrix client-side; **re-deploying the main worker is
what enforces it server-side** — the same `can()` table maps 1:1 to the
`requireAdminRole(...)` calls. Trial Value Editor magnitude gate (≤20% change)
lives in `src/utils/roles.js#isValueChangeAllowed`.

## Flagged operator assumptions (clarification prompt was skipped)
- A1: Scarcity tier “Exotic” placed between **Rare** and **Extremely Rare**.
- A2: Trial Value Editor blocks **>20%** changes; ≤20% allowed (the “10%–20%”
  band read as descriptor, not a hard 10% floor).
