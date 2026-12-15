import React from 'react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { DataProvider } from './context/DataContext';
import EntityGrid from './components/EntityGrid';
import ValueEntryPicker from './components/ValueEntryPicker';
import WikiHome from './pages/wiki/WikiHome';
import ValueItemSectionList from './pages/values/ValueItemSectionList';
import WikiItemSectionDetail from './pages/wiki/WikiItemSectionDetail';
import ItemDetail from './pages/wiki/ItemDetail';
import { WIKI_NAV, VALUES_NAV } from './config/navigation';
import { WIKI_ITEM_SECTIONS } from './config/wikiSections';
import { ALL_VALUE_ENTRIES, ITEM_VALUES } from './data/values';
import { ITEM_FAMILIES, MERGED_FAMILIES } from './components/admin/ItemFamilyEditor';
import { ITEM_GROUPS } from './components/admin/CreateItemForm';
import { isEntryDocumented } from './utils/documented';
import { publicDisplayName } from './utils/publicName';

describe('items removal, pending badges, materials hiding, and bylines', () => {
  it('deletes standalone Items from public navigation, sections, WikiHome, and admin schemas', () => {
    expect(WIKI_ITEM_SECTIONS.some((s) => s.path === 'items')).toBe(false);
    expect(WIKI_NAV.flatMap((s) => s.children || []).some((c) => c.label === 'Items' || c.path === '/wiki/items')).toBe(false);
    expect(VALUES_NAV.flatMap((s) => s.children || []).some((c) => c.label === 'Items' || c.path === '/values/items')).toBe(false);
    expect(MERGED_FAMILIES).not.toContain('Item');
    expect(ITEM_FAMILIES.Item).toBeUndefined();
    expect(ITEM_GROUPS).not.toContain('Item');

    const wikiHtml = renderToStaticMarkup(
      <MemoryRouter initialEntries={['/wiki']}>
        <DataProvider>
          <WikiHome />
        </DataProvider>
      </MemoryRouter>
    );
    expect(wikiHtml).not.toContain('href="/wiki/items"');
  });

  it('hides Materials from Values nav, tabs, item value catalog, and Trade Calculator picker while keeping WIKI Materials', () => {
    expect(VALUES_NAV.flatMap((s) => s.children || []).some((c) => /material/i.test(c.label) || /material/i.test(c.path))).toBe(false);
    expect(WIKI_NAV.flatMap((s) => s.children || []).some((c) => c.path === '/wiki/materials')).toBe(true);
    expect(ITEM_VALUES.some((entry) => /^materials?$/i.test(entry.group || ''))).toBe(false);
    expect(ALL_VALUE_ENTRIES.some((entry) => /^materials?$/i.test(entry.group || ''))).toBe(false);

    const pickerHtml = renderToStaticMarkup(
      <ValueEntryPicker
        entries={[
          { kind: 'item', slug: 'graveyard-key', name: 'Graveyard Key', group: 'Artifact', tradeValue: 3500, hasValue: true },
          { kind: 'item', slug: 'horseman-s-cloak', name: "Horseman's Cloak", group: 'Materials', tradeValue: 500, hasValue: true },
        ]}
        onPick={() => {}}
      />
    );
    expect(pickerHtml).not.toContain('Items &amp; Materials');

    const artifactsValuesHtml = renderToStaticMarkup(
      <MemoryRouter initialEntries={['/values/artifacts']}>
        <DataProvider>
          <ValueItemSectionList sectionPath="artifacts" />
        </DataProvider>
      </MemoryRouter>
    );
    expect(artifactsValuesHtml).not.toContain('value-item-subnav');
    expect(artifactsValuesHtml).not.toContain('href="/values/materials"');
    expect(artifactsValuesHtml).not.toContain('href="/values/items"');
    expect(artifactsValuesHtml).toContain('href="/values/artifacts"');
    // Operator directive: the top-bar WIKI/Values menus no longer advertise
    // Gamepasses, Crates, Materials or Artifacts. The routes themselves stay
    // reachable (hub cards still link to them), so only the menu is asserted.
    const navPaths = VALUES_NAV.flatMap((s) => s.children || []).map((c) => c.path);
    for (const hidden of ['/values/artifacts', '/values/gamepasses', '/values/crates']) {
      expect(navPaths).not.toContain(hidden);
    }
  });

  it('hides Omega and Secrets tier rows from the menu while keeping the routes', () => {
    const navPaths = [...WIKI_NAV, ...VALUES_NAV].flatMap((s) => s.children || []).map((c) => c.path);
    expect(navPaths.some((path) => /\/Omegas$/.test(path))).toBe(false);
    expect(navPaths.some((path) => /\/Secrets$/.test(path))).toBe(false);
    expect(navPaths.some((path) => /\/Normie$/.test(path))).toBe(true);
  });

  it('omits Pending badge on completed items while retaining Pending on genuine undocumented stubs', () => {
    const html = renderToStaticMarkup(
      <MemoryRouter>
        <DataProvider>
          <EntityGrid
            linkBase="/wiki/gamepasses"
            entities={[
              {
                slug: 'more-storage',
                name: 'More Storage',
                group: 'Gamepass',
                description: 'Adds 50 extra unit storage slots.',
                effect: '+50 storage slots',
                obtain: 'Roblox Store',
              },
              {
                slug: 'empty-stub',
                name: 'Empty Stub',
                group: 'Gamepass',
                documented: false,
              },
            ]}
          />
        </DataProvider>
      </MemoryRouter>
    );
    expect(html).toContain('More Storage');
    expect(html).toContain('Empty Stub');
    // Only the empty stub should carry the Pending badge.
    expect(html.match(/entity-pending/g)?.length ?? 0).toBe(1);

    const unitHtml = renderToStaticMarkup(
      <MemoryRouter>
        <DataProvider>
          <EntityGrid
            rarityAccent
            linkBase="/wiki/units/Rares"
            entities={[
              { slug: 'shadowball', name: 'ShadowBall', rarity: 'Rares', category: 'Unobtainable', unavailableData: true, documented: false },
            ]}
          />
        </DataProvider>
      </MemoryRouter>
    );
    expect(unitHtml).toContain('Pending');
  });

  it('keeps legacy /wiki/items/Crates/:slug rendering cleanly without throwing', () => {
    const crateHtml = renderToStaticMarkup(
      <MemoryRouter initialEntries={['/wiki/items/Crates/frozen-crate']}>
        <DataProvider>
          <Routes>
            <Route path="/wiki/items/:group/:slug" element={<ItemDetail />} />
          </Routes>
        </DataProvider>
      </MemoryRouter>
    );
    expect(crateHtml).toContain('Frozen Crate');
  });

  it('recognizes baked Graveyard Key & More Storage in public/overrides/staticOverrides.json as documented with public author bylines on Values cards only', async () => {
    const baked = JSON.parse(readFileSync(join(process.cwd(), 'public/overrides/staticOverrides.json'), 'utf8'));
    const graveyard = baked.itemOverrides['graveyardkey'] || baked.itemOverrides['graveyard-key'];
    const storage = baked.itemOverrides['more-storage'];
    expect(isEntryDocumented(graveyard)).toBe(true);
    expect(isEntryDocumented(storage)).toBe(true);
    expect(isEntryDocumented(baked.materialOverrides['horseman-s-cloak'])).toBe(true);
    expect(publicDisplayName(graveyard)).toBe('JustABacon');
    expect(publicDisplayName(storage)).toBe('JustABacon');

    const { updatedByline } = await import('./utils/publicName');
    expect(updatedByline(storage, storage.updated_at, '1d ago', { label: 'Last updated' }))
      .toBe('Last updated by JustABacon | 1d ago');

    const wikiDetailHtml = renderToStaticMarkup(
      <MemoryRouter initialEntries={['/wiki/gamepasses/more-storage']}>
        <DataProvider>
          <Routes>
            <Route path="/wiki/gamepasses/:slug" element={<WikiItemSectionDetail sectionPath="gamepasses" />} />
          </Routes>
        </DataProvider>
      </MemoryRouter>
    );
    expect(wikiDetailHtml).not.toContain('Last updated by');
    expect(wikiDetailHtml).not.toContain('Updated by');
  });
});
