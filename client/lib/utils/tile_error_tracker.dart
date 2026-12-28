// client/lib/utils/tile_error_tracker.dart
// Rolling-window tracker for basemap tile load errors and clean-load recovery.

/// Aggregates basemap tile load failures in a rolling time window so transient
/// single-tile errors do not trigger false alarms, and clears degraded state
/// after sustained clean tile loads once no recent failures remain.
class TileErrorTracker {
  final int threshold;
  final Duration window;
  final int recoveryCleanLoads;
  final DateTime Function() _now;

  final List<DateTime> _errorTimestamps = <DateTime>[];
  bool _degraded = false;
  int _consecutiveCleanLoads = 0;

  TileErrorTracker({
    this.threshold = 3,
    this.window = const Duration(milliseconds: 4000),
    this.recoveryCleanLoads = 3,
    DateTime Function()? now,
  })  : assert(threshold > 0, 'threshold must be positive'),
        assert(recoveryCleanLoads > 0, 'recoveryCleanLoads must be positive'),
        _now = now ?? DateTime.now;

  bool get isDegraded => _degraded;

  int get recentErrorCount {
    _prune(_now());
    return _errorTimestamps.length;
  }

  /// Records a tile load failure. Returns true if the tracker transitioned
  /// into the degraded state on this call.
  bool recordError() {
    final ts = _now();
    _consecutiveCleanLoads = 0;
    _errorTimestamps.add(ts);
    _prune(ts);
    if (!_degraded && _errorTimestamps.length >= threshold) {
      _degraded = true;
      return true;
    }
    return false;
  }

  /// Records a clean tile load. Returns true if the tracker transitioned
  /// out of the degraded state on this call.
  bool recordCleanLoad() {
    final ts = _now();
    _prune(ts);
    if (!_degraded) {
      return false;
    }
    // Require zero recent failures in the rolling window so a healthy sibling
    // layer (e.g. Dark Canvas reference) cannot mask a failing base layer.
    if (_errorTimestamps.isNotEmpty) {
      _consecutiveCleanLoads = 0;
      return false;
    }
    _consecutiveCleanLoads += 1;
    if (_consecutiveCleanLoads >= recoveryCleanLoads) {
      _degraded = false;
      _consecutiveCleanLoads = 0;
      return true;
    }
    return false;
  }

  /// Clears all recorded failures and degraded state.
  void reset() {
    _errorTimestamps.clear();
    _degraded = false;
    _consecutiveCleanLoads = 0;
  }

  void _prune(DateTime currentTime) {
    final cutoff = currentTime.subtract(window);
    _errorTimestamps.removeWhere((ts) => ts.isBefore(cutoff));
  }
}
