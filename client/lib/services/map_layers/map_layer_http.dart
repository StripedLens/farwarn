// client/lib/services/map_layers/map_layer_http.dart
// Requests for map layers and tiles. Layers ask their sources directly, so they add nothing to FarWarn's server.

import 'dart:async';
import 'dart:convert';
import 'dart:typed_data';

import 'package:flutter/foundation.dart';
import 'package:flutter_map/flutter_map.dart';
import 'package:http/http.dart' as http;
import 'package:http/retry.dart';

/// Sources only learn which app is asking, never who.
const String mapUserAgent = 'com.stripedlens.farwarn';

class LayerRequestException implements Exception {
  final int status;
  final Duration? retryAfter;
  const LayerRequestException(this.status, [this.retryAfter]);

  @override
  String toString() => 'HTTP $status';
}

/// Loads text for one layer. Stops when [aborted] completes.
class LayerRequest {
  final http.Client client;
  final Future<void> aborted;

  const LayerRequest(this.client, this.aborted);

  static const int _maxBytes = 15 * 1024 * 1024;

  Future<String> get(
    Uri uri, {
    Duration timeout = const Duration(seconds: 20),
    String accept = 'application/json',
  }) async {
    final stop = Completer<void>();
    void stopNow() {
      if (!stop.isCompleted) stop.complete();
    }

    unawaited(aborted.then((_) => stopNow()));
    final request = http.AbortableRequest('GET', uri, abortTrigger: stop.future)
      ..headers['User-Agent'] = mapUserAgent
      ..headers['Accept'] = accept;
    Future<String> send() async {
      final response = await client.send(request);
      if (response.statusCode != 200) {
        final wait = int.tryParse(response.headers['retry-after'] ?? '');
        stopNow();
        throw LayerRequestException(response.statusCode,
            wait == null ? null : Duration(seconds: wait.clamp(0, 3600)));
      }
      final bytes = BytesBuilder(copy: false);
      await for (final part in response.stream) {
        bytes.add(part);
        if (bytes.length > _maxBytes) {
          throw const FormatException('Reply too large');
        }
      }
      return utf8.decode(bytes.takeBytes(), allowMalformed: true);
    }

    try {
      return await send().timeout(timeout);
    } finally {
      stopNow();
    }
  }
}

/// Lets at most [max] requests start in any [window]. Later ones wait their turn.
class RequestLimiter {
  final int max;
  final Duration window;
  final DateTime Function() _now;
  final List<DateTime> _started = [];

  RequestLimiter(this.max,
      {this.window = const Duration(minutes: 1), DateTime Function()? now})
      : _now = now ?? DateTime.now;

  int get startedInWindow {
    final cutoff = _now().subtract(window);
    _started.removeWhere((t) => !t.isAfter(cutoff));
    return _started.length;
  }

  /// Returns false if [aborted] completed before there was room.
  Future<bool> take([Future<void>? aborted]) async {
    var stopped = false;
    unawaited(aborted?.then((_) => stopped = true));
    // Lets an abort that already happened be seen
    await null;
    while (!stopped) {
      if (startedInWindow < max) {
        _started.add(_now());
        return true;
      }
      final wait = _started.first.add(window).difference(_now()) +
          const Duration(milliseconds: 5);
      final turn = Completer<void>();
      final timer = Timer(wait, turn.complete);
      await Future.any([turn.future, if (aborted != null) aborted]);
      timer.cancel();
    }
    return false;
  }
}

class _LimitedClient extends http.BaseClient {
  final http.Client _inner;
  final RequestLimiter _limiter;
  _LimitedClient(this._inner, this._limiter);

  @override
  Future<http.StreamedResponse> send(http.BaseRequest request) async {
    final aborted = request is http.Abortable ? request.abortTrigger : null;
    if (!await _limiter.take(aborted)) {
      throw http.RequestAbortedException(request.url);
    }
    return _inner.send(request);
  }

  @override
  void close() => _inner.close();
}

/// Where map pictures are kept on the phone. Tests replace it.
MapCachingProvider? mapTileCache;

MapCachingProvider _tileCache() => mapTileCache ??=
    BuiltInMapCachingProvider.getOrCreateInstance(maxCacheSize: 100000000);

/// Loads map pictures. One is shared by all layers, because a layer would otherwise make a new one at every redraw.
TileProvider? _basemapTiles;
TileProvider basemapTileProvider() => _basemapTiles ??= NetworkTileProvider(
      httpClient: RetryClient(http.Client()),
      cachingProvider: _tileCache(),
    );

/// RainViewer allows 100 requests a minute. Staying below leaves room for its list of pictures.
final RequestLimiter radarLimiter = RequestLimiter(80);

TileProvider? _radarTiles;
TileProvider radarTileProvider() => _radarTiles ??= NetworkTileProvider(
      httpClient: _LimitedClient(http.Client(), radarLimiter),
      cachingProvider: _tileCache(),
    );

@visibleForTesting
http.Client limitedClientForTest(http.Client inner, RequestLimiter limiter) =>
    _LimitedClient(inner, limiter);
