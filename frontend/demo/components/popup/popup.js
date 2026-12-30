function typeLabel(type){ return t(type); }

/* Keep task creation's existing lower bound; events can document the past.
   A stored older date must remain selectable while editing. */
function popupDateMinimum(type, editing, value){
  const min = type === 'event' ? dateYearsAgo(100) : editing ? dateYearsAgo(1) : dateKey(today);
  return (type === 'event' || editing) && value && value < min ? value : min;
}

let formPhotos = [];

let formSubtasks = [];

let formWeekdays = new Set();

let formDraft = {};

function findItem(type, id){
  if(type === 'task') return findTaskOrSub(id).item; // tasks and subtasks share the editor
  const key = type === 'task' ? 'tasks' : type === 'habit' ? 'habits' : 'events';
  return state[key].find(x => x.id === id) || (type==='event' && typeof GoogleCalendar!=='undefined' ? GoogleCalendar.rows().find(x=>x.id===id) : null);
}

function resetFormDraft(type, existing){
  formDraft = {
    title: existing ? existing.title : '',
    priority: existing?.priority || 4, sticker: existing?.sticker || '',
    category: existing ? (existing.category || '') : '',
    kind: existing ? (existing.kind || '') : '', // an event's kind: '' | 'birthday' | 'countdown'
    color: existing ? (existing.color || '') : '', // an event's own colour ('' = the default)
    showInPlanning: existing ? existing.showInPlanning !== false : true,
    showInOccasions: existing ? existing.showInOccasions !== false : true,
    location: existing ? (existing.location || '') : '',
    meetingUrl: existing ? (existing.meetingUrl || '') : '',
    description: existing ? (existing.description || '') : '',
    dateSelected: !existing?.carryOver && !!(existing?.date || existing?.startDate),
    timeMode: existing ? (type === 'habit' && existing.endDate ? 'range' : existing.timeMode || 'single') : 'single',
    // A new item goes on the day picked in the calendar (homeDate), not today.
    date: existing ? (existing.date || existing.startDate) : dateKey(state.homeDate || today),
    endDate: existing ? (existing.endDate || existing.date || existing.startDate) : dateKey(state.homeDate || today),
    // 'HH:MM' or '' — the end time only when "end time" was ticked.
    startTime: existing ? (existing.startTime || '') : '',
    endTime: existing ? (existing.endTime || '') : '',
    endAlarm: existing?.endAlarm !== false,
    reminderQuiet: Object.assign({ mode: 'on', start: '22:00', end: '07:00' }, existing?.reminderQuiet || {}),
    recurrence: {
      mode: existing ? (existing.recurrence?.mode || null) : (type === 'habit' ? 'interval' : null),
      interval: existing ? (existing.recurrence?.interval || 1) : 1,
      anchor: existing ? (existing.recurrence?.anchor || null) : null,
      cal: existing ? (existing.recurrence?.cal || null) : null,
    },
    notification: {
      delivery: existing?.notification?.delivery==='alarm'?'alarm':'notification',
      type: existing ? (existing.notification?.type || null) : null,
      time: existing ? (existing.notification?.time || '09:00') : '09:00',
      date: existing ? (existing.notification?.date || null) : null,
      repeatHours: existing ? (existing.notification?.repeatHours || 1) : 1,
      windowEnd: existing ? (existing.notification?.windowEnd || null) : null,
      windowSince: existing ? (existing.notification?.windowSince || null) : null,
      minutesBefore: existing ? (existing.notification?.minutesBefore || 15) : 15,
      leadMinutes: existing ? (existing.notification?.leadMinutes || 1440) : 1440,
      everyMinutes: existing ? (existing.notification?.everyMinutes || 60) : 60,
      text: existing ? (existing.notification?.text || '') : ''
    },
    // Group planning: which group (none = just me) and how it's ticked.
    groupId: existing ? (existing.groupId || '') : '',
    groupAssignee: existing?.groupAssignee || '',
    originalAssignee: existing?.groupAssignee || '',
    doneMode: existing?.doneMode === 'shared' ? 'shared' : 'each',
    // A group habit as a challenge: 7, 21 or 30 days from its start (js/core/challenge.js).
    challenge: existing && existing.challenge ? existing.challenge.days : 0,
    // A habit's counter or timer (js/core/trackers.js); null = a plain tick.
    tracker: existing && habitTracker(existing) ? Object.assign({}, existing.tracker) : null,
    goal: existing?.goal ? Object.assign({}, existing.goal) : {period:'daily',target:1},
  };
  formPhotos = existing ? [...(existing.photos||[])] : [];
  formSubtasks = existing ? (existing[state.popupType==='habit'?'subhabits':'subtasks'] || []).map(s => ({...s,completedDates:[...(s.completedDates||[])]})) : [];
  formWeekdays = new Set(existing ? (existing.recurrence?.weekdays||[]) : []);
}

function openPopup(type, originEl, existing, context = {}){
  if(existing?.externalSource==='google'){GoogleCalendar.view(existing);return;}
  state.popupOpen = true; state.popupType = type; state.navExpanded = false;
  state.editingId = existing ? existing.id : null;
  // Set while editing a subtask: same form, minus repeat and subtasks.
  state.editingParentId = (existing && type === 'task') ? (findTaskOrSub(existing.id).parent?.id || null) : null;
  state.popupSubView = null;
  resetFormDraft(type, existing);
  formDraft.friendTarget = context.friend || null;
  if(context.groupId) formDraft.groupId=context.groupId;

  const popup = document.getElementById('add-popup');
  const overlay = document.getElementById('popup-overlay');
  popup.classList.remove('has-item-details');

  let originStyle = '';
  if(originEl){
    const deviceRect = document.getElementById('device').getBoundingClientRect();
    const originRect = originEl.getBoundingClientRect();
    const ox = originRect.left + originRect.width/2 - deviceRect.left;
    const oy = originRect.top + originRect.height/2 - deviceRect.top;
    originStyle = `${ox}px ${oy}px`;
  } else {
    popup.style.transformOrigin = '50% 90%';
  }

  popup.innerHTML = `
    <div class="popup-topbar">
      <span class="popup-topbar-title">${existing ? typeLabel(type) : t('new' + type[0].toUpperCase() + type.slice(1))}</span>
      <button type="button" class="popup-close" data-action="close-popup" aria-label="${t('closeBtn')}">${ICONS.close}</button>
    </div>
    <div class="popup-body" dir="${lang() === 'fa' ? 'rtl' : 'ltr'}"></div>
    <div class="pop-submit-bar"><button class="pop-submit" id="popup-submit" data-action="submit-popup">${existing?t('saveChanges'):t('add')}</button></div>
  `;
  render();
  if(originStyle) popup.style.transformOrigin = originStyle;
  overlay.classList.add('show');
  // Only if it's still open by then (a very quick close, or Back, used to
  // leave a dead popup on screen).
  requestAnimationFrame(() => { if(state.popupOpen) popup.classList.add('show'); });

  renderPopupBody();
  const openedDraft=formDraft;
  if(!existing)setTimeout(()=>{
    if(state.popupOpen&&formDraft===openedDraft&&!popup.contains(document.activeElement)&&!popup.contains(tjMenuOwner)){
      document.getElementById('f-title')?.focus({preventScroll:true});
    }
  },200);
}

/* ---- details of a task, habit or event (tapping one) ----
   Read-only: title, date and time, repeat, description, photos and
   subtasks, with an Edit button that opens the usual form. Same popup,
   same open/close animation and Back behaviour. */
function repeatSummary(rec){
  if(!rec || !rec.mode) return '';
  const n = Math.max(1, rec.interval || 1);
  if(rec.mode === 'weekdays') return t('repeatWeeklyOn').replace('{days}', weekdayOrder().filter(i => (rec.weekdays || []).includes(i)).map(weekdayShort).join(lang() === 'fa' ? '، ' : ', '));
  const every = (one, many) => n === 1 ? t(one) : t(many).replace('{n}', dig(n));
  if(rec.mode === 'interval') return every('repeatEveryDay', 'repeatEveryNDays');
  const p = rec.anchor ? calendarParts(parseDateKey(rec.anchor), rec.cal || primarySystem()) : null;
  if(rec.mode === 'monthly') return `${every('repeatEveryMonth', 'repeatEveryNMonths')}${p ? ' · ' + t('repeatMonthDay').replace('{d}', dig(p.d)) : ''}`;
  if(rec.mode === 'yearly') return `${every('repeatEveryYear', 'repeatEveryNYears')}${p ? ' · ' + dig(p.d) + ' ' + monthNameFor(p.m - 1) : ''}`;
  return '';
}

function detailChecklistPercent(kind, item, day){
  const rows=(kind==='task'?item.subtasks:item.subhabits)||[];
  const done=rows.filter(row=>kind==='task'?row.done:(row.completedDates||[]).includes(day)).length;
  return rows.length?Math.round(done/rows.length*100):0;
}

function itemDetailsChecklist(type,item,day){
  const rows=type==='habit'?item.subhabits:item.subtasks;
  if(!rows?.length)return '';
  const label=t(type==='habit'?'subhabitsLabel':'subtasksLabel');
  const percent=detailChecklistPercent(type,item,day);
  const children=type==='habit'?subhabitRows(item,day,!!item.groupId||!!item.friendActivity||day>dateKey(today)):
    `<div class="subtask-children">${rows.map(s=>`<div class="subtask-row ${s.done?'done':''} ${s.skipped?'skipped':''}">${item.friendActivity?'':subtaskCheckbox(item,s,day)}<span class="item-title">${itemStickerHtml(s)}${escapeHtml(subTitle(s))}</span></div>`).join('')}</div>`;
  return `<section class="details-checklist" aria-label="${escapeAttr(label)}">
    <div class="details-checklist-top"><h3 class="section-title">${label}</h3>
      <div class="details-progress" role="progressbar" aria-label="${escapeAttr(label)}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${percent}">
        <svg viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="20"/><circle class="details-progress-fill" cx="24" cy="24" r="20" pathLength="100" style="--details-progress-gap:${100-percent}" stroke-opacity="${percent?1:0}"/></svg>
        <span aria-hidden="true">${dig(percent)}%</span>
      </div>
    </div>${children}</section>`;
}

function itemDetailsCompletion(type,item,day,parent){
  if(type==='habit'){
    const done=(item.completedDates||[]).includes(day);
    return {done,not_done:item.friendActivity?!done:(item.skippedDates||[]).includes(day)};
  }
  if(parent)return {done:!!item.done,not_done:!!item.skipped};
  const status=taskStatusOn(item,day);
  return {done:status==='done',not_done:status==='not_done'};
}

function refreshItemDetailsCompletion(item,type,day){
  if(!state.popupOpen)return;
  const body=document.querySelector('#add-popup .details-checklist-item');
  if(!body || body.dataset.detailId!==String(item.id) || body.dataset.detailType!==type || (type==='habit' && body.dataset.detailDay!==day))return;
  const date=body.dataset.detailDay;
  const ring=body.querySelector('.details-progress');
  if(ring){
    const percent=detailChecklistPercent(type,item,date);
    const fill=ring.querySelector('.details-progress-fill');
    ring.setAttribute('aria-valuenow',percent);
    fill.style.setProperty('--details-progress-gap',100-percent);
    fill.setAttribute('stroke-opacity',percent?1:0);
    ring.querySelector('span').textContent=dig(percent)+'%';
  }
  const status=itemDetailsCompletion(type,item,date);
  body.querySelectorAll('[data-action="detail-item-status"]').forEach(button=>button.setAttribute('aria-pressed',status[button.dataset.status]));
}

