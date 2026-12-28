// client/lib/screens/contact_methods_screen.dart
// Screen 2: Contact Methods (User) — Pinned Always On Connected App + OS health badges,
// 4 Local OS Channels pills, registered devices with Test action, and 4 external contact
// methods (Email, Telegram, WhatsApp, Signal) with monospace destination inputs,
// urgency-colored tier toggles, and Send Test.

import 'dart:io';
import 'package:flutter/foundation.dart';
// ignore: deprecated_member_use
import 'package:flutter/material.dart';
import '../design_tokens.g.dart';
import '../models/alert_tier.dart';
import '../models/unified_settings.dart';
import '../services/auth_service.dart';
import '../services/native_alarm_bridge.dart';
import '../services/notification_service.dart';
import '../services/settings_store.dart';
import '../theme.dart';
import '../widgets/stitch_settings_components.dart';
import 'admin_dispatchers_screen.dart';
import 'alert_tiers_screen.dart';

/// Contacts tab body rendered by SettingsScreen's 4-tab switcher.
class ContactsTabContent extends StatefulWidget {
  final VoidCallback? onOpenAdminDispatchers;
  final EdgeInsetsGeometry padding;

  const ContactsTabContent({
    super.key,
    this.onOpenAdminDispatchers,
    this.padding = const EdgeInsets.all(14),
  });

  @override
  State<ContactsTabContent> createState() => _ContactsTabContentState();
}

class _ContactsTabContentState extends State<ContactsTabContent> {
  DeviceAlertPermissions _perms = const DeviceAlertPermissions();
  final Map<String, TextEditingController> _destControllers = {};
  final Map<String, Map<String, dynamic>> _testResults = {};
  String? _testingMethod;
  bool _saving = false;

  static const List<AlertTierKey> _levels = [
    AlertTierKey.critical,
    AlertTierKey.urgent,
    AlertTierKey.standard,
    AlertTierKey.subtle,
  ];

  static const List<(String, String, IconData, String)> _optionalMethods = [
    ('email', 'Email', Icons.mail_outline, 'you@company.com, ops@agency.gov'),
    ('telegram', 'Telegram', Icons.send_outlined, '-100123456789'),
    ('whatsapp', 'WhatsApp', Icons.chat_outlined, '+15551234567'),
    ('signal', 'Signal', Icons.lock_outline, '+15559876543'),
  ];

  @override
  void initState() {
    super.initState();
    for (final m in _optionalMethods) {
      _destControllers[m.$1] = TextEditingController();
    }
    _syncControllers(SettingsStore.instance.contactsNotifier.value);
    SettingsStore.instance.contactsNotifier.addListener(_onContactsChanged);
    _refreshPermissions();
    final isAdmin =
        AuthService.instance.currentUser?.role.toLowerCase() == 'admin';
    SettingsStore.instance.syncAll(isAdmin: isAdmin);
  }

  @override
  void dispose() {
    SettingsStore.instance.contactsNotifier.removeListener(_onContactsChanged);
    for (final c in _destControllers.values) {
      c.dispose();
    }
    super.dispose();
  }

  void _onContactsChanged() {
    if (mounted) {
      _syncControllers(SettingsStore.instance.contactsNotifier.value);
    }
  }

  void _syncControllers(UserContactsSettings contacts) {
    for (final m in _optionalMethods) {
      final ctrl = _destControllers[m.$1]!;
      final target = contacts.methodById(m.$1).destination;
      if (ctrl.text != target) ctrl.text = target;
    }
  }

  Future<void> _refreshPermissions() async {
    try {
      final p = await NativeAlarmBridge.checkPermissions();
      if (mounted) setState(() => _perms = p);
    } catch (_) {}
  }

