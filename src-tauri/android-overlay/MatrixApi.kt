// SPDX-License-Identifier: AGPL-3.0-only
package com.rimpo.workspace

import java.io.ByteArrayOutputStream
import java.io.IOException
import java.io.InputStream
import java.net.HttpURLConnection
import java.net.URL
import java.net.URLEncoder
import org.json.JSONException
import org.json.JSONObject

/** The signed-in session as src/session/mod.rs stores it. Not a data class: that would print the token. */
class MatrixSession(val baseUrl: String, val userId: String, val accessToken: String) {
    companion object {
        fun parse(stored: String): MatrixSession? = try {
            val json = JSONObject(stored)
            MatrixSession(
                json.getString("baseUrl").trimEnd('/'),
                json.getString("userId"),
                json.getString("accessToken")
            )
        } catch (e: JSONException) {
            null
        }
    }
}

/** The homeserver's refusal. The message holds no address, token or content. */
class MatrixError(val status: Int, val code: String, val retryAfterMs: Long) :
    IOException("HTTP $status $code")

/**
 * The few requests the app makes without its page.
 *
 * Never `/sync`: this shares the page's device, and that request deletes the encryption keys
 * waiting for the device once they are acknowledged. The page would never get them.
 */
class MatrixApi(private val session: MatrixSession, private val timeoutMs: Int = SHORT_MS) {
    @Volatile private var waiting: HttpURLConnection? = null

    val userId get() = session.userId

    fun get(path: String): JSONObject = request("GET", path, null, timeoutMs, false)

    fun post(path: String, body: JSONObject): JSONObject =
        request("POST", path, body, timeoutMs, false)

    fun put(path: String, body: JSONObject): JSONObject =
        request("PUT", path, body, timeoutMs, false)

    /** A request the server holds until something happens. `abort` ends it from another thread. */
    fun wait(path: String, body: JSONObject, holdMs: Int): JSONObject =
        request("POST", path, body, holdMs + timeoutMs, true)

    fun abort() {
        waiting?.disconnect()
    }

    private fun request(
        method: String, path: String, body: JSONObject?, readMs: Int, abortable: Boolean
    ): JSONObject {
        val connection = URL(session.baseUrl + path).openConnection() as HttpURLConnection
        if (abortable) waiting = connection
        try {
            connection.requestMethod = method
            connection.connectTimeout = timeoutMs
            connection.readTimeout = readMs
            // A redirect to another host would take the token along.
            connection.instanceFollowRedirects = false
            connection.useCaches = false
            connection.setRequestProperty("Authorization", "Bearer ${session.accessToken}")
            connection.setRequestProperty("Accept", "application/json")
            if (body != null) {
                connection.doOutput = true
                connection.setRequestProperty("Content-Type", "application/json")
                connection.outputStream.use { it.write(body.toString().toByteArray(Charsets.UTF_8)) }
            }
            val status = connection.responseCode
            val text = (if (status in 200..299) connection.inputStream else connection.errorStream)
                ?.use { read(it) }.orEmpty()
            val json = try {
                JSONObject(text)
            } catch (e: JSONException) {
                null
            }
            if (status !in 200..299 || json == null) {
                throw MatrixError(
                    status, json?.optString("errcode").orEmpty(), json?.optLong("retry_after_ms") ?: 0
                )
            }
            return json
        } finally {
            if (abortable) waiting = null
            connection.disconnect()
        }
    }

    private fun read(stream: InputStream): String {
        val bytes = ByteArrayOutputStream()
        val buffer = ByteArray(16 * 1024)
        while (true) {
            val count = stream.read(buffer)
            if (count < 0) break
            bytes.write(buffer, 0, count)
            if (bytes.size() > MAX_BYTES) throw IOException("The answer is too long")
        }
        return String(bytes.toByteArray(), Charsets.UTF_8)
    }

    companion object {
        private const val SHORT_MS = 20_000
        private const val MAX_BYTES = 8 * 1024 * 1024

        /** One path segment, such as a room ID. */
        fun segment(text: String): String = URLEncoder.encode(text, "UTF-8").replace("+", "%20")
    }
}
