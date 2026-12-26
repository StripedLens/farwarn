// client/lib/models/notification_history.dart
// Typed models for persistent 7-day notification delivery and alert resolution history.

class ChannelDeliveryOutcome {
  final String channel;
  final String status; // 'sent' | 'failed' | 'suppressed'
  final int? durationMs;
  final String? error;
  final String? reason;

  const ChannelDeliveryOutcome({
    required this.channel,
    required this.status,
    this.durationMs,
    this.error,
    this.reason,
  });

  bool get isSent => status == 'sent';
  bool get isFailed => status == 'failed';
  bool get isSuppressed => status == 'suppressed';

  String get displayName {
    switch (channel.toLowerCase()) {
      case 'push':
      case 'fcm':
        return 'Push (FCM)';
      case 'email':
        return 'Email';
      case 'telegram':
        return 'Telegram';
      case 'whatsapp':
        return 'WhatsApp';
      case 'signal':
        return 'Signal';
      default:
        return channel.isEmpty
            ? 'Channel'
            : channel[0].toUpperCase() + channel.substring(1);
    }
  }

  String get shortLabel {
    switch (channel.toLowerCase()) {
      case 'push':
      case 'fcm':
        return 'Push';
      case 'email':
        return 'Email';
      case 'telegram':
        return 'Telegram';
      case 'whatsapp':
        return 'WhatsApp';
      case 'signal':
        return 'Signal';
      default:
        return displayName;
    }
  }

  String get badgeLabel {
    final suffix = isSent ? 'Sent' : (isFailed ? 'Failed' : 'Suppressed');
    return '$shortLabel $suffix';
  }

  factory ChannelDeliveryOutcome.fromJson(Map<String, dynamic> json) {
    final rawDuration = json['durationMs'];
    return ChannelDeliveryOutcome(
      channel: (json['channel'] ?? 'unknown').toString().toLowerCase(),
      status: (json['status'] ?? 'failed').toString().toLowerCase(),
      durationMs: rawDuration is num ? rawDuration.round() : null,
      error: json['error']?.toString(),
      reason: json['reason']?.toString(),
    );
  }
}

class NotificationHistoryEntry {
  final String id;
  final String type; // 'dispatch' | 'resolution'
  final DateTime timestamp;
  final String alertId;
  final String event;
  final String severity;
  final String source;
  final String dispatchType;
  final String? resolutionType; // 'expired' | 'cancelled'
  final DateTime? expiresAt;
  final String areaDesc;
  final List<String> locationIds;
  final List<String> locationNames;
  final bool isEnterpriseWide;
  final String
      status; // 'sent' | 'partial' | 'failed' | 'suppressed' | 'resolved'
  final List<ChannelDeliveryOutcome> channels;

  const NotificationHistoryEntry({
    required this.id,
    required this.type,
    required this.timestamp,
    required this.alertId,
    required this.event,
    required this.severity,
    required this.source,
    required this.dispatchType,
    this.resolutionType,
    this.expiresAt,
    required this.areaDesc,
    required this.locationIds,
    required this.locationNames,
    required this.isEnterpriseWide,
    required this.status,
    required this.channels,
  });

  bool get isResolution => type == 'resolution' || status == 'resolved';
  bool get hasFailure =>
      status == 'failed' ||
      status == 'partial' ||
      channels.any((c) => c.isFailed);
  bool get hasSuppression =>
      status == 'suppressed' || channels.any((c) => c.isSuppressed);

  String get outcomeLabel {
    if (isResolution) {
      return resolutionType == 'cancelled' ? 'Cancelled Early' : 'Expired';
    }
    switch (status) {
      case 'sent':
        return 'All Sent';
      case 'partial':
        return 'Partial Failure';
      case 'failed':
        return 'Failed';
      case 'suppressed':
        return 'Suppressed';
      default:
        return status;
    }
  }

