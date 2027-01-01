# Region Alerts Mission Control — AI Agent & MCP Integration Guide

This guide provides everything an AI Agent (or developer) needs to programmatically interact with **Region Alerts Mission Control**.

You can integrate in two ways:
1. **Model Context Protocol (MCP)**: Native tool calling for AI assistants (Claude Desktop, Cursor, Antigravity, Windsurf).
2. **Direct REST API**: HTTP endpoints using JSON payloads.

---

## Part 1: Quick Reference for AI Agents

### Primary Production Base URL
```
https://alerts.example.org
```

### Authentication & Authorization Levels
Every endpoint in this guide is marked with one of four auth tiers:
- **Public**: No authentication header required.
- **Authenticated**: Requires a valid Firebase User ID Token (`Authorization: Bearer <ID_TOKEN>`) for an approved account, or the master `ADMIN_API_KEY` (`X-Admin-Key: <ADMIN_API_KEY>` or `Authorization: Bearer <ADMIN_API_KEY>`). Unauthenticated requests receive `401`; unapproved or disabled accounts receive `403`.
- **Admin**: Requires an authenticated Firebase user with `role: "admin"` or the master `ADMIN_API_KEY`. Grants access to system configuration, user/invite administration, emergency drills, SitRep email dispatch, live feed fetches, and system export. Non-admin callers receive `403 Forbidden`.
- **System Admin (`system_admin`)**: Granted **exclusively** to callers authenticated with the master `ADMIN_API_KEY` (`X-Admin-Key: <ADMIN_API_KEY>` or `Authorization: Bearer <ADMIN_API_KEY>`), which sets `isSysAdmin: true`. Firebase users with `role: "admin"` do **not** receive `system_admin` privileges. `System Admin` bypasses per-owner tenant scoping on `GET /api/alerts`, can modify or delete facilities and groups owned by other users (`POST /api/facilities`, `DELETE /api/facilities`, `DELETE /api/facilities/:id`, `POST /api/groups`, `DELETE /api/groups/:id`), toggles silencing directly on any group (`POST /api/me/groups/:id/silence`), and manages system-wide default mobile alert profiles and push device tokens.

```http
X-Admin-Key: <ADMIN_API_KEY>
```
*Alternatively, pass `Authorization: Bearer <ADMIN_API_KEY>` or a valid Firebase User ID Token.*

### Typical AI Agent Workflows
1. **Situational Awareness**: Call `GET /api/alerts` to inspect active weather warnings, tropical systems, and facility threats.
2. **Facility Audit**: Call `GET /api/facilities` to check monitored locations, coordinates, county/zone codes, and group assignments.
3. **Emergency Drill**: Call `POST /api/admin/drill` (Admin) to test dispatching simulated alerts across all configured channels without false alarms.
4. **Broadcast Notification**: Call `POST /api/email/send` (Admin) to distribute an operational Situational Report (SitRep).
5. **Feed Inspection**: Call `GET /api/feeds/data/:provider` to diagnose individual ingest feeds (`nws`, `nhc`, `spc`, `wpc`, `usgs`, `nifc`, `airnow`, `rivers`, `tides`, `space`, `tsunami`, `ndbc`, `ipaws`, `flights`).

---

## Part 2: Model Context Protocol (MCP) Server

A turnkey, zero-dependency Node.js MCP server is included in [`mcp/server.mjs`](../mcp/server.mjs). It implements standard JSON-RPC 2.0 stdio transport.

### 1. Connecting MCP in Claude Desktop / Cursor / Antigravity

Add the following to your MCP client configuration (e.g. `claude_desktop_config.json` or `mcpServers` settings), replacing `<path-to-repo>` with your local clone path (or running from the repository root with `./mcp/server.mjs`):

```json
{
  "mcpServers": {
    "region-alerts": {
      "command": "node",
      "args": [
        "<path-to-repo>/mcp/server.mjs"
      ],
      "env": {
        "REGION_ALERTS_API_URL": "https://alerts.example.org",
        "REGION_ALERTS_API_KEY": "YOUR_ADMIN_API_KEY"
      }
    }
  }
}
```

**Runtime Environment Variables (`mcp/server.mjs`):**
- `REGION_ALERTS_API_URL` *(fallback: `APP_URL`)*: Base URL of your Mission Control server. **Required** — the MCP server fails closed and throws an error when neither URL variable is set.
- `REGION_ALERTS_API_KEY` *(fallback: `ADMIN_API_KEY`)*: API key sent in the `X-Admin-Key` header for authenticated/admin tool calls.
- `REGION_ALERTS_API_TIMEOUT_MS`: Per-request HTTP timeout in milliseconds (default: `15000` ms; non-numeric or non-positive values fall back to `15000` ms).

### 2. Available MCP Tools

| Tool Name | Parameters | Purpose |
|---|---|---|
| `get_active_alerts` | `minSeverity` (`Extreme`, `Severe`, `Moderate`, `Minor`) | Retrieves live active alerts, affected facilities, and tropical systems. |
| `get_facilities` | `groupId`, `state` | Lists monitored facilities, addresses, and coordinates. |
| `add_facilities` | `facilities` (required array; each item requires `id`, `name`, numeric `lat`, numeric `lon`) | Creates or bulk-updates monitored facilities. No server-side address geocoding is performed and `contactPhone` is not accepted. |
| `delete_facility` | `facilityId` (required) | Deletes a monitored facility. |
| `get_groups` | *(none)* | Inspects the multi-tier organizational hierarchy (up to 20 levels). |
| `save_group` | `id` (required), `name` (required), `parentId` | Creates or updates an organizational group node. |
| `get_past_tornadoes` | `hours` (1 to 72, default: 72) | Returns historical NWS tornado damage tracks and rotation swaths. |
| `trigger_emergency_drill` | `scenario` (required: `tornado`, `hurricane`, `wildfire`, `allclear`, `custom`), `title`, `message` | Dispatches simulated emergency drill to team channels (Admin). |
| `send_alert_email` | `subject` (required), `to`, `text`, `html` | Sends an emergency email notification via SES, SMTP, Resend, SendGrid, or Postmark (Admin). |
| `get_system_config` | *(none)* | Returns system configuration, feed intervals, and thresholds (secrets stripped, replaced with `has*` booleans). |
| `update_system_config` | `config` (required object) | Modifies feed thresholds, toggles, or disabled alert lists and returns the redacted config with secrets stripped and replaced with `has*` booleans (Admin). |
| `get_feed_diagnostics` | `provider` (`nws`, `nhc`, `spc`, `wpc`, `usgs`, `nifc`, `airnow`, `rivers`, `tides`, `space`, `tsunami`, `ndbc`, `ipaws`, `flights`), `live` (boolean, Admin only) | Returns cached diagnostic status and telemetry for a provider, or overall `feedStatus` across the 10 scheduled feeds from `GET /api/alerts` when `provider` is omitted. Note: `rivers`, `ndbc`, and `tides` are map-only layers (`mapOnly: true`, `data: []`), and `flights` is an on-demand ADS-B proxy. Set `live: true` to append `?live=true` for a live upstream fetch on polled providers (Admin). |

---

## Part 3: Direct REST API Catalog

This catalog covers every `/api/*` HTTP endpoint implemented in `server/src/index.js`.

### 1. Public Health, Telemetry, Webhooks & Airspace

#### `GET /api/health`
Zero-cost heartbeat endpoint.
- **Auth**: `Public`
- **Response** (`200`): `{"status": "healthy", "timestamp": "2026-10-10T19:00:00.000Z"}`

#### `GET /api/health/status`
Whether FarWarn is working, for outside monitors. `status` is `"problem"` when no weather check has finished for 20 minutes or alerts can't be delivered. The answer is reused for a minute. Without the Durable Object, Cloudflare installs save every 30 minutes, so a stop shows after 50.
- **Auth**: `Public`
- **Response** (`200`): `{"status": "ok", "minutesSinceLastCheck": 3}`

#### `GET /api/admin/health`
Everything on the Health page: the delivery answer (`verdict`), `problems`, `people`, `checks`, totals by period (`ranges`), `sources`, `limits`, and `records`. Holds no addresses, phone numbers or phone tokens.
- **Auth**: `Admin` (`403` for non-admin callers)
- **Response** (`200`): Health page JSON object.

#### `GET /api/telemetry/stats`
Returns real-time execution duration, Cloudflare KV quota counters (`reads`, `writes`, `deletes`), live Cloudflare GraphQL usage (when configured), runs Cloudflare cut off in the last 24 hours (`cutOff`, `null` when unknown), and active `storageMode` (`"kv"`, `"sqlite"`, or `"memory"`).
- **Auth**: `Admin` (`403` for non-admin callers)
- **Response** (`200`): Telemetry snapshot JSON object.

