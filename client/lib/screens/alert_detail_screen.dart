// client/lib/screens/alert_detail_screen.dart
// Situation report and technical details for an active hazard alert.

import 'package:material_ui/material_ui.dart';
import 'package:flutter/services.dart';

import '../design_tokens.g.dart';
import '../models/alert.dart';
import '../models/facility.dart';
import '../theme.dart';
import '../utils/triage_helpers.dart';
import '../widgets/stitch_alert_card.dart';

class AlertDetailScreen extends StatefulWidget {
  final HazardAlert alert;
  final List<Facility> facilities;
  final bool hydrationFailed;
  final Future<HazardAlert?> Function()? onRetryHydration;
  final void Function(HazardAlert alert)? onViewOnMap;
  final void Function(Facility facility)? onFacilityTap;

  const AlertDetailScreen({
    super.key,
    required this.alert,
    this.facilities = const [],
    this.hydrationFailed = false,
    this.onRetryHydration,
    this.onViewOnMap,
    this.onFacilityTap,
  });

  @override
  State<AlertDetailScreen> createState() => _AlertDetailScreenState();
}

class _AlertDetailScreenState extends State<AlertDetailScreen> {
  late HazardAlert _alert;
  late bool _hydrationFailed;
  bool _isRetrying = false;

  @override
  void initState() {
    super.initState();
    _alert = widget.alert;
    _hydrationFailed = widget.hydrationFailed && !_alert.hasFullDetails;
  }

