const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');
const core=path.join(__dirname,'../frontend/demo/js/core');
const read=name=>fs.readFileSync(path.join(core,name),'utf8');
function fixture(){
  const timestamp=new Date(2026,11,10,12).getTime();
  class Clock extends Date{constructor(...args){super(...(args.length?args:[timestamp]));}static now(){return timestamp;}}
  const c=vm.createContext({console,Date:Clock,Map,Set,window:{addEventListener(){}},document:{addEventListener(){}},localStorage:{getItem(){return null;}},FinanceVault:{lock(){}},
    state:{guest:false,profile:{userId:'alice',gender:'female'},groups:[],tasks:[],habits:[],events:[],period:{enabled:true,step:'done',lastStart:'2026-11-20',cycleLength:35,periodLength:5},settings:{calendarSystem:'gregorian',weekStartDay:'monday',prefs:{}}},
    today:new Date(2026,11,10),pref(key){return c.state.settings.prefs[key]??true;},
    visibleOccasionsForDate(){return [];},isItemPendingDeletion(_kind,id){return id==='deleted';},eventVisibleIn(e){return e.showInOccasions!==false;},eventDaysLeft(e){return e.days??null;},
    taskStatusOn(item,key){return item.recurrence?.mode?item.statusByDate?.[key]:item.done?'done':null;},
    habitOccursOnDate(h,d){const key=c.dateKey(d);return key>=h.startDate&&(!h.endDate||key<=h.endDate);},
    itemsForDate(d){const key=c.dateKey(d);return {tasks:c.state.tasks.filter(t=>t.recurrence?.mode||t.date===key),events:c.state.events.filter(e=>e.recurrence?.mode||e.date===key),habits:c.state.habits.filter(h=>c.habitOccursOnDate(h,d))};},
    deskPlanningTasks(rows){return rows;},deskHabitItems(rows){return rows;},
    planningTimeline(rows){return {timed:rows.filter(r=>r.startTime).sort((a,b)=>a.startTime.localeCompare(b.startTime)).map(item=>({item})),tasks:rows.filter(r=>!r.startTime)};},
    habitTracker(h){return h.tracker||null;},habitValue(h,key){return h.progress?.[key]||0;},
    periodViews(){return c.state.period.enabled?[{own:true,p:c.state.period}]:[];},
    t:k=>k,dig:n=>String(n),render(){},deskKeys(){return ['occasionsDesktop','planning','habitsDesktop','financeDesktop','periodDesktop'];},goToSearchResult(row){c.opened=row;}});
  for(const name of ['dates.js','calendars.js','habit-goals.js'])vm.runInContext(read(name),c);
  vm.runInContext('globalThis.dateKey=dateKey;globalThis.daysBetween=(a,b)=>Math.round((new Date(dateKey(b))-new Date(dateKey(a)))/86400000)',c);
  const period=fs.readFileSync(path.join(core,'../../components/period/period.js'),'utf8');
  vm.runInContext(period.slice(0,period.indexOf('function shortDate')),c);
  let finance=read('finance.js').replace('return { renderDesk: renderDesk,','return { fixture(value,who){data=value;owner=who;}, renderDesk: renderDesk,');
  vm.runInContext(finance,c);vm.runInContext('globalThis.finance=FinanceDesk',c);
  vm.runInContext(read('dashboard-adapters.js'),c);vm.runInContext('globalThis.api=DashboardData',c);
  return c;
}
test('important occasions retain deterministic visible source order, capped at two',()=>{
  const c=fixture();c.visibleOccasionsForDate=()=>['z','a','b'].map(key=>({key,event_name:key}));
  assert.deepEqual(Array.from(c.api.get('W01').rows,r=>r.id),['z','a']);
  c.visibleOccasionsForDate=()=>null;assert.equal(c.api.get('W01').status,'loading');
});
test('countdowns sort the next occurrence, exclude expired and deleted records, cap small size',()=>{
  const c=fixture();c.state.events=[{id:'far',kind:'birthday',days:80,title:'far'},{id:'near',kind:'countdown',days:0,title:'near'},{id:'past',kind:'countdown',days:null},{id:'deleted',kind:'birthday',days:0}];
  assert.deepEqual(Array.from(c.api.get('W02',{},'large').rows,r=>r.id),['near','far']);
  assert.equal(c.api.get('W02',{},'small').rows.length,1);
});
test('star order follows timestamp, with honest deterministic legacy fallback',()=>{
  const c=fixture();c.state.settings.prefs.occasionStars={a:'old',b:{starredAt:'2026-12-01T10:00:00Z'},c:{starredAt:'2026-12-09T10:00:00Z'}};
  c.visibleOccasionsForDate=()=>['a','b','c'].map(key=>({key,event_name:key}));
  const report=c.api.get('W03');assert.deepEqual(Array.from(report.rows,r=>r.id),['c','b','a']);assert.equal(report.rows[2].starredAt,null);assert.equal(report.legacyOrder,true);
});
test('events expand recurring occurrences and respect source visibility and group membership',()=>{
  const c=fixture();c.state.events=[{id:'shared',title:'private',groupId:'gone',recurrence:{mode:'interval'}},{id:'hidden',showInOccasions:false,date:'2026-12-10'},{id:'repeat',title:'repeat',recurrence:{mode:'interval'},startTime:'10:00'}];
  const report=c.api.get('W04',{range:'week'},'large');assert.equal(report.total,7);assert.equal(report.rows[0].date,'2026-12-10');assert.equal(report.rows[6].date,'2026-12-16');
});
test('task cards use timed source order and pin order, at most three',()=>{
  const c=fixture();c.state.tasks=['a','b','c','d'].map(id=>({id,title:id,date:'2026-12-10'}));c.state.tasks[1].pinned=true;c.state.tasks[2].startTime='12:00';
  assert.deepEqual(Array.from(c.api.get('W05',{},'L').rows,r=>r.id),['c','b','a']);
  assert.deepEqual(Array.from(c.api.get('W05',{},'X').rows,r=>r.id),['c','b','a','d']);
});
test('task reports include all recurring occurrences, exclude deleted and stale group membership',()=>{
  const c=fixture();c.state.tasks=[{id:'daily',recurrence:{mode:'interval'},statusByDate:{'2026-12-10':'done'}},{id:'once',date:'2026-12-10',done:true,subtasks:[{id:'sub',done:true}]},{id:'deleted',date:'2026-12-10'},{id:'secret',date:'2026-12-10',groupId:'gone'}];
  const r=c.api.get('W06',{period:'weekly'});assert.equal(r.total,8);assert.equal(r.done,2);assert.equal(r.percent,25);
  c.state.tasks=[];assert.equal(c.api.get('W06').percent,null);
});
test('habit progress normalizes counters and timers rather than adding raw units',()=>{
  const c=fixture();c.state.habits=[{id:'counter',startDate:'2026-12-10',completedDates:[],tracker:{kind:'counter',target:8},progress:{'2026-12-10':4}},{id:'timer',startDate:'2026-12-10',completedDates:[],tracker:{kind:'timer',mode:'down',minutes:30},progress:{'2026-12-10':1800}}];
  const report=c.api.get('W08');assert.equal(report.total,2);assert.equal(report.percent,75);assert.equal(report.done,1);
});
test('weekly native goal is counted once across the report; overachievement is capped',()=>{
  const c=fixture();c.state.habits=[{id:'weekly',startDate:'2026-12-07',goal:{period:'weekly',target:2},completedDates:['2026-12-07','2026-12-08','2026-12-09']},{id:'future',startDate:'2027-01-01',completedDates:[]}];
  const report=c.api.get('W08',{period:'weekly'});assert.equal(report.total,1);assert.equal(report.percent,100);assert.equal(report.done,1);
});
function wallet(){return {accounts:[{client_id:'bank',name:'bank',balance_toman:100,kind:'bank'},{client_id:'savings',balance_toman:50,kind:'savings'},{client_id:'old',balance_toman:900,archived:true}],debts:[{client_id:'one',kind:'receivable',remaining_toman:40},{client_id:'two',kind:'debt',remaining_toman:30},{client_id:'settled',kind:'debt',remaining_toman:0},{client_id:'disputed',kind:'debt',remaining_toman:100,status:'disputed'}]};}
test('wallet projection uses spendable balances and authoritative outstanding debts',()=>{
  const c=fixture();c.finance.fixture(wallet(),'alice');assert.equal(c.api.get('W09').value,100);assert.equal(c.api.get('W09',{accountId:'savings'}).value,50);
  const debts=c.api.get('W10');assert.equal(debts.receivable,40);assert.equal(debts.debt,30);
});
test('wallet lock, owner switch, hidden amount and disabled desk expose no amounts',()=>{
  const c=fixture();assert.equal(c.api.get('W09').status,'restricted');c.finance.fixture(wallet(),'alice');
  assert.equal(c.api.get('W09',{hidden:true}).value,undefined);assert.equal(c.api.get('W10',{hidden:true}).debt,undefined);
  c.state.profile.userId='bob';assert.equal(c.api.get('W09').status,'restricted');assert.equal(c.api.get('W10').receivable,undefined);
  c.state.settings.prefs.financeDeskEnabled=false;assert.equal(c.api.get('W09').status,'disabled');
});
test('cycle reuses 35-day source engine and respects setup, discreet and permission gates',()=>{
  const c=fixture(),r=c.api.get('W11');assert.equal(r.status,'ready');assert.equal(r.cycleLength,35);assert.equal(r.day,21);assert.equal(r.estimated,true);
  c.state.period.discreet=true;assert.equal(c.api.get('W11').cycleDay,undefined);
  c.state.period.discreet=false;c.state.period.step=0;assert.equal(c.api.get('W11').status,'empty');
  c.state.period.enabled=false;assert.equal(c.api.get('W11').status,'restricted');
});
test('open rechecks live membership and deletion before navigating',()=>{
  const c=fixture();c.state.tasks=[{id:'a',title:'a',date:'2026-12-10'}];assert.equal(c.api.open('W05',{id:'a',kind:'task',date:'2026-12-10'}),true);
  c.state.tasks[0].groupId='gone';assert.equal(c.api.open('W05',{id:'a',kind:'task',date:'2026-12-10'}),false);
});
