let lastRenderedMenuSub = null; // which menu page the last render showed (entrance animations)

// Compare templates. Gestures and in-place controls can change the DOM
// without making its rendered data stale.
const renderedMarkup = new WeakMap();
function updateRenderedContent(el, html){
  if(renderedMarkup.get(el) === html) return false;
  const top = el.scrollTop, left = el.scrollLeft;
  const shelfLeft = el.querySelector('.dashboard-library-grid')?.scrollLeft;
  el.innerHTML = html;
  el.scrollTop = top;
  el.scrollLeft = left;
  const shelf = shelfLeft === undefined ? null : el.querySelector('.dashboard-library-grid');
  if(shelf) shelf.scrollLeft = shelfLeft;
  renderedMarkup.set(el, html);
  return true;
}

function patchWorkspacePanes(home, previous, html){
  if(previous === undefined) return false;
  const read = markup => {
    const template = document.createElement('template');
    template.innerHTML = markup;
    const panes = [...template.content.querySelectorAll('#desktop-track > [data-desk]')];
    const content = panes.map(pane => pane.innerHTML);
    panes.forEach(pane => { pane.innerHTML = ''; });
    return { shell:template.innerHTML, content };
  };
  const before = read(previous), after = read(html);
  const live = [...home.querySelectorAll('#desktop-track > [data-desk]')];
  if(!live.length || before.shell !== after.shell || live.length !== after.content.length) return false;
  live.forEach((pane,i) => {
    if(before.content[i] !== after.content[i]) updateRenderedContent(pane, after.content[i]);
  });
  return true;
}

function workspaceScrollPositions(root){
  return new Map([...root.querySelectorAll('.desktop-pane[data-desk]')].map(pane => [pane.dataset.desk,pane.scrollTop]));
}
function restoreWorkspaceScroll(root, positions){
  root.querySelectorAll('.desktop-pane[data-desk]').forEach(pane => {
    const position = positions.get(pane.dataset.desk);
    if(position) pane.scrollTop = position;
  });
}

function setPageHtml(id, html){
  const el = document.getElementById(id);
  if(!el) return false;
  const previous = renderedMarkup.get(el);
  if(previous === html) return false;
  const switchKey=node=>JSON.stringify(Object.entries(node.dataset).sort());
  const switches=new Map([...el.querySelectorAll('.switch')].map(node=>[switchKey(node),{on:node.classList.contains('on'),left:node.querySelector('.knob')?.getBoundingClientRect().left,focused:document.activeElement===node}]));
  const capsules=new Map([...el.querySelectorAll('[data-occasion-card]')].map(node=>[node.dataset.occasionCard,node.getBoundingClientRect().height]));
  if(id === 'page-home' && patchWorkspacePanes(el, previous, html)){
    renderedMarkup.set(el, html);
  }else{
    const paneScroll = id === 'page-home' ? workspaceScrollPositions(el) : null;
    updateRenderedContent(el, html);
    if(paneScroll) restoreWorkspaceScroll(el, paneScroll);
  }
  if(!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches){
    el.querySelectorAll('[data-occasion-card]').forEach(node=>{
      const previous=capsules.get(node.dataset.occasionCard),height=node.getBoundingClientRect().height;
      if(previous&&height&&previous!==height&&node.animate)node.animate([{height:previous+'px'},{height:height+'px'}],{duration:280,easing:'cubic-bezier(.22,1,.36,1)'});
    });
    el.querySelectorAll('.switch').forEach(node=>{
      const old=switches.get(switchKey(node)),knob=node.querySelector('.knob');
      if(!old||old.on===node.classList.contains('on')||!knob)return;
      const dx=old.left-knob.getBoundingClientRect().left;
      if(Number.isFinite(dx)&&knob.animate)knob.animate([{transform:`translateX(${dx}px)`},{transform:'translateX(0)'}],{duration:200,easing:'ease-out'});
      if(old.focused)node.focus({preventScroll:true});
    });
  }
  el.querySelectorAll('.switch').forEach(node=>{if(switches.get(switchKey(node))?.focused)node.focus({preventScroll:true});});
  return true;
}

