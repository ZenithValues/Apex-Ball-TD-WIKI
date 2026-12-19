import CoolIcon from './CoolIcon';
import { iconText as __iconText } from "./IconText";import { NavLink, useLocation } from 'react-router-dom';
import { MOBILE_NAV_LINKS } from '../config/navigation';
import { useAdminStatus } from '../hooks/useAdminStatus';
import './MobileBottomNav.css';

const NAV_ICONS = { Wiki: 'book-open', Values: 'gem', Calc: 'scale', Games: 'dice', Awards: 'target', Theme: 'palette', Bot: 'bolt', Admin: 'key' };

const MOBILE_TUTORIAL_TARGET = {
  '/wiki': 'mobile-nav-wiki',
  '/values': 'mobile-nav-values',
  '/values/calculator': 'mobile-nav-calc',
  '/minigames': 'mobile-nav-games',
  '/achievements': 'mobile-nav-awards',
  '/theme-editor': 'mobile-nav-theme'
};

export default function MobileBottomNav() {
  const { isAdmin } = useAdminStatus();
  const location = useLocation();
  const links = isAdmin ? [...MOBILE_NAV_LINKS, { to: '/bot', label: 'Bot', icon: '🤖' }, { to: '/admin', label: 'Admin', icon: '🛡️' }] : MOBILE_NAV_LINKS;
  const isCalcRoute = location.pathname.startsWith('/values/calculator');

  return (
    <nav className={isAdmin ? 'mobile-bottom-nav with-admin' : 'mobile-bottom-nav'} aria-label="Mobile quick navigation">
      {links.map((link) =>
      <NavLink
        key={link.to}
        to={link.to}
        data-tutorial-target={MOBILE_TUTORIAL_TARGET[link.to]}
        className={({ isActive }) => {
          const effectiveActive = link.to === '/values' && isCalcRoute ? false : isActive;
          return effectiveActive ? 'mbn-item active' : 'mbn-item';
        }}
      >
          <CoolIcon className="mbn-icon" name={NAV_ICONS[link.label]} size={20} />
          <span className="mbn-label">{__iconText(link.label)}</span>
        </NavLink>
      )}
    </nav>);

}
