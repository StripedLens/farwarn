// client/test/json_compute_workers_test.dart
// Regression tests for compute() JSON workers, precomputed SQLite serialization,
// deterministic SHA-256 digests, and O(1) AlertStore digest equality.

import 'dart:convert';

import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:region_alerts_client/models/alert.dart';
import 'package:region_alerts_client/models/catalog.dart';
import 'package:region_alerts_client/services/alert_store.dart';
import 'package:region_alerts_client/services/api_service.dart';
import 'package:region_alerts_client/services/database_service.dart';
import 'package:region_alerts_client/services/json_compute_workers.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:sqflite_common_ffi/sqflite_ffi.dart';

class _UnencodableSentinel {
  const _UnencodableSentinel();
}

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  late Database testDb;

  setUpAll(() async {
    sqfliteFfiInit();
    testDb =
        await databaseFactoryFfiNoIsolate.openDatabase(inMemoryDatabasePath);
    await DatabaseService.instance.setDatabaseForTesting(testDb);
  });

  setUp(() async {
    SharedPreferences.setMockInitialValues({});
    ApiService.resetAlertsCacheForTesting();
    ApiService.fetchAlertsOverride = null;
    ApiService.syncCatalogOverride = null;
    DatabaseService.getFacilitiesOverride = null;
    DatabaseService.getGroupsOverride = null;
    await testDb.delete('facilities');
    await testDb.delete('facility_groups');
    await testDb.delete('cached_alerts');
    await testDb.delete('sync_meta');
  });

  tearDown(() {
    ApiService.resetAlertsCacheForTesting();
    ApiService.fetchAlertsOverride = null;
    ApiService.syncCatalogOverride = null;
    DatabaseService.getFacilitiesOverride = null;
    DatabaseService.getGroupsOverride = null;
  });

  tearDownAll(() async {
    await DatabaseService.instance.setDatabaseForTesting(null);
    await testDb.close();
  });

  group('Catalog compute worker and ApiService.syncCatalog()', () {
    test(
        'MissionCatalog.fromJson handles Map<String, dynamic> without copying and supports Map<dynamic, dynamic>',
        () {
      final decoded = jsonDecode(jsonEncode({
        'version': 7,
        'timestamp': '2026-12-26T12:00:00Z',
        'facilities': [
          {
            'id': 'f-1',
            'name': 'Alpha Site',
            'lat': 34.0,
            'lon': -81.0,
            'state': 'SC'
          },
        ],
        'groups': [
          {
            'id': 'g-1',
            'name': 'Southeast',
            'facilityIds': ['f-1']
          },
        ],
      })) as Map<String, dynamic>;

      final catalog = MissionCatalog.fromJson(decoded);
      expect(catalog.version, 7);
      expect(catalog.facilities.length, 1);
      expect(catalog.facilities.first.id, 'f-1');
      expect(catalog.groups.length, 1);
      expect(catalog.groups.first.facilityIds, ['f-1']);

      // Also verify fallback when given untyped Map<dynamic, dynamic> entries
      final untypedCatalog = MissionCatalog.fromJson({
        'version': 8,
        'timestamp': '2026-12-26T12:00:00Z',
        'facilities': [
          <dynamic, dynamic>{
            'id': 'f-2',
            'name': 'Beta Site',
            'lat': 35.0,
            'lon': -80.0,
            'state': 'NC'
          },
        ],
        'groups': [
          <dynamic, dynamic>{
            'id': 'g-2',
            'name': 'Mid-Atlantic',
            'facilityIds': ['f-2']
          },
        ],
      });
      expect(untypedCatalog.facilities.first.id, 'f-2');
      expect(untypedCatalog.groups.first.id, 'g-2');
    });

    test(
        'ApiService.syncCatalog() offloads parsing and prepares SQLite rows via compute()',
        () async {
      final payload = jsonEncode({
        'version': 12,
        'timestamp': '2026-12-26T12:00:00Z',
        'facilities': [
          {
            'id': 'fac-1',
            'name': 'Columbia HQ',
            'lat': 34.0007,
            'lon': -81.0348,
            'state': 'SC',
            'county': 'Richland',
            'groupIds': ['grp-1'],
          },
          {
            'id': 'fac-2',
            'name': 'Charleston Port',
            'lat': 32.7765,
            'lon': -79.9311,
            'state': 'SC',
            'county': 'Charleston',
            'groupIds': ['grp-1'],
          },
        ],
        'groups': [
          {
            'id': 'grp-1',
            'name': 'SC Operations',
            'facilityIds': ['fac-1', 'fac-2'],
          },
        ],
      });

      List<Map<String, dynamic>>? capturedFacilityRows;
      List<Map<String, dynamic>>? capturedGroupRows;

      final synced = await ApiService.syncCatalog(
        client: MockClient((_) async => http.Response(payload, 200)),
        baseUrlOverride: 'https://alerts.example.test',
        headersBuilder: () async => {'Accept': 'application/json'},
        saveCatalog: (catalog, {facilityRows, groupRows}) async {
          capturedFacilityRows = facilityRows;
          capturedGroupRows = groupRows;
          await DatabaseService.instance.saveCatalog(
            catalog,
            facilityRows: facilityRows,
            groupRows: groupRows,
          );
        },
      );

      expect(synced, isTrue);
      expect(capturedFacilityRows, isNotNull);
      expect(capturedFacilityRows!.length, 2);
      expect(capturedGroupRows, isNotNull);
      expect(capturedGroupRows!.length, 1);

      final storedFacilities = await DatabaseService.instance.getFacilities();
      expect(storedFacilities.map((f) => f.id).toList(), ['fac-2', 'fac-1']);
      final storedGroups = await DatabaseService.instance.getGroups();
      expect(storedGroups.map((g) => g.id).toList(), ['grp-1']);
      expect(
          await DatabaseService.instance.getMetaValue('catalog_version'), '12');
    });
  });

  group(
      'Alerts compute worker, pre-serialization, and DatabaseService.getCachedAlerts()',
      () {
    test(
        'ApiService.fetchAlerts() parses alerts, resolutions, feedStatus, and precomputes JSON + deterministic digests',
        () async {
      final now = DateTime.utc(2026, 12, 26, 12, 0);
      final bodyOrderA = jsonEncode({
        'alerts': [
          {
            'id': 'alert-1',
            'event': 'Tornado Warning',
            'severity': 'Extreme',
            'effective':
                now.subtract(const Duration(minutes: 10)).toIso8601String(),
            'expires': now.add(const Duration(minutes: 45)).toIso8601String(),
            'affectedFacilityIds': ['fac-1'],
            'sourceFeed': 'nws',
            'geometry': {
              'type': 'Polygon',
              'coordinates': [
                [
                  [-81.2, 33.8],
                  [-80.7, 33.8],
                  [-80.7, 34.3],
                  [-81.2, 34.3],
                  [-81.2, 33.8],
                ],
              ],
            },
            'telemetry': {
              'tornadoClassification': 'verified',
              'maxWindGust': '85 mph',
            },
          },
          {
            'id': 'alert-expired',
            'event': 'Wind Advisory',
            'severity': 'Moderate',
            'effective':
                now.subtract(const Duration(hours: 3)).toIso8601String(),
            'expires':
                now.subtract(const Duration(minutes: 1)).toIso8601String(),
            'sourceFeed': 'nws',
          },
        ],
        'recentResolutions': [
          {
            'id': 'res-1',
            'event': 'Flash Flood Warning',
            'resolutionType': 'cancelled',
            'resolvedAt':
                now.subtract(const Duration(minutes: 5)).toIso8601String(),
            'affectedFacilityIds': ['fac-1'],
          },
        ],
        'feedStatus': {
          'lastRun': now.toIso8601String(),
          'feeds': {
            'nws': {'ok': true, 'status': 'ok', 'count': 1},
          },
        },
      });

      // Same alert with reversed JSON map key order must yield identical digests
      final bodyOrderB = jsonEncode({
        'alerts': [
          {
            'id': 'alert-1',
            'event': 'Tornado Warning',
            'severity': 'Extreme',
            'effective':
                now.subtract(const Duration(minutes: 10)).toIso8601String(),
            'expires': now.add(const Duration(minutes: 45)).toIso8601String(),
            'affectedFacilityIds': ['fac-1'],
            'sourceFeed': 'nws',
            'geometry': {
              'coordinates': [
                [
                  [-81.2, 33.8],
                  [-80.7, 33.8],
                  [-80.7, 34.3],
                  [-81.2, 34.3],
                  [-81.2, 33.8],
                ],
              ],
              'type': 'Polygon',
            },
            'telemetry': {
              'maxWindGust': '85 mph',
              'tornadoClassification': 'verified',
            },
          },
        ],
      });

      final resultA = await ApiService.fetchAlerts(
        client: MockClient((_) async => http.Response(bodyOrderA, 200)),
        baseUrlOverride: 'https://alerts.example.test',
        headersBuilder: () async => {'Accept': 'application/json'},
        notifyNewAlerts: (_) async {},
        now: now,
      );

      expect(resultA.isLive, isTrue);
      expect(resultA.alerts.length, 1);
      expect(resultA.recentResolutions.length, 1);
      expect(resultA.feedStatus?.feeds['nws']?.ok, isTrue);

      final alertA = resultA.alerts.first;
      expect(alertA.geometryJson, isNotNull);
      expect(alertA.telemetryJson, isNotNull);
      expect(alertA.geometryDigest, isNotNull);
      expect(alertA.telemetryDigest, isNotNull);
      expect(alertA.geometryDigest!.length, 64);
      expect(alertA.telemetryDigest!.length, 64);

      final workB = parseAlertsFetchPayload(
        AlertsFetchWorkRequest(responseBody: bodyOrderB, referenceTime: now),
      );
      expect(workB.hasParseError, isFalse);
      final alertB = workB.alerts.first;
      expect(alertB.geometryDigest, alertA.geometryDigest);
      expect(alertB.telemetryDigest, alertA.telemetryDigest);

      // Verify DatabaseService.getCachedAlerts() decodes via compute() and populates digests
      final cached = await DatabaseService.instance.getCachedAlerts(now: now);
      expect(cached.length, 1);
      expect(cached.first.id, 'alert-1');
      expect(cached.first.geometryDigest, alertA.geometryDigest);
      expect(cached.first.telemetryDigest, alertA.telemetryDigest);
      expect(cached.first.geometryJson, isNotNull);
      expect(cached.first.telemetryJson, isNotNull);
    });

    test(
        'HazardAlert.toMap() and DatabaseService.saveAlerts() reuse precomputed JSON without calling jsonEncode()',
        () async {
      final now = DateTime.utc(2026, 12, 26, 12, 0);
      // Place an unencodable object inside geometry & telemetry alongside precomputed JSON.
      // If HazardAlert.toMap() calls jsonEncode(geometry) or jsonEncode(telemetry),
      // this test will throw JsonUnsupportedObjectError and fail.
      final preSerializedAlert = HazardAlert(
        id: 'preser-1',
        event: 'Severe Thunderstorm Warning',
        severity: 'Severe',
        effective: now.subtract(const Duration(minutes: 5)),
        expires: now.add(const Duration(minutes: 30)),
        geometry: const {'sentinel': _UnencodableSentinel()},
        telemetry: const {'sentinel': _UnencodableSentinel()},
        geometryJson: '{"type":"Point","coordinates":[-81.0,34.0]}',
        telemetryJson: '{"maxHailSize":"1.5 in"}',
        geometryDigest: 'geom-digest-1',
        telemetryDigest: 'telem-digest-1',
      );

      final map = preSerializedAlert.toMap();
      expect(map['geometry'], '{"type":"Point","coordinates":[-81.0,34.0]}');
      expect(map['telemetry'], '{"maxHailSize":"1.5 in"}');

      await DatabaseService.instance.saveAlerts([preSerializedAlert]);
      final cached = await DatabaseService.instance.getCachedAlerts(now: now);
      expect(cached.length, 1);
      expect(cached.first.geometry, {
        'type': 'Point',
        'coordinates': [-81.0, 34.0]
      });
      expect(cached.first.telemetry, {'maxHailSize': '1.5 in'});
    });

    test(
        'ApiService.fetchAlerts() maps malformed JSON, wrong shape, and TypeError from worker to AlertFetchFailureKind.parse',
        () async {
      final now = DateTime.utc(2026, 12, 26, 12, 0);

      Future<AlertFetchResult> runWithBody(String body) {
        return ApiService.fetchAlerts(
          client: MockClient((_) async => http.Response(body, 200)),
          baseUrlOverride: 'https://alerts.example.test',
          headersBuilder: () async => {'Accept': 'application/json'},
          loadCachedAlerts: () async => const [],
          loadMetaValue: (_) async => null,
          now: now,
        );
      }

      final malformedJson = await runWithBody('{not-valid-json');
      expect(malformedJson.failureCategory, AlertFetchFailureKind.parse);
      expect(malformedJson.errorMessage,
          'Failed to parse alert data from the server.');

      final nonObjectPayload = await runWithBody('[]');
      expect(nonObjectPayload.failureCategory, AlertFetchFailureKind.parse);
      expect(nonObjectPayload.errorMessage,
          'Received an invalid alert payload from the server.');

      final nonListAlerts = await runWithBody(jsonEncode({
        'alerts': {'bad': true}
      }));
      expect(nonListAlerts.failureCategory, AlertFetchFailureKind.parse);
      expect(nonListAlerts.errorMessage,
          'Received an invalid alert list from the server.');

      final nonMapAlertItem = await runWithBody(jsonEncode({
        'alerts': ['not-a-map']
      }));
      expect(nonMapAlertItem.failureCategory, AlertFetchFailureKind.parse);
      expect(nonMapAlertItem.errorMessage,
          'Failed to parse alert data from the server.');
    });
  });

  group('AlertStore O(1) digest equality and structural fallback', () {
    test(
        'uses O(1) digest comparison when both alerts have digests and increments on digest change',
        () async {
      final now = DateTime.utc(2026, 12, 26, 12, 0);
      var currentAlert = HazardAlert(
        id: 'dig-1',
        event: 'Tornado Warning',
        severity: 'Extreme',
        effective: now.subtract(const Duration(minutes: 5)),
        expires: now.add(const Duration(minutes: 30)),
        geometry: const {
          'type': 'Point',
          'coordinates': [-81.0, 34.0]
        },
        telemetry: const {'maxWindGust': '70 mph'},
        geometryDigest: 'digest-geom-v1',
        telemetryDigest: 'digest-telem-v1',
      );

      final store = AlertStore(
        clock: () => now,
        fetchAlertsFn: () async => AlertFetchResult(
          alerts: [currentAlert],
          source: AlertDataSource.live,
          failureCategory: AlertFetchFailureKind.none,
          lastSyncedAt: now,
        ),
      );
      addTearDown(store.dispose);

      await store.refresh();
      expect(store.dataRevision, 1);

      // Provide different underlying maps but IDENTICAL digests:
      // If AlertStore reverted to _areJsonValuesEqual(), dataRevision would increment to 2 and fail.
      currentAlert = HazardAlert(
        id: 'dig-1',
        event: 'Tornado Warning',
        severity: 'Extreme',
        effective: now.subtract(const Duration(minutes: 5)),
        expires: now.add(const Duration(minutes: 30)),
        geometry: const {
          'type': 'Point',
          'coordinates': [-82.0, 35.0]
        },
        telemetry: const {'maxWindGust': '99 mph'},
        geometryDigest: 'digest-geom-v1',
        telemetryDigest: 'digest-telem-v1',
      );
      await store.refresh();
      expect(store.dataRevision, 1);

      // Changing geometryDigest must increment dataRevision
      currentAlert = HazardAlert(
        id: 'dig-1',
        event: 'Tornado Warning',
        severity: 'Extreme',
        effective: now.subtract(const Duration(minutes: 5)),
        expires: now.add(const Duration(minutes: 30)),
        geometry: const {
          'type': 'Point',
          'coordinates': [-82.0, 35.0]
        },
        telemetry: const {'maxWindGust': '99 mph'},
        geometryDigest: 'digest-geom-v2',
        telemetryDigest: 'digest-telem-v1',
      );
      await store.refresh();
      expect(store.dataRevision, 2);

      // Changing telemetryDigest must increment dataRevision
      currentAlert = HazardAlert(
        id: 'dig-1',
        event: 'Tornado Warning',
        severity: 'Extreme',
        effective: now.subtract(const Duration(minutes: 5)),
        expires: now.add(const Duration(minutes: 30)),
        geometry: const {
          'type': 'Point',
          'coordinates': [-82.0, 35.0]
        },
        telemetry: const {'maxWindGust': '99 mph'},
        geometryDigest: 'digest-geom-v2',
        telemetryDigest: 'digest-telem-v2',
      );
      await store.refresh();
      expect(store.dataRevision, 3);
    });

    test(
        'falls back to structural equality when digests are absent on test-constructed HazardAlerts',
        () async {
      final now = DateTime.utc(2026, 12, 26, 12, 0);
      var currentAlert = HazardAlert(
        id: 'fallback-1',
        event: 'Flood Warning',
        severity: 'Moderate',
        effective: now.subtract(const Duration(minutes: 5)),
        expires: now.add(const Duration(minutes: 30)),
        geometry: const {
          'type': 'Polygon',
          'coordinates': [
            [
              [-81.0, 34.0],
              [-80.5, 34.0],
              [-80.5, 34.5],
              [-81.0, 34.0],
            ],
          ],
        },
        telemetry: const {'maxHailSize': '1.0 in'},
      );

      final store = AlertStore(
        clock: () => now,
        fetchAlertsFn: () async => AlertFetchResult(
          alerts: [currentAlert],
          source: AlertDataSource.live,
          failureCategory: AlertFetchFailureKind.none,
          lastSyncedAt: now,
        ),
      );
      addTearDown(store.dispose);

      await store.refresh();
      expect(store.dataRevision, 1);

      // Structurally identical copy without digests -> no revision bump
      currentAlert = HazardAlert(
        id: 'fallback-1',
        event: 'Flood Warning',
        severity: 'Moderate',
        effective: now.subtract(const Duration(minutes: 5)),
        expires: now.add(const Duration(minutes: 30)),
        geometry: {
          'type': 'Polygon',
          'coordinates': [
            [
              [-81.0, 34.0],
              [-80.5, 34.0],
              [-80.5, 34.5],
              [-81.0, 34.0],
            ],
          ],
        },
        telemetry: {'maxHailSize': '1.0 in'},
      );
      await store.refresh();
      expect(store.dataRevision, 1);

      // Mutating a nested coordinate without digests -> revision bumps
      currentAlert = HazardAlert(
        id: 'fallback-1',
        event: 'Flood Warning',
        severity: 'Moderate',
        effective: now.subtract(const Duration(minutes: 5)),
        expires: now.add(const Duration(minutes: 30)),
        geometry: {
          'type': 'Polygon',
          'coordinates': [
            [
              [-81.0, 34.0],
              [-80.4, 34.0],
              [-80.5, 34.5],
              [-81.0, 34.0],
            ],
          ],
        },
        telemetry: {'maxHailSize': '1.0 in'},
      );
      await store.refresh();
      expect(store.dataRevision, 2);
    });
  });
}
