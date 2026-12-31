// client/lib/widgets/radar_bar.dart
// The slim bar at the bottom of the map: when the radar picture is from, and playing the last hour.

import 'package:material_ui/material_ui.dart';

import '../services/map_layers/map_layer_controller.dart';
import '../services/map_layers/map_layer_models.dart';
import '../design_tokens.g.dart';
import '../theme.dart';

class RadarBar extends StatelessWidget {
  final MapLayerController controller;
  const RadarBar({super.key, required this.controller});

  /// How much room it takes, for what sits above it.
  static double heightOf(BuildContext context) =>
      56 + MediaQuery.textScalerOf(context).scale(16);

  @override
  Widget build(BuildContext context) => ListenableBuilder(
        listenable: controller.player,
        builder: (context, _) => _bar(context),
      );

  Widget _bar(BuildContext context) {
    final palette = MissionControlTheme.paletteOf(context);
    final player = controller.player;
    final frame = controller.radarFrame;
    final backup = controller.usingBackupRadar;
    final canPlay = !backup && frame != null && player.canPlay;
    final newest = canPlay ? player.frames.last : frame;
    final age = newest == null ? null : controller.now.difference(newest.time);
    final warn = backup || age != null && age > const Duration(minutes: 25);
    String clock(DateTime t) =>
        TimeOfDay.fromDateTime(t.toLocal()).format(context);
    final text = frame == null
        ? (controller.hasFailed(MapLayerId.radar)
            ? 'Radar unavailable'
            : 'Loading radar…')
        : backup
            ? 'Backup radar, US only'
            : 'Radar ${clock(frame.time)} · '
                '${player.waiting ? 'loading…' : timeAgo(frame.time, controller.now)}';
    final label = Text(
      text,
      maxLines: 1,
      overflow: TextOverflow.ellipsis,
      style: TextStyle(
        fontSize: AppThemeTokens.fontSizeXs,
        fontWeight: FontWeight.w600,
        color: palette.textPrimary,
      ),
    );
    return Container(
      key: const Key('map_radar_bar'),
      constraints: const BoxConstraints(
        minHeight: AppThemeTokens.minTouchTarget,
        maxWidth: 420,
      ),
      padding: canPlay
          ? const EdgeInsets.only(right: 8)
          : const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
      decoration: BoxDecoration(
        color: palette.surface.withValues(alpha: 0.94),
        borderRadius: BorderRadius.circular(AppThemeTokens.radiusXxl),
        border:
            Border.all(color: warn ? palette.alertAmber : palette.borderStrong),
      ),
      child: canPlay
          ? Row(
              children: [
                IconButton(
                  key: const Key('map_radar_play'),
                  tooltip:
                      player.playing ? 'Pause radar' : 'Play the last hour',
                  color: warn ? palette.alertAmber : palette.primary,
                  icon: Icon(player.playing ? Icons.pause : Icons.play_arrow),
                  onPressed: player.playing ? player.pause : player.play,
                ),
                Expanded(
                  child: Column(
                    mainAxisSize: MainAxisSize.min,
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Padding(
                        padding: const EdgeInsets.only(left: 12, top: 6),
                        child: label,
                      ),
                      SizedBox(
                        height: AppThemeTokens.minTouchTarget,
                        child: Slider(
                          key: const Key('map_radar_time'),
                          padding: const EdgeInsets.symmetric(horizontal: 12),
                          max: player.frames.length - 1.0,
                          divisions: player.frames.length - 1,
                          value: player.index.toDouble(),
                          semanticFormatterCallback: (v) =>
                              clock(player.frames[v.round()].time),
                          onChanged: (v) => player.show(v.round()),
                        ),
                      ),
                    ],
                  ),
                ),
              ],
            )
          : Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                Icon(Icons.radar,
                    size: 16,
                    color: warn ? palette.alertAmber : palette.primary),
                const SizedBox(width: 8),
                Flexible(child: label),
              ],
            ),
    );
  }
}
