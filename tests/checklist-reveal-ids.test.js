const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
function fixture(){
 const c=vm.createContext({document:{addEventListener(){}},window:{innerWidth:1280},state:{expandedTasks:{},expandedHabits:{},sectionExpanded:{tasks:true,habits:true},sectionCollapsed:{}},dateKey:d=>d.toISOString().slice(0,10),pref:()=>false,t:String,dig:String,escapeHtml:String,escapeAttr:String,groupStyleAttr:()=>'',groupRowBadge:()=>'',ICONS:{chevronDown:'<svg></svg>'}});
 for(const path of ['frontend/demo/js/core/personalization.js','frontend/demo/components/items/items.js','frontend/demo/js/core/checklists.js'])vm.runInContext(fs.readFileSync(path,'utf8'),c);
 c.taskOverdue=()=>false;
 return c;
}
const day=new Date('2026-12-12T12:00:00Z');
const task={id:'same-id',title:'Task',pinned:false,subtasks:[{id:'step',title:'Step'}]};
const habit={id:'same-id',title:'Habit',completedDates:[],subhabits:[{id:'step',title:'Step',completedDates:[]}]};
const ids=html=>[...html.matchAll(/id="(checklist-reveal-[^"]+)"/g)].map(m=>m[1]);
test('same rendered item sections retain exact HTML after unrelated row rendering',()=>{
 const c=fixture(),first=c.renderItemSections([task],[habit],[],day,'home-planning');
 c.taskRow({...task,id:'unrelated'},'2026-12-13','calendar-day');
 c.habitRow({...habit,id:'unrelated'},day,'day-sheet');
 assert.equal(c.renderItemSections([task],[habit],[],day,'home-planning'),first);
 assert.equal(ids(first).length,2);
});
test('source scope, type and date separate simultaneous reveals and preserve aria targets',()=>{
 const c=fixture();
 const html=['home-planning','home-habits','calendar-day','day-sheet','group-thread-g1'].map(scope=>c.renderItemSections([task],[habit],[],day,scope)).join('')+c.renderItemSections([task],[habit],[],new Date('2026-12-13T12:00:00Z'),'calendar-day');
 const reveals=ids(html),controls=[...html.matchAll(/aria-controls="(checklist-reveal-[^"]+)"/g)].map(m=>m[1]);
 assert.equal(reveals.length,12);assert.equal(new Set(reveals).size,12);assert.deepEqual([...new Set(controls)],reveals);
});
test('scope and record encoding cannot collide through punctuation or escape-like IDs',()=>{
 const c=fixture(),values=['a-b','a_2d_b','a--b','a:b','a b','a/b','a.b','a%b'];
 assert.equal(new Set(values.map(id=>c.checklistRevealId('task',id,'2026-12-12','day-sheet'))).size,values.length);
 assert.notEqual(c.checklistRevealId('task','b--c','d','a'),c.checklistRevealId('task','c','d','a--b'));
});
