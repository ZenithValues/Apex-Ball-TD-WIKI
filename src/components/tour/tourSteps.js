import { ALL_UNITS } from '../../data/units';

// ============================================================================
// QUICK START TOUR DATA
//
// The tour walks real pages, so the step list lives here, away from the player
// component: it is plain data plus the path helpers, and the regression test
// imports it without needing a DOM.
//
// `path` supports `:rarity` / `:slug` placeholders, filled by `tourParams()`
// with a unit that really exists (so a step never lands on a 404). Every
// `targets` entry is a CSS fallback chain ending in `[data-tour-anchor]`, the
// global anchor <TourAnchor> renders, so a redesign can never break the tour.
// ============================================================================

// Pick a unit that definitely exists for the ":rarity/:slug" steps. Normie is
// the first tier of every build, so this is stable even if data shifts.
const SAMPLE_UNIT = (() => {
  const normie = ALL_UNITS.find((unit) => unit.rarity === 'Normie' && !unit.shiny);
  const any = normie || ALL_UNITS[0];
  return { rarity: any?.rarity || 'Normie', slug: any?.slug || 'ball' };
})();

function tourParams() {
  return SAMPLE_UNIT;
}

/** Resolve a step's `path` template into a real URL. */
export function tourPath(step) {
  if (!step?.path) return '/';
  return step.path
    .replace(':rarity', encodeURIComponent(tourParams().rarity))
    .replace(':slug', encodeURIComponent(tourParams().slug));
}

/** Is the router already showing the page this step belongs to? */
/**
 * Which step belongs to a URL? The most specific path wins, so opening the
 * guide on /wiki/units/search picks the search step rather than the /wiki hub
 * (whose target does not exist there). Ties keep the earliest step, so landing
 * on "/" still starts at the welcome card.
 */
export function stepIndexForPath(pathname, search = '') {
  let best = -1;
  let bestScore = -1;
  const params = new URLSearchParams(search || '');
  TOUR_STEPS.forEach((item, index) => {
    if (!isOnStep(pathname, item)) return;
    const [rawPath, rawQuery] = tourPath(item).split('?');
    let score = rawPath.length * 100;
    // A step that asks for a query flag (?tab=shop) only matches when the URL
    // actually carries it, and beats the plain page step when it does.
    if (rawQuery) {
      const wanted = new URLSearchParams(rawQuery);
      let hits = 0;
      wanted.forEach((value, key) => {
        if (params.get(key) === value) hits += 1;
      });
      if (hits !== [...wanted.keys()].length) score -= 100000;
      else score += 1000 * hits;
    }
    if (score > bestScore) {
      best = index;
      bestScore = score;
    }
  });
  return best;
}

export function isOnStep(pathname, step) {
  const target = tourPath(step).split('?')[0];
  if (target === '/') return pathname === '/';
  return pathname === target || pathname.startsWith(`${target}/`);
}


// ============================================================================
// QUICK START, a guided walkthrough of every relevant page.
//
// Each step names the page it belongs to, and moving to a step navigates there,
// so the spotlight lands on that page's real surface. Kept to one step per idea:
// earlier versions had a card for every sub-page and every minigame, which is a
// walkthrough nobody finishes. Chapters exist so the card can say where you are
// without a 13-dot row.
//
// `path` supports `:rarity` / `:slug` placeholders, filled by `tourParams()`
// with a unit that really exists (so the step never lands on a 404). Every
// `targets` entry is a plain CSS fallback chain; the LAST entry of every chain
// is `[data-tour-anchor]`, the global strip <TourAnchor> renders, so a page
// redesign can never leave the spotlight with nothing to point at.
// ============================================================================

export const TOUR_STEPS = [
  {
    id: 'home',
    chapter: 'Start',
    path: '/',
    title: "Yo. I'm Brain Ball.",
    body: "I'll walk you through the pages people actually use. Skip whenever.",
    targets: null,
  },
  {
    id: 'search',
    chapter: 'Start',
    path: '/search',
    title: 'Search finds everything',
    body: 'Units, items, tools, pages. Ctrl K from anywhere. Typos are fine.',
    targets: ['[data-tur-search]', '[data-tour-anchor]'],
  },

  {
    id: 'wiki-hub',
    chapter: 'Wiki',
    path: '/wiki',
    title: 'Wiki is the stat sheet',
    body: 'Damage, cooldowns, upgrades, placement limits. The boring numbers that decide fights.',
    targets: ['.hero-btn.primary', '.wiki-portal-tile', '[data-tour-anchor]'],
  },
  {
    id: 'wiki-unit',
    chapter: 'Wiki',
    path: '/wiki/units/:rarity/:slug',
    title: 'Every unit has a page',
    body: 'Like this one. Check it before you trade for something, not after.',
    targets: ['.unit-section', '.kv-table-card', '[data-tour-anchor]'],
  },
  {
    id: 'wiki-compare',
    chapter: 'Wiki',
    path: '/wiki/compare',
    title: 'Or put two side by side',
    body: 'Two units, same table, max level. Ends the argument faster.',
    targets: ['.cmp-picker-slot', '[data-tour-anchor]'],
  },

  {
    id: 'values-hub',
    chapter: 'Values',
    path: '/values',
    title: 'Values is the price tag',
    body: 'What people are actually paying today. Wiki says how strong, this says what it costs.',
    targets: ['.hub-tier-grid', '[data-tour-anchor]'],
  },
  {
    id: 'values-unit',
    chapter: 'Values',
    path: '/values/units/:rarity/:slug',
    title: 'Price, demand, scarcity',
    body: 'One unit, all three numbers, plus a link back to its stats.',
    targets: ['.unit-header', '[data-tour-anchor]'],
  },
  {
    id: 'calculator',
    chapter: 'Values',
    path: '/values/calculator',
    title: 'Check the trade first',
    body: 'Drop both sides in. It adds them up and tells you who is overpaying.',
    targets: ['.calc-arena', '.calc-head-title-block', '[data-tour-anchor]'],
  },
  {
    id: 'afford',
    chapter: 'Values',
    path: '/values/afford',
    title: 'Got a budget?',
    body: 'Type what you can spend and it lists what that buys.',
    targets: ['.afford-controls', '[data-tour-anchor]'],
  },

  {
    id: 'minigames',
    chapter: 'Games',
    path: '/minigames',
    title: 'Five games, one a day',
    body: 'Ball Knowledge, Ballonomics, Balling, Ballinionaire, Memory Match. They pay tips.',
    targets: ['.mg-card', '.mg-grid', '[data-tour-anchor]'],
  },
  {
    id: 'achievements',
    chapter: 'Games',
    path: '/achievements',
    title: 'Trophies unlock extras',
    body: 'Keep an eye on this one if you want the free cosmetics.',
    targets: ['.ach-summary', '[data-tour-anchor]'],
  },

  {
    id: 'theme-studio',
    chapter: 'Style',
    path: '/theme-editor',
    title: 'Repaint the site',
    body: 'Colours, glass, motion. Tips from the games buy the fancy ones.',
    targets: ['.theme-studio-tabs', '[data-tour-anchor]'],
  },

  {
    id: 'help',
    chapter: 'Help',
    path: '/',
    title: 'Something broken?',
    body: 'Wrong price, missing unit, dead link. The Report Bug pill is in the corner of every page.',
    targets: ['[data-tutorial-target="bug-report-btn"]', '[data-tour-anchor]'],
  },
];

export const TOUR_CHAPTERS = [...new Set(TOUR_STEPS.map((step) => step.chapter))];
