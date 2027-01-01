// client/lib/services/map_layers/tornado_sources.dart
// Live and past tornado data, straight from NOAA and Iowa State. Only the rotating storms come through FarWarn's server,
// because NOAA's file is too large for phones. The website reads the same sources in the same way.

import 'dart:async';
import 'dart:convert';
import 'dart:math' as math;

import 'package:flutter/foundation.dart';
import 'package:intl/intl.dart';
import 'package:http/http.dart' as http;
import 'package:latlong2/latlong.dart';

import '../../utils/geo_shapes.dart';
import 'flight_source.dart' show withCommas;
import 'map_geometry.dart';
import 'map_layer_http.dart';
import 'map_layer_models.dart';
import 'map_layer_sources.dart';

const String _iem = 'iem.weather.im';
const String _mapServices = 'mapservices.weather.noaa.gov';

/// NOAA publishes past rotation about this late.
const Duration rotationDelay = Duration(days: 4);

/// A damage area wider than this many path widths isn't an outline of the tornado's track.
const double _damageWidthLimit = 1.5;

const String _iemCredit =
    'National Weather Service, through Iowa State University.';

DateTime? _date(Object? value) => value is num
    ? DateTime.fromMillisecondsSinceEpoch(value.round(), isUtc: true)
    : DateTime.tryParse('${value ?? ''}')?.toUtc();

/// "202405061635" in UTC, as Iowa State and the Storm Prediction Center write times.
DateTime? _compact(Object? value) {
  final m =
      RegExp(r'^(\d{4})(\d\d)(\d\d)(\d\d)(\d\d)$').firstMatch('${value ?? ''}');
  if (m == null) return null;
  final n = [for (var i = 1; i < 6; i++) int.parse(m[i]!)];
  return DateTime.utc(n[0], n[1], n[2], n[3], n[4]);
}

String _minute(DateTime t) =>
    '${t.toUtc().toIso8601String().substring(0, 16)}Z';

String shortTime(DateTime t) {
  final local = t.toLocal();
  return DateFormat(local.year == DateTime.now().year
          ? 'MMM d, h:mm a'
          : 'MMM d, y, h:mm a')
      .format(local);
}

List<Map<String, dynamic>> _featuresOf(String body) {
  final data = jsonDecode(body);
  final list = data is Map ? data['features'] : null;
  if (list is! List) throw const FormatException('Unexpected answer');
  return [
    for (final f in list)
      if (f is Map && f['properties'] is Map) Map<String, dynamic>.from(f),
  ];
}

LatLng _middle(List<MapArea> areas) =>
    boundsOf(areas.expand((a) => a.outerRing)).center;

/// Large replies are read in the background, so the map doesn't stutter.
Future<R> _read<A, R>(R Function(A) parse, A input, int size) async =>
    size > 200000 ? await compute(parse, input) : parse(input);

const List<String> _levelNames = [
  'Tornado watch',
  'Tornado warning',
  'PDS tornado warning',
  'Tornado emergency',
];
const List<String> _levelNotes = [
  'Tornadoes are possible in this area.',
  '',
  'A particularly dangerous situation.',
  'The Weather Service\'s most serious tornado warning.',
];

MapItem _alert({
  required String id,
  required int level,
  required List<MapArea> areas,
  DateTime? issued,
  DateTime? ends,
  bool past = false,
  String number = '',
  List<(String, String)> facts = const [],
  String? note,
}) {
  final name = '${_levelNames[level]}$number';
  final about = note ?? _levelNotes[level];
  return MapItem(
    id: id,
    layer: MapLayerId.tornadoAlerts,
    point: _middle(areas),
    title: past
        ? 'Past ${name.startsWith('PDS') ? name : name.replaceFirst('T', 't')}'
        : name,
    facts: [
      if (issued != null) ('Issued', shortTime(issued)),
      if (ends != null) (past ? 'Ended' : 'Until', shortTime(ends)),
      for (final f in facts)
        if (f.$2.isNotEmpty) f,
    ],
    note: [
      if (about.isNotEmpty) about,
      past ? _iemCredit : 'National Weather Service.',
    ].join(' '),
    polygons: areas,
    until: past ? null : ends,
    strong: level > 1,
    mark: TornadoMark(
      level == 0 ? TornadoKind.watch : TornadoKind.warning,
      level: level,
      past: past,
      badge: switch (level) { 2 => 'PDS', 3 => 'EMERGENCY', _ => null },
      rank: level * 1000,
    ),
  );
}

