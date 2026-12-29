/* ============ SUBTASKS AS FULL TASKS ============
   A subtask is stored inside its parent's `subtasks` array (that's the
   shape the Supabase row and the demo already use), but it carries the
   same fields as a task: its own date or date range, description,
   photos, reminder and done / not-done state. Editing one opens the
   normal task popup. Subtasks never repeat on their own and never have
   subtasks of their own (one level, same rule as the MySQL schema). */
function taskPushpinIcon(){ return ICONS.pushpin; }

function subTitle(s){ return s.title ?? s.text ?? ''; }

function newSubtask(parent, title){
  return {
    id: uid(), title, text: title, done: false, skipped: false,
    description: '', photos: [], timeMode: 'single',
    date: parent?.date || dateKey(today), endDate: null,
    notification: { type: null }
  };
}

/* Older rows only have { id, text, done }; fill in the task fields. */
function normalizeSubtask(s, parent){
  const title = subTitle(s);
  return Object.assign(newSubtask(parent, title), s, { title, text: title });
}

/* Finds a task or a subtask by id. parent is null for top-level tasks. */
function findTaskOrSub(id){
  for(const task of state.tasks){
    if(task.id === id) return { item: task, parent: null };
    const sub = (task.subtasks || []).find(s => s.id === id);
    if(sub) return { item: sub, parent: task };
  }
  return { item: null, parent: null };
}

/* ============ ITEM COLORS ============
   Settings → Planning lets each kind have its own color: the tick, the
   day-summary dot and chart, the calendar dots and the full-screen chips.
   state.settings.itemColors = { task, habit, event }: '#RRGGBB', or
   missing for the default (tasks: the theme's own primary). */
const ITEM_COLOR_DEFAULTS = { task: null, habit: null, event: null };
const ITEM_COLOR_CHOICES = ['#EB7D00', '#E5484D', '#E93D82', '#8E4EC6', '#3E63DD', '#0EA5B7', '#30A46C', '#D9B65C'];

function itemColor(kind){
  const custom = state.settings.itemColors?.[kind];
  if(custom) return custom;
  const token = { task: '--primary', habit: '--success', event: '--warning' }[kind];
  return token ? getComputedStyle(document.documentElement).getPropertyValue(token).trim() : null;
}

/* --task-color etc. on #device (defaults in items.css); called by render(). */
function applyItemColors(){
  const dev = document.getElementById('device');
  ['task', 'habit', 'event'].forEach(k => {
    const c = state.settings.itemColors?.[k];
    if(c) dev.style.setProperty(`--${k}-color`, c); else dev.style.removeProperty(`--${k}-color`);
    // Text/tick on that color: dark on light colors, white on dark ones.
    const hex = c || ITEM_COLOR_DEFAULTS[k];
    if(hex) dev.style.setProperty(`--${k}-on`, AppThemes.contrast(hex, '#141414') >= AppThemes.contrast(hex, '#FFFFFF') ? '#141414' : '#FFFFFF'); else dev.style.removeProperty(`--${k}-on`);
  });
}

function colorIsLight(hex){
  const n = parseInt(hex.slice(1), 16);
  const lin = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  const L = 0.2126 * lin(n >> 16) + 0.7152 * lin((n >> 8) & 255) + 0.0722 * lin(n & 255);
  return L > 0.4;
}

/* ============ DONE / NOT DONE PER DAY ============
   A one-off task keeps its state in done / skipped. A repeating task is
   ticked separately on every day it occurs (statusByDate, keyed by
   'YYYY-MM-DD'), the same model as the API's task_occurrences, so ticking
   today's run doesn't tick every other day of the series. */
function isRecurringTask(task){ return !!task.recurrence?.mode; }

function taskStatusOn(task, key){
  if(task.groupProgress) return task.groupProgress === 'done' ? 'done' : null;
  const set = !isRecurringTask(task) ? (task.done ? 'done' : task.skipped ? 'not_done' : null) : (task.statusByDate?.[key] || null);
  // Not ticked and its time is over: "not done" by itself (it can still be
  // ticked as done afterwards — an explicit status always wins).
  return set || (taskOverdue(task, key) ? 'not_done' : null);
}

/* A task's time is over: its last day has passed, or on that day its end
   time (else its start time) has. A repeating task: per occurrence. */
function taskOverdue(task, key){
  if(task.carryOver) return false;
  const deadline = isRecurringTask(task) ? key : (task.timeMode === 'range' && task.endDate ? task.endDate : task.date);
  if(!deadline) return false;
  const now = new Date();
  const todayKey = dateKey(now);
  if(deadline !== todayKey) return deadline < todayKey;
  const hm = task.endTime || task.startTime;
  if(!hm) return false;
  const [h, m] = hm.split(':').map(Number);
  return now.getHours() * 60 + now.getMinutes() >= h * 60 + m;
}

/* "۱۰:۰۰ – ۱۲:۳۰" (or just the start) for an item with a time. */
function itemTimeLabel(item){
  if(!item.startTime) return '';
  return dig(item.startTime) + (item.endTime ? ' – ' + dig(item.endTime) : '');
}

/* Once a minute (js/app.js): repaint task checkboxes whose time just ran
   out, in place — no full render. */
function refreshOverdueTasks(){
  state.tasks.forEach(syncTaskDom);
}

function setTaskStatusOn(task, key, status){
  if(!isRecurringTask(task)){
    task.done = status === 'done';
    task.skipped = status === 'not_done';
    if(task.carryOver) task.resolvedDate = status ? key : null;
    return;
  }
  // An older server save could turn an empty {} into []: keys on an array are lost when saved.
  task.statusByDate = Object.assign({}, task.statusByDate);
  if(status) task.statusByDate[key] = status; else delete task.statusByDate[key];
}

function isSelected(type, id){
  return !!state.selection && state.selection.type === type && state.selection.id === id;
}

function checkboxLabel(title, done, skipped){
  return title + ' — ' + t(done ? 'qsDone' : skipped ? 'qsUndone' : 'statusUnrecorded');
}

function itemCheckbox(kind,item,key,done,skipped){
  return `<div class="checkbox ${kind==='habit'?'square':''} ${done?'checked':''} ${skipped?'skipped':''}" data-action="toggle-${kind}" data-id="${escapeAttr(item.id)}" data-date="${escapeAttr(key)}" role="checkbox" aria-checked="${done}" data-item-title="${escapeAttr(item.title)}" aria-label="${escapeAttr(checkboxLabel(item.title,done,skipped))}" tabindex="0">${done?ICONS.check:skipped?ICONS.close:''}</div>`;
}

function sharedThreadDate(item){
  return item.endDate || item.date || item.startDate || '';
}

function sortSharedThreadItems(items, isScheduledToday){
  const key = dateKey(today);
  const ranked = items.map(item => {
    const date = sharedThreadDate(item);
    const rank = isScheduledToday(item) || date === key ? 0 : !date ? 3 : date > key ? 1 : 2;
    return {item, date, rank};
  });
  return ranked.sort((a,b) => a.rank-b.rank || (a.rank===2 ? b.date.localeCompare(a.date) : a.date.localeCompare(b.date))).map(row=>row.item);
}

function sharedThreadDateHtml(item){
  const date = sharedThreadDate(item);
  if(!date) return '';
  const start = item.date || item.startDate || date;
  const label = (start === date ? '' : formatDateLabel(start) + ' – ') + formatDateLabel(date);
  return `<small class="item-time shared-thread-date">${escapeHtml(label)}</small>`;
}

