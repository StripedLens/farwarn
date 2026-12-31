// client/lib/widgets/stitch_settings_components.dart
// Shared Stitch Design (project 9548209150740247586) UI primitives for
// unified 4-screen mobile settings: status pills, soft-tinted severity pickers,
// monospace parameter tiles, and write-only secret indicators.

import 'package:material_ui/material_ui.dart';
import '../design_tokens.g.dart';
import '../models/alert_tier.dart';
import '../models/unified_settings.dart';
import '../theme.dart';

enum StitchPillTone { healthy, primary, warning, error, neutral }

class StitchScopeBadge extends StatelessWidget {
  final bool synced;

  const StitchScopeBadge.synced({super.key}) : synced = true;
  const StitchScopeBadge.local({super.key}) : synced = false;

  @override
  Widget build(BuildContext context) {
    return StitchStatusPill(
      label: synced ? 'Synced across devices' : 'This device only',
      tone: synced ? StitchPillTone.primary : StitchPillTone.neutral,
    );
  }
}

class StitchStatusPill extends StatelessWidget {
  final String label;
  final StitchPillTone tone;
  final bool monospace;
  final bool showDot;

  const StitchStatusPill({
    super.key,
    required this.label,
    this.tone = StitchPillTone.neutral,
    this.monospace = false,
    this.showDot = false,
  });

  @override
  Widget build(BuildContext context) {
    final palette = MissionControlTheme.paletteOf(context);
    final (Color bg, Color border, Color fg) = switch (tone) {
      StitchPillTone.healthy => (
          palette.healthySoft,
          palette.healthy,
          palette.onHealthySoft,
        ),
      StitchPillTone.primary => (
          palette.primarySoft,
          palette.primary,
          palette.onPrimarySoft,
        ),
      StitchPillTone.warning => (
          palette.urgencyMediumSoft,
          palette.urgencyMedium,
          palette.onUrgencyMediumSoft,
        ),
      StitchPillTone.error => (
          palette.urgencyExtremeSoft,
          palette.urgencyExtreme,
          palette.onUrgencyExtremeSoft,
        ),
      StitchPillTone.neutral => (
          palette.urgencySubtleSoft,
          palette.borderStrong,
          palette.onUrgencySubtleSoft,
        ),
    };

    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
      decoration: BoxDecoration(
        color: bg,
        borderRadius: BorderRadius.circular(AppThemeTokens.radiusPill),
        border: Border.all(color: border, width: 1),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          if (showDot) ...[
            Container(
              width: 6,
              height: 6,
              decoration: BoxDecoration(color: border, shape: BoxShape.circle),
            ),
            const SizedBox(width: 5),
          ],
          Flexible(
            child: Text(
              label,
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: monospace
                  ? MissionControlTheme.monoStyle(
                      fontSize: AppThemeTokens.fontSizeXs,
                      color: fg,
                      palette: palette,
                      fontWeight: FontWeight.w600,
                    )
                  : TextStyle(
                      fontSize: AppThemeTokens.fontSizeXs,
                      fontWeight: FontWeight.w600,
                      color: fg,
                      letterSpacing: 0.2,
                    ),
            ),
          ),
        ],
      ),
    );
  }
}

/// Soft-tinted severity tier dropdown pill with colored urgency dot,
/// matching Stitch `Mobile: Unified 4-Screen Settings`.
class StitchSeverityPickerPill extends StatelessWidget {
  final AlertTierKey tier;
  final VoidCallback onTap;
  final bool compact;
  final String? customLabel;

  const StitchSeverityPickerPill({
    super.key,
    required this.tier,
    required this.onTap,
    this.compact = false,
    this.customLabel,
  });

  static String tierLabel(AlertTierKey key) {
    switch (key) {
      case AlertTierKey.critical:
        return 'Critical';
      case AlertTierKey.urgent:
        return 'Urgent';
      case AlertTierKey.standard:
        return 'Standard';
      case AlertTierKey.subtle:
        return 'Notice';
      case AlertTierKey.off:
        return 'Off';
    }
  }

