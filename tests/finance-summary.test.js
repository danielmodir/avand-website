const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync(require.resolve('../frontend/demo/js/core/finance.js'), 'utf8');

test('rial presentation preserves the exact integer at the largest supported balances',()=>{
  const c=vm.createContext({});vm.runInContext(source.slice(0,source.indexOf('const FinanceDesk')),c);
  assert.equal(c.financeDisplayNumber(8999999999999999,true),'89,999,999,999,999,990');
  assert.equal(c.financeDisplayNumber(-12345,true),'-123,450');
  assert.equal(c.financeDisplayNumber(0,true),'0');
  assert.equal(c.financeDisplayNumber(12345,false),'12,345');
});

async function fixture(storage = new Map()) {
  const wallet = { accounts: [
    {client_id:'bank', name:'Bank', kind:'bank', balance_toman:1000},
    {client_id:'savings', name:'Savings', kind:'savings', balance_toman:500},
  ], categories:[{client_id:'food'}], pending:[], transactions:[], debts:[] };
  const saves = {fail:false, last:null};
  let sequence = 0;
  const context = vm.createContext({
    state:{profile:{userId:'owner'},settings:{prefs:{}}}, lang:()=> 'en',dateKey:d=>d.toISOString().slice(0,10),
    window:{addEventListener(){}},
    document:{addEventListener(){}, querySelector(){return null;}},
    localStorage:{getItem:key=>storage.get(key)||null, setItem:(key,value)=>storage.set(key,value)},
    FinanceVault:{open:async()=>wallet, save:async value=>{if(saves.fail) throw Error('storage'); saves.last=JSON.parse(JSON.stringify(value));}, lock(){}},
    Cloud:{isConfigured:()=>false, hasSession:()=>false, uuid:()=>String(++sequence)},
    syncAndroidSchedule(){}, syncPushSchedule(){},
    isItemPendingDeletion:()=>false,render(){}, t:key=>key, dig:String, escapeHtml:String, escapeAttr:String,
    ICONS:{eye:'<svg>eye</svg>',eyeOff:'<svg>eyeOff</svg>'},
  });
  const util=fs.readFileSync(require.resolve('../frontend/demo/js/core/util.js'),'utf8');
  vm.runInContext(util.slice(util.indexOf('const DEFAULT_PREFS'),util.indexOf('function setPref')),context);
  vm.runInContext(fs.readFileSync(require.resolve('../frontend/demo/js/core/desk-settings.js'),'utf8'),context);
  vm.runInContext(source.replace('createInstallmentPlan:body=>', 'payInstallment:body=>changeInstallment("installmentPay",body),createInstallmentPlan:body=>') + '\nthis.desk = FinanceDesk;', context);
  vm.runInContext(fs.readFileSync('frontend/demo/js/core/finance-installments.js','utf8'),context);
  await context.desk.unlock();
  return {desk:context.desk,wallet,storage,saves,context};
}

test('deleting a transfer restores both accounts and retries without another balance change',async()=>{
 const {desk,wallet}=await fixture();
 await desk.post('transfer','200','bank','savings','Move');
 const id=wallet.transactions[0].request_id;
 assert.equal(wallet.accounts[0].balance_toman,800);assert.equal(wallet.accounts[1].balance_toman,700);
 assert.equal(await desk.removeTransaction(id),true);
 assert.equal(wallet.accounts[0].balance_toman,1000);assert.equal(wallet.accounts[1].balance_toman,500);
 assert.equal(desk.searchEntries().filter(r=>r.kind==='transaction').length,0);
 assert.equal(await desk.removeTransaction(id),false);assert.equal(wallet.accounts[0].balance_toman,1000);
});

test('deletion rolls back on vault failure and refuses removing spent income or another owner',async()=>{
 const {desk,wallet,saves,context}=await fixture();
 await desk.post('expense','50','bank',null,'Lunch');const id=wallet.transactions[0].request_id;
 saves.fail=true;assert.equal(await desk.removeTransaction(id),false);
 assert.ok(desk.searchEntries().some(r=>r.id===id));assert.equal(desk.dashboardSnapshot().value,950);
 saves.fail=false;context.state.profile.userId='stranger';assert.equal(await desk.removeTransaction(id),false);
});

