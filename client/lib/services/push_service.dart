// client/lib/services/push_service.dart
// End-to-end FCM v1 push integration with background isolate bootstrap, token registration,
// and notification-tap routing. Gracefully no-ops when native Firebase config files are absent.

import 'dart:async';
import 'dart:convert';
import 'dart:io';
import 'dart:ui';
import 'package:firebase_core/firebase_core.dart';
import 'package:firebase_messaging/firebase_messaging.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter/widgets.dart';
import 'package:shared_preferences/shared_preferences.dart';
import '../models/alert_tier.dart';
import 'alert_profile_service.dart';
import 'api_service.dart';
import 'native_alarm_bridge.dart';
import 'notification_service.dart';
import 'settings_store.dart';

@pragma('vm:entry-point')
Future<void> firebaseMessagingBackgroundHandler(RemoteMessage message) async {
  WidgetsFlutterBinding.ensureInitialized();
  DartPluginRegistrant.ensureInitialized();
  try {
    await Firebase.initializeApp();
  } catch (_) {}
  await AlertProfileService.instance.initialize(syncFromBackend: false);
  await NotificationService.instance.initialize(requestPermissions: false);
  await handleBackgroundPush(message);
}

/// Android and iOS show any message that carries its own notification while the
/// app is in the background, so the app only shows the ones that don't (alarms).
@visibleForTesting
Future<void> handleBackgroundPush(RemoteMessage message) async {
  if (message.data.isEmpty) return;
  await NotificationService.instance.handleCompactPushMessage(
    message.data,
    fromBackground: true,
    shownBySystem: message.notification != null,
  );
}

class PushService {
  static final PushService instance = PushService._internal();
  static const Duration getTokenTimeout = Duration(seconds: 10);
  static const Duration registrationCheckInterval = Duration(hours: 1);
  static const Duration _maxRetryBackoff = Duration(minutes: 15);
  static const String _prefDevicePushEnabled = 'push_this_device_enabled_v1';
  static const String _prefDeviceLabel = 'push_device_label_v1';
  static const String _prefLastSyncedAndroidChannels =
      'push_last_synced_android_channels_v1';

  PushService._internal();

  final ValueNotifier<String?> fcmToken = ValueNotifier<String?>(null);
  final ValueNotifier<String> statusMessage =
      ValueNotifier<String>('Not configured');
  final ValueNotifier<bool> devicePushEnabled = ValueNotifier<bool>(true);

  /// What the phone calls itself, such as "samsung SM-S918U".
  final ValueNotifier<String> deviceModel =
      ValueNotifier<String>(defaultOsDeviceLabel());

  /// The person's own name for this phone. Empty when it has none.
  final ValueNotifier<String> deviceName = ValueNotifier<String>('');
  bool _initialized = false;
  bool _prefsLoaded = false;
  Future<void>? _initFuture;
  Future<bool>? _registerFuture;
  DateTime? _registeredAt;
  DateTime? _lastAttemptAt;
  int _consecutiveFailures = 0;
  Map<String, String>? _lastSyncedAndroidChannels;

  @visibleForTesting
  bool Function()? isMobilePlatformOverride;

  @visibleForTesting
  String Function()? platformNameOverride;

  @visibleForTesting
  Future<void> Function()? initializeFirebaseOverride;

  @visibleForTesting
  void Function()? registerBackgroundHandlerOverride;

  @visibleForTesting
  void Function(void Function(String) onTokenRefresh)?
      listenTokenRefreshOverride;

  @visibleForTesting
  void Function(Future<void> Function(Map<String, dynamic>) onMessage)?
      listenOnMessageOverride;

  @visibleForTesting
  void Function(void Function(Map<String, dynamic>) onOpenedApp)?
      listenOnMessageOpenedAppOverride;

  @visibleForTesting
  Future<Map<String, dynamic>?> Function()? getInitialMessageDataOverride;

  @visibleForTesting
  Future<void> Function()? requestPermissionOverride;

  @visibleForTesting
  Future<String?> Function()? getTokenOverride;

  @visibleForTesting
  Future<void> Function()? deleteTokenOverride;

  @visibleForTesting
  Future<PushRegistration> Function(
          String token, String platform, String deviceName)?
      registerDeviceTokenOverride;

  @visibleForTesting
  Future<PushRegistration> Function(String token, String platform,
          String deviceName, Map<String, String>? androidChannels)?
      registerDeviceTokenWithChannelsOverride;

