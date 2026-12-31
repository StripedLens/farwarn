// client/lib/screens/admin_feeds_screen.dart
// Screen 3: Feed Endpoints (Admin-only) — Strictly the 11 cron-ingested alerting feeds.
// Map-only layers (rivers, ndbc, iem, flights, thermalHotspots) are excluded by design.

import 'package:material_ui/material_ui.dart';
import '../design_tokens.g.dart';
import '../models/unified_settings.dart';
import '../services/settings_store.dart';
import '../theme.dart';
import '../widgets/stitch_settings_components.dart';

/// Admin Feeds tab content rendered by SettingsScreen's 4-tab switcher.
class AdminFeedsTabContent extends StatefulWidget {
  final EdgeInsetsGeometry padding;

  const AdminFeedsTabContent({
    super.key,
    this.padding = const EdgeInsets.all(14),
  });

  @override
  State<AdminFeedsTabContent> createState() => _AdminFeedsTabContentState();
}

class _AdminFeedsTabContentState extends State<AdminFeedsTabContent> {
  String? _testingFeedId;
  final Map<String, Map<String, dynamic>> _testResults = {};
  final TextEditingController _airnowKeyCtrl = TextEditingController();
  final TextEditingController _nwsEmailCtrl = TextEditingController();
  final TextEditingController _ipawsUrlCtrl = TextEditingController();
  final TextEditingController _allowedDomainsCtrl = TextEditingController();
  String? _draftAuthPolicy;
  String? _lastSyncedAllowedDomains;
  bool _allowedDomainsDirty = false;
  String? _allowedDomainsError;
  bool _savingAuthPolicy = false;

  @override
  void initState() {
    super.initState();
    SettingsStore.instance.syncAll(isAdmin: true);
  }

  @override
  void dispose() {
    _airnowKeyCtrl.dispose();
    _nwsEmailCtrl.dispose();
    _ipawsUrlCtrl.dispose();
    _allowedDomainsCtrl.dispose();
    super.dispose();
  }

  static final RegExp _domainPattern =
      RegExp(r'^([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z][a-z0-9-]*[a-z0-9]$');

  List<String> _parseAllowedDomains(String raw) {
    final seen = <String>{};
    for (final part in raw.split(',')) {
      final cleaned =
          part.trim().toLowerCase().replaceFirst(RegExp(r'^@+'), '').trim();
      if (cleaned.isNotEmpty) {
        seen.add(cleaned);
      }
    }
    return seen.toList();
  }

