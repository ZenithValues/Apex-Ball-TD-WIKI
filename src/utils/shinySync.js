// ============================================================================
// Shiny sync engine — shared by the per-save auto-sync and the bulk Shiny Sync
// panel. Extracted so both paths compute stats identically while STRICTLY
// isolating shiny artwork from normal unit saves.
// ============================================================================
import { isShinyRarity } from '../data/taxonomy';
import { enrichUpgradeDps } from './unitStats';

export const SHINY_DAMAGE_MULTIPLIER = 1.5;

export function findShinyUnit(normalUnit, allUnits) {
  if (!normalUnit || isShinyRarity(normalUnit.rarity)) return null;
  const shinyRarity = `Shiny ${normalUnit.rarity}`;
  return allUnits.find((u) => u.name === normalUnit.name && u.rarity === shinyRarity) || null;
}

export function makeShinySlug(normalSlug) {
  return `shiny-${normalSlug}`;
}

export function scaleDamageStats(stats, multiplier) {
  if (!stats || typeof stats !== 'object') return stats;
  const scaled = {};
  for (const [key, value] of Object.entries(stats)) {
    const keyLower = key.toLowerCase();
    const isDamage = keyLower.includes('damage') || keyLower.includes('dps') || keyLower.includes('atk') || keyLower.includes('attack');
    if (isDamage && typeof value === 'string') {
      const parts = value.split('→').map((s) => s.trim());
      if (parts.length === 2) {
        const lo = parseFloat(parts[0]);
        const hi = parseFloat(parts[1]);
        if (!Number.isNaN(lo) && !Number.isNaN(hi)) {
          scaled[key] = `${Math.round(lo * multiplier)} → ${Math.round(hi * multiplier)}`;
          continue;
        }
      }
      const num = parseFloat(value);
      if (!Number.isNaN(num)) {
        scaled[key] = `${Math.round(num * multiplier)}`;
        continue;
      }
    }
    scaled[key] = value;
  }
  return scaled;
}

export function scaleUpgrades(upgrades, multiplier) {
  if (!Array.isArray(upgrades)) return upgrades;
  return upgrades.map((upgrade) => {
    if (!upgrade) return upgrade;
    const scaled = { ...upgrade };
    // FIX (shiny autosync v2): structured `stats` and `dps` objects were never
    // scaled — only the legacy *_Text strings were — so shiny pages displayed
    // the normal unit's numbers unless an editor typed shiny stats by hand.
    if (scaled.stats && typeof scaled.stats === 'object') {
      scaled.stats = scaleDamageStats(scaled.stats, multiplier);
    }
    if (scaled.dps && typeof scaled.dps === 'object') {
      scaled.dps = scaleDamageStats(scaled.dps, multiplier);
    }
    if (scaled.dpsText && typeof scaled.dpsText === 'string') {
      scaled.dpsText = scaled.dpsText.replace(/(\d+(?:\.\d+)?)/g, (match) => {
        const num = parseFloat(match);
        return Number.isNaN(num) ? match : String(Math.round(num * multiplier));
      });
    }
    if (scaled.attacksText && typeof scaled.attacksText === 'string') {
      scaled.attacksText = scaled.attacksText.replace(/Damage:\s*(\d+(?:\.\d+)?)/gi, (match, num) => `Damage: ${Math.round(parseFloat(num) * multiplier)}`);
    }
    if (scaled.statsText && typeof scaled.statsText === 'string') {
      scaled.statsText = scaled.statsText.replace(/Damage:\s*(\d+(?:\.\d+)?)/gi, (match, num) => `Damage: ${Math.round(parseFloat(num) * multiplier)}`);
    }
    if (Array.isArray(scaled.attacks)) {
      scaled.attacks = scaled.attacks.map((atk) => (atk && atk.stats ? { ...atk, stats: scaleDamageStats(atk.stats, multiplier) } : atk));
    }
    // Cost/DPS follows the new damage output: same cost, ×damage => ÷multiplier.
    if (scaled.costPerDps != null && scaled.costPerDps !== '') {
      const parsed = parseFloat(String(scaled.costPerDps).replace(/[$,\s]/g, ''));
      if (!Number.isNaN(parsed)) scaled.costPerDps = String(Math.round((parsed / multiplier) * 100) / 100);
    }
    return scaled;
  }).map((scaled) => enrichUpgradeDps(scaled));
}

