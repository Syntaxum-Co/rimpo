// SPDX-License-Identifier: AGPL-3.0-only
package com.rimpo.workspace

import java.io.IOException
import org.json.JSONArray
import org.json.JSONObject

/** One message as a notification shows it. */
class AlertLine(val eventId: String, val sender: String, val text: String, val time: Long)

/** What arrived in one room, oldest first. */
class RoomAlert(
    val room: String,
    val title: String,
    val direct: Boolean,
    val lines: List<AlertLine>,
    /** Something in it is encrypted: only the page can read that. */
    val encrypted: Boolean
)

enum class ListenerState { CONNECTED, POLLING, RETRYING, SIGNED_OUT }

/** What the listener needs from the app around it. Called on the listener's thread. */
interface ListenerHost {
    val words: AlertWords
    /** Everything up to this server time was already looked at; null before the first look. */
    var lastSeen: Long?
    fun alert(alert: RoomAlert)
    fun invite(room: String)
    /** These events were read, here or on another device. */
    fun read(events: Set<String>)
    fun state(state: ListenerState)
    /** What the account's reminders are now: at the start, and at every change on any device. */
    fun reminders(content: JSONObject) = Unit
    /** The call the phone rings for now. */
    val ringing: IncomingCall? get() = null
    fun call(news: CallNews) = Unit
    /** Runs something the phone must stay awake for. */
    fun awake(block: () -> Unit)
}

/**
 * Listens to the homeserver while the app's page is out of sight, because Android stops the page.
 *
 * Simplified sliding sync (MSC4186), without its encryption extensions, says that something
 * happened, and carries calls and the account's reminders. `/notifications` then says what deserves
 * a notification: the homeserver has applied the account's push rules there. A server without sliding sync is asked every few minutes.
 */
