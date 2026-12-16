import GlobalTooltip from './components/GlobalTooltip';
import { iconText as __iconText } from "./components/IconText";import { useEffect, useState } from 'react';
import UnitImageLightbox from './components/UnitImageLightbox';
import { MotionConfig } from 'framer-motion';
import useMotionPreference from './hooks/useMotionPreference';
import { useAdminStatus } from './hooks/useAdminStatus';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import Header from './components/Header';
import HoloBackground from './components/HoloBackground';
import MotionNotice from './components/MotionNotice';
import RewardVfx from './components/RewardVfx';
import SmoothScroll from './components/SmoothScroll';
import ScrollReveal from './components/ScrollReveal';
import MobileBottomNav from './components/MobileBottomNav';
import GlobalAnnouncement from './components/GlobalAnnouncement';
import BackToTop from './components/BackToTop';
import BugReportButton from './components/BugReportButton';
import SearchMenuV2, { useSearchHotkey } from './components/SearchMenuV2';
import PageLessons from './components/PageLessons';
import { startBackgroundSync } from './utils/editOptimizer';
import { OfflineValuesBanner } from './components/OfflineValuesControl';
import ShortcutHelp from './components/ShortcutHelp';
import RouteEffects from './components/RouteEffects';
import FirstTimeTutorial from './components/FirstTimeTutorial';
import TourAnchor from './components/tour/TourAnchor';
import { openApexGuide } from './components/FirstTimeTutorial';
import AchievementPopup from './components/AchievementPopup';
import AppRoutes from './AppRoutes';
import PrivacyChoices from './components/PrivacyChoices';
import { setAdsEnabled, setAdsRoute } from './utils/ads';
import { openPrivacyChoices, PRIVACY_CHANGE_EVENT } from './utils/privacyChoices';
import AccessGate, { MaintenancePage } from './components/SiteGate';
import ErrorBoundary from './components/ErrorBoundary';
import { fetchMaintenanceStatus, fetchTestRealmGate } from './utils/apexClient';
import { subscribeLiveStatus, ensureLiveStatus, refreshLiveStatus } from './utils/liveStatus';

// The Test Realm (staging host) is team-only: visitors must sign in with an
// admin account before anything loads. The production host is unaffected.
const TEST_REALM_HOSTS = ['zenithvalues.github.io'];
import { SHORTCUT_ROUTES } from './config/navigation';
import { loadUXSettings, applyUXSettings } from './utils/uxSettings';
import { trackPageVisit, trackDailyVisit } from './utils/achievements';
import './styles/ux-enhancements.css';
import './styles/motion-refresh.css';
import './styles/light-polarity.css';
import { initHeaderSpotlight } from './utils/spotlight.js';
import { isSfxEnabled, setSfxEnabled } from './utils/sfx';

initHeaderSpotlight();

function isTypingTarget(target) {
  const tag = target?.tagName?.toLowerCase();
  return tag === 'input' || tag === 'textarea' || tag === 'select' || target?.isContentEditable;
}

