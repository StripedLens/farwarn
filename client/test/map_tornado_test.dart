// client/test/map_tornado_test.dart
// Live and past tornado data, radar pictures and flood zones: short copies of real answers, and what the map does with
// them. The website's tests use the same examples.

import 'dart:async';
import 'dart:convert';

import 'package:fake_async/fake_async.dart';
import 'package:flutter/services.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:latlong2/latlong.dart';
import 'package:material_ui/material_ui.dart';
import 'package:region_alerts_client/models/facility.dart';
import 'package:region_alerts_client/screens/map_data_screen.dart';
import 'package:region_alerts_client/screens/map_screen.dart';
import 'package:region_alerts_client/services/api_service.dart';
import 'package:region_alerts_client/services/database_service.dart';
import 'package:region_alerts_client/services/map_layers/flight_source.dart';
import 'package:region_alerts_client/services/map_layers/flood_source.dart';
import 'package:region_alerts_client/services/map_layers/map_geometry.dart';
import 'package:region_alerts_client/services/map_layers/map_history.dart';
import 'package:region_alerts_client/services/map_layers/map_layer_controller.dart';
import 'package:region_alerts_client/services/map_layers/map_layer_http.dart';
import 'package:region_alerts_client/services/map_layers/map_layer_models.dart';
import 'package:region_alerts_client/services/map_layers/map_preferences.dart';
import 'package:region_alerts_client/services/map_layers/radar_source.dart';
import 'package:region_alerts_client/services/map_layers/tornado_sources.dart';
import 'package:region_alerts_client/services/settings_store.dart';
import 'package:region_alerts_client/theme.dart';
import 'package:region_alerts_client/widgets/map_basemap_layer.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'support/fake_map_sources.dart';

Map<String, dynamic> _square(double lon, double lat, double size) => {
      'type': 'Polygon',
      'coordinates': [
        [
          [lon, lat],
          [lon + size, lat],
          [lon + size, lat + size],
          [lon, lat + size],
          [lon, lat],
        ]
      ],
    };

Map<String, dynamic> _feature(Map<String, dynamic> properties,
        [Object? geometry]) =>
    {
      'type': 'Feature',
      'properties': properties,
      'geometry': geometry ?? _square(-96, 36, 0.3),
    };

String _list(List<Object?> features) =>
    jsonEncode({'type': 'FeatureCollection', 'features': features});

Map<String, dynamic> _line(List<List<double>> points) =>
    {'type': 'LineString', 'coordinates': points};

/// May 7, 2024, 02:12 UTC.
final _barnsdall = DateTime.utc(2024, 5, 7, 2, 12);

Map<String, dynamic> _path(List<List<double>> points, int yards,
        {String ef = 'EF4', DateTime? at}) =>
    _feature({
      'globalid': '$ef$points',
      'efscale': ef,
      'starttime': (at ?? _barnsdall).millisecondsSinceEpoch,
      'width': yards,
      'length': 41,
      'injuries': 33,
      'fatalities': 2,
    }, _line(points));

Map<String, dynamic> _pastWarning(int number, [Map<String, dynamic>? more]) =>
    _feature({
      'wfo': 'TSA',
      'eventid': number,
      'year': 2024,
      'phenomena': 'TO',
      'significance': 'W',
      'utc_issue': '2024-05-07T02:00:00Z',
      'utc_expire': '2024-05-07T03:00:00Z',
      ...?more,
    });

