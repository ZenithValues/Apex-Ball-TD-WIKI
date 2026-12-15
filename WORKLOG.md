# WORKLOG — Apex Values & WIKI

Running record of decisions, measurements and rejected approaches.
Rule: every claim below is backed by a command that was actually run in this
session. Anything not verified is marked **UNVERIFIED**.

---

## 2026-12-10 — Task 3: "Fetch both repositories, analyze the full file tree, and inspect both sites"

### 0. What was done
1. Cloned both repos (depth 50) and read the real file trees.
2. Inventoried architecture, routing, data layer, build pipeline.
3. Read the handoff docs (README, LAUNCH-STATUS, RELEASE_HANDOFF, MESSAGE-TO-DEVS).
4. Installed, linted, tested and fully built **both** repos.
5. Inspected both live sites with headless Chromium (1440/390/320 px),
   plus the Test Realm's own build served locally (its live host is gated).
6. Measured payload, contrast/a11y proxies, tap targets, overflow, overlaps.

Nothing was pushed, deployed or written to either remote. No credentials used.

---

### 1. Environment reality check (decides what is even possible)

| | Test Realm | Main |
|---|---|---|
| URL | zenithvalues.github.io/Apex-Ball-TD-WIKI | apexballvalueswiki.github.io |
| HTTP | 200 | 200 |
| Cloned HEAD | `d27a043` 2026-12-08 | `e5d4dc1` 2026-12-08 |
| **Live build stamp** | **`2026-12-09-ed6d5487`** | **`2026-12-07-f0e414e7`** |
| Build in this sandbox | `2026-12-10-d447f2a8` | (built, 1011 routes) |
| Publicly viewable | **No — sign-in gate** | Yes |
| Worker version expected | `2026-11-16.8` | `2026-11-16.8` |

**Finding 1.1 — the live Test Realm is NOT the repo HEAD.**
`main` HEAD is 2026-12-08, but the deployed stamp is 2026-12-09. Something was
deployed that is not on `main`. The only other branch is
`arena/019f8f1b-apex-ball-td-wiki`.
→ Consequence: "clone the repo" ≠ "inspect the deployed code". Any future
release must first answer *which commit is live*.

**Finding 1.2 — the Test Realm is team-only by design.**
`src/App.jsx` declares `TEST_REALM_HOSTS = ['zenithvalues.github.io']` and wraps
the app in `AccessGate`. All 4 live pages returned the sign-in screen.
→ Mitigation used: served `repos/test-realm/dist` over local HTTP and audited
that instead. This is the real Test Realm UI, unauthenticated.

**Finding 1.3 — there is NO `.env` in this sandbox.**
`APEX_ADMIN_EMAIL` / `APEX_ADMIN_PASSCODE` are not available (correctly: they
must never be committed). Therefore the authenticated admin panel, KV writes,
and any real deployment are **out of reach from here**. Anything needing them
is blocked, not "assumed working".

---

### 2. Build / test / lint baseline (measured, not quoted)

| | Test Realm | Main |
|---|---|---|
| `npm ci` | ok | ok |
| `vitest run` | **70 files / 546 tests pass** | **60 files / 322 tests pass** |
| `oxlint` | **0 errors, 132 warnings** | **0 errors, 110 warnings** |
| `npm run build` | **818 prerendered pages**, all social cards present | **1011 prerendered pages**, all social cards present |
| Build wall time | ~3m25s | ~3m53s |
| `dist/` size | 125 MB | 144 MB |
| Browser console errors (5 pages) | **0** | **0** |

Both codebases are **green**. There is no build emergency. The work ahead is
quality, correctness and parity — not repair.

---

### 3. Real divergence between the realms

`diff -rq` = **326 differing entries**. Test Realm is 343 src files vs Main 315.
Test Realm has **43 src files Main lacks** (newer); Main has **4 Test Realm
lacks** (`ReforgeEditor.jsx`, `CratesList.jsx`, `ReforgesList.jsx`,
`adsAutoGate.test.js`).

Newer only in Test Realm: `BrainBallAssistant`, `PageLessons`, `SearchMenuV2`,
`ShopPanel`, `LogsV2Panel`, `SearchPage`, `Ballinionaire`, `MemoryMatch`,
`InventoryManager`, `TradeCardGenerator`, `editOptimizer`, `inventory`,
`logsV2`, `minigameAntiCheat`, plus a **whole D1 migration kit**
(`D1-SETUP.md`, `scripts/kv-to-d1.mjs`, `scripts/d1-schema.sql`)
and a new **`wiki-api-dataset.json`** build artifact.

**Finding 3.1 — Main hosts exactly 193 pages the Test Realm no longer has.**
Computed as a set difference over both `dist/` trees (not inferred):

```
main = 1011 routes   test = 818 routes   common = 818   only-in-test = 0
only-in-main = 193 → 83 /wiki/skins · 83 /wiki/shiny-skins
                     18 /wiki/maps   ·  9 /wiki/items/Consumables
```

**The Test Realm is a strict subset of Main** — it adds no new prerendered
route, it only drops 193. Those are real pages on Main, not dead ends:
`/wiki/maps` and `/wiki/skins/:category` are live `<MapList>` / `<SkinList>`
components in Main's router (`AppRoutes.jsx:152-156`), fully prerendered with
`<h1>` + canonical + indexable. The Test Realm replaces them with
`<Navigate to="/wiki" replace />`.
→ Promoting Test→Main would **silently retire 193 indexed URLs**. This is the
single biggest release risk found. Not a code bug — a *decision that must be
made explicitly*. Note 83 `skins` + 83 `shiny-skins` sharing a count suggests
one generator emitting near-duplicate thin pages, so *some* of this retirement
may be an SEO improvement; the 18 maps and 9 consumable items are genuinely
content-bearing and should be redirected, not dropped.

---

### 4. Release pipeline check (`push.cmd` / `APEX Code`)