#### `GET /api/webhook`
WhatsApp Cloud API webhook subscription verification handshake (also mounted at `/webhook`).
- **Auth**: `Public` (verified via `WHATSAPP_WEBHOOK_VERIFY_TOKEN` using constant-time comparison)
- **Query Parameters**:
  - `hub.mode`: Must be `"subscribe"`.
  - `hub.verify_token`: Must match `WHATSAPP_WEBHOOK_VERIFY_TOKEN` (default fallback: `"region_alerts_verify"`).
  - `hub.challenge`: Challenge string echoed back on success.
- **Response**: `200 text/plain` echoing `hub.challenge`, or `403` `"Forbidden"`.

#### `POST /api/webhook`
Receives inbound WhatsApp Cloud API webhook events (also mounted at `/webhook`).
- **Auth**: `Public`
- **Response**: `200 text/plain` `"EVENT_RECEIVED"`.

#### `GET /api/flights`
Live aircraft near a point or matching flight lookups, from the source chosen in Settings > Map data: `adsblol` (default) or `flyitaly`. Answers are shared by nearby viewers until the refresh time has passed.
- **Auth**: `Authenticated` (per-user sliding-window rate limited)
- **Rate Limit**: 20 requests per 60 seconds per user (sliding window tracked in volatile isolate memory with a 500-key cap, returning `429` with `Retry-After` when exceeded).
- **Query Parameters** (must provide `lat` + `lon`, or `lookup`):
  - `lat`: Center latitude (`-90` to `90`).
  - `lon`: Center longitude (`-180` to `180`).
  - `radius`: Nautical miles (default: `250`).
  - `lookup`: Optional comma-separated callsigns, ICAO hex codes, or registrations.
