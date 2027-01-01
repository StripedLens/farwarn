// client/lib/services/map_layers/flight_source.dart
// Live aircraft. The team's server says which source to use: adsb.lol is asked directly, so each phone has its own free
// requests, and FlyItalyADSB goes through the server, which holds the team's key.

import 'dart:convert';
import 'dart:math' as math;

import 'package:flutter/foundation.dart';
import 'package:latlong2/latlong.dart';

import 'map_geometry.dart';
import 'map_layer_http.dart';
import 'map_layer_models.dart';
import 'map_layer_sources.dart';

/// What a flight service says about its free requests.
@immutable
class FlightUsage {
  final int used;
  final int limit;
  final bool monthly;
  const FlightUsage(this.used, this.limit, {required this.monthly});

  int get remaining => math.max(0, limit - used);

  static FlightUsage? fromJson(Object? json) {
    if (json is! Map) return null;
    final used = json['used'];
    final limit = json['limit'];
    return used is num && limit is num
        ? FlightUsage(used.round(), limit.round(),
            monthly: json['period'] == 'month')
        : null;
  }

  /// "10 of 500 requests used today. About 4.1 viewing hours left at 30 seconds."
  String text(int refreshSeconds) =>
      '${withCommas(used)} of ${withCommas(limit)} requests used '
      '${monthly ? 'this month' : 'today'}. About '
      '${_hours(remaining * refreshSeconds / 3600)} viewing hours left at '
      '$refreshSeconds seconds.';
}

String withCommas(num n) => n
    .round()
    .toString()
    .replaceAllMapped(RegExp(r'(\d)(?=(\d{3})+$)'), (m) => '${m[1]},');

String _hours(double hours) =>
    hours >= 10 ? withCommas(hours) : hours.toStringAsFixed(1);

/// How long FlyItalyADSB's free month lasts at a refresh rate.
String monthlyEstimate(int refreshSeconds) => '$refreshSeconds seconds: about '
    '${_hours(300000 * refreshSeconds / 3600)} viewing hours a month';

class FlightSource extends MapLayerSource {
  /// The services answer for a circle, at most this wide (nautical miles from the middle).
  static const int _maxRadius = 250;
  static const Duration _settingsEvery = Duration(minutes: 5);

  final DateTime Function() now;
  final Future<Map<String, dynamic>?> Function(String path) _ownServer;
  DateTime? _settingsAt;
  DateTime? _askedAt;
  bool throughServer = false;
  int refreshSeconds = 30;
  FlightUsage? usage;

  FlightSource(this._ownServer, {this.now = DateTime.now});

  @override
  MapLayerId get id => MapLayerId.flights;
  @override
  Duration get every => Duration(seconds: refreshSeconds);
  @override
  Duration get hideAfter => const Duration(minutes: 2);
  @override
  double get minZoom => 7;
  @override
  GeoArea areaFor(GeoArea view) => view.withMargin(0.3);
  @override
  DateTime? get notBefore => _askedAt?.add(every);

  String get name => throughServer ? 'FlyItalyADSB' : 'adsb.lol';

  String? get usageText => usage?.text(refreshSeconds);

  static int _radiusOf(GeoArea area) {
    const distance = Distance();
    final corners = [
      LatLng(area.north, area.west),
      LatLng(area.south, area.west),
    ].map((c) => distance.as(LengthUnit.Meter, area.center, c));
    return (corners.reduce(math.max) / 1852).ceil();
  }

  void _readSettings(Object? flights) {
    if (flights is! Map) return;
    final server = flights['source'] == 'flyitaly';
    if (server != throughServer) usage = null;
    throughServer = server;
    final seconds = flights['refreshSeconds'];
    refreshSeconds = math.max(server ? 10 : 30,
        seconds is num ? seconds.round() : (server ? 15 : 30));
    // The server's own adsb.lol requests aren't this phone's
    if (server) usage = FlightUsage.fromJson(flights['usage']) ?? usage;
  }

