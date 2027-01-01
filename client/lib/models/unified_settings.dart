// client/lib/models/unified_settings.dart
// Data models for the unified 4-Screen Settings architecture:
//   1. User Alerts (/api/me/alerts)
//   2. User Contact Methods (/api/me/contacts)
//   3. Admin Feed Endpoints (/api/admin/feeds) — strictly 11 alerting feeds
//   4. Admin Dispatchers (/api/admin/dispatchers)

import 'alert_tier.dart';

/// Write-only secret metadata returned by the backend (never includes plaintext).
class SecretStatus {
  final bool configured;
  final String? source; // 'env' | 'saved' | null

  const SecretStatus({this.configured = false, this.source});

  factory SecretStatus.fromJson(dynamic raw) {
    if (raw is Map) {
      return SecretStatus(
        configured: raw['configured'] == true,
        source: raw['source']?.toString(),
      );
    }
    return const SecretStatus();
  }

  String get displayLabel {
    if (!configured) return 'Not configured';
    return source == 'env' ? 'Configured via environment' : 'Saved (••••••••)';
  }
}

/// Strictly the 11 cron-ingested alerting feeds (map-only layers excluded by design).
class AlertingFeedSpec {
  final String id;
  final String label;
  final int cadenceMinutes;
  final AlertTierKey defaultLevel;

  const AlertingFeedSpec({
    required this.id,
    required this.label,
    required this.cadenceMinutes,
    this.defaultLevel = AlertTierKey.standard,
  });

  static const List<AlertingFeedSpec> all = [
    AlertingFeedSpec(
        id: 'nws',
        label: 'NOAA NWS Alerts',
        cadenceMinutes: 2,
        defaultLevel: AlertTierKey.urgent),
    AlertingFeedSpec(
        id: 'usgs',
        label: 'USGS Earthquakes',
        cadenceMinutes: 5,
        defaultLevel: AlertTierKey.urgent),
    AlertingFeedSpec(
        id: 'nhc',
        label: 'NOAA NHC Tropical',
        cadenceMinutes: 15,
        defaultLevel: AlertTierKey.urgent),
    AlertingFeedSpec(
        id: 'nifc',
        label: 'NIFC Wildfires',
        cadenceMinutes: 30,
        defaultLevel: AlertTierKey.urgent),
    AlertingFeedSpec(
        id: 'spc',
        label: 'NOAA SPC Outlooks',
        cadenceMinutes: 360,
        defaultLevel: AlertTierKey.standard),
    AlertingFeedSpec(
        id: 'airnow',
        label: 'EPA AirNow',
        cadenceMinutes: 60,
        defaultLevel: AlertTierKey.subtle),
    AlertingFeedSpec(
        id: 'space',
        label: 'NOAA Space Weather',
        cadenceMinutes: 60,
        defaultLevel: AlertTierKey.subtle),
    AlertingFeedSpec(
        id: 'tides',
        label: 'NOAA Coastal Tides',
        cadenceMinutes: 15,
        defaultLevel: AlertTierKey.subtle),
    AlertingFeedSpec(
        id: 'ipaws',
        label: 'FEMA Public Alerts',
        cadenceMinutes: 5,
        defaultLevel: AlertTierKey.critical),
    AlertingFeedSpec(
        id: 'wpc',
        label: 'NOAA WPC Rainfall',
        cadenceMinutes: 180,
        defaultLevel: AlertTierKey.standard),
    AlertingFeedSpec(
        id: 'tsunami',
        label: 'NOAA Tsunami Alerts',
        cadenceMinutes: 15,
        defaultLevel: AlertTierKey.critical),
  ];
}

class QuietHoursConfig {
  final bool enabled;
  final String startTime;
  final String endTime;
  final List<AlertTierKey> bypassLevels;

  const QuietHoursConfig({
    this.enabled = true,
    this.startTime = '20:00',
    this.endTime = '08:00',
    this.bypassLevels = const [AlertTierKey.critical],
  });

  QuietHoursConfig copyWith({
    bool? enabled,
    String? startTime,
    String? endTime,
    List<AlertTierKey>? bypassLevels,
  }) {
    return QuietHoursConfig(
      enabled: enabled ?? this.enabled,
      startTime: startTime ?? this.startTime,
      endTime: endTime ?? this.endTime,
      bypassLevels: bypassLevels ?? List<AlertTierKey>.from(this.bypassLevels),
    );
  }

  Map<String, dynamic> toJson() => {
        'enabled': enabled,
        'startTime': startTime,
        'endTime': endTime,
        'bypassLevels': bypassLevels.map((l) => l.wire).toList(),
      };

