# Changelog

All notable changes to **Region Alerts Mission Control** are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).
See [Operations & Deployment Guide — Versioning Policy](docs/OPERATIONS_AND_DEPLOYMENT.md#versioning-policy--release-history) for component version ownership across `version.json`, `package.json`, `server/package.json`, `client/pubspec.yaml`, and `mcp/server.mjs`.

## [Unreleased]

### Added
- Location saves now look up missing or outdated NWS county/zone codes on the server (`server/src/zones.js`), the 5-minute cron retries any that fail, and the web and Flutter clients warn on locations that still lack codes.
- Unified 4-screen Settings architecture, redesigned monochrome per-hazard notifications, 4-level + Off alert profiles (`critical`, `urgent`, `standard`, `subtle`, `off`), and updated Region Alerts brand logo across web and Flutter clients (commit `5fa73a2`).
- Added shared test discovery runner (`scripts/run-tests.mjs`), untracked local `graft/` graph artifacts, and aligned standalone `.env`, Docker Compose, Wrangler configs, server payloads, MCP wrapper, and API/frontend/pipeline/Flutter docs across the 9 PR merges between `e6a142b` and `5a427e8` (`edb06d5`, `5759a37`, `793c35f`, `dff36e9`, `f7a490c`, `2cc3fa1`, `e31aa42`, `1a5d6c4`, `51272b6`).
- Added verified disaster recovery backup scripts (`scripts/backup-sqlite.mjs` using Node 22 native `node:sqlite` `VACUUM INTO` and `scripts/backup-kv.mjs` using Wrangler v4 commands) alongside `server/tests/backup-scripts.test.js` and updated DR runbooks.
- Added automated MCP server contract and schema sync tests (`server/tests/mcp-contract.test.js`), dynamic `version.json` loading in `mcp/server.mjs` via `loadServerVersion()`, and `mcp/` environment variable parity scanning in `scripts/check-config.mjs`.
- Added per-`kid` JWKS `CryptoKey` caching in `server/src/auth/jwt.js` with unit coverage in `server/tests/jwt.test.js`.
- Added `docs/FRONTEND_ARCHITECTURE.md`, `web/README.md`, and `esbuild` generated-file warning banners for `web/app.js` and `server/src/ui.js`.
- Added `scripts/env-utils.mjs` shared `.env` parsing helper and shared timezone clock / `HH:mm` parsing helpers in `server/src/engine/time.js`.
- Added shared monochrome inline SVG icon registry (`web/src/core/icons.js`, `web/tests/icons.test.js`) replacing raw OS emojis across the Map Layers dock, mobile sheet, theme menu, SitRep email menu, feed scope pills, feed status bar, section headers, Sign Out button, and Pipeline Explorer node badges.
- Added cross-platform design token codegen (`scripts/generate-tokens.mjs`), Biome/Husky/secret scanning (`scripts/scan-secrets.mjs`), non-mutating UI sync check (`npm run check:ui`), notification delivery history, extracted alert lifecycle evaluator (`server/tests/lifecycle.test.js`), CSS, outbound-fetch, and workflow timeout audits (`scripts/audit-css.mjs`, `scripts/audit-outbound-fetch.mjs`, `scripts/audit-workflow-timeouts.mjs`), and expanded test coverage to 43 Node.js test suites (14 in `server/tests/` and 29 in `web/tests/`) discovered via `scripts/run-tests.mjs` plus 19 Flutter test files in `client/test/`.
- Added automated doc-sync guards in `server/tests/doc-sync.test.js` verifying `README.md` script/utility coverage, `package.json` vs. `scripts/verify.mjs` test-runner parity, `DOC_SYNC:AUTH_POLICY` tables, `client/README.md` Android release signing and `client/lib/` layout accuracy, same-file `#anchor` targets, `web/src/` module counts, `server/tests/` listings, Mermaid node references, inventory counts, legacy 5-tier wording bans, and stale MCP version rejection.
- Added root `CHANGELOG.md`, standalone script guides, Flutter testing instructions, and a 5-file component versioning policy.
- Added unified Node/Flutter CI (`.github/workflows/ci.yml`), concurrency groups, Gradle caching, signing-secret preflight checks, and `keytool` keystore validation to `.github/workflows/release-android-apk.yml`.

### Changed
- Minified JS/CSS UI assets in `scripts/build-ui.mjs` / `scripts/sync-ui.mjs` and added ETag `304 Not Modified` caching for static UI routes.
- Migrated internal web frontend API calls to the centralized `apiRequest` client (`web/src/core/api.js`) and replaced inline event handlers with delegated actions (`web/src/core/delegation.js`).
- Pre-indexed the admin groups tree and facility save diffing (`web/src/admin/groups.js`), batched NWS zone resolution into chunks of 20 with single-save enrichment commit (`web/src/admin/facilities.js`), and replaced full GeoJSON serialization with O(1) geometry summaries for alert fingerprinting.
- Reused prebuilt group maps and silence memos across server evaluation loops, split read-only workspace loading from write-path integrity repair, unified device push routes on `USER_CONTACTS:<uid>.devices`, and added per-channel dispatch state with bounded inline retry and FCM token pruning.
- Deferred Flutter push initialization post-frame and parallelized local startup (`client/lib/`).
- Removed dead `window.*` bridges, uncalled exports, dead alert card code, and redundant countdown timers, with audit guardrails in `scripts/audit-handlers.mjs`.
- Gated `.github/workflows/release-android-apk.yml` on SemVer tags (`v*.*.*`) matching `client/pubspec.yaml`, added `workflow_dispatch` `draft` (default `true`) and `prerelease` (default `false`) inputs, and added `scripts/check-client-version.mjs` (`npm run check:client-version`) to `scripts/verify.mjs`.
- Updated `README.md`, `web/README.md`, `docs/OPERATIONS_AND_DEPLOYMENT.md`, `docs/FRONTEND_ARCHITECTURE.md`, `docs/SYSTEM_SPECIFICATION.md`, `docs/ALERT_PIPELINE_REFERENCE.md`, `docs/ROADMAP.md`, `client/README.md`, and `.env.example` to reflect all 19 root scripts, 22 `scripts/*.mjs` utilities, 43 Node.js test suites (14 server, 29 web) discovered via `scripts/run-tests.mjs`, 19 Flutter test files, outbound security policy, auth/RBAC rules, and strict fail-fast Android release signing.

### Fixed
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
