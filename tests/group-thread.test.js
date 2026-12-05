const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
function fixture(){
  const c=vm.createContext({document:{addEventListener(){}},window:{addEventListener(){}},state:{groups:[]},ICONS:new Proxy({}, {get:()=>'<svg></svg>'}),t:k=>k,dig:String,escapeHtml:s=>String(s).replace(/</g,'&lt;'),escapeAttr:String,lang:()=> 'en',dateKey:()=> '2026-12-05',formatDateLabel:String,sortEvents:x=>x,eventCard:x=>x.title,taskRow:x=>x.title,habitRow:x=>x.title});
  vm.runInContext(fs.readFileSync(require('node:path').join(__dirname,'../frontend/demo/components/groups/groups.js'),'utf8'),c);
  c.pref=key=>key==='groupsShowMemberCount';
  vm.runInContext(fs.readFileSync(require('node:path').join(__dirname,'../frontend/demo/js/core/desk-settings.js'),'utf8'),c);
  c.groupById=id=>c.state.groups.find(g=>g.id===id);
  return c;
}
const group=extra=>({id:'g',name:'Study <team>',color:'var(--primary)',owner:true,members:[{id:'me',name:'Me',me:true}],...extra});
test('group overview uses one accessible avatar/name row per real group',()=>{
  const c=fixture(); c.state.groups=[group({}),group({id:'other',name:'Work',owner:false})];
  c.itemsForDate=()=>({tasks:[],habits:[],events:[]});
  const html=c.renderGroupsPane(new Date());
  assert.match(html,/class="groups-list"/); assert.equal((html.match(/class="group-person"/g)||[]).length,2);
  assert.doesNotMatch(html,/group-tile|groups-grid/); assert.match(html,/Study &lt;team>/);
});
test('thread keeps only the group items and offers direct supported actions to admins',()=>{
  const c=fixture(); c.itemsForDate=()=>({tasks:[{groupId:'g',title:'Real task'},{groupId:'other',title:'Other task'}],habits:[],events:[]});
  const html=c.groupThreadMarkup(group({admin:true}),new Date());
  assert.match(html,/Real task/); assert.doesNotMatch(html,/Other task/);
  for(const kind of ['task','habit','event']) assert.match(html,new RegExp('data-gv-kind="'+kind+'"'));
  assert.doesNotMatch(html,/data-gv-kind="(?:message|debt)"/);
  assert.match(html,/data-gv="more"/); assert.match(html,/data-gv="close"/);
});

test('group display preferences sort rows and hide member counts while keeping owner role',()=>{
  const c=fixture(); c.state.groups=[group({name:'Z'}),group({id:'a',name:'A'})];
  c.pref=key=>key==='groupsSortByName';
  const html=c.renderGroupsPane(new Date());
  assert.ok(html.indexOf('<b>A</b>')<html.indexOf('<b>Z</b>'));
  assert.doesNotMatch(html,/groupMembersN/); assert.match(html,/groupOwnerBadge/);
  assert.equal(c.state.groups[0].name,'Z');
});
test('members cannot add by UI or forged handler calls; valid action retains thread',()=>{
  const c=fixture(); const g=group({owner:false,admin:false}); c.state.groups=[g]; c.itemsForDate=()=>({tasks:[],habits:[],events:[]});
  assert.doesNotMatch(c.groupThreadMarkup(g,new Date()),/data-gv-kind/);
  const calls=[]; c.openPopup=(...args)=>calls.push(args);
  c.openGroupItem('task',{},g.id); assert.equal(calls.length,0);
  g.admin=true; c.openGroupItem('message',{},g.id); assert.equal(calls.length,0);
  c.openGroupItem('habit',{},g.id); assert.equal(calls.length,1); assert.equal(calls[0][0],'habit');
  assert.equal(vm.runInContext('popupPresetGroup',c),'g');
});