// --- Live ---

class TornadoAlertSource extends MapLayerSource {
  final DateTime Function() now;
  TornadoAlertSource({this.now = DateTime.now});

  @override
  MapLayerId get id => MapLayerId.tornadoAlerts;
  @override
  Duration get every => const Duration(minutes: 1);

  @override
  Future<LayerData> load(
      GeoArea area, GeoArea view, LayerRequest request) async {
    final replies = await Future.wait([
      request.get(Uri.https(_mapServices,
          '/eventdriven/rest/services/WWA/watch_warn_adv/MapServer/1/query', {
        'where': "phenom='TO' AND sig='A'",
        'outFields': 'objectid,cap_id,event,issuance,expiration,ends',
        'geometryPrecision': '3',
        'maxAllowableOffset': '0.005',
        'outSR': '4326',
        'f': 'geojson',
      })),
      request.get(
          Uri.https('api.weather.gov', '/alerts/active',
              {'event': 'Tornado Warning'}),
          accept: 'application/geo+json'),
    ]);
    return LayerData([
      ...parseWarnings(replies[1], now()),
      ...parseWatches(replies[0], now()),
    ]);
  }

  static List<MapItem> parseWatches(String body, DateTime now) => [
        for (final f in _featuresOf(body))
          if (geoAreas(f['geometry']) case final areas when areas.isNotEmpty)
            if (_date(f['properties']['ends']) ??
                    _date(f['properties']['expiration'])
                case final DateTime ends when ends.isAfter(now))
              _alert(
                id: 'watch-${f['properties']['cap_id']}-${f['properties']['objectid']}',
                level: 0,
                areas: areas,
                issued: _date(f['properties']['issuance']),
                ends: ends,
                number: switch (int.tryParse('${f['properties']['event']}')) {
                  final int n => ' $n',
                  _ => '',
                },
              ),
      ];

  static List<MapItem> parseWarnings(String body, DateTime now) {
    final items = <MapItem>[];
    for (final f in _featuresOf(body)) {
      final p = f['properties'] as Map;
      final areas = geoAreas(f['geometry']);
      final ends = _date(p['ends']) ?? _date(p['expires']);
      if (areas.isEmpty ||
          p['status'] == 'Test' ||
          (ends != null && !ends.isAfter(now))) {
        continue;
      }
      final parameters = p['parameters'];
      String tag(String name) {
        final v = parameters is Map ? parameters[name] : null;
        return v is List && v.isNotEmpty ? '${v.first}' : '';
      }

      final hail = tag('maxHailSize').replaceAll(RegExp(r' ?in$'), '');
      items.add(_alert(
        id: '${p['id'] ?? f['id']}',
        level: switch (tag('tornadoDamageThreat').toUpperCase()) {
          'CATASTROPHIC' => 3,
          'CONSIDERABLE' => 2,
          _ => 1,
        },
        areas: areas,
        issued: _date(p['sent']),
        ends: ends,
        facts: [
          (
            'Tornado',
            tag('tornadoDetection').toUpperCase().contains('OBSERVED')
                ? 'Confirmed'
                : 'Indicated by radar'
          ),
          (
            'Hail',
            (double.tryParse(hail) ?? 0) > 0 ? 'Up to $hail inches' : ''
          ),
          ('Area', '${p['areaDesc'] ?? ''}'),
          ('Office', '${p['senderName'] ?? ''}'),
        ],
      ));
    }
    return items;
  }
}

class StormRotationSource extends MapLayerSource {
  final Future<Map<String, dynamic>?> Function(String path) _ownServer;
  StormRotationSource(this._ownServer);

  @override
  MapLayerId get id => MapLayerId.stormRotation;
  @override
  Duration get every => const Duration(minutes: 2);

  /// Storms move too fast for older positions to help.
  @override
  Duration get hideAfter => const Duration(minutes: 20);

