/* One private wallet. The rendered cache and queued writes are sealed by
   FinanceVault; the general account sync and local-store never see them. */
function financeDisplayNumber(value,inRial){
  const number=typeof value==='bigint'?value:Number(value)||0;
  let text=typeof number==='bigint'?String(number):number.toFixed(0);
  if(inRial&&text!=='0')text+='0';
  return text.replace(/\B(?=(\d{3})+(?!\d))/g,',');
}
const FINANCE_DISCLOSURE_ARROW = '<svg class="finance-debt-chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>';

function financeNetCapsuleHtml(summary, eye=''){
  const {masked,people=[]}=summary;
  const net=BigInt(summary.net??0);
  const title=t(masked?'financeNetBalance':net>0n?'friendNetCreditor':net<0n?'friendNetDebtor':'friendNetSettled');
  const rial=pref('financeInRial');
  const formatted=value=>dig(financeDisplayNumber(value,rial))+' '+t(rial?'financeRial':'financeToman');
  const rows=masked?'':people.map(({person,kind,value})=>
    `<li><div><span>${escapeHtml(person)}</span><small>${t('financeEntry'+kind)}</small></div><b dir="auto">${escapeHtml(formatted(BigInt(value)))}</b></li>`).join('');
  return `<details class="finance-debt-capsule finance-net-capsule"><summary><span class="finance-debt-label">${title}</span>
    <strong dir="auto">${masked?'••••':escapeHtml(formatted(net<0n?-net:net))}</strong>${eye}${FINANCE_DISCLOSURE_ARROW}
    </summary><div class="finance-debt-people">${rows?`<ul>${rows}</ul>`:`<p class="finance-hint">${t(masked?'dashHidden':'financeNoDebts')}</p>`}</div></details>`;
}

