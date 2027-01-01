// client/lib/widgets/map_tornado_layers.dart
// Draws warnings, storms, paths, reports, outlooks, damage and rotation. Every kind has its own shape, line or label,
// never color alone, and past ones are dashed. The same look as on the website.

import 'dart:math' as math;

import 'package:material_ui/material_ui.dart';
import 'package:flutter_map/flutter_map.dart';
import 'package:latlong2/latlong.dart' hide Path;

import '../design_tokens.g.dart';
import '../services/map_layers/map_geometry.dart';
import '../services/map_layers/map_layer_models.dart';
import '../theme.dart';
import 'map_points_layer.dart' show lineOnScreen, mapText, nearestCopy;

const double _widthZoom = 11;

Color tornadoEfColor(int ef) => switch (ef) {
      0 => MapMarkColors.tornadoEf0,
      1 => MapMarkColors.tornadoEf1,
      2 => MapMarkColors.tornadoEf2,
      3 => MapMarkColors.tornadoEf3,
      4 => MapMarkColors.tornadoEf4,
      5 => MapMarkColors.tornadoEf5,
      _ => MapMarkColors.tornadoEfUnknown,
    };

Color tornadoStormColor(int level) => const [
      MapMarkColors.accentCyan,
      MapMarkColors.alertOrange,
      MapMarkColors.accentRose,
    ][level];

Color tornadoAlertColor(int level) => switch (level) {
      0 => MapMarkColors.alertYellow,
      3 => MapMarkColors.accentPurpleVivid,
      _ => MapMarkColors.alertRed,
    };

Color tornadoColor(MapItem item) {
  final mark = item.mark!;
  return switch (mark.kind) {
    TornadoKind.watch || TornadoKind.warning => tornadoAlertColor(mark.level),
    TornadoKind.storm => tornadoStormColor(mark.level),
    TornadoKind.path || TornadoKind.damage => tornadoEfColor(mark.ef),
    TornadoKind.report => MapMarkColors.alertRed,
    TornadoKind.rotation => MapMarkColors.tornadoRotation,
    TornadoKind.outlook => item.color == null
        ? MapMarkColors.tornadoEf1
        : Color.fromARGB(255, item.color! >> 16 & 255, item.color! >> 8 & 255,
            item.color! & 255),
  };
}

const StrokePattern _solid = StrokePattern.solid();
final StrokePattern _pastLine = StrokePattern.dashed(segments: const [6, 5]);

bool _same(List<MapItem> a, List<MapItem> b) {
  if (a.length != b.length) return false;
  for (var i = 0; i < a.length; i++) {
    if (!identical(a[i], b[i])) return false;
  }
  return true;
}

List<Polygon> _polygons(MapItem item) {
  final mark = item.mark!;
  final color = tornadoColor(item);
  final (width, fill) = switch (mark.kind) {
    TornadoKind.watch => (1.5, 0.05),
    TornadoKind.warning => const [
        (2.5, 0.12),
        (5.0, 0.18),
        (5.0, 0.25)
      ][(mark.level - 1).clamp(0, 2)],
    TornadoKind.storm => (const [1.5, 2.5, 4.0][mark.level], 0.12),
    TornadoKind.damage => (2.0, 0.3),
    _ => (2.0, 0.15),
  };
  return [
    for (final area in item.polygons)
      Polygon(
        points: area.outerRing,
        holePointsList: area.holes.isEmpty ? null : area.holes,
        color: color.withValues(alpha: fill),
        borderColor: color,
        borderStrokeWidth: width,
        pattern: mark.past ? _pastLine : _solid,
      ),
  ];
}

/// Warnings, outlooks and damage areas. They sit below the user's own alerts.
class MapTornadoAreas extends StatefulWidget {
  final List<MapItem> items;
  const MapTornadoAreas({super.key, required this.items});

  @override
  State<MapTornadoAreas> createState() => _MapTornadoAreasState();
}

class _MapTornadoAreasState extends State<MapTornadoAreas> {
  // Kept between map moves, as outlines can have thousands of points
  late List<Polygon> _areas = _build();

  @override
  void didUpdateWidget(MapTornadoAreas old) {
    super.didUpdateWidget(old);
    if (!_same(old.items, widget.items)) _areas = _build();
  }

