import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import {
  getPrivacyChoice,
  savePrivacyChoice,
  PRIVACY_OPEN_EVENT,
} from '../utils/privacyChoices';
import './PrivacyChoices.css';

// First-party consent control for OPTIONAL on-device statistics. Essential
// settings and the offline cache never depend on this choice. Optional local
// statistics default to OFF and nothing optional is written before consent.
export default function PrivacyChoices() {
  const [open, setOpen] = useState(() => getPrivacyChoice() === null);
  const [customize, setCustomize] = useState(false);
  const [localStats, setLocalStats] = useState(false);

  // The banner is fixed to the bottom. Without extra page padding it sits on
  // top of the footer and makes links like "What's new" / "Credits" impossible
  // to click, one of the reported "bottom pages don't work" bugs.
  useEffect(() => {
    const root = document.documentElement;
    if (open) root.dataset.privacyBanner = 'open';
    else delete root.dataset.privacyBanner;
    return () => { delete root.dataset.privacyBanner; };
  }, [open]);

  useEffect(() => {
    const show = () => {
      const current = getPrivacyChoice();
      if (current) {
        setLocalStats(current.localStats);
      }
      setCustomize(true);
      setOpen(true);
    };
    window.addEventListener(PRIVACY_OPEN_EVENT, show);
    return () => window.removeEventListener(PRIVACY_OPEN_EVENT, show);
  }, []);

  if (!open || typeof document === 'undefined') return null;

  function choose(nextLocalStats) {
    savePrivacyChoice({ localStats: nextLocalStats, ads: true });
    setLocalStats(nextLocalStats);
    setCustomize(false);
    setOpen(false);
  }

  return createPortal(
    <section className="privacy-choice" aria-labelledby="privacy-choice-title" aria-describedby="privacy-choice-description" role="dialog" aria-modal="false">
      <div className="privacy-choice-copy">
        <h2 id="privacy-choice-title">Your privacy choices</h2>
        <p id="privacy-choice-description">
          We store only essential settings (appearance, accessibility and an offline cache) on your device. Optional on-device visit statistics are <strong>off by default</strong>. Public pages include non-personalized display ads via AdsTerra.
        </p>
        {customize && (
          <div className="privacy-choice-options" style={{ display: 'grid', gap: 6, margin: '10px 0' }}>
            <label style={{ fontSize: '0.8rem', display: 'flex', gap: 8, alignItems: 'center' }}>
              <input type="checkbox" checked={localStats} onChange={(e) => setLocalStats(e.target.checked)} />
              Optional on-device statistics (local achievements only)
            </label>
          </div>
        )}
        <Link to="/privacy" onClick={() => setOpen(false)}>Privacy notice</Link>
        {' · '}
        <Link to="/cookies" onClick={() => setOpen(false)}>Cookie notice</Link>
        {' · '}
        <Link to="/terms" onClick={() => setOpen(false)}>Terms</Link>
        {' · '}
        <Link to="/about" onClick={() => setOpen(false)}>About</Link>
        {' · '}
        <Link to="/contact" onClick={() => setOpen(false)}>Contact</Link>
      </div>
      <div className="privacy-choice-actions">
        {/* Wording contract: the same three verbs appear in this panel, the
            Cookie notice and the Privacy policy. Do not rename one alone. */}
        <button type="button" onClick={() => choose(false)}>Reject optional statistics</button>
        {customize ? (
          <button type="button" onClick={() => choose(localStats)}>Save choices</button>
        ) : (
          <button type="button" onClick={() => setCustomize(true)}>Customize</button>
        )}
        <button type="button" onClick={() => choose(true)}>Accept optional statistics</button>
      </div>
    </section>,
    document.body
  );
}
