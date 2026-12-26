// client/lib/models/alert_tier.dart
// Granular mobile alert tier profiles, bundled sound catalog, event routing catalog,
// and deterministic tier resolution matching backend server/src/config.js.

import 'alert.dart';

enum AlertTierKey { off, subtle, standard, urgent, critical }

enum AlertProfilePreset { quiet, balanced, highPriority }

extension AlertProfilePresetX on AlertProfilePreset {
  String get label {
    switch (this) {
      case AlertProfilePreset.quiet:
        return 'Quiet';
      case AlertProfilePreset.balanced:
        return 'Balanced';
      case AlertProfilePreset.highPriority:
        return 'High-Priority';
    }
  }

  String get caption {
    switch (this) {
      case AlertProfilePreset.quiet:
        return 'Quiet: All alerts respect silent mode and DND; no audible alarms.';
      case AlertProfilePreset.balanced:
        return 'Balanced: Urgent alerts respect silent mode; only Critical can play an alarm.';
      case AlertProfilePreset.highPriority:
        return 'High-Priority: Critical and Urgent alerts bypass silent mode and DND for immediate notice.';
    }
  }
}

enum AlertDeliveryMode { silent, notification, alarm }

enum VibratePattern { none, once, constant }

enum SoundSourceType { bundled, system, custom, none }

extension AlertTierKeyX on AlertTierKey {
  String get wire => name;

  String get displayName {
    switch (this) {
      case AlertTierKey.off:
        return 'Off';
      case AlertTierKey.subtle:
        return 'Subtle';
      case AlertTierKey.standard:
        return 'Standard';
      case AlertTierKey.urgent:
        return 'Urgent';
      case AlertTierKey.critical:
        return 'Critical';
    }
  }

  static AlertTierKey? tryParseWire(String? raw) {
    switch ((raw ?? '').toLowerCase().trim()) {
      case 'off':
        return AlertTierKey.off;
      case 'subtle':
      case 'low':
        return AlertTierKey.subtle;
      case 'standard':
      case 'medium':
        return AlertTierKey.standard;
      case 'urgent':
      case 'high':
        return AlertTierKey.urgent;
      case 'critical':
      case 'extreme':
        return AlertTierKey.critical;
      default:
        return null;
    }
  }

  static AlertTierKey fromWire(String? raw,
      {AlertTierKey fallback = AlertTierKey.standard}) {
    return tryParseWire(raw) ?? fallback;
  }
}

class BundledTone {
  final String id;
  final String label;
  final String category; // "Notification" | "Alarm"
  final String description;

  const BundledTone({
    required this.id,
    required this.label,
    required this.category,
    required this.description,
  });

  String get assetPath => 'audio/$id.wav';
}

class BundledToneCatalog {
  static const List<BundledTone> all = [
    BundledTone(
      id: 'soft_chime',
      label: 'Soft Chime',
      category: 'Notification',
      description: 'Gentle two-note chime for routine location updates',
    ),
    BundledTone(
      id: 'double_ping',
      label: 'Double Ping',
      category: 'Notification',
      description: 'Crisp double-tap tone for standard tracked-location alerts',
    ),
    BundledTone(
      id: 'radar_blip',
      label: 'Radar Ping',
      category: 'Notification',
      description: 'Rising three-pulse weather ping for advisory notices',
    ),
    BundledTone(
      id: 'urgent_triad',
      label: 'Ascending Triad',
      category: 'Notification',
      description: 'Bright ascending triad for high-priority location alerts',
    ),
    BundledTone(
      id: 'eas_attention',
      label: 'Attention Tone',
      category: 'Alarm',
      description:
          'Clear dual-tone alert chime for critical tracked-location warnings',
    ),
    BundledTone(
      id: 'klaxon_pulse',
      label: 'Pulsing Tone',
      category: 'Alarm',
      description: 'Repeated pulsing alert chime for critical notifications',
    ),
    BundledTone(
      id: 'high_low_siren',
      label: 'High-Low Tone',
      category: 'Alarm',
      description: 'Alternating high/low chime for high-priority alerts',
    ),
    BundledTone(
      id: 'classic_bell',
      label: 'Classic Bell',
      category: 'Alarm',
      description: 'Clear ringing bell tone for critical location alerts',
    ),
  ];