function itemDetailsHtml(type, item, day){
  const rows = [];
  const date = type === 'habit' ? item.startDate : item.date;
  if(date){
    const range = (type === 'habit' || item.timeMode === 'range') && item.endDate && item.endDate !== date;
    rows.push([ICONS.calendarIcon, (type === 'habit' ? t('detailsFrom') + ' ' : '') + formatDateLabel(date) + (range ? ' – ' + formatDateLabel(item.endDate) : '')]);
  }
  if(item.startTime) rows.push([ICONS.clockIcon, `<span dir="ltr">${itemTimeLabel(item)}</span>`]);
  if(type === 'event' && item.location) rows.push([ICONS.pinIcon, escapeHtml(item.location)]);
  if(type === 'event' && safeEventWebUrl(item.meetingUrl)) rows.push([ICONS.linkIcon,
    `<a href="${escapeAttr(item.meetingUrl)}" target="_blank" rel="noopener noreferrer">${t('eventOpenMeeting')}</a>`]);
  const rep = repeatSummary(item.recurrence);
  if(rep) rows.push([ICONS.repeatIcon, rep]);
  const n = item.notification || {};
  if(n.type === 'time') rows.push([ICONS.bellIcon, t('reminderAt') + ' ' + `<span dir="ltr">${dig(n.time)}</span>`]);
  if(n.type === 'repeat') rows.push([ICONS.bellIcon, n.windowEnd ? t('reminderWindowSummary').replace('{from}', dig(n.time)).replace('{to}', dig(n.windowEnd)).replace('{every}', durationLabel(n.everyMinutes)) : t('reminderEveryNHours').replace('{n}', dig(n.repeatHours || 1))]);
  if(n.type === 'before') rows.push([ICONS.bellIcon, t('reminderMinutesBefore').replace('{n}', dig(n.minutesBefore || 15))]);
  if(type === 'habit' && habitTracker(item)) rows.push([item.tracker.kind === 'counter' ? ICONS.counterIcon : ICONS.timerIcon,
    trackerSummary(item) + ' · ' + t('trackerToday').replace('{v}', trackerLabel(item, dateKey(state.homeDate || today)))]);
  if(n.type === 'countdown') rows.push([ICONS.bellIcon, t('countdownSummary').replace('{lead}', durationLabel(n.leadMinutes || 1440)).replace('{every}', durationLabel(n.everyMinutes || 60))]);
  const g = item.groupId ? groupById(item.groupId) : null;
  if(g){
    const by = g.members.find(m => String(m.id) === String(item.groupBy));
    rows.push([ICONS.peopleIcon, `<span class="group-tag" style="--group-c:${g.color}">${escapeHtml(g.name)}</span>${by ? ' · ' + escapeHtml(t('groupBy').replace('{name}', by.name)) : ''}`]);
  }
  if(item.friendActivity) rows.push([ICONS.peopleIcon, escapeHtml(FriendActivity.peer(item))]);
  const checklist=type==='task'||type==='habit';
  const canShare=!g&&!item.friendActivity;
  const title=`<h2 class="details-title">${escapeHtml(item.title || '')}</h2>`;
  return `
    ${checklist?`<div class="details-heading">${title}${canShare?`<button type="button" class="popup-close details-link" data-action="share-item-link" data-kind="${type}" data-id="${escapeAttr(item.id)}" aria-label="${escapeAttr(t('itemShareLink'))}" title="${escapeAttr(t('itemShareLink'))}">${ICONS.linkIcon}</button>`:''}</div>`:title}
    ${rows.length ? `<div class="details-rows">${rows.map(([icon, text]) => `<div class="details-row">${icon}<span>${text}</span></div>`).join('')}</div>` : ''}
    ${g ? groupDoneHtml(item, type, day || dateKey(state.homeDate || today)) : ''}
    ${!checklist && canShare ? `<div class="occ-share-row">${type === 'event' && item.kind ? shareCardBtn(type, item.id) : ''}<button type="button" class="btn btn-outline btn-small share-card-btn" data-action="share-item-link" data-kind="${type}" data-id="${escapeAttr(item.id)}">${ICONS.shareIcon}<span>${t('itemShareLink')}</span></button></div>` : ''}
    ${checklist?itemDetailsChecklist(type,item,day):''}
    <div class="section-title">${t('description')}</div>
    ${item.description ? `<p class="details-desc">${escapeHtml(item.description)}</p>` : `<p class="details-desc empty">${t('detailsNoDescription')}</p>`}
    ${(item.photos || []).length ? `<div class="photo-add-row">${taskAttachmentsHtml(item.photos)}</div>` : ''}`;
}

function openItemDetails(type, id, originEl, occurrence){
  const item = findItem(type, id) || globalThis.FriendActivity?.find(type,id);
  if(!item) return;
  if(item.externalSource==='google'){GoogleCalendar.view(item);return;}
  state.popupOpen = true; state.popupType = type; state.navExpanded = false;
  state.editingId = null; state.editingParentId = null; state.popupSubView = null;
  const popup = document.getElementById('add-popup');
  const overlay = document.getElementById('popup-overlay');
  const day = occurrence || originEl?.dataset.date || originEl?.closest('.swipe-wrap')?.querySelector('[data-date]')?.dataset.date || dateKey(state.homeDate || today);
  const parent = type === 'task' ? findTaskOrSub(id).parent : null;
  const editable = !item.friendActivity && groupItemEditable(parent || item);
  const canComplete = (type === 'habit' || (type === 'task' && !item.friendActivity)) && !(parent || item).groupProgress;
  const status = canComplete ? itemDetailsCompletion(type,item,day,parent) : {};
  const checklist = type==='task'||type==='habit';
  const detailsAttrs = `data-type="${type}" data-id="${escapeAttr(id)}" data-date="${escapeAttr(day)}"`;
  popup.classList.toggle('has-item-details',checklist);
  const closeButton = `<button type="button" class="popup-close" data-action="close-popup" aria-label="${t('closeBtn')}">${ICONS.close}</button>`;
  popup.classList.remove('in-subview');
  popup.innerHTML = `
    <div class="popup-topbar${checklist?' details-item-topbar':''}">
      ${checklist?closeButton:''}
      <span class="popup-topbar-title">${typeLabel(type)}</span>
      ${checklist?'':closeButton}
      ${checklist&&editable?`<button type="button" class="popup-close details-delete" data-action="detail-item-delete" ${detailsAttrs} aria-label="${escapeAttr(t('deleteBtn'))}" title="${escapeAttr(t('deleteBtn'))}">${ICONS.trash}</button>`:''}
    </div>
    <div class="popup-body item-details${checklist?' details-checklist-item':''}" dir="${lang() === 'fa' ? 'rtl' : 'ltr'}" data-detail-id="${escapeAttr(id)}" data-detail-type="${type}" data-detail-day="${escapeAttr(day)}">
      ${itemDetailsHtml(type,item,day)}
      ${item.groupProgress ? groupProgressControl(item) : ''}
      ${canComplete ? `<div class="details-status-actions">
        <button type="button" class="details-status-toggle" data-action="detail-item-status" ${detailsAttrs} data-status="done" aria-pressed="${status.done}" aria-label="${escapeAttr(t('qsDone'))}" title="${escapeAttr(t('qsDone'))}">${ICONS.check}</button>
        <button type="button" class="details-status-toggle" data-action="detail-item-status" ${detailsAttrs} data-status="not_done" aria-pressed="${status.not_done}" aria-label="${escapeAttr(t('qsUndone'))}" title="${escapeAttr(t('qsUndone'))}">${ICONS.close}</button>
      </div>` : ''}
    </div>
    ${editable ? `<div class="pop-submit-bar details-edit-actions"><button class="pop-submit" data-action="edit-item" ${detailsAttrs}>${ICONS.pencilIcon}<span>${t('editBtn')}</span></button></div>` :
      item.friendActivity || (!parent && item.groupId) ? `<div class="pop-submit-bar details-edit-actions">${FriendActivity.visibilityButton(item,type,true)}</div>` : ''}`;
  if(originEl){
    const dev = document.getElementById('device').getBoundingClientRect(), o = originEl.getBoundingClientRect();
    popup.style.transformOrigin = `${o.left + o.width / 2 - dev.left}px ${o.top + o.height / 2 - dev.top}px`;
  } else popup.style.transformOrigin = '50% 90%';
  render();
  overlay.classList.add('show');
  requestAnimationFrame(() => { if(state.popupOpen) popup.classList.add('show'); });
}

async function updateItemDetailsStatus(button){
  const {type,id,date,status} = button.dataset;
  const shared = type==='habit' && globalThis.FriendActivity?.find('habit',id);
  const active = button.getAttribute('aria-pressed')==='true';
  if(shared){
    if(date > dateKey(today) || date < shared.startDate){ showToast(t('futureNotYet')); return; }
    if(button.disabled || active) return;
    button.disabled = true;
    try {
      await FriendActivity.update(shared.activityId,{done:status==='done',date});
      if(button.isConnected && state.popupOpen) openItemDetails(type,id,null,date);
    } catch(_) {
      showToast(t('saveFailed'));
    } finally {
      button.disabled = false;
    }
    return;
  }
  const parent = type==='task' ? findTaskOrSub(id).parent : null;
  const item = parent || findItem(type,id);
  if(!item || (active && item.groupId))return;
  const control = document.createElement('span');
  Object.assign(control.dataset,{
    action:parent?'toggle-subtask':type==='habit'?'toggle-habit':'toggle-task',
    id,date,
    ...(parent?{taskId:parent.id,subId:id}:{})
  });
  const popup = button.closest('#add-popup'), scroll = popup?.querySelector('.item-details')?.scrollTop || 0;
  applyQuicksetState(control,!active && status==='done',!active && status==='not_done');
  if(!parent)return; // The open parent panel updates its ring and pressed states in place.
  openItemDetails(type,id,null,date);
  const body = popup?.querySelector('.item-details');
  if(body) body.scrollTop=scroll;
  popup?.querySelector(`[data-action="detail-item-status"][data-status="${status}"]`)?.focus({preventScroll:true});
}

function closePopup(){
  if(tjMenuOwner?.closest('#add-popup')) closeTjMenu();
  state.popupOpen = false; state.editingId = null; state.editingParentId = null; state.popupSubView = null;
  document.getElementById('add-popup').classList.remove('show');
  document.getElementById('popup-overlay').classList.remove('show');
}

/* ---- main form body (per type) ---- */
function popupDateLabel(){
  if(!formDraft.dateSelected) return t('dateTitle');
  if(formDraft.timeMode !== 'range' || !formDraft.endDate) return formatDateLabel(formDraft.date);
  const count = daysBetween(parseDateKey(formDraft.date), parseDateKey(formDraft.endDate)) + 1;
  return t('dtDaysCount').replace('{n}', dig(count));
}
function popupTitleField(maxLength){
  return `<div class="float-field" dir="${lang()==='fa'?'rtl':'ltr'}"><input type="text" id="f-title" ${maxLength?`maxlength="${maxLength}"`:''} placeholder=" " value="${escapeAttr(formDraft.title)}" autocomplete="off"><label for="f-title">${t('titleLabel')}</label></div>`;
}

function popupReminderLabel(){
  const reminder = formDraft.notification;
  const fallback = t(reminder.delivery === 'alarm' ? 'deliveryAlarm' : 'reminderTitle');
  if(!reminder.type) return fallback;
  if(reminder.type === 'before' || reminder.type === 'countdown'){
    if(!formDraft.startTime || !formDraft.date) return fallback;
    const from = reminder.type === 'countdown' ? countdownStart(reminder) :
      new Date(atTimeOn(parseDateKey(formDraft.date), formDraft.startTime) - Math.max(1, Number(reminder.minutesBefore) || 15) * 60000);
    return dig(String(from.getHours()).padStart(2, '0') + ':' + String(from.getMinutes()).padStart(2, '0'));
  }
  const time = reminder.type === 'repeat' && !reminder.windowEnd ? formDraft.startTime || reminder.time : reminder.time;
  return time ? dig(time) : fallback;
}

