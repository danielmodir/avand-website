const {chromium}=require('C:/Users/Top/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const assert=require('node:assert/strict');
(async()=>{const browser=await chromium.launch({channel:'chrome',headless:true});try{
for(const width of [360,1280])for(const language of ['fa','en'])for(const theme of ['light','dark']){
 const page=await browser.newPage({viewport:{width,height:900},serviceWorkers:'block'}),errors=[],external=[];
 page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith('http://127.0.0.1:8744/'))external.push(r.url())});
 await page.goto(process.env.FORM_REVIEW_URL||'http://127.0.0.1:8744/demo/');await page.waitForFunction(()=>{try{return !!state.settings&&typeof endQuickStart==='function'&&!document.querySelector('#app-splash')}catch{return false}},null,{timeout:90000});
 await page.evaluate(({language,theme})=>{endQuickStart();state.settings.language=language;state.settings.theme=theme;applyAppearance();state.menuPanelOpen=false;render();},{language,theme});
 const share=await page.locator('.workspace-caption').evaluate(el=>{
  const title=el.querySelector('span'),button=el.querySelector('.workspace-share');
  const before=button.getBoundingClientRect();title.textContent='A much longer workspace title';
  const after=button.getBoundingClientRect();return {before:before.x,after:after.x,title:title.getBoundingClientRect().x};
 });assert.ok(Math.abs(share.before-share.after)<1);assert.ok(share.after<share.title);
 for(const type of ['task','habit','event']){
  await page.evaluate(type=>openPopup(type,null,null),type);await page.waitForTimeout(400);
  if(type!=='habit'){
   const date=page.locator('[data-sub=calendar]');assert.equal(await date.innerText(),await page.evaluate(()=>t('dateTitle')));
   await date.click();await page.waitForFunction(()=>!!dp);await page.evaluate(()=>{dp.value=dateKey(today);dp.end=dp.value;dpFinish()});
   assert.equal(await date.innerText(),await page.evaluate(()=>formatDateLabel(dateKey(today))));
  }
  await page.locator('#f-title').fill('Review '+type);await page.locator('#f-title').click();
  assert.equal(await page.locator('#f-title').evaluate(el=>getComputedStyle(el).outlineStyle),'none');
  if(type!=='event'){
   assert.ok(await page.locator('#add-subtask-btn').evaluate(el=>el.getAnimations().length>0));
   await page.locator('#add-subtask-btn').click();await page.locator('[data-subidx="0"]').fill('Child');
   assert.ok(await page.locator('#add-subtask-btn').evaluate(el=>el.getAnimations().length>0));
  }
  await page.locator('[data-sticker-picker]').click();
  assert.ok(await page.locator('.sticker-popover').evaluate(el=>el.getAnimations().length>0));await page.waitForTimeout(350);
  const tip=await page.locator('.sticker-popover').evaluate(el=>{const r=el.getBoundingClientRect(),b=document.querySelector('[data-sticker-picker]').getBoundingClientRect();return {x:r.x+parseFloat(getComputedStyle(el).getPropertyValue('--sticker-tip-x')),target:b.x+b.width/2,animations:el.getAnimations().length}});
  assert.ok(Math.abs(tip.x-tip.target)<5,JSON.stringify(tip));
  await page.locator('.sticker-popover [data-item-sticker=book]').click();assert.equal(await page.evaluate(()=>formDraft.sticker),'book');
  assert.equal(await page.locator('.item-customization [data-item-sticker]').count(),0);
  await page.locator('.item-customization summary').click();await page.waitForTimeout(50);
  assert.ok(await page.locator('.item-customization-body').evaluate(el=>el.getAnimations().length>0));
  await page.screenshot({path:`output/form-review-${width}-${language}-${theme}-${type}.png`});
  await page.evaluate(()=>closePopup());
 }
 await page.emulateMedia({reducedMotion:'reduce'});await page.evaluate(()=>openPopup('task',null,null));await page.locator('#f-title').fill('Reduced');
 assert.equal(await page.locator('#add-subtask-btn').evaluate(el=>el.getAnimations().length),0);
 assert.deepEqual(errors,[]);assert.deepEqual(external,[]);console.log('PASS',width,language,theme);await page.context().close();
}
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exit(1)});
