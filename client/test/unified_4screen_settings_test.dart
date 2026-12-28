// client/test/unified_4screen_settings_test.dart
// Unit and widget tests for unified 4-Screen Settings models, Stitch 4-tab
// mobile settings UI, and Stitch consolidated/expanded alert cards.

import 'dart:convert';
// ignore: deprecated_member_use
import 'package:flutter/material.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:region_alerts_client/design_tokens.g.dart';
import 'package:region_alerts_client/models/alert.dart';
import 'package:region_alerts_client/models/alert_tier.dart';
import 'package:region_alerts_client/models/facility.dart';
import 'package:region_alerts_client/models/unified_settings.dart';
import 'package:region_alerts_client/screens/admin_dispatchers_screen.dart';
import 'package:region_alerts_client/screens/admin_feeds_screen.dart';
import 'package:region_alerts_client/screens/alert_tiers_screen.dart';
import 'package:region_alerts_client/screens/contact_methods_screen.dart';
import 'package:region_alerts_client/screens/event_routing_screen.dart';
import 'package:region_alerts_client/screens/settings_screen.dart';
import 'package:region_alerts_client/services/alert_profile_service.dart';
import 'package:region_alerts_client/services/api_service.dart';
import 'package:region_alerts_client/services/auth_service.dart';
import 'package:region_alerts_client/services/push_service.dart';
import 'package:region_alerts_client/services/settings_store.dart';
import 'package:region_alerts_client/theme.dart';
import 'package:region_alerts_client/widgets/stitch_alert_card.dart';
import 'package:region_alerts_client/widgets/stitch_settings_components.dart';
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
  });

  test(
      'AlertingFeedSpec contains strictly the 12 alerting feeds and excludes map-only layers',
      () {
    expect(AlertingFeedSpec.all.length, 12);
    final ids = AlertingFeedSpec.all.map((f) => f.id).toSet();
    for (final excluded in [
      'rivers',
      'ndbc',
      'iem',
      'flights',
      'thermalHotspots'
    ]) {
      expect(ids.contains(excluded), isFalse);
    }
  });

  test(
      'QuietHoursConfig and AllClearConfig round-trip cleanly with legacy tier migration',
      () {
    final qh = QuietHoursConfig.fromJson({
      'enabled': true,
      'startTime': '21:00',
      'endTime': '07:00',
      'bypassLevels': ['extreme', 'high'],
    });
    expect(qh.bypassLevels, [AlertTierKey.critical, AlertTierKey.urgent]);
    expect(qh.toJson()['bypassLevels'], ['critical', 'urgent']);

    final ac = AllClearConfig.fromJson({
      'mode': 'per_level',
      'defaultLevel': 'low',
      'perLevel': {'extreme': 'medium'},
    });
    expect(ac.mode, 'per_level');
    expect(ac.defaultLevel, AlertTierKey.subtle);
    expect(ac.perLevel[AlertTierKey.critical], AlertTierKey.standard);
  });

  test('SecretStatus displays write-only labels without leaking values', () {
    expect(
        SecretStatus.fromJson({'configured': false, 'source': null})
            .displayLabel,
        'Not configured');
    expect(
        SecretStatus.fromJson({'configured': true, 'source': 'env'})
            .displayLabel,
        'Configured via environment');
    expect(
        SecretStatus.fromJson({'configured': true, 'source': 'saved'})
            .displayLabel,
        'Saved (••••••••)');
  });

  test(
      'UserContactsSettings parses optional methods and dispatcherAvailability',
      () {
    final contacts = UserContactsSettings.fromJson(
      {
        'email': {
          'enabled': true,
          'destination': 'ops@test.com',
          'levels': ['critical', 'urgent']
        },
        'telegram': {
          'enabled': false,
          'destination': '',
          'levels': ['critical']
        },
      },
      availJson: {
        'email': {'enabled': true, 'configured': true},
        'whatsapp': {'enabled': false, 'configured': false},
      },
    );
    expect(contacts.email.enabled, isTrue);
    expect(contacts.email.levels, [AlertTierKey.critical, AlertTierKey.urgent]);
    expect(contacts.availability['email']?.configured, isTrue);
    expect(contacts.availability['whatsapp']?.enabled, isFalse);
  });

  group('Stitch 4-Screen Settings UI', () {
    testWidgets(
        'non-admin user sees Alerts and Contacts tabs with sticky header and status pill',
        (tester) async {
      AuthService.instance.userNotifier.value = const AuthUserProfile(
        email: 'operator@example.com',
        name: 'Operator',
        role: 'viewer',
      );

      await tester.pumpWidget(
        MaterialApp(
          theme: MissionControlTheme.darkTheme,
          home: const SettingsScreen(),
        ),
      );
      await tester.pumpAndSettle();

      expect(find.text('Settings'), findsOneWidget);
      expect(find.text('Personal'), findsOneWidget);
      expect(find.textContaining('user-alerts'), findsNothing);
      expect(
          find.byKey(const Key('settings_header_save_button')), findsOneWidget);
      expect(find.byKey(const Key('settings_tab_alerts')), findsOneWidget);
      expect(find.byKey(const Key('settings_tab_contacts')), findsOneWidget);
      expect(find.byKey(const Key('settings_tab_feeds')), findsNothing);
      expect(find.byKey(const Key('settings_tab_dispatch')), findsNothing);

      await tester.tap(find.byKey(const Key('settings_tab_contacts')));
      await tester.pumpAndSettle();
      expect(find.text('Personal'), findsOneWidget);
      expect(find.textContaining('user-contacts'), findsNothing);
      expect(find.text('Connected App'), findsOneWidget);
      expect(find.text('Always On'), findsOneWidget);
    });

    testWidgets(
        'admin user sees all 4 tabs and can switch across Alerts, Contacts, Feeds, and Dispatch',
        (tester) async {
      AuthService.instance.userNotifier.value = const AuthUserProfile(
        email: 'admin@example.com',
        name: 'Admin User',
        role: 'admin',
      );

      await tester.pumpWidget(
        MaterialApp(
          theme: MissionControlTheme.darkTheme,
          home: const SettingsScreen(),
        ),
      );
      await tester.pumpAndSettle();

      expect(find.byKey(const Key('settings_tab_alerts')), findsOneWidget);
      expect(find.byKey(const Key('settings_tab_contacts')), findsOneWidget);
      expect(find.byKey(const Key('settings_tab_feeds')), findsOneWidget);
      expect(find.byKey(const Key('settings_tab_dispatch')), findsOneWidget);

      await tester.tap(find.byKey(const Key('settings_tab_feeds')));
      await tester.pumpAndSettle();
      expect(find.text('System'), findsOneWidget);
      expect(find.textContaining('system-feeds'), findsNothing);
      expect(find.text('NOAA NWS Alerts'), findsOneWidget);

      await tester.tap(find.byKey(const Key('settings_tab_dispatch')));
      await tester.pumpAndSettle();
      expect(find.text('System'), findsOneWidget);
      expect(find.textContaining('system-dispatchers'), findsNothing);
      expect(find.text('Mobile Push'), findsOneWidget);
      expect(find.text('Always On'), findsOneWidget);
    });
  });

  group('Plain-language Catalog Guides & Contextual Help', () {
    test(
        'BundledToneCatalog uses human-readable proportionate labels without emergency siren jargon',
        () {
      final labels = BundledToneCatalog.all.map((t) => t.label).toList();
      expect(
          labels,
          containsAll([
            'Attention Tone',
            'Pulsing Tone',
            'High-Low Tone',
            'Classic Bell'
          ]));
      for (final tone in BundledToneCatalog.all) {
        final combined = '${tone.label} ${tone.description}'.toLowerCase();
        expect(combined.contains('siren'), isFalse);
        expect(combined.contains('klaxon'), isFalse);
        expect(combined.contains('emergency'), isFalse);
      }
    });

    test(
        'CatalogGuideStore parses server feedCatalog entries and provides 12-feed fallbacks',
        () {
      final fallback = CatalogGuideStore.fallback();
      for (final feed in AlertingFeedSpec.all) {
        final guide = fallback.feedGuide(feed.id);
        expect(guide, isNotNull,
            reason: 'Missing fallback guide for ${feed.id}');
        expect(guide!.description.isNotEmpty, isTrue);
        expect(guide.plainLabel.isNotEmpty, isTrue);
      }

      final parsed = CatalogGuideStore.fromJson([
        {
          'id': 'wpc',
          'label': 'NOAA WPC Rainfall',
          'plainLabel': 'Heavy Rainfall & Flash Flood Outlooks',
          'description': 'Server rainfall outlook description',
          'helpText': 'Min Rainfall Risk (1-4) threshold guide',
          'events': [
            {
              'key': 'wpc:MDT',
              'label': 'Moderate Risk (Level 3/4)',
              'plainLabel': 'Moderate Heavy Rainfall Risk',
              'description': 'At least a 40% chance of flash flooding.',
              'helpText': 'Level 3 of 4 on the rainfall risk scale.',
            },
          ],
        },
      ]);
      expect(parsed.feedGuide('wpc')?.description,
          'Server rainfall outlook description');
      expect(parsed.eventGuide('wpc_ero:MDT')?.plainLabel,
          'Moderate Heavy Rainfall Risk');
    });

    testWidgets(
        'StitchHelpButton renders across all 6 mobile settings screens and opens guide sheet',
        (tester) async {
      AuthService.instance.userNotifier.value = const AuthUserProfile(
        email: 'admin@example.com',
        name: 'Admin User',
        role: 'admin',
      );

      final screens = <Widget>[
        const SettingsScreen(),
        const AlertTiersScreen(),
        const EventRoutingScreen(),
        const Scaffold(body: ContactsTabContent()),
        const Scaffold(body: AdminFeedsTabContent()),
        const AdminDispatchersScreen(),
      ];

      for (final screen in screens) {
        await tester.pumpWidget(
          MaterialApp(
            theme: MissionControlTheme.darkTheme,
            home: screen,
          ),
        );
        await tester.pumpAndSettle();
        expect(
          find.byType(StitchHelpButton),
          findsWidgets,
          reason: 'Expected StitchHelpButton on ${screen.runtimeType}',
        );
      }

      // Tap a StitchHelpButton on the currently mounted screen to verify bottom sheet opens
      await tester.tap(find.byType(StitchHelpButton).first);
      await tester.pumpAndSettle();
      expect(find.text('Catalog Plain-Language Guide'), findsOneWidget);
    });

    testWidgets(
        'SettingsScreen uses Test Alert Tone and Silence instead of Test Siren Alarm',
        (tester) async {
      await tester.pumpWidget(
        MaterialApp(
          theme: MissionControlTheme.darkTheme,
          home: const SettingsScreen(),
        ),
      );
      await tester.pumpAndSettle();

      await tester.scrollUntilVisible(
          find.text('Audio Alert Verification'), 300);
      await tester.pumpAndSettle();

      expect(find.text('Test Alert Tone'), findsOneWidget);
      expect(find.text('Silence'), findsOneWidget);
      expect(find.text('Test Siren Alarm'), findsNothing);
    });
  });

  group('Stitch Alert Shade Cards', () {
    const facilities = [
      Facility(
          id: 'fac-1',
          name: 'Dallas DC',
          lat: 32.78,
          lon: -96.80,
          state: 'TX',
          county: 'Dallas'),
      Facility(
          id: 'fac-2',
          name: 'Fort Worth Hub',
          lat: 32.75,
          lon: -97.33,
          state: 'TX',
          county: 'Tarrant'),
    ];
    final alert = HazardAlert(
      id: 'alert-tornado-1',
      event: 'Tornado Warning',
      severity: 'Extreme',
      urgency: 'Immediate',
      certainty: 'Observed',
      headline: 'Tornado Warning issued for Dallas County',
      areaDesc: 'Dallas County; Tarrant County',
      instruction: 'Move to an interior room on the lowest floor.',
      effective: DateTime.now().subtract(const Duration(minutes: 5)),
      expires: DateTime.now().add(const Duration(minutes: 40)),
      sourceFeed: 'nws',
      affectedFacilityIds: const ['fac-1', 'fac-2'],
    );

    testWidgets(
        'StitchConsolidatedAlertCard renders urgency, source, countdown, and facility summary',
        (tester) async {
      var tapped = false;
      await tester.pumpWidget(
        MaterialApp(
          theme: MissionControlTheme.darkTheme,
          home: Scaffold(
            body: StitchConsolidatedAlertCard(
              alert: alert,
              facilities: facilities,
              onTap: () => tapped = true,
            ),
          ),
        ),
      );

      expect(find.text('EXTREME · NWS'), findsOneWidget);
      expect(find.text('Tornado Warning'), findsOneWidget);
      expect(find.text('2 facilities impacted'), findsOneWidget);
      expect(find.textContaining('Dallas DC, Fort Worth Hub'), findsOneWidget);
      expect(find.textContaining('Expires in'), findsOneWidget);

      await tester.tap(find.text('Tornado Warning'));
      expect(tapped, isTrue);
    });

    testWidgets(
        'StitchExpandedAlertCard renders impacted facilities and actions with NO Acknowledge button',
        (tester) async {
      var mapTapped = false;
      var copyTapped = false;
      await tester.pumpWidget(
        MaterialApp(
          theme: MissionControlTheme.darkTheme,
          home: Scaffold(
            body: SingleChildScrollView(
              child: StitchExpandedAlertCard(
                alert: alert,
                facilities: facilities,
                onViewOnMap: () => mapTapped = true,
                onCopySummary: () => copyTapped = true,
              ),
            ),
          ),
        ),
      );

      expect(find.text('Tornado Warning'), findsOneWidget);
      expect(find.textContaining('EXTREME · NWS'), findsOneWidget);
      expect(find.textContaining('Dallas DC'), findsOneWidget);
      expect(find.textContaining('Fort Worth Hub'), findsOneWidget);
      expect(find.text('View on Map'), findsOneWidget);
      expect(find.text('Copy Summary'), findsOneWidget);

      // Strictly enforce product constraint: no Acknowledge button or tracking
      expect(find.textContaining('Acknowledge'), findsNothing);
      expect(find.textContaining('ACKNOWLEDGE'), findsNothing);

      await tester.tap(find.byKey(const Key('alert_detail_view_on_map')));
      expect(mapTapped, isTrue);

      await tester.tap(find.text('Copy Summary'));
      expect(copyTapped, isTrue);
    });
  });

  group(
      'Unified USER_ALERTS sparse patches, offline dirty queue, customSoundUri isolation & sign-out',
      () {
    test(
        'tier edit and quiet hours toggle send isolated sparse patches to PUT /api/me/alerts',
        () async {
      final putBodies = <Map<String, dynamic>>[];
      final serverAlerts = <String, dynamic>{
        'quietHours': const QuietHoursConfig().toJson(),
        'displayRollup': true,
        'mobileAlertProfile': MobileAlertProfile.defaults().toJson(),
      };

      ApiService.putJsonOverride = (path, body) async {
        expect(path, '/api/me/alerts');
        putBodies.add(Map<String, dynamic>.from(body));
        final patch = Map<String, dynamic>.from(body['alerts'] as Map);
        if (patch['quietHours'] is Map) {
          serverAlerts['quietHours'] = patch['quietHours'];
        }
        if (patch['mobileAlertProfile'] is Map) {
          final profPatch =
              Map<String, dynamic>.from(patch['mobileAlertProfile'] as Map);
          final existingProf = Map<String, dynamic>.from(
              serverAlerts['mobileAlertProfile'] as Map);
          if (profPatch['tiers'] is Map) {
            final existingTiers =
                Map<String, dynamic>.from(existingProf['tiers'] as Map);
            existingTiers
                .addAll(Map<String, dynamic>.from(profPatch['tiers'] as Map));
            existingProf['tiers'] = existingTiers;
          }
          serverAlerts['mobileAlertProfile'] = existingProf;
        }
        return {'success': true, 'alerts': serverAlerts};
      };

      // 1. Edit Critical tier volume
      final critical =
          AlertProfileService.instance.profile.tiers[AlertTierKey.critical]!;
      final tierOk = await AlertProfileService.instance.updateTier(
        AlertTierKey.critical,
        critical.copyWith(overrideVolume: 0.7),
      );
      expect(tierOk, isTrue);
      expect(putBodies.length, 1);
      final tierAlertsPatch = putBodies[0]['alerts'] as Map<String, dynamic>;
      expect(tierAlertsPatch.keys.toList(), ['mobileAlertProfile']);
      final tiersPatch =
          (tierAlertsPatch['mobileAlertProfile'] as Map)['tiers'] as Map;
      expect(tiersPatch.keys.toList(), ['critical']);

      // 2. Toggle Quiet Hours — must NOT include mobileAlertProfile in the sparse patch
      final qhOk = await SettingsStore.instance.updateQuietHours(
        const QuietHoursConfig(
            enabled: true, startTime: '21:00', endTime: '07:00'),
      );
      expect(qhOk, isTrue);
      expect(putBodies.length, 2);
      final qhAlertsPatch = putBodies[1]['alerts'] as Map<String, dynamic>;
      expect(qhAlertsPatch.keys.toList(), ['quietHours']);
      expect(qhAlertsPatch.containsKey('mobileAlertProfile'), isFalse);

      // Both edits preserved on client & server
      expect(SettingsStore.instance.quietHoursNotifier.value.enabled, isTrue);
      expect(
          AlertProfileService
              .instance.profile.tiers[AlertTierKey.critical]?.overrideVolume,
          0.7);
      expect(SettingsStore.instance.syncStateNotifier.value,
          SettingsSyncState.synced);
    });

    test(
        'offline dirty-patch queue persists unpushed edits and flushes before pull on reconnect',
        () async {
      final callOrder = <String>[];

      // Offline: PUT fails
      ApiService.putJsonOverride = (path, body) async {
        callOrder.add('PUT:$path');
        return null;
      };

      final okOffline = await SettingsStore.instance.updateDisplayRollup(false);
      expect(okOffline, isFalse);
      expect(SettingsStore.instance.syncStateNotifier.value,
          SettingsSyncState.pendingSync);
      expect(SettingsStore.instance.hasPendingAlertPatches, isTrue);

      final prefs = await SharedPreferences.getInstance();
      final pendingRaw =
          prefs.getString(SettingsStore.prefPendingAlertsPatchKey);
      expect(pendingRaw, isNotNull);
      expect(jsonDecode(pendingRaw!), {'displayRollup': false});

      // Reconnect: PUT succeeds, then GET /api/me/alerts pulls remote profile and caches it
      callOrder.clear();
      final remoteProfile = MobileAlertProfile.defaults().copyWith(
        tiers: {
          ...MobileAlertProfile.defaults().tiers,
          AlertTierKey.urgent: MobileAlertProfile.defaults()
              .tiers[AlertTierKey.urgent]!
              .copyWith(overrideVolume: 0.9),
        },
      );
      ApiService.putJsonOverride = (path, body) async {
        callOrder.add('PUT:$path');
        expect((body['alerts'] as Map)['displayRollup'], isFalse);
        return {
          'success': true,
          'alerts': {
            'displayRollup': false,
            'mobileAlertProfile': remoteProfile.toJson(),
          },
        };
      };
      ApiService.getJsonOverride = (path) async {
        callOrder.add('GET:$path');
        if (path == '/api/me/alerts') {
          return {
            'alerts': {
              'displayRollup': false,
              'mobileAlertProfile': remoteProfile.toJson(),
            },
          };
        }
        return {'contacts': {}};
      };

      final synced = await SettingsStore.instance.syncAll();
      expect(synced, isTrue);
      expect(callOrder.first, 'PUT:/api/me/alerts');
      expect(callOrder, contains('GET:/api/me/alerts'));
      expect(SettingsStore.instance.hasPendingAlertPatches, isFalse);
      expect(SettingsStore.instance.syncStateNotifier.value,
          SettingsSyncState.synced);
      expect(prefs.getString(SettingsStore.prefPendingAlertsPatchKey), isNull);

      // Synced profile is persisted into AlertProfileService cache
      final cachedProfileRaw = prefs.getString(AlertProfileService.prefKey);
      expect(cachedProfileRaw, isNotNull);
      expect(
          AlertProfileService
              .instance.profile.tiers[AlertTierKey.urgent]?.overrideVolume,
          0.9);
    });

    test(
        'customSoundUri is excluded from toJson and preserved device-locally across remote syncs',
        () async {
      final critical =
          MobileAlertProfile.defaults().tiers[AlertTierKey.critical]!.copyWith(
                soundType: SoundSourceType.custom,
                soundId: 'eas_attention',
                customSoundUri: 'content://media/external/audio/media/99',
              );
      final serialized = critical.toJson();
      expect(serialized.containsKey('customSoundUri'), isFalse);
      expect(serialized['soundId'], 'eas_attention');

      Map<String, dynamic>? sentPayload;
      ApiService.putJsonOverride = (path, body) async {
        sentPayload = body;
        return {
          'success': true,
          'alerts': {
            'mobileAlertProfile': MobileAlertProfile.defaults().copyWith(
              tiers: {
                ...MobileAlertProfile.defaults().tiers,
                AlertTierKey.critical: critical,
              },
            ).toJson(),
          },
        };
      };

      await AlertProfileService.instance
          .updateTier(AlertTierKey.critical, critical);
      final sentTier = ((sentPayload!['alerts'] as Map)['mobileAlertProfile']
          as Map)['tiers']['critical'] as Map;
      expect(sentTier.containsKey('customSoundUri'), isFalse);

      // Local SharedPreferences map keeps the URI and re-attaches it after remote sync
      final prefs = await SharedPreferences.getInstance();
      final localSoundsRaw =
          prefs.getString(AlertProfileService.prefCustomSoundsKey);
      expect(localSoundsRaw, isNotNull);
      expect((jsonDecode(localSoundsRaw!) as Map)['critical'],
          'content://media/external/audio/media/99');

      await AlertProfileService.instance
          .applySyncedProfile(MobileAlertProfile.defaults());
      expect(
        AlertProfileService
            .instance.profile.tiers[AlertTierKey.critical]?.customSoundUri,
        'content://media/external/audio/media/99',
      );
    });

    testWidgets(
        'AlertTiersScreen syncs on open and renders Sync Status Bar and scope badges',
        (tester) async {
      var getAlertsCalled = 0;
      ApiService.getJsonOverride = (path) async {
        if (path == '/api/me/alerts') {
          getAlertsCalled++;
          return {
            'alerts': {
              'quietHours': const QuietHoursConfig(enabled: true).toJson(),
              'mobileAlertProfile': MobileAlertProfile.defaults().toJson(),
            },
          };
        }
        return {'contacts': {}};
      };

      await tester.pumpWidget(
        MaterialApp(
          theme: MissionControlTheme.darkTheme,
          home: const AlertTiersScreen(),
        ),
      );
      await tester.pumpAndSettle();

      expect(getAlertsCalled, greaterThanOrEqualTo(1));
      expect(
          find.byKey(const Key('alert_tiers_sync_status_bar')), findsOneWidget);
      expect(
          find.byKey(const Key('alert_tiers_sync_now_button')), findsOneWidget);
      expect(find.textContaining('Synced to account'), findsWidgets);
      expect(find.text('This device only'), findsOneWidget);

      // Verify offline pending state updates top sync bar
      SettingsStore.instance.syncStateNotifier.value =
          SettingsSyncState.pendingSync;
      await tester.pump();
      expect(find.text('Pending sync · Saved on this device'), findsOneWidget);

      SettingsStore.instance.syncStateNotifier.value = SettingsSyncState.synced;
      await tester.pump();

      await tester.scrollUntilVisible(
        find.text('CRITICAL TIER'),
        300,
        scrollable: find.byType(Scrollable).first,
      );
      await tester.tap(find.text('CRITICAL TIER'));
      await tester.pumpAndSettle();
      await tester.scrollUntilVisible(
        find.textContaining('This device only · Fallback:'),
        300,
        scrollable: find.byType(Scrollable).first,
      );
      expect(find.textContaining('This device only · Fallback: Attention Tone'),
          findsOneWidget);
    });

    test(
        'AuthService.signOut unregisters FCM token before clearing auth token and wipes local caches',
        () async {
      await ApiService.setAuthToken('valid-token-abc');
      PushService.instance.fcmToken.value = 'fcm-device-token-999';
      final prefs = await SharedPreferences.getInstance();
      await prefs.setString(AlertProfileService.prefKey,
          jsonEncode(MobileAlertProfile.defaults().toJson()));
      await prefs.setString(
          SettingsStore.prefAlertsKey, jsonEncode({'displayRollup': false}));
      await prefs.setString(
          SettingsStore.prefContactsKey, jsonEncode({'contacts': {}}));
      await prefs.setString(SettingsStore.prefPendingAlertsPatchKey,
          jsonEncode({'displayRollup': false}));
      SettingsStore.instance.displayRollupNotifier.value = false;
      SettingsStore.instance.syncStateNotifier.value =
          SettingsSyncState.pendingSync;

      String? unregisteredToken;
      String? tokenDuringUnregister;
      ApiService.unregisterDevicePushTokenOverride = (token) async {
        unregisteredToken = token;
        tokenDuringUnregister = await ApiService.getAuthToken();
        return true;
      };

      await AuthService.instance.signOut();

      expect(unregisteredToken, 'fcm-device-token-999');
      expect(tokenDuringUnregister, 'valid-token-abc');
      expect(await ApiService.getAuthToken(), isEmpty);
      expect(PushService.instance.fcmToken.value, isNull);
      expect(prefs.getString(AlertProfileService.prefKey), isNull);
      expect(prefs.getString(SettingsStore.prefAlertsKey), isNull);
      expect(prefs.getString(SettingsStore.prefContactsKey), isNull);
      expect(prefs.getString(SettingsStore.prefPendingAlertsPatchKey), isNull);
      expect(SettingsStore.instance.displayRollupNotifier.value, isTrue);
      expect(SettingsStore.instance.syncStateNotifier.value,
          SettingsSyncState.synced);
      expect(SettingsStore.instance.hasPendingAlertPatches, isFalse);
    });
  });

  group('StitchTestDiagnosticStrip inline test diagnostics', () {
    testWidgets(
        'renders Passed, Failed with Configure recovery, and Testing states',
        (tester) async {
      bool configureTapped = false;
      final nowIso = DateTime.now().toIso8601String();

      await tester.pumpWidget(
        MaterialApp(
          theme: MissionControlTheme.darkTheme,
          home: Scaffold(
            body: Column(
              children: [
                StitchTestDiagnosticStrip(
                  result: {
                    'success': true,
                    'latencyMs': 184,
                    'checkedAt': nowIso,
                    'message': 'HTTP 200 OK from api.weather.gov',
                  },
                ),
                StitchTestDiagnosticStrip(
                  result: {
                    'success': false,
                    'latencyMs': 12,
                    'checkedAt': nowIso,
                    'message':
                        'Missing AirNow API key. Add a key in Configure and retry.',
                  },
                  onConfigure: () => configureTapped = true,
                ),
                const StitchTestDiagnosticStrip(
                  result: null,
                  isTesting: true,
                ),
              ],
            ),
          ),
        ),
      );

      expect(find.textContaining('Passed', findRichText: true), findsOneWidget);
      expect(find.textContaining('184 ms', findRichText: true), findsOneWidget);
      expect(
          find.textContaining('HTTP 200 OK from api.weather.gov',
              findRichText: true),
          findsOneWidget);
      expect(find.textContaining('Failed', findRichText: true), findsOneWidget);
      expect(find.textContaining('Missing AirNow API key', findRichText: true),
          findsOneWidget);
      expect(
          find.text('Testing… · Verifying live connectivity'), findsOneWidget);

      final configureBtnFinder = find.widgetWithText(TextButton, 'Configure');
      expect(configureBtnFinder, findsOneWidget);
      final configureBtnSize = tester.getSize(configureBtnFinder);
      expect(configureBtnSize.width,
          greaterThanOrEqualTo(AppThemeTokens.minTouchTarget));
      expect(configureBtnSize.height,
          greaterThanOrEqualTo(AppThemeTokens.minTouchTarget));

      await tester.tap(find.text('Configure'));
      expect(configureTapped, isTrue);
    });

    testWidgets(
        'StitchHelpButton enforces 44x44 minimum touch target and >= 12px guide text',
        (tester) async {
      await tester.pumpWidget(
        MaterialApp(
          theme: MissionControlTheme.darkTheme,
          home: const Scaffold(
            body: Center(
              child: StitchHelpButton(
                title: 'USGS Earthquakes',
                description: 'Real-time seismic feed.',
                helpText: 'Polled every 5 minutes.',
                badgeLabel: 'usgs',
              ),
            ),
          ),
        ),
      );

      final helpFinder = find.byType(StitchHelpButton);
      expect(helpFinder, findsOneWidget);
      final helpSize = tester.getSize(helpFinder);
      expect(
          helpSize.width, greaterThanOrEqualTo(AppThemeTokens.minTouchTarget));
      expect(
          helpSize.height, greaterThanOrEqualTo(AppThemeTokens.minTouchTarget));

      await tester.tap(helpFinder);
      await tester.pumpAndSettle();

      for (final widget in tester.widgetList<Text>(find.byType(Text))) {
        final fontSize = widget.style?.fontSize;
        if (fontSize != null) {
          expect(fontSize, greaterThanOrEqualTo(AppThemeTokens.minFontSize));
        }
      }
    });
  });
}
