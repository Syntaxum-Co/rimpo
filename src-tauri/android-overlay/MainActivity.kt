// SPDX-License-Identifier: AGPL-3.0-only
package com.rimpo.workspace

import android.Manifest
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import android.os.Bundle
import android.webkit.WebView
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import androidx.core.app.NotificationCompat
import androidx.webkit.JavaScriptReplyProxy
import androidx.webkit.WebViewCompat
import androidx.webkit.WebViewFeature

class MainActivity : TauriActivity() {
    private val origin = "https://tauri.localhost"
    private val channelId = "matrix_messages"
    private var permissionReply: JavaScriptReplyProxy? = null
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
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            getSystemService(NotificationManager::class.java).createNotificationChannel(
                NotificationChannel(channelId, "Matrix activity", NotificationManager.IMPORTANCE_LOW)
            )
        }
    }

    override fun onWebViewCreate(webView: WebView) {
        super.onWebViewCreate(webView)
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
