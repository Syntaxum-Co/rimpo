// SPDX-License-Identifier: AGPL-3.0-only
package com.rimpo.workspace

import java.io.File
import java.net.HttpURLConnection
import java.net.URL
import java.util.UUID
import java.util.concurrent.CopyOnWriteArrayList
import org.json.JSONArray
import org.json.JSONObject
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Assume.assumeTrue
import org.junit.Before
import org.junit.Test

/**
 * The listener against a real homeserver, named by RIMPO_TEST_HOMESERVER, that lets anyone
 * register. Runs without a phone: `gradle testDebugUnitTest`.
 */
class MatrixListenerTest {
    private val base = System.getenv("RIMPO_TEST_HOMESERVER").orEmpty()
    private lateinit var ana: Account
    private lateinit var bob: Account
    private val listeners = ArrayList<MatrixListener>()

    private class Account(val id: String, val device: String, val token: String)

    private class Host(override var lastSeen: Long? = null) : ListenerHost {
        val alerts = CopyOnWriteArrayList<RoomAlert>()
        val invites = CopyOnWriteArrayList<String>()
        val readEvents = CopyOnWriteArrayList<String>()
        val states = CopyOnWriteArrayList<ListenerState>()
        private val shown = HashSet<String>()
        override val words = AlertWords(JSONObject().put("image", "Foto").put("public", "Nova mensagem"))
        override fun alert(alert: RoomAlert) {
            if (alert.lines.any { shown.add(it.eventId) }) alerts.add(alert)
        }
        override fun invite(room: String) { invites.add(room) }
        override fun read(events: Set<String>) { readEvents.addAll(events) }
        override fun state(state: ListenerState) { states.add(state) }
        val reminders = CopyOnWriteArrayList<JSONObject>()
        override fun reminders(content: JSONObject) { reminders.add(content) }
        val calls = CopyOnWriteArrayList<CallNews>()
        override var ringing: IncomingCall? = null
        override fun call(news: CallNews) {
            calls.add(news)
            ringing = news.call.takeIf { news.kind == CallNews.Kind.RINGS }
        }
        override fun awake(block: () -> Unit) = block()
        fun texts() = alerts.flatMap { alert -> alert.lines.map { it.text } }.distinct()
    }

    private fun call(method: String, path: String, token: String?, body: JSONObject? = null): JSONObject {
        val connection = URL("$base/_matrix/client/v3$path").openConnection() as HttpURLConnection
        connection.requestMethod = method
        token?.let { connection.setRequestProperty("Authorization", "Bearer $it") }
        if (body != null) {
            connection.doOutput = true
            connection.setRequestProperty("Content-Type", "application/json")
            connection.outputStream.use { it.write(body.toString().toByteArray()) }
        }
        val ok = connection.responseCode in 200..299
        val text = (if (ok) connection.inputStream else connection.errorStream).reader().readText()
        check(ok) { "$method $path: ${connection.responseCode} $text" }
        return JSONObject(text)
    }

    private fun register(name: String): Account {
        val answer = call(
            "POST", "/register", null, JSONObject()
                .put("username", "$name-${UUID.randomUUID().toString().take(8)}")
                .put("password", UUID.randomUUID().toString())
                .put("auth", JSONObject().put("type", "m.login.dummy"))
        )
        val account = Account(
            answer.getString("user_id"), answer.getString("device_id"), answer.getString("access_token")
        )
        call("PUT", "/profile/${account.id}/displayname", account.token, JSONObject().put("displayname", name))
        return account
    }

    private fun room(name: String?, direct: Boolean = false): String {
        val body = JSONObject().put("preset", "private_chat").put("invite", JSONArray().put(ana.id))
        name?.let { body.put("name", it) }
        val room = call("POST", "/createRoom", bob.token, body).getString("room_id")
        call("POST", "/join/$room", ana.token, JSONObject())
        if (direct) {
            call(
                "PUT", "/user/${ana.id}/account_data/m.direct", ana.token,
                JSONObject().put(bob.id, JSONArray().put(room))
            )
        }
        return room
    }

    private fun send(room: String, content: JSONObject, from: Account = bob, type: String = "m.room.message") =
        call("PUT", "/rooms/$room/send/$type/${UUID.randomUUID()}", from.token, content)
            .getString("event_id")

    private fun text(body: String, type: String = "m.text") = JSONObject().put("msgtype", type).put("body", body)

    private fun api(token: String = ana.token) = MatrixApi(MatrixSession(base, ana.id, token))

    private fun listen(host: Host, api: MatrixApi = api(), hold: Int = 20_000): MatrixListener {
        val listener = MatrixListener(api, host, holds = intArrayOf(hold))
        listeners.add(listener)
        Thread { listener.run() }.apply { isDaemon = true }.start()
        until("the listener connects") { host.states.isNotEmpty() }
        return listener
    }

    private fun until(what: String, seconds: Int = 10, condition: () -> Boolean) {
        val end = System.currentTimeMillis() + seconds * 1000
        while (!condition()) {
            check(System.currentTimeMillis() < end) { "Waited too long: $what" }
            Thread.sleep(20)
        }
    }

