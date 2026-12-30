// client/lib/screens/map_screen.dart
// Interactive Command Map displaying enterprise facilities, hazard polygons, and siren silence controls.

import 'dart:async';
import 'dart:math' as math;

import 'package:flutter/foundation.dart';
// ignore: deprecated_member_use
import 'package:flutter/material.dart';
import 'package:flutter/scheduler.dart';
import 'package:flutter_map/flutter_map.dart';
import 'package:latlong2/latlong.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../models/facility.dart';
import '../models/alert.dart';
import '../models/monitoring_readiness.dart';
import '../design_tokens.g.dart';
import '../theme.dart';
import '../services/alert_profile_service.dart';
import '../services/alert_store.dart';
import '../services/auth_service.dart';
import '../services/facility_store.dart';
import '../services/api_service.dart';
import '../services/notification_service.dart';
import '../services/push_service.dart';
import '../utils/alert_navigation.dart';
import '../utils/facility_clusters.dart';
import '../utils/tile_error_tracker.dart';
import '../utils/triage_helpers.dart';
import '../widgets/facility_detail_sheet.dart';
import '../widgets/location_form_sheet.dart';
import '../widgets/monitoring_setup_sheet.dart';
import 'settings_screen.dart';

enum MapBasemap {
  darkCanvas('Dark Canvas'),
  street('Street'),
  satelliteTopo('Satellite/Topo');

  final String label;
  const MapBasemap(this.label);
}

class MapScreen extends StatefulWidget {
  final VoidCallback? onOpenSettings;
  final MapController? mapController;
  final TileProvider? tileProvider;
  final AlertStore? alertStore;
  final FacilityStore? facilityStore;
  final bool isActive;
  final ValueListenable<MapFocusRequest?>? focusRequestListenable;
  final void Function(HazardAlert alert, List<Facility> facilities)?
      onViewAlertOnMap;
  final void Function(Facility facility)? onViewFacilityOnMap;
  @visibleForTesting
  final DateTime Function()? tileErrorClock;

  const MapScreen({
    super.key,
    this.onOpenSettings,
    this.mapController,
    this.tileProvider,
    this.alertStore,
    this.facilityStore,
    this.isActive = true,
    this.focusRequestListenable,
    this.onViewAlertOnMap,
    this.onViewFacilityOnMap,
    this.tileErrorClock,
  });

  static MapBasemap defaultBasemapForBrightness(Brightness brightness) {
    return brightness == Brightness.light
        ? MapBasemap.street
        : MapBasemap.darkCanvas;
  }

  @override
  State<MapScreen> createState() => _MapScreenState();
}

class _MapScreenState extends State<MapScreen> {
  static const double _minZoom = 3.0;
  static const double _maxZoom = 18.0;
  static const int _darkCanvasMaxNativeZoom = 16;
  static const int _defaultMaxNativeZoom = 18;
  static const Duration _viewportCullThrottle = Duration(milliseconds: 100);
  static const double _viewportCullMarginFraction = 0.20;

  late final MapController _mapController;
  late final AlertStore _alertStore;
  late final bool _ownsAlertStore;
  late final FacilityStore _facilityStore;
  late final bool _ownsFacilityStore;
  final GlobalKey _statusBarKey = GlobalKey();

  bool _mapReady = false;
  bool _hasFramedFacilities = false;
  bool _userMovedCamera = false;
  bool _pendingFrame = false;
  MapFocusRequest? _pendingFocusRequest;
  int? _lastHandledFocusRequestId;

  // Memoized derived alert & polygon caches
  int _cachedAlertRevision = -1;
  Set<String> _cachedAffectedFacilityIds = const {};
  Map<String, List<HazardAlert>> _cachedAlertsByFacility = const {};
  List<({HazardAlert alert, List<AlertPolygonData> polygons})>
      _cachedParsedPolygons = const [];
  List<({HazardAlert alert, LatLng point})> _cachedParsedPoints = const [];

  int _cachedPolygonLayerRevision = -1;
  bool _cachedPolygonShowExtreme = true;
  bool _cachedPolygonShowSevere = true;
  bool _cachedPolygonShowModerateOther = true;
  String? _cachedPolygonSelectedAlertId;
  List<Polygon> _cachedPolygons = const [];

  // Viewport culling & pan throttling state
  LatLngBounds? _bufferedCullBounds;
  LatLngBounds? _pendingViewportBounds;
  Timer? _cullThrottleTimer;

  @visibleForTesting
  int debugPolygonParseCount = 0;

  @visibleForTesting
  int debugAlertIndexBuildCount = 0;

  // Camera & overlay responsive state
  double _mapRotation = 0.0;
  double _statusBarHeight = 0.0;
  bool _statusBarExpandedInLandscape = false;
  bool? _setupSheetCollapsedOverride;
  bool _isModalSheetOpen = false;
  bool _hasToken = false;
  bool _isSyncingCatalog = false;

  // Location grouping. Kept until the zoom step or the locations change.
  double _clusterZoom = 7.0;
  List<FacilityCluster> _cachedClusters = const [];
  ({
    double zoom,
    String? selectedId,
    List<Facility> facilities
  })? _cachedClusterInputs;

  // Selection highlight state
  String? _selectedFacilityId;
  String? _selectedAlertId;

  // Map layers & filters state
  MapBasemap _selectedBasemap = MapBasemap.darkCanvas;
  bool _showExtremeAlerts = true;
  bool _showSevereAlerts = true;
  bool _showModerateOtherAlerts = true;
  bool _threatenedFacilitiesOnly = false;
  bool _basemapTileError = false;
  int _tileReloadGeneration = 0;
  bool _basemapPinnedByUser = false;
  Brightness? _lastThemeBrightness;
  late final TileErrorTracker _tileErrorTracker;
  Expando<DateTime> _observedCleanTileLoads =
      Expando<DateTime>('observedCleanTileLoads');

  // Map choices saved on this phone only. An empty list means the defaults.
  static const String _prefMapChoicesKey = 'map_choices_v1';
  bool _mapChoicesTouched = false;

  Future<void> _restoreMapChoices() async {
    try {
      final prefs = await SharedPreferences.getInstance();
      final saved = prefs.getStringList(_prefMapChoicesKey);
      // A choice made while loading is newer than the saved one.
      if (saved == null || !mounted || _mapChoicesTouched) return;
      setState(() {
        for (final basemap in MapBasemap.values) {
          if (saved.contains('basemap:${basemap.name}')) {
            _basemapPinnedByUser = true;
            _selectedBasemap = basemap;
          }
        }
        _showExtremeAlerts = !saved.contains('hide:extreme');
        _showSevereAlerts = !saved.contains('hide:severe');
        _showModerateOtherAlerts = !saved.contains('hide:moderateOther');
        _threatenedFacilitiesOnly = saved.contains('threatenedOnly');
      });
    } catch (_) {}
  }

  Future<void> _saveMapChoices() async {
    _mapChoicesTouched = true;
    final choices = [
      if (_basemapPinnedByUser) 'basemap:${_selectedBasemap.name}',
      if (!_showExtremeAlerts) 'hide:extreme',
      if (!_showSevereAlerts) 'hide:severe',
      if (!_showModerateOtherAlerts) 'hide:moderateOther',
      if (_threatenedFacilitiesOnly) 'threatenedOnly',
    ];
    try {
      final prefs = await SharedPreferences.getInstance();
      await prefs.setStringList(_prefMapChoicesKey, choices);
    } catch (_) {}
  }

  static MapBasemap defaultBasemapForBrightness(Brightness brightness) {
    return brightness == Brightness.light
        ? MapBasemap.street
        : MapBasemap.darkCanvas;
  }

  AlertFetchResult? get _fetchResult => _alertStore.fetchResult;
  List<HazardAlert> get _alerts => _alertStore.activeAlerts;
  List<Facility> get _facilities => _facilityStore.facilities;
  bool get _isAuthenticated =>
      AuthService.instance.currentUser != null || _hasToken;
  MonitoringReadiness get _readiness =>
      MonitoringReadinessResolver.resolveFromStores(
        facilityStore: _facilityStore,
        alertStore: _alertStore,
        isAuthenticated: _isAuthenticated,
      );
  bool get _isFullyHealthy =>
      _readiness == MonitoringReadiness.allClear ||
      _readiness == MonitoringReadiness.activeHazards;

  bool get _isRotated {
    final normalized = (_mapRotation % 360).abs();
    return normalized > 0.5 && (360 - normalized) > 0.5;
  }

  bool get _hasActiveFilters =>
      !_showExtremeAlerts ||
      !_showSevereAlerts ||
      !_showModerateOtherAlerts ||
      _threatenedFacilitiesOnly ||
      _selectedBasemap !=
          defaultBasemapForBrightness(_lastThemeBrightness ?? Brightness.dark);

