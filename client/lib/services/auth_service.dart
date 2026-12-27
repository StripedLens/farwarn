// client/lib/services/auth_service.dart
// Google / Gmail OAuth sign-in via backend /auth/mobile bridge + verified HTTPS App Link
// callback with PKCE (S256), state verification, single-use authorization code exchange,
// and automatic Firebase ID token refresh via securetoken.googleapis.com.

import 'dart:async';
import 'dart:convert';
import 'dart:math';
import 'package:crypto/crypto.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';
import 'package:http/http.dart' as http;
import 'package:shared_preferences/shared_preferences.dart';
import 'package:url_launcher/url_launcher.dart';
import 'alert_profile_service.dart';
import 'api_service.dart';
import 'database_service.dart';
import 'push_service.dart';
import 'secure_token_storage.dart';
import 'settings_store.dart';

class AuthUserProfile {
  final String email;
  final String name;
  final String role;

  const AuthUserProfile({
    required this.email,
    required this.name,
    required this.role,
  });
}

class PkceAuthSession {
  final String codeVerifier;
  final String codeChallenge;
  final String state;

  const PkceAuthSession({
    required this.codeVerifier,
    required this.codeChallenge,
    required this.state,
  });
}

class AuthService {
  static final AuthService instance = AuthService._internal();
  static const MethodChannel _authChannel =
      MethodChannel('com.regionalerts.missioncontrol/auth');

  static const String _prefRefreshToken = 'pref_fb_refresh_token';
  static const String _prefApiKey = 'pref_fb_api_key';
  static const String _prefUserEmail = 'pref_user_email';
  static const String _prefUserName = 'pref_user_name';
  static const String _prefUserRole = 'pref_user_role';
  static const String _prefTokenIssuedAt = 'pref_fb_token_issued_at';
  static const String _prefPendingPkceVerifier = 'pref_oauth_pkce_verifier';
  static const String _prefPendingPkceState = 'pref_oauth_state';
  static const String _prefPendingPkceCreatedAt = 'pref_oauth_created_at';

  final ValueNotifier<AuthUserProfile?> userNotifier =
      ValueNotifier<AuthUserProfile?>(null);
  final ValueNotifier<String?> authMessageNotifier =
      ValueNotifier<String?>(null);
  final ValueNotifier<bool> isSyncingNotifier = ValueNotifier<bool>(false);
  final ValueNotifier<int> signedOutRevision = ValueNotifier<int>(0);
  bool _initialized = false;

  @visibleForTesting
  Future<bool> Function(String rawUri)? handleCallbackUriOverride;

  @visibleForTesting
  void resetForTesting() {
    _initialized = false;
    handleCallbackUriOverride = null;
    userNotifier.value = null;
    authMessageNotifier.value = null;
    isSyncingNotifier.value = false;
  }

  AuthService._internal();

  AuthUserProfile? get currentUser => userNotifier.value;

  static String _randomBase64Url(int byteLength) {
    final rng = Random.secure();
    final bytes = List<int>.generate(byteLength, (_) => rng.nextInt(256));
    return base64UrlEncode(bytes).replaceAll('=', '');
  }

  /// Computes RFC 7636 S256 code_challenge = BASE64URL-ENCODE(SHA256(ASCII(code_verifier))).
  static String computeCodeChallenge(String codeVerifier) {
    final digest = sha256.convert(ascii.encode(codeVerifier));
    return base64UrlEncode(digest.bytes).replaceAll('=', '');
  }

  static bool _constantTimeEquals(String a, String b) {
    if (a.length != b.length) return false;
    var diff = 0;
    for (var i = 0; i < a.length; i++) {
      diff |= a.codeUnitAt(i) ^ b.codeUnitAt(i);
    }
    return diff == 0;
  }

  /// Generates and persists a fresh per-login PKCE verifier/challenge pair and state nonce.
  Future<PkceAuthSession> createPkceSession() async {
    final codeVerifier = _randomBase64Url(32);
    final codeChallenge = computeCodeChallenge(codeVerifier);
    final state = _randomBase64Url(24);

    await SecureTokenStorage.instance
        .write(_prefPendingPkceVerifier, codeVerifier);
    await SecureTokenStorage.instance.write(_prefPendingPkceState, state);
    final prefs = await SharedPreferences.getInstance();
    await prefs.setInt(
        _prefPendingPkceCreatedAt, DateTime.now().millisecondsSinceEpoch);

    return PkceAuthSession(
      codeVerifier: codeVerifier,
      codeChallenge: codeChallenge,
      state: state,
    );
  }

