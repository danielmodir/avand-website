function renderHome(){
  const d = state.homeDate;
  const {tasks, habits, events} = itemsForDate(d);
  return renderDesktops(d, {tasks, habits, events});
}

/* "Today's occasions" pane for the "اصلی" desktop — real data now (see
   occasionsForDate/OCCASIONS_DATA above), for the currently-viewed date
   `d`, not hardcoded to today, so paging the home date updates it too. */
function renderOccasionsPane(d, events){
  const items = visibleOccasionsForDate(d); // null while still loading
  const occasionsHtml = items === null ? loadingSkeleton(2) : (() => {
    return items.length ? items.map(it => {
      const open = state.occasionEditorKey === it.key;
      return `<article class="occasion-card ${open?'expanded':''}" data-occasion-card="${escapeAttr(it.key)}"><button type="button" class="occasion-row occasion-open ${it.is_holiday?'holiday':''}" data-action="occasion-open" data-key="${escapeAttr(it.key)}" aria-expanded="${open}">${it.is_holiday?`<span class="occasion-holiday-dot"></span>`:''}<span class="occasion-name">${escapeHtml(it.event_name)}${open?`<small class="occasion-calendar-source">${escapeHtml(t('occasionCategory'+occasionCategory(it)))} · ${escapeHtml(t(it.calendar))}</small>`:''}</span></button>${open ? renderOccasionDetails(it,d) : ''}</article>`;
    }).join('') : '';
  })();
  const dayEvents = pref('occasionsShowEvents') ? (events || []).filter(e => eventVisibleIn(e, 'occasions')) : [];
  const eventsHtml = dayEvents.length ? `
    <div class="section-title">${t('events')} <span class="count">${dig(dayEvents.length)}</span></div>
    <div class="events-scroll">${sortEvents(dayEvents).map(e=>eventCard(e)).join('')}</div>
  ` : '';
  const share = '';
  if(!occasionsHtml && !eventsHtml) return `<div class="empty-hint occasion-empty">${t('noOccasionsToday')}</div>` + renderOccasionCountdowns() + prayerBlockHtml(d) + share;
  return occasionsHtml + eventsHtml + renderOccasionCountdowns() + prayerBlockHtml(d) + share;
}

function renderOccasionReminderEditor(key, list){
  const delivery=r=>`<label>${t('reminderDelivery')}<select class="occ-delivery">${['notification','alarm'].map(value=>`<option value="${value}" ${(r.delivery||'notification')===value?'selected':''}>${t(value==='alarm'?'deliveryAlarm':'deliveryNotification')}</option>`).join('')}</select></label>`;
  const row = r => `<div class="occasion-reminder-row" data-reminder-id="${escapeAttr(r.id)}">
    <label>${t('occasionReminderDays')}<input class="occ-days" type="number" min="0" max="56" step="1" value="${r.daysBefore}" inputmode="numeric"></label>
    <label>${t('occasionReminderTime')}<input class="occ-time" type="time" value="${escapeAttr(r.time)}"></label>
    ${delivery(r)}
    <button type="button" class="btn" data-action="occasion-reminder-toggle" data-key="${escapeAttr(key)}" data-id="${escapeAttr(r.id)}" aria-pressed="${!!r.enabled}">${t(r.enabled ? 'occasionReminderOn' : 'occasionReminderOff')}</button>
    <button type="button" class="btn" data-action="occasion-reminder-save" data-key="${escapeAttr(key)}" data-id="${escapeAttr(r.id)}">${t('occasionReminderSave')}</button>
    <button type="button" class="btn" data-action="occasion-reminder-delete" data-key="${escapeAttr(key)}" data-id="${escapeAttr(r.id)}">${t('occasionReminderDelete')}</button>
  </div>`;
  return `<div class="occasion-reminder-editor" data-key="${escapeAttr(key)}">
    <div class="section-title">${t('occasionReminder')}</div>
    ${list.map(row).join('')}
    ${list.length < 10 ? `<div class="occasion-reminder-row occasion-reminder-new">
      <label>${t('occasionReminderDays')}<input class="occ-days" type="number" min="0" max="56" step="1" value="0" inputmode="numeric"></label>
      <label>${t('occasionReminderTime')}<input class="occ-time" type="time" value="" required></label>
      ${delivery({})}
      <button type="button" class="btn btn-primary" data-action="occasion-reminder-add" data-key="${escapeAttr(key)}">${t('occasionReminderAdd')}</button>
    </div>` : ''}
  </div>`;
}

