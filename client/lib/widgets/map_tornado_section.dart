// client/lib/widgets/map_tornado_section.dart
// The tornado part of the Layers panel: the Live / History switch, options and legends under layers that are on, and the
// notices on the map.

import 'package:material_ui/material_ui.dart';

import '../design_tokens.g.dart';
import '../services/map_layers/map_history.dart';
import '../services/map_layers/map_layer_controller.dart';
import '../services/map_layers/map_layer_models.dart';
import '../services/map_layers/map_preferences.dart';
import '../theme.dart';
import 'map_tornado_layers.dart';

class MapTimeSwitch extends StatelessWidget {
  final bool history;
  final ValueChanged<bool> onChanged;
  const MapTimeSwitch(
      {super.key, required this.history, required this.onChanged});

  @override
  Widget build(BuildContext context) => SizedBox(
        width: double.infinity,
        child: SegmentedButton<bool>(
          key: const Key('map_time_switch'),
          showSelectedIcon: false,
          segments: const [
            ButtonSegment(value: false, label: Text('Live')),
            ButtonSegment(value: true, label: Text('History')),
          ],
          selected: {history},
          onSelectionChanged: (choice) => onChanged(choice.first),
        ),
      );
}

Widget _note(BuildContext context, String text, {bool warn = false}) {
  final palette = MissionControlTheme.paletteOf(context);
  return Padding(
    padding: const EdgeInsets.only(top: 4),
    child: Text(
      text,
      style: TextStyle(
        fontSize: AppThemeTokens.fontSizeXs,
        color: warn ? palette.alertAmber : palette.textSecondary,
      ),
    ),
  );
}

/// A line, filled box or other small drawing, and what it means.
Widget _key(BuildContext context, String text, Widget mark) => Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        SizedBox(width: 20, height: 14, child: Center(child: mark)),
        const SizedBox(width: 6),
        Flexible(
          child: Text(
            text,
            style: TextStyle(
              fontSize: AppThemeTokens.fontSizeXs,
              color: MissionControlTheme.paletteOf(context).textPrimary,
            ),
          ),
        ),
      ],
    );

Widget _line(Color color, double width) =>
    Container(width: 20, height: width, color: color);

Widget _legend(List<Widget> keys) => Padding(
      padding: const EdgeInsets.only(top: 6),
      child: Wrap(spacing: 14, runSpacing: 6, children: keys),
    );

List<Widget> _efKeys(BuildContext context) => [
      for (final ef in const [0, 1, 2, 3, 4, 5, -1])
        _key(context, ef < 0 ? 'Unknown' : 'EF$ef',
            _line(tornadoEfColor(ef), 4)),
    ];

class _Indented extends StatelessWidget {
  final List<Widget> children;
  const _Indented(this.children);

  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.only(left: 36, bottom: 8),
        child: Column(
            crossAxisAlignment: CrossAxisAlignment.start, children: children),
      );
}

/// What's under a live tornado layer that is on.
class TornadoOptions extends StatelessWidget {
  final MapLayerController layers;
  final MapLayerId id;
  const TornadoOptions({super.key, required this.layers, required this.id});

  @override
  Widget build(BuildContext context) => _Indented(switch (id) {
        MapLayerId.tornadoAlerts => [
            _legend([
              _key(context, 'Watch: tornadoes possible',
                  _line(tornadoAlertColor(0), 2)),
              _key(context, 'Warning: take shelter',
                  _line(tornadoAlertColor(1), 3)),
              _key(context, 'PDS: particularly dangerous',
                  _line(tornadoAlertColor(2), 6)),
              _key(context, 'Emergency', _line(tornadoAlertColor(3), 6)),
            ]),
          ],
        MapLayerId.stormRotation => [
            ValueListenableBuilder<StormStrength>(
              valueListenable: MapPreferences.stormStrength,
              builder: (context, chosen, _) => Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Wrap(
                    spacing: 8,
                    children: [
                      for (final s in StormStrength.values)
                        ChoiceChip(
                          key: Key('map_storms_${s.name}'),
                          label: Text(s.label),
                          selected: s == chosen,
                          onSelected: (_) => MapPreferences.setStormStrength(s),
                        ),
                    ],
                  ),
                  _legend([
                    _key(context, 'Strong rotation',
                        _line(tornadoStormColor(2), 5)),
                    _key(context, 'Rotating', _line(tornadoStormColor(1), 3)),
                    if (chosen == StormStrength.all)
                      _key(context, 'Little or none',
                          _line(tornadoStormColor(0), 2)),
                    _key(context, 'Where it may be in 30 minutes',
                        const Icon(Icons.arrow_forward, size: 14)),
                  ]),
                ],
              ),
            ),
            _note(context, 'Computer estimate from radar, not a warning.'),
          ],
        MapLayerId.tornadoReports => [
            _legend([
              _key(
                  context,
                  'Report, last 24 hours',
                  Icon(Icons.change_history,
                      size: 14, color: tornadoAlertColor(1))),
              ..._efKeys(context),
            ]),
            _note(
                context,
                'Surveyed paths from the last 7 days. Surveys often take a '
                'few days.'),
          ],
        _ => [
            Wrap(
              spacing: 8,
              children: [
                for (final (day, text) in const [(1, 'Today'), (2, 'Tomorrow')])
                  ChoiceChip(
                    key: Key('map_outlook_$day'),
                    label: Text(text),
                    selected: layers.outlookDay == day,
                    onSelected: (_) => layers.setOutlookDay(day),
                  ),
              ],
            ),
            _note(context, 'Chance of a tornado within 25 miles of a point.'),
          ],
      });
}

