import CoolIcon from '../CoolIcon';
import { iconText as __iconText } from "../IconText";

import './TipWallet.css';

// ============================================================================
// TIP WALLET, the shared currency control for every minigame.
//
// Replaces three different implementations of the same thing:
//   Ball Knowledge  .bk-hint-btn rendered "💡 Letter" chips + a bare "💡 0"
//   Balling         .ball-hint-btn rendered "💡 {n}"
//   Ballonomics     .bono-hint-btn rendered "💡 Hint ({n})"
//
// They now all render this component, and the balance it shows is the SAME
// wallet the Rewards Shop spends (utils/tips.js). The icon is drawn, not an
// emoji, so it matches the rest of the chrome and can be tinted per game.
//
//   <TipWallet balance={n} />                       read-only counter
//   <TipWallet balance={n} onUse={fn} cost={1} />    spend button
//   <TipWallet balance={n} actions={[{id,label,onUse,disabled}]} />  choice chips
// ============================================================================

export function TipIcon({ size = 16 }) {return <CoolIcon name="gem" size={size} className="tip-icon" />;}



export default function TipWallet({
  balance,
  label = 'Tips',
  cost = 1,
  onUse = null,
  useLabel = 'Use tip',
  actions = null,
  disabled = false,
  hint = ''
}) {
  const canAfford = typeof balance === 'number' ? balance >= cost : true;

  return (
    <div className="tip-wallet" role="group" aria-label={`${label}: ${balance ?? '—'}`}>
      <span className="tip-wallet-count" title={hint || 'Same tips you spend in the Rewards Shop'}>
        <TipIcon size={17} />
        <strong>{balance ?? '—'}</strong>
        <span className="tip-wallet-word">{__iconText(label)}</span>
      </span>

      {actions?.length ?
      <div className="tip-wallet-actions">
          {actions.map((a) =>
        <button
          key={a.id}
          type="button"
          className="tip-wallet-btn"
          onClick={a.onUse}
          disabled={disabled || a.disabled || !canAfford}
          title={a.title || `${a.label} · costs ${a.cost ?? cost} tips`}
        >
              {__iconText(a.label)}
              <em>{a.cost ?? cost}</em>
            </button>
        )}
        </div> :
      onUse ?
      <button
        type="button"
        className="tip-wallet-btn"
        onClick={onUse}
        disabled={disabled || !canAfford}
        title={canAfford ? `${useLabel} · costs ${cost} tips` : `Needs ${cost} tips`}
      >
          {useLabel}
          <em>{cost}</em>
        </button> :
      null}
    </div>);

}
