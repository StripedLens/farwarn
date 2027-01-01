# Operations, Architecture & Deployment Guide

> Back to [README](../README.md) · See also: [Setup & Credentials](SETUP_AND_CREDENTIALS.md) · [Alert Pipeline Reference](ALERT_PIPELINE_REFERENCE.md) · [System Specification](SYSTEM_SPECIFICATION.md)

---

## 1. Active Feeds & Scientific Physics Models (10 Scheduled Alert Feeds + 5 On-Demand Map Layers)

The backend runs **10 scheduled cron alert feeds** in parallel (`Promise.allSettled` + `isFeedDue`) under [`server/src/feeds/`](../server/src/feeds/), normalizing hazards into consistent internal schemas (`id`, `source`, `event`, `severity`, `geometry`, `affectedFacilityIds`), supplemented by **5 on-demand map-only browsable layers** (`rivers`, `ndbc`, `tides`, `iem`, `thermalHotspots`) and live ADS-B flight tracking (`flights`):

### Scheduled Alert Feeds (10 Cron Providers)

1. **NOAA NWS Active Alerts ([`server/src/feeds/nws.js`](../server/src/feeds/nws.js), 5m)**: Evaluates county UGC codes (`zoneUgc`, `countyFips`) and exact polygon ray-casting point-in-geometry with AABB bounding-box pre-filtering. Runs two shipped severe-weather physics classifiers from [`server/src/engine/physics.js`](../server/src/engine/physics.js):
   * **Tornado Warning Discrimination (`classifyTornadoDetection`)**: Classifies Tornado Warnings as **Verified** (`TORNADO...OBSERVED` / confirmed on ground) vs. **Radar** (`TORNADO...RADAR INDICATED`) using NWS CAP 1.2 `parameters.tornadoDetection` and bulletin text, annotating event names and telemetry (`tornadoClassification`, `tornadoDetection`, `tornadoVerified`).
   * **Severe Hail Threat Detection (`parseHailAndWindTelemetry` & `classifyHailDamageThreat`)**: Extracts quantitative hail diameters and maximum wind gusts from NWS CAP 1.2 parameters (`maxHailSize`, `hailThreat`, `maxWindGust`, `windThreat`, `thunderstormDamageThreat`) and bulletin text, categorizing hail into `Sub-Severe`, `Severe`, `Very Severe`, `Destructive`, and `Catastrophic` tiers.
2. **USGS Earthquakes ([`server/src/feeds/usgs.js`](../server/src/feeds/usgs.js), 5m)**: Uses USGS Ground Motion Prediction Equations (GMPE) considering magnitude and hypocentral depth:
   $$R = 10^{0.43 \times M - 0.003 \times \text{depth} - 0.75}$$
   Automatically calculates surface shaking radius (15-mile safety floor for $M \ge 3.0$, 5-mile floor for $2.5 \le M < 3.0$, 500-mile hard cap; default `minMagnitude: 2.8` from `all_day.geojson`).
3. **NHC Tropical Cyclones ([`server/src/feeds/nhc.js`](../server/src/feeds/nhc.js), 30m)**: Ingests active tropical systems across Atlantic, Eastern Pacific, and Central Pacific basins from `CurrentStorms.json` plus KMZ cones/tracks/wind radii, matching facilities within a flat **500-mile** Haversine proximity radius (falling back to all facilities when none are within 500 miles). *(Note: `calculateStormApproachTrajectory` in `server/src/engine/physics.js` classifies $\le 25^\circ$ red, $26^\circ - 50^\circ$ yellow, and $> 50^\circ$ green, and is exported as a physics helper not currently invoked by `nhc.js` during ingestion.)*
4. **NIFC Wildfire Perimeters ([`server/src/feeds/nifc.js`](../server/src/feeds/nifc.js), 120m)**: Evaluates proximity buffers (standard 5.0 mi, minimum 1.0 mi floor). Automatically escalates buffer to **15.0 miles** during active NWS Red Flag Warnings or Fire Weather conditions.
5. **NOAA SPC Convective Outlooks ([`server/src/feeds/spc.js`](../server/src/feeds/spc.js), 360m)**: Matches facilities against Day 1 convective outlook risk categories (Marginal, Slight, Enhanced, Moderate, High; default `minRiskLevel: 2`, `bufferMiles: 5.0`).
6. **EPA AirNow AQI ([`server/src/feeds/airnow.js`](../server/src/feeds/airnow.js), 60m)**: Real-time hourly observation feed querying within a 25-mile radius and alerting on AQI levels $\ge 151$ (Unhealthy to Hazardous).
7. **NOAA Space Weather ([`server/src/feeds/space.js`](../server/src/feeds/space.js), 60m)**: SWPC `alerts.json` parser matching high-impact **G3–G5** (Geomagnetic Storms), **R3–R5** (Radio Blackouts), and **S3–S5** (Solar Radiation Storms) affecting power grids and satellite telemetry.
8. **FEMA IPAWS-OPEN Civil Emergencies ([`server/src/feeds/ipaws.js`](../server/src/feeds/ipaws.js), 5m)**: Ingests OpenFEMA Disaster Declarations and CAP XML feeds for immediate civil emergency matching.
9. **NOAA WPC Excessive Rainfall ([`server/src/feeds/wpc.js`](../server/src/feeds/wpc.js), 180m)**: Ingests Day 1 Excessive Rainfall Outlook (ERO) flash flood probability polygons (`MRGL`, `SLGT`, `MDT`, `HIGH`) from the Weather Prediction Center.
10. **NOAA / USGS Tsunami Warning Centers ([`server/src/feeds/tsunami.js`](../server/src/feeds/tsunami.js), 15m)**: Ingests NTWC & PTWC Atom/CAP XML bulletins, warnings, watches, and advisories across US Atlantic/East Coast, Gulf Coast, West Coast, Alaska, Hawaii, and US territories.

### On-Demand Map-Only Layers & Live Overlays (Never Polled by Cron)

* **USGS River Gauges ([`server/src/feeds/rivers.js`](../server/src/feeds/rivers.js), `mapOnly: true`)**: On-demand map-only browsable layer (`GET /api/map/rivers?bbox=w,s,e,n`, zoom $\ge 7$, $\le 24\text{ deg}^2$ viewport, 3-minute cache) querying the USGS Water Data API (`parameter_code=00065`). Never polled by cron or used for alerting (calibrated NOAA NWPS flood stage alerting remains on the roadmap).
* **NOAA NDBC Marine Buoys ([`server/src/feeds/ndbc.js`](../server/src/feeds/ndbc.js), `mapOnly: true`)**: On-demand map-only browsable layer (`GET /api/map/buoys?bbox=w,s,e,n`, 5-minute cache) parsing `https://www.ndbc.noaa.gov/data/latest_obs/latest_obs.txt` for live offshore wave height, wind, pressure, and temperature observations. Never polled by cron or used for alerting.
* **NOAA CO-OPS Coastal Tides ([`server/src/feeds/tides.js`](../server/src/feeds/tides.js), `mapOnly: true`)**: On-demand map-only browsable layer (`GET /api/map/tides?bbox=w,s,e,n`, 5-minute cache, `datum=MLLW`, up to 24 stations) querying NOAA CO-OPS water level observations. Never polled by cron or used for alerting.
* **NASA / Esri VIIRS 375m Thermal Hotspots ([`server/src/feeds/nifc.js`](../server/src/feeds/nifc.js), `mapOnly: true`)**: Shipped on-demand satellite thermal anomaly map layer (`GET /api/map/thermal-hotspots?bbox=w,s,e,n&hours=24`, 5-minute cache, 24h/48h/7d lookback). Automated VIIRS alerting remains planned on the roadmap.
* **Hurricane Model Tracks (`iem`, disabled in cron)**: Real tracks of up to 11 models (`GFS`, `HAFS-A`, `HAFS-B`, `HWRF`, `HMON`, `UKMET`, `CMC`, `NAVGEM`, `GEFS`, `TVCN`, `HCCA`) at `/api/storms/spaghetti`, from the National Hurricane Center's public ATCF model files. The weather check reads them at most every 30 minutes while a named storm is active.
* **Live ADS-B Flight & Aircraft Tracking ([`server/src/feeds/flights.js`](../server/src/feeds/flights.js), `GET /api/flights`, [`web/src/radar/flights.js`](../web/src/radar/flights.js))**: One source at a time, chosen by an admin in Settings > Map data. **adsb.lol** is the default: no key, 500 requests a day for each internet address, and never asked more than every 30 seconds for an area. Cloudflare's addresses are shared, so the website may run out sooner; phones ask adsb.lol themselves. **FlyItalyADSB** needs one free key for the team (300,000 requests a month, 30 a minute) and is asked only by the server, which keeps the key write-only. Nearby viewers share answers. Aircraft can be found by callsign, registration, hex or squawk, and emergency codes (`7500`, `7600`, `7700`) stand out.
* **Rotating Storms ([`server/src/feeds/storm-rotation.js`](../server/src/feeds/storm-rotation.js), `GET /api/map/storms`)**: Shortens NOAA's ProbSevere files for the map. It runs in a second `WEATHER_CHECK` object, so it can't delay alert checks, and only while someone is viewing. Nothing is stored.
* **Past Tornado List ([`scripts/build-tornado-history.mjs`](../scripts/build-tornado-history.mjs))**: One small file for each year since 1950 in `web/public/tornadoes/`, served as static files that don't count as Worker requests. NOAA adds a year each spring; run the script then and commit the result. **Upgrading an existing install:** copy the `[assets]` block from [`server/wrangler.example.toml`](../server/wrangler.example.toml) into your local `server/wrangler.toml`. Without it, History shows only surveyed paths for past years.

