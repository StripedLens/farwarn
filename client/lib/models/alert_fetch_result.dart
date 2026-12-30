// client/lib/models/alert_fetch_result.dart
// Typed sync result and failure classification for hazard alert fetches.

import 'package:intl/intl.dart';
import 'alert.dart';
import 'feed_status.dart';
import 'tropical_system.dart';

export 'feed_status.dart';

enum AlertDataSource {
  live,
  cachedFallback,
  unavailable,
}

enum AlertFetchFailureKind {
  none,
  network,
  timeout,
  auth,
  server,
  parse,
}

class AlertFetchResult {
  final List<HazardAlert> alerts;
  final AlertDataSource source;
  final AlertFetchFailureKind failureCategory;
  final String? errorMessage;
  final DateTime? lastSyncedAt;
  final int? statusCode;
  final FeedStatusSnapshot? feedStatus;
  final List<AlertResolution> recentResolutions;
  final List<TropicalSystem> tropicalSystems;

  const AlertFetchResult({
    required this.alerts,
    required this.source,
    required this.failureCategory,
    this.errorMessage,
    this.lastSyncedAt,
    this.statusCode,
    this.feedStatus,
    this.recentResolutions = const [],
    this.tropicalSystems = const [],
  });

  bool get isLive => source == AlertDataSource.live;
  bool get isCachedFallback => source == AlertDataSource.cachedFallback;
  bool get isUnavailable => source == AlertDataSource.unavailable;
  bool get isAuthError => failureCategory == AlertFetchFailureKind.auth;
  bool get hasDegradedFeeds => feedStatus?.hasDegradedFeeds ?? false;
  bool get isFeedDegraded => isLive && hasDegradedFeeds;
  bool get isAllFeedsHealthy => isLive && !hasDegradedFeeds;

  String? get formattedLastSyncedAt =>
      lastSyncedAt != null ? formatLastSyncedAt(lastSyncedAt!) : null;
}

String formatLastSyncedAt(DateTime timestamp) {
  return DateFormat('MMM d, h:mm a').format(timestamp.toLocal());
}