test('removing a payment restores its debt and installment and recurrence projections',async()=>{
 const {desk,wallet}=await fixture();
 wallet.transactions=[{request_id:'payment',kind:'expense',amount_toman:100,occurred_at:'2026-12-16T08:00:00Z',source_id:'installment:plan:0',entries:[{account_client_id:'bank',amount_toman:-100}]}];
 wallet.debts=[{client_id:'debt',kind:'debt',remaining_toman:0,settlements:[{request_id:'payment',amount_toman:100}]}];
 wallet.installmentPayments=[{client_id:'plan',index:0}];wallet.recurrenceHistory=[{transaction_request_id:'payment'}];
 assert.equal(await desk.removeTransaction('payment'),true);
 assert.equal(wallet.accounts[0].balance_toman,1100);assert.equal(wallet.debts[0].remaining_toman,100);
 assert.equal(wallet.debts[0].settlements.length,0);assert.equal(wallet.installmentPayments.length,0);assert.equal(wallet.recurrenceHistory.length,0);
});

test('spent income cannot be deleted into a negative account',async()=>{
 const {desk,wallet}=await fixture();
 wallet.transactions=[{request_id:'income',entries:[{account_client_id:'bank',amount_toman:1100}],occurred_at:'2026-12-16T08:00:00Z'}];
 assert.equal(await desk.removeTransaction('income'),false);
 assert.equal(wallet.accounts[0].balance_toman,1000);assert.equal(wallet.transactions.length,1);
});

test('offline deletion persists after its original creation in the private retry queue',async()=>{
 const {desk,wallet,saves,context}=await fixture();
 context.Cloud.isConfigured=()=>true;
 await desk.post('expense','50','bank',null,'Queued');
 const id=wallet.transactions[0].request_id;
 assert.equal(await desk.removeTransaction(id),true);
 assert.equal(wallet.accounts[0].balance_toman,1000);
 assert.deepEqual(Array.from(wallet.pending,op=>op.type),['transaction','transactionDelete']);
 assert.equal(saves.last.pending[1].body.request_id,id);
 assert.equal(saves.last.transactions.length,0);
});

test('friend summary isolates stable peer IDs, approved remaining amounts and privacy',async()=>{
 const {desk,wallet,context}=await fixture();
 context.state.connections=[{id:'peer-a',userId:'TJ-PEERA000',status:'accepted'},{id:'peer-b',status:'accepted'}];
 wallet.debts=[
  {client_id:'a',friend_id:'peer-a',kind:'receivable',remaining_toman:200,subject:'Lunch'},
  {client_id:'b',friend_id:'TJ-PEERA000',kind:'debt',remaining_toman:50,subject:'Trip'},
  {client_id:'c',friend_id:'peer-b',kind:'debt',remaining_toman:900,person:'Same display name'},
  {client_id:'d',friend_id:'peer-a',kind:'debt',remaining_toman:700,status:'pending'},
  {client_id:'e',friend_id:'peer-a',kind:'debt',remaining_toman:0},
 ];
 const result=desk.friendSnapshot(context.state.connections[0]);
 assert.equal(result.receivable,200);assert.equal(result.debt,50);assert.equal(result.net,150);assert.equal(result.rows.length,2);
 wallet.debts[0].remaining_toman=20;assert.equal(desk.friendSnapshot(context.state.connections[0]).net,-30);
 wallet.debts[0].remaining_toman=50;assert.equal(desk.friendSnapshot(context.state.connections[0]).net,0);
 wallet.debts[0].remaining_toman=200;
 desk.toggleAmounts();const hidden=desk.friendSnapshot(context.state.connections[0]);
 assert.equal(hidden.masked,true);assert.equal(hidden.rows.length,0);assert.equal('debt' in hidden,false);assert.equal('net' in hidden,false);
 context.state.profile.userId='different';assert.equal(desk.friendSnapshot(context.state.connections[0]).status,'restricted');
});

