// client/lib/theme.dart
// Mission Control Dual Theme (Calibrated Dark & Daylight Field Light) for Mobile & Desktop.

import 'package:material_ui/material_ui.dart';
import 'design_tokens.g.dart';
import 'models/alert_tier.dart';

@immutable

/// Colors of things drawn on a map. They are the same in both themes, because they follow the map under them and mean
/// the same everywhere, such as how strong a tornado was. Everything else uses [MissionControlPalette].
abstract final class MapMarkColors {
  static const Color accentCyan = AppThemeTokens.accentCyan;
  static const Color accentPurpleVivid = AppThemeTokens.accentPurpleVivid;
  static const Color accentRose = AppThemeTokens.accentRose;
  static const Color alertOrange = AppThemeTokens.alertOrange;
  static const Color alertRed = AppThemeTokens.alertRed;
  static const Color alertYellow = AppThemeTokens.alertYellow;
  static const Color floodHigh = AppThemeTokens.floodHigh;
  static const Color floodModerate = AppThemeTokens.floodModerate;
  static const Color floodway = AppThemeTokens.floodway;
  static const Color mapBoundary = AppThemeTokens.mapBoundary;
  static const Color mapInk = AppThemeTokens.mapInk;
  static const Color mapLabel = AppThemeTokens.mapLabel;
  static const Color mapLabelMinor = AppThemeTokens.mapLabelMinor;
  static const Color textWhite = AppThemeTokens.textWhite;
  static const Color tornadoEf0 = AppThemeTokens.tornadoEf0;
  static const Color tornadoEf1 = AppThemeTokens.tornadoEf1;
  static const Color tornadoEf2 = AppThemeTokens.tornadoEf2;
  static const Color tornadoEf3 = AppThemeTokens.tornadoEf3;
  static const Color tornadoEf4 = AppThemeTokens.tornadoEf4;
  static const Color tornadoEf5 = AppThemeTokens.tornadoEf5;
  static const Color tornadoEfUnknown = AppThemeTokens.tornadoEfUnknown;
  static const Color tornadoRotation = AppThemeTokens.tornadoRotation;
}

class MissionControlPalette extends ThemeExtension<MissionControlPalette> {
  final Color canvas;
  final Color surface;
  final Color surfaceCard;
  final Color surfaceElevated;
  final Color shadeBg;
  final Color shadeCard;
  final Color borderHairline;
  final Color borderStrong;
  final Color textPrimary;
  final Color textSecondary;
  final Color textDim;
  final Color textSubtle;
  final Color primary;
  final Color primarySoft;
  final Color onPrimarySoft;
  final Color healthy;
  final Color healthySoft;
  final Color onHealthySoft;
  final Color safeGreen;
  final Color alertAmber;
  final Color urgencyExtreme;
  final Color urgencyExtremeSoft;
  final Color onUrgencyExtremeSoft;
  final Color urgencyHigh;
  final Color urgencyDegraded;
  final Color urgencyHighSoft;
  final Color onUrgencyHighSoft;
  final Color urgencyMedium;
  final Color urgencyMediumSoft;
  final Color onUrgencyMediumSoft;
  final Color urgencyLow;
  final Color urgencyLowSoft;
  final Color onUrgencyLowSoft;
  final Color urgencySubtle;
  final Color urgencySubtleSoft;
  final Color onUrgencySubtleSoft;
  final Color urgencyOff;
  final Color urgencyOffSoft;
  final Color onUrgencyOffSoft;
  final Color levelUrgent;
  final Color levelUrgentSoft;
  final Color onLevelUrgentSoft;
  final Color levelStandard;
  final Color levelStandardSoft;
  final Color onLevelStandardSoft;
  final Color levelSubtle;
  final Color levelSubtleSoft;
  final Color onLevelSubtleSoft;
  final Color alertOrange;
  final Color accentCyan;
  final Color accentRedDark;
  final Color borderLight;
  final Color onAccent;
  final Color inkOnWhite;
  final Color textLight;

  const MissionControlPalette({
    required this.canvas,
    required this.surface,
    required this.surfaceCard,
    required this.surfaceElevated,
    required this.shadeBg,
    required this.shadeCard,
    required this.borderHairline,
    required this.borderStrong,
    required this.textPrimary,
    required this.textSecondary,
    required this.textDim,
    required this.textSubtle,
    required this.primary,
    required this.primarySoft,
    required this.onPrimarySoft,
    required this.healthy,
    required this.healthySoft,
    required this.onHealthySoft,
    required this.safeGreen,
    required this.alertAmber,
    required this.urgencyExtreme,
    required this.urgencyExtremeSoft,
    required this.onUrgencyExtremeSoft,
    required this.urgencyHigh,
    required this.urgencyDegraded,
    required this.urgencyHighSoft,
    required this.onUrgencyHighSoft,
    required this.urgencyMedium,
    required this.urgencyMediumSoft,
    required this.onUrgencyMediumSoft,
    required this.urgencyLow,
    required this.urgencyLowSoft,
    required this.onUrgencyLowSoft,
    required this.urgencySubtle,
    required this.urgencySubtleSoft,
    required this.onUrgencySubtleSoft,
    required this.urgencyOff,
    required this.urgencyOffSoft,
    required this.onUrgencyOffSoft,
    required this.levelUrgent,
    required this.levelUrgentSoft,
    required this.onLevelUrgentSoft,
    required this.levelStandard,
    required this.levelStandardSoft,
    required this.onLevelStandardSoft,
    required this.levelSubtle,
    required this.levelSubtleSoft,
    required this.onLevelSubtleSoft,
    required this.alertOrange,
    required this.accentCyan,
    required this.accentRedDark,
    required this.borderLight,
    required this.onAccent,
    required this.inkOnWhite,
    required this.textLight,
  });

