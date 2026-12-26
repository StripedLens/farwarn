// client/test/alert_store_and_deep_links_test.dart
// Unit & widget tests for central AlertStore, expiry filtering & sweeps,
// live freshness strip + Recently Expired tray, cold/warm push deep links,
// and AlarmOverlayScreen hydration with offline retry fallback.

import 'dart:async';
import 'dart:convert';
// ignore: deprecated_member_use
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_local_notifications/flutter_local_notifications.dart';
import 'package:flutter_map/flutter_map.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:region_alerts_client/main.dart';
import 'package:region_alerts_client/models/alert.dart';
import 'package:region_alerts_client/models/alert_tier.dart';
import 'package:region_alerts_client/models/facility.dart';
import 'package:region_alerts_client/screens/alarm_overlay_screen.dart';
import 'package:region_alerts_client/screens/alert_detail_screen.dart';
import 'package:region_alerts_client/services/alert_store.dart';
import 'package:region_alerts_client/services/api_service.dart';
import 'package:region_alerts_client/services/database_service.dart';
import 'package:region_alerts_client/services/facility_store.dart';
import 'package:region_alerts_client/services/notification_service.dart';
import 'package:region_alerts_client/services/push_service.dart';
import 'package:region_alerts_client/theme.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:sqflite_common_ffi/sqflite_ffi.dart';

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

HazardAlert _makeAlert({
  required String id,
  required String event,
  String? headline,
  String? description,
  String? instruction,
  String severity = 'Extreme',
  String? areaDesc,
  required DateTime effective,
  required DateTime expires,
  List<String> affectedFacilityIds = const ['fac-1'],
  String sourceFeed = 'nws',
  Map<String, dynamic>? geometry,
}) {
  return HazardAlert(
    id: id,
    event: event,
    headline: headline ?? '$event for Test County',
    description: description,
    instruction: instruction,
    severity: severity,
    urgency: 'Immediate',
    certainty: 'Observed',
    areaDesc: areaDesc ?? 'Dallas County',
    effective: effective,
    expires: expires,
    affectedFacilityIds: affectedFacilityIds,
    sourceFeed: sourceFeed,
    geometry: geometry,
  );
}

