# Region Alerts Mission Control — Cross-Platform Client (Flutter)

A resilient, offline-first emergency operations client for multi-hazard facility monitoring, tiered alerting, and incident coordination.

---

## 🌟 Implemented Features

- **Interactive Command Map (`flutter_map` + ArcGIS)**: Renders three switchable ArcGIS basemaps—`darkCanvas` (`World_Dark_Gray_Base` + `World_Dark_Gray_Reference`), `street` (`World_Street_Map`), and `satelliteTopo` (`World_Imagery` + `World_Boundaries_and_Places`)—with brightness-aware automatic basemap defaults (`MapScreen.defaultBasemapForBrightness` defaults to `street` in light mode and `darkCanvas` in dark mode), GeoJSON `Polygon` / `MultiPolygon` hazard overlays, automatic camera framing of synced facilities, and dynamically color-coded facility markers (Red = Active Threat, Green = Nominal live sync, Amber = Unverified/stale sync).
- **Mission Control Dual Theme (Calibrated Dark & Daylight Field Light)**: Powered by `client/lib/theme.dart` and `ThemeController` (`client/lib/services/theme_controller.dart`), persisting user-selected **`System`**, **`Dark`**, and **`Light`** theme modes in `SharedPreferences` via the Appearance switcher in `SettingsScreen`.
- **Unified 7-State Monitoring Readiness & Inline Setup (`MonitoringReadiness` & `MonitoringSetupSheet`)**: `MonitoringReadiness` (`client/lib/models/monitoring_readiness.dart`) provides a canonical 7-state readiness model (`loading`, `authRequired`, `degraded`, `unauthenticatedEmpty`, `noFacilities`, `activeHazards`, `allClear`) shared across the Map, Facilities, and Alerts tabs. When zero facilities are monitored (`unauthenticatedEmpty` or `noFacilities`), `MapScreen` renders the docked, collapsible `MonitoringSetupSheet` (`client/lib/widgets/monitoring_setup_sheet.dart`) so operators can sign in, add a location, or sync their facility catalog inline.
- **Offline SQLite Synchronization**: Caches the enterprise facility catalog, organizational groups, and recent hazard alerts into local SQLite (`sqflite` on Android/iOS, `sqflite_common_ffi` on Windows) via `/api/sync/catalog` and `/api/alerts`.
- **Two-Step First-Run Onboarding & Google OAuth (PKCE S256) Auth Gate**: Dedicated `OnboardingScreen` and `AuthService` requiring Step 1 server verification (`VERIFY SERVER`) followed by Step 2 Google/Gmail OAuth through the backend `/auth/mobile` bridge with PKCE (`S256`), state verification, HTTPS App Link / `regionalerts://auth/callback` return handling, automatic Firebase ID token refresh, or the expandable `Sign in with Admin Key or Token` fallback.
- **Unified 4-Screen Settings**: Tabbed `SettingsScreen` organizing **Alerts** (4-level alert profiles, Quiet Hours with explicit IANA timezone selector, and All-Clear configuration), **Contacts** (`ContactMethodsScreen`), **Feeds** (`AdminFeedsScreen`, admin), and **Dispatch** (`AdminDispatchersScreen`, admin).
- **Dry-Run Alert Check**: Interactive `DryRunCheckSheet` (`POST /api/me/alerts/check`) allowing operators to simulate whether a hazard event would notify immediately or be suppressed/bypassed during Quiet Hours.
- **Granular 4-Level Alert Profiles**: Customizable `critical`, `urgent`, `standard`, and `subtle` alert levels (plus `off`) (`AlertTiersScreen`, `AlertProfileService`) synced through `SettingsStore` and `/api/me/alerts`. Each level configures delivery mode (`Notification` vs `Alarm`), vibration pattern (`none`, `once`, `constant`), silent-mode/volume override, Do Not Disturb (DND) bypass, sound source (bundled WAV, Android system ringtone, or custom audio file), and live **Test Tier** preview.
- **Per-Category & Per-Event Hazard Routing**: `EventRoutingScreen` maps hazard categories and individual NWS/multi-hazard event types to specific alert tiers with search, tier filters, and category-default inheritance.
- **Full-Screen Emergency Alarm Overlay**: High-contrast `AlarmOverlayScreen` for Alarm-mode tiers featuring instant silence/dismiss controls (`_silenceAndClose`) and one-tap silence-and-handoff to full Alert Details (`_silenceAndOpenDetails`) and SitRep copy.
- **Native Android Alarm & DND Override / iOS Critical Alerts Bridge**: `NativeAlarmBridge` (`com.regionalerts.missioncontrol/alarm` MethodChannel) provides Android `STREAM_ALARM` audio, WakeLock, vibration, NotificationChannel `setBypassDnd(true)`, and native system ringtone picker, plus iOS Critical Alerts and `AVAudioSession` mute-switch override in `ios/Runner/AppDelegate.swift`.
- **Eight Bundled Offline WAV Tones & Custom Sound Pickers**: Ships 8 offline `.wav` alert tones in `assets/audio/` (with matching Android copies in `android/app/src/main/res/raw/` and iOS copies in `ios/Runner/Sounds/`), plus Android native ringtone picking and cross-platform custom audio file picking (`file_picker`). See [`assets/audio/README.md`](assets/audio/README.md).
- **End-to-End FCM v1 Push Registration**: Background isolate push wakeup and compact payload rehydration (`aid`, `ev`, `facs`, `exp`) via `PushService` with automatic device token registration (`POST /api/devices/register`) and consolidated device/account sync controls in `AccountSyncCard`.
- **Facility Roster, Mobile Facility CRUD & Live Status**: Dedicated `FacilityListScreen` showing all synced facilities with real-time threat/nominal/unverified indicators, search, tap-to-inspect active hazard details (`FacilityDetailSheet`), and mobile facility CRUD (`LocationFormSheet`) for creating, editing, and deleting monitored locations.
- **7-Day Notification Delivery History**: Persistent 7-day notification delivery history (`ApiService.fetchNotificationHistory`) accessible via the Delivery History toggle in `ActiveAlertsListScreen`.
- **Typed Sync Status & Offline/Stale Fallback Indicators**: `AlertFetchResult` and `AlertSyncStatusBanner` distinguish live telemetry, cached offline fallback (with last-synced timestamp), authentication errors, and server/network failures, with inline Retry and Settings actions.
- **In-App OTA APK Self-Updater (Android-only)**: `UpdateService` polls `GET /api/mobile/version`, streams APK downloads with progress reporting, and invokes the Android `FileProvider` package installer.
- **Copy Situation Report (SitRep)**: One-tap clipboard formatting of active hazard summaries and impacted facilities in `AlertDetailScreen`, ready for Slack, Microsoft Teams, or SMS dispatch.

