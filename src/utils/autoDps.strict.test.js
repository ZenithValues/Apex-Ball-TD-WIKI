// ============================================================================
// STRICT SUITE — AUTO DPS ENGINE + SHINY AUTOSYNC (operator items 1,2,3).
// Every rule from the spec is asserted, including edge cases and invariants.
// ============================================================================
import { describe, it, expect } from 'vitest';
import {
  cycleDamage, computeUpgradeDps, enrichUpgradeDps, enrichUnitDps,
  formatAutoNumber, getUnitDps, parseNumericish,
} from './unitStats';
import { formToUpgrade, upgradeToForm } from './adminForms';
import {
  SHINY_DAMAGE_MULTIPLIER, scaleUpgrades, scaleDamageStats,
  repairShinyUnit, findBaseUnit, shinyDiff,
} from './shinySync';

const dmg = (n) => ({ Melee: { Damage: String(n) } });

describe('AUTO DPS — cycleDamage', () => {
  it('sums damage across attack blocks', () => {
    expect(cycleDamage({ attacks: [{ stats: dmg(25) }, { stats: dmg(75) }] })).toBe(100);
  });
  it('falls back to free stats when no attacks', () => {
    expect(cycleDamage({ stats: { Damage: '400' } })).toBe(400);
  });
  it('ignores speed/cooldown-named damage keys and non-damage stats', () => {
    expect(cycleDamage({ stats: { 'Damage Speed': '999', Health: '10' }, attacks: [{ stats: dmg(5) }] })).toBe(5);
    expect(cycleDamage({ stats: { Health: '10' } })).toBeNull();
  });
  it('handles range-marked values ("25 → 75" takes the first number)', () => {
    expect(cycleDamage({ stats: { Damage: '25 → 75' } })).toBe(25);
  });
  it('returns null for null/garbage input', () => {
    expect(cycleDamage(null)).toBeNull();
    expect(cycleDamage({ stats: { Damage: 'abc' } })).toBeNull();
  });
});

describe('AUTO DPS — computeUpgradeDps', () => {
  it('derives dps = damage / cooldown and costPerDps = cost / dps', () => {
    const out = computeUpgradeDps({ cost: 1000, cooldown: '2', attacks: [{ stats: dmg(250) }] });
    expect(out.dps).toBeCloseTo(125);
    expect(out.costPerDps).toBeCloseTo(8);
    expect(out.auto).toBe(true);
  });
  it('never divides by zero cooldown', () => {
    expect(computeUpgradeDps({ cooldown: '0', attacks: [{ stats: dmg(10) }] }).dps).toBeNull();
    expect(computeUpgradeDps({ cooldown: '0', attacks: [{ stats: dmg(10) }] }).costPerDps).toBeNull();
  });
  it('costPerDps stays null when cost is missing but dps is still computed', () => {
    const out = computeUpgradeDps({ cooldown: '1', attacks: [{ stats: dmg(10) }] });
    expect(out.dps).toBe(10);
    expect(out.costPerDps).toBeNull();
  });
  it('compact cost strings ("2.5k") are parsed', () => {
    const out = computeUpgradeDps({ costRaw: '2.5k', cooldown: '1', attacks: [{ stats: dmg(10) }] });
    expect(out.cost).toBe(2500);
    expect(out.costPerDps).toBeCloseTo(250);
  });
});

describe('AUTO DPS — enrichUpgradeDps (hidden inputs are authoritative-derived)', () => {
  it('overwrites a stale manual dps object with the computed value', () => {
    const up = enrichUpgradeDps({ cooldown: '1', attacks: [{ stats: dmg(200) }], dps: { DPS: '9999' }, costPerDps: '1' });
    expect(up.dps.DPS).toBe('200');
    expect(up.autoDps).toBe(true);
  });
  it('keeps manual dps ONLY when computation is impossible', () => {
    const up = enrichUpgradeDps({ dps: { DPS: '123' }, stats: { Health: '1' } });
    expect(up.dps.DPS).toBe('123');
    expect(up.autoDps).toBeUndefined();
  });
  it('enrichUnitDps maps arrays and leaves non-arrays untouched', () => {
    expect(enrichUnitDps([{ cooldown: '1', attacks: [{ stats: dmg(3) }] }])[0].dps.DPS).toBe('3');
    expect(enrichUnitDps('x')).toBe('x');
  });
  it('formatAutoNumber rounds sensibly and rejects non-finite', () => {
    expect(formatAutoNumber(1234.5678)).toBe('1235');
    expect(formatAutoNumber(12.3456)).toBe('12.35');
    expect(formatAutoNumber(null)).toBeNull();
    expect(formatAutoNumber(NaN)).toBeNull();
  });
});

describe('AUTO DPS — formToUpgrade computes on save (no manual dps inputs)', () => {
  it('fills dps + costPerDps from stats text automatically', () => {
    const up = formToUpgrade({
      label: 'Upgrade 1', costRaw: '500', cooldown: '2',
      statsText: 'Damage: 250', attacksText: '',
    }, 0);
    expect(up.dps.DPS).toBe('125');
    expect(up.costPerDps).toBe('4');
  });
  it('attack lines feed the engine too', () => {
    const up = formToUpgrade({ label: 'U', costRaw: '100', cooldown: '4', attacksText: 'Melee\nDamage: 100' }, 1);
    expect(up.dps.DPS).toBe('25');
  });
});

