// Guards the copy rules in copyConventions.md so the P1-9 drift cannot return.
import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = new URL('../../', import.meta.url).pathname;
const SKIP = new Set(['data', 'test', '__tests__']);

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    const st = statSync(p);
    if (st.isDirectory()) { if (!SKIP.has(name)) walk(p, out); continue; }
    if (/\.(jsx|js)$/.test(name) && !/\.test\.js$/.test(name)) out.push(p);
  }
  return out;
}

const files = walk(join(ROOT, 'src'));

describe('copy conventions', () => {
  it('never ships a three-dot ellipsis in visible text', () => {
    const bad = [];
    for (const f of files) {
      const src = readFileSync(f, 'utf8');
      // quoted strings and JSX text only, spread operators excluded
      // Only the strings a visitor reads: placeholder/title/aria-label props,
      // and JSX text nodes. Code comments, URLs and MIME prefixes are exempt.
      const visible = src.matchAll(
        /(?:placeholder|title|aria-label|alt|label)\s*=\s*"([^"\n]*?)\.\.\."|>([^<>{}\n]*?)\.\.\.</g,
      );
      for (const m of visible) {
        const frag = m[1] ?? m[2] ?? '';
        if (!frag || /^[.,]/.test(frag) || /data:image\/|https?:/.test(frag)) continue;
        bad.push(`${f.replace(ROOT, '')}: ${frag}...`);
      }
    }
    expect(bad).toEqual([]);
  });

  it('uppercases section labels in CSS, never in the source string', () => {
    // Top-level nav labels render uppercase, but the stored string stays
    // sentence case so the accessible name is a word, not spelled letters.
    const nav = readFileSync(join(ROOT, 'src/config/navigation.js'), 'utf8');
    const caps = [...nav.matchAll(/^\s{4}label:\s*'([^']{2,})'/gm)]
      .map((m) => m[1])
      .filter((l) => l === l.toUpperCase() && /[A-Z]{3}/.test(l));
    expect(caps).toEqual([]);
    const css = readFileSync(join(ROOT, 'src/components/Header.css'), 'utf8');
    expect(css).toMatch(/\.nav-item-label\s*\{[^}]*text-transform:\s*uppercase/);
  });
});
