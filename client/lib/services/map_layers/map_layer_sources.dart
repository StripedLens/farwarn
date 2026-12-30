// client/lib/services/map_layers/map_layer_sources.dart
// Where each map layer gets its data, and how to read it. Missing or impossible values are left out, never guessed.

import 'dart:async';
import 'dart:convert';
import 'dart:math' as math;

import 'package:flutter/foundation.dart';
import 'package:http/http.dart' as http;
import 'package:latlong2/latlong.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../../utils/geo_shapes.dart';
import '../../utils/triage_helpers.dart';
import 'map_layer_http.dart';
import 'map_layer_models.dart';

abstract class MapLayerSource {
  MapLayerId get id;

  /// How often it's asked again while the map is visible.
  Duration get every;

  /// Data older than this isn't shown, even if nothing newer can be had.
  Duration? get hideAfter => null;

  /// Further out than this, nothing is asked.
  double get minZoom => 0;

  /// The largest area to ask for, in square degrees.
  double get maxArea => double.infinity;

  /// The area to load for what's on screen.
  GeoArea areaFor(GeoArea view) => GeoArea.world;

  Future<LayerData> load(GeoArea area, GeoArea view, LayerRequest request);

  /// More about an item, looked up when it's tapped.
  Future<MapItemDetails?> detailsFor(
          MapItem item, LayerRequest request) async =>
      null;
}

/// A better title, and longer text.
typedef MapItemDetails = ({String? title, String? text});

const _number = geoNumber;

LatLng? _position(Object? lat, Object? lon) {
  final y = _number(lat);
  final x = _number(lon);
  if (y == null || x == null || y.abs() > 90 || x.abs() > 180) return null;
  return LatLng(y, x);
}

LatLng? _geoJsonPoint(Object? geometry) {
  final c = geometry is Map ? geometry['coordinates'] : null;
  return c is List && c.length >= 2 ? _position(c[1], c[0]) : null;
}

List<dynamic> _features(String body) {
  final data = jsonDecode(body);
  final features = data is Map ? data['features'] : null;
  if (features is! List) throw const FormatException('No features');
  return features;
}

/// An even mix from everywhere, so a crowded map doesn't show one corner only. Always the same for the same items.
List<MapItem> _mixed(List<MapItem> items) {
  int hash(String s) {
    var h = 0x811c9dc5;
    for (final c in s.codeUnits) {
      h = ((h ^ c) * 0x01000193) & 0xffffffff;
    }
    // Similar names, such as numbered stations, must not end up together
    h = ((h ^ (h >> 15)) * 0x2c1b3c6d) & 0xffffffff;
    h = ((h ^ (h >> 12)) * 0x297a2d39) & 0xffffffff;
    return h ^ (h >> 15);
  }

  final keyed = [for (final i in items) (hash(i.id), i)]
    ..sort((a, b) => a.$1.compareTo(b.$1));
  return [for (final k in keyed) k.$2];
}

// --- Rivers: USGS Water Data API ---

class RiverSource extends MapLayerSource {
  static const String _base =
      'https://api.waterdata.usgs.gov/ogcapi/v1/collections';
  static const int _limit = 2000;
  static const Duration _maxAge = Duration(hours: 24);

  final DateTime Function() now;
  final Map<String, String> _names = {};
  RiverSource({this.now = DateTime.now});

  @override
  MapLayerId get id => MapLayerId.rivers;
  @override
  Duration get every => const Duration(minutes: 15);
  @override
  double get minZoom => 7;
  @override
  double get maxArea => 120;
  @override
  GeoArea areaFor(GeoArea view) => view.withMargin(0.25);

  @override
  Future<LayerData> load(
      GeoArea area, GeoArea view, LayerRequest request) async {
    final since = now().toUtc().subtract(_maxAge).toIso8601String();
    final body =
        await request.get(Uri.parse('$_base/latest-continuous/items').replace(
      queryParameters: {
        'f': 'json',
        'parameter_code': '00065',
        'bbox': '${area.west},${area.south},${area.east},${area.north}',
        'time': '${since.substring(0, 19)}Z/..',
        'properties': 'monitoring_location_id,value,time',
        'limit': '$_limit',
      },
    ));
    return parse(body, now());
  }

