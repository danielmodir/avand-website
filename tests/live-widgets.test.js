const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const source=fs.readFileSync('frontend/demo/js/core/live-widgets.js','utf8');
function fixture(base='/api/v1'){
 const events={},calls=[],intervals=[],geo=[];
 const c=vm.createContext({URL,AbortController,Date,JSON,Number,Promise,setTimeout,clearTimeout,setInterval:fn=>intervals.push(fn),
  TOOJIBEE_CONFIG:{apiBase:base},state:{profile:{userId:'alice'},guest:false,activeDesktopIndex:0},
  window:{location:{origin:'http://127.0.0.1:8742'}},document:{hidden:false,activeElement:null,addEventListener:(name,fn)=>events[name]=fn,querySelector:s=>s==='[data-live-market]'?{}:null},
  navigator:{geolocation:{getCurrentPosition:(ok,fail)=>geo.push({ok,fail})}},
  financeDisplayNumber:value=>Number(value).toLocaleString('en-US'),pref:()=>false,lang:()=> 'en',dig:String,t:String,escapeHtml:String,
  publicCalendarFile:async name=>{assert.equal(name,'public-widgets.json');return {market:{items:[{id:'usd',price_toman:4321,updated_at:'2026-12-15T10:00:00Z'}]},weather:{temperature:11,code:0,updated_at:'2026-12-15T10:00:00Z',source:'MET Norway'}};},
  matchMedia:()=>({matches:false}),MainDashboard:{refresh(){}},
  fetch:async url=>{calls.push(url);return {ok:true,json:async()=>url.includes('/weather')?{temperature:18,code:2,updated_at:'2026-12-15T10:00:00Z'}:{items:[{id:'usd',price_toman:1234,updated_at:'2026-12-15T10:00:00Z',stale:true}]}};}});
 vm.runInContext(source+';globalThis.live=LiveWidgets;',c);
 const click=selector=>events.click({target:{closest:s=>s===selector?{}:null}});
 return {c,calls,geo,intervals,click};
}
const settle=()=>new Promise(resolve=>setImmediate(resolve));
test('market uses only the project origin, formats toman and keeps the stale indication',async()=>{
 const f=fixture();f.c.live.render('W12');await settle();const html=f.c.live.render('W12');
 assert.match(html,/1,234/);assert.match(html,/liveStale/);
 assert.equal(f.calls.length,1);assert.match(f.calls[0],/^http:\/\/127\.0\.0\.1:8742\/api\/v1\/public\/market$/);
});
test('unconfigured or foreign data origins never cause a browser provider request',async()=>{
 for(const base of ['', 'https://external.test/api']){const f=fixture(base);f.c.live.render('W12');f.c.live.render('W13');await settle();assert.equal(f.calls.length,0);
  assert.match(f.c.live.render('W12'),/4,321/);assert.match(f.c.live.render('W13'),/11°/);}
 const f=fixture('');f.c.live.render('W13');f.click('[data-weather-locate]');assert.equal(f.geo.length,0);
});
test('weather asks for location only on click, rounds it and clears it on account change',async()=>{
 const f=fixture();f.c.live.render('W13');assert.equal(f.geo.length,0);f.click('[data-weather-locate]');assert.equal(f.geo.length,1);
 f.geo[0].ok({coords:{latitude:35.712345,longitude:51.412345}});await settle();
 assert.ok(f.calls.some(url=>url.includes('lat=35.7&lon=51.4')));assert.ok(f.calls.every(url=>!url.includes('35.712345')));
 assert.match(f.c.live.render('W13'),/18°/);f.c.state.profile.userId='bob';assert.doesNotMatch(f.c.live.render('W13'),/18°/);
});
test('a late geolocation result cannot populate a new account',async()=>{
 const f=fixture();f.c.live.render('W13');f.click('[data-weather-locate]');f.c.state.profile.userId='bob';f.c.live.render('W13');
 f.geo[0].ok({coords:{latitude:35.7,longitude:51.4}});await settle();assert.equal(f.calls.length,0);
});