---

## 📱 Platform Support Matrix

| Platform | Tier | Runtime / Storage | Push & Alarm Capabilities | Explicit Limitations |
| --- | --- | --- | --- | --- |
| **Android** (API 21+) | **Primary** | Native Android, `sqflite` persistent SQLite | Full FCM v1 background push, native `STREAM_ALARM`, DND bypass channels, system ringtone picker, full-screen alarm overlay, OTA APK self-updater | Requires local `google-services.json` (gitignored; copy from `google-services.example.json` or inject via `ANDROID_GOOGLE_SERVICES_JSON_BASE64` in CI) for FCM and `release.keystore` for release signing (see below). |
| **iOS** (iOS 15.0+) | **Secondary** | Native iOS (`ios/Runner.xcodeproj`), `sqflite` persistent SQLite | FCM v1 push, iOS Critical Alerts & `AVAudioSession` mute-switch override (`ios/Runner/AppDelegate.swift`), bundled WAV sounds (`ios/Runner/Sounds/`) | **No OTA APK install**, **no Android DND channels or Android system ringtone picker**. Requires macOS + Xcode, Apple Developer signing, Apple Critical Alerts entitlement, and `ios/Runner/GoogleService-Info.plist`. |
| **Windows** (Windows 10/11 x64) | **Secondary** | Win32 CMake runner (`windows/runner/`), `sqflite_common_ffi` persistent SQLite | Local API polling, `flutter_map` ArcGIS basemap, foreground `audioplayers` WAV/custom audio playback, SitRep copy | **No FCM push** (degrades gracefully to local polling via `PushService`), **no native DND/silent override**, **no system ringtone picker**, **no OTA APK install**. |
| **Web** (Chrome, Edge, Safari, Firefox) | **Secondary** | Flutter Web (`web/index.html`, `web/manifest.json`), **ephemeral in-memory session cache** | Local API polling, `flutter_map` ArcGIS basemap, browser `audioplayers` playback, SitRep copy | **No persistent offline SQLite** (`sqflite` and `sqflite_common_ffi` target mobile/desktop runtimes; Web falls back to ephemeral in-memory storage cleared on reload). **No FCM push** (degrades to local polling), **no native DND/silent override**, **no system ringtone picker**, **no OTA APK install**. |

