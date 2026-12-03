/* Bilateral records stay outside the personal planning document. */
window.FriendActivity = (() => {
  let records = [], account = null, revision = 0, loading = null;
  const owner = () => state.guest ? '' : String(state.profile.userId || 'demo');
  const local = () => !Cloud.isConfigured();
  const storageKey = id => 'toojibee-friend-demo:' + id;
  function selectAccount() {
    const id = owner();
    if (account !== id) {
      account = id; records = []; loading = null; revision++;
      if (id && local()) {
        try { const cached = JSON.parse(localStorage.getItem(storageKey(id))); records = Array.isArray(cached) ? cached : []; } catch (_) { records = []; }
      }
    }
    return id;
  }
  function list() { selectAccount(); return records; }
  function changed() {
    revision++;
    document.dispatchEvent(new Event('friend-activities-changed'));
    if (!document.activeElement?.closest('input,textarea,select') && !state.popupOpen) render();
  }
  async function refresh() {
    const id = selectAccount(), version = revision;
    if (!id || local() || !Cloud.hasSession()) return;
    if (loading) return loading;
    const pending = Cloud.friendActivities().then(rows => {
      if (owner() === id && version === revision && Array.isArray(rows) && JSON.stringify(rows) !== JSON.stringify(records)) {
        records = rows; changed();
      }
    }).catch(() => {}).finally(() => { if (loading === pending) loading = null; });
    loading = pending;
    return pending;
  }
  async function save(body, existing) {
    const id = selectAccount();
    if (!id) throw new Error('signed_out');
    let row;
    if (local()) {
      row = existing ? { ...existing, done: body.done } : { ...body, id: body.clientId, outgoing: true, done: false, completedDates: [], createdAt: new Date().toISOString() };
      if (existing?.kind === 'habit') {
        const days = new Set(existing.completedDates), key = body.date || dateKey(today);
        if (body.done) days.add(key); else days.delete(key);
        row.completedDates = [...days];
      }
    } else {
      row = existing ? await Cloud.updateFriendActivity(existing.id, body) : await Cloud.createFriendActivity(body);
    }
    if (owner() !== id) return;
    const next = [row, ...records.filter(r => String(r.id) !== String(row.id))];
    if (local()) localStorage.setItem(storageKey(id), JSON.stringify(next));
    records = next; changed();
    return row;
  }
  function create(body) { return save({ ...body, amount: body.amount || 0, clientId: body.clientId || uid() }); }
  function update(id, body) {
    const existing = list().find(r => String(r.id) === String(id));
    if (!existing) return Promise.reject(new Error('missing_activity'));
    return save(body, existing);
  }
  function forDate(kind, day) {
    return list().filter(r => {
      const start = r.date || r.createdAt.slice(0, 10);
      return r.kind === kind && (kind === 'habit' ? start <= day : start === day);
    }).map(r => ({ ...r, friendActivity: true, id: 'friend-' + r.id, activityId: r.id, pinned: false }));
  }
  function peer(r) { return state.connections.find(c => String(c.id) === String(r.friendId))?.name || r.friendName || t('connections'); }
  function row(r, day) {
    const done = r.kind === 'habit' ? (r.completedDates || []).includes(day) : r.done;
    const toggle = r.kind === 'event' ? '' : `<button type="button" class="checkbox ${done ? 'checked' : ''}" data-desk-friend-tick="${escapeAttr(r.activityId)}" data-day="${escapeAttr(day)}" aria-pressed="${!!done}" aria-label="${escapeAttr(r.title)}">${done ? ICONS.check : ''}</button>`;
    return `<div class="item-card">${toggle}<div><p class="item-title">${escapeHtml(r.title)}</p><small>${escapeHtml(peer(r))}</small></div></div>`;
  }
  document.addEventListener('click', async event => {
    const button = event.target.closest('[data-desk-friend-tick]');
    if (!button || button.disabled) return;
    button.disabled = true;
    try {
      const item = list().find(r => String(r.id) === button.dataset.deskFriendTick);
      const patch = { done: button.getAttribute('aria-pressed') !== 'true' };
      if (item?.kind === 'habit') patch.date = button.dataset.day;
      await update(button.dataset.deskFriendTick, patch);
    } catch (_) { showToast(t('saveFailed')); }
    finally { button.disabled = false; }
  });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
  window.addEventListener('online', refresh);
  setInterval(() => { if (!document.hidden) refresh(); }, 60000);
  return { list, create, update, refresh, forDate, row, peer };
})();
