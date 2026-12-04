import 'dotenv/config';
import http from 'node:http';
import {
  ChannelType,
  Client,
  Events,
  GatewayIntentBits,
  REST,
  Routes,
} from 'discord.js';
import { ApexBotSync, TEST_REALM_SITE_BASE_URL } from './apexSync.js';
import { AutoAnswerHandler } from './autoAnswer.js';
import { BUILT_IN_PAGE_FAQ_RULES } from './pageFaqs.js';
import { handleAutoReactions } from './autoReact.js';
import { HoneypotHandler } from './honeypot.js';
import { ModerationHandler } from './moderation.js';
import { SLASH_COMMANDS, handleAutocomplete, handleSlashCommand } from './slashCommands.js';

const DISCORD_TOKEN = process.env.DISCORD_TOKEN || '';
const DISCORD_CLIENT_ID = process.env.DISCORD_CLIENT_ID || '';
const DISCORD_GUILD_ID = process.env.DISCORD_GUILD_ID || '';
const APEX_DB_URL = process.env.APEX_DB_URL || 'https://apex-db.apexballtd-admin.workers.dev';
const DISCORD_BOT_SECRET = process.env.DISCORD_BOT_SECRET || '';
const SITE_BASE_URL = process.env.SITE_BASE_URL || TEST_REALM_SITE_BASE_URL;
const SYNC_INTERVAL_MS = Math.max(15_000, Number(process.env.SYNC_INTERVAL_MS) || 60_000);
const BOT_HEALTH_PORT = Number(process.env.PORT || process.env.BOT_HEALTH_PORT || 8787);

if (!DISCORD_TOKEN || !DISCORD_CLIENT_ID) {
  console.error('[APEX Bot] Missing DISCORD_TOKEN or DISCORD_CLIENT_ID. Copy .env.example to .env and configure credentials.');
  process.exit(1);
}

const sync = new ApexBotSync({
  apexDbUrl: APEX_DB_URL,
  botSecret: DISCORD_BOT_SECRET,
  siteBaseUrl: SITE_BASE_URL,
});
sync.loadFallbackSnapshot();

const honeypotHandler = new HoneypotHandler();
const moderationHandler = new ModerationHandler();
const autoAnswerHandler = new AutoAnswerHandler();

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
    GatewayIntentBits.GuildMembers,
  ],
});

async function registerSlashCommands(targetGuildId) {
  try {
    const rest = new REST({ version: '10' }).setToken(DISCORD_TOKEN);
    const route = targetGuildId
      ? Routes.applicationGuildCommands(DISCORD_CLIENT_ID, targetGuildId)
      : Routes.applicationCommands(DISCORD_CLIENT_ID);
    await rest.put(route, { body: SLASH_COMMANDS });
    console.log(`[APEX Bot] Registered ${SLASH_COMMANDS.length} slash commands${targetGuildId ? ` on guild ${targetGuildId}` : ' globally'}.`);
  } catch (err) {
    console.warn('[APEX Bot] Slash command registration warning:', err.message);
  }
}

function collectGuildMetadata() {
  const configuredGuildId = DISCORD_GUILD_ID || sync.config?.guildId || '';
  const guild = (configuredGuildId && client.guilds.cache.get(configuredGuildId)) || client.guilds.cache.first();
  if (!guild) {
    return {
      botTag: client.user?.tag || '',
      botUserId: client.user?.id || '',
    };
  }
  const channels = [];
  for (const ch of guild.channels.cache.values()) {
    if (
      ch.type === ChannelType.GuildText ||
      ch.type === ChannelType.GuildAnnouncement ||
      ch.type === ChannelType.GuildForum
    ) {
      channels.push({
        id: ch.id,
        name: ch.name,
        type: ch.type,
        parentName: ch.parent?.name || '',
      });
    }
  }
  channels.sort((a, b) => a.name.localeCompare(b.name));

  const roles = [];
  for (const r of guild.roles.cache.values()) {
    if (r.id === guild.id) continue; // skip @everyone
    roles.push({
      id: r.id,
      name: r.name,
      position: r.position,
      managed: Boolean(r.managed),
    });
  }
  roles.sort((a, b) => b.position - a.position);

  return {
    botTag: client.user?.tag || '',
    botUserId: client.user?.id || '',
    guildId: guild.id,
    guildName: guild.name,
    memberCount: guild.memberCount || 0,
    channels: channels.slice(0, 250),
    roles: roles.slice(0, 250),
  };
}

let syncTimer = null;

