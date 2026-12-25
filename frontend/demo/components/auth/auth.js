/* ============ AUTH POPUP ============
   Guests (API configured, not signed in) can browse the calendar and
   occasions freely; anything that needs an account opens this popup
   instead (see requireAccount / GUEST_ACTIONS in js/core/events.js).
   Views: login · signup · forgot (email a one-time code) · forgot-code
   (type it) · reset (choose a new password) · verify-code (confirm the
   email). Codes are 6 digits, from support@toojibee.ir, valid 10 minutes.
   Sign-up, and signing in to an account whose email isn't confirmed yet,
   go to verify-code first: the code signs in (the owner's request,
   2026-10-25). Everything talks to the real API through Cloud.*; nothing
   here is simulated. */
const EMPTY_AUTH_DRAFT = { identifier:'', username:'', email:'', password:'', passwordConfirm:'' };
const EMPTY_AUTH_ERRORS = { identifier:'', username:'', email:'', password:'', passwordConfirm:'', code:'', general:'' };
let authDraft = { ...EMPTY_AUTH_DRAFT };

let authErrors = { ...EMPTY_AUTH_ERRORS };

const USERNAME_RE = /^[a-z0-9_.]{3,30}$/;   // same as the Django model / PHP API
const AUTH_EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

let authBusy = false; // false, true for form submission, or 'google' during navigation
window.addEventListener('pageshow', event => {
  // Returning from Google's page via iOS/browser Back can restore this page
  // from BFCache with the old redirect button still disabled.
  if(event.persisted && authBusy){authBusy=false;renderAuth();}
});
// Android delivers an App Link to the existing WebView. A fragment-only
// navigation keeps the current document alive, so start() won't run again.
if(window.ToojibeeAndroid){
  let exchanging = false;
  async function resumeGoogleLogin(){
    if(exchanging || !/[#&]login_(code|error)=/.test(location.hash)) return;
    exchanging = true;
    authBusy = 'google';
    try{
      if(await Cloud.consumeOAuthRedirect()){
        // Reuse the normal signed-in boot path, including session recovery.
        location.reload();
        return;
      }
    }catch(error){
      authBusy = false;
      openAuth('login');
      authErrors.general = authErrorMessage(error);
      renderAuth();
    }finally{
      exchanging = false;
    }
  }
  window.addEventListener('hashchange', resumeGoogleLogin);
  document.addEventListener('visibilitychange', () => {
    if(document.hidden || authBusy !== 'google') return;
    // Allow onNewIntent to arrive after onResume. A cancelled browser must
    // also release the button without discarding the pending verifier.
    setTimeout(() => {
      if(document.hidden || exchanging || authBusy !== 'google') return;
      if(/[#&]login_(code|error)=/.test(location.hash)) resumeGoogleLogin();
      else { authBusy = false; renderAuth(); }
    }, 1200);
  });
}
let authNotice = '';            // green confirmation line (reset link sent, password changed…)
let authResetToken = null;      // set while the "choose a new password" view is open
let authCode = '';              // what's typed in a code view
let authCodeEmail = '';         // where the code went (shown in the view)
let authResendAt = 0;           // "send again" waits until then (ms)
let authResendTimer = null;
const AUTH_RESEND_WAIT = 60000;
const CODE_TABS = ['forgot-code', 'verify-code'];
let authProviders = null;
let authProvidersRequest = null;

const MIN_PASSWORD = 8;         // same rule as the API's validators

let googleReadyUntil = 0;
function refreshAuthProviders(){
  if(Date.now() < googleReadyUntil) return;
  if(Cloud.isConfigured() && !authProvidersRequest){
    authProvidersRequest = Cloud.authProviders()
      .then(providers => {
        authProviders = { google: providers?.google === true };
        googleReadyUntil = authProviders.google ? Date.now() + 60000 : 0;
      })
      .catch(() => { authProviders = { google:false }; })
      .finally(() => {
        authProvidersRequest = null;
        if(state.authOpen) renderAuth();
      });
  }
}

function openAuth(tab, reason){
  setAuthTab(tab || state.authTab || 'login');
  state.authOpen = true;
  state.authReason = reason || null;
  authErrors = { ...EMPTY_AUTH_ERRORS };
  authNotice = '';
  state.navExpanded = false;
  refreshAuthProviders();
  render();
  setTimeout(focusAuthField, 80);
}

function setAuthTab(tab){
  if(tab !== state.authTab){
    authDraft.password = '';
    authDraft.passwordConfirm = '';
  }
  if(tab === 'forgot' && AUTH_EMAIL_RE.test(authDraft.identifier.trim())){
    authDraft.email = authDraft.identifier.trim();
  }
  state.authTab = tab;
}

function focusAuthField(){
  const firstField = { signup:'auth-username', login:'auth-identifier', forgot:'auth-email', reset:'auth-password' };
  document.getElementById(firstField[state.authTab] || 'auth-code')?.focus();
}

function closeAuth(){
  if(authBusy) return;
  state.authOpen = false;
  authDraft.password = '';
  authDraft.passwordConfirm = '';
  authResetToken = null;
  if(['reset', 'forgot', 'forgot-code', 'verify-code'].includes(state.authTab)) state.authTab = 'login';
  render();
}

function startResendWait(){
  authResendAt = Date.now() + AUTH_RESEND_WAIT;
  clearInterval(authResendTimer);
  authResendTimer = setInterval(() => {
    if(Date.now() >= authResendAt) clearInterval(authResendTimer);
    if(state.authOpen && CODE_TABS.includes(state.authTab)) renderAuth();
  }, 1000);
}

/* Digits only, Persian digits allowed (۱۲۳ -> 123), at most 6. */
function cleanCode(s){
  return String(s || '').replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/\D/g, '').slice(0, 6);
}

async function resendAuthCode(){
  if(authBusy || Date.now() < authResendAt) return;
  authErrors = { ...EMPTY_AUTH_ERRORS }; authNotice = '';
  try{
    if(state.authTab === 'verify-code') await Cloud.resendVerifyCode(authCodeEmail);
    else await Cloud.forgotPassword(authCodeEmail);
    authNotice = t('codeResent');
    startResendWait();
  }catch(err){ authErrors.general = authErrorMessage(err); }
  renderAuth();
}

/* 8+ characters with at least one letter and one digit or symbol. */
function passwordProblem(pw){
  if([...pw].length < MIN_PASSWORD) return t('passwordTooShort');
  if(!/\p{L}/u.test(pw) || !/[^\p{L}]/u.test(pw)) return t('passwordNeedsMix');
  return '';
}

function validateAuth(){
  const tab = state.authTab;
  const errs = { ...EMPTY_AUTH_ERRORS };
  const d = authDraft;
  if(CODE_TABS.includes(tab)){
    if(cleanCode(authCode).length !== 6) errs.code = t('codeInvalid');
    authErrors = errs;
    return !errs.code;
  }
  if(tab === 'signup'){
    if(!USERNAME_RE.test(d.username.trim().toLowerCase())) errs.username = t('usernameInvalid');
    if(!d.passwordConfirm) errs.passwordConfirm = t('passwordConfirmRequired');
    else if(d.passwordConfirm !== d.password) errs.passwordConfirm = t('passwordMismatch');
  }
  if(tab === 'signup' || tab === 'forgot'){
    if(!AUTH_EMAIL_RE.test(d.email.trim())) errs.email = t('emailInvalid');
  }
  if(tab === 'login'){
    const identifier = d.identifier.trim();
    if(!AUTH_EMAIL_RE.test(identifier) && !USERNAME_RE.test(identifier.toLowerCase())) errs.identifier = t('loginIdentifierInvalid');
  }
  if(tab === 'login'){ if(d.password.length < MIN_PASSWORD) errs.password = t('passwordTooShort'); }
  else if(tab !== 'forgot') errs.password = passwordProblem(d.password);
  authErrors = errs;
  return !Object.values(errs).some(Boolean);
}

/* Server error codes (apps/common/exceptions.py) -> friendly text. */
function authErrorMessage(err){
  if(err?.code==='request_timeout')return t('requestTimedOut');
  if(!err) return t('errNetwork');
  const byCode = {
    invalid_credentials: 'errInvalidCredentials',
    email_taken: 'errEmailTaken',
    username_taken: 'errUsernameTaken',
    account_suspended: 'errSuspended',
    invalid_or_expired_token: 'errCodeExpired',
    invalid_code: 'errInvalidCode',
    code_expired: 'errCodeExpired',
    throttled: 'errTooManyTries',
    google_sign_in_disabled: 'errGoogleDisabled',
    google_cancelled: 'errGoogleCancelled',
    google_account_exists: 'errGoogleAccountExists',
  };
  if(err.code === 'weak_password') return t('errWeakPassword');
  if(byCode[err.code]) return t(byCode[err.code]);
  if(err.status === undefined) return t('errNetwork');
  if(err.status === 0)return t('errNetwork');
  return err.status >= 500 ? t('errServer') : t('validation_error');
}

function renderAuthScreen(){
  const tab = state.authTab;
  const errClass = f => authErrors[f] ? 'field has-error' : 'field';
  const errMsg = f => authErrors[f] ? `<div class="auth-field-error" id="auth-error-${f}">${authErrors[f]}</div>` : '';
  const input = (id, type, key, field, autocomplete) =>
    `<div class="${errClass(field)}"><input type="${type}" id="${id}" placeholder="${t(key)}" aria-label="${t(key)}" value="${type === 'password' ? '' : escapeAttr(authDraft[field])}" autocomplete="${autocomplete}" ${type !== 'password' ? 'dir="ltr" autocapitalize="off" spellcheck="false"' : ''} ${authErrors[field] ? `aria-invalid="true" aria-describedby="auth-error-${field}"` : ''}>${errMsg(field)}</div>`;
  const general = authErrors.general ? `<div class="auth-alert error" role="alert">${escapeHtml(authErrors.general)}</div>` : '';
  const notice = authNotice ? `<div class="auth-alert ok" role="status">${escapeHtml(authNotice)}</div>` : '';
  const compactSubmit = tab === 'login' || tab === 'signup';
  const loading = authBusy === true && compactSubmit;
  const googleLoading = authBusy === 'google';
  const busyAttrs = 'aria-busy="true" aria-label="' + escapeAttr(t('authSubmitting')) + '"';
  const submit = (labelKey) => `<button class="btn btn-primary auth-submit${compactSubmit ? ' auth-submit-compact' : ''}${loading ? ' auth-loading' : ''}" data-action="auth-submit" ${authBusy?'disabled':''} ${loading ? busyAttrs : ''}>${loading ? '' : authBusy === true ? t('authSubmitting') : t(labelKey)}</button>`;

  let body;
  if(CODE_TABS.includes(tab)){
    const wait = Math.max(0, Math.ceil((authResendAt - Date.now()) / 1000));
    const resend = wait > 0
      ? `<div class="auth-resend-wait">${t('resendIn').replace('{s}', dig(wait))}</div>`
      : `<button type="button" class="auth-link" data-action="auth-resend">${t('resendCode')}</button>`;
    body = `
      <div class="auth-icon-badge" aria-hidden="true">${ICONS.mail || '✉'}</div>
      <div class="auth-title">${t(tab === 'verify-code' ? 'verifyEmailTitle' : 'codeTitle')}</div>
      <div class="auth-sub">${escapeHtml(t('codeSub')).replace('{email}', `<b dir="ltr">${escapeHtml(authCodeEmail)}</b>`)}</div>
      ${general}${notice}
      <div class="auth-spam-note" role="note">${t('checkSpamLong')}</div>
      <div class="auth-form">
        <div class="${errClass('code')}">
          <input type="text" id="auth-code" class="auth-code-input" inputmode="numeric" autocomplete="one-time-code" maxlength="6" dir="ltr"
            placeholder="${t('codePlaceholder')}" value="${escapeAttr(authCode)}" aria-label="${t('codePlaceholder')}">${errMsg('code')}
        </div>
        ${submit('confirmCodeBtn')}
      </div>
      ${resend}
      <button type="button" class="auth-link" data-action="auth-tab" data-val="login">${t('backToLogin')}</button>`;
  } else if(tab === 'forgot'){
    body = `
      <div class="auth-title">${t('forgotTitle')}</div>
      <div class="auth-sub">${t('forgotSub')}</div>
      ${general}${notice}
      <div class="auth-form">${input('auth-email', 'email', 'email', 'email', 'email')}${submit('sendResetLink')}</div>
      <button type="button" class="auth-link" data-action="auth-tab" data-val="login">${t('backToLogin')}</button>`;
  } else if(tab === 'reset'){
    body = `
      <div class="auth-title">${t('newPasswordTitle')}</div>
      <div class="auth-sub">${t('newPasswordSub')}</div>
      ${general}${notice}
      <div class="auth-form">${input('auth-password', 'password', 'newPassword', 'password', 'new-password')}${submit('setNewPassword')}</div>`;
  } else {
    const isLogin = tab === 'login';
    const googleReady = authProviders?.google === true;
    const googleStatus = !googleReady && !isLogin
      ? `<p class="auth-google-status" id="auth-google-status" role="status">${t(authProviders ? 'errGoogleSignupDisabled' : 'authSubmitting')}</p>`
      : '';
    const google = googleReady || (!isLogin && Cloud.isConfigured()) ? `
      <button type="button" class="auth-google${googleLoading ? ' auth-loading' : ''}" ${googleLoading ? busyAttrs : ''} data-action="auth-google"  ${authBusy || !googleReady ? 'disabled' : ''} ${googleStatus ? 'aria-describedby="auth-google-status"' : ''}>${googleLoading ? '' : GOOGLE_G_ICON + t(isLogin ? 'continueWithGoogle' : 'signUpWithGoogle')}</button>
      ${googleStatus}
      <div class="auth-divider">${t('authOr')}</div>` : '';
    body = `
      <div class="auth-title">${t('welcomeTitle')}</div>
      <div class="auth-sub">${state.authReason ? t(state.authReason) : t('welcomeSub')}</div>
      <div class="auth-tabs" role="tablist">
        <button type="button" role="tab" aria-selected="${isLogin}" data-action="auth-tab" data-val="login" class="${isLogin?'active':''}">${t('logIn')}</button>
        <button type="button" role="tab" aria-selected="${!isLogin}" data-action="auth-tab" data-val="signup" class="${!isLogin?'active':''}">${t('signUp')}</button>
      </div>
      ${google}${general}${notice}
      <div class="auth-form">
        ${isLogin ? input('auth-identifier', 'text', 'loginIdentifier', 'identifier', 'username')
          : input('auth-username', 'text', 'username', 'username', 'username') + input('auth-email', 'email', 'email', 'email', 'email')}
        ${input('auth-password', 'password', 'password', 'password', isLogin ? 'current-password' : 'new-password')}
        ${!isLogin ? input('auth-password-confirm', 'password', 'passwordConfirm', 'passwordConfirm', 'new-password') : ''}
        ${submit(isLogin ? 'logInBtn' : 'createAccountBtn')}
      </div>
      ${isLogin ? `<button type="button" class="auth-link" data-action="auth-tab" data-val="forgot">${t('forgotPassword')}</button>` : ''}
      <div class="auth-footer">${t('authFooter')}</div>`;
  }
  return `
    <div class="auth-card" dir="${lang()==='fa'?'rtl':'ltr'}" role="dialog" aria-modal="true" aria-label="${t('loginSignup')}">
      <button type="button" class="auth-close" data-action="close-auth" aria-label="${t('closeBtn')}">${ICONS.close}</button>
      <div class="auth-logo"><img src="../assets/icons/logo.svg?v=tj9" alt=""></div>
      ${body}
    </div>`;
}

/* The password field: a show/hide button inside it, and on sign-up / a new
   password the three rules (passwordProblem) ticked off while typing,
   instead of only failing after "Create account". Added to the field once
   it's on the page (renderAuth keeps the same field while the HTML stays). */
function enhancePasswordField(id, showRules){
  const inp = document.getElementById(id);
  if(!inp || inp.dataset.enhanced) return;
  inp.dataset.enhanced = '1';
  const field = inp.closest('.field');
  const control = document.createElement('div');
  control.className = 'pw-field';
  inp.before(control);
  const eye = document.createElement('button');
  eye.type = 'button';
  eye.className = 'pw-eye';
  eye.setAttribute('aria-controls', id);
  eye.innerHTML = `
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"
      stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <g class="pw-eye-closed">
        <path d="M3 8c2.4 3.2 5.4 5 9 5s6.6-1.8 9-5M6.5 11.4l-2 2.4m7.5-.8v3m5.5-4.6 2 2.4"/>
      </g>
      <g class="pw-eye-open">
        <path d="M2.5 12s3.2-5.5 9.5-5.5 9.5 5.5 9.5 5.5-3.2 5.5-9.5 5.5S2.5 12 2.5 12Z"/>
        <circle cx="12" cy="12" r="2.4"/>
      </g>
    </svg>`;
  const paintEye = () => {
    const shown = inp.type === 'text';
    eye.setAttribute('aria-label', t(shown ? 'hidePassword' : 'showPassword'));
    eye.setAttribute('aria-pressed', String(shown));
  };
  paintEye();
  eye.addEventListener('click', () => { inp.type = inp.type === 'password' ? 'text' : 'password'; paintEye(); inp.focus(); });
  inp.addEventListener('input', () => {
    if(!inp.value && inp.type === 'text'){
      inp.type = 'password';
      paintEye();
    }
  });
  control.append(inp, eye);
  if(!showRules) return;
  const rules = document.createElement('ul');
  rules.className = 'pw-rules';
  rules.setAttribute('aria-live', 'polite');
  const RULES = [
    ['pwRuleLength', pw => [...pw].length >= MIN_PASSWORD],
    ['pwRuleLetter', pw => /\p{L}/u.test(pw)],
    ['pwRuleOther', pw => /[^\p{L}]/u.test(pw)],
  ];
  const paint = () => {
    rules.innerHTML = RULES.map(([k, ok]) => `<li class="${ok(inp.value) ? 'ok' : ''}">${ok(inp.value) ? '✓' : '○'} ${t(k)}</li>`).join('');
  };
  paint();
  inp.addEventListener('input', paint);
  field.after(rules);
}

function wireAuthInteractivity(){
  const bind = (id, field) => {
    const input = document.getElementById(id);
    if(!input) return;
    input.value = authDraft[field];
    input.addEventListener('input', () => { authDraft[field] = input.value; });
  };
  bind('auth-identifier', 'identifier');
  bind('auth-username', 'username');
  bind('auth-email', 'email');
  bind('auth-password', 'password');
  bind('auth-password-confirm', 'passwordConfirm');
  enhancePasswordField('auth-password', state.authTab === 'signup' || state.authTab === 'reset');
  enhancePasswordField('auth-password-confirm', false);
  const code = document.getElementById('auth-code');
  code?.addEventListener('input', () => {
    const clean = cleanCode(code.value);
    if(code.value !== clean) code.value = clean;
    authCode = clean;
    // All six typed (or pasted): confirm without another tap.
    if(clean.length === 6 && !authBusy) submitAuth();
  });
  document.querySelectorAll('#auth-screen input').forEach(inp => inp.addEventListener('keydown', e => {
    if(e.key === 'Enter') document.querySelector('#auth-screen [data-action="auth-submit"]')?.click();
  }));
}

function renderAuth(){
  const el = document.getElementById('auth-screen');
  // Re-rendering the form while someone types would steal their focus
  // and caret; only rebuild when something visible changed.
  const html = state.authOpen ? renderAuthScreen() : '';
  if(el.dataset.html !== html){
    const focused = document.activeElement?.id;
    el.innerHTML = html;
    el.dataset.html = html;
    wireAuthInteractivity();
    if(focused) document.getElementById(focused)?.focus();
  }
  el.classList.toggle('hidden', !state.authOpen || state.booting || !!state.bootError);
}

async function submitAuth(){
  if(authBusy) return;
  authErrors.general = '';
  authNotice = '';
  if(!validateAuth()){ renderAuth(); return; }
  const tab = state.authTab;
  const email = authDraft.email.trim(), password = authDraft.password;
  authBusy = true;
  renderAuth();
  try{
    if(tab === 'forgot'){
      await Cloud.forgotPassword(email);
      authCodeEmail = email; authCode = '';
      state.authTab = 'forgot-code';
      authNotice = t('resetLinkSent');
      startResendWait();
    } else if(tab === 'forgot-code'){
      authResetToken = await Cloud.checkResetCode(authCodeEmail, cleanCode(authCode));
      authCode = ''; authDraft.password = '';
      state.authTab = 'reset';
    } else if(tab === 'verify-code'){
      await Cloud.verifyEmailCode(authCodeEmail, cleanCode(authCode));
      authCode = '';
      await enterSignedIn();
    } else if(tab === 'reset'){
      await Cloud.resetPassword(authResetToken, password);
      authResetToken = null;
      state.authTab = 'login';
      authDraft.password = '';
      authNotice = t('passwordChanged');
    } else {
      if(tab === 'login'){
        const identifier = authDraft.identifier.trim().toLowerCase();
        try{ await Cloud.signIn(identifier, password); }
        catch(err){
          // Email not confirmed yet: the server just sent a code.
          if(err && err.code === 'email_not_verified'){ goVerifyCode(err.body?.email || identifier); return; }
          throw err;
        }
        await enterSignedIn();
      } else {
        const r = await Cloud.signUp({ email, password, username: authDraft.username.trim().toLowerCase() });
        if(r && r.verify_required){ goVerifyCode(r.email || email); return; }
        await enterSignedIn();
      }
    }
  }catch(err){
    // Field rules the server rejected (PHP: fields, Django: detail).
    const fields = err && (err.body?.fields || err.body?.detail);
    const fieldMsg = tab === 'login' ? { username:'loginIdentifierInvalid', email:'loginIdentifierInvalid' } : { username:'usernameInvalid', email:'emailInvalid' };
    const hits = fields && typeof fields === 'object' ? Object.keys(fieldMsg).filter(k => fields[k]) : [];
    if(hits.length && err.code !== 'weak_password') hits.forEach(k => { authErrors[tab === 'login' ? 'identifier' : k] = t(fieldMsg[k]); });
    else authErrors.general = authErrorMessage(err);
  }finally{
    authBusy = false;
    render();
  }
}

/* The code to confirm `email` is on its way: ask for it. */
function goVerifyCode(email){
  authCodeEmail = email; authCode = '';
  setAuthTab('verify-code');
  authNotice = t('verifyCodeSent');
  startResendWait();
  setTimeout(() => document.getElementById('auth-code')?.focus(), 80);
}

/* After any successful sign-in: load the account and leave guest mode. */
async function enterSignedIn(){
  GoogleCalendar.clear();
  await loadFromCloud();
  state.guest = false;
  GoogleCalendar.check();
  state.authOpen = false;
  state.authScreen = false;
  state.menuPanelOpen = false;
  state.menuSubView = null;
  authDraft = { ...EMPTY_AUTH_DRAFT };
  authErrors = { ...EMPTY_AUTH_ERRORS };
  render();
  acceptPendingInvite(); // opened a friend's invite link before signing in (app.js)
  FriendActivity.refresh(); loadGroups().then(joinPendingGroup); // ... or a group's link (js/core/groups.js)
  loadSharedPeriods();
  startReminders();
  refreshContactUnread();
  welcomeChain(); // app.js
}

/* Shown while boot() is checking a saved session against the backend
   (skeleton) or when that check failed for a reason other than the
   session actually being invalid (error + retry) — see boot(). */
function renderBootSkeleton(){
  const dayCells = Array.from({length:7}, () => `<div class="skel-block" style="aspect-ratio:1;"></div>`).join('');
  const rows = Array.from({length:4}, () => `<div class="skel-block" style="height:52px; border-radius:16px; margin-bottom:8px;"></div>`).join('');
  return `
    <div class="skel-block" style="height:20px; width:120px; border-radius:8px; margin-bottom:14px;"></div>
    <div style="display:grid; grid-template-columns:repeat(7,1fr); gap:4px; margin-bottom:16px;">${dayCells}</div>
    <div class="skel-block" style="height:74px; border-radius:18px; margin-bottom:18px;"></div>
    ${rows}
  `;
}

/* state.bootError: 'offline' (no connection) or 'server' (5xx/timeout).
   Illustrated screens live in components/app-error. */
function renderBootError(){
  return renderErrorScreen(state.bootError === 'offline' ? 'offline' : 'server',
    `<button type="button" class="btn btn-primary" data-action="retry-boot">${t('retryBtn')}</button>`);
}

function renderBootScreen(){
  const el = document.getElementById('boot-screen');
  if(!el) return;
  const visible = !!(state.booting || state.bootError);
  el.classList.toggle('hidden', !visible);
  el.inert = !visible;
  el.setAttribute('aria-hidden', String(!visible));
  if(!visible){ updateRenderedContent(el, ''); return; }
  updateRenderedContent(el, state.bootError ? renderBootError() : renderBootSkeleton());
  if(state.bootError){
    el.removeAttribute('role');
    el.removeAttribute('aria-label');
    el.removeAttribute('aria-busy');
  }else{
    el.setAttribute('role', 'status');
    el.setAttribute('aria-label', t('dashState_loading'));
    el.setAttribute('aria-busy', 'true');
  }
}
