const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
function fixture(when='2026-12-04'){
  const c=vm.createContext({today:new Date(when+'T12:00:00'),state:{settings:{prefs:{occasionCountdowns:{}}}},HIJRI_MONTH_STARTS:[],
    calendarParts:d=>({y:d.getFullYear(),m:d.getMonth()+1,d:d.getDate()}),
    dateKey:d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-'),
    addDays:(d,n)=>new Date(d.getFullYear(),d.getMonth(),d.getDate()+n)});
  vm.runInContext(fs.readFileSync(require.resolve('../frontend/demo/js/core/occasion-details.js'),'utf8'),c);return c;
}
test('occasion countdown is zero today and rolls a past observance into next year',()=>{
  const c=fixture();c.state.settings.prefs.occasionCountdowns={'gregorian:12:4:today':'Today','gregorian:12:3:past':'Past'};
  const rows=c.occasionCountdownRows();
  assert.equal(rows[0].days,0);assert.equal(rows[1].date,'2027-12-03');
  c.state.settings.prefs.occasionCountdowns={};assert.equal(c.occasionCountdownRows().length,0);
});
test('leap-day countdown remains available when the next occurrence is more than a year away',()=>{
  const c=fixture('2026-01-01');c.state.settings.prefs.occasionCountdowns={'gregorian:2:29:leap':'Leap'};
  assert.equal(c.occasionCountdownRows()[0].date,'2028-02-29');
});
test('every local occasion has bilingual source-backed description data',()=>{
  const root=require('node:path').join(__dirname,'../frontend/assets/data/');
  const rows=JSON.parse(fs.readFileSync(root+'occasions.json','utf8'));
  const data=JSON.parse(fs.readFileSync(root+'occasion-descriptions.json','utf8'));
  for(const row of rows){const entry=data.entries[row.event_name];assert.ok(entry,row.event_name);assert.ok(entry.fa&&entry.en);assert.ok(entry.sources.length);assert.ok(entry.sources.every(source=>/^https:\/\//.test(source.url)));}
});
