import { useEffect, useMemo, useRef, useState } from 'react';
import './KineticText.css';

/**
 * KineticText V2 (2026-12-07) — MEANING-AWARE kinetic typography.
 *
 * Tokens are analyzed before animation so the headline SAYS what it means:
 *   • numbers with magnitude suffixes (25M, 1.2B, 2x, 15%) get kt-num
 *     (tabular, accent-colored, slight scale pop)
 *   • meaningful words (rarity tiers, actions, the product vocabulary)
 *     get kt-em (weight emphasis)
 *   • sentence punctuation inserts a PROSODY PAUSE before the next word;
 *     short punchy lines animate SLOWER (bigger step), long lines faster.
 *   • `emphasis` prop adds custom words for a specific headline.
 *
 * API unchanged: <KineticText text as className step />
 */

const EMPHASIS_WORDS = new Set([
  'shiny', 'apex', 'omega', 'omegas', 'secret', 'secrets', 'transcendent', 'transcendents',
  'mythic', 'limited', 'rare', 'extremely', 'exotic', 'flooded', 'standard',
  'value', 'values', 'trade', 'trading', 'fair', 'win', 'wins', 'loss',
  'dps', 'damage', 'cooldown', 'upgrade', 'upgrades', 'stats',
  'free', 'daily', 'new', 'best', 'strongest', 'biggest', 'ultimate',
]);

const NUM_RE = /^[+-]?[\d.,]+(?:[kmbt%]|\.\d+)?(?:[kmbt%]|x)?$/i;

function classifyToken(raw) {
  const bare = raw.replace(/[^0-9a-zA-Z%+.\-]/g, '');
  if (!bare) return '';
  if (NUM_RE.test(bare) && /\d/.test(bare)) return 'kt-num';
  if (EMPHASIS_WORDS.has(bare.toLowerCase())) return 'kt-em';
  if (/^[A-Z]{2,}$/.test(bare)) return 'kt-em';
  return '';
}

export default function KineticText({
  text = '',
  as: Tag = 'span',
  className = '',
  step = 0.09,
  emphasis = null,
}) {
  const rootRef = useRef(null);
  const [inView, setInView] = useState(false);

  useEffect(() => {
    const el = rootRef.current;
    if (!el || !('IntersectionObserver' in window)) {
      setInView(true);
      return undefined;
    }
    const rect = el.getBoundingClientRect();
    if (rect.top < window.innerHeight * 0.98) {
      setInView(true);
      return undefined;
    }
    const io = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) {
          setInView(true);
          io.disconnect();
        }
      }
    }, { threshold: 0, rootMargin: '120px 0px 120px 0px' });
    io.observe(el);
    return () => io.disconnect();
  }, [text]);

  const extraEmphasis = useMemo(() => {
    if (!emphasis) return null;
    return new Set(emphasis.map((w) => String(w).toLowerCase()));
  }, [emphasis]);

  const lines = String(text).split('\n');

  // Prosody: short lines are punchier -> larger step; long lines flow faster.
  const totalWords = lines.reduce((n, l) => n + l.split(/\s+/).filter(Boolean).length, 0);
  const rhythm = totalWords <= 4 ? 1.45 : totalWords <= 9 ? 1.12 : 0.92;
  const unitStep = step * rhythm;

  let index = 0;
  let pause = 0;
  const classes = [className ? `kt ${className}` : 'kt', inView ? 'kt-in' : ''].filter(Boolean).join(' ');

  return (
    <Tag ref={rootRef} className={classes} aria-label={String(text).replace(/\n/g, ' ')}>
      {lines.map((line, li) => {
        const parts = line.split(/(\s+)/);
        return (
          <span className="kt-line" key={li}>
            {parts.map((part, i) => {
              if (!part) return null;
              if (!part.trim()) return <span key={i}> </span>;
              const n = index++;
              const delay = n * unitStep + pause;
              let extra = classifyToken(part);
              if (!extra && extraEmphasis) {
                const bare = part.replace(/[^0-9a-zA-Z]/g, '').toLowerCase();
                if (extraEmphasis.has(bare)) extra = 'kt-em';
              }
              // Prosody pause after sentence/clause punctuation.
              const endsSentence = /[.!?:]$/.test(part.trim());
              const endsClause = /[,;—–]$/.test(part.trim());
              const token = (
                <span
                  key={i}
                  className={`kt-unit ${extra}`.trim()}
                  aria-hidden="true"
                  style={{ '--kt-i': n, '--kt-delay': `${delay.toFixed(3)}s` }}
                >
                  {part}
                </span>
              );
              if (endsSentence) pause += unitStep * 1.35;
              else if (endsClause) pause += unitStep * 0.55;
              return token;
            })}
            {li < lines.length - 1 && <br />}
          </span>
        );
      })}
    </Tag>
  );
}
