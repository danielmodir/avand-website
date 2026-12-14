const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync('frontend/demo/js/core/example-data.js','utf8');
const isolation=fs.readFileSync('frontend/demo/js/core/example-storage.js','utf8');
const friendSource=fs.readFileSync('frontend/demo/js/core/friend-activities.js','utf8');
function fixture({examples=true,offline=true,language='en'}={}){
 class Storage{constructor(){this.map=new Map()}get length(){return this.map.size}key(i){return [...this.map.keys()][i]}getItem(k){return this.map.get(k)??null}setItem(k,v){this.map.set(k,String(v))}removeItem(k){this.map.delete(k)}clear(){this.map.clear()}}
 const localStorage=new Storage();localStorage.setItem('toojibee-local-data-v1','real personal records');
 const elements={},finance=[],splits=[],writes=[];let serial=0;
 const c={Storage,localStorage,window:{addEventListener(){}},location:{hostname:'localhost',search:examples?'?examples=1':'',pathname:'/demo/'},URLSearchParams,
  document:{activeElement:null,addEventListener(){},dispatchEvent(){},createElement(){return {}},getElementById(id){return id==='device'?{appendChild(el){elements[el.id]=el}}:elements[id]}},
  Event:class{},setInterval(){},setTimeout,Date,JSON,console,REAL_LOGIN_DISABLED:offline,today:new Date(2026,11,14,12),
  dateKey:d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-'),
  parseDateKey:key=>new Date(key+'T12:00:00'),addDays:(date,n)=>{const d=new Date(date);d.setDate(d.getDate()+n);return d},
  lang:()=>language,render(){},saveLocalData(){localStorage.setItem('toojibee-local-data-v1',JSON.stringify(c.state));return true},endQuickStart(){},
  state:{tasks:[],habits:[],events:[],groups:[],connections:[],profile:{userId:'TJ-EXAMPLE1',name:'',firstName:'',lastName:'',email:''},period:{},settings:{prefs:{}},guest:false},
  Cloud:{isConfigured:()=>!offline,uuid:()=>`uuid-${++serial}`},uid:()=>`uid-${++serial}`,
  DashboardModel:{registry:Array.from({length:11},(_,i)=>({type:'W'+String(i+1).padStart(2,'0')})),defaults:types=>({widgets:types.map(type=>({type,settings:{}}))})},
  OCCASIONS_DATA:true,visibleOccasionsForDate:d=>[{key:'official-'+d.getDate(),event_name:'Sourced occasion '+d.getDate()}],
  FinanceDesk:{async unlock(){},dashboardSnapshot:()=>({status:'ready'}),searchEntries:()=>finance,
   async createAccount(title,kind){finance.push({id:`account-${++serial}`,kind:'account',title,accountKind:kind});writes.push('account')},
   async post(kind,amount,account,destination,title){finance.push({id:`entry-${++serial}`,kind:'transaction',title,transactionKind:kind});writes.push(kind)},
   async createDebt(kind,person,title){finance.push({id:`debt-${++serial}`,kind:'debt',debtKind:kind,title});writes.push(kind)},
   async createInstallmentPlan(body){finance.push({id:body.client_id,kind:'installment',title:body.name});writes.push('installment')}},
  GroupSplits:{memberId:m=>m.me?c.state.profile.userId:m.id,async create(groupId,body){if(!splits.some(r=>r.clientId===body.clientId))splits.push({groupId,...body})}}
 };
 vm.createContext(c);vm.runInContext(isolation,c);vm.runInContext(friendSource,c);c.FriendActivity=c.window.FriendActivity;vm.runInContext(source,c);
 return {c,finance,splits,writes,elements};
}
test('all seed entry points require both isolated example mode and offline login',async()=>{
 for(const options of [{examples:false},{offline:false}]){
  const {c,writes}=fixture(options),before=JSON.stringify(c.state);
  for(const name of ['seedExampleData','seedRichExamples','seedUIExamples','seedExampleGroupSplits','seedExampleSplits','seedExampleGroupMembers','seedExampleConnections','rollExampleDates','seedCompleteExamples'])await c[name]();
  assert.equal(JSON.stringify(c.state),before);assert.equal(writes.length,0);
  assert.equal(c.localStorage.map.get('toojibee-local-data-v1'),'real personal records');
 }
});
test('fresh opt-in sandbox covers personal work, reports, finance, friends, groups and Profile',async()=>{
 const {c,finance,splits}=fixture();await c.seedExampleData();const s=c.state,day=c.dateKey(c.today);
 assert.equal(c.localStorage.map.get('toojibee-local-data-v1'),'real personal records');
 assert.ok(s.profile.firstName&&s.profile.lastName&&s.profile.email.endsWith('.invalid'));
 assert.equal(s.settings.prefs.mainDashboard.widgets.length,11);
 assert.ok(s.tasks.some(t=>!t.groupId&&t.pinned));assert.ok(s.tasks.some(t=>t.subtasks?.some(x=>x.done)));
 for(const kind of ['counter','timer'])assert.ok(s.habits.some(h=>h.tracker?.kind===kind&&h.progress[day]>0&&!h.subhabits?.length));
 assert.ok(s.habits.some(h=>h.subhabits?.length>=3&&!h.completedDates.includes(day)));assert.ok(s.habits.every(h=>h.completedDates.length>=2));
 assert.ok(s.events.filter(e=>e.date===day).length>=2);assert.ok(s.events.some(e=>e.kind==='countdown'&&e.date>day));
 for(const g of s.groups)for(const kind of ['tasks','habits','events'])assert.ok(s[kind].some(row=>row.groupId===g.id),`${g.id} has ${kind}`);
 assert.equal(splits.length,2);assert.equal(finance.filter(r=>r.kind==='account').length,3);assert.equal(finance.filter(r=>r.kind==='installment').length,2);
 for(const kind of ['income','expense'])assert.equal(finance.filter(r=>r.transactionKind===kind).length,2);
 for(const kind of ['debt','receivable'])assert.equal(finance.filter(r=>r.debtKind===kind).length,2);
 const activity=c.FriendActivity.list();for(const kind of ['message','task','habit','event','debt'])assert.equal(activity.filter(r=>r.kind===kind).length,2);
 assert.ok(activity.filter(r=>r.kind==='debt').every(r=>r.debtStatus==='pending'));
 assert.ok(s.period.enabled&&s.period.log.length===2);assert.equal(s.settings.notifications,false);
 assert.equal(Object.keys(s.settings.prefs.occasionStars).length,3);assert.equal(s.settings.prefs.universityDeskEnabled,undefined);
 assert.equal(Object.keys(s.settings.prefs.occasionReminders).length,2);
 assert.ok(Object.values(s.settings.prefs.occasionReminders).every(rows=>rows.every(r=>r.enabled===false)));
});
test('repeated boots are bounded and preserve edits, custom records and finance history',async()=>{
 const {c,finance,splits,writes,elements}=fixture();await c.seedExampleData();
 c.state.tasks[0].title='My edited presentation';c.state.tasks.push({id:'personal-task',title:'My own task',date:'2020-01-01'});
 c.state.habits[0].progress[c.dateKey(c.today)]=6;
 const before=JSON.stringify(c.state),ledger=JSON.stringify(finance),writeCount=writes.length;
 for(let i=0;i<3;i++)await c.seedExampleData();
 assert.equal(JSON.stringify(c.state),before);assert.equal(JSON.stringify(finance),ledger);assert.equal(writes.length,writeCount);
 assert.equal(splits.length,2);assert.equal(Object.keys(elements).length,1);
});
test('anchor roll-forward moves only unchanged fixture dates and never grows records',async()=>{
 const {c,finance}=fixture();await c.seedExampleData();const old=c.dateKey(c.today),counts=['tasks','habits','events'].map(k=>c.state[k].length),ledger=JSON.stringify(finance);
 const moved=c.state.tasks.find(r=>r.id==='sample-task-1'),edited=c.state.events.find(r=>r.id==='sample-event-1');
 edited.date='2027-05-01';c.state.tasks.push({id:'custom',date:old,title:'Keep original day'});
 const customDates=c.state.habits[0].completedDates;customDates.push('2026-10-01');
 c.today=c.addDays(c.today,30);await c.seedExampleData();const now=c.dateKey(c.today);
 assert.equal(moved.date,now);assert.equal(edited.date,'2027-05-01');assert.equal(c.state.tasks.find(r=>r.id==='custom').date,old);
 assert.deepEqual(c.state.habits[0].completedDates,customDates);
 assert.equal(c.state.habits.find(r=>r.id==='sample-habit-1').progress[now],480);
 assert.equal(c.state.events.find(r=>r.id==='sample-event-2').date,c.dateKey(c.addDays(c.today,5)));
 assert.equal(c.state.period.lastStart,c.dateKey(c.addDays(c.today,-10)));
 assert.ok(c.FriendActivity.list().filter(r=>r.kind==='task').every(r=>r.date===now));
 assert.equal(JSON.stringify(finance),ledger);assert.deepEqual(['tasks','habits','events'].map(k=>c.state[k].length),[counts[0]+1,counts[1],counts[2]]);
 c.today=c.addDays(c.today,365);await c.seedExampleData();assert.equal(edited.date,'2027-05-01');assert.equal(moved.date,c.dateKey(c.today));
});
test('legacy v3 upgrade rolls its known fixtures once and never enables University',async()=>{
 const {c}=fixture({language:'fa'});await c.seedExampleData();
 c.state.tasks=c.state.tasks.filter(r=>!r.groupId);c.state.habits=c.state.habits.filter(r=>!r.groupId);c.state.events=c.state.events.filter(r=>!r.groupId);
 c.localStorage.removeItem('examples-complete-v4');c.localStorage.removeItem('examples-date-anchor-v4');
 c.today=c.addDays(c.today,90);await c.seedExampleData();
 assert.equal(c.state.tasks.find(r=>r.id==='sample-task-0').date,c.dateKey(c.today));
 assert.equal(c.state.groups.length,2);assert.equal(c.state.events.filter(r=>r.groupId).length,2);assert.equal(c.state.settings.prefs.universityDeskEnabled,undefined);
});
test('sandbox reload restores stable peers without replacing custom peers or shared work',async()=>{
 const {c}=fixture();await c.seedExampleData();
 const groupMembers=JSON.stringify(c.state.groups.map(g=>g.members)),activity=JSON.stringify(c.FriendActivity.list());
 const custom={id:'my-friend',username:'my.custom.friend',status:'accepted'};c.state.connections=[custom];
 await c.seedExampleData();
 assert.equal(c.state.connections.length,4);assert.equal(c.state.connections[0],custom);
 assert.equal(JSON.stringify(c.state.groups.map(g=>g.members)),groupMembers);assert.equal(JSON.stringify(c.FriendActivity.list()),activity);
 assert.ok(c.FriendActivity.list().every(row=>c.state.connections.some(peer=>peer.id===row.friendId)));
});
test('first legacy date migration preserves edits to known fixture dates and history',async()=>{
 const {c}=fixture();await c.seedExampleData();
 c.localStorage.removeItem('examples-date-anchor-v4');
 const edited=c.state.tasks.find(r=>r.id==='sample-task-0');edited.date='2027-10-10';
 const habit=c.state.habits[0];habit.completedDates=['2026-01-02'];
 c.today=c.addDays(c.today,60);await c.seedExampleData();
 assert.equal(edited.date,'2027-10-10');assert.deepEqual(habit.completedDates,['2026-01-02']);
 assert.equal(c.state.tasks.find(r=>r.id==='sample-task-1').date,c.dateKey(c.today));
});
