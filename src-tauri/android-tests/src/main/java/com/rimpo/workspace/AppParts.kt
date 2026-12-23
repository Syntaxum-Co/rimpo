// SPDX-License-Identifier: AGPL-3.0-only
// What the copied files expect of the rest of the app, which needs Tauri's generated project.
package com.rimpo.workspace

import android.app.Activity

class MainActivity : Activity() {
    val pageWake = PageWake(this)

    override fun onStart() {
        super.onStart()
        current = this
        pageWake.onStart()
    }

    override fun onStop() {
        pageWake.onStop()
        super.onStop()
    }

    @Suppress("UNUSED_PARAMETER")
    fun runNotificationAction(room: String, text: String?, release: () -> Unit): Boolean = false

    companion object {
        var current: MainActivity? = null
    }
}

object SharedContent {
    const val EXTRA_DRAFT = "rimpo_draft"
}
