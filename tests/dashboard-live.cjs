/* Public static demo only: fresh browser, no authentication, synthetic local preferences. */
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'C:/Users/Top/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
(async()=>{
 const url=process.env.DASHBOARD_LIVE_URL||'https://danielmodir.github.io/avand-website/demo/';
 const browser=await chromium.launch({channel:'chrome',headless:true}),page=await browser.newPage({viewport:{width:1280,height:900}});
 const errors=[],external=[],badResponses=[],modules=[];page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(!r.url().startsWith('https://danielmodir.github.io/')&&!/^(data:|blob:)/.test(r.url()))external.push(r.url());});page.on('response',r=>{if(r.status()>=400)badResponses.push({url:r.url(),status:r.status()});if(/dashboard(?:-model|-adapters)?\.(?:js|css)\?/.test(r.url()))modules.push({url:r.url(),status:r.status()});});
 const response=await page.goto(url);assert.equal(response.status(),200);await page.waitForFunction(()=>typeof MainDashboard!=='undefined'&&!document.querySelector('#app-splash'),{},{timeout:60000});
 assert.equal(await page.evaluate(()=>Cloud.isConfigured()),false);assert.equal(await page.evaluate(()=>TOOJIBEE_CONFIG.apiBase),'');assert.ok(await page.locator('meta[name="robots"]').getAttribute('content').then(c=>c.includes('noindex')));
 await page.evaluate(()=>{resetProfileSetup(); setupDismissed.add(tourOwner()); resetTours(); Object.keys(TOUR_TOPICS).forEach(id=>shownTours.add(tourOwner()+':'+id));});await page.locator('#toolbar-avatar-btn').click();
 assert.equal(await page.evaluate(()=>deskKeys().includes('mainDashboardDesktop')),false);
 assert.equal(await page.locator('#page-home .main-dashboard').count(),0);
 assert.equal(await page.locator('#page-menu .main-dashboard').count(),1);
 await page.locator('[data-dash="recommended"]').click();assert.equal(await page.locator('.dashboard-widget').count(),4);
 await page.locator('[data-dash="edit"]').click();await page.locator('[data-dash="library"]').click();assert.equal(await page.locator('.dashboard-library-card').count(),await page.evaluate(()=>DashboardModel.registry.length));await page.locator('[data-dash="toggle-library-widget"][data-type="W06"]').click();await page.locator('[data-dash="save"]').click();assert.equal(await page.locator('.dashboard-widget').count(),5);
 await page.reload();await page.waitForFunction(()=>typeof MainDashboard!=='undefined'&&!document.querySelector('#app-splash'));assert.equal(await page.evaluate(()=>state.settings.prefs.mainDashboard.widgets.length),5);
 let combinations=0;for(const width of [360,1280]){await page.setViewportSize({width,height:900});for(const language of ['fa','en'])for(const mode of ['light','dark']){
  await page.evaluate(({language,mode})=>{resetProfileSetup(); setupDismissed.add(tourOwner()); resetTours(); Object.keys(TOUR_TOPICS).forEach(id=>shownTours.add(tourOwner()+':'+id));state.menuPanelOpen=true;state.menuSubView='profile';state.settings.language=language;state.settings.theme=mode;applyAppearance();render();},{language,mode});
  const check=await page.evaluate(()=>{const grid=document.querySelector('.dashboard-grid');return {overflow:grid.scrollWidth>grid.clientWidth+1,dir:getComputedStyle(grid).direction,cards:document.querySelectorAll('.dashboard-widget').length};});assert.equal(check.overflow,false);assert.equal(check.cards,5);assert.equal(check.dir,language==='fa'?'rtl':'ltr');combinations++;
 }}
 assert.deepEqual(errors,[]);assert.deepEqual(external,[]);assert.deepEqual(badResponses,[]);assert.ok(modules.length>=4);assert.ok(modules.every(m=>m.status===200));
 const report={verifiedAt:new Date().toISOString(),url:page.url(),implementationCommit:process.env.DASHBOARD_IMPLEMENTATION_COMMIT||null,workflow:process.env.DASHBOARD_WORKFLOW_URL||null,status:'passed',combinations,errors,external,badResponses,modules,checks:['HTTP200','API disabled','noindex','profile entry','no standalone dashboard','suggested onboarding','library11','add widget','save','reload persistence','360/1280 fa/en light/dark']};
 fs.writeFileSync(path.join(__dirname,'../docs/main-dashboard/profile-verification.json'),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report,null,2));await browser.close();process.exit(0);
})().catch(e=>{console.error(e);process.exit(1);});
