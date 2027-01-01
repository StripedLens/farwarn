// client/lib/services/map_layers/map_layer_controller.dart
// Owns every timer and request of the map layers. Nothing runs unless the map is visible: the Map tab is open, the app is
// in front, and no other page covers it.

import 'dart:async';
import 'dart:math' as math;

import 'package:flutter/foundation.dart';
import 'package:http/http.dart' as http;
import 'package:latlong2/latlong.dart';

import '../../models/tropical_system.dart';
import '../api_service.dart';
import 'flight_source.dart';
import 'flood_source.dart';
import 'map_geometry.dart';
import 'map_history.dart';
import 'map_layer_http.dart';
import 'map_layer_models.dart';
import 'map_layer_sources.dart';
import 'map_preferences.dart';
import 'radar_player.dart';
import 'radar_source.dart';
import 'tornado_sources.dart';

class _LayerState {
  LayerData? data;

  /// The area [data] covers, or the one being loaded.
  GeoArea? area;
  GeoArea? loadingArea;
  Completer<void>? loading;
  DateTime? loadedAt;
  DateTime? nextTry;
  int failures = 0;
  Object? error;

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
    error = null;
  }
}

class MapLayerController extends ChangeNotifier {
  /// The most points drawn for one layer.
  static const int maxShown = 300;
  static const Duration moveDelay = Duration(milliseconds: 500);

  /// Flights and the moving radar stop when nobody has touched the map for this long.
  static const Duration idleAfter = Duration(minutes: 10);
  static const Duration radarEvery = Duration(minutes: 2);

  /// A radar picture older than this isn't shown.
  static const Duration radarMaxAge = Duration(hours: 1);

  /// Live layers that would mislead next to past data.
  static const Set<MapLayerId> liveOnly = {
    MapLayerId.radar,
    MapLayerId.flights,
    MapLayerId.tornadoAlerts,
    MapLayerId.stormRotation,
    MapLayerId.tornadoReports,
    MapLayerId.tornadoOutlook,
  };
  static const Set<MapLayerId> _nationwide = {
    MapLayerId.tornadoAlerts,
    MapLayerId.stormRotation,
    MapLayerId.tornadoReports,
    MapLayerId.tornadoOutlook,
  };

  /// Hurricane data older than this isn't shown.
  static const Duration stormMaxAge = Duration(hours: 12);

  final DateTime Function() _now;
  final http.Client _client;
  final bool _ownsClient;
  late final HotspotSource _hotspots = HotspotSource(now: _now);
  final Future<Map<String, dynamic>?> Function(String path) _ownServer;
  final Future<Map<String, dynamic>?> Function(String path) _ownServerOrError;
  final IemQueue _iem = IemQueue();
  late final FlightSource flights = FlightSource(_ownServerOrError, now: _now);
  final FlightMotion _motion = FlightMotion();
  final TornadoOutlookSource _outlook = TornadoOutlookSource();
  final FloodSource _flood = FloodSource();
  late final MapHistory history = MapHistory(_client, _now,
      PastTornadoes(_iem, _serverAddress, now: _now), _historyChanged);
  final Future<String> Function() _serverAddress;
  late final Map<MapLayerId, MapLayerSource> _sources = {
    for (final s in <MapLayerSource>[
      AreaAlertSource(now: _now),
      StormModelSource(_ownServer),
      TornadoAlertSource(now: _now),
      StormRotationSource(_ownServer),
      TornadoReportSource(_iem, now: _now),
      _outlook,
      _flood,
      _hotspots,
      RiverSource(now: _now),
      BuoySource(),
      TideSource(now: _now),
      flights,
    ])
      s.id: s,
  };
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
  Timer? _idleTimer;
  bool _idle = false;
  final RadarPlayer player = RadarPlayer();
  List<TropicalSystem> _tropical = const [];
  DateTime? _tropicalAt;

  /// Changes with the data, so the map knows when to redraw.
  int revision = 0;

