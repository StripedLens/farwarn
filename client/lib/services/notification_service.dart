// client/lib/services/notification_service.dart
// Tier-Aware Notification & Silent-Override Alarm Engine for Mobile & Desktop.

import 'dart:async';
import 'dart:convert';
import 'dart:io';
import 'dart:ui';
import 'package:audioplayers/audioplayers.dart';
import 'package:crypto/crypto.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_local_notifications/flutter_local_notifications.dart';
import 'package:shared_preferences/shared_preferences.dart';
import '../models/alert.dart';
import '../models/alert_tier.dart';
import '../models/facility.dart';
import '../models/unified_settings.dart';
import '../utils/notification_formatter.dart';
import '../utils/quiet_hours_gate.dart';
import 'alert_profile_service.dart';
import 'alert_store.dart';
import 'database_service.dart';
import 'native_alarm_bridge.dart';
import 'push_service.dart';
import 'settings_store.dart';

import '../design_tokens.g.dart';

@pragma('vm:entry-point')
void notificationBackgroundActionHandler(NotificationResponse response) {
  WidgetsFlutterBinding.ensureInitialized();
  DartPluginRegistrant.ensureInitialized();
  if (response.actionId == NotificationService.silenceActionId) {
    NotificationService.instance.stopAudio();
  }
}

class ActiveAlarmEvent {
  final HazardAlert alert;
  final AlertTierKey tierKey;
  final AlertTierConfig tierConfig;

  const ActiveAlarmEvent({
    required this.alert,
    required this.tierKey,
    required this.tierConfig,
  });
}

class PendingAlertDeepLink {
  final String alertId;
  final HazardAlert? fallbackAlert;
  final DateTime queuedAt;
  final bool openOnMap;

  PendingAlertDeepLink({
    required this.alertId,
    this.fallbackAlert,
    DateTime? queuedAt,
    this.openOnMap = false,
  }) : queuedAt = queuedAt ?? DateTime.now();
}

class NotificationService {
  static final NotificationService instance = NotificationService._internal();
  static const String silenceActionId = 'silence_alarm_action';
  static const String silenceActionLabel = 'SILENCE';
  static const String viewOnMapActionId = 'view_on_map_action';
  static const String viewOnMapActionLabel = 'View on Map';
  static const String hazardGroupKey = 'com.regionalerts.ACTIVE_HAZARDS';
  static const int groupSummaryNotificationId = 0;
  static const String seenAlertIdsPrefKey = 'seen_alert_ids_v1';
  static const String seenAlertLevelsPrefKey = 'seen_alert_levels_v1';
  static const int _maxSeenAlerts = 200;

  AudioPlayer? _audioPlayer;
  final FlutterLocalNotificationsPlugin _localNotifications =
      FlutterLocalNotificationsPlugin();
  bool _isInitialized = false;
  Timer? _autoStopTimer;
  int? _activeAlarmNotificationId;
  final Map<String, HazardAlert> _recentPolledAlertsById = {};

  /// Returns `true` only when [rawSourceFeed] normalizes to a known feed ID
  /// and that feed is explicitly disabled (`enabled == false`) in [rawAlerts].
  /// Missing, unknown, or `'fcm'` sources fail open (`false`).
  static bool isSourceFeedDisabled(
    String? rawSourceFeed,
    Map<String, dynamic> rawAlerts,
  ) {
    final feedId = SettingsStore.normalizeFeedId(rawSourceFeed);
    if (feedId == null) return false;
    final feeds = rawAlerts['feeds'];
    if (feeds is Map) {
      final entry = feeds[feedId];
      if (entry is Map && entry['enabled'] == false) {
        return true;
      }
    }
    return false;
  }

  void _rememberPolledAlerts(Iterable<HazardAlert> alerts) {
    for (final alert in alerts) {
      if (alert.id.isNotEmpty) {
        _recentPolledAlertsById[alert.id] = alert;
      }
    }
    while (_recentPolledAlertsById.length > _maxSeenAlerts) {
      _recentPolledAlertsById.remove(_recentPolledAlertsById.keys.first);
    }
  }

  @visibleForTesting
  void clearRecentPolledAlertsForTesting() {
    _recentPolledAlertsById.clear();
  }

  final ValueNotifier<bool> isSirenPlaying = ValueNotifier<bool>(false);
  final ValueNotifier<ActiveAlarmEvent?> activeAlarm =
      ValueNotifier<ActiveAlarmEvent?>(null);
  final ValueNotifier<int> openAlertsTabSignal = ValueNotifier<int>(0);
  final ValueNotifier<PendingAlertDeepLink?> pendingAlertDeepLink =
      ValueNotifier<PendingAlertDeepLink?>(null);
  final ValueNotifier<int> foregroundPushRefreshSignal = ValueNotifier<int>(0);

  @visibleForTesting
  void Function(
    HazardAlert alert,
    ResolvedAlertTier resolved, {
    AlertTierKey? forcedTier,
    required bool fromBackground,
    required List<String> facilityNames,
  })? onNotificationResolvedForTesting;

  @visibleForTesting
  DateTime Function()? clockOverride;

  @visibleForTesting
  Future<List<HazardAlert>> Function()? loadCachedAlertsForSyncOverride;

