// client/lib/widgets/sync_status_banner.dart
// Reusable alert sync status banner and profile sync failure snackbar helper.

import 'package:material_ui/material_ui.dart';
import '../models/alert_fetch_result.dart';
import '../screens/settings_screen.dart';
import '../design_tokens.g.dart';
import '../theme.dart';

/// Persistent banner displayed when alert telemetry is degraded (upstream feeds
/// unreachable), stale (cached fallback), or unavailable (sync failed / auth error).
class AlertSyncStatusBanner extends StatefulWidget {
  final AlertFetchResult result;
  final VoidCallback onRetry;
  final VoidCallback? onOpenSettings;
  final EdgeInsetsGeometry margin;
  final bool initiallyExpanded;

  const AlertSyncStatusBanner({
    super.key,
    required this.result,
    required this.onRetry,
    this.onOpenSettings,
    this.margin = const EdgeInsets.fromLTRB(12, 8, 12, 4),
    this.initiallyExpanded = false,
  });

  @override
  State<AlertSyncStatusBanner> createState() => _AlertSyncStatusBannerState();
}

class _AlertSyncStatusBannerState extends State<AlertSyncStatusBanner> {
  late bool _detailsExpanded;

  @override
  void initState() {
    super.initState();
    _detailsExpanded = widget.initiallyExpanded;
  }

  void _handleOpenSettings(BuildContext context) {
    if (widget.onOpenSettings != null) {
      widget.onOpenSettings!();
    } else {
      Navigator.push(
        context,
        MaterialPageRoute(builder: (_) => const SettingsScreen()),
      );
    }
  }

