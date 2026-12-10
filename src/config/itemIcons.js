/**
 * itemIcons.js, ONE icon per non-unit entity type.
 *
 * Operator (rev 8): "add icons to the other things like artifacts, gamepasses,
 * etc…". Every place that lists a non-unit type (WIKI browse tiles, section
 * headers, the Values → items pages, the admin category tabs and the Ctrl-K
 * search) reads this map, so a gamepass looks the same everywhere.
 *
 * Keys are lower-case and singular; `itemIconFor()` accepts plurals, the
 * human label ("Gamepasses") and the admin group name ("Key", "Crate").
 */

// Rendered as icons, not emoji: an emoji here inherits the OS emoji font, so
// the same artifact looked like four different glyphs across platforms and
// never matched the CoolIcon line set used everywhere else.
export const ITEM_TYPE_ICONS = {
  artifact: 'key',
  key: 'key',
  gamepass: 'ticket',
  crate: 'box',
  material: 'stone',
  currency: 'gem',
  item: 'bag',
  skin: 'palette',
  map: 'map',
  trait: 'dna',
  unit: 'ball',
};

const ALIASES = {
  artifacts: 'artifact',
  keys: 'key',
  gamepasses: 'gamepass',
  crates: 'crate',
  materials: 'material',
  currencies: 'currency',
  items: 'item',
  skins: 'skin',
  maps: 'map',
  traits: 'trait',
  units: 'unit',
};

export function itemIconFor(key, fallback = '•') {
  const raw = String(key || '').trim().toLowerCase();
  if (!raw) return fallback;
  const singular = ALIASES[raw] || raw.replace(/s$/, '');
  return ITEM_TYPE_ICONS[raw] || ITEM_TYPE_ICONS[singular] || fallback;
}