describe('SHINY AUTOSYNC — scaleUpgrades fixes the v1 gap (structured fields)', () => {
  const upgrade = {
    label: 'Max', cost: 100, cooldown: '1',
    stats: { Damage: '200', Health: '50' },
    dps: { DPS: '200' },
    attacks: [{ label: 'Melee', stats: { Damage: '200' } }],
    costPerDps: '0.5',
  };

  it('scales structured stats (the actual v1 bug), dps objects and attacks', () => {
    const [s] = scaleUpgrades([upgrade], SHINY_DAMAGE_MULTIPLIER);
    expect(s.stats.Damage).toBe('300');
    expect(s.stats.Health).toBe('50'); // non-damage untouched
    expect(s.dps.DPS).toBe('300');
    expect(s.attacks[0].stats.Damage).toBe('300');
  });
  it('costPerDps follows the new damage output (÷ multiplier)', () => {
    const [s] = scaleUpgrades([upgrade], 1.5);
    expect(Number(s.costPerDps)).toBeCloseTo(0.5 / 1.5);
  });
  it('enriches missing dps from scaled stats (auto)', () => {
    const [s] = scaleUpgrades([{ cost: 300, cooldown: '1', stats: { Damage: '100' } }], 1.5);
    expect(s.dps.DPS).toBe('150');
    expect(s.autoDps).toBe(true);
  });
  it('scaleDamageStats is pure and skips non-damage keys and non-numeric values', () => {
    const out = scaleDamageStats({ Damage: '10', DPS: '5', Note: 'x' }, 2);
    expect(out).toEqual({ Damage: '20', DPS: '10', Note: 'x' });
    expect(scaleDamageStats(null, 2)).toBeNull();
  });
});

describe('SHINY DISPLAY — repairShinyUnit (UnitDetail always shows shiny stats)', () => {
  const base = {
    slug: 'templeball', name: 'TempleBall', rarity: 'Omegas',
    min_max_stats: { Damage: '100' },
    upgrades: [{ label: 'Max', cost: 10, cooldown: '1', stats: { Damage: '100' } }],
  };
  const shiny = { ...base, slug: 'shiny-templeball', rarity: 'Shiny Omegas', shiny: true };

  it('detects the unscaled clone and rebuilds scaled stats live', () => {
    const repaired = repairShinyUnit(shiny, base);
    expect(repaired.shinyStatsRepaired).toBe(true);
    expect(repaired.upgrades[0].stats.Damage).toBe('150');
    expect(repaired.min_max_stats.Damage).toBe('150');
    expect(repaired.upgrades[0].dps.DPS).toBe('150');
  });
  it('respects curated shiny stats (no scaling when upgrade data differs)', () => {
    const curated = {
      ...shiny,
      min_max_stats: { Damage: '777' },
      upgrades: [{ label: 'Max', cost: 10, cooldown: '1', stats: { Damage: '999' } }],
    };
    const repaired = repairShinyUnit(curated, base);
    expect(repaired.upgrades[0].stats.Damage).toBe('999');
    expect(repaired.min_max_stats.Damage).toBe('777');
    expect(repaired.shinyStatsRepaired).toBeUndefined();
    expect(repaired.upgrades[0].dps.DPS).toBe('999'); // auto dps still filled
  });
  it('partially stale rows: repairs ONLY the cloned field', () => {
    const mixed = {
      ...shiny,
      min_max_stats: { Damage: '100' }, // stale clone
      upgrades: [{ label: 'Max', cost: 10, cooldown: '1', stats: { Damage: '999' } }], // curated
    };
    const repaired = repairShinyUnit(mixed, base);
    expect(repaired.min_max_stats.Damage).toBe('150');
    expect(repaired.upgrades[0].stats.Damage).toBe('999');
    expect(repaired.shinyStatsRepaired).toBe(true);
  });
  it('is a no-op for non-shiny units', () => {
    expect(repairShinyUnit(base, base)).toBe(base);
  });
  it('findBaseUnit resolves the normal counterpart', () => {
    expect(findBaseUnit(shiny, [base, shiny])).toBe(base);
    expect(findBaseUnit(shiny, [])).toBeNull();
  });
  it('shinyDiff flags stale rows that still match the base (full 4-arg contract)', () => {
    const diff = shinyDiff(base, shiny, base, [base, shiny]);
    expect(diff).toContain('upgrades');
    expect(diff).toContain('min_max_stats');
  });
});

describe('AUTO DPS — legacy getUnitDps invariants still hold', () => {
  it('parses compact numbers and ranges', () => {
    expect(parseNumericish('2.5k')).toBe(2500);
    expect(parseNumericish('25 → 75')).toBe(25);
    expect(parseNumericish('—')).toBeNull();
  });
  it('getUnitDps computes from min stats', () => {
    const out = getUnitDps({ min_max_stats: { Damage: '300' }, upgrades: [{ cost: 600, cooldown: '3' }] });
    expect(out.dps).toBeCloseTo(100);
  });
  it('upgradeToForm roundtrips through formToUpgrade without losing labels', () => {
    const up = { label: 'Max', cost: 10, cooldown: '2', stats: { Damage: '50' } };
    const form = upgradeToForm(up, 2);
    const back = formToUpgrade(form, 2);
    expect(back.label).toBe('Max');
    expect(back.dps.DPS).toBe('25');
  });
});
