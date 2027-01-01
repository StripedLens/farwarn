// client/lib/services/api_service.dart
// Backend API communication service with offline-first caching fallback.

import 'dart:async';
import 'dart:convert';
import 'dart:io';
import 'package:flutter/foundation.dart';
import 'package:http/http.dart' as http;
import 'package:shared_preferences/shared_preferences.dart';

import '../models/catalog.dart';
import '../models/alert.dart';
import '../models/alert_fetch_result.dart';
import '../models/notification_history.dart';
import '../models/tropical_system.dart';
import 'auth_service.dart';
import 'database_service.dart';
import 'json_compute_workers.dart';
import 'notification_service.dart';
import 'secure_token_storage.dart';

export '../models/alert_fetch_result.dart';
export '../models/notification_history.dart';

class GeocodeLookupResult {
  final bool success;
  final double? lat;
  final double? lon;
  final String? matchedAddress;
  final String? errorMessage;
  final int? statusCode;

  const GeocodeLookupResult({
    required this.success,
    this.lat,
    this.lon,
    this.matchedAddress,
    this.errorMessage,
    this.statusCode,
  });
}

class ZoneResolutionResult {
  final String? wfo;
  final String? county;
  final String? countyFips;
  final String? zoneUgc;
  final String? fireZone;
  final String? radarStation;

  const ZoneResolutionResult({
    this.wfo,
    this.county,
    this.countyFips,
    this.zoneUgc,
    this.fireZone,
    this.radarStation,
  });

  factory ZoneResolutionResult.fromJson(Map<String, dynamic> json) {
    String? clean(dynamic value) {
      final s = value?.toString().trim();
      return (s == null || s.isEmpty) ? null : s;
    }

    return ZoneResolutionResult(
      wfo: clean(json['wfo']),
      county: clean(json['countyName']) ?? clean(json['county']),
      countyFips: clean(json['countyFips']),
      zoneUgc: clean(json['zoneUgc']) ?? clean(json['zone']),
      fireZone: clean(json['fireZone']) ?? clean(json['fire']),
      radarStation: clean(json['radarStation']) ?? clean(json['radar']),
    );
  }
}

class FacilityWriteResult {
  final bool success;
  final int? statusCode;
  final String? errorMessage;
  final bool isForbidden;
  final bool isAuthError;

  const FacilityWriteResult({
    required this.success,
    this.statusCode,
    this.errorMessage,
    this.isForbidden = false,
    this.isAuthError = false,
  });
}

class ServerVerifyResult {
  final bool ok;
  final String normalizedUrl;
  final String host;
  final bool googleAuthEnabled;
  final String message;

  const ServerVerifyResult({
    required this.ok,
    required this.normalizedUrl,
    required this.host,
    this.googleAuthEnabled = false,
    this.message = '',
  });
}

/// What the server said about this phone's push token. [refused] means it was
/// saved, but Google had refused it, so the phone needs a new one.
enum PushRegistration { saved, refused, unauthenticated, forbidden, failed }

class ApiService {
  static const String defaultApiUrl = String.fromEnvironment(
    'DEFAULT_API_URL',
    defaultValue: 'https://alerts.example.org',
  );
  static const String prefUrlKey = 'pref_api_base_url';
  static const String prefTokenKey = 'pref_auth_token';

  /// Incremented whenever catalog sync completes so all tabs reload facilities/alerts immediately.
  static final ValueNotifier<int> catalogRevision = ValueNotifier<int>(0);

  /// The server didn't accept the saved sign-in, even after renewing it.
  static final ValueNotifier<bool> signInRefused = ValueNotifier<bool>(false);

  /// Locations refresh by themselves at most this often.
  static const Duration catalogRefreshInterval = Duration(minutes: 15);
  static Future<bool>? _catalogRefresh;

  static http.Client? _sharedHttpClient;
  static String? _alertsEtag;
  static String? _alertsEtagBaseUrl;
  static List<HazardAlert>? _lastLiveAlerts;
  static FeedStatusSnapshot? _lastLiveFeedStatus;
  static List<TropicalSystem> _lastLiveTropical = const [];

  static http.Client _getSharedHttpClient() {
    return _sharedHttpClient ??= http.Client();
  }

  @visibleForTesting
  static http.Client get sharedHttpClientForTesting => _getSharedHttpClient();

  static String? _readHeaderCaseInsensitive(
      Map<String, String> headers, String name) {
    final lower = name.toLowerCase();
    for (final entry in headers.entries) {
      if (entry.key.toLowerCase() == lower) {
        final value = entry.value.trim();
        if (value.isNotEmpty) return value;
      }
    }
    return null;
  }

  /// Clears cached alert ETag and in-memory alert snapshot.
  static void clearAlertsCache() {
    _alertsEtag = null;
    _alertsEtagBaseUrl = null;
    _lastLiveAlerts = null;
    _lastLiveFeedStatus = null;
    _lastLiveTropical = const [];
  }

  @visibleForTesting
  static void resetAlertsCacheForTesting() {
    clearAlertsCache();
    _sharedHttpClient?.close();
    _sharedHttpClient = null;
  }

  @visibleForTesting
  static Future<AlertFetchResult> Function()? fetchAlertsOverride;

  @visibleForTesting
  static Future<Map<String, dynamic>?> Function(String path)? getJsonOverride;

  @visibleForTesting
  static Future<Map<String, dynamic>?> Function(
      String path, Map<String, dynamic> body)? putJsonOverride;

  @visibleForTesting
  static Future<({int statusCode, Map<String, dynamic>? body})> Function(
      String path, Map<String, dynamic> body)? patchJsonOverride;