function taskRow(task, key, scope='items'){
  if(task.friendActivity) return FriendActivity.row(task, key);
  const subs = (task.subtasks || []).filter(s => !isItemPendingDeletion('subtask', s.id));
  const status = taskStatusOn(task, key);
  const done = status === 'done', skipped = status === 'not_done';
  const open = subs.length > 0 && !!state.expandedTasks[task.id];
  const sel = isSelected('task', task.id);
  const revealId = checklistRevealId('task',task.id,key,scope);
  return `<div class="swipe-wrap task-wrap ${subs.length?'task-checklist-capsule':''} ${open?'subs-open':''} ${sel?'is-selected':''}" data-swipe-type="task" data-swipe-id="${task.id}"${groupStyleAttr(task, itemPriorityCss(task,'task'))}>
    <div class="swipe-delete-bg swipe-bg-done" aria-hidden="true"></div>
    <div class="item-card task-row ${subs.length?'has-subtasks':''} ${done?'done':''} ${skipped?'skipped':''} ${sel?'is-selected':''}" data-select-type="task" data-select-id="${task.id}" tabindex="0" aria-haspopup="menu">
      ${task.groupProgress ? groupProgressControl(task) : itemCheckbox('task',task,key,done,skipped)}
      <div class="task-title-wrap" data-action="view-item" data-type="task" data-id="${task.id}" data-date="${key}">
        <p class="item-title">${itemStickerHtml(task)}${escapeHtml(task.title)}</p>
        ${task.startTime ? `<span class="item-time" dir="ltr">${itemTimeLabel(task)}</span>` : ''}
        ${groupRowBadge(task, key)}
        ${scope==='group'?sharedThreadDateHtml(task):''}
      </div>
      ${task.pinned && !task.groupId ? `<span class="task-pin" role="img" aria-label="${escapeAttr(t('taskPinned'))}">${taskPushpinIcon()}</span>` : ''}
      ${subs.length ? checklistToggleHtml('task',task.id,open,revealId) : ''}
    </div>
    ${subs.length ? checklistRevealHtml(revealId,open,`<div class="subtask-children" role="group" aria-label="${t('subtasksLabel')}">${subs.map(s => subtaskRow(task, s)).join('')}</div>`) : ''}
  </div>`;
}

/* Open the child by its title, or hold it to select it. */
function subtaskRow(task, s){
  const title = subTitle(s);
  const sel = isSelected('subtask', s.id);
  return `<div class="subtask-row ${s.done?'done':''} ${s.skipped?'skipped':''} ${sel?'is-selected':''}" data-task-id="${task.id}" data-sub-id="${s.id}" data-select-type="subtask" data-select-id="${s.id}">
    ${subtaskCheckbox(task,s)}
    <p class="item-title" data-action="view-item" data-type="task" data-id="${s.id}">${itemStickerHtml(s)}${escapeHtml(title)}</p>
  </div>`;
}

function subtaskCheckbox(task,s,day){
  if(task.groupProgress)return '';
  const title=subTitle(s);
  return `<div class="checkbox ${s.done?'checked':''} ${s.skipped?'skipped':''}" data-action="toggle-subtask" data-task-id="${escapeAttr(task.id)}" data-sub-id="${escapeAttr(s.id)}" ${day?`data-date="${escapeAttr(day)}"`:''} role="checkbox" aria-checked="${!!s.done}" data-item-title="${escapeAttr(title)}" aria-label="${escapeAttr(checkboxLabel(title,s.done,s.skipped))}" tabindex="0">${s.done?ICONS.check:s.skipped?ICONS.close:''}</div>`;
}

function habitRow(h, date, scope='items'){
  const key = dateKey(date);
  const checked = (h.completedDates || []).includes(key);
  const hasChildren = !h.groupId && (h.subhabits||[]).length > 0;
  const revealId = checklistRevealId('habit',h.id,key,scope);
  const skipped = !checked && (h.skippedDates||[]).includes(key);
  const shared = !!h.friendActivity;
  const titleTag = shared ? 'button' : 'p';
  const checkbox = shared ? FriendActivity.completionButton(h, key) : itemCheckbox('habit',h,key,checked,skipped);
  return `<div class="swipe-wrap ${hasChildren?'task-checklist-capsule':''} ${hasChildren&&state.expandedHabits?.[h.id]?'subs-open':''} ${isSelected('habit', h.id)?'is-selected':''}" ${shared?'':`data-swipe-type="habit" data-swipe-id="${h.id}"`}${groupStyleAttr(h, itemPriorityCss(h,'habit'))}>
    <div class="swipe-delete-bg swipe-bg-done" aria-hidden="true"></div>
    <div class="item-card ${shared?'friend-activity-card':''} ${hasChildren?'has-checklist':''} ${checked?'done':''} ${skipped?'skipped':''} ${isSelected('habit', h.id)?'is-selected':''}" ${shared?'':`data-select-type="habit" data-select-id="${h.id}" tabindex="0" aria-haspopup="menu"`}>
      ${checkbox}
      <${titleTag} ${shared?'type="button"':''} class="item-title" data-action="view-item" data-type="habit" data-id="${h.id}" data-date="${key}" style="cursor:pointer;">${itemStickerHtml(h)}${escapeHtml(h.title)}${shared?(scope==='friend'?'':FriendActivity.sourceBadge(h)):groupRowBadge(h, key)}${(h.subhabits||[]).length?checklistBar(habitProgressFraction(h,key)):''}</${titleTag}>
      ${scope==='group'||scope==='friend'?sharedThreadDateHtml(shared?{date:h.date}:h):''}
      ${(h.subhabits||[]).length?'':trackerHtml(h, key)}
      ${hasChildren?checklistToggleHtml('habit',h.id,!!state.expandedHabits?.[h.id],revealId):''}
    </div>${subhabitsHtml(h,key,revealId)}
  </div>`;
}

// An event's time: its own start time, else its reminder time.
function eventTime(e){ return e.startTime || (e.notification?.type === 'time' ? e.notification.time : null); }

function sortEvents(events){
  return [...events].sort((a,b) => {
    const at = eventTime(a);
    const bt = eventTime(b);
    if(at && bt) return at.localeCompare(bt);
    if(at && !bt) return -1;
    if(!at && bt) return 1;
    return 0;
  });
}

/* Days until a countdown's day or a birthday's next one (0 = today); null
   for a plain event or a countdown that's over. */
function eventDaysLeft(e, from){
  const day = new Date(from || today); day.setHours(0, 0, 0, 0);
  if(e.kind === 'countdown'){ const n = Math.round((parseDateKey(e.date) - day) / 86400000); return n >= 0 ? n : null; }
  if(e.kind === 'birthday'){ for(let k = 0; k <= 366; k++) if(occursOnDate(e, addDays(day, k))) return k; }
  return null;
}
function daysLeftLabel(n){ return n === 0 ? t('today') : t('daysLeft').replace('{n}', dig(n)); }
function eventBadgeHtml(e){
  const n = eventDaysLeft(e);
  return n == null ? '' : `<span class="event-badge">${e.kind === 'birthday' ? '🎂 ' : ''}${daysLeftLabel(n)}</span>`;
}
/* The Occasions desk's coming countdowns and birthdays (next 60 days). */
function countdownsHtml(){
  const list = state.events.filter(e => e.kind && !isItemPendingDeletion('event', e.id)).map(e => ({ e, n: eventDaysLeft(e) })).filter(x => x.n != null && x.n <= 60).sort((a, b) => a.n - b.n).slice(0, 4);
  return list.length ? `<div class="section-title">${t('countdowns')}</div>${list.map(x => `<div class="occasion-row countdown-row" data-action="view-item" data-type="event" data-id="${x.e.id}"><span>${escapeHtml(x.e.title)}</span>${eventBadgeHtml(x.e)}</div>`).join('')}` : '';
}

/* An event's menu (long press or right click on its card, instead of a
   trash button): edit, share a copy, delete with a five-second undo window. */
