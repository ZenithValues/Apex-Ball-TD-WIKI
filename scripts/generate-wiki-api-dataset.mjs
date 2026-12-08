#!/usr/bin/env node
// ============================================================================
// WIKI API DATASET BAKER (2026-12-07)
// Bundles the static data layer (src/data/units.js + taxonomy) with esbuild,
// serializes a structured per-page dataset, and writes:
//   dist/wiki-api-dataset.json   <- upload to the worker (PUT /admin/api-dataset)
// It runs at the END of `npm run build` and NEVER fails the build (the WIKI
// API serves 'partial' data from live overrides if the snapshot is missing).
//
// Upload (owner session required; see DEPLOY-NOTES-WORKER.md):
//   node scripts/generate-wiki-api-dataset.mjs --upload
// ============================================================================

import { execFileSync } from 'node:child_process';
import { writeFileSync, mkdirSync, existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const tmpDir = join(root, 'node_modules', '.cache');
const tmpBundle = join(tmpDir, 'wiki-api-dataset-bundle.mjs');

function failSoft(msg) {
  console.warn(`[wiki-api-dataset] skipped: ${msg}`);
  process.exit(0);
}

try {
  mkdirSync(tmpDir, { recursive: true });
  // Bundle the data layer to a single Node-importable ESM file.
  const esbuild = join(root, 'node_modules', 'esbuild', 'bin', 'esbuild');
  const entry = join(root, 'src', 'data', 'units.js');
  if (!existsSync(entry)) failSoft('src/data/units.js missing');
  if (!existsSync(esbuild)) failSoft('esbuild not installed (run npm i)');
  execFileSync(esbuild, [
    entry, '--bundle', '--format=esm', '--platform=node',
    `--outfile=${tmpBundle}`,
  ], { stdio: 'pipe' });

  const mod = await import(pathToFileURL(tmpBundle).href);
  const units = mod.ALL_UNITS || mod.BASE_UNITS || [];
  const shiny = mod.SHINY_UNITS || [];

  const pick = (u) => ({
    slug: u.slug,
    name: u.name,
    rarity: u.rarity,
    type: u.type || null,
    released: u.released || null,
    shiny: Boolean(u.shiny),
    cost: u.cost ?? null,
    placement: u.placement ?? null,
    min_max_stats: u.min_max_stats || null,
    upgrades: Array.isArray(u.upgrades)
      ? u.upgrades.map((up) => ({
          level: up.level, label: up.label, isMax: up.isMax || false,
          cost: up.cost ?? null, cooldown: up.cooldown ?? null, range: up.range ?? null,
          stats: up.stats || null, dps: up.dps || null, costPerDps: up.costPerDps ?? null,
          description: up.description || null,
          attacks: Array.isArray(up.attacks) ? up.attacks.map((a) => ({ label: a.label, stats: a.stats || null })) : null,
        }))
      : [],
    value: u.value ?? null,
    demand: u.demand ?? null,
    scarcity: u.scarcity ?? null,
  });

  const dataset = {
    api: 'apex-wiki-v2',
    generatedAt: new Date().toISOString(),
    dataset: 'full',
    units: [...units, ...shiny].map(pick),
    items: [],
  };

  // Items: best-effort from src/data/itemGroups (config) — safe to be empty.
  try {
    const groupsEntry = join(root, 'src', 'data', 'itemGroups.js');
    if (existsSync(groupsEntry)) {
      execFileSync(esbuild, [groupsEntry, '--bundle', '--format=esm', '--platform=node', `--outfile=${join(tmpDir, 'wiki-api-items-bundle.mjs')}`], { stdio: 'pipe' });
      const itemsMod = await import(pathToFileURL(join(tmpDir, 'wiki-api-items-bundle.mjs')).href);
      const flat = [];
      const collect = (v) => {
        if (Array.isArray(v)) v.forEach(collect);
        else if (v && typeof v === 'object') {
          if (v.slug && (v.name || v.title)) flat.push({ slug: v.slug, name: v.name || v.title, group: v.group || v.section || null, rarity: v.rarity || null, value: v.value ?? null, description: v.description || null });
          else Object.values(v).forEach(collect);
        }
      };
      collect(itemsMod);
      dataset.items = flat.slice(0, 2000);
    }
  } catch { /* items optional */ }

  const distDir = join(root, 'dist');
  mkdirSync(distDir, { recursive: true });
  const outPath = join(distDir, 'wiki-api-dataset.json');
  writeFileSync(outPath, JSON.stringify(dataset));
  console.log(`[wiki-api-dataset] wrote ${outPath} (${dataset.units.length} units, ${dataset.items.length} items)`);

  if (process.argv.includes('--upload')) {
    const base = process.env.APEX_DB_URL || 'https://apex-db.apexballtd-admin.workers.dev';
    const email = process.env.APEX_ADMIN_EMAIL;
    const passcode = process.env.APEX_ADMIN_PASSCODE;
    if (!email || !passcode) {
      console.warn('[wiki-api-dataset] upload needs APEX_ADMIN_EMAIL + APEX_ADMIN_PASSCODE env (never commit them)');
      process.exit(0);
    }
    const res = await fetch(`${base}/admin/api-dataset`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        'x-admin-email': email,
        'x-admin-passcode': passcode,
      },
      body: JSON.stringify(dataset),
    });
    console.log(`[wiki-api-dataset] upload ${res.status}`);
  }
} catch (err) {
  failSoft(err?.message || String(err));
}
