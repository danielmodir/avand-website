/* Small date-picker popup, built like the main calendar (same topbar,
   weekday row and day circles, in the primary calendar system from
   Settings) — used for the date of birth (sign-up, Profile), a task's
   date or range (add popup) and the period setup.

   openDatePicker({
     value: 'YYYY-MM-DD' | '', end: 'YYYY-MM-DD' (range only),
     range: false,          // true: tap a day, or press and drag for a range
     min, max: 'YYYY-MM-DD' (optional; days outside can't be picked),
     title: '…',
     time: { start, end },  // optional: start time, and an end time that
                            // only opens with the "end time" tick
     onPick(value, end, time) // single mode closes on the first tap;
                              // time = { start, end } ('' = none)
   })

   It's its own element on top of everything (not part of render()) and
   uses data-dp attributes, not data-action, so it also works inside the
   sign-up popup a guest sees. */
let dp = null; // the open picker's state, or null

function openDatePicker(opts){
  const min = opts.min || dateKey(stepYear(today, -100));
  const max = opts.max || dateKey(stepYear(today, 10));
  const value = opts.value || '';
  const start = value || (dateKey(today) > max ? max : dateKey(today) < min ? min : dateKey(today));
  dp = {
    title: opts.title || '', range: !!opts.range, min, max, onPick: opts.onPick,
    value, end: opts.range ? (opts.end || value) : '',
    manual: null,
    cursor: new Date(start + 'T00:00:00'), view: opts.view === 'years' ? 'years' : 'days',
    time: opts.time ? { start: opts.time.start || '', end: opts.time.end || '', hasEnd: !!opts.time.end } : null,
  };
  let el = document.getElementById('date-picker');
  if(!el){
    el = document.createElement('div');
    el.id = 'date-picker';
    el.className = 'dp-overlay';
    wireDatePicker(el);
  }
  const host = opts.host || document.getElementById('device');
  if(el.parentElement !== host) host.appendChild(el);
  renderDatePicker();
  queueBackSync(); // Back closes the picker (js/core/back-nav.js)
  requestAnimationFrame(() => { if(dp) el.classList.add('show'); }); // not if closed in the meantime
}

function closeDatePicker(){
  const el = document.getElementById('date-picker');
  if(!dp || !el) return;
  dp = null;
  el.classList.remove('show');
  if(el.parentElement?.matches('dialog')) document.getElementById('device').appendChild(el);
  queueBackSync();
}

function dpFinish(){
  if(dp.manual){
    const start = parseManualCalendarDate(dp.manual.start, primarySystem());
    const end = parseManualCalendarDate(dp.manual.end, primarySystem());
    if(!start || !end || start < dp.min || end > dp.max){ showToast(t('manualDateInvalid')); return; }
    if(end < start){ showToast(t('dateRangeOrder')); return; }
    dp.value = start;
    dp.end = end;
  }
  const { onPick, value, end, range, time } = dp;
  let picked = null;
  if(time){
    picked = { start: time.start || '', end: time.hasEnd ? (time.end || '') : '' };
    if(time.hasEnd && !picked.start){ showToast(t('startTimeRequired')); return; }
    if(time.hasEnd && !picked.end){ showToast(t('endTimeRequired')); return; }
    // Same day: the end can't come before the start.
    if(picked.start && picked.end && (!range || (end || value) === value) && picked.end <= picked.start){ showToast(t('endBeforeStart')); return; }
  }
  closeDatePicker();
  if(onPick && value) onPick(value, range ? (end || value) : value, picked);
}

function parseManualCalendarDate(text, system){
  const ascii = text.replace(/[۰-۹٠-٩]/g, digit => String(digit.charCodeAt(0) & 15));
  const value = ascii.trim();
  const match = /^(\d{4})[/-](\d{1,2})[/-](\d{1,2})$/.exec(value) || /^(\d{4})(\d{2})(\d{2})$/.exec(value);
  if(!match) return '';
  const [y,m,d] = match.slice(1).map(Number);
  if(y<1 || m<1 || m>12 || d<1 || d>31) return '';
  try {
    const g = system==='jalali' ? toGregorian(y,m,d) : system==='hijri' ? hijriToGregorian(y,m,d) : {gy:y,gm:m,gd:d};
    const day = new Date(0);
    day.setFullYear(g.gy,g.gm-1,g.gd);
    day.setHours(0,0,0,0);
    const check = calendarParts(day,system);
    return check.y===y && check.m===m && check.d===d ? dateKey(day) : '';
  } catch(_) { return ''; }
}

