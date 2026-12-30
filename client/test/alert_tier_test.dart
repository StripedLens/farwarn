// client/test/alert_tier_test.dart
// Unit & widget tests for MobileAlertProfile tier resolution, JSON round-trip,
// and AlertTiersScreen / EventRoutingScreen UI.

import 'dart:convert';
import 'package:firebase_messaging/firebase_messaging.dart';
// ignore: deprecated_member_use
import 'package:flutter/material.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:region_alerts_client/models/alert.dart';
import 'package:region_alerts_client/models/alert_tier.dart';
import 'package:region_alerts_client/screens/alert_tiers_screen.dart';
import 'package:region_alerts_client/screens/event_routing_screen.dart';
import 'package:region_alerts_client/services/alert_profile_service.dart';
import 'package:region_alerts_client/services/api_service.dart';
import 'package:region_alerts_client/services/auth_service.dart';
import 'package:region_alerts_client/services/native_alarm_bridge.dart';
import 'package:region_alerts_client/services/notification_service.dart';
import 'package:region_alerts_client/services/push_service.dart';
import 'package:region_alerts_client/services/settings_store.dart';
import 'package:region_alerts_client/services/update_service.dart';
import 'package:region_alerts_client/theme.dart';
import 'package:shared_preferences/shared_preferences.dart';

HazardAlert _makeAlert({
  required String event,
  String sourceFeed = 'nws',
  String dispatchType = 'new',
  String? riskCode,
}) {
  return HazardAlert(
    id: 'test-${event.hashCode}',
    event: event,
    severity: 'Severe',
    effective: DateTime.now(),
    expires: DateTime.now().add(const Duration(hours: 2)),
    sourceFeed: sourceFeed,
    dispatchType: dispatchType,
    riskCode: riskCode,
  );
}