function openEventMenu(card, anchor = card){
  if(tjMenuOwner === anchor){ closeTjMenu(); return; }
  const id = card.dataset.id, e = state.events.find(x => x.id === id);
  if(!e) return;
  const editable = groupItemEditable(e);
  const m = tjMenu(anchor, `
    ${editable ? `<button type="button" class="tj-option" data-m="edit">${t('editBtn')}</button>` : ''}
    <button type="button" class="tj-option" data-m="share">${t('itemShareLink')}</button>
    ${editable ? `<button type="button" class="tj-option tj-danger" data-m="delete">${t('deleteBtn')}</button>` : ''}`, 'item-menu');
  m.addEventListener('click', ev => {
    const b = ev.target.closest('[data-m]'); if(!b) return;
    closeTjMenu();
    if(b.dataset.m === 'edit') openPopup('event', null, e);
    else if(b.dataset.m === 'share') shareItemLink('event', id);
    else requestItemDeletion('event', id);
  });
  haptic(15);
}
function deleteEventById(id){
  if(!deleteGroupAware('event', id)){ state.events = state.events.filter(x => x.id !== id); cloudSync(() => Cloud.deleteEvent(id)); }
  forgetItemReminders('event', id); // its reminders go too (js/core/notify.js)
  render();
}
/* Long press (450 ms without moving) or right click on an event card. */
(function attachEventMenu(){
  let timer, press, suppress;
  const cancel = () => { clearTimeout(timer); press = null; };
  document.addEventListener('contextmenu', e => {
    const card = e.target.closest('#device .event-card');
    if(!card) return;
    e.preventDefault();
    if(suppress?.card === card && Date.now() < suppress.until) return;
    cancel();
    suppress = {card, until:Date.now()+650};
    openEventMenu(card);
  });
  document.addEventListener('pointerdown', e => {
    cancel();
    const card = e.target.closest('#device .event-card');
    if(!card || e.button !== 0) return;
    press = {card, x:e.clientX, y:e.clientY};
    timer = setTimeout(() => {
      suppress = {card, until:Infinity};
      openEventMenu(card);
    }, 450);
  });
  document.addEventListener('pointermove', e => {
    if(press && Math.hypot(e.clientX-press.x,e.clientY-press.y)>10) cancel();
  });
  for(const name of ['pointerup','pointercancel']) document.addEventListener(name, () => {
    if(suppress?.until === Infinity) suppress.until = Date.now()+650;
    cancel();
  });
  document.addEventListener('click', e => {
    if(suppress?.card !== e.target.closest('.event-card') || Date.now() >= suppress.until) return;
    e.stopPropagation();
    e.preventDefault();
    suppress = null;
  }, true);
})();

/* An event's own colour (a #RRGGBB from the form; anything else is ignored). */
function eventColor(e){ return e && /^#[0-9a-fA-F]{6}$/.test(e.color || '') ? e.color : ''; }

function eventCard(e, scope='items'){
  if(e.friendActivity) return FriendActivity.row(e, e.date || '');
  const time = e.startTime ? itemTimeLabel(e) : (eventTime(e) || '');
  const expanded = state.eventDetailsId === e.id;
  const options = state.settings.prefs?.eventOccasionOptions?.[e.id] || {};
  const external = e.externalSource === 'google';
  const id = escapeAttr(e.id), editable = !external && groupItemEditable(e);
  return `<article class="event-card occasion-card user-event-card ${e.groupId ? 'in-group' : ''}" style="${itemPriorityCss(e,'event')}${eventColor(e)?'--event-color:'+eventColor(e)+';':''}${e.groupId?'--group-c:'+groupById(e.groupId)?.color:''}" data-event-id="${id}" data-id="${id}">
    <button type="button" class="occasion-row occasion-open" data-action="${external?'view-item':'event-expand'}" data-type="event" data-id="${id}" aria-expanded="${expanded}"><span class="occasion-name">${itemStickerHtml(e)}${escapeHtml(e.title)}${groupRowBadge(e)}${external?` <small>${escapeHtml(t('googleCalendar'))}</small>`:''}</span>${scope==='group'?sharedThreadDateHtml(e):''}${time?`<small class="user-event-time">${time}</small>`:''}</button>${eventBadgeHtml(e)}
    ${expanded?`<section class="occasion-details"><p class="occasion-description expanded">${escapeHtml(e.description || t('detailsNoDescription'))}</p>
      ${e.date?`<p class="occasion-details-date">${escapeHtml(formatDateLabel(e.date))}</p>`:''}
      ${e.photos?.length?`<div class="photo-add-row">${taskAttachmentsHtml(e.photos)}</div>`:''}
      <div class="occasion-detail-actions event-detail-actions" dir="rtl">
      ${editable?`<button type="button" class="btn btn-outline" data-action="edit-item" data-type="event" data-id="${id}">${ICONS.pencilIcon}<span>${t('editBtn')}</span></button>`:''}
      <button type="button" class="btn btn-outline" data-action="event-occasion-option" data-option="countdown" data-id="${id}" aria-pressed="${options.countdown ?? (e.kind==='countdown'||e.kind==='birthday')}">${ICONS.calendarIcon}<span>${t('occasionCountdownAction')}</span></button>
      <button type="button" class="btn btn-outline occasion-star-action" data-action="event-occasion-option" data-option="bookmark" data-id="${id}" aria-pressed="${!!options.bookmark}" aria-label="${escapeAttr(t(options.bookmark?'occasionRemoveBookmark':'occasionAddBookmark'))}">${ICONS.bookmark}<span>${t('occasionStarAction')}</span></button>
      ${editable?`<button type="button" class="btn btn-outline event-detail-delete" data-action="delete-event" data-id="${id}" aria-label="${escapeAttr(t('deleteBtn'))}">${ICONS.trash}</button>`:e.groupId?FriendActivity.visibilityButton(e,'event'):''}</div></section>`:''}
  </article>`;
}

/* An empty section renders nothing at all — not even a title — on both
   breakpoints now (desktop used to keep a "no X yet" + CTA card per an
   earlier decision, see SPEC.md §11.9; dropped on request so both
   breakpoints match). Mobile-only: a non-empty section also gets a
   collapse triangle that hides/shows its whole list (not just a
   truncated preview); desktop keeps the truncate-past-`limit` toggle.
   #page-home is shared markup between both breakpoints, so this has to
   branch on viewport here rather than via CSS alone. */
function renderEventsSection(events){
  const sorted = sortEvents(events);
  const isMobile = window.innerWidth < 960;
  if(!events.length) return '';
  const collapsed = state.sectionCollapsed.events;
  const showToggle = pref('collapsibleSections') || isMobile && events.length > 0;
  const visible = isMobile||pref('collapsibleSections') ? (collapsed ? [] : sorted) : sorted;
  const open = !collapsed;
  return `
    <div class="section-title">${t('events')} <span class="count">${dig(events.length)}</span>
      ${showToggle ? `<button class="section-toggle ${open?'open':''}" data-action="toggle-section" data-section="events">${ICONS.chevronDown}</button>` : ''}
    </div>
    <div class="events-scroll">${visible.map(e=>eventCard(e)).join('')}</div>
  `;
}

function renderTasksSection(tasks, date, scope='items'){
  const key = dateKey(date);
  const isDone = t => taskStatusOn(t, key) === 'done';
  const sorted = [...tasks].sort((a,b) => (b.pinned - a.pinned) || (isDone(a) - isDone(b)) || (pref('itemPriorityColors')?((a.priority||4)-(b.priority||4)):0));
  const isMobile = window.innerWidth < 960;
  if(!tasks.length) return '';
  const limit = 3;
  const expanded = state.sectionExpanded.tasks;
  const collapsed = state.sectionCollapsed.tasks;
  const hasMore = sorted.length > limit;
  const visible = isMobile||pref('collapsibleSections') ? (collapsed ? [] : sorted) : (expanded ? sorted : sorted.slice(0, limit));
  const showToggle = pref('collapsibleSections') || (isMobile ? tasks.length > 0 : hasMore);
  const open = isMobile||pref('collapsibleSections') ? !collapsed : expanded;
  return `
    <div class="section-title">${t('tasks')} <span class="count">${dig(tasks.length)}</span>
      ${showToggle ? `<button class="section-toggle ${open?'open':''}" data-action="toggle-section" data-section="tasks">${ICONS.chevronDown}</button>` : ''}
    </div>
    ${visible.map(t=>taskRow(t, key, scope)).join('')}
  `;
}

function renderHabitsSection(habits, date, scope='items'){
  const isMobile = window.innerWidth < 960;
  if(!habits.length) return '';
  const limit = 2;
  const expanded = state.sectionExpanded.habits;
  const collapsed = state.sectionCollapsed.habits;
  const hasMore = habits.length > limit;
  const visible = isMobile||pref('collapsibleSections') ? (collapsed ? [] : habits) : (expanded ? habits : habits.slice(0, limit));
  const showToggle = pref('collapsibleSections') || (isMobile ? habits.length > 0 : hasMore);
  const open = isMobile||pref('collapsibleSections') ? !collapsed : expanded;
  return `
    <div class="section-title">${t('habits')} <span class="count">${dig(habits.length)}</span>
      ${showToggle ? `<button class="section-toggle ${open?'open':''}" data-action="toggle-section" data-section="habits">${ICONS.chevronDown}</button>` : ''}
    </div>
    ${visible.map(h=>habitRow(h,date,scope)).join('')}
  `;
}

/* Date filtering stays in itemsForDate. Only an explicit activity start
   belongs on the timeline; a reminder is not the event's start time. */
function planningTimeline(tasks, events){
  const result = { timed: [], tasks: [], events: [] };
  const add = (items, type, untimed) => items.forEach(item => {
    const time = item.startTime;
    if(typeof time !== 'string' || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)){
      untimed.push(item);
      return;
    }
    const hour = Number(time.slice(0, 2));
    result.timed.push({ type, item, hour, minute: hour * 60 + Number(time.slice(3)), order: result.timed.length });
  });
  add(tasks, 'task', result.tasks);
  add(events, 'event', result.events);
  result.timed.sort((a, b) => a.minute - b.minute || a.order - b.order);
  return result;
}

