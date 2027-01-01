# 🌐 FarWarn Mission Control Platform

> **Automated Multi-Hazard Facility Monitoring & Emergency Dispatch System**  
> *Target Runtimes: Cloudflare Workers (Global Edge) · Node.js / Docker (Headless On-Premise) · MCP Server (AI Agents) · Flutter (Android, iOS, Windows, Web)*

FarWarn Mission Control ingests **14 live hazard and airspace feeds**, evaluates spatial intersections and scientific physics models against up to 20 levels of organizational facility hierarchy, and dispatches emergency notifications across push, email, and messaging gateways with zero external SaaS lock-in.

---

## 🏛 Architecture Overview

```mermaid
flowchart LR
    Feeds["14 Live Feeds\nNWS, USGS, NHC, NIFC, SPC,\nWPC, AirNow, Rivers, Tides,\nSpace, IPAWS, Tsunami,\nNDBC, ADS-B Flights"]
    Engine["Core Engine\nSpatial · Physics (GMPE, Tornado,\nHail, Fire) · 20-Level 100% Rollup"]
    Storage["Storage\nCloudflare KV · SQLite"]
    Dispatch["Multi-Channel Dispatch\nEmail (SES, SMTP, Resend,\nSendGrid, Postmark) · FCM v1\nTelegram · WhatsApp · Signal"]
    Clients["Clients & Automation\nWeb Command Center (/ & /pipeline)\nFlutter App · 12-Tool MCP Server"]

    Feeds --> Engine --> Storage --> Clients
    Engine --> Dispatch --> Clients
```

---

## 🚀 Quickstart

```bash
git clone https://github.com/StripedLens/farwarn.git
cd farwarn
npm install
```

| Deployment Mode | Command | Notes |
| :--- | :--- | :--- |
| **Cloudflare Workers (Edge)** | `npm run setup` (or [`setup.bat`](setup.bat)) | Interactive, resumable installer: `.env`, `HAZARD_KV`, secrets, cron deploy |
| **Node.js Standalone (Local / On-Prem)** | `npm start` (or [`start.bat`](start.bat)) | Bundles UI, runs [`server/src/standalone.js`](server/src/standalone.js) on `http://localhost:8787` with SQLite |
| **Docker Compose (Headless)** | `cp .env.example .env && docker compose up -d --build` | Node 26 Alpine container with persistent SQLite volume (`./data/`) |
| **Cloudflare Re-Deploy** | `npm run deploy` (or [`deploy.bat`](deploy.bat)) | Checks `server/wrangler.toml`, enforces a clean git tree, runs `npm run verify`, and deploys the Worker via Wrangler (bump and commit versions first with `npm run version:bump`) |
| **Flutter Client (Android, iOS, Windows, Web)** | `cd client && flutter pub get && flutter run -d android` | Offline SQLite (mobile/Windows) & Web cache, siren alarm, SitRep export ([`client/README.md`](client/README.md)) |

> Only **3 credentials** are required (`ADMIN_API_KEY`, `BOOTSTRAP_ADMIN_EMAIL`, and your NOAA NWS compliance email). All cloud, OAuth, and dispatch providers are optional—see [Setup & Credentials Guide](docs/SETUP_AND_CREDENTIALS.md).

---

## ⚡ Shipped Capabilities

