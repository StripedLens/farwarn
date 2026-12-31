// client/lib/widgets/account_sync_card.dart
// Settings > Alerts: one box for the account, the person's devices, syncing and the server.
// It starts collapsed to a single row.

import 'dart:async';
import 'package:flutter/foundation.dart';
import 'package:material_ui/material_ui.dart';
import '../design_tokens.g.dart';
import '../models/unified_settings.dart';
import '../services/api_service.dart';
import '../services/auth_service.dart';
import '../services/push_service.dart';
import '../services/settings_store.dart';
import '../theme.dart';

/// "Synced 5 min ago", for the collapsed row.
String formatSyncAge(DateTime? lastSync, {DateTime? now}) {
  if (lastSync == null) return 'Not synced yet';
  final age = (now ?? DateTime.now()).difference(lastSync);
  if (age.inMinutes < 1) return 'Synced just now';
  if (age.inHours < 1) return 'Synced ${age.inMinutes} min ago';
  if (age.inDays < 1) return 'Synced ${age.inHours} hr ago';
  return 'Synced ${age.inDays} ${age.inDays == 1 ? 'day' : 'days'} ago';
}

bool _isPushStatusUnhealthy(String status) =>
    status == 'Not receiving (tap Retry)' ||
    status == 'Account not approved (tap Retry)' ||
    status == 'Registration failed (tap Retry)' ||
    status == 'Sign in to register';

bool _isThisDeviceNotReceiving(UserContactsSettings contacts, String? token) {
  if (token == null || token.isEmpty) return false;
  for (final d in contacts.devices) {
    if (d['token'] == token) {
      return d['notReceiving'] == true;
    }
  }
  return false;
}

class AccountSyncCard extends StatefulWidget {
  final AuthUserProfile? user;

  /// Connected with an administrator key instead of an account.
  final bool hasKey;
  final bool expanded;
  final ValueChanged<bool> onExpandedChanged;
  final bool isSigningIn;
  final VoidCallback onSignIn;
  final VoidCallback onSignOut;
  final bool isSyncing;
  final VoidCallback onSync;
  final int locationCount;
  final DateTime? lastSync;

  /// The outcome of a sync the person asked for.
  final Widget? syncResult;

  /// The server address and administrator key.
  final Widget serverSettings;

  const AccountSyncCard({
    super.key,
    required this.user,
    required this.hasKey,
    required this.expanded,
    required this.onExpandedChanged,
    required this.isSigningIn,
    required this.onSignIn,
    required this.onSignOut,
    required this.isSyncing,
    required this.onSync,
    required this.locationCount,
    required this.lastSync,
    required this.syncResult,
    required this.serverSettings,
  });

  @override
  State<AccountSyncCard> createState() => _AccountSyncCardState();
}

class _AccountSyncCardState extends State<AccountSyncCard> {
  Timer? _clock;

  @override
  void initState() {
    super.initState();
    PushService.instance.loadLocalDevicePrefs();
    _clock = Timer.periodic(const Duration(minutes: 1), (_) {
      if (mounted) setState(() {});
    });
  }

  @override
  void dispose() {
    _clock?.cancel();
    super.dispose();
  }

  void _toggle() {
    final open = !widget.expanded;
    widget.onExpandedChanged(open);
    if (open && (widget.user != null || widget.hasKey)) {
      // So a name changed on the website shows here
      unawaited(SettingsStore.instance
          .syncAll(isAdmin: widget.user?.role.toLowerCase() == 'admin'));
    }
  }

