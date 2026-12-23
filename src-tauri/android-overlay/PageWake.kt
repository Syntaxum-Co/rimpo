// SPDX-License-Identifier: AGPL-3.0-only
package com.rimpo.workspace

import android.app.Activity
import android.app.Service
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.ServiceConnection
import android.os.Binder
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.os.Messenger
import android.os.RemoteException
import android.view.View
import android.webkit.WebView

/** Lives in the page's process. While SyncService is bound to it, Android does not freeze that. */
class PageWakeService : Service() {
    override fun onBind(intent: Intent?): IBinder {
        MainActivity.current?.pageWake?.hold()
        return Binder()
    }
}

/** Lets the page work for a moment while the app is out of sight. */
class PageWake(private val activity: Activity) {
    var webView: WebView? = null
    private val main = Handler(Looper.getMainLooper())
    private var onScreen = false
    private var held = false
    private val token = Messenger(Handler(Looper.getMainLooper()) { true })

    private var bound = false
    private val connection = object : ServiceConnection {
        override fun onServiceConnected(name: ComponentName?, service: IBinder?) {
            try {
                Messenger(service).send(SyncService.message(token))
            } catch (e: RemoteException) {
                // It ended meanwhile; its next start asks for nothing from the page.
            }
        }

        override fun onServiceDisconnected(name: ComponentName?) = Unit
    }

    /** Tells the service that the page is on screen, which it is as long as this is bound. */
    fun onStart() {
        onScreen = true
        main.removeCallbacks(release)
        held = false
        attach()
    }

    fun attach() {
        if (!onScreen || bound || !BackgroundSync.wanted(activity)) return
        bound = activity.bindService(
            Intent(activity, SyncService::class.java), connection, Context.BIND_AUTO_CREATE
        )
        if (!bound) activity.unbindService(connection)
    }

    fun detach() {
        if (bound) activity.unbindService(connection)
        bound = false
    }

    fun onStop() {
        onScreen = false
        detach()
    }

    /** A page out of sight is stopped by Android's browser engine after a while; this undoes it. */
    fun hold() {
        val view = webView ?: return
        if (onScreen) return
        main.removeCallbacks(release)
        main.postDelayed(release, HOLD_MS)
        if (held) return
        held = true
        view.onResume()
        view.dispatchWindowVisibilityChanged(View.VISIBLE)
    }

    private val release = Runnable {
        val view = webView
        if (held && !onScreen && view != null) {
            view.dispatchWindowVisibilityChanged(View.GONE)
            view.onPause()
        }
        held = false
    }

    private companion object {
        const val HOLD_MS = 20_000L
    }
}
