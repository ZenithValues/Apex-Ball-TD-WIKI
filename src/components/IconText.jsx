import CoolIcon from './CoolIcon';

// Legacy labels and content data use emoji as icons. Render those symbols with
// the site's single icon family without changing the underlying data keys.
const ICON_NAMES = {
  '💎': 'gem', '💰': 'bag', '🪙': 'diamond', '💵': 'bag', '💸': 'bag',
  '📖': 'book-open', '📚': 'book-open', '📕': 'book-open', '📗': 'book-open',
  '🔍': 'search', '🔎': 'search', '🔗': 'link', '🖇': 'link',
  '🎮': 'dice', '🎲': 'dice', '🎯': 'target', '🏆': 'target', '🥇': 'target', '⭐': 'sparkles', '🌟': 'sparkles', '✨': 'sparkles',
  '🎨': 'palette', '🖌': 'palette', '🖼': 'box', '💾': 'save', '📁': 'box', '📂': 'box', '📦': 'box', '🗃': 'box',
  '🛍': 'bag', '🛒': 'bag', '🎁': 'box', '🔒': 'key', '🔓': 'key', '🔑': 'key',
  '⚙': 'activity', '⚡': 'bolt', '🔥': 'bolt', '💡': 'bulb', '🧠': 'bulb',
  '⚠': 'warning', '🚨': 'warning', '❗': 'warning', '❌': 'close', '✅': 'check', '✔': 'check',
  '📊': 'activity', '📈': 'activity', '📉': 'activity', '🔄': 'refresh', '🔁': 'refresh',
  '🗑': 'trash', '📝': 'book-open', '📋': 'book-open', '📄': 'book-open',
  '🗺': 'map', '📍': 'map', '🧬': 'dna', '🧪': 'stone', '🪨': 'stone',
  '👥': 'users', '👤': 'users', '🧑': 'users', '👑': 'sparkles', '🛡': 'warning',
  '⏱': 'activity', '⏰': 'activity', '🔔': 'bulb', '📣': 'activity', '📢': 'activity',
  '⬇': 'arrow-left', '⬆': 'arrow-right', '↩': 'arrow-left', '↪': 'arrow-right',
  '🚀': 'rocket', '🔧': 'activity', '🔨': 'activity', '🎟': 'ticket',
};
const PICTOGRAPH = /\p{Extended_Pictographic}(?:\uFE0F|\uFE0E)?(?:\u200D\p{Extended_Pictographic}(?:\uFE0F|\uFE0E)?)*|[\u{1F1E6}-\u{1F1FF}]{2}/gu;

/** Render legacy pictographs as Coolicons, preserving regular text and nodes. */
export function iconText(value) {
  if (typeof value !== 'string') return value;
  PICTOGRAPH.lastIndex = 0;
  if (!PICTOGRAPH.test(value)) return value;
  PICTOGRAPH.lastIndex = 0;
  const result = []; let start = 0; let match;
  while ((match = PICTOGRAPH.exec(value))) {
    if (match.index > start) result.push(value.slice(start, match.index));
    const symbol = match[0].replace(/[\uFE0E\uFE0F]/g, '');
    result.push(<CoolIcon key={`i${match.index}`} name={ICON_NAMES[symbol] || ICON_NAMES[[...symbol][0]] || 'sparkles'} size={15} className="text-icon" />);
    start = match.index + match[0].length;
  }
  if (start < value.length) result.push(value.slice(start));
  return result;
}
