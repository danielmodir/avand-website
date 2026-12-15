/* All records are editable examples in the opt-in isolated local sandbox. */
async function seedExampleData(){
 if(!window.TOOJIBEE_EXAMPLES||!REAL_LOGIN_DISABLED)return;
 const fa=lang()==='fa',text=(a,b)=>fa?a:b,day=n=>dateKey(addDays(today,n));
 seedExampleConnections();
 if(!document.getElementById('example-mode-badge')){const badge=document.createElement('a');badge.id='example-mode-badge';badge.className='example-mode-badge';badge.href=location.pathname;badge.textContent=text('دموی نمونه · بازگشت به داده‌های خودم','Sample demo · Back to my data');document.getElementById('device').appendChild(badge);}
 if(localStorage.getItem('examples-ready-v1')){seedExampleGroupMembers();seedExampleSplits();await seedRichExamples();await seedExampleGroupSplits();await seedUIExamples();await seedCompleteExamples();seedPersonalizationExamples();return;}
 state.profile={...state.profile,name:text('کاربر نمونه','Example user'),username:'example.demo',gender:'female',dob:'2000-01-15'};
 const base={category:'',description:text('نمونهٔ قابل ویرایش','Editable example'),photos:[],pinned:false,done:false,skipped:false,subtasks:[],timeMode:'single',date:day(0),endDate:null,recurrence:{mode:null,interval:1,weekdays:[]},notification:{type:null}};
 const taskTitles=[text('آماده‌کردن ارائه','Prepare a presentation'),text('خرید هفتگی','Weekly shopping'),text('مطالعهٔ فصل جدید','Read a new chapter')];
 state.tasks=taskTitles.map((title,i)=>({...base,id:'sample-task-'+i,title,startTime:i===0?'10:00':'',subtasks:i===0?[{...base,id:'sample-sub-1',title:text('جمع‌آوری منابع','Gather sources')},{...base,id:'sample-sub-2',title:text('ساخت اسلایدها','Build slides')}]:[],timeMode:i===2?'range':'single',endDate:i===2?day(3):null}));
 state.habits=[text('نوشیدن آب','Drink water'),text('مطالعهٔ روزانه','Daily reading'),text('پیاده‌روی','Walking')].map((title,i)=>({id:'sample-habit-'+i,title,description:base.description,startDate:day(-14),endDate:null,notification:{type:null},recurrence:{mode:'interval',interval:1,weekdays:[]},goal:{period:'weekly',target:3},completedDates:[day(-1),day(-3),...(i===2?[day(0)]:[])],progress:i===0?{[day(0)]:3}:{},tracker:i===0?{kind:'counter',target:8}:i===1?{kind:'timer',mode:'down',minutes:20}:null}));
 state.events=[text('جلسهٔ تیم','Team meeting'),text('تولد دوست','Friend birthday'),text('شروع سفر','Trip begins')].map((title,i)=>({...base,id:'sample-event-'+i,title,date:day(i===0?0:i===1?2:5),startTime:i===0?'16:00':'',kind:i===1?'birthday':i===2?'countdown':'',showInPlanning:true,showInOccasions:true}));
 state.groups=[text('گروه مطالعه','Study group'),text('برنامهٔ سفر','Trip planning')].map((name,i)=>({id:'sample-group-'+i,name,color:'var(--primary)',owner:true,admin:true,members:[{id:state.profile.userId,name:state.profile.name,me:true,admin:true},...state.connections.slice(0,2).map(c=>({...c,admin:false}))],token:'sample-only-'+i}));
 state.period={...state.period,enabled:true,step:'done',lastStart:day(-10),cycleLength:28,periodLength:5,log:[{s:day(-38),e:day(-34)},{s:day(-10),e:day(-6)}],calendarReminder:false,remindDays:0,localOnly:true};
 state.settings.notifications=false;
 if(typeof DashboardModel!=='undefined')state.settings.prefs.mainDashboard=DashboardModel.defaults(['W01','W04','W05','W07','W09','W10','W11']);
 saveLocalData();render();
 await FinanceDesk.unlock();
 for(let i=0;i<100&&FinanceDesk.dashboardSnapshot({}).status==='restricted';i++)await new Promise(resolve=>setTimeout(resolve,50));
 if(FinanceDesk.dashboardSnapshot({}).status==='restricted')throw new Error('Sample wallet could not be opened');
 const accountNames=[text('حساب بانکی نمونه','Sample bank'),text('پول نقد نمونه','Sample cash'),text('پس‌انداز نمونه','Sample savings')];
 for(let i=0;i<3;i++){if(!FinanceDesk.searchEntries().some(r=>r.kind==='account'&&r.title===accountNames[i]))await FinanceDesk.createAccount(accountNames[i],['bank','cash','savings'][i],['5000000','500000','1000000'][i]);}
 const account=FinanceDesk.searchEntries().find(r=>r.kind==='account'&&r.title===accountNames[0]);
 for(let i=0;i<2;i++){
  const income=text('درآمد نمونه '+(i+1),'Sample income '+(i+1)),expense=text('هزینهٔ نمونه '+(i+1),'Sample expense '+(i+1));
  if(!FinanceDesk.searchEntries().some(r=>r.title===income))await FinanceDesk.post('income',String(100000*(i+1)),account.id,null,income);
  if(!FinanceDesk.searchEntries().some(r=>r.title===expense))await FinanceDesk.post('expense',String(50000*(i+1)),account.id,null,expense);
  for(const kind of ['debt','receivable']){const title=text((kind==='debt'?'بدهی':'طلب')+' نمونه '+(i+1),kind+' example '+(i+1));if(!FinanceDesk.searchEntries().some(r=>r.title===title))await FinanceDesk.createDebt(kind,state.connections[i].username,title,String(200000*(i+1)),day(i+3),false);}
 }
 localStorage.setItem('examples-ready-v1','1');seedExampleSplits();await seedRichExamples();await seedExampleGroupSplits();await seedCompleteExamples();seedPersonalizationExamples();if(typeof endQuickStart==='function')endQuickStart();saveLocalData();render();
}
function seedExampleSplits(){
 if(!window.TOOJIBEE_EXAMPLES||!REAL_LOGIN_DISABLED||localStorage.getItem('example-splits-ready-v1'))return;
 const owner=state.profile.userId;if(!owner||state.connections.length<2)return;
 const fa=lang()==='fa',key='toojibee-friend-demo:'+owner;
 const rows=JSON.parse(localStorage.getItem(key)||'[]');
 state.connections.slice(0,2).forEach((friend,i)=>{
  const row={id:'sample-split-'+i,clientId:'sample-split-'+i,friendId:String(friend.id),friendName:friend.username||friend.name,
   senderId:String(friend.id),recipientId:owner,senderName:friend.username||friend.name,recipientName:state.profile.username||owner,
   kind:'debt',outgoing:false,title:fa?(i?'دنگ نمونهٔ خرید گروهی':'دنگ نمونهٔ ناهار'):(i?'Sample group purchase split':'Sample lunch split'),
   amount:i?150000:80000,date:'',createdAt:new Date().toISOString(),debtDirection:'recipient',debtStatus:'pending',done:false};
  if(!rows.some(r=>r.id===row.id))rows.push(row);
  const peerKey='toojibee-friend-demo:'+friend.id,peerRows=JSON.parse(localStorage.getItem(peerKey)||'[]');
  if(!peerRows.some(r=>r.id===row.id))peerRows.push({...row,outgoing:true,friendId:owner,friendName:state.profile.username||owner});
  localStorage.setItem(peerKey,JSON.stringify(peerRows));
 });
 localStorage.setItem(key,JSON.stringify(rows));localStorage.setItem('example-splits-ready-v1','1');FriendActivity.refresh();
}