  /// Builds a compact [HazardAlert] stub from FCM or local notification data tokens.
  static HazardAlert buildCompactAlertFromPushData(Map<String, dynamic> data) {
    final alertId = data['aid']?.toString() ??
        'push-${DateTime.now().millisecondsSinceEpoch}';
    final eventName =
        data['ev']?.toString() ?? data['title']?.toString() ?? 'Hazard Warning';
    final facList = (data['facs']?.toString() ?? '')
        .split(',')
        .where((s) => s.isNotEmpty)
        .toList();
    final rawSrc = (data['src']?.toString() ?? '').trim();
    final rawHeadline = (data['hd']?.toString() ?? '').trim();

    return HazardAlert(
      id: alertId,
      event: eventName,
      headline: rawHeadline.isNotEmpty ? rawHeadline : data['body']?.toString(),
      severity: data['sev']?.toString() ?? 'Severe',
      effective: DateTime.now(),
      expires: DateTime.tryParse(data['exp']?.toString() ?? '') ??
          DateTime.now().add(const Duration(hours: 2)),
      affectedFacilityIds: facList,
      sourceFeed: rawSrc.isNotEmpty ? rawSrc : 'nws',
      dispatchType: data['dtype']?.toString() ?? 'new',
      riskCode: (data['rc']?.toString() ?? '').isNotEmpty
          ? data['rc'].toString()
          : null,
    );
  }

  /// Persists a pending alert deep link until [MainNavigationShell] registers its listener.
  /// Falls back to switching to the Alerts tab when no alert ID is available.
  void queuePendingAlertDeepLink({
    String? alertId,
    Map<String, dynamic>? compactData,
    HazardAlert? fallbackAlert,
    bool openOnMap = false,
  }) {
    final resolvedId =
        (alertId ?? compactData?['aid']?.toString() ?? fallbackAlert?.id ?? '')
            .trim();
    if (resolvedId.isEmpty) {
      openAlertsTabSignal.value++;
      return;
    }

    final compact = fallbackAlert ??
        (compactData != null && compactData.isNotEmpty
            ? buildCompactAlertFromPushData({...compactData, 'aid': resolvedId})
            : null);

    pendingAlertDeepLink.value = PendingAlertDeepLink(
      alertId: resolvedId,
      fallbackAlert: compact,
      openOnMap: openOnMap,
    );
  }

  /// Atomically consumes and clears any queued deep link.
  PendingAlertDeepLink? consumePendingAlertDeepLink() {
    final pending = pendingAlertDeepLink.value;
    if (pending != null) {
      pendingAlertDeepLink.value = null;
    }
    return pending;
  }

  /// Handles taps on local notifications (both warm and cold launch).
  void handleNotificationResponse(NotificationResponse response) {
    stopAudio();
    if (response.actionId == silenceActionId) return;
    final openOnMap = response.actionId == viewOnMapActionId;

    final rawPayload = response.payload;
    if (rawPayload != null && rawPayload.trim().isNotEmpty) {
      try {
        final decoded = jsonDecode(rawPayload);
        if (decoded is Map) {
          final map = Map<String, dynamic>.from(decoded);
          queuePendingAlertDeepLink(
            alertId: map['aid']?.toString(),
            compactData: map,
            openOnMap: openOnMap,
          );
          return;
        }
      } catch (_) {
        // Treat non-JSON payload as a raw alert ID.
        queuePendingAlertDeepLink(
            alertId: rawPayload.trim(), openOnMap: openOnMap);
        return;
      }
    }

    openAlertsTabSignal.value++;
  }

  NotificationService._internal();

  AudioPlayer _ensureAudioPlayer() {
    final existing = _audioPlayer;
    if (existing != null) return existing;
    final player = AudioPlayer();
    player.onPlayerStateChanged.listen((state) {
      if (state == PlayerState.completed || state == PlayerState.stopped) {
        if (activeAlarm.value == null) {
          isSirenPlaying.value = false;
        }
      }
    });
    _audioPlayer = player;
    return player;
  }

  /// Permanent non-`tier_*` fallback channel referenced by AndroidManifest.xml.
  /// Created and preserved across all channel syncs so manifest/topic fallbacks
  /// never degrade to Firebase's "Miscellaneous" channel.
  static const String defaultFallbackChannelId = 'farwarn_default_alerts';

  static String _shortCustomSoundHash(String? customSoundUri) {
    final raw = (customSoundUri ?? '').trim();
    if (raw.isEmpty) return '0';
    return sha256.convert(utf8.encode(raw)).toString().substring(0, 8);
  }

  static String channelIdForTier(AlertTierKey key, [AlertTierConfig? cfg]) {
    final c = cfg ?? AlertProfileService.instance.profile.tiers[key];
    if (c == null) return 'tier_${key.wire}_v1';
    final snd =
        c.soundType == SoundSourceType.bundled ? c.soundId : c.soundType.name;
    final uriHash = _shortCustomSoundHash(c.customSoundUri);
    return 'tier_${key.wire}_${c.mode.name}_${snd}_${uriHash}_${c.vibrate.name}_${c.overrideSilent ? 1 : 0}_${c.bypassDnd ? 1 : 0}';
  }

  /// Returns the active 4-tier Android NotificationChannel ID map for [profile]
  /// (`subtle`, `standard`, `urgent`, `critical`).
  static Map<String, String> activeAndroidChannelMap(
      [MobileAlertProfile? profile]) {
    final p = profile ?? AlertProfileService.instance.profile;
    return {
      for (final key in const [
        AlertTierKey.subtle,
        AlertTierKey.standard,
        AlertTierKey.urgent,
        AlertTierKey.critical,
      ])
        key.wire: channelIdForTier(key, p.tiers[key]),
    };
  }

  /// Returns all existing channel IDs for [key]'s tier prefix that differ from [activeChannelId].
  static List<String> supersededChannelIdsForTier(
    AlertTierKey key,
    String activeChannelId,
    Iterable<String> existingChannelIds,
  ) {
    final prefix = 'tier_${key.wire}_';
    return existingChannelIds
        .where((id) =>
            id != defaultFallbackChannelId &&
            id.startsWith(prefix) &&
            id != activeChannelId)
        .toList();
  }

