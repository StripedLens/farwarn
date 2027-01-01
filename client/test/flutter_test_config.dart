// client/test/flutter_test_config.dart
// Runs before every test file. Tests have no folder to keep map pictures in, can't decode pictures in fake time, and
// never ask the internet for a background map.

import 'dart:async';
import 'dart:convert';

import 'package:flutter_map/flutter_map.dart';
import 'package:flutter_map_vector_tiles/flutter_map_vector_tiles.dart' as vt;
import 'package:region_alerts_client/services/map_layers/map_layer_http.dart';
import 'package:region_alerts_client/services/map_layers/radar_source.dart';
import 'package:region_alerts_client/widgets/map_basemap_layer.dart';

Future<vt.Style> emptyMapStyle(MapStyleLook look) async => vt.Style(
      theme: const vt.ThemeReader()
          .read({'version': 8, 'name': look.name, 'layers': const []}),
      providers: const vt.TileProviders({}),
    );

Future<void> testExecutable(FutureOr<void> Function() testMain) async {
  mapTileCache = const DisabledMapCachingProvider();
  loadMapStyle = emptyMapStyle;
  decodeMapPicture = (bytes, box) async {
    final text = utf8.decode(bytes, allowMalformed: true);
    if (!const {'picture', 'blank'}.contains(text)) {
      throw const FormatException('No picture in the answer');
    }
    return MapPicture(null, box, blank: text == 'blank');
  };
  await testMain();
}
