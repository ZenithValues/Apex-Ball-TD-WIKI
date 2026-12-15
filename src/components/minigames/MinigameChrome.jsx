import { iconText as __iconText } from "../IconText";import { Link } from 'react-router-dom';
import CoolIcon from '../CoolIcon';
// Styles live in pages/minigames/Minigames.css (single owner, imported by every
// game page and by the hub). Do not add a second stylesheet for this chrome.

// ============================================================================
// MINIGAME CHROME
// The one header / mode rail / stat strip used by all five daily games.
//
// Why a component and not just CSS: the five pages were rendering three
// different header shapes (centred hero, left hero, PageIntro) and two kinds of
// stat tile. Markup drift cannot happen if the markup lives in one file.
//
// A game supplies data only:
//   <MinigameHeader kicker="Pixel Reveal" title="Balling" tagline="…"
//                   note="Daily resets at 3PM EST." actions={<…>} />
//   <MinigameModes value={mode} onChange={setMode} modes={[{id,label,icon}]} />
//   <MinigameStats items={[{label:'Solves', value:12}, …]} />
// ============================================================================

export function MinigameHeader({ kicker, title, tagline, note, actions = null, back = '/minigames', backLabel = 'All minigames' }) {
  return (
    <header className="mg-head" data-mg-head="">
      <div className="mg-head-main">
        <Link className="mg-backlink" to={back}>
          <CoolIcon name="arrow-left" size={15} />
          {backLabel}
        </Link>
        {kicker && <p className="mg-kicker">{kicker}</p>}
        <h1 data-page-title={typeof title === 'string' ? title : undefined}>{__iconText(title)}</h1>
        {tagline && <p className="mg-tagline">{tagline}</p>}
        {note && <p className="mg-time-note">{note}</p>}
      </div>
      {actions && <div className="mg-head-actions">{actions}</div>}
    </header>);

}

export function MinigameModes({ modes, value, onChange, label = 'Game mode' }) {
  if (!modes?.length) return null;
  return (
    <div className="mg-modebar" role="group" aria-label={label}>
      {modes.map((m) =>
      <button
        key={m.id}
        type="button"
        className={`mg-mode${value === m.id ? ' active' : ''}`}
        aria-pressed={value === m.id}
        onClick={() => onChange?.(m.id)}
      >
          {m.icon && <span aria-hidden="true">{__iconText(m.icon)}</span>}
          {__iconText(m.label)}
        </button>
      )}
    </div>);

}

export function MinigameStats({ items = [] }) {
  const shown = items.filter(Boolean);
  if (!shown.length) return null;
  return (
    <section className="mg-stats" aria-label="Your progress">
      {shown.map((s) =>
      <div key={s.label} className={`mg-stat${s.accent ? ' accent' : ''}`}>
          <span>{__iconText(s.label)}</span>
          <strong>{s.value}</strong>
        </div>
      )}
    </section>);

}

/** The one playfield surface. Games put their board inside this. */
export function MinigamePanel({ title, kicker, actions = null, children, className = '' }) {
  return (
    <section className={`mg-panel ${className}`.trim()}>
      {(title || actions) &&
      <div className="mg-panel-head">
          <div>
            {kicker && <div className="apx-kicker">{kicker}</div>}
            {title && <h2>{__iconText(title)}</h2>}
          </div>
          {actions}
        </div>
      }
      {children}
    </section>);

}

export default MinigameHeader;
