import { iconText as __iconText } from "./IconText";import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import brainBallMascot from '../assets/units/provided/brainball.png';
import { getPrivacyChoice, PRIVACY_CHANGE_EVENT } from '../utils/privacyChoices';
import { TOUR_STEPS, TOUR_CHAPTERS, tourPath, isOnStep, stepIndexForPath } from './tour/tourSteps';
import './FirstTimeTutorial.css';

// v4: the tour now walks pages instead of sitting on the home page, so a
// returning visitor who saw the old 7-step version gets the real one.
const TUTORIAL_KEY = 'apex-tutorial-seen-v4';
const TOUR_ACTIVE_ATTR = 'data-tour-active';

/** Open the tour from anywhere (footer "Quick start", assistant, etc.). */
export function openApexGuide() {
  window.dispatchEvent(new CustomEvent('apex-open-guide'));
}

function findTarget(selectors) {
  if (!Array.isArray(selectors) || typeof document === 'undefined') return null;
  for (const selector of selectors) {
    const matches = document.querySelectorAll(selector);
    for (const el of matches) {
      const style = window.getComputedStyle(el);
      if (style.display === 'none' || style.visibility === 'hidden' || Number(style.opacity) === 0) continue;
      const box = el.getBoundingClientRect();
      if (box && box.width >= 6 && box.height >= 6) return { el, selector };
    }
  }
  return null;
}

/**
 * Resolve a step's target, waiting for lazy routes to paint it. A real target
 * beats the global page anchor, but the anchor is still better than nothing
 * while a chunk is loading, so the wait gives up on the anchor only at the end.
 */
function waitForTarget(selectors, timeoutMs = 9000) {
  return new Promise((resolve) => {
    const started = Date.now();
    const tick = () => {
      const hit = findTarget(selectors);
      const isRealTarget = hit && hit.selector !== '[data-tour-anchor]';
      if (isRealTarget || Date.now() - started > timeoutMs) resolve(hit?.el || null);else
      window.setTimeout(tick, 90);
    };
    tick();
  });
}

function findVisibleTarget(selectors) {
  return findTarget(selectors)?.el || null;
}

