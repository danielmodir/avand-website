/* Read-only projections. No widget owns records or retains private snapshots. */
const DashboardData = (function(){
  'use strict';
  const sources={W01:'occasionsDesktop',W02:'occasionsDesktop',W03:'occasionsDesktop',W04:'occasionsDesktop',W05:'planning',W06:'planning',W07:'habitsDesktop',W08:'habitsDesktop',W09:'financeDesktop',W10:'financeDesktop',W11:'periodDesktop',W12:'financeDesktop',W13:'occasionsDesktop'};
  const flags={occasionsDesktop:'occasionsEnabled',planning:'planningDeskEnabled',habitsDesktop:'habitsDeskEnabled',financeDesktop:'financeDeskEnabled',periodDesktop:'periodDeskEnabled'};
  const cap=n=>Math.max(0,Math.min(1,Number(n)||0));
  function allowed(item,kind){
    return item && !item.deleted && !(typeof isItemPendingDeletion==='function' && isItemPendingDeletion(kind,item.id)) &&
      !globalThis.FriendActivity?.itemHidden?.(item) &&
      (!item.friendActivity || !globalThis.FriendActivity?.hidden('friend',item.friendId)) &&
      (!item.groupId || ((state.groups||[]).some(g=>String(g.id)===String(item.groupId)) && !globalThis.FriendActivity?.hidden('group',item.groupId)));
  }
  function rowsOn(kind,d){
    const seen=new Set();
    const items=itemsForDate(d)[kind+'s']||[];
    const visible=typeof sharedWorkspaceItems==='function' ? items.filter(item=>!item.friendActivity).concat(sharedWorkspaceItems(kind,d,items)) : items;
    return visible.filter(item=>{const key=String(item.id);if(!allowed(item,kind)||seen.has(key))return false;seen.add(key);return true;});
  }
  function view(item,kind,d){
    const key=dateKey(d);
    const source=item.friendActivity ? globalThis.FriendActivity?.peer(item) : (state.groups||[]).find(group=>group.id===item.groupId)?.name;
    return {id:item.id,kind,title:String(item.title||''),date:key,time:item.startTime||'',endTime:item.endTime||'',allDay:!item.startTime,color:item.color||'',recurring:!!item.recurrence?.mode,
      activityId:item.friendActivity?item.activityId:null,
      source,friendId:item.friendActivity?item.friendId:null,meta:[key,item.startTime||''].filter(Boolean).join(' · ')};
  }
  function range(settings){
    const period=['daily','weekly','monthly'].includes(settings.period)?settings.period:'daily';
    return {...habitPeriodBounds(today,period),period};
  }
  function eachDay(start,end,fn){for(let d=start;dateKey(d)<=dateKey(end);d=addDays(d,1))fn(d);}
  function result(rows,extra){return Object.assign({status:rows.length?'ready':'empty',rows},extra||{});}
  function occasionView(o,d){return {id:o.key,kind:'occasion',title:o.event_name,date:dateKey(d),holiday:!!o.is_holiday,calendar:o.calendar,meta:dateKey(d)};}
  // Source order is authoritative: Jalali, Gregorian, Hijri, moving-date rules.
  // No invented importance scores. The first two visible source rows win.
  function important(){const rows=visibleOccasionsForDate(today);return rows===null?{status:'loading'}:result(rows.slice(0,2).map(o=>occasionView(o,today)));}
  function selectedOccasions(prefs){
    const wanted=new Set(Object.keys(prefs)),rows=[];
    for(let n=0;n<=400&&wanted.size;n++){
      const d=addDays(today,n),items=visibleOccasionsForDate(d);
      if(items===null)return null;
      items.forEach(o=>{if(wanted.delete(o.key))rows.push({...occasionView(o,d),days:n});});
    }
    return rows;
  }
  function countdowns(size){
    const rows=selectedOccasions(state.settings.prefs?.occasionCountdowns||{});
    if(rows===null)return {status:'loading'};
    (state.events||[]).filter(e=>e.kind&&allowed(e,'event')&&eventVisibleIn(e,'occasions')).forEach(e=>{
      const days=eventDaysLeft(e,today);if(days!==null&&days>=0)rows.push({...view(e,'event',addDays(today,days)),days});
    });
    rows.sort((a,b)=>a.days-b.days||String(a.id).localeCompare(String(b.id)));
    return result(rows.slice(0,size==='small'?1:size==='large'?8:4),{total:rows.length});
  }
  function stars(size){
    const prefs=state.settings.prefs?.occasionStars||{},rows=selectedOccasions(prefs);
    if(rows===null)return {status:'loading'};
    rows.forEach(row=>{const value=prefs[row.id];row.starredAt=value&&typeof value==='object'&&Number.isFinite(Date.parse(value.starredAt))?value.starredAt:null;});
    rows.sort((a,b)=>(Date.parse(b.starredAt)||0)-(Date.parse(a.starredAt)||0)||String(a.id).localeCompare(String(b.id)));
    return result(rows.slice(0,size==='large'?8:4),{total:rows.length,legacyOrder:rows.some(r=>!r.starredAt)});
  }
  function events(settings,size){
    const mode=settings.range||'today',offset=mode==='tomorrow'?1:0,days=['week','7days'].includes(mode)?7:['month','30days'].includes(mode)?30:mode==='upcoming'?400:1,rows=[];
    eachDay(addDays(today,offset),addDays(today,offset+days-1),d=>{
      rowsOn('event',d).filter(e=>eventVisibleIn(e,'occasions')).forEach(e=>rows.push(view(e,'event',d)));
    });
    rows.sort((a,b)=>a.date.localeCompare(b.date)||(a.time||'').localeCompare(b.time||''));
    return result(rows.slice(0,size==='large'?8:3),{total:rows.length,range:mode});
  }
  function tasks(size){
    let rows=deskPlanningTasks(rowsOn('task',today).filter(task=>typeof UniversityDesk==='undefined'||UniversityDesk.visibleInPlanning('task',task.id)),today);
    // Match the source timeline, then its pinned/not-complete untimed section.
    if(typeof planningTimeline==='function'){
      const timeline=planningTimeline(rows,[]);
      const untimed=timeline.tasks.slice().sort((a,b)=>Number(!!b.pinned)-Number(!!a.pinned)||Number(taskStatusOn(a,dateKey(today))==='done')-Number(taskStatusOn(b,dateKey(today))==='done'));
      rows=timeline.timed.map(r=>r.item).concat(untimed);
    }
    return result(rows.slice(0,size==='large'?8:3).map(item=>{
      const status=item.friendActivity?(item.done?'done':null):taskStatusOn(item,dateKey(today));
      return {...view(item,'task',today),done:status==='done',skipped:status==='not_done',groupProgress:!!item.groupProgress,pinned:!!item.pinned};
    }),{total:rows.length});
  }
  function taskReport(settings){
    const bounds=range(settings),seen=new Set();let done=0,total=0,progress=0;
    eachDay(bounds.start,bounds.end,d=>rowsOn('task',d).forEach(item=>{
      // A multi-day non-recurring task is one obligation, repeated tasks one per occurrence.
      const id=String(item.id)+(item.recurrence?.mode?'|'+dateKey(d):'');if(seen.has(id))return;seen.add(id);
      total++;if(taskStatusOn(item,dateKey(d))==='done')done++;progress+=typeof taskProgressFraction==='function'?taskProgressFraction(item,dateKey(d)):Number(taskStatusOn(item,dateKey(d))==='done');
    }));
    return {status:total?'ready':'empty',percent:total?Math.round(progress/total*100):null,total,done,remaining:total-done,period:bounds.period};
  }
  function activityFraction(h,d){
    const key=dateKey(d);if(typeof habitProgressFraction==='function')return habitProgressFraction(h,key);if((h.completedDates||[]).includes(key))return 1;
    const tracker=typeof habitTracker==='function'?habitTracker(h):null;
    if(!tracker)return 0;
    const target=tracker.kind==='counter'?(tracker.target||1):(tracker.mode==='down'?(tracker.minutes||1)*60:60);
    return cap(habitValue(h,key)/target);
  }
  function goalProgress(h,d){
    const goal=habitGoalFor(h),bounds=habitPeriodBounds(d,goal.period),engine=habitCalendarProgress(h,goal.period,d,today);
    let partial=0;
    eachDay(bounds.start,bounds.end,day=>{if(dateKey(day)<=dateKey(today)&&habitOccursOnDate(h,day)&&!(h.completedDates||[]).includes(dateKey(day)))partial+=activityFraction(h,day);});
    return {value:engine.done+partial,target:engine.target,percent:Math.round(cap((engine.done+partial)/engine.target)*100),period:goal.period,required:engine.required};
  }
  function habits(size){
    const rows=deskHabitItems(rowsOn('habit',today),today);
    return result(rows.slice(0,size==='large'?8:3).map(h=>{
      const progress=goalProgress(h,today),tracker=typeof habitTracker==='function'?habitTracker(h):null;
      const snapshot={...view(h,'habit',today),...progress,done:(h.completedDates||[]).includes(dateKey(today)),skipped:(h.skippedDates||[]).includes(dateKey(today))};
      if(tracker){
        const raw=habitValue(h,dateKey(today));
        snapshot.value=tracker.kind==='counter'?raw:Math.round(raw/60*10)/10;
        snapshot.target=tracker.kind==='counter'?(tracker.target||1):tracker.mode==='down'?(tracker.minutes||1):1;
        snapshot.unit=tracker.kind==='timer'?t('dashMinutes'):t('dashCount');
        snapshot.percent=Math.round(cap(snapshot.value/snapshot.target)*100);
      }
      return snapshot;
    }),{total:rows.length});
  }
  function habitReport(settings){
    const bounds=range(settings),goals=new Map();
    eachDay(bounds.start,bounds.end,d=>{
      if(dateKey(d)>dateKey(today))return;
      rowsOn('habit',d).forEach(h=>{
        const native=habitPeriodBounds(d,habitGoalFor(h).period),id=h.id+'|'+dateKey(native.start);
        if(!goals.has(id)){const progress=goalProgress(h,d);if(progress.required&&progress.target>0)goals.set(id,progress);}
      });
    });
    const rows=Array.from(goals.values()),total=rows.length,done=rows.filter(r=>r.percent>=100).length;
    // Each native goal has equal weight; seconds, counts and successful days never mix.
    return {status:total?'ready':'empty',percent:total?Math.round(rows.reduce((n,r)=>n+cap(r.value/r.target),0)/total*100):null,total,done,remaining:total-done,period:bounds.period};
  }
  function cycle(settings){
    if(settings.hidden || settings.masked)return {status:'restricted',masked:true};
    const view=periodViews().find(v=>v.own);if(!view)return {status:'restricted'};
    const pd=view.p;if(pd.discreet)return {status:'restricted',masked:true};
    if(pd.step!=='done'||!/^\d{4}-\d{2}-\d{2}$/.test(pd.lastStart||'')||!Number.isFinite(parseDateKey(pd.lastStart).getTime())||pd.lastStart>dateKey(today))return {status:'empty'};
    const start=computePeriodCycleStart(pd),length=periodCycleLen(pd),day=daysBetween(start,today)+1;
    const phase=periodDayCategories(pd)[0],phaseLabelKey={period:'legendPeriod',pms:'legendPms',fertile:'legendFertile',normal:'legendRegular'}[phase];
    return {status:'ready',day,cycleDay:day,cycleLength:length,percent:Math.round(day/length*100),phase,phaseLabelKey,phaseLabel:t(phaseLabelKey),segments:periodCycleSegments(pd).segments.map(s=>({...s})),daysUntilNext:length-day+1,estimated:true};
  }
  function get(type,settings,size){
    settings=settings||{};size=({S:'small',M:'medium',L:'medium',W:'medium',H:'large',V:'large',Q:'large',B:'large',J:'large',K:'large',X:'large'})[size]||String(size||'medium').toLowerCase();const source=sources[type];
    if(!source)return {status:'error'};
    if(['W12','W13'].includes(type))return {status:'empty',source};
    if(pref(flags[source])===false)return {status:'disabled',source};
    if(state.guest&&source!=='occasionsDesktop')return {status:'restricted',source};
    try{
      const providers={W01:important,W02:()=>countdowns(size),W03:()=>stars(size),W04:()=>events(settings,size),W05:()=>tasks(size),W06:()=>taskReport(settings),W07:()=>habits(size),W08:()=>habitReport(settings),W09:()=>FinanceDesk.dashboardSnapshot(settings),W10:()=>FinanceDesk.dashboardSnapshot({...settings,debts:true}),W11:()=>cycle(settings)};
      return {...providers[type](),source};
    }catch(e){return {status:'error',source};}
  }
  function open(type,row){
    const source=sources[type];if(!source||pref(flags[source])===false)return false;
    if(state.guest&&source!=='occasionsDesktop')return false;
    if(row){
      const kind=row.kind;
      if(['event','task','habit'].includes(kind)){
        if(row.friendId){
          if(globalThis.FriendActivity?.hidden('friend',row.friendId))return false;
          goToSearchResult({kind:'friend-activity',friendId:row.friendId,date:row.date});return true;
        }
        const item=(kind==='event'&&typeof calendarEventRows==='function'?calendarEventRows():(state[kind+'s']||[])).find(i=>String(i.id)===String(row.id));if(!allowed(item,kind))return false;
        goToSearchResult({id:item.id,kind,date:row.date,groupId:item.groupId});return true;
      }
      if(kind==='occasion'){
        const d=parseDateKey(row.date),item=(visibleOccasionsForDate(d)||[]).find(o=>o.key===row.id);if(!item)return false;
        goToSearchResult({kind:'occasion',date:row.date});state.occasionEditorKey=item.key;render();return true;
      }
    }
    const index=deskKeys().indexOf(source);if(index<0)return false;
    state.activeDesktopIndex=index;state.menuPanelOpen=false;render();return true;
  }
  return {get,open};
})();