> **Note:** `macos/` and `linux/` platform runners are **not** included or maintained in this repository.

---

## 🗺️ Directory Layout (`client/lib/`)

```text
client/lib/
├── design_tokens.g.dart  # Generated cross-platform design tokens (do not edit; generated by scripts/generate-tokens.mjs)
├── main.dart             # App entrypoint (bootstrapApp, shouldShowOnboardingOnStartup, MainNavigationShell, deep-link routing)
├── theme.dart            # Mission Control Dual Theme (Calibrated Dark & Daylight Field Light) Material 3 color palettes and typography tokens
├── models/               # Immutable domain models (alert, alert_fetch_result, alert_tier, catalog, facility, feed_status, group, monitoring_readiness, notification_history, tropical_system, unified_settings)
├── screens/              # Views (admin_dispatchers, admin_feeds, alarm_overlay, alert_detail, alert_tiers, contact_methods, event_routing, facility_list, map, onboarding, settings)
├── services/             # State, storage & bridges (alert_profile_service.dart, alert_store.dart, api_service.dart, auth_service.dart, database_service.dart, facility_store.dart, json_compute_workers.dart, native_alarm_bridge.dart, notification_service.dart, push_service.dart, secure_token_storage.dart, settings_store.dart, theme_controller.dart, update_service.dart) and `map_layers/` (map_layer_controller.dart, map_layer_http.dart, map_layer_models.dart, map_layer_sources.dart, radar_player.dart, storm_items.dart)
├── utils/                # Shared helper utilities (alert_navigation.dart, facility_clusters.dart, geo_shapes.dart, iana_timezones.dart, notification_formatter.dart, tile_error_tracker.dart, triage_helpers.dart)
└── widgets/              # Reusable UI components (account_sync_card.dart, dry_run_check_sheet.dart, facility_detail_sheet.dart, location_form_sheet.dart, map_item_card.dart, map_layers_panel.dart, map_points_layer.dart, map_storm_layers.dart, monitoring_setup_sheet.dart, radar_bar.dart, radar_layer.dart, stitch_alert_card.dart, stitch_settings_components.dart, sync_status_banner.dart)
```

---

## 🚀 Getting Started

### 1. Prerequisites
Ensure you have the Flutter SDK matching the pinned version in `client/.fvmrc` (used by CI and Android releases via `.github/actions/setup-flutter`; the packages need at least Flutter 3.47). You can use a direct Flutter installation or optionally manage the SDK with FVM (`fvm use`):
```bash
flutter --version
```

### 2. Install Dependencies
```bash
cd client
flutter pub get
```

### 3. Run Locally
- **Android Device / Emulator (Primary)**:
  ```bash
  flutter run -d android
  ```
- **Windows Desktop (Secondary)**:
  ```bash
  flutter run -d windows
  ```
