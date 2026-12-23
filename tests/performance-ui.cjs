/* Packaged UI: bounded history, loading accessibility and opt-in diagnostics. */
const assert=require('node:assert/strict'),fs=require('node:fs');
const{chromium}=require(process.env.APPDATA+'/npm/node_modules/@playwright/cli/node_modules/playwright');
(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true}),page=await browser.newPage({viewport:{width:360,height:800}});
 const url=process.env.PERFORMANCE_TEST_URL||'http://127.0.0.1:8743/demo/',origin=new URL(url).origin,errors=[],external=[],metrics=[],modules=[];
 page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(!r.url().startsWith(origin+'/')&&!/^(data:|blob:)/.test(r.url()))external.push(r.url());if(r.url().includes('/core/performance.js'))modules.push(r.url())});
 await page.route('**/performance-test-api/stats',route=>{metrics.push(route.request().postDataJSON());return route.fulfill({json:{ok:true}})});
 await page.goto(url);await page.waitForFunction(()=>typeof render==='function'&&!document.querySelector('#app-splash'));
 assert.equal(modules.length,0);assert.equal(metrics.length,0);
 await page.evaluate(async()=>{
  resetProfileSetup(); setupDismissed.add(tourOwner()); resetTours(); Object.keys(TOUR_TOPICS).forEach(id=>shownTours.add(tourOwner()+':'+id));const wallet={v:1,currency:'TOMAN',accounts:[{id:1,client_id:'perf',name:'Test',kind:'cash',balance_toman:10000}],categories:[],pending:[],debts:[],budgets:[],transactions:Array.from({length:350},(_,i)=>({id:i+1,request_id:'ui-'+i,kind:'expense',amount_toman:1,occurred_at:'2026-12-15T09:00:00Z',note:'Synthetic '+i,entries:[{account_id:1,amount_toman:-1}]})),recurrences:[],recurrenceHistory:[],savingsGoals:[],savingsMovements:[],cards:[],corrections:[],installmentPlans:[],installmentPayments:[]};
  FinanceDesk.lock(false);FinanceVault.open=async()=>wallet;FinanceVault.save=async()=>{};await FinanceDesk.unlock();state.activeDesktopIndex=deskKeys().indexOf('financeDesktop');render();
 });
 assert.equal(await page.locator('.finance-ledger-row').count(),100);
 await page.locator('[data-action=finance-more-transactions]').click();assert.equal(await page.locator('.finance-ledger-row').count(),200);
 for(const width of [360,1280])for(const language of ['fa','en'])for(const theme of ['light','dark']){
  await page.setViewportSize({width,height:800});await page.evaluate(({language,theme})=>{state.settings.language=language;state.settings.theme=theme;applyAppearance();render();const area=document.createElement('div');area.id='performance-skeleton-test';area.innerHTML=loadingSkeleton(3);document.body.appendChild(area)},{language,theme});
  const skeleton=page.locator('#performance-skeleton-test .loading-skeleton');assert.equal(await skeleton.getAttribute('aria-busy'),'true');assert.ok(await skeleton.getAttribute('aria-label'));assert.equal(await skeleton.locator('span').count(),3);await page.locator('#performance-skeleton-test').evaluate(el=>el.remove());
 }
 await page.emulateMedia({reducedMotion:'reduce'});assert.equal(await page.evaluate(()=>{const el=document.createElement('div');el.innerHTML=loadingSkeleton(1);document.body.appendChild(el);const animation=getComputedStyle(el.querySelector('span')).animationName;el.remove();return animation}),'none');
 await page.evaluate(async()=>{TOOJIBEE_CONFIG.backend='php';TOOJIBEE_CONFIG.apiBase='/performance-test-api';state.settings.prefs.statsOptIn=true;await Promise.all([loadPerformanceDiagnostics(),loadPerformanceDiagnostics()]);PerformanceDiagnostics.rendered(80);PerformanceDiagnostics.flush();PerformanceDiagnostics.flush()});
 await page.waitForTimeout(100);assert.equal(modules.length,1);assert.deepEqual(metrics,[{event:'perf_render_slow'}]);
 await page.evaluate(()=>{state.settings.prefs.statsOptIn=false;PerformanceDiagnostics.rendered(1000);PerformanceDiagnostics.flush()});await page.waitForTimeout(50);assert.equal(metrics.length,1);
 assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
 const report={passed:true,checks:['100 then 200 history rows','8 language/theme/viewport combinations','accessible reduced-motion skeleton','no diagnostics by default','one lazy same-origin diagnostics module after opt-in','allowlisted aggregate event only','opt-out stops collection'],errors,external};
 fs.writeFileSync('docs/qa/performance-ui-2026-12-15.json',JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report));await browser.close();
})().catch(e=>{console.error(e);process.exit(1)});