  factory QuietHoursConfig.fromJson(dynamic raw) {
    if (raw is! Map) return const QuietHoursConfig();
    final bypassRaw = raw['bypassLevels'];
    final bypass = bypassRaw is List
        ? bypassRaw
            .map((e) => AlertTierKeyX.fromWire(e?.toString()))
            .where((l) => l != AlertTierKey.off)
            .toList()
        : const [AlertTierKey.critical];
    return QuietHoursConfig(
      enabled: raw['enabled'] != false,
      startTime: raw['startTime']?.toString() ?? '20:00',
      endTime: raw['endTime']?.toString() ?? '08:00',
      bypassLevels: bypass,
    );
  }
}

class AllClearConfig {
  final String mode; // 'uniform' | 'per_level'
  final AlertTierKey defaultLevel;
  final Map<AlertTierKey, AlertTierKey> perLevel;

  const AllClearConfig({
    this.mode = 'uniform',
    this.defaultLevel = AlertTierKey.subtle,
    this.perLevel = const {},
  });

  AllClearConfig copyWith({
    String? mode,
    AlertTierKey? defaultLevel,
    Map<AlertTierKey, AlertTierKey>? perLevel,
  }) {
    return AllClearConfig(
      mode: mode ?? this.mode,
      defaultLevel: defaultLevel ?? this.defaultLevel,
      perLevel: perLevel ?? Map<AlertTierKey, AlertTierKey>.from(this.perLevel),
    );
  }

  Map<String, dynamic> toJson() => {
        'mode': mode,
        'defaultLevel': defaultLevel.wire,
        'perLevel': {
          for (final e in perLevel.entries) e.key.wire: e.value.wire
        },
      };

  factory AllClearConfig.fromJson(dynamic raw) {
    if (raw is! Map) return const AllClearConfig();
    final per = <AlertTierKey, AlertTierKey>{};
    if (raw['perLevel'] is Map) {
      (raw['perLevel'] as Map).forEach((k, v) {
        per[AlertTierKeyX.fromWire(k?.toString())] = AlertTierKeyX.fromWire(
            v?.toString(),
            fallback: AlertTierKey.subtle);
      });
    }
    return AllClearConfig(
      mode: raw['mode']?.toString() == 'per_level' ? 'per_level' : 'uniform',
      defaultLevel: AlertTierKeyX.fromWire(raw['defaultLevel']?.toString(),
          fallback: AlertTierKey.subtle),
      perLevel: per,
    );
  }
}

class ContactMethodEntry {
  final bool enabled;
  final String destination;
  final List<AlertTierKey> levels;

  const ContactMethodEntry({
    this.enabled = false,
    this.destination = '',
    this.levels = const [AlertTierKey.critical, AlertTierKey.urgent],
  });

  ContactMethodEntry copyWith({
    bool? enabled,
    String? destination,
    List<AlertTierKey>? levels,
  }) {
    return ContactMethodEntry(
      enabled: enabled ?? this.enabled,
      destination: destination ?? this.destination,
      levels: levels ?? List<AlertTierKey>.from(this.levels),
    );
  }

  Map<String, dynamic> toJson() => {
        'enabled': enabled,
        'destination': destination,
        'levels': levels.map((l) => l.wire).toList(),
      };

  factory ContactMethodEntry.fromJson(dynamic raw) {
    if (raw is! Map) return const ContactMethodEntry();
    final levelsRaw = raw['levels'];
    final levels = levelsRaw is List
        ? levelsRaw
            .map((e) => AlertTierKeyX.fromWire(e?.toString()))
            .where((l) => l != AlertTierKey.off)
            .toList()
        : const [AlertTierKey.critical, AlertTierKey.urgent];
    return ContactMethodEntry(
      enabled: raw['enabled'] == true,
      destination: raw['destination']?.toString() ?? '',
      levels: levels,
    );
  }
}

class DispatcherAvailability {
  final bool enabled;
  final bool configured;

  const DispatcherAvailability({this.enabled = false, this.configured = false});

  factory DispatcherAvailability.fromJson(dynamic raw) {
    if (raw is Map) {
      return DispatcherAvailability(
        enabled: raw['enabled'] == true,
        configured: raw['configured'] == true,
      );
    }
    return const DispatcherAvailability();
  }
}

class UserContactsSettings {
  final ContactMethodEntry email;
  final ContactMethodEntry telegram;
  final ContactMethodEntry whatsapp;
  final ContactMethodEntry signal;
  final List<Map<String, dynamic>> devices;
  final Map<String, DispatcherAvailability> availability;

