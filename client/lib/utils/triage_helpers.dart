// client/lib/utils/triage_helpers.dart
// Shared client-side triage sorting, expiration formatting, and GeoJSON geometry helpers.

// ignore: deprecated_member_use
import 'package:flutter/material.dart';
import 'package:flutter_map/flutter_map.dart';
import 'package:intl/intl.dart';
import 'package:latlong2/latlong.dart';

import '../models/alert.dart';
import '../models/facility.dart';
import '../theme.dart';

/// Canonical severity priority order: Extreme (0) -> Severe (1) -> Moderate (2) -> Minor (3) -> Unknown (4).
int severityRank(String severity) {
  switch (severity.trim().toLowerCase()) {
    case 'extreme':
      return 0;
    case 'severe':
      return 1;
    case 'moderate':
      return 2;
    case 'minor':
      return 3;
    default:
      return 4;
  }
}

/// Normalized display label for severity chips and badges.
String severityLabel(String severity) {
  switch (severity.trim().toLowerCase()) {
    case 'extreme':
      return 'Extreme';
    case 'severe':
      return 'Severe';
    case 'moderate':
      return 'Moderate';
    case 'minor':
      return 'Minor';
    default:
      return 'Unknown';
  }
}

/// Theme-aligned accent color for a hazard severity level.
Color severityColor(String severity) {
  switch (severity.trim().toLowerCase()) {
    case 'extreme':
      return MissionControlTheme.alertRed;
    case 'severe':
      return MissionControlTheme.alertAmber;
    case 'moderate':
      return MissionControlTheme.alertYellow;
    case 'minor':
      return MissionControlTheme.accentBlue;
    default:
      return MissionControlTheme.textMuted;
  }
}

/// Comparator ordering alerts by severity rank ascending, then soonest expiration ascending.
int compareAlertsByPriority(HazardAlert a, HazardAlert b) {
  final rankCmp = severityRank(a.severity).compareTo(severityRank(b.severity));
  if (rankCmp != 0) return rankCmp;

  final expiresCmp = a.expires.compareTo(b.expires);
  if (expiresCmp != 0) return expiresCmp;

  return a.event.toLowerCase().compareTo(b.event.toLowerCase());
}

/// Returns a new list of alerts sorted by operational triage priority.
List<HazardAlert> sortAlertsByPriority(Iterable<HazardAlert> alerts) {
  final list = alerts.toList();
  list.sort(compareAlertsByPriority);
  return list;
}

/// Formats a concise relative expiration countdown (e.g. "Expires in 28m", "Expires in 1h 15m").
String formatExpirationCountdown(DateTime expires, {DateTime? now}) {
  final reference = now ?? DateTime.now();
  final diff = expires.toUtc().difference(reference.toUtc());

  if (diff.isNegative) {
    return 'Expired';
  }
  if (diff.inSeconds < 60) {
    return 'Expires <1m';
  }
  if (diff.inDays >= 1) {
    final days = diff.inDays;
    final hours = diff.inHours % 24;
    if (hours == 0) {
      return 'Expires in ${days}d';
    }
    return 'Expires in ${days}d ${hours}h';
  }
  if (diff.inHours >= 1) {
    final hours = diff.inHours;
    final minutes = diff.inMinutes % 60;
    if (minutes == 0) {
      return 'Expires in ${hours}h';
    }
    return 'Expires in ${hours}h ${minutes}m';
  }
  return 'Expires in ${diff.inMinutes}m';
}

/// Returns the local short timezone abbreviation (e.g. "CDT", "EST", "PST", "UTC").
String localTimeZoneAbbr(DateTime dt) {
  final tz = dt.toLocal().timeZoneName.trim();
  return tz.isEmpty ? 'UTC' : tz;
}

/// Formats a local clock time with its timezone abbreviation (e.g. "4:30 PM CDT").
String formatTimeWithZone(DateTime dt) {
  final local = dt.toLocal();
  final tz = localTimeZoneAbbr(local);
  return '${DateFormat.jm().format(local)} $tz';
}

/// Formats a full calendar date and time with timezone abbreviation
/// (e.g. "Mon, May 18, 2026 @ 4:30 PM CDT").
String formatDateTimeWithZone(DateTime dt) {
  final local = dt.toLocal();
  final tz = localTimeZoneAbbr(local);
  return '${DateFormat('EEE, MMM d, yyyy @ h:mm a').format(local)} $tz';
}

