const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
function fixture(handler){
 const c=vm.createContext({REAL_LOGIN_DISABLED:false,state:{guest:false,profile:{userId:'owner'},events:[]},
  Cloud:{hasSession:()=>true,googleCalendar:handler},document:{hidden:false,addEventListener(){}},setInterval(){},
  render(){},dateKey:d=>d.toISOString().slice(0,10)});
 const state=fs.readFileSync('frontend/demo/js/core/state.js','utf8');
 vm.runInContext(state.slice(state.indexOf('function occursOnDate('),state.indexOf('/* A date\'s year')),c);
 vm.runInContext(fs.readFileSync('frontend/demo/js/core/google-calendar.js','utf8')+'\nglobalThis.calendar=GoogleCalendar;',c);
 return c;
}
const event={id:'gcal-instance',date:'2026-12-15',endDate:'2026-12-17',timeMode:'range',startTime:'22:00',endTime:'00:00',recurrence:{mode:null},notification:{type:null}};
test('imported midnight ends are exclusive and continuation days do not repeat the start time',async()=>{
 const c=fixture(async()=>({enabled:true,connected:true,events:[event]}));await c.calendar.refresh();
 const day=key=>new Date(key+'T00:00:00Z');
 assert.equal(c.calendar.forDate(day('2026-12-15'))[0].startTime,'22:00');
 assert.equal(c.calendar.forDate(day('2026-12-16'))[0].startTime,null);
 assert.equal(c.calendar.forDate(day('2026-12-17')).length,0);
 assert.equal(c.state.events.length,0,'personal document is untouched');
 assert.equal(c.calendar.rows()[0].startTime,'22:00','projection never mutates snapshot');
});
test('a late calendar response cannot restore a signed-out or switched owner',async()=>{
 let resolve;const c=fixture(()=>new Promise(r=>resolve=r)),pending=c.calendar.refresh();
 c.calendar.clear();c.state.profile.userId='next-owner';resolve({connected:true,events:[event]});await pending;
 assert.equal(c.calendar.rows().length,0);
});
test('guest gates hide an existing imported snapshot without changing personal records',async()=>{
 const c=fixture(async()=>({enabled:true,connected:true,events:[event]}));await c.calendar.refresh();
 c.state.guest=true;assert.equal(c.calendar.rows().length,0);c.state.guest=false;c.calendar.clear();
 assert.equal(c.calendar.rows().length,0);assert.equal(c.state.events.length,0);
});