  static const MissionControlPalette dark = MissionControlPalette(
    canvas: AppThemeTokens.bgDark,
    surface: AppThemeTokens.surfaceDark,
    surfaceCard: AppThemeTokens.bgSurfaceCard,
    surfaceElevated: AppThemeTokens.surfaceCard,
    shadeBg: AppThemeTokens.bgShade,
    shadeCard: AppThemeTokens.bgShadeCard,
    borderHairline: AppThemeTokens.bgBorderHairline,
    borderStrong: AppThemeTokens.borderDark,
    textPrimary: AppThemeTokens.textMain,
    textSecondary: AppThemeTokens.textMuted,
    textDim: AppThemeTokens.textDim,
    textSubtle: AppThemeTokens.textDim,
    primary: AppThemeTokens.accentBlue,
    primarySoft: AppThemeTokens.accentBlueSoft,
    onPrimarySoft: AppThemeTokens.accentBlueSoftFg,
    healthy: AppThemeTokens.accentHealthy,
    healthySoft: AppThemeTokens.accentHealthySoft,
    onHealthySoft: AppThemeTokens.accentHealthySoftFg,
    safeGreen: AppThemeTokens.safeGreen,
    alertAmber: AppThemeTokens.alertAmber,
    urgencyExtreme: AppThemeTokens.alertRed,
    urgencyExtremeSoft: AppThemeTokens.urgencyExtremeSoft,
    onUrgencyExtremeSoft: AppThemeTokens.urgencyExtremeSoftFg,
    urgencyHigh: AppThemeTokens.urgencyHigh,
    urgencyDegraded: AppThemeTokens.urgencyDegraded,
    urgencyHighSoft: AppThemeTokens.urgencyHighSoft,
    onUrgencyHighSoft: AppThemeTokens.urgencyHighSoftFg,
    urgencyMedium: AppThemeTokens.alertYellow,
    urgencyMediumSoft: AppThemeTokens.urgencyMediumSoft,
    onUrgencyMediumSoft: AppThemeTokens.urgencyMediumSoftFg,
    urgencyLow: AppThemeTokens.accentBlue,
    urgencyLowSoft: AppThemeTokens.urgencyLowSoft,
    onUrgencyLowSoft: AppThemeTokens.urgencyLowSoftFg,
    urgencySubtle: AppThemeTokens.urgencySubtle,
    urgencySubtleSoft: AppThemeTokens.urgencySubtleSoft,
    onUrgencySubtleSoft: AppThemeTokens.urgencySubtleSoftFg,
    urgencyOff: AppThemeTokens.levelOff,
    urgencyOffSoft: AppThemeTokens.levelOffSoft,
    onUrgencyOffSoft: AppThemeTokens.levelOffSoftFg,
    levelUrgent: AppThemeTokens.levelUrgent,
    levelUrgentSoft: AppThemeTokens.levelUrgentSoft,
    onLevelUrgentSoft: AppThemeTokens.levelUrgentSoftFg,
    levelStandard: AppThemeTokens.levelStandard,
    levelStandardSoft: AppThemeTokens.levelStandardSoft,
    onLevelStandardSoft: AppThemeTokens.levelStandardSoftFg,
    levelSubtle: AppThemeTokens.levelSubtle,
    levelSubtleSoft: AppThemeTokens.levelSubtleSoft,
    onLevelSubtleSoft: AppThemeTokens.levelSubtleSoftFg,
    alertOrange: AppThemeTokens.alertOrange,
    accentCyan: AppThemeTokens.accentCyan,
    accentRedDark: AppThemeTokens.accentRedDark,
    borderLight: AppThemeTokens.borderLight,
    onAccent: AppThemeTokens.textWhite,
    inkOnWhite: AppThemeTokens.bgDark,
    textLight: AppThemeTokens.textLight,
  );

  static const MissionControlPalette light = MissionControlPalette(
    canvas: AppThemeLightTokens.bgDark,
    surface: AppThemeLightTokens.surfaceDark,
    surfaceCard: AppThemeLightTokens.bgSurfaceCard,
    surfaceElevated: AppThemeLightTokens.surfaceCard,
    shadeBg: AppThemeLightTokens.bgShade,
    shadeCard: AppThemeLightTokens.bgShadeCard,
    borderHairline: AppThemeLightTokens.bgBorderHairline,
    borderStrong: AppThemeLightTokens.borderDark,
    textPrimary: AppThemeLightTokens.textMain,
    textSecondary: AppThemeLightTokens.textMuted,
    textDim: AppThemeLightTokens.textDim,
    textSubtle: AppThemeLightTokens.textDim,
    primary: AppThemeLightTokens.accentBlue,
    primarySoft: AppThemeLightTokens.accentBlueSoft,
    onPrimarySoft: AppThemeLightTokens.accentBlueSoftFg,
    healthy: AppThemeLightTokens.accentHealthy,
    healthySoft: AppThemeLightTokens.accentHealthySoft,
    onHealthySoft: AppThemeLightTokens.accentHealthySoftFg,
    safeGreen: AppThemeLightTokens.safeGreen,
    alertAmber: AppThemeLightTokens.alertAmber,
    urgencyExtreme: AppThemeLightTokens.alertRed,
    urgencyExtremeSoft: AppThemeLightTokens.urgencyExtremeSoft,
    onUrgencyExtremeSoft: AppThemeLightTokens.urgencyExtremeSoftFg,
    urgencyHigh: AppThemeLightTokens.urgencyHigh,
    urgencyDegraded: AppThemeLightTokens.urgencyDegraded,
    urgencyHighSoft: AppThemeLightTokens.urgencyHighSoft,
    onUrgencyHighSoft: AppThemeLightTokens.urgencyHighSoftFg,
    urgencyMedium: AppThemeLightTokens.alertYellow,
    urgencyMediumSoft: AppThemeLightTokens.urgencyMediumSoft,
    onUrgencyMediumSoft: AppThemeLightTokens.urgencyMediumSoftFg,
    urgencyLow: AppThemeLightTokens.accentBlue,
    urgencyLowSoft: AppThemeLightTokens.urgencyLowSoft,
    onUrgencyLowSoft: AppThemeLightTokens.urgencyLowSoftFg,
    urgencySubtle: AppThemeLightTokens.urgencySubtle,
    urgencySubtleSoft: AppThemeLightTokens.urgencySubtleSoft,
    onUrgencySubtleSoft: AppThemeLightTokens.urgencySubtleSoftFg,
    urgencyOff: AppThemeLightTokens.levelOff,
    urgencyOffSoft: AppThemeLightTokens.levelOffSoft,
    onUrgencyOffSoft: AppThemeLightTokens.levelOffSoftFg,
    levelUrgent: AppThemeLightTokens.levelUrgent,
    levelUrgentSoft: AppThemeLightTokens.levelUrgentSoft,
    onLevelUrgentSoft: AppThemeLightTokens.levelUrgentSoftFg,
    levelStandard: AppThemeLightTokens.levelStandard,
    levelStandardSoft: AppThemeLightTokens.levelStandardSoft,
    onLevelStandardSoft: AppThemeLightTokens.levelStandardSoftFg,
    levelSubtle: AppThemeLightTokens.levelSubtle,
    levelSubtleSoft: AppThemeLightTokens.levelSubtleSoft,
    onLevelSubtleSoft: AppThemeLightTokens.levelSubtleSoftFg,
    alertOrange: AppThemeLightTokens.alertOrange,
    accentCyan: AppThemeLightTokens.accentCyan,
    accentRedDark: AppThemeLightTokens.accentRedDark,
    borderLight: AppThemeLightTokens.borderLight,
    onAccent: AppThemeLightTokens.textWhite,
    inkOnWhite: AppThemeLightTokens.textMain,
    textLight: AppThemeLightTokens.textLight,
  );

