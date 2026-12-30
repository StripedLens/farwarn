// client/lib/services/map_layers/map_layer_models.dart
// What the map layers have in common: their names, areas on the map, and the things they show.

import 'dart:math' as math;

import 'package:material_ui/material_ui.dart';
import 'package:latlong2/latlong.dart';

import '../../utils/geo_shapes.dart';

/// Layers that load their own data. The saved choices use these names.
enum MapLayerId {
  radar('Weather radar', Icons.radar),
  areaAlerts('All alerts in view', Icons.campaign),
  storms('Hurricanes and their forecast', Icons.cyclone),
  stormModels('Hurricane model tracks', Icons.timeline),
  outlooks('Where storms may form', Icons.blur_circular),
  pastTornadoes('Past tornado warnings', Icons.tornado),
  hotspots('Satellite fire hotspots', Icons.satellite_alt),
  rivers('River gauges', Icons.water),
  buoys('Ocean buoys', Icons.sailing),
  tides('Coastal tides', Icons.waves),
  flights('Live flights', Icons.flight);

  final String label;
  final IconData icon;
  const MapLayerId(this.label, this.icon);
}

/// Kinds of alerts the app already has, which can be hidden on the map.
enum MapAlertType {
  severe('Weather warnings and other alerts', Icons.thunderstorm),
  heavyRain('Heavy rain outlook', Icons.water_drop),
  wildfires('Wildfires', Icons.local_fire_department),
  earthquakes('Earthquakes', Icons.monitor_heart);

  final String label;
  final IconData icon;
  const MapAlertType(this.label, this.icon);

  static MapAlertType of(String sourceFeed) =>
      switch (sourceFeed.trim().toLowerCase()) {
        'wpc' => heavyRain,
        'nifc' => wildfires,
        'usgs' => earthquakes,
        _ => severe,
      };
}

/// A box on the map in degrees.
@immutable
class GeoArea {
  final double west;
  final double south;
  final double east;
  final double north;

  const GeoArea(this.west, this.south, this.east, this.north);

  static const GeoArea world = GeoArea(-180, -90, 180, 90);

  double get size => (east - west) * (north - south);
  LatLng get center => LatLng((south + north) / 2, (west + east) / 2);

  bool contains(GeoArea other) =>
      other.west >= west &&
      other.east <= east &&
      other.south >= south &&
      other.north <= north;

  bool containsPoint(LatLng p) =>
      p.latitude >= south &&
      p.latitude <= north &&
      p.longitude >= west &&
      p.longitude <= east;

  /// A larger box, so that small moves of the map need no new request.
  GeoArea withMargin(double fraction) {
    double out(double v, bool up) =>
        (up ? (v * 10).ceil() : (v * 10).floor()) / 10;
    final dx = (east - west) * fraction;
    final dy = (north - south) * fraction;
    return GeoArea(
      math.max(-180, out(west - dx, false)),
      math.max(-90, out(south - dy, false)),
      math.min(180, out(east + dx, true)),
      math.min(90, out(north + dy, true)),
    );
  }

  @override
  bool operator ==(Object other) =>
      other is GeoArea &&
      other.west == west &&
      other.south == south &&
      other.east == east &&
      other.north == north;

  @override
  int get hashCode => Object.hash(west, south, east, north);
}

/// One thing on a map layer: a point such as a gauge, an outline when it has [polygons], or a [line].
@immutable
class MapItem {
  final String id;
  final MapLayerId layer;
  final LatLng point;
  final String title;

  /// Short text beside the point when zoomed in.
  final String? label;

  /// Name and value pairs for the card.
  final List<(String, String)> facts;
  final DateTime? time;

  /// What [time] is, for the card.
  final String timeLabel;
  final String? note;
  final Uri? link;

  /// Drawn stronger, such as a confirmed tornado or a very hot fire.
  final bool strong;
  final List<MapArea> polygons;
  final List<LatLng> line;

  /// How serious an alert is, from 0 to 3.
  final int level;

  /// The same for one alert here and among the app's own alerts.
  final String? eventKey;

  /// The way something is moving, in degrees from north.
  final double? heading;

  /// The color of a model track, the same as on the website.
  final int? color;

  const MapItem({
    required this.id,
    required this.layer,
    required this.point,
    required this.title,
    this.label,
    this.facts = const [],
    this.time,
    this.timeLabel = 'Measured',
    this.note,
    this.link,
    this.strong = false,
    this.polygons = const [],
    this.line = const [],
    this.level = 0,
    this.eventKey,
    this.heading,
    this.color,
  });
}

/// What a source found in an area. The most important items come first.
@immutable
class LayerData {
  final List<MapItem> items;

  /// The source had more than it sent.
  final bool truncated;

  const LayerData(this.items, {this.truncated = false});
}

/// Text such as "12 min ago".
String timeAgo(DateTime time, DateTime now) {
  final minutes = now.difference(time).inMinutes;
  if (minutes < 1) return 'just now';
  if (minutes < 60) return '$minutes min ago';
  if (minutes < 48 * 60) return '${(minutes / 60).round()} h ago';
  return '${(minutes / 1440).round()} days ago';
}
