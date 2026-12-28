// client/test/sync_status_test.dart
// Unit & widget tests for typed AlertFetchResult, error banners, and profile sync retry UX.

import 'dart:async';
import 'dart:convert';
import 'dart:io';
import 'dart:typed_data';

// ignore: deprecated_member_use
import 'package:flutter/material.dart';
import 'package:flutter_map/flutter_map.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:region_alerts_client/main.dart';
import 'package:region_alerts_client/models/alert.dart';
import 'package:region_alerts_client/models/alert_tier.dart';
import 'package:region_alerts_client/models/facility.dart';
import 'package:region_alerts_client/screens/alert_tiers_screen.dart';
import 'package:region_alerts_client/screens/event_routing_screen.dart';
import 'package:region_alerts_client/screens/facility_list_screen.dart';
import 'package:region_alerts_client/screens/map_screen.dart';
import 'package:region_alerts_client/services/alert_profile_service.dart';
import 'package:region_alerts_client/services/api_service.dart';
import 'package:region_alerts_client/services/database_service.dart';
import 'package:region_alerts_client/services/settings_store.dart';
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

HazardAlert _sampleAlert(
    {String id = 'alert-1', String event = 'Tornado Warning'}) {
  final now = DateTime.now().toUtc();
  return HazardAlert(
    id: id,
    event: event,
    headline: 'Tornado Warning issued for Test County',
    severity: 'Extreme',
    effective: now.subtract(const Duration(minutes: 30)),
    expires: now.add(const Duration(hours: 2)),
    affectedFacilityIds: const ['fac-1'],
    sourceFeed: 'nws',
  );
}

Facility _sampleFacility() {
  return const Facility(
    id: 'fac-1',
    name: 'Mission Control HQ',
    lat: 33.8361,
    lon: -81.1637,
    state: 'SC',
    county: 'Richland',
  );
}

