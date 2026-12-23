// SPDX-License-Identifier: AGPL-3.0-only
package com.rimpo.workspace

import android.Manifest
import android.app.ActivityManager
import android.app.NotificationManager
import android.content.Context
import android.content.Intent
import android.os.Build
import android.os.Process
import android.os.SystemClock
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import java.net.HttpURLConnection
import java.net.URL
import java.util.UUID
import org.json.JSONArray
import org.json.JSONObject
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Assume.assumeTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith

/** Messages as Android's own notifications, with the app out of sight, asleep and killed. */
@RunWith(AndroidJUnit4::class)
class SyncServiceTest {
    private val instrumentation = InstrumentationRegistry.getInstrumentation()
    private val context: Context = instrumentation.targetContext
    private val base = InstrumentationRegistry.getArguments().getString("homeserver").orEmpty()
    private val manager = context.getSystemService(NotificationManager::class.java)
    private val store = BackgroundStore(context.noBackupFilesDir)
    private val vault = SessionVault(context.noBackupFilesDir)
    private lateinit var ana: Pair<String, String>
    private lateinit var bob: Pair<String, String>
    private lateinit var room: String

    private fun call(method: String, path: String, token: String?, body: JSONObject): JSONObject {
        val connection = URL("$base/_matrix/client/v3$path").openConnection() as HttpURLConnection
        connection.requestMethod = method
        token?.let { connection.setRequestProperty("Authorization", "Bearer $it") }
        connection.doOutput = true
        connection.setRequestProperty("Content-Type", "application/json")
        connection.outputStream.use { it.write(body.toString().toByteArray()) }
        check(connection.responseCode == 200) { "$path: ${connection.responseCode}" }
        return JSONObject(connection.inputStream.reader().readText())
    }

    private fun register(name: String): Pair<String, String> {
        val answer = call(
            "POST", "/register", null, JSONObject()
                .put("username", "$name-${UUID.randomUUID().toString().take(8)}")
                .put("password", UUID.randomUUID().toString())
                .put("auth", JSONObject().put("type", "m.login.dummy"))
        )
        return answer.getString("user_id") to answer.getString("access_token")
    }

    private fun send(body: String): String = call(
        "PUT", "/rooms/$room/send/m.room.message/${UUID.randomUUID()}", bob.second,
        JSONObject().put("msgtype", "m.text").put("body", body)
    ).getString("event_id")

    private fun shell(command: String): String =
        instrumentation.uiAutomation.executeShellCommand(command).use {
            android.os.ParcelFileDescriptor.AutoCloseInputStream(it).reader().readText()
        }

    private fun until(what: String, seconds: Int = 30, condition: () -> Boolean) {
        val end = SystemClock.elapsedRealtime() + seconds * 1000
        while (!condition()) {
            check(SystemClock.elapsedRealtime() < end) {
                "Waited too long: $what. State ${store.state()}, shown ${shown()}"
            }
            Thread.sleep(100)
        }
    }

    /** The texts of the room's notification, or null when there is none. */
    private fun shown(): List<String>? = manager.activeNotifications
        .mapNotNull { it.notification.extras.getString(Notifier.EXTRA_STATE) }
        .map { JSONObject(it) }.find { it.getString("room") == room }
        ?.getJSONArray("lines")?.let { lines ->
            (0 until lines.length()).map { lines.getJSONObject(it).getString("text") }
        }

    private fun syncProcess(): Int? = context.getSystemService(ActivityManager::class.java)
        .runningAppProcesses.find { it.processName.endsWith(":sync") }?.pid

