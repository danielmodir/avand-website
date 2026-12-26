let toastTimer = null;

/* The visual viewport shrinks independently of layout on some phone keyboards.
   Resize only during text entry at normal zoom; never fight pinch zoom. */
let inputViewportInitialized=false;
function initInputViewport(){
  if(inputViewportInitialized)return;
  inputViewportInitialized=true;
  let frame=null;
  const viewport=window.visualViewport,root=document.documentElement;
  const editable=el=>el?.matches('textarea,input:not([type=checkbox]):not([type=radio]):not([type=button]):not([type=submit]):not([type=file]):not([type=range]):not([type=color]),[contenteditable="true"]');
  function update(){
    frame=null;const field=document.activeElement,device=document.getElementById('device');if(!device)return;
    const normalZoom=!viewport||Math.abs(viewport.scale-1)<.05;
    const constrained=!!(editable(field)&&normalZoom&&viewport&&innerHeight-viewport.height>80);
    root.classList.toggle('input-viewport-open',constrained);
    if(constrained){device.style.setProperty('--input-viewport-height',viewport.height+'px');device.style.setProperty('--input-viewport-top',viewport.offsetTop+'px')}
    else{device.style.removeProperty('--input-viewport-height');device.style.removeProperty('--input-viewport-top')}
    if(!editable(field)||!normalZoom)return;
    const r=field.getBoundingClientRect(),top=viewport?.offsetTop||0,bottom=top+(viewport?.height||innerHeight);
    const footer=field.closest('#add-popup')?.querySelector('.pop-submit-bar');
    const boundary=Math.min(bottom,footer?.getBoundingClientRect().top||bottom);
    if(r.bottom>boundary||r.top<top)field.scrollIntoView({block:'nearest',inline:'nearest',behavior:'auto'});
  }
  function schedule(){if(frame===null)frame=requestAnimationFrame(update)}
  document.addEventListener('focusin',schedule);document.addEventListener('focusout',schedule);
  window.addEventListener('resize',schedule);viewport?.addEventListener('resize',schedule);viewport?.addEventListener('scroll',schedule);
}

/* Display switches behind each Management card's gear. Same keys and
   defaults as UserSettings.PREFERENCE_DEFAULTS on the server (camelCase
   here, snake_case there — api.js maps them). */
const DEFAULT_PREFS = {
  formOptionHints:true, hapticsEnabled:true, periodCalendarMode:'desk',
  mainDashboardDeskEnabled:true,
  calendarItemRings:true, calendarSecondaryDates:true, itemPriorityColors:true, eventRightBorder:true, collapsibleSections:true, profileAsDesk:true, installmentRing:true, financeInRial:false, widgetFrames:false, widgetSourceTitles:true,
  weekendSunday:false, weekendMonday:false, weekendTuesday:false, weekendWednesday:false,
  weekendThursday:false, weekendFriday:false, weekendSaturday:false,
  planningDaySummary: true, planningCalendarDots: true, planningShowEvents: true, planningShowHabits: true,
  planningDeskEnabled:true, habitsDeskEnabled:true, financeDeskEnabled:true, universityDeskEnabled:true,
  planningShowCompleted:true, planningSortByTitle:false,
  habitsShowCompleted:true, habitsShowReport:true,
  financeShowCombinedSavings:true, financeSortAccountsByName:false,
  financeShowNetCapsule:true, financeShowDebtCapsule:true, financeShowReceivableCapsule:true, financeShowInstallmentCapsule:true,
  groupsSortByName:false, groupsShowMemberCount:true,
  habitDeskView: 'daily', periodDeskEnabled:true,
  occasionsEnabled: true, occasionsJalali: true, occasionsHijri: true, occasionsGregorian: true,
  occasionsHolidaysOnly: false, occasionsMarkHolidays: true, occasionsShowEvents: true,
  occasionsIranian:true, occasionsInternational:true, occasionsAncient:true, occasionsReligious:true,
  notifyOverdue: true, // one reminder when a task turns "not done" (js/core/notify.js)
  groupsEnabled: true, // the Group planning desk (components/groups)
  ongoingNotification: true, // Android app: the always-there date notification (Widgets.kt)
  inviteApprove: false, // invite-link openers send me a request instead of becoming friends at once (lib/social.php)
  statsOptIn: false, // "Help improve Toojibee": anonymous counts, only when switched on (js/core/stats.js)
  prayerShow: false, // off until switched on (owner, 2026-10-27): prayer times on the Occasions desk and the date widget (js/core/prayer.js)
  prayerNotify: false, // a reminder at dawn, noon and maghrib adhan
};
/* The one text preference: the prayer-times city (an id in PRAYER_CITIES). */
/* Prayer city is a text preference. */
function prayerCityId(){ return (state.settings.prefs || {}).prayerCity || 'tehran'; }
function pref(key){
  const p = state.settings.prefs || {};
  if(key==='financeShowNetCapsule' && !(key in p)) return p.financeShowDebtCapsule!==false || p.financeShowReceivableCapsule!==false;
  return key in p ? !!p[key] : DEFAULT_PREFS[key];
}
function withoutAccountOnboardingPrefs(prefs){
  const copy = {...prefs};
  for(const key of ['setupCompleted','setupReferral','setupAge','setupGoals','guide2026General']) delete copy[key];
  return copy;
}
function setPref(key, value){
  state.settings.prefs = Object.assign({}, state.settings.prefs, { [key]: value });
  if(key==='statsOptIn'){if(value&&typeof loadPerformanceDiagnostics==='function')loadPerformanceDiagnostics(false);else window.PerformanceDiagnostics?.clearConsent()}
  // The offline demo (no backend) keeps them on this device; with an
  // account the server copy wins on the next load.
  try{
    const devicePrefs=REAL_LOGIN_DISABLED ? {...state.settings.prefs} : withoutAccountOnboardingPrefs(state.settings.prefs);
    if(!REAL_LOGIN_DISABLED) ['mainDashboard','occasionStars','mainDashboardDeskEnabled','mainDesk','taskCategories','habitCategories'].forEach(key=>delete devicePrefs[key]);
    localStorage.setItem('toojibee-prefs', JSON.stringify(devicePrefs));
  }catch(e){}
  cloudSync(() => Cloud.saveSettings(state.settings));
}
function loadLocalPrefs(){
  try{
    const saved=JSON.parse(localStorage.getItem('toojibee-prefs') || '{}');
    const devicePrefs=REAL_LOGIN_DISABLED ? {...saved} : withoutAccountOnboardingPrefs(saved);
    if(!REAL_LOGIN_DISABLED) ['mainDashboard','occasionStars','mainDashboardDeskEnabled','mainDesk','taskCategories','habitCategories'].forEach(key=>delete devicePrefs[key]);
    Object.assign(state.settings.prefs,devicePrefs);
  }catch(e){}
}

