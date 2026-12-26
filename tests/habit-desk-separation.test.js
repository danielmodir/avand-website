const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

const source = fs.readFileSync(path.join(__dirname, '../frontend/demo/components/workspace/workspace.js'), 'utf8');

test('planning desk omits habits while the habit desk shows the same records', () => {
  const habit = {id:'habit-1', title:'Read'};
  const context = vm.createContext({
    window:{innerWidth:1280},
    state:{guest:false, habits:[habit], settings:{prefs:{}}, activeDesktopIndex:0, desktopTitleMenuOpen:false},
    pref:key => ['occasionsEnabled','profileAsDesk'].includes(key) ? false : true,
    periodViews:()=>[], groupsAvailable:()=>false, REAL_LOGIN_DISABLED:false,
    FinanceDesk:{renderDesk:()=>'<finance></finance>'},
    MainDashboard:{render:()=>'<main-dashboard></main-dashboard>',sourceAction:()=>''},
    t:key=>key, dig:String,
    renderHomeCalWidget:()=>'',
    renderHabitSummary:()=>'<habit-summary></habit-summary>',
    dateKey:()=> '2026-11-22',
    itemsForDate:()=>({tasks:[],habits:[habit],events:[]}),
    taskStatusOn:()=>null,
    renderItemSections:(_tasks, habits)=>`<planning-habits>${habits.map(h=>h.id).join(',')}</planning-habits>`,
    renderHabitsSection:habits=>`<habit-list>${habits.map(h=>h.id).join(',')}</habit-list>`,
    habitRow:(h,d)=>{assert.ok(d instanceof Date); return `<habit-row>${h.id}</habit-row>`;},
    habitGoalStats:()=>({currentStreak:2,bestStreak:4,successRate:0.75,totalDone:8,current:{done:2,target:3}}),habitTracker:()=>null,
    escapeAttr:String, escapeHtml:String,
    ICONS:{chevronLeft:'',chevronRight:''},
    syncPeriodDeskOnCalendar:()=>{}
  });
  vm.runInContext(fs.readFileSync(path.join(__dirname,'../frontend/demo/js/core/desk-settings.js'),'utf8'),context);
  vm.runInContext(source, context);
  const html = context.renderDesktops(new Date(2026,10,22), {tasks:[],habits:[habit],events:[]});
  assert.match(html, /<planning-habits><\/planning-habits>/);
  assert.doesNotMatch(html, /stat-ring-habits|habit-color/);
  assert.match(html, /<habit-row>habit-1<\/habit-row>/);
  assert.deepEqual(Array.from(context.deskKeys()), ['planning', 'habitsDesktop', 'financeDesktop']);
});

test('habit desk shows only the selected day without All habits or progress-calendar controls', () => {
  const todayHabit = {id:'today',title:'Today'};
  const otherHabit = {id:'other',title:'Other'};
  const context = vm.createContext({
    state:{habits:[todayHabit, otherHabit],settings:{prefs:{}}},pref:()=>true,
    itemsForDate:()=>({habits:[todayHabit]}),
    dateKey:()=> '2026-11-22', t:key=>key, dig:String,
    habitRow:(h,d)=>{assert.ok(d instanceof Date); return `<habit-row>${h.id}</habit-row>`;},
    habitGoalStats:()=>({currentStreak:2,bestStreak:4,successRate:0.75,totalDone:8,current:{done:2,target:3}}),habitTracker:()=>null,
    escapeAttr:String, escapeHtml:String, ICONS:{chevronDown:''},
  });
  vm.runInContext(fs.readFileSync(path.join(__dirname,'../frontend/demo/js/core/desk-settings.js'),'utf8'),context);
  vm.runInContext(source, context);
  const html = context.renderHabitDesk(new Date(2026,10,22), [todayHabit]);
  assert.match(html, /<habit-row>today<\/habit-row>/);
  assert.doesNotMatch(html, /data-id="other"|allHabits|habitCurrentStreak|habit-cal-select/);
  assert.equal(context.state.habits.length, 2);
  assert.equal((html.match(/<habit-row>today<\/habit-row>/g) || []).length, 1);
});

test('an empty selected day hides the habit section even when other habits exist', () => {
  const c = vm.createContext({ state:{habits:[{id:'another-day'}]} });
  vm.runInContext(source, c);
  assert.equal(c.renderHabitDesk(new Date(2026,10,22), []), '');
  assert.equal(c.state.habits.length, 1);
});
