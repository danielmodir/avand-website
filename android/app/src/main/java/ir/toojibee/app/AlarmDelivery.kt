package ir.toojibee.app

import android.animation.ObjectAnimator
import android.animation.ValueAnimator
import android.app.*
import android.content.*
import android.content.pm.ServiceInfo
import android.graphics.Color
import android.graphics.drawable.GradientDrawable
import android.media.AudioAttributes
import android.media.MediaPlayer
import android.media.RingtoneManager
import android.net.Uri
import android.os.*
import android.view.Gravity
import android.view.KeyEvent
import android.view.View
import android.view.WindowManager
import android.widget.*
import org.json.JSONArray
import org.json.JSONObject

/** Private, owner-scoped alarm state. Intents contain only opaque slot/owner identity. */
object AlarmDelivery {
    const val CHANNEL = "alarm_delivery_v1"
    const val NOTICE = 73
    const val DISMISS = "ir.toojibee.app.ALARM_DISMISS"
    const val SNOOZE = "ir.toojibee.app.ALARM_SNOOZE"
    const val TIMEOUT = 120_000L
    private const val SNOOZE_DELAY = 10 * 60_000L
    private fun prefs(c: Context) = c.getSharedPreferences("alarm_delivery", Context.MODE_PRIVATE)
    fun owner(c: Context) = prefs(c).getString("owner", "") ?: ""
    fun context(c: Context): JSONObject = try { JSONObject(prefs(c).getString("context", "{}")!!) } catch (_: Exception) { JSONObject() }
    fun active(c: Context): JSONObject? = try { JSONObject(prefs(c).getString("active", "")!!) } catch (_: Exception) { null }
    fun snoozes(c: Context): JSONArray = try { JSONArray(prefs(c).getString("snoozes", "[]")!!) } catch (_: Exception) { JSONArray() }

    @Synchronized fun setContext(c: Context, data: JSONObject) {
        if (data.has("owner") && owner(c) != data.optString("owner")) {
            // Share the scheduler/foreground claim lock so an old account's due
            // broadcast cannot start playback between clearing and changing owner.
            synchronized(Reminders) {
                stop(c)
                prefs(c).edit().putString("owner", data.optString("owner")).remove("snoozes").apply()
                Reminders.clear(c)
            }
        }
        prefs(c).edit().putString("context", data.toString()).apply()
    }

    fun words(c: Context): Context {
        val conf = android.content.res.Configuration(c.resources.configuration)
        conf.setLocale(java.util.Locale(c.getSharedPreferences("app", 0).getString("lang", "fa") ?: "fa"))
        return c.createConfigurationContext(conf)
    }

    fun matches(c: Context, intent: Intent, allowExpired: Boolean = false): Boolean {
        val a = active(c) ?: return false
        return intent.getStringExtra("slot") == a.optString("slot") && intent.getStringExtra("owner") == owner(c) &&
            intent.getLongExtra("started", 0) == a.optLong("started") &&
            (allowExpired || System.currentTimeMillis() - a.optLong("started") < TIMEOUT)
    }
    fun intent(c: Context, cls: Class<*>, action: String? = null): Intent {
        val alarm = active(c)
        val started = alarm?.optLong("started") ?: 0L
        val slot = alarm?.optString("slot")
        return Intent(c, cls).setAction(action)
            .setData(Uri.Builder().scheme("toojibee-alarm").appendPath(started.toString()).appendPath(slot ?: "").build())
            .putExtra("slot", slot).putExtra("owner", owner(c)).putExtra("started", started)
    }

    fun stopForVolume(c: Context, event: KeyEvent): Boolean {
        if (event.keyCode !in listOf(KeyEvent.KEYCODE_VOLUME_UP, KeyEvent.KEYCODE_VOLUME_DOWN, KeyEvent.KEYCODE_VOLUME_MUTE)) return false
        val alarm = active(c) ?: return false
        if (System.currentTimeMillis() - alarm.optLong("started") >= TIMEOUT) return false
        if (event.action == KeyEvent.ACTION_DOWN && event.repeatCount == 0) stop(c)
        return event.action == KeyEvent.ACTION_DOWN
    }

