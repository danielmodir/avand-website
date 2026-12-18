/* Public reference data only, requested from our own server. No provider SDKs. */
const LiveWidgets=(()=>{
 let market=null,weather=null,marketBusy=false,weatherBusy=false,marketChecked=0,weatherChecked=0,location=null,locationError='',index=0,paused=false,gesture=null,weatherOwner=null,locationEpoch=0;
 const ids=['usd','eur','silver-999','gold-18k'];
 let snapshotRequest, cityWeather = null;
 const fresh = value => Date.now() - Date.parse(value) < 60 * 60 * 1000;
 function loadSnapshot(){
  if(!snapshotRequest) snapshotRequest = publicCalendarFile('public-widgets.json').then(data=>{
   if(!market && data?.market?.items?.length) market = data.market;
   if(Number.isFinite(data?.weather?.temperature)) cityWeather = data.weather;
   MainDashboard.refresh();
  }).catch(()=>{});
  return snapshotRequest;
 }
 const markets = () => market?.items?.map(row=>row.id).filter(id=>ids.includes(id)) || ['usd'];

 const api=()=>TOOJIBEE_CONFIG.publicDataBase||TOOJIBEE_CONFIG.apiBase||'';
 const esc=value=>escapeHtml(String(value??''));
 const when=value=>{const d=new Date(value);return Number.isFinite(d.getTime())?d.toLocaleString(lang()==='fa'?'fa-IR':'en-GB',{month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'}):'—';};
 async function get(path){
  const base=api();if(!base)throw Error('offline');
  const url=new URL(base+path,locationOrigin());if(url.origin!==locationOrigin())throw Error('origin');
  const ctrl=typeof AbortController==='function'?new AbortController():null;let timer;
  const deadline=new Promise((_,reject)=>{timer=setTimeout(()=>{if(ctrl)ctrl.abort();reject(Error('timeout'));},10000);});
  const request=(async()=>{const response=await fetch(url.href,{...(ctrl?{signal:ctrl.signal}:{}),credentials:'omit',cache:'no-store'});if(!response.ok)throw Error('unavailable');return await response.json();})();
  try{return await Promise.race([request,deadline]);}finally{clearTimeout(timer);}
 }
 function locationOrigin(){return window.location.origin;}
 const currentOwner=()=>String(state.profile.userId||'')+'|'+!!state.guest;
 function syncWeatherOwner(){if(weatherOwner!==currentOwner()){weatherOwner=currentOwner();locationEpoch++;location=null;weather=null;weatherBusy=false;weatherChecked=0;locationError='';}}
 async function refreshMarket(){
  if(marketBusy||Date.now()-marketChecked<600000||!api())return;
  marketBusy=true;marketChecked=Date.now();
  try{const response=await get('/public/market');if(!Array.isArray(response.items))throw Error('invalid');const items=ids.map(id=>response.items.find(r=>r.id===id)).filter(r=>r&&Number.isFinite(r.price_toman)&&r.price_toman>0&&Number.isFinite(Date.parse(r.updated_at)));if(!items.length)throw Error('empty');market={...response,items};}catch(e){if(market)market.stale=true;}finally{marketBusy=false;MainDashboard.refresh();}
 }
 async function refreshWeather(){
  if(weatherBusy||!location||!api()||Date.now()-weatherChecked<900000)return;
  const point=location;weatherBusy=true;weatherChecked=Date.now();
  try{const response=await get('/public/weather?lat='+point.lat+'&lon='+point.lon);if(typeof response.temperature!=='number'||!Number.isFinite(response.temperature)||!Number.isFinite(Date.parse(response.updated_at)))throw Error('invalid');if(point===location&&weatherOwner===currentOwner()){weather=response;locationError='';}}catch(e){if(point===location&&weatherOwner===currentOwner()){locationError='liveUnavailable';if(weather)weather.stale=true;}}finally{if(point===location&&weatherOwner===currentOwner())weatherBusy=false;MainDashboard.refresh();}
 }
 function locate(){
  syncWeatherOwner();
  if(!api()){locationError='liveNeedsConnection';MainDashboard.refresh();return;}
  if(weatherBusy)return;
  if(!navigator.geolocation){locationError='weatherDenied';MainDashboard.refresh();return;}
  weatherBusy=true;locationError='';const epoch=locationEpoch,owner=weatherOwner;MainDashboard.refresh();
  navigator.geolocation.getCurrentPosition(pos=>{if(epoch!==locationEpoch||owner!==currentOwner())return;weatherBusy=false;location={lat:Math.round(pos.coords.latitude*10)/10,lon:Math.round(pos.coords.longitude*10)/10};weather=null;weatherChecked=0;refreshWeather();},()=>{if(epoch!==locationEpoch||owner!==currentOwner())return;weatherBusy=false;locationError='weatherDenied';MainDashboard.refresh();},{enableHighAccuracy:false,timeout:10000,maximumAge:900000});
 }
 function marketHtml(){
  Promise.resolve().then(loadSnapshot).then(refreshMarket);
  const choices = markets(), id = choices[index % choices.length];
  const row=market?.items.find(entry=>entry.id===id);
  const stale = row && (row.stale || market.stale || !fresh(row.updated_at));
  const price = row ? dig(financeDisplayNumber(Math.round(row.price_toman),pref('financeInRial'))) : '—';
  return `<section class="live-market" data-live-market tabindex="0" aria-label="${t('dashW12')}">
    <span class="live-market-name">${t('market_'+id)}</span>
    <div class="live-market-slide"><strong dir="auto">${esc(price)}</strong>${row?`<small>${t(pref('financeInRial')?'financeRial':'financeToman')}</small>`:''}</div>
    <small class="live-data-status">${row?esc(t('liveDataAsOf'))+' '+esc(when(row.updated_at))+(stale?' · '+t('liveStale'):''):t('liveUnavailable')}</small>
    ${choices.length>1?`<div class="live-market-footer"><div class="live-market-dots">${choices.map((key,i)=>`<button type="button" aria-label="${esc(t('market_'+key))}" data-market-index="${i}" aria-pressed="${key===id}"><span></span></button>`).join('')}</div>
    <button type="button" class="live-pause" data-market-pause aria-label="${esc(t(paused?'livePlay':'livePause'))}" aria-pressed="${paused}">${paused?'▶':'Ⅱ'}</button></div>`:''}
    ${row?`<small class="live-data-source">NerkhAra</small>`:''}
  </section>`;
 }
 function weatherHtml(){
  syncWeatherOwner();
  Promise.resolve().then(loadSnapshot);
  if(location)Promise.resolve().then(refreshWeather);
  const reading=weather || cityWeather;
  const code=reading?.code,condition=code===0?'weatherClear':code<=3?'weatherCloud':code<=48?'weatherFog':code<=67?'weatherRain':code<=77?'weatherSnow':code<=86?'weatherRain':'weatherStorm';
  const cloud='<path d="M7 18h10a4 4 0 0 0 0-8h-.5A6 6 0 0 0 5 12a3 3 0 0 0 2 6Z"/>';
  const sun='<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1 1m12 12 1 1M19 5l-1 1M6 18l-1 1"/>';
  const symbol=code===0?sun:cloud+(code>=51?'<path d="m9 20-1 2m5-2-1 2m5-2-1 2"/>':'');
  return `<section class="live-weather" aria-label="${t('dashW13')}">
    <div class="live-weather-place">${t(weather?'weatherNearYou':'weatherTehran')}</div>
    <div class="live-weather-reading"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true">${symbol}</svg><strong dir="ltr">${reading?esc(dig(Math.round(reading.temperature)))+'°':'—'}</strong></div>
    <small>${reading?esc(t(condition)):t(weatherBusy?'weatherLoading':'liveUnavailable')}</small>
    ${reading?`<small class="live-data-status">${esc(t('liveDataAsOf'))} ${esc(when(reading.updated_at))}${reading.stale||!fresh(reading.updated_at)?' · '+t('liveStale'):''}</small>`:''}
    ${reading?.source==='MET Norway'?`<small class="live-data-source">${t('weatherSourceCredit')}</small>`:''}
    ${api()?`<button type="button" class="link-btn" data-weather-locate ${weatherBusy?'disabled':''}>${t('weatherLocate')}</button>`:''}
    ${locationError?`<small role="status">${t(locationError)}</small>`:''}
  </section>`;
 }
 function move(n){const count=markets().length;index=(n+count)%count;MainDashboard.refresh();}
 document.addEventListener('click',e=>{const dot=e.target.closest('[data-market-index]');if(dot){move(Number(dot.dataset.marketIndex));return;}if(e.target.closest('[data-market-pause]')){paused=!paused;MainDashboard.refresh();}if(e.target.closest('[data-weather-locate]'))locate();});
 document.addEventListener('keydown',e=>{if(!e.target.closest('[data-live-market]')||!['ArrowLeft','ArrowRight'].includes(e.key))return;e.preventDefault();move(index+(e.key==='ArrowRight'?1:-1));});
 document.addEventListener('pointerdown',e=>{const el=e.target.closest('[data-live-market]');if(el&&!e.target.closest('button'))gesture={x:e.clientX,y:e.clientY,id:e.pointerId,el};});
 document.addEventListener('pointerup',e=>{if(!gesture||gesture.id!==e.pointerId)return;const g=gesture;gesture=null;const dx=e.clientX-g.x,dy=e.clientY-g.y;if(Math.abs(dx)>32&&Math.abs(dx)>Math.abs(dy)*1.5){e.stopPropagation();move(index+(dx<0?1:-1));}});
 document.addEventListener('pointercancel',()=>{gesture=null;});
 setInterval(()=>{if(document.hidden||paused||matchMedia('(prefers-reduced-motion: reduce)').matches||!document.querySelector('[data-live-market]')||document.querySelector('.dashboard-editing')||document.activeElement?.closest('[data-live-market]'))return;move(index+1);},5000);
 return {render:type=>type==='W12'?marketHtml():weatherHtml()};
})();