  static BundledTone byId(String id) {
    return all.firstWhere((t) => t.id == id, orElse: () => all.first);
  }
}

class EventCategorySpec {
  final String id;
  final String label;
  final String subtitle;
  final List<EventOverrideSpec> events;

  const EventCategorySpec({
    required this.id,
    required this.label,
    required this.subtitle,
    required this.events,
  });
}

class EventOverrideSpec {
  final String key;
  final String label;

  const EventOverrideSpec({required this.key, required this.label});
}

class EventRoutingCatalog {
  static const List<EventCategorySpec> categories = [
    EventCategorySpec(
      id: 'nws_severe',
      label: 'NWS Severe Convective',
      subtitle: 'Tornado, Severe Thunderstorm, Extreme Wind, Special Weather',
      events: [
        EventOverrideSpec(
            key: 'nws:Tornado Emergency', label: 'Tornado Emergency'),
        EventOverrideSpec(key: 'nws:Tornado Warning', label: 'Tornado Warning'),
        EventOverrideSpec(key: 'nws:Tornado Watch', label: 'Tornado Watch'),
        EventOverrideSpec(
            key: 'nws:Severe Thunderstorm Warning',
            label: 'Severe Thunderstorm Warning'),
        EventOverrideSpec(
            key: 'nws:Severe Thunderstorm Watch',
            label: 'Severe Thunderstorm Watch'),
        EventOverrideSpec(
            key: 'nws:Extreme Wind Warning', label: 'Extreme Wind Warning'),
        EventOverrideSpec(
            key: 'nws:Special Weather Statement',
            label: 'Special Weather Statement'),
      ],
    ),
    EventCategorySpec(
      id: 'nws_tropical',
      label: 'NWS Tropical & Hurricane',
      subtitle: 'Hurricane, Storm Surge, Tropical Storm warnings & watches',
      events: [
        EventOverrideSpec(
            key: 'nws:Hurricane Warning', label: 'Hurricane Warning'),
        EventOverrideSpec(
            key: 'nws:Storm Surge Warning', label: 'Storm Surge Warning'),
        EventOverrideSpec(
            key: 'nws:Tropical Storm Warning', label: 'Tropical Storm Warning'),
        EventOverrideSpec(key: 'nws:Hurricane Watch', label: 'Hurricane Watch'),
        EventOverrideSpec(
            key: 'nws:Tropical Storm Watch', label: 'Tropical Storm Watch'),
      ],
    ),
    EventCategorySpec(
      id: 'nws_flood',
      label: 'NWS Flooding & Hydrology',
      subtitle: 'Flash Flood, River Flood, Coastal Flood warnings & watches',
      events: [
        EventOverrideSpec(
            key: 'nws:Flash Flood Emergency', label: 'Flash Flood Emergency'),
        EventOverrideSpec(
            key: 'nws:Flash Flood Warning', label: 'Flash Flood Warning'),
        EventOverrideSpec(key: 'nws:Flood Warning', label: 'Flood Warning'),
        EventOverrideSpec(
            key: 'nws:Flash Flood Watch', label: 'Flash Flood Watch'),
        EventOverrideSpec(key: 'nws:Flood Advisory', label: 'Flood Advisory'),
      ],
    ),
    EventCategorySpec(
      id: 'nws_winter',
      label: 'NWS Winter Weather',
      subtitle: 'Blizzard, Ice Storm, Winter Storm, Freeze',
      events: [
        EventOverrideSpec(
            key: 'nws:Blizzard Warning', label: 'Blizzard Warning'),
        EventOverrideSpec(
            key: 'nws:Ice Storm Warning', label: 'Ice Storm Warning'),
        EventOverrideSpec(
            key: 'nws:Winter Storm Warning', label: 'Winter Storm Warning'),
        EventOverrideSpec(
            key: 'nws:Winter Weather Advisory',
            label: 'Winter Weather Advisory'),
        EventOverrideSpec(key: 'nws:Freeze Warning', label: 'Freeze Warning'),
      ],
    ),
    EventCategorySpec(
      id: 'nws_fire_wind',
      label: 'NWS Fire, Wind & Heat',
      subtitle: 'Red Flag, High Wind, Excessive Heat',
      events: [
        EventOverrideSpec(
            key: 'nws:Red Flag Warning', label: 'Red Flag Warning'),
        EventOverrideSpec(
            key: 'nws:High Wind Warning', label: 'High Wind Warning'),
        EventOverrideSpec(key: 'nws:Wind Advisory', label: 'Wind Advisory'),
        EventOverrideSpec(
            key: 'nws:Excessive Heat Warning', label: 'Excessive Heat Warning'),
      ],
    ),
    EventCategorySpec(
      id: 'nws_marine_other',
      label: 'NWS Marine & Other',
      subtitle: 'Special Marine, Dense Fog, Misc Advisories',
      events: [
        EventOverrideSpec(
            key: 'nws:Special Marine Warning', label: 'Special Marine Warning'),
        EventOverrideSpec(
            key: 'nws:Dense Fog Advisory', label: 'Dense Fog Advisory'),
      ],
    ),
    EventCategorySpec(
      id: 'spc',
      label: 'NOAA SPC Severe Weather Outlooks',
      subtitle: 'Day 1 Convective Risk Levels 1–5',
      events: [
        EventOverrideSpec(key: 'spc:HIGH', label: 'High Risk (Level 5/5)'),
        EventOverrideSpec(key: 'spc:MDT', label: 'Moderate Risk (Level 4/5)'),
        EventOverrideSpec(key: 'spc:ENH', label: 'Enhanced Risk (Level 3/5)'),
        EventOverrideSpec(key: 'spc:SLGT', label: 'Slight Risk (Level 2/5)'),
        EventOverrideSpec(key: 'spc:MRGL', label: 'Marginal Risk (Level 1/5)'),
      ],
    ),
    EventCategorySpec(
      id: 'wpc_ero',
      label: 'NOAA WPC Excessive Rainfall',
      subtitle: 'Flash flood rainfall risk outlooks',
      events: [
        EventOverrideSpec(
            key: 'wpc_ero:HIGH', label: 'Excessive Rainfall High (Level 4)'),
        EventOverrideSpec(
            key: 'wpc_ero:MDT', label: 'Excessive Rainfall Moderate (Level 3)'),
        EventOverrideSpec(
            key: 'wpc_ero:SLGT', label: 'Excessive Rainfall Slight (Level 2)'),
      ],
    ),
    EventCategorySpec(
      id: 'usgs',
      label: 'USGS Earthquakes',
      subtitle: 'Seismic events within felt radius',
      events: [],
    ),
    EventCategorySpec(
      id: 'nifc',
      label: 'NIFC Wildfires',
      subtitle: 'Active wildfire perimeters & smoke',
      events: [],
    ),
    EventCategorySpec(
      id: 'nhc',
      label: 'NHC Tropical Cyclones',
      subtitle: 'Hurricane & tropical storm cones',
      events: [],
    ),
    EventCategorySpec(
      id: 'tsunami',
      label: 'NOAA Tsunami',
      subtitle: 'Tsunami warnings & advisories',
      events: [
        EventOverrideSpec(key: 'nws:Tsunami Warning', label: 'Tsunami Warning'),
      ],
    ),
    EventCategorySpec(
      id: 'ipaws',
      label: 'FEMA Public Alerts & Declarations',
      subtitle: 'Public alert messages & federal disaster declarations',
      events: [],
    ),
    EventCategorySpec(
      id: 'tides',
      label: 'NOAA Coastal Tides & Surge',
      subtitle: 'Coastal water-level & tidal flood thresholds',
      events: [],
    ),
    EventCategorySpec(
      id: 'airnow',
      label: 'EPA AirNow Air Quality',
      subtitle: 'AQI smoke & ozone alerts',
      events: [],
    ),
    EventCategorySpec(
      id: 'space',
      label: 'NOAA Space Weather',
      subtitle: 'Geomagnetic storms (G1–G5)',
      events: [],
    ),
    EventCategorySpec(
      id: 'gdelt',
      label: 'Local Utility & News Intelligence',
      subtitle: 'Water, power, gas, civil incident feeds',
      events: [],
    ),
  ];
}

