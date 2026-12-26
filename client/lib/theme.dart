// client/lib/theme.dart
// Mission Control Dark Theme for Mobile & Desktop.

// ignore: deprecated_member_use
import 'package:flutter/material.dart';
import 'design_tokens.g.dart';
import 'models/alert_tier.dart';

class MissionControlTheme {
  // Canonical AppThemeTokens delegates (kept for cross-platform token parity)
  static const Color bgDark = AppThemeTokens.bgDark;
  static const Color surfaceDark = AppThemeTokens.surfaceDark;
  static const Color surfaceCard = AppThemeTokens.surfaceCard;
  static const Color borderDark = AppThemeTokens.borderDark;

  static const Color accentBlue = AppThemeTokens.accentBlue;
  static const Color alertRed = AppThemeTokens.alertRed;
  static const Color alertOrange = AppThemeTokens.alertOrange;
  static const Color alertAmber = AppThemeTokens.alertAmber;
  static const Color alertYellow = AppThemeTokens.alertYellow;
  static const Color safeGreen = AppThemeTokens.safeGreen;

  static const Color textMain = AppThemeTokens.textMain;
  static const Color textMuted = AppThemeTokens.textMuted;
  static const Color textDim = AppThemeTokens.textDim;

  // Stitch semantic surface & border tokens (project 9548209150740247586)
  static const Color canvas = bgDark; // #0A0D14
  static const Color surface = surfaceDark; // #121824
  static const Color surfaceCardStitch =
      AppThemeTokens.bgSurfaceCard; // #161E2E
  static const Color surfaceElevated = surfaceCard; // #1A2333
  static const Color shadeBg = AppThemeTokens.bgShade; // #111318
  static const Color shadeCard = AppThemeTokens.bgShadeCard; // #1E222B

  static const Color borderHairline =
      AppThemeTokens.bgBorderHairline; // #1F293D
  static const Color borderStrong = borderDark; // #26334A

  // Stitch semantic text tokens
  static const Color textPrimary = textMain; // #F1F5F9
  static const Color textSecondary = textMuted; // #94A3B8
  static const Color textSubtle = AppThemeTokens.urgencySubtle; // #64748B

  // Stitch primary & healthy semantic tokens
  static const Color primary = accentBlue; // #3B82F6
  static const Color primarySoft = AppThemeTokens.accentBlueSoft; // #172554
  static const Color onPrimarySoft = AppThemeTokens.accentBlueSoftFg; // #93C5FD

  static const Color healthy = AppThemeTokens.accentHealthy; // #10B981
  static const Color healthySoft = AppThemeTokens.accentHealthySoft; // #064E3B
  static const Color onHealthySoft =
      AppThemeTokens.accentHealthySoftFg; // #6EE7B7

  // Stitch urgency tier tokens (solid, soft background, on-soft foreground)
  static const Color urgencyExtreme = alertRed; // #EF4444
  static const Color urgencyExtremeSoft =
      AppThemeTokens.urgencyExtremeSoft; // #450A0A
  static const Color onUrgencyExtremeSoft =
      AppThemeTokens.urgencyExtremeSoftFg; // #FCA5A5

  static const Color urgencyHigh = AppThemeTokens.urgencyHigh; // #EA580C
  static const Color urgencyHighSoft =
      AppThemeTokens.urgencyHighSoft; // #431407
  static const Color onUrgencyHighSoft =
      AppThemeTokens.urgencyHighSoftFg; // #FDBA74

  static const Color urgencyMedium = alertYellow; // #EAB308
  static const Color urgencyMediumSoft =
      AppThemeTokens.urgencyMediumSoft; // #422006
  static const Color onUrgencyMediumSoft =
      AppThemeTokens.urgencyMediumSoftFg; // #FDE047

  static const Color urgencyLow = accentBlue; // #3B82F6
  static const Color urgencyLowSoft = AppThemeTokens.urgencyLowSoft; // #172554
  static const Color onUrgencyLowSoft =
      AppThemeTokens.urgencyLowSoftFg; // #93C5FD