test('main wallet excludes savings and shows the combined total separately', async () => {
  const {desk,wallet} = await fixture();
  const before = JSON.stringify(wallet);
  const html = desk.renderDesk();
  assert.match(html, /<strong[^>]*>1,000 financeToman<\/strong>/);
  assert.match(html, /finance-total-with-savings[^>]*>[^<]*1,500 financeToman/);
  desk.selectAccount('savings');
  assert.match(desk.renderDesk(), /<strong[^>]*>500 financeToman<\/strong>/);
  assert.equal(JSON.stringify(wallet), before);
});

test('wallet preferences hide only the combined line and sort account names without mutation',async()=>{
  const {desk,wallet,context}=await fixture();
  wallet.accounts.push({client_id:'cash',name:'AAA Cash',kind:'cash',balance_toman:200});
  context.state.settings.prefs.financeShowCombinedSavings=false;
  context.state.settings.prefs.financeSortAccountsByName=true;
  const before=JSON.stringify(wallet);
  const html=desk.renderDesk();
  assert.doesNotMatch(html,/finance-total-with-savings/);
  assert.ok(html.indexOf('<span>AAA Cash</span>')<html.indexOf('<span>Bank</span>'));
  assert.equal(JSON.stringify(wallet),before);
});

test('income/expense save failures roll back balances before a retry', async () => {
  const {desk,saves} = await fixture();
  saves.fail = true;
  assert.equal(await desk.post('income','200','bank',null,''), false);
  assert.match(desk.renderDesk(), /<strong[^>]*>1,000 financeToman<\/strong>/);
  saves.fail = false;
  assert.equal(await desk.post('income','200','bank',null,''), true);
  assert.equal(await desk.post('expense','50','bank',null,''), true);
  assert.equal(saves.last.transactions.length, 2);
  assert.equal(saves.last.accounts[0].balance_toman, 1150);
});

test('debt/receivable retries persist once without changing wallet balances', async () => {
  const {desk,saves} = await fixture();
  saves.fail = true;
  assert.equal(await desk.createDebt('debt','Person','Subject','100','',false), false);
  saves.fail = false;
  assert.equal(await desk.createDebt('debt','Person','Subject','100','',false), true);
  assert.equal(await desk.createDebt('receivable','Other','Subject','50','',false), true);
  assert.equal(saves.last.debts.length, 2);
  assert.equal(saves.last.accounts[0].balance_toman, 1000);
});

test('eye masks all displayed balances and survives reopening on this device', async () => {
  const {desk,storage} = await fixture();
  desk.toggleAmounts();
  const hidden = desk.renderDesk();
  assert.doesNotMatch(hidden, /1,000|1,500|500/);
  assert.match(hidden, /\*{4}/);
  assert.match(hidden, /aria-pressed="true"/);
  const reopened = await fixture(storage);
  assert.doesNotMatch(reopened.desk.renderDesk(), /1,000|1,500|500/);
  reopened.desk.toggleAmounts();
  assert.match(reopened.desk.renderDesk(), /1,000 financeToman/);
});

test('editing and archiving accounts preserve their ledger and adjust visible totals', async () => {
  const {desk,saves} = await fixture();
  assert.equal(await desk.updateAccount('bank',{name:'Renamed',kind:'savings'}),true);
  assert.match(desk.renderDesk(), /<strong[^>]*>0 financeToman<\/strong>/);
  assert.equal(saves.last.accounts[0].balance_toman,1000);
  assert.equal(await desk.updateAccount('savings',{archived:true}),true);
  assert.match(desk.renderDesk(), /finance-total-with-savings[^>]*>[^<]*1,000 financeToman/);
  saves.fail=true;
  assert.equal(await desk.updateAccount('bank',{name:'Failed'}),false);
  assert.doesNotMatch(desk.renderDesk(),/>Failed</);
});