/* The day's prayer times (js/core/prayer.js) for the chosen city; on today
   the next one is marked. The city name opens its setting. */
const PRAYER_SHOWN = [['fajr', 'prFajr'], ['sunrise', 'prSunrise'], ['dhuhr', 'prDhuhr'], ['sunset', 'prSunset'], ['maghrib', 'prMaghrib'], ['midnight', 'prMidnight']];
function prayerBlockHtml(d){
  if(!featureOn('prayer') || !pref('prayerShow')) return '';
  const times = prayerTimesFor(d, prayerCityId()), city = prayerCity(prayerCityId());
  const now = Date.now(), isToday = dateKey(d) === dateKey(new Date());
  const next = isToday ? (PRAYER_SHOWN.find(([k]) => times[k].at > now) || [])[0] : null;
  return `<div class="prayer-block">
    <div class="section-title">${t('prayerTimes')}
      <button type="button" class="link-btn prayer-city" data-action="open-prayer-settings">${escapeHtml(t('prayerIn').replace('{city}', lang() === 'fa' ? city.fa : city.en))}</button></div>
    <div class="prayer-grid">${PRAYER_SHOWN.map(([k, label]) => `<div class="prayer-cell ${k === next ? 'next' : ''}"><span class="lbl">${t(label)}</span><span class="hm">${dig(times[k].hm)}</span></div>`).join('')}</div>
  </div>`;
}

/* "Share this day": its date in every calendar, its occasions and the site's
   address, through the phone's share sheet (the Android app's bridge,
   js/core/android.js) or copied when there's none. Never anyone's own items. */
function shareDay(d){
  const occ = (visibleOccasionsForDate(d) || []).map(o => '• ' + o.event_name + (o.is_holiday ? ' (' + t('holidayWord') + ')' : ''));
  const text = [dayLabel(d), dayAllCalendarsLine(d)].concat(occ).filter(Boolean).join('\n');
  const url = 'https://toojibee.ir/';
  trackEvent('share'); // opt-in anonymous count (js/core/stats.js)
  if(navigator.share) navigator.share({ title: t('appName'), text, url }).catch(() => {});
  else { copyText(text + '\n' + url); showToast(t('linkCopied')); }
}

/* "۴ آبان ۱۴۰۵ · 26 October 2026 · ۱۴ جمادی‌الاول ۱۴۴۸": the day in each enabled calendar. */
function dayAllCalendarsLine(d){
  const y = d.getFullYear(), m = d.getMonth() + 1, dd = d.getDate();
  const j = toJalali(y, m, dd), h = toHijri(y, m, dd), on = state.settings.calendarEnabled || {};
  return [
    on.jalali !== false ? `${toSysDigits(j.jd, 'jalali')} ${jalaliMonthName(j.jm - 1)} ${toSysDigits(j.jy, 'jalali')}` : '',
    on.gregorian !== false ? `${toSysDigits(dd, 'gregorian')} ${monthName(m - 1)} ${toSysDigits(y, 'gregorian')}` : '',
    on.hijri !== false ? `${toSysDigits(h.hd, 'hijri')} ${hijriMonthName(h.hm - 1)} ${toSysDigits(h.hy, 'hijri')}` : '',
  ].filter(Boolean).join(' · ');
}

/* The three swipeable "desktops" described in the plan: occasions (the
   "main" one — daily occasions from the self-hosted dataset above),
   planning (the pre-existing home content, unchanged), and period
   (reuses renderPeriodPage()'s body, just with the banner header instead
   of the Settings back-button header) — shown only when the profile's
   gender is 'female', same gate Settings/Management already used. */
/* Articles the admin panel placed on this desk (SITE_ARTICLES, loaded
   from our own API in js/app.js): a row of cards that open the article
   on the site. Nothing without a backend or when none are placed. */
