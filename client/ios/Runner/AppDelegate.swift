import UIKit
import Flutter
import AVFoundation
import UserNotifications

@main
@objc class AppDelegate: FlutterAppDelegate {
    private let channelName = "com.regionalerts.missioncontrol/alarm"
    private let authChannelName = "com.regionalerts.missioncontrol/auth"
    private var authChannel: FlutterMethodChannel?
    private var initialAuthLink: String?

    override func application(
        _ application: UIApplication,
        didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]?
    ) -> Bool {
        GeneratedPluginRegistrant.register(with: self)

        if let controller = window?.rootViewController as? FlutterViewController {
            let aChannel = FlutterMethodChannel(name: authChannelName, binaryMessenger: controller.binaryMessenger)
            aChannel.setMethodCallHandler { [weak self] call, result in
                if call.method == "getInitialAuthLink" {
                    result(self?.initialAuthLink)
                    self?.initialAuthLink = nil
                } else {
                    result(FlutterMethodNotImplemented)
                }
            }
            self.authChannel = aChannel

            let channel = FlutterMethodChannel(name: channelName, binaryMessenger: controller.binaryMessenger)
            channel.setMethodCallHandler { [weak self] call, result in
                switch call.method {
                case "checkPermissions":
                    UNUserNotificationCenter.current().getNotificationSettings { settings in
                        let authorized = settings.authorizationStatus == .authorized || settings.authorizationStatus == .provisional
                        let critical = settings.criticalAlertSetting == .enabled
                        result([
                            "notifications": authorized,
                            "dndOverride": critical || settings.timeSensitiveSetting == .enabled,
                            "fullScreenIntent": true,
                            "criticalAlerts": critical
                        ])
                    }
                case "openAppNotificationSettings", "openDndSettings", "openChannelSettings", "openFullScreenIntentSettings":
                    DispatchQueue.main.async {
                        if let url = URL(string: UIApplication.openNotificationSettingsURLString) {
                            UIApplication.shared.open(url, options: [:], completionHandler: nil)
                        }
                    }
                    result(true)
                case "getDeviceModel":
                    let name = UIDevice.current.name.trimmingCharacters(in: .whitespacesAndNewlines)
                    result(name.isEmpty ? UIDevice.current.model : name)
                case "startNativeAlarm":
                    // Configure playback audio session to override hardware mute switch while active
                    do {
                        try AVAudioSession.sharedInstance().setCategory(.playback, mode: .default, options: [.duckOthers])
                        try AVAudioSession.sharedInstance().setActive(true)
                    } catch {}
                    result(true)
                case "stopNativeAlarm":
                    do {
                        try AVAudioSession.sharedInstance().setActive(false, options: .notifyOthersOnDeactivation)
                    } catch {}
                    result(true)
                default:
                    result(FlutterMethodNotImplemented)
                }
            }
        }

        return super.application(application, didFinishLaunchingWithOptions: launchOptions)
    }

    override func application(
        _ app: UIApplication,
        open url: URL,
        options: [UIApplication.OpenURLOptionsKey: Any] = [:]
    ) -> Bool {
        let scheme = url.scheme?.lowercased()
        let host = url.host?.lowercased()
        let path = url.path
        if scheme == "regionalerts" && host == "auth" && (path == "/callback" || path.hasPrefix("/callback/")) {
            let uriStr = url.absoluteString
            if let ch = authChannel {
                ch.invokeMethod("onAuthCallback", arguments: uriStr)
            } else {
                initialAuthLink = uriStr
            }
            return true
        }
        return super.application(app, open: url, options: options)
    }
}
