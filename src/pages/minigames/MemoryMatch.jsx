import { iconText as __iconText } from "../../components/IconText";import { useEffect, useMemo, useState } from 'react';
import { BASE_UNITS } from '../../data/units';
import { dailySeed, seededSample, seededShuffle, scoreStamp, claimAttempt } from '../../utils/minigameAntiCheat';
import { awardTips } from '../../utils/tips';
import { playSfx } from '../../utils/sfx';
import UnitIcon from '../../components/UnitIcon';
import useDailyClock from '../../hooks/useDailyClock';
import { MinigameHeader, MinigameStats, MinigamePanel } from '../../components/minigames/MinigameChrome';
import '../../styles/site-panels.css';
import './MemoryMatch.css';
import './Minigames.css';

// MEMORY MATCH, daily: 16 unit-art pairs (32 cards), fresh shuffle every day.
// One daily run; tips awarded (never endless). Anti-cheat: deterministic daily
// seed + attempt claim + timing-checked score stamp.

const PAIRS = 16;

export default function MemoryMatch() {
  // Day key comes from the shared EST-aware clock (server-verified when the
  // worker answers), NOT from the device's UTC date. See hooks/useDailyClock.
  const { dayKey: TODAY } = useDailyClock();
  const deck = useMemo(() => {
    if (!TODAY) return [];
    const pool = BASE_UNITS.filter((u) => u.slug && u.name);
    const picked = seededSample(pool, PAIRS, dailySeed('memory-match', TODAY));
    const cards = picked.flatMap((u, idx) => [
    { key: `${u.slug}-a`, pair: idx, unit: u },
    { key: `${u.slug}-b`, pair: idx, unit: u }]
    );
    return seededShuffle(cards, dailySeed('memory-match-shuffle', TODAY));
  }, [TODAY]);

  const [flipped, setFlipped] = useState([]); // indices
  const [matched, setMatched] = useState([]); // pair ids
  const [moves, setMoves] = useState(0);
  const [lock, setLock] = useState(false);
  const [finished, setFinished] = useState(false);

  // Re-check "already played today" whenever the day key resolves or rolls over.
  useEffect(() => {
    if (!TODAY) return;
    try {
      setFinished(localStorage.getItem(`apex-memory-${TODAY}`) === 'done');
    } catch {/* ignore */}
  }, [TODAY]);
  const startTime = useMemo(() => Date.now(), []);

  function flip(i) {
    if (lock || finished || flipped.includes(i) || matched.includes(deck[i].pair)) return;
    playSfx('flip');
    const next = [...flipped, i];
    setFlipped(next);
    if (next.length === 2) {
      setMoves((m) => m + 1);
      setLock(true);
      const [a, b] = next;
      if (deck[a].pair === deck[b].pair) {
        playSfx('coin');
        const nextMatched = [...matched, deck[a].pair];
        setMatched(nextMatched);
        setFlipped([]);
        setLock(false);
        import('../../utils/achievements').then((m) => {
          m.incrementStat?.('memory_matches', 1);
          m.checkUnlocks?.();
        }).catch(() => {});
        if (nextMatched.length === PAIRS) {
          const ms = Date.now() - startTime;
          const stamp = scoreStamp('memory-match', TODAY, Math.max(1, 120 - moves), [{ ms: ms / Math.max(1, moves), correct: true }]);
          if (claimAttempt('memory-match', TODAY) && stamp.integrity) {
            awardTips(Math.max(10, 60 - moves), { endless: false });
          }
          if (moves < 20) {
            import('../../utils/achievements').then((m) => {m.incrementStat?.('memory_perfect', 1);m.checkUnlocks?.();}).catch(() => {});
          }
          try {localStorage.setItem(`apex-memory-${TODAY}`, 'done');} catch {/* ignore */}
          setFinished(true);
          playSfx('achievement');
        }
      } else {
        setTimeout(() => {setFlipped([]);setLock(false);}, 750);
      }
    }
  }

  return (
    <main id="main-content" className="mg-page mm-page" style={{ "--mg-game-tint": "#f472b6" }}>
      <MinigameHeader
        kicker="Memory arcade"
        title="Memory Match"
        tagline="16 unit art pairs, fresh shuffle every day. Match them all in as few moves as you can."
        note="Daily reset at 3PM EST · perfect boards earn tips for the Rewards Shop."
      />

      <MinigameStats items={[
      { label: 'Moves', value: moves },
      { label: 'Pairs', value: `${matched.length}/${PAIRS}`, accent: true }]
      } />

      <MinigamePanel
        className="mm-vault"
        kicker="Daily board"
        title={`Memory match · ${TODAY || 'today'}`}
        actions={finished ? <span className="apx-pill" style={{ '--pill-glow': '#34d399' }}>Daily complete ✓</span> : null}
      >

        <div className="mm-grid" aria-label="Memory board">
          {deck.map((card, i) => {
            const isUp = flipped.includes(i) || matched.includes(card.pair);
            return (
              <button
                key={card.key}
                type="button"
                className={`mm-card ${isUp ? 'up' : ''} ${matched.includes(card.pair) ? 'matched' : ''}`}
                onClick={() => flip(i)}
                aria-label={isUp ? card.unit.name : 'Hidden card'}
              >
                {isUp ?
                <>
                    <UnitIcon unit={card.unit} size={56} />
                    <span className="mm-name">{__iconText(card.unit.name)}</span>
                  </> :

                <span className="mm-back">?</span>
                }
              </button>);

          })}
        </div>

        {finished &&
        <p className="mm-notice">Daily board complete, tips awarded. Come back tomorrow for a new shuffle.</p>
        }
      </MinigamePanel>
    </main>);

}
