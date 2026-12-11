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
function subhabitsHtml(h,day){
  if(h.groupId||!(h.subhabits||[]).length)return '';
  return `<div class="subhabit-children" data-habit-children="${escapeAttr(h.id)}">${h.subhabits.map(s=>{const done=(s.completedDates||[]).includes(day);return `<label class="subhabit-row"><input type="checkbox" data-action="toggle-subhabit" data-hid="${escapeAttr(h.id)}" data-sid="${escapeAttr(s.id)}" data-date="${day}" ${done?'checked':''}><span>${escapeHtml(s.title)}</span></label>`;}).join('')}</div>`;
}
function paintHabitChecklist(h,day){
  document.querySelectorAll('[data-habit-children]').forEach(box=>{if(box.dataset.habitChildren!==h.id)return;box.querySelectorAll('input').forEach(input=>{input.checked=!!h.subhabits.find(s=>s.id===input.dataset.sid)?.completedDates?.includes(day);});});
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
  completionHaptic(before,captureCompletionState('habit',h,day));
}
