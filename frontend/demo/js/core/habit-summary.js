/* Read-only reporting over the same scheduled rows and recorded ticks as the desk.
   A partial counter/timer and a skipped day are not successful completions. */
const habitSummaryStreakCache = new Map();
let habitSummaryExpanded = false;
function toggleHabitSummary(origin){
  habitSummaryExpanded=!habitSummaryExpanded;
  const section=origin?.closest('.habit-summary')||document.querySelector('.habit-summary');
  const panel=section?.querySelector('.habit-summary-reveal'), button=section?.querySelector('.habit-summary-toggle');
  if(!panel || !button) return;
  panel.style.height=panel.getBoundingClientRect().height+'px';
  panel.inert=!habitSummaryExpanded;panel.setAttribute('aria-hidden',String(!habitSummaryExpanded));
  button.setAttribute('aria-expanded',String(habitSummaryExpanded));
  void panel.offsetHeight;
  const inner=panel.firstElementChild;
  panel.style.height=habitSummaryExpanded?(inner.offsetHeight+(parseFloat(getComputedStyle(inner).marginTop)||0))+'px':'0px';
  panel.ontransitionend=e=>{if(e.target===panel && habitSummaryExpanded) panel.style.height='auto';};
}

function habitSummaryDay(d, todayKey){
  const key = dateKey(d), habits = itemsForDate(d).habits;
  const future = key > todayKey;
  const done = future ? 0 : habits.filter(h => (h.completedDates || []).includes(key)).length;
  return {key, date:d, required:habits.length, done, future,
    percent:!future && habits.length ? Math.round(habits.reduce((sum,h)=>sum+(typeof habitProgressFraction==='function'?habitProgressFraction(h,key):Number((h.completedDates||[]).includes(key))),0) / habits.length * 100) : null};
}

function habitSummaryStreak(h, asOf){
  const settings = state.settings;
  // Content keys also catch edits made in-place by sync, counters and checkboxes.
  const key = JSON.stringify([h.id,h.startDate,h.endDate,h.recurrence,h.goal,h.challenge,
    h.completedDates,settings.calendarSystem,settings.weekStartDay,dateKey(asOf)]);
  let stats = habitSummaryStreakCache.get(key);
  if(!stats){
    // Keep only the two displayed numbers, never thousands of period objects.
    const full = (h.completedDates || []).length ? habitGoalStats(h, asOf) : {currentStreak:0,bestStreak:0};
    stats = {currentStreak:full.currentStreak,bestStreak:full.bestStreak};
    if(habitSummaryStreakCache.size >= 128) habitSummaryStreakCache.clear();
    habitSummaryStreakCache.set(key,stats);
  }
  return {title:h.title, current:stats.currentStreak, best:stats.bestStreak, period:habitGoalFor(h).period};
}

function habitSummaryData(d){
  const todayKey = dateKey(today), asOf = dateKey(d) > todayKey ? today : d;
  const week = [];
  for(let offset = -6; offset <= 0; offset++) week.push(habitSummaryDay(addDays(d,offset),todayKey));
  const eligible = state.habits.filter(h => h.startDate && h.startDate <= dateKey(asOf)
    && !(typeof isItemPendingDeletion === 'function' && isItemPendingDeletion('habit',h.id)));
  let streak = null;
  eligible.forEach(h => {
    const candidate = habitSummaryStreak(h,asOf);
    if(!streak || candidate.current > streak.current || (candidate.current === streak.current && candidate.best > streak.best)) streak = candidate;
  });
  const elapsed = week.filter(day => !day.future);
  const required = elapsed.reduce((n,day) => n + day.required,0);
  const done = elapsed.reduce((n,day) => n + day.done,0);
  return {day:week[6], week, streak, weekPercent:required ? Math.round(done / required * 100) : null};
}

