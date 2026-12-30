/* Each guide describes the current surface and can be replayed independently. */
const TOUR_TOPICS = {general:['tourGeneral','homeIcon']};
const TOUR_TARGETS = ['#fab-add','.toolbar-admin-btn[data-sub="admin"]','#toolbar-search-btn'];
let tour = null, tourTimer = 0, queuedTour = '';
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
function pendingTour(){
  if(state.guest || !tourReady() || tour || state.popupOpen || state.menuPanelOpen || profileSetup || profileSetupNeeded()) return '';
  const owner=tourOwner();
  return !tourSeen('general') && !shownTours.has(owner+':general') ? 'general' : '';
}
function tourWatch(immediate=false){
  if(profileSetupWatch()){
    clearTimeout(tourTimer);
    queuedTour='';
    return;
  }
  const target=pendingTour();
  if(target && immediate){
    startTour(target,true);
    return;
  }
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
  dialog.className='tour-spotlight';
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
  trackEvent('guide_open');
  placeTour();
  window.addEventListener('resize',placeTour);
  queueBackSync();
}
function guideSteps(id){ return STRINGS[lang()].guideContent[id]; }
function paintTour(){
  const {id,index,dialog}=tour, steps=guideSteps(id), [title,copy]=steps[index];
  const [label,icon]=TOUR_TOPICS[id];
  dialog.innerHTML=`<button type="button" class="tour-highlight" hidden data-tour="next" aria-label="${escapeAttr(title)}"></button><div class="tour-card tour-spotlight-copy">
    <div class="tour-topic"><span aria-hidden="true">${ICONS[icon]||ICONS.infoIcon}</span>${escapeHtml(t(label))}</div>
    <div class="tour-progress" aria-hidden="true">${steps.map((_,i)=>`<i class="${i<=index?'on':''}"></i>`).join('')}</div>
    <div class="tour-step-copy" aria-live="polite">
      <h2 id="tour-title">${escapeHtml(title)}</h2><p id="tour-copy">${escapeHtml(copy)}</p>
    </div>
    <div class="tour-actions">
      <button type="button" class="tour-skip" data-tour="skip">${t('tourSkip')}</button>
      ${index ? `<button type="button" class="btn btn-outline btn-small" data-tour="back">${t('tourBack')}</button>` : ''}
      <button type="button" class="btn btn-primary btn-small" data-tour="next" autofocus>${t(index+1===steps.length?'tourDone':'tourNext')}</button>
    </div></div>`;
  if(dialog.open){
    placeTour();
    dialog.querySelector('.tour-actions [data-tour="next"]').focus({preventScroll:true});
  }
}
function placeTour(){
  if(!tour?.dialog.open) return;
  const {dialog,index}=tour;
  const target=document.querySelector(TOUR_TARGETS[index]);
  const rect=target?.getBoundingClientRect();
  const highlight=dialog.querySelector('.tour-highlight');
  const card=dialog.querySelector('.tour-spotlight-copy');
  const visible=rect && rect.width>0 && rect.height>0 && rect.top>=0 && rect.left>=0 &&
    rect.bottom<=window.innerHeight && rect.right<=window.innerWidth;
  highlight.hidden=!visible;
  dialog.classList.toggle('has-highlight',!!visible);
  if(!visible){card.style.top='';return;}
  const padding=5, gap=18;
  Object.assign(highlight.style,{
    insetInlineStart:'auto',left:(rect.left-padding)+'px',top:(rect.top-padding)+'px',
    width:(rect.width+padding*2)+'px',height:(rect.height+padding*2)+'px'
  });
  const cardHeight=card.getBoundingClientRect().height;
  const above=rect.top-gap-cardHeight;
  const below=rect.bottom+gap;
  const top=above>=12?above:Math.min(below,window.innerHeight-cardHeight-12);
  card.style.top=Math.max(12,top)+'px';
}
function endTour(markDone){
  if(!tour) return;
  const {id,owner,dialog,trigger}=tour;
  tour=null;
  window.removeEventListener('resize',placeTour);
  dialog.close();
  dialog.remove();
  if(trigger?.isConnected) trigger.focus({preventScroll:true});
  if(markDone) {
    markTourSeen(id,owner);
    trackEvent('onboarding_done',true);
    if(typeof welcomeChain==='function') welcomeChain();
  }
  queueBackSync();
}
function resetTours(){
  clearTimeout(tourTimer);
  queuedTour='';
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
