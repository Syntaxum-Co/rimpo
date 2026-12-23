// SPDX-License-Identifier: AGPL-3.0-only
package com.rimpo.workspace

import android.app.AlarmManager
import android.app.PendingIntent
import android.app.Service
import android.app.job.JobInfo
import android.app.job.JobParameters
import android.app.job.JobScheduler
import android.app.job.JobService
import android.content.BroadcastReceiver
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.ServiceConnection
import android.net.ConnectivityManager
import android.net.Network
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.os.Message
import android.os.Messenger
import android.os.PowerManager
import android.os.SystemClock
import android.util.Log
import java.io.File
import java.io.IOException
import org.json.JSONObject

/** Starts and stops receiving messages while the app is not on screen. Works from both processes. */
object BackgroundSync {
    private val SIGNED_OUT = ListenerState.SIGNED_OUT.name.lowercase()
    private const val JOB_ID = 1
    private const val JOB_MS = 15 * 60_000L

    /** The person wants it, is signed in, and would see the result. */
    fun wanted(context: Context): Boolean {
        val store = BackgroundStore(context.noBackupFilesDir)
        return store.enabled() && store.state().optString("state") != SIGNED_OUT &&
            SessionVault(context.noBackupFilesDir).exists() && Notifier(context).allowed()
    }

    /** Brings the service in line with `wanted`. `reload` after signing in: the token is another. */
    fun refresh(context: Context, reload: Boolean = false) {
        if (reload) BackgroundStore(context.noBackupFilesDir).saveState(JSONObject())
        if (!wanted(context)) return stop(context)
        val job = JobInfo.Builder(JOB_ID, ComponentName(context, SyncWatchdog::class.java))
            .setPeriodic(JOB_MS)
            .setPersisted(true)
            .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY)
            .build()
        val scheduler = context.getSystemService(JobScheduler::class.java)
        if (scheduler.allPendingJobs.none { it.id == JOB_ID }) scheduler.schedule(job)
        start(context, if (reload) SyncService.RELOAD else null)
    }

    /** False when Android does not let the app start it now. */
    fun start(context: Context, action: String? = null): Boolean {
        val intent = Intent(context, SyncService::class.java).setAction(action)
        return try {
            if (android.os.Build.VERSION.SDK_INT >= 26) context.startForegroundService(intent)
            else context.startService(intent)
            true
        } catch (e: IllegalStateException) {
            false
        } catch (e: SecurityException) {
            false
        }
    }

    fun stop(context: Context) {
        context.getSystemService(JobScheduler::class.java).cancel(JOB_ID)
        context.stopService(Intent(context, SyncService::class.java))
    }
}

/**
 * Listens for messages in a process of its own, because the page's process ends when the app is
 * swiped away. While the activity is on screen it is bound to this, and the page does the work.
 */
class SyncService : Service() {
    private lateinit var store: BackgroundStore
    private lateinit var notifier: Notifier
    private val main = Handler(Looper.getMainLooper())
    private var listener: MatrixListener? = null
    private var onScreen = false
    private var network: ConnectivityManager.NetworkCallback? = null

    // The page's process, as long as it lives. Held only to know that.
    private var page: IBinder? = null
    private val pageGone = IBinder.DeathRecipient { main.post { page = null } }
    private val messenger = Messenger(
        Handler(Looper.getMainLooper()) { message ->
            if (message.what == PAGE) message.replyTo?.binder?.let { keepPage(it) }
            true
        }
    )

