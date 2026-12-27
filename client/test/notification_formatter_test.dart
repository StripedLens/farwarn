// client/test/notification_formatter_test.dart
// Unit tests for hazard icon mapping, slug/ID stability, sentence-case normalization, and consolidation.

import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:region_alerts_client/design_tokens.g.dart';
import 'package:region_alerts_client/models/alert.dart';
import 'package:region_alerts_client/models/alert_tier.dart';
import 'package:region_alerts_client/models/catalog.dart';
import 'package:region_alerts_client/models/facility.dart';
import 'package:region_alerts_client/services/database_service.dart';
import 'package:region_alerts_client/services/notification_service.dart';
import 'package:region_alerts_client/utils/notification_formatter.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:sqflite_common_ffi/sqflite_ffi.dart';

HazardAlert _alert({
  required String id,
  required String event,
  String source = 'nws',
  String dispatchType = 'new',
  String? headline,
  List<String> facs = const [],
  DateTime? effective,
  DateTime? expires,
}) {
  return HazardAlert(
    id: id,
    event: event,
    severity: 'Severe',
    sourceFeed: source,
    dispatchType: dispatchType,
    headline: headline,
    affectedFacilityIds: facs,
    effective: effective ?? DateTime(2026, 12, 24, 13, 0),
    expires: expires ?? DateTime(2026, 12, 24, 17, 0),
  );
}

