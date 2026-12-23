/* UI robustness checks with a simulated visual viewport; no real phone claims. */
const assert=require('node:assert/strict'),fs=require('node:fs');
const{chromium}=require(process.env.APPDATA+'/npm/node_modules/@playwright/cli/node_modules/playwright');
(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true}),page=await browser.newPage({viewport:{width:360,height:800}}),url=process.env.USABILITY_TEST_URL||'http://127.0.0.1:8742/demo/';
 const errors=[],external=[];page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(!r.url().startsWith(new URL(url).origin+'/')&&!/^(data:|blob:)/.test(r.url()))external.push(r.url())});
 await page.addInitScript(()=>{const viewport=new EventTarget();viewport.height=innerHeight;viewport.offsetTop=0;viewport.scale=1;window.testViewport=viewport;Object.defineProperty(window,'visualViewport',{value:viewport,configurable:true})});
 await page.goto(url);await page.waitForFunction(()=>typeof render==='function'&&!document.querySelector('#app-splash'));await page.waitForTimeout(100);
 assert.doesNotMatch(await page.locator('meta[name=viewport]').getAttribute('content'),/maximum-scale|user-scalable=no/);
 await page.evaluate(()=>{resetProfileSetup(); setupDismissed.add(tourOwner()); resetTours(); Object.keys(TOUR_TOPICS).forEach(id=>shownTours.add(tourOwner()+':'+id));state.tasks=[];state.events=[];state.activeDesktopIndex=deskKeys().indexOf('planning');render()});assert.equal(await page.locator('.workspace-empty-hint').isVisible(),true);
 for(const width of [360,1280])for(const language of ['fa','en'])for(const theme of ['light','dark']){
  await page.setViewportSize({width,height:800});await page.evaluate(({language,theme})=>{testViewport.height=innerHeight;state.settings.language=language;state.settings.theme=theme;applyAppearance();openPopup('task',null,null);render()},{language,theme});await page.waitForTimeout(450);
  for(const size of [16,32]){
   await page.evaluate(size=>document.documentElement.style.fontSize=size+'px',size);await page.locator('#f-title').fill('کار خوانا — Readable task');
   await page.waitForFunction(()=>getComputedStyle(document.querySelector('#add-popup')).transform.startsWith('matrix(1, 0, 0, 1,'));
   assert.ok(await page.locator('#f-title').evaluate(el=>parseFloat(getComputedStyle(el).fontSize))>=size);
   for(const selector of ['.popup-close','.popup-icon-btn'])for(const target of await page.locator('#add-popup '+selector).all()){
    const r=await target.boundingBox();assert.ok(r.width>=43.9&&r.height>=43.9,selector+JSON.stringify({r,width,language,theme,size,debug:await page.evaluate(()=>({open:state.popupOpen,classes:document.querySelector('#add-popup').className,style:getComputedStyle(document.querySelector('#add-popup')).transform}))}));assert.ok(r.x>=-1&&r.x+r.width<=width+1,selector+' overflow');
   }
   assert.equal(await page.locator('#add-popup').evaluate(el=>el.scrollWidth<=el.clientWidth+1),true);if(width===360&&language==='fa'&&theme==='light'&&size===32)await page.screenshot({path:'dist/usability-form-200.png'});
  }
  await page.evaluate(()=>{document.documentElement.style.fontSize='';closePopup();render()});await page.waitForFunction(()=>backIgnorePops===0);
 }
 await page.setViewportSize({width:360,height:800});await page.evaluate(()=>{testViewport.height=800;state.settings.language='fa';openPopup('task',null,null);render()});
 await page.waitForTimeout(450);const desc=page.locator('#f-description');await desc.focus();await page.evaluate(()=>{testViewport.height=420;testViewport.dispatchEvent(new Event('resize'))});await page.waitForTimeout(100);
 assert.equal(await page.evaluate(()=>document.documentElement.classList.contains('input-viewport-open')),true);
 const field=await desc.boundingBox();assert.ok(field.y>=-1&&field.y+field.height<=421,JSON.stringify(field));
 await page.evaluate(()=>{testViewport.scale=2;testViewport.dispatchEvent(new Event('resize'))});await page.waitForTimeout(50);assert.equal(await page.evaluate(()=>document.documentElement.classList.contains('input-viewport-open')),false);
 await page.evaluate(()=>{testViewport.scale=1;testViewport.height=800;testViewport.dispatchEvent(new Event('resize'));closePopup();setPref('hapticsEnabled',false);setPref('occasionCountdownLimit',3);state.settings.prefs.mainDashboard=DashboardModel.defaults(['W01','W08']);scheduleLocalSave();dispatchEvent(new Event('pagehide'))});
 await page.reload();await page.waitForFunction(()=>typeof render==='function'&&!document.querySelector('#app-splash'));
 const prefs=await page.evaluate(()=>state.settings.prefs);assert.equal(prefs.hapticsEnabled,false);assert.equal(prefs.occasionCountdownLimit,3);
 assert.equal(prefs.mainDashboard.widgets.length,2);
 assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
 const report={passed:true,checks:['new-user task action hint','pinch zoom permitted','360/1280 fa/en light/dark at 100% and 200% root text','readable inputs','44px form actions','no popup horizontal overflow','simulated 420px keyboard viewport','pinch zoom not constrained','preferences survive immediate pagehide/reload'],errors,external};
 fs.writeFileSync('docs/qa/usability-ui-2026-12-15.json',JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report));await browser.close();
})().catch(e=>{console.error(e);process.exit(1)});