    override fun onCreate() {
        super.onCreate()
        running = this
        store = BackgroundStore(noBackupFilesDir)
        notifier = Notifier(this)
        notifier.createChannels()
        val connectivity = getSystemService(ConnectivityManager::class.java)
        network = object : ConnectivityManager.NetworkCallback() {
            // Called at once for the network in use, which changes nothing.
            private var first = true
            override fun onAvailable(available: Network) {
                main.post {
                    if (!first) listener?.kick()
                    first = false
                }
            }
        }.also { connectivity.registerDefaultNetworkCallback(it) }
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        // Every start has to show the notification, even one that ends the service.
        try {
            startForeground(Notifier.BACKGROUND_ID, notifier.background())
        } catch (e: IllegalStateException) {
            // Android 12 and later may refuse from the background; the watchdog looks instead.
            Log.i("rimpo", "Background service refused")
            stopSelf()
            return START_NOT_STICKY
        }
        if (!BackgroundSync.wanted(this)) {
            stopSelf()
            return START_NOT_STICKY
        }
        when (intent?.action) {
            CHECK -> listener?.kickIfStuck()
            RELOAD -> {
                listener?.stop()
                listener = null
            }
        }
        if (listener == null) listen()
        scheduleCheck()
        return START_STICKY
    }

    private fun listen() {
        val session = session(this)
        if (session == null) {
            // Signed out, or the Keystore refused: the page finds out why.
            store.saveState(JSONObject().put("state", "unavailable"))
            stopSelf()
            return
        }
        val started = MatrixListener(
            MatrixApi(session), Host(session.userId), { SystemClock.elapsedRealtime() }
        )
        if (onScreen) started.pause()
        listener = started
        Thread({
            started.run()
            main.post { if (listener === started) stopSelf() }
        }, "rimpo-sync").start()
    }

    private inner class Host(user: String) : AppHost(this@SyncService, user) {
        private val lock = getSystemService(PowerManager::class.java)
            .newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "rimpo:sync")

        override fun awake(block: () -> Unit) {
            lock.acquire(AWAKE_MS)
            try {
                block()
            } finally {
                if (lock.isHeld) lock.release()
            }
        }

        override fun alert(alert: RoomAlert) {
            super.alert(alert)
            if (alert.encrypted) main.post { wakePage() }
        }
    }

    /** An inexact alarm, which also comes while the phone sleeps. */
    private fun scheduleCheck() {
        val intent = PendingIntent.getService(
            this, 0, Intent(this, SyncService::class.java).setAction(CHECK),
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
        )
        getSystemService(AlarmManager::class.java).setAndAllowWhileIdle(
            AlarmManager.ELAPSED_REALTIME_WAKEUP, SystemClock.elapsedRealtime() + CHECK_MS, intent
        )
    }

    private fun keepPage(binder: IBinder) {
        page?.unlinkToDeath(pageGone, 0)
        page = try {
            binder.linkToDeath(pageGone, 0)
            binder
        } catch (e: android.os.RemoteException) {
            null
        }
    }

    private val pageConnection = object : ServiceConnection {
        override fun onServiceConnected(name: ComponentName?, service: IBinder?) = Unit
        override fun onServiceDisconnected(name: ComponentName?) = Unit
    }
    private var pageAwake = false
    private val letPageSleep = Runnable {
        if (pageAwake) unbindService(pageConnection)
        pageAwake = false
    }

    /**
     * Only the page can decrypt. If the app is still open behind others, its process and page
     * are let run for a moment; the page then replaces the text of the notification.
     */
    private fun wakePage() {
        if (page == null || onScreen) return
        main.removeCallbacks(letPageSleep)
        main.postDelayed(letPageSleep, PAGE_MS)
        if (pageAwake) return
        pageAwake = bindService(
            Intent(this, PageWakeService::class.java), pageConnection, BIND_AUTO_CREATE
        )
        if (!pageAwake) unbindService(pageConnection)
    }

    private fun screen(on: Boolean) {
        onScreen = on
        if (on) {
            Ringing.handOver(this)
            listener?.pause()
        } else listener?.resume()
    }

    override fun onBind(intent: Intent?): IBinder {
        screen(true)
        return messenger.binder
    }

    override fun onRebind(intent: Intent?) = screen(true)

    /** Also when the app's process ends. */
    override fun onUnbind(intent: Intent?): Boolean {
        screen(false)
        return true
    }

    override fun onDestroy() {
        running = null
        listener?.stop()
        listener = null
        main.removeCallbacks(letPageSleep)
        letPageSleep.run()
        page?.unlinkToDeath(pageGone, 0)
        network?.let { getSystemService(ConnectivityManager::class.java).unregisterNetworkCallback(it) }
        super.onDestroy()
    }

    companion object {
        const val RELOAD = "com.rimpo.workspace.RELOAD"
        const val PAGE = 1
        private const val CHECK = "com.rimpo.workspace.CHECK"
        private const val CHECK_MS = 10 * 60_000L
        private const val AWAKE_MS = 60_000L
        private const val PAGE_MS = 20_000L

        /** In this service's process only. */
        @Volatile
        var running: SyncService? = null
            private set

        fun session(context: Context): MatrixSession? = try {
            SessionVault(context.noBackupFilesDir).peek()?.let { MatrixSession.parse(it) }
        } catch (e: Exception) {
            Log.w("rimpo", "Background session failed: ${e.javaClass.simpleName}")
            null
        }

        fun message(replyTo: Messenger): Message =
            Message.obtain(null, PAGE).apply { this.replyTo = replyTo }
    }
}