function renderArticleStrip(place){
  const list = (SITE_ARTICLES[lang()] || {})[place] || [];
  if(!list.length) return '';
  // Only our own addresses: the article page and /uploads covers.
  const safe = list.filter(a => /^\/(fa|en)\/articles\/[a-z0-9-]+\/$/.test(a.url) && (!a.cover || /^\/uploads\/[a-f0-9]{32}\.(webp|jpg|png)$/.test(a.cover)));
  if(!safe.length) return '';
  return `
    <div class="section-title desk-articles-title">${t('articlesTitle')}</div>
    <div class="desk-articles">${safe.map(a => `
      <a class="desk-article" href="${a.url}" target="_blank" rel="noopener">
        ${a.cover ? `<img src="${a.cover}" alt="" loading="lazy">` : ''}
        <span class="desk-article-title">${escapeHtml(a.title)}</span>
        ${a.summary ? `<span class="desk-article-sub">${escapeHtml(a.summary)}</span>` : ''}
      </a>`).join('')}
    </div>`;
}

/* Which desks show, in order (also used to jump to one: search, a group link). */
function deskKeys(){
  const keys = [];
  if(!state.guest && pref('profileAsDesk')) keys.push('profile');
  // Only enabled desks appear. Guests browse the calendar and occasions.
  if(pref('occasionsEnabled')) keys.push('occasionsDesktop');
  if(!state.guest && pref('planningDeskEnabled')) keys.push('planning');
  if(!state.guest && pref('habitsDeskEnabled')) keys.push('habitsDesktop');
  if(!state.guest && pref('financeDeskEnabled')) keys.push('financeDesktop');
  if(UNIVERSITY_DESK_AVAILABLE && !state.guest && pref('universityDeskEnabled') && typeof UniversityDesk !== 'undefined') keys.push('universityDesktop');
  if(pref('groupsEnabled') && groupsAvailable()) keys.push('groupsDesktop'); // needs our API and an account
  if(pref('periodDeskEnabled') && periodViews().length) keys.push('periodDesktop');
  return keys;
}

function renderHabitDesk(d, todayHabits){
  if(!todayHabits.length) return '';
  todayHabits = deskHabitItems(todayHabits,d);
  if(!todayHabits.length) return '';
  return `<section class="habit-desk">
    <div class="section-title">${t('habitsToday')} <span class="count">${dig(todayHabits.length)}</span></div>
    ${todayHabits.map(h => habitRow(h, d, 'home-habits')).join('')}
  </section>`;
}
const UNIVERSITY_DESK_AVAILABLE = false;

function renderDeskAddButton(type){
  const label = t('new' + type[0].toUpperCase() + type.slice(1));
  return `<div class="planning-actions"><button type="button" class="btn btn-primary planning-add-task" data-action="open-popup" data-type="${type}" aria-label="${escapeAttr(label)}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg></button></div>`;
}

