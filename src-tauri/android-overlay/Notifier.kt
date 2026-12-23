// SPDX-License-Identifier: AGPL-3.0-only
package com.rimpo.workspace

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.media.AudioAttributes
import android.os.Build
import android.os.Bundle
import android.os.SystemClock
import android.provider.Settings
import androidx.core.app.NotificationCompat
import androidx.core.app.Person
import java.util.IllegalFormatException
import org.json.JSONArray
import org.json.JSONException
import org.json.JSONObject

/**
 * Draws every notification, for the page and for the background service.
 *
 * They run in different processes, so what a room's notification holds is read back from the
 * notification itself: it survives either of them, and a swipe clears it.
 */
class Notifier(private val context: Context) {
    private val manager = context.getSystemService(NotificationManager::class.java)
    private val store = BackgroundStore(context.noBackupFilesDir)

    /** Without a sender it is the person's own reply. */
    private class Line(val event: String, val sender: String?, val text: String, val time: Long)

    private class Conversation(
        val room: String, var title: String, var direct: Boolean, var canReply: Boolean,
        var count: Int, val lines: MutableList<Line>
    ) {
        fun toJson(): String = JSONObject()
            .put("room", room).put("title", title).put("direct", direct)
            .put("canReply", canReply).put("count", count)
            .put(
                "lines",
                JSONArray(
                    lines.map {
                        JSONObject().put("event", it.event).put("sender", it.sender ?: JSONObject.NULL)
                            .put("text", it.text).put("time", it.time)
                    }
                )
            ).toString()

        fun add(line: Line) {
            lines.add(line)
            while (lines.size > LINES) lines.removeAt(0)
        }

        companion object {
            fun parse(text: String?): Conversation? = try {
                val json = JSONObject(text.orEmpty())
                val lines = json.getJSONArray("lines")
                Conversation(
                    json.getString("room"), json.getString("title"), json.optBoolean("direct"),
                    json.optBoolean("canReply"), json.optInt("count"),
                    (0 until lines.length()).map { index ->
                        lines.getJSONObject(index).run {
                            Line(
                                optString("event"), if (isNull("sender")) null else optString("sender"),
                                optString("text"), optLong("time")
                            )
                        }
                    }.toMutableList()
                )
            } catch (e: JSONException) {
                null
            }
        }
    }

    private class Recent(val conversation: Conversation?, val at: Long)

    fun allowed(): Boolean {
        val muted = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O &&
            manager.getNotificationChannel(MESSAGES_CHANNEL)?.importance == NotificationManager.IMPORTANCE_NONE
        return manager.areNotificationsEnabled() && !muted
    }

