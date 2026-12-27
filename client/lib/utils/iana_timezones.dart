// client/lib/utils/iana_timezones.dart
// Curated IANA timezone catalog and safe device timezone detection for Quiet Hours,
// kept in parity with web/src/admin/settings_alerts.js.

import 'dart:io';
import 'package:flutter/foundation.dart';

const String defaultQuietHoursTimeZone = 'America/New_York';

class IanaTimeZoneOption {
  final String value;
  final String label;

  const IanaTimeZoneOption({
    required this.value,
    required this.label,
  });
}

/// Curated IANA timezone list matching web/src/admin/settings_alerts.js.
const List<IanaTimeZoneOption> curatedIanaTimeZones = [
  IanaTimeZoneOption(value: 'America/New_York', label: 'America/New_York (ET)'),
  IanaTimeZoneOption(value: 'America/Chicago', label: 'America/Chicago (CT)'),
  IanaTimeZoneOption(value: 'America/Denver', label: 'America/Denver (MT)'),
  IanaTimeZoneOption(value: 'America/Phoenix', label: 'America/Phoenix (MST)'),
  IanaTimeZoneOption(
      value: 'America/Los_Angeles', label: 'America/Los_Angeles (PT)'),
  IanaTimeZoneOption(
      value: 'America/Anchorage', label: 'America/Anchorage (AKT)'),
  IanaTimeZoneOption(value: 'America/Adak', label: 'America/Adak (HST/HDT)'),
  IanaTimeZoneOption(
      value: 'Pacific/Honolulu', label: 'Pacific/Honolulu (HST)'),
  IanaTimeZoneOption(
      value: 'America/Puerto_Rico', label: 'America/Puerto_Rico (AST)'),
  IanaTimeZoneOption(value: 'UTC', label: 'UTC'),
  IanaTimeZoneOption(value: 'Europe/London', label: 'Europe/London (GMT/BST)'),
  IanaTimeZoneOption(value: 'Europe/Berlin', label: 'Europe/Berlin (CET)'),
  IanaTimeZoneOption(value: 'Asia/Tokyo', label: 'Asia/Tokyo (JST)'),
  IanaTimeZoneOption(
      value: 'Australia/Sydney', label: 'Australia/Sydney (AET)'),
];

const Map<String, String> _ianaAliases = {
  'us/eastern': 'America/New_York',
  'us/central': 'America/Chicago',
  'us/mountain': 'America/Denver',
  'us/arizona': 'America/Phoenix',
  'us/pacific': 'America/Los_Angeles',
  'us/alaska': 'America/Anchorage',
  'us/aleutian': 'America/Adak',
  'america/atka': 'America/Adak',
  'us/hawaii': 'Pacific/Honolulu',
  'etc/utc': 'UTC',
  'etc/gmt': 'UTC',
  'etc/greenwich': 'UTC',
  'gmt': 'UTC',
  'utc': 'UTC',
  'europe/dublin': 'Europe/London',
  'uk': 'Europe/London',
  'japan': 'Asia/Tokyo',
  'australia/canberra': 'Australia/Sydney',
  'australia/nsw': 'Australia/Sydney',
};

/// Returns the timezone options list, prepending [currentTimeZone] if it is a
/// custom IANA zone returned by the server outside [curatedIanaTimeZones].
List<IanaTimeZoneOption> buildTimeZoneOptions(String currentTimeZone) {
  final trimmed = currentTimeZone.trim();
  final effective = trimmed.isNotEmpty ? trimmed : defaultQuietHoursTimeZone;
  final exists = curatedIanaTimeZones.any((opt) => opt.value == effective);
  if (exists) {
    return curatedIanaTimeZones;
  }
  return [
    IanaTimeZoneOption(value: effective, label: effective),
    ...curatedIanaTimeZones,
  ];
}

/// Returns the display label for [timeZone], falling back to the raw IANA ID
/// for custom timezones outside the curated list.
String labelForTimeZone(String timeZone) {
  final trimmed = timeZone.trim();
  if (trimmed.isEmpty) return labelForTimeZone(defaultQuietHoursTimeZone);
  for (final opt in curatedIanaTimeZones) {
    if (opt.value == trimmed) return opt.label;
  }
  return trimmed;
}

class DeviceTimeZoneDetector {
  /// Optional override for deterministic unit and widget tests.
  @visibleForTesting
  static String? Function()? overrideForTesting;

  /// Attempts to read the local device timezone and map it to a supported IANA
  /// timezone string. Returns null if lookup fails or the offset is unrecognized.
  static String? detect() {
    if (overrideForTesting != null) {
      return overrideForTesting!();
    }

    try {
      String? envTz;
      if (!kIsWeb) {
        final rawEnv = Platform.environment['TZ']?.trim();
        if (rawEnv != null && rawEnv.isNotEmpty) {
          envTz = rawEnv.startsWith(':') ? rawEnv.substring(1).trim() : rawEnv;
        }
      }

      if (envTz != null && envTz.isNotEmpty) {
        final fromEnv = resolveDeviceTimeZone(rawZoneName: envTz);
        if (fromEnv != null) return fromEnv;
      }

      final now = DateTime.now();
      final janOffset = DateTime(now.year, 1, 1).timeZoneOffset;
      final julOffset = DateTime(now.year, 7, 1).timeZoneOffset;
      final observesDst = janOffset != julOffset;
      final standardOffset = janOffset <= julOffset ? janOffset : julOffset;

      return resolveDeviceTimeZone(
        rawZoneName: now.timeZoneName,
        offset: now.timeZoneOffset,
        standardOffset: standardOffset,
        observesDst: observesDst,
      );
    } catch (_) {
      return null;
    }
  }
}

