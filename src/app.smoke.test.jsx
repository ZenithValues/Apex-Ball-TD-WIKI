import React from 'react';
import { describe, it, expect } from 'vitest';
import { renderToString } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { DataProvider } from './context/DataContext';
import App from './App';
import { mergeTheme } from './config/theme';
import { TermTip } from './components/StatMeta';
import Terms from './pages/Terms';
import BugReport from './pages/bugs/BugReport';

// Smoke test: every public page must render WITHOUT a runtime crash.
// Catches "black screen" regressions (a crash above the ErrorBoundary or
// during render leaves the page empty).
describe('app smoke render', () => {
  const routes = ['/', '/values', '/values/calculator', '/wiki', '/theme-editor', '/credits', '/bug-report', '/achievements', '/privacy', '/terms'];

  for (const route of routes) {
    it(`renders ${route} without crashing`, () => {
      const html = renderToString(
        <MemoryRouter initialEntries={[route]}>
          <DataProvider>
            <App />
          </DataProvider>
        </MemoryRouter>
      );
      expect(html.length).toBeGreaterThan(200);
    });
  }

  it('keeps completionist reward mode valid in theme merging', () => {
    const clean = mergeTheme({ rewards: { mode: 'completionist', color: '#ffd166', density: 0.7, intensity: 0.8 } });
    expect(clean.rewards.mode).toBe('completionist');
  });

  it('renders Terms page with deep-link section anchors and index links', () => {
    const html = renderToString(
      <MemoryRouter initialEntries={['/terms#estimates']}>
        <Terms />
      </MemoryRouter>
    );
    expect(html).toContain('id="estimates"');
    expect(html).toContain('href="#estimates"');
    expect(html).toContain('id="responsible-use"');
  });

  it('renders BugReport with severity, frequency, device, and redacted explanation inputs', () => {
    const html = renderToString(
      <MemoryRouter initialEntries={['/bug-report']}>
        <DataProvider>
          <BugReport />
        </DataProvider>
      </MemoryRouter>
    );
    expect(html).toContain('id="bug-severity"');
    expect(html).toContain('id="bug-frequency"');
    expect(html).toContain('id="bug-device"');
    expect(html).toContain('id="bug-explanation"');
  });

  it('renders TermTip as an interactive accessible control', () => {
    const html = renderToString(<TermTip term="gems">Gems</TermTip>);
    expect(html).toContain('role="button"');
    expect(html).toContain('aria-expanded="false"');
  });
});
