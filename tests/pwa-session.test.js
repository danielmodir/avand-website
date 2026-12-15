const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const {webcrypto}=require('node:crypto');
function store(){const m=new Map();return{getItem:k=>m.get(k)||null,setItem:(k,v)=>m.set(k,String(v)),removeItem:k=>m.delete(k)}}
function app(backend,local=store(),session=store(),handler=async()=>({ok:true,status:200,text:async()=>'{"password":true}'}),locks){
 const c=vm.createContext({localStorage:local,sessionStorage:session,TOOJIBEE_CONFIG:{apiBase:'/api/v1',backend},
  navigator:{locks},document:{hidden:true,addEventListener(){}},addEventListener(){},setTimeout,clearTimeout,setInterval(){},
  FormData:class{},URL,crypto:webcrypto,location:{origin:'https://own.example',pathname:'/demo/',search:'',hash:''},history:{replaceState(){}},fetch:handler});c.window=c;
 for(const name of ['request-policy.js','api.js',...(backend==='php'?['api-php.js']:[])])vm.runInContext(fs.readFileSync('frontend/demo/js/services/'+name,'utf8'),c);
 return c;
}
const initial={user_id:'owner',access_token:'old',refresh_token:'refresh'};
for(const backend of ['django','php']){
 test(backend+' a corrupt old session does not disable persistent future sign-ins',async()=>{
  const local=store();local.setItem('toojibee_session','{broken');
  const c=app(backend,local,store(),async()=>({ok:true,status:200,text:async()=>JSON.stringify(initial)}));
  await c.Cloud.signIn('person@example.com','test-password');
  assert.equal(app(backend,local).Cloud.hasSession(),true);
 });
 test(backend+' migrates tab sign-in, survives a closed tab and explicitly signs out',async()=>{
  const local=store(),tab=store();tab.setItem('toojibee_session',JSON.stringify(initial));
  const a=app(backend,local,tab);assert.equal(a.Cloud.hasSession(),true);assert.equal(tab.getItem('toojibee_session'),null);
  const reopened=app(backend,local);assert.equal(reopened.Cloud.hasSession(),true);
  await reopened.Cloud.signOut();assert.equal(app(backend,local).Cloud.hasSession(),false);
 });
 for(const failure of ['offline','server','invalid'])test(backend+' '+failure+' refresh '+(failure==='invalid'?'clears':'retains')+' session',async()=>{
  const local=store();local.setItem('toojibee_session',JSON.stringify(initial));let expired=0;
  const c=app(backend,local,store(),async(url)=>{
   if(url.endsWith('/auth/refresh')){if(failure==='offline')throw Error('offline');return{ok:false,status:failure==='invalid'?401:503,text:async()=>'{}'}}
   return{ok:false,status:401,text:async()=>'{"error":"not_authenticated"}'};
  });c.Cloud.onSessionExpired=()=>expired++;
  await assert.rejects(c.Cloud.authProviders ? c.Cloud.googleCalendar() : Promise.reject(Error()));
  assert.equal(c.Cloud.hasSession(),failure!=='invalid');assert.equal(expired,failure==='invalid'?1:0);
 });
 test(backend+' two tabs rotate once using the origin lock',async()=>{
  const local=store();local.setItem('toojibee_session',JSON.stringify(initial));let count=0,tail=Promise.resolve();
  const locks={request:(name,options,work)=>{const job=tail.then(work);tail=job.catch(()=>{});return job;}};
  const handler=async(url,options)=>{
   if(url.endsWith('/auth/refresh')){count++;await new Promise(r=>setTimeout(r,20));return{ok:true,status:200,json:async()=>({...initial,access_token:'new',refresh_token:'new-refresh'})}}
   return options.headers.Authorization==='Bearer old'?{ok:false,status:401,text:async()=>'{}'}:{ok:true,status:200,text:async()=>'{"connected":false,"events":[]}'};
  };
  const a=app(backend,local,store(),handler,locks),b=app(backend,local,store(),handler,locks);
  await Promise.all([a.Cloud.googleCalendar(),b.Cloud.googleCalendar()]);assert.equal(count,1);
 });
 test(backend+' delayed sign-out cannot erase a newly signed-in session',async()=>{
  const local=store();local.setItem('toojibee_session',JSON.stringify(initial));let release;
  const c=app(backend,local,store(),async()=>new Promise(resolve=>{release=()=>resolve({ok:true,status:200,text:async()=>'{}'})}));
  const leaving=c.Cloud.signOut();
  for(let i=0;i<30&&!release;i++)await new Promise(setImmediate);
  assert.ok(release);
  local.setItem('toojibee_session',JSON.stringify({...initial,access_token:'new-login',session_instance:'new-login'}));
  release();await leaving;
  assert.equal(JSON.parse(local.getItem('toojibee_session')).session_instance,'new-login');
 });
}
test('OAuth can recover its short-lived verifier after web app process restart',async()=>{
 const local=store(),first=app('django',local);await first.Cloud.signInWithGoogle();
 let sent;const second=app('django',local,store(),async(url,options)=>{sent=JSON.parse(options.body);return{ok:true,status:200,text:async()=>JSON.stringify(initial)}});
 second.location.hash='#login_code=one-use-code';assert.equal(await second.Cloud.consumeOAuthRedirect(),true);
 assert.match(sent.verifier,/^[a-f0-9]{64}$/);assert.equal(local.getItem('toojibee-google-verifier'),null);
});