  const UserContactsSettings({
    this.email = const ContactMethodEntry(),
    this.telegram = const ContactMethodEntry(),
    this.whatsapp = const ContactMethodEntry(),
    this.signal = const ContactMethodEntry(),
    this.devices = const [],
    this.availability = const {},
  });

  ContactMethodEntry methodById(String id) {
    switch (id) {
      case 'email':
        return email;
      case 'telegram':
        return telegram;
      case 'whatsapp':
        return whatsapp;
      case 'signal':
        return signal;
      default:
        return const ContactMethodEntry();
    }
  }

  UserContactsSettings withMethod(String id, ContactMethodEntry next) {
    return UserContactsSettings(
      email: id == 'email' ? next : email,
      telegram: id == 'telegram' ? next : telegram,
      whatsapp: id == 'whatsapp' ? next : whatsapp,
      signal: id == 'signal' ? next : signal,
      devices: devices,
      availability: availability,
    );
  }

  UserContactsSettings withDevices(List<Map<String, dynamic>> next) {
    return UserContactsSettings(
      email: email,
      telegram: telegram,
      whatsapp: whatsapp,
      signal: signal,
      devices: next,
      availability: availability,
    );
  }

  Map<String, dynamic> toJson() => {
        'email': email.toJson(),
        'telegram': telegram.toJson(),
        'whatsapp': whatsapp.toJson(),
        'signal': signal.toJson(),
      };

  factory UserContactsSettings.fromJson(Map<String, dynamic>? contactsJson,
      {Map<String, dynamic>? availJson}) {
    final c = contactsJson ?? const {};
    final avail = <String, DispatcherAvailability>{};
    if (availJson != null) {
      availJson.forEach((k, v) {
        avail[k.toString()] = DispatcherAvailability.fromJson(v);
      });
    }
    final rawDevices = c['devices'];
    final devices = rawDevices is List
        ? rawDevices
            .whereType<Map>()
            .map((d) => Map<String, dynamic>.from(d))
            .toList()
        : <Map<String, dynamic>>[];

    return UserContactsSettings(
      email: ContactMethodEntry.fromJson(c['email']),
      telegram: ContactMethodEntry.fromJson(c['telegram']),
      whatsapp: ContactMethodEntry.fromJson(c['whatsapp']),
      signal: ContactMethodEntry.fromJson(c['signal']),
      devices: devices,
      availability: avail,
    );
  }
}

class DryRunDecision {
  final bool willNotify;
  final String effectiveLevel;
  final bool steppedDownByQuietHours;
  final List<String> channels;
  final String? blockingReason;

  const DryRunDecision({
    required this.willNotify,
    required this.effectiveLevel,
    this.steppedDownByQuietHours = false,
    this.channels = const [],
    this.blockingReason,
  });

  factory DryRunDecision.fromJson(Map<String, dynamic> json) {
    final d = json['decision'] is Map
        ? Map<String, dynamic>.from(json['decision'] as Map)
        : json;
    return DryRunDecision(
      willNotify: d['willNotify'] == true,
      effectiveLevel: d['effectiveLevel']?.toString() ?? 'off',
      steppedDownByQuietHours: d['steppedDownByQuietHours'] == true,
      channels: (d['channels'] is List)
          ? (d['channels'] as List).map((e) => e.toString()).toList()
          : const [],
      blockingReason: d['blockingReason']?.toString(),
    );
  }
}

/// Category metadata parsed from `GET /api/me/alerts` (`feedCatalog[].categories`).
class CatalogCategoryEntry {
  final String id;
  final String label;
  final String plainLabel;
  final String description;
  final String helpText;
  final AlertTierKey? defaultLevel;

  const CatalogCategoryEntry({
    required this.id,
    required this.label,
    this.plainLabel = '',
    this.description = '',
    this.helpText = '',
    this.defaultLevel,
  });
}

/// Plain-language catalog entry for a feed, sub-event, or threshold returned by
/// `GET /api/me/alerts` (`feedCatalog`).
class CatalogGuideEntry {
  final String id;
  final String label;
  final String plainLabel;
  final String description;
  final String helpText;
  final Map<String, CatalogGuideEntry> events;
  final List<CatalogCategoryEntry> categories;

  const CatalogGuideEntry({
    required this.id,
    required this.label,
    required this.plainLabel,
    required this.description,
    required this.helpText,
    this.events = const {},
    this.categories = const [],
  });