  @visibleForTesting
  Future<bool> Function(String token)? unregisterDeviceTokenOverride;

  @visibleForTesting
  Future<String?> Function()? deviceModelOverride;

  static String defaultOsDeviceLabel({String? platformOverride}) {
    final p = (platformOverride ?? '').toLowerCase().trim();
    if (p == 'ios') return 'iOS Device';
    if (p == 'android') return 'Android Device';
    if (kIsWeb) return 'Web Browser';
    if (Platform.isAndroid) return 'Android Device';
    if (Platform.isIOS) return 'iOS Device';
    if (Platform.isMacOS) return 'macOS Device';
    if (Platform.isWindows) return 'Windows Device';
    if (Platform.isLinux) return 'Linux Device';
    return 'Mobile Device';
  }

  @visibleForTesting
  void resetForTesting() {
    _initialized = false;
    _prefsLoaded = false;
    _initFuture = null;
    _registerFuture = null;
    _registeredAt = null;
    _lastAttemptAt = null;
    _consecutiveFailures = 0;
    _lastSyncedAndroidChannels = null;
    fcmToken.value = null;
    statusMessage.value = 'Not configured';
    devicePushEnabled.value = true;
    deviceModel.value = defaultOsDeviceLabel();
    deviceName.value = '';
    isMobilePlatformOverride = null;
    platformNameOverride = null;
    initializeFirebaseOverride = null;
    registerBackgroundHandlerOverride = null;
    listenTokenRefreshOverride = null;
    listenOnMessageOverride = null;
    listenOnMessageOpenedAppOverride = null;
    getInitialMessageDataOverride = null;
    requestPermissionOverride = null;
    getTokenOverride = null;
    deleteTokenOverride = null;
    registerDeviceTokenOverride = null;
    registerDeviceTokenWithChannelsOverride = null;
    unregisterDeviceTokenOverride = null;
    deviceModelOverride = null;
  }

  /// Loads per-device push toggle and device label from local SharedPreferences.
  /// Reads only the pause setting, from storage, before showing anything. The
  /// background message handler keeps its own copy, which misses a pause made in
  /// the open app.
  Future<void> refreshDevicePushEnabled() async {
    try {
      final prefs = await SharedPreferences.getInstance();
      await prefs.reload();
      final enabled = prefs.getBool(_prefDevicePushEnabled);
      if (enabled != null) devicePushEnabled.value = enabled;
    } catch (_) {}
  }

  Future<void> loadLocalDevicePrefs() async {
    if (_prefsLoaded) return;
    _prefsLoaded = true;
    String? savedLabel;
    try {
      final prefs = await SharedPreferences.getInstance();
      final enabled = prefs.getBool(_prefDevicePushEnabled);
      if (enabled != null) {
        devicePushEnabled.value = enabled;
      }
      final rawLabel = prefs.getString(_prefDeviceLabel)?.trim();
      if (rawLabel != null && rawLabel.isNotEmpty) {
        savedLabel = rawLabel;
      }
      final rawChannels = prefs.getString(_prefLastSyncedAndroidChannels);
      if (rawChannels != null && rawChannels.isNotEmpty) {
        final decoded = jsonDecode(rawChannels);
        if (decoded is Map) {
          final parsed = <String, String>{};
          decoded.forEach((k, v) {
            final key = k.toString().trim();
            final val = v?.toString().trim() ?? '';
            if (key.isNotEmpty && val.isNotEmpty) {
              parsed[key] = val;
            }
          });
          if (parsed.isNotEmpty) {
            _lastSyncedAndroidChannels = parsed;
          }
        }
      }
    } catch (_) {}

    deviceModel.value = await _resolveNativeDeviceModel() ??
        defaultOsDeviceLabel(platformOverride: platformNameOverride?.call());
    if (savedLabel != null && savedLabel != deviceModel.value) {
      deviceName.value = savedLabel;
    }

    if (!devicePushEnabled.value) {
      statusMessage.value = 'Paused on this device';
    }
  }

  Future<String?> _resolveNativeDeviceModel() async {
    try {
      final raw = deviceModelOverride != null
          ? await deviceModelOverride!()
          : await NativeAlarmBridge.getDeviceModel();
      final trimmed = raw?.trim();
      return (trimmed != null && trimmed.isNotEmpty)
          ? trimmed.substring(0, trimmed.length.clamp(0, 64))
          : null;
    } catch (_) {
      return null;
    }
  }

