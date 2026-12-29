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
  const showEvents = pref('occasionsShowEvents');
  const dayEvents = showEvents ? (events || []).filter(e => !e.friendActivity && eventVisibleIn(e, 'occasions')) : [];
  const sharedEvents = showEvents ? sharedWorkspaceItems('event', d, events).filter(e => eventVisibleIn(e, 'occasions')) : [];
  const eventsHtml = dayEvents.length ? `
    <div class="section-title">${t('events')} <span class="count">${dig(dayEvents.length)}</span></div>
    <div class="events-scroll">${sortEvents(dayEvents).map(e=>eventCard(e)).join('')}</div>
  ` : '';
  const share = '';
  if(!occasionsHtml && !eventsHtml && !sharedEvents.length) return `<div class="empty-hint occasion-empty">${t('noOccasionsToday')}</div>` + renderOccasionCountdowns() + prayerBlockHtml(d) + share;
  return occasionsHtml + eventsHtml + sharedWorkspaceEvents('sharedOccasionEvents', sharedEvents) + renderOccasionCountdowns() + prayerBlockHtml(d) + share;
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
  if(pref('periodDeskEnabled') && periodViews().length) keys.push('periodDesktop');
  return keys;
}

function renderHabitDesk(d, todayHabits){
  if(!todayHabits.length && !workspaceCategories('habit').length) return '';
  return `<section class="habit-desk">${workspaceCategorySections('habit',deskHabitItems(todayHabits,d),d,'home-habits')}</section>`;
}
function sharedWorkspaceItems(kind, day, entries = []){
  if(state.guest || typeof FriendActivity === 'undefined') return [];
  const friends = entries.filter(row => row.friendActivity && !FriendActivity.hidden('friend', row.friendId));
  const occurs = kind === 'habit' ? habitOccursOnDate : occursOnDate;
  const groups = (state[kind + 's'] || []).filter(row => row.groupId && groupById(row.groupId)
    && !isItemPendingDeletion(kind, row.id) && !FriendActivity.hidden('group', row.groupId) && !FriendActivity.itemHidden(row) && occurs(row, day));
  return friends.concat(groups);
}
function sharedWorkspaceSection(key, rows, card){
  if(!rows.length) return '';
  const open = !state.sectionCollapsed[key];
  return `<section class="shared-workspace-section"><div class="section-title">${t(key === 'sharedOccasionEvents' ? 'sharedEvents' : key)} <span class="count">${dig(rows.length)}</span>
    <button type="button" class="section-toggle ${open?'open':''}" data-action="toggle-section" data-section="${key}" aria-expanded="${open}" aria-label="${escapeAttr(t(key === 'sharedOccasionEvents' ? 'sharedEvents' : key))}">${ICONS.chevronDown}</button></div>
    ${open ? `<div class="shared-workspace-items">${rows.map(card).join('')}</div>` : ''}</section>`;
}
function sharedWorkspaceEvents(key, rows){
  return rows.length ? sharedWorkspaceSection(key, sortEvents(rows), eventCard) : '';
}
const UNIVERSITY_DESK_AVAILABLE = false;

function renderDeskAddButton(type){
  const label = t('new' + type[0].toUpperCase() + type.slice(1));
  return `<div class="planning-actions"><button type="button" class="btn btn-primary planning-add-task" data-action="open-popup" data-type="${type}" aria-label="${escapeAttr(label)}">${ICONS.add}</button></div>`;
}

function workspaceCategories(kind){
  const saved = state.settings?.prefs?.[kind+'Categories'];
  return [...new Set([...(Array.isArray(saved)?saved:[]),
    ...(state[kind==='task'?'tasks':'habits'] || []).filter(item=>!item.groupId && item.category).map(item=>item.category)])];
}

function orderedWorkspaceItems(rows){
  return rows.slice().sort((a,b)=>(a.sortOrder ?? Number.MAX_SAFE_INTEGER)-(b.sortOrder ?? Number.MAX_SAFE_INTEGER));
}