    fun showControls(activity: MainActivity) {
        val screen = intent(activity, AlarmActivity::class.java)
        if (matches(activity, screen) && AlarmActivity.current?.get()?.isFinishing != false) {
            try { activity.startActivity(screen) } catch (_: Exception) {}
        }
    }

    fun start(c: Context, r: JSONObject) {
        val nm = c.getSystemService(NotificationManager::class.java)
        if (!nm.areNotificationsEnabled() ||
            (Build.VERSION.SDK_INT >= 26 && nm.getNotificationChannel(CHANNEL)?.importance == NotificationManager.IMPORTANCE_NONE)) return
        r.put("started", System.currentTimeMillis())
        prefs(c).edit().putString("active", r.toString()).commit()
        try {
            val i = intent(c, AlarmSoundService::class.java)
            if (Build.VERSION.SDK_INT >= 26) c.startForegroundService(i) else c.startService(i)
        } catch (_: Exception) {
            // Background-start policy may deny a service (for example an inexact alarm).
            // Keep an actionable, finite high-priority notification in that case.
            nm.notify(NOTICE, notification(c, fallback = true))
        }
        // Only a visible Activity may launch directly; background delivery uses FSI.
        if (Reminders.appOnScreen) MainActivity.current?.get()?.let { app ->
            app.runOnUiThread { showControls(app) }
        }
    }

    fun notification(c: Context, fallback: Boolean = false): Notification {
        val w = words(c)
        val nm = c.getSystemService(NotificationManager::class.java)
        val channelId = if (fallback) CHANNEL + "_fallback" else CHANNEL
        if (Build.VERSION.SDK_INT >= 26 && nm.getNotificationChannel(channelId) == null) {
            val channel = NotificationChannel(channelId, w.getString(R.string.channel_alarms), NotificationManager.IMPORTANCE_HIGH)
            channel.setSound(if (fallback) RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM) else null,
                AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).build())
            channel.lockscreenVisibility = Notification.VISIBILITY_PRIVATE
            nm.createNotificationChannel(channel)
        }
        val flags = PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        val screen = PendingIntent.getActivity(c, NOTICE, intent(c, AlarmActivity::class.java), flags)
        val dismiss = PendingIntent.getBroadcast(c, DISMISS.hashCode(), intent(c, AlarmActionReceiver::class.java, DISMISS), flags)
        @Suppress("DEPRECATION")
        val b = if (Build.VERSION.SDK_INT >= 26) Notification.Builder(c, channelId) else Notification.Builder(c).setPriority(Notification.PRIORITY_MAX)
        if (fallback && Build.VERSION.SDK_INT < 26) {
            @Suppress("DEPRECATION")
            b.setSound(RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM), android.media.AudioManager.STREAM_ALARM)
        }
        b.setSmallIcon(R.drawable.ic_notify).setContentTitle(w.getString(R.string.app_name))
            .setContentText(w.getString(R.string.alarm_private)).setVisibility(Notification.VISIBILITY_PRIVATE)
            .setCategory(Notification.CATEGORY_ALARM).setOngoing(true).setContentIntent(screen).setDeleteIntent(dismiss)
        if (Build.VERSION.SDK_INT >= 26 && fallback) b.setTimeoutAfter(TIMEOUT)
        if (Build.VERSION.SDK_INT >= 31 && !fallback) b.setForegroundServiceBehavior(Notification.FOREGROUND_SERVICE_IMMEDIATE)
        if (Build.VERSION.SDK_INT < 34 || nm.canUseFullScreenIntent()) b.setFullScreenIntent(screen, true)
        for ((action, label) in listOf(DISMISS to R.string.alarm_dismiss, SNOOZE to R.string.alarm_snooze)) {
            @Suppress("DEPRECATION")
            b.addAction(Notification.Action.Builder(0, w.getString(label), PendingIntent.getBroadcast(c, action.hashCode(), intent(c, AlarmActionReceiver::class.java, action), flags)).build())
        }
        return b.build()
    }

    fun stop(c: Context) {
        prefs(c).edit().remove("active").apply()
        c.stopService(Intent(c, AlarmSoundService::class.java))
        c.getSystemService(NotificationManager::class.java).cancel(NOTICE)
        AlarmActivity.current?.get()?.let { activity -> activity.runOnUiThread { activity.finish() } }
    }
    @Synchronized fun snooze(c: Context, automatic: Boolean = false) {
        val r = active(c) ?: return
        if (automatic && (r.optBoolean("autoSnoozed") || r.optString("slot").contains("|snooze|"))) { stop(c); return }
        val at = System.currentTimeMillis() + SNOOZE_DELAY
        if (automatic) r.put("autoSnoozed", true)
        r.put("at", at).put("slot", r.optString("slot") + "|snooze|" + at).put("delivery", "alarm")
        val list = snoozes(c)
        val out = JSONArray()
        for (i in 0 until list.length()) if (list.getJSONObject(i).optLong("at") > System.currentTimeMillis()) out.put(list.getJSONObject(i))
        out.put(r)
        prefs(c).edit().putString("snoozes", out.toString()).commit()
        stop(c)
        Reminders.scheduleNext(c)
    }
    fun cancelItem(c: Context, kind: String, id: String) {
        val list = snoozes(c); val out = JSONArray()
        for (i in 0 until list.length()) {
            val r = list.getJSONObject(i)
            if (r.optString("kind") != kind || r.optString("id") != id) out.put(r)
        }
        prefs(c).edit().putString("snoozes", out.toString()).apply()
        val a = active(c)
        if (a?.optString("kind") == kind && a.optString("id") == id) stop(c)
        Reminders.scheduleNext(c)
    }
}

