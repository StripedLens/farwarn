// client/tool/json_compute_benchmark.dart
// Repeatable Dart benchmark measuring main-isolate blocking time before and
// after offloading JSON decoding, SQLite row serialization, and digest checks
// into background isolates.
//
// Run from client/:
//   dart run tool/json_compute_benchmark.dart

import 'dart:convert';
import 'dart:io';
import 'dart:isolate';
import 'dart:math' as math;

import 'package:region_alerts_client/models/alert.dart';
import 'package:region_alerts_client/models/catalog.dart';
import 'package:region_alerts_client/models/facility.dart';
import 'package:region_alerts_client/models/group.dart';
import 'package:region_alerts_client/services/json_compute_workers.dart';

String _buildCatalogPayloadJson({int facilityCount = 10000, int groupCount = 50}) {
  final facilities = List<Map<String, dynamic>>.generate(facilityCount, (i) {
    return {
      'id': 'fac-$i',
      'name': 'Regional Operations Facility #$i',
      'code': 'ROF-${i.toString().padLeft(5, '0')}',
      'lat': 25.0 + (i % 200) * 0.1,
      'lon': -124.0 + (i ~/ 200) * 0.5,
      'state': 'SC',
      'county': 'County ${i % 46}',
      'address': '${100 + i} Emergency Way',
      'city': 'Columbia',
      'zip': '29201',
      'wfo': 'CAE',
      'countyFips': '45079',
      'zoneUgc': 'SCZ028',
      'fireZone': 'SCZ028',
      'radarStation': 'KCAE',
      'importedAt': '2026-12-26T00:00:00Z',
      'groupIds': ['grp-${i % groupCount}'],
    };
  });

  final groups = List<Map<String, dynamic>>.generate(groupCount, (g) {
    return {
      'id': 'grp-$g',
      'name': 'Operations Region $g',
      'facilityIds': List<String>.generate(20, (k) => 'fac-${g * 20 + k}'),
    };
  });

  return jsonEncode({
    'version': 42,
    'timestamp': '2026-12-26T12:00:00Z',
    'facilities': facilities,
    'groups': groups,
  });
}

String _buildMultiPolygonAlertsPayloadJson({
  int alertCount = 100,
  int polygonsPerAlert = 4,
  int verticesPerPolygon = 32,
}) {
  final now = DateTime.utc(2026, 12, 26, 12, 0);
  final alerts = List<Map<String, dynamic>>.generate(alertCount, (i) {
    final baseLat = 30.0 + (i % 10) * 1.2;
    final baseLon = -95.0 + (i ~/ 10) * 1.8;
    final multiPolygonCoords = List<List<List<List<double>>>>.generate(
      polygonsPerAlert,
      (p) {
        final centerLat = baseLat + p * 0.25;
        final centerLon = baseLon + p * 0.25;
        final ring = List<List<double>>.generate(verticesPerPolygon + 1, (v) {
          final angle = (v % verticesPerPolygon) * (2 * math.pi / verticesPerPolygon);
          return [
            centerLon + math.cos(angle) * 0.15,
            centerLat + math.sin(angle) * 0.15,
          ];
        });
        return [ring];
      },
    );

    return {
      'id': 'alert-$i',
      'event': i % 3 == 0 ? 'Tornado Warning' : 'Severe Thunderstorm Warning',
      'headline': 'NWS Hazard Alert #$i for Regional Operations',
      'description': 'Multi-polygon active severe weather alert payload #$i.',
      'instruction': 'Take shelter immediately in an interior room on the lowest floor.',
      'severity': i % 3 == 0 ? 'Extreme' : 'Severe',
      'urgency': 'Immediate',
      'certainty': 'Observed',
      'areaDesc': 'County A; County B; County C',
      'effective': now.subtract(const Duration(minutes: 10)).toIso8601String(),
      'expires': now.add(const Duration(hours: 1)).toIso8601String(),
      'affectedFacilityIds': ['fac-$i', 'fac-${i + 1}'],
      'sourceFeed': 'nws',
      'dispatchType': 'new',
      'geometry': {
        'type': 'MultiPolygon',
        'coordinates': multiPolygonCoords,
      },
      'telemetry': {
        'tornadoClassification': i % 3 == 0 ? 'verified' : 'radar',
        'tornadoDetection': i % 3 == 0 ? 'OBSERVED' : 'RADAR INDICATED',
        'damageThreat': i % 3 == 0 ? 'CONSIDERABLE' : 'BASE',
        'maxHailSize': '1.75 in',
        'maxWindGust': '75 mph',
      },
    };
  });

  return jsonEncode({
    'alerts': alerts,
    'recentResolutions': const [],
    'feedStatus': {
      'lastRun': now.toIso8601String(),
      'feeds': {
        'nws': {'ok': true, 'status': 'ok', 'count': alertCount},
      },
    },
  });
}