class AlertTierConfig {
  final String label;
  final AlertDeliveryMode mode;
  final VibratePattern vibrate;
  final bool overrideSilent;
  final double overrideVolume; // 0.0 - 1.0
  final bool bypassDnd;
  final SoundSourceType soundType;
  final String soundId;
  final String? customSoundUri;
  final int alarmTimeoutSec;

  const AlertTierConfig({
    required this.label,
    required this.mode,
    required this.vibrate,
    required this.overrideSilent,
    required this.overrideVolume,
    required this.bypassDnd,
    required this.soundType,
    required this.soundId,
    this.customSoundUri,
    this.alarmTimeoutSec = 60,
  });

  AlertTierConfig copyWith({
    String? label,
    AlertDeliveryMode? mode,
    VibratePattern? vibrate,
    bool? overrideSilent,
    double? overrideVolume,
    bool? bypassDnd,
    SoundSourceType? soundType,
    String? soundId,
    String? customSoundUri,
    bool clearCustomSoundUri = false,
    int? alarmTimeoutSec,
  }) {
    return AlertTierConfig(
      label: label ?? this.label,
      mode: mode ?? this.mode,
      vibrate: vibrate ?? this.vibrate,
      overrideSilent: overrideSilent ?? this.overrideSilent,
      overrideVolume: (overrideVolume ?? this.overrideVolume).clamp(0.0, 1.0),
      bypassDnd: bypassDnd ?? this.bypassDnd,
      soundType: soundType ?? this.soundType,
      soundId: soundId ?? this.soundId,
      customSoundUri:
          clearCustomSoundUri ? null : (customSoundUri ?? this.customSoundUri),
      alarmTimeoutSec: (alarmTimeoutSec ?? this.alarmTimeoutSec).clamp(10, 300),
    );
  }