class AlarmActionReceiver : BroadcastReceiver() {
    override fun onReceive(c: Context, intent: Intent) {
        if (!AlarmDelivery.matches(c, intent, allowExpired = intent.action == AlarmDelivery.DISMISS)) return
        when (intent.action) {
            AlarmDelivery.DISMISS -> AlarmDelivery.stop(c)
            AlarmDelivery.SNOOZE -> AlarmDelivery.snooze(c)
        }
    }
}

/** A two-minute ceiling, default phone ALARM tone, and no restart after process death. */
class AlarmSoundService : Service() {
    private var player: MediaPlayer? = null
    private var wake: PowerManager.WakeLock? = null
    private val ui = Handler(Looper.getMainLooper())
    private var playing: Intent? = null
    private val timeout = Runnable {
        playing?.let { if (AlarmDelivery.matches(this, it, allowExpired = true)) AlarmDelivery.snooze(this, automatic = true) }
    }
    private val noticeWatch = object : Runnable {
        override fun run() {
            val alarm = playing ?: return
            if (!AlarmDelivery.matches(this@AlarmSoundService, alarm, allowExpired = true)) return
            val manager = getSystemService(NotificationManager::class.java)
            if (!manager.areNotificationsEnabled() || manager.activeNotifications.none { it.id == AlarmDelivery.NOTICE }) {
                AlarmDelivery.stop(this@AlarmSoundService)
            } else ui.postDelayed(this, 2000L)
        }
    }
    override fun onBind(intent: Intent?) = null
    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (intent == null || !AlarmDelivery.matches(this, intent)) { stopSelf(); return START_NOT_STICKY }
        try {
            val notification = AlarmDelivery.notification(this)
            if (Build.VERSION.SDK_INT >= 29) startForeground(AlarmDelivery.NOTICE, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK)
            else startForeground(AlarmDelivery.NOTICE, notification)
            playing = intent
            player?.release()
            val uri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM)
            if (RingtoneManager.getActualDefaultRingtoneUri(this, RingtoneManager.TYPE_ALARM) != null) {
                player = MediaPlayer().apply {
                    setAudioAttributes(AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build())
                    setDataSource(this@AlarmSoundService, uri)
                    isLooping = true
                    setOnErrorListener { _, _, _ -> AlarmDelivery.stop(this@AlarmSoundService); true }
                    prepare(); start()
                }
            }
            wake?.let { if (it.isHeld) it.release() }
            wake = getSystemService(PowerManager::class.java).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "toojibee:alarm").apply { acquire(AlarmDelivery.TIMEOUT) }
            ui.removeCallbacks(timeout); ui.postDelayed(timeout, AlarmDelivery.TIMEOUT)
            ui.removeCallbacks(noticeWatch); ui.postDelayed(noticeWatch, 3000L)
        } catch (_: Exception) { AlarmDelivery.stop(this) }
        return START_NOT_STICKY
    }
    override fun onDestroy() {
        ui.removeCallbacks(timeout); ui.removeCallbacks(noticeWatch); player?.release(); player = null
        wake?.let { if (it.isHeld) it.release() }; wake = null
        stopForeground(STOP_FOREGROUND_REMOVE)
        super.onDestroy()
    }
}

