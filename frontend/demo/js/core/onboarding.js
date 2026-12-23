/* ============ INSTALL THE WEB APP (PWA) ============
   The browser's own "install" offer is kept for later and only offered
   once the person has made something (a task, habit or event), never in
   the Android app or when already installed; "not now" is remembered. */
let installEvent = null;
const INSTALL_KEY = 'toojibee-install-dismissed';
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvent = e; });
window.addEventListener('appinstalled', () => { installEvent = null; });
function installReady(){ return !!installEvent && !androidApp; }
function promptInstall(){
  if(!installEvent) return;
  installEvent.prompt();
  installEvent.userChoice.finally(() => { installEvent = null; document.getElementById('install-bar')?.remove(); });
}
function maybeOfferInstall(){
  if(!installReady() || tour || document.getElementById('install-bar')) return;
  if(!(state.tasks.length + state.habits.length + state.events.length)) return;
  try{ if(localStorage.getItem(INSTALL_KEY)) return; }catch(e){ return; }
  const bar = document.createElement('div');
  bar.id = 'install-bar'; bar.className = 'install-bar'; bar.setAttribute('role', 'status');
  bar.innerHTML = `<span>${t('pwaOffer')}</span><button type="button" class="btn btn-primary btn-small">${t('pwaInstall')}</button><button type="button" class="icon-btn-sm" aria-label="${t('closeBtn')}">${ICONS.close}</button>`;
  bar.querySelector('.btn').addEventListener('click', promptInstall);
  bar.querySelector('.icon-btn-sm').addEventListener('click', () => { try{ localStorage.setItem(INSTALL_KEY, '1'); }catch(e){} bar.remove(); });
  document.getElementById('device').appendChild(bar);
}
/* Optional first-entry preferences are private account settings. */
const SETUP_DESKS={occasions:'occasionsEnabled',planning:'planningDeskEnabled',habits:'habitsDeskEnabled',finance:'financeDeskEnabled',university:'universityDeskEnabled',period:'periodDeskEnabled'};
const SETUP_REFERRALS=['telegram','instagram','friends','sms','google','other'];
let profileSetup=null;
const setupDismissed=new Set();

