// client/lib/models/group.dart
// Hierarchical facility organization group model.

class FacilityGroup {
  final String id;
  final String name;
  final String? parentId;
  final List<String> facilityIds;

  const FacilityGroup({
    required this.id,
    required this.name,
    this.parentId,
    this.facilityIds = const [],
  });

  factory FacilityGroup.fromMap(Map<String, dynamic> map) {
    List<String> parsedFacilities = [];
    if (map['facilityIds'] is String &&
        (map['facilityIds'] as String).isNotEmpty) {
      parsedFacilities = (map['facilityIds'] as String)
          .split(',')
          .map((e) => e.trim())
          .where((e) => e.isNotEmpty)
          .toList();
    } else if (map['facilityIds'] is List) {
      parsedFacilities =
          (map['facilityIds'] as List).map((e) => e.toString()).toList();
    }

    return FacilityGroup(
      id: map['id']?.toString() ?? '',
      name: map['name']?.toString() ?? 'Unnamed Group',
      parentId: map['parentId']?.toString(),
      facilityIds: parsedFacilities,
    );
  }

  factory FacilityGroup.fromJson(Map<String, dynamic> json) =>
      FacilityGroup.fromMap(json);

  Map<String, dynamic> toMap() {
    return {
      'id': id,
      'name': name,
      'parentId': parentId,
      'facilityIds': facilityIds.join(','),
    };
  }
}
