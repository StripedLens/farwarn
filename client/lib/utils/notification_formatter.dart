// client/lib/utils/notification_formatter.dart
// Pure, unit-testable notification presentation, icon/color mapping,
// sentence-case normalization, and multi-zone consolidation helpers.

import 'package:material_ui/material_ui.dart';
import '../design_tokens.g.dart';
import '../models/alert.dart';
import '../models/alert_tier.dart';
import '../models/facility.dart';
import 'quiet_hours_gate.dart';

class ConsolidatedHazardNotification {
  final String hazardKey;
  final HazardAlert primaryAlert;
  final List<HazardAlert> alerts;
  final List<String> facilityIds;
  final DateTime earliestEffective;
  final DateTime latestExpires;
  final int zoneCount;

  const ConsolidatedHazardNotification({
    required this.hazardKey,
    required this.primaryAlert,
    required this.alerts,
    required this.facilityIds,
    required this.earliestEffective,
    required this.latestExpires,
    required this.zoneCount,
  });
}

const Set<String> _preservedAcronyms = {
  'NWS',
  'NOAA',
  'SPC',
  'WPC',
  'NHC',
  'USGS',
  'NIFC',
  'IPAWS',
  'FEMA',
  'SWPC',
  'EST',
  'EDT',
  'CST',
  'CDT',
  'MST',
  'MDT',
  'PST',
  'PDT',
  'UTC',
  'AKST',
  'HST',
  'MPH',
  'KT',
  'AQI',
  'PM2.5',
  'PM10',
  'USA',
  'US',
  'AL',
  'AK',
  'AZ',
  'AR',
  'CA',
  'CO',
  'CT',
  'DE',
  'FL',
  'GA',
  'IA',
  'IL',
  'KS',
  'KY',
  'LA',
  'MD',
  'MA',
  'MI',
  'MN',
  'MS',
  'MO',
  'MT',
  'NE',
  'NV',
  'NH',
  'NJ',
  'NM',
  'NY',
  'NC',
  'ND',
  'OH',
  'OK',
  'PA',
  'RI',
  'SC',
  'SD',
  'TN',
  'TX',
  'UT',
  'VT',
  'VA',
  'WA',
  'WV',
  'WI',
  'WY',
};

/// Deterministic slug matching server `normalizeHazardTag(eventName)`.
String normalizeHazardKey(String eventName) {
  final cleaned = eventName
      .trim()
      .toLowerCase()
      .replaceFirst(
          RegExp(
              r'^(new|extended|all-clear|cancelled|hazard alert|reminder):?\s*'),
          '')
      .replaceAll(RegExp(r'[^a-z0-9]+'), '_')
      .replaceAll(RegExp(r'^_+|_+$'), '');
  final slug = cleaned.isEmpty
      ? 'alert'
      : (cleaned.length > 40 ? cleaned.substring(0, 40) : cleaned);
  return 'hazard_$slug';
}

/// Deterministic 31-bit signed int (FNV-1a), never 0 (reserved for group summary).
int stableHazardNotificationId(String hazardKey) {
  var hash = 0x811c9dc5;
  for (final code in hazardKey.codeUnits) {
    hash ^= code;
    hash = (hash * 0x01000193) & 0x7fffffff;
  }
  return hash == 0 ? 1 : hash;
}