---

## 2. Strict 100% Rollup Engine (Up to 20 Nesting Levels)

Located at [`server/src/engine/rollup.js`](../server/src/engine/rollup.js).

* **Arbitrary Hierarchy**: Supports up to **20 levels of nesting** (`Enterprise > Country > Division > Region > District > Sub-cluster > Campus > Complex > Facility`).
* **DAG Cycle Protection**: On group creation/update (`POST /api/groups`), traverses proposed ancestors to root. Loops are rejected with `400 Bad Request: Circular hierarchy detected`.
* **Strict 100% All-or-Nothing Rollup Rule**:
  * If **100%** of facilities in a group are affected by the exact same alert:
    `• [Greenville Metro District - All 4 Facilities]: Tornado Warning (exp 5:30 PM EDT)`
  * If **partial** (e.g., 3 of 4 affected): **No group rollup occurs.** Prevents false alarms at unaffected sites:
    `• [Greenville North Plant]: Tornado Warning`  
    `• [Greenville South Warehouse]: Tornado Warning`  
    `• [Greenville Tech Center]: Tornado Warning`
* **Mandatory Group Ownership**: Every facility must belong to a valid organizational group owned by the facility's owner. Omitted, invalid, or null `groupId` values automatically default to the owner's `My Locations` group (created if needed), and deleting a user's last remaining group returns HTTP `400` so facilities are never left ungrouped.

---

## 3. Pluggable Multi-Channel Dispatch

Located in [`server/src/dispatch/`](../server/src/dispatch/). Outbound alerts are dispatched in parallel via `Promise.allSettled` to prevent any single failing channel from delaying other emergency notifications.

### 1. Pluggable Email Gateway ([`server/src/dispatch/email.js`](../server/src/dispatch/email.js))
Five email transports are built in out of the box:
* **Amazon SES v2 (`ses` / `amazon_ses`)**: Implements native **AWS Signature Version 4 (SigV4)** signing using standard Web Crypto (`crypto.subtle.digest` and `crypto.subtle.sign`). Dispatches directly to `/v2/email/outbound-emails` with zero AWS SDK overhead across Cloudflare Workers and Node.js.
* **SMTP Relay (`smtp`)**: Built-in direct socket transport for Node.js (`node:net` / `node:tls` on ports `587` STARTTLS or `465` direct TLS with `rejectUnauthorized: true` certificate verification, strict `MAIL FROM`/`RCPT TO` validation, CRLF/NUL header stripping, and RFC 5321 dot-stuffing) and public `https:` HTTP micro-relay bridging (`SMTP_RELAY_URL`, `redirect: "error"`) for serverless workers. Rejects `localhost`, `*.localhost`, and private/non-public IP ranges.
* **Resend (`resend`)**: Built-in REST transport calling `https://api.resend.com/emails` (`RESEND_API_KEY`).
* **SendGrid (`sendgrid`)**: Built-in REST transport calling `https://api.sendgrid.com/v3/mail/send` (`SENDGRID_API_KEY`).
* **Postmark (`postmark`)**: Built-in REST transport calling `https://api.postmarkapp.com/email` (`POSTMARK_SERVER_TOKEN` / `POSTMARK_API_KEY`).
* **Custom Provider Hook**: Use `registerEmailProvider(name, handler)` to plug in additional custom email backends (e.g., Mailgun, Brevo, or internal relays).
* **Operational Email API**: Send operational notifications or test emails on demand via `POST /api/email/send`.

### 2. Google FCM v1 Zero-Cost Push Relay ([`server/src/dispatch/fcm.js`](../server/src/dispatch/fcm.js))
* Pure Web Crypto API RS256 JWT signer (`crypto.subtle`) exchanging Google Service Account private keys for OAuth2 access tokens at `https://oauth2.googleapis.com/token`.
* Compact Push Pattern (~250 bytes): Transmits compact ID tokens (`aid`, `ev`, `facs`, `exp`), rehydrated instantly against the client's local SQLite database.

### 3. Messaging Gateways
* **Meta WhatsApp Cloud API ([`server/src/dispatch/whatsapp.js`](../server/src/dispatch/whatsapp.js))**: Official WhatsApp Business messaging with automated phone number sanitization (E.164) and webhook verification.
* **Telegram Bot API ([`server/src/dispatch/telegram.js`](../server/src/dispatch/telegram.js))**: Dispatches formatted HTML emergency alerts to incident response channels.
* **Signal REST Gateway ([`server/src/dispatch/signal.js`](../server/src/dispatch/signal.js))**: End-to-end encrypted alerts via a public `https:` `signal-cli-rest-api` endpoint (`redirect: "error"`; rejects `http://`, `localhost`, `*.localhost`, and private/non-public IP ranges).

---

## 4. Role-Based Access Control & Admin Approval Gate

Located at [`server/src/auth/gate.js`](../server/src/auth/gate.js).

### Two-Tier In-App RBAC + Out-of-Band Sys Admin
* **Infrastructure Sys Admin (Terminal / `.env`)**: Master cloud tokens, Cloudflare bindings, and `ADMIN_API_KEY`. No root infrastructure credentials exposed over browser sessions.
* **Operations Admin (`admin`, In-App)**: Manages users, approvals, system-wide group hierarchy and facility registry, sensitivity thresholds, and drill testing.
* **User (`user`, In-App)**: Read-write tenant-scoped workspace access (managing their own facilities, groups, preferences, and registered devices isolated by `ownerUid`) alongside the live command map and active alert feed. Legacy `viewer` and `operator` role values are normalized to `user`.

### User Registration & Access Policies
Administrators can toggle the registration policy directly in the **Users** tab (**User Registration & Access Gate Policy**, also linked from **Settings > Feed Endpoints**):
1. **Invite-Only (`invite_only`, Default - Recommended)**: Only pre-approved email addresses can sign in. Uninvited attempts are rejected with an informative banner without writing any unverified accounts to database storage.
2. **Domain Allowlist (`domain_whitelist`)**: Restricts registration to specific organizational email domains (e.g. `noaa.gov, weather.gov, company.com`). Authorized domain users enter the pending queue; unauthorized domains are blocked immediately.
3. **Open Registration (`open`)**: Anyone can register into the `pending_approval` queue. Zero access to facilities or hazard telemetry is granted until an admin approves the account.

* **First Admin Bootstrap**: The email configured in `BOOTSTRAP_ADMIN_EMAIL` is automatically granted `admin` on their very first login.
* **OAuth-Only Sign-In**: Only verified third-party Firebase OAuth providers and `ADMIN_API_KEY` are accepted; `password` sign-in tokens are rejected with `403 password_auth_disabled`.
* **Brute-Force Rate Limiting**: Failed authentication attempts per IP are counted in volatile isolate memory up to 10 attempts, then enforced as a fixed 15-minute (900-second) storage-backed lockout (`AUTH_FAIL:<clientIp>`).

---

## 5. Deployment Options

Region Alerts supports three deployment topologies depending on your operational requirements:

### Option A: Cloudflare Global Edge (Recommended for Low Latency & $0/mo Cost)
Uses Cloudflare Workers and KV for edge execution with zero server maintenance:
```bash
npm run setup        # Initial provisioning & deployment (or setup.bat on Windows)
npm run version:bump # Optional: bump version files & rebuild UI, then commit before deploying
npm run deploy       # Clean-tree verify & Wrangler deploy (or deploy.bat on Windows)
```
The automated, resumable installer (`npm run setup`) bootstraps the gitignored `server/wrangler.toml` from `server/wrangler.example.toml` if missing, strips `[[routes]]` when no custom domain is provided (deploying to `*.workers.dev`), guides you through incremental `.env` saving, `wrangler whoami`, `HAZARD_KV` provisioning/binding (triggered whenever `HAZARD_KV_ID_PLACEHOLDER` is present), `wrangler secret put`, and `wrangler deploy` with 5-minute cron triggers. Because `server/wrangler.toml` is listed in `.gitignore`, maintainers running `npm run deploy` automatically keep their production `HAZARD_KV` ID and custom domain route local without risking accidental commits. *(Cloudflare D1-Only storage and automated Cloudflare R2 offsite backups remain planned roadmap items and are not yet implemented.)*