  @override
  void initState() {
    super.initState();
    unawaited(_restoreMapChoices());
    _tileErrorTracker = TileErrorTracker(
      now: () => (widget.tileErrorClock ?? DateTime.now)(),
    );
    _mapController = widget.mapController ?? MapController();
    _ownsAlertStore = widget.alertStore == null;
    _alertStore = widget.alertStore ?? AlertStore();
    _alertStore.addListener(_onAlertStoreChanged);
    _ownsFacilityStore = widget.facilityStore == null;
    _facilityStore = widget.facilityStore ?? FacilityStore();
    _facilityStore.addListener(_onFacilityStoreChanged);
    ApiService.catalogRevision.addListener(_onCatalogUpdated);
    AuthService.instance.userNotifier.addListener(_onAuthChanged);
    unawaited(_loadAuthToken());
    widget.focusRequestListenable?.addListener(_onFocusRequestChanged);
    if (widget.focusRequestListenable?.value != null) {
      _pendingFocusRequest = widget.focusRequestListenable!.value;
    }
    if (_ownsFacilityStore) {
      _facilityStore.refresh();
    } else if (_facilities.isNotEmpty &&
        !_hasFramedFacilities &&
        !_userMovedCamera) {
      _frameFacilities(_facilities);
    }
    if (_ownsAlertStore) {
      _alertStore.refresh();
    }
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    final brightness = Theme.of(context).brightness;
    if (_lastThemeBrightness != brightness) {
      _lastThemeBrightness = brightness;
      if (!_basemapPinnedByUser) {
        _applyBasemapChange(defaultBasemapForBrightness(brightness));
      }
    }
  }