  static LayerData parse(String body, DateTime now) {
    final features = _features(body);
    final newest = <String, MapItem>{};
    for (final f in features) {
      final p = f is Map ? f['properties'] : null;
      if (p is! Map) continue;
      final site = p['monitoring_location_id']?.toString() ?? '';
      final feet = _number(p['value']);
      final time = DateTime.tryParse('${p['time']}');
      final point = _geoJsonPoint(f['geometry']);
      if (site.isEmpty || feet == null || time == null || point == null) {
        continue;
      }
      // Impossible heights stand for a broken sensor
      if (feet < -100 || now.difference(time) > _maxAge) continue;
      final old = newest[site];
      if (old != null && !old.time!.isBefore(time)) continue;
      newest[site] = MapItem(
        id: site,
        layer: MapLayerId.rivers,
        point: point,
        title: 'River gauge',
        label: '${feet.toStringAsFixed(1)} ft',
        facts: [
          ('Water level', '${feet.toStringAsFixed(2)} ft'),
          ('Station', site.replaceFirst('USGS-', '')),
        ],
        time: time,
        note: 'Each gauge measures from its own zero, so levels can\'t be '
            'compared between gauges and don\'t show flooding by themselves.',
        link: Uri.https('waterdata.usgs.gov', '/monitoring-location/$site/'),
      );
    }
    return LayerData(_mixed(newest.values.toList()),
        truncated: features.length >= _limit);
  }

  @override
  Future<MapItemDetails?> detailsFor(MapItem item, LayerRequest request) async {
    final known = _names[item.id];
    if (known != null) return (title: known, text: null);
    final features = _features(await request
        .get(Uri.parse('$_base/monitoring-locations/items').replace(
      queryParameters: {
        'f': 'json',
        'id': item.id,
        'properties': 'monitoring_location_name',
        'skipGeometry': 'true',
      },
    )));
    if (features.isEmpty) return null;
    final name =
        '${features.first['properties']?['monitoring_location_name'] ?? ''}'
            .trim();
    if (name.isEmpty) return null;
    _names[item.id] = name;
    return (title: name, text: null);
  }
}

// --- Ocean buoys: one small NOAA file for all of them ---

class BuoySource extends MapLayerSource {
  @override
  MapLayerId get id => MapLayerId.buoys;
  @override
  Duration get every => const Duration(minutes: 10);

  @override
  Future<LayerData> load(
          GeoArea area, GeoArea view, LayerRequest request) async =>
      parse(await request.get(
        Uri.parse('https://www.ndbc.noaa.gov/data/latest_obs/latest_obs.txt'),
        accept: 'text/plain',
      ));

  static LayerData parse(String body) {
    final lines = const LineSplitter().convert(body);
    if (lines.isEmpty || !lines.first.startsWith('#STN')) {
      throw const FormatException('Not a buoy file');
    }
    final names = lines.first.substring(1).trim().split(RegExp(r'\s+'));
    final items = <MapItem>[];
    for (final line in lines.skip(1)) {
      if (line.startsWith('#') || line.trim().isEmpty) continue;
      final cells = line.trim().split(RegExp(r'\s+'));
      if (cells.length != names.length) continue;
      String cell(String name) {
        final i = names.indexOf(name);
        return i < 0 ? 'MM' : cells[i];
      }

      // MM means missing
      double? value(String name) => _number(cell(name));
      final point = _position(cell('LAT'), cell('LON'));
      final time = DateTime.tryParse('${cell('YYYY')}-${cell('MM')}-'
          '${cell('DD')}T${cell('hh')}:${cell('mm')}:00Z');
      if (point == null || time == null) continue;

      final waves = value('WVHT');
      final period = value('DPD');
      final wind = value('WSPD');
      final gust = value('GST');
      final from = value('WDIR');
      final pressure = value('PRES');
      String f(double c) => '${(c * 9 / 5 + 32).round()}°F';
      String mph(double ms) => '${(ms * 2.23694).round()} mph';
      final feet = waves == null ? null : waves * 3.28084;
      final facts = [
        if (feet != null)
          (
            'Waves',
            '${feet.toStringAsFixed(1)} ft'
                '${period == null || period <= 0 ? '' : ' every ${period.round()} s'}'
          ),
        if (wind != null)
          (
            'Wind',
            '${mph(wind)}${from == null ? '' : ' from ${compass(from)}'}'
                '${gust == null ? '' : ', gusts ${mph(gust)}'}'
          ),
        if (value('WTMP') case final t?) ('Water', f(t)),
        if (value('ATMP') case final t?) ('Air', f(t)),
        if (pressure != null) ('Pressure', '${pressure.toStringAsFixed(1)} mb'),
      ];
      if (facts.isEmpty) continue;
      final station = cells.first;
      items.add(MapItem(
        id: station,
        layer: MapLayerId.buoys,
        point: point,
        title: 'Weather station $station',
        label: feet != null
            ? '${feet.toStringAsFixed(1)} ft'
            : wind != null
                ? mph(wind)
                : null,
        facts: facts,
        time: time,
        link: Uri.https(
            'www.ndbc.noaa.gov', '/station_page.php', {'station': station}),
      ));
    }
    return LayerData(_mixed(items));
  }
}

