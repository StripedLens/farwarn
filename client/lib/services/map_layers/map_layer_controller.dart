// client/lib/services/map_layers/map_layer_controller.dart
// Owns every timer and request of the map layers. Nothing runs unless the map is visible: the Map tab is open, the app is
// in front, and no other page covers it.

import 'dart:async';
import 'dart:math' as math;

import 'package:flutter/foundation.dart';
import 'package:http/http.dart' as http;

import 'map_layer_http.dart';
import 'map_layer_models.dart';
import 'map_layer_sources.dart';

class _LayerState {
  LayerData? data;

  /// The area [data] covers, or the one being loaded.
  GeoArea? area;
  GeoArea? loadingArea;
  Completer<void>? loading;
  DateTime? loadedAt;
  DateTime? nextTry;
  int failures = 0;

  void stop() {
    loading?.complete();
    loading = null;
    loadingArea = null;
  }

  void forget() {
    stop();
    data = null;
    area = null;
    loadedAt = null;
    nextTry = null;
    failures = 0;
  }
}

class MapLayerController extends ChangeNotifier {
  /// The most points drawn for one layer.
  static const int maxShown = 300;
  static const Duration moveDelay = Duration(milliseconds: 500);

  final DateTime Function() _now;
  final http.Client _client;
  final bool _ownsClient;
  late final HotspotSource _hotspots = HotspotSource(now: _now);
  late final Map<MapLayerId, MapLayerSource> _sources = {
    for (final s in <MapLayerSource>[
      PastTornadoSource(now: _now),
      _hotspots,
      RiverSource(now: _now),
      BuoySource(),
      TideSource(now: _now),
    ])
      s.id: s,
  };
  final RadarSource _radar = RadarSource();
  final Map<MapLayerId, _LayerState> _states = {
    for (final id in MapLayerId.values) id: _LayerState(),
  };

  final Set<MapLayerId> _on = {};
  bool _running = false;
  bool _disposed = false;
  bool _notifyPending = false;
  GeoArea? _view;
  double _zoom = 0;
  Timer? _timer;
  Timer? _moveTimer;
  List<RadarFrame> _frames = const [];
  bool _radarTilesFailed = false;

  /// Changes with the data, so the map knows when to redraw.
  int revision = 0;

  MapLayerController({http.Client? client, DateTime Function()? now})
      : _client = client ?? http.Client(),
        _ownsClient = client == null,
        _now = now ?? DateTime.now;

  bool get running => _running;
  int get activeCount => _on.length;
  bool isOn(MapLayerId id) => _on.contains(id);
  int get hotspotHours => _hotspots.hours;
  DateTime get now => _now();

  /// Whether layers may load. Turning it off stops everything at once.
  void setRunning(bool value) {
    if (_running == value || _disposed) return;
    _running = value;
    if (!value) {
      _timer?.cancel();
      _moveTimer?.cancel();
      _moveTimer = null;
      for (final state in _states.values) {
        state.stop();
      }
    }
    _sync();
    _changed();
  }

  void setOn(MapLayerId id, bool value) {
    if (value ? !_on.add(id) : !_on.remove(id)) return;
    if (!value) {
      _states[id]!.forget();
      if (id == MapLayerId.radar) {
        _frames = const [];
        _radarTilesFailed = false;
      }
    }
    _sync();
    _changed();
  }

  void setHotspotHours(int hours) {
    if (_hotspots.hours == hours) return;
    _hotspots.hours = hours;
    _states[MapLayerId.hotspots]!.forget();
    _sync();
    _changed();
  }

  /// Called while the map moves. Requests wait until it has been still for a moment.
  void setView(GeoArea view, double zoom) {
    if (_view == view && _zoom == zoom) return;
    final first = _view == null;
    _view = view;
    _zoom = zoom;
    if (!_running || _on.isEmpty) return;
    if (first) {
      _sync();
      return;
    }
    _moveTimer?.cancel();
    _moveTimer = Timer(moveDelay, () {
      _moveTimer = null;
      _sync();
      _changed();
    });
  }

  /// Asks every layer again, for the refresh button.
  void refresh() {
    for (final id in _on) {
      _states[id]!
        ..loadedAt = null
        ..nextTry = null;
    }
    _sync();
  }

  bool _tooFarOut(MapLayerSource source) =>
      _zoom < source.minZoom || source.areaFor(_view!).size > source.maxArea;

  bool _covers(GeoArea? area, MapLayerSource? source, LayerData? data) {
    if (source == null) return true;
    if (area == null || !area.contains(_view!)) return false;
    // Zoomed in on part of an incomplete answer: ask for that part
    return data == null ||
        !data.truncated ||
        area.size <= source.areaFor(_view!).size * 4;
  }

  DateTime _dueAt(MapLayerId id, _LayerState state) {
    final now = _now();
    if (state.failures > 0) return state.nextTry ?? now;
    final source = _sources[id];
    if (state.loadedAt == null || !_covers(state.area, source, state.data)) {
      return now;
    }
    return state.loadedAt!.add(source?.every ?? RadarSource.every);
  }

  void _sync() {
    _timer?.cancel();
    _timer = null;
    if (!_running || _disposed || _view == null) return;
    // While the map moves, only its end counts
    if (_moveTimer != null) return;
    DateTime? next;
    for (final id in _on) {
      final state = _states[id]!;
      final source = _sources[id];
      if (source != null && _tooFarOut(source)) {
        state.stop();
        continue;
      }
      if (state.loading != null) {
        if (_covers(state.loadingArea, source, null)) continue;
        state.stop();
      }
      final due = _dueAt(id, state);
      if (!due.isAfter(_now())) {
        unawaited(_load(id, state, source));
      } else if (next == null || due.isBefore(next)) {
        next = due;
      }
    }
    if (next != null) _timer = Timer(next.difference(_now()), _sync);
  }

