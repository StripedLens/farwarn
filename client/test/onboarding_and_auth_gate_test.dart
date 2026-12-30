// client/test/onboarding_and_auth_gate_test.dart
// Unit and widget tests for first-run onboarding, auth gate, OAuth error feedback,
// MapScreen facility camera framing, FacilityListScreen empty state, and SettingsScreen layout.

// ignore: deprecated_member_use
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_map/flutter_map.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:region_alerts_client/main.dart';
import 'package:region_alerts_client/models/alert.dart';
import 'package:region_alerts_client/models/catalog.dart';
import 'package:region_alerts_client/models/facility.dart';
import 'package:region_alerts_client/screens/facility_list_screen.dart';
import 'package:region_alerts_client/screens/map_screen.dart';
import 'package:region_alerts_client/screens/onboarding_screen.dart';
import 'package:region_alerts_client/screens/settings_screen.dart';
import 'package:region_alerts_client/services/api_service.dart';
import 'package:region_alerts_client/services/auth_service.dart';
import 'package:region_alerts_client/services/database_service.dart';
import 'package:region_alerts_client/theme.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:sqflite_common_ffi/sqflite_ffi.dart';

// 1x1 transparent PNG for offline TileLayer rendering in widget tests.
final Uint8List _transparentPng = Uint8List.fromList(<int>[
  0x89,
  0x50,
  0x4E,
  0x47,
  0x0D,
  0x0A,
  0x1A,
  0x0A,
  0x00,
  0x00,
  0x00,
  0x0D,
  0x49,
  0x48,
  0x44,
  0x52,
  0x00,
  0x00,
  0x00,
  0x01,
  0x00,
  0x00,
  0x00,
  0x01,
  0x08,
  0x06,
  0x00,
  0x00,
  0x00,
  0x1F,
  0x15,
  0xC4,
  0x89,
  0x00,
  0x00,
  0x00,
  0x0A,
  0x49,
  0x44,
  0x41,
  0x54,
  0x78,
  0x9C,
  0x63,
  0x00,
  0x01,
  0x00,
  0x00,
  0x05,
  0x00,
  0x01,
  0x0D,
  0x0A,
  0x2D,
  0xB4,
  0x00,
  0x00,
  0x00,
  0x00,
  0x49,
  0x45,
  0x4E,
  0x44,
  0xAE,
  0x42,
  0x60,
  0x82,
]);

class _MemoryTileProvider extends TileProvider {
  @override
  ImageProvider getImage(TileCoordinates coordinates, TileLayer options) {
    return MemoryImage(_transparentPng);
  }
}

