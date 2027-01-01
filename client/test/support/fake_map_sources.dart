// client/test/support/fake_map_sources.dart
// Answers for the map layers, using small parts of real replies.

import 'dart:async';
import 'dart:convert';
import 'dart:io';
import 'dart:typed_data';

import 'package:flutter/widgets.dart';
import 'package:flutter_map/flutter_map.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;

/// When the saved replies were made.
final DateTime fakeNow = DateTime.utc(2026, 12, 30, 21, 45);

class FakeSources extends http.BaseClient {
  final List<Uri> asked = [];
  final List<Uri> aborted = [];
  final List<Map<String, String>> headers = [];
  Duration delay = Duration.zero;
  Map<String, String> replyHeaders = const {};

  /// Replaces the normal replies.
  (int, String) Function(Uri uri)? reply;

  /// The time the radar list is made for.
  DateTime Function() clock = () => fakeNow;

  /// What was asked of FarWarn's server, and its answers.
  final List<String> askedServer = [];
  Map<String, dynamic>? Function(String path)? serverReply;

  Future<Map<String, dynamic>?> ownServer(String path) async {
    askedServer.add(path);
    if (serverReply != null) return serverReply!(path);
    return path == '/api/map/storms'
        ? {'time': clock().toIso8601String(), 'storms': const []}
        : path == '/api/map/settings'
            ? {
                'flights': {'source': 'adsblol', 'refreshSeconds': 30}
              }
            : null;
  }

  int count(String part) => asked.where((u) => '$u'.contains(part)).length;

  static final Map<String, String> _files = {};
  static String _file(String name) =>
      _files[name] ??= File('test/fixtures/$name').readAsStringSync();

  (int, String) normal(Uri uri) {
    final url = '$uri';
    if (url.contains('GetCapabilities')) {
      // Every 2 minutes for the last hour and a half
      final newest = clock().subtract(const Duration(minutes: 3));
      final times = [
        for (var m = 90; m >= 0; m -= 2)
          newest.subtract(Duration(minutes: m)).toUtc().toIso8601String(),
      ];
      return (
        200,
        '<Dimension name="time" default="current">${times.join(',')}</Dimension>'
      );
    }
    if (url.contains('GetMap') || url.contains('/export')) {
      return (200, 'picture');
    }
    if (url.contains('lsr.py')) {
      return (200, 'VALID,VALID2,LAT,LON\r\n');
    }
    if (url.contains('services.dat.noaa.gov') ||
        url.contains('SPC_wx_outlks') ||
        url.contains('iem.weather.im') ||
        url.contains('NFHL') ||
        url.contains('sig%3D%27A%27')) {
      return (200, '{"features":[]}');
    }
    if (url.contains('nx3tvs')) return (200, '{"result":[]}');
    if (url.contains('tornadoes')) return (200, '[]');
    if (url.contains('latest-continuous')) {
      return (200, _file('map_rivers.json'));
    }
    if (url.contains('monitoring-locations')) {
      return (
        200,
        '{"features":[{"properties":{"monitoring_location_name":"TEST RIVER AT TOWN"}}]}'
      );
    }
    if (url.contains('latest_obs')) {
      return (200, _file('map_buoys.txt'));
    }
    if (url.contains('stations.json')) {
      return (200, _file('map_tide_stations.json'));
    }
    if (url.contains('datagetter')) {
      return (200, '{"data":[{"t":"2026-12-30 21:36","v":"0.992"}]}');
    }
    if (url.contains('watch_warn_adv')) {
      return (200, _file('map_area_alerts.json'));
    }
    if (url.contains('arcgis')) {
      return (200, _file('map_hotspots.json'));
    }
    if (url.contains('adsb')) {
      return (200, _file('map_flights.json'));
    }
    if (url.contains('api.weather.gov')) {
      return (200, '{"features":[]}');
    }
    return (404, '');
  }

  @override
  Future<http.StreamedResponse> send(http.BaseRequest request) async {
    asked.add(request.url);
    headers.add({...request.headers});
    final stop = Completer<void>();
    var done = false;
    if (request case http.Abortable(:final abortTrigger?)) {
      unawaited(abortTrigger.then((_) {
        if (!done) {
          aborted.add(request.url);
          stop.completeError(http.RequestAbortedException(request.url));
        }
      }));
    }
    if (delay > Duration.zero) {
      final wait = Completer<void>();
      final timer = Timer(delay, wait.complete);
      try {
        await Future.any([wait.future, stop.future]);
      } finally {
        timer.cancel();
      }
    }
    done = true;
    final (status, body) = (reply ?? normal)(request.url);
    return http.StreamedResponse(Stream.value(utf8.encode(body)), status,
        headers: replyHeaders);
  }
}

class MemoryTiles extends TileProvider {
  static final Uint8List _pixel = base64Decode(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==');

  @override
  ImageProvider getImage(TileCoordinates coordinates, TileLayer options) =>
      MemoryImage(_pixel);
}

MapController mapControllerOf(WidgetTester tester) =>
    tester.widget<FlutterMap>(find.byType(FlutterMap)).mapController!;
