// client/test/alert_telemetry_parity_test.dart
// Unit, SQLite migration, and widget tests for unified alert clarity and
// telemetry parity across the Flutter mobile client.

import 'dart:convert';

// ignore: deprecated_member_use
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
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
import 'package:region_alerts_client/services/notification_service.dart';
import 'package:region_alerts_client/theme.dart';
import 'package:region_alerts_client/utils/notification_formatter.dart';
import 'package:region_alerts_client/utils/triage_helpers.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:sqflite_common_ffi/sqflite_ffi.dart';

HazardAlert _sampleVerifiedTornado({bool feedStale = true}) {
  final now = DateTime.now().toUtc();
  return HazardAlert(
    id: 'urn:oid:tor-verified-mobile-1',
    event: 'Tornado Warning',
    headline: 'Tornado Warning issued for Dallas County',
    areaDesc: 'Dallas County, TX',
    description: 'Confirmed large tornado on the ground moving northeast.',
    instruction:
        'TAKE COVER NOW! Move to an interior room on the lowest floor.',
    severity: 'Extreme',
    certainty: 'Observed',
    urgency: 'Immediate',
    effective: now.subtract(const Duration(minutes: 10)),
    expires: now.add(const Duration(minutes: 30)),
    affectedFacilityIds: const ['fac-1'],
    sourceFeed: 'nws',
    isBasinWide: false,
    feedStale: feedStale,
    feedUnreachableMins: feedStale ? 12 : null,
    telemetry: const {
      'tornadoClassification': 'Verified',
      'tornadoDetection': 'OBSERVED',
      'tornadoVerified': true,
      'damageThreat': 'CONSIDERABLE',
      'maxHailSize': '2.75"',
      'hailLabel': 'Baseball Size',
      'maxWindGust': '80 mph',
      'vtec': '/O.NEW.KFWD.TO.W.0042/',
    },
  );
}

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  setUpAll(() {
    sqfliteFfiInit();
    TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger
        .setMockMethodCallHandler(
      const MethodChannel('xyz.luan/audioplayers'),
      (call) async => null,
    );
    TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger
        .setMockMethodCallHandler(
      const MethodChannel('xyz.luan/audioplayers.global'),
      (call) async => null,
    );
  });

  tearDown(() {
    ApiService.fetchAlertsOverride = null;
    DatabaseService.getFacilitiesOverride = null;
  });

  group('HazardAlert & AlertResolution models + SQLite v4 -> v5 migration', () {
    test(
        'HazardAlert parses and serializes telemetry, isBasinWide, and stale fields',
        () {
      final json = {
        'id': 'tor-1',
        'event': 'Tornado Warning',
        'headline': 'Tornado Emergency for Moore OK',
        'severity': 'Extreme',
        'isBasinWide': true,
        'feedStale': true,
        'feedUnreachableMins': 15,
        'telemetry': {
          'tornadoClassification': 'Verified',
          'tornadoDetection': 'OBSERVED',
          'damageThreat': 'CATASTROPHIC',
          'maxHailSize': '2.75"',
          'hailLabel': 'Baseball Size',
          'maxWindGust': '85 mph',
        },
      };

      final parsed = HazardAlert.fromJson(json);
      expect(parsed.isBasinWide, isTrue);
      expect(parsed.feedStale, isTrue);
      expect(parsed.feedUnreachableMins, 15);
      expect(parsed.isTornadoEmergency, isTrue);
      expect(parsed.isTornadoVerified, isTrue);
      expect(parsed.isTornadoRadar, isFalse);
      expect(parsed.maxHailSize, '2.75"');
      expect(parsed.hailLabel, 'Baseball Size');
      expect(parsed.maxWindGust, '85 mph');
      expect(parsed.hasStormTelemetry, isTrue);

      final mapRoundTrip = HazardAlert.fromMap(parsed.toMap());
      expect(mapRoundTrip.isBasinWide, isTrue);
      expect(mapRoundTrip.maxHailSize, '2.75"');
      expect(mapRoundTrip.maxWindGust, '85 mph');
      expect(mapRoundTrip.tornadoClassification, 'Verified');
    });

    test('AlertResolution parses epoch ms and ISO string resolvedAt', () {
      final epochMs = DateTime.utc(2026, 6, 15, 20, 38).millisecondsSinceEpoch;
      final r1 = AlertResolution.fromJson({
        'id': 'res-1',
        'event': 'Severe Thunderstorm Warning',
        'areaDesc': 'Dallas County, TX',
        'resolutionType': 'cancelled',
        'resolvedAt': epochMs,
        'affectedFacilityIds': ['fac-1'],
      });
      expect(r1.isCancelled, isTrue);
      expect(r1.resolvedAt.millisecondsSinceEpoch, epochMs);
      expect(r1.affectedFacilityIds, ['fac-1']);

      final r2 = AlertResolution.fromJson(r1.toJson());
      expect(r2.id, 'res-1');
      expect(r2.isCancelled, isTrue);
      expect(r2.resolvedAt.millisecondsSinceEpoch, epochMs);
    });

    test(
        'Additive SQLite migration v4 -> v5 preserves facilities and persists telemetry & resolutions',
        () async {
      final db = await databaseFactoryFfiNoIsolate.openDatabase(
        inMemoryDatabasePath,
        options: OpenDatabaseOptions(
          version: 4,
          singleInstance: false,
          onCreate: (db, version) async {
            await db.execute('''
              CREATE TABLE facilities (
                id TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                lat REAL NOT NULL,
                lon REAL NOT NULL,
                county TEXT,
                wfo TEXT,
                zoneUgc TEXT,
                countyFips TEXT,
                fireZone TEXT,
                radarStation TEXT,
                address TEXT,
                city TEXT,
                state TEXT,
                zip TEXT,
                groupId TEXT
              )
            ''');
            await db.execute('''
              CREATE TABLE cached_alerts (
                id TEXT PRIMARY KEY,
                event TEXT NOT NULL,
                headline TEXT,
                areaDesc TEXT,
                description TEXT,
                instruction TEXT,
                severity TEXT NOT NULL,
                certainty TEXT,
                urgency TEXT,
                effective TEXT,
                expires TEXT,
                affectedFacilityIds TEXT,
                sourceFeed TEXT,
                geometry TEXT,
                feedStale INTEGER DEFAULT 0,
                feedUnreachableMins INTEGER
              )
            ''');
            await db.execute('''
              CREATE TABLE sync_meta (
                key TEXT PRIMARY KEY,
                value TEXT
              )
            ''');
          },
        ),
      );

      // Seed v4 facility & alert rows
      await db.insert('facilities', {
        'id': 'fac-legacy',
        'name': 'Legacy Facility',
        'lat': 32.78,
        'lon': -96.80,
        'state': 'TX',
      });
      await db.insert('cached_alerts', {
        'id': 'legacy-alert-1',
        'event': 'Flood Watch',
        'severity': 'Moderate',
        'feedStale': 0,
      });

      // Run additive v4 -> v5 column check logic matching DatabaseService
      final cols = await db.rawQuery('PRAGMA table_info(cached_alerts)');
      final colNames = cols.map((c) => c['name']?.toString()).toSet();
      if (!colNames.contains('telemetry')) {
        await db.execute('ALTER TABLE cached_alerts ADD COLUMN telemetry TEXT');
      }
      if (!colNames.contains('isBasinWide')) {
        await db.execute(
            'ALTER TABLE cached_alerts ADD COLUMN isBasinWide INTEGER DEFAULT 0');
      }

      await DatabaseService.instance
          .setDatabaseForTesting(db, createSchema: false);

      // Existing facility & alert survived
      final facs = await DatabaseService.instance.getFacilities();
      expect(facs.map((f) => f.id), contains('fac-legacy'));
      final legacyAlerts = await DatabaseService.instance.getCachedAlerts();
      expect(legacyAlerts.map((a) => a.id), contains('legacy-alert-1'));

      // Save telemetry-rich alert & resolutions
      final tor = _sampleVerifiedTornado();
      await DatabaseService.instance.saveAlerts([tor]);
      final cached = await DatabaseService.instance.getCachedAlerts();
      expect(cached.length, 1);
      expect(cached.first.maxHailSize, '2.75"');
      expect(cached.first.maxWindGust, '80 mph');
      expect(cached.first.tornadoClassification, 'Verified');

      await DatabaseService.instance.saveRecentResolutions([
        AlertResolution(
          id: 'res-cache-1',
          event: 'Severe Thunderstorm Warning',
          areaDesc: 'Tarrant County',
          resolutionType: 'cancelled',
          resolvedAt: DateTime.utc(2026, 6, 15, 20, 38),
          affectedFacilityIds: const ['fac-legacy'],
        ),
      ]);
      final cachedRes =
          await DatabaseService.instance.getCachedRecentResolutions();
      expect(cachedRes.length, 1);
      expect(cachedRes.first.event, 'Severe Thunderstorm Warning');
      expect(cachedRes.first.isCancelled, isTrue);

      await db.close();
    });
  });

  group(
      'ApiService & AlertStore recentResolutions + timezone/formatter helpers',
      () {
    test(
        'ApiService.fetchAlerts parses recentResolutions and telemetry from /api/alerts',
        () async {
      SharedPreferences.setMockInitialValues({});
      final db = await databaseFactoryFfiNoIsolate.openDatabase(
        inMemoryDatabasePath,
        options: OpenDatabaseOptions(singleInstance: false),
      );
      await DatabaseService.instance.setDatabaseForTesting(db);

      final now = DateTime.now().toUtc();
      final mockClient = MockClient((request) async {
        return http.Response(
          jsonEncode({
            'alerts': [
              {
                'id': 'tor-api-1',
                'event': 'Tornado Warning',
                'severity': 'Extreme',
                'expires':
                    now.add(const Duration(minutes: 25)).toIso8601String(),
                'affectedFacilityIds': ['fac-1'],
                'feedStale': true,
                'feedUnreachableMins': 12,
                'telemetry': {
                  'tornadoClassification': 'Verified',
                  'maxHailSize': '2.75"',
                  'hailLabel': 'Baseball Size',
                  'maxWindGust': '80 mph',
                },
              }
            ],
            'recentResolutions': [
              {
                'id': 'res-api-1',
                'event': 'Flash Flood Warning',
                'areaDesc': 'Dallas County',
                'resolutionType': 'cancelled',
                'resolvedAt': now
                    .subtract(const Duration(minutes: 5))
                    .millisecondsSinceEpoch,
                'affectedFacilityIds': ['fac-1'],
              }
            ],
            'feedStatus': {
              'feeds': {
                'nws': {'ok': true}
              }
            },
          }),
          200,
          headers: {'content-type': 'application/json'},
        );
      });

      final result = await ApiService.fetchAlerts(client: mockClient);
      expect(result.alerts.length, 1);
      expect(result.alerts.first.isTornadoVerified, isTrue);
      expect(result.alerts.first.maxHailSize, '2.75"');
      expect(result.recentResolutions.length, 1);
      expect(result.recentResolutions.first.isCancelled, isTrue);

      await db.close();
    });

    test(
        'Timezone formatters and notification formatter include timezone and telemetry',
        () {
      final dt = DateTime.utc(2026, 6, 15, 21, 15);
      final tz = localTimeZoneAbbr(dt);
      expect(tz, isNotEmpty);
      expect(formatTimeWithZone(dt), contains(tz));
      expect(formatDateTimeWithZone(dt), contains(tz));
      expect(formatDateTimeWithZone(dt), contains('2026'));

      expect(formatTelemetryLabel('maxHailSize'), 'Max Hail Size');
      expect(formatTelemetryLabel('maxWindGust'), 'Max Wind Gust');
      expect(formatTelemetryLabel('tornadoClassification'),
          'Tornado Verification');

      final tor = _sampleVerifiedTornado();
      final group = ConsolidatedHazardNotification(
        hazardKey: 'tornado_warning',
        primaryAlert: tor,
        alerts: [tor],
        facilityIds: const ['fac-1'],
        earliestEffective: tor.effective,
        latestExpires: tor.expires,
        zoneCount: 1,
      );
      final bigText = formatExpandedBigText(
        group: group,
        facilitiesById: {
          'fac-1': const Facility(
              id: 'fac-1',
              name: 'Dallas Hub',
              lat: 32.78,
              lon: -96.80,
              state: 'TX'),
        },
        fallbackFacilityNames: const ['Dallas Hub'],
      );
      expect(bigText, contains('VERIFIED: Spotted on Ground'));
      expect(bigText, contains('Max Hail: 2.75" (Baseball Size)'));
      expect(bigText, contains('Max Wind: 80 mph'));
      // The window uses the alert's own dates, which may be on the other side of a DST change from dt.
      expect(bigText, contains(localTimeZoneAbbr(tor.expires)));
    });
  });

  group(
      'Mobile widget parity: ActiveAlertsListScreen, AlertDetailScreen, AlarmOverlayScreen',
      () {
    testWidgets(
      'ActiveAlertsListScreen shows tornado badge, hail/wind chips, stale pill, and collapsible Recent All-Clear Resolutions',
      (tester) async {
        SharedPreferences.setMockInitialValues({});
        final tor = _sampleVerifiedTornado(feedStale: true);
        final res = AlertResolution(
          id: 'res-w-1',
          event: 'Severe Thunderstorm Warning',
          areaDesc: 'Tarrant County, TX',
          resolutionType: 'cancelled',
          resolvedAt: DateTime.now().subtract(const Duration(minutes: 4)),
          affectedFacilityIds: const ['fac-1'],
        );

        DatabaseService.getFacilitiesOverride = () async => [
              const Facility(
                  id: 'fac-1',
                  name: 'Dallas South Hub',
                  lat: 32.78,
                  lon: -96.80,
                  state: 'TX'),
            ];

        final store = AlertStore(
          fetchAlertsFn: () async => AlertFetchResult(
            alerts: [tor],
            recentResolutions: [res],
            source: AlertDataSource.live,
            failureCategory: AlertFetchFailureKind.none,
            lastSyncedAt: DateTime.now(),
          ),
        );
        await store.refresh();

        await tester.pumpWidget(
          MaterialApp(
            theme: MissionControlTheme.darkTheme,
            home: ActiveAlertsListScreen(alertStore: store),
          ),
        );
        await tester.pumpAndSettle();

        expect(find.text('VERIFIED: SPOTTED ON GROUND'), findsOneWidget);
        expect(find.textContaining('Hail: 2.75"'), findsOneWidget);
        expect(find.textContaining('Wind: 80 mph'), findsOneWidget);
        expect(find.textContaining('Cached (12m offline)'), findsOneWidget);
        expect(
            find.byKey(const Key('recent_resolutions_card')), findsOneWidget);
        expect(find.text('Recent All-Clear Resolutions (1)'), findsOneWidget);
        expect(find.text('Cancelled Early by Issuing Agency'), findsOneWidget);
        expect(find.textContaining('Acknowledge'), findsNothing);

        // Collapse resolutions section
        await tester
            .ensureVisible(find.byKey(const Key('recent_resolutions_toggle')));
        await tester.tap(find.byKey(const Key('recent_resolutions_toggle')));
        await tester.pumpAndSettle();
        expect(find.text('Cancelled Early by Issuing Agency'), findsNothing);

        store.dispose();
      },
    );

    testWidgets(
      'AlertDetailScreen shows verification badge, stale banner, telemetry labels, and copies SitRep with date & timezone',
      (tester) async {
        String? copiedText;
        tester.binding.defaultBinaryMessenger.setMockMethodCallHandler(
          SystemChannels.platform,
          (call) async {
            if (call.method == 'Clipboard.setData') {
              copiedText = (call.arguments as Map)['text'] as String?;
            }
            return null;
          },
        );
        addTearDown(() {
          tester.binding.defaultBinaryMessenger
              .setMockMethodCallHandler(SystemChannels.platform, null);
        });

        final tor = _sampleVerifiedTornado(feedStale: true);
        final tz = localTimeZoneAbbr(tor.expires);

        await tester.pumpWidget(
          MaterialApp(
            theme: MissionControlTheme.darkTheme,
            home: AlertDetailScreen(
              alert: tor,
              facilities: const [
                Facility(
                    id: 'fac-1',
                    name: 'Dallas South Hub',
                    lat: 32.78,
                    lon: -96.80,
                    state: 'TX'),
              ],
            ),
          ),
        );
        await tester.pumpAndSettle();

        expect(find.text('VERIFIED: SPOTTED ON GROUND'), findsOneWidget);
        expect(
            find.textContaining('Cached Feed · 12m offline'), findsOneWidget);
        expect(find.text('Observation Telemetry'), findsOneWidget);
        expect(find.text('Max Hail Size'), findsOneWidget);
        expect(find.text('Max Wind Gust'), findsOneWidget);
        expect(find.textContaining(tz), findsWidgets);
        expect(find.textContaining('Acknowledge'), findsNothing);

        await tester.tap(find.byTooltip('Copy Situation Report'));
        await tester.pumpAndSettle();
        expect(copiedText, isNotNull);
        expect(copiedText, contains('VERIFIED: Spotted on Ground'));
        expect(copiedText, contains('Max Hail: 2.75" (Baseball Size)'));
        expect(copiedText, contains('Max Wind: 80 mph'));
        expect(copiedText, contains('CACHED (12m offline'));
        expect(copiedText, contains(tz));
      },
    );

    testWidgets(
        'AlarmOverlayScreen renders tornado badge, hail/wind chips, stale banner, and timezone',
        (tester) async {
      final tor = _sampleVerifiedTornado(feedStale: true);
      final tz = localTimeZoneAbbr(tor.expires);

      final tierConfig =
          MobileAlertProfile.defaults().tiers[AlertTierKey.critical]!;
      final alarmEvent = ActiveAlarmEvent(
        alert: tor,
        tierKey: AlertTierKey.critical,
        tierConfig: tierConfig,
      );

      await tester.pumpWidget(
        MaterialApp(
          theme: MissionControlTheme.darkTheme,
          home: AlarmOverlayScreen(
            alarmEvent: alarmEvent,
            loadFacilities: () async => [
              const Facility(
                  id: 'fac-1',
                  name: 'Dallas South Hub',
                  lat: 32.78,
                  lon: -96.80,
                  state: 'TX'),
            ],
          ),
        ),
      );
      await tester.pump(const Duration(milliseconds: 100));

      expect(find.text('VERIFIED: SPOTTED ON GROUND'), findsOneWidget);
      expect(find.textContaining('Hail: 2.75"'), findsOneWidget);
      expect(find.textContaining('Wind: 80 mph'), findsOneWidget);
      expect(find.textContaining('Cached Feed · 12m offline'), findsOneWidget);
      expect(find.textContaining(tz), findsWidgets);
      expect(find.textContaining('Acknowledge'), findsNothing);
    });
  });
}
