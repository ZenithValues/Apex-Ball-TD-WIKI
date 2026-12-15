import { UNIT_RARITIES } from '../data/taxonomy';
import { WIKI_ITEM_SECTIONS } from './wikiSections';
import { encodeRouteParam } from '../utils/routeParams';

export const TOP_NAV_LINKS = [
  {
    to: '/wiki',
    label: 'Wiki',
    // Rendered uppercase by .nav-trigger-label; the source stays sentence
    // case so screen readers say the word (copy conventions rule 3).
    children: [
      { to: '/wiki', label: 'Wiki hub', desc: 'Overview & all rarity tiers', icon: 'hub' },
      { to: '/wiki/units/search', label: 'Search Units', desc: 'Find any unit across all rarities', icon: 'search' },
      { to: '/wiki/compare', label: 'Unit Comparison', desc: 'Side-by-side stat cards & ladders', icon: 'compare' },
    ],
  },
  {
    to: '/values',
    label: 'Values',
    matchPaths: ['/values'],
    children: [
      { to: '/values', label: 'Values Hub', desc: 'Overview & all rarity tiers', icon: 'hub' },
      { to: '/values/units/search', label: 'Search Unit Values', desc: 'Find any unit estimate & demand', icon: 'search' },
      { to: '/values/calculator', label: 'Trade Calculator', desc: 'Compare values on both sides', icon: 'calculator' },
      { to: '/values/ratio', label: 'Coin–Gem Ratio', desc: 'Convert coins and gems', icon: 'calculator' },
      { to: '/values/afford', label: 'What Can I Afford?', desc: 'Reverse budget unit finder', icon: 'afford' },
    ],
  },
  {
    to: '/minigames',
    label: 'Minigames & awards',
    matchPaths: ['/minigames', '/achievements'],
    children: [
      { to: '/minigames', label: 'All Minigames', desc: 'Daily puzzles & Arcade hub', icon: 'minigames' },
      { to: '/achievements', label: 'Achievements', desc: 'Trophies, streaks & theme rewards', icon: 'achievements' },
    ],
  },
  {
    to: '/theme-editor',
    label: 'Theme',
    children: [
      { to: '/theme-editor?tab=shop', label: 'Rewards Shop', desc: 'Spend tips on themes, effects & finishes', icon: 'rewards' },
      { to: '/theme-editor', label: 'Theme Studio', desc: 'Full appearance customizer', icon: 'studio' },
      { to: '/theme-editor?tab=colors', label: 'Colors & Palette', desc: 'Presets, accents & harmony', icon: 'colors' },
      { to: '/theme-editor?tab=surfaces', label: 'Surfaces & Chrome', desc: 'Top bar style, glass & radii', icon: 'surfaces' },
      { to: '/theme-editor?tab=motion', label: 'Motion & FX', desc: '3D scenes, glow & cursor aura', icon: 'motion' },
      { to: '/theme-editor?tab=access', label: 'Accessibility', desc: 'Contrast, font size & colorblind', icon: 'access' },
      { to: '/theme-editor?tab=advanced', label: 'Rewards & FX', desc: 'Unlocked achievement themes', icon: 'rewards' },
      { to: '/theme-editor?tab=vault', label: 'Vault & Share', desc: 'Save, export & import themes', icon: 'vault' },
    ],
  },
];

export const ADMIN_TOP_NAV = {
  to: '/admin',
  label: 'ADMIN',
  children: [
    { to: '/admin', label: 'Dashboard', desc: 'Overview, publish queue & status', icon: 'dashboard' },
    { to: '/admin?view=values&tool=values', label: 'Values Editor', desc: 'Manage unit & item trade values', icon: 'edit-values' },
    { to: '/admin?view=wiki&tool=units', label: 'WIKI Editor', desc: 'Manage units, crates & items', icon: 'edit-wiki' },
    { to: '/admin?view=logs', label: 'Logs & Info', desc: 'Audit history & contributions', icon: 'logs' },
    { to: '/admin?view=bugs', label: 'Bug Reports', desc: 'Review community bug reports', icon: 'bugs' },
    { to: '/admin?view=announcements', label: 'Announcements', desc: 'Site-wide banners & notices', icon: 'announcements' },
  ],
};

export const MOBILE_NAV_LINKS = [
  { to: '/wiki', label: 'Wiki', icon: '📖' },
  { to: '/values', label: 'Values', icon: '💰' },
  { to: '/values/calculator', label: 'Calc', icon: '🧮' },
  { to: '/minigames', label: 'Games', icon: '🎮' },
  { to: '/achievements', label: 'Awards', icon: '🏆' },
  { to: '/theme-editor', label: 'Theme', icon: '🎨' },
];

export const SHORTCUT_ROUTES = {
  w: '/wiki',
  v: '/values',
  c: '/values/calculator',
  b: '/minigames',
  t: '/theme-editor',
};

// Kept as metadata exports only; sidebars were retired in favor of Top Bar navigation.
// Tiers the operator asked to hide from the top-bar Wiki/Values menus. The
// routes still exist (unit pages link to them), they are just not advertised.
export const HIDDEN_TIER_ROWS = Object.freeze(['Omegas', 'Secrets']);

export const WIKI_NAV = [
  {
    label: 'Units',
    base: '/wiki/units',
    searchPath: '/wiki/units/search',
    children: UNIT_RARITIES.filter((r) => !HIDDEN_TIER_ROWS.includes(r)).map((r) => ({ label: r, path: `/wiki/units/${encodeRouteParam(r)}` })),
  },
  { label: 'Unit Comparison', base: '/wiki/compare', path: '/wiki/compare' },
  {
    label: 'Items & Gear',
    base: '/wiki/items',
    children: WIKI_ITEM_SECTIONS.map((section) => ({ label: section.label, path: `/wiki/${section.path}` })),
  },
];

export const VALUES_NAV = [
  {
    label: 'Units',
    base: '/values/units',
    searchPath: '/values/units/search',
    children: UNIT_RARITIES.filter((r) => !HIDDEN_TIER_ROWS.includes(r)).map((r) => ({ label: r, path: `/values/units/${encodeRouteParam(r)}` })),
  },
  { label: 'Trade Calculator', base: '/values/calculator', path: '/values/calculator' },
  { label: 'What Can I Afford?', base: '/values/afford', path: '/values/afford' },
];
