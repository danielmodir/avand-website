/* Each guide describes the current surface and can be replayed independently. */
const TOUR_TOPICS = {
  general: ['tourGeneral','homeIcon'], calendar: ['tourCalendar','calendar'],
  profile: ['profile','peopleIcon'], planning: ['tourPlanning','check'],
  habits: ['habits','check'], occasions: ['tourOccasions','bookmark'],
  finance: ['financeDesktop','infoIcon'], period: ['tourPeriod','infoIcon'],
  university: ['universityDesktop','infoIcon'], search: ['tourSearch','search'],
  manage: ['tourManage','infoIcon'], friends: ['tourFriends','peopleIcon'],
  groups: ['tourGroups','peopleIcon'], tools: ['guideTools','infoIcon'],
  addTask: ['tourAddTask','check'], addHabit: ['tourAddHabit','check'],
  addEvent: ['tourAddEvent','calendar'], repeat: ['tourRepeat','calendar'],
  reminder: ['tourReminder','bell'],
};
const TOUR_DESKS = {profile:'profile',planning:'planning',habitsDesktop:'habits',occasionsDesktop:'occasions',
  financeDesktop:'finance',periodDesktop:'period',universityDesktop:'university'};
let tour = null, tourTimer = 0, queuedTour = '', introView = null, calendarIntro = false;
const guidePref = id => 'guide2026'+id[0].toUpperCase()+id.slice(1);

function tourOwner(){
  if(state.guest) return 'guest';
  return state.profile.userId || (REAL_LOGIN_DISABLED ? 'offline' : '');
}
function tourSeen(id){
  const owner = tourOwner();
  if(!owner) return true;
  if(!state.guest && !REAL_LOGIN_DISABLED && state.settings.prefs?.[guidePref(id)]) return true;
  try { return localStorage.getItem('toojibee-guide-2026:'+owner+':'+id)==='1'; } catch { return false; }
}
const shownTours = new Set();
function markTourSeen(id, owner){
  if(!owner || owner!==tourOwner()) return;
  shownTours.add(owner+':'+id);
  try { localStorage.setItem('toojibee-guide-2026:'+owner+':'+id,'1'); } catch {}
  if(!state.guest && !REAL_LOGIN_DISABLED) setPref(guidePref(id),true);
}
function tourReady(){
  return !!tourOwner() && !state.booting && !state.bootError && !state.authScreen && !state.authOpen &&
    !document.querySelector('#bday-overlay, #app-confirm-overlay');
}
function tourCurrentView(){
  if(state.popupOpen){
    if(state.popupSubView==='repeat') return 'repeat';
    if(state.popupSubView==='notification') return 'reminder';
    if(document.querySelector('#add-popup #f-title')) return {task:'addTask',habit:'addHabit',event:'addEvent'}[state.popupType];
    return null;
  }
  if(typeof groupViewId!=='undefined' && groupViewId) return 'groups';
  if(state.searchOpen) return 'search';
  if(state.menuPanelOpen) return {friends:'friends',admin:'manage',store:'tools',profile:'profile'}[state.menuSubView];
  if(state.calFull || state.daySheetOpen || calendarIntro && state.calDensity==='full') return 'calendar';
  return TOUR_DESKS[deskKeys()[state.activeDesktopIndex]];
}
function pendingTour(){
  if(!tourReady() || tour) return '';
  const owner=tourOwner();
  const unseen=id=>id && !tourSeen(id) && !shownTours.has(owner+':'+id);
  if(unseen('general')) return !state.popupOpen && !state.menuPanelOpen ? 'general' : '';
  const view=tourCurrentView();
  if(view===introView) return '';
  introView=null;
  return unseen(view) ? view : '';
}
function tourWatch(){
  if(profileSetupWatch()) return;
  const target=pendingTour();
  if(target===queuedTour) return;
  clearTimeout(tourTimer);
  queuedTour=target;
  if(target) tourTimer=setTimeout(()=>{
    queuedTour='';
    if(pendingTour()===target) startTour(target,true);
    else tourWatch();
  },400);
}

function startTour(id, automatic=false){
  if(!TOUR_TOPICS[id]) return;
  endTour(false);
  clearTimeout(tourTimer);
  queuedTour='';
  const dialog=document.createElement('dialog');
  dialog.className='tour-card';
  dialog.id='tour-root';
  dialog.dir=lang()==='fa'?'rtl':'ltr';
  dialog.setAttribute('aria-labelledby','tour-title');
  dialog.setAttribute('aria-describedby','tour-copy');
  tour={id,index:0,dialog,owner:tourOwner(),automatic,trigger:document.activeElement};
  dialog.addEventListener('cancel',e=>{ e.preventDefault(); endTour(true); });
  dialog.addEventListener('click',e=>{
    const action=e.target.closest('[data-tour]')?.dataset.tour;
    if(action==='back'){ tour.index--; paintTour(); }
    else if(action==='next' && tour.index+1<guideSteps(id).length){ tour.index++; paintTour(); }
    else if(action) endTour(true);
  });
  document.getElementById('device').appendChild(dialog);
  paintTour();
  dialog.showModal();
  queueBackSync();
}
function guideSteps(id){ return STRINGS[lang()].guideContent[id]; }
function paintTour(){
  const {id,index,dialog}=tour, steps=guideSteps(id), [title,copy]=steps[index];
  const [label,icon]=TOUR_TOPICS[id];
  dialog.innerHTML=`
    <div class="tour-topic"><span aria-hidden="true">${ICONS[icon]||ICONS.infoIcon}</span>${escapeHtml(t(label))}</div>
    <div class="tour-progress" aria-hidden="true">${steps.map((_,i)=>`<i class="${i<=index?'on':''}"></i>`).join('')}</div>
    <div class="tour-step-copy" aria-live="polite">
      <h2 id="tour-title">${escapeHtml(title)}</h2><p id="tour-copy">${escapeHtml(copy)}</p>
    </div>
    <div class="tour-actions">
      <button type="button" class="tour-skip" data-tour="skip">${t('tourSkip')}</button>
      ${index ? `<button type="button" class="btn btn-outline btn-small" data-tour="back">${t('tourBack')}</button>` : ''}
      <button type="button" class="btn btn-primary btn-small" data-tour="next" autofocus>${t(index+1===steps.length?'tourDone':'tourNext')}</button>
    </div>`;
  if(dialog.open) dialog.querySelector('[data-tour="next"]').focus({preventScroll:true});
}
function endTour(markDone){
  if(!tour) return;
  const {id,owner,dialog,trigger}=tour;
  tour=null;
  dialog.close();
  dialog.remove();
  if(trigger?.isConnected) trigger.focus({preventScroll:true});
  if(markDone) {
    markTourSeen(id,owner);
    // Wait for the next deliberate navigation after the general introduction.
    if(id==='general') introView=tourCurrentView();
  }
  queueBackSync();
}
function resetTours(){
  clearTimeout(tourTimer);
  queuedTour='';
  introView=null;
  calendarIntro=false;
  endTour(false);
}
function renderToursPage(){
  const rows=Object.entries(TOUR_TOPICS).map(([id,[label]])=>`
    <button type="button" class="menu-item-row tour-index-row" data-action="start-tour" data-tour-id="${id}">
      <span class="menu-item-icon">${ICONS.infoIcon}</span><span class="menu-item-label">${escapeHtml(t(label))}</span>${ICONS.chevronRightSmall}
    </button>`).join('');
  return `${subHeader(t('tutorials'))}<p class="empty-hint">${t('guideIndexHint')}</p><div class="menu-list">${rows}</div>`;
}
