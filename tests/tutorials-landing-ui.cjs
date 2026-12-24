const assert=require('node:assert/strict');
const {existsSync}=require('node:fs');
const {resolve}=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'C:/Users/Top/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const origin='http://127.0.0.1:8872';

(async()=>{
  const browser=await chromium.launch({channel:'chrome',headless:true});
  try {
    const page=await browser.newPage({viewport:{width:360,height:740},reducedMotion:'reduce'});
    const errors=[], external=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.route('**/*',route=>{
      const url=new URL(route.request().url());
      if(url.origin!==origin){external.push(url.href); return route.abort();}
      const file=resolve(__dirname,'../frontend','.'+decodeURIComponent(url.pathname)+(url.pathname.endsWith('/')?'index.html':''));
      return existsSync(file)?route.fulfill({path:file}):route.fulfill({status:404});
    });
    for(const width of [360,1280]){
      await page.setViewportSize({width,height:740});
      for(const lang of ['fa','en']){
        for(const theme of ['light','dark']){
          await page.goto(origin+'/'+lang+'/');
          await page.evaluate(theme=>document.documentElement.dataset.theme=theme,theme);
          await page.locator('#features').scrollIntoViewIfNeeded();
          await page.locator('.launch-feature').last().scrollIntoViewIfNeeded();
          await page.waitForFunction(()=>[...document.images].filter(el=>el.closest('main')).every(img=>img.complete&&img.naturalWidth));
          assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
          assert.equal(await page.locator('h1').count(),1);
          await page.locator('.launch-faq summary').first().click();
          assert.equal(await page.locator('.launch-faq details[open]').count(),1);
        }
      }
    }
    assert.deepEqual(external,[]);
    await page.setViewportSize({width:360,height:740});
    await page.addInitScript(()=>{
      localStorage.setItem('toojibee-tours-seen-v2','{"general":1,"planning":1}');
    });
    await page.goto(origin+'/demo/');
    const setup=page.locator('.profile-setup[open]');
    await setup.waitFor();
    const next=setup.locator('[type=submit]');
    assert.equal(await setup.locator('.profile-setup-step:visible').count(),1);
    await setup.locator('.profile-setup-step:visible .tj-select').click();
    await setup.locator('.tj-option[data-i="1"]').click();
    const actionPositions=await setup.locator('.tour-actions').evaluate(el=>({next:el.querySelector('[type=submit]').getBoundingClientRect().x,skip:el.querySelector('[data-setup-skip]').getBoundingClientRect().x,rtl:el.closest('dialog').dir==='rtl'}));
    assert.equal(actionPositions.next>actionPositions.skip,actionPositions.rtl);
    await next.click();
    await setup.locator('[data-setup-birth]').click();
    await setup.locator('[data-dp-year]').nth(20).click();
    await setup.locator('[data-dp-month]').first().click();
    const day=setup.locator('[data-dp-date]:not(.other-month)').first();
    const picked=await day.getAttribute('data-dp-date');
    await day.click();
    await next.click();
    await setup.locator('[data-setup-gender=male]').click();
    await setup.locator('[data-setup-gender=female]').click();
    assert.equal(await setup.locator('[data-setup-gender=male]').getAttribute('aria-pressed'),'false');
    await setup.locator('[data-setup-back]').click();
    assert.equal(await setup.locator('[name=birthDate]').inputValue(),picked);
    await next.click();
    assert.equal(await setup.locator('[name=gender]').inputValue(),'female');
    await next.click();
    await setup.locator('[data-setup-goal=planning]').click();
    await setup.locator('[data-setup-goal=habits]').click();
    await setup.locator('[type=submit]').click();
    await setup.waitFor({state:'detached'});
    assert.deepEqual(await page.evaluate(()=>[state.settings.prefs.setupReferral,state.profile.dob,state.profile.gender,state.settings.prefs.setupGoals,pref('planningDeskEnabled'),pref('financeDeskEnabled')]),['telegram',picked,'female','planning,habits',true,false]);
    const guide=page.locator('#tour-root[open]');
    await guide.waitFor();
    assert.match(await guide.locator('#tour-title').textContent(),/خوش اومدی|Welcome/);
    await guide.locator('[data-tour=next]').click();
    await guide.locator('[data-tour=back]').click();
    await guide.locator('[data-tour=skip]').click();
    await guide.waitFor({state:'detached'});
    await page.evaluate(()=>{state.guest=false;state.activeDesktopIndex=deskKeys().indexOf('planning');render();});
    await guide.waitFor();
    assert.match(await guide.locator('#tour-title').textContent(),/کارهای روز|selected day/);
    await page.keyboard.press('Escape');
    await guide.waitFor({state:'detached'});
    await page.reload();
    await page.locator('#app-splash').waitFor({state:'detached'});
    await page.evaluate(()=>{state.guest=false;state.activeDesktopIndex=deskKeys().indexOf('planning');render();});
    await page.waitForTimeout(650);
    assert.equal(await guide.count(),0);
    await page.evaluate(()=>{state.menuPanelOpen=true;state.menuSubView='tutorials';render();});
    assert.equal(await page.locator('.tour-index-row').count(),19);
    await page.locator('[data-tour-id=general]').click();
    await guide.waitFor();
    await guide.locator('[data-tour=skip]').click();
    await guide.waitFor({state:'detached'});
    assert.deepEqual(errors,[]);
    console.log('Verified both landing languages and themes at both widths, local assets, returning-user introduction, first-desk guide and Settings replay.');
  }finally{await browser.close();}
})().catch(err=>{console.error(err);process.exit(1);});
