/* Recurring schedules and their occurrence history live inside FinanceVault. */
const FinanceRecurrences = (function () {
  'use strict';
  const frequencies = ['daily', 'weekly', 'monthly'];
  function validDate(value) {
    if (typeof value !== 'string' || !/^\d{4}-\d\d-\d\d$/.test(value) || value < '1000' || value >= '9999') return false;
    const day = new Date(value + 'T00:00:00Z');
    return !Number.isNaN(day.getTime()) && day.toISOString().slice(0, 10) === value;
  }
  function dueDate(schedule, number) {
    const [year, month, day] = schedule.start_date.split('-').map(Number);
    if (schedule.frequency === 'monthly') {
      const first = new Date(Date.UTC(year, month - 1 + number, 1));
      const last = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
      first.setUTCDate(Math.min(day, last));
      return first.toISOString().slice(0, 10);
    }
    const days = number * (schedule.frequency === 'weekly' ? 7 : 1);
    return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
  }
  function occursOn(schedule, key) {
    if (key < schedule.start_date || schedule.end_date && key > schedule.end_date) return false;
    if (schedule.frequency === 'daily') return true;
    const [year, month] = key.split('-').map(Number);
    const [startYear, startMonth] = schedule.start_date.split('-').map(Number);
    const number = schedule.frequency === 'weekly'
      ? Math.floor((new Date(key) - new Date(schedule.start_date)) / 604800000)
      : (year - startYear) * 12 + month - startMonth;
    return dueDate(schedule, number) === key;
  }
  function next(schedule, history) {
    const dates = new Set(history.filter(row => row.client_id === schedule.client_id).map(row => row.due_date));
    for (let number = 0; number <= dates.size; number++) {
      const key = dueDate(schedule, number);
      if (!validDate(key) || schedule.end_date && key > schedule.end_date) return null;
      if (!dates.has(key)) return key;
    }
    return null;
  }
  function syncOperation(op, resolveAccount) {
    const { body } = op;
    if (op.type === 'recurrence-create') {
      const { account_client_id, ...fields } = body;
      const account = resolveAccount(account_client_id);
      if (!account || typeof account.id !== 'number') throw new Error('financeAccountPending');
      return Cloud.financeCreateRecurrence({ ...fields, account_id: account.id });
    }
    if (op.type === 'recurrence-pause') return Cloud.financePauseRecurrence(body);
    return Cloud.financeConfirmRecurrence(body);
  }
  function byAccount(entry, account) {
    return entry.account_client_id
      ? entry.account_client_id === account.client_id
      : String(entry.account_id) === String(account.id);
  }
  function candidates(schedule, account, data) {
    if (!account || account.kind !== 'bank') return [];
    const used = new Set(data.recurrenceHistory.map(row => row.transaction_request_id));
    return data.transactions.filter(row => row.kind === schedule.kind && row.amount_toman === schedule.amount_toman
      && !used.has(row.request_id) && row.entries.some(e => byAccount(e, account)));
  }
  function displayDate(day) {
    return escapeHtml(new Date(day + 'T12:00:00Z').toLocaleDateString(
      lang() === 'fa' ? 'fa-IR' : 'en-US', { timeZone: 'UTC' }));
  }
  function renderDesk(data, options, money, getAccount) {
    const today = FinanceBudgets.day(Date.now());
    const schedules = data.recurrences.map(schedule => {
      const id = escapeAttr(schedule.client_id);
      const key = next(schedule, data.recurrenceHistory);
      const due = !schedule.paused && key && key <= today;
      const account = getAccount(schedule);
      const matches = due ? candidates(schedule, account, data) : [];
      return `<div class="finance-form" data-recurrence-id="${id}" data-due-date="${key || ''}">
        <strong>${escapeHtml(schedule.name)}</strong>
        <span>${t('financeType'+schedule.kind)} · ${money(schedule.amount_toman)} · ${t('financeRecurrence'+schedule.frequency)}${account ? ' · ' + escapeHtml(account.name) : ''}</span>
        <small>${displayDate(schedule.start_date)}${schedule.end_date ? ' – ' + displayDate(schedule.end_date) : ''}${schedule.reminder_time ? ' · ' + dig(schedule.reminder_time) : ''}</small>
        <small>${schedule.paused ? t('financeRecurrencePaused') : key ? t(due ? 'financeRecurrenceDue' : 'financeRecurrenceNext') + ' · ' + displayDate(key) : t('financeRecurrenceEnded')}</small>
        <button type="button" class="btn btn-outline" data-action="finance-recurrence-pause">${t(schedule.paused ? 'financeRecurrenceResume' : 'financeRecurrencePause')}</button>
        ${due ? `<button type="button" class="btn btn-primary" data-action="finance-recurrence-confirm">${t('financeRecurrencePost')}</button>` : ''}
        ${matches.length ? `<label class="finance-field">${t('financeRecurrenceExisting')}<select class="finance-recurrence-link">
          ${matches.map(row => `<option value="${escapeAttr(row.request_id)}">${displayDate(FinanceBudgets.day(row.occurred_at))}${row.note ? ' · ' + escapeHtml(row.note) : ''}</option>`).join('')}
        </select></label><button type="button" class="btn btn-outline" data-action="finance-recurrence-link">${t('financeRecurrenceLink')}</button>` : ''}
      </div>`;
    }).join('');
    const history = data.recurrenceHistory.map(row => {
      const schedule = data.recurrences.find(item => item.client_id === row.client_id);
      return `<div class="finance-transaction"><span>${escapeHtml(schedule?.name || '')}</span>
        <small>${displayDate(row.due_date)}</small><span>${t(row.pending ? 'financePending' : row.linked ? 'financeRecurrenceLinked' : 'financeRecurrencePosted')}</span></div>`;
    }).join('');
    return `<div class="section-title">${t('financeRecurrences')}</div>
      ${schedules || `<div class="empty-hint">${t('financeRecurrenceEmpty')}</div>`}
      ${options ? `<div class="finance-form">
        <strong>${t('financeRecurrenceAdd')}</strong>
        <label class="finance-field">${t('financeName')}<input id="finance-recurrence-name" maxlength="100"></label>
        <label class="finance-field">${t('financeTransactionKind')}<select id="finance-recurrence-kind">${['expense','income'].map(k => `<option value="${k}">${t('financeType'+k)}</option>`).join('')}</select></label>
        <label class="finance-field">${t('financeAmount')}<input id="finance-recurrence-amount" type="text" inputmode="numeric"></label>
        <label class="finance-field">${t('financeAccount')}<select id="finance-recurrence-account">${options}</select></label>
        <label class="finance-field">${t('financeRecurrenceFrequency')}<select id="finance-recurrence-frequency">${frequencies.map(k => `<option value="${k}" ${k === 'monthly' ? 'selected' : ''}>${t('financeRecurrence'+k)}</option>`).join('')}</select></label>
        <label class="finance-field">${t('financeBudgetStart')}<input id="finance-recurrence-start" type="date" value="${today}"></label>
        <label class="finance-field">${t('financeRecurrenceEnd')}<input id="finance-recurrence-end" type="date"></label>
        <label class="finance-field">${t('financeRecurrenceReminder')}<input id="finance-recurrence-reminder" type="time" aria-describedby="finance-recurrence-reminder-hint"></label>
        <small id="finance-recurrence-reminder-hint">${t('financeRecurrenceReminderHint')}</small>
        <button type="button" class="btn btn-primary" data-action="finance-recurrence-create">${t('financeRecurrenceAdd')}</button>
      </div>` : ''}
      <div class="section-title">${t('financeRecurrenceHistory')}</div>
      ${history ? `<div class="finance-transaction-list">${history}</div>` : `<div class="empty-hint">${t('financeRecurrenceNoHistory')}</div>`}`;
  }

  function reminderSlots(day, data) {
    const key = dateKey(day);
    const times = new Set();
    for (const schedule of data.recurrences) {
      if (!schedule.paused && schedule.reminder_time && occursOn(schedule, key)
        && !data.recurrenceHistory.some(row => row.client_id === schedule.client_id && row.due_date === key)) {
        times.add(schedule.reminder_time);
      }
    }
    const title = t('financeRecurrenceNotification');
    return Array.from(times, time => {
      const at = atTimeOn(day, time);
      return { slot: `due|finance|recurring|${key}|${at}`, kind: 'finance', id: 'recurring',
        date: key, at, title, body: t('financeRecurrenceNoticeBody'), item: { id: 'recurring', title } };
    });
  }
  return { frequencies, validDate, next, occursOn, candidates, renderDesk, reminderSlots, syncOperation };
})();
