// client/lib/widgets/stitch_alert_card.dart
// Stitch Design (project 9548209150740247586) alert card primitives:
//   - Android Shade: Consolidated card (`StitchConsolidatedAlertCard`)
//   - Android Shade: Expanded card (`StitchExpandedAlertCard`)
// Note: Strictly omits any "Acknowledge" button or acknowledgment tracking.

import 'package:flutter/foundation.dart';
import 'package:material_ui/material_ui.dart';
import 'package:intl/intl.dart';
import '../models/alert.dart';
import '../models/facility.dart';
import '../design_tokens.g.dart';
import '../theme.dart';
import '../utils/notification_formatter.dart';
import '../utils/triage_helpers.dart';
import 'stitch_settings_components.dart';

/// Maps a feed ID (nws, usgs, nhc, etc.) to a Material icon.
IconData resolveFeedMaterialIcon(String feedId) {
  switch (feedId.trim().toLowerCase()) {
    case 'nws':
      return Icons.thunderstorm;
    case 'usgs':
      return Icons.public;
    case 'nhc':
      return Icons.cyclone;
    case 'nifc':
      return Icons.local_fire_department;
    case 'spc':
      return Icons.tornado;
    case 'airnow':
      return Icons.air_outlined;
    case 'space':
      return Icons.wb_sunny_outlined;
    case 'tides':
      return Icons.waves;
    case 'ipaws':
      return Icons.campaign_outlined;
    case 'wpc':
      return Icons.grain;
    case 'tsunami':
      return Icons.tsunami;
    default:
      return Icons.notifications_outlined;
  }
}

/// Maps a HazardAlert to a Material icon matching its hazard family.
IconData resolveHazardMaterialIcon(HazardAlert alert) {
  switch (resolveHazardIconResource(alert)) {
    case 'ic_hazard_tornado':
      return Icons.tornado;
    case 'ic_hazard_flood':
      return Icons.water;
    case 'ic_hazard_tropical':
      return Icons.cyclone;
    case 'ic_hazard_fire':
      return Icons.local_fire_department;
    case 'ic_hazard_quake':
      return Icons.public;
    case 'ic_hazard_winter':
      return Icons.ac_unit;
    case 'ic_hazard_wind':
      return Icons.air;
    case 'ic_hazard_rain':
      return Icons.grain;
    case 'ic_hazard_air':
      return Icons.air_outlined;
    case 'ic_hazard_allclear':
      return Icons.check_circle_outline;
    default:
      return alert.isSevere
          ? Icons.warning_rounded
          : Icons.notifications_outlined;
  }
}

/// Normalized uppercase urgency badge text (EXTREME / HIGH / MEDIUM / LOW / SUBTLE).
String stitchUrgencyMetaLabel(String severity) {
  switch (severity.trim().toLowerCase()) {
    case 'extreme':
    case 'critical':
      return 'EXTREME';
    case 'severe':
    case 'high':
    case 'urgent':
      return 'HIGH';
    case 'moderate':
    case 'medium':
    case 'standard':
      return 'MEDIUM';
    case 'minor':
    case 'low':
      return 'LOW';
    default:
      return 'SUBTLE';
  }
}

/// Circular urgency-colored hazard icon badge from Stitch Android Shade designs.
class StitchHazardIconBadge extends StatelessWidget {
  final HazardAlert alert;
  final double size;

  const StitchHazardIconBadge({
    super.key,
    required this.alert,
    this.size = 36,
  });

  @override
  Widget build(BuildContext context) {
    final palette = MissionControlTheme.paletteOf(context);
    final isLight = Theme.of(context).brightness == Brightness.light;
    final bg = MissionControlTheme.severityUrgencyColor(
      alert.severity,
      palette: palette,
    );
    final isMedium = bg == palette.urgencyMedium;
    final fg = isLight
        ? palette.onAccent
        : (isMedium ? palette.canvas : palette.textPrimary);

    return Container(
      width: size,
      height: size,
      decoration: BoxDecoration(
        color: bg,
        shape: BoxShape.circle,
      ),
      alignment: Alignment.center,
      child: Icon(
        resolveHazardMaterialIcon(alert),
        size: size * 0.56,
        color: fg,
      ),
    );
  }
}

