// SPDX-License-Identifier: AGPL-3.0-only
package com.rimpo.workspace

import org.json.JSONArray
import org.json.JSONObject

/** Someone calls. `until` is by this phone's clock. */
class IncomingCall(
    val room: String, val event: String, val sender: String, val video: Boolean, val until: Long,
    val name: String = "", val title: String = "", val direct: Boolean = true
) {
    fun named(name: String, title: String, direct: Boolean) =
        IncomingCall(room, event, sender, video, until, name, title, direct)

    fun toJson(): JSONObject = JSONObject().put("room", room).put("event", event)
        .put("sender", sender).put("video", video).put("until", until)
}

/** What became of a call that the homeserver told of. */
class CallNews(val call: IncomingCall, val kind: Kind) {
    enum class Kind { RINGS, STARTED, MISSED, ANSWERED }
}

/**
 * Finds calls in what sliding sync brings. A call begins with the caller's membership, a state
 * event anyone in the room can read. The notification (MSC4075) refers to it. In an encrypted
 * room that one is encrypted, but not what it refers to, and that is enough to know it: such a
 * call rings in a direct conversation, as rimpo and Element ask for it to.
 */
class CallWatch(private val user: String, private val now: () -> Long = System::currentTimeMillis) {
    private class Membership(val sender: String, val video: Boolean)

    // The notification can come in a later answer than the membership.
    private val memberships = LinkedHashMap<String, Membership>()

    /**
     * `ringing`: the call this phone rings for now. `since`: what happened before was seen to;
     * null at the very first look, when an old call is not news.
     */
    fun look(
        rooms: JSONObject?, ringing: IncomingCall?, since: Long?, direct: Set<String>, muted: Set<String>
    ): List<CallNews> {
        val news = ArrayList<CallNews>()
        rooms?.keys()?.forEach { room ->
            val events = rooms.optJSONObject(room)?.optJSONArray("timeline").events()
            var call = ringing?.takeIf { it.room == room }
            var kind = CallNews.Kind.RINGS
            var sent = Long.MAX_VALUE
            events.forEach { event ->
                val found = call(room, event, room in direct)
                when {
                    found != null && found.first.event != call?.event -> {
                        call = found.first
                        kind = if (found.second) CallNews.Kind.RINGS else CallNews.Kind.STARTED
                        sent = event.optLong("origin_server_ts")
                    }
                    call == null -> Unit
                    joinedOrDeclined(event, call) -> kind = CallNews.Kind.ANSWERED
                    kind == CallNews.Kind.RINGS && left(event, call) -> kind = CallNews.Kind.MISSED
                }
            }
            val last = call ?: return@forEach
            val known = last === ringing
            if (kind == CallNews.Kind.RINGS && !known && last.until - now() < SHORTEST_MS) {
                kind = CallNews.Kind.MISSED
            }
            when {
                known && kind == CallNews.Kind.RINGS -> Unit
                known -> news.add(CallNews(last, kind))
                room in muted || kind == CallNews.Kind.ANSWERED -> Unit
                kind == CallNews.Kind.RINGS || (since != null && sent >= since) ->
                    news.add(CallNews(last, kind))
            }
        }
        return news
    }

    /** The call an event tells of, and whether it asks to ring. */
    private fun call(room: String, event: JSONObject, direct: Boolean): Pair<IncomingCall, Boolean>? {
        val content = event.optJSONObject("content") ?: return null
        val id = event.optString("event_id")
        val sender = event.optString("sender")
        if (event.optString("type") == MEMBER) {
            if (content.length() > 0) remember(id, Membership(sender, isVideo(content)))
            return null
        }
        if (sender == user) return null
        val membership = memberships[reference(event)]?.takeIf { it.sender == sender }
        val lifetime: Long
        val ring: Boolean
        val video: Boolean
        when (event.optString("type")) {
            NOTIFICATION -> {
                val mentions = content.optJSONObject("m.mentions")
                val people = mentions?.optJSONArray("user_ids")
                val mentioned = mentions?.optBoolean("room") == true ||
                    (0 until (people?.length() ?: 0)).any { people?.optString(it) == user }
                if (!mentioned) return null
                lifetime = content.optLong("lifetime", LIFETIME_MS).coerceIn(0, LONGEST_MS)
                ring = content.optString("notification_type") == "ring"
                video = isVideo(content)
            }
            ENCRYPTED -> {
                if (membership == null) return null
                lifetime = LIFETIME_MS
                ring = direct
                video = membership.video
            }
            else -> return null
        }
        // The server says how old it is, so the phone's clock may be wrong.
        val age = event.optJSONObject("unsigned")?.takeIf { it.has("age") }?.optLong("age")
            ?: (now() - event.optLong("origin_server_ts"))
        val until = now() + lifetime - maxOf(age, 0)
        return IncomingCall(room, id, sender, video, until) to ring
    }

    private fun joinedOrDeclined(event: JSONObject, call: IncomingCall?): Boolean {
        if (event.optString("sender") != user) return false
        val joined = event.optString("type") == MEMBER &&
            (event.optJSONObject("content")?.length() ?: 0) > 0
        return joined || (call != null && reference(event) == call.event)
    }

    private fun left(event: JSONObject, call: IncomingCall?) =
        event.optString("type") == MEMBER && event.optString("sender") == call?.sender &&
            event.optJSONObject("content")?.length() == 0

    private fun remember(id: String, membership: Membership) {
        memberships[id] = membership
        if (memberships.size > 200) memberships.remove(memberships.keys.first())
    }

    private fun isVideo(content: JSONObject) = content.optString("m.call.intent") == "video"

    companion object {
        private const val MEMBER = "org.matrix.msc3401.call.member"
        private const val NOTIFICATION = "org.matrix.msc4075.rtc.notification"
        private const val ENCRYPTED = "m.room.encrypted"
        const val DECLINE = "org.matrix.msc4310.rtc.decline"
        private const val LIFETIME_MS = 30_000L
        private const val LONGEST_MS = 120_000L
        private const val SHORTEST_MS = 2_000L

        fun reference(event: JSONObject): String? = event.optJSONObject("content")
            ?.optJSONObject("m.relates_to")?.takeIf { it.optString("rel_type") == "m.reference" }
            ?.optString("event_id")?.ifEmpty { null }

        /** Calls, verifications and votes: never a message of their own. */
        fun isNoMessage(event: JSONObject): Boolean = when (event.optString("type")) {
            NOTIFICATION, DECLINE -> true
            ENCRYPTED -> reference(event) != null
            else -> false
        }

        private fun JSONArray?.events(): List<JSONObject> =
            if (this == null) emptyList() else (0 until length()).mapNotNull { optJSONObject(it) }
    }
}
