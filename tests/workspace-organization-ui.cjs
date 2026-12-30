const assert = require('node:assert/strict');
const {chromium} = require(process.env.PLAYWRIGHT_MODULE || 'C:/Users/Top/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');

async function exerciseRegistration(browser){
  const page=await browser.newPage({viewport:{width:360,height:900}});
  const errors=[];
  page.on('pageerror',error=>errors.push(error.stack));
  const email='demo-signup@example.test', password='DemoSignup!823';
  const profile={version:1,public_id:'SIGNUP01',email,first_name:'',last_name:'',username:'demo_signup'};
  const settings={version:1,language:'fa',calendar_primary:'jalali',preferences:{}};
  const calls=[];
  const [inboxId,popupId,pushId]=[1,2,3].map(n=>String(n).padStart(32,'0'));
  const notices=[
    {id:inboxId,title:'Inbox only',popup:false,inbox:true},
    {id:popupId,title:'Popup only',popup:true,inbox:false},
    {id:pushId,title:'Notification only',popup:false,inbox:false},
  ].map(row=>({...row,body:'Test message',created_at:'2026-12-21',seen:false}));
  await page.addInitScript(()=>{
    Object.defineProperty(window,'TOOJIBEE_CONFIG',{get:()=>({apiBase:'/api-test',backend:'django'}),set:()=>{}});
  });
  await page.route('**/api-test/**',route=>{
    const request=route.request(),url=new URL(request.url()),path=url.pathname.slice('/api-test'.length);
    if(path==='/auth/register'){
      const body=request.postDataJSON();
      assert.equal(body.email,email);
      assert.equal(Object.hasOwn(body,'gender')||Object.hasOwn(body,'birth_date'),false);
      calls.push('register');
      return route.fulfill({json:{verify_required:true,email}});
    }
    if(path==='/auth/email/code'){
      assert.equal(request.postDataJSON().code,'234567');
      calls.push('verify');
      return route.fulfill({json:{access_token:'test-access',refresh_token:'test-refresh',user_id:'signup-test'}});
    }
    if(path==='/me')return route.fulfill({json:{profile,settings}});
    if(path==='/me/notices'){
      const id=url.searchParams.get('id');
      return route.fulfill({json:notices.filter(row=>id?row.id===id:row.inbox||row.popup&&!row.seen)});
    }
    if(path==='/me/notices/seen'){
      notices.forEach(row=>{if(request.postDataJSON().ids.includes(row.id))row.seen=true;});
      return route.fulfill({json:{ok:true}});
    }
    if(path==='/planning/sync')return route.fulfill({json:Object.fromEntries(['categories','task_occurrences','task_attachments','tasks','habit_logs','habits','events'].map(key=>[key,[]]))});
    if(path==='/me/settings'){
      Object.assign(settings,request.postDataJSON(),{version:2});
      return route.fulfill({json:settings});
    }
    return route.fulfill({status:404,json:{error:'fixture_not_available'}});
  });
  await page.goto(process.env.DASHBOARD_TEST_URL || 'http://127.0.0.1:8873/demo/');
  await page.locator('#app-splash').waitFor({state:'hidden',timeout:15000}).catch(error=>{
    throw new Error(`${error.message}\n${errors.join('\n')}`);
  });
  await page.evaluate(()=>openAuth('signup'));
  for(const [field,value] of Object.entries({username:'demo_signup',email,password,'password-confirm':password})){
    await page.locator('#auth-'+field).fill(value);
  }
  await page.locator('#auth-screen [data-action="auth-submit"]').click();
  await page.locator('#auth-code').waitFor();
  assert.equal(await page.locator('.profile-setup, #tour-root').count(),0);
  await page.locator('#auth-code').fill('234567');
  await page.locator('dialog.profile-setup[open]').waitFor();
  assert.equal(await page.locator('#tour-root').count(),0);
  assert.deepEqual(calls,['register','verify']);
  await page.evaluate(()=>saveProfileSetup(null));
  await page.locator('#tour-root').waitFor();
  await page.evaluate(()=>{endTour(true);return maybeShowNotice();});
  await page.locator('#notice-title').getByText('Popup only',{exact:true}).waitFor();
  await page.locator('[data-notice="ok"]').click();
  await page.evaluate(()=>openNoticeInbox());
  assert.deepEqual(await page.locator('.notice-card-head b').allTextContents(),['Inbox only']);
  await page.evaluate(id=>openNoticeFromPush(id),pushId);
  await page.locator('#notice-title').getByText('Notification only',{exact:true}).waitFor();
  await page.waitForFunction(()=>history.state?.toojibee==='team-notice');
  await page.evaluate(()=>history.back());
  await page.locator('#notice-overlay').waitFor({state:'detached'});
  await page.locator('.notice-card-head').getByText('Inbox only',{exact:true}).waitFor();
  await page.close();
}

