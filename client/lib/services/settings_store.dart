// client/lib/services/settings_store.dart
// Unified 4-Screen Settings store syncing:
//   - /api/me/alerts
//   - /api/me/contacts
//   - /api/admin/feeds (admin only)
//   - /api/admin/dispatchers (admin only)
// with local SharedPreferences caching and optimistic updates.

import 'dart:convert';
import 'package:flutter/foundation.dart';
import 'package:shared_preferences/shared_preferences.dart';
import '../models/alert_tier.dart';
import '../models/unified_settings.dart';
import '../utils/iana_timezones.dart';
import 'alert_profile_service.dart';
import 'api_service.dart';
import 'notification_service.dart';

enum SettingsSyncState { synced, syncing, pendingSync }

class SettingsStore {
  static final SettingsStore instance = SettingsStore._internal();
  SettingsStore._internal();

  static const String prefAlertsKey = 's4_user_alerts_v1';
  static const String prefContactsKey = 's4_user_contacts_v1';
  static const String _prefCatalogKey = 's4_feed_catalog_v1';
  static const String prefFeedStatusKey = 's4_feed_status_v1';
  static const String prefPendingAlertsPatchKey = 's4_pending_alerts_patch_v1';

  static const Set<String> _knownFeedIds = {
    'nws',
    'usgs',
    'nhc',
    'nifc',
    'spc',
    'airnow',
    'space',
    'tides',
    'ipaws',
    'wpc',
    'tsunami',
  };

  @visibleForTesting
  Future<SharedPreferences> Function()? sharedPreferencesLoaderOverride;

  final ValueNotifier<Map<String, dynamic>> rawAlertsNotifier =
      ValueNotifier<Map<String, dynamic>>({});
  final ValueNotifier<Map<String, dynamic>> feedStatusNotifier =
      ValueNotifier<Map<String, dynamic>>({});
  final ValueNotifier<CatalogGuideStore> feedCatalogNotifier =
      ValueNotifier<CatalogGuideStore>(CatalogGuideStore.fallback());
  final ValueNotifier<QuietHoursConfig> quietHoursNotifier =
      ValueNotifier<QuietHoursConfig>(const QuietHoursConfig());
  final ValueNotifier<String> timeZoneNotifier =
      ValueNotifier<String>(defaultQuietHoursTimeZone);
  final ValueNotifier<AllClearConfig> allClearNotifier =
      ValueNotifier<AllClearConfig>(const AllClearConfig());
  final ValueNotifier<bool> displayRollupNotifier = ValueNotifier<bool>(true);
  final ValueNotifier<String?> snoozeUntilIsoNotifier =
      ValueNotifier<String?>(null);
  final ValueNotifier<UserContactsSettings> contactsNotifier =
      ValueNotifier<UserContactsSettings>(const UserContactsSettings());
  final ValueNotifier<Map<String, dynamic>> adminFeedsNotifier =
      ValueNotifier<Map<String, dynamic>>({});
  final ValueNotifier<Map<String, dynamic>> adminDispatchersNotifier =
      ValueNotifier<Map<String, dynamic>>({});
  final ValueNotifier<bool> loadingNotifier = ValueNotifier<bool>(false);
  final ValueNotifier<SettingsSyncState> syncStateNotifier =
      ValueNotifier<SettingsSyncState>(SettingsSyncState.synced);
  final ValueNotifier<DateTime?> lastSyncedAtNotifier =
      ValueNotifier<DateTime?>(null);
  final ValueNotifier<int> pendingPatchCountNotifier = ValueNotifier<int>(0);

  bool _cacheLoaded = false;
  Map<String, dynamic> _pendingAlertsPatch = {};

  bool get hasPendingAlertPatches => _pendingAlertsPatch.isNotEmpty;

  /// True once `/api/me/alerts` settings have been loaded or saved into memory.
  /// Used for fail-open local quiet-hours and feed gating so unloaded defaults never suppress alerts.
  bool get hasLoadedAlertSettings => rawAlertsNotifier.value.isNotEmpty;

