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
