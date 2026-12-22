// SPDX-License-Identifier: AGPL-3.0-only
package com.rimpo.workspace

import android.app.Activity
import android.content.ActivityNotFoundException
import android.content.Intent
import android.net.Uri
import android.provider.DocumentsContract
import android.util.Base64
import android.util.Log
import androidx.activity.ComponentActivity
import androidx.activity.result.contract.ActivityResultContracts
import androidx.webkit.JavaScriptReplyProxy
import java.io.OutputStream
import java.util.concurrent.Executors
import org.json.JSONException
import org.json.JSONObject

/**
 * Saves a file from the page where the person chooses, with the system's "Save to" screen. A
 * WebView does nothing with a page's downloads, and this way needs no storage permission.
 *
 * The page (src/app/plugins/android/files.ts) sends "open", waits for "ready", sends "chunk"
 * after "chunk", each answered by "ready", and "close", answered by "done". One file at a time:
 * a new "open" drops an unfinished one, such as after a page reload.
 */
class FileExport(private val activity: ComponentActivity) {
    private class Export(val id: Int, val reply: JavaScriptReplyProxy) {
        var uri: Uri? = null
        var output: OutputStream? = null
    }

    private val executor = Executors.newSingleThreadExecutor()
    // Only read and written on the main thread. An export's own fields belong to the executor.
    private var current: Export? = null
    private val mimePattern = Regex("^[A-Za-z0-9.+-]+/[A-Za-z0-9.+-]+$")

    // Registered while the activity is built, as Android requires.
    private val picker = activity.registerForActivityResult(
        ActivityResultContracts.StartActivityForResult()
    ) { result ->
        val uri = result.data?.data.takeIf { result.resultCode == Activity.RESULT_OK }
        val export = current
        when {
            export == null -> if (uri != null) executor.execute { delete(uri) }
            uri == null -> {
                current = null
                answer(export, "cancelled")
            }
            else -> work(export) {
                export.uri = uri
                export.output = activity.contentResolver.openOutputStream(uri)
                    ?: throw java.io.IOException("No output")
                "ready"
            }
        }
    }

    /** Runs on the main thread, for messages of the bundled page only. */
    fun handle(data: String?, reply: JavaScriptReplyProxy) {
        val json = try {
            JSONObject(data ?: return)
        } catch (e: JSONException) {
            return
        }
        val id = json.optInt("id")
        if (json.optString("type") == "open") {
            open(id, json, reply)
            return
        }
        val export = current?.takeIf { it.id == id } ?: return
        when (json.optString("type")) {
            "chunk" -> work(export) {
                val output = export.output ?: throw java.io.IOException("Not open")
                output.write(Base64.decode(json.getString("data"), Base64.DEFAULT))
                "ready"
            }
            "close" -> {
                current = null
                work(export) {
                    val output = export.output ?: throw java.io.IOException("Not open")
                    export.output = null
                    output.close()
                    "done"
                }
            }
            "abort" -> {
                current = null
                executor.execute { drop(export) }
            }
            else -> Unit
        }
    }

    private fun open(id: Int, json: JSONObject, reply: JavaScriptReplyProxy) {
        current?.let { old -> executor.execute { drop(old) } }
        val export = Export(id, reply)
        current = export
        val mime = json.optString("mime").takeIf { mimePattern.matches(it) }
        val intent = Intent(Intent.ACTION_CREATE_DOCUMENT)
            .addCategory(Intent.CATEGORY_OPENABLE)
            .setType(mime ?: "application/octet-stream")
            .putExtra(Intent.EXTRA_TITLE, json.optString("name").take(200).ifBlank { "file" })
        try {
            picker.launch(intent)
        } catch (e: ActivityNotFoundException) {
            current = null
            answer(export, "error")
        }
    }

    private fun work(export: Export, step: () -> String) = executor.execute {
        val state = try {
            step()
        } catch (e: Exception) {
            // The class only: a message could quote the file's name or place.
            Log.w("rimpo", "Saving a file failed: ${e.javaClass.simpleName}")
            drop(export)
            "error"
        }
        activity.runOnUiThread {
            if (state == "error" && current === export) current = null
            answer(export, state)
        }
    }

    /** Half a file is worse than none. */
    private fun drop(export: Export) {
        try {
            export.output?.close()
        } catch (e: Exception) {
            // It is deleted next.
        }
        export.output = null
        export.uri?.let { delete(it) }
        export.uri = null
    }

    private fun delete(uri: Uri) {
        try {
            DocumentsContract.deleteDocument(activity.contentResolver, uri)
        } catch (e: Exception) {
            Log.w("rimpo", "Could not remove an unfinished file: ${e.javaClass.simpleName}")
        }
    }

    private fun answer(export: Export, state: String) =
        export.reply.postMessage(JSONObject().put("id", export.id).put("state", state).toString())
}