  /// Normalizes a raw `sourceFeed` string to a canonical feed ID for gating.
  /// Returns `null` when the source is missing, unknown, or `'fcm'` (fail-open).
  static String? normalizeFeedId(String? rawSourceFeed) {
    final normalized = (rawSourceFeed ?? '').trim().toLowerCase();
    if (normalized.isEmpty || normalized == 'fcm') return null;
    if (normalized == 'wpc_ero') return 'wpc';
    if (normalized.startsWith('nws_')) return 'nws';
    if (_knownFeedIds.contains(normalized)) return normalized;
    return null;
  }

  /// Returns whether a feed is enabled in the user's alert settings.
  /// Fails open (`true`) when the feed key is absent.
  bool isFeedEnabledForUser(String feedId) {
    final feeds = rawAlertsNotifier.value['feeds'];
    if (feeds is Map) {
      final entry = feeds[feedId];
      if (entry is Map) {
        return entry['enabled'] != false;
      }
    }
    return true;
  }

  /// Returns whether an administrator has disabled [feedId] globally in `feedStatus`.
  bool isFeedDisabledByAdmin(String feedId) {
    final entry = feedStatusNotifier.value[feedId];
    if (entry is Map) {
      return entry['enabled'] == false;
    }
    return false;
  }

  /// Reloads saved alert settings from SharedPreferences (used by background push handlers
  /// to observe feed toggles made in the main app isolate). Returns `false` when storage
  /// cannot be read or contains invalid JSON so callers fail open.
  Future<bool> reloadAlertsFromStorage({bool fromBackground = false}) async {
    try {
      final prefs = sharedPreferencesLoaderOverride != null
          ? await sharedPreferencesLoaderOverride!()
          : await SharedPreferences.getInstance();
      await prefs.reload();
      final aRaw = prefs.getString(prefAlertsKey);
      if (aRaw == null || aRaw.isEmpty) {
        return !fromBackground && hasLoadedAlertSettings;
      }
      final decoded = jsonDecode(aRaw);
      if (decoded is Map) {
        _applyAlertsMap(Map<String, dynamic>.from(decoded));
        _cacheLoaded = true;
        return true;
      }
      return false;
    } catch (_) {
      return false;
    }
  }

  /// Preserved `snooze.criticalBypass` flag (defaults to `true` when unset).
  bool get snoozeCriticalBypass {
    final snooze = rawAlertsNotifier.value['snooze'];
    if (snooze is Map && snooze.containsKey('criticalBypass')) {
      return snooze['criticalBypass'] != false;
    }
    return true;
  }

  Map<String, dynamic> get pendingAlertsPatchSnapshot =>
      Map<String, dynamic>.from(_deepCloneMap(_pendingAlertsPatch));

  static Map<String, dynamic> _deepCloneMap(Map<String, dynamic> source) {
    final out = <String, dynamic>{};
    source.forEach((key, value) {
      if (value is Map) {
        out[key] = _deepCloneMap(Map<String, dynamic>.from(value));
      } else if (value is List) {
        out[key] = List<dynamic>.from(value);
      } else {
        out[key] = value;
      }
    });
    return out;
  }

  /// Deep-merges a sparse alerts patch into a target map.
  /// `eventOverrides` is replaced wholesale so removals propagate cleanly.
  static Map<String, dynamic> _deepMergeAlertsPatch(
    Map<String, dynamic> base,
    Map<String, dynamic> patch,
  ) {
    final result = _deepCloneMap(base);
    patch.forEach((key, value) {
      if (key == 'eventOverrides' && value is Map) {
        result[key] = _deepCloneMap(Map<String, dynamic>.from(value));
      } else if (value is Map && result[key] is Map) {
        result[key] = _deepMergeAlertsPatch(
          Map<String, dynamic>.from(result[key] as Map),
          Map<String, dynamic>.from(value),
        );
      } else if (value is Map) {
        result[key] = _deepCloneMap(Map<String, dynamic>.from(value));
      } else if (value is List) {
        result[key] = List<dynamic>.from(value);
      } else {
        result[key] = value;
      }
    });
    return result;
  }