- **Chrome / Web (Secondary)**:
  ```bash
  flutter run -d chrome
  ```
- **iOS Simulator / Device (Secondary — macOS + Xcode required)**:
  ```bash
  flutter run -d ios
  ```

### 4. Build Production Artifacts
- **Android Release APK**:
  ```bash
  flutter build apk --release \
    --build-name="2.125.0" \
    --build-number="3" \
    --dart-define="APP_VERSION=2.125.0" \
    --dart-define="APP_BUILD=3"
  ```
  > **Release Metadata & Tag-Gated CI Releases:** `client/pubspec.yaml` (`version: X.Y.Z+N`) is the source of truth for Android release versions and build numbers. Pass `--build-name`, `--build-number`, `--dart-define=APP_VERSION`, and `--dart-define=APP_BUILD` together so Android package metadata matches the in-app OTA updater (`UpdateService` reads `APP_VERSION` and `APP_BUILD` via `fromEnvironment`, defaulting to `2.0.2` and `3` in `client/lib/services/update_service.dart`, verified by `npm run check:client-version`). Automated GitHub Releases in `.github/workflows/release-android-apk.yml` run **only** on SemVer tags (`vX.Y.Z`, matching `client/pubspec.yaml`; mismatched tags fail fast before building). Manual `workflow_dispatch` runs default to `draft: true` (and `prerelease: false`) so test builds are excluded from `/api/mobile/version` (`releases/latest`) until manually published.
- **Windows Executable**:
  ```bash
  flutter build windows --release
  ```
- **Web Bundle**:
  ```bash
  flutter build web --release
  ```
- **iOS Archive (macOS + Xcode required)**:
  ```bash
  flutter build ipa --release
  ```

---

## Map layers

`lib/services/map_layers/` loads the layers that aren't alerts. `MapLayerController` owns every timer and request, and runs only while the Map tab is open, the app is in front and no page covers the map. Otherwise it stops its timers and cancels requests.

| Layer | Source | Asked again while visible | From zoom |
| :--- | :--- | :--- | :--- |
| Radar | RainViewer, with Iowa State University as the backup | 5 min | any |
| All alerts in view | The National Weather Service's map of watches and warnings (`mapservices.weather.noaa.gov`). A tapped alert's text comes from api.weather.gov | 2 min | 6 |
| Hurricanes and areas where one may form | `tropicalStorms` in the app's normal alert check | with the alerts | any |
| Hurricane model tracks | `GET /api/storms/spaghetti` on FarWarn's server, only while a named storm is active | 30 min | any |
| Past tornado warnings | api.weather.gov | 10 min | any |
| Fire hotspots | Esri's public VIIRS map service | 30 min | any |
| Rivers | USGS Water Data API | 15 min | 7 |
| Buoys | NOAA NDBC | 10 min | any |
| Tides | NOAA CO-OPS, nearest 12 stations | 10 min | 6 |
| Live flights | adsb.fi, then adsb.lol for 5 minutes if it fails (500 requests a day, so once a minute) | 15 s | 7 |

Only the model tracks ask FarWarn's server. Turning them on also turns on the official forecast, which is always the boldest line. Runs older than 12 hours are hidden, and nothing is drawn in their place.

Radar starts as a still picture. Only playing loads the other pictures of the last hour, at most 80 requests a minute (`RadarPlayer`). It stops when the map can't be seen.

A new layer needs a `MapLayerSource`, a `MapLayerId` and a row in `widgets/map_layers_panel.dart`.

## 🧪 Testing

Run the local CI parity checks (`flutter --version`, `flutter pub get`, strict `flutter analyze`, and `flutter test`) from the `client/` directory:
```bash
cd client
flutter --version
flutter pub get
flutter analyze
flutter test
```

