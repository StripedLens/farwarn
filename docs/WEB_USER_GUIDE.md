# Web Command Center User Guide

> **Task-focused operator and administrator handbook for the FarWarn Mission Control Web Command Center (`/`)**

This guide covers every shipped workflow across every view in the Web Command Center: **Map**, **Locations**, **Users**, **History**, **Settings**, and, for administrators, **Health**.

For deployment, backend architecture, and credential setup, see the [Setup & Credentials Guide](SETUP_AND_CREDENTIALS.md) and [Operations & Deployment Guide](OPERATIONS_AND_DEPLOYMENT.md).

---

## 1. Sign-In, Access Approval & Navigation

### Signing In
Open your Mission Control URL (for example `https://your-worker.workers.dev` or `http://localhost:8787`). Unauthenticated access is not permitted.

1. **Team Sign-In (Google OAuth)**: Click **Continue with Google** to verify your email address. (Advanced users can expand **Sign-in token** to paste a bearer token directly and click **Connect with Token**.)
2. **Admin API Key**: Switch to the **Admin API Key** tab, enter your master `ADMIN_API_KEY`, and click **Authorize as Administrator**.
   * *First-time bootstrap*: Signing in with the email configured in `BOOTSTRAP_ADMIN_EMAIL` automatically promotes that account to **Administrator**.
   * *Rate limiting*: Repeated failed login attempts are temporarily locked out per IP.

### Pending Approval Lockout Screen
If your organization uses **Domain Allowlist** or **Open Registration** and your account has not yet been approved, Mission Control displays the **Access Pending Administrator Authorization** screen. No facility coordinates or active alerts are visible until an administrator approves your account. Use **Check Status (Refresh)** after approval or **Sign Out / Switch Account** to switch accounts.

### Navigation, Theme & Footer Utilities
* **Desktop Navigation Bar**: Switch between the views at the top of the screen:
  1. **Map** — Live interactive hazard map, layer dock, ADS-B flights, tropical tracks, and Active Hazard Feed.
  2. **Locations** — Hierarchical alert groups (up to 20 levels) and registered facility directory.
  3. **Users** — Registration policy (Admin), pre-approved email invites (Admin), and user directory.
  4. **History** — 7-day notification delivery and resolved alert history.
  * **Health** (administrators only) — whether alerts would reach people, open problems, and totals.
  5. **Settings** — Unified 4-screen personal and system configuration plus simulated alert drills.
* **Mobile Navigation (`<= 900px`)**: Open the slide-over navigation drawer from the header button to access every view. In the **Map** view, use the top segmented switcher (**Map** / **Hazard Feed**) to toggle between the map canvas and alert feed.
* **Theme Switcher**: Click the theme icon in the top-right header to switch between **System**, **Dark**, and **Light** appearance modes.
* **Application Footer**: Displays the live version badge, server UTC time, a **Pipelines** link opening the [Interactive Pipeline Explorer](pipeline_explorer.html) at `/pipeline`, and a **Logs** button for viewing system activity and diagnostic logs.

---

## 2. Map View: Hazard Triage, SitRep Sharing, ADS-B Flights & Tropical Tracking

The **Map** view combines the full-screen Leaflet command map with the **Active Hazard Feed** sidebar.

### Active Hazard Feed & Daily Triage
Located in the right-hand sidebar (or the **Hazard Feed** mobile tab):

1. **Feed Health Diagnostics**: Click the feed status line directly under **Active Hazard Feed** (e.g., `Syncing feeds...` or active telemetry status) to open the feed diagnostics modal (`#modal-feed-diagnostics`).
   * **Administrator Recovery Controls**: Administrators also see **Force Poll Now** (`#btn-feed-diag-force-poll`) and **Feed Settings** (`#btn-feed-diag-settings`) in the modal footer. Clicking **Force Poll Now** calls `POST /api/admin/feeds/poll` to trigger an immediate live poll and refresh telemetry; if a sweep is already running or the endpoint is rate-limited (`HTTP 429`), the modal displays the retry wait-time feedback. Clicking **Feed Settings** closes the modal and jumps directly to **Settings > Feed Endpoints**.
