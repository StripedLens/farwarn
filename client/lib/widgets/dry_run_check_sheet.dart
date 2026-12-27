// client/lib/widgets/dry_run_check_sheet.dart
// Bottom sheet running POST /api/me/alerts/check to show whether a hazard would notify now or in quiet hours.

// ignore: deprecated_member_use
import 'package:flutter/material.dart';
import '../models/unified_settings.dart';
import '../services/settings_store.dart';
import '../design_tokens.g.dart';
import '../theme.dart';

class DryRunCheckSheet extends StatefulWidget {
  const DryRunCheckSheet({super.key});

  static Future<void> show(BuildContext context) {
    return showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      backgroundColor: MissionControlTheme.surfaceDark,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(16)),
      ),
      builder: (_) => const DryRunCheckSheet(),
    );
  }

  @override
  State<DryRunCheckSheet> createState() => _DryRunCheckSheetState();
}

class _DryRunCheckSheetState extends State<DryRunCheckSheet> {
  String _selectedEvent = 'nws|Tornado Warning';
  bool _quietTime = false;
  String _dispatchType = 'new';
  bool _running = false;
  DryRunDecision? _result;
  String? _error;

  static const List<(String, String)> _events = [
    ('nws|Tornado Warning', 'Tornado Warning (NWS)'),
    ('nws|Tornado Watch', 'Tornado Watch (NWS)'),
    ('nws|Severe Thunderstorm Warning', 'Severe Thunderstorm Warning (NWS)'),
    ('nws|Lake Wind Advisory', 'Lake Wind Advisory (NWS)'),
    ('nws|Flood Advisory', 'Flood Advisory (NWS)'),
    ('usgs|Earthquake M3.5', 'USGS Earthquake (M3.5)'),
    ('spc|Slight Risk', 'SPC Slight Risk (L2)'),
  ];

  Future<void> _runCheck() async {
    setState(() {
      _running = true;
      _error = null;
    });
    final parts = _selectedEvent.split('|');
    final decision = await SettingsStore.instance.runDryRunCheck(
      source: parts[0],
      event: parts[1],
      dispatchType: _dispatchType,
      quietTime: _quietTime,
      magnitude: parts[1].contains('M3.5') ? 3.5 : null,
      riskLevel: parts[1].contains('Slight') ? 2 : null,
    );
    if (!mounted) return;
    setState(() {
      _running = false;
      _result = decision;
      if (decision == null) {
        _error = 'Unable to run dry-run check. Verify server connection.';
      }
    });
  }

  @override
  Widget build(BuildContext context) {
    return SafeArea(
      child: Padding(
        padding: EdgeInsets.fromLTRB(
            20, 16, 20, 20 + MediaQuery.of(context).viewInsets.bottom),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Row(
              children: [
                const Icon(Icons.fact_check_outlined,
                    color: MissionControlTheme.accentBlue),
                const SizedBox(width: 8),
                const Expanded(
                  child: Text(
                    'Dry-Run Notification Check',
                    style: TextStyle(fontSize: 16, fontWeight: FontWeight.bold),
                  ),
                ),
                IconButton(
                  icon: const Icon(Icons.close),
                  onPressed: () => Navigator.pop(context),
                ),
              ],
            ),
            const SizedBox(height: 12),
            DropdownButtonFormField<String>(
              initialValue: _selectedEvent,
              decoration: const InputDecoration(
                labelText: 'Hazard Event',
                border: OutlineInputBorder(),
                isDense: true,
              ),
              items: _events
                  .map((e) => DropdownMenuItem(
                      value: e.$1,
                      child: Text(e.$2, style: const TextStyle(fontSize: 13))))
                  .toList(),
              onChanged: (v) {
                if (v != null) setState(() => _selectedEvent = v);
              },
            ),
            const SizedBox(height: 12),
            Row(
              children: [
                Expanded(
                  child: DropdownButtonFormField<String>(
                    initialValue: _dispatchType,
                    decoration: const InputDecoration(
                      labelText: 'Alert Stage',
                      border: OutlineInputBorder(),
                      isDense: true,
                    ),
                    items: const [
                      DropdownMenuItem(
                          value: 'new', child: Text('Initial Alert')),
                      DropdownMenuItem(
                          value: 'extended', child: Text('Extension')),
                      DropdownMenuItem(
                          value: 'all-clear', child: Text('All-Clear / Ended')),
                    ],
                    onChanged: (v) {
                      if (v != null) setState(() => _dispatchType = v);
                    },
                  ),
                ),
                const SizedBox(width: 10),
                Expanded(
                  child: SwitchListTile(
                    dense: true,
                    contentPadding: EdgeInsets.zero,
                    title: const Text('Quiet Hours',
                        style: TextStyle(fontSize: 12)),
                    subtitle: Text(_quietTime ? '2:00 AM' : '2:00 PM',
                        style: const TextStyle(
                            fontSize: AppThemeTokens.fontSizeXs)),
                    value: _quietTime,
                    onChanged: (v) => setState(() => _quietTime = v),
                  ),
                ),
              ],
            ),
            const SizedBox(height: 14),
            ElevatedButton.icon(
              icon: _running
                  ? const SizedBox(
                      width: 16,
                      height: 16,
                      child: CircularProgressIndicator(
                          strokeWidth: 2, color: AppThemeTokens.textWhite))
                  : const Icon(Icons.play_arrow),
              label: Text(_running ? 'Checking...' : 'Run Check'),
              onPressed: _running ? null : _runCheck,
            ),
            if (_error != null) ...[
              const SizedBox(height: 12),
              Text(_error!,
                  style: const TextStyle(
                      color: MissionControlTheme.alertRed, fontSize: 12)),
            ],
            if (_result != null) ...[
              const SizedBox(height: 14),
              Container(
                padding: const EdgeInsets.all(14),
                decoration: BoxDecoration(
                  color: (_result!.willNotify
                          ? MissionControlTheme.safeGreen
                          : MissionControlTheme.textDim)
                      .withValues(alpha: 0.14),
                  borderRadius: BorderRadius.circular(AppThemeTokens.radiusLg),
                  border: Border.all(
                    color: _result!.willNotify
                        ? MissionControlTheme.safeGreen
                        : MissionControlTheme.borderDark,
                  ),
                ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        Icon(
                          _result!.willNotify
                              ? Icons.notifications_active
                              : Icons.notifications_off,
                          size: 18,
                          color: _result!.willNotify
                              ? MissionControlTheme.safeGreen
                              : MissionControlTheme.textMuted,
                        ),
                        const SizedBox(width: 8),
                        Expanded(
                          child: Text(
                            _result!.willNotify
                                ? 'Will Notify • ${_result!.effectiveLevel.toUpperCase()}'
                                : 'Will Not Notify',
                            style: const TextStyle(
                                fontWeight: FontWeight.bold, fontSize: 14),
                          ),
                        ),
                      ],
                    ),
                    if (_result!.steppedDownByQuietHours) ...[
                      const SizedBox(height: 4),
                      const Text(
                        'Stepped down by Quiet Hours policy.',
                        style: TextStyle(
                            fontSize: 12,
                            color: MissionControlTheme.alertYellow),
                      ),
                    ],
                    const SizedBox(height: 6),
                    Text(
                      _result!.willNotify
                          ? 'Channels: ${_result!.channels.join(', ')}'
                          : (_result!.blockingReason ??
                              'Suppressed by current alert rules.'),
                      style: const TextStyle(
                          fontSize: 12, color: MissionControlTheme.textMuted),
                    ),
                  ],
                ),
              ),
            ],
          ],
        ),
      ),
    );
  }
}
