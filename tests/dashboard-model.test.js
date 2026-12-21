const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');
const context=vm.createContext({});
vm.runInContext(fs.readFileSync(path.join(__dirname,'../frontend/demo/js/core/dashboard-model.js'),'utf8'),context);
const model=vm.runInContext('DashboardModel',context);
const plain=value=>JSON.parse(JSON.stringify(value));
const types=Array.from(model.registry,row=>row.type);
function valid(rows,columns) {
  assert.equal(new Set(rows.map(row=>row.id)).size,rows.length);
  rows.forEach((row,index)=>{
    assert.ok(row.x>=0 && row.x+row.w<=columns);
    assert.ok(Number.isInteger(row.x) && Number.isInteger(row.y) && row.y>=0);
    rows.slice(index+1).forEach(other=>assert.ok(!(row.x<other.x+other.w && row.x+row.w>other.x && row.y<other.y+other.h && row.y+row.h>other.y)));
  });
}
function freeze(value) {
  Object.freeze(value);
  Object.values(value).forEach(child=>{if(child && typeof child==='object') freeze(child);});
  return value;
}
test('registry contains exactly the thirteen allowed widgets and fixed metadata',()=>{
  assert.deepEqual(types,Array.from({length:13},(_,index)=>'W'+String(index+1).padStart(2,'0')));
  assert.equal(model.registry[3].desk,'occasionsDesktop');
  assert.equal(model.registry[10].sensitive,true);
  model.registry.forEach(row=>{
    assert.equal(row.titleKey,'dash'+row.type);
    assert.ok(row.sizes.includes(row.defaultSize));
    assert.ok(Object.isFrozen(row));
  });
});
test('empty and defaults have exact schema and no device overrides',()=>{
  const empty=plain(model.empty());
  assert.equal(empty.schemaVersion,1); assert.equal(empty.onboardingCompleted,false);
  assert.deepEqual(empty.widgets,[]); assert.ok(Number.isFinite(Date.parse(empty.updatedAt)));
  const defaults=model.defaults();
  assert.deepEqual(Array.from(defaults.widgets,row=>row.type),['W01','W05','W07','W04']);
  assert.equal(defaults.onboardingCompleted,true);
  ['mobile','tablet','desktop'].forEach(device=>assert.equal(defaults.layouts[device].length,0));
  assert.deepEqual(Array.from(model.defaults(['W11','W09']).widgets,row=>row.type),['W11','W09']);
});
test('malformed inputs and unknown fields cannot become stored desk data',()=>{
  [null,undefined,false,42,'bad',[],{widgets:'bad',layouts:[]}].forEach(input=>assert.equal(model.normalize(input).widgets.length,0));
  const doc=model.normalize({onboardingCompleted:'yes',schemaVersion:999,widgets:[null,{type:'W99'},{type:'W11',id:'bad id',settings:{period:'weekly',range:'week',accountId:'abc',hidden:false,details:true,secret:'medical',records:[1],balance:123}},{type:'W11',id:'duplicate'}]});
  assert.equal(doc.schemaVersion,1); assert.equal(doc.onboardingCompleted,false); assert.equal(doc.widgets.length,1);
  assert.equal(doc.widgets[0].id,'W11');
  assert.deepEqual(plain(doc.widgets[0].settings),{period:'weekly',range:'week',accountId:'abc',hidden:false,details:true});
  assert.deepEqual(plain(model.normalize({widgets:[{type:'W09',settings:{period:'yearly',range:'all',accountId:'x'.repeat(129),hidden:1,details:'true'}}]}).widgets[0].settings),{});
});
test('normalization is bounded, deduplicates IDs/types and discards stale placements',()=>{
  const doc=model.normalize({widgets:[{id:'one',type:'W01'},{id:'one',type:'W02'},{id:'three',type:'W03'}],layouts:{shared:[null,{id:'gone',x:0,y:0,w:1,h:1},{id:'one',x:1e9,y:1e9,w:99,h:99},{id:'one',x:0,y:0,w:2,h:2},{id:'three',x:-1,y:NaN,w:2,h:2}]}});
  assert.equal(doc.widgets.length,2); assert.equal(doc.layouts.shared.length,2);
  assert.deepEqual(plain(doc.layouts.shared[0]),{id:'one',x:2,y:1000,w:2,h:1});
  assert.deepEqual(plain(doc.layouts.shared[1]),{id:'three',x:0,y:0,w:2,h:2});
  assert.equal(model.normalize({widgets:Array(10000).fill({type:'W01'})}).widgets.length,1);
});
test('all sizes pack without overlap on every device and inherit without writing',()=>{
  let doc=model.defaults(types);
  types.forEach(type=>{doc=model.resize(doc,type,'shared','L',6);});
  const before=JSON.stringify(doc);
  [['shared',4],['mobile',4],['tablet',4],['desktop',4]].forEach(([device,columns])=>{
    const rows=model.layout(doc,device,columns);
    assert.equal(rows.length,13); valid(rows,columns);
    rows.forEach(row=>assert.ok(model.registry.find(meta=>meta.type===row.id).sizes.includes(row.size)));
  });
  assert.equal(JSON.stringify(doc),before);
  assert.equal(doc.layouts.mobile.length,0);
});
test('explicit free positions survive and collisions are packed stably',()=>{
  const doc=model.normalize({widgets:[{type:'W01'},{type:'W02'},{type:'W03'}],layouts:{shared:[{id:'W01',x:4,y:5,w:2,h:2},{id:'W02',x:0,y:1,w:1,h:1},{id:'W03',x:4,y:5,w:2,h:1}]}});
  const rows=model.layout(doc,'desktop',6);
  assert.deepEqual(plain(rows[0]),{id:'W01',x:2,y:5,w:2,h:2,size:'L'});
  assert.deepEqual(plain(rows[1]),{id:'W02',x:0,y:1,w:1,h:1,size:'S'});
  valid(rows,4);
  assert.deepEqual(plain(rows),plain(model.layout(doc,'desktop',6)));
});
test('place gives edited widget its requested position and materializes only that device',()=>{
  const doc=freeze(model.defaults(types)), before=JSON.stringify(doc);
  const moved=model.place(doc,'W11','mobile',0,0,'L',2);
  const row=model.layout(moved,'mobile',2).find(row=>row.id==='W11');
  assert.deepEqual(plain(row),{id:'W11',x:0,y:0,w:2,h:2,size:'L'});
  valid(model.layout(moved,'mobile'),4);
  assert.equal(moved.layouts.mobile.length,13);
  assert.equal(moved.layouts.tablet.length,0); assert.equal(moved.layouts.desktop.length,0);
  assert.deepEqual(plain(moved.layouts.shared),plain(doc.layouts.shared));
  assert.equal(JSON.stringify(doc),before);
});
test('add prevents duplicate types; removing a widget cleans every device',()=>{
  let doc=model.defaults(types);
  assert.equal(model.add(doc,'W01').widgets.length,13);
  assert.equal(model.add(doc,'unknown').widgets.length,13);
  ['mobile','tablet','desktop'].forEach(device=>{doc=model.place(doc,'W01',device,0,0,'M');});
  const removed=model.remove(freeze(doc),'W01');
  assert.equal(removed.widgets.length,12);
  Object.values(removed.layouts).forEach(rows=>assert.ok(rows.every(row=>row.id!=='W01')));
  assert.equal(model.add(removed,'W01').widgets.length,13);
});
test('invalid sizes never escape registry and all edits are immutable',()=>{
  const doc=freeze(model.defaults(types));
  const resized=model.resize(doc,'W09','tablet','L',4);
  assert.equal(model.layout(resized,'tablet',4).find(row=>row.id==='W09').size,'W');
  const moved=model.move(resized,'W09','tablet','down',4);
  valid(model.layout(moved,'tablet',4),4);
  const reset=model.reset(freeze(moved),'tablet');
  assert.equal(reset.layouts.tablet.length,0);
  assert.ok(moved.layouts.tablet.length>0);
  assert.equal(model.reset(moved).layouts.shared.length,0);
  assert.deepEqual(plain(model.move(doc,'missing','mobile','up')),plain(doc));
});
test('adversarial overlapping layouts, repeated moves and resizes remain bounded',()=>{
  let doc=model.defaults(types);
  doc.layouts.shared=types.map(id=>({id,x:0,y:0,w:2,h:2}));
  for(let i=0;i<80;i++) {
    const id=types[i%types.length], device=['mobile','tablet','desktop'][i%3], cols=model.columns;
    doc=model.place(doc,id,device,i%9,i%7,['S','M','L'][i%3],cols);
    doc=model.move(doc,id,device,['up','right','down','left'][i%4],cols);
    valid(model.layout(doc,device,cols),cols);
  }
});

