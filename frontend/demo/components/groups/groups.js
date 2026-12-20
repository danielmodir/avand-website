/* Friend groups and split bills. */
const GROUP_PLUS = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M11 5h2v6h6v2h-6v6h-2v-6H5v-2h6V5z"/></svg>';
const GROUP_EXIT = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M5 3h9v2H5v14h9v2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zm11.6 4.4L21.2 12l-4.6 4.6-1.4-1.4 2.2-2.2H9v-2h8.4l-2.2-2.2 1.4-1.4z"/></svg>';

/* The owner and admins add a group's tasks, habits and events. */
function groupCanAdd(g){ return !!g && (g.owner || g.admin); }

/* Inline colors for a group item's row: its tick and border in the
   group's color (the color this person picked for it). */
function groupStyleAttr(item, decoration = ''){
  const c = groupColorOf(item);
  if(!c) return decoration ? ` style="${decoration}"` : '';
  const on = colorIsLight(c) ? '#1A1708' : '#FFFFFF';
  return ` style="${decoration}--task-color:${c};--task-on:${on};--habit-color:${c};--habit-on:${on};--event-color:${c};--group-c:${c}"`;
}
/* The group's name on a row, and "2/5" for an each-person item. */
function groupRowBadge(item, key){
  if(!item.groupId) return '';
  const g = groupById(item.groupId);
  if(!g) return '';
  let count = '';
  if(item.groupProgress){
    const member = g.members.find(m => String(m.id) === item.groupAssignee);
    count = ' <span class="group-assignee">' + escapeHtml(member ? member.name : t('groupUnassigned')) + '</span>';
  } else if(item.doneMode === 'each' && key){
    const c = groupDoneCount(item, groupMarkKeyFor(item, key));
    if(c && c.total > 1) count = `<span class="group-count" title="${escapeAttr(t('groupDoneOf'))}">${dig(c.done)}/${dig(c.total)}</span>`;
  }
  return `<span class="group-tag">${escapeHtml(g.name)}</span>${count}`;
}
/* After a tick: the rows' "2/5" in place (ticking doesn't re-render). */
function refreshGroupCounts(item){
  document.querySelectorAll(`.swipe-wrap[data-swipe-id="${CSS.escape(item.id)}"]`).forEach(wrap => {
    const badge = wrap.querySelector('.group-count');
    const day = wrap.querySelector('.checkbox[data-date]')?.dataset.date;
    if(!badge || !day) return;
    const c = groupDoneCount(item, groupMarkKeyFor(item, day));
    if(c) badge.textContent = `${dig(c.done)}/${dig(c.total)}`;
  });
}
function groupMarkKeyFor(item, key){
  if(item.completedDates) return key; // a habit: per day
  return isRecurringTask(item) ? key : 'once';
}

function showFriendGroups(){
  friendTab = 'groups';
  state.menuPanelOpen = true;
  state.menuSubView = 'friends';
}

function renderGroupDesk(){
  return `<div class="planning-actions"><button type="button" class="btn btn-primary" data-action="group-new">${GROUP_PLUS}<span>${t('groupNew')}</span></button></div>`+renderGroupsPane();
}

function renderGroupsPane(){
  if(!state.groups.length){
    return `<div class="groups-empty">
      <div class="groups-empty-icon">${ICONS.peopleIcon}</div>
      <p>${t('groupsEmpty')}</p></div>`;
  }
  return `<div class="groups-list">${deskGroupItems(state.groups).map(g => groupTile(g)).join('')}</div>`;
}

function groupPhoto(photo){
  return /^data:image\/(webp|png|jpeg);base64,[A-Za-z0-9+/]+=*$/.test(photo || '')
    ? `<img alt="" src="${escapeAttr(photo)}">` : ICONS.peopleIcon;
}

function groupTile(g){
  const role = g.owner ? t('groupOwnerBadge') : g.admin ? t('groupAdmin') : '';
  const meta = [g.supergroup ? t('supergroup') : '',pref('groupsShowMemberCount') ? t('groupMembersN').replace('{n}',dig(g.members.length || 1)) : '',role].filter(Boolean).join(' · ');
  return `<button type="button" class="group-person" style="--group-c:${escapeAttr(g.color)}" data-select-type="group" data-select-id="${escapeAttr(g.id)}"
      data-action="group-view" data-id="${escapeAttr(g.id)}">
    <span class="group-person-avatar" aria-hidden="true">${groupPhoto(g.photo)}</span>
    <span class="group-person-info"><b>${escapeHtml(g.name)}</b>
    ${meta ? `<small>${meta}</small>` : ''}</span>
  </button>`;
}

/* ---- the group's own page (tap a tile) ---- */
let groupViewId = null;
let groupViewMembers = false;
let groupViewOpener = null;
let groupSplitDraft = null;
let groupChat = null;
let groupChatPoll = null;

function groupChatKey(id){ return `toojibee-group-messages:${state.profile.userId}:${id}`; }
function readGroupChat(id){
  try{
    const rows = JSON.parse(localStorage.getItem(groupChatKey(id)) || '[]');
    return Array.isArray(rows) ? rows : [];
  }catch(error){ return []; }
}

function paintGroupMessages(chat){
  if(groupChat !== chat) return;
  const list = document.querySelector('#group-message-list');
  if(!list) return;
  const body = list.closest('.group-view-body');
  const atEnd = body.scrollHeight - body.scrollTop - body.clientHeight < 60;
  list.innerHTML = chat.rows.map(row => `<article class="friend-bubble ${row.mine ? 'outgoing' : ''}"><small>${escapeHtml(row.mine ? t('friendYou') : row.name)}</small><div dir="auto">${escapeHtml(row.text)}</div></article>`).join('');
  if(atEnd) body.scrollTop = body.scrollHeight;
}

