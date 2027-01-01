// client/lib/widgets/map_points_layer.dart
// Draws the points of all map layers in one go, which stays smooth with hundreds of them. Each has its layer's icon, so
// color isn't the only difference.

import 'dart:async';
import 'dart:math' as math;

import 'package:material_ui/material_ui.dart';
import 'package:flutter_map/flutter_map.dart';
import 'package:latlong2/latlong.dart';

import '../services/map_layers/flight_source.dart';
import '../services/map_layers/map_layer_models.dart';
import '../design_tokens.g.dart';
import '../theme.dart';
import '../utils/geo_shapes.dart';
import 'map_tornado_layers.dart' show tornadoColor;

Color mapLayerColor(MapLayerId id, MissionControlPalette palette) =>
    switch (id) {
      MapLayerId.radar => palette.primary,
      MapLayerId.areaAlerts => palette.urgencyHigh,
      MapLayerId.storms => palette.urgencyExtreme,
      MapLayerId.stormModels => palette.accentCyan,
      MapLayerId.outlooks => palette.urgencyMedium,
      MapLayerId.tornadoAlerts => palette.alertRed,
      MapLayerId.stormRotation => palette.alertOrange,
      MapLayerId.tornadoReports => palette.alertAmber,
      MapLayerId.tornadoOutlook => palette.safeGreen,
      MapLayerId.floodZones => palette.accentCyan,
      MapLayerId.hotspots => palette.alertOrange,
      MapLayerId.rivers => palette.primary,
      MapLayerId.buoys => palette.accentCyan,
      MapLayerId.tides => palette.safeGreen,
      MapLayerId.flights => palette.textPrimary,
    };

Color mapLayerOnColor(MapLayerId id, MissionControlPalette palette) =>
    switch (id) {
      MapLayerId.radar => palette.onPrimary,
      MapLayerId.areaAlerts => palette.onUrgencyHigh,
      MapLayerId.storms => palette.onUrgencyExtreme,
      MapLayerId.stormModels => palette.onAccentCyan,
      MapLayerId.outlooks => palette.onUrgencyMedium,
      MapLayerId.tornadoAlerts => palette.onAlertRed,
      MapLayerId.stormRotation => palette.onAlertOrange,
      MapLayerId.tornadoReports => palette.onAlertAmber,
      MapLayerId.tornadoOutlook => palette.onSafeGreen,
      MapLayerId.floodZones => palette.onAccentCyan,
      MapLayerId.hotspots => palette.onAlertOrange,
      MapLayerId.rivers => palette.onPrimary,
      MapLayerId.buoys => palette.onAccentCyan,
      MapLayerId.tides => palette.onSafeGreen,
      MapLayerId.flights => palette.surface,
    };

/// Tornado items have their own colors, such as one for each EF rating.
Color mapItemColor(MapItem item, MissionControlPalette palette) =>
    item.mark == null ? mapLayerColor(item.layer, palette) : tornadoColor(item);

const double _radius = 11;

/// How far from a point a tap still counts.
const double mapPointTapRadius = 24;

/// Around the date line the same place is on the map more than once. This gives the one closest to the middle.
LatLng nearestCopy(LatLng point, MapCamera camera) {
  final middle = camera.center.longitude;
  return LatLng(
      point.latitude, middle + (point.longitude - middle + 180) % 360 - 180);
}

Offset _onScreen(LatLng point, MapCamera camera) =>
    camera.latLngToScreenOffset(nearestCopy(point, camera));

/// Kept in one piece where it crosses the date line.
List<Offset> lineOnScreen(List<LatLng> line, MapCamera camera) {
  var lon = nearestCopy(line.first, camera).longitude;
  return [
    for (final p in line)
      camera.latLngToScreenOffset(
          LatLng(p.latitude, lon += (p.longitude - lon + 180) % 360 - 180)),
  ];
}

/// The points and lines close to [tap], nearest first.
List<MapItem> mapItemsNear(
    Offset tap, Iterable<MapItem> items, MapCamera camera,
    {FlightPose Function(MapItem flight)? poseOf}) {
  final near = <(double, MapItem)>[];
  for (final item in items) {
    final d = item.line.length < 2
        ? (_onScreen(_placeOf(item, poseOf), camera) - tap).distance
        : distanceToLine(tap, lineOnScreen(item.line, camera));
    if (d <= (item.line.length < 2 ? mapPointTapRadius : 14)) {
      near.add((d, item));
    }
  }
  near.sort((a, b) => a.$1.compareTo(b.$1));
  return [for (final n in near) n.$2];
}

LatLng _placeOf(MapItem item, FlightPose Function(MapItem flight)? poseOf) =>
    poseOf == null || item.layer != MapLayerId.flights
        ? item.point
        : poseOf(item).point;

class MapPointsLayer extends StatelessWidget {
  final List<MapItem> items;

  /// Where aircraft are right now, and what says when to draw them again.
  final FlightPose Function(MapItem flight)? poseOf;
  final Listenable? repaint;

  /// Text is shown from this zoom on, if there aren't too many points.
  static const double labelZoom = 9;
  static const int maxLabels = 80;

  const MapPointsLayer(
      {super.key, required this.items, this.poseOf, this.repaint});

  @override
  Widget build(BuildContext context) => IgnorePointer(
        child: RepaintBoundary(
          child: SizedBox.expand(
            child: CustomPaint(
              painter: _PointsPainter(
                items,
                MapCamera.of(context),
                MissionControlTheme.paletteOf(context),
                MediaQuery.textScalerOf(context)
                    .clamp(maxScaleFactor: 1.4)
                    .scale(12),
                poseOf,
                repaint,
              ),
            ),
          ),
        ),
      );
}

