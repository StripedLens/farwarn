// client/lib/services/alert_profile_service.dart
// Offline-first persistence & backend synchronization for MobileAlertProfile.

import 'dart:convert';
import 'package:flutter/foundation.dart';
import 'package:shared_preferences/shared_preferences.dart';
import '../models/alert_tier.dart';
import 'notification_service.dart';
import 'settings_store.dart';

class AlertProfileService {
  static final AlertProfileService instance = AlertProfileService._internal();
  static const String prefKey = 'mobile_alert_profile_v1';
  static const String prefCustomSoundsKey = 'mobile_custom_sound_uris_v1';

  final ValueNotifier<MobileAlertProfile> profileNotifier =
      ValueNotifier<MobileAlertProfile>(MobileAlertProfile.defaults());

  bool _initialized = false;
  Map<String, String> _localCustomSoundUris = {};

  AlertProfileService._internal();

  MobileAlertProfile get profile => profileNotifier.value;

  Map<String, String> get localCustomSoundUris =>
      Map<String, String>.unmodifiable(_localCustomSoundUris);

  Future<void> initialize({bool syncFromBackend = true}) async {
    if (!_initialized) {
      await _loadFromCache();
      _initialized = true;
    }
    if (syncFromBackend) {
      await syncFromServer();
    }
  }

  Future<Map<String, String>> _loadLocalCustomSoundUris() async {
    try {
      final prefs = await SharedPreferences.getInstance();
      final raw = prefs.getString(prefCustomSoundsKey);
      if (raw != null && raw.isNotEmpty) {
        final decoded = jsonDecode(raw);
        if (decoded is Map) {
          final result = <String, String>{};
          decoded.forEach((k, v) {
            final uri = v?.toString().trim() ?? '';
            if (uri.isNotEmpty) {
              result[k.toString()] = uri;
            }
          });
          _localCustomSoundUris = result;
          return result;
        }
      }
    } catch (_) {}
    return _localCustomSoundUris;
  }

  Future<void> _saveLocalCustomSoundUris(Map<String, String> uris) async {
    _localCustomSoundUris = Map<String, String>.from(uris);
    try {
      final prefs = await SharedPreferences.getInstance();
      if (_localCustomSoundUris.isEmpty) {
        await prefs.remove(prefCustomSoundsKey);
      } else {
        await prefs.setString(
            prefCustomSoundsKey, jsonEncode(_localCustomSoundUris));
      }
    } catch (_) {}
  }

  MobileAlertProfile _attachLocalCustomSounds(
    MobileAlertProfile base,
    Map<String, String> uris,
  ) {
    final mergedTiers = <AlertTierKey, AlertTierConfig>{};
    base.tiers.forEach((key, cfg) {
      final localUri = uris[key.wire];
      mergedTiers[key] = localUri != null && localUri.isNotEmpty
          ? cfg.copyWith(customSoundUri: localUri)
          : cfg.copyWith(clearCustomSoundUri: true);
    });
    return base.copyWith(tiers: mergedTiers);
  }

  Future<void> _syncLocalCustomSoundsFromProfile(
      MobileAlertProfile next) async {
    final uris = <String, String>{};
    next.tiers.forEach((key, cfg) {
      final uri = cfg.customSoundUri?.trim() ?? '';
      if (uri.isNotEmpty) {
        uris[key.wire] = uri;
      }
    });
    await _saveLocalCustomSoundUris(uris);
  }

  Future<void> _loadFromCache() async {
    try {
      final localUris = await _loadLocalCustomSoundUris();
      final prefs = await SharedPreferences.getInstance();
      final raw = prefs.getString(prefKey);
      if (raw != null && raw.isNotEmpty) {
        final map = jsonDecode(raw);
        if (map is Map) {
          final parsed =
              MobileAlertProfile.fromJson(Map<String, dynamic>.from(map));
          profileNotifier.value = _attachLocalCustomSounds(parsed, localUris);
          return;
        }
      }
      if (localUris.isNotEmpty) {
        profileNotifier.value =
            _attachLocalCustomSounds(profileNotifier.value, localUris);
      }
    } catch (_) {}
  }

  Future<void> _saveToCache(MobileAlertProfile next) async {
    try {
      final prefs = await SharedPreferences.getInstance();
      await prefs.setString(prefKey, jsonEncode(next.toJson()));
    } catch (_) {}
  }

  /// Applies a remotely synced profile while preserving device-local custom sound URIs,
  /// persisting the synced profile into local SharedPreferences cache, and syncing
  /// Android NotificationChannels so web-driven edits apply without an app restart.
  Future<void> applySyncedProfile(MobileAlertProfile remote) async {
    final localUris = await _loadLocalCustomSoundUris();
    final merged = _attachLocalCustomSounds(remote, localUris);
    profileNotifier.value = merged;
    await _saveToCache(merged);
    await NotificationService.instance.syncSeenAlertLevelsForProfile(merged);
    await NotificationService.instance.syncAndroidChannels(merged);
  }

  /// Pulls the latest profile via SettingsStore (/api/me/alerts) and updates local cache.
  Future<bool> syncFromServer() async {
    return await SettingsStore.instance.syncAll();
  }