async function removeWorkspaceCategory(kind,category){
  if(!['task','habit'].includes(kind)||!category||!workspaceCategories(kind).includes(category))return;
  const owner=state.profile.userId;
  const choice=await appConfirm(t('workspaceDeleteCategoryConfirm').replace('{name}',category),
    t('workspaceDeleteCategoryWithItems'),true,t('workspaceDeleteCategoryKeepItems'));
  if(!choice||state.guest||state.profile.userId!==owner||!workspaceCategories(kind).includes(category))return;
  const rows=state[kind==='task'?'tasks':'habits'].filter(item=>!item.groupId&&!item.friendActivity&&item.category===category);
  if(choice==='alternate'){
    rows.forEach(item=>{item.category='';delete item.sortOrder;});
    cloudSync(async()=>{
      for(const item of rows)await (kind==='task'?Cloud.saveTask(item):Cloud.saveHabit(item));
    });
  }else{
    rows.forEach(item=>{
      const key=kind+':'+item.id;
      const pending=pendingItemDeletes.get(key);
      if(pending){clearTimeout(pending.timer);pendingItemDeletes.delete(key);}
      deleteItem(kind,item.id);
    });
    paintItemUndo();
  }
  const key=kind+'Categories';
  setPref(key,(state.settings.prefs?.[key]||[]).filter(name=>name!==category));
  delete state.sectionCollapsed[kind+':'+category];
  clearSelection();
  syncAndroidSchedule(false);
  syncPushSchedule(false);
  render();
}

function workspaceCategorySections(kind, rows, day, scope){
  const categories = workspaceCategories(kind);
  const key = dateKey(day);
  const row = item => kind==='task' ? taskRow(item,key,scope) : habitRow(item,day,scope);
  return ['',...categories].map(category => {
    const items = orderedWorkspaceItems(rows.filter(item=>(item.category || '')===category));
    if(!items.length && !category && !categories.length) return '';
    const section = kind+':'+category;
    const title = category || t(kind==='task'?'tasks':'habitsToday');
    const collapsed = !!state.sectionCollapsed?.[section];
    return `<section class="workspace-category" data-workspace-drop="${kind}" data-workspace-category="${escapeAttr(category)}">
      <div class="section-title">${escapeHtml(title)} <span class="count">${dig(items.length)}</span>
      ${category?`<button type="button" class="workspace-category-remove" data-action="workspace-delete-category" aria-label="${escapeAttr(t('workspaceDeleteCategory')+' '+category)}">${ICONS.trash}</button>`:''}
      <button type="button" class="section-toggle ${collapsed?'':'open'}" data-action="toggle-section" data-section="${escapeAttr(section)}" aria-expanded="${!collapsed}" aria-label="${escapeAttr(title)}">${ICONS.chevronDown}</button></div>
      ${collapsed?'':items.map(row).join('')}</section>`;
  }).join('');
}

const WORKSPACE_RANGE_PAGE_SIZE = 14;
function workspaceRangeContents(d,data,renderDay){
  if(!state.workspaceRange) return renderDay(d,data,false);
  const {start,end} = state.workspaceRange;
  const first = parseDateKey(start);
  const pages = Math.ceil((daysBetween(first,parseDateKey(end))+1)/WORKSPACE_RANGE_PAGE_SIZE);
  const page = state.workspaceRangePage;
  const sections = [];
  for(let i=0;i<WORKSPACE_RANGE_PAGE_SIZE;i++){
    const day = addDays(first,page*WORKSPACE_RANGE_PAGE_SIZE+i);
    if(dateKey(day)>end) break;
    sections.push(`<section class="workspace-range-day" data-workspace-day="${dateKey(day)}"><h3 class="section-title">${escapeHtml(dayLabel(day))}</h3>
      ${renderDay(day,itemsForDate(day),true)||`<p class="empty-hint">${escapeHtml(t('nothingPlanned'))}</p>`}</section>`);
  }
  const controls = pages>1?`<nav class="workspace-range-pages" aria-label="${escapeAttr(t('workspaceDateRange'))}"><button type="button" class="btn btn-outline btn-small" data-action="workspace-range-page" data-step="-1" ${page===0?'disabled':''}>${t('prev')}</button><span>${dig(page+1)} / ${dig(pages)}</span><button type="button" class="btn btn-outline btn-small" data-action="workspace-range-page" data-step="1" ${page>=pages-1?'disabled':''}>${t('next')}</button></nav>`:'';
  return controls+sections.join('');
}