  @visibleForTesting
  static Future<Map<String, dynamic>> Function(
      String path, Map<String, dynamic> body)? postJsonOverride;

  @visibleForTesting
  static Future<bool> Function(String token)? unregisterDevicePushTokenOverride;

  /// True when a test has installed a custom GET JSON handler.
  static bool get hasGetJsonOverride => getJsonOverride != null;

  @visibleForTesting
  static Future<bool> Function()? syncCatalogOverride;

  @visibleForTesting
  static Future<GeocodeLookupResult> Function({
    required String address,
    String city,
    String state,
    String zip,
  })? geocodeAddressOverride;

  @visibleForTesting
  static Future<ZoneResolutionResult?> Function({
    required double lat,
    required double lon,
  })? resolveZonesOverride;

  @visibleForTesting
  static Future<FacilityWriteResult> Function(Map<String, dynamic> payload)?
      upsertFacilityOverride;

  @visibleForTesting
  static Future<FacilityWriteResult> Function(String facilityId)?
      deleteFacilityOverride;

  static Future<NotificationHistoryFetchResult> Function({
    String? status,
    String? channel,
    String? locationId,
    String? type,
    String? since,
    int limit,
    String? cursor,
  })? fetchNotificationHistoryOverride;

  static const String invalidUrlMessage =
      'Enter a valid https:// server URL (http:// is allowed only for localhost, 127.0.0.1, or ::1).';

  static bool _isLoopbackHost(String host) {
    final normalized = host.trim().toLowerCase();
    return normalized == 'localhost' ||
        normalized == '127.0.0.1' ||
        normalized == '::1';
  }

  /// Validates a server base URL. Returns an actionable error message, or null when valid.
  static String? validateBaseUrl(String rawUrl, {bool allowEmpty = true}) {
    final trimmed = rawUrl.trim();
    if (trimmed.isEmpty) {
      return allowEmpty ? null : invalidUrlMessage;
    }
    if (trimmed.contains(RegExp(r'\s'))) {
      return invalidUrlMessage;
    }
    final uri = Uri.tryParse(trimmed);
    if (uri == null ||
        !uri.hasScheme ||
        (uri.scheme != 'http' && uri.scheme != 'https') ||
        !uri.hasAuthority ||
        uri.host.trim().isEmpty) {
      return invalidUrlMessage;
    }
    if (uri.scheme == 'http' && !_isLoopbackHost(uri.host)) {
      return invalidUrlMessage;
    }
    return null;
  }

  /// Trims whitespace and strips trailing slashes from a server base URL.
  static String normalizeBaseUrl(String rawUrl) {
    return rawUrl.trim().replaceAll(RegExp(r'/+$'), '');
  }

  static Future<String> getBaseUrl() async {
    final prefs = await SharedPreferences.getInstance();
    final stored = prefs.getString(prefUrlKey)?.trim();
    if (stored == null || stored.isEmpty) {
      return defaultApiUrl;
    }
    return normalizeBaseUrl(stored);
  }

  static Future<void> setBaseUrl(String url) async {
    final prefs = await SharedPreferences.getInstance();
    final trimmed = url.trim();
    if (trimmed.isEmpty) {
      await prefs.remove(prefUrlKey);
      clearAlertsCache();
      return;
    }
    final validationError = validateBaseUrl(trimmed, allowEmpty: false);
    if (validationError != null) {
      throw FormatException(validationError);
    }
    await prefs.setString(prefUrlKey, normalizeBaseUrl(trimmed));
    clearAlertsCache();
  }

  static Future<String> getAuthToken() async {
    return await SecureTokenStorage.instance.readWithMigration(prefTokenKey) ??
        '';
  }

  /// Verifies that [rawUrl] is a valid, reachable Region Alerts server via `GET /api/auth/config`.
  static Future<ServerVerifyResult> verifyServer(String rawUrl,
      {http.Client? httpClient}) async {
    final trimmed = rawUrl.trim();
    final validationError = validateBaseUrl(trimmed, allowEmpty: false);
    if (validationError != null) {
      return ServerVerifyResult(
        ok: false,
        normalizedUrl: trimmed,
        host: '',
        message: validationError,
      );
    }

    final normalized = normalizeBaseUrl(trimmed);
    final uri = Uri.parse(normalized);
    try {
      final res = await _sendRequest(
        'GET',
        '/api/auth/config',
        client: httpClient,
        headersOverride: const {'Accept': 'application/json'},
        baseUrlOverride: normalized,
        timeout: const Duration(seconds: 10),
      );

      if (res.statusCode != 200) {
        return ServerVerifyResult(
          ok: false,
          normalizedUrl: normalized,
          host: uri.host,
          message:
              'Server responded with HTTP ${res.statusCode}. Check the URL and try again.',
        );
      }

      final decoded = jsonDecode(res.body);
      if (decoded is! Map) {
        return ServerVerifyResult(
          ok: false,
          normalizedUrl: normalized,
          host: uri.host,
          message: 'Server did not return a valid FarWarn configuration.',
        );
      }

      final fb = decoded['firebase'];
      final fbApiKey = fb is Map ? (fb['apiKey']?.toString().trim() ?? '') : '';
      return ServerVerifyResult(
        ok: true,
        normalizedUrl: normalized,
        host: uri.host,
        googleAuthEnabled: fbApiKey.isNotEmpty,
        message: 'Verified ${uri.host}',
      );
    } on TimeoutException {
      return ServerVerifyResult(
        ok: false,
        normalizedUrl: normalized,
        host: uri.host,
        message: 'Connection timed out reaching ${uri.host}.',
      );
    } on SocketException {
      return ServerVerifyResult(
        ok: false,
        normalizedUrl: normalized,
        host: uri.host,
        message:
            'Could not reach ${uri.host}. Check the server address and network.',
      );
    } catch (_) {
      return ServerVerifyResult(
        ok: false,
        normalizedUrl: normalized,
        host: uri.host,
        message: 'Could not verify server response from ${uri.host}.',
      );
    }
  }