async function refreshGroupMessages(chat){
  if(groupChat !== chat || chat.owner !== state.profile.userId || chat.loading || chat.busy || document.hidden) return;
  if(REAL_LOGIN_DISABLED){ chat.rows = readGroupChat(chat.id); paintGroupMessages(chat); return; }
  chat.loading = true;
  try{
    const rows = await Cloud.groupMessages(chat.id);
    if(groupChat === chat && !chat.busy && Array.isArray(rows)){
      chat.rows = rows;
      chat.error = '';
      paintGroupMessages(chat);
    }
  }catch(error){
    if(!chat.rows.length) chat.error = t('dashState_error');
  }finally{
    chat.loading = false;
    const status = groupChat === chat && document.querySelector('.group-chat-status');
    if(status) status.textContent = chat.error;
  }
}

function bindGroupMessageForm(el,chat){
  const form = el.querySelector('#group-message-form');
  if(!form || !chat) return;
  const input = form.elements.message;
  const submit = form.querySelector('[type=submit]');
  input.oninput = () => { chat.text = input.value; chat.clientId = uid(); };
  form.onsubmit = async e => {
    e.preventDefault();
    const text = chat.text.trim();
    if(!text || chat.busy) return;
    chat.busy = true;
    submit.disabled = true;
    input.readOnly = true;
    try{
      let row;
      if(REAL_LOGIN_DISABLED){
        row = {id:chat.clientId, text, mine:true, createdAt:new Date().toISOString()};
        localStorage.setItem(groupChatKey(chat.id), JSON.stringify([...readGroupChat(chat.id), row].slice(-100)));
      } else {
        row = await Cloud.sendGroupMessage(chat.id, {text, clientId:chat.clientId});
      }
      if(groupChat !== chat) return;
      chat.text = '';
      chat.clientId = uid();
      chat.rows = [...chat.rows.filter(message => message.id !== row.id), row].slice(-100);
      paintGroupMessages(chat);
      const visibleInput = el.querySelector('#group-message-form textarea');
      if(visibleInput) visibleInput.value = '';
      el.querySelector('.group-view-body').scrollTop = el.querySelector('.group-view-body').scrollHeight;
    } catch(error){ showToast(t('saveFailed')); }
    finally{
      chat.busy = false;
      if(groupChat === chat){
        const visibleForm = el.querySelector('#group-message-form');
        if(visibleForm){ visibleForm.elements.message.readOnly = false; visibleForm.querySelector('[type=submit]').disabled = false; }
        refreshGroupMessages(chat);
      }
    }
  };
}

function openGroupView(id){
  if(!groupById(id)) return;
  groupViewOpener = document.activeElement;
  groupViewId = id;
  groupChat = {id, owner:state.profile.userId, rows:[], text:'', clientId:uid(), busy:false, error:''};
  const chat = groupChat;
  clearInterval(groupChatPoll);
  groupChatPoll = setInterval(() => refreshGroupMessages(chat), 15000);
  groupViewMembers = false;
  groupSplitDraft = null;
  document.getElementById('device').classList.add('group-thread-open');
  const el = groupOverlay('group-view-overlay', closeGroupView);
  placeGroupThread();
  renderGroupView();
  refreshGroupMessages(chat);
  requestAnimationFrame(() => { el.classList.add('show'); el.querySelector('[data-gv="close"]')?.focus(); });
  if(typeof queueBackSync === 'function') queueBackSync();
  if(typeof GroupSplits !== 'undefined') GroupSplits.refresh(id).catch(() => {});
}
function closeGroupView(){
  const previousId = groupViewId;
  groupViewId = null;
  groupChat = null;
  clearInterval(groupChatPoll);
  groupSplitDraft = null;
  document.getElementById('device').classList.remove('group-thread-open');
  if(typeof closeTjMenu === 'function') closeTjMenu();
  dropGroupOverlay('group-view-overlay', () => !groupViewId);
  if(groupViewOpener?.isConnected) groupViewOpener.focus();
  else if(previousId) document.querySelector(`.group-person[data-id="${CSS.escape(String(previousId))}"]`)?.focus();
  if(typeof queueBackSync === 'function') queueBackSync();
}
function placeGroupThread(){
  const el = document.getElementById('group-view-overlay');
  const banner = document.getElementById('app-banner');
  if(!el || !banner) return;
  const device = document.getElementById('device').getBoundingClientRect();
  el.style.setProperty('--group-thread-top', Math.max(0,banner.getBoundingClientRect().bottom - device.top) + 'px');
}
window.addEventListener('resize',placeGroupThread);
/* render() calls this: the open page follows ticks, edits and new items. */
function refreshGroupView(){
  if(!groupViewId) return;
  if(groupChat?.owner !== state.profile.userId || !groupById(groupViewId)){ closeGroupView(); return; }
  if(!groupSplitDraft && !document.activeElement?.closest('#group-message-form')) renderGroupView();
}

function renderGroupView(){
  const el = document.getElementById('group-view-overlay');
  const g = groupViewId ? groupById(groupViewId) : null;
  if(!el) return;
  if(!g){ closeGroupView(); return; }
  const scroll = el.querySelector('.group-view-body')?.scrollTop || 0;
  const active = el.contains(document.activeElement) ? document.activeElement?.dataset.gv : null;
  el.innerHTML = groupThreadMarkup(g);
  paintGroupMessages(groupChat);
  el.querySelector('.group-view-body').scrollTop = scroll;
  if(active) el.querySelector(`[data-gv="${active}"]`)?.focus({preventScroll:true});
  el.querySelector('.group-dialog').addEventListener('click', e => {
    const b = e.target.closest('[data-gv]');
    if(!b) return;
    if(b.dataset.gv === 'close') closeGroupView();
    else if(b.dataset.gv === 'add-item' && (g.owner || g.admin)){
      const rect=b.getBoundingClientRect();
      closeGroupView();
      openPopup(b.dataset.kind,{getBoundingClientRect:()=>rect},null,{groupId:g.id});
    }
    else if(b.dataset.gv === 'more') openGroupThreadMenu(b,g);
    else if(b.dataset.gv === 'splits') { groupSplitDraft=groupSplitDraft?null:{clientId:uid(),title:'',amount:'',members:new Set(g.members.map(m=>GroupSplits.memberId(m))),busy:false};renderGroupView(); }
    else if(b.dataset.gv === 'split-cancel') { groupSplitDraft = null; renderGroupView(); }
  });
  attachSwipeToComplete(el);
  bindGroupSplitForm(el,g);
  bindGroupMessageForm(el,groupChat);
}

