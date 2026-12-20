const MENU_PARENT = {
  'google-calendar':'settings', 'google-calendar-event':'google-calendar',
  'profile': null, 'profile-edit': 'profile', 'ai-connect': 'settings', 'share': 'settings', 'about': 'settings', 'contact': 'settings', 'notices': 'settings', 'articles': 'settings', 'tutorials': 'settings', 'date-tools': 'settings', 'settings': 'profile', 'friends': null, 'friend-add': 'friends', 'friend-thread': 'friends', 'store': null, 'admin': null,
  'settings-general': 'settings', 'settings-calendar': 'admin', 'settings-backup': 'settings', 'settings-avandmenu': 'settings',
  // Monthly-cycle settings live with the desks in Management (its gear), not in Settings.
  'settings-period': 'admin',
  'settings-planning': 'admin', 'settings-occasions': 'admin',
  'settings-habits':'admin', 'settings-finance':'admin', 'settings-groups':'admin'
};

function initials(name){
  return (name||'').trim().split(/\s+/).map(w=>w[0]).slice(0,2).join('').toUpperCase() || '?';
}

function subHeader(title){
  return `<div class="popup-subview-header" style="margin:4px 2px 20px 2px;">
    <button type="button" class="popup-back" data-action="menu-back" aria-label="${escapeAttr(t('tourBack'))}">${ICONS.arrowBack}</button>
    <div class="popup-subview-title" style="font-size:18px;">${title}</div>
  </div>`;
}

function renderMenu(){
  const sub = state.menuSubView;
  if(sub === 'google-calendar') return GoogleCalendar.page();
  if(sub === 'google-calendar-event') return GoogleCalendar.detail();
  if(sub !== 'friends' || !state.menuPanelOpen) friendSelection.clear();
  if(sub !== 'profile-edit' || !state.menuPanelOpen) profileDraft = null; // left the edit page: unsaved edits are gone
  if((sub !== 'contact' || !state.menuPanelOpen) && !contactLoading) contactList = null; // fetched fresh each time the page opens
  if(sub === 'profile') return renderProfilePage();
  if(sub === 'profile-edit') return renderProfileEditPage();
  if(sub !== 'friend-thread' || !state.menuPanelOpen) friendThread = null;
  if(sub === 'friend-add') return renderAddFriendPage();
  if(sub === 'friend-thread' && friendThread) return renderFriendThread();
  if(sub === 'friends') return renderFriendsPage();
  if(sub === 'ai-connect') return renderAiConnectPage();
  if(sub === 'store') return renderStorePage();
  if(sub === 'admin') return renderAdminPanel();
  if(sub === 'share') return renderSharePage();
  if(sub === 'about') return renderAboutPage();
  if(sub === 'contact') return renderContactPage();
  if(sub === 'notices') return renderNoticesPage();
  if(sub === 'articles') return renderArticlesPage();
  if(sub === 'tutorials') return renderToursPage();
  if(sub === 'date-tools') return renderDateToolsPage(); // js/core/date-tools.js
  if(sub === 'settings') return renderSettingsList();
  if(sub === 'settings-general') return renderGeneralSettings();
  if(sub === 'settings-calendar') return renderCalendarSettings();
  if(sub === 'settings-backup') return renderBackupPage(); // js/core/backup.js
  if(sub === 'settings-avandmenu') return renderToojibeeMenuSettings();
  if(sub === 'settings-period') return `<div class="period-themed">${renderPeriodSettings()}</div>`;
  if(sub === 'settings-planning') return renderPlanningSettings();
  if(sub === 'settings-habits') return subHeader(t('habitsDesktop') + ' · ' + t('settings')) + renderDeskSettings('habits');
  if(sub === 'settings-finance') return subHeader(t('financeDesktop') + ' · ' + t('settings')) + renderDeskSettings('finance');
  if(sub === 'settings-groups') return subHeader(t('groupsDesktop') + ' · ' + t('settings')) + renderDeskSettings('groups');
  if(sub === 'settings-occasions') return renderOccasionsSettings();
  /* No button opens the menu panel with no data-sub anymore (the
     hamburger entry point is gone — Profile/Store/Management each have
     their own bottom-bar button), so this is just a safe fallback. */
  return renderProfilePage();
}

function renderProfilePage(inDesk=false){
  const p = state.profile;
  // Today only: tasks done, habits done out of today's, tasks still left.
  const dk = dateKey(today);
  const todays = itemsForDate(today);
  const completedTasks = todays.tasks.filter(x => taskStatusOn(x, dk) === 'done').length;
  const remainingTasks = todays.tasks.length - completedTasks;
  const habitsDone = todays.habits.filter(h => h.completedDates.includes(dk)).length;
  const displayName = p.username || p.name || '';
  const isLight = document.documentElement.getAttribute('data-theme') === 'light';
  return `
    <div class="popup-subview-header profile-heading">
      <button type="button" class="popup-back" data-action="menu-back" aria-label="${escapeAttr(t('tourBack'))}">${ICONS.arrowBack}</button>
      <div class="popup-subview-title" style="font-size:18px;">${t('profile')}</div>

    </div>
    <div class="profile-header-new">
      <div class="profile-avatar-sm" ${p.photo?`style="background-image:url('${p.photo}')"`:''}>${p.photo?'':initials(p.name)}</div>
      <div class="profile-header-text">
        <div class="profile-username-row">
          ${displayName
            ? `<span class="profile-username">${escapeHtml(displayName)}</span>`
            : `<span class="profile-username profile-no-name" data-action="menu-nav" data-sub="profile-edit">${t('profileNoName')}</span>`}
        </div>
        <div class="profile-id-row">
          <bdi class="profile-id-text" dir="ltr">${escapeHtml(p.userId)}</bdi>
          <button type="button" class="icon-btn-sm" data-action="copy-user-id" aria-label="${t('copyBtn')}">${ICONS.copyIcon}</button>
        </div>
      </div>
      <div class="profile-action-column">
      <button type="button" class="theme-toggle-btn profile-action-circle" data-action="toggle-app-theme" aria-label="${t('toggleTheme')}" aria-pressed="${isLight?'false':'true'}">
        <svg class="icon-sun" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>
        <svg class="icon-moon" viewBox="0 0 24 24" fill="currentColor"><path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z"/></svg>
      </button>
      <button type="button" class="profile-action-circle" data-action="menu-nav" data-sub="settings" aria-label="${t('settings')}">${ICONS.gearIcon}</button>
      <button type="button" class="profile-action-circle" data-action="menu-nav" data-sub="profile-edit" aria-label="${t('editProfile')}">${ICONS.pencilIcon}</button></div>
    </div>

    ${renderProfileDashboard()}
  `;
}

/* ---- Connect to AI: the person's own MCP link (backend: /me/mcp) ----
   An AI app that speaks MCP reads and changes their tasks, habits and
   events through it. Needs an account (the link is the account's). */
function aiConnectAvailable(){ return !!Cloud.mcpLink && !REAL_LOGIN_DISABLED && !state.guest && Cloud.hasSession(); }

async function refreshMcpLink(){
  if(!aiConnectAvailable()) return;
  try{ state.mcpLink = await Cloud.mcpLink(); }
  catch(e){ state.mcpLink = state.mcpLink || { error: true }; }
  if(state.menuSubView === 'ai-connect') render();
}

function mcpCommand(url){ return `claude mcp add --transport http toojibee "${url}"`; }
/* Claude Desktop: its own connectors go through Anthropic's servers, which
   don't reach the host; mcp-remote runs on the person's computer instead. */
function mcpDesktopConfig(url){ return JSON.stringify({ mcpServers: { toojibee: { command: 'npx', args: ['-y', 'mcp-remote', url] } } }, null, 2); }

function renderAiConnectPage(){
  const s = state.mcpLink;
  // PHP sends 'YYYY-MM-DD HH:MM:SS' (UTC), Django an ISO time with its zone.
  const when = v => { const d = v ? new Date(v.includes('T') ? v : v.replace(' ', 'T') + 'Z') : null; return d && !isNaN(d) ? shortDate(d) : ''; };
  let body;
  if(!s) body = `<div class="empty-hint">…</div>`;
  else if(s.error) body = `<div class="empty-hint">${t('saveFailed')}</div>`;
  else if(!s.connected) body = `
    <div class="invite-card">
      <div class="lbl">${t('aiLinkTitle')}</div>
      <div class="sub">${t('aiLinkWarn')}</div>
      <div class="invite-actions"><button type="button" class="btn btn-primary btn-small" data-action="ai-link-make">${ICONS.linkIcon}<span>${t('aiMake')}</span></button></div>
    </div>`;
  else body = `
    <div class="invite-card">
      <div class="lbl">${t('aiLinkTitle')}</div>
      <div class="sub">${t('aiLinkWarn')}</div>
      <div class="invite-link-box" dir="ltr">${escapeHtml(s.url)}</div>
      <div class="invite-actions">
        <button type="button" class="btn btn-primary btn-small" data-action="ai-link-copy">${ICONS.copyIcon}<span>${t('copyLink')}</span></button>
        <button type="button" class="btn btn-outline btn-small" data-action="ai-link-new">${t('newLink')}</button>
        <button type="button" class="btn btn-outline btn-small" style="color:var(--danger); border-color:var(--danger);" data-action="ai-link-remove">${t('aiRemove')}</button>
      </div>
      <div class="sub">${s.last_used_at ? t('aiLastUsed').replace('{d}', when(s.last_used_at)) : t('aiNeverUsed')}</div>
    </div>
    <div class="invite-card">
      <div class="lbl">${t('aiCmdTitle')}</div>
      <div class="invite-link-box" dir="ltr">${escapeHtml(mcpCommand(s.url))}</div>
      <div class="invite-actions"><button type="button" class="btn btn-outline btn-small" data-action="ai-cmd-copy">${ICONS.copyIcon}<span>${t('aiCmdCopy')}</span></button></div>
    </div>
    <div class="invite-card">
      <div class="lbl">${t('aiDesktopTitle')}</div>
      <div class="sub">${t('aiDesktopHow')}</div>
      <pre class="invite-link-box" dir="ltr" style="white-space:pre; overflow-x:auto; margin:0;">${escapeHtml(mcpDesktopConfig(s.url))}</pre>
      <div class="invite-actions"><button type="button" class="btn btn-outline btn-small" data-action="ai-desktop-copy">${ICONS.copyIcon}<span>${t('aiCmdCopy')}</span></button></div>
    </div>
    <div class="invite-card">
      <div class="lbl">${t('aiOtherTitle')}</div>
      <div class="sub">${t('aiOther')}</div>
    </div>`;
  return `
    ${subHeader(t('aiConnect'))}
    <div class="empty-hint" style="margin-bottom:12px;">${t('aiIntro')}</div>
    ${body}
    <div class="tj-menu-note">${t('aiNoPeriod')}</div>`;
}

/* Birth date as numbers only, in the main calendar: ۱۳۷۴/۰۷/۲۵. */
function dobLabel(p){
  const d = p.dob ? new Date(p.dob + 'T00:00:00') : null;
  if(!d || isNaN(d)) return t('dateOfBirth');
  const sys = primarySystem();
  const c = sys === 'jalali' ? toJalali(d.getFullYear(), d.getMonth() + 1, d.getDate())
    : sys === 'hijri' ? toHijri(d.getFullYear(), d.getMonth() + 1, d.getDate()) : null;
  const [y, m, day] = c ? [c.jy || c.hy, c.jm || c.hm, c.jd || c.hd] : [d.getFullYear(), d.getMonth() + 1, d.getDate()];
  const pad = n => String(n).padStart(2, '0');
  return `<span dir="ltr">${dig(`${y}/${pad(m)}/${pad(day)}`)}</span>`;
}

/* ---- editing the profile: nothing changes until "Save changes" ----
   The page edits a draft copy; Save checks it (username free, set-once
   fields confirmed) and only then writes it to the account. Leaving with
   unsaved changes asks first (leaveProfileEditOk, used by every way out). */
const PROFILE_DRAFT_FIELDS = ['firstName', 'lastName', 'username', 'phone', 'photo', 'dob', 'gender'];
let profileDraft = null;
let profileEmailChange = { email:'', sentTo:'', code:'', busy:false, error:'', notice:'' };
let usernameCheck = { name: '', state: '' }; // state: '', 'checking', 'free', 'taken', 'invalid'

