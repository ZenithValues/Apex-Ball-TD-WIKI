import { iconText as __iconText } from "../IconText";import { useState } from 'react';
import { APEX_KV_URL, getAdminHeaders } from '../../utils/apexClient';
import { encodeState } from '../../utils/tradePersistence';
import { formatCompactNumber, formatSiteDate } from '../../utils/formatNumber';

export default function ConfirmedTradesPanel() {
  const [open, setOpen] = useState(false);
  const [reports, setReports] = useState([]);
  const [cursor, setCursor] = useState(null);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  async function load(next = null) {
    setBusy(true);setMessage('');
    try {
      const suffix = next ? `?cursor=${encodeURIComponent(next)}` : '';
      const response = await fetch(`${APEX_KV_URL}/confirmed-trades${suffix}`, { headers: getAdminHeaders(), cache: 'no-store' });
      if (!response.ok) throw new Error('Could not load reports. Check your session and Worker deployment.');
      const data = await response.json();
      setReports((previous) => next ? [...previous, ...data.reports] : data.reports);
      setCursor(data.cursor || null);
    } catch (error) {setMessage(error.message);} finally
    {setBusy(false);}
  }
  async function review(id, status) {
    setBusy(true);setMessage('');
    try {
      const response = await fetch(`${APEX_KV_URL}/confirmed-trades/review`, { method: 'POST', headers: getAdminHeaders(), body: JSON.stringify({ id, status }) });
      if (!response.ok) throw new Error('Could not update the report.');
      setReports((previous) => previous.map((item) => item.id === id ? { ...item, status } : item));
    } catch (error) {setMessage(error.message);} finally
    {setBusy(false);}
  }
  function tradeLink(report) {
    const pack = (side) => side.map(({ slug, quantity }) => [slug, quantity]);
    return `/values/calculator?trade=${encodeURIComponent(encodeState({ a: pack(report.a), b: pack(report.b) }))}`;
  }
  const sideText = (side) => side.map((row) => `${formatCompactNumber(row.quantity)} × ${row.slug.replace('currency:', '')}`).join(', ');
  return <section className="confirmed-review card">
    <div className="confirmed-review-head"><div><h2>Completed trade reports</h2><p>Player-reported, not independently verified. Review before making value changes.</p></div><button type="button" onClick={() => {const next = !open;setOpen(next);if (next) load();}}>{open ? 'Close' : 'Open reports'}</button></div>
    {open && <div>
      <button type="button" disabled={busy} onClick={() => load()}>Refresh</button>
      {busy && <p>Loading…</p>}{message && <p role="alert">{__iconText(message)}</p>}
      {!busy && !reports.length && !message && <p>No reports on this page.</p>}
      {reports.map((report) => <article key={report.id} className="confirmed-review-row">
        <div><strong>{report.status}</strong> · {formatSiteDate(report.submittedAt)}</div>
        <p><b>Side A:</b> {sideText(report.a)}</p><p><b>Side B:</b> {sideText(report.b)}</p>
        <div className="confirmed-review-actions"><a href={tradeLink(report)} target="_blank" rel="noreferrer">Open in calculator</a><button type="button" disabled={busy} onClick={() => review(report.id, 'reviewed')}>Mark reviewed</button><button type="button" disabled={busy} onClick={() => review(report.id, 'dismissed')}>Dismiss</button><button type="button" disabled={busy} onClick={() => review(report.id, 'pending')}>Reopen</button></div>
      </article>)}
      {cursor && <button type="button" disabled={busy} onClick={() => load(cursor)}>Load more</button>}
    </div>}
  </section>;
}