`client/test/` currently contains **22 test files**:
- `alarm_overlay_test.dart`: Full-screen alarm overlay briefing card, small-viewport overflow checks, silence/dismiss, and detail handoff.
- `alert_store_and_deep_links_test.dart`: Central alert store freshness, telemetry unification, and deep-link navigation.
- `alert_tier_test.dart`: 4-level alert profile models (`critical`/`urgent`/`standard`/`subtle`/`off`), per-event routing defaults, scoped resets, and slider/filter sync.
- `api_service_transport_test.dart`: Consolidated `ApiService` HTTP transport, client lifecycle non-disposal, facility-write status/error mapping, and timeout/network exception handling.
- `json_compute_workers_test.dart`: Top-level `compute()` catalog/alert JSON workers, pre-serialized SQLite row reuse, deterministic SHA-256 digests, and `AlertStore` O(1) digest equality.
- `location_management_test.dart`: Mobile location management sheet, CRUD flows, and empty-state CTA.
- `map_screen_polygons_test.dart`: GeoJSON `Polygon` / `MultiPolygon` rendering and command map framing.
- `map_layers_test.dart`: Map layers load only while the map can be seen, read saved real replies, keep old data when a source fails, and fit screens from 320 to 1280 px at normal and double text size.
- `map_storms_test.dart`: Hurricane Erin (2025) and its model tracks match the source files exactly, old or missing data is never replaced, shapes cross the date line, all alerts in view, and the radar player.
- `alert_telemetry_parity_test.dart`: Unified alert telemetry parsing, SQLite v4 -> v5 migration, timezone formatting, tornado verification badges, stale-feed caveats, and collapsible Recent All-Clear Resolutions.
- `mobile_triage_upgrade_test.dart`: Mobile alert triage workflows, severity sorting, and quick actions.
- `monitoring_readiness_test.dart`: Unified `MonitoringReadiness` state model/resolver invariants, docked collapsible `MonitoringSetupSheet` on `MapScreen`, cross-tab readiness parity, and onboarding handoff.
- `notification_formatter_test.dart`: Per-hazard monochrome icon resolution, sentence-case normalization, multi-zone consolidation, and expanded `BigText` formatting.
- `notification_history_test.dart`: Persistent 7-day notification delivery history models, `ApiService.fetchNotificationHistory` query/auth handling, and `ActiveAlertsListScreen` Delivery History toggle rendering.
- `onboarding_and_auth_gate_test.dart`: First-run onboarding flow, PKCE OAuth state handling, and auth gate transitions.
- `onboarding_recovery_and_settings_validation_test.dart`: Onboarding recovery paths and connection/settings input validation.
- `performance_caching_culling_test.dart`: `AlertStore.dataRevision` equality tracking, derived alert/facility search index memoization, `MapScreen` polygon caching and viewport marker culling, and `MainNavigationShell` hidden-tab rebuild gating.
- `quiet_hours_timezone_test.dart`: Explicit IANA timezone selector, auto-detect, and Quiet Hours timezone persistence.
- `startup_performance_test.dart`: Parallel local startup ordering, post-frame push/permission deferral, `PushService` concurrency/timeout hardening, and non-blocking cold-launch OAuth handling.
- `sync_status_test.dart`: Live vs. cached offline fallback banners, feed health propagation, and retry states.
- `theme_and_settings_tokens_test.dart`: Design token parity with generated `AppThemeTokens`, dark `TextTheme` completeness, and `SettingsScreen` typography rendering.
- `unified_4screen_settings_test.dart`: Unified 4-Screen Settings models (`QuietHoursConfig`, `AllClearConfig`, `UserContactsSettings`, `SecretStatus`, 11-feed `AlertingFeedSpec`).

---

## 🔐 Firebase & Platform Signing Setup

