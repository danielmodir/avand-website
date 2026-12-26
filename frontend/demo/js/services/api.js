/* ============================================================================
   Toojibee API client (Django backend, backend/README.md). Plain fetch, no
   SDK, no CDN. Exposes the same `Cloud` interface the app has always used,
   so nothing outside this file knows which backend it talks to.

   It also translates between the shapes the app keeps in memory and the
   API's tables:
     task.subtasks[]            <-> child tasks (parent_id)
     task.done / skipped        <-> a task_occurrence on the task's date
     task.statusByDate          <-> one task_occurrence per day (repeating)
     habit.completed/skippedDates <-> habit_logs
     task.category (a name)     <-> categories (created on first use)
     photos (data: URLs)        <-> uploaded files + attachments

   Writes to the same item are queued so they reach the server in order.
   Every write sends the `version` it last saw; if another device changed
   the item meanwhile (409), this device's edit is re-applied on top
   (last write wins per item) instead of being lost silently.

   Only talks to the project's own API (CLAUDE.md /demo/ exception).
   ========================================================================= */
(function (global) {
  'use strict';

  var CONFIG = global.TOOJIBEE_CONFIG || {};
  var BASE = (CONFIG.apiBase || '').replace(/\/$/, '');
  var SESSION_KEY = 'toojibee_session';
  var GOOGLE_VERIFIER_KEY = 'toojibee-google-verifier';

  function uuid() {
    if (global.crypto && global.crypto.randomUUID) return global.crypto.randomUUID();
    var b = new Uint8Array(16);
    global.crypto.getRandomValues(b);
    b[6] = (b[6] & 0x0f) | 0x40; b[8] = (b[8] & 0x3f) | 0x80;
    var h = Array.from(b, function (x) { return x.toString(16).padStart(2, '0'); }).join('');
    return h.slice(0, 8) + '-' + h.slice(8, 12) + '-' + h.slice(12, 16) + '-' + h.slice(16, 20) + '-' + h.slice(20);
  }

  // ── session ───────────────────────────────────────────────────────────
  // Owner-approved persistent web/PWA sessions (2026-12-15). Explicit
  // logout and server expiry still revoke them. Migrate the active tab once.
  function sessionStore() {
    try {
      localStorage.setItem('toojibee-session-probe', '1');
      localStorage.removeItem('toojibee-session-probe');
      var old = sessionStorage.getItem(SESSION_KEY);
      if (!localStorage.getItem(SESSION_KEY) && old) localStorage.setItem(SESSION_KEY, old);
      sessionStorage.removeItem(SESSION_KEY);
      var current = null;
      try { current = JSON.parse(localStorage.getItem(SESSION_KEY) || 'null'); }
      catch (e) { localStorage.removeItem(SESSION_KEY); }
      if (current && !current.session_instance) { current.session_instance = Date.now() + ':' + Math.random(); localStorage.setItem(SESSION_KEY, JSON.stringify(current)); }
      return localStorage;
    } catch (e) { return sessionStorage; }
  }
  function sessionLock(work, signal) {
    if (navigator.locks && navigator.locks.request) return navigator.locks.request('toojibee-refresh:' + BASE, { signal: signal }, work);
    // Older WebViews still serialize requests in this app instance.
    return work();
  }
  var SESSION_STORE = sessionStore();
  function loadSession() { try { return JSON.parse(SESSION_STORE.getItem(SESSION_KEY)); } catch (e) { return null; } }
  function storeSession(t, continuing) {
    var previous = continuing && loadSession();
    var s = { access_token: t.access_token, refresh_token: t.refresh_token, user_id: t.user_id, session_instance: previous && previous.session_instance || Date.now() + ':' + Math.random() };
    try { SESSION_STORE.setItem(SESSION_KEY, JSON.stringify(s)); } catch (e) { /* private mode */ }
    return s;
  }
  function clearSession() { try { SESSION_STORE.removeItem(SESSION_KEY); } catch (e) { /* ignore */ } }
  function hasSession() { return !!(BASE && loadSession()); }
  function isConfigured() { return !!BASE; }

  /* Hooks the app sets: onSessionExpired(), and onPhotoLoaded(itemId, url)
     / onAvatarLoaded(url) once a private photo has been fetched. */
  var api = { onSessionExpired: null, onPhotoLoaded: null, onAvatarLoaded: null };
  var refreshing = null;

  function deviceMeta() {
    // The Android app (its bridge, js/core/android.js) signs in as "android":
    // the admin's device numbers count it apart from the browser.
    if (global.ToojibeeAndroid) return { platform: 'android', device_name: 'Toojibee Android' };
    return { platform: 'web', device_name: (navigator.userAgentData && navigator.userAgentData.platform) || 'Browser' };
  }

  function ApiError(status, body) {
    var err = new Error((body && (body.detail && typeof body.detail === 'string' ? body.detail : body.error)) || 'Request failed');
    err.status = status; err.code = body && body.error; err.body = body;
    return err;
  }

  async function refresh(expected) {
    // One refresh at a time: parallel 401s all wait for the same rotation,
    // otherwise the second would present an already-rotated token and the
    // server would (correctly) sign the user out everywhere.
    if (!refreshing) {
      var rotate = async function (signal) {
        var s = loadSession();
        if (!s || !s.refresh_token) return false;
        if (s.user_id !== expected.user_id) return false;
        if (s.access_token !== expected.access_token) return true;
        var res = await fetch(BASE + '/auth/refresh', {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, signal:signal,
          body: JSON.stringify({ refresh_token: s.refresh_token }),
        }).catch(function () { return null; });
        if (!res) throw ApiError(0, {error:'network_error'});
        if (res.status === 401) return false;
        if (!res.ok) throw ApiError(res.status, {error:'server_error'});
        var tokens = await res.json();
        if (loadSession()?.refresh_token !== s.refresh_token) return false;
        storeSession(tokens, true);
        return true;
      };
      refreshing = (global.RequestPolicy?RequestPolicy.deadline(signal => sessionLock(() => rotate(signal), signal),15000):sessionLock(() => rotate())).finally(function () { setTimeout(function () { refreshing = null; }, 0); });
    }
    return refreshing;
  }

  function request(method,path,body,opts){
    body=global.RequestPolicy?RequestPolicy.body(path,body):body;
    const session=loadSession(),scope=BASE+'|'+(session?.user_id||'anonymous')+'|'+(session?.access_token||'');
    const send=()=>{
      if(opts?.auth!==false&&(loadSession()?.user_id||'')!==(session?.user_id||''))throw ApiError(401,{error:'session_changed'});
      const execute=signal=>sendRequest(method,path,body,{...opts,signal});
      return global.RequestPolicy?RequestPolicy.deadline(execute,opts?.timeoutMs||((opts?.raw||opts?.blob||(typeof FormData!=='undefined'&&body instanceof FormData))?60000:method==='GET'?15000:30000),opts?.signal):execute(opts?.signal);
    };
    if(opts?.raw)return send();
    return global.RequestPolicy?RequestPolicy.dispatch(method,path,body,scope,send):send();
  }
  async function sendRequest(method, path, body, opts) {
    opts = opts || {};
    var headers = {};
    var s = loadSession();
    if (s && opts.auth !== false) headers.Authorization = 'Bearer ' + s.access_token;
    var payload;
    if (body instanceof FormData) payload = body;
    else if (body !== undefined) { headers['Content-Type'] = 'application/json'; payload = global.RequestPolicy?RequestPolicy.stringify(body):JSON.stringify(body); }
    var res = await fetch(BASE + path, { method: method, headers: headers, body: payload, signal: opts.signal });
    if(opts.auth!==false&&s&&loadSession()?.user_id!==s.user_id)throw ApiError(401,{error:'session_changed'});
    if (res.status === 401 && opts.auth !== false && !opts.retried && s) {
      if (loadSession()?.user_id !== s.user_id) throw ApiError(401, {error:"session_changed"});
      var refreshed = await refresh(s);
      if (loadSession()?.user_id !== s.user_id) throw ApiError(401, {error:"session_changed"});
      if (refreshed) return sendRequest(method, path, body, Object.assign({}, opts, { retried: true }));
      clearSession();
      if (api.onSessionExpired) api.onSessionExpired();
    }
    if(opts.blob&&res.ok){
      const blob=await res.blob();
      if(s&&loadSession()?.user_id!==s.user_id)throw ApiError(401,{error:'session_changed'});
      return { blob, disposition:res.headers.get('Content-Disposition') };
    }
    if (opts.raw) return res;
    var text = await res.text();
    if(opts.auth!==false&&s&&loadSession()?.user_id!==s.user_id)throw ApiError(401,{error:'session_changed'});
    var data = text ? JSON.parse(text) : null;
    if (!res.ok) throw ApiError(res.status, data);
    return data;
  }

  // ── auth ──────────────────────────────────────────────────────────────
  // f: { email, password, username, gender, dob } — all required (auth.js).
  /* Sign-up sends a code to the email and returns { verify_required, email };
     verifyEmailCode() with that code signs in. (A server without the step
     answers with tokens straight away.) */
  async function signUp(f) {
    var r = await request('POST', '/auth/register', Object.assign({
      email: f.email, password: f.password, username: f.username,
    }, deviceMeta()), { auth: false });
    if (r && r.access_token) storeSession(r);
    return r;
  }
  async function verifyEmailCode(email, code) {
    storeSession(await request('POST', '/auth/email/code', Object.assign({ email: email, code: code }, deviceMeta()), { auth: false }));
  }
  function resendVerifyCode(email) { return request('POST', '/auth/email/code/resend', { email: email }, { auth: false }); }

  async function signIn(identifier, password) {
    var credentials = identifier.includes('@') ? { email: identifier } : { username: identifier };
    storeSession(await request('POST', '/auth/login', Object.assign(credentials, { password: password }, deviceMeta()), { auth: false }));
  }

  async function signInWithGoogle(emailHint) {
    if (!global.crypto || !global.crypto.getRandomValues || !global.crypto.subtle) throw new Error('google_sign_in_unavailable');
    var bytes = new Uint8Array(32);
    global.crypto.getRandomValues(bytes);
    var verifier = Array.from(bytes, function (x) { return x.toString(16).padStart(2, '0'); }).join('');
    var digest = await global.crypto.subtle.digest('SHA-256', Uint8Array.from(verifier, function (ch) { return ch.charCodeAt(0); }));
    var challenge = Array.from(new Uint8Array(digest), function (x) { return x.toString(16).padStart(2, '0'); }).join('');
    sessionStorage.setItem(GOOGLE_VERIFIER_KEY, verifier);
    try { localStorage.setItem(GOOGLE_VERIFIER_KEY, JSON.stringify({ verifier: verifier, expires: Date.now() + 600000 })); } catch (e) { /* tab verifier remains available */ }
    var back = global.location.origin + global.location.pathname;
    // Bind this optional hint to one challenge. Keep it out of the site's URL and access logs.
    var email = (emailHint || '').trim();
    if (email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      try {
        var startPath = new URL(BASE + '/auth/google/start', global.location.origin).pathname;
        document.cookie = 'tj_hint_' + challenge + '=' + encodeURIComponent(email) +
          '; Max-Age=60; Path=' + startPath + '; SameSite=Lax' +
          (global.location.protocol === 'https:' ? '; Secure' : '');
      } catch (e) { /* Google can still show its normal chooser. */ }
    }
    global.location.href = BASE + '/auth/google/start?next=' + encodeURIComponent(back) + '&challenge=' + challenge;
  }

  /* After the Google redirect the URL carries #login_code=… (one-time,
     60 s); exchange it for tokens and strip it from the address bar. */
  async function consumeOAuthRedirect() {
    var m = /[#&]login_code=([^&]+)/.exec(global.location.hash);
    var err = /[#&]login_error=([^&]+)/.exec(global.location.hash);
    if (!m && !err) return false;
    history.replaceState(null, '', global.location.pathname + global.location.search);
    var verifier = sessionStorage.getItem(GOOGLE_VERIFIER_KEY);
    if (!verifier) { try { var saved = JSON.parse(localStorage.getItem(GOOGLE_VERIFIER_KEY)); if (saved && saved.expires > Date.now()) verifier = saved.verifier; } catch (e) {} }
    try { localStorage.removeItem(GOOGLE_VERIFIER_KEY); } catch (e) {}
    sessionStorage.removeItem(GOOGLE_VERIFIER_KEY);
    if (!m) { var e = new Error('google_failed'); e.code = err ? decodeURIComponent(err[1]) : 'google_failed'; throw e; }
    if (!verifier) throw new Error('google_verifier_missing');
    storeSession(await request('POST', '/auth/google/exchange', { code: decodeURIComponent(m[1]), verifier: verifier }, { auth: false }));
    return true;
  }

  function authProviders() { return request('GET', '/auth/providers', undefined, { auth: false }); }
  function forgotPassword(email) { return request('POST', '/auth/password/forgot', { email: email }, { auth: false }); }
  function resetPassword(token, password) { return request('POST', '/auth/password/reset', { token: token, password: password }, { auth: false }); }
  function verifyEmail(token) { return request('POST', '/auth/email/verify', { token: token }, { auth: false }); }
  // One-time emailed code to reset the password.
  function checkResetCode(email, code) { return request('POST', '/auth/password/code', { email: email, code: code }, { auth: false }).then(function (r) { return r.token; }); }

  /* Links from emails land on the app as #verify-email=… or
     #reset-password=…; returns { kind, token } and clears the hash. */
  function takeEmailLink() {
    var m = /[#&](verify-email|reset-password)=([^&]+)/.exec(global.location.hash);
    if (!m) return null;
    history.replaceState(null, '', global.location.pathname + global.location.search);
    return { kind: m[1], token: decodeURIComponent(m[2]) };
  }

  async function signOut() {
    var leaving = loadSession();
    if (typeof FinanceDesk !== 'undefined') FinanceDesk.lock(false);
    if (hasSession()) { try { await request('POST', '/auth/logout'); } catch (e) { /* best effort */ } }
    if (loadSession()?.session_instance !== leaving?.session_instance || loadSession()?.user_id !== leaving?.user_id) return;
    clearSession();
    resetCaches();
  }

  // ── caches of what the server last confirmed ─────────────────────────
  var versions = {};       // "<kind>:<id>" -> version
  var statuses = {};       // "<taskId>|<date>" or "habit:<id>|<date>" -> server status
  var logValues = {};      // "habit:<id>|<date>" -> the log's counter / timer value
  var children = {};       // parent task id -> [subtask ids] on the server
  var attachments = {};    // task id -> { file_id: true }
  var photoFiles = {};     // object URL / data URL -> file id
  var categories = Object.create(null);     // name -> category id
  var meVersions = { profile: 0, settings: 0 };
  var avatarFileId = null;
  var queues = {};

  function resetCaches() {
    versions = {}; statuses = {}; logValues = {}; children = {}; attachments = {}; photoFiles = {}; categories = Object.create(null);
    meVersions = { profile: 0, settings: 0 }; avatarFileId = null; queues = {};
    dashboardBase = null; dashboardOwner = null;
  }

  function enqueue(key, job) {
    var prev = queues[key] || Promise.resolve();
    var next = prev.catch(function () {}).then(job);
    queues[key] = next;
    return next;
  }

  /* PUT with optimistic locking; on 409 re-apply this edit on the newer row. */
  async function putVersioned(kind, id, body) {
    var key = kind + ':' + id;
    var send = function (v) { return request('PUT', '/planning/' + kind + '/' + id, Object.assign({}, body, v ? { version: v } : {})); };
    var row;
    try {
      row = await send(versions[key]);
    } catch (e) {
      if (e.status !== 409 || !e.body || !e.body.current) throw e;
      row = await send(e.body.current.version);
    }
    versions[key] = row.version;
    return row;
  }

  // ── shape conversion ─────────────────────────────────────────────────
  var NOTIF_TO_API = { time: 'at_time', repeat: 'repeating', before: 'before_start', countdown: 'countdown' };
  var NOTIF_FROM_API = { at_time: 'time', repeating: 'repeat', before_start: 'before', countdown: 'countdown' };
  var STATUS_TO_API = { done: 'done', not_done: 'not_done' };

  function weekdaysToMask(days) { return (days || []).reduce(function (m, d) { return m | (1 << d); }, 0); }
  function maskToWeekdays(mask) { var out = []; for (var d = 0; d < 7; d++) if (mask & (1 << d)) out.push(d); return out; }

  function recurrenceToApi(rec, allowNone) {
    var mode = rec && rec.mode;
    if (!mode) return allowNone ? { rec_mode: 'none', rec_interval: 1, rec_weekdays: 0 } : { rec_mode: 'interval', rec_interval: 1, rec_weekdays: 0 };
    var monthly = mode === 'monthly' || mode === 'yearly';
    return { rec_mode: mode, rec_interval: Math.max(1, Number(rec.interval) || 1), rec_weekdays: weekdaysToMask(rec.weekdays),
      rec_anchor: monthly ? (rec.anchor || null) : null, rec_calendar: rec.cal || 'jalali' };
  }
  function recurrenceFromApi(row) {
    return { mode: row.rec_mode === 'none' ? null : row.rec_mode, interval: row.rec_interval, weekdays: maskToWeekdays(row.rec_weekdays),
      anchor: row.rec_anchor || null, cal: row.rec_calendar || 'jalali' };
  }
  function reminderToApi(n) {
    var type = NOTIF_TO_API[n && n.type] || 'none';
    return {
      reminder_type: type,
      reminder_delivery: n?.delivery==='alarm'?'alarm':'notification',
      // "N minutes before" an event counts from its start time, not a clock time.
      reminder_time: type === 'none' || type === 'before_start' || type === 'countdown' ? null : (n.time || '09:00'),
      // A one-time task's reminder on a later day of its range.
      reminder_date: type === 'at_time' && n.date ? n.date : null,
      reminder_every_hours: type === 'repeating' && !n.windowEnd ? Math.min(24, Math.max(1, Number(n.repeatHours) || 1)) : null,
      reminder_window_end: type === 'repeating' && n.windowEnd ? n.windowEnd : null,
      reminder_text: (n && n.text) || '',
      // "Over and over until it starts": from N minutes before, every M minutes.
      reminder_lead_minutes: type === 'countdown' ? Math.min(10080, Math.max(15, Number(n.leadMinutes) || 1440)) : null,
      reminder_every_minutes: type === 'repeating' && n.windowEnd ? Number(n.everyMinutes) : type === 'countdown' ? Math.min(1440, Math.max(15, Number(n.everyMinutes) || 60)) : null,
    };
  }
  function reminderFromApi(row) {
    return {
      type: NOTIF_FROM_API[row.reminder_type] || null,
      delivery: row.reminder_delivery==='alarm'?'alarm':'notification',
      time: row.reminder_time ? row.reminder_time.slice(0, 5) : '09:00',
      date: row.reminder_date || null,
      repeatHours: row.reminder_every_hours || 1,
      windowEnd: row.reminder_window_end ? row.reminder_window_end.slice(0, 5) : null,
      windowSince: row.reminder_window_end ? Date.parse(row.updated_at) || Date.now() : null,
      minutesBefore: row.reminder_minutes_before || 15,
      leadMinutes: row.reminder_lead_minutes || 1440,
      everyMinutes: row.reminder_every_minutes || 60,
      text: row.reminder_text || '',
    };
  }
  function datesToApi(item) {
    var range = item.timeMode === 'range' && item.endDate && item.endDate > item.date;
    return { start_date: item.date, end_date: range ? item.endDate : null };
  }

  // ── loading ──────────────────────────────────────────────────────────
  async function loadAll() {
    var loadingOwner = loadSession() && loadSession().user_id;
    resetCaches();
    var initial=await Promise.all([request('GET','/me'),request('GET','/planning/sync')]);
    var me=initial[0],sync=initial[1];
    if (!loadSession() || loadSession().user_id !== loadingOwner) throw ApiError(401, { error: 'session_changed' });
    meVersions = { profile: me.profile.version, settings: me.settings.version };
    avatarFileId = me.profile.avatar_file_id;

    var catNames = {};
    sync.categories.forEach(function (c) { categories[c.name] = c.id; catNames[c.id] = c.name; versions['categories:' + c.id] = c.version; });

    var occ = {};
    sync.task_occurrences.forEach(function (o) {
      if (o.status === 'pending') return;
      (occ[o.task_id] = occ[o.task_id] || {})[o.occurrence_date] = o.status;
      statuses[o.task_id + '|' + o.occurrence_date] = o.status;
    });
    var photosByTask = {};
    sync.task_attachments.forEach(function (a) {
      if (a.deleted_at) return;
      (photosByTask[a.task_id] = photosByTask[a.task_id] || []).push(a.file_id);
      (attachments[a.task_id] = attachments[a.task_id] || {})[a.file_id] = true;
    });

    function oneOffState(row) {
      var dates = occ[row.id] || {};
      var day = row.carry_over ? Object.keys(dates).sort().pop() : row.start_date;
      var st = dates[day];
      return { done: st === 'done', skipped: st === 'not_done', resolvedDate: row.carry_over ? day || null : null };
    }

    var byParent = {};
    sync.tasks.forEach(function (row) {
      versions['tasks:' + row.id] = row.version;
      if (row.parent_id) (byParent[row.parent_id] = byParent[row.parent_id] || []).push(row);
    });

    var tasks = sync.tasks.filter(function (r) { return !r.parent_id; }).map(function (row) {
      var recurrence = recurrenceFromApi(row);
      var subs = (byParent[row.id] || []).sort(function (a, b) { return a.sort_order - b.sort_order; });
      children[row.id] = subs.map(function (s) { return s.id; });
      return Object.assign({
        id: row.id, title: row.title, sticker: row.sticker || '', priority: row.priority || 4, category: catNames[row.category_id] || '', description: row.description || '',
        photos: [], photoFileIds: photosByTask[row.id] || [], pinned: row.pinned, carryOver: !!row.carry_over, sortOrder: row.sort_order || undefined,
        timeMode: row.end_date ? 'range' : 'single', date: row.start_date, endDate: row.end_date,
        startTime: row.start_time ? row.start_time.slice(0, 5) : null, endTime: row.end_time ? row.end_time.slice(0, 5) : null,
        recurrence: recurrence, notification: reminderFromApi(row),
        statusByDate: recurrence.mode ? Object.assign({}, occ[row.id] || {}) : {},
        subtasks: subs.map(function (s) {
          return Object.assign({
            id: s.id, title: s.title, text: s.title, description: s.description || '', sticker: s.sticker || '', priority: s.priority || 4,
            photos: [], photoFileIds: photosByTask[s.id] || [],
            timeMode: s.end_date ? 'range' : 'single', date: s.start_date, endDate: s.end_date,
            notification: reminderFromApi(s),
          }, oneOffState(s));
        }),
      }, recurrence.mode ? { done: false, skipped: false } : oneOffState(row));
    });

    var logs = {}, progress = {};
    sync.habit_logs.forEach(function (l) {
      statuses['habit:' + l.habit_id + '|' + l.log_date] = l.status;
      // A counter's count or a timer's seconds (js/core/trackers.js).
      if (l.value != null) { logValues['habit:' + l.habit_id + '|' + l.log_date] = l.value; (progress[l.habit_id] = progress[l.habit_id] || {})[l.log_date] = l.value; }
      if (l.status !== 'pending') (logs[l.habit_id] = logs[l.habit_id] || []).push(l);
    });
    var habits = sync.habits.map(function (row) {
      versions['habits:' + row.id] = row.version;
      var own = logs[row.id] || [];
      return {
        id: row.id, title: row.title, sticker: row.sticker || '', priority: row.priority || 4, description: row.description || '', startDate: row.start_date, endDate: row.end_date || null,
        category: catNames[row.category_id] || '', sortOrder: row.sort_order || undefined,
        recurrence: recurrenceFromApi(row), notification: reminderFromApi(row),
        subhabits: row.subhabits || [], tracker: row.tracker || null, goal: row.goal || null, progress: progress[row.id] || {},
        completedDates: own.filter(function (l) { return l.status === 'done'; }).map(function (l) { return l.log_date; }),
        skippedDates: own.filter(function (l) { return l.status === 'skipped'; }).map(function (l) { return l.log_date; }),
      };
    });

    var events = sync.events.map(function (row) {
      versions['events:' + row.id] = row.version;
      return {
        id: row.id, title: row.title, sticker: row.sticker || '', priority: row.priority || 4, description: row.description || '', kind: row.kind || '', color: row.color || '',
        location: row.location || '', meetingUrl: row.meeting_url || '',
        showInPlanning: row.show_in_planning !== false, showInOccasions: row.show_in_occasions !== false,
        timeMode: row.end_date ? 'range' : 'single', date: row.start_date, endDate: row.end_date,
        startTime: row.start_time ? row.start_time.slice(0, 5) : null, endTime: row.end_time ? row.end_time.slice(0, 5) : null,
        recurrence: recurrenceFromApi(row), notification: reminderFromApi(row),
      };
    });

    var p = me.profile, st = me.settings;
    var dashboardSession = loadSession();
    dashboardOwner = dashboardSession && dashboardSession.user_id;
    dashboardBase = copyDashboard((st.preferences || {}).main_dashboard);
    var pendingDashboard = dashboardPending(dashboardOwner);
    if (pendingDashboard) {
      st.preferences = Object.assign({}, st.preferences || {}, prefsToApi(pendingDashboard.prefs));
      st.preferences.main_dashboard = mergeMainDashboard(pendingDashboard.base, pendingDashboard.prefs.mainDashboard, dashboardBase);
    }
    var enabled = st.calendars_enabled || [];
    var planning = (me.modules || []).filter(function (m) { return m.key === 'planning'; })[0];
    loadPhotosInBackground(tasks);
    // The period profile (encrypted on the server, apps/period): only for
    // women; nothing stored yet = version 0, the app's defaults.
    var period = null;
    if (p.gender === 'female') {
      period = periodLocal(); // kept only on this device
      if (!period) { try { period = periodFromApi(await request('GET', '/period/profile')); } catch (e) { period = null; } }
    }
    if (!loadSession() || loadSession().user_id !== loadingOwner) throw ApiError(401, { error: 'session_changed' });
    var result = {
      period: period,
      profile: {
        firstName: p.first_name, lastName: p.last_name, username: p.username || '', email: p.email,
        phone: p.phone || '', gender: p.gender || '', dob: p.birth_date || '', photo: null, userId: 'TJ-' + p.public_id,
        emailVerified: !!p.email_verified,
        name: (p.first_name + ' ' + p.last_name).trim(),
      },
      settings: {
        notifications: st.notifications_enabled, weekStartDay: st.week_start, showAddMenuLabels: st.show_add_menu_labels,
        language: st.language, calendarSystem: st.calendar_primary,
        calendarEnabled: { gregorian: enabled.indexOf('gregorian') >= 0, jalali: enabled.indexOf('jalali') >= 0, hijri: enabled.indexOf('hijri') >= 0 },
        planningEnabled: planning ? planning.enabled : true,
        theme: st.theme || 'system', palette: st.palette || 'sustainable-tangerine',
        prefs: prefsFromApi(st.preferences || {}),
        itemColors: st.item_colors || {},
      },
      tasks: tasks, habits: habits, events: events,
    };
    if (pendingDashboard) setTimeout(function () {
      if (loadSession() && loadSession().user_id === loadingOwner) saveSettings(result.settings).catch(function () {});
    }, 0);
    return result;
  }

  /* Files are private (served only with the owner's token), so they are
     fetched as blobs and shown through object URLs. */
  async function fileUrl(fileId) {
    const {blob, disposition} = await request('GET', '/files/' + fileId, undefined, { blob: true });
    const fileName = /filename\*=UTF-8''([^;]+)|filename="((?:[^"\\]|\\.)*)"/i.exec(disposition || '');
    const name = fileName && (fileName[1] ? decodeURIComponent(fileName[1]) : fileName[2].replace(/\\(.)/g,'$1'));
    const url = blob.type.startsWith('image/') ? URL.createObjectURL(blob) : await taskDocumentData(blob, name || 'attachment');
    photoFiles[url] = fileId;
    return url;
  }
  function loadPhotosInBackground(tasks) {
    var all = [];
    tasks.forEach(function (t) { all.push(t); (t.subtasks || []).forEach(function (s) { all.push(s); }); });
    all.forEach(function (item) {
      (item.photoFileIds || []).forEach(function (fileId) {
        fileUrl(fileId).then(function (url) {
          if (url && api.onPhotoLoaded) api.onPhotoLoaded(item.id, url);
        }).catch(function () {}); // an unavailable attachment must not block opening the task
      });
    });
    if (avatarFileId) fileUrl(avatarFileId).then(function (url) {
      if (url && api.onAvatarLoaded) api.onAvatarLoaded(url);
    });
  }

  function dataUrlToBlob(dataUrl) {
    var parts = dataUrl.split(','), mime = /data:([^;]+)/.exec(parts[0])[1], bin = atob(parts[1]);
    var bytes = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new Blob([bytes], { type: mime });
  }

  async function uploadPhoto(photo, module) {
    if (photoFiles[photo]) return photoFiles[photo];
    var form = new FormData();
    form.append('file', dataUrlToBlob(photo), taskDocumentInfo(photo)?.name || 'photo');
    form.append('module', module);
    var res = await request('POST', '/files', form);
    photoFiles[photo] = res.id;
    return res.id;
  }

  // ── saving ───────────────────────────────────────────────────────────
  async function ensureCategory(name) {
    name = (name || '').trim();
    if (!name) return null;
    if (!categories[name]) {
      var id = uuid();
      var row = await putVersioned('categories', id, { name: name });
      categories[name] = row.id;
    }
    return categories[name];
  }

  async function syncStatus(taskId, date, status) {
    var key = taskId + '|' + date;
    var want = STATUS_TO_API[status] || 'pending';
    if ((statuses[key] || 'pending') === want) return;
    await request('PUT', '/planning/tasks/' + taskId + '/occurrences/' + date, { status: want });
    statuses[key] = want;
  }

  async function syncPhotos(taskId, photos) {
    var wanted = {};
    for (var i = 0; i < (photos || []).length; i++) wanted[await uploadPhoto(photos[i], 'planning')] = true;
    var current = attachments[taskId] || {};
    for (var fileId in wanted) {
      if (!current[fileId]) await request('PUT', '/planning/tasks/' + taskId + '/attachments/' + fileId);
    }
    for (var old in current) {
      if (!wanted[old]) await request('DELETE', '/planning/tasks/' + taskId + '/attachments/' + old);
    }
    attachments[taskId] = wanted;
  }

  function saveTask(task) {
    return enqueue('task:' + task.id, async function () {
      var categoryId = await ensureCategory(task.category);
      await putVersioned('tasks', task.id, Object.assign({
        parent_id: null, category_id: categoryId, title: task.title, sticker: task.sticker || '', priority: task.priority || 4, description: task.description || '',
        pinned: !!task.pinned, carry_over: !!task.carryOver, sort_order: task.sortOrder || 0,
        start_time: task.startTime || null, end_time: task.endTime || null,
      }, datesToApi(task), recurrenceToApi(task.recurrence, true), reminderToApi(task.notification)));

      if (task.recurrence && task.recurrence.mode) {
        var byDate = task.statusByDate || {};
        var known = {};
        Object.keys(statuses).forEach(function (k) { if (k.indexOf(task.id + '|') === 0) known[k.split('|')[1]] = true; });
        Object.keys(byDate).forEach(function (d) { known[d] = true; });
        for (var d in known) await syncStatus(task.id, d, byDate[d]);
      } else if(task.carryOver) {
        var resolved = task.done || task.skipped ? task.resolvedDate || task.date : null;
        if(resolved) await syncStatus(task.id, resolved, task.done ? 'done' : 'not_done');
        for(var key of Object.keys(statuses)) {
          if(key.startsWith(task.id + '|') && key.slice(task.id.length+1)!==resolved) {
            await syncStatus(task.id, key.slice(task.id.length+1), null);
          }
        }
      } else {
        await syncStatus(task.id, task.date, task.done ? 'done' : task.skipped ? 'not_done' : null);
      }
      await syncPhotos(task.id, task.photos);

      var subs = task.subtasks || [];
      for (var i = 0; i < subs.length; i++) {
        var s = subs[i];
        var title = s.title || s.text || '';
        await putVersioned('tasks', s.id, Object.assign({
          parent_id: task.id, title: title, description: s.description || '', sort_order: i, sticker: s.sticker || '', priority: s.priority || 4,
        }, datesToApi({ timeMode: s.timeMode, date: s.date || task.date, endDate: s.endDate }), { rec_mode: 'none' }, reminderToApi(s.notification)));
        await syncStatus(s.id, s.date || task.date, s.done ? 'done' : s.skipped ? 'not_done' : null);
        await syncPhotos(s.id, s.photos);
      }
      var keep = subs.map(function (s) { return s.id; });
      var gone = (children[task.id] || []).filter(function (id) { return keep.indexOf(id) < 0; });
      for (var j = 0; j < gone.length; j++) await request('DELETE', '/planning/tasks/' + gone[j]).catch(function () {});
      children[task.id] = keep;
    });
  }

  function deleteTask(id) {
    return enqueue('task:' + id, function () { return request('DELETE', '/planning/tasks/' + id); });
  }

  function saveHabit(habit) {
    return enqueue('habit:' + habit.id, async function () {
      var categoryId = await ensureCategory(habit.category);
      await putVersioned('habits', habit.id, Object.assign({ title: habit.title, sticker: habit.sticker || '', priority: habit.priority || 4, category_id: categoryId, sort_order: habit.sortOrder || 0, description: habit.description || '', start_date: habit.startDate, end_date: habit.endDate || null, subhabits: habit.subhabits || [], tracker: habit.tracker || null, goal: habit.goal || null },
        recurrenceToApi(habit.recurrence, false), reminderToApi(habit.notification)));
      var values = habit.progress || {};
      var want = {};
      (habit.completedDates || []).forEach(function (d) { want[d] = 'done'; });
      (habit.skippedDates || []).forEach(function (d) { want[d] = 'skipped'; });
      var prefix = 'habit:' + habit.id + '|';
      var dates = {};
      Object.keys(statuses).forEach(function (k) { if (k.indexOf(prefix) === 0) dates[k.slice(prefix.length)] = true; });
      Object.keys(want).forEach(function (d) { dates[d] = true; });
      Object.keys(values).forEach(function (d) { dates[d] = true; });
      Object.keys(logValues).forEach(function (k) { if (k.indexOf(prefix) === 0) dates[k.slice(prefix.length)] = true; });
      for (var d in dates) {
        var status = want[d] || 'pending';
        var value = values[d] ? Math.round(values[d]) : null;
        if ((statuses[prefix + d] || 'pending') === status && (logValues[prefix + d] == null ? null : logValues[prefix + d]) === value) continue;
        await request('PUT', '/planning/habits/' + habit.id + '/logs/' + d, { status: status, value: value });
        statuses[prefix + d] = status;
        if (value == null) delete logValues[prefix + d]; else logValues[prefix + d] = value;
      }
    });
  }

  function deleteHabit(id) {
    return enqueue('habit:' + id, function () { return request('DELETE', '/planning/habits/' + id); });
  }

  function saveEvent(evt) {
    return enqueue('event:' + evt.id, function () {
      // A start time makes it a timed event (the API needs start_time then).
      var timed = !!evt.startTime;
      var before = timed && evt.notification && evt.notification.type === 'before';
      return putVersioned('events', evt.id, Object.assign({ title: evt.title, sticker: evt.sticker || '', priority: evt.priority || 4, description: evt.description || '', kind: evt.kind || '', color: evt.color || '',
        location: evt.location || '', meeting_url: evt.meetingUrl || '',
        show_in_planning: evt.showInPlanning !== false, show_in_occasions: evt.showInOccasions !== false, all_day: !timed,
        start_time: timed ? evt.startTime : null, end_time: timed && evt.endTime ? evt.endTime : null },
        datesToApi(evt), recurrenceToApi(evt.recurrence, true),
        // "Minutes before" needs a start time; without one it isn't sent.
        before ? Object.assign(reminderToApi(evt.notification), { reminder_minutes_before: Math.min(10080, Math.max(1, Number(evt.notification.minutesBefore) || 15)) })
          : reminderToApi(evt.notification && evt.notification.type === 'before' ? null : evt.notification)));
    });
  }

  function deleteEvent(id) {
    return enqueue('event:' + id, function () { return request('DELETE', '/planning/events/' + id); });
  }

  function saveProfile(profile) {
    return enqueue('profile', async function () {
      var body = {
        first_name: profile.firstName || '', last_name: profile.lastName || '', username: profile.username || null,
        phone: profile.phone || null, gender: profile.gender || null, birth_date: profile.dob || null,
      };
      var send = function (v) { return request('PATCH', '/me/profile', Object.assign({ version: v }, body)); };
      var row;
      try { row = await send(meVersions.profile); }
      catch (e) { if (e.status !== 409) throw e; row = await send(e.body.current.version); }
      meVersions.profile = row.version;

      if (profile.photo && !photoFiles[profile.photo] && profile.photo.indexOf('data:') === 0) {
        var form = new FormData();
        form.append('file', dataUrlToBlob(profile.photo), 'avatar');
        var res = await request('POST', '/me/avatar', form);
        avatarFileId = res.avatar_file_id;
        photoFiles[profile.photo] = avatarFileId;
      } else if (!profile.photo && avatarFileId) {
        await request('DELETE', '/me/avatar');
        avatarFileId = null;
      }
    });
  }

  /* settings.preferences (snake_case, backend) <-> state.settings.prefs
     (camelCase): planning_day_summary <-> planningDaySummary. */
  // Three-way display merge: a removed widget stays removed; independent
  // device layouts and widgets added on another device survive a retry.
  function copyDashboard(value) { return value == null ? value : JSON.parse(JSON.stringify(value)); }
  function mergeMainDashboard(base, local, remote) {
    var same = function (a, b) { return JSON.stringify(a) === JSON.stringify(b); };
    if (!local || same(local, base)) return copyDashboard(remote || local);
    if (!remote || same(remote, base)) return copyDashboard(local);
    if (local.schemaVersion !== 1 || remote.schemaVersion !== 1) return copyDashboard(local);
    base = base || { widgets: [], layouts: {} };
    function mergeRows(before, mine, theirs) {
      var b = Object.create(null), l = Object.create(null), r = Object.create(null), out = [];
      (before || []).forEach(function (row) { b[row.id] = row; });
      (mine || []).forEach(function (row) { l[row.id] = row; });
      (theirs || []).forEach(function (row) { r[row.id] = row; });
      (mine || []).concat(theirs || []).forEach(function (row) {
        if (out.some(function (item) { return item.id === row.id; })) return;
        // Either side's removal wins over an unchanged or concurrently edited row.
        if (b[row.id] && (!l[row.id] || !r[row.id])) return;
        var chosen = l[row.id] && !same(l[row.id], b[row.id]) ? l[row.id] : r[row.id] || l[row.id];
        if (chosen) {
          chosen = copyDashboard(chosen);
          if (l[row.id] && r[row.id] && chosen.settings) {
            var beforeSettings = (b[row.id] || {}).settings || {}, mineSettings = l[row.id].settings || {}, theirSettings = r[row.id].settings || {};
            chosen.settings = {};
            Object.keys(mineSettings).concat(Object.keys(theirSettings)).forEach(function (key) {
              var option = same(mineSettings[key], beforeSettings[key]) ? theirSettings[key] : mineSettings[key];
              if (option !== undefined) chosen.settings[key] = copyDashboard(option);
            });
          }
          out.push(chosen);
        }
      });
      return out;
    }
    var widgets = mergeRows(base.widgets, local.widgets, remote.widgets), types = Object.create(null);
    widgets = widgets.filter(function (widget) { if (types[widget.type]) return false; types[widget.type] = true; return true; });
    var ids = widgets.map(function (widget) { return widget.id; }), layouts = {};
    ['shared', 'mobile', 'tablet', 'desktop'].forEach(function (device) {
      var b = (base.layouts || {})[device], l = (local.layouts || {})[device], r = (remote.layouts || {})[device];
      var rows = same(l, b) ? r : same(r, b) ? l : mergeRows(b, l, r);
      if (rows) layouts[device] = rows.filter(function (row) { return ids.indexOf(row.id) >= 0; });
    });
    return { schemaVersion: 1, onboardingCompleted: !!(local.onboardingCompleted || remote.onboardingCompleted), widgets: widgets,
      layouts: layouts, updatedAt: Date.parse(local.updatedAt) >= Date.parse(remote.updatedAt) ? local.updatedAt : remote.updatedAt };
  }
  api.mergeMainDashboard = mergeMainDashboard;

  // Only dashboard display preferences are cached here, under the authenticated
  // owner. Planning/finance/period records never enter this preference cache.
  var DASHBOARD_PENDING_KEY = 'toojibee-dashboard-pending-v1';
  var dashboardBase = null, dashboardOwner = null;
  function dashboardPending(uid) {
    try { var row = JSON.parse(localStorage.getItem(DASHBOARD_PENDING_KEY + ':' + encodeURIComponent(uid))); return row && row.uid === uid ? row : null; }
    catch (e) { return null; }
  }
  function keepDashboardPending(uid, prefs, previous) {
    if (!uid) return null;
    var old = dashboardPending(uid), values = Object.assign({}, old ? old.prefs : {});
    ['mainDashboard', 'mainDashboardDeskEnabled', 'occasionStars', 'mainDesk'].forEach(function (key) {
      if (Object.prototype.hasOwnProperty.call(prefs, key)) values[key] = copyDashboard(prefs[key]);
    });
    var row = { uid: uid, base: old ? old.base : arguments.length > 2 ? previous : dashboardOwner === uid ? dashboardBase : null, prefs: values };
    try { localStorage.setItem(DASHBOARD_PENDING_KEY + ':' + encodeURIComponent(uid), JSON.stringify(row)); } catch (e) { /* storage full */ }
    return row;
  }
  function clearDashboardPending(uid, saved) {
    var current = dashboardPending(uid);
    if (current && JSON.stringify(current) === JSON.stringify(saved)) {
      try { localStorage.removeItem(DASHBOARD_PENDING_KEY + ':' + encodeURIComponent(uid)); } catch (e) { /* private mode */ }
    }
  }
  api.dashboardPreferences = { read: dashboardPending, save: keepDashboardPending, clear: clearDashboardPending };
  function prefsFromApi(p) {
    var out = {};
    Object.keys(p).forEach(function (k) { out[k.replace(/_([a-z])/g, function (_, c) { return c.toUpperCase(); })] = p[k]; });
    if (p.occasion_reminders) {
      out.occasionReminders = {};
      Object.keys(p.occasion_reminders).forEach(function (key) {
        out.occasionReminders[key] = (p.occasion_reminders[key] || []).map(function (r) {
          return { id: r.id, daysBefore: r.days_before, time: r.time, enabled: r.enabled,
            ...(r.delivery === undefined ? {} : { delivery: r.delivery }) };
        });
      });
    }
    return out;
  }
  function prefsToApi(p) {
    var out = {};
    Object.keys(p).forEach(function (k) { out[k.replace(/[A-Z]/g, function (c) { return '_' + c.toLowerCase(); })] = typeof p[k] === 'string' ? p[k] : !!p[k]; }); // prayerCity is text
    if (Object.prototype.hasOwnProperty.call(p, 'mainDashboard')) out.main_dashboard = JSON.parse(JSON.stringify(p.mainDashboard));
    if (Array.isArray(p.taskCategories)) out.task_categories = p.taskCategories.slice();
    if (Array.isArray(p.habitCategories)) out.habit_categories = p.habitCategories.slice();
    if (Object.prototype.hasOwnProperty.call(p, 'occasionStars')) out.occasion_stars = JSON.parse(JSON.stringify(p.occasionStars));
    if (p.occasionCountdowns) out.occasion_countdowns = Object.assign({}, p.occasionCountdowns);
    if (Object.prototype.hasOwnProperty.call(p, 'occasionCountdownLimit')) out.occasion_countdown_limit = p.occasionCountdownLimit;
    if (p.occasionReminders) {
      out.occasion_reminders = {};
      Object.keys(p.occasionReminders).forEach(function (key) {
        out.occasion_reminders[key] = (p.occasionReminders[key] || []).map(function (r) {
          return { id: r.id, days_before: r.daysBefore, time: r.time, enabled: !!r.enabled,
            ...(r.delivery === undefined ? {} : { delivery: r.delivery }) };
        });
      });
    }
    return out;
  }

  function saveSettings(s) {
    var session = loadSession(), owner = session && session.user_id;
    var settings = copyDashboard(s);
    var pending = keepDashboardPending(owner, settings.prefs || {});
    if (pending) settings.prefs = Object.assign({}, settings.prefs || {}, pending.prefs);
    function requireOwner() { if (!loadSession() || loadSession().user_id !== owner) throw ApiError(401, { error: 'session_changed' }); }
    return enqueue('settings', async function () {
      requireOwner();
      var s = settings;
      var cal = s.calendarEnabled || {};
      var enabled = ['jalali', 'gregorian', 'hijri'].filter(function (k) { return cal[k] !== false; });
      if (enabled.indexOf(s.calendarSystem) < 0) enabled.push(s.calendarSystem);
      var body = {
        language: s.language, calendar_primary: s.calendarSystem, calendars_enabled: enabled,
        week_start: s.weekStartDay, notifications_enabled: !!s.notifications, show_add_menu_labels: !!s.showAddMenuLabels,
        palette: s.palette || 'sustainable-tangerine', preferences: prefsToApi(s.prefs || {}), item_colors: s.itemColors || {},
      };
      if (s.theme === 'light' || s.theme === 'dark' || s.theme === 'system') body.theme = s.theme;
      var send = function (v) { return request('PATCH', '/me/settings', Object.assign({ version: v }, body)); };
      var row;
      try { row = await send(meVersions.settings); }
      catch (e) {
        if (e.status !== 409) throw e;
        requireOwner();
        var remote = (e.body.current.preferences || {}).main_dashboard;
        if (body.preferences.main_dashboard || remote) body.preferences.main_dashboard = mergeMainDashboard(pending && pending.base, body.preferences.main_dashboard, remote);
        row = await send(e.body.current.version);
      }
      requireOwner();
      meVersions.settings = row.version;
      dashboardBase = copyDashboard((row.preferences || body.preferences).main_dashboard);
      dashboardOwner = owner;
      clearDashboardPending(owner, pending);
      if (typeof state !== 'undefined' && state.settings && state.settings.prefs && JSON.stringify(state.settings.prefs.mainDashboard) === JSON.stringify(s.prefs && s.prefs.mainDashboard)) {
        state.settings.prefs.mainDashboard = copyDashboard(dashboardBase);
      }
      if (typeof s.planningEnabled === 'boolean') await request('PATCH', '/me/modules/planning', { enabled: s.planningEnabled });
    });
  }

  // ── connections ──────────────────────────────────────────────────────
  function searchUser(q) {
    return request('GET', '/social/search?q=' + encodeURIComponent(q)).then(function (rows) {
      return rows.map(function (r) { return { id: r.id, name: r.name, username: r.username, userId: 'TJ-' + r.public_id }; });
    });
  }
  function sendConnectionRequest(id) { return request('POST', '/social/connections/' + id + '/request'); }
  function respondConnectionRequest(id, accept) { return request('POST', '/social/connections/' + id + '/respond', { accept: !!accept }); }
  function removeConnection(id) { return request('DELETE', '/social/connections/' + id); }
  function blockUser(id) { return request('PUT', '/social/blocks/' + id); }
  function unblockUser(id) { return request('DELETE', '/social/blocks/' + id); }
  // Personal invite link (Django: an Invite row; redeeming makes friends).
  async function inviteToken() {
    var rows = await request('GET', '/social/invites');
    var usable = rows.filter(function (r) { return r.usable; })[0];
    return usable ? usable.code : (await request('POST', '/social/invites')).code;
  }
  async function resetInviteToken() {
    var rows = await request('GET', '/social/invites');
    await Promise.all(rows.map(function (r) { return request('DELETE', '/social/invites/' + r.id); }));
    return (await request('POST', '/social/invites')).code;
  }
  function acceptInvite(token) {
    return request('POST', '/social/invites/' + encodeURIComponent(String(token).toLowerCase()) + '/redeem').then(function (r) {
      return { status: r.status || 'accepted', friend: r.inviter }; // 'pending' when the inviter approves invites themself
    });
  }
  function listConnections() {
    return request('GET', '/social/connections').then(function (rows) {
      return rows.map(function (r) { return { id: r.id, name: r.name, phone: '', status: r.status, userId: r.public_id ? 'TJ-' + r.public_id : '' }; });
    });
  }

  // ── group planning (apps/social/groups.py; same shapes as the PHP API) ──
  function groups() { return request('GET', '/groups'); }
  function createGroup(b) { return request('POST', '/groups', b); }
  function updateGroup(id, b) { return request('PATCH', '/groups/' + id, b); }
  function deleteGroup(id) { return request('DELETE', '/groups/' + id); }
  function leaveGroup(id) { return request('POST', '/groups/' + id + '/leave'); }
  function resetGroupLink(id) { return request('POST', '/groups/' + id + '/invite/reset'); }
  function joinGroup(token) { return request('POST', '/groups/join', { token: token }); }
  function saveGroupItem(gid, kind, data, mode, assignee) {
    return request('PUT', '/groups/' + gid + '/items/' + encodeURIComponent(data.id), { kind: kind, data: data, done_mode: mode, assignee: assignee });
  }
  function deleteGroupItem(gid, id) { return request('DELETE', '/groups/' + gid + '/items/' + encodeURIComponent(id)); }
  function setGroupProgress(gid, id, progress) {
    return request('PUT', '/groups/' + gid + '/items/' + encodeURIComponent(id) + '/progress', { progress: progress });
  }
  function markGroupItem(gid, id, key, status) { return request('PUT', '/groups/' + gid + '/items/' + encodeURIComponent(id) + '/marks', { key: key, status: status }); }

  // ── public calendar data ─────────────────────────────────────────────
  function calendarYear(jalaliYear) { return request('GET', '/calendar/occasions?year=' + jalaliYear, undefined, { auth: false }); }

  // ── account ──────────────────────────────────────────────────────────
  function changePassword(current, next) {
    return request('POST', '/auth/password/change', { current_password: current, new_password: next });
  }
  // Both APIs delete without a grace period. Django can report a blocked
  // partial purge for cleanup retry; the password is checked on the PHP API.
  async function deleteAccount() {
    const result=await request('POST', '/auth/account/deletion');
    clearSession();
    resetCaches();
    return result;
  }

  function usernameAvailable(name) {
    return request('GET', '/me/profile/username-available?username=' + encodeURIComponent(name)).then(function (r) { return !!r.available; });
  }

  // ── Web Push (apps/notifications) ────────────────────────────────────
  function pushKey() { return request('GET', '/notifications/push-key', undefined, { auth: false }).then(function (r) { return r.public_key; }); }
  function pushSubscribe(sub) {
    return request('POST', '/notifications/subscriptions', {
      platform: 'web', provider: 'webpush', token: sub.endpoint,
      web_p256dh: sub.keys && sub.keys.p256dh, web_auth: sub.keys && sub.keys.auth,
    }).then(function (r) { return r.id; });
  }
  function pushUnsubscribe(id) { return request('DELETE', '/notifications/subscriptions/' + id); }
  function pushSchedule(items) { return request('PUT', '/notifications/schedule', { items: items }); }

  // ── period (apps/period profile) ─────────────────────────────────────
  var periodVersion = 0;
  function periodFromApi(r) {
    periodVersion = r.version || 0;
    return { enabled: !!r.enabled, lastStart: r.last_start || null, cycleLength: r.cycle_length, periodLength: r.period_length,
             step: r.quiz_step === 4 ? 'done' : (r.quiz_step || 0), calendarReminder: !!r.show_on_calendar,
             regular: r.regular || '', remindDays: r.remind_days || 0, quizCycle: r.quiz_cycle || null, quizPeriod: r.quiz_period || null,
             log: Array.isArray(r.log) ? r.log : [], asked: r.asked || {} };
  }
  /* "Keep period data only on this device" (state.period.localOnly): kept
     here under the account's id; the server's copy is erased once through
     the module's own purge (/me/modules/period/purge) and nothing is sent. */
  var PERIOD_LOCAL_KEY = 'toojibee-period-local-v1';
  function periodLocal() {
    var s = loadSession();
    try { var o = JSON.parse(localStorage.getItem(PERIOD_LOCAL_KEY) || 'null'); return o && s && o.uid === s.user_id ? o.period : null; } catch (e) { return null; }
  }
  async function savePeriod(pd) {
    if (pd && pd.localOnly) {
      var s = loadSession(), first = !periodLocal();
      try { localStorage.setItem(PERIOD_LOCAL_KEY, JSON.stringify({ uid: s && s.user_id, period: pd })); } catch (e) { /* private mode */ }
      if (first) { try { await request('POST', '/me/modules/period/purge'); } catch (e) { /* tried; the next save tries again */ localStorage.removeItem(PERIOD_LOCAL_KEY); } }
      return;
    }
    try { localStorage.removeItem(PERIOD_LOCAL_KEY); } catch (e) { /* ignore */ }
    var body = { enabled: !!pd.enabled, last_start: pd.lastStart || null, cycle_length: Number(pd.cycleLength) || 28,
                 period_length: Number(pd.periodLength) || 5, quiz_step: pd.step === 'done' ? 4 : (Number(pd.step) || 0),
                 show_on_calendar: !!pd.calendarReminder, regular: pd.regular || '',
                 quiz_cycle: Number(pd.quizCycle) || null, quiz_period: Number(pd.quizPeriod) || null,
                 log: (pd.log || []).slice(-24).map(function (x) { return { s: x.s, e: x.e || null }; }), asked: pd.asked || {},
                 remind_days: Math.min(3, Math.max(0, Number(pd.remindDays) || 0)), version: periodVersion };
    try { periodFromApi(await request('PUT', '/period/profile', body)); }
    catch (e) {
      // Someone else's save got in first: take its version and save ours on top.
      if (e.status === 409 && e.body && e.body.current) { periodVersion = e.body.current.version; body.version = periodVersion; periodFromApi(await request('PUT', '/period/profile', body)); }
      else throw e;
    }
  }

  // ── "Contact us" (apps/core support messages) ────────────────────────
  function sendSupportMessage(kind, body, lang, appInfo) { return request('POST', '/support/messages', { kind: kind, body: body, lang: lang, app_info: appInfo }); }
  function supportMessages() { return request('GET', '/support/messages'); }
  function supportUnread() { return request('GET', '/support/unread').then(function (r) { return r.count || 0; }); }
  // Messages from the team (apps/notifications Notice).
  function notices(id) { return request('GET', '/me/notices' + (id ? '?id=' + encodeURIComponent(id) : '')); }
  function noticesSeen(ids) { return request('POST', '/me/notices/seen', ids ? { ids: ids } : {}); }

  Object.assign(api, {
    financeState: function (beforeId) { return request('GET', '/finance/state'+(beforeId?'?before_id='+encodeURIComponent(beforeId):'')); },
    financeCreateAccount: function (body) { return request('POST', '/finance/accounts', body); },
    financeUpdateAccount: function (id, body) { return request('PATCH', '/finance/accounts/' + encodeURIComponent(id), body); },
    financeCreateCategory: function (body) { return request('POST', '/finance/categories', body); },
    financeBudgets: function () { return request('GET', '/finance/budgets'); },
    financeCreateBudget: function (body) { return request('POST', '/finance/budgets', body); },
    financeRecurrences: function () { return request('GET', '/finance/recurrences'); },
    financeInstallments: function () { return request('GET', '/finance/installments'); },
    financeCreateInstallment: function (body) { return request('POST', '/finance/installments', body); },
    financeUpdateInstallment: function (body) { return request('POST', '/finance/installments/update', body); },
    financePayInstallment: function (body) { return request('POST', '/finance/installments/pay', body); },
    financeCreateRecurrence: function (body) { return request('POST', '/finance/recurrences', body); },
    financePauseRecurrence: function (body) { return request('POST', '/finance/recurrences/pause', body); },
    financeConfirmRecurrence: function (body) { return request('POST', '/finance/recurrences/confirm', body); },
    financeDebts: function () { return request('GET', '/finance/debts'); },
    financeCreateDebt: function (body) { return request('POST', '/finance/debts', body); },
    financeSettleDebt: function (body) { return request('POST', '/finance/debts/settlements', body); },
    financeSavings: function () { return request('GET', '/finance/savings'); },
    financeCreateSavingsGoal: function (body) { return request('POST', '/finance/savings', body); },
    financeMoveSavings: function (body) { return request('POST', '/finance/savings/movements', body); },
    universityState: function () { return request('GET', '/university/state'); },
    universitySave: function (kind, body) {
      if (!['dossiers','terms','courses','transfers','activities','resources'].includes(kind)) return Promise.reject(new Error('invalid_university_kind'));
      return request('POST', '/university/' + kind, body);
    },
    financePostTransaction: function (body) { return request('POST', '/finance/transactions', body); },
    financeCorrectTransaction: function (body) { return request('POST', '/finance/transactions/correct', body); },
    sendSupportMessage: sendSupportMessage, supportMessages: supportMessages, supportUnread: supportUnread, notices: notices, noticesSeen: noticesSeen, savePeriod: savePeriod,
    pushKey: pushKey, pushSubscribe: pushSubscribe, pushUnsubscribe: pushUnsubscribe, pushSchedule: pushSchedule,
    changePassword: changePassword, deleteAccount: deleteAccount, usernameAvailable: usernameAvailable,
    requestEmailChange: function (email) { return request('POST', '/me/email/request', { email: email }); },
    confirmEmailChange: function (email, code) { return request('POST', '/me/email/confirm', { email: email, code: code }); },
    sessionLock: sessionLock, uuid: uuid, isConfigured: isConfigured, hasSession: hasSession, sessionStore: sessionStore,
    googleCalendar: function (action) { return request(action === 'disconnect' ? 'DELETE' : action ? 'POST' : 'GET', '/integrations/google-calendar' + (action && action !== 'disconnect' ? '/' + action : ''), undefined, {timeoutMs: 360000}); },
    signUp: signUp, signIn: signIn, signInWithGoogle: signInWithGoogle, consumeOAuthRedirect: consumeOAuthRedirect, signOut: signOut,
    authProviders: authProviders, forgotPassword: forgotPassword, resetPassword: resetPassword, verifyEmail: verifyEmail, takeEmailLink: takeEmailLink,
    checkResetCode: checkResetCode, verifyEmailCode: verifyEmailCode, resendVerifyCode: resendVerifyCode,
    loadAll: loadAll,
    saveTask: saveTask, deleteTask: deleteTask, saveHabit: saveHabit, deleteHabit: deleteHabit,
    saveEvent: saveEvent, deleteEvent: deleteEvent, saveProfile: saveProfile, saveSettings: saveSettings,
    searchUser: searchUser, sendConnectionRequest: sendConnectionRequest, respondConnectionRequest: respondConnectionRequest,
    removeConnection: removeConnection, blockUser: blockUser, unblockUser: unblockUser, listConnections: listConnections,
    inviteToken: inviteToken, resetInviteToken: resetInviteToken, acceptInvite: acceptInvite,
    // Connect to AI (backend/apps/core/mcp.py): the personal MCP link.
    mcpLink: function () { return request('GET', '/me/mcp'); },
    makeMcpLink: function () { return request('POST', '/me/mcp'); },
    removeMcpLink: function () { return request('DELETE', '/me/mcp'); },
    calendarYear: calendarYear,
    friendActivities: function () { return request('GET', '/social/friend-activities/'); },
    createFriendActivity: function (body) { return request('POST', '/social/friend-activities/', body); },
    updateFriendActivity: function (id, body) { return request('PATCH', '/social/friend-activities/' + encodeURIComponent(id) + '/', body); },
    supportsGroups: true, groups: groups, createGroup: createGroup, updateGroup: updateGroup, deleteGroup: deleteGroup, leaveGroup: leaveGroup,
    groupMessages: function (id) { return request('GET', '/groups/' + encodeURIComponent(id) + '/messages'); },
    sendGroupMessage: function (id, body) { return request('POST', '/groups/' + encodeURIComponent(id) + '/messages', body); },
    groupSplits: function (id) { return request('GET', '/groups/' + encodeURIComponent(id) + '/splits'); },
    createGroupSplit: function (id, body) { return request('POST', '/groups/' + encodeURIComponent(id) + '/splits', body); },
    decideGroupSplit: function (id, share, decision) { return request('PATCH', '/groups/' + encodeURIComponent(id) + '/splits/shares/' + encodeURIComponent(share), {decision: decision}); },
    resetGroupLink: resetGroupLink, joinGroup: joinGroup, saveGroupItem: saveGroupItem, deleteGroupItem: deleteGroupItem, markGroupItem: markGroupItem, setGroupProgress: setGroupProgress,
  });
  if (CONFIG.backend !== 'php' && global.addEventListener) global.addEventListener('online', function () {
    var session = loadSession();
    if (session && session.user_id === dashboardOwner && dashboardPending(session.user_id) && typeof state !== 'undefined' && state.settings) saveSettings(state.settings).catch(function () {});
  });
  global.Cloud = api;
})(window);
