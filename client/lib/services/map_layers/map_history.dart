// client/lib/services/map_layers/map_history.dart
// The map's History: which time is shown, and the tornado layers loaded for it. It's always off when the map opens.

import 'dart:async';

import 'package:flutter/foundation.dart';
import 'package:http/http.dart' as http;
import 'package:intl/intl.dart';
import 'package:material_ui/material_ui.dart' show DateUtils;

import 'map_layer_http.dart';
import 'map_layer_models.dart';
import 'map_preferences.dart';
import 'tornado_sources.dart';

enum HistoryPart {
  warnings(
      'Warnings and emergencies', 'No tornado warnings ended in this time.'),
  watches('Watches', 'No tornado watches ended in this time.'),
  paths('Tornado paths', 'No tornado paths in this time.'),
  damage('Damage areas', 'No damage areas match a surveyed path.'),
  rotation('Radar rotation', 'None in this area.');

  final String label;
  final String empty;
  const HistoryPart(this.label, this.empty);
}

class _Part {
  List<MapItem>? items;
  String status = '';
  bool failed = false;
  Completer<void>? stop;

  void cancel() {
    if (stop?.isCompleted == false) stop!.complete();
    stop = null;
  }
}

class MapHistory {
  static const int maxDays = 31;
  static const double rotationMinZoom = 7;
  static const Duration _every = Duration(minutes: 10);

  final http.Client _client;
  final DateTime Function() _now;
  final PastTornadoes _sources;
  final VoidCallback _changed;
  final Map<HistoryPart, _Part> _parts = {
    for (final p in HistoryPart.values) p: _Part(),
  };

  bool _on = false;
  bool _running = false;
  Timer? _timer;

  /// Hours up to now, or null for chosen dates.
  int? hours = 24;

  /// The first and last day, in local time.
  (DateTime, DateTime)? dates;
  final Set<HistoryPart> shown = {
    HistoryPart.warnings,
    HistoryPart.watches,
    HistoryPart.paths,
  };
  GeoArea? _view;
  double _zoom = 0;
  GeoArea? _rotationFor;
  (DateTime, DateTime)? _window;

  MapHistory(this._client, this._now, this._sources, this._changed);

  bool get on => _on;
  bool isShown(HistoryPart part) => shown.contains(part);
  String statusOf(HistoryPart part) => _parts[part]!.status;
  bool hasFailed(HistoryPart part) => _parts[part]!.failed;

  Iterable<(HistoryPart, List<MapItem>)> get items sync* {
    if (!_on) return;
    for (final part in HistoryPart.values) {
      final found = _parts[part]!.items;
      if (shown.contains(part) && found != null) yield (part, found);
    }
  }

  /// What's wrong with the chosen days, or null.
  static String? problemWith(DateTime from, DateTime to, DateTime now) {
    final days = DateTime.utc(to.year, to.month, to.day)
            .difference(DateTime.utc(from.year, from.month, from.day))
            .inDays +
        1;
    if (from.isAfter(now) || to.isAfter(now)) {
      return 'Dates can\'t be in the future.';
    }
    if (from.year < 1950) return 'The earliest date is January 1, 1950.';
    if (days < 1) return 'The last date comes before the first.';
    if (days > maxDays) return 'Choose $maxDays days or fewer.';
    return null;
  }

  /// The time shown: whole local days for chosen dates, or up to now.
  (DateTime, DateTime) window(DateTime now) {
    final chosen = dates;
    if (hours != null || chosen == null) {
      return (now.subtract(Duration(hours: hours ?? 24)), now);
    }
    final (from, to) = chosen;
    final end = DateTime(to.year, to.month, to.day + 1);
    return (
      DateTime(from.year, from.month, from.day),
      end.isAfter(now) ? now : end
    );
  }

  /// "May 6 – 7, 2024", or "the last 24 hours".
  String get title {
    if (hours != null || dates == null) {
      return 'the ${(historyRanges[hours] ?? historyRanges[24]!).replaceFirst('L', 'l')}';
    }
    final (from, to) = dates!;
    final day = DateFormat('MMM d');
    final last = '${from.month == to.month ? to.day : day.format(to)}';
    if (DateUtils.isSameDay(from, to)) {
      return DateFormat('MMM d, y').format(from);
    }
    return from.year == to.year
        ? '${day.format(from)} – $last, ${to.year}'
        : '${DateFormat('MMM d, y').format(from)} – '
            '${DateFormat('MMM d, y').format(to)}';
  }

