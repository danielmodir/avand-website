/* ============================================================================
   Toojibee API client for the PHP backend (backend-php/, the live host).
   Loaded right after api.js; when js/config.js says backend: 'php' it
   replaces window.Cloud with the same interface, so nothing else in the
   app knows which backend it talks to.

   Auth endpoints are the same as the Django API's. Data is different and
   simpler: the account holds ONE document — tasks, habits, events,
   profile, settings, period — read once at sign-in (GET /sync) and
   written back, debounced, after changes (PUT /sync with the version it
   started from). If another device saved in between (409), the newer
   server version number is taken and this device's copy written on top
   (last write wins), same rule as the Django client per item.

   Offline: the last copy of the document is kept on the device
   (ACCOUNT_CACHE_KEY) with a "not sent yet" flag. Without a connection
   the app opens from it and keeps saving into it; the changes go up as
   soon as the connection is back (the 'online' event, or the app coming
   to the front), by the same versioned write and 409 rule as above.

   Not available on this backend (yet): server-side
   occasions (the app falls back to its static
   dataset). Only talks to the project's own API (CLAUDE.md exception).
   ========================================================================= */
(function (global) {
  'use strict';

  var CONFIG = global.TOOJIBEE_CONFIG || {};
  if (CONFIG.backend !== 'php' || !CONFIG.apiBase) return;

  var BASE = CONFIG.apiBase.replace(/\/$/, '');
  var SESSION_KEY = 'toojibee_session';
  var LOCAL_DATA_KEY = 'toojibee-local-data-v1'; // js/core/local-store.js
  var ACCOUNT_CACHE_KEY = 'toojibee-account-cache-v1';
  var base = global.Cloud; // the Django client: reuse uuid(), takeEmailLink()

  // Web/PWA and Android use the same persistent session policy; see api.js.
  var SESSION_STORE = base && base.sessionStore ? base.sessionStore() : localStorage;
  function loadSession() { try { return JSON.parse(SESSION_STORE.getItem(SESSION_KEY)); } catch (e) { return null; } }
  function storeSession(t, continuing) {
    var previous = continuing && loadSession();
    try { SESSION_STORE.setItem(SESSION_KEY, JSON.stringify({ access_token: t.access_token, refresh_token: t.refresh_token, user_id: t.user_id, session_instance: previous && previous.session_instance || Date.now() + ':' + Math.random() })); } catch (e) { /* private mode */ }
  }
  function clearSession() { try { SESSION_STORE.removeItem(SESSION_KEY); } catch (e) { /* ignore */ } }
  // With storage restricted to a tab, do not restore a cache without its session.
  if (SESSION_STORE !== localStorage && !loadSession()) clearCache();
  function hasSession() { return !!loadSession(); }

  var api = {
    onSessionExpired: null, onPhotoLoaded: null, onAvatarLoaded: null,
    supportsSocial: true, supportsCalendar: false, supportsGroups: true,
  };

  function ApiError(status, body) {
    var err = new Error((body && body.error) || 'Request failed');
    err.status = status; err.code = body && body.error; err.body = body;
    return err;
  }

  var refreshing = null;
  function refresh(expected) {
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
      refreshing = (global.RequestPolicy?RequestPolicy.deadline(signal => (base.sessionLock || (work => work()))(() => rotate(signal), signal),15000):(base.sessionLock || (work => work()))(() => rotate())).finally(function () { setTimeout(function () { refreshing = null; }, 0); });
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
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    var res = await fetch(BASE + path, { method: method, headers: headers, signal:opts.signal, body: body === undefined ? undefined : (global.RequestPolicy?RequestPolicy.stringify(body):JSON.stringify(body)) });
    if(opts.auth!==false&&s&&loadSession()?.user_id!==s.user_id)throw ApiError(401,{error:'session_changed'});
    if (res.status === 401 && opts.auth !== false && !opts.retried && s) {
      if (loadSession()?.user_id !== s.user_id) throw ApiError(401, {error:"session_changed"});
      var refreshed = await refresh(s);
      if (loadSession()?.user_id !== s.user_id) throw ApiError(401, {error:"session_changed"});
      if (refreshed) return sendRequest(method, path, body, Object.assign({}, opts, { retried: true }));
      clearSession();
      if (api.onSessionExpired) api.onSessionExpired();
    }
    var text = await res.text();
    if(opts.auth!==false&&s&&loadSession()?.user_id!==s.user_id)throw ApiError(401,{error:'session_changed'});
    var data = null;
    try { data = text ? JSON.parse(text) : null; } catch (e) { data = { error: 'server_error' }; }
    if (!res.ok) throw ApiError(res.status, data);
    return data;
  }

  // ── auth ──────────────────────────────────────────────────────────────
  // f: { email, password, username, gender, dob } — all required (auth.js).
  // Same as api.js: { verify_required, email }, then verifyEmailCode().
  async function signUp(f) {
    var r = await request('POST', '/auth/register', { email: f.email, password: f.password, username: f.username }, { auth: false });
    if (r && r.access_token) storeSession(r);
    return r;
  }
  async function verifyEmailCode(email, code) {
    storeSession(await request('POST', '/auth/email/code', { email: email, code: code }, { auth: false }));
  }
  async function signIn(identifier, password) {
    var credentials = identifier.includes('@') ? { email: identifier } : { username: identifier };
    credentials.password = password;
    storeSession(await request('POST', '/auth/login', credentials, { auth: false }));
  }
  async function signOut() {
    var leaving = loadSession();
    if (typeof FinanceDesk !== 'undefined') FinanceDesk.lock(false);
    clearTimeout(pushTimer);
    if (hasSession()) { try { await flush(); await request('POST', '/auth/logout'); } catch (e) { /* best effort */ } }
    if (loadSession()?.session_instance !== leaving?.session_instance || loadSession()?.user_id !== leaving?.user_id) return;
    clearSession(); clearCache();
    version = 0; loaded = false; loadedOwner = null; dashboardBase = null; sourceDirty = false;
  }

  // ── the account's document ───────────────────────────────────────────
  var version = 0, loaded = false, pushTimer = null, pushing = null, dirty = false, lastMe = null;
  var dashboardBase = null, loadedOwner = null, sourceDirty = false;
  var observedSource = null, observedSettings = null;

  // This device's copy of the account (see the header): only ever read
  // back for the account it was saved for.
  function readCache() {
    var s = loadSession();
    try { var c = JSON.parse(localStorage.getItem(ACCOUNT_CACHE_KEY) || 'null'); return c && s && c.uid === s.user_id ? c : null; } catch (e) { return null; }
  }
  function saveCache(notSent, data) {
    var s = loadSession();
    if (!s || !loaded || !lastMe || s.user_id !== loadedOwner) return;
    try { localStorage.setItem(ACCOUNT_CACHE_KEY, JSON.stringify({ uid: s.user_id, version: version, dirty: !!notSent, sourceDirty: sourceDirty, me: lastMe, dashboardBase: dashboardBase, data: data || snapshot() })); } catch (e) { /* storage full: online only */ }
  }
  function clearCache() { try { localStorage.removeItem(ACCOUNT_CACHE_KEY); } catch (e) { /* ignore */ } }

  function readLocalDeviceData() {
    try { var d = JSON.parse(localStorage.getItem(LOCAL_DATA_KEY) || 'null'); return d && d.v === 1 ? d : null; } catch (e) { return null; }
  }
  function isEmpty(data) {
    return !data || (!(data.tasks || []).length && !(data.habits || []).length && !(data.events || []).length);
  }

  async function loadAll() {
    var owner = loadSession() && loadSession().user_id;
    var cache = readCache(), me, doc;
    try {
      // Both at once: one round trip instead of two on a slow network.
      var both = await Promise.all([request('GET', '/me'), request('GET', '/sync')]);
      me = both[0]; doc = both[1];
    } catch (err) {
      // A transport failure or temporary server error can use this account's
      // last good copy. Authentication failures still take the sign-in path.
      const temporary = !err.status || err.status === 408 || err.status === 429 || err.status >= 500;
      if (!temporary || !cache) throw err;
      me = cache.me; doc = cache;
    }
    if (!loadSession() || loadSession().user_id !== owner) throw ApiError(401, { error: 'session_changed' });
    // Changes made here while offline and not sent yet win over the
    // server's copy; they go up from the version they were based on, so a
    // newer save from another device still merges in (flush, 409).
    var displayPending = base && base.dashboardPreferences && base.dashboardPreferences.read(owner);
    var pending = !!(cache && cache.dirty);
    dashboardBase = pending ? cache.dashboardBase : JSON.parse(JSON.stringify(((doc.data || {}).settings || {}).prefs?.mainDashboard || null));
    loadedOwner = owner;
    observedSource = null; observedSettings = null;
    sourceDirty = !!(pending && cache.sourceDirty !== false);
    if (sourceDirty) doc = cache;
    lastMe = me;
    version = doc.version || 0;
    var data = doc.data || {};
    // First sign-in on a device that was used without an account: what
    // the person made here becomes their account's starting data.
    var local = readLocalDeviceData();
    var adopt = (doc.version || 0) === 0 && isEmpty(data) && local && !isEmpty(local);
    if (adopt) {
      sourceDirty = true;
      var localSettings = Object.assign({}, local.settings, { prefs: withoutAccountOnboardingPrefs(local.settings && local.settings.prefs) });
      data = { profile: local.profile, settings: localSettings, tasks: local.tasks, habits: local.habits, events: local.events, period: local.period };
    }
    if (displayPending) {
      var serverDashboard = ((data.settings || {}).prefs || {}).mainDashboard;
      data.settings = Object.assign({}, data.settings || {});
      data.settings.prefs = Object.assign({}, data.settings.prefs || {}, displayPending.prefs);
      data.settings.prefs.mainDashboard = base.mergeMainDashboard(displayPending.base, displayPending.prefs.mainDashboard, serverDashboard);
      dashboardBase = displayPending.base;
    }
    // Username, gender and birth date live on the account itself (the
    // server checks them); the synced document's copy never overrides them.
    server = { username: me.username || '', gender: me.gender || '', dob: me.birth_date || '' };
    var profile = Object.assign({}, data.profile || {}, server, {
      email: me.email,
      firstName: (data.profile && data.profile.firstName) || me.first_name || '',
      lastName: (data.profile && data.profile.lastName) || me.last_name || '',
      // Always the server's random code (an older copy in the synced
      // document could still hold the old sequential TJ0012-style id).
      userId: 'TJ-' + me.display_id,
      emailVerified: !!me.email_verified,
    });
    profile.name = [profile.firstName, profile.lastName].filter(Boolean).join(' ');
    loaded = true;
    startHeartbeat();
    if (adopt || pending || displayPending) { dirty = true; setTimeout(function () { schedulePush(!sourceDirty); }, 0); }
    else saveCache(false, data);
    // "Keep period data only on this device": this device's copy wins (the server has only the marker).
    var sess = loadSession();
    var period = periodLocal(sess && sess.user_id) || data.period || null;
    if (period && period.localOnly && !period.lastStart && !periodLocal(sess && sess.user_id)) period = null; // marker only, no copy here (another device)
    return { profile: profile, settings: data.settings || {}, tasks: data.tasks || [], habits: data.habits || [], events: data.events || [], period: period };
  }

  /* Period data kept only on this device (Settings → Period, state.period.localOnly):
     it stays in this browser/app under the account's id, and the synced
     document carries just { localOnly: true }, so the server's copy is gone
     and friends it was shared with see nothing. */
  var PERIOD_LOCAL_KEY = 'toojibee-period-local-v1';
  function periodLocal(uid) {
    try { var o = JSON.parse(localStorage.getItem(PERIOD_LOCAL_KEY) || 'null'); return o && o.uid === uid ? o.period : null; } catch (e) { return null; }
  }
  function keepPeriodLocal(uid, p) {
    try { if (p) localStorage.setItem(PERIOD_LOCAL_KEY, JSON.stringify({ uid: uid, period: p })); else localStorage.removeItem(PERIOD_LOCAL_KEY); } catch (e) { /* private mode */ }
  }

  function snapshot() {
    // `state` is the app's top-level const (js/core/state.js).
    /* global state */
    // A group's items live with the group (js/core/groups.js), not here.
    var own = function (x) { return !x.groupId; };
    var s = loadSession(), uid = s && s.user_id;
    var period = state.period;
    if (period && period.localOnly) { keepPeriodLocal(uid, period); period = { localOnly: true }; }
    else keepPeriodLocal(uid, null);
    return { profile: state.profile, settings: state.settings, tasks: state.tasks.filter(own), habits: state.habits.filter(own), events: state.events.filter(own), period: period };
  }

  function sourceFingerprint() {
    var own = function (row) { return !row.groupId; };
    return JSON.stringify({ profile: state.profile, tasks: state.tasks.filter(own), habits: state.habits.filter(own), events: state.events.filter(own), period: state.period });
  }
  function stateChanged() {
    if (!loaded || !hasSession() || loadSession().user_id !== loadedOwner) return;
    var source = sourceFingerprint(), settings = JSON.stringify(state.settings);
    if (observedSource === null) { observedSource = source; observedSettings = settings; return; }
    var changedSource = source !== observedSource, changedSettings = settings !== observedSettings;
    observedSource = source; observedSettings = settings;
    if (changedSource || changedSettings) schedulePush(!changedSource);
  }
  function schedulePush(settingsOnly) {
    if (!loaded || !hasSession() || loadSession().user_id !== loadedOwner) return;
    if (!settingsOnly) sourceDirty = true;
    dirty = true;
    if (base && base.dashboardPreferences) base.dashboardPreferences.save(loadedOwner, state.settings.prefs || {}, dashboardBase);
    saveCache(true); // persist display edits before the debounce so a reload cannot lose them
    clearTimeout(pushTimer);
    pushTimer = setTimeout(function () { saveCache(true); flush().catch(onSaveError); }, 800);
  }

  // Settings-only writes start from the latest server source records. A stale
  // offline dashboard draft must never restore a deleted task, habit or event.
  function settingsDocument(data) {
    var out = JSON.parse(JSON.stringify(data || {}));
    out.settings = JSON.parse(JSON.stringify(state.settings));
    out.settings.prefs = out.settings.prefs || {};
    var remote = (((data || {}).settings || {}).prefs || {}).mainDashboard;
    if (base && base.mergeMainDashboard && (remote || out.settings.prefs.mainDashboard)) {
      out.settings.prefs.mainDashboard = base.mergeMainDashboard(dashboardBase, out.settings.prefs.mainDashboard, remote);
    }
    return out;
  }
  function replaceSourceFromServer(data) {
    ['tasks', 'habits', 'events'].forEach(function (kind) {
      var grouped = (state[kind] || []).filter(function (row) { return row.groupId; });
      state[kind] = JSON.parse(JSON.stringify(data[kind] || [])).concat(grouped);
    });
    observedSource = sourceFingerprint();
  }
  async function flush() {
    if (pushing) { await pushing.catch(function () {}); }
    if (!dirty || !loaded || !hasSession() || loadSession().user_id !== loadedOwner) return;
    var owner = loadedOwner, fullWrite = sourceDirty;
    var displayPending = base && base.dashboardPreferences && base.dashboardPreferences.read(owner);
    dirty = false; sourceDirty = false;
    pushing = (async function () {
      var body, currentDashboard = JSON.stringify((state.settings.prefs || {}).mainDashboard);
      if (fullWrite) body = { version: version, data: JSON.parse(JSON.stringify(snapshot())) };
      else {
        var latest = await request('GET', '/sync');
        if (!loadSession() || loadSession().user_id !== owner) return;
        body = { version: latest.version, data: settingsDocument(latest.data) };
      }
      var result;
      try { result = await request('PUT', '/sync', body); }
      catch (err) {
        if (!loadSession() || loadSession().user_id !== owner) return;
        if (err.status !== 409) throw err;
        var current = err.body.current;
        if (fullWrite) {
          if (mergeFromServer(current.data || {}) && global.render) global.render();
          body = { version: current.version, data: JSON.parse(JSON.stringify(snapshot())) };
        } else body = { version: current.version, data: settingsDocument(current.data) };
        result = await request('PUT', '/sync', body);
      }
      if (!loadSession() || loadSession().user_id !== owner) return;
      version = result.version;
      dashboardBase = JSON.parse(JSON.stringify((body.data.settings.prefs || {}).mainDashboard || null));
      if (!fullWrite && !sourceDirty) replaceSourceFromServer(body.data);
      if (!fullWrite && JSON.stringify((state.settings.prefs || {}).mainDashboard) === currentDashboard) {
        state.settings.prefs.mainDashboard = JSON.parse(JSON.stringify(dashboardBase));
      }
      if (base && base.dashboardPreferences) base.dashboardPreferences.clear(owner, displayPending);
      saveCache(dirty);
      observedSettings = JSON.stringify(state.settings);
      if (!fullWrite && global.render) global.render();
    })();
    try { await pushing; }
    catch (err) {
      if (loadSession() && loadSession().user_id === owner) {
        dirty = true; sourceDirty = sourceDirty || fullWrite; saveCache(true);
      }
      throw err;
    } finally { pushing = null; }
  }

  function mergeFromServer(data) {
    var added = false;
    ['tasks', 'habits', 'events'].forEach(function (k) {
      var mine = {};
      (state[k] || []).forEach(function (x) { mine[x.id] = true; });
      (data[k] || []).forEach(function (x) {
        if (x && x.id && !mine[x.id] && !deleted[x.id]) { state[k].push(x); added = true; }
      });
    });
    var remote = ((data.settings || {}).prefs || {}).mainDashboard;
    var local = (state.settings.prefs || {}).mainDashboard;
    if (base && base.mergeMainDashboard && (remote || local)) {
      var merged = base.mergeMainDashboard(dashboardBase, local, remote);
      if (JSON.stringify(merged) !== JSON.stringify(local)) {
        state.settings.prefs = state.settings.prefs || {};
        state.settings.prefs.mainDashboard = merged;
        added = true;
      }
    }
    return added;
  }

  function onSaveError(err) {
    // No connection: it's kept on this device and sent when it's back.
    if (!err || !err.status) { if (global.console) console.warn('[sync] offline, kept on device'); return; }
    if (global.showToast && global.t) global.showToast(global.t('saveFailed'));
    if (global.console) console.warn('[sync]', err && err.message);
  }

  // Everything the app saves goes through one debounced document write.
  function queued() { schedulePush(); return Promise.resolve(); }

  /* The account's own fields as the server last confirmed them. */
  var server = { username: '', gender: '', dob: '' };

  /* Profile: the document as usual, plus the account fields that changed
   * (name, username and birth date; gender only fills an empty value).
   * Rejects with the server's error, e.g.
   * username_taken, so the screen can put the old value back. */
  function saveProfile(p) {
    schedulePush();
    var body = { first_name: p.firstName || '', last_name: p.lastName || '' };
    if ((p.username || '') !== server.username) body.username = p.username || '';
    if (p.gender && !server.gender) body.gender = p.gender;
    if (p.dob && p.dob !== server.dob) body.birth_date = p.dob;
    if (!Object.keys(body).length || !hasSession()) return Promise.resolve();
    return request('PATCH', '/me', body).then(function (me) {
      lastMe = Object.assign({}, lastMe, me);
      server = { username: me.username || '', gender: me.gender || '', dob: me.birth_date || '' };
    });
  }

  // Deletions this session, so a merge after a 409 doesn't bring them back.
  var deleted = {};
  function queuedDelete(id) { if (id) deleted[id] = true; return queued(); }

  // Presence for the admin panel's "online now" and time-in-app: a tiny
  // ping to our own API once a minute, only while the app is visible and
  // signed in. Nothing about what the person does is sent.
  var heartbeatTimer = null;
  function heartbeat() {
    if (!hasSession() || document.hidden) return;
    request('POST', '/me/heartbeat').catch(function () { /* offline: try next minute */ });
  }
  function startHeartbeat() {
    if (heartbeatTimer) return;
    heartbeat();
    heartbeatTimer = setInterval(heartbeat, 60000);
  }
  global.document.addEventListener('visibilitychange', function () { if (!document.hidden && heartbeatTimer) heartbeat(); });

  // Save before the tab goes away (closing, switching apps on a phone).
  global.addEventListener('pagehide', function () { if (dirty) { saveCache(true); flush().catch(function () {}); } });
  global.document.addEventListener('visibilitychange', function () {
    if (!dirty) return;
    if (document.hidden) saveCache(true);
    flush().catch(function () {}); // leaving: save now; back again: send what waited offline
  });
  global.addEventListener('online', function () { if (dirty) flush().catch(onSaveError); });

  // Changed elsewhere while this device was in the background (another
  // device, or an AI app through the personal MCP link, lib/mcp.php):
  // coming back to the front takes the newer copy, unless something here
  // is still waiting to go up or the add/edit form is open.
  async function pullIfNewer() {
    if (!loaded || dirty || pushing || !hasSession() || state.popupOpen) return;
    var owner = loadedOwner, doc;
    try { doc = await request('GET', '/sync'); } catch (e) { return; }
    if (!loadSession() || loadSession().user_id !== owner || dirty || state.popupOpen || !doc || (doc.version || 0) <= version) return;
    var data = doc.data || {};
    var inGroups = function (k) { return (state[k] || []).filter(function (x) { return x.groupId; }); };
    state.tasks = (data.tasks || []).map(function (t) {
      return Object.assign({}, t, { subtasks: (t.subtasks || []).map(function (s) { return global.normalizeSubtask ? global.normalizeSubtask(s, t) : s; }) });
    }).concat(inGroups('tasks'));
    state.habits = (data.habits || []).concat(inGroups('habits'));
    state.events = (data.events || []).concat(inGroups('events'));
    var prefs = ((data.settings || {}).prefs || {});
    state.settings.prefs = state.settings.prefs || {};
    ['mainDashboard', 'mainDashboardDeskEnabled', 'occasionStars', 'mainDesk'].forEach(function (key) {
      if (Object.prototype.hasOwnProperty.call(prefs, key)) state.settings.prefs[key] = JSON.parse(JSON.stringify(prefs[key]));
    });
    dashboardBase = JSON.parse(JSON.stringify(prefs.mainDashboard || null));
    version = doc.version;
    saveCache(false);
    if (global.render) global.render();
  }
  global.document.addEventListener('visibilitychange', function () { if (!document.hidden) pullIfNewer(); });

  function socialRows(rows) {
    return (rows || []).map(function (r) {
      return { id: r.id, name: r.name, username: r.username || '', userId: 'TJ-' + r.public_id, phone: '', status: r.status || 'none' };
    });
  }

  function unsupported() { var e = new Error('not_available'); e.status = 501; e.code = 'not_available'; return Promise.reject(e); }

  Object.assign(api, {
    friendActivities: function () { return request('GET', '/social/friend-activities/'); },
    createFriendActivity: function (body) { return request('POST', '/social/friend-activities/', body); },
    updateFriendActivity: function (id, body) { return request('PATCH', '/social/friend-activities/' + encodeURIComponent(id) + '/', body); },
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
    uuid: base.uuid, isConfigured: function () { return true; }, hasSession: hasSession,
    // Changes made here that haven't reached the server yet (the connection dot, app-error.js).
    syncPending: function () { return loaded && dirty && hasSession(); },
    signUp: signUp, signIn: signIn, signOut: signOut, verifyEmailCode: verifyEmailCode,
    resendVerifyCode: function (email) { return request('POST', '/auth/email/code/resend', { email: email }, { auth: false }); },
    googleCalendar: function (action) { return request(action === 'disconnect' ? 'DELETE' : action ? 'POST' : 'GET', '/integrations/google-calendar' + (action && action !== 'disconnect' ? '/' + action : ''), undefined, {timeoutMs: 360000}); },
    signInWithGoogle: base.signInWithGoogle,
    consumeOAuthRedirect: base.consumeOAuthRedirect,
    authProviders: function () { return request('GET', '/auth/providers', undefined, { auth: false }); },
    forgotPassword: function (email) { return request('POST', '/auth/password/forgot', { email: email }, { auth: false }); },
    resetPassword: function (token, password) { return request('POST', '/auth/password/reset', { token: token, password: password }, { auth: false }); },
    verifyEmail: function (token) { return request('POST', '/auth/email/verify', { token: token }, { auth: false }); },
    // One-time emailed code to reset the password.
    checkResetCode: function (email, code) { return request('POST', '/auth/password/code', { email: email, code: code }, { auth: false }).then(function (r) { return r.token; }); },
    takeEmailLink: base.takeEmailLink,
    // Banner picture/title from the admin panel (public, no sign-in).
    siteContent: function () { return request('GET', '/content', undefined, { auth: false }); },
    // Articles the admin panel placed on the app's desks (public).
    // Official Hijri month starts (public; edited in the admin panel).
    hijriMonths: function () { return request('GET', '/calendar/hijri-months', undefined, { auth: false }); },
    // Every published article of a language (Profile → Articles).
    articles: function (lang) { return request('GET', '/articles?lang=' + (lang === 'en' ? 'en' : 'fa'), undefined, { auth: false }); },
    featuredArticles: function () { return request('GET', '/articles/featured', undefined, { auth: false }); },
    loadAll: loadAll,
    // Send pending changes now instead of after the usual short wait (the
    // Android app's hidden page closes a few seconds after a tick).
    syncNow: function () { clearTimeout(pushTimer); if (dirty) saveCache(true); return flush(); },
    onStateChanged: stateChanged,
    saveTask: queued, deleteTask: queuedDelete, saveHabit: queued, deleteHabit: queuedDelete,
    saveEvent: queued, deleteEvent: queuedDelete, saveProfile: saveProfile, saveSettings: function () { schedulePush(true); return Promise.resolve(); },
    // The period setup lives in the synced document too: saving it sends the document.
    savePeriod: queued,
    usernameAvailable: function (name) { return request('GET', '/me/profile/username-available?username=' + encodeURIComponent(name)).then(function (r) { return !!r.available; }); },
    changePassword: function (current, next) { return request('POST', '/me/password', { current_password: current, new_password: next }); },
    deleteAccount: function (password) {
      return request('POST', '/me/delete', { password: password }).then(function () { clearTimeout(pushTimer); dirty = false; clearSession(); clearCache(); version = 0; loaded = false; });
    },
    // Friends (backend-php/lib/social.php); people are addressed by their
    // public id, and shown by @username and TJ- code only.
    searchUser: function (q) { return request('GET', '/social/search?q=' + encodeURIComponent(q)).then(socialRows); },
    listConnections: function () { return request('GET', '/social/connections').then(socialRows); },
    sendConnectionRequest: function (id) { return request('POST', '/social/connections/' + id + '/request'); },
    respondConnectionRequest: function (id, accept) { return request('POST', '/social/connections/' + id + '/respond', { accept: !!accept }); },
    removeConnection: function (id) { return request('DELETE', '/social/connections/' + id); },
    blockUser: function (id) { return request('PUT', '/social/blocks/' + id); },
    unblockUser: function (id) { return request('DELETE', '/social/blocks/' + id); },
    // Personal invite link: whoever opens it becomes a friend.
    inviteToken: function () { return request('GET', '/social/invite').then(function (r) { return r.token; }); },
    resetInviteToken: function () { return request('POST', '/social/invite/reset').then(function (r) { return r.token; }); },
    acceptInvite: function (token) { return request('POST', '/social/invite/accept', { token: token }); },
    // Period sharing: the friends I show my cycle to (max 3), and the
    // cycles friends show me.
    // Group planning (lib/groups.php); the changes answer with the whole list.
    groups: function () { return request('GET', '/groups'); },
    groupMessages: function (id) { return request('GET', '/groups/' + encodeURIComponent(id) + '/messages'); },
    sendGroupMessage: function (id, body) { return request('POST', '/groups/' + encodeURIComponent(id) + '/messages', body); },
    groupSplits: function (id) { return request('GET', '/groups/' + encodeURIComponent(id) + '/splits'); },
    createGroupSplit: function (id, body) { return request('POST', '/groups/' + encodeURIComponent(id) + '/splits', body); },
    decideGroupSplit: function (id, share, decision) { return request('PATCH', '/groups/' + encodeURIComponent(id) + '/splits/shares/' + encodeURIComponent(share), {decision: decision}); },
    createGroup: function (b) { return request('POST', '/groups', b); },
    updateGroup: function (id, b) { return request('PATCH', '/groups/' + id, b); },
    deleteGroup: function (id) { return request('DELETE', '/groups/' + id); },
    leaveGroup: function (id) { return request('POST', '/groups/' + id + '/leave'); },
    resetGroupLink: function (id) { return request('POST', '/groups/' + id + '/invite/reset'); },
    joinGroup: function (token) { return request('POST', '/groups/join', { token: token }); },
    saveGroupItem: function (gid, kind, data, mode, assignee) {
    return request('PUT', '/groups/' + gid + '/items/' + encodeURIComponent(data.id), { kind: kind, data: data, done_mode: mode, assignee: assignee });
  },
    deleteGroupItem: function (gid, id) { return request('DELETE', '/groups/' + gid + '/items/' + encodeURIComponent(id)); },
    setGroupProgress: function(gid, id, progress) {
    return request('PUT', '/groups/' + gid + '/items/' + encodeURIComponent(id) + '/progress', { progress: progress });
  },
    markGroupItem: function (gid, id, key, status) { return request('PUT', '/groups/' + gid + '/items/' + encodeURIComponent(id) + '/marks', { key: key, status: status }); },
    periodShares: function () { return request('GET', '/period/shares').then(socialRows); },
    savePeriodShares: function (ids) { return request('PUT', '/period/shares', { viewers: ids }).then(socialRows); },
    sharedPeriods: function () {
      return request('GET', '/period/shared-with-me').then(function (rows) {
        return (rows || []).map(function (r) { return { id: r.id, name: r.name, userId: 'TJ-' + r.public_id, period: r.period }; });
      });
    },
    // Web Push (backend-php/lib/push.php): this browser's push address,
    // and the reminders the server sends while the app is closed.
    // "Contact us" (backend-php/lib/support.php).
    sendSupportMessage: function (kind, body, lang, appInfo) { return request('POST', '/support/messages', { kind: kind, body: body, lang: lang, app_info: appInfo }); },
    supportMessages: function () { return request('GET', '/support/messages'); },
    supportUnread: function () { return request('GET', '/support/unread').then(function (r) { return r.count || 0; }); },
    // Messages from the team (backend-php/lib/notices.php).
    notices: function (id) { return request('GET', '/me/notices' + (id ? '?id=' + encodeURIComponent(id) : '')); },
    noticesSeen: function (ids) { return request('POST', '/me/notices/seen', ids ? { ids: ids } : {}); },
    pushKey: function () { return request('GET', '/notifications/push-key', undefined, { auth: false }).then(function (r) { return r.public_key; }); },
    pushSubscribe: pushSubscribe,
    pushUnsubscribe: function (id) { return request('DELETE', '/notifications/subscriptions/' + id); },
    pushSchedule: function (items) { return request('PUT', '/notifications/schedule', { items: items }); },
    calendarYear: unsupported,
    requestEmailChange: function (email) { return request('POST', '/me/email/request', { email: email }); },
    confirmEmailChange: function (email, code) { var who = loadSession()?.user_id; return request('POST', '/me/email/confirm', { email: email, code: code }).then(function (row) {
      if(loadSession()?.user_id !== who) throw ApiError(401, { error: 'session_changed' });
      lastMe = Object.assign({}, lastMe, row); saveCache(dirty); return row;
    }); },
    // Connect to AI (backend-php/lib/mcp.php): the personal MCP link.
    mcpLink: function () { return request('GET', '/me/mcp'); },
    makeMcpLink: function () { return request('POST', '/me/mcp'); },
    removeMcpLink: function () { return request('DELETE', '/me/mcp'); },
  });
  function pushSubscribe(sub) {
    return request('POST', '/notifications/subscriptions', {
      platform: 'web', provider: 'webpush', token: sub.endpoint,
      web_p256dh: sub.keys && sub.keys.p256dh, web_auth: sub.keys && sub.keys.auth,
    }).then(function (r) { return r.id; });
  }
  global.Cloud = api;
})(window);
