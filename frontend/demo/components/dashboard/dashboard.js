/* Profile widgets own display preferences only. Existing storage/API names remain compatible. */
const MainDashboard = (() => {
  let draftFrames = null;
  let draft = null, owner = null, library = false, category = 'all', query = '', scope = 'shared', base = null;
  let drag = null, hold = null, keyboard = null, undo = null, undoTimer = null, undoDeadline = 0, suppressClick = 0, lastDevice = '', lastColumns = null, refreshTimer = null, defaultOwner = null;
  const schedule = callback => typeof requestAnimationFrame==='function' ? requestAnimationFrame(callback) : 0;
  const devices = ['shared','mobile','tablet','desktop'];
  const device = () => window.innerWidth < 600 ? 'mobile' : window.innerWidth < 960 ? 'tablet' : 'desktop';
  const columns = key => ({shared:6,mobile:2,tablet:4,desktop:6})[key] || 6;
  function viewColumns(key){
    const panel=document.querySelector('.profile-desk')?.closest('.desktop-pane')||document.getElementById('page-menu');
    const style=panel?getComputedStyle(panel):null;
    const width=panel?panel.clientWidth-(parseFloat(style.paddingLeft)||0)-(parseFloat(style.paddingRight)||0):window.innerWidth;
    return Math.min(columns(key),width>=960?6:width>=600?4:2);
  }
  const editingColumns = () => viewColumns(scope === 'shared' ? device() : scope);
  const user = () => String(state.profile.userId || '');
  const esc = value => escapeHtml(String(value == null ? '' : value));
  const attr = value => escapeAttr(String(value == null ? '' : value));
  const reg = type => DashboardModel.registry.find(w => w.type === type);
  const controlIcon = path => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${path}"/></svg>`;
  const addIcon = controlIcon('M12 5v14M5 12h14');
  const closeIcon = controlIcon('m6 6 12 12M18 6 6 18');
  const resetIcon = controlIcon('M4 10a8 8 0 1 1 1 7M4 4v6h6');
  function account(){
    if(owner === user()) return;
    document.querySelectorAll('.dashboard-delete-ghost').forEach(el=>el.remove());
    cancelGesture(); keyboard=null; undo=null; clearTimeout(undoTimer); owner = user(); draft = null; base = null; library = false; scope = 'shared';
    migrateProfileSelection();
  }
  function migrateProfileSelection(){
    const saved=state.settings.prefs?.mainDashboard;
    if(state.guest || saved?.onboardingCompleted || saved?.widgets?.length)return;
    let legacy=null;
    try{legacy=JSON.parse(localStorage.getItem('tj-profile-widgets:'+user()) || 'null');}catch(e){}
    const types={occasionsDesktop:'W01',planning:'W06',habitsDesktop:'W08',financeDesktop:'W09',periodDesktop:'W11'};
    const initial = Array.isArray(legacy) ? legacy.map(key=>types[key]).filter(Boolean) : ['W01','W05','W07','W04'].filter(type=>available(reg(type)));
    const next=DashboardModel.defaults(initial);
    persist(next);
  }
  function doc(){ account(); return draft || DashboardModel.normalize(state.settings.prefs?.mainDashboard); }
  function available(w){ return !state.guest && (['W12','W13'].includes(w.type) || deskKeys().includes(w.desk)); }
  function button(action,label,extra='',cls='btn btn-outline btn-small'){
    if(action==='edit'&&label==='dashEdit')return `<button type="button" class="dashboard-edit-icon" data-dash="edit" aria-label="${attr(t(label))}" title="${attr(t(label))}">${ICONS.pencilOutlineIcon||ICONS.pencilIcon}</button>`;
    return `<button type="button" class="${cls}" data-dash="${action}" ${extra}>${esc(t(label))}</button>`;
  }
  function shareAction(){
    return `<button type="button" class="dashboard-edit-icon dashboard-share-icon" data-action="share-card" data-kind="summary" data-id="" aria-label="${attr(t('cardMyDayShare'))}" title="${attr(t('cardMyDayShare'))}">${ICONS.shareOutlineIcon||ICONS.shareIcon}</button>`;
  }
  function rerender(focus){
    const scrollPanel=()=>document.querySelector('.main-dashboard')?.closest('.desktop-pane')||document.getElementById('page-menu');
    const scrollTop=scrollPanel()?.scrollTop||0;
    const libraryWasOpen=!!document.querySelector('.dashboard-library');
    const home=document.getElementById('page-home'),homeScroll=home?.scrollTop||0;
    if(!focus){
      const active=document.activeElement;
      if(active?.closest('.main-dashboard')){
        const attrs=['data-dash','data-id','data-dir','data-dash-size','data-dash-setting','data-dash-scope','data-dash-drag','data-type','data-category'];
        const parts=attrs.filter(key=>active.hasAttribute(key)).map(key=>`[${key}="${CSS.escape(active.getAttribute(key))}"]`);
        if(parts.length)focus=active.tagName.toLowerCase()+parts.join('');
      }
    }
    render();
    const panel=scrollPanel();
    if(draft&&scrollTop)mountDock();
    if(panel)panel.scrollTop=scrollTop;
    if(home)home.scrollTop=homeScroll;
    if(focus) document.querySelector(focus)?.focus({preventScroll:true});
    if(library&&!libraryWasOpen&&!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches){
      document.querySelector('.dashboard-library')?.animate?.([{opacity:0,transform:'translateY(-8px)'},{opacity:1,transform:'none'}],{duration:220,easing:'ease-out'});
    }
    if(panel&&scrollTop&&panel.scrollTop!==scrollTop){
      requestAnimationFrame(()=>{if(panel.isConnected&&!panel.scrollTop)panel.scrollTop=scrollTop;});
    }
  }
  function persist(next){
    next = DashboardModel.normalize(next);
    next.updatedAt = new Date().toISOString();
    state.settings.prefs = {...state.settings.prefs, mainDashboard:next};
    // The existing Cloud adapter owns retries and owner-scoped pending state.
    if(REAL_LOGIN_DISABLED){
      try{ localStorage.setItem('toojibee-prefs',JSON.stringify(state.settings.prefs)); }
      catch(e){ showToast(t('saveFailed')); }
      saveLocalData();
    }
    cloudSync(() => Cloud.saveSettings(state.settings));
  }
  function rememberDraft(){
    try{ localStorage.setItem('tj-dashboard-draft:'+user(),JSON.stringify(draft)); }catch(e){}
  }
  function clearDraft(){document.querySelectorAll('.dashboard-delete-ghost').forEach(el=>el.remove());cancelGesture(); keyboard=null;undo=null;clearTimeout(undoTimer); try{localStorage.removeItem('tj-dashboard-draft:'+user());}catch(e){} draft=null;base=null;library=false; }
  function begin(){
    account();draftFrames=!!pref('widgetFrames'); base = DashboardModel.normalize(state.settings.prefs?.mainDashboard);
    let saved = null;
    try{ saved=JSON.parse(localStorage.getItem('tj-dashboard-draft:'+user()) || 'null'); }catch(e){}
    draft = saved ? DashboardModel.normalize(saved) : DashboardModel.normalize(base);
    scope=device();
  }
  function change(next,before=widgetRects()){ draft=next;rememberDraft();rerender();animateWidgetPositions(before);const status=document.querySelector('.dashboard-announcement');if(status)status.textContent=t('dashLayoutUpdated'); }
  function widgetRects(){
    return new Map([...document.querySelectorAll('.dashboard-editing [data-widget-id]:not(.dashboard-dragging)')].map(el=>[el.dataset.widgetId,el.getBoundingClientRect()]));
  }
  function animateWidgetPositions(before){
    if(matchMedia('(prefers-reduced-motion: reduce)').matches)return;
    document.querySelectorAll('.dashboard-editing [data-widget-id]:not(.dashboard-dragging)').forEach(el=>{
      const from=before.get(el.dataset.widgetId), to=el.getBoundingClientRect();
      if(!from || !to.width || !to.height || (from.left===to.left&&from.top===to.top&&from.width===to.width&&from.height===to.height))return;
      el.animate?.([{transformOrigin:'top left',transform:`translate(${from.left-to.left}px,${from.top-to.top}px) scale(${from.width/to.width},${from.height/to.height})`},{transformOrigin:'top left',transform:'none'}],{duration:210,easing:'cubic-bezier(.22,1,.36,1)'});
    });
  }
  function start(mode){
    let next = mode === 'recommended' ? DashboardModel.defaults(['W01','W05','W07','W04'].filter(type=>available(reg(type)))) : DashboardModel.empty();
    next.onboardingCompleted=true;
    persist(next);
    if(mode === 'choose'){begin();library=true;}
    rerender();
  }
  function openLibrary(desk){
    account();
    if(!draft) begin();
    draft.onboardingCompleted=true;library=true;query='';
    category=DashboardModel.registry.find(w=>w.desk===desk)?.category || 'all';
    state.menuPanelOpen=!pref('profileAsDesk');state.menuSubView=pref('profileAsDesk')?null:'profile';state.activeDesktopIndex=0;state.navExpanded=false;
    rerender('[data-dash="close-library"]');
  }
  function sourceAction(){return '';}
  function widgetEnabled(type){return doc().widgets.some(w=>w.type===type);}
  function toggleWidget(type){
    const spec=reg(type);if(!spec||!available(spec))return;
    let next=DashboardModel.normalize(doc());const existing=next.widgets.find(w=>w.type===type);
    next=existing?DashboardModel.remove(next,existing.id):DashboardModel.add(next,type);
    next.onboardingCompleted=true;
    if(draft)change(next);else{persist(next);rerender();}
  }
  function deskWidgetEnabled(desk){return doc().widgets.some(w=>reg(w.type)?.desk===desk);}
  function toggleDeskWidget(desk){
    const spec=DashboardModel.registry.find(w=>w.desk===desk);if(!spec||!available(spec))return;
    let next=DashboardModel.normalize(doc());
    if(deskWidgetEnabled(desk)){next.widgets.filter(w=>reg(w.type)?.desk===desk).forEach(w=>{next=DashboardModel.remove(next,w.id);});}
    else{next=DashboardModel.add(next,spec.type);next.onboardingCompleted=true;}
    if(draft){change(next);}else{persist(next);rerender();}
  }

  function ring(percent,label){
    const valid=percent!==null && percent!==undefined && Number.isFinite(Number(percent));
    const p=valid?Math.max(0,Math.min(100,Number(percent))):0;
    return `<div class="dashboard-ring" role="img" aria-label="${attr(label)}"><svg viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="26"/><circle class="dashboard-ring-progress" cx="32" cy="32" r="26" pathLength="100" stroke-dasharray="${p} 100"/></svg><strong>${valid?esc(dig(Math.round(p)))+'%':'—'}</strong></div>`;
  }
  function rowMeta(row,w){
    const parts=[];
    if(row.source) parts.push(row.source);
    if(row.days!=null) parts.push(row.days===0?t('dashToday'):t('daysLeft').replace('{n}',dig(row.days)));
    if(row.date && w.settings.details!==false){try{parts.push(dayLabel(parseDateKey(row.date)));}catch(e){}}
    if(row.time) parts.push(row.time+(row.endTime?' – '+row.endTime:''));
    if(row.allDay) parts.push(t('dashAllDay'));
    if(row.target!=null && row.value!=null) parts.push(dig(row.value)+' / '+dig(row.target)+(row.unit?' '+row.unit:''));
    if(row.done!=null) parts.push(t(row.done?'dashDone':'dashPending'));
    return parts.join(' · ') || row.meta || '';
  }
  function financialCapsules(w,data){
    const masked=!!data.masked, money=value=>masked?'••••':dig(financeDisplayNumber(value,pref('financeInRial')))+' '+t(pref('financeInRial')?'financeRial':'financeToman');
    const eye=`<button type="button" class="finance-amount-toggle" data-dash="${w.settings.hidden!==false?'reveal':'finance-eye'}" data-id="${attr(w.id)}" aria-label="${attr(t(masked?'dashReveal':'dashHide'))}">${masked?ICONS.eyeOff:ICONS.eye}</button>`;
    const arrow='<svg class="finance-debt-chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>';
    if(w.type==='W09')return `<details class="finance-wallet dashboard-wallet"><summary class="finance-summary"><div class="finance-summary-copy"><span>${esc(t('financeWallet'))}</span><div class="finance-balance-line"><strong dir="auto">${esc(money(data.value))}</strong>${eye}</div>${!masked&&data.combinedValue!=null?`<small class="finance-total-with-savings">${esc(t('financeTotalWithSavings'))} · ${esc(money(data.combinedValue))}</small>`:''}</div>${arrow}</summary><div class="dashboard-wallet-accounts">${(data.accounts||[]).map(row=>`<div><span>${esc(row.name)}</span><b dir="auto">${esc(money(row.balance))}</b></div>`).join('')}</div></details>`;
    return financeNetCapsuleHtml(data,eye);
  }
  function content(w,size){
    if(['W12','W13'].includes(w.type))return available(reg(w.type))?LiveWidgets.render(w.type):`<div class="dashboard-state"><p>${esc(t('dashState_disabled'))}</p></div>`;
    if(w.type!=='W11' && reg(w.type).sensitive && w.settings.hidden!==false) return ['W09','W10'].includes(w.type)?financialCapsules(w,{masked:true}):`<div class="dashboard-state"><strong>••••</strong><p>${esc(t('dashHidden'))}</p>${button('reveal','dashReveal',`data-id="${attr(w.id)}"`)}</div>`;
    let data;
    if(w.type==='W11' && typeof appLockOn==='function' && appLockOn())data={status:'restricted',masked:true};
    try{data=data||DashboardData.get(w.type,w.type==='W11'?{...w.settings,hidden:false}:w.settings||{},size);}catch(e){data={status:'error'};}
    if(['W09','W10'].includes(w.type)&&['ready','empty'].includes(data?.status))return financialCapsules(w,data);
    if(w.type==='W08'&&['ready','empty'].includes(data?.status)&&typeof renderHabitSummary==='function')return size==='S'?ring(data.percent,t('dashW08')):renderHabitSummary(today,'profile-'+w.id,data);
    if(!data || data.status!=='ready'){
      const status=data?.status||'empty';
      if(status==='loading')return loadingSkeleton(3);
      return `<div class="dashboard-state" ${status==='loading'?'role="status" aria-busy="true"':''}><p>${esc(t('dashState_'+status))}</p></div>`;
    }
    if(data.masked) return `<div class="dashboard-state"><strong>••••</strong><p>${esc(t('dashHidden'))}</p></div>`;
    let html='';
    if(['W06','W08'].includes(w.type)){
      html=ring(data.percent,t(reg(w.type).titleKey));
      if(size!=='S') html+=`<p class="dashboard-summary">${esc(t('dashCompletedCount').replace('{done}',dig(data.done??data.completed??0)).replace('{total}',dig(data.total??0)))}</p><p class="dashboard-muted">${esc(t('dashPeriod_'+(w.settings.period||'daily')))}</p>`;
    }else if(w.type==='W09'){
      html=`<strong class="dashboard-money">${esc(data.formattedValue??dig(Number(data.value).toLocaleString('en-US')))}</strong><p>${esc(data.currency==='TOMAN'?t('financeToman'):data.currency||'')}</p>`;
    }else if(w.type==='W11'){
      const label=t('dashCycleDay').replace('{day}',dig(data.cycleDay)).replace('{length}',dig(data.cycleLength));
      html=`<div class="period-wheel-wrap dashboard-cycle-wheel" role="img" aria-label="${attr(data.phaseLabel + ' · ' + label)}">
        ${periodCycleWheelSvg(data.cycleLength,data.segments,data.cycleDay - 1,false)}
        <div class="period-wheel-center" aria-hidden="true"><span class="period-center-main">${esc(data.phaseLabel)}</span><span class="period-center-sub">${esc(label)}</span></div>
      </div>`;
    }else{
      const rows=(data.rows||[]).slice(0,size==='S'?1:size==='M'?3:8);
      html=`<ul class="dashboard-rows">${rows.map((row,i)=>`<li><button type="button" class="dashboard-row" data-dash="open-row" data-id="${attr(w.id)}" data-row="${i}"><span class="dashboard-row-title">${esc(row.title||'')}</span>${rowMeta(row,w)?`<small>${esc(rowMeta(row,w))}</small>`:''}${row.percent!=null?`<progress max="100" value="${Math.max(0,Math.min(100,Number(row.percent)||0))}" aria-label="${attr(row.title)}"></progress>`:''}</button></li>`).join('')}</ul>`;
    }
    return html;
  }
  function renderLibrary(current){
    const selected=new Set(current.widgets.map(w=>w.type));
    const rows=DashboardModel.registry.filter(w=>(category==='all'||w.category===category)&&(!query||(t(w.titleKey)+' '+t(w.descriptionKey)).toLocaleLowerCase().includes(query.toLocaleLowerCase())));
    return `<section class="dashboard-library" aria-label="${attr(t('dashLibrary'))}"><div class="dashboard-section-heading"><label class="dashboard-search"><span class="dashboard-sr-only">${esc(t('dashSearch'))}</span><input type="search" data-dash-search placeholder="${attr(t('dashSearch'))}" value="${attr(query)}" autocomplete="off"></label><button type="button" class="dashboard-edit-icon" data-dash="close-library" aria-label="${attr(t('dashClose'))}">${closeIcon}</button></div><div class="dashboard-library-grid">${rows.map(w=>{
      const added=selected.has(w.type),can=available(w),title=t(w.titleKey);
      const label=t(added?'dashRemove':can?'dashAddWidget':'dashSourceDisabled')+' · '+title;
      return `<article class="dashboard-library-card"><img class="dashboard-library-image" src="../assets/img/widget-previews/${w.type.toLowerCase()}.webp" width="176" height="112" loading="lazy" decoding="async" alt=""><h4>${esc(title)}</h4><button type="button" class="dashboard-library-toggle" data-dash="toggle-library-widget" data-type="${w.type}" aria-pressed="${added}" aria-label="${attr(label)}" ${added||can?'':'disabled'}>${addIcon}</button></article>`;
    }).join('')}</div>${rows.length?'':`<p class="dashboard-state">${esc(t('dashNoResults'))}</p>`}</section>`;
  }
  function undoControl(){
    const elapsed=Math.max(0,Math.min(6000,6000-(undoDeadline-Date.now())));
    return `<button type="button" data-dash="undo" class="dashboard-undo" style="--undo-elapsed:-${elapsed}ms"><svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="18" pathLength="100"/></svg><span>${esc(t('dashUndo'))}</span></button>`;
  }
  function renderDashboard(){
    document.querySelectorAll('body > .dashboard-dock').forEach(el=>el.remove());
    account();const current=doc();lastDevice=device();
    const editing=!!draft,layoutScope=editing?scope:device(),cols=editing?editingColumns():viewColumns(layoutScope);
    lastColumns=cols;
    const placements=DashboardModel.layout(current,layoutScope,cols).sort((a,b)=>a.y-b.y||a.x-b.x);
    schedule(mountDock);
    return `<section class="main-dashboard ${editing?'dashboard-editing':''} ${pref('widgetFrames')?'owner-widget-frames':''}" dir="${lang()==='fa'?'rtl':'ltr'}" data-dashboard-owner="${attr(user())}"><header class="dashboard-section-heading"><div><h2>${esc(t('mainDashboardDesktop'))}</h2>${editing?`<p class="dashboard-muted">${esc(t('dashLauncherHint'))}</p>`:''}</div><div class="dashboard-actions">${editing?`<button type="button" class="dashboard-edit-icon" data-dash="cancel" aria-label="${attr(t('dashCancel'))}">${closeIcon}</button><button type="button" class="dashboard-edit-icon" data-dash="library" aria-label="${attr(t('dashAddWidget'))}">${addIcon}</button><button type="button" class="dashboard-edit-icon" data-dash="reset-draft" aria-label="${attr(t('dashReset'))}">${resetIcon}</button>`:shareAction()+button('edit','dashEdit')}</div></header>${!navigator.onLine?`<p role="status" class="dashboard-muted">${esc(t('dashOffline'))}</p>`:''}${editing?`<label class="dashboard-muted dashboard-frame-option"><input type="checkbox" data-dash="frames" ${draftFrames?'checked':''}> ${esc(t('prefWidgetFrames'))}</label><p id="dashboard-keyboard-hint" class="dashboard-sr-only">${esc(t('dashKeyboardHint'))}</p>`:''}${library?renderLibrary(current):''}<div class="dashboard-grid" style="--dashboard-columns:${cols}" aria-label="${attr(t('mainDashboardDesktop'))}">${placements.map(pos=>{
      const w=current.widgets.find(w=>w.id===pos.id);if(!w)return '';const def=reg(w.type),size=pos.size||(pos.h===2?'L':pos.w===1?'S':'M'),collapsed=!editing&&pref('widgetSourceTitles')&&!pref('widgetFrames')&&w.settings.collapsed;
      return `<article class="dashboard-widget ${['W09','W10','W12','W13'].includes(w.type)?'dashboard-widget-capsule':''} ${(editing?draftFrames:pref('widgetFrames'))?'owner-framed':''} ${collapsed?'owner-collapsed':''}" data-widget-type="${w.type}" data-widget-size="${size}" data-widget-id="${attr(w.id)}" aria-label="${attr(t(def.titleKey))}" ${editing?'tabindex="0" aria-describedby="dashboard-keyboard-hint"':''} style="grid-column:${pos.x+1} / span ${pos.w};grid-row:${pos.y+1} / span ${pos.h}">${editing||pref('widgetFrames')&&!['W09','W10','W12','W13'].includes(w.type)?`<header class="dashboard-widget-header"><span class="dashboard-widget-title">${esc(t(def.titleKey))}</span></header>`:pref('widgetSourceTitles')&&!pref('widgetFrames')?`<header class="dashboard-widget-source"><button type="button" data-dash="collapse" data-id="${attr(w.id)}" aria-expanded="${!w.settings.collapsed}">${esc(t(def.desk))}${ICONS.chevronDown}</button></header>`:''}<div class="dashboard-widget-body" ${editing?'inert':''} ${collapsed?'hidden':''}>${content(w,size)}</div>${editing?['left','right','top','bottom'].map(edge=>`<span class="dashboard-resize dashboard-resize-${edge}" data-dash-edge="${edge}" aria-hidden="true"></span>`).join(''):''}</article>`;
    }).join('')}</div>${!current.widgets.length?`<div class="dashboard-state"><p>${esc(t('dashEmptyDashboard'))}</p>${editing?'':button('edit','dashAddWidget')}</div>`:''}<p class="dashboard-announcement" role="status" aria-live="polite"></p>${editing?`<div class="dashboard-dock" data-dashboard-owner="${attr(user())}" dir="${lang()==='fa'?'rtl':'ltr'}"><button type="button" class="dashboard-save" data-dash="save">${esc(t('dashSave'))}</button><div class="dashboard-delete" role="status"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path class="dashboard-bin-lid" d="M3 6h18M9 6V3h6v3"/><path d="m5 7 1.5 14h11L19 7M10 10v7m4-7v7"/></svg><span class="dashboard-sr-only">${esc(t('dashDeleteDrop'))}</span></div>${undo?undoControl():''}</div>`:''}</section>`;
  }
  function mountDock(){
    const node=document.querySelector('.main-dashboard'),panel=node?.closest('.desktop-pane')||document.getElementById('page-menu'),dock=node?.querySelector('.dashboard-dock');
    if(dock){document.querySelectorAll('body > .dashboard-dock').forEach(el=>el.remove());document.body.appendChild(dock);}
    const grid=node?.querySelector('.dashboard-grid');
    if(grid&&draft){const gap=parseFloat(getComputedStyle(grid).columnGap)||0;grid.style.setProperty('--dashboard-row',((grid.clientWidth-gap*(editingColumns()-1))/editingColumns())+'px');}
    const live=document.querySelector('body > .dashboard-dock');
    document.getElementById('device')?.classList.toggle('dashboard-dock-active',!!live);
    if(!live)return;
    if(!draft||!node||!panel||!(pref('profileAsDesk')&&!state.menuPanelOpen&&deskKeys()[state.activeDesktopIndex]==='profile'||state.menuPanelOpen&&state.menuSubView==='profile')||live.dataset.dashboardOwner!==user()){live.remove();document.getElementById('device')?.classList.remove('dashboard-dock-active');cancelGesture();return;}
    const rect=panel.getBoundingClientRect(),toolbar=document.getElementById('toolbar-pill')?.getBoundingClientRect(),space=parseFloat(getComputedStyle(live).getPropertyValue('--space-5'))||20;
    const width=Math.max(0,Math.min(Math.max(toolbar?.width||0,toolbar?.height||0)||192,rect.width-space*2));
    if(toolbar?.width && toolbar?.height && toolbar.width>=toolbar.height){
      Object.assign(live.style,{left:toolbar.left+'px',right:'auto',width:toolbar.width+'px',height:toolbar.height+'px',bottom:(innerHeight-toolbar.bottom)+'px',maxWidth:'none'});
      return;
    }
    live.style.left=(rect.left+(rect.width-width)/2)+'px';live.style.right='auto';live.style.width=width+'px';live.style.maxWidth='none';live.style.height=(Math.min(toolbar?.width||48,toolbar?.height||48))+'px';live.style.bottom=Math.max(space,window.innerHeight-rect.bottom+space)+'px';
  }
  schedule(()=>{
    const host=document.getElementById('device');if(!host)return;
    let queued=false;new MutationObserver(()=>{if(queued)return;queued=true;requestAnimationFrame(()=>{queued=false;mountDock();if(drag&&!validGesture())cancelGesture();});}).observe(host,{childList:true,subtree:true,attributes:true,attributeFilter:['class']});
  });

  async function handle(action,el){
    account();if(state.guest){requireAccount();return;}
    const id=el.dataset.id,type=el.dataset.type;
    if(['recommended','choose','empty'].includes(action)){start(action);return;}
    if(action==='source-add'){openLibrary(el.dataset.desk);return;}
    if(action==='frames'){draftFrames=el.checked;rerender();return;}
    if(action==='collapse'&&id){
      const current=doc().widgets.find(w=>w.id===id);if(!current)return;
      const closed=!current.settings.collapsed,caller=user(),body=el.closest('.dashboard-widget')?.querySelector('.dashboard-widget-body');
      const complete=()=>{if(caller!==user()||draft)return;const next=doc();next.widgets=next.widgets.map(w=>w.id===id?{...w,settings:{...w.settings,collapsed:closed}}:w);persist(next);rerender();};
      if(closed&&body?.animate&&!matchMedia('(prefers-reduced-motion: reduce)').matches){el.disabled=true;body.animate([{opacity:1,transform:'translateY(0)'},{opacity:0,transform:'translateY(-6px)'}],{duration:140,fill:'forwards'}).finished.then(complete,complete);}else complete();return;
    }
    if(action==='edit'){
      const enter=()=>{begin();rerender('[data-dash="cancel"]');};
      if(!el.animate||matchMedia('(prefers-reduced-motion: reduce)').matches){enter();return;}
      if(el.disabled)return;
      el.disabled=true;
      const distance=Math.max(16,el.closest('.dashboard-actions').getBoundingClientRect().right-el.getBoundingClientRect().right);
      el.animate([{transform:'none',opacity:1},{transform:`translateX(${distance}px)`,opacity:0}],{duration:180,easing:'ease-in'}).finished.then(()=>{if(el.isConnected)enter();},()=>{el.disabled=false;});
      return;
    }
    if(action==='save'){
      if(!draft||drag||keyboard)return;
      const remote=DashboardModel.normalize(state.settings.prefs?.mainDashboard);
      const merged=typeof Cloud.mergeMainDashboard==='function'?Cloud.mergeMainDashboard(base,draft,remote):draft;
      state.settings.prefs={...state.settings.prefs,widgetFrames:!!draftFrames};
      persist(merged);clearDraft();rerender('[data-dash="edit"]');return;
    }
    if(action==='cancel'){clearDraft();rerender('[data-dash="edit"]');return;}
    if(action==='open-source'){DashboardData.open(type);return;}
    if(action==='finance-eye'){FinanceDesk.toggleAmounts(el);return;}
    const w=doc().widgets.find(w=>w.id===id);
    if(action==='open-row'&&w){const placement=DashboardModel.layout(doc(),device(),viewColumns(device())).find(p=>p.id===id);const data=DashboardData.get(w.type,w.settings,placement?.size||'M');const row=data.rows?.[Number(el.dataset.row)];if(row)DashboardData.open(w.type,row);return;}
    if(['mask','reveal'].includes(action)&&w){const next=doc();next.widgets=next.widgets.map(item=>item.id===id?{...item,settings:{...item.settings,hidden:action==='mask'}}:item);persist(next);rerender();return;}
    if(!draft)return;
    if(action==='library'){library=!library;rerender(library?'[data-dash="close-library"]':'[data-dash="library"]');return;}
    if(action==='reset-draft'){
      const current=draft;
      if(await appConfirm(t('dashRestoreConfirm'),t('dashReset')) && draft===current && owner===user()){
        draftFrames=!!pref('widgetFrames');change(DashboardModel.normalize(base));
      }
      return;
    }
    if(action==='close-library'){library=false;rerender('[data-dash="library"]');return;}
    if(action==='category'){category=el.dataset.category;rerender();return;}
    if(action==='toggle-library-widget'){
      const existing=draft.widgets.find(item=>item.type===type);
      const animate=!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      const paint=button=>({backgroundColor:getComputedStyle(button).backgroundColor,color:getComputedStyle(button).color});
      const previousPaint=animate?paint(el):null;
      if(existing) removeWidget(existing.id);
      else if(reg(type)&&available(reg(type))) change(DashboardModel.add(draft,type));
      const toggle=document.querySelector(`[data-dash="toggle-library-widget"][data-type="${CSS.escape(type)}"]`);
      toggle?.focus({preventScroll:true});
      if(toggle&&animate){
        const timing={duration:200,easing:'ease-out'};
        toggle.animate?.([previousPaint,paint(toggle)],timing);
        toggle.querySelector('svg')?.animate?.([{transform:`rotate(${existing?45:0}deg)`},{transform:`rotate(${existing?0:45}deg)`}],timing);
      }
      return;
    }
    if(action==='remove'){removeWidget(id);return;}
    if(action==='undo'&&undo){const previous=undo;undo=null;clearTimeout(undoTimer);change(previous);return;}
    if(action==='move'){const dir=lang()==='fa'?({left:'right',right:'left'}[el.dataset.dir]||el.dataset.dir):el.dataset.dir;change(DashboardModel.move(draft,id,scope,dir,editingColumns()));return;}
    if(action==='inherit'){change(DashboardModel.reset(draft,scope));return;}
    if(action==='reset'&&window.confirm(t('dashResetConfirm'))){draft=DashboardModel.defaults(['W01','W05','W07','W04'].filter(type=>available(reg(type))));draft.onboardingCompleted=true;change(draft);}
  }
  document.addEventListener('click',e=>{if(draft&&e.target.closest('.dashboard-editing .dashboard-widget')&&!e.target.closest('[data-dash],.dashboard-settings')){e.preventDefault();return;}if(Date.now()<suppressClick&&e.target.closest('.dashboard-widget')){e.preventDefault();e.stopImmediatePropagation();return;}const el=e.target.closest('[data-dash]');if(!el)return;e.preventDefault();handle(el.dataset.dash,el);});
  document.addEventListener('change',e=>{
    if(e.target.id==='dashboard-default-desk'){setPref('mainDesk',e.target.value);return;}
    account();const el=e.target;if(!draft)return;
    if(el.matches('[data-dash-scope]')){scope=el.value;rerender();return;}
    if(el.matches('[data-dash-size]')){change(DashboardModel.resize(draft,el.dataset.id,scope,el.value,editingColumns()));return;}
    if(el.matches('[data-dash-setting]')){const key=el.dataset.dashSetting;draft.widgets=draft.widgets.map(w=>w.id===el.dataset.id?{...w,settings:{...w.settings,[key]:el.type==='checkbox'?el.checked:el.value}}:w);change(DashboardModel.normalize(draft));}
  });
  document.addEventListener('input',e=>{if(!e.target.matches('[data-dash-search]'))return;query=e.target.value;const pos=e.target.selectionStart;rerender('[data-dash-search]');const input=document.querySelector('[data-dash-search]');try{input.setSelectionRange(pos,pos);}catch(err){} });
  function removeWidget(id,fromRect){
    if(!draft)return;
    const card=document.querySelector(`[data-widget-id="${CSS.escape(id)}"]`),dock=document.querySelector('.dashboard-dock');
    const target=dock?.getBoundingClientRect(),rect=fromRect||card?.getBoundingClientRect();
    if(card&&rect?.width&&target&&!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches){
      const ghost=card.cloneNode(true);ghost.className='dashboard-delete-ghost';ghost.removeAttribute('data-widget-id');ghost.removeAttribute('data-widget-type');ghost.setAttribute('aria-hidden','true');ghost.inert=true;
      ghost.querySelectorAll('[id]').forEach(el=>el.removeAttribute('id'));
      Object.assign(ghost.style,{left:rect.left+'px',top:rect.top+'px',width:rect.width+'px',height:rect.height+'px',direction:lang()==='fa'?'rtl':'ltr'});document.body.appendChild(ghost);
      const lift=fromRect?parseFloat(getComputedStyle(dock).getPropertyValue('--space-3'))||0:0;
      if(ghost.animate){const animation=ghost.animate([{transform:'translate(0,0) scale(1)',opacity:.9},{transform:`translate(${target.x+target.width/2-rect.x-rect.width/2}px,${target.y+target.height/2-rect.y-rect.height/2-lift}px) scale(.05)`,opacity:0}],{duration:280,easing:'cubic-bezier(.4,0,.8,.4)',fill:'forwards'});animation.finished.then(()=>ghost.remove(),()=>ghost.remove());}else ghost.remove();
    }undo=DashboardModel.normalize(draft);undoDeadline=Date.now()+6000;clearTimeout(undoTimer);
    undoTimer=setTimeout(()=>{undo=null;document.querySelector('.dashboard-undo')?.remove();},6000);
    change(DashboardModel.remove(draft,id));
    if(fromRect){
      mountDock();
      const activeDock=document.querySelector('.dashboard-dock');
      activeDock?.classList.add('is-absorbing');
      setTimeout(()=>activeDock?.classList.remove('is-absorbing'),280);
    }
    document.querySelector('.dashboard-editing [data-widget-id], [data-dash="library"]')?.focus({preventScroll:true});
  }
  function dockMode(active,over=false){
    const dock=document.querySelector('.dashboard-dock');dock?.classList.toggle('is-dragging',active);dock?.classList.toggle('is-over',over);
  }
  function overDock(x,y){const r=document.querySelector('.dashboard-dock .dashboard-delete')?.getBoundingClientRect();return !!r&&r.width>0&&x>=r.left&&x<=r.right&&y>=r.top&&y<=r.bottom;}
  function cancelHold(){if(hold){clearTimeout(hold.timer);hold=null;}}
  function cancelGesture(){
    cancelHold();if(drag){cancelAnimationFrame(drag.frame);drag.card.closest('.dashboard-grid')?.classList.remove('dashboard-grid-moving');drag.card.style.transform='';drag.card.style.transformOrigin='';drag.card.classList.remove('dashboard-dragging','dashboard-resizing');try{drag.card.releasePointerCapture(drag.pointer);}catch(e){}drag=null;}dockMode(false);
  }
  function validGesture(){return !!draft&&owner===user()&&!state.guest&&(pref('profileAsDesk')&&!state.menuPanelOpen&&deskKeys()[state.activeDesktopIndex]==='profile'||state.menuPanelOpen&&state.menuSubView==='profile')&&drag?.card.isConnected;}
  function scrollFrame(){
    if(!drag)return;if(!validGesture()){cancelGesture();return;}
    if(!drag.edge){
      const panel=drag.panel,r=drag.panelRect,edge=64;
      const delta=drag.cy<r.top+edge?-Math.ceil((r.top+edge-drag.cy)/6):drag.cy>r.bottom-edge?Math.ceil((drag.cy-r.bottom+edge)/6):0;
      if(delta)panel.scrollTop+=Math.max(-18,Math.min(18,delta));
      paintDrag();
    }
    drag.frame=requestAnimationFrame(scrollFrame);
  }
  function paintDrag(){
    if(!drag)return;
    const over=overDock(drag.cx,drag.cy);
    drag.card.style.transform=`translate(${drag.cx-drag.x}px,${drag.cy-drag.y+drag.panel.scrollTop-drag.scrollTop}px)`;
    dockMode(true,over);
    const grid=drag.card.closest('.dashboard-grid');
    grid?.classList.toggle('dashboard-grid-moving',!over);
    if(!grid || over)return;
    const rect=grid.getBoundingClientRect(),css=getComputedStyle(grid),cols=editingColumns();
    const gap=parseFloat(css.columnGap)||0,cell=(rect.width+gap)/cols,row=parseFloat(css.gridAutoRows)+gap;
    if(!(cell>0&&row>0))return;
    const left=drag.rect.left+drag.cx-drag.x;
    const start=lang()==='fa'?rect.right-(left+drag.rect.width):left-rect.left;
    const x=Math.max(0,Math.round(start/cell)),y=Math.max(0,Math.round((drag.cy-(drag.y-drag.rect.top)-rect.top)/row));
    if(drag.target===x+':'+y)return;
    drag.target=x+':'+y;
    const placement=DashboardModel.layout(drag.snapshot,scope,cols).find(p=>p.id===drag.id);
    if(!placement)return;
    const preview=DashboardModel.place(drag.snapshot,drag.id,scope,x,y,placement.size,cols);
    const before=widgetRects();
    DashboardModel.layout(preview,scope,cols).forEach(p=>{
      if(p.id===drag.id)return;
      const card=grid.querySelector(`[data-widget-id="${CSS.escape(p.id)}"]`);
      if(!card)return;
      card.style.gridColumn=`${p.x+1} / span ${p.w}`;
      card.style.gridRow=`${p.y+1} / span ${p.h}`;
    });
    animateWidgetPositions(before);
  }
  function activateGesture(pending){
    hold=null;if(!draft||owner!==user()||!pending.card.isConnected)return;
    const panel=document.querySelector('.profile-desk')?.closest('.desktop-pane')||document.getElementById('page-menu');
    if(!panel)return;
    drag={...pending,cx:pending.x,cy:pending.y,rect:pending.card.getBoundingClientRect(),panel,panelRect:panel.getBoundingClientRect(),scrollTop:panel.scrollTop,snapshot:DashboardModel.normalize(draft)};
    drag.card.closest('.dashboard-grid')?.classList.toggle('dashboard-grid-moving',!drag.edge);
    drag.card.classList.add(drag.edge?'dashboard-resizing':'dashboard-dragging');
    try{drag.card.setPointerCapture(drag.pointer);}catch(e){}
    suppressClick=Date.now()+700;dockMode(!drag.edge);drag.frame=requestAnimationFrame(scrollFrame);
  }
  document.addEventListener('pointerdown',e=>{
    const card=e.target.closest('.dashboard-editing .dashboard-widget');if(!card||!draft||e.button!==0||drag)return;
    if(e.target.closest('button,input,select,textarea,a,label,.dashboard-settings'))return;
    const edge=e.target.closest('[data-dash-edge]')?.dataset.dashEdge;
    const pending={id:card.dataset.widgetId,pointer:e.pointerId,x:e.clientX,y:e.clientY,card,edge};
    if(edge){e.preventDefault();e.stopPropagation();activateGesture(pending);return;}
    cancelHold();hold={...pending,timer:setTimeout(()=>activateGesture(pending),420)};
  });
  document.addEventListener('pointermove',e=>{
    if(hold&&hold.pointer===e.pointerId&&Math.hypot(e.clientX-hold.x,e.clientY-hold.y)>8)cancelHold();
    if(!drag||drag.pointer!==e.pointerId)return;if(!validGesture()){cancelGesture();return;}
    e.preventDefault();e.stopPropagation();drag.cx=e.clientX;drag.cy=e.clientY;
    if(drag.edge){
      const grid=drag.card.closest('.dashboard-grid'),r=grid.getBoundingClientRect(),gap=parseFloat(getComputedStyle(grid).columnGap)||0,cols=editingColumns(),cell=(r.width+gap)/cols;
      const pos=DashboardModel.layout(drag.snapshot,scope,editingColumns()).find(p=>p.id===drag.id),sizes=reg(draft.widgets.find(w=>w.id===drag.id).type).sizes;
      const dx=(e.clientX-drag.x)*(drag.edge==='right'?1:-1),dy=(e.clientY-drag.y)*(drag.edge==='top'?-1:1),threshold=Math.max(32,Math.min(64,cell*.3));
      if(!drag.axis&&Math.max(Math.abs(dx),Math.abs(dy))>3)drag.axis=['top','bottom'].includes(drag.edge)?'y':'x';
      if(!pos||!sizes)return;
      const vertical=drag.axis==='y';
      const canGrow=vertical?sizes.includes('L')&&pos.h===1:pos.w===1&&sizes.some(key=>key!=='S');
      const canShrink=vertical?pos.h>1:pos.w>1&&sizes.includes('S');
      const travel=vertical?dy:dx;
      const stretch=Math.max(canShrink?-cell:0,Math.min(canGrow?cell:0,travel))*.85;
      const scale=1+stretch/(vertical?drag.rect.height:drag.rect.width);
      drag.card.style.transformOrigin={left:'right center',right:'left center',top:'center bottom',bottom:'center top'}[drag.edge];
      drag.card.style.transform=vertical?`scaleY(${scale})`:`scaleX(${scale})`;
      let size=pos.size;
      if(drag.axis==='x'){
        if(dx<-threshold&&sizes.includes('S'))size='S';
        else if(dx>threshold&&pos.w===1)size=sizes.includes('M')?'M':sizes[sizes.length-1];
      }else if(drag.axis==='y'){
        if(dy>threshold&&sizes.includes('L'))size='L';
        else if(dy<-threshold&&pos.h>1)size=sizes.includes('M')?'M':sizes[0];
      }
      if(drag.targetSize===size)return;
      drag.targetSize=size;
      const edge=drag.edge==='top'?'top':drag.edge===(lang()==='fa'?'right':'left')?'start':undefined;
      draft=DashboardModel.resize(drag.snapshot,drag.id,scope,size,cols,edge);
      const before=widgetRects();before.delete(drag.id);
      DashboardModel.layout(draft,scope,cols).forEach(p=>{
        const el=grid.querySelector(`[data-widget-id="${CSS.escape(p.id)}"]`);
        if(!el||p.id===drag.id)return;
        el.style.gridColumn=`${p.x+1} / span ${p.w}`;
        el.style.gridRow=`${p.y+1} / span ${p.h}`;
      });
      animateWidgetPositions(before);
    }else paintDrag();
  },{passive:false,capture:true});
  document.addEventListener('touchmove',e=>{if(drag){e.preventDefault();e.stopPropagation();}},{passive:false,capture:true});
  document.addEventListener('scroll',()=>{if(hold)cancelHold();},true);
  function finishDrag(e,cancel){
    if(hold?.pointer===e.pointerId)cancelHold();if(!drag||drag.pointer!==e.pointerId)return;
    const d=drag,valid=validGesture(),remove=!d.edge&&overDock(e.clientX,e.clientY),fromRect=drag.card.getBoundingClientRect();
    const before=d.edge?widgetRects():null;
    cancelGesture();suppressClick=Date.now()+500;
    if(!valid)return;if(cancel){draft=d.snapshot;rememberDraft();rerender();return;}
    if(remove){removeWidget(d.id,fromRect);return;}
    if(d.edge){change(draft,before);return;}
    const grid=d.card.closest('.dashboard-grid'),rect=grid.getBoundingClientRect(),styles=getComputedStyle(grid),gap=parseFloat(styles.columnGap)||0,cell=(rect.width+gap)/editingColumns(),row=parseFloat(styles.gridAutoRows)+gap;
    const pos=DashboardModel.layout(draft,scope,editingColumns()).find(p=>p.id===d.id);
    const physicalLeft=d.rect.left+e.clientX-d.x,logicalLeft=lang()==='fa'?rect.right-(physicalLeft+d.rect.width):physicalLeft-rect.left;
    change(DashboardModel.place(draft,d.id,scope,Math.max(0,Math.round(logicalLeft/cell)),Math.max(0,Math.round((e.clientY-(d.y-d.rect.top)-rect.top)/row)),pos?.size||'M',editingColumns()));
  }
  document.addEventListener('pointerup',e=>finishDrag(e,false),true);document.addEventListener('pointercancel',e=>finishDrag(e,true),true);
  document.addEventListener('keydown',e=>{
    if(e.key==='Escape'){
      if(drag){const before=drag.snapshot;cancelGesture();draft=before;rememberDraft();rerender();e.preventDefault();return;}
      if(keyboard){draft=keyboard.snapshot;const id=keyboard.id;keyboard=null;dockMode(false);rememberDraft();rerender(`[data-widget-id="${CSS.escape(id)}"]`);e.preventDefault();return;}
      if(library){library=false;rerender('[data-dash="library"]');return;}
      if(draft){clearDraft();rerender('[data-dash="edit"]');return;}
    }
    const card=e.target.closest('.dashboard-editing [data-widget-id]');if(!card||e.target!==card||!draft)return;
    const id=card.dataset.widgetId;
    if(e.key===' '){e.preventDefault();keyboard=keyboard?null:{id,snapshot:DashboardModel.normalize(draft)};card.classList.toggle('dashboard-picked',!!keyboard);dockMode(!!keyboard);return;}
    if(e.key==='Delete'||e.key==='Backspace'){e.preventDefault();keyboard=null;dockMode(false);removeWidget(id);return;}
    if(!keyboard||keyboard.id!==id)return;
    const dirs={ArrowLeft:lang()==='fa'?'right':'left',ArrowRight:lang()==='fa'?'left':'right',ArrowUp:'up',ArrowDown:'down'};
    if(!dirs[e.key])return;e.preventDefault();
    if(e.shiftKey){const w=draft.widgets.find(w=>w.id===id),sizes=reg(w.type).sizes,pos=DashboardModel.layout(draft,scope,editingColumns()).find(p=>p.id===id),delta=['ArrowRight','ArrowUp'].includes(e.key)?1:-1;draft=DashboardModel.resize(draft,id,scope,sizes[Math.max(0,Math.min(sizes.length-1,sizes.indexOf(pos.size)+delta))],editingColumns());}
    else draft=DashboardModel.move(draft,id,scope,dirs[e.key],editingColumns());
    rememberDraft();rerender(`[data-widget-id="${CSS.escape(id)}"]`);requestAnimationFrame(()=>{document.querySelector(`[data-widget-id="${CSS.escape(id)}"]`)?.classList.add('dashboard-picked');dockMode(true);});
  });
  window.addEventListener('blur',()=>{if(drag){const previous=drag.snapshot;cancelGesture();draft=previous;rememberDraft();rerender();}else cancelHold();});
  window.addEventListener('resize',()=>{mountDock();if(drag){const before=drag.snapshot;cancelGesture();draft=before;}clearTimeout(refreshTimer);refreshTimer=setTimeout(()=>{if(lastDevice&&(device()!==lastDevice||(draft?editingColumns():viewColumns(device()))!==lastColumns))rerender();},150);});
  // Source checkboxes/counters patch their DOM in place; refresh the dashboard alone on the next frame.
  function refresh(){
    const node=document.querySelector('.main-dashboard');if(!node||draft||state.guest)return;
    account();const current=doc();
    DashboardModel.layout(current,device(),viewColumns(device())).forEach(pos=>{
      const w=current.widgets.find(item=>item.id===pos.id),card=[...node.querySelectorAll('[data-widget-id]')].find(card=>card.dataset.widgetId===pos.id),body=card?.querySelector('.dashboard-widget-body');
      if(body&&w){const html=content(w,pos.size);if(body.innerHTML!==html)body.innerHTML=html;}
    });
    if(typeof decorateMoneyUnits==='function')decorateMoneyUnits(node);
  }
  document.addEventListener('click',e=>{if(e.target.closest('[data-action], [data-tracker], .task-check, .habit-check'))requestAnimationFrame(refresh);});
  function restoreDefault(){
    const aliases={occasions:'occasionsDesktop',habits:'habitsDesktop',finance:'financeDesktop',period:'periodDesktop',university:'universityDesktop'};
    const key=state.settings.prefs?.mainDesk||(pref('profileAsDesk')?'profile':'planning');
    if(['dashboard','profile'].includes(key)){
      if(!state.guest){state.menuSubView=pref('profileAsDesk')?null:'profile';state.menuPanelOpen=!pref('profileAsDesk');state.activeDesktopIndex=0;}
      return;
    }
    const i=deskKeys().indexOf(aliases[key]||key);if(i>=0)state.activeDesktopIndex=i;
  }
  function ensureDefault(){
    if(state.guest){defaultOwner=null;return;}
    if(defaultOwner!==user()){restoreDefault();defaultOwner=user();}
  }
  return {render:renderDashboard,sourceAction,widgetEnabled,toggleWidget,deskWidgetEnabled,toggleDeskWidget,openLibrary,refresh,device,restoreDefault,ensureDefault};
})();