String compass(double degrees) => const [
      'N',
      'NE',
      'E',
      'SE',
      'S',
      'SW',
      'W',
      'NW',
    ][((degrees % 360) / 45).round() % 8];

// --- Coastal tides: NOAA CO-OPS, one request per station ---

typedef TideStation = ({String id, String name, LatLng point});

class TideSource extends MapLayerSource {
  static const int maxStations = 12;
  static const String _prefStations = 'map_tide_stations_v1';
  static const Duration _listAge = Duration(days: 30);

  final DateTime Function() now;
  List<TideStation>? _stations;
  final Map<String, ({DateTime loaded, MapItem? item})> _levels = {};
  TideSource({this.now = DateTime.now});

  @override
  MapLayerId get id => MapLayerId.tides;
  @override
  Duration get every => const Duration(minutes: 10);
  @override
  double get minZoom => 6;
  @override
  GeoArea areaFor(GeoArea view) => view.withMargin(0.25);

  static List<TideStation> parseStations(String body) {
    final data = jsonDecode(body);
    final list = data is Map ? data['stations'] : null;
    if (list is! List) throw const FormatException('No stations');
    return [
      for (final s in list)
        if (s is Map)
          if (_position(s['lat'], s['lng']) case final point?)
            if ('${s['id'] ?? ''}'.isNotEmpty)
              (id: '${s['id']}', name: '${s['name'] ?? ''}', point: point),
    ];
  }

  /// The list rarely changes, so it's kept on the phone for a month.
  Future<List<TideStation>> _loadStations(LayerRequest request) async {
    if (_stations != null) return _stations!;
    final prefs = await SharedPreferences.getInstance();
    List<TideStation>? saved;
    try {
      final data = jsonDecode(prefs.getString(_prefStations) ?? '') as Map;
      saved = parseStations(jsonEncode(data));
      final at = DateTime.fromMillisecondsSinceEpoch(data['savedAt'] as int);
      if (saved.isNotEmpty && now().difference(at) < _listAge) {
        return _stations = saved;
      }
    } catch (_) {}
    try {
      final fresh = parseStations(await request.get(Uri.parse(
          'https://api.tidesandcurrents.noaa.gov/mdapi/prod/webapi/stations.json?type=waterlevels')));
      if (fresh.isEmpty) throw const FormatException('No stations');
      await prefs.setString(
          _prefStations,
          jsonEncode({
            'savedAt': now().millisecondsSinceEpoch,
            'stations': [
              for (final s in fresh)
                {
                  'id': s.id,
                  'name': s.name,
                  'lat': s.point.latitude,
                  'lng': s.point.longitude,
                },
            ],
          }));
      return _stations = fresh;
    } catch (_) {
      if (saved == null || saved.isEmpty) rethrow;
      return saved;
    }
  }

  @override
  Future<LayerData> load(
      GeoArea area, GeoArea view, LayerRequest request) async {
    const distance = Distance();
    final all = (await _loadStations(request))
        .where((s) => area.containsPoint(s.point))
        .toList()
      ..sort((a, b) => distance(a.point, view.center)
          .compareTo(distance(b.point, view.center)));
    final chosen = all.take(maxStations).toList();
    final waiting = [
      for (final s in chosen)
        if (_levels[s.id] == null ||
            now().difference(_levels[s.id]!.loaded) >=
                every - const Duration(seconds: 30))
          s,
    ];
    Object? error;
    var answered = 0;
    Future<void> worker() async {
      while (waiting.isNotEmpty) {
        final s = waiting.removeLast();
        try {
          final body = await request.get(Uri.https(
              'api.tidesandcurrents.noaa.gov', '/api/prod/datagetter', {
            'date': 'latest',
            'station': s.id,
            'product': 'water_level',
            'datum': 'MLLW',
            'units': 'english',
            'time_zone': 'gmt',
            'format': 'json',
            'application': mapUserAgent,
          }));
          _levels[s.id] = (loaded: now(), item: parseLevel(body, s));
          answered++;
        } catch (e) {
          error = e;
        }
      }
    }

    final asked = waiting.length;
    // The service is slow and sometimes busy, so only a few at a time
    await Future.wait([worker(), worker(), worker()]);
    if (asked > 0 && answered == 0) throw error!;
    return LayerData(
      [
        for (final s in chosen)
          if (_levels[s.id]?.item case final item?) item,
      ],
      truncated: all.length > chosen.length,
    );
  }

