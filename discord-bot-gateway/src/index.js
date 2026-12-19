import 'dotenv/config';
import http from 'node:http';
import {
  ChannelType,
  Client,
  Events,
  GatewayIntentBits,
  Partials,
  REST,
  Routes,
} from 'discord.js';
import { ApexBotSync, PRODUCTION_SITE_BASE_URL } from './apexSync.js';
import { AutoAnswerHandler } from './autoAnswer.js';
import { BUILT_IN_PAGE_FAQ_RULES } from './pageFaqs.js';
import { handleAutoReactions } from './autoReact.js';
import { buildEmbedContext, updateAutoEmbeds } from './autoEmbeds.js';
import { HoneypotHandler } from './honeypot.js';
import { LevelingHandler } from './leveling.js';
import { MemberCounter, countHumans } from './memberCounter.js';
import { ModerationHandler } from './moderation.js';
import { handlePrefixCommand, COMMAND_PREFIX } from './prefixCommands.js';
import { StarboardHandler } from './starboard.js';
import { restorePendingBans } from './pendingBans.js';
import { initGiveaways, getGiveawayRuntime, getGiveawayManager } from './giveaways.js';
import { handleInteractionHttp } from './httpInteractions.js';
import { startStatsCollector } from './statsCollector.js';
import { SLASH_COMMANDS, handleAutocomplete, handleSlashCommand, handleAffordButton } from './slashCommands.js';

const DISCORD_TOKEN = process.env.DISCORD_TOKEN || '';
const DISCORD_CLIENT_ID = process.env.DISCORD_CLIENT_ID || '';
const DISCORD_GUILD_ID = process.env.DISCORD_GUILD_ID || '';
const APEX_DB_URL = process.env.APEX_DB_URL || 'https://apex-db.apexballtd-admin.workers.dev';
const DISCORD_BOT_SECRET = process.env.DISCORD_BOT_SECRET || '';
const SITE_BASE_URL = process.env.SITE_BASE_URL || PRODUCTION_SITE_BASE_URL;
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
    GatewayIntentBits.GuildMessageReactions,
  ],
  partials: [Partials.Channel, Partials.Message, Partials.Reaction],
});

const memberCounter = new MemberCounter({ client });
const starboardHandler = new StarboardHandler();
const levelingHandler = new LevelingHandler({ sync });
let lastMemberCountRefreshAt = 0;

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
  const guild = configuredGuildId
    ? client.guilds.cache.get(configuredGuildId)
    : client.guilds.cache.first();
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
    memberCount: memberCounter.getCount(guild.id) ?? countHumans(guild.members?.cache),
    channels: channels.slice(0, 250),
    roles: roles.slice(0, 250),
  };
}

let syncTimer = null;
let autoEmbedTimer = null;
let activeAutoEmbedRefreshMs = 0;
const MEMBER_COUNT_FULL_REFRESH_MS = 6 * 60 * 60 * 1000;

function getPrimaryGuild() {
  const configuredGuildId = DISCORD_GUILD_ID || sync.config?.guildId || '';
  if (configuredGuildId) return client.guilds.cache.get(configuredGuildId) || null;
  return client.guilds.cache.first() || null;
}

// The bot cannot act (delete/timeout/kick, assign reward roles) without these
// guild permissions — surface gaps loudly instead of failing silently.
const REQUIRED_GUILD_PERMISSIONS = ['ManageMessages', 'ModerateMembers', 'ManageRoles', 'SendMessages', 'EmbedLinks'];
let lastPermissionGaps = [];

function auditGuildPermissions(guild) {
  const perms = guild?.members?.me?.permissions;
  if (!perms || typeof perms.has !== 'function') return lastPermissionGaps;
  const missing = [];
  for (const permission of REQUIRED_GUILD_PERMISSIONS) {
    try {
      if (!perms.has(permission)) missing.push(permission);
    } catch {
      // Custom/mocked permission objects may not support every flag.
    }
  }
  if (missing.join(',') !== lastPermissionGaps.join(',')) {
    if (missing.length) {
      console.warn(`[APEX Bot] ⚠️ Missing guild permissions: ${missing.join(', ')} — automod deletes/timeouts, honeypot actions, and level role rewards will fail until granted (Server Settings → Roles → bot role → Permissions).`);
    } else {
      console.log('[APEX Bot] Guild permission audit clean: all key permissions present.');
    }
    lastPermissionGaps = missing;
  }
  return missing;
}

