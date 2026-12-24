import { Link } from 'react-router-dom';
import { useEffect, useMemo, useRef, useState } from 'react';
import { BASE_UNITS } from '../../data/units';
import { generateDailyQuestions } from '../../utils/ballinionaire';
import { scoreStamp, claimAttempt } from '../../utils/minigameAntiCheat';
import { awardTips } from '../../utils/tips';
import useDailyClock from '../../hooks/useDailyClock';
import { MinigameHeader } from '../../components/minigames/MinigameChrome';
import '../../styles/site-panels.css';
import './Ballinionaire.css';
import './Minigames.css';

// BALLIONAIRE'S SHOW — game-show redesign (v2). Rich Ball asks 10 random
// daily questions about random units' stats at specific upgrade levels.
// 4 very believable choices. One daily run; tips are awarded (never endless,
// this is a fixed 10-question set). Game logic — seeding, anti-cheat,
// scoring, tips — is unchanged from v1; only the UI was rebuilt.

const ROUNDS = 10;
const LETTERS = ['A', 'B', 'C', 'D'];

export default function Ballinionaire() {
  // Day key comes from the shared EST-aware clock (server-verified when the
  // worker answers), NOT from the device's UTC date. See hooks/useDailyClock.
  const { dayKey: TODAY } = useDailyClock();
  const questions = useMemo(
    () => TODAY ? generateDailyQuestions(BASE_UNITS, TODAY, ROUNDS) : [],
    [TODAY]
  );
  const [qIndex, setQIndex] = useState(0);
  const [picked, setPicked] = useState(null);
  const [score, setScore] = useState(0);
  const [done, setDone] = useState(false);
  const [log, setLog] = useState([]);
  const answerStart = useRef(Date.now());
  const [finished, setFinished] = useState(false);

  // Re-check "already played today" whenever the day key resolves or rolls over.
  useEffect(() => {
    if (!TODAY) return;
    try {
      setFinished(localStorage.getItem(`apex-ballq-${TODAY}`) === 'done');
    } catch {/* ignore */}
  }, [TODAY]);

  useEffect(() => { answerStart.current = Date.now(); }, [qIndex]);

  function choose(i) {
    if (picked !== null || done || finished || !questions.length) return;
    const ms = Date.now() - answerStart.current;
    const correct = i === questions[qIndex].correctIndex;
    setPicked(i);
    if (correct) setScore((s) => s + 1);
    setLog((l) => [...l, { ms, correct }]);
    if (correct) {
      import('../../utils/achievements').then((m) => { m.incrementStat?.('ballq_correct', 1); m.checkUnlocks?.(); }).catch(() => {});
    }

    setTimeout(() => {
      if (qIndex + 1 >= questions.length) {
        const finalScore = score + (correct ? 1 : 0);
        const stamp = scoreStamp('ballinionaire', TODAY, finalScore, [...log, { ms, correct }]);
        if (claimAttempt('ballinionaire', TODAY) && stamp.integrity) {
          const earned = finalScore * 3 + 5;
          awardTips(earned, { endless: false });
        }
        if (finalScore === questions.length) {
          import('../../utils/achievements').then((m) => { m.incrementStat?.('ballq_perfect', 1); m.checkUnlocks?.(); }).catch(() => {});
        }
        try { localStorage.setItem(`apex-ballq-${TODAY}`, 'done'); } catch {/* ignore */}
        setDone(true);
      } else {
        setQIndex((q) => q + 1);
        setPicked(null);
      }
    }, 850);
  }

  const q = questions[qIndex];
  const total = questions.length || ROUNDS;

  // The day key resolves asynchronously (server-verified clock), so the
  // question set can be empty for a frame or two. Never render an undefined
  // question — that was a crash waiting to happen.
  if (!TODAY || !questions.length || !q) {
    return (
      <main id="main-content" className="mg-page show-page">
        <MinigameHeader
          kicker="Live from the studio"
          title="Ballionaire's Show"
          tagline="Rich Ball hosts 10 daily questions about real unit stats at exact upgrade levels. Pick the believable truth."
          note="Daily reset at 3PM EST · every correct answer earns tips."
        />
        <section className="show-standby" aria-live="polite">
          <span className="show-live" aria-hidden="true">ON AIR</span>
          <p>Rolling today&rsquo;s questions…</p>
        </section>
      </main>);
  }

  return (
    <main id="main-content" className="mg-page show-page">
      <MinigameHeader
        kicker="Live from the studio"
        title="Ballionaire's Show"
        tagline="Rich Ball hosts 10 daily questions about real unit stats at exact upgrade levels. Pick the believable truth."
        note="Daily reset at 3PM EST · every correct answer earns tips."
      />

      {/* Studio scorebar: host, round strip, live score */}
      <div className="show-scorebar">
        <div className="show-host-chip">
          <span className="show-host-avatar" aria-hidden="true">RB</span>
          <span className="show-host-copy">
            <span className="show-kicker">Your host</span>
            <strong>Rich Ball</strong>
          </span>
        </div>
        <div className="show-progress" role="img" aria-label={`Question ${Math.min(log.length + 1, total)} of ${total}`}>
          {questions.map((_, i) => (
            <i
              key={i}
              className={
                i < log.length
                  ? (log[i].correct ? 'hit' : 'miss')
                  : (i === log.length && !done && !finished ? 'now' : '')
              }
            />
          ))}
        </div>
        <div className="show-score">
          <span className="show-kicker">Score</span>
          <strong>{score}<i> / {total}</i></strong>
        </div>
      </div>

      {(done || finished) && (
        <section className="show-end">
          <span className="show-live off">{done ? "SHOW'S OVER" : 'PLAYED TODAY'}</span>
          {done ? (
            <>
              <h2 className="show-final">{score} <i>/ {total}</i></h2>
              <div className="show-stars" aria-label={`${score} of ${total} correct`}>
                {Array.from({ length: total }, (_, i) => (
                  <span key={i} className={i < score ? 'on' : ''} aria-hidden="true">★</span>
                ))}
              </div>
              <p className="show-end-note">Tips awarded. New questions tomorrow — anti-cheat daily seed.</p>
            </>
          ) : (
            <p className="show-end-note">You already played today&rsquo;s show. Come back after the daily reset.</p>
          )}
          <div className="show-actions">
            <Link className="hero-btn primary" to="/minigames">Play more minigames</Link>
            <Link className="hero-btn secondary" to="/achievements">View achievements</Link>
          </div>
        </section>
      )}

      {!done && !finished && q && (
        <section className="show-stage">
          <div className="show-stage-head">
            <span className="show-live">ON AIR</span>
            <span className="show-q-count">QUESTION {qIndex + 1} / {total}</span>
          </div>
          <span className="show-subject">About: {q.unitName}</span>
          <h2 className="show-prompt">{q.prompt}</h2>
          <div className="show-buzzers">
            {q.choices.map((c, i) => {
              const state =
                picked === i && i === q.correctIndex ? 'hit' :
                picked === i && i !== q.correctIndex ? 'miss' :
                picked !== null && i === q.correctIndex ? 'reveal' : '';
              return (
                <button
                  key={`${q.prompt}-${i}`}
                  type="button"
                  className={`show-buzzer ${state}`}
                  data-key={LETTERS[i]}
                  onClick={() => choose(i)}
                  disabled={picked !== null}
                >
                  <span className="show-letter">{LETTERS[i]}</span>
                  <span className="show-answer">{c}</span>
                </button>
              );
            })}
          </div>
          <p className="show-footnote">One run per day · seeded per day · anti-cheat stamped</p>
        </section>
      )}

      {!done && !finished && !q && (
        <section className="show-standby">
          <p>Question data unavailable — the unit roster failed to load.</p>
        </section>
      )}
    </main>);
}
