/* ============ REMINDERS — step 1: in the browser ============
   Every half minute (and whenever the app comes back to the front) this
   works out which reminders of today are due and shows them:
   - "at a time": once, at that time;
   - "every N hours": from the item's start time (else the reminder time),
     every N hours until the end of the day — only while it isn't done;
   - "N minutes before": before an event's start time;
   - overdue (Settings): once, when a task's time runs out un-ticked.
   A system notification (through sw.js) when the browser allows it, and
   an in-app toast while the app is on screen. Nothing leaves the device.
   Reminders that came due while the app was closed show up when it's
   next opened (within 12 hours, today only), grouped if there are many.
   Step 2 (Web Push, for a closed app) is at the end of this file.
   In the Android app (js/core/android.js) the phone shows them instead:
   it gets the same upcoming list Web Push would send the server
   (syncAndroidSchedule) and sets its own alarms — offline, app closed. */
const NOTIFIED_KEY = 'toojibee-notified-v1';
const NOTIFY_CATCHUP_MS = 12 * 3600 * 1000;
let notifyReg = null, notifyTimer = null;
let lastShellCheck = 0;
const SHELL_CHECK_INTERVAL = 15 * 60 * 1000;

function notifySupported(){ return !!androidApp || 'Notification' in window; }
/* 'granted' | 'denied' | 'default' | 'unsupported'. The Android app's WebView has no
   Notification object: reading it there threw and General settings never opened. */
function notifyPermission(){
  if(androidApp){ try{ return androidApp.permission() || 'default'; }catch(e){ return 'default'; } }
  return typeof Notification === 'function' ? Notification.permission : 'unsupported';
}
function notifyAllowed(){
  if(androidApp) return androidApp.permission() === 'granted';
  return notifySupported() && Notification.permission === 'granted';
}

async function registerReminderWorker(){
  if(androidApp || notifyReg || !('serviceWorker' in navigator)) return notifyReg;
  try{ notifyReg = await navigator.serviceWorker.register('sw.js', { scope: './', updateViaCache: 'none' }); }
  catch(e){ notifyReg = null; } // e.g. not served over https: plain notifications then
  return notifyReg;
}

// Download the next web shell while the app is in use. Navigation loads it
// naturally, so an open form or a drag is never interrupted by a reload.
function checkWebShell(){
  if(document.hidden || !notifyReg || !navigator.onLine || Date.now()-lastShellCheck<SHELL_CHECK_INTERVAL)return;
  lastShellCheck=Date.now();
  notifyReg.update().catch(()=>{});
}

/* Asked once, from a tap (the browser requires that): turning reminders
   on in Settings, or confirming a reminder on an item. */
function askNotificationPermission(){
  if(androidApp){
    const p = androidApp.permission();
    if(p !== 'default') return Promise.resolve(p);
    // The app answers through window.toojibeePermission once the person chose.
    return new Promise(resolve => {
      window.toojibeePermission = r => { window.toojibeePermission = null; resolve(r); syncAndroidSchedule(true); };
      androidApp.requestPermission();
    });
  }
  if(!notifySupported() || Notification.permission !== 'default') return Promise.resolve(notifySupported() ? Notification.permission : 'unsupported');
  return Notification.requestPermission().then(p => {
    if(p === 'granted') registerReminderWorker().then(() => { if(state.settings.notifications) enablePush(); });
    return p;
  });
}

function loadNotified(){ try{ return JSON.parse(localStorage.getItem(NOTIFIED_KEY)) || {}; }catch(e){ return {}; } }
function saveNotified(map){
  const cut = Date.now() - 3 * 86400000;
  Object.keys(map).forEach(k => { if(map[k] < cut) delete map[k]; });
  try{ localStorage.setItem(NOTIFIED_KEY, JSON.stringify(map)); }catch(e){ /* private mode: may repeat once */ }
}

function atTimeOn(day, hm){
  const [h, m] = String(hm || '').split(':').map(Number);
  if(isNaN(h)) return null;
  const d = new Date(day); d.setHours(h, m || 0, 0, 0);
  return d.getTime();
}