### Platform Identifiers (Android, iOS, and MethodChannels)
Android and iOS intentionally use different platform identifiers so existing installations, Firebase registrations, and Apple Developer entitlements stay intact:
- **Android `applicationId` & `namespace`**: `com.stripedlens.farwarn` (`client/android/app/build.gradle.kts`). Register Android apps in Firebase Console under `com.stripedlens.farwarn`, download `client/android/app/google-services.json` for this package name, and match `ANDROID_APP_PACKAGE` on the server.
- **iOS `PRODUCT_BUNDLE_IDENTIFIER`**: `com.regionalerts.missioncontrol` (`client/ios/Runner.xcodeproj/project.pbxproj`). Register iOS apps in Firebase Console and Apple Developer Portal under `com.regionalerts.missioncontrol` when downloading `GoogleService-Info.plist`.
- **Native MethodChannels (Android & iOS)**: Both `client/android/app/src/main/kotlin/com/stripedlens/farwarn/MainActivity.kt` and `client/ios/Runner/AppDelegate.swift` intentionally retain the `com.regionalerts.missioncontrol/alarm` and `com.regionalerts.missioncontrol/auth` MethodChannel names to preserve Dart-to-native bridge compatibility.

### Firebase Configuration
- **Android**: `client/android/app/build.gradle.kts` applies the `com.google.gms.google-services` Gradle plugin and requires `client/android/app/google-services.json` (matching `applicationId = "com.stripedlens.farwarn"`). Live credentials are **gitignored** and not committed to the repository:
  - **Local development**: Copy the sanitized template `client/android/app/google-services.example.json` to `client/android/app/google-services.json` and populate it with your Firebase project values (or download `google-services.json` directly from Firebase Console into `client/android/app/google-services.json`).
  - **CI / GitHub Actions**: `.github/workflows/release-android-apk.yml` base64-decodes the `ANDROID_GOOGLE_SERVICES_JSON_BASE64` repository secret into `client/android/app/google-services.json` and verifies valid JSON before running `flutter build apk --release`.
- **iOS**: Download `GoogleService-Info.plist` for `PRODUCT_BUNDLE_IDENTIFIER` (`com.regionalerts.missioncontrol`) from Firebase Console and add it to `client/ios/Runner/` in Xcode (`client/ios/Runner.xcodeproj`). Enable **Push Notifications**, **Background Modes** (`Background fetch`, `Remote notifications`), and the **Critical Alerts** entitlement in Apple Developer Portal / Xcode Signing & Capabilities.
- **Windows & Web**: Do not require native Firebase config files; `PushService` automatically detects desktop/Web targets (`kIsWeb || (!Platform.isAndroid && !Platform.isIOS)`) and degrades gracefully to local polling.

### Android Release Signing (`release.keystore`)
`client/android/app/build.gradle.kts` strictly enforces release signing and **does not** fall back to default credentials or debug signing:
- **Required for release builds (`flutter build apk --release`, `assembleRelease`, `bundleRelease`)**: Release builds fail unless `client/android/release.keystore` exists (and is non-empty) **and** all three environment variables are set:
  - `ANDROID_KEYSTORE_PASSWORD`
  - `ANDROID_KEY_ALIAS`
  - `ANDROID_KEY_PASSWORD`
- **Required GitHub Actions secrets (`.github/workflows/release-android-apk.yml`)**: Configure all five repository secrets under **Settings > Secrets and variables > Actions**:
  1. `ANDROID_KEYSTORE_BASE64` — Base64-encoded contents of `client/android/release.keystore` (for example: `base64 -w0 release.keystore` on Linux or `base64 -i release.keystore | tr -d '\n'` on macOS).
  2. `ANDROID_KEYSTORE_PASSWORD` — Keystore password matching `ANDROID_KEYSTORE_BASE64`.
  3. `ANDROID_KEY_ALIAS` — Signing key alias inside the keystore.
  4. `ANDROID_KEY_PASSWORD` — Signing key password for `ANDROID_KEY_ALIAS`.
  5. `ANDROID_GOOGLE_SERVICES_JSON_BASE64` — Base64-encoded contents of `client/android/app/google-services.json` (for example: `base64 -w0 client/android/app/google-services.json` on Linux or `base64 -i client/android/app/google-services.json | tr -d '\n'` on macOS).
  The release workflow runs `flutter pub get`, `flutter analyze`, and `flutter test` in an isolated secret-free `verify` job before the downstream `build-and-sign` job checks that all five secrets are populated, decodes `client/android/app/google-services.json` and `client/android/release.keystore` with `0600` permissions, runs staged keystore validation (base64 decode, keystore format, store password, key alias, and private key decryption with `ANDROID_KEY_PASSWORD`), builds and verifies the signed APK, and removes both secret files in an `if: always()` cleanup step.
