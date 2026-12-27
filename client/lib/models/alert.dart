// client/lib/models/alert.dart
// Unified multi-hazard alert model for mobile & desktop operations.

import 'dart:convert';

class HazardAlert {
  final String id;
  final String event;
  final String? headline;
  final String? description;
  final String? instruction;
  final String severity; // Extreme, Severe, Moderate, Minor, Unknown
  final String urgency;
  final String certainty;
  final String? areaDesc;
  final DateTime effective;
  final DateTime expires;
  final List<String> affectedFacilityIds;
  final String
      sourceFeed; // nws, usgs, nhc, nifc, spc, airnow, rivers, space, tides, ipaws, wpc, tsunami, ndbc, gdelt
  final String dispatchType; // new, expansion, reminder, all_clear
  final String? riskCode;
  final Map<String, dynamic>? geometry;
  final Map<String, dynamic>? telemetry;
  final bool isBasinWide;
  final bool feedStale;
  final int? feedUnreachableMins;
  final String? geometryJson;
  final String? telemetryJson;
  final String? geometryDigest;
  final String? telemetryDigest;

  const HazardAlert({
    required this.id,
    required this.event,
    this.headline,
    this.description,
    this.instruction,
    required this.severity,
    this.urgency = 'Unknown',
    this.certainty = 'Unknown',
    this.areaDesc,
    required this.effective,
    required this.expires,
    this.affectedFacilityIds = const [],
    this.sourceFeed = 'nws',
    this.dispatchType = 'new',
    this.riskCode,
    this.geometry,
    this.telemetry,
    this.isBasinWide = false,
    this.feedStale = false,
    this.feedUnreachableMins,
    this.geometryJson,
    this.telemetryJson,
    this.geometryDigest,
    this.telemetryDigest,
  });

  bool get isExtreme => severity.toLowerCase() == 'extreme';
  bool get isSevere => severity.toLowerCase() == 'severe' || isExtreme;

  String? get tornadoClassification {
    final raw = telemetry?['tornadoClassification']?.toString().trim();
    return (raw != null && raw.isNotEmpty) ? raw : null;
  }

  String? get tornadoDetection {
    final raw = telemetry?['tornadoDetection']?.toString().trim();
    return (raw != null && raw.isNotEmpty) ? raw : null;
  }

  String? get damageThreat {
    final raw = telemetry?['damageThreat']?.toString().trim();
    return (raw != null && raw.isNotEmpty) ? raw : null;
  }

  bool get isTornadoEmergency {
    final det = tornadoDetection?.toUpperCase() ?? '';
    final dmg = damageThreat?.toUpperCase() ?? '';
    if (det.contains('EMERGENCY') || dmg == 'CATASTROPHIC') {
      return event.toLowerCase().contains('tornado') ||
          tornadoClassification != null;
    }
    final combined =
        '$event ${headline ?? ''} ${description ?? ''}'.toLowerCase();
    return combined.contains('tornado emergency');
  }

  bool get isTornadoVerified {
    if (isTornadoEmergency) return true;
    final cls = tornadoClassification?.toLowerCase();
    if (cls == 'verified') return true;
    return _parseBool(telemetry?['tornadoVerified']);
  }

  bool get isTornadoRadar {
    if (isTornadoVerified) return false;
    return tornadoClassification?.toLowerCase() == 'radar';
  }

  String? get maxHailSize {
    final raw = telemetry?['maxHailSize']?.toString().trim();
    return (raw != null && raw.isNotEmpty) ? raw : null;
  }

  String? get hailLabel {
    final raw = telemetry?['hailLabel']?.toString().trim();
    return (raw != null && raw.isNotEmpty) ? raw : null;
  }

  String? get maxWindGust {
    final raw = telemetry?['maxWindGust']?.toString().trim();
    return (raw != null && raw.isNotEmpty) ? raw : null;
  }

  bool get hasStormTelemetry =>
      isTornadoEmergency ||
      isTornadoVerified ||
      isTornadoRadar ||
      maxHailSize != null ||
      maxWindGust != null;

  /// Returns true when [expires] is strictly earlier than [referenceTime].
  bool isExpiredAt(DateTime referenceTime) => expires.isBefore(referenceTime);

  /// Returns true when [expires] is earlier than the current time.
  bool get isExpired => isExpiredAt(DateTime.now());

