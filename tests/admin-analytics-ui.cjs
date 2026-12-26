const assert = require('node:assert/strict');
const path = require('node:path');
const {chromium} = require(process.env.PLAYWRIGHT_MODULE || 'C:/Users/Top/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');

const origin = 'http://127.0.0.1:8891';
const rows = [
  {id:'observed',code:'TJ-ONE',username:'one',email:'one@example.test',status:'active',activity_status:'active',online:true},
  {id:'unobserved',code:'TJ-TWO',username:'two',email:'two@example.test',status:'active',activity_status:'unknown'},
  {id:'inactive',code:'TJ-THREE',username:'three',email:'three@example.test',status:'active',activity_status:'inactive'}
].map(row=>({...row,created_at:'2026-12-01 09:00:00',last_seen_at:'2026-12-24 13:15:00'}));

async function exercise(browser,width,theme){
  const page=await browser.newPage({viewport:{width,height:900},colorScheme:theme,acceptDownloads:true});
  const errors=[], external=[];
  page.on('pageerror',error=>errors.push(error.message));
  page.on('request',request=>{if(!request.url().startsWith(origin))external.push(request.url());});
  await page.route(origin+'/**',route=>{
    const url=new URL(route.request().url()), pathname=url.pathname;
    if(pathname==='/admin-preview')return route.fulfill({path:'backend-php/panel/panel.html'});
    if(pathname.startsWith('/assets/'))return route.fulfill({path:path.join('frontend',pathname)});
    const endpoint=pathname.replace('/api/v1/admin','');
    let response={};
    if(endpoint==='/state')response={signed_in:true,email:'admin@example.test',permissions:['stats.view','users.view']};
    if(endpoint==='/stats'){
      response={
        from:'2026-12-22',through:'2026-12-25',totals:{app_open:8,task_create:3},days:{'2026-12-24':{app_open:8,task_create:3}},
        activity:{active:1,inactive:1,unknown:1,started_at:'2026-12-23 13:15:00',daily:[{day:'2026-12-24',users:1,tasks:3,habits:1,events:0}]},
        presence:{online:1,window_seconds:150,signed_in:2}
      };
    }
    if(endpoint==='/users'){
      const users=url.searchParams.get('filter')==='engaged'?[rows[0]]:rows;
      response={total:users.length,items:users,personal:false};
    }
    if(endpoint==='/users/observed'){
      response={...rows[0],devices:[],email_verified:true,analytics:{
        from:'2026-12-22',through:'2026-12-25',started_at:'2026-12-23 13:15:00',active_days:1,last_at:'2026-12-24 13:15:00',
        totals:{tasks:3,habits:1,events:0},days:[{day:'2026-12-24',tasks:3,habits:1,events:0}]
      }};
    }
    return route.fulfill({json:response});
  });
  await page.goto(origin+'/admin-preview');
  await page.locator('[data-tab="analytics"]').click();
  await page.locator('#analytics-trend .analytics-trend').waitFor();
  assert.match(await page.locator('#analytics-accounts .metric-card.primary').innerText(),/فعال واقعی.*۳۰/);
  assert.equal(await page.locator('#analytics-accounts .metric-card.primary b').textContent(),'۱');
  assert.equal(await page.locator('#analytics-trend .bar.unknown').count(),1);
  assert.match(await page.locator('#analytics-totals').innerText(),/بدون ثبت عبارت جست‌وجو/);
  await page.locator('#analytics-metric').selectOption('tasks');
  assert.match(await page.locator('#analytics-trend summary').textContent(),/ثبت تغییر کار/);
  const download=page.waitForEvent('download');
  await page.locator('#analytics-export').click();
  assert.match((await download).suggestedFilename(),/\.csv$/);
  await page.locator('[data-tab="users"]').click();
  await page.locator('#users tr').first().waitFor();
  assert.match(await page.locator('#users').innerText(),/دادهٔ کافی نداریم/);
  assert.match(await page.locator('#users').innerText(),/بدون تغییر در بازه/);
  await page.locator('#u-filter').selectOption('engaged');
  await page.waitForFunction(()=>document.querySelectorAll('#users tr').length===1);
  await page.getByRole('button',{name:'مشاهدهٔ حساب TJ-ONE'}).click();
  await page.locator('#user-detail').waitFor();
  assert.match(await page.locator('#user-detail').innerText(),/آخرین تغییر ثبت‌شده/);
  assert.match(await page.locator('#user-detail .metric-grid').innerText(),/روزهای دارای تغییر/);
  assert.equal(await page.locator('#user-detail .metric-card').count(),4);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  assert.deepEqual(errors,[]);
  assert.deepEqual(external,[]);
  await page.close();
}

(async()=>{
  const browser=await chromium.launch({channel:'chrome',headless:true});
  try{
    await exercise(browser,360,'dark');
    await exercise(browser,1280,'light');
    console.log('Verified admin activity analytics, users and CSV on mobile and desktop.');
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
