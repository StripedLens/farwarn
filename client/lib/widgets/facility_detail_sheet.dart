// client/lib/widgets/facility_detail_sheet.dart
// Shared scrollable facility detail bottom sheet used by FacilityListScreen and MapScreen.

import 'package:material_ui/material_ui.dart';

import '../models/alert.dart';
import '../models/facility.dart';
import '../design_tokens.g.dart';
import '../theme.dart';
import '../utils/alert_navigation.dart';
import '../utils/triage_helpers.dart';
import 'stitch_alert_card.dart';

Future<void> showFacilityDetailSheet({
  required BuildContext context,
  required Facility facility,
  required List<HazardAlert> alerts,
  required List<Facility> allFacilities,
  required bool isLiveSync,
  VoidCallback? onViewOnMap,
  VoidCallback? onEdit,
  VoidCallback? onDelete,
  void Function(HazardAlert alert)? onAlertTap,
  void Function(HazardAlert alert, List<Facility> facilities)? onViewAlertOnMap,
  void Function(Facility facility)? onViewFacilityOnMap,
}) {
  final palette = MissionControlTheme.paletteOf(context);
  final sortedAlerts = sortAlertsByPriority(alerts);
  final hasThreat = sortedAlerts.isNotEmpty;
  final Color statusColor = hasThreat
      ? palette.urgencyExtreme
      : (isLiveSync ? palette.safeGreen : palette.alertAmber);
  final String statusText =
      hasThreat ? 'THREAT DETECTED' : (isLiveSync ? 'NOMINAL' : 'UNVERIFIED');

  return showModalBottomSheet<void>(
    context: context,
    isScrollControlled: true,
    useSafeArea: true,
    backgroundColor: palette.surface,
    shape: RoundedRectangleBorder(
      borderRadius: const BorderRadius.vertical(top: Radius.circular(16)),
      side: BorderSide(color: palette.borderStrong),
    ),
    builder: (sheetContext) {
      final sheetPalette = MissionControlTheme.paletteOf(sheetContext);
      final maxHeight = MediaQuery.sizeOf(sheetContext).height * 0.78;

      return SafeArea(
        top: false,
        child: ConstrainedBox(
          constraints: BoxConstraints(maxHeight: maxHeight),
          child: SingleChildScrollView(
            key: const Key('facility_sheet_alerts_scroll'),
            padding: const EdgeInsets.fromLTRB(20, 12, 20, 20),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Center(
                  child: Container(
                    width: 36,
                    height: 4,
                    margin: const EdgeInsets.only(bottom: 14),
                    decoration: BoxDecoration(
                      color: sheetPalette.borderStrong,
                      borderRadius:
                          BorderRadius.circular(AppThemeTokens.radiusXs),
                    ),
                  ),
                ),
                Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            facility.name,
                            style: TextStyle(
                              fontSize: 18,
                              fontWeight: FontWeight.bold,
                              color: sheetPalette.textPrimary,
                            ),
                          ),
                          if (facility.code != null &&
                              facility.code!.trim().isNotEmpty) ...[
                            const SizedBox(height: 2),
                            Text(
                              'Code: ${facility.code}',
                              style: TextStyle(
                                fontSize: AppThemeTokens.fontSizeXs,
                                color: sheetPalette.textDim,
                              ),
                            ),
                          ],
                        ],
                      ),
                    ),
                    const SizedBox(width: 10),
                    Container(
                      padding: const EdgeInsets.symmetric(
                          horizontal: 8, vertical: 4),
                      decoration: BoxDecoration(
                        color: statusColor.withValues(alpha: 0.2),
                        borderRadius:
                            BorderRadius.circular(AppThemeTokens.radiusSm),
                        border: Border.all(color: statusColor),
                      ),
                      child: Text(
                        statusText,
                        style: TextStyle(
                          fontSize: AppThemeTokens.fontSizeXs,
                          fontWeight: FontWeight.bold,
                          color: statusColor,
                        ),
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 8),
                Text(
                  "Coords: ${facility.lat.toStringAsFixed(4)}, ${facility.lon.toStringAsFixed(4)} | State: ${facility.state} ${facility.county != null ? '(${facility.county})' : ''}",
                  style: TextStyle(
                      fontSize: 12, color: sheetPalette.textSecondary),
                ),
                const SizedBox(height: 6),
                _LocationCodes(facility: facility),
                if (facility.zoneCodesWarning != null) ...[
                  const SizedBox(height: 6),
                  Row(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Padding(
                        padding: const EdgeInsets.only(top: 1),
                        child: Icon(
                          Icons.warning_amber_rounded,
                          size: 15,
                          color: sheetPalette.textSecondary,
                        ),
                      ),
                      const SizedBox(width: 6),
                      Expanded(
                        child: Text(
                          facility.zoneCodesWarning!,
                          style: TextStyle(
                              fontSize: 12, color: sheetPalette.alertAmber),
                        ),
                      ),
                    ],
                  ),
                ],
                if (onViewOnMap != null ||
                    onEdit != null ||
                    onDelete != null) ...[
                  const SizedBox(height: 12),
                  if (onViewOnMap != null)
                    SizedBox(
                      width: double.infinity,
                      child: OutlinedButton.icon(
                        key: const Key('facility_sheet_view_on_map'),
                        icon: const Icon(Icons.map_outlined, size: 18),
                        label: const Text('View on Map'),
                        style: OutlinedButton.styleFrom(
                          foregroundColor: sheetPalette.primary,
                          side: BorderSide(color: sheetPalette.primary),
                          padding: const EdgeInsets.symmetric(vertical: 10),
                        ),
                        onPressed: () {
                          Navigator.of(sheetContext).pop();
                          onViewOnMap();
                        },
                      ),
                    ),
                  if (onViewOnMap != null &&
                      (onEdit != null || onDelete != null))
                    const SizedBox(height: 8),
                  if (onEdit != null || onDelete != null)
                    Row(
                      children: [
                        if (onEdit != null)
                          Expanded(
                            child: OutlinedButton.icon(
                              key: const Key('facility_sheet_edit_button'),
                              icon: const Icon(Icons.edit_outlined, size: 16),
                              label: const Text('Edit'),
                              style: OutlinedButton.styleFrom(
                                foregroundColor: sheetPalette.textPrimary,
                                side: BorderSide(
                                    color: sheetPalette.borderStrong),
                                padding:
                                    const EdgeInsets.symmetric(vertical: 9),
                              ),
                              onPressed: () {
                                Navigator.of(sheetContext).pop();
                                onEdit();
                              },
                            ),
                          ),
                        if (onEdit != null && onDelete != null)
                          const SizedBox(width: 8),
                        if (onDelete != null)
                          Expanded(
                            child: OutlinedButton.icon(
                              key: const Key('facility_sheet_delete_button'),
                              icon: const Icon(Icons.delete_outline, size: 16),
                              label: const Text('Delete'),
                              style: OutlinedButton.styleFrom(
                                foregroundColor: sheetPalette.urgencyExtreme,
                                side: BorderSide(
                                    color: sheetPalette.urgencyExtreme),
                                padding:
                                    const EdgeInsets.symmetric(vertical: 9),
                              ),
                              onPressed: () {
                                Navigator.of(sheetContext).pop();
                                onDelete();
                              },
                            ),
                          ),
                      ],
                    ),
                ],
                Divider(color: sheetPalette.borderStrong, height: 24),
                Text(
                  'Active Threats (${sortedAlerts.length})',
                  style: TextStyle(
                    fontSize: 14,
                    fontWeight: FontWeight.w600,
                    color: sheetPalette.textPrimary,
                  ),
                ),
                const SizedBox(height: 8),
                if (sortedAlerts.isEmpty)
                  Padding(
                    padding: const EdgeInsets.symmetric(vertical: 8),
                    child: Text(
                      isLiveSync
                          ? 'No active weather, seismic, or fire alerts for this facility.'
                          : 'Live alert telemetry is currently unverified for this facility.',
                      style: TextStyle(
                        color: sheetPalette.textDim,
                        fontSize: 13,
                      ),
                    ),
                  ),
                for (final alert in sortedAlerts)
                  StitchConsolidatedAlertCard(
                    alert: alert,
                    facilities: allFacilities,
                    margin: const EdgeInsets.only(bottom: 8),
                    onTap: () {
                      Navigator.of(sheetContext).pop();
                      if (onAlertTap != null) {
                        onAlertTap(alert);
                      } else {
                        openAlertDetail(
                          context: context,
                          alert: alert,
                          facilities: allFacilities,
                          onViewAlertOnMap: onViewAlertOnMap,
                          onViewFacilityOnMap: onViewFacilityOnMap,
                        );
                      }
                    },
                  ),
              ],
            ),
          ),
        ),
      );
    },
  );
}

/// The codes alerts are matched by, shown even when missing.
class _LocationCodes extends StatelessWidget {
  final Facility facility;

  const _LocationCodes({required this.facility});

  @override
  Widget build(BuildContext context) {
    final palette = MissionControlTheme.paletteOf(context);
    final codes = {
      'County code': facility.countyFips,
      'Forecast zone': facility.zoneUgc,
      'Fire zone': facility.fireZone,
      'Weather office': facility.wfo,
      'Radar': facility.radarStation,
    };
    return Wrap(
      key: const Key('facility_sheet_codes'),
      spacing: 16,
      runSpacing: 4,
      children: [
        for (final MapEntry(key: label, value: code) in codes.entries)
          Text(
            '$label: ${code == null || code.trim().isEmpty ? 'none' : code.trim()}',
            style: TextStyle(fontSize: 12, color: palette.textSecondary),
          ),
      ],
    );
  }
}