  static Future<void> setAuthToken(String token) async {
    await SecureTokenStorage.instance.write(prefTokenKey, token);
    signInRefused.value = false;
    clearAlertsCache();
  }

  static Future<Map<String, String>> _headers() async {
    await AuthService.instance.refreshIdTokenIfNeeded();
    final token = await getAuthToken();
    final headers = {
      'Content-Type': 'application/json',
      'Accept': 'application/json',
    };
    if (token.isNotEmpty) {
      if (token.startsWith('Bearer ') || token.contains('.')) {
        headers['Authorization'] =
            token.startsWith('Bearer ') ? token : 'Bearer $token';
      } else {
        headers['X-Admin-Key'] = token;
      }
    }
    return headers;
  }

  static Future<http.Response> _sendRequest(
    String method,
    String path, {
    Map<String, String>? queryParameters,
    Object? body,
    http.Client? client,
    Future<Map<String, String>> Function()? headersBuilder,
    Map<String, String>? headersOverride,
    String? baseUrlOverride,
    required Duration timeout,
  }) async {
    final httpClient = client ?? http.Client();
    try {
      final baseUrl = baseUrlOverride ?? await getBaseUrl();
      var uri = Uri.parse('$baseUrl$path');
      if (queryParameters != null && queryParameters.isNotEmpty) {
        uri = uri.replace(queryParameters: queryParameters);
      }
      final headers = headersOverride ?? await (headersBuilder ?? _headers)();
      final encodedBody = body == null ? null : jsonEncode(body);
      final requestFuture = switch (method) {
        'GET' => httpClient.get(uri, headers: headers),
        'POST' => httpClient.post(uri, headers: headers, body: encodedBody),
        'PATCH' => httpClient.patch(uri, headers: headers, body: encodedBody),
        'PUT' => httpClient.put(uri, headers: headers, body: encodedBody),
        'DELETE' => httpClient.delete(uri, headers: headers, body: encodedBody),
        _ => throw ArgumentError.value(
            method, 'method', 'Unsupported HTTP method'),
      };
      return await requestFuture.timeout(timeout);
    } finally {
      if (client == null) httpClient.close();
    }
  }

  /// Syncs mission catalog into local SQLite
  static Future<bool> syncCatalog({
    http.Client? client,
    Future<Map<String, String>> Function()? headersBuilder,
    String? baseUrlOverride,
    Future<void> Function(
      MissionCatalog catalog, {
      List<Map<String, dynamic>>? facilityRows,
      List<Map<String, dynamic>>? groupRows,
    })? saveCatalog,
    Future<String?> Function()? renewSignIn,
    Duration timeout = const Duration(seconds: 15),
  }) async {
    if (syncCatalogOverride != null) {
      final synced = await syncCatalogOverride!();
      if (synced) {
        catalogRevision.value++;
      }
      return synced;
    }
    try {
      Future<http.Response> send() => _sendRequest(
            'GET',
            '/api/sync/catalog',
            client: client,
            headersBuilder: headersBuilder,
            baseUrlOverride: baseUrlOverride,
            timeout: timeout,
          );
      var res = await send();
      if (res.statusCode == 401) {
        final renewed = await (renewSignIn?.call() ??
            AuthService.instance.refreshIdTokenIfNeeded(force: true));
        if (renewed != null) res = await send();
      }
      signInRefused.value = res.statusCode == 401;
      if (res.statusCode == 200) {
        final prepared = await compute(parseCatalogSyncPayload, res.body);
        await (saveCatalog ?? DatabaseService.instance.saveCatalog)(
          prepared.catalog,
          facilityRows: prepared.facilityRows,
          groupRows: prepared.groupRows,
        );
        catalogRevision.value++;
        return true;
      }
      return false;
    } catch (e) {
      return false;
    }
  }

  /// Refreshes the saved locations if they are older than [catalogRefreshInterval],
  /// so changes made on the website arrive without asking. Null when not needed.
  static Future<bool?> refreshCatalogIfStale({
    DateTime? now,
    Future<String?> Function()? readLastSync,
  }) async {
    final inFlight = _catalogRefresh;
    if (inFlight != null) return inFlight;
    final saved = DateTime.tryParse(await (readLastSync?.call() ??
            DatabaseService.instance.getMetaValue('last_sync_time')) ??
        '');
    if (saved != null) {
      final age = (now ?? DateTime.now()).difference(saved);
      // A negative age means the phone's clock was changed
      if (!age.isNegative && age < catalogRefreshInterval) return null;
    }
    return _catalogRefresh ??=
        syncCatalog().whenComplete(() => _catalogRefresh = null);
  }

  /// Checks whether the client currently has an authenticated user or stored auth token.
  static Future<bool> hasValidAuthCredentials() async {
    if (AuthService.instance.currentUser != null) return true;
    try {
      final token = await getAuthToken();
      return token.isNotEmpty;
    } catch (_) {
      return false;
    }
  }

  static String? _extractErrorMessage(String body) {
    try {
      final decoded = jsonDecode(body);
      if (decoded is Map) {
        final msg = decoded['message']?.toString().trim();
        if (msg != null && msg.isNotEmpty) return msg;
      }
    } catch (_) {}
    return null;
  }