function popupIconRow(type){
  const icons = [];
  icons.push({ key:'calendar', icon:ICONS.calendarIcon, label:popupDateLabel(), set:formDraft.dateSelected });
  if(!state.editingParentId) icons.push({ key:'repeat', icon:ICONS.repeatIcon, label:t('repeatTitle'), set: !!formDraft.recurrence.mode });
  icons.push({ key:'notification', icon:formDraft.notification.delivery==='alarm'?ICONS.alarmIcon:ICONS.bellIcon, label:popupReminderLabel(), set: !!formDraft.notification.type });
  if(type === 'habit'){
    icons.push({ key:'tracker', icon:formDraft.tracker?.kind === 'timer' ? ICONS.timerIcon : ICONS.counterIcon, set:!!formDraft.tracker, label:t('trackerTools') });
  }
  return `<div class="popup-icon-row">${icons.map(i => `<button type="button" class="popup-icon-btn ${i.set?'set':''} ${i.disabled?'disabled':''}" data-action="${i.disabled?'notification-coming-soon':'open-subview'}" data-sub="${i.key}" title="${escapeAttr(i.label)}">${i.icon.replace('<svg ','<svg aria-hidden="true" ')}<span class="popup-option-title">${escapeHtml(i.label)}</span></button>`).join('')}</div>`;
}

const TASK_ATTACHMENT_LIMIT = 3;

function taskAttachmentsHtml(attachments, editable = false){
  return attachments.map((url,i) => {
    const file = taskDocumentInfo(url);
    const image = typeof url === 'string' && /^(?:blob:|data:image\/(?:webp|jpeg|png|gif);base64,)/i.test(url);
    if(!file && !image) return '';
    const content = file
      ? `<a class="task-document-link" href="${escapeAttr(file.url)}" download="${escapeAttr(file.name)}">${ICONS.paperclip}<span>${escapeHtml(file.name)}</span></a>`
      : `<img loading="lazy" decoding="async" src="${escapeAttr(url)}" alt="">`;
    const remove = editable
      ? `<button type="button" class="rm" data-rmphoto="${i}" aria-label="${escapeAttr(t('removeAttachment'))}">${ICONS.close}</button>` : '';
    return `<div class="photo-thumb ${file?'document-thumb':''}">${content}${remove}</div>`;
  }).join('');
}

function descriptionBlock(withPhotos = true){
  return `
    <div class="field desc-wrap">
      <textarea id="f-description" placeholder="${t('description')}">${escapeHtml(formDraft.description||'')}</textarea>
      ${withPhotos ? `<button type="button" class="desc-clip-btn ${formPhotos.length?'has-files':''}" id="desc-clip-btn" aria-label="${escapeAttr(t('formAttachFile'))}">${ICONS.paperclip}</button>
      <input type="file" id="f-photo-input" accept="image/*,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,application/pdf,application/msword,application/vnd.ms-excel,application/vnd.ms-powerpoint,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.openxmlformats-officedocument.presentationml.presentation" multiple style="display:none;">` : ''}
    </div>
    ${withPhotos ? `<div class="photo-add-row" id="task-attachment-list">${taskAttachmentsHtml(formPhotos, true)}</div>` : ''}
  `;
}

function subtasksBlock(){
  return `
    <div class="field">
      <div class="subtasks-list" id="subtasks-list" role="group" aria-label="${escapeAttr(t('subtasksLabel'))}" tabindex="0">${subtasksListHtml()}</div>
      <button hidden type="button" class="add-ghost-btn${formSubtasks.length > 0 ? ' plus-only' : ''}" id="add-subtask-btn">${formSubtasks.length === 0 ? t(state.popupType==='habit'?'addSubhabit':'addSubtask') : '+'}</button>
    </div>`;
}

function subtasksListHtml(){
  return formSubtasks.map((s,i) => subtaskEditRowHtml(s,i)).join('');
}

function subtaskEditRowHtml(s,i){
  return `<div class="subtask-edit-row">
    <input type="text" value="${escapeAttr(subTitle(s))}" data-subidx="${i}" aria-label="${escapeAttr(t(state.popupType==='habit'?'subhabitTitle':'subtaskTitle'))}" placeholder="${t(state.popupType==='habit'?'subhabitTitle':'subtaskTitle')}">
    <button type="button" class="remove-x" data-rmsubtask="${i}" aria-label="${escapeAttr(t('removePhoto'))}">${ICONS.close}</button>
  </div>`;
}

function formBody(type){
  const parts = [popupIconRow(type)];
  if((type==='task'||type==='habit') && !state.editingParentId && !formDraft.groupId){
    parts.push(`<div class="popup-classification"><div class="workspace-category-field"><span id="popup-category-label">${t('workspaceCategory')}</span>
      <button type="button" class="tj-select" id="f-category" aria-expanded="false" aria-labelledby="popup-category-label popup-category-value"><span id="popup-category-value" class="tj-select-label">${escapeHtml(popupCategoryLabel())}</span>${TJ_CHEVRON}</button></div>${itemPriorityField()}</div>`);
  }else parts.push(itemPriorityField());
  if(type === 'task') parts.push(descriptionBlock());
  if(type === 'habit') parts.push(descriptionBlock(false));
  if(type === 'event'){ parts.unshift(eventKindRow()); parts.push(eventColorRow(), eventVisibilityRow(), eventLocationRow(), descriptionBlock(false)); } // events: a kind, a description, no photos
  return parts.join('');
}

function popupCategoryLabel(){
  if(formDraft.newCategory!==undefined)return formDraft.newCategory.trim()||t('workspaceNewCategory');
  return formDraft.category||t('workspaceNoCategory');
}

function openPopupCategoryMenu(button){
  if(tjMenuOwner===button){closeTjMenu();return;}
  const options=['',...workspaceCategories(state.popupType)];
  const creating=formDraft.newCategory!==undefined;
  const label=button.querySelector('.tj-select-label');
  const menu=tjMenu(button,`<div role="listbox" aria-label="${escapeAttr(t('workspaceCategory'))}">${options.map((name,i)=>{
    const active=!creating&&(formDraft.category||'')===name;
    return `<button type="button" class="tj-option ${active?'active':''}" role="option" aria-selected="${active}" data-category-option="${i}">${escapeHtml(name||t('workspaceNoCategory'))}</button>`;
  }).join('')}</div>
  <button type="button" class="tj-option workspace-category-add" data-category-add ${creating?'hidden':''}><span aria-hidden="true">${ICONS.add}</span> ${t('workspaceNewCategory')}</button>
  <div class="workspace-category-inline" ${creating?'':'hidden'}><input id="popup-category-name" type="text" maxlength="40" autocomplete="off" aria-label="${escapeAttr(t('workspaceCategoryName'))}" placeholder="${escapeAttr(t('workspaceCategoryName'))}" value="${escapeAttr(formDraft.newCategory||'')}"></div>`,'workspace-category-menu');
  const input=menu.querySelector('input');
  function focusInput(){
    tjPlaceMenu();
    menu.scrollTop=menu.scrollHeight;
    input.focus({preventScroll:true});
  }
  if(creating)focusInput();else menu.querySelector('.active')?.focus({preventScroll:true});
  input.addEventListener('input',()=>{
    formDraft.newCategory=input.value;
    label.textContent=popupCategoryLabel();
  });
  input.addEventListener('keydown',e=>{
    if(e.key==='Enter'&&!e.isComposing){e.preventDefault();closeTjMenu();button.focus({preventScroll:true});}
  });
  menu.addEventListener('click',e=>{
    const option=e.target.closest('[data-category-option]');
    if(option){
      delete formDraft.newCategory;
      formDraft.category=options[Number(option.dataset.categoryOption)];
      label.textContent=popupCategoryLabel();
      closeTjMenu();
      button.focus({preventScroll:true});
      return;
    }
    const add=e.target.closest('[data-category-add]');
    if(add){
      formDraft.newCategory='';
      menu.querySelector('.active')?.setAttribute('aria-selected','false');
      menu.querySelector('.active')?.classList.remove('active');
      add.hidden=true;
      input.parentElement.hidden=false;
      label.textContent=popupCategoryLabel();
      focusInput();
    }
  });
}

/* An event's kind (birthday: repeats every year; countdown: a days-left
   badge) and, for a countdown, quick presets. */
const EVENT_PRESETS = ['presetKonkur', 'presetExam', 'presetNowruz'];
function eventKindRow(){
  const k = formDraft.kind || '';
  return `<div class="event-kind-row" role="radiogroup" aria-label="${t('eventKind')}">
    ${[['', 'kindEvent'], ['birthday', 'kindBirthday'], ['countdown', 'kindCountdown']].map(([v, l]) => `<button type="button" class="tracker-chip ${k === v ? 'active' : ''}" data-ekind="${v}" role="radio" aria-checked="${k === v}">${t(l)}</button>`).join('')}
  </div>
  ${k === 'countdown' && !state.editingId ? `<div class="event-kind-row">${EVENT_PRESETS.map(p => `<button type="button" class="tracker-chip" data-epreset="${p}">${t(p)}</button>`).join('')}</div>` : ''}`;
}
function eventColorRow(){
  const cur = formDraft.color || '';
  return `<div class="color-row"><div class="lbl">${t('eventColor')}</div><div class="color-swatches" role="radiogroup" aria-label="${t('eventColor')}">
    <button type="button" class="color-swatch ${cur ? '' : 'active'}" data-ecolor="" style="--c:var(--event-color)" role="radio" aria-checked="${!cur}" aria-label="${t('defaultColor')}"></button>
    ${ITEM_COLOR_CHOICES.map(c => `<button type="button" class="color-swatch ${cur === c ? 'active' : ''}" data-ecolor="${c}" style="--c:${c}" role="radio" aria-checked="${cur === c}" aria-label="${c}"></button>`).join('')}
  </div></div>`;
}
function eventVisibilityRow(){
  return `<fieldset class="event-visibility-row"><legend>${t('eventShowIn')}</legend>
    <label><input type="checkbox" id="f-show-in-planning" ${formDraft.showInPlanning !== false ? 'checked' : ''}> ${t('planning')}</label>
    <label><input type="checkbox" id="f-show-in-occasions" ${formDraft.showInOccasions !== false ? 'checked' : ''}> ${t('occasionsDesktop')}</label>
  </fieldset>`;
}
function safeEventWebUrl(value){
  if(!value) return false;
  try { const url = new URL(value); return (url.protocol === 'https:' || url.protocol === 'http:') && !!url.hostname; }
  catch(e){ return false; }
}
function eventLocationRow(){
  return `<div class="event-location-row">
    <label for="f-event-location">${t('eventLocation')}</label>
    <input id="f-event-location" type="text" maxlength="500" value="${escapeAttr(formDraft.location || '')}" placeholder="${t('eventLocationHint')}">
    <label for="f-event-meeting-url">${t('eventMeetingUrl')}</label>
    <input id="f-event-meeting-url" type="url" inputmode="url" dir="ltr" maxlength="2048" value="${escapeAttr(formDraft.meetingUrl || '')}" placeholder="https://…">
  </div>`;
}
function applyEventKind(k){
  formDraft.kind = k;
  if(k === 'birthday'){
    formDraft.timeMode = 'single';
    formDraft.recurrence = { mode: 'yearly', interval: 1, anchor: formDraft.date, cal: isHijriPrimary() ? 'jalali' : primarySystem() };
  } else if(formDraft.recurrence.mode === 'yearly' && k === 'countdown') formDraft.recurrence = { mode: null, interval: 1, anchor: null, cal: null };
  if(k && !formDraft.notification.type) formDraft.notification = Object.assign({}, formDraft.notification, { type: 'time', time: '09:00' });
}
function applyEventPreset(p){
  formDraft.title = t(p);
  if(p === 'presetNowruz'){ // the next 1 Farvardin
    const j = toJalali(today.getFullYear(), today.getMonth() + 1, today.getDate());
    const g = toGregorian(j.jy + 1, 1, 1);
    formDraft.date = formDraft.endDate = dateKey(new Date(g.gy, g.gm - 1, g.gd));
    formDraft.dateSelected = true;
  }
}