test('money input groups digits without coercing a negative or fractional amount', async () => {
  const {desk} = await fixture();
  const input={value:'۱۲۳۴۵۶۷',selectionStart:7,setSelectionRange(start){this.caret=start;}};
  desk.formatMoneyInput(input);
  assert.equal(input.value,'1,234,567');
  assert.equal(input.caret,9);
  for(const raw of ['-100','12.5']){input.value=raw;desk.formatMoneyInput(input);assert.equal(input.value,raw);}
});

test('desk capsules total remaining approved debts, ledger distinguishes all four kinds and respects masking',async()=>{
 const {desk,wallet,context}=await fixture();context.dateKey=d=>d.toISOString().slice(0,10);
 wallet.debts=[{client_id:'d',kind:'debt',subject:'Loan',person:'A',remaining_toman:200},{client_id:'r',kind:'receivable',subject:'Due',person:'B',remaining_toman:300},{client_id:'pending',kind:'debt',remaining_toman:900,pending_approval:true}];
 wallet.transactions=[{id:'i',kind:'income',note:'Salary',amount_toman:400,occurred_at:'2026-12-10T09:00:00Z'},{id:'e',kind:'expense',note:'Shop',amount_toman:50,occurred_at:'2026-12-09T09:00:00Z'}];
 let html=desk.renderDesk();assert.match(html,/finance-debt-capsules/);assert.match(html,/200 financeToman/);assert.match(html,/300 financeToman/);assert.doesNotMatch(html,/900 financeToman/);
 for(const kind of ['debt','receivable','income','expense'])assert.match(html,new RegExp('financeEntry'+kind));
 assert.ok(html.indexOf('<b>Salary</b>')<html.indexOf('<b>Shop</b>'));
 desk.toggleAmounts();html=desk.renderDesk();assert.doesNotMatch(html,/200 financeToman|300 financeToman|400 financeToman/);
});

test('debt disclosures group outstanding amounts per person and exclude settled or pending entries',async()=>{
 const {desk,wallet}=await fixture();
 wallet.debts=[{client_id:'a',kind:'debt',person:'Ali',remaining_toman:100},{client_id:'b',kind:'debt',person:'Ali',remaining_toman:50},{client_id:'c',kind:'receivable',person:'Sara',remaining_toman:200},{client_id:'d',kind:'debt',person:'Settled',remaining_toman:0},{client_id:'e',kind:'debt',person:'Pending',remaining_toman:900,pending_approval:true}];
 const html=desk.renderDesk(),capsules=html.slice(html.indexOf('<div class="finance-debt-capsules"'),html.indexOf('<div class="planning-actions finance-entry-actions">'));
 assert.equal((capsules.match(/data-finance-capsule=/g)||[]).length,2);
 assert.equal((capsules.match(/<details class="finance-debt-capsule"/g)||[]).length,1);
 assert.match(capsules,/friendNetCreditor/);assert.match(capsules,/50 financeToman/);
 assert.equal((capsules.match(/<span>Ali<\/span>/g)||[]).length,1);assert.match(capsules,/150 financeToman/);assert.match(capsules,/Sara/);assert.doesNotMatch(capsules,/Settled|Pending/);
 desk.toggleAmounts();const masked=desk.renderDesk();assert.match(masked,/\*\*\*\* financeToman/);assert.doesNotMatch(masked,/150 financeToman|200 financeToman/);
});

test('transaction edits change the ledger once, reject stale writes and survive offline queueing',async()=>{
 const {desk,wallet,saves,context}=await fixture();context.Cloud.isConfigured=()=>true;
 await desk.post('expense','100','bank',null,'Lunch');const row=wallet.transactions[0],expected={amount_toman:100,note:'Lunch',occurred_at:row.occurred_at};
 const changes={amount_toman:150,note:'Dinner',occurred_at:row.occurred_at};
 assert.equal(await desk.updateTransaction(row.request_id,changes,expected),true);
 assert.equal(wallet.accounts[0].balance_toman,850);assert.equal(wallet.transactions[0].entries[0].amount_toman,-150);
 assert.deepEqual(Array.from(wallet.pending,op=>op.type),['transaction','transactionUpdate']);
 assert.equal(saves.last.pending[1].body.expected.amount_toman,100);
 assert.equal(await desk.updateTransaction(row.request_id,changes,expected),true);assert.equal(wallet.accounts[0].balance_toman,850);assert.equal(wallet.pending.length,2);
 assert.equal(await desk.updateTransaction(row.request_id,{...changes,amount_toman:175},expected),false);assert.equal(desk.dashboardSnapshot().value,850);
});

