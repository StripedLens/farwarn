// client/lib/services/map_layers/radar_player.dart
// Loads and plays radar. It starts still. Playing loads older pictures from newest to oldest, and each joins the loop when
// it starts again. The picture on screen stays until the next one is ready, so nothing fades or blinks.

import 'dart:async';

import 'package:flutter/foundation.dart';

import 'map_layer_http.dart';
import 'map_layer_models.dart';
import 'radar_source.dart';

class RadarPlayer extends ChangeNotifier {
  static const Duration step = Duration(milliseconds: 500);
  static const Duration holdLast = Duration(milliseconds: 1500);

  List<DateTime> _times = const [];
  final Map<DateTime, (MapPicture, RadarArea)> _pictures = {};

  /// Times NOAA lists without any data.
  final Set<DateTime> _missing = {};
  RadarArea? _area;
  double _zoom = 0;
  DateTime? _shownTime;
  MapPicture? _shown;
  bool _outside = false;
  bool _playing = false;
  bool _disposed = false;
  Timer? _timer;
  LayerRequest Function()? _request;
  Completer<void>? _olderStop;
  int _generation = 0;

  List<DateTime> get times => _times;
  bool get playing => _playing;
  bool get canPlay => _times.length > 1;

  /// The map is somewhere NOAA's radar doesn't cover.
  bool get outside => _outside;
  DateTime? get newest => _times.lastOrNull;
  DateTime? get shownTime => _shownTime;

  /// What to draw. After the map moves, this is the old picture in its old place until a new one arrives.
  MapPicture? get shown => _shown;

  List<DateTime> get _ready => [
        for (final t in _times)
          if (_pictures.containsKey(t)) t
      ];

  /// Older pictures are still on their way.
  bool get loadingOlder =>
      _playing &&
      _ready.length < _times.where((t) => !_missing.contains(t)).length;

  int get index {
    final i = _shownTime == null ? -1 : _times.indexOf(_shownTime!);
    return i < 0 ? _times.length - 1 : i;
  }

  /// Whether the pictures still cover [view] at the right detail.
  bool covers(GeoArea view, double zoom) => _outside
      ? RadarRegion.forView(view) == null
      : _area != null && _area!.view.contains(view) && (zoom - _zoom).abs() < 1;

  /// Gets the list of pictures and the newest one. [request] is asked for again when older pictures are needed.
  Future<void> load(
      GeoArea view, double zoom, LayerRequest Function() request) async {
    _request = request;
    final mine = ++_generation;
    bool replaced() => _disposed || mine != _generation;
    _stopOlder();
    final area = RadarArea.of(view.withMargin(0.25), zoom);
    if (area == null || area.region != _area?.region) {
      _pictures.clear();
      _times = const [];
      _shown = null;
      _shownTime = null;
    }
    _area = area;
    _zoom = zoom;
    _outside = area == null;
    if (area == null) {
      pause();
      _changed();
      return;
    }
    final asked = request();
    final times = pickRadarTimes(parseRadarTimes(
        await asked.get(radarTimesUrl(area.region), accept: 'text/xml')));
    while (times.isNotEmpty && !await _loadPicture(times.last, area, asked)) {
      if (replaced()) return;
      times.removeLast();
    }
    if (replaced()) return;
    if (times.isEmpty) throw const FormatException('No radar pictures');
    final wasNewest = _shownTime == null || _shownTime == newest;
    _pictures.removeWhere((t, _) => !times.contains(t));
    _missing.removeWhere((t) => t.isBefore(times.first));
    _times = times;
    if (wasNewest || !_showTime(_shownTime!)) _showTime(times.last);
    if (_playing) unawaited(_loadOlder());
    _changed();
  }

  /// Returns false when NOAA has no data for that time.
  Future<bool> _loadPicture(
      DateTime time, RadarArea area, LayerRequest request) async {
    if (_missing.contains(time)) return false;
    if (identical(_pictures[time]?.$2, area)) return true;
    final picture =
        await loadMapPicture(radarPictureUrl(area, time), area.view, request);
    // There is always rain somewhere on the mainland, so a blank picture is checked there
    if (picture.blank &&
        area.region == RadarRegion.conus &&
        (await loadMapPicture(
                radarProbeUrl(time), RadarRegion.conus.box, request))
            .blank) {
      _missing.add(time);
      return false;
    }
    if (identical(area, _area)) _pictures[time] = (picture, area);
    return true;
  }

  Future<void> _loadOlder() async {
    final request = _request;
    final area = _area;
    if (request == null || area == null) return;
    _stopOlder();
    final stop = _olderStop = Completer<void>();
    final asked = LayerRequest(request().client, stop.future);
    for (final time in _times.reversed.skip(1)) {
      if (stop.isCompleted || !_playing) return;
      try {
        await _loadPicture(time, area, asked);
      } catch (e) {
        if (stop.isCompleted) return;
        if (kDebugMode) debugPrint('One radar picture was skipped: $e');
      }
      _changed();
    }
  }

  void _stopOlder() {
    if (_olderStop?.isCompleted == false) _olderStop!.complete();
    _olderStop = null;
  }

  bool _showTime(DateTime time) {
    final picture = _pictures[time];
    if (picture == null) return false;
    _shownTime = time;
    _shown = picture.$1;
    return true;
  }

  void play() {
    if (_playing || !canPlay || _disposed) return;
    _playing = true;
    _timer?.cancel();
    _timer = Timer(step, _advance);
    unawaited(_loadOlder());
    _changed();
  }

  void pause() {
    if (!_playing) return;
    _halt();
    _changed();
  }

  /// Stops everything, such as when the map is hidden. The newest picture is shown again later.
  void stop() {
    _generation++;
    _halt();
    if (newest case final time?) _showTime(time);
    _changed();
  }

  /// Forgets everything, when the layer is turned off.
  void clear() {
    stop();
    _pictures.clear();
    _missing.clear();
    _times = const [];
    _area = null;
    _outside = false;
    _shown = null;
    _shownTime = null;
    _changed();
  }

  void show(int index) {
    if (index < 0 || index >= _times.length) return;
    _halt();
    final time = _times[index];
    final area = _area;
    final request = _request;
    if (!_showTime(time) && area != null && request != null) {
      final stop = _olderStop = Completer<void>();
      unawaited(
          _loadPicture(time, area, LayerRequest(request().client, stop.future))
              .then((loaded) {
        if (loaded && !stop.isCompleted && _showTime(time)) _changed();
      }, onError: (_) {}));
    }
    _changed();
  }

  void _halt() {
    _timer?.cancel();
    _timer = null;
    _playing = false;
    _stopOlder();
  }

  /// One step of the loop over the pictures that are ready.
  void _advance() {
    if (!_playing) return;
    final ready = _ready;
    if (ready.length > 1) {
      final at = _shownTime == null ? -1 : ready.indexOf(_shownTime!);
      _showTime(ready[(at + 1) % ready.length]);
    }
    _timer = Timer(_shownTime == ready.lastOrNull ? holdLast : step, _advance);
    _changed();
  }

  void _changed() {
    if (!_disposed) notifyListeners();
  }

  @override
  void dispose() {
    _generation++;
    _disposed = true;
    _halt();
    super.dispose();
  }
}
