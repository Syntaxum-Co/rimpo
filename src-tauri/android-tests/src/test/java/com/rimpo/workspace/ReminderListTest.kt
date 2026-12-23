// SPDX-License-Identifier: AGPL-3.0-only
package com.rimpo.workspace

import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class ReminderListTest {
    private fun item(event: String, due: Long) =
        JSONObject().put("room_id", "!team").put("event_id", event).put("due_ts", due)

    private fun account(vararg items: JSONObject) =
        JSONObject().put("version", 1).put("items", JSONArray(items.toList()))

    private val named = Reminder("!team", "\$one", 200, "Team", "Message from Ana")

    @Test
    fun ringsOnceForWhatIsDue() {
        val list = ReminderList(100, listOf(Reminder("!a", "\$old", 90), named, Reminder("!a", "\$two", 300)))
        assertEquals(200L, list.next())
        assertEquals(emptyList<Reminder>(), list.due(199))
        assertEquals(listOf(named), list.due(200))
        // Off at the time: both are due once it is on again.
        assertEquals(2, list.due(1000).size)
        val rung = ReminderList.parse(list.seenTo(250).toJson(), 0)
        assertEquals(emptyList<Reminder>(), rung.due(299))
        assertEquals(300L, rung.next())
        assertNull(rung.seenTo(300).next())
    }

    @Test
    fun startsWithNothingMissed() {
        val first = ReminderList.parse(JSONObject().put("items", JSONArray().put(named.toJson())), 500)
        assertEquals(emptyList<Reminder>(), first.due(1000))
    }

    @Test
    fun followsTheAccount() {
        val list = ReminderList(100, listOf(named, Reminder("!a", "\$gone", 210)))
        val now = list.withAccount(account(item("\$one", 400), item("\$phone", 220)))
        assertEquals(listOf("\$one" to 400L, "\$phone" to 220L), now.items.map { it.event to it.due })
        assertEquals("Message from Ana", now.items[0].text)
        assertNull(now.items[1].title)
        assertEquals("reminder \$one|400", now.items[0].alert)
        assertEquals(0, list.withAccount(JSONObject()).items.size)
        assertEquals(2, list.withAccount(null).items.size)
        assertEquals(2, list.withAccount(account().put("version", 2)).items.size)
    }

    @Test
    fun leavesOutWhatIsNoReminder() {
        val broken = account(item("one", 1), item("\$one", 0), JSONObject()).apply {
            getJSONArray("items").put("text")
        }
        assertEquals(0, ReminderList(0, emptyList()).withAccount(broken).items.size)
    }
}
