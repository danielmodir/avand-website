const {chromium}=require('C:/Users/Top/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const assert=require('node:assert/strict');
(async()=>{const browser=await chromium.launch({channel:'chrome',headless:true});try{
 const page=await browser.newPage(),errors=[],external=[];page.on('pageerror',e=>{errors.push(e.message);console.error(e.message)});page.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith('http://127.0.0.1:8742/'))external.push(r.url())});
 await page.goto('http://127.0.0.1:8742/demo/');await page.waitForFunction(()=>typeof state!=='undefined'&&!document.querySelector('#app-splash'),null,{timeout:90000});await page.evaluate(()=>{endQuickStart();MainDashboard.ensureDefault();});
 for(const width of [360,1280])for(const language of ['fa','en'])for(const theme of ['light','dark']){
  console.log('Forms',width,language,theme);await page.setViewportSize({width,height:900});await page.evaluate(({language,theme})=>{state.settings.language=language;state.settings.theme=theme;applyAppearance();state.menuPanelOpen=false;render();},{language,theme});
  for(const type of ['task','habit','event']){
   await page.evaluate(type=>openPopup(type,null,null),type);await page.waitForTimeout(450);
   if(type!=='event')assert.equal(await page.locator('#add-subtask-btn').isVisible(),false);
   await page.locator('#f-title').fill(`Full update ${type} ${width} ${language} ${theme}`);
   if(type!=='event'){
    await page.locator('#add-subtask-btn').click();assert.equal(await page.locator('#add-subtask-btn').isVisible(),false);
    await page.locator('[data-subidx="0"]').fill('Child one');assert.equal(await page.locator('#add-subtask-btn').isVisible(),true);
   }
   await page.locator('[data-sticker-picker]').click();await page.locator('.sticker-popover [data-item-sticker=book]').click();assert.equal(await page.evaluate(()=>formDraft.sticker),'book');
   await page.locator('#f-photo-input').setInputFiles({name:'sample.pdf',mimeType:'application/pdf',buffer:Buffer.from('%PDF-1.4\n%%EOF')});
   await page.waitForFunction(()=>formPhotos.length===1);assert.equal(await page.locator('.attachment-file').getAttribute('download'),'sample.pdf');
   const title=await page.locator('#f-title').inputValue();await page.evaluate(()=>submitPopup());await page.waitForFunction(()=>!state.popupOpen);
   const saved=await page.evaluate(({type,title})=>state[type+'s'].find(r=>r.title===title),{type,title});assert.ok(saved.photos[0].includes(';name=sample.pdf;base64,'));assert.equal(saved.sticker,'book');
   await page.evaluate(({type,id})=>openPopup(type,null,findItem(type,id)),{type,id:saved.id});await page.waitForTimeout(450);assert.equal(await page.locator('.attachment-file').getAttribute('download'),'sample.pdf');await page.evaluate(()=>closePopup());
  }
  await page.screenshot({path:`tmp/full-update-forms-${width}-${language}-${theme}.png`});
 }
 assert.deepEqual(errors,[]);assert.deepEqual(external,[]);console.log('PASS forms: 8 layouts, 24 actual save/reopen flows, child gating, anchored stickers and PDF persistence');
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exit(1)});