  @override
  MissionControlPalette copyWith({
    Color? canvas,
    Color? surface,
    Color? surfaceCard,
    Color? surfaceElevated,
    Color? shadeBg,
    Color? shadeCard,
    Color? borderHairline,
    Color? borderStrong,
    Color? textPrimary,
    Color? textSecondary,
    Color? textDim,
    Color? textSubtle,
    Color? primary,
    Color? primarySoft,
    Color? onPrimarySoft,
    Color? healthy,
    Color? healthySoft,
    Color? onHealthySoft,
    Color? safeGreen,
    Color? alertAmber,
    Color? urgencyExtreme,
    Color? urgencyExtremeSoft,
    Color? onUrgencyExtremeSoft,
    Color? urgencyHigh,
    Color? urgencyDegraded,
    Color? urgencyHighSoft,
    Color? onUrgencyHighSoft,
    Color? urgencyMedium,
    Color? urgencyMediumSoft,
    Color? onUrgencyMediumSoft,
    Color? urgencyLow,
    Color? urgencyLowSoft,
    Color? onUrgencyLowSoft,
    Color? urgencySubtle,
    Color? urgencySubtleSoft,
    Color? onUrgencySubtleSoft,
    Color? urgencyOff,
    Color? urgencyOffSoft,
    Color? onUrgencyOffSoft,
    Color? levelUrgent,
    Color? levelUrgentSoft,
    Color? onLevelUrgentSoft,
    Color? levelStandard,
    Color? levelStandardSoft,
    Color? onLevelStandardSoft,
    Color? levelSubtle,
    Color? levelSubtleSoft,
    Color? onLevelSubtleSoft,
    Color? alertOrange,
    Color? accentCyan,
    Color? accentRedDark,
    Color? borderLight,
    Color? onAccent,
    Color? inkOnWhite,
    Color? textLight,
  }) {
    return MissionControlPalette(
      canvas: canvas ?? this.canvas,
      surface: surface ?? this.surface,
      surfaceCard: surfaceCard ?? this.surfaceCard,
      surfaceElevated: surfaceElevated ?? this.surfaceElevated,
      shadeBg: shadeBg ?? this.shadeBg,
      shadeCard: shadeCard ?? this.shadeCard,
      borderHairline: borderHairline ?? this.borderHairline,
      borderStrong: borderStrong ?? this.borderStrong,
      textPrimary: textPrimary ?? this.textPrimary,
      textSecondary: textSecondary ?? this.textSecondary,
      textDim: textDim ?? this.textDim,
      textSubtle: textSubtle ?? this.textSubtle,
      primary: primary ?? this.primary,
      primarySoft: primarySoft ?? this.primarySoft,
      onPrimarySoft: onPrimarySoft ?? this.onPrimarySoft,
      healthy: healthy ?? this.healthy,
      healthySoft: healthySoft ?? this.healthySoft,
      onHealthySoft: onHealthySoft ?? this.onHealthySoft,
      safeGreen: safeGreen ?? this.safeGreen,
      alertAmber: alertAmber ?? this.alertAmber,
      urgencyExtreme: urgencyExtreme ?? this.urgencyExtreme,
      urgencyExtremeSoft: urgencyExtremeSoft ?? this.urgencyExtremeSoft,
      onUrgencyExtremeSoft: onUrgencyExtremeSoft ?? this.onUrgencyExtremeSoft,
      urgencyHigh: urgencyHigh ?? this.urgencyHigh,
      urgencyDegraded: urgencyDegraded ?? this.urgencyDegraded,
      urgencyHighSoft: urgencyHighSoft ?? this.urgencyHighSoft,
      onUrgencyHighSoft: onUrgencyHighSoft ?? this.onUrgencyHighSoft,
      urgencyMedium: urgencyMedium ?? this.urgencyMedium,
      urgencyMediumSoft: urgencyMediumSoft ?? this.urgencyMediumSoft,
      onUrgencyMediumSoft: onUrgencyMediumSoft ?? this.onUrgencyMediumSoft,
      urgencyLow: urgencyLow ?? this.urgencyLow,
      urgencyLowSoft: urgencyLowSoft ?? this.urgencyLowSoft,
      onUrgencyLowSoft: onUrgencyLowSoft ?? this.onUrgencyLowSoft,
      urgencySubtle: urgencySubtle ?? this.urgencySubtle,
      urgencySubtleSoft: urgencySubtleSoft ?? this.urgencySubtleSoft,
      onUrgencySubtleSoft: onUrgencySubtleSoft ?? this.onUrgencySubtleSoft,
      urgencyOff: urgencyOff ?? this.urgencyOff,
      urgencyOffSoft: urgencyOffSoft ?? this.urgencyOffSoft,
      onUrgencyOffSoft: onUrgencyOffSoft ?? this.onUrgencyOffSoft,
      levelUrgent: levelUrgent ?? this.levelUrgent,
      levelUrgentSoft: levelUrgentSoft ?? this.levelUrgentSoft,
      onLevelUrgentSoft: onLevelUrgentSoft ?? this.onLevelUrgentSoft,
      levelStandard: levelStandard ?? this.levelStandard,
      levelStandardSoft: levelStandardSoft ?? this.levelStandardSoft,
      onLevelStandardSoft: onLevelStandardSoft ?? this.onLevelStandardSoft,
      levelSubtle: levelSubtle ?? this.levelSubtle,
      levelSubtleSoft: levelSubtleSoft ?? this.levelSubtleSoft,
      onLevelSubtleSoft: onLevelSubtleSoft ?? this.onLevelSubtleSoft,
      alertOrange: alertOrange ?? this.alertOrange,
      accentCyan: accentCyan ?? this.accentCyan,
      accentRedDark: accentRedDark ?? this.accentRedDark,
      borderLight: borderLight ?? this.borderLight,
      onAccent: onAccent ?? this.onAccent,
      inkOnWhite: inkOnWhite ?? this.inkOnWhite,
      textLight: textLight ?? this.textLight,
    );
  }