  Future<void> ensureCacheLoaded() async {
    if (_cacheLoaded) return;
    _cacheLoaded = true;
    try {
      final prefs = await SharedPreferences.getInstance();
      final aRaw = prefs.getString(prefAlertsKey);
      if (aRaw != null && aRaw.isNotEmpty) {
        final decoded = jsonDecode(aRaw);
        if (decoded is Map) _applyAlertsMap(Map<String, dynamic>.from(decoded));
      }
      final pRaw = prefs.getString(prefPendingAlertsPatchKey);
      if (pRaw != null && pRaw.isNotEmpty) {
        final decoded = jsonDecode(pRaw);
        if (decoded is Map && decoded.isNotEmpty) {
          _pendingAlertsPatch =
              _deepCloneMap(Map<String, dynamic>.from(decoded));
          pendingPatchCountNotifier.value = _pendingAlertsPatch.length;
          syncStateNotifier.value = SettingsSyncState.pendingSync;
        }
      }
      final cRaw = prefs.getString(prefContactsKey);
      if (cRaw != null && cRaw.isNotEmpty) {
        final decoded = jsonDecode(cRaw);
        if (decoded is Map) {
          final m = Map<String, dynamic>.from(decoded);
          contactsNotifier.value = UserContactsSettings.fromJson(
            m['contacts'] is Map
                ? Map<String, dynamic>.from(m['contacts'] as Map)
                : m,
            availJson: m['dispatcherAvailability'] is Map
                ? Map<String, dynamic>.from(m['dispatcherAvailability'] as Map)
                : null,
          );
        }
      }
      final catRaw = prefs.getString(_prefCatalogKey);
      if (catRaw != null && catRaw.isNotEmpty) {
        final decoded = jsonDecode(catRaw);
        if (decoded is List) {
          feedCatalogNotifier.value = CatalogGuideStore.fromJson(decoded);
        }
      }
      final fsRaw = prefs.getString(prefFeedStatusKey);
      if (fsRaw != null && fsRaw.isNotEmpty) {
        final decoded = jsonDecode(fsRaw);
        if (decoded is Map) {
          feedStatusNotifier.value = Map<String, dynamic>.from(decoded);
        }
      }
    } catch (_) {}
  }

  void _applyAlertsMap(Map<String, dynamic> alerts) {
    rawAlertsNotifier.value = alerts;
    quietHoursNotifier.value = QuietHoursConfig.fromJson(alerts['quietHours']);
    final rawTz = alerts['timeZone']?.toString().trim();
    timeZoneNotifier.value =
        (rawTz != null && rawTz.isNotEmpty) ? rawTz : defaultQuietHoursTimeZone;
    allClearNotifier.value = AllClearConfig.fromJson(alerts['allClear']);
    displayRollupNotifier.value = alerts['displayRollup'] != false;
    final snooze = alerts['snooze'];
    snoozeUntilIsoNotifier.value =
        snooze is Map ? snooze['untilIso']?.toString() : null;
  }

  Future<void> _saveAlertsCache(Map<String, dynamic> alerts) async {
    try {
      final prefs = await SharedPreferences.getInstance();
      await prefs.setString(prefAlertsKey, jsonEncode(alerts));
    } catch (_) {}
  }

  Future<void> _savePendingPatchCache() async {
    try {
      final prefs = await SharedPreferences.getInstance();
      if (_pendingAlertsPatch.isEmpty) {
        await prefs.remove(prefPendingAlertsPatchKey);
      } else {
        await prefs.setString(
            prefPendingAlertsPatchKey, jsonEncode(_pendingAlertsPatch));
      }
    } catch (_) {}
  }

  Future<void> _saveContactsCache(Map<String, dynamic> payload) async {
    try {
      final prefs = await SharedPreferences.getInstance();
      await prefs.setString(prefContactsKey, jsonEncode(payload));
    } catch (_) {}
  }

