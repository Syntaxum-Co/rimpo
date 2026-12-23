set -x
python3 tests/native/server.py &
adb reverse tcp:8008 tcp:8008
adb install -g "$(find src-tauri/gen/android/app/build/outputs -name '*.apk' | head -1)"
adb shell am start -n com.rimpo.workspace/.MainActivity
python3 tests/native/photos.py android 1,2,8,35,60
adb shell input tap 540 2230
sleep 3
adb shell input text "Combinado"
adb shell input keyevent 66
python3 tests/native/photos.py android-teclado 2
adb shell input keyevent 4
sleep 1
adb shell input swipe 500 1400 500 1400 900
python3 tests/native/photos.py android-menu 1.5
adb shell input keyevent 4
adb shell input keyevent 4
python3 tests/native/photos.py android-lista 2
adb logcat -d | grep -iE "rimpo|chromium" | tail -30