  Future<void> _clearPendingPkceSession() async {
    await SecureTokenStorage.instance.delete(_prefPendingPkceVerifier);
    await SecureTokenStorage.instance.delete(_prefPendingPkceState);
    final prefs = await SharedPreferences.getInstance();
    await prefs.remove(_prefPendingPkceCreatedAt);
  }

  static bool isErrorMessage(String? message) {
    if (message == null || message.trim().isEmpty) return false;
    final lower = message.toLowerCase();
    return lower.contains('could not') ||
        lower.contains('did not') ||
        lower.contains('failed') ||
        lower.contains('error') ||
        lower.contains('unable') ||
        lower.contains('invalid') ||
        lower.contains('expired') ||
        lower.contains('mismatch');
  }

  void clearMessage() {
    authMessageNotifier.value = null;
  }

  void _emitMessage(String message) {
    if (authMessageNotifier.value == message) {
      authMessageNotifier.value = null;
    }
    authMessageNotifier.value = message;
  }

  Future<void> initialize() async {
    if (_initialized) return;
    _initialized = true;

    await _loadSavedProfile();

    _authChannel.setMethodCallHandler((call) async {
      if (call.method == 'onAuthCallback' && call.arguments is String) {
        await handleCallbackUri(call.arguments as String);
      }
    });

    try {
      final initialUri =
          await _authChannel.invokeMethod<String>('getInitialAuthLink');
      if (initialUri != null && initialUri.isNotEmpty) {
        final callbackHandler = handleCallbackUriOverride ?? handleCallbackUri;
        unawaited(callbackHandler(initialUri).catchError((_) => false));
      }
    } catch (_) {}
  }

  Future<void> _loadSavedProfile() async {
    try {
      final prefs = await SharedPreferences.getInstance();
      final email = prefs.getString(_prefUserEmail);
      if (email != null && email.isNotEmpty) {
        userNotifier.value = AuthUserProfile(
          email: email,
          name: prefs.getString(_prefUserName) ?? '',
          role: prefs.getString(_prefUserRole) ?? 'user',
        );
      }
    } catch (_) {}
  }

  /// Launches the backend's Firebase Google Sign-In page in the system browser / Custom Tab
  /// with per-login PKCE S256 challenge and state nonce.
  Future<bool> signInWithGoogle() async {
    final baseUrl = await ApiService.getBaseUrl();
    final urlError = ApiService.validateBaseUrl(baseUrl, allowEmpty: false);
    if (urlError != null) {
      _emitMessage('Invalid server URL. $urlError');
      return false;
    }

    try {
      final session = await createPkceSession();
      final uri = Uri.parse('$baseUrl/auth/mobile').replace(queryParameters: {
        'code_challenge': session.codeChallenge,
        'code_challenge_method': 'S256',
        'state': session.state,
      });
      _emitMessage('Opening Google Sign-In...');
      final launched =
          await launchUrl(uri, mode: LaunchMode.externalApplication);
      if (!launched) {
        await _clearPendingPkceSession();
        _emitMessage('Could not open browser for Google Sign-In.');
      }
      return launched;
    } catch (_) {
      await _clearPendingPkceSession();
      _emitMessage('Could not open browser for Google Sign-In.');
      return false;
    }
  }

  bool _isAllowedCallbackUri(Uri uri, Uri configuredBaseUri) {
    if (uri.scheme == 'regionalerts' &&
        uri.host.toLowerCase() == 'auth' &&
        (uri.path == '/callback' || uri.path.startsWith('/callback/'))) {
      return true;
    }
    final pathOk = uri.path == '/auth/mobile/callback' ||
        uri.path.startsWith('/auth/mobile/callback/');
    if (!pathOk) return false;
    final defaultBaseUri = Uri.parse(ApiService.defaultApiUrl);
    final matchesConfigured = uri.scheme == configuredBaseUri.scheme &&
        uri.host.toLowerCase() == configuredBaseUri.host.toLowerCase();
    final matchesDefault = uri.scheme == 'https' &&
        uri.host.toLowerCase() == defaultBaseUri.host.toLowerCase();
    return matchesConfigured || matchesDefault;
  }

