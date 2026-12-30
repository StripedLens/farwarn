// client/lib/utils/geo_shapes.dart
// Reads GeoJSON shapes and tests taps on them, including shapes that cross the date line.

import 'dart:math' as math;

import 'package:flutter/painting.dart' show Offset;
import 'package:latlong2/latlong.dart';

typedef MapArea = ({List<LatLng> outerRing, List<List<LatLng>> holes});

double? geoNumber(Object? value) {
  final n = value is num ? value.toDouble() : double.tryParse('$value');
  return n != null && n.isFinite ? n : null;
}

/// Longitudes up to a full turn away are brought into -180 to 180. Some files go past 180 at the date line.
LatLng? geoPosition(Object? lat, Object? lon) {
  final y = geoNumber(lat);
  final x = geoNumber(lon);
  if (y == null || x == null || y.abs() > 90 || x.abs() > 540) return null;
  return LatLng(y, x.abs() <= 180 ? x : (x + 540) % 360 - 180);
}

List<LatLng> geoLine(Object? coordinates) => [
      if (coordinates is List)
        for (final c in coordinates)
          if (c is List && c.length >= 2)
            if (geoPosition(c[1], c[0]) case final p?) p,
    ];

/// The areas of a Polygon or MultiPolygon.
List<MapArea> geoAreas(Object? geometry) {
  if (geometry is! Map) return const [];
  final coordinates = geometry['coordinates'];
  if (coordinates is! List) return const [];
  final polygons = switch (geometry['type']) {
    'Polygon' => [coordinates],
    'MultiPolygon' => coordinates,
    _ => const <Object?>[],
  };
  return [
    for (final rings in polygons)
      if (rings is List && rings.isNotEmpty)
        if (geoLine(rings.first) case final outer when outer.length >= 3)
          (
            outerRing: outer,
            holes: [
              for (final ring in rings.skip(1))
                if (geoLine(ring) case final hole when hole.length >= 3) hole,
            ],
          ),
  ];
}

double _shortWay(double degrees) => (degrees + 180) % 360 - 180;

bool _inRing(LatLng point, List<LatLng> ring) {
  // Longitudes are counted from the tapped point and kept in one piece
  var inside = false;
  final y = point.latitude;
  var x1 = _shortWay(ring.last.longitude - point.longitude);
  var y1 = ring.last.latitude;
  for (final p in ring) {
    final x2 = x1 + _shortWay(p.longitude - (x1 + point.longitude));
    final y2 = p.latitude;
    if ((y1 > y) != (y2 > y) && 0 < (x2 - x1) * (y - y1) / (y2 - y1) + x1) {
      inside = !inside;
    }
    x1 = x2;
    y1 = y2;
  }
  return inside;
}

bool areaContains(MapArea area, LatLng point) =>
    _inRing(point, area.outerRing) &&
    !area.holes.any((hole) => _inRing(point, hole));

/// How far [tap] is from a line drawn through [points] on screen.
double distanceToLine(Offset tap, List<Offset> points) {
  var best = double.infinity;
  for (var i = 1; i < points.length; i++) {
    final a = points[i - 1];
    final along = points[i] - a;
    final length = along.distanceSquared;
    final t = length == 0
        ? 0.0
        : (((tap - a).dx * along.dx + (tap - a).dy * along.dy) / length)
            .clamp(0.0, 1.0);
    best = math.min(best, (a + along * t - tap).distance);
  }
  return best;
}
