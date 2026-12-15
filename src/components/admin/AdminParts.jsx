import { iconText as __iconText } from "../IconText";import { useState, useMemo, useRef, useEffect } from 'react';

import RestorePublishButton from './RestorePublishButton';
import { compressImage } from '../../utils/adminSafety';
import UnitIcon from '../UnitIcon';
import ThemeCutout from '../ThemeCutout';
import KineticText from '../KineticText';
import Dropdown from '../Dropdown';
import ValueTrendGraph from '../ValueTrendGraph';
import { DEMAND_LABELS, SCARCITY_LABELS, DEMAND_COLORS, SCARCITY_COLORS, getRarityGlow, isShinyRarity, UNIT_RARITIES } from '../../data/taxonomy';
import { upgradeToForm, ensureArray, linesToObject, linesToAttacks } from '../../utils/adminForms';
import { computeUpgradeDps, formatAutoNumber } from '../../utils/unitStats';
import '../../styles/auto-dps.css';
import { computeTradeValue } from '../../utils/calculator';
import { parseCompactRange, formatRangeForInput, isSpecialBaseValue } from '../../utils/formatNumber';

import { OVERPAY_OPTIONS, UNDERPAY_OPTIONS, OVERPAY_COLORS, UNDERPAY_COLORS } from '../../utils/overpayOptions';

import { UNIT_TAGS, normalizeUnitTag } from '../../utils/originTag';
import { collectImageCandidates } from '../../utils/localAssets';
import { getPublicUnitIcon, getUnitIcon } from '../../data/unitIcons';

const TRENDS = [
{ value: 'stable', label: 'Stable' },
{ value: 'rising', label: 'Rising' },
{ value: 'slowly_rising', label: 'Slowly Rising' },
{ value: 'slowly_dropping', label: 'Slowly Dropping' },
{ value: 'falling', label: 'Dropping' },
{ value: 'fluctuating', label: 'Fluctuating' }];


const TREND_COLORS = {
  rising: '#34d399',
  slowly_rising: '#86efac',
  stable: '#e5e7eb',
  slowly_dropping: '#fca5a5',
  falling: '#f87171',
  fluctuating: '#fbbf24'
};

const RARITY_OPTIONS = [
{ value: 'all', label: 'All units' },
{ value: 'live', label: 'Live overrides' },
...UNIT_RARITIES.map((rarity) => ({ value: rarity, label: rarity }))];


// Persist admin logs to localStorage so they survive refreshes
const ADMIN_LOG_KEY = 'apex-admin-log-v1';
// Local, on-device log mirror. Was 200 (operator: "Logs display more than 200").
const MAX_LOG_ENTRIES = 1000;

