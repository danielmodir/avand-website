const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'C:/Users/Top/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');

async function check(browser, width, language, theme) {
  const page = await browser.newPage({viewport:{width,height:800},reducedMotion:'reduce'});
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(process.env.DASHBOARD_TEST_URL || 'http://127.0.0.1:8873/demo/');
  await page.waitForFunction(()=>typeof MainDashboard!=='undefined'&&!document.querySelector('#app-splash'));
  await page.evaluate(({width,language,theme})=>{
    resetProfileSetup();
    setupDismissed.add(tourOwner());
    resetTours();
    shownTours.add(tourOwner()+':general');
    state.settings.language = language;
    state.settings.theme = theme;
    state.settings.prefs.profileAsDesk = width < 600;
    state.settings.prefs.mainDashboard = DashboardModel.defaults();
    state.menuPanelOpen = width >= 600;
    state.menuSubView = state.menuPanelOpen ? 'profile' : null;
    state.activeDesktopIndex = 0;
    render();
  },{width,language,theme});
  const before = await page.evaluate(()=>JSON.stringify({profile:state.profile,layout:state.settings.prefs.mainDashboard}));
  const visible = selector => page.locator(selector+':visible').first();
  await visible('[data-dash="edit"]').click();
  await visible('[data-dash="library"]').click();
  await visible('.dashboard-library').waitFor();
  await page.goBack();
  await visible('.dashboard-library').waitFor({state:'hidden'});
  await visible('[data-dash="reset-draft"]').click();
  await visible('#app-confirm-overlay').waitFor();
  await page.goBack();
  await visible('#app-confirm-overlay').waitFor({state:'hidden'});
  await visible('[data-dash="cancel"]').waitFor();
  await page.goBack();
  await visible('[data-dash="edit"]').waitFor();
  assert.equal(await page.evaluate(()=>JSON.stringify({profile:state.profile,layout:state.settings.prefs.mainDashboard})),before);
  assert.equal(await page.evaluate(()=>state.guest),false);
  await page.evaluate(()=>{state.menuPanelOpen=false;state.menuSubView=null;render();});

  for (const kind of ['task','habit','event']) {
    const title = 'Bounded '+kind;
    await page.evaluate(kind=>{
      openPopup(kind,null,null);
      Object.assign(formDraft,{date:dateKey(today),endDate:dateKey(addDays(today,2)),timeMode:'range',dateSelected:true});
      Object.assign(formDraft.recurrence,{mode:'interval',interval:2});
      Object.assign(formDraft.notification,{type:'time',time:'09:00'});
    },kind);
    await visible('#f-title').fill(title);
    await visible('#popup-submit').click();
    await page.waitForFunction(({kind,title})=>state[kind+'s'].some(item=>item.title===title),{kind,title});
    assert.deepEqual(await page.evaluate(({kind,title})=>{
      const item = state[kind+'s'].find(row=>row.title===title);
      const occurs = kind==='habit'?habitOccursOnDate:occursOnDate;
      return [0,1,2,4].map(offset=>{
        const day = addDays(today,offset);
        return [occurs(item,day),reminderSlots(day).some(slot=>slot.item.id===item.id)];
      });
    },{kind,title}),[[true,true],[false,false],[true,true],[false,false]]);
  }

  await page.evaluate(async ()=>{
    const date = dateKey(today);
    state.connections = [{id:'test-peer',status:'accepted',name:'Test peer'}];
    for (const kind of ['task','habit','event']) {
      await FriendActivity.create({clientId:'test-'+kind,friendId:'test-peer',kind,title:'Friend '+kind,date});
    }
    await FriendActivity.create({clientId:'test-undated',friendId:'test-peer',kind:'task',title:'Undated work',date:null});
    await FriendActivity.create({clientId:'test-future',friendId:'test-peer',kind:'task',title:'Upcoming work',date:dateKey(addDays(today,2))});
    state.groups.push({id:'test-group',name:'Test group',members:[],role:'reader',color:'#abcdef'});
    state.tasks.push({id:'group-task',groupId:'test-group',title:'Group task',date,done:false});
    state.events.push({id:'group-event',groupId:'test-group',title:'Group event',date});
    state.menuPanelOpen = true;
    state.menuSubView = 'friends';
    render();
  });
  await visible('[data-friend-peer="test-peer"]').click();
  const thread = await page.locator('#page-menu .friend-history').innerText();
  assert.ok(thread.includes('Undated work') && thread.includes('Upcoming work'));
  assert.ok(thread.indexOf('Friend task') < thread.indexOf('Upcoming work'));
  assert.ok(thread.indexOf('Upcoming work') < thread.indexOf('Undated work'));
  for (const kind of ['task','habit','event']) {
    const isEvent = kind === 'event';
    const opener = isEvent ? '#page-menu .friend-activity-card summary' : '#page-menu [data-action="view-item"][data-id="friend-test-'+kind+'"]';
    const action = '[data-action="shared-item-visibility"][data-type="'+kind+'"]';
    await visible(opener).click();
    await visible(action).click();
    assert.equal(await page.evaluate(kind=>FriendActivity.forDate(kind,dateKey(today)).some(item=>item.activityId==='test-'+kind),kind),false);
    assert.ok(await page.evaluate(kind=>FriendActivity.find(kind,'friend-test-'+kind),kind));
    await visible(opener).click();
    await visible(action).click();
    assert.equal(await page.evaluate(kind=>FriendActivity.forDate(kind,dateKey(today)).some(item=>item.activityId==='test-'+kind),kind),true);
  }
  await visible('#page-menu [data-action="view-item"][data-id="friend-test-habit"]').click();
  await visible('#add-popup [data-action="detail-item-status"][data-status="done"]').click();
  await page.waitForFunction(()=>FriendActivity.find('habit','friend-test-habit').completedDates.includes(dateKey(today)));
  await visible('#add-popup [data-action="close-popup"]').click();
  await page.evaluate(()=>openGroupView('test-group'));
  await visible('#group-view-overlay [data-action="view-item"][data-id="group-task"]').click();
  assert.equal(await page.locator('#add-popup [data-action="detail-item-delete"]').count(),0);
  await visible('#add-popup [data-action="shared-item-visibility"]').click();
  assert.equal(await page.evaluate(()=>sharedWorkspaceItems('task',today).some(item=>item.id==='group-task')),false);
  await visible('#group-view-overlay [data-action="view-item"][data-id="group-task"]').click();
  await visible('#add-popup [data-action="shared-item-visibility"]').click();
  assert.equal(await page.evaluate(()=>sharedWorkspaceItems('task',today).some(item=>item.id==='group-task')),true);
  await visible('#group-view-overlay [data-action="event-expand"][data-id="group-event"]').click();
  assert.equal(await page.locator('#group-view-overlay [data-action="delete-event"]').count(),0);
  await visible('#group-view-overlay [data-action="shared-item-visibility"]').click();
  assert.equal(await page.evaluate(()=>sharedWorkspaceItems('event',today).some(item=>item.id==='group-event')),false);
  assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('toojibee-shared-hidden:'+ (state.profile.userId || 'demo'))).includes('group-item:group-event')),true);
  await page.evaluate(()=>{groupById('test-group').admin=true;render();});
  assert.equal(await page.locator('#group-view-overlay [data-action="shared-item-visibility"]').count(),0);
  await visible('#group-view-overlay [data-action="delete-event"]').waitFor();
  assert.deepEqual(errors,[]);
  await page.close();
}

(async()=>{
  const browser = await chromium.launch({channel:'chrome',headless:true});
  try {
    await check(browser,360,'fa','dark');
    await check(browser,1280,'en','light');
    await check(browser,360,'en','light');
    await check(browser,1280,'fa','dark');
    console.log('Verified shared ordering and habit completion, bounded repeats and reminders, visibility, and dashboard Back.');
  } finally { await browser.close(); }
})().catch(error=>{console.error(error);process.exitCode=1;});
