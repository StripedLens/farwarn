// client/lib/widgets/snooze_controls_section.dart
// Independent Snooze controls with live expiry countdown and 1h / 4h / Clear|Off
// action chips, shared between SettingsScreen and AlertTiersScreen.

import 'dart:async';
import 'package:material_ui/material_ui.dart';
import '../design_tokens.g.dart';
import '../services/settings_store.dart';
import '../theme.dart';

/// Formats a local clock time such as `3:30 PM` or `3:00 PM`.
String formatSnoozeUntilClock(DateTime until) {
  final local = until.toLocal();
  final h =
      local.hour == 0 ? 12 : (local.hour > 12 ? local.hour - 12 : local.hour);
  final m = local.minute.toString().padLeft(2, '0');
  final period = local.hour >= 12 ? 'PM' : 'AM';
  return '$h:$m $period';
}

/// Formats remaining snooze duration such as `45m left`, `1h 30m left`, or `<1m left`.
String formatSnoozeRemaining(Duration remaining) {
  if (remaining.isNegative || remaining.inSeconds < 60) {
    return '<1m left';
  }
  final totalMinutes = (remaining.inSeconds / 60).ceil();
  if (totalMinutes < 60) {
    return '${totalMinutes}m left';
  }
  final hours = totalMinutes ~/ 60;
  final mins = totalMinutes % 60;
  return mins > 0 ? '${hours}h ${mins}m left' : '${hours}h left';
}

/// Builds the full active snooze status label, e.g. `Snoozed until 3:30 PM · 45m left`.
String formatSnoozeStatusText(DateTime until, DateTime now) {
  final clock = formatSnoozeUntilClock(until);
  final remaining = formatSnoozeRemaining(until.difference(now));
  return 'Snoozed until $clock · $remaining';
}

/// Independent Snooze controls section rendered outside the Quiet Hours switch
/// so users can start, inspect, and clear snoozes even when Quiet Hours are off.
class SnoozeControlsSection extends StatefulWidget {
  final DateTime Function()? clock;

  const SnoozeControlsSection({super.key, this.clock});

  @override
  State<SnoozeControlsSection> createState() => _SnoozeControlsSectionState();
}

class _SnoozeControlsSectionState extends State<SnoozeControlsSection> {
  Timer? _ticker;
  int? _lastSelectedHours;

  DateTime get _now => (widget.clock ?? DateTime.now)();

  @override
  void initState() {
    super.initState();
    SettingsStore.instance.snoozeUntilIsoNotifier
        .addListener(_handleSnoozeChanged);
    _syncTicker();
  }

  @override
  void dispose() {
    SettingsStore.instance.snoozeUntilIsoNotifier
        .removeListener(_handleSnoozeChanged);
    _ticker?.cancel();
    super.dispose();
  }

  void _handleSnoozeChanged() {
    _syncTicker();
    if (mounted) setState(() {});
  }

  DateTime? _parseActiveUntil() {
    final raw = SettingsStore.instance.snoozeUntilIsoNotifier.value;
    if (raw == null || raw.isEmpty) return null;
    final parsed = DateTime.tryParse(raw);
    if (parsed == null) return null;
    return parsed.isAfter(_now) ? parsed : null;
  }

  void _syncTicker() {
    final active = _parseActiveUntil() != null;
    if (active && _ticker == null) {
      _ticker = Timer.periodic(const Duration(seconds: 30), (_) {
        if (!mounted) return;
        if (_parseActiveUntil() == null) {
          _ticker?.cancel();
          _ticker = null;
          _lastSelectedHours = null;
        }
        setState(() {});
      });
    } else if (!active && _ticker != null) {
      _ticker?.cancel();
      _ticker = null;
      _lastSelectedHours = null;
    }
  }

  Future<void> _setSnooze(int hours) async {
    setState(() {
      _lastSelectedHours = hours > 0 ? hours : null;
    });
    await SettingsStore.instance.setSnoozeHours(hours);
  }