  Future<void> initialize({bool requestPermissions = true}) async {
    if (_isInitialized) return;

    if (kIsWeb || (!kIsWeb && Platform.isWindows)) {
      _isInitialized = true;
      return;
    }

    try {
      const androidSettings =
          AndroidInitializationSettings('ic_stat_region_alerts');
      final darwinSettings = DarwinInitializationSettings(
        requestAlertPermission: requestPermissions,
        requestBadgePermission: requestPermissions,
        requestSoundPermission: requestPermissions,
        requestCriticalPermission: requestPermissions,
      );
      const linuxSettings =
          LinuxInitializationSettings(defaultActionName: 'Open notification');

      final initSettings = InitializationSettings(
        android: androidSettings,
        iOS: darwinSettings,
        macOS: darwinSettings,
        linux: linuxSettings,
      );

      await _localNotifications.initialize(
        initSettings,
        onDidReceiveNotificationResponse: handleNotificationResponse,
        onDidReceiveBackgroundNotificationResponse:
            notificationBackgroundActionHandler,
      );

      final launchDetails =
          await _localNotifications.getNotificationAppLaunchDetails();
      if (launchDetails != null &&
          launchDetails.didNotificationLaunchApp &&
          launchDetails.notificationResponse != null) {
        handleNotificationResponse(launchDetails.notificationResponse!);
      }

      await syncAndroidChannels(AlertProfileService.instance.profile);
      if (requestPermissions) {
        await requestAndroidPermissions();
      }
    } catch (e) {
      debugPrint("Local notification initialization notice: $e");
    }

    _isInitialized = true;
  }

  @visibleForTesting
  Future<bool> Function()? requestPermissionsOverride;

  /// Requests runtime notification permissions on Android 13+, iOS, and macOS.
  /// Safe to invoke after the first frame renders so OS dialogs never stall startup.
  Future<bool> requestPermissions() async {
    if (requestPermissionsOverride != null) {
      return requestPermissionsOverride!();
    }
    if (kIsWeb || Platform.isWindows || Platform.isLinux) return true;
    if (Platform.isAndroid) {
      return requestAndroidPermissions();
    }
    if (Platform.isIOS) {
      final iosPlugin =
          _localNotifications.resolvePlatformSpecificImplementation<
              IOSFlutterLocalNotificationsPlugin>();
      if (iosPlugin == null) return false;
      try {
        final granted = await iosPlugin.requestPermissions(
          alert: true,
          badge: true,
          sound: true,
          critical: true,
        );
        return granted ?? false;
      } catch (_) {
        return false;
      }
    }
    if (Platform.isMacOS) {
      final macOsPlugin =
          _localNotifications.resolvePlatformSpecificImplementation<
              MacOSFlutterLocalNotificationsPlugin>();
      if (macOsPlugin == null) return false;
      try {
        final granted = await macOsPlugin.requestPermissions(
          alert: true,
          badge: true,
          sound: true,
          critical: true,
        );
        return granted ?? false;
      } catch (_) {
        return false;
      }
    }
    return true;
  }

  /// Requests runtime notification permission on Android 13+ (API 33+)
  Future<bool> requestAndroidPermissions() async {
    if (kIsWeb || !Platform.isAndroid) return true;
    final androidPlugin =
        _localNotifications.resolvePlatformSpecificImplementation<
            AndroidFlutterLocalNotificationsPlugin>();
    if (androidPlugin == null) return false;
    try {
      final granted = await androidPlugin.requestNotificationsPermission();
      return granted ?? false;
    } catch (_) {
      return false;
    }
  }

  @visibleForTesting
  Future<void> Function(MobileAlertProfile)? syncAndroidChannelsOverride;

