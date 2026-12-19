/* Opt-in sample sandbox. Never enabled on the production API host. */
(function(){
 if(new URLSearchParams(location.search).get('examples')!=='1'||/^(www\.)?toojibee\.ir$/.test(location.hostname))return;
 const prefix='tj-example-sandbox:',proto=Storage.prototype,get=proto.getItem,set=proto.setItem,remove=proto.removeItem,key=proto.key,clear=proto.clear;
 window.TOOJIBEE_EXAMPLES=true;
 proto.getItem=function(k){return get.call(this,this===localStorage?prefix+k:k);};
 proto.setItem=function(k,v){return set.call(this,this===localStorage?prefix+k:k,v);};
 proto.removeItem=function(k){return remove.call(this,this===localStorage?prefix+k:k);};
 proto.clear=function(){if(this!==localStorage)return clear.call(this);const keys=[];for(let i=0;i<this.length;i++){const k=key.call(this,i);if(k.startsWith(prefix))keys.push(k);}keys.forEach(k=>remove.call(this,k));};
})();
