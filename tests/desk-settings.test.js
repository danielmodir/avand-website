const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
function fixture(prefs={}){
  const c=vm.createContext({state:{settings:{prefs}},lang:()=> 'en',dateKey:d=>typeof d==='string'?d:'2026-12-05',t:key=>key,escapeHtml:String,escapeAttr:String});
  const util=fs.readFileSync(path.join(__dirname,'../frontend/demo/js/core/util.js'),'utf8');
  vm.runInContext(util.slice(util.indexOf('const DEFAULT_PREFS'),util.indexOf('function setPref')),c);
  const items=fs.readFileSync(path.join(__dirname,'../frontend/demo/components/items/items.js'),'utf8');
  vm.runInContext(items.slice(items.indexOf('function isRecurringTask'),items.indexOf('function itemTimeLabel')),c);
  vm.runInContext(fs.readFileSync(path.join(__dirname,'../frontend/demo/js/core/desk-settings.js'),'utf8'),c);
  return c;
}
test('default desk filters preserve all rows and source order without mutation',()=>{
  const c=fixture(),rows=[{id:'b',title:'B',done:true},{id:'a',title:'A'}];
  const tasks=c.deskPlanningTasks(rows,'2026-12-05');
  assert.deepEqual(Array.from(tasks,x=>x.id),['b','a']); assert.notEqual(tasks,rows);
  assert.equal(c.deskHabitItems(rows,'2026-12-05').length,2);
  assert.deepEqual(Array.from(c.deskFinanceAccounts(rows),x=>x.id),['b','a']);
  assert.deepEqual(Array.from(c.deskGroupItems(rows),x=>x.id),['b','a']);
});
test('hide completed uses real recurring occurrence status and retains skipped tasks',()=>{
  const c=fixture({planningShowCompleted:false});
  const rows=[{id:'complete',done:true},{id:'skipped',skipped:true},{id:'repeat',done:true,recurrence:{mode:'daily'},statusByDate:{'2026-12-05':'done'}},{id:'other-day',done:true,recurrence:{mode:'daily'},statusByDate:{'2026-12-04':'done'}},{id:'group',groupProgress:'done'}];
  assert.deepEqual(Array.from(c.deskPlanningTasks(rows,'2026-12-05'),x=>x.id),['skipped','other-day']);
});
test('hide completed habits uses only selected day tick, preserves partial counter and skip',()=>{
  const c=fixture({habitsShowCompleted:false});
  const rows=[{id:'complete',completedDates:['2026-12-05']},{id:'yesterday',completedDates:['2026-12-04']},{id:'counter',progress:{'2026-12-05':2}},{id:'skip',skippedDates:['2026-12-05']}];
  assert.deepEqual(Array.from(c.deskHabitItems(rows,'2026-12-05'),x=>x.id),['yesterday','counter','skip']);
});
test('alphabetic task sort preserves pinned/open grouping and stable equal-title order',()=>{
  const c=fixture({planningSortByTitle:true});
  const rows=[{id:'z',title:'Z'},{id:'done',title:'A',done:true},{id:'a1',title:'A'},{id:'pin',title:'Z',pinned:true},{id:'a2',title:'A'}];
  const before=JSON.stringify(rows);
  assert.deepEqual(Array.from(c.deskPlanningTasks(rows,'2026-12-05'),x=>x.id),['pin','a1','a2','z','done']);
  assert.equal(JSON.stringify(rows),before);
});
test('account/group name sorting is optional, stable, and independent',()=>{
  const c=fixture({financeSortAccountsByName:true,groupsSortByName:true}),rows=[{id:'z',name:'Z'},{id:'a1',name:'A'},{id:'a2',name:'A'}];
  assert.deepEqual(Array.from(c.deskFinanceAccounts(rows),x=>x.id),['a1','a2','z']);
  assert.deepEqual(Array.from(c.deskGroupItems(rows),x=>x.id),['a1','a2','z']);
  assert.equal(rows[0].id,'z');
});
test('settings expose native keyboard buttons with existing toggle action and checked state',()=>{
  const c=fixture({habitsShowCompleted:false});
  const html=c.renderDeskSettings('habits');
  assert.match(html,/<button type="button" class="switch/); assert.match(html,/data-action="toggle-pref"/);
  assert.match(html,/data-key="habitsShowCompleted"[^>]*role="switch" aria-checked="false"/);
  assert.equal(c.renderDeskSettings('university'),'');
});

test('all available desks have reachable settings gears with Management as parent',()=>{
  const c=fixture();
  Object.assign(c,{document:{addEventListener(){}},window:{addEventListener(){}},contactLoading:false,ICONS:new Proxy({}, {get:()=>''}),Cloud:{supportsGroups:true},groupsAvailable:()=>true,REAL_LOGIN_DISABLED:false,UNIVERSITY_DESK_AVAILABLE:false,periodViews:()=>[],ITEM_COLOR_DEFAULTS:{},ITEM_COLOR_CHOICES:[]});
  Object.assign(c.state,{profile:{gender:'male'},store:[],menuPanelOpen:true});
  vm.runInContext(fs.readFileSync(path.join(__dirname,'../frontend/demo/components/menu/menu.js'),'utf8'),c);
  const admin=c.renderAdminPanel();
  for(const kind of ['calendar','occasions','planning','habits','finance','groups']){
    assert.match(admin,new RegExp('data-sub="settings-'+kind+'"'));
    assert.equal(vm.runInContext(`MENU_PARENT['settings-${kind}']`,c),'admin');
  }
  assert.doesNotMatch(admin,/settings-university/);
  for(const [kind,key] of [['planning','planningShowCompleted'],['habits','habitsShowReport'],['finance','financeShowCombinedSavings'],['groups','groupsSortByName']]){
    c.state.menuSubView='settings-'+kind;
    assert.match(c.renderMenu(),new RegExp('data-key="'+key+'"'));
  }
});

test('desk order is fixed while unavailable or disabled desks remain hidden',()=>{
  const c=fixture({mainDesk:'finance'});
  Object.assign(c,{groupsAvailable:()=>true,REAL_LOGIN_DISABLED:false,periodViews:()=>[{}]}); c.state.guest=false;
  vm.runInContext(fs.readFileSync(path.join(__dirname,'../frontend/demo/components/workspace/workspace.js'),'utf8'),c);
  assert.deepEqual(Array.from(c.deskKeys()),['profile','occasionsDesktop','planning','habitsDesktop','financeDesktop','groupsDesktop','periodDesktop']);
  c.state.settings.prefs.occasionsEnabled=false;
  c.state.settings.prefs.habitsDeskEnabled=false;
  c.state.settings.prefs.groupsEnabled=false;
  assert.deepEqual(Array.from(c.deskKeys()),['profile','planning','financeDesktop','periodDesktop']);
  c.state.settings.prefs.mainDashboardDeskEnabled=false;
  assert.deepEqual(Array.from(c.deskKeys()),['profile','planning','financeDesktop','periodDesktop']);
  c.state.settings.prefs.profileAsDesk=false;
  assert.deepEqual(Array.from(c.deskKeys()),['planning','financeDesktop','periodDesktop']);
});

test('in-place completion updates repaint immediately only for a hidden-completed desk',()=>{
  const c=fixture({planningShowCompleted:false}); let renders=0; c.render=()=>renders++;
  c.refreshDeskCompletionVisibility('task'); assert.equal(renders,1);
  c.refreshDeskCompletionVisibility('habit'); assert.equal(renders,1);
  c.state.settings.prefs.habitsShowCompleted=false;
  c.refreshDeskCompletionVisibility('habit'); assert.equal(renders,2);
});
