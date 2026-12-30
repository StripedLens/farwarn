// client/test/map_storms_test.dart
// Hurricanes, model tracks, all alerts in view and the radar player. The storm is Hurricane Erin on August 18, 2025.

import 'dart:convert';
import 'dart:io';

import 'package:fake_async/fake_async.dart';
import 'package:flutter/services.dart';
import 'package:flutter_map/flutter_map.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:latlong2/latlong.dart';
import 'package:material_ui/material_ui.dart';
import 'package:region_alerts_client/models/facility.dart';
import 'package:region_alerts_client/models/tropical_system.dart';
import 'package:region_alerts_client/screens/map_screen.dart';
import 'package:region_alerts_client/services/alert_store.dart';
import 'package:region_alerts_client/services/api_service.dart';
import 'package:region_alerts_client/services/database_service.dart';
import 'package:region_alerts_client/services/json_compute_workers.dart';
import 'package:region_alerts_client/services/map_layers/map_layer_controller.dart';
import 'package:region_alerts_client/services/map_layers/map_layer_models.dart';
import 'package:region_alerts_client/services/map_layers/map_layer_sources.dart';
import 'package:region_alerts_client/services/map_layers/radar_player.dart';
import 'package:region_alerts_client/services/map_layers/storm_items.dart';
import 'package:region_alerts_client/theme.dart';
import 'package:region_alerts_client/utils/geo_shapes.dart';
import 'package:region_alerts_client/widgets/map_storm_layers.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'support/fake_map_sources.dart';

String _file(String name) => File('test/fixtures/$name').readAsStringSync();
final List<dynamic> _rawStorms = jsonDecode(_file('map_storms.json')) as List;
final Map<String, dynamic> _rawModels =
    jsonDecode(_file('map_storm_models.json')) as Map<String, dynamic>;