    private fun open() {
        context.startActivity(
            Intent(context, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        )
        instrumentation.waitForIdleSync()
    }

    private fun home() {
        shell("input keyevent KEYCODE_HOME")
        Thread.sleep(1500)
    }

    @Before
    fun signIn() {
        assumeTrue("Set RIMPO_TEST_HOMESERVER", base.isNotEmpty())
        if (Build.VERSION.SDK_INT >= 33) {
            instrumentation.uiAutomation.grantRuntimePermission(
                context.packageName, Manifest.permission.POST_NOTIFICATIONS
            )
        }
        ana = register("ana")
        bob = register("bob")
        room = call(
            "POST", "/createRoom", bob.second,
            JSONObject().put("name", "Team").put("invite", JSONArray().put(ana.first))
        ).getString("room_id")
        call("POST", "/join/$room", ana.second, JSONObject())
        vault.save(
            JSONObject().put("baseUrl", base).put("userId", ana.first).put("deviceId", "D")
                .put("accessToken", ana.second).toString()
        )
        Notifier(context).createChannels()
        store.saveConfig(
            JSONObject().put("enabled", true).put(
                "words", JSONObject().put("reply", "Reply").put("read", "Mark as read")
                    .put("replyFailed", "Not sent").put("readFailed", "Not marked")
                    .put("reminderFrom", "Reminds of %1\$s")
                    .put("incomingVideo", "Incoming video call").put("missedCall", "Missed call")
            )
        )
        open()
        BackgroundSync.refresh(context, reload = true)
        home()
        until("the service connects") { store.state().optString("state") == "connected" }
        until("the first look") { store.lastSeen(ana.first) != null }
    }

    @After
    fun signOut() {
        shell("dumpsys deviceidle unforce")
        shell("dumpsys battery reset")
        BackgroundSync.stop(context)
        until("the service ends") {
            manager.activeNotifications.none { it.id == Notifier.BACKGROUND_ID }
        }
        manager.cancelAll()
        store.clear()
        vault.clear()
    }

    @Test
    fun showsAMessageAndTakesItAwayOnceRead() {
        send("first")
        until("the first message") { shown() == listOf("first") }
        val event = send("second")
        until("both messages") { shown() == listOf("first", "second") }
        val posted = manager.activeNotifications.first { it.id == roomNotificationId(room) }.notification
        assertEquals(Notifier.BACKGROUND_CHANNEL, manager.activeNotifications
            .first { it.id == Notifier.BACKGROUND_ID }.notification.channelId)
        assertEquals(MESSAGES_CHANNEL, posted.channelId)
        assertEquals(2, posted.actions.size)

        // The page repeats what it can read better, and asks for no second sound.
        val better = AlertLine(event, "Bob", "second, decrypted", System.currentTimeMillis())
        Notifier(context).show(RoomAlert(room, "Team", false, listOf(better), false), fromPage = true)
        until("the page's text") { shown() == listOf("first", "second, decrypted") }

        call("POST", "/rooms/$room/receipt/m.read/$event", ana.second, JSONObject())
        until("the room to be cleared") { shown() == null }
        Notifier(context).show(RoomAlert(room, "Team", false, listOf(better), false), fromPage = true)
        Thread.sleep(1000)
        assertNull(shown())
    }

    @Test
    fun leavesMessagesToThePageWhileItIsOnScreen() {
        open()
        Thread.sleep(1500)
        val seen = send("on screen")
        Thread.sleep(3000)
        assertNull(shown())
        Notifier(context).seen(seen)
        home()
        send("afterwards")
        until("the message sent afterwards") { shown() == listOf("afterwards") }
    }

    @Test
    fun comesBackWhenItsProcessIsKilled() {
        val before = syncProcess()
        assertNotEquals(null, before)
        assertNotEquals(Process.myPid(), before)
        Process.killProcess(before!!)
        send("while it was dead")
        until("the service to start again", 60) { shown() == listOf("while it was dead") }
        assertNotEquals(before, syncProcess())
    }

    @Test
    fun receivesWhileThePhoneSleeps() {
        shell("dumpsys battery unplug")
        shell("input keyevent KEYCODE_SLEEP")
        assertTrue(shell("dumpsys deviceidle force-idle").contains("idle"))
        send("in Doze")
        until("the message in Doze") { shown() == listOf("in Doze") }
        shell("input keyevent KEYCODE_WAKEUP")
    }

    /** Sets the account's reminders and tells the app, as the page does. */
    private fun remind(vararg reminders: Reminder) {
        call(
            "PUT", "/user/${ana.first}/account_data/${ReminderList.EVENT}", ana.second,
            JSONObject().put("version", 1).put(
                "items", JSONArray(reminders.map {
                    JSONObject().put("room_id", it.room).put("event_id", it.event).put("due_ts", it.due)
                })
            )
        )
        ReminderAlarm.fromPage(context, JSONArray(reminders.map { it.toJson() }))
    }

    @Test
    fun remindsOnTimeWithoutTheServiceAndThePhoneAsleep() {
        // What allowing free use of the battery does: Android then grants exact alarms.
        shell("dumpsys deviceidle whitelist +${context.packageName}")
        try {
            val first = send("remind me")
            until("the message") { shown() != null }
            manager.cancelAll()
            BackgroundSync.stop(context)
            val due = System.currentTimeMillis() + 8_000
            remind(Reminder(room, first, due, "Team", "Message from Bob"))
            syncProcess()?.let { Process.killProcess(it) }
            shell("dumpsys battery unplug")
            shell("input keyevent KEYCODE_SLEEP")
            shell("dumpsys deviceidle force-idle")
            until("the reminder") { shown() == listOf("Message from Bob") }
            val late = System.currentTimeMillis() - due
            assertTrue("$late ms late", late in 0..15_000)
            shell("input keyevent KEYCODE_WAKEUP")
        } finally {
            shell("dumpsys deviceidle whitelist -${context.packageName}")
        }
    }

    @Test
    fun remindsOfWhatAnotherDeviceSetAndNotOfWhatItRemoved() {
        shell("dumpsys deviceidle whitelist +${context.packageName}")
        try {
            val event = send("remind me")
            until("the message") { shown() != null }
            // Only the account knows the first one, and only this phone the second.
            val soon = System.currentTimeMillis() + 6_000
            remind(Reminder(room, event, soon))
            ReminderAlarm.fromPage(
                context, JSONArray().put(Reminder(room, "\$gone", soon, "Team", "gone").toJson())
            )
            manager.cancelAll()
            until("the reminder with the name of who wrote") {
                shown()?.any { it == "Reminds of ${bob.first.drop(1).substringBefore(':')}" } == true
            }
            assertFalse(shown().orEmpty().contains("gone"))
        } finally {
            shell("dumpsys deviceidle whitelist -${context.packageName}")
        }
    }

    /** Bob calls; the event that rings. */
    private fun ring(lifetime: Int): String {
        val member = call(
            "PUT", "/rooms/$room/state/org.matrix.msc3401.call.member/_${bob.first}_B", bob.second,
            JSONObject().put("application", "m.call").put("m.call.intent", "video")
        ).getString("event_id")
        return call(
            "PUT", "/rooms/$room/send/org.matrix.msc4075.rtc.notification/${UUID.randomUUID()}", bob.second,
            JSONObject().put("notification_type", "ring").put("m.call.intent", "video")
                .put("sender_ts", System.currentTimeMillis()).put("lifetime", lifetime)
                .put("m.mentions", JSONObject().put("room", true).put("user_ids", JSONArray()))
                .put("m.relates_to", JSONObject().put("rel_type", "m.reference").put("event_id", member))
        ).getString("event_id")
    }

    private fun ringing() = manager.activeNotifications.find { it.id == Notifier.CALL_ID }?.notification

    private fun callScreen() = shell("dumpsys activity activities").lines()
        .any { it.contains("ResumedActivity") && it.contains("IncomingCallActivity") }

    /** CI keeps what is in this folder. */
    private fun photo(name: String) {
        Thread.sleep(1500)
        shell("mkdir -p /sdcard/Download/rimpo")
        shell("screencap -p /sdcard/Download/rimpo/$name.png")
    }

    @Test
    fun ringsWithTheAppOutOfSightAndTellsTheCallerOfADecline() {
        val event = ring(60_000)
        until("the ring") { ringing() != null }
        val notification = ringing()!!
        assertEquals(Notifier.CALLS_CHANNEL, notification.channelId)
        assertNotEquals(null, notification.fullScreenIntent)
        assertNotEquals(0, notification.flags and android.app.Notification.FLAG_INSISTENT)
        photo("call-heads-up")
        assertEquals(event, store.call().getString("event"))
        context.sendBroadcast(declineIntent(context, IncomingCall(room, event, bob.first, true, 0)))
        until("the ring to stop") { ringing() == null }
        until("the decline to reach the caller") {
            val url = URL("$base/_matrix/client/v3/rooms/$room/messages?dir=b&limit=5")
            val connection = url.openConnection() as HttpURLConnection
            connection.setRequestProperty("Authorization", "Bearer ${bob.second}")
            val events = JSONObject(connection.inputStream.reader().readText()).getJSONArray("chunk")
            (0 until events.length()).map { events.getJSONObject(it) }
                .any { it.getString("type") == CallWatch.DECLINE && CallWatch.reference(it) == event }
        }
        assertNull("a declined call is not a missed one", shown())
    }

    @Test
    fun ringsOverTheLockAndSaysWhatWasMissed() {
        shell("locksettings set-disabled false")
        shell("input keyevent KEYCODE_SLEEP")
        Thread.sleep(2000)
        ring(20_000)
        until("the call's own screen") { callScreen() }
        photo("call-over-lock")
        until("the ring to run out", 40) { ringing() == null }
        until("the missed call") { shown() == listOf("Missed call") }
        until("the screen to go") { !callScreen() }
        shell("input keyevent KEYCODE_WAKEUP")
        shell("wm dismiss-keyguard")
    }

    @Test
    fun leavesTheRingToThePageOnceTheAppIsOpened() {
        val event = ring(60_000)
        until("the ring") { ringing() != null }
        open()
        until("the ring to stop") { ringing() == null }
        // For the page, which MainActivity gives it to.
        assertEquals(event, store.call().getString("event"))
        Ringing.done(context, event)
        store.clearCall()
        home()
        Thread.sleep(4000)
        assertNull(ringing())
        assertNull(shown())
    }

    @Test
    fun stopsForGoodWhenTheTokenIsRefused() {
        call("POST", "/logout", ana.second, JSONObject())
        // The homeserver lets the open request run to its end; coming back makes a new one.
        open()
        home()
        until("the service to notice") { store.state().optString("state") == "signed_out" }
        until("the service to end") {
            manager.activeNotifications.none { it.id == Notifier.BACKGROUND_ID }
        }
        assertFalse(BackgroundSync.wanted(context))
        assertEquals(1, manager.activeNotifications.size)
    }
}
