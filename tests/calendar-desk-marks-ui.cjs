const assert = require('node:assert/strict');
const {chromium} = require(process.env.PLAYWRIGHT_MODULE || 'C:/Users/Top/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');

async function exercise(browser,width,language,theme){
  const page=await browser.newPage({viewport:{width,height:900},reducedMotion:'reduce'});
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  await page.goto(process.env.DASHBOARD_TEST_URL || 'http://127.0.0.1:8873/demo/');
  await page.locator('#app-splash').waitFor({state:'hidden',timeout:15000}).catch(error=>{
    throw new Error(`${error.message}\n${errors.join('\n')}`);
  });
  await page.evaluate(()=>loadOccasionsData());
  const key=await page.evaluate(({language,theme})=>{
    resetProfileSetup();setupDismissed.add(tourOwner());resetTours();shownTours.add(tourOwner()+':general');
    state.settings.language=language;state.settings.theme=theme;
    Object.assign(state.settings.prefs,{
      occasionsEnabled:true,planningDeskEnabled:true,habitsDeskEnabled:true,financeDeskEnabled:true,
      periodDeskEnabled:true,periodCalendarMode:'always',habitsShowCompleted:true,calendarItemRings:true,
      eventOccasionOptions:{birthday:{bookmark:true}}
    });
    const date=dateKey(today),recurrence={mode:null};
    state.homeDate=state.calCursor=new Date(today);
    state.tasks=['Read','Write'].map((title,i)=>({id:'job-'+i,title,date,recurrence,subtasks:[]}));
    state.events=[{id:'birthday',title:'Birthday',date,kind:'birthday',recurrence}];
    state.habits=['Walk','Stretch'].map((title,i)=>({id:'habit-'+i,title,startDate:date,recurrence,completedDates:i===0?[date]:[]}));
    state.profile.gender='female';
    Object.assign(state.period,{enabled:true,step:'done',lastStart:date,cycleLength:28,periodLength:5,discreet:false});
    state.activeDesktopIndex=deskKeys().indexOf('occasionsDesktop');
    render();applyAppearance();
    return date;
  },{language,theme});
  const cell=page.locator(`#${width<960?'home-cal-grid':'cal-month-grid'} .day-cell[data-date="${key}"]`);
  const calendarNode=await cell.elementHandle();
  const switchDesk=async key=>{
    await page.locator(`#desktop-dots [data-key="${key}"]`).click();
    assert.equal(await page.locator('#device').getAttribute('data-calendar-desk'),key);
  };
  const visible=selector=>cell.locator(selector).isVisible();
  const phaseOpacity=()=>cell.evaluate(node=>getComputedStyle(node,'::after').opacity);
  await switchDesk('occasionsDesktop');
  await cell.locator('.bday-cake').waitFor();
  await cell.locator('.calendar-occasion-bookmark').waitFor();
  assert.equal(await visible('.calendar-item-rings'),false);
  assert.equal(await visible('.calendar-habit-progress svg'),false);
  assert.equal(await phaseOpacity(),'0');

  await switchDesk('planning');
  assert.equal(await visible('.bday-cake'),false);
  assert.equal(await visible('.calendar-occasion-bookmark'),false);
  assert.equal(await visible('.calendar-item-rings'),true);
  assert.equal(await cell.locator('.calendar-item-rings circle').count(),2);
  assert.equal(await phaseOpacity(),'0');

  await switchDesk('habitsDesktop');
  const progress=cell.locator('.calendar-habit-value');
  assert.equal(await progress.isVisible(),true);
  assert.equal(await progress.getAttribute('stroke-dasharray'),'50 100');
  assert.equal(await progress.evaluate(node=>getComputedStyle(node).strokeWidth),'3.2px');
  assert.equal(await cell.locator('.calendar-habit-progress circle').count(),1);
  assert.equal(await visible('.calendar-item-rings'),false);
  assert.equal(await visible('.bday-cake'),false);
  assert.equal(await cell.evaluate((node,initial)=>node===initial,calendarNode),true);
  await page.locator('.desktop-pane[data-desk="habitsDesktop"] [data-action="toggle-habit"][data-id="habit-1"]').click();
  assert.equal(await progress.getAttribute('stroke-dasharray'),'100 100');
  assert.equal(await cell.evaluate((node,initial)=>node===initial,calendarNode),true);
  await page.locator('.desktop-pane[data-desk="habitsDesktop"] [data-action="toggle-habit"][data-id="habit-1"]').click();
  await page.locator('.desktop-pane[data-desk="habitsDesktop"] [data-action="toggle-habit"][data-id="habit-0"]').click();
  assert.equal(await cell.locator('.calendar-habit-progress circle').count(),0);

  await switchDesk('periodDesktop');
  assert.equal(await phaseOpacity(),'1');
  assert.equal(await visible('.calendar-habit-progress svg'),false);
  assert.equal(await page.evaluate(()=>renderPeriodSettings().includes('value="always"')),false);
  await switchDesk('financeDesktop');
  assert.equal(await phaseOpacity(),'0');
  assert.equal(await visible('.bday-cake'),false);
  assert.equal(await visible('.calendar-item-rings'),false);
  assert.deepEqual(errors,[]);
  await page.close();
}

(async()=>{
  const browser=await chromium.launch({channel:'chrome',headless:true});
  try{
    await exercise(browser,360,'fa','dark');
    await exercise(browser,1280,'en','light');
    console.log('Verified calendar marks by workspace and live habit progress on mobile and desktop.');
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
