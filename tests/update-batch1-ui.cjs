/* Isolated batch 1 verification; no user browser profile or live API. */
const {chromium}=require('C:/Users/Top/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const assert=require('node:assert/strict'),fs=require('node:fs');
(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true});
 try{
  let page;const errors=[],external=[],cases=[];
  for(const width of [360,414,1280])for(const language of ['fa','en'])for(const theme of ['light','dark']){
   console.log('Checking',width,language,theme);
   if(page)await page.close();
   page=await browser.newPage({viewport:{width,height:width===414?589:900},serviceWorkers:'block'});
   page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith('http://127.0.0.1:8742/'))external.push(r.url());});
   await page.goto('http://127.0.0.1:8742/demo/');
   await page.waitForFunction(()=>typeof state!=='undefined'&&!document.querySelector('#app-splash')&&OCCASIONS_DATA?.length);
   await page.evaluate(()=>{endQuickStart();MainDashboard.ensureDefault();});
   const key=await page.evaluate(({language,theme})=>{
    state.settings.language=language;state.settings.theme=theme;applyAppearance();state.menuPanelOpen=false;
    state.homeDate=new Date(2027,2,21);state.calCursor=new Date(2027,2,21);state.selectedDate=state.homeDate;
    state.activeDesktopIndex=deskKeys().indexOf('occasionsDesktop');state.settings.prefs.occasionStars={};state.settings.prefs.occasionReminders={};state.occasionEditorKey=null;state.calDensity='compact';render();
    goToDesktopIndex(state.activeDesktopIndex);return visibleOccasionsForDate(state.homeDate)[0].key;
   },{language,theme});
   await page.waitForTimeout(800);
   assert.equal(await page.locator('.app-banner').evaluate(e=>getComputedStyle(e).borderTopWidth),'0px');
   assert.equal(await page.locator('[data-action=toggle-cal-full]').count(),0);
   await page.locator('[data-action=occasion-open]').first().click();
   await page.locator('[data-action=occasion-toggle-star]').click();
   const grid=width<960?'#home-cal-grid':'#cal-month-grid';
   const marker=page.locator(grid+' .day-cell[data-date="2027-03-21"] .calendar-occasion-star');
   if(!await marker.isVisible()){await page.screenshot({path:'tmp/update-batch1-marker-debug.png'});console.log(await marker.evaluate(e=>({html:e.outerHTML,rect:e.getBoundingClientRect().toJSON(),css:getComputedStyle(e).cssText,parent:e.parentElement.outerHTML})));}
   assert.equal(await marker.isVisible(),true);
   assert.ok((await page.locator(grid+' .day-cell[data-date="2027-03-21"] .calendar-occasion-star').boundingBox()).width>=8);
   await page.locator('[data-action=occasion-toggle-reminder]').click();
   const modal=page.locator('#occasion-reminder-modal');await modal.waitFor({state:'visible'});
   await modal.locator('.occasion-reminder-form .tj-time').click();
   await page.locator('.tj-time-col[data-kind=h] [data-v="14"]').nth(1).click();
   await page.locator('.tj-time-col[data-kind=m] [data-v="25"]').nth(1).click();
   await page.locator('.tj-time-done').click();
   await modal.locator('.occasion-reminder-form .occ-days').fill('2');
   assert.equal(await modal.locator('select,.occasion-reminder-editor').count(),0);
   await modal.locator('[data-action=occasion-reminder-delivery][data-val=alarm]').click();
   await page.screenshot({path:`tmp/feedback-reminder-${width}-${language}-${theme}.png`});
   await modal.locator('[data-action=occasion-reminder-save-single]').click();
   const saved=await page.evaluate(key=>state.settings.prefs.occasionReminders[key][0],key);
   assert.equal(saved.time,'14:25');assert.equal(saved.daysBefore,2);assert.equal(saved.delivery,'alarm');
   const slot=await page.evaluate(()=>occasionReminderSlots(addDays(state.homeDate,-2))[0]);
   assert.equal(slot.delivery,'alarm');assert.doesNotMatch(slot.body,/14:25|۱۴:۲۵/);
   assert.equal(await modal.count(),0);
   assert.match(await page.locator('[data-action=occasion-toggle-reminder]').textContent(),language==='fa'?/۱۴:۲۵/:/14:25/);
   await page.locator('[data-action=occasion-toggle-reminder]').click();
   assert.equal(await modal.locator('.occ-time').first().inputValue(),'14:25');
   await modal.locator('[data-action=occasion-reminder-delivery][data-val=notification]').click();
   await modal.locator('[data-action=occasion-reminder-save-single]').click();
   assert.equal(await page.evaluate(key=>state.settings.prefs.occasionReminders[key][0].delivery,key),'notification');
   assert.equal(await page.evaluate(key=>state.settings.prefs.occasionReminders[key].length,key),1);
   if(width<960){
    const sizes=await page.evaluate(async()=>{
     setCalDensity('compact');await new Promise(r=>setTimeout(r,750));
     const clip=document.getElementById('home-cal-grid-clip'),label=document.getElementById('home-cal-month-label'),before=clip.getBoundingClientRect().height,titleBefore=label.getBoundingClientRect().width;
     setCalDensity('mid');await new Promise(r=>setTimeout(r,160));const during=clip.getBoundingClientRect().height,titleDuring=label.getBoundingClientRect().width;
     await new Promise(r=>setTimeout(r,700));return{before,during,after:clip.getBoundingClientRect().height,titleBefore,titleDuring,titleAfter:label.getBoundingClientRect().width};
    });assert.ok(sizes.before<sizes.during&&sizes.during<sizes.after,JSON.stringify(sizes));assert.ok(sizes.titleBefore<sizes.titleDuring&&sizes.titleDuring<sizes.titleAfter,JSON.stringify(sizes));
   }
   const nav=await page.evaluate(async()=>{const wrap=document.getElementById('desktop-wrap'),from=wrap.scrollLeft;goToDesktopIndex(0);await new Promise(r=>setTimeout(r,300));return{from,during:wrap.scrollLeft,calendarHidden:document.getElementById('device').classList.contains('profile-desk-active')};});
   assert.ok(nav.during>0&&nav.during<nav.from,JSON.stringify(nav));assert.equal(nav.calendarHidden,false);
   await page.waitForTimeout(500);
   assert.ok(await page.evaluate(()=>Math.abs(document.getElementById('desktop-wrap').scrollLeft)<1));
   await page.evaluate(()=>goToDesktopIndex(deskKeys().indexOf('occasionsDesktop')));await page.waitForTimeout(800);
   assert.ok(await page.evaluate(()=>Math.abs(document.getElementById('desktop-wrap').scrollLeft-state.activeDesktopIndex*document.getElementById('desktop-wrap').clientWidth)<2));
   const logout=await page.evaluate(()=>({profile:eval('('+renderProfilePage.toString().replaceAll('REAL_LOGIN_DISABLED','false')+')')().includes('logout-hold-btn'),settings:eval('('+renderSettingsList.toString().replaceAll('REAL_LOGIN_DISABLED','false')+')')().includes('logout-hold-btn')}));
   assert.deepEqual(logout,{profile:false,settings:true});
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);
   await page.screenshot({path:`tmp/update-batch1-${width}-${language}-${theme}.png`});cases.push({width,language,theme});
  }
  assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
  await page.emulateMedia({reducedMotion:'reduce'});
  const reduced=await page.evaluate(()=>{setCalDensity('compact');setCalDensity('mid');goToDesktopIndex(0);return {scroll:document.getElementById('desktop-wrap').scrollLeft,titleAnimations:document.getElementById('home-cal-month-label')?.getAnimations().length||0};});
  assert.equal(reduced.scroll,0);assert.equal(reduced.titleAnimations,0);
  fs.writeFileSync('tmp/update-batch1-ui.json',JSON.stringify({cases,errors,external},null,2));
  console.log('PASS feedback: twelve display cases, bookmark marker, single reminder and delivery buttons, clock only on button, animated calendar title, slower pager, no external requests');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exit(1);});