  @override
  Future<LayerData> load(
      GeoArea area, GeoArea view, LayerRequest request) async {
    if (_settingsAt == null ||
        now().difference(_settingsAt!) >= _settingsEvery) {
      _settingsAt = now();
      _readSettings((await _ownServer('/api/map/settings'))?['flights']);
    }
    _askedAt = now();
    final needed = _radiusOf(area);
    final radius = needed.clamp(1, _maxRadius);
    final lat = area.center.latitude.toStringAsFixed(2);
    final lon = area.center.longitude.toStringAsFixed(2);
    final truncated = needed > _maxRadius;
    if (throughServer) {
      final reply =
          await _ownServer('/api/flights?lat=$lat&lon=$lon&radius=$radius');
      if (reply == null) throw const LayerRequestException(502);
      if (reply['error'] == 'flight_limit') {
        final wait = reply['retryAfter'];
        throw LayerRequestException(
            429, Duration(seconds: wait is num ? wait.round() : 60));
      }
      _readSettings(reply);
      return fromServer(reply, now(), truncated: truncated);
    }
    final body = await request.get(
        Uri.parse('https://api.adsb.lol/v2/lat/$lat/lon/$lon/dist/$radius'),
        timeout: const Duration(seconds: 8), onHeaders: (headers) {
      final limit = int.tryParse(headers['x-ratelimit-limit'] ?? '');
      final left = int.tryParse(headers['x-ratelimit-remaining'] ?? '');
      if (limit != null && left != null) {
        usage = FlightUsage(limit - left, limit, monthly: false);
      }
    });
    return parse(body, now(), truncated: truncated);
  }

  static LayerData parse(String body, DateTime now, {bool truncated = false}) {
    final data = jsonDecode(body);
    final list = data is Map ? data['ac'] ?? data['aircraft'] : null;
    if (list is! List) throw const FormatException('Not a flight list');
    return _items([
      for (final a in list)
        if (a is Map)
          (
            hex: '${a['hex'] ?? ''}'.trim(),
            lat: a['lat'],
            lon: a['lon'],
            flight: '${a['flight'] ?? ''}'.trim(),
            registration: '${a['r'] ?? ''}'.trim(),
            kind: '${a['desc'] ?? a['t'] ?? ''}'.trim(),
            feet: mapNumber(a['alt_baro']) ?? mapNumber(a['alt_geom']),
            ground: a['alt_baro'] == 'ground',
            climb: mapNumber(a['baro_rate']),
            knots: mapNumber(a['gs']),
            track: mapNumber(a['track']),
            squawk: '${a['squawk'] ?? ''}',
            age: mapNumber(a['seen_pos']) ?? 0,
          ),
    ], now, truncated);
  }

  /// The server's shorter records.
  static LayerData fromServer(Map<String, dynamic> reply, DateTime now,
      {bool truncated = false}) {
    final list = reply['aircraft'];
    if (list is! List) throw const FormatException('Not a flight list');
    return _items([
      for (final a in list)
        if (a is Map)
          (
            hex: '${a['hex'] ?? ''}',
            lat: a['lat'],
            lon: a['lon'],
            flight: '${a['callsign'] ?? ''}',
            registration: '${a['registration'] ?? ''}',
            kind: '${a['typeDesc'] ?? ''}'.isEmpty
                ? '${a['type'] ?? ''}'
                : '${a['typeDesc']}',
            feet: mapNumber(a['altitude']),
            ground: a['onGround'] == true,
            climb: mapNumber(a['verticalRate']),
            knots: mapNumber(a['speedKts']),
            track: mapNumber(a['track']),
            squawk: '${a['squawk'] ?? ''}',
            age: mapNumber(a['seen']) ?? 0,
          ),
    ], now, truncated);
  }