/// Maps an alert to one of the 10 monochrome Android vector drawable names.
String resolveHazardIconResource(HazardAlert alert) {
  final dtype = alert.dispatchType.toLowerCase();
  if (dtype == 'all-clear' || dtype == 'all_clear' || dtype == 'ended') {
    return 'ic_hazard_allclear';
  }
  final ev = alert.event.toLowerCase();
  final src = alert.sourceFeed.toLowerCase();
  if (ev.contains('tornado') ||
      ev.contains('funnel') ||
      ev.contains('severe thunderstorm')) {
    return 'ic_hazard_tornado';
  }
  if (ev.contains('tsunami') ||
      ev.contains('flood') ||
      ev.contains('tide') ||
      ev.contains('surge')) {
    return 'ic_hazard_flood';
  }
  if (ev.contains('hurricane') ||
      ev.contains('tropical') ||
      ev.contains('cyclone') ||
      ev.contains('disturbance') ||
      src == 'nhc') {
    return 'ic_hazard_tropical';
  }
  if (ev.contains('fire') || ev.contains('red flag') || src == 'nifc') {
    return 'ic_hazard_fire';
  }
  if (ev.contains('earthquake') || ev.contains('seismic') || src == 'usgs') {
    return 'ic_hazard_quake';
  }
  if (ev.contains('blizzard') ||
      ev.contains('winter') ||
      ev.contains('ice') ||
      ev.contains('freeze') ||
      ev.contains('frost') ||
      ev.contains('snow')) {
    return 'ic_hazard_winter';
  }
  if (ev.contains('wind') || ev.contains('gale') || ev.contains('marine')) {
    return 'ic_hazard_wind';
  }
  if (ev.contains('rainfall') || ev.contains('rain') || src == 'wpc') {
    return 'ic_hazard_rain';
  }
  if (ev.contains('air') ||
      ev.contains('smoke') ||
      ev.contains('heat') ||
      ev.contains('geomagnetic') ||
      src == 'airnow' ||
      src == 'space') {
    return 'ic_hazard_air';
  }
  return 'ic_stat_region_alerts';
}

/// Level-based accent color matching server `LEVEL_ACCENT_COLORS`.
Color resolveLevelAccentColor(AlertTierKey level, String dispatchType) {
  final dtype = dispatchType.toLowerCase();
  if (dtype == 'all-clear' || dtype == 'all_clear' || dtype == 'ended') {
    return AppThemeTokens.accentHealthy; // Emerald
  }
  switch (level) {
    case AlertTierKey.critical:
      return AppThemeTokens.alertRed; // Critical Crimson
    case AlertTierKey.urgent:
      return AppThemeTokens.levelUrgent; // Yellow-orange
    case AlertTierKey.standard:
      return AppThemeTokens.levelStandard; // Blue
    case AlertTierKey.subtle:
      return AppThemeTokens.levelSubtle; // Grey-green
    case AlertTierKey.off:
      return AppThemeTokens.levelOff;
  }
}

/// Converts ALL-CAPS NWS headlines to clean sentence case while preserving acronyms.
String normalizeHeadlineCase(String raw) {
  final text = raw.replaceAll(RegExp(r'\s+'), ' ').trim();
  if (text.isEmpty) return '';
  final letters = text.replaceAll(RegExp(r'[^a-zA-Z]'), '');
  if (letters.length < 12) return text;
  final upperCount = RegExp(r'[A-Z]').allMatches(letters).length;
  if (upperCount / letters.length < 0.72) return text;

  final lower = text.toLowerCase();
  final wordRegex = RegExp(r'[a-zA-Z][a-zA-Z0-9.]*');
  var isFirst = true;
  return lower.replaceAllMapped(wordRegex, (match) {
    final word = match.group(0)!;
    final up = word.toUpperCase();
    final result = _preservedAcronyms.contains(up)
        ? up
        : (isFirst ? '${word[0].toUpperCase()}${word.substring(1)}' : word);
    isFirst = false;
    return result;
  });
}

