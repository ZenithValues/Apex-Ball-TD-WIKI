import { describe, it, expect } from 'vitest';
import { TOP_NAV_LINKS } from './navigation';

describe('requested top navigation', () => {
  it('shows only the games hub and achievements in Minigames & Awards', () => {
    const menu = TOP_NAV_LINKS.find((item) => item.to === '/minigames');
    expect(menu.children.map((item) => item.to)).toEqual(['/minigames', '/achievements']);
  });
  it('hides the coin–gem ratio from the Values menu (page hidden)', () => {
    expect(TOP_NAV_LINKS.find((item) => item.to === '/values').children.some((item) => item.to === '/values/ratio')).toBe(false);
  });
});
