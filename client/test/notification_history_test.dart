// client/test/notification_history_test.dart
// Unit and widget tests for 7-day notification delivery history in the Flutter client.

import 'dart:convert';

// ignore: deprecated_member_use
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:region_alerts_client/main.dart';
import 'package:region_alerts_client/models/facility.dart';
import 'package:region_alerts_client/services/api_service.dart';
import 'package:region_alerts_client/services/database_service.dart';
import 'package:region_alerts_client/theme.dart';
import 'package:shared_preferences/shared_preferences.dart';

void main() {
  setUp(() {
    SharedPreferences.setMockInitialValues({});
  });

  tearDown(() {
    ApiService.fetchAlertsOverride = null;
    ApiService.fetchNotificationHistoryOverride = null;
    DatabaseService.getFacilitiesOverride = null;
  });

  group('NotificationHistory models', () {
    test('parses dispatch, partial failure, suppressed, and resolution entries',
        () {
      final page = NotificationHistoryPage.fromJson({
        'total': 3,
        'limit': 25,
        'offset': 0,
        'nextCursor': '25',
        'hasMore': true,
        'retentionDays': 7,
        'items': [
          {
            'id': 'hist-1',
            'type': 'dispatch',
            'timestamp': 1767225600000,
            'alertId': 'urn:oid:tor-1',
            'event': 'Tornado Warning',
            'severity': 'Extreme',
            'source': 'nws',
            'dispatchType': 'new',
            'locationIds': ['fac-1', 'fac-2', 'fac-3'],
            'locationNames': ['Alpha HQ', 'Bravo Depot', 'Charlie Port'],
            'status': 'partial',
            'channels': [
              {'channel': 'push', 'status': 'sent', 'durationMs': 42},
              {
                'channel': 'email',
                'status': 'failed',
                'error': 'SMTP 535 auth failed'
              },
            ],
          },
          {
            'id': 'hist-2',
            'type': 'dispatch',
            'timestamp': 1767222000000,
            'alertId': 'urn:oid:adv-2',
            'event': 'Coastal Flood Advisory',
            'severity': 'Minor',
            'source': 'nws',
            'dispatchType': 'new',
            'locationIds': ['fac-2'],
            'locationNames': ['Bravo Depot'],
            'status': 'suppressed',
            'channels': [
              {
                'channel': 'fcm',
                'status': 'suppressed',
                'reason': 'Mobile profile tier off'
              },
            ],
          },
          {
            'id': 'hist-3',
            'type': 'resolution',
            'resolutionType': 'cancelled',
            'timestamp': 1767218400000,
            'alertId': 'urn:oid:ffw-3',
            'event': 'Flash Flood Warning',
            'severity': 'Severe',
            'source': 'nws',
            'locationIds': [],
            'locationNames': [],
            'isEnterpriseWide': true,
            'status': 'resolved',
            'channels': [],
          },
        ],
      });

      expect(page.total, 3);
      expect(page.hasMore, isTrue);
      expect(page.nextCursor, '25');
      expect(page.retentionDays, 7);
      expect(page.items.length, 3);

      final first = page.items[0];
      expect(first.outcomeLabel, 'Partial Failure');
      expect(first.hasFailure, isTrue);
      expect(first.locationSummary, 'Alpha HQ, Bravo Depot +1');
      expect(first.channels[0].badgeLabel, 'Push Sent');
      expect(first.channels[1].badgeLabel, 'Email Failed');

      final second = page.items[1];
      expect(second.outcomeLabel, 'Suppressed');
      expect(second.hasSuppression, isTrue);
      expect(second.channels[0].displayName, 'Push (FCM)');
      expect(second.channels[0].badgeLabel, 'Push Suppressed');

      final third = page.items[2];
      expect(third.isResolution, isTrue);
      expect(third.outcomeLabel, 'Cancelled Early');
      expect(third.locationSummary, 'All Monitored Locations');
    });
  });

  group('ApiService.fetchNotificationHistory', () {
    test('encodes query parameters and parses 200 payload', () async {
      Uri? capturedUri;
      final mockClient = MockClient((request) async {
        capturedUri = request.url;
        return http.Response(
          jsonEncode({
            'total': 1,
            'limit': 15,
            'offset': 0,
            'nextCursor': null,
            'hasMore': false,
            'retentionDays': 7,
            'items': [
              {
                'id': 'h-1',
                'type': 'dispatch',
                'timestamp': 1767225600000,
                'alertId': 'a-1',
                'event': 'Severe Thunderstorm Warning',
                'severity': 'Severe',
                'source': 'nws',
                'status': 'sent',
                'locationIds': ['fac-1'],
                'locationNames': ['Alpha HQ'],
                'channels': [
                  {'channel': 'push', 'status': 'sent', 'durationMs': 35},
                ],
              },
            ],
          }),
          200,
        );
      });

      final res = await ApiService.fetchNotificationHistory(
        status: 'failed',
        channel: 'email',
        locationId: 'fac-1',
        type: 'dispatch',
        since: '2026-01-01T00:00:00Z',
        limit: 15,
        cursor: '15',
        client: mockClient,
        baseUrlOverride: 'https://alerts.example.com',
        headersBuilder: () async => {'Authorization': 'Bearer test-token'},
      );

      expect(res.isSuccess, isTrue);
      expect(res.page!.items.length, 1);
      expect(capturedUri?.path, '/api/notifications/history');
      expect(capturedUri?.queryParameters['status'], 'failed');
      expect(capturedUri?.queryParameters['channel'], 'email');
      expect(capturedUri?.queryParameters['locationId'], 'fac-1');
      expect(capturedUri?.queryParameters['type'], 'dispatch');
      expect(capturedUri?.queryParameters['since'], '2026-01-01T00:00:00Z');
      expect(capturedUri?.queryParameters['limit'], '15');
      expect(capturedUri?.queryParameters['cursor'], '15');
    });

    test('returns isAuthError on 401 response', () async {
      final mockClient =
          MockClient((_) async => http.Response('Unauthorized', 401));

      final res = await ApiService.fetchNotificationHistory(
        client: mockClient,
        baseUrlOverride: 'https://alerts.example.com',
        headersBuilder: () async => {},
      );

      expect(res.isSuccess, isFalse);
      expect(res.isAuthError, isTrue);
      expect(res.statusCode, 401);
    });
  });

  group('ActiveAlertsListScreen Delivery History toggle', () {
    testWidgets(
      'switches to Delivery History, filters by status, expands details, omits acknowledgments, and renders cleanly at 360x640',
      (WidgetTester tester) async {
        tester.view.physicalSize = const Size(360, 640);
        tester.view.devicePixelRatio = 1.0;
        addTearDown(() {
          tester.view.resetPhysicalSize();
          tester.view.resetDevicePixelRatio();
        });

        DatabaseService.getFacilitiesOverride = () async => const [
              Facility(
                id: 'fac-1',
                name: 'Alpha HQ',
                lat: 32.78,
                lon: -79.93,
                state: 'SC',
              ),
            ];
        ApiService.fetchAlertsOverride = () async => AlertFetchResult(
              alerts: const [],
              source: AlertDataSource.live,
              failureCategory: AlertFetchFailureKind.none,
              lastSyncedAt: DateTime.now().toUtc(),
            );

        final capturedStatusFilters = <String?>[];
        final now = DateTime.now().toUtc();
        final allItems = [
          NotificationHistoryEntry(
            id: 'h-partial',
            type: 'dispatch',
            timestamp: now.subtract(const Duration(minutes: 12)),
            alertId: 'a-tor',
            event: 'Tornado Warning',
            severity: 'Extreme',
            source: 'nws',
            dispatchType: 'new',
            areaDesc: 'Charleston County',
            locationIds: const ['fac-1'],
            locationNames: const ['Alpha HQ'],
            isEnterpriseWide: false,
            status: 'partial',
            channels: const [
              ChannelDeliveryOutcome(
                  channel: 'push', status: 'sent', durationMs: 44),
              ChannelDeliveryOutcome(
                channel: 'email',
                status: 'failed',
                error: 'SMTP 535 authentication failed',
              ),
            ],
          ),
          NotificationHistoryEntry(
            id: 'h-suppressed',
            type: 'dispatch',
            timestamp: now.subtract(const Duration(hours: 2)),
            alertId: 'a-adv',
            event: 'Coastal Flood Advisory',
            severity: 'Minor',
            source: 'nws',
            dispatchType: 'new',
            areaDesc: 'Coastal Zone',
            locationIds: const ['fac-2'],
            locationNames: const ['Bravo Port'],
            isEnterpriseWide: false,
            status: 'suppressed',
            channels: const [
              ChannelDeliveryOutcome(
                channel: 'push',
                status: 'suppressed',
                reason: 'Muted by mobile alert profile',
              ),
            ],
          ),
          NotificationHistoryEntry(
            id: 'h-resolved',
            type: 'resolution',
            resolutionType: 'cancelled',
            timestamp: now.subtract(const Duration(hours: 5)),
            alertId: 'a-ffw',
            event: 'Flash Flood Warning',
            severity: 'Severe',
            source: 'nws',
            dispatchType: 'resolution',
            areaDesc: 'Charleston County',
            locationIds: const ['fac-1'],
            locationNames: const ['Alpha HQ'],
            isEnterpriseWide: false,
            status: 'resolved',
            channels: const [],
          ),
        ];

        ApiService.fetchNotificationHistoryOverride = ({
          String? status,
          String? channel,
          String? locationId,
          String? type,
          String? since,
          int limit = 25,
          String? cursor,
        }) async {
          capturedStatusFilters.add(status);
          final filtered = status == 'failed'
              ? allItems.where((e) => e.hasFailure).toList()
              : allItems;
          return NotificationHistoryFetchResult(
            page: NotificationHistoryPage(
              items: filtered,
              total: filtered.length,
              hasMore: false,
            ),
            statusCode: 200,
          );
        };

        await tester.pumpWidget(
          MaterialApp(
            theme: MissionControlTheme.darkTheme,
            home: const ActiveAlertsListScreen(),
          ),
        );
        await tester.pumpAndSettle();

        // Starts in Active Alerts mode
        expect(find.text('All Clear'), findsOneWidget);
        expect(find.byKey(const Key('alerts_segment_history')), findsOneWidget);

        // Switch to Delivery History mode
        await tester.tap(find.byKey(const Key('alerts_segment_history')));
        await tester.pumpAndSettle();

        expect(find.text('DELIVERY HISTORY'), findsOneWidget);
        expect(find.text('Tornado Warning'), findsOneWidget);
        expect(find.text('Push Sent'), findsOneWidget);
        expect(find.text('Email Failed'), findsOneWidget);
        expect(find.text('Coastal Flood Advisory'), findsOneWidget);
        expect(find.text('Push Suppressed'), findsOneWidget);
        expect(find.text('Flash Flood Warning'), findsOneWidget);
        expect(find.text('Cancelled Early'), findsWidgets);

        // Guardrail: zero acknowledgment controls
        expect(find.textContaining('Acknowledge'), findsNothing);
        expect(find.textContaining('Acknowledged'), findsNothing);

        // Tap card to expand error detail
        await tester.tap(find.text('Tornado Warning'));
        await tester.pumpAndSettle();
        expect(
            find.textContaining('SMTP 535 authentication failed',
                findRichText: true),
            findsOneWidget);

        // Filter by Failed status chip
        await tester.tap(find.byKey(const Key('history_status_chip_failed')));
        await tester.pumpAndSettle();

        expect(capturedStatusFilters.last, 'failed');
        expect(find.text('Tornado Warning'), findsOneWidget);
        expect(find.text('Coastal Flood Advisory'), findsNothing);
        expect(tester.takeException(), isNull);
      },
    );
  });
}
