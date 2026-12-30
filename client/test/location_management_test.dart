// client/test/location_management_test.dart
// Unit and widget tests for mobile location management:
// - DatabaseService.getGroups()
// - ApiService.geocodeAddress / resolveZones / upsertFacility / deleteFacility
// - FacilityListScreen empty-state & top-bar Add Location CTAs
// - LocationFormSheet validation, address lookup, manual fallback, HTTP 403 / auth errors
// - FacilityDetailSheet Edit pre-fill and Delete confirmation flows

import 'dart:convert';

// ignore: deprecated_member_use
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:region_alerts_client/models/catalog.dart';
import 'package:region_alerts_client/models/facility.dart';
import 'package:region_alerts_client/models/group.dart';
import 'package:region_alerts_client/screens/facility_list_screen.dart';
import 'package:region_alerts_client/services/api_service.dart';
import 'package:region_alerts_client/services/auth_service.dart';
import 'package:region_alerts_client/services/database_service.dart';
import 'package:region_alerts_client/theme.dart';
import 'package:region_alerts_client/widgets/location_form_sheet.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:sqflite_common_ffi/sqflite_ffi.dart';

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
    FlutterSecureStorage.setMockInitialValues({});
    AuthService.instance.resetForTesting();
    ApiService.fetchAlertsOverride = null;
    ApiService.syncCatalogOverride = null;
    ApiService.geocodeAddressOverride = null;
    ApiService.resolveZonesOverride = null;
    ApiService.upsertFacilityOverride = null;
    ApiService.deleteFacilityOverride = null;
    DatabaseService.getFacilitiesOverride = null;
    DatabaseService.getGroupsOverride = null;
    await testDb.delete('facilities');
    await testDb.delete('facility_groups');
    await testDb.delete('cached_alerts');
    await testDb.delete('sync_meta');
  });

  tearDown(() {
    AuthService.instance.resetForTesting();
    ApiService.fetchAlertsOverride = null;
    ApiService.syncCatalogOverride = null;
    ApiService.geocodeAddressOverride = null;
    ApiService.resolveZonesOverride = null;
    ApiService.upsertFacilityOverride = null;
    ApiService.deleteFacilityOverride = null;
    DatabaseService.getFacilitiesOverride = null;
    DatabaseService.getGroupsOverride = null;
  });

  tearDownAll(() async {
    await DatabaseService.instance.setDatabaseForTesting(null);
    await testDb.close();
  });

  group('DatabaseService.getGroups', () {
    test('reads cached facility_groups ordered by name ASC', () async {
      await DatabaseService.instance.saveCatalog(
        const MissionCatalog(
          version: 7,
          timestamp: '2026-12-23T12:00:00Z',
          facilities: [],
          groups: [
            FacilityGroup(id: 'grp-2', name: 'My Locations'),
            FacilityGroup(id: 'grp-1', name: 'Coastal Facilities'),
            FacilityGroup(id: 'grp-3', name: 'Distribution Hubs'),
          ],
        ),
      );

      final groups = await DatabaseService.instance.getGroups();
      expect(groups.map((g) => g.name).toList(), [
        'Coastal Facilities',
        'Distribution Hubs',
        'My Locations',
      ]);
      expect(groups.first.id, 'grp-1');
    });
  });

  group('ApiService location management endpoints', () {
    test(
        'geocodeAddress sends POST /api/geocode/batch payload and parses match',
        () async {
      late http.Request captured;
      final client = MockClient((req) async {
        captured = req;
        return http.Response(
          jsonEncode({
            'success': true,
            'matches': {
              '1': {
                'lat': 32.7357,
                'lon': -79.9311,
                'matchedAddress': '1200 HARBOR VIEW RD, CHARLESTON, SC, 29412',
              },
            },
          }),
          200,
        );
      });

      final result = await ApiService.geocodeAddress(
        address: '1200 Harbor View Rd',
        city: 'Charleston',
        state: 'SC',
        zip: '29412',
        client: client,
        baseUrlOverride: 'https://alerts.example.com',
        headersBuilder: () async => {
          'Content-Type': 'application/json',
          'Authorization': 'Bearer test-token',
        },
      );

      expect(captured.method, 'POST');
      expect(captured.url.toString(),
          'https://alerts.example.com/api/geocode/batch');
      final sent = jsonDecode(captured.body) as Map<String, dynamic>;
      expect(sent['addresses'], [
        {
          'id': '1',
          'address': '1200 Harbor View Rd',
          'city': 'Charleston',
          'state': 'SC',
          'zip': '29412',
        },
      ]);
      expect(result.success, isTrue);
      expect(result.lat, closeTo(32.7357, 0.0001));
      expect(result.lon, closeTo(-79.9311, 0.0001));
      expect(
          result.matchedAddress, '1200 HARBOR VIEW RD, CHARLESTON, SC, 29412');
    });

    test('geocodeAddress returns manual fallback guidance when no match found',
        () async {
      final client = MockClient((req) async {
        return http.Response(jsonEncode({'success': true, 'matches': {}}), 200);
      });

      final result = await ApiService.geocodeAddress(
        address: '999 Unknown Trail',
        client: client,
        baseUrlOverride: 'https://alerts.example.com',
        headersBuilder: () async => {'Content-Type': 'application/json'},
      );

      expect(result.success, isFalse);
      expect(result.errorMessage, contains('manually'));
    });

    test('resolveZones calls GET /api/zones/resolve and parses NWS zone fields',
        () async {
      late http.Request captured;
      final client = MockClient((req) async {
        captured = req;
        return http.Response(
          jsonEncode({
            'success': true,
            'wfo': 'CHS',
            'countyName': 'Charleston',
            'countyFips': 'SCC019',
            'zoneUgc': 'SCZ050',
            'fireZone': 'SCZ050',
            'radarStation': 'KCLX',
          }),
          200,
        );
      });

      final zone = await ApiService.resolveZones(
        lat: 32.7357,
        lon: -79.9311,
        client: client,
        baseUrlOverride: 'https://alerts.example.com',
        headersBuilder: () async => {'Accept': 'application/json'},
      );

      expect(captured.method, 'GET');
      expect(captured.url.path, '/api/zones/resolve');
      expect(captured.url.queryParameters['lat'], '32.73570');
      expect(captured.url.queryParameters['lon'], '-79.93110');
      expect(zone, isNotNull);
      expect(zone!.wfo, 'CHS');
      expect(zone.county, 'Charleston');
      expect(zone.countyFips, 'SCC019');
      expect(zone.zoneUgc, 'SCZ050');
      expect(zone.radarStation, 'KCLX');
    });

    test(
        'upsertFacility posts facility JSON and maps HTTP 403 permission error',
        () async {
      late http.Request captured;
      final okClient = MockClient((req) async {
        captured = req;
        return http.Response(jsonEncode({'success': true, 'count': 1}), 200);
      });

      final payload = {
        'id': 'loc-123',
        'name': 'Charleston Warehouse',
        'lat': 32.7357,
        'lon': -79.9311,
        'state': 'SC',
        'groupId': 'grp-coastal',
      };

      final okResult = await ApiService.upsertFacility(
        payload,
        client: okClient,
        baseUrlOverride: 'https://alerts.example.com',
        headersBuilder: () async => {
          'Content-Type': 'application/json',
          'Authorization': 'Bearer tok',
        },
      );

      expect(okResult.success, isTrue);
      expect(captured.method, 'POST');
      expect(
          captured.url.toString(), 'https://alerts.example.com/api/facilities');
      expect(jsonDecode(captured.body), payload);

      final forbiddenClient = MockClient((req) async {
        return http.Response(
          jsonEncode({
            'error': 'forbidden',
            'message': 'You can only modify your own locations.'
          }),
          403,
        );
      });

      final forbiddenResult = await ApiService.upsertFacility(
        payload,
        client: forbiddenClient,
        baseUrlOverride: 'https://alerts.example.com',
        headersBuilder: () async => {'Content-Type': 'application/json'},
      );

      expect(forbiddenResult.success, isFalse);
      expect(forbiddenResult.statusCode, 403);
      expect(forbiddenResult.isForbidden, isTrue);
      expect(forbiddenResult.errorMessage,
          'You can only modify your own locations.');
    });

    test('deleteFacility sends DELETE /api/facilities/:id and handles HTTP 403',
        () async {
      late http.Request captured;
      final okClient = MockClient((req) async {
        captured = req;
        return http.Response(
            jsonEncode({'success': true, 'deletedId': 'loc-123'}), 200);
      });

      final okResult = await ApiService.deleteFacility(
        'loc-123',
        client: okClient,
        baseUrlOverride: 'https://alerts.example.com',
        headersBuilder: () async => {'Authorization': 'Bearer tok'},
      );

      expect(okResult.success, isTrue);
      expect(captured.method, 'DELETE');
      expect(captured.url.toString(),
          'https://alerts.example.com/api/facilities/loc-123');

      final forbiddenClient = MockClient((req) async {
        return http.Response(
          jsonEncode({
            'error': 'forbidden',
            'message': 'You can only delete your own locations.'
          }),
          403,
        );
      });

      final forbiddenResult = await ApiService.deleteFacility(
        'loc-other',
        client: forbiddenClient,
        baseUrlOverride: 'https://alerts.example.com',
        headersBuilder: () async => {'Authorization': 'Bearer tok'},
      );

      expect(forbiddenResult.success, isFalse);
      expect(forbiddenResult.statusCode, 403);
      expect(forbiddenResult.isForbidden, isTrue);
      expect(forbiddenResult.errorMessage,
          'You can only delete your own locations.');
    });
  });

  test('Facility keeps zoneCodesStatus through SQLite rows and explains it',
      () {
    Facility withStatus(String? status) => Facility.fromJson({
          'id': 'f',
          'name': 'F',
          'lat': 1.0,
          'lon': 2.0,
          'state': 'SC',
          if (status != null) 'zoneCodesStatus': status,
        });

    final pending = Facility.fromMap(withStatus('pending').toMap());
    expect(pending.zoneCodesStatus, 'pending');
    expect(pending.zoneCodesWarning, contains('Alert codes missing'));
    expect(
        withStatus('unavailable').zoneCodesWarning, contains('No NWS codes'));
    expect(withStatus('ok').zoneCodesWarning, isNull);
    expect(withStatus(null).zoneCodesWarning, isNull);
  });

  test('v5 databases gain the zone status column without losing locations',
      () async {
    sqfliteFfiInit();
    final db = await databaseFactoryFfi.openDatabase(inMemoryDatabasePath);
    await db.execute(
        'CREATE TABLE facilities (id TEXT PRIMARY KEY, name TEXT, lat REAL, lon REAL, state TEXT)');
    await db.insert('facilities',
        {'id': 'old', 'name': 'Old', 'lat': 1.0, 'lon': 2.0, 'state': 'SC'});

    await DatabaseService.instance.migrateSchema(db, 5, 6);

    final row = (await db.query('facilities')).single;
    expect(row['id'], 'old');
    expect(row.containsKey('zone_codes_status'), isTrue);
    await db.close();
  });

  group('FacilityListScreen & LocationFormSheet widget flows', () {
    AlertFetchResult liveEmptyAlerts() => AlertFetchResult(
          alerts: const [],
          source: AlertDataSource.live,
          failureCategory: AlertFetchFailureKind.none,
          lastSyncedAt: DateTime.now().toUtc(),
        );

    testWidgets(
        'signed-in empty state shows Add Location CTA and creates a location end to end',
        (tester) async {
      AuthService.instance.userNotifier.value = const AuthUserProfile(
        email: 'ops@regionalerts.org',
        name: 'Ops User',
        role: 'operator',
      );

      final cachedFacilities = <Facility>[];
      DatabaseService.getFacilitiesOverride =
          () async => List<Facility>.from(cachedFacilities);
      DatabaseService.getGroupsOverride = () async => const [
            FacilityGroup(id: 'grp-default', name: 'My Locations'),
            FacilityGroup(id: 'grp-coastal', name: 'Coastal Facilities'),
          ];
      ApiService.fetchAlertsOverride = () async => liveEmptyAlerts();

      ApiService.geocodeAddressOverride = ({
        required String address,
        String city = '',
        String state = '',
        String zip = '',
      }) async {
        return const GeocodeLookupResult(
          success: true,
          lat: 32.7357,
          lon: -79.9311,
          matchedAddress: '1200 Harbor View Rd, Charleston, SC 29412',
          statusCode: 200,
        );
      };

      bool resolvedZonesCalled = false;
      ApiService.resolveZonesOverride =
          ({required double lat, required double lon}) async {
        resolvedZonesCalled = true;
        return const ZoneResolutionResult(
          wfo: 'CHS',
          county: 'Charleston',
          countyFips: 'SCC019',
          zoneUgc: 'SCZ050',
          fireZone: 'SCZ050',
          radarStation: 'KCLX',
        );
      };

      Map<String, dynamic>? savedPayload;
      ApiService.upsertFacilityOverride = (payload) async {
        savedPayload = payload;
        return const FacilityWriteResult(success: true, statusCode: 200);
      };

      bool syncCalled = false;
      ApiService.syncCatalogOverride = () async {
        syncCalled = true;
        if (savedPayload != null) {
          cachedFacilities.add(Facility.fromJson(savedPayload!));
        }
        return true;
      };

      await tester.pumpWidget(
        MaterialApp(
          theme: MissionControlTheme.darkTheme,
          home: const FacilityListScreen(),
        ),
      );
      await tester.pumpAndSettle();

      // Empty state shows Add Location beside Sync Catalog Now, plus top-bar Add button
      expect(find.byKey(const Key('empty_state_add_location_button')),
          findsOneWidget);
      expect(find.byKey(const Key('empty_state_sync_catalog_button')),
          findsOneWidget);
      expect(find.byKey(const Key('facility_list_add_button')), findsOneWidget);

      // Tap Add Location CTA
      await tester
          .tap(find.byKey(const Key('empty_state_add_location_button')));
      await tester.pumpAndSettle();

      expect(find.text('Add Location'), findsWidgets);

      // Fill name and structured address
      await tester.enterText(
          find.byKey(const Key('location_name_field')), 'Charleston Warehouse');
      await tester.enterText(find.byKey(const Key('location_street_field')),
          '1200 Harbor View Rd');
      await tester.enterText(
          find.byKey(const Key('location_city_field')), 'Charleston');
      await tester.enterText(
          find.byKey(const Key('location_state_field')), 'SC');
      await tester.enterText(
          find.byKey(const Key('location_zip_field')), '29412');

      // Tap Look Up Address -> populates coords and green matched confirmation card
      await tester
          .ensureVisible(find.byKey(const Key('location_lookup_button')));
      await tester.tap(find.byKey(const Key('location_lookup_button')));
      await tester.pumpAndSettle();

      expect(
          find.byKey(const Key('location_geocode_match_card')), findsOneWidget);
      expect(
          find.textContaining(
              'Matched: 1200 Harbor View Rd, Charleston, SC 29412'),
          findsOneWidget);

      final latField =
          tester.widget<TextField>(find.byKey(const Key('location_lat_field')));
      final lonField =
          tester.widget<TextField>(find.byKey(const Key('location_lon_field')));
      expect(latField.controller?.text, '32.73570');
      expect(lonField.controller?.text, '-79.93110');

      // Tap Save Location
      await tester.tap(find.byKey(const Key('location_save_button')));
      await tester.pumpAndSettle();

      expect(resolvedZonesCalled, isTrue);
      expect(syncCalled, isTrue);
      expect(savedPayload, isNotNull);
      expect(savedPayload!['name'], 'Charleston Warehouse');
      expect(savedPayload!['wfo'], 'CHS');
      expect(savedPayload!['zoneUgc'], 'SCZ050');
      expect(savedPayload!['groupId'], 'grp-default');
      // Directory now shows the created facility
      expect(find.text('Charleston Warehouse'), findsOneWidget);
    });

    testWidgets(
        'validates empty name and invalid coordinates, supports geocode failure manual fallback, and keeps sheet open on HTTP 403',
        (tester) async {
      AuthService.instance.userNotifier.value = const AuthUserProfile(
        email: 'ops@regionalerts.org',
        name: 'Ops User',
        role: 'operator',
      );
      DatabaseService.getGroupsOverride = () async => const [
            FacilityGroup(id: 'grp-default', name: 'My Locations'),
          ];
      ApiService.geocodeAddressOverride = ({
        required String address,
        String city = '',
        String state = '',
        String zip = '',
      }) async {
        return const GeocodeLookupResult(
          success: false,
          errorMessage:
              'No matching address found. Enter latitude and longitude manually.',
        );
      };
      ApiService.resolveZonesOverride =
          ({required double lat, required double lon}) async => null;

      bool shouldReturn403 = true;
      Map<String, dynamic>? savedPayload;
      ApiService.upsertFacilityOverride = (payload) async {
        if (shouldReturn403) {
          return const FacilityWriteResult(
            success: false,
            statusCode: 403,
            isForbidden: true,
            errorMessage: 'You can only modify your own locations.',
          );
        }
        savedPayload = payload;
        return const FacilityWriteResult(success: true, statusCode: 200);
      };
      ApiService.syncCatalogOverride = () async => true;

      await tester.pumpWidget(
        MaterialApp(
          theme: MissionControlTheme.darkTheme,
          home: Scaffold(
            body: Builder(
              builder: (context) => ElevatedButton(
                onPressed: () => showLocationFormSheet(context: context),
                child: const Text('Open Form'),
              ),
            ),
          ),
        ),
      );

      await tester.tap(find.text('Open Form'));
      await tester.pumpAndSettle();

      // 1. Empty name validation
      await tester.tap(find.byKey(const Key('location_save_button')));
      await tester.pumpAndSettle();
      expect(find.text('Location name is required.'), findsOneWidget);

      // 2. Invalid latitude validation
      await tester.enterText(
          find.byKey(const Key('location_name_field')), 'Rural Park');
      await tester.enterText(
          find.byKey(const Key('location_lat_field')), '95.5');
      await tester.enterText(
          find.byKey(const Key('location_lon_field')), '-80.0');
      await tester.tap(find.byKey(const Key('location_save_button')));
      await tester.pumpAndSettle();
      expect(find.text('Enter a valid latitude between -90 and 90.'),
          findsOneWidget);

      // 3. Geocode failure shows error card, user falls back to manual coordinates
      await tester.enterText(
          find.byKey(const Key('location_street_field')), 'Unlisted Forest Rd');
      await tester
          .ensureVisible(find.byKey(const Key('location_lookup_button')));
      await tester.tap(find.byKey(const Key('location_lookup_button')));
      await tester.pumpAndSettle();
      expect(
          find.byKey(const Key('location_geocode_error_card')), findsOneWidget);

      await tester.enterText(
          find.byKey(const Key('location_lat_field')), '33.8500');
      await tester.enterText(
          find.byKey(const Key('location_lon_field')), '-80.7800');

      // 4. HTTP 403 displays actionable error without closing sheet
      await tester.tap(find.byKey(const Key('location_save_button')));
      await tester.pumpAndSettle();
      expect(
          find.text('You can only modify your own locations.'), findsOneWidget);
      expect(find.byType(LocationFormSheet), findsOneWidget);

      // 5. Retry after resolving permission succeeds with manual coordinates
      shouldReturn403 = false;
      await tester.tap(find.byKey(const Key('location_save_button')));
      await tester.pumpAndSettle();
      expect(savedPayload, isNotNull);
      expect(savedPayload!['name'], 'Rural Park');
      expect(savedPayload!['lat'], 33.85);
      expect(savedPayload!['lon'], -80.78);
      expect(find.byType(LocationFormSheet), findsNothing);
    });

    testWidgets(
        'signed-out submit shows inline sign-in prompt without calling server',
        (tester) async {
      bool upsertCalled = false;
      DatabaseService.getGroupsOverride = () async => const [];
      ApiService.upsertFacilityOverride = (_) async {
        upsertCalled = true;
        return const FacilityWriteResult(success: true, statusCode: 200);
      };

      await tester.pumpWidget(
        MaterialApp(
          theme: MissionControlTheme.darkTheme,
          home: Scaffold(
            body: Builder(
              builder: (context) => ElevatedButton(
                onPressed: () => showLocationFormSheet(context: context),
                child: const Text('Open Form'),
              ),
            ),
          ),
        ),
      );

      await tester.tap(find.text('Open Form'));
      await tester.pumpAndSettle();

      await tester.enterText(
          find.byKey(const Key('location_name_field')), 'Home');
      await tester.enterText(
          find.byKey(const Key('location_lat_field')), '32.78');
      await tester.enterText(
          find.byKey(const Key('location_lon_field')), '-79.93');
      await tester.tap(find.byKey(const Key('location_save_button')));
      await tester.pumpAndSettle();

      expect(upsertCalled, isFalse);
      expect(find.text('Sign in required before saving locations.'),
          findsOneWidget);
      expect(find.byKey(const Key('location_signin_prompt_button')),
          findsOneWidget);
      expect(find.byType(LocationFormSheet), findsOneWidget);
    });

    testWidgets(
        'FacilityDetailSheet Edit pre-fills form and persists changes; Delete confirms and removes card',
        (tester) async {
      AuthService.instance.userNotifier.value = const AuthUserProfile(
        email: 'ops@regionalerts.org',
        name: 'Ops User',
        role: 'operator',
      );

      final facilities = <Facility>[
        const Facility(
          id: 'fac-1',
          name: 'Savannah Port Terminal',
          code: 'SAV-01',
          lat: 32.0809,
          lon: -81.0912,
          state: 'GA',
          city: 'Savannah',
          address: '2 Main St',
          zip: '31401',
          wfo: 'CHS',
          countyFips: 'GAC051',
          zoneUgc: 'GAZ119',
          zoneCodesStatus: 'pending',
          groupIds: ['grp-coastal'],
        ),
      ];

      DatabaseService.getFacilitiesOverride =
          () async => List<Facility>.from(facilities);
      DatabaseService.getGroupsOverride = () async => const [
            FacilityGroup(id: 'grp-default', name: 'My Locations'),
            FacilityGroup(id: 'grp-coastal', name: 'Coastal Facilities'),
          ];
      ApiService.fetchAlertsOverride = () async => liveEmptyAlerts();

      Map<String, dynamic>? updatedPayload;
      ApiService.upsertFacilityOverride = (payload) async {
        updatedPayload = payload;
        return const FacilityWriteResult(success: true, statusCode: 200);
      };

      String? deletedId;
      ApiService.deleteFacilityOverride = (id) async {
        deletedId = id;
        return const FacilityWriteResult(success: true, statusCode: 200);
      };

      ApiService.syncCatalogOverride = () async {
        if (deletedId != null) {
          facilities.removeWhere((f) => f.id == deletedId);
        } else if (updatedPayload != null) {
          facilities[0] = Facility.fromJson(updatedPayload!);
        }
        return true;
      };

      await tester.pumpWidget(
        MaterialApp(
          theme: MissionControlTheme.darkTheme,
          home: const FacilityListScreen(),
        ),
      );
      await tester.pumpAndSettle();

      expect(find.textContaining('Alert codes missing'), findsOneWidget);

      // Open detail sheet and tap Edit
      await tester.tap(find.text('Savannah Port Terminal'));
      await tester.pumpAndSettle();
      for (final code in [
        'County code: GAC051',
        'Forecast zone: GAZ119',
        'Fire zone: none',
        'Weather office: CHS',
        'Radar: none',
      ]) {
        expect(find.text(code), findsOneWidget);
      }
      expect(
          find.byKey(const Key('facility_sheet_edit_button')), findsOneWidget);
      expect(find.byKey(const Key('facility_sheet_delete_button')),
          findsOneWidget);

      await tester.tap(find.byKey(const Key('facility_sheet_edit_button')));
      await tester.pumpAndSettle();

      // Verify Edit pre-fill
      expect(find.text('Edit Location'), findsOneWidget);
      final nameField = tester
          .widget<TextField>(find.byKey(const Key('location_name_field')));
      final streetField = tester
          .widget<TextField>(find.byKey(const Key('location_street_field')));
      final codeField = tester
          .widget<TextField>(find.byKey(const Key('location_code_field')));
      expect(nameField.controller?.text, 'Savannah Port Terminal');
      expect(streetField.controller?.text, '2 Main St');
      expect(codeField.controller?.text, 'SAV-01');

      // Update name and save
      await tester.enterText(find.byKey(const Key('location_name_field')),
          'Savannah Terminal East');
      await tester.tap(find.byKey(const Key('location_save_button')));
      await tester.pumpAndSettle();

      expect(updatedPayload, isNotNull);
      expect(updatedPayload!['id'], 'fac-1');
      expect(updatedPayload!['name'], 'Savannah Terminal East');
      expect(updatedPayload!['groupId'], 'grp-coastal');
      expect(find.text('Savannah Terminal East'), findsOneWidget);

      // Open detail sheet again and tap Delete
      await tester.tap(find.text('Savannah Terminal East'));
      await tester.pumpAndSettle();
      await tester.tap(find.byKey(const Key('facility_sheet_delete_button')));
      await tester.pumpAndSettle();

      // Confirmation dialog appears
      expect(find.text('Delete Location?'), findsOneWidget);
      await tester.tap(find.byKey(const Key('confirm_delete_location_button')));
      await tester.pumpAndSettle();

      expect(deletedId, 'fac-1');
      expect(find.text('Savannah Terminal East'), findsNothing);
      expect(find.text('No Facilities Cached'), findsOneWidget);
    });
  });
}
