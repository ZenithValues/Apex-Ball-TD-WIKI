import { useEffect, useState } from 'react';
import { summarizeLogs, activitySeries } from '../../utils/logsV2';
import { fetchChangeLog } from '../../utils/apexClient';
import { useAdminStatus } from '../../hooks/useAdminStatus';
import { canViewLogs, canViewValueLogs, canViewWikiLogs } from '../../utils/roles';
import './LogsV2Panel.css';
import { formatSiteNumber } from '../../utils/formatNumber';

// LOGS V2, dynamic contribution analytics: % contribution per editor, domain
// splits (VALUE / WIKI), activity timeline. Visibility follows the roles matrix.

export default function LogsV2Panel() {
  const { role } = useAdminStatus();
  const [entries, setEntries] = useState([]);
  const [domain, setDomain] = useState('all');
  const [error, setError] = useState(null);

  const seeValue = canViewValueLogs(role);
  const seeWiki = canViewWikiLogs(role);
  const effectiveDomain = domain === 'all' && !canViewLogs(role, 'all') ? (seeValue ? 'value' : 'wiki') : domain;

  useEffect(() => {
    let alive = true;
    fetchChangeLog().then((log) => {
      if (!alive) return;
      const arr = Array.isArray(log) ? log : log?.entries || [];
      setEntries(arr);
    }).catch((e) => { if (alive) setError(String(e?.message || e)); });
    return () => { alive = false; };
  }, []);

  const summary = summarizeLogs(entries, { domain: effectiveDomain });
  const series = activitySeries(entries, 14);
  const maxDay = Math.max(1, ...series.map((d) => d.value + d.wiki));

  return (
    <section className="card logs-v2" data-testid="logs-v2">
      <header className="lv2-head">
        <h2>LOGS V2 · Editor Contributions</h2>
        <div className="lv2-domains">
          {seeValue && seeWiki && (
            <>
              {['all', 'value', 'wiki'].map((d) => (
                <button key={d} type="button" className={effectiveDomain === d ? 'active' : ''} onClick={() => setDomain(d)}>{d}</button>
              ))}
            </>
          )}
          {(seeValue || seeWiki) && !(seeValue && seeWiki) && <span className="badge">{seeValue ? 'VALUE logs' : 'WIKI logs'}</span>}
        </div>
      </header>

      {error && <p className="lv2-error">Changelog unavailable: {error}</p>}

      <div className="lv2-timeline" title="Last 14 days of edits">
        {series.map((d) => (
          <div key={d.date} className="lv2-bar" style={{ height: `${Math.max(4, ((d.value + d.wiki) / maxDay) * 100)}%` }} title={`${d.date}: ${d.value} value / ${d.wiki} wiki`} />
        ))}
      </div>

      <table className="lv2-table">
        <thead>
          <tr>
            <th>Editor</th>
            <th>Edits</th>
            <th>% contribution</th>
            <th>Value movement</th>
            <th>% of movement</th>
            <th>Active days</th>
            <th>Unique units</th>
            <th>Last active</th>
          </tr>
        </thead>
        <tbody>
          {summary.contributors.map((c) => (
            <tr key={c.author}>
              <td>{c.author}</td>
              <td>{c.edits} <small>({c.valueEdits}V / {c.wikiEdits}W)</small></td>
              <td>
                <div className="lv2-pct"><span style={{ width: `${Math.min(100, c.editSharePct)}%` }} />{c.editSharePct}%</div>
              </td>
              <td>{formatSiteNumber(c.valueMovement, { full: true })}</td>
              <td>
                <div className="lv2-pct"><span style={{ width: `${Math.min(100, c.valueSharePct)}%` }} />{c.valueSharePct}%</div>
              </td>
              <td>{c.activeDays}</td>
              <td>{c.uniqueSlugs}</td>
              <td>{c.lastActive ? new Date(c.lastActive).toLocaleDateString() : '·'}</td>
            </tr>
          ))}
          {summary.contributors.length === 0 && (
            <tr><td colSpan={8} className="lv2-empty">No entries in this domain yet.</td></tr>
          )}
        </tbody>
      </table>
      <p className="lv2-foot">Dynamic summary · generated {new Date(summary.generatedAt).toLocaleTimeString()} · {summary.totalEdits} total edits</p>
    </section>
  );
}
