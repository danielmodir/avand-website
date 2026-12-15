package ir.toojibee.app

import android.Manifest
import android.annotation.SuppressLint
import android.app.Activity
import android.app.KeyguardManager
import android.content.ActivityNotFoundException
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Color
import android.graphics.drawable.ColorDrawable
import android.graphics.drawable.LayerDrawable
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.view.View
import android.webkit.JavascriptInterface
import android.webkit.GeolocationPermissions
import android.webkit.RenderProcessGoneDetail
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import org.json.JSONObject

/**
 * The whole app: one WebView showing the web app (frontend/demo) from the
 * phone's own copy (WebFiles), with a small bridge, window.ToojibeeAndroid
 * (frontend/demo/js/core/android.js), for what a WebView can't do itself.
 */
class MainActivity : Activity() {
    companion object {
        const val ACTION_REMINDER = "ir.toojibee.app.REMINDER"
        private const val REQ_FILE = 1
        private const val REQ_NOTIFY = 2
        private const val REQ_LOCK = 3
        private const val REQ_SAVE = 4
        private const val REQ_BANK_SMS = 5
        private const val REQ_WEATHER_LOCATION = 6
        private const val LOCK_AFTER_MS = 60_000L
        private const val MAX_SAVE = 8_000_000 // characters of a saved file
        private const val RELOAD_AFTER_MS = 10 * 60_000L
        /** The open app, if any (PhoneActions applies ticks through it). */
        @Volatile var current: java.lang.ref.WeakReference<MainActivity>? = null
    }

    private lateinit var web: WebView
    private val ui = Handler(Looper.getMainLooper())
    private var fileCallback: ValueCallback<Array<Uri>>? = null
    /** A file waiting for the Save screen's answer (saveFile). */
    private var pendingSave: String? = null
    private var pendingSmsOwner: String? = null
    private var pendingGeolocation: Pair<String, GeolocationPermissions.Callback>? = null
    private var pageReady = false
    private var pageVisible = false
    private var canvas = 0 // the theme's background color (status bar, splash, behind the page)
    private var leftAt = 0L
    private val prefs by lazy { getSharedPreferences("app", Context.MODE_PRIVATE) }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        pendingSmsOwner = savedInstanceState?.getString("pendingSmsOwner")
        WebFiles.init(this)
        // Splash: the logo on the app's last theme color (the theme's own
        // splash, drawable/splash.xml, covers the moment before this), shown
        // through the WebView until the page paints its first frame.
        val saved = prefs.getString("barColor", null)
        if (saved != null) setBars(saved, prefs.getBoolean("barLight", false))
        canvas = saved?.let { Color.parseColor(it) } ?: getColor(R.color.canvas)
        window.setBackgroundDrawable(LayerDrawable(arrayOf(ColorDrawable(canvas), getDrawable(R.drawable.splash_logo))))

        if (BuildConfig.DEBUG) WebView.setWebContentsDebuggingEnabled(true) // chrome://inspect
        web = WebView(this)
        web.setBackgroundColor(Color.TRANSPARENT)
        // Smoothness: tiles just outside the screen are drawn ahead, so a
        // scroll or a sliding panel doesn't show blank tiles; and the page's
        // renderer keeps a high priority while the app is on screen.
        web.settings.offscreenPreRaster = true
        if (Build.VERSION.SDK_INT >= 26) web.setRendererPriorityPolicy(WebView.RENDERER_PRIORITY_IMPORTANT, true)
        AppWeb.setup(web)
        // The visible app may request approximate weather location. Hidden PhoneActions pages stay disabled.
        web.settings.setGeolocationEnabled(true)
        web.addJavascriptInterface(Bridge(), "ToojibeeAndroid")
        current = java.lang.ref.WeakReference(this)
        web.webViewClient = Client()
        web.webChromeClient = Chrome()
        setContentView(web)