function ensureProfileDraft(){
  if(!profileDraft){
    profileDraft = {};
    PROFILE_DRAFT_FIELDS.forEach(k => { profileDraft[k] = state.profile[k] ?? ''; });
    usernameCheck = { name: profileDraft.username, state: '' };
    profileEmailChange = { email:state.profile.email || '', sentTo:'', code:'', busy:false, error:'', notice:'' };
  }
  return profileDraft;
}
function profileEmailForm(p){
  const d = profileEmailChange;
  const available = Cloud.isConfigured() && !state.guest && Cloud.hasSession() && !!Cloud.requestEmailChange;
  const target = d.email.trim().toLowerCase();
  const pending = d.sentTo && d.sentTo === target;
  return `<div class="field"><label for="profile-email">${t('email')}</label>
    <input type="email" id="profile-email" dir="ltr" autocomplete="email" maxlength="254" value="${escapeAttr(d.email)}" ${d.busy ? 'disabled' : ''}>
    <div class="profile-hint">${t(available ? 'emailChangeHint' : 'emailChangeOffline')}</div>
    <button type="button" class="btn btn-outline" id="profile-email-send" ${!available || d.busy || target === (p.email || '').toLowerCase() ? 'disabled' : ''}>${t('emailSendCode')}</button>
    ${pending ? `<label for="profile-email-code">${t('emailChangeCode')}</label><input id="profile-email-code" type="text" inputmode="numeric" autocomplete="one-time-code" maxlength="6" dir="ltr" value="${escapeAttr(d.code)}" ${d.busy ? 'disabled' : ''}>
      <button type="button" class="btn btn-primary" id="profile-email-confirm" ${d.busy ? 'disabled' : ''}>${t('emailConfirmChange')}</button>` : ''}
    ${d.error ? `<p role="alert">${escapeHtml(d.error)}</p>` : ''}
    ${d.notice ? `<p role="status">${escapeHtml(t(d.notice))}</p>` : ''}</div>`;
}
async function sendProfileEmailCode(){
  const draft = profileEmailChange, owner = state.profile.userId;
  if(draft.busy || !Cloud.requestEmailChange) return;
  const email = (document.getElementById('profile-email')?.value || draft.email).trim().toLowerCase();
  draft.email = email; draft.error = ''; draft.notice = '';
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)){ draft.error = t('emailInvalid'); render(); return; }
  draft.busy = true; render();
  try{
    await Cloud.requestEmailChange(email);
    if(state.profile.userId !== owner || profileEmailChange !== draft) return;
    draft.sentTo = email; draft.code = ''; draft.notice = 'emailChangeSent';
  }catch(err){ if(state.profile.userId === owner && profileEmailChange === draft) draft.error = authErrorMessage(err); }
  finally{ draft.busy = false; if(state.profile.userId === owner && profileEmailChange === draft) render(); }
}
async function confirmProfileEmailCode(){
  const draft = profileEmailChange, owner = state.profile.userId;
  if(draft.busy || !draft.sentTo || !Cloud.confirmEmailChange) return;
  if(draft.email.trim().toLowerCase() !== draft.sentTo){ draft.error = t('emailChangeHint'); render(); return; }
  draft.code = document.getElementById('profile-email-code')?.value || draft.code;
  draft.busy = true; draft.error = ''; render();
  try{
    const row = await Cloud.confirmEmailChange(draft.sentTo, draft.code);
    if(state.profile.userId !== owner) return;
    state.profile.email = row.email;
    if(profileEmailChange === draft) profileEmailChange = {email:row.email,sentTo:'',code:'',busy:false,error:'',notice:'emailChangeSaved'};
    if(typeof scheduleLocalSave === 'function') scheduleLocalSave();
  }catch(err){ if(state.profile.userId === owner && profileEmailChange === draft) draft.error = authErrorMessage(err); }
  finally{ draft.busy = false; if(state.profile.userId === owner) render(); }
}
function profileDirty(){
  return !!profileDraft && PROFILE_DRAFT_FIELDS.some(k => (profileDraft[k] ?? '') !== (state.profile[k] ?? ''));
}
/* True when it's fine to leave the edit page (nothing unsaved, or the
   person confirmed); the draft is dropped then. */
function leaveProfileEditOk(){
  if(state.menuSubView !== 'profile-edit' || !profileDirty()){ profileDraft = null; return true; }
  if(!confirm(t('leaveUnsavedConfirm'))) return false;
  profileDraft = null;
  return true;
}

function renderProfileEditPage(){
  const p = Object.assign({}, state.profile, ensureProfileDraft());
  const dirty = profileDirty();
  const u = usernameCheck;
  const uStatus = u.state === 'checking' ? `<div class="username-status">…</div>`
    : u.state === 'free' ? `<div class="username-status ok">${t('usernameFree')}</div>`
    : u.state === 'taken' ? `<div class="username-status bad">${t('errUsernameTaken')}</div>`
    : u.state === 'invalid' ? `<div class="username-status bad">${t('usernameInvalid')}</div>` : '';
  return `
    ${subHeader(t('editProfile'))}
    <div class="profile-edit-form">
    <div class="profile-avatar-big" ${p.photo?`style="background-image:url('${p.photo}')"`:''}>${p.photo?'':initials(p.name)}</div>
    <div class="profile-photo-actions">
      <label class="link-btn">${t('changePhoto')}<input type="file" accept="image/*" id="profile-photo-input" class="hidden"></label>
      ${p.photo ? `<span class="link-btn" data-action="remove-profile-photo">${t('removePhoto')}</span>` : ''}
    </div>
    <div class="section-title" style="margin-top:18px;">${t('personalInfo')}</div>
    <div class="profile-field-row">
      <div class="field"><input type="text" id="profile-first-name" value="${escapeAttr(p.firstName)}" placeholder="${t('firstName')}"></div>
      <div class="field"><input type="text" id="profile-last-name" value="${escapeAttr(p.lastName)}" placeholder="${t('lastName')}"></div>
    </div>
    <div class="field"><input type="text" id="profile-username" dir="ltr" autocapitalize="off" spellcheck="false" value="${escapeAttr(p.username)}" placeholder="${t('username')}">
      <div id="username-status-slot">${uStatus}</div>
      <div class="profile-hint">${t('usernameHint')}</div></div>
    ${/* Gender stays fixed once saved; birth date remains editable. */''}
    <div class="field">
      <button type="button" class="dob-field-btn" id="profile-dob-btn" aria-label="${t('dateOfBirth')}">${dobLabel(p)}</button>
    </div>
    <div class="field">
      ${state.profile.gender === 'female' || state.profile.gender === 'male' ? `<div class="locked-field"><span>${t('gender')}</span><b>${t(state.profile.gender)}</b></div>` : `
      <select class="settings-select" id="profile-gender-select" style="width:100%;">
        <option value="" ${p.gender ? '' : 'selected'} disabled>${t('gender')}</option>
        <option value="female" ${p.gender === 'female' ? 'selected' : ''}>${t('female')}</option>
        <option value="male" ${p.gender === 'male' ? 'selected' : ''}>${t('male')}</option>
      </select><div class="profile-hint">${t('setOnceHint')}</div>`}
    </div>

    <div class="section-title">${t('contactInfo')}</div>
    ${profileEmailForm(p)}
    <div class="field"><input type="tel" id="profile-phone" value="${escapeAttr(p.phone)}" placeholder="${t('phoneNumber')}"></div>
    <div class="profile-save-bar">
      <button type="button" class="btn btn-primary" id="profile-save" style="width:100%;" ${dirty && u.state !== 'taken' && u.state !== 'invalid' && u.state !== 'checking' ? '' : 'disabled'}>${t('saveChanges')}</button>
    </div>
    ${Cloud.isConfigured() && !state.guest && Cloud.changePassword ? `
      <div class="section-title">${t('accountSecurity')}</div>
      <div class="field"><input type="password" id="pw-current" autocomplete="current-password" placeholder="${t('currentPassword')}"></div>
      <div class="field"><input type="password" id="pw-new" autocomplete="new-password" placeholder="${t('newPassword')}"><div class="profile-hint">${t('passwordHint')}</div></div>
      <button type="button" class="btn btn-outline" id="pw-change" style="width:100%;">${t('changePasswordBtn')}</button>
      <button type="button" class="btn delete-account-btn" id="account-delete" style="width:100%; margin-top:18px;">${t('deleteAccountBtn')}</button>` : ''}
    </div>
  `;
}

function friendRowActions(c){
  const status = c.status || 'none';
  if(status==='none') return `<button class="btn btn-primary btn-small" data-action="connect-request" data-id="${c.id}">${t('connect')}</button>`;
  if(status==='pending-outgoing') return `
    <button class="btn btn-outline btn-small" disabled>${t('pending')}</button>
    <button class="btn btn-outline btn-small" data-action="connect-remove" data-id="${c.id}">${t('cancelRequest')}</button>`;
  if(status==='pending-incoming') return `
    <button class="btn btn-primary btn-small" data-action="connect-accept" data-id="${c.id}">${t('accept')}</button>
    <button class="btn btn-outline btn-small" data-action="connect-decline" data-id="${c.id}">${t('decline')}</button>`;
  if(status==='accepted') return `
    <button class="btn btn-outline btn-small" data-action="connect-remove" data-id="${c.id}">${t('remove')}</button>
    <button class="btn btn-outline btn-small" style="color:var(--danger); border-color:var(--danger);" data-action="connect-block" data-id="${c.id}">${t('block')}</button>`;
  if(status==='blocked') return `<button class="btn btn-outline btn-small" data-action="connect-unblock" data-id="${c.id}">${t('unblock')}</button>`;
  if(status==='blocked-by-them') return '';
  return '';
}

function friendRow(c){
  // Search results don't carry a status (the backend doesn't expose
  // blocked-by-someone-else), so fall back to the real connection list
  // if this id is already known there (e.g. searching up someone you
  // already have a pending/accepted connection with).
  const known = state.connections.find(x => x.id === c.id);
  const merged = known || c;
  if(merged.status === 'accepted'){
    const username = String(merged.username || merged.name || '').replace(/^@+/, '');
    return `<button type="button" class="settings-row friend-person" data-friend-peer="${escapeAttr(String(merged.id))}" aria-pressed="${friendSelectionState().has(String(merged.id))}">
      <span class="menu-avatar" aria-hidden="true">${escapeHtml(initials(username))}</span>
      <span class="friend-person-info"><b dir="auto">${escapeHtml(username)}</b><small dir="ltr">${escapeHtml(merged.userId || '')}</small></span><span class="friend-selection-check" aria-hidden="true">${ICONS.check}</span></button>`;
  }
  const username = String(merged.username || merged.name || '').replace(/^@+/, '');
  return `<div class="settings-row friend-person friend-person-action-row">
      <span class="menu-avatar" aria-hidden="true">${escapeHtml(initials(username))}</span>
      <span class="friend-person-info"><b dir="auto">${escapeHtml(username)}</b><small dir="ltr">${escapeHtml(merged.userId || c.userId || '')}</small></span>
      <div class="friend-row-actions">${friendRowActions(merged)}</div>
    </div>`;
}

async function refreshConnections(){
  if(REAL_LOGIN_DISABLED || !Cloud.hasSession()) return; // nothing to load without a session (was a 401)
  try{ state.connections = await Cloud.listConnections(); }
  catch(e){ /* keep whatever was already loaded */ }
  if(!state.inviteToken && Cloud.inviteToken){
    try{ state.inviteToken = await Cloud.inviteToken(); }catch(e){ /* the card shows … */ }
  }
  render();
}

/* This app's own address + the invite code, e.g. https://toojibee.ir/demo/#invite=… */
function inviteUrl(token){ return new URL('./', location.href).href + '#invite=' + encodeURIComponent(token); }

function runConnectionAction(btn, fn){
  btn.disabled = true;
  fn().then(refreshConnections).catch(err => {
    showToast(err && err.code === 'too_many_pending' ? t('errTooManyPending') : err && err.status === 404 ? t('errUserGone') : authErrorMessage(err));
    refreshConnections();
  });
}

let friendSearchTimer = null;
let friendSearchVersion = 0;
let friendInviteBusy = false;
function friendInviteToken(raw){
  try{
    const url = new URL(String(raw).trim());
    if(url.origin !== location.origin && url.origin !== 'https://toojibee.ir') return '';
    const token = new URLSearchParams(url.hash.slice(1)).get('invite') || '';
    return /^[A-Za-z0-9]{6,32}$/.test(token) ? token : '';
  }catch(error){ return ''; }
}

/* What people type for a friend: "@name", "TJ-ABCD1234", Persian digits,
   spaces or a pasted "toojibee.ir · TJ-…". Codes use 0-9 and A-Z without
   I, L, O, U (look-alikes): O is read as 0, I and L as 1. */
function normalizeFriendQuery(raw){
  let q = String(raw || '').trim()
    .replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d))
    .replace(/[‌‏‎]/g, '');
  const code = /(?:^|[^a-z0-9])tj[\s\-–_]*([0-9a-z]{8})(?![0-9a-z])/i.exec(q) || /^([0-9a-z]{8})$/i.exec(q.replace(/[\s\-]/g, ''));
  if(code) return 'TJ-' + code[1].toUpperCase().replace(/O/g, '0').replace(/[IL]/g, '1');
  return q.replace(/\s+/g, '');
}

function refreshFriendList(){
  const area = document.getElementById('friend-list-area');
  if(area) area.innerHTML = friendListHtml(); else render();
}

function scheduleFriendSearch(){
  clearTimeout(friendSearchTimer);
  const version = ++friendSearchVersion;
  if(friendInviteToken(state.friendSearch)){
    state.friendSearchResults = []; state.friendSearchBusy = false; refreshFriendList(); return;
  }
  const q = normalizeFriendQuery(state.friendSearch);
  if(!q){ state.friendSearchResults = []; state.friendSearchBusy = false; refreshFriendList(); return; }
  state.friendSearchBusy = true;
  state.friendSearchResults = [];
  friendSearchTimer = setTimeout(() => finishFriendSearch(q, version), RequestPolicy.SEARCH_DELAY);
}

async function finishFriendSearch(query, version){
  const searchOwner=String(state.profile.userId||'');
  let rows = [];
  try{
    rows = REAL_LOGIN_DISABLED
      ? state.connections.filter(c => [c.username || c.name, c.userId].some(value => normalizeFriendQuery(String(value || '')).replace(/^@+/, '').toLowerCase().includes(query.replace(/^@+/, '').toLowerCase())))
      : await Cloud.searchUser(query);
  }catch(error){ rows = []; }
  if(version !== friendSearchVersion || String(state.profile.userId||'')!==searchOwner) return;
  state.friendSearchResults = rows;
  state.friendSearchBusy = false;
  if(state.menuSubView === 'friend-add' && friendAddTab === 'people') refreshFriendList();
}