  /// Enables or pauses push notifications strictly on this device without affecting other devices.
  Future<bool> setDevicePushEnabled(bool enabled) async {
    await loadLocalDevicePrefs();
    devicePushEnabled.value = enabled;
    try {
      final prefs = await SharedPreferences.getInstance();
      await prefs.setBool(_prefDevicePushEnabled, enabled);
    } catch (_) {}

    if (!enabled) {
      final token = fcmToken.value;
      if (token != null && token.isNotEmpty) {
        try {
          if (unregisterDeviceTokenOverride != null) {
            await unregisterDeviceTokenOverride!(token);
          } else {
            await ApiService.unregisterDevicePushToken(token);
          }
        } catch (_) {}
      }
      _registeredAt = null;
      _lastAttemptAt = null;
      _consecutiveFailures = 0;
      statusMessage.value = 'Paused on this device';
      return true;
    }

    if (!_isMobilePlatform()) {
      statusMessage.value = 'Desktop/Web (Local polling)';
      return true;
    }
    return registerCurrentToken();
  }

  /// Changes the person's own name for this phone. An empty name clears it.
  /// Returns false, changing nothing, if the server couldn't save it.
  Future<bool> setDeviceName(String name) async {
    await loadLocalDevicePrefs();
    // One already on its way would answer with the old name
    await _registerFuture;
    final trimmed = name.trim();
    final next = trimmed == deviceModel.value ? '' : trimmed;
    final token = fcmToken.value;
    if (devicePushEnabled.value &&
        token != null &&
        token.isNotEmpty &&
        await ApiService.hasValidAuthCredentials()) {
      final res = await ApiService.renameDevice(token, next);
      if (res.status == 200) {
        await _saveDeviceName(res.name);
        SettingsStore.instance.applyDeviceName(token, res.name);
        return true;
      }
      // Not registered yet: the name goes along when it is
      if (res.status != 404) return false;
    }
    await _saveDeviceName(next);
    return true;
  }

  Future<void> _saveDeviceName(String name) async {
    deviceName.value = name;
    try {
      final prefs = await SharedPreferences.getInstance();
      if (name.isEmpty) {
        await prefs.remove(_prefDeviceLabel);
      } else {
        await prefs.setString(_prefDeviceLabel, name);
      }
    } catch (_) {}
  }

  /// "android" or "ios". Empty elsewhere.
  String get platformLabel => _isMobilePlatform() ? _platformName() : '';

  /// Whether this client is running on a mobile platform with push support.
  bool get isMobilePlatform => _isMobilePlatform();

  /// Whether asking to register again could help.
  bool get canRetry =>
      _isMobilePlatform() &&
      devicePushEnabled.value &&
      !statusMessage.value.startsWith('Registered');

  bool _isMobilePlatform() {
    if (isMobilePlatformOverride != null) return isMobilePlatformOverride!();
    return !kIsWeb && (Platform.isAndroid || Platform.isIOS);
  }

  String _platformName() {
    if (platformNameOverride != null) return platformNameOverride!();
    return Platform.isIOS ? 'ios' : 'android';
  }

  Future<String?> _getTokenWithTimeout() async {
    try {
      final tokenFuture = getTokenOverride != null
          ? getTokenOverride!()
          : FirebaseMessaging.instance.getToken();
      return await tokenFuture.timeout(getTokenTimeout);
    } on TimeoutException {
      debugPrint(
          'PushService notice: FCM getToken() timed out after ${getTokenTimeout.inSeconds}s');
      return null;
    } catch (e) {
      debugPrint('PushService notice: FCM getToken() failed: $e');
      return null;
    }
  }

  Future<void> initialize() {
    if (_initialized) return Future.value();
    return _initFuture ??= _initializeInternal().whenComplete(() {
      _initFuture = null;
    });
  }