void main() {
  setUp(() {
    FlutterSecureStorage.setMockInitialValues({});
  });
  group('MobileAlertProfile tier resolution', () {
    test('matches exact event overrides before category defaults', () {
      final profile = MobileAlertProfile.defaults();
      final tornado = _makeAlert(event: 'Tornado Warning', sourceFeed: 'nws');
      final resolved = profile.resolveForAlert(tornado);
      expect(resolved.tierKey, AlertTierKey.critical);
      expect(resolved.tierConfig?.mode, AlertDeliveryMode.alarm);
      expect(resolved.tierConfig?.overrideSilent, true);
      expect(resolved.tierConfig?.vibrate, VibratePattern.constant);
    });

    test('falls back to category default when no event override exists', () {
      final profile = MobileAlertProfile.defaults();
      final spc = _makeAlert(
          event: 'Severe Weather Outlook: Slight Risk (Level 2/5)',
          sourceFeed: 'spc',
          riskCode: 'SLGT');
      final resolved = profile.resolveForAlert(spc);
      expect(resolved.tierKey, AlertTierKey.standard);
    });

    test('respects Off tier suppression', () {
      final base = MobileAlertProfile.defaults();
      final profile = base.copyWith(
        eventOverrides: {
          ...base.eventOverrides,
          'nws:Wind Advisory': AlertTierKey.off
        },
      );
      final wind = _makeAlert(event: 'Wind Advisory', sourceFeed: 'nws');
      final resolved = profile.resolveForAlert(wind);
      expect(resolved.isOff, true);
      expect(resolved.tierConfig, isNull);
    });

    test('steps down all-clears to Subtle while keeping expansions Critical',
        () {
      final profile = MobileAlertProfile.defaults();
      final tornadoClear = _makeAlert(
          event: 'Tornado Warning',
          sourceFeed: 'nws',
          dispatchType: 'all_clear');
      final tornadoExpand = _makeAlert(
          event: 'Tornado Warning',
          sourceFeed: 'nws',
          dispatchType: 'expansion');

      expect(
          profile.resolveForAlert(tornadoClear).tierKey, AlertTierKey.subtle);
      expect(profile.resolveForAlert(tornadoExpand).tierKey,
          AlertTierKey.critical);
    });

    test('JSON round-trip preserves custom tier settings and overrides', () {
      final base = MobileAlertProfile.defaults();
      final customUrgent = base.tiers[AlertTierKey.urgent]!.copyWith(
        mode: AlertDeliveryMode.alarm,
        vibrate: VibratePattern.constant,
        overrideVolume: 0.9,
        soundId: 'klaxon_pulse',
      );
      final modified = base.copyWith(
        tiers: {...base.tiers, AlertTierKey.urgent: customUrgent},
        eventOverrides: {
          ...base.eventOverrides,
          'spc:SLGT': AlertTierKey.urgent
        },
        stepDownFollowUps: false,
      );

      final decoded = MobileAlertProfile.fromJson(modified.toJson());
      expect(decoded.tiers[AlertTierKey.urgent]?.mode, AlertDeliveryMode.alarm);
      expect(
          decoded.tiers[AlertTierKey.urgent]?.vibrate, VibratePattern.constant);
      expect(decoded.tiers[AlertTierKey.urgent]?.overrideVolume, 0.9);
      expect(decoded.tiers[AlertTierKey.urgent]?.soundId, 'klaxon_pulse');
      expect(decoded.eventOverrides['spc:SLGT'], AlertTierKey.urgent);
      expect(decoded.stepDownFollowUps, false);
    });

    test(
        'MissionControlTheme.tierColor maps every AlertTierKey to its expected color',
        () {
      const expected = {
        AlertTierKey.critical: MissionControlTheme.alertRed,
        AlertTierKey.urgent: MissionControlTheme.urgencyHigh,
        AlertTierKey.standard: MissionControlTheme.alertYellow,
        AlertTierKey.subtle: MissionControlTheme.urgencySubtle,
        AlertTierKey.off: MissionControlTheme.urgencyOff,
      };
      expect(expected.keys.toSet(), AlertTierKey.values.toSet());
      for (final entry in expected.entries) {
        expect(MissionControlTheme.tierColor(entry.key), entry.value);
      }
    });
  });

  group('Granular Alert UI smoke tests', () {
    testWidgets(
        'AlertTiersScreen renders all 4 customizable tiers and controls',
        (tester) async {
      await tester.pumpWidget(
        MaterialApp(
          theme: MissionControlTheme.darkTheme,
          home: const AlertTiersScreen(),
        ),
      );
      await tester.pumpAndSettle();

      expect(find.text('ALERTS & LEVELS'), findsOneWidget);
      expect(find.text('LIVE ROUTING SUMMARY'), findsOneWidget);
      await tester.scrollUntilVisible(find.text('CRITICAL TIER'), 300,
          scrollable: find.byType(Scrollable).first);
      expect(find.text('CRITICAL TIER'), findsOneWidget);
      await tester.tap(find.text('CRITICAL TIER'));
      await tester.pumpAndSettle();
      expect(find.text('Override Silent Mode & Volume'), findsWidgets);

      await tester.scrollUntilVisible(find.text('URGENT TIER'), 300,
          scrollable: find.byType(Scrollable).first);
      expect(find.text('URGENT TIER'), findsOneWidget);
      await tester.scrollUntilVisible(find.text('STANDARD TIER'), 300,
          scrollable: find.byType(Scrollable).first);
      expect(find.text('STANDARD TIER'), findsOneWidget);
      await tester.scrollUntilVisible(find.text('SUBTLE TIER'), 80,
          scrollable: find.byType(Scrollable).first);
      expect(find.text('SUBTLE TIER'), findsOneWidget);
    });

    testWidgets(
        'EventRoutingScreen renders searchable categories and filter chips',
        (tester) async {
      await tester.pumpWidget(
        MaterialApp(
          theme: MissionControlTheme.darkTheme,
          home: const EventRoutingScreen(),
        ),
      );
      await tester.pumpAndSettle();

      expect(find.text('PER-EVENT ALERT ROUTING'), findsOneWidget);
      expect(find.text('NWS Severe Convective'), findsOneWidget);
      expect(find.text('Overridden'), findsOneWidget);
    });

    test(
        'AuthService uses PKCE S256 + state verification over HTTPS App Links and rejects raw custom-scheme tokens',
        () async {
      SharedPreferences.setMockInitialValues({});

      // 1. Legacy unverified custom scheme with raw tokens is rejected
      final legacyOk = await AuthService.instance.handleCallbackUri(
        'regionalerts://auth-callback?token=eyJhbGciOiJSUzI1NiJ9.test.sig&refreshToken=ref123&email=user@gmail.com',
      );
      expect(legacyOk, false);
      expect(AuthService.instance.currentUser, isNull);

      // 2. Create per-login PKCE session
      final session = await AuthService.instance.createPkceSession();
      expect(session.codeVerifier.length, greaterThanOrEqualTo(43));
      expect(session.codeChallenge,
          AuthService.computeCodeChallenge(session.codeVerifier));
      expect(session.state.length, greaterThanOrEqualTo(16));

      // 3. Mismatched state is rejected with retry prompt
      final badStateOk = await AuthService.instance.handleCallbackUri(
        'https://alerts.example.org/auth/mobile/callback?code=auth_code_123&state=wrong_state',
      );
      expect(badStateOk, false);
      expect(AuthService.instance.authMessageNotifier.value,
          contains('state mismatch'));

      // 4. Expired code response surfaces clean retry prompt
      final expiredClient = MockClient((request) async {
        expect(request.url.path, '/api/auth/mobile/exchange');
        return http.Response(
          jsonEncode({
            'error': 'expired_code',
            'message': 'Authorization code has expired.'
          }),
          400,
        );
      });
      final expiredOk = await AuthService.instance.handleCallbackUri(
        'https://alerts.example.org/auth/mobile/callback?code=expired_code_1&state=${session.state}',
        httpClient: expiredClient,
      );
      expect(expiredOk, false);
      expect(
          AuthService.instance.authMessageNotifier.value, contains('expired'));

      // 5. Valid HTTPS App Link callback exchanges code + code_verifier for tokens
      final session2 = await AuthService.instance.createPkceSession();
      Map<String, dynamic>? sentPayload;
      final okClient = MockClient((request) async {
        expect(request.method, 'POST');
        expect(request.url.path, '/api/auth/mobile/exchange');
        sentPayload = jsonDecode(request.body) as Map<String, dynamic>;
        return http.Response(
          jsonEncode({
            'token': 'eyJhbGciOiJSUzI1NiJ9.test.sig',
            'refreshToken': 'ref123',
            'email': 'user@gmail.com',
            'name': 'Test User',
            'role': 'admin',
            'apiKey': 'key123',
          }),
          200,
        );
      });

      final ok = await AuthService.instance.handleCallbackUri(
        'https://alerts.example.org/auth/mobile/callback?code=valid_code_xyz&state=${session2.state}',
        httpClient: okClient,
      );
      expect(ok, true);
      expect(sentPayload?['code'], 'valid_code_xyz');
      expect(sentPayload?['code_verifier'], session2.codeVerifier);
      expect(sentPayload?['state'], session2.state);
      expect(AuthService.instance.currentUser?.email, 'user@gmail.com');
      expect(AuthService.instance.currentUser?.role, 'admin');

      await AuthService.instance.signOut();
      expect(AuthService.instance.currentUser, isNull);
    });

    test('UpdateService.isNewerVersion compares semantic versions accurately',
        () {
      expect(UpdateService.isNewerVersion('2.0.2', '2.0.1'), true);
      expect(UpdateService.isNewerVersion('v2.1.0', '2.0.1'), true);
      expect(UpdateService.isNewerVersion('2.0.1', '2.0.1'), false);
      expect(UpdateService.isNewerVersion('1.9.9', '2.0.1'), false);
    });
  });

  group(
      'Scoped reset, smooth slider sync, routing filters, lifecycle permissions, and custom sound labels',
      () {
    setUp(() {
      SharedPreferences.setMockInitialValues({});
      SettingsStore.instance.resetForTesting();
      AlertProfileService.instance.profileNotifier.value =
          MobileAlertProfile.defaults();
      ApiService.putJsonOverride =
          (_, __) async => {'alerts': <String, dynamic>{}};
      NotificationService.instance.syncAndroidChannelsOverride = (_) async {};
      NativeAlarmBridge.checkPermissionsOverride = null;
    });

    tearDown(() {
      ApiService.putJsonOverride = null;
      SettingsStore.instance.resetForTesting();
      NotificationService.instance.syncAndroidChannelsOverride = null;
      NativeAlarmBridge.checkPermissionsOverride = null;
    });

    test(
        'AlertProfileService.resetRoutingOnly resets routing while preserving tiers and stepDownFollowUps',
        () async {
      final base = MobileAlertProfile.defaults();
      final customCritical = base.tiers[AlertTierKey.critical]!.copyWith(
        overrideVolume: 0.6,
        soundType: SoundSourceType.custom,
        customSoundUri: '/storage/emulated/0/Alarms/custom_siren.mp3',
      );
      final modified = base.copyWith(
        tiers: {...base.tiers, AlertTierKey.critical: customCritical},
        categoryDefaults: {
          ...base.categoryDefaults,
          'nws_severe': AlertTierKey.subtle
        },
        eventOverrides: {
          ...base.eventOverrides,
          'nws:Wind Advisory': AlertTierKey.critical
        },
        stepDownFollowUps: false,
      );
      AlertProfileService.instance.profileNotifier.value = modified;

      final synced = await AlertProfileService.instance.resetRoutingOnly();
      expect(synced, isTrue);

      final next = AlertProfileService.instance.profile;
      expect(next.categoryDefaults['nws_severe'], AlertTierKey.urgent);
      expect(next.eventOverrides.containsKey('nws:Wind Advisory'), isFalse);
      expect(next.tiers[AlertTierKey.critical]?.overrideVolume, 0.6);
      expect(
          next.tiers[AlertTierKey.critical]?.soundType, SoundSourceType.custom);
      expect(next.tiers[AlertTierKey.critical]?.customSoundUri,
          '/storage/emulated/0/Alarms/custom_siren.mp3');
      expect(next.stepDownFollowUps, isFalse);
    });

    testWidgets(
        'EventRoutingScreen Reset dialog cancels cleanly, resets routing only, and supports UNDO',
        (tester) async {
      final base = MobileAlertProfile.defaults();
      final customCritical = base.tiers[AlertTierKey.critical]!.copyWith(
        overrideVolume: 0.5,
        soundId: 'klaxon_pulse',
      );
      AlertProfileService.instance.profileNotifier.value = base.copyWith(
        tiers: {...base.tiers, AlertTierKey.critical: customCritical},
        categoryDefaults: {
          ...base.categoryDefaults,
          'nws_severe': AlertTierKey.off
        },
        eventOverrides: {
          ...base.eventOverrides,
          'nws:Wind Advisory': AlertTierKey.critical
        },
      );

      var saveCalls = 0;
      ApiService.putJsonOverride = (path, body) async {
        saveCalls++;
        return {'alerts': <String, dynamic>{}};
      };

      await tester.pumpWidget(
        MaterialApp(
          theme: MissionControlTheme.darkTheme,
          home: const EventRoutingScreen(),
        ),
      );
      await tester.pumpAndSettle();

      // 1. Tap Reset -> opens confirmation dialog without mutating profile
      await tester.tap(find.text('Reset'));
      await tester.pumpAndSettle();
      expect(saveCalls, 0);
      expect(find.text('Reset Routing Only'), findsOneWidget);
      expect(find.text('Reset Entire Profile'), findsOneWidget);
      expect(find.text('Cancel'), findsOneWidget);

      // 2. Tap Cancel -> profile untouched
      await tester.tap(find.text('Cancel'));
      await tester.pumpAndSettle();
      expect(saveCalls, 0);
      expect(
          AlertProfileService.instance.profile.categoryDefaults['nws_severe'],
          AlertTierKey.off);

      // 3. Tap Reset -> Reset Routing Only -> routing reset, tier preserved, UNDO snackbar shown
      await tester.tap(find.text('Reset'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Reset Routing Only'));
      await tester.pumpAndSettle();

      expect(saveCalls, 1);
      expect(
          AlertProfileService.instance.profile.categoryDefaults['nws_severe'],
          AlertTierKey.urgent);
      expect(
          AlertProfileService.instance.profile.eventOverrides
              .containsKey('nws:Wind Advisory'),
          isFalse);
      expect(
          AlertProfileService
              .instance.profile.tiers[AlertTierKey.critical]?.overrideVolume,
          0.5);
      expect(
          AlertProfileService
              .instance.profile.tiers[AlertTierKey.critical]?.soundId,
          'klaxon_pulse');
      expect(find.text('Routing reset to defaults (tier sounds kept)'),
          findsOneWidget);
      expect(find.text('UNDO'), findsOneWidget);

      // 4. Tap UNDO -> restores prior routing snapshot
      await tester.tap(find.text('UNDO'));
      await tester.pumpAndSettle();

      expect(saveCalls, 2);
      expect(
          AlertProfileService.instance.profile.categoryDefaults['nws_severe'],
          AlertTierKey.off);
      expect(
          AlertProfileService
              .instance.profile.eventOverrides['nws:Wind Advisory'],
          AlertTierKey.critical);
    });

    testWidgets(
        'EventRoutingScreen Reset Entire Profile and UNDO syncs Android channels',
        (tester) async {
      final base = MobileAlertProfile.defaults();
      final customCritical = base.tiers[AlertTierKey.critical]!.copyWith(
        overrideVolume: 0.4,
        soundId: 'classic_bell',
      );
      AlertProfileService.instance.profileNotifier.value = base.copyWith(
        tiers: {...base.tiers, AlertTierKey.critical: customCritical},
      );

      final syncedProfiles = <MobileAlertProfile>[];
      NotificationService.instance.syncAndroidChannelsOverride = (p) async {
        syncedProfiles.add(p);
      };

      await tester.pumpWidget(
        MaterialApp(
          theme: MissionControlTheme.darkTheme,
          home: const EventRoutingScreen(),
        ),
      );
      await tester.pumpAndSettle();

      await tester.tap(find.text('Reset'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Reset Entire Profile'));
      await tester.pumpAndSettle();

      expect(
          AlertProfileService
              .instance.profile.tiers[AlertTierKey.critical]?.overrideVolume,
          1.0);
      expect(
          AlertProfileService
              .instance.profile.tiers[AlertTierKey.critical]?.soundId,
          'eas_attention');
      expect(syncedProfiles.length, 1);
      expect(
          find.text('Entire alert profile reset to defaults'), findsOneWidget);

      await tester.tap(find.text('UNDO'));
      await tester.pumpAndSettle();

      expect(
          AlertProfileService
              .instance.profile.tiers[AlertTierKey.critical]?.overrideVolume,
          0.4);
      expect(
          AlertProfileService
              .instance.profile.tiers[AlertTierKey.critical]?.soundId,
          'classic_bell');
      expect(syncedProfiles.length, 2);
      expect(syncedProfiles.last.tiers[AlertTierKey.critical]?.soundId,
          'classic_bell');
    });

    testWidgets(
        'AlertTiersScreen slider drag updates UI smoothly and saves + syncs once on release',
        (tester) async {
      final base = MobileAlertProfile.defaults();
      AlertProfileService.instance.profileNotifier.value = base.copyWith(
        tiers: {
          ...base.tiers,
          AlertTierKey.critical:
              base.tiers[AlertTierKey.critical]!.copyWith(overrideVolume: 0.5),
        },
      );

      var saveCalls = 0;
      var syncCalls = 0;
      ApiService.putJsonOverride = (path, body) async {
        saveCalls++;
        return {'alerts': <String, dynamic>{}};
      };
      NotificationService.instance.syncAndroidChannelsOverride = (_) async {
        syncCalls++;
      };

      await tester.pumpWidget(
        MaterialApp(
          theme: MissionControlTheme.darkTheme,
          home: const AlertTiersScreen(),
        ),
      );
      await tester.pumpAndSettle();

      await tester.scrollUntilVisible(find.text('CRITICAL TIER'), 300,
          scrollable: find.byType(Scrollable).first);
      await tester.tap(find.text('CRITICAL TIER'));
      await tester.pumpAndSettle();
      await tester.scrollUntilVisible(find.byType(Slider), 200,
          scrollable: find.byType(Scrollable).first);
      final sliderFinder = find.byType(Slider).first;
      await tester.ensureVisible(sliderFinder);
      await tester.pumpAndSettle();

      final box = tester.getRect(sliderFinder);
      final startPoint = Offset(box.left + box.width * 0.45, box.center.dy);
      final midPoint = Offset(box.left + box.width * 0.7, box.center.dy);
      final endPoint = Offset(box.right - 8, box.center.dy);

      final gesture = await tester.startGesture(startPoint);
      await tester.pump();
      await gesture.moveTo(midPoint);
      await tester.pump();
      await gesture.moveTo(endPoint);
      await tester.pump();

      // Still dragging: zero backend saves and zero channel syncs, UI reflects 100%
      expect(saveCalls, 0);
      expect(syncCalls, 0);
      expect(find.text('100%'), findsOneWidget);

      // Release thumb: triggers exactly one save and one Android channel sync
      await gesture.up();
      await tester.pumpAndSettle();

      expect(saveCalls, 1);
      expect(syncCalls, 1);
      expect(
          AlertProfileService
              .instance.profile.tiers[AlertTierKey.critical]?.overrideVolume,
          1.0);
    });

    testWidgets(
        'EventRoutingScreen search auto-expands matching category and filters child events',
        (tester) async {
      await tester.pumpWidget(
        MaterialApp(
          theme: MissionControlTheme.darkTheme,
          home: const EventRoutingScreen(),
        ),
      );
      await tester.pumpAndSettle();

      // Before searching, Tornado Warning is collapsed inside NWS Severe Convective
      expect(find.text('Tornado Warning'), findsNothing);

      await tester.enterText(find.byType(TextField), 'Tornado');
      await tester.pumpAndSettle();

      // Matching category auto-expands and displays only the 3 Tornado events
      expect(find.text('NWS Severe Convective'), findsOneWidget);
      expect(find.text('3 matching events'), findsOneWidget);
      expect(find.text('Tornado Emergency'), findsOneWidget);
      expect(find.text('Tornado Warning'), findsOneWidget);
      expect(find.text('Tornado Watch'), findsOneWidget);
      expect(find.text('Severe Thunderstorm Warning'), findsNothing);
      expect(find.text('Special Weather Statement'), findsNothing);
      expect(find.text('NWS Winter Weather'), findsNothing);
    });

    testWidgets(
        'EventRoutingScreen displays empty state on zero matches and Clear Filters restores all categories',
        (tester) async {
      await tester.pumpWidget(
        MaterialApp(
          theme: MissionControlTheme.darkTheme,
          home: const EventRoutingScreen(),
        ),
      );
      await tester.pumpAndSettle();

      await tester.enterText(find.byType(TextField), 'NoSuchHazardEventXYZ');
      await tester.pumpAndSettle();

      expect(find.text('No matching alert events'), findsOneWidget);
      expect(find.text('Clear Filters'), findsOneWidget);
      expect(find.text('NWS Severe Convective'), findsNothing);

      await tester.tap(find.text('Clear Filters'));
      await tester.pumpAndSettle();

      final textField = tester.widget<TextField>(find.byType(TextField));
      expect(textField.controller?.text, isEmpty);
      expect(find.text('No matching alert events'), findsNothing);
      expect(find.text('NWS Severe Convective'), findsOneWidget);
    });

    testWidgets(
        'AlertTiersScreen refreshes permission chips automatically on AppLifecycleState.resumed',
        (tester) async {
      var perms = const DeviceAlertPermissions(
        notifications: false,
        dndOverride: false,
        fullScreenIntent: false,
      );
      var checkCalls = 0;
      NativeAlarmBridge.checkPermissionsOverride = () async {
        checkCalls++;
        return perms;
      };

      await tester.pumpWidget(
        MaterialApp(
          theme: MissionControlTheme.darkTheme,
          home: const AlertTiersScreen(),
        ),
      );
      await tester.pumpAndSettle();

      expect(checkCalls, 1);
      expect(find.byIcon(Icons.warning_amber), findsAtLeastNWidgets(1));
      expect(find.byIcon(Icons.check_circle), findsNothing);

      // Simulate returning from OS settings with permissions granted
      perms = const DeviceAlertPermissions(
        notifications: true,
        dndOverride: true,
        fullScreenIntent: true,
      );
      tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.resumed);
      await tester.pumpAndSettle();

      expect(checkCalls, 2);
      expect(find.byIcon(Icons.check_circle), findsAtLeastNWidgets(1));
      expect(find.byIcon(Icons.warning_amber), findsNothing);
    });

    test(
        'formatCustomSoundLabel resolves filenames from file paths, URIs, and content URIs',
        () {
      expect(formatCustomSoundLabel(null), 'Custom Device Sound...');
      expect(formatCustomSoundLabel('   '), 'Custom Device Sound...');
      expect(
        formatCustomSoundLabel('/storage/emulated/0/Alarms/tornado_siren.mp3'),
        'Custom: tornado_siren.mp3',
      );
      expect(
        formatCustomSoundLabel(
            'file:///Users/ops/Sounds/My%20Alert%20Tone.wav'),
        'Custom: My Alert Tone.wav',
      );
      expect(
        formatCustomSoundLabel(
            'content://media/internal/audio/media/42?title=Argon&canonical=1'),
        'Custom: Argon',
      );
      expect(
        formatCustomSoundLabel(
            'content://com.android.externalstorage.documents/document/primary%3AAlarms%2Fklaxon_01.ogg'),
        'Custom: klaxon_01.ogg',
      );
    });

    testWidgets(
        'AlertTiersScreen displays decoded custom sound filename in tier dropdown',
        (tester) async {
      final base = MobileAlertProfile.defaults();
      AlertProfileService.instance.profileNotifier.value = base.copyWith(
        tiers: {
          ...base.tiers,
          AlertTierKey.critical: base.tiers[AlertTierKey.critical]!.copyWith(
            soundType: SoundSourceType.custom,
            customSoundUri:
                'file:///storage/emulated/0/Alarms/Red%20Alert%20Siren.mp3',
          ),
        },
      );

      await tester.pumpWidget(
        MaterialApp(
          theme: MissionControlTheme.darkTheme,
          home: const AlertTiersScreen(),
        ),
      );
      await tester.pumpAndSettle();

      await tester.scrollUntilVisible(find.text('CRITICAL TIER'), 300,
          scrollable: find.byType(Scrollable).first);
      await tester.tap(find.text('CRITICAL TIER'));
      await tester.pumpAndSettle();
      await tester.scrollUntilVisible(
          find.text('Custom: Red Alert Siren.mp3'), 300,
          scrollable: find.byType(Scrollable).first);
      expect(find.text('Custom: Red Alert Siren.mp3'), findsOneWidget);
      expect(find.text('Custom Device Sound...'), findsNothing);
    });
  });

  group('Compact push server tier contract', () {
    setUp(() {
      SharedPreferences.setMockInitialValues({});
      AlertProfileService.instance.profileNotifier.value =
          MobileAlertProfile.defaults();
      NotificationService.instance.onNotificationResolvedForTesting = null;
    });

    tearDown(() {
      NotificationService.instance.onNotificationResolvedForTesting = null;
      NotificationService.instance.activeAlarm.value = null;
    });

    test(
        'AlertTierKeyX.tryParseWire parses canonical keys, legacy aliases, and returns null for unknown values',
        () {
      expect(AlertTierKeyX.tryParseWire('off'), AlertTierKey.off);
      expect(AlertTierKeyX.tryParseWire('subtle'), AlertTierKey.subtle);
      expect(AlertTierKeyX.tryParseWire('low'), AlertTierKey.subtle);
      expect(AlertTierKeyX.tryParseWire('standard'), AlertTierKey.standard);
      expect(AlertTierKeyX.tryParseWire('medium'), AlertTierKey.standard);
      expect(AlertTierKeyX.tryParseWire('urgent'), AlertTierKey.urgent);
      expect(AlertTierKeyX.tryParseWire('high'), AlertTierKey.urgent);
      expect(AlertTierKeyX.tryParseWire('critical'), AlertTierKey.critical);
      expect(AlertTierKeyX.tryParseWire('extreme'), AlertTierKey.critical);
      expect(AlertTierKeyX.tryParseWire(''), isNull);
      expect(AlertTierKeyX.tryParseWire(null), isNull);
      expect(AlertTierKeyX.tryParseWire('unrecognized-tier'), isNull);
    });

    test(
        'handleCompactPushMessage honors valid server data[tier] and legacy aliases in foreground and background',
        () async {
      final recorded = <({
        AlertTierKey tier,
        AlertTierKey? forced,
        bool fromBg,
        List<String> facs
      })>[];
      NotificationService.instance.onNotificationResolvedForTesting = (
        alert,
        resolved, {
        forcedTier,
        required fromBackground,
        required facilityNames,
      }) {
        recorded.add((
          tier: resolved.tierKey,
          forced: forcedTier,
          fromBg: fromBackground,
          facs: facilityNames,
        ));
      };

      // Even if src is empty (which would locally classify as subtle), server tier 'urgent' is honored.
      await NotificationService.instance.handleCompactPushMessage(
        {
          'aid': 'usgs:ci1',
          'ev': 'Earthquake M5.4',
          'src': '',
          'tier': 'urgent',
          'facNames': 'HQ West, Plant Alpha',
        },
        fromBackground: true,
      );

      // Legacy alias 'extreme' maps to critical.
      await NotificationService.instance.handleCompactPushMessage(
        {
          'aid': 'tsunami:1',
          'ev': 'Tsunami Watch',
          'src': 'tsunami',
          'tier': 'extreme',
          'facNames': 'Coastal Pier',
        },
        fromBackground: true,
      );

      // Server tier 'off' suppresses notification cleanly.
      await NotificationService.instance.handleCompactPushMessage(
        {
          'aid': 'nws:1',
          'ev': 'Tornado Warning',
          'src': 'nws',
          'tier': 'off',
          'facNames': 'HQ West',
        },
        fromBackground: false,
      );

      expect(recorded.length, 3);
      expect(recorded[0].tier, AlertTierKey.urgent);
      expect(recorded[0].forced, AlertTierKey.urgent);
      expect(recorded[0].fromBg, true);
      expect(recorded[0].facs, ['HQ West', 'Plant Alpha']);

      expect(recorded[1].tier, AlertTierKey.critical);
      expect(recorded[1].forced, AlertTierKey.critical);
      expect(recorded[1].facs, ['Coastal Pier']);

      expect(recorded[2].tier, AlertTierKey.off);
      expect(recorded[2].forced, AlertTierKey.off);
      expect(recorded[2].fromBg, false);
    });

    test('a background message Android already showed is not shown twice',
        () async {
      final shown = <String>[];
      NotificationService.instance.onNotificationResolvedForTesting = (
        alert,
        resolved, {
        forcedTier,
        required fromBackground,
        required facilityNames,
      }) {
        shown.add(alert.id);
      };
      SharedPreferences.setMockInitialValues({
        'seen_alert_ids_v1': <String>['old'],
      });

      await handleBackgroundPush(const RemoteMessage(
        notification: RemoteNotification(title: 'Flood Watch'),
        data: {'aid': 'nws:shown', 'ev': 'Flood Watch', 'tier': 'standard'},
      ));
      expect(shown, isEmpty);
      final prefs = await SharedPreferences.getInstance();
      expect(prefs.getStringList('seen_alert_ids_v1'), contains('nws:shown'));

      // Alarms carry no notification of their own, so the app must show them.
      await handleBackgroundPush(const RemoteMessage(
        data: {
          'aid': 'nws:alarm',
          'ev': 'Tornado Warning',
          'tier': 'critical',
        },
      ));
      expect(shown, ['nws:alarm']);
    });

    test(
        'handleCompactPushMessage falls back to local tier resolution when data[tier] is absent or unknown',
        () async {
      final recorded = <({AlertTierKey tier, AlertTierKey? forced})>[];
      NotificationService.instance.onNotificationResolvedForTesting = (
        alert,
        resolved, {
        forcedTier,
        required fromBackground,
        required facilityNames,
      }) {
        recorded.add((tier: resolved.tierKey, forced: forcedTier));
      };

      // Missing tier: SPC HIGH resolves locally to critical via eventOverrides['spc:HIGH'].
      await NotificationService.instance.handleCompactPushMessage(
        {
          'aid': 'spc:high-1',
          'ev': 'Severe Weather Outlook: High Risk',
          'src': 'spc',
          'rc': 'HIGH',
        },
        fromBackground: true,
      );

      // Unknown tier: USGS resolves locally to urgent via categoryDefaults['usgs'].
      await NotificationService.instance.handleCompactPushMessage(
        {
          'aid': 'usgs:eq-1',
          'ev': 'Earthquake M5.1',
          'src': 'usgs',
          'tier': 'not_a_real_tier',
        },
        fromBackground: true,
      );

      expect(recorded.length, 2);
      expect(recorded[0].forced, isNull);
      expect(recorded[0].tier, AlertTierKey.critical);
      expect(recorded[1].forced, isNull);
      expect(recorded[1].tier, AlertTierKey.urgent);
    });
  });

  group(
      'Unified mobile notification controls, presets, channel rotation, permissions, device push, and WPC normalization',
      () {
    setUp(() {
      SharedPreferences.setMockInitialValues({});
      SettingsStore.instance.resetForTesting();
      AlertProfileService.instance.profileNotifier.value =
          MobileAlertProfile.defaults();
      ApiService.putJsonOverride =
          (_, __) async => {'alerts': <String, dynamic>{}};
      NotificationService.instance.syncAndroidChannelsOverride = (_) async {};
      NotificationService.instance.requestPermissionsOverride = null;
      NativeAlarmBridge.checkPermissionsOverride = null;
      NativeAlarmBridge.openAppNotificationSettingsOverride = null;
      PushService.instance.resetForTesting();
    });

    tearDown(() {
      ApiService.putJsonOverride = null;
      SettingsStore.instance.resetForTesting();
      NotificationService.instance.syncAndroidChannelsOverride = null;
      NotificationService.instance.requestPermissionsOverride = null;
      NativeAlarmBridge.checkPermissionsOverride = null;
      NativeAlarmBridge.openAppNotificationSettingsOverride = null;
      PushService.instance.resetForTesting();
    });

    test(
        'channelIdForTier rotates on bypassDnd, customSoundUri, and mode changes, and supersededChannelIdsForTier finds stale channels',
        () {
      final base = MobileAlertProfile.defaults().tiers[AlertTierKey.urgent]!;
      final idBase =
          NotificationService.channelIdForTier(AlertTierKey.urgent, base);

      final idBypassDnd = NotificationService.channelIdForTier(
        AlertTierKey.urgent,
        base.copyWith(bypassDnd: !base.bypassDnd),
      );
      final idCustomA = NotificationService.channelIdForTier(
        AlertTierKey.urgent,
        base.copyWith(
            soundType: SoundSourceType.custom,
            customSoundUri: 'content://media/audio/1'),
      );
      final idCustomB = NotificationService.channelIdForTier(
        AlertTierKey.urgent,
        base.copyWith(
            soundType: SoundSourceType.custom,
            customSoundUri: 'content://media/audio/2'),
      );
      final idAlarmMode = NotificationService.channelIdForTier(
        AlertTierKey.urgent,
        base.copyWith(mode: AlertDeliveryMode.alarm),
      );

      expect(idBypassDnd, isNot(idBase));
      expect(idCustomA, isNot(idBase));
      expect(idCustomB, isNot(idCustomA));
      expect(idAlarmMode, isNot(idBase));

      final stale = NotificationService.supersededChannelIdsForTier(
        AlertTierKey.urgent,
        idCustomB,
        [idBase, idBypassDnd, idCustomA, idCustomB, 'tier_critical_other'],
      );
      expect(stale, containsAll([idBase, idBypassDnd, idCustomA]));
      expect(stale, isNot(contains(idCustomB)));
      expect(stale, isNot(contains('tier_critical_other')));
    });

    test(
        'Balanced is default calm profile, presets update tiers cleanly, and existing user customizations survive JSON upgrade',
        () {
      final defaults = MobileAlertProfile.defaults();
      expect(defaults.detectPreset(), AlertProfilePreset.balanced);
      expect(defaults.tiers[AlertTierKey.urgent]?.overrideSilent, isFalse);
      expect(defaults.tiers[AlertTierKey.urgent]?.bypassDnd, isFalse);
      expect(defaults.tiers[AlertTierKey.critical]?.bypassDnd, isFalse);

      final quiet = defaults.applyPreset(AlertProfilePreset.quiet);
      expect(quiet.detectPreset(), AlertProfilePreset.quiet);
      expect(quiet.tiers[AlertTierKey.critical]?.mode,
          AlertDeliveryMode.notification);
      expect(quiet.tiers[AlertTierKey.critical]?.overrideSilent, isFalse);

      final high = quiet.applyPreset(AlertProfilePreset.highPriority);
      expect(high.detectPreset(), AlertProfilePreset.highPriority);
      expect(high.tiers[AlertTierKey.urgent]?.overrideSilent, isTrue);
      expect(high.tiers[AlertTierKey.urgent]?.bypassDnd, isTrue);
      expect(high.tiers[AlertTierKey.critical]?.bypassDnd, isTrue);

      // Existing customized profile loaded from JSON preserves prior overrideSilent/bypassDnd values
      final upgraded = MobileAlertProfile.fromJson({
        'version': 2,
        'tiers': {
          'urgent': {
            'label': 'Urgent',
            'mode': 'notification',
            'vibrate': 'once',
            'overrideSilent': true,
            'overrideVolume': 0.9,
            'bypassDnd': true,
            'soundType': 'bundled',
            'soundId': 'urgent_triad',
          },
        },
      });
      expect(upgraded.tiers[AlertTierKey.urgent]?.overrideSilent, isTrue);
      expect(upgraded.tiers[AlertTierKey.urgent]?.bypassDnd, isTrue);
      expect(upgraded.tiers[AlertTierKey.urgent]?.overrideVolume, 0.9);
    });

    test(
        'WPC Excessive Rainfall Outlook resolves to wpc_ero and migrates legacy wpc keys from JSON',
        () {
      final profile = MobileAlertProfile.fromJson({
        'categoryDefaults': {'wpc': 'urgent'},
        'eventOverrides': {'wpc:HIGH': 'critical'},
      });
      expect(profile.categoryDefaults['wpc_ero'], AlertTierKey.urgent);
      expect(profile.categoryDefaults.containsKey('wpc'), isFalse);
      expect(profile.eventOverrides['wpc_ero:HIGH'], AlertTierKey.critical);

      final wpcModerate = _makeAlert(
        event: 'Excessive Rainfall Outlook: Moderate Risk',
        sourceFeed: 'wpc',
        riskCode: 'MDT',
      );
      final wpcHigh = _makeAlert(
        event: 'Excessive Rainfall Outlook: High Risk',
        sourceFeed: 'wpc',
        riskCode: 'HIGH',
      );
      expect(MobileAlertProfile.classifyCategory(wpcModerate), 'wpc_ero');
      expect(profile.resolveForAlert(wpcModerate).tierKey, AlertTierKey.urgent);
      expect(profile.resolveForAlert(wpcHigh).tierKey, AlertTierKey.critical);
    });

    testWidgets(
        'Notifications permission chip calls cross-platform requestPermissions and opens settings when denied',
        (tester) async {
      var requestCalls = 0;
      var openSettingsCalls = 0;
      NotificationService.instance.requestPermissionsOverride = () async {
        requestCalls++;
        return false;
      };
      NativeAlarmBridge.openAppNotificationSettingsOverride = () async {
        openSettingsCalls++;
      };
      NativeAlarmBridge.checkPermissionsOverride =
          () async => const DeviceAlertPermissions(notifications: false);

      await tester.pumpWidget(
        MaterialApp(
          theme: MissionControlTheme.darkTheme,
          home: const AlertTiersScreen(),
        ),
      );
      await tester.pumpAndSettle();

      await tester.scrollUntilVisible(find.text('Notifications'), 200,
          scrollable: find.byType(Scrollable).first);
      await tester.ensureVisible(find.text('Notifications'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Notifications'));
      await tester.pumpAndSettle();

      expect(requestCalls, 1);
      expect(openSettingsCalls, 1);
    });

    testWidgets(
        'Selecting Quiet and High-Priority presets updates tiers and syncs Android channels in one action',
        (tester) async {
      final syncedProfiles = <MobileAlertProfile>[];
      NotificationService.instance.syncAndroidChannelsOverride = (p) async {
        syncedProfiles.add(p);
      };

      await tester.pumpWidget(
        MaterialApp(
          theme: MissionControlTheme.darkTheme,
          home: const AlertTiersScreen(),
        ),
      );
      await tester.pumpAndSettle();

      await tester.scrollUntilVisible(
          find.byKey(const Key('preset_quiet')), 200,
          scrollable: find.byType(Scrollable).first);
      await tester.tap(find.byKey(const Key('preset_quiet')));
      await tester.pumpAndSettle();
      expect(syncedProfiles.length, 1);
      expect(AlertProfileService.instance.profile.detectPreset(),
          AlertProfilePreset.quiet);
      expect(
          AlertProfileService
              .instance.profile.tiers[AlertTierKey.critical]?.overrideSilent,
          isFalse);

      await tester.scrollUntilVisible(
          find.byKey(const Key('preset_highPriority')), 200,
          scrollable: find.byType(Scrollable).first);
      await tester.tap(find.byKey(const Key('preset_highPriority')));
      await tester.pumpAndSettle();
      expect(syncedProfiles.length, 2);
      expect(AlertProfileService.instance.profile.detectPreset(),
          AlertProfilePreset.highPriority);
      expect(
          AlertProfileService
              .instance.profile.tiers[AlertTierKey.urgent]?.bypassDnd,
          isTrue);
    });

    testWidgets(
        'This Device card toggles push off/on locally and sends edited/OS device label instead of hardcoded string',
        (tester) async {
      final push = PushService.instance;
      push.isMobilePlatformOverride = () => true;
      push.platformNameOverride = () => 'android';
      push.deviceModelOverride = () async => 'Google Pixel 9';
      push.fcmToken.value = 'fcm-token-device-test-1234567890';
      final registeredLabels = <String>[];
      final unregisteredTokens = <String>[];
      push.registerDeviceTokenOverride = (token, platform, deviceName) async {
        registeredLabels.add(deviceName);
        return PushRegistration.saved;
      };
      push.unregisterDeviceTokenOverride = (token) async {
        unregisteredTokens.add(token);
        return true;
      };

      await tester.pumpWidget(
        MaterialApp(
          theme: MissionControlTheme.darkTheme,
          home: const AlertTiersScreen(),
        ),
      );
      await tester.pumpAndSettle();

      expect(find.text('Google Pixel 9'), findsOneWidget);
      expect(find.text('Region Alerts Mobile'), findsNothing);

      // Edit device label -> re-registers with custom label
      await tester.tap(find.byKey(const Key('edit_device_label_button')));
      await tester.pumpAndSettle();
      await tester.enterText(
          find.byKey(const Key('edit_device_label_field')), 'Field iPad');
      await tester.tap(find.text('Save'));
      await tester.pumpAndSettle();

      expect(find.text('Field iPad'), findsOneWidget);
      expect(registeredLabels, contains('Field iPad'));
      expect(registeredLabels, isNot(contains('Region Alerts Mobile')));

      // Toggle Push Notifications on This Device off -> unregisters token and updates status
      await tester.tap(find.byKey(const Key('this_device_push_switch')));
      await tester.pumpAndSettle();

      expect(unregisteredTokens, ['fcm-token-device-test-1234567890']);
      expect(push.devicePushEnabled.value, isFalse);
      expect(find.textContaining('Paused on this device'), findsOneWidget);
    });
  });
}