function groupThreadMarkup(g){
  const day=state.homeDate||today, key=dateKey(day);
  const items=state.tasks.filter(item=>item.groupId===g.id&&!isItemPendingDeletion('task',item.id)&&occursOnDate(item,day)).map(item=>taskRow(item,key,'group'));
  const habits=state.habits.filter(item=>item.groupId===g.id&&!isItemPendingDeletion('habit',item.id)&&habitOccursOnDate(item,day)).map(item=>habitRow(item,day,'group'));
  const events=state.events.filter(item=>item.groupId===g.id&&!isItemPendingDeletion('event',item.id)&&occursOnDate(item,day)).map(eventCard);

  return `<div class="group-dialog group-view" role="dialog" aria-modal="true" aria-labelledby="group-view-title" dir="${lang() === 'fa' ? 'rtl' : 'ltr'}" style="--group-c:${escapeAttr(g.color)}">
    <div class="group-thread-header">
      <button type="button" class="group-thread-back" data-gv="close" aria-label="${escapeAttr(t('groupBack'))}">${ICONS.arrowBack}</button>
      <span class="group-person-avatar" aria-hidden="true">${groupPhoto(g.photo)}</span><span class="group-thread-name" id="group-view-title">${escapeHtml(g.name)}</span>
      <button type="button" class="group-thread-more" data-gv="more" aria-label="${escapeAttr(t('groupManage'))}" aria-haspopup="menu" aria-expanded="false"><svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/></svg></button>
    </div>
    <div class="group-dialog-body group-view-body">
      ${groupViewMembers ? `<section class="group-thread-members" aria-label="${escapeAttr(t('groupMembers'))}"><div class="section-title">${t('groupMembers')}</div><div class="group-member-list">${g.members.map(m => groupMemberChip(m)).join('')}</div></section>` : ''}
      ${items.length||habits.length||events.length?`<div class="group-view-day">${escapeHtml(formatDateLabel(key))}</div>`:''}
      ${items.length?`<div class="section-title">${t('tasks')}</div>${items.join('')}`:''}
      ${habits.length?`<div class="section-title">${t('habits')}</div>${habits.join('')}`:''}
      ${events.length?`<div class="section-title">${t('events')}</div>${events.join('')}`:''}
      ${groupSplitsMarkup(g)}
      <div class="group-chat-status" role="status">${escapeHtml(groupChat?.error || '')}</div>
      <div class="group-message-list" id="group-message-list" role="log" aria-label="${escapeAttr(t('friendMessage'))}"></div>
    </div>
    <div class="group-thread-dock">${groupSplitDraft?groupSplitFormMarkup(g):`<form id="group-message-form" class="group-message-form"><textarea name="message" rows="1" dir="auto" maxlength="1000" required placeholder="${escapeAttr(t('friendMessage'))}" aria-label="${escapeAttr(t('friendMessage'))}" ${groupChat?.busy ? 'readonly' : ''}>${escapeHtml(groupChat?.text || '')}</textarea><button type="submit" class="btn btn-primary" ${groupChat?.busy ? 'disabled' : ''}>${t('friendSend')}</button></form>`}<div class="group-view-actions">${g.owner||g.admin?['task','habit','event'].map(kind=>`<button type="button" class="btn btn-outline" data-gv="add-item" data-kind="${kind}">${typeLabel(kind)}</button>`).join(''):''}<button type="button" class="btn btn-primary" data-gv="splits" aria-pressed="${!!groupSplitDraft}" ${groupSplitDraft?.busy?'disabled':''}>${t('friendDebt')}</button></div></div>
  </div>`;
}

function groupSplitFormMarkup(g){
  const d=groupSplitDraft;
  return `<form class="group-split-form" id="group-split-form">
      <label class="finance-field">${t('groupSplitTitle')}<input name="title" required maxlength="160" value="${escapeAttr(d.title)}"></label>
      <label class="finance-field">${t('financeAmount')}<input class="finance-money-input" name="amount" inputmode="numeric" required value="${escapeAttr(d.amount)}"></label>
      <fieldset><legend>${t('groupSplitMembers')}</legend>${g.members.map(m => `<label class="group-split-pick"><input type="checkbox" name="member" value="${escapeAttr(GroupSplits.memberId(m))}" ${d.members.has(GroupSplits.memberId(m)) ? 'checked' : ''} ${m.me ? 'disabled' : ''}>${escapeHtml(String(m.name||'').replace(/^@+/,''))}${m.me ? ` · ${t('groupSplitPayer')}` : ''}</label>`).join('')}</fieldset>
      <p class="profile-hint">${t('groupSplitHint')}</p>
      <div class="group-split-buttons"><button type="submit" class="btn btn-primary" ${d.busy ? 'disabled' : ''}>${t('groupSplitSend')}</button><button type="button" class="btn btn-outline" data-gv="split-cancel" ${d.busy ? 'disabled' : ''}>${t('groupCancel')}</button></div>
    </form>`;
}
function groupSplitsMarkup(g){
  if(typeof GroupSplits === 'undefined') return '';
  const rows=GroupSplits.list(g.id);
  const money=value=>`${dig(Number(value).toLocaleString('en-US'))} ${t('financeToman')}`;
  return `<div class="group-splits">${rows.map(bill => {
    const payer = bill.shares.find(s => s.recipientId === bill.senderId);
    return `<section class="group-split-capsule"><h3>${escapeHtml(bill.title)}</h3><div class="group-split-total"><span>${escapeHtml(payer?.name || bill.senderId)} · ${t('groupSplitPayer')}</span><strong>${money(bill.amount)}</strong></div>
      <div class="group-split-shares">${bill.shares.map(s => `<div class="group-split-share"><span>${escapeHtml(s.name)}<small>${t({payer:'groupSplitOwnShare',pending:'groupSplitPending',accepted:'groupSplitAccepted',rejected:'groupSplitRejected'}[s.status] || 'groupSplitPending')}</small></span><b>${money(s.amount)}</b>
      ${s.status === 'pending' && GroupSplits.isMe(g,s.recipientId) ? `<div class="group-split-buttons"><button type="button" class="btn btn-outline" data-split-decision="accept" data-share="${escapeAttr(s.id)}">${t('groupSplitAccept')}</button><button type="button" class="btn btn-outline" data-split-decision="reject" data-share="${escapeAttr(s.id)}">${t('groupSplitReject')}</button></div>` : ''}</div>`).join('')}</div></section>`;
  }).join('')}</div>`;
}

