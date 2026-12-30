// client/lib/services/json_compute_workers.dart
// Top-level compute() worker functions for offloading JSON decoding,
// SQLite row serialization, and deterministic content digest calculation.

import 'dart:convert';
import 'package:crypto/crypto.dart';

import '../models/alert.dart';
import '../models/catalog.dart';
import '../models/feed_status.dart';
import '../models/tropical_system.dart';

class CatalogSyncWorkResult {
  final MissionCatalog catalog;
  final List<Map<String, dynamic>> facilityRows;
  final List<Map<String, dynamic>> groupRows;

  const CatalogSyncWorkResult({
    required this.catalog,
    required this.facilityRows,
    required this.groupRows,
  });
}

class AlertsFetchWorkRequest {
  final String responseBody;
  final DateTime referenceTime;

  const AlertsFetchWorkRequest({
    required this.responseBody,
    required this.referenceTime,
  });
}

class AlertsFetchWorkResult {
  final List<HazardAlert> alerts;
  final List<AlertResolution> recentResolutions;
  final List<TropicalSystem> tropicalSystems;
  final FeedStatusSnapshot? feedStatus;
  final String? parseErrorMessage;

  const AlertsFetchWorkResult({
    this.alerts = const [],
    this.recentResolutions = const [],
    this.tropicalSystems = const [],
    this.feedStatus,
    this.parseErrorMessage,
  });

  bool get hasParseError => parseErrorMessage != null;
}

class CachedAlertsWorkRequest {
  final List<Map<String, dynamic>> rows;
  final DateTime referenceTime;
  final bool includeExpired;

  const CachedAlertsWorkRequest({
    required this.rows,
    required this.referenceTime,
    this.includeExpired = false,
  });
}

/// Canonicalizes nested JSON maps by sorting keys so structurally identical
/// maps always serialize to the same JSON string and SHA-256 digest.
/// Lists without nested maps (such as GeoJSON coordinate rings) are returned
/// in place with zero extra list allocations.
Object? _canonicalizeJsonValue(Object? value) {
  if (value is Map) {
    if (value.isEmpty) return value;
    if (value.length == 1) {
      final entry = value.entries.first;
      final canonicalVal = _canonicalizeJsonValue(entry.value);
      if (identical(canonicalVal, entry.value) && entry.key is String) {
        return value;
      }
      return <String, dynamic>{entry.key.toString(): canonicalVal};
    }
    final keys = value.keys.map((k) => k.toString()).toList()..sort();
    final sorted = <String, dynamic>{};
    for (final key in keys) {
      sorted[key] = _canonicalizeJsonValue(value[key]);
    }
    return sorted;
  }
  if (value is List) {
    List<Object?>? copy;
    for (var i = 0; i < value.length; i++) {
      final item = value[i];
      if (item is Map || item is List) {
        final canonicalItem = _canonicalizeJsonValue(item);
        if (!identical(canonicalItem, item)) {
          copy ??= List<Object?>.from(value);
          copy[i] = canonicalItem;
        }
      }
    }
    return copy ?? value;
  }
  return value;
}

({String? encodedJson, String? digest}) _serializeAndDigestMap(
  Map<String, dynamic>? payload,
) {
  if (payload == null) {
    return (encodedJson: null, digest: null);
  }
  final encoded = jsonEncode(_canonicalizeJsonValue(payload));
  final digest = sha256.convert(utf8.encode(encoded)).toString();
  return (encodedJson: encoded, digest: digest);
}

/// Returns a [HazardAlert] populated with precomputed canonical JSON strings
/// and deterministic SHA-256 digests for [geometry] and [telemetry].
HazardAlert prepareAlertSerializationAndDigests(HazardAlert alert) {
  final geom = _serializeAndDigestMap(alert.geometry);
  final telem = _serializeAndDigestMap(alert.telemetry);
  return HazardAlert(
    id: alert.id,
    event: alert.event,
    headline: alert.headline,
    description: alert.description,
    instruction: alert.instruction,
    severity: alert.severity,
    urgency: alert.urgency,
    certainty: alert.certainty,
    areaDesc: alert.areaDesc,
    effective: alert.effective,
    expires: alert.expires,
    affectedFacilityIds: alert.affectedFacilityIds,
    sourceFeed: alert.sourceFeed,
    dispatchType: alert.dispatchType,
    riskCode: alert.riskCode,
    geometry: alert.geometry,
    telemetry: alert.telemetry,
    isBasinWide: alert.isBasinWide,
    feedStale: alert.feedStale,
    feedUnreachableMins: alert.feedUnreachableMins,
    geometryJson: geom.encodedJson,
    telemetryJson: telem.encodedJson,
    geometryDigest: geom.digest,
    telemetryDigest: telem.digest,
  );
}

