const {chromium}=require('C:/Users/Top/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true});
 const page=await browser.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://127.0.0.1:8742/demo/');
 await page.waitForFunction(()=>typeof state!=='undefined'&&!document.querySelector('#app-splash'));
 for(const width of [360,471,1280])for(const language of ['fa','en'])for(const theme of ['light','dark']){
  await page.setViewportSize({width,height:780});
  await page.evaluate(({language,theme})=>{resetProfileSetup(); setupDismissed.add(tourOwner()); resetTours(); Object.keys(TOUR_TOPICS).forEach(id=>shownTours.add(tourOwner()+':'+id));state.settings.language=language;state.settings.theme=theme;state.menuPanelOpen=false;state.activeDesktopIndex=0;applyAppearance();render();},{language,theme});
  await page.waitForTimeout(350);
  assert.equal(await page.locator('#device').evaluate(e=>e.classList.contains('profile-desk-active')),true);
  assert.equal(await page.locator('#desktop-dots [data-key="profile"]').count(),0);
  assert.equal(await page.locator(width<960?'#page-home>.home-cal-widget':'#page-calendar').isVisible(),false);
  assert.ok(await page.locator('[data-theme-logo]').first().evaluate(e=>e.complete&&e.naturalWidth>0),'restored logo loads');
  await page.evaluate(()=>{state.menuPanelOpen=true;state.menuSubView='admin';render();});await page.waitForTimeout(700);
  assert.equal(await page.locator('.enter-admin .section-title').filter({hasText:language==='fa'?'میزکارهای فعال':'Enabled desktops'}).count(),0);
  const cards=page.locator('.enter-admin .desktop-manage-card');
  assert.ok(await cards.count()>1);{const a=await cards.nth(0).boundingBox(),b=await cards.nth(1).boundingBox();assert.ok(Math.abs(a.y-b.y)<2);assert.ok(Math.abs(a.x-b.x)>50);assert.ok(a.height>=128);assert.ok(a.x+a.width<=b.x||b.x+b.width<=a.x);}
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);
  await page.evaluate(()=>{state.menuPanelOpen=false;render();goToDesktopIndex(1);});await page.waitForTimeout(650);
  assert.equal(await page.locator('#device').evaluate(e=>e.classList.contains('profile-desk-active')),false);
  assert.equal(await page.locator(width<960?'#page-home>.home-cal-widget':'#page-calendar').isVisible(),true);
  await page.evaluate(()=>{state.settings.prefs.calendarSecondaryDates=true;setCalDensity('full');render();});await page.waitForTimeout(300);
  assert.ok(await page.locator('.cal-secondary-heading').count()>0);
  assert.ok(await page.locator('.cal-secondary-heading').first().textContent());
  await page.evaluate(()=>{state.menuPanelOpen=true;state.menuSubView='settings-calendar';render();});
  await page.locator('.menu-panel-content [data-key="calendarSecondaryDates"]').click();
  assert.equal(await page.evaluate(()=>pref('calendarSecondaryDates')),false);
  assert.equal(await page.locator('.cal-secondary-heading').count(),0);
  await page.evaluate(()=>{state.settings.prefs.calendarSecondaryDates=true;});
 }
 assert.deepEqual(errors,[]);await browser.close();console.log('PASS 12 viewport/language/theme cases: profile calendar, navigation, logos and management');
})().catch(e=>{console.error(e);process.exit(1);});
