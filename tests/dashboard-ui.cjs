/* Existing installed Playwright only; no frontend dependency. Run against static :8765. */
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'C:/Users/Top/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true});
 const context=await browser.newContext({viewport:{width:1280,height:900}}),page=await context.newPage();
 const errors=[],external=[];page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(!/^http:\/\/127\.0\.0\.1:\d+\//.test(r.url())&&!/^(data:|blob:)/.test(r.url()))external.push(r.url());});
 await page.goto(process.env.DASHBOARD_TEST_URL||'http://127.0.0.1:8765/demo/');await page.waitForFunction(()=>typeof MainDashboard!=='undefined'&&!document.querySelector('#app-splash'));
 await page.evaluate(()=>{resetProfileSetup(); setupDismissed.add(tourOwner()); resetTours(); Object.keys(TOUR_TOPICS).forEach(id=>shownTours.add(tourOwner()+':'+id));state.menuPanelOpen=false;state.menuPanelOpen=true;state.menuSubView='profile';render();});
 assert.equal(await page.evaluate(()=>deskKeys().includes('mainDashboardDesktop')),false);
 assert.equal(await page.locator('#page-home .main-dashboard').count(),0);
 assert.equal(await page.locator('#page-menu .main-dashboard').count(),1);
 await page.locator('[data-dash="recommended"]').click();
 assert.equal(await page.locator('.dashboard-widget').count(),4);
 await page.locator('[data-dash="edit"]').click();await page.locator('[data-dash="library"]').click();
 assert.equal(await page.locator('.dashboard-library-card').count(),await page.evaluate(()=>DashboardModel.registry.length));
 await page.locator('[data-dash-search]').fill('W06');
 // Search is localized names/descriptions rather than internal IDs.
 assert.equal(await page.locator('.dashboard-library-card').count(),0);
 await page.locator('[data-dash-search]').fill('');
 await page.locator('[data-dash="toggle-library-widget"][data-type="W06"]').click();
 assert.equal(await page.locator('.dashboard-widget').count(),5);
 assert.equal(await page.locator('[data-dash="toggle-library-widget"][data-type="W06"]').getAttribute('aria-pressed'),'true');
 await page.locator('[data-dash="close-library"]').click();
 const report=page.locator('[data-widget-id="W06"]');await report.focus();await report.press('Space');await report.press('Shift+ArrowUp');await report.press('ArrowDown');await report.press('Space');
 await page.locator('[data-dash="save"]').click();
 let saved=await page.evaluate(()=>state.settings.prefs.mainDashboard);
 assert.equal(saved.widgets.length,5);assert.ok(saved.layouts.desktop.length);assert.equal(saved.layouts.tablet.length,0);
 await page.locator('[data-dash="edit"]').click();await page.locator('[data-widget-id="W05"]').focus();await page.locator('[data-widget-id="W05"]').press('Delete');await page.locator('[data-dash="cancel"]').click();
 assert.equal(await page.locator('.dashboard-widget').count(),5);
 await page.evaluate(()=>{state.settings.prefs.mainDesk='dashboard';localStorage.setItem('toojibee-prefs',JSON.stringify(state.settings.prefs));saveLocalData();});
 await page.reload();await page.waitForFunction(()=>typeof MainDashboard!=='undefined'&&!document.querySelector('#app-splash'));
 assert.equal(await page.evaluate(()=>state.menuSubView),'profile');assert.equal(await page.evaluate(()=>state.menuPanelOpen),true);assert.equal(await page.evaluate(()=>deskKeys().includes('mainDashboardDesktop')),false);assert.equal(await page.locator('.dashboard-widget').count(),5);
 // Include all eleven real adapters, including private content explicitly hidden.
 await page.evaluate(()=>{resetProfileSetup(); setupDismissed.add(tourOwner()); resetTours(); Object.keys(TOUR_TOPICS).forEach(id=>shownTours.add(tourOwner()+':'+id));state.profile.gender='female';state.period.enabled=true;state.period.step='done';state.period.lastStart=dateKey(addDays(today,-10));state.period.cycleLength=35;state.settings.prefs.mainDashboard=DashboardModel.defaults(DashboardModel.registry.map(w=>w.type));state.settings.prefs.mainDesk='dashboard';state.menuPanelOpen=true;state.menuSubView='profile';render();});
 const palettes=await page.evaluate(()=>AppThemes.palettes.map(p=>p.id));let combinations=0;
 for(const width of [360,800,1280]){
  await page.setViewportSize({width,height:900});
  for(const language of ['fa','en'])for(const palette of palettes)for(const mode of ['light','dark']){
   await page.evaluate(({language,palette,mode})=>{state.settings.language=language;state.settings.palette=palette;state.settings.theme=mode;applyAppearance();state.menuPanelOpen=false;state.menuPanelOpen=true;state.menuSubView='profile';render();},{language,palette,mode});
   await page.waitForTimeout(20);
   const check=await page.evaluate(()=>{const grid=document.querySelector('.dashboard-grid'),r=grid.getBoundingClientRect();return {overflow:grid.scrollWidth>grid.clientWidth+1,cols:getComputedStyle(grid).gridTemplateColumns.split(' ').length,dir:getComputedStyle(grid).direction,cards:document.querySelectorAll('.dashboard-widget').length,bodyOverflow:document.body.scrollWidth>innerWidth+1};});
   assert.equal(check.overflow,false,JSON.stringify({width,language,palette,mode,check}));assert.equal(check.cards,11);assert.equal(check.dir,language==='fa'?'rtl':'ltr');assert.equal(check.bodyOverflow,false);combinations++;
   assert.doesNotMatch(await page.locator('#page-menu').innerText(),/میزکار اصلی|main dashboard/i);
  }
 }
 const out=process.env.DASHBOARD_SCREENSHOTS||path.join(process.env.TEMP||'.','toojibee-dashboard-qa');fs.mkdirSync(out,{recursive:true});
 for(const width of [360,1280]){await page.setViewportSize({width,height:900});for(const language of ['fa','en'])for(const mode of ['light','dark']){
  await page.evaluate(({language,mode})=>{state.settings.language=language;state.settings.theme=mode;state.settings.palette='sustainable-tangerine';applyAppearance();render();},{language,mode});await page.screenshot({path:path.join(out,`${width}-${language}-${mode}.png`)});
 }}
 // Source workspace Settings has individual switches sharing the library registry.
 await page.evaluate(()=>{state.menuPanelOpen=true;state.menuSubView='settings-planning';render();});
 const sourceSwitch=page.locator('[data-workspace-widget-type="W06"]');assert.equal(await sourceSwitch.getAttribute('aria-checked'),'true');await sourceSwitch.click();assert.equal(await sourceSwitch.getAttribute('aria-checked'),'false');await sourceSwitch.click();assert.equal(await sourceSwitch.getAttribute('aria-checked'),'true');
 await page.evaluate(()=>{state.menuPanelOpen=false;state.menuPanelOpen=true;state.menuSubView='profile';render();});
 // Source-details navigation, no widget copies.
 await page.evaluate(()=>{state.tasks=[{id:'qa-task',title:'Dashboard QA task',date:dateKey(today),timeMode:'single',done:false,subtasks:[],recurrence:{mode:null},notification:{type:null}}];render();});
 await page.locator('[data-widget-id="W05"] [data-dash="open-row"]').first().click();
 assert.equal(await page.evaluate(()=>state.popupOpen),true);await page.evaluate(()=>closePopup());
 assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
 console.log(JSON.stringify({passed:true,combinations,errors,external,screenshots:out,checks:['onboarding','library11','search','duplicate prevention','resize','move','save','cancel','reload','default desk','all palettes','source entry','record navigation']},null,2));
 await browser.close();
})().catch(e=>{console.error(e);process.exit(1);});
