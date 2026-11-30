import React from 'react';
import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { DataProvider } from './context/DataContext';
import Header from './components/Header';
import Home from './pages/Home';
import UnitCompareV2 from './pages/wiki/UnitCompareV2';
import ThemeStudio from './pages/ThemeStudio';
import MapsList from './pages/wiki/MapList';
import TraitsList from './pages/wiki/TraitList';
import SkinsList from './pages/wiki/SkinList';
import WikiSectionHeader from './components/wiki/WikiSectionHeader';
import { TOP_NAV_LINKS, ADMIN_TOP_NAV } from './config/navigation';

describe('redesign regression suite', () => {
  it('renders clean borderless logo, centered dropdown nav, and no search bar in Header', () => {
    const html = renderToStaticMarkup(
      <MemoryRouter initialEntries={['/']}>
        <DataProvider>
          <Header />
        </DataProvider>
      </MemoryRouter>,
    );
    expect(html).toContain('site-header-home');
    expect(html).not.toContain('brand-mark');
    expect(html).not.toContain('header-search-btn');
    expect(html).not.toContain('Search Ctrl K');
    for (const link of TOP_NAV_LINKS) {
      expect(html).toContain(link.label.replace(/&/g, '&amp;'));
      expect(Array.isArray(link.children) && link.children.length).toBeGreaterThan(0);
      for (const child of link.children) {
        expect(typeof child.icon === 'string' && child.icon.length > 0).toBe(true);
      }
    }
    expect(Array.isArray(ADMIN_TOP_NAV.children) && ADMIN_TOP_NAV.children.length).toBeGreaterThan(0);
    for (const child of ADMIN_TOP_NAV.children) {
      expect(typeof child.icon === 'string' && child.icon.length > 0).toBe(true);
    }
  });

  it('places Values, Trade, and Community artwork on the right column with no distinct WIKI block', () => {
    const html = renderToStaticMarkup(
      <MemoryRouter initialEntries={['/']}>
        <DataProvider>
          <Home />
        </DataProvider>
      </MemoryRouter>,
    );
    expect(html).toContain('landing-market-main');
    expect(html).toContain('landing-trade-main');
    expect(html).toContain('landing-community-main');
    expect(html).toContain('data-word="values"');
    expect(html).toContain('data-word="trade"');
    expect(html).toContain('data-word="community"');
    expect(html).toContain('Unit comparison');
  });

  it('uses Unit Comparison naming and WIKI section headers matching unit tier panels', () => {
    const compareHtml = renderToStaticMarkup(
      <MemoryRouter initialEntries={['/wiki/compare']}>
        <DataProvider>
          <UnitCompareV2 />
        </DataProvider>
      </MemoryRouter>,
    );
    expect(compareHtml).toContain('Unit Comparison');
    expect(compareHtml).not.toContain('Unit Compare');

    const headerHtml = renderToStaticMarkup(
      <MemoryRouter>
        <WikiSectionHeader title="Reforges" count={17} countLabel="reforges" accent="#c084fc" />
      </MemoryRouter>,
    );
    expect(headerHtml).toContain('class="wsh"');
    expect(headerHtml).toContain('class="wsh-sub"');
    expect(headerHtml).not.toContain('wsh-count');

    for (const Component of [MapsList, TraitsList]) {
      const html = renderToStaticMarkup(
        <MemoryRouter>
          <DataProvider>
            <Component />
          </DataProvider>
        </MemoryRouter>,
      );
      expect(html).toContain('class="wsh"');
    }

    const skinsHtml = renderToStaticMarkup(
      <MemoryRouter initialEntries={['/wiki/skins/Normie']}>
        <DataProvider>
          <Routes>
            <Route path="/wiki/skins/:category" element={<SkinsList />} />
          </Routes>
        </DataProvider>
      </MemoryRouter>,
    );
    expect(skinsHtml).toContain('class="wsh"');
  });

  it('reads Theme Studio section deep links from query params without crashing', () => {
    const html = renderToStaticMarkup(
      <MemoryRouter initialEntries={['/theme-editor?tab=surfaces']}>
        <DataProvider>
          <ThemeStudio />
        </DataProvider>
      </MemoryRouter>,
    );
    expect(html).toContain('Surfaces');
    expect(html).toContain('ts-live-chip');
  });
});