function bindGroupSplitForm(el,g){
  const form = el.querySelector('#group-split-form');
  form?.addEventListener('input',e => {
    const d = groupSplitDraft; if(!d) return;
    if(e.target.name === 'title' || e.target.name === 'amount') d[e.target.name] = e.target.value;
    if(e.target.name === 'member') { if(e.target.checked) d.members.add(e.target.value); else d.members.delete(e.target.value); }
  });
  form?.addEventListener('submit',async e => {
    e.preventDefault(); const d = groupSplitDraft; if(!d || d.busy) return;
    const amount = FinanceDesk.amount(form.elements.amount.value);
    try { GroupSplits.equalShares(amount,[...d.members]); }
    catch(_) { showToast(t('groupSplitInvalid')); return; }
    d.busy = true; renderGroupView();
    try {
      const saved = await GroupSplits.create(g.id,{clientId:d.clientId,title:d.title,amount,members:[...d.members]});
      if(!saved) return;
      if(groupViewId === g.id && groupSplitDraft === d) { groupSplitDraft = null; renderGroupView(); }
      showToast(t('groupSplitSent'));
    } catch(_) { d.busy = false; if(groupViewId === g.id) renderGroupView(); showToast(t('saveFailed')); }
  });
  el.querySelectorAll('[data-split-decision]').forEach(button => button.addEventListener('click',async () => {
    const controls = button.closest('.group-split-buttons').querySelectorAll('button'); controls.forEach(b => b.disabled = true);
    try { await GroupSplits.decide(g.id,button.dataset.share,button.dataset.splitDecision); }
    catch(_) { showToast(t('saveFailed')); controls.forEach(b => b.disabled = false); }
  }));
}

function openGroupThreadMenu(anchor,g){
  if(tjMenuOwner === anchor){ closeTjMenu(); return; }
  const entries = [{icon:ICONS.peopleIcon,label:t('groupMembers'),run:() => {
    groupViewMembers = !groupViewMembers; renderGroupView();
    document.querySelector('#group-view-overlay [data-gv="more"]')?.focus();
  }}].concat(groupMenuEntries(g.id));
  const menu = tjMenu(anchor,entries.map((entry,i) => `<button type="button" role="menuitem" class="tj-option${entry.danger ? ' tj-danger' : ''}" data-group-option="${i}">${entry.icon || ''}${escapeHtml(entry.label)}</button>`).join(''),'group-thread-menu');
  menu.setAttribute('role','menu');
  menu.addEventListener('click',e => {
    const button = e.target.closest('[data-group-option]');
    if(!button) return;
    closeTjMenu(); entries[Number(button.dataset.groupOption)].run();
  });
  menu.addEventListener('keydown',e => {
    if(!['ArrowDown','ArrowUp','Home','End'].includes(e.key)) return;
    e.preventDefault();
    const buttons = Array.from(menu.querySelectorAll('button'));
    const current = buttons.indexOf(document.activeElement);
    const index = e.key === 'Home' ? 0 : e.key === 'End' ? buttons.length - 1 : (current + (e.key === 'ArrowDown' ? 1 : -1) + buttons.length) % buttons.length;
    buttons[index]?.focus();
  });
  menu.querySelector('button')?.focus();
}

const GROUP_PROGRESS_LABELS = { not_started: 'groupNotStarted', in_progress: 'groupInProgress', done: 'groupFinished' };

function groupProgressControl(task){
  const g = groupById(task.groupId);
  if(!g || !g.members.some(m => m.me && String(m.id) === task.groupAssignee)){
    return `<span class="group-progress">${t(GROUP_PROGRESS_LABELS[task.groupProgress])}</span>`;
  }
  return `<select class="settings-select group-progress" data-group-progress="${escapeAttr(task.id)}" aria-label="${escapeAttr(t('groupProgress') + ' · ' + task.title)}">
    ${Object.keys(GROUP_PROGRESS_LABELS).map(value => `<option value="${value}" ${task.groupProgress === value ? 'selected' : ''}>${t(GROUP_PROGRESS_LABELS[value])}</option>`).join('')}</select>`;
}

document.addEventListener('change', async e => {
  const control = e.target.closest('[data-group-progress]');
  if(!control) return;
  const task = state.tasks.find(x => x.id === control.dataset.groupProgress);
  if(!task) return;
  const progress = control.value;
  control.disabled = true;
  try {
    await Cloud.setGroupProgress(task.groupId, task.id, progress);
    task.groupProgress = progress;
    task.done = progress === 'done';
    render();
    await loadGroups();
  } catch(err){
    control.value = task.groupProgress;
    showToast(groupErrorText(err));
    await loadGroups();
  } finally { control.disabled = false; }
});

