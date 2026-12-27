// client/lib/services/native_alarm_bridge.dart
// Cross-platform MethodChannel bridge for Android STREAM_ALARM / DND / RingtonePicker
// and iOS Critical Alert / AVAudioSession playback override.

import 'dart:io';
import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';
import '../models/alert_tier.dart';

class DeviceAlertPermissions {
  final bool notifications;
  final bool dndOverride;
  final bool fullScreenIntent;
  final bool criticalAlerts;

  const DeviceAlertPermissions({
    this.notifications = true,
    this.dndOverride = true,
    this.fullScreenIntent = true,
    this.criticalAlerts = false,
  });
}

class NativeAlarmBridge {
  static const MethodChannel _channel =
      MethodChannel('com.regionalerts.missioncontrol/alarm');

  static bool get _isMobileNative =>
      !kIsWeb && (Platform.isAndroid || Platform.isIOS);

  @visibleForTesting
  static Future<DeviceAlertPermissions> Function()? checkPermissionsOverride;

  @visibleForTesting
  static Future<void> Function()? openAppNotificationSettingsOverride;

  static Future<DeviceAlertPermissions> checkPermissions() async {
    if (checkPermissionsOverride != null) {
      return checkPermissionsOverride!();
    }
    if (!_isMobileNative) {
      return const DeviceAlertPermissions();
    }
    try {
      final res =
          await _channel.invokeMapMethod<String, dynamic>('checkPermissions');
      if (res != null) {
        return DeviceAlertPermissions(
          notifications: res['notifications'] == true,
          dndOverride: res['dndOverride'] == true,
          fullScreenIntent: res['fullScreenIntent'] == true,
          criticalAlerts: res['criticalAlerts'] == true,
        );
      }
    } catch (_) {}
    return const DeviceAlertPermissions();
  }

  static Future<void> openDndSettings() async {
    if (!_isMobileNative) return;
    try {
      await _channel.invokeMethod('openDndSettings');
    } catch (_) {}
  }

  static Future<void> openFullScreenIntentSettings() async {
    if (!_isMobileNative) return;
    try {
      await _channel.invokeMethod('openFullScreenIntentSettings');
    } catch (_) {}
  }

  static Future<void> openChannelSettings(String channelId) async {
    if (!_isMobileNative) return;
    try {
      await _channel
          .invokeMethod('openChannelSettings', {'channelId': channelId});
    } catch (_) {}
  }

  static Future<void> openAppNotificationSettings() async {
    if (openAppNotificationSettingsOverride != null) {
      await openAppNotificationSettingsOverride!();
      return;
    }
    if (!_isMobileNative) return;
    try {
      await _channel.invokeMethod('openAppNotificationSettings');
    } catch (_) {}
  }

  /// Queries the native OS for the human-readable device model/name (Android Build.MODEL / iOS UIDevice.name).
  static Future<String?> getDeviceModel() async {
    if (!_isMobileNative) return null;
    try {
      final res = await _channel.invokeMethod<String>('getDeviceModel');
      final trimmed = res?.trim();
      return (trimmed != null && trimmed.isNotEmpty) ? trimmed : null;
    } catch (_) {
      return null;
    }
  }

  /// Launches Android's native system ringtone/alarm picker. Returns content:// URI or null.
  static Future<String?> pickSystemRingtone({required bool isAlarm}) async {
    if (kIsWeb || !Platform.isAndroid) return null;
    try {
      return await _channel
          .invokeMethod<String>('pickSystemRingtone', {'isAlarm': isAlarm});
    } catch (_) {
      return null;
    }
  }

  /// Invokes native Android STREAM_ALARM playback + vibration + WakeLock (or iOS AVAudioSession override).
  static Future<bool> startNativeAlarm({
    required AlertTierConfig tier,
    required bool loop,
  }) async {
    if (!_isMobileNative) return false;
    try {
      final ok = await _channel.invokeMethod<bool>('startNativeAlarm', {
        'soundType': tier.soundType.name,
        'soundId': tier.soundId,
        'customSoundUri': tier.customSoundUri,
        'overrideSilent': tier.overrideSilent,
        'volume': tier.overrideVolume,
        'vibrateMode': tier.vibrate.name,
        'loop': loop,
        'timeoutSec': tier.alarmTimeoutSec,
      });
      return ok == true;
    } catch (_) {
      return false;
    }
  }

  static Future<void> stopNativeAlarm() async {
    if (!_isMobileNative) return;
    try {
      await _channel.invokeMethod('stopNativeAlarm');
    } catch (_) {}
  }

  /// Creates/updates Android 8+ NotificationChannels natively with true setBypassDnd(true),
  /// AudioAttributes.USAGE_ALARM, custom sound URI / raw resource, and vibration patterns.
  static Future<bool> syncNativeChannels(
      List<Map<String, dynamic>> channelSpecs) async {
    if (kIsWeb || !Platform.isAndroid) return false;
    try {
      final ok = await _channel
          .invokeMethod<bool>('syncNativeChannels', {'channels': channelSpecs});
      return ok == true;
    } catch (_) {
      return false;
    }
  }
}
