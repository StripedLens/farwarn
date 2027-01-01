# Web Frontend Architecture Guide

> **Audience:** Contributors working on the Region Alerts Mission Control Web Command Center (`web/`).  
> **Golden Rule:** Author all client JavaScript in [`web/src/`](../web/src/) and design tokens in [`shared/design-tokens.json`](../shared/design-tokens.json), then rebuild with `npm run build:ui`. **Never hand-edit generated [`web/app.js`](../web/app.js), [`web/assets/`](../web/assets/), [`web/pipeline_explorer.html`](../web/pipeline_explorer.html), [`client/lib/design_tokens.g.dart`](../client/lib/design_tokens.g.dart), [`server/src/ui.js`](../server/src/ui.js), [`server/src/ui-fonts.js`](../server/src/ui-fonts.js), or the generated design-token block in [`web/style.css`](../web/style.css).**

---

## 1. Build & Inline Pipeline

The Web Command Center has zero runtime framework dependencies: it is written as native ES modules under `web/src/`, compiled by **esbuild** with ESM code splitting (`format: "esm"`, `splitting: true`, `chunkNames: "assets/[name]-[hash]"`), and inlined into the backend so both Cloudflare Workers and the standalone Node.js server serve the UI and its 17 lazy JavaScript chunks with zero external asset hops.

```text
shared/design-tokens.json
        │
        ▼  scripts/generate-tokens.mjs  (invoked by scripts/sync-ui.mjs: regenerates
        │                                CSS custom-property token block in web/style.css
        │                                and Dart constants in client/lib/design_tokens.g.dart)
web/src/main.js (+ 59 ES modules)
        │
        ▼  scripts/build-ui.mjs  (esbuild: format: "esm", splitting: true,
        │                         chunkNames: "assets/[name]-[hash]", target: ["es2022"],
        │                         minify: true, banner.js; sourcemaps opt-in via
        │                         DEBUG_SOURCEMAPS=1|true|yes, deletes stale
        │                         web/app.js.map & web/assets/*.js.map when disabled)
   web/app.js  +  20 lazy chunks in web/assets/*.js
        │
        ▼  scripts/sync-ui.mjs   (runs generate-tokens.mjs; runs build-ui.mjs; minifies
        │                         web/index.html via minifyHtml() and web/style.css via
        │                         esbuild.transform; syncs docs/pipeline_explorer.html ->
        │                         web/pipeline_explorer.html; inlines HTML, CSS, web/app.js,
        │                         20 web/assets/*.js chunks into UI_JS_CHUNKS, and
        │                         docs/pipeline_explorer.html + computes SHA-256 ETags;
        │                         also syncs web/fonts/*.woff2 -> server/src/ui-fonts.js)
 server/src/ui.js  (9 exports: HTML_PAGE, CSS_PAGE, JS_PAGE, UI_JS_CHUNKS,
                    PIPELINE_EXPLORER_PAGE, HTML_PAGE_ETAG, CSS_PAGE_ETAG,
                    JS_PAGE_ETAG, PIPELINE_EXPLORER_PAGE_ETAG)
```

### Build & Verification Commands

| Command | Script | What It Does |
| :--- | :--- | :--- |
| `npm run build:ui` | [`scripts/sync-ui.mjs`](../scripts/sync-ui.mjs) | Runs [`scripts/generate-tokens.mjs`](../scripts/generate-tokens.mjs) to regenerate the design-token block in [`web/style.css`](../web/style.css) and [`client/lib/design_tokens.g.dart`](../client/lib/design_tokens.g.dart) from [`shared/design-tokens.json`](../shared/design-tokens.json); runs [`scripts/build-ui.mjs`](../scripts/build-ui.mjs) to bundle and minify (`minify: true`, `target: ["es2022"]`) `web/src/main.js` with ESM code splitting (`format: "esm"`, `splitting: true`, `chunkNames: "assets/[name]-[hash]"`) into `web/app.js` plus 17 lazy chunks in `web/assets/` with a generated-file warning banner (`banner.js`)—sourcemap generation is disabled by default unless `DEBUG_SOURCEMAPS` is set to `1`, `true`, or `yes`, and stale `web/app.js.map` / `web/assets/*.js.map` files are automatically deleted when disabled—then minifies `web/index.html` via `minifyHtml()` (preserving `<script>`, `<style>`, `<pre>`, and `<textarea>` blocks verbatim), minifies `web/style.css` via `esbuild.transform`, copies [`docs/pipeline_explorer.html`](pipeline_explorer.html) to [`web/pipeline_explorer.html`](../web/pipeline_explorer.html), computes SHA-256 strong ETags, writes [`server/src/ui.js`](../server/src/ui.js) with 9 exports (`HTML_PAGE`, `CSS_PAGE`, `JS_PAGE`, `UI_JS_CHUNKS`, `PIPELINE_EXPLORER_PAGE`, `HTML_PAGE_ETAG`, `CSS_PAGE_ETAG`, `JS_PAGE_ETAG`, and `PIPELINE_EXPLORER_PAGE_ETAG`), and inlines `web/fonts/*.woff2` into [`server/src/ui-fonts.js`](../server/src/ui-fonts.js). |
| `npm run check:ui` | [`scripts/sync-ui.mjs`](../scripts/sync-ui.mjs) `--check` | Non-mutating parity check verifying that `web/style.css` tokens, `client/lib/design_tokens.g.dart`, `web/app.js`, `web/assets/*.js`, `web/pipeline_explorer.html`, `server/src/ui.js`, and `server/src/ui-fonts.js` are all in sync without modifying disk files. |
| `npm test` | [`scripts/run-tests.mjs`](../scripts/run-tests.mjs) | Runs all 62 Node.js test suites: 24 server/doc-sync/audit-script suites in `server/tests/` and all 38 Node-native frontend test suites in [`web/tests/`](../web/tests/). |
| `npm run verify` | [`scripts/verify.mjs`](../scripts/verify.mjs) | Non-mutating verification pipeline: Biome strict lint & format checks (`runBiomeChecks`) → non-mutating `scripts/sync-ui.mjs --check` → `audit-handlers.mjs` → `audit-dom-ids.mjs` → `audit-a11y-labels.mjs` → `audit-css.mjs` → [`audit-outbound-fetch.mjs`](../scripts/audit-outbound-fetch.mjs) → [`audit-workflow-timeouts.mjs`](../scripts/audit-workflow-timeouts.mjs) → `audit-api-docs.mjs` → `check-config.mjs --docs-only` → [`check-client-version.mjs`](../scripts/check-client-version.mjs) → repository hygiene & secret scan (`runHygieneAudit`) → GitHub ruleset template validation (`validateRulesetTemplates`) → [`scripts/run-tests.mjs`](../scripts/run-tests.mjs) (all 59 Node.js test suites) → optional local `graft/` graph rebuild on demand when `graft` CLI is installed (gitignored, not checked into git). |
| `npm run dev:web` | `npx serve web -p 3000` | Serves static `web/` assets locally during UI iteration. |
| `node scripts/audit-target-size.mjs` | [`scripts/audit-target-size.mjs`](../scripts/audit-target-size.mjs) | Runs in CI ([`.github/workflows/ci.yml`](../.github/workflows/ci.yml)) with Playwright and axe-core to enforce WCAG 2.2 SC 2.5.8 (`target-size`): verifies zero `target-size` violations across dark desktop views, dark modals, and light desktop views, asserts `>= 24x24` CSS pixel bounding boxes for shared control classes, and confirms populated search/address inputs do not overlap their clear buttons. |

