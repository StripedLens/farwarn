# Region Alerts Mission Control: Complete System Specification

**Document Version:** 1.0.0  
**Target Systems:** Cloudflare Workers (Edge), Node.js/Docker (Headless), Flutter (Android, Windows, iOS, Web)  
**Security Classification:** Restricted / Internal Operations

---

## Table of Contents
1. [External Accounts & APIs Matrix](#1-external-accounts--apis-matrix)
2. [Complete Variables, Secrets & Database Schema](#2-complete-variables-secrets--database-schema)
3. [User Interface & Access Control Specification](#3-user-interface--access-control-specification)
4. [Feed Scheduling, Parsing & Normalization Specifications](#4-feed-scheduling-parsing--normalization-specifications)
5. [Step-by-Step Installation & Deployment Walkthrough](#5-step-by-step-installation--deployment-walkthrough)
6. [Ingestion Roadmap & Candidate Feeds](#6-ingestion-roadmap--candidate-feeds)
7. [Model Context Protocol (MCP) Server Summary](#7-model-context-protocol-mcp-server-summary)

---

# 1. External Accounts & APIs Matrix

This section details every external account, credential, and API used by the system, including cost, rate limits, and acquisition steps.

### 1.1 Cloud Infrastructure & Push Services

| Service | Provider | Cost | Purpose | Credentials Needed |
| :--- | :--- | :--- | :--- | :--- |
| **Cloudflare Workers & KV** | Cloudflare | Free ($0/mo) | Edge hosting, cron runner, KV database, and API gateway | Account ID, API Token (Permissions: Workers Scripts:Edit, Workers KV:Edit) |
| **Firebase Cloud Messaging (FCM)** | Google Cloud | Free ($0/mo) | Universal zero-cost push relay for Android, iOS, and Web | `project_id`, `client_email`, `private_key` (from `service-account.json`) |
| **Apple Developer Program** | Apple | $99/year | Required only for distributing native iOS push alerts | APNs Authentication Key (`.p8` file), Key ID, Team ID, App Bundle ID |

#### How to Obtain Google Firebase Credentials (FCM v1):
1. Navigate to [console.firebase.google.com](https://console.firebase.google.com/) and create a free project: `region-alerts-app`.
2. Click **Project Settings (gear icon) > Service accounts**.
3. Under **Firebase Admin SDK**, select **Node.js** and click **Generate new private key**.
4. Download the generated `service-account.json`. Keep this file secure; the installer script will encrypt and upload it to Cloudflare Secrets.
5. *(For iOS only)* In the Firebase Console, go to **Project Settings > Cloud Messaging > Apple app configuration**, and upload your Apple `.p8` key.

---

### 1.2 Data Providers (Government & Scientific APIs)

| Feed | Agency | Cost | Auth Required? | Endpoint / Format |
| :--- | :--- | :--- | :--- | :--- |
| **NWS Active Alerts** | NOAA / National Weather Service | Free ($0) | **No** (Requires valid `User-Agent` with email) | `https://api.weather.gov/alerts/active?area={STATE}&status=actual&message_type=alert,update` (or nationwide `?status=actual&message_type=alert,update`, GeoJSON) |
| **NHC Storms & Cones** | NOAA / National Hurricane Center | Free ($0) | **No** | `https://www.nhc.noaa.gov/CurrentStorms.json`<br>`https://www.nhc.noaa.gov/gis/forecast/archive/{id}_5day_pgn.geojson` |
| **NOAA SPC Outlooks** | Storm Prediction Center | Free ($0) | **No** | `https://www.spc.noaa.gov/products/outlook/day1otlk_cat.lyr.geojson` |
| **NIFC Wildfires** | National Interagency Fire Center | Free ($0) | **No** | ArcGIS REST: `https://services3.arcgis.com/T4QMspbfLg3qTGWY/arcgis/rest/services/WFIGS_Interagency_Perimeters_Current/FeatureServer/0/query` |
| **USGS Earthquakes** | US Geological Survey | Free ($0) | **No** | `https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/all_day.geojson` |
| **EPA AirNow AQI** | EPA / AirNow | Free ($0) | **Yes (Free API Key)** | `https://www.airnowapi.org/aq/observation/latLong/current/?format=application/json&API_KEY={KEY}` |
| **USGS River Gauges** *(Map Only)* | USGS Water Data API | Free ($0) | **No** | `https://api.waterdata.usgs.gov/ogcapi/v1/collections/latest-continuous/items?bbox={W,S,E,N}&parameter_code=00065` (On-demand `/api/map/rivers`) |
| **NOAA Space Weather** | Space Weather Prediction Center | Free ($0) | **No** | `https://services.swpc.noaa.gov/products/alerts.json` |
| **NOAA CO-OPS Tides** *(Map Only)* | Center for Operational Oceanographic Products | Free ($0) | **No** | `https://api.tidesandcurrents.noaa.gov/api/prod/datagetter` (On-demand `/api/map/tides`) |
| **FEMA IPAWS-OPEN** | Federal Emergency Management Agency | Free ($0) | **No** | `https://www.fema.gov/api/open/v2/DisasterDeclarationsSummaries` |

#### How to Obtain the Free EPA AirNow API Key:
1. Visit [docs.airnowapi.org/account/request/](https://docs.airnowapi.org/account/request/).
2. Enter your name, organization, and email address.
3. Verification is instant; your API key will be displayed and emailed immediately.

---

### 1.3 Outbound Notification Gateways

| Channel | Provider | Cost | Credentials Needed |
| :--- | :--- | :--- | :--- |
| **Amazon SES v2 (API)** | AWS (Zero-Dependency SigV4) | ~$0.10 / 1,000 emails | `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `AWS_REGION` (`/^[a-z]{2}-[a-z]+-\d$/`), `EMAIL_FROM` |
| **SMTP Relay** | Standard SMTP / Public HTTPS Relay | Variable / Free tiers | `SMTP_HOST` (bare public host/IP), `SMTP_PORT` (`465`/`587` verified TLS), `SMTP_USER`, `SMTP_PASS`, `SMTP_RELAY_URL` (public `https:`), `EMAIL_FROM` |
| **WhatsApp Cloud API** | Meta for Developers | Free (First 1,000 conversations/mo free) | `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_TOKEN` (System User Permanent Token), `WHATSAPP_WEBHOOK_VERIFY_TOKEN` |
| **Telegram Bot API** | Telegram | Free ($0/mo) | `TELEGRAM_BOT_TOKEN` (from `@BotFather`), `TELEGRAM_CHAT_ID` |
| **Signal Messenger** | Public HTTPS `signal-cli-rest-api` Gateway | Free ($0/mo) | `SIGNAL_API_URL` (public `https:` URL), `SIGNAL_NUMBER`, `SIGNAL_RECIPIENT`, `SIGNAL_API_TOKEN` |

---

### 1.4 Outbound Security Policy & Direct SMTP Hardening

All operator-configurable outbound targets are protected by [`server/src/security/outbound.js`](../server/src/security/outbound.js) and [`server/src/dispatch/email.js`](../server/src/dispatch/email.js):

* **URL Scheme & Redirects**: `validateOutboundUrlSyntax` / `validateOutboundUrlPinned` enforce `https:` by default (`allowHttp = false`). Dispatchers and feed fetchers (`signal.js`, `email.js`, `ipaws.js`) set `redirect: "error"` on outbound `fetch` calls so HTTP redirects cannot bypass host validation.
* **Blocked Hostnames & Non-Public IP Ranges**: `isBlockedHostname` and `isBlockedIp` reject empty hosts, `localhost`, `*.localhost`, and non-public IPv4 (`0.0.0.0/8`, `10.0.0.0/8`, `100.64.0.0/10`, `127.0.0.0/8`, `169.254.0.0/16`, `172.16.0.0/12`, `192.168.0.0/16`, `224.0.0.0/4`, `240.0.0.0/4`) and IPv6 (`::`, `::1`, `::/96`, `::ffff:0:0/96`, `fc00::/7`, `fe80::/10`, `ff00::/8`) literals. `validateOutboundHostSyntax` additionally requires a bare hostname or IP without scheme, port, path, or credentials.
* **AWS Region Format**: `validateAwsRegion` validates `AWS_REGION` / `channels.email.region` against `/^[a-z]{2}-[a-z]+-\d$/` (e.g., `us-east-1`).
* **Runtime DNS Validation & DNS Pinning**: At dispatch/fetch time, `resolveAndValidateHostDns` enforces fail-closed hostname validation across both runtimes. On Node.js, it resolves hostnames via `node:dns/promises` (`dns.lookup(..., { all: true, verbatim: true })`), rejects targets that fail to resolve or resolve to any blocked IP, and pins the validated IP records into a custom Node.js `lookup` callback via `createPinnedLookup`, `validateOutboundUrlPinned`, and `validateOutboundHostPinned` to prevent DNS rebinding (TOCTOU) between validation and connection. On non-Node runtimes such as Cloudflare Workers, it runs fail-closed DNS-over-HTTPS (`A` and `AAAA`) queries via `resolveHostViaDoh` against `https://cloudflare-dns.com/dns-query` with a `5000ms` timeout, rejecting targets on DoH lookup failure, empty answers, or blocked IPs.
* **Configuration Save Validation (`POST /api/config`)**: Before persisting updates, `server/src/index.js` syntactically validates `ipaws.feedUrl`, `feeds.ipaws.feedUrl`, `channels.signal.apiUrl`, `channels.email.relayUrl`, `channels.email.host`, and `channels.email.region`, returning HTTP `400` with `{"error": "invalid_config", "message": "..."}` on failure.
* **Direct SMTP Hardening (`server/src/dispatch/email.js`)**:
  * Strictly parses and validates `MAIL FROM` and `RCPT TO` addresses (`parseAndValidateSmtpAddress`), rejecting ASCII control characters (`0x00`–`0x1F`, `0x7F`), malformed angle brackets, and whitespace.
  * Strips CR, LF, and NUL bytes (`[\r\n\0]`) from SMTP headers (`From`, `To`, `Subject`) to prevent header injection.
  * Enforces TLS certificate verification (`rejectUnauthorized: true` with `servername: safeHost`) on both direct TLS (`465`) and STARTTLS (`587`).
  * Applies RFC 5321 dot-stuffing (`dotStuffSmtpPayload`) to normalize line endings to CRLF and escape leading `.` lines before transmitting `DATA`.

---

# 2. Complete Variables, Secrets & Database Schema

### 2.1 Complete Environment Secrets & Configuration Variables Matrix

The system requires zero runtime external dependencies and supports deployment across Cloudflare Workers, Node.js standalone, and Docker containers. The table below documents all 66 environment configuration variables (including MCP client server variables):

| Variable Name | Type | Storage Location | Sensitivity | Default / Description |
| :--- | :--- | :--- | :--- | :--- |
| `PORT` | Number | Docker / Env | **LOW** | Standalone Node.js / Docker HTTP listening port. Default: `8787`. |
| `HOST` | String | Docker / Env | **LOW** | Standalone Node.js / Docker bind host address. Default: `0.0.0.0`. |
| `DATA_DIR` | String | Docker / Env | **LOW** | Root directory for persistent data, SQLite databases, and logs. Default: `/app/data`. |
| `SQLITE_PATH` | String | Docker / Env | **LOW** | Explicit file path to SQLite database. Default: `/app/data/region_alerts.db`. |
| `CRON_INTERVAL_MS` | Number | Docker / Env | **LOW** | Ingestion poll frequency in milliseconds for standalone scheduler. Default: `300000` (5 minutes). |
| `MAX_REQUEST_BODY_BYTES` | Number | Docker / Env | **MEDIUM** | Maximum allowed HTTP request body size in bytes for the standalone server before rejecting with HTTP 413. Default: `1048576` (1 MiB). |
| `TRUST_PROXY` | Boolean String | Docker / Env | **MEDIUM** | When `"true"`, trusts `X-Forwarded-For` / `CF-Connecting-IP` headers for client IP rate-limiting in standalone mode. Default: `"false"`. |
| `NODE_ENV` | String | Docker / Env | **LOW** | Runtime environment (`"production"`, `"development"`, `"test"`). Set to `"production"` in `Dockerfile`; disables `ALLOW_TEST_TOKENS` when `"production"`. |
| `ADMIN_API_KEY` | String | Secret / Env | **CRITICAL** | Master administrative token for Server Admin view and `/api/*` write operations. 32-byte hex. Defaults to `""` (empty, disabling admin-key auth) in `server/src/standalone.js` unless explicitly set. |
| `ALLOW_TEST_TOKENS` | Boolean String | Docker / Env | **HIGH** | Enables `test:<uid>:<email>` Bearer tokens for local development/tests only. Defaults to `"false"` in `server/src/standalone.js` and `Dockerfile`, and is always ignored when `NODE_ENV=production`. |
| `BOOTSTRAP_ADMIN_EMAIL` | String | Secret / Env | **HIGH** | Initial admin user email (auto-approved with Admin role on first Firebase login). |
| `ALLOWED_EMAIL_DOMAINS` | String | Secret / Env | **MEDIUM** | Comma-separated fallback list of allowed email domains when registration policy is `domain_whitelist`. |
| `APP_URL` | String | `wrangler.toml` [vars] / Env | **LOW** | Public base URL of the web Command Center used for deep links in alert and outage notifications. |
| `ORIGIN` | String | `wrangler.toml` [vars] / Env | **LOW** | Fallback base URL used for notification deep links when `APP_URL` is unset. |
| `NWS_CONTACT_EMAIL` | String | Secret / Env | **MEDIUM** | Required by NOAA for User-Agent compliance (e.g., `alerts@yourdomain.com`). |
| `NWS_USER_AGENT` | String | `wrangler.toml` [vars] | **LOW** | Identification string: `(RegionAlertsMissionControl/2.0, alerts@yourdomain.com)`. |
| `ALLOWED_ORIGIN` | String | `wrangler.toml` [vars] | **LOW** | CORS domain (e.g., `https://alerts.yourdomain.com` or `*`). |
| `EMAIL_PROVIDER` | String | Secret / Env | **LOW** | Email gateway backend: `"ses"`, `"smtp"`, `"resend"`, `"sendgrid"`, `"postmark"`. |
| `EMAIL_FROM` | String | Secret / Env | **MEDIUM** | Sender email address (e.g. `alerts@yourdomain.com`). |
| `EMAIL_RECIPIENTS` | String | Secret / Env | **MEDIUM** | Default comma-separated emergency recipient email addresses. |
| `AWS_ACCESS_KEY_ID` | String | Secret / Env | **HIGH** | AWS IAM Access Key ID for Amazon SES v2. |
| `AWS_SECRET_ACCESS_KEY` | String | Secret / Env | **CRITICAL** | AWS IAM Secret Access Key for Amazon SES v2. |
| `AWS_REGION` | String | Secret / Env | **LOW** | AWS region for SES matching `/^[a-z]{2}-[a-z]+-\d$/` (e.g. `us-east-1`, `us-west-2`). Default: `us-east-1`. |
| `AWS_SESSION_TOKEN` | String | Secret / Env | **HIGH** | Optional temporary STS session token for Amazon SES v2. |
| `SMTP_HOST` | String | Secret / Env | **MEDIUM** | Bare public-routable SMTP relay hostname or IP (e.g. `smtp.mailgun.org`; rejects `localhost`, `*.localhost`, private IPs, ports/paths). |
| `SMTP_PORT` | Number | Secret / Env | **LOW** | SMTP relay port (`587` STARTTLS or `465` direct TLS, both enforcing `rejectUnauthorized: true`; `25` plain). Default: `587`. |
| `SMTP_USER` | String | Secret / Env | **HIGH** | SMTP authentication username. |
| `SMTP_PASS` | String | Secret / Env | **CRITICAL** | SMTP authentication password. |
| `SMTP_RELAY_URL` | String | Secret / Env | **MEDIUM** | Public `https:` HTTP relay fallback endpoint for Cloudflare Workers without direct TCP sockets (`redirect: "error"`; rejects private/loopback targets). |
| `RESEND_API_KEY` | String | Secret / Env | **CRITICAL** | API authorization bearer token for Resend REST gateway (`re_...`). |
| `SENDGRID_API_KEY` | String | Secret / Env | **CRITICAL** | API authorization bearer token for SendGrid v3 Mail Send (`SG....`). |
| `POSTMARK_SERVER_TOKEN` | String | Secret / Env | **CRITICAL** | Server token for Postmark transactional email delivery. |
| `POSTMARK_API_KEY` | String | Secret / Env | **CRITICAL** | Legacy/alternate alias for `POSTMARK_SERVER_TOKEN`. |
| `AIRNOW_API_KEY` | String | Secret / Env | **HIGH** | EPA AirNow API token for real-time AQI observation feeds. |
| `IPAWS_OPEN_URL` | String | Secret / Env | **MEDIUM** | Optional custom FEMA IPAWS-OPEN CAP XML feed endpoint URL (must be a public `https:` URL; `redirect: "error"`). |
| `FIREBASE_PROJECT_ID` | String | Secret / Env | **LOW** | Firebase project identifier (strictly required for JWT verification). |
| `FIREBASE_WEB_API_KEY` | String | Secret / Env | **MEDIUM** | Firebase Web API Key for client-side verified Firebase OAuth team authentication. |
| `FIREBASE_AUTH_DOMAIN` | String | `wrangler.toml` [vars] | **LOW** | Firebase Auth domain for client-side OAuth redirect handling. |
| `FIREBASE_SERVICE_ACCOUNT`| JSON String | Secret / Env | **CRITICAL** | Raw JSON containing `project_id`, `client_email`, and `private_key` for FCM v1. |
| `WHATSAPP_TOKEN` | String | Secret / Env | **CRITICAL** | Meta Graph API permanent access token. |
| `WHATSAPP_ACCESS_TOKEN` | String | Secret / Env | **CRITICAL** | Alternate alias for `WHATSAPP_TOKEN` mapped by `server/src/standalone.js`. |
| `WHATSAPP_SYSTEM_USER_TOKEN` | String | Secret / Env | **CRITICAL** | Alternate alias for `WHATSAPP_TOKEN` checked by transport availability probes. |
| `WHATSAPP_PHONE_NUMBER_ID`| String | `wrangler.toml` [vars] | **MEDIUM** | Meta sender phone number ID. |
| `WHATSAPP_WEBHOOK_VERIFY_TOKEN`| String | `wrangler.toml` [vars] | **HIGH** | Webhook handshake verification secret. |
| `WHATSAPP_RECIPIENTS` | String | Secret / Env | **MEDIUM** | Comma-separated default E.164 phone numbers for WhatsApp dispatch. |
| `TELEGRAM_BOT_TOKEN` | String | Secret / Env | **CRITICAL** | Telegram bot auth token generated by `@BotFather`. |
| `TELEGRAM_CHAT_ID` | String | `wrangler.toml` [vars] | **MEDIUM** | Target Telegram group, channel, or manager chat ID. |
| `SIGNAL_API_URL` | String | `wrangler.toml` [vars] | **LOW** | Public `https:` base endpoint for `signal-cli-rest-api` gateway (`redirect: "error"`; rejects `http://`, `localhost`, `*.localhost`, and private IPs). |
| `SIGNAL_CLI_REST_URL` | String | Docker / Env | **LOW** | Alternate alias for `SIGNAL_API_URL` mapped by `server/src/standalone.js` (same public `https:` validation rules apply). |
| `SIGNAL_NUMBER` | String | `wrangler.toml` [vars] | **MEDIUM** | Sender registered phone number with country code. |
| `SIGNAL_SENDER` | String | Docker / Env | **MEDIUM** | Alternate alias for `SIGNAL_NUMBER` mapped by `server/src/standalone.js`. |
| `SIGNAL_RECIPIENT` | String | `wrangler.toml` [vars] | **MEDIUM** | Default recipient E.164 phone number (`signal.js` normalizes digits to `+<digits>`; Signal group IDs are not currently supported). |
| `SIGNAL_RECIPIENTS` | String | Docker / Env | **MEDIUM** | Alternate alias for `SIGNAL_RECIPIENT` mapped by `server/src/standalone.js`. |
| `SIGNAL_API_TOKEN` | String | Secret / Env | **HIGH** | API authorization bearer token for Signal gateway. |
| `CLOUDFLARE_ACCOUNT_ID` | String | Secret | **MEDIUM** | Cloudflare account ID for live GraphQL KV/Workers usage telemetry (`/api/telemetry/stats`). |
| `CLOUDFLARE_API_TOKEN` | String | Secret | **CRITICAL** | Least-privilege Cloudflare API token (`Account Analytics: Read`) for live GraphQL usage telemetry. |
| `GITHUB_REPO` | String | `wrangler.toml` [vars] / Env | **LOW** | GitHub repository (`owner/repo`) queried for mobile APK release metadata. Default: `StripedLens/farwarn`. |
| `ANDROID_APP_PACKAGE` | String | `wrangler.toml` [vars] / Env | **LOW** | Android application package name served at `/.well-known/assetlinks.json`. Default: `com.stripedlens.farwarn`. |
| `ANDROID_APP_SHA256_FINGERPRINTS` | String | `wrangler.toml` [vars] / Env | **LOW** | Comma-separated SHA-256 signing certificate fingerprints for Android Digital Asset Links. |
| `DEVICE_TEST_CONCURRENCY` | Number | `wrangler.toml` [vars] / Env | **LOW** | Max concurrent FCM test push requests per `/api/devices/test` call. Default: `5`. |
| `DISPATCH_STORAGE_CONCURRENCY` | Number | `wrangler.toml` [vars] / Env | **LOW** | Max concurrent storage prefetch/write operations during dispatch cycles. Default: `5`. |
| `DISPATCH_USER_CONCURRENCY` | Number | `wrangler.toml` [vars] / Env | **LOW** | Max concurrent user fan-out evaluations during multi-user scheduled dispatch. Default: `4`. |
| `ZONES_RESOLVE_CONCURRENCY` | Number | `wrangler.toml` [vars] / Env | **LOW** | Max concurrent NOAA zone lookups per `POST /api/zones/resolve` batch request. Default: `5`. |
| `REGION_ALERTS_API_URL` | String | MCP Client / Env | **LOW** | Base API URL targeted by `mcp/server.mjs`. Falls back to `APP_URL`; required when running the MCP server. |
| `REGION_ALERTS_API_KEY` | String | Secret / MCP Client Env | **CRITICAL** | Admin API key sent by `mcp/server.mjs` via the `X-Admin-Key` header. Falls back to `ADMIN_API_KEY`. |
| `REGION_ALERTS_API_TIMEOUT_MS` | Number | MCP Client / Env | **LOW** | Per-request timeout in milliseconds for outbound API calls made by `mcp/server.mjs`. Default: `15000`. |

---

### 2.2 Cloudflare KV Key-Value Storage Schema (`HAZARD_KV`)

<!-- DOC_SYNC:KV_SCHEMA:START -->
| Key Name | Value Type | TTL | Purpose |
| :--- | :--- | :--- | :--- |
| `SYSTEM_CONFIG` | JSON Object | None (Permanent) | Legacy monolithic config fallback read during lazy migration into the 4 isolated settings slices. |
| `SYSTEM_FEEDS` | JSON Object | None (Permanent) | Admin-only 10-feed inbound settings (`enabled`, NWS email, write-only API keys, outage threshold, auth policy). |
| `SYSTEM_DISPATCHERS` | JSON Object | None (Permanent) | Admin-only outbound gateway settings (`push`, `email`, `telegram`, `whatsapp`, `signal`) with write-only credentials. |
| `GROUPS` | JSON Array | None (Permanent) | Hierarchical group tree (`id`, `name`, `parentId`, `ownerUid`) supporting up to 20 levels. |
| `FACILITY_REGISTRY` | JSON Array | None (Permanent) | Array of registered facilities with coordinates, `groupId`, and resolved geocode/zone tags (`POST /api/facilities` strips contact fields on write). |
| `FACILITY_ZONE_CODES` | JSON Object | None (Permanent) | County/zone codes found by the 5-minute retry for facilities saved without them, keyed by facility ID and valid only for the coordinates looked up. Kept apart from `FACILITY_REGISTRY` so the cron never overwrites a user's edit. |
| `USERS_REGISTRY` | JSON Object | None (Permanent) | Consolidated map of compact user identity & lifecycle metadata keyed by `uid` for single-read workspace loading (mutable `prefs`, silenced groups, alert profiles, and devices live exclusively in `USER:<uid>`). |
| `USER:<uid>` | JSON Object | None (Permanent) | User profile, approval status (`pending_approval`, `approved`, `disabled`), role (`user`, `admin`), personal preferences, and registered FCM devices. |
| `USER_ALERTS:<uid>` | JSON Object | None (Permanent) | Per-user isolated alert rules (`mobileAlertProfile` v2, `quietHours`, `snooze`, `allClear`, `displayRollup`, thresholds). |
| `USER_CONTACTS:<uid>` | JSON Object | None (Permanent) | Per-user isolated contact methods (`email`, `telegram`, `whatsapp`, `signal`) with per-level routing checkboxes. |
| `INVITE:<email>` | JSON Object | None (Permanent) | Pre-approved email invite record consumed on first OAuth sign-in. |
| `AUTH_FAIL:<clientIp>` | JSON Object | 900 Seconds | Brute-force protection tracking failure count and temporary block expirations. |
| `CHANNEL_TEST_RL:<userKey>` | JSON Object | 900 Seconds | Per-caller rate-limit window timestamps for channel test endpoints (3 requests / 15 min). |
| `DEVICE_TEST_RL:<userKey>` | JSON Object | 900 Seconds | Per-caller rate-limit window timestamps for push device test endpoint (3 requests / 15 min). |
| `CONTACT_TEST_RL:<userKey>` | JSON Object | 900 Seconds | Per-caller rate-limit window timestamps for personal contact test endpoints (6 requests / 15 min). |
| `FEED_TEST_RL:<userKey>` | JSON Object | 900 Seconds | Per-caller rate-limit window timestamps for admin feed probe endpoints (20 requests / 15 min). |
| `FEED_POLL_RL:<userKey>` | JSON Object | 900 Seconds | Per-caller rate-limit window timestamps for admin force-poll endpoint (3 requests / 15 min). |
| `DISPATCHER_TEST_RL:<userKey>` | JSON Object | 900 Seconds | Per-caller rate-limit window timestamps for admin dispatcher test endpoints (15 requests / 15 min). |
| `MOBILE_AUTH_CODE:<code>` | JSON Object | 60 Seconds | Single-use PKCE authorization code payload for mobile OAuth token exchange. |
| `HAZARD_TELEMETRY` | JSON Object | None (Dynamic) | Consolidated client-facing telemetry state (`alerts`, `tropicalStorms`, `feedStatus`, `lastUpdated`) with delta-writing optimization. |
| `HAZARD_DISPATCH_STATE` | JSON Object | None (Dynamic) | Shared server-only cron state (`feedState`, legacy `dispatchRecords`, and legacy `userDispatchRecords` retained for lazy per-user migration). |
| `USER_DISPATCH_STATE:<uid>` | JSON Object | None (Dynamic) | Per-user isolated alert dispatch & lifecycle history (`records`, `lastUpdated`), refused phones and held alerts (`phones`), written only when they change or migrate. The weather check object keeps newer ones in its own storage instead. |
| `DISPATCH_SNAPSHOT:<snapshotId>` | JSON Object | 1 Hour (3600s) | Short-lived alert snapshot (`activeAlerts`, `prevAlerts`, `now`) referenced by Cloudflare Queue per-user dispatch jobs. |
| `NOTIFICATION_HISTORY` | JSON Object | 7 Days (604800s) | Bounded 7-day notification delivery and resolution history ring buffer (up to 500 entries, credentials scrubbed). |
| `ALERT_RECORD:<alertId>` | JSON Object | 24 Hours (86400s) | Legacy single-tenant per-alert lifecycle & deduplication record. |
| `HEALTH:<part>` | JSON Object | None (Dynamic) | Problems (`state`), check totals (`log`), and refused phones and how many alerts wait for one (`phones`), used when no Durable Object is bound or it can't be reached. Checks are kept 2 days, hours 14 days, days 1 year, and the last 200 problems. |
| `MOBILE_RELEASE` | JSON Object | None (Dynamic) | The newest published Android app GitHub reported (`repo`, `release`), used when GitHub refuses a lookup. Saved only when it changes. |
| `STORM_MODELS` | JSON Object | None (Dynamic) | The newest hurricane model tracks for each active named storm, read by `/api/storms/spaghetti`. Saved only when they change. |
<!-- DOC_SYNC:KV_SCHEMA:END -->

#### Weather Check Durable Object (`WEATHER_CHECK`)
When `WEATHER_CHECK` is bound in `server/wrangler.toml`, `scheduled()` and `POST /api/admin/feeds/poll` run the check in the single `WeatherCheck` Durable Object ([`server/src/weather-check.js`](../server/src/weather-check.js)) instead of the Worker. A second check is refused while one is running. If the object fails or doesn't answer within 2 minutes, it is asked once more, then the check runs in the Worker. The object stores only problems, check totals and phone status (the same data as `HEALTH:<part>`), sent lists and the last check's results ([`server/src/sent-lists.js`](../server/src/sent-lists.js)), and storm map data; all other records above stay in `HAZARD_KV`. Standalone Node.js and Docker deployments always run the check directly.

#### Optional Cloudflare Queues Dispatch Pipeline (`DISPATCH_QUEUE`)
When the optional `DISPATCH_QUEUE` binding is configured in `server/wrangler.toml` (template in [`server/wrangler.example.toml`](../server/wrangler.example.toml)), the Worker offloads per-user alert evaluation and notification delivery from the 5-minute cron trigger to Cloudflare Queues:
* **Producer (`enqueueUserDispatchJobs` in [`server/src/index.js`](../server/src/index.js)):** Writes a short-lived `DISPATCH_SNAPSHOT:<snapshotId>` record to storage with a **3600-second (1-hour) TTL** (`DISPATCH_SNAPSHOT_TTL_SECONDS`) containing `activeAlerts`, `prevAlerts`, and `now`, then enqueues one `user_dispatch` message per approved user to `region-alerts-dispatch` (in batches of up to 100 messages).
* **Consumer (`queue()` handler in [`server/src/index.js`](../server/src/index.js)):** Loads each unique `DISPATCH_SNAPSHOT:<snapshotId>` once per batch (falling back to `HAZARD_TELEMETRY` if expired), groups messages by `uid` to prevent per-user KV write races, executes `processUserDispatch` updating `USER_DISPATCH_STATE:<uid>` and `NOTIFICATION_HISTORY`, and routes permanently failing messages after `max_retries = 3` to the dead-letter queue `region-alerts-dispatch-dlq`.
* **Automatic Inline Fallback:** When `env.DISPATCH_QUEUE` is omitted/unbound (including standalone Node.js and Docker deployments), `scheduled()` automatically falls back to inline per-user dispatch bounded by `DISPATCH_USER_CONCURRENCY` (default `4`).

---

# 3. User Interface & Access Control Specification

The platform implements **Two Primary In-App Roles** (`admin` and `user`) paired with an out-of-band **Infrastructure Sys Admin** (`system_admin`):
* **Infrastructure Sys Admin (`system_admin` via master `ADMIN_API_KEY`, `isSysAdmin: true` — Terminal / `.env` / Cloudflare Secrets):** Master cloud credentials (`CF_API_TOKEN`, Firebase private key, SQLite backups, master `ADMIN_API_KEY`) and exclusive ownership of cross-user facility and group writes and deletes (`POST /api/facilities`, `DELETE /api/facilities`, `DELETE /api/facilities/:id`, `POST /api/groups`, `DELETE /api/groups/:id`). Not exposed over browser sessions.
* **Operations Admin (`admin`, In-App):** Cross-tenant read visibility over all users' facilities and groups plus self-owned location and group edits (cannot modify or delete other users' facilities or groups, which return HTTP `403` without `isSysAdmin: true`). Manages user approvals/disabling, system configuration, notification webhooks, physical sensitivity thresholds, and drill testing.
* **User (`user`, In-App):** Read-write tenant-scoped workspace access (managing their own facilities, groups, personal preferences, and registered push devices isolated by `ownerUid`), plus the live command map, active hazard alerts, and storm vector trajectory cone. Legacy `viewer` and `operator` role values are normalized to `user`.
* **Pending Approval State (Lockout Screen):** Brand-new users who authenticate via verified Firebase OAuth have **zero view access** to facilities, maps, or alerts until an Admin approves them.

#### Registration Policies & Auth Enforcement
* **Registration Policies (`config.auth.policy`):**
  * **`invite_only` (Default):** Only pre-approved email invites (`INVITE:<email>`) or `BOOTSTRAP_ADMIN_EMAIL` may sign in; uninvited emails are rejected with `403 account_not_invited` without creating pending records.
  * **`domain_whitelist`:** Emails matching `config.auth.allowedDomains` (or `ALLOWED_EMAIL_DOMAINS`) enter the `pending_approval` queue; non-matching domains are rejected with `403 domain_not_allowed`.
  * **`open`:** Any verified OAuth account enters the `pending_approval` queue until approved by an administrator.
* **OAuth-Only Authentication & Brute-Force Protection:** Firebase `password` tokens are rejected with `403 password_auth_disabled`. Failed authentication attempts per IP are tracked in volatile isolate memory up to 10 attempts, after which a fixed 15-minute (900-second) storage-backed lockout (`AUTH_FAIL:<clientIp>`) is enforced.

<!-- DOC_SYNC:AUTH_POLICY:START -->
| Policy Key | Value | Description |
| :--- | :--- | :--- |
| `supportedRoles` | `admin, user` | Canonical in-app RBAC roles (`viewer` and `operator` normalize to read-write `user`) |
| `defaultRegistrationPolicy` | `invite_only` | Default `auth.policy` when unconfigured |
| `registrationPolicies` | `invite_only, domain_whitelist, open` | Supported administrator-configurable registration policies |
| `lockoutThresholdAttempts` | `10` | Volatile in-memory failed auth attempts per IP before lockout |
| `lockoutDurationSeconds` | `900` | Fixed storage-backed lockout duration in seconds (15 minutes) |
| `disabledSignInProvider` | `password` | Rejected Firebase sign-in provider (OAuth-only sign-in enforced) |
| `disabledSignInErrorCode` | `password_auth_disabled` | HTTP 403 error code returned for rejected `password` tokens |
<!-- DOC_SYNC:AUTH_POLICY:END -->

#### Runtime JWT Key Caching, Security Headers & ETag `304` Handling
* **JWKS & `CryptoKey` Caching ([`server/src/auth/jwt.js`](../server/src/auth/jwt.js)):**
  * Google's Firebase public JWKS (`securetoken@system.gserviceaccount.com`) is cached in memory for **1 hour** (`JWKS_CACHE_TTL_MS = 3600 * 1000`) with single-flight deduplication (`inflightJwksPromise`) so concurrent requests share one refresh fetch.
  * Imported RS256 Web Crypto `CryptoKey` instances are cached in an in-memory map capped at **32 keys** (`MAX_CRYPTO_KEY_CACHE_SIZE = 32`); whenever the JWKS refreshes, `jwksGeneration` increments and previously imported keys are evicted to guarantee clean key rotation.
* **HTTP Security Headers & Mobile OAuth CSP ([`server/src/index.js`](../server/src/index.js)):**
  * All static asset and API responses attach `SECURITY_HEADERS`: `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Cross-Origin-Opener-Policy: same-origin-allow-popups`, `Referrer-Policy: strict-origin-when-cross-origin`, and a scoped `Content-Security-Policy` covering Firebase Auth, Leaflet, map and radar sources, geocoding, and FEMA flood zones.
  * Mobile PKCE sign-in HTML routes (`/auth/mobile` and `/auth/mobile/callback`) override `Content-Security-Policy` with the stricter `MOBILE_AUTH_CSP` (`frame-ancestors 'none'`, `base-uri 'self'`, `form-action 'self'`, limited to Firebase/Google auth origins) and emit `Cache-Control: no-store`.
* **Conditional ETag `304 Not Modified` Caching ([`server/src/index.js`](../server/src/index.js)):**
  * Static UI bundles (`/`, `/index.html`, `/style.css`, `/app.js`, and `/pipeline` aliases) are served via `staticAssetResponse` with precomputed asset ETags, `Cache-Control: no-cache, must-revalidate`, and `SECURITY_HEADERS`, returning `304 Not Modified` when `If-None-Match` matches (`isEtagMatch`).
  * Active alert polling (`GET /api/alerts`) is served via `conditionalCachedResponse` backed by the bounded in-isolate LRU/TTL response & ETag cache in [`server/src/alerts-cache.js`](../server/src/alerts-cache.js) (max `256` per-user/sysadmin entries, `20s` TTL, automatic invalidation on telemetry/workspace writes or earliest alert expiry). Each cached entry stores its serialized JSON body and strong 16-byte hex SHA-256 ETag (`computePayloadEtag`), sets `Cache-Control: private, no-cache`, exposes `ETag`, `Server-Timing`, `X-KV-Reads`, and `X-KV-Writes`, and short-circuits unchanged responses with `304 Not Modified`.

```text
┌─────────────────────────────────────────────────────────────────────────────┐
│ FARWARN MISSION CONTROL                                                     │
│ [ Map ]     [ Locations ]     [ Users ]     [ History ]     [ Settings ]    │
└─────────────────────────────────────────────────────────────────────────────┘
```

---

The web interface is a single-page application (SPA) served at `/` (along with `/index.html`, `/style.css`, and `/app.js`), with the standalone interactive pipeline visualizer served at `/pipeline` (and aliases `/pipeline_explorer.html`, `/pipeline-explorer`, and `/docs/pipeline_explorer.html`). All role-gated views—including the pending-approval lockout screen, the Operations Admin Console tabs, and the Live Command Map—are rendered client-side within the root SPA at `/` rather than separate server-routed HTML paths.

### 3.1 Lockout View: Pending Administrator Approval (SPA view at `/`)
* **Trigger:** Rendered automatically inside the root SPA (`/`) whenever an authenticated user has `status: "pending_approval"`.
* **Security Behavior:** The backend returns `403 Forbidden`. No facility coordinates, active alerts, or sensitive endpoints are reachable.
* **UI Presentation:**
  * Clean shield icon with status: *"Access Pending Administrator Authorization"*.
  * User identity badge (e.g. `Signed in as sarah@company.com`).
  * Informational text: *"Your account has been registered with safety operations. For physical security reasons, access to facility locations and hazard telemetry requires verification by a safety administrator."*
  * Buttons: `Check Status (Refresh)` and `Sign Out`.

---

### 3.2 Tier 1: Operations Admin Console (SPA tabs at `/`)

*Accessible only by users with `role: "admin"` or via `ADMIN_API_KEY` header.*

#### Card 1: User Management & Access Approvals
* **Pending Approvals Queue:** Displays users awaiting review with badges: `Pending Approval (Count)`.
  * Columns: `Name`, `Email`, `Registered At`, `Verified Firebase OAuth Provider`.
  * Actions per user:
    * `[Approve User]`: Sets status to `approved`, role to `user` (read-write tenant-scoped workspace access).
    * `[Approve Admin]`: Sets status to `approved`, role to `admin`.
    * `[Reject / Delete]`: Removes record from KV.
* **Active User Directory:**
  * Table of all approved users showing their assigned role (`user` or `admin`).
  * `[Deactivate]` / `[Disable Account]` toggle: Instantly revokes session access (e.g. for departing staff).

#### Card 2: Hierarchical Group & Region Manager
* **Interactive Tree View:** Displays the nested location hierarchy:
  ```text
  📁 All Locations (Enterprise Root)
     └── 📁 Upstate Region
         ├── 📁 Greenville Metro District
         │   ├── 📍 Greenville North Plant
         │   └── 📍 Greenville South Distribution
         └── 📁 Spartanburg Cluster
             └── 📍 Spartanburg Assembly
  ```
* **Add / Edit Group Modal:**
  * Fields: `Group Name`, `Parent Group` (dropdown with root option), `Description`.
  * Validation: **Cycle Detection** prevents assigning a parent to one of its own descendants. Maximum depth enforced at **20 levels**.
* **Safe Group Deletion Modal (`DELETE /api/groups/:id`):**
  * Displays: *"Group contains X facilities and Y sub-groups"*.
  * **Mandatory Group Membership Rule:** All facilities must belong to an organizational group. The server forbids deleting a user's Master Root group or deleting a user's last remaining group (`400 Bad Request`).
  * **Reassignment:** Deleting a group requires reassigning its facilities to another group owned by the same user via `?reassignTo=<groupId>` (or automatically falls back to the user's default/sibling group) and reparents any child sub-groups to the deleted group's parent.

#### Card 3: Facility Registry Manager
* **Interactive Table:** Displays all facilities with columns: `ID`, `Facility Name`, `Assigned Group`, `Latitude`, `Longitude`, `County`, `Zone UGC`.
* **Add Facility Modal:** Form with coordinate validation and automated County/UGC geocode lookup (if `groupId` is omitted, the server assigns the facility to the user's default group).
* **Bulk CSV Importer:**
  * Dropzone accepting `.csv` files matching the canonical 16-column template header (`web/facility_import_template.csv`): `id,name,groupId,address,city,state,zip,county,lat,lon,wfo,countyFips,zoneUgc,fireZone,radarStation,importedAt` (with UTF-8 BOM stripping, comma/semicolon/tab delimiter auto-detection, and case-insensitive header aliases). If `groupId` is empty, the facility is assigned to the user's default group; any legacy `contactName`, `contactPhone`, `contact`, or `phone` fields are stripped by `POST /api/facilities`.
  * Interactive `#modal-csv-import-preview` validation workflow before commit, categorizing rows as ready, warning (e.g., `Will Geocode`, `Swapped Lat/Lon`, `Missing State`), or error/skipped (duplicate `id` or missing both valid coordinates and a geocodable address), with one-click error recovery export (`failed_facility_imports_YYYY-MM-DD.csv`) for skipped or failed rows.
* **Export CSV:** Downloads current facility inventory using the same 16-column schema.

#### Card 4: Unified 4-Screen Settings Architecture
Settings are partitioned across four focused screens backed by four isolated KV slices (`server/src/settings-store.js`) to eliminate overwrite races on eventually consistent Cloudflare KV and enforce write-only secret redaction. On the web, each screen is split into sub-pages, and alerts are grouped by endpoint, then sub-category, then hazard; the grouping is display only and never changes what is saved:

* **Screen 1 — My Alerts (`GET/PUT /api/me/alerts`, `USER_ALERTS:<uid>`):**
  * **Monitored Places & Rollup:** Configure per-group silencing (`silencedGroupIds`), shared external groups (`enabledExternalGroupIds`), per-place overrides (`placeOverrides`), and `displayRollup`.
  * **10-Feed `HAZARD_CATALOG` & Sensitivity Thresholds:** Enable/disable individual scheduled alerting feeds (`nws`, `usgs`, `nhc`, `nifc`, `spc`, `airnow`, `space`, `ipaws`, `wpc`, `tsunami`) and tune per-hazard thresholds:
    * *Earthquakes (USGS GMPE):* Dynamic attenuation toggle, minimum magnitude (default `2.8`), and `earthquakes.maxRadiusMiles` (default `300 mi`; `calculateEarthquakeFeltRadius` enforces a 15-mile floor for $M \ge 3.0$, 5-mile floor for $2.5 \le M < 3.0$, and a **500-mile** hard ceiling cap).
    * *Wildfires (NIFC):* Standard proximity buffer (range `1.0`–`25.0 mi`, default `5.0 mi`, minimum `1.0 mi` floor) and high-risk Red Flag / Fire Weather escalation buffer (default `15.0 mi`).
    * *Tropical Cyclones (NHC), SPC/WPC Outlooks, AirNow AQI, Space Weather, IPAWS, and Tsunami:* Feed-specific thresholds, risk levels, and proximity buffers.
  * **v2 Urgency Levels:** Assign every hazard type or preset to one of five urgency levels: `critical`, `urgent`, `standard`, `subtle`, or `off` (with bi-directional sync between `mobileAlertProfile.eventOverrides` and `disabledAlertTypes`).
  * **Quiet Hours & Snooze:** Configure `quietHours` (`enabled`, `startTime`, `endTime`, and `quietHours.bypassLevels`, default `["critical"]`) and temporary `snooze` (`untilIso`, `criticalBypass`).
  * **All-Clear Controls:** Configure `allClear` in either `uniform` mode (`defaultLevel`, default `"subtle"`) or `per_level` mode (`perLevel` overrides for `critical`, `urgent`, `standard`, and `subtle`) to deliver `"ALL-CLEAR"` / `"CANCELLED EARLY"` notices when hazards end.
  * **Dry-Run API Capability (`POST /api/me/alerts/check`):** Backend API endpoint for evaluating alert rules, urgency levels, quiet hours, and snooze state against a test payload without dispatching live notifications (programmatic API only; no dedicated dry-run form is rendered in the web Settings UI).
* **Screen 2 — Dispatch (`GET/PUT /api/me/contacts`, `POST /api/me/contacts/:method/test`, `USER_CONTACTS:<uid>`):**
  * **Always-On Connected App (FCM):** Displays registered mobile/desktop devices (`devices`) linked via the Flutter app and OS notification health flags (server-managed; tokens are never blindly overwritten by contact saves).
  * **Personal Outbound Destinations:** Configure personal destinations (`email`, `telegram`, `whatsapp`, `signal`), select per-channel urgency-level routing checkboxes (`critical`, `urgent`, `standard`, `subtle`), and send per-channel verification tests.
* **Screen 3 — Feed Endpoints (Admin, `GET/PUT /api/admin/feeds`, `POST /api/admin/feeds/:feedId/test`, `SYSTEM_FEEDS`):**
  * Toggle any of the **10 scheduled cron alerting feeds** globally, set `nws.contactEmail`, `ipaws.feedUrl` / `includeOpenFema`, and `feedStaleThresholdMinutes` (default `20` min; NWS outage notices cap at `min(10, feedStaleThresholdMinutes)`, partial-data notices use `30` min, and all outage/staleness thresholds clamp to `Math.max(limit, feedIntervalMins)`). User registration policy (`auth.policy`, `auth.allowedDomains`) is managed in the **Users** tab and linked from this screen.
  * **Write-Only Secret Redaction:** The EPA AirNow API key is write-only; `GET` responses never return raw keys and instead return `{ configured: boolean, source: "env" | "saved" | null }`.
* **Screen 4 — Dispatchers (Admin, `GET/PUT /api/admin/dispatchers`, `POST /api/admin/dispatchers/:channel/test`, `SYSTEM_DISPATCHERS`):**
  * Configure global outbound providers: Always-On FCM v1 push relay (`push`), Email (`ses`, `smtp`, `resend`, `sendgrid`, `postmark`), Telegram, WhatsApp Cloud API, and Signal REST Gateway.
  * **Write-Only Secret Redaction:** Raw API keys, bot tokens, Firebase service accounts, AWS secret keys, and SMTP passwords are never returned on `GET`; each secret field is redacted to `{ configured: boolean, source: "env" | "saved" | null }`.

#### Card 5: Simulated Alert Drills (`Settings > Dispatchers`)
* Rendered at the bottom of **Settings > Dispatchers** (`web/src/admin/settings_dispatchers.js`).
* Single **`Launch Drill`** button invokes `triggerEmergencyDrill()` (`web/src/admin/settings.js`), prompting an in-app confirmation dialog (`Dispatch Emergency Drill`) before posting a fixed `custom` scenario payload (`⚠️ DRILL / TEST ALERT: Facility Emergency Preparedness`) to `POST /api/admin/drill` across all enabled notification channels.
* Custom drill payloads and scenario overrides are available programmatically via `POST /api/admin/drill` or the `trigger_emergency_drill` MCP tool (see [AI Agent & MCP Integration Guide](AI_AGENT_API_GUIDE.md)).

---

### 3.3 Live Command Map & User Workspace (SPA view at `/`)

*Requires authenticated access via verified Firebase OAuth Bearer token (approved `user` or `admin` account) or `ADMIN_API_KEY`. Unauthenticated/public access is not permitted.*

#### Section 1: Full-Screen Interactive Command Map
* **Map Engine:** Leaflet with four basemaps (Street and Dark from OpenFreeMap, Satellite and Terrain from USGS) and an automated Map Resilience Status Bar (`web/src/map/resilience.js`).
* **Collapsible Layer Dock, Mobile Bottom-Sheet & Filter Flyouts (`web/src/map/map.js`):**
  * **Desktop:** Collapsible panel dock and compact **split-action icon rail** (`setLayerDockMode`, persisted in `localStorage`).
  * **Mobile:** Collapsible bottom-sheet dock (`#mobile-layer-sheet`, launched via `#btn-mobile-layer-launcher` and `toggleMobileLayerSheet`) paired with a mobile map/alerts view switcher.
  * **Dock Filter Flyouts:** Dedicated `.dock-flyout-popover` controls for master alert/event filters (`flyout-alert-filters` with direct provider jumps via `openAlertFiltersForProvider`), animated Doppler radar (`flyout-radar`), tropical tracks & spaghetti models (`flyout-tropical`), facility display & spotlight mask (`flyout-facilities`), river height gauges (`flyout-rivers`), coastal tides (`flyout-tides`), satellite thermal hotspots (`flyout-thermalHotspots`), USGS earthquakes (`flyout-earthquakes`), and tornado options, legends and History (`flyout-tornado`), alongside live ADS-B flight tracking (`web/src/radar/flights.js`).
* **Facility Pin Interactivity & Clustering (`web/src/map/facilities.js`):**
  * 🟢 **Green Pin:** Normal conditions (or amber ⚠️ *Unverified* when upstream feeds are degraded).
  * 🔴 **Pulsing Red / Orange / Yellow Pin:** Facility is inside an active hazard zone (`Extreme` / `Severe` / `Moderate`). Clicking a pin or cluster opens a detail popup displaying active warnings, expiration times, and assigned contact details.
  * Nearby pins at zoom levels `< 13` aggregate automatically via shipped `O(F)` pixel-space spatial hash grid clustering (`clusterFacilityItems`) with signature-based incremental Leaflet layer diffing (`facilityMarkerRegistry`).
  * The phone app groups pins closer than 44 px at any zoom, regrouping at each half zoom step (`client/lib/utils/facility_clusters.dart`). A group turns red when any location in it has an alert.

#### Section 2: Active Hazards Feed & Facility Threat Grid
* Filterable sidebar and responsive card-table views showing active alerts grouped by facility scope (**All Threats**, **Inland**, **Marine & Tropical**), search query, severity chips (**All**, **Critical**, **Urgent**, **Standard**, **Notice**), tracked facility dropdown, and collapsible **Recent All-Clear Resolutions**, updated via payload fingerprinting (`computeAlertsFingerprint`) and keyed DOM reconciliation (`reconcileSidebarNodes` in `web/src/alerts/alerts.js`) to preserve scroll position and avoid full redraws during polling.
* Split-action **Copy SitRep** and Administrator-gated **Email SitRep** controls for regional managers to share updates.
* *For end-user workflows, see the [Web Command Center User Guide](WEB_USER_GUIDE.md). For complete frontend module contracts, shared `core/` primitives, `auth/interceptor.js`, and Node-native tests, see the [Frontend Architecture Guide](FRONTEND_ARCHITECTURE.md).*

#### Section 3: Native Client Offline Pre-Caching & Zero-Network Rehydration (Flutter)
* **Local Offline Database (Native Flutter SQLite):**
  * Automatically synchronizes via `GET /api/sync/catalog` (facilities and 20-level group tree).
  * Consumes under 60 KB of local storage.
  * *(Web dashboard remains a clean, standard web app without PWA / service worker overhead).*
* **Zero-Network Alert Rehydration:**
  * When a push notification arrives carrying the compact FCM data payload built by `buildFcmBaseDataPayload()` in [`server/src/dispatch/fcm.js`](../server/src/dispatch/fcm.js) (`aid`, `ev`, `src`, `sev`, `rc`, `hd`, `facs`, `facNames`, `area`, `instr`, `tw`, `tag`, `grp`, `exp`, `dtype`, `tier`), the native client immediately rehydrates affected facilities and renders the full alert details with **zero internet connection**.


### Map data sources and credits

All map data is free and allows commercial use. The website and the app show these credits in Settings.

| Data | Source | Terms |
| :--- | :--- | :--- |
| Street and dark maps | OpenFreeMap © OpenMapTiles, data from OpenStreetMap | Free, no key or limit, credit required |
| Satellite and terrain maps | U.S. Geological Survey | Public domain |
| Radar, live warnings and watches, tornado outlook, surveyed paths and damage areas, past rotation, 1950–2025 tornado list | NOAA / National Weather Service | Public domain. NOAA doesn't endorse FarWarn |
| Rotating storms | NOAA ProbSevere, through Amazon's open data program | Open use, credit requested |
| Past warnings and watches, tornado reports | Iowa State University, Iowa Environmental Mesonet | Any lawful use |
| Flood zones | FEMA National Flood Hazard Layer | Free. FEMA doesn't endorse FarWarn. Not for insurance decisions |
| Flights (default) | adsb.lol | Open Database License, credit required |
| Flights (with a key) | FlyItalyADSB | CC BY-SA 4.0, credit required |

**Tornado layers.** Live: warnings and watches nationwide (every minute), rotating storms (2 minutes), reports of the last 24 hours (5 minutes) with surveyed paths of the last 7 days (30 minutes), and the outlook for today or tomorrow (30 minutes). Only rotating storms use FarWarn's server; everything else goes straight from its source to the device, and only while the map can be seen.

**History** covers 12 hours, 24 hours, a week or up to 31 chosen days. Paths go back to 1950, warning outlines to 2002, and rotation to 1992 with gaps. Limits to know:

- No free source has live tornado tracks. Surveyed paths appear days later.
- Past PDS warnings are shown as regular tornado warnings. Past watches have a four-sided outline, not the exact counties.
- Tornadoes without a surveyed path are drawn as a straight line from start to end, and say so.
- Damage areas are off by default. Only those crossing a surveyed path and at most 1.5 times as wide are shown.
- Rotation runs about 4 days behind.

---

# 4. Feed Scheduling, Parsing & Normalization Specifications

### 4.1 Parallel Interval-Gated Ingestion Orchestration

The 5-minute cron runner (`scheduled(event, env, ctx)` in [`server/src/index.js`](../server/src/index.js)) loads configuration, facilities, groups, user registry, `HAZARD_TELEMETRY`, and `HAZARD_DISPATCH_STATE` in parallel, computes the union ingestion configuration across approved users (`computeUnionIngestionConfig`), and executes all **10 active scheduled alert feeds** concurrently via `Promise.allSettled`:

* **Enable & Interval Gating (`isFeedEnabled`, `isFeedDue`, `runFeedIfDue`):** Each feed checks `config.feeds[key].enabled !== false` and compares `Date.now() - initialFeedState[key].lastSuccessTime` against `(intervalMins * 60 * 1000) - 30000` (a 30-second jitter margin). Feeds with `intervalMinutes <= 5` (`nws`, `usgs`, `nhc`, `space`, `tsunami`, and `ipaws` with a custom feed), feeds whose last fetch failed, or invocations with `event?.forcePoll` run every cycle; skipped feeds return `{ skippedInterval: true }` or `{ skippedDisabled: true }`. Settings that save only on/off keep these default times.
* **Fewer Web Requests:** Cloudflare's free plan allows 50 outside requests per check. Feeds with a 15-minute interval start at different minutes ([`server/src/feeds/schedule.js`](../server/src/feeds/schedule.js)), up to 5 states share one NWS request (with separate requests if that fails), and storm map files are fetched only when their advisory changes or after an hour, at most 12 per check. Until then the previous copy is shown, for up to 12 hours.
* **Stale Alert Retention & Per-Feed Polling-Interval Clamp (`retainUnexpiredForFeed`, `computeFeedFailureStaleness`, `reportSource`):** When a scheduled feed is skipped by interval or temporarily unreachable, unexpired alerts from `HAZARD_TELEMETRY` are retained (and tagged `feedStale: true` once `computeFeedFailureStaleness` measures `unreachableMins` from `firstFailureAt` at or above `Math.max(feedStaleThresholdMinutes, feedIntervalMins)`) so coverage never flickers. Outage reporting in `reportSource` similarly sets `limit` to `30` minutes for `source_partial`, `Math.min(10, feedStaleThresholdMinutes)` for `nws`, or `feedStaleThresholdMinutes` (default `20`) for other feeds, and clamps the notice delay to `Math.max(limit, feedIntervalMins)` (for example, `60` minutes for `airnow` and default `ipaws`).
* **Grouped Admin Problem Notices & Fallback Routing (`server/src/admin-notices.js`):** `sendAdminNotices` dispatches grouped health notices with `dispatchType: "system"` via `findAdministrators`, fanning out to all approved administrators with a reachable channel and falling back to `system_admin` when none are reachable. On mobile push (FCM), `system` notices map to the `standard` tier where quiet hours and snooze apply; on enabled external channels (email, Telegram, WhatsApp, Signal), `isExternalChannelAllowed` bypasses quiet hours and per-level gating checkboxes.
* **Map-Only Exclusion:** On-demand map-only layers (`rivers`, `ndbc`, `tides`, `iem`, `thermalHotspots` — 5 map-only layers) and live ADS-B aircraft queries (`flights`) are **never** polled inside `scheduled()`.

```javascript
// Simplified summary of server/src/index.js scheduled(event, env, ctx)
const isFeedDue = (key) => {
  if (!isFeedEnabled(key)) return false;
  if (event?.forcePoll) return true;
  const intervalMins = feedMinutes(key);
  if (intervalMins <= 5) return true;
  const last = initialFeedState?.[key];
  if (Number(last?.consecutiveFailures) > 0) return true;
  return isDue(last?.lastSuccessTime, intervalMins, START_MINUTES[key]);
};

const runFeedIfDue = (key, fn) => {
  if (!isFeedEnabled(key)) return Promise.resolve({ skippedDisabled: true });
  if (!isFeedDue(key)) return Promise.resolve({ skippedInterval: true });
  return fn();
};

const [nwsRes, usgsRes, nhcRes, nifcRes, spcRes, aqiRes, spaceRes, ipawsRes, wpcRes, tsunamiRes] =
  await Promise.allSettled([
    runFeedIfDue("nws", () => fetchNwsActiveAlerts(env, config, facilities)),
    runFeedIfDue("usgs", () => fetchUsgsEarthquakes(config, facilities)),
    runFeedIfDue("nhc", () => fetchNhcTropical(config, facilities)),
    runFeedIfDue("nifc", () => fetchNifcWildfireFeatures(env, config, facilities)),
    runFeedIfDue("spc", () => fetchSpcOutlooks(config, facilities)),
    runFeedIfDue("airnow", () => fetchAirNowAqi(env, config, facilities)),
    runFeedIfDue("space", () => fetchSpaceWeather(config)),
    runFeedIfDue("ipaws", () => fetchIpawsAlerts(env, config, facilities)),
    runFeedIfDue("wpc", () => fetchWpcOutlooks(config, facilities)),
    runFeedIfDue("tsunami", () => fetchTsunamiAlerts(config, facilities))
  ]);
```

---

### 4.2 Unified Normalized Hazard Alert Schema

Regardless of whether an alert originates from CAP XML, GeoJSON REST, or proprietary scientific feeds, every hazard is normalized into a strictly validated internal data structure before reaching the spatial filtering and rollup engines:

```typescript
interface NormalizedHazardAlert {
  id: string;                     // Deterministic unique identifier: `${feed}:${externalId}`
  source: string;                 // Source feed tag: 'nws' | 'usgs' | 'nhc' | 'nifc' | 'spc' | 'airnow' | 'space' | 'ipaws' | 'wpc' | 'tsunami'
  event: string;                  // Canonical alert event name (e.g. 'Tornado Warning', 'M 5.8 Earthquake')
  severity: string;               // Normalized severity: 'Extreme' | 'Severe' | 'Moderate' | 'Minor' | 'Unknown'
  headline?: string;              // High-level operational summary (1–2 sentences)
  description?: string;           // Detailed meteorological, geophysical, or civil narrative
  instruction?: string;           // Mandatory protective action directive for field personnel
  urgency?: string;               // Time horizon: 'Immediate' | 'Expected' | 'Future' | 'Past' | 'Unknown'
  certainty?: string;             // Confidence: 'Observed' | 'Likely' | 'Possible' | 'Unlikely' | 'Unknown'
  effective: string;              // ISO-8601 timestamp when warning condition takes effect
  expires: string;                // ISO-8601 timestamp when alert expires or requires renewal
  areaDesc?: string;              // Textual description of impacted counties, basins, or zones
  affectedFacilityIds: string[];  // Facility IDs verified to physically intersect the hazard geometry/buffer
  isBasinWide?: boolean;          // True for regional space weather, ocean basin, or multi-state advisories
  geometry?: GeoJSON.Geometry;    // Exact GIS polygon, multipolygon, or point of the hazard perimeter
  rawProperties?: Record<string, any>; // Provider-specific telemetry attributes preserved for drill-down inspection
}
```

---

### 4.3 Comprehensive Alert Provider Catalog: Every Possible Alert & Attached Telemetry Fields

#### Feed 1: NOAA National Weather Service (NWS Active Alerts)
* **Ingestion Source:** `https://api.weather.gov/alerts/active?area={STATE}&status=actual&message_type=alert,update` (per-state queries for ≤5 states) or `https://api.weather.gov/alerts/active?status=actual&message_type=alert,update` (nationwide batch when >5 states or marine/territory zones are monitored)
* **Format:** GeoJSON FeatureCollection (Common Alerting Protocol v1.2 / RFC 7946)
* **Frequency:** Evaluated every 5 minutes (`Promise.allSettled` parallel runner)
* **Geographic Scope:** All 50 states, District of Columbia, Puerto Rico (`PR`), US Virgin Islands (`VI`), Guam (`GU`), Northern Mariana Islands (`MP`), American Samoa (`AS`), and contiguous US coastal marine waters.
* **Operational Filtering & Office-Scoped VTEC (`server/src/feeds/nws.js`):** Drops any alert with non-`actual` `properties.status` (`Exercise`, `System`, `Test`, `Draft`), drops `cancel` `properties.messageType` bulletins, drops `/T.` test VTEC and non-`/O.` operational VTEC alerts (including alerts whose only matched VTEC codes are terminal `CAN`/`EXP`/`UPG` actions), and scopes all VTEC keys by issuing forecast office (`nws:<office>:<phenomena>:<significance>:<etn>`). Test/drill alerts such as `Practice/Demo Warning` (DMO) and `Test Message` (TST) are not active supported alerts and are filtered out at ingestion.

##### Complete Roster of All 109 Supported Operational NWS Alert Event Types:

1. **Severe Convective & High Wind Events (23 Events):**
   * `Tornado Warning` (TOR) — Tornado indicated by Doppler radar or confirmed by spotters. Immediate shelter required.
   * `Tornado Watch` (TOA) — Atmospheric conditions favorable for the development of severe tornadoes.
   * `Severe Thunderstorm Warning` (SVR) — Thunderstorm with winds $\ge 58\text{ mph}$ (50 knots) and/or hail $\ge 1.0\text{ inch}$ diameter.
   * `Severe Thunderstorm Watch` (SVA) — Conditions favorable for widespread severe convective storms.
   * `Severe Weather Statement` (SVS) — Critical real-time updates and trajectory tracking for active warnings.
   * `Special Weather Statement` (SPS) — Sub-severe or localized hazardous conditions (30–50 mph gusts, pea-sized hail).
   * `Extreme Wind Warning` (EWW) — Onset of sustained hurricane-force winds ($\ge 115\text{ mph}$) from eyewall landfall.
   * `High Wind Warning` (HWW) — Sustained non-convective winds $\ge 40\text{ mph}$ or gusts $\ge 58\text{ mph}$.
   * `High Wind Watch` (HWA) — Favorable conditions for high wind criteria within 12 to 48 hours.
   * `Wind Advisory` (WIY) — Sustained winds $31-39\text{ mph}$ or gusts $46-57\text{ mph}$.
   * `Lake Wind Advisory` (LWY) — Hazardous wind conditions on inland lakes affecting small craft.
   * `Gale Warning` (GLW) — Coastal/marine winds of $34-47\text{ knots}$ ($39-54\text{ mph}$).
   * `Gale Watch` (GLA) — Favorable marine conditions for gale-force winds.
   * `Storm Warning` (SRW) — Marine winds of $48-63\text{ knots}$ ($55-73\text{ mph}$).
   * `Storm Watch` (SRA) — Favorable marine conditions for storm-force winds.
   * `Hurricane Force Wind Warning` (HFW) — Non-tropical marine winds exceeding $64\text{ knots}$ ($\ge 74\text{ mph}$).
   * `Hurricane Force Wind Watch` (HFA) — Risk of hurricane-force marine winds within 12 to 48 hours.
   * `Tropical Storm Warning` (TRW) — Sustained tropical cyclone winds of $39-73\text{ mph}$ within 36 hours.
   * `Tropical Storm Watch` (TRA) — Tropical storm conditions possible within 48 hours.
   * `Hurricane Warning` (HUW) — Sustained hurricane winds ($\ge 74\text{ mph}$) expected within 36 hours.
   * `Hurricane Watch` (HUA) — Hurricane conditions possible within 48 hours.
   * `Typhoon Warning` (TYW) — Sustained tropical cyclone winds $\ge 74\text{ mph}$ in Northwest Pacific (Guam/CNMI).
   * `Typhoon Watch` (TYA) — Typhoon conditions possible in western Pacific within 48 hours.

2. **Hydrologic & Flood Events (18 Events):**
   * `Flash Flood Warning` (FFW) — Rapid, life-threatening inundation occurring or imminent within 6 hours.
   * `Flash Flood Watch` (FFA) — Favorable conditions for sudden, catastrophic flash flooding.
   * `Flash Flood Statement` (FFS) — Real-time updates, observed crests, and damage reports for active flash flood warnings.
   * `Flood Warning` (FLW) — Inundation of normally dry areas from overflowing rivers, streams, or poor drainage.
   * `Flood Watch` (FLA) — Favorable conditions for general or areal river flooding.
   * `Flood Advisory` (FLY) — Elevated water levels causing minor flooding and operational inconveniences.
   * `Flood Statement` (FLS) — Follow-up bulletins on river gauge crest projections and water body recessions.
   * `Coastal Flood Warning` (CFW) — Moderate to major coastal land flooding from tidal and wind anomalies.
   * `Coastal Flood Watch` (CFA) — Potential for significant coastal flooding within 12 to 48 hours.
   * `Coastal Flood Advisory` (CFY) — Minor coastal land inundation during high tide cycles.
   * `Coastal Flood Statement` (CFS) — Updates and wave wash-over reports for coastal zones.
   * `Lakeshore Flood Warning` (LSW) — Inundation along lake shorelines from wind-driven seiches and high lake stages.
   * `Lakeshore Flood Watch` (LSA) — Favorable conditions for lakeshore flooding within 12 to 48 hours.
   * `Lakeshore Flood Advisory` (LSY) — Minor wave splash-over and low-lying lakeshore flooding.
   * `Lakeshore Flood Statement` (LSS) — Narrative updates on lakeshore stage conditions.
   * `Hydrologic Advisory` (HYY) — Nuisance ponding on highways and low-water crossings.
   * `Hydrologic Statement` (HYS) — Daily river stage summaries and reservoir discharge bulletins.
   * `Beach Hazards Statement` (BHY) — Dangerous rip currents, sneaker waves, or longshore currents along coastlines.

3. **Winter Weather & Freezing Precipitation (25 Events):**
   * `Blizzard Warning` (BZW) — Sustained winds/gusts $\ge 35\text{ mph}$ with falling/blowing snow reducing visibility $< 1/4\text{ mile}$ for $\ge 3\text{ hours}$.
   * `Blizzard Watch` (BZA) — Favorable conditions for blizzard criteria within 12 to 48 hours.
   * `Winter Storm Warning` (WSW) — Heavy snow ($\ge 6\text{ inches}/12\text{h}$ or $\ge 8\text{ inches}/24\text{h}$), sleet, and/or significant ice accumulation.
   * `Winter Storm Watch` (WSA) — Risk of significant winter storm impacts within 12 to 48 hours.
   * `Winter Weather Advisory` (WWY) — Winter precipitation (snow, sleet, freezing rain) causing hazardous travel.
   * `Ice Storm Warning` (ISW) — Damaging ice accumulation $\ge 0.25\text{ inch}$ (structural damage and power outages).
   * `Freezing Rain Advisory` (ZRY) — Light glaze of ice accumulation on highways and surfaces.
   * `Freezing Fog Advisory` (ZFY) — Dense fog with temperatures $\le 32^\circ\text{F}$ causing thin black ice deposits.
   * `Freezing Spray Advisory` (ZSY) — Sea spray freezing upon vessel superstructures and coastal infrastructure.
   * `Heavy Freezing Spray Warning` (FSW) — Rapid, critical accumulation of freezing marine spray on structures.
   * `Heavy Freezing Spray Watch` (FSA) — Favorable conditions for heavy freezing spray.
   * `Frost Advisory` (FRY) — Widespread frost formation expected with temperatures $33-36^\circ\text{F}$.
   * `Freeze Warning` (FZW) — Surface temperatures dropping to $32^\circ\text{F}$ or below during growing season.
   * `Freeze Watch` (FZA) — Potential for sub-freezing temperatures within 12 to 48 hours.
   * `Hard Freeze Warning` (HZW) — Severe cold with temperatures dropping $\le 28^\circ\text{F}$ for $\ge 2\text{ hours}$ (pipe rupture hazard).
   * `Hard Freeze Watch` (HZA) — Potential for hard freeze conditions within 12 to 48 hours.
   * `Cold Weather Advisory` (CWA) — Dangerous ambient cold temperatures without wind chill criteria.
   * `Extreme Cold Warning` (ECW) — Life-threatening, dangerously low ambient temperatures without wind factor.
   * `Extreme Cold Watch` (ECA) — Risk of extreme cold conditions within 12 to 48 hours.
   * `Wind Chill Warning` (WCW) — Dangerously low wind chill temperatures (typically $-25^\circ\text{F}$ to $-40^\circ\text{F}$ depending on region).
   * `Wind Chill Watch` (WCA) — Potential for life-threatening wind chill within 12 to 48 hours.
   * `Wind Chill Advisory` (WCY) — Low wind chill values causing frostbite on exposed skin within 30 minutes.
   * `Avalanche Warning` (AVW) — High avalanche danger in mountainous backcountries.
   * `Avalanche Watch` (AVA) — Favorable conditions for dangerous snowpack releases.
   * `Avalanche Advisory` (AVY) — Moderate or localized mountain slope stability concerns.

4. **Fire Weather & Wildland Hazards (3 Events):**
   * `Red Flag Warning` (RFW) — Critical fire weather conditions (relative humidity $< 25\%$, sustained winds $\ge 15-20\text{ mph}$, dry vegetation). Automatically escalates facility safety buffers to 15.0 miles.
   * `Fire Weather Watch` (FWA) — Potential for critical Red Flag fire conditions within 12 to 48 hours.
   * `Extreme Fire Danger` (RFD) — Uncontrollable wildfire spread behavior forecasted by state forestry agencies.

5. **Extreme Heat & Atmospheric Visibility (11 Events):**
   * `Excessive Heat Warning` (EHW) — Daytime Heat Index $\ge 105^\circ\text{F}-110^\circ\text{F}$ (varies by latitude) for $\ge 2\text{ days}$.
   * `Excessive Heat Watch` (EHA) — Potential for dangerous heat wave conditions within 12 to 48 hours.
   * `Heat Advisory` (HTY) — Daytime Heat Index $100^\circ\text{F}-104^\circ\text{F}$ causing heat exhaustion risk.
   * `Dense Fog Advisory` (FGY) — Widespread visibility reduced to $\le 1/4\text{ mile}$ by radiation/advection fog.
   * `Dense Smoke Advisory` (SMY) — Widespread surface visibility reduced to $\le 1/4\text{ mile}$ by wildfire smoke.
   * `Dust Storm Warning` (DSW) — Severe dust reducing surface visibility to $< 1/4\text{ mile}$ with winds $\ge 40\text{ mph}$.
   * `Blowing Dust Advisory` (DUY) — Dust reducing visibility to between $1/4\text{ mile}$ and $1\text{ mile}$.
   * `Ashfall Warning` (AFW) — Volcanic eruption depositing airborne volcanic ash $\ge 1/4\text{ inch}$.
   * `Ashfall Advisory` (AFY) — Light volcanic ash dusting $< 1/4\text{ inch}$ causing respiratory and equipment filtration hazards.
   * `Air Quality Alert` (AQA) — Health advisory for elevated atmospheric ozone or particulate concentrations.
   * `Air Stagnation Advisory` (ASO) — Atmospheric inversion trapping stagnant pollutants in valley basins.

6. **Marine, Coastal & Tsunami Hazards (15 Events):**
   * `Special Marine Warning` (SMW) — Sudden marine thunderstorms with winds $\ge 34\text{ knots}$, hail $\ge 3/4\text{ inch}$, or waterspouts.
   * `Marine Weather Statement` (MWS) — Sub-severe marine disturbances and localized squalls.
   * `Small Craft Advisory` (SCA) — Sustained coastal winds $22-33\text{ knots}$ and/or hazardous seas $\ge 7\text{ feet}$.
   * `Small Craft Advisory For Hazardous Seas` (SCA) — Elevated wave heights without high winds.
   * `Small Craft Advisory For Rough Bar` (SCA) — Dangerous wave breaking at harbor and river entrance bars.
   * `Small Craft Advisory For Winds` (SCA) — Elevated wind speeds over enclosed bays and sounds.
   * `Hazardous Seas Warning` (SEW) — Ocean swells and wave heights threatening large commercial vessels.
   * `Hazardous Seas Watch` (SEA) — Risk of hazardous deep-water seas within 12 to 48 hours.
   * `Rip Current Statement` (RPY) — Moderate to high risk of life-threatening offshore rip current pull.
   * `High Surf Warning` (SUW) — Destructive breaking waves $\ge 12-20\text{ feet}$ causing beach erosion and structural damage.
   * `High Surf Advisory` (SUY) — Large breaking swells creating dangerous surf and shore break.
   * `Low Water Advisory` (LOW) — Abnormally low water levels restricting commercial vessel drafts.
   * `Marine Dense Fog Advisory` (MFY) — Coastal/offshore visibility reduced to $< 1\text{ nautical mile}$.
   * `Marine Freezing Spray Advisory` (MSY) — Ice accretion on vessel decks and coastal rigs.
   * `Tsunami Warning` (TSW) — Inundation tsunami imminent; evacuate coastal lowlands immediately.
   * `Tsunami Watch` (TSA) — Distant seismic event under evaluation for tsunami wave generation.
   * `Tsunami Advisory` (TSY) — Strong coastal currents and dangerous waves; clear beaches and harbors.
   * `Tsunami Information Statement` (TSS) — Informational bulletin confirming no tsunami threat following an earthquake.

7. **Civil & Non-Weather Emergency Messages (14 Events):**
   * `Civil Emergency Message` (CEM) — High-priority public directive issued by emergency management agencies.
   * `Child Abduction Emergency` (CAE) — AMBER Alert containing vehicle, license plate, and suspect broadcast telemetry.
   * `Civil Danger Warning` (CDW) — Military or civil threat targeting public security (hostile action, missile launch).
   * `Evacuation Immediate` (EVI) — Mandatory immediate physical evacuation of specified geographic zone.
   * `Law Enforcement Warning` (LEW) — Active shooter incident, violent riot, or armed fugitive manhunt.
   * `Hazardous Materials Warning` (HMW) — Major toxic industrial gas, fuel, or chemical release.
   * `Nuclear Power Plant Warning` (NUW) — Release of radioactive material or reactor breach.
   * `Radiological Hazard Warning` (RHW) — Radiological dirty bomb detonation or transit container rupture.
   * `Shelter In Place Warning` (SPW) — Airborne toxic plume or active threat requiring interior sealing and HVAC shutdown.
   * `911 Telephone Outage Emergency` (TOE) — Public safety answering point (PSAP) telecommunications failure.
   * `Administrative Message` (ADR) — Operational emergency management administrative notifications (non-`actual` drills/tests are filtered out).
   * `Earthquake Warning` (EQW) — ShakeAlert earthquake early warning notification.
   * `Volcano Warning` (VOW) — Explosive volcanic eruption imminent or underway.
   * `Fire Warning` (FRW) — Major municipal or structural fire threatening residential/commercial zones.

##### NWS Attached Data Fields & Telemetry Attributes:
* `id` — Uniform Resource Name (URN): `https://api.weather.gov/alerts/urn:oid:2.49.0.1.840.0.{UUID}`
* `geometry` — GeoJSON `Polygon` or `MultiPolygon` representing the warning polygon, or `null` if zone-based.
* `properties.areaDesc` — Semicolon-delimited list of impacted counties and zones (e.g. `"Greenville; Spartanburg"`).
* `properties.geocode.SAME` — 6-digit Specific Area Message Encoding county FIPS strings (e.g. `["045045"]`).
* `properties.geocode.UGC` — Array of NWS Universal Geographic Codes (e.g. `["SCC045", "SCZ006"]`).
* `properties.affectedZones` — Array of canonical API endpoints for affected weather forecast zones.
* `properties.sent` / `effective` / `onset` / `expires` / `ends` — ISO-8601 UTC timestamps.
* `properties.status` — Message status: `Actual` (only `status=actual` is ingested; `Exercise`, `System`, `Test`, and `Draft` are rejected).
* `properties.messageType` — Protocol type: `Alert`, `Update` (`message_type=alert,update` is requested and `Cancel` messages are rejected).
* `properties.category` — CAP category: `Met`, `Geo`, `Safety`, `Security`, `Rescue`, `Fire`, `Health`, `Env`, `Transport`, `Infra`, `CBRNE`, `Other`.
* `properties.severity` — Severity rank: `Extreme`, `Severe`, `Moderate`, `Minor`, `Unknown`.
* `properties.certainty` — Confidence: `Observed`, `Likely`, `Possible`, `Unlikely`, `Unknown`.
* `properties.urgency` — Action window: `Immediate`, `Expected`, `Future`, `Past`, `Unknown`.
* `properties.event` — Official NWS alert event string matching the 109 operational names above.
* `properties.senderName` — Issuing office name (e.g. `"NWS Greenville-Spartanburg SC"`).
* `properties.headline` — One-sentence emergency summary headline.
* `properties.description` — Detailed meteorologist diagnostic narrative, radar indicators, and threat impacts.
* `properties.instruction` — Specific protective action recommendations for life safety.
* `properties.response` — Recommended action: `Shelter`, `Evacuate`, `Prepare`, `Execute`, `Avoid`, `Monitor`, `Assess`, `None`.
* `properties.parameters` — Map of specialized meteorological diagnostic measurements:
  * `NWSheadline` — Array of headline strings.
  * `windThreat` — Radar-indicated or measured surface wind speed (e.g. `"OBSERVED 70 MPH"`).
  * `hailThreat` — Hail diameter criteria (e.g. `"RADAR INDICATED 1.75 IN"`).
  * `tornadoDetection` — Tornado validation source: `"RADAR INDICATED"` or `"OBSERVED"`.
  * `flashFloodDetection` — Flash flood criteria: `"RADAR ESTIMATED"`, `"OBSERVED"`, or `"GAUGE DETECTED"`.
  * `flashFloodDamageThreat` — Hydrologic threat escalation: `"BASE"`, `"CONSIDERABLE"`, or `"CATASTROPHIC"`.

---

#### Feed 2: USGS Earthquake Hazards Program (USGS Earthquakes)
* **Ingestion Source:** `https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/all_day.geojson`
* **Format:** GeoJSON FeatureCollection
* **Frequency:** Evaluated every 5 minutes
* **Scientific Physics Model:** USGS Ground Motion Prediction Equations (GMPE) computing physical attenuation radius:
  $$R = 10^{0.43 \times M - 0.003 \times \text{depth} - 0.75}$$
  *(Returns `0` for $M < 2.5$; enforces a 15-mile safety floor for $M \ge 3.0$, 5-mile floor for $2.5 \le M < 3.0$, and a **500-mile** hard cap. Live severity tiers in `server/src/feeds/usgs.js`: `Extreme` $\ge 7.0$, `Severe` $\ge 5.0$, `Moderate` $\ge 4.0$, `Minor` $< 4.0$.)*

##### Supported Seismic Alert Classifications & PAGER Levels:
1. `Micro-Seismic Events (M2.0 - M3.4)` — Minor crustal shifts; localized instrumental detections.
2. `Light to Moderate Shaking (M3.5 - M4.9)` — Felt indoors by residents; minor glassware breakage, no structural collapse.
3. `Strong to Major Earthquakes (M5.0 - M6.9)` — Significant structural damage to poorly designed buildings; heavy equipment displacement.
4. `Great Earthquakes (M7.0+)` — Widespread destruction, bridge failures, surface ground rupture, and liquefaction.
5. `PAGER Alert Levels (Prompt Assessment of Global Earthquakes for Response):`
   * 🟢 `Green PAGER` — No expected fatalities; damage under \$1 Million USD.
   * 🟡 `Yellow PAGER` — Localized casualties (1–99) and damage between \$1M and \$100M USD.
   * 🟠 `Orange PAGER` — Regional disaster with 100–999 casualties and damage between \$100M and \$1B USD.
   * 🔴 `Red PAGER` — Catastrophic disaster with $\ge 1,000$ fatalities and extensive regional damage $>\$1\text{B}$ USD.
6. `Tsunami Generation Flag (tsunami = 1)` — Oceanic subduction quakes with potential tsunami generation evaluated by NOAA.

##### USGS Attached Data Fields & Telemetry Attributes:
* `id` — USGS seismic event ID (e.g. `"us7000m8v1"`).
* `geometry.coordinates` — Exact 3-element array: `[longitude, latitude, depth_km]`.
* `properties.mag` — Numerical earthquake magnitude on Richter / Moment scale ($M_w, M_b, M_l$).
* `properties.place` — Geographic reference relative to nearest city (e.g. `"12 km ESE of Ridgecrest, CA"`).
* `properties.time` — Millisecond epoch timestamp of hypocenter rupture.
* `properties.updated` — Millisecond epoch timestamp of latest seismologist solution review.
* `properties.tz` — Timezone offset in minutes.
* `properties.url` — Permanent URL to the official USGS event summary web page.
* `properties.detail` — URL to the complete GeoJSON telemetry feed (phases, station picks, moment tensor).
* `properties.felt` — Total number of citizen "Did You Feel It?" (DYFI) reports received.
* `properties.cdi` — Community Decimal Intensity (CDI) score derived from citizen responses ($1.0 - 10.0$).
* `properties.mmi` — Maximum Instrumental Modified Mercalli Intensity calculated by ShakeMap algorithm ($I - X+$).
* `properties.alert` — PAGER alert string: `"green"`, `"yellow"`, `"orange"`, `"red"`, or `null`.
* `properties.status` — Solution quality: `"automatic"` (preliminary algorithm) or `"reviewed"` (reviewed by human seismologist).
* `properties.tsunami` — Tsunami flag integer: `1` (tsunami warning active/evaluated) or `0` (no oceanic hazard).
* `properties.sig` — Comprehensive significance score ($0 - 1000$) calculated from magnitude, PAGER, and DYFI counts.
* `properties.net` — Network identifier (e.g. `"us"`, `"ci"`, `"nc"`, `"ak"`, `"pr"`).
* `properties.code` — Network-specific event serial code.
* `properties.ids` — Comma-delimited list of cross-referenced network event IDs.
* `properties.sources` — Contributing seismic network stations.
* `properties.types` — Associated scientific products (e.g. `",dyfi,shakemap,moment-tensor,origin,"`).
* `properties.nst` — Number of seismic reporting stations utilized in hypocenter determination.
* `properties.dmin` — Epicentral distance to nearest recording station (degrees).
* `properties.rms` — Root mean square travel time residual (seconds).
* `properties.gap` — Azimuthal gap between reporting stations (degrees).
* `properties.magType` — Magnitude calculation method (`"mw"`, `"mww"`, `"mwr"`, `"ml"`).
* `properties.type` — Event classification (`"earthquake"`, `"quarry blast"`, `"nuclear explosion"`, `"ice quake"`).
* `properties.title` — Standardized display title (e.g. `"M 5.4 - 12 km ESE of Ridgecrest, CA"`).

---

#### Feed 3: NOAA National Hurricane Center (NHC Storms & Cones)
* **Ingestion Source:** `https://www.nhc.noaa.gov/CurrentStorms.json` & forecast shapefiles
* **Format:** JSON / GeoJSON
* **Frequency:** Active storms every 5 minutes; outlook areas every 15 minutes; storm map files when an advisory changes
* **Proximity Matching (`server/src/feeds/nhc.js`):** Evaluates active storms against facilities using a flat **500-mile** Haversine distance radius (`dist <= 500`), falling back to all facilities when none are within 500 miles. *(The helper `calculateStormApproachTrajectory` in `server/src/engine/physics.js` computes $\Delta\theta = |\theta_{\text{storm}} - \theta_{\text{fac}}|$ into $\le 25^\circ$ red, $26^\circ - 50^\circ$ yellow, and $> 50^\circ$ green, but is not currently invoked by `nhc.js` during ingestion.)*

##### Supported Tropical Classifications & Threat Levels:
1. `Tropical Weather Outlook (TWO)` — Disturbances with 48h / 7d genesis probabilities (Low $<40\%$, Medium $40-60\%$, High $>60\%$).
2. `Potential Tropical Cyclone (PTC)` — Non-closed systems posing coastal tropical storm/hurricane threats within 48 hours.
3. `Tropical Depression (TD)` — Closed tropical low with maximum sustained winds $\le 38\text{ mph}$ ($33\text{ knots}$).
4. `Tropical Storm (TS)` — Named system with maximum sustained winds $39-73\text{ mph}$ ($34-63\text{ knots}$).
5. `Category 1 Hurricane` — Sustained winds $74-95\text{ mph}$ ($64-82\text{ knots}$).
6. `Category 2 Hurricane` — Sustained winds $96-110\text{ mph}$ ($83-95\text{ knots}$).
7. `Category 3 Major Hurricane` — Sustained winds $111-129\text{ mph}$ ($96-112\text{ knots}$).
8. `Category 4 Major Hurricane` — Sustained winds $130-156\text{ mph}$ ($113-136\text{ knots}$).
9. `Category 5 Major Hurricane` — Sustained winds $\ge 157\text{ mph}$ ($\ge 137\text{ knots}$).
10. `Subtropical Storm / Depression` — Hybrid warm/cold core cyclones with wide wind fields.
11. `Post-Tropical Cyclone / Extratropical Remnants` — Former tropical systems retaining storm-force wind radii.
12. `Trajectory Helper Classifications (calculateStormApproachTrajectory in physics.js — not invoked by nhc.js):`
    * 🔴 **Direct Approach Corridor ($\le 25^\circ$):** Storm heading directly towards target coordinates.
    * 🟡 **Angled Threat Corridor ($26^\circ - 50^\circ$):** Angled approach vector.
    * 🟢 **Diverging / Recurving Safely ($> 50^\circ$):** System tracking away from target coordinates.

##### NHC Attached Data Fields & Telemetry Attributes:
* `id` — System storm identifier: Basin + Storm Number + Year (e.g. `"AL092026"`, `"EP042026"`, `"CP012026"`).
* `name` — Assigned tropical cyclone name (e.g. `"Helene"`, `"Milton"`).
* `classification` — Stage string (e.g. `"Hurricane 4"`, `"Tropical Storm"`).
* `basin` — Ocean basin: `"AL"` (Atlantic), `"EP"` (Eastern Pacific), `"CP"` (Central Pacific / Hawaii).
* `advisoryNumber` — Sequential advisory publication number (e.g. `"14"`, `"14A"`).
* `validTime` — UTC observation timestamp.
* `centerCoordinates` — Eye coordinates: `[latitude, longitude]`.
* `intensityMph` / `intensityKts` — Maximum sustained 1-minute surface winds.
* `pressureMb` — Minimum central atmospheric pressure in millibars (hPa).
* `headingDeg` — Forward steering vector azimuth ($0^\circ - 360^\circ$).
* `speedMph` — Forward motion translation velocity in miles per hour.
* `geometry.track` — GeoJSON LineString of past historical center positions and future 5-day forecasted waypoints.
* `geometry.cone` — GeoJSON Polygon of the official NHC 5-day probabilistic track uncertainty cone.
* `geometry.windRadii` — GeoJSON MultiPolygons detailing 34-knot (tropical storm force), 50-knot, and 64-knot (hurricane force) wind extent across quadrants (NE, SE, SW, NW).
* `geometry.coastalWatches` — Coastal lines under Tropical Storm or Hurricane Watch/Warning.
* `threatAnalysis.corridor` — Trajectory category: `"red"`, `"yellow"`, or `"green"`.
* `threatAnalysis.distanceMiles` — Distance in miles from storm eye to nearest monitored facility.
* `threatenedFacilityIds` — Explicit list of facility IDs intersecting the projected hazard corridor.

---

#### Feed 4: National Interagency Fire Center (NIFC Wildfires / WFIGS)
* **Ingestion Source:** ArcGIS REST: `WFIGS_Interagency_Perimeters_Current/FeatureServer/0/query`
* **Format:** GeoJSON FeatureCollection
* **Frequency:** Evaluated every 15 minutes
* **Proximity Buffer Model:** Evaluates a standard 5.0-mile buffer (with an absolute 1.0-mile floor). Automatically expands the buffer to **15.0 miles** if the facility's county is under an active NWS Red Flag Warning.

##### Supported Incident Types & Operational Tiers:
1. `Wildfire (WF)` — Unplanned wildland fire ignition (natural, accidental, or arson).
2. `Prescribed Fire (RX)` — Authorized, controlled vegetation management fire. Not ingested.
3. `Complex Incident (CX)` — Multi-fire disaster managed by unified Incident Command.
4. `Incident Management Tiers:`
   * `Type 5 / Type 4 Initial Attack` — Local fire district, engine crews, brush trucks.
   * `Type 3 Extended Attack` — Multi-agency coordination, initial air tanker support.
   * `Type 2 / Type 1 National Command` — National Interagency IMT deployment, inter-state hotshot crews, heavy air tankers.

##### NIFC Attached Data Fields & Telemetry Attributes:
* `attr_UniqueFireIdentifier` — Global IRWIN ID (e.g. `"2026-SCGSU-000142"`).
* `attr_IncidentName` — Official wildland incident name (e.g. `"Pinnacle Mountain Fire"`).
* `attr_IncidentTypeCategory` — Incident code: `"WF"`, `"CX"`, `"RX"`. Used only to filter out `RX`.
* `FireDiscoveryDateTime` — ISO-8601 UTC ignition discovery timestamp.
* `PercentContained` — Integer containment percentage ($0\% - 100\%$).
* `attr_IncidentSize` (else `poly_GISAcres`) — Total burned area in acres.
* `FireBehavior` — Current spread behavior: `"Smoldering"`, `"Creeping"`, `"Running"`, `"Torching"`, `"Crowning"`, `"Extreme"`.
* `IncidentManagementOrganization` — Managing team title (e.g. `"Type 1 IMT"`).
* `IncidentCommander` — Name of assigned Incident Commander (IC).
* `TotalPersonnelAssigned` — Number of wildland firefighters and personnel on-scene.
* `StructuresDestroyed` — Count of verified destroyed buildings.
* `StructuresThreatened` — Count of buildings within imminent 24-hour fire front.
* `EstimatedContainmentDate` — Projected date of 100% perimeter containment.
* `geometry` — Surveyed infrared perimeter `MultiPolygon` or origin `Point` `[lon, lat]`.

---

#### Feed 5: NOAA Storm Prediction Center (NOAA SPC Convective Outlooks)
* **Ingestion Source:** `https://www.spc.noaa.gov/products/outlook/day1otlk_cat.lyr.geojson`
* **Format:** GeoJSON FeatureCollection
* **Frequency:** Evaluated every 15 minutes (`DEFAULT_CONFIG.feeds.spc.intervalMinutes: 15`) via `isFeedDue`

##### Supported Categorical Risk Levels & Probabilistic Hazards:
1. `Categorical Severe Weather Tiers:`
   * `Level 0 - General Thunderstorms (TSTM / DN=2)` — 10% or greater probability of lightning; severe storms not expected.
   * `Level 1 - Marginal Risk (MRGL / DN=3)` — Isolated severe thunderstorms; short-lived, limited coverage.
   * `Level 2 - Slight Risk (SLGT / DN=4)` — Scattered severe storms; isolated supercells, damaging winds, localized hail.
   * `Level 3 - Enhanced Risk (ENH / DN=5)` — Numerous severe storms; persistent, widespread intense cells, multi-vortex tornadoes.
   * `Level 4 - Moderate Risk (MDT / DN=6)` — Widespread, long-lived severe storms; major tornado outbreak or derecho.
   * `Level 5 - High Risk (HIGH / DN=8)` — Extremely rare; violent, destructive tornado outbreak or devastating derecho.
2. `Probabilistic Hazard Layers:`
   * `Tornado Probabilities:` `2%`, `5%`, `10%`, `15%`, `30%`, `45%`, `60%` probability of tornado within 25 miles of a point.
   * `Significant Tornado (Hatched / SIG TOR):` 10% or greater chance of violent EF2 - EF5 tornadoes.
   * `Severe Hail Probabilities:` `5%`, `15%`, `30%`, `45%`, `60%` chance of hail $\ge 1.0\text{ inch}$.
   * `Significant Hail (Hatched / SIG HAIL):` 10% or greater chance of destructive hail $\ge 2.0\text{ inches}$ (baseball-size).
   * `Damaging Wind Probabilities:` `5%`, `15%`, `30%`, `45%`, `60%` chance of wind gusts $\ge 58\text{ mph}$.
   * `Significant Wind (Hatched / SIG WIND):` 10% or greater chance of hurricane-force wind gusts $\ge 75\text{ mph}$.
3. `Mesoscale Convective Discussions (MCD) & Severe Watches:`
   * `Severe Thunderstorm Watch` & `Tornado Watch`.
   * `Particularly Dangerous Situation (PDS) Watch` — Rare alert for intense, violent tornado threats.

##### SPC Attached Data Fields & Telemetry Attributes:
* `DN` — Numerical category code: `2` (TSTM), `3` (MRGL), `4` (SLGT), `5` (ENH), `6` (MDT), `8` (HIGH).
* `VALID` — Product validity period string (e.g. `"1200Z - 1200Z"`).
* `EXPIRE` — UTC expiration timestamp.
* `ISSUE` — UTC generation timestamp.
* `LABEL` — Categorical label (e.g. `"SLGT"`, `"ENH"`, `"HIGH"`).
* `LABEL2` — Secondary hazard probability label (e.g. `"10% Hatched Tornado"`).
* `geometry` — GeoJSON `MultiPolygon` representing spatial risk boundary.
* `discussion` — Full meteorologist technical analysis detailing CAPE, helicity, and shear values.

---

#### Feed 6: EPA AirNow AQI (Air Quality Index)
* **Ingestion Source:** `https://www.airnowapi.org/aq/observation/latLong/current/`
* **Format:** REST JSON
* **Frequency:** Evaluated every 60 minutes (`DEFAULT_CONFIG.feeds.airnow.intervalMinutes: 60`) via `isFeedDue`
* **Threshold Filter:** Alerts triggered when calculated AQI exceeds **150** (Unhealthy, Very Unhealthy, or Hazardous).

##### Supported Criteria Pollutants & AQI Tiers:
1. `Monitored Criteria Pollutants:`
   * `PM2.5` — Fine respirable particulate matter ($\le 2.5\ \mu\text{m}$) from wildfire smoke and engine exhaust.
   * `PM10` — Coarse inhalable particulate matter ($\le 10\ \mu\text{m}$) from dust storms and construction.
   * `OZONE (O3)` — Ground-level photochemical smog causing pulmonary irritation.
   * `CO`, `NO2`, `SO2` — Toxic carbon monoxide, nitrogen dioxide, and sulfur dioxide industrial gases.
2. `Official EPA AQI Tiers:`
   * 🟢 `Good (0 - 50)` — Air quality satisfactory; zero health risk.
   * 🟡 `Moderate (51 - 100)` — Acceptable air quality; minor concern for unusually sensitive individuals.
   * 🟠 `Unhealthy for Sensitive Groups - USG (101 - 150)` — Active children/adults with asthma affected.
   * 🔴 `Unhealthy (151 - 200)` — General public experiences health effects; sensitive groups experience serious effects.
   * 🟣 `Very Unhealthy (201 - 300)` — Emergency health alert; serious health effects for entire population.
   * 🟤 `Hazardous (301 - 500)` — Catastrophic health warning; entire population severely impacted.

##### AirNow Attached Data Fields & Telemetry Attributes:
* `DateObserved` — Observation date string (`"YYYY-MM-DD"`).
* `HourObserved` — UTC hour integer ($0 - 23$).
* `LocalTimeZone` — Reporting station timezone (e.g. `"EST"`).
* `ReportingArea` — Regional monitoring area (e.g. `"Greenville-Spartanburg"`).
* `StateCode` — Two-letter state postal code.
* `Latitude` / `Longitude` — Exact GPS coordinates of the air monitoring sensor.
* `ParameterName` — Pollutant name (`"PM2.5"`, `"PM10"`, `"OZONE"`).
* `AQI` — Calculated numerical Air Quality Index value ($0 - 500$).
* `Category.Number` — Category integer ($1 - 6$).
* `Category.Name` — Descriptive category string (`"Unhealthy"`, `"Hazardous"`).
* `Discussion` — Specific life-safety protective recommendations (e.g. "Seal HVAC outdoor air intakes; dismiss outdoor operations").

---

#### Layer 7 (Map-Only): USGS River Gauges (Water Data API)
* **Ingestion Source:** `https://api.waterdata.usgs.gov/ogcapi/v1/collections/latest-continuous/items?bbox=<w,s,e,n>&parameter_code=00065&time=<24 hours ago>/..` via `GET /api/map/rivers?bbox=w,s,e,n`
* **Format:** WaterML JSON normalized to GeoJSON map features (`maxFeatures: 300`)
* **Execution Mode:** **On-Demand Map-Only Layer (`mapOnly: true`)** — never polled by cron and never dispatches alerts (diagnostics return `mapOnly: true`).
* **Viewport & Cache Guardrails:** Requires Leaflet zoom $\ge 7$ and bounding-box area $\le 24\text{ deg}^2$ with a 3-minute (`180000 ms`) in-memory cache. Calibrated NOAA NWPS per-gauge flood-stage alerting remains a future roadmap item.

##### Supported Hydrologic Stages:
1. `Action Stage` — River stage approaching top of stream banks; emergency managers initiate monitoring.
2. `Minor Flood Stage` — Water exceeds banks; low-lying access roads, parking aprons, and parklands inundated.
3. `Moderate Flood Stage` — Inundation of structures, access roads, and secondary highways; selective facility evacuations.
4. `Major Flood Stage` — Extensive inundation of industrial buildings, major highway closures, utility loss.
5. `Record Flood Stage` — River level exceeds the historical all-time peak crest recorded at that gauging station.

##### USGS Water Services Attached Data Fields:
* `sourceInfo.siteName` — Gauge station title (e.g. `"REEDY RIVER NEAR GREENVILLE, SC"`).
* `sourceInfo.siteCode` — Unique 8-to-10 digit USGS site number (e.g. `"02164000"`).
* `sourceInfo.geoCoords` — Sensor latitude, longitude, and elevation.
* `variable.variableCode` — Parameter code (`"00065"` = Gage height, `"00060"` = Discharge/flow rate).
* `values.value` — Observed water stage height in feet.
* `values.dateTime` — ISO-8601 observation timestamp.
* `values.qualifiers` — Data quality flag: `"A"` (Approved) or `"P"` (Provisional).
* `floodThresholds.actionStage` — Action stage threshold in feet.
* `floodThresholds.minorFloodStage` — Minor flood threshold in feet.
* `floodThresholds.moderateFloodStage` — Moderate flood threshold in feet.
* `floodThresholds.majorFloodStage` — Major flood threshold in feet.
* `crestForecast` — Forecast crest height in feet and projected crest timestamp.
* `trend` — Directional stream trend: `"Rising"`, `"Falling"`, or `"Steady"`.

---

#### Feed 8: NOAA Space Weather Prediction Center (SWPC)
* **Ingestion Source:** `https://services.swpc.noaa.gov/products/alerts.json`
* **Format:** JSON Array
* **Frequency:** Evaluated every 5 minutes (`feeds.space.intervalMinutes: 5`)
* **Operational Scope:** Enterprise-wide (`isBasinWide = true`) parsing only high-impact `WARNING`, `WATCH`, or `ALERT` bulletins issued within the last **4 hours** for **G3–G5** (Geomagnetic Storm), **R3–R5** (Radio Blackout), and **S3–S5** (Solar Radiation Storm). Lower tiers (`G1–G2`, `R1–R2`, `S1–S2`) and raw `Kp >= 5` thresholds are not triggered.

##### Supported NOAA Space Weather Scales:
1. `Geomagnetic Storms (G-Scale / Kp Index):`
   * `G1 - Minor (Kp = 5)` — Weak power grid fluctuations; minor satellite operations impacts.
   * `G2 - Moderate (Kp = 6)` — High-latitude power systems experience voltage alarms; transformer damage possible during long storms.
   * `G3 - Strong (Kp = 7)` — Voltage corrections required on bulk power grids; satellite drag increases; GPS navigation degrades.
   * `G4 - Severe (Kp = 8)` — Possible widespread voltage control problems and protective tripping of key grid assets; satellite orientation anomalies.
   * `G5 - Extreme (Kp = 9)` — Complete collapse of power grid transformer systems; extensive satellite communication and HF radio blackouts for days.
2. `Solar Radiation Storms (S-Scale / High-Energy Protons):`
   * `S1 - Minor` ($10\text{ pfu}$) to `S5 - Extreme` ($100,000\text{ pfu}$) — Biological radiation risk to astronauts and polar flights; satellite solar panel degradation.
3. `Radio Blackouts (R-Scale / Solar X-Ray Flux):`
   * `R1 - Minor` ($M1\text{ flare}$) to `R5 - Extreme` ($X20+\text{ flare}$) — Complete daylight high-frequency (HF) radio communication blackouts and satellite loss-of-lock.

##### SWPC Attached Data Fields & Telemetry Attributes:
* `product_id` — SWPC bulletin ID (e.g. `"ALTEFK"`, `"WARK07"`).
* `issue_datetime` — ISO-8601 UTC issuance timestamp.
* `message` — Complete official SWPC advisory bulletin narrative.
* `scale` — Scale type (`"G"`, `"S"`, `"R"`) and intensity rating ($1 - 5$).
* `kp_index` — Planetary Kp index ($0.0 - 9.0$).
* `flux` — Energetic particle flux ($10\text{ MeV}$) or solar X-ray flux ($W/m^2$).
* `affected_systems` — Impacted infrastructure tags (`"Power Grid"`, `"Satellite Telecom"`, `"Aviation HF"`).

---

#### Feed 9: NOAA CO-OPS Coastal Tides (Map-Only On-Demand Layer)
* **Ingestion Source:** `GET /api/map/tides?bbox=w,s,e,n` → `https://api.tidesandcurrents.noaa.gov/api/prod/datagetter` (24h-cached station discovery via `mdapi/prod/webapi/stations.json?type=waterlevels`, up to `24` stations per viewport)
* **Format:** REST JSON → GeoJSON `FeatureCollection` (`mapOnly: true`)
* **Execution Mode:** On-demand viewport query only (5-minute per-station in-memory cache; **never polled by cron and never dispatches alerts**).
* **Datum & Units:** Queries `product=water_level`, `datum=MLLW`, `units=english` (feet).

##### NOAA CO-OPS Attached Data Fields:
* `stationId` — 7-digit NOAA station number (e.g. `"8665530"` Charleston Harbor, SC).
* `stationName` — Coastal harbor / pier name.
* `latitude` / `longitude` — Sensor geographic location.
* `datum` — Vertical reference datum (`"MLLW"`).
* `timestamp` — UTC observation timestamp.
* `waterLevelFt` — Measured real-time water elevation in feet (MLLW).

---

#### Feed 10: FEMA IPAWS-OPEN (Integrated Public Alert and Warning System)
* **Ingestion Source:** OpenFEMA Disaster Declarations & CAP v1.2 Gateway
* **Format:** OASIS Common Alerting Protocol (CAP) v1.2 XML & JSON
* **Frequency:** Evaluated every 60 minutes, or every 5 minutes with a custom CAP feed
* **Matching Engine:** Namespace-tolerant XML parser matching against county FIPS, EAS SAME, and `areaDesc` strings.

##### Supported CAP Event Categories & Non-Weather Codes:
1. `CAP Alert Categories:`
   * `Geo` — Geophysical hazards (earthquakes, landslides, tsunamis, volcanic ash).
   * `Met` — Severe meteorological hazards.
   * `Safety` — General public safety and health emergencies.
   * `Security` — Law enforcement warnings, armed active shooter, violent civil security threats.
   * `Rescue` — Search and rescue operations.
   * `Fire` — Structural, wildland, or industrial fires.
   * `Health` — Epidemics, biological threats, contaminated water supplies.
   * `Env` — Toxic industrial spills, hazardous materials leaks.
   * `Transport` — Bridge collapses, rail derailments, major interstate shutdowns.
   * `Infra` — Power grid collapses, dam breaches, telecommunications failures.
   * `CBRNE` — Chemical, Biological, Radiological, Nuclear, and Explosive weapons incidents.
2. `Non-Weather Emergency Messages (NWEM):`
   * `CEM` — Civil Emergency Message.
   * `CAE` — Child Abduction Emergency (AMBER Alert).
   * `CDW` — Civil Danger Warning.
   * `EVI` — Evacuation Immediate.
   * `FRW` — Fire Warning.
   * `HMW` — Hazardous Materials Warning.
   * `LEW` — Law Enforcement Warning (Active Shooter / Armed Manhunt).
   * `LAE` — Local Area Emergency.
   * `NUW` — Nuclear Power Plant Warning.
   * `RHW` — Radiological Hazard Warning.
   * `SPW` — Shelter In Place Warning.
   * `TOE` — 911 Telephone Outage Emergency.

##### FEMA IPAWS OASIS CAP v1.2 Attached Data Fields:
* `<identifier>` — Unique sender-assigned GUID string.
* `<sender>` — Authoring Collaborative Operating Group (COG) ID (e.g. `"FEMA-IPAWS"` or county 911 dispatch).
* `<sent>` — ISO-8601 UTC broadcast timestamp.
* `<status>` — Alert status: `Actual`, `Exercise`, `System`, `Test`, `Draft`.
* `<msgType>` — Message action: `Alert`, `Update`, `Cancel`, `Ack`, `Error`.
* `<scope>` — Dissemination scope: `Public`, `Restricted`, `Private`.
* `<info.category>` — Primary emergency category (`Geo`, `Met`, `Safety`, `Security`, etc.).
* `<info.event>` — Human-readable event description.
* `<info.urgency>` — Time horizon: `Immediate`, `Expected`, `Future`, `Past`, `Unknown`.
* `<info.severity>` — Severity: `Extreme`, `Severe`, `Moderate`, `Minor`, `Unknown`.
* `<info.certainty>` — Confidence: `Observed`, `Likely`, `Possible`, `Unlikely`, `Unknown`.
* `<info.eventCode>` — Standard SAME event abbreviation (e.g. `CEM`, `EVI`, `LEW`).
* `<info.effective>` / `<info.onset>` / `<info.expires>` — ISO-8601 timestamps.
* `<info.senderName>` — Issuing public safety agency name.
* `<info.headline>` — Brief emergency summary headline.
* `<info.description>` — Complete public emergency notification text.
* `<info.instruction>` — Immediate mandatory life-safety protective directives.
* `<info.responseType>` — Recommended response: `Shelter`, `Evacuate`, `Prepare`, `Execute`, `Avoid`, `Monitor`, `Assess`, `None`.
* `<info.area.areaDesc>` — Geographic description of affected county or municipality.
* `<info.area.polygon>` — Space-delimited coordinate pairs `lat,lon lat,lon ...` representing physical danger boundary.
* `<info.area.circle>` — Point and radius `lat,lon radius_km`.
* `<info.area.geocode>` — Standardized SAME and FIPS 6-digit county identification codes.

---

#### Feed 11: NOAA Weather Prediction Center (WPC) Excessive Rainfall Outlook (ERO)
* **Ingestion Source:** `https://mapservices.weather.noaa.gov/vector/rest/services/hazards/wpc_precip_hazards/MapServer/0/query?where=1%3D1&outFields=*&f=geojson`
* **Format:** GeoJSON FeatureCollection (MultiPolygon hazard risk contours)
* **Frequency:** Evaluated every 15 minutes (**Day 1** outlook cycle only)
* **Geographic Scope:** Contiguous United States (CONUS)
* **Spatial Matching:** MultiPolygon ray-casting point-in-geometry with AABB bounding box pre-filtering and `5.0`-mile default buffer (`config.wpc.bufferMiles`) against facility coordinates.

##### Supported WPC Risk Levels & Flash Flood Probabilities:
1. `MRGL` — **Marginal Risk (Level 1)**: At least 5% to 15% probability of rainfall exceeding flash flood guidance within 25 miles of a point. Severity: `Minor`.
2. `SLGT` — **Slight Risk (Level 2)**: At least 15% to 40% probability of rainfall exceeding flash flood guidance within 25 miles of a point. Severity: `Moderate`.
3. `MDT` — **Moderate Risk (Level 3)**: At least 40% to 70% probability of rainfall exceeding flash flood guidance within 25 miles of a point. Severity: `Severe`.
4. `HIGH` — **High Risk (Level 4)**: Greater than 70% probability of rainfall exceeding flash flood guidance within 25 miles of a point. Severe life-threatening flash flooding expected. Severity: `Extreme`.

##### WPC ERO Attached Data Fields:
* `id` — Unique hazard identifier string (e.g. `wpc:ero:d1:SLGT:2026-09-23T12:00:00Z`).
* `source` — Fixed provider identifier: `"wpc_ero"`.
* `category` — Fixed hazard category: `"Precipitation"`.
* `event` — Human-readable risk description (e.g. `"WPC Excessive Rainfall: Slight Risk (Level 2)"`).
* `severity` — Normalized severity: `"Minor"`, `"Moderate"`, `"Severe"`, or `"Extreme"`.
* `urgency` — Urgency horizon: `"Expected"`.
* `certainty` — Confidence: `"Likely"`.
* `headline` — Operational summary: `"NOAA WPC Day 1 Excessive Rainfall Outlook: Slight Risk (15% - 40% flash flood risk)"`.
* `description` — Detailed meteorological narrative explaining expected precipitation totals, convective ground saturation, and infrastructure flash flooding potential.
* `geometry` — MultiPolygon / Polygon GeoJSON geometry coordinates defining the spatial hazard boundary.
* `affectedFacilityIds` — Array of facility IDs located within the active risk contour.
* `effective` — ISO-8601 validity start timestamp (`VALID` property).
* `expires` — ISO-8601 expiration timestamp (`EXPIRE` property).
* `telemetry.day` — Ingested forecast day (`1`, Day 1 only).
* `telemetry.riskCode` — Standard abbreviation (`MRGL`, `SLGT`, `MDT`, `HIGH`).
* `telemetry.riskLevel` — Numeric rank (1 to 4).
* `telemetry.probability` — Statistical flash flood probability interval (`"15% - 40%"`).
* `telemetry.color` — Hex styling token (`#7FE57F`, `#FFE066`, `#FF4500`, `#FF00FF`).

---

#### Feed 12: NOAA / USGS Tsunami Warning Centers (NTWC & PTWC)
* **Ingestion Source:**
  * National Tsunami Warning Center (NTWC): `https://www.tsunami.gov/events/xml/PAAQAtom.xml` (US East Coast / Atlantic Seaboard, Gulf Coast, US West Coast, Alaska, and Canada).
  * Pacific Tsunami Warning Center (PTWC): `https://www.tsunami.gov/events/xml/PHEBAtom.xml` (Hawaii, Puerto Rico, US Virgin Islands, Guam, Northern Mariana Islands, American Samoa, and Pacific Basin).
* **Format:** Atom 1.0 XML with OASIS Common Alerting Protocol (CAP) v1.2 emergency namespace.
* **Frequency:** Evaluated every 5 minutes.
* **Spatial Matching:** Multi-stage polygon ray-casting and coastal state/territory proximity matching.

##### Supported Tsunami Bulletin Categories:
1. `Tsunami Warning` — Imminent or underway destructive tsunami waves. Immediate coastal evacuation to high ground or inland required. Severity: `Extreme`.
2. `Tsunami Advisory` — Strong currents and dangerous coastal waves imminent or underway. Beach, harbor, and marina closures required. Severity: `Severe`.
3. `Tsunami Watch` — Major earthquake occurred with potential to generate destructive tsunamis; early notification for coastal preparation. Severity: `Moderate`.
4. `Tsunami Information Statement` — Seismic evaluation bulletin confirming no significant tsunami hazard or distant minor wave propagation. Severity: `Minor`.

##### Tsunami Warning Center Attached Data Fields:
* `id` — Authoring agency unique GUID string (e.g. `tsunami:urn:oid:2.49.0.1.840.0.tsunami.2026.09.23.001`).
* `source` — Fixed provider identifier: `"tsunami_gov"`.
* `category` — Fixed hazard category: `"Tsunami"`.
* `event` — Official bulletin title: `"Tsunami Warning"`, `"Tsunami Advisory"`, `"Tsunami Watch"`, or `"Tsunami Information Statement"`.
* `severity` — Normalized severity: `"Extreme"`, `"Severe"`, `"Moderate"`, or `"Minor"`.
* `urgency` — Operational urgency: `"Immediate"` (Warnings/Advisories) or `"Expected"` (Watches).
* `certainty` — Scientific certainty: `"Observed"` (Warnings) or `"Likely"` (Watches).
* `headline` — Emergency summary headline extracted from bulletin `<title>`.
* `description` — Full textual tsunami bulletin detailing epicenter, depth, earthquake magnitude, estimated wave arrival times, and protective directives.
* `geometry` — GeoJSON Polygon or Point defining coastal warning envelope.
* `affectedFacilityIds` — Array of coastal facility IDs within the alert polygon or matched coastal state/territory.
* `effective` — ISO-8601 bulletin broadcast timestamp (`<updated>`).
* `expires` — ISO-8601 bulletin expiration timestamp (`<cap:expires>`).
* `telemetry.rawTitle` — Unmodified agency bulletin title.
* `telemetry.areaDesc` — Textual coastal reach descriptions (e.g. `"Coastal South Carolina, Coastal Georgia, Coastal Florida"`).

---

#### Layer 13 (Map-Only): NOAA National Data Buoy Center (NDBC Real-Time Offshore Buoys)
* **Ingestion Source:** `https://www.ndbc.noaa.gov/data/latest_obs/latest_obs.txt` via `GET /api/map/buoys?bbox=w,s,e,n`
* **Format:** Single-file whitespace-delimited real-time meteorological observation table normalized to GeoJSON map features (`maxFeatures: 300`).
* **Execution Mode:** **On-Demand Map-Only Layer (`mapOnly: true`)** — never polled by cron and never dispatches alerts (diagnostics return `mapOnly: true`).
* **Geographic Scope & Caching:** US and global offshore buoys filtered to the active map viewport with a 5-minute (`300000 ms`) in-memory cache.
* **Reference Observation Context:** Displays live wave height, wind speed/gusts, barometric pressure, and water temperature markers on the Command Map without generating scheduled alerts.

##### NDBC Anomaly & Hazard Threshold Criteria:
1. `High Wave Swell` — Significant wave height $\ge 12.0\text{ ft}$ (3.66 m). Wave heights $\ge 20.0\text{ ft}$ automatically escalate to `Extreme` severity.
2. `Gale / Storm Gusts` — Peak wind gusts $\ge 40.0\text{ knots}$ ($46.0\text{ mph}$). Gusts $\ge 55.0\text{ knots}$ escalate to `Extreme` severity.
3. `Sharp Barometric Drop` — Atmospheric pressure depression $\le 995.0\text{ mb}$ (hPa), signaling rapid cyclogenesis or approaching hurricane eyewalls.

##### NDBC Real-Time Buoy Attached Data Fields:
* `id` — Station observation identifier string (e.g. `ndbc:buoy:41004:1727110`).
* `source` — Fixed provider identifier: `"ndbc_buoy"`.
* `category` — Fixed hazard category: `"Marine"`.
* `event` — Human-readable buoy alert event (e.g. `"Marine Sea State: Buoy 41004 (Edisto, SC)"`).
* `severity` — Normalized severity: `"Severe"` (standard breach) or `"Extreme"` (swells $\ge 20\text{ ft}$ or gusts $\ge 55\text{ kts}$).
* `urgency` — Urgency horizon: `"Immediate"`.
* `certainty` — Observation confidence: `"Observed"`.
* `headline` — Dynamic multi-metric breach summary: `"Offshore Buoy 41004 (Edisto, SC) reports Wave Swell 14.2 ft (≥12 ft) & Gale Gusts 48 mph within 42 miles"`.
* `description` — Full marine observation bulletin with geographic coordinates, observed triggers, and coastal infrastructure impact assessment.
* `geometry` — GeoJSON Point at buoy coordinates `[lon, lat]`.
* `affectedFacilityIds` — Array of coastal facility IDs within proximity radius of the triggered buoy.
* `effective` — ISO-8601 observation timestamp.
* `expires` — ISO-8601 auto-expiration timestamp (4 hours post-observation).
* `telemetry.stationId` — NDBC alphanumeric station identifier (e.g. `"41004"`, `"42001"`, `"46086"`).
* `telemetry.stationName` — Geographic station name (e.g. `"Edisto, SC"`, `"Mid Gulf"`, `"San Clemente Basin, CA"`).
* `telemetry.waveHeightFt` — Significant wave height in feet.
* `telemetry.waveHeightMeters` — Significant wave height in meters.
* `telemetry.windSpeedKts` — Sustained wind speed in knots.
* `telemetry.windGustKts` — Peak wind gust in knots.
* `telemetry.windGustMph` — Peak wind gust in miles per hour.
* `telemetry.pressureMb` — Sea-level atmospheric pressure in millibars (hPa).
* `telemetry.waterTempC` — Sea surface water temperature in degrees Celsius.
* `telemetry.distanceMiles` — Distance in miles to the nearest impacted facility.

---

# 5. Step-by-Step Installation & Deployment Walkthrough

### 5.1 Automated One-Click Deployment (Recommended)

#### Step 1: Clone Repository & Install Tooling
```bash
git clone https://github.com/StripedLens/farwarn.git
cd farwarn
npm install
```

#### Step 2: (Optional) Drop Firebase Service Account
If using Firebase push notifications:
* Download `service-account.json` from your Firebase Console.
* Drop the file directly into the project root directory.

#### Step 3: Run the Resumable Setup Command
```bash
npm run setup
```
* **Step-by-Step Installer Workflow:**
  1. **Upfront Credential Wizard & Incremental Persistence:** Prompts for `ADMIN_API_KEY`, `BOOTSTRAP_ADMIN_EMAIL`, `NWS_CONTACT_EMAIL`, optional custom domain, and optional notification channels. **Saves each secret to `.env` immediately upon acceptance** so progress is never lost if the terminal closes.
  2. **Wrangler Template Bootstrap & Route Cleanup:** Ensures `server/wrangler.toml` exists (bootstrapping from `server/wrangler.example.toml` if missing), writes your NOAA `NWS_CONTACT_EMAIL` / `NWS_USER_AGENT`, and removes any `[[routes]]` block when the custom domain prompt is left blank so the Worker deploys to `*.workers.dev`.
  3. **Cloudflare Authentication Check:** Runs `wrangler whoami`. If not logged in, launches a 1-click browser login window or accepts an API token.
  4. **Resumable KV Discovery:** Inspects `server/wrangler.toml`. If `HAZARD_KV_ID_PLACEHOLDER` is present (or no 32-hex KV ID is bound), provisions a new `HAZARD_KV` namespace on Cloudflare and writes the ID locally; otherwise skips creation.
  5. **Secret Encryption & Upload:** Provisions all credentials into Cloudflare via `wrangler secret put` with visual percentage progress bars.
  6. **Edge Deployment:** Deploys the unified worker and 5-minute hazard crons using `wrangler deploy`.
  7. **Security Cleanup:** Prompts whether to delete the local `.env` file once secrets are safely secured in the cloud.
  8. **Output:** Displays the live dashboard URL and master keys.
  * **Maintainer `npm run deploy` Note:** `server/wrangler.toml` is gitignored, so production KV IDs and custom domain routes remain local to your machine while `server/wrangler.example.toml` stays clean in git.

---

### 5.2 Headless Docker Deployment (Self-Hosted Linux/Windows)

To run without Cloudflare on an on-premise Linux server, Docker container, or local machine:

#### Step 1: Configure Environment (`.env`)
```env
PORT=8787
HOST=0.0.0.0
DATA_DIR=/app/data
SQLITE_PATH=/app/data/region_alerts.db
ADMIN_API_KEY=your_secure_master_token
BOOTSTRAP_ADMIN_EMAIL=admin@yourdomain.com
CRON_INTERVAL_MS=300000
EMAIL_PROVIDER=ses
EMAIL_FROM=alerts@yourdomain.com
EMAIL_RECIPIENTS=ops@yourdomain.com
```

#### Step 2: Build & Launch with Docker Compose
```bash
docker compose up -d --build
```
The Docker container runs a built-in background timer and native `node:sqlite` storage adapter, honoring `PORT`, `HOST`, and `CRON_INTERVAL_MS` from `.env` (defaulting to `8787`, `0.0.0.0`, and `300000` when unset) with zero cloud dependencies.

Or run natively with Node.js 22+:
```bash
npm start
```
`server/src/standalone.js` automatically loads `.env` at startup using `env-over-file` precedence (explicit shell or container environment variables always override `.env`) and logs a clear startup warning if `ADMIN_API_KEY` remains empty.

---

### 5.3 Cross-Platform Flutter Client Compilation

Located in `client/` directory:

#### Run in Development Mode:
```bash
cd client
flutter pub get
flutter run -d windows   # or -d android / -d chrome
```

#### Build Android APK:
```bash
cd client
flutter pub get
flutter build apk --release
```
*Outputs: `client/build/app/outputs/flutter-apk/app-release.apk`*

#### Build Windows Desktop Application:
```bash
flutter build windows --release
```
*Outputs: `client/build/windows/runner/Release/region_alerts.exe`*

#### Build iOS App (macOS required):
```bash
flutter build ipa --release
```
*Upload to TestFlight or distribute via Apple Business Manager / MDM.*

---

### 5.4 Enterprise Disaster Recovery & High-Availability Backup Guide

Mission Control is designed for uninterrupted continuous operation. Follow these procedures to backup, snapshot, and restore the operational state:

#### 1. SQLite Standalone & Docker Backup Procedure
When deployed via Docker or Node.js standalone, the entire state (facilities, group hierarchies, user approval directory, pre-approved invites, and persistent configurations) resides in the single SQLite database file (`./data/region_alerts.db` on the host, mounted to `/app/data/region_alerts.db` inside the container per `docker-compose.yml`):

* **Online Hot Snapshot (Zero Downtime, No `sqlite3` CLI Required):**
  `SqliteStorageAdapter` (`server/src/storage/sqlite.js`) enables SQLite Write-Ahead Logging (`PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000;`). The Docker runtime image (`node:22-alpine`) intentionally ships without the `sqlite3` CLI package; instead, use the bundled zero-dependency Node 22 script [`scripts/backup-sqlite.mjs`](../scripts/backup-sqlite.mjs), which uses native `node:sqlite` (`DatabaseSync`) and `VACUUM INTO` to produce a consistent, integrity-checked (`PRAGMA integrity_check`) single-file snapshot:
  ```bash
  # Docker: create timestamped snapshot inside the running container (written to host ./data/)
  docker exec region_alerts_mission_control node scripts/backup-sqlite.mjs

  # Standalone host: snapshot $SQLITE_PATH (default ./data/region_alerts.db) to a specific file
  node scripts/backup-sqlite.mjs ./data/backup_$(date +%Y%m%d_%H%M%S).db
  ```
* **Automated Nightly Backup Cron:**
  `scripts/backup-sqlite.mjs` writes to a temporary file in the target directory, verifies `PRAGMA integrity_check`, and atomically renames the snapshot into place, so overwriting a fixed filename such as `/app/data/nightly_backup.db` is safe. Because `docker-compose.yml` bind-mounts host `./data` to container `/app/data`, copy the snapshot from `./data/nightly_backup.db` on the host:
  ```bash
  # Add to host crontab (runs at 02:00 UTC daily from the repository directory)
  0 2 * * * cd /path/to/farwarn && docker exec region_alerts_mission_control node scripts/backup-sqlite.mjs /app/data/nightly_backup.db && cp ./data/nightly_backup.db /mnt/secure_backup/nightly_backup_$(date +\%Y\%m\%d).db
  ```
* **Full Disaster Restore:**
  To restore a replacement Docker or standalone instance:
  ```bash
  # 1. Stop the running container (or standalone Node process) to release SQLite locks
  docker compose down

  # 2. Remove any stale WAL/SHM sidecar files before replacing the database
  rm -f ./data/region_alerts.db-wal ./data/region_alerts.db-shm

  # 3. Copy the verified backup snapshot into the host volume path
  cp /mnt/secure_backup/nightly_backup.db ./data/region_alerts.db

  # 4. Relaunch the container and verify health
  docker compose up -d
  curl -sf http://127.0.0.1:8787/api/health
  ```

#### 2. Cloudflare KV Edge State Backup & Migration
For Cloudflare edge deployments, persistent operational state resides in the `HAZARD_KV` namespace (pinned to Wrangler v4 in `server/package.json`):

* **Export Complete KV Keys & Values via Wrangler v4 Script:**
  Running `wrangler kv key list` alone outputs only key names without values. Use [`scripts/backup-kv.mjs`](../scripts/backup-kv.mjs), which runs Wrangler v4 `wrangler kv key list` followed by `wrangler kv key get` for every key and saves both keys and values (including expiration and metadata) into a single JSON bundle:
  ```bash
  # Export all remote HAZARD_KV keys and values into a single JSON bundle
  node scripts/backup-kv.mjs --binding HAZARD_KV --out kv_backup.json
  ```
  > **Security Notice:** The KV bundle includes `SYSTEM_CONFIG`, `SYSTEM_FEEDS`, and `SYSTEM_DISPATCHERS` (which store unredacted channel credentials, API keys, bot tokens, and SMTP passwords in KV), plus `USERS_REGISTRY`, `USER:<uid>`, `USER_ALERTS:<uid>`, `USER_CONTACTS:<uid>`, and `INVITE:<email>`. Encrypt the file at rest and restrict filesystem permissions (`chmod 600 kv_backup.json`).

* **Restore Complete KV Bundle to a Replacement Cloudflare Namespace:**
  Convert the bundle's `entries` array to Wrangler v4 bulk format (`key`/`value`) and upload with `wrangler kv bulk put` (or restore individual keys with `wrangler kv key put`):
  ```bash
  # 1. Convert backup bundle entries to Wrangler bulk-put format
  node -e '
    const fs = require("node:fs");
    const b = JSON.parse(fs.readFileSync("kv_backup.json", "utf8"));
    const bulk = b.entries.map((e) => ({
      key: e.name,
      value: e.value,
      ...(e.expiration ? { expiration: e.expiration } : {}),
      ...(e.metadata ? { metadata: e.metadata } : {})
    }));
    fs.writeFileSync("server/kv_bulk_restore.json", JSON.stringify(bulk));
  '

  # 2. Upload all keys and values to the target HAZARD_KV namespace
  cd server
  npx wrangler kv bulk put kv_bulk_restore.json --binding=HAZARD_KV --remote

  # 3. Remove temporary plaintext restore file
  rm -f kv_bulk_restore.json
  ```
* **Partial Export via Admin API (Config, Groups & Facilities Only):**
  To export only facilities, groups, or sanitized config over HTTP using `ADMIN_API_KEY` (note that this does **not** include `USERS_REGISTRY`, `USER:<uid>`, or `INVITE:<email>`, and `GET /api/config` strips secrets):
  ```bash
  curl -s -H "X-Admin-Key: $ADMIN_API_KEY" https://alerts.yourdomain.com/api/facilities > facilities_backup.json
  curl -s -H "X-Admin-Key: $ADMIN_API_KEY" https://alerts.yourdomain.com/api/groups > groups_backup.json
  curl -s -H "X-Admin-Key: $ADMIN_API_KEY" https://alerts.yourdomain.com/api/config > config_backup.json
  ```
  To restore facilities to a replacement deployment:
  ```bash
  curl -X POST -H "X-Admin-Key: $NEW_ADMIN_API_KEY" -H "Content-Type: application/json" \
    -d @facilities_backup.json https://new-alerts.yourdomain.com/api/facilities
  ```

#### 3. Configuration & Registry JSON Export (`/api/system/export`)
The export endpoint packages **only** `config`, `groups`, and `facilities` into a JSON bundle (omitting transient/cached alert telemetry as well as identity/access records):
* **Endpoint:** `GET /api/system/export`
* **Access Control:** Requires Administrator authorization (`role: "admin"` or `X-Admin-Key`).
* **Write-Only Secret Redaction:** Like `GET /api/config` and `POST /api/config`, `GET /api/system/export` passes `config` through `redactConfigSecrets`, stripping stored credentials and API keys (SMTP passwords, AWS secret keys/session tokens, Resend/SendGrid/Postmark/AirNow API keys, Telegram/WhatsApp/Signal tokens, and Firebase service account credentials) while setting `has*` presence booleans.
* **Scope & Exclusions:**
  * **Included:** Redacted `config`, `groups`, and `facilities`.
  * **Omitted:** Stored secret credentials, isolated KV settings slices (`SYSTEM_FEEDS`, `SYSTEM_DISPATCHERS`, `USER_ALERTS:<uid>`, `USER_CONTACTS:<uid>`), user accounts and invitations (`USERS_REGISTRY`, `USER:<uid>`, `INVITE:<email>`), alert history (`ALERT_RECORD:<alertId>`), dispatch state, and rate-limit records. Full instance disaster recovery requires a SQLite snapshot (Section 5.4.1) or full Cloudflare KV backup (Section 5.4.2).
  * **Facility Contact Fields Omitted:** `POST /api/facilities` strips contact fields (`contactName`, `contactPhone`, `contact`, `phone`) when saving facilities, so exported facility records do not contain site contact information.
* **Export Payload Schema:**
  ```json
  {
    "version": "2.0.0",
    "exportedAt": "2026-10-03T22:30:00.000Z",
    "config": { ... },       // Redacted system settings (secrets stripped, has* presence flags set), disabledAlertTypes
    "groups": [ ... ],       // Up to 20-level hierarchy tree nodes and metadata
    "facilities": [ ... ]    // Facility registry with geocodes, group assignments, and resolved zone codes (contact fields stripped on write)
  }
  ```
* **UI Integration:** Accessible directly via the "System Backup, Export & Replication" console on the Settings tab via `📥 Export All Settings & Data (.json)`.

#### 4. Automated Scheduled Encrypted Backups via Email (Future Roadmap v2.2)
Planned for release v2.2 to provide hands-off offsite disaster recovery for single-tenant and air-gapped instances:
* **Mechanism:** Background cron scheduler generates an encrypted AES-256-GCM encrypted snapshot of the system export payload and dispatches it as an attachment to designated safety operations email addresses.
* **Configurable Cadence:** Daily, Weekly, or Monthly automated dispatches.
* **Pluggable Transports:** Integrates directly with the platform's multi-transport email subsystem (Amazon SES v2, SendGrid, Postmark, Resend, or corporate SMTP).
* **UI Placeholder:** Integrated on the Settings page as a disabled roadmap preview to define operational policies ahead of release deployment.

---

### 5.5 Facility CSV Import / Export Specifications & Multi-Territory Geocoding Guide

#### 1. Standard CSV File Header Specification
The Bulk CSV Importer, template download (`web/facility_import_template.csv`), and CSV inventory export use the following canonical 16-column schema:

```csv
id,name,groupId,address,city,state,zip,county,lat,lon,wfo,countyFips,zoneUgc,fireZone,radarStation,importedAt
```

| Field Name | Required? | Aliases | Example | Description |
| :--- | :--- | :--- | :--- | :--- |
| `id` | Optional *(auto-generated)* | — | `FAC-001` | Unique alphanumeric facility identifier. When blank, sequential IDs (`FAC-001`, `FAC-002`, ...) are auto-generated. Duplicate `id` values are flagged as errors and skipped. |
| `name` | Optional *(fallback)* | — | `North Operations Center` | Descriptive facility name. When blank, falls back to `address`, then `<city> Facility`, then the resolved `id`. |
| `groupId` | Optional | `group` | `Region 01 - North Operations` | Assigned parent group ID or name. If blank, the facility is assigned to the user's default group. |
| `address` | Conditional | `street` | `100 Sample Industrial Pkwy` | Physical street address. Required (or `city` + `state`) when valid `lat`/`lon` coordinates are omitted. |
| `city` | Optional | — | `Springfield` | City or municipality name. Used with `state` for geocoding if `address` and coordinates are omitted, and for `name` fallback. |
| `state` | Optional | — | `SC` | 2-letter US state or territory code (normalized automatically; omitting `state` emits a `Missing State` warning). |
| `zip` | Optional | `zipcode`, `postal` | `29000` | Postal / ZIP code. |
| `county` | Optional | — | `Sample County` | County or municipality name. If a county code is provided here, it is mapped to `countyFips` and resolved to the county name. |
| `lat` | Conditional | `latitude` | `34.10` | Decimal latitude (WGS 84, $-90.0^\circ$ to $+90.0^\circ$). Required unless a geocodable `address` or `city` + `state` is provided. |
| `lon` | Conditional | `longitude` | `-79.80` | Decimal longitude (WGS 84, $-180.0^\circ$ to $+180.0^\circ$). Required unless a geocodable `address` or `city` + `state` is provided. |
| `wfo` | Optional | — | `CAE` | 3-character NWS Weather Forecast Office (WFO) identifier. |
| `countyFips` | Optional | `fips` | `SCC041` | NWS UGC county code (e.g., `SCC041`, `SCC079`, `SCC019`) used for county-level NWS and FEMA alerts. |
| `zoneUgc` | Optional | `zone` | `SCZ039` | NWS Public Forecast Zone UGC code. |
| `fireZone` | Optional | — | `SCZ039` | NWS Fire Weather Zone UGC code. |
| `radarStation` | Optional | `radar` | `KCAE` | Nearest NEXRAD WSR-88D radar station identifier. |
| `importedAt` | Optional | — | `2026-10-08T16:00:00.000Z` | ISO-8601 UTC import timestamp. Defaults to the current timestamp when blank. |

**Parser Normalization, Preview & Error Recovery (`web/src/admin/facilities.js`):**
* **Encoding & Delimiters:** Leading UTF-8 BOM (`\uFEFF`) bytes are stripped automatically, and the parser auto-detects tab (`\t`), semicolon (`;`), or comma (`,`) delimiters from the header row.
* **Flexible Column Matching:** Headers are matched case-insensitively in any column order, supporting aliases (`street`, `zipcode`/`postal`, `latitude`/`longitude`, `group`, `fips`, `zone`, `radar`).
* **Auto-ID & Name Fallbacks:** Blank `id` cells are assigned sequential `FAC-001`-style IDs (skipping already-seen IDs), and blank `name` cells fall back to `address`, `<city> Facility`, or the assigned `id`.
* **Address Geocoding & Swapped Coordinate Repair:** Rows lacking valid coordinates but containing `address` or `city` + `state` are marked `Will Geocode` and resolved during commit. Swapped US lat/lon pairs (latitude in `[-180, -60]` and longitude in `[15, 75]`) are automatically repaired and surfaced with a `Swapped Lat/Lon` warning.
* **Interactive Preview & Skipped-Row Export:** Every upload opens `#modal-csv-import-preview` for operator review before saving. Rows missing both valid coordinates and a geocodable address (`address` or `city` + `state`), or containing duplicate `id` values, are flagged as errors and skipped. Operators can download all skipped or failed rows as `failed_facility_imports_YYYY-MM-DD.csv` (which appends a `failureReason` column) for correction and re-import.

*(Note: For privacy hygiene, `POST /api/facilities` strips `contactName`, `contactPhone`, `contact`, and `phone` fields if present in uploaded payloads.)*

#### 2. Multi-Territory & Antimeridian Spatial Guidelines
Mission Control scales from 1 facility to 10,000+ facilities distributed across all US states and territories:

* **Eastern Hemisphere US Territories (Guam & CNMI):**
  * Guam (`GU`): Longitudes are positive (e.g. $+144.79^\circ\text{ E}$, $+13.44^\circ\text{ N}$).
  * Northern Mariana Islands (`MP`): Longitudes are positive (e.g. $+145.75^\circ\text{ E}$, $+15.18^\circ\text{ N}$).
  * *Spatial Indexing Note:* The spatial grid pre-filter treats the antimeridian boundary ($180^\circ$) safely, ensuring candidate bounding boxes evaluate correctly for all Pacific islands.
* **Alaska & Western Aleutians (`AK`):**
  * Western Aleutian islands cross the antimeridian into positive longitudes (e.g. Attu Island $+172.8^\circ\text{ E}$). The engine automatically evaluates bounding boxes across the $180^\circ$ seam.
* **Puerto Rico (`PR`) & US Virgin Islands (`VI`):**
  * Caribbean coordinates are standard negative longitudes (e.g. San Juan $-66.1^\circ\text{ W}$, St. Thomas $-64.9^\circ\text{ W}$). Marine UGC codes (`AMZ`) are sanitized against land-based NWS query parameters to eliminate HTTP 400 errors.

---

# 6. Ingestion Roadmap & Candidate Feeds

### 6.1 Active Integrated Multi-Hazard Ingestion Pipeline (10 Scheduled Alert Feeds + On-Demand Map Layers)
The Region Alerts Mission Control engine ingests, deduplicates, and evaluates spatial hazard models across **10 active scheduled cron alert feeds** (with exact `DEFAULT_CONFIG.feeds` intervals from [`server/src/config.js`](../server/src/config.js)):

<!-- DOC_SYNC:FEED_SCHEDULE:START -->
| # | Feed ID | Feed / System | Ingestion Source | Agency / Protocol | Interval (min) | Status |
| :- | :--- | :--- | :--- | :--- | :--- | :--- |
| **1** | `nws` | **NOAA NWS Active Alerts** | `api.weather.gov/alerts/active` | NOAA NWS (GeoJSON CAP; includes Tornado Discrimination & Severe Hail classifiers) | `5` | 🟢 Production |
| **2** | `usgs` | **USGS Real-Time Earthquakes** | `earthquake.usgs.gov` | USGS GMPE Model (GeoJSON) | `5` | 🟢 Production |
| **3** | `nhc` | **NOAA NHC Tropical Cyclones** | `nhc.noaa.gov/CurrentStorms.json` | NOAA NHC Track Vectors (GeoJSON / KMZ) | `5` | 🟢 Production |
| **4** | `nifc` | **NIFC Wildfire Perimeters** | `services3.arcgis.com` | NIFC Active Perimeters (GeoJSON) | `15` | 🟢 Production |
| **5** | `spc` | **NOAA SPC Convective Outlooks** | `spc.noaa.gov` | NOAA SPC Severe T-Storm (GeoJSON) | `15` | 🟢 Production |
| **6** | `airnow` | **EPA AirNow Air Quality** | `airnowapi.org` | EPA AQI Observations (REST JSON) | `60` | 🟢 Production |
| **7** | `space` | **NOAA Space Weather (SWPC)** | `services.swpc.noaa.gov` | NOAA SWPC Alerts (JSON) | `5` | 🟢 Production |
| **8** | `ipaws` | **FEMA IPAWS-OPEN / Declarations** | OpenFEMA & CAP Gateway | FEMA / Municipal 911 (CAP XML) | `60` | 🟢 Production |
| **9** | `wpc` | **NOAA WPC Excessive Rainfall** | `mapservices.weather.noaa.gov` | NOAA WPC ERO (ArcGIS GeoJSON) | `15` | 🟢 Production |
| **10** | `tsunami` | **NOAA / USGS Tsunami Centers** | `tsunami.gov` (NTWC & PTWC) | NOAA / USGS (Atom / CAP XML) | `5` | 🟢 Production |
<!-- DOC_SYNC:FEED_SCHEDULE:END -->

*Note on NWEM:* Non-Weather Emergency Messages (`LEW`, `CEM`, `SPW`, `HMW`, `EVI`) broadcast via NOAA Weather Radio and EAS are ingested on par with standard NWS alerts and FEMA IPAWS feeds.

#### On-Demand Map-Only Layers & Live Overlays (Never Polled by Cron)
The following map layers are fetched on demand for interactive Command Map browsing and never run inside `scheduled()` or dispatch alerts:

<!-- DOC_SYNC:MAP_ONLY_LAYERS:START -->
| Provider ID | Layer / System | Route / Upstream Source | Execution Mode | Status |
| :--- | :--- | :--- | :--- | :--- |
| `rivers` | **USGS River & Stream Gauges** | `GET /api/map/rivers` → `api.waterdata.usgs.gov/ogcapi/v1` | On-Demand Map-Only (`mapOnly: true`, 3m cache, Zoom 7+) | 🟢 Production (Map Only) |
| `ndbc` | **NOAA NDBC Marine Buoys** | `GET /api/map/buoys` → `ndbc.noaa.gov/data/latest_obs/latest_obs.txt` | On-Demand Map-Only (`mapOnly: true`, 5m cache) | 🟢 Production (Map Only) |
| `tides` | **NOAA CO-OPS Coastal Tides** | `GET /api/map/tides` → `api.tidesandcurrents.noaa.gov` | On-Demand Map-Only (`mapOnly: true`, 5m cache, MLLW) | 🟢 Production (Map Only) |
| `iem` | **Hurricane Model Tracks** | `GET /api/storms/spaghetti` → National Hurricane Center ATCF model files (`ftp.nhc.noaa.gov/atcf/aid_public/`), read by the weather check | On-Demand Map Guidance (`feeds.iem.enabled: false`) | 🟢 Production (Map Only) |
| `thermalHotspots` | **NASA / Esri VIIRS 375m Thermal Hotspots** | `GET /api/map/thermal-hotspots` → Esri / NASA FIRMS VIIRS FeatureServer | On-Demand Map-Only (`mapOnly: true`, 5m cache, 24h/48h/7d) | 🟢 Production (Map Only) |
<!-- DOC_SYNC:MAP_ONLY_LAYERS:END -->

* **Live ADS-B Flight & Aircraft Tracking (`flights.js` / `GET /api/flights`, [`web/src/radar/flights.js`](../web/src/radar/flights.js)):** adsb.lol by default, or FlyItalyADSB with the team's own free key, never both. Supports callsign/registration/hex/squawk/type/airline lookups and emergency squawk detection (`7500`, `7600`, `7700`).

### 6.2 Future Candidate Backlog (Prioritized for Later Releases)
*(Shipped capabilities already active in production: **Live ADS-B Flight Tracking** via `GET /api/flights`, **Tornado Warning Discrimination** via `classifyTornadoDetection`, **Severe Hail Threat Detection** via `parseHailAndWindTelemetry` & `classifyHailDamageThreat`, and the on-demand **VIIRS 375m Thermal Hotspots** map layer via `GET /api/map/thermal-hotspots`.)*

The following candidate feeds and alerting capabilities remain strictly on the future feature backlog and are **not** enabled in current releases:

| Candidate Feed / Mirror | Agency / Source | Access / Cost | Format | Intended Operational Role |
| :--- | :--- | :--- | :--- | :--- |
| **NOAA NWPS Flood Stages & Hydrographs** | National Weather Service (`water.noaa.gov` / NWPS API) | Free ($0 / Open NOAA) | REST JSON | Integrates the National Water Prediction Service (NWPS) to replace flat baseline gauge height thresholds (e.g. flat 15.0 ft) with official site-specific calibrated flood categories (**Action**, **Minor**, **Moderate**, **Major**, and **Record Crest**) per USGS gauge ID. Automatically handles datum-referenced gauges (e.g. NAVD88 sea-level elevations) and ingests River Forecast Center (RFC) 5-day predictive crest forecasts. |
| **NASA FIRMS Automated VIIRS/MODIS Alerting** | NASA Earthdata | Free (Map key) | GeoJSON / CSV | Automated cron alerting for 375m VIIRS/MODIS satellite active thermal detections within 3h of orbital overpass; detects wildland fire thermal signatures hours before ground crews survey official perimeters. *(Distinct from the already-shipped on-demand `GET /api/map/thermal-hotspots` map layer; automated alerting is held on backlog to evaluate false-positive mitigation for permitted agricultural burns.)* |
| **IEM Failover Mirror** | Iowa Environmental Mesonet (ISU) | Free ($0) | GeoJSON | Automated mirror for NOAA NWS warnings and Local Storm Reports (LSR) to fail over seamlessly if `api.weather.gov` experiences upstream outage during high-concurrency tornado outbreaks. *(Saved for future release when secondary upstream fallback routing is configured)*. |
| **IEM Local Storm Reports (LSR) Enrichment** | Iowa Environmental Mesonet (`mesonet.agron.iastate.edu/geojson/lsr.geojson`) | Free ($0 / Open ISU) | GeoJSON | Ingests structured Local Storm Reports (`typetext`, `magnitude`, `unit`, `remark`, `wfo`, `lat`/`lon`) to enrich active weather warnings, alert descriptions, and map popup details with ground-truth spotter confirmations (tornado touchdowns, measured wind gusts, hail sizes, flash flood depths) without generating separate alert spam. |
| **WFO Chat / IEMBot Operations Console Page** | Iowa Environmental Mesonet (`mesonet.agron.iastate.edu/api/1/nws/wfo_chat.json`) | Free ($0 / Open ISU) | REST JSON | Dedicated viewer page in the app to read live National Weather Service Weather Forecast Office (WFO) operational chat rooms and IEMBot feeds filtered by relevant WFOs, providing real-time forecaster and spotter commentary. |
| **Frequent Escalation Alerts & Voice Phone Calls for CONFIRMED Tornadoes** | NOAA NWS (`tornadoDetection=OBSERVED`) + Voice Gateway (Twilio / SIP) | Usage-based (Voice) / Free (NWS) | CAP XML / Voice API | Triggers high-frequency repeating notifications and automated outbound voice phone call escalation whenever an impacting Tornado Warning is verified on the ground (`TORNADO...OBSERVED` or `Tornado Emergency`), bypassing quiet windows for immediate life-safety wakeup. |

### 6.3 Frontend Rendering Scaling & High-Density Facility Clustering
The Web Command Center already ships zero-dependency clustering and incremental DOM/map reconciliation (verified by `web/tests/incremental_render.test.js`; see [Frontend Architecture Guide](FRONTEND_ARCHITECTURE.md) for module details):

1. **Shipped `O(F)` Spatial Hash Grid Clustering (`clusterFacilityItems` in `web/src/map/facilities.js`):**
   * Projects facilities into Leaflet layer-pixel cells (`clusterPx`) at zoom levels `< 13` and inspects only the 9 neighboring cells per pin, aggregating nearby markers into interactive severity-ranked cluster badges with scrollable facility popups—without requiring `Leaflet.markercluster`.
2. **Shipped Incremental Marker & Sidebar Reconciliation (`facilityMarkerRegistry`, `reconcileSidebarNodes`):**
   * Signature-based Leaflet layer diffing in `renderFacilityMarkers` updates only added, removed, or visually changed markers/clusters across antimeridian world copies.
   * ETag-aware polling, payload fingerprinting (`computeAlertsFingerprint`), and keyed sidebar DOM reconciliation (`reconcileSidebarNodes` in `web/src/alerts/alerts.js`) eliminate redundant full-tree redraws.
3. **Future High-Scale Enhancements (5,000+ Facility Fleets):**
   * **Canvas Vector Marker Layer (`L.canvas({ padding: 0.5 })`) & Viewport Bounding-Box Culling (`map.getBounds().pad(0.2)`):** Reserved as optional future upgrades if enterprise fleets grow beyond several thousand simultaneously visible facilities.

### 6.4 Cloudflare Storage Profiles & Automated R2 Backup Roadmap (Planned / Unbuilt)

Current Cloudflare Workers deployments use **KV-Only** (`HAZARD_KV`), while Docker and standalone Node.js deployments use local SQLite (`server/src/storage/sqlite.js`). The following Cloudflare storage and backup profiles are **planned future roadmap items** (not yet implemented in `scripts/setup.mjs` or the runtime):

1. **Profile A: D1-Only (Planned Recommended Cloudflare Architecture — Unbuilt)**:
   * **Planned Mechanism:** Unified Cloudflare D1 database (Serverless SQLite) for all telemetry, facilities, user accounts, groups, deduplication records, and cancellation histories (`env.DB`).
   * **Intended Benefits:**
     * **100,000 writes/day free ceiling:** 100× higher write capacity than KV, eliminating write bottleneck concerns during high-frequency polling and severe weather outbreaks.
     * **5,000,000 read rows/month free:** Easily covers 24/7 team polling (a 10-operator command center consumes <500,000 reads/month).
     * **Low Latency:** Indexed read queries resolve in **10–25 ms**, perceived as instantaneous (<100 ms) by human users and mobile clients polling every 60 seconds.
     * **100% Code & Schema Parity:** Targets parity with the Docker and standalone Node.js SQLite engine (`server/src/storage/sqlite.js`).
     * **Zero Sync Complexity:** Single source of truth with full ACID transaction safety and no dual-write cache invalidation logic.
2. **Profile B: KV-Only (Current Cloudflare Architecture)**:
   * **Mechanism:** Single Cloudflare Workers KV namespace binding (`HAZARD_KV`).
   * **Characteristics:** Simple deployment requiring zero database setup. Sub-millisecond read access across all edge data centers. Best suited for small facility fleets (<50 locations) where write frequency remains within the 1,000 writes/day free ceiling via in-memory delta writing.

*(Note: A speculative "Hybrid KV + D1" architecture was formally evaluated and rejected: adding KV caching in front of D1 adds cache invalidation bugs and dual-resource provisioning with zero perceptible benefit, since D1's 15ms latency and 5M free read rows already exceed all performance and quota requirements).*

#### Automated Cloudflare R2 Disaster Recovery Backups (Planned / Unbuilt)
* **Planned Mechanism:** Opt-in toggle in Settings (`"Automated Nightly Cloudflare R2 Offsite Backup"`) — not yet built.
* **Planned Execution:** Background scheduler would generate an encrypted AES-256-GCM snapshot archive (`facilities`, `groups`, `config`, and operational telemetry) and write it directly to an R2 bucket (`region-alerts-backups`).
* **Free Tier Utilization:** R2 provides **10 GB storage**, **1,000,000 free write operations/month**, and **$0 egress fees**, enabling completely free offsite disaster recovery once implemented.

---

# 7. Model Context Protocol (MCP) Server Summary

Mission Control ships a zero-dependency Node.js 22.5+ MCP server at [`mcp/server.mjs`](../mcp/server.mjs) implementing JSON-RPC 2.0 over stdio (`initialize`, `ping`, `tools/list`, and `tools/call`) for AI assistants such as Claude Desktop, Cursor, Antigravity, and Windsurf.

* **Runtime & Version Metadata:** Runs directly with `node <path-to-repo>/mcp/server.mjs` using Node.js built-ins only and reports `serverInfo.version` dynamically from [`version.json`](../version.json).
* **Authentication & Targeting:** Reads `REGION_ALERTS_API_URL` (fallback `APP_URL`; required — fails closed if both are unset) and `REGION_ALERTS_API_KEY` (fallback `ADMIN_API_KEY`, sent via `X-Admin-Key`).
* **Exposed Tools (12):** `get_active_alerts`, `get_facilities`, `add_facilities` (requires numeric `lat`/`lon` per facility; no server-side geocoding), `delete_facility`, `get_groups`, `save_group`, `get_past_tornadoes` (72-hour server default), `trigger_emergency_drill`, `send_alert_email`, `get_system_config` (secrets stripped with `has*` booleans), `update_system_config`, and `get_feed_diagnostics` (all 14 feed providers including `flights`, cached by default, Admin-only `live: true` -> `?live=true`, and overall `feedStatus` from `GET /api/alerts` when `provider` is omitted).
* **Full Client Setup & Tool Reference:** See [AI Agent & MCP Integration Guide](AI_AGENT_API_GUIDE.md).