/* ---- subviews ---- */
function renderPopupSubView(){
  const sub = state.popupSubView;
  const type = state.popupType;
  let title = '', content = '';
  if(sub === 'repeat'){ title = t('repeatTitle'); content = repeatSubviewHtml(type); }
  else if(sub === 'notification'){ title = t('reminderTitle'); content = notificationSubviewHtml(); }
  else if(sub === 'counter' || sub === 'timer'){
    title = t('trackerTools');
    const choices = [['counter','counterIcon','trackerCounter'],['timer','timerIcon','trackerTimer']];
    content = `<div class="reminder-delivery" role="group" aria-label="${escapeAttr(title)}">${choices.map(([kind,icon,label]) =>
      `<button type="button" class="btn ${sub===kind?'btn-primary':'btn-outline'}" data-action="open-subview" data-sub="${kind}" aria-pressed="${sub===kind}">${ICONS[icon]}<span>${t(label)}</span></button>`).join('')}</div>
      ${sub==='counter'?counterSubviewHtml():timerSubviewHtml()}`;
  }
  return `
    <div class="popup-subview-header">
      <button type="button" aria-label="${escapeAttr(t('tourBack'))}" class="popup-back" data-action="close-subview">${ICONS.arrowBack}</button>
      <div class="popup-subview-title">${title}</div>
    </div>
    ${content}
  `;
}

/* ---- repeat: daily (every N days), weekly (days of the week), monthly
   (a day of the month, every N months), yearly (a day of the year, every
   N years). Edited as a draft: only "Confirm" puts it on the item. ---- */
const REPEAT_MODES = ['interval', 'weekdays', 'monthly', 'yearly'];
const REPEAT_MAX = { interval: 30, monthly: 12, yearly: 10 };
let repeatDraft = null;

function startRepeatDraft(){
  const r = formDraft.recurrence;
  repeatDraft = {
    mode: REPEAT_MODES.includes(r.mode) ? r.mode : 'interval', // a new repeat starts as daily
    interval: Math.max(1, Number(r.interval) || 1),
    weekdays: new Set(formWeekdays),
    anchor: r.anchor || formDraft.date || dateKey(state.homeDate || today),
  };
}

/* "۱۵ام هر ماه" / "۲۵ مهر هر سال" for the picked day, in the main calendar. */
function repeatDayLabel(){
  const d = parseDateKey(repeatDraft.anchor);
  const p = calendarParts(d, primarySystem());
  if(repeatDraft.mode === 'monthly') return t('repeatMonthDay').replace('{d}', dig(p.d));
  return t('repeatYearDay').replace('{d}', `${dig(p.d)} ${monthNameFor(p.m - 1)}`);
}

function repeatSubviewHtml(type){
  const r = repeatDraft || (startRepeatDraft(), repeatDraft);
  const label = { interval: t('repeatDaily'), weekdays: t('repeatWeekly'), monthly: t('repeatMonthly'), yearly: t('repeatYearly') };
  const unit = { interval: t('repeatUnitDays'), monthly: t('repeatUnitMonths'), yearly: t('repeatUnitYears') };
  const hasRepeat = !!formDraft.recurrence.mode;
  return `
    <div class="repeat-mode-options" role="radiogroup" aria-label="${t('repeatTitle')}">
      ${REPEAT_MODES.map(o => `<label class="repeat-mode-choice"><input type="radio" name="repeat-mode" value="${o}" ${r.mode === o ? 'checked' : ''}><span>${label[o]}</span></label>`).join('')}
    </div>
    ${r.mode === 'weekdays' ? `
      <div class="rec-block">
        <div class="weekday-picker">${weekdayOrder().map(i => `<button type="button" data-wd="${i}" class="${r.weekdays.has(i)?'active':''}">${weekdayShort(i)}</button>`).join('')}</div>
      </div>` : ''}
    ${r.mode === 'monthly' || r.mode === 'yearly' ? `
      <div class="rec-block">
        <button type="button" class="dob-field-btn rec-day-btn" id="rec-day-btn">${ICONS.calendarIcon}<span>${repeatDayLabel()}</span></button>
        <div class="profile-hint">${t(r.mode === 'monthly' ? 'repeatMonthlyHint' : 'repeatYearlyHint')}</div>
      </div>` : ''}
    ${r.mode !== 'weekdays' ? `
      <div class="rec-block rec-every">
        <span>${t('repeatEvery')}</span>
        <div class="rec-stepper" dir="ltr">
          <button type="button" data-step="-1" aria-label="−" ${r.interval <= 1 ? 'disabled' : ''}>${ICONS.minus}</button>
          <b>${dig(r.interval)}</b>
          <button type="button" data-step="1" aria-label="+" ${r.interval >= REPEAT_MAX[r.mode] ? 'disabled' : ''}>${ICONS.add}</button>
        </div>
        <span>${unit[r.mode]}</span>
      </div>` : ''}
    <button type="button" class="btn btn-primary rec-confirm" id="rec-confirm">${t('dpDone')}</button>
    ${hasRepeat && type !== 'habit' ? `<button type="button" class="btn btn-outline rec-remove" id="rec-remove">${t('noRepeat')}</button>` : ''}
  `;
}

/* ---- reminder: at a time, every N hours from the start (until it's
   done), or N minutes before an event starts. A draft until "Confirm",
   like the repeat page. Delivered by js/core/notify.js. ---- */
const REMINDER_BEFORE_CHOICES = [5, 10, 15, 30, 60, 120, 1440];
/* "Over and over until it starts": from a day and time before the start
   (saved as minutes before it, so a repeating item gets it every time),
   every N minutes, up to the start. At most 7 days ahead. */
const COUNTDOWN_EVERY = [15, 30, 60, 120, 180, 360, 720, 1440];
const COUNTDOWN_MAX_LEAD = 10080;
function countdownStart(n){
  if(!formDraft.date || !formDraft.startTime) return null;
  const s = new Date(formDraft.date + 'T' + formDraft.startTime + ':00');
  return new Date(s.getTime() - n.leadMinutes * 60000);
}
function durationLabel(m){
  return m % 1440 === 0 ? t('durDays').replace('{n}', dig(m / 1440)) : m % 60 === 0 ? t('durHours').replace('{n}', dig(m / 60)) : t('durMinutes').replace('{n}', dig(m));
}
let reminderDraft = null;
/* A one-time task's reminder is a real moment: never in the past, and it
   may fall up to 7 days after the task's day (the hours run on past
   midnight, js/core/dropdown.js). A later day stretches the task into a
   range up to that day, so it isn't overdue before its reminder. */
const REMINDER_MAX_DAYS = 7;
const reminderSpans = () => state.popupType === 'task' && !formDraft.recurrence.mode;

function startReminderDraft(){
  const n = formDraft.notification;
  reminderDraft = {
    delivery:n.delivery==='alarm'?'alarm':'notification',
    type: n.type || 'time', time: n.time || formDraft.startTime || '09:00', date: n.date || null,
    repeatHours: Math.min(12, Math.max(1, Number(n.repeatHours) || 1)),
    windowEnd: n.windowEnd || null,
    minutesBefore: n.minutesBefore || 15, text: n.text || '',
    leadMinutes: Math.min(COUNTDOWN_MAX_LEAD, Math.max(15, Number(n.leadMinutes) || 1440)),
    everyMinutes: n.type === 'repeat' ? (n.windowEnd ? Number(n.everyMinutes) : (Number(n.repeatHours) || 1) * 60) : (COUNTDOWN_EVERY.includes(Number(n.everyMinutes)) ? Number(n.everyMinutes) : 60),
  };
}

function notificationSubviewHtml(){
  const n = reminderDraft || (startReminderDraft(), reminderDraft);
  const isEvent = state.popupType === 'event';
  const types = ['time', 'repeat'].concat(isEvent ? ['before'] : []).concat(state.popupType !== 'habit' ? ['countdown'] : []);
  const label = { time: t('atATime'), repeat: t('repeating'), before: t('reminderBefore'), countdown: t('reminderCountdown') };
  const beforeLabel = m => m % 1440 === 0 ? t('reminderDaysBefore').replace('{n}', dig(m / 1440))
    : m % 60 === 0 ? t('reminderHoursBefore').replace('{n}', dig(m / 60)) : t('reminderMinutesBefore').replace('{n}', dig(m));
  const permission = notifyPermission(); // js/core/notify.js (the app has no Notification object)
  return `
    <div class="reminder-delivery" role="group" aria-label="${escapeAttr(t('reminderDelivery'))}">${[['notification','bellIcon','deliveryNotification'],['alarm','alarmIcon','deliveryAlarm']].map(([value,icon,label])=>`<button type="button" class="btn ${n.delivery===value?'btn-primary':'btn-outline'}" data-reminder-delivery="${value}" aria-pressed="${n.delivery===value}">${ICONS[icon]||ICONS.bellIcon}<span>${t(label)}</span></button>`).join('')}</div>
    ${n.delivery==='alarm'?alarmDeliveryOptionsHtml():''}
    <select class="settings-select" id="notif-type-select" style="width:100%;">
      ${types.map(o => `<option value="${o}" ${n.type === o ? 'selected' : ''}>${label[o]}</option>`).join('')}
    </select>
    ${n.type === 'time' ? `<div class="rec-block rec-every"><span>${t('reminderAt')}</span><input type="time" id="f-notif-time" value="${n.time}"
      ${reminderSpans() ? `data-base="${formDraft.date}" data-span="${REMINDER_MAX_DAYS}" data-date="${n.date || formDraft.date}"` : ''}></div>
      ${reminderSpans() && n.date && n.date > formDraft.date ? `<div class="profile-hint">${t('reminderNextDayHint').replace('{d}', tjDayLabel(n.date))}</div>` : ''}` : ''}
    ${n.type === 'repeat' ? `
      <label class="rec-block dp-time-check"><input type="checkbox" id="notif-window" ${n.windowEnd ? 'checked' : ''}><span>${t('reminderWindow')}</span></label>
      ${n.windowEnd ? `
        <label class="rec-block rec-every"><span>${t('startTime')}</span><input type="time" id="f-window-start" value="${escapeAttr(n.time)}"></label>
        <label class="rec-block rec-every"><span>${t('endTime')}</span><input type="time" id="f-window-end" value="${escapeAttr(n.windowEnd)}"></label>
        <div class="rec-block window-interval"><span class="field-label">${t('repeatEvery')}</span>
          <label>${t('windowHours')} <input type="number" id="f-window-hours" min="0" max="24" step="1" inputmode="numeric" value="${Math.floor(n.everyMinutes / 60)}"></label>
          <label>${t('windowMinutes')} <input type="number" id="f-window-minutes" min="0" max="59" step="1" inputmode="numeric" value="${n.everyMinutes % 60}"></label>
        </div><p class="profile-hint">${t('reminderWindowHint')}</p>
      ` : `
      <div class="rec-block rec-every">
        <span>${t('repeatEvery')}</span>
        <div class="rec-stepper" dir="ltr">
          <button type="button" data-hstep="-1" aria-label="−" ${n.repeatHours <= 1 ? 'disabled' : ''}>${ICONS.minus}</button><b>${dig(n.repeatHours)}</b><button type="button" data-hstep="1" aria-label="+" ${n.repeatHours >= 12 ? 'disabled' : ''}>${ICONS.add}</button>
        </div>
        <span>${t('reminderHoursUnit')}</span>
      </div>
      <div class="profile-hint">${t('reminderRepeatHint').replace('{t}', `<span dir="ltr">${dig(formDraft.startTime || n.time)}</span>`)}</div>`}` : ''}
    ${n.type === 'before' ? (formDraft.startTime ? `
      <div class="rec-block"><select class="settings-select" id="notif-before-select" style="width:100%;">
        ${REMINDER_BEFORE_CHOICES.map(m => `<option value="${m}" ${n.minutesBefore === m ? 'selected' : ''}>${beforeLabel(m)}</option>`).join('')}
      </select></div>` : `<div class="profile-hint rec-block">${t('reminderNeedsStart')}</div>`) : ''}
    ${n.type === 'countdown' ? (formDraft.startTime ? (() => {
      const from = countdownStart(n);
      const times = Math.floor(n.leadMinutes / n.everyMinutes) + 1;
      return `
      <div class="rec-block"><span class="field-label">${t('countdownFrom')}</span>
        <button type="button" class="dob-field-btn rec-day-btn" id="countdown-from">${ICONS.calendarIcon}<span>${formatDateLabel(dateKey(from))} · <span dir="ltr">${dig(String(from.getHours()).padStart(2, '0') + ':' + String(from.getMinutes()).padStart(2, '0'))}</span></span></button></div>
      <div class="rec-block"><span class="field-label">${t('countdownEvery')}</span>
        <select class="settings-select" id="countdown-every" style="width:100%;">
          ${COUNTDOWN_EVERY.filter(m => m <= n.leadMinutes).map(m => `<option value="${m}" ${n.everyMinutes === m ? 'selected' : ''}>${durationLabel(m)}</option>`).join('')}
        </select></div>
      <div class="profile-hint">${t('countdownHint').replace('{lead}', durationLabel(n.leadMinutes)).replace('{every}', durationLabel(n.everyMinutes)).replace('{n}', dig(times))}</div>`;
    })() : `<div class="profile-hint rec-block">${t('reminderNeedsStart')}</div>`) : ''}
    <div class="field rec-block"><input type="text" id="f-notif-text" placeholder="${t('customReminderText')}" value="${escapeAttr(n.text)}" maxlength="200"></div>
    ${permission !== 'granted' ? `<div class="profile-hint">${t(permission === 'denied' ? 'notifBlockedHint' : permission === 'unsupported' ? 'notifUnsupportedHint' : 'notifAskHint')}</div>` : ''}
    <button type="button" class="btn btn-primary rec-confirm" id="notif-confirm">${t('dpDone')}</button>
    ${formDraft.notification.type ? `<button type="button" class="btn btn-outline rec-remove" id="notif-remove">${t('noReminder')}</button>` : ''}
  `;
}