  @override
  Widget build(BuildContext context) {
    final palette = context.palette;
    return Card(
      key: const Key('account_sync_card'),
      margin: EdgeInsets.zero,
      color: palette.surfaceCard,
      clipBehavior: Clip.antiAlias,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(AppThemeTokens.radiusXl),
        side: BorderSide(color: palette.borderHairline),
      ),
      child: ValueListenableBuilder<bool>(
        valueListenable: ApiService.signInRefused,
        builder: (context, refused, _) {
          final connected = widget.user != null || widget.hasKey;
          final needsSignIn = connected && refused;
          return Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              _buildHeader(connected, needsSignIn),
              if (!connected || (needsSignIn && widget.expanded))
                Padding(
                  padding: const EdgeInsets.fromLTRB(12, 0, 12, 12),
                  child: _buildSignInButton(),
                ),
              if (widget.expanded) ...[
                Divider(height: 1, color: palette.borderHairline),
                Padding(
                  padding: const EdgeInsets.fromLTRB(12, 10, 12, 4),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      if (widget.user != null) ...[
                        _buildAccountRow(widget.user!),
                        const SizedBox(height: 10),
                      ],
                      if (!kIsWeb || connected) const MyDevicesList(),
                      const SizedBox(height: 12),
                      _buildSyncRow(connected),
                    ],
                  ),
                ),
                widget.serverSettings,
              ],
            ],
          );
        },
      ),
    );
  }

  Widget _buildHeader(bool connected, bool needsSignIn) {
    final palette = context.palette;
    final textTheme = Theme.of(context).textTheme;
    final user = widget.user;
    final push = PushService.instance;
    final title = user != null
        ? (user.name.isNotEmpty ? user.name : user.email)
        : (widget.hasKey ? 'Administrator key' : 'Not signed in');
    return ListenableBuilder(
      listenable: Listenable.merge([
        push.devicePushEnabled,
        push.statusMessage,
        push.fcmToken,
        SettingsStore.instance.contactsNotifier,
      ]),
      builder: (context, _) {
        final thisDeviceNotReceiving = _isThisDeviceNotReceiving(
          SettingsStore.instance.contactsNotifier.value,
          push.fcmToken.value,
        );
        final pushWarning = connected &&
            !widget.isSyncing &&
            !needsSignIn &&
            !kIsWeb &&
            push.isMobilePlatform &&
            push.devicePushEnabled.value &&
            (_isPushStatusUnhealthy(push.statusMessage.value) ||
                thisDeviceNotReceiving);
        final status = widget.isSyncing
            ? 'Syncing…'
            : needsSignIn
                ? 'Please sign in again'
                : pushWarning
                    ? "This phone isn't getting alerts"
                    : formatSyncAge(widget.lastSync);
        final isWarning = !widget.isSyncing && (needsSignIn || pushWarning);
        return Semantics(
          button: true,
          expanded: widget.expanded,
          child: InkWell(
            key: const Key('account_sync_header'),
            onTap: _toggle,
            child: Padding(
              padding: const EdgeInsets.all(12),
              child: Row(
                children: [
                  CircleAvatar(
                    radius: 17,
                    backgroundColor: palette.primary,
                    child:
                        Icon(Icons.person, size: 20, color: palette.onAccent),
                  ),
                  const SizedBox(width: 12),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(title,
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: textTheme.titleSmall),
                        if (user != null && user.name.isNotEmpty)
                          Text(user.email,
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: textTheme.bodySmall),
                        if (connected)
                          Text(
                            status,
                            key: const Key('account_sync_status'),
                            style: textTheme.bodySmall?.copyWith(
                              color: isWarning
                                  ? palette.onUrgencyExtremeSoft
                                  : palette.textDim,
                              fontWeight: isWarning
                                  ? FontWeight.w600
                                  : FontWeight.normal,
                            ),
                          ),
                      ],
                    ),
                  ),
                  const SizedBox(width: 8),
                  Icon(
                    widget.expanded ? Icons.expand_less : Icons.expand_more,
                    color: palette.textSecondary,
                  ),
                ],
              ),
            ),
          ),
        );
      },
    );
  }

  Widget _buildSignInButton() {
    final palette = context.palette;
    return ElevatedButton.icon(
      icon: widget.isSigningIn
          ? SizedBox(
              width: 18,
              height: 18,
              child: CircularProgressIndicator(
                  strokeWidth: 2, color: palette.inkOnWhite),
            )
          : const Icon(Icons.login),
      label: Text(widget.isSigningIn
          ? 'OPENING SIGN-IN...'
          : 'SIGN IN WITH GOOGLE / GMAIL'),
      style: ElevatedButton.styleFrom(
        backgroundColor: palette.onAccent,
        foregroundColor: palette.inkOnWhite,
        padding: const EdgeInsets.symmetric(vertical: 12),
      ),
      onPressed: widget.isSigningIn ? null : widget.onSignIn,
    );
  }

  Widget _buildAccountRow(AuthUserProfile user) {
    final textTheme = Theme.of(context).textTheme;
    return Row(
      children: [
        Expanded(
          child: Text('Account type: ${user.role.toUpperCase()}',
              style: textTheme.bodySmall),
        ),
        TextButton(
          onPressed: widget.onSignOut,
          child: const Text('Sign Out'),
        ),
      ],
    );
  }

  Widget _buildSyncRow(bool connected) {
    final textTheme = Theme.of(context).textTheme;
    final count = widget.locationCount;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Row(
          children: [
            Expanded(
              child: Text(
                '$count saved ${count == 1 ? 'location' : 'locations'} • ${formatSyncAge(widget.lastSync)}',
                key: const Key('account_sync_locations'),
                style: textTheme.bodySmall,
              ),
            ),
            TextButton(
              key: const Key('account_sync_now'),
              onPressed: widget.isSyncing || !connected ? null : widget.onSync,
              child: Text(widget.isSyncing ? 'Syncing…' : 'Sync now'),
            ),
          ],
        ),
        if (widget.syncResult != null) widget.syncResult!,
      ],
    );
  }
}

