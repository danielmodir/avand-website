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
test('friend group keeps split actions and drops planning actions',()=>{
  const c=fixture();
  const html=c.groupThreadMarkup(group({admin:true}));
  assert.match(html,/data-gv="splits"/);
  assert.match(html,/data-gv="more"/);
  assert.match(html,/data-gv="close"/);
  assert.doesNotMatch(html,/data-gv-kind|group-view-day/);
});

test('group display preferences sort rows and hide member counts while keeping owner role',()=>{
  const c=fixture(); c.state.groups=[group({name:'Z'}),group({id:'a',name:'A'})];
  c.pref=key=>key==='groupsSortByName';
  const html=c.renderGroupsPane(new Date());
  assert.ok(html.indexOf('<b>A</b>')<html.indexOf('<b>Z</b>'));
  assert.doesNotMatch(html,/groupMembersN/); assert.match(html,/groupOwnerBadge/);
  assert.equal(c.state.groups[0].name,'Z');
});
test('loading a legacy group preserves its raw records without putting them on personal desks',()=>{
  const source=fs.readFileSync('frontend/demo/js/core/groups.js','utf8');
  const start=source.indexOf('function applyGroupsPayload(');
  const end=source.indexOf('/* The item',start);
  const personal={id:'personal'}, legacy={id:'legacy',groupId:'g'};
  const payload={groups:[group({})],items:[{id:'legacy',kind:'task',group:'g'}]};
  let cached;
  const c=vm.createContext({state:{tasks:[personal,legacy],habits:[],events:[]},ITEM_COLOR_CHOICES:['black'],
    saveGroupsCache(value){cached=value;}});
  vm.runInContext(source.slice(start,end),c);
  c.applyGroupsPayload(payload);
  assert.deepEqual(Array.from(c.state.tasks),[personal]);
  assert.equal(c.state.groups[0].id,'g');
  assert.equal(cached,payload);
  assert.equal(payload.items[0].id,'legacy');
});