/* ---- a habit's counter / timer: a draft until "Confirm", like the
   repeat page. Only one of the two at a time. ---- */
let trackerDraft = null;
const TIMER_QUICK_MINUTES = [5, 10, 15, 20, 30, 45, 60];

function startTrackerDraft(kind){
  const cur = formDraft.tracker && formDraft.tracker.kind === kind ? formDraft.tracker : null;
  trackerDraft = kind === 'counter'
    ? { kind, withTarget: !!(cur && cur.target), target: (cur && cur.target) || 8 }
    : { kind, mode: (cur && cur.mode) || 'up', minutes: (cur && cur.minutes) || 20 };
}

function counterSubviewHtml(){
  const d = trackerDraft || (startTrackerDraft('counter'), trackerDraft);
  return `
    <select class="settings-select" id="ctr-mode" style="width:100%;">
      <option value="free" ${!d.withTarget ? 'selected' : ''}>${t('trackerFree')}</option>
      <option value="target" ${d.withTarget ? 'selected' : ''}>${t('trackerWithTarget')}</option>
    </select>
    ${d.withTarget ? `
      <div class="rec-block rec-every">
        <span>${t('trackerTargetLabel')}</span>
        <div class="rec-stepper" dir="ltr">
          <button type="button" data-tstep="-1" aria-label="−" ${d.target <= 1 ? 'disabled' : ''}>${ICONS.minus}</button>
          <input type="number" id="ctr-target" class="tracker-num" min="1" max="${COUNTER_MAX_TARGET}" value="${d.target}" inputmode="numeric">
          <button type="button" data-tstep="1" aria-label="+" ${d.target >= COUNTER_MAX_TARGET ? 'disabled' : ''}>${ICONS.add}</button>
        </div>
        <span>${t('trackerTimes')}</span>
      </div>` : ''}

    <button type="button" class="btn btn-primary rec-confirm" id="tracker-confirm">${t('dpDone')}</button>
    ${formDraft.tracker?.kind === 'counter' ? `<button type="button" class="btn btn-outline rec-remove" id="tracker-remove">${t('trackerNoCounter')}</button>` : ''}
  `;
}

function timerSubviewHtml(){
  const d = trackerDraft || (startTrackerDraft('timer'), trackerDraft);
  return `
    <select class="settings-select" id="tmr-mode" style="width:100%;">
      <option value="up" ${d.mode === 'up' ? 'selected' : ''}>${t('trackerUp')}</option>
      <option value="down" ${d.mode === 'down' ? 'selected' : ''}>${t('trackerDown')}</option>
    </select>
    ${d.mode === 'down' ? `
      <div class="rec-block rec-every">
        <span>${t('trackerFor')}</span>
        <div class="rec-stepper" dir="ltr">
          <button type="button" data-mstep="-5" aria-label="−" ${d.minutes <= 1 ? 'disabled' : ''}>${ICONS.minus}</button>
          <input type="number" id="tmr-minutes" class="tracker-num" min="1" max="${TIMER_MAX_MINUTES}" value="${d.minutes}" inputmode="numeric">
          <button type="button" data-mstep="5" aria-label="+" ${d.minutes >= TIMER_MAX_MINUTES ? 'disabled' : ''}>${ICONS.add}</button>
        </div>
        <span>${t('trackerMinutes')}</span>
      </div>
      <div class="tracker-chips">${TIMER_QUICK_MINUTES.map(m => `<button type="button" class="tracker-chip ${d.minutes === m ? 'active' : ''}" data-mins="${m}">${dig(m)}</button>`).join('')}</div>` : ''}

    <button type="button" class="btn btn-primary rec-confirm" id="tracker-confirm">${t('dpDone')}</button>
    ${formDraft.tracker?.kind === 'timer' ? `<button type="button" class="btn btn-outline rec-remove" id="tracker-remove">${t('trackerNoTimer')}</button>` : ''}
  `;
}

function wireTrackerSubview(){
  const d = trackerDraft;
  const num = (v, max) => Math.min(max, Math.max(1, Math.round(Number(v) || 1)));
  document.getElementById('ctr-mode')?.addEventListener('change', e => { d.withTarget = e.target.value === 'target'; renderPopupBody(); });
  document.getElementById('tmr-mode')?.addEventListener('change', e => { d.mode = e.target.value === 'down' ? 'down' : 'up'; renderPopupBody(); });
  document.getElementById('ctr-target')?.addEventListener('change', e => { d.target = num(e.target.value, COUNTER_MAX_TARGET); renderPopupBody(); });
  document.getElementById('tmr-minutes')?.addEventListener('change', e => { d.minutes = num(e.target.value, TIMER_MAX_MINUTES); renderPopupBody(); });
  document.querySelectorAll('[data-tstep]').forEach(b => b.addEventListener('click', () => { d.target = num(d.target + Number(b.dataset.tstep), COUNTER_MAX_TARGET); renderPopupBody(); }));
  document.querySelectorAll('[data-mstep]').forEach(b => b.addEventListener('click', () => {
    const step = Number(b.dataset.mstep);
    d.minutes = num(d.minutes <= 5 && step < 0 ? d.minutes - 1 : d.minutes + step, TIMER_MAX_MINUTES); renderPopupBody();
  }));
  document.querySelectorAll('[data-mins]').forEach(b => b.addEventListener('click', () => { d.minutes = Number(b.dataset.mins); renderPopupBody(); }));
  document.getElementById('tracker-confirm')?.addEventListener('click', () => {
    // The typed number counts even if the field wasn't left first.
    const ti = document.getElementById('ctr-target'), mi = document.getElementById('tmr-minutes');
    if(ti) d.target = num(ti.value, COUNTER_MAX_TARGET);
    if(mi) d.minutes = num(mi.value, TIMER_MAX_MINUTES);
    formDraft.tracker = d.kind === 'counter'
      ? { kind: 'counter', target: d.withTarget ? d.target : null }
      : { kind: 'timer', mode: d.mode, minutes: d.mode === 'down' ? d.minutes : null };
    trackerDraft = null; state.popupSubView = null;
    renderPopupBody();
  });
  document.getElementById('tracker-remove')?.addEventListener('click', () => {
    formDraft.tracker = null; trackerDraft = null; state.popupSubView = null;
    renderPopupBody();
  });
}

/* ---- master body renderer + wiring ---- */
function renderPopupBody(){
  const body = document.querySelector('#add-popup .popup-body');
  if(!body) return;
  body.closest('#add-popup').toggleAttribute('data-compact-selects',['task','habit'].includes(state.popupType));
  if(tjMenuOwner?.closest('#add-popup')) closeTjMenu();
  // A subpage (repeat, reminder) has its own Confirm: the form's Save hides meanwhile.
  document.getElementById('add-popup')?.classList.toggle('in-subview', !!state.popupSubView);
  if(state.popupSubView){
    body.innerHTML = renderPopupSubView();
    wireSubviewInteractivity();
    return;
  }
  if(formDraft.friendTarget){
    body.innerHTML=`<div class="popup-title-row">${popupTitleField(160)}</div>
      <div class="popup-icon-row"><button type="button" class="popup-icon-btn ${formDraft.dateSelected?'set':''}" id="friend-popup-date">${ICONS.calendarIcon}<span class="popup-option-title">${escapeHtml(popupDateLabel())}</span></button>
      ${formDraft.dateSelected?`<button type="button" class="btn btn-small" id="friend-popup-clear-date" aria-label="${escapeAttr(t('remove')+' '+t('dateTitle'))}">${ICONS.close}</button>`:''}</div>`;
    body.querySelector('#friend-popup-date').onclick=()=>{
      openDatePicker({value:formDraft.date,title:t('dateTitle'),onPick:day=>{formDraft.date=day;formDraft.dateSelected=true;renderPopupBody();}});
    };
    body.querySelector('#friend-popup-clear-date')?.addEventListener('click',()=>{formDraft.dateSelected=false;renderPopupBody();});
  }else{
  body.innerHTML = `
    <div class="popup-title-row">
      ${popupTitleField()}
      <button type="button" class="item-sticker-trigger" data-sticker-picker aria-haspopup="dialog" aria-expanded="false" aria-label="${escapeAttr(t('itemSticker'))}">${itemStickerHtml(formDraft)||ICONS.sticker}</button>
    </div>
    ${((state.popupType === 'task' && !state.editingParentId)||state.popupType === 'habit'&&!formDraft.groupId) ? subtasksBlock() : ''}
    ${formBody(state.popupType)}
    ${groupFieldHtml()}
    ${state.popupType === 'task' && !state.editingParentId && formDraft.endTime ? `<label class="field-label"><input type="checkbox" id="f-end-alarm" ${formDraft.endAlarm ? 'checked' : ''}> ${t('taskEndAlarm')}</label>` : ''}
  `;
    wireMainFormInteractivity();
    body.querySelector('#f-category')?.addEventListener('click',e=>openPopupCategoryMenu(e.currentTarget));
  }
  // The Save button always sits at the bottom; it only works with a title.
  const titleInput = document.getElementById('f-title');
  const submitBtn = document.getElementById('popup-submit');
  const paint = () => submitBtn.classList.toggle('needs-title', !titleInput.value.trim());
  paint();
  titleInput.addEventListener('input', () => { formDraft.title = titleInput.value; paint(); });
}