async function exercisePhpOnboarding(browser,method){
  const page=await browser.newPage({viewport:{width:360,height:800},reducedMotion:'reduce'});
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  const email=method+'@example.test';
  const session={access_token:'test-access',refresh_token:'test-refresh',user_id:'php-'+method};
  const calls=[];
  let document={version:0,data:{}};
  const me={display_id:method==='google'?'GOOGLE01':'EMAIL001',email,username:'php_user',
    ...(method==='google'?{gender:'female',birth_date:'1996-04-04'}:{})};
  await page.addInitScript(({method})=>{
    Object.defineProperty(window,'TOOJIBEE_CONFIG',{get:()=>({apiBase:'/api-test',backend:'php'}),set:()=>{}});
    if(localStorage.getItem('onboarding-fixture'))return;
    localStorage.setItem('onboarding-fixture','1');
    const prefs={setupCompleted:true,guide2026General:true,setupGoals:'finance',setupReferral:'friends'};
    localStorage.setItem('toojibee-prefs',JSON.stringify(prefs));
    if(method==='google'){
      const tasks=[{id:'offline-test',title:'Saved offline',date:'2026-12-26',recurrence:{mode:null}}];
      localStorage.setItem('toojibee-local-data-v1',JSON.stringify({v:1,tasks,settings:{prefs}}));
      localStorage.setItem('toojibee-google-verifier',JSON.stringify({verifier:'fixture-verifier',expires:Date.now()+60000}));
    }
  },{method});
  await page.route('**/api-test/**',route=>{
    const request=route.request(),path=new URL(request.url()).pathname.slice('/api-test'.length);
    if(path==='/auth/register'){
      assert.equal(request.postDataJSON().email,email);
      calls.push('register');
      return route.fulfill({json:{verify_required:true,email}});
    }
    if(path==='/auth/email/code'){
      assert.equal(request.postDataJSON().code,'234567');
      calls.push('verify');
      return route.fulfill({json:session});
    }
    if(path==='/auth/google/exchange'){
      assert.deepEqual(request.postDataJSON(),{code:'fixture-google',verifier:'fixture-verifier'});
      calls.push('google');
      return route.fulfill({json:session});
    }
    if(path==='/me'){
      if(request.method()==='PATCH')Object.assign(me,request.postDataJSON());
      return route.fulfill({json:me});
    }
    if(path==='/sync'){
      if(request.method()==='PUT')document={version:document.version+1,data:request.postDataJSON().data};
      return route.fulfill({json:document});
    }
    if(path==='/me/notices')return route.fulfill({json:[]});
    if(path==='/auth/providers')return route.fulfill({json:{google:true}});
    return route.fulfill({status:404,json:{error:'fixture_not_available'}});
  });
  const url=process.env.DASHBOARD_TEST_URL || 'http://127.0.0.1:8873/demo/';
  await page.goto(url+(method==='google'?'#login_code=fixture-google':''));
  await page.locator('#app-splash').waitFor({state:'hidden',timeout:15000});
  if(method==='email'){
    await page.evaluate(()=>openAuth('signup'));
    for(const [field,value] of Object.entries({username:'php_user',email,password:'ExampleTest!28','password-confirm':'ExampleTest!28'})){
      await page.locator('#auth-'+field).fill(value);
    }
    await page.locator('#auth-screen [data-action="auth-submit"]').click();
    await page.locator('#auth-code').waitFor();
    assert.equal(await page.locator('dialog.profile-setup[open], #tour-root').count(),0);
    await page.locator('#auth-code').fill('234567');
  }
  await page.locator('dialog.profile-setup[open]').waitFor({timeout:8000});
  assert.equal(await page.locator('#tour-root').count(),0);
  assert.deepEqual(calls,method==='google'?['google']:['register','verify']);
  const flags=await page.evaluate(()=>['setupCompleted','setupGoals','setupReferral','guide2026General'].map(key=>state.settings.prefs[key]));
  assert.deepEqual(flags,[undefined,undefined,undefined,undefined]);
  if(method==='google')assert.equal(await page.evaluate(()=>state.tasks.some(row=>row.id==='offline-test')),true);
  const setup=page.locator('dialog.profile-setup');
  const activeQuestion=setup.locator('[data-setup-question]:visible');
  if(method==='email'){
    assert.equal(await activeQuestion.getAttribute('data-setup-question'),'gender');
    await setup.locator('[data-setup-gender="female"]').click();
    await setup.locator('button[type=submit]').click();
    assert.equal(await activeQuestion.getAttribute('data-setup-question'),'birthDate');
    await setup.locator('button[type=submit]').click();
  }
  assert.equal(await activeQuestion.getAttribute('data-setup-question'),'referral');
  await setup.locator('button.tj-select').click();
  await setup.locator('button.tj-option').filter({hasText:/^(Friends|دوستان)$/}).click();
  await setup.locator('button[type=submit]').click();
  assert.equal(await activeQuestion.getAttribute('data-setup-question'),'goals');
  await setup.locator('[data-setup-goal="finance"]').click();
  await setup.locator('[data-setup-skip]').click();
  await page.locator('#tour-root').waitFor({timeout:5000});
  await page.evaluate(()=>endTour(true));
  await page.waitForResponse(response=>response.url().endsWith('/api-test/sync')&&response.request().method()==='PUT'&&
    response.request().postDataJSON().data.settings.prefs?.guide2026General===true,{timeout:8000});
  assert.equal(document.data.settings.prefs.setupCompleted,true);
  assert.equal(document.data.settings.prefs.setupReferral,'friends');
  assert.equal(document.data.settings.prefs.setupGoals,'finance');
  assert.equal(me.gender,'female');
  assert.equal(document.data.settings.prefs.guide2026General,true);
  assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('toojibee-prefs')).guide2026General),undefined);
  await page.reload();
  await page.locator('#app-splash').waitFor({state:'hidden',timeout:15000});
  if(method==='email'){
    await activeQuestion.waitFor();
    assert.deepEqual(await setup.locator('[data-setup-question]').evaluateAll(nodes=>nodes.map(node=>node.dataset.setupQuestion)),['birthDate']);
    await setup.locator('[data-setup-skip]').click();
    await setup.waitFor({state:'detached'});
  }
  assert.equal(await page.evaluate(()=>profileSetupNeeded()||!!pendingTour()),false);
  assert.equal(await page.locator('dialog.profile-setup[open], #tour-root').count(),0);
  assert.deepEqual(errors,[]);
  await page.close();
}