  Future<void> _load(
      MapLayerId id, _LayerState state, MapLayerSource? source) async {
    final token = state.loading = Completer<void>();
    final view = _view!;
    final area = source?.areaFor(view) ?? GeoArea.world;
    state.loadingArea = area;
    _changed();
    final request = LayerRequest(_client, token.future);
    Object? error;
    LayerData? data;
    List<RadarFrame>? frames;
    try {
      if (source == null) {
        frames = await _radar.load(request);
      } else {
        data = await source.load(area, view, request);
      }
    } catch (e) {
      error = e;
    }
    // Stopped, or replaced by a newer request
    if (!identical(state.loading, token) || _disposed) return;
    state.stop();
    if (error == null) {
      state
        ..data = data
        ..area = area
        ..loadedAt = _now()
        ..failures = 0
        ..nextTry = null;
      if (frames != null) {
        _frames = frames;
        _radarTilesFailed = false;
      }
      revision++;
    } else {
      state.failures++;
      final wait = error is LayerRequestException && error.retryAfter != null
          ? error.retryAfter!
          : Duration(seconds: 30 * (1 << math.min(state.failures - 1, 5)));
      state.nextTry = _now().add(wait < const Duration(seconds: 15)
          ? const Duration(seconds: 15)
          : wait);
      if (kDebugMode) debugPrint('Map layer ${id.name}: $error');
    }
    _changed();
    _sync();
  }

  void _changed() {
    if (_notifyPending || _disposed) return;
    _notifyPending = true;
    // Later, because this can be called while widgets are being built
    scheduleMicrotask(() {
      _notifyPending = false;
      if (!_disposed) notifyListeners();
    });
  }

  // --- What the map shows ---

  /// Items of a layer that are in [bounds], at most [maxShown].
  List<MapItem> itemsIn(MapLayerId id, GeoArea bounds) {
    final source = _sources[id];
    final data = _states[id]!.data;
    if (!isOn(id) || source == null || data == null || _view == null) {
      return const [];
    }
    if (_tooFarOut(source)) return const [];
    return data.items
        .where((i) => i.polygons.isNotEmpty || bounds.containsPoint(i.point))
        .take(maxShown)
        .toList(growable: false);
  }

  Future<String?> titleFor(MapItem item) async {
    try {
      return await _sources[item.layer]!
          .titleFor(item, LayerRequest(_client, Completer<void>().future));
    } catch (_) {
      return null;
    }
  }

  // --- Radar ---

  List<RadarFrame> get radarFrames => _frames;

  bool get usingBackupRadar =>
      isOn(MapLayerId.radar) &&
      (_radarTilesFailed ||
          (_states[MapLayerId.radar]!.failures > 0 && !_recentRadar));

  bool get _recentRadar =>
      _frames.isNotEmpty &&
      _now().difference(_frames.last.time) < const Duration(minutes: 25);

  /// The picture to show, or null while nothing is known yet.
  RadarFrame? get radarFrame {
    if (!isOn(MapLayerId.radar) || _view == null) return null;
    if (usingBackupRadar) {
      return RadarFrame(_now(), RadarSource.backupTiles(_view!.center, _now()));
    }
    return _frames.isEmpty ? null : _frames.last;
  }

  /// Several pictures in a row didn't load. The backup is used until the next good list.
  void radarTilesFailed() {
    if (_radarTilesFailed || !isOn(MapLayerId.radar)) return;
    _radarTilesFailed = true;
    _changed();
  }

  // --- Text for the panel ---

  bool isLoading(MapLayerId id) => _states[id]!.loading != null;
  bool hasFailed(MapLayerId id) => _states[id]!.failures > 0;

  String statusOf(MapLayerId id) {
    final state = _states[id]!;
    final source = _sources[id];
    if (source != null && _view != null && _tooFarOut(source)) {
      return 'Zoom in to see them';
    }
    final age =
        state.loadedAt == null ? null : timeAgo(state.loadedAt!, _now());
    if (state.failures > 0) {
      if (id == MapLayerId.radar && usingBackupRadar) {
        return 'Using the backup picture, US only';
      }
      return age == null
          ? 'Can\'t load right now. Trying again soon.'
          : 'Can\'t update. Showing data from $age.';
    }
    if (age == null) return state.loading != null ? 'Loading…' : 'Waiting';
    if (id == MapLayerId.radar) {
      return usingBackupRadar
          ? 'Using the backup picture, US only'
          : 'Picture from ${timeAgo(_frames.last.time, _now())}';
    }
    final view = _view;
    final inView = view == null
        ? 0
        : state.data!.items
            .where((i) => i.polygons.isEmpty
                ? view.containsPoint(i.point)
                : i.polygons.any((p) => p.outerRing.any(view.containsPoint)))
            .length;
    if (inView > maxShown || (inView > 0 && state.data!.truncated)) {
      return 'Zoom in to see more. Updated $age.';
    }
    return inView == 0
        ? 'None here. Updated $age.'
        : '$inView here. Updated $age.';
  }

  @override
  void dispose() {
    _disposed = true;
    _timer?.cancel();
    _moveTimer?.cancel();
    for (final state in _states.values) {
      state.stop();
    }
    if (_ownsClient) _client.close();
    super.dispose();
  }
}