  Future<void> _initializeInternal() async {
    await loadLocalDevicePrefs();
    if (!_isMobilePlatform()) {
      statusMessage.value = devicePushEnabled.value
          ? 'Desktop/Web (Local polling)'
          : 'Paused on this device';
      _initialized = true;
      return;
    }

    try {
      if (initializeFirebaseOverride != null) {
        await initializeFirebaseOverride!();
      } else {
        await Firebase.initializeApp();
      }

      if (registerBackgroundHandlerOverride != null) {
        registerBackgroundHandlerOverride!();
      } else {
        FirebaseMessaging.onBackgroundMessage(
            firebaseMessagingBackgroundHandler);
      }

      // Register message, token-refresh, and tap handlers before getToken() / token registration
      // so cold-start notification taps route immediately even if FCM token retrieval stalls.
      if (listenTokenRefreshOverride != null) {
        listenTokenRefreshOverride!((newToken) {
          fcmToken.value = newToken;
          unawaited(registerCurrentToken());
        });
      } else {
        FirebaseMessaging.instance.onTokenRefresh.listen((newToken) async {
          fcmToken.value = newToken;
          await registerCurrentToken();
        });
      }

      if (listenOnMessageOverride != null) {
        listenOnMessageOverride!((data) async {
          if (data.isNotEmpty) {
            await NotificationService.instance.handleCompactPushMessage(
              data,
              fromBackground: false,
            );
          }
        });
      } else {
        FirebaseMessaging.onMessage.listen((message) async {
          if (message.data.isNotEmpty) {
            await NotificationService.instance.handleCompactPushMessage(
              message.data,
              fromBackground: false,
            );
          }
        });
      }

      if (listenOnMessageOpenedAppOverride != null) {
        listenOnMessageOpenedAppOverride!((data) {
          handleNotificationTap(data);
        });
      } else {
        FirebaseMessaging.onMessageOpenedApp.listen((message) {
          handleNotificationTap(message.data);
        });
      }

      final Map<String, dynamic>? initialData;
      if (getInitialMessageDataOverride != null) {
        initialData = await getInitialMessageDataOverride!();
      } else {
        final initialMessage =
            await FirebaseMessaging.instance.getInitialMessage();
        initialData = initialMessage?.data;
      }
      if (initialData != null) {
        handleNotificationTap(initialData);
      }

      if (requestPermissionOverride != null) {
        await requestPermissionOverride!();
      } else {
        await FirebaseMessaging.instance.requestPermission(
          alert: true,
          badge: true,
          sound: true,
          criticalAlert: true,
        );
      }

      final token = await _getTokenWithTimeout();
      if (token != null && token.isNotEmpty) {
        fcmToken.value = token;
        await _enqueueRegisterCurrentToken();
      } else {
        statusMessage.value = 'Token pending (retry when online)';
      }

      _initialized = true;
    } catch (e) {
      debugPrint('PushService notice (Firebase config not yet bundled): $e');
      statusMessage.value = 'Awaiting Firebase config';
      _initialized = true;
    }
  }

  /// Routes an FCM notification tap (cold or warm start) into the pending deep-link queue.
  void handleNotificationTap(Map<String, dynamic> data) {
    NotificationService.instance.stopAudio();
    final alertId = data['aid']?.toString();
    NotificationService.instance.queuePendingAlertDeepLink(
      alertId: alertId,
      compactData: data.isNotEmpty ? data : null,
    );
  }

  /// Registers (or re-registers) the current FCM token with the backend after login or URL update.
  Future<bool> registerCurrentToken() => _registerCurrentToken();

  Future<bool> _registerCurrentToken({DateTime? now}) async {
    if (!_isMobilePlatform()) return false;
    final inFlightInit = _initFuture;
    if (inFlightInit != null) {
      await inFlightInit;
    }
    return _enqueueRegisterCurrentToken(now: now);
  }

  static Duration _retryBackoffForFailures(int failures) {
    final shift = (failures - 1).clamp(0, 4);
    final minutes = (1 << shift).clamp(1, _maxRetryBackoff.inMinutes);
    return Duration(minutes: minutes);
  }

  /// Checks this phone's registration when the app is opened, at most once an
  /// hour when healthy, or with bounded backoff (1m doubling up to 15m) after
  /// failures, so a phone that stopped receiving alerts reconnects by itself.
  Future<void> checkRegistration({DateTime? now}) async {
    if (!_initialized || !_isMobilePlatform()) return;
    await loadLocalDevicePrefs();
    if (!devicePushEnabled.value) return;
    final current = now ?? DateTime.now();
    final last = _registeredAt;
    if (last != null) {
      if (current.difference(last) < registrationCheckInterval) {
        return;
      }
    } else if (_lastAttemptAt != null && _consecutiveFailures > 0) {
      final elapsed = current.difference(_lastAttemptAt!);
      final backoff = _retryBackoffForFailures(_consecutiveFailures);
      if (elapsed >= Duration.zero && elapsed < backoff) {
        return;
      }
    }
    await _registerCurrentToken(now: current);
  }