  /// Geocodes a single street address via POST /api/geocode/batch.
  static Future<GeocodeLookupResult> geocodeAddress({
    required String address,
    String city = '',
    String state = '',
    String zip = '',
    http.Client? client,
    Future<Map<String, String>> Function()? headersBuilder,
    String? baseUrlOverride,
    Duration timeout = const Duration(seconds: 15),
  }) async {
    if (geocodeAddressOverride != null) {
      return await geocodeAddressOverride!(
        address: address,
        city: city,
        state: state,
        zip: zip,
      );
    }

    try {
      final res = await _sendRequest(
        'POST',
        '/api/geocode/batch',
        body: {
          'addresses': [
            {
              'id': '1',
              'address': address.trim(),
              'city': city.trim(),
              'state': state.trim(),
              'zip': zip.trim()
            },
          ],
        },
        client: client,
        headersBuilder: headersBuilder,
        baseUrlOverride: baseUrlOverride,
        timeout: timeout,
      );
      if (res.statusCode == 200) {
        final decoded = jsonDecode(res.body);
        if (decoded is Map && decoded['matches'] is Map) {
          final matches = Map<String, dynamic>.from(decoded['matches'] as Map);
          final rawMatch = matches['1'] ??
              (matches.isNotEmpty ? matches.values.first : null);
          if (rawMatch is Map) {
            final lat = (rawMatch['lat'] as num?)?.toDouble() ??
                double.tryParse(rawMatch['lat']?.toString() ?? '');
            final lon = (rawMatch['lon'] as num?)?.toDouble() ??
                double.tryParse(rawMatch['lon']?.toString() ?? '');
            final matchedAddr = rawMatch['matchedAddress']?.toString().trim();
            if (lat != null && lon != null) {
              return GeocodeLookupResult(
                success: true,
                lat: lat,
                lon: lon,
                matchedAddress: (matchedAddr != null && matchedAddr.isNotEmpty)
                    ? matchedAddr
                    : null,
                statusCode: 200,
              );
            }
          }
        }
        return const GeocodeLookupResult(
          success: false,
          statusCode: 200,
          errorMessage:
              'No matching address found. Verify the address or enter latitude and longitude manually.',
        );
      }

      final serverMsg = _extractErrorMessage(res.body);
      if (res.statusCode == 401) {
        return GeocodeLookupResult(
          success: false,
          statusCode: 401,
          errorMessage: serverMsg ?? 'Sign in required to look up addresses.',
        );
      }
      if (res.statusCode == 403) {
        return GeocodeLookupResult(
          success: false,
          statusCode: 403,
          errorMessage:
              serverMsg ?? 'You do not have permission to look up addresses.',
        );
      }
      return GeocodeLookupResult(
        success: false,
        statusCode: res.statusCode,
        errorMessage: serverMsg ??
            'Address lookup failed (HTTP ${res.statusCode}). Enter coordinates manually.',
      );
    } on TimeoutException {
      return const GeocodeLookupResult(
        success: false,
        errorMessage:
            'Address lookup timed out. Enter latitude and longitude manually.',
      );
    } on SocketException {
      return const GeocodeLookupResult(
        success: false,
        errorMessage:
            'Network unavailable. Enter latitude and longitude manually.',
      );
    } on http.ClientException {
      return const GeocodeLookupResult(
        success: false,
        errorMessage:
            'Network error during address lookup. Enter latitude and longitude manually.',
      );
    } catch (_) {
      return const GeocodeLookupResult(
        success: false,
        errorMessage:
            'Unable to look up address. Enter latitude and longitude manually.',
      );
    }
  }

  /// Resolves NWS zone metadata via GET /api/zones/resolve?lat=...&lon=...
  static Future<ZoneResolutionResult?> resolveZones({
    required double lat,
    required double lon,
    http.Client? client,
    Future<Map<String, String>> Function()? headersBuilder,
    String? baseUrlOverride,
    Duration timeout = const Duration(seconds: 10),
  }) async {
    if (resolveZonesOverride != null) {
      return await resolveZonesOverride!(lat: lat, lon: lon);
    }

    try {
      final res = await _sendRequest(
        'GET',
        '/api/zones/resolve',
        queryParameters: {
          'lat': lat.toStringAsFixed(5),
          'lon': lon.toStringAsFixed(5)
        },
        client: client,
        headersBuilder: headersBuilder,
        baseUrlOverride: baseUrlOverride,
        timeout: timeout,
      );
      if (res.statusCode == 200) {
        final decoded = jsonDecode(res.body);
        if (decoded is Map) {
          return ZoneResolutionResult.fromJson(
              Map<String, dynamic>.from(decoded));
        }
      }
    } catch (_) {
      // Zone enrichment is best-effort; never block saving a location if NWS is unreachable.
    }
    return null;
  }

