const assert=require('node:assert/strict');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'C:/Users/Top/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true}),context=await browser.newContext({hasTouch:true,viewport:{width:1280,height:900}}),page=await context.newPage();
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://127.0.0.1:8765/demo/');await page.waitForFunction(()=>typeof MainDashboard!=='undefined'&&!document.querySelector('#app-splash'));
 await page.evaluate(()=>{endQuickStart();state.settings.language='en';state.settings.prefs.mainDashboard=DashboardModel.defaults();state.settings.prefs.mainDesk='dashboard';state.menuPanelOpen=true;state.menuSubView='profile';render();});
 await page.locator('[data-dash="edit"]').click();
 await page.locator('[data-dash-drag="W01"]').scrollIntoViewIfNeeded();
 let handle=await page.locator('[data-dash-drag="W01"]').boundingBox(),grid=await page.locator('.dashboard-grid').boundingBox();
 await page.mouse.move(handle.x+handle.width/2,handle.y+handle.height/2);await page.mouse.down();await page.mouse.move(grid.x+grid.width/2,handle.y+handle.height/2+280,{steps:10});await page.mouse.up();
 await page.locator('[data-dash="save"]').click();
 assert.ok(await page.evaluate(()=>state.settings.prefs.mainDashboard.layouts.shared.find(p=>p.id==='W01').y>=1),'real mouse drag updates a grid position');
 // Real Chromium touch dispatch, on the explicit handle only.
 await page.setViewportSize({width:360,height:900});await page.evaluate(()=>{state.deskFull=true;render();});await page.locator('[data-dash="edit"]').click();await page.locator('[data-dash-scope]').selectOption('mobile');
 await page.locator('[data-dash-drag="W01"]').evaluate(el=>el.scrollIntoView({block:'center'}));handle=await page.locator('[data-dash-drag="W01"]').boundingBox();
 const cdp=await context.newCDPSession(page),x=handle.x+handle.width/2,y=handle.y+handle.height/2;
 assert.equal(await page.evaluate(({x,y})=>document.elementFromPoint(x,y)?.dataset.dashDrag,{x,y}),'W01');
 await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
 for(let n=1;n<=10;n++)await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x-10*n,y:y+28*n}]});
 await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
 assert.equal(await page.evaluate(()=>state.menuPanelOpen),true,'dragging a widget must not swipe the profile panel closed');
 await page.locator('[data-dash="save"]').click();assert.ok(await page.evaluate(()=>state.settings.prefs.mainDashboard.layouts.mobile.length>0),'touch drag materializes mobile override');
 await page.setViewportSize({width:1280,height:900});await page.evaluate(()=>{state.deskFull=false;render();});
 await page.evaluate(()=>{state.menuPanelOpen=false;state.activeDesktopIndex=deskKeys().indexOf('occasionsDesktop');state.homeDate=new Date(today);render();});
 await page.locator('[data-desk="occasionsDesktop"] [data-action="occasion-open"]').first().click();await page.locator('[data-action="occasion-toggle-star"]').click();
 assert.equal(await page.evaluate(()=>Object.keys(state.settings.prefs.occasionStars).length),1);
 assert.ok(await page.evaluate(()=>Number.isFinite(Date.parse(Object.values(state.settings.prefs.occasionStars)[0].starredAt))));
 await page.evaluate(()=>{state.settings.prefs.mainDashboard=DashboardModel.defaults(DashboardModel.registry.map(w=>w.type));state.profile.gender='female';state.period.enabled=true;state.period.step='done';state.period.lastStart=dateKey(addDays(today,-10));state.period.cycleLength=35;state.settings.prefs.mainDashboard.widgets.forEach(w=>{if(w.type==='W11')w.settings.hidden=false;});state.menuPanelOpen=true;state.menuSubView='profile';render();});
 assert.equal(await page.locator('[data-widget-id="W03"] [data-dash="open-row"]').count(),1);
 assert.ok(await page.locator('[data-widget-id="W11"] .dashboard-ring').count());assert.ok((await page.locator('[data-widget-id="W11"]').textContent()).includes('35'));
 await page.evaluate(async()=>{await FinanceDesk.unlock();await FinanceDesk.createAccount('Dashboard test account','cash','12345');state.menuPanelOpen=true;state.menuSubView='profile';render();});
 assert.ok(!(await page.locator('[data-widget-id="W09"]').textContent()).includes('12,345'));
 await page.locator('[data-dash="reveal"][data-id="W09"]').click();
 assert.ok((await page.locator('[data-widget-id="W09"]').textContent()).includes('12,345'));
 await page.locator('[data-dash="edit"]').click();await page.locator('[data-dash="settings"][data-id="W09"]').click();assert.ok((await page.locator('[data-dash-setting="accountId"]').textContent()).includes('Dashboard test account'));await page.locator('[data-dash="cancel"]').click();
 await page.evaluate(()=>FinanceDesk.lock());assert.ok(!(await page.locator('[data-widget-id="W09"]').textContent()).includes('12,345'));
 // Draft cancellation never deletes source records; source changes refresh reports.
 await page.evaluate(()=>{state.tasks=[{id:'live-task',title:'Live source task',date:dateKey(today),timeMode:'single',done:false,subtasks:[],recurrence:{mode:null},notification:{type:null}}];state.menuPanelOpen=false;state.activeDesktopIndex=deskKeys().indexOf('planning');render();});
 await page.locator('[data-desk="planning"] [data-action="toggle-task"][data-id="live-task"]').click();
 await page.waitForFunction(()=>document.querySelector('[data-widget-id="W06"] .dashboard-ring strong')?.textContent==='100%');
 assert.equal(await page.evaluate(()=>state.tasks.length),1);
 await context.setOffline(true);await page.evaluate(()=>{state.menuPanelOpen=true;state.menuSubView='profile';render();});
 await page.locator('[data-dash="edit"]').click();await page.locator('[data-dash="remove"][data-id="W05"]').click();await page.locator('[data-dash="save"]').click();assert.equal(await page.locator('.dashboard-widget').count(),10);assert.equal(await page.evaluate(()=>state.tasks.length),1);await context.setOffline(false);
 // Reset needs explicit confirmation and cancel retains the current configuration.
 await page.locator('[data-dash="edit"]').click();page.once('dialog',d=>d.dismiss());await page.locator('[data-dash="reset"]').click();assert.equal(await page.locator('.dashboard-widget').count(),10);page.once('dialog',d=>d.accept());await page.locator('[data-dash="reset"]').click();assert.equal(await page.locator('.dashboard-widget').count(),4);await page.locator('[data-dash="cancel"]').click();assert.equal(await page.locator('.dashboard-widget').count(),10);
 assert.deepEqual(errors,[]);console.log(JSON.stringify({passed:true,errors,checks:['mouse drag','touch drag','star timestamps','cycle 35 days','financial reveal','account picker','wallet lock','live task report','offline removal','reset confirmation','source data retained']}));await browser.close();process.exit(0);
})().catch(e=>{console.error(e);process.exit(1);});
