// client/test/unified_4screen_settings_test.dart
// Unit and widget tests for unified 4-Screen Settings models, Stitch 4-tab
// mobile settings UI, and Stitch consolidated/expanded alert cards.

import 'dart:async';
import 'dart:convert';
import 'package:material_ui/material_ui.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:region_alerts_client/design_tokens.g.dart';
import 'package:region_alerts_client/models/alert.dart';
import 'package:region_alerts_client/models/alert_tier.dart';
import 'package:region_alerts_client/models/facility.dart';
import 'package:region_alerts_client/models/unified_settings.dart';
import 'package:region_alerts_client/screens/admin_dispatchers_screen.dart';
import 'package:region_alerts_client/screens/admin_feeds_screen.dart';
import 'package:region_alerts_client/screens/alert_tiers_screen.dart';
import 'package:region_alerts_client/screens/contact_methods_screen.dart';
import 'package:region_alerts_client/screens/event_routing_screen.dart';
import 'package:region_alerts_client/screens/settings_screen.dart';
import 'package:region_alerts_client/services/alert_profile_service.dart';
import 'package:region_alerts_client/services/api_service.dart';
import 'package:region_alerts_client/services/auth_service.dart';
import 'package:region_alerts_client/services/push_service.dart';
import 'package:region_alerts_client/services/settings_store.dart';
import 'package:region_alerts_client/theme.dart';
import 'package:region_alerts_client/widgets/account_sync_card.dart';
import 'package:region_alerts_client/widgets/stitch_alert_card.dart';
import 'package:region_alerts_client/widgets/stitch_settings_components.dart';
import 'package:shared_preferences/shared_preferences.dart';

