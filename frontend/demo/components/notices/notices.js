/* ============ MESSAGES FROM THE TEAM (Profile → پیام‌ها) ============
   Sent from the admin panel to one person, a filtered group or everyone
   (backend-php/lib/notices.php, Django apps/notifications). Each message
   can use a popup, the inbox, Web Push, or a combination. */
let noticeList = null;      // newest first (null = not loaded)
let noticeLoading = null;
let noticeOwner = null;
let openingNotice = false;

function noticesAvailable(){ return !REAL_LOGIN_DISABLED && !state.guest && !!Cloud.notices; }
function cachedNotices(){
  const owner=noticesAvailable() ? state.profile.userId : null;
  if(owner!==noticeOwner){
    noticeOwner=owner;
    noticeList=null;
    document.getElementById('notice-overlay')?.remove();
  }
  return noticeList;
}
function inboxNotices(){ return (cachedNotices() || []).filter(n => n.inbox !== false); }
function noticeUnread(){ return inboxNotices().filter(n => !n.seen).length; }

function loadNotices(){
  if(!noticesAvailable()) return Promise.resolve([]);
  cachedNotices();
  const owner=state.profile.userId;
  if(noticeLoading?.owner===owner) return noticeLoading.promise;
  const promise=Cloud.notices().then(list => {
    if(!noticesAvailable() || state.profile.userId!==owner)return [];
    return noticeList = list || [];
  }).catch(() => {
    if(!noticesAvailable() || state.profile.userId!==owner)return [];
    return noticeList ||= [];
  })
    .finally(() => { if(noticeLoading?.promise===promise)noticeLoading=null; });
  noticeLoading={owner,promise};
  return promise;
}

function markNoticesSeen(ids){
  (noticeList || []).forEach(n => { if(!ids || ids.includes(n.id)) n.seen = true; });
  if(Cloud.noticesSeen) Cloud.noticesSeen(ids).catch(() => {});
}

function noticeRowBadge(){
  const n = noticeUnread();
  return n ? `<span class="count contact-unread">${dig(n)}</span>` : '';
}

function openNoticeInbox(){
  state.menuPanelOpen = true;
  state.menuSubView = 'notices';
  render();
}

async function openNoticeFromPush(id){
  if(!noticesAvailable())return;
  cachedNotices();
  if(!/^[a-f0-9]{32}$/.test(id || '')){ openNoticeInbox(); return; }
  const owner=state.profile.userId;
  openingNotice=true;
  try{
    const list=await Cloud.notices(id);
    if(!noticesAvailable() || state.profile.userId!==owner)return;
    const notice=list.find(row=>row.id===id);
    if(notice)showNoticeDialog(notice,0);
    else showToast(t('noticesEmpty'));
  }catch(_){
    if(noticesAvailable() && state.profile.userId===owner)showToast(t('noticesOffline'));
  }finally{openingNotice=false;}
}

/* On opening the app: the newest unread one, as a popup. Resolves to
   whether it showed one (then nothing else pops up this time). */
function maybeShowNotice(){
  if(!noticesAvailable()) return Promise.resolve(false);
  cachedNotices();
  if(openingNotice || document.getElementById('notice-overlay'))return Promise.resolve(true);
  return loadNotices().then(list => {
    if(openingNotice || document.getElementById('notice-overlay'))return true;
    const n = list.find(x => !x.seen && x.popup !== false);
    return n ? showNoticeDialog(n,noticeUnread()-Number(n.inbox!==false)) : false;
  });
}

function showNoticeDialog(n,more){
  document.getElementById('notice-overlay')?.remove();
  const owner=state.profile.userId;
  const el = document.createElement('div');
  el.id = 'notice-overlay';
  el.className = 'notice-overlay';
  el.innerHTML = `<div class="notice-dialog" role="dialog" aria-modal="true" aria-labelledby="notice-title" dir="${lang() === 'fa' ? 'rtl' : 'ltr'}">
      <div class="notice-icon">${ICONS.mail}</div>
      <div class="notice-from">${t('noticeFrom')}</div>
      <h2 id="notice-title">${escapeHtml(n.title)}</h2>
      <p>${escapeHtml(n.body).replace(/\n/g, '<br>')}</p>
      <div class="notice-actions">
        <button type="button" class="btn btn-primary" data-notice="ok">${t('noticeOk')}</button>
        ${more > 0 ? `<button type="button" class="btn btn-outline" data-notice="all">${t('noticeMore').replace('{n}', dig(more))}</button>` : ''}
      </div></div>`;
  el.addEventListener('click', e => {
    const b = e.target.closest('[data-notice]');
    if(!b && e.target !== el) return;
    if(noticesAvailable() && state.profile.userId===owner)markNoticesSeen([n.id]);
    el.remove();
    if(b?.dataset.notice === 'all')openNoticeInbox();
    else render();
  });
  document.getElementById('device').appendChild(el);
  requestAnimationFrame(() => {
    el.classList.add('show');
    el.querySelector('[data-notice="ok"]')?.focus({preventScroll:true});
  });
  queueBackSync();
  return true;
}

function renderNoticesPage(){
  if(!noticesAvailable()) return `${subHeader(t('notices'))}<div class="empty-hint">${t('noticesOffline')}</div>`;
  if(cachedNotices() === null){ loadNotices().then(() => { if(state.menuSubView === 'notices') render(); }); return `${subHeader(t('notices'))}<div class="empty-hint">…</div>`; }
  const inbox=inboxNotices();
  const unread = inbox.filter(n => !n.seen).map(n => n.id);
  const owner=state.profile.userId;
  if(unread.length)setTimeout(()=>{
    if(noticesAvailable() && state.profile.userId===owner && state.menuSubView==='notices')markNoticesSeen(unread);
  },1500);
  const rows = inbox.map(n => `
    <div class="store-card notice-card ${n.seen ? '' : 'unread'}" dir="${lang() === 'fa' ? 'rtl' : 'ltr'}">
      <div class="notice-card-head"><b>${escapeHtml(n.title)}</b><span>${formatDateLabel(String(n.created_at).slice(0, 10))}</span></div>
      <p>${escapeHtml(n.body).replace(/\n/g, '<br>')}</p>
    </div>`).join('');
  return `${subHeader(t('notices'))}${rows || `<div class="empty-hint">${t('noticesEmpty')}</div>`}`;
}
