import { UNIT_RARITIES, SKIN_CATEGORIES } from '../data/taxonomy';
import { WIKI_ITEM_SECTIONS } from './wikiSections';
import { encodeRouteParam } from '../utils/routeParams';

export const TOP_NAV_LINKS = [
  {
    to: '/wiki',
    label: 'WIKI',
    children: [
      { to: '/wiki/units/Normie', label: 'Units', desc: 'Stats, upgrades & rarity tiers' },
      { to: '/wiki/artifacts', label: 'Items & Gear', desc: 'Artifacts, gamepasses, materials & crates' },
      { to: '/wiki/skins/Normie', label: 'Skins', desc: 'Cosmetic skins & unlock crates' },
      { to: '/wiki/maps', label: 'Maps', desc: 'Stages, difficulty tiers & drops' },
      { to: '/wiki/traits', label: 'Reforges', desc: 'Unit reforges & bonus effects' },
      { to: '/wiki/compare', label: 'Unit Comparison', desc: 'Side-by-side stat cards & ladders' },
    ],
  },
  {
    to: '/values',
    label: 'VALUES',
    matchPaths: ['/values'],
    children: [
      { to: '/values/units/Normie', label: 'Units', desc: 'Market estimates, demand & scarcity' },
      { to: '/values/calculator', label: 'Trade Calculator', desc: 'Compare values on both sides' },
      { to: '/values/afford', label: 'What Can I Afford?', desc: 'Reverse budget unit finder' },
      { to: '/values/artifacts', label: 'Items & Gear', desc: 'Values for artifacts, passes & crates' },
    ],
  },
  {
    to: '/minigames',
    label: 'MINIGAMES & AWARDS',
    matchPaths: ['/minigames', '/achievements'],
    children: [
      { to: '/minigames', label: 'All Minigames', desc: 'Daily puzzles & Arcade hub' },
      { to: '/minigames/ball-knowledge', label: 'Ball Knowledge', desc: 'Guess the unit from upgrade clues' },
      { to: '/minigames/ballonomics', label: 'Ballonomics', desc: 'Higher or lower trade value challenge' },
      { to: '/minigames/balling', label: 'Balling', desc: 'Identify the pixelated unit icon' },
      { to: '/achievements', label: 'Achievements', desc: 'Trophies, streaks & theme rewards' },
    ],
  },
  {
    to: '/theme-editor',
    label: 'THEME',
    children: [
      { to: '/theme-editor', label: 'Theme Studio', desc: 'Full appearance customizer' },
      { to: '/theme-editor?tab=colors', label: 'Colors & Palette', desc: 'Presets, accents & harmony' },
      { to: '/theme-editor?tab=surfaces', label: 'Surfaces & Chrome', desc: 'Top bar style, glass & radii' },
      { to: '/theme-editor?tab=motion', label: 'Motion & FX', desc: '3D scenes, glow & cursor aura' },
      { to: '/theme-editor?tab=access', label: 'Accessibility', desc: 'Contrast, font size & colorblind' },
      { to: '/theme-editor?tab=advanced', label: 'Rewards & FX', desc: 'Unlocked achievement themes' },
      { to: '/theme-editor?tab=vault', label: 'Vault & Share', desc: 'Save, export & import themes' },
    ],
  },
];

export const ADMIN_TOP_NAV = {
  to: '/admin',
  label: 'ADMIN',
  children: [
    { to: '/admin', label: 'Dashboard', desc: 'Overview, publish queue & status' },
    { to: '/admin?view=values&tool=values', label: 'Values Editor', desc: 'Manage unit & item trade values' },
    { to: '/admin?view=wiki&tool=units', label: 'WIKI Editor', desc: 'Units, maps, skins, items & reforges' },
    { to: '/admin?view=logs', label: 'Logs & Info', desc: 'Audit history & contributions' },
    { to: '/admin?view=bugs', label: 'Bug Reports', desc: 'Review community bug reports' },
    { to: '/admin?view=announcements', label: 'Announcements', desc: 'Site-wide banners & notices' },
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

// SITE NAVIGATION TREE (Left sidebar inside section pages)
export const WIKI_NAV = [
  {
    label: 'Units',
    base: '/wiki/units',
    searchPath: '/wiki/units/search',
    children: UNIT_RARITIES.map((r) => ({ label: r, path: `/wiki/units/${encodeRouteParam(r)}` })),
  },
  { label: 'Unit Comparison', base: '/wiki/compare', path: '/wiki/compare' },
  {
    label: 'Items & Gear',
    base: '/wiki/items',
    children: [
      ...WIKI_ITEM_SECTIONS.map((section) => ({ label: section.label, path: `/wiki/${section.path}` })),
    ],
  },
  {
    label: 'Skins',
    base: '/wiki/skins',
    children: SKIN_CATEGORIES.map((c) => ({ label: c, path: `/wiki/skins/${encodeRouteParam(c)}` })),
  },
  { label: 'Maps', base: '/wiki/maps', path: '/wiki/maps' },
  { label: 'Reforges', base: '/wiki/traits', path: '/wiki/traits' },
];

export const VALUES_NAV = [
  {
    label: 'Units',
    base: '/values/units',
    searchPath: '/values/units/search',
    children: UNIT_RARITIES.map((r) => ({ label: r, path: `/values/units/${encodeRouteParam(r)}` })),
  },
  {
    label: 'Items & Gear',
    base: '/values/items',
    children: [
      { label: 'Artifacts', path: '/values/artifacts' },
      { label: 'Gamepasses', path: '/values/gamepasses' },
      { label: 'Materials', path: '/values/materials' },
      { label: 'Crates', path: '/values/crates' },
      { label: 'Items', path: '/values/items' },
    ],
  },
  { label: 'Trade Calculator', base: '/values/calculator', path: '/values/calculator' },
  { label: 'What Can I Afford?', base: '/values/afford', path: '/values/afford' },
];