  /// Updates local cache immediately and pushes the profile through SettingsStore (/api/me/alerts).
  /// Only what changed is sent, with `null` for each removed event level, so a
  /// reset clears them and changes made elsewhere are kept.
  Future<bool> updateProfile(MobileAlertProfile next) async {
    await SettingsStore.instance.ensureCacheLoaded();
    final saved =
        SettingsStore.instance.rawAlertsNotifier.value['mobileAlertProfile'];
    final nextJson = next.toJson();
    final patch = saved is Map
        ? SettingsStore.sparseDiff(
            MobileAlertProfile.fromJson(Map<String, dynamic>.from(saved))
                .toJson(),
            nextJson,
          )
        : nextJson;
    final removed = profile.eventOverrides.keys
        .where((key) => !next.eventOverrides.containsKey(key));
    if (removed.isNotEmpty) {
      patch['eventOverrides'] = <String, dynamic>{
        ...?(patch['eventOverrides'] as Map?),
        for (final key in removed) key: null,
      };
    }
    await _syncLocalCustomSoundsFromProfile(next);
    profileNotifier.value = next;
    await _saveToCache(next);
    await NotificationService.instance.syncSeenAlertLevelsForProfile(next);
    if (patch.isEmpty) {
      return await SettingsStore.instance.flushPendingAlertPatches();
    }
    return await SettingsStore.instance
        .saveAlertsSlice({'mobileAlertProfile': patch});
  }

  Future<bool> updateTier(AlertTierKey key, AlertTierConfig config) async {
    final nextTiers = Map<AlertTierKey, AlertTierConfig>.from(profile.tiers);
    nextTiers[key] = config;
    final nextProfile = profile.copyWith(tiers: nextTiers);
    await _syncLocalCustomSoundsFromProfile(nextProfile);
    profileNotifier.value = nextProfile;
    await _saveToCache(nextProfile);
    return await SettingsStore.instance.saveAlertsSlice({
      'mobileAlertProfile': {
        'tiers': {
          key.wire: config.toJson(),
        },
      },
    });
  }

  /// Applies category defaults locally (in-memory, cache, and seen alert levels)
  /// without sending a network request. Used when combining category restoration
  /// with another sparse patch in a single atomic `SettingsStore.saveAlertsSlice`.
  Future<void> applyLocalCategoryDefaults(
      Map<String, AlertTierKey> updates) async {
    if (updates.isEmpty) return;
    final nextCats = Map<String, AlertTierKey>.from(profile.categoryDefaults)
      ..addAll(updates);
    final nextProfile = profile.copyWith(categoryDefaults: nextCats);
    profileNotifier.value = nextProfile;
    await _saveToCache(nextProfile);
    await NotificationService.instance
        .syncSeenAlertLevelsForProfile(nextProfile);
  }

  /// Updates multiple category defaults in a single atomic `PUT /api/me/alerts` patch.
  Future<bool> updateCategoryDefaults(Map<String, AlertTierKey> updates) async {
    if (updates.isEmpty) return true;
    await applyLocalCategoryDefaults(updates);
    return await SettingsStore.instance.saveAlertsSlice({
      'mobileAlertProfile': {
        'categoryDefaults': {
          for (final entry in updates.entries) entry.key: entry.value.wire,
        },
      },
    });
  }

  Future<bool> updateCategoryDefault(
      String categoryId, AlertTierKey tierKey) async {
    return updateCategoryDefaults({categoryId: tierKey});
  }

  Future<bool> setEventOverride(String eventKey, AlertTierKey? tierKey) async {
    final nextOverrides =
        Map<String, AlertTierKey>.from(profile.eventOverrides);
    if (tierKey == null) {
      nextOverrides.remove(eventKey);
    } else {
      nextOverrides[eventKey] = tierKey;
    }
    final nextProfile = profile.copyWith(eventOverrides: nextOverrides);
    profileNotifier.value = nextProfile;
    await _saveToCache(nextProfile);
    await NotificationService.instance
        .syncSeenAlertLevelsForProfile(nextProfile);
    return await SettingsStore.instance.saveAlertsSlice({
      'mobileAlertProfile': {
        'eventOverrides': {
          eventKey: tierKey?.wire,
        },
      },
    });
  }

  Future<bool> resetRoutingOnly() async {
    final defaults = MobileAlertProfile.defaults();
    final previousOverrideKeys = profile.eventOverrides.keys.toList();
    final nextProfile = profile.copyWith(
      categoryDefaults:
          Map<String, AlertTierKey>.from(defaults.categoryDefaults),
      eventOverrides: Map<String, AlertTierKey>.from(defaults.eventOverrides),
    );
    profileNotifier.value = nextProfile;
    await _saveToCache(nextProfile);
    await NotificationService.instance
        .syncSeenAlertLevelsForProfile(nextProfile);
    final overridesPatch = <String, dynamic>{
      for (final oldKey in previousOverrideKeys)
        if (!defaults.eventOverrides.containsKey(oldKey)) oldKey: null,
      for (final entry in defaults.eventOverrides.entries)
        entry.key: entry.value.wire,
    };
    return await SettingsStore.instance.saveAlertsSlice({
      'mobileAlertProfile': {
        'categoryDefaults': {
          for (final entry in defaults.categoryDefaults.entries)
            entry.key: entry.value.wire,
        },
        'eventOverrides': overridesPatch,
      },
    });
  }

  Future<bool> resetToDefaults() async {
    final defaults = MobileAlertProfile.defaults();
    await _saveLocalCustomSoundUris({});
    return updateProfile(defaults);
  }

  /// Clears cached profile data and resets in-memory state (used on sign-out).
  Future<void> clearLocalCacheAndReset() async {
    _initialized = false;
    _localCustomSoundUris = {};
    profileNotifier.value = MobileAlertProfile.defaults();
    try {
      final prefs = await SharedPreferences.getInstance();
      await prefs.remove(prefKey);
    } catch (_) {}
  }

  @visibleForTesting
  void resetForTesting() {
    _initialized = false;
    _localCustomSoundUris = {};
    profileNotifier.value = MobileAlertProfile.defaults();
  }
}
