/* ============ SEARCH (the magnifier in the bottom toolbar) ============
   The toolbar turns into a search field (toolbar.css: .toolbar.searching,
   .search-bar.open): magnifier on the left, × on the right. Typing looks
   through local planning data, groups, friends and the unlocked finance
   provider, plus the cached occasions of the coming year. Picking a
   result opens its real item or desk; search never loads private data. */
let searchWired = false, searchTimer = null;
let searchOccCache = { key: '', list: [] };
let searchRenderedResults = [];

/* Persian/Arabic letter forms, diacritics and half-spaces don't matter. */
function searchNorm(s){
  return String(s || '').toLowerCase()
    .replace(/[۰-۹]/g,c=>String(c.charCodeAt(0)-1776)).replace(/[٠-٩]/g,c=>String(c.charCodeAt(0)-1632)).replace(/[,٬](?=\d)/g,'')
    .replace(/[يى]/g, 'ی').replace(/ك/g, 'ک').replace(/[ۀة]/g, 'ه').replace(/[أإآ]/g, 'ا')
    .replace(/[ً-ْٰ‌‏]/g, '').replace(/\s+/g, ' ').trim();
}

/* Every occasion of the next 366 days, with its date (cached per day). */
function searchOccasions(){
  if(!pref('occasionsEnabled')) return [];
  const key = [dateKey(today), lang(), ...['Jalali','Hijri','Gregorian','Iranian','International','Ancient','Religious','HolidaysOnly'].map(k=>pref('occasions'+k))].join('|');
  if(searchOccCache.key === key) return searchOccCache.list;
  const list = [];
  for(let i = 0; i < 366; i++){
    const d = addDays(today, i);
    const items = visibleOccasionsForDate(d);
    if(items === null) return []; // the dataset is still loading: don't cache an empty index
    items.forEach(o => list.push({ kind: 'occasion', title: o.event_name, date: dateKey(d), holiday: !!o.is_holiday, key:o.key, n: searchNorm([o.event_name,...(o.aliases||[])].join(' ')) }));
  }
  searchOccCache = { key, list };
  return list;
}

/* A repeating event: its next day from today on; else its own date. */
function searchEventDate(e){
  if(!e.recurrence?.mode) return e.date;
  for(let i = 0; i < 400; i++){ const d = addDays(today, i); if(occursOnDate(e, d)) return dateKey(d); }
  return e.date;
}