// null allows delivery, 0 mutes it, otherwise the timestamp is the next
// quiet-period start. Delayed deliveries expire at that boundary too.
function habitReminderLimit(rule, at){
  if(!rule) return null;
  if(rule.mode === 'off') return 0;
  if(rule.mode !== 'quiet' || ![rule.start, rule.end].every(v => /^([01]\d|2[0-3]):[0-5]\d$/.test(v))) return null;
  const day = new Date(at);
  const start = atTimeOn(day, rule.start), end = atTimeOn(day, rule.end);
  if(start < end ? at >= start && at < end : at >= start || at < end) return 0;
  return at < start ? start : atTimeOn(addDays(day, 1), rule.start);
}

const REMINDER_SOUNDS = ['system', 'chime', 'pulse'];
function reminderSound(){
  const sound = state.settings.prefs?.reminderSound;
  return REMINDER_SOUNDS.includes(sound) ? sound : 'system';
}
let reminderAudio = null;
function playReminderSound(sound){
  if(!['chime', 'pulse'].includes(sound)) return;
  if(reminderAudio) reminderAudio.pause();
  reminderAudio = new Audio('../assets/sounds/' + sound + '.wav');
  return reminderAudio.play();
}

/* A custom reminder window is a single activity with several wall-clock
   reminders. End is inclusive; an earlier end belongs to the next day. */
function reminderWindowSpec(n){
  const clock = value => typeof value === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
  if(!clock(n.time) || !clock(n.windowEnd) || n.time === n.windowEnd) return null;
  const step = Number(n.everyMinutes);
  if(!Number.isInteger(step) || step < 1 || step > 1440) return null;
  const minute = value => Number(value.slice(0,2)) * 60 + Number(value.slice(3));
  const start = minute(n.time), end = minute(n.windowEnd);
  return { start, end: end < start ? end + 1440 : end, step, overnight: end < start };
}
function reminderWindowTimes(day, n){
  const spec = reminderWindowSpec(n);
  if(!spec) return [];
  const result = [], seen = new Set();
  for(let minute = spec.start; minute <= spec.end; minute += spec.step){
    const hour = Math.floor(minute % 1440 / 60), min = minute % 60;
    const at = new Date(day.getFullYear(), day.getMonth(), day.getDate() + Math.floor(minute / 1440), hour, min);
    // A DST gap has no such local time; don't shift it into another slot.
    if(at.getHours() !== hour || at.getMinutes() !== min || seen.has(at.getTime()) || at.getTime() < (Number(n.windowSince) || 0)) continue;
    seen.add(at.getTime()); result.push(at.getTime());
  }
  return result;
}

