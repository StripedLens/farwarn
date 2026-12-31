package com.stripedlens.farwarn

import android.app.Activity
import android.app.NotificationChannel
import android.app.NotificationManager
import android.content.Context
import android.content.Intent
import android.media.AudioAttributes
import android.media.AudioManager
import android.media.MediaPlayer
import android.media.RingtoneManager
import android.net.Uri
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.os.PowerManager
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager
import android.provider.Settings
import androidx.core.content.FileProvider
import io.flutter.embedding.android.FlutterActivity
import io.flutter.embedding.engine.FlutterEngine
import io.flutter.plugin.common.MethodChannel
import java.io.File

class MainActivity : FlutterActivity() {
    companion object {
        private const val CHANNEL = "com.regionalerts.missioncontrol/alarm"
        private const val AUTH_CHANNEL = "com.regionalerts.missioncontrol/auth"
        private const val REQ_RINGTONE_PICKER = 9104
        private const val DEFAULT_FALLBACK_CHANNEL_ID = "farwarn_default_alerts"
    }

    private var authChannel: MethodChannel? = null
    private var initialAuthLink: String? = null
    private var mediaPlayer: MediaPlayer? = null
    private var previousAlarmVolume: Int? = null
    private var wakeLock: PowerManager.WakeLock? = null
    private var pendingRingtoneResult: MethodChannel.Result? = null
    private val mainHandler = Handler(Looper.getMainLooper())
    private var autoStopRunnable: Runnable? = null

