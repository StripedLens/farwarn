// client/lib/utils/facility_clusters.dart
// Groups map locations whose pins would overlap, like clusterFacilityItems in web/src/map/facilities.js.

import 'dart:math' as math;

import 'package:latlong2/latlong.dart';

import '../models/facility.dart';

/// Pins are 44 wide to tap, so closer ones would cover each other.
const double facilityClusterDistance = 44.0;

class FacilityCluster {
  final List<Facility> facilities;
  final LatLng center;

  const FacilityCluster(this.facilities, this.center);

  bool get isSingle => facilities.length == 1;
}

/// Zoom in steps of a half, so groups don't change with every small pinch.
/// Rounded down, so pins in different groups are never closer than planned.
double facilityClusterZoom(double zoom) => (zoom * 2).floorToDouble() / 2;

math.Point<double> _pixel(double lat, double lon, double zoom) {
  final size = 256.0 * math.pow(2, zoom);
  final sin = math.sin(lat.clamp(-85.05, 85.05) * math.pi / 180);
  return math.Point(
    size * (lon + 180) / 360,
    size * (0.5 - math.log((1 + sin) / (1 - sin)) / (4 * math.pi)),
  );
}

class _Group {
  final List<Facility> facilities = [];
  double latSum = 0;
  double lonSum = 0;
  late math.Point<double> pixel;
  late (int, int) cell;

  void add(Facility f, double zoom) {
    facilities.add(f);
    latSum += f.lat;
    lonSum += f.lon;
    pixel =
        _pixel(latSum / facilities.length, lonSum / facilities.length, zoom);
    cell = _cellOf(pixel);
  }
}

(int, int) _cellOf(math.Point<double> p) => (
      (p.x / facilityClusterDistance).floor(),
      (p.y / facilityClusterDistance).floor(),
    );

/// Groups facilities by their distance on screen at [zoom]. Depends only on
/// the zoom, so moving the map never regroups them. Only neighboring cells
/// are compared, which keeps thousands of locations fast.
List<FacilityCluster> clusterFacilities(
    Iterable<Facility> facilities, double zoom) {
  final groups = <_Group>[];
  final grid = <(int, int), List<_Group>>{};

  for (final f in facilities) {
    if (!f.lat.isFinite || !f.lon.isFinite) continue;
    final pixel = _pixel(f.lat, f.lon, zoom);
    final (cx, cy) = _cellOf(pixel);
    _Group? nearest;
    var best = facilityClusterDistance * facilityClusterDistance;
    for (var dx = -1; dx <= 1; dx++) {
      for (var dy = -1; dy <= 1; dy++) {
        for (final g in grid[(cx + dx, cy + dy)] ?? const <_Group>[]) {
          final distance = g.pixel.squaredDistanceTo(pixel);
          if (distance < best) {
            best = distance;
            nearest = g;
          }
        }
      }
    }
    if (nearest == null) {
      nearest = _Group()..add(f, zoom);
      groups.add(nearest);
      grid.putIfAbsent(nearest.cell, () => []).add(nearest);
      continue;
    }
    final oldCell = nearest.cell;
    nearest.add(f, zoom);
    if (nearest.cell != oldCell) {
      grid[oldCell]?.remove(nearest);
      grid.putIfAbsent(nearest.cell, () => []).add(nearest);
    }
  }

  return [
    for (final g in groups)
      FacilityCluster(
        g.facilities,
        LatLng(g.latSum / g.facilities.length, g.lonSum / g.facilities.length),
      ),
  ];
}
