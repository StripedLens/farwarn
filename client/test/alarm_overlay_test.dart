// client/test/alarm_overlay_test.dart
// Widget & unit tests for AlarmOverlayScreen PopScope, single-route guarding,
// overflow-free compact/2.0x text scaling layout, facility lookup handoff, and
// NotificationService activeAlarm preservation.

import 'dart:async';

// ignore: deprecated_member_use
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:region_alerts_client/main.dart';
import 'package:region_alerts_client/models/alert.dart';
import 'package:region_alerts_client/models/alert_tier.dart';
import 'package:region_alerts_client/models/facility.dart';
import 'package:region_alerts_client/screens/alarm_overlay_screen.dart';
import 'package:region_alerts_client/screens/alert_detail_screen.dart';
import 'package:region_alerts_client/services/notification_service.dart';
import 'package:region_alerts_client/theme.dart';

class _RouteRecordingObserver extends NavigatorObserver {
  final List<Route<dynamic>> pushedRoutes = [];
  final List<Route<dynamic>> poppedRoutes = [];

  @override
  void didPush(Route<dynamic> route, Route<dynamic>? previousRoute) {
    pushedRoutes.add(route);
    super.didPush(route, previousRoute);
  }

  @override
  void didPop(Route<dynamic> route, Route<dynamic>? previousRoute) {
    poppedRoutes.add(route);
    super.didPop(route, previousRoute);
  }
}

ActiveAlarmEvent _makeAlarmEvent({
  required String id,
  required String event,
  String? headline,
  List<String> affectedFacilityIds = const [],
}) {
  final tierConfig =
      MobileAlertProfile.defaults().tiers[AlertTierKey.critical]!;
  return ActiveAlarmEvent(
    alert: HazardAlert(
      id: id,
      event: event,
      headline: headline,
      severity: 'Extreme',
      urgency: 'Immediate',
      certainty: 'Observed',
      effective: DateTime(2026, 5, 1, 14, 0),
      expires: DateTime(2026, 5, 1, 16, 0),
      affectedFacilityIds: affectedFacilityIds,
      sourceFeed: 'nws',
    ),
    tierKey: AlertTierKey.critical,
    tierConfig: tierConfig,
  );
}