- **Verify keystore secrets locally before updating GitHub Actions**: Export `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, and `ANDROID_KEY_PASSWORD` in your shell and run the same staged checks used by `.github/workflows/release-android-apk.yml`:
  ```bash
  # 1. Verify keystore format (JKS/PKCS12) and ANDROID_KEYSTORE_PASSWORD
  keytool -list \
    -keystore client/android/release.keystore \
    -storepass:env ANDROID_KEYSTORE_PASSWORD

  # 2. Verify ANDROID_KEY_ALIAS exists in the keystore
  keytool -list \
    -keystore client/android/release.keystore \
    -storepass:env ANDROID_KEYSTORE_PASSWORD \
    -alias "$ANDROID_KEY_ALIAS"

  # 3. Verify ANDROID_KEY_ALIAS is a private key entry and ANDROID_KEY_PASSWORD decrypts it (Java 17+)
  cat <<'EOF' > /tmp/VerifyKeystore.java
  import java.io.File;
  import java.security.Key;
  import java.security.KeyStore;
  import java.security.PrivateKey;
  public class VerifyKeystore {
    public static void main(String[] args) throws Exception {
      KeyStore ks = KeyStore.getInstance(
        new File(args[0]),
        System.getenv("ANDROID_KEYSTORE_PASSWORD").toCharArray()
      );
      String alias = System.getenv("ANDROID_KEY_ALIAS");
      if (!ks.containsAlias(alias) || !ks.isKeyEntry(alias)) {
        throw new IllegalStateException("ANDROID_KEY_ALIAS is missing or not a private key entry");
      }
      Key key = ks.getKey(alias, System.getenv("ANDROID_KEY_PASSWORD").toCharArray());
      if (!(key instanceof PrivateKey)) {
        throw new IllegalStateException("Recovered key is not a PrivateKey");
      }
      System.out.println("Validated Android release keystore (type=" + ks.getType() + "): private key unlocked.");
    }
  }
  EOF
  java /tmp/VerifyKeystore.java client/android/release.keystore && rm -f /tmp/VerifyKeystore.java
  ```
- **Keystore rotation / lost credentials**: If the credentials for an existing `ANDROID_KEYSTORE_BASE64` are lost, generate a new release keystore and update all four keystore GitHub Actions secrets together (`ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, and `ANDROID_KEY_PASSWORD`), then update `ANDROID_APP_SHA256_FINGERPRINTS` on the server for Android App Links. Note that devices with an existing APK signed by the previous key will require a fresh install.
- **Local unsigned / debug testing**: For local development without `release.keystore`, use `flutter run -d android` or `flutter build apk --debug`.

### Android App Links (HTTPS OAuth Callback)
Android registers an `android:autoVerify="true"` HTTPS App Link in `client/android/app/src/main/AndroidManifest.xml` for `https://${appLinkHost}/auth/mobile/callback` so Google OAuth sign-in returns directly to the app without an app chooser prompt. To enable verified App Links against your self-hosted backend:

1. **Extract the release keystore SHA-256 fingerprint** using `keytool`:
   ```bash
   keytool -list -v \
     -keystore client/android/release.keystore \
     -alias "$ANDROID_KEY_ALIAS" \
     -storepass:env ANDROID_KEYSTORE_PASSWORD
   ```
   Copy the colon-separated `SHA256:` value (for example, `AA:BB:CC:...`). If you distribute builds signed by multiple certificates (such as a local release key and Google Play App Signing), collect each SHA-256 fingerprint.
