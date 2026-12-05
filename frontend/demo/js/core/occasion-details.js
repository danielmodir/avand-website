let occasionDescriptions = null, occasionDescriptionLoad = null;
function loadOccasionDescriptions(){
  if(occasionDescriptionLoad) return occasionDescriptionLoad;
  occasionDescriptionLoad = fetch('../assets/data/occasion-descriptions.json?v='+ASSET_VERSION)
    .then(r=>{if(!r.ok) throw Error('occasion descriptions');return r.json();})
    .then(data=>{occasionDescriptions=data.entries || {};render();})
    .catch(()=>{occasionDescriptions={};occasionDescriptionLoad=null;render();});
  return occasionDescriptionLoad;
}
function renderOccasionDetails(item,d){
  if(!occasionDescriptions && !occasionDescriptionLoad) queueMicrotask(loadOccasionDescriptions);
  const entry=occasionDescriptions?.[item.event_name];
  const more=state.occasionMoreKey===item.key;
  const text=entry?.[lang()] || (occasionDescriptions ? item.event_name+' · '+dayLabel(d) : '…');
  const reminders=state.settings.prefs?.occasionReminders?.[item.key] || [];
  const reminding=reminders.some(r=>r.enabled);
  const counting=Object.prototype.hasOwnProperty.call(state.settings.prefs?.occasionCountdowns || {},item.key);
  return `<section class="occasion-details"><p class="occasion-description ${more?'expanded':''}" id="occasion-description">${escapeHtml(text)}</p>
    <button type="button" class="occasion-more" data-action="occasion-more" data-key="${escapeAttr(item.key)}" aria-expanded="${more}" aria-controls="occasion-description">${t(more?'occasionLess':'occasionMore')}</button>
    ${more?`<p class="occasion-details-date">${escapeHtml(dayLabel(d))} · ${t(item.is_holiday?'holidayWord':'occasionNotHoliday')}</p><div class="occasion-sources">${(entry?.sources || []).filter(source=>/^https:\/\//.test(source.url)).map(source=>`<a href="${escapeAttr(source.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(source.title)}</a>`).join('')}</div>`:''}
    <div class="occasion-detail-actions"><button type="button" class="btn btn-outline" data-action="occasion-toggle-reminder" data-key="${escapeAttr(item.key)}" aria-pressed="${reminding}">${ICONS.bellIcon}<span>${t(reminding?'occasionReminderOn':'occasionEnableReminder')}</span></button><button type="button" class="btn btn-outline" data-action="occasion-toggle-countdown" data-key="${escapeAttr(item.key)}" aria-pressed="${counting}">${ICONS.calendar || ICONS.calendarIcon || ''}<span>${t(counting?'occasionCountdownOn':'occasionEnableCountdown')}</span></button></div>
    ${reminding?`<p class="occasion-details-date">${t('occasionReminderDefault')}</p>`:''}</section>`;
}
function occasionDetailAction(action,key){
  const item=(visibleOccasionsForDate(state.homeDate)||[]).find(o=>o.key===key);
  if(!item) return;
  if(action==='occasion-open'){state.occasionEditorKey=state.occasionEditorKey===key?null:key;state.occasionMoreKey=null;render();return;}
  if(action==='occasion-more'){state.occasionMoreKey=state.occasionMoreKey===key?null:key;render();return;}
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
  const wanted=new Map(Object.keys(prefs).map(key=>[key,{key,title:prefs[key],rule:key.split(':').slice(0,3).join(':')}]));
  const byRule=new Map();
  wanted.forEach(row=>{if(!byRule.has(row.rule)) byRule.set(row.rule,[]);byRule.get(row.rule).push(row);});
  const systems=new Set([...wanted.values()].map(row=>row.rule.split(':')[0]));
  const rows=[];
  // Leap-day observances may be several years away (eight across a Gregorian century).
  for(let n=0;n<8*366 && wanted.size;n++){
    const day=addDays(today,n);
    systems.forEach(system=>{
      const p=calendarParts(day,system),rule=system+':'+p.m+':'+p.d;
      (byRule.get(rule)||[]).forEach(row=>{if(wanted.delete(row.key)) rows.push({...row,days:n,date:dateKey(day)});});
    });
  }
  occasionCountdownCache={signature,hijri:HIJRI_MONTH_STARTS,rows};return rows;
}
function renderOccasionCountdowns(){
  const rows=occasionCountdownRows();
  return rows.length?`<div class="section-title">${t('countdowns')}</div>${rows.map(row=>`<div class="occasion-row"><span class="occasion-name">${escapeHtml(row.title)}</span><b class="occasion-countdown-days">${t('daysLeft').replace('{n}',dig(row.days))}</b></div>`).join('')}`:'';
}
