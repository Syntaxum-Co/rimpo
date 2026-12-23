// SPDX-License-Identifier: AGPL-3.0-only
package com.rimpo.workspace

import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.widget.Toast
import androidx.core.app.NotificationCompat
import androidx.core.app.RemoteInput
import java.io.IOException
import org.json.JSONObject

const val EXTRA_ROOM = "rimpo_room"
/** The call an intent is about. */
const val EXTRA_CALL = "rimpo_call"
const val MESSAGES_CHANNEL = "messages"
const val SUMMARY_ID = 0x52494d50 // outside the range room ids hash to in practice

/** The room an intent names, if it looks like one. The page checks that it exists. */
fun roomOf(intent: Intent?): String? =
    intent?.getStringExtra(EXTRA_ROOM)?.takeIf { it.startsWith("!") && it.length <= 255 }

fun roomNotificationId(room: String): Int = room.hashCode().let {
    if (it == SUMMARY_ID || it in 1..4) it + 4 else it
}

fun openRoomIntent(context: Context, room: String?, requestCode: Int, draft: String? = null): PendingIntent {
    val openApp = Intent(context, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP)
    if (room != null) openApp.putExtra(EXTRA_ROOM, room)
    // Its own action, so the room's ordinary intent never replaces the text it carries.
    if (draft != null) {
        openApp.setAction("com.rimpo.workspace.DRAFT").putExtra(SharedContent.EXTRA_DRAFT, draft)
    }
    return PendingIntent.getActivity(
        context, requestCode, openApp, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
    )
}

private fun Intent.about(call: IncomingCall) = putExtra(EXTRA_ROOM, call.room)
    .putExtra(EXTRA_CALL, call.event)
    // Tells one call's intents from another's; extras do not count for that.
    .setData(Uri.fromParts("rimpo", call.event, null))

/** Opens the app to answer. It names the call only: the rest is in BackgroundStore, out of reach. */
fun answerIntent(context: Context, call: IncomingCall): Intent =
    Intent(context, MainActivity::class.java).setAction(ACTION_ANSWER).about(call)
        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)

fun declineIntent(context: Context, call: IncomingCall): Intent =
    Intent(context, DeclineReceiver::class.java).about(call)

const val ACTION_ANSWER = "com.rimpo.workspace.ANSWER"

/**
 * "Reply" and "Mark as read" on a room's notification. The page does the work, so a message is
 * encrypted and sent the way it is from the composer.
 *
 * A notification can outlive the page. Then the room is marked as read from here, but a reply is
 * not sent: it is kept in a notification, and opening that puts the text in the room's composer.
 */
class NotificationActionReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        val room = roomOf(intent) ?: return
        val reply = intent.action == ACTION_REPLY
        val text = RemoteInput.getResultsFromIntent(intent)?.getCharSequence(KEY_TEXT)
            ?.toString()?.trim()?.take(20_000)
        if (reply && text.isNullOrBlank()) return
        // Held until the page answers, so Android does not freeze the app before the text is sent.
        val held = goAsync()
        val taken = MainActivity.current?.runNotificationAction(room, text.takeIf { reply }) {
            held.finish()
        } ?: false
        if (taken) return
        val failed = intent.getStringExtra(EXTRA_FAILED).orEmpty()
        if (reply) {
            keepReply(context, room, intent.getStringExtra(EXTRA_TITLE), failed, text.orEmpty())
            held.finish()
            return
        }
        val app = context.applicationContext
        Thread {
            val done = markAsRead(app, room)
            Handler(Looper.getMainLooper()).post {
                if (!done) Toast.makeText(app, failed, Toast.LENGTH_LONG).show()
                held.finish()
            }
        }.start()
    }

    private fun markAsRead(context: Context, room: String): Boolean {
        val notifier = Notifier(context)
        val event = notifier.lastEvent(room) ?: return false
        val session = SyncService.session(context) ?: return false
        val hidden = BackgroundStore(context.noBackupFilesDir).config().optBoolean("privateReceipts")
        val type = if (hidden) "m.read.private" else "m.read"
        return try {
            MatrixApi(session).post(
                "/_matrix/client/v3/rooms/${MatrixApi.segment(room)}/receipt/$type/" +
                    MatrixApi.segment(event),
                JSONObject()
            )
            notifier.clear(room)
            true
        } catch (e: IOException) {
            false
        }
    }

    private fun keepReply(context: Context, room: String, title: String?, failed: String, text: String) {
        // Apart from the room's notification, which the next message would write over.
        val id = System.currentTimeMillis().toInt()
        val notification = NotificationCompat.Builder(context, MESSAGES_CHANNEL)
            .setSmallIcon(R.drawable.rimpo_notification)
            .setContentTitle(title ?: "Rimpo")
            .setContentText(failed)
            .setVisibility(NotificationCompat.VISIBILITY_PRIVATE)
            .setSilent(true)
            .setContentIntent(openRoomIntent(context, room, id, text))
            .setAutoCancel(true)
            .build()
        val manager = context.getSystemService(NotificationManager::class.java)
        manager.cancel(roomNotificationId(room))
        manager.notify("draft", id, notification)
    }

    companion object {
        private const val ACTION_REPLY = "com.rimpo.workspace.REPLY"
        private const val ACTION_READ = "com.rimpo.workspace.READ"
        private const val KEY_TEXT = "text"
        private const val EXTRA_TITLE = "title"
        private const val EXTRA_FAILED = "failed"

        private fun intent(
            context: Context, action: String, room: String, title: String, failed: String
        ): PendingIntent {
            val intent = Intent(context, NotificationActionReceiver::class.java)
                .setAction(action)
                // Tells one room's actions from another's; extras do not count for that.
                .setData(Uri.fromParts("rimpo", room, null))
                .putExtra(EXTRA_ROOM, room)
                .putExtra(EXTRA_TITLE, title)
                .putExtra(EXTRA_FAILED, failed)
            // Android writes the typed text into the reply's intent, so that one must be mutable.
            val mutability = when {
                action != ACTION_REPLY -> PendingIntent.FLAG_IMMUTABLE
                Build.VERSION.SDK_INT >= 31 -> PendingIntent.FLAG_MUTABLE
                else -> 0
            }
            return PendingIntent.getBroadcast(
                context, 0, intent, mutability or PendingIntent.FLAG_UPDATE_CURRENT
            )
        }

        /** Adds the actions. A locked phone asks for the unlock first (Android 12 and later). */
        fun addTo(
            builder: NotificationCompat.Builder, context: Context,
            room: String, title: String, words: AlertWords, canReply: Boolean
        ) {
            if (canReply) {
                builder.addAction(
                    NotificationCompat.Action.Builder(
                        R.drawable.rimpo_notification, words.reply,
                        intent(context, ACTION_REPLY, room, title, words.replyFailed)
                    )
                        .addRemoteInput(RemoteInput.Builder(KEY_TEXT).setLabel(words.reply).build())
                        .setAllowGeneratedReplies(false)
                        .setSemanticAction(NotificationCompat.Action.SEMANTIC_ACTION_REPLY)
                        .setShowsUserInterface(false)
                        .setAuthenticationRequired(true)
                        .build()
                )
            }
            builder.addAction(
                NotificationCompat.Action.Builder(
                    R.drawable.rimpo_notification, words.read,
                    intent(context, ACTION_READ, room, title, words.readFailed)
                )
                    .setSemanticAction(NotificationCompat.Action.SEMANTIC_ACTION_MARK_AS_READ)
                    .setShowsUserInterface(false)
                    .setAuthenticationRequired(true)
                    .build()
            )
        }
    }
}