  @override
  MissionControlPalette lerp(
      ThemeExtension<MissionControlPalette>? other, double t) {
    if (other is! MissionControlPalette) return this;
    return MissionControlPalette(
      canvas: Color.lerp(canvas, other.canvas, t)!,
      surface: Color.lerp(surface, other.surface, t)!,
      surfaceCard: Color.lerp(surfaceCard, other.surfaceCard, t)!,
      surfaceElevated: Color.lerp(surfaceElevated, other.surfaceElevated, t)!,
      shadeBg: Color.lerp(shadeBg, other.shadeBg, t)!,
      shadeCard: Color.lerp(shadeCard, other.shadeCard, t)!,
      borderHairline: Color.lerp(borderHairline, other.borderHairline, t)!,
      borderStrong: Color.lerp(borderStrong, other.borderStrong, t)!,
      textPrimary: Color.lerp(textPrimary, other.textPrimary, t)!,
      textSecondary: Color.lerp(textSecondary, other.textSecondary, t)!,
      textDim: Color.lerp(textDim, other.textDim, t)!,
      textSubtle: Color.lerp(textSubtle, other.textSubtle, t)!,
      primary: Color.lerp(primary, other.primary, t)!,
      primarySoft: Color.lerp(primarySoft, other.primarySoft, t)!,
      onPrimarySoft: Color.lerp(onPrimarySoft, other.onPrimarySoft, t)!,
      healthy: Color.lerp(healthy, other.healthy, t)!,
      healthySoft: Color.lerp(healthySoft, other.healthySoft, t)!,
      onHealthySoft: Color.lerp(onHealthySoft, other.onHealthySoft, t)!,
      safeGreen: Color.lerp(safeGreen, other.safeGreen, t)!,
      alertAmber: Color.lerp(alertAmber, other.alertAmber, t)!,
      urgencyExtreme: Color.lerp(urgencyExtreme, other.urgencyExtreme, t)!,
      urgencyExtremeSoft:
          Color.lerp(urgencyExtremeSoft, other.urgencyExtremeSoft, t)!,
      onUrgencyExtremeSoft:
          Color.lerp(onUrgencyExtremeSoft, other.onUrgencyExtremeSoft, t)!,
      urgencyHigh: Color.lerp(urgencyHigh, other.urgencyHigh, t)!,
      urgencyDegraded: Color.lerp(urgencyDegraded, other.urgencyDegraded, t)!,
      urgencyHighSoft: Color.lerp(urgencyHighSoft, other.urgencyHighSoft, t)!,
      onUrgencyHighSoft:
          Color.lerp(onUrgencyHighSoft, other.onUrgencyHighSoft, t)!,
      urgencyMedium: Color.lerp(urgencyMedium, other.urgencyMedium, t)!,
      urgencyMediumSoft:
          Color.lerp(urgencyMediumSoft, other.urgencyMediumSoft, t)!,
      onUrgencyMediumSoft:
          Color.lerp(onUrgencyMediumSoft, other.onUrgencyMediumSoft, t)!,
      urgencyLow: Color.lerp(urgencyLow, other.urgencyLow, t)!,
      urgencyLowSoft: Color.lerp(urgencyLowSoft, other.urgencyLowSoft, t)!,
      onUrgencyLowSoft:
          Color.lerp(onUrgencyLowSoft, other.onUrgencyLowSoft, t)!,
      urgencySubtle: Color.lerp(urgencySubtle, other.urgencySubtle, t)!,
      urgencySubtleSoft:
          Color.lerp(urgencySubtleSoft, other.urgencySubtleSoft, t)!,
      onUrgencySubtleSoft:
          Color.lerp(onUrgencySubtleSoft, other.onUrgencySubtleSoft, t)!,
      urgencyOff: Color.lerp(urgencyOff, other.urgencyOff, t)!,
      urgencyOffSoft: Color.lerp(urgencyOffSoft, other.urgencyOffSoft, t)!,
      onUrgencyOffSoft:
          Color.lerp(onUrgencyOffSoft, other.onUrgencyOffSoft, t)!,
      levelUrgent: Color.lerp(levelUrgent, other.levelUrgent, t)!,
      levelUrgentSoft: Color.lerp(levelUrgentSoft, other.levelUrgentSoft, t)!,
      onLevelUrgentSoft:
          Color.lerp(onLevelUrgentSoft, other.onLevelUrgentSoft, t)!,
      levelStandard: Color.lerp(levelStandard, other.levelStandard, t)!,
      levelStandardSoft:
          Color.lerp(levelStandardSoft, other.levelStandardSoft, t)!,
      onLevelStandardSoft:
          Color.lerp(onLevelStandardSoft, other.onLevelStandardSoft, t)!,
      levelSubtle: Color.lerp(levelSubtle, other.levelSubtle, t)!,
      levelSubtleSoft: Color.lerp(levelSubtleSoft, other.levelSubtleSoft, t)!,
      onLevelSubtleSoft:
          Color.lerp(onLevelSubtleSoft, other.onLevelSubtleSoft, t)!,
      alertOrange: Color.lerp(alertOrange, other.alertOrange, t)!,
      accentCyan: Color.lerp(accentCyan, other.accentCyan, t)!,
      accentRedDark: Color.lerp(accentRedDark, other.accentRedDark, t)!,
      borderLight: Color.lerp(borderLight, other.borderLight, t)!,
      onAccent: Color.lerp(onAccent, other.onAccent, t)!,
      inkOnWhite: Color.lerp(inkOnWhite, other.inkOnWhite, t)!,
      textLight: Color.lerp(textLight, other.textLight, t)!,
    );
  }