function renderPlanningDay(d,{tasks,events},inRange){
  const personal = tasks.filter(task=>!task.friendActivity && (typeof UniversityDesk==='undefined' || UniversityDesk.visibleInPlanning('task',task.id)));
  const shownEvents = events.filter(event=>!event.friendActivity && eventVisibleIn(event,'planning') && (typeof UniversityDesk==='undefined' || UniversityDesk.visibleInPlanning('event',event.id)));
  const sharedTasks = sharedWorkspaceItems('task',d,tasks);
  const sharedEvents = sharedWorkspaceItems('event',d,events).filter(event=>eventVisibleIn(event,'planning'));
  const visible = deskPlanningTasks(personal,d);
  const timed = visible.filter(task=>!task.category&&!task.sortOrder&&task.startTime);
  const timedIds = new Set(timed.map(task=>task.id));
  return `${!inRange&&!state.tasks?.length&&!visible.length&&!shownEvents.length&&!sharedTasks.length&&!sharedEvents.length?`<p class="workspace-empty-hint">${t('firstTaskHint')}</p>`:''}
    <div data-workspace-drop="task" data-workspace-category="">${renderItemSections(timed,[],shownEvents,d,'home-planning')}</div>
    ${workspaceCategorySections('task',visible.filter(task=>!timedIds.has(task.id)),d,'home-planning')}
    ${sharedWorkspaceSection('sharedTasks',sharedTasks,task=>taskRow(task,dateKey(d),'shared-planning'))}
    ${sharedWorkspaceEvents('sharedEvents',sharedEvents)}`.trim();
}

