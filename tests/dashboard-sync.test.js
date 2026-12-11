const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const read = name => fs.readFileSync(path.join(__dirname, '../frontend/demo/js/services', name), 'utf8');
const plain = value => JSON.parse(JSON.stringify(value));
const clone = plain;
const doc = () => ({schemaVersion:1,onboardingCompleted:true,widgets:[{id:'tasks',type:'W05',settings:{details:true}}],
  layouts:{shared:[{id:'tasks',x:0,y:0,w:2,h:1}],mobile:[],tablet:[],desktop:[]},updatedAt:'2026-12-10T10:00:00.000Z'});
const storage = () => { const data=new Map(); return {getItem:k=>data.get(k)||null,setItem:(k,v)=>data.set(k,String(v)),removeItem:k=>data.delete(k),data}; };
const settings = dashboard => ({language:'en',calendarSystem:'gregorian',calendarEnabled:{gregorian:true},weekStartDay:'monday',
  notifications:false,showAddMenuLabels:false,prefs:{mainDashboard:dashboard,mainDashboardDeskEnabled:true,occasionStars:{}},theme:'light'});
function fixture({php=false,local=storage(),session=storage(),handler}={}) {
  const listeners={}, timers=new Map(), calls=[];
  let nextTimer=0;
  session.setItem('toojibee_session',JSON.stringify({user_id:'owner-a',access_token:'token',refresh_token:'refresh'}));
  const c=vm.createContext({localStorage:local,sessionStorage:session,FormData:class {},console,
    navigator:{},document:{hidden:true,addEventListener(){}},state:{settings:settings(doc()),profile:{},tasks:[],habits:[],events:[],period:null},
    TOOJIBEE_CONFIG:{apiBase:'/api/v1',backend:php?'php':'django'},
    addEventListener:(type,fn)=>{(listeners[type] ||= []).push(fn);},
    setTimeout:(fn,delay)=>{timers.set(++nextTimer,{fn,delay});return nextTimer;},clearTimeout:id=>timers.delete(id),setInterval:()=>1,
    fetch:async(url,options)=>{
      const call={path:url.replace('/api/v1',''),method:options.method,body:options.body&&JSON.parse(options.body),headers:options.headers};calls.push(call);
      const result=await handler(call);
      return {ok:(result.status||200)<400,status:result.status||200,text:async()=>JSON.stringify(result.body),json:async()=>result.body};
    }});
  c.window=c;
  vm.runInContext(read('api.js'),c);
  const shared=c.Cloud;
  if(php) vm.runInContext(read('api-php.js'),c);
  return {c,shared,local,session,calls,listeners,timers,async runTimer(delay){const entry=[...timers].find(([,row])=>row.delay===delay);assert.ok(entry,'timer '+delay);timers.delete(entry[0]);await entry[1].fn();await new Promise(resolve=>setImmediate(resolve));}};
}
function djangoHandler(server=doc()) {
  return async call=>{
    if(call.path==='/me')return {body:{profile:{version:1,gender:'male',first_name:'',last_name:'',public_id:'id'},settings:{version:1,calendars_enabled:['gregorian'],preferences:{main_dashboard:clone(server)}},modules:[]}};
    if(call.path==='/planning/sync')return {body:{categories:[],tasks:[],task_attachments:[],task_occurrences:[],habits:[],habit_logs:[],events:[]}};
    if(call.path==='/me/settings')return {body:{version:2,preferences:call.body.preferences}};
    throw Error('unexpected '+call.path);
  };
}
test('dashboard and stars round-trip through Django mapping as objects with independent layouts',async()=>{
  const f=fixture({handler:djangoHandler()});
  const value=doc();value.widgets[0].settings.period='weekly';value.layouts.mobile=[{id:'tasks',x:0,y:2,w:2,h:2}];
  const prefs=settings(value);prefs.prefs.occasionStars={'gregorian:12:10:day':{title:'Day',starredAt:'2026-12-10T09:00:00Z'}};
  await f.c.Cloud.saveSettings(prefs);
  const sent=f.calls[0].body.preferences;
  assert.deepEqual(plain(sent.main_dashboard),value);assert.deepEqual(plain(sent.occasion_stars),prefs.prefs.occasionStars);
  assert.equal(sent.main_dashboard_desk_enabled,true);
  const loaded=await f.c.Cloud.loadAll();
  assert.deepEqual(plain(loaded.settings.prefs.mainDashboard),doc());
});
test('three-way merge retains different device edits, concurrent additions and removals',()=>{
  const f=fixture({handler:djangoHandler()}),base=doc(),local=clone(base),remote=clone(base);
  local.layouts.mobile=[{id:'tasks',x:0,y:2,w:2,h:2}];remote.layouts.tablet=[{id:'tasks',x:2,y:4,w:2,h:1}];
  local.widgets[0].settings.details=false;remote.widgets[0].settings.period='weekly';
  local.widgets.push({id:'habits',type:'W07',settings:{}});remote.widgets.push({id:'events',type:'W04',settings:{range:'week'}});
  const merged=plain(f.shared.mergeMainDashboard(base,local,remote));
  assert.deepEqual(merged.widgets.map(x=>x.id),['tasks','habits','events']);
  assert.deepEqual(merged.widgets[0].settings,{details:false,period:'weekly'});
  assert.deepEqual(merged.layouts.mobile,local.layouts.mobile);assert.deepEqual(merged.layouts.tablet,remote.layouts.tablet);
  const removed=clone(local);removed.widgets=removed.widgets.filter(x=>x.id!=='tasks');
  const deletion=plain(f.shared.mergeMainDashboard(base,removed,remote));
  assert.ok(!deletion.widgets.some(x=>x.id==='tasks'));assert.equal(deletion.layouts.tablet.length,0);
  assert.deepEqual(base,doc(),'merge never mutates its snapshots');
});
test('Django 409 retry merges against its loaded base and updates the app copy',async()=>{
  const base=doc(),remote=clone(base);remote.layouts.desktop=[{id:'tasks',x:2,y:1,w:2,h:1}];
  let patches=0;
  const regular=djangoHandler(base);
  const f=fixture({handler:async call=>{if(call.method==='PATCH'&&++patches===1)return {status:409,body:{current:{version:2,preferences:{main_dashboard:remote}}}};return regular(call);}});
  const loaded=await f.c.Cloud.loadAll();f.c.state.settings=settings(loaded.settings.prefs.mainDashboard);
  f.c.state.settings.prefs.mainDashboard.layouts.mobile=[{id:'tasks',x:0,y:3,w:2,h:1}];
  await f.c.Cloud.saveSettings(f.c.state.settings);
  const sent=f.calls.filter(x=>x.method==='PATCH');assert.equal(sent.length,2);assert.equal(sent[1].body.version,2);
  assert.deepEqual(plain(sent[1].body.preferences.main_dashboard.layouts.desktop),remote.layouts.desktop);
  assert.equal(f.c.state.settings.prefs.mainDashboard.layouts.mobile[0].y,3);
  assert.equal(f.c.state.settings.prefs.mainDashboard.layouts.desktop[0].x,2);
});
test('offline pending display preferences survive reload and remain isolated per account',async()=>{
  const local=storage(),f=fixture({local,handler:async()=>{throw Error('offline');}});
  const value=doc();value.layouts.mobile=[{id:'tasks',x:0,y:5,w:2,h:1}];
  await assert.rejects(f.c.Cloud.saveSettings(settings(value)),/offline/);
  const row=f.shared.dashboardPreferences.read('owner-a');assert.deepEqual(plain(row.prefs.mainDashboard),value);
  assert.equal(f.shared.dashboardPreferences.read('owner-b'),null);
  const b=settings(doc());b.prefs.mainDashboard.widgets=[];
  f.shared.dashboardPreferences.save('owner-b',b.prefs,null);
  assert.deepEqual(plain(f.shared.dashboardPreferences.read('owner-a').prefs.mainDashboard),value);
  assert.ok(!JSON.stringify([...local.data]).includes('transactions'));
  const reloaded=fixture({local,handler:djangoHandler()});
  const loaded=await reloaded.c.Cloud.loadAll();assert.equal(loaded.settings.prefs.mainDashboard.layouts.mobile[0].y,5);
  reloaded.c.state.settings=settings(loaded.settings.prefs.mainDashboard);await reloaded.runTimer(0);
  assert.equal(reloaded.shared.dashboardPreferences.read('owner-a'),null);
  assert.ok(reloaded.shared.dashboardPreferences.read('owner-b'),'other owner pending copy is retained');
});
test('queued settings writes cannot cross an account switch',async()=>{
  const f=fixture({handler:djangoHandler()});
  const saving=f.c.Cloud.saveSettings(settings(doc()));
  f.session.setItem('toojibee_session',JSON.stringify({user_id:'owner-b',access_token:'other'}));
  await assert.rejects(saving,error=>error.code==='session_changed');assert.equal(f.calls.length,0);
  assert.ok(f.shared.dashboardPreferences.read('owner-a'));assert.equal(f.shared.dashboardPreferences.read('owner-b'),null);
});
test('PHP saves pending display preferences immediately, merges conflict and keeps other device layout',async()=>{
  const base=doc(),remote=clone(base);remote.layouts.tablet=[{id:'tasks',x:2,y:4,w:2,h:1}];let puts=0;
  const f=fixture({php:true,handler:async call=>{
    if(call.path==='/me')return {body:{display_id:'id',username:'owner',email:'owner@example.com'}};
    if(call.path==='/sync'&&call.method==='GET')return {body:{version:1,data:{settings:settings(base)}}};
    if(call.path==='/sync'&&++puts===1)return {status:409,body:{current:{version:2,data:{settings:settings(remote)}}}};
    if(call.path==='/sync')return {body:{version:3}};
    throw Error('unexpected '+call.path);
  }});
  Object.assign(f.c.state,await f.c.Cloud.loadAll());
  f.c.state.settings.prefs.mainDashboard.layouts.mobile=[{id:'tasks',x:0,y:3,w:2,h:1}];
  await f.c.Cloud.saveSettings(f.c.state.settings);
  assert.equal(f.shared.dashboardPreferences.read('owner-a').prefs.mainDashboard.layouts.mobile[0].y,3,'saved before timer fires');
  await f.runTimer(800);
  const sent=f.calls.filter(x=>x.method==='PUT');assert.equal(sent.length,2);
  assert.equal(sent[1].body.data.settings.prefs.mainDashboard.layouts.mobile[0].y,3);
  assert.equal(sent[1].body.data.settings.prefs.mainDashboard.layouts.tablet[0].y,4);
  assert.equal(f.shared.dashboardPreferences.read('owner-a'),null);
});