/* Every reminder slot of `day`: { slot, kind, id, title, body, at }. */
function reminderSlots(day){
  const key = dateKey(day);
  const out = [];
  const push = (kind, item, type, at, body, occurrenceKey = key) => {
    if(at == null) return;
    const expires = kind === 'habit' ? habitReminderLimit(item.reminderQuiet, at) : null;
    if(expires !== 0) out.push({ slot: `${type}|${kind}|${item.id}|${occurrenceKey}|${at}`, kind, id: item.id, date: occurrenceKey, title: item.title, body, at, item, expires });
  };
  const forItem = (kind, item, done, occurrence = day) => {
    const n = item.notification || {};
    if(!n.type || done) return;
    const text = n.text || '';
    // A one-time task's reminder may sit on a later day of its range (n.date).
    if(n.type === 'time' && (!n.date || n.date === key)) push(kind, item, 'time', atTimeOn(day, n.time), text || dig(n.time));
    if(n.type === 'repeat' && n.windowEnd){
      const lo = new Date(day).setHours(0,0,0,0), hi = new Date(day).setHours(24,0,0,0);
      reminderWindowTimes(occurrence, n).forEach(at => {
        if(at >= lo && at < hi) push(kind, item, 'window', at, text || t('notifRepeatBody'), dateKey(occurrence));
      });
    } else if(n.type === 'repeat'){
      const start = atTimeOn(day, item.startTime || n.time);
      const step = Math.max(1, Number(n.repeatHours) || 1) * 3600000;
      const end = new Date(day).setHours(24, 0, 0, 0);
      for(let at = start; at != null && at < end; at += step) push(kind, item, 'repeat', at, text || t('notifRepeatBody'));
    }
    if(n.type === 'before' && item.startTime){
      const at = atTimeOn(day, item.startTime) - Math.max(1, Number(n.minutesBefore) || 15) * 60000;
      push(kind, item, 'before', at, text || t('notifStartsAt').replace('{t}', dig(item.startTime)));
    }
  };
  /* "Over and over until it starts" (countdown): the occurrence may be up to
     7 days later than `day`; only the reminders falling on `day` are kept. */
  const dayStart = new Date(day).setHours(0, 0, 0, 0), dayEnd = new Date(day).setHours(24, 0, 0, 0);
  const countdown = (kind, item, isDone) => {
    const n = item.notification || {};
    if(n.type !== 'countdown' || !item.startTime) return;
    const lead = Math.min(10080, Math.max(15, Number(n.leadMinutes) || 1440)) * 60000;
    const every = Math.max(15, Number(n.everyMinutes) || 60) * 60000;
    for(let k = 0; k <= 7; k++){
      const occ = addDays(day, k);
      const occKey = dateKey(occ);
      if(!occursOnDate(item, occ) || isDone(occKey)) continue;
      const start = atTimeOn(occ, item.startTime);
      for(let at = start - lead; at < start; at += every){
        if(at < dayStart || at >= dayEnd) continue;
        const left = Math.round((start - at) / 60000);
        const body = n.text || t('countdownLeft').replace('{t}', durationLabel(left)).replace('{at}', dig(item.startTime));
        out.push({ slot: `countdown|${kind}|${item.id}|${occKey}|${at}`, kind, id: item.id, date: occKey, title: item.title, body, at, item });
      }
    }
  };
  state.tasks.forEach(x => countdown('task', x, k => taskStatusOn(x, k) === 'done'));
  state.events.forEach(e => countdown('event', e, () => false));
  state.tasks.filter(x => occursOnDate(x, day)).forEach(x => {
    if(isRecurringTask(x) ? ['done', 'not_done'].includes(x.statusByDate?.[key]) : x.done || x.skipped) return;
    forItem('task', x, false);
    if(x.endTime && x.endAlarm !== false && (isRecurringTask(x) || key === (x.endDate || x.date))){
      const at = atTimeOn(day, x.endTime);
      if(!out.some(r => r.item === x && r.at === at)) push('task', x, 'end', at, t('taskEndBody').replace('{t}', dig(x.endTime)));
    }
  });
  state.habits.filter(h => habitOccursOnDate(h, day)).forEach(h => forItem('habit', h, h.completedDates.includes(key) || h.skippedDates?.includes(key)));
  state.events.filter(e => occursOnDate(e, day)).forEach(e => forItem('event', e, false));
  // The after-midnight tail belongs to yesterday's occurrence (including
  // its completion state), even when the activity doesn't occur today.
  const previous = addDays(day, -1), previousKey = dateKey(previous);
  const tail = (kind, item, done) => {
    const spec = item.notification?.type === 'repeat' && reminderWindowSpec(item.notification);
    if(spec && spec.overnight) forItem(kind, item, done, previous);
  };
  state.tasks.filter(x => occursOnDate(x, previous)).forEach(x => tail('task', x,
    isRecurringTask(x) ? ['done','not_done'].includes(x.statusByDate?.[previousKey]) : x.done || x.skipped));
  state.habits.filter(x => habitOccursOnDate(x, previous)).forEach(x => tail('habit', x,
    x.completedDates.includes(previousKey) || (x.skippedDates || []).includes(previousKey)));
  state.events.filter(x => occursOnDate(x, previous)).forEach(x => tail('event', x, false));
  if(typeof occasionReminderSlots === 'function') out.push(...occasionReminderSlots(day));
  if(typeof FinanceDesk !== 'undefined') out.push(...FinanceDesk.debtReminderSlots(day), ...FinanceDesk.recurrenceReminderSlots(day), ...(FinanceDesk.installmentReminderSlots?.(day) || []));
  // Adhan at dawn, noon and maghrib for the chosen city (js/core/prayer.js).
  if(featureOn('prayer') && pref('prayerNotify')){
    const times = prayerTimesFor(day, prayerCityId()), city = prayerCity(prayerCityId());
    [['fajr', 'prFajr'], ['dhuhr', 'prDhuhr'], ['maghrib', 'prMaghrib']].forEach(([k, label]) => {
      const title = t('adhanTitle').replace('{p}', t(label));
      out.push({ slot: `adhan|${k}|${key}`, kind: '', id: '', date: key, title, at: times[k].at, item: { id: 'adhan', title },
        body: t('adhanBody').replace('{city}', lang() === 'fa' ? city.fa : city.en).replace('{t}', dig(times[k].hm)) });
    });
  }
  // Her period, N days ahead (the setup popup's "remind me" answer), at 9.
  const pd = state.period, ahead = Number(pd && pd.remindDays) || 0;
  if(ahead && pd.enabled && pd.step === 'done' && pd.lastStart && state.profile.gender === 'female' && !periodAbnormal(pd)){
    const cycle = periodCycleLen(pd);
    let start = computePeriodCycleStart(pd);
    while(dateKey(start) < key) start = addDays(start, cycle);
    if(dateKey(addDays(start, -ahead)) === key){
      // Discreet mode: a neutral "reminder" on the lock screen, nothing about the period.
      const title = pd.discreet ? t('discreetTitle')
        : ahead === 1 ? t('periodRemindTomorrow') : t('periodRemindTitle').replace('{n}', lang() === 'fa' ? `${dig(ahead)} روز` : `${ahead} days`);
      const item = { id: 'period', title };
      out.push({ slot: `period|period|${dateKey(start)}|${key}`, kind: '', id: '', date: dateKey(start), title, body: pd.discreet ? t('discreetBody') : t('periodRemindBody'), at: atTimeOn(day, '09:00'), item });
    }
  }
  return out.map(r=>Object.assign(r,{delivery:r.delivery==='alarm'||(r.item?.notification?.type&&r.item.notification.delivery==='alarm'&&!r.slot.startsWith('end|'))?'alarm':'notification'}));
}