function renderPlanningTimeline(rows, date, scope='items'){
  if(!rows.length) return '';
  const key = dateKey(date);
  let previousHour = -1;
  const html = rows.map(row => {
    const heading = row.hour === previousHour ? '' : `<h3 class="timeline-hour"><time dir="ltr">${dig(String(row.hour).padStart(2, '0') + ':00')}</time></h3>`;
    previousHour = row.hour;
    return `${heading}<div class="timeline-entry timeline-${row.type}">
      <span class="timeline-kind">${t(row.type === 'task' ? 'timelineTask' : 'timelineEvent')}</span>
      ${row.type === 'task' ? taskRow(row.item, key, scope) : eventCard(row.item)}
    </div>`;
  }).join('');
  return `<section class="planning-timeline" aria-label="${t('timelineTitle')}"><div class="section-title">${t('timelineTitle')} <span class="count">${dig(rows.length)}</span></div>${html}</section>`;
}

function renderItemSections(tasks, habits, events, date, scope='items'){
  const plan = planningTimeline(tasks, events);
  return `${renderPlanningTimeline(plan.timed, date, scope)}${renderEventsSection(plan.events)}${renderTasksSection(plan.tasks, date, scope)}${renderHabitsSection(habits, date, scope)}`;
}

/* ============ DONE / NOT DONE ============
   One entry point for every checkbox (task, subtask, habit), used by a
   plain tap, swipe-left and the selection menu. markSkipped is only true
   from the menu's "not done": an explicit red X + strikethrough, distinct
   from the untouched state.
   Parent and subtasks stay consistent both ways: checking a parent
   checks all of its subtasks, and a parent is done exactly when every
   subtask is done. */
function captureCompletionState(kind,item,day){
  const personal=itemsForDate(parseDateKey(day)).habits.filter(h=>!h.groupId&&!h.friendActivity);
  return {kind,id:item?.id,day,done:kind==='task'?taskStatusOn(item,day)==='done':false,
    all:personal.length>0&&personal.every(h=>(h.completedDates||[]).includes(day))};
}
function completionHaptic(before,after){
  if(!before||!after||after.day>dateKey(today))return;
  if(after.kind==='task'&&!before.done&&after.done){haptic(35);return;}
  if(after.kind==='habit'&&!before.all&&after.all){
    const key='tj-habit-milestone:'+state.profile.userId+':'+after.day;
    try{if(localStorage.getItem(key))return;localStorage.setItem(key,'1');}catch(e){}
    haptic(60);
  }
}
function applyQuicksetState(cb, wantDone, markSkipped){
  const action = cb.dataset.action;
  const isSkipped = !!markSkipped && !wantDone;
  // Habits still track days as they happen. Tasks may be completed ahead of time.
  const sub = action === 'toggle-subtask' ? state.tasks.find(x => x.id === cb.dataset.taskId)?.subtasks?.find(s => s.id === cb.dataset.subId) : null;
  const day = cb.dataset.date || sub?.date || cb.closest('[data-date]')?.dataset.date;
  if(action === 'toggle-habit' && (wantDone || isSkipped) && day && day > dateKey(today)){ showToast(t('futureNotYet')); return; }
  const kind=action==='toggle-habit'?'habit':'task';
  const item=kind==='habit'?state.habits.find(h=>h.id===cb.dataset.id):state.tasks.find(x=>x.id===(cb.dataset.taskId||cb.dataset.id));
  if(!item)return;
  if(item.groupId && kind==='habit' && day && !habitOccursOnDate(item,parseDateKey(day))) return;
  const before=captureCompletionState(kind,item,day||dateKey(today));
  if(action === 'toggle-task'){
    const task = state.tasks.find(x => x.id === cb.dataset.id);
    if(!task || task.groupProgress) return;
    setTaskStatusOn(task, cb.dataset.date, wantDone ? 'done' : isSkipped ? 'not_done' : null);
    // A one-off parent and its subtasks move together. A repeating parent
    // is ticked per day while its (one-off) subtasks keep their own state.
    if(!isRecurringTask(task)) (task.subtasks || []).forEach(s => { s.done = wantDone; s.skipped = isSkipped; });
    // A group's task: the tick is this person's mark (or everyone's), js/core/groups.js.
    if(task.groupId) groupMarkTask(task, cb.dataset.date); else cloudSync(() => Cloud.saveTask(task));
    syncTaskDom(task);
  } else if(action === 'toggle-subtask'){
    const task = state.tasks.find(x => x.id === cb.dataset.taskId);
    const sub = task?.subtasks?.find(s => s.id === cb.dataset.subId);
    if(!sub || task.groupProgress) return;
    sub.done = wantDone; sub.skipped = isSkipped;
    if(!isRecurringTask(task)){
      task.done = task.subtasks.every(s => s.done);
      if(task.done) task.skipped = false;
      if(task.carryOver) task.resolvedDate = task.done || task.skipped ? day : null;
    }
    if(task.groupId) groupMarkTask(task, null, sub.id); else cloudSync(() => Cloud.saveTask(task));
    syncTaskDom(task);
  } else if(action === 'toggle-habit'){
    const habit = state.habits.find(x => x.id === cb.dataset.id);
    if(!habit) return;
    const dk = cb.dataset.date;
    (habit.subhabits||[]).forEach(s=>{s.completedDates=(s.completedDates||[]).filter(k=>k!==dk);if(wantDone)s.completedDates.push(dk);});
    const i = habit.completedDates.indexOf(dk);
    if(wantDone && i < 0) habit.completedDates.push(dk);
    else if(!wantDone && i >= 0) habit.completedDates.splice(i, 1);
    habit.skippedDates = habit.skippedDates || [];
    const si = habit.skippedDates.indexOf(dk);
    if(isSkipped && si < 0) habit.skippedDates.push(dk);
    else if(!isSkipped && si >= 0) habit.skippedDates.splice(si, 1);
    if(habit.groupId) groupMarkHabit(habit, dk); else cloudSync(() => Cloud.saveHabit(habit));
    document.querySelectorAll(`.checkbox[data-action="toggle-habit"][data-id="${CSS.escape(habit.id)}"][data-date="${CSS.escape(dk)}"]`)
      .forEach(control=>paintCheckbox(control,wantDone,isSkipped));
    if(typeof paintHabitChecklist==='function')paintHabitChecklist(habit,dk);
    if(typeof refreshHabitSummary === 'function') refreshHabitSummary();
  } else return;
  completionHaptic(before,captureCompletionState(kind,item,day||dateKey(today)));
  syncAndroidSchedule(false);
  syncPushSchedule(false);
  if(typeof refreshDeskCompletionVisibility === 'function') refreshDeskCompletionVisibility(action === 'toggle-habit' ? 'habit' : 'task');
  if(typeof refreshItemDetailsCompletion==='function')refreshItemDetailsCompletion(item,kind,day);
}

