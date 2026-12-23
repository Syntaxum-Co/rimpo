// SPDX-License-Identifier: AGPL-3.0-only
// Tests the parts of android-overlay that work without the page, without building the app:
// `gradle testDebugUnitTest` on the computer, `gradle connectedDebugAndroidTest` on a device or an
// emulator. Both need RIMPO_TEST_HOMESERVER, a homeserver that lets anyone register; the emulator
// reaches the computer's own address as 10.0.2.2.
plugins {
    id("com.android.library") version "8.11.0"
    id("org.jetbrains.kotlin.android") version "2.1.21"
}

val overlaySource = layout.buildDirectory.dir("overlay/java")
val overlayResources = layout.buildDirectory.dir("overlay/res")
val copyOverlay by tasks.registering(Sync::class) {
    // The rest needs Tauri's generated project; src/main has what these expect of it.
    from("../android-overlay") {
        include(
            "AlertWords.kt", "BackgroundStore.kt", "CallWatch.kt", "IncomingCallActivity.kt",
            "MatrixApi.kt", "MatrixListener.kt", "NotificationActions.kt", "Notifier.kt",
            "PageWake.kt", "ReminderAlarm.kt", "ReminderList.kt", "Ringing.kt",
            "SessionVault.kt", "SyncService.kt"
        )
    }
    into(overlaySource)
}
val copyResources by tasks.registering(Sync::class) {
    from("../android-overlay") { include("rimpo_notification.xml", "rimpo_call.xml", "rimpo_call_end.xml") }
    into(overlayResources.map { it.dir("drawable") })
}
val homeserver = providers.environmentVariable("RIMPO_TEST_HOMESERVER").orElse("")

android {
    namespace = "com.rimpo.workspace"
    compileSdk = 36
    defaultConfig {
        minSdk = 24
        testInstrumentationRunner = "androidx.test.runner.AndroidJUnitRunner"
        testInstrumentationRunnerArguments["homeserver"] =
            homeserver.get().replace("127.0.0.1", "10.0.2.2")
    }
    sourceSets["main"].java.srcDir(overlaySource)
    sourceSets["main"].res.srcDir(overlayResources)
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    // As the app: Android judges what runs in the background by it.
    testOptions { targetSdk = 36 }
    kotlinOptions { jvmTarget = "17" }
}

tasks.named("preBuild") { dependsOn(copyOverlay, copyResources) }

dependencies {
    implementation("androidx.core:core-ktx:1.15.0")
    testImplementation("junit:junit:4.13.2")
    // The platform's own is an empty shell outside a device.
    testImplementation("org.json:json:20240303")
    androidTestImplementation("androidx.test:runner:1.6.2")
    androidTestImplementation("androidx.test.ext:junit:1.2.1")
}
