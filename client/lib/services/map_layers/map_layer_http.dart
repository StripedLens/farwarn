// client/lib/services/map_layers/map_layer_http.dart
// Requests for map layers and tiles. Layers ask their sources directly, so they add nothing to FarWarn's server.

import 'dart:async';
import 'dart:convert';
import 'dart:typed_data';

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
    void Function(Map<String, String> headers)? onHeaders,
  }) async =>
      utf8.decode(
          await getBytes(uri,
              timeout: timeout, accept: accept, onHeaders: onHeaders),
          allowMalformed: true);

  Future<Uint8List> getBytes(
    Uri uri, {
    Duration timeout = const Duration(seconds: 20),
    String accept = '*/*',
    void Function(Map<String, String> headers)? onHeaders,
  }) async {
    final stop = Completer<void>();
    void stopNow() {
      if (!stop.isCompleted) stop.complete();
    }

    unawaited(aborted.then((_) => stopNow()));
    final request = http.AbortableRequest('GET', uri, abortTrigger: stop.future)
      ..headers['User-Agent'] = mapUserAgent
      ..headers['Accept'] = accept;
    Future<Uint8List> send() async {
      final response = await client.send(request);
      onHeaders?.call(response.headers);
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
      return bytes.takeBytes();
    }

    try {
      return await send().timeout(timeout);
    } finally {
      stopNow();
    }
  }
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
