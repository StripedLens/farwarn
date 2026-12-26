// client/test/api_service_transport_test.dart
// Unit tests for consolidated HTTP transport and facility-write helpers in ApiService.

import 'dart:async';
import 'dart:convert';
import 'dart:io';

import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'package:region_alerts_client/services/api_service.dart';

class _TrackingClient extends http.BaseClient {
  final http.Client _inner;
  int closeCount = 0;

  _TrackingClient(this._inner);

  @override
  Future<http.StreamedResponse> send(http.BaseRequest request) {
    return _inner.send(request);
  }

  @override
  void close() {
    closeCount++;
    _inner.close();
  }
}

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  setUp(() {
    SharedPreferences.setMockInitialValues({
      ApiService.prefUrlKey: 'https://alerts.example.test',
      ApiService.prefTokenKey: 'stored-secret-token',
    });
  });

  group('ApiService._sendRequest transport & client lifecycle', () {
    test(
        'verifyServer sends unauthenticated Accept header and does not close injected httpClient',
        () async {
      late http.Request captured;
      final client = _TrackingClient(
        MockClient((req) async {
          captured = req;
          return http.Response(
            jsonEncode({
              'firebase': {'apiKey': 'test-key-123'},
            }),
            200,
          );
        }),
      );

      final result = await ApiService.verifyServer(
        'https://ops.example.test///',
        httpClient: client,
      );

      expect(result.ok, isTrue);
      expect(result.normalizedUrl, 'https://ops.example.test');
      expect(result.host, 'ops.example.test');
      expect(result.googleAuthEnabled, isTrue);
      expect(result.message, 'Verified ops.example.test');
      expect(captured.method, 'GET');
      expect(
          captured.url.toString(), 'https://ops.example.test/api/auth/config');
      expect(captured.headers, {'Accept': 'application/json'});
      expect(captured.headers.containsKey('Authorization'), isFalse);
      expect(captured.headers.containsKey('X-Admin-Key'), isFalse);
      expect(client.closeCount, 0);
    });

    test(
        'verifyServer maps TimeoutException, SocketException, and generic errors without closing client',
        () async {
      final timeoutClient = _TrackingClient(
        MockClient((_) async => throw TimeoutException('timed out')),
      );
      final timeoutRes = await ApiService.verifyServer(
        'https://ops.example.test',
        httpClient: timeoutClient,
      );
      expect(timeoutRes.ok, isFalse);
      expect(timeoutRes.message,
          'Connection timed out reaching ops.example.test.');
      expect(timeoutClient.closeCount, 0);

      final socketClient = _TrackingClient(
        MockClient((_) async => throw const SocketException('unreachable')),
      );
      final socketRes = await ApiService.verifyServer(
        'https://ops.example.test',
        httpClient: socketClient,
      );
      expect(socketRes.ok, isFalse);
      expect(socketRes.message,
          'Could not reach ops.example.test. Check the server address and network.');
      expect(socketClient.closeCount, 0);

      final genericClient = _TrackingClient(
        MockClient((_) async => throw http.ClientException('broken pipe')),
      );
      final genericRes = await ApiService.verifyServer(
        'https://ops.example.test',
        httpClient: genericClient,
      );
      expect(genericRes.ok, isFalse);
      expect(genericRes.message,
          'Could not verify server response from ops.example.test.');
      expect(genericClient.closeCount, 0);
    });

    test(
        'injected http.Client is never closed across all client-accepting endpoints on success and error',
        () async {
      final okClient = _TrackingClient(
        MockClient((req) async {
          if (req.url.path == '/api/geocode/batch') {
            return http.Response(
              jsonEncode({
                'matches': {
                  '1': {
                    'lat': 32.7,
                    'lon': -79.9,
                    'matchedAddress': '123 Main St'
                  },
                },
              }),
              200,
            );
          }
          if (req.url.path == '/api/zones/resolve') {
            return http.Response(jsonEncode({'wfo': 'CHS'}), 200);
          }
          if (req.url.path == '/api/alerts') {
            return http.Response(jsonEncode({'alerts': []}), 200);
          }
          if (req.url.path == '/api/notifications/history') {
            return http.Response(
              jsonEncode({
                'total': 0,
                'limit': 25,
                'offset': 0,
                'hasMore': false,
                'retentionDays': 7,
                'items': [],
              }),
              200,
            );
          }
          return http.Response(jsonEncode({'success': true}), 200);
        }),
      );

      Future<Map<String, String>> headers() async =>
          {'Authorization': 'Bearer tok'};

      await ApiService.geocodeAddress(
        address: '123 Main St',
        client: okClient,
        baseUrlOverride: 'https://alerts.example.test',
        headersBuilder: headers,
      );
      await ApiService.resolveZones(
        lat: 32.7,
        lon: -79.9,
        client: okClient,
        baseUrlOverride: 'https://alerts.example.test',
        headersBuilder: headers,
      );
      await ApiService.upsertFacility(
        {'id': 'fac-1', 'name': 'HQ'},
        client: okClient,
        baseUrlOverride: 'https://alerts.example.test',
        headersBuilder: headers,
      );
      await ApiService.deleteFacility(
        'fac-1',
        client: okClient,
        baseUrlOverride: 'https://alerts.example.test',
        headersBuilder: headers,
      );
      await ApiService.fetchAlerts(
        client: okClient,
        baseUrlOverride: 'https://alerts.example.test',
        headersBuilder: headers,
        saveAlerts: (_) async {},
        notifyNewAlerts: (_) async {},
        loadMetaValue: (_) async => null,
      );
      await ApiService.fetchNotificationHistory(
        client: okClient,
        baseUrlOverride: 'https://alerts.example.test',
        headersBuilder: headers,
      );

      expect(okClient.closeCount, 0);

      final failingClient = _TrackingClient(
        MockClient((_) async => throw const SocketException('offline')),
      );

      await ApiService.geocodeAddress(
        address: '123 Main St',
        client: failingClient,
        baseUrlOverride: 'https://alerts.example.test',
        headersBuilder: headers,
      );
      await ApiService.resolveZones(
        lat: 32.7,
        lon: -79.9,
        client: failingClient,
        baseUrlOverride: 'https://alerts.example.test',
        headersBuilder: headers,
      );
      await ApiService.upsertFacility(
        {'id': 'fac-1', 'name': 'HQ'},
        client: failingClient,
        baseUrlOverride: 'https://alerts.example.test',
        headersBuilder: headers,
      );
      await ApiService.deleteFacility(
        'fac-1',
        client: failingClient,
        baseUrlOverride: 'https://alerts.example.test',
        headersBuilder: headers,
      );
      await ApiService.fetchAlerts(
        client: failingClient,
        baseUrlOverride: 'https://alerts.example.test',
        headersBuilder: headers,
        loadCachedAlerts: () async => const [],
        loadMetaValue: (_) async => null,
      );
      await ApiService.fetchNotificationHistory(
        client: failingClient,
        baseUrlOverride: 'https://alerts.example.test',
        headersBuilder: headers,
      );

      expect(failingClient.closeCount, 0);
    });
  });

  group('ApiService._executeFacilityWrite (upsertFacility & deleteFacility)',
      () {
    Future<Map<String, String>> headers() async =>
        {'Authorization': 'Bearer tok'};

    test('preserves distinct accepted 2xx status codes (200/201 vs 200/204)',
        () async {
      for (final status in [200, 201]) {
        final res = await ApiService.upsertFacility(
          {'id': 'fac-1'},
          client: MockClient((_) async => http.Response('{}', status)),
          baseUrlOverride: 'https://alerts.example.test',
          headersBuilder: headers,
        );
        expect(res.success, isTrue);
        expect(res.statusCode, status);
      }

      final upsert204 = await ApiService.upsertFacility(
        {'id': 'fac-1'},
        client: MockClient((_) async => http.Response('', 204)),
        baseUrlOverride: 'https://alerts.example.test',
        headersBuilder: headers,
      );
      expect(upsert204.success, isFalse);
      expect(upsert204.statusCode, 204);
      expect(upsert204.errorMessage, 'Failed to save location (HTTP 204).');

      for (final status in [200, 204]) {
        final res = await ApiService.deleteFacility(
          'fac-1',
          client: MockClient((_) async => http.Response('', status)),
          baseUrlOverride: 'https://alerts.example.test',
          headersBuilder: headers,
        );
        expect(res.success, isTrue);
        expect(res.statusCode, status);
      }

      final delete201 = await ApiService.deleteFacility(
        'fac-1',
        client: MockClient((_) async => http.Response('{}', 201)),
        baseUrlOverride: 'https://alerts.example.test',
        headersBuilder: headers,
      );
      expect(delete201.success, isFalse);
      expect(delete201.statusCode, 201);
      expect(delete201.errorMessage, 'Failed to delete location (HTTP 201).');
    });

    test(
        'maps 401 and 403 status codes with fallback and server error messages',
        () async {
      final upsert401 = await ApiService.upsertFacility(
        {'id': 'fac-1'},
        client: MockClient((_) async => http.Response('Unauthorized', 401)),
        baseUrlOverride: 'https://alerts.example.test',
        headersBuilder: headers,
      );
      expect(upsert401.success, isFalse);
      expect(upsert401.statusCode, 401);
      expect(upsert401.isAuthError, isTrue);
      expect(upsert401.isForbidden, isFalse);
      expect(upsert401.errorMessage,
          'Authentication required. Please sign in again.');

      final delete401ServerMsg = await ApiService.deleteFacility(
        'fac-1',
        client: MockClient((_) async =>
            http.Response(jsonEncode({'message': 'Session expired'}), 401)),
        baseUrlOverride: 'https://alerts.example.test',
        headersBuilder: headers,
      );
      expect(delete401ServerMsg.success, isFalse);
      expect(delete401ServerMsg.statusCode, 401);
      expect(delete401ServerMsg.isAuthError, isTrue);
      expect(delete401ServerMsg.errorMessage, 'Session expired');

      final upsert403Fallback = await ApiService.upsertFacility(
        {'id': 'fac-1'},
        client: MockClient((_) async => http.Response('Forbidden', 403)),
        baseUrlOverride: 'https://alerts.example.test',
        headersBuilder: headers,
      );
      expect(upsert403Fallback.success, isFalse);
      expect(upsert403Fallback.statusCode, 403);
      expect(upsert403Fallback.isForbidden, isTrue);
      expect(upsert403Fallback.isAuthError, isFalse);
      expect(upsert403Fallback.errorMessage,
          'You can only modify your own locations.');

      final delete403Fallback = await ApiService.deleteFacility(
        'fac-1',
        client: MockClient((_) async => http.Response('Forbidden', 403)),
        baseUrlOverride: 'https://alerts.example.test',
        headersBuilder: headers,
      );
      expect(delete403Fallback.success, isFalse);
      expect(delete403Fallback.statusCode, 403);
      expect(delete403Fallback.isForbidden, isTrue);
      expect(delete403Fallback.isAuthError, isFalse);
      expect(delete403Fallback.errorMessage,
          'You can only delete your own locations.');
    });

    test(
        'maps TimeoutException, SocketException, http.ClientException, and unexpected errors',
        () async {
      final upsertTimeout = await ApiService.upsertFacility(
        {'id': 'fac-1'},
        client: MockClient((_) async => throw TimeoutException('slow')),
        baseUrlOverride: 'https://alerts.example.test',
        headersBuilder: headers,
      );
      expect(upsertTimeout.success, isFalse);
      expect(upsertTimeout.errorMessage,
          'Request timed out while saving location. Please try again.');

      final deleteTimeout = await ApiService.deleteFacility(
        'fac-1',
        client: MockClient((_) async => throw TimeoutException('slow')),
        baseUrlOverride: 'https://alerts.example.test',
        headersBuilder: headers,
      );
      expect(deleteTimeout.success, isFalse);
      expect(deleteTimeout.errorMessage,
          'Request timed out while deleting location. Please try again.');

      final upsertSocket = await ApiService.upsertFacility(
        {'id': 'fac-1'},
        client: MockClient((_) async => throw const SocketException('offline')),
        baseUrlOverride: 'https://alerts.example.test',
        headersBuilder: headers,
      );
      expect(upsertSocket.success, isFalse);
      expect(upsertSocket.errorMessage,
          'Network unavailable. Unable to reach the server.');

      final deleteSocket = await ApiService.deleteFacility(
        'fac-1',
        client: MockClient((_) async => throw const SocketException('offline')),
        baseUrlOverride: 'https://alerts.example.test',
        headersBuilder: headers,
      );
      expect(deleteSocket.success, isFalse);
      expect(deleteSocket.errorMessage,
          'Network unavailable. Unable to reach the server.');

      final upsertClientErr = await ApiService.upsertFacility(
        {'id': 'fac-1'},
        client: MockClient((_) async => throw http.ClientException('reset')),
        baseUrlOverride: 'https://alerts.example.test',
        headersBuilder: headers,
      );
      expect(upsertClientErr.success, isFalse);
      expect(upsertClientErr.errorMessage,
          'Network error while saving location. Check your connection.');

      final deleteClientErr = await ApiService.deleteFacility(
        'fac-1',
        client: MockClient((_) async => throw http.ClientException('reset')),
        baseUrlOverride: 'https://alerts.example.test',
        headersBuilder: headers,
      );
      expect(deleteClientErr.success, isFalse);
      expect(deleteClientErr.errorMessage,
          'Network error while deleting location. Check your connection.');

      final upsertUnexpected = await ApiService.upsertFacility(
        {'id': 'fac-1'},
        client: MockClient((_) async => throw StateError('boom')),
        baseUrlOverride: 'https://alerts.example.test',
        headersBuilder: headers,
      );
      expect(upsertUnexpected.success, isFalse);
      expect(upsertUnexpected.errorMessage,
          'Unexpected error while saving location. Please try again.');

      final deleteUnexpected = await ApiService.deleteFacility(
        'fac-1',
        client: MockClient((_) async => throw StateError('boom')),
        baseUrlOverride: 'https://alerts.example.test',
        headersBuilder: headers,
      );
      expect(deleteUnexpected.success, isFalse);
      expect(deleteUnexpected.errorMessage,
          'Unexpected error while deleting location. Please try again.');
    });
  });

  group(
      'ApiService geocodeAddress, fetchAlerts, and fetchNotificationHistory error mapping',
      () {
    Future<Map<String, String>> headers() async =>
        {'Authorization': 'Bearer tok'};

    test('geocodeAddress maps 401/403 and transport exceptions', () async {
      final res401 = await ApiService.geocodeAddress(
        address: '100 Main St',
        client: MockClient((_) async => http.Response('', 401)),
        baseUrlOverride: 'https://alerts.example.test',
        headersBuilder: headers,
      );
      expect(res401.success, isFalse);
      expect(res401.statusCode, 401);
      expect(res401.errorMessage, 'Sign in required to look up addresses.');

      final res403 = await ApiService.geocodeAddress(
        address: '100 Main St',
        client: MockClient((_) async => http.Response('', 403)),
        baseUrlOverride: 'https://alerts.example.test',
        headersBuilder: headers,
      );
      expect(res403.success, isFalse);
      expect(res403.statusCode, 403);
      expect(res403.errorMessage,
          'You do not have permission to look up addresses.');

      final resTimeout = await ApiService.geocodeAddress(
        address: '100 Main St',
        client: MockClient((_) async => throw TimeoutException('timeout')),
        baseUrlOverride: 'https://alerts.example.test',
        headersBuilder: headers,
      );
      expect(resTimeout.errorMessage,
          'Address lookup timed out. Enter latitude and longitude manually.');

      final resSocket = await ApiService.geocodeAddress(
        address: '100 Main St',
        client: MockClient((_) async => throw const SocketException('offline')),
        baseUrlOverride: 'https://alerts.example.test',
        headersBuilder: headers,
      );
      expect(resSocket.errorMessage,
          'Network unavailable. Enter latitude and longitude manually.');

      final resClient = await ApiService.geocodeAddress(
        address: '100 Main St',
        client: MockClient((_) async => throw http.ClientException('reset')),
        baseUrlOverride: 'https://alerts.example.test',
        headersBuilder: headers,
      );
      expect(resClient.errorMessage,
          'Network error during address lookup. Enter latitude and longitude manually.');
    });

    test('fetchAlerts maps http.ClientException to network failure category',
        () async {
      final res = await ApiService.fetchAlerts(
        client: MockClient(
            (_) async => throw http.ClientException('connection reset')),
        baseUrlOverride: 'https://alerts.example.test',
        headersBuilder: headers,
        loadCachedAlerts: () async => const [],
        loadMetaValue: (_) async => null,
      );
      expect(res.source, AlertDataSource.unavailable);
      expect(res.failureCategory, AlertFetchFailureKind.network);
      expect(
          res.errorMessage, 'Network error while contacting the alert server.');
    });

    test(
        'fetchNotificationHistory maps 403, TimeoutException, and SocketException',
        () async {
      final res403 = await ApiService.fetchNotificationHistory(
        client: MockClient((_) async => http.Response('Forbidden', 403)),
        baseUrlOverride: 'https://alerts.example.test',
        headersBuilder: headers,
      );
      expect(res403.isSuccess, isFalse);
      expect(res403.isAuthError, isTrue);
      expect(res403.statusCode, 403);

      final resTimeout = await ApiService.fetchNotificationHistory(
        client: MockClient((_) async => throw TimeoutException('slow')),
        baseUrlOverride: 'https://alerts.example.test',
        headersBuilder: headers,
      );
      expect(resTimeout.isSuccess, isFalse);
      expect(resTimeout.errorMessage,
          'Request timed out while loading delivery history.');

      final resSocket = await ApiService.fetchNotificationHistory(
        client: MockClient((_) async => throw const SocketException('offline')),
        baseUrlOverride: 'https://alerts.example.test',
        headersBuilder: headers,
      );
      expect(resSocket.isSuccess, isFalse);
      expect(resSocket.errorMessage,
          'Network unavailable. Check your connection and try again.');
    });
  });
}
