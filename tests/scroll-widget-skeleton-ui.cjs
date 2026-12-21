const { chromium }=require(process.env.PLAYWRIGHT_MODULE||'C:/Users/Top/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const { existsSync }=require('node:fs');
const { resolve }=require('node:path');
const assert=require('node:assert/strict');

(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true});
 try {
  const page=await browser.newPage({viewport:{width:423,height:589},reducedMotion:'reduce'});
  const errors=[];
  page.on('pageerror',err=>errors.push(err.message));
  let releaseStart;
  const startGate=new Promise(r=>releaseStart=r);
  await page.route('**/*',async route=>{
   const url=new URL(route.request().url());
   if(url.origin!=='http://127.0.0.1:8872')return route.abort();
   if(url.pathname==='/demo/js/app.js')await startGate;
   const file=resolve(__dirname,'../frontend','.'+decodeURIComponent(url.pathname)+(url.pathname.endsWith('/')?'index.html':''));
   return existsSync(file)?route.fulfill({path:file}):route.fulfill({status:404,body:''});
  });
  const open=page.goto('http://127.0.0.1:8872/demo/',{waitUntil:'domcontentloaded',timeout:90000});
  await page.locator('#app-splash .splash-week i').first().waitFor({state:'visible',timeout:25000});
  assert.equal(await page.locator('#app-splash .splash-week i').count(),7);
  assert.match(await page.getByRole('status').first().innerText(),/بارگذاری/);
  releaseStart();
  await open;
  await page.locator('#app-splash').waitFor({state:'detached',timeout:30000});
  await page.evaluate(()=>{
   state.guest=false;state.menuPanelOpen=false;
   state.settings.prefs.profileAsDesk=true;
   state.activeDesktopIndex=0;
   state.settings.prefs.mainDashboard=DashboardModel.defaults(['W01','W04','W05','W07','W08','W09','W12','W13']);
   render();
  });
  const noop=await page.evaluate(async()=>{
    const wrap=document.getElementById('desktop-wrap'),profile=wrap.querySelector('[data-desk=profile]');
    profile.classList.add('qa-gesture');profile.scrollTop=100;
    const top=profile.scrollTop;
    await Promise.resolve();
    render();
    return wrap===document.getElementById('desktop-wrap')&&profile.isConnected&&profile.scrollTop===top;
  });
  assert.equal(noop,true,'unrelated render remounted the pager');
  await page.locator('[data-desk=profile] [data-dash=edit]').evaluate(el=>el.click());
  const geometry=await page.evaluate(()=>{
   const avatar=document.querySelector('[data-desk=profile] .profile-avatar-sm').getBoundingClientRect();
   const header=document.querySelector('[data-desk=profile] .profile-header-new').getBoundingClientRect();
   const actions=document.querySelectorAll('[data-desk=profile] .profile-action-column button');
   const points=[...actions].map(e=>e.getBoundingClientRect());
   return {size:avatar.width, right:points.every(p=>Math.abs(p.right-header.right)<2), separated:points[1].top>points[0].bottom, edit:!!document.querySelector('.profile-username-row .profile-edit-name')};
  });
  assert.equal(geometry.size,64); assert.ok(geometry.right&&geometry.separated&&geometry.edit,JSON.stringify(geometry));
  const controls=await page.locator('.dashboard-editing>.dashboard-section-heading .dashboard-edit-icon').evaluateAll(nodes=>nodes.map(el=>getComputedStyle(el).borderTopWidth));
  assert.deepEqual(controls,['0px','0px','0px']);
  await page.locator('[data-desk=profile] [data-dash=library]').evaluate(el=>el.click());
  assert.equal(await page.locator('.dashboard-library-image').count(),13);
  const css=await page.locator('.dashboard-library').evaluate(el=>({radius:getComputedStyle(el).borderTopLeftRadius,bg:getComputedStyle(el).backgroundColor,edges:[el.getBoundingClientRect().left,el.getBoundingClientRect().right]}));
  assert.equal(css.radius,'0px');assert.match(css.bg,/rgba/);assert.ok(css.edges[0]<2&&css.edges[1]>421,JSON.stringify(css));
  const toggle='[data-dash=toggle-library-widget][data-type=W06]';
  const measure=()=>page.evaluate(()=>{
    const pane=document.querySelector('.desktop-pane[data-desk=profile]');
    const shelf=document.querySelector('.dashboard-library-grid');
    return [document.querySelector('#page-home').scrollTop,pane.scrollTop,shelf.scrollLeft];
  });
  await page.evaluate(()=>{
    const pane=document.querySelector('.desktop-pane[data-desk=profile]');
    pane.scrollTop=130;
    document.getElementById('page-home').scrollTop=50;
    const shelf=document.querySelector('.dashboard-library-grid');shelf.scrollLeft=-160;
  });
  const before=await measure();
  assert.ok(before.some(n=>n>0)&&before[2]<0,JSON.stringify(before));
  await page.locator(toggle).evaluate(el=>el.click());
  assert.equal(await page.locator(toggle).getAttribute('aria-pressed'),'true');
  assert.equal(await page.locator('.dashboard-widget[data-widget-type=W06]').count(),1);
  assert.deepEqual(await measure(),before);
  await page.locator(toggle).evaluate(el=>el.click());
  assert.equal(await page.locator(toggle).getAttribute('aria-pressed'),'false');
  assert.equal(await page.locator('.dashboard-widget[data-widget-type=W06]').count(),0);
  assert.deepEqual(await measure(),before);
  assert.equal(await page.locator('.dashboard-undo').count(),1);
  for(const width of [360,1280])for(const lang of ['fa','en'])for(const theme of ['light','dark']){
   await page.setViewportSize({width,height:700});
   await page.evaluate(({lang,theme})=>{state.settings.language=lang;state.settings.theme=theme;applyAppearance();render();},{lang,theme});
   const over=await page.locator('.dashboard-library').evaluate(el=>el.getBoundingClientRect().left< -1 || el.getBoundingClientRect().right>innerWidth+1);
   assert.equal(over,false,JSON.stringify({width,lang,theme}));
  }
  assert.deepEqual(errors,[]);
  console.log('Verified startup skeleton, unchanged pager, profile geometry, 13 preview tiles, add/remove/undo and stable vertical/horizontal scroll');
 } finally {await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