class MatrixListener(
    private val api: MatrixApi,
    private val host: ListenerHost,
    private val clock: () -> Long = { System.nanoTime() / 1_000_000 },
    private val holds: IntArray = intArrayOf(50_000, 110_000, 230_000)
) {
    private val lock = Object()
    private var paused = false
    private var stopped = false
    private var kicked = false
    @Volatile private var waitingUntil = 0L

    private var position: String? = null
    private var sliding = true
    private var hold = 0
    private var maxHold = holds.size - 1
    private var fullHolds = 0
    private var failures = 0

    private val names = HashMap<String, String?>()
    private var direct: Set<String> = emptySet()
    private var muted: Set<String> = emptySet()
    private val readUpTo = HashMap<String, String>()
    private val calls = CallWatch(api.userId)

    /** While the page is on screen it shows its own notifications. */
    fun pause() = change { paused = true }

    fun resume() = change {
        paused = false
        kicked = true
    }

    fun stop() = change { stopped = true }

    /** The network is back or has changed: the open connection may be dead. */
    fun kick() = change { kicked = true }

    /** A sleeping phone holds back timers, so a dead connection or a due retry can go unnoticed. */
    fun kickIfStuck() {
        val until = waitingUntil
        if (until != 0L && clock() > until) kick()
    }

    private fun change(block: () -> Unit) {
        synchronized(lock) {
            block()
            lock.notifyAll()
        }
        api.abort()
    }

    /** Returns when stopped or signed out. */
    fun run() {
        while (ready()) {
            try {
                if (sliding) listen() else {
                    host.awake { look(null) }
                    host.state(ListenerState.POLLING)
                    sleep(POLL_MS)
                }
                failures = 0
            } catch (e: MatrixError) {
                if (!recover(e)) return
            } catch (e: IOException) {
                retry()
            } catch (e: RuntimeException) {
                // An answer in a shape nobody expected must not end the listening.
                position = null
                retry()
            }
        }
    }

    /** One look, for when Android does not let the app listen. */
    fun lookOnce() = look(null)

    /** Waits while paused. False once stopped. */
    private fun ready(): Boolean = synchronized(lock) {
        if (paused) {
            while (paused && !stopped) lock.wait()
            // Another view of the rooms: the page may have changed a lot meanwhile.
            position = null
            sliding = true
        }
        if (kicked) {
            kicked = false
            failures = 0
        }
        !stopped
    }

    private fun sleep(ms: Long) = synchronized(lock) {
        val until = clock() + ms
        waitingUntil = until + 5_000
        while (!stopped && !paused && !kicked) {
            val left = until - clock()
            if (left <= 0) break
            lock.wait(left)
        }
        waitingUntil = 0
    }

    private fun retry(atLeastMs: Long = 0) {
        val interrupted = synchronized(lock) { stopped || paused || kicked }
        if (interrupted) return
        // Something between here and the server may not allow a wait this long.
        if (hold > 0) {
            hold -= 1
            maxHold = hold
        }
        fullHolds = 0
        host.state(ListenerState.RETRYING)
        val backoff = minOf(MAX_RETRY_MS, FIRST_RETRY_MS shl minOf(failures, 6))
        failures += 1
        sleep(maxOf(atLeastMs, backoff / 2 + (Math.random() * backoff / 2).toLong()))
    }

    private fun recover(error: MatrixError): Boolean {
        when {
            error.code == "M_UNKNOWN_TOKEN" -> {
                host.state(ListenerState.SIGNED_OUT)
                return false
            }
            error.code == "M_UNKNOWN_POS" && position != null -> position = null
            sliding && error.code == "M_UNRECOGNIZED" -> sliding = false
            else -> retry(minOf(error.retryAfterMs, MAX_RETRY_MS))
        }
        return true
    }

    private fun listen() {
        val first = position == null
        val holdMs = if (first) 0 else holds[hold]
        val started = clock()
        val query = "?timeout=$holdMs&set_presence=offline" +
            (position?.let { "&pos=${MatrixApi.segment(it)}" } ?: "")
        waitingUntil = started + holdMs + 30_000
        val answer = try {
            api.wait(SLIDING_SYNC + query, slidingBody(), holdMs)
        } finally {
            waitingUntil = 0
        }
        val rooms = answer.optJSONObject("rooms")
        val receipts = answer.optJSONObject("extensions")?.optJSONObject("receipts")
            ?.optJSONObject("rooms")
        if (first || (rooms?.length() ?: 0) > 0 || (receipts?.length() ?: 0) > 0) {
            host.awake {
                if (first) learn()
                // Before anything else: a call doesn't wait.
                call(rooms)
                look(answer)
            }
        } else if (clock() - started >= holdMs - 1000) {
            fullHolds += 1
            if (fullHolds >= 3 && hold < maxHold) {
                hold += 1
                fullHolds = 0
            }
        }
        answer.optJSONObject("extensions")?.optJSONObject("account_data")
            ?.optJSONArray("global").objects()
            .lastOrNull { it.optString("type") == ReminderList.EVENT }
            ?.optJSONObject("content")?.let { host.reminders(it) }
        // Only now: if looking failed, the server repeats this answer.
        position = answer.getString("pos")
        host.state(ListenerState.CONNECTED)
    }

    private fun slidingBody() = JSONObject()
        .put("conn_id", "rimpo-background")
        .put(
            "lists",
            JSONObject().put(
                "all",
                JSONObject()
                    .put("ranges", JSONArray().put(JSONArray().put(0).put(19)))
                    .put("timeline_limit", 10)
                    .put("required_state", JSONArray())
            )
        )
        .put(
            "extensions",
            JSONObject().put("receipts", JSONObject().put("enabled", true))
                // The account's own, and none of the rooms'.
                .put(
                    "account_data",
                    JSONObject().put("enabled", true).put("lists", JSONArray())
                        .put("rooms", JSONArray())
                )
        )

    /** Which rooms are direct conversations and which are muted. */
    private fun learn() {
        names.clear()
        readUpTo.clear()
        direct = try {
            val byPerson = api.get(
                "/_matrix/client/v3/user/${MatrixApi.segment(api.userId)}/account_data/m.direct"
            )
            byPerson.keys().asSequence().flatMap { person ->
                byPerson.optJSONArray(person).strings().asSequence()
            }.toSet()
        } catch (e: MatrixError) {
            if (e.status != 404) throw e
            emptySet()
        }
        val rules = api.get("/_matrix/client/v3/pushrules/").optJSONObject("global")
            ?.optJSONArray("override").objects()
        muted = rules.filter { rule ->
            rule.optBoolean("enabled") && rule.optString("rule_id").startsWith("!") &&
                rule.optJSONArray("actions").strings().all { it == "dont_notify" }
        }.map { it.optString("rule_id") }.toSet()
    }

    private class Arrived(val room: String, val event: JSONObject, val time: Long)

    private fun look(answer: JSONObject?) {
        val entries = api.get("/_matrix/client/v3/notifications?limit=50")
            .optJSONArray("notifications").objects()
        val read = HashSet<String>()
        entries.filter { it.optBoolean("read") }
            .mapNotNullTo(read) { it.optJSONObject("event")?.optString("event_id") }
        val notices = notices(answer, read)

        val since = host.lastSeen
        val newest = (entries.map { it.optLong("ts") } + notices.map { it.time }).maxOrNull()
        if (since == null) {
            // The first look: what is already there is not news.
            host.lastSeen = (newest ?: 0) + 1
            return
        }

        val arrived = entries.filter { !it.optBoolean("read") && it.optLong("ts") >= since }
            .mapNotNull { entry ->
                entry.optJSONObject("event")?.let {
                    Arrived(entry.optString("room_id"), it, entry.optLong("ts"))
                }
            } + notices.filter { it.time >= since && it.event.optString("event_id") !in read }
        host.read(read)
        arrived.filter { it.event.optString("sender") != api.userId && !CallWatch.isNoMessage(it.event) }
            .distinctBy { it.event.optString("event_id") }
            .sortedBy { it.time }
            .groupBy { it.room }
            .forEach { (room, events) -> show(room, events) }
        if (newest != null && newest > since) host.lastSeen = newest
    }

    private fun call(rooms: JSONObject?) =
        calls.look(rooms, host.ringing, host.lastSeen, direct, muted).forEach { news ->
            val call = news.call
            val caller = try {
                name(call.room, call.sender)
            } catch (e: IOException) {
                call.sender.removePrefix("@").substringBefore(':')
            }
            val room = try {
                name(call.room)
            } catch (e: IOException) {
                null
            }
            val named = call.named(caller, room ?: caller, call.room in direct || room == null)
            host.call(CallNews(named, news.kind))
        }

    private fun show(room: String, events: List<Arrived>) {
        val messages = events.filter {
            val invited = it.event.optString("type") == "m.room.member"
            if (invited) host.invite(room)
            !invited
        }
        if (messages.isEmpty()) return
        val name = name(room)
        val lines = messages.map {
            AlertLine(
                it.event.optString("event_id"),
                name(room, it.event.optString("sender")),
                host.words.text(it.event.optString("type"), it.event.optJSONObject("content")),
                it.time
            )
        }
        host.alert(
            RoomAlert(
                room,
                name ?: lines.last().sender,
                room in direct || name == null,
                lines,
                messages.any { it.event.optString("type") == "m.room.encrypted" }
            )
        )
    }

    /**
     * Agents answer with notices, which push rules leave out. As on the page (notifyDecision.ts),
     * one still counts in a direct conversation, when it mentions the person or replies to them.
     * Adds to `read` the notices the person has read, or written something after.
     */
    private fun notices(answer: JSONObject?, read: MutableSet<String>): List<Arrived> {
        val receipts = answer?.optJSONObject("extensions")?.optJSONObject("receipts")
            ?.optJSONObject("rooms")
        // A receipt often comes on its own, without the messages it is about.
        receipts?.keys()?.forEach { room ->
            val marks = receipts.optJSONObject(room)?.optJSONObject("content") ?: return@forEach
            marks.keys().asSequence().filter { marks.marks(it) }.forEach {
                readUpTo[room] = it
                read.add(it)
            }
        }
        val rooms = answer?.optJSONObject("rooms") ?: return emptyList()
        val found = ArrayList<Arrived>()
        rooms.keys().asSequence().filter { it !in muted }.forEach { room ->
            var seen = false
            rooms.optJSONObject(room)?.optJSONArray("timeline").objects().asReversed().forEach { event ->
                val id = event.optString("event_id")
                if (event.optString("sender") == api.userId || readUpTo[room] == id) seen = true
                else if (isNotice(event)) {
                    if (seen) read.add(id)
                    else if (concerns(room, event)) {
                        found.add(Arrived(room, event, event.optLong("origin_server_ts")))
                    }
                }
            }
        }
        return found
    }

    private fun JSONObject.marks(eventId: String): Boolean {
        val mark = optJSONObject(eventId) ?: return false
        return listOf("m.read", "m.read.private").any {
            mark.optJSONObject(it)?.has(api.userId) == true
        }
    }

    private fun isNotice(event: JSONObject): Boolean {
        val content = event.optJSONObject("content") ?: return false
        return event.optString("type") == "m.room.message" &&
            content.optString("msgtype") == "m.notice" &&
            content.optJSONObject("m.relates_to")?.optString("rel_type") != "m.replace"
    }

    private fun concerns(room: String, event: JSONObject): Boolean {
        // Older ones were looked at already; asking the server about them again is a waste.
        if (event.optLong("origin_server_ts") < (host.lastSeen ?: Long.MAX_VALUE)) return false
        if (room in direct) return true
        val content = event.optJSONObject("content") ?: return false
        val mentions = content.optJSONObject("m.mentions")?.optJSONArray("user_ids").strings()
        if (api.userId in mentions) return true
        val target = content.optJSONObject("m.relates_to")?.optJSONObject("m.in_reply_to")
            ?.optString("event_id").orEmpty()
        if (target.isEmpty()) return false
        return try {
            val path = "/_matrix/client/v3/rooms/${MatrixApi.segment(room)}/event/"
            api.get(path + MatrixApi.segment(target)).optString("sender") == api.userId
        } catch (e: MatrixError) {
            false
        }
    }

    /** The room's own name, or null when it has none, as most direct conversations. */
    private fun name(room: String): String? =
        state(room, "m.room.name", "", "name")
            ?: state(room, "m.room.canonical_alias", "", "alias")

    private fun name(room: String, person: String): String =
        state(room, "m.room.member", person, "displayname")
            ?: person.removePrefix("@").substringBefore(':')

    private fun state(room: String, type: String, key: String, field: String): String? {
        val cached = "$room $type $key"
        if (!names.containsKey(cached)) {
            if (names.size > 500) names.clear()
            names[cached] = try {
                val path = "/_matrix/client/v3/rooms/${MatrixApi.segment(room)}/state/$type/"
                val value = api.get(path + MatrixApi.segment(key))
                if (value.isNull(field)) null else value.optString(field).trim().ifEmpty { null }
            } catch (e: MatrixError) {
                if (e.status != 403 && e.status != 404) throw e
                null
            }
        }
        return names[cached]
    }

    companion object {
        private const val SLIDING_SYNC =
            "/_matrix/client/unstable/org.matrix.simplified_msc3575/sync"
        private const val POLL_MS = 180_000L
        private const val FIRST_RETRY_MS = 5_000L
        private const val MAX_RETRY_MS = 300_000L
    }
}

private fun JSONArray?.objects(): List<JSONObject> =
    if (this == null) emptyList() else (0 until length()).mapNotNull { optJSONObject(it) }

private fun JSONArray?.strings(): List<String> =
    if (this == null) emptyList() else (0 until length()).mapNotNull { opt(it) as? String }