function toggleSubtask(taskId, subId, cb){
  const sub = state.tasks.find(x => x.id === taskId)?.subtasks?.find(s => s.id === subId);
  if(cb && sub) applyQuicksetState(cb, !sub.done);
}

/* In-place DOM patches instead of a full render(), so the pane keeps its
   scroll position while ticking things off. */
function paintCheckbox(cb, done, skipped){
  cb.classList.toggle('checked', !!done);
  cb.classList.toggle('skipped', !!skipped);
  cb.setAttribute('aria-checked', !!done);
  if(cb.hasAttribute('data-item-title')) cb.setAttribute('aria-label', checkboxLabel(cb.dataset.itemTitle, done, skipped));
  cb.innerHTML = done ? ICONS.check : skipped ? ICONS.close : '';
  const row = cb.closest('.item-card, .subtask-row, .dashboard-checklist-row');
  row?.classList.toggle('done', !!done);
  row?.classList.toggle('skipped', !!skipped);
}

function syncTaskDom(task){
  document.querySelectorAll(`.checkbox[data-action="toggle-task"][data-id="${CSS.escape(task.id)}"]`)
    .forEach(cb => { const st = taskStatusOn(task, cb.dataset.date); paintCheckbox(cb, st === 'done', st === 'not_done'); });
  (task.subtasks || []).forEach(s => {
    document.querySelectorAll(`.checkbox[data-action="toggle-subtask"][data-sub-id="${CSS.escape(s.id)}"]`)
      .forEach(cb => paintCheckbox(cb, s.done, s.skipped));
  });
}

/* ============ SELECTION ============
   Right-click (mouse) or press-and-hold (touch) on a task, subtask or
   habit selects it: the row glows and lifts (.is-selected) and the
   Done / Not done / Edit / Delete menu opens next to it. Tapping
   anywhere else, scrolling or Escape clears it. */
const LONG_PRESS_MS = 450;

function selectableFrom(target){
  if(target.closest('.star-mini, .subtask-toggle, .row-context-menu, .group-add-item, .group-person, .habit-tracker, .group-progress')) return null;
  return target.closest('[data-select-type]');
}

function closeRowContextMenu(){ document.getElementById('row-context-menu')?.remove(); }

function clearSelection(){
  closeRowContextMenu();
  if(!state.selection) return;
  state.selection = null;
  document.querySelectorAll('.is-selected').forEach(el => el.classList.remove('is-selected'));
  refreshCalendarRanges();
}

function selectItem(el, point){
  clearSelection();
  state.selection = { type: el.dataset.selectType, id: el.dataset.selectId };
  el.classList.add('is-selected');
  el.closest('.swipe-wrap')?.classList.add('is-selected');
  refreshCalendarRanges();
  showRowContextMenu(el, point);
  haptic(12);
}

function showRowContextMenu(el, point){
  closeRowContextMenu();
  const menu = document.createElement('div');
  menu.id = 'row-context-menu';
  menu.className = 'row-context-menu';
  menu.setAttribute('role', 'menu');
  const type = el.dataset.selectType, id = el.dataset.selectId;
  // A group's header: its own menu (components/groups/groups.js).
  const groupEntries = type === 'group' ? groupMenuEntries(id) : null;
  // Someone else's item in a group: only ticking it.
  const owner = type === 'habit' ? state.habits.find(x => x.id === id) : type === 'subtask' ? findTaskOrSub(id).parent : findTaskOrSub(id).item;
  const editable = groupItemEditable(owner);
  menu.innerHTML = groupEntries
    ? groupEntries.map((e, i) => `<button type="button" role="menuitem" data-ctx="group" data-i="${i}" class="${e.danger ? 'danger' : ''}">${e.icon}${escapeHtml(e.label)}</button>`).join('')
    : `
    ${owner?.groupProgress ? `<button type="button" role="menuitem" data-ctx="view">${t('groupProgress')}</button>` : `<button type="button" role="menuitem" data-ctx="done">${ICONS.check}${t('qsDone')}</button>
    <button type="button" role="menuitem" data-ctx="undone">${ICONS.close}${t('qsUndone')}</button>`}
    ${type === 'task' && owner && !owner.groupId ? `<button type="button" role="menuitem" data-ctx="pin">${taskPushpinIcon()}${t(owner.pinned?'unpinBtn':'pinBtn')}</button>` : ''}
    ${type === 'habit' && habitTracker(owner) ? `<button type="button" role="menuitem" data-ctx="reset">${ICONS.repeatIcon}${t('trackerReset')}</button>` : ''}
    ${editable ? `<button type="button" role="menuitem" data-ctx="edit">${ICONS.pencilIcon}${t('editBtn')}</button>
    <button type="button" role="menuitem" data-ctx="delete" class="danger">${ICONS.trash}${t('deleteBtn')}</button>` : owner?.groupId && type!=='subtask' ? `<button type="button" role="menuitem" data-ctx="visibility">${FriendActivity.itemHidden(owner)?ICONS.eye:ICONS.eyeOff}${FriendActivity.itemVisibilityLabel(owner)}</button>` : ''}
  `;
  document.body.appendChild(menu);
  const w = menu.offsetWidth, h = menu.offsetHeight;
  let x, y;
  if(point){
    x = point.x; y = point.y;
  } else {
    // Under the row, aligned with its reading-start edge; above it when
    // there's no room below.
    const r = el.getBoundingClientRect();
    x = lang() === 'fa' ? r.right - w : r.left;
    y = r.bottom + 10 + h > window.innerHeight ? r.top - h - 10 : r.bottom + 10;
  }
  menu.style.left = Math.max(8, Math.min(x, window.innerWidth - w - 8)) + 'px';
  menu.style.top = Math.max(8, Math.min(y, window.innerHeight - h - 8)) + 'px';
  menu.addEventListener('click', e => {
    const btn = e.target.closest('[data-ctx]');
    if(!btn) return;
    e.stopPropagation();
    if(btn.dataset.ctx === 'group'){ clearSelection(); groupEntries[Number(btn.dataset.i)].run(); return; }
    runItemMenuAction(el, btn.dataset.ctx);
  });
  menu.querySelector('button')?.focus({ preventScroll: true });
}

function toggleTaskPin(id){
  const task = state.tasks.find(item => item.id === id);
  if(!task || task.groupId) return;
  task.pinned = !task.pinned;
  cloudSync(() => Cloud.saveTask(task));
  render();
}