/** What the listener does with what it hears. */
open class AppHost(private val context: Context, private val user: String) : ListenerHost {
    private val store = BackgroundStore(context.noBackupFilesDir)
    private val notifier = Notifier(context)
    private var last: ListenerState? = null

    override val words get() = store.words()

    override var lastSeen: Long?
        get() = store.lastSeen(user)
        set(value) {
            if (value != null) store.saveLastSeen(user, value)
        }

    override fun alert(alert: RoomAlert) = notifier.show(alert, fromPage = false)

    override fun invite(room: String) = notifier.invite(room, "Rimpo", words.invite)

    override fun read(events: Set<String>) = notifier.clearRead(events)

    override fun state(state: ListenerState) {
        val json = store.state().put("state", state.name.lowercase())
        if (state == ListenerState.CONNECTED || state == ListenerState.POLLING) {
            json.put("checked", System.currentTimeMillis())
        }
        store.saveState(json)
        if (state == ListenerState.SIGNED_OUT && last != state) notifier.about("Rimpo", words.signIn)
        last = state
    }

    override val ringing get() = Ringing.call

    override fun call(news: CallNews) = when (news.kind) {
        CallNews.Kind.RINGS -> Ringing.start(context, news.call)
        CallNews.Kind.STARTED -> Ringing.note(context, news.call, words.callStarted)
        CallNews.Kind.ANSWERED -> Ringing.end(context, news.call.event, missed = false)
        CallNews.Kind.MISSED ->
            if (ringing?.event == news.call.event) Ringing.end(context, news.call.event, missed = true)
            else Ringing.missed(context, news.call)
    }

    override fun reminders(content: JSONObject) = ReminderAlarm.fromAccount(context, content)

    override fun awake(block: () -> Unit) = block()
}

/** After the phone starts or the app is updated. */
class SyncStarter : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        if (intent.action == Intent.ACTION_BOOT_COMPLETED ||
            intent.action == Intent.ACTION_MY_PACKAGE_REPLACED
        ) {
            ReminderAlarm.schedule(context)
            if (BackgroundSync.wanted(context)) BackgroundSync.refresh(context)
        }
    }
}

/**
 * Every fifteen minutes or so: starts the service again if the phone ended it, and where Android
 * does not allow that, asks the homeserver once.
 */
class SyncWatchdog : JobService() {
    override fun onStartJob(params: JobParameters): Boolean {
        if (SyncService.running != null || !BackgroundSync.wanted(this)) return false
        if (BackgroundSync.start(this)) return false
        val session = SyncService.session(this) ?: return false
        Thread {
            try {
                MatrixListener(MatrixApi(session), AppHost(this, session.userId)).lookOnce()
            } catch (e: IOException) {
                Log.i("rimpo", "Background check failed: ${e.javaClass.simpleName}")
            }
            jobFinished(params, false)
        }.start()
        return true
    }

    override fun onStopJob(params: JobParameters): Boolean = false
}