/** Full-screen native alarm. The OS decides whether a background FSI may open it. */
class AlarmActivity : Activity() {
    companion object { var current: java.lang.ref.WeakReference<AlarmActivity>? = null }
    private val animators = mutableListOf<ObjectAnimator>()
    private val ui = Handler(Looper.getMainLooper())
    private val expired = Runnable { finish() }
    override fun onCreate(savedInstanceState: Bundle?) { super.onCreate(savedInstanceState); current = java.lang.ref.WeakReference(this); renderAlarm() }
    override fun onNewIntent(intent: Intent) { super.onNewIntent(intent); setIntent(intent); renderAlarm() }
    private fun renderAlarm() {
        animators.forEach { it.cancel() }; animators.clear()
        if (!AlarmDelivery.matches(this, intent)) { finish(); return }
        if (Build.VERSION.SDK_INT >= 27) { setShowWhenLocked(true); setTurnScreenOn(true) }
        else @Suppress("DEPRECATION") window.addFlags(WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED or WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON)
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON or WindowManager.LayoutParams.FLAG_SECURE)
        val data = AlarmDelivery.context(this)
        val colors = data.optJSONObject("colors") ?: JSONObject()
        fun color(key: String, fallback: Int) = try { Color.parseColor(colors.optString(key)) } catch (_: Exception) { fallback }
        val bg = color("bg", getColor(R.color.canvas)); val fg = color("text", getColor(R.color.brand_forest)); val accent = color("primary", getColor(R.color.brand_orange))
        val onAccent = color("onPrimary", getColor(R.color.brand_forest))
        window.statusBarColor = bg; window.navigationBarColor = bg
        val dp = resources.displayMetrics.density
        fun px(n: Int) = (n * dp).toInt()
        val w = AlarmDelivery.words(this)
        val face = try { android.graphics.Typeface.createFromAsset(assets, "alarm-fonts/baloo-" +
            (if (w.resources.configuration.locales[0].language == "fa") "fa" else "en") + ".ttf") } catch (_: Exception) { android.graphics.Typeface.DEFAULT }
        val root = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; gravity = Gravity.CENTER; setPadding(px(28), px(24), px(28), px(24)); setBackgroundColor(bg) }
        root.layoutDirection = if (w.resources.configuration.locales[0].language == "fa") View.LAYOUT_DIRECTION_RTL else View.LAYOUT_DIRECTION_LTR
        fun label(text: String, size: Float, color: Int = fg): TextView = TextView(this).apply { this.text = text; textSize = size; typeface = face; gravity = Gravity.CENTER; setTextColor(color); setPadding(0, px(10), 0, px(10)) }
        root.addView(label(w.getString(R.string.alarm_label), 18f))
        val halo = FrameLayout(this)
        root.addView(halo, LinearLayout.LayoutParams(px(184), px(184)).apply { bottomMargin = px(24); topMargin = px(24) })
        repeat(2) { index ->
            val ring = View(this).apply { background = GradientDrawable().apply { shape = GradientDrawable.OVAL; setStroke(px(1), accent) }; alpha = .3f }
            halo.addView(ring, FrameLayout.LayoutParams(px(150 + index * 30), px(150 + index * 30), Gravity.CENTER))
            val reduced = data.optBoolean("reducedMotion") || android.provider.Settings.Global.getFloat(contentResolver, android.provider.Settings.Global.ANIMATOR_DURATION_SCALE, 1f) == 0f
            if (!reduced) for (property in listOf("scaleX", "scaleY")) animators.add(ObjectAnimator.ofFloat(ring, property, .88f, 1.08f).apply { duration = 1800; repeatCount = ValueAnimator.INFINITE; repeatMode = ValueAnimator.REVERSE; startDelay = index * 250L; start() })
        }
        val logo = ImageView(this).apply { setImageResource(R.mipmap.ic_launcher_foreground); contentDescription = w.getString(R.string.app_name) }
        halo.addView(logo, FrameLayout.LayoutParams(px(124), px(124), Gravity.CENTER))
        val active = AlarmDelivery.active(this) ?: run { finish(); return }
        // The user opted into an alarm screen; notification-shade text stays generic.
        // When app lock is enabled, the alarm screen also hides private item details.
        val locked = getSharedPreferences("app", 0).getBoolean("appLock", false)
        root.addView(label(if (locked) w.getString(R.string.alarm_private) else active.optString("title"), 28f).apply { maxLines = 4 })
        if (!locked && active.optString("body").isNotEmpty()) root.addView(label(active.optString("body"), 17f).apply { maxLines = 3 })
        fun button(text: String, primary: Boolean, action: () -> Unit) {
            root.addView(Button(this).apply {
                this.text = text; isAllCaps = false; textSize = 17f; typeface = face; setTextColor(if (primary) onAccent else fg)
                background = GradientDrawable().apply { cornerRadius = px(22).toFloat(); if (primary) setColor(accent) else { setColor(bg); setStroke(px(1), accent) } }
                setOnClickListener { if (AlarmDelivery.matches(this@AlarmActivity, intent)) action() else finish() }
            }, LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, px(56)).apply { topMargin = px(12) })
        }
        button(w.getString(R.string.alarm_dismiss), true) { AlarmDelivery.stop(this) }
        button(w.getString(R.string.alarm_snooze), false) { AlarmDelivery.snooze(this) }
        button(w.getString(R.string.alarm_open), false) {
            val open = Intent(this, MainActivity::class.java).setAction(MainActivity.ACTION_REMINDER)
                .putExtra("kind", active.optString("kind")).putExtra("id", active.optString("id")).putExtra("date", active.optString("date"))
            AlarmDelivery.stop(this); startActivity(open)
        }
        val scroll = ScrollView(this).apply { isFillViewport = true; addView(root) }
        setContentView(scroll)
        ui.removeCallbacks(expired); ui.postDelayed(expired, (AlarmDelivery.TIMEOUT - (System.currentTimeMillis() - active.optLong("started"))).coerceAtLeast(1))
    }
    @Deprecated("Deprecated in Java") override fun onBackPressed() { AlarmDelivery.stop(this) }
    override fun dispatchKeyEvent(event: KeyEvent): Boolean =
        AlarmDelivery.stopForVolume(this, event) || super.dispatchKeyEvent(event)
    override fun onDestroy() { animators.forEach { it.cancel() }; ui.removeCallbacks(expired); if (current?.get() === this) current = null; super.onDestroy() }
}
