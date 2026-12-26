/* Mock-provider browser coverage. No request is sent to Google. */
const assert=require('node:assert/strict'),fs=require('node:fs');
const {chromium}=require(process.env.APPDATA+'/npm/node_modules/@playwright/cli/node_modules/playwright');
(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true}),url=process.env.GOOGLE_TEST_URL||'http://127.0.0.1:8742/demo/';
 console.log('browser launched');
 const context=await browser.newContext(),page=await context.newPage(),errors=[],external=[],operations=[];
 page.on('pageerror',e=>{errors.push(e.message);console.error('PAGE ERROR',e.message)});page.on('request',r=>{if(!r.url().startsWith(new URL(url).origin+'/')&&!/^(data:|blob:)/.test(r.url()))external.push(r.url())});
 let failApi=false, connected=true, title='Google <script> event';
 await context.route('**/js/config.js*',r=>r.fulfill({contentType:'application/javascript',body:"window.TOOJIBEE_CONFIG={apiBase:'/api/v1',backend:'php'};"}));
 await context.route('**/api/v1/**',async route=>{
  if(failApi)return route.abort('internetdisconnected');
  const request=route.request(),path=new URL(request.url()).pathname.replace('/api/v1','');operations.push({path,method:request.method()});
  let body={};
  if(path==='/me')body={display_id:'ABCDEFGH',username:'calendar_user',email:'calendar@example.com',gender:'male',birth_date:'1995-05-20',first_name:'Calendar',email_verified:true};
  else if(path==='/sync')body={version:1,data:{tasks:[],habits:[],events:[{id:'personal',title:'Personal event',date:new Date().toISOString().slice(0,10),recurrence:{mode:null},notification:{type:null}}],settings:{prefs:{}}}};
  else if(path==='/auth/providers')body={password:true,google:true};
  else if(path.startsWith('/integrations/google-calendar')){
   if(request.method()==='DELETE')connected=false;
   body={enabled:true,connected,synced_at:'2026-12-15T10:00:00Z',events:connected?[{id:'gcal-test',title,description:'<img src=x onerror=alert(1)>',externalSource:'google',date:new Date().toISOString().slice(0,10),recurrence:{mode:null},notification:{type:null},showInPlanning:true,showInOccasions:true}]:[]};
  }else if(['/groups','/social/connections','/social/friend-activities','/period/shared-with-me','/me/notices','/social/task-shares'].includes(path))body=[];
  await route.fulfill({contentType:'application/json',body:JSON.stringify(body)});
 });
 console.log('opening guest');await page.goto(url);await page.waitForFunction(()=>typeof GoogleCalendar!=='undefined'&&!document.querySelector('#app-splash'));
 await page.evaluate(()=>localStorage.setItem('toojibee_session',JSON.stringify({user_id:'owner',access_token:'access',refresh_token:'refresh'})));
 console.log('opening signed-in');await page.reload();await page.waitForFunction(()=>!state.guest&&!state.booting&&GoogleCalendar.rows().length===1&&!document.querySelector('#app-splash'));
 console.log('checking responsive settings');
 for(const width of [360,1280])for(const language of ['fa','en'])for(const theme of ['light','dark']){
  console.log(width,language,theme);await page.setViewportSize({width,height:850});
  await page.evaluate(({language,theme})=>{resetProfileSetup(); setupDismissed.add(tourOwner()); resetTours(); Object.keys(TOUR_TOPICS).forEach(id=>shownTours.add(tourOwner()+':'+id));state.settings.language=language;state.settings.theme=theme;applyAppearance();state.menuPanelOpen=true;state.menuSubView='settings';render()},{language,theme});
  await page.locator('[data-action="menu-nav"][data-sub="google-calendar"]').click();
  await page.waitForFunction(()=>!!document.querySelector('[data-action="google-calendar"][data-op="sync"]:not(:disabled)'));
  assert.equal(await page.locator('[data-op="disconnect"]').isVisible(),true);
  assert.equal(await page.locator('#page-menu').evaluate(e=>e.scrollWidth<=e.clientWidth+1),true,'no menu overflow');
  await page.locator('[data-op="sync"]').click();await page.waitForFunction(()=>!!document.querySelector('[data-op="sync"]:not(:disabled)'));
 }
 await page.evaluate(()=>{state.menuPanelOpen=false;state.activeDesktopIndex=deskKeys().indexOf('planning');render()});
 assert.equal(await page.evaluate(()=>itemsForDate(parseDateKey(GoogleCalendar.rows()[0].date)).events.some(e=>e.id==='gcal-test')),true);
 assert.equal(await page.evaluate(()=>state.events.length),1,'overlay is never in the personal document');
 await page.evaluate(()=>openItemDetails('event','gcal-test',null));
 assert.equal(await page.locator('[data-action="edit-item"][data-id="gcal-test"]').count(),0);
 assert.equal(await page.locator('img[src="x"]').count(),0,'provider description stays text');
 await page.evaluate(()=>{state.menuSubView='google-calendar';render()});
 await page.locator('[data-op="disconnect"]').click();await page.waitForFunction(()=>GoogleCalendar.rows().length===0);
 assert.equal(await page.locator('[data-op="connect"]').isDisabled(),false,'disconnect leaves reconnect available');
 assert.ok(operations.some(o=>o.method==='DELETE'&&o.path==='/integrations/google-calendar'));
 // Session survives an entirely new tab and closing the original tab.
 const second=await context.newPage();await page.close();await second.goto(url);await second.waitForFunction(()=>!state.guest&&!state.booting&&!document.querySelector('#app-splash'));
 assert.equal(await second.evaluate(()=>Cloud.hasSession()),true);
 console.log('checking authenticated offline restart');
 await second.evaluate(async()=>{await navigator.serviceWorker.register('sw.js',{scope:'./',updateViaCache:'none'});await navigator.serviceWorker.ready});
 await second.waitForFunction(()=>!!navigator.serviceWorker.controller);
 failApi=true;await context.setOffline(true);await second.reload();
 await second.waitForFunction(()=>!state.booting&&!document.querySelector('#app-splash'));
 assert.equal(await second.evaluate(()=>!state.guest&&Cloud.hasSession()&&state.events.some(e=>e.id==='personal')),true,'offline restart retains account and its own cached events');
 await second.evaluate(()=>enterGuestMode());assert.equal(await second.evaluate(()=>GoogleCalendar.rows().length),0);
 await context.close();
 // A fresh install caches the shell before any controlled page reload.
 const offlineContext=await browser.newContext(),offline=await offlineContext.newPage();offline.on('pageerror',e=>errors.push(e.message));
 console.log('checking offline install');await offline.goto(url);await offline.waitForFunction(()=>!document.querySelector('#app-splash'));
 await offline.evaluate(async()=>{await navigator.serviceWorker.register('sw.js',{scope:'./',updateViaCache:'none'});await navigator.serviceWorker.ready});
 console.log('worker ready');await offline.waitForFunction(()=>!!navigator.serviceWorker.controller);
 await offlineContext.setOffline(true);await offline.reload();await offline.waitForFunction(()=>typeof render==='function'&&!document.querySelector('#app-splash'));
 assert.equal(await offline.evaluate(()=>state.bootError||null),null);
 await offlineContext.close();assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
 const report={passed:true,checks:['360/1280 fa/en light/dark settings and sync','read-only escaped event overlay','disconnect removes imported events','persistent session across closed/new tabs and authenticated offline restart','first-install offline shell including versioned partials'],errors,external};
 fs.mkdirSync('docs/qa',{recursive:true});fs.writeFileSync('docs/qa/google-calendar-ui-2026-12-15.json',JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report));await browser.close();
})().catch(e=>{console.error(e);process.exit(1)});
