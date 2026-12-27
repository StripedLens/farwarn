// client/lib/screens/settings_screen.dart
// Unified 4-Screen Mobile Settings (Alerts, Contacts, Feeds, Dispatch),
// backend synchronization, and offline cache management following Stitch Design
// (project 9548209150740247586).

import 'dart:io';
import 'package:flutter/foundation.dart';
// ignore: deprecated_member_use
import 'package:flutter/material.dart';
import '../design_tokens.g.dart';
import '../models/alert_tier.dart';
import '../models/unified_settings.dart';
import '../services/alert_profile_service.dart';
import '../services/api_service.dart';
import '../services/auth_service.dart';
import '../services/database_service.dart';
import '../services/notification_service.dart';
import '../services/push_service.dart';
import '../services/settings_store.dart';
import '../services/theme_controller.dart';
import '../services/update_service.dart';
import '../theme.dart';
import '../widgets/dry_run_check_sheet.dart';
import '../widgets/stitch_alert_card.dart';
import '../widgets/stitch_settings_components.dart';
import 'admin_dispatchers_screen.dart';
import 'admin_feeds_screen.dart';
import 'alert_tiers_screen.dart';
import 'contact_methods_screen.dart';
import 'event_routing_screen.dart';

class SettingsScreen extends StatefulWidget {
  final Future<bool> Function()? onSyncCatalog;
  final Future<bool> Function()? onSyncAlertProfile;
  final Future<bool> Function()? onRegisterPushToken;
  final Future<bool> Function()? onSignInWithGoogle;
  final Future<Map<String, dynamic>> Function({String tier})? onSendTestPush;

  const SettingsScreen({
    super.key,
    this.onSyncCatalog,
    this.onSyncAlertProfile,
    this.onRegisterPushToken,
    this.onSignInWithGoogle,
    this.onSendTestPush,
  });

  @override
  State<SettingsScreen> createState() => _SettingsScreenState();
}

class _SettingsScreenState extends State<SettingsScreen> {
  final TextEditingController _urlController = TextEditingController();
  final TextEditingController _tokenController = TextEditingController();
  int _cachedFacilitiesCount = 0;
  String _lastSync = "Never";
  bool _isSyncing = false;
  bool _isSigningIn = false;
  bool _isSavingHeader = false;
  String? _testingPushTier;
  bool _advancedExpanded = false;
  bool _obscureToken = true;
  String? _urlError;
  String? _syncStatus;
  bool _syncStatusIsError = false;
  bool _syncStatusIsWarning = false;

  // Unified 4-Screen Settings tab index:
  // 0 = Alerts, 1 = Contacts, 2 = Feeds (admin), 3 = Dispatch (admin)
  int _selectedTab = 0;
  final Set<String> _expandedFeeds = {'nws'};

  static const Map<String, List<String>> _feedCategoryMap = {
    'nws': [
      'nws_severe',
      'nws_flood',
      'nws_tropical',
      'nws_winter',
      'nws_fire_wind'
    ],
    'usgs': ['usgs'],
    'nhc': ['nhc'],
    'nifc': ['nifc'],
    'spc': ['spc'],
    'airnow': ['airnow'],
    'space': ['space'],
    'tides': ['tides'],
    'ipaws': ['ipaws'],
    'wpc': ['wpc_ero'],
    'tsunami': ['tsunami'],
    'gdelt': ['gdelt'],
  };

  @override
  void initState() {
    super.initState();
    ApiService.catalogRevision.addListener(_onCatalogUpdated);
    _loadPreferences();
  }

  @override
  void dispose() {
    ApiService.catalogRevision.removeListener(_onCatalogUpdated);
    _urlController.dispose();
    _tokenController.dispose();
    super.dispose();
  }

  void _onCatalogUpdated() {
    if (mounted) _loadPreferences();
  }

  Future<void> _loadPreferences() async {
    String url = ApiService.defaultApiUrl;
    String token = '';
    int count = 0;
    String? lastSyncTime;
    try {
      url = await ApiService.getBaseUrl();
      token = await ApiService.getAuthToken();
    } catch (_) {}
    try {
      count = await DatabaseService.instance.getFacilityCount();
      lastSyncTime =
          await DatabaseService.instance.getMetaValue('last_sync_time');
    } catch (_) {}

    if (mounted) {
      setState(() {
        _urlController.text = url;
        _tokenController.text = token;
        _cachedFacilitiesCount = count;
        if (lastSyncTime != null) {
          final dt = DateTime.tryParse(lastSyncTime);
          _lastSync =
              dt != null ? dt.toLocal().toString().split('.')[0] : lastSyncTime;
        }
      });
    }
  }