#### Optional: Cloudflare Queues Offloaded Alert Dispatch (`DISPATCH_QUEUE`)
For larger multi-user Cloudflare Workers deployments, you can offload per-user alert evaluation and outbound channel dispatch from the 5-minute cron trigger to Cloudflare Queues:
1. Create the primary queue and dead-letter queue (requires **Account > Queues > Edit**):
   ```bash
   cd server
   npx wrangler queues create region-alerts-dispatch
   npx wrangler queues create region-alerts-dispatch-dlq
   ```
2. Uncomment the `DISPATCH_QUEUE` producer and consumer blocks from [`server/wrangler.example.toml`](../server/wrangler.example.toml) inside your local `server/wrangler.toml`:
   ```toml
   [[queues.producers]]
   binding = "DISPATCH_QUEUE"
   queue = "region-alerts-dispatch"

   [[queues.consumers]]
   queue = "region-alerts-dispatch"
   max_batch_size = 10
   max_batch_timeout = 5
   max_retries = 3
   dead_letter_queue = "region-alerts-dispatch-dlq"
   ```
3. Redeploy (`npm run deploy`). During each cron run, `scheduled()` writes a short-lived `DISPATCH_SNAPSHOT:<snapshotId>` (3600-second / 1-hour TTL) and calls `enqueueUserDispatchJobs` to enqueue isolated per-user jobs processed by the Worker's `queue()` consumer (failing messages retry up to 3 times before routing to `region-alerts-dispatch-dlq`). When `DISPATCH_QUEUE` is omitted/unbound, the Worker automatically falls back to inline per-user dispatch bounded by `DISPATCH_USER_CONCURRENCY` (default `4`).

#### Weather Check Durable Object (`WEATHER_CHECK`)
The 5-minute timer (`scheduled()`) hands the weather check to one Durable Object, `WeatherCheck` ([`server/src/weather-check.js`](../server/src/weather-check.js)). A Durable Object has a higher processing limit than a cron trigger, and because there is only one, a manual refresh and a scheduled check cannot overlap. The website, API and all saved data stay in the Worker and `HAZARD_KV`.
* **Fallback:** If the object fails or doesn't answer within 2 minutes, it is asked once more. After that the Worker runs the check itself and logs `[WEATHER_CHECK] Durable Object failed`. In rare cases this can repeat an alert that was already sent.
* **Sent alerts:** The object keeps what each person has been sent, and what the last check found (active alerts, storms and how each source did), in its own storage, not in KV. Alerts and endings therefore don't repeat when KV runs out of saves for the day. Lists saved in KV by an earlier version, or by the Worker while the object was down, are still used when they are newer. The Worker can't see the object's lists, so its first check after the object fails can repeat active alerts once.
* **Upgrading an existing install:** In your local `server/wrangler.toml`, set `main = "src/worker.js"` and copy in the `[[durable_objects.bindings]]` and `[[migrations]]` blocks from [`server/wrangler.example.toml`](../server/wrangler.example.toml), then run `npm run deploy`. Without them, checks run in the Worker as before.
* **Switching it off:** Remove only the `[[durable_objects.bindings]]` block and redeploy. Keep `[[migrations]]`.
* **Rollbacks:** Cloudflare can't roll back to a version from before the object was added. Switch it off instead.

#### Problem Notices for Administrators
After each weather check, FarWarn decides whether anything reported since the last one is a real problem and tells its administrators ([`server/src/health.js`](../server/src/health.js), [`server/src/admin-notices.js`](../server/src/admin-notices.js)). There is one notice when a problem starts, a reminder each day while it lasts, and one when it is over. Several problems at once become one message. Notices use the standard level, and each administrator's quiet hours apply.

| Problem | When administrators are told |
| :--- | :--- |
| A check hit an error, was cut off, or checks stopped for a while | Right away |
| An alert reached nobody it was meant for, after its retries | Right away |
| Google rejected the phone messaging key | Right away |
| Someone's last working phone stopped receiving | Right away |
| Data can't be saved | Right away |
| The Durable Object failed and the Worker ran the check | 3 checks in a row |
| National Weather Service can't be reached | 10 minutes |
| Another weather source can't be reached | `feedStaleThresholdMinutes` (default 20) |
| A source gives only part of its data | 30 minutes |
| Unexpected website or app errors | 5 within 15 minutes |
| Failed reads, or saves refused for being too frequent | 5 or 3 within 15 minutes |
| Checks take over 60 seconds | 3 in a row |
| A daily Cloudflare allowance is running out | 80% used |
| A check makes 40 of the 50 allowed web requests | Right away |
| Rejected administrator keys or sign-ins | 20 within an hour |
| A location has no weather zone code | 24 hours |

* **Allowances** need `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`. They are read every 30 minutes and cover the whole Cloudflare account.
* **Without the Durable Object:** on Cloudflare, a check that is cut off or never starts can't be noticed, and totals are saved only every 30 minutes to protect the daily save allowance. Docker installs notice stopped checks when they start again.
* **A complete stop** can't be reported by FarWarn itself, because nothing is running to send the notice. [`.github/workflows/health-watch.yml`](../.github/workflows/health-watch.yml) asks `GET /api/health/status` every hour from GitHub, and its run fails when there is a problem, so GitHub emails you. Turn it on by saving your site's address as the `FARWARN_URL` repository secret. GitHub can start it late, and turns it off after 60 days without activity in the repository.
* **The Health page** (administrators only) shows the same problems, with totals kept for a year. See the [Web Command Center User Guide](WEB_USER_GUIDE.md).

### Option B: Headless Docker Container (On-Premise / Air-Gapped)
Deploy anywhere with Docker and Docker Compose using the included [`Dockerfile`](../Dockerfile) and [`docker-compose.yml`](../docker-compose.yml):
```bash
# 1. Configure environment
cp .env.example .env
nano .env

# 2. Build and launch container
docker compose up -d --build

# 3. View live logs
docker compose logs -f
```
The container runs a lightweight Node 26 Alpine runtime with native `node:sqlite` persistence at `./data/region_alerts.db` and automatic 5-minute background feed ingestion. `docker-compose.yml` parameterizes `PORT`, `HOST`, and `CRON_INTERVAL_MS` via `${PORT:-8787}`, `${HOST:-0.0.0.0}`, and `${CRON_INTERVAL_MS:-300000}`, so overrides in `.env` take effect automatically without editing Compose files.

* **Compose Fallback Email Defaults vs. Standalone Runtime**: When unset in both the host shell and `.env`, [`docker-compose.yml`](../docker-compose.yml) injects placeholder `agency.gov` fallback values into the container environment (`BOOTSTRAP_ADMIN_EMAIL=admin@agency.gov`, `NWS_CONTACT_EMAIL=admin@agency.gov`, `EMAIL_FROM=alerts@agency.gov`, and `EMAIL_RECIPIENTS=ops@agency.gov`). By contrast, running [`server/src/standalone.js`](../server/src/standalone.js) directly outside Docker Compose defaults `EMAIL_FROM` and `EMAIL_RECIPIENTS` to empty strings (`""`). Always override these values in `.env` before deploying to production.
* **`env_file` vs. `environment:` Variable Forwarding Scope (38 of 66 `.env.example` Keys)**: [`docker-compose.yml`](../docker-compose.yml) loads `.env` via `env_file` (`required: false`) and explicitly lists **38** of the **66** keys from [`.env.example`](../.env.example) under `environment:` (2 fixed production guardrails — `NODE_ENV=production` and `ALLOW_TEST_TOKENS=false` — plus 36 `${VAR:-...}` host-shell interpolations). Compose `environment:` entries take precedence over `env_file` and can be overridden from the host shell (or via `.env` interpolation). The remaining **28** variables from `.env.example` (including `TRUST_PROXY`, `ALLOWED_EMAIL_DOMAINS`, `APP_URL`, `ORIGIN`, `DATA_DIR`, and `SQLITE_PATH`) are **not** forwarded from the host shell by `environment:` and must be defined in `.env` so `env_file` injects them into the container.

### Option C: Direct Node.js Standalone Runner
Run directly on any server with Node.js 26+:
```bash
cp .env.example .env   # Configure ADMIN_API_KEY and optional providers
npm start              # Or start.bat on Windows
```
Builds `web/src/` via `esbuild`, syncs `server/src/ui.js`, and starts [`server/src/standalone.js`](../server/src/standalone.js) listening on `http://0.0.0.0:8787` (or your configured `HOST`/`PORT`) with a built-in cron timer. At startup, `server/src/standalone.js` automatically loads `.env` using `env-over-file` precedence (explicit process environment variables always win over `.env`).

