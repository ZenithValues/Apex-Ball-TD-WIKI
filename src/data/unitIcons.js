// UNIT ICONS
// Maps a unit slug (and its shiny variant) to its in-game render image.
// Image-state isolation rule: Shiny units NEVER silently fall back to the
// normal variant's image lookup unless explicitly mapped in SHINY_UNIT_ICONS.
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
  const isShiny = Boolean(shiny || slug?.startsWith('shiny-'));
  const baseSlug = slug?.startsWith('shiny-') ? slug.slice('shiny-'.length) : slug;
  const table = isShiny ? SHINY_UNIT_ICONS : UNIT_ICONS;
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
  const isShiny = Boolean(shiny || slug.startsWith('shiny-'));
  if (isShiny) {
    const shinyKey = slug.startsWith('shiny-') ? slug : `shiny-${slug}`;
    return PUBLIC_UNIT_ICON_PATHS[shinyKey] || null;
  }
  return PUBLIC_UNIT_ICON_PATHS[slug] || null;
}
