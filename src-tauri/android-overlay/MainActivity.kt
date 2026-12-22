// SPDX-License-Identifier: AGPL-3.0-only
package com.rimpo.workspace

import android.Manifest
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Color
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.util.Log
import android.view.Gravity
import android.view.HapticFeedbackConstants
import android.view.View
import android.view.ViewGroup.LayoutParams.MATCH_PARENT
import android.webkit.WebView
import android.widget.FrameLayout
import androidx.activity.SystemBarStyle
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import androidx.core.app.NotificationCompat
import androidx.core.app.Person
import androidx.core.splashscreen.SplashScreen.Companion.installSplashScreen
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.webkit.JavaScriptReplyProxy
import androidx.webkit.WebViewCompat
import androidx.webkit.WebViewFeature
import org.json.JSONException
import org.json.JSONObject

class MainActivity : TauriActivity() {
    private val origin = "https://tauri.localhost"
    // Heads-up with sound: a LOW channel only put a silent icon in the status bar. A channel's
    // importance cannot change once created, so the old one is deleted and this one replaces it.
    private val channelId = MESSAGES_CHANNEL
    private val oldChannelId = "matrix_messages"
    private var webView: WebView? = null
    private val fileExport = FileExport(this)
    private val sharedContent = SharedContent(this)
    // What another app shared is waiting for the page to take it.
    private var pendingShare = false
    // A room tapped in a notification before the page could take it.
    private var pendingRoom: String? = null
    private val barColorPattern = Regex("^#[0-9A-Fa-f]{6}$")
    private var statusColor = Color.rgb(24, 44, 56)
    private var statusLightIcons = true
    private var statusBarBackground: View? = null
    private var permissionReply: JavaScriptReplyProxy? = null
    private var insetsScript: String? = null
    private var lastInsets: WindowInsetsCompat? = null
    // The splash stays up until the page draws its first frame (it posts "ready"), or this long.
    private val splashTimeoutMs = 4000L
    private val splashColor = Color.rgb(24, 44, 56)
    private var pageReady = false
    private val notificationPermission = registerForActivityResult(
        ActivityResultContracts.RequestPermission()
    ) {
        getPreferences(MODE_PRIVATE).edit().putBoolean("notification_permission_requested", true).apply()
        permissionReply?.postMessage(permissionState())
        permissionReply = null
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        // Before super.onCreate: it shows the splash theme, then switches to the app theme.
        installSplashScreen().setKeepOnScreenCondition { !pageReady }
        Handler(Looper.getMainLooper()).postDelayed({ dismissSplash("timeout") }, splashTimeoutMs)
        super.onCreate(savedInstanceState)
        enableEdgeToEdge(statusBarStyle = SystemBarStyle.dark(statusColor))
        applyStatusBar()
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val manager = getSystemService(NotificationManager::class.java)
            manager.deleteNotificationChannel(oldChannelId)
            createChannel("Messages", "New messages and invitations")
        }
        current = this
        pendingRoom = roomOf(intent)
        // Not again when Android rebuilds the activity from its saved state.
        if (savedInstanceState == null) pendingShare = sharedContent.offer(intent)
    }

    override fun onDestroy() {
        if (current === this) current = null
        super.onDestroy()
    }

    /** Creating it again only renames it: Android keeps what the person chose for the channel. */
    private fun createChannel(name: String, about: String) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
        getSystemService(NotificationManager::class.java).createNotificationChannel(
            NotificationChannel(channelId, name, NotificationManager.IMPORTANCE_HIGH).apply {
                description = about
                enableVibration(true)
            }
        )
    }

    // The WebView keeps reporting focus while the app is in the background, so the page is told
    // directly: a message in the open conversation then still notifies once the app is left.
    override fun onResume() {
        super.onResume()
        webView?.evaluateJavascript(
            "window.rimpoAppForeground=true;window.dispatchEvent(new Event('rimpo-app-resume'))",
            null
        )
    }

    override fun onPause() {
        webView?.evaluateJavascript("window.rimpoAppForeground=false", null)
        super.onPause()
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        roomOf(intent)?.let { pendingRoom = it }
        if (sharedContent.offer(intent)) pendingShare = true
        if (pageReady) {
            openPendingRoom()
            announceShare()
        }
    }

    /** The page asks for the content itself (rimpoAndroidShare), now or once it is signed in. */
    private fun announceShare() {
        val view = webView ?: return
        if (!pendingShare) return
        pendingShare = false
        view.evaluateJavascript("window.dispatchEvent(new Event('rimpo-share'))", null)
    }

    private fun openPendingRoom() {
        val room = pendingRoom ?: return
        val view = webView ?: return
        pendingRoom = null
        // JSONObject.quote makes the room id a JS string literal; the page checks it is a room.
        // Kept on window too: on a cold start the client may not be listening yet.
        val quoted = JSONObject.quote(room)
        view.evaluateJavascript(
            "window.rimpoOpenRoom=$quoted;" +
                "window.dispatchEvent(new CustomEvent('rimpo-open-room',{detail:$quoted}))",
            null
        )
    }

    override fun onWebViewCreate(webView: WebView) {
        super.onWebViewCreate(webView)
        this.webView = webView
        // No white flash between the splash and the page's first paint.
        webView.setBackgroundColor(splashColor)
        // Wry installs its content view after this callback. Wait for the WebView to attach.
        webView.post {
            if (Build.VERSION.SDK_INT >= 35 && statusBarBackground == null) {
                attachStatusBarBackground(webView)
            }
            applyStatusBar()
        }
        webView.settings.setSupportZoom(false)
        webView.settings.builtInZoomControls = false
        webView.settings.displayZoomControls = false
        ViewCompat.setOnApplyWindowInsetsListener(webView) { view, insets ->
            publishInsets(webView, insets)
            ViewCompat.onApplyWindowInsets(view, insets)
        }
        // Insets can arrive before the WebView has its final place on screen.
        webView.addOnLayoutChangeListener { _, _, top, _, bottom, _, oldTop, _, oldBottom ->
            if (top != oldTop || bottom != oldBottom) lastInsets?.let { publishInsets(webView, it) }
        }
        if (!WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)) return

        // Expose the bridge only to the bundled main document. No remote frame can call it.
        WebViewCompat.addWebMessageListener(webView, "rimpoAndroidNotifications", setOf(origin)) {
            _, message, source, mainFrame, reply ->
            if (mainFrame && source.toString().trimEnd('/') == origin) {
                when (message.data) {
                    "state" -> reply.postMessage(permissionState())
                    "request" -> requestNotificationPermission(reply)
                    "message", "invite" -> {
                        val kind = message.data
                        if (permissionState() == "granted") {
                            showMatrixNotification(kind == "invite", null, null, null)
                        }
                    }
                    else -> showFromJson(message.data)
                }
            }
        }

        WebViewCompat.addWebMessageListener(webView, "rimpoAndroidUi", setOf(origin)) {
            _, message, source, mainFrame, _ ->
            if (mainFrame && source.toString().trimEnd('/') == origin) {
                handleUiMessage(webView, message.data)
            }
        }

        WebViewCompat.addWebMessageListener(webView, "rimpoAndroidFiles", setOf(origin)) {
            _, message, source, mainFrame, reply ->
            if (mainFrame && source.toString().trimEnd('/') == origin) {
                fileExport.handle(message.data, reply)
            }
        }

        WebViewCompat.addWebMessageListener(webView, "rimpoAndroidShare", setOf(origin)) {
            _, message, source, mainFrame, reply ->
            if (mainFrame && source.toString().trimEnd('/') == origin) {
                sharedContent.handle(message.data, reply)
            }
        }
    }

    private fun attachStatusBarBackground(webView: WebView) {
        // Android 15 makes the status bar transparent. Paint only its inset above the WebView.
        val background = View(this).apply {
            importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO
        }
        statusBarBackground = background
        ViewCompat.setOnApplyWindowInsetsListener(background) { view, insets ->
            val top = insets.getInsets(WindowInsetsCompat.Type.statusBars()).top
            val params = view.layoutParams
            if (params.height != top) {
                params.height = top
                view.layoutParams = params
            }
            insets
        }
        val top = ViewCompat.getRootWindowInsets(webView)
            ?.getInsets(WindowInsetsCompat.Type.statusBars())?.top ?: 0
        addContentView(background, FrameLayout.LayoutParams(MATCH_PARENT, top, Gravity.TOP))
        ViewCompat.requestApplyInsets(background)
    }

    private fun dismissSplash(reason: String) {
        if (pageReady) return
        pageReady = true
        // A device run reads this to confirm the page, not the fallback, ended the splash.
        Log.i("rimpo", "Splash dismissed: $reason")
    }

    private fun handleUiMessage(webView: WebView, data: String?) {
        val json = try {
            JSONObject(data ?: return)
        } catch (e: JSONException) {
            return
        }
        when (json.optString("type")) {
            "bars" -> {
                val status = json.optString("statusColor")
                val navColor = json.optString("navColor")
                if (!barColorPattern.matches(status) || !barColorPattern.matches(navColor)) return
                statusColor = Color.parseColor(status)
                statusLightIcons = json.optBoolean("statusLightIcons")
                applyStatusBar()
                applyNavigationBar(Color.parseColor(navColor), json.optBoolean("navLightIcons"))
                // The page sends its bars once it has loaded; give it the current insets too.
                insetsScript?.let { webView.evaluateJavascript(it, null) }
            }
            "ready" -> {
                dismissSplash("page ready")
                openPendingRoom()
                announceShare()
            }
            "shortcuts" -> RoomShortcuts.publish(this, json.optJSONArray("rooms"))
            "signedOut" -> {
                RoomShortcuts.clear(this)
                conversations.clear()
                getSystemService(NotificationManager::class.java).cancelAll()
            }
            "haptic" -> when (json.optString("kind")) {
                "tick" -> performHaptic(webView, HapticFeedbackConstants.CLOCK_TICK)
                "confirm" -> performHaptic(
                    webView,
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                        HapticFeedbackConstants.CONFIRM
                    } else {
                        HapticFeedbackConstants.VIRTUAL_KEY
                    }
                )
                else -> Unit
            }
            else -> Unit
        }
    }

    @Suppress("DEPRECATION")
    private fun applyStatusBar() {
        WindowCompat.getInsetsController(window, window.decorView).isAppearanceLightStatusBars = !statusLightIcons
        if (Build.VERSION.SDK_INT < 35) window.statusBarColor = statusColor
        statusBarBackground?.setBackgroundColor(statusColor)
    }

    @Suppress("DEPRECATION")
    private fun applyNavigationBar(navColor: Int, navLightIcons: Boolean) {
        val controller = WindowCompat.getInsetsController(window, window.decorView)
        // Android's "light appearance" means dark icons, so light icons need it off.
        controller.isAppearanceLightNavigationBars = !navLightIcons
        // From API 35 the navigation bar is always transparent and the page paints behind it.
        if (Build.VERSION.SDK_INT < 35) window.navigationBarColor = navColor
    }

    private fun performHaptic(webView: WebView, feedback: Int) {
        if (!webView.performHapticFeedback(feedback)) {
            webView.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY)
        }
    }

    private fun publishInsets(webView: WebView, insets: WindowInsetsCompat) {
        lastInsets = insets
        val density = resources.displayMetrics.density
        val bars = insets.getInsets(WindowInsetsCompat.Type.systemBars())
        val ime = insets.getInsets(WindowInsetsCompat.Type.ime())
        // The page pads itself only for the part of a bar that covers the WebView. Some devices
        // lay the WebView out below the status bar or above the navigation bar despite
        // edge-to-edge; counting those bars again doubled the gap above the top app bar.
        val location = IntArray(2)
        webView.getLocationOnScreen(location)
        val windowHeight = webView.rootView.height
        val coveredTop = maxOf(0, bars.top - location[1])
        val gapBelow = if (windowHeight > 0) maxOf(0, windowHeight - location[1] - webView.height) else 0
        val coveredBottom = maxOf(0, bars.bottom - gapBelow)
        val coveredIme = maxOf(0, ime.bottom - gapBelow)
        // Float.toString is locale independent, so decimals always use a dot.
        val script = "(function(s){" +
            "s.setProperty('--rimpo-inset-top','${coveredTop / density}px');" +
            "s.setProperty('--rimpo-inset-bottom','${coveredBottom / density}px');" +
            "s.setProperty('--rimpo-inset-ime','${coveredIme / density}px');" +
            "})(document.documentElement.style)"
        if (script != insetsScript) {
            // A device run reads this to see how the WebView sits under the system bars.
            Log.i("rimpo", "Insets: bars ${bars.top}/${bars.bottom}, ime ${ime.bottom}, " +
                "webView top ${location[1]}, gap below $gapBelow, density $density")
        }
        insetsScript = script
        webView.evaluateJavascript(script, null)
    }

    private fun permissionState(): String {
        val manager = getSystemService(NotificationManager::class.java)
        if (Build.VERSION.SDK_INT >= 33 &&
            checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED
        ) {
            val asked = getPreferences(MODE_PRIVATE).getBoolean("notification_permission_requested", false)
            return if (!asked || shouldShowRequestPermissionRationale(Manifest.permission.POST_NOTIFICATIONS)) {
                "prompt"
            } else {
                "denied"
            }
        }
        val mutedChannel = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O &&
            manager.getNotificationChannel(channelId)?.importance == NotificationManager.IMPORTANCE_NONE
        return if (manager.areNotificationsEnabled() && !mutedChannel) "granted" else "denied"
    }

    private fun requestNotificationPermission(reply: JavaScriptReplyProxy) {
        if (Build.VERSION.SDK_INT < 33 || permissionState() != "prompt" || permissionReply != null) {
            reply.postMessage(permissionState())
            return
        }
        permissionReply = reply
        notificationPermission.launch(Manifest.permission.POST_NOTIFICATIONS)
    }

    // Messages per room while their notification is up: the room's notification shows the last
    // few lines, the group summary counts them. Kept in memory; a cleared room starts over.
    // A line without a sender is the person's own reply.
    private data class Line(val sender: String?, val text: String, val time: Long)

    private class Conversation(var title: String, var direct: Boolean) {
        val lines = ArrayDeque<Line>()
        var count = 0
        var canReply = false
        var words: ActionWords? = null
    }

    private val conversations = LinkedHashMap<String, Conversation>()
    private val groupKey = "rimpo_messages"
    private val summaryId = SUMMARY_ID
    private val linesPerRoom = 6
    // Words the page sends in the person's language (the app itself has no translations).
    private var summaryFormat = "%1\$d messages in %2\$d conversations"
    private var publicText = "New message"
    private var meName = "You"

    /**
     * From the page: {"type":"message","room","title","sender","body","direct","canReply",
     * "labels"}, {"type":"actionDone","id","ok"} after a notification's action,
     * {"type":"clear","room"} once the room is read, or {"type":"invite","title","body"}.
     */
    private fun showFromJson(data: String?) {
        val json = try {
            JSONObject(data ?: return)
        } catch (e: JSONException) {
            return
        }
        json.optJSONObject("labels")?.let { labels ->
            labels.optString("summary").takeIf { it.contains("%1\$d") }?.let { summaryFormat = it.take(120) }
            labels.optString("public").ifBlank { null }?.let { publicText = it.take(60) }
            labels.optString("me").ifBlank { null }?.let { meName = it.take(40) }
            // The page knows the app's language; Android's settings show the channel in it.
            labels.optString("channel").ifBlank { null }?.let {
                createChannel(it.take(40), labels.optString("channelDescription").take(120))
            }
        }
        val room = roomOf(Intent().putExtra(EXTRA_ROOM, json.optString("room")))
        when (json.optString("type")) {
            "actionDone" -> finishAction(json.optInt("id"), json.optBoolean("ok"))
            "clear" -> if (room != null) clearRoom(room)
            "message" -> if (room != null && permissionState() == "granted") showMessage(room, json)
            "invite" -> if (permissionState() == "granted") {
                showMatrixNotification(
                    true,
                    json.optString("title").take(120).ifBlank { null },
                    json.optString("body").take(300).ifBlank { null },
                    null
                )
            }
            else -> Unit
        }
    }

    // The lock screen shows only this; names and text stay behind the unlock.
    private fun publicVersion(): android.app.Notification =
        NotificationCompat.Builder(this, channelId)
            .setSmallIcon(R.drawable.rimpo_notification)
            .setContentTitle("Rimpo")
            .setContentText(publicText)
            .build()

    private fun showMessage(room: String, json: JSONObject) {
        val manager = getSystemService(NotificationManager::class.java)
        val id = roomNotificationId(room)
        // Swiped away since the last message: start the room's lines over.
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M &&
            manager.activeNotifications.none { it.id == id }
        ) {
            conversations.remove(room)
        }
        val title = json.optString("title").take(120).ifBlank { "Rimpo" }
        val sender = json.optString("sender").take(80).ifBlank { title }
        val text = json.optString("body").take(300).ifBlank { publicText }
        val direct = json.optBoolean("direct")
        val conversation = conversations.getOrPut(room) { Conversation(title, direct) }
        conversation.title = title
        conversation.direct = direct
        conversation.lines.addLast(Line(sender, text, System.currentTimeMillis()))
        while (conversation.lines.size > linesPerRoom) conversation.lines.removeFirst()
        conversation.count += 1
        conversation.canReply = json.optBoolean("canReply")
        conversation.words = json.optJSONObject("labels")?.let { ActionWords(it) }?.takeIf { it.complete }
        postConversation(room, conversation)
        postSummary()
    }

    /**
     * Shows a room's lines. `quiet` when nothing new arrived: the person's own reply, or `note`,
     * which says under the room's name that it could not be sent.
     */
    private fun postConversation(
        room: String, conversation: Conversation, quiet: Boolean = false, note: String? = null
    ) {
        val id = roomNotificationId(room)
        val title = conversation.title
        val direct = conversation.direct
        val last = conversation.lines.lastOrNull() ?: return
        val style = NotificationCompat.MessagingStyle(Person.Builder().setName(meName).build())
        if (!direct) {
            style.conversationTitle = title
            style.isGroupConversation = true
        }
        conversation.lines.forEach { line ->
            val person = line.sender?.let { Person.Builder().setName(it).build() }
            style.addMessage(line.text, line.time, person)
        }
        val builder = NotificationCompat.Builder(this, channelId)
            .setSmallIcon(R.drawable.rimpo_notification)
            .setContentTitle(title)
            .setContentText(if (direct) last.text else "${last.sender ?: meName}: ${last.text}")
            .setSubText(note)
            .setSilent(quiet)
            .setStyle(style)
            .setNumber(conversation.count)
            .setCategory(NotificationCompat.CATEGORY_MESSAGE)
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setVisibility(NotificationCompat.VISIBILITY_PRIVATE)
            .setPublicVersion(publicVersion())
            .setGroup(groupKey)
            .setContentIntent(openRoomIntent(this, room, id))
            .setAutoCancel(true)
        conversation.words?.let {
            NotificationActionReceiver.addTo(builder, this, room, title, it, conversation.canReply)
        }
        getSystemService(NotificationManager::class.java).notify(id, builder.build())
    }

    private class RunningAction(val room: String, val reply: Boolean, val release: () -> Unit) {
        var released = false
    }

    private val actions = HashMap<Int, RunningAction>()
    private var lastAction = 0
    private val mainThread = Handler(Looper.getMainLooper())
    // A broadcast may be held for about ten seconds.
    private val actionTimeoutMs = 9000L

    /**
     * Hands a notification's action to the page: a reply when there is text, else "mark as read".
     * `release` runs once, when the page has answered or taken too long. False if there is no page.
     */
    fun runNotificationAction(room: String, text: String?, release: () -> Unit): Boolean {
        val view = webView ?: return false
        if (!pageReady) return false
        lastAction += 1
        val id = lastAction
        actions[id] = RunningAction(room, text != null, release)
        val conversation = conversations[room]
        if (text != null && conversation != null) {
            // Android shows a spinner on the notification until it is posted again.
            conversation.lines.addLast(Line(null, text, System.currentTimeMillis()))
            while (conversation.lines.size > linesPerRoom) conversation.lines.removeFirst()
            postConversation(room, conversation, quiet = true)
        }
        val detail = JSONObject().put("id", id).put("room", room).put("text", text ?: JSONObject.NULL)
        view.evaluateJavascript(
            "window.dispatchEvent(new CustomEvent('rimpo-notification-action',{detail:$detail}))",
            null
        )
        mainThread.postDelayed({
            val late = actions[id]
            if (late != null && !late.released) reportFailure(late)
        }, actionTimeoutMs)
        return true
    }

    /** The page's answer. A late "ok" still counts: the notification goes away. */
    private fun finishAction(id: Int, ok: Boolean) {
        val action = actions.remove(id) ?: return
        if (ok) {
            clearRoom(action.room)
            release(action)
        } else if (!action.released) {
            reportFailure(action)
        }
    }

    private fun reportFailure(action: RunningAction) {
        val conversation = conversations[action.room]
        val words = conversation?.words
        if (conversation != null && words != null) {
            postConversation(
                action.room, conversation, quiet = true,
                note = if (action.reply) words.replyFailed else words.readFailed
            )
        }
        release(action)
    }

    private fun release(action: RunningAction) {
        if (action.released) return
        action.released = true
        action.release()
    }

    private fun clearRoom(room: String) {
        val manager = getSystemService(NotificationManager::class.java)
        manager.cancel(roomNotificationId(room))
        if (conversations.remove(room) != null) postSummary()
    }

    /** The group's summary: how many messages in how many rooms, one line per room. */
    private fun postSummary() {
        val manager = getSystemService(NotificationManager::class.java)
        if (conversations.isEmpty()) {
            manager.cancel(summaryId)
            return
        }
        val total = conversations.values.sumOf { it.count }
        val text = try {
            String.format(summaryFormat, total, conversations.size)
        } catch (e: java.util.IllegalFormatException) {
            "$total"
        }
        val inbox = NotificationCompat.InboxStyle().setSummaryText(text)
        conversations.values.toList().asReversed().take(6).forEach { conversation ->
            val last = conversation.lines.lastOrNull() ?: return@forEach
            inbox.addLine(
                if (conversation.direct) "${conversation.title}: ${last.text}"
                else "${conversation.title} · ${last.sender ?: meName}: ${last.text}"
            )
        }
        val summary = NotificationCompat.Builder(this, channelId)
            .setSmallIcon(R.drawable.rimpo_notification)
            .setContentTitle("Rimpo")
            .setContentText(text)
            .setStyle(inbox)
            .setNumber(total)
            .setCategory(NotificationCompat.CATEGORY_MESSAGE)
            .setVisibility(NotificationCompat.VISIBILITY_PRIVATE)
            .setPublicVersion(publicVersion())
            .setGroup(groupKey)
            .setGroupSummary(true)
            // Only the room's own notification makes a sound.
            .setGroupAlertBehavior(NotificationCompat.GROUP_ALERT_CHILDREN)
            .setContentIntent(openRoomIntent(this, null, summaryId))
            .setAutoCancel(true)
            .build()
        manager.notify(summaryId, summary)
    }

    private fun showMatrixNotification(invite: Boolean, title: String?, body: String?, room: String?) {
        val id = room?.let { roomNotificationId(it) } ?: if (invite) 2 else 1
        val fallback = if (invite) "New invitation" else publicText
        val notification = NotificationCompat.Builder(this, channelId)
            .setSmallIcon(R.drawable.rimpo_notification)
            .setContentTitle(title ?: "Rimpo")
            .setContentText(body ?: fallback)
            .setCategory(NotificationCompat.CATEGORY_MESSAGE)
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setVisibility(NotificationCompat.VISIBILITY_PRIVATE)
            .setPublicVersion(publicVersion())
            .setContentIntent(openRoomIntent(this, room, id))
            .setAutoCancel(true)
            .build()
        getSystemService(NotificationManager::class.java).notify(id, notification)
    }

    companion object {
        /** The activity whose page can act for a notification. Main thread only. */
        var current: MainActivity? = null
            private set
    }
}