  factory CatalogGuideEntry.fromJson(Map<String, dynamic> json,
      {CatalogGuideEntry? fallback}) {
    final evMap = <String, CatalogGuideEntry>{};
    void parseEventsList(dynamic rawList) {
      if (rawList is! List) return;
      for (final raw in rawList) {
        if (raw is Map) {
          final m = Map<String, dynamic>.from(raw);
          final key = (m['key'] ?? m['id'] ?? '').toString();
          if (key.isNotEmpty) {
            evMap[key] = CatalogGuideEntry(
              id: key,
              label: m['label']?.toString() ?? key,
              plainLabel:
                  m['plainLabel']?.toString() ?? m['label']?.toString() ?? key,
              description: m['description']?.toString() ?? '',
              helpText: m['helpText']?.toString() ?? '',
            );
          }
        }
      }
    }

    parseEventsList(json['events']);

    final parsedCategories = <CatalogCategoryEntry>[];
    if (json['categories'] is List) {
      for (final raw in (json['categories'] as List)) {
        if (raw is Map) {
          final m = Map<String, dynamic>.from(raw);
          final catId = (m['id'] ?? m['key'] ?? '').toString().trim();
          if (catId.isNotEmpty) {
            parsedCategories.add(CatalogCategoryEntry(
              id: catId,
              label: m['label']?.toString() ?? catId,
              plainLabel:
                  m['plainLabel']?.toString() ?? m['label']?.toString() ?? '',
              description: m['description']?.toString() ?? '',
              helpText: m['helpText']?.toString() ?? '',
              defaultLevel:
                  AlertTierKeyX.tryParseWire(m['defaultLevel']?.toString()),
            ));
          }
          parseEventsList(m['events']);
        }
      }
    }

    return CatalogGuideEntry(
      id: (json['id'] ?? json['key'] ?? fallback?.id ?? '').toString(),
      label: json['label']?.toString() ?? fallback?.label ?? '',
      plainLabel: json['plainLabel']?.toString() ??
          fallback?.plainLabel ??
          json['label']?.toString() ??
          '',
      description:
          json['description']?.toString() ?? fallback?.description ?? '',
      helpText: json['helpText']?.toString() ?? fallback?.helpText ?? '',
      events: evMap.isNotEmpty ? evMap : (fallback?.events ?? const {}),
      categories: parsedCategories.isNotEmpty
          ? parsedCategories
          : (fallback?.categories ?? const []),
    );
  }
}

/// Stores server-provided `feedCatalog` plain-language descriptions with offline fallbacks
/// for all 11 alerting feeds and event categories.
class CatalogGuideStore {
  final Map<String, CatalogGuideEntry> feeds;
  final Map<String, CatalogGuideEntry> eventsByKey;

  const CatalogGuideStore({
    required this.feeds,
    required this.eventsByKey,
  });