function runItemMenuAction(el, action){
  const type = el.dataset.selectType, id = el.dataset.selectId;
  const cb = el.querySelector('.checkbox[data-action]');
  clearSelection();
  if(action === 'pin' && type === 'task') toggleTaskPin(id);
  else if(action === 'view') openItemDetails('task', id, el);
  else if(action === 'done' && cb) applyQuicksetState(cb, true);
  else if(action === 'undone' && cb) applyQuicksetState(cb, false, true);
  else if(action === 'reset' && cb) habitTrackerReset(id, cb.dataset.date); // counter / timer back to zero (js/core/trackers.js)
  else if(action === 'visibility'){
    const item = findItem(type,id);
    if(item) FriendActivity.toggleItemHidden(item);
  }
  else if(action === 'edit'){
    if(type === 'habit') openPopup('habit', el, findItem('habit', id));
    else openPopup('task', el, findTaskOrSub(id).item);
  } else if(action === 'delete'){
    requestItemDeletion(type, id);
  }
}

const pendingItemDeletes = new Map();
const ITEM_UNDO_MS = 6000;
let itemUndoTicker = null;

function isItemPendingDeletion(type, id){
  const pending = pendingItemDeletes.get(type + ':' + id);
  return !!pending && pending.owner === state.profile.userId;
}

function paintItemUndo(){
  const pending = [...pendingItemDeletes.values()].filter(item => item.owner === state.profile.userId);
  let bar = document.getElementById('item-delete-snackbar');
  if(!pending.length){
    if(bar) bar.hidden = true;
    if(!pendingItemDeletes.size){ clearInterval(itemUndoTicker); itemUndoTicker = null; }
    return;
  }
  if(!bar){
    bar = document.createElement('div');
    bar.id = 'item-delete-snackbar';
    bar.className = 'item-delete-snackbar';
    bar.innerHTML = '<span class="item-undo-message" role="status" aria-live="polite"></span><span class="item-undo-timer" aria-hidden="true"><svg viewBox="0 0 28 28"><circle class="item-undo-track" cx="14" cy="14" r="11"/><circle class="item-undo-ring" cx="14" cy="14" r="11" pathLength="100" stroke-dasharray="100"/></svg><span class="item-undo-seconds"></span></span><button type="button"></button>';
    bar.querySelector('button').addEventListener('click', () => {
      for(const [key, item] of pendingItemDeletes){
        if(item.owner !== state.profile.userId) continue;
        clearTimeout(item.timer);
        pendingItemDeletes.delete(key);
      }
      paintItemUndo();
      render();
    });
    document.getElementById('device').appendChild(bar);
  }
  bar.hidden = false;
  const message = pending.length === 1 ? t('itemRemovedShort') : t('itemsRemovedShort').replace('{n}',dig(pending.length));
  const label = bar.querySelector('.item-undo-message');
  if(label.textContent !== message) label.textContent = message;
  bar.querySelector('button').textContent = t('itemUndo');
  const remaining=Math.max(0,Math.min(...pending.map(item=>item.deadline))-Date.now());
  bar.querySelector('.item-undo-seconds').textContent=dig(Math.ceil(remaining/1000));
  bar.querySelector('.item-undo-ring').style.strokeDashoffset=String(100*(1-remaining/ITEM_UNDO_MS));
  const toolbar=document.getElementById('toolbar-pill')?.getBoundingClientRect();
  if(toolbar && innerWidth<960){bar.style.width=toolbar.width+'px';bar.style.left=toolbar.left+'px';bar.style.bottom=(innerHeight-toolbar.top+8)+'px';}
  else{bar.style.width='';bar.style.left='';bar.style.bottom='';}
}

function requestItemDeletion(type, id){
  const item = findItem(type === 'subtask' ? 'task' : type, id);
  if(!item) return;
  const parent = type === 'subtask' ? findTaskOrSub(id).parent : null;
  if(!groupItemEditable(parent || item)){ showToast(t('groupNotYours')); return; }
  queueUndoDeletion(type, id, type === 'subtask' ? subTitle(item) : item.title, () => {
    if(type === 'event') deleteEventById(id);
    else { deleteItem(type, id); render(); }
  });
}

function queueUndoDeletion(type, id, title, commit){
  const key = type + ':' + id;
  if(pendingItemDeletes.has(key)) return;
  const pending = { type, id, title, owner:state.profile.userId, deadline:Date.now() + ITEM_UNDO_MS };
  pending.timer = setTimeout(() => {
    pendingItemDeletes.delete(key);
    if(pending.owner === state.profile.userId){
      commit();
    }
    paintItemUndo();
  }, ITEM_UNDO_MS);
  pendingItemDeletes.set(key, pending);
  if(!itemUndoTicker) itemUndoTicker = setInterval(paintItemUndo, 250);
  clearSelection();
  render();
  paintItemUndo();
}

function deleteItem(type, id){
  if(deleteGroupAware(type, id)) return; // a group's task or habit (js/core/groups.js)
  if(type === 'subtask' && findTaskOrSub(id).parent?.groupId){
    const { parent } = findTaskOrSub(id);
    if(!groupItemEditable(parent)){ showToast(t('groupNotYours')); return; }
    parent.subtasks = parent.subtasks.filter(s => s.id !== id);
    groupSaveItem('task', parent);
    return;
  }
  if(type === 'task'){
    state.tasks = state.tasks.filter(x => x.id !== id);
    cloudSync(() => Cloud.deleteTask(id));
    forgetItemReminders('task', id); // js/core/notify.js
  } else if(type === 'subtask'){
    const { parent } = findTaskOrSub(id);
    if(!parent) return;
    parent.subtasks = parent.subtasks.filter(s => s.id !== id);
    if(parent.subtasks.length && !isRecurringTask(parent)) parent.done = parent.subtasks.every(s => s.done);
    cloudSync(() => Cloud.saveTask(parent));
  } else if(type === 'habit'){
    state.habits = state.habits.filter(x => x.id !== id);
    cloudSync(() => Cloud.deleteHabit(id));
    forgetItemReminders('habit', id);
  }
}

async function moveWorkspaceItem(kind,id,category,targetId,before){
  const rows = state[kind==='task'?'tasks':'habits'];
  const item = rows.find(row=>row.id===id&&!row.groupId);
  if(!item || id===targetId) return;
  const previous = item.category || '';
  const owner = state.profile.userId;
  if(previous!==category){
    const accepted = await appConfirm(t('workspaceMoveCategory').replace('{name}',category||t('workspaceNoCategory')),t('workspaceMove'));
    if(!accepted || state.guest || state.profile.userId!==owner || !rows.includes(item) || (item.category||'')!==previous) return;
  }
  const targetRows = orderedWorkspaceItems(rows.filter(row=>row!==item && !row.groupId && (row.category||'')===category && !isItemPendingDeletion(kind,row.id)));
  const target = targetRows.findIndex(row=>row.id===targetId);
  targetRows.splice(target<0 ? targetRows.length : target+Number(!before),0,item);
  const changed = targetRows.filter((row,index)=>row.sortOrder!==index+1 || (row.category||'')!==category);
  if(!changed.length) return;
  const canAnimate=previous!==category&&!matchMedia('(prefers-reduced-motion: reduce)').matches;
  const visibleRows=()=>document.querySelectorAll(`.desktop-pane [data-workspace-drop="${kind}"] [data-select-type="${kind}"]`);
  const rowKey=row=>`${row.closest('[data-workspace-day]')?.dataset.workspaceDay || ''}:${row.dataset.selectId}`;
  const beforeRects=canAnimate?new Map([...visibleRows()].map(row=>[rowKey(row),row.getBoundingClientRect()])):null;
  targetRows.forEach((row,index)=>{row.category=category;row.sortOrder=index+1;});
  cloudSync(async ()=>{
    for(const row of changed) await (kind==='task'?Cloud.saveTask(row):Cloud.saveHabit(row));
  });
  render();
  if(beforeRects)visibleRows().forEach(row=>{
    const from=beforeRects.get(rowKey(row));
    if(!from)return;
    const to=row.getBoundingClientRect(), x=from.left-to.left, y=from.top-to.top;
    if(Math.abs(x)>.5||Math.abs(y)>.5){
      row.closest('.swipe-wrap')?.animate?.([{transform:`translate(${x}px,${y}px)`},{transform:'none'}],
        {duration:210,easing:'cubic-bezier(.22,1,.36,1)'});
    }
  });
}

