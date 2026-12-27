// client/lib/screens/admin_feeds_screen.dart
// Screen 3: Feed Endpoints (Admin-only) — Strictly the 12 cron-ingested alerting feeds.
// Map-only layers (rivers, ndbc, iem, flights, thermalHotspots) are excluded by design.

// ignore: deprecated_member_use
import 'package:flutter/material.dart';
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
    super.dispose();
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
        final authPolicy = systemFeeds['auth'] is Map
            ? (systemFeeds['auth'] as Map)['policy']?.toString() ??
                'invite_only'
            : 'invite_only';

        if (_nwsEmailCtrl.text.isEmpty && nwsEmail.isNotEmpty) {
          _nwsEmailCtrl.text = nwsEmail;
        }
        if (_ipawsUrlCtrl.text.isEmpty && ipawsUrl.isNotEmpty) {
          _ipawsUrlCtrl.text = ipawsUrl;
        }

        return ListView(
          padding: widget.padding,
          children: [
            const Text(
              '12 inbound alerting sources. Disabling a feed preserves user alert rules underneath.',
              style: TextStyle(
                  fontSize: 12, color: MissionControlTheme.textSecondary),
            ),
            const SizedBox(height: 10),
            for (final feed in AlertingFeedSpec.all)
              _buildFeedCard(feed, feedsState, airnowSecret),
            const SizedBox(height: 12),
            Container(
              decoration: BoxDecoration(
                color: MissionControlTheme.surfaceCardStitch,
                borderRadius: BorderRadius.circular(AppThemeTokens.radiusXl),
                border: Border.all(color: MissionControlTheme.borderHairline),
              ),
              padding: const EdgeInsets.all(14),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const Row(
                    children: [
                      Expanded(
                        child: Text(
                          'System Policy & Outage Threshold',
                          style: TextStyle(
                            fontWeight: FontWeight.w600,
                            fontSize: 14,
                            color: MissionControlTheme.textPrimary,
                          ),
                        ),
                      ),
                      StitchHelpButton(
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
                    initialValue: [5, 10, 15, 20, 30, 45, 60, 90, 120]
                            .contains(staleThreshold)
                        ? staleThreshold
                        : 20,
                    decoration: InputDecoration(
                      labelText: 'Feed Outage / Stale Alert Threshold',
                      filled: true,
                      fillColor: MissionControlTheme.canvas,
                      border: OutlineInputBorder(
                        borderRadius:
                            BorderRadius.circular(AppThemeTokens.radiusLg),
                        borderSide: const BorderSide(
                            color: MissionControlTheme.borderHairline),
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
                                color: MissionControlTheme.textPrimary,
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
                    initialValue: ['invite_only', 'domain_whitelist', 'open']
                            .contains(authPolicy)
                        ? authPolicy
                        : 'invite_only',
                    decoration: InputDecoration(
                      labelText: 'Registration Policy',
                      filled: true,
                      fillColor: MissionControlTheme.canvas,
                      border: OutlineInputBorder(
                        borderRadius:
                            BorderRadius.circular(AppThemeTokens.radiusLg),
                        borderSide: const BorderSide(
                            color: MissionControlTheme.borderHairline),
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
                      if (p != null) {
                        _saveField({
                          'auth': {'policy': p}
                        });
                      }
                    },
                  ),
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
          tilePadding: const EdgeInsets.symmetric(horizontal: 10, vertical: 2),
          childrenPadding: const EdgeInsets.fromLTRB(14, 4, 14, 14),
          leading: Switch(
            value: isEnabled,
            activeThumbColor: MissionControlTheme.textPrimary,
            activeTrackColor: MissionControlTheme.primary,
            onChanged: (enabled) => _saveField({
              'feeds': {
                feed.id: {'enabled': enabled}
              }
            }),
          ),
          title: Row(
            children: [
              Expanded(
                child: Text(
                  feed.label,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: const TextStyle(
                    fontSize: 13.5,
                    fontWeight: FontWeight.w600,
                    color: MissionControlTheme.textPrimary,
                  ),
                ),
              ),
              Builder(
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
              ),
              const SizedBox(width: 4),
              StitchStatusPill(label: statusLabel, tone: statusTone),
            ],
          ),
          subtitle: Text(
            '${feed.id} · ${_formatCadence(feed.cadenceMinutes)}',
            style: MissionControlTheme.monoStyle(
              fontSize: AppThemeTokens.fontSizeXs,
              color: MissionControlTheme.textSecondary,
            ),
          ),
          children: [
            const Divider(
                color: MissionControlTheme.borderHairline, height: 12),
            if (feed.id == 'nws') ...[
              TextField(
                controller: _nwsEmailCtrl,
                style: MissionControlTheme.monoStyle(
                  fontSize: 12.5,
                  color: MissionControlTheme.textPrimary,
                ),
                decoration: InputDecoration(
                  labelText: 'NOAA Fair-Use Compliance Email',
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
                  const Text(
                    'API Key (write-only)',
                    style: TextStyle(
                        fontSize: 12, color: MissionControlTheme.textSecondary),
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
                  color: MissionControlTheme.textPrimary,
                ),
                decoration: InputDecoration(
                  labelText: 'Paste new API key to replace',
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
                  color: MissionControlTheme.textPrimary,
                ),
                decoration: InputDecoration(
                  labelText: 'Custom Public Alert Feed URL (Optional)',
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
                  foregroundColor: MissionControlTheme.onPrimarySoft,
                  side:
                      const BorderSide(color: MissionControlTheme.borderStrong),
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
