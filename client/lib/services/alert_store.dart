// client/lib/services/alert_store.dart
// Central reactive alert store shared across Map, Facilities, Alerts, and AlarmOverlay screens.

import 'dart:async';
import 'package:flutter/foundation.dart';
import '../models/alert.dart';
import '../models/tropical_system.dart';
import 'api_service.dart';
import 'database_service.dart';

class AlertStore extends ChangeNotifier {
  static const Duration defaultPollInterval = Duration(seconds: 60);
  static const Duration defaultSweepInterval = Duration(seconds: 15);
  static const int maxRecentlyExpired = 20;

  /// Reference to the active shell-owned store when [MainNavigationShell] is mounted.
  static AlertStore? activeInstance;

  final Future<AlertFetchResult> Function() _fetchAlertsFn;
  final Future<HazardAlert?> Function(String id) _loadCachedAlertByIdFn;
  final DateTime Function() _clock;
  final Duration pollInterval;
  final Duration sweepInterval;

  AlertFetchResult? _fetchResult;
  List<HazardAlert> _activeAlerts = const [];
  List<AlertResolution> _recentResolutions = const [];
  List<TropicalSystem> _tropicalSystems = const [];
  DateTime? _tropicalSyncedAt;
  final List<HazardAlert> _recentlyExpiredAlerts = [];
  int _dataRevision = 0;
  bool _isLoading = true;
  bool _isRefreshing = false;
  bool _isPollingPaused = false;
  bool _pollingActive = false;
  bool _disposed = false;

  Timer? _pollTimer;
  Timer? _sweepTimer;
  Future<AlertFetchResult>? _inFlightRefresh;

  AlertStore({
    Future<AlertFetchResult> Function()? fetchAlertsFn,
    Future<HazardAlert?> Function(String id)? loadCachedAlertByIdFn,
    DateTime Function()? clock,
    this.pollInterval = defaultPollInterval,
    this.sweepInterval = defaultSweepInterval,
  })  : _clock = clock ?? DateTime.now,
        _fetchAlertsFn = fetchAlertsFn ??
            (() => ApiService.fetchAlerts(now: (clock ?? DateTime.now)())),
        _loadCachedAlertByIdFn = loadCachedAlertByIdFn ??
            DatabaseService.instance.getCachedAlertById;

  AlertFetchResult? get fetchResult => _fetchResult;
  List<HazardAlert> get activeAlerts =>
      List<HazardAlert>.unmodifiable(_activeAlerts);
  List<AlertResolution> get recentResolutions =>
      List<AlertResolution>.unmodifiable(_recentResolutions);

  /// Hurricanes from the last successful check, kept while the server can't be reached.
  List<TropicalSystem> get tropicalSystems => _tropicalSystems;
  DateTime? get tropicalSyncedAt => _tropicalSyncedAt;
  List<HazardAlert> get recentlyExpiredAlerts =>
      List<HazardAlert>.unmodifiable(_recentlyExpiredAlerts);
  int get dataRevision => _dataRevision;
  bool get isLoading => _isLoading;
  bool get isRefreshing => _isRefreshing;
  bool get isPollingPaused => _isPollingPaused;
  bool get isLiveSync => !_isLoading && (_fetchResult?.isLive ?? false);
  DateTime? get lastSyncedAt => _fetchResult?.lastSyncedAt;
  DateTime get now => _clock();

  /// Starts periodic foreground polling and local expiry sweeps.
  void startPolling() {
    if (_disposed) return;
    _pollingActive = true;
    _isPollingPaused = false;
    _scheduleTimers();
  }

  /// Pauses periodic polling and expiry sweeps while the app is backgrounded.
  void pausePolling() {
    if (_disposed) return;
    _isPollingPaused = true;
    _cancelTimers();
  }

  /// Resumes foreground polling when returning from background and optionally refreshes immediately.
  Future<void> resumePolling({bool refreshNow = true}) async {
    if (_disposed) return;
    _isPollingPaused = false;
    if (_pollingActive) {
      _scheduleTimers();
    }
    sweepExpired();
    if (refreshNow) {
      await refresh();
    }
  }

  void _scheduleTimers() {
    _cancelTimers();
    if (_disposed || _isPollingPaused) return;
    _pollTimer = Timer.periodic(pollInterval, (_) {
      if (!_disposed && !_isPollingPaused) {
        refresh();
      }
    });
    _sweepTimer = Timer.periodic(sweepInterval, (_) {
      if (!_disposed && !_isPollingPaused) {
        sweepExpired();
      }
    });
  }

