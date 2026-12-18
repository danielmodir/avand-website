const {chromium}=require('C:/Users/Top/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true});let page;const errors=[];
 for(const width of [360,1280])for(const language of ['fa','en'])for(const theme of ['light','dark']){
  if(page)await page.context().close();page=await browser.newPage({viewport:{width,height:900},serviceWorkers:'block'});
 page.on('pageerror',e=>{errors.push(e.message);console.error('PAGE',e.message)});
 await page.goto(process.env.FINANCE_TEST_URL||'http://127.0.0.1:8742/demo/');await page.waitForFunction(()=>typeof state!=='undefined'&&!document.querySelector('#app-splash'),null,{timeout:90000});
  await page.setViewportSize({width,height:900});
  await page.evaluate(async({language,theme})=>{
   endQuickStart();FinanceDesk.lock(false);state.settings.language=language;state.settings.theme=theme;state.menuPanelOpen=false;state.guest=false;
   state.settings.prefs.financeDeskEnabled=true;state.calDensity='compact';state.activeDesktopIndex=deskKeys().indexOf('financeDesktop');
   const wallet={v:1,currency:'TOMAN',accounts:[{id:1,client_id:'bank',name:'Test bank',kind:'bank',balance_toman:900,archived:false}],categories:[{client_id:'test',kind:'expense'}],transactions:[{request_id:'tx-sample',id:10,kind:'expense',amount_toman:100,note:'Test expense',occurred_at:'2026-12-17T09:00:00Z',entries:[{account_id:1,amount_toman:-100}]}],pending:[],debts:[],budgets:[],savingsGoals:[],savingsMovements:[],recurrences:[],recurrenceHistory:[],installmentPlans:[{client_id:'plan',name:'Laptop',total_toman:400,count:4,first_due_date:'2027-01-31'}],installmentPayments:[{client_id:'plan',index:0}]};
   FinanceVault.open=async()=>wallet;FinanceVault.save=async()=>{};await FinanceDesk.unlock();applyAppearance();render();
  },{language,theme});
  await page.waitForTimeout(600);
  assert.equal(await page.locator('.finance-debt-capsules>[data-finance-capsule]').count(),2);
  assert.equal(await page.locator('.finance-debt-capsules .finance-installment').count(),0);
  assert.equal(await page.locator('.installment-donut .habit-summary-progress').getAttribute('stroke-dashoffset'),'75');
  assert.match(await page.locator('.installment-donut>span').innerText(),/^(25|۲۵)%$/);
  const card=await page.locator('.finance-installment').boundingBox();assert.ok(Math.abs(card.width-card.height)<3,JSON.stringify(card));
  await page.screenshot({path:`output/finance-review-${width}-${language}-${theme}.png`,fullPage:true});
  await page.locator('[data-select-type="finance-transaction"]').click();
  const actions=await page.locator('.finance-transaction-actions>.btn').evaluateAll(nodes=>nodes.map(n=>{const r=n.getBoundingClientRect();return {y:r.y, radius:getComputedStyle(n).borderRadius}}));
  assert.equal(actions.length,2);assert.ok(Math.abs(actions[0].y-actions[1].y)<2);
  await page.locator('[data-transaction-edit]').click();await page.locator('input[name=amount]').fill('150');await page.locator('input[name=note]').fill('Edited expense');
  await page.locator('[data-finance-date]').click();await page.locator('#date-picker.show').waitFor({state:'visible'});await page.evaluate(()=>closeDatePicker());
  await page.locator('#finance-entry-overlay [type=submit]').click();await page.waitForFunction(()=>!state.financeEntryOpen);
  assert.equal(await page.evaluate(()=>FinanceDesk.dashboardSnapshot().value),850);
  await page.locator('[data-select-type="finance-transaction"]').click();assert.equal(await page.locator('[data-transaction-delete]').count(),1);await page.locator('#finance-entry-overlay .popup-close').click();await page.waitForTimeout(400);
  const row=page.locator('[data-select-type="finance-transaction"]');await row.scrollIntoViewIfNeeded();const box=await row.boundingBox();
  await page.mouse.move(box.x+box.width/2,box.y+box.height/2);await page.mouse.down();await page.waitForTimeout(500);await page.mouse.up();
  assert.equal(await page.locator('#row-context-menu [data-ctx]').count(),1);
  assert.equal(await page.locator('#finance-entry-overlay').count(),0,'release does not open details');
  await page.locator('#row-context-menu button').click();assert.equal(await row.count(),0);assert.equal(await page.locator('#item-delete-snackbar').isVisible(),true);
  await page.locator('#item-delete-snackbar button').click();assert.equal(await row.count(),1);
  assert.equal(await page.evaluate(()=>FinanceDesk.dashboardSnapshot().value),850);
  await page.waitForTimeout(500);await row.focus();await page.waitForTimeout(300);await page.keyboard.press('Shift+F10');assert.equal(await page.locator('#row-context-menu').count(),1);await page.keyboard.press('Escape');
 }
 await page.waitForTimeout(850);
 const row=page.locator('[data-select-type="finance-transaction"]');await row.click({button:'right'});await page.locator('#row-context-menu button').click();
 await page.waitForFunction(()=>FinanceDesk.dashboardSnapshot().value===1000,{},{timeout:9000});assert.equal(await row.count(),0);
 assert.deepEqual(errors,[]);await browser.close();console.log('PASS full update finance: two summaries, standalone square/donut, internal date picker, editing/deletion and 8 finance-menu viewport/language/theme cases, hold-release, keyboard, undo and committed balance');
})().catch(e=>{console.error(e);process.exit(1);});
