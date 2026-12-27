// client/lib/utils/alert_navigation.dart
// Shared navigation helper for opening AlertDetailScreen with consistent map and facility callbacks.

// ignore: deprecated_member_use
import 'package:flutter/material.dart';

import '../models/alert.dart';
import '../models/facility.dart';
import '../screens/alert_detail_screen.dart';

/// Builds a [MaterialPageRoute] for [AlertDetailScreen] with consistent
/// live-alert map focus and facility navigation callbacks.
MaterialPageRoute<void> buildAlertDetailRoute({
  required HazardAlert alert,
  required List<Facility> facilities,
  required void Function(HazardAlert alert, List<Facility> facilities)?
      onViewAlertOnMap,
  required void Function(Facility facility)? onViewFacilityOnMap,
  bool hydrationFailed = false,
  Future<HazardAlert?> Function()? onRetryHydration,
}) {
  return MaterialPageRoute<void>(
    builder: (_) => AlertDetailScreen(
      alert: alert,
      facilities: facilities,
      hydrationFailed: hydrationFailed,
      onRetryHydration: onRetryHydration,
      onViewOnMap: onViewAlertOnMap != null
          ? (liveAlert) => onViewAlertOnMap(liveAlert, facilities)
          : null,
      onFacilityTap: onViewFacilityOnMap,
    ),
  );
}

/// Pushes [AlertDetailScreen] onto [navigator] (or [Navigator.of(context)])
/// using [buildAlertDetailRoute].
Future<void> openAlertDetail({
  required BuildContext context,
  NavigatorState? navigator,
  required HazardAlert alert,
  required List<Facility> facilities,
  required void Function(HazardAlert alert, List<Facility> facilities)?
      onViewAlertOnMap,
  required void Function(Facility facility)? onViewFacilityOnMap,
  bool hydrationFailed = false,
  Future<HazardAlert?> Function()? onRetryHydration,
  bool replace = false,
}) {
  final nav = navigator ?? Navigator.of(context);
  final route = buildAlertDetailRoute(
    alert: alert,
    facilities: facilities,
    onViewAlertOnMap: onViewAlertOnMap,
    onViewFacilityOnMap: onViewFacilityOnMap,
    hydrationFailed: hydrationFailed,
    onRetryHydration: onRetryHydration,
  );
  if (replace) {
    return nav.pushReplacement<void, void>(route);
  }
  return nav.push<void>(route);
}