function renderDesktops(d, data){
  const {tasks, habits, events} = data;
  const panes = deskKeys().map(key => {
    if(key==='profile') return {key,html:'<div class="profile-desk">'+renderProfilePage(true)+'</div>'};
    if(key === 'occasionsDesktop') return { key, html: renderDeskAddButton('event') + renderOccasionsPane(d, events) };
    if(key === 'planning'){
      const shownEvents = events.filter(e => eventVisibleIn(e, 'planning')
        && (typeof UniversityDesk === 'undefined' || UniversityDesk.visibleInPlanning('event', e.id)));
      const shownTasks = tasks.filter(task => typeof UniversityDesk === 'undefined'
        || UniversityDesk.visibleInPlanning('task', task.id));
      return { key, html:`
      ${window.innerWidth >= 960 ? renderHomeCalWidget() : ''}
      ${renderDeskAddButton('task')}
      ${!state.tasks?.length&&!shownTasks.length&&!shownEvents.length?`<p class="workspace-empty-hint">${t('firstTaskHint')}</p>`:''}
      ${renderItemSections(deskPlanningTasks(shownTasks,d), [], shownEvents, d, 'home-planning')}
    ` };
    }
    if(key === 'habitsDesktop') return { key, html: (pref('habitsShowReport') ? renderHabitSummary(d) : '') + renderDeskAddButton('habit') + renderHabitDesk(d, habits) };
    if(key === 'financeDesktop') return { key, html: FinanceDesk.renderDesk() };
    if(key === 'universityDesktop') return { key, html: UniversityDesk.renderDesk() };
    if(key === 'groupsDesktop') return { key, html: renderGroupsPane(d) };
    return { key, html: renderPeriodPage('') + renderArticleStrip('app_period') };
  });
  /* Every desktop switched off: on a phone the app becomes a full-screen
     month calendar (no workspace box under it); on desktop the calendar
     column already fills the left, so the box just says how to get one back. */
  if(!panes.length){
    state.activeDesktopIndex = 0;
    syncPeriodDeskOnCalendar(null);
    if(window.innerWidth < 960) return renderHomeCalWidget(true);
    return `<div class="desktop-box desktop-box-empty"><div class="empty-hint">${t('noDesktopsEnabled')}</div></div>`;
  }
  // Clamp in case the pane count just shrank (e.g. gender toggled off,
  // dropping the period pane) out from under whatever was active.
  state.activeDesktopIndex = Math.max(0, Math.min(state.activeDesktopIndex || 0, panes.length - 1));
  const activeKey = panes[state.activeDesktopIndex]?.key || 'workspace';
  syncPeriodDeskOnCalendar(activeKey);
  return `
    ${window.innerWidth < 960 ? renderHomeCalWidget() : ''}
    <div class="desktop-box ${activeKey==='periodDesktop'?'period-mode':''}">
      <div class="workspace-header"><div class="workspace-caption" id="desktop-box-title" aria-live="polite">${workspaceCaption(activeKey)}</div><nav class="desktop-dots" id="desktop-dots" aria-label="${t('workspace')}">${panes.map((p,i)=>p.key==='profile'?'':`<button type="button" class="desktop-dot ${i===state.activeDesktopIndex?'active':''}" data-action="goto-desktop" data-i="${i}" data-key="${p.key}" aria-current="${i===state.activeDesktopIndex?'page':'false'}" aria-label="${escapeAttr(t(p.key))}"><span aria-hidden="true"></span></button>`).join('')}</nav></div>
      <div class="desktop-wrap" id="desktop-wrap">
        <div class="desktop-track" id="desktop-track">
          ${panes.map(p => `<div class="desktop-pane ${p.key==='periodDesktop'?'period-pane':''}" data-desk="${p.key}">${p.key==='mainDashboardDesktop'?'':MainDashboard.sourceAction(p.key)}${p.html}</div>`).join('')}
        </div>
      </div>

    </div>
  `;
}
function workspaceCaption(key){
  return `<span>${t(key)}</span><button type="button" class="workspace-share" data-action="share-card" data-kind="${key==='occasionsDesktop'?'day':'desk'}" data-id="${escapeAttr(key)}" aria-label="${t('cardShare')}">${ICONS.shareOutlineIcon||ICONS.shareIcon}</button>`;
}

/* Profile uses the pager's transition, but has no calendar or desk-navigation dot.
   Preserve the fractional scroll position when the desktop calendar column changes width. */
function syncProfileDeskPresentation(key){
  const device=document.getElementById('device');if(!device)return;
  const profile=key==='profile'&&!state.guest&&pref('profileAsDesk');
  if(device.classList.contains('profile-desk-active')===profile)return;
  const wrap=document.getElementById('desktop-wrap'),width=wrap?.clientWidth||0;
  const progress=width?wrap.scrollLeft/width:0;
  device.classList.toggle('profile-desk-active',profile);
  const home=document.getElementById('page-home');if(home)home.scrollTop=0;
  if(wrap&&width&&wrap.clientWidth)wrap.scrollLeft=progress*wrap.clientWidth;
  requestAnimationFrame(()=>{if(typeof positionHomeCalGrid==='function')positionHomeCalGrid();});
}

/* Updates the box title + prev/next arrow disabled state to match pane
   `i`, without a full render() — used both for click navigation and for
   the live drag/swipe sync below, neither of which should pay for a
   full re-render just to keep this topbar in sync. */
