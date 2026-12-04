import { computeTradeValue } from '../utils/calculator';
import { ALL_UNITS } from './units';
import { ALL_ITEMS } from './items';
import { GENERATED_VALUE_OVERRIDES } from './generated/units.generated';
import { loadLocalValueOverrides } from '../utils/localOverrides';
import { defaultValuesFor } from '../utils/valueRules';
import { isSpecialBaseValue } from '../utils/formatNumber';
import staticOverridesJson from './overrides/staticOverrides.json';

// VALUES DATABASE — market data for the Values pages and Trade Calculator.
// tradeValue is always DERIVED via computeTradeValue(); never hand-entered.
// GENERATED_VALUE_OVERRIDES holds placeholder 1s from the stat sheet; real
// market data goes in VALUE_OVERRIDES or the live KV bundle (both win).

export const VALUE_OVERRIDES = {
  // 'example-unit': { baseValue: 5000, demand: 'High', scarcity: 'Limited', trend: 'rising' },
};

// Temporary open /admin editor support: browser-local overrides are loaded at
// startup. They let anyone test value changes without code access, but they are
// local to that browser until we add a real backend/admin database.
const LOCAL_VALUE_OVERRIDES = loadLocalValueOverrides();

function withComputedValue(entry) {
  const staticOver = staticOverridesJson?.valueOverrides?.[entry.slug];
  let data = LOCAL_VALUE_OVERRIDES[entry.slug] || staticOver || VALUE_OVERRIDES[entry.slug] || GENERATED_VALUE_OVERRIDES[entry.slug];
  // A zero-valued row gets its rarity floor (1/1/100, 5/5/500, ...). Rows
  // with a real value, O/C, N/A, shiny variants and WormBall are never overwritten.
  const floor = defaultValuesFor(entry, data);
  if (floor) data = { ...(data || {}), ...floor, demand: data?.demand || null, scarcity: data?.scarcity || null, trend: data?.trend || 'stable' };
  if (!data) {
    return {
      ...entry,
      baseValue: null,
      gems: null,
      coins: null,
      specialValue: false,
      specialGems: false,
      specialCoins: false,
      demand: null,
      scarcity: null,
      tradeValue: null,
      hasValue: false,
    };
  }
  const rawBase = data.baseValue ?? data.base_value;
  const specialValue = isSpecialBaseValue(rawBase);
  const specialGems = isSpecialBaseValue(data.gems);
  const specialCoins = isSpecialBaseValue(data.coins);
  const tradeValue = specialValue ? null : computeTradeValue(rawBase, data.demand, data.scarcity);
  // Gems/Coins aren't in the source stat sheet yet (all N/A) — default to the
  // same placeholder of 1 unless a real value or special marker has been set.
  const rawGems = data.gems ?? 1;
  const rawCoins = data.coins ?? 1;
  const gems = specialGems ? null : computeTradeValue(rawGems, data.demand, data.scarcity);
  const coins = specialCoins ? null : computeTradeValue(rawCoins, data.demand, data.scarcity);
  return {
    ...entry,
    ...data,
    baseValue: specialValue ? null : Number(rawBase ?? 0),
    specialValue,
    specialGems,
    specialCoins,
    gems,
    coins,
    tradeValue,
    hasValue: true,
  };
}

export const UNIT_VALUES = ALL_UNITS.map(withComputedValue);
// Every tradable non-unit row with a market value (Materials stay WIKI-only).
export const ITEM_VALUES = ALL_ITEMS
  .filter((item) => item.group !== 'Materials' && item.group !== 'Material')
  .map(withComputedValue);

export function getUnitValueBySlug(slug) {
  return UNIT_VALUES.find((u) => u.slug === slug);
}

// SHARED VALUE INDEX — single source of truth for anything that has (or will
// have) a market value: units + items today, more categories later. This is
// what the Trade Calculator (and anything else that needs to "pick an item
// with a value") should read from, so a value/demand/scarcity update here
// automatically shows up everywhere, including the calculator.
export const ALL_VALUE_ENTRIES = [
  ...UNIT_VALUES.map((u) => ({ ...u, kind: 'unit' })),
  ...ITEM_VALUES.map((c) => ({ ...c, kind: 'item' })),
];

export function getValueEntryBySlug(slug) {
  return ALL_VALUE_ENTRIES.find((e) => e.slug === slug);
}

export function searchValueEntries(query, { onlyWithValue = true } = {}) {
  const q = query.trim().toLowerCase();
  const pool = onlyWithValue ? ALL_VALUE_ENTRIES.filter((e) => e.hasValue) : ALL_VALUE_ENTRIES;
  if (!q) return pool;
  return pool.filter((e) => e.name.toLowerCase().includes(q));
}
