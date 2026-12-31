import 'dart:io';
import 'dart:math' as math;

import 'package:material_ui/material_ui.dart';
import 'package:flutter/services.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:region_alerts_client/design_tokens.g.dart';
import 'package:region_alerts_client/main.dart';
import 'package:region_alerts_client/models/alert.dart';
import 'package:region_alerts_client/models/alert_fetch_result.dart';
import 'package:region_alerts_client/models/alert_tier.dart';
import 'package:region_alerts_client/models/catalog.dart';
import 'package:region_alerts_client/models/facility.dart';
import 'package:region_alerts_client/screens/facility_list_screen.dart';
import 'package:region_alerts_client/screens/map_screen.dart';
import 'package:region_alerts_client/screens/settings_screen.dart';
import 'package:region_alerts_client/services/alert_store.dart';
import 'package:region_alerts_client/services/auth_service.dart';
import 'package:region_alerts_client/services/database_service.dart';
import 'package:region_alerts_client/services/facility_store.dart';
import 'package:region_alerts_client/services/notification_service.dart';
import 'package:region_alerts_client/services/theme_controller.dart';
import 'package:region_alerts_client/theme.dart';
import 'package:region_alerts_client/utils/notification_formatter.dart';
import 'package:region_alerts_client/widgets/farwarn_app_bar.dart';
import 'package:region_alerts_client/widgets/stitch_alert_card.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:sqflite_common_ffi/sqflite_ffi.dart';