function openItemStickerMenu(anchor){
  if(tjMenuOwner === anchor){ closeTjMenu(); return; }
  const menu = tjMenu(anchor, itemStickerOptionsHtml(), 'sticker-popover');
  menu.setAttribute('role','dialog');
  menu.setAttribute('aria-label',t('itemSticker'));
  menu.querySelector('[aria-pressed="true"]')?.focus({preventScroll:true});
  menu.addEventListener('click', event => {
    const button = event.target.closest('[data-item-sticker]');
    if(!button) return;
    formDraft.sticker = button.dataset.itemSticker;
    anchor.innerHTML = itemStickerHtml(formDraft) || ICONS.sticker;
    closeTjMenu();
    anchor.focus({preventScroll:true});
  });
}

function groupFieldHtml(){
  if(state.editingParentId || (!groupsAvailable()&&!REAL_LOGIN_DISABLED) || !state.groups.some(x => groupCanAdd(x) || x.id === formDraft.groupId)) return '';
  const g = formDraft.groupId ? groupById(formDraft.groupId) : null;
  return `
    <div class="field group-field"${g ? ` style="--group-c:${escapeAttr(g.color)}"` : ''}>
      <label class="field-label" for="f-group">${t('groupField')}</label>
      <div class="group-select-wrap">${g ? '<span class="group-dot" aria-hidden="true"></span>' : ''}
        <select class="settings-select" id="f-group" style="width:100%;">
          <option value="">${t('groupNone')}</option>
          ${state.groups.filter(x => groupCanAdd(x) || x.id === formDraft.groupId).map(x => `<option value="${escapeAttr(x.id)}" ${x.id === formDraft.groupId ? 'selected' : ''}>${escapeHtml(x.name)}</option>`).join('')}
        </select>
      </div>
      ${g?.supergroup && state.popupType === 'task' && !REAL_LOGIN_DISABLED ? `
        <label class="field-label" for="f-assignee">${t('groupAssignee')}</label>
        <select class="settings-select" id="f-assignee" required>
          <option value="">${t('groupChooseAssignee')}</option>
          ${g.members.map(m => `<option value="${escapeAttr(String(m.id))}" ${String(m.id) === formDraft.groupAssignee ? 'selected' : ''}>${escapeHtml(m.name)}</option>`).join('')}
        </select>` : g && state.popupType !== 'event' ? `
        <label class="field-label" for="f-done-mode" style="margin-top:10px;">${t('groupDoneMode')}</label>
        <select class="settings-select" id="f-done-mode" style="width:100%;">
          <option value="each" ${formDraft.doneMode !== 'shared' ? 'selected' : ''}>${t('groupDoneEach')}</option>
          <option value="shared" ${formDraft.doneMode === 'shared' ? 'selected' : ''}>${t('groupDoneShared')}</option>
        </select>` : ''}
      ${g && state.popupType === 'habit' ? challengeFieldHtml() : ''}
    </div>`;
}

function wireMainFormInteractivity(){
  document.getElementById('f-group')?.addEventListener('change',e=>{formDraft.groupId=e.target.value;formDraft.groupAssignee='';renderPopupBody();});
  document.getElementById('f-assignee')?.addEventListener('change',e=>{formDraft.groupAssignee=e.target.value;});
  document.getElementById('f-done-mode')?.addEventListener('change',e=>{formDraft.doneMode=e.target.value==='shared'?'shared':'each';});

  document.querySelector('[data-sticker-picker]')?.addEventListener('click', event => openItemStickerMenu(event.currentTarget));
  document.getElementById('f-priority')?.addEventListener('change',e=>{formDraft.priority=Number(e.target.value);});
  document.getElementById('f-end-alarm')?.addEventListener('change', e => { formDraft.endAlarm = e.target.checked; });
  document.querySelectorAll('[data-ecolor]').forEach(b => b.addEventListener('click', () => { formDraft.color = b.dataset.ecolor; renderPopupBody(); }));
  document.getElementById('f-show-in-planning')?.addEventListener('change', e => { formDraft.showInPlanning = e.target.checked; });
  document.getElementById('f-show-in-occasions')?.addEventListener('change', e => { formDraft.showInOccasions = e.target.checked; });
  document.getElementById('f-event-location')?.addEventListener('input', e => { formDraft.location = e.target.value; });
  document.getElementById('f-event-meeting-url')?.addEventListener('input', e => { formDraft.meetingUrl = e.target.value; });
  document.querySelectorAll('[data-ekind]').forEach(b => b.addEventListener('click', () => { applyEventKind(b.dataset.ekind); renderPopupBody(); }));
  document.querySelectorAll('[data-epreset]').forEach(b => b.addEventListener('click', () => { applyEventPreset(b.dataset.epreset); renderPopupBody(); }));
  document.getElementById('f-challenge')?.addEventListener('change', e => { formDraft.challenge = Number(e.target.value) || 0; });
  document.getElementById('f-description')?.addEventListener('input', e => { formDraft.description = e.target.value; });
  wireTaskAttachments();
  wireSubtaskEditor();
}

function wireTaskAttachments(){
  const picker = document.getElementById('f-photo-input');
  if(!picker) return;
  document.getElementById('desc-clip-btn').addEventListener('click', () => picker.click());
  const paint = () => {
    const list = document.getElementById('task-attachment-list');
    if(list) list.innerHTML = taskAttachmentsHtml(formPhotos, true);
    document.getElementById('desc-clip-btn')?.classList.toggle('has-files', !!formPhotos.length);
  };
  document.getElementById('task-attachment-list').addEventListener('click', event => {
    const remove = event.target.closest('[data-rmphoto]');
    if(!remove) return;
    formPhotos.splice(Number(remove.dataset.rmphoto),1);
    paint();
    document.getElementById('desc-clip-btn')?.focus({preventScroll:true});
  });
  picker.addEventListener('change', async () => {
    const draft = formDraft, owner = String(state.profile.userId || '');
    const room = TASK_ATTACHMENT_LIMIT - formPhotos.length - (draft.attachmentReads || 0);
    const selected = Array.from(picker.files);
    picker.value = '';
    if(selected.length > room) showToast(t('attachmentLimit'));
    const files = selected.slice(0, Math.max(0, room)).filter(file => {
      if(file.size > MAX_UPLOAD_BYTES){ showToast(t('fileTooLarge')); return false; }
      return true;
    });
    if(!files.length) return;
    draft.attachmentReads = (draft.attachmentReads || 0) + files.length;
    const results = await Promise.all(files.map(async file => {
      try {
        if(file.type.startsWith('image/')){
          const image = await new Promise(resolve => imageToWebp(file,1280,(url,error) => resolve({url,error})));
          return image;
        }
        if(!/\.(?:pdf|docx?|xlsx?|pptx?)$/i.test(file.name)) return {error:'attachmentFormat'};
        const data = await taskDocumentData(file, file.name);
        return taskDocumentInfo(data) ? {url:data} : {error:'attachmentFormat'};
      } catch(_) { return {error:'photoReadFailed'}; }
    }));
    draft.attachmentReads -= files.length;
    if(formDraft !== draft || String(state.profile.userId || '') !== owner || !state.popupOpen) return;
    results.forEach(({url,error}) => {
      if(url) formPhotos.push(url);
      else showToast(t(error || 'photoReadFailed'));
    });
    paint();
  });
}

/* Change only the affected row: existing inputs, selections and outer scroll
   survive additions/removals, and only the appended row receives animation. */
function wireSubtaskEditor(){
  const list = document.getElementById('subtasks-list');
  const add = document.getElementById('add-subtask-btn');
  if(!list) return;
  const paintAdd = () => {
    if(!add) return;
    const last = formSubtasks[formSubtasks.length - 1];
    const waitingForText = state.popupType === 'task' &&
      (!document.getElementById('f-title').value.trim() || !!last && !subTitle(last).trim());
    add.hidden = formSubtasks.length >= 10 || waitingForText;
    add.classList.toggle('plus-only', formSubtasks.length > 0);
    add.textContent = formSubtasks.length ? '+' : t(state.popupType==='habit'?'addSubhabit':'addSubtask');
    add.setAttribute('aria-label', t(state.popupType==='habit'?'addSubhabit':'addSubtask'));
  };
  paintAdd();
  document.getElementById('f-title').addEventListener('input', paintAdd);
  add?.addEventListener('click', () => {
    if(add.hidden) return;
    const index = formSubtasks.length;
    formSubtasks.push(newSubtask({ date: formDraft.date }, ''));
    list.insertAdjacentHTML('beforeend', subtaskEditRowHtml(formSubtasks[index], index));
    const row = list.lastElementChild;
    row.classList.add('subtask-enter');
    row.addEventListener('animationend', () => row.classList.remove('subtask-enter'), { once:true });
    row.querySelector('input').focus({ preventScroll:true });
    list.scrollTop = list.scrollHeight;
    paintAdd();
  });
  list.addEventListener('input', e => {
    if(!e.target.matches('[data-subidx]')) return;
    const sub = formSubtasks[Number(e.target.dataset.subidx)];
    if(sub) sub.title = sub.text = e.target.value;
    paintAdd();
  });
  list.addEventListener('click', e => {
    const button = e.target.closest('[data-rmsubtask]');
    if(!button) return;
    const index = Number(button.dataset.rmsubtask);
    const priorScroll = list.scrollTop;
    formSubtasks.splice(index, 1);
    button.closest('.subtask-edit-row').remove();
    Array.from(list.children).forEach((row,i) => {
      row.querySelector('input').dataset.subidx = i;
      row.querySelector('button').dataset.rmsubtask = i;
    });
    paintAdd();
    (list.children[Math.min(index, list.children.length - 1)]?.querySelector('input') || (add && !add.hidden ? add : document.getElementById('f-title')))?.focus({ preventScroll:true });
    list.scrollTop = priorScroll;
  });
}

