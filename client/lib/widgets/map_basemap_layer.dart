// client/lib/widgets/map_basemap_layer.dart
// Background maps: OpenFreeMap (street and dark) drawn on the phone, and USGS (satellite and terrain) pictures.

import 'dart:async';
import 'dart:convert';

import 'package:flutter/foundation.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_map_vector_tiles/flutter_map_vector_tiles.dart' as vt;
import 'package:http/http.dart' as http;

import '../theme.dart';
import '../services/map_layers/map_layer_http.dart';

enum MapBasemap {
  street('Street'),
  dark('Dark'),
  satellite('Satellite (US)'),
  terrain('Terrain (US)');

  final String label;
  const MapBasemap(this.label);

  /// Choices saved before 2.136 move to the nearest of today's maps.
  static MapBasemap? saved(String name) => switch (name) {
        'darkCanvas' => dark,
        'satelliteTopo' => satellite,
        _ => values.asNameMap()[name],
      };
}

/// The OpenFreeMap looks. `names` is only place names and borders, to put over satellite pictures.
enum MapStyleLook {
  street('liberty'),
  dark('dark'),
  names('dark');

  final String file;
  const MapStyleLook(this.file);
}

String _css(Color c) {
  final hex = (c.toARGB32() & 0xffffff).toRadixString(16).padLeft(6, '0');
  return '#$hex';
}

/// The dark style's place names are too faint to read behind weather, and names over pictures need an outline.
Map<String, dynamic> adjustMapStyle(
    Map<String, dynamic> style, MapStyleLook look) {
  if (look == MapStyleLook.street) return style;
  final namesOnly = look == MapStyleLook.names;
  final layers = <Map<String, dynamic>>[];
  for (final l in (style['layers'] as List).cast<Map<String, dynamic>>()) {
    final id = '${l['id']}';
    final layout = {...?l['layout'] as Map?};
    final isLabel = l['type'] == 'symbol' && layout['text-field'] != null;
    final isBorder = l['type'] == 'line' && id.startsWith('boundary');
    if (namesOnly && !isLabel && !isBorder) continue;
    final paint = {...?l['paint'] as Map?};
    if (isBorder) {
      paint['line-color'] = namesOnly
          ? 'rgba(255,255,255,0.65)'
          : _css(MapMarkColors.mapBoundary);
    } else if (isLabel) {
      layout.remove('icon-image'); // its pictures don't have this dot
      if (layout['text-size'] case final num size) {
        layout['text-size'] = size + 2;
      }
      paint.addAll({
        'text-color': namesOnly
            ? 'white'
            : _css(id.startsWith('place')
                ? MapMarkColors.mapLabel
                : MapMarkColors.mapLabelMinor),
        'text-halo-color': 'rgba(0,0,0,0.85)',
        'text-halo-width': 1.3,
        'text-halo-blur': 0,
      });
    }
    layers.add({...l, 'layout': layout, 'paint': paint});
  }
  return {...style, 'name': 'farwarn-${look.name}', 'layers': layers};
}

/// Changes the style as it arrives. The `look` part of the address only keeps the saved copies apart and isn't sent.
class _StyleClient extends http.BaseClient {
  final MapStyleLook look;
  final http.Client _inner = http.Client();
  _StyleClient(this.look);

  @override
  Future<http.StreamedResponse> send(http.BaseRequest request) async {
    if (!request.url.queryParameters.containsKey('look')) {
      return _inner.send(request);
    }
    final reply = await _inner.get(
        Uri.https(request.url.host, request.url.path),
        headers: request.headers);
    if (reply.statusCode != 200) {
      return http.StreamedResponse(const Stream.empty(), reply.statusCode);
    }
    final style = jsonDecode(utf8.decode(reply.bodyBytes));
    final bytes = utf8.encode(
        jsonEncode(adjustMapStyle(style as Map<String, dynamic>, look)));
    return http.StreamedResponse(Stream.value(bytes), 200);
  }

  @override
  void close() => _inner.close();
}

/// Loads a look. Tests replace it.
Future<vt.Style> Function(MapStyleLook look) loadMapStyle = _readStyle;

Future<vt.Style> _readStyle(MapStyleLook look) async {
  final client = _StyleClient(look);
  // Left open, as place-name letters are loaded through it later
  return vt.StyleReader(
    uri: 'https://tiles.openfreemap.org/styles/${look.file}?look=${look.name}',
    httpClient: client,
    headers: const {'User-Agent': mapUserAgent},
  ).read();
}

final Map<MapStyleLook, Future<vt.Style>> _styles = {};

/// Each look is read once while the app runs. One that failed is read again the next time it's asked for.
Future<vt.Style> _styleFor(MapStyleLook look) =>
    _styles[look] ??= loadMapStyle(look).onError((Object e, StackTrace s) {
      _styles.remove(look);
      Error.throwWithStackTrace(e, s);
    });

@visibleForTesting
void forgetMapStyles() => _styles.clear();

/// Tells whether map data keeps arriving.
class _WatchedProvider extends vt.VectorTileProvider {
  final vt.VectorTileProvider inner;
  final ValueChanged<bool> onLoad;
  _WatchedProvider(this.inner, this.onLoad);

  @override
  int get maximumZoom => inner.maximumZoom;
  @override
  int get minimumZoom => inner.minimumZoom;
  @override
  String get cacheKey => inner.cacheKey;
  @override
  bool get cacheBytesToDisk => inner.cacheBytesToDisk;

  @override
  Future<vt.TileResponse> load(vt.TileKey tile,
      {vt.CancellationToken? cancellation}) async {
    final reply = await inner.load(tile, cancellation: cancellation);
    if (reply is vt.TileResponseError) onLoad(false);
    if (reply is vt.TileResponseData) onLoad(true);
    return reply;
  }
}

class MapVectorLayer extends StatefulWidget {
  final MapStyleLook look;

  /// Called with false when something didn't load, and true when it did.
  final ValueChanged<bool> onLoad;
  const MapVectorLayer({super.key, required this.look, required this.onLoad});

  @override
  State<MapVectorLayer> createState() => _MapVectorLayerState();
}

class _MapVectorLayerState extends State<MapVectorLayer> {
  vt.Style? _style;
  vt.TileProviders? _providers;
  Timer? _again;

  @override
  void initState() {
    super.initState();
    unawaited(_load());
  }

  Future<void> _load() async {
    try {
      final style = await _styleFor(widget.look);
      if (!mounted) return;
      setState(() {
        _style = style;
        _providers = vt.TileProviders({
          for (final e in style.providers.providers.entries)
            e.key: _WatchedProvider(e.value, (ok) {
              if (mounted) widget.onLoad(ok);
            }),
        }, promoteIds: style.providers.promoteIds);
      });
    } catch (e) {
      if (!mounted) return;
      if (kDebugMode) debugPrint('Background map: $e');
      // Without its style nothing can be drawn, so this alone counts as not working
      for (var i = 0; i < 3; i++) {
        widget.onLoad(false);
      }
      _again = Timer(const Duration(seconds: 30), _load);
    }
  }

  @override
  void dispose() {
    _again?.cancel();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final style = _style;
    return style == null
        ? const SizedBox.shrink()
        : vt.VectorTileLayer(
            theme: style.theme,
            tileProviders: _providers!,
            rasterSources: style.rasterSources,
            sprites: style.sprites,
            glyphs: style.glyphs,
            // Much smoother on phones than placing names anew for every frame
            labelMode: vt.LabelMode.tile,
          );
  }
}