test('PHP failed sync followed by sign-out retains only the owner display draft for the next sign-in',async()=>{
  let offline=false;
  const local=storage();
  const handler=async call=>{
    if(offline)throw Error('offline');
    if(call.path==='/me')return {body:{display_id:'id',username:'owner',email:'owner@example.com'}};
    if(call.path==='/sync')return {body:{version:1,data:{settings:settings(doc())}}};
    throw Error('unexpected '+call.path);
  };
  const first=fixture({php:true,local,handler});Object.assign(first.c.state,await first.c.Cloud.loadAll());
  first.c.state.settings.prefs.mainDashboard.layouts.mobile=[{id:'tasks',x:0,y:8,w:2,h:1}];
  await first.c.Cloud.saveSettings(first.c.state.settings);offline=true;
  await first.c.Cloud.signOut();
  assert.equal(first.session.getItem('toojibee_session'),null);
  assert.equal(local.getItem('toojibee-account-cache-v1'),null);
  assert.equal(first.shared.dashboardPreferences.read('owner-a').prefs.mainDashboard.layouts.mobile[0].y,8);
  offline=false;const next=fixture({php:true,local,handler});
  const restored=await next.c.Cloud.loadAll();
  assert.equal(restored.settings.prefs.mainDashboard.layouts.mobile[0].y,8);
});