> **Generated-file guards:** Both [`scripts/build-ui.mjs`](../scripts/build-ui.mjs) (`banner.js` on `web/app.js` and `web/assets/*.js`) and [`scripts/sync-ui.mjs`](../scripts/sync-ui.mjs) (header on `server/src/ui.js` and `server/src/ui-fonts.js`) emit plain JavaScript do-not-edit warning banners so sourcemaps and JSON-stringified inlining remain valid. Likewise, [`scripts/generate-tokens.mjs`](../scripts/generate-tokens.mjs) delimits the generated CSS custom-property block in [`web/style.css`](../web/style.css) with `/* BEGIN GENERATED DESIGN TOKENS ... */` and `/* END GENERATED DESIGN TOKENS */` — **do not hand-edit generated token blocks in `web/style.css`**; edit [`shared/design-tokens.json`](../shared/design-tokens.json) instead. Whenever you edit files in `shared/design-tokens.json`, `web/`, or `docs/pipeline_explorer.html`, run `npm run build:ui` and commit the regenerated outputs alongside your source changes.

---

## 2. Module Layout (`web/src/`, 59 ES Modules)

All frontend source code lives under [`web/src/`](../web/src/) organized by domain:

### Entry Point & Shared Constants (2 modules)

| Module | Responsibility |
| :--- | :--- |
| [`web/src/main.js`](../web/src/main.js) | Application entry point: imports eagerly loaded domain modules, exposes delegated action handlers on `window.*`, runs `initDiagnostics()`, defines and executes `bootstrapApp()` (starting with `initDomEventDelegation()`), and starts the visibility-aware footer clock interval. |
| [`web/src/constants.js`](../web/src/constants.js) | Global constants (`API_BASE`, `APP_VERSION`, `MAX_DIAGNOSTIC_LOGS`), `DROPDOWN_ALERT_CONFIG`, and `ALERT_TYPE_DEFINITIONS` (also aliased as `FEED_DEFINITIONS` and `ALERT_CATEGORIES`). |

### Core Primitives & Infrastructure (`web/src/core/`, 19 modules)

| Module | Responsibility |
| :--- | :--- |
| [`web/src/core/a11yControls.js`](../web/src/core/a11yControls.js) | Shared accessible UI control builders (`renderSwitchToggle`, `renderIconButton`) enforcing non-empty programmatic `aria-label` attributes and `aria-hidden="true"` on decorative glyphs and slider tracks. |
| [`web/src/core/alert_tiers.js`](../web/src/core/alert_tiers.js) | Shared operational alert tier taxonomy (`ALERT_TIERS`, `ALERT_TIER_ORDER`, `resolveAlertTier`, `getAlertTierInfo`) mapping CAP severities (`extreme`, `severe`, `moderate`, `minor`) to unified `Critical`, `Urgent`, `Standard`, and `Notice` labels across sidebar cards, detail modals, delivery history, and settings. |
| [`web/src/core/state.js`](../web/src/core/state.js) | Central plain-object reactive `state` store (auth token/user, facilities, groups, alerts, map instance, layer groups, flight/radar state, dock mode) and `getDefaultLayerDockMode()`. |
| [`web/src/core/api.js`](../web/src/core/api.js) | Centralized HTTP client: `ApiError`, `parseErrorResponse`, `formatApiError`, and `apiRequest`. |
| [`web/src/core/delegation.js`](../web/src/core/delegation.js) | Document-level DOM event delegation (`initDomEventDelegation`) dispatching `data-click-action`, `data-change-action`, `data-input-action`, `data-submit-action`, `data-focus-action`, and `data-keydown-action` attributes with zero inline HTML event handlers. |
| [`web/src/core/theme.js`](../web/src/core/theme.js) | Dual-theme controller (`System`, `Dark`, `Light`) with `prefers-color-scheme: light` detection, `localStorage` persistence, and theme-change subscriptions for basemap synchronization. |
| [`web/src/core/icons.js`](../web/src/core/icons.js) | Shared monochrome inline SVG icon registry (`ICONS`, `renderIcon`, `hasIcon`, `getIconNames`) rendering `24x24` `currentColor` stroke icons with `aria-hidden="true"` across web chrome. |
| [`web/src/core/errorBanner.js`](../web/src/core/errorBanner.js) | Reusable dark-theme inline error UI (`renderInlineError`) with `block`, `tableRow`, and `compact` variants, Retry wiring, and automatic 401 Sign-In action. |
| [`web/src/core/formValidation.js`](../web/src/core/formValidation.js) | Shared WCAG 2.2 SC 3.3.1 / 3.3.3 form validation helper (`setFieldError`, `clearFieldError`, `clearFormErrors`, `renderErrorSummary`) managing `aria-invalid`, `aria-describedby` token merging, persistent inline errors, and focus movement. |
| [`web/src/core/dialogs.js`](../web/src/core/dialogs.js) | Accessible Promise-based shared dialogs (`showConfirmDialog`, `showPromptDialog`, `showCopyTextDialog`) backed by `#modal-shared-dialog`. |
| [`web/src/core/lazy.js`](../web/src/core/lazy.js) | Lazy ESM chunk loader with in-flight promise deduplication, recoverable error toasts, and dynamic import hooks for secondary tabs (`groups`, `facilities`, `users`, `history`, `health`, `settings_unified`) and optional map overlays (`flights`, `tropical`). |
| [`web/src/core/modal.js`](../web/src/core/modal.js) | Unified modal lifecycle controller (`openStack`, z-index stacking, `inert` background isolation via `setElementInert`/`setBackgroundInert`, focus trapping via `trapFocusInContainer`, opener focus restoration, scroll lock, Escape/backdrop dismissal), shared popover and menu controllers (`openPopover`, `openMenu`), and `#modal-import-progress` multi-step progress state machine. |
| [`web/src/core/nav.js`](../web/src/core/nav.js) | Tab activation (`activateTab`), URL deep-linking (`restoreUrlTab`), mobile map/alerts view switcher (`switchMobileMapView`), footer clock, Cloudflare quota telemetry polling, and global `window.fetch` auth/timing interceptor wiring. |
| [`web/src/core/polling.js`](../web/src/core/polling.js) | Shared visibility-aware interval controller (`createManagedInterval`) using a single `visibilitychange` listener, per-controller single-flight async guards, and stale catch-up on tab resume. |
| [`web/src/core/diagnostics.js`](../web/src/core/diagnostics.js) | In-app diagnostics terminal (`DIAGNOSTIC_LOGS`, `logDiagnostic`, filtering, copy/clear, global `error`/`unhandledrejection` listeners). |
| [`web/src/core/geocoder.js`](../web/src/core/geocoder.js) | Shared frontend geocoding client with parallel US Census + Photon lookups, rate-limited Nominatim fallback queue, `AbortSignal` cancellation, in-flight deduplication, and bounded LRU cache. |
| [`web/src/core/hazard_icons.js`](../web/src/core/hazard_icons.js) | Hazard line icons (`hazardIcon`) and the split of a feed category's alerts by hazard (`groupCategoryEvents`) used in Settings, with a general fallback for anything not yet listed. |
| [`web/src/core/theme-tokens.js`](../web/src/core/theme-tokens.js) | Shared CSS custom-property reader (`getCssToken`, `getThemeColor`, `clearTokenCache`) backed by `:root` design tokens with canonical `shared/design-tokens.json` fallbacks. |
| [`web/src/core/tropical_format.js`](../web/src/core/tropical_format.js) | Pure leaf formatting helpers (`getTropicalPctColor`, `parseTropicalDisturbanceProbabilities`) for NHC tropical disturbance probabilities and badges. |
| [`web/src/core/utils.js`](../web/src/core/utils.js) | HTML escaping (`escapeHtml`), toasts (`showToast`), dialog re-exports, Haversine distance, GeoJSON longitude wrapping/smoothing, time-window formatters, and group select helpers. |