  static Future<FacilityWriteResult> _executeFacilityWrite({
    required String method,
    required String path,
    Map<String, dynamic>? body,
    required Set<int> acceptedStatusCodes,
    required String actionVerb,
    required String actionGerund,
    required String forbiddenFallbackMessage,
    http.Client? client,
    Future<Map<String, String>> Function()? headersBuilder,
    String? baseUrlOverride,
    required Duration timeout,
  }) async {
    if (client == null &&
        headersBuilder == null &&
        !await hasValidAuthCredentials()) {
      return FacilityWriteResult(
        success: false,
        statusCode: 401,
        isAuthError: true,
        errorMessage: 'Sign in required before $actionGerund locations.',
      );
    }

    try {
      final res = await _sendRequest(
        method,
        path,
        body: body,
        client: client,
        headersBuilder: headersBuilder,
        baseUrlOverride: baseUrlOverride,
        timeout: timeout,
      );

      if (acceptedStatusCodes.contains(res.statusCode)) {
        return FacilityWriteResult(success: true, statusCode: res.statusCode);
      }

      final serverMsg = _extractErrorMessage(res.body);
      if (res.statusCode == 401) {
        return FacilityWriteResult(
          success: false,
          statusCode: 401,
          isAuthError: true,
          errorMessage:
              serverMsg ?? 'Authentication required. Please sign in again.',
        );
      }
      if (res.statusCode == 403) {
        return FacilityWriteResult(
          success: false,
          statusCode: 403,
          isForbidden: true,
          errorMessage: serverMsg ?? forbiddenFallbackMessage,
        );
      }
      return FacilityWriteResult(
        success: false,
        statusCode: res.statusCode,
        errorMessage: serverMsg ??
            'Failed to $actionVerb location (HTTP ${res.statusCode}).',
      );
    } on TimeoutException {
      return FacilityWriteResult(
        success: false,
        errorMessage:
            'Request timed out while $actionGerund location. Please try again.',
      );
    } on SocketException {
      return const FacilityWriteResult(
        success: false,
        errorMessage: 'Network unavailable. Unable to reach the server.',
      );
    } on http.ClientException {
      return FacilityWriteResult(
        success: false,
        errorMessage:
            'Network error while $actionGerund location. Check your connection.',
      );
    } catch (_) {
      return FacilityWriteResult(
        success: false,
        errorMessage:
            'Unexpected error while $actionGerund location. Please try again.',
      );
    }
  }

  /// Creates or updates a facility via POST /api/facilities.
  static Future<FacilityWriteResult> upsertFacility(
    Map<String, dynamic> payload, {
    http.Client? client,
    Future<Map<String, String>> Function()? headersBuilder,
    String? baseUrlOverride,
    Duration timeout = const Duration(seconds: 15),
  }) async {
    if (upsertFacilityOverride != null) {
      return await upsertFacilityOverride!(payload);
    }
    return _executeFacilityWrite(
      method: 'POST',
      path: '/api/facilities',
      body: payload,
      acceptedStatusCodes: const {200, 201},
      actionVerb: 'save',
      actionGerund: 'saving',
      forbiddenFallbackMessage: 'You can only modify your own locations.',
      client: client,
      headersBuilder: headersBuilder,
      baseUrlOverride: baseUrlOverride,
      timeout: timeout,
    );
  }

  /// Deletes a facility by ID via DELETE /api/facilities/:id.
  static Future<FacilityWriteResult> deleteFacility(
    String facilityId, {
    http.Client? client,
    Future<Map<String, String>> Function()? headersBuilder,
    String? baseUrlOverride,
    Duration timeout = const Duration(seconds: 15),
  }) async {
    if (deleteFacilityOverride != null) {
      return await deleteFacilityOverride!(facilityId);
    }
    final encodedId = Uri.encodeComponent(facilityId.trim());
    return _executeFacilityWrite(
      method: 'DELETE',
      path: '/api/facilities/$encodedId',
      acceptedStatusCodes: const {200, 204},
      actionVerb: 'delete',
      actionGerund: 'deleting',
      forbiddenFallbackMessage: 'You can only delete your own locations.',
      client: client,
      headersBuilder: headersBuilder,
      baseUrlOverride: baseUrlOverride,
      timeout: timeout,
    );
  }