  /// Null when the station has no level right now.
  static MapItem? parseLevel(String body, TideStation station) {
    final data = jsonDecode(body);
    if (data is! Map) throw const FormatException('Not a tide reading');
    final rows = data['data'];
    final row = rows is List && rows.isNotEmpty ? rows.last : null;
    if (row is! Map) return null;
    final feet = _number(row['v']);
    final time = DateTime.tryParse('${'${row['t']}'.replaceFirst(' ', 'T')}Z');
    if (feet == null || time == null) return null;
    return MapItem(
      id: station.id,
      layer: MapLayerId.tides,
      point: station.point,
      title: station.name.isEmpty ? 'Tide station' : station.name,
      label: '${feet.toStringAsFixed(1)} ft',
      facts: [
        ('Water level', '${feet.toStringAsFixed(1)} ft'),
        ('Station', station.id),
      ],
      time: time,
      note: 'Measured above the average low tide (MLLW).',
      link: Uri.https(
          'tidesandcurrents.noaa.gov', '/stationhome.html', {'id': station.id}),
    );
  }
}

// --- Fire hotspots: satellite detections from a public map service ---

class HotspotSource extends MapLayerSource {
  static const List<int> windows = [24, 48, 168];
  static const int _limit = 1000;

  final DateTime Function() now;
  int hours = 24;
  HotspotSource({this.now = DateTime.now});

  @override
  MapLayerId get id => MapLayerId.hotspots;
  @override
  Duration get every => const Duration(minutes: 30);
  @override
  GeoArea areaFor(GeoArea view) => view.withMargin(0.25);

  @override
  Future<LayerData> load(
      GeoArea area, GeoArea view, LayerRequest request) async {
    final body = await request.get(Uri.https(
        'services9.arcgis.com',
        '/RHVPKKiFTONKtxq3/arcgis/rest/services/Satellite_VIIRS_Thermal_Hotspots_and_Fire_Activity/FeatureServer/0/query',
        {
          'where': 'hours_old<=$hours',
          'outFields': 'OBJECTID,frp,confidence,acq_time',
          'orderByFields': 'frp DESC',
          'resultRecordCount': '$_limit',
          'geometry': '${area.west},${area.south},${area.east},${area.north}',
          'geometryType': 'esriGeometryEnvelope',
          'inSR': '4326',
          'spatialRel': 'esriSpatialRelIntersects',
          'f': 'geojson',
        }));
    return parse(body);
  }

  static LayerData parse(String body) {
    final features = _features(body);
    final items = <MapItem>[];
    for (final f in features) {
      final p = f is Map ? f['properties'] : null;
      final point = f is Map ? _geoJsonPoint(f['geometry']) : null;
      if (p is! Map || point == null) continue;
      final power = _number(p['frp']);
      // The service's esritimeutc is hours off, this one isn't
      final time = _number(p['acq_time']);
      final confidence = '${p['confidence'] ?? ''}'.toLowerCase();
      items.add(MapItem(
        id: '${p['OBJECTID'] ?? '${point.latitude},${point.longitude}'}',
        layer: MapLayerId.hotspots,
        point: point,
        title: 'Satellite fire hotspot',
        facts: [
          if (power != null) ('Heat', '${power.toStringAsFixed(1)} MW'),
          if (confidence.isNotEmpty) ('Confidence', confidence),
        ],
        time: time == null
            ? null
            : DateTime.fromMillisecondsSinceEpoch(time.toInt(), isUtc: true),
        note: 'Heat seen from space. It can be a wildfire, a planned burn or '
            'a hot industrial site.',
        strong: (power ?? 0) >= 100,
      ));
    }
    return LayerData(items, truncated: features.length >= _limit);
  }
}

// --- Past tornado warnings: National Weather Service ---

class PastTornadoSource extends MapLayerSource {
  static const Duration past = Duration(hours: 72);
  final DateTime Function() now;
  PastTornadoSource({this.now = DateTime.now});

