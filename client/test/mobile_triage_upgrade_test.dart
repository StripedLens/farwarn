// client/test/mobile_triage_upgrade_test.dart
// Unit and widget tests for the comprehensive mobile triage upgrade across
// Active Alerts, Facility Directory, Command Map, and Alert Detail screens.

import 'package:flutter/foundation.dart';
import 'dart:async';

import 'package:material_ui/material_ui.dart';
import 'package:flutter_map/flutter_map.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:latlong2/latlong.dart';
import 'package:region_alerts_client/main.dart';
import 'package:region_alerts_client/models/alert.dart';
import 'package:region_alerts_client/models/facility.dart';
import 'package:region_alerts_client/screens/alert_detail_screen.dart';
import 'package:region_alerts_client/screens/facility_list_screen.dart';
import 'package:region_alerts_client/screens/map_screen.dart';
import 'package:region_alerts_client/services/alert_store.dart';
import 'package:region_alerts_client/services/api_service.dart';
import 'package:region_alerts_client/services/database_service.dart';
import 'package:region_alerts_client/services/notification_service.dart';
import 'package:region_alerts_client/theme.dart';
import 'package:region_alerts_client/utils/tile_error_tracker.dart';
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

class _FailingImageProvider extends ImageProvider<_FailingImageProvider> {
  final int requestId;
  const _FailingImageProvider(this.requestId);

  @override
  Future<_FailingImageProvider> obtainKey(ImageConfiguration configuration) {
    return SynchronousFuture<_FailingImageProvider>(this);
  }

  @override
  ImageStreamCompleter loadImage(
      _FailingImageProvider key, ImageDecoderCallback decode) {
    return OneFrameImageStreamCompleter(
      Future<ImageInfo>.error(Exception('Simulated tile load failure')),
    );
  }

  @override
  bool operator ==(Object other) =>
      other is _FailingImageProvider && other.requestId == requestId;

  @override
  int get hashCode => requestId.hashCode;
}

class _SwitchableTileProvider extends TileProvider {
  bool shouldFail;
  int? remainingFailures;
  int requestCount = 0;

  _SwitchableTileProvider({
    required this.shouldFail,
    this.remainingFailures,
  });

  @override
  ImageProvider getImage(TileCoordinates coordinates, TileLayer options) {
    requestCount++;
    if (remainingFailures != null && remainingFailures! > 0) {
      remainingFailures = remainingFailures! - 1;
      return _FailingImageProvider(requestCount);
    }
    if (shouldFail) {
      return _FailingImageProvider(requestCount);
    }
    return MemoryImage(_transparentPng);
  }
}

