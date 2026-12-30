// client/lib/widgets/map_item_card.dart
// The small card that opens when something on a map layer is tapped.

import 'package:material_ui/material_ui.dart';
import 'package:url_launcher/url_launcher.dart';

import '../services/map_layers/map_layer_models.dart';
import '../services/map_layers/map_layer_sources.dart';
import '../design_tokens.g.dart';
import '../theme.dart';
import '../utils/triage_helpers.dart';
import 'map_points_layer.dart';

Future<void> showMapItemCard(
  BuildContext context,
  MapItem item, {
  Future<MapItemDetails?> Function(MapItem item)? detailsFor,
}) {
  final palette = MissionControlTheme.paletteOf(context);
  final details = detailsFor?.call(item);
  return showModalBottomSheet<void>(
    context: context,
    isScrollControlled: true,
    useSafeArea: true,
    barrierColor: Colors.transparent,
    backgroundColor: palette.surface,
    constraints: const BoxConstraints(maxWidth: 480),
    shape: RoundedRectangleBorder(
      borderRadius: const BorderRadius.vertical(
          top: Radius.circular(AppThemeTokens.radiusXxl)),
      side: BorderSide(color: palette.borderStrong),
    ),
    builder: (sheetContext) => _MapItemCard(item: item, details: details),
  );
}

class _MapItemCard extends StatelessWidget {
  final MapItem item;
  final Future<MapItemDetails?>? details;
  const _MapItemCard({required this.item, required this.details});

  @override
  Widget build(BuildContext context) {
    final palette = MissionControlTheme.paletteOf(context);
    final time = item.time;
    final facts = [
      ...item.facts,
      if (time != null)
        (
          item.timeLabel,
          '${timeAgo(time, DateTime.now())} (${formatDateTimeWithZone(time)})'
        ),
    ];
    return SafeArea(
      top: false,
      child: ConstrainedBox(
        constraints:
            BoxConstraints(maxHeight: MediaQuery.sizeOf(context).height * 0.7),
        child: SingleChildScrollView(
          key: const Key('map_item_card'),
          padding: const EdgeInsets.fromLTRB(20, 16, 20, 16),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            mainAxisSize: MainAxisSize.min,
            children: [
              Row(
                children: [
                  Icon(item.layer.icon,
                      color: mapLayerColor(item.layer, palette)),
                  const SizedBox(width: 12),
                  Expanded(
                    child: FutureBuilder<MapItemDetails?>(
                      future: details,
                      builder: (context, found) => Text(
                        found.data?.title ?? item.title,
                        style: TextStyle(
                          fontSize: 16,
                          fontWeight: FontWeight.bold,
                          color: palette.textPrimary,
                        ),
                      ),
                    ),
                  ),
                  IconButton(
                    tooltip: 'Close',
                    icon: Icon(Icons.close, color: palette.textSecondary),
                    onPressed: () => Navigator.of(context).pop(),
                  ),
                ],
              ),
              const SizedBox(height: 8),
              for (final (name, value) in facts)
                Padding(
                  padding: const EdgeInsets.symmetric(vertical: 3),
                  child: Text.rich(
                    TextSpan(children: [
                      TextSpan(
                          text: '$name  ',
                          style: TextStyle(color: palette.textSecondary)),
                      TextSpan(
                          text: value,
                          style: TextStyle(
                              color: palette.textPrimary,
                              fontWeight: FontWeight.w600)),
                    ]),
                    style: const TextStyle(fontSize: 14),
                  ),
                ),
              if (details != null)
                FutureBuilder<MapItemDetails?>(
                  future: details,
                  builder: (context, found) => found.data?.text == null
                      ? const SizedBox.shrink()
                      : Padding(
                          padding: const EdgeInsets.only(top: 8),
                          child: Text(
                            found.data!.text!,
                            key: const Key('map_item_text'),
                            style: TextStyle(
                                fontSize: 14, color: palette.textPrimary),
                          ),
                        ),
                ),
              if (item.note != null) ...[
                const SizedBox(height: 8),
                Text(item.note!,
                    style: TextStyle(
                        fontSize: AppThemeTokens.fontSizeXs,
                        color: palette.textSecondary)),
              ],
              if (item.link != null) ...[
                const SizedBox(height: 8),
                TextButton.icon(
                  onPressed: () => launchUrl(item.link!,
                      mode: LaunchMode.externalApplication),
                  icon: const Icon(Icons.open_in_new, size: 16),
                  label: Text('Open ${item.link!.host}'),
                ),
              ],
            ],
          ),
        ),
      ),
    );
  }
}