  void _cancelTimers() {
    _pollTimer?.cancel();
    _pollTimer = null;
    _sweepTimer?.cancel();
    _sweepTimer = null;
  }

  /// Fetches alerts from the backend (deduplicating concurrent in-flight requests),
  /// filters expired entries, and moves any session-expired alerts into [recentlyExpiredAlerts].
  Future<AlertFetchResult> refresh() {
    if (_inFlightRefresh != null) {
      return _inFlightRefresh!;
    }

    final future = _performRefresh();
    _inFlightRefresh = future;
    future.whenComplete(() {
      if (identical(_inFlightRefresh, future)) {
        _inFlightRefresh = null;
      }
    });
    return future;
  }

  Future<AlertFetchResult> _performRefresh() async {
    if (!_disposed) {
      _isRefreshing = true;
      notifyListeners();
    }

    AlertFetchResult rawResult;
    try {
      rawResult = await _fetchAlertsFn();
    } catch (_) {
      rawResult = const AlertFetchResult(
        alerts: [],
        source: AlertDataSource.unavailable,
        failureCategory: AlertFetchFailureKind.network,
        errorMessage: 'Unable to sync alerts from the server.',
      );
    }

    if (_disposed) return rawResult;

    final currentTime = _clock();
    final previousActive = _activeAlerts;

    final nextActive = <HazardAlert>[];
    final newlyExpired = <HazardAlert>[];
    for (final alert in rawResult.alerts) {
      if (alert.isExpiredAt(currentTime)) {
        newlyExpired.add(alert);
      } else {
        nextActive.add(alert);
      }
    }

    // Track previously active alerts that expired before this refresh completed.
    final nextActiveIds = nextActive.map((a) => a.id).toSet();
    for (final prev in previousActive) {
      if (!nextActiveIds.contains(prev.id) && prev.isExpiredAt(currentTime)) {
        newlyExpired.add(prev);
      }
    }

    // Remove any re-activated alerts from the recently expired tray.
    _recentlyExpiredAlerts.removeWhere((e) => nextActiveIds.contains(e.id));
    for (final expired in newlyExpired) {
      _recordRecentlyExpired(expired);
    }

    final alertsChanged = !_areAlertListsEqual(previousActive, nextActive);
    if (alertsChanged) {
      _activeAlerts = nextActive;
      _dataRevision++;
    }
    _recentResolutions =
        List<AlertResolution>.from(rawResult.recentResolutions);
    if (rawResult.isLive) {
      _tropicalSystems = rawResult.tropicalSystems;
      _tropicalSyncedAt = currentTime;
    }
    _fetchResult = AlertFetchResult(
      alerts: _activeAlerts,
      source: rawResult.source,
      failureCategory: rawResult.failureCategory,
      errorMessage: rawResult.errorMessage,
      lastSyncedAt: rawResult.lastSyncedAt,
      statusCode: rawResult.statusCode,
      feedStatus: rawResult.feedStatus,
      recentResolutions: _recentResolutions,
      tropicalSystems: _tropicalSystems,
    );
    _isLoading = false;
    _isRefreshing = false;
    notifyListeners();
    return _fetchResult!;
  }

  /// Moves any active alerts whose [expires] timestamp has passed into [recentlyExpiredAlerts].
  /// Returns the number of alerts swept out of the active list.
  int sweepExpired({DateTime? now}) {
    if (_disposed || _activeAlerts.isEmpty) return 0;
    final referenceTime = now ?? _clock();
    final stillActive = <HazardAlert>[];
    final expiredNow = <HazardAlert>[];

    for (final alert in _activeAlerts) {
      if (alert.isExpiredAt(referenceTime)) {
        expiredNow.add(alert);
      } else {
        stillActive.add(alert);
      }
    }

    if (expiredNow.isEmpty) return 0;

    for (final expired in expiredNow) {
      _recordRecentlyExpired(expired);
    }

    _activeAlerts = stillActive;
    _dataRevision++;
    final current = _fetchResult;
    if (current != null) {
      _fetchResult = AlertFetchResult(
        alerts: stillActive,
        source: current.source,
        failureCategory: current.failureCategory,
        errorMessage: current.errorMessage,
        lastSyncedAt: current.lastSyncedAt,
        statusCode: current.statusCode,
        feedStatus: current.feedStatus,
        recentResolutions: current.recentResolutions,
        tropicalSystems: current.tropicalSystems,
      );
    }
    notifyListeners();
    return expiredNow.length;
  }

  static bool _areAlertListsEqual(List<HazardAlert> a, List<HazardAlert> b) {
    if (identical(a, b)) return true;
    if (a.length != b.length) return false;
    for (int i = 0; i < a.length; i++) {
      if (!_areAlertsEqual(a[i], b[i])) return false;
    }
    return true;
  }