void main() {
  setUp(() {
    SharedPreferences.setMockInitialValues({});
    FlutterSecureStorage.setMockInitialValues({});
    ApiService.resetAlertsCacheForTesting();
  });

  tearDown(() {
    ApiService.resetAlertsCacheForTesting();
    ApiService.fetchAlertsOverride = null;
    ApiService.putJsonOverride = null;
    SettingsStore.instance.resetForTesting();
    DatabaseService.getFacilitiesOverride = null;
  });

  group('ApiService.fetchAlerts typed results', () {
    const sampleTimestamp = '2026-06-01T15:30:00.000Z';

    test('returns live result on HTTP 200 and saves alerts', () async {
      final saved = <HazardAlert>[];
      final notified = <HazardAlert>[];

      final now = DateTime.now().toUtc();
      final mockClient = MockClient((request) async {
        expect(request.url.path, '/api/alerts');
        return http.Response(
          jsonEncode({
            'alerts': [
              {
                'id': 'a-200',
                'event': 'Severe Thunderstorm Warning',
                'severity': 'Severe',
                'effective':
                    now.subtract(const Duration(minutes: 15)).toIso8601String(),
                'expires': now.add(const Duration(hours: 1)).toIso8601String(),
                'sourceFeed': 'nws',
              }
            ],
          }),
          200,
        );
      });

      final result = await ApiService.fetchAlerts(
        client: mockClient,
        baseUrlOverride: 'https://example.test',
        headersBuilder: () async => {'Accept': 'application/json'},
        saveAlerts: (alerts) async => saved.addAll(alerts),
        notifyNewAlerts: (alerts) async => notified.addAll(alerts),
        loadMetaValue: (key) async =>
            key == 'alerts_last_fetch' ? sampleTimestamp : null,
      );

      expect(result.source, AlertDataSource.live);
      expect(result.failureCategory, AlertFetchFailureKind.none);
      expect(result.errorMessage, isNull);
      expect(result.alerts.length, 1);
      expect(result.alerts.first.event, 'Severe Thunderstorm Warning');
      expect(result.lastSyncedAt, DateTime.parse(sampleTimestamp));
      expect(saved.length, 1);
      expect(notified.length, 1);
    });

    test(
        'returns cachedFallback with timeout failure when request times out and cache exists',
        () async {
      final cached = [_sampleAlert()];
      final mockClient = MockClient((_) async {
        throw TimeoutException('Request timed out');
      });

      final result = await ApiService.fetchAlerts(
        client: mockClient,
        baseUrlOverride: 'https://example.test',
        headersBuilder: () async => {'Accept': 'application/json'},
        loadCachedAlerts: () async => cached,
        loadMetaValue: (key) async =>
            key == 'alerts_last_fetch' ? sampleTimestamp : null,
      );

      expect(result.source, AlertDataSource.cachedFallback);
      expect(result.failureCategory, AlertFetchFailureKind.timeout);
      expect(result.alerts.length, 1);
      expect(result.lastSyncedAt, DateTime.parse(sampleTimestamp));
      expect(result.errorMessage, isNotEmpty);
    });

    test(
        'returns unavailable with network failure when SocketException occurs and cache is empty',
        () async {
      final mockClient = MockClient((_) async {
        throw const SocketException('No route to host');
      });

      final result = await ApiService.fetchAlerts(
        client: mockClient,
        baseUrlOverride: 'https://example.test',
        headersBuilder: () async => {'Accept': 'application/json'},
        loadCachedAlerts: () async => const [],
        loadMetaValue: (_) async => null,
      );

      expect(result.source, AlertDataSource.unavailable);
      expect(result.failureCategory, AlertFetchFailureKind.network);
      expect(result.alerts, isEmpty);
      expect(result.lastSyncedAt, isNull);
    });

    test('returns auth failure category on HTTP 401 and 403', () async {
      for (final status in [401, 403]) {
        final mockClient =
            MockClient((_) async => http.Response('Unauthorized', status));

        final result = await ApiService.fetchAlerts(
          client: mockClient,
          baseUrlOverride: 'https://example.test',
          headersBuilder: () async => {'Accept': 'application/json'},
          loadCachedAlerts: () async => [_sampleAlert()],
          loadMetaValue: (key) async =>
              key == 'alerts_last_fetch' ? sampleTimestamp : null,
        );

        expect(result.source, AlertDataSource.cachedFallback);
        expect(result.failureCategory, AlertFetchFailureKind.auth);
        expect(result.statusCode, status);
        expect(result.isAuthError, isTrue);
      }
    });

    test('returns server failure category on HTTP 500', () async {
      final mockClient =
          MockClient((_) async => http.Response('Internal Server Error', 500));

      final result = await ApiService.fetchAlerts(
        client: mockClient,
        baseUrlOverride: 'https://example.test',
        headersBuilder: () async => {'Accept': 'application/json'},
        loadCachedAlerts: () async => const [],
        loadMetaValue: (_) async => null,
      );

      expect(result.source, AlertDataSource.unavailable);
      expect(result.failureCategory, AlertFetchFailureKind.server);
      expect(result.statusCode, 500);
    });

    test('returns parse failure category on malformed JSON payload', () async {
      final mockClient =
          MockClient((_) async => http.Response('{not valid json', 200));

      final result = await ApiService.fetchAlerts(
        client: mockClient,
        baseUrlOverride: 'https://example.test',
        headersBuilder: () async => {'Accept': 'application/json'},
        loadCachedAlerts: () async => const [],
        loadMetaValue: (_) async => null,
      );

      expect(result.source, AlertDataSource.unavailable);
      expect(result.failureCategory, AlertFetchFailureKind.parse);
    });
  });

  group('ActiveAlertsListScreen sync states', () {
    setUp(() {
      DatabaseService.getFacilitiesOverride = () async => [_sampleFacility()];
    });

    testWidgets('shows Sync Failed instead of green All Clear when unavailable',
        (tester) async {
      var calls = 0;
      ApiService.fetchAlertsOverride = () async {
        calls++;
        if (calls == 1) {
          return const AlertFetchResult(
            alerts: [],
            source: AlertDataSource.unavailable,
            failureCategory: AlertFetchFailureKind.network,
            errorMessage:
                'Network unavailable. Unable to reach the alert server.',
          );
        }
        return AlertFetchResult(
          alerts: const [],
          source: AlertDataSource.live,
          failureCategory: AlertFetchFailureKind.none,
          lastSyncedAt: DateTime.utc(2026, 6, 1, 15, 30),
        );
      };

      await tester.pumpWidget(
        MaterialApp(
          theme: MissionControlTheme.darkTheme,
          home: const ActiveAlertsListScreen(),
        ),
      );
      await tester.pumpAndSettle();

      expect(find.text('Sync Failed'), findsOneWidget);
      expect(find.text('All Clear'), findsNothing);
      expect(find.text('Retry'), findsOneWidget);

      await tester.tap(find.text('Retry'));
      await tester.pumpAndSettle();

      expect(calls, 2);
      expect(find.text('All Clear'), findsOneWidget);
    });

    testWidgets(
        'shows amber cached banner with lastSyncedAt and Retry when cachedFallback',
        (tester) async {
      final lastSync = DateTime.utc(2026, 6, 1, 15, 30);
      ApiService.fetchAlertsOverride = () async => AlertFetchResult(
            alerts: [_sampleAlert()],
            source: AlertDataSource.cachedFallback,
            failureCategory: AlertFetchFailureKind.timeout,
            errorMessage:
                'Request timed out while contacting the alert server.',
            lastSyncedAt: lastSync,
          );

      await tester.pumpWidget(
        MaterialApp(
          theme: MissionControlTheme.darkTheme,
          home: const ActiveAlertsListScreen(),
        ),
      );
      await tester.pumpAndSettle();

      expect(find.text('Offline — Showing Cached Alerts'), findsOneWidget);
      expect(
          find.textContaining('Last verified: ${formatLastSyncedAt(lastSync)}'),
          findsOneWidget);
      expect(find.text('Tornado Warning'), findsOneWidget);
      expect(find.text('Retry'), findsOneWidget);
      expect(find.text('All Clear'), findsNothing);
    });

    testWidgets('shows Settings shortcut on HTTP 401 auth failure',
        (tester) async {
      var openedSettings = false;
      ApiService.fetchAlertsOverride = () async => const AlertFetchResult(
            alerts: [],
            source: AlertDataSource.unavailable,
            failureCategory: AlertFetchFailureKind.auth,
            errorMessage:
                'Authentication failed (HTTP 401). Update credentials in Settings.',
            statusCode: 401,
          );

      await tester.pumpWidget(
        MaterialApp(
          theme: MissionControlTheme.darkTheme,
          home: ActiveAlertsListScreen(
              onOpenSettings: () => openedSettings = true),
        ),
      );
      await tester.pumpAndSettle();

      expect(find.text('Authentication Failed'), findsOneWidget);
      expect(find.text('Settings'), findsOneWidget);

      await tester.tap(find.text('Settings'));
      await tester.pumpAndSettle();
      expect(openedSettings, isTrue);
    });
  });

  group('MapScreen and FacilityListScreen sync states', () {
    setUp(() {
      SharedPreferences.setMockInitialValues({});
      DatabaseService.getFacilitiesOverride = () async => [_sampleFacility()];
    });

    testWidgets(
        'MapScreen colors status dot amber on cachedFallback and shows timestamp + Retry',
        (tester) async {
      final lastSync = DateTime.utc(2026, 6, 1, 15, 30);
      var calls = 0;
      ApiService.fetchAlertsOverride = () async {
        calls++;
        if (calls == 1) {
          return AlertFetchResult(
            alerts: [_sampleAlert()],
            source: AlertDataSource.cachedFallback,
            failureCategory: AlertFetchFailureKind.network,
            errorMessage:
                'Network unavailable. Unable to reach the alert server.',
            lastSyncedAt: lastSync,
          );
        }
        return AlertFetchResult(
          alerts: const [],
          source: AlertDataSource.live,
          failureCategory: AlertFetchFailureKind.none,
          lastSyncedAt: lastSync,
        );
      };

      await tester.pumpWidget(
        MaterialApp(
          theme: MissionControlTheme.darkTheme,
          home: MapScreen(tileProvider: _MemoryTileProvider()),
        ),
      );
      await tester.pumpAndSettle();

      final dotContainer =
          tester.widget<Container>(find.byKey(const Key('map_status_dot')));
      final dotDecoration = dotContainer.decoration as BoxDecoration;
      expect(dotDecoration.color, MissionControlTheme.alertAmber);
      expect(
          find.textContaining('Last verified: ${formatLastSyncedAt(lastSync)}'),
          findsOneWidget);
      expect(find.text('Retry'), findsOneWidget);

      await tester.tap(find.text('Retry'));
      await tester.pumpAndSettle();

      expect(calls, 2);
      final liveDot =
          tester.widget<Container>(find.byKey(const Key('map_status_dot')));
      expect((liveDot.decoration as BoxDecoration).color,
          MissionControlTheme.safeGreen);
    });

    testWidgets(
        'MapScreen colors status dot red on HTTP 401 auth error and provides Settings shortcut',
        (tester) async {
      var openedSettings = false;
      ApiService.fetchAlertsOverride = () async => const AlertFetchResult(
            alerts: [],
            source: AlertDataSource.unavailable,
            failureCategory: AlertFetchFailureKind.auth,
            errorMessage:
                'Authentication failed (HTTP 401). Update credentials in Settings.',
            statusCode: 401,
          );

      await tester.pumpWidget(
        MaterialApp(
          theme: MissionControlTheme.darkTheme,
          home: MapScreen(
            onOpenSettings: () => openedSettings = true,
            tileProvider: _MemoryTileProvider(),
          ),
        ),
      );
      await tester.pumpAndSettle();

      final dotContainer =
          tester.widget<Container>(find.byKey(const Key('map_status_dot')));
      final dotDecoration = dotContainer.decoration as BoxDecoration;
      expect(dotDecoration.color, MissionControlTheme.alertRed);
      expect(find.text('Settings'), findsOneWidget);
      expect(find.text('Retry'), findsOneWidget);

      await tester.tap(find.text('Settings'));
      await tester.pumpAndSettle();
      expect(openedSettings, isTrue);
    });

    testWidgets(
        'FacilityListScreen displays stale status banner with timestamp and Retry',
        (tester) async {
      final lastSync = DateTime.utc(2026, 6, 1, 15, 30);
      var calls = 0;
      ApiService.fetchAlertsOverride = () async {
        calls++;
        if (calls == 1) {
          return AlertFetchResult(
            alerts: [_sampleAlert()],
            source: AlertDataSource.cachedFallback,
            failureCategory: AlertFetchFailureKind.network,
            errorMessage:
                'Network unavailable. Unable to reach the alert server.',
            lastSyncedAt: lastSync,
          );
        }
        return AlertFetchResult(
          alerts: const [],
          source: AlertDataSource.live,
          failureCategory: AlertFetchFailureKind.none,
          lastSyncedAt: lastSync,
        );
      };

      await tester.pumpWidget(
        MaterialApp(
          theme: MissionControlTheme.darkTheme,
          home: const FacilityListScreen(),
        ),
      );
      await tester.pumpAndSettle();

      expect(find.text('Offline — Showing Cached Alerts'), findsOneWidget);
      expect(
          find.textContaining('Last verified: ${formatLastSyncedAt(lastSync)}'),
          findsOneWidget);
      expect(find.text('Mission Control HQ'), findsOneWidget);

      await tester.tap(find.text('Retry'));
      await tester.pumpAndSettle();

      expect(calls, 2);
      expect(find.text('Offline — Showing Cached Alerts'), findsNothing);
    });
  });

  group('AlertTiersScreen and EventRoutingScreen profile sync error snackbar',
      () {
    setUp(() {
      SharedPreferences.setMockInitialValues({});
      ApiService.putJsonOverride = null;
      SettingsStore.instance.resetForTesting();
      AlertProfileService.instance.profileNotifier.value =
          MobileAlertProfile.defaults();
    });

    tearDown(() {
      ApiService.putJsonOverride = null;
      SettingsStore.instance.resetForTesting();
    });

    testWidgets(
        'AlertTiersScreen shows warning snackbar with working Retry when sync fails',
        (tester) async {
      var saveCalls = 0;
      ApiService.putJsonOverride = (path, body) async {
        saveCalls++;
        return saveCalls >= 2 ? {'alerts': <String, dynamic>{}} : null;
      };

      await tester.pumpWidget(
        MaterialApp(
          theme: MissionControlTheme.darkTheme,
          home: const AlertTiersScreen(),
        ),
      );
      await tester.pumpAndSettle();

      await tester.scrollUntilVisible(find.text('CRITICAL TIER'), 300,
          scrollable: find.byType(Scrollable).first);
      await tester.tap(find.text('CRITICAL TIER'));
      await tester.pumpAndSettle();
      await tester.scrollUntilVisible(
          find.text('Bypass Do Not Disturb (DND)'), 200,
          scrollable: find.byType(Scrollable).first);
      await tester
          .ensureVisible(find.text('Bypass Do Not Disturb (DND)').first);
      await tester.pumpAndSettle();
      await tester.tap(find.text('Bypass Do Not Disturb (DND)').first);
      await tester.pumpAndSettle();

      expect(saveCalls, 1);
      expect(find.text('Saved locally only — failed to sync with server.'),
          findsOneWidget);
      expect(find.text('Retry'), findsOneWidget);

      await tester.tap(find.text('Retry'));
      await tester.pumpAndSettle();

      expect(saveCalls, 2);
      expect(find.text('Alert profile synced with server.'), findsOneWidget);

      // Also verify second tier-level mutation (_saveTier) shows warning snackbar on failure
      saveCalls = 0;
      ApiService.putJsonOverride = (path, body) async {
        saveCalls++;
        return null;
      };
      final dndFinder = find.text('Override Silent Mode & Volume').first;
      await tester.ensureVisible(dndFinder);
      await tester.pumpAndSettle();
      await tester.tap(dndFinder);
      await tester.pumpAndSettle();

      expect(saveCalls, 1);
      expect(find.text('Saved locally only — failed to sync with server.'),
          findsOneWidget);
    });

    testWidgets(
        'EventRoutingScreen shows warning snackbar with working Retry on reset, category, and override failures',
        (tester) async {
      var saveCalls = 0;
      ApiService.putJsonOverride = (path, body) async {
        saveCalls++;
        return saveCalls >= 2 ? {'alerts': <String, dynamic>{}} : null;
      };

      await tester.pumpWidget(
        MaterialApp(
          theme: MissionControlTheme.darkTheme,
          home: const EventRoutingScreen(),
        ),
      );
      await tester.pumpAndSettle();

      // 1. Reset failure + Retry recovery
      await tester.tap(find.text('Reset'));
      await tester.pumpAndSettle();

      expect(saveCalls, 0);
      expect(find.text('Reset Routing Only'), findsOneWidget);

      await tester.tap(find.text('Reset Routing Only'));
      await tester.pumpAndSettle();

      expect(saveCalls, 1);
      expect(find.text('Saved locally only — failed to sync with server.'),
          findsOneWidget);
      expect(find.text('Retry'), findsOneWidget);

      await tester.tap(find.text('Retry'));
      await tester.pumpAndSettle();

      expect(saveCalls, 2);
      expect(find.text('Alert profile synced with server.'), findsOneWidget);

      // 2. Category default failure
      saveCalls = 0;
      ApiService.putJsonOverride = (path, body) async {
        saveCalls++;
        return null;
      };

      await tester.tap(find.text('URGENT').first);
      await tester.pumpAndSettle();
      await tester.tap(find.text('Subtle').last);
      await tester.pumpAndSettle();

      expect(saveCalls, 1);
      expect(find.text('Saved locally only — failed to sync with server.'),
          findsOneWidget);

      // 3. Event override failure
      saveCalls = 0;
      await tester.tap(find.text('NWS Severe Convective'));
      await tester.pumpAndSettle();
      final tornadoPill = find
          .descendant(
            of: find.widgetWithText(ListTile, 'Tornado Warning'),
            matching: find.byType(InkWell),
          )
          .last;
      await tester.ensureVisible(tornadoPill);
      await tester.pumpAndSettle();
      await tester.tap(tornadoPill);
      await tester.pumpAndSettle();
      await tester.tap(find.text('Standard').last);
      await tester.pumpAndSettle();

      expect(saveCalls, 1);
      expect(find.text('Saved locally only — failed to sync with server.'),
          findsOneWidget);
    });
  });

  group('Feed health contract propagation', () {
    FeedStatusSnapshot sampleDegradedSnapshot() {
      return FeedStatusSnapshot.fromJson({
        'lastRun': '2026-06-01T15:30:00.000Z',
        'feeds': {
          'nws': {
            'ok': false,
            'count': 1,
            'status': 'degraded',
            'error': 'HTTP 503 Service Unavailable',
            'unreachableMins': 8,
            'isStale': false,
          },
          'usgs': {
            'ok': false,
            'count': 0,
            'status': 'stale',
            'error': 'ETIMEDOUT',
            'unreachableMins': 22,
            'isStale': true,
          },
          'nhc': {'ok': true, 'count': 0, 'status': 'active'},
          'nifc': {'ok': true, 'count': 0, 'status': 'active'},
        },
      });
    }

    test(
        'ApiService.fetchAlerts parses feedStatus and per-alert feedStale/feedUnreachableMins',
        () async {
      final mockClient = MockClient((_) async {
        return http.Response(
          jsonEncode({
            'alerts': [
              {
                'id': 'a-stale',
                'event': 'Tornado Warning',
                'severity': 'Extreme',
                'effective': '2026-06-01T15:00:00.000Z',
                'expires': '2026-06-01T16:00:00.000Z',
                'sourceFeed': 'nws',
                'feedStale': true,
                'feedUnreachableMins': 14,
              }
            ],
            'feedStatus': {
              'lastRun': '2026-06-01T15:30:00.000Z',
              'feeds': {
                'nws': {
                  'ok': false,
                  'count': 1,
                  'status': 'degraded',
                  'error': 'HTTP 503',
                  'unreachableMins': 14,
                  'isStale': false,
                },
                'usgs': {'ok': true, 'count': 0, 'status': 'active'},
              },
            },
          }),
          200,
        );
      });

      final result = await ApiService.fetchAlerts(
        client: mockClient,
        baseUrlOverride: 'https://example.test',
        headersBuilder: () async => {'Accept': 'application/json'},
        saveAlerts: (_) async {},
        notifyNewAlerts: (_) async {},
        loadMetaValue: (_) async => '2026-06-01T15:30:00.000Z',
        now: DateTime.utc(2026, 6, 1, 15, 30),
      );

      expect(result.isLive, isTrue);
      expect(result.hasDegradedFeeds, isTrue);
      expect(result.isFeedDegraded, isTrue);
      expect(result.isAllFeedsHealthy, isFalse);
      expect(result.feedStatus?.totalFeeds, 2);
      expect(result.feedStatus?.healthyFeeds, 1);
      expect(result.feedStatus?.degradedFeeds.single.key, 'nws');
      expect(result.feedStatus?.degradedFeeds.single.unreachableMins, 14);
      expect(result.alerts.single.feedStale, isTrue);
      expect(result.alerts.single.feedUnreachableMins, 14);
    });

    test(
        'SQLite v3->v4 migration preserves existing cached_alerts and persists feedStale fields',
        () async {
      sqfliteFfiInit();
      final db = await databaseFactoryFfiNoIsolate.openDatabase(
        inMemoryDatabasePath,
      );
      try {
        // Simulate v3 schema without feedStale / feedUnreachableMins
        await db.execute('''
          CREATE TABLE cached_alerts (
            id TEXT PRIMARY KEY,
            event TEXT NOT NULL,
            headline TEXT,
            description TEXT,
            instruction TEXT,
            severity TEXT NOT NULL,
            urgency TEXT,
            certainty TEXT,
            areaDesc TEXT,
            effective TEXT NOT NULL,
            expires TEXT NOT NULL,
            affectedFacilityIds TEXT,
            sourceFeed TEXT,
            geometry TEXT
          )
        ''');
        await db.execute('''
          CREATE TABLE sync_meta (
            key TEXT PRIMARY KEY,
            value TEXT NOT NULL
          )
        ''');
        await db.insert('cached_alerts', {
          'id': 'legacy-1',
          'event': 'Flood Advisory',
          'severity': 'Moderate',
          'effective': '2026-06-01T14:00:00.000Z',
          'expires': '2026-06-01T18:00:00.000Z',
          'affectedFacilityIds': 'fac-1',
          'sourceFeed': 'nws',
        });

        await DatabaseService.instance.migrateSchema(db, 3, 4);

        final legacyRows = await db
            .query('cached_alerts', where: 'id = ?', whereArgs: ['legacy-1']);
        expect(legacyRows.length, 1);
        final legacyAlert = HazardAlert.fromMap(legacyRows.first);
        expect(legacyAlert.event, 'Flood Advisory');
        expect(legacyAlert.feedStale, isFalse);
        expect(legacyAlert.feedUnreachableMins, isNull);

        // Now persist a retained stale alert and read it back
        final staleAlert = HazardAlert(
          id: 'stale-2',
          event: 'Severe Thunderstorm Warning',
          severity: 'Severe',
          effective: DateTime.utc(2026, 6, 1, 15, 0),
          expires: DateTime.utc(2026, 6, 1, 17, 0),
          affectedFacilityIds: const ['fac-1'],
          sourceFeed: 'nws',
          feedStale: true,
          feedUnreachableMins: 22,
        );
        await db.insert('cached_alerts', staleAlert.toMap());
        final staleRows = await db
            .query('cached_alerts', where: 'id = ?', whereArgs: ['stale-2']);
        expect(staleRows.length, 1);
        final restored = HazardAlert.fromMap(staleRows.first);
        expect(restored.feedStale, isTrue);
        expect(restored.feedUnreachableMins, 22);
      } finally {
        await db.close();
      }
    });

    testWidgets(
        'ActiveAlertsListScreen shows amber degraded banner, expandable details, and Status Unverified empty state',
        (tester) async {
      var fetchCalls = 0;
      ApiService.fetchAlertsOverride = () async {
        fetchCalls++;
        return AlertFetchResult(
          alerts: const [],
          source: AlertDataSource.live,
          failureCategory: AlertFetchFailureKind.none,
          lastSyncedAt: DateTime.utc(2026, 6, 1, 15, 30),
          statusCode: 200,
          feedStatus: sampleDegradedSnapshot(),
        );
      };
      DatabaseService.getFacilitiesOverride = () async => [_sampleFacility()];

      await tester.pumpWidget(
        MaterialApp(
          theme: MissionControlTheme.darkTheme,
          home: const ActiveAlertsListScreen(),
        ),
      );
      await tester.pumpAndSettle();

      // Green All Clear must NOT appear
      expect(find.text('All Clear'), findsNothing);
      // Amber Status Unverified and degraded banner appear
      expect(find.text('Status Unverified'), findsOneWidget);
      expect(find.byKey(const Key('degraded_feed_banner')), findsOneWidget);
      expect(
          find.textContaining('Coverage Degraded — 2 of 4 Feeds Unreachable'),
          findsOneWidget);
      expect(find.textContaining('USGS (22m)'), findsOneWidget);
      expect(find.textContaining('NWS (8m)'), findsOneWidget);

      // Compact by default, expands on Show Details
      expect(find.text('Show Details'), findsOneWidget);
      expect(find.text('USGS (Seismic) — Unreachable 22m'), findsNothing);

      await tester.tap(find.byKey(const Key('degraded_feed_toggle_details')));
      await tester.pumpAndSettle();

      expect(find.text('Hide Details'), findsOneWidget);
      expect(find.text('USGS (Seismic) — Unreachable 22m'), findsOneWidget);
      expect(find.text('NWS (Weather) — Unreachable 8m'), findsOneWidget);
      expect(find.text('STALE'), findsOneWidget);
      expect(find.text('DEGRADED'), findsOneWidget);

      // Retry triggers reload
      await tester.tap(find.text('Retry'));
      await tester.pumpAndSettle();
      expect(fetchCalls, 2);
    });

    testWidgets(
        'ActiveAlertsListScreen renders stale badge for retained alerts with feedStale: true',
        (tester) async {
      final staleAlert = HazardAlert(
        id: 'stale-alert-1',
        event: 'Tornado Warning',
        headline: 'Tornado Warning retained during outage',
        severity: 'Extreme',
        effective: DateTime.now().toUtc().subtract(const Duration(hours: 1)),
        expires: DateTime.now().toUtc().add(const Duration(hours: 2)),
        affectedFacilityIds: const ['fac-1'],
        sourceFeed: 'nws',
        feedStale: true,
        feedUnreachableMins: 18,
      );

      ApiService.fetchAlertsOverride = () async => AlertFetchResult(
            alerts: [staleAlert],
            source: AlertDataSource.live,
            failureCategory: AlertFetchFailureKind.none,
            lastSyncedAt: DateTime.utc(2026, 6, 1, 15, 30),
            statusCode: 200,
            feedStatus: sampleDegradedSnapshot(),
          );
      DatabaseService.getFacilitiesOverride = () async => [_sampleFacility()];

      await tester.pumpWidget(
        MaterialApp(
          theme: MissionControlTheme.darkTheme,
          home: const ActiveAlertsListScreen(),
        ),
      );
      await tester.pumpAndSettle();

      expect(find.byKey(const Key('degraded_feed_banner')), findsOneWidget);
      expect(find.text('Tornado Warning'), findsOneWidget);
      expect(find.text('Cached (18m offline)'), findsOneWidget);
    });

    testWidgets(
        'MapScreen and FacilityListScreen replace green NOMINAL indicators with amber unverified states when feeds are degraded',
        (tester) async {
      ApiService.fetchAlertsOverride = () async => AlertFetchResult(
            alerts: const [],
            source: AlertDataSource.live,
            failureCategory: AlertFetchFailureKind.none,
            lastSyncedAt: DateTime.utc(2026, 6, 1, 15, 30),
            statusCode: 200,
            feedStatus: sampleDegradedSnapshot(),
          );
      DatabaseService.getFacilitiesOverride = () async => [_sampleFacility()];

      // 1. MapScreen
      await tester.pumpWidget(
        MaterialApp(
          theme: MissionControlTheme.darkTheme,
          home: MapScreen(tileProvider: _MemoryTileProvider()),
        ),
      );
      await tester.pump();
      await tester.pump(const Duration(milliseconds: 200));

      final dot =
          tester.widget<Container>(find.byKey(const Key('map_status_dot')));
      final decoration = dot.decoration! as BoxDecoration;
      expect(decoration.color, MissionControlTheme.alertAmber);
      expect(find.textContaining('Coverage Degraded'), findsOneWidget);

      // 2. FacilityListScreen
      await tester.pumpWidget(
        MaterialApp(
          theme: MissionControlTheme.darkTheme,
          home: const FacilityListScreen(),
        ),
      );
      await tester.pumpAndSettle();

      expect(find.byKey(const Key('degraded_feed_banner')), findsOneWidget);
      expect(find.byIcon(Icons.check_circle_outline), findsNothing);
      expect(find.byIcon(Icons.help_outline), findsOneWidget);
    });
  });

  group('ApiService.fetchAlerts ETag conditional polling and persistent client',
      () {
    test('reuses a persistent http.Client across calls until reset', () {
      final first = ApiService.sharedHttpClientForTesting;
      final second = ApiService.sharedHttpClientForTesting;
      expect(identical(first, second), isTrue);

      ApiService.resetAlertsCacheForTesting();
      final afterReset = ApiService.sharedHttpClientForTesting;
      expect(identical(first, afterReset), isFalse);
    });

    test(
        'sends If-None-Match on subsequent poll and handles HTTP 304 without saveAlerts or notifyNewAlerts',
        () async {
      final t1 = DateTime.utc(2026, 12, 22, 18, 0);
      final t2 = t1.add(const Duration(minutes: 20));
      var requestCount = 0;
      var saveCalls = 0;
      var notifyCalls = 0;
      final seenIfNoneMatch = <String?>[];
      final responsePayloadBytes = <int>[];

      final mockClient = MockClient((request) async {
        requestCount++;
        seenIfNoneMatch.add(request.headers['If-None-Match']);
        if (requestCount == 1) {
          final body = jsonEncode({
            'alerts': [
              {
                'id': 'a-expiring',
                'event': 'Wind Advisory',
                'severity': 'Moderate',
                'effective':
                    t1.subtract(const Duration(minutes: 30)).toIso8601String(),
                'expires':
                    t1.add(const Duration(minutes: 10)).toIso8601String(),
                'sourceFeed': 'nws',
              },
              {
                'id': 'a-active',
                'event': 'Tornado Warning',
                'severity': 'Extreme',
                'effective':
                    t1.subtract(const Duration(minutes: 10)).toIso8601String(),
                'expires': t1.add(const Duration(hours: 1)).toIso8601String(),
                'sourceFeed': 'nws',
              },
            ],
            'feedStatus': {
              'lastRun': t1.toIso8601String(),
              'feeds': {
                'nws': {
                  'ok': false,
                  'status': 'degraded',
                  'unreachableMins': 15,
                  'isStale': true,
                },
              },
            },
          });
          responsePayloadBytes.add(body.length);
          return http.Response(body, 200,
              headers: {'ETag': '"alerts-etag-v1"'});
        }
        responsePayloadBytes.add(0);
        return http.Response('', 304, headers: {'ETag': '"alerts-etag-v1"'});
      });

      final firstResult = await ApiService.fetchAlerts(
        client: mockClient,
        baseUrlOverride: 'https://example.test',
        headersBuilder: () async => const {'Accept': 'application/json'},
        saveAlerts: (_) async => saveCalls++,
        notifyNewAlerts: (_) async => notifyCalls++,
        loadMetaValue: (_) async => t1.toIso8601String(),
        now: t1,
      );

      expect(firstResult.isLive, isTrue);
      expect(firstResult.statusCode, 200);
      expect(firstResult.alerts.map((a) => a.id).toList(),
          ['a-expiring', 'a-active']);
      expect(firstResult.hasDegradedFeeds, isTrue);
      expect(saveCalls, 1);
      expect(notifyCalls, 1);

      final secondResult = await ApiService.fetchAlerts(
        client: mockClient,
        baseUrlOverride: 'https://example.test',
        headersBuilder: () async => const {'Accept': 'application/json'},
        saveAlerts: (_) async => saveCalls++,
        notifyNewAlerts: (_) async => notifyCalls++,
        loadMetaValue: (_) async => t1.toIso8601String(),
        now: t2,
      );

      expect(seenIfNoneMatch, [null, '"alerts-etag-v1"']);
      expect(responsePayloadBytes[1], 0);
      expect(secondResult.source, AlertDataSource.live);
      expect(secondResult.failureCategory, AlertFetchFailureKind.none);
      expect(secondResult.statusCode, 304);
      expect(secondResult.errorMessage, isNull);
      expect(secondResult.alerts.map((a) => a.id).toList(), ['a-active']);
      expect(secondResult.hasDegradedFeeds, isTrue);
      expect(secondResult.lastSyncedAt, t2);
      expect(saveCalls, 1);
      expect(notifyCalls, 1);
    });

    test(
        'falls back to loadCachedAlerts once when HTTP 304 arrives with an empty in-memory snapshot',
        () async {
      final now = DateTime.utc(2026, 12, 22, 18, 0);
      var loadCachedCalls = 0;
      var saveCalls = 0;
      var notifyCalls = 0;

      final mockClient = MockClient((_) async => http.Response('', 304));

      final cachedAlert = HazardAlert(
        id: 'cached-live-1',
        event: 'Flash Flood Warning',
        severity: 'Severe',
        effective: now.subtract(const Duration(minutes: 15)),
        expires: now.add(const Duration(hours: 1)),
        sourceFeed: 'nws',
      );

      final result = await ApiService.fetchAlerts(
        client: mockClient,
        baseUrlOverride: 'https://example.test',
        headersBuilder: () async => const {'Accept': 'application/json'},
        loadCachedAlerts: () async {
          loadCachedCalls++;
          return [cachedAlert];
        },
        saveAlerts: (_) async => saveCalls++,
        notifyNewAlerts: (_) async => notifyCalls++,
        now: now,
      );

      expect(result.source, AlertDataSource.live);
      expect(result.failureCategory, AlertFetchFailureKind.none);
      expect(result.statusCode, 304);
      expect(result.alerts.map((a) => a.id).toList(), ['cached-live-1']);
      expect(result.lastSyncedAt, now);
      expect(loadCachedCalls, 1);
      expect(saveCalls, 0);
      expect(notifyCalls, 0);

      // A subsequent 304 now uses the populated in-memory snapshot without another SQLite read.
      final second = await ApiService.fetchAlerts(
        client: mockClient,
        baseUrlOverride: 'https://example.test',
        headersBuilder: () async => const {'Accept': 'application/json'},
        loadCachedAlerts: () async {
          loadCachedCalls++;
          return [cachedAlert];
        },
        saveAlerts: (_) async => saveCalls++,
        notifyNewAlerts: (_) async => notifyCalls++,
        now: now.add(const Duration(minutes: 1)),
      );
      expect(second.isLive, isTrue);
      expect(second.statusCode, 304);
      expect(loadCachedCalls, 1);
    });

    test(
        'clears cached ETag when setBaseUrl or setAuthToken updates configuration',
        () async {
      final now = DateTime.utc(2026, 12, 22, 18, 0);
      final seenIfNoneMatch = <String?>[];

      final mockClient = MockClient((request) async {
        seenIfNoneMatch.add(request.headers['If-None-Match']);
        return http.Response(
          jsonEncode({'alerts': const []}),
          200,
          headers: {'ETag': '"etag-initial"'},
        );
      });

      await ApiService.fetchAlerts(
        client: mockClient,
        baseUrlOverride: 'https://server-a.test',
        headersBuilder: () async => const {'Accept': 'application/json'},
        saveAlerts: (_) async {},
        notifyNewAlerts: (_) async {},
        loadMetaValue: (_) async => now.toIso8601String(),
        now: now,
      );

      // Changing base URL clears ETag -> next request is unconditional.
      await ApiService.setBaseUrl('https://server-b.test');
      await ApiService.fetchAlerts(
        client: mockClient,
        baseUrlOverride: 'https://server-b.test',
        headersBuilder: () async => const {'Accept': 'application/json'},
        saveAlerts: (_) async {},
        notifyNewAlerts: (_) async {},
        loadMetaValue: (_) async => now.toIso8601String(),
        now: now,
      );

      // Changing auth token clears ETag -> next request is unconditional.
      await ApiService.setAuthToken('updated-token-123');
      await ApiService.fetchAlerts(
        client: mockClient,
        baseUrlOverride: 'https://server-b.test',
        headersBuilder: () async => const {'Accept': 'application/json'},
        saveAlerts: (_) async {},
        notifyNewAlerts: (_) async {},
        loadMetaValue: (_) async => now.toIso8601String(),
        now: now,
      );

      expect(seenIfNoneMatch, [null, null, null]);
    });
  });
}