  @override
  MapLayerId get id => MapLayerId.pastTornadoes;
  @override
  Duration get every => const Duration(minutes: 10);

  @override
  Future<LayerData> load(
      GeoArea area, GeoArea view, LayerRequest request) async {
    final start = now().toUtc().subtract(past).toIso8601String();
    final body = await request.get(
      Uri.https('api.weather.gov', '/alerts', {
        'event': 'Tornado Warning',
        'start': '${start.substring(0, 19)}Z',
        'limit': '500',
      }),
      accept: 'application/geo+json',
    );
    // A large outbreak is several megabytes, which would make the map stutter
    return body.length > 200000 ? await compute(parse, body) : parse(body);
  }

  static final RegExp _confirmed = RegExp(
    r'TORNADO\.\.\.OBSERVED|CONFIRMED\s+TORNADO|TORNADO\s+CONFIRMED|'
    r'SPOTTED\s+(ON\s+THE\s+GROUND|ON\s+GROUND)|SPOTTER\s+CONFIRMED|'
    r'OBSERVED\s+BY\s+(TRAINED|LAW|SPOTTERS|PUBLIC)|TORNADO\s+EMERGENCY|'
    r'LARGE\s+AND\s+EXTREMELY\s+DANGEROUS\s+TORNADO',
    caseSensitive: false,
  );

  static LayerData parse(String body) {
    final features = _features(body);
    final items = <String, MapItem>{};
    for (final f in features) {
      final p = f is Map ? f['properties'] : null;
      if (p is! Map || f['geometry'] is! Map) continue;
      final polygons = geoAreas(f['geometry']);
      if (polygons.isEmpty) continue;
      final parameters = p['parameters'];
      final tag = parameters is Map
          ? '${parameters['tornadoDetection'] ?? ''}'.toUpperCase()
          : '';
      final confirmed = tag.contains('OBSERVED') ||
          tag.contains('CONFIRMED') ||
          _confirmed.hasMatch(
              '${p['description']} ${p['headline']} ${p['instruction']}');
      final id = '${p['id'] ?? f['id']}';
      items[id] = MapItem(
        id: id,
        layer: MapLayerId.pastTornadoes,
        point: polygons.first.outerRing.first,
        title: 'Past tornado warning',
        facts: [
          ('Seen by', confirmed ? 'Confirmed tornado' : 'Radar only'),
          if ('${p['areaDesc'] ?? ''}'.isNotEmpty) ('Area', '${p['areaDesc']}'),
        ],
        time: DateTime.tryParse('${p['effective'] ?? p['sent']}'),
        timeLabel: 'Issued',
        note: 'This is from the last 72 hours. Current warnings are shown as '
            'alerts.',
        strong: confirmed,
        polygons: polygons,
      );
    }
    return LayerData(items.values.toList(), truncated: features.length >= 500);
  }
}

// --- All alerts in view: the National Weather Service's own map of watches and warnings, outlines included ---

class AreaAlertSource extends MapLayerSource {
  static const int _limit = 1000;
  final DateTime Function() now;
  AreaAlertSource({this.now = DateTime.now});

  @override
  MapLayerId get id => MapLayerId.areaAlerts;
  @override
  Duration get every => const Duration(minutes: 2);
  @override
  double get minZoom => 6;
  @override
  double get maxArea => 1500;
  @override
  GeoArea areaFor(GeoArea view) => view.withMargin(0.25);

  @override
  Future<LayerData> load(
      GeoArea area, GeoArea view, LayerRequest request) async {
    // Outlines only as fine as the screen can show, which keeps the reply small
    final detail = ((view.east - view.west) / 800).clamp(0.0005, 0.05);
    final body = await request.get(Uri.https('mapservices.weather.noaa.gov',
        '/eventdriven/rest/services/WWA/watch_warn_adv/MapServer/1/query', {
      'where': '1=1',
      'outFields':
          'cap_id,prod_type,phenom,sig,wfo,event,issuance,expiration,ends',
      'geometry': '${area.west},${area.south},${area.east},${area.north}',
      'geometryType': 'esriGeometryEnvelope',
      'inSR': '4326',
      'outSR': '4326',
      'spatialRel': 'esriSpatialRelIntersects',
      'maxAllowableOffset': detail.toStringAsFixed(4),
      'geometryPrecision': '4',
      'resultRecordCount': '$_limit',
      'f': 'geojson',
    }));
    final at = now();
    return body.length > 200000
        ? await compute(_parseLarge, (body, at))
        : parse(body, at);
  }