  // Semantic convenience aliases matching MissionControlTheme static names
  Color get surfaceDark => surface;
  Color get surfaceCardStitch => surfaceCard;
  Color get borderDark => borderStrong;
  Color get textMain => textPrimary;
  Color get textMuted => textSecondary;
  Color get accentBlue => primary;
  Color get alertRed => urgencyExtreme;
  Color get alertYellow => urgencyMedium;
}

extension MissionControlPaletteContext on BuildContext {
  MissionControlPalette get palette => MissionControlTheme.paletteOf(this);
}

class MissionControlTheme {
  static MissionControlPalette paletteOf(BuildContext context) {
    final theme = Theme.of(context);
    final ext = theme.extension<MissionControlPalette>();
    if (ext != null) return ext;
    return theme.brightness == Brightness.light
        ? MissionControlPalette.light
        : MissionControlPalette.dark;
  }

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
  static const Color textSubtle =
      textDim; // #7F8EA3 (WCAG AA >= 4.5:1 on all dark surfaces)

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

  static const Color urgencyHigh = AppThemeTokens.urgencyHigh; // #C2410C
  static const Color urgencyDegraded =
      AppThemeTokens.urgencyDegraded; // #B45309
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
    'SFMono-Regular',
    'Menlo',
    'Consolas',
    'monospace',
  ];

  static MissionControlPalette _resolvePalette({
    MissionControlPalette? palette,
    BuildContext? context,
  }) {
    if (palette != null) return palette;
    if (context != null) return paletteOf(context);
    return MissionControlPalette.dark;
  }

  /// Monospace style with tabular numerals for endpoints, poll intervals, timestamps, and counts.
  static TextStyle monoStyle({
    double fontSize = AppThemeTokens.fontSizeXs,
    Color? color,
    MissionControlPalette? palette,
    BuildContext? context,
    FontWeight fontWeight = FontWeight.w500,
    double? height,
  }) {
    final resolvedColor = color ??
        _resolvePalette(palette: palette, context: context).textSecondary;
    return TextStyle(
      fontFamily: 'JetBrains Mono',
      fontFamilyFallback: monoFontFallback,
      fontSize: fontSize,
      fontWeight: fontWeight,
      color: resolvedColor,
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

  static Color tierColor(
    AlertTierKey key, {
    MissionControlPalette? palette,
    BuildContext? context,
  }) {
    final p = _resolvePalette(palette: palette, context: context);
    switch (key) {
      case AlertTierKey.critical:
        return p.urgencyExtreme;
      case AlertTierKey.urgent:
        return p.levelUrgent;
      case AlertTierKey.standard:
        return p.levelStandard;
      case AlertTierKey.subtle:
        return p.levelSubtle;
      case AlertTierKey.off:
        return p.urgencyOff;
    }
  }

  static Color tierSoftBg(
    AlertTierKey key, {
    MissionControlPalette? palette,
    BuildContext? context,
  }) {
    final p = _resolvePalette(palette: palette, context: context);
    switch (key) {
      case AlertTierKey.critical:
        return p.urgencyExtremeSoft;
      case AlertTierKey.urgent:
        return p.levelUrgentSoft;
      case AlertTierKey.standard:
        return p.levelStandardSoft;
      case AlertTierKey.subtle:
        return p.levelSubtleSoft;
      case AlertTierKey.off:
        return p.urgencyOffSoft;
    }
  }

  static Color tierSoftFg(
    AlertTierKey key, {
    MissionControlPalette? palette,
    BuildContext? context,
  }) {
    final p = _resolvePalette(palette: palette, context: context);
    switch (key) {
      case AlertTierKey.critical:
        return p.onUrgencyExtremeSoft;
      case AlertTierKey.urgent:
        return p.onLevelUrgentSoft;
      case AlertTierKey.standard:
        return p.onLevelStandardSoft;
      case AlertTierKey.subtle:
        return p.onLevelSubtleSoft;
      case AlertTierKey.off:
        return p.onUrgencyOffSoft;
    }
  }

  static Color severityUrgencyColor(
    String severity, {
    MissionControlPalette? palette,
    BuildContext? context,
  }) {
    final p = _resolvePalette(palette: palette, context: context);
    switch (severity.trim().toLowerCase()) {
      case 'extreme':
      case 'critical':
        return p.urgencyExtreme;
      case 'severe':
      case 'high':
      case 'urgent':
        return p.urgencyHigh;
      case 'moderate':
      case 'medium':
      case 'standard':
        return p.urgencyMedium;
      case 'minor':
      case 'low':
        return p.urgencyLow;
      default:
        return p.urgencySubtle;
    }
  }

  static Color severitySoftBg(
    String severity, {
    MissionControlPalette? palette,
    BuildContext? context,
  }) {
    final p = _resolvePalette(palette: palette, context: context);
    switch (severity.trim().toLowerCase()) {
      case 'extreme':
      case 'critical':
        return p.urgencyExtremeSoft;
      case 'severe':
      case 'high':
      case 'urgent':
        return p.urgencyHighSoft;
      case 'moderate':
      case 'medium':
      case 'standard':
        return p.urgencyMediumSoft;
      case 'minor':
      case 'low':
        return p.urgencyLowSoft;
      default:
        return p.urgencySubtleSoft;
    }
  }

  static Color severitySoftFg(
    String severity, {
    MissionControlPalette? palette,
    BuildContext? context,
  }) {
    final p = _resolvePalette(palette: palette, context: context);
    switch (severity.trim().toLowerCase()) {
      case 'extreme':
      case 'critical':
        return p.onUrgencyExtremeSoft;
      case 'severe':
      case 'high':
      case 'urgent':
        return p.onUrgencyHighSoft;
      case 'moderate':
      case 'medium':
      case 'standard':
        return p.onUrgencyMediumSoft;
      case 'minor':
      case 'low':
        return p.onUrgencyLowSoft;
      default:
        return p.onUrgencySubtleSoft;
    }
  }

  static const TextTheme lightTextTheme = TextTheme(
    headlineMedium: TextStyle(
      fontSize: AppThemeTokens.fontSizeHeadlineMd,
      fontWeight: FontWeight.w600,
      color: AppThemeLightTokens.textMain,
    ),
    headlineSmall: TextStyle(
      fontSize: AppThemeTokens.fontSizeHeadlineSm,
      fontWeight: FontWeight.w600,
      color: AppThemeLightTokens.textMain,
    ),
    titleLarge: TextStyle(
      fontSize: AppThemeTokens.fontSizeXl,
      fontWeight: FontWeight.w600,
      color: AppThemeLightTokens.textMain,
    ),
    titleMedium: TextStyle(
      fontSize: AppThemeTokens.fontSizeLg,
      fontWeight: FontWeight.w600,
      color: AppThemeLightTokens.textMain,
    ),
    titleSmall: TextStyle(
      fontSize: AppThemeTokens.fontSizeMd,
      fontWeight: FontWeight.w700,
      color: AppThemeLightTokens.textMain,
    ),
    bodyLarge: TextStyle(
      fontSize: AppThemeTokens.fontSizeLg,
      fontWeight: FontWeight.w400,
      color: AppThemeLightTokens.textMain,
    ),
    bodyMedium: TextStyle(
      fontSize: AppThemeTokens.fontSizeMd,
      fontWeight: FontWeight.w400,
      color: AppThemeLightTokens.textMain,
    ),
    bodySmall: TextStyle(
      fontSize: AppThemeTokens.fontSizeXs,
      fontWeight: FontWeight.w400,
      color: AppThemeLightTokens.textDim,
    ),
    labelLarge: TextStyle(
      fontSize: AppThemeTokens.fontSizeMd,
      fontWeight: FontWeight.w600,
      color: AppThemeLightTokens.textMain,
    ),
    labelMedium: TextStyle(
      fontSize: AppThemeTokens.fontSizeSm,
      fontWeight: FontWeight.w600,
      color: AppThemeLightTokens.textMain,
    ),
    labelSmall: TextStyle(
      fontSize: AppThemeTokens.fontSizeXs,
      fontWeight: FontWeight.w500,
      color: AppThemeLightTokens.textDim,
    ),
  );

  static ThemeData get lightTheme {
    return ThemeData(
      brightness: Brightness.light,
      scaffoldBackgroundColor: AppThemeLightTokens.bgDark,
      primaryColor: AppThemeLightTokens.accentBlue,
      colorScheme: const ColorScheme.light(
        primary: AppThemeLightTokens.accentBlue,
        onPrimary: AppThemeTokens.textWhite,
        secondary: AppThemeLightTokens.accentBlue,
        onSecondary: AppThemeTokens.textWhite,
        surface: AppThemeLightTokens.surfaceDark,
        onSurface: AppThemeLightTokens.textMain,
        error: AppThemeLightTokens.alertRed,
        onError: AppThemeTokens.textWhite,
      ),
      textTheme: lightTextTheme,
      appBarTheme: const AppBarTheme(
        backgroundColor: AppThemeLightTokens.surfaceDark,
        foregroundColor: AppThemeLightTokens.textMain,
        elevation: 0,
        centerTitle: false,
        titleTextStyle: TextStyle(
          color: AppThemeLightTokens.textMain,
          fontSize: AppThemeTokens.fontSizeLg,
          fontWeight: FontWeight.w700,
          letterSpacing: 0.5,
        ),
      ),
      bottomNavigationBarTheme: const BottomNavigationBarThemeData(
        backgroundColor: AppThemeLightTokens.surfaceDark,
        selectedItemColor: AppThemeLightTokens.accentBlue,
        unselectedItemColor: AppThemeLightTokens.textDim,
        selectedLabelStyle: TextStyle(
          fontSize: AppThemeTokens.fontSizeXs,
          fontWeight: FontWeight.w600,
        ),
        unselectedLabelStyle: TextStyle(fontSize: AppThemeTokens.fontSizeXs),
        type: BottomNavigationBarType.fixed,
      ),
      cardTheme: CardThemeData(
        color: AppThemeLightTokens.surfaceCard,
        elevation: 0,
        shape: RoundedRectangleBorder(
          side:
              const BorderSide(color: AppThemeLightTokens.borderDark, width: 1),
          borderRadius: BorderRadius.circular(AppThemeTokens.radiusLg),
        ),
      ),
      elevatedButtonTheme: ElevatedButtonThemeData(
        style: ElevatedButton.styleFrom(
          backgroundColor: AppThemeLightTokens.accentBlue,
          foregroundColor: AppThemeTokens.textWhite,
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(AppThemeTokens.radiusMd),
          ),
          textStyle: const TextStyle(fontWeight: FontWeight.w600),
        ),
      ),
      snackBarTheme: SnackBarThemeData(
        backgroundColor: AppThemeLightTokens.surfaceCard,
        contentTextStyle: const TextStyle(
          color: AppThemeLightTokens.textMain,
          fontSize: AppThemeTokens.fontSizeSm,
          fontFamily: AppThemeTokens.fontFamily,
        ),
        actionTextColor: AppThemeLightTokens.accentBlue,
        behavior: SnackBarBehavior.floating,
        elevation: AppThemeTokens.elevationMd,
        shape: RoundedRectangleBorder(
          side: const BorderSide(color: AppThemeLightTokens.borderDark),
          borderRadius: BorderRadius.circular(AppThemeTokens.radiusLg),
        ),
      ),
      dialogTheme: DialogThemeData(
        backgroundColor: AppThemeLightTokens.surfaceDark,
        surfaceTintColor: Colors.transparent,
        titleTextStyle: const TextStyle(
          color: AppThemeLightTokens.textMain,
          fontSize: AppThemeTokens.fontSizeXl,
          fontWeight: FontWeight.w700,
          fontFamily: AppThemeTokens.fontFamily,
        ),
        contentTextStyle: const TextStyle(
          color: AppThemeLightTokens.textMuted,
          fontSize: AppThemeTokens.fontSizeMd,
          fontFamily: AppThemeTokens.fontFamily,
        ),
        shape: RoundedRectangleBorder(
          side: const BorderSide(color: AppThemeLightTokens.borderDark),
          borderRadius: BorderRadius.circular(AppThemeTokens.radiusXl),
        ),
      ),
      bottomSheetTheme: const BottomSheetThemeData(
        backgroundColor: AppThemeLightTokens.surfaceDark,
        modalBackgroundColor: AppThemeLightTokens.surfaceDark,
        surfaceTintColor: Colors.transparent,
        dragHandleColor: AppThemeLightTokens.borderLight,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.vertical(
            top: Radius.circular(AppThemeTokens.radiusXxl),
          ),
        ),
      ),
      inputDecorationTheme: InputDecorationTheme(
        filled: true,
        fillColor: AppThemeLightTokens.surfaceDark,
        hintStyle: const TextStyle(
          color: AppThemeLightTokens.textDim,
          fontSize: AppThemeTokens.fontSizeMd,
        ),
        labelStyle: const TextStyle(
          color: AppThemeLightTokens.textMuted,
          fontSize: AppThemeTokens.fontSizeMd,
        ),
        border: OutlineInputBorder(
          borderRadius: BorderRadius.circular(AppThemeTokens.radiusMd),
          borderSide: const BorderSide(color: AppThemeLightTokens.borderDark),
        ),
        enabledBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(AppThemeTokens.radiusMd),
          borderSide: const BorderSide(color: AppThemeLightTokens.borderDark),
        ),
        focusedBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(AppThemeTokens.radiusMd),
          borderSide: const BorderSide(
            color: AppThemeLightTokens.accentBlue,
            width: 1.5,
          ),
        ),
        errorBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(AppThemeTokens.radiusMd),
          borderSide: const BorderSide(color: AppThemeLightTokens.alertRed),
        ),
        focusedErrorBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(AppThemeTokens.radiusMd),
          borderSide: const BorderSide(
            color: AppThemeLightTokens.alertRed,
            width: 1.5,
          ),
        ),
      ),
      chipTheme: ChipThemeData(
        backgroundColor: AppThemeLightTokens.surfaceDark,
        selectedColor: AppThemeLightTokens.accentBlueSoft,
        disabledColor: AppThemeLightTokens.urgencyOff,
        side: const BorderSide(color: AppThemeLightTokens.borderDark),
        labelStyle: const TextStyle(
          color: AppThemeLightTokens.textMain,
          fontSize: AppThemeTokens.fontSizeXs,
          fontWeight: FontWeight.w600,
        ),
        secondaryLabelStyle: const TextStyle(
          color: AppThemeLightTokens.accentBlueSoftFg,
          fontSize: AppThemeTokens.fontSizeXs,
          fontWeight: FontWeight.w600,
        ),
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(AppThemeTokens.radiusPill),
        ),
      ),
      dividerColor: AppThemeLightTokens.borderDark,
      fontFamily: AppThemeTokens.fontFamily,
      extensions: const <ThemeExtension<dynamic>>[MissionControlPalette.light],
    );
  }

  static ThemeData get darkTheme {
    return ThemeData(
      brightness: Brightness.dark,
      scaffoldBackgroundColor: bgDark,
      primaryColor: accentBlue,
      colorScheme: const ColorScheme.dark(
        primary: accentBlue,
        onPrimary: AppThemeTokens.textWhite,
        secondary: accentBlue,
        onSecondary: AppThemeTokens.textWhite,
        surface: surfaceDark,
        onSurface: textMain,
        error: alertRed,
        onError: AppThemeTokens.textWhite,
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
          foregroundColor: AppThemeTokens.textWhite,
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(AppThemeTokens.radiusMd),
          ),
          textStyle: const TextStyle(fontWeight: FontWeight.w600),
        ),
      ),
      snackBarTheme: SnackBarThemeData(
        backgroundColor: AppThemeTokens.surfaceCard,
        contentTextStyle: const TextStyle(
          color: AppThemeTokens.textMain,
          fontSize: AppThemeTokens.fontSizeSm,
          fontFamily: AppThemeTokens.fontFamily,
        ),
        actionTextColor: AppThemeTokens.accentBlueSoftFg,
        behavior: SnackBarBehavior.floating,
        elevation: AppThemeTokens.elevationMd,
        shape: RoundedRectangleBorder(
          side: const BorderSide(color: AppThemeTokens.borderDark),
          borderRadius: BorderRadius.circular(AppThemeTokens.radiusLg),
        ),
      ),
      dialogTheme: DialogThemeData(
        backgroundColor: AppThemeTokens.bgSurfaceCard,
        surfaceTintColor: Colors.transparent,
        titleTextStyle: const TextStyle(
          color: AppThemeTokens.textMain,
          fontSize: AppThemeTokens.fontSizeXl,
          fontWeight: FontWeight.w700,
          fontFamily: AppThemeTokens.fontFamily,
        ),
        contentTextStyle: const TextStyle(
          color: AppThemeTokens.textMuted,
          fontSize: AppThemeTokens.fontSizeMd,
          fontFamily: AppThemeTokens.fontFamily,
        ),
        shape: RoundedRectangleBorder(
          side: const BorderSide(color: AppThemeTokens.borderDark),
          borderRadius: BorderRadius.circular(AppThemeTokens.radiusXl),
        ),
      ),
      bottomSheetTheme: const BottomSheetThemeData(
        backgroundColor: AppThemeTokens.surfaceDark,
        modalBackgroundColor: AppThemeTokens.surfaceDark,
        surfaceTintColor: Colors.transparent,
        dragHandleColor: AppThemeTokens.borderLight,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.vertical(
            top: Radius.circular(AppThemeTokens.radiusXxl),
          ),
        ),
      ),
      inputDecorationTheme: InputDecorationTheme(
        filled: true,
        fillColor: AppThemeTokens.surfaceCard,
        hintStyle: const TextStyle(
          color: AppThemeTokens.textDim,
          fontSize: AppThemeTokens.fontSizeMd,
        ),
        labelStyle: const TextStyle(
          color: AppThemeTokens.textMuted,
          fontSize: AppThemeTokens.fontSizeMd,
        ),
        border: OutlineInputBorder(
          borderRadius: BorderRadius.circular(AppThemeTokens.radiusMd),
          borderSide: const BorderSide(color: AppThemeTokens.borderDark),
        ),
        enabledBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(AppThemeTokens.radiusMd),
          borderSide: const BorderSide(color: AppThemeTokens.borderDark),
        ),
        focusedBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(AppThemeTokens.radiusMd),
          borderSide: const BorderSide(
            color: AppThemeTokens.accentBlue,
            width: 1.5,
          ),
        ),
        errorBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(AppThemeTokens.radiusMd),
          borderSide: const BorderSide(color: AppThemeTokens.alertRed),
        ),
        focusedErrorBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(AppThemeTokens.radiusMd),
          borderSide: const BorderSide(
            color: AppThemeTokens.alertRed,
            width: 1.5,
          ),
        ),
      ),
      chipTheme: ChipThemeData(
        backgroundColor: AppThemeTokens.surfaceDark,
        selectedColor: AppThemeTokens.accentBlueSoft,
        disabledColor: AppThemeTokens.urgencyOff,
        side: const BorderSide(color: AppThemeTokens.borderDark),
        labelStyle: const TextStyle(
          color: AppThemeTokens.textMain,
          fontSize: AppThemeTokens.fontSizeXs,
          fontWeight: FontWeight.w600,
        ),
        secondaryLabelStyle: const TextStyle(
          color: AppThemeTokens.accentBlueSoftFg,
          fontSize: AppThemeTokens.fontSizeXs,
          fontWeight: FontWeight.w600,
        ),
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(AppThemeTokens.radiusPill),
        ),
      ),
      dividerColor: borderDark,
      fontFamily: AppThemeTokens.fontFamily,
      extensions: const <ThemeExtension<dynamic>>[MissionControlPalette.dark],
    );
  }
}

