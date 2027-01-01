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
import 'map_layers/flight_source.dart';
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
  static const String prefPendingContactsPatchKey =
      's4_pending_contacts_patch_v1';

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
  Future<void>? _cacheLoad;

  /// Goes up on sign-out, so a reply for the previous account is ignored.
  int _generation = 0;

  /// Go up with each local edit, so a refresh that started earlier can't put
  /// the old value back.
  int _alertsEdits = 0;
  int _contactsEdits = 0;

  /// The send in progress for each part. Edits made meanwhile join it.
  Future<bool>? _alertsFlush;
  Future<bool>? _contactsFlush;
  Map<String, dynamic> _pendingAlertsPatch = {};
  Map<String, dynamic> _pendingContactsPatch = {};

  bool get hasPendingAlertPatches => _pendingAlertsPatch.isNotEmpty;
  bool get hasPendingContactPatches => _pendingContactsPatch.isNotEmpty;
  bool get hasPendingPatches =>
      _pendingAlertsPatch.isNotEmpty || _pendingContactsPatch.isNotEmpty;

  int get _totalPendingPatchCount =>
      _pendingAlertsPatch.length + _pendingContactsPatch.length;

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

  Map<String, dynamic> get pendingContactsPatchSnapshot =>
      Map<String, dynamic>.from(_deepCloneMap(_pendingContactsPatch));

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

  /// Applies an RFC 7396 JSON Merge Patch to a concrete state map.
  /// Merges nested maps (including `eventOverrides`) per key, deletes keys when
  /// the patch value is `null`, and replaces lists whole.
  static Map<String, dynamic> _applyJsonMergePatch(
    Map<String, dynamic> base,
    Map<String, dynamic> patch,
  ) {
    final result = _deepCloneMap(base);
    patch.forEach((key, value) {
      if (value == null) {
        result.remove(key);
      } else if (value is Map && result[key] is Map) {
        result[key] = _applyJsonMergePatch(
          Map<String, dynamic>.from(result[key] as Map),
          Map<String, dynamic>.from(value),
        );
      } else if (value is Map) {
        result[key] = _applyJsonMergePatch(
          <String, dynamic>{},
          Map<String, dynamic>.from(value),
        );
      } else if (value is List) {
        result[key] = List<dynamic>.from(value);
      } else {
        result[key] = value;
      }
    });
    return result;
  }

  /// Merges an incoming sparse patch into a queued offline patch map.
  /// Merges nested maps (including `eventOverrides`) per key and PRESERVES
  /// explicit `null` tombstones so removals survive SharedPreferences persistence
  /// until flushed via PATCH (or GET-merge-PUT fallback).
  static Map<String, dynamic> _mergePendingPatch(
    Map<String, dynamic> existing,
    Map<String, dynamic> incoming,
  ) {
    final result = _deepCloneMap(existing);
    incoming.forEach((key, value) {
      if (value is Map && result[key] is Map) {
        result[key] = _mergePendingPatch(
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

  /// The JSON Merge Patch that turns [base] into [next]: changed values, plus
  /// `null` for each key that [next] no longer has.
  static Map<String, dynamic> sparseDiff(
    Map<String, dynamic> base,
    Map<String, dynamic> next,
  ) {
    final diff = <String, dynamic>{
      for (final key in base.keys)
        if (!next.containsKey(key)) key: null,
    };
    next.forEach((key, value) {
      final before = base[key];
      if (value is Map && before is Map) {
        final nested = sparseDiff(Map<String, dynamic>.from(before),
            Map<String, dynamic>.from(value));
        if (nested.isNotEmpty) diff[key] = nested;
      } else if (!base.containsKey(key) ||
          jsonEncode(before) != jsonEncode(value)) {
        diff[key] = value;
      }
    });
    return diff;
  }

  /// What is still unsent in [pending] once the server has accepted [sent].
  /// A value changed again while it was being sent stays queued.
  static Map<String, dynamic> _withoutSent(
    Map<String, dynamic> pending,
    Map<String, dynamic> sent,
  ) {
    final left = <String, dynamic>{};
    pending.forEach((key, value) {
      if (!sent.containsKey(key)) {
        left[key] = value;
        return;
      }
      final sentValue = sent[key];
      if (value is Map && sentValue is Map) {
        final nested = _withoutSent(Map<String, dynamic>.from(value),
            Map<String, dynamic>.from(sentValue));
        if (nested.isNotEmpty) left[key] = nested;
      } else if (jsonEncode(value) != jsonEncode(sentValue)) {
        left[key] = value;
      }
    });
    return left;
  }

  void _showSettled() {
    pendingPatchCountNotifier.value = _totalPendingPatchCount;
    syncStateNotifier.value = hasPendingPatches
        ? SettingsSyncState.pendingSync
        : SettingsSyncState.synced;
  }

  static bool _isPatchRefusedStatus(int statusCode) =>
      statusCode == 404 || statusCode == 405 || statusCode == 501;

  /// Sends a sparse PATCH request, falling back to GET -> applyJsonMergePatch -> PUT
  /// if an older server refuses PATCH (HTTP 404/405/501).
  Future<Map<String, dynamic>?> _patchOrFallbackPut({
    required String endpoint,
    required String wrapKey,
    required Map<String, dynamic> patch,
    List<String> omitPutKeys = const [],
  }) async {
    final patchRes = await ApiService.patchJsonWithStatus(
      endpoint,
      {wrapKey: patch},
    );
    if (patchRes.body != null &&
        patchRes.statusCode >= 200 &&
        patchRes.statusCode < 300) {
      return patchRes.body;
    }
    if (!_isPatchRefusedStatus(patchRes.statusCode)) {
      return null;
    }

    final fresh = await ApiService.getJson(endpoint);
    if (fresh == null) return null;
    final freshSlice = fresh[wrapKey] is Map
        ? Map<String, dynamic>.from(fresh[wrapKey] as Map)
        : <String, dynamic>{};
    final merged = _applyJsonMergePatch(freshSlice, patch);
    for (final omit in omitPutKeys) {
      merged.remove(omit);
    }
    return await ApiService.putJson(endpoint, {wrapKey: merged});
  }

  static Map<String, dynamic> _computeContactsSparseDiff(
    UserContactsSettings prev,
    UserContactsSettings next,
  ) {
    final prevJson = prev.toJson();
    final nextJson = next.toJson();
    final diff = <String, dynamic>{};
    for (final method in const ['email', 'telegram', 'whatsapp', 'signal']) {
      final p = prevJson[method] is Map
          ? Map<String, dynamic>.from(prevJson[method] as Map)
          : <String, dynamic>{};
      final n = nextJson[method] is Map
          ? Map<String, dynamic>.from(nextJson[method] as Map)
          : <String, dynamic>{};
      final methodDiff = <String, dynamic>{};
      if (p['enabled'] != n['enabled']) {
        methodDiff['enabled'] = n['enabled'];
      }
      if (p['destination'] != n['destination']) {
        methodDiff['destination'] = n['destination'];
      }
      if (jsonEncode(p['levels']) != jsonEncode(n['levels'])) {
        methodDiff['levels'] =
            n['levels'] is List ? List<dynamic>.from(n['levels'] as List) : [];
      }
      if (methodDiff.isNotEmpty) {
        diff[method] = methodDiff;
      }
    }
    return diff;
  }

  Future<void> ensureCacheLoaded() {
    if (_cacheLoaded) return _cacheLoad ?? Future<void>.value();
    _cacheLoaded = true;
    return _cacheLoad = _loadCache();
  }

  Future<void> _loadCache() async {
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
        }
      }
      final pcRaw = prefs.getString(prefPendingContactsPatchKey);
      if (pcRaw != null && pcRaw.isNotEmpty) {
        final decoded = jsonDecode(pcRaw);
        if (decoded is Map && decoded.isNotEmpty) {
          _pendingContactsPatch =
              _deepCloneMap(Map<String, dynamic>.from(decoded));
        }
      }
      if (hasPendingPatches) {
        pendingPatchCountNotifier.value = _totalPendingPatchCount;
        syncStateNotifier.value = SettingsSyncState.pendingSync;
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

  Future<void> _savePendingContactsPatchCache() async {
    try {
      final prefs = await SharedPreferences.getInstance();
      if (_pendingContactsPatch.isEmpty) {
        await prefs.remove(prefPendingContactsPatchKey);
      } else {
        await prefs.setString(
            prefPendingContactsPatchKey, jsonEncode(_pendingContactsPatch));
      }
    } catch (_) {}
  }

  Future<void> _saveContactsCache(Map<String, dynamic> payload) async {
    try {
      final prefs = await SharedPreferences.getInstance();
      await prefs.setString(prefContactsKey, jsonEncode(payload));
    } catch (_) {}
  }

  Map<String, dynamic> _serializeContactsForCache(UserContactsSettings c) {
    return {
      'contacts': {
        ...c.toJson(),
        'devices': c.devices,
      },
      'dispatcherAvailability': {
        for (final entry in c.availability.entries)
          entry.key: {
            'enabled': entry.value.enabled,
            'configured': entry.value.configured,
          },
      },
    };
  }

  /// Flushes any locally queued sparse alert patches to PATCH /api/me/alerts
  /// (falling back to GET-merge-PUT if an older server refuses PATCH).
  /// One send runs at a time, and it also sends edits made while it waits.
  Future<bool> flushPendingAlertPatches() async {
    await ensureCacheLoaded();
    if (_pendingAlertsPatch.isEmpty) {
      pendingPatchCountNotifier.value = _totalPendingPatchCount;
      return true;
    }
    return _alertsFlush ??= _sendPendingAlerts(_generation);
  }

  Future<bool> _sendPendingAlerts(int generation) async {
    try {
      while (_pendingAlertsPatch.isNotEmpty) {
        final sent = _deepCloneMap(_pendingAlertsPatch);
        syncStateNotifier.value = SettingsSyncState.syncing;
        final res = await _patchOrFallbackPut(
          endpoint: '/api/me/alerts',
          wrapKey: 'alerts',
          patch: sent,
        );
        if (generation != _generation) return false;
        if (res == null || res['alerts'] is! Map) {
          _showSettled();
          return false;
        }
        _pendingAlertsPatch = _withoutSent(_pendingAlertsPatch, sent);
        final shown = _applyJsonMergePatch(
          Map<String, dynamic>.from(res['alerts'] as Map),
          _pendingAlertsPatch,
        );
        _applyAlertsMap(shown);
        await _savePendingPatchCache();
        await _saveAlertsCache(shown);
        if (generation != _generation) return false;
        if (shown['mobileAlertProfile'] is Map) {
          await AlertProfileService.instance.applySyncedProfile(
            MobileAlertProfile.fromJson(
              Map<String, dynamic>.from(shown['mobileAlertProfile'] as Map),
            ),
          );
        }
        if (generation != _generation) return false;
        lastSyncedAtNotifier.value = DateTime.now();
      }
      _showSettled();
      return true;
    } finally {
      if (generation == _generation) _alertsFlush = null;
    }
  }

  /// Flushes any locally queued sparse contact patches to PATCH /api/me/contacts
  /// (falling back to GET-merge-PUT if an older server refuses PATCH).
  /// One send runs at a time, and it also sends edits made while it waits.
  Future<bool> flushPendingContactPatches() async {
    await ensureCacheLoaded();
    if (_pendingContactsPatch.isEmpty) {
      pendingPatchCountNotifier.value = _totalPendingPatchCount;
      return true;
    }
    return _contactsFlush ??= _sendPendingContacts(_generation);
  }

  Future<bool> _sendPendingContacts(int generation) async {
    try {
      while (_pendingContactsPatch.isNotEmpty) {
        final sent = _deepCloneMap(_pendingContactsPatch);
        syncStateNotifier.value = SettingsSyncState.syncing;
        final res = await _patchOrFallbackPut(
          endpoint: '/api/me/contacts',
          wrapKey: 'contacts',
          patch: sent,
          omitPutKeys: const ['devices'],
        );
        if (generation != _generation) return false;
        if (res == null) {
          _showSettled();
          return false;
        }
        _pendingContactsPatch = _withoutSent(_pendingContactsPatch, sent);
        final now = _serializeContactsForCache(contactsNotifier.value);
        final shown = {
          'contacts': _applyJsonMergePatch(
            Map<String, dynamic>.from((res['contacts'] is Map
                ? res['contacts']
                : now['contacts']) as Map),
            _pendingContactsPatch,
          ),
          'dispatcherAvailability': res['dispatcherAvailability'] is Map
              ? res['dispatcherAvailability']
              : now['dispatcherAvailability'],
        };
        contactsNotifier.value = UserContactsSettings.fromJson(
          shown['contacts'] as Map<String, dynamic>,
          availJson:
              Map<String, dynamic>.from(shown['dispatcherAvailability'] as Map),
        );
        await _savePendingContactsPatchCache();
        await _saveContactsCache(shown);
        if (generation != _generation) return false;
        lastSyncedAtNotifier.value = DateTime.now();
      }
      _showSettled();
      return true;
    } finally {
      if (generation == _generation) _contactsFlush = null;
    }
  }

  /// Flushes pending offline alert & contact patches independently, then pulls
  /// each clean slice from the server without aborting unrelated slices.
  Future<bool> syncAll({bool isAdmin = false}) async {
    await ensureCacheLoaded();
    loadingNotifier.value = true;
    syncStateNotifier.value = SettingsSyncState.syncing;
    try {
      if (_pendingAlertsPatch.isNotEmpty) {
        await flushPendingAlertPatches();
      }
      if (_pendingContactsPatch.isNotEmpty) {
        await flushPendingContactPatches();
      }

      final fetchAlerts = _pendingAlertsPatch.isEmpty;
      final fetchContacts = _pendingContactsPatch.isEmpty;
      final generation = _generation;
      final alertsEdits = _alertsEdits;
      final contactsEdits = _contactsEdits;

      final results = await Future.wait([
        fetchAlerts
            ? ApiService.getJson('/api/me/alerts')
            : Future<Map<String, dynamic>?>.value(null),
        fetchContacts
            ? ApiService.getJson('/api/me/contacts')
            : Future<Map<String, dynamic>?>.value(null),
        if (isAdmin) ApiService.getJson('/api/admin/feeds'),
        if (isAdmin) ApiService.getJson('/api/admin/dispatchers'),
      ]);

      if (generation != _generation) return false;

      var alertsSynced = false;
      final alertsRes = results[0];
      if (fetchAlerts && alertsRes != null) {
        if (alertsRes['feedCatalog'] is List) {
          final rawCatalog = alertsRes['feedCatalog'] as List;
          feedCatalogNotifier.value = CatalogGuideStore.fromJson(rawCatalog);
          try {
            final prefs = await SharedPreferences.getInstance();
            await prefs.setString(_prefCatalogKey, jsonEncode(rawCatalog));
          } catch (_) {}
        }
        if (alertsRes['feedStatus'] is Map) {
          final statusMap =
              Map<String, dynamic>.from(alertsRes['feedStatus'] as Map);
          feedStatusNotifier.value = statusMap;
          try {
            final prefs = await SharedPreferences.getInstance();
            await prefs.setString(prefFeedStatusKey, jsonEncode(statusMap));
          } catch (_) {}
        }
        if (alertsRes['alerts'] is Map && alertsEdits != _alertsEdits) {
          // Edited since this refresh began: saving the edit shows the result.
          alertsSynced = true;
        } else if (alertsRes['alerts'] is Map) {
          final alertsMap =
              Map<String, dynamic>.from(alertsRes['alerts'] as Map);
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
      }

      final contactsRes = results[1];
      if (fetchContacts &&
          contactsRes != null &&
          contactsEdits == _contactsEdits) {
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

      pendingPatchCountNotifier.value = _totalPendingPatchCount;
      if (hasPendingPatches) {
        syncStateNotifier.value = SettingsSyncState.pendingSync;
      } else {
        if (alertsSynced) {
          lastSyncedAtNotifier.value = DateTime.now();
        }
        syncStateNotifier.value = SettingsSyncState.synced;
      }
      return alertsSynced && !hasPendingPatches;
    } finally {
      loadingNotifier.value = false;
    }
  }

  /// Optimistically applies a sparse patch locally, queues it in the offline dirty-patch
  /// store (preserving null tombstones), and pushes only the modified fields to PATCH /api/me/alerts.
  Future<bool> saveAlertsSlice(Map<String, dynamic> patch) async {
    await ensureCacheLoaded();
    // Queued before anything else waits, so a reply arriving now keeps it.
    _alertsEdits++;
    _pendingAlertsPatch = _mergePendingPatch(_pendingAlertsPatch, patch);
    pendingPatchCountNotifier.value = _totalPendingPatchCount;
    final next = _applyJsonMergePatch(rawAlertsNotifier.value, patch);
    _applyAlertsMap(next);
    await _savePendingPatchCache();
    await _saveAlertsCache(next);

    if (patch.containsKey('feeds')) {
      await NotificationService.instance
          .syncSeenAlertLevelsForProfile(AlertProfileService.instance.profile);
    }

    return await flushPendingAlertPatches();
  }

  /// Clears all local cached settings slices, pending dirty patches, and resets notifiers.
  Future<void> clearLocalCacheAndReset() async {
    _cacheLoaded = false;
    _cacheLoad = null;
    _generation++;
    _alertsFlush = null;
    _contactsFlush = null;
    _pendingAlertsPatch = {};
    _pendingContactsPatch = {};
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
      await prefs.remove(prefPendingContactsPatchKey);
    } catch (_) {}
  }

  @visibleForTesting
  void resetForTesting() {
    _cacheLoaded = false;
    _cacheLoad = null;
    _generation++;
    _alertsFlush = null;
    _contactsFlush = null;
    _pendingAlertsPatch = {};
    _pendingContactsPatch = {};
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
    await ensureCacheLoaded();
    final diff = _computeContactsSparseDiff(contactsNotifier.value, next);
    if (diff.isEmpty) {
      // Nothing new, but an earlier change may still be waiting.
      return flushPendingContactPatches();
    }
    _contactsEdits++;
    contactsNotifier.value = next;
    _pendingContactsPatch = _mergePendingPatch(_pendingContactsPatch, diff);
    pendingPatchCountNotifier.value = _totalPendingPatchCount;
    await _savePendingContactsPatchCache();
    await _saveContactsCache(_serializeContactsForCache(next));

    return await flushPendingContactPatches();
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

  Future<Map<String, dynamic>> testFlights() =>
      ApiService.postJson('/api/admin/flights/test', {});

  /// How many of its free flight requests the server has used.
  Future<FlightUsage?> flightUsage() async {
    final reply = await ApiService.getJson('/api/map/settings');
    final flights = reply?['flights'];
    return flights is Map ? FlightUsage.fromJson(flights['usage']) : null;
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
