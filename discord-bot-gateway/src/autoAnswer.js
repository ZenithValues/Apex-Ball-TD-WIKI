import { findCatalogEntry, formatCompactNumber } from './apexSync.js';
import { SlidingWindowLimiter, scrubReply } from './safety.js';

const QUESTION_CUE_RE = /(\?|\b(how|what|whats|what's|where|when|why|worth|value|val|price|cost|demand|scarcity|trend|passive|ability|synergy|stats|dps|upgrade|upgrades|obtain|get|drop|crate|wiki|link)\b)/i;

const VALUE_INTENT_RE = /\b(value|val|worth|price|cost|gems?|coins?|demand|scarcity|trend|overpay|underpay)\b/i;
const WIKI_INTENT_RE = /\b(stats?|dps|range|cooldown|passive|ability|synergy|upgrade|upgrades|obtain|drop|crate|rarity|description|info|wiki)\b/i;

function extractCandidatePhrase(content) {
  let text = String(content || '').trim();
  // Strip bot mention or common question prefixes cleanly
  text = text
    .replace(/<@!?\d+>/g, ' ')
    .replace(/[?!.,]+$/g, ' ')
    .replace(/^(?:hey\s+bot|bot|yo|quick\s+question|question)\s*[:,]?\s*/i, '')
    .replace(/^(?:can\s+(?:someone|anyone|you)\s+(?:tell\s+me\s+)?)?(?:what(?:'s|\s+is|\s+are)?\s+(?:the\s+)?)/i, '')
    .replace(/^(?:how\s+much\s+(?:is|does|are)\s+(?:a|an|the)?\s*)/i, '')
    .replace(/^(?:where\s+(?:do\s+i|to|can\s+i)\s+(?:get|find|obtain)\s+(?:a|an|the)?\s*)/i, '')
    .replace(/\b(?:worth|value|val|price|cost|demand|scarcity|trend|stats?|dps|passive|ability|synergy|upgrades?|rarity|wiki|obtain|info|in\s+apex|please|pls|rn|right\s+now)\b/gi, ' ')
    .replace(/\b(?:is|are|and|or|of|for|from|to|with|about|tell|me|a|an|the|does|do|get)\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return text;
}

export function matchFaqRule(content, faqRules = []) {
  const lower = String(content || '').toLowerCase().trim();
  if (!lower || !Array.isArray(faqRules)) return null;

  for (const rule of faqRules) {
    if (!rule || rule.enabled === false) continue;
    const keywords = Array.isArray(rule.triggerKeywords)
      ? rule.triggerKeywords.map((k) => String(k || '').trim().toLowerCase()).filter(Boolean)
      : [];
    if (!keywords.length || !rule.answer) continue;

    const mode = rule.matchMode || 'any';
    let matched = false;
    if (mode === 'exact') {
      matched = keywords.some((kw) => lower === kw);
    } else if (mode === 'all') {
      matched = keywords.every((kw) => lower.includes(kw));
    } else {
      matched = keywords.some((kw) => lower.includes(kw));
    }
    if (matched) return rule;
  }
  return null;
}

export function buildValueEmbed(entry, siteBaseUrl) {
  const val = entry.value || {};
  const minVal = formatCompactNumber(val.baseValue ?? val.base_value);
  const maxVal = val.baseValueMax ?? val.base_value_max;
  const valStr = maxVal !== null && maxVal !== undefined && String(maxVal) !== '' && formatCompactNumber(maxVal) !== minVal
    ? `${minVal} – ${formatCompactNumber(maxVal)}`
    : minVal;
  const gemsMin = formatCompactNumber(val.gems);
  const coinsMin = formatCompactNumber(val.coins);

  const fields = [
    { name: 'Trade Value', value: valStr, inline: true },
    { name: 'Gems / Coins', value: `${gemsMin} Gems · ${coinsMin} Coins`, inline: true },
    { name: 'Demand / Scarcity', value: `${scrubReply(val.demand || 'Unknown', 40)} · ${scrubReply(val.scarcity || 'Unknown', 40)}`, inline: true },
    { name: 'Trend', value: scrubReply(val.trend || 'stable', 30), inline: true },
  ];
  if (val.getsOverpays) fields.push({ name: 'Market Note', value: 'Receives Overpays', inline: true });
  else if (val.getsUnderpays) fields.push({ name: 'Market Note', value: 'Receives Underpays', inline: true });

  const embed = {
    title: `💎 ${scrubReply(entry.name, 100)}${entry.rarity ? ` (${scrubReply(entry.rarity, 40)})` : ''}`,
    url: `${siteBaseUrl}/values/${encodeURIComponent(entry.slug)}`,
    color: 0x38bdf8,
    fields,
    footer: { text: 'Live APEX Value Database · Zero Guesswork' },
  };
  if (val.notes) embed.description = scrubReply(val.notes, 350);
  const img = entry.wiki?.imageUrl || entry.wiki?.image_url;
  if (typeof img === 'string' && /^https:\/\//i.test(img)) embed.thumbnail = { url: img };
  return embed;
}

export function buildWikiEmbed(entry, siteBaseUrl) {
  const w = entry.wiki || entry.extra || {};
  const fields = [];
  if (entry.rarity) fields.push({ name: 'Rarity', value: scrubReply(entry.rarity, 40), inline: true });
  if (entry.type || w.raw_type) fields.push({ name: 'Role / Type', value: scrubReply(w.raw_type || entry.type, 50), inline: true });
  if (w.placement_limit) fields.push({ name: 'Placement Limit', value: scrubReply(w.placement_limit, 24), inline: true });
  if (w.total_cost) fields.push({ name: 'Total Cost', value: scrubReply(w.total_cost, 32), inline: true });
  if (Array.isArray(w.obtain) && w.obtain.length) {
    fields.push({ name: 'How to Obtain', value: scrubReply(w.obtain.join(', '), 240), inline: false });
  }
  if (w.passive) fields.push({ name: 'Passive', value: scrubReply(typeof w.passive === 'string' ? w.passive : JSON.stringify(w.passive), 320) });
  if (w.ability) fields.push({ name: 'Ability', value: scrubReply(typeof w.ability === 'string' ? w.ability : JSON.stringify(w.ability), 320) });
  if (w.synergy) fields.push({ name: 'Synergy', value: scrubReply(typeof w.synergy === 'string' ? w.synergy : JSON.stringify(w.synergy), 320) });
  if (w.min_max_stats && typeof w.min_max_stats === 'object') {
    const statLines = Object.entries(w.min_max_stats).slice(0, 6).map(([k, v]) => `**${scrubReply(k, 30)}:** ${scrubReply(v, 50)}`);
    if (statLines.length) fields.push({ name: 'Base → Max Stats', value: statLines.join('\n') });
  }
  if (Array.isArray(w.upgrades) && w.upgrades.length) {
    const maxUp = w.upgrades[w.upgrades.length - 1];
    const dpsVal = maxUp?.dps && typeof maxUp.dps === 'object' ? Object.values(maxUp.dps).join(', ') : '';
    fields.push({ name: 'Upgrades', value: `${w.upgrades.length} levels${dpsVal ? ` · Max DPS: ${scrubReply(dpsVal, 60)}` : ''}`, inline: true });
  }

  const routePrefix = entry.kind === 'map' ? '/wiki/maps' : (entry.kind === 'crate' || entry.kind === 'material' || entry.kind === 'item') ? `/wiki/items/${encodeURIComponent(entry.slug)}` : `/wiki/units/${encodeURIComponent(entry.slug)}`;
  const embed = {
    title: `📖 ${scrubReply(entry.name, 100)}`,
    url: `${siteBaseUrl}${routePrefix}`,
    description: w.description ? scrubReply(w.description, 400) : undefined,
    color: 0x818cf8,
    fields: fields.slice(0, 10),
    footer: { text: 'Live APEX WIKI Database · Zero Guesswork' },
  };
  const img = w.imageUrl || w.image_url;
  if (typeof img === 'string' && /^https:\/\//i.test(img)) embed.thumbnail = { url: img };
  return embed;
}

export class AutoAnswerHandler {
  constructor() {
    this.cooldowns = new SlidingWindowLimiter(5000);
  }

  findReply(message, config, sync, clientUserId = '', now = Date.now()) {
    const aa = config?.autoAnswer;
    if (config?.enabled === false || !aa?.enabled) return null;
    if (message?.author?.bot || message?.author?.system) return null;

    const channelId = String(message?.channelId || '');
    if (Array.isArray(aa.ignoredChannelIds) && aa.ignoredChannelIds.includes(channelId)) return null;
    if (Array.isArray(aa.allowedChannelIds) && aa.allowedChannelIds.length > 0 && !aa.allowedChannelIds.includes(channelId)) {
      return null;
    }

    const content = String(message?.content || '').trim();
    if (!content || content.length < 3) return null;

    const botMentioned = Boolean(clientUserId && message?.mentions?.users?.has?.(clientUserId));
    const cooldownMs = Math.min(300, Math.max(3, Number(aa.cooldownSeconds) || 10)) * 1000;
    const cooldownKey = `aa:${channelId}:${message.author?.id || 'anon'}`;
    if (!botMentioned && this.cooldowns.isCoolingDown(cooldownKey, cooldownMs, now)) {
      return null;
    }

    // 1. Admin-managed deterministic FAQ rules
    const faq = matchFaqRule(content, aa.faqRules);
    if (faq) {
      this.cooldowns.setCooldown(cooldownKey, cooldownMs, now);
      const siteBase = sync?.siteBaseUrl || 'https://apexballvalueswiki.github.io';
      const url = faq.linkPath ? `${siteBase}${faq.linkPath}` : undefined;
      return {
        source: 'faq',
        title: scrubReply(faq.title, 80),
        embeds: [{
          title: `💬 ${scrubReply(faq.title, 100)}`,
          description: scrubReply(faq.answer, 1500),
          url,
          color: 0x34d399,
          footer: { text: 'APEX Official FAQ · Verified Answer' },
        }],
      };
    }

    // Require either a question cue or direct @bot mention before querying catalog in public chat
    if (aa.replyOnQuestionOnly !== false && !botMentioned && !QUESTION_CUE_RE.test(content)) {
      return null;
    }

    const candidate = extractCandidatePhrase(content);
    if (!candidate || candidate.length < 2) return null;

    const entry = findCatalogEntry(sync?.catalog, candidate);
    if (!entry) return null;

    const siteBase = sync?.siteBaseUrl || 'https://apexballvalueswiki.github.io';
    const wantsWiki = WIKI_INTENT_RE.test(content);
    const wantsValue = VALUE_INTENT_RE.test(content);

    const embeds = [];
    if (wantsWiki && !wantsValue && aa.allowWikiQueries !== false && (entry.wiki || entry.extra)) {
      embeds.push(buildWikiEmbed(entry, siteBase));
    } else if (aa.allowValueQueries !== false && entry.value) {
      embeds.push(buildValueEmbed(entry, siteBase));
      if (wantsWiki && aa.allowWikiQueries !== false && (entry.wiki || entry.extra)) {
        embeds.push(buildWikiEmbed(entry, siteBase));
      }
    } else if (aa.allowWikiQueries !== false && (entry.wiki || entry.extra)) {
      embeds.push(buildWikiEmbed(entry, siteBase));
    }

    if (!embeds.length) return null;
    this.cooldowns.setCooldown(cooldownKey, cooldownMs, now);
    return {
      source: 'apex-db',
      entrySlug: entry.slug,
      embeds,
    };
  }

  async handleMessage(message, config, sync, client, now = Date.now()) {
    const match = this.findReply(message, config, sync, client?.user?.id || '', now);
    if (!match) return { answered: false };

    if (typeof message.reply === 'function') {
      await message.reply({
        embeds: match.embeds,
        allowedMentions: { parse: [], repliedUser: true },
      });
    }

    if (sync?.stats) sync.stats.answersSent += 1;
    if (typeof sync?.queueLog === 'function') {
      sync.queueLog({
        level: 'answer',
        category: match.source,
        userId: String(message.author?.id || ''),
        userTag: scrubReply(message.author?.tag || message.author?.username || '', 64),
        channelId: String(message.channelId || ''),
        channelName: scrubReply(message.channel?.name || '', 64),
        action: match.source === 'faq' ? `FAQ: ${match.title}` : `DB: ${match.entrySlug}`,
        detail: scrubReply(message.content || '', 160),
      });
    }

    return { answered: true, source: match.source, entrySlug: match.entrySlug };
  }
}