  static LayerData _parseLarge((String, DateTime) work) =>
      parse(work.$1, work.$2);

  static LayerData parse(String body, DateTime now) {
    final features = _features(body);
    final items = <String, MapItem>{};
    for (final f in features) {
      final p = f is Map ? f['properties'] : null;
      if (p is! Map) continue;
      String text(String key) => '${p[key] ?? ''}'.trim();
      final name = text('prod_type');
      final id = text('cap_id');
      final areas = geoAreas(f['geometry']);
      if (name.isEmpty ||
          id.isEmpty ||
          areas.isEmpty ||
          name.toLowerCase().contains('test')) {
        continue;
      }
      final until = DateTime.tryParse(text('ends')) ??
          DateTime.tryParse(text('expiration'));
      if (until != null && !until.isAfter(now)) continue;
      final same = items[id];
      if (same != null) {
        items[id] = _alert(id, name, until, same.time, same.eventKey,
            [...same.polygons, ...areas], same.level);
        continue;
      }
      items[id] = _alert(
        id,
        name,
        until,
        DateTime.tryParse(text('issuance')),
        alertEventKey(text('wfo'), text('phenom'), text('sig'), text('event')),
        areas,
        _level(name.toLowerCase(), text('sig')),
      );
    }
    return LayerData(
        items.values.toList()..sort((a, b) => b.level.compareTo(a.level)),
        truncated: features.length >= _limit);
  }

  static MapItem _alert(String id, String name, DateTime? until,
          DateTime? issued, String? key, List<MapArea> areas, int level) =>
      MapItem(
        id: id,
        layer: MapLayerId.areaAlerts,
        point: areas.first.outerRing.first,
        title: name,
        facts: [
          if (until != null) ('Until', formatDateTimeWithZone(until)),
          ('From', 'National Weather Service'),
        ],
        time: issued,
        timeLabel: 'Issued',
        level: level,
        eventKey: key,
        polygons: areas,
      );

  static int _level(String name, String significance) {
    if (name.contains('tornado warning') ||
        name.contains('flash flood warning') ||
        name.contains('extreme') ||
        name.contains('hurricane warning') ||
        name.contains('tsunami warning')) {
      return 3;
    }
    return switch (significance) { 'W' => 2, 'A' => 1, _ => 0 };
  }

  @override
  Future<MapItemDetails?> detailsFor(MapItem item, LayerRequest request) async {
    final data = jsonDecode(await request.get(
      Uri.https('api.weather.gov', '/alerts/${item.id}'),
      accept: 'application/geo+json',
    ));
    final p = data is Map ? data['properties'] : null;
    if (p is! Map) return null;
    final text = [
      for (final key in const ['areaDesc', 'description', 'instruction'])
        if ('${p[key] ?? ''}'.trim() case final part when part.isNotEmpty) part,
    ].join('\n\n');
    return (title: null, text: text.isEmpty ? null : text);
  }
}

/// The office, kind and number of an alert, which stay the same while it's updated. Null for alerts without a number.
String? alertEventKey(String office, String kind, String level, String number) {
  final n = int.tryParse(number);
  return office.isEmpty || kind.isEmpty || level.isEmpty || n == null
      ? null
      : '$office.$kind.$level.$n';
}

/// The same key from an alert's full code, such as "/O.NEW.KCAE.FL.Y.0004.261230T1545Z-…/".
String? alertEventKeyFromCode(String? code) {
  final m = RegExp(r'\.([A-Z]{4})\.([A-Z]{2})\.([A-Z])\.(\d{4})\.')
      .firstMatch(code ?? '');
  return m == null ? null : alertEventKey(m[1]!, m[2]!, m[3]!, m[4]!);
}

// --- Hurricane model tracks: FarWarn's server, which reads the National Hurricane Center's large files for everyone ---

class StormModelSource extends MapLayerSource {
  /// Older runs say little about where a storm is going now.
  static const Duration maxAge = Duration(hours: 12);

  final Future<Map<String, dynamic>?> Function(String path) ownServer;
  StormModelSource(this.ownServer);

  @override
  MapLayerId get id => MapLayerId.stormModels;
  @override
  Duration get every => const Duration(minutes: 30);