  static const Map<String, CatalogGuideEntry> _fallbackFeeds = {
    'nws': CatalogGuideEntry(
      id: 'nws',
      label: 'NOAA NWS Alerts',
      plainLabel: 'National Weather Service Warnings & Watches',
      description:
          'Official weather warnings, watches, and advisories for your tracked locations from the National Weather Service.',
      helpText:
          'Checked every 2 minutes. Warnings mean hazardous weather is occurring or imminent; watches mean conditions are favorable.',
    ),
    'usgs': CatalogGuideEntry(
      id: 'usgs',
      label: 'USGS Earthquakes',
      plainLabel: 'Earthquake Activity',
      description:
          'Seismic events detected by the U.S. Geological Survey near your tracked locations.',
      helpText:
          'Filter by minimum magnitude and distance radius so you only receive earthquake alerts that matter to your areas.',
    ),
    'nhc': CatalogGuideEntry(
      id: 'nhc',
      label: 'NOAA NHC Tropical',
      plainLabel: 'Hurricanes & Tropical Storms',
      description:
          'Active hurricane, tropical storm, and tropical depression advisories and forecast cones from the National Hurricane Center.',
      helpText:
          'Tracks storms moving near your monitored locations and updates as forecast paths change.',
    ),
    'nifc': CatalogGuideEntry(
      id: 'nifc',
      label: 'NIFC Wildfires',
      plainLabel: 'Active Wildfires & Smoke',
      description:
          'Active wildfire perimeters and incident updates tracked by the National Interagency Fire Center near your locations.',
      helpText:
          'Adjust the distance radius and minimum acreage to focus on larger or nearby fires.',
    ),
    'spc': CatalogGuideEntry(
      id: 'spc',
      label: 'NOAA SPC Outlooks',
      plainLabel: 'Severe Thunderstorm Outlooks',
      description:
          'Daily severe storm risk levels (1 Marginal to 5 High) published by the Storm Prediction Center for your tracked areas.',
      helpText:
          'Outlooks highlight areas where severe thunderstorms, hail, or tornadoes are possible later in the day.',
    ),
    'airnow': CatalogGuideEntry(
      id: 'airnow',
      label: 'EPA AirNow',
      plainLabel: 'Air Quality & Smoke Index',
      description:
          'Air Quality Index (AQI) readings for smoke, ozone, and particle pollution near your tracked locations.',
      helpText:
          'Set a minimum AQI threshold (for example 101 for Unhealthy for Sensitive Groups) to limit routine alerts.',
    ),
    'space': CatalogGuideEntry(
      id: 'space',
      label: 'NOAA Space Weather',
      plainLabel: 'Solar & Geomagnetic Storms',
      description:
          'Geomagnetic storm alerts (G1 Minor to G5 Extreme) from the Space Weather Prediction Center.',
      helpText:
          'Higher G-scale levels can affect GPS accuracy, radio communications, and aurora visibility.',
    ),
    'tides': CatalogGuideEntry(
      id: 'tides',
      label: 'NOAA Coastal Tides',
      plainLabel: 'Coastal Water Levels & High Tides',
      description:
          'Observed coastal tide station readings when water levels exceed flood stages near your tracked coastal locations.',
      helpText:
          'Tracks minor, moderate, and major coastal flood thresholds from NOAA tide gauges.',
    ),
    'ipaws': CatalogGuideEntry(
      id: 'ipaws',
      label: 'FEMA Public Alerts',
      plainLabel: 'Federal Public Alerts & Declarations',
      description:
          'Public alert messages and federal disaster declarations issued for areas covering your tracked locations.',
      helpText:
          'Includes official public alerts and county-level federal disaster declarations.',
    ),
    'wpc': CatalogGuideEntry(
      id: 'wpc',
      label: 'NOAA WPC Rainfall',
      plainLabel: 'Heavy Rainfall & Flash Flood Outlooks',
      description:
          'Excessive rainfall risk levels (1 Marginal to 4 High) showing where heavy rain could lead to flash flooding near your locations.',
      helpText:
          'Set your minimum rainfall risk level (1–4) to control when outlook notifications are sent.',
    ),
    'tsunami': CatalogGuideEntry(
      id: 'tsunami',
      label: 'NOAA Tsunami Alerts',
      plainLabel: 'Tsunami Warnings & Advisories',
      description:
          'Official tsunami warnings, advisories, and watches issued by NOAA tsunami warning centers for coastal areas.',
      helpText: 'Monitored continuously for tracked coastal locations.',
    ),
  };

  factory CatalogGuideStore.fallback() {
    return const CatalogGuideStore(feeds: _fallbackFeeds, eventsByKey: {});
  }

  factory CatalogGuideStore.fromJson(dynamic rawFeedCatalog) {
    final feeds = Map<String, CatalogGuideEntry>.from(_fallbackFeeds);
    final eventsByKey = <String, CatalogGuideEntry>{};
    if (rawFeedCatalog is List) {
      for (final item in rawFeedCatalog) {
        if (item is Map) {
          final m = Map<String, dynamic>.from(item);
          final id = (m['id'] ?? '').toString();
          if (id.isNotEmpty) {
            final entry = CatalogGuideEntry.fromJson(m, fallback: feeds[id]);
            feeds[id] = entry;
            for (final ev in entry.events.entries) {
              eventsByKey[ev.key] = ev.value;
            }
          }
        }
      }
    }
    return CatalogGuideStore(feeds: feeds, eventsByKey: eventsByKey);
  }

  CatalogGuideEntry? feedGuide(String feedId) {
    if (feeds.containsKey(feedId)) return feeds[feedId];
    if (feedId == 'wpc_ero') return feeds['wpc'];
    if (feedId.startsWith('nws_')) return feeds['nws'];
    return null;
  }

  CatalogGuideEntry? eventGuide(String eventKey) {
    if (eventsByKey.containsKey(eventKey)) return eventsByKey[eventKey];
    if (eventKey.startsWith('wpc_ero:')) {
      final alt = eventKey.replaceFirst('wpc_ero:', 'wpc:');
      if (eventsByKey.containsKey(alt)) return eventsByKey[alt];
    }
    return null;
  }
}
