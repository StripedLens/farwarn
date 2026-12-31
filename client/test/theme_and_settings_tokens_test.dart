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
import 'package:region_alerts_client/screens/alarm_overlay_screen.dart';
import 'package:region_alerts_client/screens/alert_detail_screen.dart';
import 'package:region_alerts_client/screens/facility_list_screen.dart';
import 'package:region_alerts_client/screens/map_screen.dart';
import 'package:region_alerts_client/screens/settings_screen.dart';
import 'package:region_alerts_client/services/auth_service.dart';
import 'package:region_alerts_client/services/database_service.dart';
import 'package:region_alerts_client/services/notification_service.dart';
import 'package:region_alerts_client/services/theme_controller.dart';
import 'package:region_alerts_client/theme.dart';
import 'package:region_alerts_client/utils/notification_formatter.dart';
import 'package:region_alerts_client/widgets/stitch_alert_card.dart';
import 'package:region_alerts_client/widgets/sync_status_banner.dart';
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
      final emptyTitle = tester.widget<Text>(find.text('No Facilities Cached'));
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

  group('Centralized ThemeData component themes & WCAG 2.1 feedback contrast',
      () {
    test(
        'lightTheme and darkTheme define all five component themes aligned to MissionControlPalette',
        () {
      final themes = <String, (ThemeData, MissionControlPalette)>{
        'dark': (MissionControlTheme.darkTheme, MissionControlPalette.dark),
        'light': (MissionControlTheme.lightTheme, MissionControlPalette.light),
      };

      for (final entry in themes.entries) {
        final name = entry.key;
        final (theme, palette) = entry.value;

        expect(palette.urgencyDegraded, const Color(0xFFB45309),
            reason: '[$name] urgencyDegraded token mismatch');
        expect(MissionControlTheme.urgencyDegraded, const Color(0xFFB45309));

        // 1. SnackBarThemeData
        final snack = theme.snackBarTheme;
        expect(snack.backgroundColor, palette.surfaceElevated,
            reason: '[$name] snackBarTheme.backgroundColor');
        expect(snack.contentTextStyle?.color, palette.textPrimary,
            reason: '[$name] snackBarTheme.contentTextStyle.color');
        expect(snack.actionTextColor, isNotNull,
            reason: '[$name] snackBarTheme.actionTextColor');
        expect(snack.behavior, SnackBarBehavior.floating);
        expect(snack.shape, isNotNull);
        expect(
          _contrastRatio(
              snack.contentTextStyle!.color!, snack.backgroundColor!),
          greaterThanOrEqualTo(4.5),
          reason: '[$name] snackBarTheme content contrast',
        );
        expect(
          _contrastRatio(snack.actionTextColor!, snack.backgroundColor!),
          greaterThanOrEqualTo(4.5),
          reason: '[$name] snackBarTheme action contrast',
        );

        // 2. DialogThemeData
        final dialog = theme.dialogTheme;
        expect(dialog.backgroundColor, isNotNull,
            reason: '[$name] dialogTheme.backgroundColor');
        expect(dialog.titleTextStyle?.color, palette.textPrimary,
            reason: '[$name] dialogTheme.titleTextStyle.color');
        expect(dialog.contentTextStyle?.color, palette.textSecondary,
            reason: '[$name] dialogTheme.contentTextStyle.color');
        expect(dialog.shape, isNotNull);
        expect(
          _contrastRatio(
              dialog.titleTextStyle!.color!, dialog.backgroundColor!),
          greaterThanOrEqualTo(4.5),
          reason: '[$name] dialogTheme title contrast',
        );
        expect(
          _contrastRatio(
              dialog.contentTextStyle!.color!, dialog.backgroundColor!),
          greaterThanOrEqualTo(4.5),
          reason: '[$name] dialogTheme content contrast',
        );

        // 3. BottomSheetThemeData
        final sheet = theme.bottomSheetTheme;
        expect(sheet.backgroundColor, palette.surface,
            reason: '[$name] bottomSheetTheme.backgroundColor');
        expect(sheet.modalBackgroundColor, palette.surface,
            reason: '[$name] bottomSheetTheme.modalBackgroundColor');
        expect(sheet.shape, isNotNull);

        // 4. InputDecorationTheme
        final input = theme.inputDecorationTheme;
        expect(input.filled, isTrue,
            reason: '[$name] inputDecorationTheme.filled');
        expect(input.fillColor, isNotNull,
            reason: '[$name] inputDecorationTheme.fillColor');
        expect(input.hintStyle?.color, palette.textDim);
        expect(input.labelStyle?.color, palette.textSecondary);
        expect(input.border, isNotNull);
        expect(input.enabledBorder, isNotNull);
        expect(input.focusedBorder, isNotNull);
        expect(input.errorBorder, isNotNull);
        expect(
          _contrastRatio(input.hintStyle!.color!, input.fillColor!),
          greaterThanOrEqualTo(4.5),
          reason: '[$name] inputDecorationTheme hint contrast',
        );

        // 5. ChipThemeData
        final chip = theme.chipTheme;
        expect(chip.backgroundColor, palette.surface,
            reason: '[$name] chipTheme.backgroundColor');
        expect(chip.selectedColor, palette.primarySoft,
            reason: '[$name] chipTheme.selectedColor');
        expect(chip.labelStyle?.color, palette.textPrimary);
        expect(chip.secondaryLabelStyle?.color, palette.onPrimarySoft);
        expect(chip.shape, isNotNull);
        expect(
          _contrastRatio(chip.labelStyle!.color!, chip.backgroundColor!),
          greaterThanOrEqualTo(4.5),
          reason: '[$name] chipTheme unselected label contrast',
        );
        expect(
          _contrastRatio(chip.secondaryLabelStyle!.color!, chip.selectedColor!),
          greaterThanOrEqualTo(4.5),
          reason: '[$name] chipTheme selected label contrast',
        );
      }

      // Verify urgencyDegraded in copyWith and lerp
      final copied = MissionControlPalette.dark
          .copyWith(urgencyDegraded: AppThemeLightTokens.urgencyHigh);
      expect(copied.urgencyDegraded, AppThemeLightTokens.urgencyHigh);
      final lerped =
          MissionControlPalette.dark.lerp(MissionControlPalette.light, 0.5);
      expect(lerped.urgencyDegraded, AppThemeTokens.urgencyDegraded);
    });

    test(
        'MissionControlSnackBar and MissionControlTonalSurface meet >= 4.5:1 contrast across both themes',
        () {
      for (final entry in <String, MissionControlPalette>{
        'dark': MissionControlPalette.dark,
        'light': MissionControlPalette.light,
      }.entries) {
        final name = entry.key;
        final palette = entry.value;

        for (final tone in MissionControlFeedbackTone.values) {
          final bg = MissionControlSnackBar.backgroundFor(tone, palette);
          final fg = MissionControlSnackBar.foregroundFor(tone, palette);
          final ratio = _contrastRatio(fg, bg);
          expect(
            ratio,
            greaterThanOrEqualTo(4.5),
            reason: '[$name] MissionControlSnackBar.$tone contrast $ratio',
          );
          if (tone == MissionControlFeedbackTone.success) {
            expect(bg, palette.healthy);
            expect(fg, palette.onAccent);
            expect(ratio, greaterThanOrEqualTo(5.4));
          } else if (tone == MissionControlFeedbackTone.warning) {
            expect(bg, palette.urgencyDegraded);
            expect(fg, palette.onAccent);
            expect(ratio, greaterThanOrEqualTo(5.0));
          } else if (tone == MissionControlFeedbackTone.error) {
            expect(bg, palette.urgencyExtreme);
            expect(fg, palette.onAccent);
          } else if (tone == MissionControlFeedbackTone.info) {
            expect(bg, palette.surfaceElevated);
            expect(fg, palette.textPrimary);
          }
        }

        for (final tone in MissionControlTonalTone.values) {
          final surface = MissionControlTonalSurface.of(tone, palette);
          final ratio = _contrastRatio(surface.foreground, surface.background);
          expect(
            ratio,
            greaterThanOrEqualTo(4.5),
            reason: '[$name] MissionControlTonalSurface.$tone contrast $ratio',
          );
        }
      }
    });

    testWidgets(
        'unstyled SnackBar and AlertDialog inherit MissionControlTheme styling in dark and light modes',
        (tester) async {
      for (final entry in <String, ThemeData>{
        'dark': MissionControlTheme.darkTheme,
        'light': MissionControlTheme.lightTheme,
      }.entries) {
        final name = entry.key;
        final theme = entry.value;

        await tester.pumpWidget(
          MaterialApp(
            key: ValueKey('snackbar-dialog-$name'),
            theme: theme,
            home: Builder(
              builder: (context) => Scaffold(
                body: Column(
                  children: [
                    ElevatedButton(
                      onPressed: () {
                        ScaffoldMessenger.of(context).showSnackBar(
                          const SnackBar(
                              content: Text('Alert preferences saved.')),
                        );
                      },
                      child: const Text('Show Snack'),
                    ),
                    ElevatedButton(
                      onPressed: () {
                        showDialog<void>(
                          context: context,
                          builder: (_) => const AlertDialog(
                            title: Text('Sign Out?'),
                            content: Text('Cached alerts will be cleared.'),
                          ),
                        );
                      },
                      child: const Text('Show Dialog'),
                    ),
                  ],
                ),
              ),
            ),
          ),
        );

        await tester.tap(find.text('Show Snack'));
        await tester.pumpAndSettle();

        final snackTheme = Theme.of(
          tester.element(find.text('Alert preferences saved.')),
        ).snackBarTheme;
        expect(snackTheme.backgroundColor, theme.snackBarTheme.backgroundColor,
            reason: '[$name] unstyled SnackBar background');
        expect(
          _contrastRatio(
            snackTheme.contentTextStyle!.color!,
            snackTheme.backgroundColor!,
          ),
          greaterThanOrEqualTo(4.5),
          reason: '[$name] unstyled SnackBar contrast',
        );

        await tester.tap(find.text('Show Dialog'));
        await tester.pumpAndSettle();

        final dialogTheme = Theme.of(
          tester.element(find.text('Sign Out?')),
        ).dialogTheme;
        expect(dialogTheme.backgroundColor, theme.dialogTheme.backgroundColor,
            reason: '[$name] unstyled AlertDialog background');
        expect(
          _contrastRatio(
            dialogTheme.titleTextStyle!.color!,
            dialogTheme.backgroundColor!,
          ),
          greaterThanOrEqualTo(4.5),
          reason: '[$name] unstyled AlertDialog title contrast',
        );
        expect(
          _contrastRatio(
            dialogTheme.contentTextStyle!.color!,
            dialogTheme.backgroundColor!,
          ),
          greaterThanOrEqualTo(4.5),
          reason: '[$name] unstyled AlertDialog content contrast',
        );
      }
    });

    testWidgets(
        'AlertTornadoVerificationBadge and StitchHazardIconBadge meet >= 4.5:1 contrast across all tiers in dark and light modes',
        (tester) async {
      final now = DateTime.now();
      final severities = <String>[
        'Extreme',
        'Severe',
        'Moderate',
        'Minor',
        'Unknown',
      ];

      HazardAlert makeAlert({
        required String severity,
        String event = 'Severe Thunderstorm Warning',
        Map<String, dynamic>? telemetry,
        String description = '',
      }) {
        return HazardAlert(
          id: 'badge-$severity-${telemetry?.values.join('-') ?? ''}',
          event: event,
          severity: severity,
          urgency: 'Immediate',
          certainty: 'Observed',
          headline: '$event for Tulsa County',
          description: description,
          areaDesc: 'Tulsa County',
          instruction: 'Take shelter.',
          effective: now.subtract(const Duration(minutes: 5)),
          expires: now.add(const Duration(minutes: 30)),
          sourceFeed: 'nws',
          telemetry: telemetry,
        );
      }

      for (final entry in <String, ThemeData>{
        'dark': MissionControlTheme.darkTheme,
        'light': MissionControlTheme.lightTheme,
      }.entries) {
        final name = entry.key;
        final theme = entry.value;

        // Verify StitchHazardIconBadge across all 5 severity tiers
        for (final severity in severities) {
          await tester.pumpWidget(
            MaterialApp(
              theme: theme,
              home: Scaffold(
                body: StitchHazardIconBadge(
                  alert: makeAlert(severity: severity),
                ),
              ),
            ),
          );

          final container = tester.widget<Container>(find.descendant(
            of: find.byType(StitchHazardIconBadge),
            matching: find.byType(Container),
          ));
          final bg = (container.decoration! as BoxDecoration).color!;
          final icon = tester.widget<Icon>(find.descendant(
            of: find.byType(StitchHazardIconBadge),
            matching: find.byType(Icon),
          ));
          expect(
            _contrastRatio(icon.color!, bg),
            greaterThanOrEqualTo(4.5),
            reason: '[$name] StitchHazardIconBadge($severity) contrast',
          );
        }

        // Verify AlertTornadoVerificationBadge for verified, emergency, and radar
        final tornadoAlerts = <String, HazardAlert>{
          'verified': makeAlert(
            severity: 'Extreme',
            event: 'Tornado Warning',
            telemetry: const {'tornadoClassification': 'verified'},
          ),
          'emergency': makeAlert(
            severity: 'Extreme',
            event: 'Tornado Warning',
            telemetry: const {
              'tornadoClassification': 'verified',
              'tornadoDetection': 'OBSERVED',
            },
            description: 'TORNADO EMERGENCY FOR TULSA COUNTY.',
          ),
          'radar': makeAlert(
            severity: 'Extreme',
            event: 'Tornado Warning',
            telemetry: const {'tornadoClassification': 'radar'},
          ),
        };

        for (final tEntry in tornadoAlerts.entries) {
          await tester.pumpWidget(
            MaterialApp(
              theme: theme,
              home: Scaffold(
                body: AlertTornadoVerificationBadge(alert: tEntry.value),
              ),
            ),
          );

          final container = tester
              .widgetList<Container>(find.descendant(
            of: find.byType(AlertTornadoVerificationBadge),
            matching: find.byType(Container),
          ))
              .firstWhere((c) {
            final dec = c.decoration;
            return dec is BoxDecoration && dec.border != null;
          });
          final bg = (container.decoration! as BoxDecoration).color!;
          final text = tester.widget<Text>(find.descendant(
            of: find.byType(AlertTornadoVerificationBadge),
            matching: find.byType(Text),
          ));
          expect(
            _contrastRatio(text.style!.color!, bg),
            greaterThanOrEqualTo(4.5),
            reason:
                '[$name] AlertTornadoVerificationBadge(${tEntry.key}) contrast',
          );
        }
      }
    });

    testWidgets(
        'AlertSyncStatusBanner degraded and auth banners, AlarmOverlayScreen IMPACT badge, and AlertDetailScreen expired badge meet >= 4.5:1 contrast in dark and light modes',
        (tester) async {
      final now = DateTime.now();
      const degradedResult = AlertFetchResult(
        alerts: [],
        source: AlertDataSource.live,
        failureCategory: AlertFetchFailureKind.none,
        feedStatus: FeedStatusSnapshot(
          feeds: {
            'nws': FeedProviderStatus(
              key: 'nws',
              ok: false,
              status: 'degraded',
              unreachableMins: 12,
            ),
            'usgs': FeedProviderStatus(
              key: 'usgs',
              ok: true,
              status: 'ok',
            ),
          },
        ),
      );
      const authResult = AlertFetchResult(
        alerts: [],
        source: AlertDataSource.unavailable,
        failureCategory: AlertFetchFailureKind.auth,
        errorMessage: 'Credentials expired.',
      );

      final expiredAlert = HazardAlert(
        id: 'expired-1',
        event: 'Severe Thunderstorm Warning',
        severity: 'Severe',
        urgency: 'Immediate',
        certainty: 'Observed',
        headline: 'Severe Thunderstorm Warning',
        description: 'Storm moving east.',
        areaDesc: 'Tulsa County',
        instruction: 'Stay indoors.',
        effective: now.subtract(const Duration(hours: 2)),
        expires: now.subtract(const Duration(minutes: 12)),
        sourceFeed: 'nws',
        affectedFacilityIds: const ['fac-1'],
      );
      final activeAlarmAlert = HazardAlert(
        id: 'alarm-1',
        event: 'Tornado Warning',
        severity: 'Extreme',
        urgency: 'Immediate',
        certainty: 'Observed',
        headline: 'Tornado Warning for Tulsa County',
        description: 'Take shelter immediately.',
        areaDesc: 'Tulsa County',
        instruction: 'Move to basement.',
        effective: now.subtract(const Duration(minutes: 5)),
        expires: now.add(const Duration(minutes: 30)),
        sourceFeed: 'nws',
        affectedFacilityIds: const ['fac-1'],
      );

      for (final entry in <String, ThemeData>{
        'dark': MissionControlTheme.darkTheme,
        'light': MissionControlTheme.lightTheme,
      }.entries) {
        final name = entry.key;
        final theme = entry.value;

        // 1. Degraded feed banner
        await tester.pumpWidget(
          MaterialApp(
            theme: theme,
            home: Scaffold(
              body: AlertSyncStatusBanner(
                result: degradedResult,
                onRetry: () {},
              ),
            ),
          ),
        );
        final degradedBox = tester
            .widget<Container>(find.byKey(const Key('degraded_feed_banner')));
        final degradedBg = (degradedBox.decoration! as BoxDecoration).color!;
        final degradedTitle = tester.widget<Text>(
          find.text('Coverage Degraded — 1 of 2 Feeds Unreachable'),
        );
        expect(
          _contrastRatio(degradedTitle.style!.color!, degradedBg),
          greaterThanOrEqualTo(4.5),
          reason: '[$name] degraded feed banner title contrast',
        );

        // 2. Auth failure banner
        await tester.pumpWidget(
          MaterialApp(
            theme: theme,
            home: Scaffold(
              body: AlertSyncStatusBanner(
                result: authResult,
                onRetry: () {},
              ),
            ),
          ),
        );
        final authTitleFinder = find.text('Authentication Required');
        final authTitle = tester.widget<Text>(authTitleFinder);
        final authContainer = tester
            .widgetList<Container>(find.descendant(
          of: find.byType(AlertSyncStatusBanner),
          matching: find.byType(Container),
        ))
            .firstWhere((c) {
          final dec = c.decoration;
          return dec is BoxDecoration && dec.color != null;
        });
        final authBg = (authContainer.decoration! as BoxDecoration).color!;
        expect(
          _contrastRatio(authTitle.style!.color!, authBg),
          greaterThanOrEqualTo(4.5),
          reason: '[$name] auth failure banner title contrast',
        );

        // 3. AlarmOverlayScreen IMPACT badge
        final alarmEvent = ActiveAlarmEvent(
          alert: activeAlarmAlert,
          tierKey: AlertTierKey.critical,
          tierConfig:
              MobileAlertProfile.defaults().tiers[AlertTierKey.critical]!,
        );
        final alarmNotifier = ValueNotifier<ActiveAlarmEvent?>(alarmEvent);
        addTearDown(alarmNotifier.dispose);
        await tester.pumpWidget(
          MaterialApp(
            theme: theme,
            home: AlarmOverlayScreen(
              alarmEvent: alarmEvent,
              alarmListenable: alarmNotifier,
              loadFacilities: () async => const [
                Facility(
                  id: 'fac-1',
                  name: 'Tulsa Ops Center',
                  lat: 36.1540,
                  lon: -95.9928,
                  state: 'OK',
                ),
              ],
            ),
          ),
        );
        await tester.pumpAndSettle();
        final impactText = tester.widget<Text>(find.text('IMPACT'));
        final impactContainer = tester.widget<Container>(find
            .ancestor(
              of: find.text('IMPACT'),
              matching: find.byType(Container),
            )
            .first);
        final impactBg = (impactContainer.decoration! as BoxDecoration).color!;
        expect(
          _contrastRatio(impactText.style!.color!, impactBg),
          greaterThanOrEqualTo(4.5),
          reason: '[$name] AlarmOverlayScreen IMPACT badge contrast',
        );

        // 4. AlertDetailScreen expired alert badge
        await tester.pumpWidget(
          MaterialApp(
            theme: theme,
            home: AlertDetailScreen(alert: expiredAlert),
          ),
        );
        await tester.pump();
        final expiredFinder = find.textContaining('Expired ');
        expect(expiredFinder, findsOneWidget);
        final expiredText = tester.widget<Text>(expiredFinder.first);
        final expiredContainer = tester.widget<Container>(find
            .ancestor(
              of: expiredFinder.first,
              matching: find.byType(Container),
            )
            .first);
        final expiredBg =
            (expiredContainer.decoration! as BoxDecoration).color!;
        expect(
          _contrastRatio(expiredText.style!.color!, expiredBg),
          greaterThanOrEqualTo(4.5),
          reason: '[$name] AlertDetailScreen expired badge contrast',
        );
      }
    });

    testWidgets(
        'FacilityListScreen selected Threatened Only FilterChip meets >= 4.5:1 contrast in dark and light modes',
        (tester) async {
      sqfliteFfiInit();
      final db =
          await databaseFactoryFfiNoIsolate.openDatabase(inMemoryDatabasePath);
      await DatabaseService.instance.setDatabaseForTesting(db);
      SharedPreferences.setMockInitialValues(<String, Object>{});
      FlutterSecureStorage.setMockInitialValues(<String, String>{});

      await DatabaseService.instance.saveCatalog(
        const MissionCatalog(
          version: 1,
          timestamp: '2026-01-01T00:00:00Z',
          facilities: <Facility>[
            Facility(
              id: 'fac-threat-1',
              name: 'Tulsa Ops Center',
              lat: 36.1540,
              lon: -95.9928,
              state: 'OK',
            ),
          ],
          groups: [],
        ),
      );

      try {
        for (final entry in <String, ThemeData>{
          'dark': MissionControlTheme.darkTheme,
          'light': MissionControlTheme.lightTheme,
        }.entries) {
          final name = entry.key;
          final theme = entry.value;

          await tester.pumpWidget(
            MaterialApp(
              theme: theme,
              home: FacilityListScreen(key: ValueKey('chip-$name')),
            ),
          );
          await tester.runAsync(
              () => Future<void>.delayed(const Duration(milliseconds: 50)));
          await tester.pumpAndSettle();

          final chipFinder =
              find.byKey(const Key('facility_filter_threatened_only'));
          expect(chipFinder, findsOneWidget);

          await tester.tap(chipFinder);
          await tester.pumpAndSettle();

          final chip = tester.widget<FilterChip>(chipFinder);
          expect(chip.selected, isTrue);
          expect(
            _contrastRatio(chip.labelStyle!.color!, chip.selectedColor!),
            greaterThanOrEqualTo(4.5),
            reason: '[$name] selected Threatened Only chip contrast',
          );
        }
      } finally {
        await DatabaseService.instance.setDatabaseForTesting(null);
        await db.close();
      }
    });
  });
}