const Map<String, String> _telemetryLabelMap = {
  'tornadoClassification': 'Tornado Verification',
  'tornadoDetection': 'Tornado Detection',
  'tornadoVerified': 'Tornado Confirmed',
  'maxHailSize': 'Max Hail Size',
  'hailLabel': 'Hail Size Comparison',
  'hailThreat': 'Hail Threat',
  'hailSeverity': 'Hail Severity',
  'maxWindGust': 'Max Wind Gust',
  'windThreat': 'Wind Threat',
  'damageThreat': 'Damage Threat',
  'vtec': 'VTEC Code',
  'productId': 'Product ID',
  'awipsId': 'AWIPS ID',
  'spsCategory': 'Statement Category',
  'spsLabel': 'Category Summary',
  'magnitude': 'Magnitude',
  'depthKm': 'Depth (km)',
  'place': 'Epicenter',
  'aqi': 'Air Quality Index',
  'category': 'Hazard Category',
  'advisoryUrl': 'Official Advisory',
};

/// Maps raw telemetry keys (e.g. "maxHailSize") to human-readable operator labels.
String formatTelemetryLabel(String key) {
  final mapped = _telemetryLabelMap[key];
  if (mapped != null) return mapped;
  final spaced = key
      .replaceAll('_', ' ')
      .replaceAllMapped(
          RegExp(r'([a-z0-9])([A-Z])'), (m) => '${m.group(1)} ${m.group(2)}')
      .trim();
  if (spaced.isEmpty) return key;
  return spaced
      .split(RegExp(r'\s+'))
      .map((w) => w.isEmpty ? w : '${w[0].toUpperCase()}${w.substring(1)}')
      .join(' ');
}

/// Indexes active alerts by affected facility ID, sorting each facility's alerts by triage priority.
Map<String, List<HazardAlert>> indexAlertsByFacility(
    Iterable<HazardAlert> alerts) {
  final alertsByFacility = <String, List<HazardAlert>>{};
  for (final alert in alerts) {
    for (final facilityId in alert.affectedFacilityIds) {
      alertsByFacility
          .putIfAbsent(facilityId, () => <HazardAlert>[])
          .add(alert);
    }
  }
  for (final entry in alertsByFacility.entries) {
    entry.value.sort(compareAlertsByPriority);
  }
  return alertsByFacility;
}

/// Collects the set of all facility IDs referenced by [alerts].
Set<String> extractAffectedFacilityIds(Iterable<HazardAlert> alerts) {
  final ids = <String>{};
  for (final alert in alerts) {
    ids.addAll(alert.affectedFacilityIds);
  }
  return ids;
}

/// Pre-computed search and threat-sort entry for a [Facility].
class FacilitySearchEntry {
  final Facility facility;
  final bool isThreatened;
  final int bestSeverityRank;
  final int alertCount;
  final DateTime? soonestExpiration;
  final String nameLower;
  final String stateLower;
  final String? countyLower;
  final String? codeLower;

  const FacilitySearchEntry({
    required this.facility,
    required this.isThreatened,
    required this.bestSeverityRank,
    required this.alertCount,
    required this.soonestExpiration,
    required this.nameLower,
    required this.stateLower,
    required this.countyLower,
    required this.codeLower,
  });

  bool matchesNormalizedQuery(String normalizedQuery) {
    if (normalizedQuery.isEmpty) return true;
    return nameLower.contains(normalizedQuery) ||
        stateLower.contains(normalizedQuery) ||
        (countyLower?.contains(normalizedQuery) ?? false) ||
        (codeLower?.contains(normalizedQuery) ?? false);
  }
}

int _compareThreatKeys({
  required bool aThreatened,
  required bool bThreatened,
  required int aBestRank,
  required int bBestRank,
  required int aAlertCount,
  required int bAlertCount,
  required DateTime? aSoonest,
  required DateTime? bSoonest,
  required String aNameLower,
  required String bNameLower,
}) {
  if (aThreatened != bThreatened) {
    return aThreatened ? -1 : 1;
  }

  if (aThreatened && bThreatened) {
    if (aBestRank != bBestRank) {
      return aBestRank.compareTo(bBestRank);
    }

    if (aAlertCount != bAlertCount) {
      return bAlertCount.compareTo(aAlertCount);
    }

    if (aSoonest != null && bSoonest != null) {
      final expCmp = aSoonest.compareTo(bSoonest);
      if (expCmp != 0) return expCmp;
    }
  }

  return aNameLower.compareTo(bNameLower);
}