test('edits protect linked payments, insufficient balances, owner changes and failed local persistence',async()=>{
 const {desk,wallet,saves,context}=await fixture();await desk.post('expense','100','bank',null,'Lunch');
 const row=wallet.transactions[0],expected={amount_toman:100,note:'Lunch',occurred_at:row.occurred_at},changes={...expected,amount_toman:1100};
 assert.equal(await desk.updateTransaction(row.request_id,changes,expected),false);assert.equal(desk.dashboardSnapshot().value,900);
 saves.fail=true;assert.equal(await desk.updateTransaction(row.request_id,{...expected,note:'Edited'},expected),false);assert.equal(desk.searchEntries().find(r=>r.id===row.request_id).title,'Lunch');saves.fail=false;
 context.state.profile.userId='stranger';assert.equal(await desk.updateTransaction(row.request_id,{...expected,note:'Other'},expected),false);
 const second=await fixture();second.wallet.transactions=[{request_id:'linked',kind:'expense',amount_toman:100,note:'Payment',occurred_at:'2026-12-17T09:00:00Z',source_id:'installment:plan:0',entries:[{account_client_id:'bank',amount_toman:-100}]}];
 const before={amount_toman:100,note:'Payment',occurred_at:'2026-12-17T09:00:00Z'};
 assert.equal(await second.desk.updateTransaction('linked',{...before,amount_toman:200},before),false);
 assert.equal(await second.desk.updateTransaction('linked',{...before,note:'Payment note'},before),true);
});

test('capsule visibility preserves records and installment rings count distinct valid payments',async()=>{
 const {desk,wallet,context}=await fixture();context.formatDateLabel=String;
 wallet.installmentPlans=[{client_id:'plan',name:'Laptop',total_toman:1000,count:4,first_due_date:'2027-01-31'}];
 wallet.installmentPayments=[{client_id:'plan',index:0},{client_id:'plan',index:0},{client_id:'plan',index:99}];
 let html=desk.renderDesk();assert.match(html,/stroke-dashoffset="75"/);assert.match(html,/750 financeToman/);
 context.state.settings.prefs.financeShowInstallmentCapsule=false;
 html=desk.renderDesk();assert.doesNotMatch(html,/data-finance-capsule="installment"/);assert.equal(wallet.installmentPlans.length,1);
 context.state.settings.prefs.financeShowDebtCapsule=false;context.state.settings.prefs.financeShowReceivableCapsule=false;
 assert.doesNotMatch(desk.renderDesk(),/class="finance-debt-capsules"/);
});