### Authentication (`web/src/auth/`, 2 modules)

| Module | Responsibility |
| :--- | :--- |
| [`web/src/auth/auth.js`](../web/src/auth/auth.js) | Login modal, multi-provider Firebase OAuth, admin key / bearer token login, approval-gate lockout screen, `refreshFirebaseTokenIfPossible`, `handleAuthSessionExpired`, and startup `checkAuthAndLoad()`. |
| [`web/src/auth/interceptor.js`](../web/src/auth/interceptor.js) | Global same-origin `/api/*` HTTP 401 interceptor (`createAuthFetchWrapper`) with single-flight token refresh, at-most-once retry, localhost dev-key startup fallback handling, and response observer hook. |

### Alerts & Feed Diagnostics (`web/src/alerts/`, 3 modules)

| Module | Responsibility |
| :--- | :--- |
| [`web/src/alerts/alerts.js`](../web/src/alerts/alerts.js) | ETag-aware active alert polling (`loadActiveAlerts`), payload fingerprinting (`computeAlertsFingerprint`, `computeTropicalFingerprint`), keyed sidebar DOM reconciliation (`reconcileSidebarNodes`), feed status bar, raw feed inspector modal, alert detail modal, and SitRep copy/email workflows. |
| [`web/src/alerts/history.js`](../web/src/alerts/history.js) | Persistent 7-day Notification Delivery History view controller (`GET /api/notifications/history`), filter controls, expandable per-channel error details, and cursor pagination. |
| [`web/src/alerts/telemetry.js`](../web/src/alerts/telemetry.js) | Human-readable alert telemetry formatter (`INTERNAL_TELEMETRY_KEYS`, `TELEMETRY_LABELS`) for NWS, WPC, and Tsunami payload metadata. |

### Map & Spatial Layers (`web/src/map/`, 6 modules)

| Module | Responsibility |
| :--- | :--- |
| [`web/src/map/map.js`](../web/src/map/map.js) | Leaflet initialization, basemap switching, collapsible layer dock & split-action icon rail, mobile bottom-sheet dock (`#mobile-layer-sheet`), dock filter flyouts, Leaflet `popupPane` lifting onto `mapContainer`, dynamic popup clearance (`getMapPopupOptions`), overlay mutual exclusion (`dismissMapOverlays`), spotlight mask, and map settings saved per account in `localStorage` only (applied once sign-in is known by `applyAccountMapSettings`, no server reads or writes; optional layers stay off until then). |
| [`web/src/map/basemaps.js`](../web/src/map/basemaps.js) | Background maps: OpenFreeMap street and dark maps drawn by MapLibre (loaded only when a map first needs it), and USGS satellite and terrain pictures. Saved choices from older versions move to the nearest one. |
| [`web/src/map/facilities.js`](../web/src/map/facilities.js) | Facility loading, `O(F)` spatial hash grid clustering (`clusterFacilityItems`), signature-based incremental marker diffing (`facilityMarkerRegistry`, `renderFacilityMarkers`), cluster popups, and map top search bar. |
| [`web/src/map/on-demand-layers.js`](../web/src/map/on-demand-layers.js) | On-demand, map-only environmental overlay renderers for Ocean Buoys (`GET /api/map/buoys`), River Height Gauges (`GET /api/map/rivers`), Coastal Tides (`GET /api/map/tides`), and NASA FIRMS / VIIRS Thermal Hotspots (`GET /api/map/thermal-hotspots`). |
| [`web/src/map/polygons.js`](../web/src/map/polygons.js) | Hazard polygon rendering and diffing (`hazardPolygonRegistry`), multi-alert click intersection popups (`handleMapPointClick`, `findIntersectingMapItems`), and viewport-wide alert inspection. |
| [`web/src/map/resilience.js`](../web/src/map/resilience.js) | Map Resilience Status Bar, debounced tile error tracker (`createTileErrorTracker`), per-layer offline/retry reporting, and Leaflet CDN fallback banner (`reloadLeafletMapEngine`). |

### Radar, Tropical & Airspace Overlays (`web/src/radar/`, 6 modules)

| Module | Responsibility |
| :--- | :--- |
| [`web/src/radar/radar.js`](../web/src/radar/radar.js) | NOAA radar. Loads the newest picture, and on play adds older ones one at a time, newest first, to a loop that grows to an hour. The picture on screen stays until the next is ready. It's kept with its age for up to an hour when NOAA fails, then radar is shown as unavailable. |
| [`web/src/radar/radar-source.js`](../web/src/radar/radar-source.js) | Radar areas, picture times and addresses for the Weather Service's map server. One picture covers the whole view. |
| [`web/src/radar/radar-canvas.js`](../web/src/radar/radar-canvas.js) | Draws one radar picture at a time on a canvas, in a single draw, so nothing fades or blinks. |
| [`web/src/radar/tropical.js`](../web/src/radar/tropical.js) | Merged tropical cyclone tracks, forecast cones, NHC disturbance polygons (`tropicalLayerRegistry`), category styling, and real hurricane model tracks (`/api/storms/spaghetti`), refreshed every 30 minutes while a named storm is active. |
| [`web/src/radar/flights.js`](../web/src/radar/flights.js) | Live ADS-B flight tracking layer, memoized multi-chip/wildcard filter engine, emergency/military/altitude filters, canvas/marker rendering, and flight list panel. |
| [`web/src/radar/flight-usage.js`](../web/src/radar/flight-usage.js) | Wording for the flight source, its refresh rate and how long its free requests last. |

### Tornado Layers, History & Flood Zones (`web/src/tornado/`, 8 modules)

| Module | Responsibility |
| :--- | :--- |
| [`web/src/tornado/tornado.js`](../web/src/tornado/tornado.js) | Runs the live layers and the map's History. Nothing loads unless its layer is on and the map can be seen. |
| [`web/src/tornado/sources.js`](../web/src/tornado/sources.js) | Reads NOAA and Iowa State directly and turns each answer into plain items. Iowa State is asked one request at a time, with two more tries. |
| [`web/src/tornado/draw.js`](../web/src/tornado/draw.js) | Draws the items. Every kind has its own shape, line or label, never color alone, and past ones are dashed. At most 300 per layer, strongest first. |
| [`web/src/tornado/cards.js`](../web/src/tornado/cards.js) | The cards shown when something is tapped. |
| [`web/src/tornado/panel.js`](../web/src/tornado/panel.js) | The Live / History switch, each layer's options, legend and status in the Layers panel. |
| [`web/src/tornado/flood.js`](../web/src/tornado/flood.js) | FEMA flood zones from zoom 13: one picture of the view, and the zone at a tapped spot. |
| [`web/src/tornado/geometry.js`](../web/src/tornado/geometry.js) | Small distance and shape helpers, such as a path's width and whether a damage area follows it. |
| [`web/src/tornado/preferences.js`](../web/src/tornado/preferences.js) | Storm strength and default history range, saved in the browser. |

### Administration Consoles (`web/src/admin/`, 11 modules)