/// Groups overlapping zone alerts sharing the same normalized hazard key.
///
/// When [effectiveTierResolver] and/or [baseTierResolver] are provided, each
/// group's [ConsolidatedHazardNotification.primaryAlert] is selected by highest
/// effective tier first, then highest base tier, then [HazardAlert.isExtreme],
/// then longest headline.
List<ConsolidatedHazardNotification> consolidateAlertsByHazard(
  List<HazardAlert> alerts, {
  AlertTierKey Function(HazardAlert alert)? effectiveTierResolver,
  AlertTierKey Function(HazardAlert alert)? baseTierResolver,
}) {
  final grouped = <String, List<HazardAlert>>{};
  for (final alert in alerts) {
    final key = normalizeHazardKey(alert.event);
    grouped.putIfAbsent(key, () => []).add(alert);
  }

  bool isBetterPrimary(HazardAlert candidate, HazardAlert current) {
    if (effectiveTierResolver != null) {
      final cEff = alertTierRank(effectiveTierResolver(candidate));
      final pEff = alertTierRank(effectiveTierResolver(current));
      if (cEff != pEff) return cEff > pEff;
    }
    if (baseTierResolver != null) {
      final cBase = alertTierRank(baseTierResolver(candidate));
      final pBase = alertTierRank(baseTierResolver(current));
      if (cBase != pBase) return cBase > pBase;
    }
    if (candidate.isExtreme != current.isExtreme) {
      return candidate.isExtreme;
    }
    return (candidate.headline?.length ?? 0) > (current.headline?.length ?? 0);
  }

  final results = <ConsolidatedHazardNotification>[];
  for (final entry in grouped.entries) {
    final list = entry.value;
    var primary = list.first;
    var earliest = primary.effective;
    var latest = primary.expires;
    final facSet = <String>{};

    for (final a in list) {
      if (a.effective.isBefore(earliest)) earliest = a.effective;
      if (a.expires.isAfter(latest)) latest = a.expires;
      facSet.addAll(a.affectedFacilityIds.where((id) => id.isNotEmpty));
      if (!identical(a, primary) && isBetterPrimary(a, primary)) {
        primary = a;
      }
    }

    results.add(ConsolidatedHazardNotification(
      hazardKey: entry.key,
      primaryAlert: primary,
      alerts: list,
      facilityIds: facSet.toList(),
      earliestEffective: earliest,
      latestExpires: latest,
      zoneCount: list.length,
    ));
  }
  return results;
}

String _localTzAbbr(DateTime d) {
  final tz = d.toLocal().timeZoneName.trim();
  return tz.isEmpty ? 'UTC' : tz;
}

String _formatClockTime(DateTime d, {bool includeZone = false}) {
  final local = d.toLocal();
  final h =
      local.hour == 0 ? 12 : (local.hour > 12 ? local.hour - 12 : local.hour);
  final p = local.hour >= 12 ? 'PM' : 'AM';
  final base = local.minute == 0
      ? '$h $p'
      : '$h:${local.minute.toString().padLeft(2, '0')} $p';
  return includeZone ? '$base ${_localTzAbbr(local)}' : base;
}

String _formatShortWindow(DateTime start, DateTime end) {
  final s = start.toLocal();
  final e = end.toLocal();
  final tz = _localTzAbbr(e);
  final sameDay = s.year == e.year && s.month == e.month && s.day == e.day;
  if (sameDay) {
    return '${s.month}/${s.day} ${_formatClockTime(s)} – ${_formatClockTime(e)} $tz';
  }
  return '${s.month}/${s.day} ${_formatClockTime(s)} – ${e.month}/${e.day} ${_formatClockTime(e)} $tz';
}

String _formatRemaining(DateTime end, DateTime now) {
  final diff = end.difference(now);
  if (diff.isNegative || diff.inMinutes < 1) return 'ending soon';
  if (diff.inHours < 1) return '${diff.inMinutes}m left';
  final h = diff.inHours;
  final m = diff.inMinutes % 60;
  return m > 0 ? '${h}h ${m}m left' : '${h}h left';
}

String _resolveFacilityLabel(String id, Map<String, Facility> facById) {
  final fac = facById[id];
  if (fac == null) return id;
  final locParts = [fac.county, fac.state]
      .where((s) => s != null && s.trim().isNotEmpty)
      .map((s) => s!.trim())
      .toList();
  return locParts.isEmpty ? fac.name : '${fac.name} (${locParts.join(', ')})';
}