({int bestRank, DateTime? soonest}) _summarizeFacilityAlerts(
    List<HazardAlert> alerts) {
  if (alerts.isEmpty) {
    return (bestRank: 4, soonest: null);
  }
  var bestRank = severityRank(alerts.first.severity);
  var soonest = alerts.first.expires;
  for (int i = 1; i < alerts.length; i++) {
    final alert = alerts[i];
    final rank = severityRank(alert.severity);
    if (rank < bestRank) {
      bestRank = rank;
    }
    if (alert.expires.isBefore(soonest)) {
      soonest = alert.expires;
    }
  }
  return (bestRank: bestRank, soonest: soonest);
}

/// Builds a pre-sorted list of [FacilitySearchEntry] records with cached threat sort keys
/// and pre-lowercased search fields (`name`, `state`, `county`, `code`).
List<FacilitySearchEntry> buildSortedFacilitySearchIndex(
  Iterable<Facility> facilities,
  Map<String, List<HazardAlert>> alertsByFacility,
) {
  final entries = <FacilitySearchEntry>[];
  for (final f in facilities) {
    final fAlerts = alertsByFacility[f.id] ?? const <HazardAlert>[];
    final isThreatened = fAlerts.isNotEmpty;
    final summary = _summarizeFacilityAlerts(fAlerts);
    entries.add(
      FacilitySearchEntry(
        facility: f,
        isThreatened: isThreatened,
        bestSeverityRank: summary.bestRank,
        alertCount: fAlerts.length,
        soonestExpiration: summary.soonest,
        nameLower: f.name.toLowerCase(),
        stateLower: f.state.toLowerCase(),
        countyLower: f.county?.toLowerCase(),
        codeLower: f.code?.toLowerCase(),
      ),
    );
  }

  entries.sort(
    (a, b) => _compareThreatKeys(
      aThreatened: a.isThreatened,
      bThreatened: b.isThreatened,
      aBestRank: a.bestSeverityRank,
      bBestRank: b.bestSeverityRank,
      aAlertCount: a.alertCount,
      bAlertCount: b.alertCount,
      aSoonest: a.soonestExpiration,
      bSoonest: b.soonestExpiration,
      aNameLower: a.nameLower,
      bNameLower: b.nameLower,
    ),
  );
  return entries;
}

class _FacilitySortKey {
  final Facility facility;
  final bool isThreatened;
  final int bestSeverityRank;
  final int alertCount;
  final DateTime? soonestExpiration;
  final String nameLower;

  const _FacilitySortKey({
    required this.facility,
    required this.isThreatened,
    required this.bestSeverityRank,
    required this.alertCount,
    required this.soonestExpiration,
    required this.nameLower,
  });
}

/// Sorts facilities so threatened sites appear first (by highest severity, alert count descending,
/// soonest expiration, and name), followed by nominal sites alphabetically.
List<Facility> sortFacilitiesByThreat(
  Iterable<Facility> facilities,
  Map<String, List<HazardAlert>> alertsByFacility,
) {
  final keyed = <_FacilitySortKey>[];
  for (final f in facilities) {
    final fAlerts = alertsByFacility[f.id] ?? const <HazardAlert>[];
    final summary = _summarizeFacilityAlerts(fAlerts);
    keyed.add(
      _FacilitySortKey(
        facility: f,
        isThreatened: fAlerts.isNotEmpty,
        bestSeverityRank: summary.bestRank,
        alertCount: fAlerts.length,
        soonestExpiration: summary.soonest,
        nameLower: f.name.toLowerCase(),
      ),
    );
  }

  keyed.sort(
    (a, b) => _compareThreatKeys(
      aThreatened: a.isThreatened,
      bThreatened: b.isThreatened,
      aBestRank: a.bestSeverityRank,
      bBestRank: b.bestSeverityRank,
      aAlertCount: a.alertCount,
      bAlertCount: b.alertCount,
      aSoonest: a.soonestExpiration,
      bSoonest: b.soonestExpiration,
      aNameLower: a.nameLower,
      bNameLower: b.nameLower,
    ),
  );
  return keyed.map((k) => k.facility).toList(growable: false);
}

