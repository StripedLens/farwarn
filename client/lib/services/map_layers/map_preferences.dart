// client/lib/services/map_layers/map_preferences.dart
// Map choices that Settings and the map share. Saved on this phone only.

import 'package:flutter/foundation.dart';
import 'package:shared_preferences/shared_preferences.dart';

enum StormStrength {
  all('All storms'),
  rotating('Rotating storms'),
  strong('Strong rotation only');

  final String label;
  const StormStrength(this.label);
}

/// Hours of history, and their names.
const Map<int, String> historyRanges = {
  12: 'Last 12 hours',
  24: 'Last 24 hours',
  168: 'Last week',
};

class MapPreferences {
  MapPreferences._();

  static const String _strengthKey = 'map_storm_strength';
  static const String _hoursKey = 'map_history_hours';

  static final ValueNotifier<StormStrength> stormStrength =
      ValueNotifier(StormStrength.rotating);
  static final ValueNotifier<int> historyHours = ValueNotifier(24);

  static Future<void> load() async {
    try {
      final prefs = await SharedPreferences.getInstance();
      final name = prefs.getString(_strengthKey);
      stormStrength.value = StormStrength.values.firstWhere(
          (s) => s.name == name,
          orElse: () => StormStrength.rotating);
      final hours = prefs.getInt(_hoursKey);
      historyHours.value = historyRanges.containsKey(hours) ? hours! : 24;
    } catch (_) {}
  }

  static Future<void> setStormStrength(StormStrength value) async {
    stormStrength.value = value;
    try {
      await (await SharedPreferences.getInstance())
          .setString(_strengthKey, value.name);
    } catch (_) {}
  }

  static Future<void> setHistoryHours(int value) async {
    historyHours.value = value;
    try {
      await (await SharedPreferences.getInstance()).setInt(_hoursKey, value);
    } catch (_) {}
  }
}