function seedExampleConnections(){
 if(!window.TOOJIBEE_EXAMPLES||!REAL_LOGIN_DISABLED)return;
 // Connections are intentionally outside the offline personal document.
 // Restore stable sample peer identities on reload without replacing peers.
 ['sara.demo','ali.demo','nika.demo'].forEach((username,i)=>{
  const id='demo-friend-'+(i+1);
  if(!state.connections.some(c=>String(c.id)===id))state.connections.push({id,username,name:username,userId:'TJ-DEMO000'+(i+1),status:'accepted'});
 });
}

async function seedRichExamples(){
 if(!window.TOOJIBEE_EXAMPLES||!REAL_LOGIN_DISABLED||localStorage.getItem('examples-rich-v2'))return;
 const fa=lang()==='fa',text=(a,b)=>fa?a:b,day=n=>dateKey(addDays(today,n));
 state.profile.gender='female';state.period={...state.period,enabled:true,step:'done',discreet:false};state.settings.prefs.periodDeskEnabled=true;state.settings.notifications=false;
 state.settings.prefs.mainDashboard=DashboardModel.defaults(DashboardModel.registry.map(w=>w.type));
 state.settings.prefs.mainDashboard.widgets.forEach(w=>{if(['W09','W10','W11'].includes(w.type))w.settings.hidden=false;});
 const first=state.tasks.find(t=>t.id==='sample-task-0');
 if(first){first.done=true;for(let i=2;i<4;i++)if(!first.subtasks.some(s=>s.id==='sample-sub-'+(i+1)))first.subtasks.push({id:'sample-sub-'+(i+1),title:text('ریزکار نمونه '+(i+1),'Example subtask '+(i+1)),done:false});}
 for(let i=0;i<2;i++)if(!state.events.some(e=>e.id==='sample-event-today-'+i))state.events.push({id:'sample-event-today-'+i,title:text(i?'دیدار دوستان':'گفت‌وگوی کاری',i?'Meet friends':'Work catch-up'),description:text('نمونهٔ قابل ویرایش','Editable example'),date:day(0),timeMode:'single',startTime:i?'18:00':'14:00',endTime:'',recurrence:{mode:null},notification:{type:null},showInPlanning:true,showInOccasions:true});
 for(const kind of ['message','task','habit','event'])for(let i=0;i<2;i++){
  const clientId='sample-shared-'+kind+'-'+i;
  if(!FriendActivity.list().some(r=>r.clientId===clientId))await FriendActivity.create({clientId,kind,friendId:state.connections[i].id,friendName:state.connections[i].username,title:text(({message:'پیام',task:'کار',habit:'عادت',event:'رویداد'})[kind]+' مشترک نمونه '+(i+1),'Shared '+kind+' example '+(i+1)),date:kind==='message'?'':day(0)});
 }
 if(!OCCASIONS_DATA)await loadOccasionsFromFiles();
 const picked=[];for(let i=0;i<=400&&picked.length<3;i++)for(const item of visibleOccasionsForDate(addDays(today,i))||[]){if(picked.length<3&&!picked.some(p=>p.key===item.key))picked.push(item);}
 const stars=state.settings.prefs.occasionStars={...(state.settings.prefs.occasionStars||{})},counts=state.settings.prefs.occasionCountdowns={...(state.settings.prefs.occasionCountdowns||{})};
 picked.forEach((item,i)=>{stars[item.key]={title:item.event_name,starredAt:new Date(Date.now()-i*1000).toISOString()};counts[item.key]=item.event_name;});
 localStorage.setItem('examples-rich-v2','1');saveLocalData();render();
 await seedUIExamples();
}