test('Django pending retry waits for female profile load and uses loaded settings instead of guest state',async()=>{
  const pending=doc();pending.layouts.mobile=[{id:'tasks',x:0,y:9,w:2,h:1}];
  let release,started;const periodStarted=new Promise(resolve=>started=resolve);
  const regular=djangoHandler();
  const f=fixture({handler:async call=>{
    if(call.path==='/period/profile'){started();return new Promise(resolve=>release=()=>resolve({body:{version:0}}));}
    const response=await regular(call);if(call.path==='/me')response.body.profile.gender='female';return response;
  }});
  f.shared.dashboardPreferences.save('owner-a',settings(pending).prefs,doc());
  f.c.state.settings=settings(doc());f.c.state.settings.language='fa';
  const loading=f.c.Cloud.loadAll();await periodStarted;
  assert.equal(f.timers.size,0,'retry must not run while account load is still awaiting period');
  release();const loaded=await loading;
  assert.equal(loaded.settings.prefs.mainDashboard.layouts.mobile[0].y,9);
  await f.runTimer(0);
  const saved=f.calls.find(call=>call.method==='PATCH');
  assert.equal(saved.body.preferences.main_dashboard.layouts.mobile[0].y,9);
  assert.equal(saved.body.language,undefined,'old guest language must not be sent');
});
test('PHP failed conflict retry stays pending and resumes without reload',async()=>{
  let puts=0;const remote=doc();
  const f=fixture({php:true,handler:async call=>{
    if(call.path==='/me')return {body:{display_id:'id'}};
    if(call.method==='GET')return {body:{version:1,data:{settings:settings(remote)}}};
    if(++puts===1)return {status:409,body:{current:{version:2,data:{settings:settings(remote)}}}};
    if(puts===2)throw Error('offline retry');
    return {body:{version:3}};
  }});
  Object.assign(f.c.state,await f.c.Cloud.loadAll());await f.c.Cloud.saveSettings(f.c.state.settings);
  await assert.rejects(f.c.Cloud.syncNow(),/offline retry/);
  assert.equal(f.c.Cloud.syncPending(),true);
  assert.equal(JSON.parse(f.local.getItem('toojibee-account-cache-v1')).sourceDirty,false);
  await f.c.Cloud.syncNow();assert.equal(f.c.Cloud.syncPending(),false);assert.equal(puts,3);
});
test('PHP guest adoption cannot replace an existing empty account dashboard',async()=>{
  const local=storage(),server=doc();
  local.setItem('toojibee-local-data-v1',JSON.stringify({v:1,tasks:[{id:'guest-task'}],habits:[],events:[],settings:settings({...doc(),widgets:[]})}));
  const f=fixture({php:true,local,handler:async call=>call.path==='/me'?{body:{display_id:'id'}}:{body:{version:4,data:{tasks:[],habits:[],events:[],settings:settings(server)}}}});
  const result=await f.c.Cloud.loadAll();assert.equal(result.tasks.length,0);assert.deepEqual(plain(result.settings.prefs.mainDashboard),server);
});
test('PHP dashboard-only offline cache uses fresh server records and never restores deleted source data',async()=>{
  const local=storage();let offline=false,serverVersion=1;
  let source=[{id:'deleted-remotely',title:'Old task'}];
  const handler=async call=>{
    if(offline)throw Error('offline');
    if(call.path==='/me')return {body:{display_id:'id'}};
    if(call.method==='GET')return {body:{version:serverVersion,data:{tasks:source,habits:[],events:[],settings:settings(doc()),period:{localOnly:true}}}};
    return {body:{version:++serverVersion}};
  };
  const first=fixture({php:true,local,handler});Object.assign(first.c.state,await first.c.Cloud.loadAll());first.c.Cloud.onStateChanged();
  first.c.state.settings.prefs.mainDashboard.layouts.mobile=[{id:'tasks',x:0,y:6,w:2,h:1}];
  await first.c.Cloud.saveSettings(first.c.state.settings);first.c.Cloud.onStateChanged();offline=true;
  await assert.rejects(first.c.Cloud.syncNow(),/offline/);
  const cached=JSON.parse(local.getItem('toojibee-account-cache-v1'));assert.equal(cached.sourceDirty,false);assert.equal(cached.data.tasks.length,1);
  source=[];serverVersion=2;offline=false;
  const next=fixture({php:true,local,handler});Object.assign(next.c.state,await next.c.Cloud.loadAll());
  assert.equal(next.c.state.tasks.length,0,'load chooses current server sources over display-only dirty cache');
  await next.runTimer(0);await next.c.Cloud.syncNow();
  const saved=next.calls.find(call=>call.method==='PUT');
  assert.equal(saved.body.data.tasks.length,0);assert.equal(saved.body.data.period.localOnly,true);
  assert.equal(saved.body.data.settings.prefs.mainDashboard.layouts.mobile[0].y,6);
});
