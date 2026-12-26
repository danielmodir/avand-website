/* Widget shelf and four physical resize edges, using real browser pointers. */
const assert=require('node:assert/strict');
const {chromium}=require(process.env.APPDATA+'/npm/node_modules/@playwright/cli/node_modules/playwright');
(async()=>{
const browser=await chromium.launch({channel:'chrome',headless:true}),page=await browser.newPage({viewport:{width:519,height:900}}),url=process.env.WIDGET_SHELF_URL||'http://127.0.0.1:8742/demo/';
const errors=[],external=[];page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(!r.url().startsWith(new URL(url).origin+'/')&&!/^(data:|blob:)/.test(r.url()))external.push(r.url())});
await page.goto(url);await page.waitForFunction(()=>typeof MainDashboard!=='undefined'&&!document.querySelector('#app-splash'));
async function setup(types=['W01','W08','W11']){await page.evaluate(types=>{resetProfileSetup(); setupDismissed.add(tourOwner()); resetTours(); Object.keys(TOUR_TOPICS).forEach(id=>shownTours.add(tourOwner()+':'+id));state.settings.prefs.mainDashboard=DashboardModel.defaults(types);state.settings.prefs.mainDesk='profile';state.menuPanelOpen=true;state.menuSubView='profile';state.profile.gender='female';state.period.enabled=true;state.period.step='done';state.period.discreet=false;state.period.lastStart=dateKey(addDays(today,-10));state.period.cycleLength=35;render()},types);await page.waitForTimeout(100);}
await setup();assert.equal(await page.locator('[data-widget-type=W08]').getAttribute('data-widget-size'),'S');
assert.equal(await page.locator('[data-widget-type=W08] .habit-summary-copy').isVisible(),false);assert.equal(await page.locator('[data-widget-type=W08] .habit-summary-donut').isVisible(),true);
await page.locator('[data-dash=edit]').click();await page.waitForTimeout(100);
assert.equal(await page.locator('[data-widget-id=W01] [data-dash-edge]').count(),4);
assert.equal(await page.locator('[data-dash-edge=left]').first().evaluate(el=>getComputedStyle(el,'::after').display),'none');
assert.equal(await page.locator('.dashboard-dock').evaluate(el=>getComputedStyle(el).borderTopWidth),'0px');
async function resize(edge,dy){const item=page.locator(`[data-widget-id=W01] [data-dash-edge=${edge}]`);await item.scrollIntoViewIfNeeded();const r=await item.boundingBox();await page.mouse.move(r.x+r.width/2,r.y+r.height/2);await page.mouse.down();await page.mouse.move(r.x+r.width/2,r.y+r.height/2+dy,{steps:10});await page.mouse.up();}
await resize('bottom',100);assert.equal(await page.locator('[data-widget-id=W01]').getAttribute('data-widget-size'),'L');
await resize('top',100);assert.equal(await page.locator('[data-widget-id=W01]').getAttribute('data-widget-size'),'M');
await page.locator('[data-widget-id=W01]').focus();await page.keyboard.press('Delete');assert.equal(await page.locator('.dashboard-undo').count(),1);
const before=await page.locator('.dashboard-undo circle').evaluate(el=>parseFloat(getComputedStyle(el).strokeDashoffset));await page.waitForTimeout(500);const after=await page.locator('.dashboard-undo circle').evaluate(el=>parseFloat(getComputedStyle(el).strokeDashoffset));assert.ok(after>before);await page.locator('[data-dash=undo]').click();assert.equal(await page.locator('[data-widget-id=W01]').count(),1);
await page.locator('[data-dash=library]').click();await page.waitForTimeout(280);
const plus=await page.locator('[data-dash=library]').boundingBox(),shelf=await page.locator('.dashboard-library').boundingBox();assert.ok(shelf.y>=plus.y+plus.height);
assert.equal(await page.locator('.dashboard-library-card').count(),await page.evaluate(()=>DashboardModel.registry.length));assert.equal(await page.locator('.dashboard-library-image').count(),await page.evaluate(()=>DashboardModel.registry.length));
const strip=page.locator('.dashboard-library-grid');assert.ok(await strip.evaluate(el=>el.scrollWidth>el.clientWidth));
await page.locator('[data-dash-search]').fill('not-a-widget');assert.equal(await page.locator('.dashboard-library-card').count(),0);await page.locator('[data-dash-search]').fill('');assert.equal(await page.locator('.dashboard-library-card').count(),await page.evaluate(()=>DashboardModel.registry.length));
await page.waitForTimeout(280);await page.screenshot({path:'C:/Users/Top/.codex/visualizations/2026/12/01/01a231f5-1554-78d2-80f1-52cebd73f949/widget-shelf.png'});
await page.locator('[data-dash=close-library]').click();await page.locator('[data-dash=cancel]').click();
for(const width of [360,1280])for(const language of ['fa','en'])for(const theme of ['light','dark']){
 await page.setViewportSize({width,height:900});await setup();await page.evaluate(({language,theme})=>{state.settings.language=language;state.settings.theme=theme;applyAppearance();render()},{language,theme});
 const square=await page.locator('[data-widget-id=W08]').boundingBox();assert.ok(Math.abs(square.width-square.height)<2);
 await page.locator('[data-dash=edit]').click();await page.locator('[data-dash=library]').click();await page.waitForTimeout(280);
 assert.ok(await page.locator('.dashboard-library').evaluate(el=>el.getBoundingClientRect().right<=innerWidth+1&&el.getBoundingClientRect().left>=0));
 await page.locator('[data-dash=close-library]').click();await page.locator('[data-dash=cancel]').click();
}
await page.evaluate(()=>{state.menuPanelOpen=false;state.desktopIndex=deskKeys().indexOf('period');render()});
assert.equal(await page.locator('.period-overview').evaluate(el=>getComputedStyle(el).borderTopWidth),'0px');assert.equal(await page.locator('.period-overview').evaluate(el=>getComputedStyle(el).backgroundColor),'rgba(0, 0, 0, 0)');
assert.deepEqual(errors,[]);assert.deepEqual(external,[]);await browser.close();console.log(JSON.stringify({passed:true,checks:['four edges','top/bottom pointer resize','default squares','habit chart only','borderless dock/period overview','animated undo countdown','anchored preview shelf','search','horizontal overflow','privacy-safe unique previews','8 viewport/language/theme combinations'],errors,external}));
})().catch(e=>{console.error(e);process.exit(1)});
