// client/lib/services/map_layers/radar_player.dart
// Plays the last hour of radar. It starts still, and only playing loads the other pictures.

import 'dart:async';

import 'package:flutter/foundation.dart';

import 'map_layer_sources.dart';

class RadarPlayer extends ChangeNotifier {
  /// Ten minutes apart, so seven cover an hour.
  static const int frameCount = 7;
  static const Duration step = Duration(milliseconds: 500);
  static const Duration holdLast = Duration(milliseconds: 1500);

  /// A picture that takes longer is skipped, and tried again on the next round.
  static const Duration longestWait = Duration(seconds: 12);
  static const Duration _look = Duration(milliseconds: 200);

  List<RadarFrame> _frames = const [];
  RadarFrame? _shown;
  bool _playing = false;
  bool _waiting = false;
  bool _disposed = false;
  Duration _waited = Duration.zero;
  Timer? _timer;
  final Map<String, ({int tiles, int loading})> _tiles = {};

  List<RadarFrame> get frames => _frames;
  bool get canPlay => _frames.length > 1;
  bool get playing => _playing;

  /// The next picture is still loading.
  bool get waiting => _waiting;

  RadarFrame? get shown => _shown ?? (_frames.isEmpty ? null : _frames.last);
  int get index {
    final i = _frames.indexWhere((f) => f.tiles == shown?.tiles);
    return i < 0 ? _frames.length - 1 : i;
  }

  void setFrames(List<RadarFrame> all) {
    _frames =
        all.length <= frameCount ? all : all.sublist(all.length - frameCount);
    if (!_frames.any((f) => f.tiles == _shown?.tiles)) _shown = null;
    if (!canPlay) stop();
    if (!_disposed) notifyListeners();
  }

  void play() {
    if (_playing || !canPlay || _disposed) return;
    _playing = true;
    _waited = Duration.zero;
    _schedule(Duration.zero);
    notifyListeners();
  }

  void pause() {
    if (!_playing) return;
    _halt();
    notifyListeners();
  }

  /// Stops, and goes back to the newest picture.
  void stop() {
    if (!_playing && _shown == null) return;
    _halt();
    _shown = null;
    if (!_disposed) notifyListeners();
  }

  void show(int index) {
    if (index < 0 || index >= _frames.length) return;
    _halt();
    _shown = _frames[index];
    notifyListeners();
  }

  void _halt() {
    _timer?.cancel();
    _timer = null;
    _playing = false;
    _waiting = false;
  }

  void _schedule(Duration wait) {
    _timer?.cancel();
    _timer = Timer(wait, _advance);
  }

  void _advance() {
    if (!_playing) return;
    final next = (index + 1) % _frames.length;
    if (!isReady(_frames[next]) && _waited < longestWait) {
      _waited += _look;
      // Short waits aren't worth a message
      if (!_waiting && _waited > step) {
        _waiting = true;
        notifyListeners();
      }
      _schedule(_look);
      return;
    }
    _waited = Duration.zero;
    _waiting = false;
    _shown = _frames[next];
    _schedule(next == _frames.length - 1 ? holdLast : step);
    notifyListeners();
  }

  // --- What the map has loaded ---

  bool isReady(RadarFrame frame) {
    final t = _tiles[frame.tiles];
    return t != null && t.tiles > 0 && t.loading == 0;
  }

  /// Called by the tiles of a picture as they come, load and go.
  void countTiles(String picture, {int tiles = 0, int loading = 0}) {
    final old = _tiles[picture] ?? (tiles: 0, loading: 0);
    final now = (tiles: old.tiles + tiles, loading: old.loading + loading);
    if (now.tiles <= 0) {
      _tiles.remove(picture);
    } else {
      _tiles[picture] = now;
    }
  }

  @override
  void dispose() {
    _disposed = true;
    _halt();
    super.dispose();
  }
}
