/* Shared transport policy. Reference cache is public calendar data only. */
(function(global){
  'use strict';
  const pending=new Map(), references=new Map(), referenceValues=new Map(), actions=new Map();
  const SEARCH_DELAY=350, DAY=86400000;
  function stringify(value){
    return JSON.stringify(value,function(key,item){
      if(typeof item==='number'&&!Number.isFinite(item))throw new TypeError('Non-finite API number');
      if(item===undefined&&Array.isArray(this))throw new TypeError('Undefined API array member');
      return item;
    });
  }
  function body(path,value){
    // Blank optional activity dates are null on both APIs; local form strings stay local.
    if(/^\/social\/friend-activities\/?$/.test(path)&&value&&typeof value==='object'){
      const next={...value};if(next.date===''||next.date===undefined)next.date=null;return next;
    }
    return value;
  }
  function once(map,key,work){
    if(map.has(key))return map.get(key);
    const result=Promise.resolve().then(work);map.set(key,result);
    result.finally(()=>{if(map.get(key)===result)map.delete(key)}).catch(()=>{});return result;
  }
  function reference(key,load,ttl=DAY){
    const cacheKey='toojibee-reference-v1:'+key;
    const memory=referenceValues.get(cacheKey);if(memory&&memory.until>Date.now())return Promise.resolve(memory.value);
    return once(references,cacheKey,async()=>{
      try{const entry=JSON.parse(localStorage.getItem(cacheKey));if(entry&&entry.until>Date.now()&&entry.until<=Date.now()+ttl&&entry.value!==undefined){referenceValues.set(cacheKey,entry);return entry.value}}catch(_){}
      const value=await load();
      const entry={until:Date.now()+ttl,value};referenceValues.set(cacheKey,entry);
      if(referenceValues.size>32)referenceValues.delete(referenceValues.keys().next().value);
      try{localStorage.setItem(cacheKey,stringify(entry))}catch(_){}
      return value;
    });
  }
  function dispatch(method,path,value,scope,send){
    const encoded=typeof global.FormData==='function'&&value instanceof global.FormData?'multipart':stringify(value);
    // Identity/session is part of every private in-flight key. Nothing private enters the reference cache.
    const key=scope+'|'+method+'|'+path+'|'+encoded;
    if(method==='GET'&&/^\/calendar\/(?:occasions\?year=\d{4}|hijri-months)$/.test(path))return reference(scope.split('|')[0]+path,send);
    if(typeof global.FormData==='function'&&value instanceof global.FormData)return send();
    return once(pending,key,send);
  }
  function deadline(work,ms=15000,parentSignal){
    const controller=typeof global.AbortController==='function'?new global.AbortController():null;
    let timer,abort;
    const timeout=new Promise((_,reject)=>{
      timer=setTimeout(()=>{const error=new Error('Request timed out; the server result may be unknown');error.code='request_timeout';error.status=0;error.unknownResult=true;reject(error);controller?.abort()},ms);
      abort=()=>{controller?.abort();const error=new Error('Request cancelled');error.name='AbortError';error.code='request_cancelled';reject(error)};
      if(parentSignal?.aborted)abort();else parentSignal?.addEventListener('abort',abort,{once:true});
    });
    const running=Promise.resolve().then(()=>{if(parentSignal?.aborted){const error=new Error('Request cancelled');error.name='AbortError';throw error}return work(controller?.signal||parentSignal)});
    return Promise.race([running,timeout]).finally(()=>{clearTimeout(timer);parentSignal?.removeEventListener('abort',abort)});
  }
  function action(key,control,work){
    if(actions.has(key))return actions.get(key);
    const wasDisabled=control?.disabled;
    if(control){control.disabled=true;control.setAttribute('aria-busy','true')}
    return once(actions,key,work).finally(()=>{if(control?.isConnected){control.disabled=!!wasDisabled;control.removeAttribute('aria-busy')}});
  }
  global.RequestPolicy={SEARCH_DELAY,stringify,body,dispatch,reference,deadline,action};
})(typeof window==='undefined'?globalThis:window);
