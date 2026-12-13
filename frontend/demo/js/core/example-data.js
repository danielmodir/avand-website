/* All records are editable examples in the opt-in isolated local sandbox. */
async function seedExampleData(){
 if(!window.TOOJIBEE_EXAMPLES||!REAL_LOGIN_DISABLED)return;
 const fa=lang()==='fa',text=(a,b)=>fa?a:b,day=n=>dateKey(addDays(today,n));
 const badge=document.createElement('a');badge.className='example-mode-badge';badge.href=location.pathname;badge.textContent=text('دموی نمونه · بازگشت به داده‌های خودم','Sample demo · Back to my data');document.getElementById('device').appendChild(badge);
 if(localStorage.getItem('examples-ready-v1')){seedExampleGroupMembers();seedExampleSplits();await seedRichExamples();await seedExampleGroupSplits();await seedUIExamples();return;}
 state.profile={...state.profile,name:text('کاربر نمونه','Example user'),username:'example.demo',gender:'female',dob:'2000-01-15'};
 const base={category:'',description:text('نمونهٔ قابل ویرایش','Editable example'),photos:[],pinned:false,done:false,skipped:false,subtasks:[],timeMode:'single',date:day(0),endDate:null,recurrence:{mode:null,interval:1,weekdays:[]},notification:{type:null}};
 const taskTitles=[text('آماده‌کردن ارائه','Prepare a presentation'),text('خرید هفتگی','Weekly shopping'),text('مطالعهٔ فصل جدید','Read a new chapter')];
 state.tasks=taskTitles.map((title,i)=>({...base,id:'sample-task-'+i,title,startTime:i===0?'10:00':'',subtasks:i===0?[{...base,id:'sample-sub-1',title:text('جمع‌آوری منابع','Gather sources')},{...base,id:'sample-sub-2',title:text('ساخت اسلایدها','Build slides')}]:[],timeMode:i===2?'range':'single',endDate:i===2?day(3):null}));
 state.habits=[text('نوشیدن آب','Drink water'),text('مطالعهٔ روزانه','Daily reading'),text('پیاده‌روی','Walking')].map((title,i)=>({id:'sample-habit-'+i,title,description:base.description,startDate:day(-14),endDate:null,notification:{type:null},recurrence:{mode:'interval',interval:1,weekdays:[]},goal:{period:'weekly',target:3},completedDates:[day(-1),day(-3),...(i===2?[day(0)]:[])],progress:i===0?{[day(0)]:3}:{},tracker:i===0?{kind:'counter',target:8}:i===1?{kind:'timer',mode:'down',minutes:20}:null}));
 state.events=[text('جلسهٔ تیم','Team meeting'),text('تولد دوست','Friend birthday'),text('شروع سفر','Trip begins')].map((title,i)=>({...base,id:'sample-event-'+i,title,date:day(i===0?0:i===1?2:5),startTime:i===0?'16:00':'',kind:i===1?'birthday':i===2?'countdown':'',showInPlanning:true,showInOccasions:true}));
 state.connections=['sara.demo','ali.demo','nika.demo'].map((username,i)=>({id:'demo-friend-'+(i+1),username,name:username,userId:'TJ-DEMO000'+(i+1),status:'accepted'}));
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
 localStorage.setItem('examples-ready-v1','1');seedExampleSplits();await seedRichExamples();await seedExampleGroupSplits();if(typeof endQuickStart==='function')endQuickStart();saveLocalData();render();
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
 const picked=[];for(let i=0;i<=7&&picked.length<3;i++)for(const item of visibleOccasionsForDate(addDays(today,i))||[]){if(picked.length<3&&!picked.some(p=>p.key===item.key))picked.push(item);}
 const stars=state.settings.prefs.occasionStars={...(state.settings.prefs.occasionStars||{})},counts=state.settings.prefs.occasionCountdowns={...(state.settings.prefs.occasionCountdowns||{})};
 picked.forEach((item,i)=>{stars[item.key]={title:item.event_name,starredAt:new Date(Date.now()-i*1000).toISOString()};counts[item.key]=item.event_name;});
 localStorage.setItem('examples-rich-v2','1');saveLocalData();render();
 await seedUIExamples();
}

async function seedUIExamples(){
 if(!window.TOOJIBEE_EXAMPLES||!REAL_LOGIN_DISABLED||localStorage.getItem('examples-ui-v3'))return;
 const fa=lang()==='fa';
 for(let i=0;i<2;i++){
   const h=state.habits[i];if(h&&!h.subhabits?.length)h.subhabits=Array.from({length:3},(_,j)=>({id:'sample-habit-step-'+i+'-'+j,title:fa?'گام نمونه '+(j+1):'Example step '+(j+1),completedDates:j===0?[dateKey(today)]:[]}));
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
