// ============================================================================
// BALLIONAIRE'S SHOW — daily trivia: Rich Ball asks 10 random questions about
// random units' stats at specific upgrade levels; 4 VERY believable choices.
// Question generation is deterministic per day (anti-cheat daily seed).
// ============================================================================

import { dailySeed, makeRng } from './minigameAntiCheat';
import { cycleDamage } from './unitStats';

// parseNumericish isn't exported from unitStats — local numeric parse.
function num(v) {
  if (v === null || v === undefined) return null;
  const head = String(v).split('→')[0].split('/')[0].split('-')[0].trim().replace(/[$,\s]/g, '');
  const m = head.match(/^([+-]?\d*\.?\d+)([kmbt])?$/i);
  if (!m) return null;
  const mult = { k: 1e3, m: 1e6, b: 1e9, t: 1e12 };
  const n = Number(m[1]) * (m[2] ? mult[m[2].toLowerCase()] : 1);
  return Number.isFinite(n) ? n : null;
}

function upgradeQuestion(unit, upgrade, levelIndex, kind) {
  if (kind === 'cooldown') {
    const v = num(upgrade?.cooldown);
    return v !== null ? { prompt: `What is ${unit.name}'s attack cooldown at level ${levelIndex + 1}?`, answer: `${upgrade.cooldown}`, value: v } : null;
  }
  if (kind === 'cost') {
    const v = num(upgrade?.costRaw ?? upgrade?.cost);
    return v !== null ? { prompt: `What does ${unit.name}'s upgrade level ${levelIndex + 1} cost?`, answer: String(upgrade.costRaw ?? upgrade.cost), value: v } : null;
  }
  const dmg = cycleDamage(upgrade);
  if (dmg !== null) {
    return { prompt: `How much damage per cycle does ${unit.name} deal at level ${levelIndex + 1}?`, answer: String(Math.round(dmg)), value: dmg };
  }
  return null;
}

/** Build one believable distractor value near the true one. */
function distractor(value, rng, allValues) {
  const near = allValues.filter((v) => v !== value && v > 0);
  if (near.length > 2 && rng() < 0.55) {
    // A REAL other stat — believable because it exists somewhere in the game.
    return near[Math.floor(rng() * near.length)];
  }
  const factor = [0.6, 0.75, 0.85, 1.15, 1.3, 1.6][Math.floor(rng() * 6)];
  return Math.max(1, Math.round(value * factor));
}

function formatValue(v, answerString) {
  // Keep close to the game's own formatting when possible.
  if (v >= 1e6) return `${Math.round(v / 1e5) / 10}M`;
  if (v >= 1e3) return `${Math.round(v / 1e2) / 10}k`;
  return String(Math.round(v * 100) / 100);
}

/**
 * Generate the 10 daily questions. Deterministic for a given day.
 * `units` = roster with upgrades arrays. Returns
 * [{ prompt, choices: [4 strings], correctIndex, unitName }].
 */
export function generateDailyQuestions(units, dateStr = new Date().toISOString().slice(0, 10), count = 10) {
  const rng = makeRng(dailySeed('ballinionaire', dateStr));
  const pool = (units || []).filter((u) => Array.isArray(u?.upgrades) && u.upgrades.length > 0);
  if (!pool.length) return [];

  const allValues = [];
  for (const u of pool) {
    for (const up of u.upgrades) {
      const d = cycleDamage(up);
      if (d !== null && d > 0) allValues.push(d);
      const c = num(up?.costRaw ?? up?.cost);
      if (c !== null && c > 0) allValues.push(c);
    }
  }

  const questions = [];
  const used = new Set();
  let guard = 0;
  while (questions.length < count && guard < count * 30) {
    guard += 1;
    const unit = pool[Math.floor(rng() * pool.length)];
    const levelIndex = Math.floor(rng() * unit.upgrades.length);
    const upgrade = unit.upgrades[levelIndex];
    const kind = ['damage', 'cooldown', 'cost'][Math.floor(rng() * 3)];
    const q = upgradeQuestion(unit, upgrade, levelIndex, kind);
    if (!q || used.has(q.prompt)) continue;
    used.add(q.prompt);

    const answerText = formatValue(q.value, q.answer);
    const choiceSet = new Set([answerText]);
    while (choiceSet.size < 4) {
      const d = distractor(q.value, rng, allValues);
      const t = formatValue(d, null);
      if (t !== answerText) choiceSet.add(t);
    }
    const distractors = [...choiceSet].filter((c) => c !== answerText);
    const correctIndex = Math.floor(rng() * 4);
    const choices = [...distractors];
    choices.splice(correctIndex, 0, answerText); // 3 distractors + answer at seeded slot
    questions.push({
      prompt: q.prompt,
      choices,
      correctIndex,
      unitName: unit.name,
      value: q.value,
    });
  }
  return questions;
}