  /// Handles verified HTTPS App Link callback `https://<host>/auth/mobile/callback?code=...&state=...`,
  /// verifies `state`, and exchanges the single-use code + PKCE `code_verifier` at
  /// `POST /api/auth/mobile/exchange` for Firebase tokens.
  Future<bool> handleCallbackUri(String rawUri,
      {http.Client? httpClient}) async {
    final uri = Uri.tryParse(rawUri);
    if (uri == null) return false;

    final baseUrl = await ApiService.getBaseUrl();
    final configuredBaseUri = Uri.parse(baseUrl);
    if (!_isAllowedCallbackUri(uri, configuredBaseUri)) {
      return false;
    }

    final code = (uri.queryParameters['code'] ?? '').trim();
    final returnedState = (uri.queryParameters['state'] ?? '').trim();
    if (code.isEmpty || returnedState.isEmpty) {
      _emitMessage(
          'Google Sign-In did not return a valid authorization code. Please try again.');
      return false;
    }

    final prefs = await SharedPreferences.getInstance();
    final expectedState = (await SecureTokenStorage.instance
                .readWithMigration(_prefPendingPkceState) ??
            '')
        .trim();
    final codeVerifier = (await SecureTokenStorage.instance
                .readWithMigration(_prefPendingPkceVerifier) ??
            '')
        .trim();

    if (expectedState.isEmpty ||
        codeVerifier.isEmpty ||
        !_constantTimeEquals(returnedState, expectedState)) {
      _emitMessage(
          'Sign-In session could not be verified (state mismatch). Please try signing in again.');
      return false;
    }

    final client = httpClient ?? http.Client();
    final shouldCloseClient = httpClient == null;
    try {
      final exchangeRes = await client
          .post(
            Uri.parse('$baseUrl/api/auth/mobile/exchange'),
            headers: const {
              'Content-Type': 'application/json',
              'Accept': 'application/json',
            },
            body: jsonEncode({
              'code': code,
              'code_verifier': codeVerifier,
              'state': returnedState,
            }),
          )
          .timeout(const Duration(seconds: 12));

      await _clearPendingPkceSession();

      Map<String, dynamic> data = {};
      try {
        final decoded = jsonDecode(exchangeRes.body);
        if (decoded is Map) {
          data = Map<String, dynamic>.from(decoded);
        }
      } catch (_) {}

      if (exchangeRes.statusCode != 200) {
        final errCode = data['error']?.toString() ?? '';
        if (errCode == 'expired_code') {
          _emitMessage('Sign-In code expired. Please try signing in again.');
        } else {
          final msg = data['message']?.toString() ?? '';
          _emitMessage(msg.isNotEmpty
              ? msg
              : 'Google Sign-In exchange failed (${exchangeRes.statusCode}). Please try again.');
        }
        return false;
      }

      final token = (data['token']?.toString() ?? '').trim();
      if (token.isEmpty) {
        _emitMessage(
            'Google Sign-In exchange did not return a token. Please try again.');
        return false;
      }

      final refreshToken = (data['refreshToken']?.toString() ?? '').trim();
      final email = (data['email']?.toString() ?? '').trim();
      final name = (data['name']?.toString() ?? '').trim();
      final role = (data['role']?.toString() ?? 'user').trim();
      final apiKey = (data['apiKey']?.toString() ?? '').trim();

      await ApiService.setAuthToken(token);
      if (refreshToken.isNotEmpty) {
        await SecureTokenStorage.instance
            .write(_prefRefreshToken, refreshToken);
      }
      if (apiKey.isNotEmpty) await prefs.setString(_prefApiKey, apiKey);
      await prefs.setString(_prefUserEmail, email);
      await prefs.setString(_prefUserName, name);
      await prefs.setString(_prefUserRole, role);
      await prefs.setInt(
          _prefTokenIssuedAt, DateTime.now().millisecondsSinceEpoch);

      userNotifier.value =
          AuthUserProfile(email: email, name: name, role: role);
      _emitMessage('Signed in as $email. Syncing facility catalog...');

      // Immediately sync catalog, mobile alert tiers, and register FCM push token
      isSyncingNotifier.value = true;
      bool synced = false;
      try {
        synced = await ApiService.syncCatalog();
        await AlertProfileService.instance.syncFromServer();
        await PushService.instance.registerCurrentToken();
      } finally {
        isSyncingNotifier.value = false;
      }

      if (synced) {
        _emitMessage('Signed in as $email');
      } else {
        _emitMessage(
            'Signed in as $email, but catalog sync failed. Check server settings and retry.');
      }
      return true;
    } catch (_) {
      _emitMessage(
          'Network error completing Google Sign-In. Please try again.');
      return false;
    } finally {
      if (shouldCloseClient) {
        client.close();
      }
    }
  }