/* Tasks that ran out un-ticked: today's at the moment their time passed,
   yesterday's (a day-only deadline) at 9 in the morning. */
function overdueSlots(day){
  if(!pref('notifyOverdue')) return [];
  const out = [];
  const todayKey = dateKey(day), yesterday = addDays(day, -1), yKey = dateKey(yesterday);
  const explicit = (task, key) => isRecurringTask(task) ? task.statusByDate?.[key] : (task.done || task.skipped);
  const add = (task, key, at) => out.push({ slot: `overdue|task|${task.id}|${key}`, kind: 'task', id: task.id, date: key,
    title: t('notifOverdueTitle').replace('{title}', task.title), body: t('notifOverdueBody'), at, item: task });
  state.tasks.forEach(task => {
    if(task.endTime && task.endAlarm !== false) return;
    if(occursOnDate(task, day) && !explicit(task, todayKey) && taskOverdue(task, todayKey)){
      const hm = task.endTime || task.startTime;
      if(hm) add(task, todayKey, atTimeOn(day, hm));
    }
    if(occursOnDate(task, yesterday) && !explicit(task, yKey) && taskOverdue(task, yKey) && !(task.endTime || task.startTime)){
      const deadline = isRecurringTask(task) ? yKey : (task.timeMode === 'range' && task.endDate ? task.endDate : task.date);
      if(deadline === yKey) add(task, yKey, atTimeOn(day, '09:00'));
    }
  });
  return out;
}