function searchFind(q){
  const nq = searchNorm(q);
  if(!nq) return [];
  const todayKey = dateKey(today);
  const occ = searchOccasions().filter(o => o.n.includes(nq));
  const rows = [];
  const add = row => { if(searchNorm([row.title, row.meta].filter(Boolean).join(' ')).includes(nq)) rows.push(row); };
  if(!state.guest){
    const groups = new Map((state.groups || []).map(group => [String(group.id), group]));
    deskKeys().forEach(key => add({kind:'workspace',deskKey:key,title:t(key)}));
    ['task','habit','event'].forEach(kind => {
      (kind==='event'&&typeof calendarEventRows==='function'?calendarEventRows():(state[kind + 's'] || [])).forEach(item => {
        if(typeof isItemPendingDeletion==='function'&&isItemPendingDeletion(kind,item.id))return;
        const group = item.groupId ? groups.get(String(item.groupId)) : null;
        if(item.groupId && !group) return;
        const groupFields = group ? {groupId:group.id, meta:group.name} : {};
        if(searchNorm(item.title + ' ' + (item.description || '')).includes(nq)){
          rows.push({kind, id:item.id, title:item.title, ...groupFields,
            date:searchEventDate(Object.assign({}, item, {date:item.date || item.startDate || todayKey}))});
        }
        if(kind === 'task') (item.subtasks || []).forEach(sub => {
          if(typeof isItemPendingDeletion==='function'&&isItemPendingDeletion('task',sub.id))return;
          if(searchNorm(sub.title).includes(nq)) rows.push({kind:'task', id:sub.id, parentId:item.id,
            title:sub.title, ...groupFields, meta:[item.title, group?.name].filter(Boolean).join(' · '), date:item.date || todayKey});
        });
      });
    });
    (state.groups || []).forEach(g => add({kind:'group',id:g.id,title:g.name}));
    (state.connections || []).filter(c => c.status === 'accepted').forEach(c =>
      add({kind:'friend',id:c.id,title:c.name || c.username || '',meta:c.username ? '@' + c.username : ''}));
    if(typeof FriendActivity!=='undefined')FriendActivity.list().filter(item=>item.kind!=='message').forEach(item=>{
      const peer=(state.connections||[]).find(c=>String(c.id)===String(item.friendId)&&c.status==='accepted');
      if(peer)add({kind:'friend-activity',id:item.id,friendId:String(item.friendId),activityKind:item.kind,title:item.title,meta:peer.name||peer.username||'',date:item.date||null});
    });
    if(typeof FinanceDesk !== 'undefined' && typeof FinanceDesk.searchEntries === 'function'){
      FinanceDesk.searchEntries().forEach(row => add(Object.assign({}, row, {source:'finance'})));
    }
    if(typeof UNIVERSITY_DESK_AVAILABLE !== 'undefined' && UNIVERSITY_DESK_AVAILABLE &&
       typeof UniversityDesk !== 'undefined' && typeof UniversityDesk.searchEntries === 'function'){
      UniversityDesk.searchEntries().forEach(row => add(Object.assign({}, row, {source:'university'})));
    }
  }
  // Coming days first (soonest on top), then past events (latest first).
  return [...rows, ...occ].sort((a, b) => {
    const exactA=searchNorm(a.title)===nq,exactB=searchNorm(b.title)===nq;
    if(exactA!==exactB)return exactA?-1:1;
    if((a.kind==='occasion')!==(b.kind==='occasion'))return a.kind==='occasion'?1:-1;
    if(!a.date || !b.date){ if(!!a.date !== !!b.date) return a.date ? 1 : -1; return String(a.title).localeCompare(String(b.title)); }
    const fa = a.date >= todayKey, fb = b.date >= todayKey;
    if(fa !== fb) return fa ? -1 : 1;
    return fa ? a.date.localeCompare(b.date) : b.date.localeCompare(a.date);
  }).slice(0, 30);
}

function searchWhen(key){
  const n = daysBetween(today, parseDateKey(key));
  if(n === 0) return t('searchToday');
  if(n === 1) return t('searchTomorrow');
  return (n > 0 ? t('searchInDays') : t('searchDaysAgo')).replace('{n}', dig(Math.abs(n)));
}

function renderSearchResults(){
  const box = document.getElementById('search-results');
  const input = document.getElementById('search-input');
  if(!box || !input) return;
  const q = input.value;
  if(!searchNorm(q)){ searchRenderedResults = []; box.innerHTML = ''; box.classList.remove('show'); return; }
  const results = searchFind(q);
  searchRenderedResults = results;
  box.setAttribute('dir', lang() === 'fa' ? 'rtl' : 'ltr');
  box.innerHTML = results.length ? results.map((r, i) => {
    const d = r.date ? parseDateKey(r.date) : null;
    const label = searchTypeLabel(r);
    const meta = [r.meta, d ? `${weekdayFull(d.getDay())} ${formatDateLabel(r.date)} · ${searchWhen(r.date)}` : ''].filter(Boolean).join(' · ');
    return `<button type="button" class="search-result ${r.holiday ? 'holiday' : ''}" role="option" data-i="${i}">
      <span class="search-kind" dir="auto"><b>${escapeHtml(label)}</b><small>${escapeHtml(searchWorkspaceLabel(r))}</small></span>
      <span class="search-result-main" dir="${lang() === 'fa' ? 'rtl' : 'ltr'}">
        <span class="search-result-title">${escapeHtml(r.title)}</span>
        ${meta ? `<span class="search-result-meta">${escapeHtml(meta)}</span>` : ''}
      </span>
    </button>`;
  }).join('') : `<div class="search-empty">${t('searchNoResults')}</div>`;
  box.classList.add('show');
}

