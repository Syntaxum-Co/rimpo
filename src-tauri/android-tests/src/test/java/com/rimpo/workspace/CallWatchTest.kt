// SPDX-License-Identifier: AGPL-3.0-only
package com.rimpo.workspace

import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class CallWatchTest {
    private val now = 1_000_000L
    private val watch = CallWatch("@ana:s") { now }
    private val room = "!r"

    private fun event(
        type: String, id: String, content: JSONObject, sender: String = "@bob:s", age: Long = 1_000
    ) = JSONObject().put("type", type).put("event_id", id).put("sender", sender)
        .put("content", content).put("origin_server_ts", now - age)
        .put("unsigned", JSONObject().put("age", age))

    private fun joins(id: String = "\$m", sender: String = "@bob:s", intent: String = "video") = event(
        "org.matrix.msc3401.call.member", id, JSONObject().put("m.call.intent", intent), sender
    )

    private fun leaves(sender: String = "@bob:s") =
        event("org.matrix.msc3401.call.member", "\$l", JSONObject(), sender)

    private fun about(id: String) = JSONObject().put(
        "m.relates_to", JSONObject().put("rel_type", "m.reference").put("event_id", id)
    )

    private fun rings(
        id: String = "\$n", age: Long = 1_000, type: String = "ring", lifetime: Long = 30_000,
        mentions: JSONObject = JSONObject().put("room", true)
    ) = event(
        "org.matrix.msc4075.rtc.notification", id,
        about("\$m").put("notification_type", type).put("lifetime", lifetime).put("m.mentions", mentions),
        age = age
    )

    private fun hidden(id: String = "\$n", of: String = "\$m") = event("m.room.encrypted", id, about(of))

    private fun look(
        vararg events: JSONObject, ringing: IncomingCall? = null, since: Long? = 0,
        direct: Boolean = true, muted: Boolean = false
    ) = watch.look(
        JSONObject().put(room, JSONObject().put("timeline", JSONArray(events.toList()))),
        ringing, since, if (direct) setOf(room) else emptySet(), if (muted) setOf(room) else emptySet()
    )

    private fun kinds(news: List<CallNews>) = news.map { it.kind }

    @Test
    fun ringsForAsLongAsTheCallerAsksFrom() {
        val call = look(joins(), rings(age = 5_000)).single()
        assertEquals(CallNews.Kind.RINGS, call.kind)
        assertEquals("\$n", call.call.event)
        assertEquals(now + 25_000, call.call.until)
        val long = look(rings(id = "\$2", age = 0, lifetime = 900_000)).single()
        assertEquals(now + 120_000, long.call.until)
    }

    @Test
    fun knowsACallInAnEncryptedRoomByWhatItRefersTo() {
        // Also when the two come apart.
        assertTrue(look(joins()).isEmpty())
        val call = look(hidden()).single()
        assertEquals(CallNews.Kind.RINGS, call.kind)
        assertTrue(call.call.video)
        assertTrue(look(hidden(id = "\$x", of = "\$poll")).isEmpty())
        assertEquals(listOf(CallNews.Kind.STARTED), kinds(look(hidden(id = "\$y"), direct = false)))
    }

    @Test
    fun leavesOutWhatIsNotForThisPerson() {
        assertTrue(look(joins(), rings(mentions = JSONObject())).isEmpty())
        assertTrue(look(joins(), rings(), muted = true).isEmpty())
        val named = JSONObject().put("user_ids", JSONArray().put("@ana:s"))
        assertEquals(1, look(rings(mentions = named)).size)
    }

    @Test
    fun saysWhatWasMissedOnlyOnce() {
        assertEquals(listOf(CallNews.Kind.MISSED), kinds(look(joins(), rings(age = 60_000))))
        assertTrue(look(joins(), rings(age = 60_000), since = now - 1_000).isEmpty())
        assertTrue(look(joins(), rings(age = 60_000), since = null).isEmpty())
        assertEquals(listOf(CallNews.Kind.MISSED), kinds(look(joins(), rings(), leaves())))
    }

    @Test
    fun stopsWhenAnsweredDeclinedOrGivenUp() {
        val call = look(joins(), rings()).single().call
        assertTrue(look(joins(), rings(), ringing = call).isEmpty())
        assertEquals(
            listOf(CallNews.Kind.ANSWERED), kinds(look(joins(sender = "@ana:s"), ringing = call))
        )
        val declined = event(CallWatch.DECLINE, "\$d", about("\$n"), "@ana:s")
        assertEquals(listOf(CallNews.Kind.ANSWERED), kinds(look(declined, ringing = call)))
        val hiddenDecline = event("m.room.encrypted", "\$d", about("\$n"), "@ana:s")
        assertEquals(listOf(CallNews.Kind.ANSWERED), kinds(look(hiddenDecline, ringing = call)))
        assertEquals(listOf(CallNews.Kind.MISSED), kinds(look(leaves(), ringing = call)))
        // Someone else leaves, or this person's own old membership ends.
        assertTrue(look(leaves("@carol:s"), leaves("@ana:s"), ringing = call).isEmpty())
        assertTrue(look(joins(), rings(), declined).isEmpty())
    }
}
