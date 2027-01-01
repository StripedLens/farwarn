// client/lib/services/map_layers/map_geometry.dart
// Small distance and shape helpers, the same as on the website. Distances are miles.

import 'dart:math' as math;

import 'package:latlong2/latlong.dart';

import '../../utils/geo_shapes.dart';
import 'map_layer_models.dart';

const double _rad = math.pi / 180;

({double lat, double lon}) milesPerDegree(double lat) =>
    (lat: 69.05, lon: 69.17 * math.cos(lat * _rad));

double distanceMiles(LatLng a, LatLng b) {
  final per = milesPerDegree((a.latitude + b.latitude) / 2);
  final x = (a.longitude - b.longitude) * per.lon;
  final y = (a.latitude - b.latitude) * per.lat;
  return math.sqrt(x * x + y * y);
}

/// Where something ends up after going this far in this direction (degrees clockwise from north).
LatLng pointToward(LatLng from, double degrees, double miles) {
  final per = milesPerDegree(from.latitude);
  return LatLng(from.latitude + miles * math.cos(degrees * _rad) / per.lat,
      from.longitude + miles * math.sin(degrees * _rad) / per.lon);
}

double directionDegrees(LatLng a, LatLng b) {
  final per = milesPerDegree((a.latitude + b.latitude) / 2);
  return math.atan2((b.longitude - a.longitude) * per.lon,
          (b.latitude - a.latitude) * per.lat) /
      _rad %
      360;
}

String compassName(double degrees) => const [
      'north',
      'northeast',
      'east',
      'southeast',
      'south',
      'southwest',
      'west',
      'northwest',
    ][(degrees / 45).round() % 8];

/// Square miles inside a ring.
double ringArea(List<LatLng> ring) {
  final o = ring.first;
  final per = milesPerDegree(o.latitude);
  var sum = 0.0;
  for (var i = 0; i < ring.length; i++) {
    final a = ring[i];
    final b = ring[(i + 1) % ring.length];
    sum += (a.longitude - o.longitude) * (b.latitude - o.latitude) -
        (b.longitude - o.longitude) * (a.latitude - o.latitude);
  }
  return (sum / 2).abs() * per.lon * per.lat;
}

/// Miles of a line that lie inside a ring, measured in short steps.
double insideLength(List<LatLng> line, List<LatLng> ring) {
  final area = (outerRing: ring, holes: const <List<LatLng>>[]);
  var total = 0.0;
  for (var i = 1; i < line.length; i++) {
    final a = line[i - 1];
    final b = line[i];
    final miles = distanceMiles(a, b);
    final steps = (miles / 0.1).ceil().clamp(1, 200);
    for (var s = 0; s < steps; s++) {
      final t = (s + 0.5) / steps;
      final at = LatLng(a.latitude + (b.latitude - a.latitude) * t,
          a.longitude + (b.longitude - a.longitude) * t);
      if (areaContains(area, at)) total += miles / steps;
    }
  }
  return total;
}

GeoArea boundsOf(Iterable<LatLng> points) {
  var (w, s, e, n) = (180.0, 90.0, -180.0, -90.0);
  for (final p in points) {
    w = math.min(w, p.longitude);
    s = math.min(s, p.latitude);
    e = math.max(e, p.longitude);
    n = math.max(n, p.latitude);
  }
  return GeoArea(w, s, e, n);
}

/// A path's outline at its real width, for when it's wide enough to see.
List<LatLng> pathOutline(List<LatLng> line, int yards) {
  if (line.length < 2) return const [];
  final half = yards / 1760 / 2;
  final left = <LatLng>[];
  final right = <LatLng>[];
  for (var i = 0; i < line.length; i++) {
    final way = directionDegrees(
        line[math.max(0, i - 1)], line[math.min(line.length - 1, i + 1)]);
    left.add(pointToward(line[i], way - 90, half));
    right.add(pointToward(line[i], way + 90, half));
  }
  return [...left, ...right.reversed];
}

// --- Web map meters, which map servers use ---

const double _edge = 20037508.342789244;

double mercatorX(double lon) => lon * _edge / 180;

double mercatorY(double lat) {
  final rad = lat.clamp(-85.0, 85.0) * _rad;
  return math.log(math.tan(math.pi / 4 + rad / 2)) * _edge / math.pi;
}