Facility _makeFacility({
  required String id,
  required String name,
  required double lat,
  required double lon,
  String state = 'CA',
}) {
  return Facility(
    id: id,
    name: name,
    lat: lat,
    lon: lon,
    state: state,
  );
}

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  late Database testDb;

  setUpAll(() async {
    // Mock audioplayers platform channels used by NotificationService singleton
    TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger
        .setMockMethodCallHandler(
            const MethodChannel('xyz.luan/audioplayers.global'),
            (call) async => null);
    TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger
        .setMockMethodCallHandler(const MethodChannel('xyz.luan/audioplayers'),
            (call) async {
      if (call.method == 'create' && call.arguments is Map) {
        final playerId = (call.arguments as Map)['playerId']?.toString();
        if (playerId != null) {
          TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger
              .setMockMethodCallHandler(
                  MethodChannel('xyz.luan/audioplayers/events/$playerId'),
                  (c) async => null);
        }
      }
      return null;
    });

    sqfliteFfiInit();
    testDb =
        await databaseFactoryFfiNoIsolate.openDatabase(inMemoryDatabasePath);
    await DatabaseService.instance.setDatabaseForTesting(testDb);
  });

  setUp(() async {
    SharedPreferences.setMockInitialValues({});
    FlutterSecureStorage.setMockInitialValues({});
    AuthService.instance.userNotifier.value = null;
    AuthService.instance.clearMessage();
    AuthService.instance.isSyncingNotifier.value = false;
    await testDb.delete('facilities');
    await testDb.delete('facility_groups');
    await testDb.delete('cached_alerts');
    await testDb.delete('sync_meta');
  });

  tearDownAll(() async {
    await DatabaseService.instance.setDatabaseForTesting(null);
    await testDb.close();
  });

  group('Startup gate & AuthService', () {
    test('shouldShowOnboardingOnStartup returns true on clean install',
        () async {
      expect(await shouldShowOnboardingOnStartup(), isTrue);
    });

    test(
        'shouldShowOnboardingOnStartup returns false when auth token is saved even with zero facilities cached',
        () async {
      await ApiService.setAuthToken('admin-secret-token');
      expect(await shouldShowOnboardingOnStartup(), isFalse);
    });

    test(
        'shouldShowOnboardingOnStartup returns false offline when cached facilities exist',
        () async {
      await DatabaseService.instance.saveCatalog(
        MissionCatalog(
          version: 1,
          timestamp: '2026-12-19T20:00:00Z',
          facilities: [
            _makeFacility(
                id: 'f1',
                name: 'Denver HQ',
                lat: 39.7392,
                lon: -104.9903,
                state: 'CO')
          ],
          groups: const [],
        ),
      );
      expect(await shouldShowOnboardingOnStartup(), isFalse);
    });

    test('signOut clears cached alerts and increments signedOutRevision',
        () async {
      await DatabaseService.instance.saveAlerts([
        HazardAlert(
          id: 'a1',
          event: 'Tornado Warning',
          severity: 'Extreme',
          effective: DateTime.now(),
          expires: DateTime.now().add(const Duration(hours: 1)),
        ),
      ]);
      expect((await DatabaseService.instance.getCachedAlerts()).length, 1);

      final beforeRev = AuthService.instance.signedOutRevision.value;
      await AuthService.instance.signOut();

      expect(await DatabaseService.instance.getCachedAlerts(), isEmpty);
      expect(AuthService.instance.signedOutRevision.value, beforeRev + 1);
      expect(AuthService.instance.currentUser, isNull);
    });

    test(
        'handleCallbackUri with missing authorization code sets actionable error on authMessageNotifier',
        () async {
      final ok = await AuthService.instance.handleCallbackUri(
        '${ApiService.defaultApiUrl}/auth/mobile/callback?code=',
      );
      expect(ok, isFalse);
      expect(
        AuthService.instance.authMessageNotifier.value,
        'Google Sign-In did not return a valid authorization code. Please try again.',
      );
      expect(
          AuthService.isErrorMessage(
              AuthService.instance.authMessageNotifier.value),
          isTrue);
    });

    testWidgets('RegionAlertsApp opens OnboardingScreen on clean install',
        (tester) async {
      await tester
          .pumpWidget(const RegionAlertsApp(initialShowOnboarding: true));
      await tester.pumpAndSettle();

      expect(find.byType(OnboardingScreen), findsOneWidget);
      expect(find.text('Server Address'), findsOneWidget);
      expect(find.text('VERIFY SERVER'), findsOneWidget);
      expect(find.text('Verify your server address above to unlock sign-in.'),
          findsOneWidget);
      expect(find.byType(MainNavigationShell), findsNothing);
    });

    testWidgets(
        'RegionAlertsApp bypasses OnboardingScreen when returning user has session or cache',
        (tester) async {
      await tester
          .pumpWidget(const RegionAlertsApp(initialShowOnboarding: false));
      await tester.runAsync(
          () => Future<void>.delayed(const Duration(milliseconds: 50)));
      await tester.pump(const Duration(seconds: 20));

      expect(find.byType(MainNavigationShell), findsOneWidget);
      expect(find.byType(OnboardingScreen), findsNothing);
    });

    testWidgets('Signing out returns RegionAlertsApp to OnboardingScreen',
        (tester) async {
      await tester
          .pumpWidget(const RegionAlertsApp(initialShowOnboarding: false));
      await tester.runAsync(
          () => Future<void>.delayed(const Duration(milliseconds: 50)));
      await tester.pump(const Duration(seconds: 20));

      expect(find.byType(MainNavigationShell), findsOneWidget);

      await tester.runAsync(() => AuthService.instance.signOut());
      await tester.pump();
      await tester.pump(const Duration(milliseconds: 300));

      expect(find.byType(OnboardingScreen), findsOneWidget);
    });
  });

  group('OnboardingScreen UI and flows', () {
    testWidgets(
        'Google Sign-In triggers callback and transitions after catalog sync',
        (tester) async {
      bool signInCalled = false;
      bool completed = false;

      await tester.pumpWidget(
        MaterialApp(
          theme: MissionControlTheme.darkTheme,
          home: OnboardingScreen(
            onCompleted: () => completed = true,
            onVerifyServer: (url) async => ServerVerifyResult(
              ok: true,
              normalizedUrl: url,
              host: Uri.parse(url).host,
              googleAuthEnabled: true,
              message: 'Verified ${Uri.parse(url).host}',
            ),
            onSignInWithGoogle: () async {
              signInCalled = true;
              return true;
            },
          ),
        ),
      );
      await tester.pumpAndSettle();

      // Sign-in is locked until server URL is verified
      expect(find.text('SIGN IN WITH TEAM ACCOUNT'), findsNothing);

      await tester.enterText(find.widgetWithText(TextField, 'Server URL'),
          'https://weather.example.com');
      await tester.tap(find.text('VERIFY SERVER'));
      await tester.pumpAndSettle();

      expect(find.text('SERVER VERIFIED'), findsOneWidget);
      await tester.ensureVisible(find.text('SIGN IN WITH TEAM ACCOUNT'));
      await tester.tap(find.text('SIGN IN WITH TEAM ACCOUNT'));
      await tester.pump();
      expect(signInCalled, isTrue);
      expect(completed, isFalse);

      // Simulate catalog sync completing after OAuth callback
      ApiService.catalogRevision.value++;
      await tester.pumpAndSettle();
      expect(completed, isTrue);
    });

    testWidgets(
        'Displays authMessageNotifier error inline with Retry button after server verify',
        (tester) async {
      await tester.pumpWidget(
        MaterialApp(
          theme: MissionControlTheme.darkTheme,
          home: OnboardingScreen(
            onCompleted: () {},
            onVerifyServer: (url) async => ServerVerifyResult(
              ok: true,
              normalizedUrl: url,
              host: Uri.parse(url).host,
              googleAuthEnabled: true,
              message: 'Verified ${Uri.parse(url).host}',
            ),
          ),
        ),
      );
      await tester.pumpAndSettle();

      await tester.enterText(find.widgetWithText(TextField, 'Server URL'),
          'https://weather.example.com');
      await tester.tap(find.text('VERIFY SERVER'));
      await tester.pumpAndSettle();

      // Trigger missing authorization code error on verified App Link callback
      await AuthService.instance.handleCallbackUri(
        'https://weather.example.com/auth/mobile/callback?code=',
      );
      await tester.pumpAndSettle();

      expect(
        find.text(
            'Google Sign-In did not return a valid authorization code. Please try again.'),
        findsOneWidget,
      );
      expect(find.text('Retry'), findsOneWidget);

      await tester.ensureVisible(find.text('Sign in with Admin Key or Token'));
      await tester.tap(find.text('Sign in with Admin Key or Token'));
      await tester.pumpAndSettle();

      expect(find.text('Administrator key or sign-in token'), findsOneWidget);
      expect(find.textContaining('X-Admin-Key'), findsNothing);
      expect(find.textContaining('Bearer Token'), findsNothing);
      expect(find.textContaining('JWT'), findsNothing);
      expect(find.text('Connect & Sync'), findsOneWidget);
    });

    testWidgets(
        'Token login connects and completes onboarding after server verification',
        (tester) async {
      bool completed = false;

      await tester.pumpWidget(
        MaterialApp(
          theme: MissionControlTheme.darkTheme,
          home: OnboardingScreen(
            onCompleted: () => completed = true,
            onVerifyServer: (url) async => ServerVerifyResult(
              ok: true,
              normalizedUrl: url,
              host: Uri.parse(url).host,
              googleAuthEnabled: true,
              message: 'Verified ${Uri.parse(url).host}',
            ),
            onSyncCatalog: () async => true,
          ),
        ),
      );
      await tester.pumpAndSettle();

      expect(find.text('Connect & Sync'), findsNothing);

      await tester.enterText(find.widgetWithText(TextField, 'Server URL'),
          'https://selfhosted.example.com');
      await tester.tap(find.text('VERIFY SERVER'));
      await tester.pumpAndSettle();

      await tester.ensureVisible(find.text('Sign in with Admin Key or Token'));
      await tester.tap(find.text('Sign in with Admin Key or Token'));
      await tester.pumpAndSettle();

      await tester.enterText(
          find.widgetWithText(TextField, 'Administrator key or sign-in token'),
          'my-admin-key');
      await tester.ensureVisible(find.text('Connect & Sync'));
      await tester.tap(find.text('Connect & Sync'));
      await tester.pump();
      await tester.pump(const Duration(seconds: 12));

      expect(completed, isTrue);
      expect(await ApiService.getBaseUrl(), 'https://selfhosted.example.com');
      expect(await ApiService.getAuthToken(), 'my-admin-key');
    });
  });

  group('MainNavigationShell auth feedback', () {
    testWidgets('Shows SnackBar with RETRY action on OAuth error',
        (tester) async {
      await tester.pumpWidget(
        MaterialApp(
          theme: MissionControlTheme.darkTheme,
          home: const MainNavigationShell(),
        ),
      );
      await tester.runAsync(
          () => Future<void>.delayed(const Duration(milliseconds: 50)));
      await tester.pump(const Duration(seconds: 20));

      await AuthService.instance.handleCallbackUri(
        '${ApiService.defaultApiUrl}/auth/mobile/callback',
      );
      await tester.pump();
      await tester.pump(const Duration(milliseconds: 100));

      expect(
        find.text(
            'Google Sign-In did not return a valid authorization code. Please try again.'),
        findsOneWidget,
      );
      expect(find.text('RETRY'), findsOneWidget);

      // Flush SnackBar timer cleanly before test teardown
      await tester.pump(const Duration(seconds: 10));
    });
  });

  group('FacilityListScreen empty state', () {
    testWidgets(
        'Shows Sign In and Sync buttons when unauthenticated with zero cached facilities',
        (tester) async {
      await tester.pumpWidget(
        MaterialApp(
          theme: MissionControlTheme.darkTheme,
          home: const FacilityListScreen(),
        ),
      );
      await tester.runAsync(
          () => Future<void>.delayed(const Duration(milliseconds: 50)));
      await tester.pumpAndSettle();

      expect(find.text('No Facilities Cached'), findsOneWidget);
      expect(find.text('Sign In with Google'), findsOneWidget);
      expect(find.text('Sync Catalog'), findsOneWidget);
      expect(find.textContaining('Go to Settings'), findsNothing);
    });

    testWidgets(
        'Shows Sync Catalog Now button when authenticated with zero cached facilities',
        (tester) async {
      await ApiService.setAuthToken('valid-token');

      await tester.pumpWidget(
        MaterialApp(
          theme: MissionControlTheme.darkTheme,
          home: const FacilityListScreen(),
        ),
      );
      await tester.runAsync(
          () => Future<void>.delayed(const Duration(milliseconds: 50)));
      await tester.pumpAndSettle();

      expect(find.text('No Facilities Cached'), findsOneWidget);
      expect(find.text('Sync Catalog Now'), findsOneWidget);
    });
  });

  group('SettingsScreen layout', () {
    testWidgets(
        'Displays Account & Sync above Alert Tiers and keeps raw API fields collapsed by default',
        (tester) async {
      await tester.pumpWidget(
        MaterialApp(
          theme: MissionControlTheme.darkTheme,
          home: const SettingsScreen(),
        ),
      );
      await tester.runAsync(
          () => Future<void>.delayed(const Duration(milliseconds: 50)));
      await tester.pumpAndSettle();

      final accountY = tester.getTopLeft(find.text('Account & Sync')).dy;
      final alertTiersY =
          tester.getTopLeft(find.text('Alert & Delivery Settings')).dy;

      expect(accountY, lessThan(alertTiersY));
      expect(find.text('Sync now'), findsNothing);

      // Raw API URL and token inputs are collapsed by default
      expect(find.text('API Base URL'), findsNothing);
      expect(find.text('Administrator key or sign-in token'), findsNothing);

      await tester.tap(find.byKey(const Key('account_sync_header')));
      await tester.pumpAndSettle();
      expect(find.text('Sync now'), findsOneWidget);
      expect(find.text('API Base URL'), findsNothing);

      await tester.ensureVisible(find.text('Server settings'));
      await tester.tap(find.text('Server settings'));
      await tester.pumpAndSettle();

      expect(find.text('API Base URL'), findsOneWidget);
      expect(find.text('Administrator key or sign-in token'), findsOneWidget);
    });
  });

  group('MapScreen camera framing', () {
    testWidgets(
        'Moves camera to loaded facilities and does not override manual movement on refresh',
        (tester) async {
      await tester.runAsync(() async {
        await DatabaseService.instance.saveCatalog(
          MissionCatalog(
            version: 1,
            timestamp: '2026-12-19T20:00:00Z',
            facilities: [
              _makeFacility(
                  id: 'den1',
                  name: 'Denver Ops',
                  lat: 39.7392,
                  lon: -104.9903,
                  state: 'CO'),
            ],
            groups: const [],
          ),
        );
      });

      final mapController = MapController();
      await tester.pumpWidget(
        MaterialApp(
          theme: MissionControlTheme.darkTheme,
          home: MapScreen(
            mapController: mapController,
            tileProvider: _MemoryTileProvider(),
          ),
        ),
      );
      await tester.runAsync(
          () => Future<void>.delayed(const Duration(milliseconds: 100)));
      await tester.pump(const Duration(seconds: 12));

      // Should have framed Denver instead of hardcoded South Carolina (33.8361, -81.1637)
      expect(mapController.camera.center.latitude, closeTo(39.7392, 0.01));
      expect(mapController.camera.center.longitude, closeTo(-104.9903, 0.01));

      // Simulate manual operator pan by dragging the map
      await tester.drag(find.byType(FlutterMap), const Offset(120, 80));
      await tester.pump();
      final manualCenter = mapController.camera.center;
      expect(manualCenter.latitude, isNot(closeTo(39.7392, 0.001)));

      // Tap refresh icon (alert refresh) — must NOT override operator's manual camera position
      await tester.tap(find.byTooltip('Refresh Hazard Feeds'));
      await tester.runAsync(
          () => Future<void>.delayed(const Duration(milliseconds: 100)));
      await tester.pump(const Duration(seconds: 12));

      expect(mapController.camera.center.latitude,
          closeTo(manualCenter.latitude, 0.01));
      expect(mapController.camera.center.longitude,
          closeTo(manualCenter.longitude, 0.01));

      // When a new catalog sync completes (catalogRevision increments) after manual pan,
      // preserve the operator's camera framing until they explicitly tap Re-center.
      await tester.runAsync(() async {
        await DatabaseService.instance.saveCatalog(
          MissionCatalog(
            version: 2,
            timestamp: '2026-12-19T20:05:00Z',
            facilities: [
              _makeFacility(
                  id: 'sea1',
                  name: 'Seattle Hub',
                  lat: 47.6062,
                  lon: -122.3321,
                  state: 'WA'),
            ],
            groups: const [],
          ),
        );
      });
      ApiService.catalogRevision.value++;
      await tester.runAsync(
          () => Future<void>.delayed(const Duration(milliseconds: 100)));
      await tester.pump(const Duration(seconds: 12));

      expect(mapController.camera.center.latitude,
          closeTo(manualCenter.latitude, 0.01));
      expect(mapController.camera.center.longitude,
          closeTo(manualCenter.longitude, 0.01));

      // Tapping Re-center explicitly frames the newly synced facility.
      await tester.tap(find.byKey(const Key('map_recenter_button')));
      await tester.pump();
      expect(mapController.camera.center.latitude, closeTo(47.6062, 0.01));
      expect(mapController.camera.center.longitude, closeTo(-122.3321, 0.01));
    });
  });
}
