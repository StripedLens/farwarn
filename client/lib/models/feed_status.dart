// client/lib/models/feed_status.dart
// Typed representation of upstream hazard feed health returned by GET /api/alerts.

class FeedProviderStatus {
  final String key;
  final bool ok;
  final String status;
  final int count;
  final String? error;
  final int unreachableMins;
  final bool isStale;
  final DateTime? lastCheck;
  final DateTime? lastSuccessTime;

  const FeedProviderStatus({
    required this.key,
    required this.ok,
    this.status = 'unknown',
    this.count = 0,
    this.error,
    this.unreachableMins = 0,
    this.isStale = false,
    this.lastCheck,
    this.lastSuccessTime,
  });

  bool get isDegraded => !ok;
  bool get isStaleOutage => isStale || status.toLowerCase() == 'stale';
  String get shortCode => key.toUpperCase();
  String get badgeLabel => isStaleOutage ? 'STALE' : 'DEGRADED';

  String get displayName {
    switch (key.toLowerCase()) {
      case 'nws':
        return 'NWS (Weather)';
      case 'usgs':
        return 'USGS (Seismic)';
      case 'nhc':
        return 'NHC (Tropical)';
      case 'nifc':
        return 'NIFC (Wildfire)';
      case 'spc':
        return 'SPC (Convective)';
      case 'airnow':
        return 'AirNow (AQI)';
      case 'rivers':
        return 'USGS (Rivers)';
      case 'space':
        return 'SWPC (Space)';
      case 'tides':
        return 'NOAA (Tides)';
      case 'ipaws':
        return 'IPAWS (Civil)';
      case 'wpc':
        return 'WPC (Rainfall)';
      case 'tsunami':
        return 'Tsunami';
      case 'ndbc':
        return 'NDBC (Buoys)';
      case 'gdelt':
        return 'GDELT (Intel)';
      default:
        return key.toUpperCase();
    }
  }

  static DateTime? _parseTimestamp(dynamic raw) {
    if (raw == null) return null;
    if (raw is int) {
      return DateTime.fromMillisecondsSinceEpoch(raw, isUtc: true);
    }
    if (raw is num) {
      return DateTime.fromMillisecondsSinceEpoch(raw.toInt(), isUtc: true);
    }
    if (raw is String && raw.isNotEmpty) {
      final asInt = int.tryParse(raw);
      if (asInt != null) {
        return DateTime.fromMillisecondsSinceEpoch(asInt, isUtc: true);
      }
      return DateTime.tryParse(raw);
    }
    return null;
  }

  static int _parseInt(dynamic raw, {int fallback = 0}) {
    if (raw is int) return raw;
    if (raw is num) return raw.round();
    if (raw is String) return int.tryParse(raw) ?? fallback;
    return fallback;
  }

  static bool _parseBool(dynamic raw, {bool fallback = false}) {
    if (raw is bool) return raw;
    if (raw is num) return raw != 0;
    if (raw is String) {
      final lower = raw.toLowerCase();
      if (lower == 'true' || lower == '1') return true;
      if (lower == 'false' || lower == '0') return false;
    }
    return fallback;
  }

  factory FeedProviderStatus.fromJson(String key, Map<String, dynamic> json) {
    final status = json['status']?.toString() ?? 'unknown';
    final ok = _parseBool(json['ok'],
        fallback: status != 'degraded' && status != 'stale');
    final isStale =
        _parseBool(json['isStale'], fallback: status.toLowerCase() == 'stale');
    return FeedProviderStatus(
      key: key,
      ok: ok,
      status: status,
      count: _parseInt(json['count']),
      error: json['error']?.toString(),
      unreachableMins: _parseInt(json['unreachableMins']),
      isStale: isStale,
      lastCheck: _parseTimestamp(json['lastCheck']),
      lastSuccessTime: _parseTimestamp(json['lastSuccessTime']),
    );
  }
}

class FeedStatusSnapshot {
  final DateTime? lastRun;
  final Map<String, FeedProviderStatus> feeds;

  const FeedStatusSnapshot({
    this.lastRun,
    this.feeds = const {},
  });

  int get totalFeeds => feeds.length;
  int get healthyFeeds => feeds.values.where((f) => f.ok).length;

  List<FeedProviderStatus> get degradedFeeds {
    final list = feeds.values.where((f) => !f.ok).toList();
    list.sort((a, b) {
      if (a.isStaleOutage != b.isStaleOutage) {
        return a.isStaleOutage ? -1 : 1;
      }
      if (a.unreachableMins != b.unreachableMins) {
        return b.unreachableMins.compareTo(a.unreachableMins);
      }
      return a.key.compareTo(b.key);
    });
    return list;
  }

  bool get hasDegradedFeeds => feeds.values.any((f) => !f.ok);

  String get affectedSummary {
    final degraded = degradedFeeds;
    if (degraded.isEmpty) return '';
    if (degraded.length == 1) return degraded.first.shortCode;
    if (degraded.length == 2) {
      return '${degraded[0].shortCode} and ${degraded[1].shortCode}';
    }
    return '${degraded[0].shortCode}, ${degraded[1].shortCode}, and ${degraded.length - 2} other${degraded.length - 2 == 1 ? '' : 's'}';
  }

  String get compactOutageSummary {
    final degraded = degradedFeeds;
    if (degraded.isEmpty) return '';
    return degraded
        .map((f) => '${f.shortCode} (${f.unreachableMins}m)')
        .join(', ');
  }

  factory FeedStatusSnapshot.fromJson(Map<String, dynamic> json) {
    final parsedFeeds = <String, FeedProviderStatus>{};
    final rawFeeds = json['feeds'];
    if (rawFeeds is Map) {
      for (final entry in rawFeeds.entries) {
        if (entry.value is Map) {
          final key = entry.key.toString();
          parsedFeeds[key] = FeedProviderStatus.fromJson(
            key,
            Map<String, dynamic>.from(entry.value as Map),
          );
        }
      }
    }
    return FeedStatusSnapshot(
      lastRun: FeedProviderStatus._parseTimestamp(json['lastRun']),
      feeds: Map.unmodifiable(parsedFeeds),
    );
  }
}