let voiceTickTimer = null;
let voiceIntervalTimer = null;

async function runVoiceTick() {
  if (!client.isReady()) return;
  const guild = getPrimaryGuild();
  if (!guild) return;
  if (!levelingHandler.loaded) await levelingHandler.load(guild.id);
  await levelingHandler.tickVoice(guild, sync.config, client);
}

function scheduleVoiceTick() {
  if (voiceTickTimer) return;
  voiceTickTimer = setTimeout(() => {
    voiceTickTimer = null;
    runVoiceTick().catch((err) => console.warn('[APEX Bot] Voice XP tick error:', err.message));
  }, 5_000);
  voiceTickTimer.unref?.();
}

async function refreshAutoEmbedMessages() {
  const guild = getPrimaryGuild();
  if (!guild || !client.isReady()) return;
  const context = buildEmbedContext({
    guild,
    memberCount: memberCounter.getCount(guild.id) ?? countHumans(guild.members?.cache),
    sync,
    leveling: levelingHandler,
    botReady: client.isReady(),
  });
  await updateAutoEmbeds(client, sync.config, context);
}

function configureAutoEmbedTimer() {
  const enabled = sync.config?.enabled !== false && sync.config?.autoEmbeds?.enabled !== false;
  if (!enabled) {
    if (autoEmbedTimer) clearInterval(autoEmbedTimer);
    autoEmbedTimer = null;
    activeAutoEmbedRefreshMs = 0;
    return;
  }
  const seconds = Math.min(3600, Math.max(30, Number(sync.config.autoEmbeds?.refreshSeconds) || 60));
  const intervalMs = seconds * 1000;
  if (intervalMs === activeAutoEmbedRefreshMs) return;
  if (autoEmbedTimer) clearInterval(autoEmbedTimer);
  autoEmbedTimer = setInterval(() => {
    refreshAutoEmbedMessages().catch((error) => console.warn('[APEX Bot] Auto-embed refresh error:', error.message));
  }, intervalMs);
  autoEmbedTimer.unref?.();
  activeAutoEmbedRefreshMs = intervalMs;
}

async function runSyncAndHeartbeat() {
  const syncResult = await sync.syncOnce();
  if (syncResult.configUpdated) {
    const customFaqCount = Array.isArray(sync.config.autoAnswer?.faqRules) ? sync.config.autoAnswer.faqRules.length : 0;
    console.log(`[APEX Bot] Dashboard config synced; auto-answer ${sync.config.autoAnswer?.enabled === false ? 'off' : 'on'}, ${customFaqCount} custom FAQ rules + ${BUILT_IN_PAGE_FAQ_RULES.length} built-in page replies.`);
  } else if (sync.configStatus.error && sync.configStatus.error !== 'not_synced') {
    console.warn(`[APEX Bot] Dashboard config is not synced (${sync.configStatus.error}); check APEX_DB_URL and DISCORD_BOT_SECRET.`);
  }
  if (!client.isReady()) return;
  configureAutoEmbedTimer();

  const guild = getPrimaryGuild();
  if (guild) {
    auditGuildPermissions(guild);
    if (!levelingHandler.loaded) await levelingHandler.load(guild.id);
    if (Date.now() - lastMemberCountRefreshAt >= MEMBER_COUNT_FULL_REFRESH_MS) {
      const count = await memberCounter.refreshGuild(guild, sync.config.memberCountChannelId);
      if (count !== null) lastMemberCountRefreshAt = Date.now();
    }
    await levelingHandler.save();
  }
  await sync.sendHeartbeat(collectGuildMetadata());
}

