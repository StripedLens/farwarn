// client/test/onboarding_recovery_and_settings_validation_test.dart
// Unit and widget tests covering onboarding sync-failure recovery, shared URL validation,
// SettingsScreen confirmation/busy states/validation/version parity, and UpdateService errors.

import 'dart:async';
import 'dart:io';
// ignore: deprecated_member_use
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:region_alerts_client/main.dart';
import 'package:region_alerts_client/models/catalog.dart';
import 'package:region_alerts_client/models/facility.dart';
import 'package:region_alerts_client/screens/onboarding_screen.dart';
import 'package:region_alerts_client/screens/settings_screen.dart';
import 'package:region_alerts_client/services/api_service.dart';
import 'package:region_alerts_client/services/auth_service.dart';
import 'package:region_alerts_client/services/database_service.dart';
import 'package:region_alerts_client/services/secure_token_storage.dart';
import 'package:region_alerts_client/services/update_service.dart';
import 'package:region_alerts_client/theme.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:sqflite_common_ffi/sqflite_ffi.dart';

class _CorruptedReadSecureStorage extends FlutterSecureStorage {
  final List<String> deletedKeys = [];

  _CorruptedReadSecureStorage();

  @override
  Future<String?> read({
    required String key,
    IOSOptions? iOptions,
    AndroidOptions? aOptions,
    LinuxOptions? lOptions,
    WebOptions? webOptions,
    MacOsOptions? mOptions,
    WindowsOptions? wOptions,
  }) async {
    throw PlatformException(
        code: 'BadPaddingException', message: 'Keystore reset');
  }