  @override
  Future<LayerData> load(
      GeoArea area, GeoArea view, LayerRequest request) async {
    final data = await ownServer('/api/storms/spaghetti');
    if (data == null) throw const FormatException('No answer');
    return parse(data);
  }

  static LayerData parse(Map<String, dynamic> data) {
    final features = data['features'];
    if (features is! List) throw const FormatException('No features');
    final items = <MapItem>[];
    for (final f in features) {
      final p = f is Map ? f['properties'] : null;
      final geometry = f is Map ? f['geometry'] : null;
      if (p is! Map || geometry is! Map) continue;
      final line = geoLine(geometry['coordinates']);
      final run = DateTime.tryParse('${p['cycleTime']}');
      // A line without its run time can't be judged, so it isn't shown
      if (line.length < 2 || run == null) continue;
      final hex = RegExp(r'^#([0-9a-fA-F]{6})$').firstMatch('${p['color']}');
      final points = p['points'];
      final last = points is List && points.isNotEmpty ? points.last : null;
      items.add(MapItem(
        id: '${f['id']}',
        layer: MapLayerId.stormModels,
        point: line.last,
        title: '${p['modelName'] ?? p['model']}',
        label: '${p['model']}',
        facts: [
          ('Storm', '${p['stormName'] ?? ''}'),
          if (last is Map && last['tau'] != null)
            ('Reaches', '${last['tau']} after the run'),
        ],
        time: run,
        timeLabel: 'Model run',
        note: 'One model by itself is often wrong. Follow the official '
            'forecast and your local officials.',
        line: line,
        color: hex == null ? null : int.parse(hex[1]!, radix: 16),
      ));
    }
    return LayerData(items);
  }
}

// --- Live flights: adsb.fi, with adsb.lol as the backup ---

class FlightSource extends MapLayerSource {
  /// The services answer for a circle, at most this wide (nautical miles from the middle).
  static const int _maxRadius = 250;
  static const Duration _mainPause = Duration(minutes: 5);

  final DateTime Function() now;

  /// adsb.fi allows one request a second.
  final RequestLimiter _limiter;
  DateTime? _backupUntil;
  FlightSource({this.now = DateTime.now})
      : _limiter = RequestLimiter(1,
            window: const Duration(milliseconds: 1200), now: now);

  bool get _onBackup => _backupUntil != null && now().isBefore(_backupUntil!);

  @override
  MapLayerId get id => MapLayerId.flights;

  /// adsb.lol allows 500 requests a day, so it's asked less often.
  @override
  Duration get every =>
      _onBackup ? const Duration(minutes: 1) : const Duration(seconds: 15);
  @override
  Duration get hideAfter => const Duration(minutes: 2);
  @override
  double get minZoom => 7;
  @override
  GeoArea areaFor(GeoArea view) => view.withMargin(0.1);

  static int _radiusOf(GeoArea area) {
    const distance = Distance();
    final corners = [
      LatLng(area.north, area.west),
      LatLng(area.south, area.west),
    ].map((c) => distance.as(LengthUnit.Meter, area.center, c));
    return (corners.reduce(math.max) / 1852).ceil();
  }

  @override
  Future<LayerData> load(
      GeoArea area, GeoArea view, LayerRequest request) async {
    final needed = _radiusOf(area);
    final radius = math.max(1, math.min(needed, _maxRadius));
    final lat = area.center.latitude.toStringAsFixed(2);
    final lon = area.center.longitude.toStringAsFixed(2);
    Future<LayerData> ask(String base) async => parse(
        await request.get(Uri.parse('$base/lat/$lat/lon/$lon/dist/$radius'),
            timeout: const Duration(seconds: 8)),
        truncated: needed > _maxRadius);

    if (!_onBackup) {
      try {
        if (!await _limiter.take(request.aborted)) {
          throw http.RequestAbortedException();
        }
        return await ask('https://opendata.adsb.fi/api/v3');
      } on http.RequestAbortedException {
        rethrow;
      } catch (_) {
        _backupUntil = now().add(_mainPause);
      }
    }
    return ask('https://api.adsb.lol/v2');
  }

