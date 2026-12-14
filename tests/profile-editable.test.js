const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const menu=fs.readFileSync('frontend/demo/components/menu/menu.js','utf8');
test('birth date stays editable after signup while gender remains a locked field',()=>{
  const render=menu.slice(menu.indexOf('function renderProfileEditPage(){'),menu.indexOf('function friendRowActions('));
  const c=vm.createContext({state:{profile:{dob:'1995-05-20',gender:'male',firstName:'Sara',username:'sara',email:'a@example.com'}},
    ensureProfileDraft:()=>({}),profileDirty:()=>false,usernameCheck:{state:''},subHeader:()=>'',
    t:k=>k,escapeHtml:String,escapeAttr:String,initials:()=>'',dobLabel:()=> '1995/05/20',
    Cloud:{isConfigured:()=>false},profileEmailForm:()=>''});
  vm.runInContext(render,c);
  const html=c.renderProfileEditPage();
  assert.match(html,/id="profile-dob-btn"/);
  assert.doesNotMatch(html,/id="profile-gender-select"/);
  assert.doesNotMatch(html,/dateOfBirth<\/span>/);
  assert.doesNotMatch(html,/setOnceHint/);
});
test('PHP profile client sends changed birthday after an existing birthday',async()=>{
  const source=fs.readFileSync('frontend/demo/js/services/api-php.js','utf8');
  const save=source.slice(source.indexOf('  function saveProfile(p)'),source.indexOf('  // Deletions this session'));
  let body;
  const c=vm.createContext({schedulePush(){},server:{username:'sara',gender:'male',dob:'1995-05-20'},
    hasSession:()=>true,lastMe:{},request:async(method,url,b)=>{body=b;return{username:'sara',gender:'male',birth_date:b.birth_date};}});
  vm.runInContext(save,c);
  await c.saveProfile({username:'sara',gender:'male',dob:'2001-01-01',firstName:'Updated',lastName:'Name'});
  assert.equal(body.birth_date,'2001-01-01');
  assert.equal(body.first_name,'Updated');
  assert.equal(body.last_name,'Name');
  assert.equal(body.gender,undefined);
});
test('offline birthday saves need no set-once confirmation and saved gender cannot change',async()=>{
  const save=menu.slice(menu.indexOf('function saveProfileDraft(){'),menu.indexOf('function wireMenuInteractivity(){'));
  let confirms=0, saves=0;
  const c=vm.createContext({state:{profile:{dob:'1995-05-20',gender:'male',username:'sara'}},
    profileSaves:new Set(),profileDraft:{dob:'2001-01-01',gender:'male',username:'sara'},profileDirty:()=>true,
    USERNAME_RE:/^[a-z0-9_]+$/,PROFILE_DRAFT_FIELDS:['dob','gender','username'],
    REAL_LOGIN_DISABLED:true,scheduleLocalSave:()=>saves++,confirm:()=>{confirms++;return true;},
    document:{getElementById:()=>null},t:k=>k,showToast(){},syncProfileName(){},render(){}});
  vm.runInContext(save,c); c.saveProfileDraft(); await new Promise(setImmediate);
  assert.equal(c.state.profile.dob,'2001-01-01'); assert.equal(confirms,0); assert.equal(saves,1);
  c.profileDraft={dob:'2001-01-01',gender:'female',username:'sara'};
  c.saveProfileDraft();
  assert.equal(c.state.profile.gender,'male'); assert.equal(saves,1);
});
