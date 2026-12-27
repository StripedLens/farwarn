// client/lib/screens/alarm_overlay_screen.dart
// High-contrast full-screen emergency alarm overlay for Alarm-mode tiers.

import 'package:flutter/foundation.dart';
// ignore: deprecated_member_use
import 'package:flutter/material.dart';
import '../models/alert.dart';
import '../models/facility.dart';
import '../services/alert_store.dart';
import '../services/database_service.dart';
import '../services/notification_service.dart';
import '../design_tokens.g.dart';
import '../theme.dart';
import '../utils/triage_helpers.dart';
import '../widgets/stitch_alert_card.dart';
import '../utils/alert_navigation.dart';

class AlarmOverlayScreen extends StatefulWidget {
  static const String routeName = '/alarm-overlay';

  final ActiveAlarmEvent alarmEvent;
  final ValueListenable<ActiveAlarmEvent?>? alarmListenable;
  final Future<void> Function()? onStopAudio;
  final Future<List<Facility>> Function()? loadFacilities;
  final AlertStore? alertStore;
  final Future<HazardAlert?> Function(HazardAlert alert)? hydrateAlert;
  final void Function(HazardAlert alert, List<Facility> facilities)?
      onViewAlertOnMap;
  final void Function(Facility facility)? onViewFacilityOnMap;

  const AlarmOverlayScreen({
    super.key,
    required this.alarmEvent,
    this.alarmListenable,
    this.onStopAudio,
    this.loadFacilities,
    this.alertStore,
    this.hydrateAlert,
    this.onViewAlertOnMap,
    this.onViewFacilityOnMap,
  });

  @override
  State<AlarmOverlayScreen> createState() => _AlarmOverlayScreenState();
}

class _AlarmOverlayScreenState extends State<AlarmOverlayScreen> {
  static const int _maxVisibleFacilities = 3;

  static const Color _bgLowest = MissionControlTheme.shadeBg;
  static const Color _surfaceLow = MissionControlTheme.shadeCard;
  static const Color _outlineVariant = MissionControlTheme.borderStrong;
  static const Color _primaryContainer = MissionControlTheme.urgencyExtreme;
  static const Color _onPrimaryFixed = MissionControlTheme.textPrimary;
  static const Color _primaryFixed = MissionControlTheme.onUrgencyExtremeSoft;
  static const Color _errorContainer = MissionControlTheme.urgencyExtremeSoft;
  static const Color _onSurface = MissionControlTheme.textPrimary;
  static const Color _onSurfaceVariant = MissionControlTheme.textSecondary;
  static const Color _secondary = MissionControlTheme.urgencyMedium;
  static const Color _secondaryContainer = MissionControlTheme.urgencyHigh;

  late ActiveAlarmEvent _lastAlarmEvent;
  bool _sawActiveAlarm = false;
  bool _isClosing = false;
  List<Facility> _facilities = const [];
  Future<List<Facility>>? _facilitiesFuture;

  ValueListenable<ActiveAlarmEvent?> get _alarmListenable =>
      widget.alarmListenable ?? NotificationService.instance.activeAlarm;

  Future<void> _stopAudio() =>
      (widget.onStopAudio ?? NotificationService.instance.stopAudio)();

  Future<List<Facility>> _loadFacilities() =>
      (widget.loadFacilities ?? DatabaseService.instance.getFacilities)();

  @override
  void initState() {
    super.initState();
    final initialActive = _alarmListenable.value;
    _lastAlarmEvent = initialActive ?? widget.alarmEvent;
    _sawActiveAlarm = initialActive != null;
    _alarmListenable.addListener(_onActiveAlarmChanged);
    _facilitiesFuture = _preloadFacilities();
  }

  Future<List<Facility>> _preloadFacilities() async {
    try {
      final loaded = await _loadFacilities();
      if (mounted) {
        setState(() {
          _facilities = loaded;
        });
      }
      return loaded;
    } catch (e) {
      debugPrint('AlarmOverlayScreen facility lookup fallback: $e');
      return const [];
    }
  }

  @override
  void didUpdateWidget(covariant AlarmOverlayScreen oldWidget) {
    super.didUpdateWidget(oldWidget);
    final oldListenable =
        oldWidget.alarmListenable ?? NotificationService.instance.activeAlarm;
    if (oldListenable != _alarmListenable) {
      oldListenable.removeListener(_onActiveAlarmChanged);
      final current = _alarmListenable.value;
      if (current != null) {
        _lastAlarmEvent = current;
        _sawActiveAlarm = true;
      }
      _alarmListenable.addListener(_onActiveAlarmChanged);
    }
    if (oldWidget.loadFacilities != widget.loadFacilities) {
      _facilitiesFuture = _preloadFacilities();
    }
  }

