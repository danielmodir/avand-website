const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
function fixture(){
  const c=vm.createContext({document:{addEventListener(){}},window:{addEventListener(){}},state:{groups:[],tasks:[],habits:[],events:[]},today:new Date(),typeLabel:String,ICONS:new Proxy({}, {get:()=>'<svg></svg>'}),t:k=>k,dig:String,escapeHtml:s=>String(s).replace(/</g,'&lt;'),escapeAttr:String,lang:()=> 'en',dateKey:()=> '2026-12-05',formatDateLabel:String,sortEvents:x=>x,eventCard:x=>x.title,taskRow:x=>x.title,habitRow:x=>x.title});
  vm.runInContext(fs.readFileSync(require('node:path').join(__dirname,'../frontend/demo/components/groups/groups.js'),'utf8'),c);
  const items = fs.readFileSync('frontend/demo/components/items/items.js','utf8');
  vm.runInContext(items.slice(items.indexOf('function sharedThreadDate('),items.indexOf('function taskRow(')),c);
  c.occursOnDate = item => item.date==='2026-12-05';
  c.habitOccursOnDate = () => false;
  c.isItemPendingDeletion = () => false;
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

test('group threads keep past, undated and future work, with today and the closest deadlines first',()=>{
  const c=fixture();
  c.state.tasks=[
    {groupId:'g',title:'undated'},
    {groupId:'g',title:'past',date:'2026-12-03'},
    {groupId:'g',title:'later deadline',date:'2026-12-11'},
    {groupId:'g',title:'today task',date:'2026-12-05'},
    {groupId:'g',title:'near deadline',date:'2026-12-06'},
    {groupId:'other',title:'unrelated'},
  ];
  const html=c.groupThreadMarkup(group({}));
  const titles=['today task','near deadline','later deadline','past','undated'];
  assert(titles.every((title,index)=>html.includes(title)&&(!index||html.indexOf(title)>html.indexOf(titles[index-1]))));
  assert.doesNotMatch(html,/unrelated/);
});
test('group owners and admins can add work from the thread and members keep the split action',()=>{
  const c=fixture();
  const html=c.groupThreadMarkup(group({admin:true}));
  assert.match(html,/data-gv="splits"/);
  assert.match(html,/data-gv="more"/);
  assert.match(html,/data-gv="close"/);
  assert.equal((html.match(/data-gv="add-item"/g)||[]).length,3);
  assert.doesNotMatch(html,/group-message-form|group-message-list/);
  assert.doesNotMatch(c.groupThreadMarkup(group({owner:false,admin:false})),/data-gv="add-item"/);
});

test('group display preferences sort rows and hide member counts while keeping owner role',()=>{
  const c=fixture(); c.state.groups=[group({name:'Z'}),group({id:'a',name:'A'})];
  c.pref=key=>key==='groupsSortByName';
  const html=c.renderGroupsPane(new Date());
  assert.ok(html.indexOf('<b>A</b>')<html.indexOf('<b>Z</b>'));
  assert.doesNotMatch(html,/groupMembersN/); assert.match(html,/groupOwnerBadge/);
  assert.equal(c.state.groups[0].name,'Z');
});
test('loading a legacy group restores saved items and keeps their group scope',()=>{
  const source=fs.readFileSync('frontend/demo/js/core/groups.js','utf8');
  const start=source.indexOf('function applyGroupsPayload(');
  const end=source.indexOf('/* The item',start);
  const personal={id:'personal'}, legacy={id:'legacy',groupId:'g'};
  const payload={groups:[group({})],items:[{id:'legacy',kind:'task',group:'g'}]};
  let cached;
  const c=vm.createContext({state:{tasks:[personal,legacy],habits:[],events:[]},ITEM_COLOR_CHOICES:['black'],
    GROUP_KIND_KEY:{task:'tasks'},normalizeSubtask:s=>s,projectGroupMarks(){},groupById(id){return c.state.groups.find(g=>g.id===id);},saveGroupsCache(value){cached=value;}});
  vm.runInContext(source.slice(start,end),c);
  c.applyGroupsPayload(payload);
  assert.deepEqual(Array.from(c.state.tasks.filter(row=>!row.groupId)),[personal]);
  assert.equal(c.state.tasks.find(row=>row.id==='legacy').groupId,'g');
  assert.equal(c.state.groups[0].id,'g');
  assert.equal(cached,payload);
  assert.equal(payload.items[0].id,'legacy');
});
