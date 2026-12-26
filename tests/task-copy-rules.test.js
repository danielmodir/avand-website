const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

function planner(){
  const source = fs.readFileSync('frontend/demo/components/popup/popup.js','utf8');
  const state = fs.readFileSync('frontend/demo/js/core/state.js','utf8');
  const context = vm.createContext({
    dateKey: date => date.toISOString().slice(0,10),
    parseDateKey: key => new Date(key+'T12:00:00Z'),
    addDays: (date,n) => new Date(date.getTime()+n*86400000),
    stepYear: () => new Date('2027-01-01T12:00:00Z'),
    daysBetween: (a,b) => Math.floor((b-a)/86400000),
    taskStatusOn: (task,key) => task.statusByDate?.[key] || (task.done ? 'done' : task.skipped ? 'not_done' : null),
    isItemPendingDeletion: () => false,
  });
  vm.runInContext(state.slice(state.indexOf('function occursOnDate'),state.indexOf('/* A date\'s year/month/day'))+
    source.slice(source.indexOf('function taskTitleFamily'),source.indexOf('async function submitPopup')),context);
  return context.planTaskName;
}
const date = '2026-12-19';
const draft = {title:'تمرین',date,recurrence:{mode:null}};

test('a same-day active copy is blocked and resolved copies are numbered in order',()=>{
  const plan=planner();
  const first={id:'a',title:'تمرین',date};
  assert.equal(plan(draft,[first]).error,'duplicateTaskPending');
  first.skipped=true;
  const second=plan(draft,[first]);
  assert.equal(second.renames[0].title,'تمرین #1');
  assert.equal(second.title,'تمرین #2');
  first.title='تمرین #۱';
  const third=plan(draft,[first,{id:'b',title:second.title,date,done:true}]);
  assert.equal(third.title,'تمرین #3');
  assert.equal(third.renames.length,0);
  assert.equal(plan({...draft,date:'2026-12-20'},[first]).title,'تمرین');
});

test('overlapping pending occurrences are checked across a recurring schedule',()=>{
  const plan=planner();
  const scheduled={...draft,recurrence:{mode:'interval',interval:2}};
  assert.equal(plan(scheduled,[{...draft,date:'2026-12-21'}]).error,'duplicateTaskSchedule');
  assert.equal(plan(scheduled,[{...draft,date:'2026-12-20'}]).title,'تمرین');
});

test('recurring date ranges include the last day and never match past it',()=>{
  const plan=planner();
  const scheduled={...draft,timeMode:'range',endDate:'2026-12-21',recurrence:{mode:'interval',interval:2}};
  assert.equal(plan(scheduled,[{...draft,date:'2026-12-21'}]).error,'duplicateTaskSchedule');
  assert.equal(plan(scheduled,[{...draft,date:'2026-12-23'}]).title,'تمرین');
});