const FinanceDesk = (function () {
  'use strict';
  let data = null, owner = null, syncing = null, busy = false, error = '';
  let accountsExpanded = false, selectedAccount = null;
  let transactionBefore=null,transactionsLoading=false,transactionGeneration=0,ledgerLimit=100;
  function financeErrorMessage(){
    const known=['finance_decrypt_failed','finance_storage_mode_changed','invalid_finance_data','invalid_amount','validation_error','account_not_found','balance_limit','request_conflict','financeInsufficientFunds','financeSaveError','financeSyncError','financeAccountPending'];
    return t(known.includes(error)?error:'financeSaveError');
  }
  let entryMenuOpen = false;
  let entryMenuAnchor = null;
  const AMOUNTS_KEY = 'toojibee-finance-hide-amounts';
  let amountsHidden = false;
  try { amountsHidden = localStorage.getItem(AMOUNTS_KEY) === 'true'; } catch (e) {}
  function displayMoney(value) { return amountsHidden ? '**** ' + t(pref('financeInRial')?'financeRial':'financeToman') : money(value); }
  function formatMoneyInput(input){
    const raw = input.value;
    if(/[^0-9۰-۹٠-٩,٬\s]/.test(raw)) return;
    const before = (raw.slice(0,input.selectionStart ?? raw.length).match(/[0-9۰-۹٠-٩]/g)||[]).length;
    const digits = raw.replace(/[۰-۹]/g,c=>String(c.charCodeAt(0)-1776)).replace(/[٠-٩]/g,c=>String(c.charCodeAt(0)-1632)).replace(/[,٬\s]/g,'');
    input.value = dig(digits.replace(/\B(?=(\d{3})+(?!\d))/g,','));
    let position = 0, count = 0;
    while(position < input.value.length && count < before){ if(/[0-9۰-۹٠-٩]/.test(input.value[position])) count++; position++; }
    input.setSelectionRange(position,position);
  }
  document.addEventListener('input', e => { if(!e.isComposing && e.target.matches('.finance-money-input')) formatMoneyInput(e.target); });
  document.addEventListener('compositionend', e => { if(e.target.matches('.finance-money-input')) formatMoneyInput(e.target); });
  function toggleAmounts(origin) {
    const widgetId=origin?.closest('[data-widget-id]')?.dataset.widgetId;
    amountsHidden = !amountsHidden;
    try { localStorage.setItem(AMOUNTS_KEY, String(amountsHidden)); } catch (e) {}
    render();
    (widgetId?document.querySelector('[data-widget-id="'+widgetId+'"] .finance-amount-toggle'):document.querySelector('.finance-amount-toggle'))?.focus({preventScroll:true});
  }
  let debtFriends = [];
  const MAX_AMOUNT = 9000000000000000;
  const PRESETS = [
    ['food','Food','expense',null], ['restaurant','Restaurant','expense','food'],
    ['cafe','Cafe','expense','food'], ['grocery','Groceries','expense','food'],
    ['transport','Transport','expense',null], ['taxi','Taxi','expense','transport'],
    ['fuel','Fuel','expense','transport'], ['transit','Public transport','expense','transport'],
    ['salary','Salary','income',null], ['gift','Gift','income',null],
    ['sales','Sales','income',null], ['other-income','Other income','income',null],
  ];

  function currentOwner() { return state.profile && state.profile.userId || ''; }
  function ensureOwner() {
    if (owner && owner !== currentOwner()) lock(false);
    return currentOwner();
  }
  function lock(shouldRender) { transactionBefore=null;transactionsLoading=false;transactionGeneration++;ledgerLimit=100;closeAccountDialog(); closeEntryDialog(); closeEntryMenu(); data = null; owner = null; debtFriends = []; error = ''; selectedAccount = null; accountsExpanded = false; FinanceVault.lock(); if (shouldRender !== false) render(); }
  function amount(value) {
    const raw = String(value || '').replace(/[۰-۹]/g, c => String(c.charCodeAt(0) - 1776))
      .replace(/[٠-٩]/g, c => String(c.charCodeAt(0) - 1632)).replace(/[\s,٬]/g, '');
    const n = Number(raw);
    return /^\d+$/.test(raw) && Number.isSafeInteger(n) && n > 0 && n <= MAX_AMOUNT ? n : null;
  }
  function money(n) { return dig(financeDisplayNumber(n,pref('financeInRial'))) + ' ' + t(pref('financeInRial')?'financeRial':'financeToman'); }
  function accountByClient(id) { return data.accounts.find(a => a.client_id === id); }
  function accountById(id) { return data.accounts.find(a => String(a.id) === String(id)); }
  function smsBridge() {
    const bridge = window.ToojibeeAndroid;
    return bridge && typeof bridge.financeSmsStatus === 'function'
      && typeof bridge.financeSmsDrafts === 'function' ? bridge : null;
  }
  function smsState() {
    const bridge = smsBridge();
    if (!bridge || !data || !owner) return null;
    try {
      const status = bridge.financeSmsStatus(owner);
      const drafts = status === 'enabled' ? JSON.parse(bridge.financeSmsDrafts(owner)) : [];
      return { status: status, drafts: Array.isArray(drafts) ? drafts : [] };
    } catch (e) { return { status: 'denied', drafts: [] }; }
  }
  function smsSetEnabled(enabled) {
    const bridge = smsBridge();
    if (!bridge || !data || !owner) return;
    bridge.financeSmsSetEnabled(owner, !!enabled);
    render();
  }
  function smsDismiss(id) {
    const bridge = smsBridge();
    if (!bridge || !owner || !/^sms-[a-f0-9]{64}$/.test(id || '')) return;
    bridge.financeSmsDismiss(owner, id);
    render();
  }
  async function smsConfirm(id, rawAmount, accountClientId) {
    const bridge = smsBridge(), current = smsState();
    const draft = current?.drafts.find(d => d.id === id);
    if (!bridge || !draft || !accountByClient(accountClientId)) return;
    let value = amount(rawAmount);
    if (!value) { error = 'invalid_amount'; render(); return; }
    if (data.transactions.some(row => row.request_id === id)) { smsDismiss(id); return; }
    const saved = await post(draft.direction === 'credit' ? 'income' : 'expense',
      String(value), accountClientId, null, '', null, id);
    if (saved) smsDismiss(id);
  }
  function categoryByClient(id) { return data.categories.find(c => c.client_id === id); }
  function categoryById(id) { return data.categories.find(c => String(c.id) === String(id)); }
  function categoryName(category) {
    if (!category) return '';
    const preset = PRESETS.find(p => 'preset-' + p[0] === category.client_id && p[1] === category.name);
    return preset ? t('financePreset' + preset[0].replace(/(^|-)([a-z])/g, (_,a,b) => b.toUpperCase())) : category.name;
  }
  function seedCategories() {
    if (data.categories.length) return false;
    for (const [key,name,kind,parent] of PRESETS) {
      const clientId = 'preset-' + key;
      const body = { client_id: clientId, name: name, kind: kind,
        parent_client_id: parent ? 'preset-' + parent : null };
      data.categories.push({ id: 'local:' + clientId, ...body, archived: false, color: '', icon: '' });
      if (Cloud.isConfigured()) data.pending.push({ type: 'category', body: body });
    }
    return true;
  }
  function accountName(entry) {
    const a = entry.account_client_id ? accountByClient(entry.account_client_id) : accountById(entry.account_id);
    return a ? a.name : '';
  }
  async function unlock(passphrase) {
    if (busy) return;
    busy = true; error = '';
    try {
      const uid = ensureOwner();
      const unlocked = await FinanceVault.open(uid, passphrase);
      if (uid !== currentOwner()) { lock(false); return; }
      data = unlocked;
      data.installmentPlans=data.installmentPlans||[];data.installmentPayments=data.installmentPayments||[];data.installmentReminders = data.installmentReminders && typeof data.installmentReminders === 'object' && !Array.isArray(data.installmentReminders) ? data.installmentReminders : {};
      owner = uid;
      if (Cloud.isConfigured() && Cloud.hasSession()) {
        const opened = data;
        Cloud.listConnections().then(rows => {
          if (data !== opened) return;
          debtFriends = rows.filter(row => row.status === 'accepted');
          if (!document.querySelector('#finance-debt-person:focus, #finance-debt-subject:focus')) render();
        }).catch(() => {});
      }
      if (seedCategories()) await save();
      render();
      await sync();
    } catch (e) {
      data = null; owner = null;
      error = e.message || 'finance_decrypt_failed';
      render();
    } finally { busy = false; }
  }
  async function save() { await FinanceVault.save(data); }
  function localEntry(accountClientId, value) {
    const a = accountByClient(accountClientId);
    if (!a) throw new Error('account_not_found');
    a.balance_toman = Number(a.balance_toman || 0) + value;
    return { account_client_id: accountClientId, amount_toman: value };
  }
  async function createAccount(name, kind, opening) {
    if (!data || busy) return;
    name = String(name || '').trim();
    if (!name || name.length > 100 || !['bank','cash','savings','other'].includes(kind)) { error = 'validation_error'; render(); return; }
    const rawOpening = String(opening || '').trim();
    if (rawOpening && !/^[0۰٠]$/.test(rawOpening) && !amount(rawOpening)) { error = 'invalid_amount'; render(); return; }
    const openingAmount = amount(rawOpening) || 0;
    const currentWallet = data.accounts.reduce((sum, a) => sum + Number(a.balance_toman || 0), 0);
    if (!Number.isSafeInteger(currentWallet + openingAmount) || currentWallet + openingAmount > MAX_AMOUNT) {
      error = 'balance_limit'; render(); return;
    }
    const clientId = Cloud.uuid(), localId = 'local:' + clientId;
    const body = { client_id: clientId, name: name, kind: kind };
    const wallet = data, previous = JSON.parse(JSON.stringify(data));
    let saved = false;
    busy = true;
    try{
      data.accounts.push({ id: localId, ...body, color: '', icon: '', archived: false, balance_toman: 0 });
      if (Cloud.isConfigured()) data.pending.push({ type: 'account', body: body });
      if (openingAmount) addLocalTransaction('opening', openingAmount, clientId, null, '');
    error = '';
      await save(); saved = true;
      render(); await sync(); return true;
    }catch(e){
      if(!saved && data === wallet) data = previous;
      error = 'financeSaveError'; render(); return saved;
    }finally{ busy = false; }
  }
  function toggleAccounts(){
    accountsExpanded = !accountsExpanded;
    const panel = document.querySelector('#finance-accounts');
    const button = document.querySelector('.finance-accounts-toggle');
    if(!panel || !button){ render(); return; }
    panel.style.height = panel.getBoundingClientRect().height + 'px';
    panel.setAttribute('aria-hidden', String(!accountsExpanded));
    panel.inert = !accountsExpanded;
    panel.querySelectorAll('button').forEach(child => { child.tabIndex = accountsExpanded ? 0 : -1; });
    button.setAttribute('aria-expanded', String(accountsExpanded));
    void panel.offsetHeight;
    panel.style.height = accountsExpanded ? panel.firstElementChild.offsetHeight + 'px' : '0px';
    panel.ontransitionend = e => { if(e.target === panel && accountsExpanded) panel.style.height = 'auto'; };
  }
  function selectAccount(clientId){ selectedAccount = clientId || null; accountsExpanded = false; render(); }
  async function updateAccount(clientId, patch){
    if(!data || busy) return false;
    const account = accountByClient(clientId);
    if(!account) return false;
    const name = String(patch.name ?? account.name).trim(), kind = patch.kind ?? account.kind;
    if(!name || name.length>100 || !['bank','cash','savings','other'].includes(kind)) { error='validation_error'; return false; }
    const wallet=data, previous=JSON.parse(JSON.stringify(data));
    let saved=false;
    busy=true;
    try{
      Object.assign(account,{name,kind}, 'archived' in patch ? {archived:!!patch.archived} : {});
      if(Cloud.isConfigured()) data.pending.push({type:'accountUpdate',body:{client_id:clientId,name,kind,archived:!!account.archived}});
      await save(); saved=true; error=''; render(); await sync(); return true;
    }catch(e){ if(!saved && data===wallet) data=previous; error='financeSaveError'; render(); return saved; }
    finally{busy=false;}
  }
  function requestAccountDeletion(clientId){
    const account = data && accountByClient(clientId);
    if(!account || account.archived) return;
    queueUndoDeletion('finance-account',clientId,account.name,()=>updateAccount(clientId,{archived:true}));
  }
  function accountMenu(clientId){
    if(!data || owner !== currentOwner()) return;
    const account = accountByClient(clientId);
    if(!account || account.archived) return;
    state.financeEntryOpen=true;
    const overlay=groupOverlay('finance-entry-overlay',closeEntryDialog);
    overlay.innerHTML=`<div class="group-dialog finance-account-dialog" role="dialog" aria-modal="true" aria-labelledby="finance-account-menu-title" dir="${lang()==='fa'?'rtl':'ltr'}"><div class="popup-topbar"><span class="popup-topbar-title" id="finance-account-menu-title">${escapeHtml(account.name)}</span><button type="button" class="popup-close" aria-label="${t('closeBtn')}">${ICONS.close}</button></div><div class="finance-account-menu-options"><button type="button" class="btn btn-outline" data-account-option="balance">${t('financeAddBalance')}</button><button type="button" class="btn btn-outline" data-account-option="edit">${t('editBtn')}</button><button type="button" class="btn btn-outline" data-account-option="delete">${t('deleteBtn')}</button></div></div>`;
    overlay.querySelector('.popup-close').onclick=closeEntryDialog;
    overlay.querySelectorAll('[data-account-option]').forEach(button=>button.onclick=()=>{
      const option=button.dataset.accountOption;
      if(option==='balance') openEntryDialog('income',clientId);
      else {closeEntryDialog(); if(option==='edit') openAccountDialog(clientId); else requestAccountDeletion(clientId);}
    });
    overlay.onkeydown=e=>{if(e.key==='Escape'){e.stopPropagation();closeEntryDialog();}};
    requestAnimationFrame(()=>{overlay.classList.add('show');overlay.querySelector('[data-account-option]')?.focus({preventScroll:true});});
    syncBackSteps();
  }
  function closeEntryMenu(){
    if(!entryMenuOpen) return;
    entryMenuOpen = false;
    entryMenuAnchor = null;
    const menu = document.querySelector('.finance-entry-portal');
    const actions = document.querySelector('.finance-entry-actions');
    if(menu){
      if(!actions || actions.querySelector('.finance-entry-options')) menu.remove();
      else {
        menu.classList.remove('show','finance-entry-portal');
        menu.style.cssText='';
        menu.inert = true;
        menu.setAttribute('aria-hidden','true');
        actions.appendChild(menu);
      }
    }
    document.querySelectorAll('[data-action="finance-new-entry"]').forEach(button=>button.setAttribute('aria-expanded','false'));
    if(typeof syncBackSteps==='function') syncBackSteps();
  }
  function positionEntryMenu(){
    const menu=document.querySelector('.finance-entry-portal'),button=entryMenuAnchor,device=document.getElementById('device');
    if(!entryMenuOpen||!menu||!device)return;
    if(!button?.isConnected){ closeEntryMenu(); return; }
    const rect=button.getBoundingClientRect(),bounds=device.getBoundingClientRect(),banner=document.getElementById('app-banner')?.getBoundingClientRect();
    const gap=parseFloat(getComputedStyle(menu).rowGap)||0,top=Math.max(bounds.top,banner?.bottom||0,0);
    menu.style.maxWidth=Math.max(0,bounds.width-2*gap)+'px';
    const width=menu.offsetWidth;
    const left=Math.max(gap,Math.min(rect.right-bounds.left-width,bounds.width-width-gap));
    const viewportLeft=bounds.left+left;
    let bottom=Math.min(bounds.bottom,innerHeight);
    for(const element of document.querySelectorAll('#toolbar-pill, #fab-add')){
      const dock=element.getBoundingClientRect();
      if(dock.width && dock.height && dock.top>=rect.bottom &&
        dock.left<viewportLeft+width && dock.right>viewportLeft) bottom=Math.min(bottom,dock.top);
    }
    const children=[...menu.children];
    const natural=children.reduce((sum,item)=>sum+item.offsetHeight,0)+gap*Math.max(0,children.length-1);
    const below=Math.max(0,bottom-rect.bottom-gap),above=Math.max(0,rect.top-top-gap);
    const upward=below<natural&&above>below,height=Math.min(natural,upward?above:below);
    menu.style.position='absolute';menu.style.left=left+'px';menu.style.right='auto';menu.style.bottom='auto';
    menu.style.top=(upward?rect.top-bounds.top-gap-height:rect.bottom-bounds.top+gap)+'px';
    menu.style.maxHeight=height+'px';
    menu.style.transformOrigin=upward?'bottom right':'top right';
  }
  function scheduleEntryMenuPosition(){
    if(entryMenuOpen)positionEntryMenu();
  }
  document.addEventListener('scroll',scheduleEntryMenuPosition,{capture:true,passive:true});
  window.addEventListener('resize',scheduleEntryMenuPosition);
  function newEntry(anchor){
    if(entryMenuOpen){closeEntryMenu();return;}
    const menu=document.querySelector('.finance-entry-options'),button=anchor||document.querySelector('[data-action="finance-new-entry"]');
    if(!menu||!button)return;
    entryMenuOpen=true;
    menu.classList.add('show');menu.inert=false;menu.setAttribute('aria-hidden','false');
    button.setAttribute('aria-expanded','true');
    entryMenuAnchor=button;
    document.getElementById('device').appendChild(menu);menu.classList.add('finance-entry-portal');
    positionEntryMenu();
    syncBackSteps();
  }
  function chooseEntry(kind){ if(kind==='installment'){closeEntryMenu();openInstallmentDialog();return;}  closeEntryMenu(); openEntryDialog(kind); }
  document.addEventListener('pointerdown', e => { if(entryMenuOpen && !e.target.closest('.finance-entry-actions, .workspace-floating-actions, .finance-entry-options')) closeEntryMenu(); });
  document.addEventListener('keydown', e => { if(entryMenuOpen && e.key === 'Escape'){ e.stopPropagation(); closeEntryMenu(); (document.querySelector('#workspace-floating-actions>[data-action="finance-new-entry"]') || document.querySelector('[data-action="finance-new-entry"]'))?.focus(); } });
  function closeEntryDialog(){
    if(!state.financeEntryOpen) return;
    state.financeEntryOpen = false;
    dropGroupOverlay('finance-entry-overlay', () => !state.financeEntryOpen);
    syncBackSteps();
    (document.querySelector('#workspace-floating-actions>[data-action="finance-new-entry"]') || document.querySelector('[data-action="finance-new-entry"]'))?.focus();
  }
  function financeDateField(labelKey,id,value='',optional=false){
    const label = t(labelKey);
    return `<div class="finance-field"><label for="${id}-button">${label}</label><input id="${id}" name="${id}" type="hidden" value="${escapeAttr(value)}">
      <div class="finance-date-buttons"><button type="button" class="btn btn-outline" id="${id}-button"
        data-finance-date="${id}" data-date-label="${escapeAttr(label)}"><span>${value?escapeHtml(formatDateLabel(value)):t('dateTitle')}</span></button>
        ${optional?`<button type="button" class="btn btn-outline" data-finance-date-clear="${id}" aria-label="${escapeAttr(t('financeClearDueDate'))}" ${value?'':'hidden'}>${ICONS.close}</button>`:''}</div></div>`;
  }
  document.addEventListener('click', event => {
    const button = event.target.closest('[data-finance-date], [data-finance-date-clear]');
    if(!button) return;
    const clearing = !!button.dataset.financeDateClear;
    const input = document.getElementById(button.dataset.financeDate || button.dataset.financeDateClear);
    if(!input) return;
    const field = input.parentElement;
    const trigger = field.querySelector('[data-finance-date]');
    const update = value => {
      if(!input.isConnected) return;
      input.value = value;
      trigger.querySelector('span').textContent = value ? formatDateLabel(value) : t('dateTitle');
      const clear = field.querySelector('[data-finance-date-clear]');
      if(clear) clear.hidden = !value;
      input.dispatchEvent(new Event('input',{bubbles:true}));
      trigger.focus({preventScroll:true});
    };
    if(clearing) update('');
    else openDatePicker({title:trigger.dataset.dateLabel,value:input.value,onPick:update});
  });
  function openEntryDialog(kind, accountClientId, friendId){
    if(state.guest || (!friendId && (!data || owner !== currentOwner())) || !['choose','debt','receivable','income','expense'].includes(kind)) return;
    const choosing = kind === 'choose';
    const debt = kind === 'debt' || kind === 'receivable';
    const friends=[...new Map([...debtFriends,...state.connections].filter(c=>c.status==='accepted'&&(!friendId||String(c.id)===friendId)).map(c=>[String(c.id),c])).values()];
    let requestId=uid(), photos=[], reading=false;
    const accounts = (data?.accounts || []).filter(a => !a.archived && !(typeof isItemPendingDeletion === 'function' && isItemPendingDeletion('finance-account',a.client_id)));
    state.financeEntryOpen = true;
    const overlay = groupOverlay('finance-entry-overlay', closeEntryDialog);
    overlay.innerHTML = `<div class="group-dialog finance-account-dialog" role="dialog" aria-modal="true" aria-labelledby="finance-entry-title" dir="${lang() === 'fa' ? 'rtl' : 'ltr'}">
      <div class="popup-topbar"><span class="popup-topbar-title" id="finance-entry-title">${t(choosing ? 'financeAddEntry' : 'financeEntry'+kind)}</span><button type="button" class="popup-close" aria-label="${t('closeBtn')}">${ICONS.close}</button></div>
      ${choosing ? `<div class="finance-entry-choices">${['debt','receivable','income','expense'].map(value => `<button type="button" class="btn btn-outline" data-entry-kind="${value}">${t('financeEntry'+value)}</button>`).join('')}</div>` : !debt && !accounts.length ? `<div class="finance-form"><p class="finance-hint">${t('financeNoAccounts')}</p><button type="button" class="btn btn-primary" id="finance-entry-add-account">${t('financeAddAccount')}</button></div>` : `<form class="finance-form" id="finance-entry-form">
      ${debt ? `<label class="finance-field">${t('financeDebtPerson')}<select id="finance-entry-person" required><option value="">${t('friendChoosePerson')}</option>${friends.map(c=>`<option value="${escapeAttr(String(c.id))}">${escapeHtml(String(c.username||c.name||'').replace(/^@+/,''))}${c.userId?' · '+escapeHtml(c.userId):''}</option>`).join('')}</select></label>${!friends.length?`<p class="finance-hint">${t('friendAddBeforeDebt')}</p>`:''}<label class="finance-field">${t('financeDebtSubject')}<input id="finance-entry-subject" maxlength="160" required></label><p class="finance-hint">${t('friendDebtNeedsApproval')}</p>` : `<label class="finance-field">${t('financeAccount')}<select id="finance-entry-account" required>${accounts.map(a => `<option value="${escapeAttr(a.client_id)}" ${a.client_id === (accountClientId || selectedAccount) ? 'selected' : ''}>${escapeHtml(a.name)}</option>`).join('')}</select></label>`}
      <label class="finance-field">${t('financeAmount')}<input class="finance-money-input" id="finance-entry-amount" inputmode="numeric" required></label>
      ${debt ? `${financeDateField('financeDebtDue','finance-entry-due','',true)}` : `<label class="finance-field">${t('financeNote')}<input id="finance-entry-note" maxlength="2000"></label>`}
      ${!debt?`<label class="finance-field">${t('financeReceiptPhotos')}<input type="file" id="finance-entry-photos" accept="image/*" multiple></label><div class="photo-add-row" id="finance-entry-photo-preview"></div>`:''}
      <p class="finance-error" role="alert" hidden></p><button type="submit" class="btn btn-primary">${t('add')}</button></form>`}</div>`;
    overlay.querySelector('.popup-close').onclick = closeEntryDialog;
    if(friendId){
      overlay.querySelectorAll('[data-entry-kind="income"],[data-entry-kind="expense"]').forEach(button=>button.remove());
      const peerField=overlay.querySelector('#finance-entry-person');
      if(peerField)peerField.value=friendId;
    }
    overlay.querySelectorAll('[data-entry-kind]').forEach(button => { button.onclick = () => openEntryDialog(button.dataset.entryKind,null,friendId); });
    overlay.querySelector('#finance-entry-add-account')?.addEventListener('click', () => { closeEntryDialog(); openAccountDialog(); });
    const form = overlay.querySelector('form');
    if(form)form.addEventListener('input',()=>{requestId=uid();});
    const photoInput=form?.querySelector('#finance-entry-photos');
    if(photoInput) photoInput.onchange=async()=>{
      const files=[...photoInput.files];
      photoInput.value='';
      if(!files.length || reading)return;
      if(files.length+photos.length>3){showToast(t('financeReceiptLimit'));return;}
      const submit=form.querySelector('[type=submit]');
      reading=true;submit.disabled=true;
      const decoded=await Promise.all(files.map(file=>new Promise(resolve=>imageToWebp(file,1280,resolve))));
      reading=false;submit.disabled=false;
      if(!form.isConnected)return;
      if(decoded.some(photo=>!photo)){showToast(t('photoReadFailed'));return;}
      photos.push(...decoded);
      const preview=form.querySelector('#finance-entry-photo-preview');
      preview.replaceChildren(...photos.map((photo,index)=>{
        const btn=document.createElement('button');
        btn.type='button';btn.className='btn btn-outline btn-small';
        btn.setAttribute('aria-label',t('removePhoto')+' '+dig(index+1));
        const img=document.createElement('img');img.src=photo;img.alt='';
        btn.append(img,ICONS.close ? document.createTextNode(' ×') : '');
        btn.onclick=()=>{photos=photos.filter(item=>item!==photo);btn.remove();};
        return btn;
      }));
    };
    if(form) form.onsubmit = async e => {
      e.preventDefault();
      const submit = form.querySelector('[type="submit"]');
      if(submit.disabled) return;
      submit.disabled = true;
      const value = id => form.querySelector('#finance-entry-'+id)?.value || '';
      let saved;
      try {
        if(debt){
          if(!friends.some(c=>String(c.id)===value('person'))||!amount(value('amount')))throw new Error('validation_error');
          saved=await window.FriendActivity.create({clientId:requestId,friendId:value('person'),kind:'debt',title:value('subject').trim(),amount:amount(value('amount')),date:value('due'),debtDirection:kind==='debt'?'sender':'recipient'});
        }else saved=await post(kind,value('amount'),value('account'),null,value('note'),null,requestId,photos);
      }catch(e){error='financeSaveError';}
      if(overlay.querySelector('form') !== form || !state.financeEntryOpen) return;
      if(saved){ closeEntryDialog(); showToast(t(debt?'friendDebtPending':'financeEntrySaved')); return; }
      const message = form.querySelector('.finance-error');
      message.textContent = financeErrorMessage(); message.hidden = false;
      submit.disabled = false;
    };
    overlay.onkeydown = e => {
      if(e.key === 'Escape'){ e.stopPropagation(); closeEntryDialog(); }
      if(e.key === 'Tab'){
        const fields = [...overlay.querySelectorAll('button:not(:disabled):not([hidden]), input:not([type=hidden]), select')];
        const first = fields[0], last = fields[fields.length-1];
        if(e.shiftKey && document.activeElement === first){ e.preventDefault(); last.focus(); }
        else if(!e.shiftKey && document.activeElement === last){ e.preventDefault(); first.focus(); }
      }
    };
    requestAnimationFrame(() => { overlay.classList.add('show'); overlay.querySelector('input, select, #finance-entry-add-account, [data-entry-kind]')?.focus({preventScroll:true}); });
    syncBackSteps();
  }
  function closeAccountDialog(){
    if(!state.financeAccountOpen) return;
    state.financeAccountOpen = false;
    dropGroupOverlay('finance-account-overlay', () => !state.financeAccountOpen);
    if(typeof syncBackSteps === 'function') syncBackSteps();
    document.querySelector('.finance-account-add')?.focus();
  }
  function openAccountDialog(clientId){
    if(!data || owner !== currentOwner()) return;
    const editing = clientId ? accountByClient(clientId) : null;
    if(clientId && !editing) return;
    state.financeAccountOpen = true;
    const overlay = groupOverlay('finance-account-overlay', closeAccountDialog);
    overlay.innerHTML = `<div class="group-dialog finance-account-dialog" role="dialog" aria-modal="true" aria-labelledby="finance-account-title" dir="${lang() === 'fa' ? 'rtl' : 'ltr'}">
      <div class="popup-topbar"><span class="popup-topbar-title" id="finance-account-title">${t(editing?'editBtn':'financeAddAccount')}</span><button type="button" class="popup-close" aria-label="${t('closeBtn')}">${ICONS.close}</button></div>
      <form class="finance-form" id="finance-account-form">
        <label class="finance-field">${t('financeName')}<input id="finance-account-name" value="${escapeAttr(editing?.name || '')}" maxlength="100" required autocomplete="off"></label>
        <label class="finance-field">${t('financeAccountKind')}<select id="finance-account-kind">${['cash','bank','savings','other'].map(k => `<option value="${k}">${t('financeKind'+k)}</option>`).join('')}</select></label>
        ${editing?'':`<label class="finance-field">${t('financeOpening')}<input class="finance-money-input" id="finance-opening" type="text" inputmode="numeric" placeholder="0"></label>`}
        <p class="finance-error" role="alert" hidden></p>
        <button type="submit" class="btn btn-primary">${t(editing?'saveChanges':'add')}</button>
      </form></div>`;
    overlay.querySelector('.popup-close').onclick = closeAccountDialog;
    const form = overlay.querySelector('form');
    if(editing) form.querySelector('#finance-account-kind').value=editing.kind;
    form.onsubmit = async e => {
      e.preventDefault();
      const button = form.querySelector('[type="submit"]');
      if(button.disabled) return;
      button.disabled = true;
      const saved = editing
        ? await updateAccount(editing.client_id,{name:form.querySelector('#finance-account-name').value,kind:form.querySelector('#finance-account-kind').value})
        : await createAccount(form.querySelector('#finance-account-name').value, form.querySelector('#finance-account-kind').value, form.querySelector('#finance-opening').value);
      if(saved){ closeAccountDialog(); return; }
      const message = form.querySelector('.finance-error');
      message.textContent = financeErrorMessage(); message.hidden = false;
      button.disabled = false;
    };
    overlay.onkeydown = e => {
      if(e.key === 'Escape'){ e.stopPropagation(); closeAccountDialog(); }
      if(e.key === 'Tab'){
        const fields = [...overlay.querySelectorAll('button:not(:disabled):not([hidden]), input:not([type=hidden]), select')];
        const first = fields[0], last = fields[fields.length - 1];
        if(e.shiftKey && document.activeElement === first){ e.preventDefault(); last.focus(); }
        else if(!e.shiftKey && document.activeElement === last){ e.preventDefault(); first.focus(); }
      }
    };
    requestAnimationFrame(() => { overlay.classList.add('show'); form.querySelector('input').focus(); });
    syncBackSteps();
  }
  async function createCategory(name, kind, parentClientId) {
    if (!data || busy) return;
    name = String(name || '').trim();
    const parent = parentClientId ? categoryByClient(parentClientId) : null;
    if (!name || name.length > 100 || !['income','expense'].includes(kind)
      || (parentClientId && (!parent || parent.kind !== kind || parent.parent_id || parent.parent_client_id))) {
      error = 'validation_error'; render(); return;
    }
    const clientId = Cloud.uuid();
    const body = { client_id: clientId, name: name, kind: kind, parent_client_id: parentClientId || null };
    data.categories.push({ id: 'local:' + clientId, ...body, archived: false, color: '', icon: '' });
    if (Cloud.isConfigured()) data.pending.push({ type: 'category', body: body });
    error = '';
    try { await save(); render(); await sync(); } catch (e) { error = 'financeSaveError'; render(); }
  }
  async function createBudget(name, rawAmount, categoryClientId, period, startDate, endDate, rollover) {
    if (!data || busy) return;
    name = String(name || '').trim();
    const value = amount(rawAmount);
    const category = categoryClientId ? categoryByClient(categoryClientId) : null;
    if (!name || name.length > 100 || !value || (categoryClientId && (!category || category.kind !== 'expense'))
      || !['weekly','monthly','custom'].includes(period) || !/^\d{4}-\d\d-\d\d$/.test(startDate || '')
      || (period === 'custom' && (!/^\d{4}-\d\d-\d\d$/.test(endDate || '') || endDate < startDate || rollover))) {
      error = 'validation_error'; render(); return;
    }
    const clientId = Cloud.uuid();
    const body = { client_id: clientId, name: name, amount_toman: value,
      category_client_id: categoryClientId || null, period: period,
      start_date: startDate, end_date: period === 'custom' ? endDate : null, rollover: !!rollover };
    data.budgets.push({ id: 'local:' + clientId, ...body, category_id: category ? category.id : null });
    if (Cloud.isConfigured()) data.pending.push({ type: 'budget', body: body });
    error = '';
    try { await save(); render(); await sync(); } catch (e) { error = 'financeSaveError'; render(); }
  }
  function debtByClient(id) { return data.debts.find(row => row.client_id === id); }

  async function createDebt(kind, person, subject, rawAmount, dueDate, remind, friendId) {
    if (!data || busy) return;
    const friend = debtFriends.find(row => row.id === friendId);
    person = String(person || friend?.name || '').trim();
    subject = String(subject || '').trim();
    const principal = amount(rawAmount);
    if (!['debt', 'receivable'].includes(kind) || !person || person.length > 100
        || !subject || subject.length > 160 || !principal || (friendId && !friend)
        || (dueDate && !/^\d{4}-\d\d-\d\d$/.test(dueDate)) || (remind && !dueDate)) {
      error = 'validation_error'; render(); return;
    }
    if (remind) askNotificationPermission().catch(() => {});
    const body = { client_id: Cloud.uuid(), kind, person, subject, principal_toman: principal,
      due_date: dueDate || null, remind: !!remind, friend_id: friend?.id || null };
    const wallet = data, previous = JSON.parse(JSON.stringify(data));
    let saved = false;
    busy = true;
    try {
      data.debts.unshift({ id: 'local:' + body.client_id, ...body, remaining_toman: principal, settlements: [] });
      if (Cloud.isConfigured()) data.pending.push({ type: 'debt', body });
      error = '';
      await save(); saved = true;
      render(); refreshDebtReminders(); await sync(); return true;
    } catch (e) {
      if(!saved && data === wallet) data = previous;
      error = 'financeSaveError'; render(); return saved;
    } finally { busy = false; }
  }

  async function settleDebt(clientId, accountClientId, rawAmount) {
    if (!data || owner!==currentOwner() || busy) return;
    const debt = debtByClient(clientId);
    const account = accountByClient(accountClientId);
    const value = amount(rawAmount);
    if (!debt || !account || account.archived || !value) { error = 'validation_error'; render(); return; }
    if (value > debt.remaining_toman) { error = 'settlement_exceeds_remaining'; render(); return; }
    const requestId = Cloud.uuid();
    const occurredAt = new Date().toISOString();
    const kind = debt.kind === 'debt' ? 'debt_payment' : 'debt_receipt';
    try {
      addLocalTransaction(kind, value, accountClientId, null, '', null, requestId, occurredAt, false);
      debt.remaining_toman -= value;
      debt.settlements.unshift({ request_id: requestId, amount_toman: value, occurred_at: occurredAt });
      if (Cloud.isConfigured()) data.pending.push({ type: 'debt-settlement', body: {
        debt_client_id: clientId, account_client_id: accountClientId, request_id: requestId,
        amount_toman: value, occurred_at: occurredAt,
      }});
      if (debt.remaining_toman === 0) debt.remind = false;
      error = '';
      await save(); render();
      if (debt.remaining_toman === 0) forgetItemReminders('finance-debt', clientId);
      await sync();
    } catch (e) { error = ['balance_limit','financeInsufficientFunds'].includes(e.message) ? e.message : 'financeSaveError'; render(); }
  }

  function refreshDebtReminders() {
    syncAndroidSchedule(true);
    syncPushSchedule(true);
  }

  function scheduleAccount(row) {
    return row.account_client_id ? accountByClient(row.account_client_id) : accountById(row.account_id);
  }

  async function recurrenceAction(action, el) {
    if (!data || busy || owner !== currentOwner()) return;
    const opened = data;
    busy = true;
    let snapshot;
    try {
      if (syncing) await syncing;
      if (data !== opened || owner !== currentOwner()) return;
      snapshot = JSON.stringify(data);
      const input = field => document.getElementById('finance-recurrence-' + field)?.value || '';
      const today = FinanceBudgets.today();
      let body;
      if (action === 'create') {
        body = { client_id: Cloud.uuid(), name: input('name').trim(), kind: input('kind'),
          amount_toman: amount(input('amount')), account_client_id: input('account'),
          frequency: input('frequency'), start_date: input('start'), end_date: input('end') || null,
          reminder_time: input('reminder') };
        const account = accountByClient(body.account_client_id);
        if (!account || account.archived || !body.name || body.name.length > 100 || !body.amount_toman ||
            !['income','expense'].includes(body.kind) || !FinanceRecurrences.frequencies.includes(body.frequency) ||
            !FinanceRecurrences.validDate(body.start_date) || body.end_date &&
            (!FinanceRecurrences.validDate(body.end_date) || body.end_date < body.start_date) ||
            body.reminder_time && !/^([01]\d|2[0-3]):[0-5]\d$/.test(body.reminder_time)) throw new Error('validation_error');
        data.recurrences.push({ ...body, paused: false, revision: 0 });
        if (body.reminder_time) askNotificationPermission().catch(() => {});
      } else {
        const form = el.closest('[data-recurrence-id]');
        const row = data.recurrences.find(item => item.client_id === form?.dataset.recurrenceId);
        if (!row) throw new Error('validation_error');
        if (action === 'pause') {
          body = { client_id: row.client_id, revision: row.revision, paused: !row.paused };
          row.paused = body.paused; row.revision++;
        } else {
          const due = FinanceRecurrences.next(row, data.recurrenceHistory);
          if (!due || due !== form.dataset.dueDate || due > today || row.paused) throw new Error('financeRecurrenceNotDue');
          const account = scheduleAccount(row);
          body = { client_id: row.client_id, due_date: due };
          let transactionId;
          if (action === 'link') {
            transactionId = form.querySelector('.finance-recurrence-link')?.value;
            if (!FinanceRecurrences.candidates(row, account, data).some(tx => tx.request_id === transactionId))
              throw new Error('financeRecurrenceInvalidLink');
            body.transaction_request_id = transactionId;
          } else if (action === 'confirm' && account && !account.archived) {
            transactionId = 'due-' + row.client_id + '-' + due;
            addLocalTransaction(row.kind, row.amount_toman, account.client_id, null, row.name, null, transactionId,
              new Date().toISOString(), false);
          } else throw new Error('validation_error');
          data.recurrenceHistory.unshift({ ...body, transaction_request_id: transactionId,
            linked: action === 'link', pending: Cloud.isConfigured() });
          action = 'confirm';
        }
      }
      if (Cloud.isConfigured()) data.pending.push({ type: 'recurrence-' + action, body });
      await save();
      snapshot = null;
      if (data === opened) { error = ''; refreshDebtReminders(); render(); await sync(); }
    } catch (e) {
      if (data === opened) {
        if (snapshot) Object.assign(data, JSON.parse(snapshot));
        error = e.message; render();
      }
    } finally { busy = false; }
  }

  function debtReminderSlots(day) {
    if (!data || owner !== currentOwner()) return [];
    const date = dateKey(day);
    return data.debts.filter(row => row.remind && row.remaining_toman > 0 && row.due_date === date).map(row => {
      const at = atTimeOn(day, '09:00');
      return { slot: `at|finance-debt|${row.client_id}|${date}|${at}`, kind: 'finance-debt',
        id: row.client_id, date, at, item: { title: t('financeDebtReminderTitle') },
        title: t('financeDebtReminderTitle'), body: t('financeDebtReminderBody') };
    });
  }

  function renderDebts(options) {
    const sharedRows = (window.FriendActivity?.list() || []).filter(r => r.kind === 'debt').map(r => `<div class="finance-budget"><strong>${escapeHtml(r.title)}</strong><small>${t(r.outgoing ? 'financeDebtKindreceivable' : 'financeDebtKinddebt')} · ${escapeHtml(FriendActivity.peer(r))}</small><span>${money(r.amount)}${r.done ? ' · ' + t('financeDebtSettled') : ''}</span></div>`).join('');
    const rows = sharedRows + data.debts.map(row => `<div class="finance-budget" data-debt-id="${escapeAttr(row.client_id)}">
      <strong>${escapeHtml(row.subject)}</strong>
      <small>${t('financeDebtKind' + row.kind)} · ${escapeHtml(row.person)}${row.due_date ? ' · ' + escapeHtml(row.due_date) : ''}</small>
      <span>${t('financeDebtPrincipal')} ${money(row.principal_toman)} · ${row.remaining_toman ? t('financeDebtRemaining') + ' ' + money(row.remaining_toman) : t('financeDebtSettled')}</span>
      ${row.settlements.length ? `<details><summary>${t('financeDebtHistory')}</summary><ul>${row.settlements.map(item =>
        `<li>${money(item.amount_toman)} · ${escapeHtml(new Date(item.occurred_at).toLocaleDateString(lang() === 'fa' ? 'fa-IR' : 'en-US'))}</li>`).join('')}</ul></details>` : ''}
      ${row.remaining_toman && options ? `<details><summary>${t('financeDebtSettle')}</summary>
        <label class="finance-field">${t('financeAmount')}<input class="finance-debt-settlement-amount" inputmode="numeric" value="${row.remaining_toman}"></label>
        <label class="finance-field">${t('financeAccount')}<select class="finance-debt-settlement-account">${options}</select></label>
        <button type="button" class="btn btn-primary" data-action="finance-settle-debt">${t('financeDebtSettle')}</button>
      </details>` : ''}
    </div>`).join('');
    const friends = debtFriends.map(friend => `<option value="${escapeAttr(friend.id)}">${escapeHtml(friend.name)}</option>`).join('');
    return `<div class="section-title">${t('financeDebts')}</div>
      ${rows ? `<div class="finance-budget-list">${rows}</div>` : `<div class="empty-hint">${t('financeNoDebts')}</div>`}
      <div class="finance-form">
        <label class="finance-field">${t('financeTransactionKind')}<select id="finance-debt-kind">
          ${['debt','receivable'].map(kind => `<option value="${kind}">${t('financeDebtKind' + kind)}</option>`).join('')}</select></label>
        ${friends ? `<label class="finance-field">${t('financeDebtFriend')}<select id="finance-debt-friend">
          <option value="">${t('financeChoose')}</option>${friends}</select></label>` : ''}
        <label class="finance-field">${t('financeDebtPerson')}<input id="finance-debt-person" maxlength="100"></label>
        <label class="finance-field">${t('financeDebtSubject')}<input id="finance-debt-subject" maxlength="160"></label>
        <label class="finance-field">${t('financeDebtPrincipal')}<input id="finance-debt-principal" inputmode="numeric"></label>
        ${financeDateField('financeDebtDue','finance-debt-due','',true)}
        <label class="finance-field"><input id="finance-debt-remind" type="checkbox">${t('financeDebtRemind')}</label>
        <button type="button" class="btn btn-primary" data-action="finance-add-debt">${t('financeAddDebt')}</button>
      </div>`;
  }

  function addLocalTransaction(kind, value, accountClientId, destinationClientId, note, categoryClientId, stableId,
    occurredAt = new Date().toISOString(), enqueue = true) {
    const kinds = enqueue ? ['opening','income','expense','transfer'] : ['debt_payment','debt_receipt','income','expense'];
    if (!kinds.includes(kind) || !Number.isSafeInteger(value) || value<1 || value>MAX_AMOUNT || !accountByClient(accountClientId) || accountByClient(accountClientId).archived
      || (kind === 'transfer' && (!destinationClientId || destinationClientId === accountClientId || !accountByClient(destinationClientId))))
      throw new Error('validation_error');
    const category = categoryClientId ? categoryByClient(categoryClientId) : null;
    if (categoryClientId && (!category || category.kind !== kind || category.archived)) throw new Error('validation_error');
    const requestId = stableId || Cloud.uuid();
    const deltas = [[accountClientId, ['expense','transfer','debt_payment'].includes(kind) ? -value : value]];
    if (kind === 'transfer') deltas.push([destinationClientId, value]);
    for (const [id, delta] of deltas) {
      const balance = Number(accountByClient(id).balance_toman || 0) + delta;
      if(delta<0&&balance<0)throw new Error('financeInsufficientFunds');
      if (!Number.isSafeInteger(balance) || Math.abs(balance) > MAX_AMOUNT) throw new Error('balance_limit');
    }
    const wallet = data.accounts.reduce((sum, a) => sum + Number(a.balance_toman || 0), 0)
      + deltas.reduce((sum, pair) => sum + pair[1], 0);
    if (!Number.isSafeInteger(wallet) || Math.abs(wallet) > MAX_AMOUNT) {
      throw new Error('balance_limit');
    }
    const entries = deltas.map(([id, delta]) => localEntry(id, delta));
    data.transactions.unshift({ id: 'local:' + requestId, request_id: requestId, kind: kind,
      amount_toman: value, occurred_at: occurredAt, note: note, source_id: stableId || '',
      category_client_id: categoryClientId || null, category_id: category ? category.id : null,
      entries: entries });
    if (enqueue && Cloud.isConfigured()) data.pending.push({ type: 'transaction', body: {
      request_id: requestId, kind: kind, amount_toman: value, account_client_id: accountClientId,
      destination_client_id: destinationClientId, category_client_id: categoryClientId || null,
      note: note, source_id: stableId || '', occurred_at: occurredAt,
    }});
  }
  async function post(kind, rawAmount, accountClientId, destinationClientId, note, categoryClientId, stableId, photos=[]) {
    if (!data || owner!==currentOwner() || busy) return;
    const value = amount(rawAmount);
    if (!value) { error = 'invalid_amount'; render(); return; }
    const wallet = data, previous = JSON.parse(JSON.stringify(data));
    let saved = false;
    busy = true;
    try {
      addLocalTransaction(kind, value, accountClientId, destinationClientId || null, String(note || '').slice(0, 2000), categoryClientId || null, stableId || null);
      if(stableId && photos.length){
        data.transactionPhotos={...data.transactionPhotos,[stableId]:photos.slice(0,3)};
      }
      error = '';
      await save(); saved = true; render(); await sync(); return true;
    } catch (e) {
      if(!saved && data === wallet) data = previous;
      error = ['validation_error','invalid_amount','balance_limit','financeInsufficientFunds'].includes(e.message) ? e.message : 'financeSaveError'; render(); return saved;
    } finally { busy = false; }
  }
  let savingsSaving = false;
  async function changeSavings(type, build) {
    if (!data || busy || savingsSaving) return;
    const current = data;
    savingsSaving = true;
    try {
      if (syncing) await syncing;
      if (data !== current) return;
      const goals = data.savingsGoals.slice(), movements = data.savingsMovements.slice();
      const pending = data.pending.slice();
      try {
        const body = build();
        if (body && Cloud.isConfigured()) data.pending.push({ type, body });
      } catch (e) {
        error = e.message; render(); return;
      }
      try {
        await save();
      } catch (e) {
        current.savingsGoals = goals;
        current.savingsMovements = movements;
        current.pending = pending;
        if (data === current) { error = 'financeSaveError'; render(); }
        return;
      }
      if (data === current) { error = ''; render(); await sync(); }
    } finally {
      savingsSaving = false;
    }
  }
  function createSavingsGoal(name, raw) {
    return changeSavings('savingsGoal', () => FinanceSavings.createGoal(data, Cloud.uuid(), name, amount(raw)));
  }
  function moveSavings(account, source, destination, raw) {
    return changeSavings('savingsMovement', () => FinanceSavings.createMovement(
      data, Cloud.uuid(), account, source, destination, amount(raw)));
  }
  function discardSavingsMovement() {
    return changeSavings(null, () => {
      const op = data.pending[0];
      if (op?.type !== 'savingsMovement' || !op.rejected) return;
      data.savingsMovements = data.savingsMovements.filter(move => move.request_id !== op.body.request_id);
      data.pending.shift();
    });
  }
  async function sync() {
    if (!data || !Cloud.isConfigured() || !Cloud.hasSession()) return;
    if (syncing) return syncing;
    const opened = data, startedOwner = owner;
    let retry = false;
    const active = () => data === opened && currentOwner() === startedOwner && Cloud.hasSession();
    const guarded = async work => {
      if (!active()) throw new Error('finance_locked');
      const result = await work();
      if (!active()) throw new Error('finance_locked');
      return result;
    };
    syncing = (async function () {
      try {
        while (active() && data.pending.length) {
          const op = data.pending[0];
          if (op.type === 'account') {
            const row = await guarded(() => Cloud.financeCreateAccount(op.body));
            const local = accountByClient(op.body.client_id);
            if (local) Object.assign(local, row);
          } else if (op.type === 'accountUpdate') {
            const local = accountByClient(op.body.client_id);
            if(!local || !Number.isInteger(local.id)) throw new Error('financeAccountPending');
            const {client_id,...patch} = op.body;
            const row = await guarded(() => Cloud.financeUpdateAccount(local.id,patch));
            // Later queued updates keep their optimistic local values until acknowledged.
            if(!data.pending.slice(1).some(next=>next.type==='accountUpdate' && next.body.client_id===client_id)) Object.assign(local,row);
          } else if (op.type === 'category') {
            const parent = op.body.parent_client_id ? categoryByClient(op.body.parent_client_id) : null;
            if (parent && String(parent.id).startsWith('local:')) throw new Error('financeCategoryPending');
            const row = await guarded(() => Cloud.financeCreateCategory({ client_id: op.body.client_id,
              name: op.body.name, kind: op.body.kind, parent_id: parent ? parent.id : null }));
            const local = categoryByClient(op.body.client_id);
            if (local) Object.assign(local, row);
          } else if (op.type === 'transaction') {
            const body = op.body;
            const source = accountByClient(body.account_client_id);
            const destination = body.destination_client_id ? accountByClient(body.destination_client_id) : null;
            if (!source || String(source.id).startsWith('local:') || (destination && String(destination.id).startsWith('local:')))
              throw new Error('financeAccountPending');
            const category = body.category_client_id ? categoryByClient(body.category_client_id) : null;
            if (category && String(category.id).startsWith('local:')) throw new Error('financeCategoryPending');
            await guarded(() => Cloud.financePostTransaction({ request_id: body.request_id, kind: body.kind,
              amount_toman: body.amount_toman, account_id: source.id,
              destination_id: destination ? destination.id : null, category_id: category ? category.id : null, note: body.note,
              occurred_at: body.occurred_at, source_id: body.source_id || '' }));
          } else if (op.type === 'budget') {
            const category = op.body.category_client_id ? categoryByClient(op.body.category_client_id) : null;
            if (category && String(category.id).startsWith('local:')) throw new Error('financeCategoryPending');
            await guarded(() => Cloud.financeCreateBudget({ client_id: op.body.client_id,
              name: op.body.name, amount_toman: op.body.amount_toman,
              category_id: category ? category.id : null, period: op.body.period,
              start_date: op.body.start_date, end_date: op.body.end_date,
              rollover: op.body.rollover }));
          } else if (op.type === 'debt') {
            const row = await guarded(() => Cloud.financeCreateDebt(op.body));
            if (debtByClient(op.body.client_id)) debtByClient(op.body.client_id).id = row.id;
          } else if (op.type === 'debt-settlement') {
            const body = op.body;
            const debt = debtByClient(body.debt_client_id);
            const account = accountByClient(body.account_client_id);
            if (!Number.isInteger(debt?.id) || !Number.isInteger(account?.id)) throw new Error('financeAccountPending');
            await guarded(() => Cloud.financeSettleDebt({ debt_id: debt.id, account_id: account.id, request_id: body.request_id,
              amount_toman: body.amount_toman, occurred_at: body.occurred_at }));
          } else if (op.type.startsWith('recurrence-')) {
            await guarded(() => FinanceRecurrences.syncOperation(op, accountByClient));
          } else if (op.type === 'savingsGoal') {
            const goal = await guarded(() => Cloud.financeCreateSavingsGoal(op.body));
            const local = data && FinanceSavings.byKey(data.savingsGoals, op.body.client_id);
            if (local) Object.assign(local, goal);
          } else if (op.type === 'savingsMovement') {
            try {
              await guarded(() => Cloud.financeMoveSavings(FinanceSavings.movementPayload(data, op.body)));
            } catch (e) {
              if (['savings_insufficient_free', 'savings_insufficient_reserved', 'savings_goal_not_found',
                'account_not_found', 'balance_limit', 'request_conflict'].includes(e.code || e.message)) {
                op.rejected = true;
                await save();
              }
              throw e;
            }
          } else if(op.type==='installment'){
            await guarded(()=>Cloud.financeCreateInstallment(op.body));
          } else if(op.type==='installmentArchive'||op.type==='installmentUpdate'){
            await guarded(()=>Cloud.financeUpdateInstallment(op.body));
          } else if(op.type==='installmentPay'){
            const account=accountByClient(op.body.account_client_id);
            if(!Number.isInteger(account?.id))throw Error('financeAccountPending');
            const {account_client_id,...payment}=op.body;
            await guarded(()=>Cloud.financePayInstallment({...payment,account_id:account.id}));
          } else throw new Error('invalid_finance_data');
          if (!active()) return;
          data.pending.shift();
          await save(); // Crash-safe: every successful request has a stable idempotency key.
        }
        const [remote, budgets, savings, debts, recurring, installments] = await guarded(() => Promise.all([
          Cloud.financeState(), Cloud.financeBudgets(), Cloud.financeSavings(), Cloud.financeDebts(), Cloud.financeRecurrences(), Cloud.financeInstallments()
        ]));
        if (data.pending.length) { retry = true; return; }
        data.accounts = remote.accounts;
        data.categories = remote.categories || [];
        data.transactions = remote.transactions;
        transactionBefore=remote.transaction_page?.next_before_id||null;transactionsLoading=false;transactionGeneration++;ledgerLimit=100;
        data.budgets = budgets.budgets || [];
        data.savingsGoals = savings.goals;
        data.savingsMovements = savings.movements;
        const previouslyReminded = data.debts.filter(row => row.remind).map(row => row.client_id);
        data.installmentPlans=installments.plans;data.installmentPayments=installments.payments;
        data.recurrences = recurring.schedules;
        data.recurrenceHistory = recurring.history;
        data.debts = debts.debts || [];
        await save();
        previouslyReminded.filter(id => !debtByClient(id)?.remind).forEach(id => forgetItemReminders('finance-debt', id));
        refreshDebtReminders();
        error = '';
      } catch (e) { if (active()) error = 'financeSyncError'; }
      render();
    })().finally(() => { syncing = null; if (retry && active()) sync(); });
    return syncing;
  }
  function installmentSummary(plan){
    const payments = new Map(data.installmentPayments.filter(payment=>payment.client_id===plan.client_id).map(payment=>[payment.index,payment]));
    const schedule = FinanceInstallments.schedule(plan.total_toman,plan.count,plan.first_due_date);
    const remaining = schedule.filter(row=>!payments.has(row.index));
    const paidRows = schedule.filter(row=>payments.has(row.index)).map(row=>({
      ...row,paidAt:payments.get(row.index).paid_at ||
        data.transactions.find(tx=>tx.source_id===`installment:${plan.client_id}:${row.index}`)?.occurred_at
    }));
    return {plan,remaining,paidRows,paid:paidRows.length,next:remaining[0],left:remaining.reduce((total,row)=>total+row.amount_toman,0)};
  }
  function installmentGroups(){
    const active=[],archive=[];
    for(const plan of data.installmentPlans){
      if(plan.hidden || isItemPendingDeletion('finance-installment',plan.client_id)) continue;
      const summary=installmentSummary(plan);
      (plan.archived||!summary.next?archive:active).push(summary);
    }
    return {active,archive};
  }
  function renderInstallments({active,archive}){
    if(!active.length&&!archive.length&&!pref('financeShowInstallmentCapsule')) return '';
    const displayedMonth = displayMonthYear(state.homeDate || today);
    const monthKey = date => {
      const {monthLabel,yearLabel} = displayMonthYear(date);
      return monthLabel + ' ' + yearLabel;
    };
    const selectedMonth = monthKey(state.homeDate || today);
    const monthlyPayments = active.flatMap(({plan,remaining}) => remaining
      .filter(row => monthKey(parseDateKey(row.due_date)) === selectedMonth)
      .map(row => ({...row,name:plan.name,clientId:plan.client_id})))
      .sort((a,b) => a.due_date.localeCompare(b.due_date) || a.name.localeCompare(b.name));
    const cards=active.map(({plan,paid,next,left})=>{
      const progress=`${dig(paid)} / ${dig(plan.count)}`;
      const id = escapeAttr(plan.client_id), reminder = data.installmentReminders?.[plan.client_id];
      const reminderLabel = reminder ? dig(reminder.time) : t('reminder');
      return `<article class="finance-installment">
        <button type="button" class="installment-card-link" data-installment-open="${id}" aria-label="${escapeAttr(plan.name)}"></button>
        <b>${escapeHtml(plan.name)}</b>
        <div class="installment-progress" role="img" aria-label="${escapeAttr(progress)}">
          <svg class="installment-progress-ring" viewBox="0 0 80 80" aria-hidden="true">
            <circle cx="40" cy="40" r="34"/>${paid ? `<circle cx="40" cy="40" r="34" pathLength="100" stroke-dasharray="${100*paid/plan.count} 100"/>` : ''}
          </svg><strong dir="ltr">${progress}</strong>
        </div>
        <small>${t('financeInstallmentRemaining')} ${displayMoney(left)}</small>
        <div class="installment-actions">
          <button type="button" class="btn btn-outline btn-small" data-installment-pay="${id}" data-index="${next.index}">${t('financeInstallmentPay')}</button>
          <button type="button" class="btn btn-outline btn-small installment-reminder" data-installment-reminder="${id}" aria-pressed="${!!reminder}" aria-label="${escapeAttr(reminder ? t('reminder')+' '+reminderLabel : t('reminder'))}">${reminder?.delivery==='alarm'?ICONS.alarmIcon:ICONS.bellIcon}</button>
        </div>
        <small class="installment-due">${t('financeInstallmentNextDue')} · ${escapeHtml(formatDateLabel(next.due_date))}</small>
      </article>`;
    }).join('');
    return `<section class="installment-list" id="finance-installments" tabindex="-1">
      <h3 class="section-title">${t('financeInstallments')}</h3>
      <div class="finance-monthly-installments">
        <h4>${t('financeInstallmentsOfMonth').replace('{month}', escapeHtml(displayedMonth.monthLabel+' '+displayedMonth.yearLabel))}</h4>
        ${monthlyPayments.length ? `<ul>${monthlyPayments.map(row => `<li><button type="button" class="installment-list-link" data-installment-open="${escapeAttr(row.clientId)}"><span><b>${escapeHtml(row.name)}</b><small>${escapeHtml(formatDateLabel(row.due_date))}</small></span><b dir="auto">${displayMoney(row.amount_toman)}</b></button></li>`).join('')}</ul>` : `<p class="finance-hint">${t('financeNoInstallmentsThisMonth')}</p>`}
      </div>
      ${cards?`<div class="finance-installment-grid${active.length>2?' is-scrollable':''}"${active.length>2?` tabindex="0" role="region" aria-label="${escapeAttr(t('financeInstallments'))}"`:''}>${cards}</div>`:`<p class="finance-hint">${t('financeNoInstallments')}</p>`}
      ${archive.length?`<details class="finance-installment-archive"><summary>${t('financeInstallmentArchiveTitle')} · ${dig(archive.length)}</summary>
        <ul>${archive.map(({plan})=>`<li><button type="button" class="installment-list-link" data-installment-open="${escapeAttr(plan.client_id)}"><span>${escapeHtml(plan.name)}</span>${FINANCE_DISCLOSURE_ARROW}</button></li>`).join('')}</ul></details>`:''}
    </section>`;
  }
  function showInstallmentDetails(clientId){
    if(!data || owner!==currentOwner() || isItemPendingDeletion('finance-installment',clientId)) return;
    const plan=data.installmentPlans.find(row=>row.client_id===clientId&&!row.hidden);
    if(!plan)return;
    const {paidRows,remaining,next,left}=installmentSummary(plan);
    const id=escapeAttr(clientId);
    const showRows=(rows,title,empty)=>`<section class="installment-detail-group">
      <h3>${t(title)} <span>${dig(rows.length)}</span></h3>
      ${rows.length?`<ol>${rows.map(row=>{
        const paymentDate=row.paidAt?new Date(row.paidAt):null;
        const paidDate=paymentDate&&!isNaN(paymentDate)?formatDateLabel(dateKey(paymentDate)):'';
        return `<li><div><b>${dig(row.index+1)} · ${t('financeInstallmentDue')} ${escapeHtml(formatDateLabel(row.due_date))}</b>
          ${paidDate?`<small>${t('financeInstallmentPaidOn')} · ${escapeHtml(paidDate)}</small>`:''}</div><b dir="auto">${displayMoney(row.amount_toman)}</b></li>`;
      }).join('')}</ol>`:`<p class="finance-hint">${t(empty)}</p>`}</section>`;
    state.financeEntryOpen=true;
    const overlay=groupOverlay('finance-entry-overlay',closeEntryDialog);
    overlay.innerHTML=`<div class="group-dialog finance-account-dialog installment-detail-dialog" role="dialog" aria-modal="true" aria-labelledby="installment-detail-title" dir="${lang()==='fa'?'rtl':'ltr'}" data-installment-detail="${id}">
      <div class="popup-topbar"><b id="installment-detail-title">${escapeHtml(plan.name)}</b><button type="button" class="popup-close" aria-label="${t('closeBtn')}">${ICONS.close}</button></div>
      <div class="installment-detail-content" tabindex="0">
        <dl class="installment-detail-totals"><div><dt>${t('financeInstallmentTotal')}</dt><dd>${displayMoney(plan.total_toman)}</dd></div><div><dt>${t('financeInstallmentRemaining')}</dt><dd>${displayMoney(left)}</dd></div></dl>
        ${showRows(paidRows,'financeInstallmentsPaid','financeNoPaidInstallments')}
        ${showRows(remaining,'financeInstallmentsUnpaid','financeNoUnpaidInstallments')}
      </div>
      <div class="installment-detail-actions">
        ${next&&!plan.archived?`<button type="button" class="btn btn-primary" data-installment-pay="${id}" data-index="${next.index}">${t('financeInstallmentPay')}</button><button type="button" class="btn btn-outline" data-installment-reminder="${id}">${t('reminder')}</button>`:''}
        <button type="button" class="btn btn-outline" data-installment-edit="${id}">${t('editBtn')}</button>
        <button type="button" class="btn btn-outline" data-installment-delete="${id}">${t('deleteBtn')}</button>
      </div></div>`;
    const close=overlay.querySelector('.popup-close');
    close.onclick=closeEntryDialog;
    overlay.onkeydown=e=>{
      if(e.key==='Escape'){e.stopPropagation();closeEntryDialog();}
      if(e.key!=='Tab')return;
      const buttons=overlay.querySelectorAll('button'),last=buttons[buttons.length-1];
      if(e.shiftKey&&document.activeElement===close){e.preventDefault();last.focus();}
      if(!e.shiftKey&&document.activeElement===last){e.preventDefault();close.focus();}
    };
    requestAnimationFrame(()=>{if(close.isConnected){overlay.classList.add('show');close.focus({preventScroll:true});}});
    syncBackSteps();
  }
  async function changeInstallment(action,body){
    if(!data||owner!==currentOwner()||busy)return false;
    const wallet=data,previous=JSON.parse(JSON.stringify(data));busy=true;
    let persisted=false;
    try{
      if(action==='installment'){
        FinanceInstallments.schedule(body.total_toman,body.count,body.first_due_date);
        if(!body.name.trim()||body.name.length>100)throw Error('validation_error');
        data.installmentPlans.push({...body,archived:false,revision:0});
      }else if(action==='installmentArchive'||action==='installmentUpdate'){
        const plan=data.installmentPlans.find(p=>p.client_id===body.client_id);
        if(!plan || plan.revision!==body.revision)throw Error('request_conflict');
        const {paid}=installmentSummary(plan);
        if('hidden' in body){
          plan.hidden=body.hidden;
        }else if('archived' in body) plan.archived=body.archived;
        else{
          if(!body.name?.trim()||body.name.length>100)throw Error('validation_error');
          if('total_toman' in body){
            if(paid)throw Error('request_conflict');
            FinanceInstallments.schedule(body.total_toman,body.count,body.first_due_date);
            Object.assign(plan,{total_toman:body.total_toman,count:body.count,first_due_date:body.first_due_date});
          }
          plan.name=body.name;
        }
        plan.revision++;
      }else{
        const plan=data.installmentPlans.find(p=>p.client_id===body.client_id);
        if(!plan)return false;
        const previousPayment=data.installmentPayments.find(p=>p.client_id===body.client_id&&p.index===body.index);
        if(previousPayment)return previousPayment.account_client_id===body.account_client_id||(Number.isInteger(previousPayment.account_id)&&previousPayment.account_id===accountByClient(body.account_client_id)?.id);
        if(plan.archived||plan.hidden||isItemPendingDeletion('finance-installment',plan.client_id))return false;
        const row=FinanceInstallments.schedule(plan.total_toman,plan.count,plan.first_due_date)[body.index];
        if(!row||!accountByClient(body.account_client_id)||accountByClient(body.account_client_id).archived)throw Error('validation_error');
        const paidAt=new Date().toISOString();
        addLocalTransaction('expense',row.amount_toman,body.account_client_id,null,'[Installment payment] '+plan.name,null,'installment:'+body.client_id+':'+body.index,paidAt,false);
        body={...body,expected_amount_toman:row.amount_toman,expected_due_date:row.due_date};
        data.installmentPayments.push({...body,paid_at:paidAt});
        if(!installmentSummary(plan).next){ plan.archived=true; plan.revision++; }
      }
      if(Cloud.isConfigured())data.pending.push({type:action,body});
      await save();persisted=true;render();
      if(action !== 'installment' && wallet.installmentReminders?.[body.client_id]) forgetItemReminders('finance-installment',body.client_id);
      await sync();return true;
    }catch(e){if(!persisted&&data===wallet)data=previous;error=['invalid_amount','validation_error','financeInsufficientFunds','balance_limit'].includes(e.message)?e.message:'financeSaveError';render();return false;}finally{busy=false;}
  }
  function installmentReminderSlots(day){
    if(!data || owner !== currentOwner()) return [];
    const key = dateKey(day), slots = [];
    for(const plan of data.installmentPlans){
      const rule = data.installmentReminders?.[plan.client_id];
      if(!rule || plan.archived || plan.hidden) continue;
      const due = dateKey(addDays(day, rule.days));
      if(!installmentSummary(plan).remaining.some(payment => payment.due_date === due)) continue;
      const at = atTimeOn(day, rule.time);
      if(at == null) continue;
      const title = t('financeInstallmentReminderTitle');
      slots.push({slot:`at|finance-installment|${plan.client_id}|${key}|${at}`,kind:'finance-installment',
        id:plan.client_id,date:key,title,body:rule.text || title,at,delivery:rule.delivery});
    }
    return slots;
  }
  function openInstallmentReminder(clientId){
    if(!data || owner !== currentOwner() || !data.installmentPlans.some(p => p.client_id === clientId && !p.archived)) return;
    const wallet = data, old = data.installmentReminders?.[clientId];
    let delivery = old?.delivery || 'notification';
    state.financeEntryOpen = true;
    const overlay = groupOverlay('finance-entry-overlay',closeEntryDialog);
    overlay.innerHTML = `<div class="group-dialog finance-account-dialog" role="dialog" aria-modal="true" aria-labelledby="installment-reminder-title" dir="${lang()==='fa'?'rtl':'ltr'}">
      <div class="popup-topbar"><b id="installment-reminder-title">${t('reminder')}</b><button type="button" class="popup-close" aria-label="${t('closeBtn')}">${ICONS.close}</button></div>
      <form class="finance-form">
        <div class="reminder-delivery" role="group" aria-label="${escapeAttr(t('reminderDelivery'))}">
          ${[['notification','bellIcon','deliveryNotification'],['alarm','alarmIcon','deliveryAlarm']].map(([value,icon,label]) => `<button type="button" class="btn ${delivery===value?'btn-primary':'btn-outline'}" data-installment-delivery="${value}" aria-pressed="${delivery===value}">${ICONS[icon]||ICONS.bellIcon}${t(label)}</button>`).join('')}
        </div>
        <label class="finance-field">${t('reminderAt')}<input type="time" name="time" required value="${escapeAttr(old?.time || '09:00')}"></label>
        <label class="finance-field">${t('financeInstallmentReminderDay')}<select name="days">${[0,1,2,7].map(days => `<option value="${days}" ${(old?.days||0)===days?'selected':''}>${days?t('reminderDaysBefore').replace('{n}',dig(days)):t('financeInstallmentOnDue')}</option>`).join('')}</select></label>
        <label class="finance-field">${t('customReminderText')}<input name="text" maxlength="200" value="${escapeAttr(old?.text || '')}"></label>
        <p class="finance-error" role="alert" hidden></p>
        <div class="finance-detail-actions"><button type="submit" class="btn btn-primary">${t('saveChanges')}</button>${old?`<button type="button" class="btn btn-outline" data-remove-installment-reminder>${t('noReminder')}</button>`:''}</div>
      </form></div>`;
    const form = overlay.querySelector('form');
    overlay.querySelector('.popup-close').onclick = closeEntryDialog;
    const choices = [...form.querySelectorAll('[data-installment-delivery]')];
    for(const button of choices) button.onclick = () => {
      delivery = button.dataset.installmentDelivery;
      for(const option of choices){
        const selected = option === button;
        option.setAttribute('aria-pressed',String(selected));
        option.classList.toggle('btn-primary',selected);
        option.classList.toggle('btn-outline',!selected);
      }
    };
    const persist = async rule => {
      if(busy || data !== wallet || owner !== currentOwner()) return;
      busy = true;
      if(rule) askNotificationPermission().catch(() => {});
      if(rule) wallet.installmentReminders[clientId] = rule;
      else delete wallet.installmentReminders[clientId];
      try{
        await save();
        if(data !== wallet || owner !== currentOwner()) return;
        forgetItemReminders('finance-installment',clientId);
        closeEntryDialog();
        render();
      }catch(error){
        if(old) wallet.installmentReminders[clientId] = old;
        else delete wallet.installmentReminders[clientId];
        const alert = form.querySelector('[role=alert]');
        alert.textContent = t('financeSaveError');
        alert.hidden = false;
      }finally{busy=false;}
    };
    form.onsubmit = e => {
      e.preventDefault();
      persist({delivery,time:form.elements.time.value,days:Number(form.elements.days.value),text:form.elements.text.value.trim()});
    };
    form.querySelector('[data-remove-installment-reminder]')?.addEventListener('click',() => persist(null));
    overlay.onkeydown = e => { if(e.key==='Escape'){ e.stopPropagation(); closeEntryDialog(); } };
    requestAnimationFrame(() => { overlay.classList.add('show'); overlay.querySelector('.popup-close')?.focus(); });
    syncBackSteps();
  }
  function openInstallmentDialog(clientId,index){
    if(!data||owner!==currentOwner())return;
    const returnToDetails=!!document.querySelector('#finance-entry-overlay [data-installment-detail]');
    closeEntryMenu();state.financeEntryOpen=true;
    const paying=!!clientId,plan=data.installmentPlans.find(p=>p.client_id===clientId),accounts=data.accounts.filter(a=>!a.archived);
    if(paying&&!plan)return;
    const overlay=groupOverlay('finance-entry-overlay',closeEntryDialog);
    overlay.innerHTML=`<div class="group-dialog finance-account-dialog" role="dialog" aria-modal="true" aria-labelledby="installment-title" dir="${lang()==='fa'?'rtl':'ltr'}"><div class="popup-topbar"><b id="installment-title">${t(paying?'financeInstallmentPay':'financeInstallmentCreate')}</b><button type="button" class="popup-close" aria-label="${t('closeBtn')}">${ICONS.close}</button></div><form class="finance-form">${paying?`<p>${escapeHtml(plan.name)}</p><label class="finance-field">${t('financeAccount')}<select name="account" required>${accounts.map(a=>`<option value="${escapeAttr(a.client_id)}">${escapeHtml(a.name)}</option>`).join('')}</select></label>`:`<label class="finance-field">${t('financeName')}<input name="name" maxlength="100" required></label><label class="finance-field">${t('financeInstallmentAmount')}<input name="perPayment" class="finance-money-input" inputmode="numeric" required></label><label class="finance-field">${t('financeInstallmentCount')}<input name="count" type="number" min="1" max="360" value="12" required></label>${financeDateField('financeInstallmentFirstDue','finance-installment-first',dateKey(today))}<p class="finance-hint">${t('financeInstallmentHint')}</p>`}<p class="finance-error" role="alert" hidden></p><button class="btn btn-primary" type="submit" ${paying&&!accounts.length?'disabled':''}>${t(paying?'financeInstallmentPay':'add')}</button></form></div>`;
    overlay.querySelector('.popup-close').onclick=closeEntryDialog;
    overlay.querySelector('form').onsubmit=async e=>{e.preventDefault();const form=e.currentTarget,button=form.querySelector('[type=submit]');if(button.disabled)return;button.disabled=true;try{const values=new FormData(form),body=paying?{client_id:clientId,index:Number(index),account_client_id:values.get('account')}:{client_id:Cloud.uuid(),name:String(values.get('name')).trim(),total_toman:FinanceInstallments.principal(amount(values.get('perPayment')),Number(values.get('count'))),count:Number(values.get('count')),first_due_date:values.get('finance-installment-first')};const ok=await changeInstallment(paying?'installmentPay':'installment',body);if(ok){if(form.isConnected){if(returnToDetails)showInstallmentDetails(clientId);else closeEntryDialog();}showToast(t(paying?'financeInstallmentPaid':'financeInstallmentSaved'));}else{button.disabled=false;const alert=form.querySelector('[role=alert]');alert.hidden=false;alert.textContent=financeErrorMessage();}}catch(e){button.disabled=false;const alert=form.querySelector('[role=alert]');alert.hidden=false;alert.textContent=t(e.message==='invalid_amount'?'invalid_amount':'financeSaveError');}};
    overlay.onkeydown=e=>{if(e.key==='Escape'){e.stopPropagation();closeEntryDialog();}if(e.key==='Tab'){const fields=[...overlay.querySelectorAll('button:not(:disabled):not([hidden]),input:not([type=hidden]),select')],first=fields[0],last=fields[fields.length-1];if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus();}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus();}}};
    requestAnimationFrame(()=>{overlay.classList.add('show');overlay.querySelector('input,select')?.focus();});syncBackSteps();
  }
  function editInstallment(clientId){
    const plan=data?.installmentPlans.find(row=>row.client_id===clientId&&!row.hidden);
    if(!plan||owner!==currentOwner())return;
    const revision=plan.revision, canSchedule=installmentSummary(plan).paid===0;
    state.financeEntryOpen=true;
    const overlay=groupOverlay('finance-entry-overlay',closeEntryDialog);
    const returnToDetails=!!overlay.querySelector('[data-installment-detail]');
    overlay.innerHTML=`<div class="group-dialog finance-account-dialog" role="dialog" aria-modal="true" aria-labelledby="installment-edit-title" dir="${lang()==='fa'?'rtl':'ltr'}">
      <div class="popup-topbar"><b id="installment-edit-title">${t('financeInstallmentEdit')}</b><button type="button" class="popup-close" aria-label="${t('closeBtn')}">${ICONS.close}</button></div>
      <form class="finance-form"><label class="finance-field">${t('financeName')}<input name="name" maxlength="100" required value="${escapeAttr(plan.name)}"></label>
      ${canSchedule?`<label class="finance-field">${t('financeInstallmentTotal')}<input name="total" class="finance-money-input" inputmode="numeric" required value="${escapeAttr(String(plan.total_toman))}"></label>
        <label class="finance-field">${t('financeInstallmentCount')}<input type="number" name="count" min="1" max="360" required value="${plan.count}"></label>
        ${financeDateField('financeInstallmentFirstDue','finance-installment-edit-first',plan.first_due_date)}`:`<p class="finance-hint">${t('financeInstallmentScheduleLocked')}</p>`}
      <p class="finance-error" role="alert" hidden></p><button type="submit" class="btn btn-primary">${t('saveChanges')}</button></form></div>`;
    overlay.querySelector('.popup-close').onclick=closeEntryDialog;
    overlay.querySelector('form').onsubmit=async e=>{
      e.preventDefault();
      const form=e.currentTarget, button=form.querySelector('[type=submit]');
      if(button.disabled)return;
      button.disabled=true;
      const fields=new FormData(form), changes={client_id:clientId,revision,name:fields.get('name').trim()};
      if(canSchedule)Object.assign(changes,{total_toman:amount(fields.get('total')),count:Number(fields.get('count')),first_due_date:fields.get('finance-installment-edit-first')});
      if(await changeInstallment('installmentUpdate',changes)){
        if(form.isConnected){
          if(returnToDetails)showInstallmentDetails(clientId);
          else closeEntryDialog();
        }
        return;
      }
      button.disabled=false;
      const alert=form.querySelector('[role=alert]');
      alert.textContent=financeErrorMessage();alert.hidden=false;
    };
    overlay.onkeydown=e=>{if(e.key==='Escape'){e.stopPropagation();closeEntryDialog();}};
    requestAnimationFrame(()=>{overlay.classList.add('show');overlay.querySelector('input')?.focus();});
    syncBackSteps();
  }
  document.addEventListener('click',e=>{
    const button=e.target.closest('[data-installment-open],[data-installment-reminder],[data-installment-pay],[data-installment-edit],[data-installment-delete]');
    if(!button)return;
    const {installmentOpen,installmentReminder,installmentPay,installmentEdit,installmentDelete,index}=button.dataset;
    if(installmentOpen)showInstallmentDetails(installmentOpen);
    if(installmentReminder)openInstallmentReminder(installmentReminder);
    if(installmentPay)openInstallmentDialog(installmentPay,index);
    if(installmentEdit)editInstallment(installmentEdit);
    if(installmentDelete){
      const plan=data?.installmentPlans.find(row=>row.client_id===installmentDelete&&!row.hidden);
      if(!plan || owner!==currentOwner())return;
      closeEntryDialog();
      const body={client_id:plan.client_id,revision:plan.revision,hidden:true};
      queueUndoDeletion('finance-installment',plan.client_id,plan.name,async()=>{
        if(!await changeInstallment('installmentUpdate',body))showToast(financeErrorMessage());
      });
    }
  });
  function visibleDeskDebts(){
    const seen=new Set();
    return ledgerDebts().filter(row=>{
      const id=row.client_id||row.id;
      if(seen.has(id)||row.disputed||row.pending_approval||['pending','disputed','rejected','cancelled'].includes(row.status))return false;
      seen.add(id);return ['debt','receivable'].includes(row.kind)&&Number.isFinite(Number(row.remaining_toman))&&Number(row.remaining_toman)>=0;
    });
  }
  function ledgerDebts(){
    const rows=data.debts||[],seen=new Set(rows.map(r=>r.client_id));
    const shared=(window.FriendActivity?.localFinanceRows?.()||[]).concat(typeof GroupSplits!=='undefined'?GroupSplits.localFinanceRows():[]);
    return rows.concat(shared.filter(r=>!seen.has(r.client_id)));
  }
  function friendSnapshot(peer){
    if(!data||!owner||owner!==currentOwner()||state.guest||!state.connections.some(c=>String(c.id)===String(peer.id)&&c.status==='accepted'))return {status:'restricted',rows:[]};
    const ids=new Set([String(peer.id),String(peer.userId||'')].filter(Boolean));
    const rows=visibleDeskDebts().filter(row=>ids.has(String(row.friend_id))&&Number(row.remaining_toman)>0);
    const totals={debt:0,receivable:0};rows.forEach(row=>totals[row.kind]+=Number(row.remaining_toman));
    if(amountsHidden)return {status:'ready',masked:true,rows:[]};
    return {status:rows.length?'ready':'empty',masked:false,...totals,net:totals.receivable-totals.debt,rows:rows.map(row=>({kind:row.kind,subject:row.subject||'',remaining:Number(row.remaining_toman)}))};
  }
  function outstandingBalance(){
    let debt=0n,receivable=0n,total=0;
    const groups=new Map();
    for(const row of visibleDeskDebts()){
      const amount=Number(row.remaining_toman);
      if(!Number.isSafeInteger(amount)||amount<=0) continue;
      const value=BigInt(amount);
      if(row.kind==='receivable') receivable+=value;
      else debt+=value;
      total++;
      const person=String(row.person||row.subject||t('financeDebtPerson')).trim();
      const key=row.kind+'|'+person;
      const group=groups.get(key)||{person,kind:row.kind,value:0n};
      group.value+=value;
      groups.set(key,group);
    }
    const people=[...groups.values()].map(row=>({...row,value:String(row.value)}));
    return {net:String(receivable-debt),receivable:Number(receivable),debt:Number(debt),total,people};
  }
  function renderFinanceCapsules(active){
    const capsules=[];
    if(pref('financeShowNetCapsule')){
      capsules.push(financeNetCapsuleHtml(amountsHidden?{masked:true}:outstandingBalance()));
    }
    if(pref('financeShowInstallmentCapsule')){
      capsules.push(`<div class="finance-debt-capsule"><button type="button" class="finance-installment-summary" data-finance-jump-installments>
        <span class="finance-debt-label">${t('financeInstallments')}</span><strong dir="auto">${displayMoney(active.reduce((sum,row)=>sum+row.left,0))}</strong>
        </button></div>`);
    }
    return capsules.length?`<div class="finance-debt-capsules finance-desk-capsules" style="--finance-capsules:${capsules.length}">${capsules.join('')}</div>`:'';
  }
  async function loadMoreTransactions(){
    if(transactionsLoading||!data||owner!==currentOwner())return;
    if(deskLedgerRows().length>ledgerLimit){ledgerLimit+=100;render();return;}
    if(!transactionBefore||!Cloud.hasSession())return;
    transactionsLoading=true;const opened=data,startedOwner=owner,before=transactionBefore,generation=transactionGeneration;render();
    try{
      const page=await Cloud.financeState(before);
      if(data!==opened||owner!==startedOwner||owner!==currentOwner()||generation!==transactionGeneration)return;
      const seen=new Set(data.transactions.map(row=>row.request_id||String(row.id)));
      data.transactions.push(...(page.transactions||[]).filter(row=>!seen.has(row.request_id||String(row.id))));
      transactionBefore=page.transaction_page?.next_before_id||null;ledgerLimit+=100;await save();
    }catch(e){if(data===opened&&owner===currentOwner())error='financeSyncError';}
    finally{if(generation===transactionGeneration){transactionsLoading=false;if(data===opened&&owner===currentOwner())render();}}
  }
  function deskLedgerRows(){
    const debts=new Set(visibleDeskDebts().map(r=>r.client_id));
    const rows=searchEntries().filter(r=>r.kind==='debt'?debts.has(r.id):r.kind==='transaction'&&['income','expense'].includes(r.transactionKind));
    rows.sort((a,b)=>String(b.date||'').localeCompare(String(a.date||'')));return rows;
  }
  function renderDeskLedger(){
    const range = state.workspaceRange;
    const rows=deskLedgerRows().filter(row=>!range || (row.date && row.date>=range.start && row.date<=range.end));
    return `<section class="finance-ledger"><div class="section-title">${t('financeTransactions')}</div>${rows.length?rows.slice(0,ledgerLimit).map(r=>`<button type="button" class="finance-ledger-row" data-finance-record-kind="${r.kind}" data-finance-record-id="${escapeAttr(r.id)}"><span class="finance-ledger-copy"><b>${escapeHtml(r.title)}</b><small>${escapeHtml(r.meta)}</small>${r.date?`<small dir="auto">${escapeHtml(typeof formatDateLabel==='function'?formatDateLabel(r.date):r.date)}</small>`:''}</span><span class="finance-ledger-type">${t(r.installmentPayment?'financeInstallmentPayment':'financeEntry'+(r.debtKind||r.transactionKind))}</span></button>`).join(''):`<p class="finance-hint">${t('financeNoTransactions')}</p>`}${transactionBefore||rows.length>ledgerLimit?`<button type="button" class="btn btn-outline finance-more" data-action="finance-more-transactions" ${transactionsLoading?'disabled aria-busy="true"':''}>${t('loadMore')}</button>`:''}</section>`;
  }
  document.addEventListener('click',e=>{
    if(e.target.closest('[data-finance-jump-installments]')){
      const section=document.getElementById('finance-installments');
      section?.focus({preventScroll:true});
      section?.scrollIntoView({block:'nearest'});
      return;
    }
    if(e.target.closest('[data-action="finance-more-transactions"]')){loadMoreTransactions();return;}
    const button=e.target.closest('[data-finance-record-id]');if(!button)return;
    const row=searchEntries().find(r=>r.id===button.dataset.financeRecordId&&r.kind===button.dataset.financeRecordKind);
    if(row)openSearchResult(row);
  });
  function renderDesk() {
    if(entryMenuOpen) closeEntryMenu();
    ensureOwner();
    if (!data) {
      if(!error){
        if(!busy) queueMicrotask(() => unlock());
        return '<section class="finance-desk" aria-busy="true">'+(typeof loadingSkeleton==='function'?loadingSkeleton(2):'<div class="empty-hint">…</div>')+'</section>';
      }
      return `<section class="finance-desk">
        <div class="section-title">${t('financeDesktop')}</div>
        ${error ? `<p class="finance-error" role="alert">${financeErrorMessage()}</p>` : ''}
        <button type="button" class="btn btn-primary" data-action="finance-unlock">${t('retryBtn')}</button>
      </section>`;
    }
    const accounts = deskFinanceAccounts(data.accounts.filter(a => !a.archived && !(typeof isItemPendingDeletion === 'function' && isItemPendingDeletion('finance-account',a.client_id))));
    const selected = accounts.find(a => a.client_id === selectedAccount);
    const total = accounts.reduce((sum,a) => sum + Number(a.balance_toman || 0), 0);
    const balance = accounts.filter(a => a.kind !== 'savings').reduce((sum,a) => sum + Number(a.balance_toman || 0), 0);
    const plans=installmentGroups();
    return `<section class="finance-desk">
      <div class="finance-wallet"><div class="finance-summary"><div class="finance-summary-copy"><span>${escapeHtml(selected ? selected.name : t('financeWallet'))}</span><div class="finance-balance-line"><strong dir="auto">${displayMoney(selected ? selected.balance_toman : balance)}</strong><button type="button" class="finance-amount-toggle" data-action="finance-toggle-amounts" aria-pressed="${amountsHidden}" aria-label="${t(amountsHidden ? 'financeShowAmounts' : 'financeHideAmounts')}">${amountsHidden ? ICONS.eyeOff : ICONS.eye}</button></div>${pref('financeShowCombinedSavings') ? `<small class="finance-total-with-savings">${t('financeTotalWithSavings')} · ${displayMoney(total)}</small>` : ''}</div>
        <button type="button" class="finance-accounts-toggle" data-action="finance-toggle-accounts" aria-label="${t('financeAccounts')}" aria-expanded="${accountsExpanded}" aria-controls="finance-accounts"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg></button></div>
      <div id="finance-accounts" class="finance-accounts-panel" style="height:${accountsExpanded ? 'auto' : '0px'}" aria-hidden="${!accountsExpanded}" ${accountsExpanded ? '' : 'inert'}><div class="finance-account-rows">
      ${accounts.map(a => `<div class="finance-account-child finance-account-row"><button type="button" class="finance-account" data-action="finance-top-up" data-id="${escapeAttr(a.client_id)}"><span>${escapeHtml(a.name)}</span><small>${t('financeKind'+a.kind)}</small><b dir="auto">${displayMoney(a.balance_toman)}</b></button><button type="button" class="finance-account-more" data-action="finance-account-menu" data-id="${escapeAttr(a.client_id)}" aria-label="${t('financeAccountActions')}">${ICONS.moreVertical}</button></div>`).join('')}
      <div class="finance-account-child finance-account-add-row"><button type="button" class="finance-account-add" data-action="finance-open-account" aria-label="${t('financeAddAccount')}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg></button></div>
      </div></div></div>
      ${renderFinanceCapsules(plans.active)}
      <div class="planning-actions finance-entry-actions"><button type="button" class="btn btn-primary planning-add-task" data-action="finance-new-entry" aria-label="${t('financeAddEntry')}" aria-expanded="${entryMenuOpen}" aria-controls="finance-entry-options"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 15 6-6 6 6"/></svg></button><div class="finance-entry-options ${entryMenuOpen?'show':''}" id="finance-entry-options" aria-hidden="${!entryMenuOpen}" ${entryMenuOpen?'':'inert'}>${['debt','receivable','income','expense','installment'].map((kind,i)=>`<button type="button" style="--menu-delay:${i*25}ms" class="btn btn-outline" data-entry-kind="${kind}" data-action="finance-entry-kind" data-kind="${kind}">${t('financeEntry'+kind)}</button>`).join('')}</div></div>
      ${renderInstallments(plans)}
      ${renderDeskLedger()}
      ${data.pending.length ? `<p class="finance-hint">${t('financePending')}: ${dig(data.pending.length)}</p>` : ''}
      ${error ? `<p class="finance-error" role="alert">${financeErrorMessage()}</p>` : ''}
    </section>`;
  }
  /* Dashboard reads only an already-open wallet belonging to this account.
     Do not call ensureOwner/render/unlock/sync here: rendering widgets is read-only. */
  function dashboardAccounts(){
    if(!data || !owner || owner!==currentOwner() || state.guest) return [];
    return data.accounts.filter(a=>!a.archived).map(a=>({id:a.client_id,name:a.name}));
  }
  function dashboardSnapshot(settings){
    settings=settings||{};
    if(!data || !owner || owner!==currentOwner() || state.guest) return {status:'restricted'};
    const masked=amountsHidden || !!settings.hidden || !!settings.masked;
    if(masked)return {status:'ready',masked:true,currency:'TOMAN',rows:[]};
    const accounts=data.accounts.filter(a=>!a.archived && !(typeof isItemPendingDeletion==='function' && isItemPendingDeletion('finance-account',a.client_id)));
    const selected=settings.accountId?accounts.find(a=>a.client_id===settings.accountId):null;
    if(settings.accountId&&!selected)return {status:'empty',currency:'TOMAN',rows:[]};
    if(settings.debts){
      const summary=outstandingBalance();
      return {status:summary.total?'ready':'empty',masked:false,currency:'TOMAN',rows:[],...summary};
    }
    const included=selected?[selected]:accounts.filter(a=>a.kind!=='savings');
    if(!included.length)return {status:'empty',currency:'TOMAN',rows:[]};
    if(included.some(a=>a.balance_toman===null||a.balance_toman===undefined||!Number.isFinite(Number(a.balance_toman))))return {status:'error'};
    return {status:'ready',masked:false,currency:'TOMAN',value:included.reduce((sum,a)=>sum+Number(a.balance_toman),0),combinedValue:accounts.reduce((sum,a)=>sum+Number(a.balance_toman||0),0),accounts:(selected?[selected]:accounts).map(a=>({id:a.client_id,name:a.name,kind:a.kind,balance:Number(a.balance_toman||0)})),
      rows:selected?[{id:selected.client_id,kind:'account',title:selected.name,meta:t('financeKind'+selected.kind)}]:[]};
  }
  function searchEntries(){
    if(!data || !owner || owner!==currentOwner()) return [];
    const safe=value=>amountsHidden?String(value||'').replace(/[0-9۰-۹٠-٩][0-9۰-۹٠-٩,٬.]*/g,'****'):String(value||'');
    const rows=data.accounts.filter(a=>!a.archived && !(typeof isItemPendingDeletion==='function' && isItemPendingDeletion('finance-account',a.client_id))).map(a=>({kind:'account',id:a.client_id,owner,title:safe(a.name),meta:t('financeKind'+a.kind)+' · '+displayMoney(a.balance_toman)}));
    (data.transactions||[]).forEach(row=>{
      if(isItemPendingDeletion('finance-transaction',row.request_id||String(row.id))) return;
      const when=new Date(row.occurred_at),date=Number.isFinite(when.getTime())?dateKey(when):null;
      const account=accountName(row.entries?.[0]||row);
      rows.push({kind:'transaction',id:row.request_id||String(row.id),owner,transactionKind:row.kind,installmentPayment:/^(?:installment[-:]|inst-)/.test(row.source_id||'')||/^\[Installment payment\]/.test(row.note||''),title:safe((row.note||t('financeType'+row.kind)).replace(/^\[Installment payment\]\s*/,'')),meta:(/^(?:installment[-:]|inst-)/.test(row.source_id||'')||/^\[Installment payment\]/.test(row.note||'')?t('financeInstallmentPayment')+' · ':'')+safe(account)+' · '+displayMoney(row.amount_toman),date});
    });
    ledgerDebts().forEach(row=>rows.push({kind:'debt',debtKind:row.kind,id:row.client_id,owner,title:safe(row.subject||row.person),meta:safe(row.person)+' · '+displayMoney(row.remaining_toman),date:row.due_date||null}));
    installmentGroups().active.forEach(({plan:p})=>rows.push({kind:'installment',id:p.client_id,owner,title:safe(p.name),meta:t('financeInstallments')+' · '+displayMoney(p.total_toman),date:p.first_due_date}));
    return rows;
  }
  function canCorrectTransaction(row){
    return !!row?.request_id && ['income','expense'].includes(row.kind) && !row.source_id &&
      !/^\[Installment payment\]/.test(row.note||'') && row.entries?.length===1;
  }
  async function correctTransaction(row, body){
    if(!data || owner!==currentOwner() || busy || !canCorrectTransaction(row)) return false;
    const wallet=data;
    busy=true;
    try{
      if(syncing) await syncing;
      if(data!==wallet || owner!==currentOwner() || !data.transactions.includes(row)) throw Error('request_conflict');
      if(Cloud.isConfigured()){
        if(data.pending.length) throw Error('financeSyncError');
        await Cloud.financeCorrectTransaction(body);
        if(data===wallet && owner===currentOwner()) await sync();
      }else{
        const entry=row.entries[0], account=entry.account_client_id?accountByClient(entry.account_client_id):accountById(entry.account_id);
        if(!account) throw Error('account_not_found');
        const signed=body.remove ? 0 : (row.kind==='expense'?-body.amount_toman:body.amount_toman);
        const delta=signed-entry.amount_toman, balance=Number(account.balance_toman)+delta;
        const total=data.accounts.reduce((sum, item)=>sum+Number(item.balance_toman||0),0)+delta;
        if(delta<0 && balance<0) throw Error('financeInsufficientFunds');
        if(!Number.isSafeInteger(balance)||!Number.isSafeInteger(total)||Math.abs(balance)>MAX_AMOUNT||Math.abs(total)>MAX_AMOUNT) throw Error('balance_limit');
        const previousBalance=account.balance_toman, previous=data.transactions;
        account.balance_toman=balance;
        data.transactions=body.remove ? previous.filter(item=>item!==row) : previous.map(item=>item===row?
          {...row,amount_toman:body.amount_toman,note:body.note,entries:[{...entry,amount_toman:signed}]}:item);
        try{await save();}
        catch(e){account.balance_toman=previousBalance;wallet.transactions=previous;throw e;}
      }
      error='';render();return true;
    }catch(e){if(data===wallet)error=e.code||e.message||'financeSaveError';return false;}
    finally{busy=false;}
  }
  function transactionEditForm(row){
    const value=dig(String(row.amount_toman));
    return `<form class="finance-form" data-finance-edit-form>
      <label class="finance-field">${t('financeAmount')}<input class="finance-money-input" name="amount" inputmode="numeric" value="${escapeAttr(value)}" required></label>
      <label class="finance-field">${t('financeNote')}<input name="note" value="${escapeAttr(row.note||'')}" maxlength="2000"></label>
      <button type="submit" class="btn btn-primary">${t('saveChanges')}</button>
    </form>`;
  }
  function openSearchResult(result){
    if(!data || owner!==currentOwner() || result.owner!==owner) return;
    if(result.kind==='account'){const account=accountByClient(result.id);if(account && !account.archived) openEntryDialog('income',account.client_id);return;}
    const entry=searchEntries().find(row=>row.kind===result.kind && row.id===result.id);
    if(!entry) return;
    state.financeEntryOpen=true;
    const overlay=groupOverlay('finance-entry-overlay',closeEntryDialog);
    const row=result.kind==='transaction'?data.transactions.find(item=>(item.request_id||String(item.id))===result.id):null;
    const editable=canCorrectTransaction(row);
    overlay.innerHTML=`<div class="group-dialog finance-account-dialog" role="dialog" aria-modal="true" aria-labelledby="finance-search-title" dir="${lang()==='fa'?'rtl':'ltr'}">
      <div class="popup-topbar"><span class="popup-topbar-title" id="finance-search-title">${escapeHtml(entry.title)}</span><button type="button" class="popup-close" aria-label="${t('closeBtn')}">${ICONS.close}</button></div>
      <div class="finance-search-detail"><p dir="auto">${escapeHtml(entry.meta)}</p>${entry.date?`<p>${escapeHtml(formatDateLabel(entry.date))}</p>`:''}
      ${row && !amountsHidden && data.transactionPhotos?.[row.request_id]?.length ? `<div class="photo-add-row finance-receipts">${data.transactionPhotos[row.request_id].map(photo=>`<img alt="${escapeAttr(t('financeReceiptPhotos'))}" src="${escapeAttr(photo)}">`).join('')}</div>` : ''}
      ${editable?`<div class="finance-detail-actions">
        <button type="button" class="btn btn-primary" data-finance-edit>${t('editBtn')}</button>
        <button type="button" class="btn btn-outline" data-finance-delete>${t('deleteBtn')}</button></div>`
        :row&&['income','expense'].includes(row.kind)?`<p class="finance-hint">${t('financeTransactionLinked')}</p>`:''}
      <p class="finance-error" role="alert" hidden></p></div></div>`;
    const close=overlay.querySelector('.popup-close'), alert=overlay.querySelector('[role=alert]');
    close.onclick=closeEntryDialog;
    let correctionId=Cloud.uuid();
    const update=async(button, fields)=>{
      if(button.disabled || busy) return;
      button.disabled=true;
      const body={request_id:row.request_id,correction_id:correctionId,
        expected_amount_toman:row.amount_toman,expected_note:row.note||'',...fields};
      if(await correctTransaction(row,body)){
        if(!overlay.isConnected || !state.financeEntryOpen || overlay.querySelector('.popup-close')!==close) return;
        if(body.remove) closeEntryDialog();
        else openSearchResult(result);
      }else if(alert.isConnected){
        alert.textContent=error==='request_conflict'?t('financeTransactionChanged'):financeErrorMessage();
        alert.hidden=false;button.disabled=false;
      }
    };
    overlay.querySelector('[data-finance-edit]')?.addEventListener('click',event=>{
      correctionId=Cloud.uuid();
      event.currentTarget.closest('.finance-detail-actions').outerHTML=transactionEditForm(row);
      const form=overlay.querySelector('[data-finance-edit-form]');
      form.elements.amount.focus();
      form.addEventListener('input',()=>{correctionId=Cloud.uuid();});
      form.onsubmit=event=>{
        event.preventDefault();
        const value=amount(form.elements.amount.value);
        if(!value){alert.textContent=t('invalid_amount');alert.hidden=false;return;}
        update(form.querySelector('[type=submit]'),{amount_toman:value,note:form.elements.note.value.trim(),remove:false});
      };
    });
    overlay.querySelector('[data-finance-delete]')?.addEventListener('click',() => {
      const currentWallet = data;
      const body = {request_id:row.request_id,correction_id:Cloud.uuid(),expected_amount_toman:row.amount_toman,
        expected_note:row.note||'',remove:true};
      closeEntryDialog();
      queueUndoDeletion('finance-transaction',entry.id,entry.title,async () => {
        if(data !== currentWallet || !await correctTransaction(row,body)){
          showToast(financeErrorMessage());
          render();
        }
      });
    });
    overlay.onkeydown=e=>{
      if(e.key==='Escape'){e.stopPropagation();closeEntryDialog();}
      if(e.key==='Tab'){
        const controls=overlay.querySelectorAll('button:not(:disabled),input');
        const first=controls[0],last=controls[controls.length-1];
        if(e.shiftKey && document.activeElement===first){e.preventDefault();last.focus();}
        else if(!e.shiftKey && document.activeElement===last){e.preventDefault();first.focus();}
      }
    };
    requestAnimationFrame(()=>{overlay.classList.add('show');close.focus({preventScroll:true});});syncBackSteps();
  }
  window.addEventListener('online', () => { if (data) sync(); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden && data) sync(); });
  window.toojibeeFinanceSmsChanged = function () { if (data) render(); };
  return { renderDesk: renderDesk, openFriendDebt: id=>openEntryDialog('choose',null,String(id)), unlock: unlock, lock: lock, createAccount: createAccount, createCategory: createCategory, createBudget: createBudget,
    searchEntries,openSearchResult,dashboardSnapshot,dashboardAccounts,friendSnapshot,
    createInstallmentPlan:body=>changeInstallment('installment',body),
    toggleAccounts, toggleAmounts, selectAccount, openAccountDialog, closeAccountDialog, newEntry, chooseEntry, closeEntryDialog, closeEntryMenu,
    updateAccount, requestAccountDeletion, accountMenu, topUp:clientId=>openEntryDialog('income',clientId), formatMoneyInput,
    post: post, sync: sync, loadMoreTransactions, amount: amount, smsSetEnabled: smsSetEnabled,
    createDebt, settleDebt, debtReminderSlots, installmentReminderSlots, recurrenceAction,
    recurrenceReminderSlots: day => data && owner === currentOwner() ? FinanceRecurrences.reminderSlots(day, data) : [],
    smsDismiss: smsDismiss, smsConfirm: smsConfirm,
    createSavingsGoal, moveSavings, discardSavingsMovement };
})();