function syncDesktopTopbar(i){
  const dots = document.getElementById('desktop-dots');
  if(!dots) return;
  const dotEls = Array.from(dots.children);
  const key = deskKeys()[i];
  syncProfileDeskPresentation(key);
  dotEls.forEach(dot=>{const active=Number(dot.dataset.i)===i;dot.classList.toggle('active',active);dot.setAttribute('aria-current',active?'page':'false');});
  const titleEl = document.getElementById('desktop-box-title');
  if(titleEl && key) titleEl.innerHTML = workspaceCaption(key);
  // The period desk has its own palette, frame included (period.css).
  dots.closest('.desktop-box')?.classList.toggle('period-mode', key === 'periodDesktop');
  syncPeriodDeskOnCalendar(key);
  const arrows = document.querySelectorAll('.desktop-nav-arrow');
  if(arrows[0]) arrows[0].classList.toggle('disabled', i <= 0);
  if(arrows[1]) arrows[1].classList.toggle('disabled', i >= deskKeys().length - 1);
}

let desktopNavigationFrame=0;
function goToDesktopIndex(i){
  cancelAnimationFrame(desktopNavigationFrame);
  state.activeDesktopIndex = Math.max(0,Math.min(deskKeys().length-1,i));
  i=state.activeDesktopIndex;
  syncDesktopTopbar(i);
  const wrap = document.getElementById('desktop-wrap');
  if(wrap){
    desktopPagerProgrammatic=true;
    const start=wrap.scrollLeft,end=i*wrap.clientWidth,at=performance.now();
    wrap.style.scrollSnapType='none';
    const finish=()=>{wrap.scrollLeft=end;wrap.style.scrollSnapType='';desktopPagerProgrammatic=false;};
    if(Math.abs(start-end)<1||matchMedia('(prefers-reduced-motion: reduce)').matches)finish();
    else {
      const step=now=>{
        if(!wrap.isConnected||state.activeDesktopIndex!==i){wrap.style.scrollSnapType='';desktopPagerProgrammatic=false;return;}
        const p=Math.min(1,(now-at)/360);
        wrap.scrollLeft=start+(end-start)*(1-Math.pow(1-p,3));
        if(p<1)desktopNavigationFrame=requestAnimationFrame(step);else finish();
      };
      desktopNavigationFrame=requestAnimationFrame(step);
    }
  }
  // Title, arrows and dots go straight to the target (the scroll listener
  // stays quiet until the animation settles).
  document.querySelectorAll('#desktop-dots button').forEach(el => el.classList.toggle('active', Number(el.dataset.i) === i));
  syncDesktopTopbar(i);
  tourWatch();
}