export default function App() {
  const { isAdmin, loading: adminLoading } = useAdminStatus();
  const location = useLocation();
  const navigate = useNavigate();
  const [shortcutOpen, setShortcutOpen] = useState(false);
  const [sfxOn, setSfxOn] = useState(() => isSfxEnabled());
  const [searchOpen, setSearchOpen] = useState(false);
  const [maintenance, setMaintenance] = useState({ on: false, message: '', loading: true });
  // Test Realm gate, fail-closed: ON (default) = sign-in required until the
  // worker tells us it was switched OFF.
  const [testRealmGate, setTestRealmGate] = useState({ on: true });
  const [animSpeed, setAnimSpeed] = useState(() => Number(loadUXSettings().animSpeed ?? 1));
  const motionAllowed = useMotionPreference();

  // Search V2 hotkey (Ctrl/Cmd+K) + background sync scheduler (offline and
  // limit-reached edits flush automatically, operator items 13/14).
  useSearchHotkey(() => setSearchOpen(true));
  useEffect(() => startBackgroundSync(), []);

  // Maintenance is delivered by the SAME consolidated /status poll that
  // drives the shared database, no second 60s timer. A legacy worker (or a
  // slow first load) still falls back to the standalone endpoint once.
  useEffect(() => {
    let alive = true;
    const apply = (status) => {
      if (!alive || !status) return;
      const state = status.maintenance || { on: false, message: '', confirmed: false };
      setMaintenance({ on: !!state.on, message: state.message || '', loading: false });
      setAdsEnabled(state.confirmed === true && state.on === false);
      if (status.testRealmGate && typeof status.testRealmGate.on === 'boolean') {
        setTestRealmGate({ on: status.testRealmGate.on });
      }
    };
    const unsubscribe = subscribeLiveStatus(apply);
    ensureLiveStatus(1500).then(async (status) => {
      if (!alive) return;
      if (status) {apply(status);return;}
      const state = await fetchMaintenanceStatus();
      if (alive) {
        setMaintenance({ on: !!state.on, message: state.message || '', loading: false });
        setAdsEnabled(state.confirmed === true && state.on === false);
      }
      // Legacy worker without the field in /status: ask once directly.
      const gate = await fetchTestRealmGate();
      if (alive && gate.confirmed) setTestRealmGate({ on: gate.on });
    });
    const onUpdated = () => refreshLiveStatus();
    window.addEventListener('apex-maintenance-updated', onUpdated);
    window.addEventListener('apex-test-realm-gate-updated', onUpdated);
    return () => {
      alive = false;
      unsubscribe();
      window.removeEventListener('apex-maintenance-updated', onUpdated);
      window.removeEventListener('apex-test-realm-gate-updated', onUpdated);
    };
  }, []);

  const isTestRealm = typeof window !== 'undefined' && TEST_REALM_HOSTS.includes(window.location.hostname);

  // Apply UX settings on mount and whenever the OS accessibility preference
  // changes at runtime (e.g. the visitor turns Windows animation effects back
  // on). `data-motion` is the single CSS gate for all animation rules.
  useEffect(() => {
    applyUXSettings(loadUXSettings());
    trackDailyVisit();
    const media = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    const onOsMotionChange = () => applyUXSettings(loadUXSettings());
    const onUxUpdated = (event) => {
      const nextSpeed = Number(event?.detail?.animSpeed ?? loadUXSettings().animSpeed ?? 1);
      setAnimSpeed(Number.isFinite(nextSpeed) ? nextSpeed : 1);
    };
    media?.addEventListener?.('change', onOsMotionChange);
    window.addEventListener('apex-ux-updated', onUxUpdated);
    return () => {
      media?.removeEventListener?.('change', onOsMotionChange);
      window.removeEventListener('apex-ux-updated', onUxUpdated);
    };
  }, []);

  // Optional on-device visit statistics are gated by the visitor's choice.
  useEffect(() => {
    trackPageVisit(location.pathname);
    const onPrivacyChange = () => {
      trackDailyVisit();
      trackPageVisit(location.pathname);
    };
    window.addEventListener(PRIVACY_CHANGE_EVENT, onPrivacyChange);
    return () => window.removeEventListener(PRIVACY_CHANGE_EVENT, onPrivacyChange);
  }, [location.pathname]);

  useEffect(() => {
    setAdsRoute(location.pathname);
  }, [location.pathname]);

  useEffect(() => {
    if (location.pathname === '/') {
      document.title = 'Apex WIKI & Values | Ball Tower Defense';
      return undefined;
    }
    let settled = false;

    // Read the page heading WITHOUT trusting raw textContent.
    //
    // Most headings here are <KineticText>, which renders one <span> per word
    // with `display: inline-block`. `textContent` concatenates those spans with
    // no whitespace, so Theme Studio's h1 ("Theme" + "editor.") became the page
    // title "Themeeditor.". `innerText` is layout-aware and inserts the line
    // breaks the browser actually paints, so we normalise that instead.
    const readHeading = (h1) => {
      if (!h1) return '';
      const explicit = h1.getAttribute('data-page-title');
      if (explicit) return explicit.trim();
      const raw = typeof h1.innerText === 'string' && h1.innerText || h1.textContent || '';
      return raw.replace(/\s+/g, ' ').trim();
    };

    const syncTitle = () => {
      const heading = readHeading(document.querySelector('h1'));
      if (heading) {
        document.title = `${heading} | Apex WIKI & Values`;
        settled = true;
        return true;
      }
      document.title = 'Apex WIKI & Values | Ball Tower Defense';
      return false;
    };
    const raf = window.requestAnimationFrame(() => {syncTitle();});
    const timer = window.setTimeout(() => {
      if (!settled) syncTitle();
    }, 180);
    const stopTimer = window.setTimeout(() => {
      obs?.disconnect();
    }, 1800);
    const rootEl = document.getElementById('root');
    const obs = !syncTitle() && typeof MutationObserver !== 'undefined' && rootEl ?
    new MutationObserver(() => {
      if (syncTitle()) obs.disconnect();
    }) :
    null;
    if (obs && rootEl) {
      obs.observe(rootEl, { childList: true, subtree: true });
    }
    return () => {
      window.cancelAnimationFrame(raf);
      window.clearTimeout(timer);
      window.clearTimeout(stopTimer);
      obs?.disconnect();
    };
  }, [location.pathname]);

  // One-time cleanup of the legacy chunk-reload guard (kept from the old
  // code-split reload loop fix).
  useEffect(() => {
    try {sessionStorage.removeItem('apex-chunk-reload-v1');} catch {/* storage may be blocked */}
  }, []);

  useEffect(() => {
    function onKeyDown(event) {
      if (event.key === 'Escape') {
        setShortcutOpen(false);
        return;
      }

      if (event.key === '?' && !isTypingTarget(event.target)) {
        event.preventDefault();
        setShortcutOpen((open) => !open);
        return;
      }

      if (isTypingTarget(event.target) || event.ctrlKey || event.metaKey || event.altKey) return;

      const key = event.key.toLowerCase();
      if (key === '/') {
        event.preventDefault();
        navigate(location.pathname.startsWith('/values') ? '/values/units/search' : '/wiki/units/search');
      } else if (key === 't') {
        event.preventDefault();
        navigate('/theme-editor');
      } else if (SHORTCUT_ROUTES[key]) {
        navigate(SHORTCUT_ROUTES[key]);
      }
    }

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [location.pathname, navigate]);

  // Gates, evaluated AFTER all hooks so hook order stays unconditional.
  // The staging UI stays closed while saved credentials are being verified;
  // GitHub Pages files still require separate server/edge access protection.
  // The public invite-claim page must stay reachable while the staging gate
  // or maintenance mode is up, otherwise a new editor can never redeem a link.
  const publicInvite = location.pathname.startsWith('/invite');
  if (!publicInvite && !maintenance.loading && maintenance.on && !isAdmin && !location.pathname.startsWith('/admin')) {
    // /admin stays reachable during maintenance, the login screen lives
    // there, so a logged-out owner can always get in and turn it off.
    return <MaintenancePage message={maintenance.message} />;
  }
  if (!publicInvite && isTestRealm && testRealmGate.on && (adminLoading || !isAdmin)) {
    return <AccessGate />;
  }

  return (
    <MotionConfig
      reducedMotion={motionAllowed ? 'never' : 'always'}
      skipAnimations={!motionAllowed}
      transition={{ duration: animSpeed <= 0 ? 0 : 0.28 / Math.max(0.25, animSpeed), ease: [0.23, 1, 0.32, 1] }}
    >
    <SmoothScroll>
      <GlobalTooltip />
      <RouteEffects />
      <ScrollReveal />
      <HoloBackground />
      <MotionNotice />
      <RewardVfx />
      <GlobalAnnouncement />
      {maintenance.on && isAdmin && !location.pathname.startsWith('/admin') &&
        <div role="status" style={{ position: 'fixed', bottom: '14px', right: '14px', zIndex: 90, background: 'rgba(229, 72, 77, 0.15)', border: '1px solid rgba(229, 72, 77, 0.5)', color: '#ff9b9b', borderRadius: '12px', padding: '10px 14px', fontSize: '13px', maxWidth: '300px' }}>
          {__iconText("\uD83D\uDEE0\uFE0F")} Maintenance mode is ON, visitors see the maintenance page. Manage it in the admin dashboard.
        </div>
        }
      <a
          className="skip-link"
          href="#main-content"
          onClick={(e) => {
            // Focus, not just scroll: a skipped-to main must receive the
            // keyboard, otherwise the next Tab is back in the header.
            const target = document.getElementById('main-content');
            if (!target) return;
            e.preventDefault();
            target.setAttribute('tabindex', '-1');
            target.focus();
            target.scrollIntoView({ block: 'start' });
          }}
        >
        Skip to main content
      </a>
      <Header />
      <MobileBottomNav />
      <ShortcutHelp open={shortcutOpen} onClose={() => setShortcutOpen(false)} isAdmin={isAdmin} />
      <BugReportButton />
      {/* SEARCH MENU V2, unified fuzzy/typo-tolerant engine replaces the
             legacy command palette as the Ctrl+K surface (operator spec). */}
      {searchOpen && <SearchMenuV2 onClose={() => setSearchOpen(false)} />}
      <OfflineValuesBanner />
      <BackToTop />
      {!location.pathname.startsWith('/admin') && <FirstTimeTutorial />}
      {!location.pathname.startsWith('/admin') && <PageLessons />}
      <AchievementPopup />
      <UnitImageLightbox />
      <ErrorBoundary>
        <AppRoutes />
      </ErrorBoundary>
      {/* Quick Start's fallback spotlight target: one global, always-present
             anchor so a step can never resolve to "nothing to highlight". */}
      <TourAnchor page={location.pathname} search={location.search} />
      <footer className="site-footer">
        <span>
          Apex WIKI &amp; Values | Unofficial companion for Ball Tower Defense. Not affiliated with Roblox Corporation or Cash Grab Studios.
        </span>
        <span className="site-footer-links">
          <Link to="/changelog">What's new</Link>
          <span aria-hidden="true">·</span>
          <Link to="/about">About</Link>
          <span aria-hidden="true">·</span>
          <Link to="/contact">Contact</Link>
          <span aria-hidden="true">·</span>
          <Link to="/privacy">Privacy</Link>
          <span aria-hidden="true">·</span>
          <Link to="/terms">Terms</Link>
          <span aria-hidden="true">·</span>
          <Link to="/disclaimer">Disclaimer</Link>
          <span aria-hidden="true">·</span>
          <button type="button" className="footer-privacy-button" onClick={openPrivacyChoices}>Privacy choices</button>
          <span aria-hidden="true">·</span>
          <Link to="/credits">Credits</Link>
          <span aria-hidden="true">·</span>
          <button type="button" className="footer-privacy-button" onClick={openApexGuide}>Quick start</button>
          <span aria-hidden="true">·</span>
          <button
              type="button"
              className="footer-privacy-button"
              aria-pressed={sfxOn}
              title={sfxOn ? 'Sound effects are on' : 'Sound effects are off (default)'}
              onClick={() => {const next = !sfxOn;setSfxEnabled(next);setSfxOn(next);}}
            >
            Sound: {sfxOn ? 'on' : 'off'}
          </button>
        </span>
      </footer>
      <PrivacyChoices />
    </SmoothScroll>
    </MotionConfig>);

}