class FloodOptions extends StatelessWidget {
  final double opacity;
  final ValueChanged<double> onOpacity;
  const FloodOptions(
      {super.key, required this.opacity, required this.onOpacity});

  @override
  Widget build(BuildContext context) {
    final palette = MissionControlTheme.paletteOf(context);
    Widget box(Color color) => Container(width: 20, height: 12, color: color);
    return _Indented([
      Row(
        children: [
          Text('Strength',
              style: TextStyle(fontSize: 13, color: palette.textSecondary)),
          Expanded(
            child: Slider(
              key: const Key('map_flood_opacity'),
              min: 0.2,
              divisions: 8,
              value: opacity,
              label: '${(opacity * 100).round()}%',
              semanticFormatterCallback: (v) => '${(v * 100).round()}%',
              onChanged: onOpacity,
            ),
          ),
        ],
      ),
      _legend([
        _key(context, 'High risk', box(MapMarkColors.floodHigh)),
        _key(
            context,
            'Floodway, striped',
            Container(
              width: 20,
              height: 12,
              decoration: const BoxDecoration(
                gradient: LinearGradient(
                  begin: Alignment(-1, -1),
                  end: Alignment(-0.4, 0),
                  tileMode: TileMode.repeated,
                  stops: [0, 0.4, 0.4, 1],
                  colors: [
                    MapMarkColors.floodway,
                    MapMarkColors.floodway,
                    MapMarkColors.floodHigh,
                    MapMarkColors.floodHigh,
                  ],
                ),
              ),
            )),
        _key(context, 'Moderate risk', box(MapMarkColors.floodModerate)),
      ]),
      _note(context, 'Not for insurance decisions.'),
    ]);
  }
}

class MapHistoryOptions extends StatefulWidget {
  final MapLayerController layers;
  const MapHistoryOptions({super.key, required this.layers});

  @override
  State<MapHistoryOptions> createState() => _MapHistoryOptionsState();
}

class _MapHistoryOptionsState extends State<MapHistoryOptions> {
  String? _error;
  MapHistory get _history => widget.layers.history;

  Future<void> _chooseDates() async {
    final now = widget.layers.now.toLocal();
    final today = DateTime(now.year, now.month, now.day);
    final chosen = _history.dates;
    final range = await showDateRangePicker(
      context: context,
      firstDate: DateTime(1950),
      lastDate: today,
      initialDateRange: chosen == null
          ? null
          : DateTimeRange(start: chosen.$1, end: chosen.$2),
      helpText: 'Choose up to ${MapHistory.maxDays} days',
      saveText: 'Show',
    );
    if (range == null || !mounted) return;
    final problem = MapHistory.problemWith(range.start, range.end, now);
    setState(() => _error = problem);
    if (problem == null) _history.setDates(range.start, range.end);
  }

  static const Map<HistoryPart, IconData> _icons = {
    HistoryPart.warnings: Icons.tornado,
    HistoryPart.watches: Icons.visibility,
    HistoryPart.paths: Icons.timeline,
    HistoryPart.damage: Icons.texture,
    HistoryPart.rotation: Icons.rotate_right,
  };

  List<Widget> _about(HistoryPart part) => switch (part) {
        HistoryPart.warnings => const [],
        HistoryPart.watches => [
            _note(context, 'Approximate outlines, not exact counties.'),
          ],
        HistoryPart.paths => [
            _legend(_efKeys(context)),
            _note(
                context,
                'A dashed line is a straight line from start to end. The real '
                'path may have curved.'),
          ],
        HistoryPart.damage => [_note(context, 'May be incomplete.')],
        HistoryPart.rotation => [
            _note(context, 'Seen by radar. Doesn\'t mean there was a tornado.'),
          ],
      };