function profileSetupWatch(){
  if(profileSetup) return true;
  if(!tourReady() || state.guest || state.popupOpen || state.menuPanelOpen || tour || state.settings.prefs?.setupCompleted || (!REAL_LOGIN_DISABLED && !Cloud.hasSession())) return false;
  const owner=tourOwner();
  if(setupDismissed.has(owner)) return false;
  openProfileSetup(owner);
  return true;
}
function closeProfileSetup(){
  if(!profileSetup || profileSetup.saving) return;
  const {dialog,owner}=profileSetup;
  setupDismissed.add(owner);
  profileSetup=null;
  dialog.close();
  dialog.remove();
  queueBackSync();
  tourWatch();
}
function resetProfileSetup(){
  profileSetup?.dialog.remove();
  profileSetup=null;
}
function openProfileSetup(owner){
  const copy=STRINGS[lang()].profileSetup;
  const dialog=document.createElement('dialog');
  dialog.className='tour-card profile-setup';
  dialog.dir=lang()==='fa'?'rtl':'ltr';
  dialog.setAttribute('aria-labelledby','profile-setup-title');
  const existingAge=state.settings.prefs?.setupAge || '';
  const choices=Object.keys(SETUP_DESKS).filter(key=>key!=='university'||UNIVERSITY_DESK_AVAILABLE);
  dialog.innerHTML=`
    <form>
      <h2 id="profile-setup-title">${copy.title}</h2><p>${copy.intro}</p>
      <label>${copy.referral}<select name="referral"><option value="">${copy.noAnswer}</option>${SETUP_REFERRALS.map(key=>`<option value="${key}">${copy.referrals[key]}</option>`).join('')}</select></label>
      <div class="profile-setup-pair">
        <label>${copy.age}<input name="age" inputmode="numeric" maxlength="3" value="${escapeAttr(existingAge)}"></label>
        <label>${t('gender')}<select name="gender" ${state.profile.gender?'disabled':''}>
          <option value="">${copy.noAnswer}</option>${['female','male'].map(key=>`<option value="${key}" ${state.profile.gender===key?'selected':''}>${t(key)}</option>`).join('')}
        </select></label>
      </div>
      ${state.profile.gender?'':`<small>${copy.genderHint}</small>`}
      <fieldset><legend>${copy.goals}</legend><div class="profile-setup-choices">
        ${choices.map(key=>`<label><input type="checkbox" name="goal" value="${key}">${copy.desks[key]}</label>`).join('')}
      </div></fieldset>
      <p class="profile-setup-error" role="alert" hidden></p>
      <div class="tour-actions"><button type="button" class="tour-skip" data-setup-skip>${copy.skip}</button><button type="submit" class="btn btn-primary">${t('saveChanges')}</button></div>
    </form>`;
  profileSetup={dialog,owner,saving:false};
  dialog.addEventListener('cancel',e=>{e.preventDefault();if(!profileSetup?.saving)dialog.querySelector('[data-setup-skip]').click();});
  dialog.querySelector('[data-setup-skip]').onclick=()=>saveProfileSetup(null);
  dialog.querySelector('form').onsubmit=e=>{e.preventDefault();saveProfileSetup(new FormData(e.currentTarget));};
  document.getElementById('device').appendChild(dialog);
  dialog.showModal();
  queueBackSync();
}
async function saveProfileSetup(form){
  const setup=profileSetup;
  if(!setup || setup.saving || setup.owner!==tourOwner()) return;
  const {dialog}=setup, alert=dialog.querySelector('[role=alert]');
  const age=(form?.get('age')||'').trim().replace(/[۰-۹٠-٩]/g,d=>String('۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩'.indexOf(d)%10));
  if(age && (!/^\d{1,3}$/.test(age)||Number(age)<1||Number(age)>110)){
    alert.textContent=STRINGS[lang()].profileSetup.ageError;alert.hidden=false;return;
  }
  setup.saving=true;
  const buttons=[...dialog.querySelectorAll('button')];
  buttons.forEach(button=>button.disabled=true);
  const oldPrefs=state.settings.prefs, gender=state.profile.gender;
  const nextGender=form?.get('gender');
  try {
    if(!gender && ['female','male'].includes(nextGender)){
      if(!REAL_LOGIN_DISABLED) await Cloud.saveProfile({...state.profile,gender:nextGender});
      if(setup!==profileSetup || setup.owner!==tourOwner()) return;
      state.profile.gender=nextGender;
    }
    const referral=form?.get('referral');
    const goals=[...new Set(form?.getAll('goal')||[])].filter(key=>Object.prototype.hasOwnProperty.call(SETUP_DESKS,key));
    const prefs={...state.settings.prefs,setupCompleted:true};
    if(SETUP_REFERRALS.includes(referral)) prefs.setupReferral=referral;
    if(age) prefs.setupAge=String(Number(age));
    if(goals.length){
      prefs.setupGoals=goals.join(',');
      for(const [key,prefKey] of Object.entries(SETUP_DESKS)) prefs[prefKey]=goals.includes(key);
    }
    state.settings.prefs=prefs;
    if(REAL_LOGIN_DISABLED){
      if(!saveLocalData()) throw new Error('save_failed');
    }else await Cloud.saveSettings(state.settings);
    if(setup!==profileSetup || setup.owner!==tourOwner()) return;
    setup.saving=false;
    closeProfileSetup();
    render();
  }catch{
    if(setup!==profileSetup || setup.owner!==tourOwner()) return;
    state.settings.prefs=oldPrefs;
    if(REAL_LOGIN_DISABLED) state.profile.gender=gender;
    setup.saving=false;
    if(!form){closeProfileSetup();return;}
    buttons.forEach(button=>button.disabled=false);
    alert.textContent=t('saveFailed');alert.hidden=false;
  }
}
function profileSetupBack(){if(profileSetup&&!profileSetup.saving)saveProfileSetup(null);}
