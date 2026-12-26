const assert=require('node:assert/strict');
const{chromium}=require(process.env.APPDATA+'/npm/node_modules/@playwright/cli/node_modules/playwright');
(async()=>{const browser=await chromium.launch({channel:'chrome',headless:true});try{
 const page=await browser.newPage({hasTouch:true}),errors=[],external=[],url=process.env.CORRECTIONS_TEST_URL||'http://127.0.0.1:8742/demo/?examples=1';
 page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(/^https?:/.test(r.url())&&new URL(r.url()).origin!==new URL(url).origin)external.push(r.url())});
 await page.goto(url);await page.waitForFunction(()=>localStorage.getItem('examples-complete-v4')==='1'&&!document.querySelector('#app-splash'));
 let cases=0;
 for(const width of[360,556,1280])for(const language of['fa','en'])for(const theme of['light','dark']){
  await page.setViewportSize({width,height:589});await page.evaluate(({language,theme})=>{resetProfileSetup(); setupDismissed.add(tourOwner()); resetTours(); Object.keys(TOUR_TOPICS).forEach(id=>shownTours.add(tourOwner()+':'+id));state.menuPanelOpen=false;state.settings.language=language;AppThemes.apply(AppThemes.defaultId,theme);state.calDensity='compact';state.activeDesktopIndex=0;render()},{language,theme});
  const chrome=await page.evaluate(()=>({canvas:getComputedStyle(document.getElementById('page-home')).backgroundColor,reference:getComputedStyle(document.getElementById('page-menu')).backgroundColor,dots:[...document.querySelectorAll('#desktop-dots .desktop-dot>span')].map(e=>({w:e.getBoundingClientRect().width,h:e.getBoundingClientRect().height})),share:document.querySelector('.workspace-share svg').getAttribute('fill')}));
  assert.equal(chrome.canvas,chrome.reference);assert.ok(chrome.dots.every(d=>d.w<=12&&d.h<=4));assert.equal(chrome.share,'none');
  await page.locator('.workspace-share').hover();assert.equal(await page.locator('.workspace-share').evaluate(e=>getComputedStyle(e).backgroundColor),'rgba(0, 0, 0, 0)');
  await page.evaluate(()=>{state.menuPanelOpen=true;state.menuSubView='admin';render()});
  assert.ok(await page.locator('.desktop-manage-card').evaluateAll(cards=>cards.every(e=>{const r=e.getBoundingClientRect();return r.height<=Math.max(98,r.width*.42)})));
  await page.evaluate(()=>{state.menuSubView='friends';friendTab='people';render()});await page.locator('#page-menu').evaluate(e=>Promise.all(e.getAnimations({subtree:true}).map(a=>a.finished.catch(()=>{}))));const row=page.locator('.friends-list [data-friend-peer]').first(),before=await row.boundingBox();await page.evaluate(()=>toggleFriendSelection(String(state.connections.find(c=>c.status==='accepted').id)));
  const selection=await page.locator('.friends-view').evaluate(e=>{const n=e.querySelector('.friends-nav'),s=e.querySelector('.friends-selection-toolbar');return{nav:n.getBoundingClientRect().top,toolbar:s.getBoundingClientRect().top,hidden:getComputedStyle(n).visibility,inert:n.inert}});
  assert.ok(Math.abs(selection.nav-selection.toolbar)<1);assert.equal(selection.hidden,'hidden');assert.equal(selection.inert,true);assert.ok(Math.abs((await row.boundingBox()).y-before.y)<1,JSON.stringify({width,language,theme,before,after:await row.boundingBox(),selection,scroll:await page.locator('#page-menu').evaluate(e=>e.scrollTop)}));
  cases++;
 }
 await page.setViewportSize({width:556,height:589});await page.waitForTimeout(350);await page.evaluate(()=>{state.menuPanelOpen=false;state.calDensity='compact';render();document.querySelector('#page-home>.desktop-box').style.minHeight='900px'});
 const capsule=page.locator('#home-cal-widget'),start=await capsule.boundingBox(),titleBefore=await page.locator('.workspace-header').boundingBox();await page.locator('#page-home').evaluate(e=>{e.style.scrollBehavior='auto';e.scrollTop=80});await page.waitForTimeout(100);
 assert.ok(Math.abs((await capsule.boundingBox()).y-start.y)<2);assert.ok((await page.locator('.workspace-header').boundingBox()).y<titleBefore.y-30);
 await page.setViewportSize({width:360,height:800});await page.waitForTimeout(350);await page.evaluate(()=>{document.getElementById('page-home').scrollTop=0;state.settings.language='fa';state.settings.prefs.mainDashboard=DashboardModel.defaults(['W01','W05','W07']);for(let i=0;i<3;i++)state.settings.prefs.mainDashboard=DashboardModel.place(state.settings.prefs.mainDashboard,['W01','W05','W07'][i],'mobile',0,i,'M',2);state.menuPanelOpen=true;state.menuSubView='profile';render()});
 await page.locator('[data-dash=edit]').hover();assert.equal(await page.locator('[data-dash=edit]').evaluate(e=>getComputedStyle(e).backgroundColor),'rgba(0, 0, 0, 0)');await page.locator('[data-dash=edit]').click();await page.waitForTimeout(100);
 const dock=await page.locator('.dashboard-dock').boundingBox();assert.ok(dock.width>=160&&dock.width<=240);assert.ok(dock.height<=56);
 const card=page.locator('[data-widget-id=W01]');await card.focus();await card.press('Delete');assert.equal(await page.locator('.dashboard-delete-ghost').count(),1);assert.equal(await page.locator('[data-widget-id=W05]').evaluate(e=>getComputedStyle(e).gridRowStart),'1');
 await page.locator('[data-dash=undo]').click();assert.equal(await page.locator('[data-widget-id=W01]').count(),1);await page.locator('[data-dash=cancel]').click();
 await page.evaluate(()=>{let doc=DashboardModel.defaults(['W01','W05','W07','W08','W09']);for(const w of doc.widgets)doc=DashboardModel.resize(doc,w.id,'mobile','S',2);state.settings.prefs.mainDashboard=doc;render()});
 assert.ok(await page.locator('.dashboard-widget').evaluateAll(cards=>cards.every(e=>e.scrollWidth<=e.clientWidth+1)));
 assert.deepEqual(errors,[]);assert.deepEqual(external,[]);console.log(JSON.stringify({cases,restoredCanvas:true,compactDots:true,lightIcons:true,compactManagement:true,selectionReplacesTabs:true,onlyCapsuleSticky:true,compactSave:true,deleteAnimation:true,gapCompaction:true,narrowWidgets:true,errors,external}));
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exit(1)});
