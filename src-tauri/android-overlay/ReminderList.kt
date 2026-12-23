// SPDX-License-Identifier: AGPL-3.0-only
package com.rimpo.workspace

import org.json.JSONArray
import org.json.JSONObject

/** A message the person asked to be reminded of (reminderList.ts). The names may be missing. */
class Reminder(
    val room: String, val event: String, val due: Long,
    val title: String? = null, val text: String? = null, val direct: Boolean = false
) {
    /** As `reminderKey`, with the prefix the page gives it: both name one ring the same way. */
    val alert get() = "reminder $event|$due"

    fun toJson(): JSONObject = JSONObject().put("room", room).put("event", event).put("due", due)
        .put("title", title).put("text", text).put("direct", direct)

    companion object {
        fun parse(json: JSONObject, roomKey: String, eventKey: String, dueKey: String): Reminder? {
            val room = json.optString(roomKey)
            val event = json.optString(eventKey)
            val due = json.optLong(dueKey)
            if (!room.startsWith("!") || !event.startsWith("$") || due <= 0) return null
            return Reminder(
                room, event, due, json.optString("title").ifBlank { null },
                json.optString("text").ifBlank { null }, json.optBoolean("direct")
            )
        }
    }
}

/** The reminders kept for when there is no page. `since`: up to there they were seen to. */
class ReminderList(val since: Long, val items: List<Reminder>) {
    fun due(now: Long): List<Reminder> = items.filter { it.due in (since + 1)..now }

    fun next(): Long? = items.filter { it.due > since }.minOfOrNull { it.due }

    fun seenTo(now: Long) = ReminderList(maxOf(since, now), items)

    /**
     * What the account holds now, set on any device. The names the page gave stay with the ones
     * it knew. Null, or a list from a newer version of the app, changes nothing.
     */
    fun withAccount(content: JSONObject?): ReminderList {
        if (content == null) return this
        if (content.length() > 0 && content.optInt("version") != VERSION) return this
        val known = items.associateBy { it.room to it.event }
        val now = content.optJSONArray("items").reminders("room_id", "event_id", "due_ts").map {
            val named = known[it.room to it.event]
            Reminder(it.room, it.event, it.due, named?.title, named?.text, named?.direct ?: false)
        }
        return ReminderList(since, now)
    }

    fun toJson(): JSONObject = JSONObject().put("since", since)
        .put("items", JSONArray(items.map { it.toJson() }))

    companion object {
        const val EVENT = "com.rimpo.reminders"
        private const val VERSION = 1

        fun parse(json: JSONObject, now: Long) = ReminderList(
            // Before the first list everything was somebody else's business: the page's.
            if (json.has("since")) json.optLong("since") else now,
            json.optJSONArray("items").reminders()
        )

        private fun JSONArray?.reminders(
            room: String = "room", event: String = "event", due: String = "due"
        ): List<Reminder> =
            if (this == null) emptyList()
            else (0 until length()).mapNotNull { index ->
                optJSONObject(index)?.let { Reminder.parse(it, room, event, due) }
            }
    }
}
