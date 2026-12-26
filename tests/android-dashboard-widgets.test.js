/* Bridge projections, privacy and Android provider wiring without a device. */
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const script=fs.readFileSync('frontend/demo/js/core/android.js','utf8');
function fixture(){
  const calls=[],sent=[];
  const registry=Array.from({length:11},(_,i)=>({type:'W'+String(i+1).padStart(2,'0'),titleKey:'title'+i,sensitive:i>=8}));
  const ctx={window:{ToojibeeAndroid:{setWidgets:json=>sent.push(JSON.parse(json))}},navigator:{share(){},clipboard:{}},
    state:{guest:false,booting:true,profile:{userId:'alice'},settings:{prefs:{}},period:{}},
    DashboardModel:{registry,normalize:x=>x||{widgets:[]}},DashboardData:{get:(type,settings,size)=>{calls.push({type,settings,size});return {status:'ready',rows:[{kind:'task',id:'1',title:type,date:'2026-12-11'}],percent:50,done:1,total:2,value:123,receivable:456,debt:789,cycleDay:14,cycleLength:28,phaseLabel:'phase'};}},
    document:{},lang:()=> 'en',t:x=>x,dig:String,daysLeftLabel:n=>n+' days',dateKey:()=> '2026-12-11',today:new Date(),clearTimeout(){},setTimeout(){},console};
  vm.createContext(ctx);vm.runInContext(script,ctx);return {ctx,calls,sent,project:()=>vm.runInContext('widgetDashboardData()',ctx)};
}
test('all eleven types project; finances and cycle mask by default without requesting sensitive source data',()=>{
  const f=fixture(),data=f.project();assert.equal(Object.keys(data).length,11);
  assert.equal(f.calls.length,8);
  for(const type of ['W09','W10','W11']){assert.match(data[type].summary,/••••/);assert.equal(data[type].rows.length,0);}
  assert.equal(data.W06.percent,50);assert.equal(data.W07.rows[0].title,'W07');
});
test('explicit saved reveal reaches sources; discreet or app lock still blocks cycle',()=>{
  const f=fixture();f.ctx.state.settings.prefs.mainDashboard={widgets:['W09','W10','W11'].map(type=>({type,settings:{hidden:false,period:'weekly'}}))};
  assert.match(f.project().W09.summary,/123/);assert.equal(f.calls.find(c=>c.type==='W09').settings.hidden,false);
  f.ctx.state.period.discreet=true;assert.match(f.project().W11.summary,/••••/);
  f.ctx.state.period.discreet=false;f.ctx.appLockOn=()=>true;assert.match(f.project().W11.summary,/••••/);
});
test('guest snapshot contains no private rows; account changes clear native cache even while booting',()=>{
  const f=fixture();f.ctx.state.guest=true;const data=f.project();assert.equal(f.calls.length,0);Object.values(data).forEach(x=>assert.equal(x.rows.length,0));
  vm.runInContext('scheduleWidgetData()',f.ctx);assert.equal(f.sent.length,1);assert.deepEqual(Object.keys(f.sent[0].dashboard),[]);
  assert.equal(f.sent[0].owner,undefined); // boot has not established the owner yet
  f.ctx.state.booting=false;f.ctx.state.guest=false;f.ctx.state.profile.userId='bob';vm.runInContext('scheduleWidgetData()',f.ctx);assert.equal(f.sent[1].owner,'bob');
});
test('every W01–W11 native provider is registered; legacy launcher providers remain',()=>{
  const native=fs.readFileSync('android/app/src/main/java/ir/toojibee/app/Widgets.kt','utf8');
  const manifest=fs.readFileSync('android/app/src/main/AndroidManifest.xml','utf8');
  const pairs=[...native.matchAll(/(\w+)::class.java to "(W\d{2})"/g)];assert.equal(pairs.length,11);
  for(const [,name] of pairs){assert.ok(manifest.includes('android:name=".'+name+'"'));assert.ok(native.includes('class '+name+' : BaseWidget()'));}
  for(const name of ['DateWidget','MonthWidget','DeskWidget','PeriodWidget'])assert.ok(manifest.includes('android:name=".'+name+'"'));
});