test('combined balance changes its title for creditor, debtor and settled without leaking masked status',async()=>{
 const {desk,wallet}=await fixture();
 for(const [receivable,debt,label,total] of [[250,100,'friendNetCreditor',150],[100,250,'friendNetDebtor',150],[100,100,'friendNetSettled',0]]){
  wallet.debts=[{client_id:'r',kind:'receivable',person:'Ali',remaining_toman:receivable},{client_id:'d',kind:'debt',person:'Ali',remaining_toman:debt},{client_id:'pending',kind:'debt',remaining_toman:900,pending_approval:true}];
  const html=desk.renderDesk();assert.match(html,new RegExp('finance-debt-label">'+label));assert.match(html,new RegExp(total+' financeToman'));
 }
 desk.toggleAmounts();const html=desk.renderDesk();assert.match(html,/finance-debt-label">friendBalance/);assert.doesNotMatch(html,/friendNetCreditor|friendNetDebtor|friendNetSettled/);
});

test('selected transaction date persists in the sealed retry queue with the same balance',async()=>{
 const {desk,wallet,saves,context}=await fixture();context.Cloud.isConfigured=()=>true;
 const selected='2026-11-30T09:30:00.000Z';
 assert.equal(await desk.post('expense',100,'bank',null,'Dated purchase',null,null,selected),true);
 assert.equal(wallet.accounts[0].balance_toman,900);
 assert.equal(saves.last.transactions[0].occurred_at,selected);
 assert.equal(saves.last.pending[0].body.occurred_at,selected);
});

test('outgoing account payments reject zero/insufficient funds before local writes or queues',async()=>{
 for(const kind of ['expense','transfer'])for(const balance of [0,20]){
  const {desk,wallet,saves,context}=await fixture();context.Cloud.isConfigured=()=>true;wallet.accounts[0].balance_toman=balance;
  const before=JSON.stringify(wallet);
  assert.equal(await desk.post(kind,'21','bank',kind==='transfer'?'savings':null,''),false);
  assert.equal(saves.last,null);assert.equal(JSON.stringify(wallet),before);
  assert.match(desk.renderDesk(),/financeInsufficientFunds/);
 }
 const {desk,saves}=await fixture();assert.equal(await desk.post('expense','1000','bank',null,''),true);
 assert.equal(saves.last.accounts[0].balance_toman,0);
});
test('installment insufficient funds stays unqueued; legacy remainder and payment labels survive',async()=>{
 const {desk,wallet,saves,context}=await fixture();context.dateKey=d=>d.toISOString().slice(0,10);
 wallet.installmentPlans=[{client_id:'old',name:'Laptop',total_toman:1000,count:3,first_due_date:'2027-01-31'}];
 wallet.accounts[0].balance_toman=332;
 assert.equal(await desk.payInstallment({client_id:'old',index:2,account_client_id:'bank'}),false);
 assert.equal(saves.last,null);
 assert.equal(wallet.installmentPayments.length,0);assert.equal(wallet.pending.length,0);
 await desk.post('income','1','bank',null,'');
 assert.equal(await desk.payInstallment({client_id:'old',index:2,account_client_id:'bank'}),true);
 assert.equal(saves.last.accounts[0].balance_toman,0);assert.equal(saves.last.transactions[0].amount_toman,333);
 assert.equal(saves.last.transactions[0].kind,'expense');
 assert.equal(await desk.payInstallment({client_id:'old',index:2,account_client_id:'bank'}),true);
 assert.equal(saves.last.installmentPayments.length,1);
 assert.equal(await desk.payInstallment({client_id:'old',index:2,account_client_id:'savings'}),false);
 const entry=desk.searchEntries().find(r=>r.kind==='transaction'&&r.installmentPayment);
 assert.match(entry.meta,/financeInstallmentPayment/);assert.equal(entry.title,'Laptop');
});

test('debt payment cannot spend beyond the selected balance or enqueue a failed settlement',async()=>{
 const {desk,wallet,saves,context}=await fixture();context.Cloud.isConfigured=()=>true;
 wallet.debts=[{client_id:'loan',kind:'debt',remaining_toman:2000,settlements:[]}];wallet.accounts[0].balance_toman=0;
 await desk.settleDebt('loan','bank','1');assert.equal(saves.last,null);assert.equal(wallet.pending.length,0);assert.equal(wallet.debts[0].remaining_toman,2000);
 wallet.accounts[0].balance_toman=20;
 await desk.settleDebt('loan','bank','21');assert.equal(saves.last,null);assert.equal(wallet.pending.length,0);
 await desk.settleDebt('loan','bank','20');assert.equal(saves.last.accounts[0].balance_toman,0);assert.equal(saves.last.debts[0].remaining_toman,1980);assert.equal(saves.last.pending.length,1);
});

test('lost payment acknowledgement keeps the same durable request ID and retries without another debit',async()=>{
 const {desk,wallet,saves,context}=await fixture();wallet.accounts[0].id=1;wallet.accounts[1].id=2;
 context.Cloud.isConfigured=()=>true;context.Cloud.hasSession=()=>true;
 const ledger=new Map();let calls=0,serverBalance=1000,drop=true;
 context.Cloud.financePostTransaction=async body=>{calls++;if(!ledger.has(body.request_id)){ledger.set(body.request_id,{...body});serverBalance-=body.amount_toman;}if(drop){drop=false;throw TypeError('lost signal after commit')}return{id:1}};
 context.Cloud.financeState=async()=>({accounts:[{id:1,client_id:'bank',name:'Bank',kind:'bank',balance_toman:serverBalance}],categories:[],transactions:[]});
 context.Cloud.financeBudgets=async()=>({budgets:[]});context.Cloud.financeSavings=async()=>({goals:[],movements:[]});context.Cloud.financeDebts=async()=>({debts:[]});context.Cloud.financeRecurrences=async()=>({schedules:[],history:[]});context.Cloud.financeInstallments=async()=>({plans:[],payments:[]});
 await Promise.all([desk.post('expense',250,'bank',null,'Lunch'),desk.post('expense',250,'bank',null,'Lunch')]);
 assert.equal(calls,1);assert.equal(serverBalance,750);assert.equal(wallet.pending.length,1);
 const key=wallet.pending[0].body.request_id;assert.ok(key);assert.equal(saves.last.pending[0].body.request_id,key,'queued before the network response was lost');
 await desk.sync();assert.equal(calls,2);assert.equal(ledger.size,1);assert.equal(serverBalance,750);assert.equal(wallet.pending.length,0);assert.equal(ledger.has(key),true);
});

test('financial history is initially bounded without removing offline source records',async()=>{
 const {desk,wallet}=await fixture();wallet.transactions=Array.from({length:500},(_,i)=>({id:i+1,request_id:'history-'+i,kind:'expense',amount_toman:1,occurred_at:'2026-12-14T09:00:00Z',note:'History '+i,entries:[]}));
 assert.equal((desk.renderDesk().match(/class="finance-ledger-row"/g)||[]).length,100);await desk.loadMoreTransactions();assert.equal((desk.renderDesk().match(/class="finance-ledger-row"/g)||[]).length,200);assert.equal(wallet.transactions.length,500);
});
test('load-more merges transaction pages without duplicates or replacing current balances',async()=>{
 const {desk,wallet,context}=await fixture();context.Cloud.isConfigured=()=>true;context.Cloud.hasSession=()=>true;const requests=[];
 const row=(id,key)=>({id,request_id:key,kind:'income',amount_toman:1,occurred_at:'2026-12-14T09:00:00Z',note:key,entries:[]});
 context.Cloud.financeState=async before=>{requests.push(before);return{accounts:[{id:1,client_id:'bank',name:'Bank',kind:'bank',balance_toman:77}],transactions:before?[row(2,'two'),row(1,'one')]:[row(3,'three'),row(2,'two')],transaction_page:{next_before_id:before?null:2}}};
 context.Cloud.financeBudgets=async()=>({budgets:[]});context.Cloud.financeSavings=async()=>({goals:[],movements:[]});context.Cloud.financeDebts=async()=>({debts:[]});context.Cloud.financeRecurrences=async()=>({schedules:[],history:[]});context.Cloud.financeInstallments=async()=>({plans:[],payments:[]});
 await desk.sync();await Promise.all([desk.loadMoreTransactions(),desk.loadMoreTransactions()]);assert.deepEqual(requests,[undefined,2]);assert.equal(wallet.transactions.length,3);assert.equal(wallet.accounts[0].balance_toman,77);assert.doesNotMatch(desk.renderDesk(),/finance-more-transactions/);
});

test('unexpected wallet failures show a localized fallback instead of raw exception text',async()=>{
 const {desk,context}=await fixture();desk.lock(false);context.FinanceVault.open=async()=>{throw Error('SQLSTATE private-path secret')};await desk.unlock();
 const html=desk.renderDesk();assert.doesNotMatch(html,/SQLSTATE|private-path|secret/);assert.match(html,/financeSaveError/);
});