Map<String, dynamic> _boxPolygon({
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

HazardAlert _makeAlert({
  required String id,
  required String event,
  required String severity,
  required Duration expiresIn,
  String sourceFeed = 'nws',
  String? headline,
  String? areaDesc,
  List<String> affectedFacilityIds = const [],
  Map<String, dynamic>? geometry,
}) {
  final now = DateTime.now().toUtc();
  return HazardAlert(
    id: id,
    event: event,
    headline: headline ?? '$event in effect',
    areaDesc: areaDesc,
    severity: severity,
    effective: now.subtract(const Duration(minutes: 10)),
    expires: now.add(expiresIn),
    affectedFacilityIds: affectedFacilityIds,
    sourceFeed: sourceFeed,
    geometry: geometry,
  );
}

void main() {
  setUp(() {
    FlutterSecureStorage.setMockInitialValues({});
  });
  tearDown(() {
    ApiService.fetchAlertsOverride = null;
    DatabaseService.getFacilitiesOverride = null;
  });

  group('triage_helpers unit tests', () {
    test('sortAlertsByPriority orders by severity rank then soonest expiration',
        () {
      final alerts = [
        _makeAlert(
            id: 'u1',
            event: 'Unknown Notice',
            severity: 'Unknown',
            expiresIn: const Duration(minutes: 5)),
        _makeAlert(
            id: 'm1',
            event: 'Moderate Watch',
            severity: 'Moderate',
            expiresIn: const Duration(minutes: 15)),
        _makeAlert(
            id: 'e2',
            event: 'Flash Flood Emergency',
            severity: 'Extreme',
            expiresIn: const Duration(minutes: 45)),
        _makeAlert(
            id: 's1',
            event: 'Severe Thunderstorm Warning',
            severity: 'Severe',
            expiresIn: const Duration(hours: 1)),
        _makeAlert(
            id: 'e1',
            event: 'Tornado Warning',
            severity: 'Extreme',
            expiresIn: const Duration(minutes: 25)),
        _makeAlert(
            id: 'min1',
            event: 'Minor Advisory',
            severity: 'Minor',
            expiresIn: const Duration(minutes: 10)),
      ];

      final sorted = sortAlertsByPriority(alerts);
      expect(sorted.map((a) => a.id).toList(),
          ['e1', 'e2', 's1', 'm1', 'min1', 'u1']);
    });

    test('formatExpirationCountdown formats relative durations cleanly', () {
      final now = DateTime.utc(2026, 6, 1, 12, 0, 0);
      expect(
          formatExpirationCountdown(now.subtract(const Duration(minutes: 1)),
              now: now),
          'Expired');
      expect(
          formatExpirationCountdown(now.add(const Duration(seconds: 30)),
              now: now),
          'Expires <1m');
      expect(
          formatExpirationCountdown(now.add(const Duration(minutes: 28)),
              now: now),
          'Expires in 28m');
      expect(
          formatExpirationCountdown(
              now.add(const Duration(hours: 1, minutes: 15)),
              now: now),
          'Expires in 1h 15m');
      expect(
          formatExpirationCountdown(now.add(const Duration(hours: 2)),
              now: now),
          'Expires in 2h');
      expect(
          formatExpirationCountdown(now.add(const Duration(days: 1, hours: 3)),
              now: now),
          'Expires in 1d 3h');
    });

    test(
        'sortFacilitiesByThreat places threatened sites first by severity then alert count',
        () {
      const fNominal = Facility(
          id: 'f-nom',
          name: 'Alpha Nominal',
          lat: 33.0,
          lon: -80.0,
          state: 'SC');
      const fSevereOne = Facility(
          id: 'f-sev1',
          name: 'Bravo Severe',
          lat: 33.1,
          lon: -80.1,
          state: 'SC');
      const fExtremeOne = Facility(
          id: 'f-ext1',
          name: 'Charlie Extreme 1',
          lat: 33.2,
          lon: -80.2,
          state: 'SC');
      const fExtremeTwo = Facility(
          id: 'f-ext2',
          name: 'Delta Extreme 2',
          lat: 33.3,
          lon: -80.3,
          state: 'SC');

      final alertsByFacility = <String, List<HazardAlert>>{
        'f-sev1': [
          _makeAlert(
              id: 'a1',
              event: 'Severe T-Storm',
              severity: 'Severe',
              expiresIn: const Duration(hours: 1))
        ],
        'f-ext1': [
          _makeAlert(
              id: 'a2',
              event: 'Tornado Warning',
              severity: 'Extreme',
              expiresIn: const Duration(minutes: 30))
        ],
        'f-ext2': [
          _makeAlert(
              id: 'a3',
              event: 'Tornado Warning',
              severity: 'Extreme',
              expiresIn: const Duration(minutes: 30)),
          _makeAlert(
              id: 'a4',
              event: 'Flash Flood',
              severity: 'Severe',
              expiresIn: const Duration(minutes: 45)),
        ],
      };

      final sorted = sortFacilitiesByThreat(
          [fNominal, fSevereOne, fExtremeOne, fExtremeTwo], alertsByFacility);
      expect(sorted.map((f) => f.id).toList(),
          ['f-ext2', 'f-ext1', 'f-sev1', 'f-nom']);
    });

    test(
        'findAlertsAtPoint handles polygons, holes, and overlapping alerts in priority order',
        () {
      final polyWithHole = {
        'type': 'Polygon',
        'coordinates': [
          [
            [-82.0, 33.0],
            [-80.0, 33.0],
            [-80.0, 35.0],
            [-82.0, 35.0],
            [-82.0, 33.0],
          ],
          [
            [-81.2, 33.8],
            [-80.8, 33.8],
            [-80.8, 34.2],
            [-81.2, 34.2],
            [-81.2, 33.8],
          ],
        ],
      };

      final alertSevere = _makeAlert(
        id: 'sev',
        event: 'Severe Thunderstorm Warning',
        severity: 'Severe',
        expiresIn: const Duration(hours: 1),
        geometry: polyWithHole,
      );
      final alertExtreme = _makeAlert(
        id: 'ext',
        event: 'Tornado Warning',
        severity: 'Extreme',
        expiresIn: const Duration(minutes: 20),
        geometry: _boxPolygon(
            minLon: -81.8, minLat: 33.2, maxLon: -80.2, maxLat: 34.8),
      );

      // Inside both outer rings, outside hole -> both match, Extreme first
      final both = findAlertsAtPoint(
          const LatLng(33.5, -81.5), [alertSevere, alertExtreme]);
      expect(both.map((a) => a.id).toList(), ['ext', 'sev']);

      // Inside severe's hole, still inside extreme -> only extreme matches
      final onlyExtreme = findAlertsAtPoint(
          const LatLng(34.0, -81.0), [alertSevere, alertExtreme]);
      expect(onlyExtreme.map((a) => a.id).toList(), ['ext']);

      // Outside all polygons -> empty
      final none = findAlertsAtPoint(
          const LatLng(30.0, -85.0), [alertSevere, alertExtreme]);
      expect(none, isEmpty);
    });

    test(
        'extractPolygonsForAlert parses MultiPolygon with interior holes and skips malformed tuples and degenerate rings',
        () {
      final alert = _makeAlert(
        id: 'multi-mixed',
        event: 'Severe Thunderstorm Warning',
        severity: 'Severe',
        expiresIn: const Duration(hours: 1),
        geometry: {
          'type': 'MultiPolygon',
          'coordinates': [
            // Valid polygon with one valid hole, one degenerate hole (<3 valid pts), and one non-list hole
            [
              [
                [-82.0, 33.0],
                ['bad-lon', 33.0],
                [-80.0, 33.0],
                [-80.0], // short tuple
                [-80.0, 35.0],
                [-82.0, 35.0],
              ],
              [
                [-81.2, 33.8],
                [-80.8, 33.8],
                [-80.8, 34.2],
                [-81.2, 34.2],
              ],
              [
                [-81.5, 33.5],
                ['bad', 'coord'],
                [-81.4, 33.5],
              ],
              'not-a-hole',
            ],
            // Invalid polygon entries and degenerate outer ring (<3 valid points)
            'not-a-polygon',
            [],
            ['not-a-ring'],
            [
              [
                [-83.0, 32.0],
                ['invalid', 32.0],
                [-82.5, 32.0],
              ],
            ],
            // Second valid polygon with no holes
            [
              [
                [-79.5, 32.5],
                [-79.0, 32.5],
                [-79.0, 33.0],
              ],
            ],
          ],
        },
      );

      final polygons = extractPolygonsForAlert(alert);
      expect(polygons.length, 2);

      expect(polygons[0].alert.id, 'multi-mixed');
      expect(polygons[0].outerRing, const [
        LatLng(33.0, -82.0),
        LatLng(33.0, -80.0),
        LatLng(35.0, -80.0),
        LatLng(35.0, -82.0),
      ]);
      expect(polygons[0].holes.length, 1);
      expect(polygons[0].holes.first, const [
        LatLng(33.8, -81.2),
        LatLng(33.8, -80.8),
        LatLng(34.2, -80.8),
        LatLng(34.2, -81.2),
      ]);

      expect(polygons[1].outerRing, const [
        LatLng(32.5, -79.5),
        LatLng(32.5, -79.0),
        LatLng(33.0, -79.0),
      ]);
      expect(polygons[1].holes, isEmpty);

      // Verify tap detection and bounds stay aligned with extracted polygons
      expect(
          findAlertsAtPoint(const LatLng(33.5, -81.5), [alert])
              .map((a) => a.id),
          ['multi-mixed']);
      expect(findAlertsAtPoint(const LatLng(34.0, -81.0), [alert]),
          isEmpty); // inside hole
      expect(
          findAlertsAtPoint(const LatLng(32.6, -79.1), [alert])
              .map((a) => a.id),
          ['multi-mixed']);

      final bounds = computeAlertBounds(alert, const []);
      expect(bounds, isNotNull);
      expect(bounds!.south, closeTo(32.5, 1e-6));
      expect(bounds.north, closeTo(35.0, 1e-6));
      expect(bounds.west, closeTo(-82.0, 1e-6));
      expect(bounds.east, closeTo(-79.0, 1e-6));
    });

    test(
        'extractPolygonsForAlert rejects Polygon outer rings with fewer than 3 valid points',
        () {
      final degenerateAlert = _makeAlert(
        id: 'poly-degenerate',
        event: 'Flash Flood Warning',
        severity: 'Extreme',
        expiresIn: const Duration(minutes: 30),
        geometry: {
          'type': 'Polygon',
          'coordinates': [
            [
              [-81.5, 33.5],
              [null, 33.6],
              [-81.0, 33.5],
              'not-a-point',
            ],
          ],
        },
      );

      expect(extractPolygonsForAlert(degenerateAlert), isEmpty);
    });
  });

  group('ActiveAlertsListScreen triage upgrade', () {
    setUp(() {
      DatabaseService.getFacilitiesOverride = () async => const [
            Facility(
                id: 'fac-1',
                name: 'Charleston Hub',
                lat: 32.78,
                lon: -79.93,
                state: 'SC'),
            Facility(
                id: 'fac-2',
                name: 'Summerville Depot',
                lat: 33.01,
                lon: -80.17,
                state: 'SC'),
          ];
    });

    testWidgets(
        'sorts Extreme above Severe and Moderate, shows countdowns, and filters by search/severity/source',
        (tester) async {
      final alerts = [
        _makeAlert(
          id: 'mod-usgs',
          event: 'M4.6 Earthquake Advisory',
          severity: 'Moderate',
          expiresIn: const Duration(hours: 3, minutes: 10),
          sourceFeed: 'usgs',
          areaDesc: '12 km NW of Summerville, SC',
          affectedFacilityIds: const ['fac-2'],
        ),
        _makeAlert(
          id: 'sev-nws',
          event: 'Severe Thunderstorm Warning',
          severity: 'Severe',
          expiresIn: const Duration(hours: 1, minutes: 15),
          sourceFeed: 'nws',
          affectedFacilityIds: const ['fac-1', 'fac-2'],
        ),
        _makeAlert(
          id: 'ext-later',
          event: 'Flash Flood Emergency',
          severity: 'Extreme',
          expiresIn: const Duration(minutes: 45),
          sourceFeed: 'nws',
          affectedFacilityIds: const ['fac-1'],
        ),
        _makeAlert(
          id: 'ext-soon',
          event: 'Tornado Warning',
          severity: 'Extreme',
          expiresIn: const Duration(minutes: 28),
          sourceFeed: 'nws',
          areaDesc: 'Charleston County',
          affectedFacilityIds: const ['fac-1'],
        ),
      ];

      ApiService.fetchAlertsOverride = () async => AlertFetchResult(
            alerts: alerts,
            source: AlertDataSource.live,
            failureCategory: AlertFetchFailureKind.none,
            lastSyncedAt: DateTime.now().toUtc(),
          );

      await tester.pumpWidget(
        MaterialApp(
          theme: MissionControlTheme.darkTheme,
          home: const ActiveAlertsListScreen(),
        ),
      );
      await tester.pumpAndSettle();

      // Verify severity + soonest expiration ordering by Y position
      final tornadoY = tester.getTopLeft(find.text('Tornado Warning')).dy;
      final floodY = tester.getTopLeft(find.text('Flash Flood Emergency')).dy;
      final tstormY =
          tester.getTopLeft(find.text('Severe Thunderstorm Warning')).dy;
      final quakeY =
          tester.getTopLeft(find.text('M4.6 Earthquake Advisory')).dy;

      expect(tornadoY, lessThan(floodY));
      expect(floodY, lessThan(tstormY));
      expect(tstormY, lessThan(quakeY));

      // Verify relative expiration countdowns are displayed
      expect(find.textContaining('Expires in'), findsNWidgets(4));

      // Filter by Extreme severity chip
      await tester.tap(find.byKey(const Key('alert_chip_severity_extreme')));
      await tester.pumpAndSettle();
      expect(find.text('Tornado Warning'), findsOneWidget);
      expect(find.text('Flash Flood Emergency'), findsOneWidget);
      expect(find.text('Severe Thunderstorm Warning'), findsNothing);
      expect(find.text('M4.6 Earthquake Advisory'), findsNothing);

      // Reset via All chip
      await tester.tap(find.byKey(const Key('alert_chip_all')));
      await tester.pumpAndSettle();
      expect(find.text('M4.6 Earthquake Advisory'), findsOneWidget);

      // Filter by USGS source chip
      await tester.tap(find.byKey(const Key('alert_chip_source_usgs')));
      await tester.pumpAndSettle();
      expect(find.text('M4.6 Earthquake Advisory'), findsOneWidget);
      expect(find.text('Tornado Warning'), findsNothing);

      // Reset and filter by search query
      await tester.tap(find.byKey(const Key('alert_chip_all')));
      await tester.pumpAndSettle();
      await tester.enterText(
          find.byKey(const Key('alerts_search_field')), 'Charleston');
      await tester.pumpAndSettle();
      expect(find.text('Tornado Warning'), findsOneWidget);
      expect(find.text('M4.6 Earthquake Advisory'), findsNothing);
    });

    testWidgets(
        'supports pull-to-refresh on both populated alerts list and empty All Clear state',
        (tester) async {
      int fetchCount = 0;
      ApiService.fetchAlertsOverride = () async {
        fetchCount++;
        return AlertFetchResult(
          alerts: fetchCount == 1
              ? const []
              : [
                  _makeAlert(
                    id: 'refreshed-1',
                    event: 'Tornado Warning',
                    severity: 'Extreme',
                    expiresIn: const Duration(minutes: 30),
                  ),
                ],
          source: AlertDataSource.live,
          failureCategory: AlertFetchFailureKind.none,
          lastSyncedAt: DateTime.now().toUtc(),
        );
      };

      await tester.pumpWidget(
        MaterialApp(
          theme: MissionControlTheme.darkTheme,
          home: const ActiveAlertsListScreen(),
        ),
      );
      await tester.pumpAndSettle();

      expect(fetchCount, 1);
      expect(find.text('All Clear'), findsOneWidget);
      expect(find.byType(RefreshIndicator), findsOneWidget);

      // Pull to refresh on empty state -> loads new alert
      await tester.fling(find.text('All Clear'), const Offset(0, 300), 1000);
      await tester.pumpAndSettle();

      expect(fetchCount, 2);
      expect(find.text('Tornado Warning'), findsOneWidget);
      expect(find.byType(RefreshIndicator), findsOneWidget);

      // Pull to refresh on populated alerts list -> triggers another refresh
      await tester.fling(
          find.text('Tornado Warning'), const Offset(0, 300), 1000);
      await tester.pumpAndSettle();

      expect(fetchCount, 3);
    });
  });

  group('FacilityListScreen triage upgrade', () {
    testWidgets(
        'sorts threatened first, filters with Threatened Only, and opens scrollable sheet for nominal & multi-alert sites with zero overflow',
        (tester) async {
      SharedPreferences.setMockInitialValues({});
      tester.view.physicalSize = const Size(360, 640);
      tester.view.devicePixelRatio = 1.0;
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);

      const nominalSite = Facility(
          id: 'fac-nom',
          name: 'Alpha Nominal Site',
          lat: 33.1,
          lon: -80.1,
          state: 'SC',
          county: 'Lexington');
      const threatenedSite = Facility(
          id: 'fac-hot',
          name: 'Zulu Multi-Threat Site',
          lat: 32.8,
          lon: -79.9,
          state: 'SC',
          county: 'Charleston');

      DatabaseService.getFacilitiesOverride =
          () async => const [nominalSite, threatenedSite];
      ApiService.fetchAlertsOverride = () async => AlertFetchResult(
            alerts: [
              _makeAlert(
                  id: 'a1',
                  event: 'Tornado Warning',
                  severity: 'Extreme',
                  expiresIn: const Duration(minutes: 20),
                  affectedFacilityIds: const ['fac-hot']),
              _makeAlert(
                  id: 'a2',
                  event: 'Flash Flood Emergency',
                  severity: 'Extreme',
                  expiresIn: const Duration(minutes: 40),
                  affectedFacilityIds: const ['fac-hot']),
              _makeAlert(
                  id: 'a3',
                  event: 'Severe Thunderstorm Warning',
                  severity: 'Severe',
                  expiresIn: const Duration(hours: 1),
                  affectedFacilityIds: const ['fac-hot']),
              _makeAlert(
                  id: 'a4',
                  event: 'Wind Advisory',
                  severity: 'Moderate',
                  expiresIn: const Duration(hours: 2),
                  affectedFacilityIds: const ['fac-hot']),
            ],
            source: AlertDataSource.live,
            failureCategory: AlertFetchFailureKind.none,
            lastSyncedAt: DateTime.now().toUtc(),
          );

      Facility? mappedFacility;
      await tester.pumpWidget(
        MaterialApp(
          theme: MissionControlTheme.darkTheme,
          home: FacilityListScreen(
            onViewFacilityOnMap: (f) => mappedFacility = f,
          ),
        ),
      );
      await tester.pumpAndSettle();

      // Threatened site appears above alphabetically earlier nominal site
      final hotY = tester.getTopLeft(find.text('Zulu Multi-Threat Site')).dy;
      final nomY = tester.getTopLeft(find.text('Alpha Nominal Site')).dy;
      expect(hotY, lessThan(nomY));

      // Tap nominal site -> opens shared sheet with NOMINAL badge and View on Map
      await tester.tap(find.text('Alpha Nominal Site'));
      await tester.pumpAndSettle();
      expect(find.text('NOMINAL'), findsOneWidget);
      expect(
          find.byKey(const Key('facility_sheet_view_on_map')), findsOneWidget);
      await tester.tap(find.byKey(const Key('facility_sheet_view_on_map')));
      await tester.pumpAndSettle();
      expect(mappedFacility?.id, 'fac-nom');

      // Activate Threatened Only chip -> nominal site hidden
      await tester
          .tap(find.byKey(const Key('facility_filter_threatened_only')));
      await tester.pumpAndSettle();
      expect(find.text('Zulu Multi-Threat Site'), findsOneWidget);
      expect(find.text('Alpha Nominal Site'), findsNothing);

      // Tap multi-alert site (4 alerts) -> scrollable sheet renders all alerts with zero overflow
      await tester.tap(find.text('Zulu Multi-Threat Site'));
      await tester.pumpAndSettle();
      expect(tester.takeException(), isNull);
      expect(find.text('THREAT DETECTED'), findsOneWidget);
      expect(find.text('Active Threats (4)'), findsOneWidget);
      expect(find.byKey(const Key('facility_sheet_alerts_scroll')),
          findsOneWidget);

      // Scroll to secondary alert and open its AlertDetailScreen
      final secondaryAlert = find.text('Wind Advisory');
      await tester.ensureVisible(secondaryAlert);
      await tester.pumpAndSettle();
      await tester.tap(secondaryAlert);
      await tester.pumpAndSettle();
      expect(find.byType(AlertDetailScreen), findsOneWidget);
      expect(find.text('Wind Advisory'), findsWidgets);
    });

    testWidgets(
        'supports pull-to-refresh on populated and empty states and clears search via suffix icon and empty-state buttons',
        (tester) async {
      SharedPreferences.setMockInitialValues({});

      const facAlpha = Facility(
          id: 'f-alpha',
          name: 'Alpha Station',
          lat: 33.1,
          lon: -80.1,
          state: 'SC',
          county: 'Lexington');
      const facBravo = Facility(
          id: 'f-bravo',
          name: 'Bravo Depot',
          lat: 32.8,
          lon: -79.9,
          state: 'SC',
          county: 'Charleston');

      int alertFetchCount = 0;
      bool returnFacilities = false;

      DatabaseService.getFacilitiesOverride = () async =>
          returnFacilities ? const [facAlpha, facBravo] : const <Facility>[];
      ApiService.fetchAlertsOverride = () async {
        alertFetchCount++;
        return AlertFetchResult(
          alerts: const [],
          source: AlertDataSource.live,
          failureCategory: AlertFetchFailureKind.none,
          lastSyncedAt: DateTime.now().toUtc(),
        );
      };

      await tester.pumpWidget(
        MaterialApp(
          theme: MissionControlTheme.darkTheme,
          home: const FacilityListScreen(),
        ),
      );
      await tester.pumpAndSettle();

      // Empty facilities state supports pull-to-refresh
      expect(find.text('No Facilities Cached'), findsOneWidget);
      expect(alertFetchCount, 1);

      returnFacilities = true;
      await tester.fling(
          find.text('No Facilities Cached'), const Offset(0, 300), 1000);
      await tester.pumpAndSettle();

      expect(alertFetchCount, 2);
      expect(find.text('Alpha Station'), findsOneWidget);
      expect(find.text('Bravo Depot'), findsOneWidget);

      // Pull-to-refresh on populated facility list
      await tester.fling(
          find.text('Alpha Station'), const Offset(0, 300), 1000);
      await tester.pumpAndSettle();
      expect(alertFetchCount, 3);

      // Search clear suffixIcon appears on text entry and resets controller & list
      expect(
          find.byKey(const Key('facility_search_clear_button')), findsNothing);
      await tester.enterText(
          find.byKey(const Key('facility_search_field')), 'Bravo');
      await tester.pumpAndSettle();
      expect(find.byKey(const Key('facility_search_clear_button')),
          findsOneWidget);
      expect(find.text('Bravo Depot'), findsOneWidget);
      expect(find.text('Alpha Station'), findsNothing);

      await tester.tap(find.byKey(const Key('facility_search_clear_button')));
      await tester.pumpAndSettle();
      expect(
          find.byKey(const Key('facility_search_clear_button')), findsNothing);
      expect(find.text('Alpha Station'), findsOneWidget);
      expect(find.text('Bravo Depot'), findsOneWidget);
      final searchFieldAfterIconClear = tester
          .widget<TextField>(find.byKey(const Key('facility_search_field')));
      expect(searchFieldAfterIconClear.controller?.text, isEmpty);

      // Zero-match search shows Clear Search button and resets query + controller
      await tester.enterText(
          find.byKey(const Key('facility_search_field')), 'Nonexistent');
      await tester.pumpAndSettle();
      expect(find.text('No matching facilities found.'), findsOneWidget);
      expect(find.byKey(const Key('facility_empty_clear_search_button')),
          findsOneWidget);

      await tester
          .tap(find.byKey(const Key('facility_empty_clear_search_button')));
      await tester.pumpAndSettle();
      expect(find.text('Alpha Station'), findsOneWidget);
      expect(find.text('Bravo Depot'), findsOneWidget);
      expect(searchFieldAfterIconClear.controller?.text, isEmpty);

      // Combined Threatened Only + search empty state -> Show All Facilities clears both cleanly
      await tester
          .tap(find.byKey(const Key('facility_filter_threatened_only')));
      await tester.pumpAndSettle();
      await tester.enterText(
          find.byKey(const Key('facility_search_field')), 'Alpha');
      await tester.pumpAndSettle();
      expect(find.text('No threatened facilities match your filter.'),
          findsOneWidget);
      expect(find.byKey(const Key('facility_empty_clear_search_button')),
          findsOneWidget);
      expect(find.byKey(const Key('facility_empty_show_all_button')),
          findsOneWidget);

      await tester.tap(find.byKey(const Key('facility_empty_show_all_button')));
      await tester.pumpAndSettle();
      expect(find.text('Alpha Station'), findsOneWidget);
      expect(find.text('Bravo Depot'), findsOneWidget);
      expect(searchFieldAfterIconClear.controller?.text, isEmpty);
    });
  });

  group('MapScreen triage upgrade', () {
    testWidgets(
        'shows Re-center button after pan and restores fleet framing on tap',
        (tester) async {
      SharedPreferences.setMockInitialValues({});
      final controller = MapController();

      DatabaseService.getFacilitiesOverride = () async => const [
            Facility(
                id: 'f1',
                name: 'North Hub',
                lat: 34.0,
                lon: -81.0,
                state: 'SC'),
            Facility(
                id: 'f2',
                name: 'South Hub',
                lat: 32.8,
                lon: -79.9,
                state: 'SC'),
          ];
      ApiService.fetchAlertsOverride = () async => AlertFetchResult(
            alerts: const [],
            source: AlertDataSource.live,
            failureCategory: AlertFetchFailureKind.none,
            lastSyncedAt: DateTime.now().toUtc(),
          );

      await tester.pumpWidget(
        MaterialApp(
          theme: MissionControlTheme.darkTheme,
          home: MapScreen(
            mapController: controller,
            tileProvider: _MemoryTileProvider(),
          ),
        ),
      );
      await tester.pumpAndSettle();

      // Re-center hidden initially
      expect(find.byKey(const Key('map_recenter_button')), findsNothing);
      final initialCenter = controller.camera.center;

      // Drag the map to pan away
      await tester.drag(find.byType(FlutterMap), const Offset(120, 80));
      await tester.pumpAndSettle();

      expect(find.byKey(const Key('map_recenter_button')), findsOneWidget);
      expect(controller.camera.center.latitude,
          isNot(closeTo(initialCenter.latitude, 0.01)));

      // Tap Re-center -> hides button and frames facilities again
      await tester.tap(find.byKey(const Key('map_recenter_button')));
      await tester.pumpAndSettle();

      expect(find.byKey(const Key('map_recenter_button')), findsNothing);
      expect(controller.camera.center.latitude,
          closeTo(initialCenter.latitude, 0.05));
      expect(controller.camera.center.longitude,
          closeTo(initialCenter.longitude, 0.05));
    });

    testWidgets(
        'opens scrollable facility sheet with zero overflow on 360x640 viewport and opens polygon picker on overlapping polygons',
        (tester) async {
      SharedPreferences.setMockInitialValues({});
      tester.view.physicalSize = const Size(360, 640);
      tester.view.devicePixelRatio = 1.0;
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);

      final controller = MapController();
      final poly =
          _boxPolygon(minLon: -82.0, minLat: 33.0, maxLon: -80.0, maxLat: 35.0);

      DatabaseService.getFacilitiesOverride = () async => const [
            Facility(
                id: 'f1',
                name: 'Central Command',
                lat: 34.0,
                lon: -81.0,
                state: 'SC'),
          ];
      ApiService.fetchAlertsOverride = () async => AlertFetchResult(
            alerts: [
              _makeAlert(
                  id: 'a1',
                  event: 'Tornado Warning',
                  severity: 'Extreme',
                  expiresIn: const Duration(minutes: 15),
                  affectedFacilityIds: const ['f1'],
                  geometry: poly),
              _makeAlert(
                  id: 'a2',
                  event: 'Flash Flood Emergency',
                  severity: 'Extreme',
                  expiresIn: const Duration(minutes: 30),
                  affectedFacilityIds: const ['f1'],
                  geometry: poly),
              _makeAlert(
                  id: 'a3',
                  event: 'Severe Thunderstorm Warning',
                  severity: 'Severe',
                  expiresIn: const Duration(hours: 1),
                  affectedFacilityIds: const ['f1']),
              _makeAlert(
                  id: 'a4',
                  event: 'High Wind Warning',
                  severity: 'Moderate',
                  expiresIn: const Duration(hours: 2),
                  affectedFacilityIds: const ['f1']),
            ],
            source: AlertDataSource.live,
            failureCategory: AlertFetchFailureKind.none,
            lastSyncedAt: DateTime.now().toUtc(),
          );

      await tester.pumpWidget(
        MaterialApp(
          theme: MissionControlTheme.darkTheme,
          home: MapScreen(
            mapController: controller,
            tileProvider: _MemoryTileProvider(),
          ),
        ),
      );
      await tester.pumpAndSettle();

      // Tap facility marker -> opens scrollable sheet with 4 alerts and zero overflow
      await tester.tap(find.byIcon(Icons.warning_amber_rounded));
      await tester.pumpAndSettle();
      expect(tester.takeException(), isNull);
      expect(find.text('Active Threats (4)'), findsOneWidget);
      expect(find.byKey(const Key('facility_sheet_alerts_scroll')),
          findsOneWidget);

      // Dismiss bottom sheet
      Navigator.of(tester.element(find.text('Active Threats (4)'))).pop();
      await tester.pumpAndSettle();

      // Tap inside overlapping hazard polygons (offset slightly from center marker)
      final mapCenter = tester.getCenter(find.byType(FlutterMap));
      await tester.tapAt(mapCenter + const Offset(60, 60));
      await tester.pump(const Duration(milliseconds: 400));
      await tester.pumpAndSettle();

      expect(find.text('Overlapping Hazard Alerts (2)'), findsOneWidget);
      await tester.tap(find.text('Flash Flood Emergency'));
      await tester.pumpAndSettle();
      expect(find.byType(AlertDetailScreen), findsOneWidget);
      expect(find.text('Flash Flood Emergency'), findsWidgets);
    });

    testWidgets(
        'shows compact basemap error notice on tile load failure and hides it after Retry or refresh recovery',
        (tester) async {
      SharedPreferences.setMockInitialValues({});
      final controller = MapController();
      final tileProvider = _SwitchableTileProvider(shouldFail: true);

      DatabaseService.getFacilitiesOverride = () async => const [
            Facility(
                id: 'f1',
                name: 'Central Command',
                lat: 34.0,
                lon: -81.0,
                state: 'SC'),
          ];
      ApiService.fetchAlertsOverride = () async => AlertFetchResult(
            alerts: const [],
            source: AlertDataSource.live,
            failureCategory: AlertFetchFailureKind.none,
            lastSyncedAt: DateTime.now().toUtc(),
          );

      await tester.pumpWidget(
        MaterialApp(
          theme: MissionControlTheme.darkTheme,
          home: MapScreen(
            mapController: controller,
            tileProvider: tileProvider,
          ),
        ),
      );
      await tester.pump();
      await tester.pump(const Duration(milliseconds: 200));
      await tester.pumpAndSettle();

      // Notice appears below top status bar while facility marker remains visible
      expect(find.byKey(const Key('map_basemap_error_notice')), findsOneWidget);
      expect(find.text('Basemap tiles unavailable'), findsOneWidget);
      expect(find.byKey(const Key('map_basemap_retry_button')), findsOneWidget);
      expect(find.byIcon(Icons.business), findsOneWidget);

      final requestsBeforeRetry = tileProvider.requestCount;
      expect(requestsBeforeRetry, greaterThan(0));

      // Switch tile provider to healthy and tap Retry -> reloads TileLayer and hides notice
      tileProvider.shouldFail = false;
      await tester.tap(find.byKey(const Key('map_basemap_retry_button')));
      await tester.pump();
      await tester.pump(const Duration(milliseconds: 200));
      await tester.pumpAndSettle();

      expect(tileProvider.requestCount, greaterThan(requestsBeforeRetry));
      expect(find.byKey(const Key('map_basemap_error_notice')), findsNothing);

      // Simulate another tile failure after panning, then verify AppBar refresh clears it on recovery
      tileProvider.shouldFail = true;
      await tester.drag(find.byType(FlutterMap), const Offset(100, 60));
      await tester.pump();
      await tester.pump(const Duration(milliseconds: 200));
      await tester.pumpAndSettle();
      expect(find.byKey(const Key('map_basemap_error_notice')), findsOneWidget);

      tileProvider.shouldFail = false;
      await tester.tap(find.byTooltip('Refresh Hazard Feeds'));
      await tester.pump();
      await tester.pump(const Duration(milliseconds: 200));
      await tester.pumpAndSettle();
      expect(find.byKey(const Key('map_basemap_error_notice')), findsNothing);
    });

    test('TileErrorTracker enforces 3-in-4000ms threshold and clean recovery',
        () {
      var now = DateTime.utc(2026, 1, 1, 12, 0, 0);
      final tracker = TileErrorTracker(now: () => now);

      // Two failures stay below threshold
      expect(tracker.recordError(), isFalse);
      now = now.add(const Duration(milliseconds: 1000));
      expect(tracker.recordError(), isFalse);
      expect(tracker.isDegraded, isFalse);

      // Advancing past 4000ms prunes the first failure so a 3rd failure does not trigger
      now = now.add(const Duration(milliseconds: 3500));
      expect(tracker.recordError(), isFalse);
      expect(tracker.isDegraded, isFalse);

      // Two more failures within 4000ms of the previous one reach threshold (3)
      now = now.add(const Duration(milliseconds: 500));
      expect(tracker.recordError(), isTrue);
      expect(tracker.isDegraded, isTrue);

      // Clean loads while recent errors remain in the 4000ms window do not clear degraded state
      now = now.add(const Duration(milliseconds: 1000));
      expect(tracker.recordCleanLoad(), isFalse);
      expect(tracker.recordCleanLoad(), isFalse);
      expect(tracker.recordCleanLoad(), isFalse);
      expect(tracker.isDegraded, isTrue);

      // Once the 4000ms window expires, sustained clean loads (3) clear degraded state
      now = now.add(const Duration(milliseconds: 3500));
      expect(tracker.recordCleanLoad(), isFalse);
      expect(tracker.recordCleanLoad(), isFalse);
      expect(tracker.recordCleanLoad(), isTrue);
      expect(tracker.isDegraded, isFalse);

      // Re-trigger and verify reset clears state immediately
      expect(tracker.recordError(), isFalse);
      expect(tracker.recordError(), isFalse);
      expect(tracker.recordError(), isTrue);
      expect(tracker.isDegraded, isTrue);
      tracker.reset();
      expect(tracker.isDegraded, isFalse);
      expect(tracker.recentErrorCount, 0);
    });

    testWidgets(
        'configures per-layer maxNativeZoom across Dark Canvas, Street, and Satellite/Topo',
        (tester) async {
      tester.view
        ..physicalSize = const Size(412, 915)
        ..devicePixelRatio = 1;
      addTearDown(tester.view.reset);
      SharedPreferences.setMockInitialValues({});
      final controller = MapController();

      DatabaseService.getFacilitiesOverride = () async => const [
            Facility(
                id: 'f1',
                name: 'Central Command',
                lat: 34.0,
                lon: -81.0,
                state: 'SC'),
          ];
      ApiService.fetchAlertsOverride = () async => AlertFetchResult(
            alerts: const [],
            source: AlertDataSource.live,
            failureCategory: AlertFetchFailureKind.none,
            lastSyncedAt: DateTime.now().toUtc(),
          );

      await tester.pumpWidget(
        MaterialApp(
          theme: MissionControlTheme.darkTheme,
          home: MapScreen(
            mapController: controller,
            tileProvider: _MemoryTileProvider(),
          ),
        ),
      );
      await tester.pump();
      await tester.pump(const Duration(milliseconds: 200));
      await tester.pumpAndSettle();

      // Dark Canvas: Base + Reference both capped at maxNativeZoom 16
      final darkLayers =
          tester.widgetList<TileLayer>(find.byType(TileLayer)).toList();
      expect(darkLayers, hasLength(2));
      expect(darkLayers[0].urlTemplate, contains('World_Dark_Gray_Base'));
      expect(darkLayers[0].maxNativeZoom, 16);
      expect(darkLayers[1].urlTemplate, contains('World_Dark_Gray_Reference'));
      expect(darkLayers[1].maxNativeZoom, 16);

      // Switch to Street: maxNativeZoom 18
      await tester.tap(find.byKey(const Key('map_layers_button')));
      await tester.pumpAndSettle();
      await tester.ensureVisible(find.byKey(const Key('basemap_street')));
      await tester.tap(find.byKey(const Key('basemap_street')));
      await tester.pumpAndSettle();

      final streetLayers =
          tester.widgetList<TileLayer>(find.byType(TileLayer)).toList();
      expect(streetLayers, hasLength(1));
      expect(streetLayers[0].urlTemplate, contains('World_Street_Map'));
      expect(streetLayers[0].maxNativeZoom, 18);

      // Switch to Satellite/Topo: Imagery + Boundaries both maxNativeZoom 18
      await tester
          .ensureVisible(find.byKey(const Key('basemap_satellite_topo')));
      await tester.tap(find.byKey(const Key('basemap_satellite_topo')));
      await tester.pumpAndSettle();

      final satLayers =
          tester.widgetList<TileLayer>(find.byType(TileLayer)).toList();
      expect(satLayers, hasLength(2));
      expect(satLayers[0].urlTemplate, contains('World_Imagery'));
      expect(satLayers[0].maxNativeZoom, 18);
      expect(satLayers[1].urlTemplate, contains('World_Boundaries_and_Places'));
      expect(satLayers[1].maxNativeZoom, 18);
    });

    testWidgets(
        'debounces transient tile failures below threshold and auto-recovers after sustained clean loads',
        (tester) async {
      SharedPreferences.setMockInitialValues({});
      final controller = MapController();
      var fakeNow = DateTime.utc(2026, 1, 1, 12, 0, 0);
      final tileProvider = _SwitchableTileProvider(
        shouldFail: false,
        remainingFailures: 2,
      );

      DatabaseService.getFacilitiesOverride = () async => const [
            Facility(
                id: 'f1',
                name: 'Central Command',
                lat: 34.0,
                lon: -81.0,
                state: 'SC'),
          ];
      ApiService.fetchAlertsOverride = () async => AlertFetchResult(
            alerts: const [],
            source: AlertDataSource.live,
            failureCategory: AlertFetchFailureKind.none,
            lastSyncedAt: DateTime.now().toUtc(),
          );

      await tester.pumpWidget(
        MaterialApp(
          theme: MissionControlTheme.darkTheme,
          home: MapScreen(
            mapController: controller,
            tileProvider: tileProvider,
            tileErrorClock: () => fakeNow,
          ),
        ),
      );
      await tester.pump();
      await tester.pump(const Duration(milliseconds: 200));
      await tester.pumpAndSettle();

      // Only 2 failures occurred (< 3 threshold), so banner stays hidden
      expect(tileProvider.remainingFailures, 0);
      expect(find.byKey(const Key('map_basemap_error_notice')), findsNothing);

      // Trigger sustained failures (>= 3 within 4000ms) -> banner appears
      tileProvider.shouldFail = true;
      await tester.drag(find.byType(FlutterMap), const Offset(120, 80));
      await tester.pump();
      await tester.pump(const Duration(milliseconds: 200));
      await tester.pumpAndSettle();
      expect(find.byKey(const Key('map_basemap_error_notice')), findsOneWidget);

      // While still inside the 4000ms error window, clean tile loads do not hide the banner
      fakeNow = fakeNow.add(const Duration(milliseconds: 1000));
      tileProvider.shouldFail = false;
      controller.move(const LatLng(35.0, -80.0), 11.0);
      await tester.pump();
      await tester.pump(const Duration(milliseconds: 250));
      await tester.pumpAndSettle();
      expect(find.byKey(const Key('map_basemap_error_notice')), findsOneWidget);

      // Once the 4000ms window expires, sustained clean tile loads auto-clear the banner
      fakeNow = fakeNow.add(const Duration(milliseconds: 4500));
      controller.move(const LatLng(36.0, -79.0), 12.0);
      await tester.pump();
      await tester.pump(const Duration(milliseconds: 250));
      await tester.pumpAndSettle();
      expect(find.byKey(const Key('map_basemap_error_notice')), findsNothing);
    });

    testWidgets(
        'clears basemap error notice on basemap ChoiceChip switch, filter Reset, and theme brightness change',
        (tester) async {
      SharedPreferences.setMockInitialValues({});
      final controller = MapController();
      final tileProvider = _SwitchableTileProvider(shouldFail: true);
      final themeModeNotifier = ValueNotifier<ThemeMode>(ThemeMode.dark);
      addTearDown(themeModeNotifier.dispose);

      DatabaseService.getFacilitiesOverride = () async => const [
            Facility(
                id: 'f1',
                name: 'Central Command',
                lat: 34.0,
                lon: -81.0,
                state: 'SC'),
          ];
      ApiService.fetchAlertsOverride = () async => AlertFetchResult(
            alerts: const [],
            source: AlertDataSource.live,
            failureCategory: AlertFetchFailureKind.none,
            lastSyncedAt: DateTime.now().toUtc(),
          );

      await tester.pumpWidget(
        ValueListenableBuilder<ThemeMode>(
          valueListenable: themeModeNotifier,
          builder: (context, mode, _) {
            return MaterialApp(
              theme: MissionControlTheme.lightTheme,
              darkTheme: MissionControlTheme.darkTheme,
              themeMode: mode,
              home: MapScreen(
                mapController: controller,
                tileProvider: tileProvider,
              ),
            );
          },
        ),
      );
      await tester.pump();
      await tester.pump(const Duration(milliseconds: 200));
      await tester.pumpAndSettle();

      // Initial Dark Canvas tiles fail -> error banner visible
      expect(find.byKey(const Key('map_basemap_error_notice')), findsOneWidget);
      final initialDarkKey =
          tester.widgetList<TileLayer>(find.byType(TileLayer)).first.key;
      expect(initialDarkKey, const ValueKey('tile_dark_base_0'));

      // 1) Switching basemap via ChoiceChip clears error and increments reload generation
      tileProvider.shouldFail = false;
      await tester.tap(find.byKey(const Key('map_layers_button')));
      await tester.pumpAndSettle();
      await tester.ensureVisible(find.byKey(const Key('basemap_street')));
      await tester.tap(find.byKey(const Key('basemap_street')));
      await tester.pump();
      await tester.pump(const Duration(milliseconds: 200));
      await tester.pumpAndSettle();

      // Close the side panel
      await tester.tap(find.byKey(const Key('map_layers_close_button')));
      await tester.pumpAndSettle();

      expect(find.byKey(const Key('map_basemap_error_notice')), findsNothing);
      final streetLayer = tester.widget<TileLayer>(find.byType(TileLayer));
      expect(streetLayer.key, const ValueKey('tile_street_1'));

      // 2) Fail Street tiles, then tap filter Reset -> reverts to Dark Canvas & clears error
      tileProvider.shouldFail = true;
      await tester.drag(find.byType(FlutterMap), const Offset(120, 80));
      await tester.pump();
      await tester.pump(const Duration(milliseconds: 200));
      await tester.pumpAndSettle();
      expect(find.byKey(const Key('map_basemap_error_notice')), findsOneWidget);

      tileProvider.shouldFail = false;
      await tester.tap(find.byKey(const Key('map_layers_button')));
      await tester.pumpAndSettle();
      await tester.tap(find.byKey(const Key('map_filters_reset_button')));
      await tester.pump();
      await tester.pump(const Duration(milliseconds: 200));
      await tester.pumpAndSettle();

      await tester.tap(find.byKey(const Key('map_layers_close_button')));
      await tester.pumpAndSettle();

      expect(find.byKey(const Key('map_basemap_error_notice')), findsNothing);
      final resetDarkLayer =
          tester.widgetList<TileLayer>(find.byType(TileLayer)).first;
      expect(resetDarkLayer.key, const ValueKey('tile_dark_base_2'));

      // 3) Fail Dark Canvas (now unpinned after Reset), then switch theme to light -> switches to Street & clears error
      tileProvider.shouldFail = true;
      await tester.drag(find.byType(FlutterMap), const Offset(-120, -80));
      await tester.pump();
      await tester.pump(const Duration(milliseconds: 200));
      await tester.pumpAndSettle();
      expect(find.byKey(const Key('map_basemap_error_notice')), findsOneWidget);

      tileProvider.shouldFail = false;
      themeModeNotifier.value = ThemeMode.light;
      await tester.pump();
      await tester.pump(const Duration(milliseconds: 200));
      await tester.pumpAndSettle();

      expect(find.byKey(const Key('map_basemap_error_notice')), findsNothing);
      final themeStreetLayer = tester.widget<TileLayer>(find.byType(TileLayer));
      expect(themeStreetLayer.key, const ValueKey('tile_street_3'));

      // Re-triggering dependencies without changing brightness keeps reload generation intact
      tester.view.physicalSize = const Size(900, 700);
      addTearDown(tester.view.resetPhysicalSize);
      await tester.pumpAndSettle();
      expect(
        tester.widget<TileLayer>(find.byType(TileLayer)).key,
        const ValueKey('tile_street_3'),
      );
    });
  });

  group('Cross-tab navigation from AlertDetailScreen to Command Map', () {
    testWidgets(
        'View on Map and impacted facility tap switch to Map tab and center camera on target',
        (tester) async {
      SharedPreferences.setMockInitialValues({});
      final controller = MapController();

      const facEast = Facility(
          id: 'f-east',
          name: 'Charleston Port',
          lat: 32.78,
          lon: -79.93,
          state: 'SC');
      const facWest = Facility(
          id: 'f-west',
          name: 'Greenville Depot',
          lat: 34.85,
          lon: -82.39,
          state: 'SC');

      final alert = _makeAlert(
        id: 'alert-west',
        event: 'Tornado Warning',
        severity: 'Extreme',
        expiresIn: const Duration(minutes: 25),
        affectedFacilityIds: const ['f-west'],
        geometry: _boxPolygon(
            minLon: -82.6, minLat: 34.7, maxLon: -82.2, maxLat: 35.0),
      );

      DatabaseService.getFacilitiesOverride =
          () async => const [facEast, facWest];
      ApiService.fetchAlertsOverride = () async => AlertFetchResult(
            alerts: [alert],
            source: AlertDataSource.live,
            failureCategory: AlertFetchFailureKind.none,
            lastSyncedAt: DateTime.now().toUtc(),
          );

      await tester.pumpWidget(
        MaterialApp(
          theme: MissionControlTheme.darkTheme,
          home: MainNavigationShell(
            mapController: controller,
            mapTileProvider: _MemoryTileProvider(),
          ),
        ),
      );
      await tester.pumpAndSettle();

      // Switch to Alerts tab
      await tester.tap(find.text('Alerts'));
      await tester.pumpAndSettle();
      expect(find.text('ACTIVE HAZARDS (1)'), findsOneWidget);

      // Open AlertDetailScreen
      await tester.tap(find.text('Tornado Warning'));
      await tester.pumpAndSettle();
      expect(find.byType(AlertDetailScreen), findsOneWidget);

      // Tap View on Map -> switches to Map tab and frames alert polygon near Greenville
      await tester.tap(find.byKey(const Key('alert_detail_view_on_map')));
      await tester.pumpAndSettle();

      expect(find.byType(AlertDetailScreen), findsNothing);
      final navRail =
          tester.widget<NavigationRail>(find.byType(NavigationRail));
      expect(navRail.selectedIndex, 0);
      expect(controller.camera.center.latitude, closeTo(34.85, 0.25));
      expect(controller.camera.center.longitude, closeTo(-82.4, 0.25));

      // Go back to Alerts -> AlertDetailScreen -> tap impacted facility tile
      await tester.tap(find.text('Alerts'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Tornado Warning'));
      await tester.pumpAndSettle();
      // Long local time zone names can wrap and push this row below the fold.
      await tester.ensureVisible(find.text('Greenville Depot'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Greenville Depot'));
      await tester.pumpAndSettle();

      expect(find.byType(AlertDetailScreen), findsNothing);
      final navRailAfterFac =
          tester.widget<NavigationRail>(find.byType(NavigationRail));
      expect(navRailAfterFac.selectedIndex, 0);
      expect(controller.camera.center.latitude, closeTo(facWest.lat, 0.05));
      expect(controller.camera.center.longitude, closeTo(facWest.lon, 0.05));

      // Turning the phone keeps the map as it was
      final map = tester.state(find.byType(MapScreen));
      final center = controller.camera.center;
      addTearDown(tester.view.reset);
      tester.view.devicePixelRatio = 1;
      tester.view.physicalSize = const Size(420, 900);
      await tester.pumpAndSettle();
      expect(find.byType(NavigationRail), findsNothing);
      expect(tester.state(find.byType(MapScreen)), same(map));
      expect(controller.camera.center.latitude, closeTo(center.latitude, 0.01));
    });
  });

  group('Responsive map controls, camera, and layout overhaul', () {
    testWidgets(
        'cold start stays in syncing state until both facilities and alerts finish loading',
        (tester) async {
      SharedPreferences.setMockInitialValues({});
      final alertsCompleter = Completer<AlertFetchResult>();

      DatabaseService.getFacilitiesOverride = () async => const [
            Facility(
                id: 'f1',
                name: 'North Hub',
                lat: 34.0,
                lon: -81.0,
                state: 'SC'),
          ];
      final store = AlertStore(fetchAlertsFn: () => alertsCompleter.future);
      addTearDown(store.dispose);

      await tester.pumpWidget(
        MaterialApp(
          theme: MissionControlTheme.darkTheme,
          home: MapScreen(
            alertStore: store,
            tileProvider: _MemoryTileProvider(),
          ),
        ),
      );
      await tester.pump();
      await tester.pump();

      // Local facilities loaded, but remote alerts are still loading -> must stay syncing
      expect(find.text('Syncing hazard telemetry...'), findsOneWidget);
      final loadingDot =
          tester.widget<Container>(find.byKey(const Key('map_status_dot')));
      expect((loadingDot.decoration as BoxDecoration).color,
          MissionControlTheme.accentBlue);

      // Now resolve remote alerts -> transitions to live nominal status
      unawaited(store.refresh());
      alertsCompleter.complete(
        AlertFetchResult(
          alerts: const [],
          source: AlertDataSource.live,
          failureCategory: AlertFetchFailureKind.none,
          lastSyncedAt: DateTime.now().toUtc(),
        ),
      );
      await tester.pumpAndSettle();

      expect(find.text('Syncing hazard telemetry...'), findsNothing);
      expect(find.text('0 active hazard alerts | 1 monitored facilities'),
          findsOneWidget);
      final liveDot =
          tester.widget<Container>(find.byKey(const Key('map_status_dot')));
      expect((liveDot.decoration as BoxDecoration).color,
          MissionControlTheme.safeGreen);
    });

    testWidgets(
        'Refresh button shows inline spinner and ignores duplicate taps while refreshing',
        (tester) async {
      SharedPreferences.setMockInitialValues({});
      var fetchCount = 0;
      Completer<AlertFetchResult>? refreshCompleter;

      DatabaseService.getFacilitiesOverride = () async => const [
            Facility(
                id: 'f1',
                name: 'North Hub',
                lat: 34.0,
                lon: -81.0,
                state: 'SC'),
          ];
      final store = AlertStore(
        fetchAlertsFn: () {
          fetchCount++;
          if (fetchCount == 1) {
            return Future.value(
              AlertFetchResult(
                alerts: const [],
                source: AlertDataSource.live,
                failureCategory: AlertFetchFailureKind.none,
                lastSyncedAt: DateTime.now().toUtc(),
              ),
            );
          }
          refreshCompleter = Completer<AlertFetchResult>();
          return refreshCompleter!.future;
        },
      );
      addTearDown(store.dispose);
      await store.refresh();

      await tester.pumpWidget(
        MaterialApp(
          theme: MissionControlTheme.darkTheme,
          home: MapScreen(
            alertStore: store,
            tileProvider: _MemoryTileProvider(),
          ),
        ),
      );
      await tester.pumpAndSettle();

      expect(find.byKey(const Key('map_refresh_spinner')), findsNothing);
      expect(fetchCount, 1);

      // Tap Refresh -> spinner appears and button becomes disabled
      await tester.tap(find.byKey(const Key('map_refresh_button')));
      await tester.pump();
      expect(find.byKey(const Key('map_refresh_spinner')), findsOneWidget);
      expect(fetchCount, 2);

      // Duplicate tap while refreshing is ignored
      final refreshBtn = tester
          .widget<IconButton>(find.byKey(const Key('map_refresh_button')));
      expect(refreshBtn.onPressed, isNull);
      await tester.tap(find.byKey(const Key('map_refresh_button')),
          warnIfMissed: false);
      await tester.pump();
      expect(fetchCount, 2);

      // Complete refresh -> spinner disappears and button re-enables
      refreshCompleter!.complete(
        AlertFetchResult(
          alerts: const [],
          source: AlertDataSource.live,
          failureCategory: AlertFetchFailureKind.none,
          lastSyncedAt: DateTime.now().toUtc(),
        ),
      );
      await tester.pumpAndSettle();
      expect(find.byKey(const Key('map_refresh_spinner')), findsNothing);
      final restoredBtn = tester
          .widget<IconButton>(find.byKey(const Key('map_refresh_button')));
      expect(restoredBtn.onPressed, isNotNull);
    });

    testWidgets(
        'compass appears on rotation and resets to 0 on tap and on Re-center',
        (tester) async {
      SharedPreferences.setMockInitialValues({});
      final controller = MapController();

      DatabaseService.getFacilitiesOverride = () async => const [
            Facility(
                id: 'f1',
                name: 'North Hub',
                lat: 34.0,
                lon: -81.0,
                state: 'SC'),
            Facility(
                id: 'f2',
                name: 'South Hub',
                lat: 32.8,
                lon: -79.9,
                state: 'SC'),
          ];
      ApiService.fetchAlertsOverride = () async => AlertFetchResult(
            alerts: const [],
            source: AlertDataSource.live,
            failureCategory: AlertFetchFailureKind.none,
            lastSyncedAt: DateTime.now().toUtc(),
          );

      await tester.pumpWidget(
        MaterialApp(
          theme: MissionControlTheme.darkTheme,
          home: MapScreen(
            mapController: controller,
            tileProvider: _MemoryTileProvider(),
          ),
        ),
      );
      await tester.pumpAndSettle();

      // Compass hidden at 0 degrees
      expect(find.byKey(const Key('map_compass_button')), findsNothing);

      // Rotate map -> compass appears
      controller.rotate(45.0);
      await tester.pumpAndSettle();
      expect(find.byKey(const Key('map_compass_button')), findsOneWidget);
      expect(controller.camera.rotation, closeTo(45.0, 0.1));

      // Tap compass -> resets rotation to 0 and hides compass
      await tester.tap(find.byKey(const Key('map_compass_button')));
      await tester.pumpAndSettle();
      expect(controller.camera.rotation, closeTo(0.0, 0.1));
      expect(find.byKey(const Key('map_compass_button')), findsNothing);

      // Pan & rotate, then tap Re-center -> also resets rotation to 0
      await tester.drag(find.byType(FlutterMap), const Offset(100, 60));
      controller.rotate(-30.0);
      await tester.pumpAndSettle();
      expect(find.byKey(const Key('map_compass_button')), findsOneWidget);
      expect(find.byKey(const Key('map_recenter_button')), findsOneWidget);

      await tester.tap(find.byKey(const Key('map_recenter_button')));
      await tester.pumpAndSettle();
      expect(controller.camera.rotation, closeTo(0.0, 0.1));
      expect(find.byKey(const Key('map_compass_button')), findsNothing);
    });

    testWidgets(
        'zoom buttons step smoothly within bounds and Layers & Filters sheet filters polygons, markers, and basemaps',
        (tester) async {
      tester.view
        ..physicalSize = const Size(412, 915)
        ..devicePixelRatio = 1;
      addTearDown(tester.view.reset);
      SharedPreferences.setMockInitialValues({});
      final controller = MapController();

      DatabaseService.getFacilitiesOverride = () async => const [
            Facility(
                id: 'f-threat',
                name: 'Threatened Site',
                lat: 34.0,
                lon: -81.0,
                state: 'SC'),
            Facility(
                id: 'f-safe',
                name: 'Safe Site',
                lat: 33.2,
                lon: -80.2,
                state: 'SC'),
          ];
      ApiService.fetchAlertsOverride = () async => AlertFetchResult(
            alerts: [
              _makeAlert(
                id: 'a-ext',
                event: 'Tornado Warning',
                severity: 'Extreme',
                expiresIn: const Duration(minutes: 30),
                affectedFacilityIds: const ['f-threat'],
                geometry: _boxPolygon(
                    minLon: -81.4, minLat: 33.8, maxLon: -80.8, maxLat: 34.2),
              ),
              _makeAlert(
                id: 'a-mod',
                event: 'Wind Advisory',
                severity: 'Moderate',
                expiresIn: const Duration(hours: 2),
                geometry: _boxPolygon(
                    minLon: -80.6, minLat: 33.0, maxLon: -80.0, maxLat: 33.4),
              ),
            ],
            source: AlertDataSource.live,
            failureCategory: AlertFetchFailureKind.none,
            lastSyncedAt: DateTime.now().toUtc(),
          );

      await tester.pumpWidget(
        MaterialApp(
          theme: MissionControlTheme.darkTheme,
          home: MapScreen(
            mapController: controller,
            tileProvider: _MemoryTileProvider(),
          ),
        ),
      );
      await tester.pumpAndSettle();

      // Zoom in & zoom out
      final startZoom = controller.camera.zoom;
      await tester.tap(find.byKey(const Key('map_zoom_in_button')));
      await tester.pumpAndSettle();
      expect(controller.camera.zoom,
          closeTo((startZoom + 1.0).clamp(3.0, 18.0), 0.05));

      await tester.tap(find.byKey(const Key('map_zoom_out_button')));
      await tester.pumpAndSettle();
      expect(controller.camera.zoom, closeTo(startZoom, 0.05));

      // Verify initial 2 polygons, 2 markers, Dark Canvas tiles
      expect(
          tester
              .widget<PolygonLayer>(find.byType(PolygonLayer))
              .polygons
              .length,
          2);
      expect(
          tester.widget<MarkerLayer>(find.byType(MarkerLayer)).markers.length,
          2);
      expect(
        tester.widgetList<TileLayer>(find.byType(TileLayer)).first.urlTemplate,
        contains('World_Dark_Gray_Base'),
      );

      // Open Layers & Filters sheet
      await tester.tap(find.byKey(const Key('map_layers_button')));
      await tester.pumpAndSettle();
      expect(find.text('Map Layers & Filters'), findsOneWidget);
      expect(find.byKey(const Key('map_color_legend')), findsOneWidget);

      // Filter out Extreme alerts -> only Moderate polygon remains
      await tester.ensureVisible(find.byKey(const Key('map_filter_extreme')));
      await tester.tap(find.byKey(const Key('map_filter_extreme')));
      await tester.pumpAndSettle();
      expect(
          tester
              .widget<PolygonLayer>(find.byType(PolygonLayer))
              .polygons
              .length,
          1);

      // Enable Threatened facilities only -> only 1 marker remains
      await tester
          .ensureVisible(find.byKey(const Key('map_filter_threatened_only')));
      await tester.tap(find.byKey(const Key('map_filter_threatened_only')));
      await tester.pumpAndSettle();
      expect(
          tester.widget<MarkerLayer>(find.byType(MarkerLayer)).markers.length,
          1);

      // Switch basemap to Street -> TileLayer updates
      await tester.ensureVisible(find.byKey(const Key('basemap_street')));
      await tester.tap(find.byKey(const Key('basemap_street')));
      await tester.pumpAndSettle();
      expect(
        tester.widgetList<TileLayer>(find.byType(TileLayer)).first.urlTemplate,
        contains('World_Street_Map'),
      );

      // Switch basemap to Satellite/Topo -> TileLayer updates
      await tester
          .ensureVisible(find.byKey(const Key('basemap_satellite_topo')));
      await tester.tap(find.byKey(const Key('basemap_satellite_topo')));
      await tester.pumpAndSettle();
      expect(
        tester.widgetList<TileLayer>(find.byType(TileLayer)).first.urlTemplate,
        contains('World_Imagery'),
      );
    });

    testWidgets(
        'focus requests render facility selection halo, emphasize alert polygon, and frame bounds below top status bar',
        (tester) async {
      SharedPreferences.setMockInitialValues({});
      final controller = MapController();
      final focusNotifier = ValueNotifier<MapFocusRequest?>(null);
      addTearDown(focusNotifier.dispose);

      const facNorth = Facility(
          id: 'f-north',
          name: 'North Depot',
          lat: 35.0,
          lon: -81.0,
          state: 'SC');
      const facSouth = Facility(
          id: 'f-south',
          name: 'South Depot',
          lat: 32.8,
          lon: -80.0,
          state: 'SC');
      final alert = _makeAlert(
        id: 'a-focus',
        event: 'Tornado Warning',
        severity: 'Extreme',
        expiresIn: const Duration(minutes: 25),
        affectedFacilityIds: const ['f-north'],
        geometry: _boxPolygon(
            minLon: -81.5, minLat: 34.5, maxLon: -80.5, maxLat: 35.2),
      );

      DatabaseService.getFacilitiesOverride =
          () async => const [facNorth, facSouth];
      ApiService.fetchAlertsOverride = () async => AlertFetchResult(
            alerts: [alert],
            source: AlertDataSource.live,
            failureCategory: AlertFetchFailureKind.none,
            lastSyncedAt: DateTime.now().toUtc(),
          );

      await tester.pumpWidget(
        MaterialApp(
          theme: MissionControlTheme.darkTheme,
          home: MapScreen(
            mapController: controller,
            tileProvider: _MemoryTileProvider(),
            focusRequestListenable: focusNotifier,
          ),
        ),
      );
      await tester.pumpAndSettle();

      // Northern facility marker must sit below the top status bar after auto-fit
      final statusBarRect =
          tester.getRect(find.byKey(const Key('map_status_bar_constraints')));
      final northScreenPt =
          controller.camera.latLngToScreenOffset(const LatLng(35.0, -81.0));
      final mapTopLeft = tester.getTopLeft(find.byType(FlutterMap));
      expect(
          mapTopLeft.dy + northScreenPt.dy, greaterThan(statusBarRect.bottom));

      // Focus facility -> selection halo renders
      focusNotifier.value = const MapFocusRequest(id: 1, facility: facNorth);
      await tester.pumpAndSettle();
      expect(find.byKey(const Key('selected_facility_halo_f-north')),
          findsOneWidget);

      // Focus alert -> polygon border is emphasized (4.0) and facility halo clears
      focusNotifier.value = MapFocusRequest(
          id: 2, alert: alert, facilities: const [facNorth, facSouth]);
      await tester.pumpAndSettle();
      expect(find.byKey(const Key('selected_facility_halo_f-north')),
          findsNothing);
      final polygons =
          tester.widget<PolygonLayer>(find.byType(PolygonLayer)).polygons;
      expect(polygons.single.borderStrokeWidth, 4.0);
    });

    testWidgets(
        'renders narrow 360dp AppBar with active siren cleanly and collapses status bar into compact pill on short landscape',
        (tester) async {
      SharedPreferences.setMockInitialValues({});
      NotificationService.instance.isSirenPlaying.value = true;
      addTearDown(
          () => NotificationService.instance.isSirenPlaying.value = false);

      DatabaseService.getFacilitiesOverride = () async => const [
            Facility(
                id: 'f1',
                name: 'Central Hub',
                lat: 33.8,
                lon: -81.1,
                state: 'SC'),
          ];
      ApiService.fetchAlertsOverride = () async => AlertFetchResult(
            alerts: const [],
            source: AlertDataSource.live,
            failureCategory: AlertFetchFailureKind.none,
            lastSyncedAt: DateTime.now().toUtc(),
          );

      // 1. Narrow 360dp portrait phone with active siren
      tester.view.physicalSize = const Size(360, 640);
      tester.view.devicePixelRatio = 1.0;
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);

      await tester.pumpWidget(
        MaterialApp(
          theme: MissionControlTheme.darkTheme,
          home: MapScreen(tileProvider: _MemoryTileProvider()),
        ),
      );
      await tester.pumpAndSettle();

      expect(tester.takeException(), isNull);
      expect(find.text('SILENCE'), findsOneWidget);
      expect(find.text('SILENCE SIREN'), findsNothing);
      expect(find.byKey(const Key('map_status_compact_pill')), findsNothing);

      // 2. Short landscape phone (640x360) -> collapses status bar into compact pill
      tester.view.physicalSize = const Size(640, 360);
      await tester.pumpAndSettle();

      expect(tester.takeException(), isNull);
      expect(find.byKey(const Key('map_status_compact_pill')), findsOneWidget);
      final pillRect =
          tester.getRect(find.byKey(const Key('map_status_compact_pill')));
      expect(pillRect.height, lessThan(44.0));
    });

    testWidgets(
        'MainNavigationShell renders NavigationRail at >= 600dp and BottomNavigationBar below 600dp',
        (tester) async {
      SharedPreferences.setMockInitialValues({});
      DatabaseService.getFacilitiesOverride = () async => const [
            Facility(
                id: 'f1',
                name: 'Central Hub',
                lat: 33.8,
                lon: -81.1,
                state: 'SC'),
          ];
      ApiService.fetchAlertsOverride = () async => AlertFetchResult(
            alerts: const [],
            source: AlertDataSource.live,
            failureCategory: AlertFetchFailureKind.none,
            lastSyncedAt: DateTime.now().toUtc(),
          );

      // Wide viewport (>= 600dp) -> NavigationRail + constrained top status bar
      tester.view.physicalSize = const Size(900, 700);
      tester.view.devicePixelRatio = 1.0;
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);

      await tester.pumpWidget(
        MaterialApp(
          theme: MissionControlTheme.darkTheme,
          home: MainNavigationShell(mapTileProvider: _MemoryTileProvider()),
        ),
      );
      await tester.pumpAndSettle();

      expect(find.byType(NavigationRail), findsOneWidget);
      expect(find.byType(BottomNavigationBar), findsNothing);
      final statusRect =
          tester.getRect(find.byKey(const Key('map_status_bar_constraints')));
      expect(statusRect.width, lessThanOrEqualTo(520.0));

      // Exact breakpoint 600dp -> still NavigationRail
      tester.view.physicalSize = const Size(600, 800);
      await tester.pumpAndSettle();
      expect(find.byType(NavigationRail), findsOneWidget);
      expect(find.byType(BottomNavigationBar), findsNothing);

      // Mobile viewport (< 600dp) -> BottomNavigationBar
      tester.view.physicalSize = const Size(390, 844);
      await tester.pumpAndSettle();
      expect(find.byType(BottomNavigationBar), findsOneWidget);
      expect(find.byType(NavigationRail), findsNothing);
    });
  });
}