/* The desk that shows this kind of thing: occasions, or planning for events. */
function searchTypeLabel(row){
  if(row.kind==='friend-activity')return t(({task:'searchTask',habit:'searchHabit',event:'searchEvent',message:'friendMessage',debt:'friendDebt'})[row.activityKind]||'connections');
  if(row.kind==='debt') return t(row.debtKind==='receivable'?'searchReceivable':'searchDebt');
  const names = {workspace:'searchWorkspace',task:'searchTask',habit:'searchHabit',event:'searchEvent',occasion:'searchOccasion',
    group:'searchGroup',friend:'searchFriend',account:'searchAccount',transaction:'searchTransaction',
    debt:'searchDebt',budget:'searchBudget',saving:'searchSaving'};
  const tx = {expense:'searchExpense',income:'searchIncome',transfer:'searchTransfer'};
  return t(tx[row.transactionKind] || names[row.kind] || 'searchTransaction');
}
function searchWorkspaceLabel(row){
  if(row.kind==='friend'||row.kind==='friend-activity')return t('connections');
  if(row.groupId)return t('friendGroups');
  if(row.kind==='group')return t('friendGroups');
  if(row.source==='university')return t('universityDesktop');
  if(row.source==='finance'||['account','transaction','debt','budget','saving','installment'].includes(row.kind))return t('financeDesktop');
  return t(row.kind==='workspace'?row.deskKey:row.kind==='task'?'planning':row.kind==='habit'?'habitsDesktop':'occasionsDesktop');
}

/* Sync rendered results with masking, lock and session changes. */
function refreshOpenSearch(){
  if(state.searchOpen) renderSearchResults();
  else {
    searchRenderedResults = [];
    const box = document.getElementById('search-results');
    if(box){ box.innerHTML = ''; box.classList.remove('show'); }
  }
}

function searchDeskIndex(kind){
  const keys = deskKeys();
  const want = ['occasion','event'].includes(kind) ? 'occasionsDesktop' : kind === 'habit' ? 'habitsDesktop' :
    ['account','transaction','debt','budget','saving','installment'].includes(kind) ? 'financeDesktop' : 'planning';
  return keys.indexOf(want);
}

function goToSearchResult(key, kind){
  const row = typeof key === 'object' && key ? key : {date:key,kind};
  if(!row || (state.guest && row.kind !== 'occasion')) return;
  const d = row.date ? parseDateKey(row.date) : state.homeDate || today;
  closeSearch();
  state.homeDate = d; state.selectedDate = d; state.calCursor = new Date(d);
  state.calFull = false; state.deskFull = false; state.menuPanelOpen = false;
  const index = row.groupId ? -1 : row.kind === 'workspace' ? deskKeys().indexOf(row.deskKey) : row.source==='university'?deskKeys().indexOf('universityDesktop'):searchDeskIndex(row.kind);
  if(index >= 0) state.activeDesktopIndex = index;
  haptic(10);
  render();
  if(row.source === 'finance' && typeof FinanceDesk.openSearchResult === 'function') return FinanceDesk.openSearchResult(row);
  if(row.source === 'university' && typeof UniversityDesk.openSearchResult === 'function') return UniversityDesk.openSearchResult(row);
  if(row.groupId && typeof openGroupView === 'function') return openGroupView(row.groupId);
  if(row.kind === 'group' && typeof openGroupView === 'function') return openGroupView(row.id);
  if(row.kind === 'occasion'&&row.key){state.occasionEditorKey=row.key;render();}
  if(row.kind === 'friend'||row.kind==='friend-activity'){
    const friendId=row.friendId||row.id;
    if(!(state.connections || []).some(c => String(c.id) === String(friendId) && c.status === 'accepted')) return;
    if(typeof friendThread !== 'undefined') friendThread = {friendId:String(friendId),kind:null,title:'',date:dateKey(d),amount:'',busy:false};
    state.menuPanelOpen = true; state.menuSubView = typeof friendThread !== 'undefined' ? 'friend-thread' : 'friends'; render(); return;
  }
  if(['task','habit','event'].includes(row.kind) && row.id){
    const parent = (row.kind==='event'&&typeof calendarEventRows==='function'?calendarEventRows():(state[row.kind + 's'] || [])).find(item => item.id === (row.parentId || row.id));
    if(!parent || parent.groupId) return;
    const item = row.parentId ? (parent.subtasks || []).find(sub => sub.id === row.id) : parent;
    if(!item) return;
    if(typeof openPopup === 'function') openPopup(row.kind, null, item);
  }
}