  /// Creates/updates dedicated Android NotificationChannels for Subtle, Standard, Urgent, Critical
  Future<void> syncAndroidChannels(MobileAlertProfile profile) async {
    if (syncAndroidChannelsOverride != null) {
      return syncAndroidChannelsOverride!(profile);
    }
    if (kIsWeb || !Platform.isAndroid) return;

    // Prefer native NotificationManager channel creation so setBypassDnd(true) & custom vibration apply
    final nativeSpecs = <Map<String, dynamic>>[];
    for (final key in [
      AlertTierKey.subtle,
      AlertTierKey.standard,
      AlertTierKey.urgent,
      AlertTierKey.critical
    ]) {
      final cfg = profile.tiers[key];
      if (cfg == null) continue;
      nativeSpecs.add({
        'tierKey': key.wire,
        'id': channelIdForTier(key, cfg),
        'name': '${cfg.label} Alerts',
        'description': '${cfg.label} tier hazard alerts (${cfg.mode.name})',
        'importance':
            (key == AlertTierKey.subtle || cfg.mode == AlertDeliveryMode.silent)
                ? 'low'
                : 'high',
        'bypassDnd': cfg.bypassDnd,
        'overrideSilent': cfg.overrideSilent,
        'isAlarm': cfg.mode == AlertDeliveryMode.alarm,
        'soundType': cfg.soundType.name,
        'soundId': cfg.soundId,
        'customSoundUri': cfg.customSoundUri,
        'vibrate': cfg.vibrate.name,
      });
    }
    final syncedNatively =
        await NativeAlarmBridge.syncNativeChannels(nativeSpecs);
    if (syncedNatively) {
      await PushService.instance.syncAndroidChannelMapIfChanged(profile);
      return;
    }

    final androidPlugin =
        _localNotifications.resolvePlatformSpecificImplementation<
            AndroidFlutterLocalNotificationsPlugin>();
    if (androidPlugin == null) return;

    try {
      await androidPlugin.createNotificationChannel(
        const AndroidNotificationChannel(
          defaultFallbackChannelId,
          'General Alerts',
          description: 'Default fallback channel for FarWarn hazard alerts',
          importance: Importance.high,
          playSound: true,
          enableVibration: true,
        ),
      );
    } catch (_) {}

    final existingChannels =
        await androidPlugin.getNotificationChannels() ?? const [];
    for (final key in [
      AlertTierKey.subtle,
      AlertTierKey.standard,
      AlertTierKey.urgent,
      AlertTierKey.critical
    ]) {
      final cfg = profile.tiers[key];
      if (cfg == null) continue;
      final nextId = channelIdForTier(key, cfg);
      // Remove stale channel IDs for this tier so Android 8+ applies new sound/vibrate/override/DND/mode settings
      for (final oldId in supersededChannelIdsForTier(
        key,
        nextId,
        existingChannels.map((c) => c.id),
      )) {
        try {
          await androidPlugin.deleteNotificationChannel(oldId);
        } catch (_) {}
      }
      final isSubtle =
          key == AlertTierKey.subtle || cfg.mode == AlertDeliveryMode.silent;
      final channel = AndroidNotificationChannel(
        nextId,
        '${cfg.label} Alerts',
        description: '${cfg.label} tier hazard alerts (${cfg.mode.name})',
        importance: isSubtle ? Importance.low : Importance.max,
        playSound: !isSubtle && cfg.soundType != SoundSourceType.none,
        sound: (!isSubtle && cfg.soundType == SoundSourceType.bundled)
            ? RawResourceAndroidNotificationSound(cfg.soundId)
            : null,
        enableVibration: !isSubtle && cfg.vibrate != VibratePattern.none,
        audioAttributesUsage:
            (cfg.overrideSilent || cfg.mode == AlertDeliveryMode.alarm)
                ? AudioAttributesUsage.alarm
                : AudioAttributesUsage.notification,
      );
      try {
        await androidPlugin.createNotificationChannel(channel);
      } catch (_) {}
    }
    await PushService.instance.syncAndroidChannelMapIfChanged(profile);
  }

  /// Plays bundled offline tone or custom file via AudioPlayer (used on iOS/Desktop/Web & Android fallback)
  Future<void> _playDartTone(AlertTierConfig tier, {required bool loop}) async {
    if (tier.soundType == SoundSourceType.none) return;
    try {
      final player = _ensureAudioPlayer();
      await player.stop();
      await player.setReleaseMode(loop ? ReleaseMode.loop : ReleaseMode.stop);
      await player.setVolume(tier.overrideSilent ? tier.overrideVolume : 0.8);

      if (tier.soundType == SoundSourceType.custom &&
          (tier.customSoundUri ?? '').isNotEmpty) {
        final uri = tier.customSoundUri!;
        if (uri.startsWith('http://') || uri.startsWith('https://')) {
          await player.play(UrlSource(uri));
        } else {
          await player.play(DeviceFileSource(uri));
        }
      } else {
        final tone = BundledToneCatalog.byId(tier.soundId);
        await player.play(AssetSource(tone.assetPath));
      }
      isSirenPlaying.value = true;
    } catch (_) {
      isSirenPlaying.value = false;
    }
  }

  /// Backwards-compatible emergency siren trigger
  Future<void> playEmergencySiren() async {
    final critical =
        AlertProfileService.instance.profile.tiers[AlertTierKey.critical] ??
            MobileAlertProfile.defaults().tiers[AlertTierKey.critical]!;
    await testTier(critical);
  }

  /// Live preview for a tier inside Settings (plays exact sound/volume/vibration + auto-stop)
  Future<void> testTier(
    AlertTierConfig tier, {
    bool preserveActiveAlarm = false,
  }) async {
    await stopAudio(
      clearActiveAlarm: !preserveActiveAlarm,
      cancelNotification: !preserveActiveAlarm,
    );
    final isAlarm = tier.mode == AlertDeliveryMode.alarm;

    bool nativeStarted = false;
    if (!kIsWeb && Platform.isAndroid) {
      nativeStarted =
          await NativeAlarmBridge.startNativeAlarm(tier: tier, loop: isAlarm);
    } else if (!kIsWeb && Platform.isIOS && tier.overrideSilent) {
      await NativeAlarmBridge.startNativeAlarm(tier: tier, loop: isAlarm);
    }

    if (!nativeStarted) {
      await _playDartTone(tier, loop: isAlarm);
    } else {
      isSirenPlaying.value = true;
    }

    _autoStopTimer?.cancel();
    _autoStopTimer =
        Timer(Duration(seconds: isAlarm ? tier.alarmTimeoutSec : 5), () {
      stopAudio();
    });
  }

  /// Stops any currently playing alarm/siren, vibration, and clears active overlay
  Future<void> stopAudio({
    bool clearActiveAlarm = true,
    bool cancelNotification = true,
  }) async {
    _autoStopTimer?.cancel();
    _autoStopTimer = null;
    try {
      await _audioPlayer?.stop();
    } catch (_) {}
    await NativeAlarmBridge.stopNativeAlarm();
    if (cancelNotification && _activeAlarmNotificationId != null) {
      try {
        await _localNotifications.cancel(_activeAlarmNotificationId!);
      } catch (_) {}
      _activeAlarmNotificationId = null;
    }
    isSirenPlaying.value = false;
    if (clearActiveAlarm) {
      activeAlarm.value = null;
    }
  }