    @Before
    fun people() {
        assumeTrue("Set RIMPO_TEST_HOMESERVER", base.isNotEmpty())
        ana = register("Ana")
        bob = register("Bob")
    }

    @After
    fun stop() = listeners.forEach { it.stop() }

    private fun inCall(room: String, who: Account, joined: Boolean = true) = call(
        "PUT", "/rooms/$room/state/org.matrix.msc3401.call.member/_${who.id}_${who.device}", who.token,
        if (joined) JSONObject().put("application", "m.call").put("m.call.intent", "audio") else JSONObject()
    ).getString("event_id")

    private fun about(event: String) = JSONObject()
        .put("m.relates_to", JSONObject().put("rel_type", "m.reference").put("event_id", event))

    @Test
    fun hearsACallAndItsEnd() {
        val room = room(null, direct = true)
        val host = Host()
        listen(host)
        until("the first look") { host.lastSeen != null }
        fun ring() = send(
            room,
            about(inCall(room, bob)).put("notification_type", "ring").put("lifetime", 30_000)
                .put("sender_ts", System.currentTimeMillis())
                .put("m.mentions", JSONObject().put("room", true).put("user_ids", JSONArray())),
            type = "org.matrix.msc4075.rtc.notification"
        )
        val first = ring()
        until("the ring") { host.calls.isNotEmpty() }
        val news = host.calls.single()
        assertEquals(CallNews.Kind.RINGS, news.kind)
        assertEquals(first, news.call.event)
        assertEquals("Bob", news.call.name)
        assertTrue(news.call.direct)
        inCall(room, bob, joined = false)
        until("the caller giving up") { host.calls.size == 2 }
        assertEquals(CallNews.Kind.MISSED, host.calls[1].kind)

        val second = ring()
        until("the second ring") { host.calls.size == 3 }
        // What DeclineReceiver sends.
        api().put("/_matrix/client/v3/rooms/$room/send/${CallWatch.DECLINE}/t", about(second))
        until("the decline") { host.calls.size == 4 }
        assertEquals(CallNews.Kind.ANSWERED, host.calls[3].kind)
        assertTrue("a call is no message", host.alerts.isEmpty())
    }

    @Test
    fun ringsForACallItCannotRead() {
        val room = room(null, direct = true)
        val host = Host()
        listen(host)
        until("the first look") { host.lastSeen != null }
        // Encrypted, but for what it refers to.
        val event = send(
            room, about(inCall(room, bob)).put("algorithm", "m.megolm.v1.aes-sha2")
                .put("ciphertext", "x").put("session_id", "x").put("sender_key", "x").put("device_id", "x"),
            type = "m.room.encrypted"
        )
        until("the ring") { host.calls.isNotEmpty() }
        assertEquals(event, host.calls.single().call.event)
        assertEquals(CallNews.Kind.RINGS, host.calls.single().kind)
        assertTrue(host.alerts.isEmpty())
    }

    @Test
    fun hearsOfRemindersSetElsewhere() {
        val path = "/user/${ana.id}/account_data/${ReminderList.EVENT}"
        val item = JSONObject().put("room_id", "!r").put("event_id", "\$e").put("due_ts", 5)
        fun set(due: Int) = call(
            "PUT", path, ana.token,
            JSONObject().put("version", 1).put("items", JSONArray().put(JSONObject(item.toString()).put("due_ts", due)))
        )
        set(5)
        val host = Host()
        listen(host)
        until("the reminders at the start") { host.reminders.size == 1 }
        set(6)
        until("the changed reminder") {
            host.reminders.last().getJSONArray("items").getJSONObject(0).getInt("due_ts") == 6
        }
        assertEquals(2, host.reminders.size)
    }

    @Test
    fun saysWhatArrivesAsThePushRulesDecide() {
        val team = room("Team")
        val quiet = room("Quiet")
        call(
            "PUT", "/pushrules/global/override/$quiet", ana.token, JSONObject()
                .put("actions", JSONArray())
                .put(
                    "conditions", JSONArray().put(
                        JSONObject().put("kind", "event_match").put("key", "room_id").put("pattern", quiet)
                    )
                )
        )
        send(team, text("before the listener"))
        val host = Host()
        listen(host)
        send(quiet, text("nobody hears this"))
        send(team, text("my own"), from = ana)
        send(team, text("hello\n  there"))
        until("the message") { host.texts().contains("hello there") }
        send(team, JSONObject().put("msgtype", "m.image").put("body", "a.png").put("url", "mxc://a/b"))
        until("the photo") { host.texts().contains("Foto") }
        assertEquals(listOf("hello there", "Foto"), host.texts())
        assertEquals("Team", host.alerts[0].title)
        assertEquals("Bob", host.alerts[0].lines[0].sender)
        assertFalse(host.alerts[0].direct || host.alerts[0].encrypted)
    }