/// Dark shade consolidated alert card matching Stitch `Android Shade: Consolidated`.
class StitchConsolidatedAlertCard extends StatelessWidget {
  final HazardAlert alert;
  final List<Facility> facilities;
  final Map<String, String>? facilityDisplayNameById;
  final DateTime? now;
  final DateTime Function()? nowProvider;
  final ValueListenable<int>? clockTickListenable;
  final VoidCallback? onTap;
  final EdgeInsetsGeometry margin;

  const StitchConsolidatedAlertCard({
    super.key,
    required this.alert,
    this.facilities = const [],
    this.facilityDisplayNameById,
    this.now,
    this.nowProvider,
    this.clockTickListenable,
    this.onTap,
    this.margin = const EdgeInsets.only(bottom: 8),
  });

  String _formatFacilitiesSummary() {
    if (alert.affectedFacilityIds.isEmpty) return '';
    final byId =
        facilityDisplayNameById ?? {for (final f in facilities) f.id: f.name};
    final names = alert.affectedFacilityIds
        .map((id) => byId[id] ?? id)
        .where((s) => s.trim().isNotEmpty)
        .toList();
    if (names.isEmpty) return '';
    if (names.length <= 2) return names.join(', ');
    return '${names.take(2).join(', ')} +${names.length - 2} more';
  }

