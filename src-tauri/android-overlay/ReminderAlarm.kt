// SPDX-License-Identifier: AGPL-3.0-only
package com.rimpo.workspace

import android.app.AlarmManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.os.Build
import android.util.Log
import java.io.IOException
import org.json.JSONArray
import org.json.JSONException
import org.json.JSONObject

/** Rings for reminders with an alarm of the system, which needs neither the page nor the service. */
object ReminderAlarm {
    // The page, if it runs, is first: then this finds the reminder already shown.
    private const val AFTER_MS = 3_000L
    private const val TIMEOUT_MS = 6_000

    /** What the page shows, or nothing when notifications are off. */
    fun fromPage(context: Context, items: JSONArray?) = change(context) { list ->
        ReminderList(list.since, ReminderList.parse(JSONObject().put("items", items), 0).items)
    }

    fun fromAccount(context: Context, content: JSONObject) =
        change(context) { it.withAccount(content) }

    private fun change(context: Context, change: (ReminderList) -> ReminderList) {
        BackgroundStore(context.noBackupFilesDir).changeReminders {
            change(ReminderList.parse(it, System.currentTimeMillis())).toJson()
        }
        schedule(context)
    }

    /** Also after a restart, which forgets alarms. */
    fun schedule(context: Context) {
        val alarms = context.getSystemService(AlarmManager::class.java)
        val intent = PendingIntent.getBroadcast(
            context, 0, Intent(context, ReminderReceiver::class.java),
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
        )
        val stored = BackgroundStore(context.noBackupFilesDir).reminders()
        val next = ReminderList.parse(stored, System.currentTimeMillis()).next()
            ?: return alarms.cancel(intent)
        val at = next + AFTER_MS
        // Android allows the exact kind to an app that may use the battery freely. The other one
        // can come some minutes late.
        val exact = Build.VERSION.SDK_INT < 31 || alarms.canScheduleExactAlarms()
        try {
            if (exact) return alarms.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, intent)
        } catch (e: SecurityException) {
            Log.i("rimpo", "Exact alarm refused")
        }
        alarms.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, intent)
    }

    /** Shows what is due, unless it was done or removed on another device meanwhile. */
    fun ring(context: Context) {
        val store = BackgroundStore(context.noBackupFilesDir)
        val now = System.currentTimeMillis()
        val stored = ReminderList.parse(store.reminders(), now)
        val session = SyncService.session(context)
        var content: JSONObject? = null
        if (session != null && stored.due(now).isNotEmpty()) {
            val api = MatrixApi(session, TIMEOUT_MS)
            content = try {
                api.get("/_matrix/client/v3/user/${MatrixApi.segment(api.userId)}/account_data/${ReminderList.EVENT}")
            } catch (e: MatrixError) {
                when {
                    e.code == "M_UNKNOWN_TOKEN" -> return
                    e.status == 404 -> JSONObject()
                    else -> null
                }
            } catch (e: IOException) {
                // Offline it still reminds.
                null
            }
            stored.withAccount(content).due(now).forEach { show(context, api, store.words(), it, content != null) }
        }
        store.changeReminders {
            ReminderList.parse(it, now).withAccount(content).seenTo(now).toJson()
        }
        schedule(context)
    }

    private fun show(
        context: Context, api: MatrixApi, words: AlertWords, reminder: Reminder, online: Boolean
    ) {
        var title = reminder.title
        var text = reminder.text
        if (online) {
            val path = "/_matrix/client/v3/rooms/${MatrixApi.segment(reminder.room)}"
            try {
                val event = api.get("$path/event/${MatrixApi.segment(reminder.event)}")
                if (event.optJSONObject("unsigned")?.has("redacted_because") == true) return
                val sender = event.optString("sender")
                if (text == null && sender.isNotEmpty()) {
                    val name = field(api, "$path/state/m.room.member/${MatrixApi.segment(sender)}", "displayname")
                    text = words.reminderFrom(name ?: sender.removePrefix("@").substringBefore(':'))
                }
                if (title == null) title = field(api, "$path/state/m.room.name/", "name")
            } catch (e: MatrixError) {
                // The message is gone, or the person left the room.
                if (e.status == 403 || e.status == 404) return
            } catch (e: IOException) {
                Log.i("rimpo", "Reminder without names: ${e.javaClass.simpleName}")
            }
        }
        val line = AlertLine(
            reminder.alert, words.reminder, text ?: words.reminderMessage, System.currentTimeMillis()
        )
        Notifier(context).show(
            RoomAlert(reminder.room, title ?: "Rimpo", reminder.direct, listOf(line), false),
            fromPage = false
        )
    }

    private fun field(api: MatrixApi, path: String, name: String): String? = try {
        val value = api.get(path)
        if (value.isNull(name)) null else value.optString(name).trim().ifEmpty { null }
    } catch (e: MatrixError) {
        null
    }
}

class ReminderReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        // Android keeps the phone awake until this is finished.
        val pending = goAsync()
        Thread {
            try {
                ReminderAlarm.ring(context.applicationContext)
            } catch (e: JSONException) {
                Log.w("rimpo", "Reminder failed: ${e.javaClass.simpleName}")
            } finally {
                pending.finish()
            }
        }.start()
    }
}