  Map<String, dynamic> toJson() => {
        'label': label,
        'mode': mode.name,
        'vibrate': vibrate.name,
        'overrideSilent': overrideSilent,
        'overrideVolume': overrideVolume,
        'bypassDnd': bypassDnd,
        'soundType': soundType.name,
        'soundId': soundId,
        'alarmTimeoutSec': alarmTimeoutSec,
      };

  factory AlertTierConfig.fromJson(
      Map<String, dynamic> json, AlertTierConfig fallback) {
    AlertDeliveryMode parseMode(dynamic v) => v == 'alarm'
        ? AlertDeliveryMode.alarm
        : (v == 'silent'
            ? AlertDeliveryMode.silent
            : (v == 'notification'
                ? AlertDeliveryMode.notification
                : fallback.mode));
    VibratePattern parseVibrate(dynamic v) {
      if (v == 'none') return VibratePattern.none;
      if (v == 'once') return VibratePattern.once;
      if (v == 'constant') return VibratePattern.constant;
      return fallback.vibrate;
    }

    SoundSourceType parseSoundType(dynamic v) {
      if (v == 'bundled') return SoundSourceType.bundled;
      if (v == 'system') return SoundSourceType.system;
      if (v == 'custom') return SoundSourceType.custom;
      if (v == 'none') return SoundSourceType.none;
      return fallback.soundType;
    }

    final vol = (json['overrideVolume'] is num)
        ? (json['overrideVolume'] as num).toDouble().clamp(0.0, 1.0)
        : fallback.overrideVolume;
    final timeout = (json['alarmTimeoutSec'] is num)
        ? (json['alarmTimeoutSec'] as num).round().clamp(10, 300)
        : fallback.alarmTimeoutSec;

    return AlertTierConfig(
      label: json['label']?.toString() ?? fallback.label,
      mode: parseMode(json['mode']),
      vibrate: parseVibrate(json['vibrate']),
      overrideSilent: json['overrideSilent'] is bool
          ? json['overrideSilent'] as bool
          : fallback.overrideSilent,
      overrideVolume: vol,
      bypassDnd: json['bypassDnd'] is bool
          ? json['bypassDnd'] as bool
          : fallback.bypassDnd,
      soundType: parseSoundType(json['soundType']),
      soundId: json['soundId']?.toString() ?? fallback.soundId,
      alarmTimeoutSec: timeout,
    );
  }
}