function attachItemSelection(){
  const root = document.getElementById('device');
  if(!root) return;
  let timer = null, startX = 0, startY = 0, pressedEl = null;
  let swallowClick = false, lastLongPress = 0;
  let drag = null, blockDragClick = false;
  const rowWrap = row => row.closest('.swipe-wrap') || row;
  function sectionRows(section){
    return [...section.querySelectorAll(`[data-select-type="${drag.kind}"]`)].filter(row=>row.closest('[data-workspace-drop]')===section);
  }
  function rowSlot(row){
    const wrap=rowWrap(row), rect=wrap.getBoundingClientRect();
    const transform=getComputedStyle(wrap).transform;
    const Matrix=window.DOMMatrixReadOnly || window.WebKitCSSMatrix;
    const matrix=transform==='none' || !Matrix ? null : new Matrix(transform);
    const x=matrix?.m41 || 0, y=matrix?.m42 || 0;
    return {left:rect.left-x, right:rect.right-x, top:rect.top-y, bottom:rect.bottom-y, height:rect.height};
  }
  function dragTarget(clientX,clientY){
    const hit = document.elementFromPoint(clientX,clientY);
    const section = hit?.closest('[data-workspace-drop]');
    if(!section || section.dataset.workspaceDrop!==drag.kind || hit.closest('.shared-workspace-section')) return null;
    const rows = sectionRows(section);
    const target = rows.find(row=>{
      const rect=rowSlot(row);
      return clientX>=rect.left&&clientX<=rect.right&&clientY>=rect.top&&clientY<=rect.bottom;
    }) || null;
    const rect = target && rowSlot(target);
    return {section,target,before:!!rect && clientY<rect.top+rect.height/2};
  }
  function previewOrder(drop){
    const shifts=new Map();
    if(drop?.target && drop.target!==drag.element && drop.section===drag.section){
      const rows=sectionRows(drop.section);
      const reordered=rows.filter(row=>row!==drag.element);
      reordered.splice(reordered.indexOf(drop.target)+Number(!drop.before),0,drag.element);
      const slots=rows.map(rowSlot);
      const grid=slots.some((slot,i)=>i>0&&Math.abs(slot.top-slots[i-1].top)<2);
      let nextTop=slots[0].top;
      reordered.forEach((row,i)=>{
        const oldIndex=rows.indexOf(row), from=slots[oldIndex], to=slots[i];
        const x=grid?to.left-from.left:0;
        const y=(grid?to.top:nextTop)-from.top;
        if(row!==drag.element && (Math.abs(x)>.5||Math.abs(y)>.5))shifts.set(rowWrap(row),`translate(${x}px,${y}px)`);
        nextTop+=from.height+(slots[i+1]?slots[i+1].top-to.bottom:0);
      });
    }
    for(const wrap of drag.shifted)if(!shifts.has(wrap))wrap.style.removeProperty('--workspace-row-shift');
    for(const [wrap,value] of shifts)wrap.style.setProperty('--workspace-row-shift',value);
    drag.shifted=new Set(shifts.keys());
  }
  function unpaintDrop(){
    drag?.drop?.section.classList.remove('workspace-drop-active');
    drag?.drop?.target?.classList.remove('workspace-drop-before','workspace-drop-after');
  }
  function paintDrop(){
    unpaintDrop();
    drag.drop=dragTarget(drag.x,drag.y);
    drag.drop?.section.classList.add('workspace-drop-active');
    drag.drop?.target?.classList.add(drag.drop.before?'workspace-drop-before':'workspace-drop-after');
    previewOrder(drag.drop);
  }
  function liftRow(){
    const row=drag.element, rect=row.getBoundingClientRect();
    const copy=row.cloneNode(true);
    copy.classList.remove('workspace-pressed','is-selected');
    copy.classList.add('workspace-drag-preview');
    copy.removeAttribute('data-select-id');
    copy.querySelectorAll('[id]').forEach(node=>node.removeAttribute('id'));
    copy.inert=true;
    copy.setAttribute('aria-hidden','true');
    Object.assign(copy.style,{left:rect.left+'px',top:rect.top+'px',width:rect.width+'px',height:rect.height+'px',transition:'',transform:'scale(1.02)'});
    root.appendChild(copy);
    row.classList.remove('workspace-pressed');
    row.classList.add('workspace-dragging');
    drag.preview=copy;
    drag.pane=row.closest('.desktop-pane');
    drag.calendar=innerWidth<960 ? drag.pane?.closest('#page-home')?.querySelector(':scope > .home-cal-widget:not(.home-cal-full)') : null;
  }
  function scrollAtEdge(){
    drag.frame=0;
    if(!drag.pane||!drag.moved)return;
    const rect=drag.pane.getBoundingClientRect();
    const top=Math.max(0,rect.top,drag.calendar?.getBoundingClientRect().bottom || 0),bottom=Math.min(innerHeight,rect.bottom);
    const delta=drag.y<top+40?-12:drag.y>bottom-40?12:0;
    if(!delta)return;
    const before=drag.pane.scrollTop;
    drag.pane.scrollTop+=delta;
    if(drag.pane.scrollTop!==before){
      paintDrop();
      drag.frame=requestAnimationFrame(scrollAtEdge);
    }
  }
  root.addEventListener('touchmove',e=>{
    if(!drag?.armed)return;
    if(e.cancelable)e.preventDefault();
    e.stopPropagation();
  },{passive:false,capture:true});
  const cancel = () => { clearTimeout(timer); timer = null; pressedEl?.classList.remove('workspace-pressed'); };

  root.addEventListener('pointerdown', e => {
    if(e.target.closest('.row-context-menu')) return;
    const el = selectableFrom(e.target);
    if(!el || !el.classList.contains('is-selected')) clearSelection();
    if(!el || e.button !== 0 || !e.isPrimary) return;
    cancel();
    pressedEl = el; startX = e.clientX; startY = e.clientY;
    const area = el.closest('[data-workspace-drop]');
    const kind = el.dataset.selectType;
    drag = area?.dataset.workspaceDrop===kind && !e.target.closest('.checkbox,[data-action^="toggle-"]')
      ? {element:el,kind,section:area,shifted:new Set(),pointer:e.pointerId,armed:false,moved:false,drop:null} : null;
    if(drag)el.classList.add('workspace-pressed');
    timer = setTimeout(() => {
      timer = null;
      swallowClick = true; // the click after this release must not toggle or open the editor
      lastLongPress = Date.now();
      if(drag){
        drag.armed = true;
        liftRow();
        haptic(15);
      }else selectItem(pressedEl, null);
    }, LONG_PRESS_MS);
  }, true);
  root.addEventListener('pointermove', e => {
    const moved = Math.hypot(e.clientX-startX,e.clientY-startY)>8;
    if(timer && moved){ cancel(); drag=null; return; }
    if(!drag?.armed || drag.pointer!==e.pointerId || !moved) return;
    e.stopPropagation();
    drag.moved = true;
    drag.x=e.clientX;drag.y=e.clientY;
    drag.preview.style.transform=`translate3d(${drag.x-startX}px,${drag.y-startY}px,0) scale(1.02)`;
    paintDrop();
    if(!drag.frame)drag.frame=requestAnimationFrame(scrollAtEdge);
  }, true);
  const release = e => {
    if(drag && drag.pointer!==e.pointerId) return;
    if(drag?.armed){
      const drop = drag.moved && e.type==='pointerup' ? dragTarget(e.clientX,e.clientY) : null;
      unpaintDrop();
      previewOrder(null);
      if(drag.frame)cancelAnimationFrame(drag.frame);
      drag.preview.remove();
      drag.element.classList.remove('workspace-dragging');
      if(drag.moved){
        blockDragClick = true;
        if(drop) moveWorkspaceItem(drag.kind,drag.element.dataset.selectId,drop.section.dataset.workspaceCategory,drop.target?.dataset.selectId,drop.before);
      } else if(e.type==='pointerup' && drag.element.isConnected) selectItem(drag.element,null);
    }
    drag=null;
    if(swallowClick) lastLongPress = Date.now();
    cancel();
  };
  document.addEventListener('pointerup', release);
  document.addEventListener('pointercancel', release);
  root.addEventListener('click', e => {
    if(blockDragClick){
      blockDragClick=false;
      if(Date.now()-lastLongPress<=800){swallowClick=false;e.stopPropagation();e.preventDefault();return;}
    }
    if(!swallowClick) return;
    if(Date.now() - lastLongPress > 800 || !pressedEl?.contains(e.target)){ swallowClick = false; return; }
    swallowClick = false;
    e.stopPropagation();
    e.preventDefault();
  }, true);

  root.addEventListener('contextmenu', e => {
    const el = selectableFrom(e.target);
    if(!el) return;
    e.preventDefault();
    // Touch browsers also fire contextmenu after a long press, which the
    // timer above already handled.
    if(Date.now() - lastLongPress < 800) return;
    selectItem(el, { x: e.clientX, y: e.clientY });
  });
  root.addEventListener('keydown', e => {
    const el = selectableFrom(e.target);
    const section = el?.closest('[data-workspace-drop]');
    if(section?.dataset.workspaceDrop===el?.dataset.selectType && e.target===el && ['ArrowUp','ArrowDown'].includes(e.key) && e.altKey){
      const rows = [...section.querySelectorAll(`[data-select-type="${el.dataset.selectType}"]`)];
      const before = e.key==='ArrowUp';
      const target = rows[rows.indexOf(el)+(before?-1:1)];
      e.preventDefault();
      if(target) moveWorkspaceItem(el.dataset.selectType,el.dataset.selectId,section.dataset.workspaceCategory,target.dataset.selectId,before).then(()=>{
        document.querySelector(`[data-workspace-drop] [data-select-id="${CSS.escape(el.dataset.selectId)}"]`)?.focus({preventScroll:true});
      });
      return;
    }
    if(e.key !== 'ContextMenu' && !(e.shiftKey && e.key === 'F10')) return;
    if(el){ e.preventDefault(); selectItem(el, null); }
  });
  document.addEventListener('keydown', e => { if(e.key === 'Escape') clearSelection(); });
  document.addEventListener('scroll', clearSelection, true);
  window.addEventListener('resize', clearSelection);
}

