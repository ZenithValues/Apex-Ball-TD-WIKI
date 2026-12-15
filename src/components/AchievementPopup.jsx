import { iconText as __iconText } from "./IconText";import { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { playSfx } from '../utils/sfx';
import './AchievementPopup.css';

// ACHIEVEMENT POPUP V2 (2026-12-07), new design: tier-colored glass slab,
// icon ring with sweep shine, progress bar to the next tier, confetti sparks,
// manual dismiss + auto-dismiss, max 3 stacked (extras queue).

const TIER_COLORS = ['#cd7f32', '#c0c0c0', '#ffd700', '#7dd3fc', '#60a5fa', '#c084fc', '#fb7185'];

function tierColor(ach) {
  return TIER_COLORS[Math.max(0, Math.min(6, (ach?.tier || 1) - 1))] || TIER_COLORS[0];
}

export default function AchievementPopup() {
  const [queue, setQueue] = useState([]);
  const timers = useRef(new Map());

  useEffect(() => {
    const handler = (e) => {
      const ach = e.detail;
      if (!ach?.id) return;
      playSfx('achievement');
      setQueue((prev) => [...prev.filter((a) => a.id !== ach.id), ach].slice(-3));
      const t = setTimeout(() => dismiss(ach.id), 5200);
      timers.current.set(ach.id, t);
    };
    const dismissHandler = (e) => dismiss(e.detail?.id);
    window.addEventListener('apex-achievement-unlocked', handler);
    window.addEventListener('apex-achievement-dismiss', dismissHandler);
    return () => {
      window.removeEventListener('apex-achievement-unlocked', handler);
      window.removeEventListener('apex-achievement-dismiss', dismissHandler);
      timers.current.forEach((t) => clearTimeout(t));
    };
  }, []);

  function dismiss(id) {
    const t = timers.current.get(id);
    if (t) clearTimeout(t);
    timers.current.delete(id);
    setQueue((prev) => prev.filter((a) => a.id !== id));
  }

  return (
    <div className="ach-pop-container" aria-live="polite">
      <AnimatePresence>
        {__iconText(queue.map((ach, idx) =>
        <motion.div
          key={ach.id}
          className="ach-pop"
          style={{ '--tier': tierColor(ach) }}
          initial={{ opacity: 0, x: 80, scale: 0.85, rotate: 1.5 }}
          animate={{ opacity: 1, x: 0, scale: 1, rotate: 0, y: idx * -8 }}
          exit={{ opacity: 0, x: 120, scale: 0.8, transition: { duration: 0.28 } }}
          transition={{ type: 'spring', stiffness: 260, damping: 22 }}
          role="status"
          onClick={() => dismiss(ach.id)}
        >
            <div className="ach-pop-rail" />
            <div className="ach-pop-iconwrap">
              <div className="ach-pop-ring" />
              <span className="ach-pop-icon">{__iconText(ach.icon || '🏆')}</span>
              <div className="ach-pop-sweep" />
            </div>
            <div className="ach-pop-text">
              <span className="ach-pop-kicker">Achievement Unlocked{ach.tierLabel ? ` · ${ach.tierLabel}` : ''}</span>
              <span className="ach-pop-name">{__iconText(ach.name)}</span>
              <span className="ach-pop-desc">{ach.desc}</span>
              {typeof ach.progress === 'number' &&
            <div className="ach-pop-progress">
                  <span style={{ width: `${Math.min(100, ach.progress * 100)}%` }} />
                </div>
            }
            </div>
            <button type="button" className="ach-pop-close" aria-label="Dismiss" onClick={(e) => {e.stopPropagation();dismiss(ach.id);}}>×</button>
            <div className="ach-pop-sparks" aria-hidden="true">
              {[...Array(6)].map((_, i) => <i key={i} style={{ '--sp': i }} />)}
            </div>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>);

}
