// ignore: deprecated_member_use
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:region_alerts_client/design_tokens.g.dart';
import 'package:region_alerts_client/models/alert_tier.dart';
import 'package:region_alerts_client/screens/map_screen.dart';
import 'package:region_alerts_client/services/theme_controller.dart';
import 'package:region_alerts_client/theme.dart';
import 'package:region_alerts_client/utils/notification_formatter.dart';
import 'package:shared_preferences/shared_preferences.dart';

void main() {
  group('MissionControlTheme & AppThemeTokens parity', () {
    test('MissionControlTheme colors delegate to generated AppThemeTokens', () {
      expect(MissionControlTheme.bgDark, AppThemeTokens.bgDark);
      expect(MissionControlTheme.surfaceDark, AppThemeTokens.surfaceDark);
      expect(MissionControlTheme.surfaceCard, AppThemeTokens.surfaceCard);
      expect(MissionControlTheme.borderDark, AppThemeTokens.borderDark);
      expect(MissionControlTheme.accentBlue, AppThemeTokens.accentBlue);
      expect(MissionControlTheme.alertRed, AppThemeTokens.alertRed);
      expect(MissionControlTheme.alertOrange, AppThemeTokens.alertOrange);
      expect(MissionControlTheme.alertAmber, AppThemeTokens.alertAmber);
      expect(MissionControlTheme.alertYellow, AppThemeTokens.alertYellow);
      expect(MissionControlTheme.safeGreen, AppThemeTokens.safeGreen);
      expect(MissionControlTheme.textMain, AppThemeTokens.textMain);
      expect(MissionControlTheme.textMuted, AppThemeTokens.textMuted);
      expect(MissionControlTheme.textDim, AppThemeTokens.textDim);
    });

    test('darkTheme wires darkTextTheme with readable >= 12px typography scale',
        () {
      final theme = MissionControlTheme.darkTheme;
      final textTheme = theme.textTheme;

      final styles = <TextStyle?>[
        textTheme.headlineMedium,
        textTheme.headlineSmall,
        textTheme.titleLarge,
        textTheme.titleMedium,
        textTheme.titleSmall,
        textTheme.bodyLarge,
        textTheme.bodyMedium,
        textTheme.bodySmall,
        textTheme.labelLarge,
        textTheme.labelMedium,
        textTheme.labelSmall,
      ];

      for (final style in styles) {
        expect(style, isNotNull);
        expect(style!.fontSize, isNotNull);
        expect(style.fontSize!, greaterThanOrEqualTo(12.0));
      }

      expect(textTheme.bodySmall?.color, AppThemeTokens.textDim);
      expect(textTheme.labelSmall?.color, AppThemeTokens.textDim);
      expect(theme.scaffoldBackgroundColor, AppThemeTokens.bgDark);
      expect(theme.colorScheme.surface, AppThemeTokens.surfaceDark);
      expect(theme.colorScheme.primary, AppThemeTokens.accentBlue);
    });

    test(
        'Stitch semantic tokens, urgency soft pairs, and monospace tabular style are configured',
        () {
      expect(MissionControlTheme.canvas, AppThemeTokens.bgDark);
      expect(MissionControlTheme.surface, AppThemeTokens.surfaceDark);
      expect(
          MissionControlTheme.surfaceCardStitch, AppThemeTokens.bgSurfaceCard);
      expect(MissionControlTheme.surfaceElevated, AppThemeTokens.surfaceCard);
      expect(MissionControlTheme.shadeBg, AppThemeTokens.bgShade);
      expect(MissionControlTheme.shadeCard, AppThemeTokens.bgShadeCard);
      expect(
          MissionControlTheme.borderHairline, AppThemeTokens.bgBorderHairline);
      expect(MissionControlTheme.borderStrong, AppThemeTokens.borderDark);

      expect(MissionControlTheme.textPrimary, AppThemeTokens.textMain);
      expect(MissionControlTheme.textSecondary, AppThemeTokens.textMuted);
      expect(MissionControlTheme.textSubtle, AppThemeTokens.textDim);

      expect(MissionControlTheme.primary, AppThemeTokens.accentBlue);
      expect(MissionControlTheme.primarySoft, AppThemeTokens.accentBlueSoft);
      expect(
          MissionControlTheme.onPrimarySoft, AppThemeTokens.accentBlueSoftFg);
      expect(MissionControlTheme.healthy, AppThemeTokens.accentHealthy);
      expect(MissionControlTheme.healthySoft, AppThemeTokens.accentHealthySoft);
      expect(MissionControlTheme.onHealthySoft,
          AppThemeTokens.accentHealthySoftFg);

      expect(MissionControlTheme.urgencyExtreme, AppThemeTokens.alertRed);
      expect(MissionControlTheme.urgencyExtremeSoft,
          AppThemeTokens.urgencyExtremeSoft);
      expect(MissionControlTheme.onUrgencyExtremeSoft,
          AppThemeTokens.urgencyExtremeSoftFg);
      expect(MissionControlTheme.urgencyHigh, AppThemeTokens.urgencyHigh);
      expect(
          MissionControlTheme.urgencyHighSoft, AppThemeTokens.urgencyHighSoft);
      expect(MissionControlTheme.onUrgencyHighSoft,
          AppThemeTokens.urgencyHighSoftFg);
      expect(MissionControlTheme.urgencyMedium, AppThemeTokens.alertYellow);
      expect(MissionControlTheme.urgencyMediumSoft,
          AppThemeTokens.urgencyMediumSoft);
      expect(MissionControlTheme.onUrgencyMediumSoft,
          AppThemeTokens.urgencyMediumSoftFg);
      expect(MissionControlTheme.urgencyLow, AppThemeTokens.accentBlue);
      expect(MissionControlTheme.urgencyLowSoft, AppThemeTokens.urgencyLowSoft);
      expect(MissionControlTheme.onUrgencyLowSoft,
          AppThemeTokens.urgencyLowSoftFg);
      expect(MissionControlTheme.urgencySubtle, AppThemeTokens.urgencySubtle);
      expect(MissionControlTheme.urgencySubtleSoft,
          AppThemeTokens.urgencySubtleSoft);
      expect(MissionControlTheme.onUrgencySubtleSoft,
          AppThemeTokens.urgencySubtleSoftFg);
      expect(MissionControlTheme.urgencyOff, AppThemeTokens.urgencyOff);
      expect(
          MissionControlTheme.urgencyOffSoft, AppThemeTokens.urgencySubtleSoft);
      expect(MissionControlTheme.onUrgencyOffSoft, AppThemeTokens.textMuted);

      expect(MissionControlTheme.tierColor(AlertTierKey.critical),
          AppThemeTokens.alertRed);
      expect(MissionControlTheme.tierColor(AlertTierKey.urgent),
          AppThemeTokens.urgencyHigh);
      expect(MissionControlTheme.tierColor(AlertTierKey.standard),
          AppThemeTokens.alertYellow);
      expect(MissionControlTheme.tierColor(AlertTierKey.subtle),
          AppThemeTokens.urgencySubtle);
      expect(MissionControlTheme.tierColor(AlertTierKey.off),
          AppThemeTokens.urgencyOff);

      expect(MissionControlTheme.tierSoftBg(AlertTierKey.critical),
          MissionControlTheme.urgencyExtremeSoft);
      expect(MissionControlTheme.tierSoftFg(AlertTierKey.critical),
          MissionControlTheme.onUrgencyExtremeSoft);
      expect(MissionControlTheme.severityUrgencyColor('Extreme'),
          MissionControlTheme.urgencyExtreme);
      expect(MissionControlTheme.severitySoftBg('Severe'),
          MissionControlTheme.urgencyHighSoft);
      expect(MissionControlTheme.severitySoftFg('Moderate'),
          MissionControlTheme.onUrgencyMediumSoft);

      expect(AppThemeTokens.fontFamily, 'Inter');
      final mono = MissionControlTheme.monoStyle(fontSize: 12);
      expect(mono.fontFamily, 'JetBrains Mono');
      expect(mono.fontFeatures, contains(const FontFeature.tabularFigures()));
    });

    test(
        'resolveLevelAccentColor delegates all alert levels and all-clear states to AppThemeTokens',
        () {
      expect(resolveLevelAccentColor(AlertTierKey.critical, 'all-clear'),
          AppThemeTokens.accentHealthy);
      expect(resolveLevelAccentColor(AlertTierKey.urgent, 'all_clear'),
          AppThemeTokens.accentHealthy);
      expect(resolveLevelAccentColor(AlertTierKey.standard, 'ended'),
          AppThemeTokens.accentHealthy);
      expect(resolveLevelAccentColor(AlertTierKey.critical, 'new'),
          AppThemeTokens.alertRed);
      expect(resolveLevelAccentColor(AlertTierKey.urgent, 'new'),
          AppThemeTokens.urgencyHigh);
      expect(resolveLevelAccentColor(AlertTierKey.standard, 'new'),
          AppThemeTokens.alertYellow);
      expect(resolveLevelAccentColor(AlertTierKey.subtle, 'new'),
          AppThemeTokens.urgencySubtle);
      expect(resolveLevelAccentColor(AlertTierKey.off, 'new'),
          AppThemeTokens.urgencyOff);
    });

    test(
        'AppThemeTokens exposes complete radii, elevation, and z-index layer scales',
        () {
      expect(AppThemeTokens.radiusXs, 3.0);
      expect(AppThemeTokens.radiusSm, 4.0);
      expect(AppThemeTokens.radiusMd, 6.0);
      expect(AppThemeTokens.radiusLg, 8.0);
      expect(AppThemeTokens.radiusXl, 12.0);
      expect(AppThemeTokens.radiusXxl, 16.0);
      expect(AppThemeTokens.radiusPill, 9999.0);

      expect(AppThemeTokens.elevationNone, 0.0);
      expect(AppThemeTokens.elevationSm, 2.0);
      expect(AppThemeTokens.elevationMd, 4.0);
      expect(AppThemeTokens.elevationLg, 8.0);
      expect(AppThemeTokens.elevationXl, 16.0);

      expect(AppThemeTokens.zBase, 1);
      expect(AppThemeTokens.zHeader, 40);
      expect(AppThemeTokens.zMapControl, 1000);
      expect(AppThemeTokens.zModal, 9998);
      expect(AppThemeTokens.zCritical, 10050);
    });

    test(
        'lightTheme uses Daylight Field light tokens and MissionControlPalette.light extension',
        () {
      final light = MissionControlTheme.lightTheme;
      final dark = MissionControlTheme.darkTheme;

      expect(light.brightness, Brightness.light);
      expect(light.scaffoldBackgroundColor, AppThemeLightTokens.bgDark);
      expect(light.colorScheme.surface, AppThemeLightTokens.surfaceDark);
      expect(light.colorScheme.primary, AppThemeLightTokens.accentBlue);
      expect(light.textTheme.bodySmall?.color, AppThemeLightTokens.textDim);

      final lightPalette = light.extension<MissionControlPalette>();
      final darkPalette = dark.extension<MissionControlPalette>();
      expect(lightPalette, isNotNull);
      expect(darkPalette, isNotNull);
      expect(lightPalette!.canvas, AppThemeLightTokens.bgDark);
      expect(lightPalette.textPrimary, AppThemeLightTokens.textMain);
      expect(lightPalette.alertAmber, AppThemeLightTokens.alertAmber);
      expect(lightPalette.safeGreen, AppThemeLightTokens.safeGreen);
      expect(darkPalette!.canvas, AppThemeTokens.bgDark);
      expect(darkPalette.textPrimary, AppThemeTokens.textMain);
      expect(darkPalette.alertAmber, AppThemeTokens.alertAmber);
      expect(darkPalette.safeGreen, AppThemeTokens.safeGreen);

      final copied = lightPalette.copyWith(
        alertAmber: AppThemeTokens.alertAmber,
        safeGreen: AppThemeTokens.safeGreen,
      );
      expect(copied.alertAmber, AppThemeTokens.alertAmber);
      expect(copied.safeGreen, AppThemeTokens.safeGreen);

      final lerped = darkPalette.lerp(lightPalette, 1.0);
      expect(lerped.alertAmber, AppThemeLightTokens.alertAmber);
      expect(lerped.safeGreen, AppThemeLightTokens.safeGreen);
    });

    test('ThemeController persists ThemeMode across System, Dark, and Light',
        () async {
      SharedPreferences.setMockInitialValues(<String, Object>{});
      final controller = ThemeController.instance;
      controller.resetForTesting();

      await controller.initialize();
      expect(controller.themeMode, ThemeMode.dark);

      await controller.setThemeMode(ThemeMode.light);
      expect(controller.themeMode, ThemeMode.light);

      final prefs = await SharedPreferences.getInstance();
      expect(prefs.getString(ThemeController.prefThemeModeKey), 'light');

      controller.resetForTesting();
      await controller.initialize();
      expect(controller.themeMode, ThemeMode.light);

      await controller.setThemeMode(ThemeMode.dark);
      expect(controller.themeMode, ThemeMode.dark);
      expect(prefs.getString(ThemeController.prefThemeModeKey), 'dark');

      await controller.setThemeMode(ThemeMode.system);
      expect(controller.themeMode, ThemeMode.system);
      expect(prefs.getString(ThemeController.prefThemeModeKey), 'system');
    });

    test(
        'MapScreen defaultBasemapForBrightness synchronizes with light and dark brightness',
        () {
      expect(
        MapScreen.defaultBasemapForBrightness(Brightness.light),
        MapBasemap.street,
      );
      expect(
        MapScreen.defaultBasemapForBrightness(Brightness.dark),
        MapBasemap.darkCanvas,
      );
    });
  });
}