/* Apply the central palette without replacing page state or component DOM. */
function applyAppearance(){
  const result = AppThemes.apply(state.settings.palette, state.settings.theme);
  state.settings.palette = result.id;
  state.settings.theme = result.appearance;
  if(state.settings.prefs) delete state.settings.prefs.accent;
  if(typeof applyBanner === 'function') applyBanner();
}

/* Day <-> night as one movement, not every part fading on its own clock:
   the new theme opens as a circle from where the switch was tapped (View
   Transitions API: the browser snapshots the old page and reveals the new
   one over it). Browsers without it get one short cross-fade of the whole
   screen; "reduce motion" gets an instant switch. Per-element color
   transitions are off for the moment of the switch (.theme-switching). */
function switchThemeAnimated(x, y, apply){
  const root = document.documentElement;
  const reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const run = () => { root.classList.add('theme-switching'); apply(); };
  const done = () => setTimeout(() => root.classList.remove('theme-switching'), 30);
  if(reduce){ run(); done(); return; }
  if(document.startViewTransition){
    const vt = document.startViewTransition(run);
    vt.ready.then(() => {
      const r = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
      root.animate({ clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${r}px at ${x}px ${y}px)`] },
        { duration: 180, easing: 'cubic-bezier(.4,0,.2,1)', pseudoElement: '::view-transition-new(root)' });
    }).catch(() => {});
    vt.finished.then(done, done);
    return;
  }
  // Fallback: a veil in the old background color over everything, faded out.
  const veil = document.createElement('div');
  veil.className = 'theme-veil';
  veil.style.background = getComputedStyle(document.body).backgroundColor;
  document.body.appendChild(veil);
  run();
  requestAnimationFrame(() => requestAnimationFrame(() => veil.classList.add('out')));
  setTimeout(() => { veil.remove(); done(); }, 480);
}

/* Every background save/delete goes through here. With no real session
   (no-login demo mode) there's nothing to save to, so it doesn't call
   the backend at all — that was the 401 on each change. With a session,
   a failed save no longer fails silently: the user gets a toast. */
function cloudSync(call){
  // No backend: every change that would be synced is saved on this device.
  if(REAL_LOGIN_DISABLED){ scheduleLocalSave(); return; }
  if(!Cloud.hasSession()) return;
  call().catch(() => showToast(t('saveFailed')));
}

function showToast(msg){
  let el = document.getElementById('app-toast');
  if(!el){
    el = document.createElement('div');
    el.id = 'app-toast';
    el.className = 'app-toast';
    document.getElementById('device').appendChild(el);
  }
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2200);
}

/* Language switch: a real loading state (dim overlay + spinner, ~1.1s)
   instead of an instant text swap, per spec — the user picks a
   language, sees loading, then the whole UI (labels, digits, calendar
   system default, hamburger/menu-panel side, everything) lands already
   switched, all at once, rather than visibly re-flowing piece by piece. */
/* writeText() returns a promise that rejects (not throws) when the page
   isn't focused or permission is denied — a plain try/catch left an
   "Uncaught (in promise)" error in the console. */
function copyText(text){
  try{ navigator.clipboard?.writeText(text)?.catch(() => {}); }catch(e){}
}

/* Short vibration when a press-and-hold fires (phones that support it;
   browsers ignore vibrate() before the first user gesture). */
function haptic(ms){
  if(typeof state!=='undefined' && state.settings?.prefs?.hapticsEnabled===false)return;
  const duration=Math.max(1,Math.min(200,Number(ms)||12));
  try{
    const bridge=window.ToojibeeAndroid;
    if(bridge && typeof bridge.haptic==='function'){bridge.haptic(duration);return;}
    if(navigator.vibrate && navigator.userActivation?.hasBeenActive !== false)navigator.vibrate(duration);
  }catch(e){}
}

function showLanguageLoading(newLang){
  let el = document.getElementById('lang-loading');
  if(!el){
    el = document.createElement('div');
    el.id = 'lang-loading';
    el.className = 'lang-loading';
    el.innerHTML = '<div class="brand-loader" aria-hidden="true"><img data-theme-logo="splash" src="'+AppThemes.logoUrl(document.documentElement.dataset.palette,document.documentElement.dataset.theme,'splash')+'" alt=""></div>';
    document.getElementById('device').appendChild(el);
  }
  requestAnimationFrame(() => el.classList.add('show'));
  setTimeout(() => {
    state.settings.language = newLang;
    // Kept on the device too, for guests and the offline demo; with an
    // account the saved setting wins on the next load.
    try{ localStorage.setItem('toojibee-lang', newLang); }catch(e){}
    cloudSync(() => Cloud.saveSettings(state.settings));
    render();
    setTimeout(() => el.classList.remove('show'), 150);
  }, 1100);
}

/* A picked photo as a WebP data URL (every image is WebP, the owner's
   request 2026-10-25), at most `maxSide` px on its long side — lighter on
   a slow network too. Fall back to an encoded PNG/JPEG if WebP is unavailable;
   report a readable error instead of storing an undecodable original. */
function imageToWebp(file, maxSide, done){
  let finished=false;
  const complete=(value,error)=>{if(!finished){finished=true;done(value,error)}};
  const unsupported=()=>complete(null,/\.(heic|heif)$/i.test(file.name||'')||/image\/hei[cf]/i.test(file.type||'')?'photoHeicUnsupported':'photoReadFailed');
  const reader = new FileReader();
  reader.onload = () => {
    const img = new Image();
    img.onload = () => {
      try{
        if(!img.naturalWidth||!img.naturalHeight||img.naturalWidth*img.naturalHeight>64000000){complete(null,'photoReadFailed');return;}
        const k = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight));
        const c = document.createElement('canvas');
        c.width = Math.max(1, Math.round(img.naturalWidth * k));
        c.height = Math.max(1, Math.round(img.naturalHeight * k));
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        let encoded = c.toDataURL('image/webp', 0.82);
        if(!/^data:image\/(webp|png|jpeg);/i.test(encoded))encoded=c.toDataURL('image/jpeg',.85);
        if(!/^data:image\/(webp|png|jpeg);/i.test(encoded))throw Error('image encoding');
        complete(encoded);
      }catch(e){unsupported();}
    };
    img.onerror = unsupported;
    img.src = reader.result;
  };
  reader.onerror = () => complete(null,'photoReadFailed');
  reader.onabort = () => complete(null,'photoReadFailed');
  try{reader.readAsDataURL(file)}catch(e){complete(null,'photoReadFailed')}
}

function escapeHtml(s){ return (s||'').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }

function escapeAttr(s){ return escapeHtml(s); }

/* Private planning documents use a data URL with its original name.
   Use an inert MIME type for downloading, including legacy documents. */
function taskDocumentInfo(url){
  if(typeof url !== 'string') return null;
  const match = /^data:application\/(?:octet-stream|pdf|msword|vnd\.[a-z0-9.+-]+);name=([^;,]+);base64,([A-Za-z0-9+/]+={0,2})$/i.exec(url);
  if(!match) return null;
  let name;
  try { name = decodeURIComponent(match[1]); } catch(_) { return null; }
  if(!name || /[\x00-\x1f/\\]/.test(name)) return null;
  return {name, url:'data:application/octet-stream;base64,' + match[2]};
}

function taskDocumentData(blob, name){
  return new Promise((resolve,reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve('data:application/octet-stream;name=' + encodeURIComponent(name) + ';base64,' +
      String(reader.result).split(',')[1]);
    reader.onerror = reject;
    reader.onabort = reject;
    reader.readAsDataURL(blob);
  });
}
