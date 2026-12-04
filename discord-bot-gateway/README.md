# APEX Ball TD — 24/7 Discord Gateway Bot

This standalone Node.js service connects over the Discord Gateway so the bot can moderate chat in real time, operate an automatic anti-compromise honeypot, add auto-reactions, and answer player questions directly from your live `apex-db` database and admin-managed FAQ rules (with zero external AI/LLM APIs and zero hallucination risk).

All rules, channels, exempt roles, FAQs, auto-reactions, and live logs are controlled straight from **`/admin` → Bot Dashboard** on your website.

---

## 1. Discord Developer Portal Setup

1. Open [Discord Developer Portal](https://discord.com/developers/applications) and select (or create) your bot application.
2. Open **Bot** → enable **Privileged Gateway Intents**:
   - **Server Members Intent** (`GuildMembers`) — required so the bot checks roles/permissions accurately for staff exemptions and kicks/timeouts.
   - **Message Content Intent** (`MessageContent`) — required to read chat messages for the honeypot, automod, auto-answer, and keyword reactions.
3. Copy your **Bot Token** (`DISCORD_TOKEN`) and **Application ID** (`DISCORD_CLIENT_ID`).
4. Invite the bot using **OAuth2 → URL Generator**:
   - Scopes: `bot`, `applications.commands`
   - Bot Permissions:
     - `View Channels`
     - `Send Messages`
     - `Embed Links`
     - `Add Reactions`
     - `Manage Messages` (for deleting honeypot/automod messages)
     - `Moderate Members` (for timeouts)
     - `Kick Members` (for default honeypot removal)
     - `Ban Members` (optional, only if you switch honeypot mode to Ban)
     - `Create Public Threads` (optional, for auto-thread rules)
     - `Read Message History`
5. Put the bot's role **above** regular member roles in **Server Settings → Roles** so it can kick/timeout compromised non-staff accounts. It can NEVER touch the server owner, administrators, staff roles, or any role in your Exempt Roles list.

---

## 2. Connect the Shared Secret to Cloudflare (`apex-db`)

Generate one 64-character secret locally:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Upload that secret to your Cloudflare Worker once:

```bash
npx wrangler secret put DISCORD_BOT_SECRET
```

Then put the **exact same value** in `DISCORD_BOT_SECRET` on your 24/7 bot host.

---

## 3. Run Locally or Deploy 24/7 (Free Node Hosts)

```bash
cd discord-bot-gateway
cp .env.example .env
# Edit .env with DISCORD_TOKEN, DISCORD_CLIENT_ID, DISCORD_BOT_SECRET
npm install
npm test
npm start
```

### Free 24/7 Hosting Options
Deploy the `discord-bot-gateway/` folder with Start Command `npm start` on any Node 20+ host:
- **Koyeb / Fly.io / Railway / Render / VPS (`pm2 start src/index.js`)**
- Built-in health endpoint runs on `0.0.0.0:${BOT_HEALTH_PORT:-8787}/health`.

---

## 4. Safety Guarantees

- **Zero Hallucination:** Auto-Answer only responds from verified admin FAQ rules and live `apex-db` data (units, values, rarities, passives, abilities, upgrades, items, crates, maps).
- **Strict Staff Immunity:** Bots, webhooks, the Server Owner, users with `Administrator` / `ManageGuild` / `KickMembers` / `BanMembers` / `ModerateMembers` / `ManageMessages`, and any role configured in **Exempt Roles** are never acted upon by the honeypot or automod.
- **DM-Before-Kick Honeypot:** When a non-exempt account posts in the configured `#honeypot` trap channel, the bot deletes the trap message, sends a DM explaining the honeypot trigger and 4 Discord account-security steps (password, 2FA, Authorized Apps & Devices, malware scan) **before** kicking the account, and defangs URLs in `#mod-logs` and `/admin`.