function groupMemberChip(m){
  const role = m.owner ? t('groupOwnerBadge') : m.admin ? t('groupAdmin') : '';
  return `<span class="group-member ${m.owner || m.admin ? 'lead' : ''}">${escapeHtml(m.name)}${role ? ` · ${role}` : ''}</span>`;
}

function showMiniMenu(anchor, entries){
  closeRowContextMenu();
  const menu = document.createElement('div');
  menu.id = 'row-context-menu';
  menu.className = 'row-context-menu';
  menu.setAttribute('role', 'menu');
  menu.innerHTML = entries.map((e, i) => `<button type="button" role="menuitem" data-i="${i}" class="${e.danger ? 'danger' : ''}">${e.icon || ''}${escapeHtml(e.label)}</button>`).join('');
  document.body.appendChild(menu);
  const r = anchor.getBoundingClientRect(), w = menu.offsetWidth, h = menu.offsetHeight;
  const x = lang() === 'fa' ? r.left : r.right - w;
  const y = r.top - h - 6 > 8 ? r.top - h - 6 : r.bottom + 6;
  menu.style.left = Math.max(8, Math.min(x, window.innerWidth - w - 8)) + 'px';
  menu.style.top = Math.max(8, Math.min(y, window.innerHeight - h - 8)) + 'px';
  menu.addEventListener('click', e => {
    const b = e.target.closest('[data-i]');
    if(!b) return;
    e.stopPropagation();
    closeRowContextMenu();
    entries[Number(b.dataset.i)].run();
  });
  // A tap anywhere else closes it (the item-selection code clears it too).
  setTimeout(() => document.addEventListener('pointerdown', function off(e){
    if(!e.target.closest('#row-context-menu')){ closeRowContextMenu(); document.removeEventListener('pointerdown', off, true); }
  }, true), 0);
}

/* Press-and-hold menu on a tile (items.js showRowContextMenu). */
function groupMenuEntries(id){
  const g = groupById(id);
  if(!g) return [];
  return [
    { icon: ICONS.pencilIcon, label: t(g.owner ? 'groupEdit' : 'groupMyColor'), run: () => openGroupDialog(id) },
    ...(g.token ? [{ icon: ICONS.linkIcon, label: t('groupLink'), run: () => shareGroupLink(g) }] : []),
    g.owner
      ? { icon: ICONS.trash, label: t('groupDelete'), danger: true, run: () => deleteGroupAsk(g) }
      : { icon: GROUP_EXIT, label: t('groupLeave'), danger: true, run: () => leaveGroupAsk(g) },
  ];
}

function shareGroupLink(g){
  if(!g.token) return;
  const url = groupUrl(g.token);
  if(navigator.share) navigator.share({ title: g.name, text: t('groupShareText').replace('{name}', g.name), url }).catch(() => {});
  else { copyText(url); showToast(t('linkCopied')); }
}
async function removeGroupFromFriends(g){
  if(!REAL_LOGIN_DISABLED){
    return groupCall(() => g.owner ? Cloud.deleteGroup(g.id) : Cloud.leaveGroup(g.id), t(g.owner ? 'groupDeleted' : 'groupLeft'));
  }
  const previous = state.groups;
  state.groups = previous.filter(group => group.id !== g.id);
  if(!saveLocalData()){ state.groups = previous; showToast(t('saveFailed')); throw new Error(t('saveFailed')); }
  try{localStorage.removeItem(groupChatKey(g.id));}catch(error){}
  render();
}

function deleteGroupAsk(g){
  appConfirm(t('groupDeleteConfirm').replace('{name}', g.name), t('groupDelete'), true).then(yes => {
    if(!yes) return;
    closeGroupDialog(); closeGroupView();
    removeGroupFromFriends(g).catch(() => {});
  });
}
function leaveGroupAsk(g){
  appConfirm(t('groupLeaveConfirm').replace('{name}', g.name), t('groupLeave'), true).then(yes => {
    if(!yes) return;
    closeGroupDialog(); closeGroupView();
    removeGroupFromFriends(g).catch(() => {});
  });
}

/* The app's own yes/no box: the browser's confirm() is blocked in some
   places the app runs (an embedded browser, the Android app). */
function appConfirm(text, okLabel, danger){
  return new Promise(resolve => {
    document.getElementById('app-confirm-overlay')?.remove();
    const el = document.createElement('div');
    el.id = 'app-confirm-overlay';
    el.className = 'app-confirm-overlay';
    el.innerHTML = `<div class="app-confirm" role="alertdialog" aria-modal="true" dir="${lang() === 'fa' ? 'rtl' : 'ltr'}">
      <p>${escapeHtml(text)}</p>
      <div class="app-confirm-btns">
        <button type="button" class="btn btn-outline" data-ok="0">${t('groupCancel')}</button>
        <button type="button" class="btn ${danger ? 'btn-danger' : 'btn-primary'}" data-ok="1">${escapeHtml(okLabel || t('groupConfirm'))}</button>
      </div></div>`;
    const done = v => { el.remove(); document.removeEventListener('keydown', keys, true); resolve(v); };
    const keys = e => { if(e.key === 'Escape'){ e.stopPropagation(); done(false); } };
    el.addEventListener('click', e => {
      if(e.target === el) return done(false);
      const b = e.target.closest('[data-ok]');
      if(b) done(b.dataset.ok === '1');
    });
    document.addEventListener('keydown', keys, true);
    document.getElementById('device').appendChild(el);
    el.querySelector('[data-ok="1"]').focus();
  });
}