  /// [ownServer] asks FarWarn's server, and [serverAddress] is where it is. Everything else goes straight to its source.
  MapLayerController({
    http.Client? client,
    DateTime Function()? now,
    Future<Map<String, dynamic>?> Function(String path)? ownServer,
    Future<String> Function()? serverAddress,
  })  : _ownServer = ownServer ?? ApiService.getJson,
        _ownServerOrError = ownServer ?? ApiService.getJsonOrError,
        _serverAddress = serverAddress ?? ApiService.getBaseUrl,
        _client = client ?? http.Client(),
        _ownsClient = client == null,
        _now = now ?? DateTime.now {
    MapPreferences.stormStrength.addListener(_strengthChanged);
  }

  void _strengthChanged() {
    revision++;
    _changed();
  }

  void _historyChanged() {
    revision++;
    _changed();
  }

  bool get running => _running;
  int get activeCount => _on.length;
  bool isOn(MapLayerId id) => _on.contains(id);
  int get hotspotHours => _hotspots.hours;

  /// 1 is today, 2 tomorrow.
  int get outlookDay => _outlook.day;

  /// Nobody has touched the map for a while.
  bool get idle => _idle;
  bool get flightsPaused =>
      _idle &&
      isOn(MapLayerId.flights) &&
      !_hiddenByHistory(MapLayerId.flights);

  bool _hiddenByHistory(MapLayerId id) => history.on && liveOnly.contains(id);

  /// Someone is using the map.
  void touched() {
    if (!_running) return;
    _idleTimer?.cancel();
    _idleTimer = Timer(idleAfter, () {
      _idle = true;
      player.pause();
      _states[MapLayerId.flights]!.stop();
      _changed();
    });
    if (!_idle) return;
    _idle = false;
    _sync();
    _changed();
  }

  void setHistory(bool on) {
    if (history.on == on) return;
    if (_view case final view?) history.setView(view, _zoom);
    history.setOn(on);
    if (on) {
      player.stop();
      for (final id in liveOnly) {
        _states[id]!.stop();
      }
    }
    _sync();
  }

  DateTime get now => _now();

  /// Whether layers may load. Turning it off stops everything at once.
  void setRunning(bool value) {
    if (_running == value || _disposed) return;
    _running = value;
    if (_view case final view?) history.setView(view, _zoom);
    history.setRunning(value);
    if (value) {
      touched();
    } else {
      _idle = false;
      _idleTimer?.cancel();
      _timer?.cancel();
      _moveTimer?.cancel();
      _moveTimer = null;
      player.stop();
      for (final state in _states.values) {
        state.stop();
      }
    }
    _sync();
    _changed();
  }