function reminderBody(r){
  if(r.kind === 'finance-debt' || r.kind === 'finance') return r.body;
  if(!r.kind) return r.body;
  const kindLabel = t(r.kind === 'occasion' ? 'occasionsDesktop' : r.kind === 'event' ? 'searchEvent' : r.kind === 'habit' ? 'habit' : 'task');
  return `${kindLabel} · ${r.body}`;
}

function showReminder(r, missed){
  if(!missed&&r.delivery==='alarm'){
    const body=reminderBody(r);
    if(androidApp&&typeof androidApp.showAlarm==='function'&&notifyAllowed()){androidApp.showAlarm(r.title,body,r.slot,r.kind||'',r.id||'',r.date||'');return;}
    if(typeof AppAlarm!=='undefined'&&AppAlarm.show({...r,body}))return;
  }
  const body = (missed ? t('notifMissedPrefix') + ' · ' : '') + reminderBody(r);
  const opts = { body, tag: r.slot, lang: lang(), dir: lang() === 'fa' ? 'rtl' : 'ltr', icon: '../assets/icons/icon-192.png?v=tj9',
    badge: '../assets/icons/favicon-48.png?v=tj9', data: { kind: r.kind, id: r.id, date: r.date } };
  if(androidApp && notifyAllowed()) androidApp.show(r.title, body, r.slot, r.kind || '', r.id || '', r.date || '');
  else if(notifyAllowed()){
    if(!document.hidden && reminderSound() !== 'system'){
      opts.silent = true;
      playReminderSound(reminderSound())?.catch(() => {});
    }
    if(notifyReg) notifyReg.showNotification(r.title, opts).catch(() => {});
    else try{ const n = new Notification(r.title, opts); n.onclick = () => { window.focus(); openReminderTarget(opts.data); }; }catch(e){ /* phones need sw.js */ }
  }
  if(!document.hidden) showToast(`🔔 ${r.title}`);
}

async function reminderTick(){
  syncAndroidSchedule(false);
  if(!state.settings.notifications || state.guest || state.booting) return;
  const now = Date.now();
  const day = new Date(now); day.setHours(0, 0, 0, 0);
  const fired = loadNotified();
  // Already shown by sw.js from a push while the app was closed.
  (await shownByWorker()).forEach(slot => { if(!fired[slot]) fired[slot] = now; });
  const due = reminderSlots(day).concat(overdueSlots(day))
    .filter(r => r.at <= now && (!r.expires || now < r.expires) && now - r.at < NOTIFY_CATCHUP_MS && !fired[r.slot]);
  syncPushSchedule(false);
  if(!due.length){ saveNotified(fired); return; }
  due.forEach(r => { fired[r.slot] = now; });
  saveNotified(fired);
  // "Every N hours": a long absence shouldn't fire every missed hour — the latest only.
  const latest = new Map();
  due.forEach(r => { const k = r.slot.split('|').slice(0, 3).join('|'); if(!latest.has(k) || latest.get(k).at < r.at) latest.set(k, r); });
  const list = [...latest.values()].sort((a, b) => a.at - b.at);
  const fresh = list.filter(r => now - r.at < 120000), missed = list.filter(r => now - r.at >= 120000);
  fresh.forEach(r => showReminder(r, false));
  if(missed.length <= 2) missed.forEach(r => showReminder(r, true));
  else showReminder({ slot: 'missed|' + dateKey(day) + '|' + now, kind: '', id: '', date: dateKey(day),
    title: t('notifMissedTitle').replace('{n}', dig(missed.length)), body: missed.map(r => r.item.title).slice(0, 4).join('، ') }, false);
}

/* From a tapped notification (sw.js message, or #reminder= when the app
   had to be opened): that day, and the item's details. */