/// Expands [bounds] on all four edges by [marginFraction] of its latitude/longitude span
/// (default 20%) while clamping safely to valid geographic bounds.
LatLngBounds expandBoundsByMargin(
  LatLngBounds bounds, {
  double marginFraction = 0.20,
}) {
  final latSpan = (bounds.north - bounds.south).abs();
  final south = (bounds.south - latSpan * marginFraction).clamp(-90.0, 90.0);
  final north = (bounds.north + latSpan * marginFraction).clamp(-90.0, 90.0);

  if (bounds.west > bounds.east) {
    return LatLngBounds(LatLng(south, -180.0), LatLng(north, 180.0));
  }
  final lonSpan = bounds.east - bounds.west;
  if (lonSpan >= 300.0) {
    return LatLngBounds(LatLng(south, -180.0), LatLng(north, 180.0));
  }
  final west = (bounds.west - lonSpan * marginFraction).clamp(-180.0, 180.0);
  final east = (bounds.east + lonSpan * marginFraction).clamp(-180.0, 180.0);
  return LatLngBounds(LatLng(south, west), LatLng(north, east));
}

/// Tests whether geographic coordinate ([lat], [lon]) lies within [bufferedBounds].
bool isPointInBufferedBounds(
    double lat, double lon, LatLngBounds bufferedBounds) {
  if (lat < bufferedBounds.south || lat > bufferedBounds.north) {
    return false;
  }
  if (bufferedBounds.west <= bufferedBounds.east) {
    return lon >= bufferedBounds.west && lon <= bufferedBounds.east;
  }
  return lon >= bufferedBounds.west || lon <= bufferedBounds.east;
}

/// Parsed polygon ring data associated with a [HazardAlert].
class AlertPolygonData {
  final HazardAlert alert;
  final List<LatLng> outerRing;
  final List<List<LatLng>> holes;

  const AlertPolygonData({
    required this.alert,
    required this.outerRing,
    this.holes = const [],
  });
}

List<LatLng> _parseRing(List<dynamic> ring) {
  final points = <LatLng>[];
  for (final pt in ring) {
    if (pt is List && pt.length >= 2 && pt[0] is num && pt[1] is num) {
      points.add(LatLng((pt[1] as num).toDouble(), (pt[0] as num).toDouble()));
    }
  }
  return points;
}

AlertPolygonData? _polygonDataFromRings(
    HazardAlert alert, List<dynamic> rings) {
  if (rings.isEmpty || rings[0] is! List) return null;
  final outer = _parseRing(rings[0] as List);
  if (outer.length < 3) return null;

  final holes = <List<LatLng>>[];
  for (int i = 1; i < rings.length; i++) {
    if (rings[i] is List) {
      final hole = _parseRing(rings[i] as List);
      if (hole.length >= 3) {
        holes.add(hole);
      }
    }
  }
  return AlertPolygonData(alert: alert, outerRing: outer, holes: holes);
}

/// Extracts a valid GeoJSON Point coordinate (`[lon, lat]`) from an alert's geometry.
/// Returns null if geometry is absent, not a `Point`, or has malformed/out-of-range coordinates.
LatLng? extractPointForAlert(HazardAlert alert) {
  final geom = alert.geometry;
  if (geom == null) return null;

  if (geom['type']?.toString() != 'Point') return null;

  final coords = geom['coordinates'];
  if (coords is! List || coords.length < 2) return null;
  if (coords[0] is! num || coords[1] is! num) return null;

  final lon = (coords[0] as num).toDouble();
  final lat = (coords[1] as num).toDouble();
  if (!lat.isFinite || !lon.isFinite) return null;
  if (lat < -90.0 || lat > 90.0 || lon < -180.0 || lon > 180.0) return null;

  return LatLng(lat, lon);
}

/// Returns a lightweight category icon for a point-geometry hazard marker based on
/// source feed and event title.
IconData pointHazardIcon(HazardAlert alert) {
  final feed = alert.sourceFeed.trim().toLowerCase();
  final event = alert.event.trim().toLowerCase();

  if (feed == 'usgs' ||
      event.contains('earthquake') ||
      event.contains('seismic')) {
    return Icons.monitor_heart;
  }
  if (feed == 'tsunami' || event.contains('tsunami')) {
    return Icons.tsunami;
  }
  if (feed == 'nifc' || event.contains('wildfire') || event.contains('fire')) {
    return Icons.local_fire_department;
  }
  if (feed == 'rivers' ||
      feed == 'tides' ||
      feed == 'ndbc' ||
      event.contains('flood') ||
      event.contains('river') ||
      event.contains('coastal') ||
      event.contains('marine')) {
    return Icons.waves;
  }
  if (feed == 'gdelt' ||
      event.contains('news') ||
      event.contains('outage') ||
      event.contains('utility')) {
    return Icons.newspaper;
  }
  return Icons.crisis_alert;
}

