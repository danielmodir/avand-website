/* Display preferences only: keep stored items and reports intact. The central
   DEFAULT_PREFS and both server preference maps own the matching defaults. */
const DESK_SETTINGS_ROWS = {
  planning:[
    ['planningShowCompleted','prefPlanningShowCompleted','prefPlanningShowCompletedSub'],
    ['planningSortByTitle','prefPlanningSortByTitle','prefPlanningSortByTitleSub']
  ],
  habits:[
    ['habitsShowCompleted','prefHabitsShowCompleted','prefHabitsShowCompletedSub'],
    ['habitsShowReport','prefHabitsShowReport','prefHabitsShowReportSub']
  ],
  finance:[
    ['financeShowDebtCapsule','prefFinanceDebtCapsule','prefFinanceDebtCapsuleSub'],
    ['financeShowReceivableCapsule','prefFinanceReceivableCapsule','prefFinanceReceivableCapsuleSub'],
    ['financeShowInstallmentCapsule','prefFinanceInstallmentCapsule','prefFinanceInstallmentCapsuleSub'],
    ['financeInRial','prefFinanceRial','prefFinanceRialSub'],
    ['financeShowCombinedSavings','prefFinanceShowCombinedSavings','prefFinanceShowCombinedSavingsSub'],
    ['financeSortAccountsByName','prefFinanceSortAccountsByName','prefFinanceSortAccountsByNameSub']
  ],
  groups:[
    ['groupsSortByName','prefGroupsSortByName','prefGroupsSortByNameSub'],
    ['groupsShowMemberCount','prefGroupsShowMemberCount','prefGroupsShowMemberCountSub']
  ]
};

/* Rows only; the owning settings page provides its Back/title header. Native
   buttons supply Enter/Space activation through the existing toggle-pref path. */
function renderDeskSettings(kind){
  const desk=({planning:'planning',habits:'habitsDesktop',finance:'financeDesktop',groups:'groupsDesktop'})[kind];
  const widget=typeof renderWorkspaceWidgetToggle==='function'?renderWorkspaceWidgetToggle(desk):'';
  return widget + (DESK_SETTINGS_ROWS[kind] || []).map(([key,label,sub]) => {
    const checked = !!pref(key), hintId = 'desk-pref-hint-' + key;
    return `<div class="settings-row"><div><div class="lbl">${escapeHtml(t(label))}</div><div class="sub" id="${hintId}">${escapeHtml(t(sub))}</div></div><button type="button" class="switch ${checked ? 'on' : ''}" data-action="toggle-pref" data-key="${key}" role="switch" aria-checked="${checked}" aria-label="${escapeAttr(t(label))}" aria-describedby="${hintId}"><span class="knob" aria-hidden="true"></span></button></div>`;
  }).join('');
}

function deskStableSort(items,compare){
  return items.map((item,index) => ({item,index})).sort((a,b) => compare(a.item,b.item) || a.index - b.index).map(entry => entry.item);
}

function deskCompareNames(a,b,field){
  return String(a[field] || '').localeCompare(String(b[field] || ''),lang() === 'fa' ? 'fa' : 'en');
}

/* Input is already scheduled by itemsForDate. Recurring tasks must use this
   occurrence's status, never the legacy whole-task done flag. Skips stay visible. */
function deskPlanningTasks(tasks,d){
  const key = typeof d === 'string' ? d : dateKey(d);
  const rows = tasks.filter(task => pref('planningShowCompleted') || taskStatusOn(task,key) !== 'done');
  if(!pref('planningSortByTitle')) return rows;
  return deskStableSort(rows,(a,b) => (Number(!!b.pinned) - Number(!!a.pinned))
    || (Number(taskStatusOn(a,key) === 'done') - Number(taskStatusOn(b,key) === 'done'))
    || deskCompareNames(a,b,'title'));
}

/* The report continues to include hidden completed habits. Counter/timer
   values and skippedDates are not successful daily ticks. */
function deskHabitItems(habits,d){
  const key = typeof d === 'string' ? d : dateKey(d);
  const visible=habits.filter(habit => pref('habitsShowCompleted') || !(habit.completedDates || []).includes(key));
  return pref('itemPriorityColors')?deskStableSort(visible,(a,b)=>(a.priority||4)-(b.priority||4)):visible;
}

/* These helpers sort the already visible account/group lists. They do not
   change wallet inclusion, archival state, selected account or permissions. */
function deskFinanceAccounts(accounts){
  return pref('financeSortAccountsByName') ? deskStableSort(accounts,(a,b) => deskCompareNames(a,b,'name')) : accounts.slice();
}

function deskGroupItems(groups){
  return pref('groupsSortByName') ? deskStableSort(groups,(a,b) => deskCompareNames(a,b,'name')) : groups.slice();
}

/* Checkbox and tracker paths patch rows in place. A hidden completed row
   needs a fresh projection immediately, including ticks from context menus. */
function refreshDeskCompletionVisibility(type){
  if((type === 'task' && !pref('planningShowCompleted')) || (type === 'habit' && !pref('habitsShowCompleted'))) render();
}