  /// Silently refreshes Firebase ID token if older than 50 minutes using the stored refresh token.
  Future<String?> refreshIdTokenIfNeeded({bool force = false}) async {
    try {
      final prefs = await SharedPreferences.getInstance();
      final refreshToken = await SecureTokenStorage.instance
              .readWithMigration(_prefRefreshToken) ??
          '';
      if (refreshToken.isEmpty) return null;

      final issuedAt = prefs.getInt(_prefTokenIssuedAt) ?? 0;
      final ageMs = DateTime.now().millisecondsSinceEpoch - issuedAt;
      if (!force && ageMs < 50 * 60 * 1000) return null;

      String apiKey = prefs.getString(_prefApiKey) ?? '';
      if (apiKey.isEmpty) {
        final baseUrl = await ApiService.getBaseUrl();
        final cfgRes = await http
            .get(Uri.parse('$baseUrl/api/auth/config'))
            .timeout(const Duration(seconds: 8));
        if (cfgRes.statusCode == 200) {
          final cfg = jsonDecode(cfgRes.body);
          apiKey = cfg?['firebase']?['apiKey']?.toString() ?? '';
          if (apiKey.isNotEmpty) await prefs.setString(_prefApiKey, apiKey);
        }
      }
      if (apiKey.isEmpty) return null;

      final res = await http
          .post(
            Uri.parse(
                'https://securetoken.googleapis.com/v1/token?key=$apiKey'),
            headers: {'Content-Type': 'application/x-www-form-urlencoded'},
            body:
                'grant_type=refresh_token&refresh_token=${Uri.encodeQueryComponent(refreshToken)}',
          )
          .timeout(const Duration(seconds: 10));

      if (res.statusCode == 200) {
        final data = jsonDecode(res.body);
        final newIdToken = data['id_token']?.toString() ?? '';
        final newRefresh = data['refresh_token']?.toString() ?? '';
        if (newIdToken.isNotEmpty) {
          await ApiService.setAuthToken(newIdToken);
          await prefs.setInt(
              _prefTokenIssuedAt, DateTime.now().millisecondsSinceEpoch);
          if (newRefresh.isNotEmpty) {
            await SecureTokenStorage.instance
                .write(_prefRefreshToken, newRefresh);
          }
          return newIdToken;
        }
      }
    } catch (_) {}
    return null;
  }

  Future<void> signOut() async {
    final fcmToken = PushService.instance.fcmToken.value;
    if (fcmToken != null && fcmToken.isNotEmpty) {
      try {
        await ApiService.unregisterDevicePushToken(fcmToken);
      } catch (_) {}
      PushService.instance.fcmToken.value = null;
    }
    await ApiService.setAuthToken('');
    await _clearPendingPkceSession();
    await SecureTokenStorage.instance.delete(_prefRefreshToken);
    final prefs = await SharedPreferences.getInstance();
    await prefs.remove(_prefUserEmail);
    await prefs.remove(_prefUserName);
    await prefs.remove(_prefUserRole);
    await prefs.remove(_prefTokenIssuedAt);
    await AlertProfileService.instance.clearLocalCacheAndReset();
    await SettingsStore.instance.clearLocalCacheAndReset();
    try {
      await DatabaseService.instance.clearCachedAlerts();
    } catch (_) {}
    userNotifier.value = null;
    isSyncingNotifier.value = false;
    _emitMessage('Signed out');
    signedOutRevision.value++;
  }
}
