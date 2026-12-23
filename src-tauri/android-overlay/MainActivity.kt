// SPDX-License-Identifier: AGPL-3.0-only
package com.rimpo.workspace

import android.Manifest
import android.annotation.SuppressLint
import android.app.ActivityManager
import android.content.ActivityNotFoundException
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Color
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.os.PowerManager
import android.provider.Settings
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
        BackgroundSync.refresh(this)
        pageWake.attach()
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        // Before super.onCreate: it shows the splash theme, then switches to the app theme.
        installSplashScreen().setKeepOnScreenCondition { !pageReady }
        Handler(Looper.getMainLooper()).postDelayed({ dismissSplash("timeout") }, splashTimeoutMs)
        super.onCreate(savedInstanceState)
        enableEdgeToEdge(statusBarStyle = SystemBarStyle.dark(statusColor))
        applyStatusBar()
        notifier.createChannels()
        current = this
        pendingRoom = roomOf(intent)
        // Not again when Android rebuilds the activity from its saved state.
        if (savedInstanceState == null) {
            pendingShare = sharedContent.offer(intent)
            answering = callOf(intent)
        }
    }

    override fun onDestroy() {
        if (current === this) current = null
        super.onDestroy()
    }

    val pageWake = PageWake(this)

    override fun onStart() {
        super.onStart()
        pageWake.onStart()
        // Also after the permission was given in Android's settings.
        BackgroundSync.refresh(this)
    }

    override fun onStop() {
        pageWake.onStop()
        super.onStop()
    }

    // The WebView keeps reporting focus while the app is in the background, so the page is told
    // directly: a message in the open conversation then still notifies once the app is left.
    override fun onResume() {
        super.onResume()
        webView?.evaluateJavascript(
            "window.rimpoAppForeground=true;window.dispatchEvent(new Event('rimpo-app-resume'))",
            null
        )
        // Not in onStart: a tap on Accept arrives between the two, in onNewIntent.
        if (pageReady) announceCall()
    }

    override fun onPause() {
        webView?.evaluateJavascript(
            "window.rimpoAppForeground=false;window.dispatchEvent(new Event('rimpo-app-pause'))",
            null
        )
        super.onPause()
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        roomOf(intent)?.let { pendingRoom = it }
        callOf(intent)?.let { answering = it }
        if (sharedContent.offer(intent)) pendingShare = true
        if (pageReady) {
            openPendingRoom()
            announceShare()
            announceCall()
        }
    }

    /** The page asks for the content itself (rimpoAndroidShare), now or once it is signed in. */
    private fun announceShare() {
        val view = webView ?: return
        if (!pendingShare) return
        pendingShare = false
        view.evaluateJavascript("window.dispatchEvent(new Event('rimpo-share'))", null)
    }

    private var answering: String? = null

    private fun callOf(intent: Intent) =
        intent.getStringExtra(EXTRA_CALL)?.takeIf { intent.action == ACTION_ANSWER }

    /**
     * Gives the page the call that rang without it. It is answered only if the intent named that
     * very call: other apps can start this activity, and must not open the microphone.
     */
    private fun announceCall() {
        val view = webView ?: return
        val call = store.call()
        val event = call.optString("event")
        val answer = event.isNotEmpty() && event == answering
        answering = null
        if (event.isEmpty()) return
        store.clearCall()
        if (!answer && call.optLong("until") < System.currentTimeMillis()) return
        // JSON is also JavaScript. Kept on window too: the page may not be listening yet.
        val detail = call.put("answer", answer)
        view.evaluateJavascript(
            "window.rimpoOpenCall=$detail;window.dispatchEvent(new Event('rimpo-open-call'))", null
        )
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
        pageWake.webView = webView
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
                    else -> showFromJson(message.data)
                }
            }
        }

        WebViewCompat.addWebMessageListener(webView, "rimpoAndroidBackground", setOf(origin)) {
            _, message, source, mainFrame, reply ->
            if (mainFrame && source.toString().trimEnd('/') == origin) {
                when (message.data) {
                    "state" -> reply.postMessage(backgroundState())
                    "battery" -> askBatteryLimits()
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
                announceCall()
            }
            "shortcuts" -> RoomShortcuts.publish(this, json.optJSONArray("rooms"))
            "signedOut" -> {
                RoomShortcuts.clear(this)
                BackgroundSync.stop(this)
                pageWake.detach()
                store.clear()
                ReminderAlarm.schedule(this)
                notifier.clearAll()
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
        return if (notifier.allowed()) "granted" else "denied"
    }

    private fun requestNotificationPermission(reply: JavaScriptReplyProxy) {
        if (Build.VERSION.SDK_INT < 33 || permissionState() != "prompt" || permissionReply != null) {
            reply.postMessage(permissionState())
            return
        }
        permissionReply = reply
        notificationPermission.launch(Manifest.permission.POST_NOTIFICATIONS)
    }

    private val notifier by lazy { Notifier(this) }
    private val store by lazy { BackgroundStore(noBackupFilesDir) }

    /**
     * From the page: {"type":"config","enabled","privateReceipts","words"} at every start and
     * change, {"type":"message","room","event","time","title","sender","body","direct",
     * "canReply"}, {"type":"seen","event"} for one that is on screen, {"type":"callDone","event"}, {"type":"clear","room"}
     * once the room is read, {"type":"invite","key","title","body"}, {"type":"about","title",
     * "body"}, {"type":"reminders","items"} with what to ring for when there is no page, or
     * {"type":"actionDone","id","ok"} after a notification's action.
     */
    private fun showFromJson(data: String?) {
        val json = try {
            JSONObject(data ?: return)
        } catch (e: JSONException) {
            return
        }
        val room = roomOf(Intent().putExtra(EXTRA_ROOM, json.optString("room")))
        val title = json.optString("title").ifBlank { "Rimpo" }
        val body = json.optString("body")
        val event = json.optString("event").take(300)
        when (json.optString("type")) {
            "config" -> configure(json)
            "actionDone" -> finishAction(json.optInt("id"), json.optBoolean("ok"))
            "clear" -> if (room != null) notifier.clear(room)
            "seen" -> if (event.isNotEmpty()) notifier.seen(event)
            "callDone" -> if (event.isNotEmpty()) Ringing.done(this, event)
            "message" -> if (room != null && event.isNotEmpty()) {
                val line = AlertLine(
                    event, json.optString("sender").ifBlank { title },
                    body.ifBlank { store.words().public },
                    json.optLong("time", System.currentTimeMillis())
                )
                notifier.show(
                    RoomAlert(room, title, json.optBoolean("direct"), listOf(line), false),
                    fromPage = true, canReply = json.optBoolean("canReply")
                )
            }
            "invite" -> notifier.invite(json.optString("key"), title, body)
            "about" -> notifier.about(title, body)
            "reminders" -> ReminderAlarm.fromPage(this, json.optJSONArray("items"))
            else -> Unit
        }
    }

    private fun configure(json: JSONObject) {
        json.remove("type")
        store.saveConfig(json)
        notifier.createChannels()
        BackgroundSync.refresh(this)
        if (json.optBoolean("enabled")) pageWake.attach() else pageWake.detach()
    }

    /** How receiving in the background is doing, for the settings and for whoever helps. */
    private fun backgroundState(): String {
        val state = store.state()
        val restricted = Build.VERSION.SDK_INT >= 28 &&
            getSystemService(ActivityManager::class.java).isBackgroundRestricted
        return JSONObject()
            .put("allowed", notifier.allowed())
            .put("battery", ignoresBatteryLimits())
            .put("restricted", restricted)
            .put("state", state.optString("state"))
            .put("checked", state.optLong("checked"))
            .toString()
    }

    private fun ignoresBatteryLimits(): Boolean =
        getSystemService(PowerManager::class.java).isIgnoringBatteryOptimizations(packageName)

    /** Android's own question, or its list of apps where a maker removed that. */
    @SuppressLint("BatteryLife")
    private fun askBatteryLimits() {
        if (ignoresBatteryLimits()) return
        val ask = Intent(
            Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, Uri.fromParts("package", packageName, null)
        )
        try {
            startActivity(ask)
        } catch (e: ActivityNotFoundException) {
            try {
                startActivity(Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS))
            } catch (e: ActivityNotFoundException) {
                Log.i("rimpo", "No battery settings on this phone")
            }
        }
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
        if (text != null) notifier.addReply(room, text)
        pageWake.hold()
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
            notifier.clear(action.room)
            release(action)
        } else if (!action.released) {
            reportFailure(action)
        }
    }

    private fun reportFailure(action: RunningAction) {
        val words = store.words()
        notifier.note(action.room, if (action.reply) words.replyFailed else words.readFailed)
        release(action)
    }

    private fun release(action: RunningAction) {
        if (action.released) return
        action.released = true
        action.release()
    }

    companion object {
        /** The activity whose page can act for a notification. Main thread only. */
        var current: MainActivity? = null
            private set
    }
}