| Module | Responsibility |
| :--- | :--- |
| [`web/src/admin/settings_map.js`](../web/src/admin/settings_map.js) | Settings > Map data: storm and history defaults, the team's flight source, refresh rate, write-only key and usage, and credits. |
| [`web/src/admin/facilities.js`](../web/src/admin/facilities.js) | Facility CRUD, inline grid edit mode, address autofill, batch NWS zone enrichment (`#modal-import-progress`), zone detail modal, and CSV template/import/export. |
| [`web/src/admin/groups.js`](../web/src/admin/groups.js) | 20-level organizational group tree with each folder's locations nested beneath it (collapsed by default, `toggleGroupLocations`), drag-and-drop & touch reordering, accessible keyboard/single-pointer move dialog (`#modal-move-hierarchy` via `openMoveHierarchyModal`), cycle prevention, staged batch save, and group silence controls. |
| [`web/src/admin/settings.js`](../web/src/admin/settings.js) | System config fetch (`fetchSystemConfig`), auth access policy (`loadAuthPolicyConfig`, `saveAuthPolicyFromDirectory`, `toggleDomainFieldVisibility`), backup export modal (`#modal-export-settings`), and live emergency drills (`triggerEmergencyDrill`). |
| [`web/src/admin/settings_alerts.js`](../web/src/admin/settings_alerts.js) | Unified Settings Screen 1 (Alerts — User): sub-pages for Alert types (presets, search, endpoints, then sub-categories, hazards and alerts), Levels & sounds with Web Audio previews, Quiet hours & snooze, and All-clear. |
| [`web/src/admin/settings_contacts.js`](../web/src/admin/settings_contacts.js) | Unified Settings Screen 2 (Dispatch — User): Connected App & local OS channels, registered devices table, Monitored Places rollup, and optional Email/Telegram/WhatsApp/Signal targets. |
| [`web/src/admin/health.js`](../web/src/admin/health.js) | Administrator Health page (`GET /api/admin/health`), refreshed every minute while open: the delivery answer, problems, people, check marks, totals by period, and limits. Its charts are plain HTML that can be read by pointer, touch, arrow keys or table. |
| [`web/src/admin/settings_diagnostics.js`](../web/src/admin/settings_diagnostics.js) | Shared inline Passed / Failed / Testing diagnostic status strip and timestamp helpers (`formatCheckedAgo`, `renderTestDiagnosticStrip`) for 4-Screen Settings cards. |
| [`web/src/admin/settings_dispatchers.js`](../web/src/admin/settings_dispatchers.js) | Unified Settings Screen 4 (Dispatchers — Admin-only): FCM v1 core status, optional Email/Telegram/WhatsApp/Signal gateway credentials with write-only secret badges, and simulated alert drills. |
| [`web/src/admin/settings_feeds.js`](../web/src/admin/settings_feeds.js) | Unified Settings Screen 3 (Feed Endpoints — Admin-only): manages strictly the 10 cron-ingested alerting feeds with live endpoint health tests (excluding the 5 map-only layers: `rivers`, `ndbc`, `tides`, `iem`, `thermalHotspots`). |
| [`web/src/admin/settings_unified.js`](../web/src/admin/settings_unified.js) | Unified 4-Screen Settings orchestrator (sections, their sub-pages in `SUB_PAGES`, unsaved changes, and keeping focus and scroll position on redraw) coordinating Alerts (`/api/me/alerts`), Dispatch (`/api/me/contacts`), Feed Endpoints (`/api/admin/feeds`), and Dispatchers (`/api/admin/dispatchers`). |
| [`web/src/admin/users.js`](../web/src/admin/users.js) | Admin user directory, pending user approval/role updates, disable/delete actions, and invite code creation/revocation. |

---

## 3. Application Bootstrap & Event Delegation

### Startup Flow (`bootstrapApp()`)

In [`web/src/main.js`](../web/src/main.js) (`bootstrapApp()`):

1. `initDiagnostics()` runs immediately at module evaluation to capture early runtime errors and console diagnostics.
2. `bootstrapApp()` executes on `DOMContentLoaded` (or immediately if `document.readyState !== "loading"`):
   - `initDomEventDelegation()` — attaches document-level delegated listeners (`click`, `change`, `input`, `submit`, `focusin`, `keydown`) in [`web/src/core/delegation.js`](../web/src/core/delegation.js) for all `data-*-action` UI controls.
   - `initNav()` — binds top-bar tab navigation, mobile view toggles, and modal controller initialization.
   - `initMap()` — mounts Leaflet (or renders the resilience fallback banner if Leaflet CDN failed), initializes base layers, and renders the layer dock / mobile layer sheet.
   - `await checkAuthAndLoad()` — resolves `/api/auth/config` and `/api/me` (with localhost dev-key fallback), loads facilities/config/alerts, and starts visibility-aware polling.
   - `restoreUrlTab()` — applies URL query/hash tab deep links (`?tab=...`).
3. A `createManagedInterval(updateFooterClock, 1000, { runImmediatelyOnResume: true })` controller drives the live footer UTC/local clock and automatically pauses when the browser tab is hidden.

### Delegated Event Wiring (`initDomEventDelegation()`)

[`web/index.html`](../web/index.html) and dynamically rendered HTML fragments (such as dock popovers, map popups, and table action buttons) contain zero inline HTML event attributes; instead, interactive elements declare declarative `data-click-action`, `data-change-action`, `data-input-action`, `data-submit-action`, `data-focus-action`, or `data-keydown-action` attributes (plus optional `data-action-arg` / `data-action-arg2` / `data-stop-propagation="true"`). `initDomEventDelegation()` in [`web/src/core/delegation.js`](../web/src/core/delegation.js) (invoked first inside `bootstrapApp()` in [`web/src/main.js`](../web/src/main.js)) dispatches these actions to registered `window.*` functions or lazy-loaded tab modules via [`web/src/core/lazy.js`](../web/src/core/lazy.js).

When adding or removing a delegated UI action in HTML or template strings:
1. Export the handler function from its domain module under `web/src/`.
2. Bind `window.<fnName> = <fnName>;` in [`web/src/main.js`](../web/src/main.js) (for eagerly loaded actions) or register it in the lazy chunk loader ([`web/src/core/lazy.js`](../web/src/core/lazy.js)) when the action belongs to a code-split tab/overlay, and remove obsolete `window.*` assignments when an action is retired.
3. Run `npm run verify` — [`scripts/audit-handlers.mjs`](../scripts/audit-handlers.mjs) validates both missing delegated action handlers (in `web/src/` and `web/app.js`) and dead bridges via `unusedInMain` (failing verification if `web/src/main.js` contains unreferenced `window.*` assignments), while [`scripts/audit-dom-ids.mjs`](../scripts/audit-dom-ids.mjs) verifies DOM element IDs stay wired with zero broken references.

---

## 4. Shared Primitives & Auth Contracts

Contributors adding new API calls, panels, modals, or admin actions should reuse these shared primitives rather than calling raw `fetch()`, `window.confirm()`, or ad-hoc DOM manipulation.

### 4.1 Centralized HTTP Client (`web/src/core/api.js`)

- **`apiRequest(path, options)`**:
  - Prepends `API_BASE` for relative paths and attaches `Authorization: Bearer ${state.authToken}` when `auth: true` (default).
  - Auto-serializes plain object `body` payloads to JSON and sets `Content-Type: application/json` (leaving `FormData`, `Blob`, and `URLSearchParams` untouched).
  - Supports `responseType: "json" | "text" | "raw"` and handles `204 No Content` / empty bodies cleanly.
  - Supports `acceptedStatuses` (an array of HTTP status codes, e.g. `[304]`) so callers can inspect expected non-2xx responses without throwing `ApiError` or logging diagnostic errors.
  - Logs network and unaccepted non-2xx failures to `logDiagnostic("error", "API", ...)` unless `logErrors: false`, and throws a typed `ApiError`.