  @override
  Widget build(BuildContext context) {
    final urgency = stitchUrgencyMetaLabel(alert.severity);
    final source = alert.sourceFeed.trim().isEmpty
        ? 'NWS'
        : alert.sourceFeed.trim().toUpperCase();
    final facCount = alert.affectedFacilityIds.length;
    final facCountText = alert.isBasinWide
        ? 'All facilities (Basin-Wide)'
        : (facCount == 1
            ? '1 facility impacted'
            : '$facCount facilities impacted');
    final untilTime = formatTimeWithZone(alert.expires);
    final facSummary = _formatFacilitiesSummary();
    final headline =
        normalizeHeadlineCase(alert.headline ?? alert.areaDesc ?? '');
    final palette = MissionControlTheme.paletteOf(context);
    final accent = MissionControlTheme.severityUrgencyColor(
      alert.severity,
      palette: palette,
    );
    final countdownStyle = MissionControlTheme.monoStyle(
      fontSize: AppThemeTokens.fontSizeXs,
      color: alert.isExtreme
          ? palette.onUrgencyExtremeSoft
          : palette.textSecondary,
      palette: palette,
      fontWeight: FontWeight.w600,
    );

    return Container(
      margin: margin,
      decoration: BoxDecoration(
        color: palette.shadeCard,
        borderRadius: BorderRadius.circular(AppThemeTokens.radiusXl),
        border: Border.all(color: palette.borderHairline, width: 1),
      ),
      clipBehavior: Clip.antiAlias,
      child: Material(
        color: Colors.transparent,
        child: InkWell(
          onTap: onTap,
          child: Padding(
            padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Padding(
                  padding: const EdgeInsets.only(top: 2),
                  child: StitchHazardIconBadge(alert: alert, size: 32),
                ),
                const SizedBox(width: 10),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      // Monospace metadata line
                      Row(
                        children: [
                          Text(
                            '$urgency · $source',
                            style: MissionControlTheme.monoStyle(
                              fontSize: AppThemeTokens.fontSizeXs,
                              color: accent,
                              palette: palette,
                              fontWeight: FontWeight.w700,
                            ),
                          ),
                          const SizedBox(width: 6),
                          Expanded(
                            child: clockTickListenable != null
                                ? ValueListenableBuilder<int>(
                                    valueListenable: clockTickListenable!,
                                    builder: (context, _, __) => Text(
                                      formatExpirationCountdown(
                                        alert.expires,
                                        now: nowProvider?.call() ?? now,
                                      ),
                                      maxLines: 1,
                                      overflow: TextOverflow.ellipsis,
                                      textAlign: TextAlign.right,
                                      style: countdownStyle,
                                    ),
                                  )
                                : Text(
                                    formatExpirationCountdown(
                                      alert.expires,
                                      now: nowProvider?.call() ?? now,
                                    ),
                                    maxLines: 1,
                                    overflow: TextOverflow.ellipsis,
                                    textAlign: TextAlign.right,
                                    style: countdownStyle,
                                  ),
                          ),
                          if (onTap != null) ...[
                            const SizedBox(width: 2),
                            Icon(
                              Icons.chevron_right,
                              size: 16,
                              color: palette.textSubtle,
                            ),
                          ],
                        ],
                      ),
                      const SizedBox(height: 2),
                      // Bold alert title
                      Text(
                        alert.event,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: TextStyle(
                          fontSize: 14,
                          fontWeight: FontWeight.w600,
                          color: palette.textPrimary,
                          height: 1.25,
                        ),
                      ),
                      const SizedBox(height: 2),
                      // Affected facilities count + summary + time window
                      Row(
                        children: [
                          Text(
                            facCountText,
                            style: MissionControlTheme.monoStyle(
                              fontSize: AppThemeTokens.fontSizeXs,
                              color: palette.textSecondary,
                              palette: palette,
                              fontWeight: FontWeight.w500,
                            ),
                          ),
                          const SizedBox(width: 6),
                          Expanded(
                            child: Text(
                              [
                                if (facSummary.isNotEmpty) facSummary,
                                'Until $untilTime',
                              ].join(' · '),
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: MissionControlTheme.monoStyle(
                                fontSize: AppThemeTokens.fontSizeXs,
                                color: palette.textSubtle,
                                palette: palette,
                                fontWeight: FontWeight.w400,
                              ),
                            ),
                          ),
                        ],
                      ),
                      if (headline.isNotEmpty) ...[
                        const SizedBox(height: 2),
                        Text(
                          headline,
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: TextStyle(
                            fontSize: 12,
                            color: palette.textSecondary,
                            height: 1.3,
                          ),
                        ),
                      ],
                      if (alert.hasStormTelemetry || alert.feedStale) ...[
                        const SizedBox(height: 6),
                        Wrap(
                          spacing: 6,
                          runSpacing: 4,
                          children: [
                            if (alert.isTornadoEmergency ||
                                alert.isTornadoVerified ||
                                alert.isTornadoRadar)
                              AlertTornadoVerificationBadge(
                                  alert: alert, compact: true),
                            if (alert.feedStale)
                              Container(
                                padding: const EdgeInsets.symmetric(
                                    horizontal: 7, vertical: 2),
                                decoration: BoxDecoration(
                                  color: palette.urgencyMediumSoft,
                                  borderRadius: BorderRadius.circular(
                                      AppThemeTokens.radiusSm),
                                  border: Border.all(
                                    color: palette.urgencyMedium
                                        .withValues(alpha: 0.6),
                                  ),
                                ),
                                child: Text(
                                  alert.feedUnreachableMins != null
                                      ? 'Cached (${alert.feedUnreachableMins}m offline)'
                                      : 'Cached (offline)',
                                  style: MissionControlTheme.monoStyle(
                                    fontSize: AppThemeTokens.fontSizeXs,
                                    color: palette.onUrgencyMediumSoft,
                                    palette: palette,
                                    fontWeight: FontWeight.w600,
                                  ),
                                ),
                              ),
                            if (alert.maxHailSize != null)
                              AlertTelemetryChip(
                                icon: Icons.ac_unit,
                                label:
                                    'Hail: ${alert.maxHailSize}${alert.hailLabel != null ? ' (${alert.hailLabel})' : ''}',
                                accentColor: palette.accentCyan,
                                compact: true,
                              ),
                            if (alert.maxWindGust != null)
                              AlertTelemetryChip(
                                icon: Icons.air,
                                label: 'Max Wind: ${alert.maxWindGust}',
                                accentColor: palette.alertAmber,
                                compact: true,
                              ),
                          ],
                        ),
                      ],
                    ],
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

/// Dark shade expanded alert card matching Stitch `Android Shade: Expanded`.
/// Strictly omits any "Acknowledge" action or acknowledgment tracking.
class StitchExpandedAlertCard extends StatelessWidget {
  final HazardAlert alert;
  final List<Facility> facilities;
  final VoidCallback? onViewOnMap;
  final VoidCallback? onCopySummary;
  final void Function(Facility facility)? onFacilityTap;
  final bool showInstruction;

  const StitchExpandedAlertCard({
    super.key,
    required this.alert,
    this.facilities = const [],
    this.onViewOnMap,
    this.onCopySummary,
    this.onFacilityTap,
    this.showInstruction = true,
  });

  String _formatWindow() {
    final startLocal = alert.effective.toLocal();
    final endLocal = alert.expires.toLocal();
    final tz = localTimeZoneAbbr(endLocal);
    final start = DateFormat('EEE h:mm a').format(startLocal);
    final end = DateFormat('h:mm a').format(endLocal);
    final countdown = formatExpirationCountdown(alert.expires);
    return '$start – $end $tz ($countdown)';
  }

  @override
  Widget build(BuildContext context) {
    final palette = MissionControlTheme.paletteOf(context);
    final urgency = stitchUrgencyMetaLabel(alert.severity);
    final source = alert.sourceFeed.trim().isEmpty
        ? 'NWS'
        : alert.sourceFeed.trim().toUpperCase();
    final updatedTime = formatTimeWithZone(alert.effective);
    final facilityMap = {for (final f in facilities) f.id: f};
    final affectedIds = alert.affectedFacilityIds;

    final areaText = (alert.areaDesc ?? '').trim();
    final actionText = (alert.instruction ?? '').trim();

    return Container(
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: palette.shadeCard,
        borderRadius: BorderRadius.circular(AppThemeTokens.radiusXxl),
        border: Border.all(color: palette.borderHairline, width: 1),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          // Header: circular badge + monospace metadata line
          Row(
            children: [
              StitchHazardIconBadge(alert: alert, size: 28),
              const SizedBox(width: 8),
              Expanded(
                child: Text(
                  '$urgency · $source · Updated $updatedTime',
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: MissionControlTheme.monoStyle(
                    fontSize: 12,
                    color: palette.textSecondary,
                    palette: palette,
                    fontWeight: FontWeight.w500,
                  ),
                ),
              ),
              if (alert.isExpired) ...[
                const SizedBox(width: 8),
                Container(
                  key: const Key('alert_detail_expired_badge'),
                  padding:
                      const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
                  decoration: BoxDecoration(
                    color: palette.alertAmber.withValues(alpha: 0.18),
                    borderRadius:
                        BorderRadius.circular(AppThemeTokens.radiusSm),
                    border: Border.all(
                      color: palette.alertAmber.withValues(alpha: 0.55),
                    ),
                  ),
                  child: Text(
                    'EXPIRED',
                    style: TextStyle(
                      fontSize: AppThemeTokens.fontSizeXs,
                      fontWeight: FontWeight.w700,
                      letterSpacing: 0.5,
                      color: palette.alertAmber,
                    ),
                  ),
                ),
              ],
            ],
          ),
          const SizedBox(height: 10),

          // Bold Title
          Text(
            alert.event,
            style: TextStyle(
              fontSize: 18,
              fontWeight: FontWeight.w600,
              color: palette.textPrimary,
              letterSpacing: -0.1,
            ),
          ),
          if (alert.headline != null && alert.headline!.trim().isNotEmpty) ...[
            const SizedBox(height: 4),
            Text(
              normalizeHeadlineCase(alert.headline!),
              style: TextStyle(
                fontSize: 13,
                color: palette.textSecondary,
                height: 1.4,
              ),
            ),
          ],
          if (alert.hasStormTelemetry) ...[
            const SizedBox(height: 10),
            AlertTelemetryWrap(alert: alert),
          ],
          const SizedBox(height: 12),

          // Structured Affected Facilities (N) bullet list
          Text(
            'Affected Facilities (${affectedIds.length}):',
            style: TextStyle(
              fontSize: 13,
              fontWeight: FontWeight.w600,
              color: palette.textPrimary,
            ),
          ),
          const SizedBox(height: 6),
          if (affectedIds.isEmpty)
            Text(
              '• Regional broad-area advisory',
              style: TextStyle(fontSize: 12, color: palette.textSecondary),
            )
          else
            ...affectedIds.map((id) {
              final fac = facilityMap[id];
              final locParts = fac == null
                  ? const <String>[]
                  : [fac.county, fac.state]
                      .where((s) => s != null && s.trim().isNotEmpty)
                      .map((s) => s!.trim())
                      .toList();
              final label = fac == null
                  ? id
                  : (locParts.isEmpty
                      ? fac.name
                      : '${fac.name} (${locParts.join(', ')})');
              return Padding(
                padding: const EdgeInsets.only(bottom: 4),
                child: StitchTappableRow(
                  borderRadius: BorderRadius.circular(AppThemeTokens.radiusMd),
                  padding:
                      const EdgeInsets.symmetric(vertical: 8, horizontal: 6),
                  onTap: fac != null && onFacilityTap != null
                      ? () => onFacilityTap!(fac)
                      : null,
                  child: Row(
                    children: [
                      Expanded(
                        child: Text(
                          '• $label',
                          style: TextStyle(
                            fontSize: 12.5,
                            color: palette.textSecondary,
                          ),
                        ),
                      ),
                      if (fac != null && onFacilityTap != null)
                        Icon(
                          Icons.map_outlined,
                          size: 16,
                          color: palette.onPrimarySoft,
                        ),
                    ],
                  ),
                ),
              );
            }),

          // Subtle hairline divider + Window / Area / Action metadata rows
          Padding(
            padding: const EdgeInsets.symmetric(vertical: 10),
            child: Divider(color: palette.borderHairline, height: 1),
          ),
          _MetadataRow(
            label: 'Window:',
            value: _formatWindow(),
            monospaceValue: true,
          ),
          if (areaText.isNotEmpty) ...[
            const SizedBox(height: 6),
            _MetadataRow(
              label: 'Area:',
              value: normalizeHeadlineCase(areaText),
            ),
          ],
          if (showInstruction && actionText.isNotEmpty) ...[
            const SizedBox(height: 6),
            _MetadataRow(
              label: 'Action:',
              value: normalizeHeadlineCase(
                actionText.length > 180
                    ? '${actionText.substring(0, 177)}...'
                    : actionText,
              ),
            ),
          ],

          // Clean bottom action row (NO Acknowledge button)
          if (onViewOnMap != null || onCopySummary != null) ...[
            Padding(
              padding: const EdgeInsets.only(top: 12, bottom: 8),
              child: Divider(color: palette.borderHairline, height: 1),
            ),
            Wrap(
              spacing: 12,
              runSpacing: 6,
              children: [
                if (onViewOnMap != null)
                  TextButton.icon(
                    key: const Key('alert_detail_view_on_map'),
                    onPressed: onViewOnMap,
                    style: TextButton.styleFrom(
                      foregroundColor: palette.onPrimarySoft,
                      padding: const EdgeInsets.symmetric(
                          horizontal: 12, vertical: 10),
                      minimumSize: const Size(
                        AppThemeTokens.minTouchTarget,
                        AppThemeTokens.minTouchTarget,
                      ),
                      tapTargetSize: MaterialTapTargetSize.padded,
                    ),
                    icon: const Icon(Icons.map_outlined, size: 16),
                    label: const Text(
                      'View on Map',
                      style:
                          TextStyle(fontSize: 13, fontWeight: FontWeight.w500),
                    ),
                  ),
                if (onCopySummary != null)
                  TextButton.icon(
                    onPressed: onCopySummary,
                    style: TextButton.styleFrom(
                      foregroundColor: palette.textPrimary,
                      padding: const EdgeInsets.symmetric(
                          horizontal: 12, vertical: 10),
                      minimumSize: const Size(
                        AppThemeTokens.minTouchTarget,
                        AppThemeTokens.minTouchTarget,
                      ),
                      tapTargetSize: MaterialTapTargetSize.padded,
                    ),
                    icon: const Icon(Icons.copy_outlined, size: 15),
                    label: const Text(
                      'Copy Summary',
                      style:
                          TextStyle(fontSize: 13, fontWeight: FontWeight.w500),
                    ),
                  ),
              ],
            ),
          ],
        ],
      ),
    );
  }
}

class _MetadataRow extends StatelessWidget {
  final String label;
  final String value;
  final bool monospaceValue;

  const _MetadataRow({
    required this.label,
    required this.value,
    this.monospaceValue = false,
  });

  @override
  Widget build(BuildContext context) {
    final palette = MissionControlTheme.paletteOf(context);
    return Text.rich(
      TextSpan(
        children: [
          TextSpan(
            text: '$label ',
            style: TextStyle(
              fontSize: 12,
              fontWeight: FontWeight.w600,
              color: palette.textPrimary,
            ),
          ),
          TextSpan(
            text: value,
            style: monospaceValue
                ? MissionControlTheme.monoStyle(
                    fontSize: 12,
                    color: palette.textSecondary,
                    palette: palette,
                  )
                : TextStyle(
                    fontSize: 12,
                    color: palette.textSecondary,
                    height: 1.4,
                  ),
          ),
        ],
      ),
    );
  }
}

/// High-contrast Tornado Verification badge (Tornado Emergency, Verified, or Radar Indicated).
class AlertTornadoVerificationBadge extends StatelessWidget {
  final HazardAlert alert;
  final bool compact;

  const AlertTornadoVerificationBadge({
    super.key,
    required this.alert,
    this.compact = false,
  });

  @override
  Widget build(BuildContext context) {
    if (!alert.isTornadoEmergency &&
        !alert.isTornadoVerified &&
        !alert.isTornadoRadar) {
      return const SizedBox.shrink();
    }

    final palette = MissionControlTheme.paletteOf(context);
    final isLight = Theme.of(context).brightness == Brightness.light;
    final bool isEmergency = alert.isTornadoEmergency;
    final bool isVerified = alert.isTornadoVerified;
    final String label = isEmergency
        ? 'TORNADO EMERGENCY'
        : (isVerified
            ? 'VERIFIED: SPOTTED ON GROUND'
            : 'RADAR: ROTATION INDICATED');

    final Color verifiedFg =
        isLight ? palette.onAccent : palette.onUrgencyExtremeSoft;
    final Color bg = isVerified
        ? palette.accentRedDark
        : palette.urgencyHigh.withValues(alpha: 0.22);
    final Color border = isVerified
        ? verifiedFg.withValues(alpha: 0.65)
        : palette.urgencyHigh.withValues(alpha: 0.65);
    final Color fg = isVerified ? verifiedFg : palette.onUrgencyHighSoft;
    final Color dotColor = isVerified ? verifiedFg : palette.urgencyHigh;

    return Container(
      padding: EdgeInsets.symmetric(
        horizontal: compact ? 8 : 10,
        vertical: compact ? 3 : 5,
      ),
      decoration: BoxDecoration(
        color: bg,
        borderRadius: BorderRadius.circular(AppThemeTokens.radiusMd),
        border: Border.all(color: border),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Container(
            width: 6,
            height: 6,
            decoration: BoxDecoration(color: dotColor, shape: BoxShape.circle),
          ),
          const SizedBox(width: 6),
          Flexible(
            child: Text(
              label,
              style: TextStyle(
                fontSize: AppThemeTokens.fontSizeXs,
                fontWeight: FontWeight.w700,
                letterSpacing: 0.4,
                color: fg,
              ),
            ),
          ),
        ],
      ),
    );
  }
}

/// Compact storm telemetry chip (e.g. Max Hail, Max Wind).
class AlertTelemetryChip extends StatelessWidget {
  final IconData icon;
  final String label;
  final Color accentColor;
  final bool compact;

  const AlertTelemetryChip({
    super.key,
    required this.icon,
    required this.label,
    required this.accentColor,
    this.compact = false,
  });

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: EdgeInsets.symmetric(
        horizontal: compact ? 7 : 9,
        vertical: compact ? 2.5 : 4,
      ),
      decoration: BoxDecoration(
        color: accentColor.withValues(alpha: 0.14),
        borderRadius: BorderRadius.circular(AppThemeTokens.radiusMd),
        border: Border.all(color: accentColor.withValues(alpha: 0.45)),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Icon(icon, size: compact ? 13 : 15, color: accentColor),
          const SizedBox(width: 5),
          Flexible(
            child: Text(
              label,
              style: MissionControlTheme.monoStyle(
                fontSize: AppThemeTokens.fontSizeXs,
                color: accentColor,
                context: context,
                fontWeight: FontWeight.w600,
              ),
            ),
          ),
        ],
      ),
    );
  }
}