function manualCalendarDate(value){
  if(!value) return '';
  const {y,m,d} = calendarParts(parseDateKey(value),primarySystem());
  return [String(y).padStart(4,'0'),String(m).padStart(2,'0'),String(d).padStart(2,'0')].join('/');
}

function dpTimeHtml(){
  const tm = dp.time;
  return `<div class="dp-time">
    <label class="dp-time-row"><span>${t('startTime')}</span><input type="time" id="dp-start" value="${tm.start}" dir="ltr"></label>
    <label class="dp-time-check"><input type="checkbox" id="dp-has-end" ${tm.hasEnd ? 'checked' : ''}><span>${t('endTimeToggle')}</span></label>
    <label class="dp-time-row ${tm.hasEnd ? '' : 'off'}"><span>${t('endTime')}</span><input type="time" id="dp-end" value="${tm.end}" dir="ltr" ${tm.hasEnd ? '' : 'disabled'}></label>
  </div>`;
}

/* First day of the month `d` is in (primary calendar system). */
function dpMonthStart(d){ return setMonthOf(d, primaryMonthOf(d) - 1); }

function dpYears(){
  const years = [];
  for(let y = primaryYearOf(new Date(dp.max + 'T00:00:00')); y >= primaryYearOf(new Date(dp.min + 'T00:00:00')); y--) years.push(y);
  return years;
}

function dpCellHtml(d){
  const key = dateKey(d);
  const off = key < dp.min || key > dp.max;
  const inMonth = cellInCurrentMonth(d, dp.cursor);
  const lo = dp.value, hi = dp.range ? (dp.end || dp.value) : dp.value;
  const isEdge = key === lo || key === hi;
  const between = dp.range && lo && hi && key > lo && key < hi;
  const cls = ['day-cell', inMonth ? '' : 'other-month', sameDay(d, today) ? 'today' : '', isEdge ? 'selected' : '',
    between ? 'dp-between' : '', off ? 'dp-off' : '', isWeekendOn(d) ? 'weekend' : ''].join(' ');
  return `<button type="button" class="${cls}" data-dp-date="${key}" ${off ? 'disabled' : ''} aria-label="${calendarDayAriaLabel(d)}" aria-pressed="${isEdge}">
    <span class="day-cell-bg" aria-hidden="true"></span>${dayCellDateHtml(d)}</button>`;
}

