import { iconText as __iconText } from "../../components/IconText";import { useEffect, useState } from 'react';
import PageShell from '../../components/PageShell';
import PageIntro from '../../components/PageIntro';
import { APEX_KV_URL, getAdminHeaders } from '../../utils/apexClient';
import { formatCompactNumber, parseCompactValue } from '../../utils/formatNumber';
import './CoinGemRatio.css';

export default function CoinGemRatio() {
  const [ratio, setRatio] = useState(null);
  const [amount, setAmount] = useState('1M');
  const [currency, setCurrency] = useState('gems');
  const [edit, setEdit] = useState('');
  const [message, setMessage] = useState('Loading ratio…');
  useEffect(() => {
    let active = true;
    fetch(`${APEX_KV_URL}/coin-gem-ratio`, { cache: 'no-store' }).then((r) => {if (!r.ok) throw Error();return r.json();}).then((data) => {
      if (!active) return;
      setRatio(data.ratio);setMessage(data.ratio ? '' : 'No ratio has been published yet.');
    }).catch(() => {if (active) setMessage('Could not load the ratio. Please try again later.');});
    return () => {active = false;};
  }, []);
  const number = parseCompactValue(amount);
  const result = ratio && Number.isFinite(number) && number >= 0 ? currency === 'gems' ? number * ratio.coinsPerGem : number / ratio.coinsPerGem : null;
  async function save(event) {
    event.preventDefault();
    const coinsPerGem = parseCompactValue(edit);
    if (!coinsPerGem || coinsPerGem <= 0) {setMessage('Enter a positive number of coins per gem.');return;}
    try {
      const response = await fetch(`${APEX_KV_URL}/coin-gem-ratio`, { method: 'POST', headers: getAdminHeaders(), body: JSON.stringify({ coinsPerGem }) });
      if (!response.ok) throw Error(response.status === 401 ? 'Sign in to the admin panel first.' : 'Could not save the ratio.');
      const data = await response.json();setRatio(data.ratio);setEdit('');setMessage('Ratio saved.');
    } catch (err) {setMessage(err.message || 'Could not save the ratio.');}
  }
  return <PageShell sidebarTitle="VALUES">
    <PageIntro title="Coin–Gem Ratio"><p>Convert using the current ratio set by the values team.</p></PageIntro>
    <section className="ratio-panel" aria-labelledby="ratio-title">
      <div><span className="ratio-eyebrow">CURRENT RATIO</span><h2 id="ratio-title">{ratio ? `1 gem = ${formatCompactNumber(ratio.coinsPerGem)} coins` : 'Not set yet'}</h2></div>
      <label htmlFor="ratio-amount">Amount</label><input id="ratio-amount" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="e.g. 1M" />
      <label htmlFor="ratio-currency">Convert from</label><select id="ratio-currency" value={currency} onChange={(e) => setCurrency(e.target.value)}><option value="gems">Gems</option><option value="coins">Coins</option></select>
      <div className="ratio-result"><span>Estimated {currency === 'gems' ? 'coins' : 'gems'}</span><strong>{result === null ? '—' : formatCompactNumber(result)}</strong></div>
      <p role="status">{__iconText(message)}</p>
    </section>
    <details className="ratio-editor"><summary>Team: update ratio</summary><form onSubmit={save}><label htmlFor="ratio-edit">Coins per 1 gem</label><input id="ratio-edit" value={edit} onChange={(e) => setEdit(e.target.value)} placeholder="e.g. 2.5" /><button type="submit">Publish ratio</button><p>Sign in to the admin panel before publishing.</p></form></details>
  </PageShell>;
}
