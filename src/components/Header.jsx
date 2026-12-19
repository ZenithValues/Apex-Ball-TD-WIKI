import CoolIcon from './CoolIcon';
import { iconText as __iconText } from "./IconText";import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { AnimatePresence, LayoutGroup, motion } from 'framer-motion';
import apexLogo from '../assets/apex-logo.png';
import { ADMIN_TOP_NAV, BOT_TOP_NAV, TOP_NAV_LINKS } from '../config/navigation';
import { useAdminStatus } from '../hooks/useAdminStatus';
import { prefetchRoute } from '../AppRoutes';
import { DEFAULT_THEME, loadTheme } from '../config/theme';
import { applyUXSettings, HEADER_STYLES, loadUXSettings, saveUXSettings, SURFACE_STYLES } from '../utils/uxSettings';
import './Header.css';

const NAV_ICONS = { '/wiki': 'book-open', '/values': 'gem', '/minigames': 'dice', '/theme-editor': 'palette', '/bot': 'bolt', '/admin': 'key' };
const SUBNAV_ICONS = { hub: 'box', search: 'search', compare: 'scale', calculator: 'scale', afford: 'bag', minigames: 'dice', achievements: 'target', rewards: 'bag', studio: 'palette', colors: 'palette', surfaces: 'box', motion: 'activity', access: 'users', vault: 'save', dashboard: 'activity', 'edit-values': 'gem', 'edit-wiki': 'book-open', logs: 'book-open', bugs: 'warning', announcements: 'bulb' };

function matchesNavLink(link, pathname) {
  if (Array.isArray(link.matchPaths) && link.matchPaths.length > 0) {
    return link.matchPaths.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
  }
  return link.to === '/' ?
  pathname === '/' :
  pathname === link.to || pathname.startsWith(`${link.to}/`);
}