  List<Polygon> _build() => [
        // The strongest come first in the list, so they are drawn last
        for (final item in widget.items.reversed)
          if (item.polygons.isNotEmpty && item.mark!.kind != TornadoKind.storm)
            ..._polygons(item),
      ];

  @override
  Widget build(BuildContext context) => PolygonLayer(polygons: _areas);
}

/// Storms, paths, reports, rotation and all labels. They sit above the user's alerts.
class MapTornadoMarks extends StatefulWidget {
  final List<MapItem> items;
  const MapTornadoMarks({super.key, required this.items});

  @override
  State<MapTornadoMarks> createState() => _MapTornadoMarksState();
}

class _MapTornadoMarksState extends State<MapTornadoMarks> {
  List<Polygon> _areas = const [];
  List<Polyline> _lines = const [];
  bool? _wide;

  void _build(bool wide) {
    _wide = wide;
    final items = widget.items.reversed.toList();
    _areas = [
      for (final item in items)
        if (item.mark!.kind == TornadoKind.storm)
          ..._polygons(item)
        else if (wide && item.line.length > 1 && (item.mark!.yards ?? 0) > 0)
          Polygon(
            points: pathOutline(item.line, item.mark!.yards!),
            color: tornadoColor(item).withValues(alpha: 0.3),
            borderColor: tornadoColor(item),
            borderStrokeWidth: 1,
          ),
    ];
    _lines = [
      for (final item in items)
        if (item.mark!.kind == TornadoKind.storm) ...[
          if (item.mark!.trail.length > 1)
            Polyline(
              points: item.mark!.trail,
              color: tornadoColor(item).withValues(alpha: 0.7),
              strokeWidth: 2,
              pattern: const StrokePattern.dotted(spacingFactor: 3),
            ),
          if (item.mark!.ahead case final tip?)
            Polyline(
              points: [item.point, tip],
              color: tornadoColor(item),
              strokeWidth: 2.5,
            ),
        ] else if (item.line.length > 1) ...[
          Polyline(
            points: item.line,
            color: MapMarkColors.mapInk.withValues(alpha: 0.5),
            strokeWidth: 6,
          ),
          Polyline(
            points: item.line,
            color: tornadoColor(item),
            strokeWidth: 3.5,
            pattern: item.mark!.surveyed
                ? _solid
                : StrokePattern.dashed(segments: const [8, 6]),
          ),
        ],
    ];
  }

  @override
  void didUpdateWidget(MapTornadoMarks old) {
    super.didUpdateWidget(old);
    if (!_same(old.items, widget.items)) _wide = null;
  }

  @override
  Widget build(BuildContext context) {
    final camera = MapCamera.of(context);
    final wide = camera.zoom >= _widthZoom;
    if (wide != _wide) _build(wide);
    return Stack(
      fit: StackFit.expand,
      children: [
        if (_areas.isNotEmpty) PolygonLayer(polygons: _areas),
        if (_lines.isNotEmpty) PolylineLayer(polylines: _lines),
        IgnorePointer(
          child: RepaintBoundary(
            child: CustomPaint(
              size: Size.infinite,
              painter: _MarkPainter(
                widget.items,
                camera,
                MissionControlTheme.paletteOf(context),
                MediaQuery.textScalerOf(context)
                    .clamp(maxScaleFactor: 1.4)
                    .scale(12),
              ),
            ),
          ),
        ),
      ],
    );
  }
}

class _MarkPainter extends CustomPainter {
  final List<MapItem> items;
  final MapCamera camera;
  final MissionControlPalette palette;
  final double fontSize;
  _MarkPainter(this.items, this.camera, this.palette, this.fontSize);

