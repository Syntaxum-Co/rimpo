"""Checks scripts/configure-android.py against the files Tauri's `android init` generates.

Run with `python3 -m unittest discover -s scripts -p 'test_*.py'`. The fixtures below are
Tauri CLI 2.11's templates (app/build.gradle.kts and AndroidManifest.xml), rendered for rimpo.
"""
import importlib.util
import shutil
import tempfile
import unittest
import xml.dom.minidom
from pathlib import Path

SCRIPTS = Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location("configure_android", SCRIPTS / "configure-android.py")
configure_android = importlib.util.module_from_spec(spec)
spec.loader.exec_module(configure_android)

GRADLE = """import java.util.Properties

plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
    id("rust")
}

android {
    compileSdk = 36
    namespace = "com.rimpo.workspace"
    defaultConfig {
        manifestPlaceholders["usesCleartextTraffic"] = "false"
        applicationId = "com.rimpo.workspace"
        minSdk = 24
        targetSdk = 36
    }
    buildTypes {
        getByName("debug") {
            manifestPlaceholders["usesCleartextTraffic"] = "true"
            isDebuggable = true
            isJniDebuggable = true
            isMinifyEnabled = false
            packaging {
                jniLibs.keepDebugSymbols.add("*/arm64-v8a/*.so")
            }
        }
        getByName("release") {
            isMinifyEnabled = true
            proguardFiles(
                *fileTree(".") { include("**/*.pro") }
                    .plus(getDefaultProguardFile("proguard-android-optimize.txt"))
                    .toList().toTypedArray()
            )
        }
    }
}

dependencies {
    implementation("androidx.webkit:webkit:1.14.0")
    implementation("androidx.appcompat:appcompat:1.7.1")
}

apply(from = "tauri.build.gradle.kts")
"""

MANIFEST = """<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android">
    <uses-permission android:name="android.permission.INTERNET" />
    <application
        android:icon="@mipmap/ic_launcher"
        android:label="@string/app_name"
        android:theme="@style/Theme.rimpo"
        android:usesCleartextTraffic="${usesCleartextTraffic}">
        <activity
            android:configChanges="orientation|keyboardHidden|keyboard|screenSize|locale|smallestScreenSize|screenLayout|uiMode"
            android:launchMode="singleTask"
            android:label="@string/main_activity_title"
            android:name=".MainActivity"
            android:exported="true">
        </activity>
    </application>
</manifest>
"""


class ReleaseShrinking(unittest.TestCase):
    def test_adds_resource_shrinking_and_the_splash_library_once(self):
        once = configure_android.with_release_shrinking(GRADLE)
        self.assertIn("isMinifyEnabled = true\n            isShrinkResources = true", once)
        self.assertEqual(once.count("isShrinkResources = true"), 1)
        self.assertIn(
            'implementation("androidx.webkit:webkit:1.14.0")\n'
            '    implementation("androidx.core:core-splashscreen:1.0.1")', once)
        # The debug build type is left alone.
        self.assertIn("isMinifyEnabled = false\n            packaging", once)
        self.assertEqual(configure_android.with_release_shrinking(once), once)

    def test_fails_loudly_without_its_anchors(self):
        for broken in (
            GRADLE.replace('implementation("androidx.webkit:webkit:1.14.0")', ""),
            GRADLE.replace('getByName("release")', 'getByName("other")'),
            GRADLE.replace("isMinifyEnabled = true", "isMinifyEnabled = false"),
            GRADLE.replace('include("**/*.pro")', 'include("rules.pro")'),
        ):
            with self.assertRaises(SystemExit):
                configure_android.with_release_shrinking(broken)


class SplashTheme(unittest.TestCase):
    def test_starts_the_main_activity_on_the_splash_theme_once(self):
        once = configure_android.with_splash_theme(MANIFEST)
        self.assertIn('<activity\n            android:theme="@style/Theme.Rimpo.Starting"', once)
        self.assertEqual(configure_android.with_splash_theme(once), once)
        # The application keeps the app theme, which the splash hands over to.
        self.assertEqual(configure_android.app_theme(once), "Theme.rimpo")
        values = configure_android.splash_values("Theme.rimpo")
        self.assertIn('<style name="Theme.Rimpo.Starting" parent="Theme.SplashScreen">', values)
        self.assertIn('<item name="postSplashScreenTheme">@style/Theme.rimpo</item>', values)

    def test_fails_loudly_without_its_anchors(self):
        with self.assertRaises(SystemExit):
            configure_android.app_theme(MANIFEST.replace('android:theme="@style/Theme.rimpo"', ""))
        with self.assertRaises(SystemExit):
            configure_android.with_splash_theme(MANIFEST.replace(".MainActivity", ".Other"))


