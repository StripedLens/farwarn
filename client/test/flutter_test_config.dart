// client/test/flutter_test_config.dart
// Runs before every test file. Tests have no folder to keep map pictures in.

import 'dart:async';

import 'package:flutter_map/flutter_map.dart';
import 'package:region_alerts_client/services/map_layers/map_layer_http.dart';

Future<void> testExecutable(FutureOr<void> Function() testMain) async {
  mapTileCache = const DisabledMapCachingProvider();
  await testMain();
}
