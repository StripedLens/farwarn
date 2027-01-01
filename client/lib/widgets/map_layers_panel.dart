// client/lib/widgets/map_layers_panel.dart
// The list of map layers, background maps and filters. Shown as a sheet on phones and beside the map on wider screens.

import 'package:material_ui/material_ui.dart';
import 'package:url_launcher/url_launcher.dart';

import '../design_tokens.g.dart';
import '../services/map_layers/map_layer_controller.dart';
import '../services/map_layers/map_layer_models.dart';
import '../services/map_layers/map_layer_sources.dart';
import '../theme.dart';
import 'map_basemap_layer.dart';
import 'map_points_layer.dart';
import 'map_storm_layers.dart';
import 'map_tornado_section.dart';
import 'stitch_settings_components.dart';

class MapLayersPanel extends StatelessWidget {
  final ScrollController? scrollController;

  /// Shows a close button. A sheet has none, as it closes by dragging or tapping the map.
  final VoidCallback? onClose;
  final MapLayerController layers;
  final void Function(MapLayerId id, bool on) onLayerChanged;
  final ValueChanged<int> onHotspotHours;
  final double radarOpacity;
  final ValueChanged<double> onRadarOpacity;
  final double floodOpacity;
  final ValueChanged<double> onFloodOpacity;
  final Set<MapAlertType> hiddenAlertTypes;
  final void Function(MapAlertType type, bool visible) onAlertType;
  final MapBasemap basemap;
  final ValueChanged<MapBasemap> onBasemap;
  final bool showExtreme;
  final bool showSevere;
  final bool showModerateOther;
  final ValueChanged<bool> onShowExtreme;
  final ValueChanged<bool> onShowSevere;
  final ValueChanged<bool> onShowModerateOther;
  final bool threatenedOnly;
  final ValueChanged<bool> onThreatenedOnly;

  /// Null when there is nothing to reset.
  final VoidCallback? onReset;

  const MapLayersPanel({
    super.key,
    this.scrollController,
    this.onClose,
    required this.layers,
    required this.onLayerChanged,
    required this.onHotspotHours,
    required this.radarOpacity,
    required this.onRadarOpacity,
    required this.floodOpacity,
    required this.onFloodOpacity,
    required this.hiddenAlertTypes,
    required this.onAlertType,
    required this.basemap,
    required this.onBasemap,
    required this.showExtreme,
    required this.showSevere,
    required this.showModerateOther,
    required this.onShowExtreme,
    required this.onShowSevere,
    required this.onShowModerateOther,
    required this.threatenedOnly,
    required this.onThreatenedOnly,
    required this.onReset,
  });

  static const Map<MapLayerId, String> _about = {
    MapLayerId.radar: 'Rain and snow, updated every few minutes',
    MapLayerId.areaAlerts: 'Everywhere on the map, not only your locations',
    MapLayerId.storms: 'Official track, cone, winds and past path',
    MapLayerId.stormModels: 'Where each computer model sends the storm',
    MapLayerId.outlooks: 'Areas to watch in the next 7 days',
    MapLayerId.tornadoAlerts: 'Everywhere in the US',
    MapLayerId.stormRotation: 'Rotating storms and where they\'re going',
    MapLayerId.tornadoReports: 'Last 24 hours, and surveyed paths of 7 days',
    MapLayerId.tornadoOutlook: 'Chance of a tornado, today or tomorrow',
    MapLayerId.floodZones: 'Flood risk, when zoomed in close',
    MapLayerId.hotspots: 'Heat seen from space',
    MapLayerId.rivers: 'Water levels',
    MapLayerId.buoys: 'Waves, wind and temperature',
    MapLayerId.tides: 'Water levels along the coast',
    MapLayerId.flights: 'Aircraft in the air right now',
  };

  static const List<(String, String)> _credits = [
    (
      'Radar, storms and tornado surveys: NOAA / National Weather Service',
      'https://www.weather.gov/'
    ),
    (
      'Past warnings and tornado reports: Iowa State University',
      'https://mesonet.agron.iastate.edu/'
    ),
    (
      'Flood zones: FEMA',
      'https://www.fema.gov/flood-maps/national-flood-hazard-layer'
    ),
    ('Rivers: USGS', 'https://waterdata.usgs.gov/'),
    ('Buoys: NOAA NDBC', 'https://www.ndbc.noaa.gov/'),
    ('Tides: NOAA CO-OPS', 'https://tidesandcurrents.noaa.gov/'),
    ('Hurricanes: National Hurricane Center', 'https://www.nhc.noaa.gov/'),
    (
      'Hotspots: NASA VIIRS, Esri',
      'https://www.earthdata.nasa.gov/data/tools/firms'
    ),
    ('Flights: adsb.lol (ODbL)', 'https://www.adsb.lol/'),
    (
      'Flight data: FlyItalyADSB (flyitalyadsb.com), CC BY-SA 4.0',
      'https://flyitalyadsb.com'
    ),
    (
      'Street and dark maps: OpenFreeMap © OpenMapTiles',
      'https://openfreemap.org'
    ),
    ('Map data from OpenStreetMap', 'https://www.openstreetmap.org/copyright'),
    ('Satellite and terrain maps: USGS', 'https://www.usgs.gov/'),
  ];