function removedLocalFriendIds(){
  try{
    const ids = JSON.parse(localStorage.getItem('toojibee-removed-local-friends') || '[]');
    return Array.isArray(ids) ? ids : [];
  }catch(error){ return []; }
}

let friendTab = 'people';
let friendAddTab = 'people';
let friendGroupDraft = { name:'', selected:new Set(), busy:false, error:'' };
let friendThread = null;
let friendSelection = new Set(), friendSelectionOwner = null, friendSelectionSuppress = null;
function friendSelectionState(){
  const current=String(state.profile.userId||'');
  if(friendSelectionOwner!==current){friendSelectionOwner=current;friendSelection.clear();friendSelectionSuppress=null;friendGroupDraft={name:'',selected:new Set(),busy:false,error:''};}
  const valid = new Set(friendTab === 'groups' ? state.groups.map(g => g.id) : state.connections.filter(c => c.status === 'accepted').map(c => String(c.id)));
  for(const id of friendSelection)if(!valid.has(id))friendSelection.delete(id);
  return friendSelection;
}
function syncFriendsSelectionUI(){
  const selected=friendSelectionState(),view=document.querySelector('.friends-view');if(!view)return;
  view.classList.toggle('is-selecting',selected.size>0);if(!selected.size)friendSelectionSuppress=null;
  view.querySelectorAll('[data-friend-peer], .group-person').forEach(row => row.setAttribute('aria-pressed',String(selected.has(friendSelectionId(row)))));
  const count=view.querySelector('.friends-selection-count');if(count)count.textContent=t('friendsSelectedCount').replace('{n}',dig(selected.size));
  const nav=view.querySelector('.friends-nav');if(nav){nav.inert=selected.size>0;nav.setAttribute('aria-hidden',String(selected.size>0));}
  const remove = view.querySelector('[data-friends-remove]');
  if(remove) {
    const group = friendTab === 'groups' ? groupById([...selected][0]) : null;
    remove.textContent = t(group ? group.owner ? 'groupDelete' : 'groupLeave' : 'remove');
  }
  if(typeof queueBackSync==='function')queueBackSync();
  const fab=view.querySelector('.friends-fab');if(fab)fab.setAttribute('aria-label',t(selected.size||friendTab==='groups'?'friendCreateGroup':'connect'));
}
function friendSelectionId(row){ return row.dataset.friendPeer || row.dataset.id; }
function toggleFriendSelection(id){
  const selected=friendSelectionState();
  if(friendTab === 'groups' ? !groupById(id) : !state.connections.some(c => String(c.id) === id && c.status === 'accepted')) return;
  if(selected.has(id))selected.delete(id);else selected.add(id);
  syncFriendsSelectionUI();haptic(10);
}
function wireFriendSelection(panel){
  if(panel._friendSelectionWired)return;panel._friendSelectionWired=true;
  let hold=null, swipe=null, suppressSwipeClick=false;
  panel.addEventListener('click', e => {
    if(!suppressSwipeClick || !e.detail) return;
    suppressSwipeClick = false;
    e.preventDefault();
    e.stopImmediatePropagation();
  }, true);
  const selector = '.friends-list [data-friend-peer], .groups-list .group-person';
  const cancel=()=>{if(hold){clearTimeout(hold.timer);if(hold.activated)friendSelectionSuppress={id:hold.id,until:Date.now()+600};}hold=null;};
  panel.addEventListener('pointerdown',e=>{
    cancel();
    suppressSwipeClick = false;
    if(state.menuSubView !== 'friends' || e.button !== 0 || !e.target.closest('.friends-window')) return;
    swipe = {pointer:e.pointerId,x:e.clientX,y:e.clientY};
    const row = e.target.closest(selector);
    if(!row) return;
    friendSelectionSuppress=null;
    const pending={id:friendSelectionId(row),pointer:e.pointerId,x:e.clientX,y:e.clientY,owner:String(state.profile.userId||''),activated:false};hold=pending;
    pending.timer=setTimeout(()=>{
      if(hold!==pending||!row.isConnected||!state.menuPanelOpen||state.menuSubView!=='friends'||pending.owner!==String(state.profile.userId||'')){cancel();return;}
      pending.activated=true;toggleFriendSelection(pending.id);friendSelectionSuppress={id:pending.id,until:Infinity};
    },450);
  });
  panel.addEventListener('pointermove',e=>{if(hold&&hold.pointer===e.pointerId&&!hold.activated&&Math.hypot(e.clientX-hold.x,e.clientY-hold.y)>10){friendSelectionSuppress={id:hold.id,until:Date.now()+600};cancel();}});
  panel.addEventListener('pointerup',e => {
    const gesture = swipe;
    swipe = null;
    const held = hold?.activated;
    cancel();
    if(!gesture || gesture.pointer !== e.pointerId || held || state.menuSubView !== 'friends') return;
    const dx = e.clientX - gesture.x, dy = e.clientY - gesture.y;
    if(Math.abs(dx) < 45 || Math.abs(dx) < Math.abs(dy)*1.3) return;
    suppressSwipeClick = true;
    const next = dx < 0 ? 'groups' : 'people';
    if(next !== friendTab) panel.querySelector(`[data-friend-tab="${next}"]`)?.click();
  });
  panel.addEventListener('pointercancel',() => { swipe = null; cancel(); });
  panel.addEventListener('scroll',()=>{if(hold&&!hold.activated)cancel();},true);
  window.addEventListener('blur',cancel);
  panel.addEventListener('contextmenu',e=>{const row=e.target.closest(selector);if(!row||state.menuSubView!=='friends')return;e.preventDefault();const already=friendSelectionSuppress?.id===friendSelectionId(row)&&Date.now()<friendSelectionSuppress.until;if(already){if(!hold?.activated)cancel();return;}cancel();toggleFriendSelection(friendSelectionId(row));friendSelectionSuppress={id:friendSelectionId(row),until:Date.now()+600};});
  panel.addEventListener('keydown',e=>{if(e.key==='Escape'&&state.menuSubView==='friends'&&friendSelectionState().size){e.preventDefault();e.stopPropagation();friendSelection.clear();syncFriendsSelectionUI();}});
}

const FRIEND_KIND_LABEL = { message:'friendMessage', task:'task', habit:'habit', event:'event', debt:'friendDebt' };

function renderFriendsPage(){
  const groups=friendTab==='groups';
  const tabs=['people','groups'].map(key=>`<button type="button" data-friend-tab="${key}" aria-pressed="${friendTab===key}">${t(key==='people'?'friendPeople':'friendGroups')}</button>`).join('');
  return `${subHeader(t('connections'))}<div class="friends-view ${friendSelectionState().size?'is-selecting':''}" data-groups="${groups}"><div class="friends-selection-toolbar"><span class="friends-selection-count" role="status">${t('friendsSelectedCount').replace('{n}',dig(friendSelectionState().size))}</span><button type="button" class="friends-selection-remove link-btn" data-friends-remove>${t('remove')}</button><button type="button" class="friends-selection-clear" aria-label="${t('cancelSelection')}">${ICONS.close}</button></div><div class="friends-nav" ${friendSelection.size?'inert aria-hidden="true"':''}>${tabs}</div><div class="friends-window"><div class="friends-track"><section ${groups?'inert':''}><div class="friends-list">${friendListHtml(false)}</div></section><section ${groups?'':'inert'}>${renderGroupsPane()}</section></div></div>
    <button type="button" class="friends-fab" data-friends-compose aria-label="${t(friendSelection.size||groups?'friendCreateGroup':'connect')}"><span class="friends-fab-people">${ICONS.peopleIcon}</span><span class="friends-fab-label">${t('friendCreateGroup')}</span><span class="friends-fab-plus" aria-hidden="true">${ICONS.plus||GROUP_PLUS}</span></button></div>`;
}

function friendHistory(peer,kinds){
  const rows = window.FriendActivity.list().filter(row => String(row.friendId) === String(peer.id)&&(!kinds||kinds.includes(row.kind)))
    .sort((a,b) => String(a.createdAt).localeCompare(String(b.createdAt)));
  if(!rows.length) return '';
  return rows.map(row => {
    const done = row.kind === 'habit' ? (row.completedDates || []).includes(dateKey(today)) : row.done;
    const canTick = row.kind === 'task' || row.kind === 'habit';
    return `<article class="friend-bubble ${row.outgoing ? 'outgoing' : ''}">
      <small>${escapeHtml(row.outgoing ? t('friendYou') : peer.name)} · ${t(FRIEND_KIND_LABEL[row.kind])}</small>
      <div dir="auto">${escapeHtml(row.title)}</div>
      ${row.date ? `<small>${escapeHtml(dig(row.date))}</small>` : ''}
      ${row.kind === 'debt' ? `<b>${dig(row.amount)} ${t('financeToman')}</b>` : ''}
      ${row.kind === 'debt' ? `<small>${t(row.debtDirection==='sender'?(row.outgoing?'friendDebtYouOwe':'friendDebtPeerOwes'):(row.outgoing?'friendDebtPeerOwes':'friendDebtYouOwe'))}</small><small role="status">${t(row.debtStatus==='accepted'?'friendDebtAccepted':row.debtStatus==='rejected'?'friendDebtRejected':'friendDebtPending')}</small>${!row.outgoing&&(!row.debtStatus||row.debtStatus==='pending')?`<div class="friend-debt-decisions"><button type="button" class="btn btn-primary btn-small" data-debt-decision="accept" data-activity-id="${escapeAttr(String(row.id))}">${t('friendDebtAccept')}</button><button type="button" class="btn btn-outline btn-small" data-debt-decision="reject" data-activity-id="${escapeAttr(String(row.id))}">${t('friendDebtReject')}</button></div>`:''}`:''}
      ${canTick ? `<button type="button" class="btn btn-outline btn-small" aria-pressed="${!!done}" ${row.kind === 'habit' ? `data-habit-day="${dateKey(today)}"` : ''} data-friend-tick="${escapeAttr(String(row.id))}">${t(done ? 'qsDone' : 'qsUndone')}</button>` : ''}
    </article>`;
  }).join('');
}

function friendFinanceCapsules(peer){
  const snapshot=FinanceDesk.friendSnapshot(peer),masked=snapshot.masked||snapshot.status==='restricted';
  const net=Number(snapshot.net||0),label=masked?'friendBalance':net>0?'friendNetCreditor':net<0?'friendNetDebtor':'friendNetSettled';
  const money=value=>masked?'••••':dig(Number(value||0).toLocaleString('en-US'))+' '+t('financeToman');
  return `<div class="friend-finance-capsules"><details class="finance-debt-capsule friend-net-balance"><summary><span class="finance-debt-label">${t(label)}</span><strong dir="auto">${escapeHtml(money(Math.abs(net)))}</strong>${ICONS.chevronDown.replace('<svg ','<svg class="finance-debt-chevron" ')}</summary><div class="finance-debt-people">${!masked?(snapshot.rows||[]).map(row=>`<div class="friend-balance-row"><span>${escapeHtml(row.subject||t('friendDebt'))}<small>${t(row.kind==='receivable'?'friendNetCreditor':'friendNetDebtor')}</small></span><b dir="auto">${escapeHtml(money(row.remaining))}</b></div>`).join(''):''}</div></details></div>`;
}

function renderFriendThread(){
  const draft = friendThread;
  const peer = state.connections.find(c => String(c.id) === draft.friendId && c.status === 'accepted');
  if(!peer) return subHeader(t('connections'));
  const actions = ['message','task','habit','event','debt'];
  const buttons = actions.map(kind => `<button type="button" class="btn btn-primary" data-compose-kind="${kind}" aria-pressed="${draft.kind===kind}">${t(FRIEND_KIND_LABEL[kind])}</button>`).join('');
  const username = String(peer.username || peer.name || '').replace(/^@+/, '');
  return `<div class="friend-thread-header">
    ${subHeader(escapeHtml(username))}
    <button type="button" class="friend-thread-more" id="friend-thread-more" aria-label="${t('friendManage')}" aria-haspopup="true" aria-expanded="false">
      <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/></svg>
    </button>
  </div>
    <div class="friend-history" aria-live="polite">${friendFinanceCapsules(peer)}<section class="friend-shared-card"><h3>${t('friendSharedWork')}</h3><div class="friend-shared-items">${FriendActivity.list().filter(row=>String(row.friendId)===String(peer.id)&&['task','habit','event'].includes(row.kind)).map(row=>FriendActivity.row({...row,activityId:row.id},dateKey(state.homeDate||today))).join('')}</div></section>${friendHistory(peer,['message','debt'])}</div>
    <div class="friend-dock"><div class="friend-tabs">${buttons}</div>
    ${draft.kind ? `<form class="friend-form" id="friend-compose">
      <label>${t(draft.kind === 'message' ? 'friendMessage' : 'friendTitle')}<textarea required name="title" maxlength="${draft.kind === 'message' ? 280 : 160}" dir="auto">${escapeHtml(draft.title)}</textarea></label>
      ${draft.kind === 'debt' ? `<label>${t('financeAmount')} (${t('financeToman')})<input class="finance-money-input" inputmode="numeric" name="amount" required value="${escapeAttr(draft.amount)}"></label><label>${t('friendDebtDebtor')}<select name="debtDirection"><option value="recipient" ${draft.debtDirection!=='sender'?'selected':''}>${escapeHtml(peer.name)}</option><option value="sender" ${draft.debtDirection==='sender'?'selected':''}>${t('friendYou')}</option></select></label><p class="finance-hint">${t('friendDebtNeedsApproval')}</p>` : ''}
      <button type="submit" class="btn btn-primary" ${draft.busy ? 'disabled' : ''}>${t('friendSend')}</button>
    </form>` : ''}</div>`;
}

