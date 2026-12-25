/* Bilateral records stay outside the personal planning document. */
window.FriendActivity = (() => {
  let records = [], account = null, revision = 0, loading = null;
  const owner = () => state.guest ? '' : String(state.profile.userId || 'demo');
  const local = () => !Cloud.isConfigured();
  const storageKey = id => 'toojibee-friend-demo:' + id;
  const visibilityByOwner = new Map();
  function clearAccount(id){
    visibilityByOwner.delete(id);
    if(account===id){ records=[]; account=null; revision++; loading=null; }
  }
  function hiddenSources(){
    const id = owner();
    if(!visibilityByOwner.has(id)){
      let saved;
      try { saved = JSON.parse(localStorage.getItem('toojibee-shared-hidden:' + id)); } catch (_) {}
      visibilityByOwner.set(id, new Set(Array.isArray(saved) ? saved : []));
    }
    return visibilityByOwner.get(id);
  }
  function hidden(kind, id){ return hiddenSources().has(kind + ':' + id); }
  function visibilityLabel(kind, id){ return t(hidden(kind,id) ? 'sharedShowOnDesk' : 'sharedHideOnDesk'); }
  function toggleHidden(kind, id){
    if(!owner()) return;
    const sources = hiddenSources(), key = kind + ':' + id;
    if(!sources.delete(key)) sources.add(key);
    try { localStorage.setItem('toojibee-shared-hidden:' + owner(), JSON.stringify([...sources])); } catch (_) {}
    render();
  }
  function itemVisibility(item){
    if(item.friendActivity) return ['friend-item',item.activityId];
    if(item.groupId) return ['group-item',item.id];
    return null;
  }
  function itemHidden(item){
    const key = itemVisibility(item);
    return !!key && hidden(...key);
  }
  function itemVisibilityLabel(item){ return t(itemHidden(item) ? 'sharedShowOnDesk' : 'sharedHideOnDesk'); }
  function toggleItemHidden(item){
    const key = itemVisibility(item);
    if(key && (item.friendActivity || !groupItemEditable(item))) toggleHidden(...key);
  }
  function visibilityButton(item, kind, fromPopup = false){
    const isHidden = itemHidden(item);
    return `<button type="button" class="btn btn-outline" data-action="shared-item-visibility" data-type="${kind}" data-id="${escapeAttr(item.id)}" ${fromPopup?'data-close-details':''}>${isHidden?ICONS.eye:ICONS.eyeOff}<span>${escapeHtml(itemVisibilityLabel(item))}</span></button>`;
  }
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
  function readLocal(id) {
    try { const rows=JSON.parse(localStorage.getItem(storageKey(id))); return Array.isArray(rows)?rows:[]; } catch (_) { return []; }
  }
  function storeLocalPair(id,row) {
    const next=[row,...records.filter(r=>String(r.id)!==String(row.id))];
    const peerId=row.outgoing?row.recipientId:row.senderId;
    if(peerId){
      const mirrored={...row,outgoing:!row.outgoing,friendId:id,friendName:row.outgoing?row.senderName:row.recipientName};
      const key=storageKey(peerId), previous=localStorage.getItem(key);
      localStorage.setItem(key,JSON.stringify([mirrored,...readLocal(peerId).filter(r=>String(r.id)!==String(row.id))]));
      try { localStorage.setItem(storageKey(id),JSON.stringify(next)); }
      catch(error){ if(previous==null)localStorage.removeItem(key);else localStorage.setItem(key,previous);throw error; }
    }else localStorage.setItem(storageKey(id),JSON.stringify(next));
    return next;
  }
  function localFinanceRows() {
    if(!local())return [];
    return list().filter(r=>r.kind==='debt'&&r.debtStatus==='accepted').map(r=>({
      client_id:'peer-'+r.id,id:'local:peer-'+r.id,
      kind:(r.debtDirection==='sender')===!!r.outgoing?'debt':'receivable',
      person:peer(r),friend_id:r.friendId,subject:r.title,principal_toman:r.amount,remaining_toman:r.amount,
      due_date:r.date||null,remind:false,settlements:[]
    }));
  }
  function changed() {
    revision++;
    document.dispatchEvent(new Event('friend-activities-changed'));
    if (!document.activeElement?.closest('input,textarea,select') && !state.popupOpen) render();
  }
  async function refresh() {
    const id = selectAccount(), version = revision;
    if (!id) return;
    if(local()){
      const cached=readLocal(id);
      if(JSON.stringify(cached)!==JSON.stringify(records)){records=cached;changed();}
      return;
    }
    if (!Cloud.hasSession()) return;
    if (loading) return loading;
    const pending = Cloud.friendActivities().then(rows => {
      if (owner() === id && version === revision && Array.isArray(rows) && JSON.stringify(rows) !== JSON.stringify(records)) {
        const approved=rows.some(r=>r.kind==='debt'&&r.debtStatus==='accepted'&&!records.some(old=>old.id===r.id&&old.debtStatus==='accepted'));
        records = rows; changed();
        if(approved&&typeof FinanceDesk!=='undefined')FinanceDesk.sync();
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
      if(existing?.kind==='debt'){
        if(existing.outgoing)throw new Error('forbidden');
        if(!['accept','reject'].includes(body.decision)||Object.keys(body).length!==1)throw new Error('invalid_activity');
        const status=body.decision==='accept'?'accepted':'rejected';
        if(existing.debtStatus&& !['pending',status].includes(existing.debtStatus))throw new Error('decision_conflict');
        row={...existing,debtStatus:status,done:false};
      }else if(!existing&&body.kind==='debt'){
        const friend=state.connections.find(c=>String(c.id)===String(body.friendId)&&c.status==='accepted');
        if(!friend)throw new Error('not_found');
        if(!Number.isSafeInteger(body.amount)||body.amount<=0||!body.title?.trim()||body.title.length>160||!['sender','recipient'].includes(body.debtDirection||'recipient'))throw new Error('validation_error');
        const replay=records.find(r=>r.outgoing&&r.clientId===body.clientId);
        if(replay){
          if(['kind','friendId','title','amount','date','debtDirection'].some(k=>(replay[k]||'')!==(body[k]||(k==='debtDirection'?'recipient':''))))throw new Error('idempotency_conflict');
          return replay;
        }
        row={...body,id:body.clientId,outgoing:true,done:false,debtStatus:'pending',debtDirection:body.debtDirection||'recipient',
          senderId:id,recipientId:String(friend.id),senderName:state.profile.username||state.profile.name||id,recipientName:friend.username||friend.name||friend.id,friendName:friend.username||friend.name||friend.id,createdAt:new Date().toISOString()};
      }else{
      const friend = !existing && state.connections.find(c=>String(c.id)===String(body.friendId) && c.status==='accepted');
      row = existing ? { ...existing, done: body.done } : { ...body, id: body.clientId, outgoing: true, done: false,
        ...(friend ? {senderId:id,recipientId:String(friend.id),senderName:state.profile.username||state.profile.name||id,
          recipientName:friend.username||friend.name||friend.id,friendName:friend.username||friend.name||friend.id} : {}),
        completedDates: [], createdAt: new Date().toISOString() };
      if (existing?.kind === 'habit') {
        const days = new Set(existing.completedDates || []), key = body.date || dateKey(today);
        if (body.done) days.add(key); else days.delete(key);
        row.completedDates = [...days];
      }
      }
    } else {
      row = existing ? await Cloud.updateFriendActivity(existing.id, body) : await Cloud.createFriendActivity(body);
    }
    if (owner() !== id) return;
    const next = local()?storeLocalPair(id,row):[row, ...records.filter(r => String(r.id) !== String(row.id))];
    records = next; changed();
    if(row.kind==='debt'&&row.debtStatus==='accepted'&&!local()&&typeof FinanceDesk!=='undefined') await FinanceDesk.sync();
    return row;
  }
  function create(body) { return save({ ...body, amount: body.amount || 0, clientId: body.clientId || uid() }); }
  function update(id, body) {
    const existing = list().find(r => String(r.id) === String(id));
    if (!existing) return Promise.reject(new Error('missing_activity'));
    return save(body, existing);
  }
  function asItem(r){
    const start = r.date || r.createdAt.slice(0,10);
    const activityId = r.activityId ?? r.id;
    return {...r, ...(r.kind==='habit'?{startDate:start, completedDates:r.completedDates || [], recurrence:{mode:'interval',interval:1,weekdays:[]},goal:{period:'daily',target:1}}:{}),
      friendActivity:true,id:'friend-'+activityId,activityId,pinned:false};
  }
  function find(kind, id){
    const row = list().find(r => r.kind === kind && 'friend-'+r.id === id);
    return row ? asItem(row) : null;
  }
  function forDate(kind, day) {
    return list().filter(r => {
      if(r.kind !== kind || hidden('friend-item',r.id)) return false;
      const start = r.date || r.createdAt.slice(0, 10);
      return kind === 'habit' ? start <= day : start === day;
    }).map(asItem);
  }
  function peer(r) { return state.connections.find(c => String(c.id) === String(r.friendId))?.name || r.friendName || t('connections'); }
  function sourceBadge(r){ return `<span class="group-tag">${escapeHtml(peer(r))}</span>`; }
  function completionButton(r, day){
    const habit = r.kind === 'habit';
    const done = habit ? (r.completedDates || []).includes(day) : r.done;
    return `<button type="button" class="checkbox ${habit?'square':''} ${done?'checked':''}" data-desk-friend-tick="${escapeAttr(r.activityId)}" data-day="${escapeAttr(day)}" aria-pressed="${!!done}" aria-label="${escapeAttr(r.title)}">${done?ICONS.check:''}</button>`;
  }
  function row(r, day, showSource = true) {
    if(r.kind==='habit') return habitRow(asItem(r),parseDateKey(day),showSource?'items':'friend');
    const title=escapeHtml(r.title);
    const source=showSource ? sourceBadge(r) : '';
    const schedule=showSource ? '' : sharedThreadDateHtml(r);
    if(r.kind==='event'){
      const date=r.date?escapeHtml(formatDateLabel(r.date)):'';
      return `<details class="event-card occasion-card user-event-card friend-activity-card"><summary class="occasion-row occasion-open"><span class="occasion-name">${title}${source}</span>${schedule}</summary><div class="occasion-details"><p class="occasion-description expanded">${t('detailsNoDescription')}</p>${date?`<p class="occasion-details-date">${date}</p>`:''}<div class="occasion-detail-actions">${visibilityButton(asItem(r),'event')}</div></div></details>`;
    }
    return `<div class="item-card task-row friend-activity-card ${r.done?'done':''}">${completionButton(r,day)}<button type="button" class="item-title" data-action="view-item" data-type="${r.kind}" data-id="${escapeAttr('friend-'+r.activityId)}" data-date="${escapeAttr(day)}">${title}${source}</button>${schedule}</div>`;
  }
  document.addEventListener('click', async event => {
    const button = event.target.closest('[data-desk-friend-tick]');
    if (!button || button.disabled) return;
    button.disabled = true;
    try {
      const item = list().find(r => String(r.id) === button.dataset.deskFriendTick);
      const patch = { done: button.getAttribute('aria-pressed') !== 'true' };
      if (item?.kind === 'habit') {
        const day = button.dataset.day;
        if(day > dateKey(today) || day < asItem(item).startDate){ showToast(t('futureNotYet')); return; }
        patch.date = day;
      }
      await update(button.dataset.deskFriendTick, patch);
    } catch (_) { showToast(t('saveFailed')); }
    finally { button.disabled = false; }
  });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
  window.addEventListener('online', refresh);
  setInterval(() => { if (!document.hidden) refresh(); }, 60000);
  return { list, create, update, refresh, find, forDate, row, peer, sourceBadge, completionButton, clearAccount, localFinanceRows, hidden, visibilityLabel, toggleHidden,
    itemHidden, itemVisibilityLabel, toggleItemHidden, visibilityButton };
})();
