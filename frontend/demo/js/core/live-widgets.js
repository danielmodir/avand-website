/* Public widgets read the app's public snapshot and same-origin API. */
const LiveWidgets=(()=>{
  const ids=['usd','eur','silver-999','gold-18k'];
  const marketSymbols={usd:'$',eur:'€','silver-999':'Ag','gold-18k':'Au'};
  const refreshTime=10*60*1000, retryTime=30*1000;
  let snapshot={}, market=null, localWeather=null;
  let snapshotPending=false, snapshotNext=0, marketPending=false, marketNext=0;
  let marketIndex=0, location=null, locationPending=false, locationError='', weatherNext=0, weatherOwner='', locationEpoch=0;
  let marketPointer=null, marketResume=0, lastMarketSwipe=0;

  const api=()=>{
    try{
      const base=TOOJIBEE_CONFIG.publicDataBase||TOOJIBEE_CONFIG.apiBase;
      const url=base&&new URL(base,window.location.href);
      return url?.origin===window.location.origin ? url.href.replace(/\/$/,'') : '';
    }catch(e){return '';}
  };
  const esc=value=>escapeHtml(String(value??''));
  const timeMs=value=>Date.parse(value);
  const items=response=>ids.map(id=>response?.items?.find?.(row=>row.id===id)).filter(row=>
    row && Number.isFinite(row.price_toman) && row.price_toman>0 && Number.isFinite(timeMs(row.updated_at)));
  const validWeather=row=>row && Number.isFinite(row.temperature) && Number.isInteger(row.code) && Number.isFinite(timeMs(row.updated_at));
  const owner=()=>String(state.profile.userId||'')+'|'+!!state.guest;
  function slideMarket(previous,next,direction){
    const outgoing=previous.querySelector('.live-market-quote:not(.live-market-outgoing)'), incoming=next.querySelector('.live-market-quote');
    if(!direction||!outgoing||!incoming?.animate||window.matchMedia('(prefers-reduced-motion: reduce)').matches)return;
    const copy=outgoing.cloneNode(true);
    copy.classList.add('live-market-outgoing');
    copy.setAttribute('aria-hidden','true');
    incoming.before(copy);
    const distance=100*direction*(next.dir==='rtl'?1:-1);
    const timing={duration:280,easing:'cubic-bezier(.22,1,.36,1)'};
    copy.animate([{transform:'translateX(0)'},{transform:`translateX(${distance}%)`}],timing).finished.then(()=>copy.remove(),()=>copy.remove());
    incoming.animate([{transform:`translateX(${-distance}%)`},{transform:'translateX(0)'}],timing);
  }
  function refresh(direction=0){
    for(const node of document.querySelectorAll('[data-live-widget]')){
      if(node===marketPointer?.node)continue;
      const html=node.dataset.liveWidget==='market'?marketHtml():weatherHtml();
      const next=document.createElement('template');
      next.innerHTML=html;
      const replacement=next.content.firstElementChild;
      if(!replacement||node.isEqualNode(replacement))continue;
      const action=document.activeElement?.closest('[data-live-action]');
      const focus=node.contains(action)?action.dataset.liveAction:'';
      node.replaceWith(replacement);
      if(node.dataset.liveWidget==='market')slideMarket(node,replacement,direction);
      if(focus)replacement.querySelector(`[data-live-action="${focus}"]`)?.focus({preventScroll:true});
    }
  }

  async function get(url,cache){
    const ctrl=typeof AbortController==='function'?new AbortController():null;
    let timer;
    const timeout=new Promise((_,reject)=>{
      timer=setTimeout(()=>{ctrl?.abort();reject(Error('timeout'));},8000);
    });
    try{
      return await Promise.race([timeout,(async()=>{
        const response=await fetch(url,{signal:ctrl?.signal,cache,credentials:'omit'});
        if(!response.ok) throw Error('unavailable');
        return await response.json();
      })()]);
    }finally{clearTimeout(timer);}
  }
  async function loadSnapshot(force=false){
    if(snapshotPending||!force&&Date.now()<snapshotNext)return;
    snapshotPending=true;
    try{
      const url=new URL('../assets/data/public-widgets.json',window.location.href);
      const data=await get(url.href,'no-cache');
      if(!items(data?.market).length&&!validWeather(data?.weather))throw Error('empty_snapshot');
      snapshot={market:items(data.market).length?data.market:snapshot.market,
        weather:validWeather(data.weather)?data.weather:snapshot.weather};
      snapshotNext=Date.now()+refreshTime;
    } catch(e){snapshotNext=Date.now()+retryTime;}
    finally{snapshotPending=false;refresh();}
  }
  async function loadMarket(force=false){
    const base=api();
    if(!base||marketPending||!force&&Date.now()<marketNext)return;
    marketPending=true;
    try{
      const data=await get(base+'/public/market','no-cache');
      if(!items(data).length)throw Error('empty_market');
      market=data;
      marketNext=Date.now()+refreshTime;
    }catch(e){marketNext=Date.now()+retryTime;}
    finally{marketPending=false;refresh();}
  }
  function marketRows(){
    const published=items(snapshot.market), live=items(market);
    return ids.map(id=>{
      const a=published.find(row=>row.id===id),b=live.find(row=>row.id===id);
      return b&&(!a||timeMs(b.updated_at)>=timeMs(a.updated_at))?{...b,stale:b.stale||market.stale}:a;
    }).filter(Boolean);
  }
  function weatherForTehran(){
    const latest=snapshot.weather;
    const forecast=Array.isArray(latest?.forecast)?latest.forecast.filter(validWeather):[];
    const now=Date.now();
    let available=null;
    for(const row of forecast){
      if(timeMs(row.updated_at)<=now && (!available||timeMs(row.updated_at)>timeMs(available.updated_at))) available=row;
    }
    return available?{...available,source:latest.source}:latest;
  }
  function resetWeatherOwner(){
    if(weatherOwner===owner())return;
    weatherOwner=owner();locationEpoch++;location=null;localWeather=null;
    locationPending=false;locationError='';weatherNext=0;
  }
  async function loadWeather(force=false){
    const base=api(),point=location,epoch=locationEpoch;
    if(!base||!point||locationPending||!force&&Date.now()<weatherNext)return;
    locationPending=true;
    const active=()=>epoch===locationEpoch&&weatherOwner===owner();
    try{
      const row=await get(base+'/public/weather?lat='+point.lat+'&lon='+point.lon,'no-store');
      if(!validWeather(row))throw Error('invalid_weather');
      if(active()){localWeather=row;locationError='';weatherNext=Date.now()+refreshTime;}
    }catch(e){if(active()){locationError='liveUnavailable';weatherNext=Date.now()+retryTime;}}
    finally{if(active()){locationPending=false;refresh();}}
  }
  function locate(){
    resetWeatherOwner();
    if(!api()||locationPending)return;
    if(!navigator.geolocation){locationError='weatherDenied';refresh();return;}
    locationPending=true;locationError='';
    const epoch=++locationEpoch;
    refresh();
    navigator.geolocation.getCurrentPosition(pos=>{
      if(epoch!==locationEpoch||weatherOwner!==owner())return;
      locationPending=false;localWeather=null;
      location={lat:Math.round(pos.coords.latitude*10)/10,lon:Math.round(pos.coords.longitude*10)/10};
      loadWeather(true);
    },()=>{
      if(epoch!==locationEpoch||weatherOwner!==owner())return;
      locationPending=false;locationError='weatherDenied';refresh();
    },{enableHighAccuracy:false,timeout:10000,maximumAge:900000});
  }

  const locIcon='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="6"/><path d="M12 2v3m0 14v3M2 12h3m14 0h3"/><circle cx="12" cy="12" r="1.5" fill="currentColor" stroke="none"/></svg>';
  const retryIcon='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 5v5h-5M4 19v-5h5m-4 0a7 7 0 0 1 11-7l4 3M4 14l4 3a7 7 0 0 0 11-3"/></svg>';
  function action(kind,label,icon){
    return `<button class="live-action" type="button" data-live-action="${kind}" aria-label="${esc(t(label))}">${icon}</button>`;
  }
  function status(row,source,maxAge){
    const date=new Date(row.updated_at);
    const label=date.toLocaleString(lang()==='fa'?'fa-IR':'en-GB',{month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'});
    const stale=row.stale||Date.now()-date.getTime()>maxAge;
    return `<small class="live-status" title="${esc(source)}"><time datetime="${esc(row.updated_at)}">${esc(label)}</time>${stale?`<span>${t('liveStaleShort')}</span>`:''}</small>`;
  }
  function capsule(kind,title,credit,reading,footer,controls=''){
    const dir=lang()==='fa'?'rtl':'ltr';
    return `<section class="live-capsule live-${kind}" dir="${dir}" data-live-widget="${kind}" aria-label="${esc(title)}">
      <div class="live-heading"><span><strong>${esc(title)}</strong>${credit?`<small>${credit}</small>`:''}</span>${controls}</div>
      ${reading}
      ${footer}
    </section>`;
  }
  function unavailable(initial){
    return `<p class="live-empty" role="status">${t(initial?'liveFetching':'liveUnavailable')}</p>`;
  }
  function marketHtml(){
    Promise.resolve().then(()=>{loadSnapshot();loadMarket();});
    const rows=marketRows(),selected=marketIndex%Math.max(1,rows.length),row=rows[selected];
    const rial=pref('financeInRial'), inFlight=marketPending||snapshotPending||!snapshotNext;
    const reading=row?`<div class="live-reading"><strong dir="ltr">${esc(dig(financeDisplayNumber(Math.round(row.price_toman),rial)))}</strong><small>${t(rial?'financeRial':'financeToman')}</small></div>`:unavailable(inFlight);
    const pages=rows.length>1?`<div class="live-market-pages">${rows.map((entry,i)=>`<button type="button" class="live-market-dot" data-live-action="market-pick-${i}" aria-label="${esc(t('market_'+entry.id))}" aria-pressed="${selected===i}"></button>`).join('')}</div>`:'';
    const icon=row?`<span class="live-market-symbol" aria-hidden="true" dir="ltr">${marketSymbols[row.id]}</span>`:action('market-refresh','liveRefresh',retryIcon);
    const title=t('market_'+(row?.id||'usd'));
    return `<section class="live-capsule live-market" dir="${lang()==='fa'?'rtl':'ltr'}" data-live-widget="market" aria-label="${esc(title)}">
      <div class="live-market-frame"><div class="live-market-quote">
        <div class="live-heading"><span><strong>${esc(title)}</strong></span>${icon}</div>
        ${reading}
      </div></div>${pages}
    </section>`;
  }
  function weatherHtml(){
    resetWeatherOwner();
    Promise.resolve().then(()=>{loadSnapshot();loadWeather();});
    const row=localWeather||weatherForTehran();
    const code=row?.code,condition=code===0?'weatherClear':code<=3?'weatherCloud':code<=48?'weatherFog':code<=67?'weatherRain':code<=77?'weatherSnow':code<=86?'weatherRain':'weatherStorm';
    const sun='<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1 1m12 12 1 1M19 5l-1 1M6 18l-1 1"/>';
    const cloud='<path d="M7 17h10a4 4 0 0 0 0-8h-.5A6 6 0 0 0 5 11a3 3 0 0 0 2 6Z"/>';
    const symbol=code===0?sun:cloud+(code>=51?'<path d="m9 19-1 2m5-2-1 2m5-2-1 2"/>':'');
    const icon=`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true">${symbol}</svg>`;
    const reading=row?`<div class="live-reading">${icon}<strong dir="ltr">${esc(dig(Math.round(row.temperature)))}°</strong><small>${t(condition)}</small></div>`:unavailable(snapshotPending||!snapshotNext||locationPending);
    const source=row?.source==='MET Norway'?t('weatherSourceCredit'):row?.source||'';
    const footer=locationError?`<small class="live-status" role="status">${t(locationError)}</small>`:row?status(row,source,90*60000):'';
    const credit=row?.source==='MET Norway'?`<a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener" aria-label="${esc(source+' · CC BY 4.0')}">MET Norway</a>`:'';
    return capsule('weather',t(localWeather?'weatherNearYou':'weatherTehran'),credit,reading,footer,
      api()?action('weather-locate','weatherLocate',locIcon):row?'':action('weather-refresh','liveRefresh',retryIcon));
  }

  function selectMarket(index,manual){
    const count=marketRows().length;
    if(count<2)return;
    const next=(index%count+count)%count, direction=Math.sign(index-marketIndex%count);
    if(manual)marketResume=Date.now()+9000;
    if(next===marketIndex%count)return;
    marketIndex=next;
    refresh(direction);
  }
  document.addEventListener('pointerdown',e=>{
    const node=e.target.closest('.live-market');
    if(!node||node.closest('[inert], [hidden]')||!e.isPrimary||e.button!==0)return;
    marketPointer={node,id:e.pointerId,x:e.clientX,y:e.clientY};
  });
  document.addEventListener('pointercancel',e=>{
    if(marketPointer?.id===e.pointerId)marketPointer=null;
  });
  document.addEventListener('pointerup',e=>{
    if(marketPointer?.id!==e.pointerId)return;
    const {node,x,y}=marketPointer;
    marketPointer=null;
    const dx=e.clientX-x,dy=e.clientY-y;
    if(!node.isConnected||Math.abs(dx)<28||Math.abs(dx)<Math.abs(dy)*1.25)return;
    lastMarketSwipe=Date.now();
    selectMarket(marketIndex+(dx*(node.dir==='rtl'?1:-1)>0?1:-1),true);
  });
  document.addEventListener('click',e=>{
    const button=e.target.closest('[data-live-action]');
    if(!button)return;
    const pick=button.dataset.liveAction.match(/^market-pick-(\d+)$/);
    if(pick&&Date.now()-lastMarketSwipe>350)selectMarket(Number(pick[1]),true);
    if(button.dataset.liveAction==='market-refresh'){loadSnapshot(true);loadMarket(true);}
    if(button.dataset.liveAction==='weather-refresh')loadSnapshot(true);
    if(button.dataset.liveAction==='weather-locate')locate();
  });
  setInterval(()=>{
    if(document.hidden||marketPointer||Date.now()<marketResume)return;
    const widget=document.querySelector('.main-dashboard:not(.dashboard-editing) .live-market');
    if(!widget||widget.closest('[hidden]')||widget.matches(':focus-within'))return;
    if(window.matchMedia('(hover: hover)').matches&&widget.matches(':hover'))return;
    const rect=widget.getBoundingClientRect(),panel=widget.closest('.desktop-pane')?.getBoundingClientRect();
    if(!rect.width||rect.bottom<=0||rect.top>=window.innerHeight||rect.right<=0||rect.left>=window.innerWidth)return;
    if(panel&&(rect.bottom<=panel.top||rect.top>=panel.bottom))return;
    selectMarket(marketIndex+1,false);
  },6000);
  setInterval(()=>{
    if(!document.hidden&&document.querySelector('.main-dashboard:not(.dashboard-editing) [data-live-widget]'))refresh();
  },30000);
  window.addEventListener('online',()=>{
    snapshotNext=0;marketNext=0;weatherNext=0;
    if(document.querySelector('[data-live-widget]'))refresh();
  });
  return {render:type=>type==='W12'?marketHtml():weatherHtml()};
})();
