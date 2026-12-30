// client/lib/utils/facility_clusters.dart
// Groups map locations whose pins would overlap, like clusterFacilityItems in web/src/map/facilities.js.

import 'dart:math' as math;

import 'package:latlong2/latlong.dart';

import '../models/facility.dart';

/// Sizes as drawn. The area to tap around a pin is larger.
const double facilityPinSize = 36.0;
const double facilityGroupSize = 42.0;

/// How much two of them may cover each other before they join.
const double _overlapAllowed = 0.1;

class FacilityCluster {
  final List<Facility> facilities;
  final LatLng center;

  const FacilityCluster(this.facilities, this.center);

  bool get isSingle => facilities.length == 1;
}

/// Zoom in steps of a quarter, so groups don't change with every small pinch
/// and the real overlap stays close to the planned one.
double facilityClusterZoom(double zoom) => (zoom * 4).roundToDouble() / 4;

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

  double get size =>
      facilities.length == 1 ? facilityPinSize : facilityGroupSize;

  void addAll(_Group other, double zoom) {
    facilities.addAll(other.facilities);
    latSum += other.latSum;
    lonSum += other.lonSum;
    locate(zoom);
  }

  void locate(double zoom) {
    pixel =
        _pixel(latSum / facilities.length, lonSum / facilities.length, zoom);
    cell = (
      (pixel.x / facilityGroupSize).floor(),
      (pixel.y / facilityGroupSize).floor(),
    );
  }
}

/// Joins each group to the nearest earlier one it overlaps. Only neighboring
/// cells are compared, which keeps thousands of locations fast.
List<_Group> _join(List<_Group> items, double zoom) {
  final groups = <_Group>[];
  final grid = <(int, int), List<_Group>>{};
  for (final item in items) {
    final (cx, cy) = item.cell;
    _Group? nearest;
    var best = double.infinity;
    for (var dx = -1; dx <= 1; dx++) {
      for (var dy = -1; dy <= 1; dy++) {
        for (final g in grid[(cx + dx, cy + dy)] ?? const <_Group>[]) {
          final distance = g.pixel.distanceTo(item.pixel);
          final limit = (g.size + item.size) / 2 * (1 - _overlapAllowed);
          if (distance < limit && distance < best) {
            best = distance;
            nearest = g;
          }
        }
      }
    }
    if (nearest == null) {
      groups.add(item);
      grid.putIfAbsent(item.cell, () => []).add(item);
      continue;
    }
    final oldCell = nearest.cell;
    nearest.addAll(item, zoom);
    if (nearest.cell != oldCell) {
      grid[oldCell]?.remove(nearest);
      grid.putIfAbsent(nearest.cell, () => []).add(nearest);
    }
  }
  return groups;
}

/// Groups facilities by their distance on screen at [zoom]. Depends only on
/// the zoom, so moving the map never regroups them.
List<FacilityCluster> clusterFacilities(
    Iterable<Facility> facilities, double zoom) {
  var groups = [
    for (final f in facilities)
      if (f.lat.isFinite && f.lon.isFinite)
        _Group()
          ..facilities.add(f)
          ..latSum = f.lat
          ..lonSum = f.lon
          ..locate(zoom),
  ];
  // A growing group moves and may reach another one, so repeat until none do
  int before;
  do {
    before = groups.length;
    groups = _join(groups, zoom);
  } while (groups.length < before);

  return [
    for (final g in groups)
      FacilityCluster(
        g.facilities,
        LatLng(g.latSum / g.facilities.length, g.lonSum / g.facilities.length),
      ),
  ];
}