function wireFriendsUI(){
  const panel = document.getElementById('page-menu');
  wireFriendSelection(panel);
  panel.querySelectorAll('[data-friend-add-tab]').forEach(button => button.onclick = () => {
    if(friendGroupDraft.busy) return;
    friendAddTab = button.dataset.friendAddTab;
    render();
  });
  const groupForm = panel.querySelector('#friend-group-create');
  if(groupForm){
    const draft = friendGroupDraft;
    groupForm.querySelector('#friend-group-type').onchange = e => { draft.groupType = e.target.value; draft.clientId = null; };
    groupForm.querySelector('#friend-group-name').oninput = e => { draft.name = e.target.value; draft.clientId = null; };
    groupForm.querySelectorAll('[data-group-friend]').forEach(input => input.onchange = () => {
      draft.clientId = null;
      if(input.checked) draft.selected.add(input.dataset.groupFriend);
      else draft.selected.delete(input.dataset.groupFriend);
      groupForm.querySelector('[type="submit"]').disabled = !draft.selected.size;
    });
    groupForm.onsubmit = async e => {
      e.preventDefault();
      if(draft.busy) return;
      const creatingOwner=String(state.profile.userId||'');
      const members = state.connections.filter(c => c.status === 'accepted' && draft.selected.has(String(c.id)));
      if(!members.length) return;
      const name = (draft.name.trim() || members.map(c => String(c.username || c.name).replace(/^@+/, '')).join('، ')).slice(0,60);
      const color = groupColorChoices()[0] || ITEM_COLOR_CHOICES[0];
      draft.busy = true; draft.error = ''; render();
      try{
        if(REAL_LOGIN_DISABLED){
          const previous = state.groups;
          state.groups = [...previous, {id:'local-group-' + uid(),name,color,owner:true,admin:true,supergroup:draft.groupType==='supergroup',token:'',members:[{id:state.profile.userId,name:state.profile.name || t('friendYou'),me:true,admin:true},...members.map(c => ({id:String(c.id),name:c.username || c.name,me:false,admin:false}))]}];
          if(!saveLocalData()){ state.groups = previous; throw new Error(t('saveFailed')); }
        }else{
          const response=await Cloud.createGroup({clientId:draft.clientId||(draft.clientId=uid()),name,color,members:members.map(c => String(c.id)),admins:[],group_type:draft.groupType||'ordinary'});
          if(String(state.profile.userId||'')!==creatingOwner)return;
          if(!response?.groups)throw new Error(t('saveFailed'));
          applyGroupsPayload(response);
        }
        if(friendGroupDraft === draft && state.menuSubView === 'friend-add'){
          friendTab = 'groups'; state.menuSubView = 'friends';
          friendGroupDraft = {name:'',selected:new Set(),busy:false,error:''};
        }
        showToast(t('groupCreated'));
      }catch(error){ if(String(state.profile.userId||'')===creatingOwner)draft.error = error.status!==undefined||error.code==='request_timeout'?authErrorMessage(error):t('saveFailed'); }
      finally{ draft.busy = false; render(); }
    };
  }
  const more = panel.querySelector('#friend-thread-more');
  if(more) more.onclick = () => {
    if(tjMenuOwner === more){ closeTjMenu(); return; }
    const peer = state.connections.find(c => String(c.id) === friendThread.friendId && c.status === 'accepted');
    if(!peer) return;
    const menu = tjMenu(more, `
      <button type="button" class="tj-option" data-friend-menu="copy">${t('friendCopyId')}</button>
      <button type="button" class="tj-option tj-danger" data-friend-menu="remove">${t('remove')}</button>
      <button type="button" class="tj-option tj-danger" data-friend-menu="block">${t('block')}</button>
    `, 'friend-thread-menu');
    menu.addEventListener('click', e => {
      const option = e.target.closest('[data-friend-menu]');
      if(!option) return;
      closeTjMenu();
      if(option.dataset.friendMenu === 'copy'){
        copyText(peer.userId || String(peer.id));
        showToast(t('friendIdCopied'));
        return;
      }
      runConnectionAction(option, () => {
        const request = option.dataset.friendMenu === 'block' ? Cloud.blockUser(peer.id) : Cloud.removeConnection(peer.id);
        return request.then(() => {
          if(state.menuSubView === 'friend-thread' && friendThread.friendId === String(peer.id)) state.menuSubView = 'friends';
        });
      });
    });
  };
  panel.querySelectorAll('[data-friend-tab]').forEach(btn => btn.onclick = () => { friendTab = btn.dataset.friendTab; friendSelection.clear();syncFriendsSelectionUI(); const view = btn.closest('.friends-view'); view.dataset.groups = String(friendTab === 'groups'); view.querySelectorAll('[data-friend-tab]').forEach(tab => tab.setAttribute('aria-pressed', String(tab === btn))); view.querySelectorAll('.friends-track > section').forEach((pane,i) => pane.toggleAttribute('inert', i !== Number(friendTab === 'groups'))); });
  syncFriendsSelectionUI();
  panel.onclick = async e => {
    const remove = e.target.closest('[data-friends-remove]');
    if(remove){
      const ids = [...friendSelectionState()];
      if(!ids.length) return;
      if(friendTab === 'groups'){
        const groups = ids.map(groupById).filter(Boolean);
        if(!await appConfirm(groups.map(g => g.name).join('، '), t('remove'), true)) return;
        for(const group of groups) await removeGroupFromFriends(group).catch(() => {});
      } else {
        const people = state.connections.filter(c => ids.includes(String(c.id)));
        if(!await appConfirm(people.map(c => c.name).join('، '), t('remove'), true)) return;
        try{
          if(REAL_LOGIN_DISABLED){
            const previous = state.connections;
            state.connections = previous.filter(c => !ids.includes(String(c.id)));
            try{
              localStorage.setItem('toojibee-removed-local-friends', JSON.stringify([...removedLocalFriendIds(), ...ids]));
            }catch(error){ state.connections = previous; throw error; }
          } else {
            for(const id of ids) await Cloud.removeConnection(id);
          }
        } catch(error){ showToast(t('saveFailed')); }
        await refreshConnections();
      }
      friendSelection.clear();
      render();
      return;
    }
    const group = e.target.closest('.groups-list .group-person');
    if(group && state.menuSubView === 'friends'){
      if(friendSelectionSuppress?.id === group.dataset.id && Date.now() < friendSelectionSuppress.until){
        e.stopPropagation();
        return;
      }
      if(friendSelectionState().size){
        e.stopPropagation();
        toggleFriendSelection(group.dataset.id);
      }
      return;
    }
    if(e.target.closest('.friends-selection-clear')){friendSelection.clear();syncFriendsSelectionUI();return;}
    if(e.target.closest('[data-friends-compose]')){
      const selected = new Set(friendTab === 'people' ? friendSelectionState() : []);
      friendAddTab=selected.size||friendTab==='groups'?'groups':'people';
      friendGroupDraft={name:'',selected,busy:false,error:'',origin:selected.size?'selection':friendTab};
      friendSelection.clear();state.menuSubView='friend-add';render();return;
    }
    const btn = e.target.closest('[data-friend-peer]');
    if(!btn) return;
    if(state.menuSubView==='friends'){
      if(friendSelectionSuppress?.id===btn.dataset.friendPeer&&Date.now()<friendSelectionSuppress.until){e.preventDefault();return;}
      if(friendSelectionState().size){toggleFriendSelection(btn.dataset.friendPeer);return;}
    }
    friendThread = {friendId:btn.dataset.friendPeer, kind:null, title:'', date:dateKey(state.homeDate || today), amount:'', debtDirection:'recipient', busy:false};
    state.menuSubView = 'friend-thread';
    FriendActivity.refresh();
    render();
  };
  panel.querySelectorAll('[data-friend-tick]').forEach(btn => btn.onclick = async () => {
    btn.disabled = true;
    try{ await window.FriendActivity.update(btn.dataset.friendTick, {done:btn.getAttribute('aria-pressed') !== 'true', ...(btn.dataset.habitDay ? {date:btn.dataset.habitDay} : {})}); }
    catch(error){ showToast(t('saveFailed')); }
    finally{ btn.disabled = false; }
  });
  panel.querySelectorAll('[data-debt-decision]').forEach(btn=>btn.onclick=async()=>{
    const buttons=btn.closest('.friend-debt-decisions').querySelectorAll('button');buttons.forEach(b=>b.disabled=true);
    try { await window.FriendActivity.update(btn.dataset.activityId,{decision:btn.dataset.debtDecision}); }
    catch(error){showToast(t('saveFailed'));await window.FriendActivity.refresh();}
    finally {buttons.forEach(b=>b.disabled=false);}
  });
  panel.querySelectorAll('[data-compose-kind]').forEach(btn => btn.onclick = () => {
    if(friendThread.busy) return;
    if(['task','habit','event'].includes(btn.dataset.composeKind)){
      openPopup(btn.dataset.composeKind,btn,null,{friend:{id:friendThread.friendId,clientId:uid()}});
      return;
    }
    friendThread.kind = friendThread.kind === btn.dataset.composeKind ? null : btn.dataset.composeKind;
    friendThread.title = ''; friendThread.amount = ''; friendThread.clientId = uid(); render();
  });
  const form = panel.querySelector('#friend-compose');
  if(!form) return;
  const draft = friendThread;
  form.oninput = e => { if(['title','amount','date','debtDirection'].includes(e.target.name)) { draft.clientId = uid(); draft[e.target.name] = e.target.value; } };
  if(form.elements.kind) form.elements.kind.onchange = e => { draft.clientId = uid(); draft.kind = e.target.value; render(); };
  form.onsubmit = async e => {
    e.preventDefault();
    if(draft.busy || !draft.title.trim()) return;
    draft.busy = true;
    form.querySelector('[type=submit]').disabled = true;
    try{
      await window.FriendActivity.create({clientId:draft.clientId, friendId:draft.friendId, kind:draft.kind, title:draft.title.trim(),
        date:['task','habit','event'].includes(draft.kind) ? draft.date : '', amount:draft.kind === 'debt' ? FinanceDesk.amount(draft.amount) : null, ...(draft.kind === 'debt' ? {debtDirection:draft.debtDirection || 'recipient'} : {})});
      draft.kind = null; draft.title = ''; draft.amount = '';
    }catch(error){ showToast(t('saveFailed')); }
    finally{ draft.busy = false; if(friendThread === draft) render(); }
  };

}

document.addEventListener('friend-activities-changed', () => {
  if(state.menuPanelOpen && state.menuSubView === 'friend-thread') render();
});
document.addEventListener('group-splits-changed', () => {
  if(document.activeElement?.closest('input,textarea,select'))return;
  if(state.menuPanelOpen && state.menuSubView === 'friend-thread') render();
  else if(state.menuPanelOpen && state.menuSubView === 'profile' && typeof MainDashboard!=='undefined') MainDashboard.refresh();
});

function renderAddFriendPage(){
  const tabs = `<div class="friends-nav friend-add-tabs">${['people','groups'].map(key => `<button type="button" data-friend-add-tab="${key}" aria-pressed="${friendAddTab === key}">${t(key === 'people' ? 'friendPeople' : 'friendGroups')}</button>`).join('')}</div>`;
  if(friendAddTab === 'groups'){
    const friends = state.connections.filter(c => c.status === 'accepted');
    const draft = friendGroupDraft;
    return `${subHeader(t('friendCreateGroup'))}${tabs}<form id="friend-group-create" class="friend-group-create">
      <label class="field-label" for="friend-group-name">${t('groupName')}</label>
      <input class="dt-num" id="friend-group-name" value="${escapeAttr(draft.name)}" maxlength="60" autocomplete="off">
      <label class="field-label" for="friend-group-type">${t('groupType')}</label>
      <select class="settings-select" id="friend-group-type"><option value="ordinary">${t('ordinaryGroup')}</option><option value="supergroup" ${draft.groupType==='supergroup'?'selected':''}>${t('supergroup')}</option></select>
      <div class="friend-group-people">${friends.map(peer => {
        const name = String(peer.username || peer.name || '').replace(/^@+/, '');
        return `<label class="friend-group-person"><span class="menu-avatar" aria-hidden="true">${escapeHtml(initials(name))}</span><span class="friend-person-info"><b dir="auto">${escapeHtml(name)}</b><small dir="ltr">${escapeHtml(peer.userId || '')}</small></span><input type="checkbox" data-group-friend="${escapeAttr(String(peer.id))}" aria-label="${escapeAttr(name)}" ${draft.selected.has(String(peer.id)) ? 'checked' : ''} ${draft.busy ? 'disabled' : ''}></label>`;
      }).join('')}</div>
      ${draft.error ? `<p class="finance-error" role="alert">${escapeHtml(draft.error)}</p>` : ''}
      <div class="friend-group-submit"><button type="submit" class="btn btn-primary" ${!draft.selected.size || draft.busy ? 'disabled' : ''}>${t('groupNew')}</button></div>
    </form>`;
  }
  return `
    ${subHeader(t('connect'))}
    ${tabs}
    <div class="friend-search-row"><div class="search-capsule">
      <input type="text" id="friend-search" value="${escapeAttr(state.friendSearch)}" placeholder="${t('friendsSearchPlaceholder')}" aria-label="${t('friendsSearchPlaceholder')}" dir="auto" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" enterkeyhint="search">
      <button type="button" class="search-capsule-btn" id="friend-search-btn" aria-label="${t('searchResults')}">${ICONS.searchIcon}</button>
    </div><button type="button" class="friend-invite-copy" data-action="copy-invite-link" aria-label="${t('copyLink')}" title="${t('copyLink')}">${ICONS.linkIcon}</button></div>
    <div id="friend-list-area">${friendListHtml()}</div>
  `;
}