/* Picking a day on a calendar: move the "selected" circle and rebuild only
   the desk under it (that day's items) — not the whole page, so nothing
   flashes or restarts (the calendars, their scroll and animations stay). */
function selectDay(d){
  if(state.workspaceRange){
    state.workspaceRange = null;
    state.selectedDate = state.homeDate = d;
    render();
    return;
  }
  const selectionOrigins = new Map();
  document.querySelectorAll('#cal-month-grid, #home-cal-grid').forEach(grid => {
    const cell = grid.querySelector('.day-cell.selected');
    if(cell) selectionOrigins.set(grid.id, cell.querySelector('.day-cell-bg').getBoundingClientRect());
  });
  state.selectedDate = d; state.homeDate = d;
  const key = dateKey(d);
  document.querySelectorAll('#cal-month-grid .day-cell[data-date], #home-cal-grid .day-cell[data-date]').forEach(c => {
    const on = c.dataset.date === key;
    c.classList.toggle('selected', on);
    c.setAttribute('aria-pressed', String(on));
  });
  const home = document.getElementById('page-home');
  const old = home && home.querySelector(':scope > .desktop-box');
  const tmp = document.createElement('div');
  tmp.innerHTML = renderHome();
  const fresh = tmp.querySelector(':scope > .desktop-box');
  if(!old || !fresh){ render(); return; }
  const paneScroll = workspaceScrollPositions(old), top = home.scrollTop;
  old.replaceWith(fresh);
  renderedMarkup.delete(home);
  const calendar = document.getElementById('page-calendar');
  if(calendar) renderedMarkup.delete(calendar);
  if(state.daySheetOpen) renderDaySheet();
  attachDesktopPager();
  restoreWorkspaceScroll(fresh, paneScroll);
  home.scrollTop = top;
  attachSwipeToComplete(home);
  positionHomeCalGrid();
  if(!window.matchMedia('(prefers-reduced-motion: reduce)').matches){
    selectionOrigins.forEach((origin, id) => {
      const cell = document.querySelector('#' + id + ' .day-cell.selected');
      const circle = cell && cell.querySelector('.day-cell-bg');
      if(!circle || !circle.animate) return;
      const target = cell.getBoundingClientRect();
      const dx = origin.left + origin.width / 2 - target.left - target.width / 2;
      const dy = origin.top + origin.height / 2 - target.top - target.height / 2;
      circle.getAnimations().forEach(animation => animation.cancel());
      circle.animate([
        { transform:'translate(calc(-50% + ' + dx + 'px), calc(-50% + ' + dy + 'px)) scale(1)', opacity:1 },
        { transform:'translate(-50%, -50%) scale(1)', opacity:1 }
      ], { duration:320, easing:'cubic-bezier(.22,1,.36,1)' });
    });
  }
  updateNav();
  if(periodViews().length){ startPeriodTipsRotator(); attachPeriodWheel(); }
  scheduleLocalSave();
  syncBackSteps();
}

/* Screen readers and keyboards: every on/off switch and back arrow is a
   div, so it gets its role, state, a name (the row's label) and a tab stop
   here instead of in each template. Enter/Space press them (events.js). */
function labelControls(){
  document.querySelectorAll('#device .switch').forEach(sw => {
    if(sw.getAttribute('role') !== 'switch') sw.setAttribute('role', 'switch');
    sw.setAttribute('aria-checked', sw.classList.contains('on') ? 'true' : 'false');
    if(!sw.hasAttribute('tabindex')) sw.tabIndex = 0;
    if(!sw.hasAttribute('aria-label')){
      const lbl = sw.parentElement && sw.parentElement.querySelector('.lbl, .store-item-name, .menu-item-label');
      if(lbl) sw.setAttribute('aria-label', lbl.textContent.trim());
    }
  });
  document.querySelectorAll('#device .popup-back:not([role])').forEach(b => {
    b.setAttribute('role', 'button');
    b.tabIndex = 0;
    b.setAttribute('aria-label', t('quizBack'));
  });
}

