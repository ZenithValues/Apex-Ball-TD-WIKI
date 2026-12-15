import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

/** One visual treatment for legacy title hints and keyboard users. */
export default function GlobalTooltip() {
  const [tip, setTip] = useState(null);
  const current = useRef(null);
  useEffect(() => {
    let timer;
    function close() {
      clearTimeout(timer);
      const previous = current.current;
      if (previous) {
        if (!previous.node.hasAttribute('title')) previous.node.setAttribute('title', previous.text);
        if (previous.describedBy) previous.node.setAttribute('aria-describedby', previous.describedBy);
        else previous.node.removeAttribute('aria-describedby');
      }
      current.current = null;
      setTip(null);
    }
    function show(target, instant) {
      const node = target instanceof Element ? target.closest('[title]') : null;
      if (!node || node.closest('.term-tip,[data-tooltip-ignore]')) return;
      if (current.current?.node === node) return;
      close();
      const text = node.getAttribute('title')?.trim();
      if (!text) return;
      current.current = { node, text, describedBy: node.getAttribute('aria-describedby') };
      node.removeAttribute('title');
      node.setAttribute('aria-describedby', [current.current.describedBy, 'apex-global-tooltip'].filter(Boolean).join(' '));
      const render = () => {
        if (!node.isConnected || current.current?.node !== node) return close();
        const rect = node.getBoundingClientRect();
        const half = Math.min(132, (window.innerWidth - 24) / 2);
        const x = Math.max(half + 12, Math.min(window.innerWidth - half - 12, rect.left + rect.width / 2));
        const below = rect.top < 75;
        setTip({ text, x, y: below ? rect.bottom + 10 : rect.top - 10, below });
      };
      timer = setTimeout(render, instant ? 0 : 250);
    }
    const onMouseOver = (event) => show(event.target, false);
    const onFocus = (event) => show(event.target, true);
    const onMouseOut = (event) => { if (current.current?.node && !current.current.node.contains(event.relatedTarget)) close(); };
    const onBlur = (event) => { if (current.current?.node?.contains(event.target)) close(); };
    const onKey = (event) => { if (event.key === 'Escape') close(); };
    document.addEventListener('mouseover', onMouseOver);
    document.addEventListener('mouseout', onMouseOut);
    document.addEventListener('focusin', onFocus);
    document.addEventListener('focusout', onBlur);
    document.addEventListener('keydown', onKey);
    window.addEventListener('scroll', close, true);
    window.addEventListener('resize', close);
    return () => { close(); document.removeEventListener('mouseover', onMouseOver); document.removeEventListener('mouseout', onMouseOut); document.removeEventListener('focusin', onFocus); document.removeEventListener('focusout', onBlur); document.removeEventListener('keydown', onKey); window.removeEventListener('scroll', close, true); window.removeEventListener('resize', close); };
  }, []);
  if (!tip || typeof document === 'undefined') return null;
  return createPortal(<span id="apex-global-tooltip" role="tooltip" className={`term-tip-pop term-tip-pop-fixed apex-global-tooltip${tip.below ? ' is-below' : ''}`} style={{ left: tip.x, top: tip.y }}>{tip.text}</span>, document.body);
}