  /// Asks Google for a new token in place of one it refused.
  Future<String?> _replaceToken() async {
    try {
      final deleted = deleteTokenOverride != null
          ? deleteTokenOverride!()
          : FirebaseMessaging.instance.deleteToken();
      await deleted.timeout(getTokenTimeout);
    } catch (e) {
      debugPrint('PushService notice: FCM deleteToken() failed: $e');
      return null;
    }
    return _getTokenWithTimeout();
  }

  Future<void> _saveLastSyncedAndroidChannels(
      Map<String, String> channels) async {
    _lastSyncedAndroidChannels = Map<String, String>.from(channels);
    try {
      final prefs = await SharedPreferences.getInstance();
      await prefs.setString(
        _prefLastSyncedAndroidChannels,
        jsonEncode(_lastSyncedAndroidChannels),
      );
    } catch (_) {}
  }

  /// Re-registers this Android device with the server only if its active 4-tier
  /// channel ID map differs from the last map successfully synced.
  Future<bool> syncAndroidChannelMapIfChanged(
      [MobileAlertProfile? profile]) async {
    if (!_isMobilePlatform() || _platformName() != 'android') return false;
    await loadLocalDevicePrefs();
    if (!devicePushEnabled.value) return false;
    await _registerFuture;
    final token = fcmToken.value;
    if (token == null || token.isEmpty) return false;
    final current = NotificationService.activeAndroidChannelMap(profile);
    if (mapEquals(current, _lastSyncedAndroidChannels)) return false;
    return registerCurrentToken();
  }

  Future<PushRegistration> _sendToken(
    String token,
    String platform,
    Map<String, String>? androidChannels,
  ) {
    final model = deviceModel.value;
    if (registerDeviceTokenWithChannelsOverride != null) {
      return registerDeviceTokenWithChannelsOverride!(
          token, platform, model, androidChannels);
    }
    if (registerDeviceTokenOverride != null) {
      return registerDeviceTokenOverride!(token, platform, model);
    }
    return ApiService.registerDevicePushToken(
      token,
      platform,
      model,
      name: deviceName.value,
      androidChannels: androidChannels,
      onSavedName: (name) => unawaited(_saveDeviceName(name)),
    );
  }

  Future<bool> _enqueueRegisterCurrentToken({DateTime? now}) {
    return _registerFuture ??=
        _registerCurrentTokenInternal(now: now).whenComplete(() {
      _registerFuture = null;
    });
  }

  Future<bool> _registerCurrentTokenInternal({DateTime? now}) async {
    await loadLocalDevicePrefs();
    if (!devicePushEnabled.value) {
      statusMessage.value = 'Paused on this device';
      return false;
    }
    final attemptTime = now ?? DateTime.now();
    var token = fcmToken.value;
    if (token == null || token.isEmpty) {
      token = await _getTokenWithTimeout();
      if (token != null && token.isNotEmpty) {
        fcmToken.value = token;
      }
    }
    if (token == null || token.isEmpty) {
      _registeredAt = null;
      _lastAttemptAt = attemptTime;
      _consecutiveFailures++;
      return false;
    }
    final platform = _platformName();
    final androidChannels = platform == 'android'
        ? NotificationService.activeAndroidChannelMap()
        : null;
    var result = await _sendToken(token, platform, androidChannels);
    if (result == PushRegistration.refused) {
      final replacement = await _replaceToken();
      if (replacement != null &&
          replacement.isNotEmpty &&
          replacement != token) {
        fcmToken.value = replacement;
        result = await _sendToken(replacement, platform, androidChannels);
      }
    }
    final ok = result == PushRegistration.saved;
    if (ok) {
      _registeredAt = attemptTime;
      _lastAttemptAt = null;
      _consecutiveFailures = 0;
      SettingsStore.instance.clearNotReceiving(fcmToken.value ?? token);
      if (androidChannels != null) {
        await _saveLastSyncedAndroidChannels(androidChannels);
      }
    } else {
      _registeredAt = null;
      _lastAttemptAt = attemptTime;
      _consecutiveFailures++;
    }
    statusMessage.value = switch (result) {
      PushRegistration.saved => 'Registered ($platform)',
      PushRegistration.refused => 'Not receiving (tap Retry)',
      PushRegistration.unauthenticated => 'Sign in to register',
      PushRegistration.forbidden => 'Account not approved (tap Retry)',
      PushRegistration.failed => 'Registration failed (tap Retry)',
    };
    return ok;
  }
}
