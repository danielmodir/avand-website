const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
test('item filtering is shared within one render and never remains stale across renders',()=>{
 let calls=0;const c=vm.createContext({state:{tasks:[{id:'one'}],habits:[],events:[]},dateKey:()=> '2026-12-14',occursOnDate:()=>{calls++;return true},habitOccursOnDate:()=>true});
 const source=fs.readFileSync('frontend/demo/js/core/state.js','utf8');vm.runInContext(source.slice(source.indexOf('let itemsRenderCache='),source.indexOf('/* A missing flag')),c);
 const previous=c.beginItemsRenderCache();const first=c.itemsForDate(new Date());first.tasks.push({id:'local-copy'});assert.equal(c.itemsForDate(new Date()).tasks.length,1);assert.equal(calls,1);c.endItemsRenderCache(previous);
 c.state.tasks.push({id:'two'});assert.equal(c.itemsForDate(new Date()).tasks.length,2);assert.equal(calls,3);
});
test('background render requests merge but foreground interaction still renders immediately',()=>{
 const frames=new Map();let sequence=0,renders=0;const c=vm.createContext({window:{},performance:{now:()=>1},requestAnimationFrame:fn=>{frames.set(++sequence,fn);return sequence},cancelAnimationFrame:id=>frames.delete(id)});
 vm.runInContext(fs.readFileSync('frontend/demo/js/core/render.js','utf8'),c);c.renderNow=()=>renders++;
 c.scheduleRender();c.scheduleRender();assert.equal(frames.size,1);c.render();assert.equal(renders,1);assert.equal(frames.size,0);
 c.scheduleRender();[...frames.values()][0]();assert.equal(renders,2);
});
test('performance diagnostics contain only bounded numbers and send no events without consent',()=>{
 let enabled=false,observer;const events=[],listeners={};const c=vm.createContext({statsOn:()=>enabled,trackEvent:event=>events.push(event),document:{visibilityState:'visible',currentScript:{dataset:{buffered:'false'}},addEventListener:(name,fn)=>listeners[name]=fn},addEventListener(){},PerformanceObserver:class{constructor(fn){observer=fn}observe(){} }});c.window=c;
 vm.runInContext(fs.readFileSync('frontend/demo/js/core/performance.js','utf8'),c);c.PerformanceDiagnostics.rendered(123);observer({getEntries:()=>[{startTime:8000,element:'private element',url:'private-url'}]});c.PerformanceDiagnostics.flush();assert.deepEqual(events,[]);assert.equal(c.PerformanceDiagnostics.snapshot().renderCount,0);
 enabled=true;observer({getEntries:()=>[{startTime:2700,element:'private',url:'private'}]});for(let i=0;i<80;i++)c.PerformanceDiagnostics.rendered(i);c.PerformanceDiagnostics.flush();c.PerformanceDiagnostics.flush();assert.deepEqual(events,['perf_lcp_mid','perf_render_slow']);const snapshot=c.PerformanceDiagnostics.snapshot();assert.equal(snapshot.recentRenderMs.length,40);assert.ok(!JSON.stringify(snapshot).includes('private'));c.PerformanceDiagnostics.clearConsent();assert.equal(c.PerformanceDiagnostics.snapshot().renderCount,0);
});
test('diagnostic code is lazy and its request is shared only after opt-in',async()=>{
 let enabled=false;const scripts=[];const c=vm.createContext({pref:()=>enabled,TOOJIBEE_CONFIG:{backend:'php',apiBase:'/api/v1'},ASSET_VERSION:'test',document:{createElement:()=>({dataset:{}}),head:{appendChild:script=>{scripts.push(script);queueMicrotask(()=>script.onload())}}}});c.window=c;vm.runInContext(fs.readFileSync('frontend/demo/js/core/stats.js','utf8'),c);
 assert.equal(await c.loadPerformanceDiagnostics(),false);assert.equal(scripts.length,0);enabled=true;const first=c.loadPerformanceDiagnostics(),second=c.loadPerformanceDiagnostics();assert.equal(first,second);await first;assert.equal(scripts.length,1);assert.equal(scripts[0].src,'js/core/performance.js?v=test');
});

test('optional return statistics do not write first-use markers before opt-in',()=>{
 let writes=0;const c=vm.createContext({pref:()=>false,TOOJIBEE_CONFIG:{backend:'php',apiBase:'/api/v1'},localStorage:{getItem:()=>null,setItem:()=>writes++}});c.window=c;
 vm.runInContext(fs.readFileSync('frontend/demo/js/core/stats.js','utf8'),c);c.trackReturn();assert.equal(writes,0);
});
