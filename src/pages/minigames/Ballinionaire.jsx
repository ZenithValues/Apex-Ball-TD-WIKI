import { useEffect, useMemo, useRef, useState } from 'react';
import { BASE_UNITS } from '../../data/units';
import { generateDailyQuestions } from '../../utils/ballinionaire';
import { dailySeed, scoreStamp, claimAttempt, makeRng } from '../../utils/minigameAntiCheat';
import { awardTips } from '../../utils/tips';
import { playSfx } from '../../utils/sfx';
import './Ballinionaire.css';

// BALLIONAIRE'S SHOW — Rich Ball asks 10 random daily questions about random
// units' stats at specific upgrade levels. 4 very believable choices. One
// daily run; tips are awarded (never endless — this is a fixed 10-question set).

const TODAY = new Date().toISOString().slice(0, 10);

export default function Ballinionaire() {
  const questions = useMemo(() => generateDailyQuestions(BASE_UNITS, TODAY, 10), []);
  const [qIndex, setQIndex] = useState(0);
  const [picked, setPicked] = useState(null);
  const [score, setScore] = useState(0);
  const [done, setDone] = useState(false);
  const [log, setLog] = useState([]);
  const answerStart = useRef(Date.now());
  const [finished, setFinished] = useState(() => {
    try { return typeof localStorage !== 'undefined' && localStorage.getItem(`apex-ballq-${TODAY}`) === 'done'; } catch { return false; }
  });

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

  return (
    <main className="page-shell ballq-page">
      <header className="ballq-head">
        <div className="ballq-host" aria-hidden="true">💰</div>
        <div>
          <h1>Ballinionaire's Show</h1>
          <p className="ballq-sub">Rich Ball asks 10 daily questions about real unit stats — pick the believable truth.</p>
        </div>
        <div className="ballq-score">Score {score} / {questions.length || 10}</div>
      </header>

      {(done || finished) && (
        <section className="card ballq-done">
          <h2>Show's over!</h2>
          <p>You scored <strong>{score}</strong> / {questions.length || 10}. Tips awarded (daily — come back tomorrow).</p>
          <p className="ballq-next">New questions every day · anti-cheat daily seed</p>
        </section>
      )}

      {!done && !finished && q && (
        <section className="card ballq-card">
          <div className="ballq-round">Question {qIndex + 1} / {questions.length} · {q.unitName}</div>
          <h2 className="ballq-prompt">{q.prompt}</h2>
          <div className="ballq-choices">
            {q.choices.map((c, i) => (
              <button
                key={`${q.prompt}-${i}`}
                type="button"
                className={[
                  'ballq-choice',
                  picked === i && i === q.correctIndex ? 'correct' : '',
                  picked === i && i !== q.correctIndex ? 'wrong' : '',
                  picked !== null && i === q.correctIndex ? 'reveal' : '',
                ].join(' ')}
                onClick={() => choose(i)}
                disabled={picked !== null}
              >
                {c}
              </button>
            ))}
          </div>
        </section>
      )}

      {!done && !finished && !q && (
        <section className="card ballq-done"><p>Question data unavailable — the unit roster failed to load.</p></section>
      )}
    </main>
  );
}
