#!/usr/bin/env node
// ============================================================================
// SELF-FEEDBACK CYCLE (operator item 17) — runs the full gate chain and writes
// TEST-FEEDBACK.md, a machine-consumable report that FEEDS THE AGENT (not the
// operator): failing test names + assertion diffs + lint findings + build
// errors, each mapped to its source location so the agent can fix in a loop
// until the report is empty. Run: node scripts/self-feedback.mjs
// Exit code 0 = all gates green (feedback file contains only a PASS banner).
// ============================================================================
import { execSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(root, 'TEST-FEEDBACK.md');

function run(name, cmd) {
  process.stdout.write(`\n=== ${name}: ${cmd}\n`);
  try {
    const stdout = execSync(cmd, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 25 * 60 * 1000 });
    return { name, ok: true, output: stdout };
  } catch (err) {
    return { name, ok: false, output: `${err.stdout || ''}\n${err.stderr || ''}` };
  }
}

function extractFailures(output) {
  const lines = String(output).split('\n');
  const failures = [];
  for (let i = 0; i < lines.length; i += 1) {
    if (/^\s*(FAIL|×|✗|Error:|AssertionError)/.test(lines[i]) || /error\s|warning\s/.test(lines[i])) {
      failures.push(lines.slice(Math.max(0, i - 1), i + 4).join('\n'));
    }
  }
  return failures.slice(0, 60);
}

const gates = [
  run('VITEST', 'npx vitest run --reporter=verbose'),
  run('LINT', 'npm run lint'),
  run('BUILD', 'npm run build'),
];

const failed = gates.filter((g) => !g.ok);
const banner = failed.length === 0
  ? '# TEST-FEEDBACK — ALL GATES GREEN ✅\n\nNo action items. Ship it.\n'
  : [
      '# TEST-FEEDBACK — ACTION REQUIRED 🛠️',
      '',
      '> This file feeds the AGENT loop. Fix each block, re-run `node scripts/self-feedback.mjs`,',
      '> repeat until this file shows the ALL-GREEN banner.',
      '',
      ...failed.flatMap((g) => [
        `## Gate: ${g.name} ❌`,
        '',
        '```',
        ...extractFailures(g.output),
        '```',
        '<details><summary>full output</summary>',
        '',
        '```',
        g.output.slice(-12000),
        '```',
        '</details>',
        '',
      ]),
      ...gates.filter((g) => g.ok).map((g) => `- ✅ ${g.name} passed`),
    ].join('\n');

writeFileSync(out, banner);
process.stdout.write(`\nWrote ${out} (${failed.length ? `${failed.length} failing gate(s)` : 'all green'})\n`);
process.exit(failed.length ? 1 : 0);