- **`ApiError`**: Structured error class exposing `status`, `code`, `endpoint`, `method`, `isNetworkError`, `isAuthError` (`status === 401`), `isPermissionError` (`status === 403`), and `details`.
- **`parseErrorResponse(res)`**: Extracts human-readable error messages and codes from JSON (`message`, `detail`, `error`) or plain-text/HTML bodies (stripping tags and capping length at 220 chars).
- **`formatApiError(err, fallback)`**: Produces operator-facing guidance for offline/network errors, expired sessions (`401`), permission denials (`403`), and generic HTTP status errors.

### 4.2 Inline Error Banners (`web/src/core/errorBanner.js`)

- **`renderInlineError(target, options)`**: Renders a sanitized dark-theme inline error with `role="alert"`, an optional disabled-while-running Retry button (`onRetry`), and an automatic **🔑 Sign In** button (`window.showLoginModal`) whenever `error.isAuthError || error.status === 401`.
  - `variant: "block"` — full error card for panels (`#alert-list`, `#groups-tree-container`, `#view-settings`).
  - `variant: "tableRow"` — `<tr class="api-inline-error-row"><td colspan="N">...` for admin tables.
  - `variant: "compact"` — inline single-line alert for status bars (`#feed-status-bar`).

### 4.3 Accessible Dialogs (`web/src/core/dialogs.js`)

Promise-based replacements for blocking browser `confirm()` / `prompt()` dialogs, all backed by the single `#modal-shared-dialog` overlay and managed through `openModal(..., { alwaysOnTop: true })` for focus trapping and Escape/backdrop dismissal:

- **`showConfirmDialog({ title, message, confirmLabel, cancelLabel, danger })`** → resolves to `true` (confirmed) or `false` (canceled/dismissed).
- **`showPromptDialog({ title, message, defaultValue, placeholder, confirmLabel, cancelLabel, validate })`** → runs optional inline `validate(rawVal)` before resolving to the entered string, or `null` on cancel/dismiss.
- **`showCopyTextDialog({ title, message, text, confirmLabel, cancelLabel })`** → read-only selectable textarea fallback when Clipboard API access is blocked, trying `navigator.clipboard.writeText` then `document.execCommand("copy")`.

### 4.4 Modal Lifecycle, Popover/Menu Controllers & Progress State Machine (`web/src/core/modal.js`)

- **Unified Stack Controller & `inert` Background Isolation**:
  - Tracks active overlays in `openStack` (`getOpenModalStack()`), computes deterministic layered `z-index` values (`BASE_MODAL_Z_INDEX = 9990`, step `10`; `alwaysOnTop` / `#modal-shared-dialog` at `>= 10050`), and locks `document.body` scroll while any modal is open.
  - `setElementInert(el, isInert)` and `setBackgroundInert(ownerId, isInert)` toggle both the DOM `inert` property and attribute on background landmarks and lower stacked modals whenever any modal or registered drawer owner is active, preventing keyboard or screen-reader escape behind the active surface.
  - `openModal(idOrEl, { closeOnEscape, closeOnBackdrop, onClose, alwaysOnTop, initialFocus, autoFocus })` records the triggering opener element, sets `aria-hidden="false"`, and moves focus into the modal.
  - `closeModal(idOrEl, { invokeOnClose, restoreFocus })` hides the overlay, restores focus to the opener (or next topmost open modal), and invokes `onClose`.
  - `initModalController()` binds single global `click` (backdrop) and `keydown` (`Escape` dismissal + `Tab`/`Shift+Tab` focus trap via `trapFocusInContainer`) listeners scoped strictly to the topmost visible modal.
- **Shared Popover & Menu Controllers (`openPopover`, `openMenu`)**:
  - `openPopover(idOrEl, { triggerEl, restoreFocusTarget, closeOnEscape, trapFocus, onClose, role, ariaModal, ariaLabel, initialFocus, autoFocus })` (paired with `closePopover` / `closeAllPopovers`) manages stacked popovers, `aria-expanded` / `aria-controls` attributes, optional `trapFocusInContainer` trapping, `Escape` dismissal, and opener focus restoration.
  - `openMenu(idOrEl, { triggerEl, itemSelector, onClose, autoFocus })` (paired with `closeMenu`) enforces single-active-menu exclusivity, sets `role="menu"` / `role="menuitem"` and `aria-haspopup="menu"` / `aria-expanded`, handles keyboard navigation and `Escape` dismissal, and restores focus to the trigger.
- **Shared Progress Modal (`#modal-import-progress`)**:
  - Used by both CSV import (`importCsv`) and batch zone enrichment (`enrichAllFacilitiesNow`) across four step keys (`upload`, `validate`, `enrich`, `commit`).
  - Lifecycle API: `openProgressModal()` (locks Escape/backdrop while running unless `dismissible: true`) → `setProgressStep(stepName, "pending" | "active" | "done" | "error", statusText, labelText)` & `updateProgressModal({ title, percent, stepText, subtext })` → `completeProgressModal()` or `failProgressModal()` (re-enables Escape/backdrop dismissal via `updateModalOptions`) → `closeProgressModal()`.

### 4.5 Global 401 Auth & Timing Interceptor (`web/src/auth/interceptor.js`)

Wired onto `window.fetch` at module load in [`web/src/core/nav.js`](../web/src/core/nav.js) via `createAuthFetchWrapper(window.fetch, { ... })`:

- **Eligibility (`shouldInterceptAuthRequest`)**: Intercepts only **same-origin `/api/*`** requests carrying an `Authorization` header, excluding `/api/auth/config` and already-retried requests (`__authRetried`).
- **Single-Flight Refresh & At-Most-Once Retry**: On HTTP `401`, if another concurrent request already rotated `state.authToken`, reuses that fresh token immediately; otherwise calls `refreshFirebaseTokenIfPossible()` once, clones/rebuilds the request headers with the new bearer token, and retries at most once.
- **Session Expiry & Localhost Dev-Key Fallback**: If refresh fails or the retry still returns `401`, marks the response with `__authRefreshAttempted = true` and invokes `handleAuthSessionExpired(...)`—except for localhost `/api/me` requests without `DEV_LOCAL_KEY`, allowing `checkAuthAndLoad()` to fall back cleanly to the local dev key without flashing the login modal.
- **Server-Timing Observer**: The `onResponse` hook parses `Server-Timing: ... dur=<ms>` headers on responses and updates footer runtime telemetry via `updateFooterTelemetry({ runtimeMs })`.

### 4.6 Design-Token Codegen (`shared/design-tokens.json`)

Shared visual tokens (dark/light palettes, overlays, typography, spacing, radii, shadows, z-index scale, and control sizes) are authored once in [`shared/design-tokens.json`](../shared/design-tokens.json):