  /// Returns true when full NWS detail fields (description or instruction) are populated.
  bool get hasFullDetails =>
      (description != null && description!.trim().isNotEmpty) ||
      (instruction != null && instruction!.trim().isNotEmpty);

  static bool _parseBool(dynamic raw) {
    if (raw is bool) return raw;
    if (raw is num) return raw != 0;
    if (raw is String) {
      final lower = raw.toLowerCase();
      return lower == 'true' || lower == '1';
    }
    return false;
  }

  static int? _parseNullableInt(dynamic raw) {
    if (raw == null) return null;
    if (raw is int) return raw;
    if (raw is num) return raw.round();
    if (raw is String && raw.isNotEmpty) return int.tryParse(raw);
    return null;
  }

  factory HazardAlert.fromMap(Map<String, dynamic> map) {
    List<String> parsedFacilities = [];
    if (map['affectedFacilityIds'] is String &&
        (map['affectedFacilityIds'] as String).isNotEmpty) {
      parsedFacilities = (map['affectedFacilityIds'] as String)
          .split(',')
          .map((e) => e.trim())
          .toList();
    } else if (map['affectedFacilityIds'] is List) {
      parsedFacilities = (map['affectedFacilityIds'] as List)
          .map((e) => e.toString())
          .toList();
    }

    Map<String, dynamic>? parsedGeometry;
    if (map['geometry'] is Map<String, dynamic>) {
      parsedGeometry = map['geometry'] as Map<String, dynamic>;
    } else if (map['geometry'] is Map) {
      parsedGeometry = Map<String, dynamic>.from(map['geometry'] as Map);
    } else if (map['geometry'] is String &&
        (map['geometry'] as String).isNotEmpty) {
      try {
        final decoded = jsonDecode(map['geometry'] as String);
        if (decoded is Map) {
          parsedGeometry = Map<String, dynamic>.from(decoded);
        }
      } catch (_) {}
    }

    Map<String, dynamic>? parsedTelemetry;
    if (map['telemetry'] is Map<String, dynamic>) {
      parsedTelemetry = map['telemetry'] as Map<String, dynamic>;
    } else if (map['telemetry'] is Map) {
      parsedTelemetry = Map<String, dynamic>.from(map['telemetry'] as Map);
    } else if (map['telemetry'] is String &&
        (map['telemetry'] as String).isNotEmpty) {
      try {
        final decoded = jsonDecode(map['telemetry'] as String);
        if (decoded is Map) {
          parsedTelemetry = Map<String, dynamic>.from(decoded);
        }
      } catch (_) {}
    }

    return HazardAlert(
      id: map['id']?.toString() ?? '',
      event: map['event']?.toString() ?? 'Hazard Notice',
      headline: map['headline']?.toString(),
      description: map['description']?.toString(),
      instruction: map['instruction']?.toString(),
      severity: map['severity']?.toString() ?? 'Unknown',
      urgency: map['urgency']?.toString() ?? 'Unknown',
      certainty: map['certainty']?.toString() ?? 'Unknown',
      areaDesc: map['areaDesc']?.toString(),
      effective: DateTime.tryParse(map['effective']?.toString() ?? '') ??
          DateTime.now(),
      expires: DateTime.tryParse(map['expires']?.toString() ?? '') ??
          DateTime.now().add(const Duration(hours: 1)),
      affectedFacilityIds: parsedFacilities,
      sourceFeed:
          map['sourceFeed']?.toString() ?? map['source']?.toString() ?? 'nws',
      dispatchType:
          map['dispatchType']?.toString() ?? map['dtype']?.toString() ?? 'new',
      riskCode: map['riskCode']?.toString(),
      geometry: parsedGeometry,
      telemetry: parsedTelemetry,
      isBasinWide: _parseBool(map['isBasinWide']),
      feedStale: _parseBool(map['feedStale']),
      feedUnreachableMins: _parseNullableInt(map['feedUnreachableMins']),
    );
  }

  factory HazardAlert.fromJson(Map<String, dynamic> json) =>
      HazardAlert.fromMap(json);