export default function FirstTimeTutorial() {
  const location = useLocation();
  const navigate = useNavigate();
  const [visible, setVisible] = useState(false);
  const [stepIndex, setStepIndex] = useState(0);
  const [rect, setRect] = useState(null);
  const [cardDims, setCardDims] = useState({ width: 460, height: 245 });
  const [settling, setSettling] = useState(false);
  const [matchedSelector, setMatchedSelector] = useState('');
  const wrapRef = useRef(null);
  const pendingStep = useRef(null);

  const finishTour = useCallback(() => {
    setVisible(false);
    setStepIndex(0);
    setSettling(false);
    pendingStep.current = null;
    try {
      localStorage.setItem(TUTORIAL_KEY, '1');
      localStorage.setItem('apex-tutorial-seen-v2', '1');
      localStorage.setItem('apex-tutorial-seen-v1', '1');
    } catch {/* ignore */}
  }, []);

  // The anchor strip (and anything else keyed off the tour) reads this.
  useEffect(() => {
    if (typeof document === 'undefined') return undefined;
    document.documentElement.setAttribute(TOUR_ACTIVE_ATTR, visible ? 'true' : 'false');
    return () => document.documentElement.removeAttribute(TOUR_ACTIVE_ATTR);
  }, [visible]);

  /**
   * Move to a step. If the step belongs to another page, navigate first and let
   * the location effect below resume once that page exists. Never leaves the
   * visitor on a blank "nothing highlighted" step.
   */
  const goToStep = useCallback((index) => {
    const next = Math.max(0, Math.min(TOUR_STEPS.length - 1, index));
    const step = TOUR_STEPS[next];
    setStepIndex(next);
    setRect(null);
    setSettling(true);
    // Navigate when the page differs, or when the step asks for a query flag
    // (?tab=shop) the URL does not carry. A step that names only the path must
    // NOT re-navigate, or it would wipe deep-link params the page itself keeps
    // (the calculator encodes a trade in ?trade=…).
    const [targetPath, targetQuery] = tourPath(step).split('?');
    const onPage = targetPath === location.pathname;
    const mismatchedQuery = Boolean(targetQuery) && ![...new URLSearchParams(targetQuery).entries()].
    every(([key, value]) => new URLSearchParams(location.search).get(key) === value);
    if (!onPage || mismatchedQuery) {
      pendingStep.current = next;
      navigate(tourPath(step));
    }
  }, [location.pathname, location.search, navigate]);

  // Resume a pending step once the router has landed on its page, then wait for
  // the page to actually paint the target we want to spotlight.
  useEffect(() => {
    if (!visible) return undefined;
    const step = TOUR_STEPS[stepIndex];
    if (!step) return undefined;
    if (!isOnStep(location.pathname, step)) return undefined;
    if (pendingStep.current !== null) pendingStep.current = null;
    let cancelled = false;
    setSettling(true);
    waitForTarget(step.targets || []).then(() => {
      if (cancelled) return;
      setSettling(false);
      // Lazy routes paint the target well after this effect first runs, so the
      // scroll-into-view has to happen here: without it the ring lands on a
      // section that is still below the fold and looks like a stray line.
      scrollToTargetRef.current?.();
      measureTargetRef.current?.();
    });
    return () => {cancelled = true;};
  }, [visible, stepIndex, location.pathname, location.search]);

  useEffect(() => {
    try {
      const seen = Boolean(
        localStorage.getItem(TUTORIAL_KEY) ||
        localStorage.getItem('apex-tutorial-seen-v2') ||
        localStorage.getItem('apex-tutorial-seen-v1')
      );
      if (seen) return undefined;
    } catch {
      return undefined;
    }

    const isHome = location.pathname === '/' || location.pathname === '';
    if (!isHome) return undefined;

    let timer = null;
    const schedule = (delay) => {
      if (timer) window.clearTimeout(timer);
      timer = window.setTimeout(() => setVisible(true), delay);
    };

    if (getPrivacyChoice() !== null) {
      schedule(850);
      return () => {if (timer) window.clearTimeout(timer);};
    }

    const onPrivacyResolved = () => {
      if (getPrivacyChoice() !== null) schedule(450);
    };
    window.addEventListener(PRIVACY_CHANGE_EVENT, onPrivacyResolved);
    return () => {
      if (timer) window.clearTimeout(timer);
      window.removeEventListener(PRIVACY_CHANGE_EVENT, onPrivacyResolved);
    };
  }, [location.pathname]);

  useEffect(() => {
    const onOpen = () => {
      const here = stepIndexForPath(location.pathname, location.search);
      setStepIndex(here > 0 ? here : 0);
      setVisible(true);
    };
    window.addEventListener('apex-open-guide', onOpen);
    return () => window.removeEventListener('apex-open-guide', onOpen);
  }, [location.pathname, location.search]);

  useEffect(() => {
    if (!visible) return undefined;
    const onKey = (event) => {
      if (event.key === 'ArrowRight') goToStep(stepIndex + 1);else
      if (event.key === 'ArrowLeft') goToStep(stepIndex - 1);else
      if (event.key === 'Escape') finishTour();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [visible, finishTour, goToStep, stepIndex]);

  useEffect(() => {
    if (location.pathname.startsWith('/admin')) setVisible(false);
  }, [location.pathname]);

  const step = TOUR_STEPS[stepIndex] || TOUR_STEPS[0];

  const measureTargetRef = useRef(null);

  const measureTarget = useCallback(() => {
    if (!visible || !step.targets || typeof document === 'undefined') {
      setRect(null);
      return;
    }
    const hit = findTarget(step.targets);
    const el = hit?.el;
    if (!el) {
      setMatchedSelector('');
      setRect(null);
      return;
    }
    setMatchedSelector(hit.selector);
    const box = el.getBoundingClientRect();
    const pad = 8;
    const vw = window.innerWidth || 1280;
    const vh = window.innerHeight || 720;
    const left = Math.max(6, box.left - pad);
    const top = Math.max(6, box.top - pad);
    const right = Math.min(vw - 6, box.right + pad);
    // Tall sections (a whole tier grid, a long shop) get a window onto their
    // top edge instead of a ring the size of the viewport: the point is to show
    // where the surface starts, and a full-screen ring just hides the card.
    const bottom = Math.min(vh - 6, Math.min(box.bottom + pad, top + vh * 0.56));
    setRect({
      left,
      top,
      right,
      bottom,
      width: Math.max(18, right - left),
      height: Math.max(18, bottom - top),
      vw,
      vh,
      docked: Boolean(step.docked || box.height > vh * 0.48)
    });
  }, [visible, step.targets, step.docked]);

  measureTargetRef.current = measureTarget;

  const scrollToTargetRef = useRef(null);

  // Smoothly bring the current step's target into view.
  const scrollToTarget = useCallback(() => {
    if (!step.targets || typeof document === 'undefined') return;
    const el = findVisibleTarget(step.targets);
    if (!el) return;
    const vh = window.innerHeight || 720;
    const scrollWindow = (delta, smooth) => {
      if (window.__apexLenis?.scrollTo) {
        window.__apexLenis.scrollTo(window.scrollY + delta, { immediate: !smooth });
      } else {
        window.scrollTo({ top: window.scrollY + delta, behavior: smooth ? 'smooth' : 'auto' });
      }
    };

    const park = (node, smooth) => {
      const box = node.getBoundingClientRect();
      const headerOffset = 84;
      if (box.top > vh - 96 || box.top < 72) {
        // Park the surface's top edge just under the sticky header, which
        // leaves the lower half of the screen free for the card.
        scrollWindow(box.top - headerOffset, smooth);
      } else if (box.height >= vh * 0.5 && (box.top < 16 || box.bottom > vh - 24)) {
        scrollWindow(box.top + box.height / 2 - vh / 2, smooth);
      }
    };

    park(el, false);
    // Route transitions scroll the window back to the top on mount, and lazy
    // pages grow after the first paint. Re-park only while the target is still
    // off-screen, so this never fights the visitor if they scroll away.
    for (const delay of [320, 900]) {
      window.setTimeout(() => {
        const still = findVisibleTarget(step.targets);
        if (!still) return;
        const box = still.getBoundingClientRect();
        // Instant, not smooth: the ring is measured from the live rect, so a
        // 700 ms glide leaves it a scroll behind the page it is drawing on.
        if (box.bottom < 96 || box.top > vh - 96) park(still, false);
      }, delay);
    }
  }, [step.targets]);

  scrollToTargetRef.current = scrollToTarget;

  useEffect(() => {
    if (!visible || !step.targets || typeof document === 'undefined') return undefined;
    scrollToTarget();
    const t1 = window.setTimeout(measureTarget, 120);
    const t2 = window.setTimeout(measureTarget, 360);
    const t3 = window.setTimeout(measureTarget, 680);
    const onScrollEnd = () => measureTarget();
    window.addEventListener('scrollend', onScrollEnd, { passive: true });
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.clearTimeout(t3);
      window.removeEventListener('scrollend', onScrollEnd);
    };
  }, [visible, stepIndex, step.targets, measureTarget, scrollToTarget]);

  useEffect(() => {
    if (!visible) return undefined;
    if (typeof window === 'undefined') return undefined;
    window.__apexTourTick = () => measureTargetRef.current?.();
    const id = window.setInterval(() => measureTargetRef.current?.(), 600);
    return () => {
      window.clearInterval(id);
      delete window.__apexTourTick;
    };
  }, [visible, stepIndex]);

  useLayoutEffect(() => {
    measureTarget();
    if (!visible) return undefined;
    window.addEventListener('resize', measureTarget, { passive: true });
    window.addEventListener('scroll', measureTarget, { passive: true, capture: true });
    return () => {
      window.removeEventListener('resize', measureTarget);
      window.removeEventListener('scroll', measureTarget, { capture: true });
    };
  }, [measureTarget, visible, stepIndex]);

  useLayoutEffect(() => {
    if (!visible || !wrapRef.current) return;
    const box = wrapRef.current.getBoundingClientRect();
    if (box.width > 40 && box.height > 40) {
      setCardDims((prev) =>
      Math.abs(prev.width - box.width) < 2 && Math.abs(prev.height - box.height) < 2 ?
      prev :
      { width: Math.ceil(box.width), height: Math.ceil(box.height) }
      );
    }
  }, [visible, stepIndex, rect]);

  if (!visible) return null;

  const isLast = stepIndex >= TOUR_STEPS.length - 1;
  const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 720;
  const wrapWidth = Math.min(480, vw - 24);
  const measuredHeight = wrapRef.current?.offsetHeight || 0;
  const safeHeight = Math.min(Math.max(cardDims.height || 245, measuredHeight, 250), vh - 28);
  const margin = 12;
  const privacyEl = typeof document !== 'undefined' ? document.querySelector('.privacy-choice') : null;
  const privacyGuard = privacyEl ? Math.ceil(privacyEl.getBoundingClientRect().height) + 18 : 0;
  const bottomNavGuard = Math.max(vw <= 760 ? 74 : margin, privacyGuard);

  let wrapStyle;
  let placement = 'centered';
  if (rect) {
    if (rect.docked) {
      placement = 'bottom-docked';
      const topPos = Math.max(margin, vh - safeHeight - bottomNavGuard - 8);
      const leftPos = Math.max(margin, Math.round((vw - wrapWidth) / 2));
      wrapStyle = { top: `${topPos}px`, left: `${leftPos}px`, width: `${wrapWidth}px` };
    } else {
      const spaceBelow = vh - bottomNavGuard - rect.bottom - 14;
      const spaceAbove = rect.top - margin - 14;
      const spaceRight = vw - rect.right - margin - 18;
      const spaceLeft = rect.left - margin - 18;
      const maxTop = Math.max(margin, vh - safeHeight - bottomNavGuard);

      if (spaceBelow < safeHeight && spaceAbove < safeHeight && vw >= 900 && (spaceRight >= wrapWidth || spaceLeft >= wrapWidth)) {
        const placeRight = spaceRight >= wrapWidth;
        placement = placeRight ? 'right' : 'left';
        const leftPos = placeRight ?
        Math.min(vw - wrapWidth - margin, rect.right + 18) :
        Math.max(margin, rect.left - wrapWidth - 18);
        const centeredTop = rect.top + rect.height / 2 - safeHeight / 2;
        const topPos = Math.min(maxTop, Math.max(margin, Math.round(centeredTop)));
        wrapStyle = { top: `${topPos}px`, left: `${leftPos}px`, width: `${wrapWidth}px` };
      } else {
        const placeAbove = spaceBelow < safeHeight && spaceAbove >= spaceBelow;
        placement = placeAbove ? 'above' : 'below';
        const idealTop = placeAbove ? rect.top - safeHeight - 14 : rect.bottom + 14;
        const topPos = Math.min(maxTop, Math.max(margin, idealTop));
        const idealLeft = rect.left + rect.width / 2 - wrapWidth / 2;
        const maxLeft = Math.max(margin, vw - wrapWidth - margin);
        const leftPos = Math.min(maxLeft, Math.max(margin, idealLeft));
        wrapStyle = { top: `${topPos}px`, left: `${leftPos}px`, width: `${wrapWidth}px` };
      }
    }
  }

  return (
    <div className="apex-spotlight-root" role="dialog" aria-modal="true" aria-label={`Interactive guide: ${step.title}`}>
      {rect ?
      <>
          <div className="apex-spotlight-blocker" style={{ top: 0, left: 0, right: 0, height: `${rect.top}px` }} aria-hidden="true" />
          <div className="apex-spotlight-blocker" style={{ top: `${rect.top}px`, left: 0, width: `${rect.left}px`, height: `${rect.height}px` }} aria-hidden="true" />
          <div className="apex-spotlight-blocker" style={{ top: `${rect.top}px`, left: `${rect.right}px`, right: 0, height: `${rect.height}px` }} aria-hidden="true" />
          <div className="apex-spotlight-blocker" style={{ top: `${rect.bottom}px`, left: 0, right: 0, bottom: 0 }} aria-hidden="true" />
          <div
          className="apex-spotlight-ring"
          style={{ top: `${rect.top}px`, left: `${rect.left}px`, width: `${rect.width}px`, height: `${rect.height}px` }}
          data-tour-target={matchedSelector}
          aria-hidden="true"
        />
        </> :

      <div className="apex-spotlight-blocker apex-spotlight-full" aria-hidden="true" />
      }

      <aside
        ref={wrapRef}
        className={`apex-guide-wrap${rect ? ' is-anchored' : ' is-centered'} placement-${placement}`}
        style={wrapStyle}
      >
        <div className="apex-guide-mascot" aria-hidden="true">
          <img src={brainBallMascot} alt="" className="apex-guide-mascot-img" draggable="false" />
        </div>

        <div className="apex-guide-card">
          <div className="apex-guide-tail" aria-hidden="true" />
          <div className="apex-guide-head">
            <img src={brainBallMascot} alt="" className="apex-guide-inline-mascot" aria-hidden="true" draggable="false" />
            <div>
              <span className="apex-guide-kicker">{step.chapter}</span>
              <h2>{__iconText(step.title)}</h2>
            </div>
          </div>

          <p className="apex-guide-intro">{settling ? 'One sec…' : step.body}</p>

          {TOUR_CHAPTERS.length > 3 &&
          <div className="apex-guide-chapters" role="tablist" aria-label="Quick start chapters">
            {TOUR_CHAPTERS.map((chapter) => {
              const firstIndex = TOUR_STEPS.findIndex((item) => item.chapter === chapter);
              const count = TOUR_STEPS.filter((item) => item.chapter === chapter).length;
              const isHere = chapter === step.chapter;
              return (
                <button
                  key={chapter}
                  type="button"
                  role="tab"
                  aria-selected={isHere}
                  className={isHere ? 'apex-guide-chapter active' : 'apex-guide-chapter'}
                  onClick={() => goToStep(firstIndex)}
                  title={`Jump to ${chapter} (${count} ${count === 1 ? 'stop' : 'stops'})`}
                >
                  {chapter}
                  <span className="apex-guide-chapter-count">{count}</span>
                </button>);

            })}
          </div>
          }

          <div className="apex-guide-foot">
            <span className="apex-guide-counter" aria-label={`Step ${stepIndex + 1} of ${TOUR_STEPS.length}`}>
              <span className="apex-guide-pips" aria-hidden="true">
                {TOUR_STEPS.map((item, index) =>
                <span key={item.id} className={index <= stepIndex ? 'apex-guide-pip on' : 'apex-guide-pip'} />
                )}
              </span>
            </span>
            <div className="apex-guide-nav">
              {stepIndex > 0 &&
              <button
                type="button"
                className="apex-guide-btn secondary"
                onClick={() => goToStep(stepIndex - 1)}
              >
                  Back
                </button>
              }
              {isLast ?
              <button type="button" className="apex-guide-btn primary" onClick={finishTour}>
                  Done
                </button> :

              <button
                type="button"
                className="apex-guide-btn primary"
                onClick={() => goToStep(stepIndex + 1)}
                aria-busy={settling ? 'true' : undefined}
              >
                  {settling && !isOnStep(location.pathname, TOUR_STEPS[stepIndex + 1]) ? 'Loading…' : 'Next'}
                </button>
              }
            </div>
          </div>
        </div>
      </aside>
    </div>);

}