  @override
  Future<LayerData> load(
      GeoArea area, GeoArea view, LayerRequest request) async {
    final reply = await _ownServer('/api/map/storms');
    if (reply == null || reply['storms'] is! List) {
      throw const LayerRequestException(502);
    }
    return LayerData(parse(reply));
  }

  static List<MapItem> parse(Map<String, dynamic> reply) {
    final time = _date(reply['time']);
    final items = <MapItem>[];
    for (final s in reply['storms'] as List) {
      if (s is! Map) continue;
      final center = geoLine([s['center']]).firstOrNull;
      final ring = geoLine(s['ring']);
      if (center == null || ring.length < 3) continue;
      int number(String key) => (geoNumber(s[key]) ?? 0).round();
      final level = number('level').clamp(0, 2);
      final mph = number('mph');
      final toward = geoNumber(s['toward']);
      final moving = toward != null && mph >= 3;
      final hail = geoNumber(s['hailInches']) ?? 0;
      items.add(MapItem(
        id: 'storm-${s['id']}',
        layer: MapLayerId.stormRotation,
        point: center,
        title: const [
          'Storm',
          'Rotating storm',
          'Storm with strong rotation'
        ][level],
        facts: [
          ('Tornado chance', '${number('tornado')}% in the next hour'),
          (
            'Rotation',
            const ['Little or none', 'Rotating', 'Strong rotation'][level]
          ),
          (
            'Moving',
            moving ? '${compassName(toward)} at $mph mph' : 'Hardly moving'
          ),
          ('Hail chance', '${number('hail')}%'),
          ('Damaging wind chance', '${number('wind')}%'),
          if (hail >= 0.25) ('Hail size', 'About $hail inches'),
        ],
        time: time,
        note: 'Computer estimate from radar, not a warning. NOAA ProbSevere.',
        strong: level == 2,
        polygons: [(outerRing: ring, holes: const [])],
        mark: TornadoMark(
          TornadoKind.storm,
          level: level,
          trail: geoLine(s['trail']).reversed.toList(),
          // Where it may be in 30 minutes
          ahead:
              moving ? pointToward(center, toward, math.max(4, mph / 2)) : null,
          badge: number('tornado') >= 5 ? '${number('tornado')}%' : null,
          rank: level * 1000.0 + number('tornado'),
        ),
      ));
    }
    return items;
  }
}

class TornadoReportSource extends MapLayerSource {
  static const Duration _pathsEvery = Duration(minutes: 30);
  final DateTime Function() now;
  final IemQueue _queue;
  List<MapItem>? _paths;
  DateTime? _pathsAt;
  TornadoReportSource(this._queue, {this.now = DateTime.now});

  @override
  MapLayerId get id => MapLayerId.tornadoReports;
  @override
  Duration get every => const Duration(minutes: 5);

  @override
  Future<LayerData> load(
      GeoArea area, GeoArea view, LayerRequest request) async {
    final at = now();
    var pathsFailed = false;
    Future<void> paths() async {
      if (_pathsAt != null && at.difference(_pathsAt!) < _pathsEvery) return;
      try {
        _paths = await loadSurveyedPaths(
            at.subtract(const Duration(days: 7)), at, request);
        _pathsAt = at;
      } catch (_) {
        pathsFailed = true;
      }
    }

    final (reports, _) = await (
      _queue.get(
          '/cgi-bin/request/gis/lsr.py',
          {
            'sts': _minute(at.subtract(const Duration(days: 1))),
            'ets': _minute(at),
            'type': 'TORNADO',
            'fmt': 'csv',
          },
          request),
      paths(),
    ).wait;
    return LayerData(
      [..._paths ?? const [], ...parseReports(reports)],
      note: pathsFailed ? 'Surveyed paths couldn\'t be updated.' : null,
    );
  }

  /// The file is simple CSV, with quotes around remarks that hold commas. With no reports, it still has its first row.
  static List<MapItem> parseReports(String text) {
    if (!text.startsWith('VALID')) {
      throw const FormatException('Unexpected answer');
    }
    final rows = parseCsv(text);
    final names = rows.first;
    return [
      for (final row in rows.skip(1))
        if (row.length == names.length)
          if (_report(Map.fromIterables(names, row)) case final item?) item,
    ];
  }