  Widget _buildDegradedFeedBanner(
      BuildContext context, FeedStatusSnapshot snapshot) {
    final palette = MissionControlTheme.paletteOf(context);
    final degraded = snapshot.degradedFeeds;
    final total = snapshot.totalFeeds;
    final surface = MissionControlTonalSurface.of(
      MissionControlTonalTone.medium,
      palette,
    );

    final String title = total > 0
        ? 'Coverage Degraded — ${degraded.length} of $total Feed${total == 1 ? '' : 's'} Unreachable'
        : 'Coverage Degraded — ${degraded.length} Feed${degraded.length == 1 ? '' : 's'} Unreachable';

    return Container(
      key: const Key('degraded_feed_banner'),
      margin: widget.margin,
      padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
      decoration: BoxDecoration(
        color: surface.background,
        borderRadius: BorderRadius.circular(AppThemeTokens.radiusLg),
        border: Border.all(color: surface.border.withValues(alpha: 0.85)),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        mainAxisSize: MainAxisSize.min,
        children: [
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Padding(
                padding: const EdgeInsets.only(top: 1),
                child: Icon(Icons.warning_amber_rounded,
                    color: surface.foreground, size: 20),
              ),
              const SizedBox(width: 10),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      title,
                      style: TextStyle(
                        color: surface.foreground,
                        fontWeight: FontWeight.bold,
                        fontSize: 13.5,
                        height: 1.25,
                      ),
                    ),
                    const SizedBox(height: 3),
                    Text(
                      'Some upstream hazard feeds are offline. Live all-clear status cannot be verified.',
                      style: TextStyle(
                        color: palette.textSecondary,
                        fontSize: 12,
                        height: 1.3,
                      ),
                    ),
                    if (!_detailsExpanded &&
                        snapshot.compactOutageSummary.isNotEmpty) ...[
                      const SizedBox(height: 5),
                      Text(
                        'Affected: ${snapshot.compactOutageSummary}',
                        style: TextStyle(
                          color: palette.textPrimary,
                          fontSize: AppThemeTokens.fontSizeXs,
                          fontWeight: FontWeight.w500,
                        ),
                      ),
                    ],
                  ],
                ),
              ),
            ],
          ),
          if (_detailsExpanded) ...[
            const SizedBox(height: 10),
            Divider(
              height: 1,
              color: palette.borderStrong.withValues(alpha: 0.9),
            ),
            const SizedBox(height: 8),
            ...degraded.map((feed) {
              final bool isStale = feed.isStaleOutage;
              final feedSurface = MissionControlTonalSurface.of(
                isStale
                    ? MissionControlTonalTone.extreme
                    : MissionControlTonalTone.medium,
                palette,
              );
              return Padding(
                padding: const EdgeInsets.symmetric(vertical: 3),
                child: Row(
                  children: [
                    Container(
                      width: 7,
                      height: 7,
                      decoration: BoxDecoration(
                        color: feedSurface.border,
                        shape: BoxShape.circle,
                      ),
                    ),
                    const SizedBox(width: 8),
                    Expanded(
                      child: Text(
                        '${feed.displayName} — Unreachable ${feed.unreachableMins}m',
                        style: TextStyle(
                          color: palette.textPrimary,
                          fontSize: 12,
                        ),
                      ),
                    ),
                    const SizedBox(width: 8),
                    Container(
                      padding: const EdgeInsets.symmetric(
                          horizontal: 6, vertical: 2),
                      decoration: BoxDecoration(
                        color: feedSurface.background,
                        borderRadius:
                            BorderRadius.circular(AppThemeTokens.radiusSm),
                        border: Border.all(
                          color: feedSurface.border.withValues(alpha: 0.45),
                        ),
                      ),
                      child: Text(
                        feed.badgeLabel,
                        style: TextStyle(
                          color: feedSurface.foreground,
                          fontSize: AppThemeTokens.fontSizeXs,
                          fontWeight: FontWeight.bold,
                          letterSpacing: 0.4,
                        ),
                      ),
                    ),
                  ],
                ),
              );
            }),
          ],
          const SizedBox(height: 8),
          Row(
            mainAxisAlignment: MainAxisAlignment.end,
            children: [
              TextButton(
                key: const Key('degraded_feed_toggle_details'),
                onPressed: () =>
                    setState(() => _detailsExpanded = !_detailsExpanded),
                style: TextButton.styleFrom(
                  foregroundColor: palette.textSecondary,
                  visualDensity: VisualDensity.compact,
                  padding:
                      const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                ),
                child: Text(
                  _detailsExpanded ? 'Hide Details' : 'Show Details',
                  style: const TextStyle(
                      fontSize: 12, fontWeight: FontWeight.w600),
                ),
              ),
              const SizedBox(width: 6),
              OutlinedButton.icon(
                onPressed: widget.onRetry,
                icon: const Icon(Icons.refresh, size: 15),
                label: const Text('Retry'),
                style: OutlinedButton.styleFrom(
                  foregroundColor: surface.foreground,
                  side:
                      BorderSide(color: surface.border.withValues(alpha: 0.8)),
                  visualDensity: VisualDensity.compact,
                  padding:
                      const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                ),
              ),
            ],
          ),
        ],
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final result = widget.result;
    if (result.isLive) {
      if (result.hasDegradedFeeds && result.feedStatus != null) {
        return _buildDegradedFeedBanner(context, result.feedStatus!);
      }
      return const SizedBox.shrink();
    }

    final palette = MissionControlTheme.paletteOf(context);
    final bool isAuth = result.isAuthError;
    final bool isUnavailable = result.isUnavailable;
    final surface = MissionControlTonalSurface.of(
      (isAuth || isUnavailable)
          ? MissionControlTonalTone.extreme
          : MissionControlTonalTone.medium,
      palette,
    );

    final IconData icon = isAuth
        ? Icons.lock_outline
        : (isUnavailable ? Icons.error_outline : Icons.cloud_off);

    final String title = isAuth
        ? 'Authentication Required'
        : (isUnavailable
            ? 'Alert Sync Failed'
            : 'Offline — Showing Cached Alerts');

    final String message = result.errorMessage ??
        (isAuth
            ? 'Credentials expired or invalid. Update them in Settings.'
            : 'Unable to reach alert server.');

    final String? lastSyncedText = result.formattedLastSyncedAt;

    return Container(
      margin: widget.margin,
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
      decoration: BoxDecoration(
        color: surface.background,
        borderRadius: BorderRadius.circular(AppThemeTokens.radiusLg),
        border: Border.all(color: surface.border.withValues(alpha: 0.7)),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        mainAxisSize: MainAxisSize.min,
        children: [
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Icon(icon, color: surface.foreground, size: 18),
              const SizedBox(width: 8),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      title,
                      style: TextStyle(
                        color: surface.foreground,
                        fontWeight: FontWeight.bold,
                        fontSize: 13,
                      ),
                    ),
                    const SizedBox(height: 2),
                    Text(
                      message,
                      style: TextStyle(
                        color: palette.textPrimary,
                        fontSize: 12,
                      ),
                    ),
                    if (lastSyncedText != null) ...[
                      const SizedBox(height: 3),
                      Text(
                        'Last verified: $lastSyncedText',
                        style: TextStyle(
                          color: palette.textSecondary,
                          fontSize: AppThemeTokens.fontSizeXs,
                          fontWeight: FontWeight.w500,
                        ),
                      ),
                    ],
                  ],
                ),
              ),
            ],
          ),
          const SizedBox(height: 8),
          Row(
            mainAxisAlignment: MainAxisAlignment.end,
            children: [
              if (isAuth) ...[
                TextButton.icon(
                  onPressed: () => _handleOpenSettings(context),
                  icon: const Icon(Icons.settings, size: 15),
                  label: const Text('Settings'),
                  style: TextButton.styleFrom(
                    foregroundColor: palette.textPrimary,
                    visualDensity: VisualDensity.compact,
                    padding:
                        const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                  ),
                ),
                const SizedBox(width: 6),
              ],
              OutlinedButton.icon(
                onPressed: widget.onRetry,
                icon: const Icon(Icons.refresh, size: 15),
                label: const Text('Retry'),
                style: OutlinedButton.styleFrom(
                  foregroundColor: surface.foreground,
                  side:
                      BorderSide(color: surface.border.withValues(alpha: 0.7)),
                  visualDensity: VisualDensity.compact,
                  padding:
                      const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                ),
              ),
            ],
          ),
        ],
      ),
    );
  }
}

