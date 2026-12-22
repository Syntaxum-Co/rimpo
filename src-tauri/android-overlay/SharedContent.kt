// SPDX-License-Identifier: AGPL-3.0-only
package com.rimpo.workspace

import android.content.ContentResolver
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.provider.OpenableColumns
import android.util.Base64
import android.util.Log
import androidx.webkit.JavaScriptReplyProxy
import java.io.InputStream
import java.util.concurrent.Executors
import org.json.JSONArray
import org.json.JSONException
import org.json.JSONObject

/**
 * What another app shares with rimpo, kept until the page takes it.
 *
 * The page (src/app/plugins/android/share.ts) sends "take" and gets the text and the files' names,
 * then "read" for each file, over and over, until "end". Nothing is copied to storage and nothing
 * is read before the person has picked a room. The page shows what it got in the composer; it never
 * sends by itself.
 */
class SharedContent(private val context: Context) {
    private class SharedFile(val uri: Uri, val name: String, val mime: String, val size: Long) {
        var input: InputStream? = null
    }

    private class Share(val id: Int, val text: String?, val room: String?, val files: List<SharedFile>)

    private val executor = Executors.newSingleThreadExecutor()
    private val main = Handler(Looper.getMainLooper())
    // Only read and written on the main thread. A file's stream belongs to the executor.
    private var current: Share? = null
    private var lastId = 0
    private val mimePattern = Regex("^[A-Za-z0-9.+-]+/[A-Za-z0-9.+-]+$")
    // A multiple of 3, so every chunk but the last is base64 without padding.
    private val chunkBytes = 3 * 256 * 1024
    private val maxText = 60_000
    private val maxFiles = 100

    /** Keeps the content of a share intent, or a reply that could not be sent. False if it has none. */
    fun offer(intent: Intent?): Boolean {
        if (intent == null) return false
        // Opened again from the recent apps: Android repeats the old intent.
        if (intent.flags and Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY != 0) return false
        val draft = intent.getStringExtra(EXTRA_DRAFT)
        if (draft != null) return keep(draft, roomOf(intent), emptyList())
        val uris = when (intent.action) {
            Intent.ACTION_SEND -> listOfNotNull(streamOf(intent))
            Intent.ACTION_SEND_MULTIPLE -> streamsOf(intent)
            else -> return false
        }
        return keep(textOf(intent), null, uris.filter { isForeign(it) }.take(maxFiles))
    }

    private fun keep(text: String?, room: String?, uris: List<Uri>): Boolean {
        val words = text?.trim()?.take(maxText)?.ifBlank { null }
        if (words == null && uris.isEmpty()) return false
        current?.let { close(it) }
        lastId += 1
        current = Share(lastId, words, room, uris.map { describe(it) })
        return true
    }

    private fun textOf(intent: Intent): String? {
        val text = intent.getCharSequenceExtra(Intent.EXTRA_TEXT)?.toString()
        val subject = intent.getCharSequenceExtra(Intent.EXTRA_SUBJECT)?.toString()
        // Browsers send the page's title as the subject and its address as the text.
        return if (text != null && !subject.isNullOrBlank() && !text.contains(subject)) {
            "$subject\n$text"
        } else {
            text ?: subject
        }
    }

    @Suppress("DEPRECATION")
    private fun streamOf(intent: Intent): Uri? =
        if (Build.VERSION.SDK_INT >= 33) {
            intent.getParcelableExtra(Intent.EXTRA_STREAM, Uri::class.java)
        } else {
            intent.getParcelableExtra(Intent.EXTRA_STREAM) as? Uri
        }

    @Suppress("DEPRECATION")
    private fun streamsOf(intent: Intent): List<Uri> {
        val list = if (Build.VERSION.SDK_INT >= 33) {
            intent.getParcelableArrayListExtra(Intent.EXTRA_STREAM, Uri::class.java)
        } else {
            intent.getParcelableArrayListExtra<Uri>(Intent.EXTRA_STREAM)
        }
        return list.orEmpty().filterNotNull()
    }