  /// Flushes any locally queued sparse alert patches to PUT /api/me/alerts.
  Future<bool> flushPendingAlertPatches() async {
    await ensureCacheLoaded();
    if (_pendingAlertsPatch.isEmpty) {
      pendingPatchCountNotifier.value = 0;
      return true;
    }

    final payloadToPush = _deepCloneMap(_pendingAlertsPatch);
    syncStateNotifier.value = SettingsSyncState.syncing;

    final res =
        await ApiService.putJson('/api/me/alerts', {'alerts': payloadToPush});
    if (res != null && res['alerts'] is Map) {
      final serverMap = Map<String, dynamic>.from(res['alerts'] as Map);
      _pendingAlertsPatch = {};
      await _savePendingPatchCache();
      pendingPatchCountNotifier.value = 0;
      _applyAlertsMap(serverMap);
      await _saveAlertsCache(serverMap);
      if (serverMap['mobileAlertProfile'] is Map) {
        final parsed = MobileAlertProfile.fromJson(
          Map<String, dynamic>.from(serverMap['mobileAlertProfile'] as Map),
        );
        await AlertProfileService.instance.applySyncedProfile(parsed);
      }
      lastSyncedAtNotifier.value = DateTime.now();
      syncStateNotifier.value = SettingsSyncState.synced;
      return true;
    }

    pendingPatchCountNotifier.value = _pendingAlertsPatch.length;
    syncStateNotifier.value = SettingsSyncState.pendingSync;
    return false;
  }

  /// Flushes pending offline alert patches first, then pulls all applicable slices from the server.
  Future<bool> syncAll({bool isAdmin = false}) async {
    await ensureCacheLoaded();
    loadingNotifier.value = true;
    syncStateNotifier.value = SettingsSyncState.syncing;
    try {
      if (_pendingAlertsPatch.isNotEmpty) {
        final flushed = await flushPendingAlertPatches();
        if (!flushed) {
          // Stay in pendingSync state without clobbering unsent local edits.
          return false;
        }
      }

      final results = await Future.wait([
        ApiService.getJson('/api/me/alerts'),
        ApiService.getJson('/api/me/contacts'),
        if (isAdmin) ApiService.getJson('/api/admin/feeds'),
        if (isAdmin) ApiService.getJson('/api/admin/dispatchers'),
      ]);

      var alertsSynced = false;
      final alertsRes = results[0];
      if (alertsRes != null && alertsRes['feedCatalog'] is List) {
        final rawCatalog = alertsRes['feedCatalog'] as List;
        feedCatalogNotifier.value = CatalogGuideStore.fromJson(rawCatalog);
        try {
          final prefs = await SharedPreferences.getInstance();
          await prefs.setString(_prefCatalogKey, jsonEncode(rawCatalog));
        } catch (_) {}
      }
      if (alertsRes != null && alertsRes['feedStatus'] is Map) {
        final statusMap =
            Map<String, dynamic>.from(alertsRes['feedStatus'] as Map);
        feedStatusNotifier.value = statusMap;
        try {
          final prefs = await SharedPreferences.getInstance();
          await prefs.setString(prefFeedStatusKey, jsonEncode(statusMap));
        } catch (_) {}
      }
      if (alertsRes != null && alertsRes['alerts'] is Map) {
        final alertsMap = Map<String, dynamic>.from(alertsRes['alerts'] as Map);
        _applyAlertsMap(alertsMap);
        await _saveAlertsCache(alertsMap);
        if (alertsMap['mobileAlertProfile'] is Map) {
          final parsed = MobileAlertProfile.fromJson(
            Map<String, dynamic>.from(alertsMap['mobileAlertProfile'] as Map),
          );
          await AlertProfileService.instance.applySyncedProfile(parsed);
        }
        alertsSynced = true;
      }

      final contactsRes = results[1];
      if (contactsRes != null) {
        final cMap = contactsRes['contacts'] is Map
            ? Map<String, dynamic>.from(contactsRes['contacts'] as Map)
            : <String, dynamic>{};
        final aMap = contactsRes['dispatcherAvailability'] is Map
            ? Map<String, dynamic>.from(
                contactsRes['dispatcherAvailability'] as Map)
            : <String, dynamic>{};
        contactsNotifier.value =
            UserContactsSettings.fromJson(cMap, availJson: aMap);
        await _saveContactsCache(contactsRes);
      }

      if (isAdmin && results.length >= 4) {
        final feedsRes = results[2];
        if (feedsRes != null && feedsRes['feeds'] is Map) {
          adminFeedsNotifier.value =
              Map<String, dynamic>.from(feedsRes['feeds'] as Map);
        }
        final dispRes = results[3];
        if (dispRes != null && dispRes['dispatchers'] is Map) {
          adminDispatchersNotifier.value =
              Map<String, dynamic>.from(dispRes['dispatchers'] as Map);
        }
      }

      if (alertsSynced) {
        lastSyncedAtNotifier.value = DateTime.now();
        syncStateNotifier.value = _pendingAlertsPatch.isEmpty
            ? SettingsSyncState.synced
            : SettingsSyncState.pendingSync;
      } else {
        syncStateNotifier.value = _pendingAlertsPatch.isNotEmpty
            ? SettingsSyncState.pendingSync
            : SettingsSyncState.synced;
      }
      return alertsSynced;
    } finally {
      loadingNotifier.value = false;
    }
  }

