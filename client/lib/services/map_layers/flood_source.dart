// client/lib/services/map_layers/flood_source.dart
// FEMA flood zones: one picture of the view, shown once the map is close enough for FEMA to draw them, and what the zone
// at a tapped spot means.

import 'dart:convert';
import 'dart:math' as math;

import 'package:latlong2/latlong.dart';

import 'map_geometry.dart';
import 'map_layer_http.dart';
import 'map_layer_models.dart';
import 'map_layer_sources.dart';
import 'radar_source.dart';

class FloodSource extends MapLayerSource {
  static const String _host = 'hazards.fema.gov';
  static const String _path = '/arcgis/rest/services/public/NFHL/MapServer';

  MapPicture? picture;

  @override
  MapLayerId get id => MapLayerId.floodZones;

  /// The zones hardly ever change. Moving the map asks for a new picture.
  @override
  Duration get every => const Duration(hours: 12);
  @override
  double get minZoom => 13;
  @override
  GeoArea areaFor(GeoArea view) => view.withMargin(0.15);

  static Uri pictureUrl(GeoArea area) {
    final left = mercatorX(area.west);
    final right = mercatorX(area.east);
    final bottom = mercatorY(area.south);
    final top = mercatorY(area.north);
    // Two meters for each dot is about what a phone shows at the first zoom with zones
    final perDot = math.max(math.max(right - left, top - bottom) / 1600, 1.0);
    return Uri.https(_host, '$_path/export', {
      'bbox':
          [left, bottom, right, top].map((n) => n.toStringAsFixed(1)).join(','),
      'bboxSR': '3857',
      'imageSR': '3857',
      'size': '${((right - left) / perDot).round().clamp(1, 1600)},'
          '${((top - bottom) / perDot).round().clamp(1, 1600)}',
      'format': 'png32',
      'transparent': 'true',
      'layers': 'show:28',
      'f': 'image',
    });
  }

  @override
  Future<LayerData> load(
      GeoArea area, GeoArea view, LayerRequest request) async {
    picture = await loadMapPicture(pictureUrl(area), area, request);
    // Zooming in asks for a sharper picture
    return const LayerData([], truncated: true);
  }

  /// The zone at a spot, or null where FEMA has none.
  Future<MapItem?> zoneAt(LatLng point, LayerRequest request) async {
    final data = jsonDecode(await request.get(
        Uri.https(_host, '$_path/28/query', {
          'geometry': '${point.longitude},${point.latitude}',
          'geometryType': 'esriGeometryPoint',
          'inSR': '4326',
          'spatialRel': 'esriSpatialRelIntersects',
          'outFields': 'FLD_ZONE,ZONE_SUBTY',
          'returnGeometry': 'false',
          'f': 'json',
        }),
        timeout: const Duration(seconds: 10)));
    final features = data is Map ? data['features'] : null;
    if (features is! List) throw const FormatException('Unexpected answer');
    final found = features.firstOrNull;
    final zone = found is Map ? found['attributes'] : null;
    return zone is Map
        ? floodZone(
            '${zone['FLD_ZONE'] ?? ''}', '${zone['ZONE_SUBTY'] ?? ''}', point)
        : null;
  }
}

/// Plain words for FEMA's zone codes.
MapItem floodZone(String zone, String detail, LatLng point) {
  final more = detail.trim().toUpperCase();
  final (title, meaning) = more.contains('FLOODWAY')
      ? (
          'Floodway',
          'The river channel and the land beside it that carries fast, deep '
              'water.'
        )
      : zone.startsWith('V')
          ? (
              'High flood risk, with waves',
              'At least a 1% chance of flooding each year, with storm waves.'
            )
          : zone.startsWith('A')
              ? (
                  'High flood risk',
                  'At least a 1% chance of flooding each year. That\'s about '
                      '1 in 4 over a 30-year mortgage.'
                )
              : more.contains('0.2 PCT')
                  ? (
                      'Moderate flood risk',
                      'A 0.2% to 1% chance of flooding each year.'
                    )
                  : more.contains('LEVEE')
                      ? (
                          'Lower risk because of a levee',
                          'Protected by a levee. Flooding is still possible if '
                              'it fails.'
                        )
                      : zone == 'D'
                          ? (
                              'Flood risk not studied',
                              'Flooding is possible here, but FEMA hasn\'t '
                                  'measured the risk.'
                            )
                          : (
                              'Low flood risk',
                              'Outside FEMA\'s high and moderate risk areas. '
                                  'Floods can still happen.'
                            );
  return MapItem(
    id: 'flood-$zone-$detail',
    layer: MapLayerId.floodZones,
    point: point,
    title: title,
    facts: [
      (
        'FEMA zone',
        [zone, detail.trim()].where((t) => t.isNotEmpty).join(', ')
      ),
      ('Meaning', meaning),
    ],
    note: 'Not for insurance decisions. FEMA National Flood Hazard Layer. FEMA '
        'doesn\'t endorse FarWarn.',
  );
}
