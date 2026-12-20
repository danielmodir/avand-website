/* Display preferences only. No desk data, account balances or period records belong here.
   Layout coordinates are logical columns (RTL is a presentation concern).
   Empty device arrays inherit shared; only edits materialize an override. */
const DashboardModel = (() => {
  const devices = { shared:6, mobile:2, tablet:4, desktop:6 };
  const dimensions = { S:[1,1], M:[2,1], L:[2,2] };
  const specs = [
    ['W01','occasions','occasionsDesktop','SML'],
    ['W02','occasions','occasionsDesktop','SML'],
    ['W03','occasions','occasionsDesktop','SML'],
    ['W04','occasions','occasionsDesktop','SML'],
    ['W05','tasks','planning','SML'],
    ['W06','tasks','planning','SML'],
    ['W07','habits','habitsDesktop','SML'],
    ['W08','habits','habitsDesktop','SML'],
    ['W09','finance','financeDesktop','SM'],
    ['W10','finance','financeDesktop','ML'],
    ['W11','period','periodDesktop','SML'],
    ['W12','finance','financeDesktop','SM'],
    ['W13','occasions','occasionsDesktop','S']
  ];
  const registry = Object.freeze(specs.map(row => Object.freeze({
    type:row[0], category:row[1], desk:row[2], titleKey:'dash'+row[0],
    descriptionKey:'dashDesc'+row[0], sizes:Object.freeze(row[3].split('')),
    defaultSize:['W06','W08','W11','W13'].includes(row[0]) ? 'S' : 'M', sensitive:['W09','W10','W11'].includes(row[0])
  })));
  const lookup = type => registry.find(row => row.type===type);
  const object = value => value && typeof value==='object' && !Array.isArray(value) ? value : {};
  const integer = (value, fallback, max) => Number.isInteger(value) && value>=0 ? Math.min(value,max) : fallback;
  const sizeFor = (type, size) => lookup(type).sizes.includes(size) ? size : lookup(type).defaultSize;
  const deviceFor = device => Object.prototype.hasOwnProperty.call(devices,device) ? device : 'shared';
  const columnsFor = (device, columns) => Number.isInteger(columns) ? Math.max(2,Math.min(6,columns)) : devices[device];
  const now = () => new Date().toISOString();
  function empty() {
    return {schemaVersion:1,onboardingCompleted:false,widgets:[],layouts:{shared:[],mobile:[],tablet:[],desktop:[]},updatedAt:now()};
  }
  function settings(value) {
    const source=object(value), result={};
    if (['daily','weekly','monthly'].includes(source.period)) result.period=source.period;
    if (['today','tomorrow','week','month','upcoming'].includes(source.range)) result.range=source.range;
    if (typeof source.accountId==='string' && /^[a-zA-Z0-9_-]{0,64}$/.test(source.accountId)) result.accountId=source.accountId;
    ['hidden','details','collapsed'].forEach(key => { if(typeof source[key]==='boolean') result[key]=source[key]; });
    return result;
  }
  function normalize(input) {
    const source=object(input), result=empty(), ids=new Set(), types=new Set();
    result.onboardingCompleted=source.onboardingCompleted===true;
    if(typeof source.updatedAt==='string' && source.updatedAt.length<=40 && Number.isFinite(Date.parse(source.updatedAt))) result.updatedAt=new Date(source.updatedAt).toISOString();
    (Array.isArray(source.widgets)?source.widgets:[]).slice(0,100).forEach(raw => {
      const row=object(raw), meta=lookup(row.type);
      if(!meta || types.has(row.type)) return;
      const id=typeof row.id==='string' && /^[a-zA-Z0-9_-]{1,64}$/.test(row.id) ? row.id : row.type;
      if(ids.has(id)) return;
      ids.add(id); types.add(row.type);
      result.widgets.push({id,type:row.type,settings:settings(row.settings)});
    });
    const layouts=object(source.layouts);
    Object.keys(devices).forEach(device => {
      const seen=new Set();
      (Array.isArray(layouts[device])?layouts[device]:[]).slice(0,100).forEach(raw => {
        const row=object(raw), widget=result.widgets.find(w=>w.id===row.id);
        if(!widget || seen.has(row.id)) return;
        seen.add(row.id);
        const requested=Object.keys(dimensions).find(key=>dimensions[key][0]===row.w && dimensions[key][1]===row.h);
        const size=sizeFor(widget.type,requested), dims=dimensions[size];
        result.layouts[device].push({id:widget.id,x:integer(row.x,0,devices[device]-dims[0]),y:integer(row.y,0,1000),w:dims[0],h:dims[1]});
      });
    });
    return result;
  }
  const overlaps = (a,b) => a.x<b.x+b.w && a.x+a.w>b.x && a.y<b.y+b.h && a.y+a.h>b.y;
  function pack(doc, device, columns, priority) {
    const cols=columnsFor(device,columns), saved=doc.layouts[device].length ? doc.layouts[device] : doc.layouts.shared;
    const placed=[], widgets=doc.widgets.slice();
    if(priority) widgets.sort((a,b)=>(a.id===priority?-1:b.id===priority?1:0));
    widgets.forEach(widget => {
      const stored=saved.find(row=>row.id===widget.id);
      const size=sizeFor(widget.type,stored ? Object.keys(dimensions).find(key=>dimensions[key][0]===stored.w && dimensions[key][1]===stored.h) : null);
      const dims=dimensions[size], row={id:widget.id,x:stored?Math.min(stored.x,cols-dims[0]):0,y:stored?stored.y:0,w:dims[0],h:dims[1],size};
      if(!stored || placed.some(other=>overlaps(row,other))) {
        let found=false;
        for(let y=0; y<=1000 && !found; y++) {
          for(let x=0; x<=cols-row.w; x++) {
            row.x=x; row.y=y;
            if(!placed.some(other=>overlaps(row,other))) {found=true;break;}
          }
        }
      }
      placed.push(row);
    });
    return doc.widgets.map(widget=>placed.find(row=>row.id===widget.id));
  }
  function layout(input,device,columns) {
    return pack(normalize(input),deviceFor(device),columns);
  }
  function add(input,type) {
    const doc=normalize(input);
    if(lookup(type) && !doc.widgets.some(widget=>widget.type===type)) {
      let id=type;
      while(doc.widgets.some(widget=>widget.id===id)) id+='-';
      doc.widgets.push({id,type,settings:{}}); doc.updatedAt=now();
    }
    return doc;
  }
  function remove(input,id) {
    const doc=normalize(input);
    if(!doc.widgets.some(widget=>widget.id===id))return doc;
    const previous={};
    Object.keys(devices).forEach(device=>{if(doc.layouts[device].length)previous[device]=pack(doc,device,devices[device]).filter(row=>row.id!==id).sort((a,b)=>a.y-b.y||a.x-b.x);});
    doc.widgets=doc.widgets.filter(widget=>widget.id!==id);
    Object.keys(devices).forEach(device=>{
      if(!previous[device])return;
      const placed=[];
      previous[device].forEach(row=>{
        let found=false;
        for(let y=0;y<=1000&&!found;y++)for(let x=0;x<=devices[device]-row.w;x++){
          const candidate={id:row.id,x,y,w:row.w,h:row.h};
          if(!placed.some(other=>overlaps(candidate,other))){placed.push(candidate);found=true;break;}
        }
      });
      doc.layouts[device]=placed;
    });
    doc.updatedAt=now(); return doc;
  }
  function place(input,id,device,x,y,size,columns) {
    const doc=normalize(input), widget=doc.widgets.find(row=>row.id===id);
    if(!widget) return doc;
    device=deviceFor(device);
    const cols=columnsFor(device,columns), rows=pack(doc,device,cols), target=rows.find(row=>row.id===id);
    const dims=dimensions[sizeFor(widget.type,size || target.size)];
    target.x=integer(x,target.x,cols-dims[0]); target.y=integer(y,target.y,1000); target.w=dims[0]; target.h=dims[1];
    doc.layouts[device]=rows.map(({id,x,y,w,h})=>({id,x,y,w,h}));
    doc.layouts[device]=pack(doc,device,cols,id).map(({id,x,y,w,h})=>({id,x,y,w,h}));
    doc.updatedAt=now(); return doc;
  }
  function move(input,id,device,direction,columns) {
    const row=layout(input,device,columns).find(item=>item.id===id);
    const delta={left:[-1,0],right:[1,0],up:[0,-1],down:[0,1]}[direction];
    return row && delta ? place(input,id,device,Math.max(0,row.x+delta[0]),Math.max(0,row.y+delta[1]),row.size,columns) : normalize(input);
  }
  function resize(input,id,device,size,columns,edge) {
    const doc=normalize(input);
    const row=layout(doc,device,columns).find(item=>item.id===id);
    if(!row)return doc;
    const widget=doc.widgets.find(item=>item.id===id);
    const [width,height]=dimensions[sizeFor(widget.type,size||row.size)];
    const x=edge==='start'?row.x+row.w-width:row.x;
    const y=edge==='top'?row.y+row.h-height:row.y;
    return place(doc,id,device,x,y,size,columns);
  }
  function reset(input,device) {
    const doc=normalize(input);
    (device===undefined?Object.keys(devices):[deviceFor(device)]).forEach(key=>{doc.layouts[key]=[];});
    doc.updatedAt=now();return doc;
  }
  function defaults(types) {
    let doc=empty();
    (Array.isArray(types)?types:['W01','W05','W07','W04']).slice(0,100).forEach(type=>{doc=add(doc,type);});
    doc.layouts.shared=layout(doc,'shared',6).map(({id,x,y,w,h})=>({id,x,y,w,h}));
    doc.onboardingCompleted=true; return doc;
  }
  return Object.freeze({registry,empty,normalize,add,remove,layout,place,move,resize,reset,defaults});
})();
