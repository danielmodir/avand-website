const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const root=path.join(__dirname,'..'),read=file=>fs.readFileSync(path.join(root,file),'utf8');
function fixture(){
 const storage={};const c=vm.createContext({console,Date,Map,Set,JSON,clearTimeout(){},CSS:{escape:String},navigator:{onLine:true},
  window:{innerWidth:1280,addEventListener(){}},document:{activeElement:null,addEventListener(){},getElementById(){return {clientWidth:420};},querySelector(){return null;},querySelectorAll(){return [];}},getComputedStyle(){return {paddingLeft:'24px',paddingRight:'24px'};},
  state:{guest:false,profile:{userId:'alice'},settings:{prefs:{}},groups:[],activeDesktopIndex:0,menuPanelOpen:false},
  localStorage:{getItem:key=>storage[key]||null,setItem(key,value){storage[key]=value;},removeItem(key){delete storage[key];}},REAL_LOGIN_DISABLED:true,
  financeDisplayNumber:value=>String(value),pref:()=>false,saveLocalData(){},cloudSync(){},Cloud:{},render(){},escapeHtml:String,escapeAttr:String,t:String,lang:()=> 'en',dig:String,
  deskKeys:()=>['occasionsDesktop','planning','habitsDesktop','financeDesktop'],DashboardData:{get(){return {status:'empty'};}},itemsForDate:()=>({tasks:[],habits:[],events:[]})});
 vm.runInContext(read('frontend/demo/js/core/icons.js'),c);
 vm.runInContext(read('frontend/demo/js/core/dashboard-model.js')+';globalThis.model=DashboardModel;',c);
 vm.runInContext(read('frontend/demo/components/dashboard/dashboard.js')+';globalThis.dashboard=MainDashboard;',c);
 vm.runInContext(read('frontend/demo/js/core/profile-dashboard.js'),c);c.storage=storage;return c;
}
test('existing widget document and every device layout render in Profile without migration or duplication',()=>{
 const c=fixture(),doc=c.model.defaults(['W01','W06','W09']);doc.layouts.desktop=[{id:'W06',x:3,y:2,w:1,h:1}];doc.widgets[2].settings.hidden=true;c.state.settings.prefs.mainDashboard=doc;
 c.storage['tj-profile-widgets:alice']=JSON.stringify(['planning','financeDesktop']);const before=JSON.stringify(doc),html=c.renderProfileDashboard();
 assert.equal((html.match(/data-widget-id=/g)||[]).length,3);assert.equal(JSON.stringify(c.state.settings.prefs.mainDashboard),before);assert.doesNotMatch(html,/profile-widget-up/);
});
test('explicit legacy profile selection migrates once to source-backed widgets with sensitive content hidden',()=>{
 const c=fixture();c.storage['tj-profile-widgets:alice']=JSON.stringify(['planning','habitsDesktop','financeDesktop','occasionsDesktop']);c.renderProfileDashboard();
 const doc=c.state.settings.prefs.mainDashboard;assert.deepEqual(Array.from(doc.widgets,w=>w.type),['W06','W08','W09','W01']);assert.equal(doc.onboardingCompleted,true);
 c.storage['tj-profile-widgets:alice']=JSON.stringify(['periodDesktop']);const before=JSON.stringify(doc);c.renderProfileDashboard();assert.equal(JSON.stringify(c.state.settings.prefs.mainDashboard),before);
});
test('saved empty unified profile stays empty rather than reimporting old choices',()=>{
 const c=fixture(),doc=c.model.defaults([]);c.state.settings.prefs.mainDashboard=doc;c.storage['tj-profile-widgets:alice']=JSON.stringify(['planning']);c.renderProfileDashboard();assert.equal(c.state.settings.prefs.mainDashboard.widgets.length,0);
});
test('old dashboard startup preference opens Profile and no artificial workspace',()=>{
 const c=fixture();c.state.settings.prefs.mainDesk='dashboard';c.dashboard.restoreDefault();assert.equal(c.state.menuSubView,'profile');assert.equal(c.state.menuPanelOpen,true);assert.equal(c.state.activeDesktopIndex,0);
 c.state.menuPanelOpen=false;c.state.settings.prefs.mainDesk='profile';c.dashboard.restoreDefault();assert.equal(c.state.menuPanelOpen,true);
});
test('profile library opens the existing profile panel and retains every widget',()=>{
 const c=fixture();c.state.settings.prefs.mainDashboard=c.model.defaults(['W01']);c.dashboard.openLibrary('planning');assert.equal(c.state.menuSubView,'profile');assert.equal(c.state.menuPanelOpen,true);assert.equal(c.state.settings.prefs.mainDashboard.widgets.length,1);
});
test('source toggles use the same profile widget registry without creating a second selection',()=>{
 const c=fixture();c.state.settings.prefs.mainDashboard=c.model.defaults(['W01']);c.dashboard.toggleWidget('W06');assert.equal(c.state.settings.prefs.mainDashboard.widgets.length,2);c.dashboard.toggleWidget('W06');assert.equal(c.state.settings.prefs.mainDashboard.widgets.length,1);
});
test('widget drag handles are excluded from profile swipe-to-close gestures',()=>{
 const menu=read('frontend/demo/components/menu/menu.js');assert.match(menu,/const skip = t => t\.closest\('[^']*\.dashboard-editing/);
 const workspace=read('frontend/demo/components/workspace/workspace.js');assert.doesNotMatch(workspace,/keys\.push\('mainDashboardDesktop'\)|key === 'mainDashboardDesktop'/);
});