- [`scripts/generate-tokens.mjs`](../scripts/generate-tokens.mjs) (run automatically by `npm run build:ui` / [`scripts/sync-ui.mjs`](../scripts/sync-ui.mjs)) writes the `:root`, `[data-theme="light"]`, `[data-theme="dark"]`, and `@media (prefers-color-scheme: light)` custom-property block inside [`web/style.css`](../web/style.css) (between `WEB_TOKENS_START` and `WEB_TOKENS_END`) as well as [`client/lib/design_tokens.g.dart`](../client/lib/design_tokens.g.dart).
- **Never hand-edit the generated token block in `web/style.css`:** edit `shared/design-tokens.json`, run `npm run build:ui`, and verify parity and WCAG 2.2 AA contrast with [`web/tests/design_tokens.test.js`](../web/tests/design_tokens.test.js).
- Client JavaScript reads CSS tokens at runtime via [`web/src/core/theme-tokens.js`](../web/src/core/theme-tokens.js) (`getCssToken`, `getThemeColor`, `clearTokenCache`).
- **Minimum Pointer Target Size (`controlSizes.minPointerTarget`)**: [`shared/design-tokens.json`](../shared/design-tokens.json) defines `controlSizes.minPointerTarget` as `24` (px) to satisfy WCAG 2.2 SC 2.5.8 (`target-size`), enforced in CI ([`.github/workflows/ci.yml`](../.github/workflows/ci.yml)) by [`scripts/audit-target-size.mjs`](../scripts/audit-target-size.mjs) using Playwright and axe-core across dark/light desktop views and modals.

### 4.7 Browser Target & CSP Allowlists (`scripts/build-ui.mjs`, `server/src/index.js`)

- **ES2022 Native ESM Target**: [`scripts/build-ui.mjs`](../scripts/build-ui.mjs) compiles `web/src/main.js` with `format: "esm"`, `splitting: true`, `chunkNames: "assets/[name]-[hash]"`, and `target: ["es2022"]`, requiring evergreen browsers with native ES module and ES2022 runtime support.
- **Strict CSP Allowlists (`SECURITY_HEADERS`)**: Defined in [`server/src/index.js`](../server/src/index.js) (`SECURITY_HEADERS["Content-Security-Policy"]`, with per-request script nonces added by `buildCspWithNonce()`):
  - `default-src 'self'`, `frame-ancestors 'none'`, `base-uri 'self'`, `form-action 'self'`.
  - `script-src`: `'self'`, `https://unpkg.com`, `https://www.gstatic.com`, `https://apis.google.com` (no `'unsafe-inline'` scripts and zero inline HTML event handlers).
  - `style-src`: `'self'`, `'unsafe-inline'`, `https://unpkg.com`.
  - `frame-src`: `'self'`, `https://*.firebaseapp.com`, `https://accounts.google.com`, `https://appleid.apple.com`, `https://login.microsoftonline.com`, `https://github.com`, `https://www.facebook.com`.
  - `connect-src`: `'self'`, Firebase/Google auth APIs (`*.firebaseio.com`, `identitytoolkit.googleapis.com`, `securetoken.googleapis.com`, `*.googleapis.com`), map data (`tiles.openfreemap.org`, `opengeo.ncep.noaa.gov`, `mapservices.weather.noaa.gov`, `services.dat.noaa.gov`, `www.ncei.noaa.gov`, `iem.weather.im`, `hazards.fema.gov`), geocoders (`nominatim.openstreetmap.org`, `geocoding.geo.census.gov`, `photon.komoot.io`), NWS (`api.weather.gov`), and Telegram (`api.telegram.org`).
  - `img-src`: `'self'`, `data:`, `blob:`, Google avatars, USGS map pictures, FEMA flood zones, NOAA radar and `unpkg.com`.
  - `font-src`: `'self'`, `data:`, `https://unpkg.com`.
  - Whenever you add a new direct browser `fetch()` origin in `web/src/`, update `SECURITY_HEADERS` in [`server/src/index.js`](../server/src/index.js) and keep [`server/tests/csp-connect-src.test.js`](../server/tests/csp-connect-src.test.js) green.

### 4.8 Keyboard Focus Trapping, Unsaved Edit Guards & Client Recovery Flows

- **Modal, Popover & Menu Keyboard Accessibility ([`web/src/core/modal.js`](../web/src/core/modal.js), [`web/src/admin/groups.js`](../web/src/admin/groups.js))**:
  - `initModalController()` registers a global `keydown` listener scoped strictly to `findTopmostVisibleModal()`. Pressing `Escape` dismisses the topmost modal when `canDismissModal(topModal, "escape")` allows it; `Tab` and `Shift+Tab` delegate to `trapFocusInContainer(container, event)` (wrapping between first and last focusable controls in `getFocusableElements(topModal)`, or calling `focusModalInitialElement(topModal)` when none exist); `setElementInert()` / `setBackgroundInert()` isolate background landmarks and lower modals; and `closeModal()` restores focus to the triggering element.
  - Non-modal overlays reuse `openPopover()` and `openMenu()` for consistent `aria-expanded` / `aria-controls` / `role="menu"` state, `Escape` dismissal, optional `trapFocusInContainer` trapping, and opener focus restoration.
  - In the Groups console ([`web/src/admin/groups.js`](../web/src/admin/groups.js)), `openMoveHierarchyModal(itemType, itemId, { triggerEl })` opens `#modal-move-hierarchy` as a WCAG keyboard and single-pointer alternative to drag-and-drop and touch reordering, focusing the visible menu trigger before opening so dismissal restores focus cleanly.
- **Unsaved Edit-Mode Navigation Guards ([`web/src/core/nav.js`](../web/src/core/nav.js))**:
  - `activateTab()` blocks tab switches with a warning toast while `state.isFacilityGridEditMode` or `state.isGroupEditMode` is active, and prompts via `showUnsavedSettingsDialog()` when leaving `#view-settings` with unsaved changes.
  - The `popstate` handler blocks browser Back/Forward transitions during active facility grid or group edit mode and restores the current `?tab=` history entry.
  - The `beforeunload` handler prevents accidental tab close/reload (`e.preventDefault()`) while `state.isFacilityGridEditMode || state.isGroupEditMode` is true.
- **Client Recovery Flows**:
  - **Leaflet CDN Reload ([`web/src/map/resilience.js`](../web/src/map/resilience.js))**: If Leaflet fails to load from CDN at startup, `initMap()` renders a resilience fallback banner with a one-click `reloadLeafletMapEngine()` retry, while `createTileErrorTracker()` surfaces degraded tile layers in the Map Resilience Status Bar.
  - **Radar ([`web/src/radar/radar.js`](../web/src/radar/radar.js))**: NOAA is the only source. If it fails, the last picture stays with its age for up to an hour, then the panel says radar is unavailable and offers a retry. A listed picture without any data is treated as missing, never as "no rain".
  - **Geocoder Cascade ([`web/src/core/geocoder.js`](../web/src/core/geocoder.js))**: Executes US Census and Photon lookups in parallel (with `AbortSignal` cancellation, in-flight deduplication, and bounded LRU caching) and falls back to a rate-limited Nominatim queue when primary geocoders fail or return no match.
  - **Copy Fallback Dialog ([`web/src/core/dialogs.js`](../web/src/core/dialogs.js))**: `showCopyTextDialog()` attempts `navigator.clipboard.writeText()`, falls back to `document.execCommand("copy")`, and opens a read-only selectable textarea in `#modal-shared-dialog` whenever clipboard APIs are blocked.

---

## 5. Shipped Rendering, Map Clustering & Mobile Dock Architecture

### 5.1 Spatial Hash Grid Clustering & Incremental Marker Diffing (`web/src/map/facilities.js`)

Facility pins scale smoothly without external clustering plugins:

