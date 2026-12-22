// SPDX-License-Identifier: AGPL-3.0-only
package com.rimpo.workspace

import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Typeface
import android.util.Log
import androidx.core.content.pm.ShortcutInfoCompat
import androidx.core.content.pm.ShortcutManagerCompat
import androidx.core.graphics.drawable.IconCompat
import org.json.JSONArray

/** The recent conversations shown when the app's icon is held. The page chooses them. */
object RoomShortcuts {
    private const val MAX = 4
    // An adaptive icon is 108 dp; launchers show the middle 72.
    private const val ICON_PX = 324

    fun publish(context: Context, rooms: JSONArray?) {
        val shortcuts = (0 until (rooms?.length() ?: 0)).mapNotNull { index ->
            val json = rooms?.optJSONObject(index) ?: return@mapNotNull null
            val name = json.optString("name").trim().ifBlank { return@mapNotNull null }
            val room = roomOf(Intent().putExtra(EXTRA_ROOM, json.optString("room")))
                ?: return@mapNotNull null
            ShortcutInfoCompat.Builder(context, room)
                .setShortLabel(name.take(30))
                .setLongLabel(name.take(60))
                .setIcon(IconCompat.createWithAdaptiveBitmap(icon(json.optString("initial"))))
                .setIntent(
                    Intent(Intent.ACTION_VIEW)
                        .setClass(context, MainActivity::class.java)
                        .putExtra(EXTRA_ROOM, room)
                )
                .setRank(index)
                .build()
        }.take(MAX)
        attempt { ShortcutManagerCompat.setDynamicShortcuts(context, shortcuts) }
    }

    /** Signed out: the names of the rooms leave the launcher. */
    fun clear(context: Context) = attempt { ShortcutManagerCompat.removeAllDynamicShortcuts(context) }

    private fun attempt(step: () -> Unit) = try {
        step()
    } catch (e: RuntimeException) {
        // Some launchers and locked profiles refuse; the app works the same without shortcuts.
        Log.w("rimpo", "Shortcuts not updated: ${e.javaClass.simpleName}")
        Unit
    }

    private fun icon(initial: String): Bitmap {
        val bitmap = Bitmap.createBitmap(ICON_PX, ICON_PX, Bitmap.Config.ARGB_8888)
        val canvas = Canvas(bitmap)
        canvas.drawColor(Color.rgb(24, 44, 56))
        val paint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.rgb(139, 212, 186)
            textAlign = Paint.Align.CENTER
            textSize = ICON_PX * 0.34f
            typeface = Typeface.DEFAULT_BOLD
        }
        val middle = ICON_PX / 2f
        canvas.drawText(initial.take(4), middle, middle - (paint.ascent() + paint.descent()) / 2, paint)
        return bitmap
    }
}
