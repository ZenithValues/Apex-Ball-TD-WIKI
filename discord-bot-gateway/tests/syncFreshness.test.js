import test from 'node:test';
import assert from 'node:assert/strict';
import { ApexBotSync, buildCatalogFromBundle } from '../src/apexSync.js';

function bundle(version) {
  return {
    __v: version,
    valueOverrides: {
      nightmare: { name: 'Nightmare', baseValue: version * 1000, gems: version * 1000 },
    },
  };
}

function makeFetch({ version = 5, etag = 'W/"5"', status304 = false, failVersion = false } = {}) {
  const state = { version, status304, failVersion, bundleFetches: 0, versionFetches: 0 };
  const fetchImpl = async (url) => {
    const target = String(url);
    if (target.endsWith('/overrides/version')) {
      state.versionFetches += 1;
      if (state.failVersion) return { ok: false, status: 503, json: async () => null, headers: { get: () => null } };
      return { ok: true, status: 200, json: async () => ({ version: state.version }), headers: { get: () => null } };
    }
    if (target.endsWith('/overrides')) {
      state.bundleFetches += 1;
      if (state.status304) return { ok: false, status: 304, json: async () => null, headers: { get: () => etag } };
      return {
        ok: true,
        status: 200,
        json: async () => bundle(state.version),
        headers: { get: (key) => (key === 'etag' ? etag : null) },
      };
    }
    return { ok: false, status: 404, json: async () => null, headers: { get: () => null } };
  };
  return { state, fetchImpl };
}

test('bundle syncs on first run, skips while the version is unchanged, refetches on bump', async () => {
  const { state, fetchImpl } = makeFetch({ version: 5 });
  const sync = new ApexBotSync({ apexDbUrl: 'https://db.test', botSecret: '', fetchImpl });

  await sync.syncOnce();
  assert.equal(state.bundleFetches, 1, 'first sync must pull the bundle');
  assert.equal(sync.catalog.version, 5);
  assert.ok(sync.bundleFetchedAt > 0);

  await sync.syncOnce();
  assert.equal(state.bundleFetches, 1, 'unchanged version within the forced window must not refetch');

  state.version = 6;
  await sync.syncOnce();
  assert.equal(state.bundleFetches, 2, 'a version bump must refetch immediately');
  assert.equal(sync.catalog.version, 6);
  assert.equal(sync.catalog.entriesBySlug.get('nightmare').value.baseValue, 6000, 'values refresh with the bundle');
});

test('ETag 304 keeps the fresh catalog and the forced window prevents silent staleness', async () => {
  const { state, fetchImpl } = makeFetch({ version: 5, status304: true });
  const sync = new ApexBotSync({ apexDbUrl: 'https://db.test', botSecret: '', fetchImpl });

  // Preload a catalog as if a previous fetch succeeded, then let the window lapse.
  sync.catalog = buildCatalogFromBundle(bundle(4));
  sync.lastBundleVersion = 4;
  sync.bundleFetchedAt = Date.now() - 11 * 60_000;

  await sync.syncOnce();
  assert.equal(state.bundleFetches, 1, 'forced refresh after 10 minutes must revalidate');
  assert.equal(sync.catalog.version, 4, '304 keeps the previous catalog untouched');
  assert.ok(sync.bundleFetchedAt >= Date.now() - 5_000, 'successful revalidation updates the timestamp');

  // A fresh fetch (no 304) after another lapse rebuilds the catalog.
  state.version = 9;
  state.status304 = false;
  sync.bundleFetchedAt = Date.now() - 11 * 60_000;
  await sync.syncOnce();
  assert.equal(sync.catalog.version, 9);
});

test('version endpoint failures fall back to the forced-refresh schedule instead of hammering', async () => {
  const { state, fetchImpl } = makeFetch({ failVersion: true });
  const sync = new ApexBotSync({ apexDbUrl: 'https://db.test', botSecret: '', fetchImpl });
  await sync.syncOnce();
  assert.equal(state.bundleFetches, 1, 'unreachable version endpoint still pulls the bundle once');
  await sync.syncOnce();
  assert.equal(state.bundleFetches, 1, 'no repeated hammering while the window is fresh');
});
