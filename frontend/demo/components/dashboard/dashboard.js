/* Profile widgets own display preferences only. Existing storage/API names remain compatible. */
const MainDashboard = (() => {
  let draft = null, owner = null, library = false, category = 'all', query = '', settingsId = null, scope = 'shared', base = null;
  let drag = null, lastDevice = '', lastColumns = null, refreshTimer = null, defaultOwner = null;
  const devices = ['shared','mobile','tablet','desktop'];
  const device = () => window.innerWidth < 600 ? 'mobile' : window.innerWidth < 960 ? 'tablet' : 'desktop';
  const columns = key => ({shared:6,mobile:2,tablet:4,desktop:6})[key] || 6;
  function viewColumns(key){
    const panel=document.getElementById('page-menu');
    const style=panel?getComputedStyle(panel):null;
    const width=panel?panel.clientWidth-(parseFloat(style.paddingLeft)||0)-(parseFloat(style.paddingRight)||0):window.innerWidth;
    return Math.min(columns(key),width>=960?6:width>=600?4:2);
  }
  const editingColumns = () => viewColumns(scope === 'shared' ? device() : scope);
  const user = () => String(state.profile.userId || '');
  const esc = value => escapeHtml(String(value == null ? '' : value));
  const attr = value => escapeAttr(String(value == null ? '' : value));
  const reg = type => DashboardModel.registry.find(w => w.type === type);
  function account(){
    if(owner === user()) return;
    owner = user(); draft = null; base = null; library = false; settingsId = null; scope = 'shared';
    migrateProfileSelection();
  }
  function migrateProfileSelection(){
    const saved=state.settings.prefs?.mainDashboard;
    if(state.guest || saved?.onboardingCompleted || saved?.widgets?.length)return;
    let legacy=null;
    try{legacy=JSON.parse(localStorage.getItem('tj-profile-widgets:'+user()) || 'null');}catch(e){}
    if(!Array.isArray(legacy))return;
    const types={occasionsDesktop:'W01',planning:'W06',habitsDesktop:'W08',financeDesktop:'W09',periodDesktop:'W11'};
    const next=DashboardModel.defaults(legacy.map(key=>types[key]).filter(Boolean));
    persist(next);
  }
  function doc(){ account(); return draft || DashboardModel.normalize(state.settings.prefs?.mainDashboard); }
  function available(w){ return !state.guest && deskKeys().includes(w.desk); }
  function button(action,label,extra='',cls='btn btn-outline btn-small'){
    if(action==='edit'&&label==='dashEdit')return `<button type="button" class="dashboard-edit-icon" data-dash="edit" aria-label="${attr(t(label))}" title="${attr(t(label))}">${ICONS.pencilIcon}</button>`;
    if(action==='settings'||action==='remove')return `<button type="button" class="dashboard-widget-icon" data-dash="${action}" ${extra} aria-label="${attr(t(label))}" title="${attr(t(label))}">${(action==='settings'?ICONS.gearIcon:ICONS.trash).replace('<svg ','<svg aria-hidden="true" ')}</button>`;
    return `<button type="button" class="${cls}" data-dash="${action}" ${extra}>${esc(t(label))}</button>`;
  }
  function shareAction(){
    return `<button type="button" class="dashboard-edit-icon dashboard-share-icon" data-action="share-card" data-kind="summary" data-id="" aria-label="${attr(t('cardMyDayShare'))}" title="${attr(t('cardMyDayShare'))}">${ICONS.shareIcon}</button>`;
  }
  function rerender(focus){
    if(!focus){
      const active=document.activeElement;
      if(active?.closest('.main-dashboard')){
        const attrs=['data-dash','data-id','data-dir','data-dash-size','data-dash-setting','data-dash-scope','data-dash-drag','data-type','data-category'];
        const parts=attrs.filter(key=>active.hasAttribute(key)).map(key=>`[${key}="${CSS.escape(active.getAttribute(key))}"]`);
        if(parts.length)focus=active.tagName.toLowerCase()+parts.join('');
      }
    }
    render();
    if(focus) document.querySelector(focus)?.focus({preventScroll:true});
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
  function clearDraft(){ try{localStorage.removeItem('tj-dashboard-draft:'+user());}catch(e){} draft=null;base=null;settingsId=null;library=false; }
  function begin(){
    account(); base = DashboardModel.normalize(state.settings.prefs?.mainDashboard);
    let saved = null;
    try{ saved=JSON.parse(localStorage.getItem('tj-dashboard-draft:'+user()) || 'null'); }catch(e){}
    draft = saved ? DashboardModel.normalize(saved) : DashboardModel.normalize(base);
    scope='shared';
  }
  function change(next){ draft=next;rememberDraft();rerender();const status=document.querySelector('.dashboard-announcement');if(status)status.textContent=t('dashLayoutUpdated'); }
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
    draft.onboardingCompleted=true;library=true;query='';settingsId=null;
    category=DashboardModel.registry.find(w=>w.desk===desk)?.category || 'all';
    state.menuPanelOpen=true;state.menuSubView='profile';state.navExpanded=false;
    rerender('[data-dash-search]');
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

  function settings(w){
    const def=reg(w.type),s=w.settings||{};
    let fields=`<label><input type="checkbox" data-dash-setting="details" data-id="${attr(w.id)}" ${s.details!==false?'checked':''}> ${esc(t('dashDetails'))}</label>`;
    if(['W06','W08'].includes(w.type)) fields+=`<label>${esc(t('dashPeriod'))}<select data-dash-setting="period" data-id="${attr(w.id)}">${['daily','weekly','monthly'].map(k=>`<option value="${k}" ${s.period===k?'selected':''}>${esc(t('dashPeriod_'+k))}</option>`).join('')}</select></label>`;
    if(w.type==='W04') fields+=`<label>${esc(t('dashRange'))}<select data-dash-setting="range" data-id="${attr(w.id)}">${['today','tomorrow','week','month','upcoming'].map(k=>`<option value="${k}" ${s.range===k?'selected':''}>${esc(t('dashRange_'+k))}</option>`).join('')}</select></label>`;
    if(def.sensitive) fields+=`<label><input type="checkbox" data-dash-setting="hidden" data-id="${attr(w.id)}" ${s.hidden!==false?'checked':''}> ${esc(t('dashHideSensitive'))}</label>`;
    if(w.type==='W09'){
      const accounts=typeof FinanceDesk.dashboardAccounts==='function'?FinanceDesk.dashboardAccounts():[];
      fields+=`<label>${esc(t('dashAccount'))}<select data-dash-setting="accountId" data-id="${attr(w.id)}"><option value="">${esc(t('dashAllAccounts'))}</option>${accounts.map(a=>`<option value="${attr(a.id)}" ${s.accountId===a.id?'selected':''}>${esc(a.name||a.title)}</option>`).join('')}</select></label>`;
    }
    return `<div class="dashboard-settings" role="group" aria-label="${attr(t(def.titleKey))}">${fields}</div>`;
  }
  function ring(percent,label){
    const valid=percent!==null && percent!==undefined && Number.isFinite(Number(percent));
    const p=valid?Math.max(0,Math.min(100,Number(percent))):0;
    return `<div class="dashboard-ring" role="img" aria-label="${attr(label)}"><svg viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="26"/><circle class="dashboard-ring-progress" cx="32" cy="32" r="26" pathLength="100" stroke-dasharray="${p} 100"/></svg><strong>${valid?esc(dig(Math.round(p)))+'%':'—'}</strong></div>`;
  }
  function rowMeta(row,w){
    const parts=[];
    if(row.days!=null) parts.push(row.days===0?t('dashToday'):t('daysLeft').replace('{n}',dig(row.days)));
    if(row.date && w.settings.details!==false){try{parts.push(dayLabel(parseDateKey(row.date)));}catch(e){}}
    if(row.time) parts.push(row.time+(row.endTime?' – '+row.endTime:''));
    if(row.allDay) parts.push(t('dashAllDay'));
    if(row.target!=null && row.value!=null) parts.push(dig(row.value)+' / '+dig(row.target)+(row.unit?' '+row.unit:''));
    if(row.done!=null) parts.push(t(row.done?'dashDone':'dashPending'));
    return parts.join(' · ') || row.meta || '';
  }
  function financialCapsules(w,data){
    const masked=!!data.masked, money=value=>masked?'••••':dig(Number(value||0).toLocaleString('en-US'))+' '+t('financeToman');
    const eye=`<button type="button" class="finance-amount-toggle" data-dash="${w.settings.hidden!==false?'reveal':'finance-eye'}" data-id="${attr(w.id)}" aria-label="${attr(t(masked?'dashReveal':'dashHide'))}">${masked?ICONS.eyeOff:ICONS.eye}</button>`;
    const arrow='<svg class="finance-debt-chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>';
    if(w.type==='W09')return `<details class="finance-wallet dashboard-wallet"><summary class="finance-summary"><div class="finance-summary-copy"><span>${esc(t('financeWallet'))}</span><div class="finance-balance-line"><strong dir="auto">${esc(money(data.value))}</strong>${eye}</div>${!masked&&data.combinedValue!=null?`<small class="finance-total-with-savings">${esc(t('financeTotalWithSavings'))} · ${esc(money(data.combinedValue))}</small>`:''}</div>${arrow}</summary><div class="dashboard-wallet-accounts">${(data.accounts||[]).map(row=>`<div><span>${esc(row.name)}</span><b dir="auto">${esc(money(row.balance))}</b></div>`).join('')}</div></details>`;
    return `<div class="finance-debt-capsules">${['debt','receivable'].map(kind=>`<details class="finance-debt-capsule"><summary><span class="finance-debt-label">${esc(t('financeEntry'+kind))}</span><strong dir="auto">${esc(money(kind==='debt'?data.debt:data.receivable))}</strong>${arrow}</summary><div class="finance-debt-people">${(data.people||[]).filter(row=>row.kind===kind).length?`<ul>${data.people.filter(row=>row.kind===kind).map(row=>`<li><span>${esc(row.person)}</span><b dir="auto">${esc(money(row.value))}</b></li>`).join('')}</ul>`:`<p class="finance-hint">${esc(masked?t('dashHidden'):t('financeNoDebts'))}</p>`}</div></details>`).join('')}</div>`;
  }
  function content(w,size){
    if(reg(w.type).sensitive && w.settings.hidden!==false) return ['W09','W10'].includes(w.type)?financialCapsules(w,{masked:true}):`<div class="dashboard-state"><strong>••••</strong><p>${esc(t('dashHidden'))}</p>${button('reveal','dashReveal',`data-id="${attr(w.id)}"`)}</div>`;
    let data;
    try{data=DashboardData.get(w.type,w.settings||{},size);}catch(e){data={status:'error'};}
    if(['W09','W10'].includes(w.type)&&['ready','empty'].includes(data?.status))return financialCapsules(w,data);
    if(w.type==='W08'&&['ready','empty'].includes(data?.status)&&typeof renderHabitSummary==='function')return renderHabitSummary(today,'profile-'+w.id,data);
    if(!data || data.status!=='ready'){
      const status=data?.status||'empty';
      return `<div class="dashboard-state" ${status==='loading'?'role="status" aria-busy="true"':''}><p>${esc(t('dashState_'+status))}</p></div>`;
    }
    if(data.masked) return `<div class="dashboard-state"><strong>••••</strong><p>${esc(t('dashHidden'))}</p></div>`;
    let html='';
    if(['W06','W08'].includes(w.type)){
      html=ring(data.percent,t(reg(w.type).titleKey));
      if(size!=='S') html+=`<p class="dashboard-summary">${esc(t('dashCompletedCount').replace('{done}',dig(data.done??data.completed??0)).replace('{total}',dig(data.total??0)))}</p><p class="dashboard-muted">${esc(t('dashPeriod_'+(w.settings.period||'daily')))}</p>`;
    }else if(w.type==='W09'){
      html=`<strong class="dashboard-money">${esc(data.formattedValue??dig(Number(data.value).toLocaleString('en-US')))}</strong><p>${esc(data.currency==='TOMAN'?t('financeToman'):data.currency||'')}</p>`;
    }else if(w.type==='W10'){
      html=`<dl class="dashboard-balances"><dt>${esc(t('dashReceivable'))}</dt><dd>${esc(dig(Number(data.receivable).toLocaleString('en-US')))} ${esc(t('financeToman'))}</dd><dt>${esc(t('dashDebt'))}</dt><dd>${esc(dig(Number(data.debt).toLocaleString('en-US')))} ${esc(t('financeToman'))}</dd></dl>`;
    }else if(w.type==='W11'){
      const length=data.cycleLength,arcs=(data.segments||[]).map(s=>`<circle class="dashboard-cycle-${s.cat}" cx="32" cy="32" r="26" pathLength="100" stroke-dasharray="${s.len/length*100} 100" stroke-dashoffset="${-s.start/length*100}"/>`).join('');
      html=`<div class="dashboard-ring" role="img" aria-label="${attr(t('dashW11'))}"><svg viewBox="0 0 64 64" aria-hidden="true">${arcs}</svg><strong>${esc(dig(data.cycleDay))}</strong></div>`;
      html+=`<p class="dashboard-summary">${esc(t('dashCycleDay').replace('{day}',dig(data.cycleDay??data.day??'—')).replace('{length}',dig(data.cycleLength??'—')))}</p><p>${esc(data.phaseLabel||data.phase||'')}</p><small>${esc(t('dashCycleEstimate'))}</small>`;
    }else{
      const rows=(data.rows||[]).slice(0,size==='S'?1:size==='M'?3:8);
      html=`<ul class="dashboard-rows">${rows.map((row,i)=>`<li><button type="button" class="dashboard-row" data-dash="open-row" data-id="${attr(w.id)}" data-row="${i}"><span class="dashboard-row-title">${esc(row.title||'')}</span>${rowMeta(row,w)?`<small>${esc(rowMeta(row,w))}</small>`:''}${row.percent!=null?`<progress max="100" value="${Math.max(0,Math.min(100,Number(row.percent)||0))}" aria-label="${attr(row.title)}"></progress>`:''}</button></li>`).join('')}</ul>`;
    }
    return html;
  }
  function renderLibrary(current){
    const categories=['all','occasions','tasks','habits','finance','period'];
    const selected=new Set(current.widgets.map(w=>w.type));
    const rows=DashboardModel.registry.filter(w=>(category==='all'||w.category===category)&&(!query||(t(w.titleKey)+' '+t(w.descriptionKey)).toLocaleLowerCase().includes(query.toLocaleLowerCase())));
    return `<section class="dashboard-library" aria-label="${attr(t('dashLibrary'))}"><div class="dashboard-section-heading"><h3>${esc(t('dashLibrary'))}</h3>${button('close-library','dashClose')}</div><label class="dashboard-search">${esc(t('dashSearch'))}<input type="search" data-dash-search value="${attr(query)}" autocomplete="off"></label><div class="dashboard-categories" role="group" aria-label="${attr(t('dashCategory'))}">${categories.map(k=>`<button type="button" class="btn btn-small ${category===k?'btn-primary':'btn-outline'}" data-dash="category" data-category="${k}" aria-pressed="${category===k}">${esc(t('dashCategory_'+k))}</button>`).join('')}</div><div class="dashboard-library-grid">${rows.map(w=>{
      const added=selected.has(w.type),can=available(w);
      return `<article class="dashboard-library-card"><div class="dashboard-preview" aria-hidden="true"><span>${['W06','W08','W11'].includes(w.type)?'◉':w.sensitive?'••••':'▰ ▰ ▰'}</span><small>${esc(w.sizes.join(' · '))}</small></div><h4>${esc(t(w.titleKey))}</h4><p>${esc(t(w.descriptionKey))}</p><small>${esc(t(w.desk))}</small><button type="button" class="btn btn-outline btn-small" data-dash="add" data-type="${w.type}" ${added||!can?'disabled':''}>${esc(t(added?'dashAdded':can?'dashAdd':'dashSourceDisabled'))}</button></article>`;
    }).join('')}</div>${rows.length?'':`<p class="dashboard-state">${esc(t('dashNoResults'))}</p>`}</section>`;
  }
  function renderDashboard(){
    account();const current=doc();lastDevice=device();
    if(!current.onboardingCompleted && !draft) return `<section class="main-dashboard dashboard-onboarding" dir="${lang()==='fa'?'rtl':'ltr'}"><h2>${esc(t('mainDashboardDesktop'))}</h2><p>${esc(t('dashWelcome'))}</p><div class="dashboard-actions">${button('recommended','dashRecommended','','btn btn-primary')}${button('choose','dashChoose')}${button('empty','dashStartEmpty')}</div></section>`;
    const editing=!!draft,layoutScope=editing?scope:device(),cols=editing?editingColumns():viewColumns(layoutScope);
    lastColumns=cols;
    const placements=DashboardModel.layout(current,layoutScope,cols).sort((a,b)=>a.y-b.y||a.x-b.x);
    return `<section class="main-dashboard ${editing?'dashboard-editing':''}" dir="${lang()==='fa'?'rtl':'ltr'}" data-dashboard-owner="${attr(user())}"><header class="dashboard-section-heading"><div><h2>${esc(t('mainDashboardDesktop'))}</h2>${editing?`<p class="dashboard-muted">${esc(t('dashEditingHint'))}</p>`:''}</div><div class="dashboard-actions">${editing?button('save','dashSave','','btn btn-primary btn-small')+button('cancel','dashCancel'):shareAction()+button('edit','dashEdit')}</div></header>${!navigator.onLine?`<p role="status" class="dashboard-muted">${esc(t('dashOffline'))}</p>`:''}${editing?`<div class="dashboard-editor"><label>${esc(t('dashLayout'))}<select data-dash-scope>${devices.map(k=>`<option value="${k}" ${scope===k?'selected':''}>${esc(t('dashDevice_'+k))}</option>`).join('')}</select></label><div class="dashboard-actions">${button('library','dashAddWidget')}${button('reset','dashReset')}${scope!=='shared'?button('inherit','dashInherit'):''}</div></div>`:''}${library?renderLibrary(current):''}<div class="dashboard-grid" style="--dashboard-columns:${cols}" aria-label="${attr(t('mainDashboardDesktop'))}">${placements.map(pos=>{
      const w=current.widgets.find(w=>w.id===pos.id);if(!w)return '';const def=reg(w.type),size=pos.size||(pos.h===2?'L':pos.w===1?'S':'M');
      return `<article class="dashboard-widget ${['W08','W09','W10'].includes(w.type)?'dashboard-widget-capsule':''}" data-widget-type="${w.type}" data-widget-id="${attr(w.id)}" style="grid-column:${pos.x+1} / span ${pos.w};grid-row:${pos.y+1} / span ${pos.h}"><header class="dashboard-widget-header"><button type="button" class="dashboard-widget-title" data-dash="open-source" data-type="${w.type}">${esc(t(def.titleKey))}</button>${editing?`<button type="button" class="dashboard-drag" data-dash-drag="${attr(w.id)}" aria-label="${attr(t('dashDrag'))}" title="${attr(t('dashDrag'))}">⠿</button>`:''}</header><div class="dashboard-widget-body">${settingsId===w.id?settings(w):content(w,size)}</div>${editing?`<footer class="dashboard-widget-controls"><div class="dashboard-actions">${button('settings','dashSettings',`data-id="${attr(w.id)}" aria-expanded="${settingsId===w.id}"`)}${button('remove','dashRemove',`data-id="${attr(w.id)}"`)}</div><div class="dashboard-actions"><label>${esc(t('dashSize'))}<select data-dash-size data-id="${attr(w.id)}">${def.sizes.map(s=>`<option value="${s}" ${s===size?'selected':''}>${esc(t('dashSize_'+s))}</option>`).join('')}</select></label>${['up','down','left','right'].map((dir,i)=>`<button type="button" class="dashboard-move" data-dash="move" data-id="${attr(w.id)}" data-dir="${dir}" aria-label="${attr(t('dashMove_'+dir))}">${['↑','↓','←','→'][i]}</button>`).join('')}</div></footer>`:''}</article>`;
    }).join('')}</div>${!current.widgets.length?`<div class="dashboard-state"><p>${esc(t('dashEmptyDashboard'))}</p>${editing?'':button('edit','dashAddWidget')}</div>`:''}<p class="dashboard-announcement" role="status" aria-live="polite"></p></section>`;
  }
  function handle(action,el){
    account();if(state.guest){requireAccount();return;}
    const id=el.dataset.id,type=el.dataset.type;
    if(['recommended','choose','empty'].includes(action)){start(action);return;}
    if(action==='source-add'){openLibrary(el.dataset.desk);return;}
    if(action==='edit'){begin();rerender('[data-dash="library"]');return;}
    if(action==='save'){
      const remote=DashboardModel.normalize(state.settings.prefs?.mainDashboard);
      const merged=typeof Cloud.mergeMainDashboard==='function'?Cloud.mergeMainDashboard(base,draft,remote):draft;
      persist(merged);clearDraft();rerender('[data-dash="edit"]');return;
    }
    if(action==='cancel'){clearDraft();rerender('[data-dash="edit"]');return;}
    if(action==='open-source'){DashboardData.open(type);return;}
    if(action==='finance-eye'){FinanceDesk.toggleAmounts(el);return;}
    const w=doc().widgets.find(w=>w.id===id);
    if(action==='open-row'&&w){const placement=DashboardModel.layout(doc(),device(),viewColumns(device())).find(p=>p.id===id);const data=DashboardData.get(w.type,w.settings,placement?.size||'M');const row=data.rows?.[Number(el.dataset.row)];if(row)DashboardData.open(w.type,row);return;}
    if(['mask','reveal'].includes(action)&&w){const next=doc();next.widgets=next.widgets.map(item=>item.id===id?{...item,settings:{...item.settings,hidden:action==='mask'}}:item);persist(next);rerender();return;}
    if(!draft)return;
    if(action==='library'){library=true;settingsId=null;rerender('[data-dash-search]');return;}
    if(action==='close-library'){library=false;rerender('[data-dash="library"]');return;}
    if(action==='category'){category=el.dataset.category;rerender();return;}
    if(action==='add'&&reg(type)&&available(reg(type))){change(DashboardModel.add(draft,type));return;}
    if(action==='remove'){change(DashboardModel.remove(draft,id));return;}
    if(action==='settings'){settingsId=settingsId===id?null:id;rerender();return;}
    if(action==='move'){const dir=lang()==='fa'?({left:'right',right:'left'}[el.dataset.dir]||el.dataset.dir):el.dataset.dir;change(DashboardModel.move(draft,id,scope,dir,editingColumns()));return;}
    if(action==='inherit'){change(DashboardModel.reset(draft,scope));return;}
    if(action==='reset'&&window.confirm(t('dashResetConfirm'))){draft=DashboardModel.defaults(['W01','W05','W07','W04'].filter(type=>available(reg(type))));draft.onboardingCompleted=true;change(draft);}
  }
  document.addEventListener('click',e=>{const el=e.target.closest('[data-dash]');if(!el)return;e.preventDefault();handle(el.dataset.dash,el);});
  document.addEventListener('change',e=>{
    if(e.target.id==='dashboard-default-desk'){setPref('mainDesk',e.target.value);return;}
    account();const el=e.target;if(!draft)return;
    if(el.matches('[data-dash-scope]')){scope=el.value;rerender();return;}
    if(el.matches('[data-dash-size]')){change(DashboardModel.resize(draft,el.dataset.id,scope,el.value,editingColumns()));return;}
    if(el.matches('[data-dash-setting]')){const key=el.dataset.dashSetting;draft.widgets=draft.widgets.map(w=>w.id===el.dataset.id?{...w,settings:{...w.settings,[key]:el.type==='checkbox'?el.checked:el.value}}:w);change(DashboardModel.normalize(draft));}
  });
  document.addEventListener('input',e=>{if(!e.target.matches('[data-dash-search]'))return;query=e.target.value;const pos=e.target.selectionStart;rerender('[data-dash-search]');const input=document.querySelector('[data-dash-search]');try{input.setSelectionRange(pos,pos);}catch(err){} });
  // Only the explicit handle captures a pointer: ordinary scrolling and desk swipes stay native.
  document.addEventListener('pointerdown',e=>{
    const handle=e.target.closest('[data-dash-drag]');if(!handle||!draft||e.button!==0)return;
    const card=handle.closest('.dashboard-widget'),grid=card.closest('.dashboard-grid'),r=grid.getBoundingClientRect();
    drag={id:handle.dataset.dashDrag,pointer:e.pointerId,x:e.clientX,y:e.clientY,card,handle,grid,rect:r};
    handle.setPointerCapture(e.pointerId);e.stopPropagation();
  });
  document.addEventListener('pointermove',e=>{if(!drag||drag.pointer!==e.pointerId)return;e.preventDefault();drag.card.style.transform=`translate(${e.clientX-drag.x}px,${e.clientY-drag.y}px)`;drag.card.classList.add('dashboard-dragging');});
  function finishDrag(e,cancel){
    if(!drag||drag.pointer!==e.pointerId)return;const d=drag;drag=null;d.card.style.transform='';d.card.classList.remove('dashboard-dragging');
    if(cancel||!draft)return;
    const rect=d.grid.getBoundingClientRect(),styles=getComputedStyle(d.grid),gap=parseFloat(styles.columnGap)||0,cell=(rect.width+gap)/editingColumns(),row=parseFloat(styles.gridAutoRows)+gap;
    const x=Math.floor((lang()==='fa'?rect.right-e.clientX:e.clientX-rect.left)/cell),y=Math.floor((e.clientY-rect.top)/row);
    const pos=DashboardModel.layout(draft,scope,editingColumns()).find(p=>p.id===d.id);
    change(DashboardModel.place(draft,d.id,scope,Math.max(0,x),Math.max(0,y),pos?.size||'M',editingColumns()));
  }
  document.addEventListener('pointerup',e=>finishDrag(e,false));document.addEventListener('pointercancel',e=>finishDrag(e,true));
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&library){library=false;rerender('[data-dash="library"]');}});
  window.addEventListener('resize',()=>{clearTimeout(refreshTimer);refreshTimer=setTimeout(()=>{if(lastDevice&&(device()!==lastDevice||(draft?editingColumns():viewColumns(device()))!==lastColumns))rerender();},150);});
  // Source checkboxes/counters patch their DOM in place; refresh the dashboard alone on the next frame.
  function refresh(){
    const node=document.querySelector('.main-dashboard');if(!node||draft||state.guest)return;
    account();const current=doc();
    DashboardModel.layout(current,device(),viewColumns(device())).forEach(pos=>{
      const w=current.widgets.find(item=>item.id===pos.id),card=[...node.querySelectorAll('[data-widget-id]')].find(card=>card.dataset.widgetId===pos.id),body=card?.querySelector('.dashboard-widget-body');
      if(body&&w){const html=content(w,pos.size);if(body.innerHTML!==html)body.innerHTML=html;}
    });
  }
  document.addEventListener('click',e=>{if(e.target.closest('[data-action], [data-tracker], .task-check, .habit-check'))requestAnimationFrame(refresh);});
  function restoreDefault(){
    const aliases={occasions:'occasionsDesktop',habits:'habitsDesktop',finance:'financeDesktop',period:'periodDesktop',groups:'groupsDesktop',university:'universityDesktop'};
    const key=state.settings.prefs?.mainDesk||'planning';
    if(['dashboard','profile'].includes(key)){
      if(!state.guest){state.menuSubView='profile';state.menuPanelOpen=true;}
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
