import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { AnimatePresence, LayoutGroup, motion } from 'framer-motion';
import apexLogo from '../assets/apex-values-wiki-logo.png';
import { ADMIN_TOP_NAV, TOP_NAV_LINKS } from '../config/navigation';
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
  '/minigames': (
    <>
      <path d="M7.2 8.2h9.6c1.9 0 2.9 1.4 3.5 4.2l.6 2.8c.4 1.9-1.3 2.8-2.6 1.7L16 14.8H8l-2.3 2.1c-1.3 1.1-3 .2-2.6-1.7l.6-2.8c.6-2.8 1.6-4.2 3.5-4.2z" />
      <path d="M7.4 10.2v3.6M5.6 12h3.6M15.8 11.1h.1M17.6 12.9h.1" />
    </>
  ),
  '/theme-editor': (
    <>
      <path d="M12 3.2a8.8 8.8 0 1 0 0 17.6h1.1c1.4 0 2-1.4 1.1-2.4-.8-.9-.2-2.1 1-2.1h1.7a3.9 3.9 0 0 0 3.9-3.9A8.8 8.8 0 0 0 12 3.2z" />
      <circle cx="7.8" cy="11.2" r="0.9" fill="currentColor" stroke="none" />
      <circle cx="10.4" cy="7.7" r="0.9" fill="currentColor" stroke="none" />
      <circle cx="14.5" cy="7.9" r="0.9" fill="currentColor" stroke="none" />
    </>
  ),
  '/admin': (
    <path d="M12 3.2 19.5 6.4v4.8c0 4.9-3 8-7.5 9.8-4.5-1.8-7.5-4.9-7.5-9.8V6.4z" />
  ),
};

function matchesNavLink(link, pathname) {
  if (Array.isArray(link.matchPaths) && link.matchPaths.length > 0) {
    return link.matchPaths.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
  }
  return link.to === '/'
    ? pathname === '/'
    : pathname === link.to || pathname.startsWith(`${link.to}/`);
}

