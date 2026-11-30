// UNIT ICONS
// Maps a unit slug (and its shiny variant) to its in-game render image. Only a
// handful of units have real art so far — everything else falls back to a
// simple placeholder rendered in CSS (see UnitIcon.jsx).
import ball from '../assets/units/ball.png';
import shinyBall from '../assets/units/shiny-ball.png';
import eletricball from '../assets/units/eletricball.png';
import shinyEletricball from '../assets/units/shiny-eletricball.png';
import fireball from '../assets/units/fireball.png';
import shinyFireball from '../assets/units/shiny-fireball.png';
import iceball from '../assets/units/iceball.png';
import shinyIceball from '../assets/units/shiny-iceball.png';
import grimreaper from '../assets/units/grimreaper.png';

export const UNIT_ICONS = {
  ball,
  eletricball,
  fireball,
  iceball,
  grimreaper,
};

export const SHINY_UNIT_ICONS = {
  ball: shinyBall,
  eletricball: shinyEletricball,
  fireball: shinyFireball,
  iceball: shinyIceball,
  grimreaper: grimreaper,
};

export function getUnitIcon(slug, shiny = false) {
  const baseSlug = shiny && slug?.startsWith('shiny-') ? slug.slice('shiny-'.length) : slug;
  const table = shiny ? SHINY_UNIT_ICONS : UNIT_ICONS;
  return table[baseSlug] || null;
}

// Local artwork files hosted under public/images/units/ (used strictly as a
// fallback when a remote override URL fails to load or is unavailable).
export const PUBLIC_UNIT_ICON_PATHS = {
  babyball: '/images/units/unit-images-babyball.png',
  'ball-2-0': '/images/units/unit-images-ball-2-0.png',
  ball: '/images/units/unit-images-ball.webp',
  grug: '/images/units/unit-images-grug.png',
  krampusball: '/images/units/unit-images-krampusball.png',
  oldball: '/images/units/unit-images-oldball.png',
  poisonball: '/images/units/unit-images-poisonball-1784062254778-poisonball.png',
  policeball: '/images/units/unit-images-policeball.png',
  'shiny-forestball': '/images/units/unit-images-shiny-forestball.webp',
  'shiny-rainball': '/images/units/unit-images-shiny-rainball-1784063427462-screenshot-2026-07-13-at-12.50.46-pm.png',
  survivorball: '/images/units/unit-images-survivorball.png',
  wormball: '/images/units/unit-images-wormball.png',
  wukongball: '/images/units/unit-images-wukongball.png',
};

export function getPublicUnitIcon(slug, shiny = false) {
  if (!slug) return null;
  if (PUBLIC_UNIT_ICON_PATHS[slug]) return PUBLIC_UNIT_ICON_PATHS[slug];
  const baseSlug = (shiny || slug.startsWith('shiny-')) ? slug.replace(/^shiny-/, '') : null;
  return baseSlug ? (PUBLIC_UNIT_ICON_PATHS[baseSlug] || null) : null;
}
