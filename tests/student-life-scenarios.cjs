/* Scenario audit: isolated fictional accounts; no real messages, money or API calls. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const {chromium} = require(process.env.APPDATA+'/npm/node_modules/@playwright/cli/node_modules/playwright');
const base = process.env.SCENARIO_TEST_URL || 'http://127.0.0.1:8742/demo/';
const report = {assumptions:{currency:'toman',monthlyIncome:10000000,sodaOnly:'Sara',dessertOnly:'Nika'},scenarios:[],errors:[],external:[]};
const people = ['Student','Amir','Sara','Nika'];
function referencePlan(expenses){
  const balances=Object.fromEntries(people.map(p=>[p,0]));
  for(const e of expenses){balances[e.payer]+=e.amount;assert.equal(e.amount%e.consumers.length,0);for(const p of e.consumers)balances[p]-=e.amount/e.consumers.length;}
  assert.equal(Object.values(balances).reduce((a,b)=>a+b,0),0);
  const creditors=Object.entries(balances).filter(([,n])=>n>0).map(([person,amount])=>({person,amount})).sort((a,b)=>b.amount-a.amount);
  const debtors=Object.entries(balances).filter(([,n])=>n<0).map(([person,n])=>({person,amount:-n})).sort((a,b)=>b.amount-a.amount);
  const transfers=[];let i=0,j=0;
  while(i<debtors.length&&j<creditors.length){const amount=Math.min(debtors[i].amount,creditors[j].amount);transfers.push({from:debtors[i].person,to:creditors[j].person,amount});debtors[i].amount-=amount;creditors[j].amount-=amount;if(!debtors[i].amount)i++;if(!creditors[j].amount)j++;}
  return {balances,transfers,lowerBound:Math.max(debtors.length,creditors.length)};
}
(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true});
 try{
  const context=await browser.newContext({viewport:{width:556,height:800},permissions:['notifications']});
  const page=await context.newPage();
  page.on('pageerror',e=>report.errors.push(e.message));
  page.on('request',r=>{if(/^https?:/.test(r.url())&&new URL(r.url()).origin!==new URL(base).origin)report.external.push(r.url())});
  await page.goto(base);await page.waitForFunction(()=>typeof MainDashboard!=='undefined'&&!document.querySelector('#app-splash'),null,{timeout:60000});
  assert.equal(await page.evaluate(()=>Cloud.isConfigured()),false,'Never send this audit to real accounts');report.assetVersion=await page.evaluate(()=>ASSET_VERSION);report.scope='Isolated offline browser identities plus a separate Django test with two authenticated API clients; no physical phone or deployed API.';
  const ids={Student:'TJ-QASTUD01',Amir:'TJ-QAAMIR01',Sara:'TJ-QASARA01',Nika:'TJ-QANIKA01'};
  await page.evaluate(async ids=>{
   resetProfileSetup(); setupDismissed.add(tourOwner()); resetTours(); Object.keys(TOUR_TOPICS).forEach(id=>shownTours.add(tourOwner()+':'+id));state.guest=false;state.settings.language='fa';state.settings.notifications=false;state.tasks=[];state.habits=[];state.events=[];
   window.qaPeople=Object.entries(ids).map(([name,id])=>({id,name,username:name.toLowerCase()+'.qa',userId:id,status:'accepted'}));
   state.profile={...state.profile,userId:ids.Student,name:'Student QA',username:'student.qa'};state.connections=qaPeople.filter(p=>p.id!==ids.Student);
   state.groups=[{id:'qa-class',name:'کلاس و پروژهٔ آزمایشی',color:'var(--primary)',owner:true,admin:true,members:qaPeople.map(p=>({...p,me:p.id===ids.Student,admin:p.id===ids.Student}))}];
   state.menuPanelOpen=false;state.homeDate=addDays(today,1);FinanceDesk.lock(false);await FinanceDesk.unlock();render();
  },ids);
  await page.waitForFunction(()=>FinanceDesk.dashboardSnapshot({}).status!=='restricted');
  await page.evaluate(()=>FinanceDesk.openAccountDialog());await page.locator('#finance-account-name').fill('حساب دانشجویی آزمایشی');await page.locator('#finance-account-kind').selectOption('bank');await page.locator('#finance-opening').fill('0');await page.locator('#finance-account-form [type=submit]').click();await page.waitForFunction(()=>!state.financeAccountOpen);
  await page.evaluate(()=>FinanceDesk.chooseEntry('income'));await page.locator('#finance-entry-amount').fill('10000000');await page.locator('#finance-entry-note').fill('ماهیانهٔ آزمایشی');await page.locator('#finance-entry-form [type=submit]').click();await page.waitForFunction(()=>!state.financeEntryOpen);
  assert.equal(await page.evaluate(()=>FinanceDesk.dashboardSnapshot({}).value),10000000);
  await page.evaluate(()=>openPopup('task'));await page.locator('#f-title').fill('تحویل تکلیف شخصی آزمایشی');await page.locator('[data-sub=notification]').click();assert.equal(await page.locator('#notif-type-select').inputValue(),'time');assert.equal(await page.locator('#f-notif-time').inputValue(),'09:00');await page.locator('#notif-confirm').click();await page.locator('#popup-submit').click();await page.waitForFunction(()=>state.tasks.some(t=>t.title==='تحویل تکلیف شخصی آزمایشی'));
  const personal=await page.evaluate(()=>{const t=state.tasks.find(t=>t.title==='تحویل تکلیف شخصی آزمایشی');return{id:t.id,date:t.date,notification:t.notification,schedule:pushScheduleItems().filter(r=>r.id===t.id).map(r=>({at:r.at,title:r.title}))}});
  assert.equal(personal.notification.time,'09:00');assert.ok(personal.schedule.length>0);
  await page.evaluate(()=>{saveLocalData();});await page.reload();await page.waitForFunction(()=>typeof FinanceDesk!=='undefined'&&!document.querySelector('#app-splash'));await page.waitForFunction(()=>state.tasks.some(t=>t.title==='تحویل تکلیف شخصی آزمایشی'));
  assert.equal(await page.evaluate(()=>state.tasks.find(t=>t.title==='تحویل تکلیف شخصی آزمایشی').notification.time),'09:00');
  report.scenarios.push({id:1,status:'partial',income:10000000,personalTaskAndReminderPersist:true,scheduledAt:personal.schedule[0].at,phoneDelivery:'not physically tested',classPerMember:'verified separately in Django API test',crossDeviceDemoSync:false});
  await page.evaluate(()=>{state.menuPanelOpen=false;state.homeDate=addDays(today,1);openGroupView('qa-class')});await page.locator('[data-gv-kind=task]').click();await page.locator('#f-title').fill('تکلیف کلاسی مستقل آزمایشی');
  const modeVisible=await page.locator('#f-done-mode').count();await page.locator('[data-sub=notification]').click();assert.equal(await page.locator('#notif-type-select').inputValue(),'time');assert.equal(await page.locator('#f-notif-time').inputValue(),'09:00');await page.locator('#notif-confirm').click();await page.locator('#popup-submit').click();await page.waitForFunction(()=>state.tasks.some(t=>t.title==='تکلیف کلاسی مستقل آزمایشی'));
  const classTask=await page.evaluate(()=>{const t=state.tasks.find(t=>t.title==='تکلیف کلاسی مستقل آزمایشی');return{groupId:t.groupId,doneMode:t.doneMode,reminderScheduled:pushScheduleItems().some(r=>r.id===t.id)}});assert.equal(classTask.groupId,'qa-class');assert.equal(classTask.doneMode,'each');assert.equal(classTask.reminderScheduled,true);
  report.scenarios[0].classTaskSaved=classTask;
  report.scenarios.push({id:2,status:modeVisible?'needs further UI verification':'gap',demoDoneModeSelectorVisible:!!modeVisible,backendSharedCompletion:'verified separately in Django API test',reason:'Offline group form hides the each/shared selector because groupsAvailable requires an online API session'});
  await page.waitForFunction(()=>FinanceDesk.dashboardSnapshot({}).status!=='restricted');
  await page.evaluate(()=>{closeGroupView();state.menuPanelOpen=false;state.settings.prefs.financeDeskEnabled=false;render()});
  async function switchTo(name){await page.evaluate(({name,ids})=>{closeGroupView();closePopup();FinanceDesk.lock(false);state.profile={...state.profile,userId:ids[name],name:name+' QA',username:name.toLowerCase()+'.qa'};const people=Object.entries(ids).map(([name,id])=>({id,name,username:name.toLowerCase()+'.qa',userId:id,status:'accepted'}));state.connections=people.filter(p=>p.id!==ids[name]);state.groups=state.groups.map(g=>({...g,owner:name==='Student',admin:name==='Student',members:people.map(p=>({...p,me:p.id===ids[name],admin:p.id===ids.Student}))}));state.menuPanelOpen=false;render();}, {name,ids});}
  async function approve(bill){for(const share of bill.shares.filter(s=>s.status==='pending')){const name=people.find(n=>ids[n]===share.recipientId);await switchTo(name);await page.evaluate(gid=>openGroupView(gid),bill.groupId);await page.locator('[data-split-decision=accept][data-share="'+share.id+'"]').click();await page.waitForFunction(({gid,id})=>GroupSplits.list(gid).some(b=>b.shares.some(s=>s.id===id&&s.status==='accepted')),{gid:bill.groupId,id:share.id});}await switchTo('Student');}
  async function groupBill(name,title,amount,consumers,clientId){await switchTo(name);const bill=await page.evaluate(async body=>GroupSplits.create('qa-class',body),{title,amount,members:consumers.map(n=>ids[n]),clientId});await approve(bill);return bill;}
  await switchTo('Student');await page.evaluate(()=>openGroupView('qa-class'));await page.locator('[data-gv=splits]').click();await page.locator('#group-split-form [name=title]').fill('شام آزمایشی');await page.locator('#group-split-form [name=amount]').fill('900000');await page.locator('#group-split-form [name=member][value="'+ids.Sara+'"]').uncheck();
  const payerForced=await page.locator('#group-split-form [name=member][value="'+ids.Student+'"]').isDisabled();await page.locator('#group-split-form [type=submit]').click();await page.waitForFunction(()=>GroupSplits.list('qa-class').some(b=>b.title==='شام آزمایشی'));
  const dinner=await page.evaluate(()=>GroupSplits.list('qa-class').find(b=>b.title==='شام آزمایشی'));assert.equal(dinner.shares.some(s=>s.recipientId===ids.Sara),false);assert.ok(dinner.shares.every(s=>s.amount===300000));await approve(dinner);
  await page.evaluate(()=>FinanceDesk.unlock());await page.waitForFunction(()=>FinanceDesk.dashboardSnapshot({}).status!=='restricted');const balanceAfterBill=await page.evaluate(()=>FinanceDesk.dashboardSnapshot({}).value);assert.equal(balanceAfterBill,10000000);
  const sodaAttempt=await page.evaluate(async id=>{try{await GroupSplits.create('qa-class',{clientId:'qa-soda-only',title:'نوشابهٔ سارا',amount:60000,members:[id]});return'accepted'}catch(e){return e.message}},ids.Sara);
  assert.notEqual(sodaAttempt,'accepted');report.scenarios.push({id:3,status:'partial',sodaOnlyFriendExcludedFromDinner:true,dinnerShares:dinner.shares.map(s=>({person:people.find(n=>ids[n]===s.recipientId),amount:s.amount})),payerIsForcedConsumer:payerForced,sodaOnlyBill:sodaAttempt,walletAfter900000Bill:balanceAfterBill,expenseMustBeRecordedSeparately:true});
  await page.evaluate(()=>FinanceDesk.chooseEntry('expense'));await page.locator('#finance-entry-amount').fill('1050000');await page.locator('#finance-entry-note').fill('رستوران: شام، نوشابه و دسر — ثبت جداگانهٔ آزمایشی');await page.locator('#finance-entry-form [type=submit]').click();await page.waitForFunction(()=>!state.financeEntryOpen);assert.equal(await page.evaluate(()=>FinanceDesk.dashboardSnapshot({}).value),8950000);report.scenarios.at(-1).walletAfterSeparateRestaurantExpense=8950000;
  const dessertAttempt=await page.evaluate(async id=>{try{await GroupSplits.create('qa-class',{clientId:'qa-dessert-only',title:'دسر نیکا',amount:90000,members:[id]});return'accepted'}catch(e){return e.message}},ids.Nika);
  assert.notEqual(dessertAttempt,'accepted');report.scenarios.push({id:4,status:'gap',onlyConsumer:'Nika',amount:90000,groupResult:dessertAttempt,incorrectWorkaroundShareIfPayerIncluded:45000,expectedOwedByOnlyConsumer:90000});
  // Exercise supported bilateral obligations, explicitly recorded as a workaround,
  // without claiming that the group UI supports a single consumer.
  for(const [name,title,amount]of[['Sara','نوشابهٔ سارا',60000],['Nika','دسر نیکا',90000]]){
   await switchTo('Student');const row=await page.evaluate(body=>FriendActivity.create(body),{clientId:'qa-one-'+name,friendId:ids[name],kind:'debt',title,amount});await switchTo(name);await page.evaluate(body=>FriendActivity.update(body.id,{decision:'accept'}),row);await switchTo('Student');
  }
  await groupBill('Amir','بستنی با پرداخت امیر',360000,people,'qa-icecream');await page.evaluate(()=>FinanceDesk.unlock());await page.waitForFunction(()=>FinanceDesk.dashboardSnapshot({}).status!=='restricted');
  const peer=await page.evaluate(id=>FinanceDesk.friendSnapshot(state.connections.find(p=>p.id===id)),ids.Amir);assert.equal(peer.receivable,300000);assert.equal(peer.debt,90000);assert.equal(peer.net,210000);
  await page.evaluate(id=>{friendThread={friendId:id,kind:null,title:'',date:dateKey(today),amount:'',busy:false};state.menuPanelOpen=true;state.menuSubView='friend-thread';render()},ids.Amir);
  assert.equal(await page.locator('.friend-net-balance').count(),1);assert.equal(await page.locator('.friend-net-balance .finance-debt-label').textContent(),'طلبکار');
  const netActionAvailable=(await page.locator('.friend-net-balance [data-action*=settle],.friend-net-balance [data-action*=pay]').count())>0;assert.equal(netActionAvailable,false);
  const mealReference=referencePlan([{payer:'Student',amount:900000,consumers:['Student','Amir','Nika']},{payer:'Student',amount:60000,consumers:['Sara']},{payer:'Student',amount:90000,consumers:['Nika']},{payer:'Amir',amount:360000,consumers:people}]);
  assert.deepEqual(mealReference.balances,{Student:660000,Amir:-30000,Sara:-150000,Nika:-480000});
  report.scenarios.push({id:5,status:'partial',studentVsAmir:{receivable:peer.receivable,debt:peer.debt,net:peer.net,payableBy:'Amir'},singleNetCapsule:true,netPaymentReconciliationAction:netActionAvailable,singleConsumerCostsRequiredSeparateFriendRequests:true,fullMealReference:mealReference});
  // Independent clean group for the many-payer case; prior meal costs stay out.
  await switchTo('Student');await page.evaluate(()=>{state.groups.push({...state.groups[0],id:'qa-multi',name:'چند پرداخت‌کنندهٔ آزمایشی'})});
  const costs=[['Student',1200000],['Amir',800000],['Sara',400000]];
  for(const [name,amount]of costs){await switchTo(name);const bill=await page.evaluate(body=>GroupSplits.create('qa-multi',body),{clientId:'qa-multi-'+name,title:'پرداخت '+name,amount,members:people.map(n=>ids[n])});await approve(bill);}
  const actual={};for(const name of people){await switchTo(name);actual[name]=await page.evaluate(()=>GroupSplits.localFinanceRows().filter(r=>r.subject.startsWith('پرداخت ')).reduce((n,r)=>n+(r.kind==='receivable'?1:-1)*r.remaining_toman,0));}
  const expected=referencePlan(costs.map(([payer,amount])=>({payer,amount,consumers:people})));assert.deepEqual(actual,expected.balances);assert.equal(expected.transfers.length,2);assert.equal(expected.lowerBound,2);
  await switchTo('Student');await page.evaluate(()=>openGroupView('qa-multi'));const actions=await page.locator('.group-view button').evaluateAll(bs=>bs.map(b=>({label:b.textContent.trim(),action:b.dataset.gv||b.dataset.gvKind||b.dataset.splitDecision})));assert.equal(actions.some(b=>/settle|simplif|تسویه/.test(b.action||b.label)),false);
  report.scenarios.push({id:6,status:'gap',grossObligationsAccumulateCorrectly:true,actualBalances:actual,expectedPlan:expected,groupSettlementPlanAvailable:false,visibleActions:actions});
  assert.deepEqual(report.errors,[]);assert.deepEqual(report.external,[]);
  fs.mkdirSync('docs/qa',{recursive:true});fs.writeFileSync('docs/qa/student-life-scenarios-2026-12-14.json',JSON.stringify(report,null,2)+'\n');
  console.log(JSON.stringify(report,null,2));
 }finally{await browser.close()}
})().catch(error=>{console.error(error);process.exit(1)});