  /// Fetches active hazard alerts with typed sync metadata and explicit
  /// offline SQLite cache fallback when the live request fails.
  static Future<AlertFetchResult> fetchAlerts({
    http.Client? client,
    Future<List<HazardAlert>> Function()? loadCachedAlerts,
    Future<String?> Function(String key)? loadMetaValue,
    Future<void> Function(List<HazardAlert> alerts)? saveAlerts,
    Future<void> Function(List<HazardAlert> alerts)? notifyNewAlerts,
    Future<Map<String, String>> Function()? headersBuilder,
    String? baseUrlOverride,
    Duration timeout = const Duration(seconds: 10),
    DateTime? now,
  }) async {
    final referenceTime = now ?? DateTime.now();

    if (fetchAlertsOverride != null) {
      final result = await fetchAlertsOverride!();
      final active =
          result.alerts.where((a) => !a.isExpiredAt(referenceTime)).toList();
      if (active.length == result.alerts.length) return result;
      return AlertFetchResult(
        alerts: active,
        source: result.source,
        failureCategory: result.failureCategory,
        errorMessage: result.errorMessage,
        lastSyncedAt: result.lastSyncedAt,
        statusCode: result.statusCode,
        feedStatus: result.feedStatus,
        tropicalSystems: result.tropicalSystems,
      );
    }

    Future<AlertFetchResult> buildFallback({
      required AlertFetchFailureKind failureCategory,
      required String errorMessage,
      int? statusCode,
    }) async {
      List<HazardAlert> cachedAlerts = const [];
      DateTime? lastSyncedAt;
      try {
        final rawCached = await (loadCachedAlerts ??
            () =>
                DatabaseService.instance.getCachedAlerts(now: referenceTime))();
        cachedAlerts =
            rawCached.where((a) => !a.isExpiredAt(referenceTime)).toList();
        final rawLastFetch = await (loadMetaValue ??
            DatabaseService.instance.getMetaValue)('alerts_last_fetch');
        if (rawLastFetch != null && rawLastFetch.isNotEmpty) {
          lastSyncedAt = DateTime.tryParse(rawLastFetch);
        }
      } catch (_) {
        // If local cache cannot be read, treat alert telemetry as unavailable.
      }

      List<AlertResolution> cachedResolutions = const [];
      try {
        cachedResolutions =
            await DatabaseService.instance.getCachedRecentResolutions();
      } catch (_) {}
      final hasCache = cachedAlerts.isNotEmpty || lastSyncedAt != null;
      return AlertFetchResult(
        alerts: cachedAlerts,
        source: hasCache
            ? AlertDataSource.cachedFallback
            : AlertDataSource.unavailable,
        failureCategory: failureCategory,
        errorMessage: errorMessage,
        lastSyncedAt: lastSyncedAt,
        statusCode: statusCode,
        recentResolutions: cachedResolutions,
      );
    }

    final httpClient = client ?? _getSharedHttpClient();
    try {
      final baseUrl = baseUrlOverride ?? await getBaseUrl();
      final headers =
          Map<String, String>.from(await (headersBuilder ?? _headers)());
      if (_alertsEtag != null &&
          _alertsEtag!.isNotEmpty &&
          _alertsEtagBaseUrl == baseUrl) {
        headers['If-None-Match'] = _alertsEtag!;
      }

      final res = await _sendRequest(
        'GET',
        '/api/alerts',
        client: httpClient,
        headersOverride: headers,
        baseUrlOverride: baseUrl,
        timeout: timeout,
      );
      if (res.statusCode == 304) {
        final responseEtag = _readHeaderCaseInsensitive(res.headers, 'etag');
        if (responseEtag != null) {
          _alertsEtag = responseEtag;
          _alertsEtagBaseUrl = baseUrl;
        }

        List<HazardAlert> sourceAlerts;
        if (_lastLiveAlerts != null) {
          sourceAlerts = _lastLiveAlerts!;
        } else {
          try {
            sourceAlerts = await (loadCachedAlerts ??
                () => DatabaseService.instance
                    .getCachedAlerts(now: referenceTime))();
          } catch (_) {
            sourceAlerts = const [];
          }
        }

        final active =
            sourceAlerts.where((a) => !a.isExpiredAt(referenceTime)).toList();
        _lastLiveAlerts = List<HazardAlert>.unmodifiable(active);

        return AlertFetchResult(
          alerts: active,
          source: AlertDataSource.live,
          failureCategory: AlertFetchFailureKind.none,
          errorMessage: null,
          lastSyncedAt: referenceTime,
          statusCode: 304,
          feedStatus: _lastLiveFeedStatus,
          tropicalSystems: _lastLiveTropical,
        );
      }

      if (res.statusCode == 200) {
        final List<HazardAlert> parsed;
        List<AlertResolution> parsedResolutions = const [];
        List<TropicalSystem> parsedTropical = const [];
        FeedStatusSnapshot? parsedFeedStatus;
        try {
          final workResult = await compute(
            parseAlertsFetchPayload,
            AlertsFetchWorkRequest(
              responseBody: res.body,
              referenceTime: referenceTime,
            ),
          );
          if (workResult.hasParseError) {
            return await buildFallback(
              failureCategory: AlertFetchFailureKind.parse,
              errorMessage: workResult.parseErrorMessage!,
              statusCode: res.statusCode,
            );
          }
          parsed = workResult.alerts;
          parsedResolutions = workResult.recentResolutions;
          parsedTropical = workResult.tropicalSystems;
          parsedFeedStatus = workResult.feedStatus;
        } on FormatException {
          return await buildFallback(
            failureCategory: AlertFetchFailureKind.parse,
            errorMessage: 'Failed to parse alert data from the server.',
            statusCode: res.statusCode,
          );
        } on TypeError {
          return await buildFallback(
            failureCategory: AlertFetchFailureKind.parse,
            errorMessage: 'Failed to parse alert data from the server.',
            statusCode: res.statusCode,
          );
        }

        await (saveAlerts ?? DatabaseService.instance.saveAlerts)(parsed);
        if (saveAlerts == null) {
          try {
            await DatabaseService.instance
                .saveRecentResolutions(parsedResolutions);
          } catch (_) {}
        }
        await (notifyNewAlerts ??
            NotificationService.instance.notifyNewAlerts)(parsed);
        final responseEtag = _readHeaderCaseInsensitive(res.headers, 'etag');
        if (responseEtag != null) {
          _alertsEtag = responseEtag;
          _alertsEtagBaseUrl = baseUrl;
        } else {
          _alertsEtag = null;
          _alertsEtagBaseUrl = null;
        }
        _lastLiveAlerts = List<HazardAlert>.unmodifiable(parsed);
        _lastLiveFeedStatus = parsedFeedStatus;
        _lastLiveTropical = parsedTropical;

        String? rawLastFetch;
        try {
          rawLastFetch = await (loadMetaValue ??
              DatabaseService.instance.getMetaValue)('alerts_last_fetch');
        } catch (_) {}
        final lastSyncedAt =
            (rawLastFetch != null ? DateTime.tryParse(rawLastFetch) : null) ??
                referenceTime;

        return AlertFetchResult(
          alerts: parsed,
          source: AlertDataSource.live,
          failureCategory: AlertFetchFailureKind.none,
          errorMessage: null,
          lastSyncedAt: lastSyncedAt,
          statusCode: res.statusCode,
          feedStatus: parsedFeedStatus,
          recentResolutions: parsedResolutions,
          tropicalSystems: parsedTropical,
        );
      }

      if (res.statusCode == 401 || res.statusCode == 403) {
        return await buildFallback(
          failureCategory: AlertFetchFailureKind.auth,
          errorMessage:
              'Authentication failed (HTTP ${res.statusCode}). Update credentials in Settings.',
          statusCode: res.statusCode,
        );
      }

      return await buildFallback(
        failureCategory: AlertFetchFailureKind.server,
        errorMessage:
            'Server error (HTTP ${res.statusCode}). Unable to refresh live alerts.',
        statusCode: res.statusCode,
      );
    } on TimeoutException {
      return await buildFallback(
        failureCategory: AlertFetchFailureKind.timeout,
        errorMessage: 'Request timed out while contacting the alert server.',
      );
    } on SocketException {
      return await buildFallback(
        failureCategory: AlertFetchFailureKind.network,
        errorMessage: 'Network unavailable. Unable to reach the alert server.',
      );
    } on http.ClientException {
      return await buildFallback(
        failureCategory: AlertFetchFailureKind.network,
        errorMessage: 'Network error while contacting the alert server.',
      );
    } on FormatException {
      return await buildFallback(
        failureCategory: AlertFetchFailureKind.parse,
        errorMessage: 'Failed to parse response from the alert server.',
      );
    } catch (_) {
      return await buildFallback(
        failureCategory: AlertFetchFailureKind.network,
        errorMessage: 'Unable to sync alerts from the server.',
      );
    }
  }