function openReminderTarget(d){
  if(!d) return;
  if(d.kind==='dashboard'){if(typeof DashboardData!=='undefined')DashboardData.open(d.id);return;}
  if(d.kind === 'finance-debt' || d.kind === 'finance' || d.kind === 'finance-installment'){
    const index = deskKeys().indexOf('financeDesktop');
    if(index >= 0){ state.activeDesktopIndex = index; state.menuPanelOpen = false; render();
      if(d.kind === 'finance-installment') requestAnimationFrame(() => document.getElementById('finance-installments')?.scrollIntoView({block:'start'}));
    }
    return;
  }
  if(d.kind === 'notice'){ openNoticeFromPush(d.id); return; }
  if(d.date && /^\d{4}-\d{2}-\d{2}$/.test(d.date)){
    const day = parseDateKey(d.date);
    state.homeDate = day; state.selectedDate = day; state.calCursor = new Date(day);
    state.menuPanelOpen = false; state.calFull = false;
    if(d.kind === 'occasion' && pref('occasionsEnabled')){
      const desk = deskKeys().indexOf('occasionsDesktop');
      if(desk >= 0){ state.activeDesktopIndex = desk; state.occasionEditorKey = d.id; }
    }
    render();
  }
  if(d.kind && d.id && findItem(d.kind, d.id)) openItemDetails(d.kind, d.id, null);
}

function startReminders(){
  if(notifyAllowed()) registerReminderWorker().then(() => { if(state.settings.notifications) enablePush(); });
  clearInterval(notifyTimer);
  notifyTimer = setInterval(reminderTick, 30000);
  setTimeout(reminderTick, 1500); // right after opening: anything that came due meanwhile
  applyPhoneActions(); // ticks made from a notification or a widget meanwhile (js/core/android.js)
}

if('serviceWorker' in navigator){
  navigator.serviceWorker.addEventListener('message', e => {
    if(!e.data) return;
    if(e.data.type === 'open-reminder') openReminderTarget(e.data);
    if(e.data.type === 'push-reminder') reminderTick(); // the app is on screen: it shows it itself
  });
}
document.addEventListener('visibilitychange', () => {
  if(!document.hidden){ reminderTick(); checkWebShell(); }
  else { syncPushSchedule(false); syncAndroidSchedule(false); } // leaving the app: the server / the phone gets the latest list
});
function startWebShellUpdates(){
  if(androidApp || location.protocol!=='https:' || !('serviceWorker' in navigator))return;
  registerReminderWorker();
  window.addEventListener('online',checkWebShell);
  setInterval(checkWebShell,SHELL_CHECK_INTERVAL);
}

/* The app was opened from a notification while it was closed. */
function takeReminderFromLink(){
  const m = /[#&]reminder=([^&]+)/.exec(location.hash);
  if(!m) return;
  history.replaceState(null, '', location.pathname + location.search);
  const [kind, id, date] = decodeURIComponent(m[1]).split('|');
  setTimeout(() => openReminderTarget({ kind, id, date }), 300);
}

/* ============ REMINDERS — step 2: Web Push ============
   For a closed app. With an account, reminders on, and the browser's
   permission, this browser subscribes to push (its address goes to our
   server: POST /notifications/subscriptions) and the app sends the server
   its reminders for the next PUSH_DAYS days, worked out by the same code
   as above (PUT /notifications/schedule). The server's cron sends each one
   when it's due; sw.js shows it. The list is re-sent whenever it changes
   (checked with every tick and when the app is left), and at least every
   few hours so it keeps reaching ahead. Reminders sw.js already showed
   aren't shown again when the app opens (shownByWorker). */
const PUSH_KEY = 'toojibee-push-v1';
const PUSH_DAYS = 7;
const PUSH_REFRESH_MS = 6 * 3600 * 1000;
const SHOWN_CACHE = 'tj-shown-v1';
let pushBusy = false;

function pushPossible(){
  return typeof REAL_LOGIN_DISABLED !== 'undefined' && !REAL_LOGIN_DISABLED && Cloud.hasSession() && !!Cloud.pushKey
    && 'PushManager' in window && 'serviceWorker' in navigator && notifyAllowed();
}
function loadPush(){ try{ return JSON.parse(localStorage.getItem(PUSH_KEY)) || {}; }catch(e){ return {}; } }
function savePush(p){ try{ localStorage.setItem(PUSH_KEY, JSON.stringify(p)); }catch(e){} }

function b64uBytes(s){
  const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - s.length % 4) % 4));
  return Uint8Array.from(bin, c => c.charCodeAt(0));
}