client.once(Events.ClientReady, async (readyClient) => {
  console.log(`[APEX Bot] Online as ${readyClient.user.tag} (${readyClient.guilds.cache.size} guilds).`);
  try {
    readyClient.user.setPresence({ status: 'online' });
  } catch { /* presence is cosmetic — never block startup */ }
  try {
    await starboardHandler.load();
    await runSyncAndHeartbeat();
    await refreshAutoEmbedMessages();
    const primaryGuild = getPrimaryGuild();
    if (primaryGuild) await levelingHandler.load(primaryGuild.id);
    const primaryGuildId = primaryGuild?.id || '';
    await registerSlashCommands(primaryGuildId);
    const cfg = sync.config || {};
    console.log(`[APEX Bot] Armed features — prefix "${COMMAND_PREFIX}" commands: on · automod: ${cfg.moderation?.enabled !== false ? `on (mild ${cfg.moderation?.mildTimeoutMinutes ?? 0}m / standard ${cfg.moderation?.timeoutMinutes ?? 10}m / severe ${cfg.moderation?.severeTimeoutMinutes ?? 1440}m)` : 'OFF'} · honeypot: ${cfg.honeypot?.enabled && cfg.honeypot.channelId ? `armed in <#${cfg.honeypot.channelId}>` : 'OFF (enable in Admin Panel → Bot Dashboard)'} · leveling: ${cfg.leveling?.enabled !== false ? `${cfg.leveling?.curve || 'linear'} curve, rewards ${(cfg.leveling?.roleRewards || []).length}, reaction XP ${cfg.leveling?.reactionXp?.enabled ? 'on' : 'off'}, voice XP ${cfg.leveling?.voiceXp?.enabled ? 'on' : 'off'}` : 'OFF'} · config sync: ${sync.configStatus.synced ? 'ok' : `FAILED (${sync.configStatus.error})`}`);
    if (!sync.configStatus.synced) {
      console.warn('[APEX Bot] ⚠️ Dashboard config is NOT syncing — automod/honeypot/leveling are running on built-in defaults. Check APEX_DB_URL and DISCORD_BOT_SECRET, then check /health.');
    }
  } catch (error) {
    console.error('[APEX Bot] Startup step failed — continuing with timers:', error.message);
  }
  restorePendingBans({ client }).catch((err) => console.warn('[APEX Bot] Pending-ban restore failed:', err.message));
  initGiveaways({ client, leveling: levelingHandler, logger: console });
  getGiveawayRuntime().logConfig = sync.config || {};
  getGiveawayManager().restore().catch((err) => console.warn('[APEX Bot] Giveaway restore failed:', err.message));
  startStatsCollector({ memberCounter, leveling: levelingHandler, guildId: getPrimaryGuild()?.id || sync.config?.guildId || '', logger: console });
  voiceIntervalTimer = setInterval(() => {
    runVoiceTick().catch((err) => console.warn('[APEX Bot] Voice XP tick error:', err.message));
  }, 30_000);
  voiceIntervalTimer.unref?.();
  syncTimer = setInterval(() => {
    runSyncAndHeartbeat().catch((err) => console.warn('[APEX Bot] Sync tick error:', err.message));
  }, SYNC_INTERVAL_MS);
});

client.on('shardDisconnect', (_event, shardId) => {
  console.warn(`[APEX Bot] Discord Gateway shard ${shardId} disconnected. discord.js will reconnect automatically.`);
});
client.on('shardReconnecting', (shardId) => console.warn(`[APEX Bot] Reconnecting Discord Gateway shard ${shardId}…`));
client.on('shardReady', (shardId) => console.log(`[APEX Bot] Discord Gateway shard ${shardId} is ready.`));
client.on('error', (error) => console.error('[APEX Bot] Discord client error:', error.message));

let gatewayUnavailableSince = 0;
const GATEWAY_RESTART_AFTER_MS = Math.max(120_000, Number(process.env.GATEWAY_RESTART_AFTER_MS) || 600_000);
const gatewayWatchdog = setInterval(() => {
  if (shuttingDown) return;
  if (client.isReady()) {
    gatewayUnavailableSince = 0;
    return;
  }
  if (!gatewayUnavailableSince) gatewayUnavailableSince = Date.now();
  if (Date.now() - gatewayUnavailableSince >= GATEWAY_RESTART_AFTER_MS) {
    console.error(`[APEX Bot] Gateway was not ready for ${Math.round(GATEWAY_RESTART_AFTER_MS / 60_000)} minutes. Exiting so the host supervisor can restart it.`);
    shutdown('gateway_unavailable');
  }
}, 30_000);
gatewayWatchdog.unref?.();

client.on(Events.GuildMemberAdd, (member) => {
  if (sync.config?.guildId && member.guild.id !== sync.config.guildId) return;
  memberCounter.onMemberAdd(member, sync.config.memberCountChannelId);
  levelingHandler.handleMemberJoin(member, sync.config)
    .catch((error) => console.warn('[APEX Bot] Rejoin role-reward check failed:', error.message));
});
client.on(Events.GuildMemberRemove, (member) => {
  if (sync.config?.guildId && member.guild.id !== sync.config.guildId) return;
  memberCounter.onMemberRemove(member, sync.config.memberCountChannelId);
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

    // 3. Built-in W/F/L reactions + configured auto-reactions and threads
    await handleAutoReactions(message, cfg, sync);

    // 4. Persistent XP and unlimited levels, with a per-user anti-spam cooldown
    await levelingHandler.handleMessage(message, cfg, client);

    // 5. Explicit ! prefix commands (kept working alongside slash commands)
    const prefixResult = await handlePrefixCommand(message, { sync, leveling: levelingHandler, client });
    if (prefixResult.handled) return;

    // 6. Deterministic Auto-Answer (Dashboard FAQ + Live apex-db Lookup)
    await autoAnswerHandler.handleMessage(message, cfg, sync, client);
  } catch (err) {
    console.error('[APEX Bot] MessageCreate error:', err.message);
  }
});

