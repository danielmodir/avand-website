/* Private, read-only overlay. Never saved to /sync, backups or guest storage. */
const GoogleCalendar = (() => {
  let owner = null, status = null, events = [], pending = null, epoch = 0, lastCheck = 0;
  function available(){ return !REAL_LOGIN_DISABLED && !state.guest && Cloud.hasSession() && !!Cloud.googleCalendar; }
  function clear(){ owner=null;status=null;events=[];viewed=null;pending=null;lastCheck=0;epoch++; }
  function rows(){ return available() && owner === state.profile.userId ? events : []; }
  function forDate(date){
    const key=dateKey(date);
    return rows().filter(event=>occursOnDate(event,date)).map(event=>({...event,
      startTime:key===event.date?event.startTime:null,endTime:key===(event.endDate||event.date)?event.endTime:null}));
  }
  async function refresh(action){
    if(!available())return;
    if(pending)return pending;
    const uid=state.profile.userId, generation=epoch;
    owner=uid;
    const work=(async()=>{
      try{
        const result=await Cloud.googleCalendar(action);
        if(generation!==epoch || !available() || state.profile.userId!==uid)return;
        if(action==='connect'){
          const url=new URL(result.url);
          if(url.origin!=='https://accounts.google.com')throw Error('invalid_redirect');
          location.href=url.href;return;
        }
        status=result;events=(result.events||[]).map(row=>({...row,externalSource:'google'}));lastCheck=Date.now();
        if(action==='disconnect')viewed=null;
      }catch(e){if(generation===epoch && available() && state.profile.userId===uid)status={...(status||{}),error:'google_calendar_failed'};}
      finally{if(generation===epoch){pending=null;render();}}
    })();
    pending=work;render();return work;
  }
  async function check(){
    if(!available() || document.hidden || pending || Date.now()-lastCheck<900000)return;
    await refresh();
    if(status?.connected)await refresh('sync');
  }
  function page(){
    if(!available())return subHeader(t('googleCalendar'))+`<p class="sub">${t('googleCalendarSignIn')}</p>`;
    const connected=!!status?.connected,busy=!!pending;
    return subHeader(t('googleCalendar'))+`<p class="sub">${t('googleCalendarHint')}</p>
      <div class="settings-row"><div><div class="lbl">${t(connected?'googleCalendarConnected':'googleCalendarDisconnected')}</div>
      ${status?.synced_at?`<div class="sub"><bdi>${escapeHtml(new Date(status.synced_at).toLocaleString(lang()==='fa'?'fa-IR':'en-GB'))}</bdi></div>`:''}</div></div>
      ${status?.error?`<p role="status" class="sub">${t('googleCalendarError')}</p>`:''}
      ${!status&&!busy?`<p class="sub">${t('googleCalendarError')}</p>`:''}
      <div class="menu-list">
      <button type="button" class="btn btn-primary" data-action="google-calendar" data-op="${connected?'sync':'connect'}" ${busy||(!connected&&!status?.enabled)?'disabled':''}>${t(busy?'googleCalendarLoading':connected?'googleCalendarSync':'googleCalendarConnect')}</button>
      ${connected?`<button type="button" class="btn" data-action="google-calendar" data-op="disconnect" ${busy?'disabled':''}>${t('googleCalendarDisconnect')}</button>`:''}
      ${status&&!status.enabled&&!connected?`<p class="sub">${t('googleCalendarDisabled')}</p>`:''}</div>`;
  }
  let viewed = null;
  function view(item){viewed=item;state.menuPanelOpen=true;state.menuSubView='google-calendar-event';render();}
  function detail(){return subHeader(t('googleCalendar'))+(available()&&viewed?`<div class="lbl">${escapeHtml(viewed.title)}</div><p class="sub"><bdi>${escapeHtml(viewed.date)} ${escapeHtml(viewed.startTime||'')} — ${escapeHtml(viewed.endDate||viewed.date)} ${escapeHtml(viewed.endTime||'')}</bdi></p><p class="sub">${t('googleCalendarReadOnly')}</p><p>${escapeHtml(viewed.location||'')}</p><p class="sub">${escapeHtml(viewed.description||'')}</p>`:'');}
  function takeRedirect(){
    const match=/#google_calendar=([^&]+)/.exec(location.hash);if(!match)return;
    history.replaceState(null,'',location.pathname+location.search);
    if(!available())return;
    state.menuPanelOpen=true;state.menuSubView='google-calendar';
    if(match[1]!=='connected')showToast(t('googleCalendarError'));
  }
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)check();});
  setInterval(check,900000);
  return {rows,forDate,clear,refresh,check,page,view,detail,takeRedirect};
})();
function calendarEventRows(){return state.events.concat(GoogleCalendar.rows());}
