import 'dart:convert';
import 'dart:io';

import 'package:flutter_test/flutter_test.dart';
import 'package:region_alerts_client/models/alert_tier.dart';
import 'package:region_alerts_client/models/unified_settings.dart';
import 'package:region_alerts_client/utils/quiet_hours_gate.dart';

File _resolveSharedFixture() {
  final candidates = [
    File('../shared/quiet-hours-gate-parity.json'),
    File('shared/quiet-hours-gate-parity.json'),
  ];
  for (final f in candidates) {
    if (f.existsSync()) return f;
  }
  throw StateError('Could not locate shared/quiet-hours-gate-parity.json');
}

void main() {
  final fixtureFile = _resolveSharedFixture();
  final fixture =
      jsonDecode(fixtureFile.readAsStringSync()) as Map<String, dynamic>;
  final cases =
      (fixture['cases'] as List<dynamic>).cast<Map<String, dynamic>>();

  group('Shared quiet-hours and snooze gate parity fixture', () {
    test('fixture contains parity test cases', () {
      expect(cases, isNotEmpty);
    });

    for (final tc in cases) {
      final name = tc['name'] as String;
      test(name, () {
        final initialLevel = AlertTierKeyX.fromWire(
          tc['initialLevel']?.toString(),
          fallback: AlertTierKey.off,
        );
        final now = DateTime.parse(tc['nowIso'] as String).toUtc();
        final timeZone = tc['timeZone']?.toString();
        final qhRaw = tc['quietHours'];
        final QuietHoursConfig? quietHours =
            qhRaw is Map ? QuietHoursConfig.fromJson(qhRaw) : null;
        final snoozeRaw = tc['snooze'];
        final String? snoozeUntilIso =
            snoozeRaw is Map ? snoozeRaw['untilIso']?.toString() : null;
        final bool snoozeCriticalBypass =
            snoozeRaw is Map ? (snoozeRaw['criticalBypass'] != false) : true;

        final actual = resolveQuietHoursAndSnoozeGate(
          initialLevel,
          quietHours: quietHours,
          timeZone: timeZone,
          snoozeUntilIso: snoozeUntilIso,
          snoozeCriticalBypass: snoozeCriticalBypass,
          now: now,
        );

        final expected = tc['expected'] as Map<String, dynamic>;
        expect(
          actual.effectiveLevel.wire,
          expected['effectiveLevel'],
          reason: '$name: effectiveLevel',
        );
        expect(
          actual.suppressedBySnooze,
          expected['suppressedBySnooze'],
          reason: '$name: suppressedBySnooze',
        );
        expect(
          actual.suppressedByQuietHours,
          expected['suppressedByQuietHours'],
          reason: '$name: suppressedByQuietHours',
        );
        expect(
          actual.steppedDownByQuietHours,
          expected['steppedDownByQuietHours'],
          reason: '$name: steppedDownByQuietHours',
        );
        expect(
          actual.inQuietHours,
          expected['inQuietHours'],
          reason: '$name: inQuietHours',
        );
      });
    }
  });

  test('unknown IANA timezone fails open to normal level', () {
    final decision = resolveQuietHoursAndSnoozeGate(
      AlertTierKey.urgent,
      quietHours: const QuietHoursConfig(
        enabled: true,
        startTime: '20:00',
        endTime: '08:00',
        bypassLevels: [AlertTierKey.critical],
      ),
      timeZone: 'Mars/Olympus_Mons',
      now: DateTime.parse('2026-06-16T03:00:00Z'),
    );

    expect(decision.inQuietHours, isFalse);
    expect(decision.suppressedByQuietHours, isFalse);
    expect(decision.steppedDownByQuietHours, isFalse);
    expect(decision.effectiveLevel, AlertTierKey.urgent);
  });
}
