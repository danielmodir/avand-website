# Toojibee for Android

Signed1.5.2/code18 adds the shared Finance transaction hold/delete menu with
six-second Undo. Main-host publication is paused by the owner; syncing deletion
requires the matching PHP endpoint to be published. Offline local wallets work
without the API. No new native bridge or permission is introduced.

Release label1.5.1/code17 includes the owner's intervening compact-calendar
and profile-menu fixes in assets2026-12-15.12.
The public label overrides earlier development labels; code17 remains monotonic
so Android can install it as an update with the existing release signing key.

Source 1.7.4/code15 adds optional foreground **approximate** location for the
in-app weather widget. Only the visible trusted app WebView enables geolocation;
`Chrome` requests `ACCESS_COARSE_LOCATION` after the page's explicit action and
does not retain an origin permission. Navigation/destruction cancel pending
callbacks. Hidden PhoneActions pages stay disabled; no fine/background location
permission or background tracking is added. Kotlin compilation passed; physical
permission/location behavior still needs device QA and a new APK. No APK was
packaged or released in this change. W12/W13 are in-app widgets; the native
launcher picker retains W01–W11.

Source 1.7.3/code14 respects the user's text preference through an Android
SP-to-DP body-text reference mapped into WebView textZoom, refreshed on resume
and configuration changes. Pinch zoom is enabled without decorative zoom buttons.
It is a single WebView text percentage, not exact per-size nonlinear SP rendering.
These native changes require a new APK; the 2026-12-15.2 web preview alone cannot
change an already-installed APK. Keyboard/text behavior still needs device QA.

The Android app is the web app (`frontend/demo/`) in a WebView, plus a thin
native layer (Kotlin, no AndroidX / Firebase / other libraries, ~1 MB APK).
Package `ir.toojibee.app`, Android 7.0+ (API 24).

Same look, animations and behaviour as the web app, because it *is* the web
app. The native side only adds what a WebView can't do:

| What | Where |
|---|---|
| The app's files from the phone (opens offline, instantly) | `WebFiles.kt` |
| Updates of those files without a new APK (only changed files) | `WebFiles.kt` + `demo/app-files.json` |
| Optional full-screen alarms with the phone default alarm sound, dismiss/snooze and OS permission fallback | `AlarmDelivery.kt` + `Reminders.kt` |
| Reminders as phone notifications, offline, app closed, after a restart | `Reminders.kt` + `js/core/notify.js` |
| Back button, share sheet, clipboard, status bar colors, file picker | `MainActivity.kt` + `js/core/android.js` |
| «انجام شد» / «بعداً یادم بنداز» on reminders; ticks applied while the app is closed (hidden page run as a job) | `PhoneActions.kt` + `applyPhoneActions` in `js/core/android.js` |
| Home-screen widgets: all 11 Profile widget types, plus the compatible date, month, planning and period providers | `Widgets.kt` + `widgetData` / `widgetDashboardData` in `js/core/android.js` |
| Encrypt/decrypt the offline finance vault with a non-exportable device key | `FinanceCrypto.kt` + guarded bridge methods in `MainActivity.kt` |
| Receive future bank SMS as private drafts after opt-in | `BankSms.kt`, `BankSmsParser.kt`, and the finance bridge in `MainActivity.kt` |
| Smoothness: splash, WebView pre-raster, lighter effects on weak phones (`html[data-lite]`) | `MainActivity.kt`, `css/theme.css`, `index.html` |

Widgets and notification buttons never compute dates or items natively: the
web app hands over ready data (days ahead), so they always agree with it.
The theme pre-paint script also calls the existing setBars bridge so system bars
match the header surface immediately, including system light/dark changes.

## Profile widgets on the phone home screen (1.6.0)

The launcher's widget picker offers each Profile type separately: important
occasions (W01), countdowns (W02), starred occasions (W03), events (W04), today's
tasks (W05), task report (W06), today's habits (W07), habit report (W08), balance
(W09), debts/receivables (W10), and cycle summary (W11). Existing four native
provider names remain valid, so an APK update preserves placed widgets.

These are native RemoteViews, without a WebView, third-party library or network
request. They receive display-only projections from `DashboardData.get`, using
the saved Profile settings for that type even if it is not placed in Profile.
Resize changes the visible row count; tap a heading to open its source desk,
or a row to open the corresponding item or occasion. Reports include progress;
habit rows include tracker progress. The theme colors and language come from
the app. Launcher labels support Persian and English.

Finance and cycle summaries are masked by default. Explicitly saving
`hidden:false` in Profile reveals them; cycle data remains suppressed in discreet
mode and while app lock is enabled. Restricted/disabled sources produce no private
rows. Logout/account changes clear the native snapshot before its debounced
replacement, and queued legacy task/habit ticks are discarded when the owner
changes. A boot-time clear preserves only the previous owner marker, so the
same account's pending ticks can still be applied after boot.

