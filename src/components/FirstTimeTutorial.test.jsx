import { describe, it, expect } from 'vitest';
import { TOUR_STEPS, tourPath, stepIndexForPath } from './tour/tourSteps';

// Quick Start walks real pages, so what matters is that it stays SHORT and that
// every step lands somewhere real. Both have regressed before: the tour grew to
// 27 cards (nobody finishes that) and steps pointed at selectors that no longer
// existed, which left the screen dimmed with nothing highlighted.
describe('quick start tour', () => {
  const paths = TOUR_STEPS.map((step) => tourPath(step).split('?')[0]);

  it('stays short enough to finish', () => {
    expect(TOUR_STEPS.length).toBeLessThanOrEqual(14);
    expect(TOUR_STEPS.length).toBeGreaterThanOrEqual(10);
  });

  it('covers the surfaces a new player needs', () => {
    for (const route of ['/', '/search', '/wiki', '/wiki/compare', '/values',
      '/values/calculator', '/values/afford', '/minigames', '/achievements', '/theme-editor']) {
      expect(paths).toContain(route);
    }
  });

  it('covers a unit page on both the wiki and the values side', () => {
    expect(paths).toContain('/wiki/units/Normie/ball');
    expect(paths).toContain('/values/units/Normie/ball');
  });

  it('never points at a unit slug that does not exist', () => {
    for (const step of TOUR_STEPS) {
      const path = tourPath(step);
      expect(path.includes(':rarity') || path.includes(':slug')).toBe(false);
    }
  });

  it('keeps the copy short', () => {
    for (const step of TOUR_STEPS) {
      expect(step.title.length).toBeLessThanOrEqual(40);
      expect(step.body.length).toBeLessThanOrEqual(110);
    }
  });

  it('every step except the opening card has a target chain', () => {
    for (const step of TOUR_STEPS) {
      if (step.id === 'home') continue;
      expect(Array.isArray(step.targets) && step.targets.length > 0).toBe(true);
    }
  });

  it('opening on a page picks the most specific step', () => {
    expect(tourPath(TOUR_STEPS[stepIndexForPath('/wiki/units/Normie/ball')])).toBe('/wiki/units/Normie/ball');
    expect(tourPath(TOUR_STEPS[stepIndexForPath('/values/calculator')])).toBe('/values/calculator');
    // A page with no dedicated step falls back to its section hub; the tour
    // still degrades to the page anchor rather than highlighting nothing.
    expect(tourPath(TOUR_STEPS[stepIndexForPath('/values/units/Normie')])).toBe('/values');
  });
});