/* Shared overlay for the group page and the group dialog. */
function groupOverlay(id, onBackdrop){
  let el = document.getElementById(id);
  if(!el){
    el = document.createElement('div');
    el.id = id;
    el.className = 'group-dialog-overlay';
    el.addEventListener('click', e => { if(e.target === el) onBackdrop(); });
    document.getElementById('device').appendChild(el);
  }
  return el;
}
function dropGroupOverlay(id, stillClosed){
  const el = document.getElementById(id);
  if(!el) return;
  el.classList.remove('show');
  setTimeout(() => { if(stillClosed()) el.remove(); }, 250);
}

/* ---- create / edit dialog ---- */
let groupDraft = null;

function openGroupDialog(id){
  const g = id ? groupById(id) : null;
  if(id && !g) return;
  const choices = groupColorChoices();
  groupDraft = {
    id: g ? g.id : null, owner: g ? g.owner : true,
    name: g ? g.name : '',
    groupType:g?.supergroup?'supergroup':'ordinary',
    photo: g?.photo || '',
    color: g ? g.color : (choices[0] || ITEM_COLOR_CHOICES[0]),
    members: new Set(g ? g.members.filter(m => !m.me).map(m => String(m.id)) : []),
    admins: new Set(g ? g.members.filter(m => !m.me && m.admin).map(m => String(m.id)) : []),
    friendsOpen: false, busy: false,
  };
  const el = groupOverlay('group-dialog-overlay', closeGroupDialog);
  renderGroupDialog();
  requestAnimationFrame(() => { el.classList.add('show'); if(g) el.querySelector('[data-gd="close"]')?.focus(); });
  if(!state.connections.length) refreshConnections().then(() => { if(groupDraft) renderGroupDialog(); });
  if(!g) setTimeout(() => document.getElementById('group-name')?.focus(), 150);
}

function closeGroupDialog(){
  groupDraft = null;
  dropGroupOverlay('group-dialog-overlay', () => !groupDraft);
  document.querySelector('#group-view-overlay [data-gv="more"]')?.focus();
  if(typeof queueBackSync === 'function') queueBackSync();
}

function groupFriendsList(){
  const g = groupDraft.id ? groupById(groupDraft.id) : null;
  const friends = state.connections.filter(c => c.status === 'accepted').map(c => ({ id: String(c.id), name: c.name, sub: c.userId || '' }));
  // People who joined by link (maybe not my friends): still listed, ticked.
  (g ? g.members : []).filter(m => !m.me && !friends.some(f => f.id === String(m.id)))
    .forEach(m => friends.push({ id: String(m.id), name: m.name, sub: m.public_id ? 'TJ-' + m.public_id : '' }));
  return friends;
}
function groupPickedLabel(){
  const picked = groupFriendsList().filter(f => groupDraft.members.has(f.id));
  return picked.length ? picked.map(f => f.name + (groupDraft.admins.has(f.id) ? ` (${t('groupAdmin')})` : '')).join(lang() === 'fa' ? '، ' : ', ') : t('groupPickFriends');
}

function renderGroupDialog(){
  const el = document.getElementById('group-dialog-overlay');
  if(!el || !groupDraft) return;
  const d = groupDraft;
  const g = d.id ? groupById(d.id) : null;
  const canEdit = d.owner;
  const friends = groupFriendsList();
  const choices = groupColorChoices();
  if(!choices.includes(d.color)) choices.unshift(d.color); // its current color stays pickable
  const dir = lang() === 'fa' ? 'rtl' : 'ltr';
  el.innerHTML = `<div class="group-dialog" role="dialog" aria-modal="true" aria-labelledby="group-dialog-title" dir="${dir}">
    <div class="popup-topbar">
      <span class="popup-topbar-title" id="group-dialog-title">${t(!g ? 'groupNew' : g.owner ? 'groupEdit' : 'groupMyColor')}</span>
      <button type="button" class="popup-close" data-gd="close" aria-label="${t('closeBtn')}">${ICONS.close}</button>
    </div>
    <div class="group-dialog-body">
      ${canEdit && g ? `<div class="group-photo-edit"><span class="group-person-avatar" aria-hidden="true">${groupPhoto(d.photo)}</span><label class="link-btn">${t('changePhoto')}<input type="file" id="group-photo-input" accept="image/*" class="hidden"></label>${d.photo ? `<button type="button" class="link-btn" data-gd="remove-photo">${t('removePhoto')}</button>` : ''}</div>` : ''}
      ${canEdit
        ? `<div class="float-field"><input type="text" id="group-name" placeholder=" " maxlength="60" value="${escapeAttr(d.name)}" autocomplete="off"><label for="group-name">${t('groupName')}</label></div>`
        : `<h3 class="group-dialog-name">${escapeHtml(d.name)}</h3>`}
      ${!g?`<label class="field-label" for="group-type">${t('groupType')}</label><select class="settings-select" id="group-type"><option value="ordinary">${t('ordinaryGroup')}</option><option value="supergroup" ${d.groupType==='supergroup'?'selected':''}>${t('supergroup')}</option></select>`:''}
      ${d.groupType==='supergroup'?`<p class="profile-hint">${t('supergroupHint')}</p>`:''}
      <div class="field-label">${t('groupMembers')}</div>
      ${canEdit ? `
        <button type="button" class="group-friends-toggle ${d.friendsOpen ? 'open' : ''}" data-gd="friends" aria-expanded="${d.friendsOpen}">
          <span>${escapeHtml(groupPickedLabel())}</span>${ICONS.chevronDown}
        </button>
        ${d.friendsOpen ? `<div class="group-friends-list">${friends.length ? friends.map(f => `
          <div class="group-friend">
            <span class="group-friend-name">${escapeHtml(f.name)}</span>
            ${f.sub ? `<span class="group-friend-sub" dir="ltr">${escapeHtml(f.sub)}</span>` : ''}
            <label class="group-role"><input type="checkbox" data-role="admin" data-friend="${escapeAttr(f.id)}" ${d.admins.has(f.id) ? 'checked' : ''}><span>${t('groupAdmin')}</span></label>
            <label class="group-role"><input type="checkbox" data-role="member" data-friend="${escapeAttr(f.id)}" ${d.members.has(f.id) ? 'checked' : ''}><span>${t('groupMember')}</span></label>
          </div>`).join('') : `<div class="empty-hint">${t('groupNoFriends')}</div>`}</div>
          <div class="profile-hint">${t('groupRolesHint')}</div>` : ''}`
        : `<div class="group-member-list">${(g ? g.members : []).map(m => groupMemberChip(m)).join('')}</div>`}
      <div class="field-label">${t('groupColor')}</div>
      <div class="color-swatches" role="radiogroup" aria-label="${escapeAttr(t('groupColor'))}">
        ${choices.map(c => `<button type="button" class="color-swatch ${d.color === c ? 'active' : ''}" data-gd="color" data-color="${c}" style="--c:${c}" role="radio" aria-checked="${d.color === c}" aria-label="${c}"></button>`).join('')}
      </div>
      <div class="profile-hint">${t(g ? 'groupColorMine' : 'groupColorHint')}</div>
      ${g?.token ? `
        <div class="field-label">${t('groupLink')}</div>
        <div class="group-link-row">
          <span class="group-link-url" dir="ltr">${escapeHtml(groupUrl(g.token))}</span>
          <button type="button" class="link-btn" data-gd="copy" aria-label="${t('copyBtn')}">${ICONS.copyIcon}</button>
          ${navigator.share ? `<button type="button" class="link-btn" data-gd="share" aria-label="${t('shareLink')}">${ICONS.shareIcon}</button>` : ''}
        </div>
        ${g.owner ? `<button type="button" class="btn btn-outline btn-small group-newlink" data-gd="newlink">${t('newLink')}</button>` : ''}` : ''}
    </div>
    <div class="group-dialog-actions">
      <button type="button" class="btn btn-primary group-save" data-gd="save" ${d.busy ? 'disabled' : ''}>${t('groupConfirm')}</button>
      ${g ? (g.owner
        ? `<button type="button" class="btn btn-outline group-danger" data-gd="delete">${ICONS.trash}<span>${t('groupDelete')}</span></button>`
        : `<button type="button" class="btn btn-outline group-danger" data-gd="leave">${GROUP_EXIT}<span>${t('groupLeave')}</span></button>`) : ''}
    </div>
  </div>`;
  wireGroupDialog(el);
}