* **14 Live Feeds ([`server/src/feeds/`](server/src/feeds/))**: NOAA NWS Active Alerts, USGS Earthquakes, NHC Tropical Cyclones, NIFC Wildfires, NOAA SPC Convective Outlooks, EPA AirNow AQI, USGS River Gauges, NOAA Space Weather (SWPC), NOAA CO-OPS Tides & Storm Surge, FEMA IPAWS-OPEN, NOAA WPC Excessive Rainfall, NOAA/USGS Tsunami Warning Centers, NOAA NDBC Marine Buoys, and **Live ADS-B Flight Tracking** ([`server/src/feeds/flights.js`](server/src/feeds/flights.js), `GET /api/flights`, [`web/src/radar/flights.js`](web/src/radar/flights.js)).
* **Tornado Maps**: nationwide warnings, watches, rotating storms, spotter reports, surveyed paths and the tornado outlook, plus **History** for any 31 days since 1950 and FEMA flood zones. See [Map data sources](docs/SYSTEM_SPECIFICATION.md#map-data-sources-and-credits).
* **Scientific Physics & Classifiers ([`server/src/engine/physics.js`](server/src/engine/physics.js))**: USGS GMPE earthquake felt-radius attenuation, NHC storm approach azimuth corridors, NIFC Red Flag buffer expansion ($5\text{ mi} \rightarrow 15\text{ mi}$), **Tornado Warning Discrimination** (`classifyTornadoDetection`: Verified/Observed vs. Radar-Indicated), and **Severe Hail Threat Detection** (`classifyHailDamageThreat` & `parseHailAndWindTelemetry`).
* **Strict 100% Rollup Engine ([`server/src/engine/rollup.js`](server/src/engine/rollup.js))**: Supports up to 20 nesting levels with DAG cycle protection; rolls up to a parent group only when 100% of child facilities are impacted.
* **Pluggable Multi-Channel Dispatch ([`server/src/dispatch/`](server/src/dispatch/))**: Parallel fanout (`Promise.allSettled`) across Google FCM v1 push, Telegram, Meta WhatsApp Cloud API, Signal REST Gateway, and **5 built-in email providers** in [`server/src/dispatch/email.js`](server/src/dispatch/email.js)—**Amazon SES (SigV4), SMTP, Resend, SendGrid, and Postmark**—plus `registerEmailProvider(name, handler)` for additional custom email backends.
* **Outbound Security & SMTP Hardening ([`server/src/security/outbound.js`](server/src/security/outbound.js), [`server/src/dispatch/email.js`](server/src/dispatch/email.js))**: Custom outbound URLs (`SIGNAL_API_URL`, `SMTP_RELAY_URL`, `IPAWS_OPEN_URL`) require `https:` and disallow HTTP redirects (`redirect: "error"`); all custom outbound URLs and `SMTP_HOST` reject `localhost`, `*.localhost`, and private/non-public IPv4/IPv6 ranges (including DNS checks on Node.js). Direct SMTP enforces strict `MAIL FROM`/`RCPT TO` address validation, CRLF/NUL header stripping, `rejectUnauthorized: true` TLS certificate verification on ports `465` and `587`, and RFC 5321 dot-stuffing—see [Setup & Credentials](docs/SETUP_AND_CREDENTIALS.md) and [System Specification](docs/SYSTEM_SPECIFICATION.md).
* **RBAC & Approval Gate ([`server/src/auth/gate.js`](server/src/auth/gate.js))**: Firebase OAuth (Google; Microsoft, Apple, GitHub and Facebook are coming soon), Invite-Only / Domain Allowlist / Open registration policies, `BOOTSTRAP_ADMIN_EMAIL` auto-promotion, and brute-force IP lockout.

---

## 🤖 AI Agent & MCP Server (`mcp/server.mjs`)

[`mcp/server.mjs`](mcp/server.mjs) is a zero-dependency JSON-RPC 2.0 `stdio` **Model Context Protocol (MCP)** server exposing **12 operational tools** for AI assistants (Claude Desktop, Cursor, Antigravity, Windsurf):

* **Monitoring & Diagnostics**: `get_active_alerts`, `get_past_tornadoes`, `get_feed_diagnostics`
* **Facilities & Hierarchy**: `get_facilities`, `add_facilities`, `delete_facility`, `get_groups`, `save_group`
* **Dispatch & Configuration**: `trigger_emergency_drill`, `send_alert_email`, `get_system_config`, `update_system_config`

Configure via `REGION_ALERTS_API_URL` and `REGION_ALERTS_API_KEY` (or `ADMIN_API_KEY`). See the [AI Agent & MCP Integration Guide](docs/AI_AGENT_API_GUIDE.md) for client setup and REST API examples.

---

## 🔧 Frontend Bundling, Scripts & Tooling

The Web Command Center is authored as **59 modular ES modules** under [`web/src/`](web/src/) (see [`web/README.md`](web/README.md) and the [Frontend Architecture Guide](docs/FRONTEND_ARCHITECTURE.md)) and compiled via **esbuild**:
1. [`scripts/build-ui.mjs`](scripts/build-ui.mjs) bundles and minifies (`minify: true`) `web/src/main.js` with ESM code splitting (`format: "esm"`, `splitting: true`, `chunkNames: "assets/[name]-[hash]"`, ES2022) into generated `web/app.js` plus 17 lazy JavaScript chunks under `web/assets/` (with a top-of-file do-not-edit banner — **do not edit `web/app.js` or `web/assets/` directly**). Sourcemaps are opt-in via `DEBUG_SOURCEMAPS=1|true|yes`, and stale `web/app.js.map` / `web/assets/*.js.map` files are automatically deleted when disabled.
2. [`scripts/sync-ui.mjs`](scripts/sync-ui.mjs) (`npm run build:ui`) runs `build-ui.mjs`, minifies `web/style.css` via `esbuild.transform`, computes SHA-256 strong ETags, and inlines `web/index.html`, minified `web/style.css`, `web/app.js`, all 20 generated `web/assets/` chunks, and [`docs/pipeline_explorer.html`](docs/pipeline_explorer.html) (served live at `/pipeline`) into generated [`server/src/ui.js`](server/src/ui.js) as 9 exports (`HTML_PAGE`, `CSS_PAGE`, `JS_PAGE`, `UI_JS_CHUNKS`, `PIPELINE_EXPLORER_PAGE`, `HTML_PAGE_ETAG`, `CSS_PAGE_ETAG`, `JS_PAGE_ETAG`, and `PIPELINE_EXPLORER_PAGE_ETAG`).
3. [`version.json`](version.json) tracks the deployment version (incremented by `scripts/bump-version.mjs`), and Windows operators can use [`setup.bat`](setup.bat), [`start.bat`](start.bat), and [`deploy.bat`](deploy.bat).

### Root `package.json` Scripts (18)

| Script | Action |
| :--- | :--- |
| `npm run prepare` | Installs Husky Git hooks (`.husky/pre-commit`) automatically during `npm install` |
| `npm run lint` | Runs Biome linter in strict mode (`biome lint --error-on-warnings`) across authored JS/ESM files |
| `npm run format:check` | Runs Biome formatter check (`biome format`) in strict mode across authored JS/ESM files |
| `npm run lint:secrets` | Runs `scripts/scan-secrets.mjs` to scan tracked/staged files for plaintext credentials and forbidden artifacts |
| `npm test` | Runs `scripts/run-tests.mjs` to automatically discover and execute all 62 Node.js test suites (24 in `server/tests/` and 38 Node-native frontend suites in `web/tests/`, including `web/tests/incremental_render.test.js`) via `node --test` |
| `npm run test:bench` | Runs `scripts/run-tests.mjs --benchmarks` to execute `*.bench.js` microbenchmarks serially |
| `npm run build:ui` | Runs `scripts/sync-ui.mjs` (design tokens + esbuild ESM code-splitting bundle + `web/assets/` chunks + pipeline explorer sync + CSS minification + inline `server/src/ui.js` with SHA-256 ETags and `UI_JS_CHUNKS`) |
| `npm run check:ui` | Runs `scripts/sync-ui.mjs --check` (non-mutating check verifying all generated UI outputs plus `web/assets/` chunks are in sync) |
| `npm run version:bump` | Increments version in `version.json` via `scripts/bump-version.mjs` |
| `npm run verify` | Runs all steps in `scripts/verify.mjs` (Biome strict lint & format checks, non-mutating UI sync check, UI wiring & accessibility label audits, API docs audit, env docs parity check, hygiene & secret audit, automatic discovery of all 62 Node.js test suites via `scripts/run-tests.mjs`, and optional local `graft/` graph rebuild on demand when the `graft` CLI is installed; `graft/` is gitignored and not checked into git) |
| `npm run check` | Alias for `scripts/verify.mjs` |
| `npm run audit:api-docs` | Audits `/api/*` route documentation coverage and link hygiene via `scripts/audit-api-docs.mjs` |
| `npm run check:config` | Validates `.env` and deployment readiness via `scripts/check-config.mjs` |
| `npm run check:env-docs` | Verifies environment variable documentation parity against `server/src/` and `mcp/` via `scripts/check-config.mjs --docs-only` |
| `npm run check:client-version` | Verifies `client/pubspec.yaml` SemVer + build syntax and parity with `client/lib/services/update_service.dart` fallback defaults via `scripts/check-client-version.mjs` |
| `npm run dev:web` | Serves static `web/` directory on port `3000` (`npx serve web -p 3000`) |
| `npm run setup` | Syncs UI and runs the interactive Cloudflare installer (`scripts/setup.mjs`) |
| `npm run deploy` | Checks `server/wrangler.toml`, enforces a clean git tree, runs `npm run verify`, and deploys via Wrangler (`scripts/deploy.mjs`; bump and commit versions first with `npm run version:bump`) |
| `npm start` | Syncs UI and launches standalone Node.js server (`server/src/standalone.js`) |

### Automation Utilities (`scripts/`, 25 files)
`build-ui.mjs`, `build-tornado-history.mjs` (turns NOAA's yearly tornado list into the small files in `web/public/tornadoes/`; run it each spring), `sync-ui.mjs`, `generate-tokens.mjs`, `run-tests.mjs`, `verify.mjs`, `scan-secrets.mjs`, `setup.mjs`, `deploy.mjs`, `bump-version.mjs`, `check-config.mjs`, `check-client-version.mjs`, `env-utils.mjs`, `backup-sqlite.mjs`, `backup-kv.mjs`, `audit-handlers.mjs`, `audit-utils.mjs`, `audit-dom-ids.mjs`, `audit-a11y-labels.mjs`, `audit-css.mjs`, `audit-api-docs.mjs`, `audit-outbound-fetch.mjs`, `audit-workflow-timeouts.mjs`, `audit-target-size.mjs`, and `generate-alert-tones.mjs`. See [Operations & Deployment Guide](docs/OPERATIONS_AND_DEPLOYMENT.md#8-automated-testing-verification--versioning) for standalone script usage and Flutter testing (`cd client && flutter test`).

---

## 🗺️ Directory Map

```text
.
├── server/                     # Cloudflare Worker & standalone Node.js backend
│   ├── src/
│   │   ├── auth/               # Approval gate (gate.js) & RS256 JWKS verifier (jwt.js)
│   │   ├── dispatch/           # dispatcher.js, email.js, fcm.js, held-alerts.js, history.js, signal.js, telegram.js, whatsapp.js
│   │   ├── engine/             # county.js, lifecycle.js, physics.js, rollup.js, spatial.js, states.js, time.js
│   │   ├── feeds/              # 15 feed modules (airnow, flights, ipaws, ndbc, nhc, nifc, nws,
│   │   │                       #   rivers, space, spc, storm-models, storm-rotation, tides, tsunami, usgs, wpc) + result.js, schedule.js
│   │   ├── security/           # Outbound URL / SSRF protection (outbound.js)
│   │   ├── storage/            # Cloudflare KV (kv.js), SQLite (sqlite.js), Memory (memory.js)
│   │   └── *.js                # admin-notices.js, alerts-cache.js, concurrency.js, config.js, hazard-catalog.js, health.js, health-page.js, http.js, index.js, issues.js, mobile-release.js, pipeline-metadata.js, sent-lists.js, settings-store.js, settings-tests.js, standalone.js, telemetry.js, ui-fonts.js, ui.js, users.js, weather-check.js, worker.js, zones.js
│   ├── tests/                  # Native node:test suites (24 files: server, map-data, csp-connect-src, jwt, doc-sync, audit-scripts, verify-scripts, backup-scripts, mcp-contract, web-auth-polling, standalone-config, notification-history, lifecycle, settings_4screen_live_tests, tornado-warning-normalization, weather-check, health, health-page, sent-lists, web-requests, held-alerts, storm-models, android-channel-sync, quiet-hours-gate-parity)
│   └── wrangler.example.toml   # Cloudflare Worker template (bootstrapped to gitignored wrangler.toml)
├── web/                        # Web Command Center (see web/README.md)
│   ├── src/                    # 59 client ES modules (admin, alerts, auth, core, map, radar, tornado, constants.js, main.js)
│   ├── tests/                  # 38 Node-native frontend test suites (radar, tornado, a11y_controls, admin_groups_tree, alert_telemetry_parity, api_request, batch_zone_enrichment, contrast_regression, delegated_handlers_xss, design_tokens, facilities_api, facilities_grid_perf, feed_diagnostics_recovery, form_validation, health_page, icons, incremental_render, layer_dock, legacy_settings_payload, map_pin_facility_modal, modal_controller, notification_history, semantic_controls, settings_4screen, viewport_alerts_render, theme, etc.)
│   ├── assets/                 # 20 generated lazy ESM chunks — DO NOT EDIT (rebuild via npm run build:ui)
│   ├── index.html / style.css  # SPA shell and styles
│   └── app.js                  # Generated esbuild ESM entry bundle — DO NOT EDIT (rebuild via npm run build:ui)
├── mcp/                        # 12-tool Model Context Protocol stdio server (server.mjs)
├── client/                     # Cross-platform Flutter client (Android, iOS, Windows, Web; client/lib/ + 26 test files in client/test/)
├── scripts/                    # Build, sync, verify, setup, deploy, audit, backup & env utilities (`backup-kv.mjs`, `backup-sqlite.mjs`, `env-utils.mjs`, etc.)
├── docs/                       # System guides, API docs, roadmap, and interactive pipeline explorer
├── CHANGELOG.md                # Release history (Keep a Changelog)
├── version.json                # Web/Worker deployment build version metadata
├── setup.bat / start.bat / deploy.bat  # Windows one-click wrappers
├── Dockerfile / docker-compose.yml     # Headless Docker deployment
└── package.json                # Monorepo scripts & esbuild devDependency
```

For full per-file specifications, schemas, and environment variable matrices, see [System Specification](docs/SYSTEM_SPECIFICATION.md).

---

## 🏷️ Brand and Legacy Identifier Policy

**FarWarn** / **FarWarn Mission Control** is the canonical product name across all active documentation, operator CLI banners, container labels, CI image tags (`farwarn:ci`), and shipped web/mobile UIs. Historical product names (such as `Region Alerts Mission Control`) and legacy CI image tags (`nws-mission-control-alerts:ci`) are disallowed in active documentation and enforced by `server/tests/doc-sync.test.js`.

To avoid breaking existing deployments, mobile app upgrades, OAuth callbacks, and AI agent integrations, the following technical and wire identifiers are intentionally preserved unchanged:

| Preserved Identifier | Location | Why It Remains Unchanged |
| :--- | :--- | :--- |
| `REGION_ALERTS_API_URL`, `REGION_ALERTS_API_KEY`, `REGION_ALERTS_API_TIMEOUT_MS` | `.env.example`, `mcp/server.mjs` | Maintains backwards-compatible environment contracts for existing MCP client configurations. |
| `region_alerts.db` | `Dockerfile`, `.env.example`, `server/src/standalone.js` | Preserves existing on-premise and Docker persistent SQLite database paths. |
| `region_alerts_v2.db` | `client/lib/services/database_service.dart` | Preserves local offline SQLite caches on installed Flutter mobile and desktop clients. |
| `regionalerts://auth/callback` | `client/android/app/src/main/AndroidManifest.xml`, `client/ios/`, `server/` | Preserves the registered mobile OAuth deep-link callback URI scheme. |
| `com.regionalerts.missioncontrol` | `client/ios/Runner.xcodeproj/project.pbxproj` | Preserves the iOS `PRODUCT_BUNDLE_IDENTIFIER` bound to Apple Developer and Firebase registrations. |
| `com.regionalerts.missioncontrol/alarm`, `com.regionalerts.missioncontrol/auth` | `client/android/app/src/main/kotlin/com/stripedlens/farwarn/MainActivity.kt`, `client/ios/Runner/AppDelegate.swift` | Preserves Dart-to-native Flutter `MethodChannel` bridge compatibility across Android and iOS. |
| `region_alerts_client` | `client/pubspec.yaml` | Preserves the Dart package import namespace across `client/lib/` and `client/test/`. |
| `region-alerts-monorepo` | `package.json` | Preserves the root npm workspace package name and lockfile identity. |

---

## 📚 Documentation Index

| Guide | Purpose |
| :--- | :--- |
| [Web Command Center User Guide](docs/WEB_USER_GUIDE.md) | Task-focused operator guide for every web tab (`Map`, `Locations`, `Users`, `History`, `Settings`, and `Health` for administrators), hazard triage, SitRep, ADS-B flights, tropical tracks & drills |
| [Setup & Credentials Guide](docs/SETUP_AND_CREDENTIALS.md) | Required & optional API keys, Cloudflare/Firebase/Email setup, `npm run setup` walkthrough |
| [Operations & Deployment Guide](docs/OPERATIONS_AND_DEPLOYMENT.md) | All 14 feeds & physics models, 20-level rollup, dispatch, RBAC, Docker/Node/Cloudflare/Flutter ops & testing |
| [Roadmap & Backlog](docs/ROADMAP.md) | Shipped capabilities summary and unbuilt future candidate backlog |
| [System Specification](docs/SYSTEM_SPECIFICATION.md) | Complete system architecture, schemas, env/secret matrix, and UI specification |
| [Frontend Architecture Guide](docs/FRONTEND_ARCHITECTURE.md) | 59-module `web/src/` layout, split-ESM `esbuild` pipeline, shared `core/` primitives, clustering, reconciliation & tests |
| [AI Agent & MCP Guide](docs/AI_AGENT_API_GUIDE.md) | 12-tool MCP server configuration and REST API reference for AI agents |
| [Alert Pipeline Reference](docs/ALERT_PIPELINE_REFERENCE.md) | End-to-end 8-stage ingestion, filtering, classification, and dispatch reference |
| [Interactive Pipeline Explorer](docs/pipeline_explorer.html) | Visual HTML explorer of the alert pipeline (served live at `/pipeline`) |
| [Changelog](CHANGELOG.md) | Release history and shipped milestones (Keep a Changelog format) |