    override fun configureFlutterEngine(flutterEngine: FlutterEngine) {
        super.configureFlutterEngine(flutterEngine)
        ensureDefaultFallbackChannel()
        intent?.data?.toString()?.let { uri ->
            if (isAuthCallbackUri(uri)) {
                initialAuthLink = uri
            }
        }
        val aChannel = MethodChannel(flutterEngine.dartExecutor.binaryMessenger, AUTH_CHANNEL)
        aChannel.setMethodCallHandler { call, result ->
            when (call.method) {
                "getInitialAuthLink" -> {
                    result.success(initialAuthLink)
                    initialAuthLink = null
                }
                else -> result.notImplemented()
            }
        }
        authChannel = aChannel

        MethodChannel(flutterEngine.dartExecutor.binaryMessenger, CHANNEL).setMethodCallHandler { call, result ->
            when (call.method) {
                "checkPermissions" -> {
                    val nm = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
                    val dndGranted = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                        nm.isNotificationPolicyAccessGranted
                    } else true
                    val fullScreenGranted = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
                        nm.canUseFullScreenIntent()
                    } else true
                    val notificationsEnabled = nm.areNotificationsEnabled()
                    result.success(mapOf(
                        "notifications" to notificationsEnabled,
                        "dndOverride" to dndGranted,
                        "fullScreenIntent" to fullScreenGranted,
                        "criticalAlerts" to dndGranted
                    ))
                }
                "openDndSettings" -> {
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                        val intent = Intent(Settings.ACTION_NOTIFICATION_POLICY_ACCESS_SETTINGS)
                        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                        startActivity(intent)
                    }
                    result.success(true)
                }
                "openFullScreenIntentSettings" -> {
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
                        val intent = Intent(Settings.ACTION_MANAGE_APP_USE_FULL_SCREEN_INTENT).apply {
                            data = Uri.parse("package:$packageName")
                            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                        }
                        startActivity(intent)
                    }
                    result.success(true)
                }
                "openChannelSettings" -> {
                    val channelId = call.argument<String>("channelId") ?: "tier_extreme_v1"
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                        val intent = Intent(Settings.ACTION_CHANNEL_NOTIFICATION_SETTINGS).apply {
                            putExtra(Settings.EXTRA_APP_PACKAGE, packageName)
                            putExtra(Settings.EXTRA_CHANNEL_ID, channelId)
                            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                        }
                        startActivity(intent)
                    }
                    result.success(true)
                }
                "openAppNotificationSettings" -> {
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                        val intent = Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).apply {
                            putExtra(Settings.EXTRA_APP_PACKAGE, packageName)
                            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                        }
                        startActivity(intent)
                    }
                    result.success(true)
                }
                "getDeviceModel" -> {
                    val manufacturer = (Build.MANUFACTURER ?: "").trim()
                    val model = (Build.MODEL ?: "").trim()
                    val label = when {
                        model.isEmpty() -> manufacturer
                        manufacturer.isEmpty() || model.startsWith(manufacturer, ignoreCase = true) -> model
                        else -> "$manufacturer $model"
                    }
                    result.success(label.ifEmpty { "Android Device" })
                }
                "pickSystemRingtone" -> {
                    val isAlarm = call.argument<Boolean>("isAlarm") ?: true
                    pendingRingtoneResult = result
                    val intent = Intent(RingtoneManager.ACTION_RINGTONE_PICKER).apply {
                        putExtra(
                            RingtoneManager.EXTRA_RINGTONE_TYPE,
                            if (isAlarm) RingtoneManager.TYPE_ALARM else RingtoneManager.TYPE_NOTIFICATION
                        )
                        putExtra(RingtoneManager.EXTRA_RINGTONE_TITLE, "Select Alert Sound")
                        putExtra(RingtoneManager.EXTRA_RINGTONE_SHOW_SILENT, false)
                        putExtra(RingtoneManager.EXTRA_RINGTONE_SHOW_DEFAULT, true)
                    }
                    startActivityForResult(intent, REQ_RINGTONE_PICKER)
                }
                "startNativeAlarm" -> {
                    val soundId = call.argument<String>("soundId") ?: "eas_attention"
                    val customUri = call.argument<String>("customSoundUri")
                    val soundType = call.argument<String>("soundType") ?: "bundled"
                    val overrideSilent = call.argument<Boolean>("overrideSilent") ?: true
                    val volume = (call.argument<Double>("volume") ?: 1.0).coerceIn(0.0, 1.0)
                    val vibrateMode = call.argument<String>("vibrateMode") ?: "constant"
                    val loop = call.argument<Boolean>("loop") ?: true
                    val timeoutSec = (call.argument<Int>("timeoutSec") ?: 60).coerceIn(10, 300)

                    val started = startAlarmPlayback(soundType, soundId, customUri, overrideSilent, volume, vibrateMode, loop, timeoutSec)
                    result.success(started)
                }
                "stopNativeAlarm" -> {
                    stopAlarmPlayback()
                    result.success(true)
                }
                "syncNativeChannels" -> {
                    val channels = call.argument<List<Map<String, Any?>>>("channels") ?: emptyList()
                    syncAndroidNotificationChannels(channels)
                    result.success(true)
                }
                "installApk" -> {
                    val filePath = call.argument<String>("filePath")
                    if (filePath.isNullOrEmpty()) {
                        result.success("invalid_path")
                    } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && !packageManager.canRequestPackageInstalls()) {
                        val settingsIntent = Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES).apply {
                            data = Uri.parse("package:$packageName")
                            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                        }
                        startActivity(settingsIntent)
                        result.success("needs_permission")
                    } else {
                        try {
                            val apkFile = File(filePath)
                            val contentUri = FileProvider.getUriForFile(
                                this,
                                "$packageName.fileprovider",
                                apkFile
                            )
                            val installIntent = Intent(Intent.ACTION_VIEW).apply {
                                setDataAndType(contentUri, "application/vnd.android.package-archive")
                                addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                            }
                            startActivity(installIntent)
                            result.success("launched")
                        } catch (e: Exception) {
                            result.success("error:${e.message}")
                        }
                    }
                }
                else -> result.notImplemented()
            }
        }
    }

    private fun isAuthCallbackUri(rawUri: String?): Boolean {
        if (rawUri.isNullOrEmpty()) return false
        val parsed = Uri.parse(rawUri)
        val isHttpsAppLink = parsed.scheme == "https" && parsed.path?.startsWith("/auth/mobile/callback") == true
        val isCustomScheme = parsed.scheme == "regionalerts" && parsed.host == "auth" && parsed.path?.startsWith("/callback") == true
        return isHttpsAppLink || isCustomScheme
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        val uri = intent.data?.toString()
        if (isAuthCallbackUri(uri)) {
            authChannel?.invokeMethod("onAuthCallback", uri)
        }
    }

    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        super.onActivityResult(requestCode, resultCode, data)
        if (requestCode == REQ_RINGTONE_PICKER) {
            val pending = pendingRingtoneResult
            pendingRingtoneResult = null
            if (resultCode == Activity.RESULT_OK && data != null) {
                val uri: Uri? = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                    data.getParcelableExtra(RingtoneManager.EXTRA_RINGTONE_PICKED_URI, Uri::class.java)
                } else {
                    @Suppress("DEPRECATION")
                    data.getParcelableExtra(RingtoneManager.EXTRA_RINGTONE_PICKED_URI)
                }
                pending?.success(uri?.toString())
            } else {
                pending?.success(null)
            }
        }
    }

    private fun startAlarmPlayback(
        soundType: String,
        soundId: String,
        customUri: String?,
        overrideSilent: Boolean,
        volume: Double,
        vibrateMode: String,
        loop: Boolean,
        timeoutSec: Int
    ): Boolean {
        stopAlarmPlayback()

        val audioManager = getSystemService(Context.AUDIO_SERVICE) as AudioManager
        if (overrideSilent) {
            previousAlarmVolume = audioManager.getStreamVolume(AudioManager.STREAM_ALARM)
            val maxVol = audioManager.getStreamMaxVolume(AudioManager.STREAM_ALARM)
            val targetVol = (maxVol * volume).toInt().coerceIn(1, maxVol)
            try {
                audioManager.setStreamVolume(AudioManager.STREAM_ALARM, targetVol, 0)
            } catch (_: SecurityException) {}
        }

        // Acquire partial wake lock for alarm duration
        val pm = getSystemService(Context.POWER_SERVICE) as PowerManager
        wakeLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "RegionAlerts:AlarmWakeLock").apply {
            acquire(timeoutSec * 1000L)
        }

        // Trigger vibration pattern
        triggerVibration(vibrateMode)

        if (soundType == "none") {
            val stopTask = Runnable { stopAlarmPlayback() }
            autoStopRunnable = stopTask
            mainHandler.postDelayed(stopTask, timeoutSec * 1000L)
            return true
        }

        // Play audio using AssetFileDescriptor for bundled raw resources (most reliable on Android)
        var audioStarted = false
        try {
            val mp = MediaPlayer()
            val usage = if (overrideSilent) AudioAttributes.USAGE_ALARM else AudioAttributes.USAGE_NOTIFICATION
            mp.setAudioAttributes(
                AudioAttributes.Builder()
                    .setUsage(usage)
                    .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                    .build()
            )
            when (soundType) {
                "custom" -> {
                    val uri = customUri?.let { Uri.parse(it) }
                    if (uri != null) {
                        mp.setDataSource(this, uri)
                        audioStarted = true
                    }
                }
                "system" -> {
                    val uri = RingtoneManager.getDefaultUri(
                        if (loop) RingtoneManager.TYPE_ALARM else RingtoneManager.TYPE_NOTIFICATION
                    )
                    if (uri != null) {
                        mp.setDataSource(this, uri)
                        audioStarted = true
                    }
                }
                else -> {
                    val resId = resources.getIdentifier(soundId, "raw", packageName)
                    if (resId != 0) {
                        resources.openRawResourceFd(resId)?.use { afd ->
                            mp.setDataSource(afd.fileDescriptor, afd.startOffset, afd.length)
                        }
                        audioStarted = true
                    }
                }
            }
            if (audioStarted) {
                mp.isLooping = loop
                mp.setVolume(volume.toFloat(), volume.toFloat())
                mp.prepare()
                mp.start()
                mediaPlayer = mp
            } else {
                mp.release()
            }
        } catch (_: Exception) {
            audioStarted = false
        }

        // Enforce safety auto-stop timeout
        val stopTask = Runnable { stopAlarmPlayback() }
        autoStopRunnable = stopTask
        mainHandler.postDelayed(stopTask, timeoutSec * 1000L)
        return audioStarted
    }

    private fun ensureDefaultFallbackChannel() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
        val nm = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        val audioAttrs = AudioAttributes.Builder()
            .setUsage(AudioAttributes.USAGE_NOTIFICATION)
            .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
            .build()
        val ch = NotificationChannel(
            DEFAULT_FALLBACK_CHANNEL_ID,
            "General Alerts",
            NotificationManager.IMPORTANCE_HIGH
        ).apply {
            description = "Default fallback channel for FarWarn hazard alerts"
            enableVibration(true)
            vibrationPattern = longArrayOf(0, 400)
            lockscreenVisibility = android.app.Notification.VISIBILITY_PUBLIC
            setSound(RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION), audioAttrs)
        }
        try {
            nm.createNotificationChannel(ch)
        } catch (_: Exception) {}
    }

    private fun syncAndroidNotificationChannels(channels: List<Map<String, Any?>>) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
        val nm = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        ensureDefaultFallbackChannel()
        val existing = nm.notificationChannels ?: emptyList()

        for (spec in channels) {
            val tierKey = spec["tierKey"] as? String ?: continue
            val id = spec["id"] as? String ?: continue
            val name = spec["name"] as? String ?: "$tierKey Alerts"
            val desc = spec["description"] as? String ?: ""
            val importance = when (spec["importance"] as? String) {
                "low" -> NotificationManager.IMPORTANCE_LOW
                "default" -> NotificationManager.IMPORTANCE_DEFAULT
                else -> NotificationManager.IMPORTANCE_HIGH
            }
            val bypassDnd = spec["bypassDnd"] as? Boolean ?: false
            val overrideSilent = spec["overrideSilent"] as? Boolean ?: false
            val isAlarm = spec["isAlarm"] as? Boolean ?: false
            val soundType = spec["soundType"] as? String ?: "bundled"
            val soundId = spec["soundId"] as? String ?: "double_ping"
            val customUri = spec["customSoundUri"] as? String
            val vibrateMode = spec["vibrate"] as? String ?: "once"

            // Delete stale channel versions for this tier so Android applies new sound/vibrate/DND settings.
            // Never delete the permanent manifest fallback channel.
            for (old in existing) {
                if (old.id != DEFAULT_FALLBACK_CHANNEL_ID &&
                    old.id.startsWith("tier_${tierKey}_") &&
                    old.id != id
                ) {
                    try { nm.deleteNotificationChannel(old.id) } catch (_: Exception) {}
                }
            }

            val ch = NotificationChannel(id, name, importance).apply {
                description = desc
                setBypassDnd(bypassDnd)
                enableVibration(vibrateMode != "none")
                if (vibrateMode == "constant") {
                    vibrationPattern = longArrayOf(0, 600, 300, 600, 300, 600)
                } else if (vibrateMode == "once") {
                    vibrationPattern = longArrayOf(0, 400)
                }
                lockscreenVisibility = android.app.Notification.VISIBILITY_PUBLIC

                val audioAttrs = AudioAttributes.Builder()
                    .setUsage(if (overrideSilent || isAlarm) AudioAttributes.USAGE_ALARM else AudioAttributes.USAGE_NOTIFICATION)
                    .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                    .build()

                when (soundType) {
                    "none" -> setSound(null, null)
                    "custom" -> {
                        val uri = customUri?.let { Uri.parse(it) }
                        if (uri != null) setSound(uri, audioAttrs)
                    }
                    "system" -> {
                        val uri = RingtoneManager.getDefaultUri(
                            if (isAlarm) RingtoneManager.TYPE_ALARM else RingtoneManager.TYPE_NOTIFICATION
                        )
                        setSound(uri, audioAttrs)
                    }
                    else -> {
                        val resId = resources.getIdentifier(soundId, "raw", packageName)
                        if (resId != 0) {
                            setSound(Uri.parse("android.resource://$packageName/$resId"), audioAttrs)
                        }
                    }
                }
            }
            try {
                nm.createNotificationChannel(ch)
            } catch (_: Exception) {}
        }
    }

    private fun triggerVibration(mode: String) {
        val vibrator: Vibrator? = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            val vm = getSystemService(Context.VIBRATOR_MANAGER_SERVICE) as VibratorManager
            vm.defaultVibrator
        } else {
            @Suppress("DEPRECATION")
            getSystemService(Context.VIBRATOR_SERVICE) as Vibrator
        }
        if (vibrator == null || !vibrator.hasVibrator()) return
        vibrator.cancel()

        when (mode) {
            "once" -> {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    vibrator.vibrate(VibrationEffect.createOneShot(450, VibrationEffect.DEFAULT_AMPLITUDE))
                } else {
                    @Suppress("DEPRECATION")
                    vibrator.vibrate(450)
                }
            }
            "constant" -> {
                val pattern = longArrayOf(0, 600, 300, 600, 300)
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    vibrator.vibrate(VibrationEffect.createWaveform(pattern, 0))
                } else {
                    @Suppress("DEPRECATION")
                    vibrator.vibrate(pattern, 0)
                }
            }
        }
    }

    private fun stopAlarmPlayback() {
        autoStopRunnable?.let { mainHandler.removeCallbacks(it) }
        autoStopRunnable = null

        try {
            mediaPlayer?.stop()
            mediaPlayer?.release()
        } catch (_: Exception) {}
        mediaPlayer = null

        val vibrator: Vibrator? = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            val vm = getSystemService(Context.VIBRATOR_MANAGER_SERVICE) as VibratorManager
            vm.defaultVibrator
        } else {
            @Suppress("DEPRECATION")
            getSystemService(Context.VIBRATOR_SERVICE) as Vibrator
        }
        try {
            vibrator?.cancel()
        } catch (_: Exception) {}

        previousAlarmVolume?.let { prev ->
            try {
                val audioManager = getSystemService(Context.AUDIO_SERVICE) as AudioManager
                audioManager.setStreamVolume(AudioManager.STREAM_ALARM, prev, 0)
            } catch (_: SecurityException) {}
            previousAlarmVolume = null
        }

        try {
            if (wakeLock?.isHeld == true) wakeLock?.release()
        } catch (_: Exception) {}
        wakeLock = null
    }
}
