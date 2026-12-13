const test = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const vm = require('node:vm');
const source = readFileSync(require.resolve('../frontend/demo/js/core/group-splits.js'),'utf8');
function fixture(cloud={}) {
  let serial = 0;
  const storage = new Map(), g = {id:'group',members:[{id:'alice',name:'Alice',me:true},{id:'bob',name:'Bob'},{id:'carol',name:'Carol'}]};
  const ctx = {window:{addEventListener(){}},state:{profile:{userId:'alice'},groups:[g]},
    Cloud:{isConfigured:()=>false,...cloud},localStorage:{getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)},
    groupById:id=>id===g.id?g:null,document:{addEventListener(){},dispatchEvent(){}},Event,setInterval(){},uid:()=> 'split-'+(++serial)};
  vm.runInNewContext(source,ctx);
  const switchTo = id => {ctx.state.profile.userId=id;g.members.forEach(m=>m.me=m.id===id);};
  return {api:ctx.window.GroupSplits,ctx,g,storage,switchTo};
}
const bill = {title:'Dinner',amount:100,members:['carol','alice','bob'],clientId:'dinner'};

test('equal split includes payer, distributes exact remainder and retries do not duplicate',async()=>{
  const {api}=fixture();const row=await api.create('group',bill);
  assert.deepEqual(Array.from(row.shares,s=>s.amount),[34,33,33]);
  assert.equal(row.shares.reduce((n,s)=>n+s.amount,0),100);
  assert.equal(row.shares[0].status,'payer');
  assert.equal(api.localFinanceRows().length,0);
  assert.equal((await api.create('group',bill)).id,row.id);
  assert.equal(api.list().length,1);
  await assert.rejects(api.create('group',{...bill,amount:101}),/idempotency_conflict/);
  for(const [amount,members] of [[1,['alice','bob']],[10,['bob','carol']],[10,['alice','alice']],[10,['alice','stranger']],[1.5,['alice','bob']]])
    await assert.rejects(api.create('group',{...bill,clientId:'other',amount,members}));
});

test('only recipient approval creates their opposite obligations; rejection and retries are immutable',async()=>{
  const {api,switchTo}=fixture();const row=await api.create('group',bill);
  const bob=row.shares.find(s=>s.recipientId==='bob'),carol=row.shares.find(s=>s.recipientId==='carol');
  await assert.rejects(api.decide('group',bob.id,'accept'),/forbidden/);
  switchTo('carol');await assert.rejects(api.decide('group',bob.id,'accept'),/forbidden/);
  await api.decide('group',carol.id,'reject');assert.equal(api.localFinanceRows().length,0);
  switchTo('bob');assert.equal(api.list()[0].shares.find(s=>s.id===bob.id).status,'pending');
  await api.decide('group',bob.id,'accept');await api.decide('group',bob.id,'accept');
  assert.equal(api.localFinanceRows().length,1);
  assert.equal(api.localFinanceRows()[0].kind,'debt');assert.equal(api.localFinanceRows()[0].friend_id,'alice');
  await assert.rejects(api.decide('group',bob.id,'reject'),/decision_conflict/);
  switchTo('alice');const agreed=api.localFinanceRows();assert.equal(agreed.length,1);
  assert.equal(agreed[0].kind,'receivable');assert.equal(agreed[0].friend_id,'bob');
  assert.equal(agreed[0].client_id,'peer-'+bob.id);assert.equal(agreed[0].principal_toman,33);
  switchTo('stranger');assert.equal(api.list().length,0);
});

test('missing membership and departed recipients cannot decide',async()=>{
  const {api,g,switchTo}=fixture();const row=await api.create('group',bill);
  const bob=row.shares.find(s=>s.recipientId==='bob');switchTo('bob');g.members=g.members.filter(m=>m.id!=='bob');
  await assert.rejects(api.decide('group',bob.id,'accept'),/not_found/);
  assert.equal(api.localFinanceRows().length,0);
});

test('stale online refresh cannot overwrite a just-created proposal or a switched account',async()=>{
  let finish;
  const {api,ctx}=fixture({isConfigured:()=>true,hasSession:()=>true,
    groupSplits:()=>new Promise(resolve=>finish=resolve),createGroupSplit:async(g,body)=>({...body,id:'server',groupId:g,shares:[]})});
  const pending=api.refresh('group');await api.create('group',bill);finish([]);await pending;
  assert.equal(api.list().length,1);
  const next=api.refresh('group');ctx.state.profile.userId='stranger';api.list();finish([{id:'leak'}]);await next;
  assert.equal(api.list().length,0);
});

test('full storage leaves no partial mirrored proposal',async()=>{
  const {api,ctx,storage}=fixture();const original=ctx.localStorage.setItem;
  ctx.localStorage.setItem=(key,value)=>{if(key.endsWith(':bob'))throw new Error('full');original(key,value);};
  await assert.rejects(api.create('group',bill),/full/);
  assert.equal(storage.size,0);assert.equal(api.list().length,0);
});

test('online participants use server member IDs while account guards use the TJ display code',async()=>{
  const alice='01234567-89ab-cdef-0123-456789abcdef',bob='11234567-89ab-cdef-0123-456789abcdef';
  let server, submitted, decisionCalls=0, finish;
  const {api,ctx,g}=fixture({isConfigured:()=>true,hasSession:()=>true,
    createGroupSplit:async(gid,body)=>{
      submitted=body;
      return server={...body,id:'server-split',groupId:gid,senderId:alice,
        shares:[{id:'alice-share',recipientId:alice,amount:50,status:'payer'},
                {id:'bob-share',recipientId:bob,amount:50,status:'pending'}]};
    },groupSplits:async()=>[server],
    decideGroupSplit:async(gid,shareId,decision)=>{
      decisionCalls++;
      if(decisionCalls===2)return new Promise(resolve=>finish=resolve);
      return server={...server,shares:server.shares.map(s=>s.id===shareId?{...s,status:'accepted'}:s)};
    }});
  ctx.state.profile.userId='TJ-ALICE123';
  g.members=[{id:alice,name:'Alice',me:true},{id:bob,name:'Bob'}];
  const row=await api.create('group',{...bill,members:[alice,bob]});
  assert.equal(submitted.members[0],alice);assert.equal(row.senderId,alice);
  assert.equal(api.isMe(g,alice),true);assert.equal(api.isMe(g,'TJ-ALICE123'),false);
  await assert.rejects(api.decide('group','bob-share','accept'),/forbidden/);
  ctx.state.profile.userId='TJ-BOB123';g.members.forEach(m=>m.me=m.id===bob);
  await api.refresh('group');assert.equal(api.isMe(g,bob),true);
  await api.decide('group','bob-share','accept');
  assert.equal(api.list()[0].shares[1].status,'accepted');assert.equal(decisionCalls,1);
  const pending=api.decide('group','bob-share','accept');
  ctx.state.profile.userId='TJ-ALICE123';g.members.forEach(m=>m.me=m.id===alice);api.list();
  finish(server);await pending;
  assert.equal(api.list().length,0,'late Bob approval cannot populate Alice’s account cache');
});