  @override
  Widget build(BuildContext context) {
    final palette = MissionControlTheme.paletteOf(context);
    return ListenableBuilder(
      listenable: layers,
      builder: (context, _) {
        final list = _list(palette);
        if (onClose == null) return list;
        // Beside the map, the close button stays in sight
        return Column(
          children: [
            Padding(
              padding: const EdgeInsets.fromLTRB(16, 8, 8, 0),
              child: _title(palette),
            ),
            Expanded(child: list),
          ],
        );
      },
    );
  }

  Widget _title(MissionControlPalette palette) => Row(
        children: [
          Expanded(
            child: Text(
              'Map Layers & Filters',
              style: TextStyle(
                fontSize: 16,
                fontWeight: FontWeight.bold,
                color: palette.textPrimary,
              ),
            ),
          ),
          if (onReset != null)
            TextButton(
              key: const Key('map_filters_reset_button'),
              onPressed: onReset,
              child:
                  const Text('Reset filters', style: TextStyle(fontSize: 12)),
            ),
          if (onClose != null)
            IconButton(
              key: const Key('map_layers_close_button'),
              tooltip: 'Close layers',
              icon: Icon(Icons.close, color: palette.textSecondary),
              onPressed: onClose,
            ),
        ],
      );

  Widget _list(MissionControlPalette palette) => SingleChildScrollView(
        key: const Key('map_layers_panel'),
        controller: scrollController,
        padding: const EdgeInsets.fromLTRB(16, 12, 16, 20),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            if (onClose == null)
              Center(
                child: Container(
                  width: 36,
                  height: 4,
                  margin: const EdgeInsets.only(bottom: 10),
                  decoration: BoxDecoration(
                    color: palette.borderStrong,
                    borderRadius:
                        BorderRadius.circular(AppThemeTokens.radiusXs),
                  ),
                ),
              ),
            if (onClose == null) _title(palette),
            const SizedBox(height: 10),
            MapTimeSwitch(
                history: layers.history.on, onChanged: layers.setHistory),
            if (layers.history.on) ...[
              _heading(palette, 'TORNADO HISTORY'),
              MapHistoryOptions(layers: layers),
            ] else ...[
              _heading(palette, 'RADAR'),
              _layer(palette, MapLayerId.radar),
              if (layers.isOn(MapLayerId.radar)) _radarOptions(palette),
              _heading(palette, 'TORNADO'),
              for (final id in const [
                MapLayerId.tornadoAlerts,
                MapLayerId.stormRotation,
                MapLayerId.tornadoReports,
                MapLayerId.tornadoOutlook,
              ]) ...[
                _layer(palette, id),
                if (layers.isOn(id)) TornadoOptions(layers: layers, id: id),
              ],
            ],
            _heading(palette, 'STORMS & WARNINGS'),
            _alertType(palette, MapAlertType.severe),
            _alertType(palette, MapAlertType.heavyRain),
            _layer(palette, MapLayerId.areaAlerts),
            _layer(palette, MapLayerId.storms),
            _layer(palette, MapLayerId.stormModels),
            if (layers.modelTracks.isNotEmpty) _modelLegend(palette),
            _layer(palette, MapLayerId.outlooks),
            _heading(palette, 'FIRE & QUAKES'),
            _alertType(palette, MapAlertType.wildfires),
            _alertType(palette, MapAlertType.earthquakes),
            _layer(palette, MapLayerId.hotspots),
            if (layers.isOn(MapLayerId.hotspots)) _hotspotOptions(),
            _heading(palette, 'WATER'),
            _layer(palette, MapLayerId.rivers),
            _layer(palette, MapLayerId.buoys),
            _layer(palette, MapLayerId.tides),
            _layer(palette, MapLayerId.floodZones),
            if (layers.isOn(MapLayerId.floodZones))
              FloodOptions(opacity: floodOpacity, onOpacity: onFloodOpacity),
            if (!layers.history.on) ...[
              _heading(palette, 'FLIGHTS'),
              _layer(palette, MapLayerId.flights),
              if (layers.isOn(MapLayerId.flights)) _flightNote(palette),
            ],
            _heading(palette, 'BASEMAP'),
            Wrap(
              spacing: 8,
              runSpacing: 4,
              children: [
                for (final choice in MapBasemap.values)
                  ChoiceChip(
                    key: Key('basemap_${choice.name}'),
                    label: Text(choice.label),
                    selected: basemap == choice,
                    onSelected: (_) => onBasemap(choice),
                  ),
              ],
            ),
            _heading(palette, 'HAZARD SEVERITY FILTERS'),
            Wrap(
              spacing: 8,
              runSpacing: 4,
              children: [
                _filter(palette, 'map_filter_extreme', 'Extreme',
                    palette.urgencyExtreme, showExtreme, onShowExtreme),
                _filter(palette, 'map_filter_severe', 'Severe',
                    palette.urgencyHigh, showSevere, onShowSevere),
                _filter(
                    palette,
                    'map_filter_moderate_other',
                    'Moderate / Other',
                    palette.urgencyMedium,
                    showModerateOther,
                    onShowModerateOther),
              ],
            ),
            SwitchListTile(
              key: const Key('map_filter_threatened_only'),
              contentPadding: EdgeInsets.zero,
              dense: true,
              title: Text(
                'Threatened facilities only',
                style: TextStyle(fontSize: 13, color: palette.textPrimary),
              ),
              subtitle: Text(
                'Hide nominal facilities without active alerts',
                style: TextStyle(
                    fontSize: AppThemeTokens.fontSizeXs,
                    color: palette.textSecondary),
              ),
              value: threatenedOnly,
              onChanged: onThreatenedOnly,
            ),
            _heading(palette, 'COLOR LEGEND'),
            Wrap(
              key: const Key('map_color_legend'),
              spacing: 14,
              runSpacing: 8,
              children: [
                _legend(
                    palette, palette.urgencyExtreme, 'Extreme / Threatened'),
                _legend(palette, palette.urgencyHigh, 'Severe'),
                _legend(palette, palette.urgencyMedium, 'Moderate / Other'),
                _legend(palette, palette.safeGreen, 'Nominal Facility'),
                _legend(palette, palette.alertAmber, 'Unverified Status'),
              ],
            ),
            _heading(palette, 'MAP DATA FROM'),
            for (final (text, url) in _credits)
              StitchTappableRow(
                padding:
                    const EdgeInsets.symmetric(vertical: 10, horizontal: 4),
                onTap: () => launchUrl(Uri.parse(url),
                    mode: LaunchMode.externalApplication),
                child: Text(
                  text,
                  style: TextStyle(
                    fontSize: AppThemeTokens.fontSizeXs,
                    color: palette.primary,
                  ),
                ),
              ),
          ],
        ),
      );

  Widget _heading(MissionControlPalette palette, String text) => Padding(
        padding: const EdgeInsets.only(top: 18, bottom: 6),
        child: Text(
          text,
          style: TextStyle(
            fontSize: AppThemeTokens.fontSizeXs,
            fontWeight: FontWeight.w700,
            letterSpacing: 0.8,
            color: palette.textSecondary,
          ),
        ),
      );

  Widget _switch({
    required Key key,
    required MissionControlPalette palette,
    required IconData icon,
    required Color color,
    required String title,
    String? subtitle,
    bool warn = false,
    required bool value,
    required ValueChanged<bool> onChanged,
  }) =>
      SwitchListTile(
        key: key,
        contentPadding: EdgeInsets.zero,
        dense: true,
        secondary: Icon(icon, size: 20, color: value ? color : palette.textDim),
        title: Text(title,
            style: TextStyle(fontSize: 14, color: palette.textPrimary)),
        subtitle: subtitle == null
            ? null
            : Text(
                subtitle,
                style: TextStyle(
                  fontSize: AppThemeTokens.fontSizeXs,
                  color: warn ? palette.alertAmber : palette.textSecondary,
                ),
              ),
        value: value,
        onChanged: onChanged,
      );

  Widget _layer(MissionControlPalette palette, MapLayerId id) {
    final on = layers.isOn(id);
    return _switch(
      key: Key('map_layer_${id.name}'),
      palette: palette,
      icon: id.icon,
      color: mapLayerColor(id, palette),
      title: id.label,
      subtitle: on ? layers.statusOf(id) : _about[id],
      warn: on && layers.hasFailed(id),
      value: on,
      onChanged: (value) => onLayerChanged(id, value),
    );
  }

  Widget _alertType(MissionControlPalette palette, MapAlertType type) =>
      _switch(
        key: Key('map_alert_type_${type.name}'),
        palette: palette,
        icon: type.icon,
        color: palette.primary,
        title: type.label,
        value: !hiddenAlertTypes.contains(type),
        onChanged: (value) => onAlertType(type, value),
      );

  Widget _radarOptions(MissionControlPalette palette) => Padding(
        padding: const EdgeInsets.only(left: 36, bottom: 4),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                Text('Strength',
                    style:
                        TextStyle(fontSize: 13, color: palette.textSecondary)),
                Expanded(
                  child: Slider(
                    key: const Key('map_radar_opacity'),
                    min: 0.2,
                    divisions: 8,
                    value: radarOpacity,
                    label: '${(radarOpacity * 100).round()}%',
                    semanticFormatterCallback: (v) => '${(v * 100).round()}%',
                    onChanged: onRadarOpacity,
                  ),
                ),
              ],
            ),
            Container(
              height: 8,
              decoration: BoxDecoration(
                borderRadius: BorderRadius.circular(AppThemeTokens.radiusSm),
                // Close to the colors in the radar pictures
                gradient: LinearGradient(colors: [
                  palette.accentCyan,
                  palette.primary,
                  palette.urgencyMedium,
                  palette.alertOrange,
                  palette.alertRed,
                ]),
              ),
            ),
            const SizedBox(height: 2),
            SizedBox(
                width: double.infinity,
                child: Wrap(
                  alignment: WrapAlignment.spaceBetween,
                  spacing: 8,
                  children: [
                    for (final text in const ['Light', 'Heavy', 'Extreme'])
                      Text(text,
                          style: TextStyle(
                              fontSize: AppThemeTokens.fontSizeXs,
                              color: palette.textSecondary)),
                  ],
                )),
          ],
        ),
      );

  Widget _modelLegend(MissionControlPalette palette) => Padding(
        padding: const EdgeInsets.only(left: 36, bottom: 8),
        child: Column(
          key: const Key('map_model_legend'),
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              'One model by itself is often wrong. Follow the official '
              'forecast, the thick line.',
              style: TextStyle(
                  fontSize: AppThemeTokens.fontSizeXs,
                  color: palette.textSecondary),
            ),
            for (final (storm, model, time, color) in {
              for (final m in layers.modelTracks)
                (
                  m.facts.first.$2,
                  m.title,
                  timeAgo(m.time!, layers.now),
                  modelTrackColor(m, palette)
                ),
            })
              Padding(
                padding: const EdgeInsets.only(top: 6),
                child: _legend(palette, color, '$storm: $model, run $time'),
              ),
          ],
        ),
      );

  Widget _flightNote(MissionControlPalette palette) => Padding(
        padding: const EdgeInsets.only(left: 36, bottom: 8),
        child: Text(
          [
            'From ${layers.flights.name}, updated every '
                '${layers.flights.refreshSeconds} seconds.',
            if (layers.flights.usageText case final usage?) usage,
          ].join(' '),
          key: const Key('map_flight_usage'),
          style: TextStyle(
              fontSize: AppThemeTokens.fontSizeXs,
              color: palette.textSecondary),
        ),
      );

  Widget _hotspotOptions() => Padding(
        padding: const EdgeInsets.only(left: 36, bottom: 4),
        child: Wrap(
          spacing: 8,
          children: [
            for (final hours in HotspotSource.windows)
              ChoiceChip(
                key: Key('map_hotspots_$hours'),
                label:
                    Text(hours < 72 ? '$hours hours' : '${hours ~/ 24} days'),
                selected: layers.hotspotHours == hours,
                onSelected: (_) => onHotspotHours(hours),
              ),
          ],
        ),
      );

  Widget _filter(MissionControlPalette palette, String key, String label,
          Color color, bool selected, ValueChanged<bool> onSelected) =>
      FilterChip(
        key: Key(key),
        label: Text(label, style: TextStyle(color: palette.textPrimary)),
        selected: selected,
        selectedColor: color.withValues(alpha: 0.25),
        checkmarkColor: color,
        onSelected: onSelected,
      );

  Widget _legend(MissionControlPalette palette, Color color, String label) =>
      Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Container(
            width: 10,
            height: 10,
            decoration: BoxDecoration(color: color, shape: BoxShape.circle),
          ),
          const SizedBox(width: 6),
          Flexible(
            child: Text(
              label,
              style: TextStyle(
                  fontSize: AppThemeTokens.fontSizeXs,
                  color: palette.textPrimary),
            ),
          ),
        ],
      );
}
