# Copy conventions (enforced by review, checked by test)

These are product rules, not style preferences. The audit found each of these
drifting between pages; the fix is one rule applied everywhere.

1. **Ellipsis** — always the single character `…` (U+2026), never three dots.
   Applies to loading text, placeholders, truncation labels and buttons that
   open something. Never use `...` in a string a visitor can read.
2. **Buttons and menu items** — sentence case ("Open full calculator",
   "Reject optional statistics"). Never Title Case, never ALL CAPS.
3. **Kickers/eyebrows and section labels** — ALL CAPS via CSS
   `text-transform: uppercase`, entered in the source as sentence case, so
   screen readers hear words instead of spelled-out capitals.
4. **Headings (h1/h2)** — sentence case. A product name keeps its own casing
   ("Theme Studio", "Ball Knowledge").
5. **Arrows** — `→` only in prose or flow labels. Navigational affordances use
   the `CoolIcon` set (`arrow-right`, `arrow-up-right`, `chevron-down`), never
   an emoji arrow or a bare ASCII `->`.
6. **Iconography** — emoji are allowed only as *content* (unit rarity art,
   achievement badges, theme swatches). Every UI affordance uses `CoolIcon`.
7. **Numbers** — `formatSiteNumber` / `formatCompactNumber`; dates
   `formatSiteDate`. `toLocaleString()` with no locale is banned outside
   `utils/formatNumber.js`.