  static const Color urgencySubtle = AppThemeTokens.urgencySubtle; // #64748B
  static const Color urgencySubtleSoft =
      AppThemeTokens.urgencySubtleSoft; // #1E293B
  static const Color onUrgencySubtleSoft =
      AppThemeTokens.urgencySubtleSoftFg; // #CBD5E1

  static const Color urgencyOff = AppThemeTokens.urgencyOff; // #334155
  static const Color urgencyOffSoft =
      AppThemeTokens.urgencySubtleSoft; // #1E293B
  static const Color onUrgencyOffSoft = textSecondary; // #94A3B8

  static const List<String> monoFontFallback = [
    'JetBrains Mono',
    'SFMono-Regular',
    'Menlo',
    'Consolas',
    'monospace',
  ];

  /// Monospace style with tabular numerals for endpoints, poll intervals, timestamps, and counts.
  static TextStyle monoStyle({
    double fontSize = AppThemeTokens.fontSizeXs,
    Color color = textSecondary,
    FontWeight fontWeight = FontWeight.w500,
    double? height,
  }) {
    return TextStyle(
      fontFamily: 'monospace',
      fontFamilyFallback: monoFontFallback,
      fontSize: fontSize,
      fontWeight: fontWeight,
      color: color,
      height: height,
      fontFeatures: const [FontFeature.tabularFigures()],
    );
  }

  static const TextTheme darkTextTheme = TextTheme(
    headlineMedium: TextStyle(
      fontSize: AppThemeTokens.fontSizeHeadlineMd,
      fontWeight: FontWeight.w600,
      color: textMain,
    ),
    headlineSmall: TextStyle(
      fontSize: AppThemeTokens.fontSizeHeadlineSm,
      fontWeight: FontWeight.w600,
      color: textMain,
    ),
    titleLarge: TextStyle(
      fontSize: AppThemeTokens.fontSizeXl,
      fontWeight: FontWeight.w600,
      color: textMain,
    ),
    titleMedium: TextStyle(
      fontSize: AppThemeTokens.fontSizeLg,
      fontWeight: FontWeight.w600,
      color: textMain,
    ),
    titleSmall: TextStyle(
      fontSize: AppThemeTokens.fontSizeMd,
      fontWeight: FontWeight.w700,
      color: textMain,
    ),
    bodyLarge: TextStyle(
      fontSize: AppThemeTokens.fontSizeLg,
      fontWeight: FontWeight.w400,
      color: textMain,
    ),
    bodyMedium: TextStyle(
      fontSize: AppThemeTokens.fontSizeMd,
      fontWeight: FontWeight.w400,
      color: textMain,
    ),
    bodySmall: TextStyle(
      fontSize: AppThemeTokens.fontSizeXs,
      fontWeight: FontWeight.w400,
      color: textDim,
    ),
    labelLarge: TextStyle(
      fontSize: AppThemeTokens.fontSizeMd,
      fontWeight: FontWeight.w600,
      color: textMain,
    ),
    labelMedium: TextStyle(
      fontSize: AppThemeTokens.fontSizeSm,
      fontWeight: FontWeight.w600,
      color: textMain,
    ),
    labelSmall: TextStyle(
      fontSize: AppThemeTokens.fontSizeXs,
      fontWeight: FontWeight.w500,
      color: textDim,
    ),
  );

  static Color tierColor(AlertTierKey key) {
    switch (key) {
      case AlertTierKey.critical:
        return alertRed;
      case AlertTierKey.urgent:
        return alertOrange;
      case AlertTierKey.standard:
        return alertYellow;
      case AlertTierKey.subtle:
        return textDim;
      case AlertTierKey.off:
        return const Color(0xFF475569);
    }
  }

  static Color tierSoftBg(AlertTierKey key) {
    switch (key) {
      case AlertTierKey.critical:
        return urgencyExtremeSoft;
      case AlertTierKey.urgent:
        return urgencyHighSoft;
      case AlertTierKey.standard:
        return urgencyMediumSoft;
      case AlertTierKey.subtle:
        return urgencySubtleSoft;
      case AlertTierKey.off:
        return urgencyOffSoft;
    }
  }

