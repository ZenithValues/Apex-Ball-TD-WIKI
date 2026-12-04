import { isValidSnowflake, scrubReply } from './safety.js';

export async function handleAutoReactions(message, config, sync) {
  const ar = config?.autoReact;
  if (config?.enabled === false || !ar?.enabled) return { reacted: false };
  if (message?.author?.bot || message?.author?.system) return { reacted: false };

  const rules = Array.isArray(ar.rules) ? ar.rules : [];
  if (!rules.length) return { reacted: false };

  const channelId = String(message.channelId || '');
  const contentLower = String(message.content || '').toLowerCase();
  let totalAdded = 0;
  let threadCreated = false;

  for (const rule of rules) {
    if (!rule || rule.enabled === false) continue;
    if (!isValidSnowflake(rule.channelId) || String(rule.channelId) !== channelId) continue;
    if (rule.keywordFilter && !contentLower.includes(String(rule.keywordFilter).toLowerCase())) continue;

    const emojis = Array.isArray(rule.emojis) ? rule.emojis.slice(0, 8) : [];
    for (const emoji of emojis) {
      if (typeof message.react === 'function') {
        try {
          await message.react(emoji);
          totalAdded += 1;
          if (sync?.stats) sync.stats.reactionsAdded += 1;
        } catch {
          // Skip invalid or missing custom emoji without breaking remaining reactions
        }
      }
    }

    if (rule.createThread && !threadCreated && typeof message.startThread === 'function') {
      const prefix = scrubReply(rule.threadNamePrefix || 'Discussion', 40);
      const snippet = scrubReply(message.content || message.author?.username || 'Thread', 45);
      const threadName = `${prefix}: ${snippet}`.slice(0, 95);
      try {
        await message.startThread({ name: threadName, autoArchiveDuration: 1440 });
        threadCreated = true;
      } catch {
        // Channel might not support threads or bot lacks permission
      }
    }
  }

  return { reacted: totalAdded > 0, totalAdded, threadCreated };
}
