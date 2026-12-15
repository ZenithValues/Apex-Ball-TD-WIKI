// ============================================================================
// HINTS, kept as the in-game NAME for the shared tip wallet.
//
// This file no longer owns storage. `tips.js` is the single wallet (the operator
// confirmed the shop tips and the in-game hints are the same currency), so every
// function here is a re-export with the old names. Do not reintroduce a second
// balance key: that is exactly the bug this replaced.
// ============================================================================
import { TIPS_EVENT, loadTips, saveTips } from './tips';

export const HINTS_EVENT = TIPS_EVENT;

/** Current balance, i.e. the tip wallet the shop also reads. */
export function hintBalance() {
  return loadTips();
}

/** Grant tips earned in-game (e.g. on a daily win). Returns the new balance. */
export function grantHint(amount = 1) {
  const gained = Math.max(0, Math.floor(Number(amount) || 0));
  return gained > 0 ? saveTips(loadTips() + gained) : loadTips();
}

/** Spend one tip on an in-game hint. Returns true when it could be paid. */
export function spendHint(amount = 1) {
  const cost = Math.max(0, Math.floor(Number(amount) || 0));
  const balance = loadTips();
  if (balance < cost) return false;
  saveTips(balance - cost);
  return true;
}