test('removing a widget fills gaps in existing layouts and keeps inherited overrides empty',()=>{
 let doc=model.defaults(['W01','W05','W07']);
 doc=model.place(doc,'W01','mobile',0,0,'M',2);doc=model.place(doc,'W05','mobile',0,1,'M',2);doc=model.place(doc,'W07','mobile',0,2,'M',2);
 const before=JSON.stringify(doc),removed=model.remove(doc,'W05');
 assert.equal(model.layout(removed,'mobile').find(row=>row.id==='W07').y,0);
 assert.equal(removed.layouts.tablet.length,0);assert.equal(JSON.stringify(doc),before);valid(model.layout(removed,'mobile'),4);
});
test('list and circular widgets shrink to one column while finance pairs stay wide',()=>{
 for(const id of ['W01','W03','W04','W05','W07','W08','W11']){const doc=model.resize(model.defaults([id]),id,'mobile','S',2);assert.equal(model.layout(doc,'mobile',2)[0].w,1);}
 for(const id of ['W10']){const doc=model.resize(model.defaults([id]),id,'mobile','S',2);assert.equal(model.layout(doc,'mobile')[0].w,4);}
});

test('new circular widgets default to squares and ordinary widgets to two columns',()=>{
 for(const row of model.registry){const placed=model.layout(model.defaults([row.type]),'mobile',2)[0];assert.equal(placed.w,['W06','W08','W13'].includes(row.type)?1:['W09','W10'].includes(row.type)?4:2);assert.equal(placed.h,row.type==='W11'?2:1);}
 let doc=model.place(model.defaults(['W08']),'W08','mobile',0,0,'L',2);
 assert.equal(model.layout(model.normalize(doc),'mobile',2)[0].size,'L','saved user size is retained');
});

test('resizing the start or top edge holds the opposite edge in place',()=>{
  const id='W08',scope='desktop',cols=6;
  const doc=model.place(model.defaults([id]),id,scope,2,2,'L',cols);
  const narrow=model.resize(doc,id,scope,'S','start');
  assert.equal(model.layout(narrow,scope,cols)[0].x,3);
  const short=model.resize(doc,id,scope,'M','top');
  assert.equal(model.layout(short,scope,cols)[0].y,3);
  const tall=model.resize(short,id,scope,'L','top');
  assert.equal(model.layout(tall,scope,cols)[0].y,2);
});
