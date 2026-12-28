// client/lib/main.dart
// FarWarn Cross-Platform Client Application Entrypoint.

import 'dart:async';
import 'package:flutter/foundation.dart';
// ignore: deprecated_member_use
import 'package:flutter/material.dart';
import 'package:flutter_map/flutter_map.dart';
import 'screens/map_screen.dart';
import 'screens/facility_list_screen.dart';
import 'screens/settings_screen.dart';
import 'screens/alarm_overlay_screen.dart';
import 'screens/onboarding_screen.dart';
import 'services/alert_store.dart';
import 'services/facility_store.dart';
import 'services/database_service.dart';
import 'services/notification_service.dart';
import 'services/alert_profile_service.dart';
import 'services/auth_service.dart';
import 'services/push_service.dart';
import 'services/settings_store.dart';
import 'services/theme_controller.dart';
import 'services/update_service.dart';
import 'services/api_service.dart';
import 'models/alert.dart';
import 'models/facility.dart';
import 'models/monitoring_readiness.dart';
import 'utils/alert_navigation.dart';
import 'utils/triage_helpers.dart';
import 'widgets/location_form_sheet.dart';
import 'widgets/stitch_alert_card.dart';
import 'widgets/sync_status_banner.dart';
import 'design_tokens.g.dart';
import 'theme.dart';

final GlobalKey<NavigatorState> appNavigatorKey = GlobalKey<NavigatorState>();

Future<bool> shouldShowOnboardingOnStartup() async {
  try {
    final facilityCount = await DatabaseService.instance.getFacilityCount();
    if (facilityCount > 0) return false;
  } catch (_) {}

  return true;
}

Future<void> _runPostFrameStartup({
  Future<void> Function()? requestNotificationPermissions,
  Future<void> Function()? initPush,
}) async {
  try {
    await (requestNotificationPermissions ??
        () => NotificationService.instance.requestPermissions())();
  } catch (e) {
    debugPrint("Notification permission request fallback: $e");
  }

  try {
    await (initPush ?? () => PushService.instance.initialize())();
  } catch (e) {
    debugPrint("Push initialization fallback: $e");
  }
}

Future<void> bootstrapApp({
  Future<void> Function()? initDatabase,
  Future<void> Function()? initAuth,
  Future<void> Function()? initAlertProfile,
  Future<void> Function()? initNotifications,
  Future<void> Function()? requestNotificationPermissions,
  Future<void> Function()? initPush,
  Future<bool> Function()? checkShowOnboarding,
  void Function(Widget app)? appRunner,
  void Function(VoidCallback callback)? schedulePostFrame,
}) async {
  // Run independent local startup reads concurrently before dependent checks.
  await Future.wait([
    () async {
      try {
        await (initDatabase ??
            () async => await DatabaseService.instance.database)();
      } catch (e) {
        debugPrint("Database initialization fallback: $e");
      }
    }(),
    () async {
      try {
        await (initAuth ?? () => AuthService.instance.initialize())();
      } catch (e) {
        debugPrint("Auth initialization fallback: $e");
      }
    }(),
    () async {
      try {
        await (initAlertProfile ??
            () => AlertProfileService.instance
                .initialize(syncFromBackend: false))();
      } catch (e) {
        debugPrint("Alert profile initialization fallback: $e");
      }
    }(),
    () async {
      try {
        await ThemeController.instance.initialize();
      } catch (e) {
        debugPrint("Theme controller initialization fallback: $e");
      }
    }(),
  ]);

  // Run local-only notification bootstrap (depends on AlertProfileService) and
  // onboarding gate check (depends on DatabaseService) before rendering first frame.
  late bool showOnboarding;
  await Future.wait([
    () async {
      try {
        await (initNotifications ??
            () => NotificationService.instance
                .initialize(requestPermissions: false))();
      } catch (e) {
        debugPrint("Notification initialization fallback: $e");
      }
    }(),
    () async {
      showOnboarding =
          await (checkShowOnboarding ?? shouldShowOnboardingOnStartup)();
    }(),
  ]);

  final runner = appRunner ?? runApp;
  runner(RegionAlertsApp(initialShowOnboarding: showOnboarding));

  // Defer OS notification permission dialogs and FCM push setup until after first frame.
  final postFrame = schedulePostFrame ??
      (callback) =>
          WidgetsBinding.instance.addPostFrameCallback((_) => callback());
  postFrame(() {
    unawaited(
      _runPostFrameStartup(
        requestNotificationPermissions: requestNotificationPermissions,
        initPush: initPush,
      ),
    );
  });
}

void main() async {
  WidgetsFlutterBinding.ensureInitialized();
  await bootstrapApp();
}

class RegionAlertsApp extends StatefulWidget {
  final bool? initialShowOnboarding;
  final Future<bool> Function()? startupGateCheck;

  const RegionAlertsApp({
    super.key,
    this.initialShowOnboarding,
    this.startupGateCheck,
  });

  @override
  State<RegionAlertsApp> createState() => _RegionAlertsAppState();
}

class _RegionAlertsAppState extends State<RegionAlertsApp> {
  bool? _showOnboarding;

  @override
  void initState() {
    super.initState();
    _showOnboarding = widget.initialShowOnboarding;
    AuthService.instance.signedOutRevision.addListener(_onSignedOut);
    if (_showOnboarding == null) {
      _evaluateStartupGate();
    }
  }

  @override
  void dispose() {
    AuthService.instance.signedOutRevision.removeListener(_onSignedOut);
    super.dispose();
  }

  Future<void> _evaluateStartupGate() async {
    final checker = widget.startupGateCheck ?? shouldShowOnboardingOnStartup;
    final show = await checker();
    if (mounted) {
      setState(() => _showOnboarding = show);
    }
  }

  void _onSignedOut() {
    if (!mounted) return;
    appNavigatorKey.currentState?.popUntil((route) => route.isFirst);
    setState(() => _showOnboarding = true);
  }

  void _onOnboardingCompleted() {
    if (!mounted) return;
    setState(() => _showOnboarding = false);
  }

  @override
  Widget build(BuildContext context) {
    final Widget homeWidget;
    if (_showOnboarding == null) {
      homeWidget = const Scaffold(
        body: Center(child: CircularProgressIndicator()),
      );
    } else if (_showOnboarding == true) {
      homeWidget = OnboardingScreen(onCompleted: _onOnboardingCompleted);
    } else {
      homeWidget = const MainNavigationShell();
    }

    return ValueListenableBuilder<ThemeMode>(
      valueListenable: ThemeController.instance.themeModeNotifier,
      builder: (context, themeMode, _) {
        return MaterialApp(
          navigatorKey: appNavigatorKey,
          title: 'FarWarn Mission Control',
          debugShowCheckedModeBanner: false,
          theme: MissionControlTheme.lightTheme,
          darkTheme: MissionControlTheme.darkTheme,
          themeMode: themeMode,
          home: homeWidget,
        );
      },
    );
  }
}

class MainNavigationShell extends StatefulWidget {
  final AlertStore? alertStore;
  final FacilityStore? facilityStore;
  final int initialIndex;
  final MapController? mapController;
  final TileProvider? mapTileProvider;

  const MainNavigationShell({
    super.key,
    this.alertStore,
    this.facilityStore,
    this.initialIndex = 0,
    this.mapController,
    this.mapTileProvider,
  });

  @override
  State<MainNavigationShell> createState() => _MainNavigationShellState();
}