  Future<void> _saveDomainWhitelist() async {
    if (_savingAuthPolicy) return;
    final domains = _parseAllowedDomains(_allowedDomainsCtrl.text);
    if (domains.isEmpty) {
      setState(() {
        _allowedDomainsError =
            'Enter at least one valid email domain before saving.';
      });
      return;
    }
    final invalid = domains.where((d) => !_domainPattern.hasMatch(d)).toList();
    if (invalid.isNotEmpty) {
      setState(() {
        _allowedDomainsError =
            'Not a valid email domain: ${invalid.join(', ')}';
      });
      return;
    }
    final normalized = domains.join(', ');
    setState(() {
      _savingAuthPolicy = true;
      _allowedDomainsError = null;
    });
    final ok = await SettingsStore.instance.saveAdminFeeds({
      'auth': {
        'policy': 'domain_whitelist',
        'allowedDomains': normalized,
      }
    });
    if (!mounted) return;
    setState(() {
      _savingAuthPolicy = false;
      if (ok) {
        _draftAuthPolicy = null;
        _allowedDomainsDirty = false;
        _lastSyncedAllowedDomains = normalized;
        _allowedDomainsCtrl.text = normalized;
      }
    });
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        content: Text(
          ok ? 'Domain whitelist saved.' : 'Failed to save feed settings.',
        ),
      ),
    );
  }

  Future<void> _testFeed(String id) async {
    final startedAt = DateTime.now();
    setState(() => _testingFeedId = id);
    final res = await SettingsStore.instance.testAdminFeed(id);
    if (!mounted) return;
    final normalized = Map<String, dynamic>.from(res);
    normalized['latencyMs'] ??=
        DateTime.now().difference(startedAt).inMilliseconds;
    normalized['checkedAt'] ??= DateTime.now().toIso8601String();
    setState(() {
      _testingFeedId = null;
      _testResults[id] = normalized;
    });
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
          content: Text(normalized['message']?.toString() ??
              '${id.toUpperCase()} verified.')),
    );
  }

  Future<void> _saveField(Map<String, dynamic> patch, {String? message}) async {
    final ok = await SettingsStore.instance.saveAdminFeeds(patch);
    if (!mounted) return;
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
          content: Text(
              ok ? (message ?? 'Saved.') : 'Failed to save feed settings.')),
    );
  }

  String _formatCadence(int minutes) {
    if (minutes >= 60 && minutes % 60 == 0) {
      final hrs = minutes ~/ 60;
      return 'every $hrs hr';
    }
    return 'every $minutes min';
  }

  @override
  Widget build(BuildContext context) {
    final palette = context.palette;
    return ValueListenableBuilder<Map<String, dynamic>>(
      valueListenable: SettingsStore.instance.adminFeedsNotifier,
      builder: (context, systemFeeds, _) {
        final feedsState = systemFeeds['feeds'] is Map
            ? Map<String, dynamic>.from(systemFeeds['feeds'] as Map)
            : <String, dynamic>{};
        final airnowSecret = SecretStatus.fromJson(
          systemFeeds['airnow'] is Map
              ? (systemFeeds['airnow'] as Map)['apiKey']
              : null,
        );
        final nwsEmail = systemFeeds['nws'] is Map
            ? (systemFeeds['nws'] as Map)['contactEmail']?.toString() ?? ''
            : '';
        final ipawsUrl = systemFeeds['ipaws'] is Map
            ? (systemFeeds['ipaws'] as Map)['feedUrl']?.toString() ?? ''
            : '';
        final staleThreshold = (systemFeeds['feedStaleThresholdMinutes'] is num)
            ? (systemFeeds['feedStaleThresholdMinutes'] as num).round()
            : 20;
        final savedAuthPolicy = systemFeeds['auth'] is Map
            ? (systemFeeds['auth'] as Map)['policy']?.toString() ??
                'invite_only'
            : 'invite_only';
        final savedAllowedDomains = systemFeeds['auth'] is Map
            ? (systemFeeds['auth'] as Map)['allowedDomains']?.toString() ?? ''
            : '';
        if (!_allowedDomainsDirty &&
            _lastSyncedAllowedDomains != savedAllowedDomains) {
          _allowedDomainsCtrl.text = savedAllowedDomains;
          _lastSyncedAllowedDomains = savedAllowedDomains;
        }
        final effectiveAuthPolicy = _draftAuthPolicy ?? savedAuthPolicy;

        if (_nwsEmailCtrl.text.isEmpty && nwsEmail.isNotEmpty) {
          _nwsEmailCtrl.text = nwsEmail;
        }
        if (_ipawsUrlCtrl.text.isEmpty && ipawsUrl.isNotEmpty) {
          _ipawsUrlCtrl.text = ipawsUrl;
        }

        return ListView(
          padding: widget.padding,
          children: [
            Text(
              '12 inbound alerting sources. Disabling a feed preserves user alert rules underneath.',
              style: TextStyle(fontSize: 12, color: palette.textSecondary),
            ),
            const SizedBox(height: 10),
            for (final feed in AlertingFeedSpec.all)
              _buildFeedCard(feed, feedsState, airnowSecret, palette),
            const SizedBox(height: 12),
            Container(
              decoration: BoxDecoration(
                color: palette.surfaceCardStitch,
                borderRadius: BorderRadius.circular(AppThemeTokens.radiusXl),
                border: Border.all(color: palette.borderHairline),
              ),
              padding: const EdgeInsets.all(14),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    children: [
                      Expanded(
                        child: Text(
                          'System Policy & Outage Threshold',
                          style: TextStyle(
                            fontWeight: FontWeight.w600,
                            fontSize: 14,
                            color: palette.textPrimary,
                          ),
                        ),
                      ),
                      const StitchHelpButton(
                        title: 'System Policy & Outage Threshold',
                        description:
                            'Controls how long an active alert feed can go without fresh data before an outage notice is raised, plus who can register new accounts.',
                        helpText:
                            'Lowering the stale threshold catches feed interruptions sooner; raising it reduces false outage notices during quiet weather.',
                      ),
                    ],
                  ),
                  const SizedBox(height: 12),
                  DropdownButtonFormField<int>(
                    isExpanded: true,
                    initialValue: [5, 10, 15, 20, 30, 45, 60, 90, 120]
                            .contains(staleThreshold)
                        ? staleThreshold
                        : 20,
                    decoration: InputDecoration(
                      labelText: 'Feed Outage / Stale Alert Threshold',
                      filled: true,
                      fillColor: palette.canvas,
                      border: OutlineInputBorder(
                        borderRadius:
                            BorderRadius.circular(AppThemeTokens.radiusLg),
                        borderSide: BorderSide(color: palette.borderHairline),
                      ),
                      isDense: true,
                    ),
                    items: const [5, 10, 15, 20, 30, 45, 60, 90, 120]
                        .map(
                          (m) => DropdownMenuItem(
                            value: m,
                            child: Text(
                              '$m minutes',
                              style: MissionControlTheme.monoStyle(
                                fontSize: 12.5,
                                color: palette.textPrimary,
                                palette: palette,
                              ),
                            ),
                          ),
                        )
                        .toList(),
                    onChanged: (m) {
                      if (m != null) {
                        _saveField({'feedStaleThresholdMinutes': m});
                      }
                    },
                  ),
                  const SizedBox(height: 12),
                  DropdownButtonFormField<String>(
                    key: ValueKey('auth_policy_$effectiveAuthPolicy'),
                    isExpanded: true,
                    initialValue: ['invite_only', 'domain_whitelist', 'open']
                            .contains(effectiveAuthPolicy)
                        ? effectiveAuthPolicy
                        : 'invite_only',
                    decoration: InputDecoration(
                      labelText: 'Registration Policy',
                      filled: true,
                      fillColor: palette.canvas,
                      border: OutlineInputBorder(
                        borderRadius:
                            BorderRadius.circular(AppThemeTokens.radiusLg),
                        borderSide: BorderSide(color: palette.borderHairline),
                      ),
                      isDense: true,
                    ),
                    items: const [
                      DropdownMenuItem(
                          value: 'invite_only', child: Text('Invite Only')),
                      DropdownMenuItem(
                          value: 'domain_whitelist',
                          child: Text('Domain Whitelist')),
                      DropdownMenuItem(
                          value: 'open', child: Text('Open Registration')),
                    ],
                    onChanged: (p) {
                      if (p == null) return;
                      if (p == 'domain_whitelist') {
                        setState(() {
                          _draftAuthPolicy = 'domain_whitelist';
                          _allowedDomainsError = null;
                        });
                      } else {
                        setState(() {
                          _draftAuthPolicy = null;
                          _allowedDomainsError = null;
                        });
                        _saveField({
                          'auth': {'policy': p}
                        });
                      }
                    },
                  ),
                  if (effectiveAuthPolicy == 'domain_whitelist') ...[
                    const SizedBox(height: 10),
                    TextField(
                      key: const Key('admin_feeds_allowed_domains_field'),
                      controller: _allowedDomainsCtrl,
                      onChanged: (_) {
                        _allowedDomainsDirty = true;
                        if (_allowedDomainsError != null) {
                          setState(() => _allowedDomainsError = null);
                        }
                      },
                      style: MissionControlTheme.monoStyle(
                        fontSize: 12.5,
                        color: palette.textPrimary,
                        palette: palette,
                      ),
                      decoration: InputDecoration(
                        labelText: 'Allowed Email Domains',
                        hintText: 'example.gov, ops.example.com',
                        helperText:
                            'Comma-separated domains (spaces, capitals, and leading @ are cleaned up).',
                        helperMaxLines: 3,
                        errorText: _allowedDomainsError,
                        errorMaxLines: 2,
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
                    Align(
                      alignment: Alignment.centerRight,
                      child: ElevatedButton(
                        key: const Key('admin_feeds_save_domains_button'),
                        onPressed:
                            _savingAuthPolicy ? null : _saveDomainWhitelist,
                        child: Text(_savingAuthPolicy ? 'Saving...' : 'Save'),
                      ),
                    ),
                  ],
                ],
              ),
            ),
            const SizedBox(height: 24),
          ],
        );
      },
    );
  }

  Widget _buildFeedCard(
    AlertingFeedSpec feed,
    Map<String, dynamic> feedsState,
    SecretStatus airnowSecret,
    MissionControlPalette palette,
  ) {
    final feedEntry =
        feedsState[feed.id] is Map ? feedsState[feed.id] as Map : const {};
    final isEnabled = feedEntry['enabled'] != false;
    final hasError = feedEntry['status']?.toString().toLowerCase() == 'error' ||
        (feedEntry['lastError']?.toString().trim().isNotEmpty ?? false);
    final needsConfig = feed.id == 'airnow' && !airnowSecret.configured;

    final String statusLabel;
    final StitchPillTone statusTone;
    if (hasError) {
      statusLabel = 'Error';
      statusTone = StitchPillTone.error;
    } else if (needsConfig) {
      statusLabel = 'Needs Config';
      statusTone = StitchPillTone.warning;
    } else if (!isEnabled) {
      statusLabel = 'Off';
      statusTone = StitchPillTone.neutral;
    } else {
      statusLabel = 'Active';
      statusTone = StitchPillTone.healthy;
    }

    return Container(
      margin: const EdgeInsets.only(bottom: 8),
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
          tilePadding: const EdgeInsets.symmetric(horizontal: 10, vertical: 2),
          childrenPadding: const EdgeInsets.fromLTRB(14, 4, 14, 14),
          leading: Switch(
            value: isEnabled,
            activeThumbColor: palette.onAccent,
            activeTrackColor: palette.primary,
            onChanged: (enabled) => _saveField({
              'feeds': {
                feed.id: {'enabled': enabled}
              }
            }),
          ),
          title: LayoutBuilder(
            builder: (context, constraints) {
              final titleText = Text(
                feed.label,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: TextStyle(
                  fontSize: 13.5,
                  fontWeight: FontWeight.w600,
                  color: palette.textPrimary,
                ),
              );
              final helpButton = Builder(
                builder: (_) {
                  final guide = SettingsStore.instance.feedCatalogNotifier.value
                      .feedGuide(feed.id);
                  return StitchHelpButton(
                    title: guide?.plainLabel.isNotEmpty == true
                        ? guide!.plainLabel
                        : feed.label,
                    description: guide?.description.isNotEmpty == true
                        ? guide!.description
                        : 'Configures the ${feed.label} inbound alert source.',
                    helpText: guide?.helpText,
                  );
                },
              );
              final statusPill =
                  StitchStatusPill(label: statusLabel, tone: statusTone);
              if (constraints.maxWidth < 190) {
                return Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        Expanded(child: titleText),
                        helpButton,
                      ],
                    ),
                    const SizedBox(height: 2),
                    statusPill,
                  ],
                );
              }
              return Row(
                children: [
                  Expanded(child: titleText),
                  helpButton,
                  const SizedBox(width: 4),
                  statusPill,
                ],
              );
            },
          ),
          subtitle: Text(
            '${feed.id} · ${_formatCadence(feed.cadenceMinutes)}',
            style: MissionControlTheme.monoStyle(
              fontSize: AppThemeTokens.fontSizeXs,
              color: palette.textSecondary,
              palette: palette,
            ),
          ),
          children: [
            Divider(color: palette.borderHairline, height: 12),
            if (feed.id == 'nws') ...[
              TextField(
                controller: _nwsEmailCtrl,
                style: MissionControlTheme.monoStyle(
                  fontSize: 12.5,
                  color: palette.textPrimary,
                  palette: palette,
                ),
                decoration: InputDecoration(
                  labelText: 'NOAA Fair-Use Compliance Email',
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
              Align(
                alignment: Alignment.centerRight,
                child: ElevatedButton(
                  onPressed: () => _saveField({
                    'nws': {'contactEmail': _nwsEmailCtrl.text.trim()}
                  }),
                  child: const Text('Save Email'),
                ),
              ),
            ],
            if (feed.id == 'airnow') ...[
              Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  Text(
                    'API Key (write-only)',
                    style:
                        TextStyle(fontSize: 12, color: palette.textSecondary),
                  ),
                  StitchSecretBadge(status: airnowSecret),
                ],
              ),
              const SizedBox(height: 8),
              TextField(
                controller: _airnowKeyCtrl,
                obscureText: true,
                style: MissionControlTheme.monoStyle(
                  fontSize: 12.5,
                  color: palette.textPrimary,
                  palette: palette,
                ),
                decoration: InputDecoration(
                  labelText: 'Paste new API key to replace',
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
                    onPressed: () => _saveField({
                      'airnow': {
                        'apiKey': {'clear': true}
                      }
                    }, message: 'Saved credential cleared.'),
                    child: const Text('Clear'),
                  ),
                  const SizedBox(width: 8),
                  ElevatedButton(
                    onPressed: () async {
                      final v = _airnowKeyCtrl.text.trim();
                      if (v.isEmpty) return;
                      await _saveField({
                        'airnow': {
                          'apiKey': {'value': v}
                        }
                      }, message: 'Credential saved securely.');
                      _airnowKeyCtrl.clear();
                    },
                    child: const Text('Replace'),
                  ),
                ],
              ),
            ],
            if (feed.id == 'ipaws') ...[
              TextField(
                controller: _ipawsUrlCtrl,
                style: MissionControlTheme.monoStyle(
                  fontSize: 12.5,
                  color: palette.textPrimary,
                  palette: palette,
                ),
                decoration: InputDecoration(
                  labelText: 'Custom Public Alert Feed URL (Optional)',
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
              Align(
                alignment: Alignment.centerRight,
                child: ElevatedButton(
                  onPressed: () => _saveField({
                    'ipaws': {'feedUrl': _ipawsUrlCtrl.text.trim()}
                  }),
                  child: const Text('Save URL'),
                ),
              ),
            ],
            const SizedBox(height: 6),
            Align(
              alignment: Alignment.centerLeft,
              child: OutlinedButton.icon(
                style: OutlinedButton.styleFrom(
                  foregroundColor: palette.onPrimarySoft,
                  side: BorderSide(color: palette.borderStrong),
                  visualDensity: VisualDensity.compact,
                ),
                icon: _testingFeedId == feed.id
                    ? const SizedBox(
                        width: 14,
                        height: 14,
                        child: CircularProgressIndicator(strokeWidth: 2),
                      )
                    : const Icon(Icons.network_check, size: 16),
                label: const Text('Test Connection',
                    style: TextStyle(fontSize: 12)),
                onPressed:
                    _testingFeedId != null ? null : () => _testFeed(feed.id),
              ),
            ),
            StitchTestDiagnosticStrip(
              result: _testResults[feed.id],
              isTesting: _testingFeedId == feed.id,
            ),
          ],
        ),
      ),
    );
  }
}
