import { afterEach, describe, expect, it, vi } from 'vitest';

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.resetModules();
});

async function setupBuild({ consented = false, disabled = false, host = 'apexballvalueswiki.github.io' } = {}) {
  if (disabled) vi.stubEnv('VITE_ADS_ENABLED', 'false');
  else vi.stubEnv('VITE_ADS_ENABLED', 'true');
  const dispatchEvent = vi.fn();
  vi.stubGlobal('window', { location: { hostname: host }, dispatchEvent });
  vi.stubGlobal('document', { querySelectorAll: () => [] });
  vi.stubGlobal('localStorage', {
    getItem: (k) => (k === 'apex-privacy-choice-v2'
      ? JSON.stringify({ version: 2, localStats: consented, ads: consented })
      : null),
    setItem: vi.fn(),
    removeItem: vi.fn(),
  });
  return import('./ads');
}

describe('AdsTerra always-on and kill-switch gates', () => {
  it('renders ads automatically on production and Test Realm even without Privacy Choices opt-in', async () => {
    for (const host of ['apexballvalueswiki.github.io', 'zenithvalues.github.io']) {
      vi.resetModules();
      const ads = await setupBuild({ consented: false, host });
      ads.setAdsEnabled(true);
      ads.setAdsRoute('/');
      expect(ads.areAdsAllowed()).toBe(true);
      ads.setAdsRoute('/values/calculator');
      expect(ads.areAdsAllowed()).toBe(true);
    }
  });

  it('respects VITE_ADS_ENABLED=false kill switch even with consent', async () => {
    const ads = await setupBuild({ consented: true, disabled: true });
    ads.setAdsEnabled(true);
    ads.setAdsRoute('/');
    expect(ads.ADS_LAUNCH_READY).toBe(false);
    expect(ads.areAdsAllowed()).toBe(false);
  });

  it('stays off during maintenance mode and on unknown hosts', async () => {
    const prod = await setupBuild({ consented: true, host: 'apexballvalueswiki.github.io' });
    prod.setAdsEnabled(false);
    prod.setAdsRoute('/');
    expect(prod.areAdsAllowed()).toBe(false);

    vi.resetModules();
    const local = await setupBuild({ consented: true, host: 'localhost' });
    local.setAdsEnabled(true);
    local.setAdsRoute('/');
    expect(local.areAdsAllowed()).toBe(false);
  });

  it('never allows ads on legal or admin routes', async () => {
    const ads = await setupBuild({ consented: false });
    ads.setAdsEnabled(true);
    for (const p of ['/about', '/contact', '/privacy', '/cookies', '/admin']) {
      ads.setAdsRoute(p);
      expect(ads.areAdsAllowed()).toBe(false);
    }
  });
});