  /// Registers this device's FCM token for per-user tiered push delivery
  /// [name] is the person's own name for it. [onSavedName] receives the one the
  /// server kept, as it may have been changed or cleared on the website.
  static Future<PushRegistration> registerDevicePushToken(
    String token,
    String platform,
    String deviceName, {
    String name = '',
    Map<String, String>? androidChannels,
    void Function(String name)? onSavedName,
    http.Client? client,
    Future<Map<String, String>> Function()? headersBuilder,
    String? baseUrlOverride,
  }) async {
    try {
      final res = await _sendRequest(
        'POST',
        '/api/devices/register',
        body: {
          'token': token,
          'platform': platform,
          'deviceName': deviceName,
          'name': name,
          if (androidChannels != null && androidChannels.isNotEmpty)
            'androidChannels': androidChannels,
        },
        client: client,
        headersBuilder: headersBuilder,
        baseUrlOverride: baseUrlOverride,
        timeout: const Duration(seconds: 10),
      );
      if (res.statusCode == 401) return PushRegistration.unauthenticated;
      if (res.statusCode == 403) return PushRegistration.forbidden;
      if (res.statusCode != 200) return PushRegistration.failed;
      final body = jsonDecode(res.body);
      final device = body is Map ? body['device'] : null;
      if (device is Map && device['name'] is String) {
        onSavedName?.call(device['name'] as String);
      }
      return body is Map && body['refused'] == true
          ? PushRegistration.refused
          : PushRegistration.saved;
    } catch (_) {
      return PushRegistration.failed;
    }
  }

  @visibleForTesting
  static Future<({int status, String name})> Function(
      String token, String name)? renameDeviceOverride;

  /// Changes the person's own name for one of their devices. An empty name
  /// clears it. Status 0 means the server couldn't be reached.
  static Future<({int status, String name})> renameDevice(
      String token, String name) async {
    if (renameDeviceOverride != null) return renameDeviceOverride!(token, name);
    try {
      final res = await _sendRequest(
        'PATCH',
        '/api/devices/${Uri.encodeComponent(token)}',
        body: {'name': name},
        timeout: const Duration(seconds: 10),
      );
      final body = jsonDecode(res.body);
      final device = body is Map ? body['device'] : null;
      return (
        status: res.statusCode,
        name: device is Map ? device['name']?.toString() ?? '' : '',
      );
    } catch (_) {
      return (status: 0, name: '');
    }
  }

  /// Unregisters this device's FCM token via DELETE /api/devices/:token before sign-out
  static Future<bool> unregisterDevicePushToken(String token) async {
    final trimmed = token.trim();
    if (trimmed.isEmpty) return false;
    if (unregisterDevicePushTokenOverride != null) {
      return await unregisterDevicePushTokenOverride!(trimmed);
    }
    try {
      final baseUrl = await getBaseUrl();
      final headers = await _headers();
      final encoded = Uri.encodeComponent(trimmed);
      final res = await http
          .delete(Uri.parse('$baseUrl/api/devices/$encoded'), headers: headers)
          .timeout(const Duration(seconds: 5));
      return res.statusCode >= 200 && res.statusCode < 300;
    } catch (_) {
      return false;
    }
  }

