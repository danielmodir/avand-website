const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const c=vm.createContext({dateKey:d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')});vm.runInContext(fs.readFileSync('frontend/demo/js/core/finance-installments.js','utf8')+';globalThis.schedule=FinanceInstallments.schedule;globalThis.principal=FinanceInstallments.principal;',c);
test('monthly plans clamp February and retain the original day in later months',()=>{const rows=c.schedule(1000,3,'2027-01-31');assert.deepEqual(Array.from(rows,r=>r.due_date),['2027-01-31','2027-02-28','2027-03-31']);assert.deepEqual(Array.from(rows,r=>r.amount_toman),[334,333,333]);assert.equal(c.schedule(2,2,'2028-01-31')[1].due_date,'2028-02-29');});
test('every positive installment sum equals the principal without rounding loss',()=>{for(const total of[1,10,1001,9000000000000000])for(const count of[1,3,12,360].filter(n=>n<=total)){const rows=c.schedule(total,count,'2026-12-12');assert.equal(rows.reduce((n,r)=>n+r.amount_toman,0),total);assert.ok(rows.every(r=>Number.isSafeInteger(r.amount_toman)&&r.amount_toman>0));}});
test('invalid count, amount and real calendar dates are rejected',()=>{for(const args of[[1,2,'2027-01-01'],[10,361,'2027-01-01'],[10,0,'2027-01-01'],[10,1,'2027-02-31'],[true,1,'2027-01-01']])assert.throws(()=>c.schedule(...args));});

test('new per-payment amounts multiply exactly and reject unsafe totals',()=>{
 assert.equal(c.principal(250,12),3000);
 assert.equal(c.principal(25000000000000,360),9000000000000000);
 for(const args of [[0,12],[1.2,12],[true,12],[100,0],[100,361],[9000000000000000,2],[Number.MAX_SAFE_INTEGER,1]])assert.throws(()=>c.principal(...args));
 assert.deepEqual(Array.from(c.schedule(c.principal(250,12),12,'2027-01-31'),r=>r.amount_toman),Array(12).fill(250));
});