async function exercise(browser,width,language,theme){
  const page = await browser.newPage({viewport:{width,height:900},reducedMotion:'reduce'});
  const errors = [];
  page.on('pageerror',error=>errors.push(error.message));
  await page.goto(process.env.DASHBOARD_TEST_URL || 'http://127.0.0.1:8873/demo/');
  await page.locator('#device').waitFor();
  await page.locator('dialog.profile-setup[open]').waitFor();
  assert.equal(await page.locator('#tour-root').count(),0);
  await page.evaluate(()=>saveProfileSetup(null));
  await page.locator('#tour-root').waitFor();
  await page.evaluate(()=>endTour(true));
  await page.evaluate(({language,theme})=>{
    state.settings.language=language;state.settings.theme=theme;state.settings.calendarSystem='gregorian';
    Object.assign(state.settings.prefs,{planningDeskEnabled:true,habitsDeskEnabled:true,planningShowCompleted:true,habitsShowCompleted:true});
    state.homeDate=new Date(today);
    state.activeDesktopIndex=deskKeys().indexOf('planning');
    render();
  },{language,theme});
  const planning = page.locator('.desktop-pane[data-desk="planning"]');
  const habits = page.locator('.desktop-pane[data-desk="habitsDesktop"]');
  await page.emulateMedia({reducedMotion:'no-preference'});
  await page.evaluate(()=>openPopup('task',null,null));
  const priority=page.locator('#f-priority + .tj-select');
  await priority.click();
  const priorityMenu=page.locator('.popup-select-menu');
  assert.equal(await priorityMenu.evaluate(node=>getComputedStyle(node).animationName),'popup-select-in');
  assert.equal(await priority.evaluate(node=>Math.abs(node.getBoundingClientRect().width-node.parentElement.clientWidth)<2),true);
  assert.equal(await priority.evaluate(node=>node.getBoundingClientRect().height>=38),true);
  const category=page.locator('#f-category');
  const [categoryBox,priorityBox]=await Promise.all([category.boundingBox(),priority.boundingBox()]);
  assert.ok(Math.abs(categoryBox.y-priorityBox.y)<2 && Math.abs(categoryBox.width-priorityBox.width)<2);
  assert.equal(categoryBox.x>priorityBox.x,language==='fa');
  assert.equal(await priorityMenu.locator('[data-i="0"]').evaluate(node=>node.getBoundingClientRect().height<36),true);
  assert.equal(await page.locator('#add-popup .pop-submit-bar').evaluate(node=>getComputedStyle(node).backgroundColor),'rgba(0, 0, 0, 0)');
  await priorityMenu.locator('[data-i="0"]').click();
  assert.equal(await page.locator('#f-priority').inputValue(),'1');
  await priorityMenu.waitFor({state:'detached'});
  await page.locator('#add-popup [data-sub="repeat"]').click();
  await page.getByRole('radio',{name:language==='fa'?'هفتگی':'Weekly'}).check();
  assert.equal(await page.locator('.repeat-mode-options input:checked').inputValue(),'weekdays');
  assert.equal(await page.locator('.weekday-picker button').count(),7);
  await page.evaluate(()=>closePopup());
  await page.emulateMedia({reducedMotion:'reduce'});
  const pickDate = async locator=>{
    await locator.click();
    assert.equal(await page.locator('[data-dp="manual"]').count(),0);
  };
  const submitRange = async (start,end)=>{
    await page.locator(`[data-dp-date="${start.replaceAll('/','-')}"]`).click();
    await page.locator('[data-dp-range-end]').fill(end);
    await page.locator('[data-dp="done"]').click();
  };
  const range = await page.evaluate(()=>[0,2].map(n=>dateKey(addDays(today,n)).replaceAll('-','/')));
  const addCategory = async name=>{
    await page.locator('#f-category').click();
    await page.locator('[data-category-add]').click();
    const input=page.locator('.workspace-category-menu #popup-category-name');
    await input.fill(name);
    await input.press('Enter');
    await page.waitForFunction(value=>document.getElementById('popup-category-value')?.textContent===value,name,{timeout:5000});
    assert.equal(await page.evaluate(name=>workspaceCategories(state.popupType).includes(name),name),false);
  };
  const addItem = async (kind,title,category,dates,createCategory=false)=>{
    await page.evaluate(kind=>openPopup(kind,null,null),kind);
    await page.locator('#f-title').fill(title);
    if(createCategory) await addCategory(category);
    else if(category){
      await page.locator('#f-category').click();
      await page.getByRole('option',{name:category,exact:true}).click();
    }
    if(dates){
      await pickDate(page.locator('#add-popup [data-sub="calendar"]'));
      await submitRange(...dates);
      assert.equal(await page.evaluate(()=>dp===null),true);
    }
    await page.locator('#popup-submit').click();
    const item=await page.waitForFunction(({kind,title})=>state[kind+'s'].find(row=>row.title===title)?.id,{kind,title},{timeout:5000});
    return item.jsonValue();
  };
  assert.equal(await page.locator('[data-action="workspace-new-category"]').count(),0);
  const first = await addItem('task','First item','First',null,true);
  await page.evaluate(()=>openPopup('task',null,null));
  await page.locator('#add-popup.show').waitFor();
  await addCategory('Unsaved');
  await page.evaluate(()=>closePopup());
  assert.equal(await page.evaluate(()=>workspaceCategories('task').includes('Unsaved')),false);
  const secondOwner=await addItem('task','Second category item','Second',null,true);
  const second = await addItem('task','Second item','First');
  const dateTask = await addItem('task','Date range task','',range);
  assert.equal(await page.evaluate(id=>state.tasks.find(row=>row.id===id).timeMode,dateTask),'range');

  const row = id=>planning.locator('[data-select-type="task"][data-select-id="'+id+'"]');
  const drag = async (from,to,touch=false)=> {
    await to.scrollIntoViewIfNeeded();
    const box=await from.locator('.task-title-wrap').boundingBox();
    const target=await to.boundingBox();
    assert.ok(box && target);
    const x=box.x+box.width/2,y=box.y+box.height/2,dx=target.x+target.width/2-x,dy=target.y+4-y;
    const cdp=touch?await page.context().newCDPSession(page):null;
    if(cdp){
      await cdp.send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:1});
      await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
    }else{
      await page.mouse.move(x,y);
      await page.mouse.down();
    }
    await page.waitForTimeout(510);
    assert.equal(await page.locator('.workspace-drag-preview').count(),1);
    if(cdp){
      for(let i=1;i<=8;i++)await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x+dx*i/8,y:y+dy*i/8}]});
      if(await to.getAttribute('data-select-id')===first)await planning.locator('.swipe-wrap[style*="--workspace-row-shift"]').first().waitFor();
      await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
      await cdp.send('Emulation.setTouchEmulationEnabled',{enabled:false});
    }else{
      await page.mouse.move(x+dx,y+dy,{steps:10});
      if(await to.getAttribute('data-select-id')===first)await planning.locator('.swipe-wrap[style*="--workspace-row-shift"]').first().waitFor();
      await page.mouse.up();
    }
  };
  await drag(row(second),row(first),width<600);
  const firstCategory = planning.locator('[data-workspace-category="First"] [data-select-type="task"]');
  assert.equal(await firstCategory.first().getAttribute('data-select-id'),second);
  await drag(row(second),planning.locator('[data-workspace-category="Second"] .section-title'));
  await page.locator('#app-confirm-overlay [data-ok="0"]').click();
  assert.equal(await firstCategory.first().getAttribute('data-select-id'),second);
  await drag(row(second),planning.locator('[data-workspace-category="Second"] .section-title'));
  await page.locator('#app-confirm-overlay [data-ok="1"]').click();
  assert.equal(await row(second).evaluate(node=>node.closest('[data-workspace-drop]').dataset.workspaceCategory),'Second');
  await page.evaluate(()=>{
    state.groups.push({id:'group-on-test',name:'Shared work',members:[],role:'reader',color:'#abcdef'});
    state.tasks.push({id:'shared-drop-test',groupId:'group-on-test',title:'Shared work',date:dateKey(today),recurrence:{mode:null},done:false});
    render();
  });
  await drag(row(second),planning.locator('.shared-workspace-section [data-select-id="shared-drop-test"]'));
  assert.equal(await page.locator('#app-confirm-overlay').count(),0);
  assert.equal(await page.evaluate(id=>state.tasks.find(task=>task.id===id).category,second),'Second');
  const deleteCategory=async (pane,name,choice)=>{
    await pane.locator(`[data-workspace-category="${name}"] [data-action="workspace-delete-category"]`).click();
    const dialog=page.locator('#app-confirm-overlay');
    assert.equal(await dialog.locator('[data-ok]').count(),3);
    await dialog.locator(`[data-ok="${choice}"]`).click();
  };
  await deleteCategory(planning,'Second','0');
  assert.equal(await page.evaluate(()=>workspaceCategories('task').includes('Second')),true);
  await deleteCategory(planning,'Second','alternate');
  assert.equal(await page.evaluate(id=>state.tasks.find(task=>task.id===id).category,secondOwner),'');
  const disposable=await addItem('task','Disposable category item','Disposable',null,true);
  await deleteCategory(planning,'Disposable','1');
  assert.equal(await page.evaluate(id=>state.tasks.some(task=>task.id===id),disposable),false);

  const rollover=await page.evaluate(id=>{
    const task=state.tasks.find(row=>row.id===id);
    const start=new Date(today);
    today.setTime(addDays(start,1).getTime());
    const moved=occursOnDate(task,today)&&!occursOnDate(task,start);
    setTaskStatusOn(task,dateKey(today),'done');
    const completed=new Date(today);
    today.setTime(addDays(start,2).getTime());
    const stops=!occursOnDate(task,today)&&occursOnDate(task,completed);
    today.setTime(start.getTime());
    return [task.carryOver,moved,stops];
  },first);
  assert.deepEqual(rollover,[true,true,true]);
  // Keep the remaining date checks centered on the current calendar day.
  await page.evaluate(id=>{setTaskStatusOn(findItem('task',id),dateKey(today),null);render();},first);
  assert.equal(await page.locator('.workspace-calendar-range, [data-action="workspace-date-range"]').count(),0);
  assert.equal(await page.evaluate(()=>dp===null),true);
  await page.evaluate(()=>{
    document.querySelector('.desktop-pane[data-desk="planning"]').scrollTop=0;
    setCalDensity('full',{animate:false});
  });
  const calendar=page.locator(width<960?'#home-cal-grid':'#cal-month-grid');
  const endCell=calendar.locator(`[data-date="${range[1].replaceAll('/','-')}"]`);
  const startCell=calendar.locator(`[data-date="${range[0].replaceAll('/','-')}"]`);
  const checkRangeStyle=async()=>{
    await page.waitForFunction(({id,date})=>document.querySelector(`#${id} [data-date="${date}"]`)?.classList.contains('selected'),
      {id:width<960?'home-cal-grid':'cal-month-grid',date:range[0].replaceAll('/','-')},{timeout:2000});
    assert.match(await startCell.getAttribute('class'),/\bselected\b/);
    assert.match(await endCell.getAttribute('class'),/\bselected\b/);
    assert.equal(await calendar.locator('.calendar-range-between').count(),1);
    assert.equal(await calendar.locator('.selected').count(),2);
  };
  await endCell.scrollIntoViewIfNeeded();
  const a=await endCell.boundingBox(),b=await startCell.boundingBox();
  const x=a.x+a.width/2,y=a.y+a.height/2,dx=b.x+b.width/2-x,dy=b.y+b.height/2-y;
  if(width<600){
    const cdp=await page.context().newCDPSession(page);
    await cdp.send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:1});
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
    await page.waitForTimeout(510);
    for(let i=1;i<=8;i++)await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x+dx*i/8,y:y+dy*i/8}]});
    await checkRangeStyle();
    await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    await cdp.send('Emulation.setTouchEmulationEnabled',{enabled:false});
  }else{
    await page.mouse.move(x,y);
    await page.mouse.down();
    await page.waitForTimeout(510);
    await page.mouse.move(x+dx,y+dy,{steps:8});
    await checkRangeStyle();
    await page.mouse.up();
  }
  await checkRangeStyle();
  assert.equal(await planning.locator('[data-workspace-day]').count(),3);
  assert.equal(await planning.locator('[data-select-type="task"][data-select-id="'+dateTask+'"]').count(),3);
  await page.evaluate(()=>{state.activeDesktopIndex=deskKeys().indexOf('habitsDesktop');render();});
  const habit = await addItem('habit','Habit per day','Routine',range,true);
  const dayRows=habits.locator('[data-workspace-day] [data-select-type="habit"][data-select-id="'+habit+'"]');
  assert.equal(await dayRows.count(),3);
  assert.equal(new Set(await dayRows.locator('.checkbox').evaluateAll(rows=>rows.map(row=>row.dataset.date))).size,3);
  await page.reload();
  await page.waitForFunction(id=>state.habits.some(row=>row.id===id),habit);
  assert.equal(await page.evaluate(id=>state.habits.find(row=>row.id===id).category,habit),'Routine');
  assert.deepEqual(errors,[]);
  await page.close();
}

(async()=>{
  const browser=await chromium.launch({channel:'chrome',headless:true});
  try{
    await exerciseRegistration(browser);
    await exercisePhpOnboarding(browser,'email');
    await exercisePhpOnboarding(browser,'google');
    await exercise(browser,360,'fa','dark');
    await exercise(browser,1280,'en','light');
    console.log('Verified onboarding, rollover, date ranges, categories, and drag-and-drop on mobile and desktop.');
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