  String get locationSummary {
    if (locationNames.isNotEmpty) {
      if (locationNames.length <= 2) return locationNames.join(', ');
      return '${locationNames.take(2).join(', ')} +${locationNames.length - 2}';
    }
    if (locationIds.isNotEmpty) {
      return locationIds.take(2).join(', ');
    }
    if (isEnterpriseWide) return 'All Monitored Locations';
    return areaDesc.isNotEmpty ? areaDesc : 'Monitored Region';
  }

  factory NotificationHistoryEntry.fromJson(Map<String, dynamic> json) {
    final rawTs = json['timestamp'];
    DateTime parsedTs;
    if (rawTs is num) {
      parsedTs = DateTime.fromMillisecondsSinceEpoch(rawTs.toInt(), isUtc: true)
          .toLocal();
    } else if (json['isoTimestamp'] != null) {
      parsedTs =
          DateTime.tryParse(json['isoTimestamp'].toString())?.toLocal() ??
              DateTime.now();
    } else {
      parsedTs = DateTime.now();
    }

    DateTime? parsedExp;
    if (json['expiresAt'] != null && json['expiresAt'].toString().isNotEmpty) {
      parsedExp = DateTime.tryParse(json['expiresAt'].toString())?.toLocal();
    }

    final rawChannels = json['channels'] as List<dynamic>? ?? const [];
    return NotificationHistoryEntry(
      id: (json['id'] ?? '').toString(),
      type: (json['type'] ?? 'dispatch').toString().toLowerCase(),
      timestamp: parsedTs,
      alertId: (json['alertId'] ?? '').toString(),
      event: (json['event'] ?? 'Hazard Alert').toString(),
      severity: (json['severity'] ?? 'Moderate').toString(),
      source: (json['source'] ?? 'nws').toString(),
      dispatchType: (json['dispatchType'] ?? 'new').toString(),
      resolutionType: json['resolutionType']?.toString(),
      expiresAt: parsedExp,
      areaDesc: (json['areaDesc'] ?? '').toString(),
      locationIds: (json['locationIds'] as List<dynamic>? ?? const [])
          .map((e) => e.toString())
          .toList(),
      locationNames: (json['locationNames'] as List<dynamic>? ?? const [])
          .map((e) => e.toString())
          .toList(),
      isEnterpriseWide: json['isEnterpriseWide'] == true,
      status: (json['status'] ?? 'sent').toString().toLowerCase(),
      channels: rawChannels
          .whereType<Map<String, dynamic>>()
          .map(ChannelDeliveryOutcome.fromJson)
          .toList(),
    );
  }
}

class NotificationHistoryPage {
  final List<NotificationHistoryEntry> items;
  final int total;
  final int limit;
  final int offset;
  final String? nextCursor;
  final bool hasMore;
  final int retentionDays;

  const NotificationHistoryPage({
    required this.items,
    required this.total,
    this.limit = 25,
    this.offset = 0,
    this.nextCursor,
    required this.hasMore,
    this.retentionDays = 7,
  });

  factory NotificationHistoryPage.fromJson(Map<String, dynamic> json) {
    final rawItems = json['items'] as List<dynamic>? ?? const [];
    return NotificationHistoryPage(
      items: rawItems
          .whereType<Map<String, dynamic>>()
          .map(NotificationHistoryEntry.fromJson)
          .toList(),
      total: (json['total'] as num?)?.toInt() ?? rawItems.length,
      limit: (json['limit'] as num?)?.toInt() ?? 25,
      offset: (json['offset'] as num?)?.toInt() ?? 0,
      nextCursor: json['nextCursor']?.toString(),
      hasMore: json['hasMore'] == true,
      retentionDays: (json['retentionDays'] as num?)?.toInt() ?? 7,
    );
  }
}

class NotificationHistoryFetchResult {
  final NotificationHistoryPage? page;
  final String? errorMessage;
  final bool isAuthError;
  final int? statusCode;

  const NotificationHistoryFetchResult({
    this.page,
    this.errorMessage,
    this.isAuthError = false,
    this.statusCode,
  });

  bool get isSuccess => page != null && errorMessage == null;
}