All eleven snapshots work offline for the day they were generated. After the
day changes they show a refresh prompt until the app opens and projects current
data. They never calculate tomorrow's reports, cycles or balances natively.
The existing date/month/planning providers retain their precomputed future days.
Older APKs safely ignore the added JSON fields and continue using `setWidgets`;
adding these eleven providers requires installing the new APK.

Checks: `node tests/android-dashboard-widgets.test.js`; native compilation:
`gradlew.bat :app:assembleDebug --offline`. Actual launcher placement, resize,
reboot, midnight, tap navigation and account privacy still require a real phone
or emulator before distribution.

New bridge methods are only called when they exist (`typeof … === 'function'`),
so app-file updates keep working on older APKs.

## Bank SMS drafts

Bank SMS capture starts after the user turns it on in Finance and grants Android's
SMS permission. The APK processes future broadcasts locally. It recognizes
structured transaction alerts with an amount and a credit or debit indicator.
The draft keeps the SMS timestamp, amount and unit when stated, last four account
digits and reported balance when available, and a source fingerprint for duplicate
delivery. Unrecognized alerts, personal messages, and messages containing a
one-time code are discarded. The queue is encrypted with Android Keystore and
accessible from the account that enabled capture. Turning it off clears its local
draft queue. The user reviews and confirms each draft in Finance before posting.

Run the synthetic parser checks with `gradlew.bat :app:checkBankSmsParser`.
Before distributing the APK, test permission grant, denial and revocation using
the intended installer on real phones, and verify recognition with anonymized
alerts from supported bank senders. Android restricts `RECEIVE_SMS` to grants
allowed by the installer of record.
[Android permission reference](https://developer.android.com/reference/android/Manifest.permission#RECEIVE_SMS)

## How it fits together

- The page is loaded from `https://toojibee.ir/demo/`, but every file listed
  in `demo/app-files.json` is answered from the phone (`shouldInterceptRequest`).
  Everything else — the API at `/api/v1`, uploaded pictures — goes to the
  network as on the website. Same origin, so `js/config.js`, sign-in and the
  account are exactly the website's.
- Account data offline: `js/services/api-php.js` keeps the last copy on the
  device and sends changes made offline once the connection is back (this
  works the same on the website).
- `deploy/build-site-zip.ps1` writes `demo/app-files.json` (path → SHA-256,
  first 16 hex) for every site deploy. An installed app fetches it when it
  comes to the front (at most hourly, ETag → usually an empty 304), downloads
  only the files whose hash changed, and switches to them the next time the
  page loads (cold start, or back after 10+ minutes away).
  `minApp` in that file is the oldest `versionCode` the files work with:
  raise it when the web app starts relying on a new bridge method.
- `window.ToojibeeAndroid` (the bridge) exists only inside the app;
  `js/core/android.js` and the `androidApp` checks in `notify.js` / `util.js`
  do nothing on the website.

## Building

Needs the Android SDK (platform 34, build-tools 34) and a JDK 17–20.

```
powershell -ExecutionPolicy Bypass -File deploy\build-android.ps1
```

builds the site package (so the APK carries exactly what the live site
serves), copies the app files into `app/src/main/assets/web/`, and runs Gradle.
Without `android/keystore.properties` it makes a **debug** APK (testing only);
with it, a signed, shrunk **release** APK. Output: `dist/toojibee-<version>.apk`
with its size and SHA-256. Flags: `-Debug`, `-SkipSite` (reuse `dist/stage`),
`-Offline` (Gradle from its local cache).

### The release key

Created once, by the repo owner, with `deploy\make-keystore.ps1` (asks for the
password; nobody else sees it). It writes `android/toojibee-release.jks` and
`android/keystore.properties`, both git-ignored. **Back up both and the
password**: an update signed with any other key won't install over the app.

### A new version

Bump `versionCode` (+1) and `versionName` in `app/build.gradle.kts` only when
the native side changed; web-only changes reach installed apps by themselves
after the site deploy.

To publish an APK: copy `dist/toojibee-<version>.apk` to
`frontend/download/`, point both download pages (`frontend/fa|en/download/`)
at it and update their version, build date, size and SHA-256 line, then
deploy the site. The same APK goes to Bazaar / Myket (uploaded by the repo
owner with their developer account).

## Completion feedback (1.6.1)

The trusted foreground page can request a bounded 1–200ms haptic through
`ToojibeeAndroid.haptic(ms)`. It respects the system haptic switch and the
in-app Touch feedback preference. Task completion and the once-per-day personal
habit milestone use transition checks; loading/rendering never vibrates. Browser
fallback uses navigator.vibrate when supported; iOS browsers may ignore it.

## Alarm delivery (1.7.0)

Task, Habit and Event reminders can select Notification or Alarm. Alarms use a
bounded media-playback foreground service and the system default alarm tone.
Android 14 full-screen access and notification/exact-alarm permissions remain
under user and OS control; the reminder subview links to the relevant setting.
Missed alarms use ordinary notification catch-up. Sign-out/account changes stop
playback and clear schedules and snoozes. No volume or silent-mode override is
used. The browser fallback rings only while open, with generated sound.
Native lock-screen/audio behavior still needs physical phone verification.
