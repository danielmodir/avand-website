const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync('frontend/demo/js/core/search.js', 'utf8');
function fixture(){
  const c = vm.createContext({state:{tasks:[],habits:[],events:[],groups:[],connections:[],settings:{prefs:{}},guest:false},
    today:new Date(2026,11,5),dateKey:d=>d.toISOString().slice(0,10),pref:()=>false,lang:()=> 'fa',
    deskKeys:()=>['occasionsDesktop'],parseDateKey:s=>new Date(s+'T00:00:00Z'),
    addDays:(d,n)=>new Date(d.getTime()+n*86400000), t:k=>k,escapeHtml:s=>String(s),
    document:{getElementById:()=>null}, render(){}, haptic(){}, queueBackSync(){},
    FinanceDesk:{searchEntries:()=>[],openSearchResult(){}},
  });
  vm.runInContext(source,c); return c;
}
test('all local planning types, subtasks, groups and accepted friends are searchable',()=>{
  const c=fixture();
  c.state.tasks=[{id:'t',title:'مشترك task',date:'2026-12-05',subtasks:[{id:'s',title:'مشترك sub'}]}];
  c.state.habits=[{id:'h',title:'مشترك habit',startDate:'2026-12-05'}];
  c.state.events=[{id:'e',title:'مشترك event',date:'2026-12-05'},{id:'legacy',title:'مشترك group event',date:'2026-12-05',groupId:'g'}];
  c.state.groups=[{id:'g',name:'مشترك group'}];
  c.state.connections=[{id:'f',name:'مشترك friend',status:'accepted'},{id:'blocked',name:'مشترك blocked',status:'blocked'}];
  const rows=c.searchFind('مشترک');
  assert.deepEqual(new Set(rows.map(r=>r.kind)),new Set(['task','habit','event','group','friend']));
  assert.equal(rows.some(r=>r.id==='s'),true);
  assert.equal(rows.some(r=>r.id==='blocked'),false);
  const grouped=rows.find(r=>r.id==='legacy');
  assert.equal(grouped.groupId,'g');
  assert.equal(c.searchWorkspaceLabel(grouped),'groupsDesktop');
  let opened; c.openGroupView=id=>{opened=id;};
  c.goToSearchResult(grouped);
  assert.equal(opened,'g');
  assert.equal(c.searchNorm('عَرَبِي كِتاب'),c.searchNorm('عربی کتاب'));
});
test('finance search only uses provider data and guest searches contain no private records',()=>{
  const c=fixture();
  c.FinanceDesk.searchEntries=()=>[{kind:'transaction',title:'Coffee',id:'tx',meta:'****',transactionKind:'expense'}];
  assert.equal(c.searchFind('coffee')[0].kind,'transaction');
  c.state.guest=true;
  assert.equal(c.searchFind('coffee').length,0);
});
test('hidden habit workspace navigates directly to the real item without enabling desks',()=>{
  const c=fixture(); const item={id:'h',title:'Run',startDate:'2026-12-05'}; c.state.habits=[item];
  let opened; c.openPopup=(kind,origin,row)=>{opened={kind,row};};
  c.goToSearchResult(c.searchFind('run')[0]);
  assert.equal(opened.kind,'habit'); assert.equal(opened.row,item);
  assert.deepEqual(JSON.parse(JSON.stringify(c.state.settings.prefs)),{});
});
test('type label uses the physical left grid column in either language',()=>{
  const css=fs.readFileSync('frontend/demo/components/toolbar/toolbar.css','utf8');
  assert.match(css,/\.search-kind\s*\{[^}]*grid-column:\s*1/s);
  assert.match(css,/\.search-result\s*\{[^}]*direction:\s*ltr/s);
});
test('occasion cache is reused and does not cache a still-loading dataset',()=>{
  const c=fixture(); c.pref=key=>key==='occasionsEnabled'; let calls=0;
  c.visibleOccasionsForDate=()=>{calls++;return null;};
  assert.equal(c.searchFind('Nowruz').length,0);
  c.visibleOccasionsForDate=()=>{calls++;return [{event_name:'Nowruz'}];};
  assert.equal(c.searchFind('Nowruz').length,30);
  const indexed=calls; c.searchFind('Nowruz'); assert.equal(calls,indexed);
});
test('locked provider does not expose stale private finance or departed group items',()=>{
  const c=fixture(); c.state.tasks=[{id:'secret',title:'Private',groupId:'gone'}];
  assert.equal(c.searchFind('private').length,0);
  assert.equal(c.searchFind('transaction').length,0);
  assert.equal(c.searchTypeLabel({kind:'transaction',transactionKind:'expense'}),'searchExpense');
});