  Map<String, dynamic> toMap() {
    return {
      'id': id,
      'event': event,
      'headline': headline,
      'description': description,
      'instruction': instruction,
      'severity': severity,
      'urgency': urgency,
      'certainty': certainty,
      'areaDesc': areaDesc,
      'effective': effective.toIso8601String(),
      'expires': expires.toIso8601String(),
      'affectedFacilityIds': affectedFacilityIds.join(','),
      'sourceFeed': sourceFeed,
      'geometry':
          geometryJson ?? (geometry != null ? jsonEncode(geometry) : null),
      'telemetry':
          telemetryJson ?? (telemetry != null ? jsonEncode(telemetry) : null),
      'isBasinWide': isBasinWide ? 1 : 0,
      'feedStale': feedStale ? 1 : 0,
      'feedUnreachableMins': feedUnreachableMins,
    };
  }
}

/// Represents a recently ended alert (cancelled early by issuing agency or expired)
/// returned in `GET /api/alerts` under `recentResolutions`.
class AlertResolution {
  final String id;
  final String event;
  final String? areaDesc;
  final String resolutionType; // 'cancelled' | 'expired'
  final DateTime resolvedAt;
  final DateTime? expiresAt;
  final List<String> affectedFacilityIds;
  final bool isBasinWide;

  const AlertResolution({
    required this.id,
    required this.event,
    this.areaDesc,
    required this.resolutionType,
    required this.resolvedAt,
    this.expiresAt,
    this.affectedFacilityIds = const [],
    this.isBasinWide = false,
  });

  bool get isCancelled => resolutionType.toLowerCase() == 'cancelled';

  static DateTime _parseDateTime(dynamic raw, {DateTime? fallback}) {
    if (raw is int) {
      return DateTime.fromMillisecondsSinceEpoch(raw, isUtc: true).toLocal();
    }
    if (raw is num) {
      return DateTime.fromMillisecondsSinceEpoch(raw.round(), isUtc: true)
          .toLocal();
    }
    if (raw is String && raw.isNotEmpty) {
      final asInt = int.tryParse(raw);
      if (asInt != null) {
        return DateTime.fromMillisecondsSinceEpoch(asInt, isUtc: true)
            .toLocal();
      }
      final parsed = DateTime.tryParse(raw);
      if (parsed != null) return parsed;
    }
    return fallback ?? DateTime.now();
  }

  static DateTime? _parseNullableDateTime(dynamic raw) {
    if (raw == null) return null;
    if (raw is int) {
      return DateTime.fromMillisecondsSinceEpoch(raw, isUtc: true).toLocal();
    }
    if (raw is num) {
      return DateTime.fromMillisecondsSinceEpoch(raw.round(), isUtc: true)
          .toLocal();
    }
    if (raw is String && raw.isNotEmpty) {
      return DateTime.tryParse(raw);
    }
    return null;
  }

  factory AlertResolution.fromJson(Map<String, dynamic> map) {
    List<String> parsedFacilities = [];
    if (map['affectedFacilityIds'] is String &&
        (map['affectedFacilityIds'] as String).isNotEmpty) {
      parsedFacilities = (map['affectedFacilityIds'] as String)
          .split(',')
          .map((e) => e.trim())
          .where((e) => e.isNotEmpty)
          .toList();
    } else if (map['affectedFacilityIds'] is List) {
      parsedFacilities = (map['affectedFacilityIds'] as List)
          .map((e) => e.toString().trim())
          .where((e) => e.isNotEmpty)
          .toList();
    }

    return AlertResolution(
      id: map['id']?.toString() ?? '',
      event: map['event']?.toString() ?? 'Hazard Alert',
      areaDesc: map['areaDesc']?.toString(),
      resolutionType: map['resolutionType']?.toString() ?? 'expired',
      resolvedAt: _parseDateTime(map['resolvedAt']),
      expiresAt: _parseNullableDateTime(map['expiresAt']),
      affectedFacilityIds: parsedFacilities,
      isBasinWide: HazardAlert._parseBool(map['isBasinWide']),
    );
  }

  Map<String, dynamic> toJson() {
    return {
      'id': id,
      'event': event,
      'areaDesc': areaDesc,
      'resolutionType': resolutionType,
      'resolvedAt': resolvedAt.toUtc().millisecondsSinceEpoch,
      'expiresAt': expiresAt?.toIso8601String(),
      'affectedFacilityIds': affectedFacilityIds,
      'isBasinWide': isBasinWide,
    };
  }
}
