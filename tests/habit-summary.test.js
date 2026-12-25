const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const core = path.join(__dirname, '../frontend/demo/js/core');
function fixture() {
  class FixedDate extends Date { constructor(...args){super(...(args.length?args:[2026,11,4]));} }
  const c = vm.createContext({Date:FixedDate,state:{habits:[],tasks:[],events:[],settings:{calendarSystem:'gregorian',weekStartDay:'monday'}}, today:new Date(2026,11,4), t:k=>k, dig:String, escapeHtml:String, escapeAttr:String, lang:()=> 'en'});
  for(const name of ['icons.js','dates.js','calendars.js','habit-goals.js']) vm.runInContext(fs.readFileSync(path.join(core,name),'utf8'),c);
  const stateCode=fs.readFileSync(path.join(core,'state.js'),'utf8');
  vm.runInContext(stateCode.slice(stateCode.indexOf('function habitOccursOnDate'),stateCode.indexOf('/* A missing flag')),c);
  vm.runInContext(fs.readFileSync(path.join(core,'habit-summary.js'),'utf8'),c);
  return c;
}
const on=key=>new Date(key+'T12:00:00');
const habit=(extra={})=>({id:'h',title:'Read',startDate:'2026-11-30',recurrence:{mode:'daily',interval:1},completedDates:[],...extra});

test('daily summary counts scheduled records, skips partial and skipped statuses',()=>{
  const c=fixture();
  c.state.habits=[habit({completedDates:['2026-12-04']}),habit({id:'counter',progress:{'2026-12-04':2},tracker:{kind:'counter',target:3}}),habit({id:'skip',skippedDates:['2026-12-04']}),habit({id:'off',recurrence:{mode:'weekdays',weekdays:[1]}})];
  const s=c.habitSummaryData(on('2026-12-04'));
  assert.equal(s.day.required,3); assert.equal(s.day.done,1); assert.equal(s.day.percent,33);
  assert.equal(s.week.length,7); assert.equal(s.week[6].key,'2026-12-04');
});
test('empty and future dates never invent completion',()=>{
  const c=fixture();
  assert.equal(c.habitSummaryData(on('2026-12-04')).day.percent,null);
  c.state.habits=[habit({completedDates:['2026-12-05']})];
  const s=c.habitSummaryData(on('2026-12-05'));
  assert.equal(s.day.done,0); assert.equal(s.day.future,true); assert.equal(s.day.percent,null);
});
test('shared records count and pending deletions follow itemsForDate',()=>{
  const c=fixture(); c.state.habits=[habit()]; c.isItemPendingDeletion=()=>true;
  c.FriendActivity={forDate:(kind,key)=>kind==='habit'?[{id:'friend-1',completedDates:[key]}]:[]};
  const s=c.habitSummaryData(on('2026-12-04'));
  assert.equal(s.day.required,1); assert.equal(s.day.done,1); assert.equal(s.streak,null);
});
test('streak keeps off days and today open, invalidates after historical edits',()=>{
  const c=fixture(); const h=habit({startDate:'2026-11-30',recurrence:{mode:'weekdays',weekdays:[1,3,5]},completedDates:['2026-11-30','2026-12-02']}); c.state.habits=[h];
  let s=c.habitSummaryData(on('2026-12-04')); assert.equal(s.streak.current,2); assert.equal(s.streak.best,2);
  h.completedDates.splice(0,1); s=c.habitSummaryData(on('2026-12-04')); assert.equal(s.streak.current,1); assert.equal(s.streak.best,1);
});
test('streak calculation is cached, honors weekly targets and ignores future logs',()=>{
  const c=fixture(); c.state.habits=[habit({startDate:'2026-11-23',goal:{period:'weekly',target:2},completedDates:['2026-11-23','2026-11-24','2026-11-30','2026-12-01','2026-12-07']})];
  const original=c.habitGoalStats; let calls=0; c.habitGoalStats=(...args)=>{calls++;return original(...args);};
  let s=c.habitSummaryData(on('2026-12-04')); assert.equal(s.streak.current,2); assert.equal(s.streak.period,'weekly');
  c.habitSummaryData(on('2026-12-04')); assert.equal(calls,1);
});
test('end dates stop weekly chart obligations and renderer is accessible',()=>{
  const c=fixture(); c.state.habits=[habit({endDate:'2026-12-02',completedDates:['2026-12-02']})];
  const s=c.habitSummaryData(on('2026-12-04')); assert.equal(s.day.required,0); assert.equal(s.week[4].done,1);
  assert.match(c.renderHabitSummary(on('2026-12-04')),/role="img"/);
});
