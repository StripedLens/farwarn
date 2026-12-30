// client/test/monitoring_readiness_test.dart
// Unit and widget tests for MonitoringReadiness state machine, MonitoringSetupSheet,
// cross-tab consistency (Map, Facilities, Alerts), and onboarding handoff.

import 'dart:typed_data';

// ignore: deprecated_member_use
import 'package:flutter/material.dart';
import 'package:flutter_map/flutter_map.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:region_alerts_client/main.dart';
import 'package:region_alerts_client/models/alert.dart';
import 'package:region_alerts_client/models/facility.dart';
import 'package:region_alerts_client/models/monitoring_readiness.dart';
import 'package:region_alerts_client/screens/facility_list_screen.dart';
import 'package:region_alerts_client/screens/map_screen.dart';
import 'package:region_alerts_client/screens/onboarding_screen.dart';
import 'package:region_alerts_client/services/alert_store.dart';
import 'package:region_alerts_client/services/api_service.dart';
import 'package:region_alerts_client/services/auth_service.dart';
import 'package:region_alerts_client/services/database_service.dart';
import 'package:region_alerts_client/services/facility_store.dart';
import 'package:region_alerts_client/theme.dart';
import 'package:shared_preferences/shared_preferences.dart';

final Uint8List _transparentPng = Uint8List.fromList(<int>[
  0x89,
  0x50,
  0x4E,
  0x47,
  0x0D,
  0x0A,
  0x1A,
  0x0A,
  0x00,
  0x00,
  0x00,
  0x0D,
  0x49,
  0x48,
  0x44,
  0x52,
  0x00,
  0x00,
  0x00,
  0x01,
  0x00,
  0x00,
  0x00,
  0x01,
  0x08,
  0x06,
  0x00,
  0x00,
  0x00,
  0x1F,
  0x15,
  0xC4,
  0x89,
  0x00,
  0x00,
  0x00,
  0x0A,
  0x49,
  0x44,
  0x41,
  0x54,
  0x78,
  0x9C,
  0x63,
  0x00,
  0x01,
  0x00,
  0x00,
  0x05,
  0x00,
  0x01,
  0x0D,
  0x0A,
  0x2D,
  0xB4,
  0x00,
  0x00,
  0x00,
  0x00,
  0x49,
  0x45,
  0x4E,
  0x44,
  0xAE,
  0x42,
  0x60,
  0x82,
]);

class _MemoryTileProvider extends TileProvider {
  @override
  ImageProvider getImage(TileCoordinates coordinates, TileLayer options) {
    return MemoryImage(_transparentPng);
  }
}

Facility _sampleFacility({String id = 'fac-1', String name = 'Charleston HQ'}) {
  return Facility(
    id: id,
    name: name,
    lat: 32.7765,
    lon: -79.9311,
    state: 'SC',
    county: 'Charleston',
  );
}

HazardAlert _sampleAlert({String id = 'alert-1'}) {
  final now = DateTime.now().toUtc();
  return HazardAlert(
    id: id,
    event: 'Tornado Warning',
    headline: 'Tornado Warning issued for Charleston County',
    severity: 'Extreme',
    effective: now.subtract(const Duration(minutes: 10)),
    expires: now.add(const Duration(hours: 1)),
    affectedFacilityIds: const ['fac-1'],
    sourceFeed: 'nws',
  );
}

AlertFetchResult _liveHealthyResult({List<HazardAlert> alerts = const []}) {
  return AlertFetchResult(
    alerts: alerts,
    source: AlertDataSource.live,
    failureCategory: AlertFetchFailureKind.none,
    lastSyncedAt: DateTime.utc(2026, 6, 1, 15, 30),
  );
}

AlertFetchResult _degradedFeedResult({List<HazardAlert> alerts = const []}) {
  return AlertFetchResult(
    alerts: alerts,
    source: AlertDataSource.live,
    failureCategory: AlertFetchFailureKind.none,
    lastSyncedAt: DateTime.utc(2026, 6, 1, 15, 30),
    feedStatus: const FeedStatusSnapshot(
      feeds: {
        'nws': FeedProviderStatus(
          key: 'nws',
          ok: false,
          status: 'degraded',
          unreachableMins: 12,
        ),
        'usgs': FeedProviderStatus(
          key: 'usgs',
          ok: true,
          status: 'healthy',
          unreachableMins: 0,
        ),
      },
    ),
  );
}

