// client/lib/widgets/monitoring_setup_sheet.dart
// Docked, collapsible inline setup sheet rendered on MapScreen when zero facilities are monitored.

// ignore: deprecated_member_use
import 'package:flutter/material.dart';
import '../design_tokens.g.dart';
import '../models/monitoring_readiness.dart';
import '../theme.dart';

class MonitoringSetupSheet extends StatelessWidget {
  final MonitoringReadiness readiness;
  final bool isCollapsed;
  final bool isSyncing;
  final VoidCallback onToggleCollapsed;
  final VoidCallback onAddLocation;
  final VoidCallback onSyncCatalog;
  final VoidCallback onSignInWithGoogle;

  const MonitoringSetupSheet({
    super.key,
    required this.readiness,
    required this.isCollapsed,
    required this.isSyncing,
    required this.onToggleCollapsed,
    required this.onAddLocation,
    required this.onSyncCatalog,
    required this.onSignInWithGoogle,
  });

  bool get _isUnauthenticated =>
      readiness == MonitoringReadiness.unauthenticatedEmpty;

  @override
  Widget build(BuildContext context) {
    final palette = MissionControlTheme.paletteOf(context);
    final isDark = Theme.of(context).brightness == Brightness.dark;
    final surfaceColor =
        palette.surface.withValues(alpha: isDark ? 0.94 : 0.97);
    final borderColor = palette.borderStrong.withValues(alpha: 0.75);

    if (isCollapsed) {
      return _buildCollapsedBar(context, palette, surfaceColor, borderColor);
    }
    return _buildExpandedCard(context, palette, surfaceColor, borderColor);
  }

