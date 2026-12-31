// client/lib/widgets/farwarn_app_bar.dart
// Shared FarWarn top-level AppBar with bundled crimson shield mark, neutral
// sentence-case title (18px bold), 1px bottom hairline border, and trailing actions.

import 'package:material_ui/material_ui.dart';

import '../design_tokens.g.dart';
import '../theme.dart';

/// Communicates to descendant [FarWarnAppBar] instances whether a wide-layout
/// [NavigationRail] is already rendering the FarWarn brand mark so the shield
/// is not duplicated awkwardly on tablet and desktop layouts.
class FarWarnBrandScope extends InheritedWidget {
  final bool railShowsBrandMark;

  const FarWarnBrandScope({
    super.key,
    required this.railShowsBrandMark,
    required super.child,
  });

  static bool railShowsBrandMarkOf(BuildContext context) {
    final scope =
        context.dependOnInheritedWidgetOfExactType<FarWarnBrandScope>();
    return scope?.railShowsBrandMark ?? false;
  }

  @override
  bool updateShouldNotify(FarWarnBrandScope oldWidget) =>
      railShowsBrandMark != oldWidget.railShowsBrandMark;
}

/// Standardized top-level AppBar used across all primary FarWarn Flutter tabs.
class FarWarnAppBar extends StatelessWidget implements PreferredSizeWidget {
  static const String brandMarkAsset = 'assets/images/logo_mark.png';

  final String title;
  final List<Widget>? actions;
  final Widget? titleTrailing;
  final bool? showBrandMark;
  final double? titleSpacing;
  final bool automaticallyImplyLeading;

  const FarWarnAppBar({
    super.key,
    required this.title,
    this.actions,
    this.titleTrailing,
    this.showBrandMark,
    this.titleSpacing,
    this.automaticallyImplyLeading = true,
  });

  @override
  Size get preferredSize => const Size.fromHeight(kToolbarHeight);

  @override
  Widget build(BuildContext context) {
    final palette = context.palette;
    final displayBrandMark =
        showBrandMark ?? !FarWarnBrandScope.railShowsBrandMarkOf(context);

    return AppBar(
      backgroundColor: palette.surface,
      foregroundColor: palette.textPrimary,
      elevation: AppThemeTokens.elevationNone,
      scrolledUnderElevation: AppThemeTokens.elevationNone,
      centerTitle: false,
      automaticallyImplyLeading: automaticallyImplyLeading,
      titleSpacing: titleSpacing,
      shape: Border(
        bottom: BorderSide(
          color: palette.borderHairline,
          width: 1,
        ),
      ),
      title: Row(
        children: [
          if (displayBrandMark) ...[
            Image.asset(
              brandMarkAsset,
              key: const Key('farwarn_appbar_brand_mark'),
              width: 24,
              height: 26,
              fit: BoxFit.contain,
              semanticLabel: 'FarWarn',
            ),
            const SizedBox(width: 10),
          ],
          Flexible(
            child: Text(
              title,
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: TextStyle(
                fontSize: AppThemeTokens.fontSizeXl,
                fontWeight: FontWeight.w700,
                color: palette.textPrimary,
                letterSpacing: 0,
              ),
            ),
          ),
          if (titleTrailing != null) ...[
            const SizedBox(width: 8),
            Flexible(
              child: Align(
                alignment: Alignment.centerLeft,
                child: FittedBox(
                  fit: BoxFit.scaleDown,
                  alignment: Alignment.centerLeft,
                  child: titleTrailing!,
                ),
              ),
            ),
          ],
        ],
      ),
      actions: actions,
    );
  }
}