function renderDesktops(d, data){
  const panes = deskKeys().map(key => {
    if(key==='profile') return {key,html:'<div class="profile-desk">'+renderProfilePage(true)+'</div>'};
    if(key === 'occasionsDesktop') return { key, html: renderDeskAddButton('event') + workspaceRangeContents(d,data,(day,items)=>renderOccasionsPane(day,items.events)) };
    if(key === 'planning'){
      return { key, html:`
      ${window.innerWidth >= 960 ? renderHomeCalWidget() : ''}
      ${renderDeskAddButton('task')}
      ${workspaceRangeContents(d,data,renderPlanningDay)}
    ` };
    }
    if(key === 'habitsDesktop') return { key, html: (!state.workspaceRange && pref('habitsShowReport') ? renderHabitSummary(d) : '')
      + renderDeskAddButton('habit')
      + workspaceRangeContents(d,data,(day,{habits})=>renderHabitDesk(day,habits.filter(h=>!h.friendActivity))
        + sharedWorkspaceSection('sharedHabits',sharedWorkspaceItems('habit',day,habits),h=>habitRow(h,day,'shared-habits'))) };
    if(key === 'financeDesktop') return { key, html: FinanceDesk.renderDesk() };
    if(key === 'universityDesktop') return { key, html: UniversityDesk.renderDesk() };
    return { key, html: renderPeriodPage('') + renderArticleStrip('app_period') };
  });
  /* Every desktop switched off: on a phone the app becomes a full-screen
     month calendar (no workspace box under it); on desktop the calendar
     column already fills the left, so the box just says how to get one back. */
  if(!panes.length){
    state.activeDesktopIndex = 0;
    const device = document.getElementById('device');
    device?.style.removeProperty('--workspace-chrome');
    device?.classList.remove('profile-desk-active','workspace-chrome-moving');
    if(window.innerWidth < 960) return renderHomeCalWidget(true);
    return `<div class="desktop-box desktop-box-empty"><div class="empty-hint">${t('noDesktopsEnabled')}</div></div>`;
  }
  // Clamp in case the pane count just shrank (e.g. gender toggled off,
  // dropping the period pane) out from under whatever was active.
  state.activeDesktopIndex = Math.max(0, Math.min(state.activeDesktopIndex || 0, panes.length - 1));
  const activeKey = panes[state.activeDesktopIndex]?.key || 'workspace';
  const captionKey = (activeKey==='profile' ? panes[1]?.key : activeKey) || '';
  return `
    ${window.innerWidth < 960 ? renderHomeCalWidget() : ''}
    <div class="desktop-box ${activeKey==='periodDesktop'?'period-mode':''}">
      <div class="workspace-header"><div class="workspace-caption" id="desktop-box-title" data-caption-desk="${captionKey}" aria-live="polite">${workspaceCaption(captionKey)}</div><nav class="desktop-dots" id="desktop-dots" aria-label="${t('workspace')}">${panes.map((p,i)=>`<button type="button" class="desktop-dot ${p.key==='profile'?'desktop-dot-home':''} ${i===state.activeDesktopIndex?'active':''}" data-action="goto-desktop" data-i="${i}" data-key="${p.key}" aria-current="${i===state.activeDesktopIndex?'page':'false'}" aria-label="${escapeAttr(t(p.key==='profile'?'mainDashboardDesktop':p.key))}">${p.key==='profile'?ICONS.homeIcon:'<span aria-hidden="true"></span>'}</button>`).join('')}</nav></div>
      <div class="desktop-wrap" id="desktop-wrap">
        <div class="desktop-track" id="desktop-track">
          ${panes.map(p => `<div class="desktop-pane ${p.key==='periodDesktop'?'period-pane':''}" data-desk="${p.key}">${p.key==='mainDashboardDesktop'?'':MainDashboard.sourceAction(p.key)}${p.html}</div>`).join('')}
        </div>
      </div>

    </div>
  `;
}
function workspaceCaption(key){
  if(!key) return '';
  return `<span>${t(key)}</span><button type="button" class="workspace-share" data-action="share-card" data-kind="${key==='occasionsDesktop'?'day':'desk'}" data-id="${escapeAttr(key)}" aria-label="${t('cardShare')}">${ICONS.shareOutlineIcon||ICONS.shareIcon}</button>`;
}

/* Calendar and desk controls follow the boundary between Profile and the
   first regular desk. Other desks share the calendar at full size. */
function paintWorkspaceChrome(wrap, position){
  const device = document.getElementById('device');
  const profileFirst = wrap.querySelector('.desktop-pane')?.dataset.desk === 'profile';
  const progress = profileFirst ? Math.min(1, Math.max(0, position)) : 1;
  device.style.setProperty('--workspace-chrome',progress);
  const hidden = window.innerWidth < 960 ? progress <= .45 : progress === 0;
  device.classList.toggle('profile-desk-active',hidden);
  if(window.innerWidth < 960 && progress===0 && !calendarRangeDragActive() && state.calDensity!=='compact') setCalDensity('compact',{animate:false});
  device.classList.toggle('workspace-chrome-moving',progress>0 && progress<1);
  [document.querySelector('#page-home > .home-cal-widget'),document.getElementById('page-calendar'),
    wrap.previousElementSibling].forEach(el => { if(el) el.inert = hidden; });
}