async function runSyncAndHeartbeat() {
  const syncResult = await sync.syncOnce();
  if (syncResult.configUpdated) {
    const customFaqCount = Array.isArray(sync.config.autoAnswer?.faqRules) ? sync.config.autoAnswer.faqRules.length : 0;
    console.log(`[APEX Bot] Dashboard config synced; auto-answer ${sync.config.autoAnswer?.enabled === false ? 'off' : 'on'}, ${customFaqCount} custom FAQ rules + ${BUILT_IN_PAGE_FAQ_RULES.length} built-in page replies.`);
  } else if (sync.configStatus.error && sync.configStatus.error !== 'not_synced') {
    console.warn(`[APEX Bot] Dashboard config is not synced (${sync.configStatus.error}); check APEX_DB_URL and DISCORD_BOT_SECRET.`);
  }
  if (client.isReady()) {
    await sync.sendHeartbeat(collectGuildMetadata());
  }
}

client.once(Events.ClientReady, async (readyClient) => {
  console.log(`[APEX Bot] Online as ${readyClient.user.tag} (${readyClient.guilds.cache.size} guilds).`);
  await runSyncAndHeartbeat();
  const primaryGuildId = DISCORD_GUILD_ID || sync.config?.guildId || readyClient.guilds.cache.first()?.id || '';
  await registerSlashCommands(primaryGuildId);
  syncTimer = setInterval(() => {
    runSyncAndHeartbeat().catch((err) => console.warn('[APEX Bot] Sync tick error:', err.message));
  }, SYNC_INTERVAL_MS);
});

client.on(Events.MessageCreate, async (message) => {
  try {
    if (!message || !message.guild) return;
    if (message.author?.id === client.user?.id) return;

    const cfg = sync.config;
    if (cfg?.guildId && message.guild.id !== cfg.guildId) return;

    // 1. Automatic Honeypot runs FIRST — never allow traps to be bypassed
    const hpRes = await honeypotHandler.handleMessage(message, cfg, sync, client);
    if (hpRes.triggered) return;

    // 2. Moderation Guard (scam/phishing links, invites, blocked words, mention flood, anti-spam)
    const modRes = await moderationHandler.handleMessage(message, cfg, sync, client);
    if (modRes.moderated) return;

    // 3. Auto-Reactions + Auto-Threads (non-blocking)
    await handleAutoReactions(message, cfg, sync);

    // 4. Deterministic Auto-Answer (Dashboard FAQ + Live apex-db Lookup)
    await autoAnswerHandler.handleMessage(message, cfg, sync, client);
  } catch (err) {
    console.error('[APEX Bot] MessageCreate error:', err.message);
  }
});

client.on(Events.InteractionCreate, async (interaction) => {
  try {
    if (interaction.isAutocomplete()) {
      await handleAutocomplete(interaction, sync);
      return;
    }
    if (interaction.isChatInputCommand()) {
      await handleSlashCommand(interaction, sync);
    }
  } catch (err) {
    console.error('[APEX Bot] Interaction error:', err.message);
    if (interaction.isRepliable() && !interaction.replied && !interaction.deferred) {
      await interaction.reply({ content: 'Something went wrong running that command.', ephemeral: true }).catch(() => {});
    }
  }
});

// Optional lightweight health endpoint for monitoring; see the README for $0.00, no-card hosting constraints.
const healthServer = http.createServer((req, res) => {
  if (req.url === '/health' || req.url === '/') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({
      ok: true,
      ready: client.isReady(),
      uptimeSeconds: Math.floor(process.uptime()),
      dbEntries: sync.catalog.allEntries.length,
      dbVersion: sync.catalog.version,
      configSynced: sync.configStatus.synced,
      configSyncAt: sync.configStatus.lastSyncAt,
      configSyncError: sync.configStatus.error || null,
      autoAnswerEnabled: sync.config.enabled !== false && sync.config.autoAnswer?.enabled !== false,
      customFaqRules: Array.isArray(sync.config.autoAnswer?.faqRules) ? sync.config.autoAnswer.faqRules.length : 0,
      builtInPageReplies: BUILT_IN_PAGE_FAQ_RULES.length,
      automodEnabled: sync.config.enabled !== false && sync.config.moderation?.enabled !== false,
    }));
    return;
  }
  res.writeHead(404);
  res.end('Not found');
});

healthServer.listen(BOT_HEALTH_PORT, '0.0.0.0', () => {
  console.log(`[APEX Bot] Health endpoint listening on 0.0.0.0:${BOT_HEALTH_PORT}/health`);
});

function shutdown(signal) {
  console.log(`[APEX Bot] Shutting down (${signal})...`);
  if (syncTimer) clearInterval(syncTimer);
  sync.flushLogs().finally(() => {
    healthServer.close();
    client.destroy();
    process.exit(0);
  });
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('unhandledRejection', (err) => {
  console.error('[APEX Bot] Unhandled rejection:', err);
});

client.login(DISCORD_TOKEN).catch((err) => {
  console.error('[APEX Bot] Login failed:', err.message);
  process.exit(1);
});