function wireSubviewInteractivity(){
  const sub = state.popupSubView;
  if(sub === 'repeat'){
    const r = repeatDraft;
    document.querySelector('.repeat-mode-options')?.addEventListener('change', e => {
      r.mode = e.target.value;
      r.interval = Math.min(r.interval, REPEAT_MAX[r.mode] || r.interval);
      renderPopupBody();
      document.querySelector('.repeat-mode-options input:checked')?.focus({preventScroll:true});
    });
    document.querySelectorAll('.rec-stepper [data-step]').forEach(b => b.addEventListener('click', () => {
      r.interval = Math.min(REPEAT_MAX[r.mode] || 1, Math.max(1, r.interval + Number(b.dataset.step)));
      renderPopupBody();
    }));
    document.querySelectorAll('.weekday-picker button').forEach(b => b.addEventListener('click', () => {
      const i = Number(b.dataset.wd);
      if(r.weekdays.has(i)) r.weekdays.delete(i); else r.weekdays.add(i);
      b.classList.toggle('active', r.weekdays.has(i));
    }));
    // Monthly: which day of the month; yearly: which day of the year.
    document.getElementById('rec-day-btn')?.addEventListener('click', () => openDatePicker({
      title: t(r.mode === 'monthly' ? 'repeatPickDayMonth' : 'repeatPickDayYear'),
      value: r.anchor, min: dateKey(stepYear(today, -1)), max: dateKey(stepYear(today, 5)),
      onPick: v => { r.anchor = v; renderPopupBody(); },
    }));
    document.getElementById('rec-confirm')?.addEventListener('click', () => {
      if(r.mode === 'weekdays' && !r.weekdays.size){ showToast(t('weekdaysRequired')); return; }
      formDraft.recurrence = {
        mode: r.mode, interval: r.mode === 'weekdays' ? 1 : r.interval,
        anchor: r.mode === 'monthly' || r.mode === 'yearly' ? r.anchor : null,
        cal: r.mode === 'monthly' || r.mode === 'yearly' ? primarySystem() : null,
      };
      formWeekdays = new Set(r.weekdays);
      repeatDraft = null; state.popupSubView = null;
      renderPopupBody();
    });
    document.getElementById('rec-remove')?.addEventListener('click', () => {
      formDraft.recurrence = { mode: null, interval: 1, anchor: null, cal: null };
      formWeekdays = new Set();
      repeatDraft = null; state.popupSubView = null;
      renderPopupBody();
    });
  } else if(sub === 'counter' || sub === 'timer'){
    wireTrackerSubview();
  } else if(sub === 'notification'){
    const n = reminderDraft;
    document.querySelectorAll('[data-reminder-delivery]').forEach(button=>button.addEventListener('click',()=>{n.delivery=button.dataset.reminderDelivery;renderPopupBody();}));
    document.getElementById('alarm-permission-settings')?.addEventListener('click',()=>androidApp?.openAlarmSettings?.());
    document.getElementById('alarm-preview')?.addEventListener('click',()=>{if(typeof AppAlarm!=='undefined')AppAlarm.preview(formDraft.title||typeLabel(state.popupType),n.text||'');});
    document.getElementById('notif-window')?.addEventListener('change', e => {
      n.windowEnd = e.target.checked ? (formDraft.endTime || '18:00') : null;
      if(e.target.checked) n.time = formDraft.startTime || n.time;
      renderPopupBody();
    });
    document.getElementById('f-window-start')?.addEventListener('input', e => { n.time = e.target.value; });
    document.getElementById('f-window-end')?.addEventListener('input', e => { n.windowEnd = e.target.value; });
    const readWindowInterval = () => {
      const hours = Number(document.getElementById('f-window-hours').value), minutes = Number(document.getElementById('f-window-minutes').value);
      n.everyMinutes = Number.isInteger(hours) && hours >= 0 && hours <= 24 && Number.isInteger(minutes) && minutes >= 0 && minutes <= 59 ? hours * 60 + minutes : NaN;
    };
    ['f-window-hours','f-window-minutes'].forEach(id => document.getElementById(id)?.addEventListener('input', readWindowInterval));
    document.getElementById('notif-type-select')?.addEventListener('change', e => { n.type = e.target.value; renderPopupBody(); });
    document.getElementById('f-notif-time')?.addEventListener('input', e => {
      const had = n.date;
      n.time = e.target.value; n.date = e.target.dataset.date || null;
      if(reminderSpans() && (had || formDraft.date) !== (n.date || formDraft.date)) renderPopupBody(); // the day hint
    });
    document.querySelectorAll('[data-hstep]').forEach(b => b.addEventListener('click', () => {
      n.repeatHours = Math.min(12, Math.max(1, n.repeatHours + Number(b.dataset.hstep))); renderPopupBody();
    }));
    document.getElementById('notif-before-select')?.addEventListener('change', e => { n.minutesBefore = Number(e.target.value); });
    document.getElementById('countdown-every')?.addEventListener('change', e => { n.everyMinutes = Number(e.target.value); renderPopupBody(); });
    document.getElementById('countdown-from')?.addEventListener('click', () => {
      // Pick the day and time to start from: up to 7 days before the start.
      const start = new Date(formDraft.date + 'T' + formDraft.startTime + ':00');
      const from = countdownStart(n);
      openDatePicker({
        title: t('countdownFrom'), value: dateKey(from), max: formDraft.date, min: dateKey(addDays(parseDateKey(formDraft.date), -7)),
        time: { start: String(from.getHours()).padStart(2, '0') + ':' + String(from.getMinutes()).padStart(2, '0') },
        onPick: (v, _end, picked) => {
          const at = new Date(v + 'T' + ((picked && picked.start) || '09:00') + ':00');
          const lead = Math.round((start - at) / 60000);
          if(lead < 15){ showToast(t('countdownTooLate')); return; }
          if(lead > COUNTDOWN_MAX_LEAD){ showToast(t('countdownTooEarly')); return; }
          n.leadMinutes = lead;
          if(n.everyMinutes > lead) n.everyMinutes = COUNTDOWN_EVERY.filter(m => m <= lead).pop() || 15;
          renderPopupBody();
        },
      });
    });
    document.getElementById('f-notif-text')?.addEventListener('input', e => { n.text = e.target.value; });
    document.getElementById('notif-confirm')?.addEventListener('click', () => {
      if(n.type === 'repeat' && document.getElementById('notif-window')?.checked && !reminderWindowSpec(n)){ showToast(t('reminderWindowInvalid')); return; }
      if(n.type === 'time' && !n.time){ showToast(t('reminderTimeRequired')); return; }
      if((n.type === 'before' || n.type === 'countdown') && !formDraft.startTime){ showToast(t('reminderNeedsStart')); return; }
      let day = null;
      if(n.type === 'time' && reminderSpans()){
        day = n.date || formDraft.date;
        if(new Date(day + 'T' + n.time + ':00').getTime() <= Date.now()){ showToast(t('reminderInPast')); return; }
        // On a later day: the task runs until then (a range), else it'd be overdue first.
        if(day > formDraft.date){
          if(formDraft.timeMode !== 'range' || !formDraft.endDate || formDraft.endDate < day){ formDraft.timeMode = 'range'; formDraft.endDate = day; }
        }
      }
      formDraft.notification = { delivery:n.delivery==='alarm'?'alarm':'notification', type: n.type, time: n.time || '09:00', date: day && day > formDraft.date ? day : null, repeatHours: n.repeatHours, minutesBefore: n.minutesBefore,
        windowEnd: n.type === 'repeat' ? n.windowEnd : null,
        leadMinutes: n.leadMinutes, everyMinutes: n.everyMinutes, text: n.text.trim() };
      reminderDraft = null; state.popupSubView = null;
      if(n.delivery==='alarm'&&typeof AppAlarm!=='undefined')AppAlarm.arm();
      askNotificationPermission(); // the first reminder asks the browser once (js/core/notify.js)
      renderPopupBody();
    });
    document.getElementById('notif-remove')?.addEventListener('click', () => {
      formDraft.notification = Object.assign({}, formDraft.notification, { type: null });
      reminderDraft = null; state.popupSubView = null;
      renderPopupBody();
    });
  }
}

function windowOccurrenceSignature(item, type){
  if(!item?.notification?.windowEnd || item.notification.type !== 'repeat') return null;
  const r = item.recurrence || {}, n = item.notification;
  const mode = r.mode || null, monthly = mode === 'monthly' || mode === 'yearly';
  return JSON.stringify([type === 'habit' ? item.startDate : item.date,
    item.endDate || null, mode, mode ? Number(r.interval) || 1 : 1,
    mode === 'weekdays' ? [...(r.weekdays || [])].sort((a,b)=>a-b) : [],
    monthly ? r.anchor || null : null, monthly ? r.cal || 'jalali' : null,
    n.time, n.windowEnd, Number(n.everyMinutes)]);
}
function reminderWindowActivation(previous, next, type, now){
  const since = Number(previous?.notification?.windowSince);
  return previous && windowOccurrenceSignature(previous, type) === windowOccurrenceSignature(next, type)
    && Number.isFinite(since) && since > 0 ? since : now;
}