  static bool _areAlertsEqual(HazardAlert a, HazardAlert b) {
    if (identical(a, b)) return true;
    return a.id == b.id &&
        a.event == b.event &&
        a.headline == b.headline &&
        a.description == b.description &&
        a.instruction == b.instruction &&
        a.severity == b.severity &&
        a.urgency == b.urgency &&
        a.certainty == b.certainty &&
        a.areaDesc == b.areaDesc &&
        a.effective == b.effective &&
        a.expires == b.expires &&
        a.sourceFeed == b.sourceFeed &&
        a.dispatchType == b.dispatchType &&
        a.riskCode == b.riskCode &&
        a.isBasinWide == b.isBasinWide &&
        a.feedStale == b.feedStale &&
        a.feedUnreachableMins == b.feedUnreachableMins &&
        _areStringListsEqual(a.affectedFacilityIds, b.affectedFacilityIds) &&
        _areFieldPayloadsEqual(
          a.geometry,
          b.geometry,
          a.geometryDigest,
          b.geometryDigest,
        ) &&
        _areFieldPayloadsEqual(
          a.telemetry,
          b.telemetry,
          a.telemetryDigest,
          b.telemetryDigest,
        );
  }

  static bool _areFieldPayloadsEqual(
    Map<String, dynamic>? valueA,
    Map<String, dynamic>? valueB,
    String? digestA,
    String? digestB,
  ) {
    if (digestA != null && digestB != null) {
      return digestA == digestB;
    }
    if (identical(valueA, valueB)) return true;
    if (valueA == null || valueB == null) return valueA == valueB;
    return _areJsonValuesEqual(valueA, valueB);
  }

  static bool _areStringListsEqual(List<String> a, List<String> b) {
    if (identical(a, b)) return true;
    if (a.length != b.length) return false;
    for (int i = 0; i < a.length; i++) {
      if (a[i] != b[i]) return false;
    }
    return true;
  }

  static bool _areJsonValuesEqual(dynamic a, dynamic b) {
    if (identical(a, b)) return true;
    if (a is Map && b is Map) {
      if (a.length != b.length) return false;
      for (final key in a.keys) {
        if (!b.containsKey(key) || !_areJsonValuesEqual(a[key], b[key])) {
          return false;
        }
      }
      return true;
    }
    if (a is List && b is List) {
      if (a.length != b.length) return false;
      for (int i = 0; i < a.length; i++) {
        if (!_areJsonValuesEqual(a[i], b[i])) return false;
      }
      return true;
    }
    return a == b;
  }

  void _recordRecentlyExpired(HazardAlert alert) {
    if (alert.id.isNotEmpty) {
      _recentlyExpiredAlerts.removeWhere((e) => e.id == alert.id);
    }
    _recentlyExpiredAlerts.insert(0, alert);
    _recentlyExpiredAlerts.sort((a, b) => b.expires.compareTo(a.expires));
    if (_recentlyExpiredAlerts.length > maxRecentlyExpired) {
      _recentlyExpiredAlerts.removeRange(
          maxRecentlyExpired, _recentlyExpiredAlerts.length);
    }
  }

  /// Looks up an alert by ID across active and recently expired alerts.
  HazardAlert? findById(String alertId) {
    if (alertId.isEmpty) return null;
    for (final alert in _activeAlerts) {
      if (alert.id == alertId) return alert;
    }
    for (final alert in _recentlyExpiredAlerts) {
      if (alert.id == alertId) return alert;
    }
    return null;
  }

  /// Resolves full alert details for [alertId] using the in-memory store,
  /// a live `/api/alerts` refresh, and finally the local SQLite cache.
  /// Returns null if full details could not be hydrated.
  Future<HazardAlert?> hydrateAlertById(String alertId) async {
    if (alertId.isEmpty) return null;

    final existing = findById(alertId);
    if (existing != null && existing.hasFullDetails) {
      return existing;
    }

    await refresh();

    final afterRefresh = findById(alertId);
    if (afterRefresh != null && afterRefresh.hasFullDetails) {
      return afterRefresh;
    }

    try {
      final cached = await _loadCachedAlertByIdFn(alertId);
      if (cached != null && cached.hasFullDetails) {
        return cached;
      }
      if (afterRefresh != null) return afterRefresh;
      return cached;
    } catch (_) {
      return afterRefresh;
    }
  }

  @override
  void dispose() {
    _disposed = true;
    _cancelTimers();
    if (identical(activeInstance, this)) {
      activeInstance = null;
    }
    super.dispose();
  }
}
