// client/lib/models/catalog.dart
// Mission catalog payload model for offline synchronization.

import 'facility.dart';
import 'group.dart';

class MissionCatalog {
  final int version;
  final String timestamp;
  final List<Facility> facilities;
  final List<FacilityGroup> groups;

  const MissionCatalog({
    required this.version,
    required this.timestamp,
    required this.facilities,
    required this.groups,
  });

  factory MissionCatalog.fromJson(Map<String, dynamic> json) {
    final facilityList = (json['facilities'] as List? ?? [])
        .map(
          (f) => Facility.fromJson(
            f is Map<String, dynamic> ? f : Map<String, dynamic>.from(f as Map),
          ),
        )
        .toList();

    final groupList = (json['groups'] as List? ?? [])
        .map(
          (g) => FacilityGroup.fromJson(
            g is Map<String, dynamic> ? g : Map<String, dynamic>.from(g as Map),
          ),
        )
        .toList();

    return MissionCatalog(
      version: json['version'] is int
          ? json['version']
          : int.tryParse(json['version']?.toString() ?? '0') ?? 0,
      timestamp:
          json['timestamp']?.toString() ?? DateTime.now().toIso8601String(),
      facilities: facilityList,
      groups: groupList,
    );
  }
}
