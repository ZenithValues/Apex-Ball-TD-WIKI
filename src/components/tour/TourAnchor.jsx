import { iconText as __iconText } from "../IconText";import brainBallMascot from '../../assets/units/provided/brainball.png';
import './TourAnchor.css';

// ============================================================================
// TOUR ANCHOR
//
// Quick Start walks real pages, so it needs a guaranteed target on each one:
// if a page gets redesigned and its old class names change, the spotlight
// would fall back to a full-screen dim. <TourAnchor> is the last entry in
// every step's selector chain, which means the tour can only ever degrade to
// "the whole page body is highlighted", never to "nothing is highlighted".
//
// It renders a thin, dismissible strip pinned to the bottom-left of the page
// body while the tour is driving (data-tour-anchor is only meaningful to the
// tour; the strip itself is visible but unobtrusive, and it is how a visitor
// notices the tour is on the page they were just taken to).
// ============================================================================

function pageLabel(page, search) {
  if (!page || page === '/') return search ? `/${search.replace(/^\?/, '')}` : 'Home';
  const tab = new URLSearchParams(search || '').get('tab');
  return tab ? `${page} · ${tab}` : page;
}

export default function TourAnchor({ page = '', search = '' }) {
  const label = pageLabel(page, search);
  return (
    <div className="tour-anchor" data-tour-anchor data-tour-page={page}>
      <img className="tour-anchor-art" src={brainBallMascot} alt="" aria-hidden="true" draggable="false" />
      <span className="tour-anchor-copy">
        <span className="tour-anchor-kicker">Quick start</span>
        <span className="tour-anchor-page">{__iconText(label)}</span>
      </span>
    </div>);

}