/// Combined wrap of tornado verification badge and hail/wind telemetry chips.
class AlertTelemetryWrap extends StatelessWidget {
  final HazardAlert alert;
  final bool compact;

  const AlertTelemetryWrap({
    super.key,
    required this.alert,
    this.compact = false,
  });

  @override
  Widget build(BuildContext context) {
    if (!alert.hasStormTelemetry) return const SizedBox.shrink();
    final palette = MissionControlTheme.paletteOf(context);
    return Wrap(
      spacing: 6,
      runSpacing: 6,
      children: [
        if (alert.isTornadoEmergency ||
            alert.isTornadoVerified ||
            alert.isTornadoRadar)
          AlertTornadoVerificationBadge(alert: alert, compact: compact),
        if (alert.maxHailSize != null)
          AlertTelemetryChip(
            icon: Icons.ac_unit,
            label:
                'Max Hail: ${alert.maxHailSize}${alert.hailLabel != null ? ' (${alert.hailLabel})' : ''}',
            accentColor: palette.accentCyan,
            compact: compact,
          ),
        if (alert.maxWindGust != null)
          AlertTelemetryChip(
            icon: Icons.air,
            label: 'Max Wind: ${alert.maxWindGust}',
            accentColor: palette.alertAmber,
            compact: compact,
          ),
      ],
    );
  }
}