/* Everything under the search field. Typing only refreshes this part:
   rebuilding the field itself on every key broke phone keyboards mid-word
   (Persian/Gboard composition), dropping or jumping characters. */
function friendListHtml(search = true){
  const q = search && state.friendSearch.trim();
  if(search && !q) return '';
  if(q && (friendInviteToken(q) || (!state.friendSearchBusy && !state.friendSearchResults.length))) return '';
  const incoming = state.connections.filter(c=>c.status==='pending-incoming');
  const accepted = state.connections.filter(c=>c.status==='accepted');
  const outgoing = state.connections.filter(c=>c.status==='pending-outgoing');
  const blocked = state.connections.filter(c=>c.status==='blocked');
  const nothingYet = !incoming.length && !accepted.length && !outgoing.length;
  return `
    ${q ? `
      <div class="section-title">${t('searchResults')}</div>
      ${state.friendSearchBusy ? loadingSkeleton(3)
        : state.friendSearchResults.length ? state.friendSearchResults.map(friendRow).join('') : ''}
    ` : `
      ${incoming.length ? `<div class="section-title">${t('incomingRequests')} <span class="count">${dig(incoming.length)}</span></div>${incoming.map(friendRow).join('')}` : ''}
      ${accepted.length ? `${search ? `<div class="section-title">${t('myConnections')} <span class="count">${dig(accepted.length)}</span></div>` : ''}${accepted.map(friendRow).join('')}` : ''}
      ${outgoing.length ? `<div class="section-title">${t('sentRequests')} <span class="count">${dig(outgoing.length)}</span></div>${outgoing.map(friendRow).join('')}` : ''}
      ${nothingYet && search ? `<div class="empty-hint" style="margin-top:16px;">${t('noConnectionsYet')}</div>` : ''}
      ${blocked.length ? `<div class="section-title">${t('blockedUsers')} <span class="count">${dig(blocked.length)}</span></div>${blocked.map(friendRow).join('')}` : ''}
    `}
  `;
}

const STORE_FEATURE_META = {
  theme: { icon: 'storeIcon', name: 'featThemesName', desc: 'featThemesDesc' },
  advcal: { icon: 'calendarIcon', name: 'featAdvCalName', desc: 'featAdvCalDesc' },
  prodtools: { icon: 'repeatIcon', name: 'featProdToolsName', desc: 'featProdToolsDesc' },
  analytics: { icon: 'bellIcon', name: 'featAnalyticsName', desc: 'featAnalyticsDesc' },
  ai: { icon: 'infoIcon', name: 'featAIName', desc: 'featAIDesc' }
};

function storeFeatureCard(f){
  const meta = STORE_FEATURE_META[f.id];
  let badgeClass, badgeLabel, actionHtml;
  if(f.kind === 'toggle'){
    badgeClass = f.on ? 'store-badge-enabled' : 'store-badge-available';
    badgeLabel = f.on ? t('statusEnabled') : t('statusAvailable');
    actionHtml = `<div class="switch ${f.on?'on':''}" data-action="toggle-store-feature" data-id="${f.id}"><div class="knob"></div></div>`;
  } else if(f.kind === 'locked'){
    badgeClass = 'store-badge-locked';
    badgeLabel = t('statusLocked');
    actionHtml = `<span class="store-card-hint">${t('comingSoon')}</span>`;
  } else {
    badgeClass = 'store-badge-premium';
    badgeLabel = t('statusPremium');
    actionHtml = `<button class="btn btn-primary btn-small" data-action="store-upgrade">${t('upgrade')}</button>`;
  }
  return `
    <div class="store-card">
      <div class="store-card-top">
        <div class="store-card-icon">${ICONS[meta.icon]}</div>
        <span class="store-badge ${badgeClass}">${badgeLabel}</span>
      </div>
      <div class="store-card-name">${t(meta.name)}</div>
      <div class="store-card-desc">${t(meta.desc)}</div>
      <div class="store-card-action">${actionHtml}</div>
    </div>`;
}

function renderStorePage(){
  return `
    ${subHeader(t('store'))}
    ${state.store.length
      ? `<div class="store-grid">${state.store.map(storeFeatureCard).join('')}</div>`
      : `<div class="empty-hint">${t('storeEmpty')}</div>`}
  `;
}

function renderAdminPanel(){
  return `
    ${subHeader(t('adminPanel'))}
    <div class="sub" style="margin:-6px 2px 10px 2px;">${t('enabledDesktopsSub')}</div>
    <div class="desktop-manage-grid">
    <div class="desktop-manage-card">
      <button type="button" class="desktop-manage-gear" data-action="open-desktop-settings" data-sub="settings-calendar" aria-label="${t('calendarSettings')}">${ICONS.gearIcon}</button>
      <div class="desktop-manage-title">${t('calendar')}</div>
    </div>
    <div class="desktop-manage-card">
      <button type="button" class="desktop-manage-gear" data-action="open-desktop-settings" data-sub="settings-occasions" aria-label="${t('occasionsSettings')}">${ICONS.gearIcon}</button>
      <div class="desktop-manage-title">${t('occasionsDesktop')}</div>
      <div class="desktop-manage-desc">${t('occasionsDesktopSub')}</div>
      <div class="switch ${pref('occasionsEnabled')?'on':''}" data-action="toggle-occasions-enabled"><div class="knob"></div></div>
    </div>
    <div class="desktop-manage-card">
      <button type="button" class="desktop-manage-gear" data-action="open-desktop-settings" data-sub="settings-planning" aria-label="${t('planningSettings')}">${ICONS.gearIcon}</button>
      <div class="desktop-manage-title">${t('planning')}</div>
      <div class="desktop-manage-desc">${t('planningDesktopSub')}</div>
<div class="switch ${pref('planningDeskEnabled')?'on':''}" data-action="toggle-desk-enabled" data-key="planningDeskEnabled"><div class="knob"></div></div>
    </div>
    <div class="desktop-manage-card">
      <button type="button" class="desktop-manage-gear" data-action="open-desktop-settings" data-sub="settings-habits" aria-label="${escapeAttr(t('habitsDesktop') + ' · ' + t('settings'))}">${ICONS.gearIcon}</button>
      <div class="desktop-manage-title">${t('habitsDesktop')}</div>
      <div class="desktop-manage-desc">${t('habitsDesktopSub')}</div>
<div class="switch ${pref('habitsDeskEnabled')?'on':''}" data-action="toggle-desk-enabled" data-key="habitsDeskEnabled"><div class="knob"></div></div>
    </div>
    <div class="desktop-manage-card">
      <button type="button" class="desktop-manage-gear" data-action="open-desktop-settings" data-sub="settings-finance" aria-label="${escapeAttr(t('financeDesktop') + ' · ' + t('settings'))}">${ICONS.gearIcon}</button>
      <div class="desktop-manage-title">${t('financeDesktop')}</div>
      <div class="desktop-manage-desc">${t('financeDesktopSub')}</div>
<div class="switch ${pref('financeDeskEnabled')?'on':''}" data-action="toggle-desk-enabled" data-key="financeDeskEnabled"><div class="knob"></div></div>
    </div>
    ${UNIVERSITY_DESK_AVAILABLE ? `<div class="desktop-manage-card">
      <div class="desktop-manage-title">${t('universityDesktop')}</div>
      <div class="desktop-manage-desc">${t('universityDesktopSub')}</div>
<div class="switch ${pref('universityDeskEnabled')?'on':''}" data-action="toggle-desk-enabled" data-key="universityDeskEnabled"><div class="knob"></div></div>
    </div>` : ''}
    ${!state.guest && (REAL_LOGIN_DISABLED || groupsAvailable()) ? `
      <div class="desktop-manage-card">
        <button type="button" class="desktop-manage-gear" data-action="open-desktop-settings" data-sub="settings-groups" aria-label="${escapeAttr(t('groupsDesktop') + ' · ' + t('settings'))}">${ICONS.gearIcon}</button>
        <div class="desktop-manage-title">${t('groupsDesktop')}</div>
        <div class="desktop-manage-desc">${t('groupsDesktopSub')}</div>
        <button type="button" class="switch ${pref('groupsEnabled')?'on':''}" data-action="toggle-desk-enabled" data-key="groupsEnabled" role="switch" aria-label="${escapeAttr(t('groupsDesktop'))}" aria-checked="${pref('groupsEnabled')}"><span class="knob"></span></button>
      </div>
    ` : ''}
    ${(state.profile.gender === 'female' && periodAgeOk()) || periodViews().length ? `
      <div class="desktop-manage-card">
        <button type="button" class="desktop-manage-gear" data-action="open-desktop-settings" data-sub="settings-period" aria-label="${t('settings')}">${ICONS.gearIcon}</button>
        <div class="desktop-manage-title">${t('periodDesktop')}</div>
        <div class="desktop-manage-desc">${t('periodDesktopSub')}</div>
        <div class="switch ${pref('periodDeskEnabled') && periodViews().length?'on':''}" data-action="toggle-period-desk-enabled"><div class="knob"></div></div>
      </div>
    ` : ''}
    </div>
    ${state.store.length
      ? `<div class="store-grid">${state.store.map(storeFeatureCard).join('')}</div>`
      : ''}
  `;
}

function renderSharePage(){
  return `
    ${subHeader(t('shareToojibee'))}
    <div class="share-hero">
      <div class="share-app-icon"><img class="brand-mark-img" src="../assets/icons/logo.svg?v=tj9" alt=""></div>
      <div class="share-app-name">${t('appName')}</div>
      <div class="share-app-desc">${t('shareDesc')}</div>
    </div>
    <div class="share-options">
      <div class="share-option" data-action="share-copy"><div class="share-opt-icon">${ICONS.linkIcon}</div><span>${t('copyLink')}</span></div>
    </div>
    <div class="empty-hint" id="share-feedback" style="margin-top:14px; display:none;"></div>
  `;
}

/* Settings → General, in the Android app (APK 1.3+): what can keep reminders
   from coming on time — exact alarms switched off (Android 12+), battery
   saving, notifications off — each with a button to the phone's own
   screen for it, a hint for phones that close apps hard (Xiaomi, Huawei,
   Samsung…), and a test reminder in a minute. */
function reminderHealthHtml(){
  if(!androidApp || typeof androidApp.reminderHealth !== 'function') return '';
  let h = {};
  try{ h = JSON.parse(androidApp.reminderHealth() || '{}'); }catch(e){}
  const row = (ok, label, fix) => `<div class="health-row ${ok ? 'ok' : 'bad'}">
      <span class="health-mark" aria-hidden="true">${ok ? '✓' : '!'}</span><span class="health-label">${t(label)}</span>
      ${ok ? '' : `<button type="button" class="btn btn-outline btn-small" data-action="reminder-fix" data-val="${fix}">${t('fixIt')}</button>`}
    </div>`;
  return `
    <div class="section-title">${t('reminderHealthTitle')}</div>
    ${row(h.notify !== false, 'healthNotify', 'app')}
    ${row(h.exact !== false, 'healthExact', 'exact')}
    ${row(h.battery === true, 'healthBattery', 'battery')}
    <div class="profile-hint">${t('healthOemHint')}</div>
    <button type="button" class="btn btn-outline btn-small health-test" data-action="reminder-test">${t('testReminder')}</button>`;
}

/* The real version: the Android app's own (its WebView adds
   "ToojibeeAndroid/1.2.0", android/.../AppWeb.kt), else the web app's
   files version (include.js ASSET_VERSION). Never "beta". */
function appVersionLabel(){
  const m = /ToojibeeAndroid\/([\w.]+)/.exec(navigator.userAgent);
  // Latin digits: in "۱.۳.۰" a Persian zero reads as one more dot.
  if(m) return t('aboutVersion').replace('{v}', '⁦' + m[1] + '⁩');
  return t('aboutWebVersion').replace('{v}', typeof ASSET_VERSION === 'string' ? ASSET_VERSION : '');
}

function renderAboutPage(){
  const customText = state.aboutText[lang()];
  return `
    ${subHeader(t('aboutUs'))}
    <div class="about-logo"><img class="brand-mark-img" src="../assets/icons/logo.svg?v=tj9" alt=""></div>
    <div class="about-name">${t('appName')}</div>
    <div class="about-tagline">${t('appTagline')}</div>
    <div class="about-version" dir="auto">${escapeHtml(appVersionLabel())}</div>
    <div class="empty-hint">${escapeHtml(customText || t('aboutDesc'))}</div>
    <div class="about-links">
      <div class="about-link-row">${t('privacyPolicy')}</div>
      <div class="about-link-row">${t('termsOfService')}</div>
    </div>
  `;
}