function attachDesktopPager(){
  const wrap = document.getElementById('desktop-wrap');
  const dots = document.getElementById('desktop-dots');
  if(!wrap || !dots) return;
  const dotEls = Array.from(dots.children), paneCount=deskKeys().length;
  syncProfileDeskPresentation(deskKeys()[state.activeDesktopIndex||0]);
  /* render() rebuilds this whole pager from scratch on every call (any
     action anywhere re-renders), which would otherwise reset a fresh
     #desktop-wrap's scrollLeft to 0 — snapping the user back to the
     first ("اصلی"/occasions) pane no matter which one they were
     actually on. Restore the persisted pane instantly (no animation;
     this isn't a user-initiated navigation) right after the fresh DOM
     is wired up. */
  wrap.scrollLeft = (state.activeDesktopIndex || 0) * wrap.clientWidth;
  // Restoring a freshly rendered pager is layout, not a user swipe. Ignore
  // its initial scroll/snap events until both layout frames have settled.
  let restoring=true;
  wrap.style.scrollSnapType='none';
  requestAnimationFrame(()=>requestAnimationFrame(()=>{
    if(!wrap.isConnected)return;
    wrap.scrollLeft=(state.activeDesktopIndex||0)*wrap.clientWidth;
    wrap.style.scrollSnapType='';
    setTimeout(()=>{restoring=false;},160);
  }));
  let raf = null, settleTimer = null;
  let shownIndex = state.activeDesktopIndex || 0;
  wrap.addEventListener('scroll', () => {
    if(!wrap.isConnected || !wrap.clientWidth || restoring)return;
    // Live dot/title sync during a finger swipe — purely visual, never
    // written to state here. Skipped while a programmatic jump (title
    // menu, arrows, dots) is animating: that already shows its target,
    // and following every in-between frame made the title flicker
    // through the panes it passed. abs(): scrollLeft is negative in RTL.
    if(!raf && !desktopPagerProgrammatic){
      raf = requestAnimationFrame(() => {
        raf = null;
        if(!wrap.isConnected || !wrap.clientWidth)return;
        const i = Math.max(0, Math.min(paneCount - 1, Math.round(Math.abs(wrap.scrollLeft) / wrap.clientWidth)));
        if(i === shownIndex) return; // only when it actually changes
        shownIndex = i;
        dotEls.forEach(el => el.classList.toggle('active', Number(el.dataset.i) === i));
        syncDesktopTopbar(i);
      });
    }
    /* Only COMMIT the active pane to state once scroll events have
       stopped arriving for a beat — not on every mid-animation frame.
       A smooth-scroll (from goto-desktop/the wheel switcher) fires a
       stream of scroll events while in flight; committing a mid-flight
       frame's rounded position is a real race: if an unrelated render()
       happens to land in that exact window, it rebuilds the pager and
       instantly jumps to whatever (wrong, transient) index was last
       committed, undoing the navigation the user just made. */
    clearTimeout(settleTimer);
    settleTimer = setTimeout(() => {
      if(!wrap.isConnected || !wrap.clientWidth)return;
      if(desktopPagerProgrammatic){ desktopPagerProgrammatic = false; shownIndex = state.activeDesktopIndex; return; }
      state.activeDesktopIndex = Math.round(Math.abs(wrap.scrollLeft) / wrap.clientWidth);
      tourWatch();
    }, 120);
  }, {passive:true});
  /* Only a genuinely horizontal wheel/trackpad gesture switches
     میزکار desktops — vertical scroll must always reach each pane's own
     content underneath (.desktop-pane's overflow-y:auto) so a long
     pane (e.g. period's wheel+tips) can actually be scrolled
     with a plain mouse wheel. An earlier version also treated a *plain*
     vertical wheel as "switch panes" (reasoning that some mice have no
     horizontal wheel at all), but that unconditionally called
     preventDefault() on every vertical scroll over the pager — which
     silently broke scrolling a tall pane's content entirely. Removed;
     a mouse without horizontal scroll support just can't wheel-switch
     panes here (the dots and swipe/drag still work). */
  /* A single physical trackpad swipe fires a whole burst of wheel events
     (a ramp-up then an inertial decelerating tail), not one atomic
     event — reacting to the first event in that burst and then only
     locking out new ones for a fixed 350ms let a slow/long swipe's
     later tail events slip past the lockout and trigger a *second*
     step change, so one swipe could jump two panes instead of one.
     Instead, treat the whole burst as a single gesture: accumulate
     deltaX and only act once, after wheel events stop arriving for a
     beat (gestureIdleTimer) — exactly one step per physical swipe,
     regardless of how long its tail runs. */
  let gestureDeltaX = 0, gestureIdleTimer = null, navigating = false;
  wrap.addEventListener('wheel', e => {
    if(e.target.closest('.dashboard-editing')) return;
    if(Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return; // vertical (or ambiguous): let it scroll the pane's content natively
    e.preventDefault();
    if(navigating||e.target.closest('[data-live-market]')) return;
    gestureDeltaX += e.deltaX;
    clearTimeout(gestureIdleTimer);
    gestureIdleTimer = setTimeout(() => {
      const dir = gestureDeltaX > 0 ? 1 : -1;
      gestureDeltaX = 0;
      const i = Math.max(0, Math.min(paneCount - 1, Math.round(wrap.scrollLeft / wrap.clientWidth) + dir));
      if(i === state.activeDesktopIndex){ return; }
      navigating = true;
      goToDesktopIndex(i);
      setTimeout(() => { navigating = false; }, 350);
    }, 60);
  }, { passive:false });
}

/* Expand/collapse the merged calendar widget — reversed from the old
   behavior by request: scrolling DOWN into the agenda never expands it
   anymore (it collapses back to the week strip instead). The month view
   only opens via a "pull" gesture at the very top of the page: mouse
   wheel scrolled up, or a touch/pointer drag downward, while already at
   scrollTop 0. Only a downward pull at the top is intercepted; normal scrolling
   (wheel and touch) stays native while content can still scroll. */
function initHomeScrollExpand(){
  const el = document.getElementById('page-home');
  const pullSurface = document.getElementById('device');
  let pullDragging = false;
  /* The page itself no longer scrolls on phones — the workspace panes
     do. "Scrolled away from the top" therefore means the pane under the
     pointer (or the page, on layouts where it still scrolls). Scroll
     events don't bubble, hence the capture listener for the panes. */
  const paneOf = target => target && target.closest ? target.closest('.desktop-pane') : null;
  const scrolledFrom = target => (paneOf(target)?.scrollTop || 0) + el.scrollTop;
  el.addEventListener('scroll', (e) => {
    if(pullDragging || e.target?.dataset?.desk === 'profile') return;
    const t = e.target;
    if(t !== el && !(t.classList && t.classList.contains('desktop-pane'))) return; // the horizontal pager, tips, etc.
    if(t.scrollTop > 4 && state.calDensity !== 'compact'){
      setCalDensity('compact');
    }
  }, { passive: true, capture: true });

  pullSurface.addEventListener('wheel', (e) => {
    if(!e.target.closest('#page-home, .app-banner') || e.target.closest('.home-cal-widget, .profile-desk')) return;
    // Horizontal scroll here no longer changes the day at all (removed
    // per explicit request — it was firing on any left/right scroll
    // over the page, which read as a bug, not a gesture).
    if(Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
    if(scrolledFrom(e.target) <= 1 && !state.monthDropdownOpen && !state.yearDropdownOpen && !state.daySheetOpen){
      const dy = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? innerHeight : 1);
      if(feedHomeCalendarWheel(dy) && e.cancelable) e.preventDefault();
    }
  }, { passive: false });

  // Native touch scrolling cancels pointermove. Touch events continue
  // reaching us when the pane arrives at its upper scroll boundary.
  let pullStartY = null, pullStartX = null;
  let pullMetrics = null, pullRows = 1, pullStartRows = 1;
  pullSurface.addEventListener('touchstart', e => {
    if(e.touches.length !== 1 || !e.target.closest('#page-home, .app-banner') || e.target.closest('input, textarea, select, .home-cal-widget, .profile-desk, .dashboard-editing')){
      pullStartY = null; return;
    }
    pullStartY = e.touches[0].clientY;
    pullStartX = e.touches[0].clientX;
    pullMetrics = null;
  }, { passive:true });
  pullSurface.addEventListener('touchmove', e => {
    if(pullStartY === null || e.touches.length !== 1) return;
    const touch = e.touches[0];
    const dy = touch.clientY - pullStartY;
    if(Math.abs(touch.clientX - pullStartX) > Math.abs(dy)) return;
    if(!pullDragging && scrolledFrom(e.target) > 1){
      pullStartY = touch.clientY; pullStartX = touch.clientX; return;
    }
    if(!pullDragging && ((dy < 0 && state.calDensity === 'compact') || (dy > 0 && state.calDensity === 'full'))) return;
    if(Math.abs(dy) < 3 || document.querySelector('.home-cal-full')) return;
    if(e.cancelable) e.preventDefault();
    if(!pullMetrics){
      pullMetrics = homeCalMetrics();
      if(!pullMetrics) return;
      pullStartRows = state.calDensity === 'compact' ? 1 : state.calDensity === 'mid' ? 2 : pullMetrics.total;
      pullMetrics.clip.style.transition = 'none';
      pullMetrics.grid.style.transition = 'none';
      pullDragging = true;
    }
    pullRows = Math.max(1, Math.min(pullMetrics.total, pullStartRows + dy * .7 / (pullMetrics.rowH + pullMetrics.rowGap)));
    drawHomeCalAt(pullMetrics, pullRows);
  }, { passive:false });
  const endPull = cancelled => {
    if(pullDragging && pullMetrics){
      pullMetrics.clip.style.transition = '';
      pullMetrics.grid.style.transition = '';
      const stops = [['compact', 1], ['mid', 2], ['full', pullMetrics.total]];
      const rows = cancelled ? pullStartRows : pullRows;
      const closest = stops.reduce((best, stop) => Math.abs(stop[1] - rows) < Math.abs(best[1] - rows) ? stop : best);
      setCalDensity(closest[0]);
    }
    pullDragging = false; pullMetrics = null; pullStartY = null; pullStartX = null;
  };
  pullSurface.addEventListener('touchend', () => endPull(false), { passive:true });
  pullSurface.addEventListener('touchcancel', () => endPull(true), { passive:true });

  let mouseStartY = null, mouseStartX = 0, mouseMetrics = null, mouseStartRows = 1, mouseRows = 1, mouseFrame = 0;
  const endMousePull = cancelled => {
    if(mouseFrame) cancelAnimationFrame(mouseFrame);
    mouseFrame = 0;
    if(mouseMetrics){
      mouseMetrics.clip.style.transition = ''; mouseMetrics.grid.style.transition = '';
      const rows = cancelled ? mouseStartRows : mouseRows;
      const stops = [['compact',1],['mid',2],['full',mouseMetrics.total]];
      const closest = stops.reduce((best,stop)=>Math.abs(stop[1]-rows)<Math.abs(best[1]-rows)?stop:best);
      setCalDensity(closest[0]);
    }
    mouseStartY = null; mouseMetrics = null; pullDragging = false;
  };
  pullSurface.addEventListener('pointerdown', e => {
    if(window.innerWidth >= 960 || e.pointerType !== 'mouse' || e.button !== 0 || !e.target.closest('#page-home, .app-banner') || e.target.closest('button, a, input, textarea, select, .home-cal-widget, .profile-desk') || scrolledFrom(e.target) > 1 || state.monthDropdownOpen || state.yearDropdownOpen || state.daySheetOpen) return;
    mouseStartY = e.clientY; mouseStartX = e.clientX;
  }, {passive:true});
  pullSurface.addEventListener('pointermove', e => {
    if(e.pointerType !== 'mouse' || mouseStartY === null) return;
    const dy = e.clientY - mouseStartY;
    if(Math.abs(e.clientX-mouseStartX) > Math.abs(dy) || Math.abs(dy)<8) return;
    if(!mouseMetrics){
      mouseMetrics = homeCalMetrics();
      if(!mouseMetrics) return;
      mouseStartRows = state.calDensity === 'compact' ? 1 : state.calDensity === 'mid' ? 2 : mouseMetrics.total;
      mouseMetrics.clip.style.transition = 'none'; mouseMetrics.grid.style.transition = 'none';
      pullDragging = true;
      try{pullSurface.setPointerCapture(e.pointerId);}catch(err){}
    }
    mouseRows = Math.max(1,Math.min(mouseMetrics.total,mouseStartRows + dy * .7 / (mouseMetrics.rowH + mouseMetrics.rowGap)));
    if(!mouseFrame) mouseFrame=requestAnimationFrame(()=>{mouseFrame=0;if(mouseMetrics) drawHomeCalAt(mouseMetrics,mouseRows);});
  }, {passive:true});
  pullSurface.addEventListener('pointerup', e => {if(e.pointerType==='mouse') endMousePull(false);}, {passive:true});
  pullSurface.addEventListener('pointercancel', e => {if(e.pointerType==='mouse') endMousePull(true);}, {passive:true});
}

/* Set true by any code that programmatically drives #desktop-wrap's
   scroll (goto-desktop, the wheel switcher) right before calling
   scrollTo — attachDesktopPager()'s own scroll listener checks it so
   it never "corrects" state.activeDesktopIndex from a mid-animation
   scrollLeft reading back to the pane the user just navigated away
   from. The index is already known synchronously at the moment of a
   programmatic navigation; the scroll listener only needs to infer it
   for organic touch-swipe/drag, which never sets this flag. */
let desktopPagerProgrammatic = false;