/// Shows a warning snackbar when an alert profile mutation was saved locally
/// but failed to sync to the backend, offering a Retry action.
void showProfileSyncFailureSnackBar(
  BuildContext context, {
  required Future<bool> Function() onRetry,
}) {
  if (!context.mounted) return;
  final palette = MissionControlTheme.paletteOf(context);
  final messenger = ScaffoldMessenger.of(context);
  messenger.hideCurrentSnackBar();
  messenger.showSnackBar(
    SnackBar(
      backgroundColor: palette.surfaceElevated,
      duration: const Duration(seconds: 6),
      behavior: SnackBarBehavior.floating,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(AppThemeTokens.radiusLg),
        side: BorderSide(color: palette.alertAmber),
      ),
      content: Row(
        children: [
          Icon(Icons.warning_amber_rounded,
              color: palette.alertAmber, size: 18),
          const SizedBox(width: 8),
          Expanded(
            child: Text(
              'Saved locally only — failed to sync with server.',
              style: TextStyle(color: palette.textPrimary, fontSize: 13),
            ),
          ),
        ],
      ),
      action: SnackBarAction(
        label: 'Retry',
        textColor: palette.alertAmber,
        onPressed: () async {
          final ok = await onRetry();
          if (!context.mounted) return;
          if (ok) {
            final m = ScaffoldMessenger.of(context);
            m.hideCurrentSnackBar();
            m.showSnackBar(
              const SnackBar(
                content: Text('Alert profile synced with server.'),
                duration: Duration(seconds: 3),
              ),
            );
          } else {
            showProfileSyncFailureSnackBar(context, onRetry: onRetry);
          }
        },
      ),
    ),
  );
}
