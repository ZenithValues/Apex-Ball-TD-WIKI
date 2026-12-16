#!/usr/bin/env node
/**
 * ensure-overrides.mjs — `pretest` hook.
 *
 * public/overrides/staticOverrides.json is a gitignored build artifact (the
 * ~13.7 MB live-KV snapshot produced by bake-data.mjs), but several tests
 * read it straight from disk. On a fresh clone it does not exist yet, so
 * vitest would crash with ENOENT — bake it on demand before tests start.
 *
 * No-op when the snapshot is already present (local dev after a build, or CI
 * after the workflow's explicit bake step), so normal test runs stay offline
 * and fast. Fails loudly when the bake fails, matching bake-data.mjs policy.
 */
import { existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const TARGET = path.join(ROOT, 'public', 'overrides', 'staticOverrides.json');

if (existsSync(TARGET)) process.exit(0);

console.log('public/overrides/staticOverrides.json missing — baking live snapshot for tests…');
const res = spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'bake-data.mjs')], {
  stdio: 'inherit',
  cwd: ROOT,
});
if (res.status !== 0) {
  console.error('✗ Could not create public/overrides/staticOverrides.json.');
  console.error('  Run "node scripts/bake-data.mjs" manually (needs network access to the worker).');
  process.exit(res.status ?? 1);
}
