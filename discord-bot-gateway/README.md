# APEX Ball TD — Discord Gateway Bot

This Node.js service connects to Discord's Gateway for the live honeypot, automod, auto-reactions, and deterministic auto-replies. It reads live values and WIKI data from `apex-db`; it does not use an external AI API.

Bot settings and custom FAQ rules are managed in the website's **`/admin` → Bot Dashboard**. The code also includes built-in page-link replies for every public site page and unit rarity list.

## Discord setup

1. In the [Discord Developer Portal](https://discord.com/developers/applications), open the matching bot application.
2. Under **Bot → Privileged Gateway Intents**, enable and save **Server Members Intent** and **Message Content Intent**.
3. Keep the bot token secret. Set `DISCORD_TOKEN` directly in the host's private Environment settings; never paste it into chat, screenshots, or GitHub.
4. Set `DISCORD_CLIENT_ID` to the numeric Application ID, not the Public Key.
5. Invite with OAuth2 scopes `bot` and `applications.commands`. Grant only the required permissions: View Channels, Send Messages, Embed Links, Add Reactions, Manage Messages, Moderate Members, and Kick Members. Ban Members and thread permissions are only needed if those features are enabled.
6. Place the bot role above regular member roles so configured moderation actions can run. The bot intentionally exempts the server owner, bots, staff permissions, and configured exempt roles.

Enable the `DISCORD_BOT_SECRET` secret on the Cloudflare Worker and set the same value as a private environment variable on the bot service.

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

Open `/health`. `ready: true` means the Gateway client is currently ready. The endpoint also reports `configSynced`, `configSyncError`, `autoAnswerEnabled`, `customFaqRules`, `builtInPageReplies`, and `automodEnabled`. If `configSynced` is false, check the Worker URL and matching `DISCORD_BOT_SECRET`; the bot logs the config-sync status.

## Safety and features

- **Honeypot:** Deletes the configured trap message (if enabled), attempts the selected action, and privately DM's recovery advice before a kick/ban. The `#mod-logs` audit card shows only the member's numeric User ID and the action timestamp; it does not include a message excerpt.
- **Automod:** Blocks scam links, unauthorized Discord invites, mention floods, rapid spam, and a built-in profanity/explicit-content list. It normalizes common leetspeak, punctuation, repeated letters, and spaced-letter bypasses such as `sh1t`, `f'uc-`, and `s3x`. Extra terms can be added in the Dashboard. Violations are deleted and timed out when the bot has permission; staff/exempt users are skipped.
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
