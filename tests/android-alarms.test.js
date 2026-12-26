/* Native alarm account context and compatibility, exercised without a device. */
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync('frontend/demo/js/core/android.js','utf8');
function fixture(bridge=true){
 const alarms=[],widgets=[];
 const native={setWidgets:x=>widgets.push(JSON.parse(x))};
 if(bridge)native.setAlarmContext=x=>alarms.push(JSON.parse(x));
 const c={window:{ToojibeeAndroid:native,matchMedia:()=>({matches:true})},navigator:{share(){},clipboard:{}},document:{},
 state:{guest:false,booting:true,profile:{userId:'alice'}},lang:()=> 'fa',clearTimeout(){},setTimeout(){},console};
 vm.createContext(c);vm.runInContext(source,c);vm.runInContext("cssColorHex=()=> '#ff123456'",c);
 return {c,alarms,widgets,send:()=>vm.runInContext('scheduleWidgetData()',c)};
}
test('boot does not assign an unauthenticated owner; ready owner, theme and reduced motion reach native',()=>{
 const f=fixture();f.send();assert.equal(f.alarms.length,0);
 f.c.state.booting=false;f.send();assert.equal(f.alarms[0].owner,'alice');assert.equal(f.alarms[0].reducedMotion,true);
 assert.equal(f.alarms[0].colors.bg,'#ff123456');assert.equal(f.alarms[0].colors.onPrimary,'#ff123456');
});
test('account switch and logout synchronously replace alarm owner',()=>{
 const f=fixture();f.c.state.booting=false;f.send();f.c.state.profile.userId='bob';f.send();f.c.state.guest=true;f.send();
 assert.deepEqual(f.alarms.map(x=>x.owner),['alice','bob','']);
});
test('old APK lacking alarm bridge continues widget synchronization',()=>{
 const f=fixture(false);f.c.state.booting=false;assert.doesNotThrow(f.send);assert.equal(f.widgets[0].owner,'alice');
});
