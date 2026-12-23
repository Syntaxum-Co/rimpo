"""Install Rimpo's Android resources after running Tauri android init.

Every edit is idempotent and stops the build if the generated project no longer has the line
it anchors on. scripts/test_configure_android.py checks the edits against Tauri's templates.
"""
import re
from pathlib import Path
from shutil import copy2, copytree

# The splash screen and the WebView before its first paint use the petrol of the launcher icon.
SPLASH_COLOR = "#182C38"
SPLASH_THEME = "Theme.Rimpo.Starting"
SPLASH_DEPENDENCY = 'implementation("androidx.core:core-splashscreen:1.0.1")'


def with_adjust_resize(manifest_text: str) -> str:
    """Make the main activity resize for the soft keyboard, replacing any other mode."""
    mode = re.compile(r'android:windowSoftInputMode="[^"]*"')
    found = False

    def patch(match: re.Match) -> str:
        nonlocal found
        tag = match.group(0)
        if 'android:name=".MainActivity"' not in tag:
            return tag
        found = True
        if mode.search(tag):
            return mode.sub('android:windowSoftInputMode="adjustResize"', tag)
        return tag.replace("<activity", '<activity\n            android:windowSoftInputMode="adjustResize"', 1)

    patched = re.sub(r"<activity\b[^>]*>", patch, manifest_text)
    if not found:
        raise SystemExit("Could not locate the Android manifest's main activity.")
    return patched


def app_theme(manifest_text: str) -> str:
    """The application theme that Tauri generated, e.g. Theme.rimpo."""
    match = re.search(r'<application\b[^>]*android:theme="@style/([^"]+)"', manifest_text)
    if not match:
        raise SystemExit("Could not locate the Android manifest's application theme.")
    return match.group(1)


def with_splash_theme(manifest_text: str) -> str:
    """Start the main activity on the splash theme; it switches to the app theme itself."""
    theme = f'android:theme="@style/{SPLASH_THEME}"'
    found = False

    def patch(match: re.Match) -> str:
        nonlocal found
        tag = match.group(0)
        if 'android:name=".MainActivity"' not in tag:
            return tag
        found = True
        if theme in tag:
            return tag
        if "android:theme=" in tag:
            raise SystemExit("The main activity already has a theme; merge it with the splash theme.")
        return tag.replace("<activity", f"<activity\n            {theme}", 1)

    patched = re.sub(r"<activity\b[^>]*>", patch, manifest_text)
    if not found:
        raise SystemExit("Could not locate the Android manifest's main activity.")
    return patched


def splash_values(post_theme: str) -> str:
    return (
        '<resources>\n'
        f'    <style name="{SPLASH_THEME}" parent="Theme.SplashScreen">\n'
        f'        <item name="windowSplashScreenBackground">{SPLASH_COLOR}</item>\n'
        '        <item name="windowSplashScreenAnimatedIcon">@drawable/ic_launcher_rimpo</item>\n'
        f'        <item name="postSplashScreenTheme">@style/{post_theme}</item>\n'
        '    </style>\n'
        '</resources>\n'
    )


def with_release_shrinking(gradle_text: str) -> str:
    """Add the splash screen library, and resource shrinking next to Tauri's R8 minify.

    Tauri's template already minifies release builds with every *.pro file under app/, so
    proguard-rimpo.pro is picked up there. Signing is left to CI.
    """
    text = gradle_text
    if SPLASH_DEPENDENCY not in text:
        webkit = re.search(r'^([ \t]*)implementation\("androidx\.webkit:webkit:[^"]+"\)$', text, re.M)
        if not webkit:
            raise SystemExit("Could not locate the androidx.webkit dependency in app/build.gradle.kts.")
        text = text[:webkit.end()] + f"\n{webkit.group(1)}{SPLASH_DEPENDENCY}" + text[webkit.end():]

    release = re.search(r'getByName\("release"\)\s*\{(?P<body>[^{}]*(?:\{[^{}]*\}[^{}]*)*)\}', text)
    if not release:
        raise SystemExit("Could not locate the release build type in app/build.gradle.kts.")
    body = release.group("body")
    if "isMinifyEnabled = true" not in body:
        raise SystemExit("The release build type no longer enables R8 (isMinifyEnabled = true).")
    if 'include("**/*.pro")' not in body:
        raise SystemExit("The release build type no longer reads every *.pro file under app/.")
    if "isShrinkResources" not in body:
        minify = re.search(r"^([ \t]*)isMinifyEnabled = true$", body, re.M)
        if not minify:
            raise SystemExit("Could not locate isMinifyEnabled in the release build type.")
        body = body[:minify.end()] + f"\n{minify.group(1)}isShrinkResources = true" + body[minify.end():]
        text = text[:release.start("body")] + body + text[release.end("body"):]
    return text