/**
 * Build the canonical shiny payload from a normal unit's published wiki
 * payload. Pure function.
 *
 * Image isolation rule: updating a Normal unit's stats or artwork MUST NEVER
 * copy its image fields onto the Shiny variant or overwrite an existing Shiny
 * image asset (e.g., AutumnBall -> Shiny AutumnBall).
 */
export function buildShinyPayload(normalPayload, normalUnit, allUnits, existingShinyRow = null) {
  if (!normalUnit || isShinyRarity(normalUnit.rarity)) return null;
  const shinyUnit = findShinyUnit(normalUnit, allUnits);
  const shinySlug = shinyUnit ? shinyUnit.slug : makeShinySlug(normalUnit.slug);
  const rest = { ...(normalPayload || {}) };
  delete rest.image_url;
  delete rest.imageUrl;
  delete rest.fallbackImageUrl;
  delete rest.image;

  const preservedImage =
    existingShinyRow?.image_url
    || existingShinyRow?.imageUrl
    || shinyUnit?.imageUrl
    || null;

  const payload = {
    ...rest,
    slug: shinySlug,
    name: shinyUnit ? shinyUnit.name : normalUnit.name,
    rarity: `Shiny ${normalUnit.rarity}`,
    min_max_stats: scaleDamageStats(normalPayload?.min_max_stats, SHINY_DAMAGE_MULTIPLIER),
    upgrades: scaleUpgrades(normalPayload?.upgrades, SHINY_DAMAGE_MULTIPLIER),
    updated_at: new Date().toISOString(),
    updated_by: 'shiny-autosync',
    custom_unit: normalPayload?.custom_unit || false,
  };

  if (preservedImage) {
    payload.image_url = preservedImage;
    payload.imageUrl = preservedImage;
  }

  return payload;
}

/**
 * Compare a published shiny row against what buildShinyPayload would produce
 * from the base row. Returns a list of mismatched field names (empty = in
 * sync). Powers the bulk Shiny Sync scanner.
 */
export function shinyDiff(basePayload, shinyRow, normalUnit, allUnits) {
  const expected = buildShinyPayload(basePayload, normalUnit, allUnits, shinyRow);
  if (!expected) return null;
  if (!shinyRow) return ['missing'];
  const fields = ['name', 'rarity', 'min_max_stats', 'upgrades'];
  return fields.filter((f) => JSON.stringify(expected[f] ?? null) !== JSON.stringify(shinyRow[f] ?? null));
}

/**
 * Reverse lookup: the normal unit behind a shiny one.
 */
export function findBaseUnit(shinyUnit, allUnits) {
  if (!shinyUnit) return null;
  const baseRarity = String(shinyUnit.rarity || '').replace(/^Shiny\s+/, '');
  return allUnits.find(
    (u) => u.name === shinyUnit.name && u.rarity === baseRarity && !isShinyRarity(u.rarity)
  ) || null;
}

/**
 * Display-time repair for shiny unit pages. When a shiny row still carries the
 * normal unit's stats (unscaled clone — the pre-v2 autosync bug), rebuild the
 * scaled stats live so the detail page is ALWAYS correct even before the
 * background sync catches up. Manually curated shiny stats are respected
 * untouched (only missing auto DPS is filled in).
 * Pure function; safe on every render.
 */
export function repairShinyUnit(shinyUnit, baseUnit) {
  if (!shinyUnit || !isShinyRarity(shinyUnit.rarity)) return shinyUnit;
  const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
  const statsCloned = Boolean(baseUnit) && same(shinyUnit.upgrades, baseUnit.upgrades);
  const mmCloned = Boolean(baseUnit) && same(shinyUnit.min_max_stats, baseUnit.min_max_stats);
  if (!statsCloned && !mmCloned) {
    // Curated shiny data — just make sure DPS fields are present.
    return {
      ...shinyUnit,
      upgrades: Array.isArray(shinyUnit.upgrades) ? shinyUnit.upgrades.map((u) => enrichUpgradeDps(u)) : shinyUnit.upgrades,
    };
  }
  return {
    ...shinyUnit,
    min_max_stats: mmCloned ? scaleDamageStats(baseUnit.min_max_stats, SHINY_DAMAGE_MULTIPLIER) : shinyUnit.min_max_stats,
    upgrades: statsCloned
      ? scaleUpgrades(baseUnit.upgrades, SHINY_DAMAGE_MULTIPLIER)
      : (Array.isArray(shinyUnit.upgrades) ? shinyUnit.upgrades.map((u) => enrichUpgradeDps(u)) : shinyUnit.upgrades),
    shinyStatsRepaired: true,
  };
}
