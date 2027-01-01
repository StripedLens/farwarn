// client/lib/widgets/map_storm_layers.dart
// Draws hurricanes, areas where one may form, and model tracks. The official forecast is always the boldest.

import 'package:material_ui/material_ui.dart';
import 'package:flutter_map/flutter_map.dart';
import 'package:latlong2/latlong.dart';

import '../design_tokens.g.dart';
import '../models/tropical_system.dart';
import '../services/map_layers/map_layer_models.dart';
import '../theme.dart';
import '../utils/geo_shapes.dart';
import 'map_points_layer.dart' show nearestCopy;

/// Model tracks have the same colors as on the website.
Color modelTrackColor(MapItem track, MissionControlPalette palette) {
  final rgb = track.color;
  if (rgb == null) return palette.accentCyan;
  final color =
      Color.fromARGB(255, (rgb >> 16) & 0xff, (rgb >> 8) & 0xff, rgb & 0xff);
  // White can't be seen on a light surface
  return (color.computeLuminance() - palette.surface.computeLuminance()).abs() <
          0.1
      ? palette.textPrimary
      : color;
}

Color _chanceColor(int? percent, MissionControlPalette palette) =>
    switch (percent ?? 0) {
      >= 70 => palette.urgencyExtreme,
      >= 40 => palette.urgencyHigh,
      _ => palette.urgencyMedium,
    };

Color _stageColor(StormPosition p, MissionControlPalette palette) =>
    switch (p.stage) {
      'M' => palette.urgencyExtreme,
      'H' => palette.urgencyHigh,
      'S' => palette.urgencyMedium,
      _ => palette.urgencyLow,
    };

Color _stageOnColor(StormPosition p, MissionControlPalette palette) =>
    switch (p.stage) {
      'M' => palette.onUrgencyExtreme,
      'H' => palette.onUrgencyHigh,
      'S' => palette.onUrgencyMedium,
      _ => palette.onUrgencyLow,
    };

class MapStormLayers extends StatefulWidget {
  final List<TropicalSystem> systems;
  final List<MapItem> models;
  const MapStormLayers(
      {super.key, required this.systems, required this.models});

  @override
  State<MapStormLayers> createState() => _MapStormLayersState();
}