function wireGroupDialog(el){
  const d = groupDraft;
  el.querySelector('#group-type')?.addEventListener('change',e=>{d.groupType=e.target.value;renderGroupDialog();});
  document.getElementById('group-name')?.addEventListener('input', e => { d.name = e.target.value; });
  // An admin is a member too; someone who isn't a member isn't an admin.
  el.querySelectorAll('[data-role]').forEach(cb => cb.addEventListener('change', () => {
    const id = cb.dataset.friend;
    if(cb.dataset.role === 'admin'){
      if(cb.checked){ d.admins.add(id); d.members.add(id); } else d.admins.delete(id);
    } else if(cb.checked) d.members.add(id);
    else { d.members.delete(id); d.admins.delete(id); }
    el.querySelectorAll(`[data-friend="${CSS.escape(id)}"]`).forEach(x => { x.checked = x.dataset.role === 'admin' ? d.admins.has(id) : d.members.has(id); });
    const s = el.querySelector('.group-friends-toggle span');
    if(s) s.textContent = groupPickedLabel();
  }));
  el.querySelector('#group-photo-input')?.addEventListener('change', e => {
    const file = e.target.files[0];
    if(!file || d.busy) return;
    imageToWebp(file, 256, (photo, error) => {
      if(groupDraft !== d || d.busy) return;
      if(!photo || photo.length > 180000){ showToast(t(error || 'photoReadFailed')); return; }
      d.photo = photo;
      renderGroupDialog();
    });
  });
  el.querySelector('.group-dialog').addEventListener('click', e => {
    const b = e.target.closest('[data-gd]');
    if(!b) return;
    const g = d.id ? groupById(d.id) : null;
    const act = b.dataset.gd;
    if(act === 'close') closeGroupDialog();
    else if(act === 'remove-photo' && !d.busy){ d.photo = ''; renderGroupDialog(); }
    else if(act === 'friends'){ d.friendsOpen = !d.friendsOpen; renderGroupDialog(); }
    else if(act === 'color'){ d.color = b.dataset.color; el.querySelectorAll('.color-swatch').forEach(s => { s.classList.toggle('active', s === b); s.setAttribute('aria-checked', s === b); }); }
    else if(act === 'copy' && g){ copyText(groupUrl(g.token)); showToast(t('linkCopied')); }
    else if(act === 'share' && g) shareGroupLink(g);
    else if(act === 'newlink' && g){
      appConfirm(t('newLinkConfirm'), t('newLink')).then(yes => {
        if(yes) groupCall(() => Cloud.resetGroupLink(g.id), t('newLinkDone')).then(renderGroupDialog).catch(() => {});
      });
    }
    else if(act === 'delete' && g) deleteGroupAsk(g);
    else if(act === 'leave' && g) leaveGroupAsk(g);
    else if(act === 'save') saveGroupDialog();
  });
}