- **Single-Pass Alert Indexing (`buildFacilityAlertsIndex`)**: Maps `facilityId -> activeAlerts[]` in `O(A)` once per render, skipping map-disabled alerts.
- **`O(F)` Pixel-Space Spatial Hash Grid (`clusterFacilityItems`)**: Projects each facility to Leaflet layer pixels (`latLngToLayerPoint`), hashes into grid cells of size `clusterPx` (`0` at zoom `>= 13`, otherwise `Math.max(24, state.facilityDotRadius * 3.2)`), and checks only the current cell plus its **8 neighboring cells** (9 cells total). Clusters maintain running average coordinates, re-bucket when their centroid crosses cell boundaries, and bubble up worst-case severity (`extreme` > `severe` > `moderate` > `degraded`/`clear`).
- **Signature-Based Layer Diffing (`facilityMarkerRegistry`, `renderFacilityMarkers`)**: Computes a stable key (`fac:<id>` or `cluster:<sortedIds>`) and visual signature per desired marker (including antimeridian `[-360, 0, 360]` world copies). Unchanged markers are left untouched in Leaflet; only added, removed, or visually changed markers are created/replaced/removed.

### 5.2 Payload Fingerprinting & Keyed Sidebar Reconciliation (`web/src/alerts/alerts.js`)

To avoid tearing down DOM nodes, losing scroll position, or causing flicker during 30–60s background polls:

- **ETag + Payload Fingerprinting**: `loadActiveAlerts()` sends `If-None-Match` (handling `304 Not Modified`) and compares `computeAlertsFingerprint(alerts)` and `computeTropicalFingerprint(storms)` against the previous render. Identical payloads short-circuit expensive map polygon and sidebar redraws.
- **Keyed DOM Reconciliation (`reconcileSidebarNodes`)**: Each sidebar card/header carries `data-card-key` and `data-card-sig`. On update, untracked and removed keys are detached, unchanged keys keep their exact DOM element reference (reordered in place via `insertBefore` only if position changed), and modified keys swap in a freshly rendered node via `replaceChild`.

### 5.3 Collapsible Layer Dock, Mobile Bottom-Sheet & Filter Flyouts (`web/src/map/map.js`)

- **Desktop Modes**: Supports an expanded panel dock and a compact **split-action icon rail** (`setLayerDockMode`, `toggleLayerDockMode`, persisted in `localStorage`).
- **Mobile Bottom-Sheet Dock (`#mobile-layer-sheet`)**: On mobile viewports (`isMobileViewport()`), the dock collapses behind `#btn-mobile-layer-launcher` and expands into an accessible bottom sheet (`role="region" aria-label="Map Layers"`) controlled by `toggleMobileLayerSheet(forceState)` with a drag-handle bar and close button.
- **Dock Filter Flyouts (`toggleDockFlyout`, `openAlertFiltersForProvider`, `hideFlyouts`)**:
  - 9 dedicated `.dock-flyout-popover` panels rendered by `renderLayerDock()`: `flyout-alert-filters`, `flyout-radar`, `flyout-tropical`, `flyout-facilities`, `flyout-thermalHotspots`, `flyout-rivers`, `flyout-tides`, `flyout-earthquakes`, and `flyout-tornado`.
  - Provider-scoped filter controls (`openAlertFiltersForProvider`) jump directly to and highlight provider sections inside `#flyout-alert-filters`, covering all active hazard feeds with search, master toggles, and settings-synced defaults.
- **Popup Stacking, Clearance & Overlay Mutual Exclusion (`popupPane`, `getMapPopupOptions`, `dismissMapOverlays`)**:
  - **Lifted `popupPane`**: During `initMap()`, Leaflet's `popupPane` is reparented from `.leaflet-map-pane` onto `mapContainer` so `.leaflet-popup-pane` (`z-index: 900`) paints above static `.leaflet-control` buttons (`800`) while tiles and markers (`400`) remain underneath controls. Its CSS `transform` stays synchronized with `mapPane` on `move`, `moveend`, `popupopen`, `zoomend`, and `viewreset` (and is temporarily hidden during `zoomanim`).
  - **Dynamic Popup Clearance (`getMapPopupOptions`)**: Computes `autoPanPaddingTopLeft`, `autoPanPaddingBottomRight`, and clamped `maxWidth` from live map chrome (desktop layer dock drawer/rail, `#map-top-search-wrapper`, `#map-overlay-top-bar`, `--map-right-controls-width`, and `--map-bottom-safe-clearance`) and reapplies them on `popupopen` so popups auto-pan clear of controls.
  - **Overlay Mutual Exclusion (`dismissMapOverlays`)**: Closes competing map overlays (`keepPopup`, `keepBasemap`, `keepRegionFrame`, `keepFlyouts`, `keepMobileSheet` flags) whenever a popup opens or another overlay takes focus.

---

## 6. Node-Native Frontend Testing (`web/tests/`)

Frontend logic is verified directly in **Node.js 26 (`node:test` + `node:assert/strict`)** with zero browser driver or third-party test-runner overhead. Tests import ES modules directly from `web/src/` using minimal in-memory DOM and Leaflet mocks.