class ResolvedAlertTier {
  final AlertTierKey tierKey;
  final AlertTierConfig? tierConfig;

  const ResolvedAlertTier({required this.tierKey, required this.tierConfig});

  bool get isOff => tierKey == AlertTierKey.off || tierConfig == null;
}

class MobileAlertProfile {
  final int version;
  final Map<AlertTierKey, AlertTierConfig> tiers;
  final Map<String, AlertTierKey> categoryDefaults;
  final Map<String, AlertTierKey> eventOverrides;
  final bool stepDownFollowUps;

  const MobileAlertProfile({
    this.version = 1,
    required this.tiers,
    required this.categoryDefaults,
    required this.eventOverrides,
    this.stepDownFollowUps = true,
  });

  factory MobileAlertProfile.defaults() {
    return const MobileAlertProfile(
      version: 2,
      tiers: {
        AlertTierKey.subtle: AlertTierConfig(
          label: 'Subtle',
          mode: AlertDeliveryMode.silent,
          vibrate: VibratePattern.none,
          overrideSilent: false,
          overrideVolume: 0.25,
          bypassDnd: false,
          soundType: SoundSourceType.none,
          soundId: 'none',
          alarmTimeoutSec: 15,
        ),
        AlertTierKey.standard: AlertTierConfig(
          label: 'Standard',
          mode: AlertDeliveryMode.notification,
          vibrate: VibratePattern.once,
          overrideSilent: false,
          overrideVolume: 0.65,
          bypassDnd: false,
          soundType: SoundSourceType.bundled,
          soundId: 'double_ping',
          alarmTimeoutSec: 45,
        ),
        AlertTierKey.urgent: AlertTierConfig(
          label: 'Urgent',
          mode: AlertDeliveryMode.notification,
          vibrate: VibratePattern.once,
          overrideSilent: false,
          overrideVolume: 0.85,
          bypassDnd: false,
          soundType: SoundSourceType.bundled,
          soundId: 'urgent_triad',
          alarmTimeoutSec: 60,
        ),
        AlertTierKey.critical: AlertTierConfig(
          label: 'Critical',
          mode: AlertDeliveryMode.alarm,
          vibrate: VibratePattern.constant,
          overrideSilent: true,
          overrideVolume: 1.0,
          bypassDnd: false,
          soundType: SoundSourceType.bundled,
          soundId: 'eas_attention',
          alarmTimeoutSec: 60,
        ),
      },
      categoryDefaults: {
        'nws_severe': AlertTierKey.urgent,
        'nws_tropical': AlertTierKey.urgent,
        'nws_flood': AlertTierKey.urgent,
        'nws_winter': AlertTierKey.standard,
        'nws_fire_wind': AlertTierKey.standard,
        'nws_marine_other': AlertTierKey.subtle,
        'spc': AlertTierKey.standard,
        'wpc_ero': AlertTierKey.standard,
        'usgs': AlertTierKey.urgent,
        'nifc': AlertTierKey.urgent,
        'nhc': AlertTierKey.urgent,
        'tsunami': AlertTierKey.critical,
        'tides': AlertTierKey.subtle,
        'airnow': AlertTierKey.subtle,
        'space': AlertTierKey.subtle,
        'ipaws': AlertTierKey.critical,
        'gdelt': AlertTierKey.subtle,
      },
      eventOverrides: {
        'nws:Tornado Warning': AlertTierKey.critical,
        'nws:Tornado Emergency': AlertTierKey.critical,
        'nws:Flash Flood Emergency': AlertTierKey.critical,
        'nws:Extreme Wind Warning': AlertTierKey.critical,
        'nws:Tsunami Warning': AlertTierKey.critical,
        'nws:Storm Surge Warning': AlertTierKey.critical,
        'nws:Hurricane Warning': AlertTierKey.critical,
        'nws:Severe Thunderstorm Warning': AlertTierKey.urgent,
        'nws:Flash Flood Warning': AlertTierKey.urgent,
        'nws:Tornado Watch': AlertTierKey.urgent,
        'spc:HIGH': AlertTierKey.critical,
        'spc:MDT': AlertTierKey.urgent,
      },
      stepDownFollowUps: true,
    );
  }

