// SPDX-License-Identifier: AGPL-3.0-only
// Tests android-overlay/SessionVault.kt against the Keystore of a device or an emulator, without
// building the app. Run it with `gradle connectedDebugAndroidTest`.
plugins {
    id("com.android.library") version "8.11.0"
    id("org.jetbrains.kotlin.android") version "2.1.21"
}

val vaultSource = layout.buildDirectory.dir("vault")
val copyVault by tasks.registering(Sync::class) {
    from("../android-overlay") { include("SessionVault.kt") }
    into(vaultSource)
}

android {
    namespace = "com.rimpo.workspace.tests"
    compileSdk = 36
    defaultConfig {
        minSdk = 24
        testInstrumentationRunner = "androidx.test.runner.AndroidJUnitRunner"
    }
    sourceSets["main"].java.srcDir(vaultSource)
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions { jvmTarget = "17" }
}

tasks.named("preBuild") { dependsOn(copyVault) }

dependencies {
    androidTestImplementation("androidx.test:runner:1.6.2")
    androidTestImplementation("androidx.test.ext:junit:1.2.1")
}