  @override
  void didUpdateWidget(covariant MapScreen oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.focusRequestListenable != widget.focusRequestListenable) {
      oldWidget.focusRequestListenable?.removeListener(_onFocusRequestChanged);
      widget.focusRequestListenable?.addListener(_onFocusRequestChanged);
      _onFocusRequestChanged();
    }
    if (!oldWidget.isActive && widget.isActive) {
      if (_facilities.isNotEmpty &&
          !_hasFramedFacilities &&
          !_userMovedCamera) {
        _frameFacilities(_facilities);
      }
    }
  }

  @override
  void dispose() {
    _cullThrottleTimer?.cancel();
    _cullThrottleTimer = null;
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
    widget.focusRequestListenable?.removeListener(_onFocusRequestChanged);
    super.dispose();
  }

  void _onAlertStoreChanged() {
    if (!mounted) return;
    if (!widget.isActive) return;
    setState(() {});
  }

  void _ensureAlertDerivedCache() {
    final currentRevision = _alertStore.dataRevision;
    if (currentRevision == _cachedAlertRevision) return;

    final alerts = _alerts;
    _cachedAffectedFacilityIds = extractAffectedFacilityIds(alerts);
    _cachedAlertsByFacility = indexAlertsByFacility(alerts);
    final parsed = <({HazardAlert alert, List<AlertPolygonData> polygons})>[];
    final parsedPoints = <({HazardAlert alert, LatLng point})>[];
    for (final alert in alerts) {
      final alertPolygons = extractPolygonsForAlert(alert);
      if (alertPolygons.isNotEmpty) {
        parsed.add((alert: alert, polygons: alertPolygons));
      }
      final alertPoint = extractPointForAlert(alert);
      if (alertPoint != null) {
        parsedPoints.add((alert: alert, point: alertPoint));
      }
    }
    parsed.sort(
      (a, b) => severityRank(b.alert.severity)
          .compareTo(severityRank(a.alert.severity)),
    );
    parsedPoints.sort(
      (a, b) => severityRank(b.alert.severity)
          .compareTo(severityRank(a.alert.severity)),
    );
    _cachedParsedPolygons = parsed;
    _cachedParsedPoints = parsedPoints;
    _cachedAlertRevision = currentRevision;
    debugPolygonParseCount++;
    debugAlertIndexBuildCount++;
  }

  bool _boundsDifferSignificantly(LatLngBounds? a, LatLngBounds b) {
    if (a == null) return true;
    const eps = 1e-5;
    return (a.south - b.south).abs() > eps ||
        (a.north - b.north).abs() > eps ||
        (a.west - b.west).abs() > eps ||
        (a.east - b.east).abs() > eps;
  }

  void _applyBufferedCullBounds(LatLngBounds viewportBounds,
      {bool triggerSetState = true}) {
    _cullThrottleTimer?.cancel();
    _cullThrottleTimer = null;
    _pendingViewportBounds = null;
    final expanded = expandBoundsByMargin(
      viewportBounds,
      marginFraction: _viewportCullMarginFraction,
    );
    if (!_boundsDifferSignificantly(_bufferedCullBounds, expanded)) return;
    if (!triggerSetState || !mounted) {
      _bufferedCullBounds = expanded;
      return;
    }
    if (SchedulerBinding.instance.schedulerPhase ==
        SchedulerPhase.persistentCallbacks) {
      _bufferedCullBounds = expanded;
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (mounted) setState(() {});
      });
    } else {
      setState(() => _bufferedCullBounds = expanded);
    }
  }

  /// Regroups locations when the zoom passes a quarter step.
  void _updateClusterZoom(double? zoom) {
    if (zoom == null) return;
    final next = facilityClusterZoom(zoom);
    if (next == _clusterZoom) return;
    _clusterZoom = next;
    if (!mounted) return;
    if (SchedulerBinding.instance.schedulerPhase ==
        SchedulerPhase.persistentCallbacks) {
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (mounted) setState(() {});
      });
    } else {
      setState(() {});
    }
  }

  void _scheduleThrottledCullUpdate(LatLngBounds viewportBounds) {
    _pendingViewportBounds = viewportBounds;
    if (_cullThrottleTimer != null && _cullThrottleTimer!.isActive) {
      return;
    }
    _cullThrottleTimer = Timer(_viewportCullThrottle, () {
      _cullThrottleTimer = null;
      final pending = _pendingViewportBounds;
      _pendingViewportBounds = null;
      if (pending == null || !mounted) return;
      final expanded = expandBoundsByMargin(
        pending,
        marginFraction: _viewportCullMarginFraction,
      );
      if (_boundsDifferSignificantly(_bufferedCullBounds, expanded)) {
        setState(() => _bufferedCullBounds = expanded);
      }
    });
  }

  void _onFacilityStoreChanged() {
    if (!mounted) return;
    if (!widget.isActive) return;
    setState(() {});
    if (_facilities.isNotEmpty && !_hasFramedFacilities && !_userMovedCamera) {
      _frameFacilities(_facilities);
    }
  }

  void _onFocusRequestChanged() {
    final request = widget.focusRequestListenable?.value;
    if (request == null || request.id == _lastHandledFocusRequestId) return;
    _applyFocusRequest(request);
  }

  void _scheduleStatusBarMeasurement() {
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!mounted) return;
      final renderObj = _statusBarKey.currentContext?.findRenderObject();
      if (renderObj is RenderBox && renderObj.hasSize) {
        final nextHeight = renderObj.size.height;
        if ((nextHeight - _statusBarHeight).abs() > 1.0) {
          setState(() => _statusBarHeight = nextHeight);
        }
      }
    });
  }

  EdgeInsets _computeCameraFitPadding() {
    final mediaPadding =
        mounted ? MediaQuery.paddingOf(context) : EdgeInsets.zero;
    final viewportSize =
        mounted ? MediaQuery.sizeOf(context) : const Size(800, 600);
    final renderObj = _statusBarKey.currentContext?.findRenderObject();
    final measuredStatusBar = (renderObj is RenderBox && renderObj.hasSize)
        ? renderObj.size.height
        : _statusBarHeight;
    final bool isCompactLandscape =
        viewportSize.width > viewportSize.height && viewportSize.height < 500;
    final double fallbackBarHeight = isCompactLandscape ? 36.0 : 52.0;
    final double statusBarClearance =
        measuredStatusBar > 0 ? measuredStatusBar : fallbackBarHeight;

    double top = mediaPadding.top + 12.0 + statusBarClearance + 24.0;
    double bottom = mediaPadding.bottom + 56.0;
    double left = mediaPadding.left + 36.0;
    double right = mediaPadding.right + 76.0;

    // Guard against over-constraining CameraFit.bounds on very short/narrow viewports
    final maxVertical = viewportSize.height * 0.65;
    if (top + bottom > maxVertical && maxVertical > 0) {
      final scale = maxVertical / (top + bottom);
      top *= scale;
      bottom *= scale;
    }
    final maxHorizontal = viewportSize.width * 0.5;
    if (left + right > maxHorizontal && maxHorizontal > 0) {
      final scale = maxHorizontal / (left + right);
      left *= scale;
      right *= scale;
    }

    return EdgeInsets.fromLTRB(left, top, right, bottom);
  }

  void _applyFocusRequest(MapFocusRequest request) {
    if (!_mapReady) {
      _pendingFocusRequest = request;
      return;
    }

    _lastHandledFocusRequestId = request.id;
    _pendingFocusRequest = null;
    _hasFramedFacilities = true;

    final nextSelectedFacilityId = request.facility?.id;
    final nextSelectedAlertId =
        request.facility == null ? request.alert?.id : null;

    if (mounted) {
      setState(() {
        _userMovedCamera = true;
        _selectedFacilityId = nextSelectedFacilityId;
        _selectedAlertId = nextSelectedAlertId;
      });
    } else {
      _userMovedCamera = true;
      _selectedFacilityId = nextSelectedFacilityId;
      _selectedAlertId = nextSelectedAlertId;
    }

    try {
      if (request.facility != null) {
        final f = request.facility!;
        _mapController.move(LatLng(f.lat, f.lon), 11.5);
        return;
      }

      if (request.alert != null) {
        final bounds = computeAlertBounds(
          request.alert!,
          request.facilities.isNotEmpty ? request.facilities : _facilities,
        );
        if (bounds == null) return;

        final hasSpread = (bounds.north - bounds.south).abs() > 0.0001 ||
            (bounds.east - bounds.west).abs() > 0.0001;
        if (!hasSpread) {
          _mapController.move(bounds.center, 11.0);
        } else {
          _mapController.fitCamera(
            CameraFit.bounds(
              bounds: bounds,
              padding: _computeCameraFitPadding(),
              maxZoom: 12.0,
            ),
          );
        }
      }
    } catch (_) {
      // Ignore if map controller is detached during disposal
    }
  }

  void _resetRotation() {
    if (!_mapReady) return;
    try {
      _mapController.rotate(0);
    } catch (_) {}
    if (mounted && _mapRotation != 0.0) {
      setState(() => _mapRotation = 0.0);
    } else {
      _mapRotation = 0.0;
    }
  }

  void _zoomBy(double delta) {
    if (!_mapReady) return;
    try {
      final currentZoom = _mapController.camera.zoom;
      final targetZoom = (currentZoom + delta).clamp(_minZoom, _maxZoom);
      if ((targetZoom - currentZoom).abs() < 0.001) return;
      _mapController.move(_mapController.camera.center, targetZoom);
      if (mounted && !_userMovedCamera) {
        setState(() => _userMovedCamera = true);
      } else {
        _userMovedCamera = true;
      }
    } catch (_) {
      // Ignore if map controller is detached during disposal
    }
  }

  void _recenterCamera() {
    if (_facilities.isEmpty) return;
    setState(() {
      _userMovedCamera = false;
      _mapRotation = 0.0;
      _selectedFacilityId = null;
      _selectedAlertId = null;
    });
    try {
      if (_mapReady) {
        _mapController.rotate(0);
      }
    } catch (_) {}
    _frameFacilities(_facilities);
  }

  void _onCatalogUpdated() {
    if (!mounted) return;
    unawaited(_loadAuthToken());
    // Preserve framing & manual camera state once facilities have been framed or the user moved the map.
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

  Future<void> _openLocationFormFromSetupSheet() async {
    final palette = context.palette;
    if (_isModalSheetOpen) return;
    setState(() => _isModalSheetOpen = true);
    bool saved = false;
    try {
      saved = await showLocationFormSheet(context: context);
    } finally {
      if (mounted) {
        setState(() => _isModalSheetOpen = false);
      }
    }
    if (saved && mounted) {
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          backgroundColor: palette.safeGreen,
          content: Text(
            'Location added successfully.',
            style: TextStyle(color: palette.onAccent),
          ),
        ),
      );
      await _loadData();
    }
  }

  Future<void> _syncCatalogFromSetupSheet() async {
    final palette = context.palette;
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
          backgroundColor: synced ? palette.safeGreen : palette.alertRed,
          content: Text(
            synced
                ? 'Facility catalog synced successfully.'
                : 'Catalog sync failed. Check your server connection or sign in again.',
            style: TextStyle(color: palette.onAccent),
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

  void _resetTileErrorTracking() {
    _tileErrorTracker.reset();
    _observedCleanTileLoads = Expando<DateTime>('observedCleanTileLoads');
  }

  void _applyBasemapChange(MapBasemap nextBasemap) {
    if (_selectedBasemap == nextBasemap) return;
    _selectedBasemap = nextBasemap;
    _resetTileErrorTracking();
    _basemapTileError = false;
    _tileReloadGeneration++;
  }

  void _syncBasemapTileErrorState() {
    final desired = _tileErrorTracker.isDegraded;
    if (!mounted || _basemapTileError == desired) return;
    if (SchedulerBinding.instance.schedulerPhase ==
        SchedulerPhase.persistentCallbacks) {
      WidgetsBinding.instance.addPostFrameCallback((_) {
        final latest = _tileErrorTracker.isDegraded;
        if (mounted && _basemapTileError != latest) {
          setState(() => _basemapTileError = latest);
        }
      });
    } else {
      setState(() => _basemapTileError = desired);
    }
  }

  Future<void> _loadData() async {
    _resetTileErrorTracking();
    if (_basemapTileError && mounted) {
      setState(() {
        _basemapTileError = false;
        _tileReloadGeneration++;
      });
    }
    unawaited(_loadAuthToken());
    await Future.wait([
      _facilityStore.refresh(),
      _alertStore.refresh(),
    ]);
  }

  void _onTileLoadError(
    int generation,
    TileImage tile,
    Object error,
    StackTrace? stackTrace,
  ) {
    if (!mounted || generation != _tileReloadGeneration) return;
    _tileErrorTracker.recordError();
    _syncBasemapTileErrorState();
  }

  Widget _buildObservedTile(
    int generation,
    BuildContext context,
    Widget tileWidget,
    TileImage tile,
  ) {
    final loadFinishedAt = tile.loadFinishedAt;
    if (generation == _tileReloadGeneration &&
        !tile.loadError &&
        loadFinishedAt != null &&
        tile.imageInfo != null &&
        _observedCleanTileLoads[tile] != loadFinishedAt) {
      _observedCleanTileLoads[tile] = loadFinishedAt;
      if (_tileErrorTracker.recordCleanLoad()) {
        _syncBasemapTileErrorState();
      }
    }
    return tileWidget;
  }

  void _retryBasemapTiles() {
    if (!mounted) return;
    _resetTileErrorTracking();
    setState(() {
      _basemapTileError = false;
      _tileReloadGeneration++;
    });
  }

  void _frameFacilities(List<Facility> facilities) {
    if (facilities.isEmpty) return;
    if (!_mapReady) {
      _pendingFrame = true;
      return;
    }

    _hasFramedFacilities = true;
    _pendingFrame = false;

    try {
      _mapController.rotate(0);
      if (mounted && _mapRotation != 0.0) {
        setState(() => _mapRotation = 0.0);
      } else {
        _mapRotation = 0.0;
      }

      if (facilities.length == 1) {
        _mapController.move(
            LatLng(facilities.first.lat, facilities.first.lon), 10.0);
        return;
      }

      final points = facilities.map((f) => LatLng(f.lat, f.lon)).toList();
      final bounds = LatLngBounds.fromPoints(points);
      final hasSpread = (bounds.north - bounds.south).abs() > 0.0001 ||
          (bounds.east - bounds.west).abs() > 0.0001;

      if (!hasSpread) {
        _mapController.move(points.first, 10.0);
      } else {
        _mapController.fitCamera(
          CameraFit.bounds(
            bounds: bounds,
            padding: _computeCameraFitPadding(),
            maxZoom: 12.0,
          ),
        );
      }
    } catch (_) {
      // Ignore if map controller is detached during disposal
    }
  }

  bool _matchesAlertFilter(HazardAlert alert) {
    switch (alert.severity.trim().toLowerCase()) {
      case 'extreme':
        return _showExtremeAlerts;
      case 'severe':
        return _showSevereAlerts;
      default:
        return _showModerateOtherAlerts;
    }
  }

  List<HazardAlert> get _visibleAlerts =>
      _alerts.where(_matchesAlertFilter).toList();

  List<TileLayer> _buildTileLayers() {
    final generation = _tileReloadGeneration;
    void onError(TileImage tile, Object error, StackTrace? stackTrace) =>
        _onTileLoadError(generation, tile, error, stackTrace);
    Widget onBuildTile(
            BuildContext context, Widget tileWidget, TileImage tile) =>
        _buildObservedTile(generation, context, tileWidget, tile);

    switch (_selectedBasemap) {
      case MapBasemap.darkCanvas:
        return [
          TileLayer(
            key: ValueKey('tile_dark_base_$generation'),
            urlTemplate:
                'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}',
            userAgentPackageName: 'com.stripedlens.farwarn',
            maxNativeZoom: _darkCanvasMaxNativeZoom,
            tileProvider: widget.tileProvider,
            tileBuilder: onBuildTile,
            errorTileCallback: onError,
          ),
          TileLayer(
            key: ValueKey('tile_dark_ref_$generation'),
            urlTemplate:
                'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Reference/MapServer/tile/{z}/{y}/{x}',
            userAgentPackageName: 'com.stripedlens.farwarn',
            maxNativeZoom: _darkCanvasMaxNativeZoom,
            tileProvider: widget.tileProvider,
            tileBuilder: onBuildTile,
            errorTileCallback: onError,
          ),
        ];
      case MapBasemap.street:
        return [
          TileLayer(
            key: ValueKey('tile_street_$generation'),
            urlTemplate:
                'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}',
            userAgentPackageName: 'com.stripedlens.farwarn',
            maxNativeZoom: _defaultMaxNativeZoom,
            tileProvider: widget.tileProvider,
            tileBuilder: onBuildTile,
            errorTileCallback: onError,
          ),
        ];
      case MapBasemap.satelliteTopo:
        return [
          TileLayer(
            key: ValueKey('tile_sat_base_$generation'),
            urlTemplate:
                'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
            userAgentPackageName: 'com.stripedlens.farwarn',
            maxNativeZoom: _defaultMaxNativeZoom,
            tileProvider: widget.tileProvider,
            tileBuilder: onBuildTile,
            errorTileCallback: onError,
          ),
          TileLayer(
            key: ValueKey('tile_sat_ref_$generation'),
            urlTemplate:
                'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}',
            userAgentPackageName: 'com.stripedlens.farwarn',
            maxNativeZoom: _defaultMaxNativeZoom,
            tileProvider: widget.tileProvider,
            tileBuilder: onBuildTile,
            errorTileCallback: onError,
          ),
        ];
    }
  }

  List<Polygon> _buildPolygons() {
    _ensureAlertDerivedCache();
    if (_cachedPolygonLayerRevision == _cachedAlertRevision &&
        _cachedPolygonShowExtreme == _showExtremeAlerts &&
        _cachedPolygonShowSevere == _showSevereAlerts &&
        _cachedPolygonShowModerateOther == _showModerateOtherAlerts &&
        _cachedPolygonSelectedAlertId == _selectedAlertId) {
      return _cachedPolygons;
    }

    final polygons = <Polygon>[];
    for (final entry in _cachedParsedPolygons) {
      final alert = entry.alert;
      if (!_matchesAlertFilter(alert)) continue;

      final isSelected =
          _selectedAlertId != null && alert.id == _selectedAlertId;
      final Color color = severityColor(alert.severity);

      for (final poly in entry.polygons) {
        polygons.add(
          Polygon(
            points: poly.outerRing,
            holePointsList: poly.holes.isNotEmpty ? poly.holes : null,
            color: color.withValues(alpha: isSelected ? 0.34 : 0.22),
            borderColor: color,
            borderStrokeWidth: isSelected ? 4.0 : 2.0,
          ),
        );
      }
    }

    _cachedPolygonLayerRevision = _cachedAlertRevision;
    _cachedPolygonShowExtreme = _showExtremeAlerts;
    _cachedPolygonShowSevere = _showSevereAlerts;
    _cachedPolygonShowModerateOther = _showModerateOtherAlerts;
    _cachedPolygonSelectedAlertId = _selectedAlertId;
    _cachedPolygons = polygons;
    return _cachedPolygons;
  }

  List<Marker> _buildPointHazardMarkers(LatLngBounds? cullBounds) {
    final palette = context.palette;
    final markers = <Marker>[];
    for (final entry in _cachedParsedPoints) {
      final alert = entry.alert;
      if (!_matchesAlertFilter(alert)) continue;
      if (cullBounds != null &&
          !isPointInBufferedBounds(
              entry.point.latitude, entry.point.longitude, cullBounds)) {
        continue;
      }

      final isSelected =
          _selectedAlertId != null && alert.id == _selectedAlertId;
      final Color color = severityColor(alert.severity);

      markers.add(
        Marker(
          point: entry.point,
          width: 44.0,
          height: 44.0,
          child: GestureDetector(
            key: Key('point_hazard_marker_${alert.id}'),
            behavior: HitTestBehavior.opaque,
            onTap: () => _handlePointHazardTap(alert, entry.point),
            child: Center(
              child: Container(
                width: isSelected ? 36 : 32,
                height: isSelected ? 36 : 32,
                decoration: BoxDecoration(
                  color: color,
                  shape: BoxShape.circle,
                  border: Border.all(
                    color: isSelected ? palette.accentBlue : palette.onAccent,
                    width: isSelected ? 2.5 : 2,
                  ),
                  boxShadow: [
                    BoxShadow(
                      color: color.withValues(alpha: 0.5),
                      blurRadius: 6,
                      spreadRadius: 1,
                    ),
                  ],
                ),
                child: Icon(
                  pointHazardIcon(alert),
                  size: 16,
                  color: palette.onAccent,
                ),
              ),
            ),
          ),
        ),
      );
    }
    return markers;
  }

  /// The selected location stays out of groups, so it can always be seen.
  List<FacilityCluster> _clustersFor(List<Facility> facilities) {
    final old = _cachedClusterInputs;
    if (old != null &&
        old.zoom == _clusterZoom &&
        old.selectedId == _selectedFacilityId &&
        listEquals(old.facilities, facilities)) {
      return _cachedClusters;
    }
    _cachedClusterInputs = (
      zoom: _clusterZoom,
      selectedId: _selectedFacilityId,
      facilities: facilities,
    );
    return _cachedClusters = [
      ...clusterFacilities(
          facilities.where((f) => f.id != _selectedFacilityId), _clusterZoom),
      for (final f in facilities)
        if (f.id == _selectedFacilityId)
          FacilityCluster([f], LatLng(f.lat, f.lon)),
    ];
  }

  /// Zooms in until the group separates, or lists it when it never would.
  void _openCluster(FacilityCluster cluster) {
    if (clusterFacilities(cluster.facilities, _maxZoom).length == 1) {
      _showClusterList(cluster);
      return;
    }
    setState(() => _userMovedCamera = true);
    final camera = _mapController.camera;
    final fitted = CameraFit.coordinates(
      coordinates: [
        for (final f in cluster.facilities) LatLng(f.lat, f.lon),
      ],
      padding: _computeCameraFitPadding(),
      maxZoom: _maxZoom,
    ).fit(camera);
    // On a small screen the fit alone may not zoom in at all
    final closer = math.min(camera.zoom + 1, _maxZoom);
    if (fitted.zoom >= closer) {
      _mapController.move(fitted.center, fitted.zoom);
    } else {
      _mapController.move(cluster.center, closer);
    }
  }

  void _showClusterList(FacilityCluster cluster) {
    final palette = MissionControlTheme.paletteOf(context);
    final affected = _cachedAffectedFacilityIds;
    final facilities = [...cluster.facilities]..sort((a, b) {
        final byAlert = (affected.contains(b.id) ? 1 : 0) -
            (affected.contains(a.id) ? 1 : 0);
        return byAlert != 0
            ? byAlert
            : a.name.toLowerCase().compareTo(b.name.toLowerCase());
      });
    showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      useSafeArea: true,
      backgroundColor: palette.surface,
      builder: (sheetContext) => SafeArea(
        top: false,
        child: ConstrainedBox(
          constraints: BoxConstraints(
              maxHeight: MediaQuery.sizeOf(sheetContext).height * 0.72),
          child: ListView(
            key: const Key('facility_cluster_list'),
            shrinkWrap: true,
            padding: const EdgeInsets.symmetric(vertical: 12),
            children: [
              Padding(
                padding: const EdgeInsets.fromLTRB(20, 4, 20, 8),
                child: Text(
                  '${facilities.length} locations here',
                  style: TextStyle(
                    fontSize: 16,
                    fontWeight: FontWeight.bold,
                    color: palette.textPrimary,
                  ),
                ),
              ),
              for (final f in facilities)
                ListTile(
                  leading: Icon(
                    affected.contains(f.id)
                        ? Icons.warning_amber_rounded
                        : Icons.business,
                    color: affected.contains(f.id)
                        ? palette.alertRed
                        : palette.textMuted,
                  ),
                  title: Text(f.name,
                      style: TextStyle(color: palette.textPrimary)),
                  onTap: () {
                    Navigator.of(sheetContext).pop();
                    _showFacilityDetails(f);
                  },
                ),
            ],
          ),
        ),
      ),
    );
  }

  Marker _buildClusterMarker(FacilityCluster cluster, int alerted) {
    final palette = context.palette;
    final count = cluster.facilities.length;
    final color = alerted > 0
        ? palette.alertRed
        : (_isFullyHealthy ? palette.safeGreen : palette.alertAmber);
    return Marker(
      point: cluster.center,
      width: 48.0,
      height: 48.0,
      child: Semantics(
        button: true,
        excludeSemantics: true,
        label: '$count locations${alerted > 0 ? ', $alerted with alerts' : ''}',
        onTap: () => _openCluster(cluster),
        child: GestureDetector(
          key: Key('facility_cluster_${cluster.facilities.first.id}'),
          behavior: HitTestBehavior.opaque,
          onTap: () => _openCluster(cluster),
          child: Center(
            child: Container(
              width: facilityGroupSize,
              height: facilityGroupSize,
              alignment: Alignment.center,
              decoration: BoxDecoration(
                color: color,
                shape: BoxShape.circle,
                border: Border.all(color: palette.onAccent, width: 2),
                boxShadow: [
                  BoxShadow(
                    color: color.withValues(alpha: 0.5),
                    blurRadius: 8,
                    spreadRadius: 2,
                  ),
                ],
              ),
              child: Text(
                count > 999 ? '999+' : '$count',
                textScaler: TextScaler.noScaling,
                style: TextStyle(
                  color: palette.onAccent,
                  fontSize: count > 99 ? 12 : 15,
                  fontWeight: FontWeight.bold,
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }

  List<Marker> _buildFacilityMarkers(
    List<FacilityCluster> visibleClusters,
    Set<String> affectedIds,
  ) {
    final palette = context.palette;
    int alertedIn(FacilityCluster c) =>
        c.facilities.where((f) => affectedIds.contains(f.id)).length;
    // Alerts are drawn last, on top
    final ordered = [
      ...visibleClusters.where((c) => alertedIn(c) == 0),
      ...visibleClusters.where((c) => alertedIn(c) > 0),
    ];

    return ordered.map((cluster) {
      if (!cluster.isSingle) {
        return _buildClusterMarker(cluster, alertedIn(cluster));
      }
      final f = cluster.facilities.first;
      final isThreatened = affectedIds.contains(f.id);
      final isSelected = _selectedFacilityId == f.id;
      final Color markerColor = isThreatened
          ? palette.alertRed
          : (_isFullyHealthy ? palette.safeGreen : palette.alertAmber);

      final Widget innerMarker = Container(
        width: facilityPinSize,
        height: facilityPinSize,
        decoration: BoxDecoration(
          color: markerColor,
          shape: BoxShape.circle,
          border: Border.all(color: palette.onAccent, width: 2),
          boxShadow: [
            BoxShadow(
              color: markerColor.withValues(alpha: 0.5),
              blurRadius: 8,
              spreadRadius: 2,
            ),
          ],
        ),
        child: Center(
          child: Icon(
            isThreatened ? Icons.warning_amber_rounded : Icons.business,
            size: 18,
            color: palette.onAccent,
          ),
        ),
      );

      return Marker(
        point: LatLng(f.lat, f.lon),
        width: isSelected ? 48.0 : 44.0,
        height: isSelected ? 48.0 : 44.0,
        child: GestureDetector(
          behavior: HitTestBehavior.opaque,
          onTap: () => _showFacilityDetails(f),
          child: Center(
            child: isSelected
                ? Container(
                    key: Key('selected_facility_halo_${f.id}'),
                    width: 48,
                    height: 48,
                    decoration: BoxDecoration(
                      shape: BoxShape.circle,
                      color: palette.accentBlue.withValues(alpha: 0.24),
                      border: Border.all(
                        color: palette.accentBlue,
                        width: 2.5,
                      ),
                    ),
                    alignment: Alignment.center,
                    child: innerMarker,
                  )
                : innerMarker,
          ),
        ),
      );
    }).toList();
  }

  @override
  Widget build(BuildContext context) {
    final palette = context.palette;
    _scheduleStatusBarMeasurement();
    _ensureAlertDerivedCache();

    final viewportSize = MediaQuery.sizeOf(context);
    final bool isNarrowAppBar = viewportSize.width < 430;
    final bool isCompactLandscape =
        viewportSize.width > viewportSize.height && viewportSize.height < 500;
    final bool isRefreshing = _alertStore.isRefreshing;

    final affectedIds = _cachedAffectedFacilityIds;
    final Iterable<Facility> filteredFacilities = _threatenedFacilitiesOnly
        ? _facilities.where((f) => affectedIds.contains(f.id))
        : _facilities;
    final cullBounds = _mapReady ? _bufferedCullBounds : null;
    final clusters = _clustersFor(filteredFacilities.toList(growable: false));
    final List<FacilityCluster> visibleClusters = cullBounds == null
        ? clusters
        : clusters
            .where((c) => isPointInBufferedBounds(
                c.center.latitude, c.center.longitude, cullBounds))
            .toList(growable: false);

    final List<Marker> pointHazardMarkers =
        _buildPointHazardMarkers(cullBounds);

    // Calculate map center
    LatLng center = const LatLng(33.8361, -81.1637); // Default SC/US center
    if (_facilities.isNotEmpty) {
      center = LatLng(_facilities.first.lat, _facilities.first.lon);
    }

    final double controlsTopOffset = (_statusBarHeight > 0
            ? _statusBarHeight
            : (isCompactLandscape ? 36.0 : 52.0)) +
        24.0;

    return Scaffold(
      appBar: AppBar(
        titleSpacing: isNarrowAppBar ? 12 : null,
        title: Text.rich(
          TextSpan(
            children: [
              TextSpan(
                text: isNarrowAppBar ? "FARWARN " : "🌐 FARWARN ",
                style: isNarrowAppBar
                    ? const TextStyle(fontSize: 14, fontWeight: FontWeight.w700)
                    : null,
              ),
              TextSpan(
                text: "COMMAND MAP",
                style: TextStyle(
                  color: palette.accentBlue,
                  fontSize: isNarrowAppBar ? 11 : 13,
                  fontWeight: FontWeight.bold,
                ),
              ),
            ],
          ),
          overflow: TextOverflow.ellipsis,
          maxLines: 1,
        ),
        actions: [
          ValueListenableBuilder<bool>(
            valueListenable: NotificationService.instance.isSirenPlaying,
            builder: (context, isPlaying, _) {
              if (!isPlaying) return const SizedBox.shrink();
              return Padding(
                padding: EdgeInsets.only(right: isNarrowAppBar ? 4 : 8),
                child: ElevatedButton.icon(
                  key: const Key('map_silence_siren_button'),
                  style: ElevatedButton.styleFrom(
                    backgroundColor: palette.alertRed,
                    foregroundColor: palette.onAccent,
                    padding: EdgeInsets.symmetric(
                      horizontal: isNarrowAppBar ? 8 : 10,
                      vertical: 4,
                    ),
                    minimumSize: isNarrowAppBar ? const Size(0, 32) : null,
                    tapTargetSize: MaterialTapTargetSize.shrinkWrap,
                  ),
                  icon: Icon(Icons.volume_off, size: isNarrowAppBar ? 14 : 16),
                  label: Text(
                    isNarrowAppBar ? "SILENCE" : "SILENCE SIREN",
                    style: TextStyle(
                      fontSize: isNarrowAppBar ? 10 : 11,
                      fontWeight: FontWeight.bold,
                    ),
                  ),
                  onPressed: () {
                    NotificationService.instance.stopAudio();
                  },
                ),
              );
            },
          ),
          IconButton(
            key: const Key('map_refresh_button'),
            icon: isRefreshing
                ? SizedBox(
                    key: const Key('map_refresh_spinner'),
                    width: 18,
                    height: 18,
                    child: CircularProgressIndicator(
                      strokeWidth: 2,
                      color: palette.accentBlue,
                    ),
                  )
                : const Icon(Icons.refresh, size: 20),
            tooltip: isRefreshing
                ? "Refreshing Hazard Feeds..."
                : "Refresh Hazard Feeds",
            onPressed: isRefreshing ? null : _loadData,
          ),
        ],
      ),
      body: Stack(
        children: [
          FlutterMap(
            mapController: _mapController,
            options: MapOptions(
              initialCenter: center,
              initialZoom: 7.0,
              minZoom: _minZoom,
              maxZoom: _maxZoom,
              onMapReady: () {
                _mapReady = true;
                if (_pendingFocusRequest != null) {
                  _applyFocusRequest(_pendingFocusRequest!);
                } else if ((_pendingFrame || !_hasFramedFacilities) &&
                    !_userMovedCamera &&
                    _facilities.isNotEmpty) {
                  _frameFacilities(_facilities);
                }
                try {
                  _updateClusterZoom(_mapController.camera.zoom);
                  _applyBufferedCullBounds(_mapController.camera.visibleBounds);
                } catch (_) {}
              },
              onMapEvent: (event) {
                final nextRotation = event.camera.rotation;
                if ((nextRotation - _mapRotation).abs() > 0.1) {
                  if (mounted) {
                    setState(() => _mapRotation = nextRotation);
                  } else {
                    _mapRotation = nextRotation;
                  }
                }
              },
              onPositionChanged: (position, hasGesture) {
                _updateClusterZoom(position.zoom);
                double nextRotation = _mapRotation;
                try {
                  nextRotation = _mapController.camera.rotation;
                } catch (_) {}

                final bool rotationChanged =
                    (nextRotation - _mapRotation).abs() > 0.1;
                final bool movedNow = hasGesture && !_userMovedCamera;
                final LatLngBounds? nextBounds = position.bounds;

                if (nextBounds != null) {
                  if (hasGesture) {
                    _scheduleThrottledCullUpdate(nextBounds);
                  } else {
                    _applyBufferedCullBounds(
                      nextBounds,
                      triggerSetState: !(rotationChanged || movedNow),
                    );
                  }
                }

                if (rotationChanged || movedNow) {
                  if (mounted) {
                    setState(() {
                      if (rotationChanged) _mapRotation = nextRotation;
                      if (movedNow) _userMovedCamera = true;
                    });
                  } else {
                    if (rotationChanged) _mapRotation = nextRotation;
                    if (movedNow) _userMovedCamera = true;
                  }
                }
              },
              onTap: (tapPosition, latLng) => _handleMapTap(latLng),
            ),
            children: [
              ..._buildTileLayers(),
              PolygonLayer(polygons: _buildPolygons()),
              if (pointHazardMarkers.isNotEmpty)
                MarkerLayer(
                  key: const Key('map_point_hazard_layer'),
                  markers: pointHazardMarkers,
                ),
              MarkerLayer(
                key: const Key('map_facility_layer'),
                markers: _buildFacilityMarkers(visibleClusters, affectedIds),
              ),
            ],
          ),

          // Top Status Bar (SafeArea + width-constrained on wide viewports + compact pill on short landscape)
          Positioned(
            top: 12,
            left: 12,
            right: 12,
            child: SafeArea(
              bottom: false,
              child: Align(
                alignment: Alignment.topCenter,
                child: ConstrainedBox(
                  key: const Key('map_status_bar_constraints'),
                  constraints: const BoxConstraints(maxWidth: 520),
                  child: Column(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      KeyedSubtree(
                        key: _statusBarKey,
                        child: _buildTopStatusBar(
                            isCompactLandscape: isCompactLandscape),
                      ),
                      if (_basemapTileError) ...[
                        const SizedBox(height: 6),
                        Container(
                          key: const Key('map_basemap_error_notice'),
                          padding: const EdgeInsets.symmetric(
                              horizontal: 12, vertical: 6),
                          decoration: BoxDecoration(
                            color: palette.surface.withValues(alpha: 0.94),
                            borderRadius:
                                BorderRadius.circular(AppThemeTokens.radiusLg),
                            border: Border.all(
                              color: palette.alertAmber.withValues(alpha: 0.75),
                            ),
                          ),
                          child: Row(
                            mainAxisSize: MainAxisSize.min,
                            children: [
                              Icon(
                                Icons.layers_clear,
                                size: 14,
                                color: palette.alertAmber,
                              ),
                              const SizedBox(width: 8),
                              Flexible(
                                child: Text(
                                  'Basemap tiles unavailable',
                                  style: TextStyle(
                                    fontSize: AppThemeTokens.fontSizeXs,
                                    fontWeight: FontWeight.w600,
                                    color: palette.textPrimary,
                                  ),
                                  overflow: TextOverflow.ellipsis,
                                ),
                              ),
                              const SizedBox(width: 8),
                              TextButton(
                                key: const Key('map_basemap_retry_button'),
                                onPressed: _retryBasemapTiles,
                                style: TextButton.styleFrom(
                                  foregroundColor: palette.primary,
                                  padding: const EdgeInsets.symmetric(
                                      horizontal: 8, vertical: 2),
                                  minimumSize: const Size(0, 28),
                                  tapTargetSize:
                                      MaterialTapTargetSize.shrinkWrap,
                                ),
                                child: const Text(
                                  'Retry',
                                  style: TextStyle(
                                      fontSize: AppThemeTokens.fontSizeXs,
                                      fontWeight: FontWeight.w700),
                                ),
                              ),
                            ],
                          ),
                        ),
                      ],
                    ],
                  ),
                ),
              ),
            ),
          ),

          // Trailing-edge vertical control rail (Compass, Zoom +/-, Layers & Filters)
          Positioned(
            right: 12,
            top: controlsTopOffset,
            child: SafeArea(
              left: false,
              bottom: false,
              child: _buildTrailingControls(),
            ),
          ),

          // Re-center floating action control when user has panned/moved away
          if (_userMovedCamera && _facilities.isNotEmpty)
            Positioned(
              right: 16,
              bottom: 20,
              child: SafeArea(
                top: false,
                left: false,
                child: FloatingActionButton.extended(
                  key: const Key('map_recenter_button'),
                  heroTag: 'map_recenter_fab',
                  backgroundColor: palette.surface,
                  foregroundColor: palette.textPrimary,
                  shape: RoundedRectangleBorder(
                    borderRadius:
                        BorderRadius.circular(AppThemeTokens.radiusXxl),
                    side: BorderSide(color: palette.primary),
                  ),
                  icon: Icon(
                    Icons.my_location,
                    size: 18,
                    color: palette.primary,
                  ),
                  label: const Text(
                    'Re-center',
                    style: TextStyle(fontSize: 12, fontWeight: FontWeight.w600),
                  ),
                  onPressed: _recenterCamera,
                ),
              ),
            ),

          // Docked collapsible MonitoringSetupSheet when zero facilities are monitored
          if (_readiness.requiresSetup && !_isModalSheetOpen)
            Positioned(
              left: 12,
              right: 12,
              bottom: 12,
              child: SafeArea(
                top: false,
                child: Align(
                  alignment: Alignment.bottomCenter,
                  child: ConstrainedBox(
                    constraints: const BoxConstraints(maxWidth: 440),
                    child: MonitoringSetupSheet(
                      readiness: _readiness,
                      isCollapsed:
                          _setupSheetCollapsedOverride ?? isCompactLandscape,
                      isSyncing: _isSyncingCatalog,
                      onToggleCollapsed: () {
                        final current =
                            _setupSheetCollapsedOverride ?? isCompactLandscape;
                        setState(() => _setupSheetCollapsedOverride = !current);
                      },
                      onAddLocation: _openLocationFormFromSetupSheet,
                      onSyncCatalog: _syncCatalogFromSetupSheet,
                      onSignInWithGoogle: () =>
                          AuthService.instance.signInWithGoogle(),
                    ),
                  ),
                ),
              ),
            ),
        ],
      ),
    );
  }

  Widget _buildTrailingControls() {
    final palette = MissionControlTheme.paletteOf(context);
    return Column(
      mainAxisSize: MainAxisSize.min,
      children: [
        if (_isRotated) ...[
          _buildMapControlButton(
            key: const Key('map_compass_button'),
            tooltip: 'Reset North-Up',
            onPressed: _resetRotation,
            child: Transform.rotate(
              angle: -_mapRotation * math.pi / 180.0,
              child: Icon(
                Icons.explore,
                size: 20,
                color: palette.primary,
              ),
            ),
          ),
          const SizedBox(height: 8),
        ],
        Container(
          decoration: BoxDecoration(
            color: palette.surface.withValues(alpha: 0.92),
            borderRadius: BorderRadius.circular(AppThemeTokens.radiusXl),
            border: Border.all(color: palette.borderStrong),
          ),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              SizedBox(
                width: 44,
                height: 44,
                child: IconButton(
                  key: const Key('map_zoom_in_button'),
                  tooltip: 'Zoom in',
                  padding: EdgeInsets.zero,
                  icon: Icon(Icons.add, size: 20, color: palette.textPrimary),
                  onPressed: () => _zoomBy(1.0),
                ),
              ),
              Container(
                width: 44,
                height: 1,
                color: palette.borderStrong,
              ),
              SizedBox(
                width: 44,
                height: 44,
                child: IconButton(
                  key: const Key('map_zoom_out_button'),
                  tooltip: 'Zoom out',
                  padding: EdgeInsets.zero,
                  icon:
                      Icon(Icons.remove, size: 20, color: palette.textPrimary),
                  onPressed: () => _zoomBy(-1.0),
                ),
              ),
            ],
          ),
        ),
        const SizedBox(height: 8),
        _buildMapControlButton(
          key: const Key('map_layers_button'),
          tooltip: 'Layers & Filters',
          isHighlighted: _hasActiveFilters,
          onPressed: _showLayersAndFiltersSheet,
          child: Stack(
            clipBehavior: Clip.none,
            children: [
              Icon(
                Icons.layers,
                size: 20,
                color:
                    _hasActiveFilters ? palette.primary : palette.textPrimary,
              ),
              if (_hasActiveFilters)
                Positioned(
                  top: -2,
                  right: -2,
                  child: Container(
                    width: 7,
                    height: 7,
                    decoration: BoxDecoration(
                      color: palette.primary,
                      shape: BoxShape.circle,
                    ),
                  ),
                ),
            ],
          ),
        ),
      ],
    );
  }

  Widget _buildMapControlButton({
    required Key key,
    required String tooltip,
    required VoidCallback onPressed,
    required Widget child,
    bool isHighlighted = false,
  }) {
    final palette = MissionControlTheme.paletteOf(context);
    return Container(
      width: 44,
      height: 44,
      decoration: BoxDecoration(
        color: palette.surface.withValues(alpha: 0.92),
        borderRadius: BorderRadius.circular(AppThemeTokens.radiusXl),
        border: Border.all(
          color: isHighlighted ? palette.primary : palette.borderStrong,
        ),
      ),
      child: IconButton(
        key: key,
        tooltip: tooltip,
        padding: EdgeInsets.zero,
        icon: child,
        onPressed: onPressed,
      ),
    );
  }

  Widget _buildTopStatusBar({required bool isCompactLandscape}) {
    final palette = MissionControlTheme.paletteOf(context);
    final readiness = _readiness;
    final result = _fetchResult;
    final bool isFeedDegraded = readiness == MonitoringReadiness.degraded &&
        (result?.isFeedDegraded ?? false);
    final bool isAuth = readiness == MonitoringReadiness.authRequired;
    final bool isUnavailable = readiness == MonitoringReadiness.degraded &&
        (result == null || result.isUnavailable);
    final bool isImpaired = readiness.isImpaired;
    final bool isSetupRequired = readiness.requiresSetup;
    final feedStatus = result?.feedStatus;

    final Color dotColor;
    final String primaryStatus;
    final String compactText;

    switch (readiness) {
      case MonitoringReadiness.loading:
        dotColor = palette.accentBlue;
        primaryStatus = "Syncing hazard telemetry...";
        compactText = "Syncing...";
        break;
      case MonitoringReadiness.authRequired:
        dotColor = palette.alertRed;
        primaryStatus =
            "Authentication required — update credentials in Settings";
        compactText = "Auth required";
        break;
      case MonitoringReadiness.degraded:
        dotColor = isUnavailable ? palette.alertRed : palette.alertAmber;
        primaryStatus = isFeedDegraded
            ? "Coverage Degraded — ${feedStatus!.degradedFeeds.length} of ${feedStatus.totalFeeds} feeds unreachable"
            : isUnavailable
                ? "Alert sync failed"
                : "Offline (Cached): ${_alerts.length} alert${_alerts.length == 1 ? '' : 's'} | ${_facilities.length} facilities";
        compactText = isFeedDegraded
            ? "${feedStatus!.degradedFeeds.length}/${feedStatus.totalFeeds} feeds degraded"
            : isUnavailable
                ? "Sync failed"
                : "Offline (${_alerts.length})";
        break;
      case MonitoringReadiness.noFacilities:
      case MonitoringReadiness.unauthenticatedEmpty:
        dotColor = palette.alertAmber;
        primaryStatus = "Setup Required · 0 monitored facilities";
        compactText = "Setup Required · 0 sites";
        break;
      case MonitoringReadiness.activeHazards:
        dotColor = palette.alertRed;
        primaryStatus =
            "${_alerts.length} active hazard alerts | ${_facilities.length} monitored facilities";
        compactText = "${_alerts.length} alerts | ${_facilities.length} sites";
        break;
      case MonitoringReadiness.allClear:
        dotColor = palette.safeGreen;
        primaryStatus =
            "0 active hazard alerts | ${_facilities.length} monitored facilities";
        compactText = "0 alerts | ${_facilities.length} sites";
        break;
    }

    final Color borderColor = (isImpaired || isSetupRequired)
        ? dotColor.withValues(alpha: 0.75)
        : palette.borderDark;

    if (isCompactLandscape && !_statusBarExpandedInLandscape) {
      return GestureDetector(
        onTap: isImpaired
            ? () => setState(() => _statusBarExpandedInLandscape = true)
            : null,
        child: Container(
          key: const Key('map_status_compact_pill'),
          padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
          decoration: BoxDecoration(
            color: palette.surface.withValues(alpha: 0.94),
            borderRadius: BorderRadius.circular(AppThemeTokens.radiusXxl),
            border: Border.all(color: borderColor),
          ),
          child: Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              Container(
                key: const Key('map_status_dot'),
                width: 8,
                height: 8,
                decoration: BoxDecoration(
                  color: dotColor,
                  shape: BoxShape.circle,
                ),
              ),
              const SizedBox(width: 8),
              Flexible(
                child: Text(
                  compactText,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: TextStyle(
                    fontSize: AppThemeTokens.fontSizeXs,
                    fontWeight: (isImpaired || isSetupRequired)
                        ? FontWeight.w600
                        : FontWeight.w500,
                    color: isImpaired
                        ? dotColor
                        : MissionControlTheme.paletteOf(context).textPrimary,
                  ),
                ),
              ),
              if (isImpaired) ...[
                const SizedBox(width: 4),
                Icon(Icons.expand_more, size: 14, color: dotColor),
              ],
            ],
          ),
        ),
      );
    }

    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 8),
      decoration: BoxDecoration(
        color: palette.surface.withValues(alpha: 0.94),
        borderRadius: BorderRadius.circular(
          isSetupRequired ? AppThemeTokens.radiusXxl : AppThemeTokens.radiusLg,
        ),
        border: Border.all(color: borderColor),
      ),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            mainAxisSize: isSetupRequired ? MainAxisSize.min : MainAxisSize.max,
            children: [
              Container(
                key: const Key('map_status_dot'),
                width: 8,
                height: 8,
                decoration: BoxDecoration(
                  color: dotColor,
                  shape: BoxShape.circle,
                ),
              ),
              const SizedBox(width: 10),
              if (isSetupRequired)
                Flexible(
                  child: Text(
                    primaryStatus,
                    style: TextStyle(
                      fontSize: 12,
                      fontWeight: FontWeight.w600,
                      color: palette.textPrimary,
                    ),
                  ),
                )
              else
                Expanded(
                  child: Text(
                    primaryStatus,
                    style: TextStyle(
                      fontSize: 12,
                      fontWeight:
                          isImpaired ? FontWeight.w600 : FontWeight.normal,
                      color: isImpaired ? dotColor : palette.textPrimary,
                    ),
                  ),
                ),
              if (isCompactLandscape && _statusBarExpandedInLandscape)
                InkWell(
                  onTap: () =>
                      setState(() => _statusBarExpandedInLandscape = false),
                  child: Padding(
                    padding: const EdgeInsets.only(left: 8),
                    child: Icon(Icons.expand_less,
                        size: 16, color: palette.textSecondary),
                  ),
                ),
            ],
          ),
          if (isImpaired) ...[
            const SizedBox(height: 4),
            if (isFeedDegraded &&
                feedStatus != null &&
                feedStatus.compactOutageSummary.isNotEmpty)
              Text(
                'Affected: ${feedStatus.compactOutageSummary}',
                style: TextStyle(
                    fontSize: AppThemeTokens.fontSizeXs,
                    color: palette.textPrimary),
              )
            else if (result?.errorMessage != null)
              Text(
                result!.errorMessage!,
                style: TextStyle(
                    fontSize: AppThemeTokens.fontSizeXs,
                    color: palette.textPrimary),
              ),
            if (result?.formattedLastSyncedAt != null) ...[
              const SizedBox(height: 2),
              Text(
                'Last verified: ${result!.formattedLastSyncedAt}',
                style: TextStyle(
                    fontSize: AppThemeTokens.fontSizeXs,
                    color: palette.textSecondary),
              ),
            ],
            const SizedBox(height: 6),
            Row(
              mainAxisAlignment: MainAxisAlignment.end,
              children: [
                if (isAuth) ...[
                  TextButton.icon(
                    onPressed: _openSettings,
                    icon: const Icon(Icons.settings, size: 14),
                    label:
                        const Text('Settings', style: TextStyle(fontSize: 12)),
                    style: TextButton.styleFrom(
                      foregroundColor: palette.textPrimary,
                      visualDensity: VisualDensity.compact,
                      padding: const EdgeInsets.symmetric(
                          horizontal: 8, vertical: 2),
                    ),
                  ),
                  const SizedBox(width: 6),
                ],
                OutlinedButton.icon(
                  onPressed: _alertStore.isRefreshing ? null : _loadData,
                  icon: const Icon(Icons.refresh, size: 14),
                  label: const Text('Retry', style: TextStyle(fontSize: 12)),
                  style: OutlinedButton.styleFrom(
                    foregroundColor: dotColor,
                    side: BorderSide(color: dotColor.withValues(alpha: 0.7)),
                    visualDensity: VisualDensity.compact,
                    padding:
                        const EdgeInsets.symmetric(horizontal: 10, vertical: 2),
                  ),
                ),
              ],
            ),
          ],
        ],
      ),
    );
  }

  Future<void> _showLayersAndFiltersSheet() async {
    if (_isModalSheetOpen) return;
    final palette = context.palette;
    setState(() => _isModalSheetOpen = true);
    try {
      await showModalBottomSheet<void>(
        context: context,
        isScrollControlled: true,
        useSafeArea: true,
        backgroundColor: palette.surface,
        shape: RoundedRectangleBorder(
          borderRadius: const BorderRadius.vertical(top: Radius.circular(16)),
          side: BorderSide(color: palette.borderStrong),
        ),
        builder: (sheetContext) {
          return StatefulBuilder(
            builder: (sheetContext, setSheetState) {
              final sheetPalette = MissionControlTheme.paletteOf(sheetContext);
              void updateMapState(VoidCallback fn) {
                setState(fn);
                setSheetState(() {});
                unawaited(_saveMapChoices());
              }

              return SafeArea(
                top: false,
                child: SingleChildScrollView(
                  padding: const EdgeInsets.fromLTRB(20, 12, 20, 20),
                  child: Column(
                    mainAxisSize: MainAxisSize.min,
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Center(
                        child: Container(
                          width: 36,
                          height: 4,
                          margin: const EdgeInsets.only(bottom: 14),
                          decoration: BoxDecoration(
                            color: sheetPalette.borderStrong,
                            borderRadius:
                                BorderRadius.circular(AppThemeTokens.radiusXs),
                          ),
                        ),
                      ),
                      Row(
                        children: [
                          Expanded(
                            child: Text(
                              'Map Layers & Filters',
                              style: TextStyle(
                                fontSize: 16,
                                fontWeight: FontWeight.bold,
                                color: sheetPalette.textPrimary,
                              ),
                            ),
                          ),
                          if (_hasActiveFilters)
                            TextButton(
                              key: const Key('map_filters_reset_button'),
                              onPressed: () => updateMapState(() {
                                _basemapPinnedByUser = false;
                                _applyBasemapChange(defaultBasemapForBrightness(
                                    Theme.of(sheetContext).brightness));
                                _showExtremeAlerts = true;
                                _showSevereAlerts = true;
                                _showModerateOtherAlerts = true;
                                _threatenedFacilitiesOnly = false;
                              }),
                              child: const Text('Reset',
                                  style: TextStyle(fontSize: 12)),
                            ),
                        ],
                      ),
                      const SizedBox(height: 12),
                      Text(
                        'BASEMAP',
                        style: TextStyle(
                          fontSize: AppThemeTokens.fontSizeXs,
                          fontWeight: FontWeight.w700,
                          letterSpacing: 0.8,
                          color: sheetPalette.textSecondary,
                        ),
                      ),
                      const SizedBox(height: 8),
                      Wrap(
                        spacing: 8,
                        runSpacing: 8,
                        children: [
                          ChoiceChip(
                            key: const Key('basemap_dark_canvas'),
                            label: Text(MapBasemap.darkCanvas.label),
                            selected: _selectedBasemap == MapBasemap.darkCanvas,
                            onSelected: (_) => updateMapState(() {
                              _basemapPinnedByUser = true;
                              _applyBasemapChange(MapBasemap.darkCanvas);
                            }),
                          ),
                          ChoiceChip(
                            key: const Key('basemap_street'),
                            label: Text(MapBasemap.street.label),
                            selected: _selectedBasemap == MapBasemap.street,
                            onSelected: (_) => updateMapState(() {
                              _basemapPinnedByUser = true;
                              _applyBasemapChange(MapBasemap.street);
                            }),
                          ),
                          ChoiceChip(
                            key: const Key('basemap_satellite_topo'),
                            label: Text(MapBasemap.satelliteTopo.label),
                            selected:
                                _selectedBasemap == MapBasemap.satelliteTopo,
                            onSelected: (_) => updateMapState(() {
                              _basemapPinnedByUser = true;
                              _applyBasemapChange(MapBasemap.satelliteTopo);
                            }),
                          ),
                        ],
                      ),
                      Divider(color: sheetPalette.borderStrong, height: 24),
                      Text(
                        'HAZARD SEVERITY FILTERS',
                        style: TextStyle(
                          fontSize: AppThemeTokens.fontSizeXs,
                          fontWeight: FontWeight.w700,
                          letterSpacing: 0.8,
                          color: sheetPalette.textSecondary,
                        ),
                      ),
                      const SizedBox(height: 8),
                      Wrap(
                        spacing: 8,
                        runSpacing: 8,
                        children: [
                          FilterChip(
                            key: const Key('map_filter_extreme'),
                            label: const Text('Extreme'),
                            selected: _showExtremeAlerts,
                            selectedColor: sheetPalette.urgencyExtreme
                                .withValues(alpha: 0.25),
                            checkmarkColor: sheetPalette.urgencyExtreme,
                            onSelected: (val) =>
                                updateMapState(() => _showExtremeAlerts = val),
                          ),
                          FilterChip(
                            key: const Key('map_filter_severe'),
                            label: const Text('Severe'),
                            selected: _showSevereAlerts,
                            selectedColor: sheetPalette.urgencyHigh
                                .withValues(alpha: 0.25),
                            checkmarkColor: sheetPalette.urgencyHigh,
                            onSelected: (val) =>
                                updateMapState(() => _showSevereAlerts = val),
                          ),
                          FilterChip(
                            key: const Key('map_filter_moderate_other'),
                            label: const Text('Moderate / Other'),
                            selected: _showModerateOtherAlerts,
                            selectedColor: sheetPalette.urgencyMedium
                                .withValues(alpha: 0.25),
                            checkmarkColor: sheetPalette.urgencyMedium,
                            onSelected: (val) => updateMapState(
                                () => _showModerateOtherAlerts = val),
                          ),
                        ],
                      ),
                      const SizedBox(height: 8),
                      SwitchListTile(
                        key: const Key('map_filter_threatened_only'),
                        contentPadding: EdgeInsets.zero,
                        dense: true,
                        title: Text(
                          'Threatened facilities only',
                          style: TextStyle(
                              fontSize: 13, color: sheetPalette.textPrimary),
                        ),
                        subtitle: Text(
                          'Hide nominal facilities without active alerts',
                          style: TextStyle(
                              fontSize: AppThemeTokens.fontSizeXs,
                              color: sheetPalette.textSecondary),
                        ),
                        value: _threatenedFacilitiesOnly,
                        onChanged: (val) => updateMapState(
                            () => _threatenedFacilitiesOnly = val),
                      ),
                      Divider(color: sheetPalette.borderStrong, height: 24),
                      Text(
                        'COLOR LEGEND',
                        style: TextStyle(
                          fontSize: AppThemeTokens.fontSizeXs,
                          fontWeight: FontWeight.w700,
                          letterSpacing: 0.8,
                          color: sheetPalette.textSecondary,
                        ),
                      ),
                      const SizedBox(height: 8),
                      Wrap(
                        key: const Key('map_color_legend'),
                        spacing: 14,
                        runSpacing: 8,
                        children: [
                          _buildLegendItem(
                            sheetPalette.urgencyExtreme,
                            'Extreme / Threatened',
                            textColor: sheetPalette.textPrimary,
                          ),
                          _buildLegendItem(
                            sheetPalette.urgencyHigh,
                            'Severe',
                            textColor: sheetPalette.textPrimary,
                          ),
                          _buildLegendItem(
                            sheetPalette.urgencyMedium,
                            'Moderate / Other',
                            textColor: sheetPalette.textPrimary,
                          ),
                          _buildLegendItem(
                            sheetPalette.safeGreen,
                            'Nominal Facility',
                            textColor: sheetPalette.textPrimary,
                          ),
                          _buildLegendItem(
                            sheetPalette.alertAmber,
                            'Unverified Status',
                            textColor: sheetPalette.textPrimary,
                          ),
                        ],
                      ),
                    ],
                  ),
                ),
              );
            },
          );
        },
      );
    } finally {
      if (mounted) {
        setState(() => _isModalSheetOpen = false);
      }
    }
  }

  Widget _buildLegendItem(
    Color color,
    String label, {
    required Color textColor,
  }) {
    return Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        Container(
          width: 10,
          height: 10,
          decoration: BoxDecoration(
            color: color,
            shape: BoxShape.circle,
          ),
        ),
        const SizedBox(width: 6),
        Text(
          label,
          style:
              TextStyle(fontSize: AppThemeTokens.fontSizeXs, color: textColor),
        ),
      ],
    );
  }

  void _openAlertDetail(HazardAlert alert) {
    openAlertDetail(
      context: context,
      alert: alert,
      facilities: _facilities,
      onViewAlertOnMap: widget.onViewAlertOnMap ??
          (liveAlert, facilities) {
            _applyFocusRequest(
              MapFocusRequest(
                id: DateTime.now().microsecondsSinceEpoch,
                alert: liveAlert,
                facilities: facilities,
              ),
            );
          },
      onViewFacilityOnMap: widget.onViewFacilityOnMap ??
          (facility) {
            _applyFocusRequest(
              MapFocusRequest(
                id: DateTime.now().microsecondsSinceEpoch,
                facility: facility,
                facilities: _facilities,
              ),
            );
          },
    );
  }

  void _handlePointHazardTap(HazardAlert alert, LatLng point) {
    final matched =
        findAlertsAtPoint(point, _visibleAlerts, pointHitRadiusMeters: 0.0);
    final byId = <String, HazardAlert>{
      for (final a in matched) a.id: a,
      alert.id: alert,
    };
    final sorted = sortAlertsByPriority(byId.values);
    if (sorted.length == 1) {
      _openAlertDetail(sorted.first);
      return;
    }
    _showPolygonAlertsPicker(sorted);
  }

  void _handleMapTap(LatLng point) {
    final matched = findAlertsAtPoint(point, _visibleAlerts);
    if (matched.isEmpty) return;

    if (matched.length == 1) {
      _openAlertDetail(matched.first);
      return;
    }

    _showPolygonAlertsPicker(matched);
  }

  void _showPolygonAlertsPicker(List<HazardAlert> matchedAlerts) {
    final palette = MissionControlTheme.paletteOf(context);
    showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      useSafeArea: true,
      backgroundColor: palette.surface,
      shape: RoundedRectangleBorder(
        borderRadius: const BorderRadius.vertical(top: Radius.circular(16)),
        side: BorderSide(color: palette.borderStrong),
      ),
      builder: (sheetContext) {
        final sheetPalette = MissionControlTheme.paletteOf(sheetContext);
        final maxHeight = MediaQuery.sizeOf(sheetContext).height * 0.72;
        return SafeArea(
          top: false,
          child: ConstrainedBox(
            constraints: BoxConstraints(maxHeight: maxHeight),
            child: Padding(
              padding: const EdgeInsets.fromLTRB(20, 12, 20, 20),
              child: Column(
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Center(
                    child: Container(
                      width: 36,
                      height: 4,
                      margin: const EdgeInsets.only(bottom: 14),
                      decoration: BoxDecoration(
                        color: sheetPalette.borderStrong,
                        borderRadius:
                            BorderRadius.circular(AppThemeTokens.radiusXs),
                      ),
                    ),
                  ),
                  Text(
                    'Overlapping Hazard Alerts (${matchedAlerts.length})',
                    style: TextStyle(
                      fontSize: 16,
                      fontWeight: FontWeight.bold,
                      color: sheetPalette.textPrimary,
                    ),
                  ),
                  const SizedBox(height: 4),
                  Text(
                    'Select a hazard to inspect full details and guidance.',
                    style: TextStyle(
                        fontSize: 12, color: sheetPalette.textSecondary),
                  ),
                  Divider(color: sheetPalette.borderStrong, height: 20),
                  Flexible(
                    child: SingleChildScrollView(
                      child: Column(
                        mainAxisSize: MainAxisSize.min,
                        children: matchedAlerts.map((alert) {
                          final color = severityColor(alert.severity);
                          return Card(
                            margin: const EdgeInsets.only(bottom: 8),
                            child: ListTile(
                              contentPadding: const EdgeInsets.symmetric(
                                  horizontal: 12, vertical: 4),
                              leading: Icon(
                                alert.isSevere
                                    ? Icons.warning_rounded
                                    : Icons.info_outline,
                                color: color,
                              ),
                              title: Text(
                                alert.event,
                                style: TextStyle(
                                    fontSize: 13,
                                    fontWeight: FontWeight.w600,
                                    color: sheetPalette.textPrimary),
                              ),
                              subtitle: Text(
                                '${alert.sourceFeed.toUpperCase()} • ${formatExpirationCountdown(alert.expires)}',
                                style: TextStyle(
                                    fontSize: AppThemeTokens.fontSizeXs,
                                    color: sheetPalette.textSecondary),
                              ),
                              trailing: Icon(Icons.chevron_right,
                                  color: sheetPalette.textDim),
                              onTap: () {
                                Navigator.of(sheetContext).pop();
                                _openAlertDetail(alert);
                              },
                            ),
                          );
                        }).toList(),
                      ),
                    ),
                  ),
                ],
              ),
            ),
          ),
        );
      },
    );
  }

  Future<void> _editFacilityFromMap(Facility facility) async {
    final saved = await showLocationFormSheet(
      context: context,
      existingFacility: facility,
    );
    if (saved && mounted) {
      final palette = MissionControlTheme.paletteOf(context);
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          backgroundColor: palette.safeGreen,
          content: Text(
            'Location updated successfully.',
            style: TextStyle(color: palette.onAccent),
          ),
        ),
      );
      await _facilityStore.refresh();
    }
  }

  Future<void> _deleteFacilityFromMap(Facility facility) async {
    final deleted = await confirmAndDeleteFacility(context, facility);
    if (deleted && mounted) {
      await _facilityStore.refresh();
    }
  }

  void _showFacilityDetails(Facility facility) {
    _ensureAlertDerivedCache();
    final facilityAlerts =
        _cachedAlertsByFacility[facility.id] ?? const <HazardAlert>[];

    showFacilityDetailSheet(
      context: context,
      facility: facility,
      alerts: facilityAlerts,
      allFacilities: _facilities,
      isLiveSync: _isFullyHealthy,
      onEdit: () => _editFacilityFromMap(facility),
      onDelete: () => _deleteFacilityFromMap(facility),
      onAlertTap: _openAlertDetail,
    );
  }
}
