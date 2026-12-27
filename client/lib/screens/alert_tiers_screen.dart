// client/lib/screens/alert_tiers_screen.dart
// Granular mobile alert tier customization (Low, Medium, High, Extreme):
// Mode (Notification vs Alarm), Vibrate (None/Once/Constant), Override Silent & Volume,
// Bypass DND, Bundled/Custom/OS Sound selection, and live Test Tier preview.

import 'dart:async';
import 'dart:io';
import 'package:file_picker/file_picker.dart';
import 'package:flutter/foundation.dart';
// ignore: deprecated_member_use
import 'package:flutter/material.dart';
import '../design_tokens.g.dart';
import '../models/alert_tier.dart';
import '../models/unified_settings.dart';
import '../services/alert_profile_service.dart';
import '../services/api_service.dart';
import '../services/auth_service.dart';
import '../services/native_alarm_bridge.dart';
import '../services/notification_service.dart';
import '../services/push_service.dart';
import '../services/settings_store.dart';
import '../utils/iana_timezones.dart';
import '../widgets/dry_run_check_sheet.dart';
import '../widgets/stitch_settings_components.dart';
import '../widgets/sync_status_banner.dart';
import '../theme.dart';
import 'event_routing_screen.dart';

String formatCustomSoundLabel(String? customSoundUri) {
  final raw = (customSoundUri ?? '').trim();
  if (raw.isEmpty) return 'Custom Device Sound...';

  String candidate = '';
  final parsed = Uri.tryParse(raw);
  if (parsed != null) {
    final titleParam = parsed.queryParameters['title']?.trim();
    if (titleParam != null && titleParam.isNotEmpty) {
      candidate = titleParam;
    } else if (parsed.pathSegments.isNotEmpty) {
      for (var i = parsed.pathSegments.length - 1; i >= 0; i--) {
        final seg = parsed.pathSegments[i].trim();
        if (seg.isNotEmpty) {
          candidate = seg;
          break;
        }
      }
    }
  }

  if (candidate.isEmpty) {
    candidate = raw;
  }

  try {
    candidate = Uri.decodeComponent(candidate);
  } catch (_) {}

  final slashParts = candidate
      .split(RegExp(r'[/\\]'))
      .where((p) => p.trim().isNotEmpty)
      .toList();
  if (slashParts.isNotEmpty) {
    candidate = slashParts.last.trim();
  }
  if (candidate.contains(':')) {
    final afterColon = candidate.split(':').last.trim();
    if (afterColon.isNotEmpty) {
      candidate = afterColon;
    }
  }

  if (candidate.isEmpty) return 'Custom Device Sound...';
  return 'Custom: $candidate';
}

class AlertTiersScreen extends StatefulWidget {
  const AlertTiersScreen({super.key});

  @override
  State<AlertTiersScreen> createState() => _AlertTiersScreenState();
}

