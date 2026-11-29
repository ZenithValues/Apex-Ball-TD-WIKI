import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { AnimatePresence, LayoutGroup, motion } from 'framer-motion';
import apexLogo from '../assets/apex-values-wiki-logo.png';
import { TOP_NAV_LINKS } from '../config/navigation';
import { useAdminStatus } from '../hooks/useAdminStatus';
import { prefetchRoute } from '../AppRoutes';
import { applyTheme, DEFAULT_THEME, loadTheme, saveTheme, THEME_PRESETS } from '../config/theme';
import { applyUXSettings, HEADER_STYLES, loadUXSettings, saveUXSettings, SURFACE_STYLES } from '../utils/uxSettings';
import './Header.css';

const QUICK_PRESET_IDS = [
  'apex-classic',
  'cyber-cyan',
  'omega-violet',
  'crimson-eclipse',
  'venom-matrix',
  'daylight',
];

const NAV_ICONS = {
  '/wiki': (
    <>
      <path d="M3.5 5.5c2.8-1.1 5.6-.7 8.5 1.1v11.5c-2.9-1.8-5.7-2.2-8.5-1.1z" />
      <path d="M20.5 5.5c-2.8-1.1-5.6-.7-8.5 1.1v11.5c2.9-1.8 5.7-2.2 8.5-1.1z" />
    </>
  ),
  '/values': (
    <>
      <path d="M12 3.2 20.5 10 12 20.8 3.5 10z" />
      <path d="M3.5 10h17M8.2 4.8 12 10l3.8-5.2" />
    </>
  ),
  '/values/calculator': (
    <>
      <rect x="5" y="3.2" width="14" height="17.6" rx="2.4" />
      <path d="M8.5 7.2h7M8.5 11.2h1.2m2.6 0h1.2m2.5 0h.1M8.5 14.8h1.2m2.6 0h1.2m2.5 0h.1" />
    </>
  ),
  '/minigames': (
    <>
      <path d="M7.2 8.2h9.6c1.9 0 2.9 1.4 3.5 4.2l.6 2.8c.4 1.9-1.3 2.8-2.6 1.7L16 14.8H8l-2.3 2.1c-1.3 1.1-3 .2-2.6-1.7l.6-2.8c.6-2.8 1.6-4.2 3.5-4.2z" />
      <path d="M7.4 10.2v3.6M5.6 12h3.6M15.8 11.1h.1M17.6 12.9h.1" />
    </>
  ),
  '/achievements': (
    <path d="M8 4.2h8v3.8c0 3.8-1.5 5.8-4 5.8S8 11.8 8 8zM8 6H5.2v2c0 2 1 3 2.8 3M16 6h2.8v2c0 2-1 3-2.8 3M12 13.8v4M8.2 19.8h7.6" />
  ),
  '/theme-editor': (
    <>
      <path d="M12 3.2a8.8 8.8 0 1 0 0 17.6h1.1c1.4 0 2-1.4 1.1-2.4-.8-.9-.2-2.1 1-2.1h1.7a3.9 3.9 0 0 0 3.9-3.9A8.8 8.8 0 0 0 12 3.2z" />
      <circle cx="7.8" cy="11.2" r="0.9" fill="currentColor" stroke="none" />
      <circle cx="10.4" cy="7.7" r="0.9" fill="currentColor" stroke="none" />
      <circle cx="14.5" cy="7.9" r="0.9" fill="currentColor" stroke="none" />
    </>
  ),
};