function settingsUtilityLinks(){return `
    <div class="menu-list">
      ${Cloud.supportsSocial === false || !Cloud.isConfigured() ? '' : `<div class="menu-item-row" data-action="menu-nav" data-sub="friends">
        <div class="menu-item-icon">${ICONS.peopleIcon}</div>
        <div class="menu-item-label">${t('connections')} <span class="count">${dig(state.connections.filter(c=>c.status==='accepted').length)}</span></div>
        ${ICONS.chevronRightSmall}
      </div>`}
      <div class="menu-item-row" data-action="menu-nav" data-sub="share">
        <div class="menu-item-icon">${ICONS.shareIcon}</div><div class="menu-item-label">${t('shareApp')}</div>${ICONS.chevronRightSmall}
      </div>
      <div class="menu-item-row" data-action="menu-nav" data-sub="date-tools">
        <div class="menu-item-icon">${ICONS.calendarIcon}</div><div class="menu-item-label">${t('dateTools')}</div>${ICONS.chevronRightSmall}
      </div>
      <div class="menu-item-row" data-action="menu-nav" data-sub="about">
        <div class="menu-item-icon">${ICONS.infoIcon}</div><div class="menu-item-label">${t('aboutUs')}</div>${ICONS.chevronRightSmall}
      </div>
      ${featureOn('articles') ? `<div class="menu-item-row" data-action="menu-nav" data-sub="articles">
        <div class="menu-item-icon">${ICONS.book}</div><div class="menu-item-label">${t('articles')}</div>${ICONS.chevronRightSmall}
      </div>` : ''}
      <div class="menu-item-row" data-action="menu-nav" data-sub="tutorials">
        <div class="menu-item-icon">${ICONS.infoIcon}</div><div class="menu-item-label">${t('tutorials')}</div>${ICONS.chevronRightSmall}
      </div>
      ${featureOn('notices') ? `<div class="menu-item-row" data-action="menu-nav" data-sub="notices">
        <div class="menu-item-icon">${ICONS.mail}</div><div class="menu-item-label">${t('notices')} ${noticeRowBadge()}</div>${ICONS.chevronRightSmall}
      </div>` : ''}
      <div class="menu-item-row" data-action="menu-nav" data-sub="contact">
        <div class="menu-item-icon">${ICONS.mail}</div><div class="menu-item-label">${t('contactUs')} ${contactRowBadge()}</div>${ICONS.chevronRightSmall}
      </div>
      ${/* The store is all locked/upgrade cards: hidden until it has something real (js/core/features.js). */ featureOn('store') ? `<div class="menu-item-row" data-action="menu-nav" data-sub="store">
        <div class="menu-item-icon"><svg viewBox="0 0 24 24" fill="currentColor"><path d="M4 4h16l1.5 5a2.5 2.5 0 0 1-4 2 2.5 2.5 0 0 1-4 0 2.5 2.5 0 0 1-4 0 2.5 2.5 0 0 1-4 0 2.5 2.5 0 0 1-4-2L4 4zm1 8.9c.7.3 1.4.4 2 .4.9 0 1.7-.2 2.5-.6a5.6 5.6 0 0 0 5 0 5.6 5.6 0 0 0 5 0c.6.4 1.4.6 2.5.6.6 0 1.3-.1 2-.4V20H5v-7.1z"/></svg></div>
        <div class="menu-item-label">${t('store')}</div>${ICONS.chevronRightSmall}
      </div>` : ''}
      ${/* Connect to AI: greyed, last, "coming soon" for now (owner, 2026-10-26; FEATURES.aiConnect). */ featureOn('aiConnect') ? (aiConnectAvailable() ? `<div class="menu-item-row" data-action="menu-nav" data-sub="ai-connect">
        <div class="menu-item-icon">${ICONS.linkIcon}</div><div class="menu-item-label">${t('aiConnect')}</div>${ICONS.chevronRightSmall}
      </div>` : '') : `<div class="menu-item-row disabled" aria-disabled="true">
        <div class="menu-item-icon">${ICONS.linkIcon}</div><div class="menu-item-label">${t('aiConnect')}</div>
        <span class="soon-badge">${t('comingSoon')}</span>
      </div>`}
    </div>
`;}

function renderSettingsList(){
  return `
    ${subHeader(t('settings'))}
    <div class="menu-list">
      ${!REAL_LOGIN_DISABLED?`<button type="button" class="menu-item-row" data-action="menu-nav" data-sub="google-calendar"><div class="menu-item-icon">${ICONS.gearIcon}</div><div class="menu-item-label">${t('googleCalendar')}</div>${ICONS.chevronRightSmall}</button>`:''}
      <div class="menu-item-row" data-action="menu-nav" data-sub="settings-general"><div class="menu-item-icon">${ICONS.gearIcon}</div><div class="menu-item-label">${t('generalSettings')}</div>${ICONS.chevronRightSmall}</div>
      <div class="menu-item-row" data-action="menu-nav" data-sub="settings-backup"><div class="menu-item-icon">${ICONS.shareIcon}</div><div class="menu-item-label">${t('backupTitle')}</div>${ICONS.chevronRightSmall}</div>
    </div>
    ${settingsUtilityLinks()}
    ${REAL_LOGIN_DISABLED || state.guest ? '' : `
      <button type="button" class="btn btn-outline logout-hold-btn" data-action="logout-user">
        <span class="logout-hold-fill"></span>
        <span class="logout-hold-label">${t('logout')}</span>
      </button>`}
  `;
}

function renderGeneralSettings(){
  return `
    ${subHeader(t('generalSettings'))}
    ${personalizationSettingsHtml()}
    <div class="settings-row"><div><label class="lbl" for="dashboard-default-desk">${t('dashDefaultDesk')}</label><div class="sub">${t('dashDefaultHint')}</div></div><select class="settings-select" id="dashboard-default-desk"><option value="profile" ${['profile','dashboard'].includes(state.settings.prefs?.mainDesk||(pref('profileAsDesk')?'profile':'planning'))?'selected':''}>${escapeHtml(t('profile'))}</option>${deskKeys().filter(key=>key!=='profile').map(key=>{const value=({occasionsDesktop:'occasions',habitsDesktop:'habits',financeDesktop:'finance',periodDesktop:'period',groupsDesktop:'groups',universityDesktop:'university'})[key]||key;return `<option value="${value}" ${(state.settings.prefs?.mainDesk||(pref('profileAsDesk')?'profile':'planning'))===value?'selected':''}>${escapeHtml(t(key))}</option>`;}).join('')}</select></div>
    <div class="settings-row">
      <div><div class="lbl">${t('language')}</div><div class="sub">${t('languageSub')}</div></div>
      <div class="toggle-pair" style="width:120px;">
        <button type="button" data-action="set-language" data-val="en" class="${lang()==='en'?'active':''}">English</button>
        <button type="button" data-action="set-language" data-val="fa" class="${lang()==='fa'?'active':''}">فارسی</button>
      </div>
    </div>
    <div class="section-title">${t('appearance')}</div>
    ${themeSelectorHtml()}
    ${prefRow('hapticsEnabled','hapticsEnabled','hapticsEnabledSub')}

    ${(() => {
      // Reminders (js/core/notify.js): the switch, what the browser allows, and overdue tasks.
      const on = !!state.settings.notifications;
      const perm = notifyPermission(); // js/core/notify.js
      const sub = !on ? t('notificationsSub') : perm === 'granted' ? t('notifOnSub') : perm === 'denied' ? t('notifBlockedHint') : perm === 'unsupported' ? t('notifUnsupportedHint') : t('notifAskHint');
      return `<div class="settings-row"><div><div class="lbl">${t('notifications')}</div><div class="sub">${sub}</div></div>
        <div class="switch ${on ? 'on' : ''}" data-action="toggle-notifications" role="switch" aria-checked="${on}"><div class="knob"></div></div></div>
        ${on ? prefRow('notifyOverdue', 'prefNotifyOverdue', 'prefNotifyOverdueSub') : ''}`;
    })()}
    ${androidApp && typeof androidApp.setWidgets === 'function' ? prefRow('ongoingNotification', 'prefOngoing', 'prefOngoingSub') : ''}
    ${reminderHealthHtml()}
    ${TOOJIBEE_CONFIG.backend === 'php' && TOOJIBEE_CONFIG.apiBase ? prefRow('statsOptIn', 'prefStats', 'prefStatsSub') : ''}
  `;
}

function renderCalendarSettings(){
  const weekdayLabels = ['sunday','monday','tuesday','wednesday','thursday','friday','saturday'];
  return `
    ${subHeader(t('calendarSettings'))}
    <div class="settings-row"><span class="lbl">${t('prefSecondaryDates')}</span><button type="button" class="switch ${pref('calendarSecondaryDates')?'on':''}" data-action="toggle-pref" data-key="calendarSecondaryDates" role="switch" aria-checked="${!!pref('calendarSecondaryDates')}" aria-label="${escapeAttr(t('prefSecondaryDates'))}"><span class="knob"></span></button></div>
    <div class="section-title">${t('calendarSystemsShown')}</div>
    <div class="sub" style="margin:-6px 2px 10px 2px;">${t('calendarSystemsShownSub')}</div>
    ${['gregorian','jalali','hijri'].map(sys => `
      <div class="settings-row">
        <div><div class="lbl">${t(sys)}</div>${primarySystem()===sys?`<div class="sub">${t('primarySystemBadge')}</div>`:''}</div>
        <div class="switch ${state.settings.calendarEnabled[sys]?'on':''}" data-action="toggle-calendar-enabled" data-val="${sys}"><div class="knob"></div></div>
      </div>
    `).join('')}
    <div class="settings-row">
      <div><div class="lbl">${t('primarySystem')}</div><div class="sub">${t('primarySystemSub')}</div></div>
      <select class="settings-select" id="primary-calendar-select">
        ${['gregorian','jalali','hijri'].filter(sys => state.settings.calendarEnabled[sys]).map(sys => `<option value="${sys}" ${primarySystem()===sys?'selected':''}>${t(sys)}</option>`).join('')}
      </select>
    </div>
    <div class="settings-row">
      <div><div class="lbl">${t('weekStartsOn')}</div><div class="sub">${t('weekStartsSub')}</div></div>
      <select class="settings-select" id="week-start-select">
        ${weekdayLabels.map((key,i) => `<option value="${key}" ${state.settings.weekStartDay===key?'selected':''}>${weekdayFull(i)}</option>`).join('')}
      </select>
    </div>
    <fieldset class="weekend-settings">
      <legend class="section-title">${t('weekendDays')}</legend>
      <p class="sub">${t('weekendDaysHint')}</p>
      ${weekdayOrder().map(i => `<label class="settings-row"><span class="lbl">${weekdayFull(i)}</span><input type="checkbox" data-weekend="${i}" ${pref(WEEKEND_PREF_KEYS[i]) ? 'checked' : ''}></label>`).join('')}
    </fieldset>
    ${occasionSourceSettings()}
  `;
}

/* Fixed previews describe each identity independently of the current appearance. */
function themeSelectorHtml(){
  const fa = lang() === 'fa';
  return `<div class="appearance-picker" dir="${fa ? 'rtl' : 'ltr'}" role="group" aria-label="${t('appearanceMode')}">
    ${['light','dark','system'].map(mode => `<button type="button" data-action="set-appearance" data-val="${mode}" aria-pressed="${state.settings.theme === mode}" class="${state.settings.theme === mode ? 'active' : ''}">${t('appearance_' + mode)}</button>`).join('')}
    </div><div class="theme-grid" dir="${fa ? 'rtl' : 'ltr'}" role="group" aria-label="${t('themePalette')}">
    ${AppThemes.palettes.map(p => `<button type="button" class="theme-option ${state.settings.palette === p.id ? 'active' : ''}" data-action="set-palette" data-val="${p.id}" aria-pressed="${state.settings.palette === p.id}">
      <span class="theme-heading"><span>${escapeHtml(fa ? p.nameFa : p.name)}</span><span class="theme-check" aria-hidden="true">${state.settings.palette === p.id ? '✓' : '○'}</span></span>
      <span class="theme-description">${escapeHtml(fa ? p.descriptionFa : p.description)}</span>
      <span class="theme-swatches" aria-hidden="true">${p.original.map(color => `<i style="--swatch:${color}"></i>`).join('')}</span>
      <span class="theme-previews" aria-hidden="true">${['light','dark'].map(mode => { const v=AppThemes.tokens(p.id,mode); return `<span class="theme-preview" style="--preview-bg:${v.background};--preview-surface:${v.surface};--preview-text:${v.textPrimary};--preview-muted:${v.textSecondary};--preview-primary:${v.primary};--preview-on:${v.onPrimary}"><span>${t('appearance_'+mode)}</span><span class="theme-preview-card">${t('themeSampleCard')}<small>${t('themeSampleText')}</small></span><span class="theme-preview-button">${t('themeSampleAction')}</span></span>`; }).join('')}</span>
      <span class="theme-selected">${state.settings.palette === p.id ? t('themeSelected') : t('themeChoose')}</span>
    </button>`).join('')}</div>`;
}

function prefRow(key, label, sub){
  return `
    <div class="settings-row">
      <div><div class="lbl">${t(label)}</div>${sub ? `<div class="sub">${t(sub)}</div>` : ''}</div>
      <button type="button" class="switch ${pref(key)?'on':''}" data-action="toggle-pref" data-key="${key}" role="switch" aria-checked="${pref(key)}" aria-label="${escapeAttr(t(label))}"><span class="knob"></span></button>
    </div>`;
}