function positionDesktop(wrap, position, direction){
  paintWorkspaceChrome(wrap,position);
  wrap.scrollLeft = position * wrap.clientWidth * direction;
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
  dotEls.forEach(dot=>{const active=Number(dot.dataset.i)===i;dot.classList.toggle('active',active);dot.setAttribute('aria-current',active?'page':'false');});
  const titleEl = document.getElementById('desktop-box-title');
  const captionKey = (key==='profile' ? deskKeys()[1] : key) || '';
  if(titleEl && titleEl.dataset.captionDesk !== captionKey){
    titleEl.dataset.captionDesk = captionKey;
    titleEl.innerHTML = workspaceCaption(captionKey);
  }
  syncWorkspaceHeaderScroll(document.getElementById('desktop-wrap'),i);
  // The period desk has its own palette, frame included (period.css).
  dots.closest('.desktop-box')?.classList.toggle('period-mode', key === 'periodDesktop');
  syncCalendarDesk(key);
  const arrows = document.querySelectorAll('.desktop-nav-arrow');
  if(arrows[0]) arrows[0].classList.toggle('disabled', i <= 0);
  if(arrows[1]) arrows[1].classList.toggle('disabled', i >= deskKeys().length - 1);
}

let desktopNavigationFrame = 0;
let desktopPagerProgrammatic = false;
let workspaceCalendarObserver;

function workspacePaneAt(wrap,index){
  return wrap?.querySelector('.desktop-track')?.children[index];
}

function syncWorkspaceHeaderScroll(wrap,index){
  if(window.innerWidth>=960 || !wrap) return;
  const pane = workspacePaneAt(wrap,index);
  const top = pane && pane.dataset.desk!=='profile' ? pane.scrollTop : 0;
  wrap.parentElement.style.setProperty('--workspace-pane-scroll',top+'px');
}

function desktopScrollDirection(wrap){
  return getComputedStyle(wrap).direction === 'rtl' ? -1 : 1;
}

function goToDesktopIndex(i){
  cancelAnimationFrame(desktopNavigationFrame);
  desktopPagerProgrammatic = false;
  const keys = deskKeys();
  i = Math.max(0, Math.min(keys.length - 1, i));
  if(i!==state.activeDesktopIndex) trackEvent('workspace_switch');
  state.activeDesktopIndex = i;
  syncDesktopTopbar(i);
  const wrap = document.getElementById('desktop-wrap');
  if(!wrap?.clientWidth) return;

  const direction = desktopScrollDirection(wrap);
  const start = wrap.scrollLeft * direction / wrap.clientWidth;
  const finish = () => {
    positionDesktop(wrap,i,direction);
    wrap.style.scrollSnapType = '';
    desktopPagerProgrammatic = false;
    desktopNavigationFrame = 0;
    tourWatch();
  };
  if(Math.abs(start - i) < .002 || matchMedia('(prefers-reduced-motion: reduce)').matches){
    finish();
    return;
  }

  desktopPagerProgrammatic = true;
  wrap.style.scrollSnapType = 'none';
  const started = performance.now();
  const duration = Math.min(650, 330 + 200 * Math.abs(i - start));
  function advance(now){
    if(!wrap.isConnected) return;
    const progress = Math.min(1, (now - started) / duration);
    const eased = 0.5 - Math.cos(Math.PI * progress) / 2;
    positionDesktop(wrap,start + (i - start) * eased,direction);
    if(progress < 1) desktopNavigationFrame = requestAnimationFrame(advance);
    else finish();
  }
  desktopNavigationFrame = requestAnimationFrame(advance);
}

/* Leave gestures inside horizontally scrolling shelves and checklist
   action rows with those controls. The rest of the pane follows the finger. */
function desktopSwipeStartsInControl(target, wrap){
  if(target.closest('input, textarea, select, .swipe-wrap, .dashboard-editing, .live-market, .workspace-range-drag')) return true;
  for(let el = target; el && el !== wrap; el = el.parentElement){
    if(el.scrollWidth > el.clientWidth + 1 && /^(auto|scroll)$/.test(getComputedStyle(el).overflowX)) return true;
  }
  return false;
}