async function seedUIExamples(){
 if(!window.TOOJIBEE_EXAMPLES||!REAL_LOGIN_DISABLED||localStorage.getItem('examples-ui-v3'))return;
 const fa=lang()==='fa';
 for(let i=2;i<3;i++){
   const h=state.habits[i];if(h&&!h.subhabits?.length){h.subhabits=Array.from({length:3},(_,j)=>({id:'sample-habit-step-'+i+'-'+j,title:fa?'گام نمونه '+(j+1):'Example step '+(j+1),completedDates:j===0?[dateKey(today)]:[]}));h.completedDates=(h.completedDates||[]).filter(key=>key!==dateKey(today));}
 }
 for(let i=0;i<2;i++){
   const id='sample-installment-'+i;
   if(!FinanceDesk.searchEntries().some(r=>r.kind==='installment'&&r.id===id))await FinanceDesk.createInstallmentPlan({client_id:id,name:fa?(i?'قسط تلفن':'قسط لپ‌تاپ'):(i?'Phone installments':'Laptop installments'),total_toman:(i+1)*1200000,count:6,first_due_date:dateKey(addDays(today,i*5))});
 }
 localStorage.setItem('examples-ui-v3','1');saveLocalData();render();
}

function seedExampleGroupMembers(){
 if(!window.TOOJIBEE_EXAMPLES||!REAL_LOGIN_DISABLED)return;
 let changed=false;
 for(const g of state.groups)if(String(g.id).startsWith('sample-group-')&&!g.members.some(m=>m.me)){g.members.unshift({id:state.profile.userId,name:state.profile.name,me:true,admin:true});changed=true;}
 if(changed)saveLocalData();
}

