/* Savings reservations are metadata over account funds. Each immutable movement
   records the account and both sides, so a transfer has one history entry. */
const FinanceSavings = (function () {
  'use strict';
  const limit = 9000000000000000;

  function key(row) { return row.client_id || String(row.id); }
  function byKey(rows, value) { return rows.find(row => key(row) === value); }
  function reference(rows, move, field) {
    return move[field + '_client_id']
      ? byKey(rows, move[field + '_client_id'])
      : rows.find(row => row.id === move[field + '_id']);
  }
  function totals(data) {
    const accountTotals = new Map(), goalTotals = new Map(), allocations = new Map();
    const add = (map, id, delta) => map.set(id, (map.get(id) || 0) + delta);
    for (const move of data.savingsMovements.slice().reverse()) {
      const account = reference(data.accounts, move, 'account');
      const source = reference(data.savingsGoals, move, 'source_goal');
      const destination = reference(data.savingsGoals, move, 'destination_goal');
      if (!account) continue;
      const accountKey = key(account);
      if (!allocations.has(accountKey)) allocations.set(accountKey, new Map());
      const perGoal = allocations.get(accountKey);
      if (source) {
        add(perGoal, key(source), -move.amount_toman);
        add(goalTotals, key(source), -move.amount_toman);
      }
      if (destination) {
        add(perGoal, key(destination), move.amount_toman);
        add(goalTotals, key(destination), move.amount_toman);
      }
      if (!source || !destination) add(accountTotals, accountKey, source ? -move.amount_toman : move.amount_toman);
    }
    return { accountTotals, goalTotals, allocations };
  }
  function createGoal(data, clientId, name, target) {
    name = String(name || '').trim();
    if (!name || name.length > 100) throw new Error('validation_error');
    if (!target) throw new Error('invalid_amount');
    const body = { client_id: clientId, name: name, target_toman: target };
    data.savingsGoals.push({ id: 'local:' + clientId, ...body });
    return body;
  }
  function createMovement(data, requestId, accountKey, sourceKey, destinationKey, amount) {
    if (!amount) throw new Error('invalid_amount');
    const account = byKey(data.accounts, accountKey);
    const source = byKey(data.savingsGoals, sourceKey);
    const destination = byKey(data.savingsGoals, destinationKey);
    if (!account || account.archived || sourceKey === destinationKey ||
      (sourceKey && !source) || (destinationKey && !destination)) throw new Error('validation_error');
    const summary = totals(data);
    const onAccount = summary.allocations.get(accountKey);
    if (source && (onAccount?.get(sourceKey) || 0) < amount) throw new Error('savings_insufficient_reserved');
    if (!source && account.balance_toman - (summary.accountTotals.get(accountKey) || 0) < amount)
      throw new Error('savings_insufficient_free');
    if (destination && (summary.goalTotals.get(destinationKey) || 0) + amount > limit) throw new Error('balance_limit');
    const body = {
      request_id: requestId, amount_toman: amount,
      account_client_id: account.client_id || null, account_id: account.client_id ? null : account.id,
      source_goal_client_id: source?.client_id || null,
      destination_goal_client_id: destination?.client_id || null,
    };
    data.savingsMovements.unshift({ ...body, created_at: new Date().toISOString() });
    return body;
  }
  function movementPayload(data, body) {
    const account = reference(data.accounts, body, 'account');
    const source = reference(data.savingsGoals, body, 'source_goal');
    const destination = reference(data.savingsGoals, body, 'destination_goal');
    if (!account || typeof account.id !== 'number') throw new Error('financeAccountPending');
    if ((body.source_goal_client_id && typeof source?.id !== 'number') ||
        (body.destination_goal_client_id && typeof destination?.id !== 'number')) throw new Error('savings_goal_not_found');
    return { request_id: body.request_id, amount_toman: body.amount_toman, account_id: account.id,
      source_goal_id: source?.id || null, destination_goal_id: destination?.id || null };
  }

  function render(data, money, summary) {
    const accounts = data.accounts.filter(account => !account.archived);
    const goals = data.savingsGoals;
    const options = goals.map(goal => `<option value="${escapeAttr(key(goal))}">${escapeHtml(goal.name)}</option>`).join('');
    const goalRows = goals.map(goal => {
      const goalKey = key(goal);
      const rows = accounts.map(account => {
        const reserved = summary.allocations.get(key(account))?.get(goalKey) || 0;
        return reserved ? `<small>${escapeHtml(account.name)} · ${money(reserved)}</small>` : '';
      }).join('');
      return `<div class="finance-budget"><strong>${escapeHtml(goal.name)}</strong>
        <span>${money(summary.goalTotals.get(goalKey))} / ${money(goal.target_toman)}</span>${rows}</div>`;
    }).join('');
    const history = data.savingsMovements.map(move => {
      const account = reference(data.accounts, move, 'account');
      const source = reference(goals, move, 'source_goal');
      const destination = reference(goals, move, 'destination_goal');
      return `<div class="finance-transaction">
        <span>${escapeHtml(source ? source.name : t('financeSavingsFree'))} → ${escapeHtml(destination ? destination.name : t('financeSavingsFree'))}</span>
        <b>${money(move.amount_toman)}</b>
        <small>${escapeHtml(account?.name || '')} · ${escapeHtml(new Date(move.created_at).toLocaleDateString(lang() === 'fa' ? 'fa-IR' : 'en-US'))}</small></div>`;
    }).join('');
    return `<div class="section-title">${t('financeSavingsGoals')}</div>
      ${goalRows ? `<div class="finance-budget-list">${goalRows}</div>` : `<div class="empty-hint">${t('financeSavingsEmpty')}</div>`}
      <div class="finance-form"><strong>${t('financeSavingsAdd')}</strong>
        <label class="finance-field">${t('financeName')}<input id="finance-savings-name" maxlength="100"></label>
        <label class="finance-field">${t('financeSavingsTarget')}<input id="finance-savings-target" type="text" inputmode="numeric"></label>
        <button type="button" class="btn btn-primary" data-action="finance-savings-add">${t('financeSavingsAdd')}</button>
      </div>
      ${goals.length && accounts.length ? `<div class="finance-form">
        <strong>${t('financeSavingsMove')}</strong>
        <p class="finance-hint">${t('financeSavingsMoveHint')}</p>
        <label class="finance-field">${t('financeAccount')}<select id="finance-savings-account">
          ${accounts.map(account => `<option value="${escapeAttr(key(account))}">${escapeHtml(account.name)}</option>`).join('')}</select></label>
        <label class="finance-field">${t('financeSavingsFrom')}<select id="finance-savings-from">
          <option value="">${t('financeSavingsFree')}</option>${options}</select></label>
        <label class="finance-field">${t('financeSavingsTo')}<select id="finance-savings-to">
          ${options}<option value="">${t('financeSavingsFree')}</option></select></label>
        <label class="finance-field">${t('financeAmount')}<input id="finance-savings-amount" type="text" inputmode="numeric"></label>
        <button type="button" class="btn btn-primary" data-action="finance-savings-move">${t('financeSavingsMove')}</button>
      </div>` : ''}
      ${history ? `<details><summary>${t('financeSavingsHistory')}</summary><div class="finance-transaction-list">${history}</div></details>` : ''}`;
  }

  return { key, byKey, totals, createGoal, createMovement, movementPayload, render };
})();
