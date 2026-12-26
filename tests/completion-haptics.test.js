const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const root = require('node:path').join(__dirname, '..');
function fixture(){
  const pulses = [], storage = {};
  const c = vm.createContext({state:{tasks:[],habits:[],profile:{userId:'me'}},today:new Date('2026-12-11T12:00:00Z'),
    dateKey:d=>d.toISOString().slice(0,10),parseDateKey:k=>new Date(k+'T12:00:00Z'),
    itemsForDate:()=>({habits:c.state.habits}), haptic:n=>pulses.push(n),
    localStorage:{getItem:k=>storage[k],setItem:(k,v)=>storage[k]=v},
    document:{querySelectorAll:()=>[],addEventListener:()=>{}},CSS:{escape:String},setInterval:fn=>{c.tick=fn;return 1;},clearInterval:()=>{},
    cloudSync:()=>{},Cloud:{},groupMarkHabit:()=>{},groupMarkTask:()=>{},habitOccursOnDate:()=>true,
    showToast:()=>{},t:String,syncAndroidSchedule:()=>{},syncPushSchedule:()=>{}});
  for(const name of ['frontend/demo/components/items/items.js','frontend/demo/js/core/trackers.js'])
    vm.runInContext(fs.readFileSync(require('node:path').join(root,name),'utf8'),c);
  c.syncTaskDom=()=>{}; c.paintCheckbox=()=>{};
  return {c,pulses,storage};
}
const day='2026-12-11';
const cb=(action,id,extra={})=>({dataset:{action,id,date:day,...extra}});
test('task completion pulses once; repeated set, undo and future completion stay silent',()=>{
  const {c,pulses}=fixture(); c.state.tasks=[{id:'a',done:false}];
  c.applyQuicksetState(cb('toggle-task','a'),true); assert.deepEqual(pulses,[35]);
  c.applyQuicksetState(cb('toggle-task','a'),true);
  c.applyQuicksetState(cb('toggle-task','a'),false); assert.deepEqual(pulses,[35]);
  c.applyQuicksetState(cb('toggle-task','a',{date:'2026-12-12'}),true);
  assert.equal(c.state.tasks[0].done,true); assert.deepEqual(pulses,[35]);
});
test('finishing last subtask emits a single parent completion pulse',()=>{
  const {c,pulses}=fixture(); c.state.tasks=[{id:'a',done:false,subtasks:[{id:'s',date:day,done:false}]}];
  c.applyQuicksetState(cb('toggle-subtask','s',{taskId:'a',subId:'s'}),true);
  assert.equal(c.state.tasks[0].done,true); assert.deepEqual(pulses,[35]);
});
test('only reaching all scheduled personal habits emits the milestone',()=>{
  const {c,pulses}=fixture(); c.state.habits=[{id:'a',completedDates:[]},{id:'b',completedDates:[]},{id:'shared',groupId:'g',completedDates:[]}];
  c.applyQuicksetState(cb('toggle-habit','a'),true); assert.deepEqual(pulses,[]);
  c.applyQuicksetState(cb('toggle-habit','shared'),true); assert.deepEqual(pulses,[]);
  c.applyQuicksetState(cb('toggle-habit','b'),true); assert.deepEqual(pulses,[60]);
  c.applyQuicksetState(cb('toggle-habit','b'),true); assert.deepEqual(pulses,[60]);
  c.applyQuicksetState(cb('toggle-habit','b'),false); assert.deepEqual(pulses,[60]);
});
test('counter reaches milestone through same transition; painting and syncing stay silent',()=>{
  const {c,pulses}=fixture(); const h={id:'a',completedDates:[],tracker:{kind:'counter',target:2}}; c.state.habits=[h];
  c.habitCount('a',day,1); assert.deepEqual(pulses,[]);
  c.habitCount('a',day,1); assert.deepEqual(pulses,[60]);
  c.paintTracker(h,day); c.syncTrackerTick(h,day); assert.deepEqual(pulses,[60]);
  c.habitTrackerReset('a',day); assert.deepEqual(pulses,[60]);
});

