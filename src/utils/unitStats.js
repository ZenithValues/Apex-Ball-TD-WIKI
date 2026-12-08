/**
 * Small helpers to pull a quick "at a glance" stat summary out of a unit's
 * parsed upgrade data (cooldown, range, first damage/income/health-like stat,
 * placement count) for compact cards where showing every upgrade level isn't
 * practical.
 */

import { normalizeAttacks } from './attacks';

function pickImportantStat(stats) {
  if (!stats) return null;
  const key = Object.keys(stats).find((k) => /damage|income|health|cash|amount/i.test(k));
  return key ? stats[key] : null;
}

export function getBaseStats(unit) {
  const first = unit?.upgrades?.[0];
  if (!first) return null;

  let damage = null;
  const attackBlocks = normalizeAttacks(first.attacks);
  if (attackBlocks.length > 0) {
    damage = pickImportantStat(attackBlocks[0].stats);
  }

  if (damage == null) {
    damage = pickImportantStat(first.stats);
  }

  return {
    cooldown: first.cooldown,
    range: first.range,
    damage,
    placementLimit: unit.placementLimit,
  };
}

/** Parse "14.28k", "$2.75k", "25k → 50k", "1.75" into a number. */
export function parseNumericish(value) {
  if (value === null || value === undefined) return null;
  const head = String(value).split('→')[0].split('/')[0].split('-')[0].trim().replace(/[$,\s]/g, '');
  const match = head.match(/^([+-]?\d*\.?\d+)([kmbt])?$/i);
  if (!match) return null;
  const multipliers = { k: 1e3, m: 1e6, b: 1e9, t: 1e12 };
  const factor = match[2] ? multipliers[match[2].toLowerCase()] : 1;
  const parsed = Number(match[1]) * factor;
  return Number.isFinite(parsed) ? parsed : null;
}

/**
 * DPS and DPS-per-cost for compact WIKI cards. Reads the parsed upgrade data
 * shipped with each unit; falls back to damage / cooldown and cost / dps when
 * a field is missing so older unit records still get a widget.
 */
export function getUnitDps(unit) {
  const first = unit?.upgrades?.[0];
  if (!first) return null;

  let dps = null;
  if (first.dps && typeof first.dps === 'object') {
    const key = Object.keys(first.dps).find((k) => /dps/i.test(k)) || Object.keys(first.dps)[0];
    dps = parseNumericish(first.dps[key]);
  }

  const base = getBaseStats(unit);
  const damage = parseNumericish(
    base?.damage
    ?? unit?.min_max_stats?.Damage
    ?? unit?.min_max_stats?.damage
    ?? unit?.damage
  );
  const cooldown = parseNumericish(first.cooldown);
  if (dps === null && damage !== null && cooldown > 0) dps = damage / cooldown;

  const cost = Number.isFinite(Number(first.cost)) && Number(first.cost) > 0
    ? Number(first.cost)
    : parseNumericish(first.costRaw);
  let costPerDps = parseNumericish(first.costPerDps);
  if (costPerDps === null && cost !== null && dps > 0) costPerDps = cost / dps;

  if (dps === null) return null;
  return { dps, costPerDps, cost, cooldown, damage };
}

// ============================================================================
// AUTO DPS ENGINE v2 — DPS and Cost/DPS are ALWAYS derived from the upgrade's
// own stats (damage per cycle / cooldown, cost / dps). The admin DPS and
// Cost/DPS inputs are hidden; nothing is typed by hand any more. Shiny
// autosync and the WIKI detail page reuse these helpers so every surface
// computes identical numbers.
// ============================================================================

/** Sum every damage-like stat across attack blocks + free stats (one cycle). */
export function cycleDamage(upgrade) {
  if (!upgrade) return null;
  let total = 0;
  let found = false;

  // Recursive numeric walker: damage groups can be nested
  // ({ Melee: { Damage: 25 } }), and every level is scanned.
  const walk = (obj, pattern) => {
    if (!obj || typeof obj !== 'object') return;
    for (const [key, value] of Object.entries(obj)) {
      if (/speed|cooldown|range|time|cap/i.test(key)) continue;
      if (value && typeof value === 'object' && !Array.isArray(value)) {
        walk(value, pattern);
        continue;
      }
      if (!pattern.test(key)) continue;
      const num = parseNumericish(value);
      if (num !== null) {
        total += num;
        found = true;
      }
    }
  };

  const blocks = normalizeAttacks(upgrade.attacks);
  for (const block of blocks) walk(block?.stats, /damage|atk|attack/i);
  if (!found) {
    // Support units (income/cash producers) have no attacks — their cycle
    // output is their income/cash/amount stat. Tanks' Health is NOT output.
    walk(upgrade.stats, /damage|income|cash|amount/i);
  }
  return found ? total : null;
}

/**
 * Derive { dps, costPerDps, cost, cooldown, damage, auto } for one upgrade.
 * `auto: true` marks the numbers as machine-derived (shown with an "AUTO"
 * badge in the admin panel). Never throws; returns null fields on gaps.
 */
export function computeUpgradeDps(upgrade) {
  const out = { dps: null, costPerDps: null, cost: null, cooldown: null, damage: null, auto: true };
  if (!upgrade) return out;
  const cooldown = parseNumericish(upgrade.cooldown);
  const damage = cycleDamage(upgrade);
  out.cooldown = cooldown;
  out.damage = damage;
  const cost = Number.isFinite(Number(upgrade.cost)) && Number(upgrade.cost) > 0
    ? Number(upgrade.cost)
    : parseNumericish(upgrade.costRaw);
  out.cost = cost;
  if (damage !== null && cooldown !== null && cooldown > 0) {
    out.dps = damage / cooldown;
    if (cost !== null && cost > 0) out.costPerDps = cost / out.dps;
  }
  return out;
}

/** Compact number for admin/API payloads: 1234.567 -> "1234.57". */
export function formatAutoNumber(value) {
  if (value === null || value === undefined || !Number.isFinite(value)) return null;
  if (value >= 1000) return String(Math.round(value));
  return String(Math.round(value * 100) / 100);
}

/**
 * Fill an upgrade's `dps` object and `costPerDps` from computed values.
 * Existing manual strings win ONLY when computation is impossible (no damage
 * or cooldown data at all), so legacy rows without stats don't lose content.
 */
export function enrichUpgradeDps(upgrade) {
  if (!upgrade) return upgrade;
  const computed = computeUpgradeDps(upgrade);
  const next = { ...upgrade };
  const hasManualDps = next.dps && typeof next.dps === 'object' && Object.keys(next.dps).length > 0;
  if (computed.dps !== null) {
    next.dps = { DPS: formatAutoNumber(computed.dps) };
    if (computed.costPerDps !== null) next.costPerDps = formatAutoNumber(computed.costPerDps);
    next.autoDps = true;
  } else if (!hasManualDps && computed.costPerDps !== null) {
    next.costPerDps = formatAutoNumber(computed.costPerDps);
  }
  return next;
}

/** Auto-fill every upgrade of a unit payload (used by admin save + shiny sync). */
export function enrichUnitDps(upgrades) {
  if (!Array.isArray(upgrades)) return upgrades;
  return upgrades.map((u) => enrichUpgradeDps(u));
}
