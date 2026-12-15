import { iconText as __iconText } from "../components/IconText";import { Link } from 'react-router-dom';
import KineticText from '../components/KineticText';

// A genuinely light 404. The old version mounted the full unit search panel
// (3,000+ DOM nodes / ~1 MB) just to tell someone a page does not exist.
export default function NotFound() {
  const typedPath = typeof window !== 'undefined' ? window.location.pathname : '';
  return (
    <main id="main-content" className="page-shell notfound-main">
      <div style={{ fontSize: 64, lineHeight: 1, marginBottom: 10 }} aria-hidden="true">{__iconText("\uD83E\uDDED")}</div>
      <KineticText as="h1" text="Page not found" />
      <p style={{ margin: '0 auto 22px', maxWidth: 480, color: 'var(--text-dim, rgba(255,255,255,0.6))' }}>
        The page <code style={{ color: 'var(--accent, #4d9dff)', wordBreak: 'break-all' }}>{typedPath}</code> doesn&apos;t exist, it may have been renamed or removed.
      </p>
      <div style={{ display: 'flex', gap: 12, justifyContent: 'center', flexWrap: 'wrap' }}>
        <Link to="/" className="badge filled" style={{ padding: '10px 18px' }}>{__iconText("\uD83C\uDFE0")} Home</Link>
        <Link to="/wiki" className="badge" style={{ padding: '10px 18px' }}>{__iconText("\uD83D\uDCD6")} WIKI</Link>
        <Link to="/values" className="badge" style={{ padding: '10px 18px' }}>{__iconText("\uD83D\uDCB0")} Values</Link>
        <Link to="/wiki/units/search" className="badge" style={{ padding: '10px 18px' }}>{__iconText("\uD83D\uDD0D")} Search units</Link>
      </div>
    </main>);

}