  @override
  void paint(Canvas canvas, Size size) {
    final screen = (Offset.zero & size).inflate(40);
    Offset at(LatLng p) => camera.latLngToScreenOffset(nearestCopy(p, camera));
    final labels = <(Offset, String, Color)>[];
    for (final item in items.reversed) {
      final mark = item.mark!;
      final color = tornadoColor(item);
      final spot =
          at(mark.kind == TornadoKind.outlook ? _topOf(item) : item.point);
      final seen = screen.contains(spot);
      switch (mark.kind) {
        case TornadoKind.storm:
          if (mark.ahead case final tip?) {
            _arrow(canvas, [spot, at(tip)], color);
          }
          if (seen) {
            _dot(canvas, spot, const [4.0, 6.0, 8.0][mark.level], color);
          }
        case TornadoKind.path:
          if (item.line.length > 1) {
            _arrow(canvas, lineOnScreen(item.line, camera), color);
          }
          if (seen) _dot(canvas, spot, camera.zoom < 7 ? 3 : 5, color);
        case TornadoKind.report:
          if (seen) _report(canvas, spot, color);
        case TornadoKind.rotation:
          if (seen) {
            canvas
              ..drawCircle(
                  spot, 5, Paint()..color = color.withValues(alpha: 0.15))
              ..drawCircle(
                  spot,
                  5,
                  Paint()
                    ..color = color
                    ..strokeWidth = 2
                    ..style = PaintingStyle.stroke);
          }
        case _:
      }
      final named =
          mark.kind != TornadoKind.path || camera.zoom >= 8 || mark.ef >= 3;
      if (seen && named && mark.badge != null) {
        labels.add((
          mark.kind == TornadoKind.warning ? spot : spot + const Offset(0, -18),
          mark.badge!,
          color
        ));
      }
    }
    // The strongest were added last. One that would cover it is left out until the map is closer.
    final used = <Rect>[];
    for (final (spot, words, color) in labels.reversed) {
      final text = mapText(words, fontSize, MapMarkColors.textWhite);
      final box = Rect.fromCenter(
          center: spot, width: text.width + 10, height: text.height + 6);
      if (used.any(box.overlaps)) continue;
      used.add(box);
      final shape = RRect.fromRectAndRadius(
          box, const Radius.circular(AppThemeTokens.radiusSm));
      canvas
        ..drawRRect(
            shape, Paint()..color = MapMarkColors.mapInk.withValues(alpha: 0.9))
        ..drawRRect(
            shape,
            Paint()
              ..color = color
              ..strokeWidth = 1.5
              ..style = PaintingStyle.stroke);
      text.paint(canvas, box.topLeft + const Offset(5, 3));
    }
  }

  static LatLng _topOf(MapItem item) {
    final box = boundsOf(item.polygons.expand((a) => a.outerRing));
    return LatLng(box.north, (box.west + box.east) / 2);
  }

  static void _dot(Canvas canvas, Offset at, double radius, Color color) =>
      canvas
        ..drawCircle(at, radius, Paint()..color = color)
        ..drawCircle(
            at,
            radius,
            Paint()
              ..color = MapMarkColors.mapInk
              ..strokeWidth = 1.5
              ..style = PaintingStyle.stroke);

  /// The tip of a line, pointing the way it goes. Left out while the line is too short to need it.
  static void _arrow(Canvas canvas, List<Offset> line, Color color) {
    final tip = line.last;
    final from =
        line.lastWhere((p) => (p - tip).distance > 2, orElse: () => line.first);
    if ((line.first - tip).distance < 10) return;
    final way = (tip - from).direction;
    Offset wing(double turn) =>
        tip + Offset.fromDirection(way + turn * math.pi / 180, 12);
    canvas.drawPath(
        Path()
          ..moveTo(wing(150).dx, wing(150).dy)
          ..lineTo(tip.dx, tip.dy)
          ..lineTo(wing(-150).dx, wing(-150).dy),
        Paint()
          ..color = color
          ..strokeWidth = 3.5
          ..strokeCap = StrokeCap.round
          ..strokeJoin = StrokeJoin.round
          ..style = PaintingStyle.stroke);
  }

  /// A triangle pointing down.
  static void _report(Canvas canvas, Offset at, Color color) {
    final shape = Path()
      ..moveTo(at.dx - 9, at.dy - 8)
      ..lineTo(at.dx + 9, at.dy - 8)
      ..lineTo(at.dx, at.dy + 9)
      ..close();
    canvas
      ..drawPath(shape, Paint()..color = color)
      ..drawPath(
          shape,
          Paint()
            ..color = MapMarkColors.textWhite
            ..strokeWidth = 1.5
            ..strokeJoin = StrokeJoin.round
            ..style = PaintingStyle.stroke);
  }

  @override
  bool shouldRepaint(_MarkPainter old) =>
      old.camera != camera ||
      old.palette != palette ||
      old.fontSize != fontSize ||
      !_same(old.items, items);
}