bool _legacyDeepEquals(dynamic a, dynamic b) {
  if (identical(a, b)) return true;
  if (a is Map && b is Map) {
    if (a.length != b.length) return false;
    for (final key in a.keys) {
      if (!b.containsKey(key) || !_legacyDeepEquals(a[key], b[key])) {
        return false;
      }
    }
    return true;
  }
  if (a is List && b is List) {
    if (a.length != b.length) return false;
    for (var i = 0; i < a.length; i++) {
      if (!_legacyDeepEquals(a[i], b[i])) return false;
    }
    return true;
  }
  return a == b;
}

double _median(List<double> values) {
  final sorted = List<double>.from(values)..sort();
  final mid = sorted.length ~/ 2;
  if (sorted.length.isOdd) return sorted[mid];
  return (sorted[mid - 1] + sorted[mid]) / 2.0;
}

Future<void> main() async {
  const iterations = 5;
  final now = DateTime.utc(2026, 12, 26, 12, 0);

  stdout.writeln('Generating benchmark payloads...');
  final catalogBody = _buildCatalogPayloadJson(facilityCount: 10000, groupCount: 50);
  final alertsBody = _buildMultiPolygonAlertsPayloadJson(alertCount: 100);
  stdout.writeln(
    'Payloads ready: catalog=${(catalogBody.length / 1024).toStringAsFixed(1)} KB, '
    'alerts=${(alertsBody.length / 1024).toStringAsFixed(1)} KB\n',
  );

  // Warm up JIT & isolate pool
  await Isolate.run(() => parseCatalogSyncPayload(catalogBody));
  await Isolate.run(
    () => parseAlertsFetchPayload(
      AlertsFetchWorkRequest(responseBody: alertsBody, referenceTime: now),
    ),
  );

  // --- Benchmark 1: 10,000-facility catalog sync ---
  final catalogBeforeMs = <double>[];
  final catalogAfterMainMs = <double>[];

  for (var i = 0; i < iterations; i++) {
    // BEFORE: synchronous jsonDecode + MissionCatalog.fromJson (with Map.from) + toMap() on main isolate
    final swBefore = Stopwatch()..start();
    final decoded = jsonDecode(catalogBody) as Map<String, dynamic>;
    final legacyFacilities = (decoded['facilities'] as List)
        .map((f) => Facility.fromJson(Map<String, dynamic>.from(f as Map)))
        .toList();
    final legacyGroups = (decoded['groups'] as List)
        .map((g) => FacilityGroup.fromJson(Map<String, dynamic>.from(g as Map)))
        .toList();
    final legacyCatalog = MissionCatalog(
      version: decoded['version'] as int,
      timestamp: decoded['timestamp'] as String,
      facilities: legacyFacilities,
      groups: legacyGroups,
    );
    final legacyFacRows = legacyCatalog.facilities.map((f) => f.toMap()).toList();
    final legacyGrpRows = legacyCatalog.groups.map((g) => g.toMap()).toList();
    swBefore.stop();
    if (legacyFacRows.length != 10000 || legacyGrpRows.length != 50) {
      throw StateError('Unexpected legacy catalog counts');
    }
    catalogBeforeMs.add(swBefore.elapsedMicroseconds / 1000.0);

    // AFTER: offload to background isolate, measure synchronous main-isolate work before + after await
    final swPre = Stopwatch()..start();
    final future = Isolate.run(() => parseCatalogSyncPayload(catalogBody));
    swPre.stop();
    final prepared = await future;
    final swPost = Stopwatch()..start();
    final facCount = prepared.facilityRows.length;
    final grpCount = prepared.groupRows.length;
    swPost.stop();
    if (facCount != 10000 || grpCount != 50) {
      throw StateError('Unexpected worker catalog counts');
    }
    catalogAfterMainMs.add(
      (swPre.elapsedMicroseconds + swPost.elapsedMicroseconds) / 1000.0,
    );
  }

  // --- Benchmark 2: 100-alert multi-polygon poll ---
  final alertsBeforeMs = <double>[];
  final alertsAfterMainMs = <double>[];

  final baselinePreviousAlerts = parseAlertsFetchPayload(
    AlertsFetchWorkRequest(responseBody: alertsBody, referenceTime: now),
  ).alerts;

  for (var i = 0; i < iterations; i++) {
    // BEFORE: synchronous jsonDecode + HazardAlert.fromJson + toMap() (jsonEncode) + deep coordinate comparison
    final swBefore = Stopwatch()..start();
    final decoded = jsonDecode(alertsBody) as Map<String, dynamic>;
    final parsed = (decoded['alerts'] as List)
        .map((a) => HazardAlert.fromJson(Map<String, dynamic>.from(a as Map)))
        .where((a) => !a.isExpiredAt(now))
        .toList();
    final rows = parsed.map((a) => a.toMap()).toList();
    var allEqual = parsed.length == baselinePreviousAlerts.length;
    for (var j = 0; allEqual && j < parsed.length; j++) {
      allEqual = _legacyDeepEquals(parsed[j].geometry, baselinePreviousAlerts[j].geometry) &&
          _legacyDeepEquals(parsed[j].telemetry, baselinePreviousAlerts[j].telemetry);
    }
    swBefore.stop();
    if (!allEqual || rows.length != 100) {
      throw StateError('Unexpected legacy alert poll result');
    }
    alertsBeforeMs.add(swBefore.elapsedMicroseconds / 1000.0);

    // AFTER: background isolate parse+serialize+digest, main isolate runs toMap() (cached JSON) + O(1) digest equality
    final swPre = Stopwatch()..start();
    final req = AlertsFetchWorkRequest(responseBody: alertsBody, referenceTime: now);
    final future = Isolate.run(() => parseAlertsFetchPayload(req));
    swPre.stop();
    final workResult = await future;
    final swPost = Stopwatch()..start();
    final rowsAfter = workResult.alerts.map((a) => a.toMap()).toList(growable: false);
    var digestsEqual = workResult.alerts.length == baselinePreviousAlerts.length;
    for (var j = 0; digestsEqual && j < workResult.alerts.length; j++) {
      digestsEqual = workResult.alerts[j].geometryDigest ==
              baselinePreviousAlerts[j].geometryDigest &&
          workResult.alerts[j].telemetryDigest ==
              baselinePreviousAlerts[j].telemetryDigest;
    }
    swPost.stop();
    if (!digestsEqual || rowsAfter.length != 100) {
      throw StateError('Unexpected worker alert poll result');
    }
    alertsAfterMainMs.add(
      (swPre.elapsedMicroseconds + swPost.elapsedMicroseconds) / 1000.0,
    );
  }

  final catBefore = _median(catalogBeforeMs);
  final catAfter = _median(catalogAfterMainMs);
  final catReduction = ((catBefore - catAfter) / catBefore) * 100.0;

  final alertBefore = _median(alertsBeforeMs);
  final alertAfter = _median(alertsAfterMainMs);
  final alertReduction = ((alertBefore - alertAfter) / alertBefore) * 100.0;

  stdout.writeln('=== Main-Isolate Elapsed Time Benchmark (median of $iterations runs) ===');
  stdout.writeln(
    '10,000-facility catalog sync : before=${catBefore.toStringAsFixed(2)} ms | '
    'after=${catAfter.toStringAsFixed(2)} ms | reduction=${catReduction.toStringAsFixed(1)}% '
    '(target: < 16.00 ms)',
  );
  stdout.writeln(
    '100-alert multi-polygon poll : before=${alertBefore.toStringAsFixed(2)} ms | '
    'after=${alertAfter.toStringAsFixed(2)} ms | reduction=${alertReduction.toStringAsFixed(1)}% '
    '(target: >= 80.0%)',
  );
}
