import 'dart:convert';
import 'dart:io';

import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:region_alerts_client/models/alert_tier.dart';
import 'package:region_alerts_client/services/alert_profile_service.dart';
import 'package:region_alerts_client/services/api_service.dart';
import 'package:region_alerts_client/services/notification_service.dart';
import 'package:region_alerts_client/services/push_service.dart';
import 'package:shared_preferences/shared_preferences.dart';

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  setUp(() {
    SharedPreferences.setMockInitialValues({});
    AlertProfileService.instance.resetForTesting();
    PushService.instance.resetForTesting();
    NotificationService.instance.syncAndroidChannelsOverride = null;
  });

  tearDown(() {
    AlertProfileService.instance.resetForTesting();
    PushService.instance.resetForTesting();
    NotificationService.instance.syncAndroidChannelsOverride = null;
  });

  test(
      'channelIdForTier matches server 7-field buildAndroidChannelId across every tier and mode',
      () {
    final defaults = MobileAlertProfile.defaults();

    // Defaults match server DEFAULT_MOBILE_ALERT_PROFILE
    expect(defaults.tiers[AlertTierKey.urgent]?.overrideSilent, isTrue);
    expect(defaults.tiers[AlertTierKey.urgent]?.bypassDnd, isTrue);
    expect(defaults.tiers[AlertTierKey.critical]?.overrideSilent, isTrue);
    expect(defaults.tiers[AlertTierKey.critical]?.bypassDnd, isTrue);

    expect(
      NotificationService.channelIdForTier(
          AlertTierKey.subtle, defaults.tiers[AlertTierKey.subtle]),
      'tier_subtle_silent_none_0_none_0_0',
    );
    expect(
      NotificationService.channelIdForTier(
          AlertTierKey.standard, defaults.tiers[AlertTierKey.standard]),
      'tier_standard_notification_double_ping_0_once_0_0',
    );
    expect(
      NotificationService.channelIdForTier(
          AlertTierKey.urgent, defaults.tiers[AlertTierKey.urgent]),
      'tier_urgent_notification_urgent_triad_0_once_1_1',
    );
    expect(
      NotificationService.channelIdForTier(
          AlertTierKey.critical, defaults.tiers[AlertTierKey.critical]),
      'tier_critical_alarm_eas_attention_0_constant_1_1',
    );

    const tiers = [
      AlertTierKey.subtle,
      AlertTierKey.standard,
      AlertTierKey.urgent,
      AlertTierKey.critical,
    ];
    for (final tier in tiers) {
      for (final mode in AlertDeliveryMode.values) {
        final bundled = AlertTierConfig(
          label: tier.name,
          mode: mode,
          vibrate: VibratePattern.once,
          overrideSilent: false,
          overrideVolume: 0.7,
          bypassDnd: false,
          soundType: SoundSourceType.bundled,
          soundId: 'double_ping',
        );
        expect(
          NotificationService.channelIdForTier(tier, bundled),
          'tier_${tier.wire}_${mode.name}_double_ping_0_once_0_0',
        );

        final system = bundled.copyWith(
          soundType: SoundSourceType.system,
          vibrate: VibratePattern.constant,
          overrideSilent: true,
          bypassDnd: true,
        );
        expect(
          NotificationService.channelIdForTier(tier, system),
          'tier_${tier.wire}_${mode.name}_system_0_constant_1_1',
        );

        final none = bundled.copyWith(
          soundType: SoundSourceType.none,
          vibrate: VibratePattern.none,
          overrideSilent: false,
          bypassDnd: true,
        );
        expect(
          NotificationService.channelIdForTier(tier, none),
          'tier_${tier.wire}_${mode.name}_none_0_none_0_1',
        );

        final customEmpty = bundled.copyWith(
          soundType: SoundSourceType.custom,
          vibrate: VibratePattern.once,
          overrideSilent: true,
          bypassDnd: false,
          clearCustomSoundUri: true,
        );
        expect(
          NotificationService.channelIdForTier(tier, customEmpty),
          'tier_${tier.wire}_${mode.name}_custom_0_once_1_0',
        );
      }
    }
  });

  test(
      'ApiService.registerDevicePushToken includes androidChannels when provided and omits when null',
      () async {
    final payloads = <Map<String, dynamic>>[];
    final mockClient = MockClient((req) async {
      payloads.add(Map<String, dynamic>.from(jsonDecode(req.body) as Map));
      return http.Response(
        jsonEncode({
          'success': true,
          'device': {'name': ''},
          'refused': false
        }),
        200,
      );
    });

    final channels = NotificationService.activeAndroidChannelMap();
    final resWith = await ApiService.registerDevicePushToken(
      'tok-android-1234567890',
      'android',
      'Pixel 9',
      androidChannels: channels,
      client: mockClient,
      headersBuilder: () async => {'Content-Type': 'application/json'},
      baseUrlOverride: 'https://test.local',
    );
    expect(resWith, PushRegistration.saved);
    expect(payloads[0]['androidChannels'], equals(channels));

    final resWithout = await ApiService.registerDevicePushToken(
      'tok-ios-1234567890',
      'ios',
      'iPhone',
      client: mockClient,
      headersBuilder: () async => {'Content-Type': 'application/json'},
      baseUrlOverride: 'https://test.local',
    );
    expect(resWithout, PushRegistration.saved);
    expect(payloads[1].containsKey('androidChannels'), isFalse);
  });

  test(
      'PushService sends androidChannels on registration, persists last-synced map, and re-registers only when changed',
      () async {
    final push = PushService.instance;
    push.isMobilePlatformOverride = () => true;
    push.platformNameOverride = () => 'android';
    push.deviceModelOverride = () async => 'Pixel 9';
    push.getTokenOverride = () async => 'tok-android-sync-1234567890';

    final sentMaps = <Map<String, String>?>[];
    push.registerDeviceTokenWithChannelsOverride =
        (token, platform, model, channels) async {
      sentMaps
          .add(channels == null ? null : Map<String, String>.from(channels));
      return PushRegistration.saved;
    };

    // Normal registration includes the 4-tier channel map
    final registered = await push.registerCurrentToken();
    expect(registered, isTrue);
    expect(sentMaps.length, 1);
    expect(sentMaps[0], equals(NotificationService.activeAndroidChannelMap()));

    // Unchanged channel map does NOT trigger an extra registration
    final unchanged = await push.syncAndroidChannelMapIfChanged();
    expect(unchanged, isFalse);
    expect(sentMaps.length, 1);

    // Rotating a tier's channel ID (e.g., custom sound URI) triggers exactly one extra registration
    final base = AlertProfileService.instance.profile;
    final rotated = base.copyWith(
      tiers: {
        ...base.tiers,
        AlertTierKey.urgent: base.tiers[AlertTierKey.urgent]!.copyWith(
          soundType: SoundSourceType.custom,
          customSoundUri: 'content://media/audio/42',
        ),
      },
    );
    AlertProfileService.instance.profileNotifier.value = rotated;

    final updated = await push.syncAndroidChannelMapIfChanged(rotated);
    expect(updated, isTrue);
    expect(sentMaps.length, 2);
    expect(
      sentMaps[1]!['urgent'],
      equals(NotificationService.channelIdForTier(
          AlertTierKey.urgent, rotated.tiers[AlertTierKey.urgent])),
    );

    // Calling again with the same rotated map is a no-op
    final repeat = await push.syncAndroidChannelMapIfChanged(rotated);
    expect(repeat, isFalse);
    expect(sentMaps.length, 2);
  });

  test(
      'AlertProfileService.applySyncedProfile invokes NotificationService.syncAndroidChannels',
      () async {
    final synced = <MobileAlertProfile>[];
    NotificationService.instance.syncAndroidChannelsOverride = (profile) async {
      synced.add(profile);
    };

    final remote = MobileAlertProfile.defaults().applyPreset(
      AlertProfilePreset.quiet,
    );
    await AlertProfileService.instance.applySyncedProfile(remote);

    expect(synced.length, 1);
    expect(
      synced.single.tiers[AlertTierKey.critical]?.mode,
      AlertDeliveryMode.notification,
    );
  });

  test(
      'Permanent manifest fallback channel is non-tier_* and never marked superseded',
      () {
    const fallbackId = NotificationService.defaultFallbackChannelId;
    expect(fallbackId, equals('farwarn_default_alerts'));
    expect(fallbackId.startsWith('tier_'), isFalse);

    for (final key in const [
      AlertTierKey.subtle,
      AlertTierKey.standard,
      AlertTierKey.urgent,
      AlertTierKey.critical,
    ]) {
      final active = NotificationService.channelIdForTier(
          key, MobileAlertProfile.defaults().tiers[key]);
      final superseded = NotificationService.supersededChannelIdsForTier(
        key,
        active,
        [fallbackId, active, 'tier_${key.wire}_legacy_1'],
      );
      expect(superseded, isNot(contains(fallbackId)));
      expect(superseded, contains('tier_${key.wire}_legacy_1'));
    }

    final manifest =
        File('android/app/src/main/AndroidManifest.xml').readAsStringSync();
    expect(
      manifest,
      contains('android:value="$fallbackId"'),
    );
    expect(manifest, isNot(contains('tier_urgent_urgent_triad_once_1')));
  });
}
