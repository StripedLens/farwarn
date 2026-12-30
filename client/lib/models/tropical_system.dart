// client/lib/models/tropical_system.dart
// Hurricanes and areas that may develop, as sent with the alerts. Missing or impossible values are left out.

import 'package:flutter/foundation.dart';
import 'package:latlong2/latlong.dart';

import '../utils/geo_shapes.dart';

/// A forecast or past position of a storm.
@immutable
class StormPosition {
  final LatLng point;

  /// NHC's letter: D depression, S tropical storm, H hurricane, M major hurricane, L remnant low.
  final String stage;
  final String stageName;
  final String category;
  final String time;
  final String shortTime;
  final String wind;
  final String gusts;

  const StormPosition({
    required this.point,
    this.stage = '',
    this.stageName = '',
    this.category = '',
    this.time = '',
    this.shortTime = '',
    this.wind = '',
    this.gusts = '',
  });
}

@immutable
class TropicalSystem {
  final String id;
  final String name;

  /// Such as "Hurricane Erin".
  final String title;
  final String basin;

  /// An area where a storm may form, not a storm.
  final bool isDisturbance;
  final LatLng point;
  final int? windMph;
  final String? pressureMb;
  final int? speedMph;
  final int? headingDeg;
  final int? chance2Days;
  final int? chance7Days;
  final String summary;
  final Uri? link;

  /// The forecast cone, or the area of a disturbance.
  final List<MapArea> area;
  final List<({int knots, List<MapArea> area})> windFields;
  final List<LatLng> forecastLine;
  final List<StormPosition> forecast;
  final List<LatLng> pastLine;

  const TropicalSystem({
    required this.id,
    required this.name,
    required this.title,
    required this.point,
    this.basin = '',
    this.isDisturbance = false,
    this.windMph,
    this.pressureMb,
    this.speedMph,
    this.headingDeg,
    this.chance2Days,
    this.chance7Days,
    this.summary = '',
    this.link,
    this.area = const [],
    this.windFields = const [],
    this.forecastLine = const [],
    this.forecast = const [],
    this.pastLine = const [],
  });

  static List<TropicalSystem> listFrom(Object? raw) => [
        if (raw is List)
          for (final s in raw)
            if (s is Map)
              if (tryParse(s) case final system?) system,
      ];

  /// Null for anything unreadable, so a strange storm can't stop the alerts it comes with.
  static TropicalSystem? tryParse(Map<dynamic, dynamic> s) {
    try {
      return _parse(s);
    } catch (_) {
      return null;
    }
  }

  static TropicalSystem? _parse(Map<dynamic, dynamic> s) {
    String text(Map<dynamic, dynamic> m, String key) =>
        '${m[key] ?? ''}'.trim();
    final position = s['position'];
    final point = position is Map
        ? geoPosition(position['lat'], position['lon'])
        : geoPosition(s['lat'], s['lon']);
    final id = text(s, 'id');
    if (point == null || id.isEmpty) return null;
    int? whole(String key) => geoNumber(s[key])?.round();
    List<Map<dynamic, dynamic>> maps(String key) =>
        s[key] is List ? (s[key] as List).whereType<Map>().toList() : const [];
    List<LatLng> line(String key) => s[key] is Map
        ? geoLine((s[key] as Map)['coordinates'])
        : const <LatLng>[];

    final disturbance = s['isDisturbance'] == true;
    final name = text(s, 'name');
    final event = text(s, 'event');
    final link = Uri.tryParse(text(s, 'advisoryUrl'));
    final past = [
      for (final p in maps('pastPoints'))
        if (geoPosition(p['lat'], p['lon']) case final at?) at,
    ];
    final pastLine = past.isEmpty ? line('pastTrackLine') : past;
    return TropicalSystem(
      id: id,
      name: name,
      title: event.isNotEmpty
          ? event
          : name.isNotEmpty
              ? name
              : 'Tropical system',
      point: point,
      basin: text(s, 'basin'),
      isDisturbance: disturbance,
      windMph: whole('intensityMph'),
      pressureMb: text(s, 'pressureMb').isEmpty ? null : text(s, 'pressureMb'),
      speedMph: whole('speedMph'),
      headingDeg: whole('headingDeg'),
      chance2Days: whole('genesisPercent48h'),
      chance7Days: whole('genesisPercent7d'),
      summary: text(s, disturbance ? 'summary' : 'headline'),
      link: link != null && link.scheme == 'https' ? link : null,
      area: geoAreas(disturbance ? s['geometry'] : s['coneGeometry']),
      windFields: [
        for (final w in maps('windRadii'))
          if (geoNumber(w['speedKts']) case final knots?)
            if (geoAreas(w['geometry']) case final area when area.isNotEmpty)
              (knots: knots.round(), area: area),
      ]..sort((a, b) => a.knots.compareTo(b.knots)),
      forecastLine: line('trackLine'),
      forecast: [
        for (final w in maps('waypoints'))
          if (geoPosition(w['lat'], w['lon']) case final at?)
            StormPosition(
              point: at,
              stage: text(w, 'stage'),
              stageName: text(w, 'stageName'),
              category: text(w, 'category'),
              time: text(w, 'validTime'),
              shortTime: text(w, 'timeLabel'),
              wind: text(w, 'maxWind'),
              gusts: text(w, 'gusts'),
            ),
      ],
      pastLine: pastLine.isEmpty ? const [] : [...pastLine, point],
    );
  }
}
