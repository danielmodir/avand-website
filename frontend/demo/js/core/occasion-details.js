let occasionDescriptions = null;
const occasionDescriptionLoads=new Map(), occasionDescriptionReady=new Set();
function loadOccasionDescriptions(calendar){
  if(!['jalali','hijri','gregorian'].includes(calendar)) return;
  if(occasionDescriptionLoads.has(calendar)) return occasionDescriptionLoads.get(calendar);
  const request = fetch('../assets/data/occasion-descriptions-'+calendar+'.json?v='+ASSET_VERSION)
    .then(r=>{if(!r.ok) throw Error('occasion descriptions');return r.json();})
    .then(data=>{occasionDescriptions={...(occasionDescriptions||{}),...(data.entries||{})};occasionDescriptionReady.add(calendar);render();})
    .catch(()=>{occasionDescriptions=occasionDescriptions||{};occasionDescriptionReady.add(calendar);occasionDescriptionLoads.delete(calendar);render();});
  occasionDescriptionLoads.set(calendar,request);return request;
}
function renderOccasionDetails(item,d){
  if(!occasionDescriptionReady.has(item.calendar) && !occasionDescriptionLoads.has(item.calendar)) queueMicrotask(()=>loadOccasionDescriptions(item.calendar));
  const entry=occasionDescriptions?.[item.event_name];
  const more=state.occasionMoreKey===item.key;
  const text=entry?.[lang()] || (occasionDescriptionReady.has(item.calendar) ? item.event_name+' · '+dayLabel(d) : '…');
  const reminders=state.settings.prefs?.occasionReminders?.[item.key] || [];
  const reminding=reminders.some(r=>r.enabled);
  const counting=Object.prototype.hasOwnProperty.call(state.settings.prefs?.occasionCountdowns || {},item.key);
  const starred=Object.prototype.hasOwnProperty.call(state.settings.prefs?.occasionStars || {},item.key);
  return `<section class="occasion-details"><p class="occasion-description ${more?'expanded':''}" id="occasion-description">${escapeHtml(text)}</p>
    <button type="button" class="occasion-more" data-action="occasion-more" data-key="${escapeAttr(item.key)}" aria-expanded="${more}" aria-controls="occasion-description">${t(more?'occasionLess':'occasionMore')}</button>
    ${more?`<p class="occasion-details-date">${escapeHtml(dayLabel(d))} · ${t(item.is_holiday?'holidayWord':'occasionNotHoliday')}</p><div class="occasion-sources">${(entry?.sources || []).filter(source=>/^https:\/\//.test(source.url)).map(source=>`<a href="${escapeAttr(source.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(source.title)}</a>`).join('')}</div>`:''}
    <div class="occasion-detail-actions"><button type="button" class="btn btn-outline" aria-label="${escapeAttr(t('occasionEnableReminder'))}" data-action="occasion-toggle-reminder" data-key="${escapeAttr(item.key)}" aria-pressed="${reminding}">${ICONS.bellIcon}<span>${t(reminding?'occasionReminderOn':'occasionEnableReminder')}</span></button><button type="button" class="btn btn-outline" aria-label="${escapeAttr(t('occasionEnableCountdown'))}" data-action="occasion-toggle-countdown" data-key="${escapeAttr(item.key)}" aria-pressed="${counting}">${ICONS.calendar || ICONS.calendarIcon || ''}<span>${t(counting?'occasionCountdownOn':'occasionEnableCountdown')}</span></button><button type="button" class="btn btn-outline occasion-star-action" data-action="occasion-toggle-star" data-key="${escapeAttr(item.key)}" aria-pressed="${starred}" aria-label="${escapeAttr(t(starred?'dashUnstar':'dashStar'))}" title="${escapeAttr(t(starred?'dashUnstar':'dashStar'))}"><span aria-hidden="true">${starred?'★':'☆'}</span></button></div>
    ${reminding?`<p class="occasion-details-date">${t('occasionReminderDefault')}</p>`:''}</section>`;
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
    const list=(state.settings.prefs?.occasionReminders?.[key] || []).map(r=>({...r}));
    const enabled=!list.some(r=>r.enabled);
    if(!list.length) list.push({id:uid(),daysBefore:0,time:'09:00',enabled:true});
    else list.forEach(r=>{r.enabled=enabled;});
    if(saveOccasionReminderList(key,list)){
      if(enabled) askNotificationPermission().catch(()=>{});
      syncAndroidSchedule(true);syncPushSchedule(true);render();
    }
  }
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
