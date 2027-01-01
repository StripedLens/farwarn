// client/lib/screens/admin_dispatchers_screen.dart
// Screen 4: Dispatchers (Admin-only) — Pinned Always On FCM v1 core + optional Email,
// Telegram, WhatsApp, Signal gateways with write-only credentials and Send Test.

import 'package:material_ui/material_ui.dart';
import '../design_tokens.g.dart';
import '../models/unified_settings.dart';
import '../services/api_service.dart';
import '../services/settings_store.dart';
import '../theme.dart';
import '../widgets/stitch_settings_components.dart';

class AdminDispatchersScreen extends StatelessWidget {
  const AdminDispatchersScreen({super.key});

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Text('Dispatchers (admin)'),
      ),
      body: const AdminDispatchersTabContent(),
    );
  }
}

/// Reusable Admin Dispatchers tab content shared by AdminDispatchersScreen and SettingsScreen.
class AdminDispatchersTabContent extends StatefulWidget {
  final EdgeInsetsGeometry padding;

  const AdminDispatchersTabContent({
    super.key,
    this.padding = const EdgeInsets.all(14),
  });

  @override
  State<AdminDispatchersTabContent> createState() =>
      _AdminDispatchersTabContentState();
}

class _AdminDispatchersTabContentState
    extends State<AdminDispatchersTabContent> {
  String? _testingId;
  bool _launchingDrill = false;
  final Map<String, Map<String, dynamic>> _testResults = {};
  final Map<String, TextEditingController> _secretCtrls = {
    'fcm': TextEditingController(),
    'emailKey': TextEditingController(),
    'telegram': TextEditingController(),
    'whatsapp': TextEditingController(),
    'signal': TextEditingController(),
  };

  @override
  void initState() {
    super.initState();
    SettingsStore.instance.syncAll(isAdmin: true);
  }

  @override
  void dispose() {
    for (final c in _secretCtrls.values) {
      c.dispose();
    }
    super.dispose();
  }

  Future<void> _save(Map<String, dynamic> patch, {String? message}) async {
    final ok = await SettingsStore.instance.saveAdminDispatchers(patch);
    if (!mounted) return;
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
          content: Text(ok
              ? (message ?? 'Dispatcher saved.')
              : 'Failed to save dispatcher settings.')),
    );
  }

  Future<void> _test(String id) async {
    final startedAt = DateTime.now();
    setState(() => _testingId = id);
    final res = await SettingsStore.instance.testAdminDispatcher(id);
    if (!mounted) return;
    final normalized = Map<String, dynamic>.from(res);
    normalized['latencyMs'] ??=
        DateTime.now().difference(startedAt).inMilliseconds;
    normalized['checkedAt'] ??= DateTime.now().toIso8601String();
    setState(() {
      _testingId = null;
      _testResults[id] = normalized;
    });
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
          content: Text(normalized['message']?.toString() ??
              '$id gateway check completed.')),
    );
  }

  String _channelDisplayName(String? rawChannel) {
    switch ((rawChannel ?? '').trim().toLowerCase()) {
      case 'fcm':
      case 'push':
        return 'Mobile Push';
      case 'email':
        return 'Email';
      case 'telegram':
        return 'Telegram';
      case 'whatsapp':
        return 'WhatsApp';
      case 'signal':
        return 'Signal';
      default:
        final trimmed = (rawChannel ?? '').trim();
        return trimmed.isEmpty ? 'Channel' : trimmed;
    }
  }

  String _formatDrillResultMessage(Map<String, dynamic> res) {
    if (res['success'] != true) {
      final msg = res['message']?.toString().trim();
      if (msg != null && msg.isNotEmpty) return msg;
      final err = res['error']?.toString().trim();
      if (err != null && err.isNotEmpty) return 'Drill failed: $err';
      return 'Drill failed.';
    }

    final rawResult = res['dispatchResult'];
    if (rawResult is! List) {
      final msg = res['message']?.toString().trim();
      return (msg != null && msg.isNotEmpty)
          ? msg
          : 'Simulated alert drill dispatched.';
    }

    final succeeded = <String>[];
    final failed = <String>[];
    final waiting = <String>[];
    final muted = <String>[];
    var allDevicesMuted = false;

    for (final item in rawResult) {
      if (item is! Map) continue;
      final label = _channelDisplayName(item['channel']?.toString());
      final isWaiting = item['waiting'] == true;
      final isSkipped = item['skipped'] == true ||
          item['suppressed'] == true ||
          item['status']?.toString() == 'suppressed';
      final reason = item['reason']?.toString() ?? '';

      if (item['success'] == true) {
        succeeded.add(label);
      } else if (isWaiting) {
        waiting.add(label);
      } else if (isSkipped) {
        muted.add(label);
        if (reason == 'all_devices_muted') {
          allDevicesMuted = true;
        }
      } else {
        failed.add(label);
      }
    }

    if (succeeded.isNotEmpty && failed.isNotEmpty) {
      return 'Drill sent to ${succeeded.join(', ')}, but failed on ${failed.join(', ')}.';
    }
    if (succeeded.isNotEmpty) {
      if (waiting.isNotEmpty) {
        return 'Drill sent to ${succeeded.join(', ')} (no phone registered for ${waiting.join(', ')}).';
      }
      return 'Drill sent to ${succeeded.join(', ')}.';
    }
    if (failed.isNotEmpty) {
      return 'Drill failed on ${failed.join(', ')}.';
    }
    if (waiting.isNotEmpty) {
      return 'Drill not delivered: no phone registered to receive push alerts.';
    }
    if (muted.isNotEmpty) {
      if (allDevicesMuted) {
        return 'Drill skipped: all registered devices are muted.';
      }
      return 'Drill skipped: no active notification channels.';
    }
    return 'Drill not delivered: no active channels or registered devices.';
  }

  Future<void> _launchDrill() async {
    if (_launchingDrill) return;

    final confirmed = await showDialog<bool>(
      context: context,
      builder: (dialogContext) {
        final dialogPalette = dialogContext.palette;
        return AlertDialog(
          title: Row(
            children: [
              Container(
                width: 32,
                height: 32,
                decoration: BoxDecoration(
                  color: dialogPalette.urgencyExtremeSoft,
                  borderRadius: BorderRadius.circular(AppThemeTokens.radiusLg),
                  border: Border.all(color: dialogPalette.urgencyExtreme),
                ),
                child: Icon(
                  Icons.warning_amber_rounded,
                  size: 18,
                  color: dialogPalette.urgencyExtreme,
                ),
              ),
              const SizedBox(width: 10),
              const Expanded(
                child: Text('Dispatch Emergency Drill'),
              ),
            ],
          ),
          content: const Text(
            'This sends a simulated test alert to your enabled notification channels and registered devices. Proceed?',
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.of(dialogContext).pop(false),
              child: const Text('Cancel'),
            ),
            ElevatedButton(
              style: ElevatedButton.styleFrom(
                backgroundColor: dialogPalette.alertRed,
                foregroundColor: dialogPalette.onAccent,
              ),
              onPressed: () => Navigator.of(dialogContext).pop(true),
              child: const Text('Dispatch Drill'),
            ),
          ],
        );
      },
    );

    if (confirmed != true || !mounted) return;

    setState(() => _launchingDrill = true);
    try {
      final res = await ApiService.postJson(
          '/api/admin/drill', {'scenario': 'tornado'});
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(_formatDrillResultMessage(res)),
        ),
      );
    } finally {
      if (mounted) {
        setState(() => _launchingDrill = false);
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final palette = context.palette;
    return ValueListenableBuilder<Map<String, dynamic>>(
      valueListenable: SettingsStore.instance.adminDispatchersNotifier,
      builder: (context, disp, _) {
        final push = disp['push'] is Map
            ? Map<String, dynamic>.from(disp['push'] as Map)
            : <String, dynamic>{};
        final pushConfigured = push['configured'] == true;
        final fcmSecret = SecretStatus.fromJson(push['serviceAccount']);
        final email = disp['email'] is Map
            ? Map<String, dynamic>.from(disp['email'] as Map)
            : <String, dynamic>{};
        final emailProvider = email['provider']?.toString() ?? 'ses';
        final emailSecretField = emailProvider == 'ses'
            ? 'sesSecret'
            : (emailProvider == 'smtp' ? 'smtpPass' : '${emailProvider}Key');
        final emailSecret = SecretStatus.fromJson(email[emailSecretField]);

        return ListView(
          padding: widget.padding,
          children: [
            if (!pushConfigured)
              Container(
                margin: const EdgeInsets.only(bottom: 12),
                padding: const EdgeInsets.all(12),
                decoration: BoxDecoration(
                  color: palette.urgencyMediumSoft,
                  borderRadius: BorderRadius.circular(AppThemeTokens.radiusLg),
                  border: Border.all(color: palette.urgencyMedium),
                ),
                child: Text(
                  'Mobile Push credentials are not configured. Background mobile push alerts require a service account key.',
                  style: TextStyle(
                    fontSize: 12,
                    color: palette.onUrgencyMediumSoft,
                  ),
                ),
              ),
            // Pinned Always On FCM v1 Core Card
            Container(
              decoration: BoxDecoration(
                color: palette.surfaceCardStitch,
                borderRadius: BorderRadius.circular(AppThemeTokens.radiusXl),
                border: Border.all(color: palette.borderStrong),
              ),
              clipBehavior: Clip.antiAlias,
              child: Theme(
                data: Theme.of(context)
                    .copyWith(dividerColor: Colors.transparent),
                child: ExpansionTile(
                  collapsedBackgroundColor: palette.surfaceElevated,
                  backgroundColor: palette.surfaceCardStitch,
                  leading: Icon(Icons.cloud_done, color: palette.healthy),
                  title: Row(
                    children: [
                      Expanded(
                        child: Row(
                          children: [
                            Text(
                              'Mobile Push',
                              style: TextStyle(
                                fontWeight: FontWeight.w600,
                                fontSize: 14,
                                color: palette.textPrimary,
                              ),
                            ),
                            const SizedBox(width: 4),
                            const StitchHelpButton(
                              title: 'Mobile Push',
                              description:
                                  'Delivers real-time notifications directly to signed-in mobile devices for tracked-location alerts.',
                              helpText:
                                  'Always on for connected devices once a Firebase service account key is configured.',
                            ),
                          ],
                        ),
                      ),
                      const StitchStatusPill(
                        label: 'Always On',
                        tone: StitchPillTone.healthy,
                        showDot: true,
                      ),
                    ],
                  ),
                  subtitle: Padding(
                    padding: const EdgeInsets.only(top: 4),
                    child: Align(
                      alignment: Alignment.centerLeft,
                      child: StitchSecretBadge(status: fcmSecret),
                    ),
                  ),
                  childrenPadding: const EdgeInsets.fromLTRB(14, 4, 14, 14),
                  children: [
                    Divider(color: palette.borderHairline, height: 12),
                    TextField(
                      controller: _secretCtrls['fcm'],
                      maxLines: 3,
                      style: MissionControlTheme.monoStyle(
                        fontSize: 12,
                        color: palette.textPrimary,
                        palette: palette,
                      ),
                      decoration: InputDecoration(
                        labelText:
                            'Paste Firebase serviceAccount.json (write-only)',
                        filled: true,
                        fillColor: palette.canvas,
                        border: OutlineInputBorder(
                          borderRadius:
                              BorderRadius.circular(AppThemeTokens.radiusLg),
                        ),
                      ),
                    ),
                    const SizedBox(height: 8),
                    Row(
                      mainAxisAlignment: MainAxisAlignment.end,
                      children: [
                        TextButton(
                          onPressed: () => _save({
                            'push': {
                              'serviceAccount': {'clear': true}
                            }
                          }, message: 'Mobile Push credential cleared.'),
                          child: const Text('Clear'),
                        ),
                        const SizedBox(width: 6),
                        OutlinedButton(
                          onPressed:
                              _testingId != null ? null : () => _test('push'),
                          child: Text(_testingId == 'push'
                              ? 'Sending...'
                              : 'Send Test'),
                        ),
                        const SizedBox(width: 6),
                        ElevatedButton(
                          onPressed: () async {
                            final v = _secretCtrls['fcm']!.text.trim();
                            if (v.isEmpty) return;
                            await _save({
                              'push': {
                                'serviceAccount': {'value': v}
                              }
                            }, message: 'Mobile Push credential saved.');
                            _secretCtrls['fcm']!.clear();
                          },
                          child: const Text('Replace'),
                        ),
                      ],
                    ),
                    StitchTestDiagnosticStrip(
                      result: _testResults['push'],
                      isTesting: _testingId == 'push',
                    ),
                  ],
                ),
              ),
            ),
            const SizedBox(height: 10),
            // Email Dispatcher
            Container(
              margin: const EdgeInsets.only(bottom: 10),
              decoration: BoxDecoration(
                color: palette.surfaceCardStitch,
                borderRadius: BorderRadius.circular(AppThemeTokens.radiusXl),
                border: Border.all(color: palette.borderHairline),
              ),
              clipBehavior: Clip.antiAlias,
              child: Theme(
                data: Theme.of(context)
                    .copyWith(dividerColor: Colors.transparent),
                child: ExpansionTile(
                  collapsedBackgroundColor: palette.surfaceElevated,
                  backgroundColor: palette.surfaceCardStitch,
                  leading: Switch(
                    value: email['enabled'] == true,
                    activeThumbColor: palette.onAccent,
                    activeTrackColor: palette.primary,
                    onChanged: (v) => _save({
                      'email': {'enabled': v}
                    }),
                  ),
                  title: Row(
                    children: [
                      Expanded(
                        child: Row(
                          children: [
                            Text(
                              'Email Dispatcher',
                              style: TextStyle(
                                fontWeight: FontWeight.w600,
                                fontSize: 13.5,
                                color: palette.textPrimary,
                              ),
                            ),
                            const SizedBox(width: 4),
                            const StitchHelpButton(
                              title: 'Email Dispatcher',
                              description:
                                  'Sends alert emails to users who enable Email in their Contact Methods.',
                              helpText:
                                  'Supports Amazon SES, SMTP, Resend, SendGrid, or Postmark with write-only credentials.',
                            ),
                          ],
                        ),
                      ),
                      StitchStatusPill(
                        label: email['enabled'] == true
                            ? (emailSecret.configured
                                ? 'Active'
                                : 'Needs Config')
                            : 'Off',
                        tone: email['enabled'] == true
                            ? (emailSecret.configured
                                ? StitchPillTone.healthy
                                : StitchPillTone.warning)
                            : StitchPillTone.neutral,
                      ),
                    ],
                  ),
                  subtitle: Text(
                    'provider: ${emailProvider.toUpperCase()} · ${emailSecret.displayLabel}',
                    style: MissionControlTheme.monoStyle(
                      fontSize: AppThemeTokens.fontSizeXs,
                      color: palette.textSecondary,
                      palette: palette,
                    ),
                  ),
                  childrenPadding: const EdgeInsets.fromLTRB(14, 4, 14, 14),
                  children: [
                    Divider(color: palette.borderHairline, height: 12),
                    DropdownButtonFormField<String>(
                      initialValue: [
                        'ses',
                        'smtp',
                        'resend',
                        'sendgrid',
                        'postmark'
                      ].contains(emailProvider)
                          ? emailProvider
                          : 'ses',
                      decoration: InputDecoration(
                        labelText: 'Provider',
                        filled: true,
                        fillColor: palette.canvas,
                        border: OutlineInputBorder(
                          borderRadius:
                              BorderRadius.circular(AppThemeTokens.radiusLg),
                        ),
                        isDense: true,
                      ),
                      items: const [
                        'ses',
                        'smtp',
                        'resend',
                        'sendgrid',
                        'postmark'
                      ]
                          .map((p) => DropdownMenuItem(
                              value: p, child: Text(p.toUpperCase())))
                          .toList(),
                      onChanged: (p) {
                        if (p != null) {
                          _save({
                            'email': {'provider': p}
                          });
                        }
                      },
                    ),
                    const SizedBox(height: 8),
                    TextField(
                      controller: _secretCtrls['emailKey'],
                      obscureText: true,
                      style: MissionControlTheme.monoStyle(
                        fontSize: 12.5,
                        color: palette.textPrimary,
                        palette: palette,
                      ),
                      decoration: InputDecoration(
                        labelText: 'API Key / Secret (write-only)',
                        filled: true,
                        fillColor: palette.canvas,
                        border: OutlineInputBorder(
                          borderRadius:
                              BorderRadius.circular(AppThemeTokens.radiusLg),
                        ),
                        isDense: true,
                      ),
                    ),
                    const SizedBox(height: 8),
                    Row(
                      mainAxisAlignment: MainAxisAlignment.end,
                      children: [
                        TextButton(
                          onPressed: () => _save({
                            'email': {
                              emailSecretField: {'clear': true}
                            }
                          }, message: 'Email secret cleared.'),
                          child: const Text('Clear'),
                        ),
                        const SizedBox(width: 6),
                        OutlinedButton(
                          onPressed:
                              _testingId != null ? null : () => _test('email'),
                          child: Text(_testingId == 'email'
                              ? 'Sending...'
                              : 'Send Test'),
                        ),
                        const SizedBox(width: 6),
                        ElevatedButton(
                          onPressed: () async {
                            final v = _secretCtrls['emailKey']!.text.trim();
                            if (v.isEmpty) return;
                            await _save({
                              'email': {
                                emailSecretField: {'value': v}
                              }
                            }, message: 'Email secret saved.');
                            _secretCtrls['emailKey']!.clear();
                          },
                          child: const Text('Replace'),
                        ),
                      ],
                    ),
                    StitchTestDiagnosticStrip(
                      result: _testResults['email'],
                      isTesting: _testingId == 'email',
                    ),
                  ],
                ),
              ),
            ),
            for (final gw in const [
              ('telegram', 'Telegram Bot', 'botToken'),
              ('whatsapp', 'WhatsApp Cloud API', 'accessToken'),
              ('signal', 'Signal REST Gateway', 'apiToken'),
            ])
              _buildGatewayCard(disp, gw.$1, gw.$2, gw.$3, palette),
            const SizedBox(height: 12),
            Container(
              decoration: BoxDecoration(
                color: palette.surfaceCardStitch,
                borderRadius: BorderRadius.circular(AppThemeTokens.radiusXl),
                border: Border.all(color: palette.borderHairline),
              ),
              child: ListTile(
                leading:
                    Icon(Icons.campaign_outlined, color: palette.urgencyHigh),
                title: Row(
                  children: [
                    Text(
                      'Simulated Alert Drill',
                      style: TextStyle(
                        fontWeight: FontWeight.w600,
                        fontSize: 13.5,
                        color: palette.textPrimary,
                      ),
                    ),
                    const SizedBox(width: 4),
                    const StitchHelpButton(
                      title: 'Simulated Alert Drill',
                      description:
                          'Dispatches a clearly labeled simulated test alert to your enabled notification channels and registered devices so you can verify end-to-end delivery.',
                      helpText:
                          'No real hazard data is modified; only your enabled channels and registered devices receive the simulated test message.',
                    ),
                  ],
                ),
                subtitle: Text(
                  'Send a simulated test alert to your enabled channels and registered devices.',
                  style: TextStyle(fontSize: 12, color: palette.textSecondary),
                ),
                trailing: OutlinedButton(
                  onPressed: _launchingDrill ? null : _launchDrill,
                  child: Text(_launchingDrill ? 'Dispatching...' : 'Launch'),
                ),
              ),
            ),
            const SizedBox(height: 24),
          ],
        );
      },
    );
  }

  Widget _buildGatewayCard(
    Map<String, dynamic> disp,
    String id,
    String label,
    String secretKey,
    MissionControlPalette palette,
  ) {
    final obj = disp[id] is Map
        ? Map<String, dynamic>.from(disp[id] as Map)
        : <String, dynamic>{};
    final secret = SecretStatus.fromJson(obj[secretKey]);
    final isEnabled = obj['enabled'] == true;
    final hasError = obj['status']?.toString().toLowerCase() == 'error';

    final String statusLabel;
    final StitchPillTone statusTone;
    if (hasError) {
      statusLabel = 'Error';
      statusTone = StitchPillTone.error;
    } else if (isEnabled && !secret.configured) {
      statusLabel = 'Needs Config';
      statusTone = StitchPillTone.warning;
    } else if (isEnabled) {
      statusLabel = 'Active';
      statusTone = StitchPillTone.healthy;
    } else {
      statusLabel = 'Off';
      statusTone = StitchPillTone.neutral;
    }

    return Container(
      margin: const EdgeInsets.only(bottom: 10),
      decoration: BoxDecoration(
        color: palette.surfaceCardStitch,
        borderRadius: BorderRadius.circular(AppThemeTokens.radiusXl),
        border: Border.all(color: palette.borderHairline),
      ),
      clipBehavior: Clip.antiAlias,
      child: Theme(
        data: Theme.of(context).copyWith(dividerColor: Colors.transparent),
        child: ExpansionTile(
          collapsedBackgroundColor: palette.surfaceElevated,
          backgroundColor: palette.surfaceCardStitch,
          leading: Switch(
            value: isEnabled,
            activeThumbColor: palette.onAccent,
            activeTrackColor: palette.primary,
            onChanged: (v) => _save({
              id: {'enabled': v}
            }),
          ),
          title: Row(
            children: [
              Expanded(
                child: Row(
                  children: [
                    Flexible(
                      child: Text(
                        label,
                        style: TextStyle(
                          fontWeight: FontWeight.w600,
                          fontSize: 13.5,
                          color: palette.textPrimary,
                        ),
                      ),
                    ),
                    const SizedBox(width: 4),
                    StitchHelpButton(
                      title: label,
                      description:
                          'Optional outbound gateway allowing users to receive tracked-location alerts through $label.',
                      helpText:
                          'Credentials are write-only and never returned in plaintext after saving.',
                    ),
                  ],
                ),
              ),
              StitchStatusPill(label: statusLabel, tone: statusTone),
            ],
          ),
          subtitle: Padding(
            padding: const EdgeInsets.only(top: 4),
            child: Align(
              alignment: Alignment.centerLeft,
              child: StitchSecretBadge(status: secret),
            ),
          ),
          childrenPadding: const EdgeInsets.fromLTRB(14, 4, 14, 14),
          children: [
            Divider(color: palette.borderHairline, height: 12),
            TextField(
              controller: _secretCtrls[id],
              obscureText: true,
              style: MissionControlTheme.monoStyle(
                fontSize: 12.5,
                color: palette.textPrimary,
                palette: palette,
              ),
              decoration: InputDecoration(
                labelText: 'Credential Token (write-only)',
                filled: true,
                fillColor: palette.canvas,
                border: OutlineInputBorder(
                  borderRadius: BorderRadius.circular(AppThemeTokens.radiusLg),
                ),
                isDense: true,
              ),
            ),
            const SizedBox(height: 8),
            Row(
              mainAxisAlignment: MainAxisAlignment.end,
              children: [
                TextButton(
                  onPressed: () => _save({
                    id: {
                      secretKey: {'clear': true}
                    }
                  }, message: 'Credential cleared.'),
                  child: const Text('Clear'),
                ),
                const SizedBox(width: 6),
                OutlinedButton(
                  onPressed: _testingId != null ? null : () => _test(id),
                  child: Text(_testingId == id ? 'Sending...' : 'Send Test'),
                ),
                const SizedBox(width: 6),
                ElevatedButton(
                  onPressed: () async {
                    final v = _secretCtrls[id]!.text.trim();
                    if (v.isEmpty) return;
                    await _save({
                      id: {
                        secretKey: {'value': v}
                      }
                    }, message: '$label token saved.');
                    _secretCtrls[id]!.clear();
                  },
                  child: const Text('Replace'),
                ),
              ],
            ),
            StitchTestDiagnosticStrip(
              result: _testResults[id],
              isTesting: _testingId == id,
            ),
          ],
        ),
      ),
    );
  }
}