> **⚠️ Standalone & Docker Production Security Note:**
> [`Dockerfile`](../Dockerfile) sets `NODE_ENV=production` and `ALLOW_TEST_TOKENS=false` and launches [`server/src/standalone.js`](../server/src/standalone.js). When unset in both the environment and `.env`, `server/src/standalone.js` defaults `ADMIN_API_KEY` to `""` (logging a clear `[AUTH WARNING]` at startup and disabling `X-Admin-Key` authentication until configured), `ALLOW_TEST_TOKENS` to `"false"` (and test tokens are always rejected when `NODE_ENV=production`), and `TRUST_PROXY` to `"false"`. Before exposing a standalone or Docker deployment, explicitly set a strong `ADMIN_API_KEY` in `.env`, only set `TRUST_PROXY=true` behind a trusted reverse proxy, and review all 66 supported variables in [`.env.example`](../.env.example) and [Section 2.1 of `docs/SYSTEM_SPECIFICATION.md`](SYSTEM_SPECIFICATION.md#21-complete-environment-secrets--configuration-variables-matrix).

### Storage Persistence and Fallback Behavior
Understanding how each storage adapter persists state and degrades under failure is essential when troubleshooting missing records or planning backups:

* **`SqliteStorageAdapter` ([`server/src/storage/sqlite.js`](../server/src/storage/sqlite.js)) — Docker & Standalone Primary Store:**
  * Opens `SQLITE_PATH` (default `./data/region_alerts.db`, or `/app/data/region_alerts.db` inside Docker) via Node 26 native `node:sqlite`, sets `PRAGMA journal_mode = WAL` and `PRAGMA busy_timeout = 5000`, and creates the `kv_store` table (`key TEXT PRIMARY KEY`, `value TEXT`, `expires_at INTEGER`) with index `idx_kv_expires` on `kv_store(expires_at)`.
  * Automatically runs `pruneExpired()` during startup initialization to delete rows where `expires_at IS NOT NULL AND expires_at <= Date.now()`.
  * Use [`scripts/backup-sqlite.mjs`](../scripts/backup-sqlite.mjs) for online `VACUUM INTO` snapshots (defaults to `<source_dir>/backup_<UTC_TIMESTAMP>.db`, enforces POSIX `0o600` permissions automatically on non-Windows hosts; see [Section 5.4.1 of `docs/SYSTEM_SPECIFICATION.md`](SYSTEM_SPECIFICATION.md#54-enterprise-disaster-recovery--high-availability-backup-guide)).
* **`KvStorageAdapter` ([`server/src/storage/kv.js`](../server/src/storage/kv.js)) — Cloudflare Workers Edge Store:**
  * Maintains a module-level `memoryFallback` `Map` across the Worker isolate's lifetime.
  * **Delta-Write Skipping:** Before writing to Cloudflare KV, `put()` compares the incoming value against `memoryFallback.get(key)`. If the value is strictly identical and no `expirationTtl` or `expiration` option is provided, the KV write is skipped to conserve Cloudflare free-tier write quotas.
  * **HTTP 429 & Error Degradation:** If Cloudflare KV returns HTTP `429` (quota exhaustion / rate limiting) or throws on `get`, `put`, `delete`, or `list`, `KvStorageAdapter` logs a warning (`[KV_READ_ERROR]`, `[KV_WRITE_THROTTLED]`, `[KV_DELETE_THROTTLED]`, or `[KV_LIST_THROTTLED]`) and transparently falls back to `memoryFallback`. State written only to `memoryFallback` during throttling is volatile and will be lost when the isolate recycles.
  * **Full KV Backup Export:** Use [`scripts/backup-kv.mjs`](../scripts/backup-kv.mjs) to export all `HAZARD_KV` keys and values into a JSON bundle (defaults to `./data/backups/kv_backup_<UTC_TIMESTAMP>.json`, enforces POSIX `0o600` permissions automatically on non-Windows hosts; see [Section 5.4.2 of `docs/SYSTEM_SPECIFICATION.md`](SYSTEM_SPECIFICATION.md#54-enterprise-disaster-recovery--high-availability-backup-guide)).
* **`MemoryStorageAdapter` ([`server/src/storage/memory.js`](../server/src/storage/memory.js)) — Volatile Startup Fallback:**
  * In [`server/src/standalone.js`](../server/src/standalone.js), if `node:sqlite` fails to load or open `SQLITE_PATH` (for example due to an incompatible Node version, missing directory permissions, or a corrupted database path), the server logs `[STORAGE] Native SQLite unavailable (...). Falling back to In-Memory storage.` and switches to `MemoryStorageAdapter`.
  * In this fallback mode, all writes (users, invites, groups, facilities, and configuration changes) are stored only in process memory and are permanently lost on restart. Always inspect startup logs to confirm `[STORAGE] Native SQLite persistent database initialized at ...`.
* **Standalone Demo Facility Re-Seeding (`FAC-001` through `FAC-006`):**
  * On every startup, [`server/src/standalone.js`](../server/src/standalone.js) reads `FACILITY_REGISTRY` (falling back to legacy `FACILITIES_LIST`) and checks for the six built-in demo facilities (`FAC-001` through `FAC-006`).
  * Any missing demo facility ID is automatically re-inserted, and the updated array is written to **both** `FACILITY_REGISTRY` and `FACILITIES_LIST`. Consequently, deleting `FAC-001` through `FAC-006` in a standalone or Docker deployment will cause them to reappear on the next process restart.

---

## 6. Cross-Platform Flutter Client (Android, iOS, Windows & Web)

Located in [`client/`](../client/) (source in [`client/lib/`](../client/lib/)). Provides mission-critical resilience when field internet connectivity is degraded. **Android** is the primary target with full native capabilities; **iOS**, **Windows**, and **Web** are secondary targets with explicit platform limits (no OTA APK install or Android DND override; Windows and Web degrade gracefully from FCM push to local polling; `macos/` and `linux/` runners are not maintained).

* **Interactive Command Map (`flutter_map` + ArcGIS)**: Renders dark gray ArcGIS tile layers (`World_Dark_Gray_Base` and `World_Dark_Gray_Reference`) with GeoJSON hazard polygons and facility pins color-coded by live threat status.
* **Offline SQLite & Web Session Cache**: Synchronizes the complete enterprise facility catalog and group hierarchy via `/api/sync/catalog` into local SQLite (`sqflite` on Android/iOS, `sqflite_common_ffi` on Windows). Web uses an ephemeral in-memory session cache because `sqflite` targets mobile/desktop runtimes.
* **Tiered Alarms, Bundled WAV Tones & Native Overrides**: 4-level + Off alert profiles (`critical`, `urgent`, `standard`, `subtle`, `off`), per-event routing, full-screen alarm overlay, 8 bundled offline WAV tones, Android `STREAM_ALARM`/DND bypass & OTA APK updates, and iOS Critical Alerts.
* **Situation Report (SitRep) Copy**: Formats clean, multi-line situation summaries ready for pasting into Slack, Microsoft Teams, or SMS dispatch.
* **Quick Run** (see [`client/README.md`](../client/README.md) for Firebase, signing, and platform setup):
  ```bash
  cd client
  flutter pub get
  flutter run -d android   # Primary; also supports -d windows / -d chrome / -d ios
  ```

---

## 7. Complete Application Lifetime & Operational Guide

For step-by-step operator instructions across every Web Command Center control, see the [Web Command Center User Guide](WEB_USER_GUIDE.md).

### 1. Installation & Initial Configuration
1. Clone the repository and install root dependencies: `npm install`.
2. Run the interactive installer: `npm run setup` (or configure `.env` and run `docker compose up -d --build`).
3. Access your web dashboard URL (e.g. `https://your-worker.workers.dev` or `http://localhost:8787`).

### 2. First-Time Bootstrap Admin Login
1. On the login screen, open the **Team Sign-In** tab, click **Continue with Google**, and sign in using the email set in `BOOTSTRAP_ADMIN_EMAIL`.
2. The server recognizes the bootstrap email and instantly promotes the user to **Administrator**.
3. All five navigation tabs (**Map**, **Locations**, **Users**, **History**, **Settings**) are available, including admin-only panels in **Users** and the **Feed Endpoints** / **Dispatchers** screens inside **Settings**.
*(Alternative: Switch to the **Admin API Key** tab to log in directly using your master `ADMIN_API_KEY`).*

### 3. User Management & Onboarding
* **Configuring Registration Policy**: In **Users > User Registration & Access Gate Policy**, select `Invite-Only`, `Domain Allowlist`, or `Open Registration` and click **Update Access Policy**.
* **Inviting New Team Members**: In **Users > Pre-Approved Email Invites (Allowlist)**, enter one or more email addresses and select a role (`User (Standard)` or `Administrator`). Invited users are approved immediately on their first sign-in.
* **Reviewing Pending Registrations & Offboarding**: In **Users > User Directory & Active Accounts**, approve pending accounts (**Approve User** / **Approve Admin**) or deactivate departing staff to revoke access immediately.

### 4. Facility Directory & Hierarchy Setup
* **Organizing Groups**: In **Locations > Hierarchical Alert Groups**, click **Add Group** to build nested regional groups up to 20 levels deep (e.g. `Global > Americas > East Coast > Carolinas > Charleston District`), or click **Edit Hierarchy** to drag-and-drop folders in batch mode. Automated cycle detection prevents circular links.
* **Adding Facilities**: In **Locations > Registered Facility Directory**, click **Add Facility** to enter a facility with address auto-suggest or coordinates, use **Edit Grid** for inline batch edits, or click **CSV Template** and **Import CSV** to upload your facility inventory. Click **Resolve & Enrich Codes** to populate missing NWS zone and county codes.

### 5. Multi-Hazard Sensitivity & Outbound Gateway Settings
The **Settings** tab provides a four-screen workflow (**Alerts**, **Dispatch**, **Feed Endpoints**, **Dispatchers**)—see [Settings View in the Web Command Center User Guide](WEB_USER_GUIDE.md#6-settings-view-4-screen-configuration--drills):
* **Personal Alerts (`Settings > Alerts`)**: Choose a posture preset (`High-Alert (24/7)`, `Balanced`, `Critical Only`), assign urgency levels (`Critical`, `Urgent`, `Standard`, `Subtle`, `Off`), configure Quiet Hours, Snooze, and All-Clear notices, and tune per-feed sensitivity thresholds (USGS earthquake magnitude/radius, NIFC wildfire standard `5.0 mi` / Red Flag `15.0 mi` buffers, NHC tropical proximity buffer, SPC/WPC convective risk levels).
* **Personal Dispatch (`Settings > Dispatch`)**: Inspect connected Flutter mobile/desktop devices, test push delivery, and route urgency levels to personal Email, Telegram, WhatsApp, or Signal destinations.
* **Global Feed Endpoints (`Settings > Feed Endpoints`, Admin)**: Enable/disable scheduled alerting feeds, set the NWS compliance email, manage the write-only AirNow API key, and run per-feed live tests.
* **Global Dispatchers (`Settings > Dispatchers`, Admin)**: Configure Push (FCM v1), Email (**Amazon SES**, **SMTP**, **Resend**, **SendGrid**, or **Postmark**), Telegram, WhatsApp, and Signal gateways with write-only secret storage, and click **Send Test** on each gateway to verify delivery.

### 6. Simulated Alert Drills & Testing
Under **Settings > Dispatchers > Simulated Alert Drills**:
* Click **Launch Drill** and confirm the **Dispatch Emergency Drill** dialog.
* Mission Control sends a clearly labeled `custom` scenario drill (`⚠️ DRILL / TEST ALERT: Facility Emergency Preparedness`) via `POST /api/admin/drill` across all enabled notification channels.
* For custom scenario payloads or automated testing, use `POST /api/admin/drill` or the `trigger_emergency_drill` MCP tool (see [AI Agent & MCP Guide](AI_AGENT_API_GUIDE.md)).

### 7. Daily Operations, Airspace/Tropical Monitoring & SitRep Sharing
* In the **Map** tab, monitor facility status pins and triage alerts in the **Active Hazard Feed** using scope pills (**All Threats**, **Inland**, **Marine & Tropical**), search, severity chips (**Critical**, **Urgent**, **Standard**, **Notice**), tracked facility filtering, and **Recent All-Clear Resolutions**.
* Open **Tropical Track Options** (`flyout-tropical`) in the map layer dock to toggle active NHC tropical tracks, **Model Tracks (Spaghetti)** (the forecast track of each model), and **Past Track Positions** with a configurable history window.
* Enable the **Flights** layer to filter live ADS-B aircraft using wildcard chips (`callsign`, `reg`, `hex`, `squawk`, `type`, `airline`, `any`), `OR`/`AND` matching, and quick status pills (**Emergency**, **Military**, **Airborne**, **Ground**).
* Click **Copy SitRep** in the Active Hazard Feed header to copy a formatted summary for Slack, Teams, or leadership briefings (Administrators can open the split menu `▾` and click **Email SitRep**).
* Review the last 7 days of dispatches and resolved alerts in the **History** tab, and inspect interactive pipeline diagnostics at `/pipeline` ([`docs/pipeline_explorer.html`](pipeline_explorer.html)).

### 8. Maintenance, Updates & Cloudflare Free-Tier Safety
* **Zero Maintenance Worker**: Feed ingestion runs automatically every 5 minutes via Cloudflare cron triggers.
* **KV Free-Tier Optimization**: Telemetry delta-writing ensures that when hazard feeds are unchanged, zero KV writes occur. Daily writes remain under 75/day (well below Cloudflare's 1,000 writes/day free quota).
* **Updating the Codebase**: Pull updates with `git pull`, run `npm run build:ui` whenever frontend, design-token, or pipeline explorer sources change to regenerate and sync assets (`web/style.css` tokens, `client/lib/design_tokens.g.dart`, `web/app.js`, `web/assets/*.js`, `web/pipeline_explorer.html`, `server/src/ui.js`, and `server/src/ui-fonts.js`), run `npm run verify` to validate UI sync in non-mutating mode (`node scripts/sync-ui.mjs --check`) alongside lint, audits, and tests, commit any changes, then deploy with `npm run deploy` (or `docker compose up -d --build`).

---

## 8. Automated Testing, Verification & Versioning

### Node.js & Flutter Test Suites

Run all **62** native Node.js test suites (`node --test`, zero external test-runner dependencies):
```bash
npm test
```

* **Server & Tooling Suites (`server/tests/`, 24 files)**:
  * [`server/tests/server.test.js`](../server/tests/server.test.js): Spatial/physics engines, 100% rollup, 20-level hierarchy cycle checks, auth/approval gate, feeds, and API handlers.
  * [`server/tests/csp-connect-src.test.js`](../server/tests/csp-connect-src.test.js): CSP `connect-src` allowlist assertions (NWS, Photon, Telegram), `MOBILE_AUTH_CSP` scope guard, and automated `web/src/` external `fetch()` origin parity check.
  * [`server/tests/doc-sync.test.js`](../server/tests/doc-sync.test.js): Structured docs metadata tables, banned stale strings, link & anchor hygiene, `README.md` script/utility parity, `package.json` vs `scripts/verify.mjs` test-list parity, inventory count guards, `client/README.md` signing doc checks, and repository hygiene checks ensuring zero files under `graft/` or `pr-assets/` are tracked while all 55 legitimate `client/` binary assets remain intact.
  * [`server/tests/audit-scripts.test.js`](../server/tests/audit-scripts.test.js): Unit tests for consolidated inline-handler and audit utilities.
  * [`server/tests/verify-scripts.test.js`](../server/tests/verify-scripts.test.js): End-to-end fixture tests for `audit-handlers.mjs`, `audit-dom-ids.mjs`, and `verify.mjs` (including Graft CLI detection/skip/failure behavior).
  * [`server/tests/weather-check.test.js`](../server/tests/weather-check.test.js): The `WeatherCheck` Durable Object: overlapping checks, a stuck object, and falling back to the Worker.
  * [`server/tests/health.test.js`](../server/tests/health.test.js): When each problem notice is sent and ended, what is saved, privacy, and that alerts still go out when health storage is broken.
  * [`server/tests/health-page.test.js`](../server/tests/health-page.test.js): The Health page numbers, the public status, and who may see them.
  * [`server/tests/sent-lists.test.js`](../server/tests/sent-lists.test.js): Alerts and endings are sent once when KV is out of saves, after an update, after the Worker takes over, and with broken object storage.
  * [`server/tests/web-requests.test.js`](../server/tests/web-requests.test.js): How often each source is fetched, how many web requests a check makes with many storms, and the remembered app version.
  * [`server/tests/held-alerts.test.js`](../server/tests/held-alerts.test.js): Phones Google refuses, alerts held until a phone reconnects, and the catch-up message.
  * [`server/tests/android-channel-sync.test.js`](../server/tests/android-channel-sync.test.js): 7-field Android notification channel ID parity, per-device `androidChannels` registration/preservation, and resolved `standard` tier settings test pushes.
  * [`server/tests/map-data.test.js`](../server/tests/map-data.test.js): Flight sources, limits, usage and the write-only key, rotating storms from NOAA's ProbSevere files, and that a slow file can't delay a weather check.
  * [`server/tests/storm-models.test.js`](../server/tests/storm-models.test.js): Hurricane model tracks are exactly what the National Hurricane Center's files say, or absent.
  * [`server/tests/jwt.test.js`](../server/tests/jwt.test.js): Firebase RS256 JWKS verification, `kid` rotation handling, and per-`kid` `CryptoKey` caching.
  * [`server/tests/lifecycle.test.js`](../server/tests/lifecycle.test.js): Extracted alert lifecycle evaluator, VTEC/seriesKey deduplication, escalation, extension, expansion, and All-Clear resolution guards.
  * [`server/tests/notification-history.test.js`](../server/tests/notification-history.test.js): Bounded 7-day `NOTIFICATION_HISTORY` ring buffer, secret scrubbing, tenant filtering, and cursor pagination.
  * [`server/tests/settings_4screen_live_tests.test.js`](../server/tests/settings_4screen_live_tests.test.js): End-to-end tests for the 4-slice settings API (`SYSTEM_FEEDS`, `SYSTEM_DISPATCHERS`, `USER_ALERTS:<uid>`, `USER_CONTACTS:<uid>`), test probes, and rate limits.
  * [`server/tests/standalone-config.test.js`](../server/tests/standalone-config.test.js): Standalone Node.js startup configuration, `.env` precedence, fail-closed auth defaults, and SQLite/storage initialization checks.
  * [`server/tests/backup-scripts.test.js`](../server/tests/backup-scripts.test.js): Online SQLite (`backup-sqlite.mjs`) and Cloudflare KV (`backup-kv.mjs`) disaster recovery backup scripts.
  * [`server/tests/mcp-contract.test.js`](../server/tests/mcp-contract.test.js): MCP stdio server JSON-RPC contract, 12-tool schema parity, and dynamic `version.json` loading.
  * [`server/tests/web-auth-polling.test.js`](../server/tests/web-auth-polling.test.js): Web auth interceptor 401 single-flight refresh, Firebase `onIdTokenChanged` startup wiring, and alert polling error surfacing.
  * [`server/tests/tornado-warning-normalization.test.js`](../server/tests/tornado-warning-normalization.test.js): Tornado Warning event key normalization in tier and rule lookups.
  * [`server/tests/quiet-hours-gate-parity.test.js`](../server/tests/quiet-hours-gate-parity.test.js): Cross-platform `shared/quiet-hours-gate-parity.json` fixture verification for `resolveQuietHoursAndSnoozeGate` (DST transitions, overnight windows, `bypassLevels`, and `snooze`).
* **Web Command Center Suites (`web/tests/`, 38 files)**:
  * `incremental_render.test.js`, `geocoder.test.js`, `batch_zone_enrichment.test.js`, `design_tokens.test.js`, `flights_filter_cache.test.js`, `polling.test.js`, `modal_controller.test.js`, `layer_dock.test.js`, `legacy_settings_payload.test.js`, `map_resilience.test.js`, `on_demand_map_layers.test.js`, `admin_groups_tree.test.js`, `api_request.test.js`, and `settings_4screen.test.js` (plus additional UI/map suites auto-discovered by `scripts/run-tests.mjs`).

* **Flutter Client Suite (`client/test/`, 26 files)**:
  ```bash
  cd client && flutter test
  ```
  Covers alarm overlays, alert store & deep links, alert tiers, design tokens & settings theme, map polygon rendering, mobile triage, onboarding/auth gate, recovery/settings validation, startup performance, and sync status. See [`client/README.md`](../client/README.md) for per-file details.

### Full Verification Pipeline (`npm run verify` / `npm run check`)

Run the 8-step verification pipeline before opening a pull request or deploying:
```bash
npm run verify
```

[`scripts/verify.mjs`](../scripts/verify.mjs) executes these **8 steps** (steps 0 through 7) in order and exits non-zero on the first failure:
0. **Biome Strict Lint & Format (`runBiomeChecks`)**: Runs `biome lint --error-on-warnings` and `biome format` across tracked JavaScript/ESM sources when `biome.json` is present.
1. **Non-Mutating UI Sync Check (`node scripts/sync-ui.mjs --check`)**: Verifies all generated UI outputs (`web/style.css`, `client/lib/design_tokens.g.dart`, `web/app.js`, `web/assets/*.js`, `web/pipeline_explorer.html`, `server/src/ui.js`, and `server/src/ui-fonts.js`) are in sync without modifying disk files.
2. **UI Wiring, Accessibility, CSS, Outbound Fetch & Workflow Timeout Audits (`audit-handlers.mjs`, `audit-dom-ids.mjs`, `audit-a11y-labels.mjs`, `audit-css.mjs`, `audit-outbound-fetch.mjs`, `audit-workflow-timeouts.mjs`)**: Verifies every inline HTML/template event handler is exposed on `window.*`, every `document.getElementById(...)` target exists, every toggle/form control/icon-only button has a programmatic accessible label and no generic `<div>` sets prohibited ARIA labels, no duplicate `(context, selector)` CSS rules exist in `web/style.css`, every outbound `fetch()` call under `server/` and `mcp/` uses an explicit timeout budget, and every job in `.github/workflows/*.yml` declares an explicit integer `timeout-minutes` value (`<= 60`).
3. **API Documentation & Link Audit (`node scripts/audit-api-docs.mjs`)**: Verifies every `/api/*` route in `server/src/index.js` is documented in `docs/AI_AGENT_API_GUIDE.md` with no ghost routes or local filesystem URIs.
4. **Environment Variable & Client Version Parity (`node scripts/check-config.mjs --docs-only`, `node scripts/check-client-version.mjs`)**: Verifies all `env.*` / `process.env.*` keys referenced under `server/src/` and `mcp/` match `.env.example` and `docs/SYSTEM_SPECIFICATION.md`, and verifies `client/pubspec.yaml` declares valid `X.Y.Z+N` syntax matching fallback defaults in `client/lib/services/update_service.dart`.
5. **Repository Hygiene, Secret-Pattern Scan & Ruleset Template Validation (`runHygieneAudit`, Step 5b `validateRulesetTemplates`)**: Scans tracked and staged files for forbidden local artifacts (`*.tmp`, `.env`, `server/wrangler.toml`, `client/android/local.properties`, keystores) and plaintext secret patterns, then validates all checked-in `.github/rulesets/*.json` templates in Step 5b (`validateRulesetTemplates`).
6. **Native Node.js Test Execution (`node scripts/run-tests.mjs`)**: Executes the exact same **62** Node.js test files auto-discovered across `server/tests/` and `web/tests/`.
7. **Optional Local Graft Context Graph Rebuild (`graft build`)**: Generates the local-only, gitignored `graft/` graph on demand when the `graft` CLI is installed, or logs a clean skip notice when absent.

In CI ([`.github/workflows/ci.yml`](../.github/workflows/ci.yml), `server-and-web` job), after `npm run verify` and the Wrangler dry-run check, GitHub Actions also runs the live Playwright + axe-core WCAG 2.2 SC 2.5.8 target-size regression audit (`PW_A11Y_PREFIX=/tmp/pw-a11y node scripts/audit-target-size.mjs`).

### Standalone Script Usage Guide (`scripts/`)

| Script | Invocation | Purpose & Options |
| :--- | :--- | :--- |
| `audit-handlers.mjs` | `node scripts/audit-handlers.mjs` | Scans `web/index.html` and `web/src/` for inline event handlers (`onclick`, `onchange`, etc.) and verifies each is exposed on `window.*` in `web/src/` and built `web/app.js` *(consolidates the former `audit-all-handlers.mjs`; uses shared helpers in `audit-utils.mjs`)*. |
| `audit-dom-ids.mjs` | `node scripts/audit-dom-ids.mjs` | Verifies every `document.getElementById("...")` call in `web/src/` resolves to a static ID in `web/index.html` or a dynamic ID assigned in JS templates. |
| `audit-a11y-labels.mjs` | `node scripts/audit-a11y-labels.mjs` | Scans `web/index.html`, `docs/pipeline_explorer.html`, and `web/src/` templates for unlabeled `.switch-toggle` checkboxes, unlabeled form controls, unlabeled icon-only buttons, and prohibited `aria-label`/`aria-labelledby` attributes on generic `<div>` elements without a role. |
| `audit-css.mjs` | `node scripts/audit-css.mjs` | Parses `web/style.css` by at-rule context (`@media`, `@keyframes`, `@supports`, `@layer`, `@container`, etc.) and fails with file and line numbers if any `(context, selector)` pair is duplicated. |
| `audit-outbound-fetch.mjs` | `node scripts/audit-outbound-fetch.mjs` | Static audit that rejects raw `fetch()` calls in `server/src/` (outside `server/src/http.js`, generated `server/src/ui.js`, and inline browser `<script>` templates) and untimed `fetch()` calls in `mcp/server.mjs`. |
| `audit-workflow-timeouts.mjs` | `node scripts/audit-workflow-timeouts.mjs` | Static audit enforcing explicit job-level integer `timeout-minutes` (`<= 60`) on every job across `.github/workflows/*.yml`. |
| `audit-target-size.mjs` | `PW_A11Y_PREFIX=/tmp/pw-a11y node scripts/audit-target-size.mjs` | Live Playwright + axe-core WCAG 2.2 SC 2.5.8 (`target-size`) regression audit serving `web/` with mock APIs across dark desktop, dark modal, and light desktop views to assert `>= 24x24` CSS px targets and zero clear-button overlap across all 7 shared control classes. |
| `audit-api-docs.mjs` | `npm run audit:api-docs` (or `node scripts/audit-api-docs.mjs`) | Audits `/api/*` route parity between `server/src/index.js` and `docs/AI_AGENT_API_GUIDE.md`, and checks `docs/` + `README.md` for ghost routes or local filesystem URIs. |
| `audit-utils.mjs` | *(library imported by `scripts/audit-*.mjs`)* | Shared deterministic recursive file-traversal and source-scanning helper utilities used by frontend and workflow audit scripts. |
| `check-config.mjs` | `npm run check:config` / `npm run check:env-docs` | Validates local `.env` readiness (`check:config`) or checks env-var documentation parity across `server/src/` and `mcp/` without requiring `.env` (`node scripts/check-config.mjs --docs-only`). |
| `check-client-version.mjs` | `npm run check:client-version` (or `node scripts/check-client-version.mjs`) | Verifies `client/pubspec.yaml` declares valid `X.Y.Z+N` SemVer + integer build syntax and matches fallback `APP_VERSION` / `APP_BUILD` defaults in `client/lib/services/update_service.dart` (it does not compare against `version.json`, which `bump-version.mjs` keeps in step). |
| `scan-secrets.mjs` | `npm run lint:secrets` (or `node scripts/scan-secrets.mjs [--staged]`) | Cross-platform Node-native scanner checking tracked or `--staged` files (used by `.husky/pre-commit`) for plaintext credentials and forbidden local artifacts (`*.tmp`, `.env`, `server/wrangler.toml`, `client/android/local.properties`, keystores). |
| `run-tests.mjs` | `npm test` / `npm run test:bench` (or `node scripts/run-tests.mjs [dirs...] [--benchmarks]`) | Shared cross-platform Node test discovery runner that recursively discovers `*.test.js` (or `*.bench.js` with `--benchmarks`) under target directories (defaulting to `server/tests` and `web/tests`) and executes `node --test`. |
| `verify.mjs` | `npm run verify` (or `node scripts/verify.mjs [--validate-rulesets \| --check-ruleset-drift [--warn-only]]`) | Unified 8-step verification pipeline combining Biome checks, non-mutating UI sync, static audits, API/env/client-version checks, hygiene & Step 5b ruleset validation, native tests, and optional local `graft` rebuild. |
| `generate-tokens.mjs` | `node scripts/generate-tokens.mjs [--check]` | Zero-dependency design-token code generator transforming `shared/design-tokens.json` into the generated CSS custom-property block in `web/style.css` and Dart constants in `client/lib/design_tokens.g.dart` (`--check` verifies parity without writing). |
| `build-ui.mjs` | `node scripts/build-ui.mjs` | Bundles and minifies `web/src/main.js` via `esbuild` with ESM code splitting into `web/app.js` and lazy chunks in `web/assets/*.js` (sourcemaps opt-in via `DEBUG_SOURCEMAPS=1\|true\|yes`). |
| `sync-ui.mjs` | `npm run build:ui` / `npm run check:ui` (or `node scripts/sync-ui.mjs [--check]`) | Runs `generate-tokens.mjs` and `build-ui.mjs`, minifies `web/index.html` and `web/style.css`, syncs `docs/pipeline_explorer.html` to `web/pipeline_explorer.html`, and inlines all assets + SHA-256 ETags into `server/src/ui.js` and `web/fonts/*.woff2` into `server/src/ui-fonts.js` (`--check` verifies non-mutatingly). |
| `env-utils.mjs` | *(library imported by CLI scripts)* | Shared `.env` parsing and loading helpers supporting first-`=` splitting and `file-only`, `file-over-env`, and `env-over-file` precedence modes. |
| `backup-sqlite.mjs` | `node scripts/backup-sqlite.mjs [output_path] [--source <path>] [--out <path>] [--no-verify]` | Creates an online SQLite snapshot using Node 26 native `node:sqlite` (`VACUUM INTO`) without requiring the `sqlite3` CLI, defaults output to `<source_dir>/backup_<UTC_TIMESTAMP>.db`, automatically sets POSIX `0o600` permissions on non-Windows hosts, and runs `PRAGMA integrity_check` before atomic rename. |
| `backup-kv.mjs` | `node scripts/backup-kv.mjs [output_path] [--binding HAZARD_KV] [--namespace-id <id>] [--env <name>] [--prefix <prefix>] [--remote \| --local] [--cwd <dir>] [--out <path>]` | Exports all keys and values from Cloudflare `HAZARD_KV` into a single JSON bundle via Wrangler v4 space-separated commands (`wrangler kv key list` and `wrangler kv key get`), defaults output to `./data/backups/kv_backup_<UTC_TIMESTAMP>.json`, and automatically enforces POSIX `0o600` permissions on non-Windows hosts. |
| `generate-alert-tones.mjs` | `node scripts/generate-alert-tones.mjs` | Synthesizes all 8 offline PCM WAV alert tones (4 chimes + 4 alarm tones) into `client/assets/audio/`, `client/android/app/src/main/res/raw/`, and `client/ios/Runner/Sounds/`. |
| `build-tornado-history.mjs` | `node scripts/build-tornado-history.mjs` | Downloads NOAA's tornado list and writes one small file for each year to `web/public/tornadoes/`. Run it each spring. |
| `bump-version.mjs` | `npm run version:bump` or `node scripts/bump-version.mjs --set-version 2.130` | Increments `version.json` minor build counter by `+0.1` (or sets an explicit version via `--set-version` / `BUILD_VERSION`), injects it into `web/index.html`, `web/app.js`, `web/src/constants.js`, and `docs/pipeline_explorer.html`, sets the matching Flutter version in `client/pubspec.yaml` and `client/lib/services/update_service.dart` (raising the Android build number by one), and runs `scripts/sync-ui.mjs`. |
| `setup.mjs` | `npm run setup` (or `node scripts/setup.mjs`) | Interactive, resumable Cloudflare Workers installer handling `.env` setup, `server/wrangler.toml` bootstrapping, `HAZARD_KV` provisioning, `wrangler secret put`, and initial Worker deployment. |
| `deploy.mjs` | `npm run deploy` (or `node scripts/deploy.mjs`) | Checks local `server/wrangler.toml`, enforces a clean git working tree, runs `npm run verify`, loads `CLOUDFLARE_API_TOKEN` from environment or `.env`, and runs `npx wrangler deploy` in `server/` (version bumping is decoupled: run `npm run version:bump` and commit before deploying). |

### Versioning Policy & Release History

Version metadata is intentionally scoped by component rather than forced into a single lockstep number. Before tagging or cutting a release, record user-visible changes in root [`CHANGELOG.md`](../CHANGELOG.md) (Keep a Changelog format) and update the appropriate component version file(s):

| File | Current Value | Scope & Ownership | How It Is Updated |
| :--- | :--- | :--- | :--- |
| [`version.json`](../version.json) | `2.125` | Web Command Center & Worker deployment build version (displayed in UI footer/diagnostics and cache-busting query strings). | Automatically incremented by `scripts/bump-version.mjs` (`npm run version:bump`), which propagates it to `web/index.html`, `web/app.js`, `web/src/constants.js`, `docs/pipeline_explorer.html`, `client/pubspec.yaml`, and `server/src/ui.js`; commit the updated files before running `npm run deploy` (`scripts/deploy.mjs` does not bump versions). |
| [`package.json`](../package.json) | `2.0.0` | Monorepo root package version. | Manually bumped on major/minor platform milestones (SemVer). |
| [`server/package.json`](../server/package.json) | `2.0.0` | Server workspace package version. | Manually kept aligned with root `package.json` on platform milestones. |
| [`client/pubspec.yaml`](../client/pubspec.yaml) | `2.125.0+3` | Flutter client `major.minor.patch+build` version. | `npm run version:bump` keeps the Flutter version in step with `version.json` (`2.125` becomes `2.125.0+N`) and raises the build number `N`, together with the fallback defaults in `client/lib/services/update_service.dart` (enforced by `npm run check:client-version` in CI and `npm run verify`). Automated Android APK releases in `.github/workflows/release-android-apk.yml` trigger only on matching SemVer tags (`vX.Y.Z`, failing fast on mismatch) and read `APP_VERSION`/`APP_BUILD` directly from `client/pubspec.yaml`; manual `workflow_dispatch` runs default to `draft: true` (with optional `prerelease`). |
| [`mcp/server.mjs`](../mcp/server.mjs) | `2.125` *(from `version.json`)* | MCP stdio server `serverInfo.version` returned during JSON-RPC `initialize`. | Loaded dynamically from `version.json` at startup via `loadServerVersion()` (returning `2.125`, with fallback `0.0.0` if `version.json` is missing or unreadable). |

### Verified Test Assertions
* ✅ **Spatial Engine**: Haversine distance calculations and ray-casting point-in-geometry accuracy.
* ✅ **Physics Engine**: USGS GMPE earthquake attenuation scaling ($M3.0$ floor to $M5.5$ depth attenuation), wildfire Red Flag buffer expansion ($5\text{ mi} \rightarrow 15\text{ mi}$), storm forward vector threat corridors, tornado detection classification (`classifyTornadoDetection`), and severe hail damage threat classification (`classifyHailDamageThreat`).
* ✅ **Strict 100% Rollup**: Collapses to group only when 100% of facilities in that group are affected; verifies non-rollup on partial impacts.
* ✅ **Hierarchy Validation**: Cycle detection preventing infinite tree loops and enforcement of maximum 20-level depth.
* ✅ **Auth, Polling & Approval Gate**: Enforces `403` lockout on pending users, auto-promotion of `BOOTSTRAP_ADMIN_EMAIL`, constant-time `ADMIN_API_KEY` verification, single-flight 401 token refresh, and visibility-aware polling.
* ✅ **Web UI, Docs & Tooling**: Validates incremental Leaflet rendering, accessible modal stacking, map resilience fallbacks, layer dock controls, API/env/doc-sync parity, and verification scripts.

### Pull Request Verification Media & Repository Hygiene

Temporary browser recordings (`.mp4`, `.webp`) and screenshots (`.png`) generated during pull request verification must **never** be committed to Git branches (such as the legacy `stitch/pr-assets` branch).

* **Ephemeral GitHub Actions Artifacts ([`.github/workflows/pr-verification.yml`](../.github/workflows/pr-verification.yml))**:
  * Runs `pr-verification-media` only on manual `workflow_dispatch` or on pull requests labeled `capture-media`, uploading `.mp4`, `.webp`, and `.png` captures as ephemeral GitHub Actions artifacts with **`retention-days: 7`** (automatically expiring within the 14-day maximum retention window) and enforcing a **10 MiB** per-capture size cap.
  * Posts/updates a sticky PR comment (`<!-- pr-verification-media-summary -->`) only when one or more captures exist (`file_count != '0'`), linking reviewers directly to the workflow run's Artifacts panel with zero Git commits added for media.
  * Requires **synthetic test fixtures only** (`ops-demo@example.invalid`, temporary `DATA_DIR`, non-production keys)—never include live operator emails, real facility addresses, or API tokens in any recording or screenshot.
  * Runs `pr-media-guardrail` on every pull request to `main` and every push to `stitch/pr-assets` to reject pushes or PRs targeting `stitch/pr-assets` and any commit adding files under `pr-assets/` (also gitignored in [`.gitignore`](../.gitignore)), while confirming all 55 legitimate tracked application assets under `client/` (including `client/assets/images/` and `client/android/app/src/main/res/raw/*.wav`) remain intact.
* **Automatic Actions-Based Cleanup (Active Guardrail for Private Free-Plan Repositories)**:
  * [`.github/workflows/cleanup-pr-assets-branch.yml`](../.github/workflows/cleanup-pr-assets-branch.yml) automatically deletes `origin/stitch/pr-assets` and any remote head matching `*pr-assets*` on **`push`** to `stitch/pr-assets` or `**/pr-assets*`, on a **daily `schedule`** sweep, and via manual **`workflow_dispatch`** (supporting `dry_run: true` for non-destructive audits).
  * Before deleting any matching remote branch, the workflow verifies zero reachability from `origin/main` (`git merge-base --is-ancestor`) and all release tags (`git tag --contains`), deletes only verified unreachable refs using `contents: write`, confirms `git ls-remote` returns empty output, and writes a concise `GITHUB_STEP_SUMMARY` listing deleted refs, commit counts, and a pointer to ephemeral artifacts in [`.github/workflows/pr-verification.yml`](../.github/workflows/pr-verification.yml).
* **GitHub Repository Ruleset Templates, Validation & Drift Check**:
  * Version-controlled ruleset templates under `.github/rulesets/` are validated in CI by `npm run verify` (`scripts/verify.mjs --validate-rulesets`):
    * [`.github/rulesets/block-pr-assets.json`](../.github/rulesets/block-pr-assets.json): Blocks branch creation and updates on `refs/heads/stitch/pr-assets` (`bypass_actors: []`).
    * [`.github/rulesets/protect-main.json`](../.github/rulesets/protect-main.json): Protects `~DEFAULT_BRANCH` (`main`) with `bypass_actors: []`, `deletion`, `non_fast_forward`, and `required_status_checks` (`strict_required_status_checks_policy: false`) requiring all five unconditional GitHub Actions checks pinned to `integration_id: 15368`: `Server & Web (Node 26)`, `Flutter Client`, `Docker Image Build`, `Gitleaks Secret Scan`, and `Block Git PR Media & Verify Repo Hygiene`.
  * **Why `pull_request` is intentionally omitted**: A GitHub `pull_request` rule blocks direct fast-forward pushes to `main` unless an `always` bypass actor is added—which would also let that actor bypass `required_status_checks`, `non_fast_forward`, and `deletion`. Omitting `pull_request` preserves `bypass_actors: []` for everyone while supporting the solo maintainer's local fast-forward release workflow. Because `require_code_owner_review` and `required_review_thread_resolution` belong to the `pull_request` rule, [`.github/CODEOWNERS`](../.github/CODEOWNERS) remains advisory rather than merge-blocking on GitHub.
  * **Local fast-forward release workflow**: Place the final merge commit on the pull request's branch, wait for all five required checks to pass on that exact commit SHA, and then fast-forward `main` to that commit (`git push origin <branch>:main` or fast-forward local `main` and push). GitHub accepts the push and marks the pull request as merged.
  * [`.github/workflows/ruleset-drift-check.yml`](../.github/workflows/ruleset-drift-check.yml) runs a strictly read-only (`contents: read`) drift check daily on `schedule`, on `workflow_dispatch`, and on `pull_request` / `push` to `main` changes affecting `.github/rulesets/**` or the workflow itself. It queries `GET /repos/StripedLens/farwarn/rulesets` and per-ruleset `GET /repos/StripedLens/farwarn/rulesets/<RULESET_ID>` details, verifying that every checked-in ruleset exists with `enforcement: active` and matching `target`, `conditions.ref_name`, and `rules`. All triggers—including `pull_request`—fail strictly on missing, inactive, or drifted rulesets (if a PR introduces a brand-new template, a maintainer creates the ruleset before merge and re-runs `Check Live GitHub Ruleset Drift` if needed).
  * Because CI never stores an admin write token, when drift is reported a maintainer applies or updates a ruleset one time via **Settings → Rules → Rulesets** or the GitHub CLI:
    * Create a missing ruleset: `gh api --method POST repos/StripedLens/farwarn/rulesets --input .github/rulesets/<FILE>.json`
    * Re-enable/update an existing ruleset: `gh api --method PUT repos/StripedLens/farwarn/rulesets/<RULESET_ID> --input .github/rulesets/<FILE>.json`
  * **Emergency ruleset disable / re-enable**: If an outage or urgent hotfix requires temporarily suspending `protect-main.json`, set `enforcement` to `disabled` in **Settings → Rules → Rulesets** or via `gh api --method PUT repos/StripedLens/farwarn/rulesets/<RULESET_ID> -f enforcement=disabled` (using the ruleset's payload with `enforcement: "disabled"`). Note that [`.github/workflows/ruleset-drift-check.yml`](../.github/workflows/ruleset-drift-check.yml) will fail and alert until the ruleset is restored to `active` via Settings or `gh api --method PUT repos/StripedLens/farwarn/rulesets/<RULESET_ID> --input .github/rulesets/protect-main.json`.
  * There is no ruleset for files under `pr-assets/`: GitHub documents its file path rule for private and internal repositories only. The `pr-media-guardrail` job above rejects those files in pull requests instead.
  * On private GitHub Free-plan repositories, GitHub's Repository Rulesets API returns `HTTP 403`, so maintainers should rely on the automatic Actions-based cleanup workflow above rather than attempting to apply rulesets via the API.
* **Health Watch Workflow ([`.github/workflows/health-watch.yml`](../.github/workflows/health-watch.yml))**: Asks FarWarn's public status every hour and fails when there is a problem. Does nothing without the `FARWARN_URL` secret.
* **Secret Scanning Workflow ([`.github/workflows/secret-scan.yml`](../.github/workflows/secret-scan.yml))**:
  * Runs on every `pull_request`, `push` to `main`, and manual `workflow_dispatch` with full git history (`fetch-depth: 0`).
  * Downloads and SHA-256-verifies pinned **Gitleaks `v8.30.1`** and executes `gitleaks git --config .gitleaks.toml --redact --verbose --no-banner` using [`.gitleaks.toml`](../.gitleaks.toml), followed by `npm run lint:secrets` (`scripts/scan-secrets.mjs`).
* **Dependabot Automated Updates ([`.github/dependabot.yml`](../.github/dependabot.yml))**:
  * Schedules **weekly** grouped minor and patch dependency updates for `github-actions` (`github-actions-minor-and-patch`), `docker` (`docker-minor-and-patch`), `npm` (`npm-minor-and-patch`), `pub` (`pub-minor-and-patch`), and `gradle` (`gradle-minor-and-patch`).
* **CODEOWNERS Guardrail Protection ([`.github/CODEOWNERS`](../.github/CODEOWNERS))**:
  * Assigns `@theamazingaustin` as code owner on changes to `/.github/CODEOWNERS`, `/.github/rulesets/`, `/.github/workflows/`, `/.github/dependabot.yml`, `/.gitleaks.toml`, `/.husky/`, `/.gitignore`, `/.dockerignore`, `/biome.json`, `/client/analysis_options.yaml`, `/package.json`, `/scripts/verify.mjs`, `/scripts/scan-secrets.mjs`, `/scripts/run-tests.mjs`, `/scripts/sync-ui.mjs`, `/scripts/check-config.mjs`, and `/scripts/audit-*.mjs`. Because [`.github/rulesets/protect-main.json`](../.github/rulesets/protect-main.json) intentionally omits the `pull_request` rule, `.github/CODEOWNERS` remains advisory rather than merge-blocking on GitHub.
