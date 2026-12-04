/* One private wallet. The rendered cache and queued writes are sealed by
   FinanceVault; the general account sync and local-store never see them. */
const FinanceDesk = (function () {
  'use strict';
  let data = null, owner = null, syncing = null, busy = false, error = '';
  let accountsExpanded = false, selectedAccount = null;
  let debtFriends = [];
  const MAX_AMOUNT = 9000000000000000;
  const PRESETS = [
    ['food','Food','expense',null], ['restaurant','Restaurant','expense','food'],
    ['cafe','Cafe','expense','food'], ['grocery','Groceries','expense','food'],
    ['transport','Transport','expense',null], ['taxi','Taxi','expense','transport'],
    ['fuel','Fuel','expense','transport'], ['transit','Public transport','expense','transport'],
    ['salary','Salary','income',null], ['gift','Gift','income',null],
    ['sales','Sales','income',null], ['other-income','Other income','income',null],
  ];

  function currentOwner() { return state.profile && state.profile.userId || ''; }
  function ensureOwner() {
    if (owner && owner !== currentOwner()) lock(false);
    return currentOwner();
  }
  function lock(shouldRender) { closeAccountDialog(); data = null; owner = null; debtFriends = []; error = ''; selectedAccount = null; accountsExpanded = false; FinanceVault.lock(); if (shouldRender !== false) render(); }
  function amount(value) {
    const raw = String(value || '').replace(/[۰-۹]/g, c => String(c.charCodeAt(0) - 1776))
      .replace(/[٠-٩]/g, c => String(c.charCodeAt(0) - 1632)).replace(/[\s,٬]/g, '');
    const n = Number(raw);
    return /^\d+$/.test(raw) && Number.isSafeInteger(n) && n > 0 && n <= MAX_AMOUNT ? n : null;
  }
  function money(n) { return dig(Number(n || 0).toLocaleString('en-US')) + ' ' + t('financeToman'); }
  function accountByClient(id) { return data.accounts.find(a => a.client_id === id); }
  function accountById(id) { return data.accounts.find(a => String(a.id) === String(id)); }
  function smsBridge() {
    const bridge = window.ToojibeeAndroid;
    return bridge && typeof bridge.financeSmsStatus === 'function'
      && typeof bridge.financeSmsDrafts === 'function' ? bridge : null;
  }
  function smsState() {
    const bridge = smsBridge();
    if (!bridge || !data || !owner) return null;
    try {
      const status = bridge.financeSmsStatus(owner);
      const drafts = status === 'enabled' ? JSON.parse(bridge.financeSmsDrafts(owner)) : [];
      return { status: status, drafts: Array.isArray(drafts) ? drafts : [] };
    } catch (e) { return { status: 'denied', drafts: [] }; }
  }
  function smsSetEnabled(enabled) {
    const bridge = smsBridge();
    if (!bridge || !data || !owner) return;
    bridge.financeSmsSetEnabled(owner, !!enabled);
    render();
  }
  function smsDismiss(id) {
    const bridge = smsBridge();
    if (!bridge || !owner || !/^sms-[a-f0-9]{64}$/.test(id || '')) return;
    bridge.financeSmsDismiss(owner, id);
    render();
  }
  async function smsConfirm(id, rawAmount, accountClientId) {
    const bridge = smsBridge(), current = smsState();
    const draft = current?.drafts.find(d => d.id === id);
    if (!bridge || !draft || !accountByClient(accountClientId)) return;
    let value = amount(rawAmount);
    if (!value) { error = 'invalid_amount'; render(); return; }
    if (data.transactions.some(row => row.request_id === id)) { smsDismiss(id); return; }
    const saved = await post(draft.direction === 'credit' ? 'income' : 'expense',
      String(value), accountClientId, null, '', null, id);
    if (saved) smsDismiss(id);
  }
  function categoryByClient(id) { return data.categories.find(c => c.client_id === id); }
  function categoryById(id) { return data.categories.find(c => String(c.id) === String(id)); }
  function categoryName(category) {
    if (!category) return '';
    const preset = PRESETS.find(p => 'preset-' + p[0] === category.client_id && p[1] === category.name);
    return preset ? t('financePreset' + preset[0].replace(/(^|-)([a-z])/g, (_,a,b) => b.toUpperCase())) : category.name;
  }
  function seedCategories() {
    if (data.categories.length) return false;
    for (const [key,name,kind,parent] of PRESETS) {
      const clientId = 'preset-' + key;
      const body = { client_id: clientId, name: name, kind: kind,
        parent_client_id: parent ? 'preset-' + parent : null };
      data.categories.push({ id: 'local:' + clientId, ...body, archived: false, color: '', icon: '' });
      if (Cloud.isConfigured()) data.pending.push({ type: 'category', body: body });
    }
    return true;
  }
  function accountName(entry) {
    const a = entry.account_client_id ? accountByClient(entry.account_client_id) : accountById(entry.account_id);
    return a ? a.name : '';
  }
  async function unlock(passphrase) {
    if (busy) return;
    busy = true; error = '';
    try {
      const uid = ensureOwner();
      const unlocked = await FinanceVault.open(uid, passphrase);
      if (uid !== currentOwner()) { lock(false); return; }
      data = unlocked;
      owner = uid;
      if (Cloud.isConfigured() && Cloud.hasSession()) {
        const opened = data;
        Cloud.listConnections().then(rows => {
          if (data !== opened) return;
          debtFriends = rows.filter(row => row.status === 'accepted');
          if (!document.querySelector('#finance-debt-person:focus, #finance-debt-subject:focus')) render();
        }).catch(() => {});
      }
      if (seedCategories()) await save();
      render();
      await sync();
    } catch (e) {
      data = null; owner = null;
      error = e.message || 'finance_decrypt_failed';
      render();
    } finally { busy = false; }
  }
  async function save() { await FinanceVault.save(data); }
  function localEntry(accountClientId, value) {
    const a = accountByClient(accountClientId);
    if (!a) throw new Error('account_not_found');
    a.balance_toman = Number(a.balance_toman || 0) + value;
    return { account_client_id: accountClientId, amount_toman: value };
  }
  async function createAccount(name, kind, opening) {
    if (!data || busy) return;
    name = String(name || '').trim();
    if (!name || name.length > 100 || !['bank','cash','savings','other'].includes(kind)) { error = 'validation_error'; render(); return; }
    const rawOpening = String(opening || '').trim();
    if (rawOpening && !/^[0۰٠]$/.test(rawOpening) && !amount(rawOpening)) { error = 'invalid_amount'; render(); return; }
    const openingAmount = amount(rawOpening) || 0;
    const currentWallet = data.accounts.reduce((sum, a) => sum + Number(a.balance_toman || 0), 0);
    if (!Number.isSafeInteger(currentWallet + openingAmount) || currentWallet + openingAmount > MAX_AMOUNT) {
      error = 'balance_limit'; render(); return;
    }
    const clientId = Cloud.uuid(), localId = 'local:' + clientId;
    const body = { client_id: clientId, name: name, kind: kind };
    const wallet = data, previous = JSON.parse(JSON.stringify(data));
    let saved = false;
    busy = true;
    try{
      data.accounts.push({ id: localId, ...body, color: '', icon: '', archived: false, balance_toman: 0 });
      if (Cloud.isConfigured()) data.pending.push({ type: 'account', body: body });
      if (openingAmount) addLocalTransaction('opening', openingAmount, clientId, null, '');
    error = '';
      await save(); saved = true;
      render(); await sync(); return true;
    }catch(e){
      if(!saved && data === wallet) data = previous;
      error = 'financeSaveError'; render(); return saved;
    }finally{ busy = false; }
  }
  function toggleAccounts(){ accountsExpanded = !accountsExpanded; render(); }
  function selectAccount(clientId){ selectedAccount = clientId || null; accountsExpanded = false; render(); }
  function closeAccountDialog(){
    if(!state.financeAccountOpen) return;
    state.financeAccountOpen = false;
    dropGroupOverlay('finance-account-overlay', () => !state.financeAccountOpen);
    if(typeof syncBackSteps === 'function') syncBackSteps();
    document.querySelector('.finance-account-add')?.focus();
  }
  function openAccountDialog(){
    if(!data || owner !== currentOwner()) return;
    state.financeAccountOpen = true;
    const overlay = groupOverlay('finance-account-overlay', closeAccountDialog);
    overlay.innerHTML = `<div class="group-dialog finance-account-dialog" role="dialog" aria-modal="true" aria-labelledby="finance-account-title" dir="${lang() === 'fa' ? 'rtl' : 'ltr'}">
      <div class="popup-topbar"><span class="popup-topbar-title" id="finance-account-title">${t('financeAddAccount')}</span><button type="button" class="popup-close" aria-label="${t('closeBtn')}">${ICONS.close}</button></div>
      <form class="finance-form" id="finance-account-form">
        <label class="finance-field">${t('financeName')}<input id="finance-account-name" maxlength="100" required autocomplete="off"></label>
        <label class="finance-field">${t('financeAccountKind')}<select id="finance-account-kind">${['cash','bank','savings','other'].map(k => `<option value="${k}">${t('financeKind'+k)}</option>`).join('')}</select></label>
        <label class="finance-field">${t('financeOpening')}<input id="finance-opening" type="text" inputmode="numeric" placeholder="0"></label>
        <p class="finance-error" role="alert" hidden></p>
        <button type="submit" class="btn btn-primary">${t('add')}</button>
      </form></div>`;
    overlay.querySelector('.popup-close').onclick = closeAccountDialog;
    const form = overlay.querySelector('form');
    form.onsubmit = async e => {
      e.preventDefault();
      const button = form.querySelector('[type="submit"]');
      if(button.disabled) return;
      button.disabled = true;
      const saved = await createAccount(form.querySelector('#finance-account-name').value, form.querySelector('#finance-account-kind').value, form.querySelector('#finance-opening').value);
      if(saved){ closeAccountDialog(); return; }
      const message = form.querySelector('.finance-error');
      message.textContent = t(error || 'financeSaveError'); message.hidden = false;
      button.disabled = false;
    };
    overlay.onkeydown = e => {
      if(e.key === 'Escape'){ e.stopPropagation(); closeAccountDialog(); }
      if(e.key === 'Tab'){
        const fields = [...overlay.querySelectorAll('button:not(:disabled), input, select')];
        const first = fields[0], last = fields[fields.length - 1];
        if(e.shiftKey && document.activeElement === first){ e.preventDefault(); last.focus(); }
        else if(!e.shiftKey && document.activeElement === last){ e.preventDefault(); first.focus(); }
      }
    };
    requestAnimationFrame(() => { overlay.classList.add('show'); form.querySelector('input').focus(); });
    syncBackSteps();
  }
  async function createCategory(name, kind, parentClientId) {
    if (!data || busy) return;
    name = String(name || '').trim();
    const parent = parentClientId ? categoryByClient(parentClientId) : null;
    if (!name || name.length > 100 || !['income','expense'].includes(kind)
      || (parentClientId && (!parent || parent.kind !== kind || parent.parent_id || parent.parent_client_id))) {
      error = 'validation_error'; render(); return;
    }
    const clientId = Cloud.uuid();
    const body = { client_id: clientId, name: name, kind: kind, parent_client_id: parentClientId || null };
    data.categories.push({ id: 'local:' + clientId, ...body, archived: false, color: '', icon: '' });
    if (Cloud.isConfigured()) data.pending.push({ type: 'category', body: body });
    error = '';
    try { await save(); render(); await sync(); } catch (e) { error = 'financeSaveError'; render(); }
  }
  async function createBudget(name, rawAmount, categoryClientId, period, startDate, endDate, rollover) {
    if (!data || busy) return;
    name = String(name || '').trim();
    const value = amount(rawAmount);
    const category = categoryClientId ? categoryByClient(categoryClientId) : null;
    if (!name || name.length > 100 || !value || (categoryClientId && (!category || category.kind !== 'expense'))
      || !['weekly','monthly','custom'].includes(period) || !/^\d{4}-\d\d-\d\d$/.test(startDate || '')
      || (period === 'custom' && (!/^\d{4}-\d\d-\d\d$/.test(endDate || '') || endDate < startDate || rollover))) {
      error = 'validation_error'; render(); return;
    }
    const clientId = Cloud.uuid();
    const body = { client_id: clientId, name: name, amount_toman: value,
      category_client_id: categoryClientId || null, period: period,
      start_date: startDate, end_date: period === 'custom' ? endDate : null, rollover: !!rollover };
    data.budgets.push({ id: 'local:' + clientId, ...body, category_id: category ? category.id : null });
    if (Cloud.isConfigured()) data.pending.push({ type: 'budget', body: body });
    error = '';
    try { await save(); render(); await sync(); } catch (e) { error = 'financeSaveError'; render(); }
  }
  function debtByClient(id) { return data.debts.find(row => row.client_id === id); }

  async function createDebt(kind, person, subject, rawAmount, dueDate, remind, friendId) {
    if (!data || busy) return;
    const friend = debtFriends.find(row => row.id === friendId);
    person = String(person || friend?.name || '').trim();
    subject = String(subject || '').trim();
    const principal = amount(rawAmount);
    if (!['debt', 'receivable'].includes(kind) || !person || person.length > 100
        || !subject || subject.length > 160 || !principal || (friendId && !friend)
        || (dueDate && !/^\d{4}-\d\d-\d\d$/.test(dueDate)) || (remind && !dueDate)) {
      error = 'validation_error'; render(); return;
    }
    if (remind) askNotificationPermission().catch(() => {});
    const body = { client_id: Cloud.uuid(), kind, person, subject, principal_toman: principal,
      due_date: dueDate || null, remind: !!remind, friend_id: friend?.id || null };
    data.debts.unshift({ id: 'local:' + body.client_id, ...body, remaining_toman: principal, settlements: [] });
    if (Cloud.isConfigured()) data.pending.push({ type: 'debt', body });
    error = '';
    try { await save(); render(); refreshDebtReminders(); await sync(); }
    catch (e) { error = 'financeSaveError'; render(); }
  }

  async function settleDebt(clientId, accountClientId, rawAmount) {
    if (!data || busy) return;
    const debt = debtByClient(clientId);
    const account = accountByClient(accountClientId);
    const value = amount(rawAmount);
    if (!debt || !account || account.archived || !value) { error = 'validation_error'; render(); return; }
    if (value > debt.remaining_toman) { error = 'settlement_exceeds_remaining'; render(); return; }
    const requestId = Cloud.uuid();
    const occurredAt = new Date().toISOString();
    const kind = debt.kind === 'debt' ? 'debt_payment' : 'debt_receipt';
    try {
      addLocalTransaction(kind, value, accountClientId, null, '', null, requestId, occurredAt, false);
      debt.remaining_toman -= value;
      debt.settlements.unshift({ request_id: requestId, amount_toman: value, occurred_at: occurredAt });
      if (Cloud.isConfigured()) data.pending.push({ type: 'debt-settlement', body: {
        debt_client_id: clientId, account_client_id: accountClientId, request_id: requestId,
        amount_toman: value, occurred_at: occurredAt,
      }});
      if (debt.remaining_toman === 0) debt.remind = false;
      error = '';
      await save(); render();
      if (debt.remaining_toman === 0) forgetItemReminders('finance-debt', clientId);
      await sync();
    } catch (e) { error = e.message === 'balance_limit' ? e.message : 'financeSaveError'; render(); }
  }

  function refreshDebtReminders() {
    syncAndroidSchedule(true);
    syncPushSchedule(true);
  }

  function scheduleAccount(row) {
    return row.account_client_id ? accountByClient(row.account_client_id) : accountById(row.account_id);
  }

  async function recurrenceAction(action, el) {
    if (!data || busy || owner !== currentOwner()) return;
    const opened = data;
    busy = true;
    let snapshot;
    try {
      if (syncing) await syncing;
      if (data !== opened || owner !== currentOwner()) return;
      snapshot = JSON.stringify(data);
      const input = field => document.getElementById('finance-recurrence-' + field)?.value || '';
      const today = FinanceBudgets.today();
      let body;
      if (action === 'create') {
        body = { client_id: Cloud.uuid(), name: input('name').trim(), kind: input('kind'),
          amount_toman: amount(input('amount')), account_client_id: input('account'),
          frequency: input('frequency'), start_date: input('start'), end_date: input('end') || null,
          reminder_time: input('reminder') };
        const account = accountByClient(body.account_client_id);
        if (!account || account.archived || !body.name || body.name.length > 100 || !body.amount_toman ||
            !['income','expense'].includes(body.kind) || !FinanceRecurrences.frequencies.includes(body.frequency) ||
            !FinanceRecurrences.validDate(body.start_date) || body.end_date &&
            (!FinanceRecurrences.validDate(body.end_date) || body.end_date < body.start_date) ||
            body.reminder_time && !/^([01]\d|2[0-3]):[0-5]\d$/.test(body.reminder_time)) throw new Error('validation_error');
        data.recurrences.push({ ...body, paused: false, revision: 0 });
        if (body.reminder_time) askNotificationPermission().catch(() => {});
      } else {
        const form = el.closest('[data-recurrence-id]');
        const row = data.recurrences.find(item => item.client_id === form?.dataset.recurrenceId);
        if (!row) throw new Error('validation_error');
        if (action === 'pause') {
          body = { client_id: row.client_id, revision: row.revision, paused: !row.paused };
          row.paused = body.paused; row.revision++;
        } else {
          const due = FinanceRecurrences.next(row, data.recurrenceHistory);
          if (!due || due !== form.dataset.dueDate || due > today || row.paused) throw new Error('financeRecurrenceNotDue');
          const account = scheduleAccount(row);
          body = { client_id: row.client_id, due_date: due };
          let transactionId;
          if (action === 'link') {
            transactionId = form.querySelector('.finance-recurrence-link')?.value;
            if (!FinanceRecurrences.candidates(row, account, data).some(tx => tx.request_id === transactionId))
              throw new Error('financeRecurrenceInvalidLink');
            body.transaction_request_id = transactionId;
          } else if (action === 'confirm' && account && !account.archived) {
            transactionId = 'due-' + row.client_id + '-' + due;
            addLocalTransaction(row.kind, row.amount_toman, account.client_id, null, row.name, null, transactionId,
              new Date().toISOString(), false);
          } else throw new Error('validation_error');
          data.recurrenceHistory.unshift({ ...body, transaction_request_id: transactionId,
            linked: action === 'link', pending: Cloud.isConfigured() });
          action = 'confirm';
        }
      }
      if (Cloud.isConfigured()) data.pending.push({ type: 'recurrence-' + action, body });
      await save();
      snapshot = null;
      if (data === opened) { error = ''; refreshDebtReminders(); render(); await sync(); }
    } catch (e) {
      if (data === opened) {
        if (snapshot) Object.assign(data, JSON.parse(snapshot));
        error = e.message; render();
      }
    } finally { busy = false; }
  }

  function debtReminderSlots(day) {
    if (!data || owner !== currentOwner()) return [];
    const date = dateKey(day);
    return data.debts.filter(row => row.remind && row.remaining_toman > 0 && row.due_date === date).map(row => {
      const at = atTimeOn(day, '09:00');
      return { slot: `at|finance-debt|${row.client_id}|${date}|${at}`, kind: 'finance-debt',
        id: row.client_id, date, at, item: { title: t('financeDebtReminderTitle') },
        title: t('financeDebtReminderTitle'), body: t('financeDebtReminderBody') };
    });
  }

  function renderDebts(options) {
    const sharedRows = (window.FriendActivity?.list() || []).filter(r => r.kind === 'debt').map(r => `<div class="finance-budget"><strong>${escapeHtml(r.title)}</strong><small>${t(r.outgoing ? 'financeDebtKindreceivable' : 'financeDebtKinddebt')} · ${escapeHtml(FriendActivity.peer(r))}</small><span>${money(r.amount)}${r.done ? ' · ' + t('financeDebtSettled') : ''}</span></div>`).join('');
    const rows = sharedRows + data.debts.map(row => `<div class="finance-budget" data-debt-id="${escapeAttr(row.client_id)}">
      <strong>${escapeHtml(row.subject)}</strong>
      <small>${t('financeDebtKind' + row.kind)} · ${escapeHtml(row.person)}${row.due_date ? ' · ' + escapeHtml(row.due_date) : ''}</small>
      <span>${t('financeDebtPrincipal')} ${money(row.principal_toman)} · ${row.remaining_toman ? t('financeDebtRemaining') + ' ' + money(row.remaining_toman) : t('financeDebtSettled')}</span>
      ${row.settlements.length ? `<details><summary>${t('financeDebtHistory')}</summary><ul>${row.settlements.map(item =>
        `<li>${money(item.amount_toman)} · ${escapeHtml(new Date(item.occurred_at).toLocaleDateString(lang() === 'fa' ? 'fa-IR' : 'en-US'))}</li>`).join('')}</ul></details>` : ''}
      ${row.remaining_toman && options ? `<details><summary>${t('financeDebtSettle')}</summary>
        <label class="finance-field">${t('financeAmount')}<input class="finance-debt-settlement-amount" inputmode="numeric" value="${row.remaining_toman}"></label>
        <label class="finance-field">${t('financeAccount')}<select class="finance-debt-settlement-account">${options}</select></label>
        <button type="button" class="btn btn-primary" data-action="finance-settle-debt">${t('financeDebtSettle')}</button>
      </details>` : ''}
    </div>`).join('');
    const friends = debtFriends.map(friend => `<option value="${escapeAttr(friend.id)}">${escapeHtml(friend.name)}</option>`).join('');
    return `<div class="section-title">${t('financeDebts')}</div>
      ${rows ? `<div class="finance-budget-list">${rows}</div>` : `<div class="empty-hint">${t('financeNoDebts')}</div>`}
      <div class="finance-form">
        <label class="finance-field">${t('financeTransactionKind')}<select id="finance-debt-kind">
          ${['debt','receivable'].map(kind => `<option value="${kind}">${t('financeDebtKind' + kind)}</option>`).join('')}</select></label>
        ${friends ? `<label class="finance-field">${t('financeDebtFriend')}<select id="finance-debt-friend">
          <option value="">${t('financeChoose')}</option>${friends}</select></label>` : ''}
        <label class="finance-field">${t('financeDebtPerson')}<input id="finance-debt-person" maxlength="100"></label>
        <label class="finance-field">${t('financeDebtSubject')}<input id="finance-debt-subject" maxlength="160"></label>
        <label class="finance-field">${t('financeDebtPrincipal')}<input id="finance-debt-principal" inputmode="numeric"></label>
        <label class="finance-field">${t('financeDebtDue')}<input id="finance-debt-due" type="date"></label>
        <label class="finance-field"><input id="finance-debt-remind" type="checkbox">${t('financeDebtRemind')}</label>
        <button type="button" class="btn btn-primary" data-action="finance-add-debt">${t('financeAddDebt')}</button>
      </div>`;
  }

  function addLocalTransaction(kind, value, accountClientId, destinationClientId, note, categoryClientId, stableId,
    occurredAt = new Date().toISOString(), enqueue = true) {
    const kinds = enqueue ? ['opening','income','expense','transfer'] : ['debt_payment','debt_receipt','income','expense'];
    if (!kinds.includes(kind) || !value || !accountByClient(accountClientId)
      || (kind === 'transfer' && (!destinationClientId || destinationClientId === accountClientId || !accountByClient(destinationClientId))))
      throw new Error('validation_error');
    const category = categoryClientId ? categoryByClient(categoryClientId) : null;
    if (categoryClientId && (!category || category.kind !== kind || category.archived)) throw new Error('validation_error');
    const requestId = stableId || Cloud.uuid();
    const deltas = [[accountClientId, ['expense','transfer','debt_payment'].includes(kind) ? -value : value]];
    if (kind === 'transfer') deltas.push([destinationClientId, value]);
    for (const [id, delta] of deltas) {
      const balance = Number(accountByClient(id).balance_toman || 0) + delta;
      if (!Number.isSafeInteger(balance) || Math.abs(balance) > MAX_AMOUNT) throw new Error('balance_limit');
    }
    const wallet = data.accounts.reduce((sum, a) => sum + Number(a.balance_toman || 0), 0)
      + deltas.reduce((sum, pair) => sum + pair[1], 0);
    if (!Number.isSafeInteger(wallet) || Math.abs(wallet) > MAX_AMOUNT) {
      throw new Error('balance_limit');
    }
    const entries = deltas.map(([id, delta]) => localEntry(id, delta));
    data.transactions.unshift({ id: 'local:' + requestId, request_id: requestId, kind: kind,
      amount_toman: value, occurred_at: occurredAt, note: note, source_id: stableId || '',
      category_client_id: categoryClientId || null, category_id: category ? category.id : null,
      entries: entries });
    if (enqueue && Cloud.isConfigured()) data.pending.push({ type: 'transaction', body: {
      request_id: requestId, kind: kind, amount_toman: value, account_client_id: accountClientId,
      destination_client_id: destinationClientId, category_client_id: categoryClientId || null,
      note: note, source_id: stableId || '', occurred_at: occurredAt,
    }});
  }
  async function post(kind, rawAmount, accountClientId, destinationClientId, note, categoryClientId, stableId) {
    if (!data || busy) return;
    const value = amount(rawAmount);
    if (!value) { error = 'invalid_amount'; render(); return; }
    try {
      addLocalTransaction(kind, value, accountClientId, destinationClientId || null, String(note || '').slice(0, 2000), categoryClientId || null, stableId || null);
      error = '';
      await save(); render(); await sync(); return true;
    } catch (e) { error = ['validation_error','balance_limit'].includes(e.message) ? e.message : 'financeSaveError'; render(); return false; }
  }
  let savingsSaving = false;
  async function changeSavings(type, build) {
    if (!data || busy || savingsSaving) return;
    const current = data;
    savingsSaving = true;
    try {
      if (syncing) await syncing;
      if (data !== current) return;
      const goals = data.savingsGoals.slice(), movements = data.savingsMovements.slice();
      const pending = data.pending.slice();
      try {
        const body = build();
        if (body && Cloud.isConfigured()) data.pending.push({ type, body });
      } catch (e) {
        error = e.message; render(); return;
      }
      try {
        await save();
      } catch (e) {
        current.savingsGoals = goals;
        current.savingsMovements = movements;
        current.pending = pending;
        if (data === current) { error = 'financeSaveError'; render(); }
        return;
      }
      if (data === current) { error = ''; render(); await sync(); }
    } finally {
      savingsSaving = false;
    }
  }
  function createSavingsGoal(name, raw) {
    return changeSavings('savingsGoal', () => FinanceSavings.createGoal(data, Cloud.uuid(), name, amount(raw)));
  }
  function moveSavings(account, source, destination, raw) {
    return changeSavings('savingsMovement', () => FinanceSavings.createMovement(
      data, Cloud.uuid(), account, source, destination, amount(raw)));
  }
  function discardSavingsMovement() {
    return changeSavings(null, () => {
      const op = data.pending[0];
      if (op?.type !== 'savingsMovement' || !op.rejected) return;
      data.savingsMovements = data.savingsMovements.filter(move => move.request_id !== op.body.request_id);
      data.pending.shift();
    });
  }
  async function sync() {
    if (!data || !Cloud.isConfigured() || !Cloud.hasSession()) return;
    if (syncing) return syncing;
    const opened = data, startedOwner = owner;
    let retry = false;
    const active = () => data === opened && currentOwner() === startedOwner && Cloud.hasSession();
    const guarded = async work => {
      if (!active()) throw new Error('finance_locked');
      const result = await work();
      if (!active()) throw new Error('finance_locked');
      return result;
    };
    syncing = (async function () {
      try {
        while (active() && data.pending.length) {
          const op = data.pending[0];
          if (op.type === 'account') {
            const row = await guarded(() => Cloud.financeCreateAccount(op.body));
            const local = accountByClient(op.body.client_id);
            if (local) Object.assign(local, row);
          } else if (op.type === 'category') {
            const parent = op.body.parent_client_id ? categoryByClient(op.body.parent_client_id) : null;
            if (parent && String(parent.id).startsWith('local:')) throw new Error('financeCategoryPending');
            const row = await guarded(() => Cloud.financeCreateCategory({ client_id: op.body.client_id,
              name: op.body.name, kind: op.body.kind, parent_id: parent ? parent.id : null }));
            const local = categoryByClient(op.body.client_id);
            if (local) Object.assign(local, row);
          } else if (op.type === 'transaction') {
            const body = op.body;
            const source = accountByClient(body.account_client_id);
            const destination = body.destination_client_id ? accountByClient(body.destination_client_id) : null;
            if (!source || String(source.id).startsWith('local:') || (destination && String(destination.id).startsWith('local:')))
              throw new Error('financeAccountPending');
            const category = body.category_client_id ? categoryByClient(body.category_client_id) : null;
            if (category && String(category.id).startsWith('local:')) throw new Error('financeCategoryPending');
            await guarded(() => Cloud.financePostTransaction({ request_id: body.request_id, kind: body.kind,
              amount_toman: body.amount_toman, account_id: source.id,
              destination_id: destination ? destination.id : null, category_id: category ? category.id : null, note: body.note,
              occurred_at: body.occurred_at, source_id: body.source_id || '' }));
          } else if (op.type === 'budget') {
            const category = op.body.category_client_id ? categoryByClient(op.body.category_client_id) : null;
            if (category && String(category.id).startsWith('local:')) throw new Error('financeCategoryPending');
            await guarded(() => Cloud.financeCreateBudget({ client_id: op.body.client_id,
              name: op.body.name, amount_toman: op.body.amount_toman,
              category_id: category ? category.id : null, period: op.body.period,
              start_date: op.body.start_date, end_date: op.body.end_date,
              rollover: op.body.rollover }));
          } else if (op.type === 'debt') {
            const row = await guarded(() => Cloud.financeCreateDebt(op.body));
            if (debtByClient(op.body.client_id)) debtByClient(op.body.client_id).id = row.id;
          } else if (op.type === 'debt-settlement') {
            const body = op.body;
            const debt = debtByClient(body.debt_client_id);
            const account = accountByClient(body.account_client_id);
            if (!Number.isInteger(debt?.id) || !Number.isInteger(account?.id)) throw new Error('financeAccountPending');
            await guarded(() => Cloud.financeSettleDebt({ debt_id: debt.id, account_id: account.id, request_id: body.request_id,
              amount_toman: body.amount_toman, occurred_at: body.occurred_at }));
          } else if (op.type.startsWith('recurrence-')) {
            await guarded(() => FinanceRecurrences.syncOperation(op, accountByClient));
          } else if (op.type === 'savingsGoal') {
            const goal = await guarded(() => Cloud.financeCreateSavingsGoal(op.body));
            const local = data && FinanceSavings.byKey(data.savingsGoals, op.body.client_id);
            if (local) Object.assign(local, goal);
          } else if (op.type === 'savingsMovement') {
            try {
              await guarded(() => Cloud.financeMoveSavings(FinanceSavings.movementPayload(data, op.body)));
            } catch (e) {
              if (['savings_insufficient_free', 'savings_insufficient_reserved', 'savings_goal_not_found',
                'account_not_found', 'balance_limit', 'request_conflict'].includes(e.code || e.message)) {
                op.rejected = true;
                await save();
              }
              throw e;
            }
          } else throw new Error('invalid_finance_data');
          if (!active()) return;
          data.pending.shift();
          await save(); // Crash-safe: every successful request has a stable idempotency key.
        }
        const [remote, budgets, savings, debts, recurring] = await guarded(() => Promise.all([
          Cloud.financeState(), Cloud.financeBudgets(), Cloud.financeSavings(), Cloud.financeDebts(), Cloud.financeRecurrences()
        ]));
        if (data.pending.length) { retry = true; return; }
        data.accounts = remote.accounts;
        data.categories = remote.categories || [];
        data.transactions = remote.transactions;
        data.budgets = budgets.budgets || [];
        data.savingsGoals = savings.goals;
        data.savingsMovements = savings.movements;
        const previouslyReminded = data.debts.filter(row => row.remind).map(row => row.client_id);
        data.recurrences = recurring.schedules;
        data.recurrenceHistory = recurring.history;
        data.debts = debts.debts || [];
        await save();
        previouslyReminded.filter(id => !debtByClient(id)?.remind).forEach(id => forgetItemReminders('finance-debt', id));
        refreshDebtReminders();
        error = '';
      } catch (e) { if (active()) error = 'financeSyncError'; }
      render();
    })().finally(() => { syncing = null; if (retry && active()) sync(); });
    return syncing;
  }
  function renderDesk() {
    const uid = ensureOwner();
    if (!data) {
      if(!error){
        if(!busy) queueMicrotask(() => unlock());
        return '<section class="finance-desk" aria-busy="true"><div class="empty-hint">…</div></section>';
      }
      return `<section class="finance-desk">
        <div class="section-title">${t('financeDesktop')}</div>
        ${error ? `<p class="finance-error" role="alert">${t(error) || t('financeSaveError')}</p>` : ''}
        <button type="button" class="btn btn-primary" data-action="finance-unlock">${t('retryBtn')}</button>
      </section>`;
    }
    const accounts = data.accounts.filter(a => !a.archived);
    const selected = accounts.find(a => a.client_id === selectedAccount);
    const savingsSummary = FinanceSavings.totals(data);
    const balance = data.accounts.reduce((sum,a) => sum + Number(a.balance_toman || 0), 0);
    const options = accounts.map(a => `<option value="${escapeAttr(a.client_id)}">${escapeHtml(a.name)}</option>`).join('');
    const categories = data.categories.filter(c => !c.archived);
    const categoryOptions = categories.map(c => `<option value="${escapeAttr(c.client_id)}">${c.parent_id || c.parent_client_id ? '↳ ' : ''}${escapeHtml(categoryName(c))}</option>`).join('');
    const parentOptions = categories.filter(c => !c.parent_id && !c.parent_client_id)
      .map(c => `<option value="${escapeAttr(c.client_id)}">${escapeHtml(categoryName(c))}</option>`).join('');
    const expenseOptions = categories.filter(c => c.kind === 'expense')
      .map(c => `<option value="${escapeAttr(c.client_id)}">${escapeHtml(categoryName(c))}</option>`).join('');
    const today = FinanceBudgets.today();
    const budgetRows = data.budgets.map(b => {
      const period = b.periods ? b.periods[0] : FinanceBudgets.report(b, data.transactions, data.categories, today, 1)[0];
      const category = b.category_client_id ? categoryByClient(b.category_client_id) : categoryById(b.category_id);
      return `<div class="finance-budget"><strong>${escapeHtml(b.name)}</strong><small>${category ? escapeHtml(categoryName(category)) : t('financeAllExpenses')} · ${t('financePeriod'+b.period)}</small>
        <span>${period ? (period.status === 'total_limit' ? t('budget_total_limit') : `${money(period.spent_toman)} / ${money(period.limit_toman)} · ${t('financeBudget'+period.status)}`) : t('financeBudgetNotStarted')}</span></div>`;
    }).join('');
    const sms = smsState();
    const smsRows = sms?.drafts.map(draft => {
      const raw = Number(draft.amount), unit = draft.unit;
      const initial = unit === 'TOMAN' ? raw : unit === 'IRR' && raw % 10 === 0 ? raw / 10 : '';
      return `<div class="finance-sms-draft" data-sms-id="${escapeAttr(draft.id)}">
        <strong>${t(draft.direction === 'credit' ? 'financeTypeincome' : 'financeTypeexpense')}</strong>
        <small>${dig(raw.toLocaleString('en-US'))} ${t(unit === 'IRR' ? 'financeRial' : unit === 'TOMAN' ? 'financeToman' : 'financeUnknownUnit')}
          ${draft.accountLast4 ? ` · ${t('financeSmsAccount')} ${escapeHtml(draft.accountLast4)}` : ''}</small>
        <label class="finance-field">${t('financeAmount')}<input class="finance-sms-amount" type="text" inputmode="numeric" value="${initial}"></label>
        <label class="finance-field">${t('financeAccount')}<select class="finance-sms-account">${options}</select></label>
        <div class="finance-sms-actions"><button type="button" class="btn btn-primary" data-action="finance-sms-confirm">${t('financeSmsConfirm')}</button>
          <button type="button" class="btn btn-outline" data-action="finance-sms-dismiss">${t('financeSmsDismiss')}</button></div>
      </div>`;
    }).join('') || '';
    return `<section class="finance-desk">
      <div class="finance-wallet"><div class="finance-summary"><div class="finance-summary-copy"><span>${escapeHtml(selected ? selected.name : t('financeWallet'))}</span><strong>${money(selected ? selected.balance_toman : balance)}</strong></div>
        <button type="button" class="finance-accounts-toggle" data-action="finance-toggle-accounts" aria-label="${t('financeAccounts')}" aria-expanded="${accountsExpanded}" aria-controls="finance-accounts"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg></button></div>
      <div id="finance-accounts" ${accountsExpanded ? '' : 'hidden'}>
      <button type="button" class="finance-wallet-total finance-account-child" data-action="finance-select-account" data-id="">${t('financeWallet')}</button>
      ${accounts.map(a => {
        const reserved = savingsSummary.accountTotals.get(FinanceSavings.key(a)) || 0;
        const free = a.balance_toman - reserved;
        return `<button type="button" class="finance-account finance-account-child" data-action="finance-select-account" data-id="${escapeAttr(a.client_id)}"><span>${escapeHtml(a.name)}</span><small>${t('financeKind'+a.kind)}</small><b>${money(a.balance_toman)}</b>
          <small>${t('financeSavingsFree')} · ${money(free)}<br>${t('financeSavingsReserved')} · ${money(reserved)}</small>
          ${reserved > 0 && free < 0 ? `<small class="finance-reservation-warning" role="status">${t('financeSavingsOverspent')}</small>` : ''}</button>`;
      }).join('')}
      <div class="finance-account-child finance-account-add-row"><button type="button" class="finance-account-add" data-action="finance-open-account" aria-label="${t('financeAddAccount')}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg></button></div>
      </div></div>
      ${data.pending.length ? `<p class="finance-hint">${t('financePending')}: ${dig(data.pending.length)}</p>` : ''}
      ${error ? `<p class="finance-error" role="alert">${t(error) || t('financeSaveError')}</p>` : ''}
      <div class="section-title">${t('financeCategories')}</div>
      <div class="finance-category-list">${categories.map(c => `<span class="finance-category">${c.parent_id || c.parent_client_id ? '↳ ' : ''}${escapeHtml(categoryName(c))} · ${t('financeType'+c.kind)}</span>`).join('')}</div>
      <div class="finance-form"><strong>${t('financeAddCategory')}</strong>
        <label class="finance-field">${t('financeName')}<input id="finance-category-name" maxlength="100"></label>
        <label class="finance-field">${t('financeCategoryKind')}<select id="finance-category-kind">${['expense','income'].map(k => `<option value="${k}">${t('financeType'+k)}</option>`).join('')}</select></label>
        <label class="finance-field">${t('financeParentCategory')}<select id="finance-parent-category"><option value="">${t('financeNoParent')}</option>${parentOptions}</select></label>
        <button type="button" class="btn btn-primary" data-action="finance-add-category">${t('financeAddCategory')}</button>
      </div>
      <div class="section-title">${t('financeBudgets')}</div>
      ${Cloud.isConfigured() && data.pending.length ? `<p class="finance-hint">${t('financeBudgetPendingHint')}</p>` : ''}
      ${data.budgets.length ? `<div class="finance-budget-list">${budgetRows}</div>` : `<div class="empty-hint">${t('financeNoBudgets')}</div>`}
      <div class="finance-form"><strong>${t('financeAddBudget')}</strong>
        <label class="finance-field">${t('financeName')}<input id="finance-budget-name" maxlength="100"></label>
        <label class="finance-field">${t('financeAmount')}<input id="finance-budget-amount" type="text" inputmode="numeric"></label>
        <label class="finance-field">${t('financeCategory')}<select id="finance-budget-category"><option value="">${t('financeAllExpenses')}</option>${expenseOptions}</select></label>
        <label class="finance-field">${t('financeBudgetPeriod')}<select id="finance-budget-period">${['weekly','monthly','custom'].map(k => `<option value="${k}">${t('financePeriod'+k)}</option>`).join('')}</select></label>
        <label class="finance-field">${t('financeBudgetStart')}<input id="finance-budget-start" type="date" value="${today}"></label>
        <label class="finance-field">${t('financeBudgetEnd')}<input id="finance-budget-end" type="date"></label>
        <label class="finance-field"><input id="finance-budget-rollover" type="checkbox">${t('financeBudgetRollover')}</label>
        <button type="button" class="btn btn-primary" data-action="finance-add-budget">${t('financeAddBudget')}</button>
      </div>
      ${renderDebts(options)}
      ${data.pending[0]?.type === 'savingsMovement' && data.pending[0].rejected ? `<div class="finance-form">
        <p class="finance-error" role="alert">${t('financeSavingsSyncConflict')}</p>
        <button type="button" class="btn btn-outline" data-action="finance-savings-discard">${t('financeSavingsDiscard')}</button>
      </div>` : ''}
      ${FinanceSavings.render(data, money, savingsSummary)}
      ${FinanceRecurrences.renderDesk(data, options, money, scheduleAccount)}
      ${sms ? `<div class="section-title">${t('financeSmsTitle')}</div>
        <p class="finance-hint">${t('financeSmsPrivacy')}</p>
        ${sms.status === 'disabled' || sms.status === 'denied' ? `<button type="button" class="btn btn-outline" data-action="finance-sms-enable">${t('financeSmsEnable')}</button>` : ''}
        ${sms.status === 'enabled' ? `<button type="button" class="btn btn-outline" data-action="finance-sms-disable">${t('financeSmsDisable')}</button>
          ${smsRows || `<div class="empty-hint">${t('financeSmsNoDrafts')}</div>`}` : ''}
        ${sms.status === 'other-account' ? `<p class="finance-hint">${t('financeSmsOtherAccount')}</p>` : ''}` : ''}
      ${accounts.length ? `<div class="finance-form"><strong>${t('financeAddTransaction')}</strong>
        <label class="finance-field">${t('financeTransactionKind')}<select id="finance-kind">${['income','expense','transfer'].map(k => `<option value="${k}">${t('financeType'+k)}</option>`).join('')}</select></label>
        <label class="finance-field">${t('financeAmount')}<input id="finance-amount" type="text" inputmode="numeric"></label>
        <label class="finance-field">${t('financeAccount')}<select id="finance-source">${options}</select></label>
        <label class="finance-field">${t('financeDestination')}<select id="finance-destination"><option value="">${t('financeChoose')}</option>${options}</select></label>
        <label class="finance-field">${t('financeCategory')}<select id="finance-transaction-category"><option value="">${t('financeNoCategory')}</option>${categoryOptions}</select></label>
        <label class="finance-field">${t('financeNote')}<input id="finance-note" maxlength="2000"></label>
        <button type="button" class="btn btn-primary" data-action="finance-post">${t('financeSaveTransaction')}</button>
      </div>` : ''}
      <div class="section-title">${t('financeTransactions')}</div>
      ${data.transactions.length ? `<div class="finance-transaction-list">${data.transactions.slice(0,50).map(row => `<div class="finance-transaction"><span>${t('financeType'+row.kind)}${row.category_id || row.category_client_id ? ` · ${escapeHtml(categoryName(row.category_client_id ? categoryByClient(row.category_client_id) : categoryById(row.category_id)))}` : ''}${row.note ? ` · ${escapeHtml(row.note)}` : ''}</span><b>${money(row.amount_toman)}</b><small>${escapeHtml(new Date(row.occurred_at).toLocaleDateString(lang() === 'fa' ? 'fa-IR' : 'en-US'))}</small></div>`).join('')}</div>` : `<div class="empty-hint">${t('financeNoTransactions')}</div>`}
    </section>`;
  }
  window.addEventListener('online', () => { if (data) sync(); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden && data) sync(); });
  window.toojibeeFinanceSmsChanged = function () { if (data) render(); };
  return { renderDesk: renderDesk, unlock: unlock, lock: lock, createAccount: createAccount, createCategory: createCategory, createBudget: createBudget,
    toggleAccounts, selectAccount, openAccountDialog, closeAccountDialog,
    post: post, sync: sync, amount: amount, smsSetEnabled: smsSetEnabled,
    createDebt, settleDebt, debtReminderSlots, recurrenceAction,
    recurrenceReminderSlots: day => data && owner === currentOwner() ? FinanceRecurrences.reminderSlots(day, data) : [],
    smsDismiss: smsDismiss, smsConfirm: smsConfirm,
    createSavingsGoal, moveSavings, discardSavingsMovement };
})();
