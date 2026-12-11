const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const source=fs.readFileSync(require('node:path').join(__dirname,'../frontend/demo/js/core/util.js'),'utf8');
function fixture(offline){
 const saved={mainDashboard:{schemaVersion:1},occasionStars:{private:'title'},mainDesk:'dashboard',mainDashboardDeskEnabled:false,prayerCity:'tehran'};
 const c=vm.createContext({REAL_LOGIN_DISABLED:offline,state:{settings:{prefs:{}}},localStorage:{getItem(){return JSON.stringify(saved);},setItem(_key,value){c.stored=JSON.parse(value);}},cloudSync(){},Cloud:{}});
 vm.runInContext(source,c);c.cloudSync=()=>{};return c;
}
test('authenticated startup never adopts previous account dashboard from device preferences',()=>{
 const c=fixture(false);c.loadLocalPrefs();assert.equal(c.state.settings.prefs.mainDashboard,undefined);assert.equal(c.state.settings.prefs.occasionStars,undefined);assert.equal(c.state.settings.prefs.mainDesk,undefined);assert.equal(c.state.settings.prefs.prayerCity,'tehran');
 c.state.settings.prefs.mainDashboard={widgets:[{id:'W01'}]};c.setPref('prayerCity','mashhad');assert.equal(c.stored.mainDashboard,undefined);assert.equal(c.state.settings.prefs.mainDashboard.widgets.length,1);
});
test('offline demo retains its own dashboard across reload without mixing authenticated data',()=>{
 const c=fixture(true);c.loadLocalPrefs();assert.equal(c.state.settings.prefs.mainDashboard.schemaVersion,1);c.setPref('mainDesk','planning');assert.equal(c.stored.mainDashboard.schemaVersion,1);assert.equal(c.stored.mainDesk,'planning');
});
