// client/test/map_screen_polygons_test.dart
// Unit and widget tests for GeoJSON Polygon, MultiPolygon, Point hazard markers,
// severity color parity, z-ordering, tap handling, and 44dp facility markers in MapScreen.

import 'dart:math' as math;
import 'dart:typed_data';

// ignore: deprecated_member_use
import 'package:flutter/material.dart';
import 'package:flutter_map/flutter_map.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:latlong2/latlong.dart';
import 'package:region_alerts_client/models/alert.dart';
import 'package:region_alerts_client/models/facility.dart';
import 'package:region_alerts_client/screens/alert_detail_screen.dart';
import 'package:region_alerts_client/screens/map_screen.dart';
import 'package:region_alerts_client/services/api_service.dart';
import 'package:region_alerts_client/services/database_service.dart';
import 'package:region_alerts_client/theme.dart';
import 'package:region_alerts_client/utils/facility_clusters.dart';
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

HazardAlert _alertWithGeometry({
  required String id,
  required String severity,
  String? event,
  String sourceFeed = 'nws',
  List<String> affectedFacilityIds = const ['fac-1'],
  Duration expiresIn = const Duration(hours: 2),
  Map<String, dynamic>? geometry,
}) {
  return HazardAlert(
    id: id,
    event: event ?? 'Hazard $id',
    severity: severity,
    effective: DateTime.now().toUtc().subtract(const Duration(hours: 1)),
    expires: DateTime.now().toUtc().add(expiresIn),
    affectedFacilityIds: affectedFacilityIds,
    sourceFeed: sourceFeed,
    geometry: geometry,
  );
}

Future<void> _pumpMap(
  WidgetTester tester,
  List<HazardAlert> alerts, {
  List<Facility>? facilities,
  MapController? mapController,
  ValueNotifier<MapFocusRequest?>? focusNotifier,
}) async {
  if (facilities != null) {
    DatabaseService.getFacilitiesOverride = () async => facilities;
  }
  ApiService.fetchAlertsOverride = () async => AlertFetchResult(
        alerts: alerts,
        source: AlertDataSource.live,
        failureCategory: AlertFetchFailureKind.none,
        lastSyncedAt: DateTime.utc(2026, 6, 1, 15, 30),
      );

  await tester.pumpWidget(
    MaterialApp(
      theme: MissionControlTheme.darkTheme,
      home: MapScreen(
        mapController: mapController,
        tileProvider: _MemoryTileProvider(),
        focusRequestListenable: focusNotifier,
      ),
    ),
  );
  await tester.pumpAndSettle();
}

Future<List<Polygon>> _pumpAndGetPolygons(
  WidgetTester tester,
  List<HazardAlert> alerts,
) async {
  await _pumpMap(tester, alerts);
  final polygonLayer = tester.widget<PolygonLayer>(find.byType(PolygonLayer));
  return polygonLayer.polygons;
}