  /// Returns a copy of this profile with tier delivery settings updated for [preset],
  /// preserving user routing rules, custom sounds, and timeouts.
  MobileAlertProfile applyPreset(AlertProfilePreset preset) {
    final defaults = MobileAlertProfile.defaults();
    AlertTierConfig baseFor(AlertTierKey key) =>
        tiers[key] ?? defaults.tiers[key]!;

    final nextTiers = Map<AlertTierKey, AlertTierConfig>.from(tiers);
    switch (preset) {
      case AlertProfilePreset.quiet:
        nextTiers[AlertTierKey.critical] =
            baseFor(AlertTierKey.critical).copyWith(
          mode: AlertDeliveryMode.notification,
          vibrate: VibratePattern.once,
          overrideSilent: false,
          bypassDnd: false,
        );
        nextTiers[AlertTierKey.urgent] = baseFor(AlertTierKey.urgent).copyWith(
          mode: AlertDeliveryMode.notification,
          vibrate: VibratePattern.once,
          overrideSilent: false,
          bypassDnd: false,
        );
        nextTiers[AlertTierKey.standard] =
            baseFor(AlertTierKey.standard).copyWith(
          mode: AlertDeliveryMode.notification,
          vibrate: VibratePattern.none,
          overrideSilent: false,
          bypassDnd: false,
        );
        nextTiers[AlertTierKey.subtle] = baseFor(AlertTierKey.subtle).copyWith(
          mode: AlertDeliveryMode.silent,
          vibrate: VibratePattern.none,
          overrideSilent: false,
          bypassDnd: false,
        );
        break;
      case AlertProfilePreset.balanced:
        nextTiers[AlertTierKey.critical] =
            baseFor(AlertTierKey.critical).copyWith(
          mode: AlertDeliveryMode.alarm,
          vibrate: VibratePattern.constant,
          overrideSilent: true,
          bypassDnd: false,
        );
        nextTiers[AlertTierKey.urgent] = baseFor(AlertTierKey.urgent).copyWith(
          mode: AlertDeliveryMode.notification,
          vibrate: VibratePattern.once,
          overrideSilent: false,
          bypassDnd: false,
        );
        nextTiers[AlertTierKey.standard] =
            baseFor(AlertTierKey.standard).copyWith(
          mode: AlertDeliveryMode.notification,
          vibrate: VibratePattern.once,
          overrideSilent: false,
          bypassDnd: false,
        );
        nextTiers[AlertTierKey.subtle] = baseFor(AlertTierKey.subtle).copyWith(
          mode: AlertDeliveryMode.silent,
          vibrate: VibratePattern.none,
          overrideSilent: false,
          bypassDnd: false,
        );
        break;
      case AlertProfilePreset.highPriority:
        nextTiers[AlertTierKey.critical] =
            baseFor(AlertTierKey.critical).copyWith(
          mode: AlertDeliveryMode.alarm,
          vibrate: VibratePattern.constant,
          overrideSilent: true,
          bypassDnd: true,
        );
        nextTiers[AlertTierKey.urgent] = baseFor(AlertTierKey.urgent).copyWith(
          mode: AlertDeliveryMode.notification,
          vibrate: VibratePattern.once,
          overrideSilent: true,
          bypassDnd: true,
        );
        nextTiers[AlertTierKey.standard] =
            baseFor(AlertTierKey.standard).copyWith(
          mode: AlertDeliveryMode.notification,
          vibrate: VibratePattern.once,
          overrideSilent: false,
          bypassDnd: false,
        );
        nextTiers[AlertTierKey.subtle] = baseFor(AlertTierKey.subtle).copyWith(
          mode: AlertDeliveryMode.silent,
          vibrate: VibratePattern.none,
          overrideSilent: false,
          bypassDnd: false,
        );
        break;
    }
    return copyWith(tiers: nextTiers);
  }

