const assert = require('node:assert/strict');
const {chromium} = require(process.env.PLAYWRIGHT_MODULE || 'C:/Users/Top/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');

async function exercise(browser,width,language,theme){
  const page=await browser.newPage({viewport:{width,height:900},reducedMotion:'reduce'});
  const errors=[], external=[];
  const url=process.env.DASHBOARD_TEST_URL || 'http://127.0.0.1:8873/demo/';
  page.on('pageerror',error=>errors.push(error.message));
  page.on('request',request=>{if(/^https?:/.test(request.url())&&new URL(request.url()).origin!==new URL(url).origin)external.push(request.url());});
  await page.route('**/assets/data/public-widgets.json',route=>route.fulfill({json:{market:{items:['usd','eur','silver-999','gold-18k'].map((id,i)=>({
    id,price_toman:150000+i*10000,updated_at:new Date().toISOString()
  }))}}}));
  await page.goto(url);
  await page.locator('.main-dashboard').waitFor();
  await page.locator('dialog.profile-setup[open]').waitFor();
  await page.evaluate(({language,theme})=>{
    resetProfileSetup();setupDismissed.add(tourOwner());resetTours();shownTours.add(tourOwner()+':general');
    state.settings.language=language;state.settings.theme=theme;
    Object.assign(state.settings.prefs,{mainDesk:'profile',widgetFrames:true,planningDeskEnabled:true,habitsDeskEnabled:true,financeDeskEnabled:true});
    state.activeDesktopIndex=0;
    const key=dateKey(today),recurrence={mode:null};
    state.tasks=[{id:'widget-task',title:'A long daily task title that needs to be truncated in the two-column widget. '.repeat(3),date:key,done:false,subtasks:[],recurrence}];
    state.habits=[{id:'widget-habit',title:'Daily reading',startDate:key,completedDates:[],goal:{period:'daily',target:1},recurrence}];
    state.settings.prefs.mainDashboard=DashboardModel.defaults(['W05','W07','W08','W12']);
    render();applyAppearance();
  },{language,theme});
  const widget=type=>page.locator(`[data-widget-type="${type}"]`);
  const checkbox=type=>widget(type).getByRole('checkbox');
  await checkbox('W05').click();
  assert.equal(await checkbox('W05').getAttribute('aria-checked'),'true');
  assert.equal(await widget('W05').locator('.dashboard-row-title').evaluate(node=>node.scrollWidth>node.clientWidth&&getComputedStyle(node).textOverflow==='ellipsis'),true);
  await checkbox('W07').click();
  assert.equal(await checkbox('W07').getAttribute('aria-checked'),'true');
  assert.match(await widget('W08').locator('.dashboard-ring').innerText(),/100|۱۰۰/);
  assert.equal(await widget('W08').locator('.dashboard-report p').count(),0);
  const setSize=(type,size)=>page.evaluate(({type,size})=>{
    state.settings.prefs.mainDashboard=DashboardModel.resize(state.settings.prefs.mainDashboard,type,MainDashboard.device(),size);
    render();
  },{type,size});
  await setSize('W08','M');
  await widget('W08').locator('.dashboard-report p').first().waitFor();
  await setSize('W08','H');
  const report=widget('W08').locator('.habit-summary-report');
  await report.waitFor();
  assert.equal(await report.locator('.habit-summary-day').count(),7);
  const verticalOverflow=await report.evaluate(node=>{
    const bounds=node.closest('.dashboard-widget-body').getBoundingClientRect();
    return node.getBoundingClientRect().bottom-bounds.bottom;
  });
  assert.ok(verticalOverflow<=1,`Report overflows the tile by ${verticalOverflow}px at ${width}px`);
  await setSize('W05','X');
  const filled=await widget('W05').boundingBox();
  await page.evaluate(()=>{state.tasks=[];render();});
  const empty=await widget('W05').boundingBox();
  assert.equal(empty.height,filled.height);
  assert.equal(await checkbox('W05').count(),0);
  await page.locator('.main-dashboard [data-dash="edit"]').click();
  const grid=page.locator('.dashboard-editing .dashboard-grid');
  assert.equal(await grid.locator('.dashboard-widget-dimensions').count(),0);
  assert.match(await grid.evaluate(node=>getComputedStyle(node,'::before').backgroundImage),/repeating-linear-gradient/);
  await page.locator('.dashboard-editing [data-dash="cancel"]').click();
  const market=widget('W12').locator('.live-market');
  await market.scrollIntoViewIfNeeded();
  assert.equal(await market.locator('.live-market-dot').count(),4);
  assert.equal(await market.locator('.live-status, [data-live-action="market-next"]').count(),0);
  await page.mouse.move(0,0);
  const symbol=market.locator('.live-market-symbol');
  const original=await symbol.innerText();
  await page.waitForFunction(value=>document.querySelector('.live-market-symbol')?.textContent!==value,original,{timeout:8500});
  const started=await symbol.innerText();
  await page.emulateMedia({reducedMotion:'no-preference'});
  const box=await market.boundingBox(),dx=language==='fa'?50:-50;
  const x=box.x+box.width/2,y=box.y+box.height/2;
  const activeDesk=await page.evaluate(()=>state.activeDesktopIndex);
  if(width<600){
    const cdp=await page.context().newCDPSession(page);
    await cdp.send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:1});
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
    for(let i=1;i<=6;i++)await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x+dx*i/6,y}]});
    await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    await cdp.send('Emulation.setTouchEmulationEnabled',{enabled:false});
  }else{
    await page.mouse.move(x,y);
    await page.mouse.down();
    await page.mouse.move(x+dx,y,{steps:6});
    await page.mouse.up();
  }
  const outgoing=market.locator('.live-market-outgoing');
  const frames=await outgoing.evaluate(node=>node.getAnimations()[0].effect.getKeyframes().map(frame=>frame.transform));
  assert.deepEqual(frames,['translateX(0px)',`translateX(${language==='fa'?100:-100}%)`]);
  await outgoing.waitFor({state:'detached'});
  assert.notEqual(await symbol.innerText(),started);
  assert.equal(await page.evaluate(()=>state.activeDesktopIndex),activeDesk);
  assert.equal(await market.locator('.live-market-dot[aria-pressed=true]').count(),1);
  assert.deepEqual(errors,[]);
  assert.deepEqual(external,[]);
  await page.close();
}

(async()=>{
  const browser=await chromium.launch({channel:'chrome',headless:true});
  try{
    await exercise(browser,360,'fa','dark');
    await exercise(browser,1280,'en','light');
    console.log('Verified widget resizing, completion, grid and currency rotation on mobile and desktop.');
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