export default function Header() {
  const { isAdmin } = useAdminStatus();
  const location = useLocation();
  const links = TOP_NAV_LINKS;
  const [mobileOpen, setMobileOpen] = useState(false);
  const [themePopOpen, setThemePopOpen] = useState(false);
  const [activeTheme, setActiveTheme] = useState(() => (typeof window === 'undefined' ? DEFAULT_THEME : loadTheme()));
  const [uxSettings, setUxSettings] = useState(() => (typeof window === 'undefined' ? { surfaceStyle: 'obsidian', headerStyle: 'dock' } : loadUXSettings()));
  const themePopRef = useRef(null);

  useEffect(() => {
    setMobileOpen(false);
    setThemePopOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    const onTheme = (e) => {
      if (e.detail) setActiveTheme(e.detail);
      else setActiveTheme(loadTheme());
    };
    const onUx = (e) => {
      if (e.detail) setUxSettings(e.detail);
      else setUxSettings(loadUXSettings());
    };
    window.addEventListener('apex-theme-updated', onTheme);
    window.addEventListener('apex-ux-updated', onUx);
    return () => {
      window.removeEventListener('apex-theme-updated', onTheme);
      window.removeEventListener('apex-ux-updated', onUx);
    };
  }, []);

  useEffect(() => {
    if (!themePopOpen) return undefined;
    function onDocClick(event) {
      if (themePopRef.current && !themePopRef.current.contains(event.target)) {
        setThemePopOpen(false);
      }
    }
    function onKeyDown(event) {
      if (event.key === 'Escape') setThemePopOpen(false);
    }
    document.addEventListener('mousedown', onDocClick);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [themePopOpen]);

  function openSearchPalette() {
    setMobileOpen(false);
    setThemePopOpen(false);
    window.dispatchEvent(new CustomEvent('apex:open-palette'));
  }

  function applyQuickPreset(preset) {
    const current = loadTheme();
    const next = {
      ...preset,
      effects: { ...current.effects },
      rewards: { ...current.rewards },
      custom: { ...current.custom },
    };
    saveTheme(next);
    applyTheme(next);
  }

  function updateQuickUX(key, value) {
    const current = loadUXSettings();
    const next = { ...current, [key]: value };
    if (key === 'motionOverride' && value === 'on') {
      next.reducedMotion = false;
      next.smoothScroll = true;
      if (!Number(next.animSpeed)) next.animSpeed = 1;
    }
    applyUXSettings(next);
    saveUXSettings(next);
  }

  const isHome = location.pathname === '/';
  const isCalcRoute = location.pathname.startsWith('/values/calculator');
  const quickPresets = QUICK_PRESET_IDS.map((id) => THEME_PRESETS.find((p) => p.id === id)).filter(Boolean);

  return (
    <header className={`site-header${isHome ? ' site-header-home' : ''}`}>
      <div className="header-inner">
        <div className="brand">
          <NavLink to="/" className="brand-link">
            <span className="brand-mark">
              <img src={apexLogo} alt="" className="brand-logo" width={2000} height={2000} />
            </span>
            <span className="brand-lockup">
              <span className="brand-text">APEX</span>
              <span className="brand-sep" aria-hidden="true" />
              <span className="brand-text-dim">
                <span className="brand-dot" aria-hidden="true" />
                WIKI · VALUES
              </span>
            </span>
          </NavLink>
        </div>

        <LayoutGroup id="header-nav-group">
          <nav className="main-nav" aria-label="Main navigation">
            {links.map((link) => {
              const matches =
                link.to === '/'
                  ? location.pathname === '/'
                  : link.to === '/values'
                    ? location.pathname.startsWith('/values') && !isCalcRoute
                    : location.pathname === link.to || location.pathname.startsWith(`${link.to}/`);

              return (
                <Link
                  key={link.to}
                  to={link.to}
                  aria-current={matches ? 'page' : undefined}
                  className={matches ? 'nav-item active' : 'nav-item'}
                  onMouseEnter={() => prefetchRoute(link.to)}
                  onFocus={() => prefetchRoute(link.to)}
                >
                  {matches && (
                    <motion.span
                      layoutId="header-nav-pill"
                      className="nav-active-pill"
                      aria-hidden="true"
                      transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
                    />
                  )}
                  <span className="nav-item-content">
                    <svg className="nav-item-icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                      {NAV_ICONS[link.to]}
                    </svg>
                    <span className="nav-item-label">{link.label}</span>
                  </span>
                </Link>
              );
            })}
          </nav>
        </LayoutGroup>

        <div className="header-utilities">
          <button
            type="button"
            className="header-action-btn header-search-btn"
            onClick={openSearchPalette}
            aria-label="Open quick search (Ctrl+K)"
            title="Quick search (Ctrl+K)"
          >
            <svg className="header-action-icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="11" cy="11" r="7" />
              <path d="m20 20-3.8-3.8" />
            </svg>
            <span className="header-action-label">Search</span>
            <kbd className="header-kbd">Ctrl K</kbd>
          </button>

          <div className="header-theme-wrap" ref={themePopRef}>
            <button
              type="button"
              className={`header-action-btn header-theme-btn${themePopOpen ? ' is-open' : ''}`}
              onClick={() => setThemePopOpen((v) => !v)}
              aria-expanded={themePopOpen}
              aria-haspopup="dialog"
              aria-label="Quick theme switcher"
              title="Quick theme & surface switcher"
            >
              <span className="header-theme-orb" style={{ background: activeTheme?.colors?.accent || 'var(--accent)' }} aria-hidden="true" />
              <span className="header-theme-name">{activeTheme?.name?.replace(/[^\w\s-]/g, '').trim() || 'Theme'}</span>
              <svg className="header-theme-chev" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <path d="m6 9 6 6 6-6" />
              </svg>
            </button>

            <AnimatePresence>
              {themePopOpen && (
                <motion.div
                  className="header-theme-pop"
                  role="dialog"
                  aria-label="Quick theme switcher"
                  initial={{ opacity: 0, y: -8, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -6, scale: 0.98 }}
                  transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
                >
                  <div className="htp-head">
                    <div>
                      <span className="htp-kicker">ACTIVE APPEARANCE</span>
                      <strong className="htp-title">{activeTheme?.name || 'Custom Theme'}</strong>
                    </div>
                    <span className="htp-hex">{activeTheme?.colors?.accent || '#ffffff'}</span>
                  </div>

                  <div className="htp-group">
                    <span className="htp-label">Quick Presets</span>
                    <div className="htp-presets">
                      {quickPresets.map((preset) => (
                        <button
                          key={preset.id}
                          type="button"
                          className={activeTheme?.id === preset.id ? 'htp-chip active' : 'htp-chip'}
                          onClick={() => applyQuickPreset(preset)}
                        >
                          <span className="htp-dot" style={{ background: preset.colors.accent }} />
                          <span>{preset.name}</span>
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="htp-group">
                    <span className="htp-label">Surface Material</span>
                    <div className="htp-seg">
                      {SURFACE_STYLES.map((surface) => (
                        <button
                          key={surface.value}
                          type="button"
                          className={(uxSettings.surfaceStyle || 'obsidian') === surface.value ? 'htp-pill active' : 'htp-pill'}
                          onClick={() => updateQuickUX('surfaceStyle', surface.value)}
                        >
                          {surface.label.split(' ')[1] || surface.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="htp-group">
                    <span className="htp-label">Top Bar Style</span>
                    <div className="htp-seg">
                      {HEADER_STYLES.map((style) => (
                        <button
                          key={style.value}
                          type="button"
                          className={(uxSettings.headerStyle || 'dock') === style.value ? 'htp-pill active' : 'htp-pill'}
                          onClick={() => updateQuickUX('headerStyle', style.value)}
                        >
                          {style.label.split(' ')[0]}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="htp-toggles">
                    <button
                      type="button"
                      className={uxSettings.highContrast ? 'htp-pill active' : 'htp-pill'}
                      onClick={() => updateQuickUX('highContrast', !uxSettings.highContrast)}
                    >
                      High Contrast: {uxSettings.highContrast ? 'ON' : 'OFF'}
                    </button>
                    <button
                      type="button"
                      className={uxSettings.motionOverride === 'off' ? 'htp-pill active' : 'htp-pill'}
                      onClick={() => updateQuickUX('motionOverride', uxSettings.motionOverride === 'off' ? 'auto' : 'off')}
                    >
                      Motion: {uxSettings.motionOverride === 'off' ? 'Reduced' : 'Smooth'}
                    </button>
                  </div>

                  <Link to="/theme-editor" className="htp-studio-link" onClick={() => setThemePopOpen(false)}>
                    <span>Open Full Theme Studio</span>
                    <span aria-hidden="true">→</span>
                  </Link>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {isAdmin && (
            <NavLink
              to="/admin"
              className={({ isActive }) => (isActive ? 'header-chip header-chip-admin active' : 'header-chip header-chip-admin')}
            >
              <span className="header-admin-label">Admin</span>
            </NavLink>
          )}

          <button
            type="button"
            className={`header-menu-btn${mobileOpen ? ' is-open' : ''}`}
            onClick={() => setMobileOpen((v) => !v)}
            aria-expanded={mobileOpen}
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
          >
            <span aria-hidden="true">{mobileOpen ? '✕' : '☰'}</span>
          </button>
        </div>
      </div>

      <AnimatePresence>
        {mobileOpen && (
          <motion.nav
            className="header-mobile-drawer"
            aria-label="Mobile navigation"
            initial={{ opacity: 0, y: -12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.38, ease: [0.16, 1, 0.3, 1] }}
          >
            <button type="button" className="header-mobile-search" onClick={openSearchPalette}>
              <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="11" cy="11" r="7" />
                <path d="m20 20-3.8-3.8" />
              </svg>
              <span>Quick Search Units &amp; Pages…</span>
              <kbd>Ctrl K</kbd>
            </button>
            {links.map((link) => (
              <NavLink
                key={link.to}
                to={link.to}
                end={link.to === '/values' || link.to === '/'}
                className={({ isActive }) => {
                  const eff = link.to === '/values' && isCalcRoute ? false : isActive;
                  return eff ? 'header-mobile-link active' : 'header-mobile-link';
                }}
              >
                <svg className="nav-item-icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                  {NAV_ICONS[link.to]}
                </svg>
                <span>{link.label}</span>
              </NavLink>
            ))}
            {isAdmin && (
              <NavLink to="/admin" className={({ isActive }) => (isActive ? 'header-mobile-link active' : 'header-mobile-link')}>
                Admin Panel
              </NavLink>
            )}
          </motion.nav>
        )}
      </AnimatePresence>
    </header>
  );
}
