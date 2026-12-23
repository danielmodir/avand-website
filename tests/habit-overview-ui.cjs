const assert=require('node:assert/strict');
const{chromium}=require(process.env.APPDATA+'/npm/node_modules/@playwright/cli/node_modules/playwright');
(async()=>{const browser=await chromium.launch({channel:'chrome',headless:true});try{
 const page=await browser.newPage(),errors=[],external=[],url=process.env.HABIT_TEST_URL||'http://127.0.0.1:8742/demo/';
 page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(/^https?:/.test(r.url())&&new URL(r.url()).origin!==new URL(url).origin)external.push(r.url())});
 await page.goto(url);await page.waitForFunction(()=>typeof MainDashboard!=='undefined'&&!document.querySelector('#app-splash'));
 let cases=0;
 for(const width of[360,1280])for(const language of['fa','en'])for(const theme of['light','dark']){
  await page.setViewportSize({width,height:800});
  await page.evaluate(({language,theme})=>{resetProfileSetup(); setupDismissed.add(tourOwner()); resetTours(); Object.keys(TOUR_TOPICS).forEach(id=>shownTours.add(tourOwner()+':'+id));state.menuPanelOpen=false;state.settings.language=language;AppThemes.apply(AppThemes.defaultId,theme);state.calDensity='compact';state.homeDate=new Date(today);state.habits=[];state.activeDesktopIndex=deskKeys().indexOf('habitsDesktop');render()},{language,theme});
  let section=page.locator('[data-desk=habitsDesktop] .habit-summary');
  assert.equal(await section.locator('.habit-summary-metrics b').allTextContents().then(x=>x.length),2);
  assert.equal(await section.locator('.habit-summary-trend i').count(),7);
  const ring=await section.locator('.habit-summary-donut').boundingBox();assert.ok(ring.width>=96&&ring.width<=112,JSON.stringify(ring));
  assert.equal(await section.locator('.habit-summary-progress').getAttribute('stroke-opacity'),'0');
  assert.equal(await section.locator('.habit-summary-reveal').getAttribute('aria-hidden'),'true');
  assert.ok(await section.evaluate(e=>e.scrollWidth<=e.clientWidth+1));
  await page.evaluate(()=>{state.habits=[0,1,2].map(i=>({id:'overview-'+i,title:'Habit '+i,startDate:dateKey(addDays(today,-7)),recurrence:{mode:'interval',interval:1,weekdays:[]},completedDates:i===0?[dateKey(today)]:[],goal:{period:'daily',target:1}}));render()});
  assert.deepEqual(await section.locator('.habit-summary-metrics b').allTextContents(),language==='fa'?['۱','۲']:['1','2']);
  await section.locator('.habit-summary-toggle').click();assert.equal(await section.locator('.habit-summary-toggle').getAttribute('aria-expanded'),'true');await section.locator('.habit-summary-toggle').click();
  await page.evaluate(()=>{state.habits.forEach(h=>h.completedDates=[dateKey(today)]);render()});assert.ok(await section.evaluate(e=>e.classList.contains('is-complete')));
  await page.evaluate(()=>{state.settings.prefs.mainDashboard=DashboardModel.defaults(['W08']);state.menuPanelOpen=true;state.menuSubView='profile';render()});
  assert.equal(await page.locator('[data-widget-type=W08] .habit-summary-metrics').count(),1);assert.ok(await page.locator('[data-widget-type=W08] .habit-summary').evaluate(e=>e.scrollWidth<=e.clientWidth+1));cases++;
 }
 await page.emulateMedia({reducedMotion:'reduce'});assert.equal(await page.locator('.habit-summary-trend i>b').first().evaluate(e=>getComputedStyle(e).animationName),'none');
 assert.deepEqual(errors,[]);assert.deepEqual(external,[]);console.log(JSON.stringify({cases,enlargedRing:true,realCounts:true,emptyPartialComplete:true,profileParity:true,detailsToggle:true,reducedMotion:true,errors,external}));
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exit(1)});
