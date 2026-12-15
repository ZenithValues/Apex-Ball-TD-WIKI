import { iconText as __iconText } from "./IconText";
import { useLocation } from 'react-router-dom';
import { useData } from '../context/DataContext';

import './OfflineValuesControl.css';

/** Fixed banner, mounted at app root so no filtered header traps it. */
export function OfflineValuesBanner() {
  const { offlineMode, setOfflineMode, browserOnline } = useData();
  const location = useLocation();
  const forcedOffline = offlineMode || !browserOnline;
  const onValuesPage = location.pathname.startsWith('/values') ||
  location.pathname.startsWith('/wiki') ||
  location.pathname === '/';
  if (!forcedOffline || !onValuesPage) return null;
  return (
    <div className="apex-offline-banner" role="status" data-apex-offline-badge="on">
      <span>{__iconText("\uD83D\uDCF4")} OFFLINE VALUES</span>
      <small>{offlineMode ? 'Showing the baked snapshot + cache' : 'No connection, showing cached data'}</small>
      <button type="button" onClick={() => setOfflineMode(false)} disabled={!browserOnline}>
        {browserOnline ? 'Go live' : 'Waiting for connection'}
      </button>
    </div>);

}