export function loadPersistedLogs() {
  try {
    const raw = localStorage.getItem(ADMIN_LOG_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {return [];}
}

export function persistLog(entry) {
  try {
    const existing = loadPersistedLogs();
    existing.unshift(entry);
    if (existing.length > MAX_LOG_ENTRIES) existing.length = MAX_LOG_ENTRIES;
    localStorage.setItem(ADMIN_LOG_KEY, JSON.stringify(existing));
  } catch {/* ignore */}
}

export function clearPersistedLogs() {
  try {localStorage.removeItem(ADMIN_LOG_KEY);} catch {/* ignore */}
}

export function DeletedUnitsPanel({ units = [], onRestore, restoring }) {
  if (!units.length) return null;
  return (
    <section className="admin-editor card" style={{ marginTop: 14 }}>
      <p className="admin-kicker">Recycle bin</p>
      <h2>{__iconText("\uD83D\uDDD1\uFE0F")} Deleted Units</h2>
      <p className="admin-muted">These units are hidden from the entire site (Values, WIKI, search, counts). Restore brings them back everywhere.</p>
      <div className="admin-drafts-list">
        {__iconText(units.map((slug) =>
        <div key={slug} className="admin-drafts-row">
            <span>{__iconText("\uD83D\uDDFF")} {slug}</span>
            <span className="admin-drafts-row-actions">
              <button type="button" onClick={() => onRestore(slug)} disabled={restoring === slug} title="Bring this unit back to the site">
                {__iconText(restoring === slug ? 'Restoring…' : '↩️ Restore')}
              </button>
            </span>
          </div>
        ))}
      </div>
    </section>);

}

export function AdminMessage({ message, action }) {
  if (!message) return null;
  return (
    <div className="admin-message" role="status">
      <span>{__iconText(message)}</span>
      {action?.label && typeof action?.run === 'function' &&
      <button type="button" className="admin-message-action" onClick={action.run}>{__iconText(action.label)}</button>
      }
    </div>);

}

export function AuthPanel({ title, message, children }) {
  return (
    <section className="admin-auth card">
      <ThemeCutout
        variant="overlord"
        floating
        className="admin-auth-cutout"
      />
      <p className="admin-kicker">Testing Admin Portal · Command Access</p>
      <KineticText as="h1" text={title} />
      <AdminMessage message={message} />
      {children}
    </section>);

}

export function EditorTitle({ unit, label, live, dirty, wikiRows = [], imageMap = {}, meta = null, accent = null }) {
  const safeUnit = unit || { slug: 'ball', name: 'Ball', rarity: 'Normie', type: 'DPS' };
  const glow = accent || (safeUnit.rarity ? getRarityGlow(safeUnit.rarity) : 'var(--accent)');
  // `meta` overrides the "<rarity> · <type>" line. Crates, maps, materials and
  // skins are NOT units, so they must never claim to be a rarity + unit.
  const metaText = meta || `${safeUnit.rarity || 'Normie'} · ${safeUnit.type || 'Unit'}`;
  const dbUrl = (Array.isArray(wikiRows) ? wikiRows : []).find((r) => r?.slug === safeUnit.slug)?.image_url;
  const imageUrl = imageMap[safeUnit.slug] || safeUnit.imageUrl || safeUnit.image_url || dbUrl || null;

  return (
    <div className="admin-editor-head">
      <div className="admin-editor-title">
        <UnitIcon
          slug={safeUnit.slug}
          name={safeUnit.name}
          glowColor={glow}
          shiny={isShinyRarity(safeUnit.rarity)}
          size={52}
          imageUrl={imageUrl}
        />
        <div className="admin-editor-meta">
          <span className="admin-kicker">{__iconText(label)}</span>
          <h2>{safeUnit.name || 'Select Unit'}</h2>
          <span className="admin-sub-meta" style={{ color: glow }}>
            {metaText}
          </span>
        </div>
      </div>
      <div className="admin-title-pills">
        {dirty && <div className="admin-dirty-pill">● Unsaved Changes</div>}
        {live && <div className="admin-local-pill">✓ Live Override</div>}
      </div>
    </div>);

}

export function UnitPicker({ units = [], total = 0, query = '', setQuery, filter = 'all', setFilter, selectedUnit, selectUnit, wikiRows = [], imageMap = {}, recentEdits = [], onSelectRecent, categories = null, category = 'units', setCategory }) {
  const safeUnits = Array.isArray(units) ? units : [];
  const [activeIdx, setActiveIdx] = useState(-1);
  const listRef = useRef(null);

  // New search → reset the keyboard highlight.
  useEffect(() => {setActiveIdx(-1);}, [query, filter]);
  // Keep the highlighted row visible while arrowing through the list.
  useEffect(() => {
    if (activeIdx < 0 || !listRef.current) return;
    listRef.current.querySelector(`[data-idx="${activeIdx}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [activeIdx]);

  function onSearchKeyDown(event) {
    if (!safeUnits.length) return;
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setActiveIdx((i) => (i + 1) % safeUnits.length);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActiveIdx((i) => (i - 1 + safeUnits.length) % safeUnits.length);
    } else if (event.key === 'Enter') {
      const target = safeUnits[activeIdx] || safeUnits[0];
      if (target) {
        event.preventDefault();
        selectUnit(target.slug);
      }
    }
  }

  const wikiImageMap = useMemo(() => {
    const map = {};
    (Array.isArray(wikiRows) ? wikiRows : []).forEach((row) => {
      if (row?.slug && (row.image_url || row.imageUrl)) {
        map[row.slug] = row.image_url || row.imageUrl;
      }
    });
    return { ...map, ...imageMap };
  }, [wikiRows, imageMap]);

  return (
    <aside className="admin-unit-picker card">
      <div className="admin-section-head">
        <h2>{categories ? categories.find((entry) => entry.id === category)?.label || 'Units' : 'Units'}</h2>
        <span className="admin-count-badge">{total}</span>
      </div>

      {/* Category tabs: Artifacts / Gamepasses / Crates / Currencies are NOT
             units and each gets its own tab (operator rev 7). */}
      {categories &&
      <div className="admin-cat-tabs" role="tablist" aria-label="Value editor category">
          {categories.map((entry) =>
        <button
          type="button"
          key={entry.id}
          role="tab"
          aria-selected={category === entry.id}
          className={category === entry.id ? 'admin-cat-tab active' : 'admin-cat-tab'}
          onClick={() => setCategory?.(entry.id)}
        >
              <span aria-hidden="true">{__iconText(entry.icon)}</span> {__iconText(entry.label)}
            </button>
        )}
        </div>
      }

      <div className="admin-search-wrap">
        <span className="admin-search-icon" aria-hidden="true">⌕</span>
        <input
          className="admin-search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={onSearchKeyDown}
          placeholder={category === 'units' ? 'Search name, rarity or type…' : 'Search name or slug…'}
          aria-label="Search the editor list"
        />
        {query &&
        <button type="button" className="admin-search-clear" onClick={() => setQuery('')} aria-label="Clear search">✕</button>
        }
        <kbd className="admin-search-kbd">↑↓</kbd>
      </div>
      {__iconText(recentEdits.length > 0 && !query &&
      <div className="admin-recent-row">
          <small className="admin-recent-label">Recently edited</small>
          <div className="admin-recent-pills">
            {recentEdits.map((entry) =>
          <button
            type="button"
            key={`${entry.kind}:${entry.slug}`}
            className="admin-recent-pill"
            onClick={() => onSelectRecent?.(entry)}
            title={`${entry.kind === 'values' ? 'Value' : 'WIKI'} edit, ${entry.name}`}
          >
                {__iconText(entry.kind === 'values' ? '💰' : '📖')} {__iconText(entry.name)}
              </button>
          )}
          </div>
        </div>)
      }
      {category === 'units' &&
      <div className="admin-filter-wrap">
          <Dropdown
          value={filter}
          onChange={setFilter}
          options={RARITY_OPTIONS}
          ariaLabel="Filter units by rarity or status"
        />
        </div>
      }
      <div className="admin-unit-list" ref={listRef} data-lenis-prevent>
        {safeUnits.map((unit, idx) => {
          if (!unit || !unit.slug) return null;
          const isSelected = unit.slug === selectedUnit?.slug;
          const isKbdActive = idx === activeIdx && !isSelected;
          const glow = unit.isItem ? 'var(--accent)' : getRarityGlow(unit.rarity);
          const imageUrl = unit.imageUrl || unit.image_url || wikiImageMap[unit.slug] || null;
          const subLabel = unit.isItem ? unit.group || 'Item' : unit.rarity || 'Normie';

          return (
            <button
              key={unit.slug}
              type="button"
              data-idx={idx}
              className={isSelected ? 'admin-unit active' : `admin-unit${isKbdActive ? ' kbd-active' : ''}`}
              onClick={() => selectUnit(unit.slug)}
            >
              <UnitIcon
                slug={unit.slug}
                name={unit.name}
                glowColor={glow}
                shiny={!unit.isItem && isShinyRarity(unit.rarity)}
                size={34}
                imageUrl={imageUrl}
              />
              <span className="admin-unit-text">
                <strong className="unit-name-title">{unit.name || unit.slug}</strong>
                <small className="unit-rarity-sub" style={{ color: glow }}>{subLabel}</small>
              </span>
            </button>);

        })}
      </div>
    </aside>);

}

// Text input for min-max ranges that keeps a LOCAL raw string while typing,
// so '-' can be typed freely (the old controlled rebuild ate trailing
// dashes: '5-' instantly snapped back to '5').
export function RangeTextInput({ label, min, max, onCommit, placeholder, allowSpecial = false }) {
  const external = formatRangeForInput(min, max);
  const [raw, setRaw] = useState(external);
  const [invalid, setInvalid] = useState(false);
  const [focused, setFocused] = useState(false);
  const lastExternal = useRef(external);
  // Keep the editor's EXACT keystrokes while the field is focused. Rebuilding
  // the text on every commit made "1300000" snap to "1.3K" on the 4th digit,
  // so the remaining digits appended to the suffix instead of the number.
  if (!focused && external !== lastExternal.current) {
    lastExternal.current = external;
    if (raw !== external) setRaw(external);
  }

  function handleChange(event) {
    const val = event.target.value;
    setRaw(val);
    const parsed = parseCompactRange(val, { allowSpecial });
    setInvalid(!parsed.valid && val.trim() !== '');
    if (parsed.valid) onCommit(parsed.min, parsed.max);
  }

  return (
    <label className="admin-field">
      <span>{__iconText(label)}</span>
      <input
        className="admin-text-input"
        type="text"
        value={raw}
        onChange={handleChange}
        onFocus={() => setFocused(true)}
        onBlur={() => {
          setFocused(false);
          // Normalize from the LOCAL text, so a just-typed O/C / N/A is never
          // replaced by the previous numeric value before state propagates.
          const parsed = parseCompactRange(raw, { allowSpecial });
          setRaw(parsed.valid ? formatRangeForInput(parsed.min, parsed.max) : formatRangeForInput(min, max));
        }}
        placeholder={placeholder || 'e.g. 5 or 1M-2M'}
        aria-invalid={invalid || undefined}
      />
    </label>);

}

export function ValueEditor({ unit, meta = null, form = {}, tradeValue = 0, selectedRow, updateField, saveValue, resetValue, refresh, saving, message, messageAction, dirty, imageMap = {}, wikiRows = [], commitRangeRef }) {
  const safeUnit = unit || { slug: 'ball', name: 'Ball', rarity: 'Normie', type: 'DPS' };
  const valueSpecial = isSpecialBaseValue(form.baseValue);
  const gemsSpecial = isSpecialBaseValue(form.gems);
  const coinsSpecial = isSpecialBaseValue(form.coins);
  const compGems = computeTradeValue(form.gems, form.demand, form.scarcity);
  const compCoins = computeTradeValue(form.coins, form.demand, form.scarcity);

  // Compute scaled max values when range exists. Markers have no range.
  const hasRange = !valueSpecial && form.baseValueMax && Number(form.baseValueMax) > Number(form.baseValue || 0);
  const tradeValueMax = hasRange ? computeTradeValue(form.baseValueMax, form.demand, form.scarcity) : null;
  const gemsMax = !gemsSpecial && form.gemsMax ? computeTradeValue(form.gemsMax, form.demand, form.scarcity) : null;
  const coinsMax = !coinsSpecial && form.coinsMax ? computeTradeValue(form.coinsMax, form.demand, form.scarcity) : null;

  // Local input state so typing feels natural
  const [rangeInput, setRangeInput] = useState(() => formatRangeForInput(form.baseValue, form.baseValueMax));
  const [rangeInvalid, setRangeInvalid] = useState(false);
  const [rangeFocused, setRangeFocused] = useState(false);

  // Sync local input when form changes externally (unit switch, load, etc.)
  const prevSlug = useMemo(() => String(form.baseValue) + '|' + String(form.baseValueMax), [form.baseValue, form.baseValueMax]);
  const lastSynced = useRef(prevSlug);
  if (prevSlug !== lastSynced.current) {
    lastSynced.current = prevSlug;
    // Never reformat the text mid-typing; normalize only when idle / on blur.
    if (!rangeFocused) {
      const next = formatRangeForInput(form.baseValue, form.baseValueMax);
      if (rangeInput !== next) setRangeInput(next);
    }
  }

  function commitRange() {
    const parsed = parseCompactRange(rangeInput, { allowSpecial: true });
    setRangeInvalid(!parsed.valid && rangeInput.trim() !== '');
    updateField('baseValue', parsed.min);
    updateField('baseValueMax', parsed.max);
    return { baseValue: parsed.min, baseValueMax: parsed.max };
  }

  // Live-parse so K/M/B/T works while typing, not only on blur/save.
  function onRangeInput(value) {
    setRangeInput(value);
    const parsed = parseCompactRange(value, { allowSpecial: true });
    setRangeInvalid(!parsed.valid && value.trim() !== '');
    if (parsed.valid) {
      updateField('baseValue', parsed.min);
      updateField('baseValueMax', parsed.max);
    }
  }

  // Expose commitRange to parent so saveValue can call it first and get values directly
  useEffect(() => {
    if (commitRangeRef) commitRangeRef.current = commitRange;
  });

  return (
    <section className="admin-editor card">
      <EditorTitle unit={safeUnit} label="Editing Values" live={!!selectedRow} dirty={dirty} imageMap={imageMap} wikiRows={wikiRows} meta={meta} />

      <div className="admin-preview-value">
        <span>Exact Live Outputs, numbers publish exactly as typed</span>
        <div style={{ display: 'flex', gap: 18, flexWrap: 'wrap', marginTop: 4 }}>
          <strong style={{ color: 'var(--c-info)' }} title={valueSpecial ? `${valueSpecial}, no numeric value applies` : tradeValueMax ? `${formatCompactNumber(tradeValue)} - ${formatCompactNumber(tradeValueMax)}` : `${formatCompactNumber(tradeValue)}`}>
            Value: {valueSpecial || (tradeValueMax ? `${formatCompactNumber(tradeValue)}-${formatCompactNumber(tradeValueMax)}` : formatCompactNumber(tradeValue))}
          </strong>
          <strong style={{ color: 'var(--c-purple)' }} title={gemsSpecial ? `${gemsSpecial}, no numeric value applies` : gemsMax ? `${formatCompactNumber(compGems)} - ${formatCompactNumber(gemsMax)}` : `${formatCompactNumber(compGems)}`}>
            Gems: {gemsSpecial || (gemsMax ? `${formatCompactNumber(compGems)}-${formatCompactNumber(gemsMax)}` : formatCompactNumber(compGems))}
          </strong>
          <strong style={{ color: 'var(--c-warning)' }} title={coinsSpecial ? `${coinsSpecial}, no numeric value applies` : coinsMax ? `${formatCompactNumber(compCoins)} - ${formatCompactNumber(coinsMax)}` : `${formatCompactNumber(compCoins)}`}>
            Coins: {coinsSpecial || (coinsMax ? `${formatCompactNumber(compCoins)}-${formatCompactNumber(coinsMax)}` : formatCompactNumber(compCoins))}
          </strong>
        </div>
      </div>

      <ValueTrendGraph slug={safeUnit.slug} currentValue={form.baseValue} currentGems={form.gems} currentCoins={form.coins} />

      <div className="admin-form-grid">
        <label className="admin-field">
          <span>Value</span>
          <input
            className="admin-text-input"
            type="text"
            value={rangeInput}
            onChange={(e) => onRangeInput(e.target.value)}
            onFocus={() => setRangeFocused(true)}
            onBlur={() => {
              setRangeFocused(false);
              const parsed = parseCompactRange(rangeInput, { allowSpecial: true });
              setRangeInput(parsed.valid ? formatRangeForInput(parsed.min, parsed.max) : formatRangeForInput(form.baseValue, form.baseValueMax));
            }}
            onKeyDown={(e) => {if (e.key === 'Enter') {commitRange();e.target.blur();}}}
            placeholder="e.g. 20M or 1M-2M"
            aria-invalid={rangeInvalid || undefined}
          />
        </label>
        <RangeTextInput
          label="Gems"
          min={form.gems}
          max={form.gemsMax}
          onCommit={(nextMin, nextMax) => {updateField('gems', nextMin);updateField('gemsMax', nextMax);}}
          placeholder="e.g. 1K-2K or 5"
          allowSpecial
        />
        <RangeTextInput
          label="Coins"
          min={form.coins}
          max={form.coinsMax}
          onCommit={(nextMin, nextMax) => {updateField('coins', nextMin);updateField('coinsMax', nextMax);}}
          placeholder="e.g. 5-10 or 3"
          allowSpecial
        />
        <AdminSelect label="Demand" value={form.demand} onChange={(value) => updateField('demand', value)} options={DEMAND_LABELS} accent={DEMAND_COLORS[form.demand]} />
        <AdminSelect label="Scarcity" value={form.scarcity} onChange={(value) => updateField('scarcity', value)} options={SCARCITY_LABELS} accent={SCARCITY_COLORS[form.scarcity]} />
        <AdminSelect label="Trend" value={form.trend} onChange={(value) => updateField('trend', value)} options={TRENDS} accent={TREND_COLORS[form.trend]} />
        <AdminSelect label="Gets Overpays" value={form.getsOverpays} onChange={(value) => updateField('getsOverpays', value)} options={OVERPAY_OPTIONS} accent={OVERPAY_COLORS[form.getsOverpays]} />
        <AdminSelect label="Gets Underpays" value={form.getsUnderpays} onChange={(value) => updateField('getsUnderpays', value)} options={UNDERPAY_OPTIONS} accent={UNDERPAY_COLORS[form.getsUnderpays]} />
      </div>

      <div className="admin-actions">
        {/* The save button's border follows the five live selections, so the
               button itself shows what kind of unit you are publishing. */}
        <button
          type="button"
          className="filled admin-save-live"
          onClick={saveValue}
          disabled={saving}
          title="Ctrl+S"
          style={{
            '--live-border': `linear-gradient(90deg, ${DEMAND_COLORS[form.demand] || '#3b82f6'}, ${SCARCITY_COLORS[form.scarcity] || '#a855f7'}, ${TREND_COLORS[form.trend] || '#e5e7eb'}, ${OVERPAY_COLORS[form.getsOverpays] || '#34d399'}, ${UNDERPAY_COLORS[form.getsUnderpays] || '#f87171'})`
          }}
        >
          {__iconText(saving ? 'Saving…' : '💾 Save Global Value')}
        </button>
        <button type="button" onClick={resetValue}>{__iconText("\uD83D\uDD04")} Reset Value</button>
        <button type="button" onClick={refresh}>{__iconText("\u26A1")} Refresh</button>
        <RestorePublishButton onDone={refresh} />
      </div>
      <AdminMessage message={message} action={messageAction} />
    </section>);

}

export function WikiEditor({ unit, form = {}, selectedRow, updateField, imageFile, setImageFile, saveWiki, resetWiki, refresh, saving, message, messageAction, dirty, imageMap = {}, wikiRows = [], canDeleteUnit, onDeleteUnit }) {
  const [dragging, setDragging] = useState(false);
  const [objectUrl, setObjectUrl] = useState(null);
  const [previewIdx, setPreviewIdx] = useState(0);
  const safeUnit = unit || { slug: 'ball', name: 'Ball', rarity: 'Normie', type: 'DPS' };
  const isShiny = isShinyRarity(safeUnit.rarity) || String(safeUnit.slug || '').startsWith('shiny-');
  useEffect(() => {
    if (!imageFile) {
      setObjectUrl(null);
      return undefined;
    }
    const nextUrl = URL.createObjectURL(imageFile);
    setObjectUrl(nextUrl);
    return () => URL.revokeObjectURL(nextUrl);
  }, [imageFile]);
  const previewCandidates = collectImageCandidates(
    objectUrl,
    form.imageUrl,
    safeUnit.fallbackImageUrl,
    safeUnit.imageUrl,
    getUnitIcon(safeUnit.slug, isShiny),
    getPublicUnitIcon(safeUnit.slug, isShiny)
  );
  const candidatesKey = previewCandidates.join('|');
  useEffect(() => {
    setPreviewIdx(0);
  }, [candidatesKey]);
  const previewSrc = previewCandidates[previewIdx] || null;
  const safeUpgrades = ensureArray(form.upgradeForms);

  async function acceptImage(file) {
    if (!file?.type?.startsWith('image/')) return;
    setImageFile(await compressImage(file)); // in-browser downscale before it ever hits the DB
  }
  function onDrop(event) {event.preventDefault();setDragging(false);acceptImage(event.dataTransfer.files?.[0]);}
  function onPaste(event) {
    const file = event.clipboardData?.files?.[0];
    if (file?.type?.startsWith('image/')) {
      event.preventDefault();
      acceptImage(file);
    }
  }

  function updateUpgrade(index, key, value) {
    const next = [...safeUpgrades];
    next[index] = { ...next[index], [key]: value };
    updateField('upgradeForms', next);
  }

  function addUpgrade() {
    updateField('upgradeForms', [...safeUpgrades, upgradeToForm({}, safeUpgrades.length)]);
  }

  function removeUpgrade(index) {
    updateField('upgradeForms', safeUpgrades.filter((_, i) => i !== index));
  }

  return (
    <section className="admin-editor card">
      <EditorTitle unit={safeUnit} label="Editing WIKI" live={!!selectedRow} dirty={dirty} imageMap={imageMap} wikiRows={wikiRows} />

      <div className="admin-section-block">
        <h3 className="admin-block-title">Basic Unit Information</h3>
        <div style={{ marginBottom: 12, padding: '10px 14px', background: 'rgba(0, 255, 145, 0.06)', border: '1px dashed rgba(0, 255, 145, 0.25)', borderRadius: 12, fontSize: '0.82rem', color: 'var(--c-success)', fontWeight: 600 }}>
          {__iconText("\u26A1")} <strong>Shiny Autosync Active:</strong> When you save a Normal unit, its Shiny variant is automatically generated with 1.5× damage stats. Same description, type, category, costs, crate obtainments, and placement limit.
        </div>
        <div className="admin-form-grid">
          <div
            className={`admin-upload-zone ${dragging ? 'dragging' : ''}`}
            onDragOver={(event) => {event.preventDefault();setDragging(true);}}
            onDragLeave={() => setDragging(false)}
            onDrop={onDrop}
            onPaste={onPaste}
          >
            {previewSrc ?
            <img key={previewSrc} src={previewSrc} alt="Selected unit preview" className="admin-image-preview" onError={() => setPreviewIdx((i) => i + 1)} /> :

            <strong>Drop unit artwork image here</strong>
            }
            <label className="admin-upload-button">
              {__iconText("\uD83D\uDCF8")} Upload Render / Image
              <input type="file" accept="image/*" onChange={(event) => acceptImage(event.target.files?.[0])} />
            </label>
            <span className="admin-upload-meta">Auto-compressed in your browser · drag, browse or paste (Ctrl+V)</span>
          </div>

          <AdminInput label="Type" value={form.type} onChange={(value) => updateField('type', value)} />
          <AdminInput label="Raw Type" value={form.rawType} onChange={(value) => updateField('rawType', value)} />
          <AdminSelect label="Tag" value={normalizeUnitTag(form.category)} onChange={(value) => updateField('category', value)} options={UNIT_TAGS} />
          <AdminInput label="Placement Limit" value={form.placementLimit} onChange={(value) => updateField('placementLimit', value)} />
          <AdminInput label="Total Cost" value={form.totalCost} onChange={(value) => updateField('totalCost', value)} />

          <label className="admin-field full">
            <span>Unit Description</span>
            <textarea className="admin-textarea" value={form.description || ''} onChange={(event) => updateField('description', event.target.value)} />
          </label>

          <label className="admin-field">
            <span>Passive Ability</span>
            <textarea className="admin-textarea" value={form.passive || ''} onChange={(event) => updateField('passive', event.target.value)} />
          </label>

          <label className="admin-field"><span>Active Ability</span><textarea className="admin-textarea" value={form.ability || ''} onChange={(event) => updateField('ability', event.target.value)} /></label>

          <label className="admin-field full">
            <span>Obtain Methods (one per line)</span>
            <textarea className="admin-textarea" value={form.obtainText || ''} onChange={(event) => updateField('obtainText', event.target.value)} />
          </label>

          <label className="admin-field full">
            <span>Min / Max Stats (one per line, e.g. Damage: 10 → 50)</span>
            <textarea className="admin-textarea admin-code-box" value={form.minMaxStatsText || ''} onChange={(event) => updateField('minMaxStatsText', event.target.value)} />
          </label>
        </div>
      </div>

      <div className="admin-level-editor">
        <div className="admin-section-head">
          <h3>Per-Level Upgrade Progression</h3>
          <button type="button" className="admin-btn-subtle" onClick={addUpgrade}>+ Add Level</button>
        </div>

        {safeUpgrades.map((upgrade, index) =>
        <div key={index} className="admin-level-card card">
            <div className="admin-level-head">
              <strong>Level {index}: {upgrade?.label || `Upgrade ${index}`}</strong>
              <button type="button" className="admin-btn-danger" onClick={() => removeUpgrade(index)}>Remove Level</button>
            </div>
            <div className="admin-form-grid compact" style={{ marginTop: 12 }}>
              <AdminInput label="Level Name" value={upgrade?.label} onChange={(value) => updateUpgrade(index, 'label', value)} />
              <AdminInput label="Upgrade Cost" value={upgrade?.costRaw} onChange={(value) => updateUpgrade(index, 'costRaw', value)} />
              <AdminInput label="Attack Cooldown (s)" value={upgrade?.cooldown} onChange={(value) => updateUpgrade(index, 'cooldown', value)} />
              <AdminInput label="Attack Range" value={upgrade?.range} onChange={(value) => updateUpgrade(index, 'range', value)} />

              <label className="admin-field full">
                <span>Level Notes &amp; Description</span>
                <textarea className="admin-textarea" value={upgrade?.description || ''} onChange={(event) => updateUpgrade(index, 'description', event.target.value)} />
              </label>

              {/* AUTO DPS (v2): DPS and Cost/DPS are calculated automatically from
               damage stats / cooldown / cost on save. The manual input boxes are
               hidden per operator spec, readout only. */}
              <div className="admin-field full auto-dps-readout" data-testid={`auto-dps-${index}`}>
                <span>Auto DPS</span>
                <div className="auto-dps-chips">
                  {(() => {
                  const computed = computeUpgradeDps({ ...upgrade, stats: linesToObject(upgrade?.statsText), attacks: linesToAttacks(upgrade?.attacksText) });
                  return computed.dps !== null ?
                  <>
                        <span className="auto-chip">DPS: {formatAutoNumber(computed.dps)}</span>
                        <span className="auto-chip">Cost/DPS: {formatAutoNumber(computed.costPerDps) ?? '·'}</span>
                        <span className="auto-chip subtle">damage {formatAutoNumber(computed.damage)} ÷ {formatAutoNumber(computed.cooldown)}s · AUTO</span>
                      </> :

                  <span className="auto-chip subtle">Add damage stats + cooldown to calculate, AUTO</span>;

                })()}
                </div>
              </div>
              <label className="admin-field"><span>Extra Stat Lines</span><textarea className="admin-textarea" value={upgrade?.statsText || ''} onChange={(event) => updateUpgrade(index, 'statsText', event.target.value)} placeholder="Health: 500" /></label>
              <label className="admin-field"><span>Attack Stat Lines</span><textarea className="admin-textarea" value={upgrade?.attacksText || ''} onChange={(event) => updateUpgrade(index, 'attacksText', event.target.value)} placeholder="Melee / Damage: 25" /></label>
            </div>
          </div>
        )}
      </div>

      <div className="admin-actions">
        <button type="button" className="filled" onClick={saveWiki} disabled={saving} title="Ctrl+S">
          {__iconText(saving ? 'Saving…' : '💾 Save WIKI Override')}
        </button>
        <button type="button" onClick={resetWiki}>{__iconText("\uD83D\uDD04")} Reset WIKI</button>
        <button type="button" onClick={refresh}>{__iconText("\u26A1")} Refresh</button>
        {canDeleteUnit &&
        <button type="button" className="admin-btn-danger" onClick={onDeleteUnit} disabled={saving} title="Permanently remove this created unit from the site">
            {__iconText("\uD83D\uDDD1\uFE0F")} Delete Unit
          </button>
        }
      </div>
      <AdminMessage message={message} action={messageAction} />
    </section>);

}



import { formatCompactNumber as formatCompactBase, formatFullNumber } from '../../utils/formatNumber';
export { formatFullNumber };

export function formatCompactNumber(value) {
  return formatCompactBase(value);
}

export function AdminInput({ label, value, onChange, type = 'text' }) {
  return (
    <label className="admin-field">
      <span>{__iconText(label)}</span>
      <input className="admin-text-input" type={type} value={value ?? ''} onChange={(event) => onChange(event.target.value)} />
    </label>);

}

export function AdminSelect({ label, value, onChange, options = [], accent = null }) {
  // `accent` tints the field with the colour of the CURRENT selection, so the
  // demand / scarcity / trend / overpay / underpay selects read as live
  // controls instead of five identical grey boxes.
  return (
    <label className="admin-field admin-field-accented" style={accent ? { '--field-accent': accent } : undefined}>
      <span>{__iconText(label)}</span>
      <Dropdown
        value={value}
        onChange={onChange}
        options={(options || []).map((option) => option && typeof option === 'object' ? option : { value: option, label: option })}
        placeholder="Select…"
        ariaLabel={label}
        accent={accent || undefined}
      />
    </label>);

}

const CONTENT_META = {
  crates: { label: 'Editing Crate', meta: 'Crate · in-game loot box', accent: '#59d1ff' },
  maps: { label: 'Editing Map', meta: 'Map · playable stage', accent: '#4ade80' }
};

export function AdminImageDrop({
  file = null,
  imageUrl = '',
  onChange,
  onClear = null,
  label = 'Drop artwork image here',
  buttonLabel = '📸 Upload Image',
  hint = 'Automatic cloud compression & optimization',
  alt = 'Preview'
}) {
  const [dragging, setDragging] = useState(false);
  const [objectUrl, setObjectUrl] = useState('');

  useEffect(() => {
    if (!file) {
      setObjectUrl('');
      return undefined;
    }
    const url = URL.createObjectURL(file);
    setObjectUrl(url);
    return () => {
      try {URL.revokeObjectURL(url);} catch {/* ignore */}
    };
  }, [file]);

  const previewSrc = objectUrl || imageUrl || '';

  const accept = async (nextFile) => {
    if (!nextFile?.type?.startsWith('image/')) return;
    const compressed = await compressImage(nextFile);
    onChange?.(compressed);
  };

  return (
    <div
      className={`admin-upload-zone ${dragging ? 'dragging' : ''}`}
      onDragOver={(event) => {event.preventDefault();setDragging(true);}}
      onDragLeave={() => setDragging(false)}
      onDrop={(event) => {
        event.preventDefault();
        setDragging(false);
        accept(event.dataTransfer.files?.[0]);
      }}
    >
      {previewSrc ?
      <img src={previewSrc} alt={alt} className="admin-image-preview" /> :

      <strong>{__iconText(label)}</strong>
      }
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'center', alignItems: 'center' }}>
        <label className="admin-upload-button">
          {buttonLabel}
          <input type="file" accept="image/*" onChange={(event) => accept(event.target.files?.[0])} />
        </label>
        {(file || imageUrl) && onClear &&
        <button type="button" className="ghost" onClick={onClear}>Clear image</button>
        }
      </div>
      {hint && <span className="admin-upload-meta">{__iconText(hint)}</span>}
    </div>);

}

export function ContentEditor({ kind, item, form = {}, setForm, imageFile, setImageFile, onSave, onReset, saving, dirty }) {
  const mapMode = kind === 'maps';
  const meta = CONTENT_META[kind] || { label: 'Editing Content', meta: 'Content', accent: 'var(--accent)' };
  const chances = form.chancesText !== undefined ? form.chancesText : Object.entries(form.chances || {}).map(([key, value]) => `${key}: ${value}`).join('\n');

  return (
    <section className="admin-editor card">
      <EditorTitle unit={item} label={meta.label} meta={meta.meta} accent={meta.accent} dirty={dirty} />
      <AdminImageDrop
        file={imageFile}
        imageUrl={form.imageUrl || ''}
        onChange={setImageFile}
        onClear={() => {
          setImageFile(null);
          setForm((p) => ({ ...p, imageUrl: '' }));
        }}
        label="Drop artwork image here"
        buttonLabel="📸 UPLOAD IMAGE"
        alt="Content preview"
      />
      <div className="admin-form-grid">
        <AdminInput label="Display Name" value={form.name || ''} onChange={(value) => setForm((p) => ({ ...p, name: value }))} />
        {mapMode ?
        <>
            <AdminInput label="Difficulty Tier" value={form.difficulty || ''} onChange={(value) => setForm((p) => ({ ...p, difficulty: value }))} />
            <label className="admin-field full">
              <span>Description</span>
              <textarea
              className="admin-textarea"
              value={form.description || ''}
              onChange={(event) => setForm((p) => ({ ...p, description: event.target.value }))}
              placeholder="What the stage looks like / what it drops…"
            />
            </label>
          </> :

        <>
            <AdminInput label="Where it comes from" value={form.obtain || ''} onChange={(value) => setForm((p) => ({ ...p, obtain: value }))} />
            <label className="admin-field full">
              <span>Contents / drop chances (one per line, e.g. Ball: 25%)</span>
              <textarea className="admin-textarea" value={chances} onChange={(event) => setForm((p) => ({ ...p, chancesText: event.target.value, chances: linesToObject(event.target.value) }))} placeholder={'Frost Golem: 25%\nIce Ball: 75%'} />
            </label>
            <label className="admin-field full">
              <span>Pity (one per line, e.g. Mythical: 250)</span>
              <textarea
              className="admin-textarea"
              rows={2}
              value={form.pity || ''}
              onChange={(event) => setForm((p) => ({ ...p, pity: event.target.value }))}
              placeholder={'Mythical: 250\nTranscendent: 500'}
            />
            </label>
          </>
        }
      </div>
      <div className="admin-actions">
        <button type="button" className="filled" onClick={onSave} disabled={saving} title="Ctrl+S">{__iconText(saving ? 'Saving…' : `💾 Save ${mapMode ? 'Map' : 'Crate'}`)}</button>
        <button type="button" onClick={onReset}>{__iconText("\uD83D\uDD04")} Reset Override</button>
      </div>
    </section>);

}
