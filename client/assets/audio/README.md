# Audio Assets Directory

This directory bundles the **8 offline WAV alert tones** used by the Flutter client across all supported platforms (`assets/audio/` in `pubspec.yaml`, cataloged in `client/lib/models/alert_tier.dart` via `BundledToneCatalog`). Audio playback is 100% offline-capable—there is no HTTPS fallback streaming.

## Bundled WAV Tones

| File | Display Name | Category | Description |
| --- | --- | --- | --- |
| `soft_chime.wav` | Soft Chime | Notification | Gentle two-note chime for low-priority notices |
| `double_ping.wav` | Double Ping | Notification | Crisp double-tap alert tone |
| `radar_blip.wav` | Radar Blip | Notification | Rising three-pulse weather radar ping |
| `urgent_triad.wav` | Urgent Triad | Notification | Bright ascending triad for severe advisories |
| `eas_attention.wav` | EAS Attention Tone | Alarm | NOAA/EAS-style dual-tone emergency signal |
| `klaxon_pulse.wav` | Klaxon Pulse | Alarm | Rapid pulsing emergency klaxon |
| `high_low_siren.wav` | High-Low Siren | Alarm | Alternating high/low emergency siren |
| `classic_bell.wav` | Classic Alarm Bell | Alarm | Ringing fire/dispatch bell |

## Platform Playback & Native Sound Pickers

- **Android**: Uses native `STREAM_ALARM` playback and NotificationChannel sounds via `NativeAlarmBridge` (`com.regionalerts.missioncontrol/alarm`). Users can also select any OS ringtone or alarm sound via the native Android ringtone picker (`NativeAlarmBridge.pickSystemRingtone`) or pick a local audio file via `file_picker`.
- **iOS**: Matching `.wav` copies are bundled in `client/ios/Runner/Sounds/` for native `UNNotificationSound` / Critical Alert delivery (`DarwinNotificationDetails`) alongside `AVAudioSession` playback override in `client/ios/Runner/AppDelegate.swift`.
- **Windows & Web**: Play the bundled `.wav` assets (or custom audio files selected via `file_picker`) through `audioplayers` (`NotificationService._playDartTone`).