  Widget _buildCollapsedBar(
    BuildContext context,
    MissionControlPalette palette,
    Color surfaceColor,
    Color borderColor,
  ) {
    return Material(
      key: const Key('monitoring_setup_sheet_collapsed'),
      color: Colors.transparent,
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
        decoration: BoxDecoration(
          color: surfaceColor,
          borderRadius: BorderRadius.circular(AppThemeTokens.radiusXl),
          border: Border.all(
            color: MissionControlTheme.alertAmber.withValues(alpha: 0.55),
          ),
          boxShadow: [
            BoxShadow(
              color: AppThemeTokens.bgDark.withValues(alpha: 0.35),
              blurRadius: 16,
              offset: const Offset(0, 6),
            ),
          ],
        ),
        child: Row(
          children: [
            Container(
              width: 28,
              height: 28,
              decoration: BoxDecoration(
                color: MissionControlTheme.alertAmber.withValues(alpha: 0.15),
                borderRadius: BorderRadius.circular(AppThemeTokens.radiusMd),
                border: Border.all(
                  color: MissionControlTheme.alertAmber.withValues(alpha: 0.45),
                ),
              ),
              child: const Icon(
                Icons.pause_circle_outline,
                size: 16,
                color: MissionControlTheme.alertAmber,
              ),
            ),
            const SizedBox(width: 10),
            Expanded(
              child: InkWell(
                onTap: onToggleCollapsed,
                borderRadius: BorderRadius.circular(AppThemeTokens.radiusSm),
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      'Monitoring Paused',
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: TextStyle(
                        fontSize: 13,
                        fontWeight: FontWeight.w600,
                        color: palette.textPrimary,
                      ),
                    ),
                    Text(
                      _isUnauthenticated
                          ? 'Sign in to load monitored sites'
                          : 'Add a location or sync catalog',
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: TextStyle(
                        fontSize: AppThemeTokens.fontSizeXs,
                        color: palette.textSecondary,
                      ),
                    ),
                  ],
                ),
              ),
            ),
            const SizedBox(width: 8),
            ElevatedButton(
              key: Key(_isUnauthenticated
                  ? 'setup_sheet_sign_in_button'
                  : 'setup_sheet_add_location_button'),
              style: ElevatedButton.styleFrom(
                backgroundColor: _isUnauthenticated
                    ? AppThemeTokens.textWhite
                    : palette.primary,
                foregroundColor: _isUnauthenticated
                    ? AppThemeTokens.bgDark
                    : AppThemeTokens.textWhite,
                visualDensity: VisualDensity.compact,
                padding:
                    const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
                minimumSize: const Size(0, 34),
                shape: RoundedRectangleBorder(
                  borderRadius: BorderRadius.circular(AppThemeTokens.radiusMd),
                ),
              ),
              onPressed:
                  _isUnauthenticated ? onSignInWithGoogle : onAddLocation,
              child: Text(
                _isUnauthenticated ? 'Sign In' : 'Add Location',
                style: const TextStyle(
                  fontSize: 12,
                  fontWeight: FontWeight.w600,
                ),
              ),
            ),
            const SizedBox(width: 4),
            IconButton(
              key: const Key('setup_sheet_toggle_button'),
              tooltip: 'Expand setup sheet',
              onPressed: onToggleCollapsed,
              padding: EdgeInsets.zero,
              constraints: const BoxConstraints(minWidth: 32, minHeight: 32),
              icon: Icon(
                Icons.expand_less,
                size: 20,
                color: palette.textSecondary,
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildExpandedCard(
    BuildContext context,
    MissionControlPalette palette,
    Color surfaceColor,
    Color borderColor,
  ) {
    return Material(
      key: const Key('monitoring_setup_sheet_expanded'),
      color: Colors.transparent,
      child: Container(
        width: double.infinity,
        padding: const EdgeInsets.fromLTRB(16, 10, 16, 16),
        decoration: BoxDecoration(
          color: surfaceColor,
          borderRadius: BorderRadius.circular(AppThemeTokens.radiusXl),
          border: Border.all(color: borderColor),
          boxShadow: [
            BoxShadow(
              color: AppThemeTokens.bgDark.withValues(alpha: 0.4),
              blurRadius: 20,
              offset: const Offset(0, 8),
            ),
          ],
        ),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            // Top drag handle (tappable to collapse)
            GestureDetector(
              behavior: HitTestBehavior.opaque,
              onTap: onToggleCollapsed,
              child: Padding(
                padding: const EdgeInsets.only(bottom: 10),
                child: Center(
                  child: Container(
                    width: 40,
                    height: 4,
                    decoration: BoxDecoration(
                      color: palette.borderStrong.withValues(alpha: 0.85),
                      borderRadius: BorderRadius.circular(
                        AppThemeTokens.radiusPill,
                      ),
                    ),
                  ),
                ),
              ),
            ),

            // Header Row with Amber Accent Icon + Collapse Toggle
            Row(
              children: [
                Container(
                  width: 32,
                  height: 32,
                  decoration: BoxDecoration(
                    color:
                        MissionControlTheme.alertAmber.withValues(alpha: 0.15),
                    borderRadius:
                        BorderRadius.circular(AppThemeTokens.radiusMd),
                    border: Border.all(
                      color: MissionControlTheme.alertAmber
                          .withValues(alpha: 0.45),
                    ),
                  ),
                  child: const Icon(
                    Icons.pause_circle_outline,
                    size: 18,
                    color: MissionControlTheme.alertAmber,
                  ),
                ),
                const SizedBox(width: 10),
                Expanded(
                  child: Text(
                    'Monitoring Paused',
                    style: TextStyle(
                      fontSize: 18,
                      fontWeight: FontWeight.w600,
                      color: palette.textPrimary,
                      letterSpacing: -0.2,
                    ),
                  ),
                ),
                IconButton(
                  key: const Key('setup_sheet_toggle_button'),
                  tooltip: 'Collapse setup sheet',
                  onPressed: onToggleCollapsed,
                  padding: EdgeInsets.zero,
                  constraints:
                      const BoxConstraints(minWidth: 32, minHeight: 32),
                  icon: Icon(
                    Icons.expand_more,
                    size: 20,
                    color: palette.textSecondary,
                  ),
                ),
              ],
            ),
            const SizedBox(height: 6),

            // Muted Explanation
            Text(
              _isUnauthenticated
                  ? 'Sign in with Google or sync your catalog to activate live weather, seismic, and fire alerts.'
                  : 'Add a facility or sync your catalog to activate live weather, seismic, and fire alerts.',
              style: TextStyle(
                fontSize: 13.5,
                height: 1.4,
                color: palette.textSecondary,
              ),
            ),
            const SizedBox(height: 16),

            // Primary Action
            if (_isUnauthenticated)
              SizedBox(
                width: double.infinity,
                child: ElevatedButton.icon(
                  key: const Key('setup_sheet_sign_in_button'),
                  style: ElevatedButton.styleFrom(
                    backgroundColor: AppThemeTokens.textWhite,
                    foregroundColor: AppThemeTokens.bgDark,
                    minimumSize: const Size.fromHeight(44),
                    padding: const EdgeInsets.symmetric(
                        horizontal: 16, vertical: 10),
                    shape: RoundedRectangleBorder(
                      borderRadius:
                          BorderRadius.circular(AppThemeTokens.radiusMd),
                    ),
                  ),
                  icon: const Icon(Icons.login, size: 19),
                  label: const Text(
                    'Sign In with Google',
                    style: TextStyle(
                      fontSize: 14,
                      fontWeight: FontWeight.w600,
                    ),
                  ),
                  onPressed: onSignInWithGoogle,
                ),
              )
            else
              SizedBox(
                width: double.infinity,
                child: ElevatedButton.icon(
                  key: const Key('setup_sheet_add_location_button'),
                  style: ElevatedButton.styleFrom(
                    backgroundColor: palette.primary,
                    foregroundColor: AppThemeTokens.textWhite,
                    minimumSize: const Size.fromHeight(44),
                    padding: const EdgeInsets.symmetric(
                        horizontal: 16, vertical: 10),
                    shape: RoundedRectangleBorder(
                      borderRadius:
                          BorderRadius.circular(AppThemeTokens.radiusMd),
                    ),
                  ),
                  icon: const Icon(Icons.add_location_alt_outlined, size: 19),
                  label: const Text(
                    'Add Location',
                    style: TextStyle(
                      fontSize: 14,
                      fontWeight: FontWeight.w600,
                    ),
                  ),
                  onPressed: onAddLocation,
                ),
              ),

            const SizedBox(height: 8),

            // Secondary Action
            SizedBox(
              width: double.infinity,
              child: OutlinedButton.icon(
                key: const Key('setup_sheet_sync_catalog_button'),
                style: OutlinedButton.styleFrom(
                  backgroundColor:
                      palette.surfaceElevated.withValues(alpha: 0.7),
                  foregroundColor: palette.textPrimary,
                  side: BorderSide(
                    color: palette.borderStrong.withValues(alpha: 0.8),
                  ),
                  minimumSize: const Size.fromHeight(44),
                  padding:
                      const EdgeInsets.symmetric(horizontal: 16, vertical: 10),
                  shape: RoundedRectangleBorder(
                    borderRadius:
                        BorderRadius.circular(AppThemeTokens.radiusMd),
                  ),
                ),
                icon: isSyncing
                    ? SizedBox(
                        width: 16,
                        height: 16,
                        child: CircularProgressIndicator(
                          strokeWidth: 2,
                          color: palette.textPrimary,
                        ),
                      )
                    : const Icon(Icons.sync, size: 18),
                label: Text(
                  isSyncing ? 'Syncing Catalog...' : 'Sync Catalog Now',
                  style: const TextStyle(
                    fontSize: 14,
                    fontWeight: FontWeight.w600,
                  ),
                ),
                onPressed: isSyncing ? null : onSyncCatalog,
              ),
            ),
          ],
        ),
      ),
    );
  }
}
