// SPDX-License-Identifier: AGPL-3.0-only
package com.rimpo.workspace

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.os.Handler
import android.os.Looper
import android.util.Log
import java.io.IOException
import java.util.UUID
import org.json.JSONObject

/** The call this phone rings for. Lives in the service's process, without the page. */
object Ringing {
    private val main = Handler(Looper.getMainLooper())

    @Volatile
    var call: IncomingCall? = null
        private set

    /** The screen over the lock, if Android opened it. */
    var screen: IncomingCallActivity? = null

    fun start(context: Context, incoming: IncomingCall) {
        val notifier = Notifier(context)
        // Also after this process was ended and started again in the middle of a call.
        val store = BackgroundStore(context.noBackupFilesDir)
        if (!notifier.allowed() || !store.claim("ring ${incoming.event}")) return
        if (call != null) return missed(context, incoming)
        call = incoming
        store.saveCall(incoming.toJson())
        notifier.ring(incoming)
        main.postDelayed(
            { end(context, incoming.event, missed = true) },
            maxOf(0, incoming.until - System.currentTimeMillis())
        )
    }

    /** Null ends whichever rings. */
    fun end(context: Context, event: String?, missed: Boolean) {
        val ended = stop(context, event) ?: return
        BackgroundStore(context.noBackupFilesDir).clearCall()
        if (missed) missed(context, ended)
    }

    /** The app is on screen, and its page goes on with the call. */
    fun handOver(context: Context) = stop(context, null)

    private fun stop(context: Context, event: String?): IncomingCall? = synchronized(this) {
        val ended = call?.takeIf { event == null || it.event == event } ?: return null
        call = null
        Notifier(context).stopRinging()
        main.post { screen?.finish() }
        ended
    }

    /** The page has seen to it: neither process rings for it again or calls it missed. */
    fun done(context: Context, event: String) {
        val store = BackgroundStore(context.noBackupFilesDir)
        store.claim("ring $event")
        store.claim(event)
    }

    fun missed(context: Context, call: IncomingCall) =
        note(context, call, BackgroundStore(context.noBackupFilesDir).words().missedCall)

    /** A line in the conversation's notification, once for each call. */
    fun note(context: Context, call: IncomingCall, text: String) = Notifier(context).show(
        RoomAlert(
            call.room, call.title.ifEmpty { call.name }, call.direct,
            listOf(AlertLine(call.event, call.name, text, System.currentTimeMillis())), false
        ),
        fromPage = false
    )
}

/** "Decline", on the notification or over the lock: the caller hears it at once. */
class DeclineReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        val room = roomOf(intent) ?: return
        val event = intent.getStringExtra(EXTRA_CALL)?.takeIf { it.startsWith("$") } ?: return
        Ringing.end(context, event, missed = false)
        // After a restart of this process nothing rings by its own account, but the notification may.
        Notifier(context).stopRinging()
        val pending = goAsync()
        val app = context.applicationContext
        Thread {
            try {
                decline(app, room, event)
            } finally {
                pending.finish()
            }
        }.start()
    }

    /**
     * Says no more than which call it answers, which the server can see in an encrypted room as
     * well, so it can go without the page and its keys.
     */
    private fun decline(context: Context, room: String, event: String) {
        val session = SyncService.session(context) ?: return
        val content = JSONObject().put(
            "m.relates_to", JSONObject().put("rel_type", "m.reference").put("event_id", event)
        )
        try {
            MatrixApi(session, TIMEOUT_MS).put(
                "/_matrix/client/v3/rooms/${MatrixApi.segment(room)}/send/${CallWatch.DECLINE}/" +
                    UUID.randomUUID(),
                content
            )
        } catch (e: IOException) {
            // It stops ringing here anyway; the caller waits until the call runs out.
            Log.i("rimpo", "Decline not sent: ${e.javaClass.simpleName}")
        }
    }

    private companion object {
        const val TIMEOUT_MS = 8_000
    }
}