async function handleStarboardReaction(reaction, user) {
  try {
    const result = await starboardHandler.handleReaction(reaction, user, sync.config, client);
    if (result.posted && sync.stats) sync.stats.starboardPosts += 1;
  } catch (error) {
    console.error('[APEX Bot] Starboard reaction error:', error.message);
  }
}

client.on(Events.MessageReactionAdd, handleStarboardReaction);
client.on(Events.MessageReactionRemove, handleStarboardReaction);
client.on(Events.MessageReactionAdd, async (reaction, user) => {
  try {
    initGiveaways({ client, leveling: levelingHandler });
    await getGiveawayManager().handleReaction(reaction, user, true);
  } catch { /* giveaway reaction entry is non-critical */ }
});
client.on(Events.MessageReactionRemove, async (reaction, user) => {
  try {
    initGiveaways({ client, leveling: levelingHandler });
    await getGiveawayManager().handleReaction(reaction, user, false);
  } catch { /* giveaway reaction leave is non-critical */ }
});

// Arcane-style reaction XP (reactor, author, or both — dashboard setting).
client.on(Events.MessageReactionAdd, async (reaction, user) => {
  try {
    if (user?.id === client.user?.id) return;
    if (reaction.partial) reaction = await reaction.fetch().catch(() => null);
    if (!reaction?.message) return;
    if (reaction.message.partial) await reaction.message.fetch().catch(() => null);
    const cfg = sync.config;
    if (cfg?.leveling?.reactionXp?.enabled !== true) return;
    if (cfg?.guildId && reaction.message.guild?.id !== cfg.guildId) return;
    await levelingHandler.handleReaction(reaction, user, cfg, client);
  } catch (err) {
    console.error('[APEX Bot] Reaction XP error:', err.message);
  }
});

client.on(Events.VoiceStateUpdate, () => {
  scheduleVoiceTick();
});
client.on(Events.MessageDelete, (message) => {
  starboardHandler.handleMessageDelete(message, client, sync.config)
    .catch((error) => console.warn('[APEX Bot] Starboard delete cleanup error:', error.message));
});

async function dispatchInteraction(interaction) {
  try {
    if (interaction.isButton() && interaction.customId?.startsWith('afford:')) {
      await handleAffordButton(interaction, sync);
      return;
    }
    if (interaction.isButton() && interaction.customId?.startsWith('gw:')) {
      initGiveaways({ client: interaction.client, leveling: levelingHandler });
      await getGiveawayManager().handleButton(interaction);
      return;
    }
    if (interaction.isAutocomplete()) {
      await handleAutocomplete(interaction, sync);
      return;
    }
    if (interaction.isChatInputCommand()) {
      await handleSlashCommand(interaction, sync, levelingHandler);
    }
  } catch (err) {
    console.error('[APEX Bot] Interaction error:', err.message);
    if (interaction.isRepliable() && !interaction.replied && !interaction.deferred) {
      await interaction.reply({ content: 'Something went wrong running that command.', ephemeral: true }).catch(() => {});
    }
  }
}

client.on(Events.InteractionCreate, (interaction) => void dispatchInteraction(interaction));