  /// Dispatches a consolidated, tier-aware notification and/or silent-override Alarm.
  Future<void> showAlertNotification(
    HazardAlert alert, {
    AlertTierKey? forcedTier,
    bool fromBackground = false,
    List<HazardAlert>? peerAlerts,
    List<String> fallbackFacilityNames = const [],
    bool silentUpdate = false,
    Map<String, Facility>? preloadedFacilitiesById,
  }) async {
    if (!_isInitialized) await initialize(requestPermissions: !fromBackground);

    final profile = AlertProfileService.instance.profile;
    final resolved = forcedTier != null
        ? ResolvedAlertTier(
            tierKey: forcedTier,
            tierConfig: forcedTier == AlertTierKey.off
                ? null
                : (profile.tiers[forcedTier] ??
                    MobileAlertProfile.defaults().tiers[forcedTier]),
          )
        : profile.resolveForAlert(alert);

    if (resolved.isOff || resolved.tierConfig == null) {
      onNotificationResolvedForTesting?.call(
        alert,
        resolved,
        forcedTier: forcedTier,
        fromBackground: fromBackground,
        facilityNames: fallbackFacilityNames,
      );
      return;
    }
    final tier = resolved.tierConfig!;
    final isAlarm = tier.mode == AlertDeliveryMode.alarm;
    final isSubtle = resolved.tierKey == AlertTierKey.subtle ||
        tier.mode == AlertDeliveryMode.silent;

    final groupList =
        (peerAlerts != null && peerAlerts.isNotEmpty) ? peerAlerts : [alert];
    final consolidated = consolidateAlertsByHazard(
      groupList,
      // The caller already chose which alert to show, so the text matches it.
      effectiveTierResolver: (a) =>
          a.id == alert.id ? AlertTierKey.critical : AlertTierKey.off,
    ).first;
    final hazardKey = consolidated.hazardKey;
    final notifId = stableHazardNotificationId(hazardKey);

    Map<String, Facility> facById = preloadedFacilitiesById ?? const {};
    if (preloadedFacilitiesById == null &&
        consolidated.facilityIds.isNotEmpty) {
      try {
        facById = await DatabaseService.instance.getFacilitiesByIds(
          consolidated.facilityIds.toSet(),
        );
      } catch (_) {
        facById = const {};
      }
    }

    final facNames = consolidated.facilityIds
        .map((id) => facById[id]?.name ?? '')
        .where((name) => name.isNotEmpty)
        .toList();
    final effectiveFacNames =
        facNames.isNotEmpty ? facNames : fallbackFacilityNames;
    onNotificationResolvedForTesting?.call(
      alert,
      resolved,
      forcedTier: forcedTier,
      fromBackground: fromBackground,
      facilityNames: effectiveFacNames,
    );

    final isAllClear =
        alert.dispatchType == 'all-clear' || alert.dispatchType == 'ended';
    final cleanEventTitle = alert.event
        .replaceFirst(
            RegExp(
                r'^(?:🚨|⚠️|🔔|⏳|🌊|🟢)?\s*(?:\[[^\]]+\]\s*)?(?:ACTIVE HAZARD:|HAZARD ALERT:)?\s*'),
            '')
        .trim();
    final title = isAllClear ? 'All-Clear: $cleanEventTitle' : cleanEventTitle;
    final tierLabel = isAlarm
        ? 'CRITICAL'
        : (resolved.tierKey == AlertTierKey.urgent
            ? 'URGENT'
            : (resolved.tierKey == AlertTierKey.standard
                ? 'STANDARD'
                : 'SUBTLE'));
    final zonePart =
        consolidated.zoneCount > 1 ? ' · ${consolidated.zoneCount} Zones' : '';
    final subText = '$tierLabel · ${alert.sourceFeed.toUpperCase()}$zonePart';

    final collapsedBody = formatCollapsedBody(
      group: consolidated,
      facilityNames: effectiveFacNames,
      fallbackHeadline: alert.headline ?? alert.areaDesc ?? '',
    );
    final expandedBigText = formatExpandedBigText(
      group: consolidated,
      facilitiesById: facById,
      fallbackFacilityNames: effectiveFacNames,
    );

    final iconRes = resolveHazardIconResource(alert);
    final accentColor =
        resolveLevelAccentColor(resolved.tierKey, alert.dispatchType);
    final letAndroidPlaySound = !silentUpdate &&
        !isSubtle &&
        (fromBackground || !isAlarm) &&
        tier.soundType != SoundSourceType.none;

    if (!kIsWeb && !Platform.isWindows) {
      final androidDetails = AndroidNotificationDetails(
        channelIdForTier(resolved.tierKey, tier),
        '${tier.label} Alerts',
        channelDescription: '${tier.label} tier hazard alerts',
        importance: isSubtle ? Importance.low : Importance.max,
        priority: isSubtle
            ? Priority.low
            : (isAlarm || resolved.tierKey == AlertTierKey.urgent
                ? Priority.max
                : Priority.high),
        icon: iconRes,
        color: accentColor,
        subText: subText,
        tag: hazardKey,
        groupKey: hazardGroupKey,
        onlyAlertOnce: silentUpdate,
        fullScreenIntent: isAlarm,
        ongoing: isAlarm,
        category: isAlarm
            ? AndroidNotificationCategory.alarm
            : AndroidNotificationCategory.event,
        audioAttributesUsage: (tier.overrideSilent || isAlarm)
            ? AudioAttributesUsage.alarm
            : AudioAttributesUsage.notification,
        playSound: letAndroidPlaySound,
        sound:
            (letAndroidPlaySound && tier.soundType == SoundSourceType.bundled)
                ? RawResourceAndroidNotificationSound(tier.soundId)
                : null,
        enableVibration:
            !silentUpdate && !isSubtle && tier.vibrate != VibratePattern.none,
        additionalFlags:
            (isAlarm && fromBackground) ? Int32List.fromList([4]) : null,
        styleInformation: BigTextStyleInformation(
          expandedBigText,
          contentTitle: title,
          summaryText: subText,
        ),
        actions: isAlarm
            ? const [
                AndroidNotificationAction(
                  silenceActionId,
                  silenceActionLabel,
                  cancelNotification: true,
                  showsUserInterface: true,
                ),
              ]
            : const [
                AndroidNotificationAction(
                  viewOnMapActionId,
                  viewOnMapActionLabel,
                  showsUserInterface: true,
                ),
              ],
      );

      final isIosCritical = tier.overrideSilent || isAlarm;
      final darwinDetails = DarwinNotificationDetails(
        presentAlert: true,
        presentSound: !silentUpdate &&
            !isSubtle &&
            tier.soundType != SoundSourceType.none,
        sound: (!isSubtle && tier.soundType == SoundSourceType.bundled)
            ? '${tier.soundId}.wav'
            : null,
        threadIdentifier: hazardGroupKey,
        interruptionLevel: isIosCritical
            ? InterruptionLevel.critical
            : (isSubtle
                ? InterruptionLevel.passive
                : (tier.bypassDnd
                    ? InterruptionLevel.timeSensitive
                    : InterruptionLevel.active)),
      );

      final platformDetails = NotificationDetails(
        android: androidDetails,
        iOS: darwinDetails,
      );

      try {
        if (isAlarm) _activeAlarmNotificationId = notifId;
        final payload = jsonEncode({
          'aid': alert.id,
          'ev': alert.event,
          'hd': alert.headline ?? alert.areaDesc ?? '',
          'sev': alert.severity,
          'src': alert.sourceFeed,
          'exp': alert.expires.toIso8601String(),
          'facs': consolidated.facilityIds.join(','),
          'facNames': effectiveFacNames.join(','),
          'dtype': alert.dispatchType,
          if (alert.riskCode != null) 'rc': alert.riskCode,
        });
        await _localNotifications.show(
          notifId,
          title,
          collapsedBody,
          platformDetails,
          payload: payload,
        );
      } catch (_) {}
    }

    // Foreground Alarm mode: launch full-screen AlarmOverlayScreen + native STREAM_ALARM volume override
    if (!fromBackground && isAlarm) {
      activeAlarm.value = ActiveAlarmEvent(
        alert: alert,
        tierKey: resolved.tierKey,
        tierConfig: tier,
      );
      await testTier(tier, preserveActiveAlarm: true);
    }
  }

