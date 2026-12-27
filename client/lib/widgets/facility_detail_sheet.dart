// client/lib/widgets/facility_detail_sheet.dart
// Shared scrollable facility detail bottom sheet used by FacilityListScreen and MapScreen.

// ignore: deprecated_member_use
import 'package:flutter/material.dart';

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
  final sortedAlerts = sortAlertsByPriority(alerts);
  final hasThreat = sortedAlerts.isNotEmpty;
  final Color statusColor = hasThreat
      ? MissionControlTheme.alertRed
      : (isLiveSync
          ? MissionControlTheme.safeGreen
          : MissionControlTheme.alertAmber);
  final String statusText =
      hasThreat ? 'THREAT DETECTED' : (isLiveSync ? 'NOMINAL' : 'UNVERIFIED');

  return showModalBottomSheet<void>(
    context: context,
    isScrollControlled: true,
    useSafeArea: true,
    backgroundColor: MissionControlTheme.surfaceDark,
    shape: const RoundedRectangleBorder(
      borderRadius: BorderRadius.vertical(top: Radius.circular(16)),
      side: BorderSide(color: MissionControlTheme.borderDark),
    ),
    builder: (sheetContext) {
      final maxHeight = MediaQuery.sizeOf(sheetContext).height * 0.78;

      return SafeArea(
        top: false,
        child: ConstrainedBox(
          constraints: BoxConstraints(maxHeight: maxHeight),
          child: Padding(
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
                      color: MissionControlTheme.borderDark,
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
                            style: const TextStyle(
                              fontSize: 18,
                              fontWeight: FontWeight.bold,
                              color: MissionControlTheme.textMain,
                            ),
                          ),
                          if (facility.code != null &&
                              facility.code!.trim().isNotEmpty) ...[
                            const SizedBox(height: 2),
                            Text(
                              'Code: ${facility.code}',
                              style: const TextStyle(
                                fontSize: AppThemeTokens.fontSizeXs,
                                color: MissionControlTheme.textDim,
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
                  style: const TextStyle(
                      fontSize: 12, color: MissionControlTheme.textMuted),
                ),
                if (facility.zoneCodesWarning != null) ...[
                  const SizedBox(height: 6),
                  Text(
                    '⚠ ${facility.zoneCodesWarning}',
                    style: const TextStyle(
                        fontSize: 12, color: MissionControlTheme.alertAmber),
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
                          foregroundColor: MissionControlTheme.accentBlue,
                          side: const BorderSide(
                              color: MissionControlTheme.accentBlue),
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
                                foregroundColor: MissionControlTheme.textMain,
                                side: const BorderSide(
                                    color: MissionControlTheme.borderDark),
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
                                foregroundColor: MissionControlTheme.alertRed,
                                side: const BorderSide(
                                    color: MissionControlTheme.alertRed),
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
                const Divider(
                    color: MissionControlTheme.borderDark, height: 24),
                Text(
                  'Active Threats (${sortedAlerts.length})',
                  style: const TextStyle(
                    fontSize: 14,
                    fontWeight: FontWeight.w600,
                    color: MissionControlTheme.textMain,
                  ),
                ),
                const SizedBox(height: 8),
                Flexible(
                  child: sortedAlerts.isEmpty
                      ? SingleChildScrollView(
                          child: Padding(
                            padding: const EdgeInsets.symmetric(vertical: 8),
                            child: Text(
                              isLiveSync
                                  ? 'No active weather, seismic, or fire alerts for this facility.'
                                  : 'Live alert telemetry is currently unverified for this facility.',
                              style: const TextStyle(
                                color: MissionControlTheme.textDim,
                                fontSize: 13,
                              ),
                            ),
                          ),
                        )
                      : SingleChildScrollView(
                          key: const Key('facility_sheet_alerts_scroll'),
                          child: Column(
                            mainAxisSize: MainAxisSize.min,
                            children: sortedAlerts.map((alert) {
                              return StitchConsolidatedAlertCard(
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
                              );
                            }).toList(),
                          ),
                        ),
                ),
              ],
            ),
          ),
        ),
      );
    },
  );
}
