import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { BASE_UNITS } from '../../data/units';
import { dailySeed, seededSample, seededShuffle, scoreStamp, claimAttempt } from '../../utils/minigameAntiCheat';
import { awardTips } from '../../utils/tips';
import UnitIcon from '../../components/UnitIcon';
import useDailyClock from '../../hooks/useDailyClock';
import { MinigameHeader } from '../../components/minigames/MinigameChrome';
import '../../styles/site-panels.css';
import './MemoryMatch.css';
import './Minigames.css';

// MEMORY MATCH — arcade redesign (v2). Daily:16 unit-art pairs (32 cards),
// fresh shuffle every day. One daily run; tips awarded (never endless).
// Anti-cheat: deterministic daily seed + attempt claim + timing-checked score
// stamp. Game logic is unchanged from v1 — only the UI was rebuilt.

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
      { key: `${u.slug}-b`, pair: idx, unit: u },
    ]);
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
    const next = [...flipped, i];
    setFlipped(next);
    if (next.length === 2) {
      setMoves((m) => m + 1);
      setLock(true);
      const [a, b] = next;
      if (deck[a].pair === deck[b].pair) {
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
            import('../../utils/achievements').then((m) => { m.incrementStat?.('memory_perfect', 1); m.checkUnlocks?.(); }).catch(() => {});
          }
          try { localStorage.setItem(`apex-memory-${TODAY}`, 'done'); } catch {/* ignore */}
          setFinished(true);
        }
      } else {
        setTimeout(() => { setFlipped([]); setLock(false); }, 750);
      }
    }
  }

  return (
    <main id="main-content" className="mg-page mmx-page">
      <MinigameHeader
        kicker="Memory arcade"
        title="Memory Match"
        tagline="16 unit art pairs, fresh shuffle every day. Clear the board in as few moves as you can."
        note="Daily reset at 3PM EST · perfect boards earn bonus tips."
      />

      {/* Arcade HUD */}
      <div className="mmx-hud">
        <div className="mmx-counter">
          <span>Moves</span>
          <strong>{moves}</strong>
        </div>
        <div className="mmx-counter accent">
          <span>Pairs</span>
          <strong>{matched.length}<i> / {PAIRS}</i></strong>
        </div>
        <div className={`mmx-status ${finished ? 'clear' : ''}`}>
          {finished ? 'Board cleared ✓' : (TODAY ? `Daily · ${TODAY}` : 'Standby')}
        </div>
      </div>

      {!deck.length && (
        <section className="mmx-standby" aria-live="polite">
          Loading today&rsquo;s board…
        </section>
      )}

      {!!deck.length && (
        <section className="mmx-arena">
          <div className="mmx-grid" aria-label="Memory board">
            {deck.map((card, i) => {
              const isUp = flipped.includes(i) || matched.includes(card.pair);
              const isDone = matched.includes(card.pair);
              return (
                <button
                  key={card.key}
                  type="button"
                  className={`mmx-card ${isUp ? 'up' : ''} ${isDone ? 'done' : ''}`}
                  onClick={() => flip(i)}
                  aria-label={isUp ? card.unit.name : 'Hidden card'}
                >
                  <span className="mmx-inner">
                    <span className="mmx-face mmx-back" aria-hidden="true">
                      <span className="mmx-glyph">?</span>
                    </span>
                    <span className="mmx-face mmx-front">
                      <UnitIcon unit={card.unit} size={52} />
                      <span className="mmx-name">{card.unit.name}</span>
                    </span>
                  </span>
                </button>
              );
            })}
          </div>

          {finished && (
            <div className="mmx-clear">
              <strong>Board cleared · {moves} moves</strong>
              <p>Tips awarded. A new shuffle arrives with tomorrow&rsquo;s reset.</p>
              <div className="mmx-clear-actions">
                <Link className="hero-btn primary" to="/minigames">Play more minigames</Link>
                <Link className="hero-btn secondary" to="/achievements">View achievements</Link>
              </div>
            </div>
          )}
        </section>
      )}
    </main>);
}