  Future<void> _updateGroupSummary(
      List<ConsolidatedHazardNotification> activeGroups) async {
    if (kIsWeb || Platform.isWindows) return;
    try {
      if (activeGroups.length < 2) {
        await _localNotifications.cancel(groupSummaryNotificationId);
        return;
      }
      final lines = activeGroups
          .take(6)
          .map((g) =>
              '${g.primaryAlert.event} (${g.facilityIds.length} site${g.facilityIds.length == 1 ? '' : 's'})')
          .toList();
      final totalSites =
          activeGroups.expand((g) => g.facilityIds).toSet().length;
      final summaryText =
          '${activeGroups.length} Active Hazards · $totalSites Facilit${totalSites == 1 ? 'y' : 'ies'}';

      final androidSummary = AndroidNotificationDetails(
        channelIdForTier(AlertTierKey.subtle),
        'Subtle Alerts',
        icon: 'ic_stat_region_alerts',
        color: AppThemeTokens.accentBlue,
        groupKey: hazardGroupKey,
        setAsGroupSummary: true,
        onlyAlertOnce: true,
        importance: Importance.low,
        priority: Priority.low,
        playSound: false,
        enableVibration: false,
        styleInformation: InboxStyleInformation(
          lines,
          contentTitle: 'FarWarn',
          summaryText: summaryText,
        ),
      );
      await _localNotifications.show(
        groupSummaryNotificationId,
        'FarWarn',
        summaryText,
        NotificationDetails(android: androidSummary),
      );
    } catch (_) {}
  }

  Map<String, AlertTierKey> _loadSeenAlertLevels(SharedPreferences prefs) {
    final result = <String, AlertTierKey>{};
    try {
      final raw = prefs.getString(seenAlertLevelsPrefKey);
      if (raw == null || raw.isEmpty) return result;
      final decoded = jsonDecode(raw);
      if (decoded is Map) {
        decoded.forEach((k, v) {
          final id = k.toString();
          final tier = AlertTierKeyX.tryParseWire(v?.toString());
          if (id.isNotEmpty && tier != null) {
            result[id] = tier;
          }
        });
      }
    } catch (_) {}
    return result;
  }

  Future<void> _saveSeenAlertState(
    SharedPreferences prefs,
    Iterable<String> seenIds,
    Map<String, AlertTierKey> seenLevels,
  ) async {
    final deduped = <String>[];
    final seenSet = <String>{};
    for (final id in seenIds) {
      if (id.isNotEmpty && seenSet.add(id)) {
        deduped.add(id);
      }
    }
    final bounded = deduped.length > _maxSeenAlerts
        ? deduped.sublist(deduped.length - _maxSeenAlerts)
        : deduped;
    final boundedSet = bounded.toSet();
    final boundedLevels = <String, String>{
      for (final entry in seenLevels.entries)
        if (boundedSet.contains(entry.key)) entry.key: entry.value.wire,
    };
    await prefs.setStringList(seenAlertIdsPrefKey, bounded);
    await prefs.setString(seenAlertLevelsPrefKey, jsonEncode(boundedLevels));
  }