# Notifications, calls and voice messages: the WebView asks for the camera and microphone at run
# time when a call or a recording starts, which Android grants only to permissions the manifest declares. A camera is not
# required to install the app.
PERMISSIONS = (
    '<uses-permission android:name="android.permission.POST_NOTIFICATIONS" />',
    '<uses-permission android:name="android.permission.CAMERA" />',
    '<uses-permission android:name="android.permission.RECORD_AUDIO" />',
    '<uses-permission android:name="android.permission.MODIFY_AUDIO_SETTINGS" />',
    '<uses-feature android:name="android.hardware.camera" android:required="false" />',
    # Receiving messages while the app is not on screen (SyncService.kt).
    '<uses-permission android:name="android.permission.ACCESS_NETWORK_STATE" />',
    '<uses-permission android:name="android.permission.FOREGROUND_SERVICE" />',
    '<uses-permission android:name="android.permission.FOREGROUND_SERVICE_REMOTE_MESSAGING" />',
    '<uses-permission android:name="android.permission.RECEIVE_BOOT_COMPLETED" />',
    '<uses-permission android:name="android.permission.REQUEST_IGNORE_BATTERY_OPTIMIZATIONS" />',
    '<uses-permission android:name="android.permission.WAKE_LOCK" />',
    # An incoming call over the lock (IncomingCallActivity.kt).
    '<uses-permission android:name="android.permission.USE_FULL_SCREEN_INTENT" />',
)


def with_permissions(text: str) -> str:
    """Declares PERMISSIONS after the Internet permission, each once."""
    internet = '<uses-permission android:name="android.permission.INTERNET" />'
    if internet not in text:
        raise SystemExit("Could not locate the Android manifest's Internet permission.")
    missing = [line for line in PERMISSIONS if line not in text]
    if missing:
        text = text.replace(internet, "\n    ".join([internet, *missing]), 1)
    return text


# What other apps can share with rimpo: text, links and any file (SharedContent.kt).
SHARE_FILTERS = "".join(
    f"""
            <intent-filter>
                <action android:name="android.intent.action.{action}" />
                <category android:name="android.intent.category.DEFAULT" />
                <data android:mimeType="*/*" />
            </intent-filter>"""
    for action in ("SEND", "SEND_MULTIPLE")
)

# Reply and Mark as read on a notification (NotificationActions.kt). Only rimpo can call it.
ACTION_RECEIVER = """
        <receiver
            android:name=".NotificationActionReceiver"
            android:exported="false" />"""


# Receives messages without the page (SyncService.kt). In a process of its own, because the page's
# ends when the app is swiped away; PageWakeService belongs to the page's.
BACKGROUND_SERVICES = """
        <service
            android:name=".SyncService"
            android:process=":sync"
            android:foregroundServiceType="remoteMessaging"
            android:exported="false" />
        <service
            android:name=".SyncWatchdog"
            android:process=":sync"
            android:permission="android.permission.BIND_JOB_SERVICE"
            android:exported="false" />
        <receiver
            android:name=".SyncStarter"
            android:process=":sync"
            android:exported="false">
            <intent-filter>
                <action android:name="android.intent.action.BOOT_COMPLETED" />
                <action android:name="android.intent.action.MY_PACKAGE_REPLACED" />
            </intent-filter>
        </receiver>
        <activity
            android:name=".IncomingCallActivity"
            android:process=":sync"
            android:theme="@android:style/Theme.Material.NoActionBar"
            android:screenOrientation="portrait"
            android:excludeFromRecents="true"
            android:launchMode="singleInstance"
            android:taskAffinity=""
            android:exported="false" />
        <receiver
            android:name=".DeclineReceiver"
            android:process=":sync"
            android:exported="false" />
        <receiver
            android:name=".ReminderReceiver"
            android:process=":sync"
            android:exported="false" />
        <service
            android:name=".PageWakeService"
            android:exported="false" />"""