/// Top-level `compute()` worker for `ApiService.syncCatalog()`.
/// Decodes the raw HTTP response body, constructs [MissionCatalog], and
/// prepares SQLite insert maps for `facilities` and `facility_groups`.
CatalogSyncWorkResult parseCatalogSyncPayload(String responseBody) {
  final decoded = jsonDecode(responseBody);
  final Map<String, dynamic> data;
  if (decoded is Map<String, dynamic>) {
    data = decoded;
  } else if (decoded is Map) {
    data = Map<String, dynamic>.from(decoded);
  } else {
    throw const FormatException('Expected a JSON object for catalog payload.');
  }

  final catalog = MissionCatalog.fromJson(data);
  final facilityRows =
      catalog.facilities.map((f) => f.toMap()).toList(growable: false);
  final groupRows =
      catalog.groups.map((g) => g.toMap()).toList(growable: false);

  return CatalogSyncWorkResult(
    catalog: catalog,
    facilityRows: facilityRows,
    groupRows: groupRows,
  );
}

/// Top-level `compute()` worker for `ApiService.fetchAlerts()`.
/// Decodes the raw HTTP response body, validates payload shape, filters
/// expired entries with [HazardAlert.isExpiredAt], constructs models, and
/// precomputes JSON strings and SHA-256 digests for `geometry` and `telemetry`.
AlertsFetchWorkResult parseAlertsFetchPayload(AlertsFetchWorkRequest request) {
  try {
    final decoded = jsonDecode(request.responseBody);
    if (decoded is! Map) {
      return const AlertsFetchWorkResult(
        parseErrorMessage: 'Received an invalid alert payload from the server.',
      );
    }
    final rawAlerts = decoded['alerts'];
    if (rawAlerts != null && rawAlerts is! List) {
      return const AlertsFetchWorkResult(
        parseErrorMessage: 'Received an invalid alert list from the server.',
      );
    }

    final referenceTime = request.referenceTime;
    final parsed = <HazardAlert>[];
    for (final rawAlert in (rawAlerts as List? ?? const [])) {
      final alertMap = rawAlert is Map<String, dynamic>
          ? rawAlert
          : Map<String, dynamic>.from(rawAlert as Map);
      final alert = HazardAlert.fromJson(alertMap);
      if (alert.isExpiredAt(referenceTime)) continue;
      parsed.add(prepareAlertSerializationAndDigests(alert));
    }

    var parsedResolutions = const <AlertResolution>[];
    final rawResolutions = decoded['recentResolutions'];
    if (rawResolutions is List) {
      parsedResolutions = rawResolutions
          .whereType<Map>()
          .map(
            (r) => AlertResolution.fromJson(
              r is Map<String, dynamic> ? r : Map<String, dynamic>.from(r),
            ),
          )
          .toList(growable: false);
    }

    FeedStatusSnapshot? parsedFeedStatus;
    final rawFeedStatus = decoded['feedStatus'];
    if (rawFeedStatus is Map) {
      parsedFeedStatus = FeedStatusSnapshot.fromJson(
        rawFeedStatus is Map<String, dynamic>
            ? rawFeedStatus
            : Map<String, dynamic>.from(rawFeedStatus),
      );
    }

    return AlertsFetchWorkResult(
      alerts: parsed,
      recentResolutions: parsedResolutions,
      tropicalSystems: TropicalSystem.listFrom(decoded['tropicalStorms']),
      feedStatus: parsedFeedStatus,
    );
  } on FormatException {
    return const AlertsFetchWorkResult(
      parseErrorMessage: 'Failed to parse alert data from the server.',
    );
  } on TypeError {
    return const AlertsFetchWorkResult(
      parseErrorMessage: 'Failed to parse alert data from the server.',
    );
  }
}

/// Top-level `compute()` worker for `DatabaseService.getCachedAlerts()`.
/// Decodes SQLite `cached_alerts` rows into [HazardAlert] models, filters
/// expired rows unless [CachedAlertsWorkRequest.includeExpired] is true, and
/// attaches precomputed JSON strings and SHA-256 digests.
List<HazardAlert> decodeCachedAlertRows(CachedAlertsWorkRequest request) {
  final alerts = <HazardAlert>[];
  for (final row in request.rows) {
    final alert = HazardAlert.fromMap(row);
    if (!request.includeExpired && alert.isExpiredAt(request.referenceTime)) {
      continue;
    }
    alerts.add(prepareAlertSerializationAndDigests(alert));
  }
  return alerts;
}