function renderPlanningSettings(){
  return `
    ${subHeader(t('planningSettings'))}
    ${renderDeskSettings('planning')}
    <div class="section-title">${t('itemColors')}</div>
    <div class="sub" style="margin:-6px 2px 10px 2px;">${t('itemColorsSub')}</div>
    ${[['task','tasks'], ['habit','habits']].map(([kind, label]) => { // events: a colour per event, in its form
      const cur = state.settings.itemColors?.[kind] || null;
      const def = ITEM_COLOR_DEFAULTS[kind] || 'var(--primary)';
      return `<div class="color-row">
        <div class="lbl">${t(label)}</div>
        <div class="color-swatches" role="radiogroup" aria-label="${t(label)}">
          <button type="button" class="color-swatch ${cur ? '' : 'active'}" data-action="set-item-color" data-kind="${kind}" data-color="" style="--c:${def}" role="radio" aria-checked="${!cur}" aria-label="${t('defaultColor')}" title="${t('defaultColor')}"></button>
          ${ITEM_COLOR_CHOICES.filter(c => c !== ITEM_COLOR_DEFAULTS[kind]).map(c => `<button type="button" class="color-swatch ${cur === c ? 'active' : ''}" data-action="set-item-color" data-kind="${kind}" data-color="${c}" style="--c:${c}" role="radio" aria-checked="${cur === c}" aria-label="${c}"></button>`).join('')}
        </div>
      </div>`;
    }).join('')}
  `;
}

function renderOccasionsSettings(){
  return `
    ${subHeader(t('occasionsSettings'))}
    ${renderWorkspaceWidgetToggle('occasionsDesktop')}
    <div class="settings-row"><label class="lbl" for="occasion-countdown-limit">${t('occasionCountdownLimit')}</label><select class="settings-select" id="occasion-countdown-limit">${[1,2,3,4,5,6,7].map(n=>`<option value="${n}" ${n===occasionCountdownLimit()?'selected':''}>${dig(n)}</option>`).join('')}</select></div><p class="occasion-details-date">${t('occasionCountdownLimitHint')}</p>
    ${occasionSourceSettings()}
    <div class="section-title">${t('display')}</div>
    ${prefRow('occasionsHolidaysOnly', 'prefOccHolidaysOnly', 'prefOccHolidaysOnlySub')}
    ${prefRow('occasionsMarkHolidays', 'prefOccMarkHolidays', 'prefOccMarkHolidaysSub')}
    ${prefRow('occasionsShowEvents', 'prefOccShowEvents', 'prefOccShowEventsSub')}
    ${featureOn('prayer') ? `
    <div class="section-title">${t('prayerSettings')}</div>
    ${prefRow('prayerShow', 'prefPrayerShow', 'prefPrayerShowSub')}
    <div class="settings-row">
      <div><div class="lbl">${t('prayerCityLbl')}</div><div class="sub">${t('prayerCitySub')}</div></div>
      <select class="settings-select" id="prayer-city-select" aria-label="${escapeAttr(t('prayerCityLbl'))}">
        ${PRAYER_CITIES.map(c => `<option value="${c[0]}" ${prayerCityId() === c[0] ? 'selected' : ''}>${lang() === 'fa' ? c[1] : c[2]}</option>`).join('')}
      </select>
    </div>
    ${prefRow('prayerNotify', 'prefPrayerNotify', 'prefPrayerNotifySub')}` : ''}
  `;
}
function occasionSourceSettings(){
  return `<div class="section-title">${t('occasionCategories')}</div>
    ${['Iranian','International','Ancient','Religious'].map(key=>`<div class="settings-row"><div><div class="lbl">${t('occasionCategory'+key)}</div><div class="sub" id="occasion-category-${key}">${t('occasionCategory'+key+'Sub')}</div></div><button type="button" class="switch ${pref('occasions'+key)?'on':''}" data-action="toggle-pref" data-key="occasions${key}" role="switch" aria-checked="${pref('occasions'+key)}" aria-label="${escapeAttr(t('occasionCategory'+key))}" aria-describedby="occasion-category-${key}"><span class="knob" aria-hidden="true"></span></button></div>`).join('')}
    <div class="section-title">${t('occasionSources')}</div>
    ${prefRow('occasionsJalali','prefOccJalali','prefOccJalaliSub')}
    ${prefRow('occasionsHijri','prefOccHijri','prefOccHijriSub')}
    ${prefRow('occasionsGregorian','prefOccGregorian','prefOccGregorianSub')}`;
}

function renderToojibeeMenuSettings(){
  return `
    ${subHeader(t('avandMenuSettings'))}
    <div class="settings-row">
      <div><div class="lbl">${t('showLabels')}</div><div class="sub">${t('showLabelsSub')}</div></div>
      <div class="switch ${state.settings.showAddMenuLabels?'on':''}" data-action="toggle-setting" data-key="showAddMenuLabels"><div class="knob"></div></div>
    </div>
  `;
}

function syncProfileName(){
  state.profile.name = [state.profile.firstName, state.profile.lastName].filter(Boolean).join(' ').trim()
    || state.profile.username || 'Toojibee User';
}

// Closing or reloading the tab with unsaved profile edits: the browser asks too.
window.addEventListener('beforeunload', e => {
  if(state.menuSubView === 'profile-edit' && profileDirty()){ e.preventDefault(); e.returnValue = ''; }
});

/* The Save button and username line, in place (typing doesn't re-render). */
function refreshProfileSave(){
  const btn = document.getElementById('profile-save');
  const s = usernameCheck.state;
  if(btn){const busy=profileSaves.has(String(state.profile.userId||''));btn.disabled=busy||!profileDirty()||s==='taken'||s==='invalid'||s==='checking';if(busy)btn.setAttribute('aria-busy','true');else btn.removeAttribute('aria-busy')}
  const slot = document.getElementById('username-status-slot');
  if(slot){
    slot.innerHTML = s === 'checking' ? `<div class="username-status">…</div>`
      : s === 'free' ? `<div class="username-status ok">${t('usernameFree')}</div>`
      : s === 'taken' ? `<div class="username-status bad">${t('errUsernameTaken')}</div>`
      : s === 'invalid' ? `<div class="username-status bad">${t('usernameInvalid')}</div>` : '';
  }
}

/* Username: the sign-up rules at once, then (after a short pause in typing)
   whether someone else already has it — the server checks again on save. */
let usernameTimer = null;
function checkUsernameSoon(name){
  const checkingOwner=String(state.profile.userId||'');
  const stillCurrent=()=>String(state.profile.userId||'')===checkingOwner&&usernameCheck.name===name;
  clearTimeout(usernameTimer);
  if(name === (state.profile.username || '')) usernameCheck = { name, state: '' };
  else if(!USERNAME_RE.test(name)) usernameCheck = { name, state: 'invalid' };
  else if(!Cloud.usernameAvailable || !Cloud.isConfigured() || !Cloud.hasSession()) usernameCheck = { name, state: '' };
  else {
    usernameCheck = { name, state: 'checking' };
    usernameTimer = setTimeout(() => {
      Cloud.usernameAvailable(name)
        .then(free => { if(stillCurrent()) usernameCheck = { name, state: free ? 'free' : 'taken' }; })
        .catch(() => { if(stillCurrent()) usernameCheck = { name, state: '' }; })
        .finally(refreshProfileSave);
    }, RequestPolicy.SEARCH_DELAY);
  }
  refreshProfileSave();
}

/* "Save changes": only now does anything reach the account. */
const profileSaves=new Set();
function saveProfileDraft(){
  const operationOwner=String(state.profile.userId||'');
  if(profileSaves.has(operationOwner))return;
  if(!profileDraft || !profileDirty()) return;
  const d = profileDraft;
  if(d.username !== (state.profile.username || '') && !USERNAME_RE.test(d.username)){ showToast(t('usernameInvalid')); return; }
  // Only gender is immutable once saved, including in offline mode.
  if(state.profile.gender && d.gender !== state.profile.gender){ showToast(t('saveFailed')); return; }
  const settingOnce = d.gender && !state.profile.gender;
  if(settingOnce && !confirm(t('setOnceConfirm'))) return;
  const before = {};
  PROFILE_DRAFT_FIELDS.forEach(k => { before[k] = state.profile[k]; });
  Object.assign(state.profile, d);
  syncProfileName();
  const btn = document.getElementById('profile-save');
  if(btn){btn.disabled=true;btn.setAttribute('aria-busy','true')}
  profileSaves.add(operationOwner);
  const savingOwner=String(state.profile.userId||'');
  // No backend: kept on this device (local-store.js), same as cloudSync().
  const save = REAL_LOGIN_DISABLED ? (scheduleLocalSave(), Promise.resolve())
    : !Cloud.hasSession() ? Promise.reject(new Error('no_session'))
    : Promise.resolve().then(()=>Cloud.saveProfile(state.profile));
  save.then(() => {
    if(String(state.profile.userId||'')!==savingOwner)return;
    profileDraft = null;
    state.menuSubView='profile';
    showToast(t('profileSaved'));
    render();
  }).catch(err => {
    if(String(state.profile.userId||'')!==savingOwner)return;
    // Put the account back as it was; the draft stays so it can be fixed.
    Object.assign(state.profile, before);
    syncProfileName();
    if(err && err.code === 'username_taken') usernameCheck = { name: d.username, state: 'taken' };
    showToast(err && err.code === 'username_taken' ? t('errUsernameTaken') : t('saveFailed'));
    render();
  }).finally(()=>{profileSaves.delete(operationOwner);if(btn?.isConnected){btn.removeAttribute('aria-busy');btn.disabled=!profileDirty()}});
}

function wireMenuInteractivity(){
  wireFriendsUI();
  // Profile edit: every field writes to the draft only (see ensureProfileDraft).
  if(state.menuSubView === 'profile-edit' && profileDraft){
    const field = (id, key, ev = 'input') => document.getElementById(id)?.addEventListener(ev, e => { profileDraft[key] = e.target.value; refreshProfileSave(); });
    field('profile-first-name', 'firstName');
    field('profile-last-name', 'lastName');
    field('profile-phone', 'phone');
    document.getElementById('profile-username')?.addEventListener('input', e => {
      profileDraft.username = e.target.value.trim().toLowerCase();
      checkUsernameSoon(profileDraft.username);
    });
    document.getElementById('profile-dob-btn')?.addEventListener('click', () => openDatePicker({
      title: t('dateOfBirth'), value: profileDraft.dob, max: dateYearsAgo(MIN_SIGNUP_AGE), min: dateYearsAgo(110),
      onPick: v => { profileDraft.dob = v; render(); },
    }));
    document.getElementById('profile-gender-select')?.addEventListener('change', e => { profileDraft.gender = e.target.value; refreshProfileSave(); });
    document.getElementById('profile-email')?.addEventListener('input', e => {
      profileEmailChange.email = e.target.value;
      const send = document.getElementById('profile-email-send');
      if(send) send.disabled = !Cloud.hasSession() || profileEmailChange.busy || e.target.value.trim().toLowerCase() === (state.profile.email || '').toLowerCase();
      const confirmEmail = document.getElementById('profile-email-confirm');
      if(confirmEmail) confirmEmail.disabled = profileEmailChange.busy || e.target.value.trim().toLowerCase() !== profileEmailChange.sentTo;
    });
    document.getElementById('profile-email-code')?.addEventListener('input', e => { profileEmailChange.code = e.target.value; });
    document.getElementById('profile-email-send')?.addEventListener('click', sendProfileEmailCode);
    document.getElementById('profile-email-confirm')?.addEventListener('click', confirmProfileEmailCode);
    document.getElementById('profile-save')?.addEventListener('click', saveProfileDraft);
  }
  document.getElementById('pw-change')?.addEventListener('click', () => {
    const cur = document.getElementById('pw-current').value, next = document.getElementById('pw-new').value;
    const problem = passwordProblem(next);
    if(!cur || problem){ showToast(problem || t('currentPasswordRequired')); return; }
    Cloud.changePassword(cur, next).then(() => {
      document.getElementById('pw-current').value = ''; document.getElementById('pw-new').value = '';
      showToast(t('passwordChangedToast'));
    }).catch(err => showToast(authErrorMessage(err)));
  });
  document.getElementById('account-delete')?.addEventListener('click', e => {
    const pw = prompt(t('deleteAccountPrompt'));
    if(pw === null) return;
    RequestPolicy.action('delete-account:'+String(state.profile.userId||''),e.currentTarget,()=>Cloud.deleteAccount(pw)).then(result => {
      enterGuestMode(); state.menuPanelOpen = false; state.menuSubView = null; render();
      showToast(result?.deletion_pending?t('accountDeletionPending'):result?.purge_on?t('accountDeletionScheduled').replace('{date}',result.purge_on):t('accountDeleted'));
    }).catch(err => showToast(authErrorMessage(err)));
  });
  wireDateTools();
  wireBackupPage();
  document.getElementById('period-calendar-mode')?.addEventListener('change',e=>{setPref('periodCalendarMode',e.target.value);render();});
  document.getElementById('prayer-city-select')?.addEventListener('change', e => { setPref('prayerCity', e.target.value); render(); });
  document.getElementById('week-start-select')?.addEventListener('change', e => { state.settings.weekStartDay = e.target.value; cloudSync(() => Cloud.saveSettings(state.settings)); render(); });
  document.querySelectorAll('[data-weekend]').forEach(input => input.addEventListener('change', () => {
    const index = input.dataset.weekend;
    setPref(WEEKEND_PREF_KEYS[Number(index)], input.checked);
    render();
    document.querySelector(`[data-weekend="${index}"]`)?.focus();
  }));
  document.getElementById('primary-calendar-select')?.addEventListener('change', e => {
    state.settings.calendarSystem = e.target.value;
    state.monthDropdownOpen = false; state.yearDropdownOpen = false;
    cloudSync(() => Cloud.saveSettings(state.settings));
    render();
  });
  document.getElementById('profile-photo-input')?.addEventListener('change', e => {
    const file = e.target.files && e.target.files[0];
    if(!file) return;
    if(file.size > MAX_UPLOAD_BYTES){ showToast(t('fileTooLarge')); e.target.value = ''; return; }
    // On the edit page the new photo waits for "Save changes" like the rest.
    const photoOwner=String(state.profile.userId||''),photoDraft=profileDraft,photoView=state.menuSubView;
    imageToWebp(file, 512, (url,error) => {
      if(String(state.profile.userId||'')!==photoOwner||photoDraft!==profileDraft||!state.menuPanelOpen||state.menuSubView!==photoView)return;
      if(!url){e.target.value='';showToast(t(error||'photoReadFailed'));return;}
      if(profileDraft) profileDraft.photo = url;
      else { state.profile.photo = url; cloudSync(() => Cloud.saveProfile(state.profile)); }
      render();
    });
  });
  document.getElementById('friend-search')?.addEventListener('input', e => {
    state.friendSearch = e.target.value;
    if(e.isComposing){clearTimeout(friendSearchTimer);friendSearchVersion++;state.friendSearchBusy=false;state.friendSearchResults=[];refreshFriendList();return;}
    scheduleFriendSearch(); // the field itself is left alone while typing
    refreshFriendList();
  });
  document.getElementById('friend-search')?.addEventListener('compositionend',e=>{state.friendSearch=e.target.value;scheduleFriendSearch();refreshFriendList()});
  document.getElementById('friend-search-btn')?.addEventListener('click', runFriendSearchNow);
  document.getElementById('friend-search')?.addEventListener('keydown', e => {
    if(e.key === 'Enter') runFriendSearchNow();
  });
}