void main() {
  test(
      'normalizeHazardKey and stableHazardNotificationId produce deterministic non-zero IDs',
      () {
    final k1 = normalizeHazardKey('NEW: Tornado Warning');
    final k2 = normalizeHazardKey('Tornado Warning');
    expect(k1, k2);
    expect(k1, 'hazard_tornado_warning');
    expect(stableHazardNotificationId(k1), isNot(0));
    expect(stableHazardNotificationId(k1), stableHazardNotificationId(k2));
  });

  test('resolveHazardIconResource maps hazard families to distinct drawables',
      () {
    expect(resolveHazardIconResource(_alert(id: '1', event: 'Tornado Warning')),
        'ic_hazard_tornado');
    expect(
        resolveHazardIconResource(
            _alert(id: '2', event: 'Flash Flood Warning')),
        'ic_hazard_flood');
    expect(
        resolveHazardIconResource(_alert(id: '3', event: 'Lake Wind Advisory')),
        'ic_hazard_wind');
    expect(
        resolveHazardIconResource(
            _alert(id: '4', event: 'Wildfire', source: 'nifc')),
        'ic_hazard_fire');
    expect(
        resolveHazardIconResource(
            _alert(id: '5', event: 'Earthquake M4.2', source: 'usgs')),
        'ic_hazard_quake');
    expect(
        resolveHazardIconResource(_alert(
            id: '6', event: 'Tornado Warning', dispatchType: 'all-clear')),
        'ic_hazard_allclear');
  });

  test(
      'normalizeHeadlineCase converts ALL-CAPS NWS text while preserving acronyms',
      () {
    final clean = normalizeHeadlineCase(
        'LAKE WIND ADVISORY IN EFFECT FROM 1 PM EST TO 10 PM EST');
    expect(clean, 'Lake wind advisory in effect from 1 pm EST to 10 pm EST');
  });

  test(
      'consolidateAlertsByHazard merges overlapping zones and formatExpandedBigText lists facilities',
      () {
    final a1 = _alert(
        id: 'a1',
        event: 'Lake Wind Advisory',
        facs: ['f1'],
        expires: DateTime(2026, 12, 24, 16, 0));
    final a2 = _alert(
        id: 'a2',
        event: 'Lake Wind Advisory',
        facs: ['f2'],
        expires: DateTime(2026, 12, 24, 19, 0));
    final groups = consolidateAlertsByHazard([a1, a2]);
    expect(groups.length, 1);
    expect(groups.first.zoneCount, 2);
    expect(groups.first.facilityIds.length, 2);
    expect(groups.first.latestExpires, DateTime(2026, 12, 24, 19, 0));

    final big = formatExpandedBigText(
      group: groups.first,
      facilitiesById: const {
        'f1': Facility(
            id: 'f1', name: 'Columbia HQ', lat: 34.0, lon: -81.0, state: 'SC'),
        'f2': Facility(
            id: 'f2',
            name: 'Charleston Port',
            lat: 32.8,
            lon: -79.9,
            state: 'SC'),
      },
      fallbackFacilityNames: const [],
      now: DateTime(2026, 12, 24, 14, 0),
    );
    expect(big, contains('Affected Facilities (2):'));
    expect(big, contains('Columbia HQ (SC)'));
    expect(big, contains('Charleston Port (SC)'));
    expect(big, contains('2 overlapping zones consolidated'));
    expect(resolveLevelAccentColor(AlertTierKey.critical, 'new').toARGB32(),
        AppThemeTokens.alertRed.toARGB32());
  });

  group('DatabaseService.getFacilitiesByIds', () {
    late Database testDb;

    setUpAll(() {
      TestWidgetsFlutterBinding.ensureInitialized();
      sqfliteFfiInit();
    });

    setUp(() async {
      DatabaseService.getFacilitiesOverride = null;
      DatabaseService.getFacilitiesByIdsOverride = null;
      testDb =
          await databaseFactoryFfiNoIsolate.openDatabase(inMemoryDatabasePath);
      await DatabaseService.instance.setDatabaseForTesting(testDb);
    });

    tearDown(() async {
      DatabaseService.getFacilitiesOverride = null;
      DatabaseService.getFacilitiesByIdsOverride = null;
      await DatabaseService.instance.setDatabaseForTesting(null);
      await testDb.close();
    });

    test(
        'returns empty map immediately for empty input without opening or querying SQLite',
        () async {
      await DatabaseService.instance.setDatabaseForTesting(null);
      var byIdsCalls = 0;
      var fullCalls = 0;
      DatabaseService.getFacilitiesByIdsOverride = (ids) async {
        byIdsCalls++;
        return const {};
      };
      DatabaseService.getFacilitiesOverride = () async {
        fullCalls++;
        throw StateError('Should not be called for empty IDs');
      };

      final emptyResult =
          await DatabaseService.instance.getFacilitiesByIds(<String>{});
      final blankOnlyResult =
          await DatabaseService.instance.getFacilitiesByIds(<String>{''});

      expect(emptyResult, isEmpty);
      expect(blankOnlyResult, isEmpty);
      expect(byIdsCalls, 0);
      expect(fullCalls, 0);
    });

    test(
        'EXPLAIN QUERY PLAN uses sqlite_autoindex_facilities_1 with no scan or temp B-tree',
        () async {
      final planRows = await testDb.rawQuery(
        'EXPLAIN QUERY PLAN SELECT * FROM facilities WHERE id IN (?, ?, ?)',
        ['fac-1', 'fac-2', 'fac-3'],
      );
      final details =
          planRows.map((row) => row['detail']?.toString() ?? '').join(' | ');

      expect(
          details,
          contains(
              'SEARCH facilities USING INDEX sqlite_autoindex_facilities_1 (id=?)'));
      expect(details.toUpperCase(), isNot(contains('SCAN facilities')));
      expect(details.toUpperCase(), isNot(contains('USE TEMP B-TREE')));
    });

    test(
        'chunks inputs exceeding 500 IDs and matches getFacilities() records exactly',
        () async {
      final catalogFacilities = List<Facility>.generate(
        1250,
        (i) => Facility(
          id: 'fac-${i.toString().padLeft(4, '0')}',
          name: 'Facility ${i.toString().padLeft(4, '0')}',
          code: 'C$i',
          lat: 33.0 + (i % 50) * 0.01,
          lon: -84.0 - (i % 50) * 0.01,
          state: i.isEven ? 'SC' : 'NC',
          county: 'County ${i % 20}',
          address: '${100 + i} Main St',
          city: 'City ${i % 10}',
          zip: '2920${i % 10}',
          wfo: 'CAE',
          countyFips: '45079',
          zoneUgc: 'SCZ028',
          fireZone: 'SCZ028',
          radarStation: 'KCAE',
          importedAt: '2026-12-25T00:00:00Z',
          groupIds: ['grp-${i % 3}', 'grp-all'],
        ),
      );

      await DatabaseService.instance.saveCatalog(
        MissionCatalog(
          version: 1,
          timestamp: '2026-12-25T00:00:00Z',
          groups: const [],
          facilities: catalogFacilities,
        ),
      );

      final requestedIds = <String>{
        for (var i = 0; i < 650; i++)
          'fac-${(i * 2).clamp(0, 1249).toString().padLeft(4, '0')}',
        'non-existent-id',
      };
      // Ensure strictly > 500 unique valid IDs so chunking (> 500) is exercised.
      expect(requestedIds.length, greaterThan(500));

      final byId =
          await DatabaseService.instance.getFacilitiesByIds(requestedIds);
      final allFacilities = await DatabaseService.instance.getFacilities();
      final allById = {for (final f in allFacilities) f.id: f};

      final expectedIds = requestedIds.where(allById.containsKey).toSet();
      expect(byId.keys.toSet(), expectedIds);
      expect(byId.containsKey('non-existent-id'), isFalse);

      for (final id in expectedIds) {
        expect(byId[id]!.toMap(), allById[id]!.toMap());
      }

      // Verify collapsed body & expanded big text are byte-for-byte identical.
      final alert = _alert(
        id: 'fmt-parity',
        event: 'Severe Thunderstorm Warning',
        headline: 'SEVERE THUNDERSTORM WARNING IN EFFECT',
        facs: ['fac-0000', 'fac-0002', 'fac-1000'],
      );
      final group = consolidateAlertsByHazard([alert]).first;
      final now = DateTime(2026, 12, 24, 14, 0);

      final namesIndexed = group.facilityIds
          .map((id) => byId[id]?.name ?? '')
          .where((n) => n.isNotEmpty)
          .toList();
      final namesFull = group.facilityIds
          .map((id) => allById[id]?.name ?? '')
          .where((n) => n.isNotEmpty)
          .toList();

      expect(
        formatCollapsedBody(
            group: group,
            facilityNames: namesIndexed,
            fallbackHeadline: alert.headline ?? ''),
        formatCollapsedBody(
            group: group,
            facilityNames: namesFull,
            fallbackHeadline: alert.headline ?? ''),
      );
      expect(
        formatExpandedBigText(
            group: group,
            facilitiesById: byId,
            fallbackFacilityNames: namesIndexed,
            now: now),
        formatExpandedBigText(
            group: group,
            facilitiesById: allById,
            fallbackFacilityNames: namesFull,
            now: now),
      );
    });

    test(
        'supports getFacilitiesByIdsOverride and falls back to filtering getFacilitiesOverride',
        () async {
      const f1 = Facility(
          id: 'f1',
          name: 'Site One',
          lat: 34.0,
          lon: -81.0,
          state: 'SC',
          county: 'Richland');
      const f2 = Facility(
          id: 'f2',
          name: 'Site Two',
          lat: 35.0,
          lon: -80.0,
          state: 'NC',
          county: 'Mecklenburg');

      DatabaseService.getFacilitiesOverride = () async => const [f1, f2];
      final filtered =
          await DatabaseService.instance.getFacilitiesByIds({'f2'});
      expect(filtered.keys.toList(), ['f2']);
      expect(filtered['f2']?.name, 'Site Two');

      var overrideIds = <String>{};
      DatabaseService.getFacilitiesByIdsOverride = (ids) async {
        overrideIds = ids;
        return const {'f1': f1};
      };
      final direct =
          await DatabaseService.instance.getFacilitiesByIds({'f1', ''});
      expect(overrideIds, {'f1'});
      expect(direct.keys.toList(), ['f1']);
    });
  });

  group('NotificationService indexed & hoisted facility lookups', () {
    setUpAll(() {
      TestWidgetsFlutterBinding.ensureInitialized();
      TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger
          .setMockMethodCallHandler(
              const MethodChannel('xyz.luan/audioplayers.global'),
              (call) async => null);
      TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger
          .setMockMethodCallHandler(
              const MethodChannel('xyz.luan/audioplayers'), (call) async {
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
    });

    setUp(() {
      SharedPreferences.setMockInitialValues({
        'seen_alert_ids_v1': <String>['already-seen']
      });
      DatabaseService.getFacilitiesOverride = null;
      DatabaseService.getFacilitiesByIdsOverride = null;
      NotificationService.instance.onNotificationResolvedForTesting = null;
    });

    tearDown(() async {
      DatabaseService.getFacilitiesOverride = null;
      DatabaseService.getFacilitiesByIdsOverride = null;
      NotificationService.instance.onNotificationResolvedForTesting = null;
      await NotificationService.instance.stopAudio();
    });

    test(
        'notifyNewAlerts executes at most one getFacilitiesByIds call for a 5-group burst covering only notified IDs',
        () async {
      var fullScanCalls = 0;
      final byIdCalls = <Set<String>>[];

      const facilities = <String, Facility>{
        'f1': Facility(
            id: 'f1', name: 'Alpha Plant', lat: 34.0, lon: -81.0, state: 'SC'),
        'f2': Facility(
            id: 'f2', name: 'Bravo Depot', lat: 34.1, lon: -81.1, state: 'SC'),
        'f3': Facility(
            id: 'f3', name: 'Charlie Hub', lat: 34.2, lon: -81.2, state: 'SC'),
        'f4': Facility(
            id: 'f4', name: 'Delta Yard', lat: 34.3, lon: -81.3, state: 'SC'),
        'f5': Facility(
            id: 'f5', name: 'Echo Tower', lat: 34.4, lon: -81.4, state: 'SC'),
        'f6': Facility(
            id: 'f6',
            name: 'Foxtrot Excluded',
            lat: 34.5,
            lon: -81.5,
            state: 'SC'),
      };

      DatabaseService.getFacilitiesOverride = () async {
        fullScanCalls++;
        return facilities.values.toList();
      };
      DatabaseService.getFacilitiesByIdsOverride = (ids) async {
        byIdCalls.add(Set<String>.from(ids));
        return {
          for (final id in ids)
            if (facilities.containsKey(id)) id: facilities[id]!,
        };
      };

      final resolvedNames = <String, List<String>>{};
      NotificationService.instance.onNotificationResolvedForTesting = (
        alert,
        resolved, {
        forcedTier,
        required fromBackground,
        required facilityNames,
      }) {
        resolvedNames[alert.event] = List<String>.from(facilityNames);
      };

      // 6 distinct hazard groups: only the first 5 should be notified and fetched.
      final burst = [
        _alert(id: 'n1', event: 'Wind Advisory', facs: ['f1']),
        _alert(id: 'n2', event: 'Flood Advisory', facs: ['f2']),
        _alert(id: 'n3', event: 'Heat Advisory', facs: ['f3']),
        _alert(id: 'n4', event: 'Dense Fog Advisory', facs: ['f4']),
        _alert(id: 'n5', event: 'Frost Advisory', facs: ['f5']),
        _alert(id: 'n6', event: 'Air Quality Alert', facs: ['f6']),
      ];

      await NotificationService.instance.notifyNewAlerts(burst);

      expect(fullScanCalls, 0);
      expect(byIdCalls.length, 1);
      expect(byIdCalls.first, {'f1', 'f2', 'f3', 'f4', 'f5'});
      expect(resolvedNames.length, 5);
      expect(resolvedNames['Wind Advisory'], ['Alpha Plant']);
      expect(resolvedNames['Frost Advisory'], ['Echo Tower']);
      expect(resolvedNames.containsKey('Air Quality Alert'), isFalse);
    });

    test(
        'notifyNewAlerts skips database when notified groups have no facility IDs and recovers on DB error',
        () async {
      var byIdCalls = 0;
      DatabaseService.getFacilitiesByIdsOverride = (ids) async {
        byIdCalls++;
        throw Exception('SQLite busy');
      };

      final notifiedEvents = <String>[];
      NotificationService.instance.onNotificationResolvedForTesting = (
        alert,
        resolved, {
        forcedTier,
        required fromBackground,
        required facilityNames,
      }) {
        notifiedEvents.add(alert.event);
      };

      // Empty facilityIds -> 0 lookups.
      await NotificationService.instance.notifyNewAlerts([
        _alert(id: 'no-fac-1', event: 'Wind Advisory', facs: const []),
      ]);
      expect(byIdCalls, 0);
      expect(notifiedEvents, ['Wind Advisory']);

      // Non-empty facilityIds with DB error -> 1 lookup attempt, still dispatches.
      await NotificationService.instance.notifyNewAlerts([
        _alert(id: 'err-fac-1', event: 'Flood Advisory', facs: const ['f-err']),
      ]);
      expect(byIdCalls, 1);
      expect(notifiedEvents, ['Wind Advisory', 'Flood Advisory']);
    });

    test(
        'handleCompactPushMessage performs zero lookups when facs is empty and one targeted lookup when populated',
        () async {
      var fullScanCalls = 0;
      final byIdCalls = <Set<String>>[];

      DatabaseService.getFacilitiesOverride = () async {
        fullScanCalls++;
        return const [];
      };
      DatabaseService.getFacilitiesByIdsOverride = (ids) async {
        byIdCalls.add(Set<String>.from(ids));
        return const {
          'fac-10': Facility(
              id: 'fac-10',
              name: 'Columbia HQ',
              lat: 34.0,
              lon: -81.0,
              state: 'SC'),
        };
      };

      final recordedNames = <List<String>>[];
      NotificationService.instance.onNotificationResolvedForTesting = (
        alert,
        resolved, {
        forcedTier,
        required fromBackground,
        required facilityNames,
      }) {
        recordedNames.add(List<String>.from(facilityNames));
      };

      // Empty facs with facNames -> 0 DB lookups.
      await NotificationService.instance.handleCompactPushMessage(
        {
          'aid': 'push-empty-facs',
          'ev': 'Wind Advisory',
          'src': 'nws',
          'tier': 'standard',
          'facNames': 'Fallback Site A, Fallback Site B',
        },
        fromBackground: true,
      );

      expect(fullScanCalls, 0);
      expect(byIdCalls, isEmpty);
      expect(recordedNames.last, ['Fallback Site A', 'Fallback Site B']);

      // Populated facs -> exactly 1 targeted DB lookup.
      await NotificationService.instance.handleCompactPushMessage(
        {
          'aid': 'push-with-facs',
          'ev': 'Flood Advisory',
          'src': 'nws',
          'tier': 'standard',
          'facs': 'fac-10,fac-10',
          'facNames': 'Fallback Name',
        },
        fromBackground: true,
      );

      expect(fullScanCalls, 0);
      expect(byIdCalls.length, 1);
      expect(byIdCalls.first, {'fac-10'});
      expect(recordedNames.last, ['Columbia HQ']);

      // DB error -> falls back to facNames without throwing.
      DatabaseService.getFacilitiesByIdsOverride = (ids) async {
        byIdCalls.add(Set<String>.from(ids));
        throw Exception('DB read failed');
      };
      await NotificationService.instance.handleCompactPushMessage(
        {
          'aid': 'push-db-err',
          'ev': 'Heat Advisory',
          'src': 'nws',
          'tier': 'standard',
          'facs': 'fac-99',
          'facNames': 'Resilient Fallback Site',
        },
        fromBackground: true,
      );

      expect(byIdCalls.length, 2);
      expect(byIdCalls.last, {'fac-99'});
      expect(recordedNames.last, ['Resilient Fallback Site']);
    });
  });
}