enum MissionControlFeedbackTone {
  success,
  warning,
  error,
  info,
}

class MissionControlSnackBar {
  const MissionControlSnackBar._();

  static Color backgroundFor(
    MissionControlFeedbackTone tone,
    MissionControlPalette palette,
  ) {
    switch (tone) {
      case MissionControlFeedbackTone.success:
        return palette.healthy;
      case MissionControlFeedbackTone.warning:
        return palette.urgencyDegraded;
      case MissionControlFeedbackTone.error:
        return palette.urgencyExtreme;
      case MissionControlFeedbackTone.info:
        return palette.surfaceElevated;
    }
  }

  static Color foregroundFor(
    MissionControlFeedbackTone tone,
    MissionControlPalette palette,
  ) {
    switch (tone) {
      case MissionControlFeedbackTone.success:
      case MissionControlFeedbackTone.warning:
      case MissionControlFeedbackTone.error:
        return palette.onAccent;
      case MissionControlFeedbackTone.info:
        return palette.textPrimary;
    }
  }

  static SnackBar build(
    BuildContext context, {
    required String message,
    MissionControlFeedbackTone tone = MissionControlFeedbackTone.info,
    Duration duration = const Duration(seconds: 4),
    SnackBarAction? action,
  }) {
    final palette = MissionControlTheme.paletteOf(context);
    final bg = backgroundFor(tone, palette);
    final fg = foregroundFor(tone, palette);
    return SnackBar(
      backgroundColor: bg,
      duration: duration,
      action: action,
      content: Text(
        message,
        style: TextStyle(color: fg),
      ),
    );
  }