class _AlertTiersScreenState extends State<AlertTiersScreen>
    with WidgetsBindingObserver {
  DeviceAlertPermissions _perms = const DeviceAlertPermissions();
  AlertTierKey? _testingTier;
  final Map<AlertTierKey, double> _draftVolumes = {};

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    _refreshPermissions();
    PushService.instance.loadLocalDevicePrefs();
    unawaited(_hydrateAndSyncSettings());
    NotificationService.instance.isSirenPlaying.addListener(_onSirenChanged);
  }

  Future<void> _hydrateAndSyncSettings() async {
    await SettingsStore.instance.ensureCacheLoaded();
    try {
      final hasUser = AuthService.instance.currentUser != null;
      final token = await ApiService.getAuthToken();
      if (hasUser || token.isNotEmpty || ApiService.hasGetJsonOverride) {
        final isAdmin = AuthService.instance.currentUser?.role == 'admin';
        await SettingsStore.instance.syncAll(isAdmin: isAdmin);
      }
    } catch (_) {}
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed) {
      _refreshPermissions();
      unawaited(_hydrateAndSyncSettings());
    }
  }

  void _onSirenChanged() {
    if (!NotificationService.instance.isSirenPlaying.value &&
        _testingTier != null &&
        mounted) {
      setState(() => _testingTier = null);
    }
  }

  Future<void> _refreshPermissions() async {
    final p = await NativeAlarmBridge.checkPermissions();
    if (mounted) setState(() => _perms = p);
  }

  Future<bool> _saveTier(AlertTierKey key, AlertTierConfig updated) async {
    final synced = await AlertProfileService.instance.updateTier(key, updated);
    await NotificationService.instance
        .syncAndroidChannels(AlertProfileService.instance.profile);
    if (!synced && mounted) {
      showProfileSyncFailureSnackBar(
        context,
        onRetry: () => SettingsStore.instance.hasPendingAlertPatches
            ? SettingsStore.instance.flushPendingAlertPatches()
            : AlertProfileService.instance
                .updateProfile(AlertProfileService.instance.profile),
      );
    }
    return synced;
  }

  Future<bool> _applyPreset(AlertProfilePreset preset) async {
    final next = AlertProfileService.instance.profile.applyPreset(preset);
    final synced = await AlertProfileService.instance.updateProfile(next);
    await NotificationService.instance
        .syncAndroidChannels(AlertProfileService.instance.profile);
    if (!synced && mounted) {
      showProfileSyncFailureSnackBar(
        context,
        onRetry: () => AlertProfileService.instance
            .updateProfile(AlertProfileService.instance.profile),
      );
    }
    return synced;
  }

  Future<void> _showEditDeviceLabelDialog() async {
    final saved = await showDialog<String>(
      context: context,
      builder: (_) => _EditDeviceLabelDialog(
        initialLabel: PushService.instance.deviceLabel.value,
      ),
    );
    if (saved != null) {
      await PushService.instance.setDeviceLabel(saved);
    }
  }

  static String _formatTimeLabel(String hhmm) {
    final parts = hhmm.split(':');
    if (parts.length != 2) return hhmm;
    final hour = int.tryParse(parts[0]);
    final minute = int.tryParse(parts[1]);
    if (hour == null || minute == null) return hhmm;
    final suffix = hour >= 12 ? 'PM' : 'AM';
    final h12 = hour % 12 == 0 ? 12 : hour % 12;
    final mm = minute.toString().padLeft(2, '0');
    return '$h12:$mm $suffix';
  }

  static TimeOfDay _parseTimeOfDay(String hhmm, TimeOfDay fallback) {
    final parts = hhmm.split(':');
    if (parts.length != 2) return fallback;
    final h = int.tryParse(parts[0]);
    final m = int.tryParse(parts[1]);
    if (h == null || m == null || h < 0 || h > 23 || m < 0 || m > 59) {
      return fallback;
    }
    return TimeOfDay(hour: h, minute: m);
  }

  static String _toWireTime(TimeOfDay tod) {
    return '${tod.hour.toString().padLeft(2, '0')}:${tod.minute.toString().padLeft(2, '0')}';
  }

  Future<void> _pickQuietTime(QuietHoursConfig qh,
      {required bool isStart}) async {
    final initial = _parseTimeOfDay(
      isStart ? qh.startTime : qh.endTime,
      isStart
          ? const TimeOfDay(hour: 22, minute: 0)
          : const TimeOfDay(hour: 7, minute: 0),
    );
    final picked = await showTimePicker(context: context, initialTime: initial);
    if (picked == null) return;
    final formatted = _toWireTime(picked);
    await SettingsStore.instance.updateQuietHours(
      isStart
          ? qh.copyWith(startTime: formatted)
          : qh.copyWith(endTime: formatted),
    );
  }

  Future<void> _pickQuietHoursTimeZone(String currentTimeZone) async {
    final options = buildTimeZoneOptions(currentTimeZone);
    final selected = await showModalBottomSheet<String>(
      context: context,
      backgroundColor: MissionControlTheme.surfaceCardStitch,
      isScrollControlled: true,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(
            top: Radius.circular(AppThemeTokens.radiusXl)),
      ),
      builder: (sheetContext) {
        return SafeArea(
          child: ConstrainedBox(
            constraints: BoxConstraints(
              maxHeight: MediaQuery.of(sheetContext).size.height * 0.72,
            ),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Padding(
                  padding: const EdgeInsets.fromLTRB(16, 16, 16, 10),
                  child: Row(
                    children: [
                      const Expanded(
                        child: Text(
                          'Quiet Hours Timezone',
                          style: TextStyle(
                            fontSize: 15,
                            fontWeight: FontWeight.w600,
                            color: MissionControlTheme.textPrimary,
                          ),
                        ),
                      ),
                      IconButton(
                        icon: const Icon(Icons.close,
                            size: 20, color: MissionControlTheme.textSecondary),
                        onPressed: () => Navigator.of(sheetContext).pop(),
                        tooltip: 'Close',
                      ),
                    ],
                  ),
                ),
                const Divider(
                    height: 1, color: MissionControlTheme.borderHairline),
                Flexible(
                  child: ListView.builder(
                    shrinkWrap: true,
                    itemCount: options.length,
                    itemBuilder: (_, index) {
                      final opt = options[index];
                      final isSelected = opt.value == currentTimeZone;
                      return ListTile(
                        key: Key('tz_option_${opt.value}'),
                        dense: true,
                        leading: Icon(
                          Icons.public,
                          size: 18,
                          color: isSelected
                              ? MissionControlTheme.primary
                              : MissionControlTheme.textSecondary,
                        ),
                        title: Text(
                          opt.label,
                          style: TextStyle(
                            fontSize: 13,
                            fontWeight:
                                isSelected ? FontWeight.w600 : FontWeight.w400,
                            color: isSelected
                                ? MissionControlTheme.textPrimary
                                : MissionControlTheme.textSecondary,
                          ),
                        ),
                        trailing: isSelected
                            ? const Icon(Icons.check,
                                size: 18, color: MissionControlTheme.primary)
                            : null,
                        onTap: () => Navigator.of(sheetContext).pop(opt.value),
                      );
                    },
                  ),
                ),
              ],
            ),
          ),
        );
      },
    );
    if (selected != null && selected.isNotEmpty) {
      await SettingsStore.instance.updateTimeZone(selected);
    }
  }

  Future<void> _useDeviceTimeZone() async {
    final detected = DeviceTimeZoneDetector.detect();
    if (detected == null || detected.isEmpty) {
      if (mounted) {
        final fallbackLabel =
            labelForTimeZone(SettingsStore.instance.timeZoneNotifier.value);
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text(
                'Unable to detect a supported device timezone. Keeping $fallbackLabel.'),
          ),
        );
      }
      return;
    }
    await SettingsStore.instance.updateTimeZone(detected);
  }

  Future<void> _pickCustomSound(AlertTierKey key, AlertTierConfig tier) async {
    String? pickedUri;
    if (!kIsWeb && Platform.isAndroid) {
      pickedUri = await NativeAlarmBridge.pickSystemRingtone(
        isAlarm: tier.mode == AlertDeliveryMode.alarm,
      );
    }
    if (pickedUri == null) {
      try {
        final result = await FilePicker.platform.pickFiles(
          type: FileType.audio,
          allowMultiple: false,
        );
        pickedUri = result?.files.single.path;
      } catch (_) {}
    }

    if (pickedUri != null && pickedUri.isNotEmpty) {
      final synced = await _saveTier(
        key,
        tier.copyWith(
            soundType: SoundSourceType.custom, customSoundUri: pickedUri),
      );
      if (synced && mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Custom alert sound saved!')),
        );
      }
    }
  }

  Future<void> _toggleTest(AlertTierKey key, AlertTierConfig tier) async {
    if (_testingTier == key) {
      await NotificationService.instance.stopAudio();
      if (mounted) setState(() => _testingTier = null);
    } else {
      setState(() => _testingTier = key);
      await NotificationService.instance.testTier(tier);
    }
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    NotificationService.instance.isSirenPlaying.removeListener(_onSirenChanged);
    if (_testingTier != null) {
      NotificationService.instance.stopAudio();
    }
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Text('ALERTS & LEVELS'),
        actions: [
          TextButton.icon(
            icon: const Icon(Icons.fact_check_outlined, size: 18),
            label: const Text('Check'),
            onPressed: () => DryRunCheckSheet.show(context),
          ),
          IconButton(
            tooltip: 'Per-Event Routing',
            icon: const Icon(Icons.tune),
            onPressed: () {
              Navigator.push(
                context,
                MaterialPageRoute(builder: (_) => const EventRoutingScreen()),
              );
            },
          ),
        ],
      ),
      body: ValueListenableBuilder<MobileAlertProfile>(
        valueListenable: AlertProfileService.instance.profileNotifier,
        builder: (context, profile, _) {
          return ListView(
            padding: const EdgeInsets.all(14),
            children: [
              _buildSyncStatusBar(),
              const SizedBox(height: 12),
              _buildFourLineSummaryCard(profile),
              const SizedBox(height: 12),
              _buildThisDeviceCard(),
              const SizedBox(height: 12),
              _buildPermissionsCard(),
              const SizedBox(height: 12),
              _buildPresetAndQuietHoursCard(profile),
              const SizedBox(height: 12),
              Card(
                color: MissionControlTheme.surfaceCardStitch,
                shape: RoundedRectangleBorder(
                  borderRadius: BorderRadius.circular(AppThemeTokens.radiusXl),
                  side: const BorderSide(
                      color: MissionControlTheme.borderHairline),
                ),
                child: ListTile(
                  leading: Container(
                    width: 36,
                    height: 36,
                    decoration: BoxDecoration(
                      color: MissionControlTheme.primarySoft,
                      borderRadius:
                          BorderRadius.circular(AppThemeTokens.radiusLg),
                    ),
                    child: const Icon(Icons.alt_route,
                        size: 20, color: MissionControlTheme.primary),
                  ),
                  title: const Text('Configure Per-Event Alert Tiers',
                      style:
                          TextStyle(fontWeight: FontWeight.w600, fontSize: 14)),
                  subtitle: Text(
                    '${profile.categoryDefaults.length} categories • ${profile.eventOverrides.length} event overrides',
                    style: const TextStyle(
                        fontSize: 12, color: MissionControlTheme.textDim),
                  ),
                  trailing: const Icon(Icons.chevron_right),
                  onTap: () {
                    Navigator.push(
                      context,
                      MaterialPageRoute(
                          builder: (_) => const EventRoutingScreen()),
                    );
                  },
                ),
              ),
              const SizedBox(height: 14),
              const Padding(
                padding: EdgeInsets.symmetric(horizontal: 4),
                child: Text(
                  'Customize Tiers',
                  style: TextStyle(
                      fontSize: 12,
                      fontWeight: FontWeight.w600,
                      color: MissionControlTheme.textDim,
                      letterSpacing: 0.4),
                ),
              ),
              const SizedBox(height: 8),
              for (final key in [
                AlertTierKey.critical,
                AlertTierKey.urgent,
                AlertTierKey.standard,
                AlertTierKey.subtle
              ])
                _buildTierCard(key, profile.tiers[key]!),
              const SizedBox(height: 12),
              _buildFourLineSummaryCard(profile),
              const SizedBox(height: 8),
              ValueListenableBuilder<bool>(
                valueListenable: SettingsStore.instance.displayRollupNotifier,
                builder: (_, rollup, __) => Card(
                  color: MissionControlTheme.surfaceCardStitch,
                  shape: RoundedRectangleBorder(
                    borderRadius:
                        BorderRadius.circular(AppThemeTokens.radiusXl),
                    side: const BorderSide(
                        color: MissionControlTheme.borderHairline),
                  ),
                  child: SwitchListTile(
                    title: const Text('Collapse 100%-Impacted Groups',
                        style: TextStyle(
                            fontSize: 14, fontWeight: FontWeight.w600)),
                    subtitle: const Text(
                      'Display rollup only — any impacted site always triggers an alert.',
                      style: TextStyle(
                          fontSize: 12, color: MissionControlTheme.textDim),
                    ),
                    value: rollup,
                    onChanged: (v) =>
                        SettingsStore.instance.updateDisplayRollup(v),
                  ),
                ),
              ),
              const SizedBox(height: 8),
              _buildAllClearCard(),
              const SizedBox(height: 24),
            ],
          );
        },
      ),
    );
  }

  String _formatSyncTimestamp(DateTime? syncedAt) {
    if (syncedAt == null) return 'Synced to account';
    final diff = DateTime.now().difference(syncedAt);
    if (diff.inMinutes < 1) return 'Synced to account · Just now';
    if (diff.inHours < 1) return 'Synced to account · ${diff.inMinutes}m ago';
    if (diff.inDays < 1) return 'Synced to account · ${diff.inHours}h ago';
    return 'Synced to account · ${diff.inDays}d ago';
  }

  Widget _buildSyncStatusBar() {
    return ValueListenableBuilder<SettingsSyncState>(
      valueListenable: SettingsStore.instance.syncStateNotifier,
      builder: (_, syncState, __) {
        return ValueListenableBuilder<DateTime?>(
          valueListenable: SettingsStore.instance.lastSyncedAtNotifier,
          builder: (_, lastSyncedAt, __) {
            final isPending = syncState == SettingsSyncState.pendingSync;
            final isSyncing = syncState == SettingsSyncState.syncing;
            final accentColor = isPending
                ? MissionControlTheme.alertAmber
                : MissionControlTheme.primary;
            final iconData = isPending
                ? Icons.cloud_off_outlined
                : (isSyncing ? Icons.sync : Icons.cloud_done_outlined);
            final statusText = isPending
                ? 'Pending sync · Saved on this device'
                : (isSyncing
                    ? 'Syncing to account...'
                    : _formatSyncTimestamp(lastSyncedAt));

            return Container(
              key: const Key('alert_tiers_sync_status_bar'),
              padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
              decoration: BoxDecoration(
                color: MissionControlTheme.surface,
                borderRadius: BorderRadius.circular(AppThemeTokens.radiusXl),
                border: Border.all(
                  color: accentColor.withValues(alpha: isPending ? 0.65 : 0.45),
                ),
              ),
              child: Row(
                children: [
                  Icon(iconData, size: 18, color: accentColor),
                  const SizedBox(width: 10),
                  Expanded(
                    child: Text(
                      statusText,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: TextStyle(
                        fontSize: 12,
                        fontWeight: FontWeight.w500,
                        color: isPending
                            ? MissionControlTheme.alertAmber
                            : MissionControlTheme.textSecondary,
                      ),
                    ),
                  ),
                  const SizedBox(width: 8),
                  Material(
                    color: MissionControlTheme.surfaceElevated,
                    borderRadius:
                        BorderRadius.circular(AppThemeTokens.radiusMd),
                    child: InkWell(
                      key: const Key('alert_tiers_sync_now_button'),
                      borderRadius:
                          BorderRadius.circular(AppThemeTokens.radiusMd),
                      onTap: isSyncing
                          ? null
                          : () {
                              final isAdmin =
                                  AuthService.instance.currentUser?.role ==
                                      'admin';
                              unawaited(SettingsStore.instance
                                  .syncAll(isAdmin: isAdmin));
                            },
                      child: Padding(
                        padding: const EdgeInsets.symmetric(
                            horizontal: 10, vertical: 6),
                        child: Row(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            Icon(Icons.sync, size: 15, color: accentColor),
                            const SizedBox(width: 5),
                            Text(
                              'Sync',
                              style: TextStyle(
                                fontSize: AppThemeTokens.fontSizeXs,
                                fontWeight: FontWeight.w600,
                                color: accentColor,
                              ),
                            ),
                          ],
                        ),
                      ),
                    ),
                  ),
                ],
              ),
            );
          },
        );
      },
    );
  }

  Widget _buildFourLineSummaryCard(MobileAlertProfile profile) {
    return ValueListenableBuilder<UserContactsSettings>(
      valueListenable: SettingsStore.instance.contactsNotifier,
      builder: (_, contacts, __) {
        final levels = [
          AlertTierKey.critical,
          AlertTierKey.urgent,
          AlertTierKey.standard,
          AlertTierKey.subtle
        ];
        return Card(
          color: MissionControlTheme.surfaceCardStitch,
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(AppThemeTokens.radiusXl),
            side: BorderSide(
                color: MissionControlTheme.primary.withValues(alpha: 0.4)),
          ),
          child: Padding(
            padding: const EdgeInsets.all(12),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Row(
                  children: [
                    Expanded(
                      child: Row(
                        children: [
                          Text(
                            'LIVE ROUTING SUMMARY',
                            style: TextStyle(
                                fontSize: AppThemeTokens.fontSizeXs,
                                fontWeight: FontWeight.bold,
                                color: MissionControlTheme.textSubtle,
                                letterSpacing: 0.9),
                          ),
                          SizedBox(width: 4),
                          StitchHelpButton(
                            title: 'Live Routing Summary',
                            description:
                                'Shows which delivery channels receive alerts at each urgency level for your tracked locations.',
                            helpText:
                                'Critical, Urgent, Standard, and Notice levels each route to the app plus any external channels you enable.',
                          ),
                        ],
                      ),
                    ),
                    StitchStatusPill(
                        label: '4-level',
                        tone: StitchPillTone.primary,
                        monospace: true),
                  ],
                ),
                const SizedBox(height: 8),
                for (final lvl in levels) ...[
                  Padding(
                    padding: const EdgeInsets.symmetric(vertical: 3),
                    child: Row(
                      children: [
                        Container(
                          width: 9,
                          height: 9,
                          decoration: BoxDecoration(
                            color: MissionControlTheme.tierColor(lvl),
                            shape: BoxShape.circle,
                          ),
                        ),
                        const SizedBox(width: 8),
                        SizedBox(
                          width: 72,
                          child: Text(
                            lvl.displayName,
                            style: TextStyle(
                              fontSize: 12,
                              fontWeight: FontWeight.bold,
                              color: MissionControlTheme.tierSoftFg(lvl),
                            ),
                          ),
                        ),
                        Expanded(
                          child: Text(
                            _summaryChannelsFor(lvl, contacts),
                            style: MissionControlTheme.monoStyle(
                                fontSize: AppThemeTokens.fontSizeXs,
                                color: MissionControlTheme.textSecondary),
                          ),
                        ),
                      ],
                    ),
                  ),
                ],
              ],
            ),
          ),
        );
      },
    );
  }

  String _summaryChannelsFor(AlertTierKey lvl, UserContactsSettings contacts) {
    final channels = <String>['App'];
    for (final entry in [
      ('Email', contacts.email),
      ('Telegram', contacts.telegram),
      ('WhatsApp', contacts.whatsapp),
      ('Signal', contacts.signal),
    ]) {
      if (entry.$2.enabled && entry.$2.levels.contains(lvl)) {
        channels.add(entry.$1);
      }
    }
    return channels.join(', ');
  }

  Widget _buildThisDeviceCard() {
    return Card(
      key: const Key('this_device_card'),
      color: MissionControlTheme.surfaceCardStitch,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(AppThemeTokens.radiusXl),
        side: const BorderSide(color: MissionControlTheme.borderHairline),
      ),
      child: Padding(
        padding: const EdgeInsets.all(14),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                const Icon(Icons.smartphone,
                    size: 18, color: MissionControlTheme.textSecondary),
                const SizedBox(width: 8),
                Expanded(
                  child: ValueListenableBuilder<String>(
                    valueListenable: PushService.instance.deviceLabel,
                    builder: (_, label, __) => Text(
                      label,
                      key: const Key('this_device_label'),
                      style: const TextStyle(
                          fontSize: 14, fontWeight: FontWeight.w600),
                      overflow: TextOverflow.ellipsis,
                    ),
                  ),
                ),
                IconButton(
                  key: const Key('edit_device_label_button'),
                  icon: const Icon(Icons.edit,
                      size: 18, color: MissionControlTheme.textSecondary),
                  tooltip: 'Edit device name',
                  visualDensity: VisualDensity.compact,
                  onPressed: _showEditDeviceLabelDialog,
                ),
              ],
            ),
            const Divider(
                height: 16, color: MissionControlTheme.borderHairline),
            ValueListenableBuilder<bool>(
              valueListenable: PushService.instance.devicePushEnabled,
              builder: (_, enabled, __) => ValueListenableBuilder<String>(
                valueListenable: PushService.instance.statusMessage,
                builder: (_, status, __) => Row(
                  children: [
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          const Text(
                            'Push Notifications on This Device',
                            style: TextStyle(
                                fontSize: 14, fontWeight: FontWeight.w500),
                          ),
                          const SizedBox(height: 2),
                          Text(
                            '$status • Only affects this device',
                            key: const Key('this_device_push_status'),
                            style: const TextStyle(
                                fontSize: 12,
                                color: MissionControlTheme.textDim),
                          ),
                        ],
                      ),
                    ),
                    const SizedBox(width: 8),
                    Switch(
                      key: const Key('this_device_push_switch'),
                      value: enabled,
                      onChanged: (v) =>
                          PushService.instance.setDevicePushEnabled(v),
                    ),
                  ],
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildPresetAndQuietHoursCard(MobileAlertProfile profile) {
    final activePreset = profile.detectPreset();
    final caption = activePreset?.caption ??
        'Custom: Individual tier delivery settings have been customized below.';

    return Card(
      key: const Key('alert_preset_card'),
      color: MissionControlTheme.surfaceCardStitch,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(AppThemeTokens.radiusXl),
        side: const BorderSide(color: MissionControlTheme.borderHairline),
      ),
      child: Padding(
        padding: const EdgeInsets.all(14),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            const Text(
              'Alert Profile Preset',
              style: TextStyle(fontSize: 14, fontWeight: FontWeight.w600),
            ),
            const SizedBox(height: 10),
            Container(
              padding: const EdgeInsets.all(4),
              decoration: BoxDecoration(
                color: MissionControlTheme.surfaceElevated,
                borderRadius: BorderRadius.circular(AppThemeTokens.radiusLg),
                border: Border.all(color: MissionControlTheme.borderHairline),
              ),
              child: Row(
                children: [
                  for (final preset in AlertProfilePreset.values)
                    Expanded(
                      child: Material(
                        color: Colors.transparent,
                        child: InkWell(
                          key: Key('preset_${preset.name}'),
                          borderRadius:
                              BorderRadius.circular(AppThemeTokens.radiusMd),
                          onTap: () => _applyPreset(preset),
                          child: Container(
                            padding: const EdgeInsets.symmetric(
                                vertical: 8, horizontal: 6),
                            decoration: BoxDecoration(
                              color: activePreset == preset
                                  ? MissionControlTheme.primary
                                  : Colors.transparent,
                              borderRadius: BorderRadius.circular(
                                  AppThemeTokens.radiusMd),
                            ),
                            child: Text(
                              preset.label,
                              textAlign: TextAlign.center,
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: TextStyle(
                                fontSize: 12,
                                fontWeight: activePreset == preset
                                    ? FontWeight.w700
                                    : FontWeight.w500,
                                color: activePreset == preset
                                    ? AppThemeTokens.textWhite
                                    : MissionControlTheme.textSecondary,
                              ),
                            ),
                          ),
                        ),
                      ),
                    ),
                ],
              ),
            ),
            const SizedBox(height: 8),
            Text(
              caption,
              key: const Key('preset_caption_text'),
              style: const TextStyle(
                  fontSize: 12,
                  color: MissionControlTheme.textDim,
                  height: 1.35),
            ),
            const Divider(
                height: 22, color: MissionControlTheme.borderHairline),
            ValueListenableBuilder<QuietHoursConfig>(
              valueListenable: SettingsStore.instance.quietHoursNotifier,
              builder: (_, qh, __) {
                return Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        Expanded(
                          child: Text(
                            'Quiet Hours (${_formatTimeLabel(qh.startTime)} – ${_formatTimeLabel(qh.endTime)})',
                            key: const Key('quiet_hours_window_label'),
                            style: const TextStyle(
                                fontSize: 14, fontWeight: FontWeight.w500),
                          ),
                        ),
                        Switch(
                          key: const Key('quiet_hours_switch'),
                          value: qh.enabled,
                          onChanged: (v) => SettingsStore.instance
                              .updateQuietHours(qh.copyWith(enabled: v)),
                        ),
                      ],
                    ),
                    if (qh.enabled) ...[
                      const SizedBox(height: 6),
                      Wrap(
                        spacing: 8,
                        runSpacing: 6,
                        children: [
                          ActionChip(
                            key: const Key('quiet_hours_start_chip'),
                            avatar:
                                const Icon(Icons.bedtime_outlined, size: 15),
                            label: Text(
                                'Start: ${_formatTimeLabel(qh.startTime)}',
                                style: const TextStyle(
                                    fontSize: AppThemeTokens.fontSizeXs)),
                            onPressed: () => _pickQuietTime(qh, isStart: true),
                          ),
                          ActionChip(
                            key: const Key('quiet_hours_end_chip'),
                            avatar:
                                const Icon(Icons.wb_sunny_outlined, size: 15),
                            label: Text('End: ${_formatTimeLabel(qh.endTime)}',
                                style: const TextStyle(
                                    fontSize: AppThemeTokens.fontSizeXs)),
                            onPressed: () => _pickQuietTime(qh, isStart: false),
                          ),
                        ],
                      ),
                      const SizedBox(height: 12),
                      ValueListenableBuilder<String>(
                        valueListenable:
                            SettingsStore.instance.timeZoneNotifier,
                        builder: (_, currentTz, __) {
                          return Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              const Text(
                                'Timezone',
                                style: TextStyle(
                                  fontSize: 12,
                                  fontWeight: FontWeight.w500,
                                  color: MissionControlTheme.textSecondary,
                                ),
                              ),
                              const SizedBox(height: 6),
                              Material(
                                color: Colors.transparent,
                                child: InkWell(
                                  key: const Key(
                                      'quiet_hours_timezone_selector'),
                                  borderRadius: BorderRadius.circular(
                                      AppThemeTokens.radiusMd),
                                  onTap: () =>
                                      _pickQuietHoursTimeZone(currentTz),
                                  child: Container(
                                    width: double.infinity,
                                    padding: const EdgeInsets.symmetric(
                                        horizontal: 12, vertical: 10),
                                    decoration: BoxDecoration(
                                      color: MissionControlTheme.canvas,
                                      borderRadius: BorderRadius.circular(
                                          AppThemeTokens.radiusMd),
                                      border: Border.all(
                                          color:
                                              MissionControlTheme.borderStrong),
                                    ),
                                    child: Row(
                                      children: [
                                        const Icon(
                                          Icons.public,
                                          size: 18,
                                          color:
                                              MissionControlTheme.textSecondary,
                                        ),
                                        const SizedBox(width: 8),
                                        Expanded(
                                          child: Text(
                                            labelForTimeZone(currentTz),
                                            key: const Key(
                                                'quiet_hours_timezone_value'),
                                            maxLines: 1,
                                            overflow: TextOverflow.ellipsis,
                                            style: const TextStyle(
                                              fontSize: 13,
                                              color: MissionControlTheme
                                                  .textPrimary,
                                              fontFeatures: [
                                                FontFeature.tabularFigures()
                                              ],
                                            ),
                                          ),
                                        ),
                                        const SizedBox(width: 8),
                                        const Icon(
                                          Icons.expand_more,
                                          size: 18,
                                          color:
                                              MissionControlTheme.textSecondary,
                                        ),
                                      ],
                                    ),
                                  ),
                                ),
                              ),
                              const SizedBox(height: 8),
                              Material(
                                color: Colors.transparent,
                                child: InkWell(
                                  key: const Key(
                                      'quiet_hours_use_device_timezone_button'),
                                  borderRadius: BorderRadius.circular(
                                      AppThemeTokens.radiusMd),
                                  onTap: _useDeviceTimeZone,
                                  child: Container(
                                    padding: const EdgeInsets.symmetric(
                                        horizontal: 10, vertical: 6),
                                    decoration: BoxDecoration(
                                      color:
                                          MissionControlTheme.surfaceElevated,
                                      borderRadius: BorderRadius.circular(
                                          AppThemeTokens.radiusMd),
                                      border: Border.all(
                                          color:
                                              MissionControlTheme.borderStrong),
                                    ),
                                    child: const Row(
                                      mainAxisSize: MainAxisSize.min,
                                      children: [
                                        Icon(
                                          Icons.my_location,
                                          size: 15,
                                          color:
                                              MissionControlTheme.onPrimarySoft,
                                        ),
                                        SizedBox(width: 6),
                                        Text(
                                          'Use device timezone',
                                          style: TextStyle(
                                            fontSize: 12,
                                            fontWeight: FontWeight.w500,
                                            color: MissionControlTheme
                                                .onPrimarySoft,
                                          ),
                                        ),
                                      ],
                                    ),
                                  ),
                                ),
                              ),
                              const SizedBox(height: 8),
                              const Text(
                                'Quiet Hours evaluate in this timezone across all devices.',
                                style: TextStyle(
                                  fontSize: AppThemeTokens.fontSizeXs,
                                  color: MissionControlTheme.textDim,
                                  height: 1.35,
                                ),
                              ),
                            ],
                          );
                        },
                      ),
                      const Divider(
                          height: 22,
                          color: MissionControlTheme.borderHairline),
                      const Text(
                        'Levels allowed to bypass Quiet Hours',
                        style: TextStyle(
                            fontSize: AppThemeTokens.fontSizeXs,
                            color: MissionControlTheme.textDim),
                      ),
                      const SizedBox(height: 6),
                      Wrap(
                        spacing: 6,
                        runSpacing: 6,
                        children: [
                          AlertTierKey.critical,
                          AlertTierKey.urgent,
                          AlertTierKey.standard,
                          AlertTierKey.subtle
                        ].map((lvl) {
                          final selected = qh.bypassLevels.contains(lvl);
                          return FilterChip(
                            label: Text(lvl.displayName,
                                style: const TextStyle(
                                    fontSize: AppThemeTokens.fontSizeXs)),
                            selected: selected,
                            onSelected: (on) {
                              final next =
                                  List<AlertTierKey>.from(qh.bypassLevels);
                              if (on && !next.contains(lvl)) next.add(lvl);
                              if (!on) next.remove(lvl);
                              SettingsStore.instance.updateQuietHours(
                                  qh.copyWith(bypassLevels: next));
                            },
                          );
                        }).toList(),
                      ),
                      const SizedBox(height: 8),
                      ValueListenableBuilder<String?>(
                        valueListenable:
                            SettingsStore.instance.snoozeUntilIsoNotifier,
                        builder: (_, untilIso, __) {
                          final until = untilIso != null
                              ? DateTime.tryParse(untilIso)
                              : null;
                          final active =
                              until != null && until.isAfter(DateTime.now());
                          return Wrap(
                            spacing: 6,
                            crossAxisAlignment: WrapCrossAlignment.center,
                            children: [
                              const Text('Snooze:',
                                  style: TextStyle(
                                      fontSize: AppThemeTokens.fontSizeXs,
                                      color: MissionControlTheme.textDim)),
                              ActionChip(
                                  label: const Text('1h',
                                      style: TextStyle(
                                          fontSize: AppThemeTokens.fontSizeXs)),
                                  onPressed: () =>
                                      SettingsStore.instance.setSnoozeHours(1)),
                              ActionChip(
                                  label: const Text('4h',
                                      style: TextStyle(
                                          fontSize: AppThemeTokens.fontSizeXs)),
                                  onPressed: () =>
                                      SettingsStore.instance.setSnoozeHours(4)),
                              ActionChip(
                                label: Text(active ? 'Clear' : 'Off',
                                    style: const TextStyle(
                                        fontSize: AppThemeTokens.fontSizeXs)),
                                onPressed: () =>
                                    SettingsStore.instance.setSnoozeHours(0),
                              ),
                            ],
                          );
                        },
                      ),
                    ],
                  ],
                );
              },
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildAllClearCard() {
    return ValueListenableBuilder<AllClearConfig>(
      valueListenable: SettingsStore.instance.allClearNotifier,
      builder: (_, ac, __) {
        return Card(
          child: Padding(
            padding: const EdgeInsets.all(14),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    const Expanded(
                      child: Wrap(
                        spacing: 4,
                        runSpacing: 4,
                        crossAxisAlignment: WrapCrossAlignment.center,
                        children: [
                          Text('All-Clear Notifications',
                              style: TextStyle(
                                  fontSize: 14, fontWeight: FontWeight.bold)),
                          StitchHelpButton(
                            title: 'All-Clear Notifications',
                            description:
                                'Controls how you are notified when an active weather or hazard alert for a tracked location expires or ends.',
                            helpText:
                                'Use Uniform to apply one alert level to all ended notices, or Per Level to step down based on the original urgency.',
                          ),
                          StitchStatusPill(
                              label: 'Synced to account',
                              tone: StitchPillTone.primary),
                        ],
                      ),
                    ),
                    DropdownButton<String>(
                      value: ac.mode,
                      underline: const SizedBox.shrink(),
                      items: const [
                        DropdownMenuItem(
                            value: 'uniform',
                            child: Text('Uniform',
                                style: TextStyle(fontSize: 12))),
                        DropdownMenuItem(
                            value: 'per_level',
                            child: Text('Per Level',
                                style: TextStyle(fontSize: 12))),
                      ],
                      onChanged: (m) {
                        if (m != null) {
                          SettingsStore.instance
                              .updateAllClear(ac.copyWith(mode: m));
                        }
                      },
                    ),
                  ],
                ),
                if (ac.mode != 'per_level') ...[
                  const SizedBox(height: 12),
                  DropdownButtonFormField<AlertTierKey>(
                    initialValue: ac.defaultLevel,
                    decoration: const InputDecoration(
                      labelText: 'All-Clear Level',
                      border: OutlineInputBorder(),
                      isDense: true,
                    ),
                    items: AlertTierKey.values
                        .map((k) => DropdownMenuItem(
                            value: k, child: Text(k.displayName)))
                        .toList(),
                    onChanged: (k) {
                      if (k != null) {
                        SettingsStore.instance
                            .updateAllClear(ac.copyWith(defaultLevel: k));
                      }
                    },
                  ),
                ] else ...[
                  const SizedBox(height: 6),
                  for (final src in [
                    AlertTierKey.critical,
                    AlertTierKey.urgent,
                    AlertTierKey.standard,
                    AlertTierKey.subtle
                  ])
                    Padding(
                      padding: const EdgeInsets.only(bottom: 6),
                      child: Row(
                        children: [
                          Expanded(
                              child: Text('When ${src.displayName} ends',
                                  style: const TextStyle(fontSize: 12))),
                          DropdownButton<AlertTierKey>(
                            value: ac.perLevel[src] ?? ac.defaultLevel,
                            underline: const SizedBox.shrink(),
                            items: AlertTierKey.values
                                .map((k) => DropdownMenuItem(
                                    value: k,
                                    child: Text(k.displayName,
                                        style: const TextStyle(fontSize: 12))))
                                .toList(),
                            onChanged: (k) {
                              if (k == null) return;
                              final next = Map<AlertTierKey, AlertTierKey>.from(
                                  ac.perLevel)
                                ..[src] = k;
                              SettingsStore.instance
                                  .updateAllClear(ac.copyWith(perLevel: next));
                            },
                          ),
                        ],
                      ),
                    ),
                ],
              ],
            ),
          ),
        );
      },
    );
  }

  Widget _buildPermissionsCard() {
    final isAndroid = !kIsWeb && Platform.isAndroid;
    final isIos = !kIsWeb && Platform.isIOS;
    return Card(
      color: MissionControlTheme.surfaceCardStitch,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(AppThemeTokens.radiusXl),
        side: const BorderSide(color: MissionControlTheme.borderHairline),
      ),
      child: Padding(
        padding: const EdgeInsets.all(14),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                const Icon(Icons.verified_user_outlined,
                    size: 18, color: MissionControlTheme.accentBlue),
                const SizedBox(width: 8),
                const Expanded(
                  child: Text('Notification Permissions',
                      style:
                          TextStyle(fontWeight: FontWeight.bold, fontSize: 13)),
                ),
                const SizedBox(width: 6),
                const StitchStatusPill(
                    label: 'This device only', tone: StitchPillTone.neutral),
                IconButton(
                  icon: const Icon(Icons.refresh, size: 18),
                  visualDensity: VisualDensity.compact,
                  onPressed: _refreshPermissions,
                  tooltip: 'Refresh permission status',
                ),
              ],
            ),
            const SizedBox(height: 6),
            Wrap(
              spacing: 8,
              runSpacing: 6,
              children: [
                _permChip('Notifications', _perms.notifications, () async {
                  final granted =
                      await NotificationService.instance.requestPermissions();
                  if (!granted) {
                    await NativeAlarmBridge.openAppNotificationSettings();
                  }
                  await _refreshPermissions();
                }),
                if (isAndroid) ...[
                  _permChip('DND Override', _perms.dndOverride,
                      NativeAlarmBridge.openDndSettings),
                  _permChip('Lock-Screen Alarm', _perms.fullScreenIntent,
                      NativeAlarmBridge.openFullScreenIntentSettings),
                ],
                if (isIos)
                  _permChip(
                    _perms.criticalAlerts
                        ? 'Critical Alerts'
                        : 'Time-Sensitive Fallback',
                    _perms.criticalAlerts,
                    NativeAlarmBridge.openDndSettings,
                  ),
              ],
            ),
          ],
        ),
      ),
    );
  }

  Widget _permChip(String label, bool granted, VoidCallback onTap) {
    return ActionChip(
      avatar: Icon(
        granted ? Icons.check_circle : Icons.warning_amber,
        size: 16,
        color: granted
            ? MissionControlTheme.safeGreen
            : MissionControlTheme.alertYellow,
      ),
      label: Text(label,
          style: const TextStyle(fontSize: AppThemeTokens.fontSizeXs)),
      onPressed: onTap,
    );
  }

  Widget _buildTierCard(AlertTierKey key, AlertTierConfig tier) {
    final color = MissionControlTheme.tierColor(key);
    final isTesting = _testingTier == key;
    final displayVolume =
        (_draftVolumes[key] ?? tier.overrideVolume).clamp(0.1, 1.0);
    final dropdownValue = tier.soundType == SoundSourceType.bundled
        ? tier.soundId
        : '__${tier.soundType.name}__';
    final customSoundLabel = formatCustomSoundLabel(tier.customSoundUri);

    return Container(
      margin: const EdgeInsets.only(bottom: 10),
      decoration: BoxDecoration(
        color: MissionControlTheme.surfaceCardStitch,
        borderRadius: BorderRadius.circular(AppThemeTokens.radiusXl),
        border: Border.all(color: MissionControlTheme.borderHairline),
      ),
      clipBehavior: Clip.antiAlias,
      child: Container(
        decoration: BoxDecoration(
          border: Border(
            left: BorderSide(color: color, width: 3),
          ),
        ),
        child: ExpansionTile(
          initiallyExpanded: false,
          shape: const Border(),
          collapsedShape: const Border(),
          leading: Container(
            width: 30,
            height: 30,
            decoration: BoxDecoration(
              color: MissionControlTheme.tierSoftBg(key),
              borderRadius: BorderRadius.circular(AppThemeTokens.radiusMd),
              border: Border.all(color: color.withValues(alpha: 0.6)),
            ),
            child: Icon(
              tier.mode == AlertDeliveryMode.alarm
                  ? Icons.alarm
                  : Icons.notifications_active,
              size: 16,
              color: MissionControlTheme.tierSoftFg(key),
            ),
          ),
          title: Row(
            children: [
              Expanded(
                child: Text(
                  '${tier.label.toUpperCase()} TIER',
                  style: TextStyle(
                      fontWeight: FontWeight.bold,
                      color: MissionControlTheme.tierSoftFg(key),
                      fontSize: 14),
                ),
              ),
              StitchHelpButton(
                title: '${tier.label} Tier',
                description:
                    'Customize delivery mode, vibration, Do Not Disturb override, and tone for ${tier.label.toLowerCase()}-level location alerts.',
                helpText:
                    'Changes sync across your account and update this device\'s notification behavior.',
              ),
              const SizedBox(width: 6),
              const StitchStatusPill(
                  label: 'Synced to account', tone: StitchPillTone.primary),
            ],
          ),
          subtitle: Text(
            '${tier.mode == AlertDeliveryMode.alarm ? "Alarm" : (tier.mode == AlertDeliveryMode.silent ? "Silent" : "Notification")} • '
            'Vibrate: ${tier.vibrate.name} • '
            '${tier.overrideSilent ? "Override ${(displayVolume * 100).round()}%" : "Respects Silent"} • '
            '${tier.bypassDnd ? "Bypass DND" : "Respects DND"}',
            style: const TextStyle(
                fontSize: AppThemeTokens.fontSizeXs,
                color: MissionControlTheme.textDim),
          ),
          childrenPadding: const EdgeInsets.fromLTRB(14, 0, 14, 14),
          children: [
            const Divider(),
            // 1. Delivery Mode
            Row(
              children: [
                const Expanded(
                    child:
                        Text('Delivery Mode', style: TextStyle(fontSize: 13))),
                SegmentedButton<AlertDeliveryMode>(
                  segments: const [
                    ButtonSegment(
                        value: AlertDeliveryMode.silent,
                        label: Text('Silent',
                            style: TextStyle(
                                fontSize: AppThemeTokens.fontSizeXs))),
                    ButtonSegment(
                        value: AlertDeliveryMode.notification,
                        label: Text('Notify',
                            style: TextStyle(
                                fontSize: AppThemeTokens.fontSizeXs))),
                    ButtonSegment(
                        value: AlertDeliveryMode.alarm,
                        label: Text('Alarm',
                            style: TextStyle(
                                fontSize: AppThemeTokens.fontSizeXs))),
                  ],
                  selected: {tier.mode},
                  onSelectionChanged: (s) =>
                      _saveTier(key, tier.copyWith(mode: s.first)),
                ),
              ],
            ),
            const SizedBox(height: 10),
            // 2. Vibrate Pattern
            Row(
              children: [
                const Expanded(
                    child: Text('Vibration', style: TextStyle(fontSize: 13))),
                SegmentedButton<VibratePattern>(
                  segments: const [
                    ButtonSegment(
                        value: VibratePattern.none,
                        label: Text('None',
                            style: TextStyle(
                                fontSize: AppThemeTokens.fontSizeXs))),
                    ButtonSegment(
                        value: VibratePattern.once,
                        label: Text('Once',
                            style: TextStyle(
                                fontSize: AppThemeTokens.fontSizeXs))),
                    ButtonSegment(
                        value: VibratePattern.constant,
                        label: Text('Constant',
                            style: TextStyle(
                                fontSize: AppThemeTokens.fontSizeXs))),
                  ],
                  selected: {tier.vibrate},
                  onSelectionChanged: (s) =>
                      _saveTier(key, tier.copyWith(vibrate: s.first)),
                ),
              ],
            ),
            const SizedBox(height: 6),
            // 3. Override Silent & Volume
            SwitchListTile(
              contentPadding: EdgeInsets.zero,
              title: const Text('Override Silent Mode & Volume',
                  style: TextStyle(fontSize: 13)),
              subtitle: const Text(
                  'Plays on Alarm stream even if ringer/notification volume is muted',
                  style: TextStyle(
                      fontSize: AppThemeTokens.fontSizeXs,
                      color: MissionControlTheme.textDim)),
              value: tier.overrideSilent,
              onChanged: (v) =>
                  _saveTier(key, tier.copyWith(overrideSilent: v)),
            ),
            if (tier.overrideSilent)
              Row(
                children: [
                  const Icon(Icons.volume_up,
                      size: 18, color: MissionControlTheme.textDim),
                  Expanded(
                    child: Slider(
                      value: displayVolume,
                      min: 0.1,
                      max: 1.0,
                      divisions: 9,
                      label: '${(displayVolume * 100).round()}%',
                      onChanged: (v) => setState(() => _draftVolumes[key] = v),
                      onChangeEnd: (v) async {
                        setState(() => _draftVolumes[key] = v);
                        await _saveTier(key, tier.copyWith(overrideVolume: v));
                        if (mounted && _draftVolumes[key] == v) {
                          setState(() => _draftVolumes.remove(key));
                        }
                      },
                    ),
                  ),
                  Text('${(displayVolume * 100).round()}%',
                      style: const TextStyle(
                          fontSize: 12, fontWeight: FontWeight.bold)),
                ],
              ),
            // 4. Bypass DND
            SwitchListTile(
              contentPadding: EdgeInsets.zero,
              title: const Text('Bypass Do Not Disturb (DND)',
                  style: TextStyle(fontSize: 13)),
              value: tier.bypassDnd,
              onChanged: (v) => _saveTier(key, tier.copyWith(bypassDnd: v)),
            ),
            // 5. Sound Selector
            const SizedBox(height: 6),
            Row(
              children: [
                const Text('Sound', style: TextStyle(fontSize: 13)),
                const SizedBox(width: 12),
                Expanded(
                  child: DropdownButtonFormField<String>(
                    key: ValueKey(
                        'sound_${key.wire}_${dropdownValue}_${tier.customSoundUri ?? ''}'),
                    initialValue: dropdownValue,
                    isExpanded: true,
                    decoration: const InputDecoration(
                      isDense: true,
                      contentPadding:
                          EdgeInsets.symmetric(horizontal: 10, vertical: 8),
                      border: OutlineInputBorder(),
                    ),
                    items: [
                      for (final tone in BundledToneCatalog.all)
                        DropdownMenuItem(
                          value: tone.id,
                          child: Text('[${tone.category}] ${tone.label}',
                              style: const TextStyle(fontSize: 12)),
                        ),
                      const DropdownMenuItem(
                          value: '__system__',
                          child: Text('System Default',
                              style: TextStyle(fontSize: 12))),
                      DropdownMenuItem(
                        value: '__custom__',
                        child: Text(
                          customSoundLabel,
                          overflow: TextOverflow.ellipsis,
                          style: const TextStyle(fontSize: 12),
                        ),
                      ),
                      const DropdownMenuItem(
                          value: '__none__',
                          child: Text('Silent (No Sound)',
                              style: TextStyle(fontSize: 12))),
                    ],
                    onChanged: (val) async {
                      if (val == null) return;
                      if (val == '__system__') {
                        await _saveTier(key,
                            tier.copyWith(soundType: SoundSourceType.system));
                      } else if (val == '__none__') {
                        await _saveTier(key,
                            tier.copyWith(soundType: SoundSourceType.none));
                      } else if (val == '__custom__') {
                        await _pickCustomSound(key, tier);
                      } else {
                        await _saveTier(
                            key,
                            tier.copyWith(
                                soundType: SoundSourceType.bundled,
                                soundId: val));
                      }
                    },
                  ),
                ),
              ],
            ),
            const SizedBox(height: 6),
            Align(
              alignment: Alignment.centerLeft,
              child: Text(
                'This device only · Fallback: ${BundledToneCatalog.byId(tier.soundId).label}',
                style: const TextStyle(
                    fontSize: AppThemeTokens.fontSizeXs,
                    color: MissionControlTheme.textDim),
              ),
            ),
            const SizedBox(height: 8),
            Wrap(
              spacing: 8,
              runSpacing: 6,
              children: [
                OutlinedButton.icon(
                  icon: const Icon(Icons.library_music, size: 16),
                  label: const Text('Pick Custom Sound',
                      style: TextStyle(fontSize: 12)),
                  onPressed: () => _pickCustomSound(key, tier),
                ),
                if (!kIsWeb && Platform.isAndroid)
                  OutlinedButton.icon(
                    icon: const Icon(Icons.settings_applications, size: 16),
                    label: const Text('Device Notification Settings',
                        style: TextStyle(fontSize: 12)),
                    onPressed: () => NativeAlarmBridge.openChannelSettings(
                        NotificationService.channelIdForTier(key)),
                  ),
              ],
            ),
            // 6. Alarm Auto-Stop Timeout
            if (tier.mode == AlertDeliveryMode.alarm) ...[
              const SizedBox(height: 10),
              Row(
                children: [
                  const Expanded(
                      child: Text('Alarm Auto-Stop Timeout',
                          style: TextStyle(fontSize: 13))),
                  DropdownButton<int>(
                    value: [30, 60, 120, 300].contains(tier.alarmTimeoutSec)
                        ? tier.alarmTimeoutSec
                        : 60,
                    items: const [
                      DropdownMenuItem(value: 30, child: Text('30 sec')),
                      DropdownMenuItem(value: 60, child: Text('60 sec')),
                      DropdownMenuItem(value: 120, child: Text('2 min')),
                      DropdownMenuItem(value: 300, child: Text('5 min')),
                    ],
                    onChanged: (sec) {
                      if (sec != null) {
                        _saveTier(key, tier.copyWith(alarmTimeoutSec: sec));
                      }
                    },
                  ),
                ],
              ),
            ],
            const SizedBox(height: 10),
            // 7. Test Tier Button
            SizedBox(
              width: double.infinity,
              child: ElevatedButton.icon(
                icon: Icon(isTesting ? Icons.stop : Icons.play_arrow, size: 18),
                label: Text(isTesting
                    ? 'STOP TEST'
                    : 'TEST ${tier.label.toUpperCase()} TIER'),
                style: ElevatedButton.styleFrom(
                  backgroundColor:
                      isTesting ? MissionControlTheme.alertRed : color,
                  foregroundColor: AppThemeTokens.textWhite,
                ),
                onPressed: () => _toggleTest(key, tier),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _EditDeviceLabelDialog extends StatefulWidget {
  final String initialLabel;

  const _EditDeviceLabelDialog({required this.initialLabel});

  @override
  State<_EditDeviceLabelDialog> createState() => _EditDeviceLabelDialogState();
}

class _EditDeviceLabelDialogState extends State<_EditDeviceLabelDialog> {
  late final TextEditingController _controller;

  @override
  void initState() {
    super.initState();
    _controller = TextEditingController(text: widget.initialLabel);
  }

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return AlertDialog(
      title: const Text('Edit Device Name'),
      content: TextField(
        key: const Key('edit_device_label_field'),
        controller: _controller,
        autofocus: true,
        maxLength: 64,
        decoration: const InputDecoration(
          hintText: 'e.g. Pixel 9 or Work Tablet',
          border: OutlineInputBorder(),
          isDense: true,
        ),
        onSubmitted: (val) => Navigator.pop(context, val),
      ),
      actions: [
        TextButton(
          onPressed: () => Navigator.pop(context),
          child: const Text('Cancel'),
        ),
        FilledButton(
          onPressed: () => Navigator.pop(context, _controller.text),
          child: const Text('Save'),
        ),
      ],
    );
  }
}