- **Response** (`200`): `source`, `aircraft`, `refreshSeconds`, `usage` (`{used, limit, remaining, period: "day" | "month"}`, or `null` when not known) and `fetchedAt` (`400` on invalid/missing parameters; `401`/`403` if unauthenticated or unapproved; `429` `rate_limited` with `Retry-After` when one person asks too often; `429` `flight_limit` with `retryAfter` when the source's free requests are used up; `502` if the source is unavailable).

---

### 2. Authentication, Mobile OAuth & App Updates

#### `GET /api/auth/config`
Returns public client authentication configuration for Web and Mobile clients.
- **Auth**: `Public`
- **Response** (`200`):
```json
{
  "firebase": {
    "apiKey": "",
    "authDomain": "your-project.firebaseapp.com",
    "projectId": "your-project"
  },
  "hasAdminKey": true
}
```

#### `POST /api/auth/mobile/code`
Issues a single-use 60-second PKCE (`S256`) authorization code for the mobile OAuth bridge (`/auth/mobile`).
- **Auth**: `Authenticated` (requires `Authorization: Bearer <FIREBASE_ID_TOKEN>`)
- **Request Body**:
```json
{
  "code_challenge": "<43-128 char base64url S256 challenge>",
  "code_challenge_method": "S256",
  "state": "<8-256 char state token>",
  "refreshToken": "<optional Firebase refresh token>"
}
```
- **Response** (`201`, `Cache-Control: no-store`):
```json
{
  "code": "<single-use authorization code>",
  "state": "<echoed state>",
  "expiresIn": 60
}
```

#### `POST /api/auth/mobile/exchange`
Exchanges a single-use PKCE authorization code issued by `POST /api/auth/mobile/code` for mobile session credentials. The code is atomically deleted on first valid use.
- **Auth**: `Public` (verified via PKCE `code_verifier` against stored `S256` challenge)
- **Request Body**:
```json
{
  "code": "<single-use authorization code>",
  "code_verifier": "<43-128 char PKCE verifier>",
  "state": "<optional OAuth state to verify>"
}
```
- **Response** (`200`, `Cache-Control: no-store`):
```json
{
  "token": "<Firebase ID token>",
  "refreshToken": "<Firebase refresh token>",
  "email": "operator@company.com",
  "name": "Operator Name",
  "role": "user",
  "apiKey": "<Firebase web API key>"
}
```
- **Errors**: `400` (`bad_request`, `invalid_grant`, `expired_code`, or `invalid_state`).

#### `GET /api/mobile/version`
Checks the latest available mobile APK release metadata. Checks `config.mobileRelease` first, then the latest public GitHub Release containing an `.apk` asset, asked at most every 10 minutes. If GitHub refuses, the last good answer is returned. Returns `503` (`release_lookup_failed`) if there has never been one, and `404` (`no_release`) if no app has been published.
- **Auth**: `Public`
- **Response** (`200`):
```json
{
  "version": "2.0.2",
  "buildNumber": 3,
  "downloadUrl": "https://github.com/StripedLens/farwarn/releases/download/v2.0.2/region-alerts.apk",
  "releaseNotes": "...",
  "publishedAt": "2026-10-10T18:00:00Z"
}
```

---

### 3. Current User Profile, Preferences & Device Push Tokens

#### `GET /api/me`
Returns the authenticated user's profile and the list of server-configured notification transports.
- **Auth**: `Authenticated`
- **Response** (`200`): `{"user": { ... }, "availableTransports": { ... }}`

#### `GET /api/me/preferences`
Retrieves the caller's personal notification/feed preferences, their computed `effectiveConfig` (with secrets stripped and non-admin fields scoped), their normalized `role`, and `availableTransports`.
- **Auth**: `Authenticated`
- **Response** (`200`):
```json
{
  "prefs": { ... },
  "effectiveConfig": { ... },
  "role": "user",
  "availableTransports": { ... }
}
```

#### `PUT /api/me/preferences`
Updates the caller's personal notification and feed preferences.
- **Auth**: `Authenticated`
- **Request Body**: Either `{"prefs": { ... }}` or the preferences object directly.
- **Response** (`200`): `{"success": true, "prefs": { ... }, "effectiveConfig": { ... }, "availableTransports": { ... }}`

#### `POST /api/me/preferences`
Alias for `PUT /api/me/preferences` with identical request body and response shape.
- **Auth**: `Authenticated`

#### `POST /api/me/groups/:id/silence`
Toggles silencing on an organizational group for the current user (or toggles opt-in visibility for foreign groups when called by an Admin).
- **Auth**: `Authenticated` (non-admins can only silence groups they own; `403` otherwise)
- **Request Body**:
```json
{
  "silenced": true
}
```
*(Defaults to `true` if `silenced` is omitted.)*
- **Response** (`200`):
```json
{
  "success": true,
  "groupId": "grp_123",
  "silenced": true,
  "silencedGroupIds": ["grp_123"],
  "enabledExternalGroupIds": []
}
```

#### `GET /api/mobile/alert-profile`
Retrieves the caller's tiered mobile alert profile (sound/vibration/bypass-DND settings per severity tier), or the system default profile for `system_admin`.
- **Auth**: `Authenticated`
- **Response** (`200`): `{"mobileAlertProfile": { ... }}`

#### `POST /api/mobile/alert-profile`
Updates the caller's mobile alert profile (or system-wide default when called as `system_admin`).
- **Auth**: `Authenticated`
- **Request Body**: Either `{"mobileAlertProfile": { ... }}` or the profile object directly.
- **Response** (`200`): `{"success": true, "mobileAlertProfile": { ... }}`

#### `POST /api/devices/register`
Registers an FCM push notification token for the current user, retaining up to the 15 most recent devices per user in `USER_CONTACTS:<uid>` (including `USER_CONTACTS:system_admin` for `system_admin`).
- **Auth**: `Authenticated`
- **Request Body**:
```json
{
  "token": "<FCM device token (min 10 chars)>",
  "platform": "android",
  "deviceName": "Google Pixel 9",
  "name": "Ops phone"
}
```
*`platform` accepts `"android"` (default) or `"ios"`. `deviceName` is the phone's model and `name` (optional) the name chosen for it; both are truncated to 64 characters. Registering again keeps the saved `name` and `enabled`, so `name` only counts for a new device.*
- **Response** (`200`): `{"success": true, "device": { "token": "...", "platform": "android", "deviceName": "...", "name": "...", "updatedAt": "..." }, "count": 1, "refused": false}`. `name` is the one the server kept, empty when there is none. `refused` is `true` when Google had refused this token, so the app should ask for a new one. A device with the same `platform` and `deviceName` that was refused is replaced.

#### `POST /api/devices/test`
Sends an end-to-end FCM v1 test push notification to all devices registered to the caller's account and automatically prunes any `UNREGISTERED` stale tokens.
- **Auth**: `Authenticated`
- **Rate Limit**: 3 requests per 15 minutes per caller (tracked under `DEVICE_TEST_RL:<userKey>`, returning `429` `{"success": false, "error": "rate_limited", "retryAfter": <seconds>, ...}` with a `Retry-After` header when exceeded).
- **Request Body**:
```json
{
  "tier": "urgent"
}
```
*`tier` accepts v2 urgency levels `"subtle"`, `"standard"`, `"urgent"` (default), or `"critical"`. Legacy v1 aliases (`"low"`, `"medium"`, `"high"`, `"extreme"`) are normalized via `legacyTierMap` (`low` → `subtle`, `medium` → `standard`, `high` → `urgent`, `extreme` → `critical`).*
- **Response** (`200` if at least one device succeeded; `429` if rate-limited; `502` if all failed; `400` if no devices or `FIREBASE_SERVICE_ACCOUNT` is missing):
```json
{
  "success": true,
  "delivered": 1,
  "prunedStale": 0,
  "totalDevices": 1,
  "results": [
    { "platform": "android", "deviceName": "Pixel 9 Ops", "success": true, "invalidToken": false, "error": null }
  ]
}
```

#### `PATCH /api/devices/:token`
Renames (`name`) or toggles push notification delivery (`enabled: true | false`) for a specific registered device token belonging to the caller's account (or `SYSTEM_CONFIG` for `system_admin`), keeping `USER_CONTACTS:<uid>.devices` synchronized.
- **Auth**: `Authenticated`
- **Request Body**:
```json
{
  "enabled": false,
  "name": "Ops phone"
}
```
*Send either field or both. An empty `name` removes it, so the device shows its `deviceName` again.*
- **Response** (`200`): `{"success": true, "device": { "token": "...", "platform": "android", "deviceName": "...", "name": "Ops phone", "enabled": false, "updatedAt": "..." }, "devices": [ ... ]}`

#### `DELETE /api/devices/:token`
Unregisters a previously registered FCM push token for the current user (or `SYSTEM_CONFIG` for `system_admin`).
- **Auth**: `Authenticated`
- **Response** (`200`): `{"success": true}`

---

### 4. Operations, Alerts, Weather & Catalog Sync

#### `GET /api/alerts`
Retrieves active unexpired hazard alerts (scoped to the caller's visible facilities unless `system_admin`), tropical cyclones/disturbances, feed health status, and recent all-clear resolutions. Supports conditional requests via `If-None-Match` / `ETag` (`304 Not Modified`). Responses and ETags are cached per isolate in a bounded in-memory LRU cache (up to 256 entries, 20s TTL / 20,000 ms) scoped to `sysadmin` or `user:<uid>`, with automatic invalidation on `telemetryRevision`, `workspaceRevision`, and `nextExpiryMs` (the earliest active alert expiration).
- **Auth**: `Authenticated`
- **Response** (`200` or `304`):
```json
{
  "alerts": [
    {
      "id": "nws:KCAE:TO:W:0042",
      "event": "Tornado Warning",
      "severity": "Extreme",
      "urgency": "Immediate",
      "effective": "2026-10-10T19:00:00Z",
      "expires": "2026-10-10T19:45:00Z",
      "areaDesc": "Richland, SC; Lexington, SC",
      "affectedFacilityIds": ["FAC-001", "FAC-004"],
      "headline": "Tornado Warning issued October 10 at 3:00PM EDT",
      "description": "At 300 PM EDT, a severe thunderstorm capable of producing a tornado was located...",
      "geometry": { "type": "Polygon", "coordinates": [[[-81.2, 33.9], [-81.0, 34.1], [-81.2, 33.9]]] }
    }
  ],
  "tropicalStorms": [],
  "feedStatus": {
    "lastRun": "2026-10-10T19:00:00.000Z",
    "summary": "Healthy",
    "activeFeeds": 10,
    "totalFeeds": 10,
    "feeds": {
      "nws": {
        "ok": true,
        "count": 1,
        "status": "active",
        "lastCheck": 1791676800000,
        "lastSuccessTime": 1791676800000
      }
    }
  },
  "recentResolutions": [
    {
      "id": "nws:airquality:123",
      "event": "Air Quality Alert",
      "resolutionType": "expired",
      "resolvedAt": 1791676800000
    }
  ],
  "lastLoopCpuMs": 12.4,
  "lastLoopTotalMs": 420
}
```
- **Scheduled `feedStatus` Coverage**: Tracks the **10 scheduled feeds** polled on cron (`nws`, `usgs`, `nhc`, `nifc`, `spc`, `airnow`, `space`, `ipaws`, `wpc`, `tsunami`). `summary` is `"Healthy"` when no scheduled feed has failed, `"Degraded"` when any feed has `ok: false` (or `status: "degraded"` / `"stale"`), and `"Unknown"` when no feed telemetry is recorded. Map-only layers (`rivers`, `ndbc`, `tides`) and on-demand `flights` are excluded from `feedStatus.feeds`.

#### `GET /api/notifications/history`
Retrieves the bounded 7-day notification delivery and alert resolution history (newest-first, up to 500 entries per scope). Non-admin users are scoped to their assigned visible facilities using `filterAlertsForUser`. Error messages are scrubbed of secrets, tokens, and recipient credentials.
- **Auth**: `Authenticated`
- **Query Parameters**:
  - `status`: Optional outcome filter (`sent`, `failed`, `partial`, `suppressed`, `resolved`).
  - `channel`: Optional delivery channel filter (`push` / `fcm`, `email`, `telegram`, `whatsapp`, `signal`).
  - `locationId`: Optional facility ID filter.
  - `type`: Optional record type filter (`dispatch` or `resolution`).
  - `since`: Optional lower-bound timestamp (ISO-8601 string, Unix timestamp, or relative shorthand such as `24h`, `48h`, `7d`).
  - `limit`: Optional page size (`1`–`100`, default `25`).
  - `cursor`: Optional opaque pagination cursor returned in `nextCursor`.
- **Response** (`200`):
```json
{
  "items": [
    {
      "id": "disp-1791676800000-ab12cd",
      "type": "dispatch",
      "timestamp": 1791676800000,
      "isoTimestamp": "2026-10-10T19:00:00.000Z",
      "alertId": "nws:KCAE:TO:W:0042",
      "event": "Tornado Warning",
      "severity": "Severe",
      "source": "nws",
      "dispatchType": "new",
      "locationIds": ["FAC-001"],
      "locationNames": ["Austin North Hub"],
      "status": "partial",
      "channels": [
        { "channel": "push", "status": "sent", "durationMs": 180, "error": null, "reason": null },
        { "channel": "email", "status": "failed", "durationMs": 410, "error": "SMTP 535 Authentication failed", "reason": null }
      ]
    }
  ],
  "total": 42,
  "limit": 25,
  "offset": 0,
  "nextCursor": "eyJvIjoyNX0",
  "hasMore": true,
  "retentionDays": 7,
  "maxEntries": 500
}
```

#### `GET /api/tornadoes/past`
Retrieves past 1 to 72 hours of National Weather Service tornado warning polygons classified by radar-indicated vs. verified detection (cached in memory for 2 minutes).
- **Auth**: `Authenticated`
- **Query Parameters**:
  - `hours`: Integer between `1` and `72` (default: `72`).
- **Response** (`200`):
```json
{
  "success": true,
  "hours": 72,
  "count": 4,
  "generatedAt": "2026-10-10T19:00:00.000Z",
  "features": []
}
```

#### `GET /api/storms/spaghetti`
Returns the real forecast tracks of up to 11 models (`GFS`, `HAFS-A`, `HAFS-B`, `HWRF`, `HMON`, `UKMET`, `CMC`, `NAVGEM`, `GEFS`, `TVCN`, `HCCA`) for active named storms, from the National Hurricane Center's public ATCF model files. The weather check reads the files at most every 30 minutes and only when they changed; this endpoint itself makes **no upstream requests**. A model without a run from the last 12 hours is left out, and positions are never estimated, so `features` is empty when nothing is available. ECMWF is not in the public files. Single models are often wrong: rely on the official NHC track and cone.
- **Auth**: `Authenticated`
- **Query Parameters**:
  - `storm`: Optional case-insensitive substring filter matching storm `id` or `name`.
- **Response** (`200`): GeoJSON `FeatureCollection` of `LineString` features (`type`, `provider: "nhc"`, `endpoint`, `generatedAt`, `stormCount`, `features`). Each feature's `properties` has `stormId`, `stormName`, `model`, `modelName`, `color`, `cycleTime` (when the model ran) and `points` (`tau`, `lat`, `lon`, `windMph`).

#### `GET /api/map/buoys`
On-demand map-only browsable layer returning live NOAA NDBC ocean buoy observations parsed from `latest_obs.txt` (cached 5 minutes in memory; never polled on cron or used for alerting).
- **Auth**: `Authenticated`
- **Query Parameters**:
  - `bbox`: Optional viewport filter `west,south,east,north` in decimal degrees.
- **Response** (`200`): GeoJSON `FeatureCollection` (`success`, `provider: "ndbc"`, `mapOnly: true`, `generatedAt`, `totalInViewport`, `count`, `truncated`, `features` capped at 300).

#### `GET /api/map/rivers`
On-demand map-only browsable layer returning live river stage height gauges (`parameter_code=00065`, readings from the last 24 hours) from the USGS Water Data API in the requested viewport (cached 3 minutes per rounded bbox; never polled on cron or used for alerting).
- **Auth**: `Authenticated`
- **Query Parameters**:
  - `bbox`: Required viewport `west,south,east,north` with area ≤ 24.0 deg² (returns `zoomRequired: true` with empty `features` if omitted or too large).
- **Response** (`200`): GeoJSON `FeatureCollection` (`success`, `provider: "rivers"`, `mapOnly: true`, `zoomRequired`, `generatedAt`, `count`, `truncated`, `features` capped at 300).

#### `GET /api/map/tides`
On-demand map-only browsable layer returning live NOAA CO-OPS coastal water level observations (`datum=MLLW`, feet) for stations within the requested viewport (cached 5 minutes per station in memory; never polled on cron or used for alerting).
- **Auth**: `Authenticated`
- **Query Parameters**:
  - `bbox`: Optional viewport filter `west,south,east,north` in decimal degrees.
- **Response** (`200`): GeoJSON `FeatureCollection` (`success`, `provider: "tides"`, `mapOnly: true`, `generatedAt`, `totalInViewport`, `count`, `truncated`, `features` capped at 24).

#### `GET /api/map/thermal-hotspots`
On-demand map-only browsable layer returning live Esri/NASA FIRMS VIIRS 375m satellite thermal anomalies ordered by Fire Radiative Power (`frp` MW), requiring no API key (cached 5 minutes per rounded bbox + hours window; never polled on cron or used for alerting).
- **Auth**: `Authenticated`
- **Query Parameters**:
  - `bbox`: Optional viewport `west,south,east,north` in decimal degrees.
  - `hours`: Lookback window (`24`, `48`, or `168`; default `24`, max `168`).
- **Response** (`200`): GeoJSON `FeatureCollection` (`success`, `provider: "thermal_hotspots"`, `mapOnly: true`, `hours`, `generatedAt`, `count`, `truncated`, `features` capped at 500).

#### `GET /api/map/settings`
The flight source in use, so maps know whether to ask adsb.lol themselves or go through this server. Never includes the key.
- **Auth**: `Authenticated`
- **Response** (`200`): `{"flights": {"source": "adsblol" | "flyitaly", "refreshSeconds": 30, "usage": {...} | null}}`

#### `GET /api/map/storms`
Storms with rotation or a tornado chance, from NOAA's ProbSevere files (new about every 2 minutes). Read only while someone is viewing, and not stored. This is a computer estimate from radar, **not a warning**.
- **Auth**: `Authenticated`
- **Response** (`200`): `provider: "probsevere"`, `time` and `storms`. Each storm has `id`, `level` (`0` any, `1` rotating, `2` strong rotation), chances in percent for the next hour (`tornado`, `severe`, `hail`, `wind`), `shear`, `hailInches`, `mph`, `toward` (degrees), `center`, `ring` (outline) and `trail` (`[lon, lat, minutesAgo]`, newest first). `502` `upstream_unavailable` when NOAA's files can't be read.

#### `GET /api/sync/catalog`
High-speed offline catalog synchronization returning the caller's visible facilities and group hierarchy for local client pre-caching.
- **Auth**: `Authenticated`
- **Response** (`200`): `{"version": 1791676800000, "facilities": [...], "groups": [...]}`

---

### 5. Facilities, Geocoding, NWS Zones & Organizational Groups

#### `GET /api/facilities`
Lists all facilities visible to the caller with normalized `county`, `countyFips`, `ownerName`, `isSilenced`, and `zoneCodesStatus` metadata. `zoneCodesStatus` is `ok`, `pending` (county/zone codes are missing and are retried automatically; most NWS watches cannot be matched until then), or `unavailable` (NWS does not cover the coordinates).
- **Auth**: `Authenticated`
- **Response** (`200`): Array of facility objects.

#### `POST /api/facilities`
Creates or updates one or more facilities. Supports either a single facility object or a JSON array of facilities.
- **Auth**: `Authenticated` (cross-owner edits require `System Admin` via `ADMIN_API_KEY`; non-`System Admin` users, including Firebase `admin` users, can only modify their own locations and receive `403` otherwise)
- **Server Sanitization & Group Rules**:
  - Contact fields (`contactName`, `contactPhone`, `contact`, and `phone`) as well as derived fields (`isSilenced`, `ownerName`) are **stripped** by the server before persistence.
  - Missing `county`, `countyFips`, `zoneUgc`, `wfo`, `fireZone`, `radarStation`, and `state` values are looked up from the coordinates via NWS (up to 20 locations per request, within about 8 seconds; the rest are retried by the 5-minute cron). When coordinates change, codes that still match the stored ones are treated as outdated and looked up again.
  - Optional NWS zone code fields (`wfo`, `countyFips`, `zoneUgc`, `fireZone`, and `radarStation`) must be strings matching `/^[A-Za-z0-9_-]{1,16}$/` (1–16 alphanumeric, underscore, or hyphen characters) when non-empty; invalid values reject the request with `400` `{"error": "bad_request", "message": "..."}`.
  - Every facility must belong to a valid group owned by `ownerUid`. If `groupId` is omitted or invalid, the server assigns the facility to the owner's default group (creating one if needed).
- **Request Body**:
```json
[
  {
    "id": "FAC-101",
    "name": "Southeast Distribution Hub",
    "lat": 33.9533,
    "lon": -81.0825,
    "address": "100 Logistics Way, Columbia, SC 29201",
    "city": "Columbia",
    "state": "SC",
    "zip": "29201",
    "groupId": "REGION-SOUTHEAST"
  }
]
```
- **Response** (`200`): `{"success": true, "count": 12, "importedCount": 1, "skippedCount": 0, "skipped": [], "missingZoneCodes": []}` (where `missingZoneCodes` lists saved facility IDs that still lack NWS codes, and `skipped` contains `{ "id": ..., "reason": "missing_id" | "missing_coordinates" | "missing_name" }` entries for any invalid rows skipped during batch persistence).
- **Errors**: `400` `{"error": "bad_request", "message": "..."}` if any zone code field (`wfo`, `countyFips`, `zoneUgc`, `fireZone`, `radarStation`) is not a string or fails `/^[A-Za-z0-9_-]{1,16}$/`; `403` if a non-`System Admin` caller attempts to modify another user's facility.

#### `DELETE /api/facilities`
Bulk-deletes one or more facilities by ID.
- **Auth**: `Authenticated` (cross-owner deletions require `System Admin` via `ADMIN_API_KEY`; non-`System Admin` users can only delete their own locations and receive `403` otherwise)
- **Request Body**: `{"ids": ["FAC-101", "FAC-102"]}` (or `{"id": "FAC-101"}`).
- **Response** (`200`): `{"success": true, "count": 2, "remaining": 10}` (`400` if no IDs provided).

#### `DELETE /api/facilities/:id`
Removes a single facility from active monitoring.
- **Auth**: `Authenticated` (cross-owner deletions require `System Admin` via `ADMIN_API_KEY`; non-`System Admin` users can only delete their own locations and receive `403` otherwise)
- **Response** (`200`): `{"success": true, "deletedId": "FAC-101"}`

#### `POST /api/geocode/batch`
Proxies batch street-address geocoding through the US Census Batch Geocoder (`Public_AR_Current` benchmark).
- **Auth**: `Authenticated`
- **Request Body**:
```json
{
  "addresses": [
    { "id": "FAC-101", "address": "100 Logistics Way", "city": "Columbia", "state": "SC", "zip": "29201" }
  ]
}
```
- **Response** (`200`): `{"success": true, "matches": { "FAC-101": { "lat": 33.9533, "lon": -81.0825, "matchedAddress": "..." } }}` (`400` if `addresses` is empty; `502` on upstream failure).

#### `GET /api/zones/resolve`
Resolves NOAA NWS zone metadata (`wfo`, `countyFips`, `county`, `countyName`, `zoneUgc`, `fireZone`, `radarStation`) for a single coordinate via `api.weather.gov/points/{lat},{lon}` with in-memory caching.
- **Auth**: `Authenticated`
- **Query Parameters**:
  - `lat`: Latitude (required).
  - `lon`: Longitude (required).
- **Response** (`200`):
```json
{
  "success": true,
  "wfo": "CAE",
  "countyFips": "SCC079",
  "county": "Richland",
  "countyName": "Richland",
  "zoneUgc": "SCZ028",
  "zone": "SCZ028",
  "fireZone": "SCZ028",
  "fire": "SCZ028",
  "radarStation": "KCAE",
  "radar": "KCAE"
}
```
- **Errors**: `400` if `lat`/`lon` missing; `404` if NOAA could not resolve the point.

#### `POST /api/zones/resolve`
Resolves NOAA NWS zone metadata for either a single coordinate (`{"lat": 33.95, "lon": -81.08}`) or a batch of locations (`{"locations": [{"id": "FAC-101", "lat": 33.95, "lon": -81.08}]}`).
- **Auth**: `Authenticated`
- **Response** (`200`):
  - Single point: Same object as `GET /api/zones/resolve`.
  - Batch: `{"success": true, "count": 1, "results": [{ "id": "FAC-101", "lat": 33.95, "lon": -81.08, "wfo": "CAE", ... }]}`.

#### `GET /api/groups`
Retrieves organizational groups visible to the caller (Admins see all groups; regular users see their own non-root groups), annotated with `ownerName`, `isSilenced`, `explicitlySilenced`, and any cycle diagnostics (`isCyclic`, `cycleMessage`).
- **Auth**: `Authenticated`
- **Response** (`200`): Array of group objects.

#### `POST /api/groups`
Creates or updates an organizational group node (or bulk-updates an array of groups). Enforces DAG cycle detection and the 20-level maximum nesting depth (`400` on invalid hierarchy).
- **Auth**: `Authenticated` (cross-owner group edits/nesting require `System Admin` via `ADMIN_API_KEY`; non-`System Admin` users can only edit/nest under their own groups and receive `403` otherwise)
- **Request Body** (single object or array):
```json
{
  "id": "DISTRICT-CAROLINA",
  "name": "Carolinas District",
  "parentId": "REGION-SOUTHEAST",
  "description": "Upstate and Midlands sites"
}
```
- **Response** (`200`): `{"success": true, "group": { ... }}` (single) or `{"success": true, "count": 5}` (array).

#### `DELETE /api/groups/:id`
Deletes an organizational group and reassigns its facilities and child groups.
- **Auth**: `Authenticated` (cross-owner group deletions require `System Admin` via `ADMIN_API_KEY`; non-`System Admin` users can only delete their own groups and receive `403` otherwise)
- **Query Parameters**:
  - `reassignTo`: Optional target group ID owned by the same user to receive the deleted group's facilities. If omitted or invalid, facilities are reassigned to the owner's default or first sibling group.
- **Mandatory Group Rules**:
  - Deleting a user's Master Root group is forbidden (`400`).
  - Deleting the user's **last remaining group** is forbidden (`400`: `"At least one group is required because all locations must belong to a group."`). Facilities cannot be left ungrouped.
  - Child sub-groups are automatically reparented to the deleted group's parent (or the user's root group).
- **Response** (`200`): `{"success": true, "deletedId": "DISTRICT-CAROLINA", "reassignedTo": "grp_default"}`

---

### 6. Configuration, Feeds & System Export

#### `GET /api/config`
Retrieves the system configuration. The server **strips all secret values** (rather than masking them with bullet dots) and exposes boolean presence flags instead:
- `channels.email`: `hasSecretAccessKey`, `hasPass`, `hasApiKey`, `hasSessionToken`
- `channels.telegram`: `hasBotToken`
- `channels.whatsapp`: `hasSystemUserToken` (strips both `systemUserToken` and `accessToken`)
- `channels.push`: `hasServiceAccount` (strips `serviceAccount`)
- `channels.signal`: `hasApiToken` (strips `apiToken`)
- `feeds.airnow`: `hasApiKey`
- **Auth**: `Authenticated`
  - **Admin callers** receive the sanitized system configuration including `nws.contactEmail`, `channels`, and `auth`.
  - **Non-admin callers** receive a restricted subset (`nws: { bufferMiles }`, `availableTransports`, without `channels`, `auth`, or `nws.contactEmail`).

#### `POST /api/config`
Updates system settings, feed toggles, thresholds, and channel credentials. Preserves existing secrets if submitted blank or with placeholder bullets, and syntactically validates outbound targets before saving:
- **Validated Outbound URLs** (`ipaws.feedUrl`, `feeds.ipaws.feedUrl`, `channels.signal.apiUrl`, `channels.email.relayUrl`): Must use `https:` and target a public-routable host (`localhost`, `*.localhost`, and private/non-public IPv4/IPv6 ranges are rejected; outbound fetches also set `redirect: "error"`, enforce pinned DNS validation on Node.js via `validateOutboundUrlPinned`/`createPinnedLookup` to prevent DNS rebinding, and run fail-closed DNS-over-HTTPS `A`/`AAAA` validation against `https://cloudflare-dns.com/dns-query` with a `5000ms` timeout on Cloudflare Workers).
- **Validated SMTP Host** (`channels.email.host`): Must be a bare public-routable hostname or IP address without scheme, port, path, or credentials.
- **Validated AWS Region** (`channels.email.region`): Must match `/^[a-z]{2}-[a-z]+-\d$/` (e.g., `us-east-1`).
- **Auth**: `Admin` (`403` for non-admin callers)
- **Request Body**:
```json
{
  "feeds": {
    "nws": { "enabled": true },
    "airnow": { "enabled": false },
    "spc": { "enabled": true }
  },
  "spc": {
    "minRiskLevel": 2
  },
  "disabledAlertTypes": {
    "nws": ["Air Quality Alert", "Frost Advisory"]
  }
}
```
- **Response Redaction**: Applies the same secret-stripping logic as `GET /api/config`. Raw credentials (`secretAccessKey`, `pass`, `apiKey`, `sessionToken`, `botToken`, `systemUserToken`, `accessToken`, `serviceAccount`, `apiToken`) are never echoed in the response body; boolean `has*` flags (`hasSecretAccessKey`, `hasPass`, `hasApiKey`, `hasSessionToken`, `hasBotToken`, `hasSystemUserToken`, `hasServiceAccount`, `hasApiToken`) are returned instead.
- **Response** (`200`): `{"success": true, "config": { ...redacted config with has* booleans... }}` (`400` `{"error": "invalid_config", "message": "..."}` if outbound URL, host, or AWS region validation fails).

#### `GET /api/feeds/data`
Inspects cached (or live, Admin-only) telemetry and ingestion status for a feed provider specified via query parameter.
- **Auth**: `Authenticated` (`?live=true` or `?live=1` requires `Admin`, returning `403` for non-admins; cached responses for non-admins are scoped to their visible facilities)
- **Query Parameters**:
  - `provider`: Provider key (default: `nws`).
    - **10 scheduled alert feeds**: `nws`, `nhc`, `spc`, `wpc`, `usgs`, `nifc`, `airnow`, `space`, `tsunami`, `ipaws`.
    - **Map-only layers (not polled on cron)**: `rivers`, `ndbc`, and `tides` always short-circuit (with or without `?live=true`) with `{"success": true, "provider": "...", "mapOnly": true, "status": "map-only", "ok": true, "recordCount": 0, "message": "...", "data": []}`. Use `GET /api/map/rivers`, `GET /api/map/buoys`, and `GET /api/map/tides` for live viewport features.
    - **On-demand airspace proxy**: `flights` is not polled on cron (cached calls return `data: []`; pass `?live=true` as Admin or call `GET /api/flights`).
  - `live`: Set to `true` or `1` (Admin only) to trigger a live upstream fetch instead of reading cached telemetry.
- **Response** (`200`):
  - Success: `{"success": true, "provider": "nws", "lastCheck": 1791676800000, "lastCheckIso": "...", "status": "active", "ok": true, "recordCount": 3, "error": null, "data": [...]}`
  - Live fetch error (`200`): `{"success": false, "provider": "nws", "lastCheck": 1791676800000, "lastCheckIso": "...", "status": "error", "ok": false, "recordCount": 0, "error": "...", "data": []}`

#### `GET /api/feeds/data/:provider`
Path-parameter form of `GET /api/feeds/data` targeting a specific provider (10 scheduled feeds: `nws`, `nhc`, `spc`, `wpc`, `usgs`, `nifc`, `airnow`, `space`, `tsunami`, `ipaws`; map-only layers: `rivers`, `ndbc`, `tides`; on-demand airspace: `flights`).
- **Auth**: `Authenticated` (`?live=true` or `?live=1` requires `Admin`)
- **Query Parameters**:
  - `live`: Set to `true` or `1` (Admin only) to execute a live upstream diagnostic fetch (ignored for map-only `rivers` and `ndbc`).
- **Response** (`200`): Same payload as `GET /api/feeds/data` (including `mapOnly: true` for `rivers`/`ndbc` and `data: []` on live-fetch errors).

#### `GET /api/system/export`
Exports a JSON bundle containing **only** `config`, `groups`, and `facilities`.
- **Auth**: `Admin` (`403` for non-admin callers)
- **Write-Only Secret Redaction**: Like `GET /api/config` and `POST /api/config`, `GET /api/system/export` redacts stored credentials and API keys from `config` via `redactConfigSecrets` and returns `has*` boolean presence flags instead of plaintext secrets.
- **Scope & Exclusions**:
  - **Omitted identity and 4-Screen KV keys**: Does **not** export `USERS_REGISTRY`, `USER:<uid>`, `INVITE:<email>`, `SYSTEM_FEEDS`, `SYSTEM_DISPATCHERS`, `USER_ALERTS:<uid>`, or `USER_CONTACTS:<uid>` (nor transient alert/dispatch/rate-limit records). For full instance disaster recovery, use `scripts/backup-sqlite.mjs` (Docker/standalone) or `scripts/backup-kv.mjs` (Cloudflare KV).
  - **Omitted facility contacts**: `POST /api/facilities` strips contact fields (`contactName`, `contactPhone`, `contact`, `phone`) on write, so exported `facilities` do not include site contact details.
- **Response** (`200`):
```json
{
  "version": "2.0.0",
  "exportedAt": "2026-10-10T19:00:00.000Z",
  "config": { ... },
  "groups": [ ... ],
  "facilities": [ ... ]
}
```

---

### 7. Emergency Operations, Email & Channel Testing

> **Outbound Alert Dispatch Retry Defaults (`server/src/http.js`):** Outbound HTTP alert dispatches use `DISPATCH_RETRY_DEFAULTS` (`maxRetries: 2`, `backoffMs: [500, 1500]`, `maxRetryAfterMs: 3000`) for retryable HTTP `429`/`5xx` responses and transient network errors: FCM v1 (message sends and Google OAuth2 token exchanges), Telegram, and WhatsApp use `fetchWithRetry`, while Signal uses `fetchPinnedWithRetry` so DNS pinning and `redirect: "error"` stay active across every retry attempt (email providers use `fetchWithTimeout` and custom SMTP HTTPS relays use `fetchPinnedWithTimeout`). For FCM v1 dispatches (`postFcmV1Message`), an HTTP `401` response cancels the response body, invalidates the cached OAuth2 token (`invalidateCachedGoogleAccessToken`), mints a fresh token (`getGoogleAccessToken`), and retries once.

#### `POST /api/admin/drill`
Triggers an immediate emergency drill dispatch across configured notification channels (Push, Email, Telegram, WhatsApp, Signal).
- **Auth**: `Admin` (`403` for non-admin callers)
- **Request Body**:
```json
{
  "scenario": "tornado",
  "title": "🚨 DRILL: Severe Weather Shelter Drill",
  "message": "SIMULATED DRILL: Move to interior severe weather shelters immediately. This is a drill only."
}
```
*Valid scenarios: `tornado`, `hurricane`, `wildfire`, `allclear`, `custom`.*
- **Response** (`200`): `{"success": true, "dispatchResult": { ... }}`

#### `POST /api/email/send`
Dispatches an operational Situational Report (SitRep) or emergency email via the configured email gateway (SES, SMTP, Resend, SendGrid, or Postmark).
- **Auth**: `Admin` (`403` for non-admin callers)
- **Request Body**:
```json
{
  "to": ["exec-team@company.com", "ops@company.com"],
  "subject": "SITREP: Severe Weather Threat Assessment for Southeast Hub",
  "text": "All facilities currently in Normal Operating Posture. Cold front approaching at 1800 EDT.",
  "html": "<p>Optional HTML body</p>"
}
```
- **Response** (`200`): `{"success": true, "result": { ... }}` (`500` on gateway error).

#### `POST /api/channels/test`
Sends a ping test to verify outbound notification delivery without broadcasting a full hazard alert.
- **Auth**: `Authenticated`
  - **Rate Limit**: 3 requests per 15 minutes per caller (tracked under `CHANNEL_TEST_RL:<userKey>`, returning `429` `{"success": false, "error": "rate_limited", "retryAfter": <seconds>, ...}` with a `Retry-After` header when exceeded).
  - **Supported Channels**: Only `telegram` and `email` are supported. Any other `channel` value returns `400 {"error": "unsupported_channel"}`.
  - **Target Scoping**: Non-admin users may only test their own saved Telegram `chatId` (using the shared bot token) or their own verified account email address (`403` `forbidden` if attempting to test an unverified email or unsaved Telegram Chat ID). Admins may supply optional `token`, `chatId`, or `to` overrides.
- **Request Body**:
```json
{
  "channel": "email",
  "to": "ops@company.com"
}
```
*Or for Telegram:*
```json
{
  "channel": "telegram",
  "chatId": "-1001234567890"
}
```
- **Response** (`200`): `{"success": true, "result": { ... }}` (email) or Telegram send result JSON (`400` on missing config or unsupported channel; `403` on non-admin target override; `429` when rate-limited).

---

### 8. User Directory & Admin User / Invite Management

#### `GET /api/users`
Returns the team directory (`uid`, `name`, `email`, `role`, `status`). Non-admin callers receive masked email addresses (e.g., `j***e@company.com`); Admins receive unmasked emails.
- **Auth**: `Authenticated`
- **Response** (`200`):
```json
[
  {
    "uid": "uid_123",
    "name": "Jane Ops",
    "email": "j***s@company.com",
    "role": "user",
    "status": "approved"
  }
]
```

#### `GET /api/admin/users`
Returns projected `USERS_REGISTRY` identity and lifecycle metadata (`uid`, `email`, `name`, `role`, `status`, `picture`, `createdAt`, `approvedAt`, `approvedBy`, and optional `systemAdminMerged`) with normalized roles and unmasked emails. Mutable `prefs` are omitted from `USERS_REGISTRY` and stored separately in `USER:<uid>`.
- **Auth**: `Admin` (`403` for non-admin callers)
- **Response** (`200`): Array of projected `USERS_REGISTRY` user objects (without mutable `prefs`).

#### `POST /api/admin/users/:uid/approve`
Approves a pending (or disabled) user account, assigns their role, and initializes default preferences if missing.
- **Auth**: `Admin` (`403` for non-admin callers)
- **Request Body**:
```json
{
  "role": "user"
}
```
*`role` accepts `"admin"` or `"user"` (default: `"user"`).*
- **Response** (`200`): `{"success": true, "user": { ... }}` (`404` if user not found).

#### `POST /api/admin/users/:uid/disable`
Disables a user account (`status: "disabled"`), immediately revoking API access.
- **Auth**: `Admin` (`403` for non-admin callers)
- **Response** (`200`): `{"success": true, "user": { ... }}` (`404` if user not found).

#### `DELETE /api/admin/users/:uid`
Permanently deletes a user record from storage. Admins cannot delete their own active administrator account (`400`).
- **Auth**: `Admin` (`403` for non-admin callers)
- **Response** (`200`): `{"success": true, "deletedUid": "uid_123"}` (`400` on self-delete; `404` if not found).

#### `GET /api/admin/invites`
Lists all pre-approved email invitations stored under `INVITE:*`.
- **Auth**: `Admin` (`403` for non-admin callers)
- **Response** (`200`): Array of invite objects (`email`, `role`, `invitedBy`, `createdAt`).

#### `POST /api/admin/invites`
Creates a pre-approved email invitation so the invitee bypasses the pending-approval gate on first sign-in.
- **Auth**: `Admin` (`403` for non-admin callers)
- **Request Body**:
```json
{
  "email": "new.operator@company.com",
  "role": "user"
}
```
*`role` accepts `"admin"` or `"user"` (default: `"user"`).*
- **Response** (`201`): `{"success": true, "invite": { "email": "new.operator@company.com", "role": "user", "invitedBy": "...", "createdAt": "..." }}` (`400` if email is invalid).

#### `DELETE /api/admin/invites/:email`
Revokes a pre-approved email invitation.
- **Auth**: `Admin` (`403` for non-admin callers)
- **Response** (`200`): `{"success": true, "revokedEmail": "new.operator@company.com"}` (`400` if email parameter is empty).

### 9. Unified 4-Screen Settings & Catalog Endpoints

#### `GET /api/catalog/hazards`
Returns the canonical 10-feed alerting hazard catalog (excludes the 5 hardcoded map-only layers: `rivers`, `ndbc`, `tides`, `iem`, `thermalHotspots`, plus on-demand `flights`).
- **Auth**: `Authenticated`
- **Response** (`200`):
```json
{
  "feeds": [ ... ],
  "alertingFeedIds": ["nws", "usgs", "nhc", "nifc", "spc", "airnow", "space", "ipaws", "wpc", "tsunami"],
  "levels": ["critical", "urgent", "standard", "subtle", "off"]
}
```

#### `GET /api/me/alerts`
Fetches the signed-in user's isolated alert rules (`USER_ALERTS:<uid>`), including `mobileAlertProfile` (v2), `quietHours` (`bypassLevels`), `snooze`, `allClear` (`uniform` or `per_level`), `displayRollup`, thresholds, `feedStatus`, `feedCatalog`, and `soundCatalog`.
- **Auth**: `Authenticated`
- **Response** (`200`):
```json
{
  "alerts": { ... },
  "feedStatus": { ... },
  "feedCatalog": [ ... ],
  "soundCatalog": [ ... ]
}
```

#### `PUT /api/me/alerts`
#### `POST /api/me/alerts`
#### `PATCH /api/me/alerts`
Saves the signed-in user's isolated alert rules (`USER_ALERTS:<uid>`) without overwriting contacts or admin settings, and syncs legacy `USER:<uid>.prefs` fields for non-`system_admin` accounts. `PATCH` applies RFC 7396 JSON Merge Patch semantics: nested objects (including per-feed thresholds and `mobileAlertProfile.eventOverrides`) merge recursively per key, `null` removes the key (removing an `"off"` override also clears it from `disabledAlertTypes`), and arrays replace whole. `PUT`/`POST` retain legacy full-slice semantics for compatibility with older clients.
- **Auth**: `Authenticated`
- **Request Body**: Either `{"alerts": { ... }}` or the alert rules object directly (supports `feeds`, `mobileAlertProfile`, `quietHours`, `snooze`, `allClear`, `displayRollup`, `disabledAlertTypes`, `notificationRules`, `timeZone`, and per-feed thresholds).
- **Response** (`200`):
```json
{
  "success": true,
  "alerts": { ... }
}
```

#### `POST /api/me/alerts/check`
Runs a deterministic dry-run notification evaluation via `resolveEffectiveNotificationDecision` for any hazard, dispatch stage, and simulated timestamp without sending notifications.
- **Auth**: `Authenticated`
- **Request Body**:
```json
{
  "alert": { ... },
  "event": "Tornado Warning",
  "source": "nws",
  "magnitude": 5.2,
  "riskLevel": 3,
  "riskCode": "ENH",
  "stage": "Moderate",
  "aqi": 165,
  "affectedFacilityIds": ["sample-fac-1"],
  "dispatchType": "new",
  "simulatedTimeIso": "2026-10-10T23:30:00.000Z",
  "overrideAlerts": { ... }
}
```
*If `alert` is provided, it is evaluated directly; otherwise the server builds a sample alert from `event` (default `"Tornado Warning"`), `source` (default `"nws"`), `magnitude`, `riskLevel`, `riskCode`, `stage`, `aqi`, and `affectedFacilityIds` (default `["sample-fac-1"]`). `dispatchType` defaults to `"new"`. `overrideAlerts` is shallow-merged over the user's saved `USER_ALERTS:<uid>` for the dry-run only.*
- **Response** (`200`):
```json
{
  "success": true,
  "alert": { ... },
  "dispatchType": "new",
  "decision": {
    "willNotify": true,
    "effectiveLevel": "critical",
    "originalLevel": "critical",
    "steppedDownByQuietHours": false,
    "suppressedBySnooze": false,
    "inQuietHours": false,
    "channels": ["push", "email"],
    "blockingReason": null,
    "blockingRuleKey": null,
    "tierConfig": { ... }
  }
}
```
*When suppressed before snooze/quiet-hours evaluation (e.g., map-only layer, admin-disabled feed, threshold/muted rule, disabled lifecycle trigger, or `"off"` level), `decision` returns `willNotify: false`, `effectiveLevel: "off"`, `originalLevel`, `steppedDownByQuietHours: false`, `channels: []`, `blockingReason`, `blockingRuleKey`, and `tierConfig: null`.*

#### `GET /api/me/contacts`
Fetches the signed-in user's contact methods (`USER_CONTACTS:<uid>`), registered devices, and server-side `dispatcherAvailability`.
- **Auth**: `Authenticated`
- **Response** (`200`):
```json
{
  "contacts": { ... },
  "dispatcherAvailability": {
    "push": { "enabled": true, "configured": true },
    "email": { "enabled": true, "configured": true },
    "telegram": { "enabled": false, "configured": false },
    "whatsapp": { "enabled": false, "configured": false },
    "signal": { "enabled": false, "configured": false }
  }
}
```

#### `PUT /api/me/contacts`
#### `POST /api/me/contacts`
#### `PATCH /api/me/contacts`
Saves per-method `enabled`, `destination`, and 4-level routing checkboxes (`critical`, `urgent`, `standard`, `subtle`) for `email`, `telegram`, `whatsapp`, and `signal`. `PATCH` applies RFC 7396 JSON Merge Patch semantics per method/field (arrays such as `levels` replace whole) while preserving server-managed registered `devices` and non-admin pinned email rules.
- **Auth**: `Authenticated`
- **Request Body**: Either `{"contacts": { ... }}` or the contacts object directly (e.g., `{"email": {"enabled": true, "destination": "ops@company.com", "levels": ["critical", "urgent"]}}`).
- **Response** (`200`):
```json
{
  "success": true,
  "contacts": { ... },
  "dispatcherAvailability": { ... }
}
```

#### `POST /api/me/contacts/:method/test`
Sends a live end-to-end test notification to the caller's saved destination for the specified contact method (`push`, `email`, `telegram`, `whatsapp`, or `signal`) via `testUserContactMethod`. Validates admin dispatcher enablement and saved destination/devices in `USER_CONTACTS:<uid>` before performing live delivery.
- **Auth**: `Authenticated`
- **Rate Limit**: 6 requests per 15 minutes per user (tracked under `CONTACT_TEST_RL:<userKey>`, returning `429` with `Retry-After` header and `retryAfter` seconds when exceeded).
- **Request Body**: *(none required)*
- **Response** (`200`):
```json
{
  "method": "email",
  "success": true,
  "status": "ok",
  "latencyMs": 142,
  "checkedAt": "2026-10-10T19:05:00.000Z",
  "message": "Test email sent to ops@company.com",
  "error": null
}
```
*For `push`, successful responses also include `delivered` and `total` device counts.*
- **Errors**:
  - `404`: `{"error": "unknown_contact_method"}`
  - `400`: `{"method": "<method>", "success": false, "status": "misconfigured", "latencyMs": 0, "checkedAt": "...", "message": "...", "error": "missing_destination" | "dispatcher_disabled" | "no_registered_devices" | "push_gateway_unconfigured" | "missing_telegram_token" | "missing_whatsapp_credentials" | "missing_signal_config"}`
  - `429`: `{"success": false, "status": "error", "latencyMs": 0, "checkedAt": "...", "error": "rate_limited", "message": "...", "retryAfter": <seconds>}` (includes `Retry-After` header)
  - `502`: `{"method": "<method>", "success": false, "status": "error", "latencyMs": 310, "checkedAt": "...", "message": "...", "error": "<sanitized error>"}` when live delivery fails upstream.

#### `GET /api/admin/feeds`
Returns the 10 cron-ingested alerting feed settings (`SYSTEM_FEEDS`) with write-only secret redaction (`{ configured, source: "env" | "saved" | null }`) alongside the hazard `catalog`.
- **Auth**: `Admin` (`403` for non-admin callers)
- **Response** (`200`):
```json
{
  "feeds": { ... },
  "catalog": [ ... ]
}
```
- **Errors**: `403` (`{"error": "forbidden", "message": "Admin role required"}`).

#### `PUT /api/admin/feeds`
#### `POST /api/admin/feeds`
#### `PATCH /api/admin/feeds`
Updates `SYSTEM_FEEDS` enabled flags, non-secret config, outage threshold, auth policy, and write-only credentials (`{ value }` / `{ clear: true }`). `PATCH` applies RFC 7396 JSON Merge Patch semantics for sparse updates while preserving untouched write-only credentials.
- **Auth**: `Admin` (`403` for non-admin callers)
- **Request Body**: Partial or full `SYSTEM_FEEDS` update object.
- **Response** (`200`):
```json
{
  "success": true,
  "feeds": { ... }
}
```
- **Errors**: `403` (`{"error": "forbidden", "message": "Admin role required"}`).

#### `POST /api/admin/feeds/:id/test`
Runs a live upstream HTTP probe against one of the 10 alerting feeds (`ALERTING_FEED_IDS`) via `probeFeedEndpoint`. Verifies `ALERTING_FEED_IDS` membership, requires an AirNow API key (`SYSTEM_FEEDS` or `AIRNOW_API_KEY`) for `airnow`, enforces outbound URL pinning for custom `ipaws` endpoints, and returns measured upstream `latencyMs` and `checkedAt`.
- **Auth**: `Admin` (`403` for non-admin callers)
- **Rate Limit**: 20 requests per 15 minutes per user (tracked under `FEED_TEST_RL:<userKey>`, returning `429` with `Retry-After` header and `retryAfter` seconds when exceeded).
- **Request Body**: *(none required)*
- **Response** (`200`):
```json
{
  "feedId": "nws",
  "httpStatusCode": 200,
  "success": true,
  "status": "ok",
  "latencyMs": 185,
  "checkedAt": "2026-10-10T19:05:00.000Z",
  "message": "HTTP 200 OK from api.weather.gov",
  "error": null
}
```
- **Errors**:
  - `403`: `{"error": "forbidden", "message": "Admin role required"}`
  - `404`: `{"error": "unknown_feed"}` (or `{"success": false, "status": "error", "latencyMs": 0, "checkedAt": "...", "error": "unknown_feed", "message": "Feed '<id>' is not a configurable alerting feed."}`)
  - `400`: `{"feedId": "<id>", "success": false, "status": "misconfigured", "latencyMs": 0, "checkedAt": "...", "message": "...", "error": "missing_airnow_api_key" | "<policy error>"}`
  - `429`: `{"success": false, "status": "error", "latencyMs": 0, "checkedAt": "...", "error": "rate_limited", "message": "...", "retryAfter": <seconds>}` (includes `Retry-After` header)
  - `502`: `{"feedId": "<id>", "httpStatusCode": 503, "success": false, "status": "error", "latencyMs": 420, "checkedAt": "...", "message": "...", "error": "http_503" | "<sanitized error>"}` when the upstream HTTP probe returns a non-OK status or fails.

#### `POST /api/admin/flights/test`
Asks the chosen flight source once and reports whether it answered. Counts as one of its free requests. Choose the source and save its key with `PATCH /api/admin/feeds` (`{"flights": {"source": "flyitaly", "refreshSeconds": 15, "apiKey": {"value": "..."}}}`).
- **Auth**: `Admin` (`403` for non-admin callers)
- **Rate Limit**: shares the limit of `GET /api/flights`.
- **Response** (`200`): `success`, `source`, `refreshSeconds`, `usage`, and `message` when it failed.

#### `POST /api/admin/feeds/poll`
Triggers an immediate on-demand sweep across all enabled alerting feeds (`scheduled({ forcePoll: true })`), persists refreshed `HAZARD_TELEMETRY` status while preserving cached alerts for unreachable feeds, and returns the updated `feedStatus` and `polledAt` timestamp.
- **Auth**: `Admin` (`403` for non-admin callers)
- **Rate Limit**: 3 requests per 15 minutes per user (tracked under `FEED_POLL_RL:<userKey>`, returning `429` with `Retry-After` header and `retryAfter` seconds when exceeded).
- **Timing**: Refused from 45 seconds before to 60 seconds after each 5-minute mark (`429`, `"error": "sweep_in_progress"`), so it never overlaps the scheduled sweep and sends alerts twice. This does not count toward the rate limit.
- **Request Body**: *(none required)*
- **Response** (`200`):
```json
{
  "success": true,
  "feedStatus": {
    "lastRun": "2026-10-10T19:06:00.000Z",
    "summary": "10/10 operational",
    "activeFeeds": 10,
    "totalFeeds": 10,
    "feeds": { ... }
  },
  "polledAt": "2026-10-10T19:06:00.000Z"
}
```
- **Errors**:
  - `403`: `{"error": "forbidden", "message": "Admin role required"}`
  - `429`: `{"success": false, "status": "error", "error": "rate_limited", "message": "...", "retryAfter": <seconds>}` (includes `Retry-After` header)

#### `GET /api/admin/dispatchers`
Returns `SYSTEM_DISPATCHERS` gateway settings (`push`, `email`, `telegram`, `whatsapp`, `signal`) with write-only secret redaction.
- **Auth**: `Admin` (`403` for non-admin callers)
- **Response** (`200`):
```json
{
  "dispatchers": { ... }
}
```
- **Errors**: `403` (`{"error": "forbidden", "message": "Admin role required"}`).

#### `PUT /api/admin/dispatchers`
#### `POST /api/admin/dispatchers`
#### `PATCH /api/admin/dispatchers`
Updates `SYSTEM_DISPATCHERS` enabled flags, email provider settings, and write-only gateway credentials (`{ value }` / `{ clear: true }`). `PATCH` applies RFC 7396 JSON Merge Patch semantics for sparse updates while preserving untouched write-only credentials.
- **Auth**: `Admin` (`403` for non-admin callers)
- **Request Body**: Partial or full `SYSTEM_DISPATCHERS` update object.
- **Response** (`200`):
```json
{
  "success": true,
  "dispatchers": { ... }
}
```
- **Errors**: `403` (`{"error": "forbidden", "message": "Admin role required"}`).

#### `POST /api/admin/dispatchers/:id/test`
Performs a live outbound gateway credential and connectivity check for `push`, `email`, `telegram`, `whatsapp`, or `signal` via `testDispatcherGateway` without sending end-user notifications (e.g., Firebase OAuth2 token exchange for `push`, provider account/API probe or SMTP host pinning check for `email`, `getMe` for `telegram`, Graph API check for `whatsapp`, and `/v1/about` probe for `signal`).
- **Auth**: `Admin` (`403` for non-admin callers)
- **Rate Limit**: 15 requests per 15 minutes per user (tracked under `DISPATCHER_TEST_RL:<userKey>`, returning `429` with `Retry-After` header and `retryAfter` seconds when exceeded).
- **Request Body**: *(none required)*
- **Response** (`200`):
```json
{
  "dispatcherId": "email",
  "provider": "ses",
  "success": true,
  "status": "ok",
  "latencyMs": 164,
  "checkedAt": "2026-10-10T19:05:00.000Z",
  "message": "Amazon SES verified in us-east-1 (sender alerts@company.com)",
  "error": null
}
```
- **Errors**:
  - `403`: `{"error": "forbidden", "message": "Admin role required"}`
  - `404`: `{"error": "unknown_dispatcher"}`
  - `400`: `{"dispatcherId": "<id>", "success": false, "status": "misconfigured", "latencyMs": 0, "checkedAt": "...", "message": "...", "error": "<missing/invalid credential or policy error>"}`
  - `429`: `{"success": false, "status": "error", "latencyMs": 0, "checkedAt": "...", "error": "rate_limited", "message": "...", "retryAfter": <seconds>}` (includes `Retry-After` header)
  - `502`: `{"dispatcherId": "<id>", "success": false, "status": "error", "latencyMs": 290, "checkedAt": "...", "message": "...", "error": "http_401" | "<sanitized error>"}` when the live gateway credential check fails upstream.

---

## Part 4: Rate Limits & Cloudflare KV Cost Optimization

When an AI Agent queries the API:
- **Cloudflare KV Limit**: Cloudflare Free Tier includes **100,000 reads/day** and **1,000 writes/day**.
- **Inspect Consumption**: Every JSON response returns HTTP headers:
  - `X-KV-Reads`: Number of KV reads burned by this request.
  - `X-KV-Writes`: Number of KV writes burned by this request.
- **Best Practice for AI Polling**:
  - Active monitoring agents should poll `GET /api/alerts` at 1 to 5 minute intervals using `If-None-Match` with the returned `ETag` header so unchanged responses return `304 Not Modified`. The server aggregates telemetry into `HAZARD_TELEMETRY` and serves repeat requests from a per-isolate in-memory LRU response and `ETag` cache (256 entries, 20s TTL / 20,000 ms), invalidating entries automatically on `telemetryRevision`, `workspaceRevision`, and `nextExpiryMs`, minimizing KV read consumption.