const _plains = GeoArea(-99, 34, -94, 38);

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();
  setUp(() {
    SharedPreferences.setMockInitialValues({});
    MapPreferences.stormStrength.value = StormStrength.rotating;
    MapPreferences.historyHours.value = 24;
  });
  setUpAll(() async {
    final inter = FontLoader('Inter');
    for (final weight in ['Regular', 'Medium', 'SemiBold', 'Bold']) {
      inter.addFont(rootBundle.load('assets/fonts/Inter-$weight.ttf'));
    }
    await inter.load();
  });

  group('live tornado data', () {
    final now = DateTime.utc(2027, 1, 1, 18);

    test('warnings show their real threat level, without ended or test ones',
        () {
      var n = 0;
      Map<String, dynamic> warning(Map<String, List<String>> parameters,
              [Map<String, dynamic>? more]) =>
          _feature({
            'id': '${n++}',
            'expires': '2027-01-01T18:30:00Z',
            'parameters': parameters,
            ...?more,
          });
      final items = TornadoAlertSource.parseWarnings(
          _list([
            warning({
              'tornadoDetection': ['RADAR INDICATED']
            }),
            warning({
              'tornadoDamageThreat': ['CONSIDERABLE'],
              'tornadoDetection': ['OBSERVED'],
              'maxHailSize': ['1.75'],
            }),
            warning({
              'tornadoDamageThreat': ['CATASTROPHIC']
            }),
            warning({}, {'expires': '2027-01-01T17:59:00Z'}),
            warning({}, {'status': 'Test'}),
            {...warning({}), 'geometry': null},
          ]),
          now);
      expect(items.map((i) => (i.title, i.mark!.badge)), [
        ('Tornado warning', null),
        ('PDS tornado warning', 'PDS'),
        ('Tornado emergency', 'EMERGENCY'),
      ]);
      expect(items[0].facts, contains(('Tornado', 'Indicated by radar')));
      expect(items[1].facts, contains(('Tornado', 'Confirmed')));
      expect(items[1].facts, contains(('Hail', 'Up to 1.75 inches')));
      expect(() => TornadoAlertSource.parseWarnings('{"error":{}}', now),
          throwsFormatException);
    });

    test('a watch stays until it ends', () {
      final body = _list([
        _feature({
          'objectid': 246,
          'cap_id': 'x',
          'event': '0001',
          'ends': '2027-01-01T12:00:00-08:00',
        })
      ]);
      expect(TornadoAlertSource.parseWatches(body, now).single.title,
          'Tornado watch 1');
      expect(
          TornadoAlertSource.parseWatches(
              body, now.add(const Duration(hours: 3))),
          isEmpty);
    });

    test('storms say what they are, and that they aren\'t warnings', () {
      final items = StormRotationSource.parse({
        'time': '2027-01-01T18:00:00Z',
        'storms': [
          {
            'id': 7,
            'level': 1,
            'tornado': 7,
            'hail': 50,
            'wind': 20,
            'mph': 35,
            'toward': 48,
            'hailInches': 1,
            'center': [-96, 36],
            'ring': [
              [-96.1, 35.9],
              [-95.9, 35.9],
              [-96, 36.1],
            ],
            'trail': [
              [-96, 36, 0],
              [-96.2, 35.9, 15],
            ],
          },
          {'id': 8, 'ring': null},
          'x',
        ],
      });
      final storm = items.single;
      expect(storm.title, 'Rotating storm');
      expect(storm.facts, contains(('Moving', 'northeast at 35 mph')));
      expect(storm.note, startsWith('Computer estimate from radar, not a '));
      expect(storm.mark!.badge, '7%');
      expect(storm.mark!.trail.last, const LatLng(36, -96));
      expect(distanceMiles(storm.point, storm.mark!.ahead!), closeTo(17.5, 1));
    });

    test('reports read quoted remarks and skip other weather', () {
      const names = 'VALID,LAT,LON,TYPETEXT,CITY,COUNTY,STATE,SOURCE,REMARK';
      final items = TornadoReportSource.parseReports([
        names,
        '202405061849,44.90,-103.06,TORNADO,18 SE Hoover,Butte,SD,'
            'Storm Chaser,"On the ground, 5 ""long"" minutes"',
        '202405061907,44.96,-103.09,FUNNEL CLOUD,Hoover,Butte,SD,Public,None',
        '202405061920,44.96,-103.09,TORNADO,Hoover,Butte,SD,Public,None',
        '',
      ].join('\r\n'));
      expect(items, hasLength(2));
      expect(items.first.time, DateTime.utc(2024, 5, 6, 18, 49));
      expect(
          items.first.facts.last, ('Said', 'On the ground, 5 "long" minutes'));
      expect(items.last.facts.map((f) => f.$1), isNot(contains('Said')));
      expect(TornadoReportSource.parseReports('$names\r\n'), isEmpty);
      expect(() => TornadoReportSource.parseReports('<html>'),
          throwsFormatException);
    });

    test('the outlook reads chances and only uses safe colors', () {
      Map<String, dynamic> area(String label, String stroke) => _feature({
            'label': label,
            'stroke': stroke,
            'valid': '202701011630',
            'expire': '202701021200',
          });
      final items = TornadoOutlookSource.parse(
          _list([
            area('0.02', '#1A731D'),
            area('0.10', 'red;x'),
            area('SIGN', '#000000'),
          ]),
          2);
      expect(items.map((i) => (i.title, i.color)),
          [('Tornado outlook, 2%', 0x1A731D), ('Tornado outlook, 10%', null)]);
      expect(items.first.facts.first, ('For', 'Tomorrow'));
      expect(items.first.until, DateTime.utc(2027, 1, 2, 12));
    });
  });

  group('past tornado data', () {
    test('warnings: one each, emergencies marked, active and others left out',
        () {
      final items = parsePastWarnings((
        _list([
          _pastWarning(46),
          _pastWarning(47),
          _pastWarning(47, {'status': 'CON'}),
          _pastWarning(48, {'utc_expire': '2024-05-07T04:30:00Z'}),
          _pastWarning(49, {'phenomena': 'SV'}),
        ]),
        {'2024-TSA-47'},
        DateTime.utc(2024, 5, 7, 4),
      ));
      expect(items.map((i) => i.title),
          ['Past tornado warning', 'Past tornado emergency']);
      expect(items.every((i) => i.mark!.past), isTrue);
    });

    test('watches are labeled as approximate, and never as PDS', () {
      Map<String, dynamic> watch(String type) => _feature({
            'ISSUE': '202405061635',
            'EXPIRE': '202405070003',
            'TYPE': type,
            'NUM': 187,
            'IS_PDS': true,
          });
      final item = parsePastWatches(
              _list([watch('TOR'), watch('SVR')]), DateTime.utc(2024, 5, 8))
          .single;
      expect(item.title, 'Past tornado watch 187');
      expect(item.note, contains('approximate'));
      expect(item.mark!.badge, isNull);
    });

    test('paths keep unrated tornadoes and leave out wind damage', () {
      final items = parseSurveyedPaths(_list([
        for (final ef in ['EF4', 'EFU', 'UNKNOWN', 'TSTM/Wind'])
          _path([
            [-96.5, 36.6],
            [-96.0, 36.8]
          ], 1700, ef: ef),
      ]));
      expect(items.map((i) => i.mark!.ef), [4, -1, -1]);
      expect(items.first.title, 'Tornado path, EF4');
      expect(items.first.facts, contains(('Widest', '1,700 yards')));
      expect(items.first.facts, contains(('Deaths', '2')));
      expect(items[1].mark!.badge, 'EF?');
    });

    test('a listed tornado is dropped only when a surveyed path shows it', () {
      final surveyed = parseSurveyedPaths(_list([
        _path([
          [-96.5, 36.6],
          [-96.0, 36.8]
        ], 1700)
      ]));
      final at = _barnsdall.millisecondsSinceEpoch ~/ 1000 + 180;
      MapItem row(num lat, num lon, [int late = 0]) => parseListedTornado(
          [at + late, 'OK', 4, lat, lon, 36.8, -96, 40, 1700, 33, 2]);
      final left = withoutDuplicates(surveyed, [
        row(36.61, -96.49), // the same one
        row(35, -96.5), // same time, far away
        row(36.61, -96.49, 3 * 3600), // same place, later
      ]);
      expect(left.map((i) => i.point.latitude), [35, 36.61]);
      expect(left.first.note, contains('straight line'));
    });

    test('damage areas follow a surveyed path and are about as wide as it', () {
      final paths = parseSurveyedPaths(_list([
        _path([
          [-96.5, 36.5],
          [-96.0, 36.5]
        ], 1000)
      ]));
      final perLat = milesPerDegree(36.5).lat;
      Map<String, dynamic> strip(String id, double lat, double milesWide,
          [String ef = 'EF2']) {
        final half = milesWide / perLat / 2;
        return _feature({
          'globalid': id,
          'efscale': ef
        }, {
          'type': 'Polygon',
          'coordinates': [
            [
              [-96.4, lat - half],
              [-96.1, lat - half],
              [-96.1, lat + half],
              [-96.4, lat + half],
              [-96.4, lat - half],
            ]
          ],
        });
      }

      final kept = matchDamageAreas((
        [
          _list([
            strip('fits', 36.5, 0.5),
            strip('blanket', 36.5, 5),
            strip('elsewhere', 37.5, 0.5),
            strip('wind', 36.5, 0.5, 'TSTM/Wind'),
          ])
        ],
        paths,
      ));
      expect(kept.map((i) => i.id), ['damage-fits']);
      expect(kept.single.note, contains('may be incomplete'));
    });

    test('rotation keeps the strongest mark for a place and quarter hour', () {
      Map<String, dynamic> mark(String time, String knots,
              [double lon = -97.9]) =>
          {
            'SHAPE': 'POINT ($lon 36.95)',
            'WSR_ID': 'KICH',
            'CELL_ID': 'J0',
            'ZTIME': time,
            'MXDV': knots,
          };
      final items = parsePastRotation(jsonEncode({
        'result': [
          mark('2024-05-06T23:16:04Z', '60'),
          mark('2024-05-06T23:20:04Z', '86'),
          mark('2024-05-06T23:40:04Z', '50'),
          mark('2024-05-06T23:20:04Z', '40', -96.9),
          {'SHAPE': '', 'ZTIME': 'x'},
        ],
      }));
      expect(items.map((i) => i.mark!.rank).toList()..sort(), [46, 58, 99]);
      expect(() => parsePastRotation('{"error":1}'), throwsFormatException);
    });

    test('dates: 31 whole days at most, from 1950 on, never in the future', () {
      final now = DateTime(2026, 6, 15, 12);
      String? check(DateTime a, DateTime b) =>
          MapHistory.problemWith(a, b, now);
      expect(check(DateTime(2024, 5), DateTime(2024, 5, 31)), isNull);
      expect(check(DateTime(2024, 5), DateTime(2024, 6)),
          'Choose 31 days or fewer.');
      expect(check(DateTime(2024, 3), DateTime(2024, 3, 31)), isNull,
          reason: 'a clock change doesn\'t add a day');
      expect(check(DateTime(2024, 5, 7), DateTime(2024, 5, 6)),
          contains('before'));
      expect(check(DateTime(2026, 6, 15), DateTime(2026, 6, 16)),
          contains('future'));
      expect(check(DateTime(1949, 12, 31), DateTime(1950, 1, 2)),
          contains('1950'));
    });
  });

  test('distances, directions and path width are right', () {
    const a = LatLng(35, -97);
    expect(distanceMiles(a, const LatLng(35, -96)), closeTo(56.7, 0.3));
    expect(directionDegrees(a, const LatLng(35, -96)).round(), 90);
    final outline = boundsOf(pathOutline([a, const LatLng(35, -96)], 1760));
    expect((outline.north - outline.south) * 69.05, closeTo(1, 0.01));
  });

  group('radar pictures', () {
    DateTime at(int minute) => DateTime.utc(2027, 1, 1, 18, minute);

    test('the newest picture and one for each 5 minutes are played', () {
      final listed = [for (var m = -90; m <= 32; m += 2) at(m)];
      final times = pickRadarTimes(listed);
      expect(times.last, at(32));
      expect(times.first, at(-26));
      expect(times.length, inInclusiveRange(12, 13));
      for (var i = 1; i < times.length; i++) {
        expect(times[i].difference(times[i - 1]).inMinutes,
            inInclusiveRange(2, 8));
      }
      // Two minutes later, nearly all of them are used again
      final next = pickRadarTimes([...listed, at(34)]);
      expect(next.where(times.contains).length, greaterThan(9));
      expect(pickRadarTimes(const []), isEmpty);
      expect(parseRadarTimes('<html>Maintenance</html>'), isEmpty);
    });

    test('only areas NOAA covers are asked, in a sensible size', () {
      RadarRegion? region(double lat, double lon) =>
          RadarRegion.forView(GeoArea(lon - 1, lat - 1, lon + 1, lat + 1));
      expect(region(33.9, -80.9), RadarRegion.conus);
      expect(region(25.8, -80.2), RadarRegion.conus);
      expect(region(18.2, -66.5), RadarRegion.carib);
      expect(region(21, -157), RadarRegion.hawaii);
      expect(region(61, -150), RadarRegion.alaska);
      expect(region(13.5, 144.8), RadarRegion.guam);
      expect(region(51.5, 0), isNull);

      final area = RadarArea.of(const GeoArea(-130, 20, -60, 55), 4)!;
      expect(area.width, lessThanOrEqualTo(1280));
      expect(area.height, lessThanOrEqualTo(1280));
      final url = radarPictureUrl(area, at(0));
      expect(url.queryParameters['time'], '2027-01-01T18:00:00.000Z');
    });

    /// Runs with the radar on, over the Carolinas.
    void withRadar(
        void Function(FakeAsync time, MapLayerController c, FakeSources web)
            body) {
      fakeAsync((time) {
        final web = FakeSources();
        web.clock = () => time.getClock(fakeNow).now();
        final c = MapLayerController(
            client: web, now: web.clock, ownServer: web.ownServer)
          ..setRunning(true)
          ..setView(const GeoArea(-82, 33, -80, 35), 9)
          ..setOn(MapLayerId.radar, true);
        body(time, c, web);
        c.dispose();
        time.flushMicrotasks();
      });
    }

    test('older pictures load newest first, and something is always shown', () {
      withRadar((time, c, web) {
        web.delay = const Duration(milliseconds: 700);
        time.elapse(const Duration(seconds: 3));
        final p = c.player;
        expect(p.shownTime, p.newest);
        web.asked.clear();
        p.play();
        final shown = <DateTime>{};
        for (var i = 0; i < 400; i++) {
          time.elapse(const Duration(milliseconds: 50));
          expect(c.radarPicture, isNotNull);
          shown.add(p.shownTime!);
        }
        final asked = [
          for (final u in web.asked)
            if (u.queryParameters['request'] == 'GetMap')
              DateTime.parse(u.queryParameters['time']!),
        ];
        expect(asked, p.times.reversed.skip(1).toList());
        expect(shown, p.times.toSet());
        expect(p.loadingOlder, isFalse);
      });
    });

    test('a listed picture without data is missing, never "no rain"', () {
      withRadar((time, c, web) {
        time.elapse(const Duration(seconds: 1));
        final gone = c.player.times.first;
        final p = c.player;
        web.reply = (u) => u.queryParameters['time'] == gone.toIso8601String()
            ? (200, 'blank')
            : web.normal(u);
        p.play();
        final shown = <DateTime>{};
        for (var i = 0; i < 60; i++) {
          time.elapse(const Duration(milliseconds: 250));
          shown.add(p.shownTime!);
        }
        expect(shown, isNot(contains(gone)));
        expect(shown, hasLength(p.times.length - 1));
      });
    });

    test('a dry area is shown as dry, not as missing', () {
      withRadar((time, c, web) {
        web.reply = (u) => u.queryParameters['width'] != '200' &&
                u.queryParameters['request'] == 'GetMap'
            ? (200, 'blank')
            : web.normal(u);
        time.elapse(const Duration(seconds: 1));
        expect(c.radarPicture!.blank, isTrue);
        expect(c.hasFailed(MapLayerId.radar), isFalse);
      });
    });

    test('after a move, the old picture stays in place until the new one', () {
      withRadar((time, c, web) {
        time.elapse(const Duration(seconds: 1));
        final before = c.radarPicture!;
        web.delay = const Duration(seconds: 2);
        c.setView(const GeoArea(-88, 33, -86, 35), 9);
        time.elapse(const Duration(seconds: 2));
        expect(c.radarPicture, same(before));
        time.elapse(const Duration(seconds: 5));
        expect(c.radarPicture!.box.contains(const GeoArea(-88, 33, -86, 35)),
            isTrue);
        // London has no NOAA radar
        c.setView(const GeoArea(-1, 51, 1, 52), 9);
        time.elapse(const Duration(seconds: 5));
        expect(c.radarPicture, isNull);
      });
    });
  });

  group('history', () {
    late FakeSources web;
    late DateTime Function() clock;

    void withHistory(void Function(FakeAsync time, MapLayerController c) body) {
      fakeAsync((time) {
        web = FakeSources();
        clock = web.clock = () => time.getClock(fakeNow).now();
        final c = MapLayerController(
            client: web,
            now: clock,
            ownServer: web.ownServer,
            serverAddress: () async => 'https://farwarn.test/')
          ..setRunning(true)
          ..setView(_plains, 7);
        body(time, c);
        c.dispose();
        time.flushMicrotasks();
      });
    }

    (int, String) reply(Uri u) {
      final url = u.toString();
      if (url.contains('sbw_interval')) {
        return (200, _list([_pastWarning(46), _pastWarning(47)]));
      }
      if (url.contains('emergencies')) {
        return (
          200,
          _list([
            _feature({'year': 2024, 'wfo': 'TSA', 'eventid': 47})
          ])
        );
      }
      if (url.contains('FeatureServer/1/')) {
        return (
          200,
          _list([
            _path([
              [-96.5, 36.6],
              [-96.0, 36.8]
            ], 1700)
          ])
        );
      }
      if (url.contains('/2024.json')) {
        final at = _barnsdall.millisecondsSinceEpoch ~/ 1000;
        return (
          200,
          jsonEncode([
            [at, 'OK', 4, 36.6, -96.5, 36.8, -96, 40, 1700, 33, 2],
            [at, 'KS', 1, 37.5, -97, 37.6, -97, 5, 100, 0, 0],
            [at + 9999999, 'KS', 1, 37.5, -97, 37.6, -97, 5, 100, 0, 0],
          ])
        );
      }
      return web.normal(u);
    }

    test('May 6 and 7, 2024 show that outbreak, each tornado once', () {
      withHistory((time, c) {
        web.reply = reply;
        c
          ..setHistory(true)
          ..history.setDates(DateTime(2024, 5, 6), DateTime(2024, 5, 7));
        time.elapse(const Duration(seconds: 2));
        expect(c.history.title, 'May 6 – 7, 2024');
        final titles = c.tornadoesIn(_plains).map((i) => i.title).toList()
          ..sort();
        expect(titles, [
          'Past tornado emergency',
          'Past tornado warning',
          'Tornado path, EF1',
          'Tornado path, EF4',
        ]);
        expect(c.historyStatus(HistoryPart.warnings), '2 in the US.');
        expect(web.count('farwarn.test/tornadoes/2024.json'), 1);
        // Chosen dates never change, so they aren't asked again
        final asked = web.asked.length;
        time.elapse(const Duration(hours: 2));
        expect(web.asked, hasLength(asked));
        expect(web.count('FeatureServer/2'), 0, reason: 'damage starts off');
      });
    });

    test('it starts off, hides radar and flights, and goes back to live', () {
      withHistory((time, c) {
        c
          ..setOn(MapLayerId.radar, true)
          ..setOn(MapLayerId.flights, true)
          ..setOn(MapLayerId.rivers, true);
        time.elapse(const Duration(seconds: 2));
        expect(c.history.on, isFalse);
        expect(c.showsRadar, isTrue);
        c.setHistory(true);
        time.elapse(const Duration(seconds: 2));
        expect(c.showsRadar, isFalse);
        expect(c.itemsIn(MapLayerId.flights, GeoArea.world), isEmpty);
        final radar = web.count('opengeo');
        final flights = web.count('adsb.lol');
        time.elapse(const Duration(minutes: 30));
        expect(web.count('opengeo'), radar);
        expect(web.count('adsb.lol'), flights);
        c.setHistory(false);
        time.elapse(const Duration(seconds: 2));
        expect(c.showsRadar, isTrue);
        expect(c.isOn(MapLayerId.flights), isTrue);
        expect(c.tornadoesIn(GeoArea.world), isEmpty);
      });
    });

    test('recent rotation says it is not available yet', () {
      withHistory((time, c) {
        c
          ..setHistory(true)
          ..history.setShown(HistoryPart.rotation, true);
        time.elapse(const Duration(seconds: 2));
        expect(c.historyStatus(HistoryPart.rotation),
            startsWith('Rotation not available yet.'));
        expect(web.count('nx3tvs'), 0);
        c.history.setRange(168);
        time.elapse(const Duration(seconds: 2));
        expect(web.count('nx3tvs'), 1);
        expect(c.historyStatus(HistoryPart.rotation),
            contains('Data ends about December 26.'));
      });
    });

    test('a request stopped while it waits for Iowa State is never sent', () {
      fakeAsync((time) {
        final web = FakeSources()..delay = const Duration(seconds: 1);
        final queue = IemQueue();
        final stop = Completer<void>();
        final never = Completer<void>();
        final answers = <String>[];
        void ask(String path, Future<void> aborted) => unawaited(queue
            .get(path, const {}, LayerRequest(web, aborted))
            .then((_) => answers.add(path), onError: (_) {}));
        ask('/first', never.future);
        ask('/second', stop.future);
        ask('/third', never.future);
        time.flushMicrotasks();
        stop.complete();
        time.elapse(const Duration(seconds: 5));
        expect(answers, ['/first', '/third']);
        expect(web.count('/second'), 0);
        expect(time.pendingTimers, isEmpty);
      });
    });

    test('Iowa State is asked one at a time, with two more tries', () {
      withHistory((time, c) {
        web
          ..delay = const Duration(seconds: 1)
          ..reply =
              (u) => u.host == 'iem.weather.im' ? (503, '') : web.normal(u);
        c.setHistory(true);
        time.elapse(const Duration(milliseconds: 500));
        expect(web.count('iem.weather.im'), 1);
        time.elapse(const Duration(seconds: 30));
        expect(web.count('iem.weather.im'), 6);
        expect(
            c.historyStatus(HistoryPart.warnings), 'Not available right now.');
        expect(c.history.hasFailed(HistoryPart.paths), isFalse,
            reason: 'other sources still work');
        web.reply = null;
        c.history.retry(HistoryPart.warnings);
        time.elapse(const Duration(seconds: 5));
        expect(c.historyStatus(HistoryPart.warnings),
            'No tornado warnings ended in this time.');
      });
    });

    test('nothing is asked while the map can\'t be seen', () {
      withHistory((time, c) {
        c.setHistory(true);
        time.elapse(const Duration(seconds: 2));
        c.setRunning(false);
        final asked = web.asked.length;
        time.elapse(const Duration(hours: 1));
        expect(web.asked, hasLength(asked));
        expect(time.pendingTimers, isEmpty);
      });
    });
  });

  group('flood zones', () {
    test('wait for zoom 13, then ask for one picture', () {
      fakeAsync((time) {
        final web = FakeSources();
        final c = MapLayerController(
            client: web, now: () => fakeNow, ownServer: web.ownServer)
          ..setRunning(true)
          ..setView(const GeoArea(-81.2, 33.9, -81, 34.1), 11)
          ..setOn(MapLayerId.floodZones, true);
        time.elapse(const Duration(seconds: 2));
        expect(web.asked, isEmpty);
        expect(c.statusOf(MapLayerId.floodZones), 'Zoom in to see flood zones');
        c.setView(const GeoArea(-81.02, 34, -81, 34.02), 14);
        time.elapse(const Duration(seconds: 2));
        expect(web.asked.single.host, 'hazards.fema.gov');
        expect(c.floodPicture, isNotNull);
        c.dispose();
        time.flushMicrotasks();
      });
    });

    test('zones are explained in plain words', () {
      String title(String zone, [String detail = '']) =>
          floodZone(zone, detail, const LatLng(34, -81)).title;
      expect(title('AE', 'FLOODWAY'), 'Floodway');
      expect(title('AE'), 'High flood risk');
      expect(title('VE'), 'High flood risk, with waves');
      expect(title('X', '0.2 PCT ANNUAL CHANCE FLOOD HAZARD'),
          'Moderate flood risk');
      expect(title('X', 'AREA OF MINIMAL FLOOD HAZARD'), 'Low flood risk');
      expect(floodZone('AE', '', const LatLng(34, -81)).note,
          startsWith('Not for insurance decisions.'));
    });
  });

  test('map style changes keep road names and hide nothing by accident', () {
    Map<String, dynamic> style() => {
          'version': 8,
          'layers': [
            {'id': 'water', 'type': 'fill'},
            {
              'id': 'boundary_state',
              'type': 'line',
              'paint': {'line-color': 'red'}
            },
            {
              'id': 'place_city',
              'type': 'symbol',
              'layout': {'text-field': '{name}', 'text-size': 12}
            },
          ],
        };
    List<String> ids(MapStyleLook look) => [
          for (final l in adjustMapStyle(style(), look)['layers'] as List)
            (l as Map)['id'] as String,
        ];
    expect(ids(MapStyleLook.dark), ['water', 'boundary_state', 'place_city']);
    expect(ids(MapStyleLook.names), ['boundary_state', 'place_city']);
  });

  test('saved background maps move to the nearest one', () {
    expect(MapBasemap.saved('darkCanvas'), MapBasemap.dark);
    expect(MapBasemap.saved('satelliteTopo'), MapBasemap.satellite);
    expect(MapBasemap.saved('street'), MapBasemap.street);
    expect(MapBasemap.saved('nonsense'), isNull);
  });

  test('flight estimates match the plan', () {
    for (final (seconds, hours) in [
      (10, '833'),
      (15, '1,250'),
      (30, '2,500'),
      (60, '5,000')
    ]) {
      expect(monthlyEstimate(seconds), contains(hours));
    }
  });

  group('on screen', () {
    late FakeSources web;
    late MapLayerController layers;

    setUp(() async {
      SettingsStore.instance.resetForTesting();
      FlutterSecureStorage.setMockInitialValues({});
      await ApiService.setAuthToken('valid-token');
      web = FakeSources();
      layers = MapLayerController(
          client: web, now: () => fakeNow, ownServer: web.ownServer);
      DatabaseService.getFacilitiesOverride = () async => const [
            Facility(
                id: 'f1', name: 'Home', lat: 36.2, lon: -96.1, state: 'OK'),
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

    testWidgets('a map that starts without a size still shows its locations',
        (tester) async {
      tester.view
        ..physicalSize = Size.zero
        ..devicePixelRatio = 1;
      addTearDown(tester.view.reset);
      await tester.pumpWidget(MaterialApp(
        theme: MissionControlTheme.darkTheme,
        home: MapScreen(
            isActive: true,
            tileProvider: MemoryTiles(),
            layerController: layers),
      ));
      await tester.pump(const Duration(milliseconds: 300));
      tester.view.physicalSize = const Size(400, 800);
      for (var i = 0; i < 4; i++) {
        await tester.pump(const Duration(milliseconds: 300));
      }
      expect(
          find.descendant(
              of: find.byKey(const Key('map_facility_layer')),
              matching: find.byIcon(Icons.business)),
          findsOneWidget);
      await tester.pumpWidget(const SizedBox());
      layers.dispose();
    });

    for (final size in const [
      Size(320, 568),
      Size(412, 915),
      Size(915, 412),
      Size(1280, 800),
    ]) {
      for (final scale in const [1.0, 2.0]) {
        testWidgets(
            'history fits ${size.width.toInt()}x${size.height.toInt()} at '
            '${scale}x text', (tester) async {
          tester.view
            ..physicalSize = size
            ..devicePixelRatio = 1;
          tester.platformDispatcher.textScaleFactorTestValue = scale;
          addTearDown(tester.view.reset);
          addTearDown(tester.platformDispatcher.clearTextScaleFactorTestValue);
          await tester.pumpWidget(MaterialApp(
            theme: MissionControlTheme.darkTheme,
            home: MapScreen(
                isActive: true,
                tileProvider: MemoryTiles(),
                layerController: layers),
          ));
          Future<void> settle() async {
            for (var i = 0; i < 4; i++) {
              await tester.pump(const Duration(milliseconds: 300));
            }
          }

          Future<void> tap(String key) async {
            await tester.ensureVisible(find.byKey(Key(key)));
            await settle();
            await tester.tap(find.byKey(Key(key)));
            await settle();
          }

          await settle();
          await tap('map_layers_button');
          await tester.ensureVisible(find.byKey(const Key('map_time_switch')));
          await settle();
          await tester.tap(find.text('History'));
          await settle();
          expect(layers.history.on, isTrue);
          for (final part in HistoryPart.values) {
            await tester
                .ensureVisible(find.byKey(Key('map_history_${part.name}')));
            await tester.pump();
          }
          await tap('map_history_168');
          expect(layers.history.hours, 168);
          final closes = find.byKey(const Key('map_layers_close_button'));
          if (closes.evaluate().isEmpty) {
            Navigator.of(
                    tester.element(find.byKey(const Key('map_layers_panel'))))
                .pop();
            await settle();
          } else {
            await tap('map_layers_close_button');
          }
          expect(find.byKey(const Key('map_history_banner')), findsOneWidget);
          expect(find.textContaining('the last'), findsWidgets);
          await tap('map_back_to_live');
          expect(layers.history.on, isFalse);
          expect(find.byKey(const Key('map_history_banner')), findsNothing);
          expect(tester.takeException(), isNull);
          await tester.pumpWidget(const SizedBox());
          layers.dispose();
        });
      }
    }

    for (final scale in const [1.0, 2.0]) {
      testWidgets(
          'an admin picks the flight source and adds a key, at ${scale}x',
          (tester) async {
        tester.view
          ..physicalSize = const Size(320, 568)
          ..devicePixelRatio = 1;
        tester.platformDispatcher.textScaleFactorTestValue = scale;
        addTearDown(tester.view.reset);
        addTearDown(tester.platformDispatcher.clearTextScaleFactorTestValue);
        var flights = <String, dynamic>{
          'source': 'adsblol',
          'refreshSeconds': 30,
          'apiKey': {'configured': false},
        };
        final sent = <Map<String, dynamic>>[];
        ApiService.getJsonOverride = (path) async => switch (path) {
              '/api/admin/feeds' => {
                  'feeds': {'feeds': <String, dynamic>{}, 'flights': flights}
                },
              '/api/map/settings' => {
                  'flights': {
                    'usage': {
                      'used': 300,
                      'limit': 300000,
                      'remaining': 299700,
                      'period': 'month'
                    }
                  }
                },
              _ => <String, dynamic>{},
            };
        ApiService.putJsonOverride = (path, body) async {
          final change = body['flights'] as Map<String, dynamic>;
          sent.add(change);
          flights = {
            ...flights,
            ...change,
            'apiKey': {
              'configured': change['apiKey'] != null,
              'hint': '…1234',
            },
          };
          return {
            'success': true,
            'feeds': {'feeds': <String, dynamic>{}, 'flights': flights},
          };
        };
        addTearDown(() {
          ApiService.getJsonOverride = null;
          ApiService.putJsonOverride = null;
        });
        await tester.pumpWidget(MaterialApp(
          theme: MissionControlTheme.darkTheme,
          home: const Scaffold(body: MapDataTabContent(isAdmin: true)),
        ));
        await tester.pumpAndSettle();
        Future<void> tap(String key) async {
          await tester.ensureVisible(find.byKey(Key(key)));
          await tester.pumpAndSettle();
          await tester.tap(find.byKey(Key(key)));
          await tester.pumpAndSettle();
        }

        expect(
            find.byKey(const Key('settings_flight_refresh_10')), findsNothing,
            reason: 'adsb.lol is never asked that often');
        await tap('settings_flights_flyitaly');
        expect(sent.last, {'source': 'flyitaly', 'refreshSeconds': 15});
        expect(
            find.textContaining('keep coming from adsb.lol'), findsOneWidget);
        expect(find.textContaining('1,250'), findsWidgets);
        await tap('settings_flight_refresh_10');
        expect(sent.last, {'refreshSeconds': 10});

        await tester
            .ensureVisible(find.byKey(const Key('settings_flight_key')));
        await tester.enterText(
            find.byKey(const Key('settings_flight_key')), 'made-up-1234');
        await tap('settings_flight_key_save');
        expect(sent.last, {
          'apiKey': {'value': 'made-up-1234'}
        });
        expect(find.text('made-up-1234'), findsNothing,
            reason: 'the key is never shown again');
        expect(tester.takeException(), isNull);
      });
    }

    testWidgets('people who aren\'t admins don\'t see the flight key',
        (tester) async {
      tester.view
        ..physicalSize = const Size(320, 568)
        ..devicePixelRatio = 1;
      addTearDown(tester.view.reset);
      await tester.pumpWidget(MaterialApp(
        theme: MissionControlTheme.darkTheme,
        home: const Scaffold(body: MapDataTabContent(isAdmin: false)),
      ));
      await tester.pumpAndSettle();
      expect(find.byKey(const Key('settings_flight_key')), findsNothing);
      await tester.tap(find.byKey(const Key('settings_storms_strong')));
      await tester.pumpAndSettle();
      expect(MapPreferences.stormStrength.value, StormStrength.strong);
      await tester.ensureVisible(find.textContaining('insurance'));
      expect(tester.takeException(), isNull);
    });
  });
}