/* Subscribe this browser (or re-send an existing subscription: its
   address can change, and the account on this device may be new). */
async function enablePush(){
  if(pushBusy || !pushPossible()) return false;
  pushBusy = true;
  try{
    const reg = await registerReminderWorker();
    if(!reg) return false;
    await navigator.serviceWorker.ready;
    const key = await Cloud.pushKey();
    let sub = await reg.pushManager.getSubscription();
    // Made with another server key (keys never change, but just in case): start over.
    const k = sub && sub.options && sub.options.applicationServerKey;
    if(sub && k && btoa(String.fromCharCode(...new Uint8Array(k))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '') !== key){
      await sub.unsubscribe(); sub = null;
    }
    if(!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64uBytes(key) });
    const json = sub.toJSON();
    const p = loadPush();
    const owner = state.profile?.userId || '';
    if(p.endpoint !== json.endpoint || p.owner !== owner || !p.id){
      const id = await Cloud.pushSubscribe(json);
      savePush({ id, endpoint: json.endpoint, owner, sent: '' , sentAt: 0 });
    }
    pushBusy = false;
    await syncPushSchedule(true);
    return true;
  }catch(e){
    return false; // no push service reachable, blocked, … : step 1 still works while the app is open
  }finally{ pushBusy = false; }
}

/* Reminders off, or signing out: nothing more reaches this browser. The
   server is told first (the request leaves before the session is gone). */
function disablePush(){
  const p = loadPush();
  savePush({});
  try{
    if(p.id && Cloud.pushUnsubscribe) Cloud.pushUnsubscribe(p.id).catch(() => {});
    if(Cloud.pushSchedule && Cloud.hasSession()) Cloud.pushSchedule([]).catch(() => {});
  }catch(e){}
  if(notifyReg) notifyReg.pushManager.getSubscription().then(s => s && s.unsubscribe()).catch(() => {});
}

/* What would be overdue on `day` (ahead of time: taskOverdue() only knows
   the past). Same slots as overdueSlots(), so either side shows it once. */
function overdueAheadSlots(day){
  if(!pref('notifyOverdue')) return [];
  const key = dateKey(day), out = [];
  const explicit = task => isRecurringTask(task) ? task.statusByDate?.[key] : (task.done || task.skipped);
  state.tasks.forEach(task => {
    if(task.endTime && task.endAlarm !== false) return;
    if(!occursOnDate(task, day) || explicit(task)) return;
    const deadline = isRecurringTask(task) ? key : (task.timeMode === 'range' && task.endDate ? task.endDate : task.date);
    if(deadline !== key) return;
    const hm = task.endTime || task.startTime;
    const at = hm ? atTimeOn(day, hm) : atTimeOn(addDays(day, 1), '09:00');
    out.push({ slot: `overdue|task|${task.id}|${key}`, kind: 'task', id: task.id, date: key,
      title: t('notifOverdueTitle').replace('{title}', task.title), body: t('notifOverdueBody'), at });
  });
  return out;
}

function pushScheduleItems(){
  const now = Date.now();
  const today = new Date(now); today.setHours(0, 0, 0, 0);
  const items = [];
  for(let i = -1; i < PUSH_DAYS; i++){ // -1: yesterday's day-only deadlines come due this morning
    const day = addDays(today, i);
    const list = (i < 0 ? [] : reminderSlots(day)).concat(overdueAheadSlots(day));
    list.forEach(r => { if(r.at > now - 60000) items.push({ slot: r.slot, at: r.at, title: r.title, body: reminderBody(r), kind: r.kind, id: r.id, date: r.date, delivery:r.delivery||'notification', expires: r.expires || undefined }); });
  }
  return items.sort((a, b) => a.at - b.at).slice(0, 400);
}

