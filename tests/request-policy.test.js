const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const source=fs.readFileSync('frontend/demo/js/services/request-policy.js','utf8');
function fixture(store=new Map()){let now=1000;const c=vm.createContext({setTimeout,clearTimeout,AbortController,localStorage:{getItem:k=>store.get(k)||null,setItem:(k,v)=>store.set(k,v)},Date:{now:()=>now}});vm.runInContext(source,c);return{p:c.RequestPolicy,store,tick:n=>now+=n};}
test('pending mutations share one request per authenticated owner and recover after errors',async()=>{
 const {p}=fixture();let calls=0,release;const send=()=>{calls++;return new Promise(r=>release=r)};
 const a=p.dispatch('POST','/groups',{clientId:'x'},'base|a|session',send),b=p.dispatch('POST','/groups',{clientId:'x'},'base|a|session',send);
 assert.equal(a,b);await Promise.resolve();assert.equal(calls,1);release({id:'group'});await a;
 await p.dispatch('POST','/groups',{clientId:'x'},'base|b|session',async()=>++calls);assert.equal(calls,2);
 await assert.rejects(p.dispatch('POST','/groups',{},'base|a',async()=>{throw Error('offline')}));
 assert.equal(await p.dispatch('POST','/groups',{},'base|a',async()=>42),42);
});
test('calendar references survive reload, expire and never cache private reads',async()=>{
 const {p,store,tick}=fixture();let calls=0;const load=async()=>({rows:[++calls]});
 await Promise.all([p.reference('calendar-v1',load,100),p.reference('calendar-v1',load,100)]);assert.equal(calls,1);
 await fixture(store).p.reference('calendar-v1',load,100);assert.equal(calls,1);
 tick(101);await p.reference('calendar-v1',load,100);assert.equal(calls,2);
 const count=store.size;await p.dispatch('GET','/finance/state',null,'base|owner',load);assert.equal(store.size,count);
 await p.dispatch('GET','/social/search?q=ali',null,'base|owner',load);assert.equal(store.size,count);
});
test('reference loads retry after failure and stay cached when storage is denied',async()=>{
 const {p}=fixture();await assert.rejects(p.reference('bad',async()=>{throw Error('network')}));assert.equal(await p.reference('bad',async()=>3),3);
 const c=vm.createContext({localStorage:{getItem(){throw Error()},setItem(){throw Error()}}});vm.runInContext(source,c);let calls=0;await c.RequestPolicy.reference('file',async()=>++calls);await c.RequestPolicy.reference('file',async()=>++calls);assert.equal(calls,1);
});
test('API empty values follow field semantics without changing false, zero or text',()=>{
 const {p}=fixture();assert.equal(p.body('/social/friend-activities/',{date:''}).date,null);assert.equal(p.body('/social/friend-activities/',{}).date,null);
 assert.equal(p.stringify({optional:undefined,clear:null,label:'',done:false,amount:0}),JSON.stringify({clear:null,label:'',done:false,amount:0}));
 assert.throws(()=>p.stringify({amount:NaN}),/Non-finite/);assert.throws(()=>p.stringify([undefined]),/Undefined/);
});
test('sensitive control locks synchronously until work settles and unlocks after rejection',async()=>{
 const {p}=fixture(),attributes=new Map(),button={disabled:false,isConnected:true,setAttribute:(k,v)=>attributes.set(k,v),removeAttribute:k=>attributes.delete(k)};let finish,calls=0;
 const a=p.action('popup:a',button,()=>{calls++;return new Promise(r=>finish=r)}),b=p.action('popup:a',button,()=>calls++);
 assert.equal(button.disabled,true);assert.equal(attributes.get('aria-busy'),'true');await Promise.resolve();assert.equal(calls,1);finish();await Promise.all([a,b]);assert.equal(button.disabled,false);
 await assert.rejects(p.action('popup:a',button,async()=>{throw Error('offline')}));assert.equal(button.disabled,false);
});

test('deadline aborts a hung request, reports unknown result and permits a later explicit retry',async()=>{
 const {p}=fixture();let calls=0,aborted=false;
 await assert.rejects(p.deadline(signal=>{calls++;signal.addEventListener('abort',()=>aborted=true);return new Promise(()=>{})},5),error=>error.code==='request_timeout'&&error.unknownResult===true);
 assert.equal(calls,1);assert.equal(aborted,true);assert.equal(await p.deadline(async()=>42,100),42);
});
test('caller cancellation before dispatch does not start work',async()=>{
 const {p}=fixture(),controller=new AbortController();let calls=0;
 const work=p.deadline(async()=>++calls,100,controller.signal);controller.abort();await assert.rejects(work,error=>error.name==='AbortError');assert.equal(calls,0);
});