void main() {
  setUp(() {
    SharedPreferences.setMockInitialValues({});
    FlutterSecureStorage.setMockInitialValues({});
    AuthService.instance.userNotifier.value = null;
    AlertProfileService.instance.resetForTesting();
    SettingsStore.instance.resetForTesting();
    PushService.instance.resetForTesting();
    ApiService.getJsonOverride = null;
    ApiService.putJsonOverride = null;
    ApiService.patchJsonOverride = null;
    ApiService.postJsonOverride = null;
    ApiService.unregisterDevicePushTokenOverride = null;
    ApiService.renameDeviceOverride = null;
    ApiService.syncCatalogOverride = null;
    ApiService.signInRefused.value = false;
  });

  tearDown(() {
    FlutterSecureStorage.setMockInitialValues({});
    AuthService.instance.userNotifier.value = null;
    AlertProfileService.instance.resetForTesting();
    SettingsStore.instance.resetForTesting();
    PushService.instance.resetForTesting();
    ApiService.getJsonOverride = null;
    ApiService.putJsonOverride = null;
    ApiService.patchJsonOverride = null;
    ApiService.postJsonOverride = null;
    ApiService.unregisterDevicePushTokenOverride = null;
    ApiService.renameDeviceOverride = null;
    ApiService.syncCatalogOverride = null;
    ApiService.signInRefused.value = false;
  });

  test(
      'AlertingFeedSpec contains strictly the 11 alerting feeds and excludes map-only layers',
      () {
    expect(AlertingFeedSpec.all.length, 11);
    final ids = AlertingFeedSpec.all.map((f) => f.id).toSet();
    for (final excluded in [
      'rivers',
      'ndbc',
      'iem',
      'flights',
      'thermalHotspots'
    ]) {
      expect(ids.contains(excluded), isFalse);
    }
  });

  test(
      'QuietHoursConfig and AllClearConfig round-trip cleanly with legacy tier migration',
      () {
    final qh = QuietHoursConfig.fromJson({
      'enabled': true,
      'startTime': '21:00',
      'endTime': '07:00',
      'bypassLevels': ['extreme', 'high'],
    });
    expect(qh.bypassLevels, [AlertTierKey.critical, AlertTierKey.urgent]);
    expect(qh.toJson()['bypassLevels'], ['critical', 'urgent']);

    final ac = AllClearConfig.fromJson({
      'mode': 'per_level',
      'defaultLevel': 'low',
      'perLevel': {'extreme': 'medium'},
    });
    expect(ac.mode, 'per_level');
    expect(ac.defaultLevel, AlertTierKey.subtle);
    expect(ac.perLevel[AlertTierKey.critical], AlertTierKey.standard);
  });

  test('SecretStatus displays write-only labels without leaking values', () {
    expect(
        SecretStatus.fromJson({'configured': false, 'source': null})
            .displayLabel,
        'Not configured');
    expect(
        SecretStatus.fromJson({'configured': true, 'source': 'env'})
            .displayLabel,
        'Configured via environment');
    expect(
        SecretStatus.fromJson({'configured': true, 'source': 'saved'})
            .displayLabel,
        'Saved (••••••••)');
  });

  test(
      'UserContactsSettings parses optional methods and dispatcherAvailability',
      () {
    final contacts = UserContactsSettings.fromJson(
      {
        'email': {
          'enabled': true,
          'destination': 'ops@test.com',
          'levels': ['critical', 'urgent']
        },
        'telegram': {
          'enabled': false,
          'destination': '',
          'levels': ['critical']
        },
      },
      availJson: {
        'email': {'enabled': true, 'configured': true},
        'whatsapp': {'enabled': false, 'configured': false},
      },
    );
    expect(contacts.email.enabled, isTrue);
    expect(contacts.email.levels, [AlertTierKey.critical, AlertTierKey.urgent]);
    expect(contacts.availability['email']?.configured, isTrue);
    expect(contacts.availability['whatsapp']?.enabled, isFalse);
  });

  group('Account & Sync', () {
    const user = AuthUserProfile(
        email: 'operator@example.com', name: 'Operator', role: 'viewer');
    const longName =
        'The spare phone kept in the emergency operations truck number 12';

    Future<void> pumpSettings(WidgetTester tester,
        {ThemeData? theme, bool open = true}) async {
      await tester.pumpWidget(MaterialApp(
        theme: theme ?? MissionControlTheme.darkTheme,
        home: const SettingsScreen(),
      ));
      await tester.pumpAndSettle();
      if (!open) return;
      await tester.tap(find.byKey(const Key('account_sync_header')));
      await tester.pumpAndSettle();
    }

    void signInWithDevices(List<Map<String, dynamic>> devices) {
      AuthService.instance.userNotifier.value = user;
      final push = PushService.instance;
      push.isMobilePlatformOverride = () => true;
      push.platformNameOverride = () => 'android';
      push.deviceModelOverride = () async => 'samsung SM-S918U';
      push.fcmToken.value = 'token-this-phone';
      final contacts = {'devices': devices};
      SettingsStore.instance.contactsNotifier.value =
          UserContactsSettings.fromJson(contacts);
      ApiService.getJsonOverride = (path) async =>
          path == '/api/me/contacts' ? {'contacts': contacts} : null;
    }

    Future<void> rename(WidgetTester tester, Finder pencil, String name) async {
      await tester.ensureVisible(pencil);
      await tester.pumpAndSettle();
      await tester.tap(pencil);
      await tester.pumpAndSettle();
      await tester.enterText(
          find.byKey(const Key('rename_device_field')), name);
      await tester.tap(find.descendant(
          of: find.byType(AlertDialog), matching: find.text('Save')));
      await tester.pumpAndSettle();
    }

    testWidgets('starts collapsed, and signed out it offers to sign in',
        (tester) async {
      await pumpSettings(tester, open: false);
      expect(find.text('Not signed in'), findsOneWidget);
      expect(find.text('SIGN IN WITH GOOGLE / GMAIL'), findsOneWidget);
      expect(find.text('My devices'), findsNothing);
      expect(find.text('Server settings'), findsNothing);
      for (final gone in [
        'Contact Methods',
        'Feed Endpoints',
        'Dispatchers',
        'Test Push (Urgent)',
        'Test Critical Alarm',
        'Sync Mission Catalog Now',
      ]) {
        expect(find.text(gone, skipOffstage: false), findsNothing);
      }
    });

    testWidgets('says when the sign-in was refused', (tester) async {
      signInWithDevices([]);
      await pumpSettings(tester, open: false);
      expect(find.text('Operator'), findsOneWidget);
      expect(find.text('operator@example.com'), findsOneWidget);
      expect(find.text('Not synced yet'), findsOneWidget);
      expect(find.text('SIGN IN WITH GOOGLE / GMAIL'), findsNothing);

      ApiService.signInRefused.value = true;
      await tester.pumpAndSettle();
      expect(find.text('Please sign in again'), findsOneWidget);
      await tester.tap(find.byKey(const Key('account_sync_header')));
      await tester.pumpAndSettle();
      expect(find.text('SIGN IN WITH GOOGLE / GMAIL'), findsOneWidget);
    });

    testWidgets('lists each device once, with its registered name underneath',
        (tester) async {
      signInWithDevices([
        {
          'token': 'token-other',
          'deviceName': 'Google Pixel 9',
          'name': 'Truck',
          'platform': 'android',
          'notReceiving': true,
        },
        {
          'token': 'token-this-phone',
          'deviceName': 'samsung SM-S918U',
          'platform': 'android',
        },
      ]);
      await pumpSettings(tester);
      expect(find.text('This device'), findsOneWidget);
      expect(find.text('samsung SM-S918U'), findsOneWidget);
      expect(find.text('Truck'), findsOneWidget);
      expect(find.text('Google Pixel 9 · android'), findsOneWidget);
      expect(find.textContaining('Not receiving'), findsOneWidget);
      expect(tester.getTopLeft(find.text('This device')).dy,
          lessThan(tester.getTopLeft(find.text('Truck')).dy));
    });

    testWidgets('renames this device and others, and says when it could not',
        (tester) async {
      signInWithDevices([
        {
          'token': 'token-other',
          'deviceName': 'Google Pixel 9',
          'platform': 'android',
        },
      ]);
      final sent = <(String, String)>[];
      var status = 200;
      ApiService.renameDeviceOverride = (token, name) async {
        sent.add((token, name));
        return (status: status, name: name);
      };
      await pumpSettings(tester);
      final mine = find.byKey(const Key('rename_this_device'));

      await rename(tester, mine, 'My phone');
      expect(find.text('My phone'), findsOneWidget);
      expect(find.text('samsung SM-S918U · android'), findsOneWidget);

      await rename(tester, find.byTooltip('Rename Google Pixel 9'), 'Truck');
      expect(find.text('Truck'), findsOneWidget);
      expect(find.text('Google Pixel 9 · android'), findsOneWidget);

      status = 0;
      await rename(tester, mine, 'Never saved');
      expect(find.textContaining('Could not rename'), findsOneWidget);
      expect(find.text('My phone'), findsOneWidget);

      status = 200;
      await rename(tester, mine, '');
      expect(find.text('samsung SM-S918U'), findsOneWidget);
      expect(sent, [
        ('token-this-phone', 'My phone'),
        ('token-other', 'Truck'),
        ('token-this-phone', 'Never saved'),
        ('token-this-phone', ''),
      ]);
    });

    testWidgets('a paused phone stays listed and can be renamed',
        (tester) async {
      signInWithDevices([]);
      final removed = <String>[];
      PushService.instance.unregisterDeviceTokenOverride = (token) async {
        removed.add(token);
        return true;
      };
      await pumpSettings(tester);
      final toggle = find.byKey(const Key('this_device_push_switch'));
      await tester.ensureVisible(toggle);
      await tester.pumpAndSettle();
      await tester.tap(toggle);
      await tester.pumpAndSettle();
      expect(removed, ['token-this-phone']);
      expect(find.text('Paused on this device'), findsOneWidget);
      expect(find.text('This device'), findsOneWidget);

      await rename(
          tester, find.byKey(const Key('rename_this_device')), 'My phone');
      expect(find.text('My phone'), findsOneWidget);
    });

    testWidgets(
        'collapsed header warns when this phone is refused, failed, or notReceiving, below Syncing and Please sign in again',
        (tester) async {
      signInWithDevices([
        {
          'token': 'token-this-phone',
          'deviceName': 'samsung SM-S918U',
          'platform': 'android',
          'notReceiving': true,
        },
      ]);
      PushService.instance.statusMessage.value = 'Registered (android)';

      var isSyncing = false;
      late StateSetter setHostState;
      await tester.pumpWidget(MaterialApp(
        theme: MissionControlTheme.darkTheme,
        home: Scaffold(
          body: StatefulBuilder(
            builder: (context, setState) {
              setHostState = setState;
              return AccountSyncCard(
                user: user,
                hasKey: false,
                expanded: false,
                onExpandedChanged: (_) {},
                isSigningIn: false,
                onSignIn: () {},
                onSignOut: () {},
                isSyncing: isSyncing,
                onSync: () {},
                locationCount: 3,
                lastSync: null,
                syncResult: null,
                serverSettings: const SizedBox(),
              );
            },
          ),
        ),
      ));
      await tester.pumpAndSettle();

      // Collapsed mobile header surfaces warning when notReceiving is true
      final statusFinder = find.byKey(const Key('account_sync_status'));
      Text statusWidget = tester.widget<Text>(statusFinder);
      expect(statusWidget.data, "This phone isn't getting alerts");
      expect(statusWidget.style?.fontWeight, FontWeight.w600);
      expect(
        statusWidget.style?.color,
        MissionControlTheme.darkTheme
            .extension<MissionControlPalette>()!
            .onUrgencyExtremeSoft,
      );

      // Please sign in again takes priority over push warning
      ApiService.signInRefused.value = true;
      await tester.pumpAndSettle();
      expect(find.text('Please sign in again'), findsOneWidget);
      expect(find.text("This phone isn't getting alerts"), findsNothing);

      // Syncing… takes priority over both
      setHostState(() => isSyncing = true);
      await tester.pumpAndSettle();
      expect(find.text('Syncing…'), findsOneWidget);

      // Clear syncing & signInRefused; failed push status also triggers warning
      setHostState(() => isSyncing = false);
      ApiService.signInRefused.value = false;
      SettingsStore.instance.contactsNotifier.value =
          UserContactsSettings.fromJson({'devices': []});
      PushService.instance.statusMessage.value =
          'Registration failed (tap Retry)';
      await tester.pumpAndSettle();
      expect(find.text("This phone isn't getting alerts"), findsOneWidget);

      // Paused hides warning even if server still has notReceiving: true
      SettingsStore.instance.contactsNotifier.value =
          UserContactsSettings.fromJson({
        'devices': [
          {
            'token': 'token-this-phone',
            'deviceName': 'samsung SM-S918U',
            'platform': 'android',
            'notReceiving': true,
          },
        ],
      });
      PushService.instance.devicePushEnabled.value = false;
      PushService.instance.statusMessage.value = 'Paused on this device';
      await tester.pumpAndSettle();
      expect(find.text("This phone isn't getting alerts"), findsNothing);
      expect(find.text('Not synced yet'), findsOneWidget);

      // Non-mobile / web hides warning even when enabled and notReceiving
      PushService.instance.devicePushEnabled.value = true;
      PushService.instance.isMobilePlatformOverride = () => false;
      PushService.instance.statusMessage.value = 'Not receiving (tap Retry)';
      await tester.pumpAndSettle();
      expect(find.text("This phone isn't getting alerts"), findsNothing);
      expect(find.text('Not synced yet'), findsOneWidget);
    });

    testWidgets(
        'this device row surfaces notReceiving warning and active Retry button, and hides both when paused',
        (tester) async {
      signInWithDevices([
        {
          'token': 'token-this-phone',
          'deviceName': 'samsung SM-S918U',
          'platform': 'android',
          'notReceiving': true,
        },
        {
          'token': 'token-other',
          'deviceName': 'Google Pixel 9',
          'name': 'Truck',
          'platform': 'android',
          'notReceiving': true,
        },
      ]);
      // Even when local status still says Registered, server notReceiving surfaces warning + Retry
      PushService.instance.statusMessage.value = 'Registered (android)';
      var retryCalls = 0;
      PushService.instance.registerDeviceTokenOverride = (_, __, ___) async {
        retryCalls++;
        return PushRegistration.saved;
      };
      PushService.instance.unregisterDeviceTokenOverride = (_) async => true;

      await pumpSettings(tester);
      expect(
          find.text('Not receiving. Tap Retry to reconnect.'), findsOneWidget);
      expect(find.text('Not receiving. Open FarWarn on it to reconnect.'),
          findsOneWidget);
      final statusText =
          tester.widget<Text>(find.byKey(const Key('this_device_push_status')));
      expect(
        statusText.style?.color,
        MissionControlTheme.darkTheme
            .extension<MissionControlPalette>()!
            .onUrgencyExtremeSoft,
      );

      final retryBtn = find.byKey(const Key('this_device_retry_button'));
      expect(retryBtn, findsOneWidget);
      await tester.ensureVisible(retryBtn);
      await tester.pumpAndSettle();
      await tester.tap(retryBtn);
      await tester.pumpAndSettle();
      expect(retryCalls, 1);

      // Pausing hides warning and Retry even if server record still has notReceiving: true
      final toggle = find.byKey(const Key('this_device_push_switch'));
      await tester.ensureVisible(toggle);
      await tester.pumpAndSettle();
      await tester.tap(toggle);
      await tester.pumpAndSettle();
      expect(find.text('Paused on this device'), findsOneWidget);
      expect(find.text('Not receiving. Tap Retry to reconnect.'), findsNothing);
      expect(find.byKey(const Key('this_device_retry_button')), findsNothing);
    });

    for (final (label, theme) in [
      ('dark', MissionControlTheme.darkTheme),
      ('light', MissionControlTheme.lightTheme),
    ]) {
      testWidgets(
          'fits a small screen with large text and notReceiving Retry ($label)',
          (tester) async {
        tester.view.physicalSize = const Size(320, 640);
        tester.view.devicePixelRatio = 1;
        tester.platformDispatcher.textScaleFactorTestValue = 1.5;
        addTearDown(tester.view.reset);
        addTearDown(tester.platformDispatcher.clearAllTestValues);
        signInWithDevices([
          {
            'token': 'token-this-phone',
            'deviceName': longName,
            'platform': 'android',
            'notReceiving': true,
          },
          {
            'token': 'token-other',
            'deviceName': longName,
            'name': longName,
            'platform': 'android',
            'notReceiving': true,
          },
        ]);
        PushService.instance.deviceName.value = longName;
        PushService.instance.statusMessage.value = 'Not receiving (tap Retry)';
        await tester.pumpWidget(MaterialApp(
          theme: theme,
          home: Scaffold(
            body: ListView(children: [
              AccountSyncCard(
                user: user,
                hasKey: true,
                expanded: true,
                onExpandedChanged: (_) {},
                isSigningIn: false,
                onSignIn: () {},
                onSignOut: () {},
                isSyncing: false,
                onSync: () {},
                locationCount: 1234,
                lastSync: DateTime.now(),
                syncResult: null,
                serverSettings: const SizedBox(),
              ),
            ]),
          ),
        ));
        await tester.pumpAndSettle();
        expect(tester.takeException(), isNull);
        expect(find.text('Not receiving. Tap Retry to reconnect.'),
            findsOneWidget);
        expect(
            find.byKey(const Key('this_device_retry_button')), findsOneWidget);
      });
    }

    for (final (label, theme) in [
      ('dark', MissionControlTheme.darkTheme),
      ('light', MissionControlTheme.lightTheme),
    ]) {
      testWidgets('fits a small screen with large text ($label)',
          (tester) async {
        tester.view.physicalSize = const Size(320, 640);
        tester.view.devicePixelRatio = 1;
        tester.platformDispatcher.textScaleFactorTestValue = 1.5;
        addTearDown(tester.view.reset);
        addTearDown(tester.platformDispatcher.clearAllTestValues);
        signInWithDevices([
          {
            'token': 'token-other',
            'deviceName': longName,
            'name': longName,
            'platform': 'android',
          },
        ]);
        PushService.instance.deviceName.value = longName;
        await tester.pumpWidget(MaterialApp(
          theme: theme,
          home: Scaffold(
            body: ListView(children: [
              AccountSyncCard(
                user: user,
                hasKey: true,
                expanded: true,
                onExpandedChanged: (_) {},
                isSigningIn: false,
                onSignIn: () {},
                onSignOut: () {},
                isSyncing: false,
                onSync: () {},
                locationCount: 1234,
                lastSync: DateTime.now(),
                syncResult: null,
                serverSettings: const SizedBox(),
              ),
            ]),
          ),
        ));
        await tester.pumpAndSettle();
        expect(tester.takeException(), isNull);
        expect(find.textContaining('1234 saved locations'), findsOneWidget);
      });
    }

    testWidgets('a sign-in renewed while Settings is open is kept',
        (tester) async {
      await ApiService.setAuthToken('old-key');
      ApiService.syncCatalogOverride = () async => true;
      await pumpSettings(tester);
      await ApiService.setAuthToken('renewed-key');
      await tester.tap(find.byKey(const Key('account_sync_now')));
      await tester.pumpAndSettle();
      expect(await ApiService.getAuthToken(), 'renewed-key');
    });

    test('sync age', () {
      final now = DateTime(2026, 12, 30, 12);
      String ago(Duration d) => formatSyncAge(now.subtract(d), now: now);
      expect(formatSyncAge(null), 'Not synced yet');
      expect(ago(const Duration(seconds: 20)), 'Synced just now');
      expect(ago(const Duration(minutes: 5)), 'Synced 5 min ago');
      expect(ago(const Duration(hours: 3)), 'Synced 3 hr ago');
      expect(ago(const Duration(days: 1)), 'Synced 1 day ago');
      expect(ago(const Duration(days: 4)), 'Synced 4 days ago');
    });

    test('locations refresh by themselves at most every 15 minutes', () async {
      var syncs = 0;
      ApiService.syncCatalogOverride = () async {
        syncs++;
        return true;
      };
      final now = DateTime(2026, 12, 30, 12);
      Future<bool?> refresh(String? last) => ApiService.refreshCatalogIfStale(
          now: now, readLastSync: () async => last);
      expect(await refresh('2026-12-30T11:46:00'), isNull);
      expect(syncs, 0);
      expect(await refresh('2026-12-30T11:45:00'), isTrue);
      expect(await refresh(null), isTrue);
      expect(await refresh('2026-12-30T18:00:00'), isTrue,
          reason: 'the clock was changed');
      expect(syncs, 3);
      await Future.wait([refresh(null), refresh(null)]);
      expect(syncs, 4, reason: 'one at a time');
    });

    test('a refused sign-in is renewed once, then reported', () async {
      final keys = <String?>[];
      var key = 'old';
      Future<bool> sync({required bool renews, required bool accepts}) {
        keys.clear();
        key = 'old';
        return ApiService.syncCatalog(
          baseUrlOverride: 'https://alerts.example.test',
          headersBuilder: () async => {'Authorization': key},
          client: MockClient((req) async {
            keys.add(req.headers['Authorization']);
            final ok = accepts && req.headers['Authorization'] == 'new';
            return http.Response(
                ok ? '{"groups":[],"facilities":[]}' : '{}', ok ? 200 : 401);
          }),
          renewSignIn: () async => renews ? key = 'new' : null,
          saveCatalog: (_, {facilityRows, groupRows}) async {},
        );
      }

      expect(await sync(renews: true, accepts: true), isTrue);
      expect(keys, ['old', 'new']);
      expect(ApiService.signInRefused.value, isFalse);

      expect(await sync(renews: true, accepts: false), isFalse);
      expect(keys, ['old', 'new']);
      expect(ApiService.signInRefused.value, isTrue);

      expect(await sync(renews: false, accepts: true), isFalse);
      expect(keys, ['old']);
      expect(ApiService.signInRefused.value, isTrue);

      expect(await sync(renews: true, accepts: true), isTrue);
      expect(ApiService.signInRefused.value, isFalse);

      ApiService.signInRefused.value = false;
      final offline = await ApiService.syncCatalog(
        baseUrlOverride: 'https://alerts.example.test',
        headersBuilder: () async => {},
        client: MockClient((_) async => throw http.ClientException('offline')),
      );
      expect(offline, isFalse);
      expect(ApiService.signInRefused.value, isFalse,
          reason: 'no connection is not a refusal');
    });

    test('registering sends both names and takes the one the server kept',
        () async {
      Map<String, dynamic>? sent;
      final kept = <String>[];
      Future<PushRegistration> register(String response) =>
          ApiService.registerDevicePushToken(
            'token',
            'android',
            'samsung SM-S918U',
            name: 'Old name',
            onSavedName: kept.add,
            baseUrlOverride: 'https://alerts.example.test',
            headersBuilder: () async => {},
            client: MockClient((req) async {
              sent = jsonDecode(req.body) as Map<String, dynamic>;
              return http.Response(response, 200);
            }),
          );
      expect(await register('{"device":{"name":"From the website"}}'),
          PushRegistration.saved);
      expect(sent, {
        'token': 'token',
        'platform': 'android',
        'deviceName': 'samsung SM-S918U',
        'name': 'Old name',
      });
      await register('{"device":{"name":""}}');
      await register('{"device":{}}');
      expect(kept, ['From the website', ''],
          reason: 'a server without names changes nothing');
    });

    test('a name set in an older version becomes the own name', () async {
      SharedPreferences.setMockInitialValues(
          {'push_device_label_v1': 'Truck phone'});
      final push = PushService.instance;
      push.deviceModelOverride = () async => 'samsung SM-S918U';
      await push.loadLocalDevicePrefs();
      expect(push.deviceName.value, 'Truck phone');
      expect(push.deviceModel.value, 'samsung SM-S918U');
    });
  });

  group('Stitch 4-Screen Settings UI', () {
    testWidgets(
        'non-admin user sees Alerts and Contacts tabs with sticky header and status pill',
        (tester) async {
      AuthService.instance.userNotifier.value = const AuthUserProfile(
        email: 'operator@example.com',
        name: 'Operator',
        role: 'viewer',
      );

      await tester.pumpWidget(
        MaterialApp(
          theme: MissionControlTheme.darkTheme,
          home: const SettingsScreen(),
        ),
      );
      await tester.pumpAndSettle();

      expect(find.text('Settings'), findsOneWidget);
      expect(find.text('Personal'), findsOneWidget);
      expect(find.textContaining('user-alerts'), findsNothing);
      expect(
          find.byKey(const Key('settings_header_save_button')), findsOneWidget);
      expect(find.byKey(const Key('settings_tab_alerts')), findsOneWidget);
      expect(find.byKey(const Key('settings_tab_contacts')), findsOneWidget);
      expect(find.byKey(const Key('settings_tab_feeds')), findsNothing);
      expect(find.byKey(const Key('settings_tab_dispatch')), findsNothing);

      await tester.tap(find.byKey(const Key('settings_tab_contacts')));
      await tester.pumpAndSettle();
      expect(find.text('Personal'), findsOneWidget);
      expect(find.textContaining('user-contacts'), findsNothing);
      expect(find.text('Connected App'), findsOneWidget);
      expect(find.text('Always On'), findsOneWidget);
    });

    testWidgets(
        'admin user sees all 4 tabs and can switch across Alerts, Contacts, Feeds, and Dispatch',
        (tester) async {
      AuthService.instance.userNotifier.value = const AuthUserProfile(
        email: 'admin@example.com',
        name: 'Admin User',
        role: 'admin',
      );

      await tester.pumpWidget(
        MaterialApp(
          theme: MissionControlTheme.darkTheme,
          home: const SettingsScreen(),
        ),
      );
      await tester.pumpAndSettle();

      expect(find.byKey(const Key('settings_tab_alerts')), findsOneWidget);
      expect(find.byKey(const Key('settings_tab_contacts')), findsOneWidget);
      expect(find.byKey(const Key('settings_tab_feeds')), findsOneWidget);
      expect(find.byKey(const Key('settings_tab_dispatch')), findsOneWidget);

      await tester.tap(find.byKey(const Key('settings_tab_feeds')));
      await tester.pumpAndSettle();
      expect(find.text('System'), findsOneWidget);
      expect(find.textContaining('system-feeds'), findsNothing);
      expect(find.text('NOAA NWS Alerts'), findsOneWidget);

      await tester.tap(find.byKey(const Key('settings_tab_dispatch')));
      await tester.pumpAndSettle();
      expect(find.text('System'), findsOneWidget);
      expect(find.textContaining('system-dispatchers'), findsNothing);
      expect(find.text('Mobile Push'), findsOneWidget);
      expect(find.text('Always On'), findsOneWidget);
    });
  });

  group('Plain-language Catalog Guides & Contextual Help', () {
    test(
        'BundledToneCatalog uses human-readable proportionate labels without emergency siren jargon',
        () {
      final labels = BundledToneCatalog.all.map((t) => t.label).toList();
      expect(
          labels,
          containsAll([
            'Attention Tone',
            'Pulsing Tone',
            'High-Low Tone',
            'Classic Bell'
          ]));
      for (final tone in BundledToneCatalog.all) {
        final combined = '${tone.label} ${tone.description}'.toLowerCase();
        expect(combined.contains('siren'), isFalse);
        expect(combined.contains('klaxon'), isFalse);
        expect(combined.contains('emergency'), isFalse);
      }
    });

    test(
        'CatalogGuideStore parses server feedCatalog entries and provides 11-feed fallbacks',
        () {
      final fallback = CatalogGuideStore.fallback();
      for (final feed in AlertingFeedSpec.all) {
        final guide = fallback.feedGuide(feed.id);
        expect(guide, isNotNull,
            reason: 'Missing fallback guide for ${feed.id}');
        expect(guide!.description.isNotEmpty, isTrue);
        expect(guide.plainLabel.isNotEmpty, isTrue);
      }

      final parsed = CatalogGuideStore.fromJson([
        {
          'id': 'wpc',
          'label': 'NOAA WPC Rainfall',
          'plainLabel': 'Heavy Rainfall & Flash Flood Outlooks',
          'description': 'Server rainfall outlook description',
          'helpText': 'Min Rainfall Risk (1-4) threshold guide',
          'events': [
            {
              'key': 'wpc:MDT',
              'label': 'Moderate Risk (Level 3/4)',
              'plainLabel': 'Moderate Heavy Rainfall Risk',
              'description': 'At least a 40% chance of flash flooding.',
              'helpText': 'Level 3 of 4 on the rainfall risk scale.',
            },
          ],
        },
      ]);
      expect(parsed.feedGuide('wpc')?.description,
          'Server rainfall outlook description');
      expect(parsed.eventGuide('wpc_ero:MDT')?.plainLabel,
          'Moderate Heavy Rainfall Risk');
    });

    testWidgets(
        'StitchHelpButton renders across all 6 mobile settings screens and opens guide sheet',
        (tester) async {
      AuthService.instance.userNotifier.value = const AuthUserProfile(
        email: 'admin@example.com',
        name: 'Admin User',
        role: 'admin',
      );

      final screens = <Widget>[
        const SettingsScreen(),
        const AlertTiersScreen(),
        const EventRoutingScreen(),
        const Scaffold(body: ContactsTabContent()),
        const Scaffold(body: AdminFeedsTabContent()),
        const AdminDispatchersScreen(),
      ];

      for (final screen in screens) {
        await tester.pumpWidget(
          MaterialApp(
            theme: MissionControlTheme.darkTheme,
            home: screen,
          ),
        );
        await tester.pumpAndSettle();
        expect(
          find.byType(StitchHelpButton),
          findsWidgets,
          reason: 'Expected StitchHelpButton on ${screen.runtimeType}',
        );
      }

      // Tap a StitchHelpButton on the currently mounted screen to verify bottom sheet opens
      await tester.tap(find.byType(StitchHelpButton).first);
      await tester.pumpAndSettle();
      expect(find.text('Catalog Plain-Language Guide'), findsOneWidget);
    });

    testWidgets(
        'SettingsScreen uses Test Alert Tone and Silence instead of Test Siren Alarm',
        (tester) async {
      await tester.pumpWidget(
        MaterialApp(
          theme: MissionControlTheme.darkTheme,
          home: const SettingsScreen(),
        ),
      );
      await tester.pumpAndSettle();

      await tester.scrollUntilVisible(
          find.text('Audio Alert Verification'), 300);
      await tester.pumpAndSettle();

      expect(find.text('Test Alert Tone'), findsOneWidget);
      expect(find.text('Silence'), findsOneWidget);
      expect(find.text('Test Siren Alarm'), findsNothing);
    });
  });

  group('Stitch Alert Shade Cards', () {
    const facilities = [
      Facility(
          id: 'fac-1',
          name: 'Dallas DC',
          lat: 32.78,
          lon: -96.80,
          state: 'TX',
          county: 'Dallas'),
      Facility(
          id: 'fac-2',
          name: 'Fort Worth Hub',
          lat: 32.75,
          lon: -97.33,
          state: 'TX',
          county: 'Tarrant'),
    ];
    final alert = HazardAlert(
      id: 'alert-tornado-1',
      event: 'Tornado Warning',
      severity: 'Extreme',
      urgency: 'Immediate',
      certainty: 'Observed',
      headline: 'Tornado Warning issued for Dallas County',
      areaDesc: 'Dallas County; Tarrant County',
      instruction: 'Move to an interior room on the lowest floor.',
      effective: DateTime.now().subtract(const Duration(minutes: 5)),
      expires: DateTime.now().add(const Duration(minutes: 40)),
      sourceFeed: 'nws',
      affectedFacilityIds: const ['fac-1', 'fac-2'],
    );

    testWidgets(
        'StitchConsolidatedAlertCard renders urgency, source, countdown, and facility summary',
        (tester) async {
      var tapped = false;
      await tester.pumpWidget(
        MaterialApp(
          theme: MissionControlTheme.darkTheme,
          home: Scaffold(
            body: StitchConsolidatedAlertCard(
              alert: alert,
              facilities: facilities,
              onTap: () => tapped = true,
            ),
          ),
        ),
      );

      expect(find.text('EXTREME · NWS'), findsOneWidget);
      expect(find.text('Tornado Warning'), findsOneWidget);
      expect(find.text('2 facilities impacted'), findsOneWidget);
      expect(find.textContaining('Dallas DC, Fort Worth Hub'), findsOneWidget);
      expect(find.textContaining('Expires in'), findsOneWidget);

      await tester.tap(find.text('Tornado Warning'));
      expect(tapped, isTrue);
    });

    testWidgets(
        'StitchExpandedAlertCard renders impacted facilities and actions with NO Acknowledge button',
        (tester) async {
      var mapTapped = false;
      var copyTapped = false;
      await tester.pumpWidget(
        MaterialApp(
          theme: MissionControlTheme.darkTheme,
          home: Scaffold(
            body: SingleChildScrollView(
              child: StitchExpandedAlertCard(
                alert: alert,
                facilities: facilities,
                onViewOnMap: () => mapTapped = true,
                onCopySummary: () => copyTapped = true,
              ),
            ),
          ),
        ),
      );

      expect(find.text('Tornado Warning'), findsOneWidget);
      expect(find.textContaining('EXTREME · NWS'), findsOneWidget);
      expect(find.textContaining('Dallas DC'), findsOneWidget);
      expect(find.textContaining('Fort Worth Hub'), findsOneWidget);
      expect(find.text('View on Map'), findsOneWidget);
      expect(find.text('Copy Summary'), findsOneWidget);

      // Strictly enforce product constraint: no Acknowledge button or tracking
      expect(find.textContaining('Acknowledge'), findsNothing);
      expect(find.textContaining('ACKNOWLEDGE'), findsNothing);

      await tester.tap(find.byKey(const Key('alert_detail_view_on_map')));
      expect(mapTapped, isTrue);

      await tester.tap(find.text('Copy Summary'));
      expect(copyTapped, isTrue);
    });
  });

  group(
      'Unified USER_ALERTS sparse patches, offline dirty queue, customSoundUri isolation & sign-out',
      () {
    test(
        'tier edit and quiet hours toggle send isolated sparse patches to PUT /api/me/alerts',
        () async {
      final putBodies = <Map<String, dynamic>>[];
      final serverAlerts = <String, dynamic>{
        'quietHours': const QuietHoursConfig().toJson(),
        'displayRollup': true,
        'mobileAlertProfile': MobileAlertProfile.defaults().toJson(),
      };

      ApiService.putJsonOverride = (path, body) async {
        expect(path, '/api/me/alerts');
        putBodies.add(Map<String, dynamic>.from(body));
        final patch = Map<String, dynamic>.from(body['alerts'] as Map);
        if (patch['quietHours'] is Map) {
          serverAlerts['quietHours'] = patch['quietHours'];
        }
        if (patch['mobileAlertProfile'] is Map) {
          final profPatch =
              Map<String, dynamic>.from(patch['mobileAlertProfile'] as Map);
          final existingProf = Map<String, dynamic>.from(
              serverAlerts['mobileAlertProfile'] as Map);
          if (profPatch['tiers'] is Map) {
            final existingTiers =
                Map<String, dynamic>.from(existingProf['tiers'] as Map);
            existingTiers
                .addAll(Map<String, dynamic>.from(profPatch['tiers'] as Map));
            existingProf['tiers'] = existingTiers;
          }
          serverAlerts['mobileAlertProfile'] = existingProf;
        }
        return {'success': true, 'alerts': serverAlerts};
      };

      // 1. Edit Critical tier volume
      final critical =
          AlertProfileService.instance.profile.tiers[AlertTierKey.critical]!;
      final tierOk = await AlertProfileService.instance.updateTier(
        AlertTierKey.critical,
        critical.copyWith(overrideVolume: 0.7),
      );
      expect(tierOk, isTrue);
      expect(putBodies.length, 1);
      final tierAlertsPatch = putBodies[0]['alerts'] as Map<String, dynamic>;
      expect(tierAlertsPatch.keys.toList(), ['mobileAlertProfile']);
      final tiersPatch =
          (tierAlertsPatch['mobileAlertProfile'] as Map)['tiers'] as Map;
      expect(tiersPatch.keys.toList(), ['critical']);

      // 2. Toggle Quiet Hours — must NOT include mobileAlertProfile in the sparse patch
      final qhOk = await SettingsStore.instance.updateQuietHours(
        const QuietHoursConfig(
            enabled: true, startTime: '21:00', endTime: '07:00'),
      );
      expect(qhOk, isTrue);
      expect(putBodies.length, 2);
      final qhAlertsPatch = putBodies[1]['alerts'] as Map<String, dynamic>;
      expect(qhAlertsPatch.keys.toList(), ['quietHours']);
      expect(qhAlertsPatch.containsKey('mobileAlertProfile'), isFalse);

      // Both edits preserved on client & server
      expect(SettingsStore.instance.quietHoursNotifier.value.enabled, isTrue);
      expect(
          AlertProfileService
              .instance.profile.tiers[AlertTierKey.critical]?.overrideVolume,
          0.7);
      expect(SettingsStore.instance.syncStateNotifier.value,
          SettingsSyncState.synced);
    });

    test(
        'offline dirty-patch queue persists unpushed edits and flushes before pull on reconnect',
        () async {
      final callOrder = <String>[];

      // Offline: PUT fails
      ApiService.putJsonOverride = (path, body) async {
        callOrder.add('PUT:$path');
        return null;
      };

      final okOffline = await SettingsStore.instance.updateDisplayRollup(false);
      expect(okOffline, isFalse);
      expect(SettingsStore.instance.syncStateNotifier.value,
          SettingsSyncState.pendingSync);
      expect(SettingsStore.instance.hasPendingAlertPatches, isTrue);

      final prefs = await SharedPreferences.getInstance();
      final pendingRaw =
          prefs.getString(SettingsStore.prefPendingAlertsPatchKey);
      expect(pendingRaw, isNotNull);
      expect(jsonDecode(pendingRaw!), {'displayRollup': false});

      // Reconnect: PUT succeeds, then GET /api/me/alerts pulls remote profile and caches it
      callOrder.clear();
      final remoteProfile = MobileAlertProfile.defaults().copyWith(
        tiers: {
          ...MobileAlertProfile.defaults().tiers,
          AlertTierKey.urgent: MobileAlertProfile.defaults()
              .tiers[AlertTierKey.urgent]!
              .copyWith(overrideVolume: 0.9),
        },
      );
      ApiService.putJsonOverride = (path, body) async {
        callOrder.add('PUT:$path');
        expect((body['alerts'] as Map)['displayRollup'], isFalse);
        return {
          'success': true,
          'alerts': {
            'displayRollup': false,
            'mobileAlertProfile': remoteProfile.toJson(),
          },
        };
      };
      ApiService.getJsonOverride = (path) async {
        callOrder.add('GET:$path');
        if (path == '/api/me/alerts') {
          return {
            'alerts': {
              'displayRollup': false,
              'mobileAlertProfile': remoteProfile.toJson(),
            },
          };
        }
        return {'contacts': {}};
      };

      final synced = await SettingsStore.instance.syncAll();
      expect(synced, isTrue);
      expect(callOrder.first, 'PUT:/api/me/alerts');
      expect(callOrder, contains('GET:/api/me/alerts'));
      expect(SettingsStore.instance.hasPendingAlertPatches, isFalse);
      expect(SettingsStore.instance.syncStateNotifier.value,
          SettingsSyncState.synced);
      expect(prefs.getString(SettingsStore.prefPendingAlertsPatchKey), isNull);

      // Synced profile is persisted into AlertProfileService cache
      final cachedProfileRaw = prefs.getString(AlertProfileService.prefKey);
      expect(cachedProfileRaw, isNotNull);
      expect(
          AlertProfileService
              .instance.profile.tiers[AlertTierKey.urgent]?.overrideVolume,
          0.9);
    });

    test(
        'customSoundUri is excluded from toJson and preserved device-locally across remote syncs',
        () async {
      final critical =
          MobileAlertProfile.defaults().tiers[AlertTierKey.critical]!.copyWith(
                soundType: SoundSourceType.custom,
                soundId: 'eas_attention',
                customSoundUri: 'content://media/external/audio/media/99',
              );
      final serialized = critical.toJson();
      expect(serialized.containsKey('customSoundUri'), isFalse);
      expect(serialized['soundId'], 'eas_attention');

      Map<String, dynamic>? sentPayload;
      ApiService.putJsonOverride = (path, body) async {
        sentPayload = body;
        return {
          'success': true,
          'alerts': {
            'mobileAlertProfile': MobileAlertProfile.defaults().copyWith(
              tiers: {
                ...MobileAlertProfile.defaults().tiers,
                AlertTierKey.critical: critical,
              },
            ).toJson(),
          },
        };
      };

      await AlertProfileService.instance
          .updateTier(AlertTierKey.critical, critical);
      final sentTier = ((sentPayload!['alerts'] as Map)['mobileAlertProfile']
          as Map)['tiers']['critical'] as Map;
      expect(sentTier.containsKey('customSoundUri'), isFalse);

      // Local SharedPreferences map keeps the URI and re-attaches it after remote sync
      final prefs = await SharedPreferences.getInstance();
      final localSoundsRaw =
          prefs.getString(AlertProfileService.prefCustomSoundsKey);
      expect(localSoundsRaw, isNotNull);
      expect((jsonDecode(localSoundsRaw!) as Map)['critical'],
          'content://media/external/audio/media/99');

      await AlertProfileService.instance
          .applySyncedProfile(MobileAlertProfile.defaults());
      expect(
        AlertProfileService
            .instance.profile.tiers[AlertTierKey.critical]?.customSoundUri,
        'content://media/external/audio/media/99',
      );
    });

    testWidgets(
        'AlertTiersScreen syncs on open and renders Sync Status Bar and scope badges',
        (tester) async {
      var getAlertsCalled = 0;
      ApiService.getJsonOverride = (path) async {
        if (path == '/api/me/alerts') {
          getAlertsCalled++;
          return {
            'alerts': {
              'quietHours': const QuietHoursConfig(enabled: true).toJson(),
              'mobileAlertProfile': MobileAlertProfile.defaults().toJson(),
            },
          };
        }
        return {'contacts': {}};
      };

      await tester.pumpWidget(
        MaterialApp(
          theme: MissionControlTheme.darkTheme,
          home: const AlertTiersScreen(),
        ),
      );
      await tester.pumpAndSettle();

      expect(getAlertsCalled, greaterThanOrEqualTo(1));
      expect(
          find.byKey(const Key('alert_tiers_sync_status_bar')), findsOneWidget);
      expect(
          find.byKey(const Key('alert_tiers_sync_now_button')), findsOneWidget);
      expect(find.textContaining('Synced to account'), findsWidgets);
      expect(find.text('This device only'), findsOneWidget);

      // Verify offline pending state updates top sync bar
      SettingsStore.instance.syncStateNotifier.value =
          SettingsSyncState.pendingSync;
      await tester.pump();
      expect(find.text('Pending sync · Saved on this device'), findsOneWidget);

      SettingsStore.instance.syncStateNotifier.value = SettingsSyncState.synced;
      await tester.pump();

      await tester.scrollUntilVisible(
        find.text('CRITICAL TIER'),
        300,
        scrollable: find.byType(Scrollable).first,
      );
      await tester.tap(find.text('CRITICAL TIER'));
      await tester.pumpAndSettle();
      await tester.scrollUntilVisible(
        find.textContaining('This device only · Fallback:'),
        300,
        scrollable: find.byType(Scrollable).first,
      );
      expect(find.textContaining('This device only · Fallback: Attention Tone'),
          findsOneWidget);
    });

    test(
        'AuthService.signOut unregisters FCM token before clearing auth token and wipes local caches',
        () async {
      await ApiService.setAuthToken('valid-token-abc');
      PushService.instance.fcmToken.value = 'fcm-device-token-999';
      final prefs = await SharedPreferences.getInstance();
      await prefs.setString(AlertProfileService.prefKey,
          jsonEncode(MobileAlertProfile.defaults().toJson()));
      await prefs.setString(
          SettingsStore.prefAlertsKey, jsonEncode({'displayRollup': false}));
      await prefs.setString(
          SettingsStore.prefContactsKey, jsonEncode({'contacts': {}}));
      await prefs.setString(SettingsStore.prefPendingAlertsPatchKey,
          jsonEncode({'displayRollup': false}));
      SettingsStore.instance.displayRollupNotifier.value = false;
      SettingsStore.instance.syncStateNotifier.value =
          SettingsSyncState.pendingSync;

      String? unregisteredToken;
      String? tokenDuringUnregister;
      ApiService.unregisterDevicePushTokenOverride = (token) async {
        unregisteredToken = token;
        tokenDuringUnregister = await ApiService.getAuthToken();
        return true;
      };

      await AuthService.instance.signOut();

      expect(unregisteredToken, 'fcm-device-token-999');
      expect(tokenDuringUnregister, 'valid-token-abc');
      expect(await ApiService.getAuthToken(), isEmpty);
      expect(PushService.instance.fcmToken.value, isNull);
      expect(prefs.getString(AlertProfileService.prefKey), isNull);
      expect(prefs.getString(SettingsStore.prefAlertsKey), isNull);
      expect(prefs.getString(SettingsStore.prefContactsKey), isNull);
      expect(prefs.getString(SettingsStore.prefPendingAlertsPatchKey), isNull);
      expect(SettingsStore.instance.displayRollupNotifier.value, isTrue);
      expect(SettingsStore.instance.syncStateNotifier.value,
          SettingsSyncState.synced);
      expect(SettingsStore.instance.hasPendingAlertPatches, isFalse);
    });
  });

  group('StitchTestDiagnosticStrip inline test diagnostics', () {
    testWidgets(
        'renders Passed, Failed with Configure recovery, and Testing states',
        (tester) async {
      bool configureTapped = false;
      final nowIso = DateTime.now().toIso8601String();

      await tester.pumpWidget(
        MaterialApp(
          theme: MissionControlTheme.darkTheme,
          home: Scaffold(
            body: Column(
              children: [
                StitchTestDiagnosticStrip(
                  result: {
                    'success': true,
                    'latencyMs': 184,
                    'checkedAt': nowIso,
                    'message': 'HTTP 200 OK from api.weather.gov',
                  },
                ),
                StitchTestDiagnosticStrip(
                  result: {
                    'success': false,
                    'latencyMs': 12,
                    'checkedAt': nowIso,
                    'message':
                        'Missing AirNow API key. Add a key in Configure and retry.',
                  },
                  onConfigure: () => configureTapped = true,
                ),
                const StitchTestDiagnosticStrip(
                  result: null,
                  isTesting: true,
                ),
              ],
            ),
          ),
        ),
      );

      expect(find.textContaining('Passed', findRichText: true), findsOneWidget);
      expect(find.textContaining('184 ms', findRichText: true), findsOneWidget);
      expect(
          find.textContaining('HTTP 200 OK from api.weather.gov',
              findRichText: true),
          findsOneWidget);
      expect(find.textContaining('Failed', findRichText: true), findsOneWidget);
      expect(find.textContaining('Missing AirNow API key', findRichText: true),
          findsOneWidget);
      expect(
          find.text('Testing… · Verifying live connectivity'), findsOneWidget);

      final configureBtnFinder = find.widgetWithText(TextButton, 'Configure');
      expect(configureBtnFinder, findsOneWidget);
      final configureBtnSize = tester.getSize(configureBtnFinder);
      expect(configureBtnSize.width,
          greaterThanOrEqualTo(AppThemeTokens.minTouchTarget));
      expect(configureBtnSize.height,
          greaterThanOrEqualTo(AppThemeTokens.minTouchTarget));

      await tester.tap(find.text('Configure'));
      expect(configureTapped, isTrue);
    });

    testWidgets(
        'StitchHelpButton enforces 44x44 minimum touch target and >= 12px guide text',
        (tester) async {
      await tester.pumpWidget(
        MaterialApp(
          theme: MissionControlTheme.darkTheme,
          home: const Scaffold(
            body: Center(
              child: StitchHelpButton(
                title: 'USGS Earthquakes',
                description: 'Real-time seismic feed.',
                helpText: 'Polled every 5 minutes.',
                badgeLabel: 'usgs',
              ),
            ),
          ),
        ),
      );

      final helpFinder = find.byType(StitchHelpButton);
      expect(helpFinder, findsOneWidget);
      final helpSize = tester.getSize(helpFinder);
      expect(
          helpSize.width, greaterThanOrEqualTo(AppThemeTokens.minTouchTarget));
      expect(
          helpSize.height, greaterThanOrEqualTo(AppThemeTokens.minTouchTarget));

      await tester.tap(helpFinder);
      await tester.pumpAndSettle();

      for (final widget in tester.widgetList<Text>(find.byType(Text))) {
        final fontSize = widget.style?.fontSize;
        if (fontSize != null) {
          expect(fontSize, greaterThanOrEqualTo(AppThemeTokens.minFontSize));
        }
      }
    });
  });

  group('AdminDispatchersTabContent drill confirmation & dispatchResult', () {
    Future<void> pumpAdminDispatchers(WidgetTester tester) async {
      ApiService.getJsonOverride = (path) async {
        if (path == '/api/admin/dispatchers') {
          return {
            'dispatchers': {
              'push': {'configured': true},
              'email': {'enabled': false, 'provider': 'ses'},
            },
          };
        }
        return {};
      };
      await tester.pumpWidget(
        MaterialApp(
          theme: MissionControlTheme.darkTheme,
          home: const Scaffold(body: AdminDispatchersTabContent()),
        ),
      );
      await tester.pumpAndSettle();
      await tester.scrollUntilVisible(
        find.text('Simulated Alert Drill'),
        300,
        scrollable: find.byType(Scrollable).first,
      );
      await tester.pumpAndSettle();
    }

    testWidgets('canceling drill confirmation dialog sends no POST request',
        (tester) async {
      var postCount = 0;
      ApiService.postJsonOverride = (path, body) async {
        postCount++;
        return {'success': true, 'dispatchResult': []};
      };

      await pumpAdminDispatchers(tester);
      await tester.tap(find.widgetWithText(OutlinedButton, 'Launch'));
      await tester.pumpAndSettle();

      expect(find.text('Dispatch Emergency Drill'), findsOneWidget);
      expect(
        find.textContaining('your enabled notification channels'),
        findsOneWidget,
      );
      await tester.tap(find.widgetWithText(TextButton, 'Cancel'));
      await tester.pumpAndSettle();

      expect(find.byType(AlertDialog), findsNothing);
      expect(postCount, 0);
    });

    testWidgets(
        'confirming drill disables Launch while in flight and blocks duplicate taps',
        (tester) async {
      final completer = Completer<Map<String, dynamic>>();
      var postCount = 0;
      ApiService.postJsonOverride = (path, body) {
        if (path == '/api/admin/drill') {
          postCount++;
          return completer.future;
        }
        return Future.value({'success': true});
      };

      await pumpAdminDispatchers(tester);
      await tester.tap(find.widgetWithText(OutlinedButton, 'Launch'));
      await tester.pumpAndSettle();
      await tester.tap(find.widgetWithText(ElevatedButton, 'Dispatch Drill'));
      await tester.pump();

      expect(postCount, 1);
      final busyBtn = tester.widget<OutlinedButton>(
        find.widgetWithText(OutlinedButton, 'Dispatching...'),
      );
      expect(busyBtn.onPressed, isNull);

      await tester.tap(find.widgetWithText(OutlinedButton, 'Dispatching...'));
      await tester.pump();
      expect(postCount, 1);

      completer.complete({
        'success': true,
        'dispatchResult': [
          {'channel': 'fcm', 'success': true},
        ],
      });
      await tester.pumpAndSettle();

      expect(find.widgetWithText(OutlinedButton, 'Launch'), findsOneWidget);
      expect(find.text('Drill sent to Mobile Push.'), findsOneWidget);
    });

    testWidgets('reports partial success and failure channels together',
        (tester) async {
      ApiService.postJsonOverride = (path, body) async => {
            'success': true,
            'dispatchResult': [
              {'channel': 'fcm', 'success': true},
              {'channel': 'email', 'success': false, 'error': 'SMTP rejected'},
            ],
          };

      await pumpAdminDispatchers(tester);
      await tester.tap(find.widgetWithText(OutlinedButton, 'Launch'));
      await tester.pumpAndSettle();
      await tester.tap(find.widgetWithText(ElevatedButton, 'Dispatch Drill'));
      await tester.pumpAndSettle();

      expect(
        find.text('Drill sent to Mobile Push, but failed on Email.'),
        findsOneWidget,
      );
    });

    testWidgets('reports no phone registered when FCM returns waiting',
        (tester) async {
      ApiService.postJsonOverride = (path, body) async => {
            'success': true,
            'dispatchResult': [
              {
                'channel': 'fcm',
                'success': false,
                'waiting': true,
                'reason': 'Waiting for a phone',
              },
            ],
          };

      await pumpAdminDispatchers(tester);
      await tester.tap(find.widgetWithText(OutlinedButton, 'Launch'));
      await tester.pumpAndSettle();
      await tester.tap(find.widgetWithText(ElevatedButton, 'Dispatch Drill'));
      await tester.pumpAndSettle();

      expect(
        find.text(
            'Drill not delivered: no phone registered to receive push alerts.'),
        findsOneWidget,
      );
    });

    testWidgets('reports muted devices when FCM is skipped as muted',
        (tester) async {
      ApiService.postJsonOverride = (path, body) async => {
            'success': true,
            'dispatchResult': [
              {
                'channel': 'fcm',
                'success': false,
                'skipped': true,
                'reason': 'all_devices_muted',
              },
            ],
          };

      await pumpAdminDispatchers(tester);
      await tester.tap(find.widgetWithText(OutlinedButton, 'Launch'));
      await tester.pumpAndSettle();
      await tester.tap(find.widgetWithText(ElevatedButton, 'Dispatch Drill'));
      await tester.pumpAndSettle();

      expect(
        find.text('Drill skipped: all registered devices are muted.'),
        findsOneWidget,
      );
    });

    testWidgets('reports failed channel and HTTP failure clearly',
        (tester) async {
      ApiService.postJsonOverride = (path, body) async => {
            'success': true,
            'dispatchResult': [
              {'channel': 'email', 'success': false, 'error': 'timeout'},
            ],
          };

      await pumpAdminDispatchers(tester);
      await tester.tap(find.widgetWithText(OutlinedButton, 'Launch'));
      await tester.pumpAndSettle();
      await tester.tap(find.widgetWithText(ElevatedButton, 'Dispatch Drill'));
      await tester.pumpAndSettle();

      expect(find.text('Drill failed on Email.'), findsOneWidget);

      ScaffoldMessenger.of(
              tester.element(find.byType(AdminDispatchersTabContent)))
          .clearSnackBars();
      await tester.pumpAndSettle();

      ApiService.postJsonOverride = (path, body) async => {
            'success': false,
            'message': 'Network error contacting server.',
          };
      await tester.tap(find.widgetWithText(OutlinedButton, 'Launch'));
      await tester.pumpAndSettle();
      await tester.tap(find.widgetWithText(ElevatedButton, 'Dispatch Drill'));
      await tester.pumpAndSettle();

      expect(find.text('Network error contacting server.'), findsOneWidget);
    });
  });

  group('AdminFeedsTabContent domain_whitelist allowedDomains', () {
    Future<void> pumpAdminFeeds(
      WidgetTester tester, {
      String policy = 'invite_only',
      String allowedDomains = '',
      Size? surfaceSize,
      double textScale = 1.0,
    }) async {
      if (surfaceSize != null) {
        tester.view.physicalSize = surfaceSize;
        tester.view.devicePixelRatio = 1.0;
        addTearDown(tester.view.reset);
      }
      if (textScale != 1.0) {
        tester.platformDispatcher.textScaleFactorTestValue = textScale;
        addTearDown(tester.platformDispatcher.clearAllTestValues);
      }
      ApiService.getJsonOverride = (path) async {
        if (path == '/api/admin/feeds') {
          return {
            'feeds': {
              'feeds': {
                'nws': {'enabled': true}
              },
              'feedStaleThresholdMinutes': 20,
              'auth': {
                'policy': policy,
                'allowedDomains': allowedDomains,
              },
            },
          };
        }
        return {};
      };
      await tester.pumpWidget(
        MaterialApp(
          theme: MissionControlTheme.darkTheme,
          home: const Scaffold(body: AdminFeedsTabContent()),
        ),
      );
      await tester.pumpAndSettle();
      await tester.scrollUntilVisible(
        find.text('System Policy & Outage Threshold'),
        300,
        scrollable: find.byType(Scrollable).first,
      );
      await tester.pumpAndSettle();
    }

    testWidgets(
        'selecting Domain Whitelist keeps draft state, validates non-empty, normalizes, and saves atomically',
        (tester) async {
      final putCalls = <Map<String, dynamic>>[];
      ApiService.putJsonOverride = (path, body) async {
        if (path == '/api/admin/feeds') {
          putCalls.add(body);
          return {
            'success': true,
            'feeds': {
              'feeds': {
                'nws': {'enabled': true}
              },
              'feedStaleThresholdMinutes': 20,
              'auth': body['auth'],
            },
          };
        }
        return {'success': true};
      };

      await pumpAdminFeeds(
        tester,
        policy: 'invite_only',
        allowedDomains: 'existing.gov',
      );

      // Select Domain Whitelist from dropdown
      final dropdown = find.byType(DropdownButtonFormField<String>);
      await tester.ensureVisible(dropdown);
      await tester.tap(dropdown);
      await tester.pumpAndSettle();
      await tester.tap(find.text('Domain Whitelist').last);
      await tester.pumpAndSettle();

      // Must NOT save immediately
      expect(putCalls, isEmpty);

      final domainsField =
          find.byKey(const Key('admin_feeds_allowed_domains_field'));
      final saveButton =
          find.byKey(const Key('admin_feeds_save_domains_button'));
      expect(domainsField, findsOneWidget);
      expect(saveButton, findsOneWidget);

      // Pre-populated with existing domains
      expect(tester.widget<TextField>(domainsField).controller?.text,
          'existing.gov');

      // Clearing to whitespace / lone @ must block saving
      await tester.enterText(domainsField, ' , @ , @@ ');
      await tester.scrollUntilVisible(
        saveButton,
        200,
        scrollable: find.byType(Scrollable).first,
      );
      await tester.pumpAndSettle();
      await tester.tap(saveButton);
      await tester.pumpAndSettle();
      expect(putCalls, isEmpty);
      expect(
        find.text('Enter at least one valid email domain before saving.'),
        findsOneWidget,
      );

      // Something that isn't a domain must block saving too
      await tester.enterText(domainsField, 'example.gov, foo');
      await tester.pumpAndSettle();
      await tester.tap(saveButton);
      await tester.pumpAndSettle();
      expect(putCalls, isEmpty);
      expect(find.text('Not a valid email domain: foo'), findsOneWidget);

      // Valid input with spaces, capitals, leading @, and duplicates saves atomically
      await tester.enterText(
          domainsField, ' @Example.GOV, ops.test.org , @example.gov , ');
      await tester.scrollUntilVisible(
        saveButton,
        200,
        scrollable: find.byType(Scrollable).first,
      );
      await tester.pumpAndSettle();
      await tester.tap(saveButton);
      await tester.pumpAndSettle();

      expect(putCalls.length, 1);
      expect(putCalls.first, {
        'auth': {
          'policy': 'domain_whitelist',
          'allowedDomains': 'example.gov, ops.test.org',
        },
      });
      expect(tester.widget<TextField>(domainsField).controller?.text,
          'example.gov, ops.test.org');
    });

    testWidgets(
        'allowedDomains input renders without overflow at 320x640 with 1.5x text scale',
        (tester) async {
      await pumpAdminFeeds(
        tester,
        policy: 'domain_whitelist',
        allowedDomains: 'example.gov, ops.test.org',
        surfaceSize: const Size(320, 640),
        textScale: 1.5,
      );

      final domainsField =
          find.byKey(const Key('admin_feeds_allowed_domains_field'));
      final saveButton =
          find.byKey(const Key('admin_feeds_save_domains_button'));
      await tester.scrollUntilVisible(
        saveButton,
        200,
        scrollable: find.byType(Scrollable).first,
      );
      await tester.pumpAndSettle();

      expect(domainsField, findsOneWidget);
      expect(saveButton, findsOneWidget);
    });
  });

  group('Non-destructive mobile feed toggles, Mixed pill & admin feedStatus',
      () {
    Future<void> pumpAlertSettings(WidgetTester tester) async {
      await tester.pumpWidget(
        MaterialApp(
          theme: MissionControlTheme.darkTheme,
          home: const SettingsScreen(),
        ),
      );
      await tester.pumpAndSettle();
    }

    testWidgets(
        'toggling feed off then on preserves mixed categoryDefaults and eventOverrides with exactly 1 PUT per tap',
        (tester) async {
      final base = MobileAlertProfile.defaults();
      final mixedProfile = base.copyWith(
        categoryDefaults: {
          ...base.categoryDefaults,
          'nws_severe': AlertTierKey.critical,
          'nws_tropical': AlertTierKey.urgent,
          'nws_flood': AlertTierKey.standard,
          'nws_winter': AlertTierKey.subtle,
          'nws_fire_wind': AlertTierKey.off,
          'nws_marine_other': AlertTierKey.subtle,
        },
        eventOverrides: {
          ...base.eventOverrides,
          'nws:Tornado Warning': AlertTierKey.critical,
          'nws:Wind Advisory': AlertTierKey.urgent,
        },
      );
      AlertProfileService.instance.profileNotifier.value = mixedProfile;
      SettingsStore.instance.rawAlertsNotifier.value = {
        'feeds': {
          'nws': {'enabled': true},
        },
        'mobileAlertProfile': mixedProfile.toJson(),
      };

      final putBodies = <Map<String, dynamic>>[];
      ApiService.putJsonOverride = (path, body) async {
        expect(path, '/api/me/alerts');
        putBodies.add(Map<String, dynamic>.from(body));
        final patch = Map<String, dynamic>.from(body['alerts'] as Map);
        final current = Map<String, dynamic>.from(
            SettingsStore.instance.rawAlertsNotifier.value);
        final mergedFeeds = <String, dynamic>{
          if (current['feeds'] is Map)
            ...Map<String, dynamic>.from(current['feeds'] as Map),
          if (patch['feeds'] is Map)
            ...Map<String, dynamic>.from(patch['feeds'] as Map),
        };
        return {
          'alerts': {
            ...current,
            'feeds': mergedFeeds,
            'mobileAlertProfile': mixedProfile.toJson(),
          },
        };
      };

      await pumpAlertSettings(tester);

      final nwsSwitchFinder = find.byKey(const Key('stitch_feed_switch_nws'));
      await tester.scrollUntilVisible(
        nwsSwitchFinder,
        200,
        scrollable: find.byType(Scrollable).first,
      );
      await tester.pumpAndSettle();
      expect(tester.widget<Switch>(nwsSwitchFinder).value, isTrue);

      // Tap 1: Turn NWS off -> exactly 1 PUT with only feeds.nws.enabled: false
      await tester.tap(nwsSwitchFinder);
      await tester.pumpAndSettle();

      expect(putBodies.length, 1);
      expect(putBodies[0], {
        'alerts': {
          'feeds': {
            'nws': {'enabled': false},
          },
        },
      });
      expect(tester.widget<Switch>(nwsSwitchFinder).value, isFalse);
      expect(
        AlertProfileService.instance.profile.categoryDefaults['nws_severe'],
        AlertTierKey.critical,
      );
      expect(
        AlertProfileService.instance.profile.categoryDefaults['nws_flood'],
        AlertTierKey.standard,
      );
      expect(
        AlertProfileService
            .instance.profile.eventOverrides['nws:Wind Advisory'],
        AlertTierKey.urgent,
      );

      // Tap 2: Turn NWS back on -> exactly 1 PUT with only feeds.nws.enabled: true
      await tester.tap(nwsSwitchFinder);
      await tester.pumpAndSettle();

      expect(putBodies.length, 2);
      expect(putBodies[1], {
        'alerts': {
          'feeds': {
            'nws': {'enabled': true},
          },
        },
      });
      expect(tester.widget<Switch>(nwsSwitchFinder).value, isTrue);
      expect(
        AlertProfileService.instance.profile.categoryDefaults['nws_severe'],
        AlertTierKey.critical,
      );
      expect(
        AlertProfileService.instance.profile.categoryDefaults['nws_winter'],
        AlertTierKey.subtle,
      );
      expect(
        AlertProfileService.instance.profile.categoryDefaults['nws_fire_wind'],
        AlertTierKey.off,
      );
      expect(
        AlertProfileService
            .instance.profile.categoryDefaults['nws_marine_other'],
        AlertTierKey.subtle,
      );
      expect(
        AlertProfileService
            .instance.profile.eventOverrides['nws:Wind Advisory'],
        AlertTierKey.urgent,
      );
    });

    testWidgets(
        'legacy all-Off NWS state shows switch off and restores each category catalog default in 1 atomic PUT on toggle-on',
        (tester) async {
      final base = MobileAlertProfile.defaults();
      final allOffNws = base.copyWith(
        categoryDefaults: {
          ...base.categoryDefaults,
          'nws_severe': AlertTierKey.off,
          'nws_tropical': AlertTierKey.off,
          'nws_flood': AlertTierKey.off,
          'nws_winter': AlertTierKey.off,
          'nws_fire_wind': AlertTierKey.off,
          'nws_marine_other': AlertTierKey.off,
        },
      );
      AlertProfileService.instance.profileNotifier.value = allOffNws;
      // Even though feeds.nws.enabled is true, all mapped categories are off (legacy state)
      SettingsStore.instance.rawAlertsNotifier.value = {
        'feeds': {
          'nws': {'enabled': true},
        },
        'mobileAlertProfile': allOffNws.toJson(),
      };

      final putBodies = <Map<String, dynamic>>[];
      ApiService.putJsonOverride = (path, body) async {
        expect(path, '/api/me/alerts');
        putBodies.add(Map<String, dynamic>.from(body));
        final patch = Map<String, dynamic>.from(body['alerts'] as Map);
        final catsPatch = Map<String, dynamic>.from(
            (patch['mobileAlertProfile'] as Map)['categoryDefaults'] as Map);
        return {
          'alerts': {
            'feeds': patch['feeds'],
            'mobileAlertProfile': {
              ...allOffNws.toJson(),
              'categoryDefaults': {
                ...allOffNws.toJson()['categoryDefaults'] as Map,
                ...catsPatch,
              },
            },
          },
        };
      };

      await pumpAlertSettings(tester);

      final nwsSwitchFinder = find.byKey(const Key('stitch_feed_switch_nws'));
      await tester.scrollUntilVisible(
        nwsSwitchFinder,
        200,
        scrollable: find.byType(Scrollable).first,
      );
      await tester.pumpAndSettle();

      // Switch renders OFF due to legacy all-Off state
      expect(tester.widget<Switch>(nwsSwitchFinder).value, isFalse);

      // Turning on sends 1 atomic PUT restoring each category's own catalog default
      await tester.tap(nwsSwitchFinder);
      await tester.pumpAndSettle();

      expect(putBodies.length, 1);
      expect(putBodies[0], {
        'alerts': {
          'feeds': {
            'nws': {'enabled': true},
          },
          'mobileAlertProfile': {
            'categoryDefaults': {
              'nws_severe': 'urgent',
              'nws_tropical': 'urgent',
              'nws_flood': 'urgent',
              'nws_winter': 'standard',
              'nws_fire_wind': 'standard',
              'nws_marine_other': 'subtle',
            },
          },
        },
      });
      expect(tester.widget<Switch>(nwsSwitchFinder).value, isTrue);
    });

    testWidgets(
        'collapsed NWS card displays Mixed when categories differ and updates all 6 categories including nws_marine_other in 1 PUT',
        (tester) async {
      // Seed feedCatalog with NWS categories including nws_marine_other
      SettingsStore.instance.feedCatalogNotifier.value =
          CatalogGuideStore.fromJson([
        {
          'id': 'nws',
          'label': 'NWS Weather.gov',
          'categories': [
            {'id': 'nws_severe', 'label': 'Severe', 'defaultLevel': 'urgent'},
            {
              'id': 'nws_tropical',
              'label': 'Tropical',
              'defaultLevel': 'urgent'
            },
            {'id': 'nws_flood', 'label': 'Flood', 'defaultLevel': 'urgent'},
            {'id': 'nws_winter', 'label': 'Winter', 'defaultLevel': 'standard'},
            {
              'id': 'nws_fire_wind',
              'label': 'Fire & Wind',
              'defaultLevel': 'standard'
            },
            {
              'id': 'nws_marine_other',
              'label': 'Marine & Other',
              'defaultLevel': 'subtle'
            },
          ],
        },
      ]);

      final putBodies = <Map<String, dynamic>>[];
      ApiService.putJsonOverride = (path, body) async {
        expect(path, '/api/me/alerts');
        putBodies.add(Map<String, dynamic>.from(body));
        final patch = Map<String, dynamic>.from(body['alerts'] as Map);
        final catsPatch = Map<String, dynamic>.from(
            (patch['mobileAlertProfile'] as Map)['categoryDefaults'] as Map);
        return {
          'alerts': {
            'mobileAlertProfile': {
              ...AlertProfileService.instance.profile.toJson(),
              'categoryDefaults': {
                ...AlertProfileService.instance.profile
                    .toJson()['categoryDefaults'] as Map,
                ...catsPatch,
              },
            },
          },
        };
      };

      await pumpAlertSettings(tester);

      // Collapse NWS card (expanded by default) so the header pill appears
      final nwsHeader = find.byKey(const Key('stitch_feed_header_nws'));
      await tester.scrollUntilVisible(
        nwsHeader,
        200,
        scrollable: find.byType(Scrollable).first,
      );
      await tester.pumpAndSettle();
      await tester.tap(nwsHeader);
      await tester.pumpAndSettle();

      final nwsPill = find.byKey(const Key('stitch_feed_tier_pill_nws'));
      expect(nwsPill, findsOneWidget);
      // Default NWS categories are urgent/standard/subtle -> shows Mixed
      expect(
        find.descendant(of: nwsPill, matching: find.text('Mixed')),
        findsOneWidget,
      );

      // Open tier picker sheet and select Urgent
      await tester.tap(nwsPill);
      await tester.pumpAndSettle();
      await tester.tap(find.text('Urgent').last);
      await tester.pumpAndSettle();

      expect(putBodies.length, 1);
      expect(putBodies[0], {
        'alerts': {
          'mobileAlertProfile': {
            'categoryDefaults': {
              'nws_severe': 'urgent',
              'nws_tropical': 'urgent',
              'nws_flood': 'urgent',
              'nws_winter': 'urgent',
              'nws_fire_wind': 'urgent',
              'nws_marine_other': 'urgent',
            },
          },
        },
      });
      // Pill now shows Urgent instead of Mixed
      expect(
        find.descendant(of: nwsPill, matching: find.text('Urgent')),
        findsOneWidget,
      );
    });

    testWidgets('choosing a level for a switched-off source also turns it on',
        (tester) async {
      SettingsStore.instance.rawAlertsNotifier.value = {
        'feeds': {
          'usgs': {'enabled': false},
        },
      };
      final putBodies = <Map<String, dynamic>>[];
      ApiService.putJsonOverride = (path, body) async {
        putBodies.add(Map<String, dynamic>.from(body));
        return {'success': true};
      };
      await pumpAlertSettings(tester);
      final pill = find.byKey(const Key('stitch_feed_tier_pill_usgs'));
      await tester.scrollUntilVisible(pill, 200,
          scrollable: find.byType(Scrollable).first);
      await tester.pumpAndSettle();
      if (pill.evaluate().isEmpty) fail('level pill not shown');

      Future<void> choose(String level) async {
        await tester.tap(pill);
        await tester.pumpAndSettle();
        await tester.ensureVisible(find.text(level).last);
        await tester.pumpAndSettle();
        await tester.tap(find.text(level).last);
        await tester.pumpAndSettle();
      }

      await choose('Off');
      expect(putBodies, isEmpty);

      await choose('Urgent');
      expect(putBodies, [
        {
          'alerts': {
            'feeds': {
              'usgs': {'enabled': true},
            },
            'mobileAlertProfile': {
              'categoryDefaults': {'usgs': 'urgent'},
            },
          },
        },
      ]);
      expect(
        tester
            .widget<Switch>(find.byKey(const Key('stitch_feed_switch_usgs')))
            .value,
        isTrue,
      );
    });

    testWidgets(
        'SettingsStore stores and caches feedStatus from GET /api/me/alerts and SettingsScreen disables admin-disabled feed',
        (tester) async {
      ApiService.getJsonOverride = (path) async {
        if (path == '/api/me/alerts') {
          return {
            'alerts': {
              'feeds': {
                'nws': {'enabled': true},
                'usgs': {'enabled': true},
              },
            },
            'feedStatus': {
              'nws': {'enabled': true},
              'usgs': {'enabled': false},
            },
          };
        }
        return null;
      };

      final synced = await SettingsStore.instance.syncAll();
      expect(synced, isTrue);
      expect(SettingsStore.instance.isFeedDisabledByAdmin('usgs'), isTrue);
      expect(SettingsStore.instance.isFeedDisabledByAdmin('nws'), isFalse);

      // Verify persistence in SharedPreferences across reset + ensureCacheLoaded
      SettingsStore.instance.resetForTesting();
      await SettingsStore.instance.ensureCacheLoaded();
      expect(SettingsStore.instance.isFeedDisabledByAdmin('usgs'), isTrue);
      expect(SettingsStore.instance.isFeedDisabledByAdmin('nws'), isFalse);

      await pumpAlertSettings(tester);

      final usgsSwitch = find.byKey(const Key('stitch_feed_switch_usgs'));
      await tester.scrollUntilVisible(
        usgsSwitch,
        200,
        scrollable: find.byType(Scrollable).first,
      );
      await tester.pumpAndSettle();

      final switchWidget = tester.widget<Switch>(usgsSwitch);
      expect(switchWidget.value, isFalse);
      expect(switchWidget.onChanged, isNull);
      expect(find.text('Disabled by admin'), findsOneWidget);
      expect(find.byKey(const Key('stitch_feed_tier_pill_usgs')), findsNothing);
    });

    test(
        'offline feed toggle queues sparse patch in SettingsStore and flushes when connectivity returns',
        () async {
      SettingsStore.instance.rawAlertsNotifier.value = {
        'feeds': {
          'nws': {'enabled': true},
          'usgs': {'enabled': true},
        },
      };

      // Simulate offline: PUT returns null
      ApiService.putJsonOverride = (path, body) async => null;

      final savedOffline = await SettingsStore.instance.saveAlertsSlice({
        'feeds': {
          'nws': {'enabled': false},
        },
      });
      expect(savedOffline, isFalse);
      expect(SettingsStore.instance.isFeedEnabledForUser('nws'), isFalse);
      expect(SettingsStore.instance.hasPendingAlertPatches, isTrue);
      expect(SettingsStore.instance.syncStateNotifier.value,
          SettingsSyncState.pendingSync);
      expect(SettingsStore.instance.pendingAlertsPatchSnapshot, {
        'feeds': {
          'nws': {'enabled': false},
        },
      });

      // Connectivity returns: flush sends the queued sparse patch
      final flushedBodies = <Map<String, dynamic>>[];
      ApiService.putJsonOverride = (path, body) async {
        expect(path, '/api/me/alerts');
        flushedBodies.add(Map<String, dynamic>.from(body));
        return {
          'alerts': {
            'feeds': {
              'nws': {'enabled': false},
              'usgs': {'enabled': true},
            },
          },
        };
      };

      final flushed = await SettingsStore.instance.flushPendingAlertPatches();
      expect(flushed, isTrue);
      expect(flushedBodies.length, 1);
      expect(flushedBodies.first, {
        'alerts': {
          'feeds': {
            'nws': {'enabled': false},
          },
        },
      });
      expect(SettingsStore.instance.hasPendingAlertPatches, isFalse);
      expect(SettingsStore.instance.syncStateNotifier.value,
          SettingsSyncState.synced);
    });
  });

  group(
      'Sparse PATCH sync, live header pills, offline contact queue & decoupled syncAll',
      () {
    testWidgets(
        'SettingsScreen header StitchStatusPill reflects Synced, Syncing, and Pending sync alongside Personal/System',
        (tester) async {
      AuthService.instance.userNotifier.value = const AuthUserProfile(
        email: 'admin@example.com',
        name: 'Admin User',
        role: 'admin',
      );
      SettingsStore.instance.syncStateNotifier.value = SettingsSyncState.synced;

      await tester.pumpWidget(
        MaterialApp(
          theme: MissionControlTheme.darkTheme,
          home: const SettingsScreen(),
        ),
      );
      await tester.pumpAndSettle();

      StitchStatusPill readPill() => tester.widget<StitchStatusPill>(
          find.byKey(const Key('settings_header_sync_pill')));

      expect(find.text('Personal'), findsOneWidget);
      expect(readPill().label, 'Synced');
      expect(readPill().tone, StitchPillTone.healthy);

      SettingsStore.instance.syncStateNotifier.value =
          SettingsSyncState.syncing;
      await tester.pump();
      expect(readPill().label, 'Syncing');
      expect(readPill().tone, StitchPillTone.primary);

      SettingsStore.instance.syncStateNotifier.value =
          SettingsSyncState.pendingSync;
      await tester.pump();
      expect(readPill().label, 'Pending sync');
      expect(readPill().tone, StitchPillTone.warning);

      // Switch to System tab (Feeds) and verify System scope label renders alongside live pill
      await tester.tap(find.byKey(const Key('settings_tab_feeds')));
      await tester.pumpAndSettle();
      SettingsStore.instance.syncStateNotifier.value =
          SettingsSyncState.pendingSync;
      await tester.pump();
      expect(find.text('System'), findsOneWidget);
      expect(readPill().label, 'Pending sync');
      expect(readPill().tone, StitchPillTone.warning);
    });

    test(
        'AlertProfileService.setEventOverride preserves null tombstones in SharedPreferences and flushes via PATCH',
        () async {
      await AlertProfileService.instance.applySyncedProfile(
        MobileAlertProfile.defaults().copyWith(
          eventOverrides: const {
            'nws:Flood Advisory': AlertTierKey.off,
            'nws:Tornado Warning': AlertTierKey.critical,
          },
        ),
      );

      // Offline: PATCH fails with status 0
      ApiService.patchJsonOverride =
          (path, body) async => (statusCode: 0, body: null);

      final removedOffline = await AlertProfileService.instance
          .setEventOverride('nws:Flood Advisory', null);
      expect(removedOffline, isFalse);
      expect(SettingsStore.instance.hasPendingAlertPatches, isTrue);
      expect(SettingsStore.instance.syncStateNotifier.value,
          SettingsSyncState.pendingSync);

      // Verify null tombstone persisted in SharedPreferences
      final prefs = await SharedPreferences.getInstance();
      final persistedRaw =
          prefs.getString(SettingsStore.prefPendingAlertsPatchKey);
      expect(persistedRaw, isNotNull);
      final persisted = jsonDecode(persistedRaw!) as Map<String, dynamic>;
      final overrides =
          (persisted['mobileAlertProfile'] as Map)['eventOverrides'] as Map;
      expect(overrides.containsKey('nws:Flood Advisory'), isTrue);
      expect(overrides['nws:Flood Advisory'], isNull);

      // Simulate cold restart from SharedPreferences
      SettingsStore.instance.resetForTesting();
      await SettingsStore.instance.ensureCacheLoaded();
      expect(SettingsStore.instance.hasPendingAlertPatches, isTrue);
      expect(SettingsStore.instance.syncStateNotifier.value,
          SettingsSyncState.pendingSync);
      final reloadedOverrides = (SettingsStore
              .instance.pendingAlertsPatchSnapshot['mobileAlertProfile']
          as Map)['eventOverrides'] as Map;
      expect(reloadedOverrides.containsKey('nws:Flood Advisory'), isTrue);
      expect(reloadedOverrides['nws:Flood Advisory'], isNull);

      // Reconnect: flush via PATCH sends explicit null tombstone
      final sentPatches = <Map<String, dynamic>>[];
      ApiService.patchJsonOverride = (path, body) async {
        expect(path, '/api/me/alerts');
        sentPatches.add(Map<String, dynamic>.from(body));
        return (
          statusCode: 200,
          body: {
            'success': true,
            'alerts': {
              'mobileAlertProfile': {
                'eventOverrides': {'nws:Tornado Warning': 'critical'},
              },
            },
          },
        );
      };

      final flushed = await SettingsStore.instance.flushPendingAlertPatches();
      expect(flushed, isTrue);
      expect(sentPatches.length, 1);
      final sentOverrides = ((sentPatches.first['alerts']
          as Map)['mobileAlertProfile'] as Map)['eventOverrides'] as Map;
      expect(sentOverrides.containsKey('nws:Flood Advisory'), isTrue);
      expect(sentOverrides['nws:Flood Advisory'], isNull);
      expect(SettingsStore.instance.hasPendingAlertPatches, isFalse);
      expect(SettingsStore.instance.syncStateNotifier.value,
          SettingsSyncState.synced);
    });

    test(
        'saveContacts queues sparse contact patch offline, flushes via PATCH, and falls back to GET-merge-PUT on 405',
        () async {
      SettingsStore.instance.contactsNotifier.value =
          UserContactsSettings.fromJson({
        'email': {
          'enabled': false,
          'destination': 'old@example.com',
          'levels': ['critical'],
        },
        'telegram': {
          'enabled': true,
          'destination': '-100555',
          'levels': ['critical', 'urgent'],
        },
        'devices': [
          {'token': 'dev-1', 'deviceName': 'Pixel', 'platform': 'android'}
        ],
      });

      // Offline
      ApiService.patchJsonOverride =
          (path, body) async => (statusCode: 0, body: null);

      final updated = SettingsStore.instance.contactsNotifier.value.withMethod(
        'email',
        const ContactMethodEntry(
          enabled: true,
          destination: 'ops@example.com',
          levels: [AlertTierKey.critical],
        ),
      );
      final savedOffline = await SettingsStore.instance.saveContacts(updated);
      expect(savedOffline, isFalse);
      expect(SettingsStore.instance.hasPendingContactPatches, isTrue);
      expect(SettingsStore.instance.syncStateNotifier.value,
          SettingsSyncState.pendingSync);
      expect(SettingsStore.instance.pendingContactsPatchSnapshot, {
        'email': {
          'enabled': true,
          'destination': 'ops@example.com',
        },
      });

      // Older server refuses PATCH with 405 -> GET fresh -> merge -> PUT
      final calls = <String>[];
      Map<String, dynamic>? putPayload;
      ApiService.patchJsonOverride = (path, body) async {
        calls.add('PATCH $path');
        return (statusCode: 405, body: null);
      };
      ApiService.getJsonOverride = (path) async {
        calls.add('GET $path');
        return {
          'contacts': {
            'email': {
              'enabled': false,
              'destination': 'old@example.com',
              'levels': ['critical'],
            },
            'telegram': {
              'enabled': true,
              'destination': '-100999-from-web',
              'levels': ['critical', 'urgent'],
            },
            'devices': [
              {'token': 'dev-1', 'deviceName': 'Pixel', 'platform': 'android'}
            ],
          },
        };
      };
      ApiService.putJsonOverride = (path, body) async {
        calls.add('PUT $path');
        putPayload = Map<String, dynamic>.from(body);
        return {
          'success': true,
          'contacts': {
            ...(body['contacts'] as Map),
            'devices': [
              {'token': 'dev-1', 'deviceName': 'Pixel', 'platform': 'android'}
            ],
          },
        };
      };

      final flushed = await SettingsStore.instance.flushPendingContactPatches();
      expect(flushed, isTrue);
      expect(calls, [
        'PATCH /api/me/contacts',
        'GET /api/me/contacts',
        'PUT /api/me/contacts',
      ]);
      final putContacts = putPayload!['contacts'] as Map<String, dynamic>;
      expect((putContacts['email'] as Map)['destination'], 'ops@example.com');
      expect(
          (putContacts['telegram'] as Map)['destination'], '-100999-from-web');
      expect(putContacts.containsKey('devices'), isFalse);
      expect(SettingsStore.instance.contactsNotifier.value.telegram.destination,
          '-100999-from-web');
      expect(SettingsStore.instance.hasPendingContactPatches, isFalse);
      expect(SettingsStore.instance.syncStateNotifier.value,
          SettingsSyncState.synced);
    });

    test(
        'syncAll decouples slices so failed alert flush still refreshes contacts and admin slices while keeping pendingSync',
        () async {
      // Queue an alert patch that fails to flush
      ApiService.patchJsonOverride =
          (path, body) async => (statusCode: 0, body: null);
      await SettingsStore.instance.saveAlertsSlice({'displayRollup': false});
      expect(SettingsStore.instance.hasPendingAlertPatches, isTrue);

      ApiService.getJsonOverride = (path) async {
        if (path == '/api/me/contacts') {
          return {
            'contacts': {
              'email': {
                'enabled': true,
                'destination': 'refreshed@example.com',
                'levels': ['critical'],
              },
            },
            'dispatcherAvailability': {},
          };
        }
        if (path == '/api/admin/feeds') {
          return {
            'feeds': {'feedStaleThresholdMinutes': 35},
          };
        }
        if (path == '/api/admin/dispatchers') {
          return {
            'dispatchers': {
              'email': {'enabled': true, 'provider': 'ses'},
            },
          };
        }
        return null;
      };

      final ok = await SettingsStore.instance.syncAll(isAdmin: true);
      expect(ok, isFalse);
      expect(SettingsStore.instance.syncStateNotifier.value,
          SettingsSyncState.pendingSync);
      expect(SettingsStore.instance.contactsNotifier.value.email.destination,
          'refreshed@example.com');
      expect(
          SettingsStore
              .instance.adminFeedsNotifier.value['feedStaleThresholdMinutes'],
          35);
      expect(
          (SettingsStore.instance.adminDispatchersNotifier.value['email']
              as Map)['provider'],
          'ses');
    });

    test('an edit made while another is being sent is kept and sent next',
        () async {
      final firstReply =
          Completer<({int statusCode, Map<String, dynamic>? body})>();
      final sent = <Map>[];
      ApiService.patchJsonOverride = (path, body) {
        sent.add(body['alerts'] as Map);
        if (sent.length == 1) return firstReply.future;
        return Future.value((
          statusCode: 200,
          body: <String, dynamic>{
            'alerts': {'displayRollup': false, 'timeZone': 'America/Chicago'},
          },
        ));
      };
      final store = SettingsStore.instance;
      final first = store.updateDisplayRollup(false);
      await pumpEventQueue();
      final second = store.updateTimeZone('America/Chicago');
      await pumpEventQueue();
      expect(sent.length, 1, reason: 'only one send runs at a time');

      firstReply.complete((
        statusCode: 200,
        body: <String, dynamic>{
          'alerts': {'displayRollup': false, 'timeZone': 'America/New_York'},
        },
      ));
      expect(await first, isTrue);
      expect(await second, isTrue);
      expect(sent, [
        {'displayRollup': false},
        {'timeZone': 'America/Chicago'},
      ]);
      expect(store.timeZoneNotifier.value, 'America/Chicago');
      expect(store.hasPendingPatches, isFalse);
      expect(store.syncStateNotifier.value, SettingsSyncState.synced);
    });

    test('an edit stays queued when its own send fails after an earlier one',
        () async {
      final firstReply =
          Completer<({int statusCode, Map<String, dynamic>? body})>();
      var sends = 0;
      ApiService.patchJsonOverride = (path, body) {
        sends++;
        return sends == 1
            ? firstReply.future
            : Future.value((statusCode: 0, body: null));
      };
      final store = SettingsStore.instance;
      final first = store.updateDisplayRollup(false);
      await pumpEventQueue();
      final second = store.updateTimeZone('America/Chicago');
      await pumpEventQueue();
      firstReply.complete((
        statusCode: 200,
        body: <String, dynamic>{
          'alerts': {'displayRollup': false, 'timeZone': 'America/New_York'},
        },
      ));
      await first;
      expect(await second, isFalse);
      expect(store.pendingAlertsPatchSnapshot, {'timeZone': 'America/Chicago'});
      expect(store.timeZoneNotifier.value, 'America/Chicago');
      final prefs = await SharedPreferences.getInstance();
      expect(
          jsonDecode(prefs.getString(SettingsStore.prefPendingAlertsPatchKey)!),
          {'timeZone': 'America/Chicago'});
    });

    test('a slow refresh does not put back the value from before an edit',
        () async {
      final slow = Completer<Map<String, dynamic>?>();
      ApiService.getJsonOverride =
          (path) => path == '/api/me/alerts' ? slow.future : Future.value(null);
      ApiService.patchJsonOverride = (path, body) async => (
            statusCode: 200,
            body: <String, dynamic>{
              'alerts': {'timeZone': 'America/Chicago'},
            },
          );
      final store = SettingsStore.instance;
      final refresh = store.syncAll();
      await pumpEventQueue();
      expect(await store.updateTimeZone('America/Chicago'), isTrue);
      slow.complete({
        'alerts': {'timeZone': 'America/New_York'},
      });
      expect(await refresh, isTrue);
      expect(store.timeZoneNotifier.value, 'America/Chicago');
    });

    test('a reply that arrives after signing out is ignored', () async {
      final reply = Completer<({int statusCode, Map<String, dynamic>? body})>();
      ApiService.patchJsonOverride = (path, body) => reply.future;
      final store = SettingsStore.instance;
      final save = store.updateTimeZone('America/Chicago');
      await pumpEventQueue();
      await store.clearLocalCacheAndReset();
      reply.complete((
        statusCode: 200,
        body: <String, dynamic>{
          'alerts': {'timeZone': 'America/Chicago'},
        },
      ));
      expect(await save, isFalse);
      expect(store.rawAlertsNotifier.value, isEmpty);
      final prefs = await SharedPreferences.getInstance();
      expect(prefs.getString(SettingsStore.prefAlertsKey), isNull);
    });

    test('resetting to defaults removes each event level on the server',
        () async {
      final before = MobileAlertProfile.defaults().copyWith(
        eventOverrides: {
          ...MobileAlertProfile.defaults().eventOverrides,
          'nws:Flood Advisory': AlertTierKey.off,
        },
      );
      await AlertProfileService.instance.applySyncedProfile(before);
      final store = SettingsStore.instance;
      store.rawAlertsNotifier.value = {'mobileAlertProfile': before.toJson()};
      final sent = <Map>[];
      ApiService.patchJsonOverride = (path, body) async {
        sent.add(body['alerts'] as Map);
        return (
          statusCode: 200,
          body: <String, dynamic>{
            'alerts': {
              'mobileAlertProfile': MobileAlertProfile.defaults().toJson(),
            },
          },
        );
      };
      expect(await AlertProfileService.instance.resetToDefaults(), isTrue);
      expect(sent.single, {
        'mobileAlertProfile': {
          'eventOverrides': {'nws:Flood Advisory': null},
        },
      });

      // Saving again with nothing changed sends nothing.
      expect(
          await AlertProfileService.instance
              .updateProfile(AlertProfileService.instance.profile),
          isTrue);
      expect(sent.length, 1);
    });

    testWidgets(
        'ContactMethodsScreen deduplicates destination submit and reports queued offline sync toast',
        (tester) async {
      SettingsStore.instance.contactsNotifier.value =
          UserContactsSettings.fromJson(
        {
          'email': {
            'enabled': true,
            'destination': '',
            'levels': ['critical'],
          },
        },
        availJson: {
          'email': {'enabled': true, 'configured': true},
        },
      );

      var patchCalls = 0;
      ApiService.patchJsonOverride = (path, body) async {
        patchCalls++;
        return (statusCode: 0, body: null);
      };

      await tester.pumpWidget(
        MaterialApp(
          theme: MissionControlTheme.darkTheme,
          home: const Scaffold(body: ContactsTabContent()),
        ),
      );
      await tester.pumpAndSettle();

      final emailField = find.byType(TextField).first;
      await tester.ensureVisible(emailField);
      await tester.pumpAndSettle();
      await tester.enterText(emailField, 'queued@example.com');
      await tester.testTextInput.receiveAction(TextInputAction.done);
      await tester.pumpAndSettle();

      expect(patchCalls, 1,
          reason: 'Done action must trigger a single saveContacts call');
      expect(find.text('Saved offline — queued to sync when reconnected.'),
          findsOneWidget);
    });
  });
}