final Map<(String, double, Color), TextPainter> _texts = {};

/// Laid-out text, kept for the next frame.
TextPainter mapText(String text, double size, Color color, {IconData? icon}) {
  final key = ('${icon?.codePoint ?? ''}$text', size, color);
  final known = _texts[key];
  if (known != null) return known;
  if (_texts.length > 1000) _texts.clear();
  return _texts[key] = TextPainter(
    textDirection: TextDirection.ltr,
    text: TextSpan(
      text: icon == null ? text : String.fromCharCode(icon.codePoint),
      style: TextStyle(
        color: color,
        fontSize: size,
        height: 1,
        fontWeight: icon == null ? FontWeight.w600 : null,
        fontFamily: icon?.fontFamily ?? AppThemeTokens.fontFamily,
        package: icon?.fontPackage,
      ),
    ),
  )..layout();
}

class _PointsPainter extends CustomPainter {
  final List<MapItem> items;
  final MapCamera camera;
  final MissionControlPalette palette;
  final double fontSize;

  final FlightPose Function(MapItem flight)? poseOf;

  _PointsPainter(this.items, this.camera, this.palette, this.fontSize,
      this.poseOf, Listenable? repaint)
      : super(repaint: repaint);

  @override
  void paint(Canvas canvas, Size size) {
    final screen = (Offset.zero & size).inflate(_radius);
    final shown = <(Offset, double?, MapItem)>[];
    for (final item in items) {
      final pose = item.layer == MapLayerId.flights ? poseOf?.call(item) : null;
      final at = _onScreen(pose?.point ?? item.point, camera);
      if (screen.contains(at)) shown.add((at, pose?.heading, item));
    }
    final labels = camera.zoom >= MapPointsLayer.labelZoom &&
        shown.length <= MapPointsLayer.maxLabels;
    final edge = Paint()
      ..style = PaintingStyle.stroke
      ..strokeWidth = 1.5
      ..color = palette.surface;
    final fill = Paint();
    // The most important come first in the list, so they are drawn last
    for (final (at, heading, item) in shown.reversed) {
      final strongHotspot = item.layer == MapLayerId.hotspots && item.strong;
      final color =
          strongHotspot ? palette.alertRed : mapLayerColor(item.layer, palette);
      if (item.layer == MapLayerId.flights) {
        _paintPlane(canvas, at, heading ?? item.heading ?? 0,
            item.strong ? palette.alertRed : color);
        continue;
      }
      final iconColor = strongHotspot
          ? palette.onAlertRed
          : mapLayerOnColor(item.layer, palette);
      canvas
        ..drawCircle(at, _radius, fill..color = color)
        ..drawCircle(at, _radius, edge);
      final icon = mapText('', 14, iconColor, icon: item.layer.icon);
      icon.paint(canvas, at - Offset(icon.width / 2, icon.height / 2));
    }
    if (!labels) return;
    // Text that would cover other text is left out. It comes back when zoomed in, and tapping always shows it.
    final used = <Rect>[];
    for (final (at, _, item) in shown) {
      if (item.label == null) continue;
      final text = mapText(item.label!, fontSize, palette.textPrimary);
      final box = Rect.fromLTWH(at.dx + _radius + 2,
          at.dy - text.height / 2 - 2, text.width + 8, text.height + 4);
      if (used.any(box.overlaps)) continue;
      used.add(box);
      canvas.drawRRect(
          RRect.fromRectAndRadius(
              box, const Radius.circular(AppThemeTokens.radiusSm)),
          fill..color = palette.surface.withValues(alpha: 0.88));
      text.paint(canvas, box.topLeft + const Offset(4, 2));
    }
  }

  /// Points the way it's flying. The icon itself points north.
  void _paintPlane(Canvas canvas, Offset at, double heading, Color color) {
    canvas
      ..save()
      ..translate(at.dx, at.dy)
      ..rotate((heading + camera.rotation) * math.pi / 180);
    // A larger one behind it keeps it visible on any map
    for (final (size, shade) in [(26.0, palette.surface), (20.0, color)]) {
      final icon = mapText('', size, shade, icon: MapLayerId.flights.icon);
      icon.paint(canvas, Offset(-icon.width / 2, -icon.height / 2));
    }
    canvas.restore();
  }

  @override
  bool shouldRepaint(_PointsPainter old) =>
      old.items != items ||
      old.camera != camera ||
      old.palette != palette ||
      old.fontSize != fontSize;
}

/// Aircraft, drawn again about 30 times a second while they fly.
class MapFlightsLayer extends StatefulWidget {
  final List<MapItem> items;
  final FlightPose Function(MapItem flight) poseOf;
  const MapFlightsLayer({super.key, required this.items, required this.poseOf});

  @override
  State<MapFlightsLayer> createState() => _MapFlightsLayerState();
}

class _MapFlightsLayerState extends State<MapFlightsLayer>
    with SingleTickerProviderStateMixin {
  static const Duration _frame = Duration(milliseconds: 30);
  final ValueNotifier<int> _frames = ValueNotifier(0);
  Duration _last = Duration.zero;
  bool _still = false;

  // It stops by itself while the map is covered or the app is in the background
  late final _ticker = createTicker((at) {
    if (at - _last < (_still ? const Duration(seconds: 2) : _frame)) return;
    _last = at;
    _frames.value++;
  });

  @override
  void initState() {
    super.initState();
    unawaited(_ticker.start());
  }

  @override
  void dispose() {
    _ticker.dispose();
    _frames.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    // People who asked for less motion get a new position now and then
    _still = MediaQuery.disableAnimationsOf(context);
    return MapPointsLayer(
        items: widget.items, poseOf: widget.poseOf, repaint: _frames);
  }
}
