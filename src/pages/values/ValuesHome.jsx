import { iconText as __iconText } from "../../components/IconText";import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import PageShell from '../../components/PageShell';
import UnitExplorer from '../../components/UnitExplorer';
import ThemeCutout, { getCutoutForRarity } from '../../components/ThemeCutout';
import { getRarityGlow } from '../../data/taxonomy';
import { VALUES_NAV } from '../../config/navigation';
import { useData } from '../../context/DataContext';
import { buildRarityBrowse } from '../../utils/rarityBrowse';
import { formatCompactNumber } from '../../utils/formatNumber';
import '../wiki/WikiHome.css';
import '../wiki/CatalogRedesign.css';
import CoolIcon from '../../components/CoolIcon';

import DepthScene from '../../components/DepthScene';
import KineticText from '../../components/KineticText';

export default function ValuesHome() {
  const { unitValues } = useData();

  // Live counts (see rarityBrowse.js): adding, deleting or re-rarifying a
  // unit in /admin updates these numbers on the next data refresh.
  const rarityCards = useMemo(() => buildRarityBrowse(unitValues), [unitValues]);

  // Top valued unit per rarity tier for the tier cards
  const topByRarity = useMemo(() => {
    const map = {};
    (unitValues || []).forEach((u) => {
      if (!u.hasValue || !u.tradeValue) return;
      if (!map[u.rarity] || u.tradeValue > map[u.rarity].tradeValue) {
        map[u.rarity] = u;
      }
    });
    return map;
  }, [unitValues]);

  return (
    <PageShell sidebarTitle="VALUES" navTree={VALUES_NAV}>
      <div className="catalog-hub catalog-values">
      <header className="catalog-hero">
        <div className="catalog-hero-copy"><span className="catalog-eyebrow"><CoolIcon name="gem" size={16} /> COMMUNITY VALUES</span>
          <h1>Values<span> / trading tools</span></h1>
          <p>Check unit values, compare an offer, or find what fits your budget.</p>
          <div className="catalog-hero-actions"><Link className="catalog-button primary" to="/values/calculator"><CoolIcon name="scale" size={17} /> Trade calculator</Link><Link className="catalog-button" to="/values/units/search"><CoolIcon name="search" size={17} /> Search values</Link><Link className="catalog-button" to="/values/afford">What can I afford?</Link><Link className="catalog-button" to="/values/ratio">Coin–gem ratio</Link></div>
        </div>
        <div className="catalog-hero-panel"><span className="catalog-panel-label">VALUE GUIDE</span><strong>{rarityCards.reduce((sum, item) => sum + item.count, 0)}</strong><span>units to explore</span><div className="catalog-panel-line" /><p>Demand and scarcity are shown as information. They do not multiply a unit’s value.</p></div>
      </header>
      <DepthScene className="values-home-depth" />


      <UnitExplorer mode="values" />

      <section className="hub-tier-section" aria-label="Unit Value Tiers">
        <div className="hub-tier-head">
          <h2><KineticText text="Browse values by rarity" /></h2>
        </div>

        <div className="hub-tier-grid">
          {rarityCards.map(({ rarity, count, shinyRarity, shinyCount }) => {
              const glow = getRarityGlow(rarity);
              const topUnit = topByRarity[rarity];
              return (
                <div
                  key={rarity}
                  className="hub-tier-card"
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
                  {topUnit &&
                    <p className="hub-tier-top-unit">
                      Top: <strong>{__iconText(topUnit.name)}</strong> · {__iconText("\uD83D\uDC8E")} {formatCompactNumber(topUnit.tradeValue)}
                    </p>
                    }
                </div>
                <div className="hub-tier-links">
                  <Link
                      to={`/values/units/${encodeURIComponent(rarity)}`}
                      className="hub-tier-btn primary"
                    >
                    Base ({count}) →
                  </Link>
                  {shinyCount > 0 &&
                    <Link
                      to={`/values/units/${encodeURIComponent(shinyRarity)}`}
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