function saveGroupDialog(){
  const d = groupDraft;
  if(!d || d.busy) return;
  const name = (d.name || '').trim();
  if(d.owner && !name){ showToast(t('groupNameRequired')); document.getElementById('group-name')?.focus(); return; }
  if(groupBlockedColors().includes(d.color.toUpperCase())){ showToast(t('groupColorTaken')); return; }
  d.busy = true; renderGroupDialog();
  const members = [...d.members], admins = [...d.admins].filter(id => d.members.has(id));
  if(REAL_LOGIN_DISABLED){
    const previous = state.groups;
    const g = groupById(d.id) || {id:'local-group-'+uid(),owner:true,admin:true,token:'',supergroup:d.groupType==='supergroup',
      members:[{id:state.profile.userId,name:state.profile.name||t('friendYou'),me:true,admin:true}]};
    const existing = new Map(g.members.map(m => [String(m.id),m]));
    const edited = d.owner ? {name, photo:d.photo, members:[
      ...g.members.filter(m => m.me),
      ...groupFriendsList().filter(f => d.members.has(f.id)).map(f => ({...existing.get(f.id), id:f.id, name:f.name, me:false, admin:d.admins.has(f.id)})),
    ]} : {};
    const saved={...g,...edited,color:d.color};
    state.groups=d.id?previous.map(group=>group.id===d.id?saved:group):[...previous,saved];
    if(!saveLocalData()){
      state.groups = previous;
      d.busy = false;
      renderGroupDialog();
      showToast(t('saveFailed'));
      return;
    }
    closeGroupDialog();
    render();
    showToast(t(d.id?'groupSaved':'groupCreated'));
    return;
  }
  const call = !d.id
    ? () => Cloud.createGroup({ name, color: d.color, members, admins, group_type: d.groupType })
    : d.owner ? () => Cloud.updateGroup(d.id, { name, photo:d.photo, color: d.color, members, admins })
    : () => Cloud.updateGroup(d.id, { color: d.color });
  groupCall(call, t(d.id ? 'groupSaved' : 'groupCreated')).then(() => {
    if(!d.id) showFriendGroups();
    closeGroupDialog();
    render();
  }).catch(() => { if(groupDraft){ groupDraft.busy = false; renderGroupDialog(); } });
}

/* ---- details of a group item: who did it ----
   Each person ticks their own: a ring with the share of members who did
   it (that day) and their names. One tick for all: who ticked it. */
function groupDoneHtml(item, type, day){
  const g = item.groupId ? groupById(item.groupId) : null;
  if(!g || type === 'event') return '';
  if(item.groupProgress){
    const member = g.members.find(m => String(m.id) === item.groupAssignee);
    return `<div class="group-done-shared">${t('groupAssignee')} · ${escapeHtml(member ? member.name : t('groupUnassigned'))} · ${t(GROUP_PROGRESS_LABELS[item.groupProgress])}</div>`;
  }
  if(type === 'habit' && item.challenge) return challengeHtml(item); // js/core/challenge.js
  const key = groupMarkKeyFor(item, day);
  const marks = (item.groupMarks || []).filter(m => m.key === key && m.status === 'done');
  const nameOf = m => { const mem = g.members.find(x => (m.me && x.me) || String(x.id) === String(m.user)); return mem ? mem.name : (m.name || ''); };
  if(item.doneMode === 'shared'){
    return marks.length ? `<div class="group-done-shared">${ICONS.check}<span>${escapeHtml(t('groupSharedDoneBy').replace('{name}', nameOf(marks[0])))}</span></div>` : '';
  }
  const doneIds = new Set(marks.map(m => m.me ? 'me' : String(m.user)));
  const done = g.members.filter(x => doneIds.has(x.me ? 'me' : String(x.id)));
  const rest = g.members.filter(x => !done.includes(x));
  const total = g.members.length || 1;
  const pct = Math.round(done.length / total * 100);
  const C = 2 * Math.PI * 40;
  return `<div class="section-title">${t('groupDoneOf')}</div>
    <div class="group-done" style="--group-c:${g.color}">
      <div class="group-done-ring">
        <svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="40" class="track"/><circle cx="50" cy="50" r="40" class="fill" stroke-dasharray="${C * pct / 100} ${C}"/></svg>
        <span>${dig(pct)}${lang() === 'fa' ? '٪' : '%'}</span>
      </div>
      <div class="group-done-names">
        ${done.map(m => `<span class="group-member lead">${ICONS.check}${escapeHtml(m.name)}</span>`).join('')}
        ${rest.map(m => `<span class="group-member">${escapeHtml(m.name)}</span>`).join('')}
        <div class="profile-hint">${t('groupDoneCount').replace('{done}', dig(done.length)).replace('{total}', dig(total))}</div>
      </div>
    </div>`;
}

document.addEventListener('keydown', e => {
  if((!groupDraft && !groupViewId) || document.getElementById('app-confirm-overlay')) return;
  if((typeof dp !== 'undefined' && dp) || (typeof tjMenuEl !== 'undefined' && tjMenuEl)) return;
  if(e.key === 'Escape'){
    e.preventDefault(); e.stopImmediatePropagation();
    if(groupDraft) closeGroupDialog();
    else if(state.popupOpen){ closePopup(); document.querySelector('#group-view-overlay [data-gv="splits"]')?.focus(); }
    else closeGroupView();
    return;
  }
  if(e.key !== 'Tab' || state.popupOpen) return;
  const layer = document.getElementById(groupDraft ? 'group-dialog-overlay' : 'group-view-overlay');
  const controls = Array.from(layer?.querySelectorAll('button:not(:disabled),input:not(:disabled),select:not(:disabled),textarea:not(:disabled),[tabindex="0"]') || []).filter(node => node.offsetParent !== null);
  const first = controls[0], last = controls[controls.length - 1];
  if(!first) return;
  if(e.shiftKey && (document.activeElement === first || !layer.contains(document.activeElement))){ e.preventDefault(); last.focus(); }
  else if(!e.shiftKey && (document.activeElement === last || !layer.contains(document.activeElement))){ e.preventDefault(); first.focus(); }
},true);