  @override
  Widget build(BuildContext context) {
    final palette = MissionControlTheme.paletteOf(context);
    final dotColor = MissionControlTheme.tierColor(tier, palette: palette);
    final bgColor = MissionControlTheme.tierSoftBg(tier, palette: palette);
    final fgColor = MissionControlTheme.tierSoftFg(tier, palette: palette);

    return Material(
      color: Colors.transparent,
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(AppThemeTokens.radiusMd),
        child: Container(
          constraints: BoxConstraints(minWidth: compact ? 96 : 112),
          padding: EdgeInsets.symmetric(
            horizontal: compact ? 8 : 10,
            vertical: compact ? 5 : 6,
          ),
          decoration: BoxDecoration(
            color: bgColor,
            borderRadius: BorderRadius.circular(AppThemeTokens.radiusMd),
            border: Border.all(color: dotColor, width: 1),
          ),
          child: Row(
            mainAxisSize: MainAxisSize.min,
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              Row(
                mainAxisSize: MainAxisSize.min,
                children: [
                  Container(
                    width: 8,
                    height: 8,
                    decoration: BoxDecoration(
                      color: dotColor,
                      shape: BoxShape.circle,
                    ),
                  ),
                  const SizedBox(width: 6),
                  Text(
                    customLabel ?? tierLabel(tier),
                    style: TextStyle(
                      fontSize: 12,
                      fontWeight: FontWeight.w600,
                      color: fgColor,
                    ),
                  ),
                ],
              ),
              const SizedBox(width: 4),
              Icon(Icons.expand_more, size: 16, color: fgColor),
            ],
          ),
        ),
      ),
    );
  }
}

/// Opens a Stitch-styled bottom sheet to pick a severity tier.
Future<void> showStitchTierPickerSheet({
  required BuildContext context,
  required String title,
  required AlertTierKey? current,
  required bool allowInherit,
  required ValueChanged<AlertTierKey?> onSelect,
}) async {
  const descriptions = <AlertTierKey, String>{
    AlertTierKey.critical: 'Alarm · bypasses quiet hours',
    AlertTierKey.urgent: 'High priority · push & external channels',
    AlertTierKey.standard: 'Normal · standard alert routing',
    AlertTierKey.subtle: 'Passive · quiet log & subtle notice',
    AlertTierKey.off: 'Muted · no notifications dispatched',
  };

  final palette = MissionControlTheme.paletteOf(context);
  await showModalBottomSheet<void>(
    context: context,
    backgroundColor: palette.surfaceElevated,
    shape: RoundedRectangleBorder(
      borderRadius: const BorderRadius.vertical(top: Radius.circular(16)),
      side: BorderSide(color: palette.borderStrong),
    ),
    builder: (ctx) {
      final sheetPalette = MissionControlTheme.paletteOf(ctx);
      return SafeArea(
        child: SingleChildScrollView(
          padding: const EdgeInsets.fromLTRB(12, 12, 12, 16),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Center(
                child: Container(
                  width: 36,
                  height: 4,
                  margin: const EdgeInsets.only(bottom: 10),
                  decoration: BoxDecoration(
                    color: sheetPalette.borderStrong,
                    borderRadius:
                        BorderRadius.circular(AppThemeTokens.radiusXs),
                  ),
                ),
              ),
              Padding(
                padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 4),
                child: Text(
                  title,
                  style: TextStyle(
                    fontSize: 14,
                    fontWeight: FontWeight.w600,
                    color: sheetPalette.textPrimary,
                  ),
                ),
              ),
              Divider(color: sheetPalette.borderHairline, height: 16),
              if (allowInherit)
                ListTile(
                  dense: true,
                  shape: RoundedRectangleBorder(
                      borderRadius:
                          BorderRadius.circular(AppThemeTokens.radiusLg)),
                  leading: Icon(
                    Icons.subdirectory_arrow_right,
                    color: sheetPalette.textSecondary,
                    size: 18,
                  ),
                  title: const Text(
                    'Inherit Category Default',
                    style: TextStyle(fontSize: 13, fontWeight: FontWeight.w600),
                  ),
                  trailing: current == null
                      ? Icon(Icons.check, color: sheetPalette.primary, size: 18)
                      : null,
                  onTap: () {
                    Navigator.pop(ctx);
                    onSelect(null);
                  },
                ),
              for (final key in const [
                AlertTierKey.critical,
                AlertTierKey.urgent,
                AlertTierKey.standard,
                AlertTierKey.subtle,
                AlertTierKey.off,
              ])
                Padding(
                  padding: const EdgeInsets.only(bottom: 4),
                  child: ListTile(
                    dense: true,
                    tileColor: current == key
                        ? MissionControlTheme.tierSoftBg(key,
                            palette: sheetPalette)
                        : sheetPalette.canvas,
                    shape: RoundedRectangleBorder(
                      borderRadius:
                          BorderRadius.circular(AppThemeTokens.radiusLg),
                      side: BorderSide(
                        color: current == key
                            ? MissionControlTheme.tierColor(key,
                                palette: sheetPalette)
                            : sheetPalette.borderHairline,
                      ),
                    ),
                    leading: Container(
                      width: 10,
                      height: 10,
                      decoration: BoxDecoration(
                        color: MissionControlTheme.tierColor(key,
                            palette: sheetPalette),
                        shape: BoxShape.circle,
                      ),
                    ),
                    title: Text(
                      key.displayName,
                      style: TextStyle(
                        fontSize: 13,
                        fontWeight: FontWeight.w600,
                        color: current == key
                            ? MissionControlTheme.tierSoftFg(key,
                                palette: sheetPalette)
                            : sheetPalette.textPrimary,
                      ),
                    ),
                    subtitle: Text(
                      descriptions[key] ?? '',
                      style: TextStyle(
                        fontSize: AppThemeTokens.fontSizeXs,
                        color: sheetPalette.textSecondary,
                      ),
                    ),
                    trailing: current == key
                        ? Icon(
                            Icons.check,
                            size: 18,
                            color: MissionControlTheme.tierSoftFg(key,
                                palette: sheetPalette),
                          )
                        : null,
                    onTap: () {
                      Navigator.pop(ctx);
                      onSelect(key);
                    },
                  ),
                ),
            ],
          ),
        ),
      );
    },
  );
}

