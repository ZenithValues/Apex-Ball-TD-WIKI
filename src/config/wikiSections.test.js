import { describe, it, expect } from 'vitest';
import { WIKI_ITEM_SECTIONS, wikiSectionForAdminGroup, wikiSectionByPath } from './wikiSections';

describe('WIKI item sections', () => {
  it('resolves every supported admin item group to a restored WIKI section', () => {
    for (const group of ['Gamepass', 'Artifact', 'Key', 'Crate', 'Material']) {
      expect(wikiSectionForAdminGroup(group)).toBeTruthy();
    }
    expect(wikiSectionForAdminGroup('Currency')).toBeNull();
    expect(wikiSectionForAdminGroup('Item')).toBeNull();
    expect(wikiSectionByPath('items')).toBeNull();
  });

  it('has unique paths and reverse-resolves every section', () => {
    expect(new Set(WIKI_ITEM_SECTIONS.map((s) => s.path)).size).toBe(WIKI_ITEM_SECTIONS.length);
    for (const section of WIKI_ITEM_SECTIONS) expect(wikiSectionByPath(section.path)).toBe(section);
  });
});
