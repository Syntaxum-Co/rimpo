// SPDX-License-Identifier: AGPL-3.0-only
package com.rimpo.workspace

import org.json.JSONObject

/**
 * The words around what people write, in the person's language. The page sends them, because the
 * app itself has no translations; until then they are English.
 */
class AlertWords(private val json: JSONObject = JSONObject()) {
    private fun word(key: String, fallback: String, max: Int = 120) =
        json.optString(key).ifBlank { fallback }.take(max)

    /** Android fills in the counts. */
    val summary get() = word("summary", DEFAULT_SUMMARY).takeIf { it.contains("%1\$d") } ?: DEFAULT_SUMMARY
    val public get() = word("public", "New message", 60)
    val me get() = word("me", "You", 40)
    val invite get() = word("invite", "New invitation")
    val channel get() = word("channel", "Messages", 40)
    val channelAbout get() = word("channelDescription", "New messages and invitations")
    val background get() = word("background", "Receiving messages")
    val backgroundChannel get() = word("backgroundChannel", "Background", 40)
    val backgroundAbout get() = word("backgroundDescription", "Shown while rimpo waits for messages")
    val signIn get() = word("signIn", "Sign in again to receive messages")
    val reply get() = word("reply", "", 40)
    val read get() = word("read", "", 40)
    val replyFailed get() = word("replyFailed", "")
    val readFailed get() = word("readFailed", "")

    val reminder get() = word("reminder", "Reminder", 40)
    val reminderMessage get() = word("reminderMessage", public)

    /** The page leaves the place of the name marked. */
    fun reminderFrom(name: String): String {
        val words = word("reminderFrom", "")
        return if (words.contains(NAME)) words.replace(NAME, name) else reminderMessage
    }

    val incomingVoice get() = word("incomingVoice", "Incoming voice call", 60)
    val incomingVideo get() = word("incomingVideo", "Incoming video call", 60)
    val accept get() = word("accept", "Accept", 30)
    val decline get() = word("decline", "Decline", 30)
    val missedCall get() = word("missedCall", "Missed call", 60)
    val callStarted get() = word("callStarted", "Started a call", 60)
    val callChannel get() = word("callChannel", "Calls", 40)
    val callChannelAbout get() = word("callChannelDescription", "Rings when someone calls you")

    /** The buttons are left out rather than shown in the wrong language. */
    val hasActions get() = listOf(reply, read, replyFailed, readFailed).none { it.isBlank() }

    /** What a notification says for an event, as `notificationPreview` in notifyDecision.ts. */
    fun text(type: String, content: JSONObject?): String {
        if (type == "m.sticker") return word("image", public)
        if (content == null || type != "m.room.message") return public
        if (VOICE.any { content.has(it) }) return word("voice", public)
        when (content.optString("msgtype")) {
            "m.image" -> return word("image", public)
            "m.video" -> return word("video", public)
            "m.audio" -> return word("audio", public)
            "m.file" -> return word("file", public)
        }
        val replies = content.optJSONObject("m.relates_to")?.has("m.in_reply_to") == true
        var lines = content.optString("body").lines()
        if (replies && lines.first().startsWith("> ")) {
            // The quoted message that older apps repeat above a reply.
            lines = lines.dropWhile { it.startsWith("> ") || it == ">" }
        }
        val text = lines.joinToString(" ").replace(Regex("\\s+"), " ").trim()
        if (text.isEmpty()) return public
        val line = if (content.optString("msgtype") == "m.emote") "* $text" else text
        return if (line.length > MAX_TEXT) line.take(MAX_TEXT - 1) + "…" else line
    }

    companion object {
        private const val DEFAULT_SUMMARY = "%1\$d messages in %2\$d conversations"
        private const val MAX_TEXT = 200
        private const val NAME = "%1\$s"
        private val VOICE = listOf("org.matrix.msc3245.voice", "m.voice")
    }
}