  /// Fetches persistent 7-day notification delivery and alert resolution history.
  static Future<NotificationHistoryFetchResult> fetchNotificationHistory({
    String? status,
    String? channel,
    String? locationId,
    String? type,
    String? since,
    int limit = 25,
    String? cursor,
    http.Client? client,
    Future<Map<String, String>> Function()? headersBuilder,
    String? baseUrlOverride,
    Duration timeout = const Duration(seconds: 12),
  }) async {
    if (fetchNotificationHistoryOverride != null) {
      return await fetchNotificationHistoryOverride!(
        status: status,
        channel: channel,
        locationId: locationId,
        type: type,
        since: since,
        limit: limit,
        cursor: cursor,
      );
    }

    try {
      final queryParams = <String, String>{
        'limit': limit.toString(),
      };
      if (status != null && status.isNotEmpty && status != 'all') {
        queryParams['status'] = status;
      }
      if (channel != null && channel.isNotEmpty && channel != 'all') {
        queryParams['channel'] = channel;
      }
      if (locationId != null && locationId.isNotEmpty && locationId != 'all') {
        queryParams['locationId'] = locationId;
      }
      if (type != null && type.isNotEmpty && type != 'all') {
        queryParams['type'] = type;
      }
      if (since != null && since.isNotEmpty && since != 'all') {
        queryParams['since'] = since;
      }
      if (cursor != null && cursor.isNotEmpty) {
        queryParams['cursor'] = cursor;
      }

      final res = await _sendRequest(
        'GET',
        '/api/notifications/history',
        queryParameters: queryParams,
        client: client,
        headersBuilder: headersBuilder,
        baseUrlOverride: baseUrlOverride,
        timeout: timeout,
      );

      if (res.statusCode == 200) {
        final decoded = jsonDecode(res.body);
        if (decoded is Map<String, dynamic>) {
          return NotificationHistoryFetchResult(
            page: NotificationHistoryPage.fromJson(decoded),
            statusCode: 200,
          );
        }
        return const NotificationHistoryFetchResult(
          errorMessage: 'Unexpected history response format from server.',
          statusCode: 200,
        );
      }

      if (res.statusCode == 401 || res.statusCode == 403) {
        return NotificationHistoryFetchResult(
          errorMessage: 'Authentication required to view notification history.',
          isAuthError: true,
          statusCode: res.statusCode,
        );
      }

      return NotificationHistoryFetchResult(
        errorMessage:
            'Server returned HTTP ${res.statusCode} while loading delivery history.',
        statusCode: res.statusCode,
      );
    } on TimeoutException {
      return const NotificationHistoryFetchResult(
        errorMessage: 'Request timed out while loading delivery history.',
      );
    } on SocketException {
      return const NotificationHistoryFetchResult(
        errorMessage:
            'Network unavailable. Check your connection and try again.',
      );
    } catch (_) {
      return const NotificationHistoryFetchResult(
        errorMessage: 'Unable to load notification delivery history.',
      );
    }
  }

  /// Generic authenticated GET helper returning decoded JSON map or null on failure.
  static Future<Map<String, dynamic>?> getJson(String path,
      {Duration timeout = const Duration(seconds: 12)}) async {
    if (getJsonOverride != null) {
      return await getJsonOverride!(path);
    }
    try {
      final res = await _sendRequest('GET', path, timeout: timeout);
      if (res.statusCode == 200) {
        final decoded = jsonDecode(res.body);
        if (decoded is Map) return Map<String, dynamic>.from(decoded);
      }
    } catch (_) {}
    return null;
  }

  /// Like [getJson], but also returns what the server says when it refuses, such as used-up flight requests.
  static Future<Map<String, dynamic>?> getJsonOrError(String path) async {
    if (getJsonOverride != null) return await getJsonOverride!(path);
    try {
      final res =
          await _sendRequest('GET', path, timeout: const Duration(seconds: 15));
      final decoded = jsonDecode(res.body);
      if (decoded is Map) return Map<String, dynamic>.from(decoded);
    } catch (_) {}
    return null;
  }

  /// Generic authenticated PUT helper returning decoded JSON map on success or null on failure.
  static Future<Map<String, dynamic>?> putJson(
    String path,
    Map<String, dynamic> body, {
    Duration timeout = const Duration(seconds: 12),
  }) async {
    if (putJsonOverride != null) {
      return await putJsonOverride!(path, body);
    }
    try {
      final res = await _sendRequest('PUT', path, body: body, timeout: timeout);
      if (res.statusCode >= 200 && res.statusCode < 300) {
        final decoded = jsonDecode(res.body);
        if (decoded is Map) return Map<String, dynamic>.from(decoded);
        return {'success': true};
      }
    } catch (_) {}
    return null;
  }

  /// Generic authenticated PATCH helper returning HTTP status code and decoded JSON body.
  /// Allows callers to distinguish older-server PATCH refusal (404/405/501) from network/offline errors.
  static Future<({int statusCode, Map<String, dynamic>? body})>
      patchJsonWithStatus(
    String path,
    Map<String, dynamic> body, {
    Duration timeout = const Duration(seconds: 12),
  }) async {
    if (patchJsonOverride != null) {
      return await patchJsonOverride!(path, body);
    }
    if (putJsonOverride != null) {
      final legacy = await putJsonOverride!(path, body);
      return (statusCode: legacy != null ? 200 : 0, body: legacy);
    }
    try {
      final res =
          await _sendRequest('PATCH', path, body: body, timeout: timeout);
      if (res.statusCode >= 200 && res.statusCode < 300) {
        final decoded = jsonDecode(res.body);
        if (decoded is Map) {
          return (
            statusCode: res.statusCode,
            body: Map<String, dynamic>.from(decoded),
          );
        }
        return (statusCode: res.statusCode, body: {'success': true});
      }
      return (statusCode: res.statusCode, body: null);
    } catch (_) {
      return (statusCode: 0, body: null);
    }
  }

  /// Generic authenticated POST helper returning decoded JSON map (including error details).
  static Future<Map<String, dynamic>> postJson(
    String path,
    Map<String, dynamic> body, {
    Duration timeout = const Duration(seconds: 15),
  }) async {
    if (postJsonOverride != null) {
      return await postJsonOverride!(path, body);
    }
    try {
      final res =
          await _sendRequest('POST', path, body: body, timeout: timeout);
      final decoded = jsonDecode(res.body);
      if (decoded is Map) {
        final map = Map<String, dynamic>.from(decoded);
        map.putIfAbsent(
            'success', () => res.statusCode >= 200 && res.statusCode < 300);
        return map;
      }
      return {
        'success': res.statusCode >= 200 && res.statusCode < 300,
        'status': res.statusCode
      };
    } on TimeoutException {
      return {'success': false, 'message': 'Request timed out.'};
    } catch (_) {
      return {'success': false, 'message': 'Network error contacting server.'};
    }
  }
}