function renderDatePicker(){
  const el = document.getElementById('date-picker');
  if(!el || !dp) return;
  const fa = lang() === 'fa';
  const disp = displayMonthYear(dp.cursor);
  const monthStart = dpMonthStart(dp.cursor);
  const prevOff = dateKey(monthStart) <= dp.min;
  const nextOff = dateKey(stepMonth(dp.cursor, 1)) > dp.max;
  let body;
  if(dp.manual){
    body = `<div class="dp-manual-fields">
      <label>${t('dateRangeStart')} <input data-dp-manual="start" type="text" inputmode="numeric" dir="ltr" placeholder="YYYY/MM/DD" value="${escapeAttr(dp.manual.start)}"></label>
      <label>${t('dateRangeEnd')} <input data-dp-manual="end" type="text" inputmode="numeric" dir="ltr" placeholder="YYYY/MM/DD" value="${escapeAttr(dp.manual.end)}"></label>
      </div>${dp.time ? dpTimeHtml() : ''}`;
  } else if(dp.view === 'months'){
    const cur = primaryMonthOf(dp.cursor);
    body = `<div class="dp-pick-grid">${Array.from({length:12}, (_, i) => `<button type="button" class="${i + 1 === cur ? 'active' : ''}" data-dp-month="${i}">${monthNameFor(i)}</button>`).join('')}</div>`;
  } else if(dp.view === 'years'){
    const cur = primaryYearOf(dp.cursor);
    body = `<div class="dp-pick-grid dp-years">${dpYears().map(y => `<button type="button" class="${y === cur ? 'active' : ''}" data-dp-year="${y}">${toSysDigits(y, primarySystem())}</button>`).join('')}</div>`;
  } else {
    body = `
      <div class="weekday-header">${weekdayOrder().map(calendarWeekdayHeader).join('')}</div>
      <div class="month-grid dp-grid" id="dp-grid">${monthMatrix(dp.cursor).map(dpCellHtml).join('')}</div>
      ${dp.range ? `<div class="dp-hint">${t('tapOrDrag')}</div>` : ''}
      ${dp.time ? dpTimeHtml() : ''}`;
  }
  el.innerHTML = `
    <div class="dp-card" role="dialog" aria-modal="true" aria-label="${escapeAttr(dp.title)}" dir="${fa ? 'rtl' : 'ltr'}">
      <div class="dp-head">
        <span class="dp-title">${escapeHtml(dp.title)}</span>
        <button type="button" class="popup-close dp-x" data-dp="close" aria-label="${t('closeBtn')}">${ICONS.close}</button>
      </div>
      ${dp.manual?'':`<div class="cal-topbar dp-topbar">
        <button type="button" class="cal-corner-arrow ${fa ? 'right' : 'left'}" data-dp="prev" ${prevOff ? 'disabled' : ''} aria-label="${t('prev')}">${fa ? ICONS.chevronRight : ICONS.chevronLeft}</button>
        <button type="button" class="cal-label ${dp.view === 'months' ? 'on' : ''}" data-dp="months">${disp.monthLabel}</button>
        <button type="button" class="cal-label ${dp.view === 'years' ? 'on' : ''}" data-dp="years">${disp.yearLabel}</button>
        <button type="button" class="cal-corner-arrow ${fa ? 'left' : 'right'}" data-dp="next" ${nextOff ? 'disabled' : ''} aria-label="${t('next')}">${fa ? ICONS.chevronLeft : ICONS.chevronRight}</button>
      </div>`}
      ${body}
      ${dp.range ? `<div class="dp-range-actions"><button type="button" class="btn btn-outline btn-small" data-dp="manual">${t(dp.manual?'dateRangeCalendar':'dateRangeManual')}</button>
      ${dp.view === 'days' ? `<button type="button" class="btn btn-primary dp-done" data-dp="done" ${dp.value || dp.manual ? '' : 'disabled'}>${t('dpDone')}</button>` : ''}</div>` : ''}
    </div>`;
  if(dp.view === 'years') el.querySelector('.dp-years .active')?.scrollIntoView({ block:'center' });
}

