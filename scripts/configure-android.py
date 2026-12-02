"""Install Rimpo's Android resources after running Tauri android init."""
from pathlib import Path
from shutil import copy2, copytree

root = Path(__file__).resolve().parents[1] / "src-tauri"
main = root / "gen/android/app/src/main"
overlay = root / "android-overlay"
activity = main / "java/com/rimpo/workspace/MainActivity.kt"
if not activity.is_file():
    raise SystemExit("Generate the Android project with npm run tauri -- android init --ci first.")
copy2(overlay / "MainActivity.kt", activity)
for drawable in overlay.glob("*.xml"):
    copy2(drawable, main / "res/drawable")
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
    '<resources><color name="ic_launcher_background">#182C38</color></resources>\n'
)

manifest = main / "AndroidManifest.xml"
text = manifest.read_text()
internet = '<uses-permission android:name="android.permission.INTERNET" />'
notifications = '<uses-permission android:name="android.permission.POST_NOTIFICATIONS" />'
if notifications not in text:
    if internet not in text:
        raise SystemExit("Could not locate the Android manifest's Internet permission.")
    text = text.replace(internet, f"{internet}\n    {notifications}", 1)
if 'android:roundIcon=' not in text:
    text = text.replace('android:icon="@mipmap/ic_launcher"',
                        'android:icon="@mipmap/ic_launcher"\n        android:roundIcon="@mipmap/ic_launcher_round"')
manifest.write_text(text)