let backgroundRenderFrame=null;
function scheduleRender(){
  if(backgroundRenderFrame!==null)return;
  backgroundRenderFrame=requestAnimationFrame(()=>{backgroundRenderFrame=null;render()});
}
function loadingSkeleton(count=3){
  return `<div class="loading-skeleton" role="status" aria-busy="true" aria-label="${escapeAttr(t('dashState_loading'))}">${Array.from({length:Math.min(count,5)},()=>'<span aria-hidden="true"></span>').join('')}</div>`;
}
function render(){
  if(backgroundRenderFrame!==null){cancelAnimationFrame(backgroundRenderFrame);backgroundRenderFrame=null;}
  const start=typeof performance!=='undefined'?performance.now():0;
  const previous=typeof beginItemsRenderCache==='function'?beginItemsRenderCache():null;
  try{return renderNow()}finally{if(typeof endItemsRenderCache==='function')endItemsRenderCache(previous);if(window.PerformanceDiagnostics)PerformanceDiagnostics.rendered(performance.now()-start)}
}
function renderNow(){
  if(typeof AppAlarm!=='undefined')AppAlarm.syncOwner();
  if(typeof MainDashboard!=='undefined') MainDashboard.ensureDefault();
  scheduleLocalSave(); // no-backend mode: keep this device's data (local-store.js)
  if(Cloud.onStateChanged) Cloud.onStateChanged(); // PHP backend: debounced account sync (api-php.js)
  applyLanguageDom();
  applyItemColors(); // task / habit / event colors (items.js)
  renderAuth();
  renderBootScreen();
  /* Desktop's calendar column only ever shows Monthly (see SPEC.md
     §11.5) — guard here too in case calMode was left on week/day from
     an earlier narrower viewport. */
  if(window.innerWidth >= 960 && state.calMode !== 'month') state.calMode = 'month';
  /* Each page is rebuilt only when its HTML changed (a tick changes the
     desk, not the menu): rebuilding and re-laying-out every page on every
     change was the app's main slowness on phones. A page that's left as it
     is keeps its listeners, so its attach*() calls below are skipped too
     (they expect fresh elements). */
  const calChanged = setPageHtml('page-calendar', renderCalendar());
  /* Calendar-only RTL: real layout mirroring (day order, controls,
     alignment), not just text direction — scoped to the calendar
     specifically per spec, while the rest of the app stays LTR-always
     (see SPEC.md for why that's still true everywhere else). */
  document.getElementById('page-calendar').setAttribute('dir', lang()==='fa' ? 'rtl' : 'ltr');
  const previousHomeGrid = document.getElementById('home-cal-grid');
  const previousPager = document.getElementById('desktop-wrap');
  const previousPeriodWheel = document.querySelector('.period-wheel-wrap');
  const previousProfile = document.querySelector('#page-home .profile-desk');
  const homeChanged = setPageHtml('page-home', renderHome());
  const homeGridChanged = previousHomeGrid !== document.getElementById('home-cal-grid');
  // Entrance animation only when a page is newly opened, not on every
  // re-render while it stays open (e.g. picking a gender re-renders).
  const menuOpening = state.menuPanelOpen && state.menuSubView !== lastRenderedMenuSub;
  lastRenderedMenuSub = state.menuPanelOpen ? state.menuSubView : null;
  const menuChanged = setPageHtml('page-menu',
    `<div class="menu-panel-content">${pref('profileAsDesk')&&!state.menuPanelOpen?'':renderMenu()}</div>`);
  if(menuOpening){
    const menu = document.querySelector('#page-menu .menu-panel-content');
    const entrance = `enter-${state.menuSubView}`;
    menu?.classList.add(entrance);
    menu?.addEventListener('animationend', () => menu.classList.remove(entrance), {once:true});
  }
  // Phone: Profile, Management and everything under them cover the whole
  // screen (back arrow or a sideways swipe closes them); only the Store
  // keeps the bottom bar visible below it.
  document.getElementById('page-menu').classList.toggle('friends-overview', state.menuSubView === 'friends');
  document.getElementById('page-menu').classList.toggle('leave-bottom-bar', state.menuSubView === 'store');
  document.getElementById('page-menu').classList.toggle('friend-thread-open', state.menuSubView === 'friend-thread');
  document.getElementById('page-menu').classList.toggle('friend-add-open', state.menuSubView === 'friend-add');
  document.getElementById('device').classList.toggle('connections-page', state.menuPanelOpen && ['friends','friend-add','friend-thread'].includes(state.menuSubView));
  document.getElementById('page-calendar').classList.toggle('no-scroll', state.calMode === 'month');
  document.getElementById('device').classList.toggle('show-menu', state.menuPanelOpen);
  document.getElementById('device').classList.toggle('menu-maximized', state.menuMaximized);
  // The desk's full-screen button (workspace.js); off when there's no desk.
  if(state.deskFull && !document.querySelector('.desktop-box:not(.desktop-box-empty)')) state.deskFull = false;
  document.getElementById('device').classList.toggle('desk-full', !!state.deskFull);
  syncCalFull(); // the full-screen month (calendar.js)
  syncCalendarDesk(deskKeys()[state.activeDesktopIndex]);

  renderDaySheet();
  if(calChanged){
    attachCalendarGestures();
    attachDensityGesture(document.getElementById('cal-month-grid'), document.getElementById('page-calendar'));
    attachDayCellGestures(document.getElementById('cal-month-grid'), false);
    attachCalWheelMonthNav(document.getElementById('cal-month-grid'), dir => shiftMonthRoll(dir));
  }
  if(homeGridChanged){
    attachHomeCalendarGestures();
    attachDensityGesture(document.getElementById('home-cal-grid'), document.getElementById('page-home'));
    attachDayCellGestures(document.getElementById('home-cal-grid'), true);
  }
  /* Only when home-cal-grid is standalone (<960px, above the میزکار
     pager — see renderDesktops()) does a horizontal scroll over it mean
     "change month". At >=960px this same widget is embedded *inside*
     the pager's "planning" pane, where horizontal scroll must mean
     "switch میزکار desktops" and nothing else — attaching month-nav
     there too made the same gesture do two different, conflicting
     things depending on exactly where the pointer sat. */
  if(homeGridChanged && window.innerWidth < 960){
    attachCalWheelMonthNav(document.getElementById('home-cal-grid'), dir => shiftHomeMonthRoll(dir));
  }
  clampDropdowns();
  scrollYearDropdownActive();
  if(previousPager !== document.getElementById('desktop-wrap')) attachDesktopPager();
  if(homeChanged) attachSwipeToComplete(document.getElementById('page-home'));
  if(homeGridChanged){
    attachHomeHeaderSwipe();
    attachHomeCalDrag();
  }
  if(calChanged) attachSwipeToComplete(document.getElementById('page-calendar'));
  positionHomeCalGrid();
  /* Runs after positionHomeCalGrid() specifically because the
     back-to-today pill measures #home-cal-widget's own rendered
     height to anchor itself to its bottom edge, and that height is
     set by positionHomeCalGrid()'s clip-height write just above —
     measuring any earlier caught the previous month's (stale) height
     whenever a month change also changed the row count. */
  updateNav();
  if(menuChanged || (!state.menuPanelOpen && previousProfile !== document.querySelector('#page-home .profile-desk'))) wireMenuInteractivity();
  /* #period-tips lives in the میزکار pane (renderDesktops), not
     behind any menu navigation — it exists whenever the pane itself
     does, regardless of which میزکار the pager is currently scrolled
     to. (Previously gated on menuSubView==='period', a Management route
     that no longer exists now that period settings moved to Settings.) */
  if(periodViews().length){ // own cycle, or one a friend shares (period.js)
    if(previousPeriodWheel !== document.querySelector('.period-wheel-wrap')){ startPeriodTipsRotator(); attachPeriodWheel(); }
  } else {
    stopPeriodTipsRotator();
  }
  if(typeof refreshOpenSearch === 'function') refreshOpenSearch();
  refreshGroupView(); // an open group page follows the changes (components/groups)
  syncBackSteps(); // Back closes what's open (js/core/back-nav.js)
  tourWatch(); // a part opened for the first time: its tutorial (tour.js)
  scheduleWidgetData(); // the Android app's home-screen widgets (js/core/android.js)
  labelControls();
  applyPersonalization();
  maybeOfferInstall();
}
