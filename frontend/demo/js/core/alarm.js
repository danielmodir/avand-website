/* Foreground web fallback. The Android bridge owns locked/background alarms. */
const AppAlarm=(()=>{
  let active=null,overlay=null,returnFocus=null,priorInert=false,toneTimer=null,timeout=null,context=null;
  const queue=[],snoozes=new Map();
  const owner=()=>String(state.profile?.userId||'');
  function arm(){
    try{
      const Audio=window.AudioContext||window.webkitAudioContext;
      if(!Audio)return Promise.resolve(false);
      context=context||new Audio();
      return context.resume().then(()=>context.state==='running').catch(()=>false);
    }catch(e){return Promise.resolve(false);}
  }
  function stopTone(){clearInterval(toneTimer);toneTimer=null;try{context?.suspend()?.catch(()=>{});}catch(e){}}
  async function startTone(){
    const slot=active?.slot;
    if(!await arm()||!active||active.slot!==slot)return;
    const pulse=()=>{
      if(!active)return;
      try{const oscillator=context.createOscillator(),gain=context.createGain(),now=context.currentTime;
        oscillator.type='sine';oscillator.frequency.setValueAtTime(740,now);oscillator.frequency.setValueAtTime(880,now+.22);
        gain.gain.setValueAtTime(.0001,now);gain.gain.exponentialRampToValueAtTime(.1,now+.03);gain.gain.setValueAtTime(.1,now+.42);gain.gain.exponentialRampToValueAtTime(.0001,now+.48);
        oscillator.connect(gain);gain.connect(context.destination);oscillator.start(now);oscillator.stop(now+.5);
        oscillator.onended=()=>{oscillator.disconnect();gain.disconnect();};
      }catch(e){}
    };
    clearInterval(toneTimer);pulse();toneTimer=setInterval(pulse,1100);
  }
  function dismiss(all=false){
    if(!active)return;
    active=null;stopTone();clearTimeout(timeout);timeout=null;overlay?.remove();overlay=null;
    const device=document.getElementById('device');if(device)device.inert=priorInert;
    if(returnFocus?.isConnected)returnFocus.focus({preventScroll:true});
    if(all)queue.length=0;else{const next=queue.shift();if(next)show(next);}
  }
  function snooze(automatic = false){
    if(!active) return;
    if(automatic && active.snoozed){dismiss();return;}
    const target={...active,snoozed:true,slot:'snooze|'+active.slot+'|'+Date.now()};
    const entry={owner:target.owner,timer:setTimeout(()=>{
      if(target.owner!==owner() || state.guest || state.settings.notifications===false){snoozes.delete(target.slot);return;}
      if(show(target)) snoozes.delete(target.slot);
      else entry.ready=target;
    },600000)};
    snoozes.set(target.slot,entry);
    dismiss();
  }
  function show(record){
    if(document.hidden)return false;
    const r={title:String(record.title||''),body:String(record.body||''),slot:String(record.slot||'preview|'+Date.now()),kind:record.kind||'',id:record.id||'',date:record.date||dateKey(today),owner:owner(),snoozed:!!record.snoozed};
    if(active){if(active.slot!==r.slot&&!queue.some(x=>x.slot===r.slot)&&queue.length<8)queue.push(r);return true;}
    active=r;returnFocus=document.activeElement;
    const device=document.getElementById('device');priorInert=!!device?.inert;if(device)device.inert=true;
    overlay=document.createElement('section');overlay.className='app-alarm-layer';overlay.setAttribute('role','alertdialog');overlay.setAttribute('aria-modal','true');overlay.setAttribute('aria-labelledby','app-alarm-title');overlay.setAttribute('dir',lang()==='fa'?'rtl':'ltr');
    const logo=document.querySelector('#app-banner .app-banner-mark img')?.src||'../assets/icons/logo.svg?v=tj9';
    overlay.innerHTML=`<div class="app-alarm-content"><span class="app-alarm-kicker">${t('alarmTitle')}</span><div class="app-alarm-mark"><img src="${escapeAttr(logo)}" alt="${escapeAttr(t('appName'))}"></div><h1 id="app-alarm-title">${escapeHtml(r.title)}</h1>${r.body?`<p>${escapeHtml(r.body)}</p>`:''}<div class="app-alarm-actions"><button type="button" class="btn btn-primary" data-alarm="dismiss">${t('alarmDismiss')}</button><button type="button" class="btn btn-outline" data-alarm="snooze">${t('alarmSnooze')}</button>${r.id?`<button type="button" class="btn btn-outline" data-alarm="open">${t('alarmOpenItem')}</button>`:''}</div><button type="button" class="app-alarm-sound" data-alarm="sound">${t('alarmPlaySound')}</button></div>`;
    overlay.addEventListener('click',e=>{
      const action=e.target.closest('[data-alarm]')?.dataset.alarm;
      if(action==='dismiss')dismiss();
      if(action==='open'){const target=active;dismiss(true);if(target)openReminderTarget(target);}
      if(action==='sound')startTone();
      if(action==='snooze')snooze();
    });
    overlay.addEventListener('keydown',e=>{
      if(['Escape','AudioVolumeUp','AudioVolumeDown'].includes(e.key)){e.preventDefault();e.stopPropagation();dismiss();}
      if(e.key==='Tab'){const buttons=[...overlay.querySelectorAll('button')],first=buttons[0],last=buttons[buttons.length-1];if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus();}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus();}}
    });
    document.body.appendChild(overlay);overlay.querySelector('button').focus();
    startTone();timeout=setTimeout(()=>snooze(true),120000);return true;
  }
  async function preview(title,body){
    const record={title,body,slot:'preview|'+Date.now(),kind:'',id:'',date:dateKey(today)};
    if(androidApp&&typeof androidApp.showAlarm==='function'){
      const permission=await askNotificationPermission();
      if(permission==='granted'){androidApp.showAlarm(record.title,record.body,record.slot,'','',record.date);return;}
    }
    arm();show(record);
  }
  function syncOwner(){
    const uid=owner();if(active&&(active.owner!==uid||state.guest||(!state.settings.notifications&&!active.slot.startsWith('preview|'))))dismiss(true);
    for(const[key,row]of snoozes)if(row.owner!==uid||state.guest||state.settings.notifications===false){clearTimeout(row.timer);snoozes.delete(key);}
  }
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden)return;
    syncOwner();
    for(const [key,row] of snoozes)if(row.ready && show(row.ready))snoozes.delete(key);
  });
  return {arm,show,preview,dismiss,syncOwner,isOpen:()=>!!active};
})();

function alarmDeliveryOptionsHtml(){
  let native=!!androidApp&&typeof androidApp.showAlarm==='function',fullScreen=true;
  if(native)try{fullScreen=JSON.parse(androidApp.reminderHealth()).fullScreen!==false;}catch(e){}
  return `<div class="alarm-delivery-options"><button type="button" class="btn btn-outline btn-small" id="alarm-preview">${t('alarmPreview')}</button>${native&&!fullScreen?`<button type="button" class="btn btn-outline btn-small" id="alarm-permission-settings">${t('alarmPermission')}</button>`:''}<p>${t(native?'alarmNativeHint':androidApp?'alarmUpdateHint':'alarmWebHint')}</p></div>`;
}