2. **Scope Filter Pills**: Narrow active hazards by geographic/domain scope:
   * **All Threats** — All active inland, marine, and tropical hazards.
   * **Inland** — Land-based weather, seismic, wildfire, air quality, and public safety alerts.
   * **Marine & Tropical** — Coastal, marine, tsunami, and tropical cyclone hazards.
3. **Search Box**: Type in `Search alerts, areas, or facilities...` to filter active alerts in real time; click `×` to clear the query.
4. **Severity Filter Chips**: Filter the feed by urgency tier: **All**, **Critical**, **Urgent**, **Standard**, or **Notice**.
5. **Tracked Facility Dropdown**: Select **All Tracked Facilities** or choose a specific monitored facility to inspect only alerts impacting that site. When filters are active, the inline summary indicator displays how many alerts match.
6. **Recent All-Clear Resolutions**: When recently active hazards end, a collapsible **Recent All-Clear Resolutions** section appears at the bottom of the sidebar. Click its header to expand or collapse cards showing the event name, resolution badge (**Cancelled Early by Issuing Agency** or **Scheduled Expiration**), affected location, and end time.

### Sharing a Situation Report (Copy & Email SitRep)
At the top right of the **Active Hazard Feed** header, use the split-action **SitRep** control:

* **Copy SitRep**: Click the primary **Copy SitRep** button to copy a clean, formatted operational summary to your clipboard for Slack, Microsoft Teams, SMS, or leadership briefings.
* **Email SitRep (Admin)**: Click the dropdown caret (`▾`) beside **Copy SitRep** and select **Email SitRep** to dispatch the Situation Report via the configured email gateway.
  * *Role note*: **Email SitRep** requires the **Administrator** role. Standard users see an inline hint directing them to use **Copy SitRep**.

### Interactive Command Map & Layer Dock
* **Top Map Search Bar**: Search monitored facilities or street addresses (`Search facilities or addresses...`) to pan to a location and drop a temporary search pin (click `✕` to clear).
* **Map Resilience Status Bar**: Remains hidden when all map tile and overlay layers are healthy; automatically surfaces degraded-layer notices when an upstream tile or overlay provider is unreachable, including a warning chip with a **Retry** action when radar is unavailable or stops updating.
* **Collapsible Layer Dock**: On desktop, toggle the left-side layer dock from the header sidebar button or switch between the expanded panel and compact icon rail. On mobile, open the bottom-sheet layer launcher.
* **Layer Dock Flyouts**:
  * **Alert & Event Types (`flyout-alert-filters`)**: Filter displayed alert categories per provider (saved locally in your browser; click **↺ Reset** to restore your saved Settings defaults).
  * **Radar (`flyout-radar`)**: NOAA radar for the US, Puerto Rico and Guam. It starts as the newest picture. Press play to loop it; older pictures join as they load, up to an hour. You can also drag to a time and change the opacity.
  * **Tornado (`flyout-tornado`)**: Turn on warnings and watches, storm rotation, reports and paths, the tornado outlook or FEMA flood zones. Tap anything for details. Storm rotation is a computer estimate from radar, not a warning. Flood zones show once you zoom in, and aren't for insurance decisions.
  * **History**: Switch from **Live** to **History** at the top of the panel to see past warnings, watches, paths, damage areas and rotation for 12 hours, 24 hours, a week or up to 31 days you choose. A banner shows the dates, radar and flights are hidden, and your own active alerts stay on top. Choose **Back to live** to leave.
  * **Flights**: Planes come from adsb.lol, which allows 500 free requests a day. When they're used up, the map says so. An admin can switch to FlyItalyADSB with a free key in **Settings > Map data**, where everyone can also set which storms to show and how far back History opens.
  * **Facility Markers & Spotlight (`flyout-facilities`)**: Toggle facility pins, adjust marker dot size (`3px`–`20px`), and enable the **Asset Spotlight Mask** with configurable radius (`0.5`–`20 mi`) and opacity (`10%`–`100%`).
  * **On-Demand Map-Only Layers**: Browse **Thermal Hotspots** (`flyout-thermalHotspots`, VIIRS 375m with 24h/48h/7d windows), **River Gauges** (`flyout-rivers`, USGS stream heights when zoomed in), **Coastal Tides** (`flyout-tides`, NOAA CO-OPS stations), and **USGS Seismic Hazards** (`flyout-earthquakes`). Map-only layers are for visual situational awareness and do not trigger automated alert dispatches.

