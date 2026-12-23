// SPDX-License-Identifier: AGPL-3.0-only
package com.rimpo.workspace

import android.app.Activity
import android.util.Log
import app.tauri.annotation.Command
import app.tauri.annotation.TauriPlugin
import app.tauri.plugin.Invoke
import app.tauri.plugin.JSObject
import app.tauri.plugin.Plugin
import java.util.concurrent.Executors

/** Called from src/session/android.rs, never from the page. */
@TauriPlugin
class SecureSessionPlugin(private val activity: Activity) : Plugin(activity) {
    private val vault = SessionVault(activity.noBackupFilesDir)
    // The Keystore can take a while; keep it off the main thread, one operation at a time.
    private val executor = Executors.newSingleThreadExecutor()

    @Command
    fun load(invoke: Invoke) = run(invoke) {
        JSObject().apply { put("session", vault.load()) }
    }

    @Command
    fun save(invoke: Invoke) = run(invoke) {
        vault.save(invoke.getArgs().getString("session"))
        BackgroundSync.refresh(activity, reload = true)
        null
    }

    @Command
    fun clear(invoke: Invoke) = run(invoke) {
        vault.clear()
        BackgroundSync.stop(activity)
        null
    }

    private fun run(invoke: Invoke, operation: () -> JSObject?) {
        executor.execute {
            try {
                val result = operation()
                if (result == null) invoke.resolve() else invoke.resolve(result)
            } catch (e: Exception) {
                // The class only: a message could quote what was being stored.
                Log.w("rimpo", "Secure session ${invoke.command} failed: ${e.javaClass.simpleName}")
                invoke.reject("unavailable")
            }
        }
    }
}