export default function Header() {
  const { isAdmin } = useAdminStatus();
  const location = useLocation();
  const navItems = isAdmin ? [...TOP_NAV_LINKS, BOT_TOP_NAV, ADMIN_TOP_NAV] : TOP_NAV_LINKS;

  const [mobileOpen, setMobileOpen] = useState(false);
  const [openMobileGroup, setOpenMobileGroup] = useState(null);
  const [openDropdown, setOpenDropdown] = useState(null);
  const [themePopOpen, setThemePopOpen] = useState(false);
  const [activeTheme, setActiveTheme] = useState(() => typeof window === 'undefined' ? DEFAULT_THEME : loadTheme());
  const [uxSettings, setUxSettings] = useState(() => typeof window === 'undefined' ? { surfaceStyle: 'obsidian', headerStyle: 'dock' } : loadUXSettings());
  const themePopRef = useRef(null);
  const navRef = useRef(null);
  const closeTimerRef = useRef(null);
  const switchTimerRef = useRef(null);
  const openDropdownRef = useRef(null);
  const pinnedDropdownRef = useRef(null);
  const hoverOpenedRef = useRef({ key: null, at: 0 });

  useEffect(() => {
    setMobileOpen(false);
    setOpenMobileGroup(null);
    openDropdownRef.current = null;
    pinnedDropdownRef.current = null;
    if (switchTimerRef.current) clearTimeout(switchTimerRef.current);
    setOpenDropdown(null);
    setThemePopOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    return () => {
      if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
      if (switchTimerRef.current) clearTimeout(switchTimerRef.current);
    };
  }, []);

  useEffect(() => {
    const onTheme = (e) => {
      if (e.detail) setActiveTheme(e.detail);else
      setActiveTheme(loadTheme());
    };
    const onUx = (e) => {
      if (e.detail) setUxSettings(e.detail);else
      setUxSettings(loadUXSettings());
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
      if (openDropdownRef.current && navRef.current && !navRef.current.contains(event.target)) {
        openDropdownRef.current = null;
        pinnedDropdownRef.current = null;
        setOpenDropdown(null);
      }
    }
    function onKeyDown(event) {
      if (event.key === 'Escape') {
        setThemePopOpen(false);
        openDropdownRef.current = null;
        pinnedDropdownRef.current = null;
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
    if (switchTimerRef.current) clearTimeout(switchTimerRef.current);
    // If another menu is currently open (especially pinned by click, or user is moving
    // diagonally down to the wide 2-col dropdown), require brief hover intent before switching.
    if (openDropdownRef.current && openDropdownRef.current !== key) {
      const intentDelay = pinnedDropdownRef.current === openDropdownRef.current ? 160 : 105;
      switchTimerRef.current = setTimeout(() => {
        pinnedDropdownRef.current = null;
        hoverOpenedRef.current = { key, at: Date.now() };
        openDropdownRef.current = key;
        setOpenDropdown(key);
        setThemePopOpen(false);
      }, intentDelay);
      return;
    }
    if (openDropdownRef.current !== key) {
      hoverOpenedRef.current = { key, at: Date.now() };
      openDropdownRef.current = key;
    }
    setOpenDropdown(key);
    setThemePopOpen(false);
  }

  function scheduleCloseMenu(key) {
    if (switchTimerRef.current) clearTimeout(switchTimerRef.current);
    if (pinnedDropdownRef.current === key) return;
    if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
    closeTimerRef.current = setTimeout(() => {
      if (pinnedDropdownRef.current === key) return;
      if (openDropdownRef.current === key) {
        openDropdownRef.current = null;
        setOpenDropdown(null);
      }
    }, 220);
  }

  function closeMenus() {
    if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
    if (switchTimerRef.current) clearTimeout(switchTimerRef.current);
    openDropdownRef.current = null;
    pinnedDropdownRef.current = null;
    setOpenDropdown(null);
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

  return (
    <header className={`site-header${isHome ? ' site-header-home' : ''}`}>
      <div className="header-inner">
        <div className="brand">
          <NavLink to="/" className="brand-link">
            <img src={apexLogo} alt="" className="brand-logo" width={34} height={34} />
            <span className="brand-lockup">
              <span className="brand-text">APEX</span>
              <span className="brand-text-dim">Values &amp; WIKI</span>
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
                      data-tutorial-target={
                      link.to === '/wiki' ? 'nav-wiki' :
                      link.to === '/values' ? 'nav-values' :
                      link.to === '/minigames' ? 'nav-minigames' :
                      link.to === '/achievements' ? 'nav-achievements' :
                      undefined
                      }
                      onFocus={() => prefetchRoute(link.to)}
                      onClick={() => closeMenus()}
                    >
                      {matches &&
                      <motion.span
                        layoutId="header-nav-pill"
                        className="nav-active-pill"
                        aria-hidden="true"
                        transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
                      />
                      }
                      <span className="nav-item-content">
                        <CoolIcon className="nav-item-icon" name={NAV_ICONS[link.to] || 'box'} size={18} />
                        <span className="nav-item-label">{__iconText(link.label)}</span>
                      </span>
                    </Link>
                    {hasMenu &&
                    <button
                      type="button"
                      className={`nav-item-toggle${matches ? ' active' : ''}`}
                      aria-expanded={isOpen}
                      aria-haspopup="menu"
                      aria-label={`${isOpen ? 'Close' : 'Open'} ${link.label} menu`}
                      onClick={(event) => {
                        event.preventDefault();
                        event.stopPropagation();
                        if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
                        setThemePopOpen(false);
                        if (
                        openDropdownRef.current === link.to &&
                        hoverOpenedRef.current.key === link.to &&
                        Date.now() - hoverOpenedRef.current.at < 500)
                        {
                          pinnedDropdownRef.current = link.to;
                          return;
                        }
                        hoverOpenedRef.current = { key: null, at: 0 };
                        const next = openDropdownRef.current === link.to ? null : link.to;
                        openDropdownRef.current = next;
                        pinnedDropdownRef.current = next;
                        setOpenDropdown(next);
                      }}
                    >
                        <CoolIcon className="nav-item-chev" name="chevron-down" size={16} />
                      </button>
                    }
                  </div>

                  {hasMenu &&
                  <div className="nav-dropdown">
                      <AnimatePresence>
                        {isOpen &&
                      <motion.div
                        key={link.to}
                        className="nav-dropdown-motion"
                        role="menu"
                        aria-label={`${link.label} subsections`}
                        initial={{ opacity: 0, y: -3 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -2 }}
                        transition={{ duration: 0.12, ease: [0.16, 1, 0.3, 1] }}
                      >
                            <div className={`nav-dropdown-panel${link.children.length > 6 ? ' is-grid' : ''}`}>
                              {link.children.map((sub) => {
                            const subActive = location.pathname + location.search === sub.to ||
                            sub.to.indexOf('?') === -1 && location.pathname === sub.to && !location.search;
                            const subIcon = SUBNAV_ICONS[sub.icon] || NAV_ICONS[link.to];
                            return (
                              <Link
                                key={sub.to}
                                to={sub.to}
                                role="menuitem"
                                className={subActive ? 'nav-dropdown-link active' : 'nav-dropdown-link'}
                                onMouseEnter={() => prefetchRoute(sub.to.split('?')[0])}
                                onClick={() => closeMenus()}
                              >
                                    <span className="nav-dropdown-icon" aria-hidden="true">
                                      <CoolIcon name={subIcon || 'box'} size={20} />
                                    </span>
                                    <span className="nav-dropdown-copy">
                                      <span className="nav-dropdown-title">{__iconText(sub.label)}</span>
                                      {sub.desc && <span className="nav-dropdown-desc">{sub.desc}</span>}
                                    </span>
                                  </Link>);

                          })}
                            </div>
                          </motion.div>
                      }
                      </AnimatePresence>
                    </div>
                  }
                </div>);

            })}
          </nav>
        </LayoutGroup>

        <div className="header-utilities">
          <a
            className="header-action-btn header-discord-btn"
            href="https://discord.gg/j6gD2MnMee"
            target="_blank"
            rel="noopener noreferrer"
            aria-label="APEX Discord server (opens in a new tab)"
            onClick={closeMenus}
          >
            <svg className="header-discord-icon" viewBox="0 0 24 24" aria-hidden="true" fill="currentColor">
              <path d="M20.317 4.3698a19.7913 19.7913 0 00-4.8851-1.5152.0741.0741 0 00-.0785.0371c-.211.3753-.4447.8648-.6083 1.2495-1.8447-.2762-3.68-.2762-5.4868 0-.1636-.3933-.4058-.8742-.6177-1.2495a.077.077 0 00-.0785-.037 19.7363 19.7363 0 00-4.8852 1.515.0699.0699 0 00-.0321.0277C.5334 9.0458-.319 13.5799.0992 18.0578a.0824.0824 0 00.0312.0561c2.0528 1.5076 4.0413 2.4228 5.9929 3.0294a.0777.0777 0 00.0842-.0276c.4616-.6304.8731-1.2952 1.226-1.9942a.076.076 0 00-.0416-.1057c-.6528-.2476-1.2743-.5495-1.8722-.8923a.077.077 0 01-.0076-.1277c.1258-.0943.2517-.1923.3718-.2914a.0743.0743 0 01.0776-.0105c3.9278 1.7933 8.18 1.7933 12.0614 0a.0739.0739 0 01.0785.0095c.1202.099.246.1981.3728.2924a.077.077 0 01-.0066.1276 12.2986 12.2986 0 01-1.873.8914.0766.0766 0 00-.0407.1067c.3604.698.7719 1.3628 1.225 1.9932a.076.076 0 00.0842.0286c1.961-.6067 3.9495-1.5219 6.0023-3.0294a.077.077 0 00.0313-.0552c.5004-5.177-.8382-9.6739-3.5485-13.6604a.061.061 0 00-.0312-.0286zM8.02 15.3312c-1.1825 0-2.1569-1.0857-2.1569-2.419 0-1.3332.9555-2.4189 2.157-2.4189 1.2108 0 2.1757 1.0952 2.1568 2.419 0 1.3332-.9555 2.4189-2.1569 2.4189zm7.9748 0c-1.1825 0-2.1569-1.0857-2.1569-2.419 0-1.3332.9554-2.4189 2.1569-2.4189 1.2108 0 2.1757 1.0952 2.1568 2.419 0 1.3332-.946 2.4189-2.1568 2.4189z" />
            </svg>
            <span className="header-discord-label">DISCORD</span>
          </a>
          <div className="header-theme-wrap" ref={themePopRef}>
            <button
              type="button"
              className={`header-action-btn header-theme-btn${themePopOpen ? ' is-open' : ''}`}
              data-tutorial-target="theme-switcher"
              onClick={() => {
                closeMenus();
                setThemePopOpen((v) => !v);
              }}
              aria-expanded={themePopOpen}
              aria-haspopup="dialog"
              aria-label="Quick theme switcher"
              title="Quick theme & surface switcher"
            >
              <span className="header-theme-orb" style={{ background: activeTheme?.colors?.accent || 'var(--accent)' }} aria-hidden="true" />
              <span className="header-theme-name">{activeTheme?.name?.replace(/[^\w\s()+-]/g, '').trim() || 'Theme'}</span>
              <CoolIcon className="header-theme-chev" name="chevron-down" size={16} />
            </button>

            <AnimatePresence>
              {themePopOpen &&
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
                    <span className="htp-label">Surface Material</span>
                    <div className="htp-seg">
                      {SURFACE_STYLES.map((surface) =>
                    <button
                      key={surface.value}
                      type="button"
                      className={(uxSettings.surfaceStyle || 'obsidian') === surface.value ? 'htp-pill active' : 'htp-pill'}
                      onClick={() => updateQuickUX('surfaceStyle', surface.value)}
                    >
                          {surface.label.split(' ')[1] || surface.label}
                        </button>
                    )}
                    </div>
                  </div>

                  <div className="htp-group">
                    <span className="htp-label">Top Bar Style</span>
                    <div className="htp-seg">
                      {HEADER_STYLES.map((style) =>
                    <button
                      key={style.value}
                      type="button"
                      className={(uxSettings.headerStyle || 'dock') === style.value ? 'htp-pill active' : 'htp-pill'}
                      onClick={() => updateQuickUX('headerStyle', style.value)}
                    >
                          {style.label.split(' ')[0]}
                        </button>
                    )}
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
              }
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
        {mobileOpen &&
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
                      <CoolIcon className="nav-item-icon" name={NAV_ICONS[link.to] || 'box'} size={18} />
                      <span>{__iconText(link.label)}</span>
                    </Link>
                    {hasSubs &&
                  <button
                    type="button"
                    className={`header-mobile-expand${groupExpanded ? ' is-open' : ''}`}
                    aria-expanded={groupExpanded}
                    aria-label={`Toggle ${link.label} subsections`}
                    onClick={() => setOpenMobileGroup(groupExpanded ? null : link.to)}
                  >
                        <CoolIcon name="chevron-down" size={18} />
                      </button>
                  }
                  </div>
                  {hasSubs && groupExpanded &&
                <div className="header-mobile-subs">
                      {link.children.map((sub) => {
                    const subIcon = SUBNAV_ICONS[sub.icon] || NAV_ICONS[link.to];
                    return (
                      <Link
                        key={sub.to}
                        to={sub.to}
                        className="header-mobile-sublink"
                        onClick={() => setMobileOpen(false)}
                      >
                            <CoolIcon className="header-mobile-subicon" name={subIcon || 'box'} size={18} />
                            <span>{__iconText(sub.label)}</span>
                          </Link>);

                  })}
                    </div>
                }
                </div>);

          })}
            <div className="header-mobile-foot">
              <Link to="/" className="header-mobile-foot-link" onClick={() => setMobileOpen(false)}>Home</Link>
              <a href="https://discord.gg/j6gD2MnMee" target="_blank" rel="noopener noreferrer" className="header-mobile-foot-link" onClick={() => setMobileOpen(false)}>Discord</a>
              <Link to="/bug-report" className="header-mobile-foot-link bug" onClick={() => setMobileOpen(false)}>Report a Bug</Link>
              <Link to="/credits" className="header-mobile-foot-link" onClick={() => setMobileOpen(false)}>Credits</Link>
            </div>
          </motion.nav>
        }
      </AnimatePresence>
    </header>);

}