  static MapItem? _report(Map<String, String> r) {
    final at = _compact(r['VALID']);
    final point = geoPosition(r['LAT'], r['LON']);
    if (at == null || point == null || r['TYPETEXT'] != 'TORNADO') return null;
    final remark = r['REMARK'] ?? '';
    return MapItem(
      id: 'report-${r['VALID']}-${r['LAT']}-${r['LON']}',
      layer: MapLayerId.tornadoReports,
      point: point,
      title: 'Tornado report',
      facts: [
        ('Place', r['CITY'] ?? ''),
        (
          'County',
          [r['COUNTY'] ?? '', r['STATE'] ?? '']
              .where((t) => t.isNotEmpty)
              .join(', ')
        ),
        ('Reported by', r['SOURCE'] ?? ''),
        if (remark.isNotEmpty && remark != 'None') ('Said', remark),
      ],
      time: at,
      timeLabel: 'Reported',
      note: 'Early report, not yet confirmed by a survey. $_iemCredit',
      mark: TornadoMark(TornadoKind.report,
          rank: 9000 + at.millisecondsSinceEpoch / 1e12),
    );
  }

  static List<List<String>> parseCsv(String text) {
    final rows = <List<String>>[];
    var row = <String>[];
    final cell = StringBuffer();
    var quoted = false;
    void endCell() {
      row.add(cell.toString());
      cell.clear();
    }

    for (var i = 0; i < text.length; i++) {
      final c = text[i];
      if (quoted) {
        if (c != '"') {
          cell.write(c);
        } else if (i + 1 < text.length && text[i + 1] == '"') {
          cell.write(c);
          i++;
        } else {
          quoted = false;
        }
      } else if (c == '"') {
        quoted = true;
      } else if (c == ',') {
        endCell();
      } else if (c == '\n') {
        endCell();
        rows.add(row);
        row = [];
      } else if (c != '\r') {
        cell.write(c);
      }
    }
    if (cell.isNotEmpty || row.isNotEmpty) {
      endCell();
      rows.add(row);
    }
    return rows;
  }
}

class TornadoOutlookSource extends MapLayerSource {
  int day = 1;

  @override
  MapLayerId get id => MapLayerId.tornadoOutlook;
  @override
  Duration get every => const Duration(minutes: 30);

  @override
  Future<LayerData> load(
      GeoArea area, GeoArea view, LayerRequest request) async {
    final wanted = day;
    final body = await request.get(Uri.https(
        _mapServices,
        '/vector/rest/services/outlooks/SPC_wx_outlks/MapServer/'
        '${wanted == 2 ? 11 : 3}/query',
        {
          'where': '1=1',
          'outFields': '*',
          'geometryPrecision': '3',
          'outSR': '4326',
          'f': 'geojson',
        }));
    return LayerData(parse(body, wanted));
  }

  static List<MapItem> parse(String body, int day) {
    final items = <MapItem>[];
    for (final f in _featuresOf(body)) {
      final p = f['properties'] as Map;
      final chance = ((geoNumber(p['label']) ?? 0) * 100).round();
      final areas = geoAreas(f['geometry']);
      if (chance <= 0 || areas.isEmpty) continue;
      final stroke =
          RegExp(r'^#([0-9a-fA-F]{6})$').firstMatch('${p['stroke']}');
      final starts = _compact(p['valid']);
      final ends = _compact(p['expire']);
      items.add(MapItem(
        id: 'outlook-$day-$chance',
        layer: MapLayerId.tornadoOutlook,
        point: _middle(areas),
        title: 'Tornado outlook, $chance%',
        facts: [
          ('For', day == 2 ? 'Tomorrow' : 'Today'),
          if (starts != null) ('From', shortTime(starts)),
          if (ends != null) ('Until', shortTime(ends)),
        ],
        note: 'About a $chance in 100 chance of a tornado within 25 miles of '
            'any point here. Even 5% is well above a normal day. Storm '
            'Prediction Center.',
        polygons: areas,
        until: ends,
        color: stroke == null ? null : int.parse(stroke[1]!, radix: 16),
        mark: TornadoMark(TornadoKind.outlook,
            badge: '$chance%', rank: chance.toDouble()),
      ));
    }
    return items;
  }
}