/// The person's phones, with the one in their hand first.
class MyDevicesList extends StatelessWidget {
  const MyDevicesList({super.key});

  @override
  Widget build(BuildContext context) {
    final push = PushService.instance;
    return ValueListenableBuilder<UserContactsSettings>(
      valueListenable: SettingsStore.instance.contactsNotifier,
      builder: (context, contacts, _) => ListenableBuilder(
        listenable: Listenable.merge([
          push.fcmToken,
          push.deviceName,
          push.deviceModel,
          push.devicePushEnabled,
          push.statusMessage,
        ]),
        builder: (context, _) {
          final palette = context.palette;
          final token = push.fcmToken.value;
          final thisDeviceNotReceiving =
              !kIsWeb && _isThisDeviceNotReceiving(contacts, token);
          final others = [
            for (final d in contacts.devices)
              if (kIsWeb || token == null || d['token'] != token) d,
          ];
          return Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Text('My devices', style: Theme.of(context).textTheme.labelLarge),
              const SizedBox(height: 6),
              Container(
                decoration: BoxDecoration(
                  color: palette.canvas,
                  borderRadius: BorderRadius.circular(AppThemeTokens.radiusLg),
                  border: Border.all(color: palette.borderHairline),
                ),
                child: Column(
                  children: [
                    if (!kIsWeb)
                      _buildThisDevice(
                        context,
                        thisDeviceNotReceiving: thisDeviceNotReceiving,
                      ),
                    for (final (i, d) in others.indexed) ...[
                      if (i > 0 || !kIsWeb)
                        Divider(height: 1, color: palette.borderHairline),
                      _DeviceRow(
                        name: '${d['name'] ?? ''}',
                        registeredName: '${d['deviceName'] ?? 'Mobile Device'}',
                        platform: '${d['platform'] ?? ''}',
                        warning: d['notReceiving'] == true
                            ? 'Not receiving. Open FarWarn on it to reconnect.'
                            : null,
                        onRename: (name) => SettingsStore.instance
                            .renameDevice('${d['token']}', name),
                      ),
                    ],
                  ],
                ),
              ),
            ],
          );
        },
      ),
    );
  }

  Widget _buildThisDevice(
    BuildContext context, {
    required bool thisDeviceNotReceiving,
  }) {
    final push = PushService.instance;
    final palette = context.palette;
    final enabled = push.devicePushEnabled.value;
    final status = push.statusMessage.value;
    final unhealthy =
        enabled && (_isPushStatusUnhealthy(status) || thisDeviceNotReceiving);
    return Column(
      children: [
        _DeviceRow(
          key: const Key('this_device_row'),
          isThisDevice: true,
          name: push.deviceName.value,
          registeredName: push.deviceModel.value,
          platform: push.platformLabel,
          warning: unhealthy ? 'Not receiving. Tap Retry to reconnect.' : null,
          onRename: push.setDeviceName,
        ),
        Padding(
          padding: const EdgeInsets.fromLTRB(34, 0, 6, 6),
          child: Row(
            children: [
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text('Notifications on this device',
                        style: TextStyle(
                            fontSize: 12, color: palette.textPrimary)),
                    Text(
                      status,
                      key: const Key('this_device_push_status'),
                      style: TextStyle(
                        fontSize: AppThemeTokens.fontSizeXs,
                        color: unhealthy
                            ? palette.onUrgencyExtremeSoft
                            : palette.textDim,
                      ),
                    ),
                  ],
                ),
              ),
              if (enabled && (push.canRetry || thisDeviceNotReceiving))
                TextButton(
                  key: const Key('this_device_retry_button'),
                  onPressed: push.registerCurrentToken,
                  child: const Text('Retry'),
                ),
              Switch(
                key: const Key('this_device_push_switch'),
                value: enabled,
                onChanged: push.setDevicePushEnabled,
              ),
            ],
          ),
        ),
      ],
    );
  }
}