  void setOn(MapLayerId id, bool value) {
    if (value ? !_on.add(id) : !_on.remove(id)) return;
    revision++;
    if (!value) {
      _states[id]!.forget();
      if (id == MapLayerId.radar) player.clear();
      if (id == MapLayerId.floodZones) _flood.picture = null;
    }
    // Model tracks are only shown with the official forecast
    if (id == MapLayerId.stormModels && value) setOn(MapLayerId.storms, true);
    if (id == MapLayerId.storms && !value) {
      setOn(MapLayerId.stormModels, false);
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

  void setOutlookDay(int day) {
    if (_outlook.day == day) return;
    _outlook.day = day;
    _states[MapLayerId.tornadoOutlook]!.forget();
    revision++;
    _sync();
    _changed();
  }

  /// Hurricanes come with the alerts, so they need no requests of their own.
  void setTropical(List<TropicalSystem> systems, DateTime? at) {
    if (identical(systems, _tropical) && at == _tropicalAt) return;
    final before = _hasStorm;
    _tropical = systems;
    _tropicalAt = at;
    revision++;
    if (before != _hasStorm) {
      if (!_hasStorm) _states[MapLayerId.stormModels]!.forget();
      _sync();
    }
    _changed();
  }

  bool get _tropicalFresh =>
      _tropicalAt != null && _now().difference(_tropicalAt!) < stormMaxAge;

  bool get _hasStorm =>
      _tropicalFresh && _tropical.any((s) => !s.isDisturbance);

  /// Layers that need no data of their own, or none right now.
  bool _nothingToLoad(MapLayerId id) => switch (id) {
        MapLayerId.storms || MapLayerId.outlooks => true,
        MapLayerId.stormModels => !_hasStorm,
        MapLayerId.flights when _idle => true,
        _ => _hiddenByHistory(id),
      };

  /// Called while the map moves. Requests wait until it has been still for a moment.
  void setView(GeoArea view, double zoom) {
    if (_view == view && _zoom == zoom) return;
    final first = _view == null;
    _view = view;
    _zoom = zoom;
    if (!_running || _on.isEmpty && !history.on) return;
    if (first) {
      history.setView(view, zoom);
      _sync();
      return;
    }
    _moveTimer?.cancel();
    _moveTimer = Timer(moveDelay, () {
      _moveTimer = null;
      history.setView(_view!, _zoom);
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
    if (source == null) return player.covers(_view!, _zoom);
    if (area == null || !area.contains(_view!)) return false;
    // Zoomed in on part of an incomplete answer: ask for that part
    return data == null ||
        !data.truncated ||
        area.size <= source.areaFor(_view!).size * 4;
  }

  DateTime _dueAt(MapLayerId id, _LayerState state) {
    final due = _wantedAt(id, state);
    final least = _sources[id]?.notBefore;
    return least != null && least.isAfter(due) ? least : due;
  }

  DateTime _wantedAt(MapLayerId id, _LayerState state) {
    final now = _now();
    if (state.failures > 0) return state.nextTry ?? now;
    final source = _sources[id];
    if (state.loadedAt == null || !_covers(state.area, source, state.data)) {
      return now;
    }
    return state.loadedAt!.add(source?.every ?? radarEvery);
  }

  void _sync() {
    _timer?.cancel();
    _timer = null;
    if (!_running || _disposed || _view == null) return;
    // While the map moves, only its end counts
    if (_moveTimer != null) return;
    DateTime? next;
    for (final id in _on) {
      if (_nothingToLoad(id)) continue;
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
    try {
      if (source == null) {
        await player.load(view, _zoom, () => request);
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
        ..error = null
        ..nextTry = null;
      revision++;
    } else {
      state.failures++;
      state.error = error;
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

  /// Items of a layer that are in [bounds], at most [maxShown], the strongest first.
  List<MapItem> itemsIn(MapLayerId id, GeoArea bounds) {
    final source = _sources[id];
    final data = _states[id]!.data;
    if (!isOn(id) || source == null || data == null || _view == null) {
      return const [];
    }
    if (_tooFarOut(source) || _hiddenByHistory(id) || _tooOld(id)) {
      return const [];
    }
    if (_nothingToLoad(id) && id != MapLayerId.flights) return const [];
    if (_nationwide.contains(id)) return _strongest(_kept(id), bounds).$1;
    return data.items
        .where((i) =>
            i.polygons.isNotEmpty ||
            i.line.isNotEmpty && !_oldRun(i) ||
            i.line.isEmpty && bounds.containsPoint(i.point))
        .take(maxShown)
        .toList(growable: false);
  }

  /// A tornado layer's items that haven't ended and match the chosen storm strength.
  List<MapItem> _kept(MapLayerId id) {
    final now = _now();
    final least = MapPreferences.stormStrength.value.index;
    return [
      for (final i in _states[id]!.data?.items ?? const <MapItem>[])
        if (i.until?.isAfter(now) ?? true)
          if (i.mark!.kind != TornadoKind.storm || i.mark!.level >= least) i,
    ];
  }

  static final Expando<GeoArea> _boxes = Expando();

  static GeoArea _boxOf(MapItem item) =>
      _boxes[item] ??= boundsOf(item.polygons.isNotEmpty
          ? item.polygons.expand((a) => a.outerRing)
          : item.line.isNotEmpty
              ? item.line
              : [item.point]);

  /// What's in view, and how many more there are than can be drawn.
  static (List<MapItem>, int) _strongest(List<MapItem> items, GeoArea bounds) {
    final inView = [
      for (final i in items)
        if (_boxOf(i) case final box
            when box.east >= bounds.west &&
                box.west <= bounds.east &&
                box.north >= bounds.south &&
                box.south <= bounds.north)
          i,
    ]..sort((a, b) => b.mark!.rank.compareTo(a.mark!.rank));
    return (
      inView.take(maxShown).toList(growable: false),
      math.max(0, inView.length - maxShown)
    );
  }

  /// Everything the tornado layers show, live or past.
  List<MapItem> tornadoesIn(GeoArea bounds) => history.on
      ? [
          for (final (_, items) in history.items)
            ..._strongest(items, bounds).$1,
        ]
      : [for (final id in _nationwide) ...itemsIn(id, bounds)];

  /// Said when a past layer has more in view than can be drawn.
  String historyStatus(HistoryPart part) {
    final text = history.statusOf(part);
    final items =
        history.items.where((e) => e.$1 == part).firstOrNull?.$2 ?? const [];
    return _view == null || _strongest(items, _view!).$2 == 0
        ? text
        : '$text Showing the strongest $maxShown here. Zoom in for more.';
  }

  /// Where an aircraft is right now.
  FlightPose poseOf(MapItem flight) {
    final now = _now();
    _motion.update(_states[MapLayerId.flights]!.data?.items ?? const [], now);
    return _motion.poseOf(flight, now);
  }

  MapPicture? get floodPicture =>
      isOn(MapLayerId.floodZones) && _view != null && !_tooFarOut(_flood)
          ? _flood.picture
          : null;

  /// The flood zone at a spot. Null when the layer is off or FEMA has none there.
  Future<MapItem?> floodZoneAt(LatLng point) async =>
      isOn(MapLayerId.floodZones) && !_tooFarOut(_flood)
          ? _flood.zoneAt(
              point, LayerRequest(_client, Completer<void>().future))
          : null;

  bool _tooOld(MapLayerId id) {
    final limit = _sources[id]?.hideAfter;
    final at = _states[id]!.loadedAt;
    return limit != null && at != null && _now().difference(at) > limit;
  }

  bool _oldRun(MapItem track) =>
      _now().difference(track.time!) > StormModelSource.maxAge;

  /// Hurricanes, or areas where one may form, if their layer is on.
  List<TropicalSystem> get tropicalShown => !_tropicalFresh
      ? const []
      : [
          for (final s in _tropical)
            if (isOn(s.isDisturbance ? MapLayerId.outlooks : MapLayerId.storms))
              s,
        ];

  Future<MapItemDetails?> detailsFor(MapItem item) async {
    try {
      return await _sources[item.layer]
          ?.detailsFor(item, LayerRequest(_client, Completer<void>().future));
    } catch (_) {
      return null;
    }
  }

  // --- Radar ---

  bool get showsRadar =>
      isOn(MapLayerId.radar) && !_hiddenByHistory(MapLayerId.radar);

  /// The picture to draw. Null while nothing is known, and when the last one is too old to trust.
  MapPicture? get radarPicture =>
      showsRadar && !radarTooOld ? player.shown : null;

  bool get radarTooOld {
    final newest = player.newest;
    return newest != null && _now().difference(newest) > radarMaxAge;
  }

  // --- Text for the panel ---

  bool isLoading(MapLayerId id) => _states[id]!.loading != null;
  bool hasFailed(MapLayerId id) => _states[id]!.failures > 0;

  /// The model tracks that are recent enough to show.
  List<MapItem> get modelTracks =>
      itemsIn(MapLayerId.stormModels, GeoArea.world);

  String _tropicalStatus(MapLayerId id) {
    final at = _tropicalAt;
    if (at == null) return 'Waiting for the next alert check';
    final age = timeAgo(at, _now());
    if (!_tropicalFresh) return 'Unavailable. Last updated $age.';
    final areas = id == MapLayerId.outlooks;
    final n = _tropical.where((s) => s.isDisturbance == areas).length;
    if (n == 0) return areas ? 'None right now' : 'No named storms right now';
    return areas
        ? '$n ${n == 1 ? 'area' : 'areas'}. Updated $age.'
        : '$n ${n == 1 ? 'storm' : 'storms'}. Updated $age.';
  }

  String _radarStatus() {
    final newest = player.newest;
    if (player.outside) return 'NOAA\'s radar covers only the US.';
    if (newest == null || radarTooOld) {
      return hasFailed(MapLayerId.radar) || newest != null
          ? 'Unavailable right now. Trying again soon.'
          : 'Loading…';
    }
    final age = timeAgo(newest, _now());
    return hasFailed(MapLayerId.radar)
        ? 'Can\'t update. Showing the picture from $age.'
        : 'Picture from $age';
  }

  static const Map<MapLayerId, String> _none = {
    MapLayerId.tornadoAlerts: 'No tornado warnings or watches right now.',
    MapLayerId.stormRotation: 'No rotating storms right now.',
    MapLayerId.tornadoReports: 'No reports in the last 24 hours, and no '
        'surveyed paths in the last 7 days.',
    MapLayerId.tornadoOutlook: 'No area has a 2% or higher tornado chance.',
  };

  String _nationwideStatus(MapLayerId id) {
    final state = _states[id]!;
    if (state.loadedAt == null) {
      return state.failures > 0 ? 'Not available right now.' : 'Loading…';
    }
    final age = timeAgo(state.loadedAt!, _now());
    if (_tooOld(id)) return 'Not available right now. Last updated $age.';
    if (state.failures > 0) return 'Couldn\'t update. Showing data from $age.';
    final items = _kept(id);
    final hidden = _view == null ? 0 : _strongest(items, _view!).$2;
    final filtered = id == MapLayerId.stormRotation &&
        items.isEmpty &&
        MapPreferences.stormStrength.value == StormStrength.strong;
    return [
      if (items.isEmpty)
        filtered ? 'No storms with strong rotation right now.' : _none[id]!,
      if (state.data!.note != null) state.data!.note!,
      'Updated $age.',
      if (hidden > 0) 'Showing the strongest $maxShown here. Zoom in for more.',
    ].join(' ');
  }

  String? _flightStatus() {
    if (_idle) return 'Paused. Touch the map to resume.';
    final error = _states[MapLayerId.flights]!.error;
    if (error is! LayerRequestException || error.status != 429) return null;
    return flights.throughServer
        ? 'The free flight requests are used up for now. Trying again later.'
        : 'Today\'s free flight requests are used up. For more, an admin can '
            'add a FlyItalyADSB key in Settings > Map.';
  }

  String statusOf(MapLayerId id) {
    if (_hiddenByHistory(id)) return 'Hidden in History';
    if (id == MapLayerId.radar) return _radarStatus();
    if (_nationwide.contains(id)) return _nationwideStatus(id);
    if (id == MapLayerId.flights) {
      if (_flightStatus() case final text?) return text;
    }
    if (id == MapLayerId.floodZones) {
      final state = _states[id]!;
      if (_view != null && _tooFarOut(_flood)) {
        return 'Zoom in to see flood zones';
      }
      return state.failures > 0
          ? 'FEMA\'s flood map didn\'t answer. Trying again soon.'
          : state.loadedAt == null
              ? 'Loading flood zones…'
              : 'Tap the map for a zone\'s meaning.';
    }
    if (id == MapLayerId.storms || id == MapLayerId.outlooks) {
      return _tropicalStatus(id);
    }
    if (id == MapLayerId.stormModels) {
      if (_nothingToLoad(id)) return 'No named storms right now';
      final n = modelTracks.length;
      if (n > 0) return '$n tracks from different models';
      return isLoading(id) ? 'Loading…' : 'Model tracks unavailable';
    }
    final state = _states[id]!;
    final source = _sources[id];
    if (source != null && _view != null && _tooFarOut(source)) {
      return 'Zoom in to see them';
    }
    final age =
        state.loadedAt == null ? null : timeAgo(state.loadedAt!, _now());
    if (state.failures > 0) {
      return age == null || _tooOld(id)
          ? 'Can\'t load right now. Trying again soon.'
          : 'Can\'t update. Showing data from $age.';
    }
    if (age == null) return state.loading != null ? 'Loading…' : 'Waiting';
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
    _idleTimer?.cancel();
    MapPreferences.stormStrength.removeListener(_strengthChanged);
    history.dispose();
    player.dispose();
    for (final state in _states.values) {
      state.stop();
    }
    if (_ownsClient) _client.close();
    super.dispose();
  }
}
