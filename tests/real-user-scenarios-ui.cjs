/* Real photo decode/error, Unicode rendering and app wall-clock behavior. */
const assert=require('node:assert/strict');const{chromium}=require(process.env.APPDATA+'/npm/node_modules/@playwright/cli/node_modules/playwright');
(async()=>{
const browser=await chromium.launch({channel:'chrome',headless:true}),url=process.env.REAL_SCENARIO_URL||'http://127.0.0.1:8742/demo/';const reports=[],errors=[];
for(const zone of ['Asia/Tehran','America/Los_Angeles','Europe/Berlin','Pacific/Kiritimati']){
 const context=await browser.newContext({timezoneId:zone,viewport:{width:360,height:800}}),page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));await page.goto(url);await page.waitForFunction(()=>typeof imageToWebp==='function'&&typeof atTimeOn==='function'&&!document.querySelector('#app-splash'));await page.waitForTimeout(300);
 const dates=await page.evaluate(()=>['2026-03-08','2026-03-29','2026-11-01','2026-12-14'].map(key=>{const day=parseDateKey(key),at=new Date(atTimeOn(day,'09:30'));return{key,parsed:dateKey(day),next:dateKey(addDays(day,1)),reminderDate:dateKey(at),hour:at.getHours(),minute:at.getMinutes()}}));
 for(const row of dates){assert.equal(row.parsed,row.key);assert.equal(row.reminderDate,row.key);assert.equal(row.hour,9);assert.equal(row.minute,30)}reports.push({zone,dates});
 if(zone==='Asia/Tehran'){
  const image=await page.evaluate(async()=>{
   const canvas=document.createElement('canvas');canvas.width=48;canvas.height=24;canvas.getContext('2d').fillRect(0,0,48,24);
   const blob=await new Promise(r=>canvas.toBlob(r,'image/jpeg'));const convert=file=>new Promise(resolve=>imageToWebp(file,32,(value,error)=>resolve({value,error})));
   return{valid:await convert(new File([blob],'iphone-compatible.jpg',{type:'image/jpeg'})),heic:await convert(new File(['not a decodable photo'],'iphone.HEIC',{type:'image/heic'})),heif:await convert(new File(['not a decodable photo'],'iphone.heif',{type:'image/heif'})),corrupt:await convert(new File(['bad'],'broken.jpg',{type:'image/jpeg'}))};
  });assert.match(image.valid.value,/^data:image\/(webp|png|jpeg);/);assert.equal(image.heic.value,null);assert.equal(image.heic.error,'photoHeicUnsupported');assert.equal(image.heif.value,null);assert.equal(image.heif.error,'photoHeicUnsupported');assert.equal(image.corrupt.value,null);assert.equal(image.corrupt.error,'photoReadFailed');
  await page.evaluate(()=>{resetProfileSetup(); setupDismissed.add(tourOwner()); resetTours(); Object.keys(TOUR_TOPICS).forEach(id=>shownTours.add(tourOwner()+':'+id));state.profile.name="O’Connor O'Brien ژیلا 李 <svg onload=window.qaInjected=true>";state.profile.firstName=state.profile.name;state.profile.lastName='';state.menuPanelOpen=true;state.menuSubView='profile';render()});
  assert.ok((await page.locator('.profile-header-new').textContent()).includes("O'Brien ژیلا 李"));assert.equal(await page.evaluate(()=>window.qaInjected),undefined);
  await page.evaluate(()=>{state.guest=false;Cloud.isConfigured=()=>true;state.menuSubView='profile-edit';render()});
  assert.equal(await page.locator('#account-delete').isVisible(),true);
  await page.evaluate(()=>{window.savedPhotoBefore=state.profile.photo;window.imageToWebp=(file,side,done)=>{window.pendingPhoto=done}});
  await page.locator('#profile-photo-input').setInputFiles({name:'portrait.jpg',mimeType:'image/jpeg',buffer:Buffer.from('fixture')});
  await page.evaluate(()=>{state.profile.userId='next-photo-owner';pendingPhoto('data:image/webp;base64,OLDACCOUNT')});
  assert.equal(await page.evaluate(()=>state.profile.photo),await page.evaluate(()=>savedPhotoBefore));

 }
 await context.close();
}
assert.deepEqual(errors,[]);await browser.close();require('fs').writeFileSync('docs/qa/real-user-timezones-2026-12-14.json',JSON.stringify(reports,null,2)+'\n');console.log(JSON.stringify({passed:true,checks:['four actual browser time zones','date-only round trips and DST dates','09:30 wall-clock reminders','decodable JPEG conversion','HEIC/corrupt errors without broken originals','Unicode/apostrophe/XSS-safe profile text','account deletion control exists','stale image cannot attach to next account'],errors}));
})().catch(error=>{console.error(error);process.exit(1)});
