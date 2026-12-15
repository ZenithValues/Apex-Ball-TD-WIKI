import { iconText as __iconText } from "./IconText";import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { dropdownPosition } from './dropdownPosition';
import CoolIcon from './CoolIcon';
import './Dropdown.css';

// Editable counterpart to Dropdown. Same portal/menu plumbing, but the menu now
// speaks the SAME visual language as the updated top-bar mega-menu
// (see Header.css .nav-dropdown-*): icon chip, bold title, muted description,
// two-column grid. The old menu was a plain list of bold labels, which is why
// the guess box looked like an older build than the rest of the site.
//
// Options may carry: { value, label, icon, meta, desc }
// Menu width: mega-menu feel on desktop, full-bleed-ish on phones.
const RICH_MIN_WIDTH = 560;
const RICH_MAX_WIDTH = 760;

export default function Autocomplete({
  id,
  ariaLabel,
  value,
  onChange,
  onSelect,
  options = [],
  groups,
  placeholder = 'Search…',
  renderOption,
  className = '',
  emptyText = 'No matches.',
  menuTitle = '',
  columns = 2
}) {
  const listId = useId().replaceAll(':', '');
  const inputRef = useRef(null);
  const rootRef = useRef(null);
  const menuRef = useRef(null);
  const [open, setOpen] = useState(false);
  const [highlight, setHighlight] = useState(-1);
  const [style, setStyle] = useState(null);
  const [menuWidth, setMenuWidth] = useState(null);
  const resolvedGroups = useMemo(() => groups || [{ label: null, options }], [groups, options]);
  const flat = useMemo(() => resolvedGroups.flatMap((group) => group.options || []), [resolvedGroups]);

  useEffect(() => {
    if (!open) return undefined;
    // Rich menus are mega-menu width, so they line up with the PLAY CARD, not
    // with the (narrow) input. Before, a 560px menu hung off a 340px trigger and
    // got clipped by the page gutter; the guess box looked misaligned next to
    // the sharpened artwork above it.
    const place = () => {
      const rect = inputRef.current?.getBoundingClientRect();
      if (!rect) return;
      // Widen around the trigger, centred on it, and never wider than the
      // viewport gutters: a menu as wide as the whole play card would have its
      // bottom clamped to a few pixels (the card is tall), which is how the
      // list once ended up rendered entirely below the fold.
      const gutter = 12;
      const width = Math.round(Math.min(
        Math.max(rect.width, RICH_MIN_WIDTH),
        window.innerWidth - gutter * 2,
        RICH_MAX_WIDTH
      ));
      // A DOMRect spreads to nothing (its props live on the prototype), so hand
      // dropdownPosition a plain box or the menu loses its top/left and paints
      // at the document origin, under the fold.
      const box = { top: rect.top, right: rect.right, bottom: rect.bottom, left: rect.left, width };
      setStyle(dropdownPosition(box, window.innerWidth, window.innerHeight, { minBelow: 360 }));
      setMenuWidth(width);
    };
    const onPointer = (e) => {if (!rootRef.current?.contains(e.target) && !menuRef.current?.contains(e.target)) setOpen(false);};
    // Follow the trigger as browsers scroll it into view on mobile keyboards.
    const onScroll = (e) => {if (!menuRef.current?.contains(e.target)) place();};
    place();
    window.addEventListener('resize', place);
    window.addEventListener('scroll', onScroll, true);
    document.addEventListener('pointerdown', onPointer);
    return () => {window.removeEventListener('resize', place);window.removeEventListener('scroll', onScroll, true);document.removeEventListener('pointerdown', onPointer);};
  }, [open]);
  useEffect(() => {if (open && highlight >= 0) menuRef.current?.querySelector('.dd-option.highlight')?.scrollIntoView({ block: 'nearest' });}, [highlight, open]);

  function choose(option) {
    onSelect?.(option);
    setOpen(false);
    setHighlight(-1);
    inputRef.current?.focus();
  }
  function onKeyDown(event) {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (!open) setOpen(true);
      if (!flat.length) return;
      setHighlight((prev) => prev < 0 ? event.key === 'ArrowDown' ? 0 : flat.length - 1 : (prev + (event.key === 'ArrowDown' ? 1 : -1) + flat.length) % flat.length);
    } else if (event.key === 'Escape' && open) {
      event.preventDefault();setOpen(false);setHighlight(-1);
    } else if (event.key === 'Enter' && open && highlight >= 0 && flat[highlight]) {
      event.preventDefault();choose(flat[highlight]);
    } else if (event.key === 'Enter' && open) {
      // No highlighted suggestion: let the parent form submit the typed value.
      setOpen(false);
    }
  }

  const renderItem = (option, index) => {
    if (renderOption) return renderOption(option, index);
    return (
      <>
        <span className={`dd-option-chip${option.icon ? ' dd-option-chip--art' : ''}`} aria-hidden="true">
          {option.icon ?
          <img src={option.icon} alt="" loading="lazy" onError={(e) => {e.currentTarget.style.display = 'none';}} /> :
          <CoolIcon name="diamond" size={16} />}
        </span>
        <span className="dd-option-copy">
          <span className="dd-option-label">{__iconText(option.label)}</span>
          {option.desc && <span className="dd-option-desc">{option.desc}</span>}
        </span>
        {option.meta && <small className="dd-option-meta">{option.meta}</small>}
      </>);

  };

  return (
    <div className={`dd-root dd-autocomplete${open ? ' open' : ''}${className ? ` ${className}` : ''}`} ref={rootRef}>
      <div className="dd-input-wrap">
        <CoolIcon name="search" size={18} className="dd-input-icon" />
        <input
          ref={inputRef}
          id={id}
          className="dd-input"
          role="combobox"
          aria-label={ariaLabel}
          aria-autocomplete="list"
          aria-expanded={open}
          aria-controls={open ? listId : undefined}
          aria-activedescendant={open && highlight >= 0 ? `${listId}-option-${highlight}` : undefined}
          value={value}
          onChange={(e) => {onChange(e.target.value);setHighlight(-1);setOpen(true);}}
          onFocus={() => setOpen(true)}
          onBlur={() => window.setTimeout(() => setOpen(false), 130)}
          onKeyDown={onKeyDown}
          placeholder={placeholder}
          autoComplete="off"
        />
      </div>
      {open && style && createPortal(
        <div
          className="dd-menu dd-menu-rich"
          style={menuWidth ? { ...style, width: `${Math.round(menuWidth)}px`, minWidth: `${Math.round(menuWidth)}px` } : style}
          ref={menuRef}
          data-lenis-prevent
        >
          {menuTitle && <div className="dd-menu-title">{menuTitle}</div>}
          <div className="dd-list" id={listId} role="listbox" aria-label={ariaLabel || placeholder}>
            {!flat.length ? <div className="dd-empty">{emptyText}</div> : resolvedGroups.map((group, groupIndex) =>
            <div className="dd-group" role="presentation" key={group.label || groupIndex}>
                {group.label && <div className="dd-group-label">{__iconText(group.label)}</div>}
                <div className="dd-grid" data-cols={columns > 1 ? columns : 1}>
                  {(group.options || []).map((option) => {
                  const index = flat.indexOf(option);
                  return (
                    <button
                      type="button"
                      role="option"
                      aria-selected={index === highlight}
                      id={`${listId}-option-${index}`}
                      key={String(option.value)}
                      className={`dd-option${index === highlight ? ' highlight' : ''}`}
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => choose(option)}
                      onMouseEnter={() => setHighlight(index)}
                    >
                        {renderItem(option, index)}
                      </button>);

                })}
                </div>
              </div>
            )}
          </div>
        </div>, document.body
      )}
    </div>);

}