void main() {
  setUp(() {
    SharedPreferences.setMockInitialValues({});
    FlutterSecureStorage.setMockInitialValues({});
    AuthService.instance.resetForTesting();
    ApiService.resetAlertsCacheForTesting();
    ApiService.fetchAlertsOverride = null;
    ApiService.syncCatalogOverride = null;
    DatabaseService.getFacilitiesOverride = null;
    DatabaseService.getGroupsOverride = null;
  });

  tearDown(() {
    AuthService.instance.resetForTesting();
    ApiService.resetAlertsCacheForTesting();
    ApiService.fetchAlertsOverride = null;
    ApiService.syncCatalogOverride = null;
    DatabaseService.getFacilitiesOverride = null;
    DatabaseService.getGroupsOverride = null;
  });

  group('MonitoringReadinessResolver unit tests', () {
    test('returns loading while facilities or alerts are still loading', () {
      expect(
        MonitoringReadinessResolver.resolve(
          facilitiesLoaded: false,
          facilityCount: 0,
          alertsLoading: false,
          fetchResult: _liveHealthyResult(),
          activeAlertCount: 0,
          isAuthenticated: true,
        ),
        MonitoringReadiness.loading,
      );
      expect(
        MonitoringReadinessResolver.resolve(
          facilitiesLoaded: true,
          facilityCount: 2,
          alertsLoading: true,
          fetchResult: null,
          activeAlertCount: 0,
          isAuthenticated: true,
        ),
        MonitoringReadiness.loading,
      );
    });

    test('returns authRequired on auth error even with zero facilities', () {
      const authFailure = AlertFetchResult(
        alerts: [],
        source: AlertDataSource.unavailable,
        failureCategory: AlertFetchFailureKind.auth,
        statusCode: 401,
        errorMessage: 'Unauthorized',
      );
      expect(
        MonitoringReadinessResolver.resolve(
          facilitiesLoaded: true,
          facilityCount: 0,
          alertsLoading: false,
          fetchResult: authFailure,
          activeAlertCount: 0,
          isAuthenticated: false,
        ),
        MonitoringReadiness.authRequired,
      );
    });

    test(
        'returns degraded for null, unavailable, cachedFallback, and degraded feeds',
        () {
      final variants = <AlertFetchResult?>[
        null,
        const AlertFetchResult(
          alerts: [],
          source: AlertDataSource.unavailable,
          failureCategory: AlertFetchFailureKind.network,
          errorMessage: 'Offline',
        ),
        AlertFetchResult(
          alerts: const [],
          source: AlertDataSource.cachedFallback,
          failureCategory: AlertFetchFailureKind.timeout,
          lastSyncedAt: DateTime.utc(2026, 6, 1, 15, 0),
        ),
        _degradedFeedResult(),
      ];

      for (final result in variants) {
        for (final count in [0, 3]) {
          expect(
            MonitoringReadinessResolver.resolve(
              facilitiesLoaded: true,
              facilityCount: count,
              alertsLoading: false,
              fetchResult: result,
              activeAlertCount: 0,
              isAuthenticated: true,
            ),
            MonitoringReadiness.degraded,
          );
        }
      }
    });

    test('returns unauthenticatedEmpty vs noFacilities when facilityCount == 0',
        () {
      expect(
        MonitoringReadinessResolver.resolve(
          facilitiesLoaded: true,
          facilityCount: 0,
          alertsLoading: false,
          fetchResult: _liveHealthyResult(),
          activeAlertCount: 0,
          isAuthenticated: false,
        ),
        MonitoringReadiness.unauthenticatedEmpty,
      );

      expect(
        MonitoringReadinessResolver.resolve(
          facilitiesLoaded: true,
          facilityCount: 0,
          alertsLoading: false,
          fetchResult: _liveHealthyResult(),
          activeAlertCount: 0,
          isAuthenticated: true,
        ),
        MonitoringReadiness.noFacilities,
      );
    });

    test('returns activeHazards when healthy and active alerts exist', () {
      final alert = _sampleAlert();
      expect(
        MonitoringReadinessResolver.resolve(
          facilitiesLoaded: true,
          facilityCount: 1,
          alertsLoading: false,
          fetchResult: _liveHealthyResult(alerts: [alert]),
          activeAlertCount: 1,
          isAuthenticated: true,
        ),
        MonitoringReadiness.activeHazards,
      );
    });

    test(
        'returns allClear strictly when loaded, facilities non-empty, 0 alerts, and healthy',
        () {
      expect(
        MonitoringReadinessResolver.resolve(
          facilitiesLoaded: true,
          facilityCount: 1,
          alertsLoading: false,
          fetchResult: _liveHealthyResult(),
          activeAlertCount: 0,
          isAuthenticated: true,
        ),
        MonitoringReadiness.allClear,
      );
    });

    test('proves allClear is NEVER returned when facilities.isEmpty is true',
        () {
      final results = <AlertFetchResult?>[
        null,
        _liveHealthyResult(),
        _liveHealthyResult(alerts: [_sampleAlert()]),
        _degradedFeedResult(),
        const AlertFetchResult(
          alerts: [],
          source: AlertDataSource.unavailable,
          failureCategory: AlertFetchFailureKind.network,
        ),
        const AlertFetchResult(
          alerts: [],
          source: AlertDataSource.unavailable,
          failureCategory: AlertFetchFailureKind.auth,
        ),
        const AlertFetchResult(
          alerts: [],
          source: AlertDataSource.cachedFallback,
          failureCategory: AlertFetchFailureKind.timeout,
        ),
      ];

      for (final loaded in [false, true]) {
        for (final alertsLoading in [false, true]) {
          for (final isAuthed in [false, true]) {
            for (final alertCount in [0, 1]) {
              for (final fetchResult in results) {
                final readiness = MonitoringReadinessResolver.resolve(
                  facilitiesLoaded: loaded,
                  facilityCount: 0,
                  alertsLoading: alertsLoading,
                  fetchResult: fetchResult,
                  activeAlertCount: alertCount,
                  isAuthenticated: isAuthed,
                );
                expect(
                  readiness,
                  isNot(MonitoringReadiness.allClear),
                  reason:
                      'allClear must be unreachable when facilities.isEmpty '
                      '(loaded=$loaded, alertsLoading=$alertsLoading, '
                      'isAuthed=$isAuthed, alertCount=$alertCount, '
                      'source=${fetchResult?.source})',
                );
              }
            }
          }
        }
      }
    });
  });

  group('MapScreen MonitoringReadiness & MonitoringSetupSheet', () {
    testWidgets(
        'renders amber Setup Required pill and docked MonitoringSetupSheet when authenticated with zero facilities, and triggers Sync Catalog Now',
        (tester) async {
      await ApiService.setAuthToken('valid-token');
      var syncCalls = 0;
      ApiService.syncCatalogOverride = () async {
        syncCalls++;
        return true;
      };
      DatabaseService.getFacilitiesOverride = () async => const [];
      ApiService.fetchAlertsOverride = () async => _liveHealthyResult();

      await tester.pumpWidget(
        MaterialApp(
          theme: MissionControlTheme.darkTheme,
          home: MapScreen(tileProvider: _MemoryTileProvider()),
        ),
      );
      await tester.pumpAndSettle();

      // Top status pill is amber with Setup Required copy (no green dot)
      final dotContainer =
          tester.widget<Container>(find.byKey(const Key('map_status_dot')));
      expect(
        (dotContainer.decoration as BoxDecoration).color,
        MissionControlTheme.alertAmber,
      );
      expect(
        find.text('Setup Required · 0 monitored facilities'),
        findsOneWidget,
      );

      // Docked setup sheet is expanded with both direct actions
      expect(
        find.byKey(const Key('monitoring_setup_sheet_expanded')),
        findsOneWidget,
      );
      expect(find.text('Monitoring Paused'), findsOneWidget);
      expect(
        find.byKey(const Key('setup_sheet_add_location_button')),
        findsOneWidget,
      );
      expect(
        find.byKey(const Key('setup_sheet_sync_catalog_button')),
        findsOneWidget,
      );

      // Tapping Sync Catalog Now invokes catalog sync
      await tester
          .tap(find.byKey(const Key('setup_sheet_sync_catalog_button')));
      await tester.pumpAndSettle();
      expect(syncCalls, 1);
    });

    testWidgets(
        'renders Sign In with Google action in MonitoringSetupSheet when unauthenticated with zero facilities',
        (tester) async {
      DatabaseService.getFacilitiesOverride = () async => const [];
      ApiService.fetchAlertsOverride = () async => _liveHealthyResult();

      await tester.pumpWidget(
        MaterialApp(
          theme: MissionControlTheme.darkTheme,
          home: MapScreen(tileProvider: _MemoryTileProvider()),
        ),
      );
      await tester.pumpAndSettle();

      expect(
        find.text('Setup Required · 0 monitored facilities'),
        findsOneWidget,
      );
      expect(
        find.byKey(const Key('setup_sheet_sign_in_button')),
        findsOneWidget,
      );
      expect(find.text('Sign In with Google'), findsOneWidget);
      expect(
        find.byKey(const Key('setup_sheet_add_location_button')),
        findsNothing,
      );
    });

    testWidgets(
        'defaults MonitoringSetupSheet to collapsed slim bar in compact landscape and allows toggling',
        (tester) async {
      tester.view.physicalSize = const Size(740, 360);
      tester.view.devicePixelRatio = 1.0;
      addTearDown(() {
        tester.view.resetPhysicalSize();
        tester.view.resetDevicePixelRatio();
      });

      await ApiService.setAuthToken('valid-token');
      DatabaseService.getFacilitiesOverride = () async => const [];
      ApiService.fetchAlertsOverride = () async => _liveHealthyResult();

      await tester.pumpWidget(
        MaterialApp(
          theme: MissionControlTheme.darkTheme,
          home: MapScreen(tileProvider: _MemoryTileProvider()),
        ),
      );
      await tester.pumpAndSettle();

      expect(find.byKey(const Key('map_status_compact_pill')), findsOneWidget);
      expect(find.text('Setup Required · 0 sites'), findsOneWidget);
      expect(
        find.byKey(const Key('monitoring_setup_sheet_collapsed')),
        findsOneWidget,
      );

      // Verify collapsed sheet does not overlap the top status pill
      final topPillRect =
          tester.getRect(find.byKey(const Key('map_status_compact_pill')));
      final collapsedRect = tester
          .getRect(find.byKey(const Key('monitoring_setup_sheet_collapsed')));
      expect(collapsedRect.top, greaterThan(topPillRect.bottom));

      // Toggle to expand
      await tester.tap(find.byKey(const Key('setup_sheet_toggle_button')));
      await tester.pumpAndSettle();
      expect(
        find.byKey(const Key('monitoring_setup_sheet_expanded')),
        findsOneWidget,
      );
    });

    testWidgets(
        'keeps MonitoringSetupSheet mutually exclusive with Layers sheet and Add Location sheet',
        (tester) async {
      tester.view
        ..physicalSize = const Size(412, 915)
        ..devicePixelRatio = 1;
      addTearDown(tester.view.reset);
      await ApiService.setAuthToken('valid-token');
      DatabaseService.getFacilitiesOverride = () async => const [];
      DatabaseService.getGroupsOverride = () async => const [];
      ApiService.fetchAlertsOverride = () async => _liveHealthyResult();

      await tester.pumpWidget(
        MaterialApp(
          theme: MissionControlTheme.darkTheme,
          home: MapScreen(tileProvider: _MemoryTileProvider()),
        ),
      );
      await tester.pumpAndSettle();

      expect(
        find.byKey(const Key('monitoring_setup_sheet_expanded')),
        findsOneWidget,
      );

      // Open Layers & Filters sheet -> MonitoringSetupSheet is hidden
      await tester.tap(find.byKey(const Key('map_layers_button')));
      await tester.pumpAndSettle();
      expect(
        find.byKey(const Key('monitoring_setup_sheet_expanded')),
        findsNothing,
      );

      // Close Layers & Filters sheet -> MonitoringSetupSheet returns
      Navigator.of(tester.element(find.byType(MapScreen))).pop();
      await tester.pumpAndSettle();
      expect(
        find.byKey(const Key('monitoring_setup_sheet_expanded')),
        findsOneWidget,
      );

      // Open Add Location sheet -> MonitoringSetupSheet is hidden
      await tester
          .tap(find.byKey(const Key('setup_sheet_add_location_button')));
      await tester.pumpAndSettle();
      expect(
        find.byKey(const Key('monitoring_setup_sheet_expanded')),
        findsNothing,
      );
    });
  });

  group('Cross-tab MonitoringReadiness consistency & transition', () {
    testWidgets(
        'ActiveAlertsListScreen renders Monitoring Paused instead of green All Clear when zero facilities exist',
        (tester) async {
      await ApiService.setAuthToken('valid-token');
      DatabaseService.getFacilitiesOverride = () async => const [];
      ApiService.fetchAlertsOverride = () async => _liveHealthyResult();

      await tester.pumpWidget(
        MaterialApp(
          theme: MissionControlTheme.darkTheme,
          home: const ActiveAlertsListScreen(),
        ),
      );
      await tester.pumpAndSettle();

      expect(find.text('All Clear'), findsNothing);
      expect(find.text('Monitoring Paused'), findsOneWidget);
      expect(
        find.byKey(const Key('alerts_setup_add_location_button')),
        findsOneWidget,
      );
      expect(
        find.byKey(const Key('alerts_setup_sync_catalog_button')),
        findsOneWidget,
      );
    });

    testWidgets(
        'adding a first facility transitions all three tabs from noFacilities to allClear and dismisses MonitoringSetupSheet',
        (tester) async {
      await ApiService.setAuthToken('valid-token');
      var facilities = <Facility>[];
      final facilityStore = FacilityStore(
        loadFacilitiesFn: () async => facilities,
      );
      final alertStore = AlertStore(
        fetchAlertsFn: () async => _liveHealthyResult(),
      );
      addTearDown(() {
        facilityStore.dispose();
        alertStore.dispose();
      });

      await tester.pumpWidget(
        MaterialApp(
          theme: MissionControlTheme.darkTheme,
          home: MainNavigationShell(
            facilityStore: facilityStore,
            alertStore: alertStore,
            mapTileProvider: _MemoryTileProvider(),
          ),
        ),
      );
      await tester.pumpAndSettle();

      // Tab 0 (Map): amber Setup Required + MonitoringSetupSheet
      expect(
        find.text('Setup Required · 0 monitored facilities'),
        findsOneWidget,
      );
      expect(
        find.byKey(const Key('monitoring_setup_sheet_expanded')),
        findsOneWidget,
      );

      // Tab 1 (Facilities): No Facilities Cached
      await tester.tap(find.text('Facilities'));
      await tester.pumpAndSettle();
      expect(find.text('No Facilities Cached'), findsOneWidget);

      // Tab 2 (Alerts): Monitoring Paused (no green All Clear)
      await tester.tap(find.text('Alerts'));
      await tester.pumpAndSettle();
      expect(find.text('Monitoring Paused'), findsOneWidget);
      expect(find.text('All Clear'), findsNothing);

      // Add a first facility and refresh shared FacilityStore
      facilities = [_sampleFacility()];
      await facilityStore.refresh();
      await tester.pumpAndSettle();

      // Tab 2 (Alerts): now shows All Clear
      expect(find.text('All Clear'), findsOneWidget);
      expect(find.text('Monitoring Paused'), findsNothing);

      // Tab 1 (Facilities): shows the new facility
      await tester.tap(find.text('Facilities'));
      await tester.pumpAndSettle();
      expect(find.text('Charleston HQ'), findsOneWidget);
      expect(find.text('No Facilities Cached'), findsNothing);

      // Tab 0 (Map): setup sheet auto-dismissed and green dot shown
      await tester.tap(find.text('Map'));
      await tester.pumpAndSettle();
      expect(
        find.byKey(const Key('monitoring_setup_sheet_expanded')),
        findsNothing,
      );
      expect(
        find.text('0 active hazard alerts | 1 monitored facilities'),
        findsOneWidget,
      );
      final liveDot =
          tester.widget<Container>(find.byKey(const Key('map_status_dot')));
      expect(
        (liveDot.decoration as BoxDecoration).color,
        MissionControlTheme.safeGreen,
      );
    });

    testWidgets(
        'FacilityListScreen renders unauthenticatedEmpty vs noFacilities based on MonitoringReadiness',
        (tester) async {
      final facilityStore = FacilityStore(loadFacilitiesFn: () async => []);
      final alertStore = AlertStore(
        fetchAlertsFn: () async => _liveHealthyResult(),
      );
      addTearDown(() {
        facilityStore.dispose();
        alertStore.dispose();
      });
      await facilityStore.refresh();
      await alertStore.refresh();

      await tester.pumpWidget(
        MaterialApp(
          theme: MissionControlTheme.darkTheme,
          home: FacilityListScreen(
            facilityStore: facilityStore,
            alertStore: alertStore,
          ),
        ),
      );
      await tester.pumpAndSettle();

      // Unauthenticated -> Sign In with Google
      expect(find.text('No Facilities Cached'), findsOneWidget);
      expect(find.text('Sign In with Google'), findsOneWidget);
      expect(find.text('All Clear'), findsNothing);

      // Authenticate -> Add Location & Sync Catalog Now
      AuthService.instance.userNotifier.value = const AuthUserProfile(
        email: 'ops@example.com',
        name: 'Ops',
        role: 'admin',
      );
      await tester.pumpAndSettle();

      expect(find.text('Add Location'), findsOneWidget);
      expect(find.text('Sync Catalog Now'), findsOneWidget);
    });
  });

  group('OnboardingScreen handoff to MainNavigationShell', () {
    testWidgets(
        'completing onboarding with zero cached facilities surfaces MonitoringSetupSheet on Map tab',
        (tester) async {
      DatabaseService.getFacilitiesOverride = () async => const [];
      ApiService.fetchAlertsOverride = () async => _liveHealthyResult();
      ApiService.syncCatalogOverride = () async => true;

      var completed = false;
      late StateSetter outerSetState;

      await tester.pumpWidget(
        MaterialApp(
          theme: MissionControlTheme.darkTheme,
          home: StatefulBuilder(
            builder: (context, setState) {
              outerSetState = setState;
              if (!completed) {
                return OnboardingScreen(
                  onVerifyServer: (_) async => const ServerVerifyResult(
                    ok: true,
                    normalizedUrl: 'https://alerts.example.test',
                    host: 'alerts.example.test',
                    googleAuthEnabled: false,
                    message: 'Verified alerts.example.test',
                  ),
                  onSyncCatalog: () async => true,
                  onCompleted: () => outerSetState(() => completed = true),
                );
              }
              return MainNavigationShell(
                mapTileProvider: _MemoryTileProvider(),
              );
            },
          ),
        ),
      );
      await tester.pumpAndSettle();

      await tester.enterText(
        find.byType(TextField).first,
        'https://alerts.example.test',
      );
      await tester.tap(find.text('VERIFY SERVER'));
      await tester.pumpAndSettle();

      // Enter admin token and complete onboarding with zero facilities
      await tester.enterText(find.byType(TextField).last, 'admin-token');
      await tester.ensureVisible(find.text('Connect & Sync'));
      await tester.tap(find.text('Connect & Sync'));
      await tester.pumpAndSettle();

      expect(completed, isTrue);
      expect(
        find.text('Setup Required · 0 monitored facilities'),
        findsOneWidget,
      );
      expect(
        find.byKey(const Key('monitoring_setup_sheet_expanded')),
        findsOneWidget,
      );
    });
  });
}
