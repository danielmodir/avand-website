/* Legacy profile extras stay account-local; the unified widget registry uses synced preferences. */
function profileWidgetSelection(){
  const defaults=['occasionsDesktop','planning','habitsDesktop'];
  try{const saved=JSON.parse(localStorage.getItem('tj-profile-widgets:'+state.profile.userId));return Array.isArray(saved)?[...new Set(saved.filter(k=>['planning','habitsDesktop','financeDesktop','occasionsDesktop','groupsDesktop','periodDesktop','universityDesktop'].includes(k)))]:defaults;}catch(e){return defaults;}
}
function saveProfileWidgets(keys){
  try{localStorage.setItem('tj-profile-widgets:'+state.profile.userId,JSON.stringify(keys));}catch(e){showToast(t('saveFailed'));return;}
  render();
}
function profileWidgetBody(key){
  const data=itemsForDate(today),dk=dateKey(today);
  if(key==='planning'){
    const done=data.tasks.filter(x=>taskStatusOn(x,dk)==='done').length;
    return `<strong>${dig(done)} / ${dig(data.tasks.length)}</strong><p>${t('tasksDoneToday')}</p>`;
  }
  if(key==='habitsDesktop'){
    const stats=habitSummaryData(today),d=stats.day;
    return `<div class="profile-widget-ring" role="img" aria-label="${escapeAttr(t('habitSummaryTitle'))}"><svg viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="26"/><circle class="progress" cx="32" cy="32" r="26" pathLength="100" stroke-dasharray="${d.percent||0} 100"/></svg><b>${d.percent===null?'—':dig(d.percent)+'%'}</b></div><p>${t('habitSummaryWeek')}: ${stats.weekPercent===null?'—':dig(stats.weekPercent)+'%'}</p>`;
  }
  if(key==='occasionsDesktop'){
    const rows=visibleOccasionsForDate(today)||[];
    return rows.length?rows.slice(0,5).map(r=>`<p>${escapeHtml(r.event_name)}</p>`).join(''):`<p>${t('noOccasionsToday')}</p>`;
  }
  if(key==='financeDesktop'){
    const rows=FinanceDesk.searchEntries().filter(r=>r.kind==='account');
    return rows.length?rows.map(r=>`<p><b>${escapeHtml(r.title)}</b> · ${escapeHtml(r.meta)}</p>`).join(''):`<p>${t('profileWidgetFinanceEmpty')}</p>`;
  }
  if(key==='groupsDesktop')return `<strong>${dig(state.groups.length)}</strong><p>${t('friendGroups')}</p>`;
  if(key==='periodDesktop')return `<strong>${dig(periodViews().length)}</strong><p>${t('periodDesktop')}</p>`;
  return '';
}
function renderProfileDashboard(){
  const extras=deskKeys().filter(k=>['groupsDesktop','universityDesktop'].includes(k)),selected=profileWidgetSelection();
  const legacy=extras.length?`<section class="profile-dashboard"><details class="profile-widget-picker"><summary>${t('profileExtraWidgets')}</summary>${extras.map(k=>`<button type="button" class="profile-widget-choice" role="switch" aria-checked="${selected.includes(k)}" data-profile-widget="${k}">${selected.includes(k)?'✓ ':'+ '}${escapeHtml(t(k))}</button>`).join('')}</details><div class="profile-widget-grid">${selected.filter(k=>extras.includes(k)).map(k=>`<article class="profile-widget"><div class="profile-widget-top"><button type="button" data-profile-widget-open="${k}">${escapeHtml(t(k))}</button><button type="button" data-profile-widget-up="${k}" aria-label="${t('profileWidgetMoveUp')}">↑</button></div>${profileWidgetBody(k)}</article>`).join('')}</div></section>`:'';
  return MainDashboard.render()+legacy;
}
document.addEventListener('click',e=>{
  const toggle=e.target.closest('[data-profile-widget]');if(toggle){const key=toggle.dataset.profileWidget;if(!deskKeys().includes(key))return;const selected=profileWidgetSelection();saveProfileWidgets(selected.includes(key)?selected.filter(k=>k!==key):selected.concat(key));return;}
  const open=e.target.closest('[data-profile-widget-open]');
  if(open){const i=deskKeys().indexOf(open.dataset.profileWidgetOpen);if(i<0)return;state.activeDesktopIndex=i;state.menuPanelOpen=false;render();return;}
  const up=e.target.closest('[data-profile-widget-up]');if(!up)return;
  const selected=profileWidgetSelection(),i=selected.indexOf(up.dataset.profileWidgetUp);if(i>0){[selected[i-1],selected[i]]=[selected[i],selected[i-1]];saveProfileWidgets(selected);}
});

function renderWorkspaceWidgetToggle(key){
  const supported=['planning','habitsDesktop','financeDesktop','occasionsDesktop','groupsDesktop','periodDesktop'];
  if(!supported.includes(key)||state.guest)return '';
  const specs=typeof DashboardModel!=='undefined'?DashboardModel.registry.filter(w=>w.desk===key):[];
  if(specs.length && typeof MainDashboard!=='undefined')return specs.map(w=>{
    const enabled=MainDashboard.widgetEnabled(w.type),label=t(w.titleKey)+' · '+t('profileWidgetInMain');
    return `<div class="settings-row"><div class="lbl">${escapeHtml(label)}</div><button type="button" class="switch ${enabled?'on':''}" role="switch" aria-checked="${enabled}" aria-label="${escapeAttr(label)}" data-workspace-widget-toggle="${key}" data-workspace-widget-type="${w.type}"><span class="knob"></span></button></div>`;
  }).join('');
  const enabled=profileWidgetSelection().includes(key);
  return `<div class="settings-row"><div class="lbl">${t('profileWidgetInMain')}</div><button type="button" class="switch ${enabled?'on':''}" role="switch" aria-checked="${enabled}" aria-label="${t('profileWidgetInMain')}" data-workspace-widget-toggle="${key}"><span class="knob"></span></button></div>`;
}
document.addEventListener('click',e=>{
 const button=e.target.closest('[data-workspace-widget-toggle]');if(!button)return;
 const key=button.dataset.workspaceWidgetToggle;
 if(button.dataset.workspaceWidgetType&&typeof MainDashboard!=='undefined'){MainDashboard.toggleWidget(button.dataset.workspaceWidgetType);return;}
 const selected=profileWidgetSelection();saveProfileWidgets(selected.includes(key)?selected.filter(k=>k!==key):selected.concat(key));
});