/// Compact canvas-surfaced parameter tile for 2-column / 3-column grids inside feed cards.
class StitchParamTile extends StatelessWidget {
  final String label;
  final String value;

  const StitchParamTile({
    super.key,
    required this.label,
    required this.value,
  });

  @override
  Widget build(BuildContext context) {
    final palette = MissionControlTheme.paletteOf(context);
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 6),
      decoration: BoxDecoration(
        color: palette.canvas,
        borderRadius: BorderRadius.circular(AppThemeTokens.radiusMd),
        border: Border.all(color: palette.borderHairline),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        mainAxisSize: MainAxisSize.min,
        children: [
          Text(
            label,
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
            style: TextStyle(
              fontSize: AppThemeTokens.fontSizeXs,
              fontWeight: FontWeight.w600,
              color: palette.textSecondary,
            ),
          ),
          const SizedBox(height: 2),
          Text(
            value,
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
            style: MissionControlTheme.monoStyle(
              fontSize: 12,
              color: palette.textPrimary,
              palette: palette,
              fontWeight: FontWeight.w500,
            ),
          ),
        ],
      ),
    );
  }
}

/// Write-only secret status pill matching Stitch admin feeds/dispatchers screens.
class StitchSecretBadge extends StatelessWidget {
  final SecretStatus status;

  const StitchSecretBadge({super.key, required this.status});

  @override
  Widget build(BuildContext context) {
    final tone =
        status.configured ? StitchPillTone.healthy : StitchPillTone.warning;
    return StitchStatusPill(
      label: status.displayLabel,
      tone: tone,
      monospace: status.configured && status.source != 'env',
    );
  }
}

/// Shared contextual help trigger combining a [Tooltip] for quick hover/long-press
/// preview and an accessible bottom-sheet info dialog displaying plain-language
/// catalog guides across all mobile settings screens.
class StitchHelpButton extends StatelessWidget {
  final String title;
  final String description;
  final String? helpText;
  final String? badgeLabel;

  const StitchHelpButton({
    super.key,
    required this.title,
    required this.description,
    this.helpText,
    this.badgeLabel,
  });