    /**
     * Only another app's content. A path, or an address of rimpo's own provider, would have rimpo
     * read its private files for whoever sent the intent.
     */
    private fun isForeign(uri: Uri): Boolean {
        if (uri.scheme != ContentResolver.SCHEME_CONTENT) return false
        // "10@authority" names another Android user's provider; the part after it is the authority.
        val authority = uri.authority?.substringAfterLast('@') ?: return false
        return authority != context.packageName && !authority.startsWith("${context.packageName}.")
    }

    private fun describe(uri: Uri): SharedFile {
        var name: String? = null
        var size = -1L
        var mime: String? = null
        try {
            mime = context.contentResolver.getType(uri)
            context.contentResolver.query(
                uri, arrayOf(OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE), null, null, null
            )?.use { row ->
                if (row.moveToFirst()) {
                    val nameAt = row.getColumnIndex(OpenableColumns.DISPLAY_NAME)
                    val sizeAt = row.getColumnIndex(OpenableColumns.SIZE)
                    if (nameAt >= 0) name = row.getString(nameAt)
                    if (sizeAt >= 0 && !row.isNull(sizeAt)) size = row.getLong(sizeAt)
                }
            }
        } catch (e: Exception) {
            // The class only: a message could quote the file's name or place.
            Log.w("rimpo", "Could not describe a shared file: ${e.javaClass.simpleName}")
        }
        return SharedFile(
            uri,
            name?.take(200)?.ifBlank { null } ?: "file",
            mime?.takeIf { mimePattern.matches(it) } ?: "application/octet-stream",
            size
        )
    }

    /** Runs on the main thread, for messages of the bundled page only. */
    fun handle(data: String?, reply: JavaScriptReplyProxy) {
        val json = try {
            JSONObject(data ?: return)
        } catch (e: JSONException) {
            return
        }
        val request = json.optInt("request")
        fun answer(message: JSONObject) = reply.postMessage(message.put("request", request).toString())

        val share = current
        if (json.optString("type") == "take") {
            answer(if (share == null) JSONObject() else JSONObject().put("share", describe(share)))
            return
        }
        if (share == null || share.id != json.optInt("id")) {
            if (json.optString("type") == "read") answer(JSONObject().put("state", "error"))
            return
        }
        when (json.optString("type")) {
            "read" -> {
                val file = share.files.getOrNull(json.optInt("file", -1))
                if (file == null) answer(JSONObject().put("state", "error"))
                else executor.execute {
                    // Read again from the start, after an earlier try stopped half way.
                    if (json.optBoolean("first")) closeFile(file)
                    val message = read(file)
                    main.post { answer(message) }
                }
            }
            "drop" -> {
                current = null
                close(share)
            }
            else -> Unit
        }
    }

    private fun describe(share: Share): JSONObject = JSONObject()
        .put("id", share.id)
        .put("text", share.text ?: JSONObject.NULL)
        .put("room", share.room ?: JSONObject.NULL)
        .put("files", JSONArray(share.files.map {
            JSONObject().put("name", it.name).put("mime", it.mime).put("size", it.size)
        }))

    private fun read(file: SharedFile): JSONObject = try {
        val input = file.input ?: context.contentResolver.openInputStream(file.uri)
            ?.also { file.input = it } ?: throw java.io.IOException("No input")
        val buffer = ByteArray(chunkBytes)
        var filled = 0
        while (filled < buffer.size) {
            val count = input.read(buffer, filled, buffer.size - filled)
            if (count < 0) break
            filled += count
        }
        if (filled == 0) {
            input.close()
            file.input = null
            JSONObject().put("state", "end")
        } else {
            JSONObject().put("state", "data")
                .put("data", Base64.encodeToString(buffer, 0, filled, Base64.NO_WRAP))
        }
    } catch (e: Exception) {
        Log.w("rimpo", "Reading a shared file failed: ${e.javaClass.simpleName}")
        closeFile(file)
        JSONObject().put("state", "error")
    }

    private fun close(share: Share) = executor.execute { share.files.forEach { closeFile(it) } }

    private fun closeFile(file: SharedFile) {
        try {
            file.input?.close()
        } catch (e: Exception) {
            // Only reading: nothing is lost.
        }
        file.input = null
    }

    companion object {
        /** A reply typed in a notification that could not be sent; it goes to the composer. */
        const val EXTRA_DRAFT = "rimpo_draft"
    }
}