// --- Paths, live and past ---

const Map<String, int> _ratings = {
  'EFU': -1,
  'UNKNOWN': -1,
  'EF0': 0,
  'EF1': 1,
  'EF2': 2,
  'EF3': 3,
  'EF4': 4,
  'EF5': 5,
};

String efName(int ef) => ef >= 0 ? 'EF$ef' : 'EF unknown';

const List<String> _damageWords = [
  'Light',
  'Moderate',
  'Considerable',
  'Severe',
  'Devastating',
  'Incredible',
];

String _count(num n) => n > 0 ? withCommas(n) : 'None reported';

MapItem _path({
  required String id,
  required int ef,
  required List<LatLng> line,
  required DateTime started,
  required bool surveyed,
  DateTime? ended,
  double? miles,
  int? yards,
  int? mph,
  int injuries = 0,
  int deaths = 0,
  String comments = '',
}) =>
    MapItem(
      id: id,
      layer: MapLayerId.tornadoReports,
      point: line.first,
      title: 'Tornado path, ${efName(ef)}',
      facts: [
        ('Started', shortTime(started)),
        if (ended != null) ('Ended', shortTime(ended)),
        ('Damage', ef >= 0 ? _damageWords[ef] : 'Rating not known'),
        if (mph != null && mph > 0) ('Top wind', '$mph mph (estimated)'),
        if (miles != null && miles > 0)
          (
            'Length',
            '${miles < 10 ? miles.toStringAsFixed(1) : miles.round()} miles'
          ),
        if (yards != null && yards > 0)
          ('Widest', '${withCommas(yards)} yards'),
        ('Injuries', _count(injuries)),
        ('Deaths', _count(deaths)),
        if (comments.isNotEmpty)
          (
            'Survey',
            comments.length > 400 ? '${comments.substring(0, 400)}…' : comments
          ),
      ],
      time: started,
      note: surveyed
          ? 'National Weather Service damage survey. Details can change.'
          : 'Drawn as a straight line from start to end. The real path may '
              'have curved. Storm Prediction Center tornado list.',
      strong: ef >= 3,
      line: line,
      mark: TornadoMark(
        TornadoKind.path,
        ef: ef,
        surveyed: surveyed,
        yards: yards,
        badge: ef >= 0 ? 'EF$ef' : 'EF?',
        rank: ef * 1000.0 + (miles ?? 0),
      ),
    );

/// All parts of a path in order. Surveys sometimes draw one in pieces.
List<LatLng> _lineOf(Object? geometry) {
  if (geometry is! Map) return const [];
  final c = geometry['coordinates'];
  if (geometry['type'] != 'MultiLineString') return geoLine(c);
  return [
    if (c is List)
      for (final part in c) ...geoLine(part),
  ];
}

List<MapItem> parseSurveyedPaths(String body) {
  final items = <MapItem>[];
  for (final f in _featuresOf(body)) {
    final p = f['properties'] as Map;
    final scale = '${p['efscale'] ?? 'UNKNOWN'}';
    final ef = _ratings[scale]; // "TSTM/Wind" damage isn't a tornado
    final line = _lineOf(f['geometry']);
    final started = _date(p['starttime']) ?? _date(p['stormdate']);
    if (ef == null || line.isEmpty || started == null) continue;
    items.add(_path(
      id: 'path-${p['globalid'] ?? p['objectid']}',
      ef: ef,
      line: line,
      started: started,
      surveyed: true,
      ended: _date(p['endtime']),
      miles: geoNumber(p['length']),
      yards: geoNumber(p['width'])?.round(),
      mph: geoNumber(p['maxwind'])?.round(),
      injuries: geoNumber(p['injuries'])?.round() ?? 0,
      deaths: geoNumber(p['fatalities'])?.round() ?? 0,
      comments: '${p['comments'] ?? ''}'.trim(),
    ));
  }
  return items;
}