Test Realm `push.cmd` = 8,160 bytes; Main `push.cmd` = 2,674 bytes. Different
scripts, and `.github/workflows/deploy.yml` differs too (Test's runs
`node scripts/check-entry-graph.mjs` with env on the check step; Main's does not).

**Finding 4.1 — the handoff docs and the repos disagree on what a ZIP contains.**
`README.md` says the workflow deploys **`apex-td-project/dist/`**.
`LAUNCH-STATUS.md` says *"Both ZIPs contain the same code."*
Reality: they are **326 entries apart**. The instruction "deliver
`apex-td-project.zip`" names a folder (`apex-td-project`) that does not exist
in either repo — the repo root is `apex-td`. **UNVERIFIED: which ZIP layout the
operator's `push.cmd` actually expects.** Flagged, not guessed.

---

### 5. Data-layer defects (highest-value findings)

**5.1 — CRITICAL: `wiki-api-dataset.json` ships 161 duplicate units.**
`src/data/units.js` defines `ALL_UNITS = [...BASE_UNITS, ...SHINY_UNITS]`
(= 321, already includes shiny). The baker
`scripts/generate-wiki-api-dataset.mjs` then does
`dataset.units = [...units, ...shiny]` → **482 entries, only 321 unique**.
Verified by executing both modules. The public WIKI API therefore reports
149 base + 161 shiny + **161 duplicates**.
Fix is one line: `units: units.map(pick)`.

**5.2 — HIGH: the items half of the public dataset is dead code.**
The baker looks for `src/data/itemGroups.js`; **that file does not exist**
(measured). It silently writes `items: []` inside a `try/catch`.
Meanwhile the real items are `ARTIFACTS`(2) + `MATERIALS`(17) +
`CURRENCIES`(2) + `CRATES`(28) in `src/data/items.js`.
→ The Wiki API serves **0 items despite 49 existing and having prerendered
pages**. Worse, the failure is swallowed, so it looks healthy in CI.

**5.3 — HIGH: first page load transfers 16.6 MB (measured).**
105 responses; 13.7 MB of it is `staticOverrides.json` (5.5 MB gzipped live,
`cache-control: max-age=600`). Breakdown of the 13.1 MB raw file:
`wikiOverrides` **12.07 MB** (contains **656 inline `data:image/` base64
portraits**), `mapOverrides` 0.87 MB, `valueOverrides` 0.16 MB.
→ Every visitor downloads every unit's portrait as base64 before seeing a page.
This is the clearest performance win available. `localOverrides.js` even
documents the same base64 problem in localStorage — it was fixed there, not here.

**5.4 — RETRACTED (was wrong).** I first reported that the prerendered HTML did
not link `manifest.webmanifest` or register a service worker. **That was my
grep pattern's fault**, not the site's: I searched for `href="/manifest` while
the real markup is `href="./manifest.webmanifest"`. Verified since: the link is
present in both source `index.html` files, survives into every prerendered
`dist` page in both repos, and `src/main.jsx:50` registers `sw.js`. The local
server log also shows both loading 200. **No defect here.** Kept in this log as
a record of a wrong turn and how it was caught.

**5.5 — LOW but real: 9 orphaned Consumables pages.**
Main still prerenders 9 `/wiki/items/Consumables/*` pages while its taxonomy
comments say *“the potions / boosts / storage rows are gone”* and
`ITEM_GAMEPASSES` is an empty array. So these pages are indexable but have no
live data behind them. Either restore the data or let them 410.

**5.6 — LOW: the map shrinks with retirement, but nothing 404s.** Because the
Test Realm redirects `/wiki/maps/*` and `/wiki/skins/*` to `/wiki`, old links
still *work* — they just land on the WIKI hub instead of the map or skin they
named. Acceptable for navigation, bad for anyone who shared a specific map.

---

### 6. UI / UX audit — measured problems, per file

Audited the real Test Realm build at 1440×900 / 390×844 / 320×700.

| # | Problem | Measurement | Where |
|---|---|---|---|
| 6.1 | Onboarding tip card covers unit stats | overlays card at load, unprompted | `BrainBallAssistant` |
| 6.2 | Floating buttons sit on top of cards | `global-bug-report` overlaps 2,562–5,549 px²; `bba-root` 2,345–2,404 px² | `BugReportButton.css`, `BrainBallAssistant.css` |
| 6.3 | Text below 12 px | **81 nodes desktop / 79 mobile**; smallest 9.92 px | card labels, badges, eyebrows |
| 6.4 | Tap targets under 24 px | rail links **19 px tall**, `✕` **17 px wide** | `SectionSubnav`, `MotionNotice` |
| 6.5 | Same control, two different labels | live Main says "Reject statistics", Test Realm says "Reject optional" | `PrivacyChoices.jsx` |
| 6.6 | Double floating "brain" control | one 44 px bottom-left + one 44 px right edge | `App.jsx` renders assistant twice |
| 6.7 | Emoji as product iconography | 💾 💾?? 🖼️ ×2 on calculator toolbar | `TradeCalculator.jsx` |
| 6.8 | Two identical icons, unclear action | "Export Image" and "Save PNG" both 🖼️ | `TradeCalculator.jsx` |

Clean results (do not "fix" these):
- **0 horizontal overflow** at 320 and 390 px. Layout is genuinely responsive.
- **All images have `alt`** (7/7), **0 unlabelled** controls of 61, exactly **1 `h1`**.
- **Consent panel does not block interaction**: `elementFromPoint(500,600)`
  returns the unit card, not the overlay. It is anchored to a gutter and
  `pointer-events` is fine. *Earlier visual impression was wrong; corrected by
  measurement.*

---

### 7. Aesthetic direction (checked before writing any UI code)

Operator's rule: no AI-default look, no purple gradients.
Current reality on both realms is a **monochrome instrument** system:
near-black ground, one theme accent, duotone artwork, borderless heroes.
That is already not-AI-default and should be **extended, not replaced**.

Problems are execution, not taste: emoji standing in for icons, 9.9 px labels,
duplicate floating chrome, two identical toolbar icons.

**Proposed direction (NOT yet applied): "specimen card"** — the unit card is
already the strongest element on the site (clean stat ledger, duotone art,
rarity rail). Lean into it: promote numeric typography to a tabular figure
style, give the ledger a fixed baseline grid, drop emoji for the bundled
Coolicons set that is already licensed (`COOLICONS-LICENSE.txt`), and reduce
floating chrome to a single rail. **Rejected:** adding another accent hue
(would break the monochrome duotone), purple/gradient anything (explicitly
banned), and a full redesign (the system is sound; the defects are small and
localized).

---

### 8. Rejected approaches (with reason)

1. **Building on `arena/019f8f1b-apex-ball-td-wiki` — REJECTED.**
   671 files changed; deletes ~40 utils and their tests (`tradeCardRender`,
   `valueRules`, `webhooks`, `uxSettings`, `themeUnlocks`, `unitStats`…),
   and **adds Supabase** (`src/utils/supabase.js`, `supabase/schema.sql`).
   That is the exact opposite of the documented direction
   (README: *"powered end-to-end by a free Cloudflare Workers KV database
   (no Supabase)"*) and of the new D1 migration in `main`. It is a divergent
   fork, not a successor. **Do not merge.**
2. **Treating the live Test Realm as the source of truth — REJECTED.** Live is
   `2026-12-09-ed6d5487`, repo HEAD is 2026-12-08 (see 1.1).
3. **Promoting Test Realm → Main as-is — REJECTED pending a decision**, because
   it removes 193 prerendered URLs (see 3.1).
4. **Deploying or pushing anything — NOT DONE.** No `.env`, no credentials,
   and the task was analysis. Shipping with unverified credentials is exactly
   the "never assume success" failure mode.
5. **Rewriting the visual system — REJECTED.** Works already; defects are
   localized (section 6).

---

### 9. Next actions, in dependency order

**Ask the operator first (blocks everything else)**
- A. Which commit is actually live on the Test Realm (`2026-12-09-ed6d5487`)?
- B. Is retiring `/wiki/maps` + `/wiki/skins` (+~190 URLs) on Main intended?
- C. What exact folder layout does the operator's `push.cmd` expect
  (`APEX Code/`? repo root? `apex-td-project/`)? The docs contradict each other.

**Safe, high-value, no credentials needed**
1. Fix 5.1 — de-duplicate the dataset (one line, add a test asserting
   `dataset.units.length === new Set(slugs).size`).
2. Fix 5.2 — point the baker at `src/data/items.js`; make the empty-items case
   **fail loudly** instead of `catch {}`.
3. Fix 5.3 — stop shipping base64 portraits in `staticOverrides.json`;
   reference the already-existing files under `public/images/units/`.
4. Fix 6.1/6.2 — never auto-open the tip over content; give the floating
   controls a collision-aware rail.
5. Fix 6.3/6.4 — raise minimum type to 12 px, tap targets to 24×24.
6. Fix 6.7/6.8 — Coolicons instead of emoji; one export action, not two.

**Deliverable format, once A–C are answered:** `apex-td-project.zip` (Test) /
`apex-td-final.zip` (Main), each containing `push.cmd` + `APEX Code/`.
Not produced yet — see rejection #4 and open question C.

---

### 10. Secrets / exposure sweep

Grepped `src/` and `scripts/` in both repos for hardcoded
passcode/secret/token/key literals: **none found**. `.env.example` carries no
values. `staticOverrides.json` contains no credentials.
Note: `LAUNCH-STATUS.md` **contains a real-looking personal email address in
plaintext** in the public Main repo. Flagged to the operator; not reproduced
here. Recommend redacting before further promotion.

---

## 2026-12-10 (second pass) — Deep bug & inconsistency hunt

Scope: find every bug, inconsistency, and small let-down across the Test Realm, including
dropdown/search divergence, spacing, sfx and minigames. Method: clean rebuild
(`2026-12-10-3d0c4220`), full route crawl in headless Chromium, hand-driving every interactive
surface, and executing the real data modules. Report: `apex-qa-deep.html`.

### Verified findings by severity
- **P0 (5):** client overwrites prerendered titles · 159 dup titles / 318 pages · 8 routes
  not prerendered (404, no canonical) · Ctrl+K cannot find items + every unit listed twice ·
  16.6 MB first load (13.7 MB overrides with 656 base64 portraits).
- **P1 (4):** four competing select controls (+ native `<select>`, + dead `ui/`) ·
  6 search surfaces, 2 dead, no header entry point · minigames disagree on "today" for 20/24h and
  "3PM EST" is 4PM under DST · CLS 0.162 on home.
- **P2 (6):** `textFaint` fails AA at 4.21–4.42:1 (87 nodes) · 3,582 sub-12px nodes ·
  571 sub-24px tap targets · 65 overlay collisions · 35 dead files (3,678 lines) ·
  ads on only 5 of 48 pages, none on high-traffic routes.
- **P3 (9):** "Themeeditor." title · 899 emoji across 88 files · 64 button class families ·
  sfx/docs mismatch + toggle buried in shop · free "+5 tips" button · non-square MM tiles ·
  casing/naming drift · stray console logs · CMP label drift between realms.

### Things I checked that are HEALTHY (do not "fix")
546/546 tests pass · 0 lint errors · 0 of 1,025 images missing alt · 0 duplicate DOM ids ·
0 horizontal overflow at 320/390/1440 · 0 broken internal links (57 targets) · Memory Match
pair/move logic correct under rapid clicking · Afford affordability filter correct ·
WIKI vs Values data has 0 rarity/name disagreements and 0 duplicate slugs.

### Retractions (3 — recorded, not deleted)
1. "Afford shows unaffordable units" — **wrong**, budget was 20M not 200M; 0 of 122 cards exceed
   it. The single flagged row was my parser reading "Magic**8B**all" as a value.
2. "Memory Match board is 6×4 but claims 32 cards" — **wrong**, my screenshot clipped the
   viewport; DOM says 32 tiles / 16 pairs on both breakpoints. Only the non-square tiles survive.
3. "8 routes return errors / have no pages" — half right. Plain `http.server` has no SPA fallback;
   with GitHub-Pages semantics they render fine. The real defect is HTTP 404 + no canonical.

### Process note
Two of my own report bugs were caught by verification rather than by reading: an unescaped
`<select>` in a heading opened a phantom element and swallowed sections 5-9 (found by running an
HTML parser over my own output), and three `{IMG[...]}` placeholders sat inside f-strings so they
never interpolated (found by checking `img.naturalWidth`). Both fixed; report re-verified with
0 parse errors and all figures loading.

### Still blocked on the same 3 questions from the first pass
(A) which commit is live, (B) is the 193-URL retirement intended, (C) the `push.cmd` folder layout.
Nothing pushed or deployed this pass either — no credentials, and it was an audit.

---

## 2026-12-10 (second pass) — Exhaustive bug & inconsistency hunt

### Scope
Operator asked for *every* bug, every inconsistency (dropdowns looking different
per page, different search menus), and the smallest letdowns (spacing, sfx,
minigames). 27 routes driven in Chromium at 1440/390/320px, plus static analysis
of `src/`.

### Method correction that mattered
My first live pass reported "8 pages render blank / 404". Wrong: I was serving
`dist/` with a plain static server. GitHub Pages serves `404.html` for unknown
paths, which boots the SPA. Rebuilt a Pages-accurate server on :8124 and
re-tested; all 8 render fine. **The real bug is narrower and worse**: 16 links
404 on Pages — including real units (`/values/units/Mythics/angelball`) — because
the route manifest builds only from the static unit list (321) while the live KV
data has 482.

Second tool error: my contrast audit claimed 1.0–2.0 ratios on nav, chips and
cards. My background resolver walked past `rgba(0,0,0,0)` ancestors and ignored
`background-image` gradients, then defaulted to near-black. Direct inspection
shows `.nav-item-label` is `rgb(6,10,16)` on a **white active pill** and
`.mg-chip` is `rgb(184,184,194)` on `#050507` (~10:1). **No contrast bug is
claimed anywhere.** Lesson recorded: gradient backgrounds need screenshot-pixel
sampling, not ancestor walking.

Third: "Welcome to APEXThis" looked like a missing space in one screenshot. The
DOM contains the space span and the gap measures a stable 4px over 14 samples
across 1.7s. Marked UNCONFIRMED and excluded from the bug count.

### Confirmed findings
Headline: the app is **functionally healthy, structurally inconsistent**.
0 broken images (347), 0 broken links of 202 that are reachable, 0 console errors
on 27 routes, 0 horizontal overflow at 320px, 0 duplicate DOM ids, all images
have `alt`, 1 `h1` per page.

P0 (6):
- Hub hardcodes 3 minigames + the word "Three"; router and nav have 5.
  Ballinionaire and Memory Match are unreachable from the hub.
- Ballinionaire and MemoryMatch key dailies on
  `new Date().toISOString().slice(0,10)` = **UTC midnight on the device clock**,
  while the hub promises 3PM EST. Proven live: BK showed `PUZZLE 2026-12-09`,
  Memory Match showed `2026-12-10` in the same session.
- `document.title` is scraped from `<h1>.textContent`; theme-editor's
  KineticText h1 yields **"Themeeditor."**.
- 10+ live-only units never prerendered → 404 on Pages, no OG card.
- dataset 482 units / 321 unique / 161 duplicates.
- dataset `items: []` because the baker reads non-existent `itemGroups.js`
  inside a `try/catch`.

P1 (11): 9 dropdown override sites (44px vs 36px vs native select on three
pages; `Afford.css` asks 46px, loses cascade to `compact`); `.dd-root.is-open`
dead rule (component emits `open`), measured `z-index: auto`; 5 page gutters
(0/20/28/34.56px); 47 competing z-index values vs an unused token scale (page tip
z930 above tutorial modal z130; toast z11000 above privacy z950; 4 overlays at
once; Cmd+K opens behind the tutorial); 5 search components + 2 fuzzy engines +
3 never-imported files (`CommandPalette`, `GlobalUnitSearch`, `advancedSearch`);
15 files bypass `formatNumber`; 14 CoolIcons vs 589 emoji incl. theme names;
5 different minigame visual languages; case/ellipsis/arrow drift; consent copy
differs between realms; SFX defaults ON with the only toggle buried in the Shop.

P2 (14): no skip link; 81–273 sub-12px nodes; 8.96px smallest; 19px tap targets;
floating controls covering data; auto-opening tip; duplicate floating brain;
AudioContext autoplay warning; ~300px dead space; 34 unreferenced files;
2 unused dropdown variants; emoji icon map in config; 1,400-line ThemeStudio;
`public/sw.js` rewritten by every build.

### Not done / deliberately not done
- No fix applied. Operator asked to *find*, not repair. The drop-from-2px fixes
  are listed in recommendation order at the end of `BUG-AUDIT.md`.
- No push, no deploy, no credentials touched.

---

## PASS 2026-12-10, remediation ("fix every bug & inconsistency")

Baseline before any fix: HEAD test `d27a043` / main `e5d4dc1`, vitest 546,
oxlint 131 warnings / 0 errors. Working copies carry **no `.git`** (directory
absent after the last snapshot); the deliverable is a zip + `push.cmd`, so
nothing here depends on a local repo.

### Decisions taken while fixing (and the ones rejected)

**P1-4 z-index, a token scale with one owner per tier.**
`src/styles/tokens.css` is now the only place a stacking level is decided. Every
raw value ≥ 120 was repointed: 11000→toast, 9999/9990→palette, 9000→menu,
1200→tooltip, 1000→lightbox, 999/320/300→menu, 980→toast, 940→fab, 930→coach,
250→popover, 120→modal. Added `--z-coach: 420` and moved `--z-privacy` to
**1050** (above `--z-toast`, was below it, a consent banner must never be
covered by "value copied" toast). `grep 'z-index: <3+ digits>'` now returns
nothing outside the token file.
*Rejected:* keeping per-file numbers and only documenting them, that is what
caused the drift; and raising `--z-modal` to beat 980 (would have re-sorted
every overlay to fix one).

**Stacked coach-marks.** `FirstTimeTutorial` (spotlight) and `PageLessons`
(callout) could both auto-open on first visit. PageLessons now yields until
`apex-tutorial-seen-v3 === '1'`. One guide owns the screen; the other waits.

**P1-3 gutters.** One axis: `--page-gutter-y/x/b` (26/24/72, 40/48/104 ≥2100px).
The four minigame/tool pages (28px/22px) and `/search` (28/16/80, 920px) and
the 404 (18px) now sit on it. `.mg-page` owns the frame for all five games plus
Inventory and the card generator; the per-game sheets no longer re-declare it.
Also fixed a real HTML bug found on the way: `/search` rendered `<main>` inside
`PageShell`'s `<main>`.

**P1-5 search, one engine, four surfaces.** Deleted `CommandPalette` (+css),
`GlobalUnitSearch` (+css), `utils/advancedSearch`, `utils/fuzzySearch`,
`utils/fuzzyMatch` (+test): 0 importers, ~1,000 lines, three duplicate
`editDistance` implementations. `unifiedSearch.editDistance` (Damerau) is the
only one. `unitToEntry` / `itemToEntry` are the only row→entry mappers, and
`SearchMenuV2` now reads the same `unitValues` roster as the unit pages
(before: `BASE_UNITS`, i.e. the palette could not find a live-only unit).
UnitSearchPanel suggestions now score with `fuzzyScore` instead of the deleted
`fuzzySuggest`, so ranking is identical between Ctrl+K and `/values/units/search`.
`fuzzyMatch` from `utils/adminSafety` is kept, it is a different function
(typo-tolerant *predicate*) and is live in AdminHome.

**P1-6 numbers.** All 17 player-facing `toLocaleString()` call sites now go
through `formatSiteNumber` / `formatGroupedNumber` / `formatSiteDate`, all
pinned to **en-US**. A shared reference site must not render `1.234.567` for a
Brazilian visitor and `1,234,567` for a US one. Trade-card PNG export uses the
same date helper. Added 2 tests.

**P1-7 icons.** Extended `CoolIcon` 14 → 26 glyphs and replaced the emoji in
the two chrome surfaces users actually stare at (HoloExplorer hub, Brain Ball
avatar). Emoji stay where they are *content*: unit rarity art, achievement
badges, theme swatches, `config/itemIcons` (best-effort asset fallback planned
in the P2 pass).

**P1-8 minigames.** One chrome frame for all five (see P1-3) + shared surface
rule for card/panel radius, border and fill.

**P1-9 copy.** `src/utils/copyConventions.md` states the seven rules and
`copyConventions.test.js` enforces two of them mechanically (no `...` in visible
strings; section labels sentence-case in source, uppercase via CSS, done in
`Header.css`). "Loading..." → "Loading…", nav labels `WIKI/VALUES/MINIGAMES &
AWARDS/THEME` → sentence case.

**P1-10 sound.** SFX were **on by default** (`raw === null ? true`). Flipped to
opt-in: nothing plays until switched on, and there is now a `Sound: on/off`
footer control next to "Quick start" so the choice is discoverable without
opening the Rewards Shop. This also removes the AudioContext autoplay warning
from the P2 list.

**P1-11 consent copy.** One verb pair everywhere: "Reject optional statistics" /
"Accept optional statistics", referenced verbatim by the Cookie notice.

### Verification after every batch
`npx oxlint` → **0 errors / 108 warnings** (was 131; the drop is the deleted
dead files, no rule was silenced). `npx vitest run` → **70 files / 547 tests**.
Net: 546 − 3 (deleted fuzzyMatch tests) + 2 (format) + 2 (copy conventions).

### P2 pass, and three bugs the P2 work uncovered

**Skip link** now exists (`#main-content` on every route, including the
prerendered static fallback and 404.html), takes the first Tab stop, and moves
focus, not just scroll.

**Legibility floor.** 225 declarations between 8.3px and 10.9px became
`max(11px, 0.72rem)` across 59 stylesheets. Verified in-browser at 390px: zero
rendered elements below 11px on 9 routes, no horizontal overflow.

**Floating rail.** Bug report / back-to-top / Brain Ball / toasts each claimed
`bottom-right` independently (18/92/18px + the consent bar). They now sit on one
`--rail-*` ladder.

**Sound** is opt-in with a footer toggle; Brain Ball no longer animates forever
(one pulse when you return to the tab).

**Dead code deleted (19 files):** CommandPalette, GlobalUnitSearch,
utils/fuzzySearch, utils/fuzzyMatch(+test), utils/advancedSearch,
AnalyticsDashboard, QuestionArchive, RotatingShortcutButton, Sidebar,
ThemeEditor, CardZoomOverlay, Holo3DScene, BallKnowledgeLeaderboard, LazyImage,
UnitTags, ui/{Button,Container,DropdownMenu,Text,index}, data/navTree, and the
five orphaned map/skin/trait pages plus the old UnitCompare (the router already
redirects `/wiki/maps|skins|traits` to `/wiki`).

**Three real bugs found while verifying, not guesswork:**
1. **Prerender was not idempotent.** `dist/index.html` is both the output and the
   template, so a second run re-injected the previous static body. It survived a
   dozen rebuilds with a stale element id. The template is now normalised and a
   build-time guard fails if a page has no `#main-content`.
2. **`/search`, `/minigames/ballinionaire` and `/minigames/memory-match` were
   never in the route manifest.** On GitHub Pages (no SPA fallback) a shared link
   to them served 404.html. Manifest now has 821 routes and 821 cards.
3. **The dataset baker read a module that does not exist**
   (`src/data/itemGroups.js`), so `wiki-api-dataset.json` shipped `items: []` on
   every build. It now reads `src/data/items.js`: 49 items. It also appended
   `SHINY_UNITS` on top of `ALL_UNITS`, which already contains them: 482 rows,
   161 duplicate slugs. Now 321 unique, sorted, stable.

**Build stamp** is idempotent: generated identity files no longer feed the hash,
and `public/sw.js` is only rewritten when the cache name really changes.

**Search quality.** Found by testing a real typo, not by reading code:
`fuzzyScore('krampuss','KrampusBall')` was 0. Ball TD names are concatenated, so
a typo in the last letter of the root leaves the full name 4 edits away.
Prefix-window comparison now scores it 39. Covered by a test.

*Rejected:* letting the 11px floor be a per-file judgement call (that is how 429
values drifted apart), and deleting `RotatingShortcutButton` content outright
instead of removing the unmounted component (its copy is preserved in git
history upstream).

---

# Pass 4 — Rewards Shop move, always-online assistant, minigame + admin redesigns

## 1. Cosmetic shop moved out of Values → Rewards Shop (Theme menu)
`src/config/navigation.js`: the `/theme-editor?tab=shop` entry is gone from the
Values dropdown (11 entries remain) and is now the FIRST Theme child under the
label "Rewards Shop". `AppRoutes.jsx` redirects both `/shop` and `/rewards` to
`/theme-editor?tab=shop`. `BrainBallAssistant` copy updated in all three answers
that mentioned the old location; the SFX answer now points at the footer sound
switch (the toggle moved there).

## 2. Brain Ball is now genuinely always online
The old build claimed "always online" in the header but:
- chat lived in `sessionStorage` → wiped the moment the tab closed;
- replies were a 260 ms `setTimeout` with no state;
- `answer()` searched a static `BASE_UNITS` import, so live-only units were
  unanswerable;
- nothing told you the bot was alive while it was closed.

Fixes: transcript moved to `localStorage` under `apex-brainball-chat-v2` (last
60 turns, greeting restored if the JSON is corrupt or blocked). The header pill
now reflects real state — green "always online", amber "offline · answering from
cache" driven by `online`/`offline` window events — because the knowledge engine
and the search index are local, so it genuinely keeps working with no network.
`answer()` gained live handlers: `status` reports how many units/items are
indexed and from which source; `price <name>` resolves a real value out of the
live roster through `unifiedSearch` and refuses to invent one when a unit has no
recorded value; `shop` / `rewards shop` / `store` / `cosmetics` alias to the new
route so the move in item 1 cannot strand the assistant. `useData()` replaced the
static import and the index rebuilds when the roster changes.

## 3. Minigames — one design system, then a real redesign
The five games used FOUR different page frames: `.mg-page/.mg-hero` (Balling,
Ballonomics), `.bk-page/.bk-hero` centred (Ball Knowledge), `PageIntro` + `apx-*`
(Ballinionaire, Memory Match). Same element had three names (`mg-kicker`,
`bk-kicker`, PageIntro eyebrow) and two button systems (`mg-mode` / `bk-mode`).

New shared chrome `src/components/minigames/MinigameChrome.jsx`:
`MinigameHeader` / `MinigameModes` / `MinigameStats` / `MinigamePanel`, styled
only by `pages/minigames/Minigames.css` (single owner, no second stylesheet).
All five games plus the hub now render from it.

Two bugs this surfaced and fixed:
- **Ball Knowledge and the two newest games never imported `Minigames.css`**
  (BK lives outside `pages/minigames/`), so the shared header/stats rendered
  unstyled — the stat strip collapsed into unstyled text. Caught by screenshot,
  fixed with an explicit import in all three.
- `.mg-kicker` was `inline-flex`, so the hero rendered "← ALL MINIGAMES  PIXEL
  REVEAL" on one line. Now `inline-block` with `width: fit-content`.

Visual redesign (not just unification):
- Hub cards rebuilt: full-bleed art billboard with the cutout as the hero, a
  mode pill, a per-game accent tint (`--mg-tint`), a progress rail
  (`--mg-fill`) and an animated CTA arrow. Card padding moved into the sections
  so the billboard can bleed to the card edge.
- Stat tiles are now instrument gauges (tick rail bottom edge, tinted value on
  the accent tile) instead of flat boxes.
- Panels get a top-lit tinted frame; each game declares `--mg-game-tint` on its
  `<main>` so Ball Knowledge is indigo, Ballonomics amber, Balling green,
  Ballinionaire cyan and Memory Match pink — same system, different identity.

## 4. Admin panel — new shell + single design system
`AdminHome.css` (2,738 L) and `AdminRedesign.css` (1,649 L) both loaded on every
render and disagreed on radius, field height and focus colour. Replaced by ONE
`src/pages/admin/AdminSystem.css` driven by four tokens (`--ad-gap`,
`--ad-radius`, `--ad-surface`, `--ad-line`) plus an accent/status set.

- New `AdminRail` (left, sticky, role-aware groups: Start / Editors / History /
  Community) — the whole map is visible and stays put while you scroll a form.
- Top bar rebuilt as a 2-row grid: identity + session actions, then view pills.
  Fixed an orphan-pill bug caused by grid auto-placement.
- Dashboard rebuilt as "mission control": page head, 6-tile metric board (3→2→1
  columns, no orphan tile), "Jump in" launcher with sublabels, then guide, team
  and status panels. Removed 4 duplicate controls that all went to the same
  places.
- Legacy `.filled` / `.ghost` buttons and the site-wide `.card` class are
  re-pointed at admin tokens inside `.admin-shell`, so the ~35 pre-existing
  editor components inherit the new look without touching 35 files.
- Editor layout (`.admin-content-layout`, picker + editor) is now defined once,
  which is what makes Units, Materials, Skins and Item Families match.

Coverage check: of 175 admin classes used across `src/components/admin/*` and
`AdminHome.jsx`, only 4 were left undefined after the migration and all 4 are
now styled.

## Verification
- `npx oxlint` — **0 errors / 126 warnings** (was 124; +2 are pre-existing
  `useEffect` dependency warnings in files touched for the tint only).
- `npx vitest run` — **71 files / 552 tests pass**.
- `npm run build` — **821 routes**, 821 social cards, dataset 321 units / 49 items.
- Route sweep at 1280 and 390 px across 12 routes (`/`, hub + all 5 games,
  `/wiki/`, `/values/`, `/theme-editor/`, `/admin/`, 404): exactly 1 `<main>`,
  1 `#main-content`, **0 overflow, 0 sub-11px text, 0 page errors**.
- Assistant verified end-to-end in a browser: status reads "ALWAYS ONLINE",
  `status` → "Online. 366 units and 6 item entries indexed from the live source",
  `price omegas` → real value from the live roster, `shop` → navigates to
  `/theme-editor?tab=shop`.

## Notes / open
- Service-worker first-install does a one-time `location.reload()`; it made
  headless screenshots flaky. Left alone (it is correct behaviour), worked
  around with `service_workers='block'` in the harness.
- Hero artwork still not used: only `uploads/image-1.png` received, and it is a
  screenshot of the Values dropdown, not art.

## Pass 4b — the play areas themselves (operator correction)

Operator feedback after pass 4: "You redesign everything but the actual UI."
Fair: pass 4 replaced the page chrome (header / modes / stats) and the hub, but
the **game boards** were untouched. This pass redesigns the boards.

- **Ball Knowledge clue board.** `ClueCard` is now a dossier cell: label +
  state chip ("open" / "N to go") on top, value below, and a pip meter showing
  how many wrong guesses are left before it unseals. Revealed cells get a tinted
  left edge and the game accent; sealed cells stay dashed and dim. The unlock
  counts are real — `unlockAt` + `wrongCount` are fed from `wrongGuesses`
  (daily/nightmare) and `wrongs` (endless), so the meter is not decoration.
- **Ballonomics versus board.** The two cards are now lit duel cards: tinted
  top light, a stretched label bar, rarity in its glow colour, the value in a
  large tabular figure, and a diagonal weave on the mystery card with a glowing
  "?". The "VS" is a 52px medallion with a dark halo instead of bare text.
- **Balling pixel stage.** The canvas sits in a viewfinder frame with corner
  brackets, a tinted glow, and the pixel/move HUD promoted from loose grey text
  to a pill with segmented pips.
- **Ballinionaire answer tiles.** A/B/C/D key caps, 64px minimum height, tint
  hover, and green/red states that recolour the key cap too. Previously they
  were unstyled cells with no affordance.
- **Memory Match card backs.** Face-down cards are now a woven pattern in the
  game tint with an inner bevel and a ringed "?" medallion; matched cards settle
  to a green face rather than just fading.

Verified: oxlint 0 errors / 126 warnings; vitest 71 files / 552 tests; build 821
routes. All six minigame routes measured at 1280 and 390 px: **0 overflow, 0
sub-11px text**.

## Pass 5 — one tip economy, a real Balling roster, harder Ballonomics, the new guess menu

Operator brief for this pass: the tips in the minigames must be **the same tips
as the Cosmetic/Rewards Shop**; remove the "+5 tips" grant; delete Inventory
Manager and Trade Card Generator; make Ballonomics harder; recode Balling so it
plays the **whole** roster; and make the guess dropdown match the updated
dropdown design.

### 1. Tips are one wallet now
- `utils/tips.js` is the only owner of the currency (`apex-tips-v1`). It owns
  `loadTips / saveTips / awardTips({endless}) / spendTips`, plus the reward
  catalogue and `buyCosmetic`. `awardTips` deliberately ignores `endless: true`
  so endless modes cannot farm tips.
- `utils/hints.js` is now just aliases (`HINTS_EVENT = TIPS_EVENT`,
  `hintBalance / grantHint / spendHint`), so the three minigames and the shop
  read and write the same balance with zero duplicated state.
- A one-time migration reads the old `apex-hints-v1` balance on first load, so
  nobody loses tips they earned before the merge.
- New `components/minigames/TipWallet.jsx` (+ `.css`) is the single affordance:
  a drawn SVG `TipIcon` (no emoji, no external asset), a live `useTipBalance()`
  counter that listens to `TIPS_EVENT` **and** `storage` (so a purchase in
  another tab updates the game), and three shapes — read-only counter, single
  action with a `1` cost badge, and an `actions[]` row.
- Wired into all three games at the point of play: Ball Knowledge (letter /
  rarity / type), Balling ("sharpen picture"), Ballonomics ("market read").
  Ball Knowledge's endless form previously had **no** wallet at all; it now
  carries one in a `bk-guess-head` row next to "Your guess".

### 2. The cosmetic shop lost its free-tips button
`ShopPanel.jsx` no longer imports `awardTips` or renders the "+5 tips" control.
The header balance is now read live through `TIPS_EVENT` + `storage`, so it
still updates when a tip is spent in a game or a cosmetic is bought.

### 3. Inventory Manager and Trade Card Generator are gone
Deleted the pages, their CSS, the lazy routes, the nav entries, the
`PageLessons` entries, the `achievements` page list, the `unifiedSearch`
results and the `searchV2.strict.test.js` expectations. Tests went 552 → 553
after the Balling test rewrite below; nothing references either page.

### 4. Balling recoded — the whole roster, not half of it
Root cause: `eligiblePool()` required art to be a `data:` URI. Only the KV/WIKI
rows carry data URIs, so every unit without an override was dropped — roughly
half the roster, and the "same 60 units every day" feel.
- `resolveArt(entry, imageMap, localArt)` now resolves, in order: the entry's
  own `image_url`, the WIKI override map, the bundled `provided/` render (via
  a normalised slug/name key so `omega-knight` finds `omegaknight-omk.png`),
  then the hand-drawn `unitIcons` fallback. Any real URL is accepted.
- The call site had a second bug: the pool was computed *before*
  `useWikiImageOverrides()` had anything to give, so the map could never
  contribute. `Balling.jsx` now builds `roster → imageMap → pool`, in that
  order (verified: 321 roster units, 56 art-bearing, all 56 previously; the
  fix turns every unit that has art anywhere into a playable answer).
- One answer per unique artwork is kept, preferring the non-shiny row, because
  the WIKI data has shiny rows that reuse the normal render *and* name.
- Difficulty: the pixel ladder is now `4, 6, 8, 12, 18, 26, 38, 56, full`
  (9 rungs, was 10 starting at 6 and reaching 120), so the picture stays a
  colour blob for three guesses. Quick Play's budget went from `max(3, 10 −
  chain)` to `max(4, 7 − chain/2)`, which actually fits the shorter ladder.

### 5. Ballonomics questions got harder
- Daily chains were uniformly random, so most pairs were blowouts (100 vs
  40,000) and the answer was obvious. `buildChain()` now requires each next
  card to be a **near neighbour** of the previous one (1.35× window, widening
  to 1.8× / 2.6× only if the pool has no close neighbours).
- Endless band starts at 3× instead of 4× and floors at 1.08× instead of
  1.15×; the three difficulty multipliers tightened to 1.8 / 0.75 / 0.42, and
  `nextEndlessPair` widens the band in steps rather than falling straight back
  to a random pick from the whole pool.
- The paid clue is now useful: `clueFor()` prints the neighbour window the next
  card has to fall inside, and the wallet moved out of the endless-only mode bar
  to sit directly under the two duel cards, so the **daily** has a spend
  affordance too.

### 6. The guess menu matches the new dropdown
`components/Autocomplete.jsx` was rewritten as the mega-menu combobox:
icon chip, bold title, uppercase rarity meta, two-column grid, portal-rendered,
with a "Pick a unit" eyebrow — the same language as the top-bar mega-menu.
Three real layout bugs were found and fixed while verifying with screenshots:
- `{...rect}` on a DOMRect spreads to nothing, so the menu lost its top/left and
  painted at the document origin, below the fold. It now passes a plain box.
- A 560px menu hanging off a 340px trigger was clamped to a sliver on short
  viewports; the menu is now centred on the trigger at 560–760px, and
  `dropdownPosition()` grew a `minBelow` option so tall menus flip up over the
  artwork instead of being squeezed.
- Titles were truncated to "Legendary Gru…" beside the rarity tag. Titles now
  wrap, the meta moved to its own right-aligned column, and the shell scrolls
  its list instead of clipping the rows.
- Unit renders are pale plastic on a padded 512px canvas, so they read as empty
  squares on a dark chip: art chips now use a light radial plate and a 1.45×
  cover crop.

### Verification
`npx oxlint` → **0 errors, 125 warnings** (361 files).
`npx vitest run` → **71 files / 553 tests pass**.
`npm run build` → **821 pre-rendered routes**, social cards present, dataset
321 units / 49 items.
Play-surface screenshots at 1280px: `audit/shots-mg/bk.png`, `bk-endless.png`,
`balling.png`, `dropdown.png`, `dropdown-bk.png`, `bono.png`. At 390px:
`m-bk.png`, `m-balling.png`, `m-bono.png` — 0 horizontal overflow, 0 sub-11px
text.

### Hero artwork batch
The 20 supplied PNGs were hash- and pixel-compared against
`src/assets/units/provided/`: 18 are **byte/pixel identical** to files already
in the repo (Angel↔angelball, Autumn↔autumnball, Baller, BrainBall, Dictator,
ElfCommander, FancyBall, ForestBal↔forestball, FrostAngel, Geode↔geodeball,
GoldenMonkey, Golem↔golemball, Hephaestus↔hephaestusball, Jester, KingBall,
LaserMiniGunner, MafiaMonkey, Frutiger↔frutigerball). Only
**FlyingDutchmanBall** is genuinely new art and was added as
`provided/flyingdutchmanball.png`; it is picked up by `unitIcons`' provided-art
glob automatically (no fake unit row was invented). `BitCrusherOCO` has no
matching unit in the dataset — the closest live unit is **CrusherBall**, whose
render is different art, so nothing was renamed.

## Pass 5b — hero artwork replacement + top-bar pruning

Operator sent a second hero-artwork batch and three nav directives.

### Hero artwork: replaced, not added
- All 38 supplied files (batch 1 + batch 2) were compared to what was on disk.
  **31 were pixel-identical** to renders already in `provided/`; the genuinely
  different ones were `Wukong.png` (larger, 737×766 — explicitly asked to
  replace the old one), `Showman.png` (399×626), plus the new units
  **ScarecrowBall**, **Slicer**, **TheFrozenOne (TFO)** and **FlyingDutchmanBall**.
- Deleted every render that was not in the operator's set:
  `adball`, `hackerball`, `heartwormball`, `mummyball`, `nightmareball`,
  `overclockedoverlord` (both the PNG and the WebP hero copy). Those units
  still exist in the data; they simply no longer ship their own portrait, so the
  live WIKI image or the generically-drawn icon table covers them.
- `data/heroArtwork.js` is now generated from the supplied set: **37 entries**,
  one per file, each with a PNG + desktop WebP pair. Missing WebP copies
  (`flyingdutchmanball`, `scarecrowball`, `slicer`, `thefrozenone`) were encoded
  from the PNG at quality 92, so the deck never mixes formats.
- Everything that consumed the old files was re-pointed: `config/sectionArt.js`
  (gamepasses → scarecrow, omega portal → thefrozenone),
  `MinigamesHome` memory-match decoration (mummy → tango),
  `ThemeCutout` rarity ornament (mummies → scarecrow), and `unitIcons`
  aliases for the three slugs that don't match their filename
  (`the-frozen-one` / `thefrozenone-tfo` → `thefrozenone`, `scarecrowball`,
  `flying-dutchman`).
- Not added: `BitCrusherOCO.png`. There is no unit by that name in the dataset;
  its art is a third-party render of **OverclockedOverlord (OCO)**, and the
  operator's own `provided/overclockedoverlord.png` is the correct portrait for
  that unit. Adding it would have put two competing renders of the same unit in
  the repo, so it was left out — say the word and it can be swapped in.

### Top bar: trimmed to what the operator wants advertised
`config/navigation.js` (the single source for the mega-menus):
- **Wiki**: Wiki hub · Search Units · Unit Comparison. (Units, Omega Units,
  Artifacts, Gamepasses, Materials, Crates removed.)
- **Values**: Values Hub · Search Unit Values · Trade Calculator ·
  What Can I Afford?. (Units, Omega Values, Artifacts, Gamepasses, Crates removed.)
- `WIKI_NAV` / `VALUES_NAV` (the metadata trees) dropped the same rows, and a new
  exported `HIDDEN_TIER_ROWS = ['Omegas', 'Secrets']` filters those tiers out of
  the rarity rows. Routes are untouched — the hubs, search, comparisons and unit
  pages still work and still link into every tier, the menus just don't advertise
  them.
- `regressionItemsAndValues.test.js` now asserts the pruning (including that
  `/values/artifacts`, `/values/gamepasses` and `/values/crates` are absent while
  the pages still render), and the page-lesson copy that said "Normie → Secrets"
  was corrected.

### Verification
`npx oxlint` → **0 errors, 125 warnings**. `npx vitest run` →
**71 files / 554 tests**. `npm run build` → **821 routes**, social cards present,
321 units / 49 items. Browser checks: the Values mega-menu renders 4 items and
the Wiki menu 3 (screenshot `audit/shots-mg/nav-values.png`, `nav-wiki.png`), and
the hero deck rotates through the new set (`home-hero.png`, `home-hero2.png`).

---

## Pass 7 — "Quick start" rewritten as a real page-by-page tour

### The problem
Quick start was 7 steps, all on the home page (hero, home calculator, nav
buttons), plus one card that literally said "open the WIKI to explore". It
taught nothing about the pages themselves.

### What it is now
**27 steps in 6 chapters, each step on the page it describes.** Advancing a step
navigates there, so the spotlight lands on that page's real surface:

| Chapter | Steps |
| --- | --- |
| Start (4) | welcome · home hero deck · home trade calculator · `/search` |
| Wiki (6) | `/wiki` · `/wiki/units/search` · `/wiki/units/:rarity` · unit detail · `/wiki/compare` · `/wiki/artifacts` |
| Values (6) | `/values` · `/values/units/search` · `/values/units/:rarity` · unit value detail · `/values/calculator` · `/values/afford` |
| Minigames (7) | `/minigames` · Ball Knowledge · Ballonomics · Balling · Ballinionaire · Memory Match · `/achievements` |
| Style (2) | `/theme-editor` · `/theme-editor?tab=shop` (Rewards Shop) |
| Help (2) | Apex assistant orb · Report Bug pill |

### Decisions worth keeping
- **Tour data lives in `components/tour/tourSteps.js`** (steps, chapters,
  `tourPath`, `isOnStep`, `stepIndexForPath`). The player stays a component file
  so `react-refresh` stays quiet, and the regression test imports the data
  without a DOM.
- **`path` supports `:rarity` / `:slug`**, filled from the first non-shiny
  Normie in `ALL_UNITS`, so a step can never land on a 404 slug.
- **Selector chains, never a single class.** Every chain ends in
  `[data-tour-anchor]`, the global desk strip rendered once in `App.jsx`
  (`components/tour/TourAnchor.jsx`). A page redesign can degrade the spotlight
  to "this page", never to "nothing".
- **Two real anchors added where a chain would have been vague**: the rarity
  header on `/wiki/units/:rarity` (`data-tour-anchor="wiki-rarity-header"`) and
  `/values/units/:rarity` (`values-rarity-header`). Note those two grids are
  `.unit-card-grid` and `.uv-grid` — there is no `.entity-grid` on the rarity
  list any more.
- **Opening the guide picks the most specific page**, query flags included:
  `/theme-editor?tab=shop` opens the Rewards Shop step, not the Theme Studio
  one. Ties keep the earliest step so `/` still opens the welcome card.
- **Navigation is skipped when you are already on the page** unless the step
  asks for a query flag the URL lacks. Re-navigating a bare path would have
  wiped the calculator's `?trade=…` deep link.
- **Lazy routes are waited for**: `waitForTarget` polls (90 ms, 9 s cap) for a
  real target before accepting the anchor, and a 600 ms re-measure keeps the
  ring on the target if a chunk paints late. While that happens the card reads
  "Opening the page…" and Next is `aria-busy`.
- **Chapter pills replace the progress dots**, with per-chapter step counts, and
  the card prints the step's own path under the counter.
- **`apex-tutorial-seen-v4`** bumps the key so everyone who sat through the old
  home-only version sees the real one.

### Two dead ends, recorded so they are not retried
- **Bulk-inserting `<TourAnchor>` into 21 pages** failed twice: several of those
  files hold multiple components with early returns (`StatBox`, sub-rows), so
  "first `return (`" landed in the wrong component and the JSX became invalid.
  Reverted; the single global anchor plus per-page anchors above replaced it.
- **A first pass highlighted the page anchor on every step** because opening on
  `/wiki/units/search` matched the `/wiki` step (shortest path wins in
  `findIndex`). Fixed with `stepIndexForPath`.

### Verification
- `npx oxlint` → **0 errors, 125 warnings** (364 files).
- `npx vitest run` → **72 files / 560 tests** (6 new tour tests: route coverage,
  no unresolved templates, targets present, all chapters, most-specific page
  match, Theme Studio vs Rewards Shop).
- `npm run build` → **821 routes**, social cards present, 321 units / 49 items.
- Browser walkthrough of all 27 steps on the built site: every step lands on its
  own page, every spotlight resolves to a real target, chapter counts read
  4/6/6/7/2/2. Shots: `audit/shots-mg/tour-01..27.png`.

### Mobile check (added after the desktop pass)
On a 390 px phone the inline mascot overlapped the left edge of the card because
the header text column had no `min-width: 0`; the kicker row ("Minigames ·
MINIGAMES" plus six chapter pills) stretched the flex line past the card. Fixed
with `.apex-guide-head > div { flex: 1 1 auto; min-width: 0 }` and nowrap chapter
pills under 560 px. Verified at 390 × 844: card 370 px wide, 6 pills, zero
horizontal overflow (`audit/shots-mg/tour-mobile.png`).

---

## Pass 8 — Quick start: shorter, plainer, actually readable

The operator's note was blunt: *"definitely shorter and look way less like AI
text."* Both were true. 27 cards is a walkthrough nobody finishes, and the copy
read like a brochure ("the encyclopaedia… the single most useful page on the
site… ends the argument faster").

### Now 13 steps, ~60 words of copy total
| # | Page | Line |
| --- | --- | --- |
| 1 | `/` | Yo. I'm Brain Ball. — I'll walk you through the pages people actually use. |
| 2 | `/search` | Search finds everything. Ctrl K. Typos are fine. |
| 3 | `/wiki` | Wiki is the stat sheet. |
| 4 | a unit page | Every unit has a page. Check it before you trade. |
| 5 | `/wiki/compare` | Or put two side by side. |
| 6 | `/values` | Values is the price tag. |
| 7 | a unit value page | Price, demand, scarcity. |
| 8 | `/values/calculator` | Check the trade first. |
| 9 | `/values/afford` | Got a budget? |
| 10 | `/minigames` | Five games, one a day. They pay tips. |
| 11 | `/achievements` | Trophies unlock extras. |
| 12 | `/theme-editor` | Repaint the site. |
| 13 | `/` | I stay in the corner. Report Bug next to me. |

Dropped as filler (still reachable, just not worth a card): home hero, home
trade calculator, the two unit-search pages, the two rarity grids, artifacts, all
four individual minigames, the Rewards Shop tab.

### De-brochuring the card
- Killed the grey `QUICK START` chip, the `CHAPTER · KICKER` all-caps double
  label, the bold second paragraph ("Next moves you to the next page
  automatically") and the printed raw path (`/values/units/Normie/ball`). The
  kicker is now just the chapter.
- Three progress indicators (dot row, chapter tablist, `n / 27`) became **one**
  pip row. Chapter pills stay (still useful for jumping) but only render when
  there are more than three chapters.
- Buttons: `Next →` / `← Back` / `Finish Tour ✓` → `Next` / `Back` / `Done`.
- Card chrome: 1.5 px accent border + 28 px glow → 1 px neutral border, moderate
  shadow, tighter padding, plain pips. The floating Brain Ball + tail stays.

### Two real bugs found while checking it
- **The tour never scrolled.** Lazy routes paint their target long after mount,
  and the only scroll call was in an effect that returned before the target
  existed, so on tall pages the spotlight landed on a section 900 px below the
  fold. Now `scrollToTarget` runs after `waitForTarget` resolves (and re-parks
  once at 320/900 ms if the target is still off-screen).
- **Tall sections got a viewport-sized ring.** The ring is now clamped to 56% of
  the viewport height, so a whole tier grid or the minigame grid reads as "this
  surface starts here" instead of dimming half the screen.
- Passive scrolling was also a quiet hole: Lenis owns the scroll on this site, so
  the pane now drives `__apexLenis.scrollTo` when present and `window.scrollTo`
  otherwise, and re-measures as it goes.

### Verification
- `npx oxlint` → **0 errors, 125 warnings** · `npx vitest run` → **72 files /
  561 tests** (tour test now asserts ≤14 steps, coverage of the ten key routes
  plus both unit pages, and ≤40 char titles / ≤110 char bodies).
- `npm run build` → 821 routes. Full 13-step browser walkthrough at 1280 × 880
  and 390 × 844: every step navigates, every ring resolves to a real target, no
  horizontal overflow. Shots: `audit/shots-mg/tour-short-*.png`,
  `tour-end-help.png`, `tour-mobile.png`.

---

## Pass 9 — assistant removed, Wukong colour fixed

- **Brain Ball assistant deleted.** `components/BrainBallAssistant.{jsx,css}`
  removed, unmounted from `App.jsx`, the tour's last step now points only at the
  Report Bug pill ("Something broken?"), the dead `.bba-avatar` selector is gone
  from `PageShell.css`, and the stale comments in `PageLessons.jsx` were fixed.
  Nothing else imported it; 561 tests still pass.
- **Wukong hero art.** The supplied render (`uploads/Wukong.png`, 737×766) was
  already the source for `provided/wukongball.png` — but the hero's
  `hero-desktop/wukongball.webp` was a **greyscale** copy, so on screens ≥761 px
  the rotating deck showed a black-and-white Wukong. Regenerated from the
  supplied PNG (436×572, quality 92, full colour) and re-exported
  `ambient/wukongball.webp` from the same source.
- Verification: oxlint 0 errors / 124 warnings, vitest 72 files / 561 tests,
  build 821 routes; browser check confirms no assistant node on any page and the
  tour's final step resolving to `[data-tutorial-target="bug-report-btn"]`.

---

## Pass 10 — user review of 130 suggestions (partial implementation)

- Saved the user's future-only choices (#14 and #21) and factual corrections in `/home/user/SUGGESTION-DECISIONS.md`; marked the prohibited #54 in the original list. #47's answer was unclear.
- Top navigation's Minigames & Awards submenu now has only All Minigames and Achievements; individual game pages remain available.
- Added `/values/ratio` with a two-way converter, a team-only publish form and an authenticated Worker endpoint using the shared KV. No ratio is invented; it displays 'not set' until a team member publishes one. This requires deploying the Worker as well as the site.
- Gateway bot: existing `/value` and `/wiki` retained; `/price`, `/demand`, `/scarcity` aliases, `/afford`, `/purge` and `/slowmode` added. Mod actions check permissions and attempt to log through the existing log channel. `/afford` currently returns the first 10 results and links to the website, not paginated results. Discord deployment/registration still required.
- Added initial shared motion tokens/reduced-motion values and a tablet/long-text guard for a few shared elements. These are not a complete site-wide motion or overflow audit.
- Hero already preloads its next image; no duplicate preloader was added.
- Validation: oxlint 0 errors (124 existing warnings); full site suite 72 files / 561 tests before the added ratio test; targeted Worker suite 19/19 including ratio auth; Gateway suite 33/33. A second full suite was interrupted due to resource contention. A full production build was started but cancelled during social card generation; do not claim a full production build passed.
- Not completed: confirmed-trade submission/review, comprehensive dead-code audit, full motion and tablet pass, global Coolicons migration, global compact-number conversion, tooltips consolidation, the three requested full redesigns, full afford pagination and exhaustive QA. Do not describe these as done.
- Follow-up: `npm run build:spa-only` passed (this is not the full production/prerender build).

## Pass 11 — continued approved work

- **Completed-trade reports:** calculator now has an explicit opt-in checkbox for a trade the player says was completed; both sides are required and offers are never automatically submitted. Worker stores each report under a separate KV key and restricts listing/review to authenticated team members. Values editors can load reports, open them in the calculator, and mark reviewed/dismissed/reopened. It is explicitly labelled player-reported, not independently verified; no automatic price changes. Includes bounded payloads and basic rate limiting. Backend deployment required.
- `/afford` bot results now paginate using Discord buttons. Gateway test suite: 34/34. Bot still needs deployment and command registration.
- Redesigned **Wiki and Values hubs** with new reference/trading headers, clearer paths and responsive cards, and reworked the Theme Editor workspace into a horizontal-section layout with an updated toolbar and preview. Existing editing functionality retained. This is a redesign of the hubs and editor layout, not a verified complete redesign of every Wiki/Values subpage.
- Replaced several exact/grouped presentation call sites with compact formatting and removed misleading 'exact' labels. The numeric values themselves are not changed. General formatter retains exact-output support for non-UI uses.
- Removed 32 proven unused imports while preserving module side effects; lint now reports 90 warnings and 0 errors. This does not establish that every unused declaration or unreachable module has been removed.
- Full frontend tests: 73 files, 565 tests pass. Targeted Worker tests include authorization, validation and review of completed-trade reports. Browser checked the Wiki hub, Values hub and Theme Editor desktop layouts from the SPA build, but the Vite server repeatedly stalled and the multi-page walkthrough timed out; no claim of thorough mobile or interaction QA.
- Still incomplete: a truly exhaustive dead-code sweep; replacement of all remaining emoji/ad-hoc SVG icons with Coolicons; a site-wide motion/tablet/overflow audit; full tooltip consolidation; and a full visual redesign of every Wiki/Values subpage. #47 remains undecided. Price history (#14) and tier averages (#21) remain future-only.
- Final check: `npx vite build --emptyOutDir false` passed on the current source. The full production build was stopped during social-card generation after repeated timeouts, so prerender and dataset generation were not verified in this pass.

## Pass 12 — completion and verification

- Removed unreachable JS/JSX modules identified by the static source dependency graph, and tests that exercised only deleted modules. Dynamic/asset usage cannot be proven exhaustively by a static graph. Preserved the live Worker webhook implementation and its tests.
- Applied CoolIcon rendering to shared controls and emoji text, added IconText tests, migrated transition durations to shared motion variables, implemented reduced-motion support and a shared title-tooltip presentation, and added responsive Wiki/Values catalog styling. Existing numeric formatter still supports exact values for inputs and non-display uses; display call sites were updated for compact notation where audited.
- Added `/values/ratio` to the route manifest, so it gets a prerendered direct-link page and social card. The Wiki/Values hubs and theme editor were restructured; other catalog pages receive shared section styling rather than individually rebuilt page structures.
- Full production pipeline passed with `APEX_CARDS_ONLY_MISSING=1 npm run build`: KV bake, social-card completeness check, Vite, 822 prerendered pages, and wiki API dataset (321 units, 49 items). Existing cards were reused; the normal build retains full regeneration behavior. Vite reports a large-chunk warning and an ineffective dynamic import warning.
- Site tests: 72 files / 562 tests passed with `npx vitest run --maxWorkers=2`. Gateway tests: 34/34. Lint: 0 errors, 45 warnings.
- Browser checks: six routes at 390px had no page errors or horizontal overflow; at 820px the Wiki hub, Wiki list and Values hub passed those checks. On the 820px Wiki page, reduced-motion mode reported zero-second transitions and the shared tooltip opened and closed. In the calculator, a populated completed-trade report required explicit confirmation and sent the expected payload to a mocked endpoint; success feedback appeared with no page errors. These checks are representative, not an exhaustive audit of every page, icon, value or interaction.
- Worker and gateway code require deployment with the operator's credentials; Discord commands require registration. No remote push was performed. Editor-controlled ratio remains unset until an editor publishes one. Reports are user assertions, not independently verified trades.
- #14 and #21 remain deferred, #54 remains prohibited, and #47 remains undecided. Earlier pass notes describe the state at those times; this entry supersedes their obsolete test/build/pagination status.

## Pass 13 — broader dead-code audit

- Audited unused exports using Knip, Babel binding/reference analysis and repository-wide text searches, rather than equating unused exports with dead declarations. Removed 40 unreferenced exported declarations inside live modules, additional unused imports and private declarations, two unmounted components, an admin leaderboard that became unreachable, the unused computed rarity index and artwork count, and an unused Gateway safety helper. Retained functions/constants that are used within their own module, externally, or potentially by dynamic entry points.
- Removed 12 stylesheets with no imports (including the orphaned OverpayPills stylesheet); preserved the offline banner's active styles. Searched stylesheet references before removal. Dynamic assets and broad selector deletion were treated conservatively: absence of a literal reference is not proof that an asset or selector is unused.
- Checked the separate Gateway project with Knip too. Its dynamically loaded `@badwords/languages` package is a false positive and was retained, as were Worker, service-worker, script and bot entry points that the default main-site analysis does not recognize.
- Verification: 72 site test files / 562 tests passed; Gateway 34/34 passed; lint 0 errors / 44 warnings; static source-graph scan 0 unreachable JS/JSX modules. Full production pipeline passed using existing social cards (`APEX_CARDS_ONLY_MISSING=1`), with 822 prerendered routes. Browser checked the populated trade report with a mocked submission and the 820px reduced-motion tooltip, without page errors.
- Static analysis and tests cannot prove the absence of all dead code, particularly dynamic references, assets, CSS selectors, alternate deployments or untested behavior. Kept uncertain items rather than risking working features. No remote push was made.

## Pass 14 — updated hero artwork

- Replaced the Omega Knight hero slide with the new supplied red-and-black render, removing its white background while preserving the sword and transparency. Kept the older supplied unit icon separate from the hero replacement.
- Added Blizzard Ball as a new slide in the homepage hero rotation. The deck now has 38 slides. Both new renders retain their supplied colours and have optimized desktop WebP versions plus mobile PNG sources. Updated the hero-preview generation script so regenerating the desktop files preserves these two colour images.
- Verified Omega Knight at desktop and mobile widths and Blizzard Ball at desktop and mobile widths: the intended image loaded, with no page errors or horizontal overflow in these checks. Updated rotation tests; full site suite 72 files / 562 tests passed. Production build passed with existing social cards (822 routes); lint 0 errors / 44 warnings. No remote push performed.

## Pass 15 — restore hero theme tint

- Corrected Pass 14's colour-preservation override: Omega Knight and Blizzard Ball now use the same grayscale, accent-tint and contrast-mask treatment as the other hero slides. The source images remain intact; the visual result follows the selected theme accent.
- Browser checks confirmed the tint and contrast masks are visible and their background tracks a changed accent colour for Omega Knight desktop and Blizzard Ball mobile, with the intended images loaded and no page errors. Added a regression check; targeted hero tests 8/8 passed. Production build passed with existing social cards (822 routes). No remote push performed.