async function seedExampleGroupSplits(){
 if(!window.TOOJIBEE_EXAMPLES||!REAL_LOGIN_DISABLED||typeof GroupSplits==='undefined'||localStorage.getItem('example-group-splits-v1'))return;
 const groups=state.groups.filter(g=>String(g.id).startsWith('sample-group-')&&g.members.some(m=>m.me));if(!groups.length)return;
 for(let i=0;i<2;i++){const g=groups[i%groups.length];await GroupSplits.create(g.id,{clientId:'sample-group-split-'+i,title:lang()==='fa'?(i?'هزینهٔ سفر نمونه':'شام گروهی نمونه'):(i?'Example trip costs':'Example group dinner'),amount:(i+1)*750000,members:g.members.map(m=>GroupSplits.memberId(m))});}
 localStorage.setItem('example-group-splits-v1','1');
}

/* A bounded upgrade of the fictional fixtures, never a reset of this sandbox.
   Financial history deliberately keeps its original dates and sealed storage.
   The rolling document contains only fixture date fields, not source records.
   Once a field is edited, it leaves the rolling set permanently. */
function exampleDateSlots(){
 const slots=[];
 const add=(id,row,fields)=>fields.forEach(field=>{
  if(row[field]!==undefined&&row[field]!==null)slots.push({id:id+'/'+field,row,field});
 });
 for(const kind of ['tasks','habits','events'])for(const row of state[kind]||[]){
  if(!/^sample-(?:task-\d+|habit-\d+|event-(?:\d+|today-\d+)|group-(?:task|habit|event)-\d+)$/.test(String(row.id)))continue;
  add(row.id,row,['date','endDate','startDate','completedDates','skippedDates','progress','statusByDate','groupMarks']);
  for(const sub of row.subtasks||[])if(/^sample-(?:sub-|group-task-)/.test(String(sub.id)))add(sub.id,sub,['date','endDate','statusByDate']);
  for(const sub of row.subhabits||[])if(String(sub.id).startsWith('sample-habit-step-'))add(sub.id,sub,['completedDates']);
 }
 // Period setup is a fixture only while its original sample identity remains.
 if(state.profile.username==='example.demo')add('sample-period',state.period,['lastStart','log']);
 return slots;
}
function shiftExampleDates(value,days){
 const shift=s=>/^\d{4}-\d{2}-\d{2}$/.test(s)?dateKey(addDays(parseDateKey(s),days)):s;
 if(typeof value==='string')return shift(value);
 if(Array.isArray(value))return value.map(v=>shiftExampleDates(v,days));
 if(value&&typeof value==='object')return Object.fromEntries(Object.entries(value).map(([k,v])=>[shift(k),shiftExampleDates(v,days)]));
 return value;
}
function legacyExampleDateValue(slot,anchor){
 const day=n=>dateKey(addDays(parseDateKey(anchor),n)),id=slot.id.split('/')[0],field=slot.field;
 if(field==='date'){
  if(/^sample-(?:task-\d+|sub-\d+|event-today-\d+)$/.test(id))return day(0);
  if(/^sample-event-[012]$/.test(id))return day([0,2,5][Number(id.slice(-1))]);
 }
 if(id==='sample-task-2'&&field==='endDate')return day(3);
 if(/^sample-habit-[012]$/.test(id)){
  if(field==='startDate')return day(-14);
  if(field==='completedDates')return [day(-1),day(-3),...(id.endsWith('2')?[day(0)]:[])];
  if(field==='progress')return id.endsWith('0')?{[day(0)]:3}:{};
 }
 if(/^sample-habit-step-[01]-[012]$/.test(id)&&field==='completedDates')return id.endsWith('0')?[day(0)]:[];
 if(id==='sample-period'){
  if(field==='lastStart')return day(-10);
  if(field==='log')return [{s:day(-38),e:day(-34)},{s:day(-10),e:day(-6)}];
 }
 return undefined;
}
function rollExampleDates(){
 if(!window.TOOJIBEE_EXAMPLES||!REAL_LOGIN_DISABLED)return null;
 const key='examples-date-anchor-v4',now=dateKey(today);
 let saved;try{saved=JSON.parse(localStorage.getItem(key)||'null');}catch(_){saved=null;}
 // Older fixtures all used task 0's creation day. Restrict first migration
 // to those known IDs; personal records and all text/completion flags survive.
 const anchors=[...state.tasks.filter(r=>/^sample-task-[012]$/.test(r.id)),...state.events.filter(r=>/^sample-event-(?:0|today-[01])$/.test(r.id))].map(r=>r.date).filter(d=>/^\d{4}-\d{2}-\d{2}$/.test(d||''));
 const legacy=anchors.sort((a,b)=>anchors.filter(x=>x===b).length-anchors.filter(x=>x===a).length)[0];
 const migrating=!saved||!saved.fields||!/^\d{4}-\d{2}-\d{2}$/.test(saved.anchor||'');
 if(migrating)saved={anchor:legacy||now,fields:{}};
 const days=Math.round((parseDateKey(now)-parseDateKey(saved.anchor))/86400000);
 for(const slot of exampleDateSlots()){
  const current=JSON.stringify(slot.row[slot.field]),previous=saved.fields[slot.id];
  if(migrating&&JSON.stringify(legacyExampleDateValue(slot,saved.anchor))!==current){saved.fields[slot.id]={edited:true};continue;}
  if(previous?.edited)continue;
  if(previous&&previous.value!==current){saved.fields[slot.id]={edited:true};continue;}
  if(days)slot.row[slot.field]=shiftExampleDates(slot.row[slot.field],days);
  saved.fields[slot.id]={value:JSON.stringify(slot.row[slot.field])};
 }
 // Friend activity has its own local store. Only known sample records move;
 // each mirror gets its own comparison, so edits in either view are retained.
 for(const owner of [state.profile.userId,...state.connections.map(c=>c.id)]){
  const storageKey='toojibee-friend-demo:'+owner;
  let rows;try{rows=JSON.parse(localStorage.getItem(storageKey)||'[]');}catch(_){continue;}
  if(!Array.isArray(rows))continue;
  for(const row of rows)if(/^sample-shared-(?:task|habit|event)-\d+$/.test(row.clientId||row.id||'')){
   for(const field of ['date','completedDates']){
    if(row[field]===undefined)continue;
    const id=storageKey+'/'+row.id+'/'+field,current=JSON.stringify(row[field]),previous=saved.fields[id];
    if(migrating&&current!==JSON.stringify(field==='date'?saved.anchor:[])){saved.fields[id]={edited:true};continue;}
    if(previous?.edited)continue;
    if(previous&&previous.value!==current){saved.fields[id]={edited:true};continue;}
    if(days)row[field]=shiftExampleDates(row[field],days);
    saved.fields[id]={value:JSON.stringify(row[field])};
   }
  }
  if(rows.length)localStorage.setItem(storageKey,JSON.stringify(rows));
 }
 saved.anchor=now;
 localStorage.setItem(key,JSON.stringify(saved));
 return saved;
}
async function seedCompleteExamples(){
 if(!window.TOOJIBEE_EXAMPLES||!REAL_LOGIN_DISABLED)return;
 const rolling=rollExampleDates(),fa=lang()==='fa',text=(a,b)=>fa?a:b,day=n=>dateKey(addDays(today,n));
 if(!localStorage.getItem('examples-complete-v4')){
  const profile={firstName:text('کاربر','Example'),lastName:text('نمونه','User'),email:'example@example.invalid'};
  for(const [key,value] of Object.entries(profile))if(!state.profile[key])state.profile[key]=value;
  // Keep the counter and timer independent of the checklist, so all three
  // interaction types have meaningful visible progress and weekly history.
  const water=state.habits.find(h=>h.id==='sample-habit-0'),reading=state.habits.find(h=>h.id==='sample-habit-1');
  if(water&&!Object.keys(water.progress||{}).length)water.progress={[day(0)]:3};
  if(reading&&!Object.keys(reading.progress||{}).length)reading.progress={[day(0)]:480,[day(-1)]:1200};
  const walking=state.habits.find(h=>h.id==='sample-habit-2');
  if(walking&&!walking.subhabits?.length)walking.subhabits=[text('کفش و لباس مناسب','Prepare walking shoes'),text('قدم‌زدن در محله','Walk around the neighborhood'),text('کشش پس از پیاده‌روی','Stretch after walking')].map((title,i)=>({id:'sample-habit-step-2-'+i,title,completedDates:i===0?[day(0),day(-1)]:[day(-1)]}));
  // Existing checklist fixtures remain editable; add recent successful days
  // once so weekly/monthly reports include both completion and partial work.
  for(const h of [water,reading,walking].filter(Boolean)){
   h.completedDates=[...new Set([...(h.completedDates||[]),day(-1),day(-2),day(-4)])];
   for(const sub of h.subhabits||[])sub.completedDates=[...new Set([...(sub.completedDates||[]),day(-1),day(-2),day(-4)])];
  }
  const task=state.tasks.find(t=>t.id==='sample-task-1');if(task){task.pinned=true;if(!task.subtasks?.length)task.subtasks=[text('خرید میوه و سبزی','Buy fruit and vegetables'),text('بررسی فهرست مواد غذایی','Check the grocery list'),text('خرید نان','Buy bread')].map((title,i)=>({id:'sample-sub-shop-'+i,title,done:i===0,skipped:false,date:day(0),timeMode:'single',notification:{type:null}}));}
  const first=state.tasks.find(t=>t.id==='sample-task-0');
  if(first?.subtasks?.length)first.subtasks.forEach((s,i)=>{if(i===0)s.done=true;});
  // Reminder drafts use only real, sourced rules. They remain disabled and
  // never request notification permission or claim a user's consent.
  const reminders=state.settings.prefs.occasionReminders||(state.settings.prefs.occasionReminders={});
  Object.keys(state.settings.prefs.occasionStars||{}).slice(0,2).forEach((key,i)=>{if(!reminders[key])reminders[key]=[{id:'sample-occasion-reminder-'+i,daysBefore:i,time:'09:00',enabled:false}];});
  for(const [i,g] of state.groups.filter(g=>/^sample-group-\d+$/.test(String(g.id))).entries()){
   const base={description:text('نمونهٔ ساختگی گروه · قابل ویرایش','Fictional group example · editable'),groupId:g.id,groupMine:true,groupBy:state.profile.userId,doneMode:i?'each':'shared',groupMarks:[],pinned:false,notification:{type:null},recurrence:{mode:null,interval:1,weekdays:[]}};
   const taskId='sample-group-task-'+i;
   if(!state.tasks.some(r=>r.id===taskId))state.tasks.push({...base,id:taskId,title:text(i?'بررسی وسایل سفر نمونه':'مرور فصل برای گروه نمونه',i?'Sample trip packing review':'Sample group chapter review'),date:day(0),timeMode:'single',startTime:i?'11:00':'09:00',done:false,subtasks:[{id:taskId+'-step',title:text('هماهنگی با اعضای گروه','Coordinate with group members'),done:false}]});
   const habitId='sample-group-habit-'+i;
   if(!state.habits.some(r=>r.id===habitId))state.habits.push({...base,id:habitId,title:text(i?'پس‌انداز روزانه برای سفر نمونه':'مطالعهٔ گروهی نمونه',i?'Sample daily trip saving check':'Sample group reading'),startDate:day(-14),recurrence:{mode:'interval',interval:1,weekdays:[]},goal:{period:'weekly',target:3},completedDates:[day(-1),day(-2)],skippedDates:[],progress:{},groupMarks:[{key:day(-1),status:'done',me:true,user:state.profile.userId,name:state.profile.name},{key:day(-2),status:'done',me:true,user:state.profile.userId,name:state.profile.name}]});
   const eventId='sample-group-event-'+i;
   if(!state.events.some(r=>r.id===eventId))state.events.push({...base,id:eventId,title:text(i?'گردهمایی برنامهٔ سفر نمونه':'نشست گروه مطالعهٔ نمونه',i?'Sample trip planning meeting':'Sample study group meetup'),date:day(i),timeMode:'single',startTime:'19:00',endTime:'20:00',showInPlanning:true,showInOccasions:true});
  }
  localStorage.setItem('examples-complete-v4','1');
  // Register this one-time upgrade at today's anchor, including enriched
  // history, before comparing it with subsequent sandbox edits.
  for(const slot of exampleDateSlots())if(!rolling.fields[slot.id]?.edited)rolling.fields[slot.id]={value:JSON.stringify(slot.row[slot.field])};
  localStorage.setItem('examples-date-anchor-v4',JSON.stringify(rolling));
 }
 await FriendActivity.refresh();
 saveLocalData();render();
}

function seedPersonalizationExamples(){
 if(!window.TOOJIBEE_EXAMPLES||!REAL_LOGIN_DISABLED)return;
 if(!localStorage.getItem('examples-personalization-v1')&&localStorage.getItem('examples-ready-v1')){
  state.settings.prefs.mainDashboard=DashboardModel.add(DashboardModel.add(state.settings.prefs.mainDashboard,'W12'),'W13');
  state.tasks.filter(r=>r.id.startsWith('sample-task-')).forEach((r,i)=>{r.priority=i%4+1;r.sticker=['work','gift','book'][i%3];});
  state.habits.filter(r=>r.id.startsWith('sample-habit-')).forEach((r,i)=>{r.priority=i%4+1;r.sticker=['leaf','book','heart'][i%3];});
  state.events.filter(r=>r.id.startsWith('sample-event-')).forEach((r,i)=>{r.sticker=i?'star':'cake';});
  localStorage.setItem('examples-personalization-v1','1');
 }
 saveLocalData();
}
