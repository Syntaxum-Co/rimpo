// SPDX-License-Identifier: AGPL-3.0-only
package com.rimpo.workspace

import android.Manifest
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Color
import android.os.Build
import android.os.Bundle
import android.view.HapticFeedbackConstants
import android.webkit.WebView
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import androidx.core.app.NotificationCompat
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.webkit.JavaScriptReplyProxy
import androidx.webkit.WebViewCompat
import androidx.webkit.WebViewFeature
import org.json.JSONException
import org.json.JSONObject

class MainActivity : TauriActivity() {
    private val origin = "https://tauri.localhost"
    private val channelId = "matrix_messages"
    private val navColorPattern = Regex("^#[0-9A-Fa-f]{6}$")
    private var permissionReply: JavaScriptReplyProxy? = null
    private var insetsScript: String? = null
    private val notificationPermission = registerForActivityResult(
        ActivityResultContracts.RequestPermission()
    ) {
        getPreferences(MODE_PRIVATE).edit().putBoolean("notification_permission_requested", true).apply()
        permissionReply?.postMessage(permissionState())
        permissionReply = null
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        enableEdgeToEdge()
        super.onCreate(savedInstanceState)
        // The phone top bar is petrol in both themes, so status bar icons stay light.
        WindowCompat.getInsetsController(window, window.decorView).isAppearanceLightStatusBars = false
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            getSystemService(NotificationManager::class.java).createNotificationChannel(
                NotificationChannel(channelId, "Matrix activity", NotificationManager.IMPORTANCE_LOW)
            )
        }
    }

    override fun onWebViewCreate(webView: WebView) {
        super.onWebViewCreate(webView)
        webView.settings.setSupportZoom(false)
        webView.settings.builtInZoomControls = false
        webView.settings.displayZoomControls = false
        ViewCompat.setOnApplyWindowInsetsListener(webView) { view, insets ->
            publishInsets(webView, insets)
            ViewCompat.onApplyWindowInsets(view, insets)
        }
        if (!WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)) return

        // Expose the bridge only to the bundled main document. No remote frame can call it.
        WebViewCompat.addWebMessageListener(webView, "rimpoAndroidNotifications", setOf(origin)) {
            _, message, source, mainFrame, reply ->
            if (mainFrame && source.toString().trimEnd('/') == origin) {
                when (message.data) {
                    "state" -> reply.postMessage(permissionState())
                    "request" -> requestNotificationPermission(reply)
                    "message", "invite" -> {
                        val kind = message.data
                        if (permissionState() == "granted") showMatrixNotification(kind == "invite")
                    }
                    else -> Unit
                }
            }
        }

        WebViewCompat.addWebMessageListener(webView, "rimpoAndroidUi", setOf(origin)) {
            _, message, source, mainFrame, _ ->
            if (mainFrame && source.toString().trimEnd('/') == origin) {
                handleUiMessage(webView, message.data)
            }
        }
    }

    private fun handleUiMessage(webView: WebView, data: String?) {
        val json = try {
            JSONObject(data ?: return)
        } catch (e: JSONException) {
            return
        }
        when (json.optString("type")) {
            "bars" -> {
                val navColor = json.optString("navColor")
                if (!navColorPattern.matches(navColor)) return
                applySystemBars(Color.parseColor(navColor), json.optBoolean("navLightIcons"))
                // The page sends its bars once it has loaded; give it the current insets too.
                insetsScript?.let { webView.evaluateJavascript(it, null) }
            }
            "haptic" -> when (json.optString("kind")) {
                "tick" -> performHaptic(webView, HapticFeedbackConstants.CLOCK_TICK)
                "confirm" -> performHaptic(
                    webView,
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                        HapticFeedbackConstants.CONFIRM
                    } else {
                        HapticFeedbackConstants.VIRTUAL_KEY
                    }
                )
                else -> Unit
            }
            else -> Unit
        }
    }

    private fun applySystemBars(navColor: Int, navLightIcons: Boolean) {
        val controller = WindowCompat.getInsetsController(window, window.decorView)
        controller.isAppearanceLightStatusBars = false
        // Android's "light appearance" means dark icons, so light icons need it off.
        controller.isAppearanceLightNavigationBars = !navLightIcons
        // From API 35 the navigation bar is always transparent and the page paints behind it.
        if (Build.VERSION.SDK_INT < 35) applyNavigationBarColor(navColor)
    }

    @Suppress("DEPRECATION")
    private fun applyNavigationBarColor(color: Int) {
        window.navigationBarColor = color
    }

    private fun performHaptic(webView: WebView, feedback: Int) {
        if (!webView.performHapticFeedback(feedback)) {
            webView.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY)
        }
    }

    private fun publishInsets(webView: WebView, insets: WindowInsetsCompat) {
        val density = resources.displayMetrics.density
        val bars = insets.getInsets(WindowInsetsCompat.Type.systemBars())
        val ime = insets.getInsets(WindowInsetsCompat.Type.ime())
        // Float.toString is locale independent, so decimals always use a dot.
        val script = "(function(s){" +
            "s.setProperty('--rimpo-inset-top','${bars.top / density}px');" +
            "s.setProperty('--rimpo-inset-bottom','${bars.bottom / density}px');" +
            "s.setProperty('--rimpo-inset-ime','${ime.bottom / density}px');" +
            "})(document.documentElement.style)"
        insetsScript = script
        webView.evaluateJavascript(script, null)
    }

    private fun permissionState(): String {
        val manager = getSystemService(NotificationManager::class.java)
        if (Build.VERSION.SDK_INT >= 33 &&
            checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED
        ) {
            val asked = getPreferences(MODE_PRIVATE).getBoolean("notification_permission_requested", false)
            return if (!asked || shouldShowRequestPermissionRationale(Manifest.permission.POST_NOTIFICATIONS)) {
                "prompt"
            } else {
                "denied"
            }
        }
        val mutedChannel = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O &&
            manager.getNotificationChannel(channelId)?.importance == NotificationManager.IMPORTANCE_NONE
        return if (manager.areNotificationsEnabled() && !mutedChannel) "granted" else "denied"
    }

    private fun requestNotificationPermission(reply: JavaScriptReplyProxy) {
        if (Build.VERSION.SDK_INT < 33 || permissionState() != "prompt" || permissionReply != null) {
            reply.postMessage(permissionState())
            return
        }
        permissionReply = reply
        notificationPermission.launch(Manifest.permission.POST_NOTIFICATIONS)
    }

    private fun showMatrixNotification(invite: Boolean) {
        val openApp = Intent(this, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP)
        val pending = PendingIntent.getActivity(this, 0, openApp, PendingIntent.FLAG_IMMUTABLE)
        val notification = NotificationCompat.Builder(this, channelId)
            .setSmallIcon(R.drawable.rimpo_notification)
            .setContentTitle("Rimpo")
            .setContentText(if (invite) "New Matrix invitation" else "New Matrix activity")
            .setVisibility(NotificationCompat.VISIBILITY_PRIVATE)
            .setContentIntent(pending)
            .setAutoCancel(true)
            .setSilent(true)
            .build()
        getSystemService(NotificationManager::class.java).notify(if (invite) 2 else 1, notification)
    }
}