| Test Suite | Coverage |
| :--- | :--- |
| [`web/tests/a11y_controls.test.js`](../web/tests/a11y_controls.test.js) | Shared accessible control helpers (`renderSwitchToggle`, `renderIconButton`), shared dialog label binding (`dialogs.js`), `.s4-qh-track` graphic role, and static accessibility label audit gate (`scripts/audit-a11y-labels.mjs`). |
| [`web/tests/admin_groups_tree.test.js`](../web/tests/admin_groups_tree.test.js) | Collapsible folder tree with nested locations, staged facility save diffing, group/user collapse toggles, and scaling regression checks in `web/src/admin/groups.js`. |
| [`web/tests/admin_users.test.js`](../web/tests/admin_users.test.js) | Multi-email invite parsing and inline feedback, inline role selectors, signed-in admin self-session lockouts, and in-flight busy states in `web/src/admin/users.js`. |
| [`web/tests/form_validation.test.js`](../web/tests/form_validation.test.js) | Shared `web/src/core/formValidation.js` ARIA helper and WCAG 2.2 inline error binding across login, invite, facility modal/grid, add-group, unified settings, and SitRep forms. |
| [`web/tests/api_request.test.js`](../web/tests/api_request.test.js) | Centralized `apiRequest` client: `acceptedStatuses` (`304`, `401`, `403`), default `ApiError` throwing and diagnostic logging, `auth`/`logErrors` flags, and custom headers in `web/src/core/api.js`. |
| [`web/tests/batch_zone_enrichment.test.js`](../web/tests/batch_zone_enrichment.test.js) | Batched `POST /api/zones/resolve` and atomic `POST /api/facilities` commits across `enrichAllFacilitiesNow`, `importCsv`, and `queueResolveFacilityZones` in `web/src/admin/facilities.js`. |
| [`web/tests/contrast_regression.test.js`](../web/tests/contrast_regression.test.js) | Headless browser WCAG 2.2 AA (>= 4.5:1) computed-contrast regression checks across Settings buttons, NHC advisory links, tropical genesis chips, map filter badges, and degraded facility cluster badges in light and dark themes. |
| [`web/tests/design_tokens.test.js`](../web/tests/design_tokens.test.js) | Cross-platform design token codegen parity (`shared/design-tokens.json` -> `web/style.css` & `client/lib/design_tokens.g.dart`), dual-theme WCAG 2.2 AA contrast checks, and `#view-settings` semantic CSS hygiene. |
| [`web/tests/theme.test.js`](../web/tests/theme.test.js) | Dual-theme controller (`System` / `Dark` / `Light`) `localStorage` persistence, `prefers-color-scheme: light` detection, and theme-synchronized default basemap selection with manual pin preservation. |
| [`web/tests/icons.test.js`](../web/tests/icons.test.js) | Shared monochrome SVG icon registry (`web/src/core/icons.js`) contract tests and regression checks verifying emoji-free web chrome across theme menu, SitRep menu, scope pills, Map Layers dock, feed status bar, Sign Out button, and Pipeline Explorer badges. |
| [`web/tests/incremental_render.test.js`](../web/tests/incremental_render.test.js) | Incremental Leaflet marker/polygon diffing, `O(F)` spatial hash grid clustering (`clusterFacilityItems`), payload fingerprinting (`computeAlertsFingerprint`), keyed sidebar reconciliation (`reconcileSidebarNodes`), and scaling benchmarks. |
| [`web/tests/layer_dock.test.js`](../web/tests/layer_dock.test.js) | Split-action icon rail, flyout master switches, provider filter jumps, map filter persistence, and mobile map click/sheet behavior. |
| [`web/tests/modal_controller.test.js`](../web/tests/modal_controller.test.js) | Unified `modal.js` stacking, z-index ordering, focus trapping, scroll lock, and markup invariants across all web modals. |
| [`web/tests/map_click_unified_popup.test.js`](../web/tests/map_click_unified_popup.test.js) | Centralized map click hit-testing across overlapping facilities, hazards, and flights, muted alert filtering, deduplication, unified tabbed popups, and `focusAlert` popup opening. |
| [`web/tests/map_pin_facility_modal.test.js`](../web/tests/map_pin_facility_modal.test.js) | Searched address pin and right-click map pin shortcuts into `#modal-facility`, coordinate/address prefill, NWS zone auto-resolution, and pin cleanup on save. |
| [`web/tests/map_resilience.test.js`](../web/tests/map_resilience.test.js) | Map Resilience Status Bar, debounced tile error tracker, radar retry controls, inline errors, and Leaflet CDN fallback banner. |
| [`web/tests/polling.test.js`](../web/tests/polling.test.js) | Visibility-aware `createManagedInterval` controller, single-flight async guards, resume catch-up, and hidden-tab timer audits. |
| [`web/tests/geocoder.test.js`](../web/tests/geocoder.test.js) | Shared `core/geocoder.js` concurrency, cancellation, LRU cache, Nominatim rate-limiting, and admin/map search integrations. |
| [`web/tests/flights_filter_cache.test.js`](../web/tests/flights_filter_cache.test.js) | Flight filtering memoization, precompiled wildcard matchers, and sorting in `web/src/radar/flights.js`. |
| [`web/tests/radar.test.js`](../web/tests/radar.test.js) | NOAA radar: which pictures are asked for, the order they load in, missing and old pictures, and what stays on screen meanwhile. |
| [`web/tests/tornado.test.js`](../web/tests/tornado.test.js) | Live and past tornado data from short copies of real answers, damage area rules, duplicates, history dates, cards, flood zones and flight estimates. |
| [`web/tests/health_page.test.js`](../web/tests/health_page.test.js) | Health page check marks, wording, the view before the first check, escaping, and administrator-only visibility. |
| [`web/tests/notification_history.test.js`](../web/tests/notification_history.test.js) | Notification Delivery History tab filter queries, status/channel/resolution rendering, expandable per-channel error details, pagination, and zero-acknowledgment guardrails in `web/src/alerts/history.js`. |
| [`web/tests/alert_telemetry_parity.test.js`](../web/tests/alert_telemetry_parity.test.js) | Unified alert telemetry parity: timezone-aware formatters, human-readable telemetry labels, collapsible Recent All-Clear Resolutions, modal verification/stale banners, SitRep exports, and compact map popups. |
| [`web/tests/settings_4screen.test.js`](../web/tests/settings_4screen.test.js) | Unified 4-Screen Settings rendering helpers (every alert and setting shown exactly once, hazard grouping and fallbacks, search, sub-pages keeping unsaved edits, `Disabled by admin` rows, write-only secret badges). |
| [`web/tests/delegated_handlers_xss.test.js`](../web/tests/delegated_handlers_xss.test.js) | Delegated event handlers and XSS regression tests for popup/sidebar/tree/layer-dock renderers. |
| [`web/tests/facilities_api.test.js`](../web/tests/facilities_api.test.js) | Admin facilities API migration tests (`apiRequest`). |
| [`web/tests/facilities_grid_perf.test.js`](../web/tests/facilities_grid_perf.test.js) | Indexed `resolveFacilityGroup` lookup parity & cache invalidation, lazy Grid Edit `.fac-grid-group` select hydration on `focusin`/`mousedown`/`keydown`, and `Map`-indexed `saveFacilityGridChanges` payload parity. |
| [`web/tests/feed_diagnostics_recovery.test.js`](../web/tests/feed_diagnostics_recovery.test.js) | Admin-only `Force Poll Now` and `Feed Settings` visibility in `#modal-feed-diagnostics`, in-flight button disabling, HTTP 429 `retryAfter` feedback, Settings Feeds navigation, and `Force Poll All Feeds` handler. |
| [`web/tests/legacy_settings_payload.test.js`](../web/tests/legacy_settings_payload.test.js) | Regression guards ensuring removed legacy settings markup/comments never return to `server/src/ui.js`, HTML minification preserves whitespace-sensitive tags, and active `web/src/admin/settings.js` helpers remain functional. |
| [`web/tests/on_demand_map_layers.test.js`](../web/tests/on_demand_map_layers.test.js) | On-demand map layer renderers (`buoys`, `rivers`, `thermalHotspots`), viewport `bbox` formatting, `zoomRequired` guidance, resilience errors, debounced refresh, request deduplication, and provider filter key parity. |
| [`web/tests/sitrep.test.js`](../web/tests/sitrep.test.js) | Compact SitRep split action dropdown (`aria-expanded`, outside-click/Escape dismissal, admin-only guidance), shared plaintext formatter parity, clipboard fallback dialog, and `#modal-sitrep` email dispatch. |
| [`web/tests/alert_overlap_fast_reject.test.js`](../web/tests/alert_overlap_fast_reject.test.js) | Precomputed alert bounding-box fast-reject and slider frame coalescing tests. |
| [`web/tests/sidebar_triage_modal_telemetry.test.js`](../web/tests/sidebar_triage_modal_telemetry.test.js) | Sidebar triage controls and modal telemetry formatting tests. |
| [`web/tests/spotlight_canvas.test.js`](../web/tests/spotlight_canvas.test.js) | Persistent spotlight canvas layer rendering and culling tests. |
| [`web/tests/tropical_format.test.js`](../web/tests/tropical_format.test.js) | Tropical disturbance probability and badge formatting tests. |
| [`web/tests/viewport_alerts_render.test.js`](../web/tests/viewport_alerts_render.test.js) | Debounced viewport alert rendering, `geometryBBoxCache` reuse, incremental `viewportAlertRegistry` layer diffing, and antimeridian world-copy tests. |
| [`web/tests/semantic_controls.test.js`](../web/tests/semantic_controls.test.js) | Static WCAG 2.2 accessibility guardrails forbidding clickable `<div>`, `<span>`, and `<tr>` controls, enforcing unnested `.alert-card` focus buttons, and verifying Pipeline Explorer SVG node keyboard semantics. |

Run a single suite directly with `node --test web/tests/incremental_render.test.js`, or run the entire repository suite with `npm test` / `npm run verify`.

---

## Related Documentation

- [`web/README.md`](../web/README.md) — Quick edit-and-build cheat sheet for `web/`
- [`docs/SYSTEM_SPECIFICATION.md`](SYSTEM_SPECIFICATION.md) — Full platform specification, schemas, and Command Map overview
- [`docs/ALERT_PIPELINE_REFERENCE.md`](ALERT_PIPELINE_REFERENCE.md) — Backend 8-stage alert ingestion, classification, and dispatch pipeline
