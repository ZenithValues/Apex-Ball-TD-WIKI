import { useCallback, useEffect, useLayoutEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import './FirstTimeTutorial.css';

const TUTORIAL_KEY = 'apex-tutorial-seen-v2';

const TOUR_STEPS = [
  {
    id: 'welcome',
    kicker: 'STEP 1 OF 4 · WELCOME',
    title: 'Explore APEX WIKI & Values',
    body: 'Your companion for Ball Tower Defense. This quick interactive spotlight points out where stats, trade values, and customization live.',
    target: null,
    links: [
      { to: '/wiki', icon: '📖', label: 'Open WIKI' },
      { to: '/values', icon: '💎', label: 'Live Values' },
    ],
  },
  {
    id: 'wiki',
    kicker: 'STEP 2 OF 4 · ENCYCLOPEDIA',
    title: 'Unit Stats, Upgrades & Maps',
    body: 'Browse every ball unit, upgrade costs, DPS breakdowns, maps, traits, and skins inside the WIKI section.',
    target: '[data-tutorial-target="nav-wiki"]',
    hint: 'Click the highlighted WIKI button or press Next to continue.',
  },
  {
    id: 'values',
    kicker: 'STEP 3 OF 4 · TRADING',
    title: 'Live Market Values & Calculator',
    body: 'Check current gem & coin prices, demand, scarcity, and compare both sides of any trade in real time.',
    target: '[data-tutorial-target="nav-values"]',
    hint: 'Click Values anytime to inspect market tiers or open the calculator.',
  },
  {
    id: 'theme',
    kicker: 'STEP 4 OF 4 · PERSONALIZE',
    title: 'Themes, Surfaces & Rewards',
    body: 'Switch surface materials (Obsidian Matte, Liquid Glass, Monochrome), choose color themes, and unlock Golden Completionist from Achievements.',
    target: '[data-tutorial-target="theme-switcher"]',
    extraLink: { to: '/achievements', label: 'View Achievements →' },
  },
];

export function openApexGuide() {
  window.dispatchEvent(new CustomEvent('apex-open-guide'));
}

export default function FirstTimeTutorial() {
  const location = useLocation();
  const [visible, setVisible] = useState(false);
  const [stepIndex, setStepIndex] = useState(0);
  const [rect, setRect] = useState(null);

  useEffect(() => {
    try {
      if (!localStorage.getItem(TUTORIAL_KEY) && !localStorage.getItem('apex-tutorial-seen-v1')) {
        const timer = setTimeout(() => setVisible(true), 850);
        return () => clearTimeout(timer);
      }
    } catch { /* storage blocked — skip auto-popup */ }
    return undefined;
  }, []);

  const close = useCallback(() => {
    setVisible(false);
    setStepIndex(0);
    try {
      localStorage.setItem(TUTORIAL_KEY, '1');
      localStorage.setItem('apex-tutorial-seen-v1', '1');
    } catch { /* ignore */ }
  }, []);

  useEffect(() => {
    const onOpen = () => {
      setStepIndex(0);
      setVisible(true);
    };
    window.addEventListener('apex-open-guide', onOpen);
    return () => window.removeEventListener('apex-open-guide', onOpen);
  }, []);

  useEffect(() => {
    if (!visible) return undefined;
    const onKey = (event) => {
      if (event.key === 'Escape') close();
      else if (event.key === 'ArrowRight') setStepIndex((i) => Math.min(TOUR_STEPS.length - 1, i + 1));
      else if (event.key === 'ArrowLeft') setStepIndex((i) => Math.max(0, i - 1));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [visible, close]);

  // Dismiss only if the user navigates to /admin directly.
  useEffect(() => {
    if (location.pathname.startsWith('/admin')) setVisible(false);
  }, [location.pathname]);

  const step = TOUR_STEPS[stepIndex] || TOUR_STEPS[0];

  const measureTarget = useCallback(() => {
    if (!visible || !step.target || typeof document === 'undefined') {
      setRect(null);
      return;
    }
    const el = document.querySelector(step.target);
    if (!el) {
      setRect(null);
      return;
    }
    const box = el.getBoundingClientRect();
    if (!box || box.width < 4 || box.height < 4) {
      setRect(null);
      return;
    }
    const pad = 8;
    const vw = window.innerWidth || 1280;
    const vh = window.innerHeight || 720;
    const left = Math.max(4, box.left - pad);
    const top = Math.max(4, box.top - pad);
    const right = Math.min(vw - 4, box.right + pad);
    const bottom = Math.min(vh - 4, box.bottom + pad);
    setRect({
      left,
      top,
      right,
      bottom,
      width: Math.max(16, right - left),
      height: Math.max(16, bottom - top),
      vw,
      vh,
    });
  }, [visible, step.target]);

  useLayoutEffect(() => {
    measureTarget();
    if (!visible) return undefined;
    window.addEventListener('resize', measureTarget, { passive: true });
    window.addEventListener('scroll', measureTarget, { passive: true });
    return () => {
      window.removeEventListener('resize', measureTarget);
      window.removeEventListener('scroll', measureTarget);
    };
  }, [measureTarget, visible, stepIndex]);

  // Allow clicking directly on the spotlighted element to advance/finish the tour.
  useEffect(() => {
    if (!visible || !step.target || typeof document === 'undefined') return undefined;
    const el = document.querySelector(step.target);
    if (!el) return undefined;
    const onTargetClick = () => {
      if (stepIndex >= TOUR_STEPS.length - 1) close();
      else setStepIndex((i) => Math.min(TOUR_STEPS.length - 1, i + 1));
    };
    el.addEventListener('click', onTargetClick);
    return () => el.removeEventListener('click', onTargetClick);
  }, [visible, step.target, stepIndex, close]);

  if (!visible) return null;

  const isLast = stepIndex >= TOUR_STEPS.length - 1;
  const cardWidth = Math.min(370, (rect?.vw || (typeof window !== 'undefined' ? window.innerWidth : 1024)) - 24);
  let cardStyle;
  if (rect) {
    const placeAbove = rect.bottom + 240 > rect.vh && rect.top > 240;
    const topPos = placeAbove ? Math.max(12, rect.top - 220) : Math.min(rect.vh - 230, rect.bottom + 14);
    const leftPos = Math.min(Math.max(12, rect.left + rect.width / 2 - cardWidth / 2), Math.max(12, rect.vw - cardWidth - 12));
    cardStyle = { top: `${topPos}px`, left: `${leftPos}px`, width: `${cardWidth}px` };
  }

  return (
    <div className="apex-spotlight-root" role="dialog" aria-modal="true" aria-label={`Interactive guide: ${step.title}`}>
      {rect ? (
        <>
          {/* 4-pane blocking scrim leaves ONLY the spotlighted target interactive */}
          <div className="apex-spotlight-blocker" style={{ top: 0, left: 0, right: 0, height: `${rect.top}px` }} aria-hidden="true" />
          <div className="apex-spotlight-blocker" style={{ top: `${rect.top}px`, left: 0, width: `${rect.left}px`, height: `${rect.height}px` }} aria-hidden="true" />
          <div className="apex-spotlight-blocker" style={{ top: `${rect.top}px`, left: `${rect.right}px`, right: 0, height: `${rect.height}px` }} aria-hidden="true" />
          <div className="apex-spotlight-blocker" style={{ top: `${rect.bottom}px`, left: 0, right: 0, bottom: 0 }} aria-hidden="true" />
          <div
            className="apex-spotlight-ring"
            style={{ top: `${rect.top}px`, left: `${rect.left}px`, width: `${rect.width}px`, height: `${rect.height}px` }}
            aria-hidden="true"
          />
        </>
      ) : (
        <div className="apex-spotlight-blocker apex-spotlight-full" aria-hidden="true" />
      )}

      <aside className={`apex-guide-card${rect ? ' is-anchored' : ' is-centered'}`} style={cardStyle}>
        <div className="apex-guide-head">
          <div>
            <span className="apex-guide-kicker">{step.kicker}</span>
            <h2>{step.title}</h2>
          </div>
          <button type="button" className="apex-guide-close" onClick={close} aria-label="Skip quick start tour">✕</button>
        </div>

        <p className="apex-guide-intro">{step.body}</p>
        {step.hint && <p className="apex-guide-hint">{step.hint}</p>}

        {step.links && (
          <div className="apex-guide-links">
            {step.links.map((item) => (
              <Link key={item.to} to={item.to} className="apex-guide-link" onClick={close}>
                <span className="apex-guide-link-icon" aria-hidden="true">{item.icon}</span>
                <strong>{item.label}</strong>
                <span aria-hidden="true">→</span>
              </Link>
            ))}
          </div>
        )}

        <div className="apex-guide-dots" aria-hidden="true">
          {TOUR_STEPS.map((s, idx) => (
            <span key={s.id} className={idx === stepIndex ? 'apex-guide-dot active' : 'apex-guide-dot'} />
          ))}
        </div>

        <div className="apex-guide-foot">
          <div className="apex-guide-foot-left">
            <button type="button" className="apex-guide-dismiss" onClick={close}>Skip tour</button>
            {step.extraLink && (
              <Link to={step.extraLink.to} className="apex-guide-extra" onClick={close}>{step.extraLink.label}</Link>
            )}
          </div>
          <div className="apex-guide-nav">
            {stepIndex > 0 && (
              <button type="button" className="apex-guide-btn secondary" onClick={() => setStepIndex((i) => Math.max(0, i - 1))}>
                Back
              </button>
            )}
            {isLast ? (
              <button type="button" className="apex-guide-btn primary" onClick={close}>Done</button>
            ) : (
              <button type="button" className="apex-guide-btn primary" onClick={() => setStepIndex((i) => Math.min(TOUR_STEPS.length - 1, i + 1))}>
                Next →
              </button>
            )}
          </div>
        </div>
      </aside>
    </div>
  );
}
