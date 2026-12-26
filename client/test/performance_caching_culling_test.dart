// client/test/performance_caching_culling_test.dart
// Regression tests for AlertStore dataRevision, derived alert/facility caching,
// sortFacilitiesByThreat key pre-computation, MapScreen viewport culling & pan throttling,
// and MainNavigationShell inactive-tab rebuild gating.

import 'dart:async';
import 'dart:typed_data';

// ignore: deprecated_member_use
import 'package:flutter/material.dart';
import 'package:flutter_map/flutter_map.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:latlong2/latlong.dart';
import 'package:region_alerts_client/main.dart';
import 'package:region_alerts_client/models/alert.dart';
import 'package:region_alerts_client/models/facility.dart';
import 'package:region_alerts_client/screens/facility_list_screen.dart';
import 'package:region_alerts_client/screens/map_screen.dart';
import 'package:region_alerts_client/services/alert_store.dart';
import 'package:region_alerts_client/services/api_service.dart';
import 'package:region_alerts_client/services/database_service.dart';
import 'package:region_alerts_client/theme.dart';
import 'package:region_alerts_client/utils/triage_helpers.dart';
import 'package:shared_preferences/shared_preferences.dart';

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

HazardAlert _makePolygonAlert({
  required String id,
  required String event,
  String severity = 'Extreme',
  DateTime? effective,
  DateTime? expires,
  List<String> affectedFacilityIds = const ['fac-1'],
  double baseLat = 33.8,
  double baseLon = -81.2,
}) {
  final now = DateTime.utc(2026, 12, 25, 12, 0);
  return HazardAlert(
    id: id,
    event: event,
    headline: '$event headline',
    severity: severity,
    effective: effective ?? now.subtract(const Duration(minutes: 10)),
    expires: expires ?? now.add(const Duration(hours: 2)),
    affectedFacilityIds: affectedFacilityIds,
    sourceFeed: 'nws',
    geometry: {
      'type': 'Polygon',
      'coordinates': [
        [
          [baseLon, baseLat],
          [baseLon + 0.5, baseLat],
          [baseLon + 0.5, baseLat + 0.5],
          [baseLon, baseLat + 0.5],
          [baseLon, baseLat],
        ],
      ],
    },
  );
}

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  setUp(() {
    SharedPreferences.setMockInitialValues({});
    FlutterSecureStorage.setMockInitialValues({});
    ApiService.fetchAlertsOverride = null;
    DatabaseService.getFacilitiesOverride = null;
  });

  tearDown(() {
    ApiService.fetchAlertsOverride = null;
    DatabaseService.getFacilitiesOverride = null;
  });

  group('AlertStore dataRevision equality tracking', () {
    test(
        'does not increment dataRevision on structurally identical refreshes, increments on change or sweep',
        () async {
      DateTime now = DateTime.utc(2026, 12, 25, 12, 0);
      List<HazardAlert> nextAlerts = [
        _makePolygonAlert(
          id: 'a-1',
          event: 'Tornado Warning',
          expires: now.add(const Duration(minutes: 30)),
        ),
      ];

      final store = AlertStore(
        fetchAlertsFn: () async => AlertFetchResult(
          // Return fresh HazardAlert instances each poll to test structural equality
          alerts: nextAlerts
              .map(
                (a) => HazardAlert(
                  id: a.id,
                  event: a.event,
                  headline: a.headline,
                  severity: a.severity,
                  effective: a.effective,
                  expires: a.expires,
                  affectedFacilityIds: List<String>.from(a.affectedFacilityIds),
                  sourceFeed: a.sourceFeed,
                  geometry: a.geometry == null
                      ? null
                      : {
                          'type': a.geometry!['type'],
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
                ),
              )
              .toList(),
          source: AlertDataSource.live,
          failureCategory: AlertFetchFailureKind.none,
          lastSyncedAt: now,
        ),
        clock: () => now,
      );

      expect(store.dataRevision, 0);

      await store.refresh();
      expect(store.dataRevision, 1);

      // Identical payload with later lastSyncedAt should not bump dataRevision
      now = now.add(const Duration(minutes: 1));
      await store.refresh();
      expect(store.dataRevision, 1);

      // Changing alert severity should bump dataRevision
      nextAlerts = [
        _makePolygonAlert(
          id: 'a-1',
          event: 'Tornado Warning',
          severity: 'Severe',
          expires: now.add(const Duration(minutes: 29)),
        ),
      ];
      await store.refresh();
      expect(store.dataRevision, 2);

      // Expiring alert via sweepExpired should bump dataRevision
      now = now.add(const Duration(minutes: 45));
      final swept = store.sweepExpired();
      expect(swept, 1);
      expect(store.dataRevision, 3);

      store.dispose();
    });
  });

  group('Pre-computed sortFacilitiesByThreat and viewport bounds helpers', () {
    test(
        'sortFacilitiesByThreat preserves exact severity, count, expiration, and alphabetical order',
        () {
      final now = DateTime.utc(2026, 12, 25, 12, 0);
      const fAlphaNominal = Facility(
          id: 'n1', name: 'alpha Depot', lat: 33.0, lon: -81.0, state: 'SC');
      const fBetaNominal = Facility(
          id: 'n2', name: 'Beta Depot', lat: 33.1, lon: -81.1, state: 'SC');
      const fExtremeSoon = Facility(
          id: 't1', name: 'Zulu Plant', lat: 33.2, lon: -81.2, state: 'SC');
      const fExtremeLater = Facility(
          id: 't2', name: 'Aardvark Plant', lat: 33.3, lon: -81.3, state: 'SC');
      const fExtremeTwo = Facility(
          id: 't3', name: 'Midway Plant', lat: 33.4, lon: -81.4, state: 'SC');
      const fSevere = Facility(
          id: 't4', name: 'Bravo Site', lat: 33.5, lon: -81.5, state: 'SC');

      final alertsByFacility = <String, List<HazardAlert>>{
        't1': [
          _makePolygonAlert(
              id: 'e1',
              event: 'Tornado',
              severity: 'Extreme',
              expires: now.add(const Duration(minutes: 20))),
        ],
        't2': [
          _makePolygonAlert(
              id: 'e2',
              event: 'Tornado',
              severity: 'Extreme',
              expires: now.add(const Duration(minutes: 60))),
        ],
        't3': [
          _makePolygonAlert(
              id: 'e3',
              event: 'Tornado',
              severity: 'Extreme',
              expires: now.add(const Duration(minutes: 90))),
          _makePolygonAlert(
              id: 'e4',
              event: 'Flood',
              severity: 'Moderate',
              expires: now.add(const Duration(minutes: 120))),
        ],
        't4': [
          _makePolygonAlert(
              id: 's1',
              event: 'Storm',
              severity: 'Severe',
              expires: now.add(const Duration(minutes: 10))),
        ],
      };

      final input = [
        fBetaNominal,
        fSevere,
        fExtremeLater,
        fAlphaNominal,
        fExtremeSoon,
        fExtremeTwo
      ];
      final sorted = sortFacilitiesByThreat(input, alertsByFacility);
      expect(
        sorted.map((f) => f.id).toList(),
        // t3 (Extreme, 2 alerts) -> t1 (Extreme, 1 alert, 20m) -> t2 (Extreme, 1 alert, 60m)
        // -> t4 (Severe) -> n1 (alpha) -> n2 (Beta)
        ['t3', 't1', 't2', 't4', 'n1', 'n2'],
      );

      final indexed = buildSortedFacilitySearchIndex(input, alertsByFacility);
      expect(indexed.map((e) => e.facility.id).toList(),
          ['t3', 't1', 't2', 't4', 'n1', 'n2']);
    });

    test(
        'expandBoundsByMargin adds 20% buffer and isPointInBufferedBounds filters accurately',
        () {
      final bounds =
          LatLngBounds(const LatLng(33.0, -82.0), const LatLng(35.0, -80.0));
      final buffered = expandBoundsByMargin(bounds, marginFraction: 0.20);

      expect(buffered.south, closeTo(32.6, 1e-6));
      expect(buffered.north, closeTo(35.4, 1e-6));
      expect(buffered.west, closeTo(-82.4, 1e-6));
      expect(buffered.east, closeTo(-79.6, 1e-6));

      expect(isPointInBufferedBounds(34.0, -81.0, buffered), isTrue);
      // Inside 20% margin buffer
      expect(isPointInBufferedBounds(32.7, -82.3, buffered), isTrue);
      // Outside 20% margin buffer
      expect(isPointInBufferedBounds(32.5, -81.0, buffered), isFalse);
      expect(isPointInBufferedBounds(34.0, -79.5, buffered), isFalse);
    });
  });

  group('FacilityListScreen cache reuse', () {
    testWidgets(
        'search keystrokes and threatened-only filter reuse cached alert index and threat sort',
        (tester) async {
      final facilities = [
        const Facility(
            id: 'f1',
            name: 'Columbia Hub',
            code: 'COL-01',
            lat: 34.0,
            lon: -81.0,
            state: 'SC',
            county: 'Richland'),
        const Facility(
            id: 'f2',
            name: 'Charlotte Depot',
            code: 'CLT-02',
            lat: 35.2,
            lon: -80.8,
            state: 'NC',
            county: 'Mecklenburg'),
        const Facility(
            id: 'f3',
            name: 'Atlanta Center',
            code: 'ATL-03',
            lat: 33.7,
            lon: -84.4,
            state: 'GA',
            county: 'Fulton'),
      ];
      DatabaseService.getFacilitiesOverride = () async => facilities;

      final store = AlertStore(
        fetchAlertsFn: () async => AlertFetchResult(
          alerts: [
            _makePolygonAlert(
                id: 'a1',
                event: 'Tornado Warning',
                affectedFacilityIds: const ['f2'])
          ],
          source: AlertDataSource.live,
          failureCategory: AlertFetchFailureKind.none,
          lastSyncedAt: DateTime.utc(2026, 12, 25, 12, 0),
        ),
        clock: () => DateTime.utc(2026, 12, 25, 12, 0),
      );
      await store.refresh();

      await tester.pumpWidget(
        MaterialApp(
          theme: MissionControlTheme.darkTheme,
          home: FacilityListScreen(alertStore: store),
        ),
      );
      await tester.pumpAndSettle();

      final dynamic state = tester.state(find.byType(FacilityListScreen));
      final int initialAlertIndexBuilds =
          state.debugAlertIndexBuildCount as int;
      final int initialSortBuilds = state.debugFacilitySortCount as int;

      // Type multiple search queries across name, state, county, and code
      final searchField = find.byKey(const Key('facility_search_field'));
      await tester.enterText(searchField, 'richland');
      await tester.pump();
      expect(find.text('Columbia Hub'), findsOneWidget);
      expect(find.text('Charlotte Depot'), findsNothing);

      await tester.enterText(searchField, 'ATL-03');
      await tester.pump();
      expect(find.text('Atlanta Center'), findsOneWidget);
      expect(find.text('Columbia Hub'), findsNothing);

      await tester.enterText(searchField, 'nc');
      await tester.pump();
      expect(find.text('Charlotte Depot'), findsOneWidget);

      // Clear search and toggle Threatened Only chip
      await tester.enterText(searchField, '');
      await tester.pump();
      await tester
          .tap(find.byKey(const Key('facility_filter_threatened_only')));
      await tester.pump();
      expect(find.text('Charlotte Depot'), findsOneWidget);
      expect(find.text('Columbia Hub'), findsNothing);

      // Derived alert index and facility sort must NOT have been rebuilt
      expect(state.debugAlertIndexBuildCount, initialAlertIndexBuilds);
      expect(state.debugFacilitySortCount, initialSortBuilds);

      store.dispose();
    });
  });

  group('MapScreen polygon caching, marker culling, and cached tap lookup', () {
    testWidgets(
        'does not re-parse GeoJSON polygons on _userMovedCamera toggle or identical poll, and opens FacilityDetailSheet from cache',
        (tester) async {
      tester.view.physicalSize = const Size(800, 600);
      tester.view.devicePixelRatio = 1.0;
      addTearDown(tester.view.reset);

      final facilities = [
        const Facility(
            id: 'fac-1',
            name: 'Columbia HQ',
            lat: 33.9,
            lon: -81.1,
            state: 'SC',
            county: 'Richland'),
      ];
      DatabaseService.getFacilitiesOverride = () async => facilities;

      final store = AlertStore(
        fetchAlertsFn: () async => AlertFetchResult(
          alerts: [
            _makePolygonAlert(
              id: 'alert-1',
              event: 'Tornado Warning',
              severity: 'Extreme',
              affectedFacilityIds: const ['fac-1'],
            ),
          ],
          source: AlertDataSource.live,
          failureCategory: AlertFetchFailureKind.none,
          lastSyncedAt: DateTime.utc(2026, 12, 25, 12, 0),
        ),
        clock: () => DateTime.utc(2026, 12, 25, 12, 0),
      );
      await store.refresh();

      final mapController = MapController();
      await tester.pumpWidget(
        MaterialApp(
          theme: MissionControlTheme.darkTheme,
          home: MapScreen(
            alertStore: store,
            mapController: mapController,
            tileProvider: _MemoryTileProvider(),
          ),
        ),
      );
      await tester.pumpAndSettle();

      final dynamic state = tester.state(find.byType(MapScreen));
      final int parsesAfterInit = state.debugPolygonParseCount as int;
      final List<Polygon> polygonsBefore =
          tester.widget<PolygonLayer>(find.byType(PolygonLayer)).polygons;
      expect(polygonsBefore.length, 1);

      // Toggle _userMovedCamera via zoom-in button
      await tester.tap(find.byKey(const Key('map_zoom_in_button')));
      await tester.pump();
      expect(find.byKey(const Key('map_recenter_button')), findsOneWidget);

      final List<Polygon> polygonsAfterZoom =
          tester.widget<PolygonLayer>(find.byType(PolygonLayer)).polygons;
      expect(state.debugPolygonParseCount, parsesAfterInit);
      expect(identical(polygonsBefore, polygonsAfterZoom), isTrue);

      // Trigger an identical AlertStore poll
      await store.refresh();
      await tester.pump();
      final List<Polygon> polygonsAfterPoll =
          tester.widget<PolygonLayer>(find.byType(PolygonLayer)).polygons;
      expect(state.debugPolygonParseCount, parsesAfterInit);
      expect(identical(polygonsBefore, polygonsAfterPoll), isTrue);

      // Tapping visible marker opens FacilityDetailSheet with cached alert
      await tester.tap(find.byIcon(Icons.warning_amber_rounded).first);
      await tester.pumpAndSettle();
      expect(find.text('Columbia HQ'), findsOneWidget);
      expect(find.text('Tornado Warning'), findsOneWidget);

      store.dispose();
    });

    testWidgets('culls off-screen markers when zoomed to a regional viewport',
        (tester) async {
      tester.view.physicalSize = const Size(800, 600);
      tester.view.devicePixelRatio = 1.0;
      addTearDown(tester.view.reset);

      // Create 400 facilities spread across the continental US
      final facilities = List<Facility>.generate(400, (i) {
        final row = i % 20;
        final col = i ~/ 20;
        return Facility(
          id: 'f-$i',
          name: 'Site $i',
          lat: 26.0 + row * 1.1,
          lon: -122.0 + col * 2.6,
          state: 'US',
        );
      });
      DatabaseService.getFacilitiesOverride = () async => facilities;

      final store = AlertStore(
        fetchAlertsFn: () async => AlertFetchResult(
          alerts: const [],
          source: AlertDataSource.live,
          failureCategory: AlertFetchFailureKind.none,
          lastSyncedAt: DateTime.utc(2026, 12, 25, 12, 0),
        ),
        clock: () => DateTime.utc(2026, 12, 25, 12, 0),
      );
      await store.refresh();

      final mapController = MapController();
      await tester.pumpWidget(
        MaterialApp(
          theme: MissionControlTheme.darkTheme,
          home: MapScreen(
            alertStore: store,
            mapController: mapController,
            tileProvider: _MemoryTileProvider(),
          ),
        ),
      );
      await tester.pump();
      await tester.pump();

      // Zoom into a small regional viewport around (34.0, -81.0)
      mapController.move(const LatLng(34.0, -81.0), 8.0);
      await tester.pump();

      final markerLayer = tester.widget<MarkerLayer>(find.byType(MarkerLayer));
      expect(markerLayer.markers.length, greaterThan(0));
      expect(markerLayer.markers.length, lessThan(40)); // >90% culled

      // Verify every rendered marker lies inside the 20% buffered viewport bounds
      final buffered = expandBoundsByMargin(mapController.camera.visibleBounds,
          marginFraction: 0.20);
      for (final marker in markerLayer.markers) {
        expect(
          isPointInBufferedBounds(
              marker.point.latitude, marker.point.longitude, buffered),
          isTrue,
        );
      }

      store.dispose();
    });
  });

  group('MainNavigationShell inactive tab rebuild gating', () {
    testWidgets(
        'hidden MapScreen and FacilityListScreen perform zero build() passes on background AlertStore poll and show fresh data when selected',
        (tester) async {
      tester.view.physicalSize = const Size(800, 600);
      tester.view.devicePixelRatio = 1.0;
      addTearDown(tester.view.reset);

      final facilities = [
        const Facility(
            id: 'fac-1',
            name: 'Columbia HQ',
            lat: 33.9,
            lon: -81.1,
            state: 'SC',
            county: 'Richland'),
      ];
      DatabaseService.getFacilitiesOverride = () async => facilities;

      Completer<AlertFetchResult>? pendingFetch;
      final store = AlertStore(
        fetchAlertsFn: () {
          if (pendingFetch != null) {
            final c = pendingFetch!;
            pendingFetch = null;
            return c.future;
          }
          return Future.value(
            AlertFetchResult(
              alerts: const [],
              source: AlertDataSource.live,
              failureCategory: AlertFetchFailureKind.none,
              lastSyncedAt: DateTime.utc(2026, 12, 25, 12, 0),
            ),
          );
        },
        clock: () => DateTime.utc(2026, 12, 25, 12, 0),
      );

      // Start on Settings tab (index 3) so Map (0) and Facilities (1) are hidden
      await tester.pumpWidget(
        MaterialApp(
          theme: MissionControlTheme.darkTheme,
          home: MainNavigationShell(
            alertStore: store,
            initialIndex: 3,
            mapTileProvider: _MemoryTileProvider(),
          ),
        ),
      );
      await tester.pump();
      await tester.pump(const Duration(milliseconds: 50));

      int hiddenMapBuilds = 0;
      int hiddenFacilityBuilds = 0;
      final prevCallback = debugOnRebuildDirtyWidget;
      debugOnRebuildDirtyWidget = (Element element, bool builtOnce) {
        if (element.widget is MapScreen) hiddenMapBuilds++;
        if (element.widget is FacilityListScreen) hiddenFacilityBuilds++;
        prevCallback?.call(element, builtOnce);
      };
      addTearDown(() => debugOnRebuildDirtyWidget = prevCallback);

      // Perform a 2-phase async refresh delivering a new alert while Map & Facilities are hidden
      final completer = Completer<AlertFetchResult>();
      pendingFetch = completer;
      final refreshFuture = store.refresh();
      await tester.pump(); // isRefreshing = true

      completer.complete(
        AlertFetchResult(
          alerts: [
            _makePolygonAlert(
              id: 'bg-alert-1',
              event: 'Flash Flood Warning',
              severity: 'Severe',
              affectedFacilityIds: const ['fac-1'],
            ),
          ],
          source: AlertDataSource.live,
          failureCategory: AlertFetchFailureKind.none,
          lastSyncedAt: DateTime.utc(2026, 12, 25, 12, 1),
        ),
      );
      await refreshFuture;
      await tester.pump(); // isRefreshing = false

      // Zero builds on hidden MapScreen and FacilityListScreen during background refresh
      expect(hiddenMapBuilds, 0);
      expect(hiddenFacilityBuilds, 0);

      // Switch to Facilities tab (index 1) -> must immediately display fresh threatened count
      await tester.tap(find.text('Facilities'));
      await tester.pump();
      expect(find.text('Threatened Only (1)'), findsOneWidget);
      expect(find.text('1 ALERT'), findsOneWidget);

      // Switch to Map tab (index 0) -> must immediately display fresh alert count
      await tester.tap(find.text('Map'));
      await tester.pump();
      expect(find.textContaining('1 active hazard alerts'), findsOneWidget);

      store.dispose();
    });
  });
}
