// client/lib/models/facility.dart
// Immutable facility model supporting offline SQLite serialization.

class Facility {
  final String id;
  final String name;
  final String? code;
  final double lat;
  final double lon;
  final String state;
  final String? county;
  final String? address;
  final String? city;
  final String? zip;
  final String? wfo;
  final String? countyFips;
  final String? zoneUgc;
  final String? fireZone;
  final String? radarStation;
  final String? importedAt;

  /// Server lookup state for the county/zone codes: `ok`, `pending` or
  /// `unavailable`. Null when cached before the server reported it.
  final String? zoneCodesStatus;
  final List<String> groupIds;
  final Map<String, dynamic> metadata;

  const Facility({
    required this.id,
    required this.name,
    this.code,
    required this.lat,
    required this.lon,
    required this.state,
    this.county,
    this.address,
    this.city,
    this.zip,
    this.wfo,
    this.countyFips,
    this.zoneUgc,
    this.fireZone,
    this.radarStation,
    this.importedAt,
    this.zoneCodesStatus,
    this.groupIds = const [],
    this.metadata = const {},
  });

  /// Explains why alerts issued by county or zone may be missed, or null when
  /// the location can be matched normally.
  String? get zoneCodesWarning => switch (zoneCodesStatus) {
        'pending' =>
          'Alert codes missing, retrying. Some watches may be missed.',
        'unavailable' =>
          'No NWS codes for these coordinates. Watches cannot be matched.',
        _ => null,
      };

  factory Facility.fromMap(Map<String, dynamic> map) {
    List<String> parsedGroups = [];
    if (map['groupIds'] is String && (map['groupIds'] as String).isNotEmpty) {
      parsedGroups = (map['groupIds'] as String)
          .split(',')
          .map((e) => e.trim())
          .where((e) => e.isNotEmpty)
          .toList();
    } else if (map['groupIds'] is List) {
      parsedGroups =
          (map['groupIds'] as List).map((e) => e.toString()).toList();
    }

    if (map['groupId'] != null && map['groupId'].toString().isNotEmpty) {
      final gId = map['groupId'].toString().trim();
      if (!parsedGroups.contains(gId)) {
        parsedGroups.add(gId);
      }
    }

    return Facility(
      id: map['id']?.toString() ?? '',
      name: map['name']?.toString() ?? 'Unnamed Facility',
      code: map['code']?.toString(),
      lat: (map['lat'] as num?)?.toDouble() ?? 0.0,
      lon: (map['lon'] as num?)?.toDouble() ?? 0.0,
      state: map['state']?.toString().toUpperCase() ?? 'US',
      county: map['county']?.toString(),
      address: map['address']?.toString(),
      city: map['city']?.toString(),
      zip: map['zip']?.toString(),
      wfo: map['wfo']?.toString(),
      countyFips:
          map['countyFips']?.toString() ?? map['county_fips']?.toString(),
      zoneUgc: map['zoneUgc']?.toString() ?? map['zone_ugc']?.toString(),
      fireZone: map['fireZone']?.toString() ?? map['fire_zone']?.toString(),
      radarStation:
          map['radarStation']?.toString() ?? map['radar_station']?.toString(),
      importedAt:
          map['importedAt']?.toString() ?? map['imported_at']?.toString(),
      zoneCodesStatus: map['zoneCodesStatus']?.toString() ??
          map['zone_codes_status']?.toString(),
      groupIds: parsedGroups,
      metadata: map['metadata'] is Map<String, dynamic>
          ? map['metadata'] as Map<String, dynamic>
          : {},
    );
  }

  factory Facility.fromJson(Map<String, dynamic> json) =>
      Facility.fromMap(json);

  Map<String, dynamic> toMap() {
    return {
      'id': id,
      'name': name,
      'code': code,
      'lat': lat,
      'lon': lon,
      'state': state,
      'county': county,
      'address': address,
      'city': city,
      'zip': zip,
      'wfo': wfo,
      'county_fips': countyFips,
      'zone_ugc': zoneUgc,
      'fire_zone': fireZone,
      'radar_station': radarStation,
      'imported_at': importedAt,
      'zone_codes_status': zoneCodesStatus,
      'groupIds': groupIds.join(','),
    };
  }
}