        if (intent?.action == Widgets.ADD) pendingJs = openAddJs
        if (savedInstanceState == null || web.restoreState(savedInstanceState) == null) web.loadUrl(startUrl(intent))
    }

    override fun onSaveInstanceState(outState: Bundle) {
        super.onSaveInstanceState(outState)
        outState.putString("pendingSmsOwner", pendingSmsOwner)
        web.saveState(outState)
    }

    /** Where to open: an app link, a tapped reminder, or the app's start page. */
    private fun startUrl(intent: Intent?): String {
        val data = intent?.data
        if (data != null && WebFiles.isAppPage(data)) return data.toString()
        if (intent?.action == ACTION_REMINDER) {
            val target = listOf("kind", "id", "date").joinToString("|") { intent.getStringExtra(it) ?: "" }
            return WebFiles.START + "#reminder=" + Uri.encode(target)
        }
        return WebFiles.START
    }

    /** The desk widget's +: today, with the add menu open (once the app has booted). */
    private val openAddJs = "(function go(){if(typeof state==='undefined'||state.booting||!document.getElementById('page-home'))return setTimeout(go,300);" +
        "state.homeDate=new Date(today);state.selectedDate=new Date(today);state.menuPanelOpen=false;state.navExpanded=true;render();})()"
    private var pendingJs: String? = null

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        val data = intent.data
        when {
            intent.action == Widgets.ADD -> if (pageReady) web.evaluateJavascript(openAddJs, null) else pendingJs = openAddJs
            data != null && WebFiles.isAppPage(data) -> web.loadUrl(data.toString())
            intent.action == ACTION_REMINDER && pageReady -> {
                val d = JSONObject()
                listOf("kind", "id", "date").forEach { d.put(it, intent.getStringExtra(it) ?: "") }
                web.evaluateJavascript("typeof openReminderTarget==='function'&&openReminderTarget($d)", null)
            }
            intent.action == ACTION_REMINDER -> web.loadUrl(startUrl(intent))
        }
    }

    /* ---- app lock (Settings → Period → "App lock", the page's setLock) ----
       The phone's own screen lock (PIN, pattern, fingerprint) through the
       system's confirm screen: no library, nothing stored but on/off. Asked
       when the app opens and after it was away more than a minute;
       cancelling it closes the app. */
    private var unlocked = false
    private fun lockOn() = prefs.getBoolean("appLock", false)
    private fun askUnlock() {
        val km = getSystemService(KeyguardManager::class.java)
        @Suppress("DEPRECATION")
        val i = if (km.isDeviceSecure) km.createConfirmDeviceCredentialIntent(getString(R.string.app_name), getString(R.string.lock_desc)) else null
        if (i == null) { unlocked = true; return } // no screen lock on the phone: nothing to ask
        @Suppress("DEPRECATION") startActivityForResult(i, REQ_LOCK)
    }

    override fun onResume() {
        super.onResume()
        AppWeb.applyTextScale(web)
        if (leftAt > 0 && System.currentTimeMillis() - leftAt > LOCK_AFTER_MS) unlocked = false
        if (lockOn() && !unlocked) askUnlock()
        Reminders.appOnScreen = true
        web.onResume()
        web.resumeTimers()
        // A newer copy of the app's files came in while it was away a while: start it fresh.
        if (leftAt > 0 && System.currentTimeMillis() - leftAt > RELOAD_AFTER_MS && WebFiles.updateWaiting()) {
            WebFiles.activate()
            web.loadUrl(WebFiles.START)
        }
        leftAt = 0
        financeSmsChanged()
        WebFiles.checkForUpdate()
    }

    override fun onConfigurationChanged(newConfig: android.content.res.Configuration) {
        super.onConfigurationChanged(newConfig)
        AppWeb.applyTextScale(web)
    }

    override fun onPause() {
        super.onPause()
        Reminders.appOnScreen = false
        // Reminders due so far were the web app's (it checks every 30 s).
        Reminders.markHandled(this, System.currentTimeMillis() - 30_000)
        Reminders.scheduleNext(this)
        leftAt = System.currentTimeMillis()
        web.onPause()
        // Let the page save first ('visibilitychange'), then stop its timers.
        ui.postDelayed({ if (!Reminders.appOnScreen) web.pauseTimers() }, 2000)
    }

    override fun onDestroy() {
        if (current?.get() === this) current = null
        cancelGeolocation()
        web.destroy()
        super.onDestroy()
    }

    /** Ticks from a notification or a widget (PhoneActions): the page applies them now. */
    fun applyPhoneActions() {
        if (!pageReady) return // the page applies them itself once it has booted (startReminders)
        web.resumeTimers()
        web.evaluateJavascript("typeof applyPhoneActions==='function'&&applyPhoneActions()", null)
        // In the background, the timers stop again once the save has had time to go out.
        if (!Reminders.appOnScreen) ui.postDelayed({ if (!Reminders.appOnScreen) web.pauseTimers() }, 8000)
    }

    @Deprecated("Still the way to handle Back on Android 7–12")
    override fun onBackPressed() {
        // js/core/back-nav.js mirrors the app's open layers as history entries.
        if (web.canGoBack()) web.goBack() else @Suppress("DEPRECATION") super.onBackPressed()
    }

    private fun setBars(color: String, light: Boolean) {
        val c = try { Color.parseColor(color) } catch (e: IllegalArgumentException) { return }
        canvas = c
        window.statusBarColor = c
        window.navigationBarColor = c
        if (pageVisible) { window.setBackgroundDrawable(ColorDrawable(c)); web.setBackgroundColor(c) }
        var flags = window.decorView.systemUiVisibility
        flags = if (light) flags or View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR else flags and View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR.inv()
        if (Build.VERSION.SDK_INT >= 26) {
            flags = if (light) flags or View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR else flags and View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR.inv()
        }
        @Suppress("DEPRECATION")
        window.decorView.systemUiVisibility = flags
    }

    private fun openOutside(uri: Uri) {
        try { startActivity(Intent(Intent.ACTION_VIEW, uri)) } catch (e: ActivityNotFoundException) { /* nothing can open it */ }
    }

    private inner class Client : WebViewClient() {
        override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): WebResourceResponse? = AppWeb.intercept(request)

        override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
            if (WebFiles.isAppPage(request.url)) return false
            openOutside(request.url) // the website's other pages, mail, phone, other sites
            return true
        }

        // Which page is open decides whether the bridge answers (AppWeb.trustedPage).
        override fun onPageStarted(view: WebView, url: String?, favicon: android.graphics.Bitmap?) {
            cancelGeolocation()
            AppWeb.pageChanged(url)
        }
        override fun doUpdateVisitedHistory(view: WebView, url: String?, isReload: Boolean) { AppWeb.pageChanged(url) }

        override fun onPageFinished(view: WebView, url: String) {
            AppWeb.pageChanged(url)
            pageReady = true
            pendingJs?.let { web.evaluateJavascript(it, null); pendingJs = null }
        }

        // The page's first frame is on screen: the splash goes, and the
        // WebView takes the theme color (no see-through while it reloads).
        override fun onPageCommitVisible(view: WebView, url: String) {
            if (pageVisible) return
            pageVisible = true
            window.setBackgroundDrawable(ColorDrawable(canvas))
            web.setBackgroundColor(canvas)
        }

        override fun onRenderProcessGone(view: WebView, detail: RenderProcessGoneDetail): Boolean {
            recreate()
            return true
        }
    }

    private inner class Chrome : WebChromeClient() {
        override fun onGeolocationPermissionsShowPrompt(origin: String, callback: GeolocationPermissions.Callback) {
            cancelGeolocation()
            if (origin.trimEnd('/') != "https://toojibee.ir" || !AppWeb.trustedPage || (lockOn() && !unlocked)) {
                callback.invoke(origin, false, false); return
            }
            if (checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED) {
                callback.invoke(origin, true, false)
            } else {
                pendingGeolocation = origin to callback
                requestPermissions(arrayOf(Manifest.permission.ACCESS_COARSE_LOCATION), REQ_WEATHER_LOCATION)
            }
        }

        override fun onGeolocationPermissionsHidePrompt() { pendingGeolocation = null }

        // <input type="file"> (profile photo, attachments)
        override fun onShowFileChooser(view: WebView, callback: ValueCallback<Array<Uri>>, params: FileChooserParams): Boolean {
            fileCallback?.onReceiveValue(null)
            fileCallback = callback
            return try {
                startActivityForResult(params.createIntent(), REQ_FILE); true
            } catch (e: ActivityNotFoundException) {
                fileCallback = null; false
            }
        }
    }

    private fun cancelGeolocation() {
        val pending = pendingGeolocation; pendingGeolocation = null
        pending?.second?.invoke(pending.first, false, false)
    }

    @Deprecated("Activity's own result callback; no AndroidX here")
    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        if (requestCode == REQ_FILE) {
            fileCallback?.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(resultCode, data))
            fileCallback = null
        } else if (requestCode == REQ_LOCK) {
            if (resultCode == RESULT_OK) unlocked = true else finish()
        } else if (requestCode == REQ_SAVE) {
            // The place picked in the system's Save screen: write the file there.
            val text = pendingSave; pendingSave = null
            val uri = data?.data
            if (resultCode == RESULT_OK && uri != null && text != null) try {
                contentResolver.openOutputStream(uri)?.use { it.write(text.toByteArray(Charsets.UTF_8)) }
            } catch (e: Exception) { }
        } else @Suppress("DEPRECATION") super.onActivityResult(requestCode, resultCode, data)
    }

    override fun onRequestPermissionsResult(requestCode: Int, permissions: Array<out String>, grantResults: IntArray) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults)
        if (requestCode == REQ_WEATHER_LOCATION) {
            val pending = pendingGeolocation; pendingGeolocation = null
            val allowed = checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED && AppWeb.trustedPage && (!lockOn() || unlocked)
            pending?.second?.invoke(pending.first, allowed, false)
        }
        if (requestCode == REQ_NOTIFY) answerPermission()
        if (requestCode == REQ_BANK_SMS) {
            pendingSmsOwner?.let { BankSms.setEnabled(this, it, true) }
            pendingSmsOwner = null
            financeSmsChanged()
        }
    }

    internal fun financeSmsChanged() {
        if (pageReady && AppWeb.trustedPage) {
            web.evaluateJavascript("typeof window.toojibeeFinanceSmsChanged==='function'&&window.toojibeeFinanceSmsChanged()", null)
        }
    }

    private fun notifyPermission(): String {
        val enabled = getSystemService(android.app.NotificationManager::class.java).areNotificationsEnabled()
        if (Build.VERSION.SDK_INT < 33) return if (enabled) "granted" else "denied"
        if (checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED) return if (enabled) "granted" else "denied"
        // Android asks twice at most; after that only Settings can allow it.
        val asked = prefs.getBoolean("notifyAsked", false)
        return if (asked && !shouldShowRequestPermissionRationale(Manifest.permission.POST_NOTIFICATIONS)) "denied" else "default"
    }

    private fun answerPermission() {
        web.evaluateJavascript("window.toojibeePermission&&window.toojibeePermission('${notifyPermission()}')", null)
    }

    /** window.ToojibeeAndroid — called from the page's JavaScript thread.
     *  Only the app's own page gets answers (AppWeb.trustedPage); every
     *  argument is size-capped or checked against the known values. */
    private inner class Bridge {
        private val ok get() = AppWeb.trustedPage

        @JavascriptInterface fun haptic(ms: Int) {
            if (!ok) return
            ui.post {
                if (!ok || isFinishing || !web.hasWindowFocus()) return@post
                if (android.provider.Settings.System.getInt(contentResolver, android.provider.Settings.System.HAPTIC_FEEDBACK_ENABLED, 1) == 0) return@post
                try {
                    val vibrator = getSystemService(android.content.Context.VIBRATOR_SERVICE) as android.os.Vibrator
                    if (vibrator.hasVibrator()) {
                        val duration = ms.coerceIn(1, 200).toLong()
                        if (android.os.Build.VERSION.SDK_INT >= 26) vibrator.vibrate(android.os.VibrationEffect.createOneShot(duration, android.os.VibrationEffect.DEFAULT_AMPLITUDE))
                        else @Suppress("DEPRECATION") vibrator.vibrate(duration)
                    }
                } catch (_: Exception) { }
            }
        }


        @JavascriptInterface fun financeSeal(uid: String?, plain: String?): String =
            if (ok) FinanceCrypto.seal(uid, plain) else ""

        @JavascriptInterface fun financeOpen(uid: String?, sealed: String?): String =
            if (ok) FinanceCrypto.open(uid, sealed) else ""

        @JavascriptInterface fun financeSmsStatus(uid: String?): String =
            if (ok) BankSms.status(this@MainActivity, uid) else "disabled"

        @JavascriptInterface fun financeSmsDrafts(uid: String?): String =
            if (ok) BankSms.drafts(this@MainActivity, uid) else "[]"

        @JavascriptInterface fun financeSmsDismiss(uid: String?, id: String?): Boolean =
            ok && BankSms.dismiss(this@MainActivity, uid, id)

        @JavascriptInterface fun financeSmsSetEnabled(uid: String?, enabled: Boolean) {
            if (!ok || !BankSms.validOwner(uid)) return
            ui.post {
                if (!ok || BankSms.status(this@MainActivity, uid) == "other-account") return@post
                if (!enabled) {
                    if (pendingSmsOwner == uid) pendingSmsOwner = null
                    BankSms.setEnabled(this@MainActivity, uid, false)
                    financeSmsChanged()
                } else if (BankSms.permitted(this@MainActivity)) {
                    BankSms.setEnabled(this@MainActivity, uid, true)
                    financeSmsChanged()
                } else if (pendingSmsOwner == null) {
                    pendingSmsOwner = uid
                    requestPermissions(arrayOf(Manifest.permission.RECEIVE_SMS), REQ_BANK_SMS)
                }
            }
        }

        @JavascriptInterface fun permission(): String = if (ok) notifyPermission() else "denied"

        @JavascriptInterface fun requestPermission() { if (!ok) return; ui.post {
            if (Build.VERSION.SDK_INT >= 33 && notifyPermission() == "default") {
                prefs.edit().putBoolean("notifyAsked", true).apply()
                requestPermissions(arrayOf(Manifest.permission.POST_NOTIFICATIONS), REQ_NOTIFY)
            } else answerPermission()
        } }

        @JavascriptInterface fun schedule(json: String?) { if (ok) AppWeb.json(json)?.let { Reminders.save(this@MainActivity, it) } }

        @JavascriptInterface fun takeShown(): String = if (ok) Reminders.takeShown(this@MainActivity) else "[]"

        @JavascriptInterface fun show(title: String?, body: String?, tag: String?, kind: String?, id: String?, date: String?) {
            if (!ok) return
            Reminders.show(this@MainActivity, AppWeb.text(title, 300), AppWeb.text(body, 1000), AppWeb.text(tag, 300),
                AppWeb.kind(kind), AppWeb.text(id, 100), AppWeb.text(date, 10))
        }

        @JavascriptInterface fun showAlarm(title: String?, body: String?, slot: String?, kind: String?, id: String?, date: String?) {
            if (!ok) return
            val r = JSONObject().put("title", AppWeb.text(title, 300)).put("body", AppWeb.text(body, 1000))
                .put("slot", AppWeb.text(slot, 300)).put("kind", AppWeb.kind(kind)).put("id", AppWeb.text(id, 100))
                .put("date", AppWeb.text(date, 10)).put("delivery", "alarm").put("at", System.currentTimeMillis())
            ui.post { if (ok && web.hasWindowFocus()) Reminders.showAlarm(this@MainActivity, r) }
        }

        @JavascriptInterface fun setAlarmContext(json: String?) {
            if (ok) AppWeb.json(json)?.let { try { AlarmDelivery.setContext(this@MainActivity, JSONObject(it)) } catch (_: Exception) {} }
        }

        @JavascriptInterface fun openAlarmSettings() { if (!ok) return; ui.post {
            if (!ok || !web.hasWindowFocus()) return@post
            val action = if (Build.VERSION.SDK_INT >= 34) android.provider.Settings.ACTION_MANAGE_APP_USE_FULL_SCREEN_INTENT
                else android.provider.Settings.ACTION_APPLICATION_DETAILS_SETTINGS
            try { startActivity(Intent(action, Uri.parse("package:$packageName"))) } catch (_: ActivityNotFoundException) {}
        } }

        @JavascriptInterface fun share(title: String?, text: String?) { if (!ok) return; ui.post {
            val send = Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_SUBJECT, AppWeb.text(title, 300)).putExtra(Intent.EXTRA_TEXT, AppWeb.text(text))
            try { startActivity(Intent.createChooser(send, getString(R.string.share_title))) } catch (e: ActivityNotFoundException) { }
        } }

        /** A share card picture (APK 1.4+): a PNG in the cache, shared through ShareFiles. */
        @JavascriptInterface fun shareImage(name: String?, base64: String?) { if (!ok) return
            val bytes = try { android.util.Base64.decode(AppWeb.text(base64, 12_000_000), android.util.Base64.DEFAULT) } catch (e: Exception) { return }
            if (bytes.size < 8 || bytes[1] != 'P'.code.toByte()) return // a PNG only
            val file = java.io.File(ShareFiles.dir(this@MainActivity), AppWeb.text(name, 60).replace(Regex("[^\\w.-]"), "_").ifEmpty { "toojibee.png" })
            try { file.writeBytes(bytes) } catch (e: Exception) { return }
            ui.post {
                val uri = ShareFiles.uri(file.name)
                val send = Intent(Intent.ACTION_SEND).setType("image/png").putExtra(Intent.EXTRA_STREAM, uri)
                    .putExtra(Intent.EXTRA_TEXT, "https://toojibee.ir/").addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                send.clipData = android.content.ClipData.newRawUri("", uri)
                try { startActivity(Intent.createChooser(send, getString(R.string.share_title))) } catch (e: ActivityNotFoundException) { }
            }
        }

        /** A backup or calendar file (APK 1.4+): the system's Save screen, no storage permission. */
        @JavascriptInterface fun saveFile(name: String?, mime: String?, text: String?) { if (!ok) return; ui.post {
            pendingSave = AppWeb.text(text, MAX_SAVE)
            val i = Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                .setType(if (mime == "text/calendar") "text/calendar" else "application/json").putExtra(Intent.EXTRA_TITLE, AppWeb.text(name, 100).replace(Regex("[^\\w.-]"), "_"))
            try { @Suppress("DEPRECATION") startActivityForResult(i, REQ_SAVE) } catch (e: ActivityNotFoundException) { pendingSave = null }
        } }

        @JavascriptInterface fun copy(text: String?) { if (!ok) return; ui.post {
            // The web app shows its own "copied" toast.
            getSystemService(ClipboardManager::class.java).setPrimaryClip(ClipData.newPlainText("Toojibee", AppWeb.text(text)))
        } }

        @JavascriptInterface fun setBars(color: String?, light: Boolean) {
            val c = AppWeb.color(color) ?: return
            if (!ok) return
            ui.post {
                prefs.edit().putString("barColor", c).putBoolean("barLight", light).apply()
                this@MainActivity.setBars(c, light)
            }
        }

        // APK 1.1: the notification buttons' language, and ticks made outside the app.
        @JavascriptInterface fun setLang(lang: String?) { if (ok) Reminders.setLang(this@MainActivity, AppWeb.lang(lang)) }
        @JavascriptInterface fun takeActions(): String = if (ok) PhoneActions.take(this@MainActivity) else "[]"
        @JavascriptInterface fun actionsApplied() {}

        // APK 1.3: reminders — a deleted item's notifications, what may delay them, a test, the system screens to fix it.
        @JavascriptInterface fun cancelItem(kind: String?, id: String?) { if (ok) Reminders.cancelItem(this@MainActivity, AppWeb.kind(kind), AppWeb.text(id, 100)) }
        @JavascriptInterface fun reminderHealth(): String = if (ok) Reminders.health(this@MainActivity) else "{}"
        @JavascriptInterface fun testReminder() { if (ok) Reminders.test(this@MainActivity) }
        @JavascriptInterface fun openReminderSettings(what: String?) { if (!ok) return; ui.post {
            val i = when {
                what == "exact" && Build.VERSION.SDK_INT >= 31 -> Intent(android.provider.Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM, Uri.parse("package:$packageName"))
                what == "battery" -> Intent(android.provider.Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS)
                else -> Intent(android.provider.Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:$packageName"))
            }
            try { startActivity(i) } catch (e: ActivityNotFoundException) {
                try { startActivity(Intent(android.provider.Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:$packageName"))) } catch (e2: ActivityNotFoundException) { }
            }
        } }

        // APK 1.3: the app lock. 'no_lock' when the phone has no screen lock to ask for.
        @JavascriptInterface fun lockOn(): Boolean = ok && this@MainActivity.lockOn()
        @JavascriptInterface fun setLock(on: Boolean): String {
            if (!ok) return "denied"
            if (on && !getSystemService(KeyguardManager::class.java).isDeviceSecure) return "no_lock"
            prefs.edit().putBoolean("appLock", on).apply()
            unlocked = true // just set by the person themselves
            return "ok"
        }
        @JavascriptInterface fun setWidgets(json: String?) {
            if (ok) AppWeb.json(json)?.let { try { Widgets.save(this@MainActivity, it) } catch (e: Exception) { /* not valid JSON: ignored */ } }
        }
    }
}
