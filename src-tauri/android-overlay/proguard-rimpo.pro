# R8 rules for rimpo's release builds. Tauri's template adds every *.pro file under app/, next
# to its own proguard-tauri.pro and wry's generated rules. Rust reaches Tauri, wry and the
# generated classes through JNI and reflection, which R8 cannot see, so these rules keep them
# whole. A larger APK is better than a crash at startup.

# Tauri's Android runtime and plugins (JNI, annotations, reflection on commands and args).
-keep class app.tauri.** { *; }
-keep interface app.tauri.** { *; }
-keep @app.tauri.annotation.TauriPlugin class * { *; }
-keep @app.tauri.annotation.InvokeArg class * { *; }

# The app package: MainActivity, and wry's generated WryActivity, RustWebView, Ipc, clients
# and the Rust plugin entry points, which Rust looks up by name.
-keep class com.rimpo.workspace.** { *; }

# Members the WebView calls from JavaScript.
-keepclassmembers class * {
    @android.webkit.JavascriptInterface <methods>;
}

# Native methods keep their names, whatever class declares them.
-keepclasseswithmembernames,includedescriptorclasses class * {
    native <methods>;
}

# androidx.webkit: MainActivity's web message listeners and the WebView feature checks.
-keep class androidx.webkit.** { *; }
-keep interface androidx.webkit.** { *; }
-dontwarn androidx.webkit.**

# The splash screen library and the activity result API MainActivity uses.
-keep class androidx.core.splashscreen.** { *; }

# Kotlin metadata, annotations and generic signatures that reflection and JSON mapping read.
-keep class kotlin.Metadata { *; }
-keepattributes *Annotation*,Signature,InnerClasses,EnclosingMethod,RuntimeVisibleAnnotations,RuntimeVisibleParameterAnnotations

# Tauri serializes command arguments with Jackson.
-keep class com.fasterxml.jackson.** { *; }
-dontwarn com.fasterxml.jackson.**

# Readable stack traces from testers' devices.
-keepattributes SourceFile,LineNumberTable
