const test = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const vm = require('node:vm');
const source = readFileSync(require.resolve('../frontend/demo/js/core/friend-activities.js'), 'utf8');
function fixture(cloud = {}) {
  const storage = new Map();
  const ctx = { window: { addEventListener() {} }, state: { profile: {userId:'alice'}, connections: [] },
    Cloud: { isConfigured: () => false, ...cloud }, localStorage: {getItem: k => storage.get(k), setItem: (k,v) => storage.set(k,v)},
    document: {addEventListener() {}, dispatchEvent() {}}, Event, setInterval() {}, render() {}, uid: () => 'client-1' };
  vm.runInNewContext(source, ctx);
  return {api:ctx.window.FriendActivity, ctx};
}
test('a shared habit has independent daily ticks and an account-specific history', async () => {
  const {api,ctx} = fixture();
  const row = await api.create({friendId:'bob',kind:'habit',title:'Walk',date:'2026-12-01'});
  await api.update(row.id, {done:true,date:'2026-12-02'});
  assert.equal(api.forDate('habit','2026-11-30').length,0);
  assert.deepEqual([...api.forDate('habit','2026-12-03')[0].completedDates],['2026-12-02']);
  assert.equal(api.list().length,1);
  ctx.state.profile.userId = 'carol'; assert.equal(api.list().length,0);
  ctx.state.profile.userId = 'alice'; assert.equal(api.list().length,1);
});
test('late feed response cannot replace a newly created task', async () => {
  let finish;
  const {api} = fixture({isConfigured:()=>true,hasSession:()=>true,friendActivities:()=>new Promise(resolve=>{finish=resolve;}),
    createFriendActivity:async body=>({...body,id:'server-id',createdAt:'2026-12-02T09:00:00Z'})});
  const pending = api.refresh();
  await api.create({kind:'task',friendId:'bob',title:'Meet',date:'2026-12-02'});
  finish([]); await pending;
  assert.equal(api.forDate('task','2026-12-02')[0].activityId,'server-id');
});

test('a split stays pending until the recipient accepts, creates opposite obligations once, and rejects sender decisions', async () => {
  const {api,ctx} = fixture();
  ctx.state.connections=[{id:'bob',userId:'TJ-BOB',name:'Bob',status:'accepted'}];
  const row=await api.create({friendId:'bob',kind:'debt',title:'Lunch',amount:200,clientId:'split-1'});
  assert.equal(row.debtStatus,'pending');
  assert.equal(api.localFinanceRows().length,0);
  await assert.rejects(api.update(row.id,{decision:'accept'}),/forbidden/);
  ctx.state.profile.userId='bob';ctx.state.connections=[{id:'alice',name:'Alice',status:'accepted'}];
  assert.equal(api.list()[0].outgoing,false);
  await api.update(row.id,{decision:'accept'});
  assert.equal(api.localFinanceRows()[0].kind,'debt');
  await api.update(row.id,{decision:'accept'});
  assert.equal(api.localFinanceRows().length,1);
  await assert.rejects(api.update(row.id,{decision:'reject'}),/decision_conflict/);
  ctx.state.profile.userId='alice';assert.equal(api.localFinanceRows()[0].kind,'receivable');
});
test('declines create no ledger entry, reversed direction is respected, and strangers are rejected',async()=>{
 const {api,ctx}=fixture();ctx.state.connections=[{id:'bob',name:'Bob',status:'accepted'}];
 await assert.rejects(api.create({friendId:'stranger',kind:'debt',title:'No',amount:100}),/not_found/);
 const row=await api.create({friendId:'bob',kind:'debt',title:'Repayment',amount:100,debtDirection:'sender',clientId:'reverse'});
 ctx.state.profile.userId='bob';await api.update(row.id,{decision:'reject'});assert.equal(api.localFinanceRows().length,0);
 ctx.state.profile.userId='alice';assert.equal(api.list()[0].debtStatus,'rejected');
 const second=await api.create({friendId:'bob',kind:'debt',title:'Repayment',amount:100,debtDirection:'sender',clientId:'reverse2'});
 ctx.state.profile.userId='bob';await api.update(second.id,{decision:'accept'});assert.equal(api.localFinanceRows()[0].kind,'receivable');
});

test('shared habit projection has its actual daily schedule for report engines',async()=>{
 const {api}=fixture();await api.create({friendId:'bob',kind:'habit',title:'Shared habit',date:'2026-12-01'});
 const row=api.forDate('habit','2026-12-02')[0];assert.equal(row.startDate,'2026-12-01');assert.equal(row.recurrence.mode,'interval');assert.equal(row.recurrence.interval,1);assert.equal(row.goal.period,'daily');
});