  static LayerData _items(List<_Aircraft> list, DateTime now, bool truncated) {
    final items = <String, MapItem>{};
    for (final a in list) {
      final point = mapPosition(a.lat, a.lon);
      // Parked aircraft would hide everything else around airports
      if (a.hex.isEmpty || point == null || a.age > 60 || a.ground) continue;
      final trouble = switch (a.squawk) {
        '7500' => 'Hijacking code 7500',
        '7600' => 'Radio failure code 7600',
        '7700' => 'Emergency code 7700',
        _ => null,
      };
      final name = a.flight.isNotEmpty
          ? a.flight
          : a.registration.isNotEmpty
              ? a.registration
              : a.hex.toUpperCase();
      final climb = a.climb;
      items[a.hex] = MapItem(
        id: a.hex,
        layer: MapLayerId.flights,
        point: point,
        title: 'Flight $name',
        label: name,
        facts: [
          if (trouble != null) ('Signals', trouble),
          if (a.kind.isNotEmpty) ('Aircraft', a.kind),
          if (a.feet != null) ('Altitude', '${withCommas(a.feet!)} ft'),
          if (climb != null && climb.abs() >= 200)
            (
              climb > 0 ? 'Climbing' : 'Descending',
              '${withCommas(climb.abs())} ft a minute'
            ),
          if (a.knots != null)
            ('Speed', '${(a.knots! * 1.150779).round()} mph'),
          if (a.track != null) ('Heading', compass(a.track!)),
          if (a.registration.isNotEmpty) ('Registration', a.registration),
        ],
        note: 'Received from aircraft by volunteers. Some are missing. The '
            'movement between updates is estimated.',
        strong: trouble != null,
        heading: a.track,
        knots: a.knots,
        positionAt:
            now.subtract(Duration(milliseconds: (a.age * 1000).round())),
      );
    }
    final mixed = mixedItems(items.values.toList());
    return LayerData([
      ...mixed.where((i) => i.strong),
      ...mixed.where((i) => !i.strong),
    ], truncated: truncated);
  }
}

typedef _Aircraft = ({
  String hex,
  Object? lat,
  Object? lon,
  String flight,
  String registration,
  String kind,
  double? feet,
  bool ground,
  double? climb,
  double? knots,
  double? track,
  String squawk,
  double age,
});

typedef FlightPose = ({LatLng point, double? heading});

/// Where each aircraft is right now: moved along by its speed and heading, and eased into each new position.
class FlightMotion {
  static const Duration blend = Duration(milliseconds: 2000);

  /// Without an update for this long, it stops where it is.
  static const Duration longest = Duration(seconds: 90);

  List<MapItem>? _items;
  Map<String, (MapItem item, FlightPose? from, DateTime start)> _known = {};

  void update(List<MapItem> items, DateTime now) {
    if (identical(items, _items)) return;
    _items = items;
    final old = _known;
    _known = {
      for (final item in items)
        item.id: switch (old[item.id]) {
          null => (item, null, now),
          final known when identical(known.$1, item) => known,
          _ => (item, poseOf(old[item.id]!.$1, now, old), now),
        },
    };
  }

  static LatLng _ahead(LatLng from, double? knots, double? heading, double s) =>
      knots == null || knots < 5 || heading == null || s <= 0
          ? from
          : pointToward(from, heading, knots * 1.150779 * s / 3600);

  FlightPose poseOf(MapItem item, DateTime now,
      [Map<String, (MapItem, FlightPose?, DateTime)>? known]) {
    final state = (known ?? _known)[item.id];
    final at = item.positionAt ?? now;
    final age = now.difference(at);
    final seconds = (age > longest ? longest : age).inMilliseconds / 1000;
    final target = _ahead(item.point, item.knots, item.heading, seconds);
    final from = state?.$2;
    final since = state == null ? blend : now.difference(state.$3);
    if (from == null || since >= blend) {
      return (point: target, heading: item.heading);
    }
    final t = since.inMilliseconds / blend.inMilliseconds;
    final ease = t < 0.5 ? 2 * t * t : 1 - math.pow(-2 * t + 2, 2) / 2;
    // The old position keeps moving too, so the two blend while both move
    final start = _ahead(from.point, item.knots, from.heading ?? item.heading,
        since.inMilliseconds / 1000);
    final a = from.heading;
    final b = item.heading;
    return (
      point: LatLng(start.latitude + (target.latitude - start.latitude) * ease,
          start.longitude + (target.longitude - start.longitude) * ease),
      heading: a == null || b == null
          ? b
          : (a + ((b - a + 540) % 360 - 180) * ease) % 360,
    );
  }
}