  static Future<void> showGuideSheet({
    required BuildContext context,
    required String title,
    required String description,
    String? helpText,
    String? badgeLabel,
  }) async {
    final palette = MissionControlTheme.paletteOf(context);
    await showModalBottomSheet<void>(
      context: context,
      backgroundColor: palette.surfaceElevated,
      shape: RoundedRectangleBorder(
        borderRadius: const BorderRadius.vertical(top: Radius.circular(16)),
        side: BorderSide(color: palette.borderStrong),
      ),
      builder: (ctx) {
        final sheetPalette = MissionControlTheme.paletteOf(ctx);
        return SafeArea(
          child: SingleChildScrollView(
            padding: const EdgeInsets.fromLTRB(16, 12, 16, 20),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Center(
                  child: Container(
                    width: 36,
                    height: 4,
                    margin: const EdgeInsets.only(bottom: 12),
                    decoration: BoxDecoration(
                      color: sheetPalette.borderStrong,
                      borderRadius:
                          BorderRadius.circular(AppThemeTokens.radiusXs),
                    ),
                  ),
                ),
                Row(
                  children: [
                    StitchStatusPill(
                      label: badgeLabel ?? 'Catalog Plain-Language Guide',
                      tone: StitchPillTone.primary,
                    ),
                    const Spacer(),
                    IconButton(
                      icon: Icon(Icons.close,
                          size: 18, color: sheetPalette.textSecondary),
                      tooltip: 'Close guide',
                      onPressed: () => Navigator.pop(ctx),
                    ),
                  ],
                ),
                const SizedBox(height: 8),
                Text(
                  title,
                  style: TextStyle(
                    fontSize: 15,
                    fontWeight: FontWeight.w700,
                    color: sheetPalette.textPrimary,
                  ),
                ),
                const SizedBox(height: 8),
                Text(
                  description,
                  style: TextStyle(
                    fontSize: 13,
                    height: 1.45,
                    color: sheetPalette.textSecondary,
                  ),
                ),
                if (helpText != null && helpText.trim().isNotEmpty) ...[
                  const SizedBox(height: 12),
                  Container(
                    width: double.infinity,
                    padding: const EdgeInsets.all(10),
                    decoration: BoxDecoration(
                      color: sheetPalette.canvas,
                      borderRadius:
                          BorderRadius.circular(AppThemeTokens.radiusMd),
                      border: Border.all(color: sheetPalette.borderHairline),
                    ),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          'Threshold & Details',
                          style: TextStyle(
                            fontSize: AppThemeTokens.fontSizeXs,
                            fontWeight: FontWeight.w700,
                            color: sheetPalette.textPrimary,
                          ),
                        ),
                        const SizedBox(height: 4),
                        Text(
                          helpText.trim(),
                          style: TextStyle(
                            fontSize: 12,
                            height: 1.4,
                            color: sheetPalette.textSecondary,
                          ),
                        ),
                      ],
                    ),
                  ),
                ],
              ],
            ),
          ),
        );
      },
    );
  }

  @override
  Widget build(BuildContext context) {
    final palette = MissionControlTheme.paletteOf(context);
    final tooltipText =
        description.isNotEmpty ? '$title: $description' : 'Learn about $title';
    return Semantics(
      button: true,
      label: 'More information about $title',
      child: Tooltip(
        message: tooltipText,
        child: InkWell(
          borderRadius: BorderRadius.circular(AppThemeTokens.radiusPill),
          onTap: () => showGuideSheet(
            context: context,
            title: title,
            description: description,
            helpText: helpText,
            badgeLabel: badgeLabel,
          ),
          child: SizedBox(
            width: AppThemeTokens.minTouchTarget,
            height: AppThemeTokens.minTouchTarget,
            child: Center(
              child: Icon(
                Icons.info_outline,
                size: 16,
                color: palette.textSecondary,
              ),
            ),
          ),
        ),
      ),
    );
  }
}

/// Persistent inline Passed / Failed / Testing diagnostic strip rendered inside
/// Admin Feeds, Admin Dispatchers, and User Contact Methods cards.
class StitchTestDiagnosticStrip extends StatelessWidget {
  final Map<String, dynamic>? result;
  final bool isTesting;
  final VoidCallback? onConfigure;
  final String configureLabel;

  const StitchTestDiagnosticStrip({
    super.key,
    required this.result,
    this.isTesting = false,
    this.onConfigure,
    this.configureLabel = 'Configure',
  });

  static String formatCheckedAgo(dynamic rawCheckedAt) {
    if (rawCheckedAt == null) return '';
    DateTime? dt;
    if (rawCheckedAt is int) {
      dt = DateTime.fromMillisecondsSinceEpoch(rawCheckedAt);
    } else if (rawCheckedAt is String && rawCheckedAt.isNotEmpty) {
      dt = DateTime.tryParse(rawCheckedAt);
    }
    if (dt == null) return '';
    final diffSec = DateTime.now().difference(dt).inSeconds;
    if (diffSec < 45) return 'Checked just now';
    final diffMin = (diffSec / 60).round();
    if (diffMin < 60) return 'Checked ${diffMin}m ago';
    final diffHr = (diffMin / 60).round();
    if (diffHr < 24) return 'Checked ${diffHr}h ago';
    return 'Checked ${(diffHr / 24).round()}d ago';
  }