  @override
  void dispose() {
    _alarmListenable.removeListener(_onActiveAlarmChanged);
    super.dispose();
  }

  void _onActiveAlarmChanged() {
    final current = _alarmListenable.value;
    if (current != null) {
      _sawActiveAlarm = true;
      _lastAlarmEvent = current;
      return;
    }
    if (_sawActiveAlarm && !_isClosing && mounted) {
      _isClosing = true;
      final navigator = Navigator.of(context);
      if (navigator.canPop()) {
        navigator.pop();
      }
    }
  }

  Future<void> _silenceAndClose() async {
    if (_isClosing) return;
    _isClosing = true;
    await _stopAudio();
    if (!mounted) return;
    final navigator = Navigator.of(context);
    if (navigator.canPop()) {
      navigator.pop();
    }
  }

  Future<HazardAlert?> _resolveHydratedAlert(HazardAlert alert) async {
    if (alert.hasFullDetails) return alert;
    if (widget.hydrateAlert != null) {
      return await widget.hydrateAlert!(alert);
    }
    final store = widget.alertStore ?? AlertStore.activeInstance;
    if (store != null) {
      return await store.hydrateAlertById(alert.id);
    }
    return null;
  }

  Future<void> _silenceAndOpenDetails(HazardAlert alert) async {
    if (_isClosing) return;
    _isClosing = true;
    await _stopAudio();

    List<Facility> facilities = const [];
    try {
      facilities = await (_facilitiesFuture ?? _preloadFacilities());
    } catch (e) {
      debugPrint('AlarmOverlayScreen facility lookup fallback: $e');
    }

    HazardAlert resolvedAlert = alert;
    bool hydrationFailed = false;
    final store = widget.alertStore ?? AlertStore.activeInstance;
    final canAttemptHydration =
        !alert.hasFullDetails && (widget.hydrateAlert != null || store != null);

    if (canAttemptHydration) {
      try {
        final hydrated = await _resolveHydratedAlert(alert);
        if (hydrated != null && hydrated.hasFullDetails) {
          resolvedAlert = hydrated;
        } else {
          hydrationFailed = true;
        }
      } catch (e) {
        debugPrint('AlarmOverlayScreen alert hydration fallback: $e');
        hydrationFailed = true;
      }
    }

    if (!mounted) return;
    openAlertDetail(
      context: context,
      alert: resolvedAlert,
      facilities: facilities,
      hydrationFailed: hydrationFailed,
      onRetryHydration:
          canAttemptHydration ? () => _resolveHydratedAlert(alert) : null,
      onViewAlertOnMap: widget.onViewAlertOnMap,
      onViewFacilityOnMap: widget.onViewFacilityOnMap,
      replace: true,
    );
  }

  String _formatExpiresTime(DateTime expires) {
    return 'Expires ${formatTimeWithZone(expires)}';
  }

  String _formatFacilityLabel(
      String facilityId, Map<String, Facility> facilityMap) {
    final facility = facilityMap[facilityId];
    if (facility == null) return facilityId;
    final state = facility.state.trim();
    if (state.isEmpty) return facility.name;
    return '${facility.name} · $state';
  }