function wireDatePicker(el){
  let gesture = null, suppressClick = false;
  el.addEventListener('click', e => {
    if(!dp) return;
    if(suppressClick && e.detail){ suppressClick = false; e.preventDefault(); return; }
    if(e.target === el){ closeDatePicker(); return; } // the dimmed backdrop
    const b = e.target.closest('[data-dp], [data-dp-month], [data-dp-year], [data-dp-date]');
    if(!b || b.disabled) return;
    const act = b.dataset.dp;
    if(act === 'close'){ closeDatePicker(); return; }
    if(act === 'done'){ dpFinish(); return; }
    if(act === 'manual'){
      dp.manual = dp.manual ? null : { start:manualCalendarDate(dp.value),end:manualCalendarDate(dp.end || dp.value) };
      dp.view = 'days';
      renderDatePicker();
      el.querySelector('[data-dp-manual="start"]')?.focus();
      return;
    }
    if(act === 'prev' || act === 'next'){ dp.cursor = stepMonth(dp.cursor, act === 'prev' ? -1 : 1); dp.view = 'days'; }
    else if(act === 'months' || act === 'years'){ dp.view = dp.view === act ? 'days' : act; }
    else if(b.dataset.dpMonth !== undefined){ dp.cursor = setMonthOf(dp.cursor, Number(b.dataset.dpMonth)); dp.view = 'days'; }
    else if(b.dataset.dpYear !== undefined){ dp.cursor = setYearOf(dp.cursor, Number(b.dataset.dpYear)); dp.view = 'months'; }
    else if(b.dataset.dpDate && !dp.range){ dp.value = b.dataset.dpDate; dpFinish(); return; }
    else return; // range taps are handled by the pointer events below
    renderDatePicker();
  });

  // Range mode: press a day, drag to another to make a range.
  let anchor = null;
  const keyAt = e => {
    const cell = document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-dp-date]');
    return cell && !cell.disabled ? cell.dataset.dpDate : null;
  };
  el.addEventListener('pointerdown', e => {
    if(!dp || e.button !== 0 || !e.isPrimary) return;
    suppressClick = false;
    if(!dp.range && dp.view === 'days' && e.target.closest('.dp-grid, .dp-topbar')){
      gesture = {pointer:e.pointerId,x:e.clientX,y:e.clientY};
      return;
    }
    if(!dp.range) return;
    const key = e.target.closest('[data-dp-date]:not([disabled])')?.dataset.dpDate;
    if(!key) return;
    anchor = key; dp.value = key; dp.end = key;
    e.target.releasePointerCapture?.(e.pointerId);
    renderDatePicker();
  });
  el.addEventListener('pointermove', e => {
    if(!dp || !anchor) return;
    const key = keyAt(e);
    if(!key) return;
    const [lo, hi] = key < anchor ? [key, anchor] : [anchor, key];
    if(lo === dp.value && hi === dp.end) return;
    dp.value = lo; dp.end = hi;
    renderDatePicker();
  });
  // Time fields (dp.time): kept in dp so re-renders of the grid keep them.
  el.addEventListener('input', e => {
    if(dp?.manual && e.target.dataset.dpManual) dp.manual[e.target.dataset.dpManual] = e.target.value;
    if(!dp || !dp.time) return;
    if(e.target.id === 'dp-start') dp.time.start = e.target.value;
    else if(e.target.id === 'dp-end') dp.time.end = e.target.value;
  });
  el.addEventListener('change', e => {
    if(!dp || !dp.time || e.target.id !== 'dp-has-end') return;
    dp.time.hasEnd = e.target.checked;
    if(!dp.time.hasEnd) dp.time.end = '';
    renderDatePicker();
    if(dp.time.hasEnd) document.getElementById('dp-end')?.focus();
  });

  const end = e => {
    anchor = null;
    const start = gesture;
    gesture = null;
    if(!dp || !start || start.pointer !== e.pointerId || e.type !== 'pointerup') return;
    const dx = e.clientX - start.x, dy = e.clientY - start.y;
    if(Math.abs(dx) < 38 || Math.abs(dx) < Math.abs(dy)*1.3) return;
    suppressClick = true;
    const dir = calDragDir(dx);
    const arrow = el.querySelector(`[data-dp="${dir > 0 ? 'next' : 'prev'}"]`);
    if(!arrow || arrow.disabled) return;
    dp.cursor = stepMonth(dp.cursor, dir);
    renderDatePicker();
    if(!matchMedia('(prefers-reduced-motion: reduce)').matches){
      el.querySelector('.dp-grid')?.animate([{opacity:0.35,transform:`translateX(${dx > 0 ? -16 : 16}px)`},{opacity:1,transform:'none'}],{duration:190,easing:'ease-out'});
    }
  };
  el.addEventListener('pointerup', end);
  el.addEventListener('pointercancel', end);

  // Esc closes only the picker, not the popup under it.
  document.addEventListener('keydown', e => {
    if(dp && e.key === 'Escape'){ e.preventDefault(); e.stopImmediatePropagation(); closeDatePicker(); }
  }, true);
}

/* The latest birth date allowed: someone at least `years` old today. */
function dateYearsAgo(years){
  const d = new Date(today);
  d.setFullYear(d.getFullYear() - years);
  return dateKey(d);
}

/* "۲۵ مهر ۱۳۷۴" style label for a stored 'YYYY-MM-DD', in the primary
   calendar system. */
function formatDateLabel(key){
  if(!key) return '';
  const d = new Date(key + 'T00:00:00');
  const disp = displayMonthYear(d);
  return `${displayDayNum(d)} ${disp.monthLabel} ${disp.yearLabel}`;
}