  @override
  Widget build(BuildContext context) {
    final palette = MissionControlTheme.paletteOf(context);
    if (isTesting) {
      return Container(
        margin: const EdgeInsets.only(top: 8),
        padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 8),
        decoration: BoxDecoration(
          color: palette.primarySoft,
          borderRadius: BorderRadius.circular(AppThemeTokens.radiusMd),
          border: Border.all(color: palette.primary.withValues(alpha: 0.45)),
        ),
        child: Row(
          children: [
            SizedBox(
              width: 14,
              height: 14,
              child: CircularProgressIndicator(
                strokeWidth: 2,
                color: palette.onPrimarySoft,
              ),
            ),
            const SizedBox(width: 8),
            Expanded(
              child: Text(
                'Testing… · Verifying live connectivity',
                style: TextStyle(
                  fontSize: 12,
                  color: palette.onPrimarySoft,
                  fontWeight: FontWeight.w500,
                ),
              ),
            ),
          ],
        ),
      );
    }

    if (result == null) return const SizedBox.shrink();

    final passed = result!['success'] == true;
    final latencyRaw = result!['latencyMs'];
    final latencyText = latencyRaw is num ? '${latencyRaw.round()} ms' : '';
    final message = (result!['message']?.toString().trim().isNotEmpty == true)
        ? result!['message'].toString().trim()
        : (result!['error']?.toString().trim().isNotEmpty == true
            ? result!['error'].toString().trim()
            : (passed ? 'Connection verified.' : 'Test failed.'));
    final checkedAgo = formatCheckedAgo(result!['checkedAt']);

    final bg = passed ? palette.healthySoft : palette.urgencyExtremeSoft;
    final border = passed ? palette.healthy : palette.urgencyExtreme;
    final fg = passed ? palette.onHealthySoft : palette.onUrgencyExtremeSoft;

    final parts = <String>[
      if (latencyText.isNotEmpty) latencyText,
      message,
      if (checkedAgo.isNotEmpty) checkedAgo,
    ];

    return Container(
      margin: const EdgeInsets.only(top: 8),
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 8),
      decoration: BoxDecoration(
        color: bg,
        borderRadius: BorderRadius.circular(AppThemeTokens.radiusMd),
        border: Border.all(color: border.withValues(alpha: 0.55)),
      ),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.center,
        children: [
          Icon(
            passed ? Icons.check_circle_outline : Icons.error_outline,
            size: 16,
            color: fg,
          ),
          const SizedBox(width: 8),
          Expanded(
            child: RichText(
              text: TextSpan(
                style: TextStyle(fontSize: 12, color: fg, height: 1.35),
                children: [
                  TextSpan(
                    text: passed ? 'Passed' : 'Failed',
                    style: const TextStyle(fontWeight: FontWeight.w700),
                  ),
                  TextSpan(text: ' · ${parts.join(' · ')}'),
                ],
              ),
            ),
          ),
          if (!passed && onConfigure != null) ...[
            const SizedBox(width: 8),
            TextButton(
              style: TextButton.styleFrom(
                foregroundColor: fg,
                padding:
                    const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
                minimumSize: const Size(
                  AppThemeTokens.minTouchTarget,
                  AppThemeTokens.minTouchTarget,
                ),
                tapTargetSize: MaterialTapTargetSize.padded,
              ),
              onPressed: onConfigure,
              child: Text(
                configureLabel,
                style:
                    const TextStyle(fontSize: 12, fontWeight: FontWeight.w700),
              ),
            ),
          ],
        ],
      ),
    );
  }
}

/// Option descriptor for [StitchSegmentedControl].
class StitchSegmentedOption {
  final Key? key;
  final String label;
  final bool selected;
  final VoidCallback onTap;

  const StitchSegmentedOption({
    this.key,
    required this.label,
    required this.selected,
    required this.onTap,
  });
}