### Tropical Track & Model Track Toggles (`flyout-tropical`)
To monitor active tropical cyclones, forecast tracks, and ensemble models on the map:

1. Open the map layer dock and select **Tropical Track Options** (`flyout-tropical`).
2. Toggle the master **Tropical** switch in the flyout header to display active NHC storm tracks, forecast cones, and disturbances.
3. Toggle **Model Tracks (Spaghetti)** to overlay each model's own forecast from the National Hurricane Center. Single models are often wrong, so rely on the official forecast track and cone.
4. Toggle **Past Track Positions** to display historical storm track positions, and drag the **History Window** slider (`1`–`9 Days`, or `10` for **ALL (Full History)**) to control how far back past positions are plotted.
5. Click **Filter alert types** at the bottom of the flyout to jump straight to NHC alert-type filters in `flyout-alert-filters`.

### Live ADS-B Flight Tracking & Wildcard Filtering
Enable the **Flights** layer in the map layer dock to open the **Live ADS-B Flight Radar** panel at the top of the map:

* **Display & Refresh Controls**:
  * Toggle **Show All** to display every aircraft in the current viewport (uncheck **Show All** to reveal the search and chip filter controls).
  * Toggle **Auto-Refresh Airspace (10s)** to stream position updates automatically every 10 seconds.
* **Multi-Chip Wildcard Filtering**:
  1. Choose a field from the dropdown:
     * `Flight / Callsign` (`callsign`)
     * `Tail / Reg` (`reg`)
     * `ICAO Hex` (`hex`)
     * `Squawk (e.g. 7700)` (`squawk`)
     * `Type (e.g. B738, *73*)` (`type`)
     * `Airline (e.g. AAL, DAL*)` (`airline`)
     * `Any Field / Text` (`any`)
  2. Enter a search pattern and click **+ Add** (or press `Enter`) to add a filter chip.
  3. **Wildcard Syntax**:
     * `*` matches zero or more characters (for example, `AA*` matches all American Airlines callsigns; `*738*` matches Boeing 737-800 variants).
     * `?` matches any single character (for example, `N12?45` or `77?0`).
     * Patterns without `*` or `?` perform a case-insensitive substring match.
  4. **Combine Multiple Chips**: Click the match-mode button to switch between **Match: ANY (OR)** and **Match: ALL (AND)**, or click **Clear All** to remove active chips.
* **Quick Filter, Sorting & Status Pills**:
  * Use the inline **Filter any text** box (supports `*` wildcards; click **+ Add** to promote it into a chip).
  * Sort the aircraft list by **Callsign**, **Alt (High-Low)**, **Alt (Low-High)**, **Speed**, or **Nearest Center**.
  * Toggle quick status pills: **Emergency** (highlights emergency squawks such as `7500`, `7600`, and `7700`), **Military**, **Airborne**, and **Ground**.
  * Click any aircraft marker or list row to inspect telemetry or click **Filter Only This** to isolate that aircraft's callsign as a filter chip.

---

## 3. Locations View: Groups & Facility Directory

The **Locations** view manages your organizational hierarchy and monitored facility inventory.

### Hierarchical Alert Groups
* **Nested Tree (Up to 20 Levels)**: Organize facilities into nested regional or operational folders (for example, `Enterprise Root > East Region > Carolinas > Charleston District`). Automated cycle detection prevents circular parent-child links.
* **Add Group**: Click **Add Group** to create a new folder and select its parent group.
* **Edit Hierarchy (Drag-and-Drop & Keyboard Move)**: Click **Edit Hierarchy** to enter hierarchy edit mode. Reorganize folders or locations by dragging them, or use the accessible single-pointer and keyboard alternative: click **Move** on a location or **Move to Group** in a group's action menu to open the destination dialog (`#modal-move-hierarchy`) and choose a destination group. All moves remain staged until you click **Save Changes** (or **Cancel** to discard).
* **Safe Deletion**: Deleting a group requires reassigning its facilities to another group and automatically reparents child sub-groups; a user's root/last remaining group cannot be deleted.