  Future<void> _saveContacts(UserContactsSettings next) async {
    setState(() => _saving = true);
    final ok = await SettingsStore.instance.saveContacts(next);
    if (!mounted) return;
    setState(() => _saving = false);
    if (!ok) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Saved locally — server sync failed.')),
      );
    }
  }

  Future<void> _testMethod(String method) async {
    final startedAt = DateTime.now();
    setState(() => _testingMethod = method);
    final res = await SettingsStore.instance.testContactMethod(method);
    if (!mounted) return;
    final normalized = Map<String, dynamic>.from(res);
    normalized['latencyMs'] ??=
        DateTime.now().difference(startedAt).inMilliseconds;
    normalized['checkedAt'] ??= DateTime.now().toIso8601String();
    setState(() {
      _testingMethod = null;
      _testResults[method] = normalized;
    });
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
          content: Text(normalized['message']?.toString() ??
              'Test triggered for $method.')),
    );
  }

  void _openOsChannel(AlertTierKey tier) {
    if (!kIsWeb && Platform.isAndroid) {
      NativeAlarmBridge.openChannelSettings(
          NotificationService.channelIdForTier(tier));
      return;
    }
    Navigator.push(
      context,
      MaterialPageRoute(builder: (_) => const AlertTiersScreen()),
    );
  }

  @override
  Widget build(BuildContext context) {
    final palette = context.palette;
    final isAdmin =
        AuthService.instance.currentUser?.role.toLowerCase() == 'admin';

    return ValueListenableBuilder<UserContactsSettings>(
      valueListenable: SettingsStore.instance.contactsNotifier,
      builder: (context, contacts, _) {
        final pushAvail = contacts.availability['push'] ??
            const DispatcherAvailability(enabled: true, configured: true);

        return ListView(
          padding: widget.padding,
          children: [
            if (_saving)
              Padding(
                padding: const EdgeInsets.only(bottom: 8),
                child: LinearProgressIndicator(
                  minHeight: 2,
                  color: palette.primary,
                  backgroundColor: palette.borderHairline,
                ),
              ),
            // Pinned Always On Connected App Card
            Container(
              decoration: BoxDecoration(
                color: palette.surfaceCardStitch,
                borderRadius: BorderRadius.circular(AppThemeTokens.radiusXl),
                border: Border.all(color: palette.borderStrong),
              ),
              clipBehavior: Clip.antiAlias,
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Container(
                    padding: const EdgeInsets.symmetric(
                        horizontal: 14, vertical: 10),
                    decoration: BoxDecoration(
                      color: palette.surfaceElevated,
                      border: Border(
                        bottom: BorderSide(color: palette.borderHairline),
                      ),
                    ),
                    child: Row(
                      children: [
                        Container(
                          width: 30,
                          height: 30,
                          decoration: BoxDecoration(
                            color: palette.primarySoft,
                            borderRadius:
                                BorderRadius.circular(AppThemeTokens.radiusLg),
                            border: Border.all(color: palette.primary),
                          ),
                          child: Icon(
                            Icons.devices,
                            size: 16,
                            color: palette.onPrimarySoft,
                          ),
                        ),
                        const SizedBox(width: 10),
                        Expanded(
                          child: Row(
                            children: [
                              Text(
                                'Connected App',
                                style: TextStyle(
                                  fontSize: 14,
                                  fontWeight: FontWeight.w600,
                                  color: palette.textPrimary,
                                ),
                              ),
                              const SizedBox(width: 4),
                              const StitchHelpButton(
                                title: 'Connected App',
                                description:
                                    'Mobile push alerts are always delivered to devices signed in to your account for your tracked locations.',
                                helpText:
                                    'Use Device Notification Settings or Sounds & Tiers below to customize alert volume, vibration, and quiet-hours behavior on this device.',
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
                  ),
                  Padding(
                    padding: const EdgeInsets.all(14),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          'Alerts matching your Alert Settings are always delivered to your connected app devices.',
                          style: TextStyle(
                            fontSize: 12,
                            color: palette.textSecondary,
                            height: 1.4,
                          ),
                        ),
                        const SizedBox(height: 10),
                        Wrap(
                          spacing: 6,
                          runSpacing: 6,
                          children: [
                            StitchStatusPill(
                              label: _perms.notifications
                                  ? 'OS Ready'
                                  : 'Blocked by OS',
                              tone: _perms.notifications
                                  ? StitchPillTone.healthy
                                  : StitchPillTone.warning,
                            ),
                            StitchStatusPill(
                              label: _perms.dndOverride
                                  ? 'DND Bypass On'
                                  : 'No DND Bypass',
                              tone: _perms.dndOverride
                                  ? StitchPillTone.healthy
                                  : StitchPillTone.neutral,
                            ),
                            if (!pushAvail.configured)
                              const StitchStatusPill(
                                label: 'Mobile Push Needs Setup',
                                tone: StitchPillTone.warning,
                              ),
                          ],
                        ),
                        const SizedBox(height: 12),
                        // 4 Local OS Channels Pills (Critical / Urgent / Standard / Notice)
                        Text(
                          'LOCAL OS CHANNELS',
                          style: TextStyle(
                            fontSize: AppThemeTokens.fontSizeXs,
                            fontWeight: FontWeight.w600,
                            color: palette.textSubtle,
                            letterSpacing: 0.6,
                          ),
                        ),
                        const SizedBox(height: 6),
                        Wrap(
                          spacing: 6,
                          runSpacing: 6,
                          children: _levels.map((lvl) {
                            final dot = MissionControlTheme.tierColor(lvl,
                                palette: palette);
                            final bg = MissionControlTheme.tierSoftBg(lvl,
                                palette: palette);
                            final fg = MissionControlTheme.tierSoftFg(lvl,
                                palette: palette);
                            return InkWell(
                              borderRadius: BorderRadius.circular(
                                  AppThemeTokens.radiusPill),
                              onTap: () => _openOsChannel(lvl),
                              child: Container(
                                padding: const EdgeInsets.symmetric(
                                    horizontal: 10, vertical: 5),
                                decoration: BoxDecoration(
                                  color: bg,
                                  borderRadius: BorderRadius.circular(
                                      AppThemeTokens.radiusPill),
                                  border: Border.all(color: dot),
                                ),
                                child: Row(
                                  mainAxisSize: MainAxisSize.min,
                                  children: [
                                    Container(
                                      width: 7,
                                      height: 7,
                                      decoration: BoxDecoration(
                                          color: dot, shape: BoxShape.circle),
                                    ),
                                    const SizedBox(width: 6),
                                    Text(
                                      StitchSeverityPickerPill.tierLabel(lvl),
                                      style: TextStyle(
                                        fontSize: AppThemeTokens.fontSizeXs,
                                        fontWeight: FontWeight.w600,
                                        color: fg,
                                      ),
                                    ),
                                  ],
                                ),
                              ),
                            );
                          }).toList(),
                        ),
                        // Registered Devices List with Test Action
                        const SizedBox(height: 12),
                        Divider(color: palette.borderHairline, height: 1),
                        const SizedBox(height: 10),
                        Row(
                          mainAxisAlignment: MainAxisAlignment.spaceBetween,
                          children: [
                            Text(
                              'Registered Devices (${contacts.devices.length})',
                              style: MissionControlTheme.monoStyle(
                                fontSize: AppThemeTokens.fontSizeXs,
                                color: palette.textSecondary,
                                fontWeight: FontWeight.w600,
                                palette: palette,
                              ),
                            ),
                            OutlinedButton.icon(
                              style: OutlinedButton.styleFrom(
                                foregroundColor: palette.onPrimarySoft,
                                side: BorderSide(color: palette.borderStrong),
                                padding: const EdgeInsets.symmetric(
                                    horizontal: 10, vertical: 6),
                                visualDensity: VisualDensity.compact,
                              ),
                              icon: _testingMethod == 'push'
                                  ? const SizedBox(
                                      width: 13,
                                      height: 13,
                                      child: CircularProgressIndicator(
                                          strokeWidth: 2),
                                    )
                                  : const Icon(Icons.send_to_mobile, size: 15),
                              label: const Text('Test',
                                  style: TextStyle(fontSize: 12)),
                              onPressed: _testingMethod != null
                                  ? null
                                  : () => _testMethod('push'),
                            ),
                          ],
                        ),
                        if (contacts.devices.isNotEmpty) ...[
                          const SizedBox(height: 6),
                          Container(
                            decoration: BoxDecoration(
                              color: palette.canvas,
                              borderRadius: BorderRadius.circular(
                                  AppThemeTokens.radiusLg),
                              border: Border.all(color: palette.borderHairline),
                            ),
                            child: Column(
                              children: [
                                for (var i = 0;
                                    i < contacts.devices.length;
                                    i++) ...[
                                  if (i > 0)
                                    Divider(
                                      color: palette.borderHairline,
                                      height: 1,
                                    ),
                                  Padding(
                                    padding: const EdgeInsets.symmetric(
                                      horizontal: 10,
                                      vertical: 8,
                                    ),
                                    child: Row(
                                      children: [
                                        Icon(
                                          Icons.smartphone,
                                          size: 16,
                                          color: palette.textSecondary,
                                        ),
                                        const SizedBox(width: 8),
                                        Expanded(
                                          child: Text(
                                            '${contacts.devices[i]['deviceName'] ?? 'Mobile Device'}',
                                            style: TextStyle(
                                              fontSize: 12.5,
                                              fontWeight: FontWeight.w500,
                                              color: palette.textPrimary,
                                            ),
                                          ),
                                        ),
                                        Text(
                                          '${contacts.devices[i]['platform'] ?? 'device'}',
                                          style: MissionControlTheme.monoStyle(
                                            fontSize: AppThemeTokens.fontSizeXs,
                                            color: palette.textSubtle,
                                            palette: palette,
                                          ),
                                        ),
                                      ],
                                    ),
                                  ),
                                ],
                              ],
                            ),
                          ),
                        ],
                        const SizedBox(height: 10),
                        Wrap(
                          spacing: 8,
                          runSpacing: 6,
                          children: [
                            OutlinedButton.icon(
                              style: OutlinedButton.styleFrom(
                                foregroundColor: palette.textPrimary,
                                side: BorderSide(color: palette.borderStrong),
                                visualDensity: VisualDensity.compact,
                              ),
                              icon: const Icon(Icons.notifications_outlined,
                                  size: 15),
                              label: const Text('Device Notification Settings',
                                  style: TextStyle(fontSize: 12)),
                              onPressed: () => NativeAlarmBridge
                                  .openAppNotificationSettings(),
                            ),
                            TextButton.icon(
                              style: TextButton.styleFrom(
                                foregroundColor: palette.onPrimarySoft,
                                visualDensity: VisualDensity.compact,
                              ),
                              icon: const Icon(Icons.tune, size: 15),
                              label: const Text('Sounds & Tiers',
                                  style: TextStyle(fontSize: 12)),
                              onPressed: () => Navigator.push(
                                context,
                                MaterialPageRoute(
                                    builder: (_) => const AlertTiersScreen()),
                              ),
                            ),
                            OutlinedButton.icon(
                              style: OutlinedButton.styleFrom(
                                foregroundColor: palette.onPrimarySoft,
                                side: BorderSide(color: palette.borderStrong),
                                visualDensity: VisualDensity.compact,
                              ),
                              icon: const Icon(Icons.send_to_mobile, size: 15),
                              label: Text(
                                _testingMethod == 'push'
                                    ? 'Testing...'
                                    : 'Test Push',
                                style: const TextStyle(fontSize: 12),
                              ),
                              onPressed: _testingMethod != null
                                  ? null
                                  : () => _testMethod('push'),
                            ),
                          ],
                        ),
                        StitchTestDiagnosticStrip(
                          result: _testResults['push'],
                          isTesting: _testingMethod == 'push',
                        ),
                      ],
                    ),
                  ),
                ],
              ),
            ),
            const SizedBox(height: 16),
            Row(
              children: [
                Text(
                  'EXTERNAL CONTACT METHODS',
                  style: TextStyle(
                    fontSize: AppThemeTokens.fontSizeXs,
                    fontWeight: FontWeight.w700,
                    color: palette.textSubtle,
                    letterSpacing: 0.8,
                  ),
                ),
                const SizedBox(width: 4),
                const StitchHelpButton(
                  title: 'External Contact Methods',
                  description:
                      'Optionally forward tracked-location alerts to Email, Telegram, WhatsApp, or Signal based on urgency tier.',
                  helpText:
                      'Channels must be enabled by an administrator before you can add a destination address.',
                ),
              ],
            ),
            const SizedBox(height: 8),
            for (final spec in _optionalMethods)
              _buildMethodCard(contacts, spec.$1, spec.$2, spec.$3, spec.$4,
                  isAdmin, palette),
            const SizedBox(height: 24),
          ],
        );
      },
    );
  }

  Widget _buildMethodCard(
    UserContactsSettings contacts,
    String id,
    String label,
    IconData icon,
    String hint,
    bool isAdmin,
    MissionControlPalette palette,
  ) {
    final avail = contacts.availability[id] ??
        const DispatcherAvailability(enabled: false, configured: false);
    final entry = contacts.methodById(id);

    if (!avail.enabled) {
      return Container(
        margin: const EdgeInsets.only(bottom: 10),
        decoration: BoxDecoration(
          color: palette.surfaceCardStitch,
          borderRadius: BorderRadius.circular(AppThemeTokens.radiusXl),
          border: Border.all(color: palette.borderHairline),
        ),
        child: ListTile(
          dense: true,
          leading: Icon(icon, size: 18, color: palette.textSubtle),
          title: Row(
            children: [
              Text(
                label,
                style: TextStyle(
                  fontWeight: FontWeight.w600,
                  fontSize: 13.5,
                  color: palette.textPrimary,
                ),
              ),
              const SizedBox(width: 8),
              const StitchStatusPill(
                label: 'Disabled by admin',
                tone: StitchPillTone.neutral,
              ),
            ],
          ),
          trailing: isAdmin
              ? TextButton(
                  onPressed: () {
                    if (widget.onOpenAdminDispatchers != null) {
                      widget.onOpenAdminDispatchers!();
                    } else {
                      Navigator.push(
                        context,
                        MaterialPageRoute(
                            builder: (_) => const AdminDispatchersScreen()),
                      );
                    }
                  },
                  child:
                      const Text('Configure →', style: TextStyle(fontSize: 12)),
                )
              : null,
        ),
      );
    }

    return Container(
      margin: const EdgeInsets.only(bottom: 10),
      decoration: BoxDecoration(
        color: palette.surfaceCardStitch,
        borderRadius: BorderRadius.circular(AppThemeTokens.radiusXl),
        border: Border.all(
          color: entry.enabled ? palette.borderStrong : palette.borderHairline,
        ),
      ),
      clipBehavior: Clip.antiAlias,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Container(
            padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
            decoration: BoxDecoration(
              color: palette.surfaceElevated,
              border: Border(
                bottom: BorderSide(color: palette.borderHairline),
              ),
            ),
            child: Row(
              children: [
                Switch(
                  value: entry.enabled,
                  activeThumbColor: palette.onAccent,
                  activeTrackColor: palette.primary,
                  onChanged: (v) => _saveContacts(
                      contacts.withMethod(id, entry.copyWith(enabled: v))),
                ),
                const SizedBox(width: 4),
                Icon(icon, size: 18, color: palette.onPrimarySoft),
                const SizedBox(width: 8),
                Expanded(
                  child: Text(
                    label,
                    style: TextStyle(
                      fontSize: 13.5,
                      fontWeight: FontWeight.w600,
                      color: palette.textPrimary,
                    ),
                  ),
                ),
                StitchStatusPill(
                  label: avail.configured ? 'Active' : 'Needs Config',
                  tone: avail.configured
                      ? StitchPillTone.healthy
                      : StitchPillTone.warning,
                ),
              ],
            ),
          ),
          Padding(
            padding: const EdgeInsets.all(12),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                TextField(
                  controller: _destControllers[id],
                  style: MissionControlTheme.monoStyle(
                    fontSize: 12.5,
                    color: palette.textPrimary,
                    palette: palette,
                  ),
                  decoration: InputDecoration(
                    labelText: 'Destination',
                    hintText: hint,
                    hintStyle: MissionControlTheme.monoStyle(
                      fontSize: 12,
                      color: palette.textSubtle,
                      palette: palette,
                    ),
                    isDense: true,
                    filled: true,
                    fillColor: palette.canvas,
                    border: OutlineInputBorder(
                      borderRadius:
                          BorderRadius.circular(AppThemeTokens.radiusLg),
                      borderSide: BorderSide(color: palette.borderHairline),
                    ),
                    enabledBorder: OutlineInputBorder(
                      borderRadius:
                          BorderRadius.circular(AppThemeTokens.radiusLg),
                      borderSide: BorderSide(color: palette.borderHairline),
                    ),
                    focusedBorder: OutlineInputBorder(
                      borderRadius:
                          BorderRadius.circular(AppThemeTokens.radiusLg),
                      borderSide: BorderSide(color: palette.primary),
                    ),
                  ),
                  onSubmitted: (val) => _saveContacts(contacts.withMethod(
                      id, entry.copyWith(destination: val.trim()))),
                  onEditingComplete: () {
                    FocusScope.of(context).unfocus();
                    _saveContacts(
                      contacts.withMethod(
                        id,
                        entry.copyWith(
                            destination: _destControllers[id]!.text.trim()),
                      ),
                    );
                  },
                ),
                const SizedBox(height: 10),
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    Text(
                      'Send for urgency tiers',
                      style: TextStyle(
                        fontSize: AppThemeTokens.fontSizeXs,
                        color: palette.textSecondary,
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                    OutlinedButton(
                      style: OutlinedButton.styleFrom(
                        foregroundColor: palette.onPrimarySoft,
                        side: BorderSide(color: palette.borderStrong),
                        padding: const EdgeInsets.symmetric(
                            horizontal: 10, vertical: 4),
                        visualDensity: VisualDensity.compact,
                      ),
                      onPressed:
                          _testingMethod != null ? null : () => _testMethod(id),
                      child: Text(
                        _testingMethod == id ? 'Sending...' : 'Send Test',
                        style: const TextStyle(fontSize: 12),
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 6),
                Wrap(
                  spacing: 6,
                  runSpacing: 6,
                  children: _levels.map((lvl) {
                    final selected = entry.levels.contains(lvl);
                    final color =
                        MissionControlTheme.tierColor(lvl, palette: palette);
                    final softBg =
                        MissionControlTheme.tierSoftBg(lvl, palette: palette);
                    final softFg =
                        MissionControlTheme.tierSoftFg(lvl, palette: palette);
                    return FilterChip(
                      label: Row(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          Container(
                            width: 7,
                            height: 7,
                            decoration: BoxDecoration(
                                color: color, shape: BoxShape.circle),
                          ),
                          const SizedBox(width: 5),
                          Text(
                            StitchSeverityPickerPill.tierLabel(lvl),
                            style: TextStyle(
                              fontSize: AppThemeTokens.fontSizeXs,
                              fontWeight: FontWeight.w600,
                              color: selected ? softFg : palette.textSecondary,
                            ),
                          ),
                        ],
                      ),
                      selected: selected,
                      showCheckmark: false,
                      backgroundColor: palette.canvas,
                      selectedColor: softBg,
                      side: BorderSide(
                        color: selected ? color : palette.borderHairline,
                      ),
                      onSelected: (on) {
                        final next = List<AlertTierKey>.from(entry.levels);
                        if (on && !next.contains(lvl)) next.add(lvl);
                        if (!on) next.remove(lvl);
                        _saveContacts(contacts.withMethod(
                            id, entry.copyWith(levels: next)));
                      },
                    );
                  }).toList(),
                ),
                StitchTestDiagnosticStrip(
                  result: _testResults[id],
                  isTesting: _testingMethod == id,
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}
