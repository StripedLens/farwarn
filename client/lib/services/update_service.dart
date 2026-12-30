// client/lib/services/update_service.dart
// In-app update checker, streaming APK downloader, and Android FileProvider installer.

import 'dart:async';
import 'dart:convert';
import 'dart:io';
import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';
import 'package:http/http.dart' as http;
import 'package:path_provider/path_provider.dart';
import 'api_service.dart';

class AppUpdateInfo {
  final String version;
  final int buildNumber;
  final String downloadUrl;
  final String releaseNotes;

  const AppUpdateInfo({
    required this.version,
    required this.buildNumber,
    required this.downloadUrl,
    this.releaseNotes = '',
  });
}

class UpdateService {
  static final UpdateService instance = UpdateService._internal();
  static const String currentVersion =
      String.fromEnvironment('APP_VERSION', defaultValue: '2.130.0');
  static const int currentBuildNumber =
      int.fromEnvironment('APP_BUILD', defaultValue: 10);
  static const MethodChannel _channel =
      MethodChannel('com.regionalerts.missioncontrol/alarm');

  final ValueNotifier<AppUpdateInfo?> availableUpdate =
      ValueNotifier<AppUpdateInfo?>(null);
  final ValueNotifier<double?> downloadProgress = ValueNotifier<double?>(null);
  final ValueNotifier<String> statusMessage = ValueNotifier<String>('');

  UpdateService._internal();

  /// Returns true if [remote] is strictly newer than [local] (e.g. "2.1.0" > "2.0.1").
  static bool isNewerVersion(String remote, String local) {
    List<int> parse(String v) => v
        .replaceFirst(RegExp(r'^[vV]'), '')
        .split('+')
        .first
        .split('.')
        .map((p) => int.tryParse(p.replaceAll(RegExp(r'[^0-9]'), '')) ?? 0)
        .toList();

    final r = parse(remote);
    final l = parse(local);
    final len = r.length > l.length ? r.length : l.length;
    for (var i = 0; i < len; i++) {
      final rv = i < r.length ? r[i] : 0;
      final lv = i < l.length ? l[i] : 0;
      if (rv > lv) return true;
      if (rv < lv) return false;
    }
    return false;
  }

  /// Checks GET /api/mobile/version for a newer APK release.
  Future<AppUpdateInfo?> checkForUpdate({http.Client? client}) async {
    final httpClient = client ?? http.Client();
    final shouldCloseClient = client == null;
    try {
      final baseUrl = await ApiService.getBaseUrl();
      final res = await httpClient
          .get(Uri.parse('$baseUrl/api/mobile/version'))
          .timeout(const Duration(seconds: 10));
      if (res.statusCode == 200) {
        final decoded = jsonDecode(res.body);
        if (decoded is! Map<String, dynamic>) {
          availableUpdate.value = null;
          statusMessage.value = 'Update check returned an unexpected response.';
          return null;
        }
        final remoteVer = decoded['version']?.toString() ?? '';
        final remoteBuild = (decoded['buildNumber'] is num)
            ? (decoded['buildNumber'] as num).toInt()
            : 0;
        final downloadUrl = decoded['downloadUrl']?.toString() ?? '';
        final notes = decoded['releaseNotes']?.toString() ?? '';

        final newer = remoteVer.isNotEmpty &&
            (isNewerVersion(remoteVer, currentVersion) ||
                (remoteVer == currentVersion &&
                    remoteBuild > currentBuildNumber));

        if (newer && downloadUrl.isNotEmpty) {
          final info = AppUpdateInfo(
            version: remoteVer,
            buildNumber: remoteBuild,
            downloadUrl: downloadUrl,
            releaseNotes: notes,
          );
          availableUpdate.value = info;
          statusMessage.value = 'Update v$remoteVer available';
          return info;
        }
        availableUpdate.value = null;
        statusMessage.value = 'Up to date (v$currentVersion)';
      } else {
        availableUpdate.value = null;
        if (res.statusCode == 404) {
          statusMessage.value = 'Update check unavailable (HTTP 404).';
        } else if (res.statusCode >= 500) {
          statusMessage.value =
              'Update server error (HTTP ${res.statusCode}). Please try again later.';
        } else {
          statusMessage.value = 'Update check failed (HTTP ${res.statusCode}).';
        }
      }
    } on TimeoutException {
      statusMessage.value = 'Update check timed out. Please try again.';
    } catch (_) {
      statusMessage.value =
          'Update check unavailable. Check your connection and server URL.';
    } finally {
      if (shouldCloseClient) {
        httpClient.close();
      }
    }
    return null;
  }

  /// Downloads the APK with progress updates and launches the Android package installer.
  Future<String> downloadAndInstallUpdate(
    AppUpdateInfo info, {
    http.Client? client,
    bool? isAndroidOverride,
  }) async {
    final isAndroid = isAndroidOverride ?? (!kIsWeb && Platform.isAndroid);
    if (!isAndroid) {
      statusMessage.value = 'In-app APK install is Android-only';
      return 'unsupported_platform';
    }
    if (info.downloadUrl.isEmpty) {
      statusMessage.value = 'Update download URL is missing.';
      return 'missing_url';
    }

    final httpClient = client ?? http.Client();
    final shouldCloseClient = client == null;
    try {
      downloadProgress.value = 0.0;
      statusMessage.value = 'Downloading v${info.version}...';

      final req = http.Request('GET', Uri.parse(info.downloadUrl));
      final streamed =
          await httpClient.send(req).timeout(const Duration(seconds: 30));
      if (streamed.statusCode != 200) {
        downloadProgress.value = null;
        statusMessage.value = 'Download failed (HTTP ${streamed.statusCode}).';
        return 'http_${streamed.statusCode}';
      }

      final tempDir = await getTemporaryDirectory();
      final apkFile = File('${tempDir.path}/region-alerts-${info.version}.apk');
      final sink = apkFile.openWrite();
      final totalBytes = streamed.contentLength ?? 0;
      var receivedBytes = 0;

      await for (final chunk in streamed.stream) {
        sink.add(chunk);
        receivedBytes += chunk.length;
        if (totalBytes > 0) {
          downloadProgress.value = (receivedBytes / totalBytes).clamp(0.0, 1.0);
        }
      }
      await sink.flush();
      await sink.close();

      downloadProgress.value = 1.0;
      statusMessage.value = 'Launching installer...';

      final result = await _channel
          .invokeMethod<String>('installApk', {'filePath': apkFile.path});
      downloadProgress.value = null;
      if (result == 'needs_permission') {
        statusMessage.value =
            'Allow "Install unknown apps", then tap Install again.';
      } else if (result == 'launched') {
        statusMessage.value = 'Installer opened for v${info.version}';
      } else {
        statusMessage.value =
            'Unable to launch the update installer. Please try again.';
      }
      return result ?? 'unknown';
    } on TimeoutException {
      downloadProgress.value = null;
      statusMessage.value = 'Update download timed out. Please try again.';
      return 'error';
    } on SocketException {
      downloadProgress.value = null;
      statusMessage.value = 'Network unavailable. Could not download update.';
      return 'error';
    } on http.ClientException {
      downloadProgress.value = null;
      statusMessage.value =
          'Network error while downloading update. Please try again.';
      return 'error';
    } on PlatformException {
      downloadProgress.value = null;
      statusMessage.value = 'Unable to install update on this device.';
      return 'error';
    } catch (_) {
      downloadProgress.value = null;
      statusMessage.value = 'Update failed. Please try again later.';
      return 'error';
    } finally {
      if (shouldCloseClient) {
        httpClient.close();
      }
    }
  }
}