  static ScaffoldFeatureController<SnackBar, SnackBarClosedReason>? show(
    BuildContext context, {
    required String message,
    MissionControlFeedbackTone tone = MissionControlFeedbackTone.info,
    Duration duration = const Duration(seconds: 4),
    SnackBarAction? action,
    bool replaceCurrent = false,
  }) {
    if (!context.mounted) return null;
    final messenger = ScaffoldMessenger.maybeOf(context);
    if (messenger == null) return null;
    if (replaceCurrent) {
      messenger.hideCurrentSnackBar();
    }
    return messenger.showSnackBar(
      build(
        context,
        message: message,
        tone: tone,
        duration: duration,
        action: action,
      ),
    );
  }
}

enum MissionControlTonalTone {
  extreme,
  high,
  medium,
  low,
  subtle,
  healthy,
}

@immutable
class MissionControlTonalSurface {
  final Color background;
  final Color foreground;
  final Color border;

  const MissionControlTonalSurface({
    required this.background,
    required this.foreground,
    required this.border,
  });

  static MissionControlTonalSurface of(
    MissionControlTonalTone tone,
    MissionControlPalette palette,
  ) {
    switch (tone) {
      case MissionControlTonalTone.extreme:
        return MissionControlTonalSurface(
          background: palette.urgencyExtremeSoft,
          foreground: palette.onUrgencyExtremeSoft,
          border: palette.urgencyExtreme,
        );
      case MissionControlTonalTone.high:
        return MissionControlTonalSurface(
          background: palette.urgencyHighSoft,
          foreground: palette.onUrgencyHighSoft,
          border: palette.urgencyHigh,
        );
      case MissionControlTonalTone.medium:
        return MissionControlTonalSurface(
          background: palette.urgencyMediumSoft,
          foreground: palette.onUrgencyMediumSoft,
          border: palette.alertAmber,
        );
      case MissionControlTonalTone.low:
        return MissionControlTonalSurface(
          background: palette.urgencyLowSoft,
          foreground: palette.onUrgencyLowSoft,
          border: palette.urgencyLow,
        );
      case MissionControlTonalTone.subtle:
        return MissionControlTonalSurface(
          background: palette.urgencySubtleSoft,
          foreground: palette.onUrgencySubtleSoft,
          border: palette.urgencySubtle,
        );
      case MissionControlTonalTone.healthy:
        return MissionControlTonalSurface(
          background: palette.healthySoft,
          foreground: palette.onHealthySoft,
          border: palette.healthy,
        );
    }
  }

  static MissionControlTonalSurface forSeverity(
    String severity,
    MissionControlPalette palette,
  ) {
    switch (severity.trim().toLowerCase()) {
      case 'extreme':
      case 'critical':
        return of(MissionControlTonalTone.extreme, palette);
      case 'severe':
      case 'high':
      case 'urgent':
        return of(MissionControlTonalTone.high, palette);
      case 'moderate':
      case 'medium':
      case 'standard':
        return of(MissionControlTonalTone.medium, palette);
      case 'minor':
      case 'low':
        return of(MissionControlTonalTone.low, palette);
      default:
        return of(MissionControlTonalTone.subtle, palette);
    }
  }
}
