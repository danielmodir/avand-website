/* Optional, consent-gated, first-party aggregate diagnostics. No content/URLs/IDs. */
(function(global){
  'use strict';
  const buffered=document.currentScript?.dataset.buffered==='true',visibleAtStart=document.visibilityState!=='hidden';
  let lcp=null,renderMax=null,renderCount=0,sent=false;
  const samples=[];
  function on(){return typeof statsOn==='function'&&statsOn()}
  function clearConsent(){lcp=null;renderMax=null;renderCount=0;samples.length=0;sent=false}
  function rendered(ms){
    if(!on())return;
    if(!Number.isFinite(ms)||ms<0)return;
    renderCount++;renderMax=Math.max(renderMax||0,ms);samples.push(Math.round(ms));if(samples.length>40)samples.shift();
  }
  if(global.PerformanceObserver){
    try{new PerformanceObserver(list=>{if(!on()||!visibleAtStart)return;for(const entry of list.getEntries())if(Number.isFinite(entry.startTime))lcp=entry.startTime}).observe({type:'largest-contentful-paint',buffered})}catch(_){}
  }
  function flush(){
    if(!on()){clearConsent();return}
    if(sent)return;
    if(lcp!==null)trackEvent(lcp<=2500?'perf_lcp_good':lcp<=4000?'perf_lcp_mid':'perf_lcp_slow');
    if(renderMax!==null)trackEvent(renderMax<=50?'perf_render_good':'perf_render_slow');
    sent=true;
  }
  document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden')flush()});
  global.addEventListener('pagehide',flush);
  global.PerformanceDiagnostics={rendered,clearConsent,flush,snapshot:()=>({lcpCandidateMs:lcp===null?null:Math.round(lcp),renderCount,renderMaxMs:renderMax===null?null:Math.round(renderMax),recentRenderMs:samples.slice()})};
})(window);