class _MainNavigationShellState extends State<MainNavigationShell>
    with WidgetsBindingObserver {
  late int _currentIndex;
  late final ValueNotifier<bool> _isAlertsTabActiveNotifier;
  late final AlertStore _alertStore;
  late final bool _ownsAlertStore;
  late final FacilityStore _facilityStore;
  late final bool _ownsFacilityStore;
  bool _isAlarmRouteOpen = false;
  bool _isHandlingDeepLink = false;
  final ValueNotifier<MapFocusRequest?> _mapFocusNotifier =
      ValueNotifier<MapFocusRequest?>(null);
  int _mapFocusSeq = 0;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    _currentIndex = widget.initialIndex;
    _isAlertsTabActiveNotifier = ValueNotifier<bool>(_currentIndex == 2);
    _ownsAlertStore = widget.alertStore == null;
    _alertStore = widget.alertStore ?? AlertStore();
    AlertStore.activeInstance = _alertStore;
    _ownsFacilityStore = widget.facilityStore == null;
    _facilityStore = widget.facilityStore ?? FacilityStore();
    FacilityStore.activeInstance = _facilityStore;

    NotificationService.instance.activeAlarm.addListener(_onActiveAlarmChanged);
    NotificationService.instance.openAlertsTabSignal
        .addListener(_onOpenAlertsTab);
    NotificationService.instance.pendingAlertDeepLink
        .addListener(_onPendingAlertDeepLink);
    NotificationService.instance.foregroundPushRefreshSignal
        .addListener(_onForegroundPushRefresh);
    ApiService.catalogRevision.addListener(_onCatalogUpdated);
    UpdateService.instance.availableUpdate.addListener(_onUpdateAvailable);
    AuthService.instance.authMessageNotifier.addListener(_onAuthMessageChanged);

    _alertStore.startPolling();
    _alertStore.refresh();
    _facilityStore.refresh();
    UpdateService.instance.checkForUpdate();
    _syncCatalogIfNeeded();

    if (NotificationService.instance.pendingAlertDeepLink.value != null) {
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (mounted) _onPendingAlertDeepLink();
      });
    }
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed) {
      _alertStore.resumePolling(refreshNow: true);
      unawaited(_syncSettingsIfAuthenticated());
    } else if (state == AppLifecycleState.paused ||
        state == AppLifecycleState.hidden ||
        state == AppLifecycleState.detached) {
      _alertStore.pausePolling();
    }
  }

  void _setCurrentIndex(int index) {
    if (_currentIndex == index) return;
    setState(() => _currentIndex = index);
    _isAlertsTabActiveNotifier.value = _currentIndex == 2;
  }

  void _focusFacilityOnMap(Facility facility) {
    if (!mounted) return;
    _setCurrentIndex(0);
    _mapFocusNotifier.value = MapFocusRequest(
      id: ++_mapFocusSeq,
      facility: facility,
    );
  }

  void _focusAlertOnMap(HazardAlert alert, List<Facility> facilities) {
    if (!mounted) return;
    _setCurrentIndex(0);
    _mapFocusNotifier.value = MapFocusRequest(
      id: ++_mapFocusSeq,
      alert: alert,
      facilities: facilities,
    );
  }

  void _onOpenSettingsTab() {
    if (mounted) {
      _setCurrentIndex(3);
    }
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    NotificationService.instance.activeAlarm
        .removeListener(_onActiveAlarmChanged);
    NotificationService.instance.openAlertsTabSignal
        .removeListener(_onOpenAlertsTab);
    NotificationService.instance.pendingAlertDeepLink
        .removeListener(_onPendingAlertDeepLink);
    NotificationService.instance.foregroundPushRefreshSignal
        .removeListener(_onForegroundPushRefresh);
    ApiService.catalogRevision.removeListener(_onCatalogUpdated);
    UpdateService.instance.availableUpdate.removeListener(_onUpdateAvailable);
    AuthService.instance.authMessageNotifier
        .removeListener(_onAuthMessageChanged);
    if (_ownsAlertStore) {
      _alertStore.dispose();
    } else {
      _alertStore.pausePolling();
      if (identical(AlertStore.activeInstance, _alertStore)) {
        AlertStore.activeInstance = null;
      }
    }
    _isAlertsTabActiveNotifier.dispose();
    if (_ownsFacilityStore) {
      _facilityStore.dispose();
    } else if (identical(FacilityStore.activeInstance, _facilityStore)) {
      FacilityStore.activeInstance = null;
    }
    _mapFocusNotifier.dispose();
    super.dispose();
  }

  void _onCatalogUpdated() {
    if (mounted) {
      _alertStore.refresh();
    }
  }

  void _onForegroundPushRefresh() {
    if (mounted) {
      _alertStore.refresh();
    }
  }

  Future<void> _onPendingAlertDeepLink() async {
    if (!mounted || _isHandlingDeepLink) return;
    final pending = NotificationService.instance.consumePendingAlertDeepLink();
    if (pending == null) return;

    _isHandlingDeepLink = true;
    try {
      _setCurrentIndex(2);

      List<Facility> facilities = const [];
      try {
        facilities = _facilityStore.isLoaded
            ? _facilityStore.facilities
            : await _facilityStore.refresh();
      } catch (_) {}

      HazardAlert? hydrated;
      try {
        hydrated = await _alertStore.hydrateAlertById(pending.alertId);
      } catch (_) {
        hydrated = null;
      }

      if (!mounted) return;

      final resolvedAlert = hydrated ??
          pending.fallbackAlert ??
          HazardAlert(
            id: pending.alertId,
            event: 'Hazard Alert',
            headline: 'Unable to load full alert details while offline.',
            severity: 'Severe',
            effective: DateTime.now(),
            expires: DateTime.now().add(const Duration(hours: 2)),
          );
      final hydrationFailed = !resolvedAlert.hasFullDetails;

      if (pending.openOnMap) {
        _focusAlertOnMap(resolvedAlert, facilities);
        return;
      }
      final navigator =
          appNavigatorKey.currentState ?? Navigator.maybeOf(context);
      if (navigator != null) {
        await openAlertDetail(
          context: context,
          navigator: navigator,
          alert: resolvedAlert,
          facilities: facilities,
          hydrationFailed: hydrationFailed,
          onRetryHydration: () => _alertStore.hydrateAlertById(pending.alertId),
          onViewAlertOnMap: _focusAlertOnMap,
          onViewFacilityOnMap: _focusFacilityOnMap,
        );
      }
    } finally {
      _isHandlingDeepLink = false;
      if (mounted &&
          NotificationService.instance.pendingAlertDeepLink.value != null) {
        _onPendingAlertDeepLink();
      }
    }
  }

  void _onAuthMessageChanged() {
    final msg = AuthService.instance.authMessageNotifier.value;
    if (!mounted || msg == null || msg.isEmpty) return;

    final isError = AuthService.isErrorMessage(msg);
    final messenger = ScaffoldMessenger.maybeOf(context);
    if (messenger == null) return;

    messenger.hideCurrentSnackBar();
    messenger.showSnackBar(
      SnackBar(
        backgroundColor: isError
            ? MissionControlTheme.alertRed
            : MissionControlTheme.surfaceCard,
        duration: Duration(seconds: isError ? 6 : 3),
        content: Text(
          msg,
          style: const TextStyle(color: AppThemeTokens.textWhite),
        ),
        action: isError
            ? SnackBarAction(
                label: 'RETRY',
                textColor: AppThemeTokens.textWhite,
                onPressed: () {
                  AuthService.instance.signInWithGoogle();
                },
              )
            : null,
      ),
    );
  }

  Future<void> _syncSettingsIfAuthenticated() async {
    try {
      final hasUser = AuthService.instance.currentUser != null;
      final token = await ApiService.getAuthToken();
      if (!hasUser && token.isEmpty) return;
      final isAdmin = AuthService.instance.currentUser?.role == 'admin';
      await SettingsStore.instance.syncAll(isAdmin: isAdmin);
    } catch (_) {}
  }

  Future<void> _syncCatalogIfNeeded() async {
    try {
      final hasUser = AuthService.instance.currentUser != null;
      final token = await ApiService.getAuthToken();
      if (!hasUser && token.isEmpty) return;

      // Always sync remote user alert settings non-blocking for returning authenticated users.
      unawaited(_syncSettingsIfAuthenticated());

      final count = await DatabaseService.instance.getFacilityCount();
      if (count > 0) return;

      final synced = await ApiService.syncCatalog();
      if (synced) {
        await PushService.instance.registerCurrentToken();
      } else if (mounted) {
        ScaffoldMessenger.maybeOf(context)?.showSnackBar(
          SnackBar(
            backgroundColor: MissionControlTheme.alertRed,
            content: const Text(
              'Initial facility catalog sync failed. Check your connection and retry.',
              style: TextStyle(color: AppThemeTokens.textWhite),
            ),
            action: SnackBarAction(
              label: 'RETRY',
              textColor: AppThemeTokens.textWhite,
              onPressed: _syncCatalogIfNeeded,
            ),
          ),
        );
      }
    } catch (_) {}
  }

  void _onOpenAlertsTab() {
    if (mounted) {
      _setCurrentIndex(2);
    }
  }

  void _onUpdateAvailable() {
    final update = UpdateService.instance.availableUpdate.value;
    if (update == null || !mounted) return;
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        duration: const Duration(seconds: 8),
        content: Text('Update v${update.version} available'),
        action: SnackBarAction(
          label: 'INSTALL',
          onPressed: () =>
              UpdateService.instance.downloadAndInstallUpdate(update),
        ),
      ),
    );
  }

  void _onActiveAlarmChanged() {
    final alarm = NotificationService.instance.activeAlarm.value;
    if (alarm == null || !mounted || _isAlarmRouteOpen) return;

    final navigator =
        appNavigatorKey.currentState ?? Navigator.maybeOf(context);
    if (navigator == null) return;

    _isAlarmRouteOpen = true;
    navigator
        .push<void>(
      MaterialPageRoute<void>(
        settings: const RouteSettings(name: AlarmOverlayScreen.routeName),
        fullscreenDialog: true,
        builder: (_) => AlarmOverlayScreen(
          alarmEvent: alarm,
          alertStore: _alertStore,
          onViewAlertOnMap: _focusAlertOnMap,
          onViewFacilityOnMap: _focusFacilityOnMap,
        ),
      ),
    )
        .whenComplete(() {
      _isAlarmRouteOpen = false;
    });
  }

  @override
  Widget build(BuildContext context) {
    final isWideLayout = MediaQuery.sizeOf(context).width >= 600;
    final content = IndexedStack(
      index: _currentIndex,
      children: [
        MapScreen(
          onOpenSettings: _onOpenSettingsTab,
          alertStore: _alertStore,
          facilityStore: _facilityStore,
          isActive: _currentIndex == 0,
          mapController: widget.mapController,
          tileProvider: widget.mapTileProvider,
          focusRequestListenable: _mapFocusNotifier,
          onViewAlertOnMap: _focusAlertOnMap,
          onViewFacilityOnMap: _focusFacilityOnMap,
        ),
        FacilityListScreen(
          onOpenSettings: _onOpenSettingsTab,
          alertStore: _alertStore,
          facilityStore: _facilityStore,
          isActive: _currentIndex == 1,
          onViewFacilityOnMap: _focusFacilityOnMap,
          onViewAlertOnMap: _focusAlertOnMap,
        ),
        ActiveAlertsListScreen(
          onOpenSettings: _onOpenSettingsTab,
          alertStore: _alertStore,
          isActiveTab: _isAlertsTabActiveNotifier,
          facilityStore: _facilityStore,
          onViewAlertOnMap: _focusAlertOnMap,
          onViewFacilityOnMap: _focusFacilityOnMap,
        ),
        const SettingsScreen(),
      ],
    );

    if (isWideLayout) {
      final palette = MissionControlTheme.paletteOf(context);
      return Scaffold(
        body: Row(
          children: [
            NavigationRail(
              selectedIndex: _currentIndex,
              onDestinationSelected: _setCurrentIndex,
              labelType: NavigationRailLabelType.all,
              backgroundColor: palette.surface,
              indicatorColor: palette.primary.withValues(alpha: 0.2),
              selectedIconTheme: IconThemeData(color: palette.primary),
              unselectedIconTheme: IconThemeData(color: palette.textDim),
              selectedLabelTextStyle: TextStyle(
                color: palette.primary,
                fontSize: AppThemeTokens.fontSizeXs,
                fontWeight: FontWeight.w600,
              ),
              unselectedLabelTextStyle: TextStyle(
                color: palette.textDim,
                fontSize: AppThemeTokens.fontSizeXs,
              ),
              destinations: const [
                NavigationRailDestination(
                  icon: Icon(Icons.map_outlined),
                  selectedIcon: Icon(Icons.map),
                  label: Text("Map"),
                ),
                NavigationRailDestination(
                  icon: Icon(Icons.business_outlined),
                  selectedIcon: Icon(Icons.business),
                  label: Text("Facilities"),
                ),
                NavigationRailDestination(
                  icon: Icon(Icons.warning_amber_outlined),
                  selectedIcon: Icon(Icons.warning),
                  label: Text("Alerts"),
                ),
                NavigationRailDestination(
                  icon: Icon(Icons.settings_outlined),
                  selectedIcon: Icon(Icons.settings),
                  label: Text("Settings"),
                ),
              ],
            ),
            VerticalDivider(
              width: 1,
              thickness: 1,
              color: palette.borderStrong,
            ),
            Expanded(child: content),
          ],
        ),
      );
    }

    return Scaffold(
      body: content,
      bottomNavigationBar: BottomNavigationBar(
        currentIndex: _currentIndex,
        onTap: _setCurrentIndex,
        items: const [
          BottomNavigationBarItem(
            icon: Icon(Icons.map_outlined),
            activeIcon: Icon(Icons.map),
            label: "Map",
          ),
          BottomNavigationBarItem(
            icon: Icon(Icons.business_outlined),
            activeIcon: Icon(Icons.business),
            label: "Facilities",
          ),
          BottomNavigationBarItem(
            icon: Icon(Icons.warning_amber_outlined),
            activeIcon: Icon(Icons.warning),
            label: "Alerts",
          ),
          BottomNavigationBarItem(
            icon: Icon(Icons.settings_outlined),
            activeIcon: Icon(Icons.settings),
            label: "Settings",
          ),
        ],
      ),
    );
  }
}

