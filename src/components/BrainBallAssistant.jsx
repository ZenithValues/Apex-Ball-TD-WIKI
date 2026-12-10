import { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { searchIndex, buildSearchIndex } from '../utils/unifiedSearch';
import { BASE_UNITS } from '../data/units';
import { playSfx } from '../utils/sfx';
import KineticText from './KineticText';
import './BrainBallAssistant.css';
import CoolIcon from './CoolIcon';

// ============================================================================
// APEX ASSISTANT (Brain Ball), ALWAYS ONLINE (2026-12-07).
// A persistent floating helper with a SPEECH BALLOON. Never shuts down: it
// lives at the app root for every page, remembers the conversation across
// pages, and answers from a local knowledge engine (navigation, unit lookups
// via the unified fuzzy index, values help, minigames, editor roles).
// ============================================================================

const KNOWLEDGE = [
  { match: /(hi|hello|hey|yo)\b/i, answer: "Hey! I'm Brain Ball, always here. Ask me about units, values, trading, minigames, or type 'help'." },
  { match: /help|what can you do/i, answer: "I can: look up any unit ('find templeball'), explain values/demand/scarcity, explain the trade calculator, list minigames, explain editor roles, or take you anywhere ('go to shop')." },
  { match: /(what|how).*(value|worth)/i, answer: "Values come from live market estimates edited by the Value Team. Open VALUES → a unit → the value card shows estimate, demand and scarcity. The Trade Calculator compares both sides of a deal." },
  { match: /(demand|scarcity)/i, answer: "Demand = how badly players want the unit (Awful → Above Average). Scarcity = how hard it is to find: Flooded → Very Common → Standard → Limited → Rare → Exotic → Extremely Rare → 1/1 → N/A." },
  { match: /(shiny)/i, answer: "Shiny variants deal 50% more damage (x1.5). Shiny Autosync writes their stats automatically; shiny pages show shiny stats even before sync catches up." },
  { match: /(trade|calculator|fair|wfl)/i, answer: "Trade Calculator (VALUES menu): pick units + extras on both sides, it sums values and tells you who wins and by how much." },
  { match: /(minigame|play|game)/i, answer: "Five minigames: Ball Knowledge, Ballonomics, Balling, Ballinionaire's Show (daily stats trivia) and Memory Match (daily 16 pairs). All except endless modes earn tips for the Cosmetic Shop!" },
  { match: /(tips|shop|cosmetic)/i, answer: "Tips are earned in every minigame except endless variants. Spend them in the Cosmetic Shop on themes, effects and special finishes." },
  { match: /(role|editor|permission|trial)/i, answer: "Roles: Owner/Admin (everything), Lead Value/WIKI Editors (their domain + announcements + domain logs), Value/WIKI Editors (edits only), Trial Value Editors (≤20% value changes), Trial WIKI Editors (wiki only), Head Moderator (trade sessions + logs), Moderator (sessions view)." },
  { match: /(inventory)/i, answer: "Inventory Manager (VALUES → Inventory): insert every unit you own, it saves per-IP on the APEX server with offline background sync." },
  { match: /(card|trading card)/i, answer: "Trading Card Generator (VALUES → Card): fully custom colors, frames, unit art and text lines like 'LF x' / 'NLF x', exports PNG." },
  { match: /(search|find|typo)/i, answer: "Unified Search (Ctrl+K or /search) is fuzzy + typo tolerant, 'templebal' finds TempleBall. It covers units, values, tools and editors." },
  { match: /(achievement|trophy)/i, answer: "Achievements track deep progression chains (Bronze → Apex) across minigames, collections, cards and more. New popups show tier colors and progress." },
  { match: /(sfx|sound|audio)/i, answer: "SFX can be toggled in the Cosmetic Shop header, tiny synthesized sounds, no downloads." },
];

const FALLBACKS = [
  "Not sure I caught that, try 'help' for what I know, or 'find <unit>' to look something up.",
  "Hmm! I answer best about units, values, trading, minigames, roles and navigation. Type 'help'!",
];

export default function BrainBallAssistant() {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState(() => {
    try {
      const raw = sessionStorage.getItem('apex-brainball-chat');
      return raw ? JSON.parse(raw) : [{ from: 'bot', text: "Hey! I'm Brain Ball, your always-online assistant. Type 'help' to see what I can do." }];
    } catch {
      return [{ from: 'bot', text: "Hey! I'm Brain Ball, your always-online assistant. Type 'help' to see what I can do." }];
    }
  });
  const [input, setInput] = useState('');
  // No autonomous pulse any more: a control that animates itself forever is
  // an attention tax. One pulse only when the tab regains focus after 60s.
  const [pulse, setPulse] = useState(false);
  const nav = useNavigate();
  const location = useLocation();
  const listRef = useRef(null);
  const index = useMemo(() => buildSearchIndex({ units: BASE_UNITS, values: BASE_UNITS }), []);

  useEffect(() => {
    try { sessionStorage.setItem('apex-brainball-chat', JSON.stringify(messages.slice(-40))); } catch { /* ignore */ }
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: 'smooth' });
  }, [messages, open]);

  // Discoverability comes from the labelled launcher, not a looping animation.
  // One pulse when the visitor returns to the tab after being away a while.
  useEffect(() => {
    let hiddenAt = 0;
    function onVisibility() {
      if (document.hidden) { hiddenAt = Date.now(); return; }
      if (hiddenAt && Date.now() - hiddenAt > 60000) setPulse(true);
    }
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, []);

  useEffect(() => {
    if (!pulse) return undefined;
    const t = setTimeout(() => setPulse(false), 6000);
    return () => clearTimeout(t);
  }, [pulse]);

  function answer(text) {
    const t = text.trim();
    const go = t.match(/^(?:go to|open|take me to)\s+(.+)$/i);
    if (go) {
      const hits = searchIndex(index, go[1], 1);
      if (hits[0]) {
        nav(hits[0].to);
        return `On it, heading to ${hits[0].title}.`;
      }
      return `I couldn't find a page called "${go[1]}".`;
    }
    const find = t.match(/^(?:find|lookup|look up|who is|what is)\s+(.+)$/i);
    if (find) {
      const hits = searchIndex(index, find[1], 3);
      if (hits.length) {
        return `Top matches:\n${hits.map((h) => `• ${h.title} (${h.subtitle})`).join('\n')}`;
      }
      return `Nothing matched "${find[1]}", it may be misspelled, but I'm typo tolerant so try fewer letters.`;
    }
    for (const k of KNOWLEDGE) {
      if (k.match.test(t)) return k.answer;
    }
    return FALLBACKS[Math.floor(Math.random() * FALLBACKS.length)];
  }

  function send() {
    const text = input;
    if (!text.trim()) return;
    playSfx('click');
    setMessages((m) => [...m, { from: 'user', text }]);
    setInput('');
    setTimeout(() => {
      setMessages((m) => [...m, { from: 'bot', text: answer(text) }]);
      playSfx('hover');
    }, 260);
  }

  return (
    <div className={`bba-root ${open ? 'open' : ''} ${pulse && !open ? 'pulse' : ''}`} data-testid="brain-ball-assistant">
      {open && (
        <div className="bba-panel" role="dialog" aria-label="Brain Ball assistant">
          <header className="bba-head">
            <div className="bba-avatar" aria-hidden="true"><CoolIcon name="bulb" size={20} /></div>
            <div>
              <strong>Brain Ball</strong>
              <span className="bba-status">always online</span>
            </div>
            <button type="button" className="bba-close" onClick={() => setOpen(false)} aria-label="Close assistant">×</button>
          </header>
          <div className="bba-balloon" aria-hidden={false}>
            {messages.slice(-2).map((m, i) => (
              m.from === 'bot' && i === 1 ? (
                <div key={i} className="bba-speech">
                  <KineticText text={m.text} step={0.03} />
                </div>
              ) : null
            ))}
          </div>
          <div className="bba-log" ref={listRef}>
            {messages.map((m, i) => (
              <div key={i} className={`bba-msg ${m.from}`}>{m.text}</div>
            ))}
          </div>
          <div className="bba-inputrow">
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && send()}
              placeholder="Ask Brain Ball… ('help')"
              aria-label="Message Brain Ball"
            />
            <button type="button" onClick={send}>Send</button>
          </div>
        </div>
      )}
      <button
        type="button"
        className="bba-fab"
        onClick={() => { setOpen((o) => !o); setPulse(false); playSfx('flip'); }}
        aria-label="Open Brain Ball assistant"
      >
        🧠
      </button>
    </div>
  );
}