function attachDesktopPager(){
  workspaceCalendarObserver?.disconnect();
  const wrap = document.getElementById('desktop-wrap');
  if(!wrap || !document.getElementById('desktop-dots')) return;
  cancelAnimationFrame(desktopNavigationFrame);
  desktopPagerProgrammatic = false;
  const paneCount = deskKeys().length;
  const direction = desktopScrollDirection(wrap);
  const visibleIndex = () => Math.max(0, Math.min(paneCount - 1, Math.round(wrap.scrollLeft * direction / wrap.clientWidth)));
  let shownIndex = state.activeDesktopIndex || 0;
  const home = wrap.closest('#page-home');
  const calendar = home?.querySelector(':scope > .home-cal-widget');
  if(calendar){
    const labels = calendar.querySelector('.home-cal-labels');
    const measure = () => {
      if(!calendar.isConnected)return;
      const css = getComputedStyle(calendar);
      const tail = parseFloat(css.marginBlockEnd);
      const full = calendar.offsetHeight + parseFloat(css.marginBlockStart) + tail;
      const height=full+'px', width=(labels?.offsetWidth||0)+'px';
      if(home.style.getPropertyValue('--workspace-calendar-height')!==height)home.style.setProperty('--workspace-calendar-height',height);
      if(home.style.getPropertyValue('--workspace-calendar-tail')!==tail+'px')home.style.setProperty('--workspace-calendar-tail',tail+'px');
      if(calendar.style.getPropertyValue('--cal-title-width')!==width)calendar.style.setProperty('--cal-title-width',width);
    };
    measure();
    if(typeof ResizeObserver === 'function'){
      let measureFrame=0;
      workspaceCalendarObserver = new ResizeObserver(() => {
        if(measureFrame)return;
        measureFrame=requestAnimationFrame(()=>{measureFrame=0;measure();});
      });
      workspaceCalendarObserver.observe(calendar);
      if(labels)workspaceCalendarObserver.observe(labels);
    }
  }
  positionDesktop(wrap,shownIndex,direction);
  syncWorkspaceHeaderScroll(wrap,shownIndex);
  wrap.addEventListener('scroll',e=>{
    if(window.innerWidth>=960 || !e.target.classList?.contains('desktop-pane')) return;
    const index = visibleIndex();
    if(e.target===workspacePaneAt(wrap,index))syncWorkspaceHeaderScroll(wrap,index);
  },{passive:true,capture:true});
  wrap.previousElementSibling?.addEventListener('focusin',e=>{
    if(window.innerWidth>=960 || !e.target.matches(':focus-visible'))return;
    const pane = workspacePaneAt(wrap,visibleIndex());
    if(pane && pane.dataset.desk!=='profile')pane.scrollTop=0;
  });

  let settleTimer;
  wrap.addEventListener('scroll', () => {
    if(desktopPagerProgrammatic || !wrap.clientWidth) return;
    const i = visibleIndex();
    if(i !== shownIndex){
      shownIndex = i;
      syncDesktopTopbar(i);
    }
    clearTimeout(settleTimer);
    settleTimer = setTimeout(() => {
      if(!wrap.isConnected || desktopPagerProgrammatic || !wrap.clientWidth) return;
      const i = visibleIndex();
      if(i!==state.activeDesktopIndex) trackEvent('workspace_switch');
      state.activeDesktopIndex = i;
      positionDesktop(wrap,i,direction);
      tourWatch();
    }, 140);
  }, {passive:true});

  let swipe = null;
  wrap.addEventListener('touchstart', e => {
    if(e.touches.length !== 1){ finishSwipe(true); return; }
    if(paneCount < 2 || desktopSwipeStartsInControl(e.target, wrap)) return;
    const touch = e.touches[0];
    swipe = {x:touch.clientX, y:touch.clientY, dx:0, active:false};
  }, {passive:true});
  wrap.addEventListener('touchmove', e => {
    if(calendarRangeDragActive()){finishSwipe(true);return;}
    if(!swipe || e.touches.length !== 1) return;
    const {clientX, clientY} = e.touches[0];
    const dx = clientX - swipe.x, dy = clientY - swipe.y;
    if(!swipe.active){
      if(Math.max(Math.abs(dx), Math.abs(dy)) < 7) return;
      if(Math.abs(dx) <= Math.abs(dy) || !e.cancelable){ swipe = null; return; }
      cancelAnimationFrame(desktopNavigationFrame);
      desktopPagerProgrammatic = true;
      swipe.active = true;
      swipe.index = visibleIndex();
      swipe.position = wrap.scrollLeft * direction / wrap.clientWidth;
      swipe.width = wrap.clientWidth;
      shownIndex = swipe.index;
      syncDesktopTopbar(shownIndex);
      wrap.style.scrollSnapType = 'none';
    }
    if(e.cancelable) e.preventDefault();
    e.stopPropagation();
    swipe.dx = dx;
    const position = Math.min(paneCount - 1,Math.max(0,swipe.position - dx * direction / swipe.width));
    positionDesktop(wrap,position,direction);
    const i = visibleIndex();
    if(i !== shownIndex){ shownIndex = i; syncDesktopTopbar(i); }
  }, {passive:false});
  function finishSwipe(cancelled){
    if(!swipe) return;
    const {active, index, dx} = swipe;
    swipe = null;
    if(!active) return;
    const advance = !cancelled && Math.abs(dx) > Math.min(52, wrap.clientWidth / 5);
    goToDesktopIndex(index + (advance ? -Math.sign(dx) * direction : 0));
    shownIndex = state.activeDesktopIndex;
  }
  wrap.addEventListener('touchend', e => { if(!e.touches.length) finishSwipe(false); }, {passive:true});
  wrap.addEventListener('touchcancel', () => finishSwipe(true), {passive:true});

  // Treat a trackpad's horizontal inertia as one navigation gesture.
  let wheelDistance = 0, wheelTimer;
  wrap.addEventListener('wheel', e => {
    if(Math.abs(e.deltaX) <= Math.abs(e.deltaY) || desktopSwipeStartsInControl(e.target, wrap)) return;
    e.preventDefault();
    wheelDistance += e.deltaX * direction;
    clearTimeout(wheelTimer);
    wheelTimer = setTimeout(() => {
      const step = Math.sign(wheelDistance);
      wheelDistance = 0;
      if(wrap.isConnected && step) goToDesktopIndex(state.activeDesktopIndex + step);
    }, 70);
  }, {passive:false});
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
  const canResizeCalendar = () => window.innerWidth < 960 && !state.deskFull && !calendarRangeDragActive() &&
    !pullSurface.classList.contains('profile-desk-active') && !state.monthDropdownOpen &&
    !state.yearDropdownOpen && !state.daySheetOpen && !el.querySelector('.home-cal-full');
  el.addEventListener('scroll', (e) => {
    if(e.target===el && window.innerWidth<960)el.style.setProperty('--workspace-page-scroll',el.scrollTop+'px');
    if(pullDragging || calendarRangeDragActive() || e.target?.dataset?.desk === 'profile') return;
    const t = e.target;
    if(t !== el && !(t.classList && t.classList.contains('desktop-pane'))) return; // the horizontal pager, tips, etc.
    if(t.scrollTop > 4 && state.calDensity !== 'compact'){
      setCalDensity('compact');
    }
  }, { passive: true, capture: true });

  pullSurface.addEventListener('wheel', (e) => {
    if(!canResizeCalendar() || !e.target.closest('#page-home, .app-banner') || e.target.closest('.home-cal-widget, .profile-desk')) return;
    // Horizontal scroll here no longer changes the day at all (removed
    // per explicit request — it was firing on any left/right scroll
    // over the page, which read as a bug, not a gesture).
    if(Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
    if(scrolledFrom(e.target) <= 1){
      const dy = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? innerHeight : 1);
      if(feedHomeCalendarWheel(dy) && e.cancelable) e.preventDefault();
    }
  }, { passive: false });

  // Native touch scrolling cancels pointermove. Touch events continue
  // reaching us when the pane arrives at its upper scroll boundary.
  let pullStartY = null, pullStartX = null;
  let pullMetrics = null, pullRows = 1, pullStartRows = 1;
  pullSurface.addEventListener('touchstart', e => {
    if(e.touches.length !== 1 || !canResizeCalendar() || !e.target.closest('#page-home, .app-banner') || e.target.closest('input, textarea, select, .home-cal-widget, .profile-desk, .dashboard-editing')){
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
    if(Math.abs(dy) < 3 || !canResizeCalendar()) return;
    if(!pullMetrics){
      pullMetrics = homeCalMetrics();
      if(!pullMetrics) return;
      pullStartRows = state.calDensity === 'compact' ? 1 : state.calDensity === 'mid' ? 2 : pullMetrics.total;
      beginHomeCalResize(pullMetrics);
      pullDragging = true;
    }
    if(e.cancelable) e.preventDefault();
    pullRows = Math.max(1, Math.min(pullMetrics.total, pullStartRows + dy * .7 / (pullMetrics.rowH + pullMetrics.rowGap)));
    drawHomeCalAt(pullMetrics, pullRows);
  }, { passive:false });
  const endPull = cancelled => {
    if(pullDragging && pullMetrics){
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
      const rows = cancelled ? mouseStartRows : mouseRows;
      const stops = [['compact',1],['mid',2],['full',mouseMetrics.total]];
      const closest = stops.reduce((best,stop)=>Math.abs(stop[1]-rows)<Math.abs(best[1]-rows)?stop:best);
      setCalDensity(closest[0]);
    }
    mouseStartY = null; mouseMetrics = null; pullDragging = false;
  };
  pullSurface.addEventListener('pointerdown', e => {
    if(!canResizeCalendar() || e.pointerType !== 'mouse' || e.button !== 0 || !e.target.closest('#page-home, .app-banner') || e.target.closest('button, a, input, textarea, select, .home-cal-widget, .profile-desk, .dashboard-editing') || scrolledFrom(e.target) > 1) return;
    mouseStartY = e.clientY; mouseStartX = e.clientX;
  }, {passive:true});
  pullSurface.addEventListener('pointermove', e => {
    if(e.pointerType !== 'mouse' || mouseStartY === null || !canResizeCalendar()) return;
    const dy = e.clientY - mouseStartY;
    if(Math.abs(e.clientX-mouseStartX) > Math.abs(dy) || Math.abs(dy)<8) return;
    if(!mouseMetrics){
      mouseMetrics = homeCalMetrics();
      if(!mouseMetrics) return;
      mouseStartRows = state.calDensity === 'compact' ? 1 : state.calDensity === 'mid' ? 2 : mouseMetrics.total;
      beginHomeCalResize(mouseMetrics);
      pullDragging = true;
      try{pullSurface.setPointerCapture(e.pointerId);}catch(err){}
    }
    mouseRows = Math.max(1,Math.min(mouseMetrics.total,mouseStartRows + dy * .7 / (mouseMetrics.rowH + mouseMetrics.rowGap)));
    if(!mouseFrame) mouseFrame=requestAnimationFrame(()=>{mouseFrame=0;if(mouseMetrics) drawHomeCalAt(mouseMetrics,mouseRows);});
  }, {passive:true});
  pullSurface.addEventListener('pointerup', e => {if(e.pointerType==='mouse') endMousePull(false);}, {passive:true});
  pullSurface.addEventListener('pointercancel', e => {if(e.pointerType==='mouse') endMousePull(true);}, {passive:true});
}