  @override
  void didUpdateWidget(covariant AlertDetailScreen oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.alert.id != widget.alert.id ||
        (!_alert.hasFullDetails && widget.alert.hasFullDetails)) {
      _alert = widget.alert;
      _hydrationFailed = widget.hydrationFailed && !_alert.hasFullDetails;
    }
  }

  Future<void> _retryHydration() async {
    if (_isRetrying || widget.onRetryHydration == null) return;
    setState(() => _isRetrying = true);
    HazardAlert? hydrated;
    try {
      hydrated = await widget.onRetryHydration!();
    } catch (_) {
      hydrated = null;
    }
    if (!mounted) return;
    setState(() {
      _isRetrying = false;
      if (hydrated != null && hydrated.hasFullDetails) {
        _alert = hydrated;
        _hydrationFailed = false;
      } else {
        _hydrationFailed = true;
      }
    });
  }

  String _formatDate(DateTime dt) {
    return formatDateTimeWithZone(dt);
  }

  String _formatExpirationBadge(DateTime expires) {
    final diff = DateTime.now().toUtc().difference(expires.toUtc());
    if (diff.isNegative) {
      return formatExpirationCountdown(expires);
    }
    if (diff.inMinutes < 1) {
      return 'Expired just now';
    }
    if (diff.inHours < 1) {
      return 'Expired ${diff.inMinutes}m ago';
    }
    if (diff.inDays < 1) {
      final hours = diff.inHours;
      final mins = diff.inMinutes % 60;
      return mins > 0
          ? 'Expired ${hours}h ${mins}m ago'
          : 'Expired ${hours}h ago';
    }
    return 'Expired ${diff.inDays}d ago';
  }

  void _copySitRep(BuildContext context) {
    final alert = _alert;
    final facilityMap = {for (var f in widget.facilities) f.id: f.name};
    final affectedNames =
        alert.affectedFacilityIds.map((id) => facilityMap[id] ?? id).toList();

    final extraLines = <String>[];
    if (alert.isTornadoEmergency) {
      extraLines.add('Verification: TORNADO EMERGENCY');
    } else if (alert.isTornadoVerified) {
      extraLines.add('Verification: VERIFIED: Spotted on Ground');
    } else if (alert.isTornadoRadar) {
      extraLines.add('Verification: RADAR: Rotation Indicated');
    }
    if (alert.maxHailSize != null) {
      final hl = alert.hailLabel != null ? ' (${alert.hailLabel})' : '';
      extraLines.add('Max Hail: ${alert.maxHailSize}$hl');
    }
    if (alert.maxWindGust != null) {
      extraLines.add('Max Wind: ${alert.maxWindGust}');
    }
    if (alert.feedStale) {
      final mins = alert.feedUnreachableMins != null
          ? '${alert.feedUnreachableMins}m offline'
          : 'offline';
      extraLines.add('Feed Status: CACHED ($mins — verify live status)');
    }
    final extraBlock = extraLines.isEmpty ? '' : '${extraLines.join('\n')}\n';
    final scopeHeader = alert.isBasinWide
        ? 'Scope: All Facilities (Basin-Wide)'
        : 'Impacted Facilities (${affectedNames.length}):\n${affectedNames.map((n) => "  • $n").join("\n")}';

    final sitrep = '''
🚨 SITUATION REPORT: ${alert.event.toUpperCase()}
Source: ${alert.sourceFeed.toUpperCase()} | Severity: ${alert.severity.toUpperCase()}
$extraBlock$scopeHeader

Effective: ${_formatDate(alert.effective)}
Expires:   ${_formatDate(alert.expires)}

Summary:
${alert.headline ?? alert.description ?? 'Immediate hazard threat in effect.'}

Instructions:
${alert.instruction ?? 'Review local guidance and official NWS channels for updates.'}
''';

    Clipboard.setData(ClipboardData(text: sitrep));
    final palette = context.palette;
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        content: Row(
          children: [
            Icon(
              Icons.assignment_outlined,
              size: 18,
              color: palette.textPrimary,
            ),
            const SizedBox(width: 8),
            Expanded(
              child: Text(
                "Situation Report copied to clipboard for Slack/Teams!",
                style: TextStyle(color: palette.textPrimary),
              ),
            ),
          ],
        ),
        backgroundColor: palette.surfaceDark,
      ),
    );
  }

  Widget _buildHydrationRetryBanner(MissionControlPalette palette) {
    return Container(
      margin: const EdgeInsets.only(bottom: 16),
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
      decoration: BoxDecoration(
        color: palette.alertAmber.withValues(alpha: 0.14),
        borderRadius: BorderRadius.circular(AppThemeTokens.radiusLg),
        border: Border.all(color: palette.alertAmber.withValues(alpha: 0.7)),
      ),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.center,
        children: [
          Icon(Icons.cloud_off, color: palette.alertAmber, size: 18),
          const SizedBox(width: 10),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  'Full alert details unavailable offline',
                  style: TextStyle(
                    color: palette.alertAmber,
                    fontWeight: FontWeight.bold,
                    fontSize: 13,
                  ),
                ),
                const SizedBox(height: 2),
                Text(
                  'Showing compact push summary. Retry to load full NWS description and safety guidance.',
                  style: TextStyle(color: palette.textMain, fontSize: 12),
                ),
              ],
            ),
          ),
          if (widget.onRetryHydration != null) ...[
            const SizedBox(width: 8),
            OutlinedButton.icon(
              onPressed: _isRetrying ? null : _retryHydration,
              icon: _isRetrying
                  ? SizedBox(
                      width: 14,
                      height: 14,
                      child: CircularProgressIndicator(
                          strokeWidth: 2, color: palette.alertAmber),
                    )
                  : const Icon(Icons.refresh, size: 15),
              label: Text(_isRetrying ? 'Retrying' : 'Retry'),
              style: OutlinedButton.styleFrom(
                foregroundColor: palette.alertAmber,
                side: BorderSide(
                    color: palette.alertAmber.withValues(alpha: 0.7)),
                visualDensity: VisualDensity.compact,
                padding:
                    const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
              ),
            ),
          ],
        ],
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final palette = context.palette;
    final alert = _alert;
    final facilityMap = {for (var f in widget.facilities) f.id: f};
    final affectedFacilities = alert.affectedFacilityIds
        .map((id) => facilityMap[id])
        .whereType<Facility>()
        .toList();

    return Scaffold(
      appBar: AppBar(
        title: Text(alert.event),
        actions: [
          if (widget.onViewOnMap != null)
            IconButton(
              key: const Key('alert_detail_appbar_map_button'),
              icon: Icon(
                Icons.map_outlined,
                size: 20,
                color: palette.accentBlue,
              ),
              tooltip: "View on Map",
              onPressed: () {
                if (Navigator.of(context).canPop()) {
                  Navigator.of(context).pop();
                }
                widget.onViewOnMap!(_alert);
              },
            ),
          IconButton(
            icon: const Icon(Icons.copy, size: 20),
            tooltip: "Copy Situation Report",
            onPressed: () => _copySitRep(context),
          ),
        ],
      ),
      body: SingleChildScrollView(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            if (_hydrationFailed && !alert.hasFullDetails)
              _buildHydrationRetryBanner(palette),
            if (alert.feedStale) AlertStaleCaveatBanner(alert: alert),
            // Stitch Expanded Alert Card (Android Shade: Expanded layout, no Acknowledge button)
            StitchExpandedAlertCard(
              alert: alert,
              facilities: widget.facilities,
              showInstruction: false,
              onViewOnMap: widget.onViewOnMap != null
                  ? () {
                      if (Navigator.of(context).canPop()) {
                        Navigator.of(context).pop();
                      }
                      widget.onViewOnMap!(_alert);
                    }
                  : null,
              onCopySummary: () => _copySitRep(context),
              onFacilityTap: widget.onFacilityTap != null
                  ? (f) {
                      if (Navigator.of(context).canPop()) {
                        Navigator.of(context).pop();
                      }
                      widget.onFacilityTap!(f);
                    }
                  : null,
            ),
            const SizedBox(height: 16),

            // Metadata Badges
            Row(
              children: [
                _buildBadge("Severity", alert.severity, palette),
                const SizedBox(width: 8),
                _buildBadge("Urgency", alert.urgency, palette),
                const SizedBox(width: 8),
                _buildBadge("Certainty", alert.certainty, palette),
              ],
            ),
            if (alert.telemetry != null && alert.telemetry!.isNotEmpty) ...[
              const SizedBox(height: 16),
              const Text(
                "Observation Telemetry",
                style: TextStyle(fontSize: 14, fontWeight: FontWeight.bold),
              ),
              const SizedBox(height: 8),
              Container(
                width: double.infinity,
                padding: const EdgeInsets.all(12),
                decoration: BoxDecoration(
                  color: palette.surfaceCardStitch,
                  borderRadius: BorderRadius.circular(AppThemeTokens.radiusLg),
                  border: Border.all(color: palette.borderHairline),
                ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    for (final entry in alert.telemetry!.entries.where(
                      (e) =>
                          e.value != null &&
                          e.value.toString().trim().isNotEmpty &&
                          !(e.key == 'tornadoVerified' &&
                              alert.tornadoClassification != null),
                    ))
                      Padding(
                        padding: const EdgeInsets.symmetric(vertical: 3),
                        child: Row(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Expanded(
                              flex: 2,
                              child: Text(
                                formatTelemetryLabel(entry.key),
                                style: TextStyle(
                                  fontSize: 12,
                                  color: palette.textDim,
                                ),
                              ),
                            ),
                            const SizedBox(width: 8),
                            Expanded(
                              flex: 3,
                              child: Text(
                                entry.value is bool
                                    ? ((entry.value as bool) ? 'Yes' : 'No')
                                    : entry.value.toString(),
                                textAlign: TextAlign.end,
                                style: TextStyle(
                                  fontSize: 12,
                                  fontWeight: FontWeight.w600,
                                  color: palette.textMain,
                                ),
                              ),
                            ),
                          ],
                        ),
                      ),
                  ],
                ),
              ),
            ],
            const SizedBox(height: 16),

            // Time Windows
            Card(
              child: Padding(
                padding: const EdgeInsets.all(12),
                child: Column(
                  children: [
                    Row(
                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                      children: [
                        Text("Effective:",
                            style: TextStyle(
                                color: palette.textDim, fontSize: 12)),
                        const SizedBox(width: 8),
                        Flexible(
                          child: Text(
                            _formatDate(alert.effective),
                            overflow: TextOverflow.ellipsis,
                            textAlign: TextAlign.end,
                            style: const TextStyle(
                                fontSize: 12, fontWeight: FontWeight.w500),
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 6),
                    Row(
                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text("Expires:",
                            style: TextStyle(
                                color: palette.textDim, fontSize: 12)),
                        const SizedBox(width: 8),
                        Flexible(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.end,
                            children: [
                              Text(
                                _formatDate(alert.expires),
                                overflow: TextOverflow.ellipsis,
                                textAlign: TextAlign.end,
                                style: const TextStyle(
                                    fontSize: 12, fontWeight: FontWeight.w500),
                              ),
                              const SizedBox(height: 4),
                              Container(
                                padding: const EdgeInsets.symmetric(
                                    horizontal: 6, vertical: 2),
                                decoration: BoxDecoration(
                                  color: (alert.isExpired
                                          ? palette.alertAmber
                                          : MissionControlTheme
                                              .severityUrgencyColor(
                                                  alert.severity,
                                                  palette: palette))
                                      .withValues(alpha: 0.18),
                                  borderRadius: BorderRadius.circular(
                                      AppThemeTokens.radiusLg),
                                  border: alert.isExpired
                                      ? Border.all(
                                          color: palette.alertAmber
                                              .withValues(alpha: 0.45),
                                        )
                                      : null,
                                ),
                                child: Text(
                                  _formatExpirationBadge(alert.expires),
                                  style: TextStyle(
                                    fontSize: AppThemeTokens.fontSizeXs,
                                    fontWeight: FontWeight.w600,
                                    color: alert.isExpired
                                        ? palette.alertAmber
                                        : MissionControlTheme
                                            .severityUrgencyColor(
                                                alert.severity,
                                                palette: palette),
                                  ),
                                ),
                              ),
                            ],
                          ),
                        ),
                      ],
                    ),
                  ],
                ),
              ),
            ),
            const SizedBox(height: 16),

            // Impacted Facilities
            Text(
              "Impacted Facilities (${alert.affectedFacilityIds.length})",
              style: const TextStyle(fontSize: 14, fontWeight: FontWeight.bold),
            ),
            const SizedBox(height: 8),
            if (affectedFacilities.isEmpty)
              Text(
                alert.affectedFacilityIds.isEmpty
                    ? "Regional broad-area advisory"
                    : alert.affectedFacilityIds.join(", "),
                style: TextStyle(color: palette.textMuted, fontSize: 13),
              )
            else
              ...affectedFacilities.map((f) => Card(
                    margin: const EdgeInsets.only(bottom: 6),
                    child: ListTile(
                      dense: true,
                      leading: Icon(Icons.business,
                          color: palette.alertRed, size: 18),
                      title: Text(f.name,
                          style: const TextStyle(
                              fontSize: 13, fontWeight: FontWeight.w600)),
                      subtitle: Text(
                          "${f.state} (${f.lat.toStringAsFixed(2)}, ${f.lon.toStringAsFixed(2)})",
                          style: const TextStyle(
                              fontSize: AppThemeTokens.fontSizeXs)),
                      trailing: widget.onFacilityTap != null
                          ? Icon(Icons.map_outlined,
                              color: palette.accentBlue, size: 18)
                          : null,
                      onTap: widget.onFacilityTap != null
                          ? () {
                              if (Navigator.of(context).canPop()) {
                                Navigator.of(context).pop();
                              }
                              widget.onFacilityTap!(f);
                            }
                          : null,
                    ),
                  )),
            const SizedBox(height: 16),

            // Description
            if (alert.description != null) ...[
              const Text("Hazard Summary & Met Context",
                  style: TextStyle(fontSize: 14, fontWeight: FontWeight.bold)),
              const SizedBox(height: 8),
              Container(
                width: double.infinity,
                padding: const EdgeInsets.all(12),
                decoration: BoxDecoration(
                  color: palette.surfaceCardStitch,
                  borderRadius: BorderRadius.circular(AppThemeTokens.radiusLg),
                  border: Border.all(color: palette.borderHairline),
                ),
                child: Text(
                  alert.description!,
                  style: TextStyle(
                      fontSize: 12, height: 1.5, color: palette.textSecondary),
                ),
              ),
              const SizedBox(height: 16),
            ],

            // Instructions
            if (alert.instruction != null) ...[
              const Text("Operational Action & Guidance",
                  style: TextStyle(fontSize: 14, fontWeight: FontWeight.bold)),
              const SizedBox(height: 8),
              Container(
                width: double.infinity,
                padding: const EdgeInsets.all(12),
                decoration: BoxDecoration(
                  color: palette.surfaceCardStitch,
                  borderRadius: BorderRadius.circular(AppThemeTokens.radiusLg),
                  border: Border.all(color: palette.borderHairline),
                ),
                child: Text(
                  alert.instruction!,
                  style: TextStyle(
                      fontSize: 12, height: 1.5, color: palette.textPrimary),
                ),
              ),
            ],
          ],
        ),
      ),
    );
  }

  Widget _buildBadge(
      String label, String value, MissionControlPalette palette) {
    return Expanded(
      child: Container(
        padding: const EdgeInsets.symmetric(vertical: 8, horizontal: 10),
        decoration: BoxDecoration(
          color: palette.surfaceDark,
          borderRadius: BorderRadius.circular(AppThemeTokens.radiusMd),
          border: Border.all(color: palette.borderDark),
        ),
        child: Column(
          children: [
            Text(label,
                style: TextStyle(
                    fontSize: AppThemeTokens.fontSizeXs,
                    color: palette.textDim)),
            const SizedBox(height: 2),
            Text(value,
                style: TextStyle(
                    fontSize: 12,
                    fontWeight: FontWeight.bold,
                    color: palette.textMain)),
          ],
        ),
      ),
    );
  }
}
