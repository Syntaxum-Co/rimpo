// SPDX-License-Identifier: AGPL-3.0-only
package com.rimpo.workspace

import java.io.File
import java.io.IOException
import java.io.RandomAccessFile
import org.json.JSONArray
import org.json.JSONException
import org.json.JSONObject

/**
 * What the app's two processes share about notifications: the page's choices and words, how the
 * listening goes, which events were already shown, the call that rings, and the reminders to come. No message text
 * and no access token.
 *
 * Preferences would not do: Android keeps a copy of them in each process.
 */
class BackgroundStore(private val directory: File) {
    private val config = File(directory, "background-config.json")
    private val state = File(directory, "background-state.json")
    private val shown = File(directory, "background-shown.json")
    private val reminders = File(directory, "background-reminders.json")
    private val call = File(directory, "background-call.json")

    fun config(): JSONObject = read(config)

    fun enabled(): Boolean = config().optBoolean("enabled")

    fun words(): AlertWords = AlertWords(config().optJSONObject("words") ?: JSONObject())

    fun saveConfig(json: JSONObject) = write(config, json)

    fun state(): JSONObject = read(state)

    fun saveState(json: JSONObject) = write(state, json)

    /** Forgets the account. The page writes its choices again after the next sign-in. */
    fun clear() = exclusive {
        config.delete()
        state.delete()
        shown.delete()
        reminders.delete()
        call.delete()
    }

    /** The call that rings, for the page to go on with. */
    fun call(): JSONObject = read(call)

    fun saveCall(json: JSONObject) = exclusive { write(call, json) }

    fun clearCall() = exclusive { call.delete() }

    fun reminders(): JSONObject = read(reminders)

    fun changeReminders(change: (JSONObject) -> JSONObject) =
        exclusive { write(reminders, change(read(reminders))) }

    fun lastSeen(user: String): Long? = read(shown).takeIf { it.optString("user") == user && it.has("since") }
        ?.optLong("since")

    fun saveLastSeen(user: String, since: Long) = exclusive {
        val json = read(shown)
        // Another account's events never come back.
        if (json.optString("user") != user) json.remove("events")
        write(shown, json.put("user", user).put("since", since))
    }

    /**
     * Keeps the event and says whether it was new. Both processes hear about most messages; this
     * lets only the first one make a sound.
     */
    fun claim(event: String): Boolean = exclusive {
        val json = read(shown)
        val events = json.optJSONArray("events") ?: JSONArray()
        val known = (0 until events.length()).map { events.optString(it) }
        if (event in known) false
        else {
            write(shown, json.put("events", JSONArray((known + event).takeLast(MAX_SHOWN))))
            true
        }
    }

    private fun read(file: File): JSONObject = try {
        JSONObject(file.readText())
    } catch (e: IOException) {
        JSONObject()
    } catch (e: JSONException) {
        JSONObject()
    }

    /** Replaced in one step, so the other process never reads half of it. */
    private fun write(file: File, json: JSONObject) {
        val next = File.createTempFile(file.name, null, directory)
        next.writeText(json.toString())
        if (!next.renameTo(file)) next.delete()
    }

    private fun <T> exclusive(block: () -> T): T = synchronized(PROCESS) {
        RandomAccessFile(File(directory, "background.lock"), "rw").use { file ->
            file.channel.lock().use { block() }
        }
    }

    private companion object {
        const val MAX_SHOWN = 300
        val PROCESS = Any()
    }
}
