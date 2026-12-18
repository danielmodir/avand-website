/* Start a localhost frontend server and set PLAYWRIGHT_MODULE if needed. */
const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const origin = process.env.TOOJIBEE_TEST_ORIGIN || 'http://127.0.0.1:8765';

(async () => {
  const browser = await chromium.launch({channel:'chrome',headless:true});
  try {
    const page = await browser.newPage({viewport:{width:360,height:740}});
    const errors = [], external = [];
    page.on('pageerror',error => errors.push(error.message));
    page.on('request',request => {if (/^https?:/.test(request.url()) && new URL(request.url()).origin !== origin) external.push(request.url());});
    await page.goto(`${origin}/demo/?examples=1`);
    await page.waitForFunction(()=>localStorage.getItem('examples-complete-v4')==='1'&&!document.querySelector('#app-splash'));
    const palettes = await page.evaluate(()=>{
      endQuickStart();
      state.settings.prefs.profileAsDesk=true;
      state.settings.prefs.occasionsEnabled=true;
      state.homeDate=new Date(2026,11,25);
      state.events.push(...Array.from({length:24},(_,i)=>({id:`visual-test-${i}`,title:`Event ${i}`,date:dateKey(state.homeDate),description:'Description',timeMode:'single',startTime:'10:00',recurrence:{mode:null},notification:{type:null},showInOccasions:true})));
      return AppThemes.palettes.map(p=>p.id);
    });
    let cases = 0;
    for (const width of [360,1280]) {
      await page.setViewportSize({width,height:width<960?589:900});
      for (const language of ['fa','en']) for (const palette of palettes) for (const theme of ['light','dark']) {
        const result = await page.evaluate(({language,palette,theme})=>{
          Object.assign(state.settings,{language,palette,theme});
          state.menuPanelOpen=false;
          state.activeDesktopIndex=deskKeys().indexOf('occasionsDesktop');
          state.calDensity='compact';
          applyAppearance();render();
          const css=selector=>getComputedStyle(document.querySelector(selector));
          return {
            canvas:css('#page-home').backgroundColor, body:css('body').backgroundColor,
            banner:css('#app-banner').backgroundColor, toolbar:css('#toolbar').backgroundColor,
            heading:css('.workspace-header').backgroundColor, desk:css('.desktop-box').backgroundColor,
            calendar:css(innerWidth<960?'#home-cal-widget':'#page-calendar').backgroundColor,
            line:css('.toolbar-pill').borderTopWidth, shadow:css('.toolbar-pill').boxShadow,
            horizontalOverflow:document.documentElement.scrollWidth>innerWidth,
          };
        },{language,palette,theme});
        const label=`${width}/${language}/${palette}/${theme}`;
        assert.equal(result.canvas,result.body,label);
        for(const surface of ['banner','toolbar','heading','desk','calendar'])assert.equal(result[surface],'rgba(0, 0, 0, 0)',`${label} ${surface}`);
        assert.equal(result.line,'1px',label);
        assert.equal(result.shadow,'none',label);
        assert.equal(result.horizontalOverflow,false,label);
        cases++;
      }
    }

    const geometry = () => page.evaluate(()=>{
      const rect=selector=>document.querySelector(selector)?.getBoundingClientRect();
      const title=rect('#home-cal-month-label');
      return {
        toolbar:[rect('#toolbar').x,rect('#toolbar').y], heading:rect('.workspace-header').y,
        calendar:rect('#home-cal-widget')?.height, title:title&&[title.y,title.width],
        pane:document.querySelector('[data-desk=occasionsDesktop]').scrollTop,
        pager:document.querySelector('#desktop-wrap').scrollLeft,
        profile:document.querySelector('#device').classList.contains('profile-desk-active'),
        density:state.calDensity,
      };
    });
    const still=(before,after)=>assert.ok(before.every((v,i)=>Math.abs(v-after[i])<1),`${before} moved to ${after}`);
    for (const width of [360,1280]) {
      await page.setViewportSize({width,height:width<960?589:900});
      await page.evaluate(()=>{
        state.settings.language='fa';state.settings.palette=AppThemes.defaultId;state.settings.theme='dark';
        state.activeDesktopIndex=deskKeys().indexOf('occasionsDesktop');state.calDensity='mid';applyAppearance();render();
      });
      await page.waitForTimeout(300);
      const desk=page.locator('[data-desk=occasionsDesktop]');
      const before=await geometry();
      await desk.hover();await page.mouse.wheel(0,250);
      await page.waitForFunction(()=>document.querySelector('[data-desk=occasionsDesktop]').scrollTop>80);
      await page.waitForTimeout(850);
      const after=await geometry();
      still(before.toolbar,after.toolbar);
      still([before.heading],[after.heading]);
      assert.equal(after.density,'mid');
      if(width<960){
        await page.evaluate(()=>setCalDensity('compact'));
        await page.waitForTimeout(850);
        const compact=await geometry();
        await page.locator('#home-cal-grid-clip').hover();await page.mouse.wheel(0,-120);
        await page.waitForFunction(()=>state.calDensity==='mid');
        await page.waitForTimeout(180);
        const frame=await geometry();
        await page.waitForTimeout(650);
        const expanded=await geometry();
        assert.ok(frame.calendar>compact.calendar && frame.calendar<expanded.calendar,JSON.stringify({compact,frame,expanded}));
        assert.ok(expanded.title[1]>compact.title[1]);
        still(compact.toolbar,expanded.toolbar);
        await page.locator('#home-cal-grid-clip').hover();await page.mouse.wheel(0,120);
        await page.waitForFunction(()=>state.calDensity==='compact');
        await page.waitForTimeout(180);
        const folding=await geometry();
        assert.ok(folding.calendar>compact.calendar && folding.calendar<expanded.calendar);
        await page.waitForTimeout(620);
        still([compact.calendar],[(await geometry()).calendar]);
      }
      const start=await geometry();
      await page.locator('#toolbar-avatar-btn').click();
      await page.waitForTimeout(220);
      const moving=await geometry();
      assert.ok(moving.pager>0&&moving.pager<start.pager,JSON.stringify({start,moving}));
      assert.equal(moving.profile,false);
      await page.waitForFunction(()=>document.querySelector('#device').classList.contains('profile-desk-active'));
      const profile=await geometry();
      assert.equal(profile.pager,0);
      still(start.toolbar,profile.toolbar);
      await page.evaluate(()=>goToDesktopIndex(deskKeys().indexOf('occasionsDesktop')));
      await page.waitForTimeout(220);
      const leaving=await geometry();
      assert.ok(leaving.pager>0&&leaving.pager<start.pager);
      await page.waitForTimeout(580);
      assert.equal((await geometry()).profile,false);
      await page.emulateMedia({reducedMotion:'reduce'});
      await page.locator('#toolbar-avatar-btn').click();
      assert.equal((await geometry()).profile,true);
      await page.emulateMedia({reducedMotion:'no-preference'});
    }
    assert.deepEqual(errors,[]);
    assert.deepEqual(external,[]);
    console.log(`PASS ${cases} app appearance cases, pinned chrome and calendar/profile motion with reduced-motion coverage`);
  } finally { await browser.close(); }
})().catch(error=>{console.error(error);process.exitCode=1;});