/// Surveyed paths (1) or damage areas (2), 2,000 at a time.
Future<List<String>> _surveys(int layer, DateTime start, DateTime end,
    String fields, LayerRequest request) async {
  String stamp(DateTime t) =>
      "TIMESTAMP '${t.toUtc().toIso8601String().substring(0, 19).replaceFirst('T', ' ')}'";
  final pages = <String>[];
  while (true) {
    final body = await request.get(Uri.https(
        'services.dat.noaa.gov',
        '/arcgis/rest/services/nws_damageassessmenttoolkit/DamageViewer/'
            'FeatureServer/$layer/query',
        {
          'where':
              'stormdate >= ${stamp(start)} AND stormdate <= ${stamp(end)}',
          'outFields': fields,
          'geometryPrecision': '4',
          'outSR': '4326',
          'orderByFields': 'objectid',
          'resultOffset': '${pages.length * 2000}',
          'resultRecordCount': '2000',
          'f': 'geojson',
        }));
    pages.add(body);
    if ('"Feature"'.allMatches(body).length < 2000) return pages;
  }
}

Future<List<MapItem>> loadSurveyedPaths(
    DateTime start, DateTime end, LayerRequest request) async {
  final pages = await _surveys(
      1,
      start,
      end,
      'objectid,globalid,efscale,stormdate,starttime,endtime,length,width,'
      'maxwind,injuries,fatalities,comments',
      request);
  return [
    for (final page in pages)
      ...await _read(parseSurveyedPaths, page, page.length),
  ];
}

// --- History ---

/// Iowa State sometimes doesn't answer. One request at a time, with two more tries. One stopped while waiting isn't sent.
class IemQueue {
  Future<void>? _last;

  Future<String> get(
      String path, Map<String, String> query, LayerRequest request) {
    final done = Completer<String>();
    final before = _last;
    late final Future<void> mine;
    mine = done.future.then((_) {}, onError: (_) {}).whenComplete(() {
      if (identical(_last, mine)) _last = null;
    });
    _last = mine;
    var stopped = false;
    unawaited(request.aborted.then((_) => stopped = true));
    unawaited(() async {
      if (before != null) await before;
      if (stopped) {
        done.completeError(http.RequestAbortedException());
        return;
      }
      for (var attempt = 1;; attempt++) {
        try {
          done.complete(
              await request.get(Uri.https(_iem, path, query), accept: '*/*'));
          return;
        } catch (e, stack) {
          if (attempt == 3 || stopped) {
            done.completeError(e, stack);
            return;
          }
          await Future<void>.delayed(Duration(seconds: attempt));
        }
      }
    }());
    return done.future;
  }
}

String _warningKey(Map<dynamic, dynamic> p) =>
    '${p['year']}-${p['wfo']}-${p['eventid']}';

/// One outline per warning, as first issued. Warnings still in effect belong to the live map.
List<MapItem> parsePastWarnings((String, Set<String>, DateTime) input) {
  final (body, emergencies, now) = input;
  final items = <String, MapItem>{};
  for (final f in _featuresOf(body)) {
    final p = f['properties'] as Map;
    final key = _warningKey(p);
    final ended = _date(p['utc_expire']);
    final areas = geoAreas(f['geometry']);
    if (p['phenomena'] != 'TO' ||
        p['significance'] != 'W' ||
        areas.isEmpty ||
        items.containsKey(key) ||
        ended == null ||
        ended.isAfter(now)) {
      continue;
    }
    items[key] = _alert(
      id: 'past-warning-$key',
      level: emergencies.contains(key) ? 3 : 1,
      areas: areas,
      issued: _date(p['utc_issue']),
      ends: ended,
      past: true,
      facts: [
        ('Area', '${p['locations'] ?? ''}'),
        ('Office', '${p['wfo'] ?? ''}'),
      ],
    );
  }
  return items.values.toList();
}

List<MapItem> parsePastWatches(String body, DateTime now) => [
      for (final f in _featuresOf(body))
        if (f['properties']['TYPE'] == 'TOR')
          if (_compact(f['properties']['EXPIRE']) case final DateTime ended
              when !ended.isAfter(now))
            if (geoAreas(f['geometry']) case final areas when areas.isNotEmpty)
              _alert(
                id: 'past-watch-${f['properties']['ISSUE']}-${f['properties']['NUM']}',
                level: 0,
                areas: areas,
                issued: _compact(f['properties']['ISSUE']),
                ends: ended,
                past: true,
                number: ' ${f['properties']['NUM']}',
                note: 'This outline is approximate. It isn\'t the exact list '
                    'of counties.',
              ),
    ];