final DateTime _erinTime = DateTime.utc(2025, 8, 18, 21);

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();
  setUp(() => SharedPreferences.setMockInitialValues({}));
  setUpAll(() async {
    final inter = FontLoader('Inter');
    for (final weight in ['Regular', 'Medium', 'SemiBold', 'Bold']) {
      inter.addFont(rootBundle.load('assets/fonts/Inter-$weight.ttf'));
    }
    await inter.load();
  });

  group('hurricanes', () {
    test('a real storm: every position is the Hurricane Center\'s', () {
      final [erin, area] = TropicalSystem.listFrom(_rawStorms);
      final raw = _rawStorms.first as Map;
      expect(erin.title, 'Hurricane Erin');
      expect(erin.isDisturbance, isFalse);
      expect([
        for (final p in erin.forecast) (p.point.latitude, p.point.longitude)
      ], [
        for (final w in raw['waypoints'] as List)
          ((w['lat'] as num).toDouble(), (w['lon'] as num).toDouble())
      ]);
      expect(erin.area.single.outerRing,
          hasLength((raw['coneGeometry']['coordinates'][0] as List).length));
      expect(erin.windFields.map((w) => w.knots), [34, 64]);
      expect(erin.pastLine.last, erin.point);
      expect(area.isDisturbance, isTrue);
      expect((area.chance2Days, area.chance7Days), (20, 50));

      final cards = forecastItems(erin);
      expect(cards, hasLength(erin.forecast.length - 1));
      expect(cards.first.facts, contains(('Top winds', '120 knots (140 mph)')));
      expect(stormItem(erin).facts, contains(('Moving', 'NW at 10 mph')));
      expect(stormItem(area).facts.first, ('Chance in 2 days', '20%'));
    });

    test('a strange storm never stops the alerts it comes with', () {
      final result = parseAlertsFetchPayload(AlertsFetchWorkRequest(
        referenceTime: fakeNow,
        responseBody: jsonEncode({
          'alerts': [
            {
              'id': 'a',
              'event': 'Tornado Warning',
              'expires': '2027-01-01T00:00:00Z'
            }
          ],
          'tropicalStorms': [
            null,
            7,
            {'id': 'x'},
            {'id': 'y', 'lat': 999, 'lon': 0},
            {
              'id': 'z',
              'lat': 20,
              'lon': -60,
              'coneGeometry': {'type': 'Polygon', 'coordinates': 'no'},
              'waypoints': [
                3,
                {'lat': null}
              ],
              'windRadii': {'a': 1},
              'pastPoints': 'x',
              'advisoryUrl': 'javascript:alert(1)',
            },
            ..._rawStorms,
          ],
        }),
      ));
      expect(result.hasParseError, isFalse);
      expect(result.alerts, hasLength(1));
      expect(result.tropicalSystems.map((s) => s.id),
          ['z', 'nhc:al052025', 'nhc:two:at:1']);
      expect(result.tropicalSystems.first.link, isNull);
      for (final odd in [null, 'x', <String, Object>{}]) {
        final r = parseAlertsFetchPayload(AlertsFetchWorkRequest(
            referenceTime: fakeNow,
            responseBody: jsonEncode({'alerts': [], 'tropicalStorms': odd})));
        expect(r.hasParseError, isFalse);
        expect(r.tropicalSystems, isEmpty);
      }
    });

    test('shapes across the date line stay in one piece', () {
      expect(geoPosition(10, 185)!.longitude, -175);
      expect(geoPosition(10, -190)!.longitude, 170);
      expect(geoPosition(10, 180)!.longitude, 180);
      final area = geoAreas({
        'type': 'Polygon',
        'coordinates': [
          [
            [175, 10],
            [185, 10],
            [185, 20],
            [175, 20],
            [175, 10]
          ],
          [
            [179, 14],
            [181, 14],
            [181, 16],
            [179, 16],
            [179, 14]
          ],
        ]
      }).single;
      expect(areaContains(area, const LatLng(12, 179)), isTrue);
      expect(areaContains(area, const LatLng(12, -177)), isTrue);
      expect(areaContains(area, const LatLng(15, -179.5)), isFalse);
      expect(areaContains(area, const LatLng(12, -170)), isFalse);
      expect(areaContains(area, const LatLng(12, 0)), isFalse);
      expect(areaContains(area, const LatLng(12, 170)), isFalse);
    });

    test('the last storms stay when the server can\'t be reached', () async {
      final storms = TropicalSystem.listFrom(_rawStorms);
      var live = true;
      var time = fakeNow;
      final store = AlertStore(
        clock: () => time,
        fetchAlertsFn: () async => AlertFetchResult(
          alerts: const [],
          source: live ? AlertDataSource.live : AlertDataSource.cachedFallback,
          failureCategory:
              live ? AlertFetchFailureKind.none : AlertFetchFailureKind.network,
          tropicalSystems: live ? storms : const [],
        ),
      );
      addTearDown(store.dispose);
      await store.refresh();
      live = false;
      time = time.add(const Duration(minutes: 5));
      await store.refresh();
      expect(store.tropicalSystems, hasLength(2));
      expect(store.tropicalSyncedAt, fakeNow);
    });
  });

  group('model tracks', () {
    void withStorm(
        void Function(FakeAsync time, MapLayerController c, List<String> asked)
            body,
        {Map<String, dynamic>? Function()? reply}) {
      fakeAsync((time) {
        final asked = <String>[];
        final c = MapLayerController(
          client: FakeSources(),
          now: () => time.getClock(_erinTime).now(),
          ownServer: (path) async {
            asked.add(path);
            return reply == null ? _rawModels : reply();
          },
        );
        c
          ..setRunning(true)
          ..setView(const GeoArea(-90, 15, -50, 45), 4);
        body(time, c, asked);
        c.dispose();
        time.flushMicrotasks();
      });
    }

    final storms = TropicalSystem.listFrom(_rawStorms);

    test('every point is the server\'s, and nothing is made up', () {
      final items = StormModelSource.parse(_rawModels).items;
      final raw = _rawModels['features'] as List;
      expect(items, hasLength(raw.length));
      for (final (i, item) in items.indexed) {
        expect([
          for (final p in item.line) (p.latitude, p.longitude)
        ], [
          for (final p in raw[i]['properties']['points'] as List)
            ((p['lat'] as num).toDouble(), (p['lon'] as num).toDouble())
        ], reason: item.title);
      }
      final noTime = jsonDecode(jsonEncode(_rawModels)) as Map<String, dynamic>;
      noTime['features'][0]['properties'].remove('cycleTime');
      expect(StormModelSource.parse(noTime).items, hasLength(raw.length - 1));
    });

    test('the server is asked only while there is a storm, every 30 minutes',
        () {
      withStorm((time, c, asked) {
        c.setOn(MapLayerId.stormModels, true);
        expect(c.isOn(MapLayerId.storms), isTrue,
            reason: 'the official forecast comes with them');
        time.elapse(const Duration(hours: 2));
        expect(asked, isEmpty);
        expect(c.statusOf(MapLayerId.stormModels), 'No named storms right now');

        // Only an area that may develop
        c.setTropical([storms.last], _erinTime.add(const Duration(hours: 2)));
        time.elapse(const Duration(hours: 1));
        expect(asked, isEmpty);

        c.setTropical(storms, _erinTime.add(const Duration(hours: 3)));
        time.elapse(const Duration(minutes: 1));
        expect(asked, ['/api/storms/spaghetti']);
        time.elapse(const Duration(minutes: 65));
        expect(asked, hasLength(3));
        c.setRunning(false);
        time.elapse(const Duration(hours: 1));
        expect(asked, hasLength(3), reason: 'the map is hidden');
        c.setRunning(true);
        c.setOn(MapLayerId.storms, false);
        expect(c.isOn(MapLayerId.stormModels), isFalse);
      });
    });

    test('old runs and old storm data disappear', () {
      withStorm((time, c, asked) {
        c.setTropical(storms, _erinTime);
        c.setOn(MapLayerId.stormModels, true);
        time.elapse(const Duration(minutes: 1));
        expect(c.modelTracks, hasLength(11));
        expect(c.tropicalShown, hasLength(1));
        // The runs are from 12:00, so they end at midnight
        time.elapse(const Duration(hours: 3, minutes: 5));
        expect(c.modelTracks, isEmpty);
        expect(c.statusOf(MapLayerId.stormModels), 'Model tracks unavailable');
        expect(c.tropicalShown, hasLength(1));
        time.elapse(const Duration(hours: 9));
        expect(c.tropicalShown, isEmpty);
        expect(c.statusOf(MapLayerId.storms), startsWith('Unavailable'));
      });
    });

    test('a failure says so and draws nothing', () {
      withStorm((time, c, asked) {
        c.setTropical(storms, _erinTime);
        c.setOn(MapLayerId.stormModels, true);
        time.elapse(const Duration(minutes: 5));
        expect(c.modelTracks, isEmpty);
        expect(c.hasFailed(MapLayerId.stormModels), isTrue);
        expect(c.statusOf(MapLayerId.stormModels), 'Model tracks unavailable');
        expect(asked.length, lessThan(6));
      }, reply: () => null);
    });
  });

  group('all alerts in view', () {
    final at = DateTime.utc(2026, 12, 30, 23, 20);

    test('a real reply, the most serious first', () {
      final raw = (jsonDecode(_file('map_area_alerts.json')) as Map)['features']
          as List;
      final items =
          AreaAlertSource.parse(_file('map_area_alerts.json'), at).items;
      expect(items, isNotEmpty);
      expect(items.length, lessThanOrEqualTo(raw.length));
      final levels = [for (final i in items) i.level];
      expect(levels, [...levels]..sort((a, b) => b.compareTo(a)));
      expect(items.every((i) => i.polygons.isNotEmpty), isTrue);
      expect(items.map((i) => i.title), contains('Flood Warning'));
      // Everything ends
      expect(
          AreaAlertSource.parse(_file('map_area_alerts.json'),
                  at.add(const Duration(days: 60)))
              .items,
          isEmpty);
    });

    test('ended, repeated, test and shapeless alerts', () {
      Map<String, dynamic> f(String id, String name,
              {String ends = '2026-12-31T06:00:00Z',
              String expires = '2026-12-31T00:00:00Z',
              bool shape = true}) =>
          {
            'geometry': shape
                ? {
                    'type': 'Polygon',
                    'coordinates': [
                      [
                        [-81, 34],
                        [-80, 34],
                        [-80, 35],
                        [-81, 34]
                      ]
                    ]
                  }
                : null,
            'properties': {
              'cap_id': id,
              'prod_type': name,
              'sig': 'W',
              'phenom': 'TO',
              'wfo': 'KCAE',
              'event': '0012',
              'ends': ends,
              'expiration': expires,
            }
          };
      final items = AreaAlertSource.parse(
              jsonEncode({
                'features': [
                  f('a', 'Wind Advisory'),
                  f('b', 'Tornado Warning'),
                  f('b', 'Tornado Warning'),
                  f('c', 'Flood Warning', ends: '2026-12-30T01:00:00Z'),
                  // Without an end, the expiry counts
                  f('d', 'Flood Warning',
                      ends: ' ', expires: '2026-12-30T01:00:00Z'),
                  f('e', 'Test Message'),
                  f('f', 'Flood Warning', shape: false),
                ]
              }),
              at)
          .items;
      expect(items.map((i) => i.id), ['b', 'a']);
      expect(items.first.polygons, hasLength(2));
      expect(items.first.level, 3);
      // The app's own copy of this alert has the same key
      expect(
          alertEventKeyFromCode(
              '/O.NEW.KCAE.TO.W.0012.261230T1545Z-261230T1630Z/'),
          items.first.eventKey);
      expect(alertEventKeyFromCode(null), isNull);
      expect(alertEventKey('KCAE', '', '', ''), isNull);
    });
  });

  group('the radar player', () {
    final frames = [
      for (var i = 0; i < 13; i++)
        RadarFrame(fakeNow.add(Duration(minutes: 10 * i)), 'https://r/$i/')
    ];
    void load(RadarPlayer p, Iterable<RadarFrame> which) {
      for (final f in which) {
        p.countTiles(f.tiles, tiles: 4);
      }
    }

    test('starts still, plays the last hour in order, and starts over', () {
      fakeAsync((time) {
        final p = RadarPlayer()..setFrames(frames);
        expect(p.frames, frames.sublist(6));
        expect((p.playing, p.index), (false, 6));
        load(p, p.frames);
        final seen = <int>[];
        p.addListener(() => seen.add(p.index));
        p.play();
        time.elapse(const Duration(milliseconds: 4900));
        expect(seen, [6, 0, 1, 2, 3, 4, 5, 6, 0]);
        p.stop();
        expect((p.playing, p.index), (false, 6));
        time.elapse(const Duration(seconds: 5));
        expect(p.index, 6);
        expect(time.pendingTimers, isEmpty);
        p.dispose();
      });
    });

    test('waits for a picture to load, but not forever', () {
      fakeAsync((time) {
        final p = RadarPlayer()..setFrames(frames);
        p.play();
        time.elapse(const Duration(seconds: 3));
        expect((p.index, p.waiting), (6, true));
        load(p, [p.frames.first]);
        time.elapse(const Duration(milliseconds: 300));
        expect((p.index, p.waiting), (0, false));
        time.elapse(const Duration(seconds: 14));
        expect(p.index, 1);
        p.dispose();
      });
    });

    test('a new list keeps the picture that is shown', () {
      fakeAsync((time) {
        final p = RadarPlayer()..setFrames(frames.sublist(0, 12));
        p.show(3);
        final shown = p.shown;
        p.setFrames(frames);
        expect((p.shown, p.index), (shown, 2));
        p.setFrames(const []);
        expect(p.shown, isNull);
        expect(p.canPlay, isFalse);
        p.dispose();
      });
    });

    test('tiles that come and go are counted right', () {
      final p = RadarPlayer()..setFrames(frames);
      final f = p.frames.first;
      p.countTiles(f.tiles, tiles: 1, loading: 1);
      expect(p.isReady(f), isFalse);
      p
        ..countTiles(f.tiles, tiles: -1, loading: -1)
        ..countTiles(f.tiles, tiles: 1);
      expect(p.isReady(f), isTrue);
      p.countTiles(f.tiles, tiles: -1);
      expect(p.isReady(f), isFalse);
      p.dispose();
    });
  });

  group('on the map screen', () {
    late FakeSources web;
    late MapLayerController layers;
    late DateTime clock;

    setUp(() async {
      FlutterSecureStorage.setMockInitialValues({});
      await ApiService.setAuthToken('valid-token');
      clock = _erinTime;
      web = FakeSources();
      layers = MapLayerController(
          client: web, now: () => clock, ownServer: (_) async => _rawModels);
      DatabaseService.getFacilitiesOverride = () async => const [
            Facility(
                id: 'f1', name: 'Home', lat: 32.2, lon: -81.1, state: 'SC'),
          ];
      DatabaseService.getGroupsOverride = () async => const [];
    });
    tearDown(() {
      DatabaseService.getFacilitiesOverride = null;
      DatabaseService.getGroupsOverride = null;
    });

    Future<void> settle(WidgetTester tester) async {
      await tester.pump();
      await tester.pump(const Duration(milliseconds: 600));
      await tester.pump(const Duration(milliseconds: 600));
    }

    Future<AlertStore> show(WidgetTester tester,
        {Size size = const Size(412, 915), bool active = true}) async {
      tester.view
        ..physicalSize = size
        ..devicePixelRatio = 1;
      addTearDown(tester.view.reset);
      final store = AlertStore(
        clock: () => clock,
        fetchAlertsFn: () async => AlertFetchResult(
          alerts: const [],
          source: AlertDataSource.live,
          failureCategory: AlertFetchFailureKind.none,
          lastSyncedAt: clock,
          tropicalSystems: TropicalSystem.listFrom(_rawStorms),
        ),
      );
      await store.refresh();
      Widget app(bool active) => MaterialApp(
            theme: MissionControlTheme.darkTheme,
            home: MapScreen(
              isActive: active,
              alertStore: store,
              tileProvider: MemoryTiles(),
              layerController: layers,
            ),
          );
      await tester.pumpWidget(app(active));
      await settle(tester);
      return store;
    }

    Future<void> close(WidgetTester tester, AlertStore store) async {
      await tester.pumpWidget(const SizedBox());
      layers.dispose();
      store.dispose();
    }

    Future<Offset> moveTo(
        WidgetTester tester, LatLng place, double zoom) async {
      mapControllerOf(tester).move(place, zoom);
      await settle(tester);
      return tester.getTopLeft(find.byType(FlutterMap)) +
          mapControllerOf(tester).camera.latLngToScreenOffset(place);
    }

    testWidgets('a storm, its forecast and the tracks can be tapped',
        (tester) async {
      layers.setOn(MapLayerId.stormModels, true);
      final store = await show(tester);
      final erin = TropicalSystem.listFrom(_rawStorms).first;
      final at = await moveTo(tester, erin.point, 5);
      expect(find.byType(MapStormLayers), findsOneWidget);
      expect(find.byIcon(Icons.cyclone), findsOneWidget);
      expect(find.text('Erin'), findsOneWidget);

      await tester.tapAt(at);
      await tester.pump(const Duration(milliseconds: 400));
      await tester.pumpAndSettle();
      // The tracks start here too, so there is a list
      expect(find.textContaining('At this spot'), findsOneWidget);
      expect(find.text('GFS (US global)'), findsOneWidget);
      await tester.tap(find.text('Hurricane Erin'));
      await tester.pumpAndSettle();
      expect(find.byKey(const Key('map_item_card')), findsOneWidget);
      expect(find.textContaining('130 mph'), findsOneWidget);
      await close(tester, store);
    });

    testWidgets('an alert in view opens with its full text', (tester) async {
      clock = DateTime.utc(2026, 12, 30, 23, 20);
      web.reply = (uri) => uri.host == 'api.weather.gov'
          ? (200, '{"properties":{"description":"The river will rise."}}')
          : web.normal(uri);
      layers.setOn(MapLayerId.areaAlerts, true);
      final store = await show(tester);
      final alert = AreaAlertSource.parse(_file('map_area_alerts.json'), clock)
          .items
          .firstWhere((i) => i.title == 'Flood Warning');
      final ring = alert.polygons.first.outerRing;
      final bounds = LatLngBounds.fromPoints(ring);
      // A place inside the outline, wherever its middle is
      LatLng? inside;
      for (var y = 1; y < 40 && inside == null; y++) {
        for (var x = 1; x < 40; x++) {
          final p = LatLng(
              bounds.south + (bounds.north - bounds.south) * y / 40,
              bounds.west + (bounds.east - bounds.west) * x / 40);
          if (areaContains(alert.polygons.first, p)) {
            inside = p;
            break;
          }
        }
      }
      final at = await moveTo(tester, inside!, 11);
      await tester.tapAt(at);
      await tester.pump(const Duration(milliseconds: 400));
      await tester.pumpAndSettle();
      expect(find.text('Flood Warning'), findsOneWidget);
      expect(find.text('The river will rise.'), findsOneWidget);
      expect(web.asked.last.toString(),
          startsWith('https://api.weather.gov/alerts/urn'));
      await close(tester, store);
    });

    testWidgets('radar loads the last hour only when played, and stops hidden',
        (tester) async {
      clock = fakeNow;
      layers.setOn(MapLayerId.radar, true);
      final store = await show(tester);
      Iterable<TileLayer> radar() => tester
          .widgetList<TileLayer>(find.byType(TileLayer))
          .where((t) => t.urlTemplate!.contains('rainviewer'));
      expect(radar(), hasLength(1));
      expect(layers.player.index, 6);

      await tester.tap(find.byKey(const Key('map_radar_play')));
      await tester.pump();
      expect(radar(), hasLength(7));
      for (var i = 0; i < 20; i++) {
        await tester.pump(const Duration(milliseconds: 250));
      }
      expect(layers.player.playing, isTrue);
      expect(find.byIcon(Icons.pause), findsOneWidget);

      // Dragging to a time stops there
      await tester.tap(find.byKey(const Key('map_radar_time')));
      await tester.pump();
      expect(layers.player.playing, isFalse);
      expect(layers.player.index, 3);
      expect(radar(), hasLength(1));

      await tester.tap(find.byKey(const Key('map_radar_play')));
      await tester.pump();
      expect(layers.player.playing, isTrue);
      tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.inactive);
      tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.hidden);
      await tester.pump();
      expect(layers.player.playing, isFalse);
      expect(radar(), isEmpty);
      tester.binding
        ..handleAppLifecycleStateChanged(AppLifecycleState.inactive)
        ..handleAppLifecycleStateChanged(AppLifecycleState.resumed);
      await settle(tester);
      expect(radar(), hasLength(1), reason: 'still again');
      expect(layers.player.index, 6);
      await close(tester, store);
    });

    for (final size in const [
      Size(320, 568),
      Size(412, 915),
      Size(568, 320),
      Size(800, 1280),
      Size(1280, 800),
    ]) {
      for (final scale in const [1.0, 2.0]) {
        testWidgets(
            'a storm with everything on fits '
            '${size.width.toInt()}x${size.height.toInt()} at ${scale}x text',
            (tester) async {
          for (final id in MapLayerId.values) {
            layers.setOn(id, true);
          }
          tester.platformDispatcher.textScaleFactorTestValue = scale;
          addTearDown(tester.platformDispatcher.clearTextScaleFactorTestValue);
          final store = await show(tester, size: size);
          layers.player.play();
          await moveTo(tester, const LatLng(28, -72), 4);
          final bar = tester.getRect(find.byKey(const Key('map_radar_bar')));
          expect(bar.left, greaterThanOrEqualTo(0));
          expect(bar.right, lessThanOrEqualTo(size.width));
          await tester.tap(find.byKey(const Key('map_layers_button')));
          await tester.pump();
          await tester.pump(const Duration(milliseconds: 400));
          await tester.ensureVisible(find.byKey(const Key('map_model_legend')));
          await tester.pump();
          expect(tester.takeException(), isNull);
          await close(tester, store);
        });
      }
    }
  });
}