function taskTitleFamily(title){
  return title.trim().replace(/\s*#[0-9۰-۹٠-٩]+$/, '').toLocaleLowerCase();
}

function taskNumber(title){
  const suffix = /#([0-9۰-۹٠-٩]+)$/.exec(title.trim())?.[1];
  return suffix ? Number(suffix.replace(/[۰-۹٠-٩]/g,digit => String(digit.charCodeAt(0) - (digit >= '۰' ? 0x06F0 : 0x0660)))) : null;
}

function planTaskName(draft, tasks){
  const title = draft.title.trim();
  const family = taskTitleFamily(title);
  const related = tasks.filter(task => !task.groupId && taskTitleFamily(task.title || '') === family &&
    !isItemPendingDeletion('task',task.id));
  const day = parseDateKey(draft.date);
  const sameDay = related.filter(task => occursOnDate(task,day));
  const pending = (task, date) => occursOnDate(task,date) && !['done','not_done'].includes(taskStatusOn(task,dateKey(date)));
  if(sameDay.some(task => pending(task,day))) return {error:'duplicateTaskPending'};
  if(draft.recurrence.mode || draft.timeMode === 'range'){
    const last = draft.timeMode === 'range' ? parseDateKey(draft.endDate || draft.date) : stepYear(day,5);
    for(let d=addDays(day,1); related.length && d<=last; d=addDays(d,1)){
      if(occursOnDate(draft,d) && related.some(task=>pending(task,d))) return {error:'duplicateTaskSchedule'};
    }
  }
  if(!sameDay.length) return {title,renames:[]};
  const base = title.replace(/\s*#[0-9۰-۹٠-٩]+$/, '');
  const used = new Set(sameDay.map(task => taskNumber(task.title)).filter(n=>Number.isSafeInteger(n)&&n>0));
  const next = () => {
    let n=1;
    while(used.has(n)) n++;
    used.add(n);
    return n;
  };
  const renames = sameDay.filter(task=>taskNumber(task.title)==null).map(task=>({
    task, previous:task.title, title:task.title.trim()+' #'+next(),
  }));
  return {title:base+' #'+next(),renames};
}

async function submitPopup(){
  if(formDraft.attachmentReads){ showToast(t('attachmentReading')); return; }
  if(formDraft.savingAssignedTask) return;
  const title = (formDraft.title||'').trim();
  // The title is required: say so and put the cursor there.
  if(!title){ showToast(t('titleRequired')); haptic(20); document.getElementById('f-title')?.focus(); return; }
  if(state.popupSubView) return; // finish (or leave) the repeat / reminder page first
  const type = state.popupType;
  if(formDraft.friendTarget){
    const draft=formDraft, own=state.profile.userId;
    draft.savingAssignedTask=true;
    try{
      await FriendActivity.create({clientId:draft.friendTarget.clientId,friendId:draft.friendTarget.id,kind:type,title,date:draft.dateSelected?draft.date:null});
      if(formDraft===draft&&state.profile.userId===own){closePopup();render();}
    }catch(error){showToast(t('saveFailed'));}
    finally{draft.savingAssignedTask=false;}
    return;
  }
  const canCategorize=['task','habit'].includes(type)&&!formDraft.groupId&&!state.editingParentId;
  const creatingCategory=canCategorize&&formDraft.newCategory!==undefined;
  const category=canCategorize?(creatingCategory?formDraft.newCategory:formDraft.category||'').trim():'';
  const categoryKey=type+'Categories';
  const savedCategories=creatingCategory?(state.settings.prefs?.[categoryKey]||[]):[];
  if(creatingCategory&&(!category||category.length>40||workspaceCategories(type).includes(category)||savedCategories.length>=40)){
    showToast(t('workspaceInvalidCategory'));
    const button=document.getElementById('f-category');
    if(button&&tjMenuOwner!==button)openPopupCategoryMenu(button);
    return;
  }
  const rec = formDraft.recurrence;
  const quiet = formDraft.reminderQuiet;
  if(type === 'habit' && quiet.mode === 'quiet' && (!quiet.start || !quiet.end || quiet.start === quiet.end)){
    showToast(t('quietTimeRequired')); return;
  }
  const recurrence = { mode: rec.mode, interval: rec.interval, weekdays: Array.from(formWeekdays), anchor: rec.anchor || null, cal: rec.cal || null };
  // Repeat settings that would hide the item or make no sense: say so
  // instead of saving something that never shows up.
  if(recurrence.mode === 'weekdays' && !recurrence.weekdays.length){ showToast(t('weekdaysRequired')); return; }
  if(REPEAT_MAX[recurrence.mode]){
    const n = Math.round(Number(recurrence.interval));
    if(!(n >= 1 && n <= REPEAT_MAX[recurrence.mode])){ showToast(t('intervalRange')); return; }
    recurrence.interval = n;
  }
  // Events may record past activity; birthdays still repeat every year.
  if(type === 'event' && formDraft.kind === 'birthday'){ recurrence.mode = 'yearly'; recurrence.interval = 1; recurrence.anchor = formDraft.date; recurrence.cal = recurrence.cal || (isHijriPrimary() ? 'jalali' : primarySystem()); }
  if(!state.editingId && type === 'task' && (formDraft.dateSelected || recurrence.mode || formDraft.groupId) && formDraft.date < dateKey(today)){ showToast(t('pastDateNotAllowed')); haptic(20); return; }
  const notification = { ...formDraft.notification };
  if(notification.type === 'repeat' && notification.windowEnd && !reminderWindowSpec(notification)){ showToast(t('reminderWindowInvalid')); return; }
  if(notification.type === 'repeat' && notification.windowEnd){
    const previous = state.editingId ? findItem(type, state.editingId) : null;
    const next = { ...formDraft, notification, recurrence,
      startDate: type === 'habit' ? formDraft.date : undefined,
      endDate: formDraft.timeMode === 'range' ? formDraft.endDate : null };
    notification.windowSince = reminderWindowActivation(previous, next, type, Date.now());
  }
  // A reminder's own day only for a one-time task, and only inside its days.
  if(notification.date && (type !== 'task' || recurrence.mode || notification.type !== 'time' || notification.date <= formDraft.date
    || notification.date > (formDraft.timeMode === 'range' ? formDraft.endDate : formDraft.date))) notification.date = null;
  const times = { startTime: formDraft.startTime || null, endTime: formDraft.endTime || null };
  if(type === 'task' && state.editingParentId){
    // Editing a subtask: update it inside its parent and save the parent.
    const parent = state.tasks.find(x => x.id === state.editingParentId);
    const sub = parent?.subtasks.find(s => s.id === state.editingId);
    if(sub){
      const index = parent.subtasks.indexOf(sub);
      parent.subtasks[index] = {
        ...sub,
        title, text: title,
        priority: formDraft.priority || 4, sticker: formDraft.sticker || '',
        description: (formDraft.description||'').trim(),
        photos: [...formPhotos],
        timeMode: formDraft.timeMode,
        date: formDraft.date,
        endDate: formDraft.timeMode==='range' ? formDraft.endDate : null,
        ...times,
        notification
      };
      if(REAL_LOGIN_DISABLED && !saveLocalData()){
        parent.subtasks[index] = sub;
        showToast(t('attachmentStorageFull'));
        return;
      }
      if(parent.groupId) groupSaveItem('task', parent); else cloudSync(() => Cloud.saveTask(parent));
    }
  } else if(type === 'task'){
    const existing = state.editingId ? findItem('task', state.editingId) : null;
    const carryOver = !formDraft.dateSelected && !formDraft.groupId && !recurrence.mode && formDraft.timeMode !== 'range';
    const draftDate = carryOver ? existing?.date || dateKey(today) : formDraft.date;
    const naming = existing ? {title,renames:[]} : planTaskName({...formDraft,date:draftDate,carryOver,title,recurrence},state.tasks);
    if(naming.error){ showToast(t(naming.error)); return; }
    const obj = {
      id: state.editingId || uid(),
      priority: formDraft.priority || 4, sticker: formDraft.sticker || '',
      title: naming.title,
      category,
      description: (formDraft.description||'').trim(),
      photos: [...formPhotos],
      pinned: existing ? existing.pinned : false,
      sortOrder: existing?.sortOrder,
      carryOver,
      resolvedDate: existing?.resolvedDate || null,
      done: existing ? existing.done : false,
      skipped: existing ? !!existing.skipped : false,
      statusByDate: existing ? { ...(existing.statusByDate || {}) } : {},
      subtasks: formSubtasks.filter(s => subTitle(s).trim()).map(s => normalizeSubtask(s, { date: draftDate })),
      timeMode: formDraft.timeMode,
      date: draftDate,
      endDate: formDraft.timeMode==='range' ? formDraft.endDate : null,
      ...times,
      endAlarm: formDraft.endAlarm,
      recurrence, notification
    };
    // A new, unticked subtask makes a finished parent unfinished again.
    if(obj.subtasks.length && !obj.recurrence.mode){ obj.done = obj.subtasks.every(s => s.done); if(obj.done) obj.skipped = false; }
    if(obj.carryOver) obj.resolvedDate = obj.done || obj.skipped ? obj.resolvedDate || dateKey(today) : null;
    const group = groupById(formDraft.groupId);
    if(group?.supergroup && !REAL_LOGIN_DISABLED){
      if(!group.members.some(m => String(m.id) === formDraft.groupAssignee)){
        showToast(t('groupChooseAssignee')); return;
      }
      const draft = formDraft;
      draft.savingAssignedTask = true;
      try {
        await saveAssignedTask(group, obj, existing, draft);
      } catch(err){
        showToast(groupErrorText(err)); loadGroups(); return;
      } finally { draft.savingAssignedTask = false; }
      if(formDraft !== draft) return;
    } else {
      naming.renames.forEach(change=>{change.task.title=change.title;});
      if(!upsert('tasks', obj)){
        naming.renames.forEach(change=>{change.task.title=change.previous;});
        return;
      }
      naming.renames.forEach(change=>cloudSync(()=>Cloud.saveTask(change.task)));
    }
    if(!state.editingId) trackEvent('first_task', true);
  } else if(type === 'habit'){
    const selectedGoal = formDraft.goal || {period:'daily',target:1};
    const goalLimit = selectedGoal.period === 'weekly' ? 7 : selectedGoal.period === 'monthly' ? 31 : 1;
    const targetValue = selectedGoal.period === 'daily' ? 1 : Number(selectedGoal.target);
    if(!['daily','weekly','monthly'].includes(selectedGoal.period) || !Number.isInteger(targetValue) || targetValue < 1 || targetValue > goalLimit){ showToast(t('habitGoalInvalid')); return; }
    const obj = {
      id: state.editingId || uid(),
      priority: formDraft.priority || 4, sticker: formDraft.sticker || '',
      title,
      category,
      sortOrder: state.editingId ? findItem('habit', state.editingId)?.sortOrder : undefined,
      description: (formDraft.description || '').trim(),
      recurrence, notification,
      // A new habit starts on the day picked in the calendar.
      startDate: formDraft.date,
      reminderQuiet: quiet.mode === 'on' ? null : quiet.mode === 'off' ? { mode: 'off' } : { ...quiet },
      endDate: formDraft.timeMode === 'range' ? formDraft.endDate : null,
      completedDates: state.editingId ? findItem('habit', state.editingId).completedDates : [],
      skippedDates: state.editingId ? (findItem('habit', state.editingId).skippedDates || []) : [],
      subhabits: formSubtasks.filter(s=>subTitle(s).trim()).map(s=>({id:s.id,title:subTitle(s).trim(),completedDates:s.completedDates||[]})),
      tracker: formDraft.tracker || null,
      goal: {period:selectedGoal.period,target:targetValue},
      challenge: formDraft.groupId && formDraft.challenge ? { days: formDraft.challenge, start: state.editingId ? findItem('habit', state.editingId).startDate : dateKey(state.homeDate || today) } : null,
      progress: state.editingId ? (findItem('habit', state.editingId).progress || {}) : {},
    };
    if(!upsert('habits', obj))return;
    if(!state.editingId) trackEvent('first_habit', true);
  } else if(type === 'event'){
    const meetingUrl = (formDraft.meetingUrl || '').trim();
    if(meetingUrl && !safeEventWebUrl(meetingUrl)){ showToast(t('eventMeetingUrlInvalid')); return; }
    const obj = {
      id: state.editingId || uid(),
      priority: formDraft.priority || 4, sticker: formDraft.sticker || '',
      title,
      description: (formDraft.description||'').trim(),
      kind: formDraft.kind || '',
      color: formDraft.color || '',
      showInPlanning: formDraft.showInPlanning !== false,
      showInOccasions: formDraft.showInOccasions !== false,
      location: (formDraft.location || '').trim().slice(0, 500),
      meetingUrl,
      timeMode: formDraft.timeMode,
      date: formDraft.date,
      endDate: formDraft.timeMode==='range' ? formDraft.endDate : null,
      ...times,
      recurrence, notification
    };
    upsert('events', obj);
  }
  if(creatingCategory)setPref(categoryKey,[...savedCategories,category]);
  if(!state.editingId && ['task','habit','event'].includes(type)) trackEvent(type+'_create');
  if(notification.type) trackEvent('reminder_save');
  closePopup();
  render();
}

const CLOUD_SAVE_BY_ARRKEY = { tasks: Cloud.saveTask, habits: Cloud.saveHabit, events: Cloud.saveEvent };
const CLOUD_DELETE_BY_ARRKEY = { tasks: Cloud.deleteTask, habits: Cloud.deleteHabit, events: Cloud.deleteEvent };

/* Saves to the person's own data, or to a group (js/core/groups.js); an
   item moved between the two (or between groups) leaves the old place. */
async function saveAssignedTask(group, obj, prev, draft){
  // A stable id makes a retry safe if the server saved before the connection dropped.
  const sameGroup = prev && prev.groupId === group.id;
  if(!sameGroup) obj.id = draft.assignedTaskId || (draft.assignedTaskId = uid());
  const assignee = !sameGroup || draft.groupAssignee !== draft.originalAssignee ? draft.groupAssignee : undefined;
  await Cloud.saveGroupItem(group.id, 'task', groupItemData(obj), 'each', assignee);
  if(prev && !sameGroup){
    if(prev.groupId) await Cloud.deleteGroupItem(prev.groupId, prev.id);
    else await Cloud.deleteTask(prev.id);
    state.tasks = state.tasks.filter(x => x.id !== prev.id);
  }
  await loadGroups();
}

function upsert(arrKey, obj){
  const arr = state[arrKey];
  const idx = arr.findIndex(x => x.id === obj.id);
  const prev = idx >= 0 ? arr[idx] : null;
  const kind = { tasks: 'task', habits: 'habit', events: 'event' }[arrKey];
  const gid = formDraft.groupId && groupById(formDraft.groupId) ? formDraft.groupId : null;
  if(gid){
    Object.assign(obj, {
      groupId: gid, doneMode: kind === 'event' ? 'each' : formDraft.doneMode, pinned: false,
      groupMine: prev && prev.groupId ? prev.groupMine : true,
      groupMarks: prev && prev.groupId === gid ? prev.groupMarks : [],
    });
    projectGroupMarks(obj, kind);
  }
  if(idx >= 0) arr[idx] = obj; else arr.push(obj);
  if(arrKey === 'tasks' && REAL_LOGIN_DISABLED && !saveLocalData()){
    if(idx >= 0) arr[idx] = prev; else arr.pop();
    showToast(t('attachmentStorageFull'));
    return false;
  }
  const left = prev && prev.groupId && prev.groupId !== gid ? prev : null;
  if(prev && !prev.groupId && gid) cloudSync(() => CLOUD_DELETE_BY_ARRKEY[arrKey](prev.id));
  if(left) groupCloud(() => Cloud.deleteGroupItem(left.groupId, left.id).then(() => gid ? Cloud.saveGroupItem(gid, kind, groupItemData(obj), obj.doneMode) : null));
  else if(gid) groupSaveItem(kind, obj);
  if(!gid) cloudSync(() => CLOUD_SAVE_BY_ARRKEY[arrKey](obj));
  if(!gid && !prev && formDraft.academicLink) UniversityDesk.attach(formDraft.academicLink, obj.id);
  syncAndroidSchedule(false);
  syncPushSchedule(false);
  return true;
}
