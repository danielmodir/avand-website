const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
function localFixture(saved,devicePrefs={}){
 const rows=new Map([['toojibee-local-data-v1',JSON.stringify(saved)]]),listeners={},timers=new Map();let sequence=0;
 const c=vm.createContext({REAL_LOGIN_DISABLED:true,state:{tasks:[],habits:[],events:[],groups:[],period:{},profile:{userId:'TJ-12345678'},settings:{palette:'current',theme:'light',language:'en',prefs:devicePrefs}},localStorage:{getItem:k=>rows.get(k)||null,setItem:(k,v)=>rows.set(k,v)},setTimeout:fn=>{timers.set(++sequence,fn);return sequence},clearTimeout:id=>timers.delete(id),document:{visibilityState:'visible',addEventListener:(name,fn)=>listeners[name]=fn},window:{addEventListener:(name,fn)=>listeners[name]=fn},genUserId:()=> 'TJ-12345678'});
 vm.runInContext(fs.readFileSync('frontend/demo/js/core/local-store.js','utf8'),c);return{c,rows,listeners,timers};
}
test('local preferences survive a missing secondary key and retain explicit false, zero and widget sizes',()=>{
 const {c}=localFixture({v:1,settings:{prefs:{hapticsEnabled:true,occasionCountdownLimit:0,mainDashboard:{widgets:[{id:'W01',size:'S'}]},futurePreference:false}}},{hapticsEnabled:false});
 c.loadLocalData();assert.equal(c.state.settings.prefs.hapticsEnabled,false);assert.equal(c.state.settings.prefs.occasionCountdownLimit,0);assert.equal(c.state.settings.prefs.futurePreference,false);assert.equal(c.state.settings.prefs.mainDashboard.widgets[0].size,'S');assert.equal(c.state.settings.palette,'current');assert.equal(c.state.settings.theme,'light');
});
test('suspending the offline app flushes pending state only after restore, never a server-backed account',()=>{
 const original={v:1,tasks:[{id:'saved'}]},f=localFixture(original);
 f.listeners.pagehide();assert.deepEqual(JSON.parse(f.rows.get('toojibee-local-data-v1')),original);
 f.c.loadLocalData();f.c.state.tasks.push({id:'new'});f.rows.set('toojibee-prefs','{"mainDashboard":{"old":true}}');f.c.state.settings.prefs.mainDashboard={widgets:[{id:'W08'}]};f.c.scheduleLocalSave();assert.equal(f.timers.size,1);f.c.document.visibilityState='hidden';f.listeners.visibilitychange();assert.equal(f.timers.size,0);assert.equal(JSON.parse(f.rows.get('toojibee-local-data-v1')).tasks.length,2);
 assert.deepEqual(JSON.parse(f.rows.get('toojibee-prefs')).mainDashboard,{widgets:[{id:'W08'}]});
 f.c.REAL_LOGIN_DISABLED=false;f.c.state.tasks=[];f.listeners.pagehide();assert.equal(JSON.parse(f.rows.get('toojibee-local-data-v1')).tasks.length,2);
});
test('raw backend messages and weak-password reasons never enter user-facing auth errors',()=>{
 const source=fs.readFileSync('frontend/demo/components/auth/auth.js','utf8'),c=vm.createContext({t:key=>'localized:'+key});
 vm.runInContext(source.slice(source.indexOf('function authErrorMessage'),source.indexOf('function renderAuthScreen')),c);
 for(const error of [{status:400,code:'unknown',message:'SQLSTATE secret'},{status:500,message:'Traceback private'},{status:400,code:'weak_password',body:{reasons:['internal debug']}}])assert.doesNotMatch(c.authErrorMessage(error),/SQLSTATE|secret|Traceback|private|internal/);
 assert.equal(c.authErrorMessage({status:401,code:'invalid_credentials'}),'localized:errInvalidCredentials');assert.equal(c.authErrorMessage({code:'request_timeout'}),'localized:requestTimedOut');
});