void main() {
  tearDown(() async {
    await NotificationService.instance.stopAudio();
  });

  group('AlarmOverlayScreen', () {
    testWidgets(
        'invoking back navigation calls stopAudio() before the route pops',
        (tester) async {
      final events = <String>[];
      final stopCompleter = Completer<void>();
      final observer = _RouteRecordingObserver();
      final alarmEvent = _makeAlarmEvent(
        id: 'back-test-1',
        event: 'Tornado Warning',
        headline: 'Take shelter immediately in designated storm area.',
      );

      final alarmNotifier = ValueNotifier<ActiveAlarmEvent?>(alarmEvent);
      addTearDown(alarmNotifier.dispose);

      await tester.pumpWidget(
        MaterialApp(
          theme: MissionControlTheme.darkTheme,
          navigatorObservers: [observer],
          home: Builder(
            builder: (context) => Scaffold(
              body: Center(
                child: ElevatedButton(
                  onPressed: () {
                    Navigator.of(context).push(
                      MaterialPageRoute<void>(
                        settings: const RouteSettings(
                            name: AlarmOverlayScreen.routeName),
                        fullscreenDialog: true,
                        builder: (_) => AlarmOverlayScreen(
                          alarmEvent: alarmEvent,
                          alarmListenable: alarmNotifier,
                          onStopAudio: () async {
                            events.add('stopAudio:start');
                            await stopCompleter.future;
                            events.add('stopAudio:done');
                            alarmNotifier.value = null;
                          },
                        ),
                      ),
                    );
                  },
                  child: const Text('OPEN ALARM'),
                ),
              ),
            ),
          ),
        ),
      );

      await tester.tap(find.text('OPEN ALARM'));
      await tester.pumpAndSettle();
      expect(find.byType(AlarmOverlayScreen), findsOneWidget);

      // Trigger system back navigation
      final overlayContext = tester.element(find.byType(AlarmOverlayScreen));
      Navigator.of(overlayContext).maybePop();
      await tester.pump();

      // stopAudio started, but route must NOT pop until stopAudio finishes
      expect(events, ['stopAudio:start']);
      expect(find.byType(AlarmOverlayScreen), findsOneWidget);
      expect(
        observer.poppedRoutes
            .where((r) => r.settings.name == AlarmOverlayScreen.routeName),
        isEmpty,
      );

      // Complete stopAudio and verify route pops afterward
      stopCompleter.complete();
      await tester.pumpAndSettle();

      expect(events, ['stopAudio:start', 'stopAudio:done']);
      expect(find.byType(AlarmOverlayScreen), findsNothing);
      expect(
        observer.poppedRoutes
            .where((r) => r.settings.name == AlarmOverlayScreen.routeName)
            .length,
        1,
      );
    });

    testWidgets(
        'three back-to-back activeAlarm updates push only one AlarmOverlayScreen route and show newest alert',
        (tester) async {
      final observer = _RouteRecordingObserver();

      await tester.pumpWidget(
        MaterialApp(
          navigatorKey: appNavigatorKey,
          theme: MissionControlTheme.darkTheme,
          navigatorObservers: [observer],
          home: const MainNavigationShell(),
        ),
      );
      await tester.pump();

      final alarm1 = _makeAlarmEvent(
        id: 'concurrent-1',
        event: 'Tornado Warning Alpha',
        headline: 'First hazard alert',
      );
      final alarm2 = _makeAlarmEvent(
        id: 'concurrent-2',
        event: 'Flash Flood Emergency Beta',
        headline: 'Second hazard alert',
      );
      final alarm3 = _makeAlarmEvent(
        id: 'concurrent-3',
        event: 'Extreme Wind Warning Gamma',
        headline: 'Third and newest hazard alert',
      );

      NotificationService.instance.activeAlarm.value = alarm1;
      NotificationService.instance.activeAlarm.value = alarm2;
      NotificationService.instance.activeAlarm.value = alarm3;
      await tester.pump();
      await tester.pump(const Duration(milliseconds: 500));

      final alarmPushes = observer.pushedRoutes
          .where((r) => r.settings.name == AlarmOverlayScreen.routeName)
          .toList();
      expect(alarmPushes.length, 1);
      expect(find.byType(AlarmOverlayScreen), findsOneWidget);
      expect(find.text('Extreme Wind Warning Gamma'), findsOneWidget);
      expect(find.text('Third and newest hazard alert'), findsOneWidget);
      expect(find.text('Tornado Warning Alpha'), findsNothing);

      // Clearing activeAlarm externally auto-closes the overlay
      NotificationService.instance.activeAlarm.value = null;
      await tester.pump();
      await tester.pump(const Duration(milliseconds: 500));
      expect(find.byType(AlarmOverlayScreen), findsNothing);

      // A subsequent alarm after dismissal can push a new route
      final alarm4 = _makeAlarmEvent(
        id: 'concurrent-4',
        event: 'Tsunami Warning Delta',
        headline: 'Follow-up hazard alert',
      );
      NotificationService.instance.activeAlarm.value = alarm4;
      await tester.pump();
      await tester.pump(const Duration(milliseconds: 500));
      expect(find.byType(AlarmOverlayScreen), findsOneWidget);
      expect(find.text('Tsunami Warning Delta'), findsOneWidget);

      NotificationService.instance.activeAlarm.value = null;
      await tester.pump();
      await tester.pump(const Duration(milliseconds: 500));
    });

    testWidgets(
        'renders at 320x568 viewport and 2.0 text scale factor with zero RenderFlex overflow',
        (tester) async {
      final errors = <FlutterErrorDetails>[];
      final previousOnError = FlutterError.onError;
      FlutterError.onError = (details) {
        errors.add(details);
      };
      addTearDown(() {
        FlutterError.onError = previousOnError;
      });

      tester.view.physicalSize = const Size(320, 568);
      tester.view.devicePixelRatio = 1.0;
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);

      final alarmEvent = _makeAlarmEvent(
        id: 'compact-1',
        event: 'Tornado Emergency for Metropolitan Operations Corridor',
        headline:
            'Particularly dangerous situation with confirmed large and extremely dangerous tornado moving northeast toward multiple critical facilities.',
        affectedFacilityIds: const ['fac-1', 'fac-2', 'fac-3'],
      );

      await tester.pumpWidget(
        MaterialApp(
          theme: MissionControlTheme.darkTheme,
          home: MediaQuery(
            data: const MediaQueryData(
              size: Size(320, 568),
              textScaler: TextScaler.linear(2.0),
            ),
            child: AlarmOverlayScreen(alarmEvent: alarmEvent),
          ),
        ),
      );
      await tester.pumpAndSettle();

      expect(errors, isEmpty);
      expect(find.text('SILENCE & DISMISS'), findsOneWidget);
      expect(find.text('Silence & View Full Alert Details'), findsOneWidget);

      // Both action buttons are within the 320x568 viewport without scrolling
      final primaryRect = tester
          .getRect(find.widgetWithText(ElevatedButton, 'SILENCE & DISMISS'));
      final secondaryRect = tester.getRect(find.widgetWithText(
          OutlinedButton, 'Silence & View Full Alert Details'));
      expect(primaryRect.bottom, lessThanOrEqualTo(568));
      expect(secondaryRect.bottom, lessThanOrEqualTo(568));
    });

    testWidgets(
        'renders header strip, severity pill, preloaded facility rows with state codes, and overflow footer without blocking launch',
        (tester) async {
      final facilitiesCompleter = Completer<List<Facility>>();
      final alarmEvent = ActiveAlarmEvent(
        alert: HazardAlert(
          id: 'briefing-1',
          event: 'Tornado Warning',
          headline:
              'Tornado Warning issued for Dallas County until 6:45 PM CDT.',
          severity: 'Extreme',
          urgency: 'Immediate',
          certainty: 'Observed',
          effective: DateTime(2026, 5, 1, 18, 0),
          expires: DateTime(2026, 5, 1, 18, 45),
          affectedFacilityIds: const [
            'fac-1',
            'fac-2',
            'fac-3',
            'fac-4',
            'fac-5'
          ],
          sourceFeed: 'nws',
        ),
        tierKey: AlertTierKey.critical,
        tierConfig: MobileAlertProfile.defaults().tiers[AlertTierKey.critical]!,
      );

      await tester.pumpWidget(
        MaterialApp(
          theme: MissionControlTheme.darkTheme,
          home: AlarmOverlayScreen(
            alarmEvent: alarmEvent,
            loadFacilities: () => facilitiesCompleter.future,
          ),
        ),
      );

      // Renders immediately without waiting on facility preload
      expect(find.text('CRITICAL ALARM'), findsOneWidget);
      expect(find.text('NWS'), findsOneWidget);
      expect(find.textContaining('Expires '), findsOneWidget);
      expect(find.text('Extreme'), findsOneWidget);
      expect(find.text('Tornado Warning'), findsOneWidget);
      expect(
        find.text(
            'Tornado Warning issued for Dallas County until 6:45 PM CDT.'),
        findsOneWidget,
      );
      expect(find.text('Impacted Facilities (5)'), findsOneWidget);
      expect(find.text('+2 additional monitored facilities'), findsOneWidget);
      expect(find.text('SILENCE & DISMISS'), findsOneWidget);
      expect(find.text('SILENCE & ACKNOWLEDGE'), findsNothing);

      // Complete facility preload and verify names + state codes render
      facilitiesCompleter.complete(const [
        Facility(
            id: 'fac-1',
            name: 'Dallas Hub North',
            lat: 32.85,
            lon: -96.80,
            state: 'TX'),
        Facility(
            id: 'fac-2',
            name: 'Fort Worth Logistics',
            lat: 32.75,
            lon: -97.33,
            state: 'TX'),
        Facility(
            id: 'fac-3',
            name: 'Irving Data Center',
            lat: 32.81,
            lon: -96.95,
            state: 'TX'),
        Facility(
            id: 'fac-4',
            name: 'Plano Annex',
            lat: 33.02,
            lon: -96.70,
            state: 'TX'),
        Facility(
            id: 'fac-5',
            name: 'Arlington Depot',
            lat: 32.73,
            lon: -97.11,
            state: 'TX'),
      ]);
      await tester.pumpAndSettle();

      expect(find.text('Dallas Hub North · TX'), findsOneWidget);
      expect(find.text('Fort Worth Logistics · TX'), findsOneWidget);
      expect(find.text('Irving Data Center · TX'), findsOneWidget);
      expect(find.text('IMPACT'), findsNWidgets(3));
      expect(find.text('Plano Annex · TX'), findsNothing);
      expect(find.text('+2 additional monitored facilities'), findsOneWidget);
    });

    testWidgets('tapping SILENCE & DISMISS stops audio and closes the overlay',
        (tester) async {
      var stopAudioCalled = 0;
      final alarmEvent = _makeAlarmEvent(
        id: 'dismiss-1',
        event: 'Tornado Warning',
        headline: 'Take shelter immediately.',
      );
      final alarmNotifier = ValueNotifier<ActiveAlarmEvent?>(alarmEvent);
      addTearDown(alarmNotifier.dispose);

      await tester.pumpWidget(
        MaterialApp(
          theme: MissionControlTheme.darkTheme,
          home: Builder(
            builder: (context) => Scaffold(
              body: Center(
                child: ElevatedButton(
                  onPressed: () {
                    Navigator.of(context).push(
                      MaterialPageRoute<void>(
                        settings: const RouteSettings(
                            name: AlarmOverlayScreen.routeName),
                        fullscreenDialog: true,
                        builder: (_) => AlarmOverlayScreen(
                          alarmEvent: alarmEvent,
                          alarmListenable: alarmNotifier,
                          loadFacilities: () async => const [],
                          onStopAudio: () async {
                            stopAudioCalled++;
                            alarmNotifier.value = null;
                          },
                        ),
                      ),
                    );
                  },
                  child: const Text('OPEN ALARM'),
                ),
              ),
            ),
          ),
        ),
      );

      await tester.tap(find.text('OPEN ALARM'));
      await tester.pumpAndSettle();
      expect(find.byType(AlarmOverlayScreen), findsOneWidget);

      await tester.tap(find.text('SILENCE & DISMISS'));
      await tester.pumpAndSettle();

      expect(stopAudioCalled, 1);
      expect(find.byType(AlarmOverlayScreen), findsNothing);
    });

    testWidgets(
        'tapping Silence & View Full Alert Details stops audio, loads facilities, and renders facility names in UI and SitRep',
        (tester) async {
      String? copiedClipboardText;
      TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger
          .setMockMethodCallHandler(SystemChannels.platform, (call) async {
        if (call.method == 'Clipboard.setData') {
          final args = call.arguments as Map<dynamic, dynamic>;
          copiedClipboardText = args['text'] as String?;
        }
        return null;
      });
      addTearDown(() {
        TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger
            .setMockMethodCallHandler(SystemChannels.platform, null);
      });

      var stopAudioCalled = 0;
      final alarmEvent = _makeAlarmEvent(
        id: 'detail-handoff-1',
        event: 'Tornado Warning',
        headline: 'Confirmed radar-indicated rotation near operations hubs.',
        affectedFacilityIds: const ['fac-101', 'fac-202'],
      );
      const cachedFacilities = [
        Facility(
          id: 'fac-101',
          name: 'Dallas Command Center',
          lat: 32.78,
          lon: -96.80,
          state: 'TX',
        ),
        Facility(
          id: 'fac-202',
          name: 'Fort Worth Distribution Hub',
          lat: 32.75,
          lon: -97.33,
          state: 'TX',
        ),
      ];

      final alarmNotifier = ValueNotifier<ActiveAlarmEvent?>(alarmEvent);
      addTearDown(alarmNotifier.dispose);

      await tester.pumpWidget(
        MaterialApp(
          theme: MissionControlTheme.darkTheme,
          home: AlarmOverlayScreen(
            alarmEvent: alarmEvent,
            alarmListenable: alarmNotifier,
            onStopAudio: () async {
              stopAudioCalled++;
              alarmNotifier.value = null;
            },
            loadFacilities: () async => cachedFacilities,
          ),
        ),
      );
      await tester.pumpAndSettle();

      await tester.tap(find.text('Silence & View Full Alert Details'));
      await tester.pumpAndSettle();

      expect(stopAudioCalled, 1);
      expect(find.byType(AlertDetailScreen), findsOneWidget);

      // Facility names appear in AlertDetailScreen body instead of raw IDs
      expect(find.text('Dallas Command Center'), findsOneWidget);
      expect(find.text('Fort Worth Distribution Hub'), findsOneWidget);
      expect(find.textContaining('fac-101'), findsNothing);
      expect(find.textContaining('fac-202'), findsNothing);

      // Tap copy SitRep button and verify clipboard text uses facility names
      await tester.tap(find.byIcon(Icons.copy));
      await tester.pumpAndSettle();

      expect(copiedClipboardText, isNotNull);
      expect(copiedClipboardText, contains('Dallas Command Center'));
      expect(copiedClipboardText, contains('Fort Worth Distribution Hub'));
      expect(copiedClipboardText, isNot(contains('fac-101')));
      expect(copiedClipboardText, isNot(contains('fac-202')));
    });

    testWidgets(
        'detail handoff still opens AlertDetailScreen gracefully if facility lookup throws',
        (tester) async {
      final alarmEvent = _makeAlarmEvent(
        id: 'detail-fallback-1',
        event: 'Hurricane Warning',
        affectedFacilityIds: const ['fac-999'],
      );

      await tester.pumpWidget(
        MaterialApp(
          theme: MissionControlTheme.darkTheme,
          home: AlarmOverlayScreen(
            alarmEvent: alarmEvent,
            onStopAudio: () async {},
            loadFacilities: () async => throw Exception('SQLite unavailable'),
          ),
        ),
      );
      await tester.pumpAndSettle();

      await tester.tap(find.text('Silence & View Full Alert Details'));
      await tester.pumpAndSettle();

      expect(find.byType(AlertDetailScreen), findsOneWidget);
      expect(find.text('fac-999'), findsOneWidget);
    });
  });

  group('NotificationService activeAlarm preservation', () {
    test(
        'showAlertNotification keeps activeAlarm populated after restarting alarm audio',
        () async {
      final alert = HazardAlert(
        id: 'notif-alarm-1',
        event: 'Tornado Warning',
        headline: 'Immediate shelter required',
        severity: 'Extreme',
        effective: DateTime.now(),
        expires: DateTime.now().add(const Duration(hours: 1)),
        sourceFeed: 'nws',
      );

      await NotificationService.instance.showAlertNotification(
        alert,
        forcedTier: AlertTierKey.critical,
      );

      expect(NotificationService.instance.activeAlarm.value, isNotNull);
      expect(NotificationService.instance.activeAlarm.value?.alert.id,
          'notif-alarm-1');

      await NotificationService.instance.stopAudio();
      expect(NotificationService.instance.activeAlarm.value, isNull);
    });

    test('Android alarm notification silence action label is SILENCE', () {
      expect(NotificationService.silenceActionLabel, 'SILENCE');
    });
  });
}
