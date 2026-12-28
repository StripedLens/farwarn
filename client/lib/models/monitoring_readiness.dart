// client/lib/models/monitoring_readiness.dart
// Unified monitoring readiness state machine shared across Map, Facilities, and Alerts tabs.

import '../services/alert_store.dart';
import '../services/facility_store.dart';
import 'alert_fetch_result.dart';

/// Canonical operational readiness state for hazard monitoring across all tabs.
enum MonitoringReadiness {
  /// Facilities or initial alert telemetry are still loading.
  loading,

  /// Alert telemetry sync failed due to expired/missing authentication (HTTP 401/403).
  authRequired,

  /// Alert telemetry is unavailable, offline (cached fallback), or one or more upstream feeds are degraded.
  degraded,

  /// Telemetry is healthy with zero active alerts and zero facilities, and the user is signed out.
  unauthenticatedEmpty,

  /// Telemetry is healthy with zero active alerts and zero facilities, and the user is authenticated.
  noFacilities,

  /// Telemetry is healthy and at least one active hazard alert is present.
  activeHazards,

  /// Telemetry is healthy, facilities are loaded and non-empty, and zero active alerts exist.
  allClear,
}

extension MonitoringReadinessX on MonitoringReadiness {
  /// Whether the user must add/sync a facility or sign in before monitoring is active.
  bool get requiresSetup =>
      this == MonitoringReadiness.noFacilities ||
      this == MonitoringReadiness.unauthenticatedEmpty;

  /// Whether alert telemetry sync is currently impaired (auth error, offline, or degraded feed).
  bool get isImpaired =>
      this == MonitoringReadiness.authRequired ||
      this == MonitoringReadiness.degraded;
}

class MonitoringReadinessResolver {
  const MonitoringReadinessResolver._();

  /// Derives [MonitoringReadiness] from explicit store snapshot values.
  ///
  /// Guarantees [MonitoringReadiness.allClear] is only returned when:
  /// `facilitiesLoaded && facilityCount > 0 && activeAlertCount == 0 && !isDegraded && !isAuthError`.
  static MonitoringReadiness resolve({
    required bool facilitiesLoaded,
    required int facilityCount,
    required bool alertsLoading,
    required AlertFetchResult? fetchResult,
    required int activeAlertCount,
    required bool isAuthenticated,
  }) {
    if (!facilitiesLoaded || alertsLoading) {
      return MonitoringReadiness.loading;
    }

    if (fetchResult != null && fetchResult.isAuthError) {
      return MonitoringReadiness.authRequired;
    }

    final bool isDegraded =
        fetchResult == null || !fetchResult.isAllFeedsHealthy;
    if (isDegraded) {
      return MonitoringReadiness.degraded;
    }

    if (activeAlertCount > 0) {
      return MonitoringReadiness.activeHazards;
    }

    if (facilityCount <= 0) {
      return isAuthenticated
          ? MonitoringReadiness.noFacilities
          : MonitoringReadiness.unauthenticatedEmpty;
    }

    return MonitoringReadiness.allClear;
  }

  /// Convenience resolver reading live state directly from [FacilityStore] and [AlertStore].
  static MonitoringReadiness resolveFromStores({
    required FacilityStore facilityStore,
    required AlertStore alertStore,
    required bool isAuthenticated,
  }) {
    return resolve(
      facilitiesLoaded: facilityStore.isLoaded,
      facilityCount: facilityStore.facilities.length,
      alertsLoading: alertStore.isLoading,
      fetchResult: alertStore.fetchResult,
      activeAlertCount: alertStore.activeAlerts.length,
      isAuthenticated: isAuthenticated,
    );
  }
}