  Future<bool> _persistConnectionSettings(
      {required bool showSuccessSnackBar}) async {
    final urlText = _urlController.text.trim();
    final validationError =
        ApiService.validateBaseUrl(urlText, allowEmpty: true);
    if (validationError != null) {
      if (mounted) {
        setState(() {
          _urlError = validationError;
          _advancedExpanded = true;
        });
      }
      return false;
    }

    if (_urlError != null && mounted) {
      setState(() => _urlError = null);
    }

    await ApiService.setBaseUrl(urlText);
    await ApiService.setAuthToken(_tokenController.text);
    if (urlText.isEmpty && mounted) {
      _urlController.text = ApiService.defaultApiUrl;
    }
    if (showSuccessSnackBar && mounted) {
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(
            urlText.isEmpty
                ? 'Server URL reset to default and settings saved.'
                : 'Settings saved successfully!',
          ),
        ),
      );
    }
    return true;
  }

  Future<void> _saveSettings() async {
    await _persistConnectionSettings(showSuccessSnackBar: true);
  }

  Future<void> _handleHeaderSave(int activeTab) async {
    if (_isSavingHeader) return;
    setState(() => _isSavingHeader = true);
    try {
      if (activeTab == 0) {
        await _persistConnectionSettings(showSuccessSnackBar: false);
        await AlertProfileService.instance
            .updateProfile(AlertProfileService.instance.profile);
        if (mounted) {
          ScaffoldMessenger.of(context).showSnackBar(
            const SnackBar(content: Text('Alert preferences saved.')),
          );
        }
      } else if (activeTab == 1) {
        final ok = await SettingsStore.instance
            .saveContacts(SettingsStore.instance.contactsNotifier.value);
        if (mounted) {
          ScaffoldMessenger.of(context).showSnackBar(
            SnackBar(
                content: Text(ok
                    ? 'Contact methods saved.'
                    : 'Could not save contact methods.')),
          );
        }
      } else {
        if (mounted) {
          ScaffoldMessenger.of(context).showSnackBar(
            const SnackBar(
                content: Text('Admin configuration changes save per card.')),
          );
        }
      }
    } finally {
      if (mounted) setState(() => _isSavingHeader = false);
    }
  }

  Future<void> _confirmAndSignOut(AuthUserProfile user) async {
    final accountLabel = user.email.isNotEmpty ? user.email : 'this account';
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (dialogContext) => AlertDialog(
        title: const Text('Sign Out?'),
        content: Text(
          'Sign out of $accountLabel? Cached alerts will be cleared and you will return to the sign-in screen.',
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(dialogContext).pop(false),
            child: const Text('Cancel'),
          ),
          ElevatedButton(
            style: ElevatedButton.styleFrom(
              backgroundColor: MissionControlTheme.alertRed,
              foregroundColor: AppThemeTokens.textWhite,
            ),
            onPressed: () => Navigator.of(dialogContext).pop(true),
            child: const Text('Sign Out'),
          ),
        ],
      ),
    );

    if (confirmed != true || !mounted) return;
    await AuthService.instance.signOut();
    if (mounted) {
      setState(() {
        if (_selectedTab >= 2) _selectedTab = 0;
      });
      await _loadPreferences();
    }
  }

  Future<void> _handleGoogleSignIn() async {
    if (_isSigningIn) return;
    final saved = await _persistConnectionSettings(showSuccessSnackBar: false);
    if (!saved || !mounted) return;

    setState(() => _isSigningIn = true);
    try {
      final signInFn =
          widget.onSignInWithGoogle ?? AuthService.instance.signInWithGoogle;
      await signInFn();
    } finally {
      if (mounted) {
        setState(() => _isSigningIn = false);
      }
    }
  }

  Future<void> _handleTestPush(String tier) async {
    if (_testingPushTier != null) return;
    setState(() => _testingPushTier = tier);

    final messenger = ScaffoldMessenger.of(context);
    messenger.hideCurrentSnackBar();
    messenger.showSnackBar(
      SnackBar(
        content: Text(
          tier == 'extreme'
              ? 'Sending Critical Alert push...'
              : 'Sending end-to-end Mobile Push test...',
        ),
      ),
    );

    try {
      final sendFn = widget.onSendTestPush ?? ApiService.sendTestPush;
      final res = await sendFn(tier: tier);
      if (!mounted) return;
      final msg = res['success'] == true
          ? (tier == 'extreme'
              ? 'Critical Alert push delivered (${res['delivered']}/${res['totalDevices']})!'
              : 'Mobile Push delivered (${res['delivered']}/${res['totalDevices']} devices)!')
          : 'Push failed: ${res['message'] ?? res['error'] ?? 'Unknown error'}';
      messenger.hideCurrentSnackBar();
      messenger.showSnackBar(SnackBar(content: Text(msg)));
    } finally {
      if (mounted) {
        setState(() => _testingPushTier = null);
      }
    }
  }

  Future<void> _syncCatalogNow() async {
    if (_isSyncing) return;

    final saved = await _persistConnectionSettings(showSuccessSnackBar: false);
    if (!saved) {
      if (mounted) {
        setState(() {
          _syncStatus = ApiService.invalidUrlMessage;
          _syncStatusIsError = true;
          _syncStatusIsWarning = false;
        });
      }
      return;
    }

    setState(() {
      _isSyncing = true;
      _syncStatus = 'Connecting to backend catalog...';
      _syncStatusIsError = false;
      _syncStatusIsWarning = false;
    });

    final syncCatalogFn = widget.onSyncCatalog ?? ApiService.syncCatalog;
    final syncProfileFn = widget.onSyncAlertProfile ??
        AlertProfileService.instance.syncFromServer;
    final registerPushFn =
        widget.onRegisterPushToken ?? PushService.instance.registerCurrentToken;

    final catalogSynced = await syncCatalogFn();
    final profileSynced = catalogSynced ? await syncProfileFn() : false;
    final pushApplicable = widget.onRegisterPushToken != null ||
        (!kIsWeb && (Platform.isAndroid || Platform.isIOS));
    final pushRegistered =
        (catalogSynced && pushApplicable) ? await registerPushFn() : true;

    int count = _cachedFacilitiesCount;
    String? lastSyncTime;
    try {
      count = await DatabaseService.instance.getFacilityCount();
      lastSyncTime =
          await DatabaseService.instance.getMetaValue('last_sync_time');
    } catch (_) {}

    if (mounted) {
      final warnings = <String>[];
      if (catalogSynced) {
        if (!profileSynced) warnings.add('alert profile sync failed');
        if (pushApplicable && !pushRegistered) {
          warnings.add('push token registration failed');
        }
      }

      setState(() {
        _isSyncing = false;
        _cachedFacilitiesCount = count;
        if (lastSyncTime != null) {
          final dt = DateTime.tryParse(lastSyncTime);
          _lastSync =
              dt != null ? dt.toLocal().toString().split('.')[0] : lastSyncTime;
        }
        if (!catalogSynced) {
          _syncStatusIsError = true;
          _syncStatusIsWarning = false;
          _syncStatus =
              'Catalog sync failed. Check your server URL, network connection, or credentials.';
        } else if (warnings.isNotEmpty) {
          _syncStatusIsError = false;
          _syncStatusIsWarning = true;
          _syncStatus =
              'Synced $count facilities, but ${warnings.join(' and ')}.';
        } else {
          _syncStatusIsError = false;
          _syncStatusIsWarning = false;
          _syncStatus = 'Synced $count facilities into offline cache.';
        }
      });
    }
  }

  String _formatCadence(int minutes) {
    if (minutes >= 60 && minutes % 60 == 0) {
      return '${minutes ~/ 60}h';
    }
    return '${minutes}m';
  }

  String _sectionScopeLabelForTab(int tab) {
    switch (tab) {
      case 2:
      case 3:
        return 'System';
      default:
        return 'Personal';
    }
  }

  @override
  Widget build(BuildContext context) {
    return ValueListenableBuilder<AuthUserProfile?>(
      valueListenable: AuthService.instance.userNotifier,
      builder: (context, user, _) {
        final isAdmin = user?.role.toLowerCase() == 'admin';
        final effectiveTab = (!isAdmin && _selectedTab >= 2) ? 0 : _selectedTab;
        final tabs = isAdmin
            ? const ['Alerts', 'Contacts', 'Feeds', 'Dispatch']
            : const ['Alerts', 'Contacts'];

        final palette = MissionControlTheme.paletteOf(context);
        return Scaffold(
          backgroundColor: palette.canvas,
          body: SafeArea(
            child: Column(
              children: [
                _buildStickyHeader(effectiveTab),
                _buildTabSwitcher(tabs, effectiveTab),
                Expanded(
                  child: switch (effectiveTab) {
                    1 => ContactsTabContent(
                        onOpenAdminDispatchers: isAdmin
                            ? () => setState(() => _selectedTab = 3)
                            : null,
                      ),
                    2 => const AdminFeedsTabContent(),
                    3 => const AdminDispatchersTabContent(),
                    _ => _buildAlertsTab(context, user, isAdmin),
                  },
                ),
              ],
            ),
          ),
        );
      },
    );
  }

  Widget _buildStickyHeader(int activeTab) {
    return Container(
      padding: const EdgeInsets.fromLTRB(12, 6, 12, 6),
      decoration: const BoxDecoration(
        color: MissionControlTheme.surface,
        border: Border(
          bottom: BorderSide(color: MissionControlTheme.borderHairline),
        ),
      ),
      child: Row(
        children: [
          Container(
            width: 30,
            height: 30,
            decoration: BoxDecoration(
              color: MissionControlTheme.primarySoft,
              borderRadius: BorderRadius.circular(AppThemeTokens.radiusMd),
              border: Border.all(color: MissionControlTheme.primary),
            ),
            child: const Icon(
              Icons.radar,
              size: 17,
              color: MissionControlTheme.onPrimarySoft,
            ),
          ),
          const SizedBox(width: 8),
          const Text(
            'Settings',
            style: TextStyle(
              fontSize: 16,
              fontWeight: FontWeight.w700,
              color: MissionControlTheme.textPrimary,
            ),
          ),
          const SizedBox(width: 8),
          Expanded(
            child: Align(
              alignment: Alignment.centerLeft,
              child: FittedBox(
                fit: BoxFit.scaleDown,
                alignment: Alignment.centerLeft,
                child: StitchStatusPill(
                  label: _sectionScopeLabelForTab(activeTab),
                  tone: StitchPillTone.healthy,
                  monospace: false,
                ),
              ),
            ),
          ),
          const SizedBox(width: 8),
          SizedBox(
            height: 32,
            child: ElevatedButton(
              key: const Key('settings_header_save_button'),
              style: ElevatedButton.styleFrom(
                backgroundColor: MissionControlTheme.primary,
                foregroundColor: AppThemeTokens.textWhite,
                padding: const EdgeInsets.symmetric(horizontal: 14),
                minimumSize: const Size(56, 32),
                shape: RoundedRectangleBorder(
                  borderRadius: BorderRadius.circular(AppThemeTokens.radiusMd),
                ),
              ),
              onPressed:
                  _isSavingHeader ? null : () => _handleHeaderSave(activeTab),
              child: _isSavingHeader
                  ? const SizedBox(
                      width: 14,
                      height: 14,
                      child: CircularProgressIndicator(
                          strokeWidth: 2, color: AppThemeTokens.textWhite),
                    )
                  : const Text(
                      'Save',
                      style:
                          TextStyle(fontSize: 12, fontWeight: FontWeight.w700),
                    ),
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildTabSwitcher(List<String> tabs, int activeTab) {
    final palette = MissionControlTheme.paletteOf(context);
    return Container(
      padding: const EdgeInsets.fromLTRB(12, 6, 12, 6),
      decoration: BoxDecoration(
        color: palette.canvas,
        border: Border(
          bottom: BorderSide(color: palette.borderHairline),
        ),
      ),
      child: Container(
        padding: const EdgeInsets.all(3),
        decoration: BoxDecoration(
          color: palette.surfaceCard,
          borderRadius: BorderRadius.circular(AppThemeTokens.radiusLg),
          border: Border.all(color: palette.borderHairline),
        ),
        child: Row(
          children: [
            for (var i = 0; i < tabs.length; i++)
              Expanded(
                child: Material(
                  color: Colors.transparent,
                  child: InkWell(
                    key: Key('settings_tab_${tabs[i].toLowerCase()}'),
                    borderRadius:
                        BorderRadius.circular(AppThemeTokens.radiusMd),
                    onTap: () => setState(() => _selectedTab = i),
                    child: Container(
                      padding: const EdgeInsets.symmetric(vertical: 7),
                      decoration: BoxDecoration(
                        color: activeTab == i
                            ? palette.primarySoft
                            : Colors.transparent,
                        borderRadius:
                            BorderRadius.circular(AppThemeTokens.radiusMd),
                        border: Border.all(
                          color: activeTab == i
                              ? palette.primary
                              : Colors.transparent,
                        ),
                      ),
                      child: Text(
                        tabs[i],
                        textAlign: TextAlign.center,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: TextStyle(
                          fontSize: 12,
                          fontWeight: activeTab == i
                              ? FontWeight.w700
                              : FontWeight.w500,
                          color: activeTab == i
                              ? palette.onPrimarySoft
                              : palette.textSecondary,
                        ),
                      ),
                    ),
                  ),
                ),
              ),
          ],
        ),
      ),
    );
  }

  Widget _buildAppearanceCard(BuildContext context) {
    final palette = MissionControlTheme.paletteOf(context);
    final textTheme = Theme.of(context).textTheme;
    const options =
        <({ThemeMode mode, String label, IconData icon, String keySuffix})>[
      (
        mode: ThemeMode.system,
        label: 'System',
        icon: Icons.brightness_auto,
        keySuffix: 'system'
      ),
      (
        mode: ThemeMode.dark,
        label: 'Dark',
        icon: Icons.dark_mode,
        keySuffix: 'dark'
      ),
      (
        mode: ThemeMode.light,
        label: 'Light',
        icon: Icons.light_mode,
        keySuffix: 'light'
      ),
    ];

    return ValueListenableBuilder<ThemeMode>(
      valueListenable: ThemeController.instance.themeModeNotifier,
      builder: (context, currentMode, _) {
        return Card(
          color: palette.surfaceCard,
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(AppThemeTokens.radiusXl),
            side: BorderSide(color: palette.borderHairline),
          ),
          child: Padding(
            padding: const EdgeInsets.all(12),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  'Appearance',
                  style: textTheme.titleSmall,
                ),
                const SizedBox(height: 4),
                Text(
                  'Match OS appearance or lock Mission Control Dark / Daylight Field Light.',
                  style: textTheme.bodySmall,
                ),
                const SizedBox(height: 10),
                Row(
                  children: [
                    for (var i = 0; i < options.length; i++) ...[
                      if (i > 0) const SizedBox(width: 8),
                      Expanded(
                        child: Material(
                          color: Colors.transparent,
                          child: InkWell(
                            key: Key('settings_theme_${options[i].keySuffix}'),
                            borderRadius:
                                BorderRadius.circular(AppThemeTokens.radiusMd),
                            onTap: () => ThemeController.instance
                                .setThemeMode(options[i].mode),
                            child: Container(
                              padding: const EdgeInsets.symmetric(
                                  vertical: 8, horizontal: 6),
                              decoration: BoxDecoration(
                                color: currentMode == options[i].mode
                                    ? palette.primarySoft
                                    : palette.surface,
                                borderRadius: BorderRadius.circular(
                                    AppThemeTokens.radiusMd),
                                border: Border.all(
                                  color: currentMode == options[i].mode
                                      ? palette.primary
                                      : palette.borderStrong,
                                ),
                              ),
                              child: Row(
                                mainAxisAlignment: MainAxisAlignment.center,
                                children: [
                                  Icon(
                                    options[i].icon,
                                    size: 16,
                                    color: currentMode == options[i].mode
                                        ? palette.onPrimarySoft
                                        : palette.textSecondary,
                                  ),
                                  const SizedBox(width: 6),
                                  Flexible(
                                    child: Text(
                                      options[i].label,
                                      maxLines: 1,
                                      overflow: TextOverflow.ellipsis,
                                      style: TextStyle(
                                        fontSize: 12,
                                        fontWeight:
                                            currentMode == options[i].mode
                                                ? FontWeight.w700
                                                : FontWeight.w500,
                                        color: currentMode == options[i].mode
                                            ? palette.onPrimarySoft
                                            : palette.textSecondary,
                                      ),
                                    ),
                                  ),
                                ],
                              ),
                            ),
                          ),
                        ),
                      ),
                    ],
                  ],
                ),
              ],
            ),
          ),
        );
      },
    );
  }

  Widget _buildAlertsTab(
      BuildContext context, AuthUserProfile? user, bool isAdmin) {
    final textTheme = Theme.of(context).textTheme;
    final palette = MissionControlTheme.paletteOf(context);
    return ListView(
      padding: const EdgeInsets.fromLTRB(14, 10, 14, 24),
      children: [
        // Section 1: Account & Catalog Sync (Top Priority)
        Row(
          children: [
            Text("Account & Catalog Sync", style: textTheme.titleSmall),
            const SizedBox(width: 4),
            const StitchHelpButton(
              title: 'Account & Catalog Sync',
              description:
                  'Sign in with your account and sync your tracked locations and alert rules for offline access.',
              helpText:
                  'Tap Sync Mission Catalog Now after adding or editing tracked locations on the web.',
            ),
          ],
        ),
        const SizedBox(height: 6),
        Card(
          color: palette.surfaceCard,
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(AppThemeTokens.radiusXl),
            side: BorderSide(color: palette.borderHairline),
          ),
          child: Padding(
            padding: const EdgeInsets.all(12),
            child: user != null
                ? Row(
                    children: [
                      const CircleAvatar(
                        backgroundColor: MissionControlTheme.primary,
                        child:
                            Icon(Icons.person, color: AppThemeTokens.textWhite),
                      ),
                      const SizedBox(width: 12),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              user.name.isNotEmpty ? user.name : user.email,
                              style: textTheme.titleSmall,
                            ),
                            Text(
                              '${user.email} • ${user.role.toUpperCase()}',
                              style: textTheme.bodySmall,
                            ),
                          ],
                        ),
                      ),
                      TextButton(
                        onPressed: () => _confirmAndSignOut(user),
                        child: const Text('Sign Out'),
                      ),
                    ],
                  )
                : Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      ElevatedButton.icon(
                        icon: _isSigningIn
                            ? const SizedBox(
                                width: 18,
                                height: 18,
                                child: CircularProgressIndicator(
                                    strokeWidth: 2,
                                    color: AppThemeTokens.bgDark),
                              )
                            : const Icon(Icons.login),
                        label: Text(
                          _isSigningIn
                              ? 'OPENING SIGN-IN...'
                              : 'SIGN IN WITH GOOGLE / GMAIL',
                        ),
                        style: ElevatedButton.styleFrom(
                          backgroundColor: AppThemeTokens.textWhite,
                          foregroundColor: AppThemeTokens.bgDark,
                          padding: const EdgeInsets.symmetric(vertical: 12),
                        ),
                        onPressed: _isSigningIn ? null : _handleGoogleSignIn,
                      ),
                      const SizedBox(height: 6),
                      Text(
                        "Uses the same authorized Google account as the web app.",
                        textAlign: TextAlign.center,
                        style: textTheme.bodySmall,
                      ),
                    ],
                  ),
          ),
        ),
        const SizedBox(height: 8),
        Card(
          color: MissionControlTheme.surfaceCardStitch,
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(AppThemeTokens.radiusXl),
            side: const BorderSide(color: MissionControlTheme.borderHairline),
          ),
          child: Padding(
            padding: const EdgeInsets.all(10),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    Expanded(
                      child: StitchParamTile(
                        label: 'Cached Facilities',
                        value: '$_cachedFacilitiesCount facilities',
                      ),
                    ),
                    const SizedBox(width: 8),
                    Expanded(
                      child: StitchParamTile(
                        label: 'Last Catalog Sync',
                        value: _lastSync,
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 8),
                SizedBox(
                  width: double.infinity,
                  child: ElevatedButton.icon(
                    style: ElevatedButton.styleFrom(
                        backgroundColor: MissionControlTheme.healthy),
                    icon: _isSyncing
                        ? const SizedBox(
                            width: 16,
                            height: 16,
                            child: CircularProgressIndicator(
                                strokeWidth: 2,
                                color: AppThemeTokens.textWhite),
                          )
                        : const Icon(Icons.sync, size: 18),
                    label: Text(_isSyncing
                        ? "Synchronizing..."
                        : "Sync Mission Catalog Now"),
                    onPressed: _isSyncing ? null : _syncCatalogNow,
                  ),
                ),
                if (_syncStatus != null) ...[
                  const SizedBox(height: 10),
                  Text(
                    _syncStatus!,
                    style: textTheme.bodySmall?.copyWith(
                      color: _isSyncing
                          ? MissionControlTheme.textMuted
                          : _syncStatusIsError
                              ? MissionControlTheme.alertRed
                              : _syncStatusIsWarning
                                  ? MissionControlTheme.alertAmber
                                  : MissionControlTheme.safeGreen,
                    ),
                  ),
                ],
              ],
            ),
          ),
        ),
        const SizedBox(height: 10),
        Card(
          color: MissionControlTheme.surfaceCardStitch,
          clipBehavior: Clip.antiAlias,
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(AppThemeTokens.radiusXl),
            side: const BorderSide(color: MissionControlTheme.borderHairline),
          ),
          child: Theme(
            data: Theme.of(context).copyWith(dividerColor: Colors.transparent),
            child: ExpansionTile(
              key: ValueKey('settings_advanced_server_tile_$_advancedExpanded'),
              initiallyExpanded: _advancedExpanded,
              onExpansionChanged: (expanded) {
                setState(() => _advancedExpanded = expanded);
              },
              leading: const Icon(Icons.dns_outlined,
                  color: MissionControlTheme.textSecondary, size: 20),
              title: Text("Advanced Server Configuration",
                  style: textTheme.labelLarge),
              subtitle: Text("Server URL and Admin Access Key",
                  style: textTheme.bodySmall),
              childrenPadding: const EdgeInsets.fromLTRB(14, 4, 14, 14),
              children: [
                TextField(
                  controller: _urlController,
                  keyboardType: TextInputType.url,
                  style: MissionControlTheme.monoStyle(fontSize: 12),
                  onChanged: (value) {
                    if (_urlError != null) {
                      setState(() {
                        _urlError =
                            ApiService.validateBaseUrl(value, allowEmpty: true);
                      });
                    }
                  },
                  decoration: InputDecoration(
                    labelText: "API Base URL",
                    hintText: "https://your-worker.workers.dev",
                    errorText: _urlError,
                    filled: true,
                    fillColor: MissionControlTheme.canvas,
                    border: const OutlineInputBorder(),
                  ),
                ),
                Align(
                  alignment: Alignment.centerRight,
                  child: TextButton(
                    onPressed: () {
                      setState(() {
                        _urlController.text = ApiService.defaultApiUrl;
                        _urlError = null;
                      });
                    },
                    child: const Text('Use Default Server'),
                  ),
                ),
                const SizedBox(height: 4),
                TextField(
                  controller: _tokenController,
                  obscureText: _obscureToken,
                  style: MissionControlTheme.monoStyle(fontSize: 12),
                  decoration: InputDecoration(
                    labelText: "Administrator key or sign-in token",
                    hintText: "Enter administrator key or sign-in token...",
                    filled: true,
                    fillColor: MissionControlTheme.canvas,
                    border: const OutlineInputBorder(),
                    suffixIcon: IconButton(
                      tooltip: _obscureToken ? 'Show token' : 'Hide token',
                      icon: Icon(
                        _obscureToken
                            ? Icons.visibility_outlined
                            : Icons.visibility_off_outlined,
                        size: 20,
                      ),
                      onPressed: () =>
                          setState(() => _obscureToken = !_obscureToken),
                    ),
                  ),
                ),
                const SizedBox(height: 12),
                SizedBox(
                  width: double.infinity,
                  child: ElevatedButton.icon(
                    icon: const Icon(Icons.save, size: 18),
                    label: const Text("Save Connection Settings"),
                    onPressed: _saveSettings,
                  ),
                ),
              ],
            ),
          ),
        ),
        const SizedBox(height: 18),

        // Section 2: Alert & Delivery Settings Hub
        Text("Alert & Delivery Settings", style: textTheme.titleSmall),
        const SizedBox(height: 8),
        Card(
          color: palette.surfaceCard,
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(AppThemeTokens.radiusXl),
            side: BorderSide(color: palette.borderHairline),
          ),
          child: Column(
            children: [
              ListTile(
                leading: const Icon(Icons.notifications_active,
                    color: MissionControlTheme.urgencyExtreme),
                title: Text("Alert Levels & Quiet Hours",
                    style: textTheme.titleSmall),
                subtitle: Text(
                  "4-level profiles (Critical/Urgent/Standard/Subtle), Quiet Hours, Snooze & All-Clear",
                  style: textTheme.bodySmall,
                ),
                trailing: const Icon(Icons.chevron_right),
                onTap: () => Navigator.push(
                  context,
                  MaterialPageRoute(builder: (_) => const AlertTiersScreen()),
                ),
              ),
              const Divider(
                  height: 1, color: MissionControlTheme.borderHairline),
              ListTile(
                leading: const Icon(Icons.contact_phone_outlined,
                    color: MissionControlTheme.healthy),
                title: Text("Contact Methods", style: textTheme.titleSmall),
                subtitle: Text(
                  "Connected App (Always On), Email, Telegram, WhatsApp & Signal",
                  style: textTheme.bodySmall,
                ),
                trailing: const Icon(Icons.chevron_right),
                onTap: () => setState(() => _selectedTab = 1),
              ),
              const Divider(
                  height: 1, color: MissionControlTheme.borderHairline),
              ListTile(
                leading: const Icon(Icons.alt_route,
                    color: MissionControlTheme.primary),
                title: Text("Per-Event Alert Routing",
                    style: textTheme.titleSmall),
                subtitle: Text(
                  "Search and override specific hazard events (Tornado, SPC, Flood, etc.)",
                  style: textTheme.bodySmall,
                ),
                trailing: const Icon(Icons.chevron_right),
                onTap: () => Navigator.push(
                  context,
                  MaterialPageRoute(builder: (_) => const EventRoutingScreen()),
                ),
              ),
              if (isAdmin) ...[
                const Divider(
                    height: 1, color: MissionControlTheme.borderHairline),
                ListTile(
                  leading: const Icon(Icons.rss_feed,
                      color: MissionControlTheme.urgencyMedium),
                  title: Row(
                    children: [
                      Text("Feed Endpoints", style: textTheme.titleSmall),
                      const SizedBox(width: 8),
                      const StitchStatusPill(
                          label: 'ADMIN', tone: StitchPillTone.warning),
                    ],
                  ),
                  subtitle: Text(
                    "Enable/configure the 12 inbound hazard feeds & write-only API keys",
                    style: textTheme.bodySmall,
                  ),
                  trailing: const Icon(Icons.chevron_right),
                  onTap: () => setState(() => _selectedTab = 2),
                ),
                const Divider(
                    height: 1, color: MissionControlTheme.borderHairline),
                ListTile(
                  leading: const Icon(Icons.hub_outlined,
                      color: MissionControlTheme.urgencyHigh),
                  title: Row(
                    children: [
                      Text("Dispatchers", style: textTheme.titleSmall),
                      const SizedBox(width: 8),
                      const StitchStatusPill(
                          label: 'ADMIN', tone: StitchPillTone.warning),
                    ],
                  ),
                  subtitle: Text(
                    "Mobile Push delivery, Email/Chat gateways & Simulated Alert Drills",
                    style: textTheme.bodySmall,
                  ),
                  trailing: const Icon(Icons.chevron_right),
                  onTap: () => setState(() => _selectedTab = 3),
                ),
              ],
              const Divider(
                  height: 1, color: MissionControlTheme.borderHairline),
              ValueListenableBuilder<bool>(
                valueListenable: PushService.instance.devicePushEnabled,
                builder: (_, pushEnabled, __) => ValueListenableBuilder<String>(
                  valueListenable: PushService.instance.statusMessage,
                  builder: (_, status, __) => ValueListenableBuilder<String>(
                    valueListenable: PushService.instance.deviceLabel,
                    builder: (_, devLabel, __) => ListTile(
                      dense: true,
                      leading: const Icon(Icons.phonelink_ring,
                          size: 18, color: MissionControlTheme.textSubtle),
                      title: Text("Push Wakeup ($devLabel): $status",
                          style: textTheme.bodySmall),
                      subtitle: Text(
                        pushEnabled
                            ? "Only affects this device"
                            : "Paused on this device only",
                        style: textTheme.labelSmall
                            ?.copyWith(color: MissionControlTheme.textDim),
                      ),
                      trailing: Row(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          if (pushEnabled)
                            TextButton(
                              onPressed: () =>
                                  PushService.instance.registerCurrentToken(),
                              child: Text("Retry",
                                  style: textTheme.labelSmall?.copyWith(
                                      color: MissionControlTheme.primary)),
                            ),
                          Switch(
                            key: const Key('settings_device_push_switch'),
                            value: pushEnabled,
                            onChanged: (v) =>
                                PushService.instance.setDevicePushEnabled(v),
                          ),
                        ],
                      ),
                    ),
                  ),
                ),
              ),
              Padding(
                padding: const EdgeInsets.fromLTRB(12, 0, 12, 12),
                child: Row(
                  children: [
                    Expanded(
                      child: OutlinedButton.icon(
                        icon: _testingPushTier == 'urgent'
                            ? const SizedBox(
                                width: 14,
                                height: 14,
                                child:
                                    CircularProgressIndicator(strokeWidth: 2),
                              )
                            : const Icon(Icons.send_to_mobile, size: 16),
                        label: Text(
                          _testingPushTier == 'urgent'
                              ? 'Sending...'
                              : 'Test Push (Urgent)',
                          style: textTheme.labelSmall?.copyWith(
                              color: MissionControlTheme.textPrimary),
                        ),
                        onPressed: _testingPushTier != null
                            ? null
                            : () => _handleTestPush('urgent'),
                      ),
                    ),
                    const SizedBox(width: 8),
                    Expanded(
                      child: OutlinedButton.icon(
                        icon: _testingPushTier == 'critical'
                            ? const SizedBox(
                                width: 14,
                                height: 14,
                                child: CircularProgressIndicator(
                                  strokeWidth: 2,
                                  color: MissionControlTheme.urgencyExtreme,
                                ),
                              )
                            : const Icon(Icons.alarm,
                                size: 16,
                                color: MissionControlTheme.urgencyExtreme),
                        label: Text(
                          _testingPushTier == 'critical'
                              ? 'Sending...'
                              : 'Test Critical Alarm',
                          style: textTheme.labelSmall?.copyWith(
                              color: MissionControlTheme.textPrimary),
                        ),
                        onPressed: _testingPushTier != null
                            ? null
                            : () => _handleTestPush('critical'),
                      ),
                    ),
                  ],
                ),
              ),
            ],
          ),
        ),
        const SizedBox(height: 16),

        // Appearance (System / Dark / Light)
        _buildAppearanceCard(context),
        const SizedBox(height: 18),

        // Section 3: Stitch Alert Feeds & Rules (12) collapsible cards
        _buildStitchAlertFeedsSection(context),
        const SizedBox(height: 16),

        // Section 4: Quiet Hours & Snooze Quick Strip
        _buildQuickQuietHoursCard(context),
        const SizedBox(height: 16),

        // Section 5: In-App Updates
        Text("App Updates", style: textTheme.titleSmall),
        const SizedBox(height: 8),
        Card(
          color: MissionControlTheme.surfaceCardStitch,
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(AppThemeTokens.radiusXl),
            side: const BorderSide(color: MissionControlTheme.borderHairline),
          ),
          child: Padding(
            padding: const EdgeInsets.all(12),
            child: ValueListenableBuilder<AppUpdateInfo?>(
              valueListenable: UpdateService.instance.availableUpdate,
              builder: (_, update, __) => ValueListenableBuilder<double?>(
                valueListenable: UpdateService.instance.downloadProgress,
                builder: (_, progress, __) => ValueListenableBuilder<String>(
                  valueListenable: UpdateService.instance.statusMessage,
                  builder: (_, msg, __) => Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      Row(
                        children: [
                          Icon(
                            update != null
                                ? Icons.system_update
                                : Icons.check_circle_outline,
                            color: update != null
                                ? MissionControlTheme.alertYellow
                                : MissionControlTheme.healthy,
                          ),
                          const SizedBox(width: 10),
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(
                                  update != null
                                      ? "Update Available: v${update.version}"
                                      : "FarWarn v${UpdateService.currentVersion}",
                                  style: textTheme.labelMedium,
                                ),
                                if (msg.isNotEmpty)
                                  Text(msg, style: textTheme.bodySmall),
                              ],
                            ),
                          ),
                          TextButton(
                            onPressed: progress != null
                                ? null
                                : () => UpdateService.instance.checkForUpdate(),
                            child: const Text("Check"),
                          ),
                        ],
                      ),
                      if (progress != null) ...[
                        const SizedBox(height: 8),
                        LinearProgressIndicator(
                            value: progress > 0 ? progress : null),
                      ],
                      if (update != null && progress == null) ...[
                        const SizedBox(height: 8),
                        ElevatedButton.icon(
                          icon: const Icon(Icons.download, size: 18),
                          label: Text("DOWNLOAD & INSTALL v${update.version}"),
                          onPressed: () => UpdateService.instance
                              .downloadAndInstallUpdate(update),
                        ),
                      ],
                    ],
                  ),
                ),
              ),
            ),
          ),
        ),
        const SizedBox(height: 18),

        // Section 6: Audio Alert Verification (proportionate copy)
        Row(
          children: [
            Text("Audio Alert Verification", style: textTheme.titleSmall),
            const SizedBox(width: 4),
            const StitchHelpButton(
              title: 'Audio Alert Verification',
              description:
                  'Plays a sample alert tone on this device speaker so you can confirm volume and sound output.',
              helpText: 'Use Silence at any time to stop the local test tone.',
            ),
          ],
        ),
        const SizedBox(height: 8),
        Card(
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
                Text(
                  "Verify device speaker output for high-priority alert tones.",
                  style: textTheme.bodySmall
                      ?.copyWith(color: MissionControlTheme.textSecondary),
                ),
                const SizedBox(height: 12),
                Row(
                  children: [
                    Expanded(
                      child: ElevatedButton.icon(
                        style: ElevatedButton.styleFrom(
                            backgroundColor:
                                MissionControlTheme.urgencyExtreme),
                        icon: const Icon(Icons.volume_up, size: 18),
                        label: const Text("Test Alert Tone"),
                        onPressed: () =>
                            NotificationService.instance.playEmergencySiren(),
                      ),
                    ),
                    const SizedBox(width: 8),
                    OutlinedButton(
                      onPressed: () => NotificationService.instance.stopAudio(),
                      child: const Text("Silence"),
                    ),
                  ],
                ),
              ],
            ),
          ),
        ),
        const SizedBox(height: 20),

        // App Metadata
        Center(
          child: Text(
            "FarWarn Mission Control v${UpdateService.currentVersion}\nCross-Platform Mobile & Desktop Client",
            textAlign: TextAlign.center,
            style: textTheme.bodySmall,
          ),
        ),
      ],
    );
  }

  Widget _buildStitchAlertFeedsSection(BuildContext context) {
    final allExpanded = _expandedFeeds.length == AlertingFeedSpec.all.length;
    return ValueListenableBuilder<MobileAlertProfile>(
      valueListenable: AlertProfileService.instance.profileNotifier,
      builder: (context, profile, _) {
        return Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                const Expanded(
                  child: Row(
                    children: [
                      Flexible(
                        child: Text(
                          'Alert Feeds & Rules (12)',
                          style: TextStyle(
                            fontSize: 13,
                            fontWeight: FontWeight.w700,
                            color: MissionControlTheme.textPrimary,
                          ),
                        ),
                      ),
                      SizedBox(width: 4),
                      StitchHelpButton(
                        title: 'Alert Feeds & Rules',
                        description:
                            'Choose which of the 12 weather and hazard feeds trigger alerts for your tracked locations and set default urgency levels.',
                        helpText:
                            'Tap the info icon on any feed to read a plain-language guide to what it monitors.',
                      ),
                    ],
                  ),
                ),
                TextButton.icon(
                  style: TextButton.styleFrom(
                    visualDensity: VisualDensity.compact,
                    padding: const EdgeInsets.symmetric(horizontal: 8),
                  ),
                  icon: const Icon(Icons.fact_check_outlined, size: 15),
                  label: const Text('Check', style: TextStyle(fontSize: 12)),
                  onPressed: () => DryRunCheckSheet.show(context),
                ),
                TextButton(
                  style: TextButton.styleFrom(
                    visualDensity: VisualDensity.compact,
                    padding: const EdgeInsets.symmetric(horizontal: 8),
                  ),
                  onPressed: () {
                    setState(() {
                      if (allExpanded) {
                        _expandedFeeds.clear();
                      } else {
                        _expandedFeeds
                          ..clear()
                          ..addAll(AlertingFeedSpec.all.map((f) => f.id));
                      }
                    });
                  },
                  child: Text(
                    allExpanded ? 'Collapse All' : 'Expand All',
                    style: const TextStyle(
                        fontSize: 12, color: MissionControlTheme.primary),
                  ),
                ),
              ],
            ),
            const SizedBox(height: 6),
            for (final feed in AlertingFeedSpec.all)
              _buildCollapsibleFeedCard(context, feed, profile),
          ],
        );
      },
    );
  }

  Widget _buildCollapsibleFeedCard(
    BuildContext context,
    AlertingFeedSpec feed,
    MobileAlertProfile profile,
  ) {
    final catIds = _feedCategoryMap[feed.id] ?? [feed.id];
    final primaryCatId = catIds.first;
    final primaryTier =
        profile.categoryDefaults[primaryCatId] ?? feed.defaultLevel;
    final isEnabled = catIds.any((id) =>
        (profile.categoryDefaults[id] ?? feed.defaultLevel) !=
        AlertTierKey.off);
    final isExpanded = _expandedFeeds.contains(feed.id);
    final accentColor = isEnabled
        ? MissionControlTheme.tierColor(primaryTier)
        : MissionControlTheme.textSubtle;

    final categories = EventRoutingCatalog.categories
        .where((c) => catIds.contains(c.id))
        .toList();

    return Container(
      margin: const EdgeInsets.only(bottom: 8),
      decoration: BoxDecoration(
        color: MissionControlTheme.surfaceCardStitch,
        borderRadius: BorderRadius.circular(AppThemeTokens.radiusXl),
        border: Border.all(
          color: isExpanded
              ? MissionControlTheme.borderStrong
              : MissionControlTheme.borderHairline,
        ),
      ),
      child: Column(
        children: [
          InkWell(
            key: Key('stitch_feed_header_${feed.id}'),
            borderRadius: BorderRadius.circular(AppThemeTokens.radiusXl),
            onTap: () {
              setState(() {
                if (isExpanded) {
                  _expandedFeeds.remove(feed.id);
                } else {
                  _expandedFeeds.add(feed.id);
                }
              });
            },
            child: Padding(
              padding: const EdgeInsets.fromLTRB(10, 8, 10, 8),
              child: Row(
                children: [
                  SizedBox(
                    height: 28,
                    child: Switch(
                      value: isEnabled,
                      materialTapTargetSize: MaterialTapTargetSize.shrinkWrap,
                      onChanged: (on) async {
                        final targetTier =
                            on ? feed.defaultLevel : AlertTierKey.off;
                        for (final id in catIds) {
                          await AlertProfileService.instance
                              .updateCategoryDefault(id, targetTier);
                        }
                      },
                    ),
                  ),
                  const SizedBox(width: 6),
                  Container(
                    width: 30,
                    height: 30,
                    decoration: BoxDecoration(
                      color: isEnabled
                          ? MissionControlTheme.tierSoftBg(primaryTier)
                          : MissionControlTheme.canvas,
                      borderRadius:
                          BorderRadius.circular(AppThemeTokens.radiusMd),
                      border: Border.all(
                          color: accentColor.withValues(alpha: 0.45)),
                    ),
                    child: Icon(
                      resolveFeedMaterialIcon(feed.id),
                      size: 16,
                      color: isEnabled
                          ? MissionControlTheme.tierSoftFg(primaryTier)
                          : MissionControlTheme.textSubtle,
                    ),
                  ),
                  const SizedBox(width: 8),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Row(
                          children: [
                            Flexible(
                              child: Text(
                                feed.label,
                                maxLines: 1,
                                overflow: TextOverflow.ellipsis,
                                style: TextStyle(
                                  fontSize: 13,
                                  fontWeight: FontWeight.w700,
                                  color: isEnabled
                                      ? MissionControlTheme.textPrimary
                                      : MissionControlTheme.textSubtle,
                                ),
                              ),
                            ),
                            const SizedBox(width: 2),
                            Builder(
                              builder: (_) {
                                final guide = SettingsStore
                                    .instance.feedCatalogNotifier.value
                                    .feedGuide(feed.id);
                                return StitchHelpButton(
                                  title: guide?.plainLabel.isNotEmpty == true
                                      ? guide!.plainLabel
                                      : feed.label,
                                  description: guide?.description.isNotEmpty ==
                                          true
                                      ? guide!.description
                                      : 'Monitors ${feed.label} updates for your tracked locations.',
                                  helpText: guide?.helpText,
                                );
                              },
                            ),
                          ],
                        ),
                        const SizedBox(height: 1),
                        Text(
                          '${feed.id} · ${_formatCadence(feed.cadenceMinutes)}',
                          style: MissionControlTheme.monoStyle(
                            fontSize: 12,
                            color: MissionControlTheme.textSubtle,
                          ),
                        ),
                      ],
                    ),
                  ),
                  if (!isExpanded) ...[
                    StitchSeverityPickerPill(
                      tier: isEnabled ? primaryTier : AlertTierKey.off,
                      compact: true,
                      onTap: () {
                        showStitchTierPickerSheet(
                          context: context,
                          title: '${feed.label} — Default Level',
                          current: primaryTier,
                          allowInherit: false,
                          onSelect: (tier) {
                            if (tier == null) return;
                            AlertProfileService.instance
                                .updateCategoryDefault(primaryCatId, tier);
                          },
                        );
                      },
                    ),
                    const SizedBox(width: 4),
                  ],
                  Icon(
                    isExpanded ? Icons.expand_less : Icons.expand_more,
                    size: 18,
                    color: MissionControlTheme.textSecondary,
                  ),
                ],
              ),
            ),
          ),
          if (isExpanded) ...[
            const Divider(height: 1, color: MissionControlTheme.borderHairline),
            Padding(
              padding: const EdgeInsets.fromLTRB(12, 10, 12, 12),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  for (final cat in categories) ...[
                    Padding(
                      padding: const EdgeInsets.only(bottom: 8),
                      child: Row(
                        children: [
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(
                                  cat.label,
                                  style: const TextStyle(
                                    fontSize: 12,
                                    fontWeight: FontWeight.w600,
                                    color: MissionControlTheme.textPrimary,
                                  ),
                                ),
                                Text(
                                  cat.subtitle,
                                  maxLines: 1,
                                  overflow: TextOverflow.ellipsis,
                                  style: const TextStyle(
                                    fontSize: 12,
                                    color: MissionControlTheme.textSecondary,
                                  ),
                                ),
                              ],
                            ),
                          ),
                          const SizedBox(width: 8),
                          StitchSeverityPickerPill(
                            tier: profile.categoryDefaults[cat.id] ??
                                feed.defaultLevel,
                            compact: true,
                            onTap: () {
                              showStitchTierPickerSheet(
                                context: context,
                                title: '${cat.label} — Level',
                                current: profile.categoryDefaults[cat.id] ??
                                    feed.defaultLevel,
                                allowInherit: false,
                                onSelect: (tier) {
                                  if (tier == null) return;
                                  AlertProfileService.instance
                                      .updateCategoryDefault(cat.id, tier);
                                },
                              );
                            },
                          ),
                        ],
                      ),
                    ),
                  ],
                  const SizedBox(height: 2),
                  Row(
                    children: [
                      Expanded(
                        child: StitchParamTile(
                          label: 'Poll Cadence',
                          value: 'Every ${_formatCadence(feed.cadenceMinutes)}',
                        ),
                      ),
                      const SizedBox(width: 8),
                      Expanded(
                        child: StitchParamTile(
                          label: 'Default Tier',
                          value: StitchSeverityPickerPill.tierLabel(
                              feed.defaultLevel),
                        ),
                      ),
                      const SizedBox(width: 8),
                      Expanded(
                        child: StitchParamTile(
                          label: 'Feed ID',
                          value: feed.id,
                        ),
                      ),
                    ],
                  ),
                ],
              ),
            ),
          ],
        ],
      ),
    );
  }

  Widget _buildQuickQuietHoursCard(BuildContext context) {
    return ValueListenableBuilder<QuietHoursConfig>(
      valueListenable: SettingsStore.instance.quietHoursNotifier,
      builder: (_, qh, __) {
        return Container(
          padding: const EdgeInsets.all(12),
          decoration: BoxDecoration(
            color: MissionControlTheme.surfaceCardStitch,
            borderRadius: BorderRadius.circular(AppThemeTokens.radiusXl),
            border: Border.all(color: MissionControlTheme.borderHairline),
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                children: [
                  const Icon(Icons.bedtime_outlined,
                      size: 18, color: MissionControlTheme.primary),
                  const SizedBox(width: 8),
                  const Expanded(
                    child: Row(
                      children: [
                        Text(
                          'Quiet Hours & Snooze',
                          style: TextStyle(
                            fontSize: 13,
                            fontWeight: FontWeight.w700,
                            color: MissionControlTheme.textPrimary,
                          ),
                        ),
                        SizedBox(width: 4),
                        StitchHelpButton(
                          title: 'Quiet Hours & Snooze',
                          description:
                              'Temporarily quiet non-urgent notifications overnight or pause routine alerts for a few hours.',
                          helpText:
                              'Levels listed under Bypass continue to alert normally during your quiet window.',
                        ),
                      ],
                    ),
                  ),
                  Switch(
                    value: qh.enabled,
                    materialTapTargetSize: MaterialTapTargetSize.shrinkWrap,
                    onChanged: (v) => SettingsStore.instance
                        .updateQuietHours(qh.copyWith(enabled: v)),
                  ),
                ],
              ),
              const SizedBox(height: 8),
              Row(
                children: [
                  Expanded(
                      child: StitchParamTile(
                          label: 'Window',
                          value: '${qh.startTime}–${qh.endTime}')),
                  const SizedBox(width: 8),
                  Expanded(
                    child: StitchParamTile(
                      label: 'Bypass',
                      value: qh.bypassLevels.isEmpty
                          ? 'None'
                          : qh.bypassLevels
                              .map((l) => l.displayName)
                              .join(', '),
                    ),
                  ),
                ],
              ),
            ],
          ),
        );
      },
    );
  }
}