const List<Facility> _sampleFacilities = [
  Facility(
    id: 'fac-1',
    name: 'Dallas Command Center',
    lat: 32.78,
    lon: -96.80,
    state: 'TX',
    county: 'Dallas',
  ),
  Facility(
    id: 'fac-2',
    name: 'Fort Worth Hub',
    lat: 32.75,
    lon: -97.33,
    state: 'TX',
    county: 'Tarrant',
  ),
];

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
    ApiService.resetAlertsCacheForTesting();
    ApiService.fetchAlertsOverride = null;
    ApiService.syncCatalogOverride = null;
    DatabaseService.getFacilitiesOverride = () async => _sampleFacilities;
    NotificationService.instance.pendingAlertDeepLink.value = null;
    NotificationService.instance.activeAlarm.value = null;
    await testDb.delete('cached_alerts');
    await testDb.delete('sync_meta');
  });

  tearDown(() async {
    ApiService.resetAlertsCacheForTesting();
    ApiService.fetchAlertsOverride = null;
    ApiService.syncCatalogOverride = null;
    DatabaseService.getFacilitiesOverride = null;
    NotificationService.instance.pendingAlertDeepLink.value = null;
    await NotificationService.instance.stopAudio();
  });

  tearDownAll(() async {
    await DatabaseService.instance.setDatabaseForTesting(null);
    await testDb.close();
  });

  group('Expiry filtering in DatabaseService, ApiService, and AlertStore', () {
    test(
        'DatabaseService.getCachedAlerts excludes expired rows by default and getCachedAlertById finds by ID',
        () async {
      final now = DateTime.utc(2026, 12, 22, 18, 0);
      final activeAlert = _makeAlert(
        id: 'active-1',
        event: 'Tornado Warning',
        description: 'Confirmed tornado on radar.',
        instruction: 'Take shelter in a basement or interior room.',
        effective: now.subtract(const Duration(minutes: 20)),
        expires: now.add(const Duration(minutes: 30)),
      );
      final expiredAlert = _makeAlert(
        id: 'expired-1',
        event: 'Severe Thunderstorm Watch',
        description: 'Expired watch.',
        effective: now.subtract(const Duration(hours: 3)),
        expires: now.subtract(const Duration(minutes: 10)),
      );

      await DatabaseService.instance.saveAlerts([activeAlert, expiredAlert]);

      final cached = await DatabaseService.instance.getCachedAlerts(now: now);
      expect(cached.map((a) => a.id).toList(), ['active-1']);

      final allCached = await DatabaseService.instance
          .getCachedAlerts(now: now, includeExpired: true);
      expect(allCached.length, 2);

      final byId =
          await DatabaseService.instance.getCachedAlertById('active-1');
      expect(byId?.instruction, 'Take shelter in a basement or interior room.');
    });

    test(
        'ApiService.fetchAlerts filters expired alerts from live HTTP 200 payload',
        () async {
      final now = DateTime.utc(2026, 12, 22, 18, 0);
      final mockClient = MockClient((_) async {
        return http.Response(
          jsonEncode({
            'alerts': [
              {
                'id': 'live-active',
                'event': 'Flash Flood Warning',
                'severity': 'Severe',
                'effective':
                    now.subtract(const Duration(minutes: 10)).toIso8601String(),
                'expires': now.add(const Duration(hours: 1)).toIso8601String(),
                'sourceFeed': 'nws',
              },
              {
                'id': 'live-expired',
                'event': 'Wind Advisory',
                'severity': 'Moderate',
                'effective':
                    now.subtract(const Duration(hours: 4)).toIso8601String(),
                'expires':
                    now.subtract(const Duration(minutes: 5)).toIso8601String(),
                'sourceFeed': 'nws',
              },
            ],
          }),
          200,
        );
      });

      final saved = <HazardAlert>[];
      final result = await ApiService.fetchAlerts(
        client: mockClient,
        baseUrlOverride: 'https://example.test',
        headersBuilder: () async => {'Accept': 'application/json'},
        saveAlerts: (alerts) async => saved.addAll(alerts),
        notifyNewAlerts: (_) async {},
        loadMetaValue: (_) async => now.toIso8601String(),
        now: now,
      );

      expect(result.isLive, isTrue);
      expect(result.alerts.map((a) => a.id).toList(), ['live-active']);
      expect(saved.map((a) => a.id).toList(), ['live-active']);
    });

    test(
        'AlertStore.sweepExpired moves newly expired alerts into recentlyExpiredAlerts',
        () async {
      var currentTime = DateTime.utc(2026, 12, 22, 18, 0);
      final expiringSoon = _makeAlert(
        id: 'exp-soon',
        event: 'Severe Thunderstorm Warning',
        effective: currentTime.subtract(const Duration(minutes: 30)),
        expires: currentTime.add(const Duration(seconds: 45)),
      );
      final stillActive = _makeAlert(
        id: 'still-active',
        event: 'Tornado Warning',
        effective: currentTime.subtract(const Duration(minutes: 10)),
        expires: currentTime.add(const Duration(minutes: 40)),
      );

      final store = AlertStore(
        clock: () => currentTime,
        fetchAlertsFn: () async => AlertFetchResult(
          alerts: [expiringSoon, stillActive],
          source: AlertDataSource.live,
          failureCategory: AlertFetchFailureKind.none,
          lastSyncedAt: currentTime,
        ),
      );
      addTearDown(store.dispose);

      await store.refresh();
      expect(store.activeAlerts.length, 2);
      expect(store.recentlyExpiredAlerts, isEmpty);

      // Advance clock past expiringSoon.expires
      currentTime = currentTime.add(const Duration(seconds: 60));
      final swept = store.sweepExpired();

      expect(swept, 1);
      expect(store.activeAlerts.map((a) => a.id).toList(), ['still-active']);
      expect(
          store.recentlyExpiredAlerts.map((a) => a.id).toList(), ['exp-soon']);
    });
  });

  group('Shared AlertStore startup deduplication and lifecycle polling', () {
    testWidgets(
        'MainNavigationShell issues exactly one GET /api/alerts shared across all tabs',
        (tester) async {
      var fetchCount = 0;
      final now = DateTime.now().toUtc();
      final activeAlert = _makeAlert(
        id: 'shared-1',
        event: 'Tornado Warning',
        description: 'Large and extremely dangerous tornado.',
        instruction: 'Move to an interior room on the lowest floor.',
        effective: now.subtract(const Duration(minutes: 5)),
        expires: now.add(const Duration(minutes: 35)),
        affectedFacilityIds: const ['fac-1'],
      );

      ApiService.fetchAlertsOverride = () async {
        fetchCount++;
        return AlertFetchResult(
          alerts: [activeAlert],
          source: AlertDataSource.live,
          failureCategory: AlertFetchFailureKind.none,
          lastSyncedAt: now,
        );
      };

      await tester.pumpWidget(
        MaterialApp(
          navigatorKey: appNavigatorKey,
          theme: MissionControlTheme.darkTheme,
          home: MainNavigationShell(
            initialIndex: 2,
            mapTileProvider: _MemoryTileProvider(),
          ),
        ),
      );
      await tester.pump();
      await tester.pump(const Duration(milliseconds: 300));

      // All three tabs (Map, Facilities, Alerts) are mounted in IndexedStack,
      // yet only ONE alert request was issued.
      expect(fetchCount, 1);
      expect(find.text('ACTIVE HAZARDS (1)'), findsOneWidget);
      expect(find.text('Tornado Warning'), findsOneWidget);
      expect(find.byKey(const Key('live_freshness_strip')), findsOneWidget);
      expect(find.text('Auto 60s'), findsOneWidget);

      // Switching to Facilities tab shows the same shared alert without re-fetching.
      await tester.tap(find.text('Facilities'));
      await tester.pump();
      await tester.pump(const Duration(milliseconds: 200));
      expect(fetchCount, 1);
      expect(find.text('1 ALERT'), findsOneWidget);
    });

    testWidgets(
        'MainNavigationShell pauses polling in background and refreshes on resume',
        (tester) async {
      var fetchCount = 0;
      final now = DateTime.now().toUtc();
      final store = AlertStore(
        pollInterval: const Duration(seconds: 60),
        sweepInterval: const Duration(seconds: 15),
        fetchAlertsFn: () async {
          fetchCount++;
          return AlertFetchResult(
            alerts: const [],
            source: AlertDataSource.live,
            failureCategory: AlertFetchFailureKind.none,
            lastSyncedAt: now,
          );
        },
      );
      addTearDown(store.dispose);

      await tester.pumpWidget(
        MaterialApp(
          theme: MissionControlTheme.darkTheme,
          home: MainNavigationShell(
            alertStore: store,
            initialIndex: 2,
            mapTileProvider: _MemoryTileProvider(),
          ),
        ),
      );
      await tester.pump();
      await tester.pump(const Duration(milliseconds: 200));
      expect(fetchCount, 1);

      // Move app to background -> polling pauses, advancing 2 minutes triggers 0 fetches
      tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.inactive);
      tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.hidden);
      tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.paused);
      await tester.pump(const Duration(minutes: 2));
      expect(store.isPollingPaused, isTrue);
      expect(fetchCount, 1);

      // Return to foreground -> immediate resume refresh + polling resumed
      tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.hidden);
      tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.inactive);
      tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.resumed);
      await tester.pump();
      await tester.pump(const Duration(milliseconds: 200));
      expect(store.isPollingPaused, isFalse);
      expect(fetchCount, 2);

      // Foreground periodic 60s timer triggers another refresh
      await tester.pump(const Duration(seconds: 61));
      expect(fetchCount, 3);
    });

    testWidgets('Foreground push message triggers AlertStore refresh',
        (tester) async {
      var fetchCount = 0;
      final now = DateTime.now().toUtc();
      final store = AlertStore(
        fetchAlertsFn: () async {
          fetchCount++;
          return AlertFetchResult(
            alerts: const [],
            source: AlertDataSource.live,
            failureCategory: AlertFetchFailureKind.none,
            lastSyncedAt: now,
          );
        },
      );
      addTearDown(store.dispose);

      await tester.pumpWidget(
        MaterialApp(
          theme: MissionControlTheme.darkTheme,
          home: MainNavigationShell(
            alertStore: store,
            initialIndex: 2,
            mapTileProvider: _MemoryTileProvider(),
          ),
        ),
      );
      await tester.pump();
      await tester.pump(const Duration(milliseconds: 200));
      expect(fetchCount, 1);

      await tester.runAsync(
        () => NotificationService.instance.handleCompactPushMessage(
          {
            'aid': 'fg-push-1',
            'ev': 'Flood Advisory',
            'sev': 'Moderate',
            'hd': 'Minor urban flooding possible',
            'src': 'nws',
          },
          fromBackground: false,
        ),
      );
      await tester.pump();
      await tester.pump(const Duration(milliseconds: 200));
      expect(fetchCount, 2);
    });
  });

  group('ActiveAlertsListScreen freshness strip and Recently Expired tray', () {
    testWidgets(
        'renders Live sync strip, countdown badges, and expandable Recently Expired card',
        (tester) async {
      var currentTime = DateTime.utc(2026, 12, 22, 18, 0, 12);
      final syncedAt = DateTime.utc(2026, 12, 22, 18, 0, 0);

      final tornado = _makeAlert(
        id: 'tor-1',
        event: 'Tornado Warning',
        headline: 'NWS: Tornado Warning for Dallas County until 4:45 PM CDT',
        severity: 'Extreme',
        effective: currentTime.subtract(const Duration(minutes: 15)),
        expires: currentTime.add(const Duration(minutes: 28)),
        affectedFacilityIds: const ['fac-1', 'fac-2'],
      );
      final flood = _makeAlert(
        id: 'fld-1',
        event: 'Flash Flood Warning',
        headline:
            'NWS: Flash Flood Warning for Tarrant County until 6:00 PM CDT',
        severity: 'Moderate',
        effective: currentTime.subtract(const Duration(minutes: 10)),
        expires: currentTime.add(const Duration(hours: 1, minutes: 43)),
        affectedFacilityIds: const ['fac-2'],
      );
      final expiringWatch = _makeAlert(
        id: 'watch-1',
        event: 'Severe Thunderstorm Watch',
        headline: 'Denton County',
        areaDesc: 'Denton County',
        severity: 'Moderate',
        effective: currentTime.subtract(const Duration(hours: 2)),
        expires: currentTime.add(const Duration(seconds: 5)),
      );

      final store = AlertStore(
        clock: () => currentTime,
        fetchAlertsFn: () async => AlertFetchResult(
          alerts: [tornado, flood, expiringWatch],
          source: AlertDataSource.live,
          failureCategory: AlertFetchFailureKind.none,
          lastSyncedAt: syncedAt,
        ),
      );
      addTearDown(store.dispose);
      await store.refresh();

      // Advance time by 10s so expiringWatch expires and moves to Recently Expired
      currentTime = currentTime.add(const Duration(seconds: 10));
      store.sweepExpired();

      await tester.pumpWidget(
        MaterialApp(
          theme: MissionControlTheme.darkTheme,
          home: ActiveAlertsListScreen(alertStore: store),
        ),
      );
      await tester.pumpAndSettle();

      expect(find.text('ACTIVE HAZARDS (2)'), findsOneWidget);
      expect(find.text('Live sync · Updated 22s ago'), findsOneWidget);
      expect(find.text('Auto 60s'), findsOneWidget);
      expect(find.text('Tornado Warning'), findsOneWidget);
      expect(find.text('2 facilities impacted'), findsOneWidget);
      expect(find.text('Expires in 27m'), findsOneWidget);
      expect(find.text('Flash Flood Warning'), findsOneWidget);
      expect(find.text('1 facility impacted'), findsOneWidget);
      expect(find.text('Expires in 1h 42m'), findsOneWidget);

      // Recently Expired card is collapsed by default
      expect(find.text('Recently Expired (1)'), findsOneWidget);
      expect(find.text('Hidden from active count · Tap to review'),
          findsOneWidget);
      expect(find.text('Severe Thunderstorm Watch'), findsNothing);

      // Tapping expands it and shows the expired alert
      await tester.tap(find.byKey(const Key('recently_expired_toggle')));
      await tester.pumpAndSettle();

      expect(find.text('Severe Thunderstorm Watch'), findsOneWidget);
      expect(find.text('EXPIRED'), findsOneWidget);
    });

    testWidgets(
        'foreground clock ticks update all three relative-time labels without rebuilding _buildAlertsList or re-sorting',
        (tester) async {
      var currentTime = DateTime.utc(2026, 12, 22, 18, 0, 10);
      final syncedAt = DateTime.utc(2026, 12, 22, 18, 0, 0);

      final tornado = _makeAlert(
        id: 'tick-tor-1',
        event: 'Tornado Warning',
        severity: 'Extreme',
        effective: currentTime.subtract(const Duration(minutes: 10)),
        expires: currentTime.add(const Duration(minutes: 28, seconds: 5)),
        affectedFacilityIds: const ['fac-1'],
      );
      final expiringWatch = _makeAlert(
        id: 'tick-watch-1',
        event: 'Severe Thunderstorm Watch',
        areaDesc: 'Denton County',
        severity: 'Moderate',
        effective: currentTime.subtract(const Duration(hours: 2)),
        expires: currentTime.add(const Duration(seconds: 5)),
      );

      final store = AlertStore(
        clock: () => currentTime,
        fetchAlertsFn: () async => AlertFetchResult(
          alerts: [tornado, expiringWatch],
          source: AlertDataSource.live,
          failureCategory: AlertFetchFailureKind.none,
          lastSyncedAt: syncedAt,
        ),
      );
      addTearDown(store.dispose);
      await store.refresh();

      // Expire expiringWatch so Recently Expired tray is present
      currentTime = currentTime.add(const Duration(seconds: 10)); // 18:00:20
      store.sweepExpired();

      var alertsListBuilds = 0;
      var alertsMemoizations = 0;
      final isActiveTab = ValueNotifier<bool>(true);
      addTearDown(isActiveTab.dispose);

      await tester.pumpWidget(
        MaterialApp(
          theme: MissionControlTheme.darkTheme,
          home: ActiveAlertsListScreen(
            alertStore: store,
            isActiveTab: isActiveTab,
            onAlertsListBuilt: () => alertsListBuilds++,
            onAlertsMemoized: () => alertsMemoizations++,
          ),
        ),
      );
      await tester.pumpAndSettle();

      // Expand Recently Expired section so its relative timestamp leaf is mounted
      await tester.tap(find.byKey(const Key('recently_expired_toggle')));
      await tester.pumpAndSettle();

      expect(find.text('Live sync · Updated 20s ago'), findsOneWidget);
      expect(find.text('Expires in 27m'), findsOneWidget);
      expect(find.textContaining('Expired 5s ago'), findsOneWidget);

      final buildsBeforeTicks = alertsListBuilds;
      final memoizationsBeforeTicks = alertsMemoizations;

      // Advance clock by 60 seconds and pump 15s to trigger a foreground clock tick
      currentTime = currentTime.add(const Duration(seconds: 60)); // 18:01:20
      await tester.pump(const Duration(seconds: 15));

      // All three relative-time text leaves updated in place
      expect(find.text('Live sync · Updated 1m ago'), findsOneWidget);
      expect(find.text('Expires in 26m'), findsOneWidget);
      expect(find.textContaining('Expired 1m ago'), findsOneWidget);

      // Neither _buildAlertsList() nor alert memoization/sorting re-ran on the tick
      expect(alertsListBuilds, buildsBeforeTicks);
      expect(alertsMemoizations, memoizationsBeforeTicks);
    });

    testWidgets(
        'switching away from Alerts tab or pausing app stops clock ticker with zero _buildAlertsList rebuilds and updates immediately on return',
        (tester) async {
      var currentTime = DateTime.utc(2026, 12, 22, 18, 0, 10);
      final syncedAt = DateTime.utc(2026, 12, 22, 18, 0, 0);

      final tornado = _makeAlert(
        id: 'pause-tor-1',
        event: 'Tornado Warning',
        severity: 'Extreme',
        effective: currentTime.subtract(const Duration(minutes: 10)),
        expires: currentTime.add(const Duration(minutes: 30)),
        affectedFacilityIds: const ['fac-1'],
      );

      final store = AlertStore(
        clock: () => currentTime,
        fetchAlertsFn: () async => AlertFetchResult(
          alerts: [tornado],
          source: AlertDataSource.live,
          failureCategory: AlertFetchFailureKind.none,
          lastSyncedAt: syncedAt,
        ),
      );
      addTearDown(store.dispose);
      await store.refresh();

      var alertsListBuilds = 0;
      final isActiveTab = ValueNotifier<bool>(true);
      addTearDown(isActiveTab.dispose);

      await tester.pumpWidget(
        MaterialApp(
          theme: MissionControlTheme.darkTheme,
          home: ActiveAlertsListScreen(
            alertStore: store,
            isActiveTab: isActiveTab,
            onAlertsListBuilt: () => alertsListBuilds++,
          ),
        ),
      );
      await tester.pumpAndSettle();

      expect(find.text('Live sync · Updated 10s ago'), findsOneWidget);
      expect(find.text('Expires in 30m'), findsOneWidget);
      final initialBuilds = alertsListBuilds;

      // 1. Switch away from Alerts tab -> timer stops, no ticks or rebuilds fire
      isActiveTab.value = false;
      await tester.pump();
      currentTime = currentTime.add(const Duration(minutes: 2)); // 18:02:10
      await tester.pump(const Duration(seconds: 45));

      expect(find.text('Live sync · Updated 10s ago'), findsOneWidget);
      expect(find.text('Expires in 30m'), findsOneWidget);
      expect(alertsListBuilds, initialBuilds);

      // Return to Alerts tab -> immediate clock tick updates labels without rebuilding _buildAlertsList
      isActiveTab.value = true;
      await tester.pump();

      expect(find.text('Live sync · Updated 2m ago'), findsOneWidget);
      expect(find.text('Expires in 28m'), findsOneWidget);
      expect(alertsListBuilds, initialBuilds);

      // 2. Background app -> timer stops, no ticks or rebuilds fire
      tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.inactive);
      tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.hidden);
      tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.paused);
      await tester.pump();

      currentTime = currentTime.add(const Duration(minutes: 3)); // 18:05:10
      await tester.pump(const Duration(seconds: 45));

      expect(find.text('Live sync · Updated 2m ago'), findsOneWidget);
      expect(find.text('Expires in 28m'), findsOneWidget);
      expect(alertsListBuilds, initialBuilds);

      // Resume app -> immediate clock tick updates labels without rebuilding _buildAlertsList
      tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.hidden);
      tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.inactive);
      tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.resumed);
      await tester.pump();

      expect(find.text('Live sync · Updated 5m ago'), findsOneWidget);
      expect(find.text('Expires in 25m'), findsOneWidget);
      expect(alertsListBuilds, initialBuilds);
    });

    testWidgets(
        'MainNavigationShell pauses ActiveAlertsListScreen clock ticker on other tabs and refreshes immediately on Alerts tab return',
        (tester) async {
      var currentTime = DateTime.utc(2026, 12, 22, 18, 0, 10);
      final syncedAt = DateTime.utc(2026, 12, 22, 18, 0, 0);

      final tornado = _makeAlert(
        id: 'shell-tor-1',
        event: 'Tornado Warning',
        severity: 'Extreme',
        effective: currentTime.subtract(const Duration(minutes: 10)),
        expires: currentTime.add(const Duration(minutes: 30)),
        affectedFacilityIds: const ['fac-1'],
      );

      final store = AlertStore(
        clock: () => currentTime,
        pollInterval: const Duration(minutes: 10),
        sweepInterval: const Duration(minutes: 10),
        fetchAlertsFn: () async => AlertFetchResult(
          alerts: [tornado],
          source: AlertDataSource.live,
          failureCategory: AlertFetchFailureKind.none,
          lastSyncedAt: syncedAt,
        ),
      );
      addTearDown(store.dispose);

      await tester.pumpWidget(
        MaterialApp(
          theme: MissionControlTheme.darkTheme,
          home: MainNavigationShell(
            alertStore: store,
            initialIndex: 2,
            mapTileProvider: _MemoryTileProvider(),
          ),
        ),
      );
      await tester.pump();
      await tester.pump(const Duration(milliseconds: 200));

      expect(find.text('Live sync · Updated 10s ago'), findsOneWidget);

      // Switch to Facilities tab; advance clock and 45s -> Alerts tab stays paused
      await tester.tap(find.text('Facilities'));
      await tester.pump();
      currentTime = currentTime.add(const Duration(minutes: 4)); // 18:04:10
      await tester.pump(const Duration(seconds: 45));

      // Even in the offstage IndexedStack tree, the freshness strip did not tick while hidden
      expect(
        find.text('Live sync · Updated 10s ago', skipOffstage: false),
        findsOneWidget,
      );

      // Switch back to Alerts tab -> immediate tick updates the freshness strip to 4m ago
      await tester.tap(find.text('Alerts'));
      await tester.pump();

      expect(find.text('Live sync · Updated 4m ago'), findsOneWidget);
      expect(find.text('Expires in 26m'), findsOneWidget);
    });

    testWidgets(
        'searching by facility name uses cached map and refreshes when ApiService.catalogRevision updates',
        (tester) async {
      final now = DateTime.utc(2026, 12, 22, 18, 0, 0);
      var facilities = <Facility>[
        const Facility(
          id: 'fac-1',
          name: 'Dallas Command Center',
          lat: 32.78,
          lon: -96.80,
          state: 'TX',
          county: 'Dallas',
        ),
        const Facility(
          id: 'fac-2',
          name: 'Fort Worth Hub',
          lat: 32.75,
          lon: -97.33,
          state: 'TX',
          county: 'Tarrant',
        ),
      ];
      DatabaseService.getFacilitiesOverride = () async => facilities;

      final alertOne = _makeAlert(
        id: 'search-1',
        event: 'Tornado Warning',
        headline: 'Severe weather alert',
        areaDesc: 'Zone A',
        effective: now.subtract(const Duration(minutes: 5)),
        expires: now.add(const Duration(hours: 1)),
        affectedFacilityIds: const ['fac-1'],
      );
      final alertTwo = _makeAlert(
        id: 'search-2',
        event: 'Flash Flood Warning',
        headline: 'Flooding expected',
        areaDesc: 'Zone B',
        severity: 'Severe',
        effective: now.subtract(const Duration(minutes: 5)),
        expires: now.add(const Duration(hours: 1)),
        affectedFacilityIds: const ['fac-2'],
      );

      final store = AlertStore(
        clock: () => now,
        fetchAlertsFn: () async => AlertFetchResult(
          alerts: [alertOne, alertTwo],
          source: AlertDataSource.live,
          failureCategory: AlertFetchFailureKind.none,
          lastSyncedAt: now,
        ),
      );
      addTearDown(store.dispose);
      await store.refresh();

      await tester.pumpWidget(
        MaterialApp(
          theme: MissionControlTheme.darkTheme,
          home: ActiveAlertsListScreen(alertStore: store),
        ),
      );
      await tester.pumpAndSettle();

      // Search by initial facility name
      await tester.enterText(
          find.byKey(const Key('alerts_search_field')), 'fort worth');
      await tester.pumpAndSettle();

      expect(find.text('Flash Flood Warning'), findsOneWidget);
      expect(find.text('Tornado Warning'), findsNothing);

      // Update facility catalog and notify catalogRevision -> cached _facilityNameById updates
      facilities = const [
        Facility(
          id: 'fac-1',
          name: 'Aurora Telemetry Annex',
          lat: 32.78,
          lon: -96.80,
          state: 'TX',
          county: 'Dallas',
        ),
        Facility(
          id: 'fac-2',
          name: 'Fort Worth Hub',
          lat: 32.75,
          lon: -97.33,
          state: 'TX',
          county: 'Tarrant',
        ),
      ];
      ApiService.catalogRevision.value++;
      await tester.pumpAndSettle();

      await tester.enterText(
          find.byKey(const Key('alerts_search_field')), 'aurora telemetry');
      await tester.pumpAndSettle();

      expect(find.text('Tornado Warning'), findsOneWidget);
      expect(find.text('Flash Flood Warning'), findsNothing);
    });
  });

  group(
      'Hydrated deep links (cold-start, warm-start, local notification, and AlarmOverlayScreen)',
      () {
    testWidgets(
        'cold-start push tap queued before MainNavigationShell mounts opens hydrated AlertDetailScreen',
        (tester) async {
      final now = DateTime.now().toUtc();
      final hydratedTornado = _makeAlert(
        id: 'cold-aid-42',
        event: 'Tornado Warning',
        headline: 'Tornado Warning for Dallas County',
        description:
            'At 415 PM CDT, a severe thunderstorm capable of producing a tornado was located over Dallas.',
        instruction:
            'TAKE COVER NOW! Move to a basement or an interior room on the lowest floor of a sturdy building.',
        effective: now.subtract(const Duration(minutes: 5)),
        expires: now.add(const Duration(minutes: 40)),
        affectedFacilityIds: const ['fac-1'],
      );

      final store = AlertStore(
        fetchAlertsFn: () async => AlertFetchResult(
          alerts: [hydratedTornado],
          source: AlertDataSource.live,
          failureCategory: AlertFetchFailureKind.none,
          lastSyncedAt: now,
        ),
      );
      addTearDown(store.dispose);

      // Simulate cold-start getInitialMessage() running in main() BEFORE MainNavigationShell mounts
      PushService.instance.handleNotificationTap({
        'aid': 'cold-aid-42',
        'ev': 'Tornado Warning',
        'hd': 'Tornado Warning for Dallas County',
        'sev': 'Extreme',
        'src': 'nws',
        'facs': 'fac-1',
      });
      expect(NotificationService.instance.pendingAlertDeepLink.value?.alertId,
          'cold-aid-42');

      await tester.pumpWidget(
        MaterialApp(
          navigatorKey: appNavigatorKey,
          theme: MissionControlTheme.darkTheme,
          home: MainNavigationShell(
            alertStore: store,
            mapTileProvider: _MemoryTileProvider(),
          ),
        ),
      );
      await tester.pump();
      await tester.pump(const Duration(milliseconds: 500));

      // Pending link consumed and AlertDetailScreen pushed with full description + instruction
      expect(NotificationService.instance.pendingAlertDeepLink.value, isNull);
      expect(find.byType(AlertDetailScreen), findsOneWidget);
      expect(
          find.textContaining(
              'severe thunderstorm capable of producing a tornado'),
          findsOneWidget);
      expect(find.textContaining('TAKE COVER NOW!'), findsOneWidget);
      expect(find.text('Dallas Command Center'), findsOneWidget);
    });

    testWidgets(
        'local notification tap with JSON payload opens hydrated AlertDetailScreen on warm start',
        (tester) async {
      final now = DateTime.now().toUtc();
      final hydratedFlood = _makeAlert(
        id: 'local-aid-99',
        event: 'Flash Flood Emergency',
        headline: 'Flash Flood Emergency for Tarrant County',
        description:
            'Life-threatening flash flooding is occurring across Tarrant County.',
        instruction:
            'Move to higher ground immediately. Do not drive into flooded roadways.',
        effective: now.subtract(const Duration(minutes: 5)),
        expires: now.add(const Duration(hours: 2)),
        affectedFacilityIds: const ['fac-2'],
      );

      final store = AlertStore(
        fetchAlertsFn: () async => AlertFetchResult(
          alerts: [hydratedFlood],
          source: AlertDataSource.live,
          failureCategory: AlertFetchFailureKind.none,
          lastSyncedAt: now,
        ),
      );
      addTearDown(store.dispose);

      await tester.pumpWidget(
        MaterialApp(
          navigatorKey: appNavigatorKey,
          theme: MissionControlTheme.darkTheme,
          home: MainNavigationShell(
            alertStore: store,
            mapTileProvider: _MemoryTileProvider(),
          ),
        ),
      );
      await tester.pump();
      await tester.pump(const Duration(milliseconds: 300));

      NotificationService.instance.handleNotificationResponse(
        NotificationResponse(
          notificationResponseType:
              NotificationResponseType.selectedNotification,
          payload: jsonEncode({
            'aid': 'local-aid-99',
            'ev': 'Flash Flood Emergency',
            'hd': 'Flash Flood Emergency for Tarrant County',
            'sev': 'Extreme',
          }),
        ),
      );
      await tester.pump();
      await tester.pump(const Duration(milliseconds: 500));

      expect(find.byType(AlertDetailScreen), findsOneWidget);
      expect(find.textContaining('Life-threatening flash flooding'),
          findsOneWidget);
      expect(find.textContaining('Move to higher ground immediately.'),
          findsOneWidget);
      expect(find.text('Fort Worth Hub'), findsOneWidget);
    });

    testWidgets(
        'AlarmOverlayScreen hydrates compact push stub and shows retry banner when offline',
        (tester) async {
      final now = DateTime.now().toUtc();
      final compactStub = NotificationService.buildCompactAlertFromPushData({
        'aid': 'alarm-aid-7',
        'ev': 'Tornado Warning',
        'hd': 'Compact push headline for Dallas County',
        'sev': 'Extreme',
        'src': 'nws',
        'facs': 'fac-1',
      });
      expect(compactStub.description, isNull);
      expect(compactStub.instruction, isNull);

      final hydratedFull = _makeAlert(
        id: 'alarm-aid-7',
        event: 'Tornado Warning',
        headline: 'Compact push headline for Dallas County',
        description:
            'Confirmed tornado 5 miles southwest of Dallas moving northeast at 35 mph.',
        instruction:
            'Take shelter now in an interior hallway or storm shelter.',
        effective: now.subtract(const Duration(minutes: 2)),
        expires: now.add(const Duration(minutes: 30)),
        affectedFacilityIds: const ['fac-1'],
      );

      var isOnline = false;
      final store = AlertStore(
        fetchAlertsFn: () async {
          if (!isOnline) {
            return const AlertFetchResult(
              alerts: [],
              source: AlertDataSource.unavailable,
              failureCategory: AlertFetchFailureKind.network,
              errorMessage: 'Network unavailable.',
            );
          }
          return AlertFetchResult(
            alerts: [hydratedFull],
            source: AlertDataSource.live,
            failureCategory: AlertFetchFailureKind.none,
            lastSyncedAt: now,
          );
        },
      );
      addTearDown(store.dispose);

      final tierConfig =
          MobileAlertProfile.defaults().tiers[AlertTierKey.critical]!;
      final alarmEvent = ActiveAlarmEvent(
        alert: compactStub,
        tierKey: AlertTierKey.critical,
        tierConfig: tierConfig,
      );

      await tester.pumpWidget(
        MaterialApp(
          theme: MissionControlTheme.darkTheme,
          home: AlarmOverlayScreen(
            alarmEvent: alarmEvent,
            alertStore: store,
            onStopAudio: () async {},
            loadFacilities: () async => _sampleFacilities,
          ),
        ),
      );
      await tester.pumpAndSettle();

      // Tap while offline -> opens AlertDetailScreen with compact stub + retry banner
      await tester.tap(find.text('Silence & View Full Alert Details'));
      await tester.pumpAndSettle();

      expect(find.byType(AlertDetailScreen), findsOneWidget);
      expect(
          find.text('Compact push headline for Dallas County'), findsOneWidget);
      expect(
          find.text('Full alert details unavailable offline'), findsOneWidget);
      expect(find.text('Retry'), findsOneWidget);

      // Restore connectivity and tap Retry -> hydrates full description & instruction in place
      isOnline = true;
      await tester.tap(find.text('Retry'));
      await tester.pumpAndSettle();

      expect(find.text('Full alert details unavailable offline'), findsNothing);
      expect(
          find.textContaining('Confirmed tornado 5 miles southwest of Dallas'),
          findsOneWidget);
      expect(find.textContaining('Take shelter now in an interior hallway'),
          findsOneWidget);
    });
  });

  group('FacilityStore and MainNavigationShell scan deduplication', () {
    test(
        'FacilityStore coalesces concurrent refresh(), reloads on catalogRevision, and unsubscribes on dispose',
        () async {
      final revision = ValueNotifier<int>(0);
      addTearDown(revision.dispose);

      var loadCalls = 0;
      final firstLoad = Completer<List<Facility>>();
      var nextFacilities = <Facility>[_sampleFacilities.first];

      final store = FacilityStore(
        catalogRevisionListenable: revision,
        loadFacilitiesFn: () async {
          loadCalls++;
          if (loadCalls == 1) return firstLoad.future;
          return nextFacilities;
        },
      );

      final f1 = store.refresh();
      final f2 = store.refresh();
      expect(identical(f1, f2), isTrue);
      expect(loadCalls, 1);
      expect(store.isRefreshing, isTrue);

      firstLoad.complete(nextFacilities);
      final results = await Future.wait([f1, f2]);
      expect(results[0].length, 1);
      expect(results[1].length, 1);
      expect(store.isLoaded, isTrue);
      expect(store.isLoading, isFalse);
      expect(store.isRefreshing, isFalse);

      // Incrementing catalogRevision triggers exactly one automatic reload.
      nextFacilities = _sampleFacilities;
      revision.value++;
      await Future<void>.delayed(Duration.zero);
      expect(loadCalls, 2);
      expect(store.facilities.length, 2);

      // Disposing unsubscribes from catalogRevision.
      store.dispose();
      revision.value++;
      await Future<void>.delayed(Duration.zero);
      expect(loadCalls, 2);
    });

    testWidgets(
        'MainNavigationShell cold launch calls getFacilities once and fetchAlerts once across all 3 tabs',
        (tester) async {
      var getFacilitiesCalls = 0;
      var fetchAlertsCalls = 0;

      DatabaseService.getFacilitiesOverride = () async {
        getFacilitiesCalls++;
        return _sampleFacilities;
      };
      ApiService.fetchAlertsOverride = () async {
        fetchAlertsCalls++;
        return AlertFetchResult(
          alerts: const [],
          source: AlertDataSource.live,
          failureCategory: AlertFetchFailureKind.none,
          lastSyncedAt: DateTime.utc(2026, 12, 22, 18, 0),
          statusCode: 200,
        );
      };

      await tester.pumpWidget(
        MaterialApp(
          theme: MissionControlTheme.darkTheme,
          home: MainNavigationShell(
            mapTileProvider: _MemoryTileProvider(),
          ),
        ),
      );
      await tester.pump();
      await tester.pump(const Duration(milliseconds: 200));

      expect(getFacilitiesCalls, 1);
      expect(fetchAlertsCalls, 1);

      // Switching to Facilities and Alerts tabs reuses shared stores with zero extra calls.
      await tester.tap(find.text('Facilities'));
      await tester.pump(const Duration(milliseconds: 100));
      expect(find.text('Dallas Command Center'), findsOneWidget);

      await tester.tap(find.text('Alerts'));
      await tester.pump(const Duration(milliseconds: 100));

      expect(getFacilitiesCalls, 1);
      expect(fetchAlertsCalls, 1);
    });

    testWidgets(
        'FacilityListScreen._syncCatalogNow triggers 1 getFacilities scan and 1 fetchAlerts refresh after syncCatalog succeeds',
        (tester) async {
      var getFacilitiesCalls = 0;
      var fetchAlertsCalls = 0;
      var currentFacilities = <Facility>[];

      DatabaseService.getFacilitiesOverride = () async {
        getFacilitiesCalls++;
        return currentFacilities;
      };
      ApiService.fetchAlertsOverride = () async {
        fetchAlertsCalls++;
        return AlertFetchResult(
          alerts: const [],
          source: AlertDataSource.live,
          failureCategory: AlertFetchFailureKind.none,
          lastSyncedAt: DateTime.utc(2026, 12, 22, 18, 0),
          statusCode: 200,
        );
      };
      ApiService.syncCatalogOverride = () async {
        currentFacilities = _sampleFacilities;
        return true;
      };

      await tester.pumpWidget(
        MaterialApp(
          theme: MissionControlTheme.darkTheme,
          home: MainNavigationShell(
            initialIndex: 1,
            mapTileProvider: _MemoryTileProvider(),
          ),
        ),
      );
      await tester.pump();
      await tester.pump(const Duration(milliseconds: 200));

      expect(getFacilitiesCalls, 1);
      expect(fetchAlertsCalls, 1);

      // Reset counters before manual catalog sync.
      getFacilitiesCalls = 0;
      fetchAlertsCalls = 0;

      await tester.tap(find.text('Sync Catalog'));
      await tester.pump();
      await tester.pump(const Duration(milliseconds: 200));

      expect(
          find.text('Facility catalog synced successfully.'), findsOneWidget);
      expect(find.text('Dallas Command Center'), findsOneWidget);
      expect(getFacilitiesCalls, 1);
      expect(fetchAlertsCalls, 1);
    });

    testWidgets(
        'MainNavigationShell._onPendingAlertDeepLink reuses loaded FacilityStore without extra DB scan',
        (tester) async {
      final now = DateTime.utc(2026, 12, 22, 18, 0);
      final alert = _makeAlert(
        id: 'deep-link-fac-reuse',
        event: 'Tornado Warning',
        description: 'Confirmed tornado.',
        instruction: 'Take shelter immediately.',
        effective: now.subtract(const Duration(minutes: 5)),
        expires: now.add(const Duration(minutes: 45)),
        affectedFacilityIds: const ['fac-1'],
      );

      var getFacilitiesCalls = 0;
      DatabaseService.getFacilitiesOverride = () async {
        getFacilitiesCalls++;
        return _sampleFacilities;
      };
      final alertStore = AlertStore(
        clock: () => now,
        fetchAlertsFn: () async => AlertFetchResult(
          alerts: [alert],
          source: AlertDataSource.live,
          failureCategory: AlertFetchFailureKind.none,
          lastSyncedAt: now,
        ),
      );
      addTearDown(alertStore.dispose);

      await tester.pumpWidget(
        MaterialApp(
          navigatorKey: appNavigatorKey,
          theme: MissionControlTheme.darkTheme,
          home: MainNavigationShell(
            alertStore: alertStore,
            mapTileProvider: _MemoryTileProvider(),
          ),
        ),
      );
      await tester.pump();
      await tester.pump(const Duration(milliseconds: 200));
      expect(getFacilitiesCalls, 1);

      NotificationService.instance.pendingAlertDeepLink.value =
          PendingAlertDeepLink(
        alertId: alert.id,
        fallbackAlert: alert,
      );
      await tester.pump();
      await tester.pump(const Duration(milliseconds: 300));

      expect(find.byType(AlertDetailScreen), findsOneWidget);
      expect(getFacilitiesCalls, 1);
    });
  });

  group('Centralized alert detail navigation callbacks', () {
    Map<String, dynamic> boxPolygon({
      required double minLon,
      required double minLat,
      required double maxLon,
      required double maxLat,
    }) {
      return {
        'type': 'Polygon',
        'coordinates': [
          [
            [minLon, minLat],
            [maxLon, minLat],
            [maxLon, maxLat],
            [minLon, maxLat],
            [minLon, minLat],
          ],
        ],
      };
    }

    int selectedTabIndex(WidgetTester tester) {
      final navRailFinder = find.byType(NavigationRail);
      if (navRailFinder.evaluate().isNotEmpty) {
        return tester.widget<NavigationRail>(navRailFinder).selectedIndex ?? -1;
      }
      return tester
          .widget<BottomNavigationBar>(find.byType(BottomNavigationBar))
          .currentIndex;
    }

    testWidgets(
        'push deep link AlertDetailScreen wires View on Map and facility tap to Map tab',
        (tester) async {
      final now = DateTime.now().toUtc();
      final mapController = MapController();
      final hydratedAlert = _makeAlert(
        id: 'push-nav-1',
        event: 'Tornado Warning',
        headline: 'Tornado Warning near Oklahoma City',
        description: 'Radar indicated rotation moving northeast.',
        instruction: 'Move to an interior room on the lowest floor.',
        effective: now.subtract(const Duration(minutes: 5)),
        expires: now.add(const Duration(minutes: 40)),
        affectedFacilityIds: const ['fac-1'],
        geometry: boxPolygon(
            minLon: -97.6, minLat: 35.0, maxLon: -97.2, maxLat: 35.4),
      );

      final store = AlertStore(
        fetchAlertsFn: () async => AlertFetchResult(
          alerts: [hydratedAlert],
          source: AlertDataSource.live,
          failureCategory: AlertFetchFailureKind.none,
          lastSyncedAt: now,
        ),
      );
      addTearDown(store.dispose);

      PushService.instance.handleNotificationTap({
        'aid': 'push-nav-1',
        'ev': 'Tornado Warning',
        'hd': 'Tornado Warning near Oklahoma City',
        'sev': 'Extreme',
        'src': 'nws',
        'facs': 'fac-1',
      });

      await tester.pumpWidget(
        MaterialApp(
          navigatorKey: appNavigatorKey,
          theme: MissionControlTheme.darkTheme,
          home: MainNavigationShell(
            alertStore: store,
            mapController: mapController,
            mapTileProvider: _MemoryTileProvider(),
          ),
        ),
      );
      await tester.pump();
      await tester.pump(const Duration(milliseconds: 500));

      expect(find.byType(AlertDetailScreen), findsOneWidget);
      expect(find.byKey(const Key('alert_detail_appbar_map_button')),
          findsOneWidget);
      expect(find.byKey(const Key('alert_detail_view_on_map')), findsOneWidget);
      expect(find.text('Dallas Command Center'), findsOneWidget);

      // Tap View on Map -> closes detail screen, switches to Map tab, frames polygon
      await tester
          .ensureVisible(find.byKey(const Key('alert_detail_view_on_map')));
      await tester.tap(find.byKey(const Key('alert_detail_view_on_map')));
      await tester.pumpAndSettle();

      expect(find.byType(AlertDetailScreen), findsNothing);
      expect(selectedTabIndex(tester), 0);
      expect(mapController.camera.center.latitude, closeTo(35.2, 0.35));
      expect(mapController.camera.center.longitude, closeTo(-97.4, 0.35));

      // Trigger warm-start deep link -> tap impacted facility row -> centers on fac-1
      PushService.instance.handleNotificationTap({
        'aid': 'push-nav-1',
        'ev': 'Tornado Warning',
        'hd': 'Tornado Warning near Oklahoma City',
        'sev': 'Extreme',
        'src': 'nws',
        'facs': 'fac-1',
      });
      await tester.pumpAndSettle();

      expect(find.byType(AlertDetailScreen), findsOneWidget);
      final facilityTile =
          find.widgetWithText(ListTile, 'Dallas Command Center');
      expect(facilityTile, findsOneWidget);
      await tester.ensureVisible(facilityTile);
      await tester.tap(facilityTile);
      await tester.pumpAndSettle();

      expect(find.byType(AlertDetailScreen), findsNothing);
      expect(selectedTabIndex(tester), 0);
      expect(mapController.camera.center.latitude, closeTo(32.78, 0.05));
      expect(mapController.camera.center.longitude, closeTo(-96.80, 0.05));
    });

    testWidgets(
        'Recently Expired AlertDetailScreen shows EXPIRED badge and supports map and facility navigation',
        (tester) async {
      final now = DateTime.now().toUtc();
      final mapController = MapController();

      final activeAlert = _makeAlert(
        id: 'active-live-1',
        event: 'Flash Flood Warning',
        severity: 'Severe',
        effective: now.subtract(const Duration(minutes: 20)),
        expires: now.add(const Duration(hours: 1)),
        affectedFacilityIds: const ['fac-1'],
      );
      final expiredAlert = _makeAlert(
        id: 'expired-recent-1',
        event: 'Severe Thunderstorm Warning',
        headline: 'Severe Thunderstorm Warning for North Texas facilities.',
        description: 'Radar indicated 60 mph wind gusts and quarter-size hail.',
        severity: 'Severe',
        effective: now.subtract(const Duration(hours: 2)),
        expires: now.subtract(const Duration(minutes: 15)),
        affectedFacilityIds: const ['fac-2'],
        geometry: boxPolygon(
            minLon: -96.1, minLat: 35.9, maxLon: -95.7, maxLat: 36.3),
      );

      final store = AlertStore(
        fetchAlertsFn: () async => AlertFetchResult(
          alerts: [activeAlert, expiredAlert],
          source: AlertDataSource.live,
          failureCategory: AlertFetchFailureKind.none,
          lastSyncedAt: now,
        ),
      );
      addTearDown(store.dispose);

      await tester.pumpWidget(
        MaterialApp(
          navigatorKey: appNavigatorKey,
          theme: MissionControlTheme.darkTheme,
          home: MainNavigationShell(
            alertStore: store,
            initialIndex: 2,
            mapController: mapController,
            mapTileProvider: _MemoryTileProvider(),
          ),
        ),
      );
      await tester.pump();
      await tester.pump(const Duration(milliseconds: 400));

      // Expand Recently Expired section and open the expired alert
      await tester.tap(find.byKey(const Key('recently_expired_toggle')));
      await tester.pumpAndSettle();

      await tester.tap(find.text('Severe Thunderstorm Warning'));
      await tester.pumpAndSettle();

      expect(find.byType(AlertDetailScreen), findsOneWidget);
      expect(
          find.byKey(const Key('alert_detail_expired_badge')), findsOneWidget);
      expect(
        find.descendant(
          of: find.byKey(const Key('alert_detail_expired_badge')),
          matching: find.text('EXPIRED'),
        ),
        findsOneWidget,
      );
      expect(find.byKey(const Key('alert_detail_appbar_map_button')),
          findsOneWidget);
      expect(find.byKey(const Key('alert_detail_view_on_map')), findsOneWidget);

      // Tap AppBar map icon -> closes detail screen, switches to Map tab, focuses expired polygon
      await tester.tap(find.byKey(const Key('alert_detail_appbar_map_button')));
      await tester.pumpAndSettle();

      expect(find.byType(AlertDetailScreen), findsNothing);
      expect(selectedTabIndex(tester), 0);
      expect(mapController.camera.center.latitude, closeTo(36.1, 0.35));
      expect(mapController.camera.center.longitude, closeTo(-95.9, 0.35));

      // Return to Alerts -> open expired alert again -> tap Fort Worth Hub facility row
      await tester.tap(find.text('Alerts'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Severe Thunderstorm Warning'));
      await tester.pumpAndSettle();

      final facilityTile = find.widgetWithText(ListTile, 'Fort Worth Hub');
      expect(facilityTile, findsOneWidget);
      await tester.ensureVisible(facilityTile);
      await tester.tap(facilityTile);
      await tester.pumpAndSettle();

      expect(find.byType(AlertDetailScreen), findsNothing);
      expect(selectedTabIndex(tester), 0);
      expect(mapController.camera.center.latitude, closeTo(32.75, 0.05));
      expect(mapController.camera.center.longitude, closeTo(-97.33, 0.05));
    });

    testWidgets(
        'AlarmOverlayScreen offline retry passes hydrated HazardAlert geometry to MapScreen',
        (tester) async {
      final now = DateTime.now().toUtc();
      final mapController = MapController();

      // Compact push stub has no geometry (only affectedFacilityIds: ['fac-1'] at 32.78, -96.80)
      final compactStub = NotificationService.buildCompactAlertFromPushData({
        'aid': 'alarm-hydrate-geo-1',
        'ev': 'Tornado Warning',
        'hd': 'Compact push headline',
        'sev': 'Extreme',
        'src': 'nws',
        'facs': 'fac-1',
      });
      expect(compactStub.geometry, isNull);

      // Hydrated alert carries live polygon geometry centered at (39.5, -104.9)
      final hydratedFull = _makeAlert(
        id: 'alarm-hydrate-geo-1',
        event: 'Tornado Warning',
        headline: 'Compact push headline',
        description:
            'Confirmed tornado moving northeast with full radar polygon.',
        instruction: 'Take shelter immediately.',
        effective: now.subtract(const Duration(minutes: 2)),
        expires: now.add(const Duration(minutes: 30)),
        affectedFacilityIds: const ['fac-1'],
        geometry: boxPolygon(
            minLon: -105.1, minLat: 39.3, maxLon: -104.7, maxLat: 39.7),
      );

      var isOnline = false;
      final store = AlertStore(
        fetchAlertsFn: () async {
          if (!isOnline) {
            return const AlertFetchResult(
              alerts: [],
              source: AlertDataSource.unavailable,
              failureCategory: AlertFetchFailureKind.network,
              errorMessage: 'Network unavailable.',
            );
          }
          return AlertFetchResult(
            alerts: [hydratedFull],
            source: AlertDataSource.live,
            failureCategory: AlertFetchFailureKind.none,
            lastSyncedAt: now,
          );
        },
      );
      addTearDown(store.dispose);

      await tester.pumpWidget(
        MaterialApp(
          navigatorKey: appNavigatorKey,
          theme: MissionControlTheme.darkTheme,
          home: MainNavigationShell(
            alertStore: store,
            initialIndex: 2,
            mapController: mapController,
            mapTileProvider: _MemoryTileProvider(),
          ),
        ),
      );
      await tester.pump();
      await tester.pump(const Duration(milliseconds: 300));

      // Trigger active alarm so MainNavigationShell pushes AlarmOverlayScreen with shared callbacks
      final tierConfig =
          MobileAlertProfile.defaults().tiers[AlertTierKey.critical]!;
      NotificationService.instance.activeAlarm.value = ActiveAlarmEvent(
        alert: compactStub,
        tierKey: AlertTierKey.critical,
        tierConfig: tierConfig,
      );
      await tester.pumpAndSettle();

      expect(find.byType(AlarmOverlayScreen), findsOneWidget);

      // Open details while offline -> shows compact stub + retry banner
      final detailsButton = find.text('Silence & View Full Alert Details');
      await tester.ensureVisible(detailsButton);
      await tester.tap(detailsButton);
      await tester.runAsync(
          () => Future<void>.delayed(const Duration(milliseconds: 50)));
      await tester.pumpAndSettle();

      expect(find.byType(AlertDetailScreen), findsOneWidget);
      expect(
          find.text('Full alert details unavailable offline'), findsOneWidget);

      // Restore connectivity and retry hydration
      isOnline = true;
      await tester.tap(find.text('Retry'));
      await tester.runAsync(
          () => Future<void>.delayed(const Duration(milliseconds: 50)));
      await tester.pumpAndSettle();

      expect(find.text('Full alert details unavailable offline'), findsNothing);
      expect(find.textContaining('Confirmed tornado moving northeast'),
          findsOneWidget);

      // Tap View on Map -> MapScreen must frame the newly hydrated polygon (39.5, -104.9),
      // NOT the pre-hydration stub fallback facility (32.78, -96.80).
      await tester
          .ensureVisible(find.byKey(const Key('alert_detail_view_on_map')));
      await tester.tap(find.byKey(const Key('alert_detail_view_on_map')));
      await tester.pumpAndSettle();

      expect(find.byType(AlertDetailScreen), findsNothing);
      expect(selectedTabIndex(tester), 0);
      expect(mapController.camera.center.latitude, closeTo(39.5, 0.35));
      expect(mapController.camera.center.longitude, closeTo(-104.9, 0.35));
    });
  });
}
