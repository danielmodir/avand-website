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
  const personal=width>600;
  const page=await browser.newPage({viewport:{width,height:900},colorScheme:theme,acceptDownloads:true});
  const errors=[], external=[];
  const sentNotices=[];
  page.on('pageerror',error=>errors.push(error.message));
  page.on('request',request=>{if(!request.url().startsWith(origin))external.push(request.url());});
  await page.route(origin+'/**',route=>{
    const url=new URL(route.request().url()), pathname=url.pathname;
    if(pathname==='/admin-preview')return route.fulfill({path:'backend-php/panel/panel.html'});
    if(pathname.startsWith('/assets/'))return route.fulfill({path:path.join('frontend',pathname)});
    const endpoint=pathname.replace('/api/v1/admin','');
    let response={};
    if(endpoint==='/state')response={signed_in:true,email:'admin@example.test',permissions:['stats.view','users.view','users.message',...(personal?['users.personal']:[])]};
    if(endpoint==='/overview')response={users_total:12,referral_counts:{
      telegram:4,instagram:0,friends:3,sms:0,google:2,other:1,unanswered:2
    }};
    if(endpoint==='/notices/preview'){
      const {q,device,filter}=Object.fromEntries(url.searchParams);
      response={count:q==='no-match'?0:device==='app'&&filter==='online'?1:3};
    }
    if(endpoint==='/notices'){
      if(route.request().method()==='POST'){
        sentNotices.push({...route.request().postDataJSON(),recipients:3,seen:0,created_at:'2026-12-25 00:00:00'});
        response={recipients:3};
      }else response=sentNotices;
    }
    if(endpoint==='/stats'){
      response={
        from:'2026-12-22',through:'2026-12-25',totals:{app_open:8,task_create:3},days:{'2026-12-24':{app_open:8,task_create:3}},
        activity:{active:1,inactive:1,unknown:1,started_at:'2026-12-23 13:15:00',daily:[{day:'2026-12-24',users:1,tasks:3,habits:1,events:0}]},
        presence:{online:1,window_seconds:150,signed_in:2}
      };
    }
    if(endpoint==='/users'){
      const users=url.searchParams.get('filter')==='engaged'?[rows[0]]:rows;
      const sorted=url.searchParams.get('sort')==='username_desc';
      const offset=Number(url.searchParams.get('offset'));
      const items=sorted?[...users].sort((a,b)=>b.username.localeCompare(a.username)).slice(offset,offset+1):users;
      response={total:users.length,items:personal?items.map(row=>({...row,setup_referral:row.id==='observed'?'friends':null})):items,personal};
    }
    if(endpoint==='/users/observed'){
      response={...rows[0],...(personal?{setup_referral:'friends'}:{}),devices:[],email_verified:true,analytics:{
        from:'2026-12-22',through:'2026-12-25',started_at:'2026-12-23 13:15:00',active_days:1,last_at:'2026-12-24 13:15:00',
        totals:{tasks:3,habits:1,events:0},days:[{day:'2026-12-24',tasks:3,habits:1,events:0}]
      }};
    }
    return route.fulfill({json:response});
  });
  await page.goto(origin+'/admin-preview');
  await page.locator('#page-title').waitFor();
  const referralCards=page.locator('#referral-overview .metric-card');
  await referralCards.first().waitFor();
  assert.deepEqual(await referralCards.locator('b').allTextContents(),['۴','۰','۳','۰','۲','۱','۲']);
  assert.deepEqual(await referralCards.locator('h3').allTextContents(),[
    'تلگرام','اینستاگرام','دوستان','تبلیغات پیامکی','گوگل','سایر','پاسخ نداده'
  ]);
  async function openSection(name) {
    const menu=page.locator('#menu-toggle');
    if(await menu.isVisible())await menu.click();
    const link=page.locator('[data-tab="'+name+'"]');
    await link.click();
    assert.equal(await link.getAttribute('aria-current'),'page');
    assert.equal(await menu.getAttribute('aria-expanded'),'false');
    assert.equal(await page.locator('#page-title').evaluate(heading=>heading===document.activeElement),true);
  }
  await openSection('analytics');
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
  await openSection('users');
  await page.locator('#users tr').first().waitFor();
  const referrals=page.locator('#users [data-label="راه آشنایی"]');
  assert.deepEqual(await referrals.allTextContents(),personal?['دوستان','پاسخ نداده','پاسخ نداده']:[]);
  assert.match(await page.locator('#users').innerText(),/دادهٔ کافی نداریم/);
  assert.match(await page.locator('#users').innerText(),/بدون تغییر در بازه/);
  await page.locator('#u-sort').selectOption('username_desc');
  await page.waitForFunction(()=>document.querySelector('#users .user-open')?.textContent==='TJ-TWO');
  await page.locator('#u-more').click();
  await page.waitForFunction(()=>document.querySelectorAll('#users tr').length===2);
  assert.deepEqual(await page.locator('#users .user-open').allTextContents(),['TJ-TWO','TJ-THREE']);
  await page.locator('#u-filter').selectOption('engaged');
  await page.waitForFunction(()=>document.querySelectorAll('#users tr').length===1);
  await page.getByRole('button',{name:'مشاهدهٔ حساب TJ-ONE'}).click();
  await page.locator('#user-detail').waitFor();
  assert.equal(await page.locator('#user-detail').getByText('دوستان',{exact:true}).count(),personal?1:0);
  assert.match(await page.locator('#user-detail').innerText(),/آخرین تغییر ثبت‌شده/);
  assert.match(await page.locator('#user-detail .metric-grid').innerText(),/روزهای دارای تغییر/);
  assert.equal(await page.locator('#user-detail .metric-card').count(),4);
  await openSection('notices');
  await page.locator('#nt-title').fill('اطلاعیهٔ آزمایشی');
  await page.locator('#nt-body').fill('فقط برای اعلان مرورگر');
  await page.locator('#nt-popup').uncheck();
  await page.locator('#nt-inbox').uncheck();
  await page.locator('#nt-push').uncheck();
  await page.locator('#nt-title').press('Enter');
  await page.getByText('دست‌کم یک روش ارسال رو انتخاب کن.').waitFor();
  assert.equal(sentNotices.length,0);
  await page.locator('#nt-push').check();
  await page.getByRole('radio',{name:'کاربرهای فیلترشده'}).check();
  await page.locator('#nt-title').press('Enter');
  await page.locator('#notice-form .alert.error').getByText('برای این گروه دست‌کم یک فیلتر انتخاب کن.').waitFor();
  assert.equal(sentNotices.length,0);
  await page.locator('#nt-q').fill('no-match');
  await page.waitForFunction(()=>document.querySelector('#nt-count').textContent.includes('هیچ حساب فعالی'));
  await page.locator('#nt-title').press('Enter');
  await page.locator('#notice-form .alert.error').getByText('هیچ حساب فعالی با این انتخاب پیدا نشد.').waitFor();
  assert.equal(sentNotices.length,0);
  await page.locator('#nt-q').fill('');
  const presets=page.locator('#nt-presets');
  await presets.getByRole('button',{name:'ثبت‌نام ۷ روز اخیر'}).click();
  await page.getByText('بازهٔ ثبت‌نام و آخرین حضور',{exact:true}).click();
  assert.match(await page.locator('#nt-uf-joined_from').inputValue(),/^\d{4}-\d{2}-\d{2}$/);
  await page.locator('#nt-uf-joined_to').fill('2000-01-01');
  await page.getByText('تاریخ یا مقدار «از» باید کوچک‌تر یا برابر «تا» باشد.',{exact:true}).waitFor();
  await page.getByRole('button',{name:'پاک کردن همه'}).click();
  assert.equal(await page.locator('#nt-uf-joined_from').inputValue(),'');
  assert.equal(await page.locator('#nt-uf-joined_to').inputValue(),'');
  await presets.getByRole('button',{name:'ایمیل تأییدنشده'}).click();
  await page.getByRole('button',{name:/حذف فیلتر ایمیل/}).click();
  assert.equal(await presets.getByRole('button',{name:'ایمیل تأییدنشده'}).getAttribute('aria-pressed'),'false');
  await presets.getByRole('button',{name:'آنلاین اکنون'}).click();
  await presets.getByRole('button',{name:'اپ اندروید'}).click();
  await page.waitForFunction(()=>document.querySelector('#nt-count').textContent.includes('۱ حساب فعال'));
  await page.getByText('مشخصات حساب',{exact:true}).click();
  assert.equal(await page.locator('#nt-uf-gender').isVisible(),true);
  assert.equal(await page.locator('#nt-uf-age_min').isVisible(),personal);
  const confirmation=page.waitForEvent('dialog').then(async dialog=>{
    assert.match(dialog.message(),/۱ حساب فعال/);
    await dialog.accept();
  });
  await page.locator('#nt-title').press('Enter');
  await confirmation;
  await page.locator('#notices').getByText('نوتیفیکیشن',{exact:true}).waitFor();
  assert.deepEqual(sentNotices.map(({popup,inbox,push})=>[popup,inbox,push]),[[false,false,true]]);
  assert.deepEqual(sentNotices[0].filters,{device:'app',filter:'online'});
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  const menu=page.locator('#menu-toggle');
  if(await menu.isVisible())await menu.click();
  await page.locator('#theme-toggle').click();
  const manualTheme=theme==='dark'?'light':'dark';
  assert.equal(await page.locator('html').getAttribute('data-theme'),manualTheme);
  await page.reload();
  assert.equal(await page.locator('html').getAttribute('data-theme'),manualTheme);
  assert.deepEqual(errors,[]);
  assert.deepEqual(external,[]);
  await page.close();
}

(async()=>{
  const browser=await chromium.launch({channel:'chrome',headless:true});
  try{
    for(const width of [360,1280]) {
      for(const theme of ['light','dark'])await exercise(browser,width,theme);
    }
    console.log('Verified admin analytics, user sorting and pagination, and filtered notice delivery on mobile and desktop.');
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
