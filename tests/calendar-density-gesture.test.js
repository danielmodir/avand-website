const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync('frontend/demo/components/calendar/calendar-gestures.js','utf8');
function fixture(width=480){const changes=[],c=vm.createContext({window:{innerWidth:width},document:{querySelector:()=>null},performance:{now:()=>0},state:{calDensity:'compact'},setCalDensity:d=>{c.state.calDensity=d;changes.push(d)}});vm.runInContext(source.slice(source.indexOf('const CAL_DENSITY_ORDER'),source.indexOf('/* `el`')),c);return {c,changes}}
test('wheel needs deliberate travel, advances one size and ignores burst inertia',()=>{let {c,changes}=fixture();for(let i=0;i<4;i++)c.feedHomeCalendarWheel(-20,100+i*10);assert.equal(c.state.calDensity,'compact');c.feedHomeCalendarWheel(-20,145);assert.equal(c.state.calDensity,'mid');c.feedHomeCalendarWheel(-120,200);assert.equal(c.state.calDensity,'mid');c.feedHomeCalendarWheel(-100,850);assert.equal(c.state.calDensity,'full');assert.deepEqual(changes,['mid','full']);assert.equal(c.feedHomeCalendarWheel(-120,1600),false)});
test('reverse travel does not reuse accumulated opposite travel; old small movements expire',()=>{let {c}=fixture();c.feedHomeCalendarWheel(-60,100);c.feedHomeCalendarWheel(-50,500);assert.equal(c.state.calDensity,'compact');c.feedHomeCalendarWheel(-50,510);assert.equal(c.state.calDensity,'mid');c.feedHomeCalendarWheel(60,1300);c.feedHomeCalendarWheel(-60,1310);assert.equal(c.state.calDensity,'mid');c.feedHomeCalendarWheel(-40,1320);assert.equal(c.state.calDensity,'full')});
test('tablet uses same mobile calendar until 960px; desktop and calendar-only view remain native',()=>{let {c}=fixture(800);assert.equal(c.feedHomeCalendarWheel(-100,1),true);assert.equal(c.state.calDensity,'mid');c.window.innerWidth=1280;assert.equal(c.feedHomeCalendarWheel(-120,800),false);c.window.innerWidth=480;c.document.querySelector=()=>({});assert.equal(c.feedHomeCalendarWheel(-120,800),false)});

test('pulling the actual workspace handler by touch or mouse opens the calendar without a crash',()=>{
  const {c}=fixture(), listeners={};
  const home={scrollTop:0,querySelector:()=>null,addEventListener(){}};
  const classes=new Set();
  const device={addEventListener:(name,fn)=>{listeners[name]=fn;},classList:{contains:key=>classes.has(key)}};
  const pane={scrollTop:0};
  const target={closest:selector=>selector==='.desktop-pane'?pane:selector==='#page-home, .app-banner'?home:null};
  const widget={classList:{add:key=>classes.add(key)}};
  const draws=[];
  let rangeDrag=false;
  Object.assign(c,{
    document:{getElementById:id=>id==='page-home'?home:device,querySelector:selector=>selector==='.workspace-range-drag'&&rangeDrag?{}:null},
    homeCalMetrics:()=>({widget,rowH:40,rowGap:0,total:5}),
    drawHomeCalAt:(_,rows)=>draws.push(rows),requestAnimationFrame:()=>1,cancelAnimationFrame(){},
  });
  const workspace=fs.readFileSync('frontend/demo/components/workspace/workspace.js','utf8');
  const begin=source.slice(source.indexOf('function beginHomeCalResize'),source.indexOf('// Draws the grid'));
  const range=source.slice(source.indexOf('function calendarRangeDragActive'),source.indexOf('/* Tap for one day'));
  vm.runInContext(begin+range+workspace.slice(workspace.indexOf('function initHomeScrollExpand')),c);
  c.initHomeScrollExpand();
  const touch=clientY=>({target,touches:[{clientX:10,clientY}],cancelable:true,preventDefault(){}});
  rangeDrag=true;
  listeners.touchstart(touch(10));
  listeners.touchmove(touch(75));
  assert.equal(draws.length,0);
  rangeDrag=false;
  listeners.touchstart(touch(10));
  listeners.touchmove(touch(75));
  assert.ok(classes.has('cal-resizing'));
  assert.ok(draws[0]>1);
  listeners.touchend();
  assert.equal(c.state.calDensity,'mid');
  c.state.calDensity='compact';
  const mouse=clientY=>({target,clientX:10,clientY,pointerType:'mouse',button:0,pointerId:1});
  listeners.pointerdown(mouse(10));
  listeners.pointermove(mouse(75));
  listeners.pointerup(mouse(75));
  assert.equal(c.state.calDensity,'mid');
  classes.add('profile-desk-active');
  listeners.touchstart(touch(10));
  listeners.touchmove(touch(200));
  listeners.touchend();
  assert.equal(c.state.calDensity,'mid');
});
