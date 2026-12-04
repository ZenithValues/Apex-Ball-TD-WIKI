# AdsTerra Advertising Configuration

Advertising is powered by **AdsTerra** with host-aware placements configured in `src/utils/ads.js` and rendered via `src/components/AdSlot.jsx`.

## Production (`apexballvalueswiki.github.io`)

| Placement | Format | Key / Container | Where Rendered |
|---|---|---|---|
| **Native Banner** | Async container (`container-e0c885251e9929836e281ac4ae518b0c`) | `e0c885251e9929836e281ac4ae518b0c` | Landing page, WIKI Hub, Values Hub |
| **Desktop Leaderboard** | `728×90` sandboxed iframe | `1dc2e19c430f34e5e1d924aeb166ae89` | Responsive banner slot (`>= 768px`) on Landing & Trade Calculator |
| **Mobile Banner** | `320×50` sandboxed iframe | `7b13c295ef63ac5deb4e243191de0df6` | Responsive banner slot (`< 768px`) on Landing & Trade Calculator |

## Test Realm (`zenithvalues.github.io`)

| Placement | Format | Key / Container | Script Source |
|---|---|---|---|
| **Native Banner** | Async container (`container-0197186d1e4aaf73127d83fa1af85879`, `fetchpriority="high"`, `data-cfasync="false"`) | `0197186d1e4aaf73127d83fa1af85879` | `https://bauval.org/21/0197186d1e4aaf73127d83fa1af85879` |
| **Desktop Leaderboard** | `728×90` sandboxed iframe (`data-cfasync="false"`) | `74afa53b161a84947d2a7ff89f4143da` | `https://bauval.org/22/74afa53b161a84947d2a7ff89f4143da` |
| **Mobile Banner** | `320×50` sandboxed iframe (`data-cfasync="false"`) | `98bab32ea9c468d489bf3976e833f07f` | `https://bauval.org/22/98bab32ea9c468d489bf3976e833f07f` |

## Safety & Gating Rules

1. **Host gate:** Only `apexballvalueswiki.github.io` and `zenithvalues.github.io` (`isAdsAllowedHost()`) serve ads, using each realm's dedicated placement keys. Local previews and unknown hosts fail closed.
2. **Always-on default:** Ads render automatically on allowed public content routes when maintenance is clear (`VITE_ADS_ENABLED` defaults to enabled unless explicitly set to `'false'`).
3. **Excluded routes:** `/privacy`, `/terms`, `/cookies`, `/disclaimer`, `/about`, `/contact`, `/admin`, `/theme-editor`, and unknown 404 routes never render ads.
4. **Emergency kill switch:** Set `VITE_ADS_ENABLED=false` in GitHub Actions variables only if a higher-up directly requests ads be taken down.
5. **Optional host overrides:** Set `VITE_ADSTERRA_NATIVE_URL` / `VITE_ADSTERRA_BANNER_BASE` (production) or `VITE_ADSTERRA_TEST_NATIVE_URL` / `VITE_ADSTERRA_TEST_BANNER_BASE` (test realm) if custom invoke hosts change.
