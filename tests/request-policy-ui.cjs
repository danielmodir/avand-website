/* Real app debounce, stale-result and reference-cache behavior, with an isolated fake API. */
const assert=require('node:assert/strict');const{chromium}=require(process.env.APPDATA+'/npm/node_modules/@playwright/cli/node_modules/playwright');
(async()=>{
const browser=await chromium.launch({channel:'chrome',headless:true}),page=await browser.newPage({viewport:{width:360,height:800}}),base=process.env.POLICY_TEST_URL||'http://127.0.0.1:8742/demo/';const errors=[],searches=[],files=[];page.on('pageerror',e=>errors.push(e.message));
await page.route('**/js/config.js*',route=>route.fulfill({contentType:'text/javascript',body:"window.TOOJIBEE_CONFIG={apiBase:'/policy-test-api',backend:'php'};"}));
await page.route('**/js/bundle.js*',async route=>{const response=await route.fetch();const body=(await response.text()).replace('apiBase:"",backend:"django"','apiBase:"/policy-test-api",backend:"php"');await route.fulfill({response,body})});
await page.route('**/policy-test-api/**',route=>{const url=new URL(route.request().url());if(url.pathname.endsWith('/social/search')){const q=url.searchParams.get('q');searches.push(q);return route.fulfill({json:[{id:'peer-'+q,username:q,public_id:'TEST',name:q}]})}return route.fulfill({json:{months:[]}})});
page.on('request',r=>{if(/assets\/data\/(occasions|hijri-months)\.json/.test(r.url()))files.push(r.url())});
await page.goto(base);await page.waitForFunction(()=>typeof RequestPolicy!=='undefined'&&typeof render==='function'&&!document.querySelector('#app-splash')&&OCCASIONS_DATA!==null);
await page.evaluate(()=>{resetProfileSetup(); setupDismissed.add(tourOwner()); resetTours(); Object.keys(TOUR_TOPICS).forEach(id=>shownTours.add(tourOwner()+':'+id));state.guest=false;state.profile.userId='policy-test';state.menuPanelOpen=true;state.menuSubView='friend-add';friendAddTab='people';render()});
await page.waitForTimeout(600);await page.locator('#friend-search').pressSequentially('sara',{delay:45});await page.waitForTimeout(140);assert.equal(searches.length,0);await page.waitForTimeout(300);assert.deepEqual(searches,['sara'],JSON.stringify({input:await page.locator('#friend-search').inputValue(),state:await page.evaluate(()=>state.friendSearch)}));
await page.locator('#friend-search').dispatchEvent('compositionstart');await page.locator('#friend-search').evaluate(el=>el.dispatchEvent(new InputEvent('input',{bubbles:true,data:'س',inputType:'insertCompositionText',isComposing:true})));await page.waitForTimeout(420);assert.equal(searches.length,1);
await page.evaluate(()=>{window.policyResolvers={};Cloud.searchUser=q=>new Promise(r=>policyResolvers[q]=r)});
await page.locator('#friend-search').fill('ali');await page.waitForTimeout(400);await page.locator('#friend-search').fill('nika');await page.waitForTimeout(400);
await page.evaluate(()=>policyResolvers.nika([{id:'nika',name:'nika',username:'nika',userId:'TJ-NIKA'}]));await page.waitForTimeout(50);
await page.evaluate(()=>policyResolvers.ali([{id:'ali',name:'ali',username:'ali',userId:'TJ-ALI'}]));await page.waitForTimeout(50);assert.equal(await page.evaluate(()=>state.friendSearchResults[0].id),'nika');
await page.evaluate(()=>{state.menuSubView='profile';state.guest=false;render();openPopup('task',null,null)});await page.locator('#f-title').fill('Only one task');const before=await page.evaluate(()=>state.tasks.length);
const locked=await page.evaluate(()=>{const b=document.querySelector('#popup-submit');b.click();const locked=b.disabled;b.click();return locked});assert.equal(locked,true);await page.waitForTimeout(100);assert.equal(await page.evaluate(()=>state.tasks.length),before+1);
assert.ok(files.some(url=>url.includes('occasions.json')));files.length=0;await page.reload();await page.waitForFunction(()=>typeof RequestPolicy!=='undefined'&&!document.querySelector('#app-splash')&&OCCASIONS_DATA!==null);assert.equal(files.length,0,JSON.stringify(files));
assert.deepEqual(errors,[]);await browser.close();console.log(JSON.stringify({passed:true,checks:['one request after typing pause','IME pause','stale response suppression','synchronous submit lock','one task for duplicate click','reference cache across reload'],errors}));
})().catch(e=>{console.error(e);process.exit(1)});