export default function Header() {
  const { isAdmin } = useAdminStatus();
  const location = useLocation();
  const navItems = isAdmin ? [...TOP_NAV_LINKS, ADMIN_TOP_NAV] : TOP_NAV_LINKS;

  const [mobileOpen, setMobileOpen] = useState(false);
  const [openMobileGroup, setOpenMobileGroup] = useState(null);
  const [openDropdown, setOpenDropdown] = useState(null);
  const [themePopOpen, setThemePopOpen] = useState(false);
  const [activeTheme, setActiveTheme] = useState(() => (typeof window === 'undefined' ? DEFAULT_THEME : loadTheme()));
  const [uxSettings, setUxSettings] = useState(() => (typeof window === 'undefined' ? { surfaceStyle: 'obsidian', headerStyle: 'dock' } : loadUXSettings()));
  const themePopRef = useRef(null);
  const navRef = useRef(null);
  const closeTimerRef = useRef(null);

  useEffect(() => {
    setMobileOpen(false);
    setOpenMobileGroup(null);
    setOpenDropdown(null);
    setThemePopOpen(false);
  }, [location.pathname, location.search]);

  useEffect(() => {
    return () => {
      if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
    };
  }, []);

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
    if (!themePopOpen && !openDropdown) return undefined;
    function onDocClick(event) {
      if (themePopOpen && themePopRef.current && !themePopRef.current.contains(event.target)) {
        setThemePopOpen(false);
      }
      if (openDropdown && navRef.current && !navRef.current.contains(event.target)) {
        setOpenDropdown(null);
      }
    }
    function onKeyDown(event) {
      if (event.key === 'Escape') {
        setThemePopOpen(false);
        setOpenDropdown(null);
      }
    }
    document.addEventListener('mousedown', onDocClick);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [themePopOpen, openDropdown]);

  function openMenu(key) {
    if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
    setOpenDropdown(key);
    setThemePopOpen(false);
  }

  function scheduleCloseMenu(key) {
    if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
    closeTimerRef.current = setTimeout(() => {
      setOpenDropdown((prev) => (prev === key ? null : prev));
    }, 120);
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
  const quickPresets = QUICK_PRESET_IDS.map((id) => THEME_PRESETS.find((p) => p.id === id)).filter(Boolean);

  return (
    <header className={`site-header${isHome ? ' site-header-home' : ''}`}>
      <div className="header-inner">
        <div className="brand">
          <NavLink to="/" className="brand-link">
            <img src={apexLogo} alt="" className="brand-logo" width={34} height={34} />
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
          <nav className="main-nav" ref={navRef} aria-label="Main navigation">
            {navItems.map((link) => {
              const matches = matchesNavLink(link, location.pathname);
              const hasMenu = Array.isArray(link.children) && link.children.length > 0;
              const isOpen = openDropdown === link.to;

              return (
                <div
                  key={link.to}
                  className={`nav-group${isOpen ? ' is-open' : ''}`}
                  onMouseEnter={() => {
                    prefetchRoute(link.to);
                    if (hasMenu) openMenu(link.to);
                  }}
                  onMouseLeave={() => {
                    if (hasMenu) scheduleCloseMenu(link.to);
                  }}
                >
                  <div className="nav-item-wrap">
                    <Link
                      to={link.to}
                      aria-current={matches ? 'page' : undefined}
                      className={matches ? 'nav-item active' : 'nav-item'}
                      onFocus={() => prefetchRoute(link.to)}
                      onClick={() => setOpenDropdown(null)}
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
                        {hasMenu && (
                          <svg className="nav-item-chev" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round">
                            <path d="m6 9 6 6 6-6" />
                          </svg>
                        )}
                      </span>
                    </Link>
                  </div>

                  <AnimatePresence>
                    {hasMenu && isOpen && (
                      <motion.div
                        className="nav-dropdown"
                        role="menu"
                        aria-label={`${link.label} subsections`}
                        initial={{ opacity: 0, y: -6, scale: 0.98 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: -4, scale: 0.98 }}
                        transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                      >
                        <div className="nav-dropdown-panel">
                          {link.children.map((sub) => {
                            const subActive = (location.pathname + location.search) === sub.to
                              || (sub.to.indexOf('?') === -1 && location.pathname === sub.to && !location.search);
                            return (
                              <Link
                                key={sub.to}
                                to={sub.to}
                                role="menuitem"
                                className={subActive ? 'nav-dropdown-link active' : 'nav-dropdown-link'}
                                onMouseEnter={() => prefetchRoute(sub.to.split('?')[0])}
                                onClick={() => setOpenDropdown(null)}
                              >
                                <span className="nav-dropdown-title">{sub.label}</span>
                                {sub.desc && <span className="nav-dropdown-desc">{sub.desc}</span>}
                              </Link>
                            );
                          })}
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              );
            })}
          </nav>
        </LayoutGroup>

        <div className="header-utilities">
          <div className="header-theme-wrap" ref={themePopRef}>
            <button
              type="button"
              className={`header-action-btn header-theme-btn${themePopOpen ? ' is-open' : ''}`}
              onClick={() => {
                setOpenDropdown(null);
                setThemePopOpen((v) => !v);
              }}
              aria-expanded={themePopOpen}
              aria-haspopup="dialog"
              aria-label="Quick theme switcher"
              title="Quick theme & surface switcher"
            >
              <span className="header-theme-orb" style={{ background: activeTheme?.colors?.accent || 'var(--accent)' }} aria-hidden="true" />
              <span className="header-theme-name">{activeTheme?.name?.replace(/[^\w\s()+-]/g, '').trim() || 'Theme'}</span>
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
            transition={{ duration: 0.34, ease: [0.16, 1, 0.3, 1] }}
          >
            {navItems.map((link) => {
              const eff = matchesNavLink(link, location.pathname);
              const hasSubs = Array.isArray(link.children) && link.children.length > 0;
              const groupExpanded = openMobileGroup === link.to;
              return (
                <div key={link.to} className="header-mobile-group">
                  <div className="header-mobile-row">
                    <Link
                      to={link.to}
                      className={eff ? 'header-mobile-link active' : 'header-mobile-link'}
                      onClick={() => setMobileOpen(false)}
                    >
                      <svg className="nav-item-icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                        {NAV_ICONS[link.to]}
                      </svg>
                      <span>{link.label}</span>
                    </Link>
                    {hasSubs && (
                      <button
                        type="button"
                        className={`header-mobile-expand${groupExpanded ? ' is-open' : ''}`}
                        aria-expanded={groupExpanded}
                        aria-label={`Toggle ${link.label} subsections`}
                        onClick={() => setOpenMobileGroup(groupExpanded ? null : link.to)}
                      >
                        <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round">
                          <path d="m6 9 6 6 6-6" />
                        </svg>
                      </button>
                    )}
                  </div>
                  {hasSubs && groupExpanded && (
                    <div className="header-mobile-subs">
                      {link.children.map((sub) => (
                        <Link
                          key={sub.to}
                          to={sub.to}
                          className="header-mobile-sublink"
                          onClick={() => setMobileOpen(false)}
                        >
                          {sub.label}
                        </Link>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </motion.nav>
        )}
      </AnimatePresence>
    </header>
  );
}