// Optional lightweight health endpoint for monitoring; see the README for $0.00, no-card hosting constraints.
const healthServer = http.createServer((req, res) => {
  // Discord HTTP interactions endpoint (set as the application's Interactions Endpoint URL).
  if (req.url === '/interactions' && req.method === 'POST') {
    let rejected = false;
    const chunks = [];
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > 1_000_000) {
        rejected = true;
        res.writeHead(413);
        res.end();
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', async () => {
      if (rejected) return;
      try {
        const result = await handleInteractionHttp({
          rawBody: Buffer.concat(chunks).toString('utf8'),
          signature: req.headers['x-signature-ed25519'],
          timestamp: req.headers['x-signature-timestamp'],
          publicKey: process.env.DISCORD_PUBLIC_KEY,
          client,
          dispatch: dispatchInteraction,
        });
        if (result.body === null || result.body === undefined) {
          res.writeHead(result.status);
          res.end();
        } else {
          res.writeHead(result.status, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify(result.body));
        }
      } catch (err) {
        console.error('[APEX Bot] /interactions error:', err.message);
        res.writeHead(500);
        res.end();
      }
    });
    return;
  }
  if (req.url === '/health' || req.url === '/') {
    res.writeHead(client.isReady() ? 200 : 503, { 'Content-Type': 'application/json' });
    const guild = getPrimaryGuild();
    res.end(JSON.stringify({
      ok: client.isReady(),
      ready: client.isReady(),
      humanMembers: guild ? (memberCounter.getCount(guild.id) ?? countHumans(guild.members?.cache)) : 0,
      starboardEnabled: sync.config?.starboard?.enabled !== false,
      levelingEnabled: sync.config?.leveling?.enabled !== false,
      autoEmbedsEnabled: sync.config?.autoEmbeds?.enabled !== false,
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
      honeypotEnabled: Boolean(sync.config.honeypot?.enabled && sync.config.honeypot?.channelId),
      prefixCommand: COMMAND_PREFIX,
      bundleVersion: sync.catalog.version || 0,
      bundleFetchedAt: sync.bundleFetchedAt ? new Date(sync.bundleFetchedAt).toISOString() : null,
      permissionGaps: lastPermissionGaps,
      severityTimeouts: {
        mild: sync.config.moderation?.mildTimeoutMinutes ?? 0,
        standard: sync.config.moderation?.timeoutMinutes ?? 10,
        severe: sync.config.moderation?.severeTimeoutMinutes ?? 1440,
      },
      levelingCurve: sync.config.leveling?.curve || 'linear',
      reactionXpEnabled: sync.config.leveling?.reactionXp?.enabled === true,
      voiceXpEnabled: sync.config.leveling?.voiceXp?.enabled === true,
      roleRewards: Array.isArray(sync.config.leveling?.roleRewards) ? sync.config.leveling.roleRewards.length : 0,
    }));
    return;
  }
  res.writeHead(404);
  res.end('Not found');
});

healthServer.listen(BOT_HEALTH_PORT, '0.0.0.0', () => {
  console.log(`[APEX Bot] Health endpoint listening on 0.0.0.0:${BOT_HEALTH_PORT}/health`);
});

let shuttingDown = false;
function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`[APEX Bot] Shutting down (${signal})...`);
  if (syncTimer) clearInterval(syncTimer);
  if (autoEmbedTimer) clearInterval(autoEmbedTimer);
  if (voiceIntervalTimer) clearInterval(voiceIntervalTimer);
  if (voiceTickTimer) clearTimeout(voiceTickTimer);
  clearInterval(gatewayWatchdog);
  memberCounter.stop();
  const exitCode = ['uncaughtException', 'unhandledRejection', 'gateway_unavailable'].includes(signal) ? 1 : 0;
  const forceExitTimer = setTimeout(() => process.exit(exitCode || 1), 10_000);
  Promise.allSettled([sync.flushLogs(), levelingHandler.save(), starboardHandler.save()]).finally(() => {
    clearTimeout(forceExitTimer);
    healthServer.close();
    client.destroy();
    process.exit(exitCode);
  });
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('uncaughtException', (err) => {
  console.error('[APEX Bot] Uncaught exception, exiting for the host supervisor to restart:', err);
  shutdown('uncaughtException');
});
process.on('unhandledRejection', (err) => {
  console.error('[APEX Bot] Unhandled rejection, exiting for the host supervisor to restart:', err);
  shutdown('unhandledRejection');
});

client.login(DISCORD_TOKEN).catch((err) => {
  console.error('[APEX Bot] Login failed:', err.message);
  process.exit(1);
});
