import { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { playSfx } from '../utils/sfx';
import KineticText from './KineticText';
import './PageLessons.css';

// ============================================================================
// FIRST TIME TUTORIAL V2, per-page lessons (2026-12-07).
// Brain Ball SPEAKS through a Speech Balloon on every page the first time you
// visit it, many short instructions, all pages (wiki, values, tools, games,
// admin, legal). Progress persists in localStorage; "Don't teach again" and
// per-page "Got it" controls. Works together with FirstTimeTutorial (the intro)
// and BrainBallAssistant (the always-on Q&A).
// ============================================================================

export const PAGE_LESSONS = {
  '/': [
    "Welcome to APEX! This is the home base, every section lives in the top menu.",
    "Tip: press Ctrl+K anytime to open the unified search, it's typo tolerant.",
    "Visit enough pages and you'll unlock the Explorer achievement.",
  ],
  '/wiki': [
    "The WIKI holds FACTS: stats, upgrades and how units behave in game.",
    "Rarity rows go Normie → Secrets. Click any rarity to browse its units.",
    "Compare lets you put two units side by side, stat by stat.",
  ],
  '/values': [
    "VALUES holds MARKET estimates: what players trade each unit for.",
    "Every unit shows Value, Demand and Scarcity, Brain Ball can explain those.",
    "Use the Trade Calculator before accepting any deal!",
  ],
  '/values/calculator': [
    "Put YOUR offer on one side, THEIRS on the other, extras and gamepasses count too.",
    "Green = you win, red = you lose; the percentage shows by how much.",
  ],
  '/values/afford': [
    "Reverse lookup: type your budget and see every unit you can afford.",
  ],
  '/values/inventory': [
    "Your Inventory saves PER-IP on the APEX server, same collection, any browser on your network.",
    "Offline edits queue up and sync automatically when you're back.",
  ],
  '/values/card': [
    "Design trading cards: colors, frames, unit art and text lines like 'LF x' / 'NLF x'.",
    "Download the PNG and post it anywhere. Foil finish is a Rewards Shop unlock.",
  ],
  '/search': [
    "Unified search: units, values, tools and editors in one place.",
    "Misspellings are fine, 'achivements' still finds Achievements.",
  ],
  '/minigames': [
    "Five minigames, one hub. Daily boards reset every day at midnight UTC.",
    "Endless modes chase high scores; the rest EARN TIPS.",
  ],
  '/minigames/ball-knowledge': [
    "Read the upgrade clues and guess the unit. Impossible and Nightmare modes are brutal.",
  ],
  '/minigames/ballonomics': [
    "Higher or lower? Predict where each unit's value lands. Streaks score big.",
  ],
  '/minigames/balling': [
    "Pixelated unit icon, guess it before the pixels clear. Fewer pixels = more points.",
  ],
  '/minigames/ballinionaire': [
    "Rich Ball asks 10 daily questions about REAL stats at specific levels.",
    "All four answers look believable, only one is true. One run per day.",
  ],
  '/minigames/memory-match': [
    "32 cards, 16 unit pairs, one daily shuffle. Match them all in as few moves as you can.",
  ],
  '/achievements': [
    "Achievements run deep: 7-tier chains (Bronze → Apex) across every feature.",
    "Watch your progress bars, the Completionist trophy needs everything else first.",
  ],
  '/theme-editor': [
    "Theme Studio: colors, surfaces, motion controls and previews.",
    "The Rewards Shop lives here too. Tips unlock themes, effects and special finishes.",
    "Achievement themes unlock here as you collect trophies.",
  ],
  '/admin': [
    "Editor HQ: value/wiki editing, logs with contribution percentages, announcements.",
    "Your role decides what you see here, Trial editors get safety rails on big changes.",
  ],
  '/changelog': ['Every published change lands here, newest first.'],
  '/credits': ['The people behind APEX, check who keeps the values honest.'],
  '/bug-report': ['Found something broken? Reports go straight to the team.'],
};

const TAUGHT_KEY = 'apex-page-lessons-v2';

function safeStore() {
  try { return typeof localStorage === 'undefined' ? null : localStorage; } catch { return null; }
}

function taughtSet() {
  try {
    return new Set(JSON.parse(safeStore()?.getItem(TAUGHT_KEY) || '[]'));
  } catch {
    return new Set();
  }
}

export default function PageLessons() {
  const location = useLocation();
  const navigate = useNavigate();
  const [disabled, setDisabled] = useState(() => safeStore()?.getItem('apex-page-lessons-off') === '1');
  const [step, setStep] = useState(0);
  const [visible, setVisible] = useState(false);
  const [learned, setLearned] = useState(() => taughtSet());
  const shownFor = useRef(null);

  const lessons = useMemo(() => {
    // Exact match first, then longest prefix for parameterized routes.
    if (PAGE_LESSONS[location.pathname]) return PAGE_LESSONS[location.pathname];
    const prefix = Object.keys(PAGE_LESSONS)
      .filter((p) => p !== '/' && (location.pathname === p || location.pathname.startsWith(`${p}/`)))
      .sort((a, b) => b.length - a.length)[0];
    return prefix ? PAGE_LESSONS[prefix] : null;
  }, [location.pathname]);

  useEffect(() => {
    if (disabled || !lessons) { setVisible(false); return; }
    // Precedence: the first-run spotlight guide owns the screen. Page lessons only
    // auto-open once that guide has been seen, so two coach-marks never stack.
    if (typeof localStorage !== 'undefined' && localStorage.getItem('apex-tutorial-seen-v3') !== '1') {
      setVisible(false);
      return;
    }
    const key = location.pathname;
    if (learned.has(key) || shownFor.current === key) return;
    shownFor.current = key;
    setStep(0);
    setVisible(true);
    playSfx('hover');
  }, [location.pathname, lessons, disabled, learned]);

  if (!visible || !lessons?.length) return null;

  const isLast = step >= lessons.length - 1;

  function advance() {
    playSfx('click');
    if (isLast) {
      const next = new Set(learned);
      next.add(location.pathname);
      try {
        safeStore()?.setItem(TAUGHT_KEY, JSON.stringify([...next]));
      } catch { /* ignore */ }
      setLearned(next);
      setVisible(false);
    } else {
      setStep((s) => s + 1);
    }
  }

  return (
    <aside className="pl-root" data-testid="page-lessons">
      <div className="pl-avatar" aria-hidden="true">🧠</div>
      <div className="pl-balloon" role="status">
        <div className="pl-kicker">Brain Ball · page tip {step + 1}/{lessons.length}</div>
        <KineticText text={lessons[step]} step={0.028} />
        <div className="pl-actions">
          <button type="button" className="pl-secondary" onClick={() => { try { safeStore()?.setItem('apex-page-lessons-off', '1'); } catch { /* ignore */ } setDisabled(true); }}>
            Don't teach again
          </button>
          <button type="button" className="pl-secondary" onClick={() => navigate('/search')}>Search</button>
          <button type="button" className="pl-primary" onClick={advance}>
            {isLast ? 'Got it!' : 'Next →'}
          </button>
        </div>
      </div>
    </aside>
  );
}