// Active Alerts Tab Screen
class ActiveAlertsListScreen extends StatefulWidget {
  final VoidCallback? onOpenSettings;
  final AlertStore? alertStore;
  final ValueListenable<bool>? isActiveTab;
  final FacilityStore? facilityStore;
  final void Function(HazardAlert alert, List<Facility> facilities)?
      onViewAlertOnMap;
  final void Function(Facility facility)? onViewFacilityOnMap;
  @visibleForTesting
  final VoidCallback? onAlertsListBuilt;
  @visibleForTesting
  final VoidCallback? onAlertsMemoized;

  const ActiveAlertsListScreen({
    super.key,
    this.onOpenSettings,
    this.alertStore,
    this.isActiveTab,
    this.facilityStore,
    this.onViewAlertOnMap,
    this.onViewFacilityOnMap,
    this.onAlertsListBuilt,
    this.onAlertsMemoized,
  });

  @override
  State<ActiveAlertsListScreen> createState() => _ActiveAlertsListScreenState();
}

class _ActiveAlertsListScreenState extends State<ActiveAlertsListScreen>
    with WidgetsBindingObserver {
  late final AlertStore _alertStore;
  late final bool _ownsAlertStore;
  late final FacilityStore _facilityStore;
  late final bool _ownsFacilityStore;
  bool _hasMemoizedFacilities = false;
  List<Facility> _lastSourceFacilities = const [];
  Map<String, String> _facilityNameById = const {};
  Map<String, String> _facilityDisplayNameById = const {};
  bool _hasMemoizedAlerts = false;
  List<HazardAlert> _lastSourceAlerts = const [];
  List<HazardAlert> _sortedAlerts = const [];
  Map<String, int> _severityCounts = const {};
  List<String> _activeSources = const [];
  bool _expiredExpanded = false;
  bool _resolutionsExpanded = true;
  Timer? _freshnessTicker;
  final ValueNotifier<int> _clockTickNotifier = ValueNotifier<int>(0);
  bool _isAppResumed = true;
  String _searchQuery = '';
  String? _selectedSeverity;
  String? _selectedSource;
  final TextEditingController _searchController = TextEditingController();

  // Delivery History toggle & state
  bool _showHistoryTab = false;
  bool _historyLoading = false;
  bool _historyLoadingMore = false;
  String? _historyError;
  bool _historyAuthError = false;
  List<NotificationHistoryEntry> _historyEntries = [];
  String? _historyNextCursor;
  bool _historyHasMore = false;
  String _historyStatusFilter = 'all';
  String _historyChannelFilter = 'all';
  final Set<String> _expandedHistoryIds = {};
  bool _hasToken = false;
  bool _isSyncingCatalog = false;

  AlertFetchResult? get _fetchResult => _alertStore.fetchResult;
  List<HazardAlert> get _alerts => _alertStore.activeAlerts;
  List<AlertResolution> get _recentResolutions => _alertStore.recentResolutions;
  List<HazardAlert> get _recentlyExpired => _alertStore.recentlyExpiredAlerts;
  List<Facility> get _facilities => _facilityStore.facilities;
  bool get _isAuthenticated =>
      AuthService.instance.currentUser != null || _hasToken;
  MonitoringReadiness get _readiness =>
      MonitoringReadinessResolver.resolveFromStores(
        facilityStore: _facilityStore,
        alertStore: _alertStore,
        isAuthenticated: _isAuthenticated,
      );
  bool get _isRefreshing => _alertStore.isRefreshing;
  bool get _isTabActive => widget.isActiveTab?.value ?? true;
  bool get _shouldRunClockTicker => mounted && _isTabActive && _isAppResumed;

  @override
  void initState() {
    super.initState();
    final lifecycleState = WidgetsBinding.instance.lifecycleState;
    _isAppResumed =
        lifecycleState == null || lifecycleState == AppLifecycleState.resumed;
    WidgetsBinding.instance.addObserver(this);
    widget.isActiveTab?.addListener(_onTabActiveChanged);

    _ownsAlertStore = widget.alertStore == null;
    _alertStore = widget.alertStore ?? AlertStore();
    _syncAlertMemoization(force: true);
    _alertStore.addListener(_onAlertStoreChanged);
    _ownsFacilityStore = widget.facilityStore == null;
    _facilityStore = widget.facilityStore ?? FacilityStore();
    _syncFacilityMemoization(force: true);
    _facilityStore.addListener(_onFacilityStoreChanged);
    ApiService.catalogRevision.addListener(_onCatalogUpdated);
    AuthService.instance.userNotifier.addListener(_onAuthChanged);
    unawaited(_loadAuthToken());
    if (_ownsFacilityStore) {
      _facilityStore.refresh();
    }
    if (_ownsAlertStore) {
      _alertStore.startPolling();
      _alertStore.refresh();
    }
    _syncClockTicker(emitImmediateTick: false);
  }

  @override
  void didUpdateWidget(covariant ActiveAlertsListScreen oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (widget.isActiveTab != oldWidget.isActiveTab) {
      oldWidget.isActiveTab?.removeListener(_onTabActiveChanged);
      widget.isActiveTab?.addListener(_onTabActiveChanged);
      _syncClockTicker(emitImmediateTick: _isTabActive);
    }
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed) {
      final wasResumed = _isAppResumed;
      _isAppResumed = true;
      if (_ownsAlertStore) {
        _alertStore.resumePolling(refreshNow: true);
      }
      if (!wasResumed) {
        _syncClockTicker(emitImmediateTick: true);
      }
    } else if (state == AppLifecycleState.paused ||
        state == AppLifecycleState.hidden ||
        state == AppLifecycleState.detached) {
      _isAppResumed = false;
      if (_ownsAlertStore) {
        _alertStore.pausePolling();
      }
      _syncClockTicker(emitImmediateTick: false);
    }
  }

  void _onTabActiveChanged() {
    if (!mounted) return;
    _syncClockTicker(emitImmediateTick: _isTabActive);
  }

  void _syncClockTicker({required bool emitImmediateTick}) {
    if (!_shouldRunClockTicker) {
      _freshnessTicker?.cancel();
      _freshnessTicker = null;
      return;
    }
    if (emitImmediateTick) {
      _clockTickNotifier.value++;
    }
    _freshnessTicker ??= Timer.periodic(const Duration(seconds: 15), (_) {
      if (_shouldRunClockTicker) {
        _clockTickNotifier.value++;
      } else {
        _freshnessTicker?.cancel();
        _freshnessTicker = null;
      }
    });
  }

  bool _sameFacilityList(List<Facility> a, List<Facility> b) {
    if (a.length != b.length) return false;
    for (var i = 0; i < a.length; i++) {
      if (!identical(a[i], b[i])) return false;
    }
    return true;
  }

  void _syncFacilityMemoization({bool force = false}) {
    final currentFacilities = _facilityStore.facilities;
    if (!force &&
        _hasMemoizedFacilities &&
        _sameFacilityList(_lastSourceFacilities, currentFacilities)) {
      return;
    }
    _hasMemoizedFacilities = true;
    _lastSourceFacilities = currentFacilities;
    _facilityNameById = Map<String, String>.unmodifiable({
      for (final f in currentFacilities) f.id: f.name.toLowerCase(),
    });
    _facilityDisplayNameById = Map<String, String>.unmodifiable({
      for (final f in currentFacilities) f.id: f.name,
    });
  }

  bool _sameAlertList(List<HazardAlert> a, List<HazardAlert> b) {
    if (a.length != b.length) return false;
    for (var i = 0; i < a.length; i++) {
      if (!identical(a[i], b[i])) return false;
    }
    return true;
  }

  void _syncAlertMemoization({bool force = false}) {
    final currentAlerts = _alertStore.activeAlerts;
    if (!force &&
        _hasMemoizedAlerts &&
        _sameAlertList(_lastSourceAlerts, currentAlerts)) {
      return;
    }
    _hasMemoizedAlerts = true;
    _lastSourceAlerts = currentAlerts;

    final sorted = sortAlertsByPriority(currentAlerts);
    final counts = <String, int>{};
    final sourceSet = <String>{};
    for (final a in sorted) {
      final sevKey = a.severity.trim().toLowerCase();
      counts[sevKey] = (counts[sevKey] ?? 0) + 1;
      final srcKey = a.sourceFeed.trim().toLowerCase();
      if (srcKey.isNotEmpty) {
        sourceSet.add(srcKey);
      }
    }
    final sources = sourceSet.toList()..sort();

    _sortedAlerts = List<HazardAlert>.unmodifiable(sorted);
    _severityCounts = Map<String, int>.unmodifiable(counts);
    _activeSources = List<String>.unmodifiable(sources);
    widget.onAlertsMemoized?.call();
  }

  @override
  void dispose() {
    _freshnessTicker?.cancel();
    _freshnessTicker = null;
    WidgetsBinding.instance.removeObserver(this);
    widget.isActiveTab?.removeListener(_onTabActiveChanged);
    _clockTickNotifier.dispose();
    _searchController.dispose();
    _alertStore.removeListener(_onAlertStoreChanged);
    if (_ownsAlertStore) {
      _alertStore.dispose();
    }
    _facilityStore.removeListener(_onFacilityStoreChanged);
    if (_ownsFacilityStore) {
      _facilityStore.dispose();
    }
    ApiService.catalogRevision.removeListener(_onCatalogUpdated);
    AuthService.instance.userNotifier.removeListener(_onAuthChanged);
    super.dispose();
  }

  void _onAlertStoreChanged() {
    if (!mounted) return;
    _syncAlertMemoization();
    setState(() {});
  }

  void _onFacilityStoreChanged() {
    if (!mounted) return;
    _syncFacilityMemoization();
    setState(() {});
  }

  void _onCatalogUpdated() {
    if (!mounted) return;
    unawaited(_loadAuthToken());
    if (_ownsAlertStore) {
      _alertStore.refresh();
    }
  }

  void _onAuthChanged() {
    if (mounted) {
      unawaited(_loadAuthToken());
    }
  }

  Future<void> _loadAuthToken() async {
    String token = '';
    try {
      token = await ApiService.getAuthToken();
    } catch (_) {}
    if (mounted && _hasToken != token.isNotEmpty) {
      setState(() => _hasToken = token.isNotEmpty);
    }
  }

  Future<void> _openLocationForm() async {
    final saved = await showLocationFormSheet(context: context);
    if (saved && mounted) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          backgroundColor: MissionControlTheme.safeGreen,
          content: Text(
            'Location added successfully.',
            style: TextStyle(color: AppThemeTokens.textWhite),
          ),
        ),
      );
      await _loadData();
    }
  }

  Future<void> _syncCatalogNow() async {
    if (_isSyncingCatalog) return;
    setState(() => _isSyncingCatalog = true);

    final synced = await ApiService.syncCatalog();
    if (synced) {
      try {
        await AlertProfileService.instance.syncFromServer();
        await PushService.instance.registerCurrentToken();
      } catch (_) {}
      await _loadData();
    }

    if (mounted) {
      setState(() => _isSyncingCatalog = false);
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          backgroundColor: synced
              ? MissionControlTheme.safeGreen
              : MissionControlTheme.alertRed,
          content: Text(
            synced
                ? 'Facility catalog synced successfully.'
                : 'Catalog sync failed. Check your server connection or sign in again.',
            style: const TextStyle(color: AppThemeTokens.textWhite),
          ),
        ),
      );
    }
  }

  void _openSettings() {
    if (widget.onOpenSettings != null) {
      widget.onOpenSettings!();
    } else {
      Navigator.push(
        context,
        MaterialPageRoute(builder: (_) => const SettingsScreen()),
      );
    }
  }

  Future<void> _loadData() async {
    if (_showHistoryTab) {
      await _loadNotificationHistory(reset: true);
      return;
    }
    unawaited(_loadAuthToken());
    await Future.wait([
      _facilityStore.refresh(),
      _alertStore.refresh(),
    ]);
  }

  Future<void> _loadNotificationHistory({bool reset = true}) async {
    if (reset) {
      setState(() {
        _historyLoading = true;
        _historyError = null;
        _historyAuthError = false;
      });
    } else {
      if (_historyLoadingMore ||
          !_historyHasMore ||
          _historyNextCursor == null) {
        return;
      }
      setState(() {
        _historyLoadingMore = true;
      });
    }

    final result = await ApiService.fetchNotificationHistory(
      status: _historyStatusFilter,
      channel: _historyChannelFilter,
      since: '7d',
      limit: 25,
      cursor: reset ? null : _historyNextCursor,
    );

    if (!mounted) return;
    setState(() {
      _historyLoading = false;
      _historyLoadingMore = false;
      if (result.isSuccess && result.page != null) {
        final page = result.page!;
        _historyError = null;
        _historyAuthError = false;
        _historyEntries =
            reset ? page.items : [..._historyEntries, ...page.items];
        _historyNextCursor = page.nextCursor;
        _historyHasMore = page.hasMore;
      } else {
        _historyError =
            result.errorMessage ?? 'Unable to load delivery history.';
        _historyAuthError = result.isAuthError;
      }
    });
  }

  void _selectAlertsViewMode(bool showHistory) {
    if (_showHistoryTab == showHistory) return;
    setState(() {
      _showHistoryTab = showHistory;
    });
    if (showHistory && _historyEntries.isEmpty && !_historyLoading) {
      _loadNotificationHistory(reset: true);
    }
  }

  String _formatHistoryTime(DateTime ts) {
    const months = [
      'Jan',
      'Feb',
      'Mar',
      'Apr',
      'May',
      'Jun',
      'Jul',
      'Aug',
      'Sep',
      'Oct',
      'Nov',
      'Dec'
    ];
    final mon = months[(ts.month - 1).clamp(0, 11)];
    final hh = ts.hour.toString().padLeft(2, '0');
    final mm = ts.minute.toString().padLeft(2, '0');
    return '$mon ${ts.day}, $hh:$mm';
  }

  Widget _buildSegmentedModeToggle() {
    return Container(
      key: const Key('alerts_view_mode_toggle'),
      margin: const EdgeInsets.symmetric(vertical: 10),
      padding: const EdgeInsets.all(2),
      decoration: BoxDecoration(
        color: MissionControlTheme.surfaceCard,
        borderRadius: BorderRadius.circular(AppThemeTokens.radiusLg),
        border: Border.all(color: MissionControlTheme.borderDark),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          InkWell(
            key: const Key('alerts_segment_active'),
            borderRadius: BorderRadius.circular(AppThemeTokens.radiusMd),
            onTap: () => _selectAlertsViewMode(false),
            child: Container(
              padding: const EdgeInsets.symmetric(vertical: 5, horizontal: 9),
              decoration: BoxDecoration(
                color: !_showHistoryTab
                    ? MissionControlTheme.accentBlue
                    : Colors.transparent,
                borderRadius: BorderRadius.circular(AppThemeTokens.radiusMd),
              ),
              child: Text(
                'Active',
                style: TextStyle(
                  fontSize: AppThemeTokens.fontSizeXs,
                  fontWeight: FontWeight.w700,
                  color: !_showHistoryTab
                      ? AppThemeTokens.textWhite
                      : MissionControlTheme.textMuted,
                ),
              ),
            ),
          ),
          InkWell(
            key: const Key('alerts_segment_history'),
            borderRadius: BorderRadius.circular(AppThemeTokens.radiusMd),
            onTap: () => _selectAlertsViewMode(true),
            child: Container(
              padding: const EdgeInsets.symmetric(vertical: 5, horizontal: 9),
              decoration: BoxDecoration(
                color: _showHistoryTab
                    ? MissionControlTheme.accentBlue
                    : Colors.transparent,
                borderRadius: BorderRadius.circular(AppThemeTokens.radiusMd),
              ),
              child: Text(
                'History',
                style: TextStyle(
                  fontSize: AppThemeTokens.fontSizeXs,
                  fontWeight: FontWeight.w700,
                  color: _showHistoryTab
                      ? AppThemeTokens.textWhite
                      : MissionControlTheme.textMuted,
                ),
              ),
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildHistoryBadge(String label, Color color) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 3),
      decoration: BoxDecoration(
        color: color.withValues(alpha: 0.14),
        borderRadius: BorderRadius.circular(AppThemeTokens.radiusSm),
        border: Border.all(color: color.withValues(alpha: 0.42)),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Container(
            width: 6,
            height: 6,
            decoration: BoxDecoration(color: color, shape: BoxShape.circle),
          ),
          const SizedBox(width: 5),
          Text(
            label,
            style: TextStyle(
              fontSize: AppThemeTokens.fontSizeXs,
              fontWeight: FontWeight.w600,
              color: color,
            ),
          ),
        ],
      ),
    );
  }

  Color _historyStatusColor(String status) {
    switch (status) {
      case 'sent':
        return MissionControlTheme.safeGreen;
      case 'failed':
      case 'partial':
        return MissionControlTheme.alertRed;
      case 'suppressed':
        return MissionControlTheme.alertAmber;
      default:
        return MissionControlTheme.textMuted;
    }
  }

  Widget _buildHistoryEntryCard(NotificationHistoryEntry entry) {
    final isExpanded =
        _expandedHistoryIds.contains(entry.id) || entry.hasFailure;
    final outcomeColor =
        _historyStatusColor(entry.isResolution ? 'resolved' : entry.status);

    return Card(
      key: Key('history_card_${entry.id}'),
      margin: const EdgeInsets.only(bottom: 10),
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        onTap: () {
          setState(() {
            if (_expandedHistoryIds.contains(entry.id)) {
              _expandedHistoryIds.remove(entry.id);
            } else {
              _expandedHistoryIds.add(entry.id);
            }
          });
        },
        child: Container(
          decoration: BoxDecoration(
            border: Border(left: BorderSide(color: outcomeColor, width: 3)),
          ),
          padding: const EdgeInsets.all(12),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          entry.event,
                          style: const TextStyle(
                            fontSize: 14,
                            fontWeight: FontWeight.w700,
                            color: MissionControlTheme.textMain,
                          ),
                        ),
                        const SizedBox(height: 2),
                        Text(
                          '${entry.locationSummary} · ${_formatHistoryTime(entry.timestamp)}',
                          maxLines: 2,
                          overflow: TextOverflow.ellipsis,
                          style: const TextStyle(
                            fontSize: 12,
                            color: MissionControlTheme.textMuted,
                          ),
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(width: 8),
                  _buildHistoryBadge(entry.outcomeLabel, outcomeColor),
                ],
              ),
              const SizedBox(height: 8),
              Wrap(
                spacing: 6,
                runSpacing: 6,
                children: entry.isResolution
                    ? [
                        _buildHistoryBadge(
                          entry.resolutionType == 'cancelled'
                              ? 'Cancelled Early'
                              : 'Expired',
                          MissionControlTheme.textMuted,
                        ),
                      ]
                    : entry.channels
                        .map((c) => _buildHistoryBadge(
                            c.badgeLabel, _historyStatusColor(c.status)))
                        .toList(),
              ),
              if (isExpanded &&
                  !entry.isResolution &&
                  entry.channels.isNotEmpty) ...[
                const SizedBox(height: 10),
                const Divider(color: MissionControlTheme.borderDark, height: 1),
                const SizedBox(height: 8),
                ...entry.channels.map((ch) {
                  final chColor = _historyStatusColor(ch.status);
                  final detail = ch.isFailed
                      ? (ch.error ?? 'Delivery failed')
                      : (ch.isSuppressed
                          ? (ch.reason ??
                              'Suppressed by active mobile alert profile')
                          : (ch.durationMs != null
                              ? 'Sent in ${ch.durationMs}ms'
                              : 'Sent'));
                  return Padding(
                    padding: const EdgeInsets.only(bottom: 4),
                    child: Row(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Padding(
                          padding: const EdgeInsets.only(top: 5),
                          child: Container(
                            width: 6,
                            height: 6,
                            decoration: BoxDecoration(
                                color: chColor, shape: BoxShape.circle),
                          ),
                        ),
                        const SizedBox(width: 8),
                        Expanded(
                          child: RichText(
                            text: TextSpan(
                              style: const TextStyle(
                                  fontSize: 12,
                                  color: MissionControlTheme.textMain),
                              children: [
                                TextSpan(
                                  text: '${ch.displayName}: ',
                                  style: const TextStyle(
                                      fontWeight: FontWeight.w600),
                                ),
                                TextSpan(
                                  text: detail,
                                  style: TextStyle(
                                    color: ch.isFailed
                                        ? MissionControlTheme.alertRed
                                        : (ch.isSuppressed
                                            ? MissionControlTheme.alertAmber
                                            : MissionControlTheme.textMuted),
                                  ),
                                ),
                              ],
                            ),
                          ),
                        ),
                      ],
                    ),
                  );
                }),
              ],
              if (isExpanded && entry.isResolution) ...[
                const SizedBox(height: 8),
                Text(
                  entry.resolutionType == 'cancelled'
                      ? 'Cancelled early by issuing agency at ${_formatHistoryTime(entry.timestamp)}'
                      : 'Expired at ${_formatHistoryTime(entry.timestamp)}',
                  style: const TextStyle(
                      fontSize: 12, color: MissionControlTheme.textDim),
                ),
              ],
            ],
          ),
        ),
      ),
    );
  }

  Widget _buildHistoryBody() {
    const statusFilters = <(String, String)>[
      ('all', 'All'),
      ('failed', 'Failed'),
      ('suppressed', 'Suppressed'),
      ('resolved', 'Resolved'),
      ('sent', 'All Sent'),
    ];
    const channelFilters = <(String, String)>[
      ('all', 'Any Channel'),
      ('push', 'Push'),
      ('email', 'Email'),
      ('telegram', 'Telegram'),
      ('signal', 'Signal'),
      ('whatsapp', 'WhatsApp'),
    ];

    return Column(
      children: [
        // Filter chips strip
        SizedBox(
          height: 44,
          child: ListView(
            key: const Key('history_filter_chips'),
            scrollDirection: Axis.horizontal,
            padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 4),
            children: [
              ...statusFilters.map((pair) {
                final selected = _historyStatusFilter == pair.$1;
                return Padding(
                  padding: const EdgeInsets.only(right: 6),
                  child: ChoiceChip(
                    key: Key('history_status_chip_${pair.$1}'),
                    label: Text(pair.$2),
                    selected: selected,
                    onSelected: (_) {
                      setState(() => _historyStatusFilter = pair.$1);
                      _loadNotificationHistory(reset: true);
                    },
                    showCheckmark: false,
                    selectedColor: MissionControlTheme.accentBlue,
                    backgroundColor: Colors.transparent,
                    shape: StadiumBorder(
                      side: BorderSide(
                        color: selected
                            ? MissionControlTheme.accentBlue
                            : MissionControlTheme.borderDark,
                      ),
                    ),
                    labelStyle: TextStyle(
                      fontSize: AppThemeTokens.fontSizeXs,
                      fontWeight: FontWeight.w600,
                      color: selected
                          ? AppThemeTokens.textWhite
                          : MissionControlTheme.textMuted,
                    ),
                  ),
                );
              }),
              const Padding(
                padding: EdgeInsets.symmetric(horizontal: 4, vertical: 8),
                child: VerticalDivider(
                    color: MissionControlTheme.borderDark, width: 1),
              ),
              ...channelFilters.map((pair) {
                final selected = _historyChannelFilter == pair.$1;
                return Padding(
                  padding: const EdgeInsets.only(right: 6),
                  child: ChoiceChip(
                    key: Key('history_channel_chip_${pair.$1}'),
                    label: Text(pair.$2),
                    selected: selected,
                    onSelected: (_) {
                      setState(() => _historyChannelFilter = pair.$1);
                      _loadNotificationHistory(reset: true);
                    },
                    showCheckmark: false,
                    selectedColor: MissionControlTheme.accentBlue,
                    backgroundColor: Colors.transparent,
                    shape: StadiumBorder(
                      side: BorderSide(
                        color: selected
                            ? MissionControlTheme.accentBlue
                            : MissionControlTheme.borderDark,
                      ),
                    ),
                    labelStyle: TextStyle(
                      fontSize: AppThemeTokens.fontSizeXs,
                      fontWeight: FontWeight.w600,
                      color: selected
                          ? AppThemeTokens.textWhite
                          : MissionControlTheme.textMuted,
                    ),
                  ),
                );
              }),
            ],
          ),
        ),
        Expanded(
          child: _historyLoading && _historyEntries.isEmpty
              ? const Center(child: CircularProgressIndicator())
              : _historyError != null && _historyEntries.isEmpty
                  ? Center(
                      child: Padding(
                        padding: const EdgeInsets.all(24),
                        child: Column(
                          mainAxisAlignment: MainAxisAlignment.center,
                          children: [
                            Icon(
                              _historyAuthError
                                  ? Icons.lock_outline
                                  : Icons.cloud_off,
                              size: 44,
                              color: _historyAuthError
                                  ? MissionControlTheme.alertRed
                                  : MissionControlTheme.alertAmber,
                            ),
                            const SizedBox(height: 12),
                            Text(
                              _historyError!,
                              textAlign: TextAlign.center,
                              style: const TextStyle(
                                  color: MissionControlTheme.textMuted,
                                  fontSize: 13),
                            ),
                            const SizedBox(height: 14),
                            ElevatedButton.icon(
                              onPressed: () =>
                                  _loadNotificationHistory(reset: true),
                              icon: const Icon(Icons.refresh, size: 18),
                              label: const Text('Retry'),
                            ),
                          ],
                        ),
                      ),
                    )
                  : _historyEntries.isEmpty
                      ? const Center(
                          child: Padding(
                            padding: EdgeInsets.all(24),
                            child: Column(
                              mainAxisAlignment: MainAxisAlignment.center,
                              children: [
                                Icon(Icons.history,
                                    size: 42,
                                    color: MissionControlTheme.textDim),
                                SizedBox(height: 10),
                                Text(
                                  'No delivery history found',
                                  style: TextStyle(
                                      fontSize: 15,
                                      fontWeight: FontWeight.bold),
                                ),
                                SizedBox(height: 4),
                                Text(
                                  'Past 7 days of dispatches and resolved alerts will appear here.',
                                  textAlign: TextAlign.center,
                                  style: TextStyle(
                                      fontSize: 12,
                                      color: MissionControlTheme.textMuted),
                                ),
                              ],
                            ),
                          ),
                        )
                      : RefreshIndicator(
                          onRefresh: () =>
                              _loadNotificationHistory(reset: true),
                          child: ListView.builder(
                            padding: const EdgeInsets.fromLTRB(12, 6, 12, 20),
                            itemCount: _historyEntries.length +
                                (_historyHasMore ? 1 : 0),
                            itemBuilder: (context, index) {
                              if (index >= _historyEntries.length) {
                                return Padding(
                                  padding:
                                      const EdgeInsets.symmetric(vertical: 8),
                                  child: Center(
                                    child: OutlinedButton(
                                      onPressed: _historyLoadingMore
                                          ? null
                                          : () => _loadNotificationHistory(
                                              reset: false),
                                      child: Text(_historyLoadingMore
                                          ? 'Loading...'
                                          : 'Load More'),
                                    ),
                                  ),
                                );
                              }
                              return _buildHistoryEntryCard(
                                  _historyEntries[index]);
                            },
                          ),
                        ),
        ),
      ],
    );
  }

  String _formatRelativeAge(DateTime timestamp) {
    final diff = _alertStore.now.difference(timestamp);
    if (diff.isNegative || diff.inSeconds < 5) {
      return 'just now';
    }
    if (diff.inSeconds < 60) {
      return '${diff.inSeconds}s ago';
    }
    if (diff.inMinutes < 60) {
      return '${diff.inMinutes}m ago';
    }
    final hours = diff.inHours;
    final mins = diff.inMinutes % 60;
    if (hours < 24) {
      return mins > 0 ? '${hours}h ${mins}m ago' : '${hours}h ago';
    }
    return '${diff.inDays}d ago';
  }

  Widget _buildFreshnessStrip() {
    final lastSynced = _alertStore.lastSyncedAt;
    final bool isSyncing = _isRefreshing;

    return Container(
      key: const Key('live_freshness_strip'),
      width: double.infinity,
      padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
      decoration: const BoxDecoration(
        color: MissionControlTheme.surfaceCard,
        border: Border(
          bottom: BorderSide(color: MissionControlTheme.borderDark),
        ),
      ),
      child: Row(
        children: [
          if (isSyncing)
            const SizedBox(
              width: 14,
              height: 14,
              child: CircularProgressIndicator(
                strokeWidth: 2,
                color: MissionControlTheme.accentBlue,
              ),
            )
          else
            const Icon(
              Icons.check_circle,
              size: 16,
              color: MissionControlTheme.accentBlue,
            ),
          const SizedBox(width: 8),
          Expanded(
            child: ValueListenableBuilder<int>(
              valueListenable: _clockTickNotifier,
              builder: (context, _, __) {
                final String statusText;
                if (isSyncing) {
                  statusText = 'Syncing live feeds...';
                } else if (lastSynced != null) {
                  statusText =
                      'Live sync · Updated ${_formatRelativeAge(lastSynced)}';
                } else {
                  statusText = 'Live sync · Ready';
                }
                return Text(
                  statusText,
                  style: const TextStyle(
                    fontSize: 12,
                    fontWeight: FontWeight.w600,
                    color: MissionControlTheme.textMain,
                  ),
                  overflow: TextOverflow.ellipsis,
                );
              },
            ),
          ),
          const SizedBox(width: 8),
          const Text(
            'Auto 60s',
            style: TextStyle(
              fontSize: AppThemeTokens.fontSizeXs,
              fontWeight: FontWeight.w700,
              color: MissionControlTheme.textMuted,
              letterSpacing: 0.4,
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildSyncFailedView(AlertFetchResult result) {
    final bool isAuth = result.isAuthError;
    final Color iconColor =
        isAuth ? MissionControlTheme.alertRed : MissionControlTheme.alertAmber;
    return Center(
      child: Padding(
        padding: const EdgeInsets.all(24),
        child: Column(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            Icon(
              isAuth ? Icons.lock_outline : Icons.cloud_off,
              size: 48,
              color: iconColor,
            ),
            const SizedBox(height: 12),
            Text(
              isAuth ? "Authentication Failed" : "Sync Failed",
              style: const TextStyle(fontSize: 18, fontWeight: FontWeight.bold),
            ),
            const SizedBox(height: 6),
            Text(
              result.errorMessage ?? "Unable to reach alert server.",
              textAlign: TextAlign.center,
              style: const TextStyle(
                  color: MissionControlTheme.textMuted, fontSize: 13),
            ),
            const SizedBox(height: 16),
            Wrap(
              spacing: 10,
              runSpacing: 8,
              alignment: WrapAlignment.center,
              children: [
                ElevatedButton.icon(
                  onPressed: _loadData,
                  icon: const Icon(Icons.refresh, size: 18),
                  label: const Text("Retry"),
                ),
                if (isAuth)
                  OutlinedButton.icon(
                    onPressed: _openSettings,
                    icon: const Icon(Icons.settings, size: 18),
                    label: const Text("Settings"),
                  ),
              ],
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildRecentResolutionsSection() {
    if (_recentResolutions.isEmpty) return const SizedBox.shrink();

    final facilityMap = _facilityDisplayNameById;

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        const Padding(
          padding: EdgeInsets.symmetric(vertical: 6),
          child: Divider(color: MissionControlTheme.borderDark, height: 1),
        ),
        const SizedBox(height: 6),
        Container(
          key: const Key('recent_resolutions_card'),
          decoration: BoxDecoration(
            color: MissionControlTheme.surfaceDark,
            borderRadius: BorderRadius.circular(AppThemeTokens.radiusXl),
            border: Border.all(color: MissionControlTheme.borderDark),
          ),
          clipBehavior: Clip.antiAlias,
          child: Column(
            children: [
              InkWell(
                key: const Key('recent_resolutions_toggle'),
                onTap: () => setState(
                    () => _resolutionsExpanded = !_resolutionsExpanded),
                child: Padding(
                  padding: const EdgeInsets.all(14),
                  child: Row(
                    children: [
                      const Icon(
                        Icons.check_circle_outline,
                        size: 18,
                        color: AppThemeTokens.accentCyan,
                      ),
                      const SizedBox(width: 8),
                      Expanded(
                        child: Text(
                          'Recent All-Clear Resolutions (${_recentResolutions.length})',
                          style: const TextStyle(
                            fontSize: 13.5,
                            fontWeight: FontWeight.w600,
                            color: AppThemeTokens.accentCyan,
                          ),
                        ),
                      ),
                      Icon(
                        _resolutionsExpanded
                            ? Icons.expand_less
                            : Icons.expand_more,
                        color: MissionControlTheme.textMuted,
                      ),
                    ],
                  ),
                ),
              ),
              if (_resolutionsExpanded) ...[
                const Divider(color: MissionControlTheme.borderDark, height: 1),
                ..._recentResolutions.map((r) {
                  final facNames = r.affectedFacilityIds
                      .map((id) => facilityMap[id] ?? id)
                      .where((s) => s.trim().isNotEmpty)
                      .toList();
                  final scopeText = r.isBasinWide
                      ? 'All Facilities (Basin-Wide)'
                      : (facNames.isNotEmpty
                          ? (facNames.length > 2
                              ? '${facNames.take(2).join(', ')} +${facNames.length - 2} more'
                              : facNames.join(', '))
                          : (r.areaDesc ?? 'Monitored Facilities'));
                  final endedText = 'Ended ${formatTimeWithZone(r.resolvedAt)}';
                  final badgeLabel = r.isCancelled
                      ? 'Cancelled Early by Issuing Agency'
                      : 'Scheduled Expiration';
                  final badgeColor = r.isCancelled
                      ? AppThemeTokens.accentCyan
                      : MissionControlTheme.textMuted;

                  return Container(
                    margin: const EdgeInsets.fromLTRB(12, 8, 12, 8),
                    decoration: BoxDecoration(
                      color: MissionControlTheme.surfaceCardStitch,
                      borderRadius:
                          BorderRadius.circular(AppThemeTokens.radiusLg),
                      border:
                          Border.all(color: MissionControlTheme.borderHairline),
                    ),
                    child: ClipRRect(
                      borderRadius:
                          BorderRadius.circular(AppThemeTokens.radiusLg),
                      child: Container(
                        padding: const EdgeInsets.all(12),
                        decoration: BoxDecoration(
                          border: Border(
                            left: BorderSide(
                              color: r.isCancelled
                                  ? AppThemeTokens.accentCyan
                                  : MissionControlTheme.safeGreen,
                              width: 3,
                            ),
                          ),
                        ),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              r.event,
                              style: const TextStyle(
                                fontSize: 13.5,
                                fontWeight: FontWeight.w600,
                                color: MissionControlTheme.textPrimary,
                              ),
                            ),
                            const SizedBox(height: 6),
                            Container(
                              padding: const EdgeInsets.symmetric(
                                  horizontal: 8, vertical: 3),
                              decoration: BoxDecoration(
                                color: badgeColor.withValues(alpha: 0.14),
                                borderRadius: BorderRadius.circular(
                                    AppThemeTokens.radiusMd),
                                border: Border.all(
                                    color: badgeColor.withValues(alpha: 0.4)),
                              ),
                              child: Text(
                                badgeLabel,
                                style: TextStyle(
                                  fontSize: AppThemeTokens.fontSizeXs,
                                  fontWeight: FontWeight.w600,
                                  color: badgeColor,
                                ),
                              ),
                            ),
                            const SizedBox(height: 8),
                            Row(
                              mainAxisAlignment: MainAxisAlignment.spaceBetween,
                              children: [
                                Expanded(
                                  child: Text(
                                    scopeText,
                                    maxLines: 1,
                                    overflow: TextOverflow.ellipsis,
                                    style: const TextStyle(
                                      fontSize: 12,
                                      color: MissionControlTheme.textSecondary,
                                    ),
                                  ),
                                ),
                                const SizedBox(width: 8),
                                Text(
                                  endedText,
                                  style: MissionControlTheme.monoStyle(
                                    fontSize: AppThemeTokens.fontSizeXs,
                                    color: MissionControlTheme.textSecondary,
                                  ),
                                ),
                              ],
                            ),
                          ],
                        ),
                      ),
                    ),
                  );
                }),
              ],
            ],
          ),
        ),
      ],
    );
  }

  Widget _buildRecentlyExpiredSection() {
    if (_recentlyExpired.isEmpty) return const SizedBox.shrink();

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        const Padding(
          padding: EdgeInsets.symmetric(vertical: 6),
          child: Divider(color: MissionControlTheme.borderDark, height: 1),
        ),
        const SizedBox(height: 6),
        Container(
          key: const Key('recently_expired_card'),
          decoration: BoxDecoration(
            color: MissionControlTheme.surfaceDark,
            borderRadius: BorderRadius.circular(AppThemeTokens.radiusXl),
            border: Border.all(color: MissionControlTheme.borderDark),
          ),
          clipBehavior: Clip.antiAlias,
          child: Column(
            children: [
              InkWell(
                key: const Key('recently_expired_toggle'),
                onTap: () =>
                    setState(() => _expiredExpanded = !_expiredExpanded),
                child: Padding(
                  padding: const EdgeInsets.all(14),
                  child: Row(
                    children: [
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              'Recently Expired (${_recentlyExpired.length})',
                              style: const TextStyle(
                                fontSize: 14,
                                fontWeight: FontWeight.w600,
                                color: MissionControlTheme.textMuted,
                              ),
                            ),
                            const SizedBox(height: 2),
                            const Text(
                              'Hidden from active count · Tap to review',
                              style: TextStyle(
                                fontSize: 12,
                                color: MissionControlTheme.textDim,
                              ),
                            ),
                          ],
                        ),
                      ),
                      Icon(
                        _expiredExpanded
                            ? Icons.expand_less
                            : Icons.expand_more,
                        color: MissionControlTheme.textMuted,
                      ),
                    ],
                  ),
                ),
              ),
              if (_expiredExpanded) ...[
                const Divider(color: MissionControlTheme.borderDark, height: 1),
                ..._recentlyExpired.map(
                  (a) => InkWell(
                    onTap: () {
                      openAlertDetail(
                        context: context,
                        alert: a,
                        facilities: _facilities,
                        onViewAlertOnMap: widget.onViewAlertOnMap,
                        onViewFacilityOnMap: widget.onViewFacilityOnMap,
                      );
                    },
                    child: Padding(
                      padding: const EdgeInsets.symmetric(
                          horizontal: 14, vertical: 10),
                      child: Row(
                        children: [
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(
                                  a.event,
                                  style: const TextStyle(
                                    fontSize: 13,
                                    fontWeight: FontWeight.w600,
                                    color: MissionControlTheme.textMuted,
                                  ),
                                ),
                                const SizedBox(height: 2),
                                ValueListenableBuilder<int>(
                                  valueListenable: _clockTickNotifier,
                                  builder: (context, _, __) => Text(
                                    '${a.sourceFeed.toUpperCase()}: ${a.areaDesc ?? a.headline ?? 'Advisory'} · Expired ${_formatRelativeAge(a.expires)}',
                                    maxLines: 1,
                                    overflow: TextOverflow.ellipsis,
                                    style: const TextStyle(
                                      fontSize: 12,
                                      color: MissionControlTheme.textDim,
                                    ),
                                  ),
                                ),
                              ],
                            ),
                          ),
                          const SizedBox(width: 8),
                          Container(
                            padding: const EdgeInsets.symmetric(
                                horizontal: 6, vertical: 2),
                            decoration: BoxDecoration(
                              color: MissionControlTheme.bgDark,
                              borderRadius: BorderRadius.circular(
                                  AppThemeTokens.radiusSm),
                              border: Border.all(
                                  color: MissionControlTheme.borderDark),
                            ),
                            child: const Text(
                              'EXPIRED',
                              style: TextStyle(
                                fontSize: AppThemeTokens.fontSizeXs,
                                fontWeight: FontWeight.bold,
                                color: MissionControlTheme.textDim,
                              ),
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),
                ),
              ],
            ],
          ),
        ),
      ],
    );
  }

  void _clearFilters() {
    _searchController.clear();
    setState(() {
      _searchQuery = '';
      _selectedSeverity = null;
      _selectedSource = null;
    });
  }

  Widget _buildFilterChip({
    required Key chipKey,
    required String label,
    required bool selected,
    required Color accentColor,
    required VoidCallback onTap,
  }) {
    return Padding(
      padding: const EdgeInsets.only(right: 8),
      child: ChoiceChip(
        key: chipKey,
        label: Text(label),
        selected: selected,
        onSelected: (_) => onTap(),
        showCheckmark: false,
        selectedColor: accentColor,
        backgroundColor: Colors.transparent,
        shape: StadiumBorder(
          side: BorderSide(
            color: selected ? accentColor : accentColor.withValues(alpha: 0.7),
          ),
        ),
        labelStyle: TextStyle(
          fontSize: 12,
          fontWeight: FontWeight.w600,
          color: selected ? AppThemeTokens.textWhite : accentColor,
        ),
        padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
      ),
    );
  }

  Widget _wrapRefreshableCentered(Widget child) {
    return RefreshIndicator(
      onRefresh: _loadData,
      child: LayoutBuilder(
        builder: (context, constraints) => SingleChildScrollView(
          physics: const AlwaysScrollableScrollPhysics(),
          child: ConstrainedBox(
            constraints: BoxConstraints(minHeight: constraints.maxHeight),
            child: child,
          ),
        ),
      ),
    );
  }

  Widget _buildAlertsList() {
    widget.onAlertsListBuilt?.call();
    final sortedAlerts = _sortedAlerts;
    final severityCounts = _severityCounts;

    final severityOrder = ['extreme', 'severe', 'moderate', 'minor', 'unknown'];
    final activeSeverities = severityOrder
        .where(
            (sev) => (severityCounts[sev] ?? 0) > 0 || _selectedSeverity == sev)
        .toList();
    final activeSources =
        (_selectedSource != null && !_activeSources.contains(_selectedSource))
            ? [..._activeSources, _selectedSource!]
            : _activeSources;

    final query = _searchQuery.trim().toLowerCase();
    final filteredAlerts = sortedAlerts.where((a) {
      if (_selectedSeverity != null &&
          a.severity.trim().toLowerCase() != _selectedSeverity) {
        return false;
      }
      if (_selectedSource != null &&
          a.sourceFeed.trim().toLowerCase() != _selectedSource) {
        return false;
      }
      if (query.isEmpty) return true;

      final matchesFacility = a.affectedFacilityIds.any(
        (id) => (_facilityNameById[id] ?? '').contains(query),
      );
      return a.event.toLowerCase().contains(query) ||
          (a.headline?.toLowerCase().contains(query) ?? false) ||
          (a.areaDesc?.toLowerCase().contains(query) ?? false) ||
          a.sourceFeed.toLowerCase().contains(query) ||
          a.severity.toLowerCase().contains(query) ||
          matchesFacility;
    }).toList();

    final isAllSelected = _selectedSeverity == null && _selectedSource == null;

    return Column(
      children: [
        // Search Bar
        Padding(
          padding: const EdgeInsets.fromLTRB(12, 12, 12, 8),
          child: TextField(
            key: const Key('alerts_search_field'),
            controller: _searchController,
            onChanged: (val) => setState(() => _searchQuery = val),
            decoration: InputDecoration(
              hintText: 'Search hazards, areas, or feeds...',
              hintStyle: const TextStyle(
                  color: MissionControlTheme.textDim, fontSize: 13),
              prefixIcon: const Icon(Icons.search,
                  color: MissionControlTheme.textDim, size: 20),
              suffixIcon: _searchQuery.isNotEmpty
                  ? IconButton(
                      icon: const Icon(Icons.close,
                          size: 18, color: MissionControlTheme.textMuted),
                      onPressed: () {
                        _searchController.clear();
                        setState(() => _searchQuery = '');
                      },
                    )
                  : null,
              filled: true,
              fillColor: MissionControlTheme.surfaceDark,
              contentPadding:
                  const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
              border: OutlineInputBorder(
                borderRadius: BorderRadius.circular(AppThemeTokens.radiusLg),
                borderSide:
                    const BorderSide(color: MissionControlTheme.borderDark),
              ),
              enabledBorder: OutlineInputBorder(
                borderRadius: BorderRadius.circular(AppThemeTokens.radiusLg),
                borderSide:
                    const BorderSide(color: MissionControlTheme.borderDark),
              ),
              focusedBorder: OutlineInputBorder(
                borderRadius: BorderRadius.circular(AppThemeTokens.radiusLg),
                borderSide:
                    const BorderSide(color: MissionControlTheme.accentBlue),
              ),
            ),
          ),
        ),

        // Horizontal Severity & Source Feed Filter Chips
        SizedBox(
          height: 40,
          child: ListView(
            key: const Key('alerts_filter_chips'),
            scrollDirection: Axis.horizontal,
            padding: const EdgeInsets.symmetric(horizontal: 12),
            children: [
              Padding(
                padding: const EdgeInsets.only(right: 8),
                child: ChoiceChip(
                  key: const Key('alert_chip_all'),
                  label: const Text('All'),
                  selected: isAllSelected,
                  onSelected: (_) => setState(() {
                    _selectedSeverity = null;
                    _selectedSource = null;
                  }),
                  showCheckmark: false,
                  selectedColor: MissionControlTheme.accentBlue,
                  backgroundColor: Colors.transparent,
                  shape: StadiumBorder(
                    side: BorderSide(
                      color: isAllSelected
                          ? MissionControlTheme.accentBlue
                          : MissionControlTheme.borderDark,
                    ),
                  ),
                  labelStyle: TextStyle(
                    fontSize: 12,
                    fontWeight: FontWeight.w600,
                    color: isAllSelected
                        ? AppThemeTokens.textWhite
                        : MissionControlTheme.textMuted,
                  ),
                ),
              ),
              ...activeSeverities.map((sev) {
                final count = severityCounts[sev] ?? 0;
                final isSelected = _selectedSeverity == sev;
                return _buildFilterChip(
                  chipKey: Key('alert_chip_severity_$sev'),
                  label: '${severityLabel(sev)} ($count)',
                  selected: isSelected,
                  accentColor: severityColor(sev),
                  onTap: () => setState(() {
                    _selectedSeverity = isSelected ? null : sev;
                  }),
                );
              }),
              ...activeSources.map((src) {
                final isSelected = _selectedSource == src;
                return Padding(
                  padding: const EdgeInsets.only(right: 8),
                  child: ChoiceChip(
                    key: Key('alert_chip_source_$src'),
                    label: Text(src.toUpperCase()),
                    selected: isSelected,
                    onSelected: (_) => setState(() {
                      _selectedSource = isSelected ? null : src;
                    }),
                    showCheckmark: false,
                    selectedColor: MissionControlTheme.accentBlue,
                    backgroundColor: Colors.transparent,
                    shape: StadiumBorder(
                      side: BorderSide(
                        color: isSelected
                            ? MissionControlTheme.accentBlue
                            : MissionControlTheme.borderDark,
                      ),
                    ),
                    labelStyle: TextStyle(
                      fontSize: 12,
                      fontWeight: FontWeight.w600,
                      color: isSelected
                          ? AppThemeTokens.textWhite
                          : MissionControlTheme.textMuted,
                    ),
                  ),
                );
              }),
            ],
          ),
        ),
        const SizedBox(height: 6),

        // Filtered Alert Cards or Empty Match State
        Expanded(
          child: filteredAlerts.isEmpty
              ? _wrapRefreshableCentered(
                  Center(
                    child: Padding(
                      padding: const EdgeInsets.all(24),
                      child: Column(
                        mainAxisAlignment: MainAxisAlignment.center,
                        children: [
                          const Icon(
                            Icons.notifications_off_outlined,
                            size: 36,
                            color: MissionControlTheme.textDim,
                          ),
                          const SizedBox(height: 10),
                          const Text(
                            'No matching hazards',
                            style: TextStyle(
                                fontSize: 15, fontWeight: FontWeight.bold),
                          ),
                          const SizedBox(height: 4),
                          const Text(
                            'Try adjusting your search or filter selection.',
                            textAlign: TextAlign.center,
                            style: TextStyle(
                                fontSize: 12,
                                color: MissionControlTheme.textMuted),
                          ),
                          const SizedBox(height: 12),
                          TextButton(
                            onPressed: _clearFilters,
                            child: const Text('Clear Filters'),
                          ),
                        ],
                      ),
                    ),
                  ),
                )
              : RefreshIndicator(
                  onRefresh: _loadData,
                  child: ListView.builder(
                    physics: const AlwaysScrollableScrollPhysics(),
                    padding: const EdgeInsets.fromLTRB(12, 4, 12, 16),
                    itemCount: filteredAlerts.length +
                        (_recentResolutions.isNotEmpty ? 1 : 0) +
                        (_recentlyExpired.isNotEmpty ? 1 : 0),
                    itemBuilder: (context, index) {
                      if (index >= filteredAlerts.length) {
                        final extraIdx = index - filteredAlerts.length;
                        if (_recentResolutions.isNotEmpty && extraIdx == 0) {
                          return _buildRecentResolutionsSection();
                        }
                        return _buildRecentlyExpiredSection();
                      }
                      final a = filteredAlerts[index];
                      return StitchConsolidatedAlertCard(
                        alert: a,
                        facilities: _facilities,
                        facilityDisplayNameById: _facilityDisplayNameById,
                        clockTickListenable: _clockTickNotifier,
                        nowProvider: () => _alertStore.now,
                        onTap: () {
                          openAlertDetail(
                            context: context,
                            alert: a,
                            facilities: _facilities,
                            onViewAlertOnMap: widget.onViewAlertOnMap,
                            onViewFacilityOnMap: widget.onViewFacilityOnMap,
                          );
                        },
                      );
                    },
                  ),
                ),
        ),
      ],
    );
  }

  Widget _buildSetupRequiredEmptyState(MonitoringReadiness readiness) {
    final bool isUnauthenticated =
        readiness == MonitoringReadiness.unauthenticatedEmpty;
    final content = Padding(
      padding: const EdgeInsets.symmetric(horizontal: 28, vertical: 24),
      child: Column(
        mainAxisAlignment: MainAxisAlignment.center,
        children: [
          Container(
            width: 60,
            height: 60,
            decoration: BoxDecoration(
              color: MissionControlTheme.alertAmber.withValues(alpha: 0.14),
              borderRadius: BorderRadius.circular(AppThemeTokens.radiusXl),
              border: Border.all(
                color: MissionControlTheme.alertAmber.withValues(alpha: 0.45),
              ),
            ),
            child: const Icon(
              Icons.pause_circle_outline,
              size: 32,
              color: MissionControlTheme.alertAmber,
            ),
          ),
          const SizedBox(height: 16),
          const Text(
            'Monitoring Paused',
            textAlign: TextAlign.center,
            style: TextStyle(fontSize: 18, fontWeight: FontWeight.bold),
          ),
          const SizedBox(height: 6),
          Text(
            isUnauthenticated
                ? 'Sign in with Google or sync your catalog to activate live weather, seismic, and fire alerts.'
                : 'Add a facility or sync your catalog to activate live weather, seismic, and fire alerts.',
            textAlign: TextAlign.center,
            style: const TextStyle(
              color: MissionControlTheme.textMuted,
              fontSize: 13,
            ),
          ),
          const SizedBox(height: 20),
          if (isUnauthenticated) ...[
            ElevatedButton.icon(
              key: const Key('alerts_setup_sign_in_button'),
              style: ElevatedButton.styleFrom(
                backgroundColor: AppThemeTokens.textWhite,
                foregroundColor: AppThemeTokens.bgDark,
                padding:
                    const EdgeInsets.symmetric(horizontal: 20, vertical: 12),
              ),
              icon: const Icon(Icons.login, size: 18),
              label: const Text('Sign In with Google'),
              onPressed: () => AuthService.instance.signInWithGoogle(),
            ),
            const SizedBox(height: 10),
            OutlinedButton.icon(
              key: const Key('alerts_setup_sync_catalog_button'),
              icon: _isSyncingCatalog
                  ? const SizedBox(
                      width: 16,
                      height: 16,
                      child: CircularProgressIndicator(strokeWidth: 2),
                    )
                  : const Icon(Icons.sync, size: 18),
              label: Text(
                _isSyncingCatalog ? 'Syncing Catalog...' : 'Sync Catalog Now',
              ),
              onPressed: _isSyncingCatalog ? null : _syncCatalogNow,
            ),
          ] else
            Wrap(
              spacing: 12,
              runSpacing: 10,
              alignment: WrapAlignment.center,
              children: [
                ElevatedButton.icon(
                  key: const Key('alerts_setup_add_location_button'),
                  style: ElevatedButton.styleFrom(
                    backgroundColor: MissionControlTheme.accentBlue,
                    foregroundColor: AppThemeTokens.textWhite,
                    padding: const EdgeInsets.symmetric(
                        horizontal: 20, vertical: 12),
                  ),
                  icon: const Icon(Icons.add_location_alt_outlined, size: 18),
                  label: const Text('Add Location'),
                  onPressed: _openLocationForm,
                ),
                OutlinedButton.icon(
                  key: const Key('alerts_setup_sync_catalog_button'),
                  style: OutlinedButton.styleFrom(
                    foregroundColor: MissionControlTheme.textMain,
                    side:
                        const BorderSide(color: MissionControlTheme.borderDark),
                    padding: const EdgeInsets.symmetric(
                        horizontal: 18, vertical: 12),
                  ),
                  icon: _isSyncingCatalog
                      ? const SizedBox(
                          width: 16,
                          height: 16,
                          child: CircularProgressIndicator(strokeWidth: 2),
                        )
                      : const Icon(Icons.sync, size: 18),
                  label: Text(
                    _isSyncingCatalog
                        ? 'Syncing Catalog...'
                        : 'Sync Catalog Now',
                  ),
                  onPressed: _isSyncingCatalog ? null : _syncCatalogNow,
                ),
              ],
            ),
        ],
      ),
    );

    if (_recentlyExpired.isEmpty && _recentResolutions.isEmpty) {
      return _wrapRefreshableCentered(Center(child: content));
    }

    return RefreshIndicator(
      onRefresh: _loadData,
      child: ListView(
        physics: const AlwaysScrollableScrollPhysics(),
        padding: const EdgeInsets.all(16),
        children: [
          const SizedBox(height: 16),
          content,
          if (_recentResolutions.isNotEmpty) ...[
            const SizedBox(height: 24),
            _buildRecentResolutionsSection(),
          ],
          if (_recentlyExpired.isNotEmpty) ...[
            const SizedBox(height: 24),
            _buildRecentlyExpiredSection(),
          ],
        ],
      ),
    );
  }

  Widget _buildBody() {
    final readiness = _readiness;
    final result = _fetchResult;

    switch (readiness) {
      case MonitoringReadiness.loading:
        return const Center(child: CircularProgressIndicator());

      case MonitoringReadiness.authRequired:
      case MonitoringReadiness.degraded:
        if (result == null || result.isUnavailable) {
          return _wrapRefreshableCentered(
            _buildSyncFailedView(
              result ??
                  const AlertFetchResult(
                    alerts: [],
                    source: AlertDataSource.unavailable,
                    failureCategory: AlertFetchFailureKind.network,
                    errorMessage: 'Unable to sync alerts from the server.',
                  ),
            ),
          );
        }

        if (result.isCachedFallback) {
          return Column(
            children: [
              AlertSyncStatusBanner(
                result: result,
                onRetry: _loadData,
                onOpenSettings: _openSettings,
              ),
              Expanded(
                child: _alerts.isEmpty
                    ? RefreshIndicator(
                        onRefresh: _loadData,
                        child: ListView(
                          physics: const AlwaysScrollableScrollPhysics(),
                          padding: const EdgeInsets.all(24),
                          children: [
                            const SizedBox(height: 48),
                            const Icon(Icons.history,
                                size: 44,
                                color: MissionControlTheme.alertAmber),
                            const SizedBox(height: 12),
                            const Text(
                              "No Cached Active Alerts",
                              textAlign: TextAlign.center,
                              style: TextStyle(
                                  fontSize: 16, fontWeight: FontWeight.bold),
                            ),
                            const SizedBox(height: 4),
                            Text(
                              result.formattedLastSyncedAt != null
                                  ? "Last verified: ${result.formattedLastSyncedAt}. Live status is currently unverified."
                                  : "Live status is currently unverified.",
                              textAlign: TextAlign.center,
                              style: const TextStyle(
                                  color: MissionControlTheme.textDim,
                                  fontSize: 13),
                            ),
                            if (_recentResolutions.isNotEmpty) ...[
                              const SizedBox(height: 24),
                              _buildRecentResolutionsSection(),
                            ],
                            if (_recentlyExpired.isNotEmpty) ...[
                              const SizedBox(height: 24),
                              _buildRecentlyExpiredSection(),
                            ],
                          ],
                        ),
                      )
                    : _buildAlertsList(),
              ),
            ],
          );
        }

        // Live sync succeeded, but one or more upstream feeds are degraded
        final affectedSummary =
            result.feedStatus?.affectedSummary ?? 'monitored feeds';
        final lastVerified = result.formattedLastSyncedAt;
        return Column(
          children: [
            AlertSyncStatusBanner(
              result: result,
              onRetry: _loadData,
              onOpenSettings: _openSettings,
            ),
            _buildFreshnessStrip(),
            Expanded(
              child: _alerts.isEmpty
                  ? _wrapRefreshableCentered(
                      Center(
                        child: Padding(
                          padding: const EdgeInsets.all(24),
                          child: Column(
                            mainAxisAlignment: MainAxisAlignment.center,
                            children: [
                              Container(
                                width: 60,
                                height: 60,
                                decoration: BoxDecoration(
                                  color: MissionControlTheme.alertAmber
                                      .withValues(alpha: 0.14),
                                  borderRadius: BorderRadius.circular(
                                      AppThemeTokens.radiusXl),
                                  border: Border.all(
                                    color: MissionControlTheme.alertAmber
                                        .withValues(alpha: 0.45),
                                  ),
                                ),
                                child: const Icon(
                                  Icons.gpp_maybe_outlined,
                                  size: 32,
                                  color: MissionControlTheme.alertAmber,
                                ),
                              ),
                              const SizedBox(height: 16),
                              const Text(
                                "Status Unverified",
                                style: TextStyle(
                                    fontSize: 18, fontWeight: FontWeight.bold),
                              ),
                              const SizedBox(height: 6),
                              Text(
                                "No active alerts reported by healthy feeds. Coverage for $affectedSummary is currently degraded.${lastVerified != null ? ' Last verified: $lastVerified.' : ''}",
                                textAlign: TextAlign.center,
                                style: const TextStyle(
                                    color: MissionControlTheme.textMuted,
                                    fontSize: 13),
                              ),
                            ],
                          ),
                        ),
                      ),
                    )
                  : _buildAlertsList(),
            ),
          ],
        );

      case MonitoringReadiness.noFacilities:
      case MonitoringReadiness.unauthenticatedEmpty:
        return Column(
          children: [
            _buildFreshnessStrip(),
            Expanded(child: _buildSetupRequiredEmptyState(readiness)),
          ],
        );

      case MonitoringReadiness.activeHazards:
        return Column(
          children: [
            _buildFreshnessStrip(),
            Expanded(child: _buildAlertsList()),
          ],
        );

      case MonitoringReadiness.allClear:
        return Column(
          children: [
            _buildFreshnessStrip(),
            Expanded(
              child: (_recentlyExpired.isEmpty && _recentResolutions.isEmpty)
                  ? _wrapRefreshableCentered(
                      const Center(
                        child: Column(
                          mainAxisAlignment: MainAxisAlignment.center,
                          children: [
                            Icon(Icons.check_circle_outline,
                                size: 48, color: MissionControlTheme.safeGreen),
                            SizedBox(height: 12),
                            Text("All Clear",
                                style: TextStyle(
                                    fontSize: 18, fontWeight: FontWeight.bold)),
                            SizedBox(height: 4),
                            Text(
                              "No active weather, seismic, or fire alerts.",
                              style: TextStyle(
                                  color: MissionControlTheme.textDim,
                                  fontSize: 13),
                            ),
                          ],
                        ),
                      ),
                    )
                  : RefreshIndicator(
                      onRefresh: _loadData,
                      child: ListView(
                        physics: const AlwaysScrollableScrollPhysics(),
                        padding: const EdgeInsets.all(16),
                        children: [
                          const SizedBox(height: 36),
                          const Icon(Icons.check_circle_outline,
                              size: 48, color: MissionControlTheme.safeGreen),
                          const SizedBox(height: 12),
                          const Text(
                            "All Clear",
                            textAlign: TextAlign.center,
                            style: TextStyle(
                                fontSize: 18, fontWeight: FontWeight.bold),
                          ),
                          const SizedBox(height: 4),
                          const Text(
                            "No active weather, seismic, or fire alerts.",
                            textAlign: TextAlign.center,
                            style: TextStyle(
                                color: MissionControlTheme.textDim,
                                fontSize: 13),
                          ),
                          if (_recentResolutions.isNotEmpty) ...[
                            const SizedBox(height: 24),
                            _buildRecentResolutionsSection(),
                          ],
                          if (_recentlyExpired.isNotEmpty) ...[
                            const SizedBox(height: 24),
                            _buildRecentlyExpiredSection(),
                          ],
                        ],
                      ),
                    ),
            ),
          ],
        );
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: Row(
          children: [
            Icon(
              _showHistoryTab ? Icons.history : Icons.crisis_alert,
              size: 20,
              color: _showHistoryTab
                  ? MissionControlTheme.accentBlue
                  : MissionControlTheme.alertRed,
            ),
            const SizedBox(width: 8),
            Flexible(
              child: Text(
                _showHistoryTab
                    ? "DELIVERY HISTORY"
                    : "ACTIVE HAZARDS (${_alerts.length})",
                overflow: TextOverflow.ellipsis,
              ),
            ),
          ],
        ),
        actions: [
          _buildSegmentedModeToggle(),
          IconButton(
            icon: const Icon(Icons.refresh, size: 20),
            tooltip: _showHistoryTab
                ? "Refresh Delivery History"
                : "Refresh Active Hazards",
            onPressed: _loadData,
          ),
        ],
      ),
      body: _showHistoryTab ? _buildHistoryBody() : _buildBody(),
    );
  }
}
