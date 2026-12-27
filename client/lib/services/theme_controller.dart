// client/lib/services/theme_controller.dart
// Reactive ThemeMode controller (System, Dark, Light) persisted via SharedPreferences.

// ignore: deprecated_member_use
import 'package:flutter/material.dart';
import 'package:shared_preferences/shared_preferences.dart';

class ThemeController {
  static final ThemeController instance = ThemeController._internal();
  ThemeController._internal();

  static const String prefThemeModeKey = 'app_theme_mode_v1';

  /// Dark until every screen reads its colors from `MissionControlPalette`: screens still using the
  /// static dark tokens are unreadable on a light scaffold. Light and System stay opt-in in Settings.
  static const ThemeMode defaultThemeMode = ThemeMode.dark;

  final ValueNotifier<ThemeMode> themeModeNotifier =
      ValueNotifier<ThemeMode>(defaultThemeMode);

  ThemeMode get themeMode => themeModeNotifier.value;

  static ThemeMode parseThemeMode(String? raw) {
    switch (raw?.trim().toLowerCase()) {
      case 'dark':
        return ThemeMode.dark;
      case 'light':
        return ThemeMode.light;
      case 'system':
        return ThemeMode.system;
      default:
        return defaultThemeMode;
    }
  }

  static String serializeThemeMode(ThemeMode mode) {
    switch (mode) {
      case ThemeMode.dark:
        return 'dark';
      case ThemeMode.light:
        return 'light';
      case ThemeMode.system:
        return 'system';
    }
  }

  Future<void> initialize() async {
    try {
      final prefs = await SharedPreferences.getInstance();
      final stored = prefs.getString(prefThemeModeKey);
      themeModeNotifier.value = parseThemeMode(stored);
    } catch (_) {
      themeModeNotifier.value = defaultThemeMode;
    }
  }

  Future<void> setThemeMode(ThemeMode mode) async {
    themeModeNotifier.value = mode;
    try {
      final prefs = await SharedPreferences.getInstance();
      await prefs.setString(prefThemeModeKey, serializeThemeMode(mode));
    } catch (_) {}
  }

  @visibleForTesting
  void resetForTesting([ThemeMode mode = defaultThemeMode]) {
    themeModeNotifier.value = mode;
  }
}