/// A row of the yearly files (see scripts/build-tornado-history.mjs).
MapItem parseListedTornado(List<dynamic> row) {
  double at(int i) => (row[i] as num).toDouble();
  final start = LatLng(at(3), at(4));
  final end = LatLng(at(5), at(6));
  return _path(
    id: 'listed-${row[0]}-${row[3]}-${row[4]}',
    ef: at(2).round(),
    line: [start, if (end != start) end],
    started: DateTime.fromMillisecondsSinceEpoch((row[0] as int) * 1000,
        isUtc: true),
    surveyed: false,
    miles: at(7),
    yards: at(8).round(),
    injuries: at(9).round(),
    deaths: at(10).round(),
  );
}

/// Drops listed tornadoes that a surveyed path already shows: within 30 minutes, and close to it.
List<MapItem> withoutDuplicates(List<MapItem> surveyed, List<MapItem> listed) =>
    [
      for (final t in listed)
        if (!surveyed.any((path) =>
            path.time!.difference(t.time!).abs() <=
                const Duration(minutes: 30) &&
            path.line.any((p) => distanceMiles(p, t.point) < 3)))
          t,
    ];

/// Only areas that follow a surveyed path and are about as wide as it.
List<MapItem> matchDamageAreas((List<String>, List<MapItem>) input) {
  final (pages, paths) = input;
  final surveyed =
      paths.where((p) => p.mark!.surveyed && (p.mark!.yards ?? 0) > 0).toList();
  final items = <MapItem>[];
  for (final f in pages.expand(_featuresOf)) {
    final ef = _ratings['${f['properties']['efscale']}'];
    final areas = geoAreas(f['geometry']);
    if (ef == null || areas.isEmpty) continue;
    final path = surveyed.where((p) {
      final along =
          areas.fold(0.0, (sum, a) => sum + insideLength(p.line, a.outerRing));
      if (along <= 0) return false;
      final size = areas.fold(0.0, (sum, a) => sum + ringArea(a.outerRing));
      return size / along <= p.mark!.yards! / 1760 * _damageWidthLimit;
    }).firstOrNull;
    if (path == null) continue;
    items.add(MapItem(
      id: 'damage-${f['properties']['globalid']}',
      layer: MapLayerId.tornadoReports,
      point: _middle(areas),
      title: 'Damage area, ${efName(ef)}',
      facts: [('Tornado', shortTime(path.time!))],
      note: 'Damage areas may be incomplete. National Weather Service damage '
          'survey.',
      polygons: areas,
      mark: TornadoMark(TornadoKind.damage, ef: ef, rank: ef.toDouble()),
    ));
  }
  return items;
}

/// NOAA's radar tornado signatures, the strongest for each 3 miles and 15 minutes.
List<MapItem> parsePastRotation(String body) {
  final data = jsonDecode(body);
  final list = data is Map ? data['result'] : null;
  if (list is! List) throw const FormatException('Unexpected answer');
  final kept = <(int, int, int), (int, MapItem)>{};
  for (final r in list) {
    if (r is! Map) continue;
    final m = RegExp(r'POINT \((-?[\d.]+) (-?[\d.]+)\)')
        .firstMatch('${r['SHAPE'] ?? ''}');
    final at = _date(r['ZTIME']);
    final point = m == null ? null : geoPosition(m[2], m[1]);
    if (at == null || point == null) continue;
    final mph = ((geoNumber(r['MXDV']) ?? 0) * 1.15078).round();
    final per = milesPerDegree(point.latitude);
    final key = (
      (point.longitude * per.lon / 3).round(),
      (point.latitude * per.lat / 3).round(),
      at.millisecondsSinceEpoch ~/ 900000,
    );
    if ((kept[key]?.$1 ?? -1) >= mph) continue;
    kept[key] = (
      mph,
      MapItem(
        id: 'rotation-${r['WSR_ID']}-${r['CELL_ID']}-${r['ZTIME']}',
        layer: MapLayerId.stormRotation,
        point: point,
        title: 'Radar tornado signature',
        facts: [
          ('Time', shortTime(at)),
          if (mph > 0) ('Wind change across it', '$mph mph'),
          ('Radar', '${r['WSR_ID'] ?? ''}'),
        ],
        note: 'Strong rotation seen by radar. It doesn\'t mean there was a '
            'tornado. NOAA National Centers for Environmental Information.',
        mark: TornadoMark(TornadoKind.rotation, rank: mph.toDouble()),
      )
    );
  }
  return [for (final k in kept.values) k.$2];
}

