import { iconText as __iconText } from "../IconText";import CoolIcon from '../CoolIcon';

// ============================================================================
// ADMIN RAIL, the persistent left navigation for the editor panel.
//
// Before this existed the only way to change sections on a wide screen was a
// strip of pills crammed into the top bar, and editing tools (Values / WIKI)
// were reachable only from inside those screens. The rail makes the whole map
// visible at once and keeps it on screen while you scroll a long form.
//
// Groups mirror the roles matrix: Start, Editors, Community, System.
// Items the signed-in role cannot use are not rendered at all, same rule the
// top bar already followed.
// ============================================================================

// Only names that exist in CoolIcon; no new icon set for the panel.
const ICON = {
  dashboard: 'activity', values: 'diamond', wiki: 'book-open', logs: 'refresh',
  bugs: 'warning', announcements: 'bolt', bot: 'rocket', create: 'sparkles'
};

const GROUPS = [
{
  id: 'start',
  label: 'Start',
  items: [{ id: 'dashboard', label: 'Mission control', icon: ICON.dashboard }]
},
{
  id: 'editors',
  label: 'Editors',
  items: [
  { id: 'values', label: 'Values editor', icon: ICON.values, needs: 'value' },
  { id: 'spreadsheet', label: 'Spreadsheet', icon: 'scale', needs: 'value' },
  { id: 'wiki', label: 'WIKI editor', icon: ICON.wiki, needs: 'wiki' },
  { id: 'create', label: 'Create anything', icon: ICON.create, needs: 'wiki' }]

},
{
  id: 'history',
  label: 'History',
  items: [{ id: 'logs', label: 'Change history', icon: ICON.logs }]
},
{
  id: 'community',
  label: 'Community',
  items: [
  { id: 'bugs', label: 'Bug reports', icon: ICON.bugs, manage: true },
  { id: 'announcements', label: 'Announcements', icon: ICON.announcements, manage: true },
  { id: 'bot', label: 'Bot dashboard', icon: ICON.bot, manage: true }]

}];


export default function AdminRail({
  activeView, setActiveView, setActiveTool, setSpreadsheetMode,
  valueAllowed, wikiAllowed, canManageSite, onResetPassword, onSignOut,
  draftCount = 0
}) {
  const allowed = (item) => {
    if (item.manage && !canManageSite) return false;
    if (item.needs === 'value') return valueAllowed;
    if (item.needs === 'wiki') return wikiAllowed;
    return true;
  };

  const go = (id) => {
    if (id === 'spreadsheet') {
      setSpreadsheetMode?.(true);
      setActiveView('values');
      setActiveTool?.('values');
      return;
    }
    setSpreadsheetMode?.(false);
    if (id === 'wiki') setActiveTool?.('units');
    if (id === 'values') setActiveTool?.('values');
    setActiveView(id);
  };

  // The spreadsheet is the Values editor in table form, so "Values editor"
  // stays highlighted while it is open; the top bar shows the exact mode.
  const isActive = (id) => id === 'spreadsheet' ? false : activeView === id;

  return (
    <nav className="admin-rail" aria-label="Editor sections">
      {GROUPS.map((group) => {
        const items = group.items.filter(allowed);
        if (!items.length) return null;
        return (
          <div key={group.id} className="admin-rail-group">
            <div className="admin-rail-kicker">{__iconText(group.label)}</div>
            {items.map((item) =>
            <button
              key={item.id}
              type="button"
              className={`admin-rail-item${isActive(item.id) ? ' active' : ''}`}
              aria-current={isActive(item.id) ? 'page' : undefined}
              onClick={() => go(item.id)}
            >
                <CoolIcon name={item.icon} size={17} className="admin-rail-icon" />
                <span>{__iconText(item.label)}</span>
                {item.id === 'dashboard' && draftCount > 0 &&
              <span className="admin-count-badge" title="Unsaved drafts in this browser">{draftCount}</span>
              }
              </button>
            )}
          </div>);

      })}

      <div className="admin-rail-foot">
        <button type="button" className="admin-rail-item" onClick={onResetPassword}>
          <CoolIcon name="key" size={17} className="admin-rail-icon" />
          <span>My passcode</span>
        </button>
        <button type="button" className="admin-rail-item" onClick={onSignOut}>
          <CoolIcon name="logout" size={17} className="admin-rail-icon" />
          <span>Sign out</span>
        </button>
      </div>
    </nav>);

}