class _DeviceRow extends StatelessWidget {
  /// The person's own name for it. Empty when it has none.
  final String name;
  final String registeredName;
  final String platform;
  final bool isThisDevice;
  final String? warning;
  final Future<bool> Function(String name) onRename;

  const _DeviceRow({
    super.key,
    required this.name,
    required this.registeredName,
    required this.platform,
    required this.onRename,
    this.isThisDevice = false,
    this.warning,
  });

  Future<void> _rename(BuildContext context) async {
    final messenger = ScaffoldMessenger.of(context);
    final next = await showDialog<String>(
      context: context,
      builder: (_) =>
          _RenameDeviceDialog(name: name, registeredName: registeredName),
    );
    if (next == null || next.trim() == name) return;
    if (!await onRename(next)) {
      messenger.showSnackBar(const SnackBar(
        content: Text(
            'Could not rename the device. Check your connection and try again.'),
      ));
    }
  }

  @override
  Widget build(BuildContext context) {
    final palette = context.palette;
    final registered = [
      if (name.isNotEmpty) registeredName,
      if (platform.isNotEmpty) platform,
    ].join(' · ');
    return Padding(
      padding: const EdgeInsets.fromLTRB(10, 4, 2, 4),
      child: Row(
        children: [
          Icon(Icons.smartphone, size: 16, color: palette.textSecondary),
          const SizedBox(width: 8),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  name.isNotEmpty ? name : registeredName,
                  maxLines: 2,
                  overflow: TextOverflow.ellipsis,
                  style: TextStyle(
                    fontSize: 13,
                    fontWeight: FontWeight.w600,
                    color: palette.textPrimary,
                  ),
                ),
                if (registered.isNotEmpty)
                  Text(
                    registered,
                    maxLines: 2,
                    overflow: TextOverflow.ellipsis,
                    style: TextStyle(
                      fontSize: AppThemeTokens.fontSizeXs,
                      color: palette.textDim,
                    ),
                  ),
                if (isThisDevice)
                  Text(
                    'This device',
                    style: TextStyle(
                      fontSize: AppThemeTokens.fontSizeXs,
                      fontWeight: FontWeight.w600,
                      color: palette.onPrimarySoft,
                    ),
                  ),
                if (warning != null)
                  Text(
                    warning!,
                    style: TextStyle(
                      fontSize: AppThemeTokens.fontSizeXs,
                      color: palette.onUrgencyExtremeSoft,
                    ),
                  ),
              ],
            ),
          ),
          IconButton(
            key: isThisDevice ? const Key('rename_this_device') : null,
            icon: Icon(Icons.edit, size: 17, color: palette.textSecondary),
            tooltip: 'Rename ${name.isNotEmpty ? name : registeredName}',
            onPressed: () => _rename(context),
          ),
        ],
      ),
    );
  }
}

class _RenameDeviceDialog extends StatefulWidget {
  final String name;
  final String registeredName;

  const _RenameDeviceDialog({required this.name, required this.registeredName});

  @override
  State<_RenameDeviceDialog> createState() => _RenameDeviceDialogState();
}

class _RenameDeviceDialogState extends State<_RenameDeviceDialog> {
  late final _controller = TextEditingController(text: widget.name);

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return AlertDialog(
      title: const Text('Rename device'),
      content: TextField(
        key: const Key('rename_device_field'),
        controller: _controller,
        autofocus: true,
        maxLength: 64,
        decoration: InputDecoration(
          hintText: widget.registeredName,
          helperText: 'Leave empty to show the registered name.',
          helperMaxLines: 2,
          border: const OutlineInputBorder(),
          isDense: true,
        ),
        onSubmitted: (value) => Navigator.pop(context, value),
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