double _contrastRatio(Color a, Color b) {
  final la = a.computeLuminance();
  final lb = b.computeLuminance();
  final lighter = math.max(la, lb);
  final darker = math.min(la, lb);
  return (lighter + 0.05) / (darker + 0.05);
}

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
          AppThemeTokens.levelUrgent);
      expect(MissionControlTheme.tierColor(AlertTierKey.standard),
          AppThemeTokens.levelStandard);
      expect(MissionControlTheme.tierColor(AlertTierKey.subtle),
          AppThemeTokens.levelSubtle);
      expect(MissionControlTheme.tierColor(AlertTierKey.off),
          AppThemeTokens.levelOff);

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
          AppThemeTokens.levelUrgent);
      expect(resolveLevelAccentColor(AlertTierKey.standard, 'new'),
          AppThemeTokens.levelStandard);
      expect(resolveLevelAccentColor(AlertTierKey.subtle, 'new'),
          AppThemeTokens.levelSubtle);
      expect(resolveLevelAccentColor(AlertTierKey.off, 'new'),
          AppThemeTokens.levelOff);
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

    test('lightTheme uses Inter fontFamily across textTheme styles', () {
      final light = MissionControlTheme.lightTheme;
      final textTheme = light.textTheme;
      expect(textTheme.bodyLarge?.fontFamily, AppThemeTokens.fontFamily);
      expect(textTheme.bodyMedium?.fontFamily, AppThemeTokens.fontFamily);
      expect(textTheme.bodySmall?.fontFamily, AppThemeTokens.fontFamily);
      expect(textTheme.titleMedium?.fontFamily, AppThemeTokens.fontFamily);
      expect(textTheme.labelMedium?.fontFamily, AppThemeTokens.fontFamily);
    });

    test(
        'shared theme helpers resolve Daylight Field light tokens with palette parameter and preserve dark defaults',
        () {
      const lightPalette = MissionControlPalette.light;
      const darkPalette = MissionControlPalette.dark;

      final lightMono =
          MissionControlTheme.monoStyle(fontSize: 12, palette: lightPalette);
      final defaultMono = MissionControlTheme.monoStyle(fontSize: 12);
      expect(lightMono.color, lightPalette.textSecondary);
      expect(defaultMono.color, darkPalette.textSecondary);

      expect(
        MissionControlTheme.tierColor(AlertTierKey.critical,
            palette: lightPalette),
        lightPalette.urgencyExtreme,
      );
      expect(
        MissionControlTheme.tierSoftBg(AlertTierKey.critical,
            palette: lightPalette),
        lightPalette.urgencyExtremeSoft,
      );
      expect(
        MissionControlTheme.tierSoftFg(AlertTierKey.critical,
            palette: lightPalette),
        lightPalette.onUrgencyExtremeSoft,
      );
      expect(
        MissionControlTheme.tierColor(AlertTierKey.standard,
            palette: lightPalette),
        lightPalette.levelStandard,
      );

      expect(
        MissionControlTheme.severityUrgencyColor('Extreme',
            palette: lightPalette),
        lightPalette.urgencyExtreme,
      );
      expect(
        MissionControlTheme.severitySoftBg('Severe', palette: lightPalette),
        lightPalette.urgencyHighSoft,
      );
      expect(
        MissionControlTheme.severitySoftFg('Moderate', palette: lightPalette),
        lightPalette.onUrgencyMediumSoft,
      );
      expect(
        MissionControlTheme.severitySoftFg('Minor', palette: lightPalette),
        lightPalette.onUrgencyLowSoft,
      );
    });

    test(
        'UI files contain zero static MissionControlTheme or AppThemeTokens color references',
        () {
      const allowedThemeMembers = <String>{
        'paletteOf',
        'lightTheme',
        'darkTheme',
        'monoStyle',
        'tierColor',
        'tierSoftBg',
        'tierSoftFg',
        'severityUrgencyColor',
        'severitySoftBg',
        'severitySoftFg',
      };
      const allowedTokenPrefixes = <String>[
        'radius',
        'fontSize',
        'fontFamily',
        'elevation',
        'z',
        'minTouchTarget',
      ];

      final files = <File>[
        File('lib/main.dart'),
        ...Directory('lib/screens')
            .listSync()
            .whereType<File>()
            .where((f) => f.path.endsWith('.dart')),
        ...Directory('lib/widgets')
            .listSync()
            .whereType<File>()
            .where((f) => f.path.endsWith('.dart')),
      ];

      final themeRegex = RegExp(r'MissionControlTheme\.([A-Za-z0-9_]+)');
      final tokenRegex = RegExp(r'AppThemeTokens\.([A-Za-z0-9_]+)');
      final violations = <String>[];

      for (final file in files) {
        final lines = file.readAsLinesSync();
        for (var i = 0; i < lines.length; i++) {
          final line = lines[i];
          for (final match in themeRegex.allMatches(line)) {
            final member = match.group(1)!;
            if (!allowedThemeMembers.contains(member)) {
              violations
                  .add('${file.path}:${i + 1}: MissionControlTheme.$member');
            }
          }
          for (final match in tokenRegex.allMatches(line)) {
            final member = match.group(1)!;
            final isAllowed = allowedTokenPrefixes.any(member.startsWith);
            if (!isAllowed) {
              violations.add('${file.path}:${i + 1}: AppThemeTokens.$member');
            }
          }
        }
      }

      expect(
        violations,
        isEmpty,
        reason:
            'Found static dark color references in UI files:\n${violations.join('\n')}',
      );
    });
  });

  group('Daylight Field light-mode widget rendering', () {
    late Database testDb;

    setUpAll(() async {
      TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger
          .setMockMethodCallHandler(
              const MethodChannel('xyz.luan/audioplayers.global'),
              (call) async => null);
      TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger
          .setMockMethodCallHandler(
              const MethodChannel('xyz.luan/audioplayers'), (call) async {
        if (call.method == 'create' && call.arguments is Map) {
          final playerId = (call.arguments as Map)['playerId']?.toString();
          if (playerId != null) {
            TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger
                .setMockMethodCallHandler(
                    MethodChannel('xyz.luan/audioplayers/events/$playerId'),
                    (c) async => null);
          }
        }
        return null;
      });
      sqfliteFfiInit();
      testDb =
          await databaseFactoryFfiNoIsolate.openDatabase(inMemoryDatabasePath);
      await DatabaseService.instance.setDatabaseForTesting(testDb);
    });

    setUp(() async {
      SharedPreferences.setMockInitialValues(<String, Object>{});
      FlutterSecureStorage.setMockInitialValues(<String, String>{});
      AuthService.instance.userNotifier.value = null;
      AuthService.instance.clearMessage();
      AuthService.instance.isSyncingNotifier.value = false;
      await testDb.delete('facilities');
      await testDb.delete('facility_groups');
      await testDb.delete('cached_alerts');
      await testDb.delete('sync_meta');
    });

    tearDownAll(() async {
      await DatabaseService.instance.setDatabaseForTesting(null);
      await testDb.close();
    });

    testWidgets(
        'StitchConsolidatedAlertCard renders Daylight Field light card surface and WCAG AA text contrast',
        (tester) async {
      final facilities = <Facility>[
        const Facility(
          id: 'fac-1',
          name: 'Dallas DC',
          lat: 32.7767,
          lon: -96.7970,
          state: 'TX',
        ),
      ];
      final alert = HazardAlert(
        id: 'light-card-1',
        event: 'Tornado Warning',
        severity: 'Extreme',
        urgency: 'Immediate',
        certainty: 'Observed',
        headline: 'Tornado Warning for Dallas County',
        description: 'Take shelter immediately.',
        areaDesc: 'Dallas County',
        instruction: 'Move to an interior room.',
        effective: DateTime.now().subtract(const Duration(minutes: 5)),
        expires: DateTime.now().add(const Duration(minutes: 30)),
        sourceFeed: 'nws',
        affectedFacilityIds: const ['fac-1'],
      );

      await tester.pumpWidget(
        MaterialApp(
          theme: MissionControlTheme.lightTheme,
          home: Scaffold(
            body: StitchConsolidatedAlertCard(
              alert: alert,
              facilities: facilities,
              onTap: () {},
            ),
          ),
        ),
      );

      final titleWidget = tester.widget<Text>(find.text('Tornado Warning'));
      expect(titleWidget.style?.color, MissionControlPalette.light.textPrimary);

      final cardContainer =
          tester.widgetList<Container>(find.byType(Container)).firstWhere((c) {
        final dec = c.decoration;
        return dec is BoxDecoration &&
            dec.color == MissionControlPalette.light.shadeCard;
      });
      final cardBg = (cardContainer.decoration! as BoxDecoration).color!;
      expect(cardBg, AppThemeLightTokens.bgShadeCard);
      expect(
        _contrastRatio(titleWidget.style!.color!, cardBg),
        greaterThanOrEqualTo(4.5),
      );
    });

    testWidgets(
        'FacilityListScreen renders Daylight Field light canvas and readable copy in empty and populated states',
        (tester) async {
      await tester.pumpWidget(
        MaterialApp(
          theme: MissionControlTheme.lightTheme,
          home: const FacilityListScreen(),
        ),
      );
      await tester.runAsync(
          () => Future<void>.delayed(const Duration(milliseconds: 50)));
      await tester.pumpAndSettle();

      final scaffold = tester.widget<Scaffold>(find.byType(Scaffold));
      final scaffoldBg = scaffold.backgroundColor ??
          Theme.of(tester.element(find.byType(Scaffold)))
              .scaffoldBackgroundColor;
      expect(scaffoldBg, MissionControlPalette.light.canvas);
      final emptyTitle = tester.widget<Text>(find.text('No Locations Cached'));
      expect(emptyTitle.style?.color, MissionControlPalette.light.textPrimary);

      // Populate one facility and verify card renders with light palette
      await DatabaseService.instance.saveCatalog(
        const MissionCatalog(
          version: 1,
          timestamp: '2026-01-01T00:00:00Z',
          facilities: <Facility>[
            Facility(
              id: 'fac-light-1',
              name: 'Austin Ops Center',
              lat: 30.2672,
              lon: -97.7431,
              state: 'TX',
            ),
          ],
          groups: [],
        ),
      );

      await tester.pumpWidget(
        MaterialApp(
          theme: MissionControlTheme.lightTheme,
          home: const FacilityListScreen(key: ValueKey('populated-light')),
        ),
      );
      await tester.runAsync(
          () => Future<void>.delayed(const Duration(milliseconds: 50)));
      await tester.pumpAndSettle();

      expect(find.text('Austin Ops Center'), findsOneWidget);
      final facTitleFinder = find.text('Austin Ops Center');
      final facTitle = tester.widget<Text>(facTitleFinder);
      final facTitleColor = facTitle.style?.color ??
          DefaultTextStyle.of(tester.element(facTitleFinder)).style.color;
      expect(facTitleColor, MissionControlPalette.light.textPrimary);
    });

    testWidgets(
        'SettingsScreen renders Daylight Field light canvas, cards, and primary text',
        (tester) async {
      await tester.pumpWidget(
        MaterialApp(
          theme: MissionControlTheme.lightTheme,
          home: const SettingsScreen(),
        ),
      );
      await tester.runAsync(
          () => Future<void>.delayed(const Duration(milliseconds: 50)));
      await tester.pumpAndSettle();

      final scaffold = tester.widget<Scaffold>(find.byType(Scaffold));
      final scaffoldBg = scaffold.backgroundColor ??
          Theme.of(tester.element(find.byType(Scaffold)))
              .scaffoldBackgroundColor;
      expect(scaffoldBg, MissionControlPalette.light.canvas);
      expect(find.text('Account & Sync'), findsOneWidget);
      expect(find.text('Alert & Delivery Settings'), findsOneWidget);
      final accountTitle = tester.widget<Text>(find.text('Account & Sync'));
      expect(
          accountTitle.style?.color, MissionControlPalette.light.textPrimary);
    });

    testWidgets(
        'ActiveAlertsListScreen renders Active and History views under Daylight Field lightTheme',
        (tester) async {
      await tester.pumpWidget(
        MaterialApp(
          theme: MissionControlTheme.lightTheme,
          home: const ActiveAlertsListScreen(),
        ),
      );
      await tester.runAsync(
          () => Future<void>.delayed(const Duration(milliseconds: 50)));
      await tester.pumpAndSettle();

      final scaffold = tester.widget<Scaffold>(find.byType(Scaffold));
      final scaffoldBg = scaffold.backgroundColor ??
          Theme.of(tester.element(find.byType(Scaffold)))
              .scaffoldBackgroundColor;
      expect(scaffoldBg, MissionControlPalette.light.canvas);

      // Toggle to History mode if present
      final historyFinder = find.text('History');
      if (historyFinder.evaluate().isNotEmpty) {
        await tester.tap(historyFinder);
        await tester.pumpAndSettle();
      }
      final afterScaffold = tester.widget<Scaffold>(find.byType(Scaffold));
      final afterBg = afterScaffold.backgroundColor ??
          Theme.of(tester.element(find.byType(Scaffold)))
              .scaffoldBackgroundColor;
      expect(afterBg, MissionControlPalette.light.canvas);
    });
  });

  group('FarWarnAppBar header standardization & branding', () {
    testWidgets(
        'FarWarnAppBar renders crimson shield mark, 18px bold neutral title, 1px hairline border, and WCAG contrast in dark and light themes',
        (tester) async {
      for (final entry in <MapEntry<ThemeData, MissionControlPalette>>[
        MapEntry(MissionControlTheme.darkTheme, MissionControlPalette.dark),
        MapEntry(MissionControlTheme.lightTheme, MissionControlPalette.light),
      ]) {
        await tester.pumpWidget(
          MaterialApp(
            theme: entry.key,
            home: const Scaffold(
              appBar: FarWarnAppBar(title: 'Locations'),
              body: SizedBox.shrink(),
            ),
          ),
        );
        await tester.pumpAndSettle();

        final appBar = tester.widget<AppBar>(find.byType(AppBar));
        expect(appBar.backgroundColor, entry.value.surface);
        expect(appBar.foregroundColor, entry.value.textPrimary);
        expect(
          appBar.shape,
          Border(
            bottom: BorderSide(color: entry.value.borderHairline, width: 1),
          ),
        );

        final titleText = tester.widget<Text>(find.text('Locations'));
        expect(titleText.style?.fontSize, AppThemeTokens.fontSizeXl);
        expect(titleText.style?.fontWeight, FontWeight.w700);
        expect(titleText.style?.color, entry.value.textPrimary);
        expect(
          _contrastRatio(entry.value.textPrimary, entry.value.surface),
          greaterThanOrEqualTo(4.5),
        );

        final brandImage = tester.widget<Image>(
          find.byKey(const Key('farwarn_appbar_brand_mark')),
        );
        expect(
          (brandImage.image as AssetImage).assetName,
          FarWarnAppBar.brandMarkAsset,
        );
      }
    });

    testWidgets(
        'Narrow 390px mobile layout renders Map header at >= 12px with shield mark and active siren silence button without overflow',
        (tester) async {
      tester.view.physicalSize = const Size(390, 844);
      tester.view.devicePixelRatio = 1.0;
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);

      NotificationService.instance.isSirenPlaying.value = true;
      addTearDown(() {
        NotificationService.instance.isSirenPlaying.value = false;
      });

      final alertStore = AlertStore(
        fetchAlertsFn: () async => AlertFetchResult(
          alerts: const [],
          source: AlertDataSource.live,
          failureCategory: AlertFetchFailureKind.none,
          lastSyncedAt: DateTime.now().toUtc(),
        ),
      );
      final facilityStore = FacilityStore(
        loadFacilitiesFn: () async => const [
          Facility(
            id: 'fac-1',
            name: 'Central Hub',
            lat: 33.8,
            lon: -81.1,
            state: 'SC',
          ),
        ],
      );
      addTearDown(alertStore.dispose);
      addTearDown(facilityStore.dispose);

      await tester.pumpWidget(
        MaterialApp(
          theme: MissionControlTheme.darkTheme,
          home: MapScreen(
            alertStore: alertStore,
            facilityStore: facilityStore,
          ),
        ),
      );
      await tester.pump();
      await tester.pump(const Duration(milliseconds: 200));

      expect(tester.takeException(), isNull);
      expect(find.byType(FarWarnAppBar), findsOneWidget);
      expect(
          find.byKey(const Key('farwarn_appbar_brand_mark')), findsOneWidget);
      expect(find.text('Map'), findsOneWidget);
      expect(find.byKey(const Key('map_silence_siren_button')), findsOneWidget);

      final silenceLabel = tester.widget<Text>(find.text('SILENCE'));
      expect(silenceLabel.style?.fontSize, greaterThanOrEqualTo(12.0));
    });

    testWidgets(
        'Wide layout renders crimson shield mark in NavigationRail leading without duplicating it in FarWarnAppBar',
        (tester) async {
      tester.view.physicalSize = const Size(1024, 768);
      tester.view.devicePixelRatio = 1.0;
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);

      final alertStore = AlertStore(
        fetchAlertsFn: () async => AlertFetchResult(
          alerts: const [],
          source: AlertDataSource.live,
          failureCategory: AlertFetchFailureKind.none,
          lastSyncedAt: DateTime.now().toUtc(),
        ),
      );
      final facilityStore = FacilityStore(
        loadFacilitiesFn: () async => const [
          Facility(
            id: 'fac-1',
            name: 'Central Hub',
            lat: 33.8,
            lon: -81.1,
            state: 'SC',
          ),
        ],
      );
      addTearDown(alertStore.dispose);
      addTearDown(facilityStore.dispose);

      await tester.pumpWidget(
        MaterialApp(
          theme: MissionControlTheme.darkTheme,
          home: MainNavigationShell(
            initialIndex: 1,
            alertStore: alertStore,
            facilityStore: facilityStore,
          ),
        ),
      );
      await tester.pump();
      await tester.pump(const Duration(milliseconds: 200));

      expect(find.byType(NavigationRail), findsOneWidget);
      expect(find.byKey(const Key('nav_rail_brand_mark')), findsOneWidget);
      expect(find.byKey(const Key('farwarn_appbar_brand_mark')), findsNothing);
      expect(
        find.descendant(
          of: find.byType(NavigationRail),
          matching: find.text('Locations'),
        ),
        findsOneWidget,
      );
      expect(
        find.descendant(
          of: find.byType(FarWarnAppBar),
          matching: find.text('Locations'),
        ),
        findsOneWidget,
      );
    });

    test(
        'client/lib UI files contain zero raw globe, warning, or clipboard emojis and zero FACILITY DIRECTORY headers',
        () {
      final libDir = Directory('lib');
      expect(libDir.existsSync(), isTrue);

      final violations = <String>[];
      for (final entity in libDir.listSync(recursive: true)) {
        if (entity is! File || !entity.path.endsWith('.dart')) continue;
        final normalized = entity.path.replaceAll('\\', '/');
        if (normalized == 'lib/services/notification_service.dart') continue;
        final content = entity.readAsStringSync();
        for (final forbidden in const <String>[
          '🌐',
          '⚠',
          '📋',
          'FACILITY DIRECTORY',
        ]) {
          if (content.contains(forbidden)) {
            violations.add('$normalized contains $forbidden');
          }
        }
      }

      expect(
        violations,
        isEmpty,
        reason: 'Forbidden UI emojis or legacy directory headers:\n'
            '${violations.join('\n')}',
      );
    });
  });
}
