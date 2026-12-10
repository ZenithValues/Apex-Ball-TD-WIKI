// SINGLE SOURCE OF TRUTH for "which daily puzzle is it right now?"
// ---------------------------------------------------------------------------
// Before this hook, three games used utils/globalTime + getDailyKey (correct:
// server-verified clock, 3PM EST rollover) while Ballinionaire and Memory Match
// keyed off `new Date().toISOString().slice(0,10)` — the DEVICE clock at UTC
// midnight. Two consequences: the games rolled over at different moments, and a
// visitor with a wrong system date could pull a different puzzle than everyone
// else.
//
// Every daily minigame now reads its day key from here, so they all flip at the
// same instant and none of them trust the device clock once the worker answers.
import { useEffect, useState } from 'react';
import { fetchGlobalTimeMs } from '../utils/globalTime';
import { getDailyKey } from '../utils/ballKnowledgeTime';

const TICK_MS = 15000;

function snapshot(ms, source) {
  return {
    status: 'ready',
    dayKey: getDailyKey(ms),
    verifiedMs: ms,
    verifiedPerf: typeof performance !== 'undefined' ? performance.now() : Date.now(),
    source,
  };
}

export default function useDailyClock() {
  // Provisional device-clock value so the first paint has a usable day key;
  // it is replaced by the worker's time as soon as /time answers.
  const [state, setState] = useState(() => ({
    ...snapshot(Date.now(), 'Device clock (pending verification)'),
    status: 'syncing',
  }));

  useEffect(() => {
    let cancelled = false;
    fetchGlobalTimeMs()
      .then(({ ms, source }) => {
        if (!cancelled) setState(snapshot(ms, source));
      })
      .catch(() => {
        if (!cancelled) setState(snapshot(Date.now(), 'Device clock (fallback)'));
      });
    return () => { cancelled = true; };
  }, []);

  // Roll over on the EST boundary even if the tab was asleep or left open for
  // hours: recompute from the verified timestamp rather than from a timer count.
  useEffect(() => {
    const id = setInterval(() => {
      setState((prev) => {
        const nowMs = prev.verifiedMs + (performance.now() - prev.verifiedPerf);
        const dayKey = getDailyKey(nowMs);
        return dayKey === prev.dayKey ? prev : { ...prev, dayKey };
      });
    }, TICK_MS);
    return () => clearInterval(id);
  }, []);

  return state;
}
