import 'dart:convert';

import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';
import 'package:region_alerts_client/models/alert.dart';
import 'package:region_alerts_client/models/alert_tier.dart';
import 'package:region_alerts_client/models/unified_settings.dart';
import 'package:region_alerts_client/screens/alert_tiers_screen.dart';
import 'package:region_alerts_client/screens/settings_screen.dart';
import 'package:region_alerts_client/services/alert_profile_service.dart';
import 'package:region_alerts_client/services/api_service.dart';
import 'package:region_alerts_client/services/database_service.dart';
import 'package:region_alerts_client/services/notification_service.dart';
import 'package:region_alerts_client/services/push_service.dart';
import 'package:region_alerts_client/services/settings_store.dart';
import 'package:region_alerts_client/theme.dart';
import 'package:region_alerts_client/utils/quiet_hours_gate.dart';
import 'package:region_alerts_client/widgets/snooze_controls_section.dart';
import 'package:shared_preferences/shared_preferences.dart';

HazardAlert _alert({
  required String id,
  required String event,
  String sourceFeed = 'nws',
  String severity = 'Severe',
  String? headline,
  List<String> facs = const ['f1'],
}) {
  final now = DateTime.utc(2026, 6, 16, 3, 0);
  return HazardAlert(
    id: id,
    event: event,
    headline: headline ?? event,
    severity: severity,
    effective: now,
    expires: now.add(const Duration(hours: 2)),
    affectedFacilityIds: facs,
    sourceFeed: sourceFeed,
  );
}

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  final quietNow = DateTime.parse('2026-06-16T03:00:00Z'); // 23:00 EDT
  final dayNow = DateTime.parse('2026-06-16T18:00:00Z'); // 14:00 EDT

  setUp(() async {
    SharedPreferences.setMockInitialValues({});
    SettingsStore.instance.resetForTesting();
    PushService.instance.resetForTesting();
    AlertProfileService.instance.resetForTesting();
    DatabaseService.getFacilitiesByIdsOverride = (_) async => const {};
    NotificationService.instance.onNotificationResolvedForTesting = null;
    NotificationService.instance.clockOverride = () => quietNow;
    NotificationService.instance.loadCachedAlertsForSyncOverride = null;
    NotificationService.instance.syncAndroidChannelsOverride = (_) async {};
    NotificationService.instance.clearRecentPolledAlertsForTesting();
    ApiService.putJsonOverride = null;
    ApiService.getJsonOverride = null;
    await NotificationService.instance.stopAudio();
  });

  tearDown(() async {
    NotificationService.instance.onNotificationResolvedForTesting = null;
    NotificationService.instance.clockOverride = null;
    NotificationService.instance.loadCachedAlertsForSyncOverride = null;
    NotificationService.instance.syncAndroidChannelsOverride = null;
    DatabaseService.getFacilitiesByIdsOverride = null;
    ApiService.putJsonOverride = null;
    ApiService.getJsonOverride = null;
    await NotificationService.instance.stopAudio();
  });

  group('Local quiet-hours, snooze, and device pause gating', () {
    test(
        'device pause suppresses all local polling notifications (including critical), skips AlarmOverlay, updates seen state, and suppresses in-flight FCM pushes',
        () async {
      SharedPreferences.setMockInitialValues({
        NotificationService.seenAlertIdsPrefKey: <String>['seed-1'],
        'push_this_device_enabled_v1': false,
        SettingsStore.prefAlertsKey: jsonEncode({
          'timeZone': 'America/New_York',
          'quietHours': {
            'enabled': false,
            'startTime': '20:00',
            'endTime': '08:00',
            'bypassLevels': ['critical'],
          },
        }),
      });

      final dispatched = <String>[];
      NotificationService.instance.onNotificationResolvedForTesting = (
        alert,
        resolved, {
        forcedTier,
        required fromBackground,
        required facilityNames,
      }) {
        dispatched.add('${alert.id}:${resolved.tierKey.wire}');
      };

      await NotificationService.instance.notifyNewAlerts([
        _alert(
          id: 'tor-1',
          event: 'Tornado Warning',
          severity: 'Extreme',
        ),
        _alert(
          id: 'flw-1',
          event: 'Flash Flood Warning',
          severity: 'Severe',
        ),
      ]);

      expect(dispatched, isEmpty);
      expect(NotificationService.instance.activeAlarm.value, isNull);

      final prefs = await SharedPreferences.getInstance();
      final seenIds =
          prefs.getStringList(NotificationService.seenAlertIdsPrefKey) ?? [];
      expect(seenIds, containsAll(['seed-1', 'tor-1', 'flw-1']));

      // In-flight FCM push is also suppressed while paused on this device
      await NotificationService.instance.handleCompactPushMessage({
        'aid': 'push-tor-2',
        'ev': 'Tornado Warning',
        'sev': 'Extreme',
        'tier': 'critical',
      });
      expect(dispatched, isEmpty);
      expect(NotificationService.instance.activeAlarm.value, isNull);
    });

    test('a background push sees a pause made after its handler started',
        () async {
      final dispatched = <String>[];
      NotificationService.instance.onNotificationResolvedForTesting = (
        alert,
        resolved, {
        forcedTier,
        required fromBackground,
        required facilityNames,
      }) {
        dispatched.add(alert.id);
      };
      Future<void> push(String id) =>
          NotificationService.instance.handleCompactPushMessage(
            {'aid': id, 'ev': 'Tornado Warning', 'tier': 'urgent'},
            fromBackground: true,
          );

      await push('before-pause');
      expect(dispatched, ['before-pause']);

      // The open app writes to storage; this copy still says "not paused".
      SharedPreferences.setMockInitialValues(
          {'push_this_device_enabled_v1': false});
      expect(PushService.instance.devicePushEnabled.value, isTrue);
      await push('after-pause');
      expect(dispatched, ['before-pause']);
    });

    test('a poll after a push never notifies again, even for an ended notice',
        () async {
      NotificationService.instance.clockOverride = () => dayNow;
      SharedPreferences.setMockInitialValues({
        NotificationService.seenAlertIdsPrefKey: <String>['tor-1'],
        NotificationService.seenAlertLevelsPrefKey:
            jsonEncode({'tor-1': 'critical'}),
      });
      await NotificationService.instance.handleCompactPushMessage(
        {'aid': 'tor-1', 'ev': 'Tornado Warning', 'dtype': 'ended'},
      );

      final dispatched = <String>[];
      NotificationService.instance.onNotificationResolvedForTesting = (
        alert,
        resolved, {
        forcedTier,
        required fromBackground,
        required facilityNames,
      }) {
        dispatched.add(alert.id);
      };
      await NotificationService.instance
          .notifyNewAlerts([_alert(id: 'tor-1', event: 'Tornado Warning')]);
      expect(dispatched, isEmpty);
    });

    test('the size limit forgets ended alerts before current ones', () async {
      NotificationService.instance.clockOverride = () => dayNow;
      SharedPreferences.setMockInitialValues({
        NotificationService.seenAlertIdsPrefKey: <String>[
          'current',
          for (var i = 0; i < 199; i++) 'ended-$i',
        ],
      });
      await NotificationService.instance.notifyNewAlerts([
        _alert(id: 'current', event: 'Flood Warning'),
        _alert(id: 'new', event: 'Tornado Warning'),
      ]);
      final prefs = await SharedPreferences.getInstance();
      final ids = prefs.getStringList(NotificationService.seenAlertIdsPrefKey)!;
      expect(ids.length, 200);
      expect(ids, containsAll(['current', 'new']));
      expect(ids, isNot(contains('ended-0')));
    });

    test('quiet hours work in zones browsers name differently', () {
      for (final zone in ['America/Indianapolis', 'America/Louisville']) {
        expect(
          isInQuietHours(quietNow,
              quietHours: const QuietHoursConfig(enabled: true),
              timeZone: zone),
          isTrue,
          reason: zone,
        );
      }
    });

    test('fail-open when alert settings are missing, unloaded, or corrupt JSON',
        () async {
      // Case 1: Missing settings -> fail open to normal baseLevel (urgent)
      SharedPreferences.setMockInitialValues({
        NotificationService.seenAlertIdsPrefKey: <String>['seed-1'],
      });
      final resolvedTiers = <String, AlertTierKey>{};
      NotificationService.instance.onNotificationResolvedForTesting = (
        alert,
        resolved, {
        forcedTier,
        required fromBackground,
        required facilityNames,
      }) {
        resolvedTiers[alert.id] = resolved.tierKey;
      };

      await NotificationService.instance.notifyNewAlerts([
        _alert(id: 'missing-1', event: 'Flash Flood Warning'),
      ]);
      expect(resolvedTiers['missing-1'], AlertTierKey.urgent);

      // Case 2: Corrupt JSON in SharedPreferences -> fail open
      SettingsStore.instance.resetForTesting();
      SharedPreferences.setMockInitialValues({
        NotificationService.seenAlertIdsPrefKey: <String>['seed-1'],
        SettingsStore.prefAlertsKey: '{not valid json',
      });

      await NotificationService.instance.notifyNewAlerts([
        _alert(id: 'corrupt-1', event: 'Flash Flood Warning'),
      ]);
      expect(resolvedTiers['corrupt-1'], AlertTierKey.urgent);
    });

    test(
        'quiet hours steps non-bypassed alerts down to subtle, preserves bypassLevels, and keeps off as off',
        () async {
      SharedPreferences.setMockInitialValues({
        NotificationService.seenAlertIdsPrefKey: <String>['seed-1'],
        SettingsStore.prefAlertsKey: jsonEncode({
          'timeZone': 'America/New_York',
          'quietHours': {
            'enabled': true,
            'startTime': '20:00',
            'endTime': '08:00',
            'bypassLevels': ['critical'],
          },
        }),
      });

      // Configure Wind Advisory as off
      AlertProfileService.instance.profileNotifier.value =
          MobileAlertProfile.defaults().copyWith(
        eventOverrides: {
          ...MobileAlertProfile.defaults().eventOverrides,
          'nws:Wind Advisory': AlertTierKey.off,
        },
      );

      final resolvedTiers = <String, AlertTierKey>{};
      NotificationService.instance.onNotificationResolvedForTesting = (
        alert,
        resolved, {
        forcedTier,
        required fromBackground,
        required facilityNames,
      }) {
        resolvedTiers[alert.id] = resolved.tierKey;
      };

      await NotificationService.instance.notifyNewAlerts([
        _alert(id: 'urgent-1', event: 'Flash Flood Warning'),
        _alert(id: 'crit-1', event: 'Tornado Warning', severity: 'Extreme'),
        _alert(id: 'off-1', event: 'Wind Advisory', severity: 'Minor'),
      ]);

      expect(resolvedTiers['urgent-1'], AlertTierKey.subtle);
      expect(resolvedTiers['crit-1'], AlertTierKey.critical);
      expect(resolvedTiers.containsKey('off-1'), isFalse);
    });

    test(
        'active snooze steps non-critical down to subtle and honors criticalBypass true/false',
        () async {
      NotificationService.instance.clockOverride = () => dayNow;

      // criticalBypass: true -> critical passes, urgent stepped down to subtle
      SharedPreferences.setMockInitialValues({
        NotificationService.seenAlertIdsPrefKey: <String>['seed-1'],
        SettingsStore.prefAlertsKey: jsonEncode({
          'timeZone': 'America/New_York',
          'quietHours': {'enabled': false},
          'snooze': {
            'untilIso': dayNow.add(const Duration(hours: 1)).toIso8601String(),
            'criticalBypass': true,
          },
        }),
      });

      final resolved1 = <String, AlertTierKey>{};
      NotificationService.instance.onNotificationResolvedForTesting = (
        alert,
        resolved, {
        forcedTier,
        required fromBackground,
        required facilityNames,
      }) {
        resolved1[alert.id] = resolved.tierKey;
      };

      await NotificationService.instance.notifyNewAlerts([
        _alert(id: 's1-urg', event: 'Flash Flood Warning'),
        _alert(id: 's1-crit', event: 'Tornado Warning', severity: 'Extreme'),
      ]);
      expect(resolved1['s1-urg'], AlertTierKey.subtle);
      expect(resolved1['s1-crit'], AlertTierKey.critical);

      // criticalBypass: false -> even critical steps down to subtle (no AlarmOverlay)
      await NotificationService.instance.stopAudio();
      SettingsStore.instance.resetForTesting();
      SharedPreferences.setMockInitialValues({
        NotificationService.seenAlertIdsPrefKey: <String>['seed-1'],
        SettingsStore.prefAlertsKey: jsonEncode({
          'timeZone': 'America/New_York',
          'quietHours': {'enabled': false},
          'snooze': {
            'untilIso': dayNow.add(const Duration(hours: 1)).toIso8601String(),
            'criticalBypass': false,
          },
        }),
      });

      final resolved2 = <String, AlertTierKey>{};
      NotificationService.instance.onNotificationResolvedForTesting = (
        alert,
        resolved, {
        forcedTier,
        required fromBackground,
        required facilityNames,
      }) {
        resolved2[alert.id] = resolved.tierKey;
      };

      await NotificationService.instance.notifyNewAlerts([
        _alert(id: 's2-crit', event: 'Tornado Warning', severity: 'Extreme'),
      ]);
      expect(resolved2['s2-crit'], AlertTierKey.subtle);
      expect(NotificationService.instance.activeAlarm.value, isNull);
    });

    test(
        'ending quiet hours does not trigger morning burst; baseLevel escalation re-notifies; profile edits sync stored levels without bursting; legacy seen IDs count as seen',
        () async {
      SharedPreferences.setMockInitialValues({
        NotificationService.seenAlertIdsPrefKey: <String>['legacy-seen-1'],
        SettingsStore.prefAlertsKey: jsonEncode({
          'timeZone': 'America/New_York',
          'quietHours': {
            'enabled': true,
            'startTime': '20:00',
            'endTime': '08:00',
            'bypassLevels': ['critical'],
          },
        }),
      });

      final dispatched = <String>[];
      NotificationService.instance.onNotificationResolvedForTesting = (
        alert,
        resolved, {
        forcedTier,
        required fromBackground,
        required facilityNames,
      }) {
        dispatched.add('${alert.id}:${resolved.tierKey.wire}');
      };

      final legacyAlert = _alert(
        id: 'legacy-seen-1',
        event: 'Flash Flood Warning',
      );
      final overnightAlert = _alert(
        id: 'night-1',
        event: 'Severe Thunderstorm Warning', // urgent -> subtle in quiet hours
      );

      // 1. Poll during quiet hours: legacy-seen-1 is NOT notified; night-1 notifies at subtle
      await NotificationService.instance
          .notifyNewAlerts([legacyAlert, overnightAlert]);
      expect(dispatched, ['night-1:subtle']);

      // 2. Quiet hours end in the morning: baseLevel unchanged -> NO morning burst!
      dispatched.clear();
      NotificationService.instance.clockOverride = () => dayNow;
      await NotificationService.instance
          .notifyNewAlerts([legacyAlert, overnightAlert]);
      expect(dispatched, isEmpty);

      // 3. Same alert ID escalates its own event to Tornado Warning (baseLevel: urgent -> critical)
      // even back during quiet hours -> re-notifies loudly at critical!
      NotificationService.instance.clockOverride = () => quietNow;
      final escalatedAlert = _alert(
        id: 'night-1',
        event: 'Tornado Warning',
        severity: 'Extreme',
      );
      await NotificationService.instance
          .notifyNewAlerts([legacyAlert, escalatedAlert]);
      expect(dispatched, ['night-1:critical']);

      // 4. User edits category/event routing in AlertProfileService -> updates stored baseLevels
      // without triggering a burst on the next poll.
      dispatched.clear();
      final standardAlert = _alert(
        id: 'edit-1',
        event: 'Winter Storm Watch', // standard by default
      );
      await NotificationService.instance.notifyNewAlerts([standardAlert]);
      expect(dispatched, ['edit-1:subtle']);

      dispatched.clear();
      NotificationService.instance.loadCachedAlertsForSyncOverride =
          () async => [standardAlert];
      ApiService.putJsonOverride = (path, body) async => {'alerts': {}};
      await AlertProfileService.instance
          .setEventOverride('nws:Winter Storm Watch', AlertTierKey.critical);

      // Next poll sees edit-1 as critical, matching synced stored baseLevel -> no burst
      await NotificationService.instance.notifyNewAlerts([standardAlert]);
      expect(dispatched, isEmpty);
    });

    test(
        'multi-alert hazard group selects highest effectiveLevel primary so lower-tier peer never hides bypassing alert',
        () async {
      SharedPreferences.setMockInitialValues({
        NotificationService.seenAlertIdsPrefKey: <String>['seed-1'],
        SettingsStore.prefAlertsKey: jsonEncode({
          'timeZone': 'America/New_York',
          'quietHours': {
            'enabled': true,
            'startTime': '20:00',
            'endTime': '08:00',
            'bypassLevels': ['critical'],
          },
        }),
      });

      // Same normalized hazard key ("hazard_tornado_warning"), different providers/overrides:
      // Alert A has a longer headline and isExtreme, but resolves to urgent (stepped down to subtle).
      // Alert B resolves to critical (bypasses quiet hours).
      AlertProfileService.instance.profileNotifier.value =
          MobileAlertProfile.defaults().copyWith(
        categoryDefaults: {
          ...MobileAlertProfile.defaults().categoryDefaults,
          'ipaws': AlertTierKey.critical,
          'nws_severe': AlertTierKey.urgent,
        },
        eventOverrides: {
          'nws:Tornado Warning': AlertTierKey.urgent,
        },
      );

      final resolvedList = <(String, AlertTierKey)>[];
      NotificationService.instance.onNotificationResolvedForTesting = (
        alert,
        resolved, {
        forcedTier,
        required fromBackground,
        required facilityNames,
      }) {
        resolvedList.add((alert.id, resolved.tierKey));
      };

      final lowerTierLongHeadline = _alert(
        id: 'a-lower',
        event: 'Tornado Warning',
        sourceFeed: 'nws',
        severity: 'Extreme',
        headline:
            'A very long headline that previously would have won primary selection',
        facs: ['f1'],
      );
      final higherTierBypassing = _alert(
        id: 'b-higher',
        event: 'Tornado Warning',
        sourceFeed: 'ipaws',
        severity: 'Severe',
        headline: 'Short',
        facs: ['f2'],
      );

      await NotificationService.instance.notifyNewAlerts([
        lowerTierLongHeadline,
        higherTierBypassing,
      ]);

      expect(resolvedList, [('b-higher', AlertTierKey.critical)]);
    });

    test('SettingsStore.setSnoozeHours preserves existing criticalBypass value',
        () async {
      Map<String, dynamic>? capturedPutBody;
      ApiService.putJsonOverride = (path, body) async {
        capturedPutBody = body;
        return {
          'alerts': {
            'snooze': (body['alerts'] as Map)['snooze'],
          }
        };
      };

      // Seed existing snooze with criticalBypass: false
      SharedPreferences.setMockInitialValues({
        SettingsStore.prefAlertsKey: jsonEncode({
          'snooze': {
            'untilIso': null,
            'criticalBypass': false,
          },
        }),
      });

      await SettingsStore.instance.setSnoozeHours(1);
      final snoozePayload =
          ((capturedPutBody?['alerts'] as Map)['snooze'] as Map);
      expect(snoozePayload['untilIso'], isNotNull);
      expect(snoozePayload['criticalBypass'], isFalse);

      // Clear snooze still preserves criticalBypass: false
      await SettingsStore.instance.setSnoozeHours(0);
      final clearedPayload =
          ((capturedPutBody?['alerts'] as Map)['snooze'] as Map);
      expect(clearedPayload['untilIso'], isNull);
      expect(clearedPayload['criticalBypass'], isFalse);
    });
  });

  group('Independent Snooze UI in SettingsScreen and AlertTiersScreen', () {
    testWidgets(
        'SnoozeControlsSection shows live expiry countdown and 1h/4h/Clear chips',
        (tester) async {
      final fixedNow = DateTime(2026, 6, 16, 14, 45);
      final until = fixedNow.add(const Duration(minutes: 45));
      SettingsStore.instance.rawAlertsNotifier.value = {
        'snooze': {
          'untilIso': until.toUtc().toIso8601String(),
          'criticalBypass': true,
        },
      };
      SettingsStore.instance.snoozeUntilIsoNotifier.value =
          until.toUtc().toIso8601String();

      await tester.pumpWidget(
        MaterialApp(
          theme: MissionControlTheme.darkTheme,
          home: Scaffold(
            body: Padding(
              padding: const EdgeInsets.all(16),
              child: SnoozeControlsSection(clock: () => fixedNow),
            ),
          ),
        ),
      );

      expect(find.byKey(const Key('snooze_status_banner')), findsOneWidget);
      expect(find.text('Snoozed until 3:30 PM · 45m left'), findsOneWidget);
      expect(find.text('Critical alerts still bypass'), findsOneWidget);
      expect(find.text('1h'), findsOneWidget);
      expect(find.text('4h'), findsOneWidget);
      expect(find.text('Clear'), findsOneWidget);
    });

    testWidgets(
        'AlertTiersScreen renders snooze chips and countdown even when Quiet Hours is off',
        (tester) async {
      final futureUntil = DateTime.now().add(const Duration(minutes: 45));
      SettingsStore.instance.quietHoursNotifier.value = const QuietHoursConfig(
        enabled: false,
        startTime: '20:00',
        endTime: '08:00',
      );
      SettingsStore.instance.rawAlertsNotifier.value = {
        'quietHours': {'enabled': false},
        'snooze': {
          'untilIso': futureUntil.toUtc().toIso8601String(),
          'criticalBypass': true,
        },
      };
      SettingsStore.instance.snoozeUntilIsoNotifier.value =
          futureUntil.toUtc().toIso8601String();

      await tester.pumpWidget(
        MaterialApp(
          theme: MissionControlTheme.darkTheme,
          home: const AlertTiersScreen(),
        ),
      );
      await tester.pump();

      final snoozeChip = find.byKey(const Key('snooze_1h_chip'));
      await tester.scrollUntilVisible(
        snoozeChip,
        300,
        scrollable: find.byType(Scrollable).first,
      );
      await tester.pump();

      expect(find.byKey(const Key('snooze_status_banner')), findsOneWidget);
      expect(find.byKey(const Key('snooze_1h_chip')), findsOneWidget);
      expect(find.byKey(const Key('snooze_4h_chip')), findsOneWidget);
      expect(find.byKey(const Key('snooze_clear_chip')), findsOneWidget);
      expect(find.text('Clear'), findsOneWidget);
    });

    testWidgets(
        'SettingsScreen Quiet Hours & Snooze card renders snooze chips and countdown when Quiet Hours is off',
        (tester) async {
      final futureUntil = DateTime.now().add(const Duration(minutes: 45));
      SettingsStore.instance.quietHoursNotifier.value = const QuietHoursConfig(
        enabled: false,
        startTime: '20:00',
        endTime: '08:00',
      );
      SettingsStore.instance.rawAlertsNotifier.value = {
        'quietHours': {'enabled': false},
        'snooze': {
          'untilIso': futureUntil.toUtc().toIso8601String(),
          'criticalBypass': true,
        },
      };
      SettingsStore.instance.snoozeUntilIsoNotifier.value =
          futureUntil.toUtc().toIso8601String();

      await tester.pumpWidget(
        MaterialApp(
          theme: MissionControlTheme.darkTheme,
          home: const SettingsScreen(),
        ),
      );
      await tester.pump();

      final snoozeChip = find.byKey(const Key('snooze_1h_chip'));
      await tester.scrollUntilVisible(
        snoozeChip,
        300,
        scrollable: find.byType(Scrollable).first,
      );
      await tester.pump();

      expect(find.text('Quiet Hours & Snooze'), findsOneWidget);
      expect(find.byKey(const Key('snooze_status_banner')), findsOneWidget);
      expect(find.byKey(const Key('snooze_1h_chip')), findsOneWidget);
      expect(find.byKey(const Key('snooze_4h_chip')), findsOneWidget);
      expect(find.byKey(const Key('snooze_clear_chip')), findsOneWidget);
      expect(find.text('Clear'), findsOneWidget);
    });
  });

  group('Client-side feed gating (polling, offline, and background pushes)',
      () {
    test(
        'notifyNewAlerts suppresses switched-off sources (including wpc_ero -> wpc and nws_* -> nws), records at off without replaying on re-enable, and still notifies on genuine escalations',
        () async {
      NotificationService.instance.clockOverride = () => dayNow;
      SharedPreferences.setMockInitialValues({
        NotificationService.seenAlertIdsPrefKey: <String>['seed-1'],
        SettingsStore.prefAlertsKey: jsonEncode({
          'timeZone': 'America/New_York',
          'quietHours': {'enabled': false},
          'feeds': {
            'nws': {'enabled': false},
            'wpc': {'enabled': false},
            'usgs': {'enabled': true},
          },
        }),
      });

      final dispatched = <String>[];
      NotificationService.instance.onNotificationResolvedForTesting = (
        alert,
        resolved, {
        forcedTier,
        required fromBackground,
        required facilityNames,
      }) {
        dispatched.add('${alert.id}:${resolved.tierKey.wire}');
      };

      final nwsAlert = _alert(
        id: 'nws-flood-1',
        event: 'Flash Flood Warning',
        sourceFeed: 'nws',
      );
      final nwsSubAlert = _alert(
        id: 'nws-sub-1',
        event: 'Winter Storm Warning',
        sourceFeed: 'nws_winter',
      );
      final wpcAlert = _alert(
        id: 'wpc-1',
        event: 'Excessive Rainfall Outlook',
        sourceFeed: 'wpc_ero',
      );
      final usgsAlert = _alert(
        id: 'usgs-1',
        event: 'M 4.5 Earthquake',
        sourceFeed: 'usgs',
      );

      // 1. Poll while nws and wpc are switched off -> only usgs notifies
      await NotificationService.instance
          .notifyNewAlerts([nwsAlert, nwsSubAlert, wpcAlert, usgsAlert]);
      expect(dispatched, ['usgs-1:urgent']);

      // Verify suppressed alerts are recorded in seenIds and seenLevels at 'off'
      final prefs = await SharedPreferences.getInstance();
      final seenIds =
          prefs.getStringList(NotificationService.seenAlertIdsPrefKey) ?? [];
      expect(seenIds, containsAll(['nws-flood-1', 'nws-sub-1', 'wpc-1']));
      final seenLevels = jsonDecode(
          prefs.getString(NotificationService.seenAlertLevelsPrefKey) ?? '{}');
      expect(seenLevels['nws-flood-1'], 'off');
      expect(seenLevels['nws-sub-1'], 'off');
      expect(seenLevels['wpc-1'], 'off');

      // 2. Re-enable nws offline -> no replay burst of old alerts on next poll
      dispatched.clear();
      ApiService.putJsonOverride = (path, body) async => null; // offline
      await SettingsStore.instance.saveAlertsSlice({
        'feeds': {
          'nws': {'enabled': true},
        },
      });
      await NotificationService.instance
          .notifyNewAlerts([nwsAlert, nwsSubAlert]);
      expect(dispatched, isEmpty);

      // 3. Genuine escalation on the same alert ID still notifies!
      final escalated = _alert(
        id: 'nws-flood-1',
        event: 'Tornado Warning',
        severity: 'Extreme',
        sourceFeed: 'nws',
      );
      await NotificationService.instance.notifyNewAlerts([escalated]);
      expect(dispatched, ['nws-flood-1:critical']);
    });

    test(
        'notifyNewAlerts and handleCompactPushMessage fail open when sourceFeed is missing, unknown, or fcm even when nws and other feeds are off',
        () async {
      NotificationService.instance.clockOverride = () => dayNow;
      SharedPreferences.setMockInitialValues({
        NotificationService.seenAlertIdsPrefKey: <String>['seed-1'],
        SettingsStore.prefAlertsKey: jsonEncode({
          'timeZone': 'America/New_York',
          'quietHours': {'enabled': false},
          'feeds': {
            'nws': {'enabled': false},
            'tsunami': {'enabled': false},
            'wpc': {'enabled': false},
          },
        }),
      });

      final dispatched = <String>[];
      NotificationService.instance.onNotificationResolvedForTesting = (
        alert,
        resolved, {
        forcedTier,
        required fromBackground,
        required facilityNames,
      }) {
        dispatched.add('${alert.id}:${resolved.tierKey.wire}');
      };

      // Polling: missing, fcm, and unknown sourceFeed all fail open
      await NotificationService.instance.notifyNewAlerts([
        _alert(id: 'poll-empty', event: 'Tsunami Warning', sourceFeed: ''),
        _alert(id: 'poll-fcm', event: 'Flash Flood Warning', sourceFeed: 'fcm'),
        _alert(
            id: 'poll-unknown',
            event: 'Custom Partner Alert',
            sourceFeed: 'custom_vendor'),
      ]);
      expect(
        dispatched,
        containsAll([
          'poll-empty:subtle',
          'poll-fcm:urgent',
          'poll-unknown:standard',
        ]),
      );

      // Compact push: missing src, fcm src, and unknown src all fail open
      dispatched.clear();
      await NotificationService.instance.handleCompactPushMessage({
        'aid': 'push-no-src',
        'ev': 'Tsunami Warning',
        'tier': 'critical',
      }, fromBackground: true);
      await NotificationService.instance.handleCompactPushMessage({
        'aid': 'push-fcm-src',
        'ev': 'Tsunami Warning',
        'src': 'fcm',
        'tier': 'critical',
      }, fromBackground: true);
      await NotificationService.instance.handleCompactPushMessage({
        'aid': 'push-unknown-src',
        'ev': 'Tsunami Warning',
        'src': 'partner_feed',
        'tier': 'urgent',
      }, fromBackground: true);

      expect(dispatched, [
        'push-no-src:critical',
        'push-fcm-src:critical',
        'push-unknown-src:urgent',
      ]);
    });

    test(
        'handleCompactPushMessage suppresses known switched-off sources in background after reloading storage and fails open when background settings are unreadable',
        () async {
      final dispatched = <String>[];
      NotificationService.instance.onNotificationResolvedForTesting = (
        alert,
        resolved, {
        forcedTier,
        required fromBackground,
        required facilityNames,
      }) {
        dispatched.add('${alert.id}:${resolved.tierKey.wire}');
      };

      // 1. Saved settings disable nws and wpc
      SharedPreferences.setMockInitialValues({
        SettingsStore.prefAlertsKey: jsonEncode({
          'feeds': {
            'nws': {'enabled': false},
            'wpc': {'enabled': false},
            'usgs': {'enabled': true},
          },
        }),
      });

      await NotificationService.instance.handleCompactPushMessage({
        'aid': 'bg-nws-off',
        'ev': 'Tornado Warning',
        'src': 'nws',
        'tier': 'critical',
      }, fromBackground: true);
      await NotificationService.instance.handleCompactPushMessage({
        'aid': 'bg-wpc-off',
        'ev': 'Excessive Rainfall Outlook',
        'src': 'wpc_ero',
        'tier': 'urgent',
      }, fromBackground: true);
      await NotificationService.instance.handleCompactPushMessage({
        'aid': 'bg-usgs-on',
        'ev': 'M 4.5 Earthquake',
        'src': 'usgs',
        'tier': 'urgent',
      }, fromBackground: true);

      expect(dispatched, ['bg-usgs-on:urgent']);

      // 2. Unreadable background settings (corrupt JSON) -> fail open!
      dispatched.clear();
      SharedPreferences.setMockInitialValues({
        SettingsStore.prefAlertsKey: '{corrupt-json',
      });
      await NotificationService.instance.handleCompactPushMessage({
        'aid': 'bg-corrupt-nws',
        'ev': 'Tornado Warning',
        'src': 'nws',
        'tier': 'critical',
      }, fromBackground: true);
      expect(dispatched, ['bg-corrupt-nws:critical']);

      // 3. Unreadable background settings (storage loader throws) -> fail open!
      dispatched.clear();
      SettingsStore.instance.sharedPreferencesLoaderOverride = () async {
        throw StateError('storage unavailable in background');
      };
      await NotificationService.instance.handleCompactPushMessage({
        'aid': 'bg-throw-nws',
        'ev': 'Tornado Warning',
        'src': 'nws',
        'tier': 'critical',
      }, fromBackground: true);
      expect(dispatched, ['bg-throw-nws:critical']);
    });
  });
}