2. **Configure server environment variables**:
   Set the Digital Asset Links variables in `server/wrangler.toml` (`[vars]`) for Cloudflare Workers or `.env` for standalone Node.js / Docker:
   ```dotenv
   ANDROID_APP_PACKAGE=com.stripedlens.farwarn
   ANDROID_APP_SHA256_FINGERPRINTS=AA:BB:CC:...
   ```
   - `ANDROID_APP_PACKAGE` defaults to `com.stripedlens.farwarn` in `server/src/index.js`.
   - `ANDROID_APP_SHA256_FINGERPRINTS` accepts one or more comma-separated colon-delimited SHA-256 certificate fingerprints.
3. **Pass `APP_LINK_HOST` at Android build time**:
   `client/android/app/build.gradle.kts` reads `APP_LINK_HOST` from the Gradle property (`-PAPP_LINK_HOST`) or environment variable (`APP_LINK_HOST`), defaulting to `alerts.example.org`. Pass your backend host alongside `DEFAULT_API_URL` when building:
   ```bash
   APP_LINK_HOST="alerts.yourdomain.com" flutter build apk --release \
     --dart-define="DEFAULT_API_URL=https://alerts.yourdomain.com"
   ```
   (Alternatively, pass `-PAPP_LINK_HOST=alerts.yourdomain.com` directly to Gradle.)
4. **Verify `/.well-known/assetlinks.json` live**:
   Deploy or restart the server, then confirm the endpoint returns HTTP `200` with `application/json`, `delegate_permission/common.handle_all_urls`, `namespace: "android_app"`, your `package_name`, and non-empty `sha256_cert_fingerprints`:
   ```bash
   curl -fsS https://alerts.yourdomain.com/.well-known/assetlinks.json
   ```
   On a connected Android 12+ device with the signed APK installed, you can also inspect domain verification status with:
   ```bash
   adb shell pm get-app-links com.stripedlens.farwarn
   ```

---

## ⚙️ Configuration & First-Time Setup

- **Default Backend URL**: `ApiService.defaultApiUrl` defaults to **`https://alerts.example.org`** (configurable at build time via `--dart-define=DEFAULT_API_URL=https://your-host` and Android App Links via `-PAPP_LINK_HOST=your-host` / `APP_LINK_HOST`) until overridden in Onboarding or Settings.
- **First-Run Onboarding**:
  1. Launch the app; `shouldShowOnboardingOnStartup()` (`client/lib/main.dart`) skips `OnboardingScreen` if **any** of three bypass conditions is already satisfied: a signed-in user (`AuthService.instance.currentUser != null`), a saved auth token (`ApiService.getAuthToken()`), or cached facilities in local SQLite (`DatabaseService.instance.getFacilityCount() > 0`). When none of these exist, `OnboardingScreen` opens automatically.
  2. **Step 1 — Verify Server**: Enter your backend URL (e.g., Cloudflare Worker `https://your-worker.workers.dev`, or local dev server `http://10.0.2.2:8787` on Android emulator / `http://localhost:8787` on Windows/Web) and tap **`VERIFY SERVER`** (transitions to **`SERVER VERIFIED`** once reachable).
  3. **Step 2 — Sign In**: Authenticate with **Google** (PKCE S256 OAuth flow via `/auth/mobile`), or expand **`Sign in with Admin Key or Token`** to enter a Master Admin API Key (`X-Admin-Key`) or Firebase JWT (`Authorization: Bearer ...`).
  4. **Initial Facility Setup (`MonitoringSetupSheet` & `MonitoringReadiness`)**: Once in the app, the unified 7-state `MonitoringReadiness` model (`loading`, `authRequired`, `degraded`, `unauthenticatedEmpty`, `noFacilities`, `activeHazards`, `allClear`) drives readiness status across Map, Facilities, and Alerts. When zero facilities are monitored, use the docked, collapsible **`MonitoringSetupSheet`** on `MapScreen` to add a location, sync your facility catalog, or sign in—or manage connection settings and tap **Sync now** in **Settings > Account & Sync** to populate the local facility catalog, sync your 4-level alert profile, and register your mobile FCM token.