function renderHabitSummary(d,instance='',report=null){
  const detailsId=instance?'habit-summary-'+instance:'habit-summary-details';
  const inDashboard=instance.startsWith('profile-');
  const expanded=inDashboard||habitSummaryExpanded;
  const data = habitSummaryData(d), day = report?{...data.day,done:report.done||0,required:report.total||0,percent:report.percent}:data.day;
  const headline = day.future ? t('habitSummaryFuture') : day.required ? t('habitSummaryDone').replace('{done}',dig(day.done)).replace('{total}',dig(day.required)) : t('noHabitsToday');
  const percent = day.percent === null ? '—' : dig(day.percent) + '%';
  const bars = data.week.map(entry => {
    const label = entry.key + ': ' + (entry.future ? t('habitSummaryFuture') : entry.required ? dig(entry.done) + '/' + dig(entry.required) : t('noHabitsToday'));
    return `<span class="habit-summary-day" title="${escapeAttr(label)}" aria-label="${escapeAttr(label)}"><span class="habit-summary-track${entry.percent === null ? ' is-empty' : ''}"><span style="height:${entry.percent || 0}%"></span></span><span aria-hidden="true">${escapeHtml(weekdayShort(entry.date.getDay()))}</span></span>`;
  }).join('');
  const streak = data.streak;
  const unit = streak ? t('habitSummaryUnit' + streak.period) : '';
  const metrics = `<div class="habit-summary-metrics"><div><b>${day.future?'—':dig(day.done)}</b><span>${t('habitOverviewCompleted')}</span></div><div><b>${day.future?'—':dig(Math.max(0,day.required-day.done))}</b><span>${t('habitOverviewRemaining')}</span></div></div>`;
  const trend = `<div class="habit-summary-trend" role="img" aria-label="${escapeAttr(t('habitSummaryWeek')+' · '+(data.weekPercent===null?'—':dig(data.weekPercent)+'%'))}"><span>${t('habitSummaryWeek')}</span><div aria-hidden="true">${data.week.map(entry=>`<i class="${entry.percent===null?'is-empty':''}" style="--habit-mini-fill:${entry.percent||0}%"><b></b></i>`).join('')}</div></div>`;
  return `<section class="habit-summary${inDashboard?' dashboard-habit-summary':''}${day.required > 0 && day.done === day.required ? ' is-complete' : ''}" data-summary-instance="${escapeAttr(instance)}" data-summary-date="${day.key}" aria-label="${escapeAttr(t('habitSummaryTitle'))}">
    <div class="habit-summary-overview">${inDashboard?'':`<button type="button" class="habit-summary-toggle" data-action="toggle-habit-summary" aria-label="${t('habitSummaryDetails')}" aria-expanded="${expanded}" aria-controls="${escapeAttr(detailsId)}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg></button>`}<div class="habit-summary-copy"><span>${t('habitSummaryTitle')}</span><strong>${escapeHtml(headline)}</strong>${metrics}${inDashboard?'':trend}</div>
      <div class="habit-summary-donut" role="img" aria-label="${escapeAttr(headline + ' · ' + percent)}"><svg viewBox="0 0 64 64" aria-hidden="true"><circle class="habit-summary-ring" cx="32" cy="32" r="27"/><circle class="habit-summary-progress" stroke-opacity="${day.percent>0?1:0}" cx="32" cy="32" r="27" pathLength="100" stroke-dasharray="100" stroke-dashoffset="${100-(day.percent||0)}" style="--habit-gap:${100-(day.percent||0)}"/></svg><span aria-hidden="true">${percent}</span></div></div>
    <div class="habit-summary-reveal" id="${escapeAttr(detailsId)}" style="height:${expanded?'auto':'0px'}" aria-hidden="${!expanded}" ${expanded?'':'inert'}><div class="habit-summary-report"><div class="habit-summary-week"><div class="habit-summary-caption"><span>${t('habitSummaryWeek')}</span><b>${data.weekPercent === null ? '—' : dig(data.weekPercent) + '%'}</b></div><div class="habit-summary-chart" role="group" aria-label="${escapeAttr(t('habitSummaryWeek'))}">${bars}</div></div>
    <div class="habit-summary-streaks">${streak ? `<span class="habit-summary-habit">${escapeHtml(streak.title)}</span><div><span>${t('habitCurrentStreak')}</span><b>${dig(streak.current)} <small>${unit}</small></b></div><div><span>${t('habitBestStreak')}</span><b>${dig(streak.best)} <small>${unit}</small></b></div>` : `<span>${t('habitSummaryEmpty')}</span>`}</div></div>
    </div></section>`;
}

/* Checkbox/counter paths patch rows in place; preserve the desk's scroll. */
function refreshHabitSummary(){
  document.querySelectorAll('.habit-summary[data-summary-date]').forEach(node => {
    const instance=node.dataset.summaryInstance||'',widget=instance.startsWith('profile-')?(state.settings.prefs?.mainDashboard?.widgets||[]).find(w=>'profile-'+w.id===instance):null;
    const report=widget&&typeof DashboardData!=='undefined'?DashboardData.get('W08',widget.settings,'M'):null;
    node.outerHTML = renderHabitSummary(parseDateKey(node.dataset.summaryDate),instance,report);
  });
}