/// Reusable segmented switcher guaranteeing at least 44dp touch targets per segment.
class StitchSegmentedControl extends StatelessWidget {
  final Key? containerKey;
  final List<StitchSegmentedOption> options;
  final bool expandSegments;
  final EdgeInsetsGeometry? margin;
  final EdgeInsetsGeometry padding;
  final EdgeInsetsGeometry segmentPadding;
  final Color? backgroundColor;
  final Color? borderColor;
  final Color? selectedBackgroundColor;
  final Color? selectedBorderColor;
  final Color? selectedForegroundColor;
  final Color? unselectedForegroundColor;
  final FontWeight selectedFontWeight;
  final FontWeight unselectedFontWeight;

  const StitchSegmentedControl({
    super.key,
    this.containerKey,
    required this.options,
    this.expandSegments = true,
    this.margin,
    this.padding = const EdgeInsets.all(3),
    this.segmentPadding = const EdgeInsets.symmetric(horizontal: 10),
    this.backgroundColor,
    this.borderColor,
    this.selectedBackgroundColor,
    this.selectedBorderColor,
    this.selectedForegroundColor,
    this.unselectedForegroundColor,
    this.selectedFontWeight = FontWeight.w700,
    this.unselectedFontWeight = FontWeight.w500,
  });

  @override
  Widget build(BuildContext context) {
    final palette = MissionControlTheme.paletteOf(context);
    final bg = backgroundColor ?? palette.surfaceCard;
    final border = borderColor ?? palette.borderHairline;
    final activeBg = selectedBackgroundColor ?? palette.primarySoft;
    final activeBorder = selectedBorderColor ?? palette.primary;
    final activeFg = selectedForegroundColor ?? palette.onPrimarySoft;
    final inactiveFg = unselectedForegroundColor ?? palette.textSecondary;

    Widget buildSegment(StitchSegmentedOption option) {
      final segment = Material(
        color: Colors.transparent,
        child: InkWell(
          key: option.key,
          borderRadius: BorderRadius.circular(AppThemeTokens.radiusMd),
          onTap: option.onTap,
          child: ConstrainedBox(
            constraints: const BoxConstraints(
              minWidth: AppThemeTokens.minTouchTarget,
              minHeight: AppThemeTokens.minTouchTarget,
            ),
            child: Container(
              alignment: Alignment.center,
              padding: segmentPadding,
              decoration: BoxDecoration(
                color: option.selected ? activeBg : Colors.transparent,
                borderRadius: BorderRadius.circular(AppThemeTokens.radiusMd),
                border: Border.all(
                  color: option.selected ? activeBorder : Colors.transparent,
                ),
              ),
              child: Text(
                option.label,
                textAlign: TextAlign.center,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: TextStyle(
                  fontSize: AppThemeTokens.fontSizeXs,
                  fontWeight: option.selected
                      ? selectedFontWeight
                      : unselectedFontWeight,
                  color: option.selected ? activeFg : inactiveFg,
                ),
              ),
            ),
          ),
        ),
      );
      return expandSegments ? Expanded(child: segment) : segment;
    }

    return Container(
      key: containerKey,
      margin: margin,
      padding: padding,
      decoration: BoxDecoration(
        color: bg,
        borderRadius: BorderRadius.circular(AppThemeTokens.radiusLg),
        border: Border.all(color: border),
      ),
      child: Row(
        mainAxisSize: expandSegments ? MainAxisSize.max : MainAxisSize.min,
        children: [
          for (final option in options) buildSegment(option),
        ],
      ),
    );
  }
}

/// Reusable tappable row wrapper guaranteeing at least 44dp vertical touch target.
class StitchTappableRow extends StatelessWidget {
  final VoidCallback? onTap;
  final Widget child;
  final EdgeInsetsGeometry padding;
  final BorderRadius? borderRadius;
  final double minHeight;

  const StitchTappableRow({
    super.key,
    required this.onTap,
    required this.child,
    this.padding = const EdgeInsets.symmetric(horizontal: 6, vertical: 8),
    this.borderRadius,
    this.minHeight = AppThemeTokens.minTouchTarget,
  });

  @override
  Widget build(BuildContext context) {
    final resolvedRadius =
        borderRadius ?? BorderRadius.circular(AppThemeTokens.radiusMd);
    return Material(
      color: Colors.transparent,
      child: InkWell(
        borderRadius: resolvedRadius,
        onTap: onTap,
        child: ConstrainedBox(
          constraints: BoxConstraints(minHeight: minHeight),
          child: Padding(
            padding: padding,
            child: Align(
              alignment: Alignment.centerLeft,
              child: child,
            ),
          ),
        ),
      ),
    );
  }
}
