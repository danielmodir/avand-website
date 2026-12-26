const assert = require('node:assert/strict');
const {chromium}=require((process.env.APPDATA||'C:/Users/Top/AppData/Roaming')+'/npm/node_modules/@playwright/cli/node_modules/playwright');
module.exports=(async()=>{
const browser=await chromium.launch({channel:'chrome',executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
const page=await browser.newPage({viewport:{width:1280,height:900},hasTouch:true});
page.setDefaultTimeout(15000);const errors=[],external=[];page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(!r.url().startsWith('http://127.0.0.1:8742')&&!r.url().startsWith('data:'))external.push(r.url())});
await page.goto('http://127.0.0.1:8742/demo/');await page.waitForFunction(()=>typeof state!=='undefined'&&!document.querySelector('#app-splash'),null,{timeout:45000}).catch(async e=>{console.log('boot',errors,await page.title(),await page.locator('body').innerText());throw e});
await page.evaluate(()=>{resetProfileSetup(); setupDismissed.add(tourOwner()); resetTours(); Object.keys(TOUR_TOPICS).forEach(id=>shownTours.add(tourOwner()+':'+id));state.menuPanelOpen=false;state.settings.language='en';state.activeDesktopIndex=deskKeys().indexOf('planning');state.tasks=[{id:'pin-test',title:'Ten steps',date:dateKey(today),pinned:false,done:false,photos:[],subtasks:[],recurrence:{mode:null},notification:{type:null}}];render();});
const row=()=>page.locator('[data-desk="planning"] [data-select-type="task"][data-select-id="pin-test"]').first();
assert.equal(await row().locator('.star-mini').count(),0);
await row().click({button:'right'});await page.locator('[data-ctx="pin"]').click();
assert.equal(await page.evaluate(()=>state.tasks[0].pinned),true);assert.equal(await row().locator('.task-pin').count(),1);
await row().focus();await page.keyboard.press('Shift+F10');await page.locator('[data-ctx="pin"]').click();assert.equal(await page.evaluate(()=>state.tasks[0].pinned),false);
await row().scrollIntoViewIfNeeded();await page.waitForTimeout(250);
const box=await row().boundingBox(), cdp=await page.context().newCDPSession(page);
await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:box.x+box.width/2,y:box.y+box.height/2}]});
await page.locator('[data-ctx="pin"]').waitFor();await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
await page.locator('[data-ctx="pin"]').click();assert.equal(await page.evaluate(()=>state.tasks[0].pinned),true);
await page.evaluate(()=>openPopup('task',null,state.tasks[0]));
for(let i=0;i<10;i++){await page.locator('#add-subtask-btn').click();await page.locator('[data-subidx="'+i+'"]').fill('Step '+(i+1));}
assert.equal(await page.locator('#add-subtask-btn').isVisible(),false);
assert.equal(await page.locator('.subtask-edit-row').count(),10);
assert.ok(await page.locator('.subtasks-list').evaluate(el=>el.scrollHeight>el.clientHeight));
await page.evaluate(()=>submitPopup());assert.equal(await page.evaluate(()=>state.tasks[0].subtasks.length),10);assert.equal(await page.evaluate(()=>state.tasks[0].pinned),true);
await page.evaluate(()=>{state.expandedTasks['pin-test']=true;render();});
assert.equal(await page.locator('[data-desk="planning"] .subtask-row').count(),10);
assert.ok(await page.locator('[data-desk="planning"] .subtask-children').evaluate(el=>el.scrollHeight>el.clientHeight));
for(const width of [360,1280])for(const language of ['fa','en'])for(const appearance of ['light','dark']){
 await page.setViewportSize({width,height:900});await page.evaluate(({language,appearance})=>{state.settings.language=language;state.settings.theme=appearance;AppThemes.apply(AppThemes.read().id,appearance);state.menuPanelOpen=false;state.deskFull=true;state.settings.prefs.mainDesk='occasionsDesktop';state.activeDesktopIndex=deskKeys().indexOf('occasionsDesktop');state.homeDate=new Date(2026,2,21);render();},{language,appearance});
 await page.evaluate(()=>{const item=visibleOccasionsForDate(state.homeDate)[0];state.occasionEditorKey=item.key;render();});
 assert.equal(await page.locator('html').getAttribute('data-theme'),appearance);
 const actions=page.locator('.occasion-detail-actions').filter({visible:true}).first();await actions.waitFor();
 assert.equal(await actions.locator('button').count(),3);
 const ys=await actions.locator('button').evaluateAll(bs=>bs.map(b=>b.getBoundingClientRect().y));assert.ok(Math.max(...ys)-Math.min(...ys)<2);
 const star=actions.locator('[data-action="occasion-toggle-star"]');assert.ok(await star.getAttribute('aria-label'));assert.equal(await star.locator('svg').count(),1);assert.ok((await star.locator('span').textContent()).trim());
 await star.scrollIntoViewIfNeeded();await star.click();assert.equal(await actions.locator('[data-action="occasion-toggle-star"]').getAttribute('aria-pressed'),'true');
 await actions.locator('[data-action="occasion-toggle-star"]').click();
}
await page.emulateMedia({reducedMotion:'reduce'});assert.ok(await page.locator('.occasion-detail-actions button').first().evaluate(el=>parseFloat(getComputedStyle(el).transitionDuration)<.001));
assert.deepEqual(errors,[]);assert.deepEqual(external,[]);console.log(JSON.stringify({passed:true,checks:['context menu pin/unpin','keyboard pin','touch long press pin','ten subtask editor/save','three-row checklist scroll','occasion row at360/1280 fa/en light/dark','star label/toggle','reduced motion','no external requests'],errors}));await browser.close();
})();
if(require.main===module) module.exports.catch(e=>{console.error(e);process.exit(1);});