/// Stale-feed caveat banner for cached alerts when an upstream feed is unreachable.
class AlertStaleCaveatBanner extends StatelessWidget {
  final HazardAlert alert;

  const AlertStaleCaveatBanner({super.key, required this.alert});

  @override
  Widget build(BuildContext context) {
    if (!alert.feedStale) return const SizedBox.shrink();
    final palette = MissionControlTheme.paletteOf(context);
    final mins = alert.feedUnreachableMins;
    final offlineText = mins != null ? '${mins}m offline' : 'feed offline';
    return Container(
      margin: const EdgeInsets.only(bottom: 12),
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
      decoration: BoxDecoration(
        color: palette.alertAmber.withValues(alpha: 0.14),
        borderRadius: BorderRadius.circular(AppThemeTokens.radiusLg),
        border: Border.all(
          color: palette.alertAmber.withValues(alpha: 0.7),
        ),
      ),
      child: Row(
        children: [
          Icon(
            Icons.wifi_off_rounded,
            color: palette.alertAmber,
            size: 18,
          ),
          const SizedBox(width: 8),
          Expanded(
            child: Text(
              'Cached Feed · $offlineText (${alert.sourceFeed.toUpperCase()}). Verify live status before standing down.',
              style: TextStyle(
                fontSize: 12,
                color: palette.alertAmber,
                fontWeight: FontWeight.w500,
              ),
            ),
          ),
        ],
      ),
    );
  }
}
