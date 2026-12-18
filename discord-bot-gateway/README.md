# APEX Ball TD — Discord Gateway Bot

This Node.js service connects to Discord's Gateway for the honeypot, severity-tiered automod, W/F/L detection, human member counting, a five-star board, Arcane-style leveling (curves, boosters, role rewards, weekly/monthly boards, reaction and voice XP), `!` prefix commands plus slash commands, auto-updating bot-authored messages, and deterministic auto-replies. It reads live values and WIKI data from `apex-db`; it does not use an external AI API.

Bot settings and custom FAQ rules are managed in the website's **`/admin` → Bot Dashboard**. The code also includes built-in page-link replies for every public site page and unit rarity list.

## Discord setup

1. In the [Discord Developer Portal](https://discord.com/developers/applications), open the matching bot application.
2. Under **Bot → Privileged Gateway Intents**, enable and save **Server Members Intent** and **Message Content Intent**.
3. Keep the bot token secret. Set `DISCORD_TOKEN` directly in the host's private Environment settings; never paste it into chat, screenshots, or GitHub.
4. Set `DISCORD_CLIENT_ID` to the numeric Application ID, not the Public Key.
5. Invite with OAuth2 scopes `bot` and `applications.commands`. Grant only the required permissions: View Channels, Read Message History, Send Messages, Embed Links, Add Reactions, Manage Channels (to rename the member-count channel), Manage Messages, Moderate Members, and Kick Members. Ban Members and thread permissions are only needed if those features are enabled.
6. Place the bot role above regular member roles so configured moderation actions can run. The bot intentionally exempts the server owner, bots, staff permissions, and configured exempt roles.

Enable the `DISCORD_BOT_SECRET` secret on the Cloudflare Worker and set the same value as a private environment variable on the bot service.

## Continuous hosting with automatic restart

The Gateway connection is long-lived. For a bot that stays connected, use an **always-on host** (for example, an always-on VPS) and a process/container supervisor. This repository includes `Dockerfile` and `docker-compose.yml`; on the host:

1. Install Docker Engine and the Docker Compose plugin.
2. Copy `.env.example` to `.env`, then fill in the Discord token, application ID, Worker URL, and shared secret privately.
3. Start it with `docker compose up -d --build`; check `docker compose logs -f apex-discord-bot` and `http://YOUR-HOST:8787/health` (or put it behind your HTTPS reverse proxy).

Compose uses `restart: unless-stopped`; the bot exits non-zero after an uncaught exception or a Gateway outage lasting ten minutes so the host can restart it. Discord.js also reconnects automatically. The runtime volume preserves the starboard mapping across restarts. A stopped/evicted host, Discord outage, expired token, missing permissions, or exhausted host quota can still take the bot offline—code cannot guarantee permanent uptime. Do not publish a secret `.env` file to GitHub.

A free service that sleeps when idle is **not** a continuous-hosting option for a WebSocket Gateway bot. The Render Free option below is only for testing/intermittent use; a periodic health ping may reduce idle sleep on some hosts but does not guarantee 24/7 availability.

## Render Free deployment — optional bot host

Use only the **Hobby workspace ($0/month)** with **Free** web-service compute. Render's [2026 free-tier overview](https://render.com/articles/platforms-with-a-real-free-tier-for-developers-in-2026) says a credit card is not required. If your account's signup/deploy flow asks for card verification, a paid plan/add-on, or a card-gated trial, cancel and stop—do not enter payment details or switch to a paid option.

Create the Free service from the public GitHub repository with:

- **Root Directory:** `discord-bot-gateway`
- **Runtime:** Node
- **Build Command:** `npm install --omit=dev`
- **Start Command:** `npm start`
- **Instance Type:** Free

Set these service environment variables:

```text
DISCORD_TOKEN=<paste privately from Discord>
DISCORD_CLIENT_ID=<numeric Discord Application ID>
APEX_DB_URL=https://apex-db.apexballtd-admin.workers.dev
DISCORD_BOT_SECRET=<same secret configured on the Worker>
SITE_BASE_URL=https://zenithvalues.github.io/Apex-Ball-TD-WIKI
```

The Free service is not always-on or guaranteed: it spins down after 15 minutes without inbound traffic, may restart, and wakes in about a minute. Render documents 750 Free instance-hours per workspace each month; the Hobby workspace also includes 5 GB bandwidth and 500 build-pipeline minutes. These limits are shared with other services. If you exceed included usage without a payment method, Render documents service suspension (or paused builds) rather than an overage charge; see the current [Free-instance limits](https://render.com/docs/free) and [pricing](https://render.com/pricing). Do not add a payment method, paid add-on, or paid workspace/service plan. A free monitor may ping `https://YOUR-SERVICE.onrender.com/health` every 10 minutes to reduce idle spin-down, but that keeps the service running and consumes the shared Free instance-hours allowance; use it only if the allowance remains sufficient.

## Health and troubleshooting

Open `/health`. `ready: true` means the Gateway client is currently ready. The endpoint also reports the human member count and whether starboard, leveling, and auto-embeds are enabled, plus `configSynced`, `configSyncError`, `autoAnswerEnabled`, `customFaqRules`, `builtInPageReplies`, `automodEnabled`, `honeypotEnabled`, `prefixCommand`, `bundleVersion`, `bundleFetchedAt`, `permissionGaps`, `severityTimeouts`, `levelingCurve`, `reactionXpEnabled`, `voiceXpEnabled`, and `roleRewards`.

**If features seem dead, check in this order:**

1. `configSynced: false` (or `configSyncError` set) — the bot is running on built-in defaults because `APEX_DB_URL` / `DISCORD_BOT_SECRET` do not match the Worker. Fix the URL and secret; restart. The startup log prints a warning when config sync fails.
2. `permissionGaps` non-empty — Discord is silently refusing the bot's deletes/timeouts/kicks/role assignments. Grant the missing permissions to the bot role (Server Settings → Roles → bot role → Permissions) and keep the bot role **above** the roles it manages. The bot logs this audit at startup and on every sync tick when it changes.
3. `honeypotEnabled: false` — the honeypot is off until it is enabled **with a trap channel** in `/admin` → Bot Dashboard → 🍯 Honeypot (the Worker rejects saving it without a valid channel).
4. `bundleFetchedAt: null` or very old — the bot cannot reach the Worker's `/overrides` endpoint, so it is serving the startup snapshot. Check network egress to `APEX_DB_URL`.
5. `automodEnabled: false` — someone turned Automod off in the Dashboard; re-enable it in 🛡️ Automod.

The startup log prints one "Armed features" line summarizing automod tiers, honeypot, leveling curve, rewards, reaction/voice XP, and config-sync state.

## Safety and features

- **Prefix + slash commands:** Every lookup works both ways — `!value`, `!wiki`, `!search`, `!top`, `!afford`, `!rank`, `!leaderboard`, `!bot-status`, `!help` (classic `!` prefix) and the matching `/value`, `/wiki`, `/search`, `/top`, `/afford`, `/rank`, `/leaderboard`, `/bot-status`, `/rewards`, `/xp`, `/purge`, `/slowmode` slash commands. Natural-language auto-replies keep working for anything that is not a `!` command.
- **Honeypot:** Deletes the configured trap message (if enabled), attempts the selected action, and privately DM's recovery advice before a kick/ban. The `#mod-logs` audit card shows only the member's numeric User ID and the action timestamp; it does not include a message excerpt.
- **Automod with severity tiers:** Blocks scam links, unauthorized Discord invites, mention floods, rapid spam, and a built-in profanity/explicit-content list. It normalizes common leetspeak, punctuation, repeated letters, and spaced-letter bypasses such as `sh1t`, `f'uc-`, and `s3x`, and always includes a curated severe-slur list. Matched terms are classified **mild / moderate / severe** and get different penalties: mild = delete only by default, moderate = the standard timeout (10 minutes), severe = 24 hours. All three durations are configurable in the Dashboard (🛡️ Automod). Extra terms can be added there too; staff/exempt users are skipped.
- **Arcane-style leveling (Pro feature set):** configurable XP curves — Linear `(L×100)+75`, Exponential `5L²+50L+75`, Flat `1000` — each with a multiplier; Random or Per-Word message XP; role and channel XP boosters (stacked or highest-only); level-up role rewards (stacked or highest-only, applied on level-up, on `/rank`, and on rejoin); customizable level-up messages (`{user.mention}`, `{user.level}`, `{user.xp}`, `{user.rank}`, `{server.name}`); weekly and monthly leaderboards that reset at UTC midnight; reaction XP (reactor/author/both); voice XP that rewards unmuted, undeafened members in channels with enough humans (no voice connection is opened); ignored-role XP blacklist; `/xp` add/remove/set/reset for managers; `/rewards` to list the reward ladder. Level data persists in the Worker.
- **W/F/L reactions:** Detects slash, hyphen, spacing, punctuation, and compact `WL` forms. The default reaction trio is `🇼 🇫 🇱`; the Dashboard lets an admin replace any/all with custom server emoji (for example, `<:name:emojiId>`), in W/F/L order.
- **Auto-answer:** A named unit/item lookup is checked before broad FAQ keywords. Value cards use vertically stacked fields, status-color cues, value ranges, corrected Test Realm links, and Worker image URLs for stored artwork. The built-in page rules also link the site's public pages and rarity lists; custom verified FAQ answers remain editable in `/admin`.
- **Fresh values:** The live bundle is re-validated every 60 seconds against `/overrides/version`, re-fetched whenever the version bumps, revalidated with HTTP `ETag`/`304`, and force-refreshed at least every 10 minutes so the bot can never silently serve a stale snapshot. `bundleVersion` and `bundleFetchedAt` in `/health` show exactly how fresh the catalog is.
- **Fallback artwork:** Wiki image overrides are used first; normal units then use the supplied local artwork when a live image fails. Shiny units keep the project's explicit image-isolation rule and do not silently inherit a normal-unit portrait.
- **Sync:** Dashboard configuration and live database changes are polled every 60 seconds by default. Data is loaded from a stripped fallback snapshot at startup so oversized base64 images are served through the Worker rather than copied into the bot process.
- **W/F/L reactions:** Detects slash, hyphen, spacing, punctuation, and compact `WL` forms. The default reaction trio is `🇼 🇫 🇱`; the Dashboard lets an admin replace any/all with custom server emoji (for example, `<:name:emojiId>`), in W/F/L order.
- **Auto-answer:** A named unit/item lookup is checked before broad FAQ keywords. Value cards use vertically stacked fields, status-color cues, value ranges, corrected Test Realm links, and Worker image URLs for stored artwork. The built-in page rules also link the site's public pages and rarity lists; custom verified FAQ answers remain editable in `/admin`.
- **Fallback artwork:** Wiki image overrides are used first; normal units then use the supplied local artwork when a live image fails. Shiny units keep the project's explicit image-isolation rule and do not silently inherit a normal-unit portrait.
- **Sync:** Dashboard configuration and live database changes are polled every 60 seconds by default. Data is loaded from a stripped fallback snapshot at startup so oversized base64 images are served through the Worker rather than copied into the bot process.

## Local checks

```bash
cd discord-bot-gateway
npm install
npm test
npm start
```