class _MapStormLayersState extends State<MapStormLayers> {
  // Kept between map moves, as a cone can have thousands of points
  List<Polygon> _areas = const [];
  List<Polyline> _lines = const [];
  MissionControlPalette? _palette;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    final palette = MissionControlTheme.paletteOf(context);
    if (palette != _palette) _rebuild(palette);
  }

  @override
  void didUpdateWidget(MapStormLayers old) {
    super.didUpdateWidget(old);
    if (!_same(old.systems, widget.systems) ||
        !_same(old.models, widget.models)) {
      _rebuild(_palette!);
    }
  }

  static bool _same(List<Object> a, List<Object> b) {
    if (a.length != b.length) return false;
    for (var i = 0; i < a.length; i++) {
      if (!identical(a[i], b[i])) return false;
    }
    return true;
  }

  void _rebuild(MissionControlPalette palette) {
    _palette = palette;
    final storms = widget.systems.where((s) => !s.isDisturbance);
    List<Polygon> outlines(List<MapArea> areas, Color color, double fill,
            double width, StrokePattern pattern) =>
        [
          for (final a in areas)
            Polygon(
              points: a.outerRing,
              holePointsList: a.holes.isEmpty ? null : a.holes,
              color: color.withValues(alpha: fill),
              borderColor: color,
              borderStrokeWidth: width,
              pattern: pattern,
            ),
        ];
    const solid = StrokePattern.solid();
    _areas = [
      for (final s in widget.systems)
        if (s.isDisturbance)
          ...outlines(
              s.area, _chanceColor(s.chance7Days, palette), 0.2, 2, solid),
      for (final s in storms) ...[
        ...outlines(s.area, palette.alertAmber, 0.16, 2.5,
            StrokePattern.dashed(segments: const [10, 6])),
        for (final w in s.windFields)
          ...outlines(
              w.area,
              w.knots >= 64
                  ? palette.urgencyExtreme
                  : w.knots >= 50
                      ? palette.urgencyHigh
                      : palette.urgencyMedium,
              0.2,
              1,
              solid),
      ],
    ];
    _lines = [
      for (final m in widget.models)
        Polyline(
          points: m.line,
          color: modelTrackColor(m, palette),
          strokeWidth: 2,
          borderColor: palette.surface.withValues(alpha: 0.6),
          borderStrokeWidth: 1,
        ),
      for (final s in storms) ...[
        if (s.pastLine.length > 1)
          Polyline(
            points: s.pastLine,
            color: palette.textSecondary,
            strokeWidth: 3,
            pattern: const StrokePattern.dotted(spacingFactor: 2),
          ),
        if (s.forecastLine.length > 1)
          Polyline(
            points: s.forecastLine,
            color: palette.textPrimary,
            strokeWidth: 5,
            borderColor: palette.surface,
            borderStrokeWidth: 2,
          ),
      ],
    ];
  }

  @override
  Widget build(BuildContext context) {
    final palette = _palette!;
    final camera = MapCamera.of(context);
    final font = MediaQuery.textScalerOf(context)
        .clamp(maxScaleFactor: 1.4)
        .scale(AppThemeTokens.fontSizeXs);
    final storms = widget.systems.where((s) => !s.isDisturbance).toList();
    final showForecast = camera.zoom >= 3.5;
    Rect around(LatLng at, double size) => Rect.fromCenter(
        center: camera.latLngToScreenOffset(nearestCopy(at, camera)),
        width: size,
        height: size);
    // Text never covers the storm or its forecast positions
    final used = <Rect>[
      for (final s in storms) ...[
        around(s.point, 34),
        if (showForecast)
          for (final p in s.forecast.skip(1)) around(p.point, 20),
      ],
    ];
    // Text that would cover other text is left out. It comes back when zoomed in, and tapping always shows it.
    Marker? text(LatLng at, String label, Color edge, double down) {
      final size = Size(label.length * font * 0.68 + 12, font + 8);
      final offset = camera.latLngToScreenOffset(nearestCopy(at, camera)) +
          Offset(0, down);
      final box = Rect.fromCenter(
          center: offset, width: size.width, height: size.height);
      if (label.isEmpty || used.any(box.overlaps)) return null;
      used.add(box);
      return Marker(
        point: at,
        width: size.width,
        height: size.height + 2 * down.abs(),
        rotate: true,
        child: Align(
          alignment: down > 0
              ? Alignment.bottomCenter
              : down < 0
                  ? Alignment.topCenter
                  : Alignment.center,
          child: Container(
            height: size.height,
            alignment: Alignment.center,
            decoration: BoxDecoration(
              color: palette.surface.withValues(alpha: 0.9),
              borderRadius: BorderRadius.circular(AppThemeTokens.radiusSm),
              border: Border.all(color: edge),
            ),
            child: Text(
              label,
              maxLines: 1,
              softWrap: false,
              textScaler: TextScaler.noScaling,
              style: TextStyle(
                fontSize: font,
                height: 1,
                fontWeight: FontWeight.w600,
                color: palette.textPrimary,
              ),
            ),
          ),
        ),
      );
    }

    Marker dot(LatLng at, double size, Color color, Widget child) => Marker(
          point: at,
          width: size,
          height: size,
          rotate: true,
          child: Container(
            alignment: Alignment.center,
            decoration: BoxDecoration(
              color: color,
              shape: BoxShape.circle,
              border: Border.all(color: palette.surface, width: 1.5),
            ),
            child: child,
          ),
        );

    final dots = <Marker>[];
    // The most important text is placed first
    final labels = <Marker?>[
      for (final s in storms)
        text(s.point, s.name, palette.alertAmber, 18 + font),
      for (final s in widget.systems)
        if (s.isDisturbance && s.chance7Days != null)
          text(s.point, '${s.chance7Days}% in 7 days',
              _chanceColor(s.chance7Days, palette), 0),
    ];
    for (final s in storms) {
      if (showForecast) {
        for (final (i, p) in s.forecast.indexed) {
          if (i == 0) continue;
          dots.add(dot(
            p.point,
            22,
            _stageColor(p, palette),
            Text(
              p.stage,
              textScaler: TextScaler.noScaling,
              style: TextStyle(
                fontSize: 12,
                height: 1,
                fontWeight: FontWeight.w800,
                color: _stageOnColor(p, palette),
              ),
            ),
          ));
          labels
              .add(text(p.point, p.shortTime, palette.borderStrong, 12 + font));
        }
      }
      dots.add(dot(s.point, 34, palette.urgencyExtreme,
          Icon(Icons.cyclone, size: 24, color: palette.onUrgencyExtreme)));
    }
    for (final m in widget.models) {
      labels.add(
          text(m.line.last, m.label ?? '', modelTrackColor(m, palette), 0));
    }
    // Taps go to the map, which finds everything at that spot
    return IgnorePointer(
      child: Stack(
        fit: StackFit.expand,
        children: [
          if (_areas.isNotEmpty) PolygonLayer(polygons: _areas),
          if (_lines.isNotEmpty) PolylineLayer(polylines: _lines),
          MarkerLayer(markers: [...labels.nonNulls, ...dots]),
        ],
      ),
    );
  }
}
