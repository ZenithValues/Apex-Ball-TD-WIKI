import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { BASE_UNITS } from '../../data/units';
import { generateDailyQuestions } from '../../utils/ballinionaire';
import { scoreStamp, claimAttempt } from '../../utils/minigameAntiCheat';
import { awardTips } from '../../utils/tips';
import { playSfx } from '../../utils/sfx';
import useDailyClock from '../../hooks/useDailyClock';
import PageIntro from '../../components/PageIntro';
import '../../styles/site-panels.css';
import './Ballinionaire.css';

// BALLIONAIRE'S SHOW, Rich Ball asks 10 random daily questions about random
// units' stats at specific upgrade levels. 4 very believable choices. One
// daily run; tips are awarded (never endless, this is a fixed 10-question set).

const ROUNDS = 10;

export default function Ballinionaire() {
  // Day key comes from the shared EST-aware clock (server-verified when the
  // worker answers), NOT from the device's UTC date. See hooks/useDailyClock.
  const { dayKey: TODAY } = useDailyClock();
  const questions = useMemo(
    () => (TODAY ? generateDailyQuestions(BASE_UNITS, TODAY, ROUNDS) : []),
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
    } catch { /* ignore */ }
  }, [TODAY]);

  useEffect(() => { answerStart.current = Date.now(); }, [qIndex]);

  function choose(i) {
    if (picked !== null || done || finished || !questions.length) return;
    const ms = Date.now() - answerStart.current;
    const correct = i === questions[qIndex].correctIndex;
    setPicked(i);
    playSfx(correct ? 'win' : 'lose');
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
        try { localStorage.setItem(`apex-ballq-${TODAY}`, 'done'); } catch { /* ignore */ }
        setDone(true);
        playSfx('achievement');
      } else {
        setQIndex((q) => q + 1);
        setPicked(null);
      }
    }, 850);
  }

  const q = questions[qIndex];

  // The day key now resolves asynchronously (server-verified clock), so the
  // question set can be empty for a frame or two. Never render an undefined
  // question — that was a crash waiting to happen.
  if (!TODAY || !questions.length || !q) {
    return (
      <main id="main-content" className="mg-page ballq-page">
        <PageIntro
          eyebrow="Daily game show"
          title="Ballinionaire's Show"
          actions={<Link className="hero-btn secondary" to="/minigames">All minigames</Link>}
        >
          Rich Ball asks 10 daily questions about real unit stats at exact upgrade levels. Pick the believable truth.
        </PageIntro>
        <section className="apx-panel" style={{ padding: '28px', textAlign: 'center' }}>
          <p style={{ margin: 0 }}>Loading today&rsquo;s show…</p>
        </section>
      </main>
    );
  }

  return (
    <main id="main-content" className="mg-page ballq-page">
      <PageIntro
        eyebrow="Daily game show"
        title="Ballinionaire's Show"
        actions={<Link className="hero-btn secondary" to="/minigames">All minigames</Link>}
      >
        Rich Ball asks 10 daily questions about real unit stats at exact upgrade levels. Pick the believable truth.
      </PageIntro>

      <div className="ballq-stage-row">
        <aside className="apx-wing ballq-host-card">
          <div className="apx-icon-tile ballq-host" aria-hidden="true">💰</div>
          <div>
            <div className="apx-kicker">Your host</div>
            <div className="apx-title">Rich Ball</div>
          </div>
          <div className="apx-cell accent" style={{ '--matrix-accent': '#fbbf24', width: '100%' }}>
            <span className="apx-cell-label">Score</span>
            <span className="apx-cell-value">{score} / {questions.length || 10}</span>
          </div>
        </aside>

        {(done || finished) && (
          <section className="apx-feature ballq-done" style={{ '--matrix-accent': '#fbbf24', flex: 1 }}>
            <div className="apx-kicker">Show's over</div>
            <h2 className="apx-display">You scored {score} / {questions.length || 10}</h2>
            <p className="ballq-done-sub">Tips awarded. New questions every day, anti-cheat daily seed.</p>
            <div className="ballq-done-actions">
              <Link className="hero-btn primary" to="/minigames">Play more minigames</Link>
              <Link className="hero-btn secondary" to="/theme-editor?tab=shop">Spend tips in the shop</Link>
            </div>
          </section>
        )}

        {!done && !finished && q && (
          <section className="apx-feature ballq-card" style={{ '--matrix-accent': '#fbbf24', flex: 1 }}>
            <div className="ballq-round">
              <span className="apx-pill" style={{ '--pill-glow': '#fbbf24' }}>Question {qIndex + 1} / {questions.length}</span>
              <span className="apx-pill" style={{ '--pill-glow': '#fb7185' }}>{q.unitName}</span>
            </div>
            <h2 className="apx-display ballq-prompt">{q.prompt}</h2>
            <div className="ballq-choices">
              {q.choices.map((c, i) => (
                <button
                  key={`${q.prompt}-${i}`}
                  type="button"
                  className={[
                    'apx-cell ballq-choice',
                    picked === i && i === q.correctIndex ? 'correct' : '',
                    picked === i && i !== q.correctIndex ? 'wrong' : '',
                    picked !== null && i === q.correctIndex ? 'reveal' : '',
                  ].join(' ')}
                  onClick={() => choose(i)}
                  disabled={picked !== null}
                >
                  <span className="apx-cell-value">{c}</span>
                </button>
              ))}
            </div>
          </section>
        )}

        {!done && !finished && !q && (
          <section className="apx-feature ballq-done" style={{ flex: 1 }}>
            <p className="ballq-done-sub">Question data unavailable, the unit roster failed to load.</p>
          </section>
        )}
      </div>
    </main>
  );
}