  /// Updates stored seen `baseLevel` entries for active/cached alerts after
  /// profile or routing edits so user settings changes never trigger a burst.
  Future<void> syncSeenAlertLevelsForProfile(
    MobileAlertProfile profile, {
    List<HazardAlert>? alerts,
  }) async {
    try {
      final prefs = await SharedPreferences.getInstance();
      final rawIds = prefs.getStringList(seenAlertIdsPrefKey);
      if (rawIds == null || rawIds.isEmpty) return;

      final seenSet = rawIds.toSet();
      final seenLevels = _loadSeenAlertLevels(prefs);

      final candidatesById = <String, HazardAlert>{};
      if (alerts != null) {
        for (final alert in alerts) {
          if (alert.id.isNotEmpty) candidatesById[alert.id] = alert;
        }
      } else {
        final active = AlertStore.activeInstance?.activeAlerts;
        if (active != null) {
          for (final alert in active) {
            if (alert.id.isNotEmpty) candidatesById[alert.id] = alert;
          }
        }
        try {
          final cached = loadCachedAlertsForSyncOverride != null
              ? await loadCachedAlertsForSyncOverride!()
              : await DatabaseService.instance.getCachedAlerts();
          for (final alert in cached) {
            if (alert.id.isNotEmpty) {
              candidatesById.putIfAbsent(alert.id, () => alert);
            }
          }
        } catch (_) {}
        for (final entry in _recentPolledAlertsById.entries) {
          candidatesById.putIfAbsent(entry.key, () => entry.value);
        }
      }

      if (candidatesById.isEmpty) return;

      final settingsReadable = SettingsStore.instance.hasLoadedAlertSettings;
      final rawAlerts = SettingsStore.instance.rawAlertsNotifier.value;

      var updated = false;
      for (final entry in candidatesById.entries) {
        if (!seenSet.contains(entry.key)) continue;
        final feedDisabled = settingsReadable &&
            isSourceFeedDisabled(entry.value.sourceFeed, rawAlerts);
        final nextLevel = feedDisabled
            ? AlertTierKey.off
            : profile.resolveForAlert(entry.value).tierKey;
        if (seenLevels[entry.key] != nextLevel) {
          seenLevels[entry.key] = nextLevel;
          updated = true;
        }
      }

      if (updated) {
        await _saveSeenAlertState(prefs, rawIds, seenLevels);
      }
    } catch (_) {}
  }

  /// Decodes compact FCM push data tokens, marks alert ID seen to prevent polling duplicate,
  /// and triggers consolidated tier-aware local alert/alarm, unless the phone already showed it
  /// or notifications are paused on this device.
  Future<void> handleCompactPushMessage(
    Map<String, dynamic> data, {
    bool fromBackground = false,
    bool shownBySystem = false,
  }) async {
    await PushService.instance.refreshDevicePushEnabled();
    final settingsReadable = await SettingsStore.instance
        .reloadAlertsFromStorage(fromBackground: fromBackground);
    final rawSrc = (data['src']?.toString() ?? '').trim();
    final feedDisabled = settingsReadable &&
        isSourceFeedDisabled(
          rawSrc,
          SettingsStore.instance.rawAlertsNotifier.value,
        );
    final alert = buildCompactAlertFromPushData(data);
    final forcedTier = AlertTierKeyX.tryParseWire(data['tier']?.toString());
    final rawFacNames = (data['facNames']?.toString() ?? '')
        .split(',')
        .map((s) => s.trim())
        .where((s) => s.isNotEmpty)
        .toList();
    try {
      final prefs = await SharedPreferences.getInstance();
      final existing =
          (prefs.getStringList(seenAlertIdsPrefKey) ?? const <String>[])
              .toList();
      final seenLevels = _loadSeenAlertLevels(prefs);
      if (alert.id.isNotEmpty) {
        if (!existing.contains(alert.id)) {
          existing.add(alert.id);
        }
        if (feedDisabled) {
          seenLevels[alert.id] = AlertTierKey.off;
        } else {
          // The next poll stores the level from the full alert. A level guessed
          // from this short message (an ended notice is always Subtle) would make
          // that poll look like a rise and notify twice.
          seenLevels.remove(alert.id);
        }
        await _saveSeenAlertState(prefs, existing, seenLevels);
      }
    } catch (_) {}
    if (!fromBackground) {
      foregroundPushRefreshSignal.value++;
    }
    if (!PushService.instance.devicePushEnabled.value) return;
    if (feedDisabled) return;
    if (shownBySystem) return;
    await showAlertNotification(
      alert,
      forcedTier: forcedTier,
      fromBackground: fromBackground,
      fallbackFacilityNames: rawFacNames,
    );
  }