  /// Optimistically applies a sparse patch locally, queues it in the offline dirty-patch
  /// store, and pushes only the modified fields to PUT /api/me/alerts.
  Future<bool> saveAlertsSlice(Map<String, dynamic> patch) async {
    await ensureCacheLoaded();
    final next = _deepMergeAlertsPatch(rawAlertsNotifier.value, patch);
    _applyAlertsMap(next);
    await _saveAlertsCache(next);

    if (patch.containsKey('feeds')) {
      await NotificationService.instance
          .syncSeenAlertLevelsForProfile(AlertProfileService.instance.profile);
    }

    _pendingAlertsPatch = _deepMergeAlertsPatch(_pendingAlertsPatch, patch);
    pendingPatchCountNotifier.value = _pendingAlertsPatch.length;
    await _savePendingPatchCache();

    return await flushPendingAlertPatches();
  }

  /// Clears all local cached settings slices, pending dirty patches, and resets notifiers.
  Future<void> clearLocalCacheAndReset() async {
    _cacheLoaded = false;
    _pendingAlertsPatch = {};
    rawAlertsNotifier.value = {};
    feedStatusNotifier.value = {};
    quietHoursNotifier.value = const QuietHoursConfig();
    timeZoneNotifier.value = defaultQuietHoursTimeZone;
    allClearNotifier.value = const AllClearConfig();
    displayRollupNotifier.value = true;
    snoozeUntilIsoNotifier.value = null;
    contactsNotifier.value = const UserContactsSettings();
    adminFeedsNotifier.value = {};
    adminDispatchersNotifier.value = {};
    loadingNotifier.value = false;
    syncStateNotifier.value = SettingsSyncState.synced;
    lastSyncedAtNotifier.value = null;
    pendingPatchCountNotifier.value = 0;
    try {
      final prefs = await SharedPreferences.getInstance();
      await prefs.remove(prefAlertsKey);
      await prefs.remove(prefContactsKey);
      await prefs.remove(prefFeedStatusKey);
      await prefs.remove(prefPendingAlertsPatchKey);
    } catch (_) {}
  }

  @visibleForTesting
  void resetForTesting() {
    _cacheLoaded = false;
    _pendingAlertsPatch = {};
    sharedPreferencesLoaderOverride = null;
    rawAlertsNotifier.value = {};
    feedStatusNotifier.value = {};
    feedCatalogNotifier.value = CatalogGuideStore.fallback();
    quietHoursNotifier.value = const QuietHoursConfig();
    timeZoneNotifier.value = defaultQuietHoursTimeZone;
    allClearNotifier.value = const AllClearConfig();
    displayRollupNotifier.value = true;
    snoozeUntilIsoNotifier.value = null;
    contactsNotifier.value = const UserContactsSettings();
    adminFeedsNotifier.value = {};
    adminDispatchersNotifier.value = {};
    loadingNotifier.value = false;
    syncStateNotifier.value = SettingsSyncState.synced;
    lastSyncedAtNotifier.value = null;
    pendingPatchCountNotifier.value = 0;
  }

  Future<bool> updateQuietHours(QuietHoursConfig next) {
    return saveAlertsSlice({'quietHours': next.toJson()});
  }

  Future<bool> updateTimeZone(String timeZone) {
    final trimmed = timeZone.trim();
    if (trimmed.isEmpty) return Future.value(false);
    return saveAlertsSlice({'timeZone': trimmed});
  }

  Future<bool> updateAllClear(AllClearConfig next) {
    return saveAlertsSlice({'allClear': next.toJson()});
  }

  Future<bool> updateDisplayRollup(bool enabled) {
    return saveAlertsSlice({'displayRollup': enabled});
  }

