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
  const reminder = activeOccasionReminder(item.key);
  const counting=Object.prototype.hasOwnProperty.call(state.settings.prefs?.occasionCountdowns || {},item.key);
  const starred=Object.prototype.hasOwnProperty.call(state.settings.prefs?.occasionStars || {},item.key);
  return `<section class="occasion-details"><p class="occasion-description ${more?'expanded':''}" id="occasion-description">${escapeHtml(text)}</p>
    <button type="button" class="occasion-more" data-action="occasion-more" data-key="${escapeAttr(item.key)}" aria-expanded="${more}" aria-controls="occasion-description">${t(more?'occasionLess':'occasionMore')}</button>
    ${more?`<p class="occasion-details-date">${escapeHtml(dayLabel(d))} · ${t(item.is_holiday?'holidayWord':'occasionNotHoliday')}</p><div class="occasion-sources">${(entry?.sources || []).filter(source=>/^https:\/\//.test(source.url)).map(source=>`<a href="${escapeAttr(source.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(source.title)}</a>`).join('')}</div>`:''}
    <div class="occasion-detail-actions"><button type="button" class="btn ${reminder?'btn-primary':'btn-outline'}" data-action="occasion-toggle-reminder" data-key="${escapeAttr(item.key)}" aria-haspopup="dialog">${reminder?.delivery==='alarm'?ICONS.alarmIcon:ICONS.bellIcon}<span dir="ltr">${reminder?escapeHtml(dig(reminder.time)):t('occasionReminderAction')}</span></button><button type="button" class="btn btn-outline" aria-label="${escapeAttr(t('occasionEnableCountdown'))}" data-action="occasion-toggle-countdown" data-key="${escapeAttr(item.key)}" aria-pressed="${counting}">${ICONS.calendarIcon}<span>${t('occasionCountdownAction')}</span></button><button type="button" class="btn btn-outline occasion-star-action" data-action="occasion-toggle-star" data-key="${escapeAttr(item.key)}" aria-pressed="${starred}" aria-label="${escapeAttr(t(starred?'occasionRemoveBookmark':'occasionAddBookmark'))}" title="${escapeAttr(t(starred?'occasionRemoveBookmark':'occasionAddBookmark'))}">${OCCASION_BOOKMARK_ICON}</button></div>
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
  if(action==='occasion-toggle-reminder') openOccasionReminderDialog(key);
}

function closeOccasionReminderDialog(){
  const modal = document.getElementById('occasion-reminder-modal');
  if(!modal) return;
  closeTjMenu();
  modal.remove();
  const buttons = document.querySelectorAll('[data-action="occasion-toggle-reminder"]');
  Array.from(buttons).find(button => button.dataset.key === modal.dataset.key)?.focus();
  queueBackSync();
}

function openOccasionReminderDialog(key){
  if(document.getElementById('occasion-reminder-modal')) return;
  const saved = state.settings.prefs?.occasionReminders?.[key];
  const plan = activeOccasionReminder(key) || saved?.find?.(validOccasionReminder);
  const delivery = plan?.delivery === 'alarm' ? 'alarm' : 'notification';
  const choices = [
    ['notification', 'bellIcon', 'deliveryNotification'],
    ['alarm', 'alarmIcon', 'deliveryAlarm'],
  ];
  const modal = document.createElement('div');
  modal.id = 'occasion-reminder-modal';
  modal.className = 'occasion-reminder-modal';
  modal.dataset.key = key;
  modal.innerHTML = `
    <section class="occasion-reminder-dialog" role="dialog" aria-modal="true" aria-labelledby="occasion-reminder-heading" dir="${lang()==='fa'?'rtl':'ltr'}">
      <header>
        <h2 id="occasion-reminder-heading">${t('occasionReminder')}</h2>
        <button type="button" class="btn btn-ghost occasion-reminder-close" aria-label="${escapeAttr(t('closeBtn'))}">${ICONS.close}</button>
      </header>
      <form class="occasion-reminder-form">
        <fieldset class="occasion-reminder-delivery">
          <legend>${t('reminderDelivery')}</legend>
          ${choices.map(([value, icon, label]) => `<label class="occasion-delivery-option">
            <input type="radio" name="delivery" value="${value}" ${value===delivery?'checked':''}>
            <span class="btn btn-outline">${ICONS[icon]}${t(label)}</span>
          </label>`).join('')}
        </fieldset>
        <div class="occasion-reminder-fields">
          <label>${t('occasionReminderTime')}
            <input name="time" type="time" value="${escapeAttr(plan?.time || '')}" required>
          </label>
          <label>${t('occasionReminderDays')}
            <input name="lead" type="number" min="0" max="56" step="1" value="${plan?.daysBefore ?? 0}" inputmode="numeric" required>
          </label>
        </div>
        <div class="occasion-reminder-actions">
          <button type="submit" class="btn btn-primary">${t('occasionReminderSave')}</button>
          ${plan?`<button type="button" class="btn btn-outline occasion-reminder-remove">${t('occasionReminderDelete')}</button>`:''}
        </div>
      </form>
    </section>`;
  const form = modal.querySelector('form');
  // The shared time picker hides the native input. Validate the form here
  // so an empty clock gets a message and focus on the visible control.
  form.noValidate = true;
  form.addEventListener('submit', event => {
    event.preventDefault();
    const time = form.elements.time.value;
    const lead = form.elements.lead.value;
    const next = {
      id: plan?.id || uid(), time, daysBefore: lead === '' ? NaN : Number(lead),
      delivery: form.elements.delivery.value, enabled: true,
    };
    if(!saveOccasionReminderList(key, [next])){
      showToast(t('occasionReminderInvalid'));
      (time ? form.elements.lead : form.querySelector('.tj-time') || form.elements.time).focus();
      return;
    }
    askNotificationPermission().catch(()=>{});
    if(next.delivery === 'alarm' && typeof AppAlarm !== 'undefined') AppAlarm.arm();
    syncAndroidSchedule(true);
    syncPushSchedule(true);
    render();
    closeOccasionReminderDialog();
  });
  modal.querySelector('.occasion-reminder-remove')?.addEventListener('click', () => {
    saveOccasionReminderList(key, []);
    syncAndroidSchedule(true);
    syncPushSchedule(true);
    render();
    closeOccasionReminderDialog();
  });
  const close = modal.querySelector('.occasion-reminder-close');
  close.addEventListener('click', closeOccasionReminderDialog);
  modal.addEventListener('click', event => { if(event.target === modal) closeOccasionReminderDialog(); });
  modal.addEventListener('keydown', event => {
    if(event.key === 'Escape'){
      event.preventDefault();
      event.stopPropagation();
      if(tjMenuEl) closeTjMenu();
      else closeOccasionReminderDialog();
    } else if(event.key === 'Tab'){
      const inputs = modal.querySelectorAll('button, input:checked, input[name="lead"], input[name="time"]:not([data-tj-done])');
      const last = inputs[inputs.length - 1];
      if(event.shiftKey && document.activeElement === close){ event.preventDefault(); last.focus(); }
      if(!event.shiftKey && document.activeElement === last){ event.preventDefault(); close.focus(); }
    }
  });
  document.getElementById('device').appendChild(modal);
  close.focus();
  queueBackSync();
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
  const options=state.settings.prefs?.eventOccasionOptions || {};
  const events=(state.events||[]).filter(e=>(options[e.id]?.countdown ?? !!e.kind)
    && (!e.groupId || (!globalThis.FriendActivity?.hidden('group',e.groupId) && !globalThis.FriendActivity?.itemHidden(e)))
    && !(typeof isItemPendingDeletion==='function' && isItemPendingDeletion('event',e.id))).map(e=>({
    kind:'event',id:e.id,title:e.title,days:e.kind ? eventDaysLeft(e) : e.date ? daysBetween(today,parseDateKey(e.date)) : null,
  })).filter(row=>row.days!=null && row.days>=0 && row.days<=7);
  return [...own,...events].sort((a,b)=>a.days-b.days || a.title.localeCompare(b.title)).slice(0,occasionCountdownLimit());
}
function renderOccasionCountdowns(){
  const rows=visibleCountdownEntries();
  return rows.length?`<div class="section-title">${t('countdowns')}</div>${rows.map(row=>`<div class="occasion-row" ${row.kind==='event'?`data-action="view-item" data-type="event" data-id="${escapeAttr(row.id)}"`:''}><span class="occasion-name">${escapeHtml(row.title)}</span><b class="occasion-countdown-days">${t('daysLeft').replace('{n}',dig(row.days))}</b></div>`).join('')}`:'';
}
