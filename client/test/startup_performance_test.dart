// client/test/startup_performance_test.dart
// Unit and widget tests for parallel local startup, post-frame push/permission deferral,
// PushService concurrency/ordering/timeout hardening, and non-blocking cold-launch OAuth handling.

import 'dart:async';
import 'package:flutter/services.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:region_alerts_client/main.dart';
import 'package:region_alerts_client/screens/onboarding_screen.dart';
import 'package:region_alerts_client/services/api_service.dart';
import 'package:region_alerts_client/services/auth_service.dart';
import 'package:region_alerts_client/services/database_service.dart';
import 'package:region_alerts_client/services/notification_service.dart';
import 'package:region_alerts_client/services/push_service.dart';
import 'package:region_alerts_client/services/settings_store.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:sqflite_common_ffi/sqflite_ffi.dart';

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
    PushService.instance.resetForTesting();
    AuthService.instance.resetForTesting();
    NotificationService.instance.consumePendingAlertDeepLink();
    TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger
        .setMockMethodCallHandler(
            const MethodChannel('com.regionalerts.missioncontrol/auth'), null);
    await testDb.delete('facilities');
    await testDb.delete('facility_groups');
    await testDb.delete('cached_alerts');
    await testDb.delete('sync_meta');
  });

  tearDownAll(() async {
    PushService.instance.resetForTesting();
    AuthService.instance.resetForTesting();
    await DatabaseService.instance.setDatabaseForTesting(null);
    await testDb.close();
  });

  group('bootstrapApp startup ordering & post-frame deferral', () {
    testWidgets(
        'renders RegionAlertsApp without waiting for stalled push initialization',
        (tester) async {
      final stalledPush = Completer<void>();
      bool pushStartedBeforeRunApp = false;
      bool pushStartedAfterFrame = false;
      bool permissionsRequestedBeforeRunApp = false;
      bool permissionsRequestedAfterFrame = false;
      Widget? launchedApp;

      await bootstrapApp(
        initDatabase: () async {},
        initAuth: () async {},
        initAlertProfile: () async {},
        initNotifications: () async {},
        checkShowOnboarding: () async => true,
        requestNotificationPermissions: () async {
          if (launchedApp == null) {
            permissionsRequestedBeforeRunApp = true;
          } else {
            permissionsRequestedAfterFrame = true;
          }
        },
        initPush: () {
          if (launchedApp == null) {
            pushStartedBeforeRunApp = true;
          } else {
            pushStartedAfterFrame = true;
          }
          return stalledPush.future;
        },
        appRunner: (app) {
          launchedApp = app;
        },
      );

      expect(launchedApp, isA<RegionAlertsApp>());
      expect(pushStartedBeforeRunApp, isFalse);
      expect(permissionsRequestedBeforeRunApp, isFalse);
      expect(pushStartedAfterFrame, isFalse);
      expect(permissionsRequestedAfterFrame, isFalse);

      // Pump the app to render the first frame; post-frame callback should now fire
      await tester.pumpWidget(launchedApp!);
      await tester.pump();

      expect(find.byType(RegionAlertsApp), findsOneWidget);
      expect(find.byType(OnboardingScreen), findsOneWidget);
      expect(permissionsRequestedAfterFrame, isTrue);
      expect(pushStartedAfterFrame, isTrue);
      expect(stalledPush.isCompleted, isFalse);

      // Clean up pending completer
      stalledPush.complete();
      await tester.pump();
    });

    test(
        'runs local DB, auth, and alert profile reads in parallel before dependent steps',
        () async {
      final dbCompleter = Completer<void>();
      final authCompleter = Completer<void>();
      final profileCompleter = Completer<void>();

      final started = <String>[];
      bool notificationsStarted = false;
      bool onboardingCheckStarted = false;
      bool appRan = false;
      VoidCallback? deferredPostFrame;

      final bootstrapFuture = bootstrapApp(
        initDatabase: () {
          started.add('db');
          return dbCompleter.future;
        },
        initAuth: () {
          started.add('auth');
          return authCompleter.future;
        },
        initAlertProfile: () {
          started.add('profile');
          return profileCompleter.future;
        },
        initNotifications: () async {
          notificationsStarted = true;
        },
        checkShowOnboarding: () async {
          onboardingCheckStarted = true;
          return false;
        },
        requestNotificationPermissions: () async {},
        initPush: () async {},
        appRunner: (_) {
          appRan = true;
        },
        schedulePostFrame: (cb) {
          deferredPostFrame = cb;
        },
      );

      // Yield microtasks so Future.wait launches all three local tasks concurrently
      await Future<void>.delayed(Duration.zero);

      expect(started, containsAll(['db', 'auth', 'profile']));
      expect(notificationsStarted, isFalse);
      expect(onboardingCheckStarted, isFalse);
      expect(appRan, isFalse);

      // Completing only two of three should still hold dependent steps
      dbCompleter.complete();
      authCompleter.complete();
      await Future<void>.delayed(Duration.zero);

      expect(notificationsStarted, isFalse);
      expect(onboardingCheckStarted, isFalse);
      expect(appRan, isFalse);

      // Completing the third unblocks notifications + onboarding gate + runApp
      profileCompleter.complete();
      await bootstrapFuture;

      expect(notificationsStarted, isTrue);
      expect(onboardingCheckStarted, isTrue);
      expect(appRan, isTrue);
      expect(deferredPostFrame, isNotNull);
    });

    test(
        'measures 0 blocking network calls and local-only latency before runApp under 10s push delay',
        () async {
      int blockingNetworkCallsBeforeRunApp = 0;
      bool appRan = false;
      final sw = Stopwatch()..start();

      await bootstrapApp(
        initDatabase: () async => await DatabaseService.instance.database,
        initAuth: () async => await AuthService.instance.initialize(),
        initAlertProfile: () async {},
        initNotifications: () async {},
        checkShowOnboarding: () async => await shouldShowOnboardingOnStartup(),
        requestNotificationPermissions: () async {},
        initPush: () async {
          if (!appRan) blockingNetworkCallsBeforeRunApp++;
          await Future<void>.delayed(const Duration(seconds: 10));
        },
        appRunner: (_) {
          sw.stop();
          appRan = true;
        },
        schedulePostFrame: (_) {
          // Do not execute post-frame callback during pre-frame timing check
        },
      );

      expect(appRan, isTrue);
      expect(blockingNetworkCallsBeforeRunApp, equals(0));
      expect(sw.elapsedMilliseconds, lessThan(100));
    });
  });

  group('PushService hardening', () {
    test(
        'deduplicates concurrent initialize() calls with a single in-flight future',
        () async {
      int firebaseInitCount = 0;
      final firebaseCompleter = Completer<void>();

      final push = PushService.instance;
      push.isMobilePlatformOverride = () => true;
      push.platformNameOverride = () => 'android';
      push.initializeFirebaseOverride = () {
        firebaseInitCount++;
        return firebaseCompleter.future;
      };
      push.registerBackgroundHandlerOverride = () {};
      push.listenTokenRefreshOverride = (_) {};
      push.listenOnMessageOverride = (_) {};
      push.listenOnMessageOpenedAppOverride = (_) {};
      push.getInitialMessageDataOverride = () async => null;
      push.requestPermissionOverride = () async {};
      push.getTokenOverride = () async => 'fcm-token-123';
      push.registerDeviceTokenOverride =
          (token, platform, name) async => PushRegistration.saved;

      final f1 = push.initialize();
      final f2 = push.initialize();

      expect(identical(f1, f2), isTrue);
      firebaseCompleter.complete();
      await Future.wait([f1, f2]);

      expect(firebaseInitCount, equals(1));
      expect(push.fcmToken.value, equals('fcm-token-123'));
      expect(push.statusMessage.value, equals('Registered (android)'));
    });

    test(
        'registers handlers and processes getInitialMessage before getToken and registerCurrentToken',
        () async {
      final events = <String>[];
      final push = PushService.instance;
      push.isMobilePlatformOverride = () => true;
      push.platformNameOverride = () => 'android';
      push.initializeFirebaseOverride = () async => events.add('firebase_init');
      push.registerBackgroundHandlerOverride = () => events.add('bg_handler');
      push.listenTokenRefreshOverride = (_) => events.add('onTokenRefresh');
      push.listenOnMessageOverride = (_) => events.add('onMessage');
      push.listenOnMessageOpenedAppOverride =
          (_) => events.add('onMessageOpenedApp');
      push.getInitialMessageDataOverride = () async {
        events.add('getInitialMessage');
        return {'aid': 'alert-cold-1', 'ev': 'Tornado Warning'};
      };
      push.requestPermissionOverride =
          () async => events.add('requestPermission');
      push.getTokenOverride = () async {
        events.add('getToken');
        return 'tok-xyz';
      };
      push.registerDeviceTokenOverride = (token, platform, name) async {
        events.add('registerDeviceToken');
        return PushRegistration.saved;
      };

      await push.initialize();

      final getTokenIdx = events.indexOf('getToken');
      final registerIdx = events.indexOf('registerDeviceToken');
      expect(events.indexOf('onTokenRefresh'), lessThan(getTokenIdx));
      expect(events.indexOf('onMessage'), lessThan(getTokenIdx));
      expect(events.indexOf('onMessageOpenedApp'), lessThan(getTokenIdx));
      expect(events.indexOf('getInitialMessage'), lessThan(getTokenIdx));
      expect(getTokenIdx, lessThan(registerIdx));

      final pending =
          NotificationService.instance.consumePendingAlertDeepLink();
      expect(pending, isNotNull);
      expect(pending!.alertId, equals('alert-cold-1'));
    });

    testWidgets(
        'bounds getToken() with a 10-second timeout so unreachable FCM cannot hang initialization',
        (tester) async {
      final neverCompletes = Completer<String?>();
      bool initCompleted = false;

      final push = PushService.instance;
      push.isMobilePlatformOverride = () => true;
      push.platformNameOverride = () => 'android';
      push.initializeFirebaseOverride = () async {};
      push.registerBackgroundHandlerOverride = () {};
      push.listenTokenRefreshOverride = (_) {};
      push.listenOnMessageOverride = (_) {};
      push.listenOnMessageOpenedAppOverride = (_) {};
      push.getInitialMessageDataOverride =
          () async => {'aid': 'alert-offline-tap'};
      push.requestPermissionOverride = () async {};
      push.getTokenOverride = () => neverCompletes.future;
      push.registerDeviceTokenOverride =
          (_, __, ___) async => PushRegistration.saved;

      unawaited(push.initialize().then((_) => initCompleted = true));

      // Before 10s timeout: initial message is already routed, init still waiting on getToken
      await tester.pump(const Duration(seconds: 9));
      expect(initCompleted, isFalse);
      expect(NotificationService.instance.pendingAlertDeepLink.value?.alertId,
          equals('alert-offline-tap'));

      // At 10s timeout: getToken() times out and initialize() finishes cleanly
      await tester.pump(const Duration(seconds: 2));
      expect(initCompleted, isTrue);
      expect(push.fcmToken.value, isNull);
      expect(push.statusMessage.value,
          equals('Token pending (retry when online)'));
    });

    test(
        'registerCurrentToken waits for in-flight initialize and deduplicates concurrent registrations',
        () async {
      final firebaseCompleter = Completer<void>();
      final registerCompleter = Completer<PushRegistration>();
      int registerCalls = 0;

      final push = PushService.instance;
      push.isMobilePlatformOverride = () => true;
      push.platformNameOverride = () => 'ios';
      push.initializeFirebaseOverride = () => firebaseCompleter.future;
      push.registerBackgroundHandlerOverride = () {};
      push.listenTokenRefreshOverride = (_) {};
      push.listenOnMessageOverride = (_) {};
      push.listenOnMessageOpenedAppOverride = (_) {};
      push.getInitialMessageDataOverride = () async => null;
      push.requestPermissionOverride = () async {};
      push.getTokenOverride = () async => 'ios-token-1';
      push.registerDeviceTokenOverride = (token, platform, name) {
        registerCalls++;
        if (registerCalls == 1) return Future.value(PushRegistration.saved);
        return registerCompleter.future;
      };

      final initFuture = push.initialize();
      final reg1 = push.registerCurrentToken();
      final reg2 = push.registerCurrentToken();

      // Neither registration should run before Firebase init finishes
      await Future<void>.delayed(Duration.zero);
      expect(registerCalls, equals(0));

      firebaseCompleter.complete();
      await initFuture;

      // Both concurrent external registerCurrentToken() calls should coalesce into a single second call
      await Future<void>.delayed(Duration.zero);
      expect(registerCalls, equals(2));

      registerCompleter.complete(PushRegistration.saved);
      final results = await Future.wait([reg1, reg2]);
      expect(results, equals([true, true]));
    });

    group('checkRegistration', () {
      late List<String> sent;
      late Set<String> refused;
      late String token;
      late int deletes;

      Future<PushService> start() async {
        sent = [];
        refused = {};
        token = 'token-old';
        deletes = 0;
        final push = PushService.instance;
        push.isMobilePlatformOverride = () => true;
        push.platformNameOverride = () => 'android';
        push.initializeFirebaseOverride = () async {};
        push.registerBackgroundHandlerOverride = () {};
        push.listenTokenRefreshOverride = (_) {};
        push.listenOnMessageOverride = (_) {};
        push.listenOnMessageOpenedAppOverride = (_) {};
        push.getInitialMessageDataOverride = () async => null;
        push.requestPermissionOverride = () async {};
        push.getTokenOverride = () async => token;
        push.deleteTokenOverride = () async {
          deletes++;
          token = 'token-new';
        };
        push.registerDeviceTokenOverride = (t, _, __) async {
          sent.add(t);
          return refused.contains(t)
              ? PushRegistration.refused
              : PushRegistration.saved;
        };
        await push.initialize();
        return push;
      }

      test('a successful Retry clears the saved "Not receiving" mark',
          () async {
        final push = await start();
        final contacts = SettingsStore.instance.contactsNotifier;
        addTearDown(SettingsStore.instance.resetForTesting);
        contacts.value = contacts.value.withDevices([
          {'token': 'token-old', 'name': 'Mine', 'notReceiving': true},
          {'token': 'token-other', 'notReceiving': true},
        ]);

        refused = {'token-old', 'token-new'};
        await push.registerCurrentToken();
        expect(contacts.value.devices.first['notReceiving'], isTrue);

        refused = {};
        push.fcmToken.value = 'token-old';
        await push.registerCurrentToken();
        expect(contacts.value.devices, [
          {'token': 'token-old', 'name': 'Mine'},
          {'token': 'token-other', 'notReceiving': true},
        ]);
      });

      test('runs at most once an hour', () async {
        final push = await start();
        await push.checkRegistration();
        expect(sent, ['token-old']);
        final later = DateTime.now().add(const Duration(minutes: 61));
        await push.checkRegistration(now: later);
        expect(sent, ['token-old', 'token-old']);
        expect(deletes, 0);
      });

      test('tries again after backoff when the server was unreachable',
          () async {
        final push = await start();
        final later = DateTime.now().add(const Duration(minutes: 61));
        push.registerDeviceTokenOverride = (t, _, __) async {
          sent.add(t);
          return PushRegistration.failed;
        };
        await push.checkRegistration(now: later);
        expect(sent.length, 2);
        expect(push.statusMessage.value, 'Registration failed (tap Retry)');
        expect(push.canRetry, isTrue);

        // Immediate resume within 1-minute backoff is skipped
        await push.checkRegistration(
            now: later.add(const Duration(seconds: 59)));
        expect(sent.length, 2);

        // After 1-minute backoff, automatic retry proceeds
        await push.checkRegistration(
            now: later.add(const Duration(minutes: 1)));
        expect(sent.length, 3);
      });

      test('gets a new token when Google refused the old one', () async {
        final push = await start();
        refused.add('token-old');
        final later = DateTime.now().add(const Duration(minutes: 61));
        await push.checkRegistration(now: later);
        expect(deletes, 1);
        expect(sent.last, 'token-new');
        expect(push.fcmToken.value, 'token-new');
        expect(push.statusMessage.value, 'Registered (android)');
        expect(push.canRetry, isFalse);
      });

      test('keeps the old token when a new one cannot be fetched', () async {
        final push = await start();
        refused.add('token-old');
        push.deleteTokenOverride = () async => throw StateError('offline');
        final later = DateTime.now().add(const Duration(minutes: 61));
        await push.checkRegistration(now: later);
        expect(push.fcmToken.value, 'token-old');
        expect(sent.length, 2);
        expect(push.statusMessage.value, 'Not receiving (tap Retry)');
        expect(push.canRetry, isTrue);

        // Not locked out for 1 hour: retries after 1-minute backoff
        await push.checkRegistration(
            now: later.add(const Duration(seconds: 59)));
        expect(sent.length, 2);
        await push.checkRegistration(
            now: later.add(const Duration(minutes: 1)));
        expect(sent.length, 3);
      });

      test(
          'backs off automatic retries from 1m up to 15m, resets on save, and keeps manual Retry immediate',
          () async {
        final push = await start();
        var nextResult = PushRegistration.failed;
        push.registerDeviceTokenOverride = (t, _, __) async {
          sent.add(t);
          return nextResult;
        };

        var t = DateTime.now().add(const Duration(minutes: 61));
        // Failure 1 -> 1m backoff
        await push.checkRegistration(now: t);
        expect(sent.length, 2);

        for (final expectedMinutes in [1, 2, 4, 8, 15, 15]) {
          final before = sent.length;
          await push.checkRegistration(
              now: t.add(Duration(minutes: expectedMinutes) -
                  const Duration(seconds: 1)));
          expect(sent.length, before,
              reason: 'should wait full ${expectedMinutes}m before retrying');
          t = t.add(Duration(minutes: expectedMinutes));
          await push.checkRegistration(now: t);
          expect(sent.length, before + 1,
              reason: 'should retry after ${expectedMinutes}m backoff');
        }

        // Manual Retry bypasses the 15-minute backoff immediately and resets on save
        nextResult = PushRegistration.saved;
        final saved = await push.registerCurrentToken();
        expect(saved, isTrue);
        expect(push.statusMessage.value, 'Registered (android)');
        expect(push.canRetry, isFalse);

        // After healthy 1-hour interval, a new failure starts back at 1m (not 15m)
        final afterHour = DateTime.now().add(const Duration(minutes: 61));
        nextResult = PushRegistration.failed;
        final beforeResetCheck = sent.length;
        await push.checkRegistration(now: afterHour);
        expect(sent.length, beforeResetCheck + 1);
        await push.checkRegistration(
            now: afterHour.add(const Duration(seconds: 59)));
        expect(sent.length, beforeResetCheck + 1);
        await push.checkRegistration(
            now: afterHour.add(const Duration(minutes: 1)));
        expect(sent.length, beforeResetCheck + 2);
      });

      test(
          'skips automatic checkRegistration and disables canRetry when paused',
          () async {
        final push = await start();
        push.unregisterDeviceTokenOverride = (_) async => true;
        await push.setDevicePushEnabled(false);
        expect(push.statusMessage.value, 'Paused on this device');
        expect(push.canRetry, isFalse);

        final later = DateTime.now().add(const Duration(minutes: 61));
        await push.checkRegistration(now: later);
        expect(sent, ['token-old']);
        expect(push.statusMessage.value, 'Paused on this device');

        // Re-enable, then simulate external pause refreshed via SharedPreferences
        await push.setDevicePushEnabled(true);
        expect(sent.length, 2);
        final prefs = await SharedPreferences.getInstance();
        await prefs.setBool('push_this_device_enabled_v1', false);
        await push.refreshDevicePushEnabled();
        expect(push.devicePushEnabled.value, isFalse);
        expect(push.canRetry, isFalse);
        await push.checkRegistration(
            now: later.add(const Duration(minutes: 120)));
        expect(sent.length, 2);
      });

      test(
          'maps HTTP 401, 403, and 500/network errors to distinct outcomes and status copy',
          () async {
        Future<PushRegistration> callWith(
          Future<http.Response> Function(http.Request) handler,
        ) =>
            ApiService.registerDevicePushToken(
              'tok-1',
              'android',
              'Pixel 9',
              baseUrlOverride: 'https://alerts.example.test',
              headersBuilder: () async => {},
              client: MockClient(handler),
            );

        expect(await callWith((_) async => http.Response('unauthorized', 401)),
            PushRegistration.unauthenticated);
        expect(await callWith((_) async => http.Response('forbidden', 403)),
            PushRegistration.forbidden);
        expect(await callWith((_) async => http.Response('server error', 500)),
            PushRegistration.failed);
        expect(
            await callWith(
                (_) async => throw http.ClientException('network down')),
            PushRegistration.failed);
        expect(
            await callWith((_) async => http.Response('{"refused":true}', 200)),
            PushRegistration.refused);
        expect(await callWith((_) async => http.Response('{"ok":true}', 200)),
            PushRegistration.saved);

        final push = await start();
        for (final (outcome, expectedCopy, expectedRetry) in [
          (PushRegistration.unauthenticated, 'Sign in to register', true),
          (
            PushRegistration.forbidden,
            'Account not approved (tap Retry)',
            true
          ),
          (PushRegistration.failed, 'Registration failed (tap Retry)', true),
          (PushRegistration.saved, 'Registered (android)', false),
        ]) {
          push.registerDeviceTokenOverride = (_, __, ___) async => outcome;
          final ok = await push.registerCurrentToken();
          expect(ok, outcome == PushRegistration.saved);
          expect(push.statusMessage.value, expectedCopy);
          expect(push.canRetry, expectedRetry);
        }
      });
    });

    test('falls back gracefully when Firebase config is missing', () async {
      final push = PushService.instance;
      push.isMobilePlatformOverride = () => true;
      push.initializeFirebaseOverride = () async {
        throw StateError('Missing google-services.json');
      };

      await push.initialize();
      expect(push.statusMessage.value, equals('Awaiting Firebase config'));
    });
  });

  group('AuthService cold-launch OAuth non-blocking startup', () {
    test(
        'loads saved profile synchronously and runs initial OAuth callback asynchronously',
        () async {
      SharedPreferences.setMockInitialValues({
        'pref_user_email': 'ops@example.com',
        'pref_user_name': 'Ops Lead',
        'pref_user_role': 'admin',
      });

      const initialCallback =
          'https://alerts.example.com/auth/mobile/callback?code=abc&state=xyz';
      TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger
          .setMockMethodCallHandler(
              const MethodChannel('com.regionalerts.missioncontrol/auth'),
              (call) async {
        if (call.method == 'getInitialAuthLink') {
          return initialCallback;
        }
        return null;
      });

      final stalledOAuthExchange = Completer<bool>();
      String? receivedUri;
      AuthService.instance.handleCallbackUriOverride = (uri) {
        receivedUri = uri;
        return stalledOAuthExchange.future;
      };

      await AuthService.instance.initialize();

      // initialize() completed without awaiting stalled OAuth exchange
      expect(
          AuthService.instance.currentUser?.email, equals('ops@example.com'));
      expect(receivedUri, equals(initialCallback));
      expect(stalledOAuthExchange.isCompleted, isFalse);

      stalledOAuthExchange.complete(true);
      await Future<void>.delayed(Duration.zero);
    });
  });
}
