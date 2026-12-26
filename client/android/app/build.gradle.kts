plugins {
    id("com.android.application")
    id("com.google.gms.google-services")
    // The Flutter Gradle Plugin must be applied after the Android and Kotlin Gradle plugins.
    id("dev.flutter.flutter-gradle-plugin")
}

android {
    namespace = "com.regionalerts.missioncontrol"
    compileSdk = flutter.compileSdkVersion
    ndkVersion = flutter.ndkVersion

    compileOptions {
        isCoreLibraryDesugaringEnabled = true
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    defaultConfig {
        // TODO: Specify your own unique Application ID (https://developer.android.com/studio/build/application-id.html).
        applicationId = "com.regionalerts.missioncontrol"
        // You can update the following values to match your application needs.
        // For more information, see: https://flutter.dev/to/review-gradle-config.
        minSdk = flutter.minSdkVersion
        targetSdk = flutter.targetSdkVersion
        // Uses the version code from pubspec.yaml. When using split APKs, 1000 * ABI_VERSION
        // is added automatically by Flutter. (https://developer.android.com/studio/build/configure-apk-splits#configure-APK-versions)
        // You can force using the value of versionCode by specifying the `-P force-version-code-ignoring-abi=true`
        // flag during build.
        versionCode = flutter.versionCode
        versionName = flutter.versionName
        val appLinkHost = (project.findProperty("APP_LINK_HOST") as String?)?.takeIf { it.isNotBlank() }
            ?: System.getenv("APP_LINK_HOST")?.takeIf { it.isNotBlank() }
            ?: "alerts.example.org"
        manifestPlaceholders["appLinkHost"] = appLinkHost
    }

    val releaseKeystoreFile = rootProject.file("release.keystore")
    val releaseStorePassword = System.getenv("ANDROID_KEYSTORE_PASSWORD")?.takeIf { it.isNotBlank() }
    val releaseKeyAlias = System.getenv("ANDROID_KEY_ALIAS")?.takeIf { it.isNotBlank() }
    val releaseKeyPassword = System.getenv("ANDROID_KEY_PASSWORD")?.takeIf { it.isNotBlank() }

    val hasCompleteReleaseSigning =
        releaseKeystoreFile.isFile &&
            releaseKeystoreFile.length() > 0L &&
            releaseStorePassword != null &&
            releaseKeyAlias != null &&
            releaseKeyPassword != null

    fun validateReleaseSigningOrThrow() {
        val missing = mutableListOf<String>()
        if (!releaseKeystoreFile.isFile || releaseKeystoreFile.length() == 0L) {
            missing.add("keystore file (${releaseKeystoreFile.path})")
        }
        if (releaseStorePassword == null) missing.add("ANDROID_KEYSTORE_PASSWORD")
        if (releaseKeyAlias == null) missing.add("ANDROID_KEY_ALIAS")
        if (releaseKeyPassword == null) missing.add("ANDROID_KEY_PASSWORD")
        if (missing.isNotEmpty()) {
            throw org.gradle.api.GradleException(
                "Android release signing is not configured. Missing: ${missing.joinToString(", ")}. " +
                    "Release builds must be signed with the release keystore and cannot fall back to debug signing."
            )
        }
    }

    val isReleaseTaskRequested = gradle.startParameter.taskNames.any { taskName ->
        val simpleName = taskName.substringAfterLast(':')
        simpleName.contains("release", ignoreCase = true) &&
            !simpleName.startsWith("test", ignoreCase = true) &&
            !simpleName.startsWith("lint", ignoreCase = true)
    }

    if (isReleaseTaskRequested) {
        validateReleaseSigningOrThrow()
    }

    gradle.taskGraph.whenReady {
        val hasReleasePackagingTask = allTasks.any { task ->
            task.project == project &&
                (task.name == "assembleRelease" ||
                    task.name == "bundleRelease" ||
                    task.name == "packageRelease" ||
                    task.name == "signReleaseBundle")
        }
        if (hasReleasePackagingTask) {
            validateReleaseSigningOrThrow()
        }
    }

    signingConfigs {
        if (hasCompleteReleaseSigning) {
            create("release") {
                storeFile = releaseKeystoreFile
                storePassword = releaseStorePassword
                keyAlias = releaseKeyAlias
                keyPassword = releaseKeyPassword
            }
        }
    }

    buildTypes {
        release {
            if (hasCompleteReleaseSigning) {
                signingConfig = signingConfigs.getByName("release")
            }
        }
    }
}

kotlin {
    compilerOptions {
        jvmTarget = org.jetbrains.kotlin.gradle.dsl.JvmTarget.JVM_17
    }
}

flutter {
    source = "../.."
}

dependencies {
    coreLibraryDesugaring("com.android.tools:desugar_jdk_libs:2.1.4")
}
