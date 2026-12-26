// client/lib/services/secure_token_storage.dart
// Platform secure storage wrapper for sensitive auth tokens and OAuth PKCE secrets,
// with one-time migration from legacy plaintext SharedPreferences keys and
// graceful recovery from Android Keystore reset errors.

import 'package:flutter/foundation.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:shared_preferences/shared_preferences.dart';

class SecureTokenStorage {
  static final SecureTokenStorage instance = SecureTokenStorage._internal();

  static const AndroidOptions _androidOptions = AndroidOptions(
    encryptedSharedPreferences: true,
    resetOnError: true,
  );

  static const FlutterSecureStorage _defaultStorage = FlutterSecureStorage(
    aOptions: _androidOptions,
  );

  FlutterSecureStorage _storage = _defaultStorage;

  SecureTokenStorage._internal();

  @visibleForTesting
  void setStorageForTesting(FlutterSecureStorage? storage) {
    _storage = storage ?? _defaultStorage;
  }

  /// Reads [key] from secure storage. If absent, migrates any legacy plaintext
  /// value from SharedPreferences into secure storage and deletes the legacy key.
  /// If secure storage throws (e.g. after an Android keystore reset), clears the
  /// corrupted entry and returns null so the caller can prompt sign-in.
  Future<String?> readWithMigration(String key) async {
    String? secureValue;
    bool hadReadError = false;
    try {
      secureValue = await _storage.read(key: key);
    } catch (_) {
      hadReadError = true;
      await _safeDeleteFromSecureStorage(key);
    }

    final prefs = await SharedPreferences.getInstance();
    if (secureValue != null && secureValue.trim().isNotEmpty) {
      if (prefs.containsKey(key)) {
        await prefs.remove(key);
      }
      return secureValue.trim();
    }

    if (hadReadError) {
      return null;
    }

    final legacyValue = prefs.getString(key);
    if (legacyValue == null) {
      return null;
    }

    final trimmed = legacyValue.trim();
    if (trimmed.isEmpty) {
      await prefs.remove(key);
      return null;
    }

    try {
      await _storage.write(key: key, value: trimmed);
      await prefs.remove(key);
    } catch (_) {
      // Preserve legacy value if secure storage is unavailable so we do not
      // silently lose the session; it will retry migration on the next read.
    }
    return trimmed;
  }

  /// Writes [value] to secure storage (or deletes [key] if blank) and removes
  /// any legacy plaintext SharedPreferences entry for [key].
  Future<void> write(String key, String value) async {
    final trimmed = value.trim();
    if (trimmed.isEmpty) {
      await delete(key);
      return;
    }

    await _storage.write(key: key, value: trimmed);
    final prefs = await SharedPreferences.getInstance();
    if (prefs.containsKey(key)) {
      await prefs.remove(key);
    }
  }

  /// Deletes [key] from both secure storage and legacy SharedPreferences.
  Future<void> delete(String key) async {
    await _safeDeleteFromSecureStorage(key);
    final prefs = await SharedPreferences.getInstance();
    if (prefs.containsKey(key)) {
      await prefs.remove(key);
    }
  }

  Future<void> _safeDeleteFromSecureStorage(String key) async {
    try {
      await _storage.delete(key: key);
    } catch (_) {}
  }
}
