import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { loadStats as loadBonoStats } from '../../utils/ballonomics';
import { loadStats as loadBallStats } from '../../utils/balling';
import ThemeCutout from '../../components/ThemeCutout';
import knowledgeDecoration from '../../assets/units/provided/frutigerball.png';
import economicsDecoration from '../../assets/units/provided/fancyball.png';
import ballingDecoration from '../../assets/units/provided/plasmaball.png';
import partyManDecoration from '../../assets/units/provided/partyman.png';
import kingBallDecoration from '../../assets/units/provided/kingball.png';
import elfCommanderDecoration from '../../assets/units/provided/elfcommander.png';
import showmanDecoration from '../../assets/units/provided/showmanball.png';
import mummyDecoration from '../../assets/units/provided/mummyball.png';
import './Minigames.css';
import KineticText from '../../components/KineticText';
import AdSlot from '../../components/AdSlot';

const BK_STATS_KEY = 'apex-ball-knowledge-stats-v1';
const BONO_STATS_KEY = 'apex-ballonomics-stats-v1';
const BALLING_STATS_KEY = 'apex-balling-stats-v1';

function readJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? { ...fallback, ...JSON.parse(raw) } : fallback;
  } catch {
    return fallback;
  }
}

const fadeUp = {
  initial: { opacity: 0, y: 18 },
  animate: (delay = 0) => ({
    opacity: 1,
    y: 0,
    transition: { duration: 1.05, ease: [0.22, 1, 0.36, 1], delay },
  }),
};

export default function MinigamesHome() {
  const bk = readJson(BK_STATS_KEY, { currentStreak: 0, maxStreak: 0, wins: 0 });
  const bkEndlessBest = readJson('apex-achievement-progress-v1', {}).bk_endless_best || 0;
  const bono = loadBonoStats(BONO_STATS_KEY);
  const balling = loadBallStats(BALLING_STATS_KEY);
  const achievements = readJson('apex-achievement-progress-v1', {});
  const ballq = { correct: achievements.ballq_correct, perfect: achievements.ballq_perfect };
  const memory = { pairs: achievements.memory_matches, perfect: achievements.memory_perfect };

  const games = [
    {
      to: '/minigames/ball-knowledge',
      icon: knowledgeDecoration,
      cutout: 'partyman',
      cutoutSource: partyManDecoration,
      name: 'Ball Knowledge',
      blurb: 'Guess the unit from its upgrade clues. Four difficulties, daily puzzle.',
      chips: [`Streak ${bk.currentStreak ?? 0}`, `Wins ${bk.wins ?? 0}`, `Endless ${bkEndlessBest}`],
    },
    {
      to: '/minigames/ballonomics',
      icon: economicsDecoration,
      cutout: 'king',
      cutoutSource: kingBallDecoration,
      name: 'Ballonomics',
      blurb: 'Both units are shown, only the price is hidden. Guess if it is worth higher or lower.',
      chips: [`Daily best ${bono.dailyBest ?? 0}/9`, `Endless best ${bono.endlessBest ?? 0}`, `Streak ${bono.currentStreak ?? 0}`],
    },
    {
      to: '/minigames/balling',
      icon: ballingDecoration,
      cutout: 'elfcommander',
      cutoutSource: elfCommanderDecoration,
      name: 'Balling',
      blurb: 'Guess the pixelated unit image. Every wrong guess makes the image clearer.',
      chips: [`Solves ${balling.solved ?? 0}`, `Best ${balling.bestPoints ?? 0} pts`, `Streak ${balling.currentStreak ?? 0}`],
    },
    {
      to: '/minigames/ballinionaire',
      icon: showmanDecoration,
      cutout: 'partyman',
      cutoutSource: partyManDecoration,
      name: "Ballinionaire's Show",
      blurb: 'Ten questions about real unit stats at exact upgrade levels. Pick the believable truth.',
      chips: ['Daily 10 questions', `Correct ${ballq.correct ?? 0}`, `Perfect shows ${ballq.perfect ?? 0}`],
    },
    {
      to: '/minigames/memory-match',
      icon: mummyDecoration,
      cutout: 'elfcommander',
      cutoutSource: elfCommanderDecoration,
      name: 'Memory Match',
      blurb: 'Sixteen unit-art pairs, reshuffled every day. Clear the board in as few moves as you can.',
      chips: ['Daily 16 pairs', `Pairs matched ${memory.pairs ?? 0}`, `Clean sweeps ${memory.perfect ?? 0}`],
    },
  ];

  return (
    <main id="main-content" className="mg-page">
      <motion.section className="mg-hero" variants={fadeUp} initial="initial" animate="animate">
        <KineticText as="h1" text="Minigames" />
        <p className="mg-tagline">Five daily games built on Ball TD unit stats, values, and icons.</p>
        <p className="mg-time-note">Daily puzzles reset at 3PM EST.</p>
      </motion.section>

      <AdSlot placement="banner" />

      <motion.div className="mg-grid" data-count={games.length} variants={fadeUp} initial="initial" animate="animate" custom={0.08}>
        {games.map((game) => (
          <Link key={game.to} to={game.to} className="mg-card">
            <ThemeCutout variant={game.cutout} src={game.cutoutSource} className="mg-card-cutout" />
            <span className="mg-card-icon" aria-hidden="true"><ThemeCutout as="span" src={game.icon} className="mg-card-icon-art" /></span>
            <h2>{game.name}</h2>
            <p>{game.blurb}</p>
            <div className="mg-card-stats">
              {game.chips.map((chip) => <span key={chip} className="mg-chip">{chip}</span>)}
            </div>
            <span className="mg-card-cta">Play →</span>
          </Link>
        ))}
      </motion.div>

      <AdSlot placement="native" />
    </main>
  );
}