  Future<bool> setSnoozeHours(int hours) async {
    await ensureCacheLoaded();
    final untilIso = hours > 0
        ? DateTime.now().add(Duration(hours: hours)).toUtc().toIso8601String()
        : null;
    return saveAlertsSlice({
      'snooze': {
        'untilIso': untilIso,
        'criticalBypass': snoozeCriticalBypass,
      }
    });
  }

  Future<bool> saveContacts(UserContactsSettings next) async {
    contactsNotifier.value = next;
    final res = await ApiService.putJson(
        '/api/me/contacts', {'contacts': next.toJson()});
    if (res != null) {
      final cMap = res['contacts'] is Map
          ? Map<String, dynamic>.from(res['contacts'] as Map)
          : next.toJson();
      final aMap = res['dispatcherAvailability'] is Map
          ? Map<String, dynamic>.from(res['dispatcherAvailability'] as Map)
          : null;
      contactsNotifier.value =
          UserContactsSettings.fromJson(cMap, availJson: aMap);
      await _saveContactsCache(res);
      return true;
    }
    return false;
  }

  /// Renames one of the person's devices. An empty name clears it.
  Future<bool> renameDevice(String token, String name) async {
    final res = await ApiService.renameDevice(token, name.trim());
    if (res.status != 200) return false;
    applyDeviceName(token, res.name);
    return true;
  }

  /// Shows a saved name right away, without waiting for the next sync.
  void applyDeviceName(String token, String name) {
    final now = contactsNotifier.value;
    contactsNotifier.value = now.withDevices([
      for (final d in now.devices)
        d['token'] == token ? {...d, 'name': name} : d,
    ]);
  }

  /// Drops the "Not receiving" mark once the server has accepted this phone
  /// again, without waiting for the next sync.
  void clearNotReceiving(String token) {
    final now = contactsNotifier.value;
    if (!now.devices
        .any((d) => d['token'] == token && d['notReceiving'] == true)) {
      return;
    }
    contactsNotifier.value = now.withDevices([
      for (final d in now.devices)
        d['token'] == token ? ({...d}..remove('notReceiving')) : d,
    ]);
  }

  Future<Map<String, dynamic>> testContactMethod(String method) {
    return ApiService.postJson('/api/me/contacts/$method/test', {});
  }

  Future<DryRunDecision?> runDryRunCheck({
    required String source,
    required String event,
    required String dispatchType,
    required bool quietTime,
    double? magnitude,
    int? riskLevel,
  }) async {
    final sim = DateTime.now();
    final target =
        DateTime(sim.year, sim.month, sim.day, quietTime ? 2 : 14, 0);
    final body = <String, dynamic>{
      'source': source,
      'event': event,
      'dispatchType': dispatchType,
      'simulatedPeriod': quietTime ? 'quiet' : 'day',
      'simulatedTimeIso': target.toIso8601String(),
      if (magnitude != null) 'magnitude': magnitude,
      if (riskLevel != null) 'riskLevel': riskLevel,
    };
    final res = await ApiService.postJson('/api/me/alerts/check', body);
    if (res['decision'] is Map || res.containsKey('willNotify')) {
      return DryRunDecision.fromJson(res);
    }
    return null;
  }

  Future<bool> saveAdminFeeds(Map<String, dynamic> payload) async {
    final res = await ApiService.putJson('/api/admin/feeds', payload);
    if (res != null && res['feeds'] is Map) {
      adminFeedsNotifier.value = Map<String, dynamic>.from(res['feeds'] as Map);
      return true;
    }
    return false;
  }

  Future<Map<String, dynamic>> testAdminFeed(String feedId) {
    return ApiService.postJson('/api/admin/feeds/$feedId/test', {});
  }

  Future<bool> saveAdminDispatchers(Map<String, dynamic> payload) async {
    final res = await ApiService.putJson('/api/admin/dispatchers', payload);
    if (res != null && res['dispatchers'] is Map) {
      adminDispatchersNotifier.value =
          Map<String, dynamic>.from(res['dispatchers'] as Map);
      return true;
    }
    return false;
  }

  Future<Map<String, dynamic>> testAdminDispatcher(String id) {
    return ApiService.postJson('/api/admin/dispatchers/$id/test', {});
  }
}
