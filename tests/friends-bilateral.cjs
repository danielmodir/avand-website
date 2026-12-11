const {chromium}=require(process.env.APPDATA+'/npm/node_modules/@playwright/cli/node_modules/playwright');
(async()=>{const browser=await chromium.launch({channel:'chrome',headless:true});try{
 const p=await browser.newPage({viewport:{width:360,height:800}}),errors=[],external=[];
 p.on('pageerror',e=>errors.push(e.message));p.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith('http://127.0.0.1:8742/'))external.push(r.url())});
 await p.goto('http://127.0.0.1:8742/demo/?examples=1');await p.waitForFunction(()=>localStorage.getItem('examples-ready-v1')==='1');
 await p.evaluate(()=>{state.menuPanelOpen=true;state.menuSubView='friends';render()});
 await p.locator('[data-friend-tab=groups]').click();if(!await p.locator('.friends-view').evaluate(e=>e.dataset.groups==='true'))throw Error('groups tab failed');
 
 await p.locator('[data-friend-tab=people]').click();if(await p.locator('.friends-view').getAttribute('data-groups')!=='false')throw Error('people tab failed');
 await p.evaluate(async()=>{window.testSender=state.profile.userId||'demo';window.testConnections=state.connections;window.testPeer=state.connections[0];window.testBase=FinanceDesk.dashboardSnapshot({debts:true});window.testDebt=await FriendActivity.create({clientId:'browser-split',friendId:testPeer.id,kind:'debt',title:'Lunch split',amount:250000});});
 if(await p.evaluate(()=>FinanceDesk.dashboardSnapshot({debts:true}).receivable)!==await p.evaluate(()=>testBase.receivable))throw Error('pending changed finance');
 await p.evaluate(()=>{state.profile.userId=testPeer.id;state.connections=[{id:testSender,name:'Sender',status:'accepted'}];friendThread={friendId:testSender,kind:null,title:'',date:'',amount:'',busy:false,clientId:uid()};state.menuSubView='friend-thread';render()});
 await p.locator('[data-debt-decision=accept]').click();await p.waitForFunction(()=>FriendActivity.list().some(r=>r.id==='browser-split'&&r.debtStatus==='accepted'));
 if(await p.evaluate(()=>FriendActivity.localFinanceRows()[0].kind)!=='debt')throw Error('recipient debt absent');
 await p.evaluate(()=>{state.profile.userId=testSender;state.connections=testConnections;state.menuPanelOpen=false;state.activeDesktopIndex=deskKeys().indexOf('financeDesktop');render()});
 await p.waitForTimeout(1000);await p.evaluate(()=>FinanceDesk.unlock());await p.waitForFunction(()=>FinanceDesk.dashboardSnapshot({}).status!=='restricted');if(await p.evaluate(()=>FinanceDesk.dashboardSnapshot({debts:true}).receivable)!==await p.evaluate(()=>testBase.receivable+250000))throw Error('sender receivable absent');
 await p.evaluate(()=>FinanceDesk.chooseEntry('debt'));if(await p.locator('#finance-entry-person').evaluate(e=>e.tagName)!=='SELECT')throw Error('person is free text');
 await p.locator('#finance-entry-person').selectOption({index:1});await p.locator('#finance-entry-subject').fill('Browser debt request');await p.locator('#finance-entry-amount').fill('125000');await p.locator('#finance-entry-form [type=submit]').click();await p.waitForFunction(()=>FriendActivity.list().some(r=>r.title==='Browser debt request'&&r.debtStatus==='pending'&&r.debtDirection==='sender'));
 await p.evaluate(()=>{state.menuPanelOpen=true;state.menuSubView='friend-thread';friendThread={friendId:testPeer.id,kind:'debt',title:'',date:'',amount:'',busy:false,clientId:uid()};render()});await p.locator('#friend-compose textarea').fill('Browser split request');await p.locator('#friend-compose [name=amount]').fill('50000');await p.locator('#friend-compose [type=submit]').click();await p.waitForFunction(()=>FriendActivity.list().some(r=>r.title==='Browser split request'&&r.debtStatus==='pending'));
 
 await p.evaluate(()=>FinanceDesk.closeEntryDialog());
 for(const width of [360,1280])for(const locale of ['fa','en'])for(const theme of ['dark','light']){
 await p.setViewportSize({width,height:800});await p.evaluate(({locale,theme})=>{state.lang=locale;AppThemes.apply('sustainable-tangerine',theme);state.menuPanelOpen=true;state.menuSubView='friends';render()}, {locale,theme});
 await p.locator('[data-friend-tab=groups]').click();if(await p.locator('.friends-track>section').last().getAttribute('inert')!==null)throw Error('active group inert');
 await p.locator('[data-friend-tab=people]').click();if(await p.locator('.friends-track>section').first().getAttribute('inert')!==null)throw Error('active people inert');
 }
 if(errors.length||external.length)throw Error(JSON.stringify({errors,external}));console.log(JSON.stringify({tabs:true,approval:true,pendingExcluded:true,registeredPersonSelect:true,widths:[360,1280],languages:['fa','en'],themes:['light','dark'],errors,external}));
 }finally{await browser.close()}})().catch(e=>{console.error(e);process.exit(1)});