/// Clean collapsed notification body (no blank-line ellipsis truncation).
String formatCollapsedBody({
  required ConsolidatedHazardNotification group,
  required List<String> facilityNames,
  required String fallbackHeadline,
}) {
  final facSummary = facilityNames.isEmpty
      ? ''
      : (facilityNames.length > 2
          ? '${facilityNames.take(2).join(', ')} +${facilityNames.length - 2} more'
          : facilityNames.join(', '));
  final untilText =
      'Until ${_formatClockTime(group.latestExpires, includeZone: true)}';
  final prefix = [if (facSummary.isNotEmpty) facSummary, untilText].join(' · ');
  final cleanHeadline = normalizeHeadlineCase(fallbackHeadline);
  if (cleanHeadline.isEmpty) return prefix;
  return '$prefix — $cleanHeadline';
}

/// Rich expanded `BigTextStyleInformation` body revealing facilities, window, area, details, and action.
String formatExpandedBigText({
  required ConsolidatedHazardNotification group,
  required Map<String, Facility> facilitiesById,
  required List<String> fallbackFacilityNames,
  DateTime? now,
}) {
  final lines = <String>[];
  final refNow = now ?? DateTime.now();
  final primary = group.primaryAlert;

  final facLabels = group.facilityIds.isNotEmpty
      ? group.facilityIds
          .map((id) => _resolveFacilityLabel(id, facilitiesById))
          .toList()
      : fallbackFacilityNames;

  if (facLabels.isNotEmpty) {
    lines.add('Affected Facilities (${facLabels.length}):');
    for (final label in facLabels.take(8)) {
      lines.add('• $label');
    }
    if (facLabels.length > 8) {
      lines.add('• +${facLabels.length - 8} more facilities');
    }
    lines.add('');
  }

  lines.add(
      'Window: ${_formatShortWindow(group.earliestEffective, group.latestExpires)} (${_formatRemaining(group.latestExpires, refNow)})');

  if (primary.isTornadoEmergency) {
    lines.add('Verification: TORNADO EMERGENCY');
  } else if (primary.isTornadoVerified) {
    lines.add('Verification: VERIFIED: Spotted on Ground');
  } else if (primary.isTornadoRadar) {
    lines.add('Verification: RADAR: Rotation Indicated');
  }

  final telemParts = <String>[];
  if (primary.maxHailSize != null) {
    final hailLabel =
        primary.hailLabel != null ? ' (${primary.hailLabel})' : '';
    telemParts.add('Max Hail: ${primary.maxHailSize}$hailLabel');
  }
  if (primary.maxWindGust != null) {
    telemParts.add('Max Wind: ${primary.maxWindGust}');
  }
  if (telemParts.isNotEmpty) {
    lines.add('Telemetry: ${telemParts.join(' · ')}');
  }

  final area = (primary.areaDesc ?? '').trim();
  if (area.isNotEmpty) {
    final zoneSuffix =
        group.zoneCount > 1 ? ' (${group.zoneCount} zones consolidated)' : '';
    lines.add('Area: ${normalizeHeadlineCase(area)}$zoneSuffix');
  } else if (group.zoneCount > 1) {
    lines.add('Zones: ${group.zoneCount} overlapping zones consolidated');
  }

  final rawDetails = (primary.headline ?? primary.description ?? '').trim();
  final cleanDetails = normalizeHeadlineCase(rawDetails);
  if (cleanDetails.isNotEmpty) {
    lines.add('Details: $cleanDetails');
  }

  final instr = (primary.instruction ?? '').trim();
  if (instr.isNotEmpty) {
    final shortInstr = normalizeHeadlineCase(
        instr.length > 220 ? '${instr.substring(0, 217)}...' : instr);
    lines.add('Action: $shortInstr');
  }

  return lines.join('\n');
}