  @override
  Widget build(BuildContext context) {
    final palette = MissionControlTheme.paletteOf(context);

    return ValueListenableBuilder<String?>(
      valueListenable: SettingsStore.instance.snoozeUntilIsoNotifier,
      builder: (_, __, ___) {
        return ValueListenableBuilder<Map<String, dynamic>>(
          valueListenable: SettingsStore.instance.rawAlertsNotifier,
          builder: (_, __, ___) {
            final now = _now;
            final activeUntil = _parseActiveUntil();
            final active = activeUntil != null;
            final criticalBypass = SettingsStore.instance.snoozeCriticalBypass;

            int? highlightedHours;
            if (active) {
              if (_lastSelectedHours != null) {
                highlightedHours = _lastSelectedHours;
              } else {
                final remaining = activeUntil.difference(now);
                highlightedHours =
                    remaining <= const Duration(minutes: 90) ? 1 : 4;
              }
            }

            return Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Divider(height: 20, color: palette.borderHairline),
                Text(
                  'Snooze',
                  style: TextStyle(
                    fontSize: 13,
                    fontWeight: FontWeight.w600,
                    color: palette.textPrimary,
                  ),
                ),
                if (active) ...[
                  const SizedBox(height: 8),
                  Container(
                    key: const Key('snooze_status_banner'),
                    width: double.infinity,
                    padding: const EdgeInsets.symmetric(
                        horizontal: 12, vertical: 10),
                    decoration: BoxDecoration(
                      color: palette.urgencyMediumSoft,
                      borderRadius:
                          BorderRadius.circular(AppThemeTokens.radiusLg),
                      border: Border.all(
                        color: palette.urgencyMedium.withValues(alpha: 0.35),
                      ),
                    ),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          formatSnoozeStatusText(activeUntil, now),
                          key: const Key('snooze_countdown_text'),
                          style: TextStyle(
                            fontSize: 13,
                            fontWeight: FontWeight.w600,
                            color: palette.onUrgencyMediumSoft,
                            fontFeatures: const [FontFeature.tabularFigures()],
                          ),
                        ),
                        const SizedBox(height: 2),
                        Text(
                          criticalBypass
                              ? 'Critical alerts still bypass'
                              : 'All alerts stepped down to Subtle',
                          key: const Key('snooze_bypass_subtitle'),
                          style: TextStyle(
                            fontSize: 12,
                            color: palette.onUrgencyMediumSoft
                                .withValues(alpha: 0.8),
                          ),
                        ),
                      ],
                    ),
                  ),
                ],
                const SizedBox(height: 10),
                Row(
                  children: [
                    Expanded(
                      child: _SnoozeChipButton(
                        key: const Key('snooze_1h_chip'),
                        label: '1h',
                        selected: highlightedHours == 1,
                        outlinedOnly: false,
                        onTap: () => _setSnooze(1),
                      ),
                    ),
                    const SizedBox(width: 8),
                    Expanded(
                      child: _SnoozeChipButton(
                        key: const Key('snooze_4h_chip'),
                        label: '4h',
                        selected: highlightedHours == 4,
                        outlinedOnly: false,
                        onTap: () => _setSnooze(4),
                      ),
                    ),
                    const SizedBox(width: 8),
                    Expanded(
                      child: _SnoozeChipButton(
                        key: const Key('snooze_clear_chip'),
                        label: active ? 'Clear' : 'Off',
                        selected: false,
                        outlinedOnly: true,
                        onTap: () => _setSnooze(0),
                      ),
                    ),
                  ],
                ),
              ],
            );
          },
        );
      },
    );
  }
}

class _SnoozeChipButton extends StatelessWidget {
  final String label;
  final bool selected;
  final bool outlinedOnly;
  final VoidCallback onTap;

  const _SnoozeChipButton({
    super.key,
    required this.label,
    required this.selected,
    required this.outlinedOnly,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    final palette = MissionControlTheme.paletteOf(context);
    final bgColor = selected
        ? palette.primary
        : (outlinedOnly ? Colors.transparent : palette.surfaceElevated);
    final fgColor = selected ? palette.onAccent : palette.textSecondary;
    final borderColor = selected ? palette.primary : palette.borderStrong;

    return Material(
      color: bgColor,
      borderRadius: BorderRadius.circular(AppThemeTokens.radiusMd),
      child: InkWell(
        borderRadius: BorderRadius.circular(AppThemeTokens.radiusMd),
        onTap: onTap,
        child: Container(
          constraints: const BoxConstraints(minHeight: 38),
          alignment: Alignment.center,
          padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 8),
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(AppThemeTokens.radiusMd),
            border: Border.all(color: borderColor),
          ),
          child: Text(
            label,
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
            style: TextStyle(
              fontSize: 13,
              fontWeight: selected ? FontWeight.w600 : FontWeight.w500,
              color: fgColor,
            ),
          ),
        ),
      ),
    );
  }
}
