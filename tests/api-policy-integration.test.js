const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
for(const backend of ['django','php'])test(backend+' client shares pending writes, normalizes dates and retries one rotated session',async()=>{
 const store=new Map([['toojibee_session',JSON.stringify({user_id:'owner',access_token:'old',refresh_token:'refresh-old'})]]),storage={getItem:k=>store.get(k)||null,setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k)};
 const calls=[];let release, switchDuringBody=false;const c=vm.createContext({TOOJIBEE_CONFIG:{apiBase:'https://own.example/api/v1',backend},localStorage:storage,sessionStorage:{getItem:()=>null,setItem(){},removeItem(){}},FormData:class{},setTimeout,clearTimeout,setInterval,clearInterval,URL,URLSearchParams,crypto:require('node:crypto').webcrypto,navigator:{},document:{addEventListener(){},hidden:false},addEventListener(){},fetch:async(url,options)=>{
  calls.push({url,options});if(url.endsWith('/auth/refresh'))return{ok:true,status:200,json:async()=>({user_id:'owner',access_token:'new',refresh_token:'refresh-new'})};
  if(options.headers.Authorization==='Bearer old')return{ok:false,status:401};
  return new Promise(r=>release=()=>r({ok:true,status:201,text:async()=>{if(switchDuringBody)store.set('toojibee_session',JSON.stringify({user_id:'body-switch',access_token:'other'}));return '{"id":"saved"}'}}));
 }});c.window=c;
 for(const name of ['request-policy.js','api.js',...(backend==='php'?['api-php.js']:[])])vm.runInContext(fs.readFileSync('frontend/demo/js/services/'+name,'utf8'),c);
 const body={friendId:'peer',clientId:'stable',kind:'task',title:'Read',date:''};
 const a=c.Cloud.createFriendActivity(body),b=c.Cloud.createFriendActivity(body);
 for(let i=0;i<20&&!release;i++)await new Promise(setImmediate);assert.ok(release,'retry reached send');release();await Promise.all([a,b]);
 assert.equal(calls.length,3,'initial request, one refresh, one retry');
 assert.equal(JSON.parse(calls[0].options.body).date,null);assert.equal(JSON.parse(calls[2].options.body).clientId,'stable');assert.equal(body.date,'','local form state is unchanged');
 switchDuringBody=true;release=null;const staleResponse=c.Cloud.createFriendActivity({...body,clientId:'response-owner'});
 for(let i=0;i<20&&!release;i++)await new Promise(setImmediate);release();await assert.rejects(staleResponse,error=>error.code==='session_changed');
 const outdated=c.Cloud.createFriendActivity({...body,clientId:'old-owner'});
 store.set('toojibee_session',JSON.stringify({user_id:'other',access_token:'other',refresh_token:'other'}));
 await assert.rejects(outdated,error=>error.code==='session_changed');assert.equal(calls.length,4,'old queued write must never reach the next account');
});
for(const backend of ['django','php'])test(backend+' deadline covers a stalled response body and releases pending request',async()=>{
 const session=JSON.stringify({user_id:'owner',access_token:'token'}),calls=[];
 let stalled=true;
 const c=vm.createContext({TOOJIBEE_CONFIG:{apiBase:'https://own.example/api/v1',backend},localStorage:{getItem:()=>session,setItem(){},removeItem(){}},sessionStorage:{getItem:()=>null,setItem(){},removeItem(){}},FormData:class{},AbortController,setTimeout:(fn,ms)=>setTimeout(fn,Math.min(ms,25)),clearTimeout,setInterval,clearInterval,URL,URLSearchParams,crypto:require('node:crypto').webcrypto,navigator:{},document:{addEventListener(){},hidden:false},addEventListener(){},fetch:async(url,options)=>{calls.push(options);return{ok:true,status:200,text:()=>stalled?new Promise(()=>{}):Promise.resolve('{"id":"saved"}')}}});c.window=c;
 for(const name of ['request-policy.js','api.js',...(backend==='php'?['api-php.js']:[])])vm.runInContext(fs.readFileSync('frontend/demo/js/services/'+name,'utf8'),c);
 const body={friendId:'peer',clientId:'stable-timeout',kind:'task',title:'Read',date:null};
 await assert.rejects(c.Cloud.createFriendActivity(body),error=>error.code==='request_timeout'&&error.unknownResult===true);
 assert.equal(calls.length,1);assert.equal(calls[0].signal.aborted,true);
 stalled=false;await c.Cloud.createFriendActivity(body);assert.equal(calls.length,2);
 assert.equal(JSON.parse(calls[1].body).clientId,'stable-timeout');
});