  Widget _buildHeaderStrip(HazardAlert alert, String tierLabel) {
    final sourceLabel = alert.sourceFeed.trim().isEmpty
        ? 'NWS'
        : alert.sourceFeed.trim().toUpperCase();

    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
      decoration: BoxDecoration(
        color: _primaryContainer.withValues(alpha: 0.20),
        borderRadius: BorderRadius.circular(AppThemeTokens.radiusXl),
        border: Border.all(color: _primaryContainer.withValues(alpha: 0.50)),
      ),
      child: SizedBox(
        width: double.infinity,
        child: Wrap(
          spacing: 8,
          runSpacing: 6,
          alignment: WrapAlignment.spaceBetween,
          crossAxisAlignment: WrapCrossAlignment.center,
          children: [
            Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                const Icon(
                  Icons.warning_amber_rounded,
                  size: 20,
                  color: _primaryContainer,
                ),
                const SizedBox(width: 8),
                Flexible(
                  child: Text(
                    '${tierLabel.toUpperCase()} ALARM',
                    style: const TextStyle(
                      fontSize: AppThemeTokens.fontSizeXs,
                      fontWeight: FontWeight.w700,
                      letterSpacing: 0.7,
                      color: _onSurface,
                    ),
                  ),
                ),
              ],
            ),
            Wrap(
              spacing: 8,
              runSpacing: 4,
              crossAxisAlignment: WrapCrossAlignment.center,
              children: [
                Container(
                  padding:
                      const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
                  decoration: BoxDecoration(
                    color: _primaryContainer,
                    borderRadius:
                        BorderRadius.circular(AppThemeTokens.radiusMd),
                  ),
                  child: Text(
                    sourceLabel,
                    style: const TextStyle(
                      fontSize: AppThemeTokens.fontSizeXs,
                      fontWeight: FontWeight.w700,
                      letterSpacing: 0.6,
                      color: _onPrimaryFixed,
                    ),
                  ),
                ),
                Text(
                  _formatExpiresTime(alert.expires),
                  style: const TextStyle(
                    fontSize: 12,
                    fontWeight: FontWeight.w600,
                    letterSpacing: 0.3,
                    color: _onSurfaceVariant,
                  ),
                ),
              ],
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildEventBlock(HazardAlert alert) {
    final severityText =
        alert.severity.trim().isEmpty ? 'Unknown' : alert.severity.trim();
    final summaryText = alert.headline ??
        alert.areaDesc ??
        'High-priority hazard alert detected near monitored facilities.';

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Container(
          padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
          decoration: BoxDecoration(
            color: _errorContainer.withValues(alpha: 0.60),
            borderRadius: BorderRadius.circular(AppThemeTokens.radiusMd),
            border:
                Border.all(color: _primaryContainer.withValues(alpha: 0.40)),
          ),
          child: Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              Container(
                width: 6,
                height: 6,
                decoration: const BoxDecoration(
                  color: _primaryContainer,
                  shape: BoxShape.circle,
                ),
              ),
              const SizedBox(width: 6),
              Flexible(
                child: Text(
                  severityText,
                  style: const TextStyle(
                    fontSize: AppThemeTokens.fontSizeXs,
                    fontWeight: FontWeight.w700,
                    letterSpacing: 0.6,
                    color: _primaryFixed,
                  ),
                ),
              ),
            ],
          ),
        ),
        const SizedBox(height: 10),
        if (alert.hasStormTelemetry) ...[
          AlertTelemetryWrap(alert: alert),
          const SizedBox(height: 10),
        ],
        if (alert.feedStale) AlertStaleCaveatBanner(alert: alert),
        Text(
          alert.event,
          style: const TextStyle(
            fontSize: 28,
            height: 1.2,
            fontWeight: FontWeight.w800,
            letterSpacing: -0.5,
            color: _onSurface,
          ),
        ),
        const SizedBox(height: 8),
        Text(
          summaryText,
          style: const TextStyle(
            fontSize: 16,
            height: 1.45,
            color: _onSurfaceVariant,
          ),
        ),
      ],
    );
  }

  Widget _buildImpactedFacilitiesCard(HazardAlert alert) {
    final facilityMap = {for (final f in _facilities) f.id: f};
    final totalCount = alert.affectedFacilityIds.length;
    final visibleIds =
        alert.affectedFacilityIds.take(_maxVisibleFacilities).toList();
    final remainingCount = totalCount - visibleIds.length;

    return Container(
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: _surfaceLow,
        borderRadius: BorderRadius.circular(AppThemeTokens.radiusXl),
        border: Border.all(color: _outlineVariant.withValues(alpha: 0.60)),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            children: [
              Expanded(
                child: Text(
                  'Impacted Facilities ($totalCount)',
                  style: const TextStyle(
                    fontSize: 16,
                    fontWeight: FontWeight.w700,
                    color: _secondary,
                  ),
                ),
              ),
              const SizedBox(width: 8),
              Container(
                width: 8,
                height: 8,
                decoration: const BoxDecoration(
                  color: _secondary,
                  shape: BoxShape.circle,
                ),
              ),
            ],
          ),
          const SizedBox(height: 8),
          for (int i = 0; i < visibleIds.length; i++) ...[
            if (i > 0)
              Divider(
                height: 1,
                thickness: 1,
                color: _outlineVariant.withValues(alpha: 0.40),
              ),
            Padding(
              padding: const EdgeInsets.symmetric(vertical: 10),
              child: Row(
                children: [
                  const Icon(
                    Icons.apartment,
                    size: 20,
                    color: _secondary,
                  ),
                  const SizedBox(width: 12),
                  Expanded(
                    child: Text(
                      _formatFacilityLabel(visibleIds[i], facilityMap),
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(
                        fontSize: 14,
                        fontWeight: FontWeight.w500,
                        color: _onSurface,
                      ),
                    ),
                  ),
                  const SizedBox(width: 10),
                  Container(
                    padding:
                        const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                    decoration: BoxDecoration(
                      color: _secondaryContainer.withValues(alpha: 0.20),
                      borderRadius:
                          BorderRadius.circular(AppThemeTokens.radiusMd),
                    ),
                    child: const Text(
                      'IMPACT',
                      style: TextStyle(
                        fontSize: AppThemeTokens.fontSizeXs,
                        fontWeight: FontWeight.w700,
                        letterSpacing: 0.6,
                        color: _secondary,
                      ),
                    ),
                  ),
                ],
              ),
            ),
          ],
          if (remainingCount > 0) ...[
            Divider(
              height: 1,
              thickness: 1,
              color: _outlineVariant.withValues(alpha: 0.40),
            ),
            Padding(
              padding: const EdgeInsets.only(top: 10),
              child: Text(
                remainingCount == 1
                    ? '+1 additional monitored facility'
                    : '+$remainingCount additional monitored facilities',
                style: const TextStyle(
                  fontSize: 12,
                  fontWeight: FontWeight.w600,
                  letterSpacing: 0.3,
                  color: _onSurfaceVariant,
                ),
              ),
            ),
          ],
        ],
      ),
    );
  }

  Widget _buildPinnedBottomDock(HazardAlert alert) {
    return Container(
      decoration: BoxDecoration(
        color: _bgLowest,
        border: Border(
          top: BorderSide(color: _outlineVariant.withValues(alpha: 0.40)),
        ),
      ),
      padding: const EdgeInsets.fromLTRB(16, 12, 16, 16),
      child: Center(
        child: ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: 480),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              ElevatedButton.icon(
                icon: const Icon(Icons.volume_off, size: 20),
                label: const Text(
                  'SILENCE & DISMISS',
                  textAlign: TextAlign.center,
                  style: TextStyle(
                    fontSize: 14,
                    fontWeight: FontWeight.w700,
                    letterSpacing: 0.5,
                  ),
                ),
                style: ElevatedButton.styleFrom(
                  minimumSize: const Size(double.infinity, 52),
                  padding: const EdgeInsets.symmetric(
                    horizontal: 16,
                    vertical: 12,
                  ),
                  backgroundColor: _primaryContainer,
                  foregroundColor: _onPrimaryFixed,
                  shape: RoundedRectangleBorder(
                    borderRadius:
                        BorderRadius.circular(AppThemeTokens.radiusXl),
                  ),
                  elevation: 0,
                ),
                onPressed: _silenceAndClose,
              ),
              const SizedBox(height: 10),
              OutlinedButton.icon(
                icon: const Icon(
                  Icons.info_outline,
                  size: 20,
                  color: _onSurfaceVariant,
                ),
                label: const Text(
                  'Silence & View Full Alert Details',
                  textAlign: TextAlign.center,
                  style: TextStyle(
                    fontSize: 13,
                    fontWeight: FontWeight.w600,
                  ),
                ),
                style: OutlinedButton.styleFrom(
                  minimumSize: const Size(double.infinity, 48),
                  padding: const EdgeInsets.symmetric(
                    horizontal: 16,
                    vertical: 12,
                  ),
                  backgroundColor: _surfaceLow,
                  foregroundColor: _onSurface,
                  side: const BorderSide(color: _outlineVariant),
                  shape: RoundedRectangleBorder(
                    borderRadius:
                        BorderRadius.circular(AppThemeTokens.radiusXl),
                  ),
                ),
                onPressed: () => _silenceAndOpenDetails(alert),
              ),
            ],
          ),
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    return PopScope(
      canPop: false,
      onPopInvokedWithResult: (didPop, result) {
        if (didPop) return;
        _silenceAndClose();
      },
      child: ValueListenableBuilder<ActiveAlarmEvent?>(
        valueListenable: _alarmListenable,
        builder: (context, activeEvent, _) {
          if (activeEvent != null) {
            _lastAlarmEvent = activeEvent;
          }
          final currentEvent = activeEvent ?? _lastAlarmEvent;
          final alert = currentEvent.alert;
          final tier = currentEvent.tierConfig;

          return Scaffold(
            backgroundColor: _bgLowest,
            body: SafeArea(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Expanded(
                    child: SingleChildScrollView(
                      padding: const EdgeInsets.fromLTRB(16, 16, 16, 20),
                      child: Center(
                        child: ConstrainedBox(
                          constraints: const BoxConstraints(maxWidth: 480),
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.stretch,
                            children: [
                              _buildHeaderStrip(alert, tier.label),
                              const SizedBox(height: 18),
                              _buildEventBlock(alert),
                              if (alert.affectedFacilityIds.isNotEmpty) ...[
                                const SizedBox(height: 20),
                                _buildImpactedFacilitiesCard(alert),
                              ],
                            ],
                          ),
                        ),
                      ),
                    ),
                  ),
                  _buildPinnedBottomDock(alert),
                ],
              ),
            ),
          );
        },
      ),
    );
  }
}