    /** Creating a channel again only renames it: Android keeps what the person chose for it. */
    fun createChannels(words: AlertWords = store.words()) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
        // Heads-up with sound. A channel's importance cannot change later, so an older one with
        // a low importance is deleted and this one replaces it.
        manager.deleteNotificationChannel("matrix_messages")
        manager.createNotificationChannel(
            NotificationChannel(MESSAGES_CHANNEL, words.channel, NotificationManager.IMPORTANCE_HIGH).apply {
                description = words.channelAbout
                enableVibration(true)
            }
        )
        manager.createNotificationChannel(
            NotificationChannel(CALLS_CHANNEL, words.callChannel, NotificationManager.IMPORTANCE_HIGH).apply {
                description = words.callChannelAbout
                // The phone's own ringtone, as loud as its calls.
                setSound(
                    Settings.System.DEFAULT_RINGTONE_URI,
                    AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_NOTIFICATION_RINGTONE)
                        .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build()
                )
                enableVibration(true)
                vibrationPattern = longArrayOf(0, 1000, 1000)
                setShowBadge(false)
            }
        )
        manager.createNotificationChannel(
            NotificationChannel(
                BACKGROUND_CHANNEL, words.backgroundChannel, NotificationManager.IMPORTANCE_LOW
            ).apply {
                description = words.backgroundAbout
                setShowBadge(false)
            }
        )
    }

    /** The quiet notification that Android asks of an app that keeps running. */
    fun background(): Notification = NotificationCompat.Builder(context, BACKGROUND_CHANNEL)
        .setSmallIcon(R.drawable.rimpo_notification)
        .setContentTitle(store.words().background)
        .setPriority(NotificationCompat.PRIORITY_LOW)
        .setCategory(NotificationCompat.CATEGORY_SERVICE)
        .setVisibility(NotificationCompat.VISIBILITY_SECRET)
        .setShowWhen(false)
        .setSilent(true)
        .setOngoing(true)
        .setContentIntent(openRoomIntent(context, null, BACKGROUND_ID))
        .build()

    /**
     * Adds messages to the room's notification. One that is already in it, from the other
     * process, only gets the page's text, which can be decrypted. One that was shown and then
     * dismissed or read stays away.
     */
    fun show(alert: RoomAlert, fromPage: Boolean, canReply: Boolean? = null) = synchronized(LOCK) {
        if (!allowed()) return@synchronized
        val shown = conversation(alert.room)
        val conversation = shown
            ?: Conversation(alert.room, alert.title, alert.direct, canReply ?: true, 0, ArrayList())
        var changed = false
        var isNew = false
        alert.lines.forEach { line ->
            val fresh = Line(
                line.eventId, line.sender.take(80), line.text.take(300), line.time
            )
            val index = conversation.lines.indexOfFirst { it.event == line.eventId }
            if (index >= 0) {
                if (fromPage && conversation.lines[index].text != fresh.text) {
                    conversation.lines[index] = fresh
                    changed = true
                }
            } else if (store.claim(line.eventId)) {
                conversation.add(fresh)
                conversation.count += 1
                changed = true
                isNew = true
            }
        }
        if (canReply != null) conversation.canReply = canReply
        if (fromPage || shown == null) {
            conversation.title = alert.title.take(120)
            conversation.direct = alert.direct
        }
        if (changed) {
            post(conversation, quiet = !isNew)
            postSummary()
        }
    }

    /** Rings, with a screen of its own while the phone is locked, until it is stopped or runs out. */
    fun ring(call: IncomingCall) {
        val words = store.words()
        val flags = PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
        val open = PendingIntent.getActivity(
            context, CALL_ID,
            Intent(context, IncomingCallActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK), flags
        )
        val caller = Person.Builder().setName(call.name.ifBlank { "Rimpo" }.take(80)).setImportant(true).build()
        val notification = NotificationCompat.Builder(context, CALLS_CHANNEL)
            .setSmallIcon(R.drawable.rimpo_notification)
            .setContentTitle(call.name)
            .setContentText(if (call.video) words.incomingVideo else words.incomingVoice)
            .setStyle(
                NotificationCompat.CallStyle.forIncomingCall(
                    caller,
                    PendingIntent.getBroadcast(context, CALL_ID, declineIntent(context, call), flags),
                    PendingIntent.getActivity(context, CALL_ID, answerIntent(context, call), flags)
                ).setIsVideo(call.video)
            )
            .setCategory(NotificationCompat.CATEGORY_CALL)
            .setPriority(NotificationCompat.PRIORITY_MAX)
            .setVisibility(NotificationCompat.VISIBILITY_PRIVATE)
            .setPublicVersion(publicVersion())
            .setOngoing(true)
            .setContentIntent(open)
            .setFullScreenIntent(open, true)
            .setTimeoutAfter(maxOf(1, call.until - System.currentTimeMillis()))
            .build()
        // The ringtone goes on until the notification goes away.
        notification.flags = notification.flags or Notification.FLAG_INSISTENT
        manager.notify(CALL_ID, notification)
    }

    fun stopRinging() = manager.cancel(CALL_ID)

    /** An event the person already saw in the app. */
    fun seen(event: String) {
        store.claim(event)
    }

    /** Puts the person's reply in the notification: Android shows a spinner until it is posted again. */
    fun addReply(room: String, text: String) = synchronized(LOCK) {
        val conversation = conversation(room) ?: return@synchronized
        conversation.add(Line("", null, text, System.currentTimeMillis()))
        post(conversation, quiet = true)
    }

    /** Says under the room's name that an action failed. */
    fun note(room: String, text: String) = synchronized(LOCK) {
        conversation(room)?.let { post(it, quiet = true, note = text) }
    }

    /** The newest message in the room's notification, to mark it as read. */
    fun lastEvent(room: String): String? = synchronized(LOCK) {
        conversation(room)?.lines?.lastOrNull { it.event.startsWith("$") }?.event
    }

    fun clear(room: String) = synchronized(LOCK) {
        if (conversation(room) == null) return@synchronized
        cancel(room)
        postSummary()
    }

    /** Takes away the rooms whose newest message is among these. */
    fun clearRead(events: Set<String>) = synchronized(LOCK) {
        val read = conversations().filter { shown ->
            shown.lines.lastOrNull { it.sender != null }?.event in events
        }
        read.forEach { cancel(it.room) }
        if (read.isNotEmpty()) postSummary()
    }

    fun clearAll() = synchronized(LOCK) {
        recent.clear()
        manager.cancelAll()
    }

    /** `key` names the invitation, so that the two processes do not both ring for it. */
    fun invite(key: String, title: String, text: String) {
        if (!allowed() || !store.claim("invite $key")) return
        simple(INVITE_ID, title, text)
    }

    /** Something about the app itself, such as a test or having to sign in again. */
    fun about(title: String, text: String) {
        if (allowed()) simple(ABOUT_ID, title, text)
    }

    private fun simple(id: Int, title: String, text: String) = manager.notify(
        id,
        NotificationCompat.Builder(context, MESSAGES_CHANNEL)
            .setSmallIcon(R.drawable.rimpo_notification)
            .setContentTitle(title.take(120).ifBlank { "Rimpo" })
            .setContentText(text.take(300))
            .setCategory(NotificationCompat.CATEGORY_MESSAGE)
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setVisibility(NotificationCompat.VISIBILITY_PRIVATE)
            .setPublicVersion(publicVersion())
            .setContentIntent(openRoomIntent(context, null, id))
            .setAutoCancel(true)
            .build()
    )

    // The lock screen shows only this; names and text stay behind the unlock.
    private fun publicVersion(): Notification =
        NotificationCompat.Builder(context, MESSAGES_CHANNEL)
            .setSmallIcon(R.drawable.rimpo_notification)
            .setContentTitle("Rimpo")
            .setContentText(store.words().public)
            .build()

    /** Android lists a notification a moment after it was posted, so the last second is remembered. */
    private fun conversations(): List<Conversation> {
        val now = SystemClock.elapsedRealtime()
        recent.values.removeAll { now - it.at > RECENT_MS }
        val listed = manager.activeNotifications
            .mapNotNull { Conversation.parse(it.notification.extras.getString(EXTRA_STATE)) }
            .filter { it.room !in recent }
        return listed + recent.values.mapNotNull { it.conversation }
    }

    private fun conversation(room: String) = conversations().find { it.room == room }

    private fun remember(room: String, conversation: Conversation?) {
        recent[room] = Recent(conversation, SystemClock.elapsedRealtime())
    }

    private fun cancel(room: String) {
        manager.cancel(roomNotificationId(room))
        remember(room, null)
    }

    /** Shows a room's lines. `quiet` when nothing new arrived. */
    private fun post(conversation: Conversation, quiet: Boolean, note: String? = null) {
        val words = store.words()
        val room = conversation.room
        val id = roomNotificationId(room)
        val last = conversation.lines.lastOrNull() ?: return
        val style = NotificationCompat.MessagingStyle(Person.Builder().setName(words.me).build())
        if (!conversation.direct) {
            style.conversationTitle = conversation.title
            style.isGroupConversation = true
        }
        conversation.lines.forEach { line ->
            style.addMessage(line.text, line.time, line.sender?.let { Person.Builder().setName(it).build() })
        }
        val builder = NotificationCompat.Builder(context, MESSAGES_CHANNEL)
            .setSmallIcon(R.drawable.rimpo_notification)
            .setContentTitle(conversation.title)
            .setContentText(
                if (conversation.direct) last.text else "${last.sender ?: words.me}: ${last.text}"
            )
            .setSubText(note)
            .setSilent(quiet)
            .setStyle(style)
            .setNumber(conversation.count)
            .setCategory(NotificationCompat.CATEGORY_MESSAGE)
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setVisibility(NotificationCompat.VISIBILITY_PRIVATE)
            .setPublicVersion(publicVersion())
            .setGroup(GROUP)
            .addExtras(Bundle().apply { putString(EXTRA_STATE, conversation.toJson()) })
            .setContentIntent(openRoomIntent(context, room, id))
            .setAutoCancel(true)
        if (words.hasActions) {
            NotificationActionReceiver.addTo(
                builder, context, room, conversation.title, words, conversation.canReply
            )
        }
        manager.notify(id, builder.build())
        remember(room, conversation)
    }

    /** The group's summary: how many messages in how many rooms, one line per room. */
    private fun postSummary() {
        val conversations = conversations()
        if (conversations.isEmpty()) {
            manager.cancel(SUMMARY_ID)
            return
        }
        val words = store.words()
        val total = conversations.sumOf { it.count }
        val text = try {
            String.format(words.summary, total, conversations.size)
        } catch (e: IllegalFormatException) {
            "$total"
        }
        val inbox = NotificationCompat.InboxStyle().setSummaryText(text)
        conversations.sortedByDescending { it.lines.lastOrNull()?.time ?: 0 }.take(6).forEach {
            val last = it.lines.lastOrNull() ?: return@forEach
            inbox.addLine(
                if (it.direct) "${it.title}: ${last.text}"
                else "${it.title} · ${last.sender ?: words.me}: ${last.text}"
            )
        }
        manager.notify(
            SUMMARY_ID,
            NotificationCompat.Builder(context, MESSAGES_CHANNEL)
                .setSmallIcon(R.drawable.rimpo_notification)
                .setContentTitle("Rimpo")
                .setContentText(text)
                .setStyle(inbox)
                .setNumber(total)
                .setCategory(NotificationCompat.CATEGORY_MESSAGE)
                .setVisibility(NotificationCompat.VISIBILITY_PRIVATE)
                .setPublicVersion(publicVersion())
                .setGroup(GROUP)
                .setGroupSummary(true)
                // Only the room's own notification makes a sound.
                .setGroupAlertBehavior(NotificationCompat.GROUP_ALERT_CHILDREN)
                .setContentIntent(openRoomIntent(context, null, SUMMARY_ID))
                .setAutoCancel(true)
                .build()
        )
    }

    companion object {
        const val BACKGROUND_CHANNEL = "background"
        const val BACKGROUND_ID = 3
        const val CALLS_CHANNEL = "calls"
        const val CALL_ID = 4
        const val EXTRA_STATE = "rimpo_state"
        private const val ABOUT_ID = 1
        private const val INVITE_ID = 2
        private const val GROUP = "rimpo_messages"
        private const val LINES = 6
        private const val RECENT_MS = 1000L
        private val LOCK = Any()
        private val recent = LinkedHashMap<String, Recent>()
    }
}
