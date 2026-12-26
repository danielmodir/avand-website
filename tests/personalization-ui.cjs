/* Local isolated browser verification; does not touch the user's demo storage. */
const {chromium}=require('C:/Users/Top/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const assert=require('node:assert/strict'),fs=require('node:fs');
(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true}),page=await browser.newPage({viewport:{width:1280,height:900}}),errors=[],external=[];
 page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(!/^(http:\/\/127\.0\.0\.1:8742|data:|blob:)/.test(r.url()))external.push(r.url());});
 await page.goto('http://127.0.0.1:8742/demo/');await page.waitForFunction(()=>typeof state!=='undefined'&&!document.querySelector('#app-splash'));
 await page.evaluate(()=>{resetProfileSetup(); setupDismissed.add(tourOwner()); resetTours(); Object.keys(TOUR_TOPICS).forEach(id=>shownTours.add(tourOwner()+':'+id));state.menuPanelOpen=false;state.activeDesktopIndex=0;state.settings.prefs.mainDashboard=DashboardModel.defaults(['W01','W06','W08','W09','W12','W13']);state.settings.prefs.mainDesk='profile';MainDashboard.restoreDefault();render();});
 for(const width of [360,1280])for(const language of ['fa','en'])for(const theme of ['light','dark']){
  await page.setViewportSize({width,height:900});await page.evaluate(({language,theme})=>{state.settings.language=language;state.settings.theme=theme;state.settings.prefs.widgetFrames=false;state.settings.prefs.mainDashboard.widgets.forEach(w=>{w.settings.collapsed=false;});state.menuPanelOpen=false;state.activeDesktopIndex=0;applyAppearance();render();},{language,theme});
  await page.waitForTimeout(100);
  assert.equal(await page.locator('.profile-desk').count(),1);
  await page.locator('[data-widget-type=W08] [data-dash=collapse]').click();
  await page.waitForFunction(()=>state.settings.prefs.mainDashboard.widgets.find(w=>w.type==='W08').settings.collapsed===true);
  assert.equal(await page.locator('[data-widget-type=W08] .dashboard-widget-body').isVisible(),false);
  await page.locator('[data-widget-type=W08] [data-dash=collapse]').click();
  assert.equal(await page.locator('[data-widget-type=W08] .dashboard-widget-body').isVisible(),true);
  assert.equal(await page.locator('[data-live-market]').count(),1);
  assert.equal(await page.locator('.live-weather').count(),1);
  const capsule=await page.locator('[data-live-market]').boundingBox();assert.ok(capsule.height<=160,'market uses a compact finance capsule');
  await page.locator('[data-market-index="3"]').click();
  assert.equal(await page.locator('[data-market-index="3"]').getAttribute('aria-pressed'),'true');
  assert.equal(await page.locator('[data-widget-type=W08] .dashboard-ring').count(),1);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);
  for(const type of ['task','habit','event']){
   await page.evaluate(type=>openPopup(type,null,null),type);await page.locator('#f-title').fill('Personalization '+type);
   await page.locator('.item-customization summary').click();
   await page.locator('[data-item-sticker=cake]').click();
   // Rerender must retain the title draft and chosen sticker.
   assert.equal(await page.locator('#f-title').inputValue(),'Personalization '+type);
   await page.locator('.item-customization summary').click();
   if(type!=='event'){
     await page.locator('#f-priority + .tj-select').click();
     await page.locator('.popup-select-menu [data-i="0"]').click();
   }
   else await page.locator('[data-ecolor]').nth(2).click();
   await page.evaluate(()=>submitPopup());
   const saved=await page.evaluate(type=>state[type+'s'].find(r=>r.title==='Personalization '+type),type);
   assert.equal(saved.sticker,'cake');if(type!=='event')assert.equal(saved.priority,1);else assert.ok(saved.color);
  }
  const counts=await page.evaluate(()=>{const d=itemsForDate(today);return{rings:document.querySelector('.day-cell.today .calendar-item-rings')?.children.length,expected:d.tasks.length+d.events.length};});assert.equal(counts.rings,counts.expected);
  await page.evaluate(()=>{state.menuPanelOpen=true;state.menuSubView='settings-general';render();});
  assert.equal(await page.locator('[data-action=set-palette]').count(),8);
  for(const id of ['classic-1','classic-2']){await page.locator('[data-action=set-palette][data-val='+id+']').click();assert.equal(await page.evaluate(()=>document.documentElement.dataset.palette),id);}
  await page.evaluate(()=>{state.menuPanelOpen=false;state.activeDesktopIndex=0;render();});
  await page.locator('[data-dash=edit]').click();
  await page.locator('[data-dash=frames]').check();
  await page.locator('[data-dash=cancel]').click();
  assert.equal(await page.evaluate(()=>!!state.settings.prefs.widgetFrames),false);
  await page.locator('[data-dash=edit]').click();
  await page.locator('[data-dash=frames]').check();
  assert.equal(await page.locator('.owner-framed').count(),6);
  await page.locator('[data-dash=save]').click();
 }
 await page.screenshot({path:'tmp/personalization-desktop.png',fullPage:true});
 assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
 fs.writeFileSync('tmp/personalization-ui.json',JSON.stringify({cases:8,errors,external},null,2));
 console.log('PASS 8 language/theme/viewport cases, forms, rings, palettes and widget frames');await browser.close();process.exit(0);
})().catch(e=>{console.error(e);process.exit(1);});