### Registered Facility Directory
* **Add Facility**: Click **Add Facility** to open the facility modal (`Facility ID`, `Facility Name`, `Operational Group`, street address with auto-suggest geocoding, coordinates, and zone codes).
* **Edit Grid & Bulk Delete**: Click **Edit Grid** to edit rows inline and reveal row selection checkboxes for **Delete Selected**. Click **Cancel** to exit without saving.
* **Resolve & Enrich Codes**: Click **Resolve & Enrich Codes** to automatically look up missing NWS Alert Zones and County codes for registered facilities.
* **CSV Import & Export**:
  * Click **CSV Template** to download a properly formatted sample `.csv` file.
  * Click **Import CSV** to bulk-upload facilities with real-time syntax and coordinate validation.
  * Click **Export CSV** to download your current facility directory.

---

## 4. Users View: Access Policy, Invites & Directory

The **Users** view controls workspace onboarding and account status.

* **User Registration & Access Gate Policy (Admin Only)**:
  * Managed here in **Users** (and linked from **Settings > Feed Endpoints**).
  * Select a **Sign-In Policy**:
    * **Invite-Only** *(Default — Recommended)*: Only pre-approved emails can sign in.
    * **Domain Allowlist**: Restricts registration to comma-separated email domains (for example `noaa.gov, weather.gov`); matching users enter the pending approval queue.
    * **Open Registration**: Any OAuth user can register into the pending approval queue.
  * Click **Update Access Policy** to save.
* **Pre-Approved Email Invites (Allowlist, Admin Only)**:
  * Enter one or more email addresses separated by commas, semicolons, or new lines.
  * Choose a pre-assigned role (**User (Standard)** or **Administrator**) and click **+ Add Pre-Approved Emails**. Invited users are approved automatically upon first Google sign-in.
* **User Directory & Active Accounts**:
  * Review active users, assigned roles, and account statuses.
  * Administrators can approve pending accounts (**Approve User** / **Approve Admin**), change roles, or deactivate accounts to immediately revoke access.

---

## 5. History View: Notification Delivery History

The **History** view displays a rolling **7-day** audit log of per-channel alert dispatches and resolved alerts.

* **Filter Toolbar**:
  * **Status**: `All`, `All Sent`, `Failed`, `Partial Failure`, `Suppressed`, or `Resolved`.
  * **Channel**: `All`, `Push (FCM)`, `Email`, `Telegram`, `Signal`, or `WhatsApp`.
  * **Location**: Filter by all locations or a specific monitored facility.
  * **Type**: `All Records`, `Dispatches`, or `Resolved Alerts`.
  * **Date Range**: `7 Days`, `48 Hours`, or `24 Hours`.
* **Refresh & Pagination**: Click **↻ Refresh** to fetch the latest records and use **Previous** / **Next** at the bottom of the table to page through results.

---

## 6. Settings View: 4-Screen Configuration & Drills

The **Settings** view uses a unified four-screen architecture where each screen is split into dedicated sub-pages and saves independently to avoid overwrite conflicts. When you modify settings, a sticky save bar appears at the bottom with **Discard** and **Save Changes** controls.

### Personal Settings (All Approved Users)

#### 1. Alerts (`Settings > Alerts`)
* **Alert types**: Apply **Posture Presets** (**High-Alert (24/7)**, **Balanced**, or **Critical Only**), search event types, and expand the 10 scheduled alerting feed cards (NWS, USGS Earthquakes, NHC Tropical Cyclones, NIFC Wildfires, SPC Convective Outlooks, WPC Excessive Rainfall, AirNow AQI, Space Weather, IPAWS, Tsunami) to assign urgency levels (**Critical**, **Urgent**, **Standard**, **Subtle**, or **Off**) and tune feed-specific thresholds such as earthquake minimum magnitude/radius, wildfire proximity buffers, or convective risk levels.
* **Levels & sounds**: Review urgency level defaults and preview alert tones directly in the browser.
* **Quiet hours & snooze**: Configure a daily Quiet Hours schedule with per-level bypass toggles (default: `Critical` bypasses Quiet Hours) or enable a temporary Snooze window.
* **All-clear**: Configure All-Clear resolution notices using either **Uniform** mode or **Per-Level** overrides.