function wireSearch(){
  if(searchWired) return;
  const input = document.getElementById('search-input');
  const box = document.getElementById('search-results');
  if(!input || !box) return;
  searchWired = true;
  input.addEventListener('input', () => { clearTimeout(searchTimer); searchTimer = setTimeout(renderSearchResults, 120); });
  input.addEventListener('keydown', e => {
    if(e.key === 'Escape'){ e.preventDefault(); closeSearch(); }
    else if(e.key === 'ArrowDown'){e.preventDefault();box.querySelector('.search-result')?.focus();}
    else if(e.key === 'Enter'){ e.preventDefault(); box.querySelector('.search-result')?.click(); }
    else if(e.key === 'ArrowUp'){ e.preventDefault(); [...box.querySelectorAll('.search-result')].pop()?.focus(); }
  });
  box.addEventListener('keydown', e => {
    const items = [...box.querySelectorAll('.search-result')], i = items.indexOf(document.activeElement);
    if(e.key === 'ArrowUp' && i > 0){ e.preventDefault(); items[i - 1].focus(); }
    else if(e.key === 'ArrowDown'){ e.preventDefault(); (items[i + 1] || input).focus(); }
    else if(e.key === 'Escape'){ e.preventDefault(); closeSearch(); }
  });
  box.addEventListener('click', e => {
    const b = e.target.closest('.search-result');
    if(b){ const row = searchRenderedResults[Number(b.dataset.i)]; if(row) goToSearchResult(row); }
  });
}

function openSearch(){
  if(!state.searchOpen) trackEvent('search_open');
  wireSearch();
  state.searchOpen = true; state.navExpanded = false;
  setTimeout(tourWatch, 0);
  const input = document.getElementById('search-input');
  if(input){input.placeholder=t('searchPlaceholder');input.setAttribute('aria-label',t('searchLabel'));}
  document.querySelector('#search-bar .search-bar-close')?.setAttribute('aria-label', t('closeSearch'));
  syncSearchDom();
  updateNav();
  setTimeout(() => input?.focus(), 60);
  queueBackSync(); // Back closes the search (js/core/back-nav.js)
}

function closeSearch(){
  if(!state.searchOpen) return;
  state.searchOpen = false;
  clearTimeout(searchTimer);
  const input = document.getElementById('search-input');
  if(input){ input.value = ''; input.blur(); }
  renderSearchResults();
  syncSearchDom();
  queueBackSync();
}

function syncSearchDom(){
  const open = !!state.searchOpen;
  document.getElementById('toolbar')?.classList.toggle('searching', open);
  const bar = document.getElementById('search-bar');
  if(bar){ bar.classList.toggle('open', open); bar.setAttribute('aria-hidden', String(!open)); }
  document.getElementById('toolbar-search-btn')?.setAttribute('aria-expanded', String(open));
}
