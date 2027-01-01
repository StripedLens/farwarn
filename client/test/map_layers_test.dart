// client/test/map_layers_test.dart
// Map layers: when they may load, how they read their sources, and what happens when a source fails.

import 'dart:async';
import 'dart:convert';
import 'dart:io';

import 'package:fake_async/fake_async.dart';
import 'package:material_ui/material_ui.dart';
import 'package:flutter/services.dart';
import 'package:flutter_map/flutter_map.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:latlong2/latlong.dart';
import 'package:region_alerts_client/models/facility.dart';
import 'package:region_alerts_client/screens/map_screen.dart';
import 'package:region_alerts_client/services/api_service.dart';
import 'package:region_alerts_client/services/database_service.dart';
import 'package:region_alerts_client/services/map_layers/flight_source.dart';
import 'package:region_alerts_client/services/map_layers/map_layer_controller.dart';
import 'package:region_alerts_client/services/map_layers/map_layer_models.dart';
import 'package:region_alerts_client/services/map_layers/map_layer_sources.dart';
import 'package:region_alerts_client/theme.dart';
import 'package:region_alerts_client/widgets/map_points_layer.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'support/fake_map_sources.dart';

const _carolina = GeoArea(-82, 33, -80, 35);

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();
  setUp(() => SharedPreferences.setMockInitialValues({}));
  // The usual test font is far wider than the app's
  setUpAll(() async {
    final inter = FontLoader('Inter');
    for (final weight in ['Regular', 'Medium', 'SemiBold', 'Bold']) {
      inter.addFont(rootBundle.load('assets/fonts/Inter-$weight.ttf'));
    }
    await inter.load();
  });

  /// Runs [body] with a controller, fake sources and a clock that can be moved.
  void withLayers(
      void Function(FakeAsync time, MapLayerController c, FakeSources web) body,
      {bool start = true}) {
    fakeAsync((time) {
      final web = FakeSources();
      web.clock = () => time.getClock(fakeNow).now();
      final c = MapLayerController(
          client: web,
          now: web.clock,
          ownServer: web.ownServer,
          serverAddress: () async => 'https://farwarn.test');
      if (start) c.setRunning(true);
      c.setView(_carolina, 9);
      body(time, c, web);
      c.dispose();
      time.flushMicrotasks();
    });
  }

  group('when layers load', () {
    test('nothing is asked with all layers off', () {
      withLayers((time, c, web) {
        time.elapse(const Duration(hours: 3));
        c.setView(const GeoArea(-90, 30, -88, 32), 9);
        time.elapse(const Duration(hours: 3));
        expect(web.asked, isEmpty);
      });
    });

    test('nothing is asked while the map is not visible', () {
      withLayers(start: false, (time, c, web) {
        for (final id in MapLayerId.values) {
          c.setOn(id, true);
        }
        c.setView(const GeoArea(-90, 30, -88, 32), 9);
        c.refresh();
        time.elapse(const Duration(hours: 3));
        expect(web.asked, isEmpty);
        expect(time.pendingTimers, isEmpty);
      });
    });

    test(
        'hiding the map stops everything, and showing it asks only for old data',
        () {
      withLayers((time, c, web) {
        for (final id in MapLayerId.values) {
          c.setOn(id, true);
        }
        time.elapse(const Duration(seconds: 5));
        final first = web.asked.length;
        expect(web.count('GetCapabilities'), 1);
        expect(web.count('GetMap'), 1, reason: 'only the newest picture');
        expect(web.count('latest-continuous'), 1);
        expect(web.count('latest_obs'), 1);

        c.setRunning(false);
        time.elapse(const Duration(hours: 5));
        expect(web.asked, hasLength(first));
        expect(time.pendingTimers, isEmpty);

        // Everything is old by now
        c.setRunning(true);
        time.elapse(const Duration(seconds: 5));
        expect(web.count('latest-continuous'), 2);
        final second = web.asked.length;

        // A short look at another tab asks for nothing
        c.setRunning(false);
        time.elapse(const Duration(seconds: 5));
        c.setRunning(true);
        time.elapse(const Duration(seconds: 3));
        expect(web.asked, hasLength(second));
      });
    });

    test('hiding the map cancels requests that are still running', () {
      withLayers((time, c, web) {
        web.delay = const Duration(seconds: 10);
        c.setOn(MapLayerId.rivers, true);
        c.setOn(MapLayerId.buoys, true);
        time.elapse(const Duration(seconds: 1));
        expect(web.asked, hasLength(2));
        expect(web.aborted, isEmpty);
        c.setRunning(false);
        time.flushMicrotasks();
        expect(web.aborted, hasLength(2));
        time.elapse(const Duration(minutes: 1));
        expect(c.isLoading(MapLayerId.rivers), isFalse);
        expect(c.itemsIn(MapLayerId.rivers, _carolina), isEmpty);
      });
    });

    test('each layer is asked again only at its own pace', () {
      withLayers((time, c, web) {
        c.setOn(MapLayerId.radar, true);
        c.setOn(MapLayerId.rivers, true);
        c.setOn(MapLayerId.buoys, true);
        c.setOn(MapLayerId.hotspots, true);
        time.elapse(const Duration(minutes: 59));
        expect(web.count('GetCapabilities'), 30);
        expect(web.count('GetMap'), 30);
        expect(web.count('latest-continuous'), 4);
        expect(web.count('latest_obs'), 6);
        expect(web.count('arcgis'), 2);
      });
    });

    test('moving the map waits, and small moves reuse the data', () {
      withLayers((time, c, web) {
        c.setOn(MapLayerId.rivers, true);
        time.elapse(const Duration(seconds: 2));
        expect(web.asked, hasLength(1));
        c.setView(const GeoArea(-81.8, 33.1, -79.8, 35.1), 9);
        time.elapse(const Duration(seconds: 5));
        expect(web.asked, hasLength(1));
        // A long drag asks once, at its end
        for (var i = 0; i < 20; i++) {
          c.setView(GeoArea(-90.0 - i, 33, -88.0 - i, 35), 9);
          time.elapse(const Duration(milliseconds: 100));
        }
        expect(web.asked, hasLength(1));
        time.elapse(const Duration(seconds: 2));
        expect(web.asked, hasLength(2));
      });
    });

    test('rivers and tides wait until zoomed in', () {
      withLayers((time, c, web) {
        c.setView(const GeoArea(-125, 24, -66, 50), 4);
        c.setOn(MapLayerId.rivers, true);
        c.setOn(MapLayerId.tides, true);
        time.elapse(const Duration(hours: 1));
        expect(web.asked, isEmpty);
        expect(c.statusOf(MapLayerId.rivers), 'Zoom in to see them');
        c.setView(_carolina, 9);
        time.elapse(const Duration(seconds: 2));
        expect(web.count('latest-continuous'), 1);
      });
    });

    test(
        'only storms and the flight choice come from FarWarn\'s server, and '
        'nothing personal is sent', () {
      withLayers((time, c, web) {
        for (final id in MapLayerId.values) {
          c.setOn(id, true);
        }
        c.setView(const GeoArea(-81.02, 34, -81, 34.02), 14);
        time.elapse(const Duration(minutes: 59));
        const allowed = {
          'opengeo.ncep.noaa.gov',
          'api.weather.gov',
          'api.waterdata.usgs.gov',
          'www.ndbc.noaa.gov',
          'api.tidesandcurrents.noaa.gov',
          'services9.arcgis.com',
          'services.dat.noaa.gov',
          'mapservices.weather.noaa.gov',
          'iem.weather.im',
          'hazards.fema.gov',
          'api.adsb.lol',
        };
        expect(web.asked.map((u) => u.host).toSet(), allowed);
        expect(web.asked.every((u) => u.scheme == 'https'), isTrue);
        expect(
            web.askedServer.toSet(), {'/api/map/storms', '/api/map/settings'});
        expect(
            web.askedServer.where((p) => p.endsWith('storms')), hasLength(30));
        for (final headers in web.headers) {
          expect(headers.keys.map((k) => k.toLowerCase()).toSet(),
              {'user-agent', 'accept'});
          expect(headers['User-Agent'], 'com.stripedlens.farwarn');
        }
      });
    });
  });

  group('when a source fails', () {
    for (final (name, status, body) in [
      ('is broken', 500, 'oops'),
      ('blocks us', 403, ''),
      ('sends something else', 200, '<html>Maintenance</html>'),
      ('sends nothing', 200, ''),
    ]) {
      test('$name: old data stays with its age, and tries slow down', () {
        withLayers((time, c, web) {
          c.setOn(MapLayerId.buoys, true);
          time.elapse(const Duration(minutes: 1));
          final before = c.itemsIn(MapLayerId.buoys, GeoArea.world).length;
          expect(before, greaterThan(20));
          web.reply = (_) => (status, body);
          time.elapse(const Duration(minutes: 10));
          expect(c.hasFailed(MapLayerId.buoys), isTrue);
          expect(c.itemsIn(MapLayerId.buoys, GeoArea.world), hasLength(before));
          expect(c.statusOf(MapLayerId.buoys), contains('Showing data from'));
          final tries = web.asked.length;
          time.elapse(const Duration(hours: 1));
          expect(web.asked.length - tries, lessThan(10));
          web.reply = null;
          time.elapse(const Duration(minutes: 17));
          expect(c.hasFailed(MapLayerId.buoys), isFalse);
        });
      });
    }

    test('a source that never answers is given up on', () {
      withLayers((time, c, web) {
        web.delay = const Duration(hours: 1);
        c.setOn(MapLayerId.rivers, true);
        time.elapse(const Duration(seconds: 25));
        expect(c.hasFailed(MapLayerId.rivers), isTrue);
        expect(web.aborted, hasLength(1));
      });
    });

    test('a wait the source asks for is kept', () {
      withLayers((time, c, web) {
        web
          ..reply = ((_) => (429, ''))
          ..replyHeaders = {'retry-after': '600'};
        c.setOn(MapLayerId.hotspots, true);
        time.elapse(const Duration(seconds: 590));
        expect(web.asked, hasLength(1));
        time.elapse(const Duration(seconds: 30));
        expect(web.asked, hasLength(2));
      });
    });

    test('radar keeps its last picture, then says it is unavailable', () {
      withLayers((time, c, web) {
        c.setOn(MapLayerId.radar, true);
        time.elapse(const Duration(seconds: 1));
        expect(c.radarPicture, isNotNull);
        expect(c.statusOf(MapLayerId.radar), 'Picture from 3 min ago');
        web.reply = (_) => (503, '');
        time.elapse(const Duration(minutes: 20));
        expect(c.radarPicture, isNotNull);
        expect(c.statusOf(MapLayerId.radar), startsWith('Can\'t update.'));
        time.elapse(const Duration(minutes: 60));
        expect(c.radarPicture, isNull);
        expect(c.statusOf(MapLayerId.radar), startsWith('Unavailable'));
        web.reply = null;
        time.elapse(const Duration(minutes: 17));
        expect(c.radarPicture, isNotNull);
      });
    });

    test('a failed tide station leaves the others', () {
      withLayers((time, c, web) {
        c.setView(const GeoArea(-81, 32, -79, 33.5), 9);
        var n = 0;
        web.reply = (u) => u.path.contains('datagetter') && n++ == 0
            ? (504, '')
            : web.normal(u);
        c.setOn(MapLayerId.tides, true);
        time.elapse(const Duration(seconds: 5));
        final asked = web.count('datagetter');
        expect(asked, greaterThan(1));
        expect(asked, lessThanOrEqualTo(TideSource.maxStations));
        expect(
            c.itemsIn(MapLayerId.tides, GeoArea.world), hasLength(asked - 1));
        expect(c.hasFailed(MapLayerId.tides), isFalse);
      });
    });
  });

  group('reading the sources', () {
    test('rivers: old, repeated, missing and impossible values are left out',
        () {
      Map<String, dynamic> row(String id, Object? value, String time) => {
            'geometry': {
              'coordinates': [-81.0, 34.0]
            },
            'properties': {
              'monitoring_location_id': id,
              'value': value,
              'time': time,
            },
          };
      final now = DateTime.utc(2026, 12, 30, 22);
      final data = RiverSource.parse(
          jsonEncode({
            'features': [
              row('USGS-1', '4.10', '2026-12-30T20:00:00+00:00'),
              row('USGS-1', '4.55', '2026-12-30T21:00:00+00:00'),
              row('USGS-2', null, '2026-12-30T21:00:00+00:00'),
              row('USGS-3', '-999999', '2026-12-30T21:00:00+00:00'),
              row('USGS-4', '3', '2026-12-28T21:00:00+00:00'),
              row('USGS-5', '-0.25', '2026-12-30T21:00:00+00:00'),
              null,
            ],
          }),
          now);
      expect({for (final i in data.items) i.id: i.label},
          {'USGS-1': '4.5 ft', 'USGS-5': '-0.3 ft'});
      expect(data.items.firstWhere((i) => i.id == 'USGS-1').facts.first.$2,
          '4.55 ft');
    });

    test('rivers: a real reply', () {
      final data = RiverSource.parse(fixture('map_rivers.json'), fakeNow);
      expect(data.items.length, greaterThan(30));
      final gauge = data.items.firstWhere((i) => i.id == 'USGS-0219897993');
      expect(gauge.facts.first.$2, '-0.25 ft');
      expect(gauge.point.latitude, closeTo(32.1030, 0.001));
      expect(gauge.link.toString(),
          'https://waterdata.usgs.gov/monitoring-location/USGS-0219897993/');
    });

    test('buoys: a real file, in everyday units', () {
      final data = BuoySource.parse(fixture('map_buoys.txt'));
      expect(data.items.length, greaterThan(40));
      final b = data.items.firstWhere((i) => i.id == '15009');
      expect(Map.fromEntries(b.facts.map((f) => MapEntry(f.$1, f.$2))), {
        'Wind': '12 mph from S',
        'Water': '84°F',
        'Air': '83°F',
        'Pressure': '1011.6 mb',
      });
      expect(b.time, DateTime.utc(2026, 12, 30, 20));
    });

    test('tides: a reading, and a station without one', () {
      const station = (
        id: '8665530',
        name: 'Charleston',
        point: LatLng(32.78, -79.92),
      );
      final item = TideSource.parseLevel(
          '{"data":[{"t":"2026-12-30 22:36","v":"0.992"}]}', station)!;
      expect(item.facts.first.$2, '1.0 ft');
      expect(item.time, DateTime.utc(2026, 12, 30, 22, 36));
      expect(
          TideSource.parseLevel(
              '{"error":{"message":"No data was found."}}', station),
          isNull);
      expect(TideSource.parseStations(fixture('map_tide_stations.json')).length,
          greaterThan(290));
    });

    test('hotspots: a real reply, hottest first', () {
      final data = HotspotSource.parse(fixture('map_hotspots.json'));
      expect(data.items, hasLength(20));
      expect(data.items.first.facts.first, ('Heat', '31.5 MW'));
    });

    test('flights: a real reply, only aircraft in the air', () {
      final raw =
          (jsonDecode(fixture('map_flights.json')) as Map)['ac'] as List;
      final items =
          FlightSource.parse(fixture('map_flights.json'), fakeNow).items;
      expect(items, hasLength(40));
      expect(raw, hasLength(greaterThan(40)));
      final plane = items.firstWhere((i) => i.id == 'acb636');
      expect(plane.title, 'Flight AAL1121');
      expect(plane.facts, [
        ('Aircraft', 'AIRBUS A-321'),
        ('Altitude', '28,275 ft'),
        ('Descending', '960 ft a minute'),
        ('Speed', '505 mph'),
        ('Heading', 'NE'),
        ('Registration', 'N918US'),
      ]);
      expect(plane.heading, 57);
    });

    test('flights: old and impossible ones are left out, emergencies first',
        () {
      Map<String, dynamic> f(String hex, [Map<String, dynamic>? more]) => {
            'hex': hex,
            'lat': 34,
            'lon': -81,
            'alt_baro': 1000,
            ...?more,
          };
      final items = FlightSource.parse(
              jsonEncode({
                'ac': [
                  f('a'),
                  f('b', {'seen_pos': 61}),
                  f('c', {'lat': 95}),
                  f('d', {'alt_baro': 'ground'}),
                  f('e', {'squawk': '7700'}),
                  f('', {}),
                  'x',
                ]
              }),
              fakeNow)
          .items;
      expect(items.map((i) => i.id), ['e', 'a']);
      expect(items.first.strong, isTrue);
      expect(items.first.facts.first, ('Signals', 'Emergency code 7700'));
    });

    test('flights: every 30 seconds, and moving the map doesn\'t ask sooner',
        () {
      withLayers((time, c, web) {
        c.setOn(MapLayerId.flights, true);
        time.elapse(const Duration(seconds: 89));
        expect(web.count('api.adsb.lol'), 3);
        expect(c.itemsIn(MapLayerId.flights, GeoArea.world), isNotEmpty);
        for (var i = 0; i < 20; i++) {
          c.setView(GeoArea(-82.0 + i * 3, 33, -80.0 + i * 3, 35), 9);
          time.elapse(const Duration(seconds: 3));
        }
        expect(web.count('api.adsb.lol'), 5);
        // Nor do turning it off and on, hiding the map, or the refresh button
        for (var i = 0; i < 10; i++) {
          c
            ..setOn(MapLayerId.flights, false)
            ..setOn(MapLayerId.flights, true)
            ..setRunning(false)
            ..setRunning(true)
            ..refresh();
          time.elapse(const Duration(seconds: 3));
        }
        expect(web.count('api.adsb.lol'), lessThanOrEqualTo(6));

        // Positions that can't be renewed disappear
        web.reply = (_) => (500, '');
        time.elapse(const Duration(minutes: 3));
        expect(c.itemsIn(MapLayerId.flights, GeoArea.world), isEmpty);
        expect(c.statusOf(MapLayerId.flights), startsWith('Can\'t load'));
      });
    });

    test('flights: stop when nobody touches the map for 10 minutes', () {
      withLayers((time, c, web) {
        c.setOn(MapLayerId.flights, true);
        c.setOn(MapLayerId.tornadoAlerts, true);
        time.elapse(const Duration(minutes: 9));
        c.touched();
        time.elapse(const Duration(minutes: 9));
        expect(c.flightsPaused, isFalse);
        time.elapse(const Duration(minutes: 2));
        expect(c.flightsPaused, isTrue);
        expect(
            c.statusOf(MapLayerId.flights), 'Paused. Touch the map to resume.');
        final asked = web.count('api.adsb.lol');
        final warnings = web.count('api.weather.gov');
        time.elapse(const Duration(hours: 1));
        expect(web.count('api.adsb.lol'), asked);
        expect(web.count('api.weather.gov'), warnings + 60,
            reason: 'warnings never pause');
        c.touched();
        time.elapse(const Duration(seconds: 1));
        expect(web.count('api.adsb.lol'), asked + 1);
      });
    });

    test('flights: usage is shown, and running out is explained', () {
      withLayers((time, c, web) {
        web.replyHeaders = {
          'x-ratelimit-limit': '500',
          'x-ratelimit-remaining': '490',
        };
        c.setOn(MapLayerId.flights, true);
        time.elapse(const Duration(seconds: 1));
        expect(
            c.flights.usageText,
            '10 of 500 requests used today. About 4.1 viewing hours left at '
            '30 seconds.');
        web.reply = (_) => (429, '');
        time.elapse(const Duration(minutes: 1));
        expect(c.statusOf(MapLayerId.flights),
            startsWith('Today\'s free flight requests are used up.'));
      });
    });

    test('flights: a team key means asking only the server, never adsb.lol',
        () {
      withLayers((time, c, web) {
        final flights = {
          'source': 'flyitaly',
          'refreshSeconds': 10,
          'usage': {'used': 300, 'limit': 300000, 'period': 'month'},
        };
        web.serverReply = (path) => path == '/api/map/settings'
            ? {'flights': flights}
            : {
                ...flights,
                'aircraft': [
                  {
                    'hex': 'acb636',
                    'callsign': 'AAL1121',
                    'registration': 'N918US',
                    'type': 'A321',
                    'typeDesc': 'AIRBUS A-321',
                    'lat': 34,
                    'lon': -81,
                    'altitude': 28275,
                    'onGround': false,
                    'speedKts': 439,
                    'track': 57,
                    'verticalRate': -960,
                    'squawk': '',
                    'seen': 1,
                  },
                  {'hex': 'b', 'lat': 34, 'lon': -81, 'onGround': true},
                ],
              };
        c.setOn(MapLayerId.flights, true);
        time.elapse(const Duration(seconds: 59));
        expect(web.asked, isEmpty);
        expect(web.askedServer.where((p) => p.startsWith('/api/flights')),
            hasLength(6));
        final plane = c.itemsIn(MapLayerId.flights, GeoArea.world).single;
        expect(plane.title, 'Flight AAL1121');
        expect(plane.facts, [
          ('Aircraft', 'AIRBUS A-321'),
          ('Altitude', '28,275 ft'),
          ('Descending', '960 ft a minute'),
          ('Speed', '505 mph'),
          ('Heading', 'NE'),
          ('Registration', 'N918US'),
        ]);
        expect(c.flights.usageText, contains('300 of 300,000'));
        expect(c.flights.usageText, contains('833 viewing hours'));
        web.serverReply = (_) => {'error': 'flight_limit', 'retryAfter': 300};
        time.elapse(const Duration(seconds: 15));
        expect(c.statusOf(MapLayerId.flights), contains('used up for now'));
      });
    });

    test('flights move between updates without jumps, then stop', () {
      MapItem plane(DateTime at, double lon) => MapItem(
            id: 'a',
            layer: MapLayerId.flights,
            point: LatLng(34, lon),
            title: '',
            facts: const [],
            knots: 600,
            heading: 90,
            positionAt: at,
          );
      final motion = FlightMotion();
      final first = plane(fakeNow, -81);
      motion.update([first], fakeNow);
      double at(MapItem p, int ms) => motion
          .poseOf(p, fakeNow.add(Duration(milliseconds: ms)))
          .point
          .longitude;
      expect(at(first, 0), -81);
      // 600 knots is about 11.5 miles in a minute
      expect((at(first, 60000) + 81) * 57.3, closeTo(11.5, 0.2));
      expect(at(first, 90000), at(first, 600000));

      // The new position is a little behind where the plane was drawn
      final later = fakeNow.add(const Duration(seconds: 30));
      final next = plane(later, at(first, 30000) - 0.01);
      final before = at(first, 30000);
      motion.update([next], later);
      var last = before;
      for (var ms = 30000; ms <= 33000; ms += 33) {
        final lon = at(next, ms);
        expect((lon - last).abs(), lessThan(0.001), reason: 'at $ms');
        last = lon;
      }
      expect(at(next, 33000), closeTo(next.point.longitude + 0.01005, 0.0005));
    });

    test('a crowded map shows at most 300 points, from the whole area', () {
      withLayers((time, c, web) {
        web.reply = (_) => (
              200,
              jsonEncode({
                'features': [
                  for (var i = 0; i < 1200; i++)
                    {
                      'geometry': {
                        'coordinates': [
                          -81.99 + 2 * (i % 40) / 40,
                          33 + 2 * (i ~/ 40) / 30
                        ]
                      },
                      'properties': {
                        'monitoring_location_id': 'USGS-$i',
                        'value': '1',
                        'time': fakeNow.toIso8601String(),
                      },
                    },
                ],
              })
            );
        c.setOn(MapLayerId.rivers, true);
        time.elapse(const Duration(seconds: 1));
        final items = c.itemsIn(MapLayerId.rivers, _carolina);
        expect(items, hasLength(300));
        expect(
            c.statusOf(MapLayerId.rivers), startsWith('Zoom in to see more'));
        for (final west in [true, false]) {
          for (final south in [true, false]) {
            expect(
                items.where((i) =>
                    (i.point.longitude < -81) == west &&
                    (i.point.latitude < 34) == south),
                hasLength(greaterThan(50)));
          }
        }
      });
    });
  });

  group('on the map screen', () {
    late FakeSources web;
    late MapLayerController layers;

    setUp(() async {
      FlutterSecureStorage.setMockInitialValues({});
      await ApiService.setAuthToken('valid-token');
      web = FakeSources();
      layers = MapLayerController(
          client: web, now: () => fakeNow, ownServer: web.ownServer);
      DatabaseService.getFacilitiesOverride = () async => const [
            Facility(
                id: 'f1', name: 'Home', lat: 32.2, lon: -81.1, state: 'SC'),
          ];
      DatabaseService.getGroupsOverride = () async => const [];
      ApiService.fetchAlertsOverride = () async => AlertFetchResult(
            alerts: const [],
            source: AlertDataSource.live,
            failureCategory: AlertFetchFailureKind.none,
            lastSyncedAt: DateTime.now().toUtc(),
          );
    });
    tearDown(() {
      DatabaseService.getFacilitiesOverride = null;
      DatabaseService.getGroupsOverride = null;
      ApiService.fetchAlertsOverride = null;
    });

    Future<void> settle(WidgetTester tester) async {
      await tester.pump();
      await tester.pump(const Duration(milliseconds: 600));
      await tester.pump(const Duration(milliseconds: 600));
    }

    Future<void> show(WidgetTester tester,
        {bool active = true, Size size = const Size(412, 915)}) async {
      tester.view
        ..physicalSize = size
        ..devicePixelRatio = 1;
      addTearDown(tester.view.reset);
      await tester.pumpWidget(MaterialApp(
        theme: MissionControlTheme.darkTheme,
        home: MapScreen(
          isActive: active,
          tileProvider: MemoryTiles(),
          layerController: layers,
        ),
      ));
      await settle(tester);
    }

    Future<void> close(WidgetTester tester) async {
      await tester.pumpWidget(const SizedBox());
      layers.dispose();
    }

    testWidgets('layers run only while the map can be seen', (tester) async {
      addTearDown(() => tester.binding
          .handleAppLifecycleStateChanged(AppLifecycleState.resumed));
      await show(tester);
      expect(layers.running, isTrue);

      // Another tab
      await show(tester, active: false);
      expect(layers.running, isFalse);
      await show(tester);
      expect(layers.running, isTrue);

      // The app is in the background
      for (final s in [
        AppLifecycleState.inactive,
        AppLifecycleState.hidden,
        AppLifecycleState.paused,
      ]) {
        tester.binding.handleAppLifecycleStateChanged(s);
        expect(layers.running, isFalse, reason: '$s');
      }
      tester.binding
        ..handleAppLifecycleStateChanged(AppLifecycleState.hidden)
        ..handleAppLifecycleStateChanged(AppLifecycleState.inactive)
        ..handleAppLifecycleStateChanged(AppLifecycleState.resumed);
      await settle(tester);
      expect(layers.running, isTrue);

      // A page over the map
      final navigator = Navigator.of(tester.element(find.byType(MapScreen)));
      unawaited(navigator
          .push(MaterialPageRoute<void>(builder: (_) => const Scaffold())));
      await tester.pumpAndSettle();
      expect(layers.running, isFalse);
      navigator.pop();
      await tester.pumpAndSettle();
      expect(layers.running, isTrue);

      // The Layers sheet leaves the map visible
      await tester.tap(find.byKey(const Key('map_layers_button')));
      await tester.pumpAndSettle();
      expect(layers.running, isTrue);
      await close(tester);
    });

    testWidgets('a layer can be turned on, seen, tapped and is remembered',
        (tester) async {
      await show(tester);
      final view = await _zoomTo(tester, const LatLng(32.10306, -81.00694), 11);
      await settle(tester);
      expect(web.asked, isEmpty);
      await tester.tap(find.byKey(const Key('map_layers_button')));
      await tester.pumpAndSettle();
      final item = find.byKey(const Key('map_layer_rivers'));
      await tester.ensureVisible(item);
      await tester.tap(item);
      await settle(tester);
      expect(web.count('latest-continuous'), 1);
      expect(find.textContaining('here. Updated just now.'), findsOneWidget);
      Navigator.of(tester.element(item)).pop();
      await tester.pumpAndSettle();
      expect(find.byKey(const Key('map_layers_count')), findsOneWidget);
      expect(find.byType(MapPointsLayer), findsOneWidget);

      await tester.tapAt(view);
      await tester.pump(const Duration(milliseconds: 400));
      await tester.pumpAndSettle();
      expect(find.byKey(const Key('map_item_card')), findsOneWidget);
      expect(find.text('TEST RIVER AT TOWN'), findsOneWidget);
      expect(find.textContaining('-0.25 ft'), findsOneWidget);

      await close(tester);
      final saved = (await SharedPreferences.getInstance())
          .getStringList('map_choices_v1');
      expect(saved, contains('layer:rivers'));

      layers = MapLayerController(
          client: web, now: () => fakeNow, ownServer: web.ownServer);
      await show(tester);
      expect(layers.isOn(MapLayerId.rivers), isTrue);
      await close(tester);
    });

    testWidgets('wide screens get a side panel that Back closes',
        (tester) async {
      await show(tester, size: const Size(915, 412));
      await tester.tap(find.byKey(const Key('map_layers_button')));
      await tester.pumpAndSettle();
      final panel = find.byKey(const Key('map_layers_side_panel'));
      expect(panel, findsOneWidget);
      expect(tester.getSize(panel).width, 340);
      // The map beside it still works
      final button = find.byKey(const Key('map_layers_button'));
      expect(tester.getRect(button).right, lessThan(915 - 340));
      await tester.binding.handlePopRoute();
      await tester.pumpAndSettle();
      expect(panel, findsNothing);
      expect(find.byType(MapScreen), findsOneWidget);
      await close(tester);
    });

    for (final size in const [
      Size(320, 568),
      Size(360, 740),
      Size(412, 915),
      Size(600, 960),
      Size(800, 1280),
      Size(1280, 800),
      Size(568, 320),
      Size(915, 412),
    ]) {
      for (final scale in const [1.0, 2.0]) {
        testWidgets(
            'everything on fits ${size.width.toInt()}x${size.height.toInt()} at ${scale}x text',
            (tester) async {
          for (final id in MapLayerId.values) {
            layers.setOn(id, true);
          }
          tester.platformDispatcher.textScaleFactorTestValue = scale;
          addTearDown(tester.platformDispatcher.clearTextScaleFactorTestValue);
          await show(tester, size: size);
          expect(find.byKey(const Key('map_radar_bar')), findsOneWidget);
          await tester.tap(find.byKey(const Key('map_layers_button')));
          // Planes never stop moving, so this doesn't wait for that
          await tester.pump();
          await tester.pump(const Duration(milliseconds: 400));
          for (final key in [
            for (final id in MapLayerId.values) 'map_layer_${id.name}',
            'map_radar_opacity',
            'map_hotspots_48',
            'map_color_legend',
          ]) {
            await tester.ensureVisible(find.byKey(Key(key)));
            await tester.pump();
          }
          // Any overflow has failed the test by now
          expect(tester.takeException(), isNull);
          await close(tester);
        });
      }
    }

    for (final size in const [
      Size(800, 360),
      Size(667, 375),
      Size(844, 390),
    ]) {
      testWidgets(
          'compact landscape ${size.width.toInt()}x${size.height.toInt()} keeps horizontal map controls separated from Re-center and RadarBar',
          (tester) async {
        layers.setOn(MapLayerId.radar, true);
        await show(tester, size: size);

        // Pan camera to surface the Re-center FAB
        await tester.drag(find.byType(FlutterMap), const Offset(80, 0));
        await settle(tester);

        void assertNoControlOverlap({required bool expectCompass}) {
          const baseKeys = [
            'map_recenter_button',
            'map_layers_button',
            'map_zoom_in_button',
            'map_zoom_out_button',
            'map_radar_bar',
            'map_status_compact_pill',
          ];
          final keys = [
            ...baseKeys,
            if (expectCompass) 'map_compass_button',
          ];
          final rects = <String, Rect>{};
          for (final key in keys) {
            final finder = find.byKey(Key(key));
            expect(finder, findsOneWidget,
                reason: '$key should be visible on $size');
            rects[key] = tester.getRect(finder);
          }
          if (!expectCompass) {
            expect(find.byKey(const Key('map_compass_button')), findsNothing);
          }

          // Pairwise non-overlap across all floating controls
          for (var i = 0; i < keys.length; i++) {
            for (var j = i + 1; j < keys.length; j++) {
              final aKey = keys[i];
              final bKey = keys[j];
              expect(
                rects[aKey]!.overlaps(rects[bKey]!),
                isFalse,
                reason:
                    '$aKey (${rects[aKey]}) overlaps $bKey (${rects[bKey]}) on $size (rotated=$expectCompass)',
              );
            }
          }

          // Horizontal arrangement and 44x44 minimum touch targets in top control bar
          final zoomOut = rects['map_zoom_out_button']!;
          final zoomIn = rects['map_zoom_in_button']!;
          final layersBtn = rects['map_layers_button']!;
          final layersBox = tester.getRect(
            find
                .ancestor(
                  of: find.byKey(const Key('map_layers_button')),
                  matching: find.byType(Container),
                )
                .first,
          );
          expect(zoomOut.width, greaterThanOrEqualTo(44));
          expect(zoomOut.height, greaterThanOrEqualTo(44));
          expect(zoomIn.width, greaterThanOrEqualTo(44));
          expect(zoomIn.height, greaterThanOrEqualTo(44));
          expect(layersBox.width, greaterThanOrEqualTo(44));
          expect(layersBox.height, greaterThanOrEqualTo(44));
          expect(zoomOut.right, lessThanOrEqualTo(zoomIn.left));
          expect(zoomIn.right, lessThanOrEqualTo(layersBtn.left));
          if (expectCompass) {
            final compass = rects['map_compass_button']!;
            final compassBox = tester.getRect(
              find
                  .ancestor(
                    of: find.byKey(const Key('map_compass_button')),
                    matching: find.byType(Container),
                  )
                  .first,
            );
            expect(compassBox.width, greaterThanOrEqualTo(44));
            expect(compassBox.height, greaterThanOrEqualTo(44));
            expect(compass.right, lessThanOrEqualTo(zoomOut.left));
          }
        }

        // Unrotated state
        assertNoControlOverlap(expectCompass: false);

        // Rotated state (surfaces compass button)
        mapControllerOf(tester).rotate(35);
        await tester.pump();
        assertNoControlOverlap(expectCompass: true);

        // Opening the layers side panel shrinks the status pill cleanly without overflow
        await tester.tap(find.byKey(const Key('map_layers_button')));
        await tester.pumpAndSettle();
        expect(find.byKey(const Key('map_layers_side_panel')), findsOneWidget);
        expect(tester.takeException(), isNull);

        await close(tester);
      });
    }
  });
}

/// Moves the map there and returns where the place is on screen.
Future<Offset> _zoomTo(WidgetTester tester, LatLng place, double zoom) async {
  final controller = mapControllerOf(tester);
  controller.move(place, zoom);
  await tester.pump();
  final box = tester.getRect(find.byType(MapScreen));
  final at = controller.camera.latLngToScreenOffset(place);
  final map = tester.getRect(find.byType(FlutterMap));
  expect(box.contains(map.topLeft), isTrue);
  return map.topLeft + at;
}

String fixture(String name) => File('test/fixtures/$name').readAsStringSync();