  /// Detects which preset matches the current tier delivery configuration, or null if customized.
  AlertProfilePreset? detectPreset() {
    final crit = tiers[AlertTierKey.critical];
    final urg = tiers[AlertTierKey.urgent];
    final std = tiers[AlertTierKey.standard];
    final sub = tiers[AlertTierKey.subtle];
    if (crit == null || urg == null || std == null || sub == null) return null;

    if (crit.mode == AlertDeliveryMode.notification &&
        !crit.overrideSilent &&
        !crit.bypassDnd &&
        !urg.overrideSilent &&
        !urg.bypassDnd &&
        !std.overrideSilent &&
        !sub.overrideSilent) {
      return AlertProfilePreset.quiet;
    }
    if (crit.mode == AlertDeliveryMode.alarm &&
        crit.overrideSilent &&
        !crit.bypassDnd &&
        !urg.overrideSilent &&
        !urg.bypassDnd) {
      return AlertProfilePreset.balanced;
    }
    if (crit.mode == AlertDeliveryMode.alarm &&
        crit.overrideSilent &&
        crit.bypassDnd &&
        urg.overrideSilent &&
        urg.bypassDnd) {
      return AlertProfilePreset.highPriority;
    }
    return null;
  }

  MobileAlertProfile copyWith({
    Map<AlertTierKey, AlertTierConfig>? tiers,
    Map<String, AlertTierKey>? categoryDefaults,
    Map<String, AlertTierKey>? eventOverrides,
    bool? stepDownFollowUps,
  }) {
    return MobileAlertProfile(
      version: version,
      tiers: tiers ?? Map<AlertTierKey, AlertTierConfig>.from(this.tiers),
      categoryDefaults: categoryDefaults ??
          Map<String, AlertTierKey>.from(this.categoryDefaults),
      eventOverrides:
          eventOverrides ?? Map<String, AlertTierKey>.from(this.eventOverrides),
      stepDownFollowUps: stepDownFollowUps ?? this.stepDownFollowUps,
    );
  }

  Map<String, dynamic> toJson() => {
        'version': version,
        'tiers': {
          for (final entry in tiers.entries)
            entry.key.wire: entry.value.toJson(),
        },
        'categoryDefaults': {
          for (final entry in categoryDefaults.entries)
            entry.key: entry.value.wire,
        },
        'eventOverrides': {
          for (final entry in eventOverrides.entries)
            entry.key: entry.value.wire,
        },
        'stepDownFollowUps': stepDownFollowUps,
      };

  factory MobileAlertProfile.fromJson(Map<String, dynamic>? json) {
    final defaults = MobileAlertProfile.defaults();
    if (json == null) return defaults;

    final parsedTiers = <AlertTierKey, AlertTierConfig>{};
    final rawTiers = json['tiers'] is Map
        ? Map<String, dynamic>.from(json['tiers'] as Map)
        : <String, dynamic>{};
    const legacyKeyMap = {
      AlertTierKey.subtle: 'low',
      AlertTierKey.standard: 'medium',
      AlertTierKey.urgent: 'high',
      AlertTierKey.critical: 'extreme',
    };
    for (final key in [
      AlertTierKey.subtle,
      AlertTierKey.standard,
      AlertTierKey.urgent,
      AlertTierKey.critical
    ]) {
      final fb = defaults.tiers[key]!;
      final raw = rawTiers[key.wire] ?? rawTiers[legacyKeyMap[key]];
      parsedTiers[key] = raw is Map
          ? AlertTierConfig.fromJson(Map<String, dynamic>.from(raw), fb)
          : fb;
    }

    final parsedCats =
        Map<String, AlertTierKey>.from(defaults.categoryDefaults);
    if (json['categoryDefaults'] is Map) {
      final rawCats = json['categoryDefaults'] as Map;
      final hasExplicitWpcEro = rawCats.containsKey('wpc_ero');
      rawCats.forEach((k, v) {
        final rawKey = k.toString();
        if (rawKey == 'wpc' && hasExplicitWpcEro) return;
        final normalizedKey = rawKey == 'wpc' ? 'wpc_ero' : rawKey;
        parsedCats[normalizedKey] = AlertTierKeyX.fromWire(v?.toString(),
            fallback: AlertTierKey.standard);
      });
    }

    final parsedOverrides = <String, AlertTierKey>{};
    if (json['eventOverrides'] is Map) {
      final rawOverrides = json['eventOverrides'] as Map;
      rawOverrides.forEach((k, v) {
        final rawKey = k.toString();
        if (rawKey.startsWith('wpc:')) {
          final migratedKey = 'wpc_ero:${rawKey.substring(4)}';
          if (rawOverrides.containsKey(migratedKey)) return;
          parsedOverrides[migratedKey] = AlertTierKeyX.fromWire(v?.toString(),
              fallback: AlertTierKey.standard);
        } else {
          parsedOverrides[rawKey] = AlertTierKeyX.fromWire(v?.toString(),
              fallback: AlertTierKey.standard);
        }
      });
    } else {
      parsedOverrides.addAll(defaults.eventOverrides);
    }

    return MobileAlertProfile(
      version: 2,
      tiers: parsedTiers,
      categoryDefaults: parsedCats,
      eventOverrides: parsedOverrides,
      stepDownFollowUps: json['stepDownFollowUps'] is bool
          ? json['stepDownFollowUps'] as bool
          : true,
    );
  }

