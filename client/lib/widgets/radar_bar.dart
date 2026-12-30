// client/lib/widgets/radar_bar.dart
// The slim bar at the bottom of the map that says when the radar picture is from.

import 'package:material_ui/material_ui.dart';

import '../services/map_layers/map_layer_controller.dart';
import '../services/map_layers/map_layer_models.dart';
import '../design_tokens.g.dart';
import '../theme.dart';

class RadarBar extends StatelessWidget {
  final MapLayerController controller;
  const RadarBar({super.key, required this.controller});

  @override
  Widget build(BuildContext context) {
    final palette = MissionControlTheme.paletteOf(context);
    final frame = controller.radarFrame;
    final backup = controller.usingBackupRadar;
    final age = frame == null ? null : controller.now.difference(frame.time);
    final old = age != null && age > const Duration(minutes: 25);
    final text = frame == null
        ? (controller.hasFailed(MapLayerId.radar)
            ? 'Radar unavailable'
            : 'Loading radar…')
        : backup
            ? 'Backup radar, US only'
            : 'Radar ${TimeOfDay.fromDateTime(frame.time.toLocal()).format(context)}'
                ' · ${timeAgo(frame.time, controller.now)}';
    return Container(
      key: const Key('map_radar_bar'),
      constraints: const BoxConstraints(minHeight: 36),
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
      decoration: BoxDecoration(
        color: palette.surface.withValues(alpha: 0.94),
        borderRadius: BorderRadius.circular(AppThemeTokens.radiusXxl),
        border: Border.all(
            color: old || backup ? palette.alertAmber : palette.borderStrong),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Icon(Icons.radar,
              size: 16,
              color: old || backup ? palette.alertAmber : palette.primary),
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
        ],
      ),
    );
  }
}
