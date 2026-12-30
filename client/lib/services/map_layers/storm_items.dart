// client/lib/services/map_layers/storm_items.dart
// What the cards say about hurricanes and areas that may develop.

import '../../models/tropical_system.dart';
import 'map_layer_models.dart';
import 'map_layer_sources.dart';

MapItem stormItem(TropicalSystem s) {
  final heading = s.headingDeg;
  final speed = s.speedMph;
  return MapItem(
    id: s.id,
    layer: s.isDisturbance ? MapLayerId.outlooks : MapLayerId.storms,
    point: s.point,
    title: s.isDisturbance
        ? (s.name.isEmpty ? 'Where a storm may form' : s.name)
        : s.title,
    label: s.isDisturbance
        ? (s.chance7Days == null ? null : '${s.chance7Days}%')
        : s.name,
    facts: [
      if (s.isDisturbance) ...[
        if (s.chance2Days != null) ('Chance in 2 days', '${s.chance2Days}%'),
        if (s.chance7Days != null) ('Chance in 7 days', '${s.chance7Days}%'),
      ] else ...[
        if (s.windMph != null && s.windMph! > 0)
          ('Top winds', '${s.windMph} mph'),
        if (speed != null)
          (
            'Moving',
            speed <= 0
                ? 'Hardly at all'
                : heading == null
                    ? '$speed mph'
                    : '${compass(heading.toDouble())} at $speed mph'
          ),
        if (s.pressureMb != null) ('Pressure', '${s.pressureMb} mb'),
      ],
      if (s.basin.isNotEmpty) ('Ocean area', s.basin),
    ],
    note: s.isDisturbance
        ? (s.summary.isEmpty ? null : s.summary)
        : 'The cone shows where the center will probably go. Wind, rain and '
            'flooding reach far outside it.',
    link: s.link,
    strong: true,
    polygons: s.area,
  );
}

/// One card for each forecast position.
List<MapItem> forecastItems(TropicalSystem s) => [
      for (final (i, p) in s.forecast.indexed)
        // The first one is where the storm is now
        if (i > 0)
          MapItem(
            id: '${s.id}:$i',
            layer: MapLayerId.storms,
            point: p.point,
            title: '${s.name.isEmpty ? 'Storm' : s.name} forecast',
            label: p.shortTime,
            facts: [
              if (p.time.isNotEmpty) ('Expected', p.time),
              if (p.stageName.isNotEmpty)
                (
                  'As a',
                  p.category.isEmpty
                      ? p.stageName
                      : '${p.stageName} (${p.category})'
                ),
              if (p.wind.isNotEmpty) ('Top winds', p.wind),
              if (p.gusts.isNotEmpty) ('Gusts', p.gusts),
            ],
            note: 'Official forecast from the National Hurricane Center.',
            link: s.link,
          ),
    ];
