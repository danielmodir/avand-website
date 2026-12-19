/* Group proposals are social records. Only explicit recipient acceptance adds
   an agreed debt; creating a bill never records an account transaction. */
window.GroupSplits = (() => {
  let account = null, records = [], generation = 0, revision = 0;
  const pending = new Map();
  const local = () => !Cloud.isConfigured();
  const owner = () => state.guest ? '' : String(state.profile.userId || 'demo');
  const storageKey = id => 'toojibee-group-splits-demo:' + id;
  function read(id) { try { const rows = JSON.parse(localStorage.getItem(storageKey(id))); return Array.isArray(rows) ? rows : []; } catch (_) { return []; } }
  function select() {
    const id = owner();
    if(id !== account) { account = id; records = id && local() ? read(id) : []; generation++; pending.clear(); }
    else if(id && local()) records = read(id);
    return id;
  }
  function list(gid) { select(); return records.filter(r => !gid || String(r.groupId) === String(gid)); }
  function changed() {
    document.dispatchEvent(new Event('group-splits-changed'));
    // Finance, Profile widgets and an open friend thread all read the same
    // agreed-obligation projection. Preserve an in-progress editor's focus.
    if(typeof render === 'function' && !document.activeElement?.closest('input,textarea,select') && !state.popupOpen) render();
    else if(typeof refreshGroupView === 'function') refreshGroupView();
  }
  function publish(row) {
    // Mirror pending proposals, never a forged acceptance, for another local
    // account to review when that account actually opens the demo.
    const ids = [...new Set(row.shares.map(s => s.recipientId))];
    const backups = [];
    try {
      for(const id of ids) {
        const key = storageKey(id); backups.push([key, localStorage.getItem(key)]);
        localStorage.setItem(key, JSON.stringify([row, ...read(id).filter(r => r.id !== row.id)]));
      }
    } catch(error) {
      for(const [key, value] of backups) { if(value === null) localStorage.removeItem(key); else localStorage.setItem(key,value); }
      throw error;
    }
    records = read(account);
  }
  function equalShares(amount, members) {
    const ids = [...new Set(members.map(String))].sort();
    if(!Number.isSafeInteger(amount) || amount > 9000000000000000 || ids.length < 2 || ids.length > 30 || ids.length !== members.length || amount < ids.length) throw new Error('validation_error');
    const base = Math.floor(amount / ids.length), remainder = amount % ids.length;
    return ids.map((id,i) => ({recipientId:id, amount:base + (i < remainder ? 1 : 0)}));
  }
  function group(gid) {
    const g = groupById(gid);
    if(!g || !g.members.some(m => m.me)) throw new Error('not_found');
    return g;
  }
  function memberId(m) { return local() && m.me ? owner() : String(m.id); }
  function isMe(g, id) { return !!g?.members.some(m => m.me && memberId(m) === String(id)); }
  async function create(gid, body) {
    const id = select(), version = generation, g = group(gid);
    const payerId = memberId(g.members.find(m => m.me));
    if(!id) throw new Error('signed_out');
    const title = String(body.title || '').trim(), clientId = body.clientId || uid();
    if(!title || [...title].length > 160 || !/^[A-Za-z0-9_-]{1,80}$/.test(clientId)) throw new Error('validation_error');
    const parts = equalShares(body.amount, body.members);
    if(!parts.some(p => p.recipientId === payerId) || parts.some(p => !g.members.some(m => memberId(m) === p.recipientId))) throw new Error('not_found');
    let row;
    if(local()) {
      const old = records.find(r => r.groupId === gid && r.senderId === id && r.clientId === clientId);
      if(old) {
        if(old.title !== title || old.amount !== body.amount || JSON.stringify(old.shares.map(s => s.recipientId)) !== JSON.stringify(parts.map(s => s.recipientId))) throw new Error('idempotency_conflict');
        return old;
      }
      if(list(gid).length >= 500) throw new Error('too_many_items');
      row = {id:clientId,clientId,groupId:gid,senderId:id,title,amount:body.amount,createdAt:new Date().toISOString(),shares:parts.map(p => ({...p,
        id:uid(),name:g.members.find(m => memberId(m) === p.recipientId)?.name || p.recipientId,status:p.recipientId === id ? 'payer' : 'pending'}))};
    } else row = await Cloud.createGroupSplit(gid,{clientId,title,amount:body.amount,members:body.members});
    if(owner() !== id || version !== generation || !isMe(groupById(gid), payerId)) return;
    if(local()) publish(row); else records = [row,...records.filter(r => r.id !== row.id)];
    revision++; changed(); return row;
  }
  async function decide(gid, shareId, decision) {
    const id = select(), version = generation, g = group(gid);
    const participantId = memberId(g.members.find(m => m.me));
    if(!id || !['accept','reject'].includes(decision)) throw new Error('validation_error');
    const old = list(gid).find(r => r.shares.some(s => s.id === shareId));
    const share = old?.shares.find(s => s.id === shareId);
    if(!share || share.recipientId !== participantId || old.senderId === participantId) throw new Error('forbidden');
    const status = decision === 'accept' ? 'accepted' : 'rejected';
    if(!['pending',status].includes(share.status)) throw new Error('decision_conflict');
    const row = local() ? {...old,shares:old.shares.map(s => s.id === shareId ? {...s,status} : s)} : await Cloud.decideGroupSplit(gid,shareId,decision);
    if(owner() !== id || version !== generation || !isMe(groupById(gid), participantId)) return;
    if(local()) publish(row); else records = [row,...records.filter(r => r.id !== row.id)];
    revision++; changed();
    if(status === 'accepted' && !local() && typeof FinanceDesk !== 'undefined') await FinanceDesk.sync();
    return row;
  }
  async function refresh(gid) {
    const previous = JSON.stringify(records);
    const id = select(), version = generation, before = revision;
    if(!id) return;
    if(local()) { if(previous !== JSON.stringify(records)) changed(); return; }
    if(!Cloud.hasSession() || !groupById(gid)) return;
    const key = id + ':' + gid;
    if(pending.has(key)) return pending.get(key);
    const promise = Cloud.groupSplits(gid).then(rows => {
      if(owner() !== id || version !== generation || before !== revision || !groupById(gid)?.members.some(m=>m.me) || !Array.isArray(rows)) return;
      if(JSON.stringify(records.filter(r => r.groupId === gid)) === JSON.stringify(rows)) return;
      const approved = rows.some(r => r.shares.some(s => s.status === 'accepted' && !records.some(old => old.shares.some(p => p.id === s.id && p.status === 'accepted'))));
      records = [...records.filter(r => r.groupId !== gid),...rows]; changed();
      if(approved && typeof FinanceDesk !== 'undefined') FinanceDesk.sync();
    }).finally(() => { if(pending.get(key)===promise) pending.delete(key); });
    pending.set(key,promise); return promise;
  }
  function localFinanceRows() {
    if(!local()) return [];
    const id = select(), rows = [];
    for(const bill of records) for(const share of bill.shares) {
      if(share.status !== 'accepted' || (bill.senderId !== id && share.recipientId !== id)) continue;
      const outgoing = bill.senderId === id, payer = bill.shares.find(s => s.recipientId === bill.senderId);
      rows.push({id:'local:peer-'+share.id,client_id:'peer-'+share.id,kind:outgoing?'receivable':'debt',
        friend_id:outgoing?share.recipientId:bill.senderId,person:outgoing?share.name:payer?.name || bill.senderId,
        subject:bill.title,principal_toman:share.amount,remaining_toman:share.amount,due_date:null,remind:false,settlements:[]});
    }
    return rows;
  }
  function refreshAll() { state.groups.forEach(g => refresh(g.id).catch(() => {})); }
  document.addEventListener('group-splits-changed',() => {
    if(typeof MainDashboard !== 'undefined') MainDashboard.refresh();
  });
  document.addEventListener('visibilitychange',() => { if(!document.hidden) refreshAll(); });
  window.addEventListener('online',refreshAll);
  setInterval(() => { if(!document.hidden) refreshAll(); },60000);
  return {list,create,decide,refresh,refreshAll,equalShares,localFinanceRows,memberId,isMe};
})();