  /// Diffs newly fetched alerts against seen IDs and base levels, applies local
  /// device pause and quiet-hours/snooze gating, consolidates by hazardKey so
  /// overlapping zone alerts never stack duplicate cards, and updates the
  /// InboxStyle group summary.
  Future<void> notifyNewAlerts(List<HazardAlert> alerts) async {
    try {
      await SettingsStore.instance.ensureCacheLoaded();
      // Also picks up alerts the background message handler already showed.
      await PushService.instance.refreshDevicePushEnabled();

      final prefs = await SharedPreferences.getInstance();
      final rawIds = prefs.getStringList(seenAlertIdsPrefKey);
      final profile = AlertProfileService.instance.profile;
      final now = clockOverride?.call() ?? DateTime.now();

      final settingsReadable = SettingsStore.instance.hasLoadedAlertSettings;
      final rawAlerts = SettingsStore.instance.rawAlertsNotifier.value;
      final QuietHoursConfig? quietHours =
          (settingsReadable && rawAlerts['quietHours'] is Map)
              ? SettingsStore.instance.quietHoursNotifier.value
              : null;
      final String? snoozeUntilIso = settingsReadable
          ? SettingsStore.instance.snoozeUntilIsoNotifier.value
          : null;
      final bool snoozeCriticalBypass =
          settingsReadable ? SettingsStore.instance.snoozeCriticalBypass : true;
      final String timeZone = SettingsStore.instance.timeZoneNotifier.value;

      _rememberPolledAlerts(alerts);

      final baseLevels = <String, AlertTierKey>{};
      final effectiveLevels = <String, AlertTierKey>{};
      for (final alert in alerts) {
        final feedDisabled = settingsReadable &&
            isSourceFeedDisabled(alert.sourceFeed, rawAlerts);
        final base = feedDisabled
            ? AlertTierKey.off
            : profile.resolveForAlert(alert).tierKey;
        final effective = settingsReadable
            ? resolveQuietHoursAndSnoozeGate(
                base,
                quietHours: quietHours,
                timeZone: timeZone,
                snoozeUntilIso: snoozeUntilIso,
                snoozeCriticalBypass: snoozeCriticalBypass,
                now: now,
              ).effectiveLevel
            : base;
        if (alert.id.isNotEmpty) {
          baseLevels[alert.id] = base;
          effectiveLevels[alert.id] = effective;
        }
      }

      if (rawIds == null) {
        // First-ever fetch: seed seen IDs and base levels silently so we don't spam existing alerts
        final initialIds =
            alerts.map((a) => a.id).where((id) => id.isNotEmpty).toList();
        await _saveSeenAlertState(prefs, initialIds, baseLevels);
        return;
      }

      // Current alerts go last, so the size limit drops ended ones first.
      final seenIdsList = <String>[
        ...rawIds.where((id) => !baseLevels.containsKey(id)),
        ...rawIds.where(baseLevels.containsKey),
      ];
      final seenSet = seenIdsList.toSet();
      final seenLevels = _loadSeenAlertLevels(prefs);

      // Device pause suppresses all local polling notifications (including critical)
      // while still advancing seen state and skipping group summary updates.
      if (!PushService.instance.devicePushEnabled.value) {
        var changed = false;
        for (final alert in alerts) {
          if (alert.id.isEmpty) continue;
          if (seenSet.add(alert.id)) {
            seenIdsList.add(alert.id);
            changed = true;
          }
          final base = baseLevels[alert.id]!;
          if (seenLevels[alert.id] != base) {
            seenLevels[alert.id] = base;
            changed = true;
          }
        }
        if (changed) {
          await _saveSeenAlertState(prefs, seenIdsList, seenLevels);
        }
        return;
      }

      final allGroups = consolidateAlertsByHazard(
        alerts,
        effectiveTierResolver: (a) =>
            effectiveLevels[a.id] ?? profile.resolveForAlert(a).tierKey,
        baseTierResolver: (a) =>
            baseLevels[a.id] ?? profile.resolveForAlert(a).tierKey,
      );

      final targetsToNotify = <({
        HazardAlert primary,
        AlertTierKey effectiveLevel,
        List<HazardAlert> peers,
        Iterable<String> facilityIds,
      })>[];

      for (final group in allGroups) {
        final primary = group.primaryAlert;
        if (primary.id.isEmpty) continue;

        final primaryBase =
            baseLevels[primary.id] ?? profile.resolveForAlert(primary).tierKey;
        final primaryEffective = effectiveLevels[primary.id] ?? primaryBase;

        bool shouldNotify = false;
        if (!seenSet.contains(primary.id)) {
          shouldNotify = true;
        } else {
          final prevBase = seenLevels[primary.id];
          if (prevBase != null &&
              primaryBase != AlertTierKey.off &&
              alertTierRank(primaryBase) > alertTierRank(prevBase)) {
            shouldNotify = true;
          } else if (group.alerts.any(
              (peer) => peer.id.isNotEmpty && !seenSet.contains(peer.id))) {
            shouldNotify = true;
          }
        }

        if (!shouldNotify || primaryEffective == AlertTierKey.off) continue;

        targetsToNotify.add((
          primary: primary,
          effectiveLevel: primaryEffective,
          peers: group.alerts,
          facilityIds: group.facilityIds,
        ));
        if (targetsToNotify.length >= 5) break;
      }

      if (targetsToNotify.isNotEmpty) {
        final affectedFacilityIds = <String>{
          for (final target in targetsToNotify)
            for (final id in target.facilityIds)
              if (id.isNotEmpty) id,
        };

        Map<String, Facility> preloadedFacilities = const {};
        if (affectedFacilityIds.isNotEmpty) {
          try {
            preloadedFacilities =
                await DatabaseService.instance.getFacilitiesByIds(
              affectedFacilityIds,
            );
          } catch (_) {
            preloadedFacilities = const {};
          }
        }

        for (final target in targetsToNotify) {
          await showAlertNotification(
            target.primary,
            forcedTier: target.effectiveLevel,
            peerAlerts: target.peers,
            preloadedFacilitiesById: preloadedFacilities,
          );
        }
        await _updateGroupSummary(allGroups);
      }

      var stateChanged = false;
      for (final alert in alerts) {
        if (alert.id.isEmpty) continue;
        if (seenSet.add(alert.id)) {
          seenIdsList.add(alert.id);
          stateChanged = true;
        }
        final base = baseLevels[alert.id]!;
        if (seenLevels[alert.id] != base) {
          seenLevels[alert.id] = base;
          stateChanged = true;
        }
      }
      if (stateChanged) {
        await _saveSeenAlertState(prefs, seenIdsList, seenLevels);
      }
    } catch (_) {}
  }
}
