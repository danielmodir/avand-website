const assert=require('node:assert/strict');
const {chromium}=require('C:/Users/Top/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
module.exports=(async()=>{
const browser=await chromium.launch({channel:'chrome',headless:true});
try{
const page=await browser.newPage({viewport:{width:1280,height:900},serviceWorkers:'block'}),errors=[],external=[];
page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(!r.url().startsWith('http://127.0.0.1:8742')&&!r.url().startsWith('data:'))external.push(r.url())});
await page.goto('http://127.0.0.1:8742/demo/');await page.waitForFunction(()=>typeof state!=='undefined'&&!document.querySelector('#app-splash'),null,{timeout:90000});
const seed=()=>page.evaluate(()=>{endQuickStart();MainDashboard.ensureDefault();state.menuPanelOpen=false;state.deskFull=true;state.expandedTasks={};state.expandedHabits={};state.tasks=[{id:'swipe-steps',title:'Ten task steps',date:dateKey(today),done:false,photos:[],subtasks:Array.from({length:10},(_,i)=>({id:'s'+i,title:'Step '+i,done:false})),recurrence:{mode:null},notification:{type:null}}];state.habits=[{id:'habit-steps',startDate:dateKey(today),title:'Ten habit steps',completedDates:[],skippedDates:[],subhabits:Array.from({length:10},(_,i)=>({id:'h'+i,title:'Habit step '+i,completedDates:[]})),recurrence:{mode:'daily'},notification:{type:null}}];state.activeDesktopIndex=deskKeys().indexOf('planning');render();});
await seed();await page.waitForTimeout(700);
for(const width of [360,1280])for(const language of ['fa','en'])for(const appearance of ['light','dark'])for(const type of ['task','habit']){
 await page.setViewportSize({width,height:900});await page.evaluate(({language,appearance,type})=>{state.settings.language=language;AppThemes.apply(AppThemes.read().id,appearance);state.activeDesktopIndex=deskKeys().indexOf(type==='task'?'planning':'habitsDesktop');state.expandedTasks={};state.expandedHabits={};render();goToDesktopIndex(state.activeDesktopIndex);},{language,appearance,type});await page.waitForTimeout(600);
 console.log(width,language,appearance,type);
 const action=type==='task'?'toggle-subtasks':'toggle-subhabits';const toggle=page.locator(`.checklist-toggle[data-action="${action}"]`).filter({visible:true}).first();await toggle.waitFor();await page.waitForTimeout(150);await toggle.scrollIntoViewIfNeeded();
 const target=page.locator('#'+await toggle.getAttribute('aria-controls'));
 assert.equal(await target.locator(type==='task'?'.subtask-row':'.subhabit-row').count(),10);assert.equal(await toggle.getAttribute('aria-expanded'),'false');assert.equal(await target.evaluate(el=>el.clientHeight),0);assert.equal(await target.getAttribute('inert'),'');
 assert.ok(await toggle.evaluate(el=>{const b=el.getBoundingClientRect(),r=el.closest('.item-card').getBoundingClientRect();return b.x-r.x<3&&b.width>=44&&b.height>=44}));
 await target.evaluate(el=>el.dataset.animationIdentity='mounted');await toggle.click();assert.equal(await toggle.getAttribute('aria-expanded'),'true');await page.waitForTimeout(100);
 assert.equal(await target.getAttribute('data-animation-identity'),'mounted');assert.ok(await target.evaluate(el=>el.clientHeight>0 && el.clientHeight<el.scrollHeight));assert.equal(await target.getAttribute('inert'),null);
 await page.waitForTimeout(220);assert.equal(await target.evaluate(el=>el.style.height),'auto');
 assert.ok(await target.locator(type==='task'?'.subtask-children':'.subhabit-children').evaluate(el=>el.scrollHeight>el.clientHeight&&el.clientHeight<=133));
 if(width===360&&language==='fa'&&appearance==='dark'&&type==='habit'&&process.env.CHECKLIST_SCREENSHOT)await page.screenshot({path:process.env.CHECKLIST_SCREENSHOT});
 if(type==='habit'){await target.locator('input').first().check();assert.equal(await page.evaluate(()=>state.habits[0].subhabits[0].completedDates.includes(dateKey(today))),true);await target.locator('input').first().uncheck();}
 await toggle.focus();await page.keyboard.press('Enter');await page.waitForFunction(id=>document.getElementById(id)?.clientHeight===0,await target.getAttribute('id'),{timeout:5000});assert.equal(await target.evaluate(el=>el.clientHeight),0);
}
await page.evaluate(()=>{state.activeDesktopIndex=deskKeys().indexOf('planning');state.settings.language='en';render();});
const row=()=>page.locator('[data-desk="planning"] [data-select-type="task"][data-select-id="swipe-steps"]').first();
async function drag(delta,touch=false,cancel=false){await row().scrollIntoViewIfNeeded();const b=await row().boundingBox(),x=b.x+b.width*.5,y=b.y+b.height*.5;if(touch){const cdp=await page.context().newCDPSession(page);await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x+delta,y}]});await cdp.send('Input.dispatchTouchEvent',{type:cancel?'touchCancel':'touchEnd',touchPoints:[]});await cdp.detach();}else{await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x+delta,y,{steps:10});await page.mouse.up();}await page.waitForTimeout(280);assert.equal(await page.locator('#popup-overlay.show').count(),0);}
await drag(30);assert.equal(await page.evaluate(()=>pendingItemDeletes.size),0);assert.equal(await page.locator('#popup-overlay.show').count(),0);
await drag(90,true,true);assert.equal(await page.evaluate(()=>pendingItemDeletes.size),0);
await drag(-90);assert.equal(await page.evaluate(()=>state.tasks[0].done),true);
for(const touch of [false,true]){await drag(90,touch);assert.equal(await page.evaluate(()=>pendingItemDeletes.size),1);assert.equal(await page.locator('.swipe-delete-action').count(),0);assert.equal(await page.evaluate(()=>state.tasks.length),1);await page.locator('#item-delete-snackbar button').click();assert.equal(await page.evaluate(()=>pendingItemDeletes.size),0);assert.equal(await row().count(),1);}
await page.emulateMedia({reducedMotion:'reduce'});assert.ok(await page.locator('.checklist-reveal').first().evaluate(el=>parseFloat(getComputedStyle(el).transitionDuration)<.001));
assert.deepEqual(errors,[]);assert.deepEqual(external,[]);console.log(JSON.stringify({passed:true,checks:['task/habit collapse + physical-left chevron + 3-row scroll in 16 viewport/language/theme combinations','native Enter toggle','subhabit date ticks retained','short swipe/cancel preserved','left completion','mouse/touch direct delete Undo','no extra Delete button','reduced motion','no external requests']}));
}finally{await browser.close()}
})();if(require.main===module)module.exports.catch(e=>{console.error(e);process.exit(1)});