  @override
  Future<void> delete({
    required String key,
    IOSOptions? iOptions,
    AndroidOptions? aOptions,
    LinuxOptions? lOptions,
    WebOptions? webOptions,
    MacOsOptions? mOptions,
    WindowsOptions? wOptions,
  }) async {
    deletedKeys.add(key);
  }
}

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  late Database testDb;

  setUpAll(() async {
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
    SecureTokenStorage.instance.setStorageForTesting(null);
    AuthService.instance.userNotifier.value = null;
    AuthService.instance.clearMessage();
    AuthService.instance.isSyncingNotifier.value = false;
    UpdateService.instance.availableUpdate.value = null;
    UpdateService.instance.downloadProgress.value = null;
    UpdateService.instance.statusMessage.value = '';
    await testDb.delete('facilities');
    await testDb.delete('facility_groups');
    await testDb.delete('cached_alerts');
    await testDb.delete('sync_meta');
  });

  tearDownAll(() async {
    await DatabaseService.instance.setDatabaseForTesting(null);
    await testDb.close();
  });

  group('Startup gate with saved user and facility count', () {
    test(
        'bypasses onboarding when user is saved even when zero facilities are cached',
        () async {
      AuthService.instance.userNotifier.value = const AuthUserProfile(
        email: 'operator@regionalerts.org',
        name: 'Operator',
        role: 'operator',
      );
      expect(await shouldShowOnboardingOnStartup(), isFalse);
    });

    test('bypasses onboarding once at least one facility is cached', () async {
      AuthService.instance.userNotifier.value = const AuthUserProfile(
        email: 'operator@regionalerts.org',
        name: 'Operator',
        role: 'operator',
      );
      await DatabaseService.instance.saveCatalog(
        const MissionCatalog(
          version: 1,
          timestamp: '2026-12-22T12:00:00Z',
          facilities: [
            Facility(
              id: 'hq-1',
              name: 'Denver HQ',
              lat: 39.7392,
              lon: -104.9903,
              state: 'CO',
            ),
          ],
          groups: [],
        ),
      );
      expect(await shouldShowOnboardingOnStartup(), isFalse);
    });
  });

  group('ApiService URL validation and normalization', () {
    test(
        'validates https and loopback http URLs and rejects remote http and malformed values',
        () {
      expect(
          ApiService.validateBaseUrl('https://api.regionalerts.org'), isNull);
      expect(ApiService.validateBaseUrl('https://192.168.1.10:8787'), isNull);
      expect(ApiService.validateBaseUrl('http://localhost:8787/'), isNull);
      expect(ApiService.validateBaseUrl('http://127.0.0.1:8787'), isNull);
      expect(ApiService.validateBaseUrl('http://[::1]:8787'), isNull);
      expect(ApiService.validateBaseUrl('http://LOCALHOST:8787'), isNull);
      expect(ApiService.validateBaseUrl('   ', allowEmpty: true), isNull);
      expect(ApiService.validateBaseUrl('   ', allowEmpty: false), isNotNull);
      expect(ApiService.validateBaseUrl('http://example.com'),
          ApiService.invalidUrlMessage);
      expect(ApiService.validateBaseUrl('http://api.regionalerts.org:8787'),
          ApiService.invalidUrlMessage);
      expect(ApiService.validateBaseUrl('http://192.168.1.10:8787'),
          ApiService.invalidUrlMessage);
      expect(ApiService.validateBaseUrl('http://localhost.evil.com'),
          ApiService.invalidUrlMessage);
      expect(ApiService.validateBaseUrl('http://127.0.0.1.evil.com'),
          ApiService.invalidUrlMessage);
      expect(ApiService.validateBaseUrl('not-a-url'), isNotNull);
      expect(ApiService.validateBaseUrl('ftp://example.com'), isNotNull);
      expect(ApiService.validateBaseUrl('https://'), isNotNull);
      expect(ApiService.validateBaseUrl('http://bad host'), isNotNull);
    });

    test(
        'setBaseUrl normalizes valid URLs, removes key on blank, and rejects remote http and malformed URLs',
        () async {
      await ApiService.setBaseUrl('  https://custom.example.com///  ');
      expect(await ApiService.getBaseUrl(), 'https://custom.example.com');

      await expectLater(
        () => ApiService.setBaseUrl('http://remote.example.com'),
        throwsA(isA<FormatException>()),
      );
      expect(await ApiService.getBaseUrl(), 'https://custom.example.com');

      await expectLater(
        () => ApiService.setBaseUrl('not-a-url'),
        throwsA(isA<FormatException>()),
      );
      expect(await ApiService.getBaseUrl(), 'https://custom.example.com');

      await ApiService.setBaseUrl('   ');
      final prefs = await SharedPreferences.getInstance();
      expect(prefs.containsKey(ApiService.prefUrlKey), isFalse);
      expect(await ApiService.getBaseUrl(), ApiService.defaultApiUrl);
    });
  });

  group('SecureTokenStorage migration, cleanup, and error recovery', () {
    test(
        'migrates legacy SharedPreferences auth token into secure storage and removes plaintext key',
        () async {
      SharedPreferences.setMockInitialValues({
        ApiService.prefTokenKey: 'legacy-auth-token-123',
      });

      final token = await ApiService.getAuthToken();
      expect(token, 'legacy-auth-token-123');

      final prefs = await SharedPreferences.getInstance();
      expect(prefs.containsKey(ApiService.prefTokenKey), isFalse);
      expect(
          await const FlutterSecureStorage().read(key: ApiService.prefTokenKey),
          'legacy-auth-token-123');

      // Subsequent reads continue serving the migrated token from secure storage.
      expect(await ApiService.getAuthToken(), 'legacy-auth-token-123');
    });

    test(
        'migrates legacy PKCE verifier/state and stores exchanged tokens only in secure storage',
        () async {
      SharedPreferences.setMockInitialValues({
        'pref_oauth_pkce_verifier': 'legacy-pkce-verifier',
        'pref_oauth_state': 'legacy-pkce-state',
      });
      ApiService.syncCatalogOverride = () async => true;
      addTearDown(() => ApiService.syncCatalogOverride = null);

      final client = MockClient((req) async {
        expect(req.url.path, '/api/auth/mobile/exchange');
        return http.Response(
          '{"token":"new-id-token","refreshToken":"new-refresh-token","email":"ops@example.org","name":"Ops","role":"admin"}',
          200,
        );
      });

      final ok = await AuthService.instance.handleCallbackUri(
        '${ApiService.defaultApiUrl}/auth/mobile/callback?code=auth-code&state=legacy-pkce-state',
        httpClient: client,
      );
      expect(ok, isTrue);

      final prefs = await SharedPreferences.getInstance();
      expect(prefs.containsKey(ApiService.prefTokenKey), isFalse);
      expect(prefs.containsKey('pref_fb_refresh_token'), isFalse);
      expect(prefs.containsKey('pref_oauth_pkce_verifier'), isFalse);
      expect(prefs.containsKey('pref_oauth_state'), isFalse);

      const secureStorage = FlutterSecureStorage();
      expect(await secureStorage.read(key: ApiService.prefTokenKey),
          'new-id-token');
      expect(await secureStorage.read(key: 'pref_fb_refresh_token'),
          'new-refresh-token');
      expect(await secureStorage.read(key: 'pref_oauth_pkce_verifier'), isNull);
      expect(await secureStorage.read(key: 'pref_oauth_state'), isNull);
    });

    test(
        'signOut removes credentials from both secure storage and legacy SharedPreferences',
        () async {
      SharedPreferences.setMockInitialValues({
        ApiService.prefTokenKey: 'legacy-token',
        'pref_fb_refresh_token': 'legacy-refresh',
        'pref_oauth_pkce_verifier': 'legacy-verifier',
        'pref_oauth_state': 'legacy-state',
      });
      FlutterSecureStorage.setMockInitialValues({
        ApiService.prefTokenKey: 'secure-token',
        'pref_fb_refresh_token': 'secure-refresh',
        'pref_oauth_pkce_verifier': 'secure-verifier',
        'pref_oauth_state': 'secure-state',
      });

      await AuthService.instance.signOut();

      final prefs = await SharedPreferences.getInstance();
      expect(prefs.containsKey(ApiService.prefTokenKey), isFalse);
      expect(prefs.containsKey('pref_fb_refresh_token'), isFalse);
      expect(prefs.containsKey('pref_oauth_pkce_verifier'), isFalse);
      expect(prefs.containsKey('pref_oauth_state'), isFalse);

      const secureStorage = FlutterSecureStorage();
      expect(await secureStorage.read(key: ApiService.prefTokenKey), isNull);
      expect(await secureStorage.read(key: 'pref_fb_refresh_token'), isNull);
      expect(await secureStorage.read(key: 'pref_oauth_pkce_verifier'), isNull);
      expect(await secureStorage.read(key: 'pref_oauth_state'), isNull);
    });

    test(
        'clears corrupted secure storage entry and returns empty token on keystore reset error',
        () async {
      final corruptedStorage = _CorruptedReadSecureStorage();
      SecureTokenStorage.instance.setStorageForTesting(corruptedStorage);
      addTearDown(() => SecureTokenStorage.instance.setStorageForTesting(null));

      final token = await ApiService.getAuthToken();
      expect(token, '');
      expect(corruptedStorage.deletedKeys, contains(ApiService.prefTokenKey));
    });
  });

  group('AuthService.signInWithGoogle URL validation', () {
    test(
        'emits invalid URL error instead of browser-launch error for malformed stored URL',
        () async {
      SharedPreferences.setMockInitialValues(
          {ApiService.prefUrlKey: 'not-a-url'});
      final launched = await AuthService.instance.signInWithGoogle();
      expect(launched, isFalse);
      expect(
        AuthService.instance.authMessageNotifier.value,
        'Invalid server URL. ${ApiService.invalidUrlMessage}',
      );
      expect(
          AuthService.isErrorMessage(
              AuthService.instance.authMessageNotifier.value),
          isTrue);
    });
  });

  group('OnboardingScreen recovery and inline URL validation', () {
    testWidgets(
        'shows signed-in email, RETRY CATALOG SYNC, and Sign Out / Switch Account when pending sync',
        (tester) async {
      await ApiService.setBaseUrl('https://weather.example.com');
      AuthService.instance.userNotifier.value = const AuthUserProfile(
        email: 'operator@regionalerts.org',
        name: 'Operator',
        role: 'operator',
      );
      AuthService.instance.authMessageNotifier.value =
          'Signed in as operator@regionalerts.org, but catalog sync failed. Check server settings and retry.';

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

      expect(find.text('Signed in as'), findsOneWidget);
      expect(find.text('operator@regionalerts.org'), findsOneWidget);
      expect(find.textContaining('Zero facilities are currently synced'),
          findsOneWidget);
      expect(find.text('CONTINUE TO WORKSPACE'), findsOneWidget);
      expect(find.text('RETRY CATALOG SYNC'), findsOneWidget);
      expect(find.text('Sign Out / Switch Account'), findsOneWidget);
      expect(find.text('SIGN IN WITH TEAM ACCOUNT'), findsNothing);

      await tester.ensureVisible(find.text('Sign Out / Switch Account'));
      await tester.tap(find.text('Sign Out / Switch Account'));
      await tester.pumpAndSettle();

      expect(AuthService.instance.currentUser, isNull);
      expect(find.text('SIGN IN WITH TEAM ACCOUNT'), findsOneWidget);
      expect(find.text('CONTINUE TO WORKSPACE'), findsNothing);
      expect(find.text('RETRY CATALOG SYNC'), findsNothing);
    });

    testWidgets(
        'CONTINUE TO WORKSPACE completes onboarding without signing out when currentUser is non-null',
        (tester) async {
      bool completed = false;
      await ApiService.setBaseUrl('https://weather.example.com');
      AuthService.instance.userNotifier.value = const AuthUserProfile(
        email: 'operator@regionalerts.org',
        name: 'Operator',
        role: 'operator',
      );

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
          ),
        ),
      );
      await tester.pumpAndSettle();

      expect(find.text('CONTINUE TO WORKSPACE'), findsOneWidget);
      await tester.ensureVisible(find.text('CONTINUE TO WORKSPACE'));
      await tester.tap(find.text('CONTINUE TO WORKSPACE'));
      await tester.pumpAndSettle();

      expect(completed, isTrue);
      expect(
          AuthService.instance.currentUser?.email, 'operator@regionalerts.org');
    });

    testWidgets(
        'blocks malformed URL inline on Verify Server and keeps sign-in locked',
        (tester) async {
      bool verifyCalled = false;

      await tester.pumpWidget(
        MaterialApp(
          theme: MissionControlTheme.darkTheme,
          home: OnboardingScreen(
            onCompleted: () {},
            onVerifyServer: (url) async {
              verifyCalled = true;
              return ServerVerifyResult(
                  ok: true, normalizedUrl: url, host: 'example.com');
            },
          ),
        ),
      );
      await tester.pumpAndSettle();

      await tester.enterText(
          find.widgetWithText(TextField, 'Server URL'), 'https://bad host');
      await tester.tap(find.text('VERIFY SERVER'));
      await tester.pumpAndSettle();

      expect(verifyCalled, isFalse);
      expect(find.text(ApiService.invalidUrlMessage), findsWidgets);
      expect(find.text('SIGN IN WITH TEAM ACCOUNT'), findsNothing);
    });

    testWidgets(
        'editing server URL after verification resets verified state and locks sign-in',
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
      expect(find.text('SIGN IN WITH TEAM ACCOUNT'), findsOneWidget);

      await tester.enterText(find.widgetWithText(TextField, 'Server URL'),
          'https://other.example.com');
      await tester.pumpAndSettle();
      expect(find.text('SIGN IN WITH TEAM ACCOUNT'), findsNothing);
      expect(find.text('VERIFY SERVER'), findsOneWidget);
    });
  });

  group(
      'SettingsScreen validation, confirmation, busy states, and version parity',
      () {
    testWidgets(
        'validates URL inline, restores default on blank, sets URL keyboardType, and toggles token visibility',
        (tester) async {
      await ApiService.setBaseUrl('https://custom.regionalerts.org');

      await tester.pumpWidget(
        MaterialApp(
          theme: MissionControlTheme.darkTheme,
          home: const SettingsScreen(),
        ),
      );
      await tester.runAsync(
          () => Future<void>.delayed(const Duration(milliseconds: 50)));
      await tester.pumpAndSettle();

      await tester.tap(find.text('Advanced Server Configuration'));
      await tester.pumpAndSettle();

      final urlFieldFinder = find.widgetWithText(TextField, 'API Base URL');
      final tokenFieldFinder =
          find.widgetWithText(TextField, 'Administrator key or sign-in token');
      expect(tester.widget<TextField>(urlFieldFinder).keyboardType,
          TextInputType.url);
      expect(tester.widget<TextField>(tokenFieldFinder).obscureText, isTrue);

      await tester.ensureVisible(find.byTooltip('Show token'));
      await tester.pumpAndSettle();
      await tester.tap(find.byTooltip('Show token'));
      await tester.pump();
      expect(tester.widget<TextField>(tokenFieldFinder).obscureText, isFalse);

      await tester.enterText(urlFieldFinder, 'not-a-url');
      await tester.drag(find.byType(ListView), const Offset(0, -300));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Save Connection Settings'));
      await tester.pumpAndSettle();

      expect(find.text(ApiService.invalidUrlMessage), findsOneWidget);
      expect(await ApiService.getBaseUrl(), 'https://custom.regionalerts.org');

      await tester.enterText(urlFieldFinder, '   ');
      await tester.pumpAndSettle();
      await tester.tap(find.text('Save Connection Settings'));
      await tester.pumpAndSettle();

      expect(await ApiService.getBaseUrl(), ApiService.defaultApiUrl);
    });

    testWidgets(
        'Sync Mission Catalog Now does not show Settings saved snackbar and reports honest failure status',
        (tester) async {
      await tester.pumpWidget(
        MaterialApp(
          theme: MissionControlTheme.darkTheme,
          home: SettingsScreen(
            onSyncCatalog: () async => false,
            onSyncAlertProfile: () async => false,
            onRegisterPushToken: () async => false,
          ),
        ),
      );
      await tester.runAsync(
          () => Future<void>.delayed(const Duration(milliseconds: 50)));
      await tester.pumpAndSettle();

      await tester.tap(find.text('Sync Mission Catalog Now'));
      await tester.pumpAndSettle();

      expect(find.text('Settings saved successfully!'), findsNothing);
      expect(
        find.text(
            'Catalog sync failed. Check your server URL, network connection, or credentials.'),
        findsOneWidget,
      );
    });

    testWidgets(
        'Sync Mission Catalog Now reports combined warning when profile sync or push registration fails',
        (tester) async {
      await tester.pumpWidget(
        MaterialApp(
          theme: MissionControlTheme.darkTheme,
          home: SettingsScreen(
            onSyncCatalog: () async => true,
            onSyncAlertProfile: () async => false,
            onRegisterPushToken: () async => false,
          ),
        ),
      );
      await tester.runAsync(
          () => Future<void>.delayed(const Duration(milliseconds: 50)));
      await tester.pumpAndSettle();

      await tester.tap(find.text('Sync Mission Catalog Now'));
      await tester.pumpAndSettle();

      expect(
        find.text(
            'Synced 0 facilities, but alert profile sync failed and push token registration failed.'),
        findsOneWidget,
      );
    });

    testWidgets('Sign Out prompts with AlertDialog before signing out',
        (tester) async {
      AuthService.instance.userNotifier.value = const AuthUserProfile(
        email: 'operator@regionalerts.org',
        name: 'Operator',
        role: 'admin',
      );

      await tester.pumpWidget(
        MaterialApp(
          theme: MissionControlTheme.darkTheme,
          home: const SettingsScreen(),
        ),
      );
      await tester.runAsync(
          () => Future<void>.delayed(const Duration(milliseconds: 50)));
      await tester.pumpAndSettle();

      await tester.tap(find.text('Sign Out'));
      await tester.pumpAndSettle();

      expect(find.byType(AlertDialog), findsOneWidget);
      expect(find.text('Sign Out?'), findsOneWidget);

      await tester.tap(find.text('Cancel'));
      await tester.pumpAndSettle();
      expect(AuthService.instance.currentUser, isNotNull);

      await tester.tap(find.text('Sign Out'));
      await tester.pumpAndSettle();
      await tester.tap(find.descendant(
          of: find.byType(AlertDialog), matching: find.text('Sign Out')));
      await tester.pumpAndSettle();

      expect(AuthService.instance.currentUser, isNull);
    });

    testWidgets(
        'Google Sign-In and Test Push buttons show progress and disable while requests run',
        (tester) async {
      final signInCompleter = Completer<bool>();
      final pushCompleter = Completer<Map<String, dynamic>>();
      int pushCallCount = 0;

      await tester.pumpWidget(
        MaterialApp(
          theme: MissionControlTheme.darkTheme,
          home: SettingsScreen(
            onSignInWithGoogle: () => signInCompleter.future,
            onSendTestPush: ({String tier = 'high'}) {
              pushCallCount++;
              return pushCompleter.future;
            },
          ),
        ),
      );
      await tester.runAsync(
          () => Future<void>.delayed(const Duration(milliseconds: 50)));
      await tester.pumpAndSettle();

      // Google Sign-In busy state
      await tester.tap(find.text('SIGN IN WITH GOOGLE / GMAIL'));
      await tester.pump();
      expect(find.text('OPENING SIGN-IN...'), findsOneWidget);
      signInCompleter.complete(true);
      await tester.pumpAndSettle();
      expect(find.text('SIGN IN WITH GOOGLE / GMAIL'), findsOneWidget);

      // Test Push busy state prevents duplicate taps
      await tester.scrollUntilVisible(find.text('Test Push (Urgent)'), 200);
      await tester.pumpAndSettle();
      await tester.tap(find.text('Test Push (Urgent)'));
      await tester.pump();

      expect(find.text('Sending...'), findsOneWidget);
      // Tapping Test Critical Alarm while urgent test is in flight should be ignored
      await tester.tap(find.text('Test Critical Alarm'));
      await tester.pump();
      expect(pushCallCount, 1);

      pushCompleter
          .complete({'success': true, 'delivered': 1, 'totalDevices': 1});
      await tester.pumpAndSettle();
      expect(find.text('Test Push (Urgent)'), findsOneWidget);
    });

    testWidgets(
        'Settings footer displays UpdateService.currentVersion instead of hardcoded v2.0.0',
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

      await tester.scrollUntilVisible(
        find.textContaining(
            'FarWarn Mission Control v${UpdateService.currentVersion}'),
        300,
      );
      await tester.pumpAndSettle();

      expect(
        find.textContaining(
            'FarWarn Mission Control v${UpdateService.currentVersion}'),
        findsOneWidget,
      );
      expect(find.textContaining('v2.0.0'), findsNothing);
    });
  });

  group('UpdateService error reporting', () {
    test('checkForUpdate sets friendly statusMessage on HTTP 404 and 500',
        () async {
      final client404 =
          MockClient((_) async => http.Response('Not Found', 404));
      await UpdateService.instance.checkForUpdate(client: client404);
      expect(UpdateService.instance.statusMessage.value,
          'Update check unavailable (HTTP 404).');

      final client500 =
          MockClient((_) async => http.Response('Internal Server Error', 500));
      await UpdateService.instance.checkForUpdate(client: client500);
      expect(
        UpdateService.instance.statusMessage.value,
        'Update server error (HTTP 500). Please try again later.',
      );
    });

    test(
        'downloadAndInstallUpdate hides raw Dart exceptions from statusMessage',
        () async {
      final failingClient = MockClient((_) async {
        throw const SocketException('Failed host lookup: internal.secret.host');
      });

      final result = await UpdateService.instance.downloadAndInstallUpdate(
        const AppUpdateInfo(
          version: '2.1.0',
          buildNumber: 4,
          downloadUrl: 'https://example.com/app.apk',
        ),
        client: failingClient,
        isAndroidOverride: true,
      );

      expect(result, 'error');
      expect(UpdateService.instance.statusMessage.value,
          'Network unavailable. Could not download update.');
      expect(UpdateService.instance.statusMessage.value,
          isNot(contains('SocketException')));
      expect(UpdateService.instance.statusMessage.value,
          isNot(contains('internal.secret.host')));
    });
  });
}