/* Send the list when it changed, or when the last one is getting old. */
async function syncPushSchedule(force){
  if(!state.settings.notifications || state.guest || state.booting || !pushPossible()) return;
  const p = loadPush();
  if(!p.id) return;
  const items = pushScheduleItems();
  const sig = JSON.stringify(items.map(i => [i.slot, i.title, i.body, i.expires,i.delivery]));
  if(!force && sig === p.sent && Date.now() - (p.sentAt || 0) < PUSH_REFRESH_MS) return;
  try{
    await Cloud.pushSchedule(items.map(({delivery,...item})=>item));
    savePush(Object.assign(loadPush(), { sent: sig, sentAt: Date.now() }));
  }catch(e){ /* offline: next tick tries again */ }
}

/* Slots sw.js showed from a push (kept in Cache Storage, which both sides
   can read); entries older than three days are dropped here. */
async function shownByWorker(){
  if(androidApp){ try{ return JSON.parse(androidApp.takeShown() || '[]'); }catch(e){ return []; } }
  if(!('caches' in window)) return [];
  try{
    const cache = await caches.open(SHOWN_CACHE);
    const out = [];
    for(const req of await cache.keys()){
      const res = await cache.match(req);
      const at = Number(res ? await res.text() : 0);
      if(Date.now() - at > 3 * 86400000){ cache.delete(req); continue; }
      out.push(decodeURIComponent(new URL(req.url).pathname.split('/').pop()));
    }
    return out;
  }catch(e){ return []; }
}

/* ============ REMINDERS — in the Android app ============
   The phone keeps the upcoming list (the next PUSH_DAYS days, as for Web
   Push) and shows each one when it's due while the app is in the
   background or closed; shownByWorker() then tells the app which ones it
   already showed. Sent again whenever it changes; an empty list when
   reminders are off, signed out, or not allowed. */
let androidSent = null;
function syncAndroidSchedule(force){
  if(!androidApp || state.booting) return;
  const on = state.settings.notifications && !state.guest && notifyAllowed();
  // tick: false — a counting/timed habit ticks itself (trackers.js), so its
  // notification gets no «انجام شد» button (APK 1.1+ reads it).
  const items = (on ? pushScheduleItems() : []).map(r => r.kind === 'habit' && habitTracker(state.habits.find(h => h.id === r.id)) ? Object.assign({}, r, { tick: false }) : r);
  const json = JSON.stringify(items);
  try{ if(androidApp.setReminderSound) androidApp.setReminderSound(reminderSound()); }catch(e){}
  if(!force && json === androidSent) return;
  androidSent = json;
  // The notification's buttons speak the app's language (APK 1.1+).
  try{ if(androidApp.setLang) androidApp.setLang(lang()); }catch(e){}
  try{ androidApp.schedule(json); }catch(e){ androidSent = null; }
}

/* A task, habit or event was deleted: its reminders go at once, not at the
   next tick (they kept coming when the app was closed right after): the
   phone's list and the server's push queue are replaced now, and any of its
   notifications already in the notification shade are taken away. The tag
   of every reminder is its slot, "type|kind|id|date|at" (reminderSlots). */
function forgetItemReminders(kind, id){
  if(!id) return;
  const mine = tag => String(tag || '').indexOf(`|${kind}|${id}|`) !== -1;
  setTimeout(() => {
    syncAndroidSchedule(true);
    syncPushSchedule(true);
    try{ if(androidApp && typeof androidApp.cancelItem === 'function') androidApp.cancelItem(kind, id); }catch(e){} // APK 1.3+
    if(notifyReg && notifyReg.getNotifications) notifyReg.getNotifications().then(list => list.forEach(n => { if(mine(n.tag)) n.close(); })).catch(() => {});
  }, 0);
}