def with_background_services(text: str) -> str:
    """Declares BACKGROUND_SERVICES at the end of the application, once."""
    if ".SyncService" in text:
        return text
    end = text.rfind("</application>")
    if end < 0:
        raise SystemExit("Could not locate the end of the Android manifest's application.")
    start = text[:end].rstrip()
    return start + BACKGROUND_SERVICES + "\n    " + text[end:]


def with_share_and_actions(text: str) -> str:
    """Lets the main activity receive shares, and declares the notification actions' receiver."""
    if "android.intent.action.SEND" not in text:
        found = False

        def patch(match: re.Match) -> str:
            nonlocal found
            tag = match.group(0)
            if 'android:name=".MainActivity"' not in tag or tag.endswith("/>"):
                return tag
            found = True
            return tag + SHARE_FILTERS

        text = re.sub(r"<activity\b[^>]*>", patch, text)
        if not found:
            raise SystemExit("Could not locate the Android manifest's main activity.")
    if ".NotificationActionReceiver" not in text:
        end = text.rfind("</activity>")
        if end < 0:
            raise SystemExit("Could not locate the end of the Android manifest's main activity.")
        end += len("</activity>")
        text = text[:end] + ACTION_RECEIVER + text[end:]
    return text


def configure(root: Path) -> None:
    android = root / "gen/android/app"
    main = android / "src/main"
    overlay = root / "android-overlay"
    activity = main / "java/com/rimpo/workspace/MainActivity.kt"
    if not activity.is_file():
        raise SystemExit("Generate the Android project with npm run tauri -- android init --ci first.")
    for source in overlay.glob("*.kt"):
        copy2(source, activity.parent)
    for drawable in overlay.glob("*.xml"):
        copy2(drawable, main / "res/drawable")
    copy2(overlay / "proguard-rimpo.pro", android / "proguard-rimpo.pro")
    copytree(root / "icons/android", main / "res", dirs_exist_ok=True)

    adaptive = main / "res/mipmap-anydpi-v26"
    for icon in ("ic_launcher", "ic_launcher_round"):
        (adaptive / f"{icon}.xml").write_text(
            '<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">\n'
            '    <background android:drawable="@color/ic_launcher_background" />\n'
            '    <foreground android:drawable="@drawable/ic_launcher_rimpo" />\n'
            '    <monochrome android:drawable="@drawable/rimpo_notification" />\n'
            '</adaptive-icon>\n'
        )
    (main / "res/values/ic_launcher_background.xml").write_text(
        f'<resources><color name="ic_launcher_background">{SPLASH_COLOR}</color></resources>\n'
    )

    manifest = main / "AndroidManifest.xml"
    text = with_permissions(manifest.read_text())
    if 'android:roundIcon=' not in text:
        text = text.replace('android:icon="@mipmap/ic_launcher"',
                            'android:icon="@mipmap/ic_launcher"\n        android:roundIcon="@mipmap/ic_launcher_round"')
    text = with_adjust_resize(text)
    (main / "res/values/rimpo_splash.xml").write_text(splash_values(app_theme(text)))
    text = with_splash_theme(text)
    text = with_share_and_actions(text)
    text = with_background_services(text)
    manifest.write_text(text)

    gradle = android / "build.gradle.kts"
    gradle.write_text(with_release_shrinking(gradle.read_text()))


if __name__ == "__main__":
    configure(Path(__file__).resolve().parents[1] / "src-tauri")
