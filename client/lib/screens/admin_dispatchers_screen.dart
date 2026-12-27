// client/lib/screens/admin_dispatchers_screen.dart
// Screen 4: Dispatchers (Admin-only) — Pinned Always On FCM v1 core + optional Email,
// Telegram, WhatsApp, Signal gateways with write-only credentials and Send Test.

// ignore: deprecated_member_use
import 'package:flutter/material.dart';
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
        title: const Text('DISPATCHERS (ADMIN)'),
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

  Future<void> _launchDrill() async {
    final res =
        await ApiService.postJson('/api/admin/drill', {'scenario': 'tornado'});
    if (!mounted) return;
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        content: Text(
          res['message']?.toString() ??
              (res['success'] == true
                  ? 'Simulated alert drill dispatched.'
                  : 'Drill failed.'),
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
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
                  color: MissionControlTheme.urgencyMediumSoft,
                  borderRadius: BorderRadius.circular(AppThemeTokens.radiusLg),
                  border: Border.all(color: MissionControlTheme.urgencyMedium),
                ),
                child: const Text(
                  'Mobile Push credentials are not configured. Background mobile push alerts require a service account key.',
                  style: TextStyle(
                    fontSize: 12,
                    color: MissionControlTheme.onUrgencyMediumSoft,
                  ),
                ),
              ),
            // Pinned Always On FCM v1 Core Card
            Container(
              decoration: BoxDecoration(
                color: MissionControlTheme.surfaceCardStitch,
                borderRadius: BorderRadius.circular(AppThemeTokens.radiusXl),
                border: Border.all(color: MissionControlTheme.borderStrong),
              ),
              clipBehavior: Clip.antiAlias,
              child: Theme(
                data: Theme.of(context)
                    .copyWith(dividerColor: Colors.transparent),
                child: ExpansionTile(
                  collapsedBackgroundColor: MissionControlTheme.surfaceElevated,
                  backgroundColor: MissionControlTheme.surfaceCardStitch,
                  leading: const Icon(Icons.cloud_done,
                      color: MissionControlTheme.healthy),
                  title: const Row(
                    children: [
                      Expanded(
                        child: Row(
                          children: [
                            Text(
                              'Mobile Push',
                              style: TextStyle(
                                fontWeight: FontWeight.w600,
                                fontSize: 14,
                                color: MissionControlTheme.textPrimary,
                              ),
                            ),
                            SizedBox(width: 4),
                            StitchHelpButton(
                              title: 'Mobile Push',
                              description:
                                  'Delivers real-time notifications directly to signed-in mobile devices for tracked-location alerts.',
                              helpText:
                                  'Always on for connected devices once a Firebase service account key is configured.',
                            ),
                          ],
                        ),
                      ),
                      StitchStatusPill(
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
                    const Divider(
                        color: MissionControlTheme.borderHairline, height: 12),
                    TextField(
                      controller: _secretCtrls['fcm'],
                      maxLines: 3,
                      style: MissionControlTheme.monoStyle(
                        fontSize: 12,
                        color: MissionControlTheme.textPrimary,
                      ),
                      decoration: InputDecoration(
                        labelText:
                            'Paste Firebase serviceAccount.json (write-only)',
                        filled: true,
                        fillColor: MissionControlTheme.canvas,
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
                color: MissionControlTheme.surfaceCardStitch,
                borderRadius: BorderRadius.circular(AppThemeTokens.radiusXl),
                border: Border.all(color: MissionControlTheme.borderHairline),
              ),
              clipBehavior: Clip.antiAlias,
              child: Theme(
                data: Theme.of(context)
                    .copyWith(dividerColor: Colors.transparent),
                child: ExpansionTile(
                  collapsedBackgroundColor: MissionControlTheme.surfaceElevated,
                  backgroundColor: MissionControlTheme.surfaceCardStitch,
                  leading: Switch(
                    value: email['enabled'] == true,
                    activeThumbColor: MissionControlTheme.textPrimary,
                    activeTrackColor: MissionControlTheme.primary,
                    onChanged: (v) => _save({
                      'email': {'enabled': v}
                    }),
                  ),
                  title: Row(
                    children: [
                      const Expanded(
                        child: Row(
                          children: [
                            Text(
                              'Email Dispatcher',
                              style: TextStyle(
                                fontWeight: FontWeight.w600,
                                fontSize: 13.5,
                                color: MissionControlTheme.textPrimary,
                              ),
                            ),
                            SizedBox(width: 4),
                            StitchHelpButton(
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
                      color: MissionControlTheme.textSecondary,
                    ),
                  ),
                  childrenPadding: const EdgeInsets.fromLTRB(14, 4, 14, 14),
                  children: [
                    const Divider(
                        color: MissionControlTheme.borderHairline, height: 12),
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
                        fillColor: MissionControlTheme.canvas,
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
                        color: MissionControlTheme.textPrimary,
                      ),
                      decoration: InputDecoration(
                        labelText: 'API Key / Secret (write-only)',
                        filled: true,
                        fillColor: MissionControlTheme.canvas,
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
              _buildGatewayCard(disp, gw.$1, gw.$2, gw.$3),
            const SizedBox(height: 12),
            Container(
              decoration: BoxDecoration(
                color: MissionControlTheme.surfaceCardStitch,
                borderRadius: BorderRadius.circular(AppThemeTokens.radiusXl),
                border: Border.all(color: MissionControlTheme.borderHairline),
              ),
              child: ListTile(
                leading: const Icon(Icons.campaign_outlined,
                    color: MissionControlTheme.urgencyHigh),
                title: const Row(
                  children: [
                    Text(
                      'Simulated Alert Drill',
                      style: TextStyle(
                        fontWeight: FontWeight.w600,
                        fontSize: 13.5,
                        color: MissionControlTheme.textPrimary,
                      ),
                    ),
                    SizedBox(width: 4),
                    StitchHelpButton(
                      title: 'Simulated Alert Drill',
                      description:
                          'Dispatches a clearly labeled simulated test alert across active notification gateways so you can verify end-to-end delivery.',
                      helpText:
                          'No real hazard data is modified; recipients see a simulated test message.',
                    ),
                  ],
                ),
                subtitle: const Text(
                  'Dispatch a simulated test alert across active notification gateways.',
                  style: TextStyle(
                      fontSize: 12, color: MissionControlTheme.textSecondary),
                ),
                trailing: OutlinedButton(
                  onPressed: _launchDrill,
                  child: const Text('Launch'),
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
        color: MissionControlTheme.surfaceCardStitch,
        borderRadius: BorderRadius.circular(AppThemeTokens.radiusXl),
        border: Border.all(color: MissionControlTheme.borderHairline),
      ),
      clipBehavior: Clip.antiAlias,
      child: Theme(
        data: Theme.of(context).copyWith(dividerColor: Colors.transparent),
        child: ExpansionTile(
          collapsedBackgroundColor: MissionControlTheme.surfaceElevated,
          backgroundColor: MissionControlTheme.surfaceCardStitch,
          leading: Switch(
            value: isEnabled,
            activeThumbColor: MissionControlTheme.textPrimary,
            activeTrackColor: MissionControlTheme.primary,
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
                        style: const TextStyle(
                          fontWeight: FontWeight.w600,
                          fontSize: 13.5,
                          color: MissionControlTheme.textPrimary,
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
            const Divider(
                color: MissionControlTheme.borderHairline, height: 12),
            TextField(
              controller: _secretCtrls[id],
              obscureText: true,
              style: MissionControlTheme.monoStyle(
                fontSize: 12.5,
                color: MissionControlTheme.textPrimary,
              ),
              decoration: InputDecoration(
                labelText: 'Credential Token (write-only)',
                filled: true,
                fillColor: MissionControlTheme.canvas,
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