  static String classifyCategory(HazardAlert alert) {
    final src = alert.sourceFeed.toLowerCase().trim();
    if (src == 'wpc' || src == 'wpc_ero') return 'wpc_ero';
    if (src != 'nws' && src != 'fcm' && src.isNotEmpty) return src;
    final ev = alert.event.toLowerCase();
    if (ev.contains('tornado') ||
        ev.contains('severe thunderstorm') ||
        ev.contains('extreme wind') ||
        ev.contains('dust storm') ||
        ev.contains('special weather')) {
      return 'nws_severe';
    }
    if (ev.contains('hurricane') ||
        ev.contains('tropical') ||
        ev.contains('storm surge') ||
        ev.contains('typhoon')) {
      return 'nws_tropical';
    }
    if (ev.contains('flood') || ev.contains('hydrologic')) return 'nws_flood';
    if (ev.contains('winter') ||
        ev.contains('blizzard') ||
        ev.contains('ice storm') ||
        ev.contains('freeze') ||
        ev.contains('frost') ||
        ev.contains('snow') ||
        ev.contains('cold') ||
        ev.contains('avalanche')) {
      return 'nws_winter';
    }
    if (ev.contains('fire') ||
        ev.contains('red flag') ||
        ev.contains('wind') ||
        ev.contains('heat') ||
        ev.contains('air quality') ||
        ev.contains('smoke')) {
      return 'nws_fire_wind';
    }
    return 'nws_marine_other';
  }

  ResolvedAlertTier resolveForAlert(HazardAlert alert, {String? dispatchType}) {
    final src = alert.sourceFeed.toLowerCase().trim();
    final overridePrefix = src == 'wpc' ? 'wpc_ero' : src;
    final evName = alert.event.trim();
    final candidates = <String>[
      if (overridePrefix.isNotEmpty && evName.isNotEmpty)
        '$overridePrefix:$evName',
      if (overridePrefix.isNotEmpty && (alert.riskCode ?? '').isNotEmpty)
        '$overridePrefix:${alert.riskCode!.toUpperCase()}',
      if (src.isNotEmpty && src != overridePrefix && evName.isNotEmpty)
        '$src:$evName',
      if (src.isNotEmpty &&
          src != overridePrefix &&
          (alert.riskCode ?? '').isNotEmpty)
        '$src:${alert.riskCode!.toUpperCase()}',
      if (evName.isNotEmpty) evName,
    ];

    AlertTierKey? resolvedKey;
    for (final key in candidates) {
      if (eventOverrides.containsKey(key)) {
        resolvedKey = eventOverrides[key];
        break;
      }
    }

    resolvedKey ??=
        categoryDefaults[classifyCategory(alert)] ?? AlertTierKey.standard;

    if (resolvedKey == AlertTierKey.off) {
      return const ResolvedAlertTier(
          tierKey: AlertTierKey.off, tierConfig: null);
    }

    final dtype = (dispatchType ?? alert.dispatchType).toLowerCase();
    if (stepDownFollowUps &&
        (dtype == 'all_clear' || dtype == 'all-clear' || dtype == 'ended')) {
      resolvedKey = AlertTierKey.subtle;
    }

    return ResolvedAlertTier(
      tierKey: resolvedKey,
      tierConfig: tiers[resolvedKey] ??
          MobileAlertProfile.defaults().tiers[resolvedKey],
    );
  }
}
