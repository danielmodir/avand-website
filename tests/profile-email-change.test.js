const test=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const vm=require('node:vm');
const source=fs.readFileSync('frontend/demo/components/menu/menu.js','utf8');
function fixture(){
  const methods=source.slice(source.indexOf('function profileEmailForm('),source.indexOf('function profileDirty(){'));
  const fields={'profile-email':{value:'new@example.com'},'profile-email-code':{value:'123456'}};
  const c=vm.createContext({state:{profile:{email:'old@example.com',userId:'owner'}},
    profileEmailChange:{email:'new@example.com',sentTo:'',code:'',busy:false,error:'',notice:''},
    Cloud:{isConfigured:()=>true,hasSession:()=>true,requestEmailChange:async()=>({sent:true}),
      confirmEmailChange:async()=>({email:'new@example.com',email_verified:true})},
    document:{getElementById:id=>fields[id]},t:k=>k,escapeHtml:String,escapeAttr:String,authErrorMessage:e=>e.message,render(){}});
  vm.runInContext(methods,c);return c;
}
test('email form offers verification controls and never swaps the account on request alone',async()=>{
  const c=fixture();let html=c.profileEmailForm(c.state.profile);
  assert.match(html,/id="profile-email"/);assert.match(html,/id="profile-email-send"/);
  await c.sendProfileEmailCode();assert.equal(c.state.profile.email,'old@example.com');
  html=c.profileEmailForm(c.state.profile);assert.match(html,/id="profile-email-code"/);
  await c.confirmProfileEmailCode();assert.equal(c.state.profile.email,'new@example.com');
});
test('wrong OTP preserves original email and private session changes ignore late responses',async()=>{
  const c=fixture();c.profileEmailChange.sentTo='new@example.com';
  c.Cloud.confirmEmailChange=async()=>{throw new Error('invalid_code');};
  await c.confirmProfileEmailCode();assert.equal(c.state.profile.email,'old@example.com');
  assert.equal(c.profileEmailChange.error,'invalid_code');
  c.Cloud.confirmEmailChange=async()=>{c.state.profile={userId:'different-owner',email:'other@example.com'};return {email:'new@example.com'};};
  await c.confirmProfileEmailCode();assert.equal(c.state.profile.email,'other@example.com');
});
