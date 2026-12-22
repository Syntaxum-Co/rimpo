// SPDX-License-Identifier: AGPL-3.0-only
package com.rimpo.workspace

import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.widget.Toast
import androidx.core.app.NotificationCompat
import androidx.core.app.RemoteInput
import org.json.JSONObject

const val EXTRA_ROOM = "rimpo_room"
const val MESSAGES_CHANNEL = "messages"
const val SUMMARY_ID = 0x52494d50 // outside the range room ids hash to in practice

/** The room an intent names, if it looks like one. The page checks that it exists. */
fun roomOf(intent: Intent?): String? =
    intent?.getStringExtra(EXTRA_ROOM)?.takeIf { it.startsWith("!") && it.length <= 255 }

fun roomNotificationId(room: String): Int = room.hashCode().let {
    if (it == SUMMARY_ID || it == 1 || it == 2) it + 3 else it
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

/** Words of the actions, in the person's language. The page sends them with each message. */
class ActionWords(json: JSONObject) {
    val reply = json.optString("reply").take(40)
    val read = json.optString("read").take(40)
    val replyFailed = json.optString("replyFailed").take(120)
    val readFailed = json.optString("readFailed").take(120)
    val complete = listOf(reply, read, replyFailed, readFailed).none { it.isBlank() }
}

/**
 * "Reply" and "Mark as read" on a room's notification. The page does the work, so a message is
 * encrypted and sent the way it is from the composer, and this never sees the access token.
 *
 * A notification can outlive the page. Then nothing is sent: a typed reply is kept in the
 * notification, and opening it puts the text in the room's composer.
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
        if (reply) keepReply(context, room, intent.getStringExtra(EXTRA_TITLE), failed, text.orEmpty())
        else Toast.makeText(context.applicationContext, failed, Toast.LENGTH_LONG).show()
        held.finish()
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
            room: String, title: String, words: ActionWords, canReply: Boolean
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