  static Color tierSoftFg(AlertTierKey key) {
    switch (key) {
      case AlertTierKey.critical:
        return onUrgencyExtremeSoft;
      case AlertTierKey.urgent:
        return onUrgencyHighSoft;
      case AlertTierKey.standard:
        return onUrgencyMediumSoft;
      case AlertTierKey.subtle:
        return onUrgencySubtleSoft;
      case AlertTierKey.off:
        return onUrgencyOffSoft;
    }
  }

  static Color severityUrgencyColor(String severity) {
    switch (severity.trim().toLowerCase()) {
      case 'extreme':
      case 'critical':
        return urgencyExtreme;
      case 'severe':
      case 'high':
      case 'urgent':
        return urgencyHigh;
      case 'moderate':
      case 'medium':
      case 'standard':
        return urgencyMedium;
      case 'minor':
      case 'low':
        return urgencyLow;
      default:
        return urgencySubtle;
    }
  }

  static Color severitySoftBg(String severity) {
    switch (severity.trim().toLowerCase()) {
      case 'extreme':
      case 'critical':
        return urgencyExtremeSoft;
      case 'severe':
      case 'high':
      case 'urgent':
        return urgencyHighSoft;
      case 'moderate':
      case 'medium':
      case 'standard':
        return urgencyMediumSoft;
      case 'minor':
      case 'low':
        return urgencyLowSoft;
      default:
        return urgencySubtleSoft;
    }
  }

  static Color severitySoftFg(String severity) {
    switch (severity.trim().toLowerCase()) {
      case 'extreme':
      case 'critical':
        return onUrgencyExtremeSoft;
      case 'severe':
      case 'high':
      case 'urgent':
        return onUrgencyHighSoft;
      case 'moderate':
      case 'medium':
      case 'standard':
        return onUrgencyMediumSoft;
      case 'minor':
      case 'low':
        return onUrgencyLowSoft;
      default:
        return onUrgencySubtleSoft;
    }
  }

  static ThemeData get darkTheme {
    return ThemeData(
      brightness: Brightness.dark,
      scaffoldBackgroundColor: bgDark,
      primaryColor: accentBlue,
      colorScheme: const ColorScheme.dark(
        primary: accentBlue,
        secondary: accentBlue,
        surface: surfaceDark,
        error: alertRed,
      ),
      textTheme: darkTextTheme,
      appBarTheme: const AppBarTheme(
        backgroundColor: surfaceDark,
        foregroundColor: textMain,
        elevation: 0,
        centerTitle: false,
        titleTextStyle: TextStyle(
          color: textMain,
          fontSize: AppThemeTokens.fontSizeLg,
          fontWeight: FontWeight.w700,
          letterSpacing: 0.5,
        ),
      ),
      bottomNavigationBarTheme: const BottomNavigationBarThemeData(
        backgroundColor: surfaceDark,
        selectedItemColor: accentBlue,
        unselectedItemColor: textDim,
        selectedLabelStyle: TextStyle(
          fontSize: AppThemeTokens.fontSizeXs,
          fontWeight: FontWeight.w600,
        ),
        unselectedLabelStyle: TextStyle(fontSize: AppThemeTokens.fontSizeXs),
        type: BottomNavigationBarType.fixed,
      ),
      cardTheme: CardThemeData(
        color: surfaceCard,
        elevation: 0,
        shape: RoundedRectangleBorder(
          side: const BorderSide(color: borderDark, width: 1),
          borderRadius: BorderRadius.circular(AppThemeTokens.radiusLg),
        ),
      ),
      elevatedButtonTheme: ElevatedButtonThemeData(
        style: ElevatedButton.styleFrom(
          backgroundColor: accentBlue,
          foregroundColor: Colors.white,
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(AppThemeTokens.radiusMd),
          ),
          textStyle: const TextStyle(fontWeight: FontWeight.w600),
        ),
      ),
      fontFamily: AppThemeTokens.fontFamily,
    );
  }
}