class PastTornadoes {
  final IemQueue _queue;
  final DateTime Function() now;

  /// The address of FarWarn's server, which holds the yearly lists as plain files.
  final Future<String> Function() serverAddress;
  Set<String>? _emergencies;
  final Map<int, List<dynamic>> _years = {};

  PastTornadoes(this._queue, this.serverAddress, {this.now = DateTime.now});

  Future<List<MapItem>> warnings(
      DateTime start, DateTime end, LayerRequest request) async {
    final body = await _queue.get(
        '/api/1/vtec/sbw_interval.geojson',
        {
          'begints': _minute(start),
          'endts': _minute(end),
          'ph': 'TO',
          'only_new': 'true',
        },
        request);
    final emergencies = _emergencies ??= {
      for (final f in _featuresOf(await _queue.get(
          '/api/1/nws/emergencies.geojson', const {}, request)))
        _warningKey(f['properties'] as Map),
    };
    return _read(parsePastWarnings, (body, emergencies, now()), body.length);
  }

  Future<List<MapItem>> watches(
          DateTime start, DateTime end, LayerRequest request) async =>
      parsePastWatches(
          await _queue.get(
              '/cgi-bin/request/gis/spc_watch.py',
              {
                'sts': _minute(start),
                'ets': _minute(end),
                'format': 'geojson',
              },
              request),
          now());

  Future<List<MapItem>> paths(
      DateTime start, DateTime end, LayerRequest request) async {
    final surveyed = loadSurveyedPaths(start, end, request);
    final listed = <MapItem>[];
    Future<void> lists() async {
      // The list is always a year behind
      for (var y = start.toUtc().year;
          y <= end.toUtc().year && y < now().toUtc().year;
          y++) {
        for (final row in await _year(y, request)) {
          final at = (row as List)[0] as int;
          if (at * 1000 >= start.millisecondsSinceEpoch &&
              at * 1000 <= end.millisecondsSinceEpoch) {
            listed.add(parseListedTornado(row));
          }
        }
      }
    }

    final (found, _) = await (surveyed, lists()).wait;
    return [...found, ...withoutDuplicates(found, listed)];
  }

  Future<List<dynamic>> _year(int year, LayerRequest request) async {
    if (_years[year] case final known?) return known;
    final base = (await serverAddress()).replaceAll(RegExp(r'/+$'), '');
    try {
      final body = await request.get(Uri.parse('$base/tornadoes/$year.json'));
      return _years[year] = jsonDecode(body) as List;
    } on LayerRequestException catch (e) {
      if (e.status == 404) return const []; // not published yet
      rethrow;
    }
  }

  Future<List<MapItem>> damage(
      DateTime start, DateTime end, LayerRequest request) async {
    const day = Duration(days: 1);
    // Some areas carry the survey's date instead of the storm's, so look a little past the end
    final (paths, pages) = await (
      loadSurveyedPaths(start, end, request),
      _surveys(2, start.subtract(day), end.add(day),
          'objectid,globalid,efscale', request),
    ).wait;
    return _read(matchDamageAreas, (pages, paths),
        pages.fold(0, (sum, p) => sum + p.length));
  }

  Future<List<MapItem>> rotation(
      DateTime start, DateTime end, GeoArea view, LayerRequest request) async {
    String stamp(DateTime t) => _minute(t).replaceAll(RegExp(r'[-:TZ]'), '');
    final box = [view.west, view.south, view.east, view.north]
        .map((n) => n.toStringAsFixed(2))
        .join(',');
    final body = await request.get(Uri.parse(
        'https://www.ncei.noaa.gov/swdiws/json/nx3tvs/${stamp(start)}:${stamp(end)}?bbox=$box'));
    return _read(parsePastRotation, body, body.length);
  }
}