/// Maps a raw platform timezone name and/or UTC offset to a supported IANA
/// timezone string. Returns null if the input cannot be safely resolved.
String? resolveDeviceTimeZone({
  String? rawZoneName,
  Duration? offset,
  Duration? standardOffset,
  bool? observesDst,
}) {
  final raw = (rawZoneName ?? '').trim();
  final normalized = raw.startsWith(':') ? raw.substring(1).trim() : raw;
  final lower = normalized.toLowerCase();

  if (normalized.isNotEmpty) {
    // 1. Direct match against curated IANA zones (case-insensitive).
    for (final opt in curatedIanaTimeZones) {
      if (opt.value.toLowerCase() == lower) {
        return opt.value;
      }
    }

    // 2. Canonical alias match (e.g., US/Alaska -> America/Anchorage).
    final aliased = _ianaAliases[lower];
    if (aliased != null) {
      if (lower == 'gmt' && observesDst == true) {
        return 'Europe/London';
      }
      return aliased;
    }

    // 3. Preserve valid-looking IANA Area/Location identifiers returned by OS.
    if (RegExp(r'^[A-Za-z_]+/[A-Za-z0-9_+\-]+(/[A-Za-z0-9_+\-]+)?$')
        .hasMatch(normalized)) {
      return normalized;
    }

    // 4. Common platform abbreviations and Windows timezone display names.
    final effectiveOffsetMinutes = (standardOffset ?? offset)?.inMinutes;
    switch (lower) {
      case 'est':
      case 'edt':
      case 'eastern standard time':
      case 'eastern daylight time':
        if (effectiveOffsetMinutes == null ||
            effectiveOffsetMinutes == -300 ||
            effectiveOffsetMinutes == -240) {
          return 'America/New_York';
        }
        break;
      case 'cst':
      case 'cdt':
      case 'central standard time':
      case 'central daylight time':
        // Disambiguate US Central (-6/-5) from China Standard Time (+8).
        if (effectiveOffsetMinutes == null ||
            effectiveOffsetMinutes == -360 ||
            effectiveOffsetMinutes == -300) {
          return 'America/Chicago';
        }
        break;
      case 'us mountain standard time':
        return 'America/Phoenix';
      case 'mst':
      case 'mdt':
      case 'mountain standard time':
      case 'mountain daylight time':
        if (observesDst == false) {
          return 'America/Phoenix';
        }
        if (effectiveOffsetMinutes == null ||
            effectiveOffsetMinutes == -420 ||
            effectiveOffsetMinutes == -360) {
          return 'America/Denver';
        }
        break;
      case 'pst':
      case 'pdt':
      case 'pacific standard time':
      case 'pacific daylight time':
        if (effectiveOffsetMinutes == null ||
            effectiveOffsetMinutes == -480 ||
            effectiveOffsetMinutes == -420) {
          return 'America/Los_Angeles';
        }
        break;
      case 'akst':
      case 'akdt':
      case 'akt':
      case 'alaskan standard time':
      case 'alaskan daylight time':
      case 'alaska standard time':
      case 'alaska daylight time':
        return 'America/Anchorage';
      case 'hadt':
      case 'hdt':
      case 'aleutian standard time':
      case 'aleutian daylight time':
        return 'America/Adak';
      case 'hst':
      case 'hast':
      case 'hawaiian standard time':
      case 'hawaii-aleutian standard time':
        return observesDst == true ? 'America/Adak' : 'Pacific/Honolulu';
      case 'ast':
      case 'atlantic standard time':
        if (effectiveOffsetMinutes == null || effectiveOffsetMinutes == -240) {
          return 'America/Puerto_Rico';
        }
        break;
      case 'bst':
      case 'british summer time':
      case 'gmt standard time':
        return 'Europe/London';
      case 'cet':
      case 'cest':
      case 'central european standard time':
      case 'central european summer time':
      case 'w. europe standard time':
        return 'Europe/Berlin';
      case 'jst':
      case 'tokyo standard time':
      case 'japan standard time':
        return 'Asia/Tokyo';
      case 'aest':
      case 'aedt':
      case 'aus eastern standard time':
        return 'Australia/Sydney';
    }
  }

  // 5. Fallback to standard UTC offset + DST observation.
  final baseOffset = standardOffset ?? offset;
  if (baseOffset == null) return null;
  final minutes = baseOffset.inMinutes;
  switch (minutes) {
    case -600: // UTC-10
      return observesDst == true ? 'America/Adak' : 'Pacific/Honolulu';
    case -540: // UTC-9
      return 'America/Anchorage';
    case -480: // UTC-8
      return 'America/Los_Angeles';
    case -420: // UTC-7
      return observesDst == false ? 'America/Phoenix' : 'America/Denver';
    case -360: // UTC-6
      return 'America/Chicago';
    case -300: // UTC-5
      return 'America/New_York';
    case -240: // UTC-4
      return observesDst == false ? 'America/Puerto_Rico' : 'America/New_York';
    case 0: // UTC+0
      return observesDst == true ? 'Europe/London' : 'UTC';
    case 60: // UTC+1
      return 'Europe/Berlin';
    case 540: // UTC+9
      return 'Asia/Tokyo';
    case 600: // UTC+10
      return 'Australia/Sydney';
    default:
      return null;
  }
}
