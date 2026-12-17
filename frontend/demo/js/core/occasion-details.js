let occasionDescriptions = null;
const occasionDescriptionLoads=new Map(), occasionDescriptionReady=new Set();
function loadOccasionDescriptions(calendar){
  if(!['jalali','hijri','gregorian'].includes(calendar)) return;
  if(occasionDescriptionLoads.has(calendar)) return occasionDescriptionLoads.get(calendar);
  const request = publicCalendarFile('occasion-descriptions-'+calendar+'.json')
    .then(data=>{occasionDescriptions={...(occasionDescriptions||{}),...(data.entries||{})};occasionDescriptionReady.add(calendar);scheduleRender();})
    .catch(()=>{occasionDescriptions=occasionDescriptions||{};occasionDescriptionReady.add(calendar);occasionDescriptionLoads.delete(calendar);scheduleRender();});
  occasionDescriptionLoads.set(calendar,request);return request;
}
function renderOccasionDetails(item,d){
  if(!occasionDescriptionReady.has(item.calendar) && !occasionDescriptionLoads.has(item.calendar)) queueMicrotask(()=>loadOccasionDescriptions(item.calendar));
  const entry=occasionDescriptions?.[item.event_name];
  const more=state.occasionMoreKey===item.key;
  const text=entry?.[lang()] || (occasionDescriptionReady.has(item.calendar) ? item.event_name+' · '+dayLabel(d) : '…');
  const reminders=state.settings.prefs?.occasionReminders?.[item.key] || [];
  const reminding=reminders.some(r=>r.enabled);
  const reminderTimes=reminders.find(r=>r.enabled)?.time||'';
  const counting=Object.prototype.hasOwnProperty.call(state.settings.prefs?.occasionCountdowns || {},item.key);
  const starred=Object.prototype.hasOwnProperty.call(state.settings.prefs?.occasionStars || {},item.key);
  return `<section class="occasion-details"><p class="occasion-description ${more?'expanded':''}" id="occasion-description">${escapeHtml(text)}</p>
    <button type="button" class="occasion-more" data-action="occasion-more" data-key="${escapeAttr(item.key)}" aria-expanded="${more}" aria-controls="occasion-description">${t(more?'occasionLess':'occasionMore')}</button>
    ${more?`<p class="occasion-details-date">${escapeHtml(dayLabel(d))} · ${t(item.is_holiday?'holidayWord':'occasionNotHoliday')}</p><div class="occasion-sources">${(entry?.sources || []).filter(source=>/^https:\/\//.test(source.url)).map(source=>`<a href="${escapeAttr(source.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(source.title)}</a>`).join('')}</div>`:''}
    <div class="occasion-detail-actions"><button type="button" class="btn btn-outline" aria-label="${escapeAttr(t('occasionEnableReminder'))}" data-action="occasion-toggle-reminder" data-key="${escapeAttr(item.key)}" aria-pressed="${reminding}">${reminders.find(r=>r.enabled)?.delivery==='alarm'?ICONS.alarmIcon:ICONS.bellIcon}<span>${reminderTimes?escapeHtml(dig(reminderTimes)):t('occasionReminderAction')}</span></button><button type="button" class="btn btn-outline" aria-label="${escapeAttr(t('occasionEnableCountdown'))}" data-action="occasion-toggle-countdown" data-key="${escapeAttr(item.key)}" aria-pressed="${counting}">${ICONS.calendarIcon}<span>${t('occasionCountdownAction')}</span></button><button type="button" class="btn btn-outline occasion-star-action" data-action="occasion-toggle-star" data-key="${escapeAttr(item.key)}" aria-pressed="${starred}" aria-label="${escapeAttr(t(starred?'dashUnstar':'dashStar'))}" title="${escapeAttr(t(starred?'dashUnstar':'dashStar'))}">${ICONS.star}<span>${t('occasionStarAction')}</span></button></div>
    </section>`;
}
function occasionDetailAction(action,key){
  const item=(visibleOccasionsForDate(state.homeDate)||[]).find(o=>o.key===key);
  if(!item) return;
  if(action==='occasion-open'){state.occasionEditorKey=state.occasionEditorKey===key?null:key;state.occasionMoreKey=null;render();return;}
  if(action==='occasion-more'){state.occasionMoreKey=state.occasionMoreKey===key?null:key;render();return;}
  if(action==='occasion-toggle-star'){
    const next={...(state.settings.prefs?.occasionStars || {})};
    if(Object.prototype.hasOwnProperty.call(next,key)) delete next[key];
    else next[key]={title:item.event_name,starredAt:new Date().toISOString()};
    setPref('occasionStars',next);render();return;
  }
  if(action==='occasion-toggle-countdown'){
    const next={...(state.settings.prefs?.occasionCountdowns || {})};
    if(Object.prototype.hasOwnProperty.call(next,key)) delete next[key]; else next[key]=item.event_name;
    setPref('occasionCountdowns',next);render();return;
  }
  if(action==='occasion-toggle-reminder'){
    openOccasionReminderDialog(key);
  }
}
let occasionReminderFocus=null;
function closeOccasionReminderDialog(){
  if(typeof closeTjMenu==='function')closeTjMenu();
  document.getElementById('occasion-reminder-modal')?.remove();
  if(occasionReminderFocus?.isConnected)occasionReminderFocus.focus();
  else document.querySelector('[data-action="occasion-toggle-reminder"]')?.focus();
}
function openOccasionReminderDialog(key){
  occasionReminderFocus=document.activeElement;
  document.getElementById('occasion-reminder-modal')?.remove();
  const modal=document.createElement('div');modal.id='occasion-reminder-modal';modal.className='occasion-reminder-modal';modal.dataset.key=key;
  modal.innerHTML=`<section class="occasion-reminder-dialog" role="dialog" aria-modal="true" aria-labelledby="occasion-reminder-heading" dir="${lang()==='fa'?'rtl':'ltr'}"><header><h2 id="occasion-reminder-heading">${t('occasionReminder')}</h2><button type="button" class="popup-close" data-action="occasion-reminder-close" aria-label="${escapeAttr(t('closeBtn'))}">${ICONS.close||'×'}</button></header><div class="occasion-reminder-content">${renderOccasionReminderEditor(key,state.settings.prefs?.occasionReminders?.[key]||[])}</div></section>`;
  modal.addEventListener('submit',e=>{e.preventDefault();saveOccasionReminderForm(e.target);});
  modal.addEventListener('click',e=>{if(e.target===modal)closeOccasionReminderDialog();});
  modal.addEventListener('keydown',e=>{
    if(e.key==='Escape'){e.preventDefault();e.stopPropagation();closeOccasionReminderDialog();return;}
    if(e.key!=='Tab')return;
    const controls=[...modal.querySelectorAll('button,input,select,a[href]')].filter(el=>!el.disabled&&el.getClientRects().length);
    const first=controls[0],last=controls[controls.length-1];
    if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus();}
    else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus();}
  });
  document.getElementById('device').appendChild(modal);modal.querySelector('button').focus();
}
let occasionCountdownCache = null;
function occasionCountdownRows(){
  const prefs=state.settings.prefs?.occasionCountdowns || {};
  const signature=dateKey(today)+JSON.stringify(prefs);
  if(occasionCountdownCache?.signature===signature && occasionCountdownCache.hijri===HIJRI_MONTH_STARTS) return occasionCountdownCache.rows;
  const wanted=new Set(Object.keys(prefs)),rows=[];
  for(let n=0;n<=7 && wanted.size;n++){
    const day=addDays(today,n);
    (occasionsForDate(day)||[]).forEach(item=>{if(wanted.delete(item.key)) rows.push({key:item.key,title:prefs[item.key],days:n,date:dateKey(day)});});
  }
  occasionCountdownCache={signature,hijri:HIJRI_MONTH_STARTS,rows};return rows;
}
function occasionCountdownLimit(){
  const value=Number(state.settings.prefs?.occasionCountdownLimit ?? 5);
  return Number.isInteger(value) && value>=1 && value<=7?value:5;
}
function visibleCountdownEntries(){
  const own=occasionCountdownRows().map(row=>({...row,kind:'occasion'}));
  const events=(state.events||[]).filter(e=>e.kind && !(typeof isItemPendingDeletion==='function' && isItemPendingDeletion('event',e.id))).map(e=>({kind:'event',id:e.id,title:e.title,days:eventDaysLeft(e)})).filter(row=>row.days!=null && row.days>=0 && row.days<=7);
  return [...own,...events].sort((a,b)=>a.days-b.days || a.title.localeCompare(b.title)).slice(0,occasionCountdownLimit());
}
function renderOccasionCountdowns(){
  const rows=visibleCountdownEntries();
  return rows.length?`<div class="section-title">${t('countdowns')}</div>${rows.map(row=>`<div class="occasion-row" ${row.kind==='event'?`data-action="view-item" data-type="event" data-id="${escapeAttr(row.id)}"`:''}><span class="occasion-name">${escapeHtml(row.title)}</span><b class="occasion-countdown-days">${t('daysLeft').replace('{n}',dig(row.days))}</b></div>`).join('')}`:'';
}

function saveOccasionReminderForm(form){
  if(!form?.matches('.occasion-reminder-form'))return;
  const time=form.querySelector('.occ-time').value,raw=form.querySelector('.occ-days').value,daysBefore=raw===''?NaN:Number(raw),delivery=form.querySelector('.occ-delivery').value;
  if(!Number.isInteger(daysBefore)||daysBefore<0||daysBefore>56||!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)){showToast(t('occasionReminderInvalid'));return;}
  if(!saveOccasionReminderList(form.dataset.key,[{id:form.dataset.reminderId||uid(),time,daysBefore,delivery,enabled:true}]))return;
  askNotificationPermission().catch(()=>{});
  if(delivery==='alarm'&&typeof AppAlarm!=='undefined')AppAlarm.arm();
  closeOccasionReminderDialog();syncAndroidSchedule(true);syncPushSchedule(true);render();
}
