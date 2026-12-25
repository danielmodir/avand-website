const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const source = fs.readFileSync('frontend/demo/js/core/live-widgets.js','utf8');
const origin = 'http://127.0.0.1:8742';
const published = origin+'/assets/data/public-widgets.json';

function fixture(base='/api/v1', options={}){
  const events={},calls=[],geo=[];
  let now=Date.parse('2026-12-19T13:15:00Z'), missed=false;
  class Clock extends Date {static now(){return now;}}
  const weather=(temperature,time)=>({temperature,code:0,updated_at:time,source:'MET Norway'});
  const data={market:{items:[{id:'usd',price_toman:4321,updated_at:'2026-12-19T13:00:00Z'}]},
    weather:{...weather(11,'2026-12-19T13:00:00Z'),forecast:[
      weather(11,'2026-12-19T13:00:00Z'),weather(15,'2026-12-19T14:00:00Z')
    ]}};
  const c=vm.createContext({URL,AbortController,Date:Clock,setTimeout,clearTimeout,setInterval(){},
    TOOJIBEE_CONFIG:{apiBase:base},state:{profile:{userId:'alice'},guest:false},
    window:{location:{origin,href:origin+'/demo/'},addEventListener(){}},
    document:{hidden:false,addEventListener:(name,fn)=>events[name]=fn,querySelector:()=>null,querySelectorAll:()=>[]},
    navigator:{geolocation:{getCurrentPosition:(ok,fail)=>geo.push({ok,fail})}},
    financeDisplayNumber:value=>Number(value).toLocaleString('en-US'),pref:()=>false,lang:()=> 'en',dig:String,t:String,escapeHtml:String,
    fetch:async url=>{
      calls.push(url);
      if(url===published&&options.missOnce&&!missed){missed=true;throw Error('offline');}
      return {ok:true,json:async()=>url===published?data:url.includes('/weather')?weather(18,'2026-12-19T13:10:00Z'):
        {items:[{id:'usd',price_toman:1234,updated_at:'2026-12-19T13:10:00Z',stale:true}]}};
    }});
  vm.runInContext(fs.readFileSync('frontend/demo/js/core/icons.js','utf8'),c);
  vm.runInContext(source+';globalThis.live=LiveWidgets;',c);
  const click=action=>events.click({target:{closest:()=>({dataset:{liveAction:action}})}});
  return {c,calls,geo,click,advance:ms=>{now+=ms;}};
}
const settle=()=>new Promise(resolve=>setImmediate(resolve));

test('market uses the newer same-origin quote and shows its currency without the status footer',async()=>{
  const f=fixture();
  f.c.live.render('W12');
  await settle();
  const html=f.c.live.render('W12');
  assert.match(html,/1,234/);
  assert.match(html,/live-market-symbol[^>]*>\$/);
  assert.doesNotMatch(html,/live-status|market-next/);
  assert.deepEqual(f.calls,[published,origin+'/api/v1/public/market']);
});
test('foreign or unconfigured APIs use only the published snapshot and select the current forecast hour',async()=>{
  for(const base of ['', 'https://external.test/api']){
    const f=fixture(base);
    f.c.live.render('W12');f.c.live.render('W13');
    await settle();
    assert.match(f.c.live.render('W12'),/4,321/);
    assert.match(f.c.live.render('W13'),/11°/);
    assert.deepEqual(f.calls,[published]);
    f.advance(60*60*1000);
    assert.match(f.c.live.render('W13'),/15°/);
    f.click('weather-locate');
    assert.equal(f.geo.length,0);
  }
});
test('a failed snapshot is retryable without a page reload',async()=>{
  const f=fixture('',{missOnce:true});
  f.c.live.render('W12');await settle();
  assert.match(f.c.live.render('W12'),/liveUnavailable/);
  f.click('market-refresh');await settle();
  assert.match(f.c.live.render('W12'),/4,321/);
  assert.deepEqual(f.calls,[published,published]);
});
test('weather asks for location on demand, rounds coordinates and clears weather on an account change',async()=>{
  const f=fixture();
  f.c.live.render('W13');
  assert.equal(f.geo.length,0);f.click('weather-locate');assert.equal(f.geo.length,1);
  f.geo[0].ok({coords:{latitude:35.712345,longitude:51.412345}});await settle();
  assert.ok(f.calls.includes(origin+'/api/v1/public/weather?lat=35.7&lon=51.4'));
  assert.ok(f.calls.every(url=>!url.includes('35.712345')));
  assert.match(f.c.live.render('W13'),/18°/);
  f.c.state.profile.userId='bob';
  assert.doesNotMatch(f.c.live.render('W13'),/18°/);
});
test('a late geolocation result cannot populate a new account',async()=>{
  const f=fixture();
  f.c.live.render('W13');f.click('weather-locate');
  f.c.state.profile.userId='bob';f.c.live.render('W13');
  f.geo[0].ok({coords:{latitude:35.7,longitude:51.4}});await settle();
  assert.deepEqual(f.calls,[published]);
});
