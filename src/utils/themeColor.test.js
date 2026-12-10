import { describe, expect, it } from 'vitest';
import { hsvToHex, contrastBadge } from './themeColor';

describe('theme colour helpers', () => {
  it('converts HSV primaries to hex', () => {
    expect(hsvToHex(0, 0, 0)).toBe('#000000');
    expect(hsvToHex(0, 0, 1)).toBe('#ffffff');
    expect(hsvToHex(0, 1, 1)).toBe('#ff0000');
    expect(hsvToHex(1 / 3, 1, 1)).toBe('#00ff00');
    expect(hsvToHex(2 / 3, 1, 1)).toBe('#0000ff');
  });

  it('always returns seven characters, including for dark values', () => {
    for (const v of [0, 0.02, 0.5, 1]) {
      expect(hsvToHex(0.6, 0.5, v)).toMatch(/^#[0-9a-f]{6}$/);
    }
  });

  it('grades contrast against the WCAG thresholds', () => {
    expect(contrastBadge(21).grade).toBe('AAA');
    expect(contrastBadge(7).grade).toBe('AAA');
    expect(contrastBadge(4.5).grade).toBe('AA');
    expect(contrastBadge(3).grade).toBe('AA Large');
    expect(contrastBadge(2.9).grade).toBe('Low');
  });
});