    @Test
    fun encryptedMessagesInvitesAndDirectRooms() {
        val direct = room(null, direct = true)
        val host = Host()
        listen(host)
        send(
            direct, JSONObject().put("algorithm", "m.megolm.v1.aes-sha2").put("ciphertext", "x")
                .put("session_id", "s").put("sender_key", "k").put("device_id", "d"),
            type = "m.room.encrypted"
        )
        until("the encrypted message") { host.alerts.isNotEmpty() }
        val alert = host.alerts[0]
        assertTrue(alert.encrypted && alert.direct)
        assertEquals("Bob" to "Nova mensagem", alert.title to alert.lines[0].text)

        val invite = call(
            "POST", "/createRoom", bob.token,
            JSONObject().put("name", "Later").put("invite", JSONArray().put(ana.id))
        ).getString("room_id")
        until("the invite") { host.invites.contains(invite) }
    }

    @Test
    fun anAgentsNoticeCountsOnlyWhenItIsForThePerson() {
        val team = room("Team")
        val direct = room(null, direct = true)
        val host = Host()
        listen(host)
        val question = send(team, text("what is up?"), from = ana)
        send(team, text("build passed", "m.notice"))
        send(direct, text("direct answer", "m.notice"))
        send(
            team, text("mentioned", "m.notice")
                .put("m.mentions", JSONObject().put("user_ids", JSONArray().put(ana.id)))
        )
        send(
            team, text("replied", "m.notice").put(
                "m.relates_to",
                JSONObject().put("m.in_reply_to", JSONObject().put("event_id", question))
            )
        )
        until("the three notices") { host.texts().size >= 3 }
        Thread.sleep(500)
        assertEquals(setOf("direct answer", "mentioned", "replied"), host.texts().toSet())
    }

    @Test
    fun readingElsewhereTakesItAway() {
        val team = room("Team")
        val direct = room(null, direct = true)
        val host = Host()
        val listener = listen(host)
        val message = send(team, text("read me"))
        val notice = send(direct, text("read me too", "m.notice"))
        until("both") { host.texts().size == 2 }
        call("POST", "/rooms/$team/receipt/m.read/$message", ana.token, JSONObject())
        until("the message's receipt") { message in host.readEvents }
        call("POST", "/rooms/$direct/receipt/m.read.private/$notice", ana.token, JSONObject())
        send(direct, text("one more", "m.notice"))
        until("the notice's receipt") { notice in host.readEvents }

        // What was read while the page was on screen is not shown when it leaves.
        listener.pause()
        val seen = send(team, text("seen on screen"))
        call("POST", "/rooms/$team/receipt/m.read/$seen", ana.token, JSONObject())
        val unseen = send(team, text("not seen"))
        Thread.sleep(300)
        listener.resume()
        until("what was missed") { host.texts().contains("not seen") }
        assertFalse(host.texts().contains("seen on screen"))
        assertTrue(unseen.isNotEmpty())
    }

    @Test
    fun aNewStartShowsWhatCameMeanwhileOnce() {
        val team = room("Team")
        val first = Host()
        listen(first).stop()
        val since = first.lastSeen
        send(team, text("while away"))
        val second = Host(since)
        listen(second)
        until("what came meanwhile") { second.texts().contains("while away") }
        assertEquals(1, second.alerts.size)
    }

    /** The reason this never uses /sync: the page's encryption keys arrive this way. */
    @Test
    fun leavesThePagesEncryptionKeysAlone() {
        val team = room("Team")
        val host = Host()
        listen(host)
        call(
            "PUT", "/sendToDevice/m.room.encrypted/${UUID.randomUUID()}", bob.token,
            JSONObject().put(
                "messages",
                JSONObject().put(ana.id, JSONObject().put(ana.device, JSONObject().put("key", "secret")))
            )
        )
        for (round in 1..5) {
            send(team, text("round $round"))
            until("round $round") { host.texts().contains("round $round") }
        }
        val waiting = call("GET", "/sync?timeout=0", ana.token).getJSONObject("to_device").getJSONArray("events")
        assertEquals(1, waiting.length())
        assertEquals("secret", waiting.getJSONObject(0).getJSONObject("content").getString("key"))
    }

    @Test
    fun stopsWhenSignedOut() {
        val host = Host()
        val listener = MatrixListener(api("wrong"), host)
        listener.run()
        assertEquals(listOf(ListenerState.SIGNED_OUT), host.states.toList())
    }

    @Test
    fun aLostConnectionIsTriedAgainAndAKickEndsTheWait() {
        val host = Host()
        val listener = listen(host)
        val team = room("Team")
        repeat(3) { listener.kick() }
        send(team, text("after the kicks"))
        until("the message") { host.texts().contains("after the kicks") }
        val dead = Host()
        val api = MatrixApi(MatrixSession("http://127.0.0.1:9", ana.id, "t"))
        val retrying = MatrixListener(api, dead)
        listeners.add(retrying)
        val thread = Thread { retrying.run() }.apply { start() }
        until("the retry") { ListenerState.RETRYING in dead.states }
        retrying.stop()
        thread.join(3000)
        assertFalse(thread.isAlive)
    }
}
