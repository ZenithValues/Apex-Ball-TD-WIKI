import { describe, expect, it, beforeEach } from 'vitest';
import {
  THEME_PRESETS,
  DEFAULT_THEME,
  contrastRatio,
  autoContrastColor,
  generateThemeFromAccent,
  exportThemeAsCss,
  saveThemeToVault,
  loadThemeVault,
  deleteThemeFromVault,
  mergeTheme,
} from './theme';
import { UX_DEFAULTS, HEADER_STYLES, BG_PATTERNS, BORDER_STYLES, UI_DENSITIES, HEADING_STYLES } from '../utils/uxSettings';

describe('theme studio catalog & helpers', () => {
  beforeEach(() => {
    try { localStorage.clear(); } catch { /* node without storage */ }
  });

  it('includes 20 distinct curated theme presets with valid hex tokens', () => {
    expect(THEME_PRESETS.length).toBeGreaterThanOrEqual(20);
    const ids = new Set(THEME_PRESETS.map((p) => p.id));
    expect(ids.size).toBe(THEME_PRESETS.length);
    for (const preset of THEME_PRESETS) {
      expect(preset.colors.accent).toMatch(/^#[0-9a-fA-F]{6}$/);
      expect(preset.colors.bg).toMatch(/^#[0-9a-fA-F]{6}$/);
      expect(preset.colors.text).toMatch(/^#[0-9a-fA-F]{6}$/);
    }
  });

  it('computes accurate WCAG contrast ratios and auto-picks legible inverse text', () => {
    expect(contrastRatio('#ffffff', '#000000')).toBeGreaterThan(20);
    expect(contrastRatio('#000000', '#000000')).toBeCloseTo(1, 2);
    expect(autoContrastColor('#ffffff')).toBe('#06080d');
    expect(autoContrastColor('#050505')).toBe('#ffffff');
    expect(autoContrastColor('#ffc94d')).toBe('#06080d');
  });

  it('generates full dark, neon, and light themes from any single accent hex', () => {
    const dark = generateThemeFromAccent('#00e5ff', 'dark');
    const light = generateThemeFromAccent('#2563eb', 'light');
    const neon = generateThemeFromAccent('#ec4899', 'neon');
    expect(contrastRatio(dark.colors.text, dark.colors.bg)).toBeGreaterThan(10);
    expect(contrastRatio(light.colors.text, light.colors.bg)).toBeGreaterThan(10);
    expect(neon.effects.glow).toBeGreaterThan(0.4);
  });

  it('exports clean :root CSS custom properties and preserves custom shadow/gradient fields', () => {
    const merged = mergeTheme({
      ...DEFAULT_THEME,
      custom: { radius: 20, titleGlow: 0.7, shadowDepth: 'neon', borderIntensity: 0.8, bgGradient: 'cyber', vignette: 0.5 },
    });
    expect(merged.custom.shadowDepth).toBe('neon');
    expect(merged.custom.bgGradient).toBe('cyber');
    const css = exportThemeAsCss(merged);
    expect(css).toContain(':root {');
    expect(css).toContain('--accent:');
    expect(css).toContain('--ui-radius: 20px;');
  });

  it('supports saving and deleting custom themes in the local vault when storage exists', () => {
    if (typeof localStorage === 'undefined') return;
    const saved = saveThemeToVault(DEFAULT_THEME, 'Tournament Ready');
    expect(saved.length).toBe(1);
    expect(saved[0].theme.name).toBe('Tournament Ready');
    expect(loadThemeVault().length).toBe(1);
    const afterDelete = deleteThemeFromVault(saved[0].vaultId);
    expect(afterDelete.length).toBe(0);
  });

  it('exposes expanded UX customization options and defaults', () => {
    expect(UX_DEFAULTS.headerStyle).toBe('dock');
    expect(HEADER_STYLES.map((s) => s.value)).toEqual(['dock', 'sleek', 'minimal', 'compact']);
    expect(BG_PATTERNS.length).toBeGreaterThanOrEqual(8);
    expect(BORDER_STYLES.length).toBe(4);
    expect(UI_DENSITIES.length).toBe(3);
    expect(HEADING_STYLES.length).toBe(4);
  });
});
