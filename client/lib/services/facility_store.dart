// client/lib/services/facility_store.dart
// Central reactive facility store shared across Map, Facilities, Alerts, and deep-link handlers.

import 'dart:async';
import 'package:flutter/foundation.dart';
import '../models/facility.dart';
import 'api_service.dart';
import 'database_service.dart';

class FacilityStore extends ChangeNotifier {
  /// Reference to the active shell-owned store when [MainNavigationShell] is mounted.
  static FacilityStore? activeInstance;

  final Future<List<Facility>> Function() _loadFacilitiesFn;
  final ValueListenable<int> _catalogRevision;

  List<Facility> _facilities = const [];
  bool _isLoaded = false;
  bool _isRefreshing = false;
  bool _pendingCatalogReload = false;
  bool _disposed = false;
  Future<List<Facility>>? _inFlightRefresh;

  FacilityStore({
    Future<List<Facility>> Function()? loadFacilitiesFn,
    ValueListenable<int>? catalogRevisionListenable,
  })  : _loadFacilitiesFn =
            loadFacilitiesFn ?? DatabaseService.instance.getFacilities,
        _catalogRevision =
            catalogRevisionListenable ?? ApiService.catalogRevision {
    _catalogRevision.addListener(_onCatalogUpdated);
  }

  List<Facility> get facilities => _facilities;
  bool get isLoaded => _isLoaded;
  bool get isLoading => !_isLoaded;
  bool get isRefreshing => _isRefreshing;

  void _onCatalogUpdated() {
    if (_disposed) return;
    if (_inFlightRefresh != null) {
      _pendingCatalogReload = true;
      return;
    }
    unawaited(refresh());
  }

  /// Loads facilities from local storage, deduplicating concurrent in-flight requests.
  Future<List<Facility>> refresh() {
    if (_disposed) {
      return Future<List<Facility>>.value(facilities);
    }
    if (_inFlightRefresh != null) {
      return _inFlightRefresh!;
    }

    final future = _performRefresh();
    _inFlightRefresh = future;
    future.whenComplete(() {
      if (identical(_inFlightRefresh, future)) {
        _inFlightRefresh = null;
      }
      if (_pendingCatalogReload && !_disposed) {
        _pendingCatalogReload = false;
        unawaited(refresh());
      }
    });
    return future;
  }

  Future<List<Facility>> _performRefresh() async {
    if (!_disposed) {
      _isRefreshing = true;
      notifyListeners();
    }

    try {
      final loaded = await _loadFacilitiesFn();
      if (_disposed) return List<Facility>.unmodifiable(loaded);
      _facilities = List<Facility>.unmodifiable(loaded);
    } catch (_) {
      // Preserve last known facilities on read error so UI does not flash empty.
    }

    if (_disposed) return facilities;
    _isLoaded = true;
    _isRefreshing = false;
    notifyListeners();
    return facilities;
  }

  @override
  void dispose() {
    _disposed = true;
    _pendingCatalogReload = false;
    _catalogRevision.removeListener(_onCatalogUpdated);
    if (identical(activeInstance, this)) {
      activeInstance = null;
    }
    super.dispose();
  }
}