  static LayerData parse(String body, {bool truncated = false}) {
    final data = jsonDecode(body);
    final list = data is Map ? data['ac'] ?? data['aircraft'] : null;
    if (list is! List) throw const FormatException('Not a flight list');
    final items = <String, MapItem>{};
    for (final a in list) {
      if (a is! Map) continue;
      String text(String key) => '${a[key] ?? ''}'.trim();
      final id = text('hex');
      final point = _position(a['lat'], a['lon']);
      final feet = _number(a['alt_baro']) ?? _number(a['alt_geom']);
      final age = _number(a['seen_pos']) ?? 0;
      // Parked aircraft would hide everything else around airports
      if (id.isEmpty ||
          point == null ||
          age > 60 ||
          text('alt_baro') == 'ground') {
        continue;
      }
      final flight = text('flight');
      final registration = text('r');
      final knots = _number(a['gs']);
      final climb = _number(a['baro_rate']);
      final track = _number(a['track']);
      final trouble = switch (text('squawk')) {
        '7500' => 'Hijacking code 7500',
        '7600' => 'Radio failure code 7600',
        '7700' => 'Emergency code 7700',
        _ => null,
      };
      final name = flight.isNotEmpty
          ? flight
          : registration.isNotEmpty
              ? registration
              : id.toUpperCase();
      items[id] = MapItem(
        id: id,
        layer: MapLayerId.flights,
        point: point,
        title: 'Flight $name',
        label: name,
        facts: [
          if (trouble != null) ('Signals', trouble),
          if (text('desc').isNotEmpty || text('t').isNotEmpty)
            ('Aircraft', text('desc').isNotEmpty ? text('desc') : text('t')),
          if (feet != null) ('Altitude', '${_thousands(feet)} ft'),
          if (climb != null && climb.abs() >= 200)
            (
              climb > 0 ? 'Climbing' : 'Descending',
              '${_thousands(climb.abs())} ft a minute'
            ),
          if (knots != null) ('Speed', '${(knots * 1.150779).round()} mph'),
          if (track != null) ('Heading', compass(track)),
          if (registration.isNotEmpty) ('Registration', registration),
        ],
        note:
            'Received from aircraft by volunteers. Some aircraft are missing, '
            'and positions can be a minute old.',
        link: Uri.https('globe.adsb.fi', '/', {'icao': id}),
        strong: trouble != null,
        heading: track,
      );
    }
    final mixed = _mixed(items.values.toList());
    return LayerData([
      ...mixed.where((i) => i.strong),
      ...mixed.where((i) => !i.strong),
    ], truncated: truncated);
  }
}

String _thousands(double n) => n
    .round()
    .toString()
    .replaceAllMapped(RegExp(r'(?<=\d)(?=(\d{3})+$)'), (_) => ',');

// --- Radar: RainViewer, with Iowa State University as the backup ---

@immutable
class RadarFrame {
  final DateTime time;

  /// Address with {z}, {x} and {y}.
  final String tiles;
  const RadarFrame(this.time, this.tiles);
}

class RadarSource {
  static const Duration every = Duration(minutes: 5);

  Future<List<RadarFrame>> load(LayerRequest request) async =>
      parse(await request.get(
          Uri.parse('https://api.rainviewer.com/public/weather-maps.json')));

  /// The pictures of the last two hours, oldest first.
  static List<RadarFrame> parse(String body) {
    final data = jsonDecode(body);
    final host = data is Map ? Uri.tryParse('${data['host']}') : null;
    final radar = data is Map ? data['radar'] : null;
    final past = radar is Map ? radar['past'] : null;
    if (host == null ||
        host.scheme != 'https' ||
        !host.host.endsWith('rainviewer.com') ||
        past is! List) {
      throw const FormatException('Not a radar list');
    }
    final frames = [
      for (final f in past)
        if (f is Map && f['time'] is int && '${f['path']}'.startsWith('/'))
          RadarFrame(
            DateTime.fromMillisecondsSinceEpoch((f['time'] as int) * 1000,
                isUtc: true),
            '$host${f['path']}/512/{z}/{x}/{y}/2/1_1.png',
          ),
    ]..sort((a, b) => a.time.compareTo(b.time));
    if (frames.isEmpty) throw const FormatException('No radar pictures');
    return frames;
  }

  /// A still picture for the part of the US on screen. The time only makes the phone ask for a new one.
  static String backupTiles(LatLng center, DateTime now) {
    final name = center.latitude > 50
        ? 'ridge::AKCOMP-N0Q-0'
        : center.longitude < -140
            ? 'ridge::HICOMP-N0Q-0'
            : 'nexrad-n0q-900913';
    final turn = now.millisecondsSinceEpoch ~/ every.inMilliseconds;
    return 'https://mesonet.agron.iastate.edu/cache/tile.py/1.0.0/$name/{z}/{x}/{y}.png?t=$turn';
  }
}
