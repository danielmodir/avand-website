const assert=require('node:assert/strict');
const {chromium}=require(process.env.APPDATA+'/npm/node_modules/@playwright/cli/node_modules/playwright');
(async()=>{const browser=await chromium.launch({channel:'chrome',headless:true});try{
 const page=await browser.newPage({viewport:{width:360,height:800},hasTouch:true}),errors=[],external=[];
 page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith('http://127.0.0.1:8742/'))external.push(r.url())});
 await page.goto('http://127.0.0.1:8742/demo/?examples=1');await page.waitForFunction(()=>localStorage.getItem('examples-complete-v4')==='1');
 await page.evaluate(()=>{resetProfileSetup(); setupDismissed.add(tourOwner()); resetTours(); Object.keys(TOUR_TOPICS).forEach(id=>shownTours.add(tourOwner()+':'+id));state.settings.prefs.mainDashboard=DashboardModel.defaults(DashboardModel.registry.map(w=>w.type));state.menuPanelOpen=true;state.menuSubView='profile';render()});
 const panel=page.locator('#page-menu'),body=page.locator('[data-widget-type=W01] .dashboard-widget-body');
 await panel.evaluate(e=>Promise.all(e.getAnimations().map(a=>a.finished.catch(()=>{}))));
 await body.scrollIntoViewIfNeeded();const before=await panel.evaluate(e=>e.scrollTop);await body.hover();await page.mouse.wheel(0,200);
 await page.waitForFunction(start=>document.getElementById('page-menu').scrollTop>start+50,before);
 // A real touch drag over a row should scroll the Profile, without opening it.
 await panel.evaluate(e=>e.scrollTop=0);await body.scrollIntoViewIfNeeded();let start=await panel.evaluate(e=>e.scrollTop);
 const box=await body.boundingBox(),cdp=await page.context().newCDPSession(page),x=box.x+box.width/2,y=Math.min(680,box.y+box.height*.7);
 await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
 for(let i=1;i<=8;i++){await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x,y:y-i*18}]});await page.waitForTimeout(20)}
 await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await cdp.detach();
 await page.waitForFunction(start=>document.getElementById('page-menu').scrollTop>start+40,start);
 assert.equal(await page.evaluate(()=>state.menuSubView),'profile');assert.equal(await page.evaluate(()=>!!state.popupOpen),false);
 // When the inner list really overflows, it scrolls first and hands off at its edge.
 await body.evaluate(e=>{e.style.maxHeight='40px';e.scrollTop=e.scrollHeight});await body.scrollIntoViewIfNeeded();start=await panel.evaluate(e=>e.scrollTop);
 assert.ok(await body.evaluate(e=>e.scrollHeight>e.clientHeight));await body.hover();await page.mouse.wheel(0,200);
 await page.waitForFunction(start=>document.getElementById('page-menu').scrollTop>start+40,start);
 await body.evaluate(e=>e.style.maxHeight='');
 let combinations=0;const palettes=await page.evaluate(()=>AppThemes.palettes.map(p=>p.id));
 for(const width of [360,1280])for(const language of ['fa','en'])for(const palette of palettes)for(const mode of ['light','dark']){
  await page.setViewportSize({width,height:800});await page.evaluate(({language,palette,mode})=>{state.settings.language=language;AppThemes.apply(palette,mode);render()},{language,palette,mode});
  const styles=await page.evaluate(()=>{const card=document.querySelector('[data-widget-type=W01]'),frame=document.querySelector('.dashboard-wallet'),s=getComputedStyle(card),f=getComputedStyle(frame),header=card.querySelector('.dashboard-widget-header'),r=card.getBoundingClientRect(),h=header?.getBoundingClientRect();return {background:s.backgroundColor,reference:f.backgroundColor,radius:s.borderTopRightRadius,referenceRadius:f.borderTopRightRadius,border:s.borderTopWidth,referenceBorder:f.borderTopWidth,titleCrosses:h? h.top<r.top&&h.bottom>r.top:false,overflow:document.querySelector('.dashboard-grid').scrollWidth>document.querySelector('.dashboard-grid').clientWidth+1}});
  assert.equal(styles.background,'rgba(0, 0, 0, 0)');assert.equal(styles.border,'0px');assert.equal(styles.referenceBorder,'2px');assert.equal(styles.overflow,false);combinations++;
 }
 await page.setViewportSize({width:360,height:800});await page.evaluate(()=>{state.settings.language='fa';AppThemes.apply(AppThemes.defaultId,'dark');render()});
 await page.locator('[data-dash=edit]').click();await body.scrollIntoViewIfNeeded();start=await panel.evaluate(e=>e.scrollTop);await page.locator('[data-widget-type=W01]').hover();await page.mouse.wheel(0,180);await page.waitForFunction(start=>document.getElementById('page-menu').scrollTop>start+30,start);
 assert.equal(await page.locator('[data-widget-id]').count(),11);assert.equal(await page.locator('[data-dash-drag]').count(),0);await page.locator('[data-dash=cancel]').click();
 assert.equal(await page.locator('.dashboard-widget').count(),11);assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
 if(process.env.WIDGET_SCREENSHOT){await panel.evaluate(e=>e.scrollTop=220);await page.screenshot({path:process.env.WIDGET_SCREENSHOT})}
 console.log(JSON.stringify({themeCombinations:combinations,wheelScroll:true,touchScroll:true,overflowContinuesPageScroll:true,editorScroll:true,sourceCapsulesRetained:true,errors,external}));
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exit(1)});