  @override
  Widget build(BuildContext context) {
    final palette = MissionControlTheme.paletteOf(context);
    final history = _history;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Wrap(
          spacing: 8,
          runSpacing: 4,
          children: [
            for (final MapEntry(key: hours, value: text)
                in historyRanges.entries)
              ChoiceChip(
                key: Key('map_history_$hours'),
                label: Text(text),
                selected: history.hours == hours,
                onSelected: (_) {
                  setState(() => _error = null);
                  history.setRange(hours);
                },
              ),
            ChoiceChip(
              key: const Key('map_history_dates'),
              label:
                  Text(history.hours == null ? history.title : 'Choose dates'),
              selected: history.hours == null,
              onSelected: (_) => _chooseDates(),
            ),
          ],
        ),
        _note(
          context,
          _error ??
              'Up to ${MapHistory.maxDays} days. Paths go back to 1950. Radar '
                  'and flights are hidden here. Your active alerts stay.',
          warn: _error != null,
        ),
        for (final part in HistoryPart.values) ...[
          SwitchListTile(
            key: Key('map_history_${part.name}'),
            contentPadding: EdgeInsets.zero,
            dense: true,
            secondary: Icon(_icons[part],
                size: 20,
                color: history.isShown(part)
                    ? palette.alertAmber
                    : palette.textDim),
            title: Text(part.label,
                style: TextStyle(fontSize: 14, color: palette.textPrimary)),
            subtitle: history.isShown(part)
                ? Text(
                    widget.layers.historyStatus(part),
                    style: TextStyle(
                      fontSize: AppThemeTokens.fontSizeXs,
                      color: history.hasFailed(part)
                          ? palette.alertAmber
                          : palette.textSecondary,
                    ),
                  )
                : null,
            value: history.isShown(part),
            onChanged: (value) => history.setShown(part, value),
          ),
          if (history.isShown(part))
            _Indented([
              if (history.hasFailed(part))
                TextButton(
                  key: Key('map_history_retry_${part.name}'),
                  onPressed: () => history.retry(part),
                  child: const Text('Try again'),
                ),
              ..._about(part),
            ]),
        ],
      ],
    );
  }
}

class _MapNotice extends StatelessWidget {
  final IconData icon;
  final String text;
  final Widget action;
  const _MapNotice(
      {super.key,
      required this.icon,
      required this.text,
      required this.action});

  @override
  Widget build(BuildContext context) {
    final palette = MissionControlTheme.paletteOf(context);
    return Semantics(
      liveRegion: true,
      child: Container(
        padding: const EdgeInsets.only(left: 12, right: 4),
        decoration: BoxDecoration(
          color: palette.surface.withValues(alpha: 0.96),
          borderRadius: BorderRadius.circular(AppThemeTokens.radiusLg),
          border: Border.all(color: palette.alertAmber),
        ),
        child: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            Icon(icon, size: 16, color: palette.alertAmber),
            const SizedBox(width: 8),
            Flexible(
              child: Text(
                text,
                style: TextStyle(
                  fontSize: AppThemeTokens.fontSizeXs,
                  fontWeight: FontWeight.w600,
                  color: palette.textPrimary,
                ),
              ),
            ),
            action,
          ],
        ),
      ),
    );
  }
}

/// Stays on the map while past data is shown.
class MapHistoryBanner extends StatelessWidget {
  final String title;
  final VoidCallback onBack;
  const MapHistoryBanner(
      {super.key, required this.title, required this.onBack});

  @override
  Widget build(BuildContext context) => _MapNotice(
        key: const Key('map_history_banner'),
        icon: Icons.history,
        text: 'Viewing $title',
        action: TextButton(
          key: const Key('map_back_to_live'),
          onPressed: onBack,
          child: const Text('Back to live',
              style: TextStyle(fontSize: AppThemeTokens.fontSizeXs)),
        ),
      );
}

class MapPausedNotice extends StatelessWidget {
  final VoidCallback onResume;
  const MapPausedNotice({super.key, required this.onResume});

  @override
  Widget build(BuildContext context) => _MapNotice(
        key: const Key('map_flights_paused'),
        icon: Icons.pause_circle_outline,
        text: 'Flights paused',
        action: TextButton(
          onPressed: onResume,
          child: const Text('Tap to resume',
              style: TextStyle(fontSize: AppThemeTokens.fontSizeXs)),
        ),
      );
}