  void setOn(bool value) {
    if (_on == value) return;
    _on = value;
    if (value) {
      hours = MapPreferences.historyHours.value;
      _loadAll();
    } else {
      _forget();
    }
    _changed();
  }

  void setRange(int value) {
    hours = value;
    _loadAll();
  }

  void setDates(DateTime from, DateTime to) {
    dates = (from, to);
    hours = null;
    _loadAll();
  }

  void setShown(HistoryPart part, bool value) {
    if (value ? !shown.add(part) : !shown.remove(part)) return;
    final state = _parts[part]!;
    if (!value) {
      state.cancel();
    } else if (state.items == null) {
      _load(part);
    }
    _changed();
  }

  void retry(HistoryPart part) => _load(part);

  /// Nothing loads while the map can't be seen.
  void setRunning(bool value) {
    if (_running == value) return;
    _running = value;
    if (!value) {
      _timer?.cancel();
      _timer = null;
      for (final part in _parts.values) {
        part.cancel();
      }
    } else if (_on) {
      _refresh();
    }
  }

  void setView(GeoArea view, double zoom) {
    _view = view;
    _zoom = zoom;
    if (_on && _running && shown.contains(HistoryPart.rotation)) {
      _load(HistoryPart.rotation);
    }
  }

  void _forget() {
    _timer?.cancel();
    _timer = null;
    _window = null;
    _rotationFor = null;
    for (final part in _parts.values) {
      part
        ..cancel()
        ..items = null
        ..failed = false
        ..status = '';
    }
  }

  void _loadAll() {
    _forget();
    _window = window(_now());
    _refresh();
    _changed();
  }

  /// Loads what's missing, and everything again when a range up to now has become old.
  void _refresh() {
    if (!_on || !_running) return;
    final now = _now();
    if (hours != null && now.difference(_window!.$2) >= _every) {
      _window = window(now);
      _rotationFor = null;
      for (final part in shown) {
        _load(part);
      }
    } else {
      for (final part in shown) {
        final state = _parts[part]!;
        if (state.items == null && state.stop == null) _load(part);
      }
    }
    _timer?.cancel();
    _timer = hours == null ? null : Timer(_every, _refresh);
  }

  Future<void> _load(HistoryPart part) async {
    final window = _window;
    if (!_on || !_running || window == null) return;
    final state = _parts[part]!;
    var (from, to) = window;
    final view = _view;
    final now = _now();
    var extra = '';
    if (part == HistoryPart.rotation) {
      final ends = now.subtract(rotationDelay);
      if (!from.isBefore(ends)) {
        state
          ..items = const []
          ..status = 'Rotation not available yet. NOAA adds it about 4 days '
              'later.';
        _changed();
        return;
      }
      if (view == null || _zoom < rotationMinZoom) {
        state
          ..cancel()
          ..items = null
          ..status = 'Zoom in to see rotation.';
        _rotationFor = null;
        _changed();
        return;
      }
      if (_rotationFor?.contains(view) ?? false) return;
      _rotationFor = view.withMargin(0.25);
      if (to.isAfter(ends)) {
        to = ends;
        extra =
            ' Data ends about ${DateFormat('MMMM d').format(to.toLocal())}.';
      }
    }
    state.cancel();
    final stop = state.stop = Completer<void>();
    state
      ..failed = false
      ..status = 'Loading…';
    _changed();
    final request = LayerRequest(_client, stop.future);
    try {
      final items = await switch (part) {
        HistoryPart.warnings => _sources.warnings(from, to, request),
        HistoryPart.watches => _sources.watches(from, to, request),
        HistoryPart.paths => _sources.paths(from, to, request),
        HistoryPart.damage => _sources.damage(from, to, request),
        HistoryPart.rotation =>
          _sources.rotation(from, to, _rotationFor!, request),
      };
      if (!identical(state.stop, stop)) return;
      final early = part == HistoryPart.warnings && from.year < 2002
          ? 'Warning outlines start in 2002. '
          : '';
      final where = part == HistoryPart.rotation ? 'in this area' : 'in the US';
      state
        ..items = items
        ..status =
            '$early${items.isEmpty ? part.empty : '${items.length} $where.'}'
                '$extra';
    } catch (e) {
      if (!identical(state.stop, stop)) return;
      if (kDebugMode) debugPrint('History ${part.name}: $e');
      if (part == HistoryPart.rotation) _rotationFor = null;
      state
        ..failed = true
        ..status = 'Not available right now.';
    }
    state.stop = null;
    _changed();
  }

  void dispose() {
    _on = false;
    _forget();
  }
}