/* ============ SHARE A COPY (link) ============
   A task, habit or event as a link (#add=… with its fields, never its
   ticks, photos, group or reminders' own text); whoever opens it is asked,
   and gets a copy of their own with a new id. Nothing goes through our
   server: the data is in the link itself. */
const SHARE_FIELDS = { task: ['title', 'description', 'sticker', 'priority', 'timeMode', 'date', 'endDate', 'startTime', 'endTime', 'recurrence'],
  habit: ['title', 'sticker', 'priority', 'startDate', 'recurrence', 'tracker'], event: ['title', 'description', 'sticker', 'kind', 'color', 'timeMode', 'date', 'endDate', 'startTime', 'endTime', 'recurrence'] };
function shareItemLink(kind, id){
  const it = findItem(kind, id); if(!it) return;
  const d = { k: kind };
  SHARE_FIELDS[kind].forEach(f => { if(it[f] != null && it[f] !== '') d[f] = it[f]; });
  const b64 = btoa(unescape(encodeURIComponent(JSON.stringify(d)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const url = 'https://toojibee.ir/demo/#add=' + b64, text = it.title;
  trackEvent('share');
  if(androidApp) androidApp.share(t('appName'), text + '\n' + url);
  else if(navigator.share) navigator.share({ title: t('appName'), text, url }).catch(() => {});
  else { copyText(url); showToast(t('itemLinkCopied')); }
}
function takeItemFromLink(){
  const m = /[#&]add=([A-Za-z0-9_-]{4,6000})/.exec(location.hash);
  if(!m) return;
  history.replaceState(null, '', location.pathname + location.search);
  let d; try{ d = JSON.parse(decodeURIComponent(escape(atob(m[1].replace(/-/g, '+').replace(/_/g, '/'))))); }catch(e){ return; }
  const kind = d && d.k, fields = SHARE_FIELDS[kind];
  if(!fields || typeof d.title !== 'string' || !d.title.trim()) return;
  const key = /^\d{4}-\d{2}-\d{2}$/, hm = /^\d{2}:\d{2}$/;
  const it = { id: uid(), title: d.title.trim().slice(0, 300), notification: { type: null } };
  it.sticker=ITEM_STICKERS.includes(d.sticker)?d.sticker:'';
  if(kind!=='event')it.priority=Number.isInteger(d.priority)&&d.priority>=1&&d.priority<=4?d.priority:4;
  if(typeof d.description === 'string') it.description = d.description.slice(0, 5000);
  ['date', 'endDate', 'startDate'].forEach(f => { if(key.test(d[f] || '')) it[f] = d[f]; });
  ['startTime', 'endTime'].forEach(f => { it[f] = hm.test(d[f] || '') ? d[f] : null; });
  const r = d.recurrence && typeof d.recurrence === 'object' ? d.recurrence : {};
  it.recurrence = { mode: ['interval', 'weekdays', 'monthly', 'yearly'].includes(r.mode) ? r.mode : null, interval: Math.min(99, Math.max(1, Number(r.interval) || 1)),
    weekdays: Array.isArray(r.weekdays) ? r.weekdays.filter(n => n >= 0 && n <= 6) : [], anchor: key.test(r.anchor || '') ? r.anchor : null, cal: ['jalali', 'gregorian', 'hijri'].includes(r.cal) ? r.cal : null };
  if(!confirm(t('itemImportTitle') + '\n\n' + it.title)) return;
  const today_ = dateKey(today);
  if(kind === 'task'){
    Object.assign(it, { category: '', photos: [], pinned: false, done: false, skipped: false, statusByDate: {}, subtasks: [], timeMode: d.timeMode === 'range' && it.endDate ? 'range' : 'single', date: it.date || today_ });
    state.tasks.push(it); cloudSync(() => Cloud.saveTask(it));
  } else if(kind === 'habit'){
    const tr = d.tracker && (d.tracker.kind === 'counter' || d.tracker.kind === 'timer') ? d.tracker : null;
    Object.assign(it, { startDate: today_, completedDates: [], skippedDates: [], progress: {}, tracker: tr });
    if(!it.recurrence.mode) it.recurrence.mode = 'interval';
    state.habits.push(it); cloudSync(() => Cloud.saveHabit(it));
  } else {
    Object.assign(it, { kind: ['birthday', 'countdown'].includes(d.kind) ? d.kind : '', color: /^#[0-9a-fA-F]{6}$/.test(d.color || '') ? d.color : '', timeMode: d.timeMode === 'range' && it.endDate ? 'range' : 'single', date: it.date || today_ });
    state.events.push(it); cloudSync(() => Cloud.saveEvent(it));
  }
  render();
  showToast(t('itemAdded'));
}
