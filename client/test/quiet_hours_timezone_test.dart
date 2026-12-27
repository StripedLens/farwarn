// client/test/quiet_hours_timezone_test.dart
// Unit and widget tests for Quiet Hours IANA timezone selection, device
// auto-detection, custom server timezone preservation, and SettingsStore sync.

import 'dart:convert';
// ignore: deprecated_member_use
import 'package:flutter/material.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:region_alerts_client/models/alert_tier.dart';
import 'package:region_alerts_client/models/unified_settings.dart';
import 'package:region_alerts_client/screens/alert_tiers_screen.dart';
import 'package:region_alerts_client/services/alert_profile_service.dart';
import 'package:region_alerts_client/services/api_service.dart';
import 'package:region_alerts_client/services/auth_service.dart';
import 'package:region_alerts_client/services/push_service.dart';
import 'package:region_alerts_client/services/settings_store.dart';
import 'package:region_alerts_client/theme.dart';
import 'package:region_alerts_client/utils/iana_timezones.dart';
import 'package:shared_preferences/shared_preferences.dart';

void main() {
  setUp(() {
    SharedPreferences.setMockInitialValues({});
    FlutterSecureStorage.setMockInitialValues({});
    AuthService.instance.userNotifier.value = null;
    AlertProfileService.instance.resetForTesting();
    SettingsStore.instance.resetForTesting();
    PushService.instance.resetForTesting();
    ApiService.getJsonOverride = null;
    ApiService.putJsonOverride = null;
    ApiService.saveMobileAlertProfileOverride = null;
    ApiService.unregisterDevicePushTokenOverride = null;
    DeviceTimeZoneDetector.overrideForTesting = null;
  });

  tearDown(() {
    FlutterSecureStorage.setMockInitialValues({});
    AuthService.instance.userNotifier.value = null;
    AlertProfileService.instance.resetForTesting();
    SettingsStore.instance.resetForTesting();
    PushService.instance.resetForTesting();
    ApiService.getJsonOverride = null;
    ApiService.putJsonOverride = null;
    ApiService.saveMobileAlertProfileOverride = null;
    ApiService.unregisterDevicePushTokenOverride = null;
    DeviceTimeZoneDetector.overrideForTesting = null;
  });

  group('IANA timezone catalog and device resolver', () {
    test('curatedIanaTimeZones covers all required US and international zones',
        () {
      final values = curatedIanaTimeZones.map((e) => e.value).toList();
      expect(
        values,
        containsAll([
          'America/New_York',
          'America/Chicago',
          'America/Denver',
          'America/Phoenix',
          'America/Los_Angeles',
          'America/Anchorage',
          'America/Adak',
          'Pacific/Honolulu',
          'America/Puerto_Rico',
          'UTC',
          'Europe/London',
          'Europe/Berlin',
          'Asia/Tokyo',
          'Australia/Sydney',
        ]),
      );
    });

    test(
        'buildTimeZoneOptions preserves custom server timezone outside curated list',
        () {
      final options = buildTimeZoneOptions('Pacific/Guam');
      expect(options.first.value, 'Pacific/Guam');
      expect(options.first.label, 'Pacific/Guam');
      expect(options.length, curatedIanaTimeZones.length + 1);

      final curatedOnly = buildTimeZoneOptions('America/Anchorage');
      expect(curatedOnly.length, curatedIanaTimeZones.length);
    });

    test(
        'resolveDeviceTimeZone maps IANA names, abbreviations, Windows names, and DST offsets',
        () {
      expect(resolveDeviceTimeZone(rawZoneName: 'America/Anchorage'),
          'America/Anchorage');
      expect(
          resolveDeviceTimeZone(rawZoneName: ':America/Adak'), 'America/Adak');
      expect(
          resolveDeviceTimeZone(rawZoneName: 'US/Hawaii'), 'Pacific/Honolulu');
      expect(
          resolveDeviceTimeZone(rawZoneName: 'Pacific/Guam'), 'Pacific/Guam');

      expect(
        resolveDeviceTimeZone(
          rawZoneName: 'AKST',
          offset: const Duration(hours: -9),
          standardOffset: const Duration(hours: -9),
          observesDst: true,
        ),
        'America/Anchorage',
      );
      expect(
        resolveDeviceTimeZone(
          rawZoneName: 'HST',
          offset: const Duration(hours: -10),
          standardOffset: const Duration(hours: -10),
          observesDst: false,
        ),
        'Pacific/Honolulu',
      );
      expect(
        resolveDeviceTimeZone(
          rawZoneName: 'HST',
          offset: const Duration(hours: -10),
          standardOffset: const Duration(hours: -10),
          observesDst: true,
        ),
        'America/Adak',
      );
      expect(
        resolveDeviceTimeZone(
          rawZoneName: 'MST',
          offset: const Duration(hours: -7),
          standardOffset: const Duration(hours: -7),
          observesDst: false,
        ),
        'America/Phoenix',
      );
      expect(
        resolveDeviceTimeZone(
          rawZoneName: 'MST',
          offset: const Duration(hours: -7),
          standardOffset: const Duration(hours: -7),
          observesDst: true,
        ),
        'America/Denver',
      );

      // Unrecognized offset without IANA name returns null for safe fallback
      expect(
        resolveDeviceTimeZone(
          rawZoneName: '+0545',
          offset: const Duration(hours: 5, minutes: 45),
          standardOffset: const Duration(hours: 5, minutes: 45),
          observesDst: false,
        ),
        isNull,
      );
    });
  });

  group('SettingsStore timeZone serialization and offline patch queue', () {
    test(
        'hydrates timeZone from GET /api/me/alerts, caches locally, and restores after restart',
        () async {
      ApiService.getJsonOverride = (path) async {
        if (path == '/api/me/alerts') {
          return {
            'alerts': {
              'timeZone': 'America/Anchorage',
              'quietHours': const QuietHoursConfig(
                      enabled: true, startTime: '22:00', endTime: '07:00')
                  .toJson(),
              'mobileAlertProfile': MobileAlertProfile.defaults().toJson(),
            },
          };
        }
        return {'contacts': {}};
      };

      final synced = await SettingsStore.instance.syncAll();
      expect(synced, isTrue);
      expect(
          SettingsStore.instance.timeZoneNotifier.value, 'America/Anchorage');

      // Simulate app restart by resetting in-memory state while keeping SharedPreferences cache
      SettingsStore.instance.resetForTesting();
      expect(SettingsStore.instance.timeZoneNotifier.value,
          defaultQuietHoursTimeZone);

      await SettingsStore.instance.ensureCacheLoaded();
      expect(
          SettingsStore.instance.timeZoneNotifier.value, 'America/Anchorage');

      // Clearing local cache resets back to default
      await SettingsStore.instance.clearLocalCacheAndReset();
      expect(SettingsStore.instance.timeZoneNotifier.value,
          defaultQuietHoursTimeZone);
    });

    test(
        'updateTimeZone sends sparse PUT /api/me/alerts and queues offline alongside quietHours',
        () async {
      final putBodies = <Map<String, dynamic>>[];

      // Offline: PUT fails
      ApiService.putJsonOverride = (path, body) async {
        putBodies.add(Map<String, dynamic>.from(body));
        return null;
      };

      final qhOk = await SettingsStore.instance.updateQuietHours(
        const QuietHoursConfig(
            enabled: true, startTime: '22:00', endTime: '07:00'),
      );
      final tzOk =
          await SettingsStore.instance.updateTimeZone('Pacific/Honolulu');
      expect(qhOk, isFalse);
      expect(tzOk, isFalse);
      expect(SettingsStore.instance.timeZoneNotifier.value, 'Pacific/Honolulu');
      expect(SettingsStore.instance.syncStateNotifier.value,
          SettingsSyncState.pendingSync);

      final prefs = await SharedPreferences.getInstance();
      final pending =
          jsonDecode(prefs.getString(SettingsStore.prefPendingAlertsPatchKey)!)
              as Map<String, dynamic>;
      expect(pending['timeZone'], 'Pacific/Honolulu');
      expect((pending['quietHours'] as Map)['startTime'], '22:00');

      // Reconnect: flush sends both quietHours and timeZone in one sparse patch
      Map<String, dynamic>? flushedAlerts;
      ApiService.putJsonOverride = (path, body) async {
        expect(path, '/api/me/alerts');
        flushedAlerts = Map<String, dynamic>.from(body['alerts'] as Map);
        return {
          'success': true,
          'alerts': {
            'timeZone': flushedAlerts!['timeZone'],
            'quietHours': flushedAlerts!['quietHours'],
          },
        };
      };

      final flushed = await SettingsStore.instance.flushPendingAlertPatches();
      expect(flushed, isTrue);
      expect(flushedAlerts?['timeZone'], 'Pacific/Honolulu');
      expect((flushedAlerts?['quietHours'] as Map)['startTime'], '22:00');
      expect(SettingsStore.instance.timeZoneNotifier.value, 'Pacific/Honolulu');
      expect(SettingsStore.instance.syncStateNotifier.value,
          SettingsSyncState.synced);
    });
  });

  group('AlertTiersScreen Quiet Hours timezone UI', () {
    Future<void> pumpAlertTiersAndScrollToTimezone(WidgetTester tester) async {
      tester.view.physicalSize = const Size(800, 1200);
      tester.view.devicePixelRatio = 1.0;
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);

      await tester.pumpWidget(
        MaterialApp(
          theme: MissionControlTheme.darkTheme,
          home: const AlertTiersScreen(),
        ),
      );
      await tester.pumpAndSettle();

      await tester.scrollUntilVisible(
        find.byKey(const Key('quiet_hours_timezone_selector')),
        120,
        scrollable: find.byType(Scrollable).first,
      );
      await tester.pumpAndSettle();
    }

    testWidgets(
        'displays synced server timeZone and persists picker selection optimistically',
        (tester) async {
      final putPayloads = <Map<String, dynamic>>[];

      ApiService.getJsonOverride = (path) async {
        if (path == '/api/me/alerts') {
          return {
            'alerts': {
              'timeZone': 'America/Anchorage',
              'quietHours': const QuietHoursConfig(
                      enabled: true, startTime: '22:00', endTime: '07:00')
                  .toJson(),
              'mobileAlertProfile': MobileAlertProfile.defaults().toJson(),
            },
          };
        }
        return {'contacts': {}};
      };
      ApiService.putJsonOverride = (path, body) async {
        expect(path, '/api/me/alerts');
        putPayloads.add(Map<String, dynamic>.from(body));
        final patch = Map<String, dynamic>.from(body['alerts'] as Map);
        return {
          'success': true,
          'alerts': {
            'timeZone': patch['timeZone'] ?? 'America/Anchorage',
            'quietHours': const QuietHoursConfig(
                    enabled: true, startTime: '22:00', endTime: '07:00')
                .toJson(),
            'mobileAlertProfile': MobileAlertProfile.defaults().toJson(),
          },
        };
      };

      await pumpAlertTiersAndScrollToTimezone(tester);

      expect(find.byKey(const Key('quiet_hours_timezone_selector')),
          findsOneWidget);
      expect(find.text('America/Anchorage (AKT)'), findsOneWidget);
      expect(
          find.text(
              'Quiet Hours evaluate in this timezone across all devices.'),
          findsOneWidget);

      // Open picker and select America/Adak
      await tester.tap(find.byKey(const Key('quiet_hours_timezone_selector')));
      await tester.pumpAndSettle();

      expect(find.byKey(const Key('tz_option_America/Adak')), findsOneWidget);
      await tester.tap(find.byKey(const Key('tz_option_America/Adak')));
      await tester.pumpAndSettle();

      expect(find.text('America/Adak (HST/HDT)'), findsOneWidget);
      expect(putPayloads.length, 1);
      expect((putPayloads.single['alerts'] as Map)['timeZone'], 'America/Adak');
      expect(SettingsStore.instance.timeZoneNotifier.value, 'America/Adak');
    });

    testWidgets(
        'Use device timezone detects and saves local IANA zone, and falls back safely when unknown',
        (tester) async {
      final putPayloads = <Map<String, dynamic>>[];

      ApiService.getJsonOverride = (path) async {
        if (path == '/api/me/alerts') {
          return {
            'alerts': {
              'timeZone': 'America/New_York',
              'quietHours': const QuietHoursConfig(
                      enabled: true, startTime: '22:00', endTime: '07:00')
                  .toJson(),
              'mobileAlertProfile': MobileAlertProfile.defaults().toJson(),
            },
          };
        }
        return {'contacts': {}};
      };
      ApiService.putJsonOverride = (path, body) async {
        putPayloads.add(Map<String, dynamic>.from(body));
        final patch = Map<String, dynamic>.from(body['alerts'] as Map);
        return {
          'success': true,
          'alerts': {
            'timeZone': patch['timeZone'],
            'quietHours': const QuietHoursConfig(
                    enabled: true, startTime: '22:00', endTime: '07:00')
                .toJson(),
            'mobileAlertProfile': MobileAlertProfile.defaults().toJson(),
          },
        };
      };

      await pumpAlertTiersAndScrollToTimezone(tester);

      // 1. Successful device detection
      DeviceTimeZoneDetector.overrideForTesting = () => 'Pacific/Honolulu';
      await tester
          .tap(find.byKey(const Key('quiet_hours_use_device_timezone_button')));
      await tester.pumpAndSettle();

      expect(find.text('Pacific/Honolulu (HST)'), findsOneWidget);
      expect(putPayloads.length, 1);
      expect((putPayloads.single['alerts'] as Map)['timeZone'],
          'Pacific/Honolulu');

      // 2. Unrecognized device timezone falls back safely without overwriting saved timezone
      DeviceTimeZoneDetector.overrideForTesting = () => null;
      await tester
          .tap(find.byKey(const Key('quiet_hours_use_device_timezone_button')));
      await tester.pumpAndSettle();

      expect(find.text('Pacific/Honolulu (HST)'), findsOneWidget);
      expect(putPayloads.length, 1);
      expect(find.textContaining('Keeping Pacific/Honolulu (HST)'),
          findsOneWidget);
    });

    testWidgets('preserves custom server IANA timezone outside curated list',
        (tester) async {
      ApiService.getJsonOverride = (path) async {
        if (path == '/api/me/alerts') {
          return {
            'alerts': {
              'timeZone': 'America/Juneau',
              'quietHours': const QuietHoursConfig(
                      enabled: true, startTime: '22:00', endTime: '07:00')
                  .toJson(),
              'mobileAlertProfile': MobileAlertProfile.defaults().toJson(),
            },
          };
        }
        return {'contacts': {}};
      };

      await pumpAlertTiersAndScrollToTimezone(tester);

      expect(find.text('America/Juneau'), findsOneWidget);

      await tester.tap(find.byKey(const Key('quiet_hours_timezone_selector')));
      await tester.pumpAndSettle();

      expect(find.byKey(const Key('tz_option_America/Juneau')), findsOneWidget);
    });
  });
}