/// Extracts all renderable/testable polygon rings from an alert's GeoJSON geometry.
List<AlertPolygonData> extractPolygonsForAlert(HazardAlert alert) {
  final geom = alert.geometry;
  if (geom == null) return const [];

  final type = geom['type']?.toString();
  final coords = geom['coordinates'];
  if (coords is! List) return const [];

  final result = <AlertPolygonData>[];
  try {
    if (type == 'Polygon') {
      final polygon = _polygonDataFromRings(alert, coords);
      if (polygon != null) result.add(polygon);
    } else if (type == 'MultiPolygon') {
      for (final poly in coords) {
        if (poly is List) {
          final polygon = _polygonDataFromRings(alert, poly);
          if (polygon != null) result.add(polygon);
        }
      }
    }
  } catch (_) {}

  return result;
}

/// Standard ray-casting point-in-ring test.
bool isPointInRing(LatLng point, List<LatLng> ring) {
  if (ring.length < 3) return false;
  var inside = false;
  final px = point.longitude;
  final py = point.latitude;

  for (int i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    final xi = ring[i].longitude;
    final yi = ring[i].latitude;
    final xj = ring[j].longitude;
    final yj = ring[j].latitude;

    final intersects = ((yi > py) != (yj > py)) &&
        (px <
            (xj - xi) * (py - yi) / ((yj - yi) == 0 ? 1e-12 : (yj - yi)) + xi);
    if (intersects) {
      inside = !inside;
    }
  }
  return inside;
}

/// Tests whether [point] lies inside [outerRing] and outside all [holes].
bool isPointInPolygon(
    LatLng point, List<LatLng> outerRing, List<List<LatLng>> holes) {
  if (!isPointInRing(point, outerRing)) return false;
  for (final hole in holes) {
    if (isPointInRing(point, hole)) return false;
  }
  return true;
}

/// Finds all unique alerts whose rendered polygon contains [point] or whose rendered
/// Point geometry lies within [pointHitRadiusMeters] of [point], ordered by priority.
List<HazardAlert> findAlertsAtPoint(
  LatLng point,
  Iterable<HazardAlert> alerts, {
  double pointHitRadiusMeters = 0.0,
}) {
  const distance = Distance();
  final matchedById = <String, HazardAlert>{};
  for (final alert in alerts) {
    if (matchedById.containsKey(alert.id)) continue;

    final alertPoint = extractPointForAlert(alert);
    if (alertPoint != null && pointHitRadiusMeters >= 0.0) {
      final meters = distance.as(LengthUnit.Meter, point, alertPoint);
      if (meters <= pointHitRadiusMeters) {
        matchedById[alert.id] = alert;
        continue;
      }
    }

    final polygons = extractPolygonsForAlert(alert);
    for (final poly in polygons) {
      if (isPointInPolygon(point, poly.outerRing, poly.holes)) {
        matchedById[alert.id] = alert;
        break;
      }
    }
  }
  return sortAlertsByPriority(matchedById.values);
}

/// Computes camera bounds for an alert using its GeoJSON geometry, falling back to impacted facilities.
LatLngBounds? computeAlertBounds(HazardAlert alert, List<Facility> facilities) {
  final points = <LatLng>[];
  final alertPoint = extractPointForAlert(alert);
  if (alertPoint != null) {
    points.add(alertPoint);
  } else if (alert.geometry != null) {
    for (final poly in extractPolygonsForAlert(alert)) {
      points.addAll(poly.outerRing);
    }
  }

  if (points.isEmpty && alert.affectedFacilityIds.isNotEmpty) {
    final facilityById = {for (final f in facilities) f.id: f};
    for (final id in alert.affectedFacilityIds) {
      final f = facilityById[id];
      if (f != null) {
        points.add(LatLng(f.lat, f.lon));
      }
    }
  }

  if (points.isEmpty) return null;
  return LatLngBounds.fromPoints(points);
}

/// Request payload emitted to focus the Command Map camera on a specific facility or alert.
class MapFocusRequest {
  final int id;
  final Facility? facility;
  final HazardAlert? alert;
  final List<Facility> facilities;

  const MapFocusRequest({
    required this.id,
    this.facility,
    this.alert,
    this.facilities = const [],
  });
}
