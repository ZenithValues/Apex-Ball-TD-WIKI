import { iconText as __iconText } from "../../components/IconText";import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import PageShell from '../../components/PageShell';
import UnitExplorer from '../../components/UnitExplorer';
import ThemeCutout, { getCutoutForRarity } from '../../components/ThemeCutout';
import { getRarityGlow } from '../../data/taxonomy';
import { WIKI_NAV } from '../../config/navigation';
import { useData } from '../../context/DataContext';
import { buildRarityBrowse } from '../../utils/rarityBrowse';
import { itemIconFor } from '../../config/itemIcons';
import CoolIcon from '../../components/CoolIcon';
import { WIKI_ITEM_SECTIONS } from '../../config/wikiSections';
// Decorative site icons only; unit records keep their existing artwork.
import { WIKI_PORTAL_ART, sectionArtFor } from '../../config/sectionArt';
import './WikiHome.css';
import './CatalogRedesign.css';

const WIKI_PORTALS = [
{ to: '/wiki/compare', icon: WIKI_PORTAL_ART.compare, label: 'Unit Comparison', sub: 'Side-by-side unit stat cards & upgrades' },
{ to: '/wiki/units/search', icon: WIKI_PORTAL_ART.search, label: 'Unit Search', sub: 'Filter by role, passives & DPS' },
{ to: '/wiki/units/Omegas', icon: WIKI_PORTAL_ART.omega, label: 'Omega Stat Sheets', sub: 'Endgame upgrade paths & scaling' },
{ to: '/wiki/units/Shiny%20Omegas', icon: WIKI_PORTAL_ART.shiny, label: 'Shiny Index', sub: 'Shiny variants & stat multipliers' }];


const WIKI_SECTION_LINKS = [
...WIKI_ITEM_SECTIONS.map((section) => ({ to: `/wiki/${section.path}`, label: section.label, sub: 'Browse WIKI entries', art: sectionArtFor(section.path) })),
...WIKI_PORTALS.map((p) => ({ to: p.to, label: p.label, sub: p.sub, art: p.icon }))];


import DepthScene from '../../components/DepthScene';
import KineticText from '../../components/KineticText';

export default function WikiHome() {
  // Counts come from the LIVE roster, so editor-added / deleted units and
  // rarity edits are reflected immediately on the Browse by Rarity cards.
  const { unitValues } = useData();
  const rarityCards = useMemo(() => buildRarityBrowse(unitValues), [unitValues]);
  return (
    <PageShell sidebarTitle="WIKI" navTree={WIKI_NAV}>
      <div className="catalog-hub catalog-wiki">
      <header className="catalog-hero">
        <div className="catalog-hero-copy"><span className="catalog-eyebrow"><CoolIcon name="book-open" size={16} /> APEX REFERENCE</span>
          <h1>Wiki<span> / units &amp; more</span></h1>
          <p>Find unit stats, upgrades, abilities and everything else in the game.</p>
          <div className="catalog-hero-actions"><Link className="catalog-button primary hero-btn" to="/wiki/units/search"><CoolIcon name="search" size={17} /> Search units</Link><Link className="catalog-button" to="/wiki/compare"><CoolIcon name="scale" size={17} /> Compare units</Link></div>
        </div>
        <div className="catalog-hero-panel"><span className="catalog-panel-label">THE WIKI</span><strong>{rarityCards.reduce((sum, item) => sum + item.count, 0)}</strong><span>units across {rarityCards.length} rarities</span><div className="catalog-panel-line" /><p>Browse the full roster by rarity or jump into a stat sheet.</p></div>
      </header>
      <DepthScene className="wiki-home-depth" />

      <section className="wiki-restored-sections" aria-label="WIKI sections" style={{ margin: '28px 0 8px' }}>
        <h2 style={{ margin: '0 0 12px', fontSize: '1.1rem' }}><KineticText text="Explore the wiki" /></h2>
        <div className="wiki-browse-grid">
          {WIKI_SECTION_LINKS.map((link) =>
            <Link key={link.to} to={link.to} className="wiki-portal-tile wiki-browse-tile">
              {link.art ?
              <ThemeCutout as="span" src={link.art} className="wiki-section-art" /> :
              <span className="wiki-section-icon" aria-hidden="true"><CoolIcon name={itemIconFor(link.label, 'box')} size={20} /></span>}
              <div className="wiki-portal-text">
                <strong>{__iconText(link.label)}</strong>
                <span>{link.sub}</span>
              </div>
            </Link>
            )}
        </div>
      </section>

      <UnitExplorer mode="wiki" />

      <section className="hub-tier-section" aria-label="WIKI Unit Rarity Tiers">
        <div className="hub-tier-head">
          <h2>Browse units by rarity</h2>
        </div>

        <div className="hub-tier-grid">
          {rarityCards.map(({ rarity, count, shinyRarity, shinyCount }) => {
              const glow = getRarityGlow(rarity);
              return (
                <div
                  key={rarity}
                  className="hub-tier-card wiki-blueprint-card"
                  style={{ '--tier-glow': glow }}
                >
                <ThemeCutout
                    variant={getCutoutForRarity(rarity)}
                    className="hub-tier-cutout"
                    tintColor={glow}
                  />
                <div className="hub-tier-body">
                  <div className="hub-tier-title-row">
                    <span className="hub-tier-dot" style={{ background: glow }} />
                    <h3>{rarity}</h3>
                    <span className="hub-tier-count">{count}</span>
                  </div>
                </div>
                <div className="hub-tier-links">
                  <Link
                      to={`/wiki/units/${encodeURIComponent(rarity)}`}
                      className="hub-tier-btn primary"
                    >
                    Base ({count}) →
                  </Link>
                  {shinyCount > 0 &&
                    <Link
                      to={`/wiki/units/${encodeURIComponent(shinyRarity)}`}
                      className="hub-tier-btn shiny"
                    >
                      {__iconText("\u2728")} Shiny ({shinyCount})
                    </Link>
                    }
                </div>
              </div>);

            })}
        </div>
      </section>
      </div>
    </PageShell>);

}