function runFriendSearchNow(){
  clearTimeout(friendSearchTimer);
  const version = ++friendSearchVersion;
  const invite = friendInviteToken(state.friendSearch);
  if(invite){
    if(friendInviteBusy) return;
    if(!Cloud.hasSession()){ showToast(t('inviteSignInFirst')); return; }
    try{ localStorage.setItem(PENDING_INVITE_KEY, invite); }
    catch(error){ showToast(t('saveFailed')); return; }
    friendInviteBusy = true;
    acceptPendingInvite().finally(() => { friendInviteBusy = false; });
    return;
  }
  const q = normalizeFriendQuery(state.friendSearch);
  if(!q){ state.friendSearchResults = []; state.friendSearchBusy = false; refreshFriendList(); return; }
  state.friendSearchBusy = true;
  refreshFriendList();
  finishFriendSearch(q, version);
}

/* A small note for the landing page (assets/js/buttons.js): signed in,
   its header shows this avatar instead of "Log in". Only with a real
   account (a backend and not a guest); removed when signed out. */
let landingNote = null;
function noteSignedInForLanding(){
  const signedIn = Cloud.isConfigured() && !state.guest && !state.authScreen && Cloud.hasSession();
  const photo = state.profile.photo && String(state.profile.photo).length < 150000 ? state.profile.photo : null;
  const note = signedIn ? JSON.stringify({ i: initials(state.profile.name), n: state.profile.name || '', p: photo }) : '';
  if(note === landingNote) return;
  landingNote = note;
  try{ if(note) localStorage.setItem('toojibee-me', note); else localStorage.removeItem('toojibee-me'); }catch(e){}
}

function updateNav(){
  // A resize while the page is still loading (a phone's address bar
  // sliding away) can land before the partials are injected.
  if(!document.getElementById('fab-add')) return;
  // Signed-out guests: no profile or management until there's an account;
  // the header shows a sign-in button instead.
  document.getElementById('toolbar-pill').classList.toggle('hidden', !!state.guest);
  const authBtn = document.getElementById('app-banner-auth');
  if(authBtn){
    authBtn.classList.toggle('hidden', !state.guest);
    authBtn.textContent = t('loginSignup');
  }
  document.getElementById('fab-add').classList.toggle('active', state.navExpanded);
  document.getElementById('fab-menu').classList.toggle('show', state.navExpanded);
  const deskMenu = document.getElementById('fab-menu');
  deskMenu.classList.remove('labels-hidden');
  deskMenu.setAttribute('aria-hidden', String(!state.navExpanded));
  deskMenu.innerHTML = deskKeys().map((key, i, keys) => key==='profile'?'':'<button type="button" style="--menu-delay:' + ((keys.length-i-1)*25) + 'ms" class="nav-add-item" data-action="goto-desktop" data-i="' + i + '" aria-pressed="' + (i === state.activeDesktopIndex) + '"><span>' + t(key) + '</span></button>').join('');

  const avatarBtn = document.getElementById('toolbar-avatar-btn');
  if(state.profile.photo){
    avatarBtn.style.backgroundImage = `url('${state.profile.photo}')`;
    avatarBtn.textContent = '';
  } else {
    avatarBtn.style.backgroundImage = 'none';
    avatarBtn.textContent = initials(state.profile.name);
  }
  noteSignedInForLanding();

  const fab = document.getElementById('fab-add');
  fab.setAttribute('aria-label', t('workspace'));
  fab.setAttribute('aria-expanded', String(state.navExpanded));
  fab.setAttribute('aria-controls', 'fab-menu');
  fab.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>';
  const friendsBtn = document.getElementById('toolbar-friends-btn');
  if(friendsBtn){ friendsBtn.setAttribute('aria-label', t('connections')); friendsBtn.title = t('connections'); }
  const searchBtn = document.getElementById('toolbar-search-btn');
  if(searchBtn){ searchBtn.setAttribute('aria-label', t('searchLabel')); searchBtn.title = t('searchLabel'); }

  const backBtn = document.getElementById('back-today-btn');
  backBtn.textContent = t('backToToday');
  if(window.innerWidth >= 960){
    /* Desktop: #page-calendar itself is height:100% (matching #page-
       home's .desktop-box, so the two cards read as a pair) — anchor
       straddling its own visible bottom border, same as the mobile
       home-widget pill below, rather than the shorter inner
       #cal-content wrapper. Shown whenever the viewed month (calCursor)
       or the highlighted day (homeDate — the month grid's own "selected"
       class is keyed off this, not calCursor; see renderCalendar())
       isn't today, since tapping a day within the current month moves
       homeDate off today without touching calCursor at all. */
    backBtn.classList.toggle('show', !sameDay(state.calCursor, today) || !sameDay(state.homeDate, today));
    const boxEl = document.getElementById('page-calendar');
    if(boxEl){
      // A fixed spot at the bottom of the calendar card, under the month:
      // it doesn't follow the grid, so it stays put while the month grows
      // or shrinks (5 or 6 weeks, density). The card keeps room for it
      // (padding-bottom in css/layout.css), so it never covers a day.
      const boxRect = boxEl.getBoundingClientRect();
      const h = backBtn.offsetHeight || 39;
      const top = Math.min(boxRect.bottom - h - 14, window.innerHeight - h - 6);
      backBtn.style.left = (boxRect.left + boxRect.width / 2) + 'px';
      backBtn.style.bottom = 'auto';
      backBtn.style.top = top + 'px';
    }
  } else {
    /* Below 960px, the merged home widget IS the calendar (no separate
       #page-calendar column), so the same button anchors to the home
       calendar widget itself (not the میزکار desktop-box below it) and
       tracks homeDate. Explicit `bottom:auto` here clears the base
       mobile CSS's own `bottom:84px` — leaving both that and this
       inline `top` set at once stretches the pill's height to fill the
       gap between them instead of sizing to its own content. */
    backBtn.classList.toggle('show', !sameDay(state.homeDate, today));
    syncBackTodayButton(); // also re-run every frame while the widget resizes
  }

  /* Quick-add popup aligns to #fab-add's real measured center — desktop
     via `top` (menu opens to the left, vertically centered), mobile via
     `left` (menu opens upward, horizontally centered) — rather than a
     guessed offset, since the toolbar's own size now depends on its
     content (Profile+Management pill width/height). */
  const addRect = fab.getBoundingClientRect();
  const fabMenu = document.getElementById('fab-menu');
  if(window.innerWidth >= 960){
    fabMenu.style.position = 'fixed';
    fabMenu.style.bottom = 'auto';
    fabMenu.style.right = '';
    fabMenu.style.top = (addRect.top + addRect.height / 2) + 'px';
    fabMenu.style.left = '';
  } else {
    fabMenu.style.position = 'fixed';
    fabMenu.style.left = 'auto';
    fabMenu.style.right = Math.max(8,window.innerWidth-addRect.right)+'px';
    fabMenu.style.bottom = Math.max(8,window.innerHeight-addRect.top+8)+'px';
    fabMenu.style.top = 'auto';
  }
}

function initFabAndMenuInteractions(){
  document.getElementById('fab-add').addEventListener('click', () => {
    /* The person stays on whatever desk they're on (no jump to planning),
       and nothing else is redrawn: only the button and its menu change,
       so the open/close animation runs smoothly (toolbar.css). */
    state.navExpanded = !state.navExpanded;
    haptic(10);
    updateNav();
  });
  // tap outside the fab-menu collapses it
  document.getElementById('device').addEventListener('pointerdown', (e) => {
    if(state.navExpanded && !e.target.closest('#fab-add, #fab-menu')){
      state.navExpanded = false; updateNav();
    }
  });
}

/* Phone: a sideways swipe on the open Profile/Management panel closes it
   and goes back to the home screen — either direction. The panel follows
   the finger, then slides out (or springs back if the swipe was short).
   Horizontal scrollers, fields and sliders inside keep their own drags. */
function attachMenuSwipeClose(){
  const panel = document.getElementById('page-menu');
  if(!panel) return;
  let x0 = null, y0 = 0, dx = 0, axis = null;
  const skip = t => t.closest('input, textarea, select, .events-scroll, .store-grid, .toggle-pair, .dob-cal-popover, .logout-hold-btn, .friend-tabs, .friends-view, .dashboard-editing');
  panel.addEventListener('pointerdown', e => {
    if(window.innerWidth >= 960 || !state.menuPanelOpen || skip(e.target)) return;
    x0 = e.clientX; y0 = e.clientY; dx = 0; axis = null;
  });
  panel.addEventListener('pointermove', e => {
    if(x0 === null) return;
    const mx = e.clientX - x0, my = e.clientY - y0;
    if(!axis && (Math.abs(mx) > 10 || Math.abs(my) > 10)) axis = Math.abs(mx) > Math.abs(my) * 1.3 ? 'x' : 'y';
    if(axis !== 'x') return;
    dx = mx;
    panel.style.transition = 'none';
    panel.style.transform = `translateX(${dx}px)`;
  });
  const end = () => {
    if(x0 === null) return;
    x0 = null;
    if(axis !== 'x') return;
    panel.style.transition = '';
    const close = Math.abs(dx) > Math.min(110, panel.clientWidth * 0.28) && leaveProfileEditOk();
    if(close){
      // Finish the slide out in the swipe's direction, then close for real.
      panel.style.transform = `translateX(${dx > 0 ? '100%' : '-100%'})`;
      setTimeout(() => {
        panel.style.transform = '';
        state.menuPanelOpen = false; state.menuSubView = null;
        render();
      }, 260);
    } else {
      panel.style.transform = '';
    }
  };
  panel.addEventListener('pointerup', end);
  panel.addEventListener('pointercancel', end);
}

function doLogout(){
  if(REAL_LOGIN_DISABLED) return; // no account to sign out of
  disablePush(); // this browser stops getting the account's reminders
  Cloud.signOut();
  enterGuestMode();
  state.menuPanelOpen = false;
  state.menuSubView = null;
  render();
}

/* Press-and-hold (3s) instead of a plain tap for the logout button —
   the fill/color CSS transitions (.holding class, see .logout-hold-*
   rules) are purely visual; this is what actually drives the timing and
   calls doLogout() once the hold completes. Releasing early (pointerup/
   leave/cancel) before 3s just resets the fill via the 'holding' class
   transitioning back to scale(0) — no separate "cancel" animation
   needed, the same transition runs in reverse. */
function attachLogoutHold(){
  const root = document.getElementById('device');
  if(!root) return;
  let timer = null, firedByHold = false;
  const press = e => {
    const btn = e.target.closest('.logout-hold-btn');
    if(!btn) return;
    btn.classList.add('holding');
    timer = setTimeout(() => {
      timer = null;
      firedByHold = true; // the click the browser fires right after this pointerup must not also show the toast
      haptic(30);
      doLogout();
    }, 3000);
  };
  const release = () => {
    if(timer){ clearTimeout(timer); timer = null; }
    document.querySelectorAll('.logout-hold-btn.holding').forEach(b => b.classList.remove('holding'));
  };
  root.addEventListener('pointerdown', press);
  root.addEventListener('pointerup', release);
  root.addEventListener('pointercancel', release);
  root.addEventListener('pointerleave', release, true);
  root.addEventListener('click', e => {
    if(!firedByHold) return;
    firedByHold = false;
    if(e.target.closest('.logout-hold-btn')) e.stopPropagation();
  }, true);
}