void main() {
  setUp(() {
    SharedPreferences.setMockInitialValues({});
    DatabaseService.getFacilitiesOverride = () async => [_sampleFacility()];
  });

  tearDown(() {
    ApiService.fetchAlertsOverride = null;
    DatabaseService.getFacilitiesOverride = null;
  });

  group('Point geometry and hit-testing helpers', () {
    test(
        'extractPointForAlert parses valid Point [lon, lat] and skips malformed entries',
        () {
      final valid = _alertWithGeometry(
        id: 'eq-1',
        severity: 'Severe',
        sourceFeed: 'usgs',
        geometry: {
          'type': 'Point',
          'coordinates': [-81.25, 33.95],
        },
      );
      expect(extractPointForAlert(valid), const LatLng(33.95, -81.25));

      // Non-point, null, malformed, non-finite, and out-of-range coordinates return null
      final invalidCases = <Map<String, dynamic>?>[
        null,
        {
          'type': 'Polygon',
          'coordinates': [
            [
              [-81.5, 33.5],
              [-81.0, 33.5],
              [-81.0, 34.0],
            ],
          ],
        },
        {'type': 'Point', 'coordinates': 'not-a-list'},
        {
          'type': 'Point',
          'coordinates': [-81.25]
        },
        {
          'type': 'Point',
          'coordinates': ['bad-lon', 33.95]
        },
        {
          'type': 'Point',
          'coordinates': [-81.25, 'bad-lat']
        },
        {
          'type': 'Point',
          'coordinates': [double.nan, 33.95]
        },
        {
          'type': 'Point',
          'coordinates': [-81.25, double.infinity]
        },
        {
          'type': 'Point',
          'coordinates': [-181.0, 33.95]
        },
        {
          'type': 'Point',
          'coordinates': [-81.25, 95.0]
        },
      ];

      for (int i = 0; i < invalidCases.length; i++) {
        final bad = _alertWithGeometry(
          id: 'bad-$i',
          severity: 'Minor',
          geometry: invalidCases[i],
        );
        expect(extractPointForAlert(bad), isNull,
            reason: 'Case $i should return null');
      }
    });

    test('pointHazardIcon maps feed categories to distinct Material icons', () {
      expect(
        pointHazardIcon(_alertWithGeometry(
            id: '1',
            severity: 'Severe',
            sourceFeed: 'usgs',
            event: 'M4.5 Earthquake')),
        Icons.monitor_heart,
      );
      expect(
        pointHazardIcon(_alertWithGeometry(
            id: '2',
            severity: 'Extreme',
            sourceFeed: 'tsunami',
            event: 'Tsunami Warning')),
        Icons.tsunami,
      );
      expect(
        pointHazardIcon(_alertWithGeometry(
            id: '3',
            severity: 'Moderate',
            sourceFeed: 'nifc',
            event: 'Wildfire Incident')),
        Icons.local_fire_department,
      );
      expect(
        pointHazardIcon(_alertWithGeometry(
            id: '4',
            severity: 'Minor',
            sourceFeed: 'space',
            event: 'Geomagnetic Storm')),
        Icons.crisis_alert,
      );
      expect(
        pointHazardIcon(_alertWithGeometry(
            id: '5',
            severity: 'Minor',
            sourceFeed: 'rivers',
            event: 'River Flood Stage')),
        Icons.waves,
      );
    });

    test(
        'findAlertsAtPoint matches nearby point alerts and overlapping polygons in priority order',
        () {
      final polygonModerate = _alertWithGeometry(
        id: 'poly-mod',
        severity: 'Moderate',
        event: 'Flood Watch',
        geometry: {
          'type': 'Polygon',
          'coordinates': [
            [
              [-82.0, 33.0],
              [-80.0, 33.0],
              [-80.0, 35.0],
              [-82.0, 35.0],
            ],
          ],
        },
      );
      final pointExtreme = _alertWithGeometry(
        id: 'pt-ext',
        severity: 'Extreme',
        sourceFeed: 'tsunami',
        event: 'Tsunami Warning',
        geometry: {
          'type': 'Point',
          'coordinates': [-81.1, 33.8],
        },
      );
      final pointMinorFar = _alertWithGeometry(
        id: 'pt-far',
        severity: 'Minor',
        sourceFeed: 'usgs',
        event: 'Distant Quake',
        geometry: {
          'type': 'Point',
          'coordinates': [-85.0, 36.0],
        },
      );

      final matches = findAlertsAtPoint(
        const LatLng(33.805, -81.105),
        [polygonModerate, pointMinorFar, pointExtreme],
        pointHitRadiusMeters: 2000,
      );

      expect(matches.map((a) => a.id).toList(), ['pt-ext', 'poly-mod']);
    });
  });

  group('MapScreen GeoJSON polygon parsing, colors, and z-order', () {
    testWidgets(
        'renders single Polygon with outer ring and interior holes sorted by severity descending',
        (tester) async {
      final polygons = await _pumpAndGetPolygons(tester, [
        _alertWithGeometry(
          id: 'poly-with-holes',
          severity: 'Extreme',
          geometry: {
            'type': 'Polygon',
            'coordinates': [
              [
                [-81.5, 33.5],
                [-80.5, 33.5],
                [-80.5, 34.5],
                [-81.5, 34.5],
              ],
              [
                [-81.2, 33.8],
                [-80.8, 33.8],
                [-80.8, 34.2],
                [-81.2, 34.2],
              ],
              'not-a-hole-ring',
            ],
          },
        ),
        _alertWithGeometry(
          id: 'poly-no-holes',
          severity: 'Moderate',
          geometry: {
            'type': 'Polygon',
            'coordinates': [
              [
                [-82.0, 33.0],
                [-81.8, 33.0],
                [-81.8, 33.2],
              ],
            ],
          },
        ),
      ]);

      expect(polygons.length, 2);

      // Moderate renders underneath (index 0) and Extreme renders on top (index 1)
      final withoutHoles = polygons[0];
      expect(withoutHoles.points, const [
        LatLng(33.0, -82.0),
        LatLng(33.0, -81.8),
        LatLng(33.2, -81.8),
      ]);
      expect(withoutHoles.holePointsList, isNull);
      expect(withoutHoles.borderColor, severityColor('Moderate'));

      final withHoles = polygons[1];
      expect(withHoles.points, const [
        LatLng(33.5, -81.5),
        LatLng(33.5, -80.5),
        LatLng(34.5, -80.5),
        LatLng(34.5, -81.5),
      ]);
      expect(withHoles.holePointsList, isNotNull);
      expect(withHoles.holePointsList!.length, 1);
      expect(withHoles.holePointsList!.first, const [
        LatLng(33.8, -81.2),
        LatLng(33.8, -80.8),
        LatLng(34.2, -80.8),
        LatLng(34.2, -81.2),
      ]);
      expect(withHoles.color,
          MissionControlTheme.alertRed.withValues(alpha: 0.22));
      expect(withHoles.borderColor, MissionControlTheme.alertRed);
      expect(withHoles.borderStrokeWidth, 2.0);
    });

    testWidgets(
        'renders MultiPolygon with multiple rings and skips invalid polygon entries',
        (tester) async {
      final polygons = await _pumpAndGetPolygons(tester, [
        _alertWithGeometry(
          id: 'multi-poly',
          severity: 'Severe',
          geometry: {
            'type': 'MultiPolygon',
            'coordinates': [
              [
                [
                  [-81.6, 33.6],
                  [-81.4, 33.6],
                  [-81.4, 33.8],
                ],
                [
                  [-81.55, 33.65],
                  [-81.45, 33.65],
                  [-81.45, 33.75],
                ],
              ],
              'not-a-polygon',
              [],
              ['not-a-ring'],
              [
                [
                  [-80.6, 34.0],
                  [-80.4, 34.0],
                  [-80.4, 34.2],
                ],
              ],
            ],
          },
        ),
      ]);

      expect(polygons.length, 2);

      expect(polygons[0].points, const [
        LatLng(33.6, -81.6),
        LatLng(33.6, -81.4),
        LatLng(33.8, -81.4),
      ]);
      expect(polygons[0].holePointsList, isNotNull);
      expect(polygons[0].holePointsList!.length, 1);
      expect(polygons[0].holePointsList!.first, const [
        LatLng(33.65, -81.55),
        LatLng(33.65, -81.45),
        LatLng(33.75, -81.45),
      ]);
      expect(
          polygons[0].color, severityColor('Severe').withValues(alpha: 0.22));
      expect(polygons[0].borderColor, severityColor('Severe'));
      expect(polygons[0].borderStrokeWidth, 2.0);

      expect(polygons[1].points, const [
        LatLng(34.0, -80.6),
        LatLng(34.0, -80.4),
        LatLng(34.2, -80.4),
      ]);
      expect(polygons[1].holePointsList, isNull);
      expect(
          polygons[1].color, severityColor('Severe').withValues(alpha: 0.22));
      expect(polygons[1].borderColor, severityColor('Severe'));
      expect(polygons[1].borderStrokeWidth, 2.0);
    });

    testWidgets(
        'applies severityColor() across all 5 severity tiers and sorts Unknown first to Extreme last',
        (tester) async {
      final triangle = [
        [
          [-81.5, 33.5],
          [-81.0, 33.5],
          [-81.0, 34.0],
        ],
      ];

      final polygons = await _pumpAndGetPolygons(tester, [
        _alertWithGeometry(
          id: 'sev-extreme',
          severity: 'extreme',
          geometry: {'type': 'Polygon', 'coordinates': triangle},
        ),
        _alertWithGeometry(
          id: 'sev-moderate',
          severity: 'Moderate',
          geometry: {'type': 'Polygon', 'coordinates': triangle},
        ),
        _alertWithGeometry(
          id: 'sev-unknown',
          severity: 'Unknown',
          geometry: {'type': 'Polygon', 'coordinates': triangle},
        ),
        _alertWithGeometry(
          id: 'sev-severe',
          severity: 'SEVERE',
          geometry: {'type': 'Polygon', 'coordinates': triangle},
        ),
        _alertWithGeometry(
          id: 'sev-minor',
          severity: 'Minor',
          geometry: {'type': 'Polygon', 'coordinates': triangle},
        ),
      ]);

      expect(polygons.length, 5);

      final expectedSeverities = [
        'Unknown',
        'Minor',
        'Moderate',
        'Severe',
        'Extreme'
      ];
      for (int i = 0; i < expectedSeverities.length; i++) {
        final expectedColor = severityColor(expectedSeverities[i]);
        expect(polygons[i].borderColor, expectedColor);
        expect(polygons[i].color, expectedColor.withValues(alpha: 0.22));
        expect(polygons[i].borderStrokeWidth, 2.0);
      }
    });

    testWidgets(
        'ignores malformed coordinates and empty rings while rendering valid alerts',
        (tester) async {
      final polygons = await _pumpAndGetPolygons(tester, [
        _alertWithGeometry(
          id: 'empty-rings',
          severity: 'Extreme',
          geometry: {'type': 'Polygon', 'coordinates': []},
        ),
        _alertWithGeometry(
          id: 'non-list-outer',
          severity: 'Extreme',
          geometry: {
            'type': 'Polygon',
            'coordinates': ['bad-ring']
          },
        ),
        _alertWithGeometry(
          id: 'malformed-tuple-type',
          severity: 'Extreme',
          geometry: {
            'type': 'Polygon',
            'coordinates': [
              [
                ['not-a-num', 33.5],
                [-81.0, 33.5],
              ],
            ],
          },
        ),
        _alertWithGeometry(
          id: 'malformed-short-tuple',
          severity: 'Severe',
          geometry: {
            'type': 'MultiPolygon',
            'coordinates': [
              [
                [
                  [-81.5],
                ],
              ],
            ],
          },
        ),
        _alertWithGeometry(
          id: 'valid-after-bad',
          severity: 'Moderate',
          geometry: {
            'type': 'Polygon',
            'coordinates': [
              [
                [-81.3, 33.7],
                [-81.1, 33.7],
                [-81.1, 33.9],
              ],
            ],
          },
        ),
      ]);

      expect(polygons.length, 1);
      expect(polygons.single.points, const [
        LatLng(33.7, -81.3),
        LatLng(33.7, -81.1),
        LatLng(33.9, -81.1),
      ]);
      expect(polygons.single.borderColor, MissionControlTheme.alertYellow);
    });

    testWidgets(
        'renders remaining valid polygons in MultiPolygon when one entry has a malformed coordinate tuple',
        (tester) async {
      final polygons = await _pumpAndGetPolygons(tester, [
        _alertWithGeometry(
          id: 'multi-partial-bad-tuple',
          severity: 'Severe',
          geometry: {
            'type': 'MultiPolygon',
            'coordinates': [
              [
                [
                  ['bad-lon', 33.5],
                  [-81.0, 33.5],
                ],
              ],
              [
                [
                  [-80.8, 34.0],
                  [-80.4, 34.0],
                  [-80.4, 34.4],
                ],
              ],
            ],
          },
        ),
      ]);

      expect(polygons.length, 1);
      expect(polygons.single.points, const [
        LatLng(34.0, -80.8),
        LatLng(34.0, -80.4),
        LatLng(34.4, -80.4),
      ]);
      expect(polygons.single.holePointsList, isNull);
      expect(polygons.single.borderColor, severityColor('Severe'));
      expect(polygons.single.color,
          severityColor('Severe').withValues(alpha: 0.22));
      expect(polygons.single.borderStrokeWidth, 2.0);
    });
  });

  group(
      'MapScreen point hazard markers, layer hierarchy, and 44dp facility markers',
      () {
    testWidgets(
        'mounts PolygonLayer, point hazard MarkerLayer, and facility MarkerLayer in z-order',
        (tester) async {
      await _pumpMap(tester, [
        _alertWithGeometry(
          id: 'eq-severe',
          severity: 'Severe',
          sourceFeed: 'usgs',
          event: 'M4.8 Earthquake',
          geometry: {
            'type': 'Point',
            'coordinates': [-81.2, 33.9]
          },
        ),
        _alertWithGeometry(
          id: 'tsunami-extreme',
          severity: 'Extreme',
          sourceFeed: 'tsunami',
          event: 'Tsunami Warning',
          geometry: {
            'type': 'Point',
            'coordinates': [-80.8, 33.7]
          },
        ),
        _alertWithGeometry(
          id: 'wildfire-minor',
          severity: 'Minor',
          sourceFeed: 'nifc',
          event: 'Wildfire Incident',
          geometry: {
            'type': 'Point',
            'coordinates': [-81.4, 33.6]
          },
        ),
        _alertWithGeometry(
          id: 'bad-point',
          severity: 'Extreme',
          sourceFeed: 'usgs',
          event: 'Malformed Quake',
          geometry: {
            'type': 'Point',
            'coordinates': ['bad', 33.6]
          },
        ),
      ]);

      final flutterMap = tester.widget<FlutterMap>(find.byType(FlutterMap));
      final polygonIndex =
          flutterMap.children.indexWhere((w) => w is PolygonLayer);
      final pointLayerIndex = flutterMap.children
          .indexWhere((w) => w.key == const Key('map_point_hazard_layer'));
      final facilityLayerIndex = flutterMap.children
          .indexWhere((w) => w.key == const Key('map_facility_layer'));

      expect(polygonIndex, greaterThanOrEqualTo(0));
      expect(pointLayerIndex, greaterThan(polygonIndex));
      expect(facilityLayerIndex, greaterThan(pointLayerIndex));

      // Verify point markers are 44x44 and sorted by severityRank descending (Minor -> Severe -> Extreme)
      final pointLayer = tester
          .widget<MarkerLayer>(find.byKey(const Key('map_point_hazard_layer')));
      expect(pointLayer.markers.length, 3);
      expect(
        pointLayer.markers.map((m) => m.point).toList(),
        const [
          LatLng(33.6, -81.4), // Minor
          LatLng(33.9, -81.2), // Severe
          LatLng(33.7, -80.8), // Extreme
        ],
      );
      for (final marker in pointLayer.markers) {
        expect(marker.width, 44.0);
        expect(marker.height, 44.0);
      }

      // Verify category icons and severityColor() backgrounds render
      expect(find.byIcon(Icons.monitor_heart), findsOneWidget);
      expect(find.byIcon(Icons.tsunami), findsOneWidget);
      expect(find.byIcon(Icons.local_fire_department), findsOneWidget);

      final extremeMarkerContainer = tester.widget<Container>(
        find.descendant(
          of: find.byKey(const Key('point_hazard_marker_tsunami-extreme')),
          matching: find.byType(Container),
        ),
      );
      expect(
        (extremeMarkerContainer.decoration as BoxDecoration).color,
        severityColor('Extreme'),
      );
    });

    testWidgets('map choices survive a restart and Reset clears them',
        (tester) async {
      Future<void> openSheet() async {
        await tester.tap(find.byKey(const Key('map_layers_button')));
        await tester.pumpAndSettle();
      }

      Future<void> choose(String key) async {
        await tester.ensureVisible(find.byKey(Key(key)));
        await tester.tap(find.byKey(Key(key)));
        await tester.pumpAndSettle();
      }

      bool chip(String key) =>
          (tester.widget(find.byKey(Key(key))) as dynamic).selected as bool;
      bool threatenedOnly() => tester
          .widget<SwitchListTile>(
              find.byKey(const Key('map_filter_threatened_only')))
          .value;

      Future<void> restart() async {
        await tester.pumpWidget(const SizedBox());
        await _pumpMap(tester, const []);
        await openSheet();
      }

      await _pumpMap(tester, const []);
      await openSheet();
      await choose('basemap_street');
      await choose('map_filter_moderate_other');
      await choose('map_filter_threatened_only');

      await restart();
      expect(chip('basemap_street'), isTrue);
      expect(chip('map_filter_moderate_other'), isFalse);
      expect(chip('map_filter_extreme'), isTrue);
      expect(threatenedOnly(), isTrue);

      await choose('map_filters_reset_button');
      await restart();
      expect(chip('basemap_dark_canvas'), isTrue);
      expect(chip('map_filter_moderate_other'), isTrue);
      expect(threatenedOnly(), isFalse);
    });

    testWidgets(
        'orders nominal facility markers before threatened red markers with 44x44 hit targets',
        (tester) async {
      const threatenedAlpha = Facility(
        id: 'fac-alpha',
        name: 'Alpha Threatened Hub',
        lat: 33.85,
        lon: -81.15,
        state: 'SC',
      );
      const nominalBravo = Facility(
        id: 'fac-bravo',
        name: 'Bravo Nominal Depot',
        lat: 33.80,
        lon: -81.10,
        state: 'SC',
      );
      const nominalCharlie = Facility(
        id: 'fac-charlie',
        name: 'Charlie Nominal Station',
        lat: 33.75,
        lon: -81.20,
        state: 'SC',
      );

      await _pumpMap(
        tester,
        [
          _alertWithGeometry(
            id: 'threat-1',
            severity: 'Extreme',
            affectedFacilityIds: const ['fac-alpha'],
            geometry: {
              'type': 'Point',
              'coordinates': [-81.15, 33.85]
            },
          ),
        ],
        facilities: const [threatenedAlpha, nominalBravo, nominalCharlie],
      );

      final facilityLayer = tester
          .widget<MarkerLayer>(find.byKey(const Key('map_facility_layer')));
      expect(facilityLayer.markers.length, 3);

      // Nominal facilities (Bravo, Charlie) paint first; threatened Alpha paints last on top
      expect(
        facilityLayer.markers.map((m) => m.point).toList(),
        const [
          LatLng(33.80, -81.10),
          LatLng(33.75, -81.20),
          LatLng(33.85, -81.15),
        ],
      );
      for (final marker in facilityLayer.markers) {
        expect(marker.width, 44.0);
        expect(marker.height, 44.0);
      }
    });

    group('location groups', () {
      Facility at(String id, double lat, double lon) =>
          Facility(id: id, name: 'Site $id', lat: lat, lon: lon, state: 'SC');
      List<Marker> pins(WidgetTester tester) => tester
          .widget<MarkerLayer>(find.byKey(const Key('map_facility_layer')))
          .markers;

      test('overlapping pins join, distant ones stay apart, none are lost', () {
        final sites = [
          at('a', 33.80, -81.10),
          at('b', 33.81, -81.11),
          at('far', 40.0, -75.0),
          at('bad', double.nan, -81.1),
        ];
        final wide = clusterFacilities(sites, 7);
        expect(wide.map((c) => c.facilities.map((f) => f.id).toList()), [
          ['a', 'b'],
          ['far'],
        ]);
        expect(clusterFacilities(sites, 15).length, 3);
        expect(clusterFacilities(const [], 7), isEmpty);
      });

      test('pins join only once they overlap by about a tenth', () {
        // At zoom 10 on the equator, one pixel is this many degrees
        const px = 360 / (256 * 1024);
        List<int> sizes(List<double> pixels) => [
              for (final c in clusterFacilities([
                for (final (i, x) in pixels.indexed) at('$i', 0, x * px),
              ], 10))
                c.facilities.length
            ];
        expect(sizes([0, 44]), [1, 1], reason: 'apart');
        expect(sizes([0, 36]), [1, 1], reason: 'touching');
        expect(sizes([0, 33]), [1, 1], reason: 'barely overlapping');
        expect(sizes([0, 32]), [2]);
        expect(sizes([0, 0]), [2]);
        // The bubble of the first two is wider, and its center is at 10
        expect(sizes([0, 20, 46]), [2, 1]);
        expect(sizes([0, 20, 44]), [3]);
      });

      test('nothing left on the map overlaps by more than a tenth', () {
        final random = math.Random(7);
        final sites = [
          for (var i = 0; i < 1500; i++)
            at('$i', 33 + random.nextDouble() * 3,
                -82 + random.nextDouble() * 3),
        ];
        for (var zoom = 5.0; zoom <= 12; zoom += 0.25) {
          final groups = clusterFacilities(sites, zoom);
          final spots = [
            for (final g in groups)
              (
                const Epsg3857().latLngToOffset(g.center, zoom),
                g.isSingle ? facilityPinSize : facilityGroupSize,
              ),
          ];
          for (var i = 0; i < spots.length; i++) {
            for (var j = 0; j < i; j++) {
              final limit = (spots[i].$2 + spots[j].$2) / 2 * 0.9;
              expect((spots[i].$1 - spots[j].$1).distance,
                  greaterThan(limit - 0.01),
                  reason: 'zoom $zoom');
            }
          }
          expect(groups.expand((g) => g.facilities).toSet(), hasLength(1500));
        }
      });

      test('regroups at the nearest quarter zoom', () {
        expect(facilityClusterZoom(7.1), 7.0);
        expect(facilityClusterZoom(7.13), 7.25);
        expect(facilityClusterZoom(7.4), 7.5);
        expect(facilityClusterZoom(18), 18.0);
      });

      test('groups thousands of locations quickly and keeps every one', () {
        final sites = [
          for (var i = 0; i < 10000; i++)
            at('$i', 25 + (i % 100) * 0.2, -120 + (i ~/ 100) * 0.5),
        ];
        final watch = Stopwatch()..start();
        final groups = clusterFacilities(sites, 5);
        expect(watch.elapsedMilliseconds, lessThan(2000));
        expect(groups.length, lessThan(5000));
        expect(groups.expand((g) => g.facilities).map((f) => f.id).toSet(),
            hasLength(10000));
      });

      testWidgets('a group shows its count and separates when tapped',
          (tester) async {
        final controller = MapController();
        await _pumpMap(
          tester,
          [
            _alertWithGeometry(
              id: 'threat',
              severity: 'Extreme',
              affectedFacilityIds: const ['b'],
              geometry: null,
            ),
          ],
          mapController: controller,
          facilities: [at('a', 33.80, -81.10), at('b', 33.801, -81.101)],
        );
        controller.move(const LatLng(33.80, -81.10), 9);
        await tester.pumpAndSettle();
        expect(pins(tester), hasLength(1));
        expect(find.bySemanticsLabel('2 locations, 1 with alerts'),
            findsOneWidget);
        final before = controller.camera.zoom;

        await tester.tap(find.byKey(const Key('facility_cluster_a')));
        await tester.pumpAndSettle();
        expect(controller.camera.zoom, greaterThan(before));
        expect(pins(tester), hasLength(2));

        controller.move(const LatLng(33.80, -81.10), 9);
        await tester.pumpAndSettle();
        expect(pins(tester), hasLength(1));
      });

      testWidgets('locations at one address are listed when tapped',
          (tester) async {
        final controller = MapController();
        await _pumpMap(
          tester,
          const [],
          mapController: controller,
          facilities: [at('a', 33.80, -81.10), at('b', 33.80, -81.10)],
        );
        controller.move(const LatLng(33.80, -81.10), 18);
        await tester.pumpAndSettle();
        await tester.tap(find.byKey(const Key('facility_cluster_a')));
        await tester.pumpAndSettle();
        expect(find.text('2 locations here'), findsOneWidget);
        await tester.tap(find.text('Site b'));
        await tester.pumpAndSettle();
        expect(find.byKey(const Key('facility_sheet_codes')), findsOneWidget);
      });

      testWidgets('the selected location stays out of groups', (tester) async {
        final focus = ValueNotifier<MapFocusRequest?>(null);
        addTearDown(focus.dispose);
        final controller = MapController();
        final a = at('a', 33.80, -81.10);
        await _pumpMap(tester, const [],
            mapController: controller,
            focusNotifier: focus,
            facilities: [a, at('b', 33.80, -81.10), at('c', 33.80, -81.10)]);
        focus.value = MapFocusRequest(id: 1, facility: a);
        await tester.pumpAndSettle();
        expect(
            find.byKey(const Key('selected_facility_halo_a')), findsOneWidget);
        expect(pins(tester), hasLength(2));
      });
    });

    testWidgets(
        'tapping an isolated point hazard marker opens AlertDetailScreen',
        (tester) async {
      final controller = MapController();
      final focusNotifier = ValueNotifier<MapFocusRequest?>(null);
      addTearDown(focusNotifier.dispose);

      final quakeAlert = _alertWithGeometry(
        id: 'usgs-iso',
        severity: 'Severe',
        sourceFeed: 'usgs',
        event: 'M5.1 Earthquake',
        affectedFacilityIds: const [],
        geometry: {
          'type': 'Point',
          'coordinates': [-81.30, 33.90]
        },
      );

      await _pumpMap(
        tester,
        [quakeAlert],
        mapController: controller,
        focusNotifier: focusNotifier,
      );

      // Simulate View on Map for the Point alert -> centers at zoom 11
      focusNotifier.value = MapFocusRequest(id: 1, alert: quakeAlert);
      await tester.pumpAndSettle();
      expect(controller.camera.zoom, closeTo(11.0, 0.1));
      expect(controller.camera.center.latitude, closeTo(33.90, 0.01));
      expect(controller.camera.center.longitude, closeTo(-81.30, 0.01));

      await tester.tap(find.byKey(const Key('point_hazard_marker_usgs-iso')));
      await tester.pumpAndSettle();

      expect(find.byType(AlertDetailScreen), findsOneWidget);
      expect(find.text('M5.1 Earthquake'), findsWidgets);
    });

    testWidgets(
        'tapping a point hazard marker overlapping a polygon opens priority-sorted picker sheet',
        (tester) async {
      final controller = MapController();

      final polyAlert = _alertWithGeometry(
        id: 'poly-moderate',
        severity: 'Moderate',
        event: 'Flood Watch',
        affectedFacilityIds: const [],
        geometry: {
          'type': 'Polygon',
          'coordinates': [
            [
              [-82.0, 33.0],
              [-80.0, 33.0],
              [-80.0, 35.0],
              [-82.0, 35.0],
            ],
          ],
        },
      );
      final pointAlert = _alertWithGeometry(
        id: 'pt-extreme',
        severity: 'Extreme',
        sourceFeed: 'tsunami',
        event: 'Tsunami Warning',
        affectedFacilityIds: const [],
        geometry: {
          'type': 'Point',
          'coordinates': [-81.0, 34.0]
        },
      );

      await _pumpMap(
        tester,
        [polyAlert, pointAlert],
        mapController: controller,
      );

      await tester.tap(find.byKey(const Key('point_hazard_marker_pt-extreme')));
      await tester.pumpAndSettle();

      expect(find.text('Overlapping Hazard Alerts (2)'), findsOneWidget);
      final tsunamiTop = tester.getTopLeft(find.text('Tsunami Warning')).dy;
      final floodTop = tester.getTopLeft(find.text('Flood Watch')).dy;
      expect(tsunamiTop, lessThan(floodTop));

      await tester.tap(find.text('Tsunami Warning'));
      await tester.pumpAndSettle();
      expect(find.byType(AlertDetailScreen), findsOneWidget);
      expect(find.text('Tsunami Warning'), findsWidgets);
    });
  });

  group('MapScreen overlays and bottom sheets theme palette parity', () {
    for (final entry in <({
      String label,
      ThemeData theme,
      MissionControlPalette palette,
    })>[
      (
        label: 'lightTheme (Daylight Field)',
        theme: MissionControlTheme.lightTheme,
        palette: MissionControlPalette.light,
      ),
      (
        label: 'darkTheme',
        theme: MissionControlTheme.darkTheme,
        palette: MissionControlPalette.dark,
      ),
    ]) {
      testWidgets(
          'uses active palette for degraded status bar, auth button, and floating controls in ${entry.label}',
          (tester) async {
        final palette = entry.palette;
        final controller = MapController();

        // 1. Offline / cached degraded state (amber)
        ApiService.fetchAlertsOverride = () async => AlertFetchResult(
              alerts: const [],
              source: AlertDataSource.cachedFallback,
              failureCategory: AlertFetchFailureKind.network,
              errorMessage: 'Network unreachable — showing cached data.',
              lastSyncedAt: DateTime.utc(2026, 6, 1, 15, 30),
            );

        await tester.pumpWidget(
          MaterialApp(
            theme: entry.theme,
            home: MapScreen(
              mapController: controller,
              tileProvider: _MemoryTileProvider(),
            ),
          ),
        );
        await tester.pumpAndSettle();

        // Status bar surface, border, dot, primary status, detail text, timestamp, and Retry button
        final statusDot = tester.widget<Container>(
          find.byKey(const Key('map_status_dot')),
        );
        expect(
          (statusDot.decoration as BoxDecoration).color,
          palette.alertAmber,
        );

        final primaryStatusText = tester.widget<Text>(
          find.textContaining('Offline (Cached):'),
        );
        expect(primaryStatusText.style?.color, palette.alertAmber);

        final detailText = tester.widget<Text>(
          find.text('Network unreachable — showing cached data.'),
        );
        expect(detailText.style?.color, palette.textPrimary);

        final timestampText = tester.widget<Text>(
          find.textContaining('Last verified:'),
        );
        expect(timestampText.style?.color, palette.textSecondary);

        final statusContainer = tester.widget<Container>(
          find
              .ancestor(
                of: find.byKey(const Key('map_status_dot')),
                matching: find.byType(Container),
              )
              .first,
        );
        final statusDecoration = statusContainer.decoration as BoxDecoration;
        expect(statusDecoration.color, palette.surface.withValues(alpha: 0.94));
        expect(
          (statusDecoration.border as Border).top.color,
          palette.alertAmber.withValues(alpha: 0.75),
        );

        // Floating zoom rail & layers control button
        final zoomInIcon = tester.widget<Icon>(
          find.descendant(
            of: find.byKey(const Key('map_zoom_in_button')),
            matching: find.byType(Icon),
          ),
        );
        expect(zoomInIcon.color, palette.textPrimary);

        final zoomOutIcon = tester.widget<Icon>(
          find.descendant(
            of: find.byKey(const Key('map_zoom_out_button')),
            matching: find.byType(Icon),
          ),
        );
        expect(zoomOutIcon.color, palette.textPrimary);

        final layersButtonContainer = tester.widget<Container>(
          find
              .ancestor(
                of: find.byKey(const Key('map_layers_button')),
                matching: find.byType(Container),
              )
              .first,
        );
        final layersDecoration =
            layersButtonContainer.decoration as BoxDecoration;
        expect(
          layersDecoration.color,
          palette.surface.withValues(alpha: 0.92),
        );
        expect(
          (layersDecoration.border as Border).top.color,
          palette.borderStrong,
        );

        final layersIcon = tester.widget<Icon>(
          find.descendant(
            of: find.byKey(const Key('map_layers_button')),
            matching: find.byType(Icon),
          ),
        );
        expect(layersIcon.color, palette.textPrimary);

        // Pan map via gesture to surface the Re-center FAB and check its colors
        await tester.drag(find.byType(FlutterMap), const Offset(80, 0));
        await tester.pumpAndSettle();

        final recenterFab = tester.widget<FloatingActionButton>(
          find.byKey(const Key('map_recenter_button')),
        );
        expect(recenterFab.backgroundColor, palette.surface);
        expect(recenterFab.foregroundColor, palette.textPrimary);
        expect(
          (recenterFab.shape as RoundedRectangleBorder).side.color,
          palette.primary,
        );

        // 2. Auth error state -> Settings button uses palette.textPrimary
        ApiService.fetchAlertsOverride = () async => const AlertFetchResult(
              alerts: [],
              source: AlertDataSource.unavailable,
              failureCategory: AlertFetchFailureKind.auth,
              errorMessage: 'Authentication failed (HTTP 401).',
              statusCode: 401,
            );

        await tester.tap(find.text('Retry'));
        await tester.pumpAndSettle();

        final settingsButton = tester.widget<TextButton>(
          find.ancestor(
            of: find.text('Settings'),
            matching: find.byType(TextButton),
          ),
        );
        expect(
          settingsButton.style?.foregroundColor?.resolve(<WidgetState>{}),
          palette.textPrimary,
        );
      });

      testWidgets(
          'uses active palette for Layers & Filters bottom sheet in ${entry.label}',
          (tester) async {
        tester.view
          ..physicalSize = const Size(412, 915)
          ..devicePixelRatio = 1;
        addTearDown(tester.view.reset);
        final palette = entry.palette;

        ApiService.fetchAlertsOverride = () async => AlertFetchResult(
              alerts: const [],
              source: AlertDataSource.live,
              failureCategory: AlertFetchFailureKind.none,
              lastSyncedAt: DateTime.utc(2026, 6, 1, 15, 30),
            );

        await tester.pumpWidget(
          MaterialApp(
            theme: entry.theme,
            home: MapScreen(
              tileProvider: _MemoryTileProvider(),
            ),
          ),
        );
        await tester.pumpAndSettle();

        await tester.tap(find.byKey(const Key('map_layers_button')));
        await tester.pumpAndSettle();

        final bottomSheet =
            tester.widget<BottomSheet>(find.byType(BottomSheet));
        expect(bottomSheet.backgroundColor, palette.surface);
        expect(
          (bottomSheet.shape as RoundedRectangleBorder).side.color,
          palette.borderStrong,
        );

        expect(
          tester.widget<Text>(find.text('Map Layers & Filters')).style?.color,
          palette.textPrimary,
        );
        expect(
          tester.widget<Text>(find.text('BASEMAP')).style?.color,
          palette.textSecondary,
        );
        expect(
          tester
              .widget<Text>(find.text('HAZARD SEVERITY FILTERS'))
              .style
              ?.color,
          palette.textSecondary,
        );
        expect(
          tester.widget<Text>(find.text('COLOR LEGEND')).style?.color,
          palette.textSecondary,
        );

        final extremeChip = tester.widget<FilterChip>(
          find.byKey(const Key('map_filter_extreme')),
        );
        expect(
          extremeChip.selectedColor,
          palette.urgencyExtreme.withValues(alpha: 0.25),
        );
        expect(extremeChip.checkmarkColor, palette.urgencyExtreme);

        final severeChip = tester.widget<FilterChip>(
          find.byKey(const Key('map_filter_severe')),
        );
        expect(
          severeChip.selectedColor,
          palette.urgencyHigh.withValues(alpha: 0.25),
        );
        expect(severeChip.checkmarkColor, palette.urgencyHigh);

        final moderateChip = tester.widget<FilterChip>(
          find.byKey(const Key('map_filter_moderate_other')),
        );
        expect(
          moderateChip.selectedColor,
          palette.urgencyMedium.withValues(alpha: 0.25),
        );
        expect(moderateChip.checkmarkColor, palette.urgencyMedium);

        expect(
          tester
              .widget<Text>(find.text('Threatened facilities only'))
              .style
              ?.color,
          palette.textPrimary,
        );
        expect(
          tester
              .widget<Text>(
                  find.text('Hide nominal facilities without active alerts'))
              .style
              ?.color,
          palette.textSecondary,
        );

        for (final divider
            in tester.widgetList<Divider>(find.byType(Divider))) {
          expect(divider.color, palette.borderStrong);
        }

        // Legend labels use palette.textPrimary
        for (final label in const [
          'Extreme / Threatened',
          'Severe',
          'Moderate / Other',
          'Nominal Facility',
          'Unverified Status',
        ]) {
          final legendText = tester.widget<Text>(
            find.descendant(
              of: find.byKey(const Key('map_color_legend')),
              matching: find.text(label),
            ),
          );
          expect(legendText.style?.color, palette.textPrimary);
        }
      });

      testWidgets(
          'uses active palette for overlapping polygon alerts picker sheet in ${entry.label}',
          (tester) async {
        final palette = entry.palette;

        final polyAlert = _alertWithGeometry(
          id: 'poly-mod-theme',
          severity: 'Moderate',
          event: 'Flood Watch',
          affectedFacilityIds: const [],
          geometry: {
            'type': 'Polygon',
            'coordinates': [
              [
                [-82.0, 33.0],
                [-80.0, 33.0],
                [-80.0, 35.0],
                [-82.0, 35.0],
              ],
            ],
          },
        );
        final pointAlert = _alertWithGeometry(
          id: 'pt-ext-theme',
          severity: 'Extreme',
          sourceFeed: 'tsunami',
          event: 'Tsunami Warning',
          affectedFacilityIds: const [],
          geometry: {
            'type': 'Point',
            'coordinates': [-81.0, 34.0],
          },
        );

        ApiService.fetchAlertsOverride = () async => AlertFetchResult(
              alerts: [polyAlert, pointAlert],
              source: AlertDataSource.live,
              failureCategory: AlertFetchFailureKind.none,
              lastSyncedAt: DateTime.utc(2026, 6, 1, 15, 30),
            );

        await tester.pumpWidget(
          MaterialApp(
            theme: entry.theme,
            home: MapScreen(
              tileProvider: _MemoryTileProvider(),
            ),
          ),
        );
        await tester.pumpAndSettle();

        await tester.tap(
          find.byKey(const Key('point_hazard_marker_pt-ext-theme')),
        );
        await tester.pumpAndSettle();

        final bottomSheet =
            tester.widget<BottomSheet>(find.byType(BottomSheet));
        expect(bottomSheet.backgroundColor, palette.surface);
        expect(
          (bottomSheet.shape as RoundedRectangleBorder).side.color,
          palette.borderStrong,
        );

        expect(
          tester
              .widget<Text>(find.text('Overlapping Hazard Alerts (2)'))
              .style
              ?.color,
          palette.textPrimary,
        );
        expect(
          tester
              .widget<Text>(find.text(
                  'Select a hazard to inspect full details and guidance.'))
              .style
              ?.color,
          palette.textSecondary,
        );
        expect(
          tester.widget<Divider>(find.byType(Divider)).color,
          palette.borderStrong,
        );

        final firstTitle = tester.widget<Text>(find.text('Tsunami Warning'));
        expect(firstTitle.style?.color, palette.textPrimary);

        final firstSubtitle = tester.widget<Text>(
          find.textContaining('TSUNAMI •'),
        );
        expect(firstSubtitle.style?.color, palette.textSecondary);

        final chevrons =
            tester.widgetList<Icon>(find.byIcon(Icons.chevron_right)).toList();
        expect(chevrons.length, 2);
        for (final icon in chevrons) {
          expect(icon.color, palette.textDim);
        }
      });
    }
  });
}