test('open results follow financial masking, lock and session changes without replacing input',()=>{
  const c=fixture(), input={value:'Coffee'};
  const box={innerHTML:'',setAttribute(){},classList:{add(){},remove(){}}};
  c.document.getElementById=id=>id==='search-input'?input:id==='search-results'?box:null;
  c.state.searchOpen=true;
  let rows=[{source:'finance',kind:'account',id:'a',title:'Coffee',meta:'1000'}];
  c.FinanceDesk.searchEntries=()=>rows;
  c.refreshOpenSearch();assert.match(box.innerHTML,/1000/);
  rows=[{source:'finance',kind:'account',id:'a',title:'Coffee',meta:'****'}];
  c.refreshOpenSearch();assert.doesNotMatch(box.innerHTML,/1000/);
  rows=[];c.refreshOpenSearch();assert.doesNotMatch(box.innerHTML,/Coffee/);
  c.state.searchOpen=false;c.refreshOpenSearch();assert.equal(box.innerHTML,'');
  assert.equal(input.value,'Coffee');
  assert.match(fs.readFileSync('frontend/demo/js/core/render.js','utf8'),/refreshOpenSearch\(\)/);
});

test('all available workspaces can be found by name, including period; no health log is copied into search',()=>{
  const c=fixture();c.deskKeys=()=>['periodDesktop','habitsDesktop'];c.state.period={log:[{s:'2026-11-01',e:'2026-11-05'}]};
  const rows=c.searchFind('periodDesktop');assert.equal(rows.length,1);assert.equal(rows[0].kind,'workspace');assert.equal(rows[0].deskKey,'periodDesktop');assert.equal(rows[0].meta,undefined);
  assert.equal(c.searchFind('2026-11-01').length,0);
});

test('personal exact matches after the former 200-item cap remain searchable and pending deletions stay absent',()=>{
 const c=fixture();c.state.tasks=Array.from({length:220},(_,i)=>({id:String(i),title:'needle '+i}));c.state.tasks.push({id:'target',title:'needle'});c.isItemPendingDeletion=(kind,id)=>id==='0';
 const rows=c.searchFind('needle');assert.equal(rows[0].id,'target');assert.equal(rows.some(r=>r.id==='0'),false);assert.equal(c.searchNorm('۱۰۰,۰۰۰'),c.searchNorm('100000'));
});
test('accepted friend activities are searchable without mixing them into personal records and identify the correct workspace',()=>{
 const c=fixture();c.state.connections=[{id:'peer',name:'Sara',status:'accepted'}];c.FriendActivity={list:()=>[{id:'shared',friendId:'peer',kind:'habit',title:'Shared walk'},{id:'blocked',friendId:'gone',kind:'message',title:'Shared secret'}]};
 const rows=c.searchFind('shared');assert.equal(rows.length,1);assert.equal(rows[0].kind,'friend-activity');assert.equal(c.searchWorkspaceLabel(rows[0]),'connections');assert.equal(c.searchWorkspaceLabel({kind:'habit'}),'habitsDesktop');assert.equal(c.searchWorkspaceLabel({kind:'task'}),'planning');assert.equal(c.searchWorkspaceLabel({kind:'transaction'}),'financeDesktop');
 c.friendThread={};c.goToSearchResult(rows[0]);assert.equal(c.friendThread.friendId,'peer');assert.equal(c.state.menuSubView,'friend-thread');
});
