// client/lib/utils/quiet_hours_gate.dart
// Deterministic quiet-hours and snooze gating matching server/src/config.js
// (`resolveQuietHoursAndSnoozeGate`) and server/src/engine/time.js (`isInQuietHours`).

// The full list: the default one lacks names browsers use, such as America/Indianapolis.
import 'package:timezone/data/latest_all.dart' as tzdata;
import 'package:timezone/timezone.dart' as tz;

import '../models/alert_tier.dart';
import '../models/unified_settings.dart';
import 'iana_timezones.dart';

bool _timeZonesInitialized = false;

void _ensureTimeZonesInitialized() {
  if (_timeZonesInitialized) return;
  tzdata.initializeTimeZones();
  _timeZonesInitialized = true;
}

/// Numeric severity rank for comparing alert tiers (`off` lowest, `critical` highest).
int alertTierRank(AlertTierKey key) {
  switch (key) {
    case AlertTierKey.off:
      return 0;
    case AlertTierKey.subtle:
      return 1;
    case AlertTierKey.standard:
      return 2;
    case AlertTierKey.urgent:
      return 3;
    case AlertTierKey.critical:
      return 4;
  }
}

/// Parses an `"HH:mm"` time string into minutes since midnight,
/// matching `parseTimeToMinutes` in `server/src/engine/time.js`.
int parseTimeToMinutes(String? timeStr, int defaultMinutes) {
  if (timeStr == null || timeStr.isEmpty) return defaultMinutes;
  final parts = timeStr.split(':');
  if (parts.length < 2 || parts[0].trim().isEmpty || parts[1].trim().isEmpty) {
    return defaultMinutes;
  }
  final h = num.tryParse(parts[0].trim());
  final m = num.tryParse(parts[1].trim());
  if (h == null || m == null || h.isNaN || m.isNaN) return defaultMinutes;
  return ((h.toInt() % 24) * 60) + m.toInt();
}

/// Evaluates whether [now] falls inside [quietHours] in the account's IANA [timeZone].
/// Fails open (`false`) if [timeZone] is unknown or cannot be resolved.
bool isInQuietHours(
  DateTime now, {
  required QuietHoursConfig quietHours,
  String? timeZone,
}) {
  if (!quietHours.enabled) return false;

  final startM = parseTimeToMinutes(quietHours.startTime, 20 * 60);
  final endM = parseTimeToMinutes(quietHours.endTime, 8 * 60);
  if (startM == endM) return false;

  final rawTz = (timeZone ?? '').trim();
  final effectiveTz = rawTz.isNotEmpty ? rawTz : defaultQuietHoursTimeZone;

  tz.TZDateTime local;
  try {
    _ensureTimeZonesInitialized();
    final location = tz.getLocation(effectiveTz);
    local = tz.TZDateTime.from(now.toUtc(), location);
  } catch (_) {
    // Fail open on unknown or unreadable timezone identifiers.
    return false;
  }

  final rawMinutes = local.hour * 60 + local.minute;
  final isOvernight = startM > endM;
  return isOvernight
      ? (rawMinutes >= startM || rawMinutes < endM)
      : (rawMinutes >= startM && rawMinutes < endM);
}

class QuietHoursGateDecision {
  final AlertTierKey effectiveLevel;
  final bool suppressedBySnooze;
  final bool suppressedByQuietHours;
  final bool steppedDownByQuietHours;
  final bool inQuietHours;

  const QuietHoursGateDecision({
    required this.effectiveLevel,
    required this.suppressedBySnooze,
    required this.suppressedByQuietHours,
    required this.steppedDownByQuietHours,
    required this.inQuietHours,
  });
}

/// Mirrors `resolveQuietHoursAndSnoozeGate` in `server/src/config.js`.
///
/// - Keeps `AlertTierKey.off` as `off`.
/// - During active snooze (`snoozeUntilIso` strictly in the future), steps down
///   to `AlertTierKey.subtle` unless `initialLevel == critical` and
///   `snoozeCriticalBypass` is `true`.
/// - During active quiet hours (`quietHours.enabled == true` and current time in
///   account IANA `timeZone` inside `startTime`–`endTime`), steps down to
///   `AlertTierKey.subtle` unless `quietHours.bypassLevels` contains the tier.
QuietHoursGateDecision resolveQuietHoursAndSnoozeGate(
  AlertTierKey initialLevel, {
  QuietHoursConfig? quietHours,
  String? timeZone,
  String? snoozeUntilIso,
  bool snoozeCriticalBypass = true,
  DateTime? now,
}) {
  if (initialLevel == AlertTierKey.off) {
    return const QuietHoursGateDecision(
      effectiveLevel: AlertTierKey.off,
      suppressedBySnooze: false,
      suppressedByQuietHours: false,
      steppedDownByQuietHours: false,
      inQuietHours: false,
    );
  }

  final nowUtc = (now ?? DateTime.now()).toUtc();
  var effectiveLevel = initialLevel;
  var suppressedBySnooze = false;
  var suppressedByQuietHours = false;
  var steppedDownByQuietHours = false;
  var inQuiet = false;

  // 1. Snooze check
  final snoozeUntil = (snoozeUntilIso != null && snoozeUntilIso.isNotEmpty)
      ? DateTime.tryParse(snoozeUntilIso)?.toUtc()
      : null;
  final snoozeActive = snoozeUntil != null && snoozeUntil.isAfter(nowUtc);
  if (snoozeActive &&
      !(effectiveLevel == AlertTierKey.critical && snoozeCriticalBypass)) {
    suppressedBySnooze = true;
    effectiveLevel = AlertTierKey.subtle;
  }

  // 2. Quiet Hours check with per-level bypassLevels
  if (quietHours != null && quietHours.enabled) {
    final bypassSet =
        quietHours.bypassLevels.where((l) => l != AlertTierKey.off).toSet();
    inQuiet = isInQuietHours(
      nowUtc,
      quietHours: quietHours,
      timeZone: timeZone,
    );
    if (inQuiet && !bypassSet.contains(effectiveLevel)) {
      suppressedByQuietHours = true;
      if (effectiveLevel != AlertTierKey.subtle) {
        steppedDownByQuietHours = true;
        effectiveLevel = AlertTierKey.subtle;
      }
    }
  }

  return QuietHoursGateDecision(
    effectiveLevel: effectiveLevel,
    suppressedBySnooze: suppressedBySnooze,
    suppressedByQuietHours: suppressedByQuietHours,
    steppedDownByQuietHours: steppedDownByQuietHours,
    inQuietHours: inQuiet,
  );
}
