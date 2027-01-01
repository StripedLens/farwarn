// client/lib/services/map_layers/radar_source.dart
// Radar pictures from the Weather Service's map server, the same way as on the website. One picture covers the whole
// view, so playing an hour takes about a dozen requests, and later smoothing can blend two whole pictures.

import 'dart:math' as math;
import 'dart:ui' as ui;

import 'package:flutter/foundation.dart';

import 'map_geometry.dart';
import 'map_layer_http.dart';
import 'map_layer_models.dart';

const String _server = 'https://opengeo.ncep.noaa.gov/geoserver';

/// The radar has about one value per km; asking for more detail only makes the download larger.
const double _metersPerPixel = 500;

/// A dozen pictures of this size take about 70 MB of memory.
const int _maxPixels = 1280;

const int _stepMinutes = 5;
const int _historyMinutes = 60;

/// Each area NOAA publishes, smaller ones first.
enum RadarRegion {
  hawaii('hawaii_bref_qcd', GeoArea(-164, 15, -151, 26)),
  guam('guam_bref_qcd', GeoArea(140, 9, 150, 18)),
  carib('carib_bref_qcd', GeoArea(-90, 10, -60, 25)),
  alaska('alaska_bref_qcd', GeoArea(-176, 50, -126, 72)),
  conus('conus_bref_qcd', GeoArea(-130, 20, -60, 55));

  final String layer;
  final GeoArea box;
  const RadarRegion(this.layer, this.box);

  String get _address => '$_server/$name/$layer/ows';

  /// The area under the middle of the view, the mainland when zoomed out over it, or null.
  static RadarRegion? forView(GeoArea view) {
    final at = view.center;
    // The mainland and Caribbean boxes overlap around Florida, which belongs to the mainland
    if (at.latitude >= 24 &&
        conus.box.containsPoint(at) &&
        !(at.latitude > 50 && at.longitude < -128)) {
      return conus;
    }
    for (final region in values) {
      if (region.box.containsPoint(at)) return region;
    }
    final us = conus.box;
    return view.south < us.north &&
            view.north > us.south &&
            view.west < us.east &&
            view.east > us.west
        ? conus
        : null;
  }
}

/// What the pictures should cover.
@immutable
class RadarArea {
  final RadarRegion region;
  final GeoArea view;
  final int width;
  final int height;
  const RadarArea(this.region, this.view, this.width, this.height);

  /// [zoom] tells how many points wide the view is on screen.
  static RadarArea? of(GeoArea view, double zoom) {
    final region = RadarRegion.forView(view);
    if (region == null) return null;
    final wide = mercatorX(view.east) - mercatorX(view.west);
    final high = mercatorY(view.north) - mercatorY(view.south);
    final onScreen = 40075016.69 / (256 * math.pow(2, zoom));
    final scale = [onScreen, _metersPerPixel, math.max(wide, high) / _maxPixels]
        .reduce(math.max);
    int pixels(double meters) => (meters / scale).round().clamp(1, _maxPixels);
    return RadarArea(region, view, pixels(wide), pixels(high));
  }
}

Uri radarTimesUrl(RadarRegion region) => Uri.parse(
    '${region._address}?service=WMS&version=1.3.0&request=GetCapabilities');

/// The times NOAA lists, oldest first.
List<DateTime> parseRadarTimes(String xml) {
  final list = RegExp(r'<Dimension[^>]*name="time"[^>]*>([^<]*)<')
          .firstMatch(xml)
          ?.group(1) ??
      '';
  return [
    for (final part in list.split(','))
      if (DateTime.tryParse(part.trim()) case final time?) time.toUtc(),
  ]..sort();
}

/// The times to play, oldest first: the newest, and the nearest to each 5-minute clock mark of the last hour. Clock marks
/// stay the same as new pictures arrive, so ones already loaded are used again.
List<DateTime> pickRadarTimes(List<DateTime> times) {
  if (times.isEmpty) return const [];
  const step = _stepMinutes * 60000;
  final all = [for (final t in times) t.millisecondsSinceEpoch];
  final newest = all.last;
  final picked = {newest};
  for (var mark = newest ~/ step * step;
      mark >= newest - _historyMinutes * 60000;
      mark -= step) {
    final near =
        all.reduce((a, b) => (b - mark).abs() < (a - mark).abs() ? b : a);
    // A mark just before the newest picture would only repeat it
    if ((near - mark).abs() <= step / 2 && newest - near >= step / 2) {
      picked.add(near);
    }
  }
  return [
    for (final t in picked.toList()..sort())
      DateTime.fromMillisecondsSinceEpoch(t, isUtc: true),
  ];
}

Uri radarPictureUrl(RadarArea area, DateTime time) {
  final v = area.view;
  return Uri.parse(area.region._address).replace(queryParameters: {
    'service': 'WMS',
    'version': '1.1.1',
    'request': 'GetMap',
    'layers': area.region.layer,
    'styles': '',
    'srs': 'EPSG:3857',
    'bbox': [
      mercatorX(v.west),
      mercatorY(v.south),
      mercatorX(v.east),
      mercatorY(v.north),
    ].map((n) => n.toStringAsFixed(0)).join(','),
    'width': '${area.width}',
    'height': '${area.height}',
    'format': 'image/png8',
    'transparent': 'true',
    'time': time.toUtc().toIso8601String(),
  });
}

/// A small picture of the whole mainland, to tell "no rain here" from a picture NOAA lists but has no data for.
Uri radarProbeUrl(DateTime time) => radarPictureUrl(
    RadarArea(RadarRegion.conus, RadarRegion.conus.box, 200, 120), time);

/// A picture on the map.
class MapPicture {
  final ui.Image? image;
  final GeoArea box;

  /// Nothing is drawn on it at all.
  final bool blank;
  const MapPicture(this.image, this.box, {this.blank = false});
}

/// Reads a picture. Tests replace it, as they can't decode pictures in fake time.
Future<MapPicture> Function(Uint8List bytes, GeoArea box) decodeMapPicture =
    decodePictureBytes;

Future<MapPicture> decodePictureBytes(Uint8List bytes, GeoArea box) async {
  // Map servers report problems as text with a normal status
  if (bytes.length < 8 || bytes[0] != 0x89 || bytes[1] != 0x50) {
    throw const FormatException('No picture in the answer');
  }
  final codec = await ui.instantiateImageCodec(bytes);
  final image = (await codec.getNextFrame()).image;
  codec.dispose();
  final data = await image.toByteData();
  var blank = true;
  if (data != null) {
    final dots = data.buffer.asUint32List();
    for (final dot in dots) {
      // The last byte of each dot is how solid it is
      if (dot & 0xff000000 != 0) {
        blank = false;
        break;
      }
    }
  }
  return MapPicture(image, box, blank: blank);
}

Future<MapPicture> loadMapPicture(
        Uri url, GeoArea box, LayerRequest request) async =>
    decodeMapPicture(await request.getBytes(url, accept: 'image/png'), box);