#### 2. Dispatch (`Settings > Dispatch`)
* **Connected app**: View Always-On mobile/desktop devices linked by signing into the FarWarn Flutter app (Android, iOS, or Windows), inspect device readiness and last-seen timestamps, rename devices, and click **Test** on a registered device to verify FCM push delivery.
* **Monitored places**: Control the **Monitored Places** display rollup (`displayRollup`) to configure how multi-facility rollup summaries are displayed.
* **Other contact methods**: Enable and configure personal outbound destinations for **Email**, **Telegram**, **WhatsApp**, and **Signal** (when enabled globally by an administrator), select which urgency levels (`Critical`, `Urgent`, `Standard`, `Subtle`) route to each channel, and send per-channel verification tests.

### System Settings (Administrators Only)

#### 3. Feed Endpoints (`Settings > Feed Endpoints`)
* **Feeds**: Enable or disable scheduled alerting feeds globally, inspect live upstream polling status, and click **Force Poll All Feeds** to trigger an immediate live poll of all scheduled feeds via `POST /api/admin/feeds/poll` (with inline status and rate-limit feedback). Expand a feed card to configure feed-specific settings and test individual feed endpoints on demand:
  * **NWS**: Set the NOAA Fair-Use Compliance Email (`nws.contactEmail`).
  * **AirNow**: Save or clear the write-only EPA AirNow API key (saved secrets are redacted and never displayed again).
  * **IPAWS**: Configure an optional custom HTTPS alert feed URL and toggle **Include OpenFEMA Disaster Declarations**.
* **Outage limit & export**: Configure the **Feed Outage / Stale Alert Threshold** (`feedStaleThresholdMinutes`, default `20 minutes`), click **Export Config Snapshot** to download a configuration snapshot, or click **Manage Access Policy in Users** to jump to **Users** for registration policies.

#### 4. Dispatchers & Simulated Alert Drills (`Settings > Dispatchers`)
* **Mobile push**: Configure and test the global Always-On **Push (FCM v1)** relay.
* **Email & messaging gateways**: Configure and test system-wide outbound gateways for **Email** (**Amazon SES**, **SMTP**, **Resend**, **SendGrid**, or **Postmark**), **Telegram**, **WhatsApp**, and **Signal**.
  * Click **Configure** on any gateway card to update endpoint details or write-only credentials (**Save Key** / **Clear**), then click **Send Test** to verify connectivity.
  * Custom outbound URLs must use `https:` and cannot target private networks or HTTP redirects.
* **Test drills (`Launch Drill`)**:
  1. Open **Settings > Dispatchers** and select the **Test drills** sub-page.
  2. Click **Launch Drill**.
  3. Confirm the **Dispatch Emergency Drill** dialog (`This will send '⚠️ DRILL / TEST ALERT: Facility Emergency Preparedness' across all enabled notification channels. Proceed?`) by clicking **Dispatch Drill**.
  4. The Web Command Center sends a single `POST /api/admin/drill` request with the fixed `custom` scenario across all currently enabled notification channels and confirms delivery with a toast notification.
  * *Note*: Custom drill titles, scenarios, or targeted API automation can be triggered programmatically via `POST /api/admin/drill` or the `trigger_emergency_drill` MCP tool—see the [AI Agent & MCP Guide](AI_AGENT_API_GUIDE.md).

---

## 7. Health View (Administrators Only)

The **Health** view answers "Would an alert reach people right now?" with Yes, Yes, but not everything, or No, and says why. It refreshes every minute while it is open.

* **Open problems** lists what administrators were told about, with past problems below it.
* **People and phones** shows how each person gets alerts and who can't be reached.
* **Weather checks** has one mark for each check in the last 24 hours. Point at a mark, tap it, or use the arrow keys to read it. **Show as a table** gives the same numbers by hour.
* **24 hours / 7 days / 30 days** changes the totals below it: the path from weather event to phone, speed, messages, weather sources, and common hazards and locations.
* **Limits** shows today's free Cloudflare allowances, with processing time and cut-offs from Cloudflare's own records.

Counting starts with the first check after this version is installed. Message totals also include the sending history from before that, up to 7 days.
