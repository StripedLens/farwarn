# Setup, Installation & API Credential Guide

> Back to [README](../README.md) · See also: [Operations & Deployment](OPERATIONS_AND_DEPLOYMENT.md) · [System Specification](SYSTEM_SPECIFICATION.md)

Region Alerts Mission Control features an automated, resumable interactive CLI installer (`npm run setup`, or `setup.bat` on Windows) that gathers credentials, verifies Cloudflare authentication, provisions KV storage, encrypts environment secrets, and deploys the edge worker in under 60 seconds.

Before launching the installer, review the credential requirements below to ensure your accounts and API permissions are prepared.

---

## Credential & API Key Prerequisites

The system is designed to run with zero external SaaS lock-in. Only three core parameters are **100% required** to launch Mission Control. All notification channels and cloud integrations are **strictly optional**—the platform will automatically initialize, poll hazard feeds, calculate physics models, and render the live Web Command Center even if zero optional services are provided.

> **Complete Environment Reference:** See [`.env.example`](../.env.example) for a copy-ready template of all server and MCP environment variables and provider aliases, and [Section 2.1 of `docs/SYSTEM_SPECIFICATION.md`](SYSTEM_SPECIFICATION.md#21-complete-environment-secrets--configuration-variables-matrix) for the full 66-variable matrix (types, sensitivity, and defaults). Run `npm run check:env-docs` to verify documentation parity against `server/src/` and `mcp/`.

### 100% Required System Credentials

#### Master Admin API Key
High-entropy 64-character hexadecimal security key used for system-level REST API authentication, emergency CLI operations, and backend automation. Passed via the `X-Admin-Key` HTTP header. The automated installer will generate a cryptographically secure key for you if you do not supply one.
* **Full REST API Administrative Access**: Grants unrestricted access to all administrative endpoints (`/api/admin/*`, `/api/facilities/*`, `GET /api/users`, `/api/admin/users*`, `/api/config`, `/api/admin/drill`, `/api/email/send`).
* **RBAC Bypass**: Allows root operations even if Firebase authentication is offline or unconfigured.

#### Bootstrap Administrator Email
The designated email address of the primary emergency safety manager or operations director. When this administrator signs in for the first time via OAuth, the system automatically bypasses the pending approval gate and assigns the permanent `admin` role.
* **User & Role Administration**: Full privileges to approve, deny, promote, or deactivate standard `user` and `admin` accounts.
* **Hierarchy & Facility Management**: Authority to create, update, and delete facility nodes and organizational groups up to 20 nesting levels.
* **Emergency Dispatch**: Authority to manually trigger emergency broadcast drills and dispatch multi-recipient Situation Reports (SitReps).
* **System Configuration**: Permission to modify feed polling intervals, toggle notification channels, and update threat thresholds.

#### NOAA NWS Fair-Use Compliance Email
A valid technical contact or organization email address required by the National Oceanic and Atmospheric Administration (NOAA) National Weather Service API fair-use policy (RFC 7231). This address is injected into the HTTP `User-Agent` header (`(RegionAlertsMissionControl/2.0, <email>)`) for all outbound polling calls.
* **Public NOAA NWS API Access**: Read-only ingestion access for all nationwide active weather warnings, polygon geometries, and county UGC hazard data.
* **Fair-Use Rate Alert Recipient**: Point of contact in the event of upstream NOAA network maintenance, traffic anomalies, or rate-limit warnings.

---

### Optional Service APIs & Credentials

#### Cloudflare API Token (Optional)
Required for global serverless deployment to Cloudflare Workers and automated KV namespace binding. Optional if you are running Region Alerts Mission Control on-premise, in Docker, or via local standalone Node.js (`npm start`).

##### Recommended: Official 1-Click Template
The fastest, officially maintained way to create this token in Cloudflare:
1. Navigate to **Cloudflare Dashboard** > **My Profile** > **API Tokens** > **Create Token**.
2. Select the built-in **"Edit Cloudflare Workers"** template (click **Use template**).
3. Under **Account Resources**, select **Include** > `Your Account` (or `All accounts`).
4. Under **Zone Resources**, select **Include** > `All zones from an account` (or your domain zone).
5. Click **Continue to summary** > **Create Token**.

*(This pre-packages all required permissions: Workers Scripts Edit, KV Storage Edit, Routes Edit, and Account/User validation without manual role picking).*

##### Alternative: Minimal Custom Token (Current Cloudflare Schema)
If configuring a custom token manually under **Create Custom Token**, only two permissions are strictly required to deploy and run Mission Control:
* **Account > Workers Scripts > Edit**: Uploads and deploys the worker code and 5-minute cron triggers.
* **Account > Workers KV Storage > Edit**: Creates and binds the `HAZARD_KV` persistence namespace.
* *(Optional)* **Account > Queues > Edit**: Only needed if enabling optional Cloudflare Queues offloaded per-user dispatch (`DISPATCH_QUEUE`).
* *(Optional)* **Zone > Workers Routes > Edit**: Only needed if binding the worker to an apex/subdomain route instead of the default `*.workers.dev`.
* *(Optional)* **Account > Account Settings > Read** & **User > User Memberships > Read**: Allows `wrangler whoami` verification.

*(Note: Observability and Tail permissions are entirely optional; live logging via `wrangler tail` or dashboard logs is now part of the standard Worker Editor role).*

##### Optional: Cloudflare Queues Offloaded Dispatch (`DISPATCH_QUEUE`)
Cloudflare Workers deployments can optionally bind `DISPATCH_QUEUE` to offload per-user alert evaluation and outbound channel delivery from the 5-minute cron trigger:
1. Ensure your Cloudflare API token includes **Account > Queues > Edit** (or run interactively after `npx wrangler login`), then provision the primary queue and dead-letter queue:
   ```bash
   cd server
   npx wrangler queues create region-alerts-dispatch
   npx wrangler queues create region-alerts-dispatch-dlq
   ```
2. Uncomment the `[[queues.producers]]` and `[[queues.consumers]]` blocks from [`server/wrangler.example.toml`](../server/wrangler.example.toml) in your local `server/wrangler.toml`:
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
3. When bound, `scheduled()` writes a `DISPATCH_SNAPSHOT:<snapshotId>` record (3600-second / 1-hour TTL) and invokes `enqueueUserDispatchJobs` so the Worker's `queue()` consumer processes each user in isolation (with up to 3 retries before dead-lettering to `region-alerts-dispatch-dlq`). When `DISPATCH_QUEUE` is omitted/unbound, the Worker automatically falls back to inline per-user dispatch bounded by `DISPATCH_USER_CONCURRENCY`.

##### Runtime Telemetry Secrets (Wrangler Secrets)
Live Cloudflare GraphQL telemetry (`/api/telemetry/stats`) reads `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` from the Worker runtime environment. **Never commit these values to `server/wrangler.toml`.** Use a dedicated least-privilege token scoped only to **Account > Account Analytics > Read** (GraphQL analytics read access):

* **Production (Wrangler encrypted secrets)**:
  ```bash
  cd server
  npx wrangler secret put CLOUDFLARE_API_TOKEN
  npx wrangler secret put CLOUDFLARE_ACCOUNT_ID
  ```
  If these secrets are omitted, `/api/telemetry/stats` safely falls back to local in-memory counters without throwing.

#### Firebase Authentication (Multi-Provider OAuth) & Push Relay (FCM v1)
Required for **Team Sign-In** (**Google** OAuth; Microsoft, Apple, GitHub and Facebook are coming soon) and instant **Google FCM Push Notifications**. Optional if signing in exclusively with the standalone Master Admin API Key.

**Step 1 — Automated Config via One-Click Installer (`npm run setup`):**
1. Run `npm run setup`. When prompted for **Firebase OAuth Authentication & Push Relay**, select **`y`** to auto-configure via Firebase CLI.
2. If `firebase-tools` is not installed, confirm **`y`** to install it globally (`npm install -g firebase-tools`).
3. Log in (`firebase login`), select or create your Firebase project, and let the installer register the Web App and automatically save `FIREBASE_PROJECT_ID`, `FIREBASE_WEB_API_KEY`, and `FIREBASE_AUTH_DOMAIN` to `.env` and Cloudflare Worker secrets.

**Step 2 — Enable OAuth Sign-In Providers & Authorized Domains (Firebase Console):**
1. Open **Firebase Console -> Authentication -> Sign-in method -> Add new provider** and enable any of:
   * **Google**: Toggle Enable and set a Project support email (1-click, no external app registration needed).
   * **Microsoft**: Enable and enter your Microsoft Entra ID (Azure AD) Application (client) ID & secret; copy the Firebase redirect URI into Azure App Registrations.
   * **Apple**: Enable and enter your Apple Services ID, Team ID, Key ID, and `.p8` private key; add the Firebase redirect URI in Apple Developer Portal.
   * **GitHub**: Enable and enter your GitHub OAuth App Client ID & Client Secret; set the Authorization callback URL to `https://<your-project>.firebaseapp.com/__/auth/handler`.
   * **Facebook**: Enable and enter your Meta App ID & App Secret; add the Firebase OAuth redirect URI in Meta App Dashboard.
   * *(Email/Password login is intentionally disabled in Mission Control; only verified third-party OAuth providers and Admin API Keys are accepted.)*
2. Open **Firebase Console -> Authentication -> Settings -> Authorized domains** and verify your production domain (e.g. `alerts.example.org`, `*.workers.dev`) and `localhost` are listed.

**Step 3 — Security Enforcement (Automatic on Worker):**
* All OAuth tokens are cryptographically verified via RS256 against Google's public JWKS (`FIREBASE_PROJECT_ID`), require **`email_verified === true`**, reject `password` provider tokens (`403 password_auth_disabled`), and enforce the **Invite-Only / Domain Allowlist / Admin Approval Gate** before granting access.

**Step 4 — Push Notifications (Optional FCM v1):**
* **Google Cloud Console > IAM & Admin > Service Accounts > Firebase Cloud Messaging API Admin (`roles/firebasemessaging.admin`)**: Grant permission to publish push notifications (`firebasemessaging.messages.create`) and enable **Firebase Cloud Messaging API (`fcm.googleapis.com`)**. Place the downloaded `service-account.json` in the repo root before running `npm run setup` (or paste it in Admin Settings).

#### Android Release Signing & Firebase CI Secrets (GitHub Actions)
Automated signed Android APK releases (`.github/workflows/release-android-apk.yml`) require all five GitHub Actions repository secrets under **Settings > Secrets and variables > Actions**: `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`, and `ANDROID_GOOGLE_SERVICES_JSON_BASE64`. Release builds fail fast if any secret is missing or mismatched. See [Android Release Signing (`release.keystore`)](../client/README.md#android-release-signing-releasekeystore) in `client/README.md` for base64 encoding examples, local debug build commands, and keystore rotation guidance.

#### Android App Links (`/.well-known/assetlinks.json`)
To enable verified HTTPS OAuth callbacks (`https://<host>/auth/mobile/callback`) on Android, configure two server-side environment variables in `server/wrangler.toml` (`[vars]`) or `.env`:
* **`ANDROID_APP_PACKAGE`**: Android package name published in `/.well-known/assetlinks.json` (defaults to `com.stripedlens.farwarn`).
* **`ANDROID_APP_SHA256_FINGERPRINTS`**: Comma-separated colon-delimited SHA-256 signing certificate fingerprints for your Android release keystore.

See [Android App Links (HTTPS OAuth Callback)](../client/README.md#android-app-links-https-oauth-callback) in `client/README.md` for the full walkthrough covering `keytool` SHA-256 extraction, build-time `APP_LINK_HOST` overrides, and live `/.well-known/assetlinks.json` verification.

#### Mobile Platform Identifiers (Android, iOS, and MethodChannels)
When registering mobile apps in Firebase Console or Apple Developer Portal, note the intentional platform identifier split:
* **Android `applicationId`**: `com.stripedlens.farwarn` (`client/android/app/build.gradle.kts`, used for `google-services.json` and `ANDROID_APP_PACKAGE`).
* **iOS `PRODUCT_BUNDLE_IDENTIFIER`**: `com.regionalerts.missioncontrol` (`client/ios/Runner.xcodeproj/project.pbxproj`, used for `GoogleService-Info.plist`).
* **Native MethodChannels**: Both Android (`MainActivity.kt`) and iOS (`AppDelegate.swift`) intentionally retain `com.regionalerts.missioncontrol` MethodChannel names (`com.regionalerts.missioncontrol/alarm` and `com.regionalerts.missioncontrol/auth`).

See [Platform Identifiers (Android, iOS, and MethodChannels)](../client/README.md#platform-identifiers-android-ios-and-methodchannels) in `client/README.md` for details.

---

### Built-In Email Providers (`server/src/dispatch/email.js`)

[`server/src/dispatch/email.js`](../server/src/dispatch/email.js) ships five native built-in email providers—**Amazon SES (`ses` / `amazon_ses`), SMTP (`smtp`), Resend (`resend`), SendGrid (`sendgrid`), and Postmark (`postmark`)**—selectable via `EMAIL_PROVIDER` or System Settings. Additional custom providers can be registered via `registerEmailProvider(name, handler)`.

#### Amazon Simple Email Service (SES v2) (Optional)
Required if selecting Amazon Web Services for automated hazard emails and manual SitRep delivery via pure AWS SigV4 REST calls. Optional if using SMTP Relay, Resend, SendGrid, Postmark, or disabling email notifications.
* **Amazon IAM Policy > Action > `ses:SendEmail`**: Authorizes sending templated or custom emergency hazard alert emails.
* **Amazon IAM Policy > Action > `ses:SendRawEmail`**: Authorizes sending multi-part MIME format Situation Reports with custom HTML/text bodies.
* **Amazon SES Console > Verified Identities > Domain / Email Identity (Status: Verified)**: Validated sender identity matching the configured `EMAIL_FROM` address.
* **Amazon SES Console > Account Dashboard > Production Access**: Production mode enabled (removes the 200 daily message limit and sandbox recipient restrictions).

#### SMTP Relay Service (Optional)
Required if delivering emergency alert notifications through an enterprise mail server (such as Microsoft 365, Google Workspace SMTP relay, Sendinblue/Brevo, or a publicly reachable Postfix relay). Optional if using an API-based email provider or disabling email dispatch.
* **SMTP AUTH > Authenticated Client Submission**: Username and password authorization over port `587` (STARTTLS) or port `465` (direct TLS/SSL).
* **Microsoft 365 Admin Center > Users > Active Users > Mail > Manage email apps > Authenticated SMTP (Enabled)**: Required when routing through Exchange Online / Microsoft 365.
* **Google Workspace Admin Console > Apps > Google Workspace > Gmail > Routing > SMTP Relay Service**: IP or SMTP AUTH relay configuration permitted for sending external alert emails.
* **Outbound Security & Direct SMTP Hardening (`server/src/security/outbound.js`, `server/src/dispatch/email.js`)**:
  * `SMTP_HOST` must be a bare public-routable hostname or IP address; `localhost`, `*.localhost`, and private/non-public IPv4/IPv6 ranges are rejected (and Node.js resolves DNS to reject private IPs). On-premise Postfix relays must be exposed on a public-routable host rather than a loopback or RFC1918 address.
  * `SMTP_RELAY_URL` (HTTP bridge fallback for Cloudflare Workers) must use `https:`, target a public-routable host, and return direct responses (`redirect: "error"` disallows HTTP redirects).
  * Direct SMTP connections on ports `465` and `587` enforce strict TLS certificate verification (`rejectUnauthorized: true` with SNI `servername`), so self-signed or mismatched certificates fail.
  * Direct SMTP strictly parses and validates `MAIL FROM`/`RCPT TO` addresses (rejecting control characters, malformed angle brackets, and whitespace), strips CRLF and NUL (`\r`, `\n`, `\0`) from headers, and applies RFC 5321 dot-stuffing to message payloads.

#### Resend REST API (Optional)
Built-in REST transport (`RESEND_API_KEY`). Required if choosing Resend as your primary transactional email delivery provider.
* **Resend Dashboard > API Keys > Add API Key > Permission: Full access** OR **Sending access**: Permits outbound transactional email dispatch via `POST /emails`.
* **Resend Dashboard > Domains > Verified Domain (Status: Verified)**: Domain DNS records (DKIM, SPF) verified for the `EMAIL_FROM` sending domain.

#### SendGrid Mail Send API (Optional)
Built-in REST transport (`SENDGRID_API_KEY`). Required if utilizing Twilio SendGrid for email dispatch.
* **SendGrid Dashboard > Settings > API Keys > Create API Key > Restricted Access > Mail Send > Full Access (`mail.send`)**: Grants permission to submit messages to the SendGrid v3 Mail Send endpoint.
* **SendGrid Dashboard > Settings > Sender Authentication > Single Sender Verification** OR **Domain Authentication (Verified)**: Verifies the outbound sender email address.

#### Postmark REST API (Optional)
Built-in REST transport (`POSTMARK_SERVER_TOKEN` or `POSTMARK_API_KEY`). Required if routing alert messages through ActiveCampaign Postmark.
* **Postmark Console > Servers > [Target Server] > API Tokens > Server API Token**: Injected into the `X-Postmark-Server-Token` header for transactional dispatch.
* **Postmark Console > Sender Signatures > Verified Sender Signature** OR **Verified Domain**: Validates the sender email address or parent domain.
* **Postmark Console > Message Streams > Transactional Stream Access**: Authorizes delivery through Postmark's transactional routing pipeline.

---

### Messaging Gateways & Optional Feed Credentials

#### Meta WhatsApp Business Cloud API (Optional)
Required if dispatching emergency alert summaries directly to team supervisors via WhatsApp messaging. Optional if WhatsApp notifications are not utilized.
* **Meta for Developers > App Dashboard > WhatsApp > API Setup > System User Access Token**: Long-lived access token with permanent dispatch privileges.
* **Meta Business Manager > System Users > Permissions > `whatsapp_business_messaging`**: Grants permission to send outbound messages.
* **Meta Business Manager > System Users > Permissions > `whatsapp_business_management`**: Grants permission to manage WhatsApp business assets and templates.
* **Meta Business Manager > Phone Numbers > Registered Phone Number ID**: Active, registered E.164 phone number configured for messaging.

#### Telegram Bot API (Optional)
Required if streaming real-time emergency hazard broadcasts to Telegram channels, operational groups, or incident command threads. Optional if Telegram dispatch is not used.
* **Telegram @BotFather > `/newbot` > HTTP API Bot Token**: Unique bot authorization token (`TELEGRAM_BOT_TOKEN`).
* **Telegram Channel / Group > Channel Administrators > Add Bot as Administrator > What can this administrator do? > Post Messages (`can_post_messages: true`)**: Grants the bot authority to publish hazard messages to the target channel.

#### Signal REST Gateway (Optional)
Required if routing end-to-end encrypted hazard notifications through a cloud-hosted or publicly proxied `signal-cli-rest-api` daemon. Optional if Signal dispatch is not used.
* **Signal-CLI Daemon > Registered E.164 Sender Phone Number (`SIGNAL_NUMBER`)**: Valid, registered phone number hosting the active Signal session.
* **Signal-CLI Daemon > API Authentication Token (`SIGNAL_API_TOKEN`)**: Bearer authentication token (required if your Signal REST gateway enforces authorization).
* **Signal-CLI Daemon > Public HTTPS Endpoint (`SIGNAL_API_URL` / `SIGNAL_CLI_REST_URL`)**: Network connectivity to `POST /v2/send` over `https:`. Outbound SSRF enforcement rejects `http://`, `localhost`, `*.localhost`, private/non-public IPv4/IPv6 ranges (including Node.js DNS resolution), and HTTP redirects (`redirect: "error"`). Self-hosted `signal-cli-rest-api` daemons must be fronted by a public-routable HTTPS endpoint with a valid TLS certificate (e.g., `https://signal.yourdomain.com`).

#### EPA AirNow API Key (Optional)
Required for ingesting real-time ground-level Air Quality Index (AQI) readings across US monitoring stations. Optional; if omitted, the EPA AirNow feed will gracefully sleep while the remaining 10 of 11 scheduled alerting feeds continue full real-time operations (alongside the 5 on-demand map-only layers: `rivers`, `ndbc`, `tides`, `iem`, `thermalHotspots`).
* **AirNow Gateway Developer Account > My Account > API Key**: Personal developer API key (Standard Tier: 500 requests/hour).
* **AirNow Gateway > Current Observations API Access**: Read permissions for `/aq/observation/latLong/current/`.

#### Model Context Protocol (MCP) Server Credentials (Optional)
Used by [`mcp/server.mjs`](../mcp/server.mjs) when connecting AI assistants (Claude Desktop, Cursor, Antigravity, Windsurf) over stdio JSON-RPC 2.0. See [AI Agent & MCP Integration Guide](AI_AGENT_API_GUIDE.md) for client setup snippets.
* **`REGION_ALERTS_API_URL`**: Target base URL of your Mission Control deployment (falls back to `APP_URL`; required when running `mcp/server.mjs`).
* **`REGION_ALERTS_API_KEY`**: Admin API key sent in the `X-Admin-Key` request header (falls back to `ADMIN_API_KEY`).

---

## Automated Installer Walkthrough (`npm run setup`)

Region Alerts Mission Control includes a resilient, interactive CLI installer ([`scripts/setup.mjs`](../scripts/setup.mjs)) that automates the entire provisioning and deployment workflow. The installer executes with **upfront credential collection** and **incremental secret persistence**, ensuring zero data loss if your network or terminal disconnects midway.

```bash
# Clone the repository
git clone https://github.com/StripedLens/farwarn.git
cd farwarn

# Install root dependencies
npm install

# Run the automated installer (or double-click setup.bat on Windows)
npm run setup
```

The auto-installer guides you through six automated phases:

1. **Phase 1: Upfront Credential Collection & Resumable Persistence**  
   The wizard prompts for your required credentials (Master Admin API Key, Bootstrap Admin Email, NWS Contact Email) and any optional services you wish to activate (Firebase, Cloudflare, Chat Gateways, Email Providers, EPA AirNow).  
   *Every secret is immediately written to disk in a mode-600 `.env` file upon acceptance.* If you exit or re-run the wizard, all previously entered secrets are recognized and can be preserved simply by pressing `Enter`.
2. **Phase 2: Cloudflare Authentication Check**  
   The installer runs `wrangler whoami`. If an active session is found, it proceeds immediately. If unauthenticated, it automatically launches your default browser to perform secure OAuth authentication (`wrangler login`).
3. **Phase 3: Automated KV Namespace Provisioning & Binding**  
   The wizard ensures `server/wrangler.toml` exists (bootstrapping it from `server/wrangler.example.toml` if missing), writes your NOAA contact email, removes any existing `[[routes]]` block if you leave the custom domain prompt blank, and inspects `server/wrangler.toml` for the `HAZARD_KV` binding. When `HAZARD_KV_ID_PLACEHOLDER` is present (the default on fresh clones), it runs `wrangler kv namespace create HAZARD_KV`, captures the generated 32-character hexadecimal namespace ID, and automatically injects it into `server/wrangler.toml`. If a namespace named `HAZARD_KV` already exists in your Cloudflare account, the installer discovers and binds it automatically.
4. **Phase 4: Zero-Exposure Secret Encryption**  
   The installer securely transmits all collected configuration values directly into Cloudflare's encrypted secret store via `wrangler secret put <NAME>`. Secrets are encrypted at the edge and are never exposed in client bundles or public build artifacts.
5. **Phase 5: Edge Worker & Cron Trigger Deployment**  
   The installer deploys the serverless application and schedules the 5-minute automated cron triggers (`*/5 * * * *`) across Cloudflare's global edge network via `wrangler deploy`. When no custom domain is configured, it deploys to your default `*.workers.dev` URL (e.g., `https://region-alerts-worker.<your-subdomain>.workers.dev`).
   * **Maintainer `npm run deploy` Tip:** `server/wrangler.toml` is gitignored so your production `HAZARD_KV` ID and custom domain route stay local automatically while fresh clones always start from the clean `server/wrangler.example.toml` template.
6. **Phase 6: Post-Install Security Cleanup**  
   The installer prompts whether you want to delete the local `.env` file now that all credentials are encrypted in Cloudflare. You may choose to retain it for local development or delete it immediately for maximum zero-trace security.

Validate your configuration readiness at any time with:
```bash
npm run check:config
```

---

## Alternative: Zero-Cloud On-Premise & Local Setup

If you prefer to operate entirely without Cloudflare, Region Alerts Mission Control runs natively anywhere Node.js 22.5+ or Docker is supported:

* **Local / Node.js Standalone** (or double-click [`start.bat`](../start.bat) on Windows):
  ```bash
  cp .env.example .env
  # Set ADMIN_API_KEY and any optional providers in .env
  npm start
  # Bundles web/src/, syncs server/src/ui.js, loads .env (env-over-file precedence), and starts http://localhost:8787 with SQLite storage
  ```
  `server/src/standalone.js` automatically loads `.env` at startup with `env-over-file` precedence (shell exports always override `.env`), and logs a clear startup warning if `ADMIN_API_KEY` is empty.
* **Docker Containerized**:
  ```bash
  cp .env.example .env
  docker compose up -d --build
  # Spawns the complete Mission Control stack with persistent SQLite volume; honors PORT, HOST, and CRON_INTERVAL_MS from .env (defaults: 8787, 0.0.0.0, 300000)
  ```

---

## Credential Rotation & Git History Purge Runbook

If local config files or credentials (such as `server/wrangler.toml`, `client/android/app/google-services.json`, `client/android/local.properties`, or Flutter iOS generated files) were ever committed to Git history, **rotate credentials first** before rewriting Git history—cached GitHub commit views can remain accessible until GitHub Support clears dangling objects.

### 1. Credential Rotation Checklist (Execute First)

* **Cloudflare API Token (`cfat_`)**:
  1. Open **Cloudflare Dashboard > My Profile > API Tokens** and **Revoke** the exposed `cfat_` token.
  2. Issue a replacement token scoped strictly to **Account > Account Analytics > Read** for runtime GraphQL telemetry (see [Runtime Telemetry Secrets (Wrangler Secrets)](#runtime-telemetry-secrets-wrangler-secrets)).
  3. Update the encrypted Worker secret:
     ```bash
     cd server
     npx wrangler secret put CLOUDFLARE_API_TOKEN
     ```
* **Firebase Android API Key (`client/android/app/google-services.json`)**:
  1. Open **Google Cloud Console > APIs & Services > Credentials** for your Firebase project and rotate/regenerate the Android API key referenced in `client/android/app/google-services.json`.
  2. Apply **Android app restrictions** to the replacement key, binding it to the app package name and release signing certificate SHA-1/SHA-256 fingerprint.
  3. Download the updated `google-services.json` from **Firebase Console > Project Settings > Your apps (Android)** (keep it untracked locally), base64-encode it, and update the `ANDROID_GOOGLE_SERVICES_JSON_BASE64` repository secret under **GitHub > Settings > Secrets and variables > Actions** (used by [`.github/workflows/release-android-apk.yml`](../.github/workflows/release-android-apk.yml)).

### 2. Targeted `git-filter-repo` History Rewrite (Maintainers)

Run the rewrite on a fresh mirror clone and keep a local backup before force-pushing:

```bash
# 1. Create a fresh mirror clone and local backup
git clone --mirror https://github.com/<OWNER>/<REPO>.git nws-mirror.git
cp -a nws-mirror.git nws-mirror-backup.git
cd nws-mirror.git

# 2. Purge only the exact sensitive file paths across history and tags
git-filter-repo --invert-paths \
  --path server/wrangler.toml \
  --path client/android/app/google-services.json \
  --path client/android/local.properties \
  --path client/ios/Flutter/Generated.xcconfig \
  --path client/ios/Flutter/flutter_export_environment.sh \
  --path client/ios/Flutter/ephemeral/flutter_native_integration.env

# 3. Re-add the origin remote (git-filter-repo removes it as a safety measure)
git remote add origin https://github.com/<OWNER>/<REPO>.git

# 4. Prune merged stale origin/stitch/* branches that still anchor pre-rewrite commits,
#    then force-push rewritten main and affected release tags (v2.0.106 through v2.0.109)
git push origin --force main
git push origin --force refs/tags/v2.0.106 refs/tags/v2.0.107 refs/tags/v2.0.108 refs/tags/v2.0.109
```

After force-pushing, delete any remaining stale remote branches referencing pre-rewrite commits and contact **GitHub Support** to request a cache purge / garbage collection of dangling objects.

### 3. Post-Rewrite Verification

Verify on a fresh clone that zero historical blobs for the purged paths remain reachable and that Gitleaks and the repository scanner pass cleanly:

```bash
git clone https://github.com/<OWNER>/<REPO>.git nws-verify
cd nws-verify

# Must output zero matching lines
git rev-list --objects --all | grep -E \
  'server/wrangler\.toml|client/android/app/google-services\.json|client/android/local\.properties|client/ios/Flutter/Generated\.xcconfig|client/ios/Flutter/flutter_export_environment\.sh|client/ios/Flutter/ephemeral/flutter_native_integration\.env'

# Confirm zero secret detections with repo Gitleaks config and Node scanner
gitleaks detect --config .gitleaks.toml
npm run lint:secrets
```

### 4. Collaborator Recovery After History Rewrite

Because rewriting history changes commit SHAs on `main` and tags `v2.0.106` through `v2.0.109`, collaborators must reset local `main` clones instead of merging old history back in:

```bash
git fetch origin --prune --tags --force
git checkout main
git reset --hard origin/main
```

> **Important:** Any open pull requests or unmerged local branches based on pre-rewrite commits **must be rebased** onto the rewritten `origin/main` (e.g., `git rebase --onto origin/main <old-base-sha>`) before merging; merging an un-rebased branch will reintroduce the purged blobs.

