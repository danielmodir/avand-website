/* Checklists belong to their parent; habit ticks are scoped to a calendar day. */
function taskProgressFraction(task,day){
  if(taskStatusOn(task,day)==='done')return 1;
  const rows=task.subtasks||[];
  return rows.length?rows.filter(s=>s.done).length/rows.length:0;
}
function habitProgressFraction(h,day){
  if((h.completedDates||[]).includes(day))return 1;
  const rows=h.subhabits||[];
  if(rows.length)return rows.filter(s=>(s.completedDates||[]).includes(day)).length/rows.length;
  const tr=typeof habitTracker==='function'?habitTracker(h):null;
  if(!tr)return 0;
  const target=tr.kind==='counter'?(tr.target||1):tr.mode==='down'?(tr.minutes||1)*60:60;
  return Math.min(1,habitValue(h,day)/target);
}
function checklistBar(fraction){
  const value=Math.round(fraction*100);
  return `<span class="checklist-progress" role="progressbar" aria-label="${escapeAttr(t('habitSummaryTitle'))}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${value}"><span style="width:${value}%"></span></span>`;
}
/* Keep the reveal mounted: only its height changes, so child ticks and focus survive. */
/* Source scope keeps simultaneous home/calendar/sheet copies distinct; deterministic
   IDs let setPageHtml retain an unchanged page during background renders. */
function checklistRevealId(type,id,day,scope='items'){
  const part=value=>String(value).replace(/[^a-zA-Z0-9]/g,c=>'_'+c.charCodeAt(0).toString(16)+'_');
  return 'checklist-reveal-'+[scope,type,id,day].map(part).join('--');
}
function checklistToggleHtml(type,id,open,revealId){
  const label=t(open?'checklistCollapse':'checklistExpand');
  return `<button type="button" class="subtask-toggle checklist-toggle ${open?'open':''}" data-action="${type==='task'?'toggle-subtasks':'toggle-subhabits'}" data-id="${escapeAttr(id)}" aria-expanded="${open}" aria-controls="${revealId}" aria-label="${escapeAttr(label)}" title="${escapeAttr(label)}">${ICONS.chevronDown}</button>`;
}
function checklistRevealHtml(id,open,children){
  return `<div id="${id}" class="checklist-reveal ${open?'is-open':''}" style="height:${open?'auto':'0px'}" aria-hidden="${!open}" ${open?'':'inert'}>${children}</div>`;
}
function toggleChecklistChildren(type,id,button){
  const map=type==='task'?(state.expandedTasks||(state.expandedTasks={})):(state.expandedHabits||(state.expandedHabits={}));
  const open=map[id]=!map[id];
  if(!button)return;
  const reveal=document.getElementById(button.getAttribute('aria-controls'));
  if(!reveal)return;
  button.classList.toggle('open',open);
  button.setAttribute('aria-expanded',String(open));
  const label=t(open?'checklistCollapse':'checklistExpand');
  button.setAttribute('aria-label',label);button.title=label;
  button.closest('.swipe-wrap')?.classList.toggle('subs-open',open);
  if(!open && reveal.contains(document.activeElement))button.focus();
  const height=reveal.getBoundingClientRect().height;
  reveal.style.height=height+'px';
  reveal.inert=!open;reveal.toggleAttribute('inert',!open);
  reveal.setAttribute('aria-hidden',String(!open));
  reveal.classList.toggle('is-open',open);
  if(reveal._checklistTimer)clearTimeout(reveal._checklistTimer);
  const target=open?reveal.scrollHeight:0;
  void reveal.offsetHeight;
  reveal.style.height=target+'px';
  if(window.matchMedia('(prefers-reduced-motion: reduce)').matches){reveal.style.height=open?'auto':'0px';return;}
  reveal._checklistTimer=setTimeout(()=>{reveal.style.height=open?'auto':'0px';},260);
}
function subhabitsHtml(h,day,revealId){
  if(h.groupId||!(h.subhabits||[]).length)return '';
  const open=!!state.expandedHabits?.[h.id];
  const children=subhabitRows(h,day);
  return checklistRevealHtml(revealId || checklistRevealId('habit',h.id,day),open,children);
}
function subhabitRows(h,day,disabled=false){
  return `<div class="subhabit-children" data-habit-children="${escapeAttr(h.id)}">${h.subhabits.map(s=>{
    const done=(s.completedDates||[]).includes(day);
    return `<label class="subhabit-row"><input type="checkbox" data-action="toggle-subhabit" data-hid="${escapeAttr(h.id)}" data-sid="${escapeAttr(s.id)}" data-date="${escapeAttr(day)}" ${done?'checked':''} ${disabled?'disabled':''}><span>${escapeHtml(s.title)}</span></label>`;
  }).join('')}</div>`;
}
function paintHabitChecklist(h,day){
  if(typeof refreshCalendarHabitProgress==='function')refreshCalendarHabitProgress(day);
  document.querySelectorAll('[data-habit-children]').forEach(box=>{if(box.dataset.habitChildren!==h.id)return;box.querySelectorAll('input').forEach(input=>{input.checked=!!h.subhabits.find(s=>s.id===input.dataset.sid)?.completedDates?.includes(input.dataset.date);});});
  const percent=Math.round(habitProgressFraction(h,day)*100);
  document.querySelectorAll('[data-select-type="habit"]').forEach(row=>{if(row.dataset.selectId!==h.id)return;const bar=row.querySelector('.checklist-progress');if(bar){bar.setAttribute('aria-valuenow',percent);bar.firstElementChild.style.width=percent+'%';}const cb=row.querySelector('[data-action="toggle-habit"]');if(cb)paintCheckbox(cb,h.completedDates.includes(day),false);});
  if(typeof refreshHabitSummary==='function')refreshHabitSummary();
  if(typeof MainDashboard!=='undefined')MainDashboard.refresh();
}
function toggleSubhabit(hid,sid,day){
  const h=state.habits.find(h=>h.id===hid),s=h?.subhabits?.find(s=>s.id===sid);
  if(!s||h.groupId||day>dateKey(today))return;
  const before=captureCompletionState('habit',h,day);
  s.completedDates=s.completedDates||[];
  if(s.completedDates.includes(day))s.completedDates=s.completedDates.filter(k=>k!==day);else s.completedDates.push(day);
  h.completedDates=h.completedDates.filter(k=>k!==day);
  if(h.subhabits.every(s=>(s.completedDates||[]).includes(day)))h.completedDates.push(day);
  cloudSync(()=>Cloud.saveHabit(h));
  paintHabitChecklist(h,day);
  if(typeof refreshItemDetailsCompletion==='function')refreshItemDetailsCompletion(h,'habit',day);
  completionHaptic(before,captureCompletionState('habit',h,day));
}
