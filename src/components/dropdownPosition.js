// Fixed, viewport-clamped placement shared by every select and autocomplete.
export function dropdownPosition(rect, viewportWidth, viewportHeight, { minBelow = 160 } = {}) {
  const margin = 8;
  const gap = 6;
  const width = Math.max(0, Math.min(viewportWidth - margin * 2, Math.max(rect.width, 180)));
  const left = Math.max(margin, Math.min(rect.left, viewportWidth - margin - width));
  const below = Math.max(0, viewportHeight - rect.bottom - margin - gap);
  const above = Math.max(0, rect.top - margin - gap);
  // `minBelow` is how much room a menu needs before it settles for opening
  // downwards. Tall rich menus raise it so they flip up over the artwork
  // instead of being squeezed into a three-row sliver at the page bottom.
  const openUp = below < minBelow && above > below;
  return {
    position: 'fixed',
    left: `${Math.round(left)}px`,
    width: `${Math.round(width)}px`,
    maxHeight: `${Math.round(Math.min(380, openUp ? above : below))}px`,
    ...(openUp ? { bottom: `${Math.round(viewportHeight - rect.top + gap)}px` } : { top: `${Math.round(rect.bottom + gap)}px` }),
  };
}
