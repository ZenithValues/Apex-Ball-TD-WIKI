import CoolIcon from './CoolIcon';
import { iconText as __iconText } from "./IconText";


export const STATUS_META = {
  rising: { label: 'Rising', color: '#34d399' },
  slowly_rising: { label: 'Slowly Rising', color: '#86efac' },
  stable: { label: 'Stable', color: '#ffffff' },
  slowly_dropping: { label: 'Slowly Dropping', color: '#fca5a5' },
  falling: { label: 'Dropping', color: '#f87171' },
  fluctuating: { label: 'Fluctuating', color: '#fbbf24' }
};

/** Status / trend metadata for one unit (shared by the pill and the ValuePillow). */
export function trendMeta(unit) {
  return STATUS_META[unit?.trend] || null;
}

export function TrendGlyph({ color, size = 14 }) {return <span style={{ color, display: 'inline-flex' }}><CoolIcon name="activity" size={size} /></span>;}
