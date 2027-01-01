# Changelog

All notable changes to **Region Alerts Mission Control** are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).
See [Operations & Deployment Guide — Versioning Policy](docs/OPERATIONS_AND_DEPLOYMENT.md#versioning-policy--release-history) for component version ownership across `version.json`, `package.json`, `server/package.json`, `client/pubspec.yaml`, and `mcp/server.mjs`.

## [Unreleased]

Current inventory, checked by `server/tests/doc-sync.test.js`: 25 `scripts/*.mjs` utilities, 62 Node.js test suites (24 in `server/tests/` and 38 in `web/tests/`), and 26 Flutter test files.

### Added
- Live tornado layers on the website and in the phone app: warnings and watches for the whole country, storms with rotation, spotter reports of the last 24 hours, surveyed paths of the last 7 days, and the Storm Prediction Center's tornado outlook. They start off. Storm rotation is a computer estimate from radar, not a warning.
- History on the map: past warnings, emergencies, watches, tornado paths with rating and width, damage areas and radar rotation, for 12 hours, 24 hours, a week or up to 31 chosen days since 1950.
- FEMA flood zones on the map when zoomed in, with a plain explanation when tapped. Not for insurance decisions.
- Settings > Map data (Map in the phone app): which storms to show, how far back History opens, credits, and for admins the flight source. FlyItalyADSB can replace adsb.lol with one free key for the team. The key stays on the server and is never shown again. Settings and the map show how many free requests are left.
- Turning the phone sideways keeps the map's position and loaded layers. Before, it started over.
- The phone app's map shows live flights when zoomed in. Tapping one shows the aircraft, altitude, speed and heading. Aircraft on the ground are left out, and positions disappear after two minutes without an update. The website keeps its flight search and filters.
- The phone app's map shows hurricanes with the official forecast, cone, winds and past path, areas where a storm may form, and real model tracks. Turning on model tracks also turns on the official forecast.
- The phone app's map can show every weather alert in view, not only those for your locations. Tapping one shows its full text.
- The phone app's radar can play the last hour. It starts as a still picture and loads the rest only when played.
- The phone app's map has new layers: weather radar, river gauges, ocean buoys, coastal tides and satellite fire hotspots. They start off, and the app remembers what you turn on. Weather warnings, heavy rain, wildfires and earthquakes can each be hidden on the map; notifications don't change.
- Those layers come straight from their public sources, not through FarWarn's server. They load only while the map can be seen: not on other tabs, under another page, or with the app in the background. The sources see the phone's internet address and the area on screen, but no account or saved locations.
- Hurricane model tracks on the website are real now. The server reads the National Hurricane Center's public model files every 30 minutes while a named storm is active (`server/src/feeds/storm-models.js`). Each line shows its model and run time, and runs older than 12 hours are hidden.
- The phone app's map groups locations whose pins would overlap and shows how many there are. Tapping a group zooms in, or lists the locations when they share a spot (`client/lib/utils/facility_clusters.dart`).
- People can name their devices on the website (Settings > Contacts, or "My devices" in the account menu) and in the phone app. The registered name stays visible underneath, and clearing the name brings it back. `PATCH /api/devices/:token` takes `name`, `enabled` or both.
- The phone app refreshes saved locations when opened, at most every 15 minutes, so changes made on the website arrive by themselves. If the server refuses the sign-in, the app renews it and tries once more before asking to sign in again.
- Location details in the phone app show the county, forecast zone and fire zone codes, the weather office and the radar station. The whole sheet now scrolls.
- Added unified `MonitoringReadiness` state model and docked `MapScreen` setup sheet in the Flutter client (`client/lib/models/monitoring_readiness.dart`, `client/lib/widgets/monitoring_setup_sheet.dart`, `client/test/monitoring_readiness_test.dart`, PR #110).
- Added grouped weekly Dependabot updates in `.github/dependabot.yml` for `npm` (`npm-minor-and-patch`), `pub` (`pub-minor-and-patch`), and `gradle` (`gradle-minor-and-patch`) alongside `github-actions` and `docker`.

### Changed
- Radar comes from the National Weather Service and covers only the US, Puerto Rico and Guam. It starts with the newest picture, adds older ones while playing, and never fades or blinks between them. A picture over an hour old is no longer shown.
- Background maps are now Street and Dark from OpenFreeMap, and Satellite and Terrain from USGS. Saved choices move to the nearest one.
- Flights come only from adsb.lol, at most every 30 seconds, unless the team adds a FlyItalyADSB key. Planes move smoothly between updates. Requests stop when the map can't be seen or nobody touches it for 10 minutes.
- The `main` branch on GitHub can't be deleted or rewritten, and takes only changes that passed the five required checks (`.github/rulesets/protect-main.json`).
- Snooze in the phone app works without quiet hours, on both settings pages, and shows when it ends and how long is left.
- Hurricane alerts go to locations within 200 miles of the storm, in the forecast cone or in the wind area, and say which. The old 500-mile circle is used only when the Hurricane Center's map files are missing or out of date. A location stays on alert until two advisories in a row leave it out.
- An air quality alert that ends and comes back within 3 hours isn't sent again unless the air got worse.
- Space weather alerts last until the time in the bulletin instead of always 4 hours, and extensions no longer send a second alert.
- An alert drill in the phone app asks first, and the app and website say which channels it reached.
- The phone app can edit the email domains allowed to register.
- The phone app's Layers button opens a half-height sheet with the map visible above it, or a panel beside the map on tablets and sideways phones.
- River gauges use the new USGS Water Data API on the website and in the app. The old service is planned to close on February 22, 2027.
- The phone app uses the separate `material_ui` package, because Flutter is retiring its built-in copy. This also removed 41 ignored analyzer warnings.
- The phone app's map library is updated (`flutter_map` 8) and keeps up to 100 MB of map pictures on the phone, which saves data.
- Alert levels have new colors on the website, in the phone app and in notifications: Urgent is yellow-orange, Standard is blue, Subtle is grey-green and Off is grey. Critical stays red. They are separate `level*` colors in `shared/design-tokens.json`.
- The phone app's account, devices, syncing and server settings are now one box, collapsed at first (`client/lib/widgets/account_sync_card.dart`).
- Map locations in the phone app join a group once they overlap by about a tenth, instead of when they get close.
- Reconciled pipeline documentation (`docs/ALERT_PIPELINE_REFERENCE.md`, `docs/SYSTEM_SPECIFICATION.md`, `docs/pipeline_explorer.html`, `server/src/pipeline-metadata.js`) and expanded `server/tests/doc-sync.test.js` doc-sync guards (PR #135).

### Removed
- RainViewer and Iowa State radar, adsb.fi, OpenSky, Flightradar24, and the Esri and direct OpenStreetMap background maps, whose terms don't clearly allow commercial use. Radar outside the US is gone with them.
- "Past tornado warnings" on the map. History replaces it.
- The website's made-up hurricane model lines. They were the official forecast moved by fixed amounts and labeled GFS, ECMWF and so on. ECMWF and ICON are left out, because the Hurricane Center's public files don't include them.
- The website no longer tries to get flights directly from adsb.fi and adsb.lol, which browsers block. They come from the server as before, without the wait.
- The phone app's push test buttons, and the links on its Alerts page that repeated the tabs above. The website keeps its push test.

### Fixed
- The phone app's map could hide location pins after a cold start until it was moved.
- The website and phone app no longer overwrite each other's settings. Both now send only what changed (`PATCH` on the four settings addresses), and the server combines it with what is saved. Changes made in the phone app while offline, contact methods included, wait and are sent later. Its Settings page shows whether changes are synced, syncing or waiting.
- Removing an event's "Off" level turns its alerts back on. Before, the event stayed off on the server.
- When one part of the website's settings can't be saved, the parts that did save stay saved, and Save sends only the rest.
- Tsunami warnings use the Tsunami Warning Centers' full bulletins. Before, the feed's own text rarely named an area, so locations in danger could be missed. Alerts now go to the forecast zones in the bulletin, follow later bulletins and cancellations, and notify again when a watch or advisory becomes a warning. Hawaii, Guam, American Samoa and Puerto Rico are tracked separately. When the Weather Service sends the same warning, only one notification goes out.
- The phone app says "Registered" only when the phone can get alerts. Otherwise it says why, shows a warning on the closed account box, and tries again by itself after 1 to 15 minutes.
- Turning a source off and on in the phone app keeps its alert levels. The switch is the same one the website uses, and the phone app also follows it for alerts it finds itself.
- Quiet hours and snooze also apply to alerts the phone app finds itself while open. Before, only the server followed them. Alerts allowed through quiet hours keep their level, and nothing repeats when quiet hours end. An alert that becomes more serious notifies again.
- Pausing notifications on a phone silences everything there, including critical alerts and messages already on their way.
- Opening the phone app no longer repeats an alert that arrived while it was in the background.
- Signing in no longer hangs after another request was cancelled.
- Changed expiry times, instructions, storm positions and cones now reach the website and app. Before, they could stay old until another alert changed.
- Notifications use the sound and vibration chosen for their alert level. The server and the phone app had different names for Android's notification channels.
- Locations without a state, forecast zone or county get weather alerts for their exact position. Before, a missing state was treated as South Carolina.
- Ended alerts are recorded as ended even when "alert ended" messages are off, so the same alert can be sent if it comes back.
- Fire hotspots from the server had a detection time that was hours off.
- Saving or syncing in the phone app's settings could put back an old sign-in after the app had renewed it, so syncing failed until the next renewal.
- A phone that refuses an administrator notice is remembered like one that refuses a weather alert. It was tried again with every notice.
- Asking for a page that doesn't exist without signing in now answers "not found" instead of a server error. Bots looking for other software set off "Website Errors" notices this way.
- The phone app no longer shows a second copy of a notification that Android already showed while the app was in the background. Alarms were not affected.

## [v2.127] - 2026-12-29

### Removed
- Removed the local news source and its settings, labels, tests and docs, in every kind of install. News alerts from the last check disappear without an "all clear" notice. The phone app no longer lists it from 2.127.0.

### Changed
- Alerts are no longer lost while someone has no working phone. When Google says a phone's registration is gone, FarWarn stops sending to it, tries it again once a day, and holds that person's alerts if nothing else delivered them. Once a phone connects, active alerts go out at the next check, followed by one silent message listing those that ended. Settings shows "Not receiving", History shows "Waiting for a phone", and the Health page counts waiting alerts (`server/src/dispatch/held-alerts.js`).
- Alerts are no longer sent to the built-in `alerts-all` and `alerts-user-*` topics, which the app never listened to. A custom topic still works.
- On Cloudflare, the 5-minute weather check can now run in a Durable Object (`WEATHER_CHECK`), which has a higher processing limit and never runs two checks at once. If the object doesn't answer, the Worker runs the check itself. Existing installs keep working as before until the new blocks from `server/wrangler.example.toml` are added to `server/wrangler.toml`.
- Merged 15 Stitch pull requests (#111-#125): failed phone and Signal sends are retried, admins get a silent notice when a feed goes down, marine alerts have a state-wide fallback, backup radar covers Alaska and Hawaii, admins can refresh all feeds on demand, the website loads less up front, and the website works better by keyboard and screen reader (labels, headings, focus, form errors, larger controls, and moving groups without dragging).
- A check makes about half as many web requests. Tsunami warnings, space weather and active storms are read at every check; storm, rainfall and tropical outlooks and wildfire areas every 15 minutes; FEMA declarations and air quality hourly. Up to 5 states share one weather request, and storm map files are fetched only when an advisory changes, at most 12 per check.
- A forced feed refresh is refused close to each 5-minute mark, so it cannot overlap the scheduled check and send an alert twice.
- Enforced WCAG 2.2 SC 2.5.8 minimum 24x24 CSS pixel pointer targets across all 7 shared web control classes (`.sitrep-split-toggle`, `.rail-split-action`, `.switch-toggle`, `.sidebar-search-clear`, desktop `.map-top-search-clear`, `.address-clear-btn`, and `.group-menu-btn`) with `--control-min-pointer-target` token, adjacent input padding clearance, coarse-pointer scaling, unit tests, and Playwright + axe-core CI regression checks (`scripts/audit-target-size.mjs`).
- Merged 56 maintenance pull requests (#54-#82, #84-#110): light and dark themes in the phone app, more sign-in providers for mobile, US region map controls, faster alert and location handling, clearer save and error feedback, stronger contrast, and updated docs and build checks.
- Node.js 26 is now the project's version (`.node-version`).
- Settings lists the alert endpoints at the top level again. Each opens to its sub-categories, then hazards, then single alerts with their levels. Tropical and flood alerts are now split by hazard too.
- The mobile sign-in page offers Google only for now. Microsoft, Apple, GitHub and Facebook are listed, disabled, under "Coming Soon".
- Removed the `pr-assets/` file path ruleset template, which made the daily ruleset check fail. GitHub documents that rule for private and internal repositories only. Pull requests adding files there are still rejected.

### Fixed
- The phone app checks its registration each time it is opened, at most once an hour, and gets a new one if Google had refused it. Before, this mostly happened on a full start.
- Alerts and "alert ended" messages no longer repeat every 5 minutes when Cloudflare's daily KV saves run out, and an alert that starts and ends in that time still gets its ending. The weather check object now keeps the sent lists in its own storage (`server/src/sent-lists.js`).
- The phone app no longer says "Up to date" when GitHub refuses to look up the newest version. FarWarn remembers the last good answer, and returns an error if there has never been one (`server/src/mobile-release.js`).
- Sources whose settings save only on/off keep their usual checking times. They were fetched at every check.

### Added
- A Health page for administrators: whether an alert would reach people right now, open and past problems, people and phones, every check of the last 24 hours, speed, messages, weather sources and limits. Processing time and cut-offs come from Cloudflare's records, replacing the estimated "CPU Time" in Diagnostics.
- `GET /api/health/status`, a public "ok" or "problem", and an hourly GitHub workflow (`health-watch.yml`) that uses it to notice when FarWarn has stopped completely.
- Administrators are told about problems with FarWarn itself, such as failed or missed checks, undelivered alerts, a rejected messaging key, a phone that stopped receiving, data that can't be saved, and Cloudflare allowances running out. Things that must always work are told right away; things that fail now and then wait until they look like a real problem. These replace the feed outage notices and use the standard level instead of the silent one. The full list is in `docs/OPERATIONS_AND_DEPLOYMENT.md`.
- Added shared accessible control helpers (`web/src/core/a11yControls.js`, `web/tests/a11y_controls.test.js`) and static accessibility label audit gate (`scripts/audit-a11y-labels.mjs` wired into `scripts/verify.mjs`), remediating unlabeled `.switch-toggle` checkboxes, form controls, icon-only buttons, shared dialog inputs, and `.s4-qh-track` graphic role across the Web Command Center.
- Added shared monochrome inline SVG icon registry (`web/src/core/icons.js`, `web/tests/icons.test.js`) replacing raw OS emojis across the Map Layers dock, mobile sheet, theme menu, SitRep email menu, feed scope pills, feed status bar, section headers, Sign Out button, and Pipeline Explorer node badges.

## [v2.126] - 2026-12-27

### Added
- `DESIGN.md`, a short guide to FarWarn's colors, type, spacing and grouping rules. `shared/design-tokens.json` stays the source for the values.
- Settings has sub-pages, one shown at a time, and alerts are grouped by hazard with icons (`web/src/core/hazard_icons.js`). Search opens the matching groups and shows only the matching alerts.
- The phone app remembers its basemap, severity filters and "Threatened facilities only" choice on the device.
- Location saves now look up missing or outdated NWS county/zone codes on the server (`server/src/zones.js`), the 5-minute cron retries any that fail, and the web and Flutter clients warn on locations that still lack codes.
- Unified 4-screen Settings architecture, redesigned monochrome per-hazard notifications, 4-level + Off alert profiles (`critical`, `urgent`, `standard`, `subtle`, `off`), and updated Region Alerts brand logo across web and Flutter clients (commit `5fa73a2`).
- Added shared test discovery runner (`scripts/run-tests.mjs`), untracked local `graft/` graph artifacts, and aligned standalone `.env`, Docker Compose, Wrangler configs, server payloads, MCP wrapper, and API/frontend/pipeline/Flutter docs across the 9 PR merges between `e6a142b` and `5a427e8` (`edb06d5`, `5759a37`, `793c35f`, `dff36e9`, `f7a490c`, `2cc3fa1`, `e31aa42`, `1a5d6c4`, `51272b6`).
- Added verified disaster recovery backup scripts (`scripts/backup-sqlite.mjs` using Node 22 native `node:sqlite` `VACUUM INTO` and `scripts/backup-kv.mjs` using Wrangler v4 commands) alongside `server/tests/backup-scripts.test.js` and updated DR runbooks.
- Added automated MCP server contract and schema sync tests (`server/tests/mcp-contract.test.js`), dynamic `version.json` loading in `mcp/server.mjs` via `loadServerVersion()`, and `mcp/` environment variable parity scanning in `scripts/check-config.mjs`.
- Added per-`kid` JWKS `CryptoKey` caching in `server/src/auth/jwt.js` with unit coverage in `server/tests/jwt.test.js`.
- Added `docs/FRONTEND_ARCHITECTURE.md`, `web/README.md`, and `esbuild` generated-file warning banners for `web/app.js` and `server/src/ui.js`.
- Added `scripts/env-utils.mjs` shared `.env` parsing helper and shared timezone clock / `HH:mm` parsing helpers in `server/src/engine/time.js`.
- Added cross-platform design token codegen (`scripts/generate-tokens.mjs`), Biome/Husky/secret scanning (`scripts/scan-secrets.mjs`), non-mutating UI sync check (`npm run check:ui`), notification delivery history, extracted alert lifecycle evaluator (`server/tests/lifecycle.test.js`), CSS, outbound-fetch, and workflow timeout audits (`scripts/audit-css.mjs`, `scripts/audit-outbound-fetch.mjs`, `scripts/audit-workflow-timeouts.mjs`), and expanded test coverage to 45 Node.js test suites (14 in `server/tests/` and 31 in `web/tests/`) discovered via `scripts/run-tests.mjs` plus 19 Flutter test files in `client/test/`.
- Added automated doc-sync guards in `server/tests/doc-sync.test.js` verifying `README.md` script/utility coverage, `package.json` vs. `scripts/verify.mjs` test-runner parity, `DOC_SYNC:AUTH_POLICY` tables, `client/README.md` Android release signing and `client/lib/` layout accuracy, same-file `#anchor` targets, `web/src/` module counts, `server/tests/` listings, Mermaid node references, inventory counts, legacy 5-tier wording bans, and stale MCP version rejection.
- Added root `CHANGELOG.md`, standalone script guides, Flutter testing instructions, and a 5-file component versioning policy.
- Added unified Node/Flutter CI (`.github/workflows/ci.yml`), concurrency groups, Gradle caching, signing-secret preflight checks, and `keytool` keystore validation to `.github/workflows/release-android-apk.yml`.

### Changed
- Radar playback keeps each image until the next has fully loaded, then crossfades. An image that has not loaded after 8 seconds is skipped.
- Locations always appear in the folder tree, nested under their folder and collapsed by default, with a count on each folder. This replaces the "Show Facilities in Groups" checkbox. Locations placed directly in the workspace now appear too.
- Buoys are turned off once for everyone; after that the map keeps your choice.
- Settings feed tests check the same addresses the wildfire and tsunami feeds use.
- Minified JS/CSS UI assets in `scripts/build-ui.mjs` / `scripts/sync-ui.mjs` and added ETag `304 Not Modified` caching for static UI routes.
- Migrated internal web frontend API calls to the centralized `apiRequest` client (`web/src/core/api.js`) and replaced inline event handlers with delegated actions (`web/src/core/delegation.js`).
- Pre-indexed the admin groups tree and facility save diffing (`web/src/admin/groups.js`), batched NWS zone resolution into chunks of 20 with single-save enrichment commit (`web/src/admin/facilities.js`), and replaced full GeoJSON serialization with O(1) geometry summaries for alert fingerprinting.
- Reused prebuilt group maps and silence memos across server evaluation loops, split read-only workspace loading from write-path integrity repair, unified device push routes on `USER_CONTACTS:<uid>.devices`, and added per-channel dispatch state with bounded inline retry and FCM token pruning.
- Deferred Flutter push initialization post-frame and parallelized local startup (`client/lib/`).
- Removed dead `window.*` bridges, uncalled exports, dead alert card code, and redundant countdown timers, with audit guardrails in `scripts/audit-handlers.mjs`.
- Gated `.github/workflows/release-android-apk.yml` on SemVer tags (`v*.*.*`) matching `client/pubspec.yaml`, added `workflow_dispatch` `draft` (default `true`) and `prerelease` (default `false`) inputs, and added `scripts/check-client-version.mjs` (`npm run check:client-version`) to `scripts/verify.mjs`.
- Updated `README.md`, `web/README.md`, `docs/OPERATIONS_AND_DEPLOYMENT.md`, `docs/FRONTEND_ARCHITECTURE.md`, `docs/SYSTEM_SPECIFICATION.md`, `docs/ALERT_PIPELINE_REFERENCE.md`, `docs/ROADMAP.md`, `client/README.md`, and `.env.example` to reflect all 19 root scripts, 22 `scripts/*.mjs` utilities, 45 Node.js test suites (14 server, 29 web) discovered via `scripts/run-tests.mjs`, 19 Flutter test files, outbound security policy, auth/RBAC rules, and strict fail-fast Android release signing.

### Fixed
- FEMA, email and Signal requests failed on Cloudflare because its runtime rejects `redirect: "error"`. Redirects are now refused in `server/src/http.js`, without contacting the redirect target.
- Wildfire perimeters use the public `WFIGS_Interagency_Perimeters_Current` layer, since the old one now needs a token. Prescribed burns are left out.
- Tsunami bulletins are requested with a `User-Agent`, which tsunami.gov requires.
- Saved map layers load after sign-in instead of being ignored, and turning every layer off is respected.
- Main buttons in Settings and alert details have readable white text in the light theme.
- The quiet-hours cancellation test no longer depends on the time of day.
- Locations added with only coordinates, or moved without new codes, no longer miss NWS watches or receive the old place's alerts.
- OpenFEMA declarations are requested only for monitored states with paging, instead of the 50 most recent county rows nationwide, and locations with an unknown county get a `[County not confirmed]` notice instead of nothing.
- Cleared IP auth failure counters only after full authorization succeeds (`server/src/auth/gate.js`).
- Fixed post-merge doc-sync, verify-script parity, and test syntax issues (`5a427e8`, `ab4c943`, `631ed1e`), plus strict feed matching, unmapped county code preservation, NWS status filters, bounded feed pagination, and broken Mermaid references in `docs/ALERT_PIPELINE_REFERENCE.md`.

## [v2.125] - 2026-12-22

### Added
- Unified alert telemetry and deep-link navigation across the web dashboard and Flutter mobile client (PRs #46, #70).
- Mobile triage upgrade, alarm overlay briefing card, and hardened onboarding recovery and settings validation in the Flutter client (PRs #61, #62, #69).
- Map resilience status bar, animated radar fallback to static IEM tiles, and split-action icon-rail layer dock flyouts (PRs #63, #67).
- Visibility-aware polling controller, unified accessible modal controller, memoized ADS-B flight filtering, and shared geocoding core module (PRs #52, #53, #54, #55, #56).
- Propagated real-time feed health indicators across backend, web, and mobile clients (PR #45).

### Changed
- Consolidated inline-handler audit scripts into `scripts/audit-handlers.mjs`, extracted shared GeoJSON ring and concurrency helpers, and removed dead map window globals and unused server exports (PRs #57, #59, #60, #64, #65, #66, #68).
- Fixed cosine-projection geometry matching, source feed provider aliases, NIFC bbox fast-reject, and zone-resolve concurrency/dedup (PRs #47, #48, #49, #50, #51).

## [v2.123] - 2026-12-22

### Added
- Strict fail-fast Android release signing enforcement in `client/android/app/build.gradle.kts` and `apksigner` certificate verification in `.github/workflows/release-android-apk.yml` (PR #44).
- Automated UI wiring audits (`audit-handlers.mjs`, `audit-dom-ids.mjs`), API documentation coverage audit (`audit-api-docs.mjs`), environment variable parity check (`check-config.mjs --docs-only`), and `server/tests/doc-sync.test.js` in `scripts/verify.mjs` (PRs #40, #42, #43).
- Restored cross-platform Flutter client scaffolds (Android, iOS, Windows, Web) and platform support matrix documentation (PR #41).