class Permissions(unittest.TestCase):
    def test_declares_notifications_and_call_permissions_once(self):
        text = configure_android.with_permissions(MANIFEST)
        self.assertEqual(configure_android.with_permissions(text), text)
        for name in ("POST_NOTIFICATIONS", "CAMERA", "RECORD_AUDIO", "MODIFY_AUDIO_SETTINGS"):
            self.assertEqual(text.count(f'android.permission.{name}"'), 1, name)
        self.assertIn('android:name="android.hardware.camera" android:required="false"', text)

    def test_fails_loudly_without_its_anchor(self):
        with self.assertRaises(SystemExit):
            configure_android.with_permissions(MANIFEST.replace("INTERNET", "OTHER"))


class ShareAndActions(unittest.TestCase):
    def test_receives_shares_and_declares_the_receiver_once(self):
        text = configure_android.with_share_and_actions(MANIFEST)
        self.assertEqual(configure_android.with_share_and_actions(text), text)
        activity = text[text.index("<activity"):text.index("</activity>")]
        for action in ('action.SEND"', 'action.SEND_MULTIPLE"'):
            self.assertEqual(activity.count(action), 1, action)
        self.assertNotIn("<receiver", activity)
        receiver = text[text.index("<receiver"):]
        self.assertIn('android:exported="false"', receiver)
        # The manifest is still well-formed XML.
        xml.dom.minidom.parseString(text)

    def test_fails_loudly_without_its_anchor(self):
        with self.assertRaises(SystemExit):
            configure_android.with_share_and_actions(MANIFEST.replace(".MainActivity", ".Other"))


class BackgroundServices(unittest.TestCase):
    def test_declares_them_once_out_of_reach_of_other_apps(self):
        text = configure_android.with_background_services(configure_android.with_permissions(MANIFEST))
        self.assertEqual(configure_android.with_background_services(text), text)
        application = xml.dom.minidom.parseString(text).getElementsByTagName("application")[0]
        found = {
            node.getAttribute("android:name"): node
            for tag in ("service", "receiver", "activity") for node in application.getElementsByTagName(tag)
        }
        found.pop(".MainActivity")
        self.assertEqual(
            set(found),
            {
                ".SyncService", ".SyncWatchdog", ".SyncStarter", ".ReminderReceiver",
                ".PageWakeService", ".IncomingCallActivity", ".DeclineReceiver",
            },
        )
        for name, node in found.items():
            self.assertEqual(node.getAttribute("android:exported"), "false", name)
            # The page's process ends with the app; only what wakes the page belongs there.
            process = "" if name == ".PageWakeService" else ":sync"
            self.assertEqual(node.getAttribute("android:process"), process, name)
        self.assertIn("FOREGROUND_SERVICE_REMOTE_MESSAGING", text)

    def test_the_emulator_tests_use_the_same_declarations(self):
        manifest = SCRIPTS.parent / "src-tauri/android-tests/src/main/AndroidManifest.xml"
        self.assertIn(configure_android.BACKGROUND_SERVICES, manifest.read_text())

    def test_fails_loudly_without_its_anchor(self):
        with self.assertRaises(SystemExit):
            configure_android.with_background_services("<manifest/>")


class DryRun(unittest.TestCase):
    def test_configures_a_generated_project_twice(self):
        source = SCRIPTS.parent / "src-tauri"
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            shutil.copytree(source / "android-overlay", root / "android-overlay")
            shutil.copytree(source / "icons", root / "icons")
            app = root / "gen/android/app"
            main = app / "src/main"
            for folder in ("java/com/rimpo/workspace", "res/drawable", "res/values",
                           "res/mipmap-anydpi-v26"):
                (main / folder).mkdir(parents=True, exist_ok=True)
            (main / "java/com/rimpo/workspace/MainActivity.kt").write_text("template")
            (main / "AndroidManifest.xml").write_text(MANIFEST)
            (app / "build.gradle.kts").write_text(GRADLE)

            configure_android.configure(root)
            first = {path: path.read_bytes() for path in root.rglob("*") if path.is_file()}
            configure_android.configure(root)
            second = {path: path.read_bytes() for path in root.rglob("*") if path.is_file()}

            self.assertEqual(first, second)
            self.assertTrue((app / "proguard-rimpo.pro").is_file())
            self.assertTrue((main / "res/values/rimpo_splash.xml").is_file())
            # src-tauri/src/session/android.rs loads this class by name.
            self.assertIn("class SecureSessionPlugin(",
                          (main / "java/com/rimpo/workspace/SecureSessionPlugin.kt").read_text())
            for source in ("FileExport", "SharedContent", "RoomShortcuts", "NotificationActions"):
                self.assertTrue((main / f"java/com/rimpo/workspace/{source}.kt").is_file(), source)
            self.assertIn("installSplashScreen",
                          (main / "java/com/rimpo/workspace/MainActivity.kt").read_text())
            self.assertIn('android:windowSoftInputMode="adjustResize"',
                          (main / "AndroidManifest.xml").read_text())


if __name__ == "__main__":
    unittest.main()
