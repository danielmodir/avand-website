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

function unansweredProfileQuestions(){
  const prefs=state.settings.prefs;
  return [
    !state.profile.gender && 'gender',
    !state.profile.dob && 'birthDate',
    !SETUP_REFERRALS.includes(prefs?.setupReferral) && 'referral',
    !(typeof prefs?.setupGoals==='string' && prefs.setupGoals.split(',').some(key=>
      Object.prototype.hasOwnProperty.call(SETUP_DESKS,key))) && 'goals',
  ].filter(Boolean);
}

function profileSetupNeeded(){
  if(state.guest || setupDismissed.has(tourOwner())) return false;
  return REAL_LOGIN_DISABLED ? !state.settings.prefs?.setupCompleted
    : Cloud.hasSession() && unansweredProfileQuestions().length>0;
}

function profileSetupWatch(){
  if(profileSetup) return true;
  if(!tourReady() || state.popupOpen || state.menuPanelOpen || tour || !profileSetupNeeded()) return false;
  const owner=tourOwner();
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
  render();
  tourWatch(true);
  if(typeof welcomeChain==='function') welcomeChain();
}
function resetProfileSetup(){
  if(profileSetup?.dialog.contains(document.getElementById('date-picker'))) closeDatePicker();
  profileSetup?.dialog.remove();
  profileSetup=null;
  setupDismissed.clear();
}
function openProfileSetup(owner){
  const copy=STRINGS[lang()].profileSetup;
  const dialog=document.createElement('dialog');
  dialog.className='profile-setup';
  dialog.dir=lang()==='fa'?'rtl':'ltr';
  dialog.setAttribute('aria-labelledby','profile-setup-title');
  const birthDate=state.profile.dob || '';
  const choices=Object.keys(SETUP_DESKS).filter(key=>key!=='university'||UNIVERSITY_DESK_AVAILABLE);
  const unanswered=unansweredProfileQuestions();
  const questions=[
    ['gender',t('gender'),`<input type="hidden" name="gender" value="${escapeAttr(state.profile.gender || '')}">
      <div class="profile-setup-choices profile-setup-gender" role="group" aria-labelledby="profile-setup-question">
        ${['female','male'].map(key=>`<button type="button" class="setup-choice" data-setup-gender="${key}" aria-pressed="${state.profile.gender===key}" ${state.profile.gender?'disabled':''}>${t(key)}</button>`).join('')}
      </div>${state.profile.gender?'':`<small>${copy.genderHint}</small>`}`],
    ['birthDate',t('dateOfBirth'),`<input type="hidden" name="birthDate" value="${escapeAttr(birthDate)}">
      <button type="button" class="setup-choice setup-date" data-setup-birth>${dobLabel({dob:birthDate})}</button>`],
    ['referral',copy.referral,`<select class="settings-select" name="referral" aria-labelledby="profile-setup-question"><option value="" selected hidden>${copy.chooseReferral}</option>${SETUP_REFERRALS.map(key=>`<option value="${key}">${copy.referrals[key]}</option>`).join('')}</select>`],
    ['goals',copy.goals,`<div class="profile-setup-choices" role="group" aria-labelledby="profile-setup-question">
      ${choices.map(key=>`<button type="button" class="setup-choice" data-setup-goal="${key}" aria-pressed="false">${copy.desks[key]}</button>`).join('')}
    </div>`],
  ].filter(([key])=>REAL_LOGIN_DISABLED || unanswered.includes(key));
  if(!questions.length) return;
  dialog.innerHTML=`
    <form>
      <div class="profile-setup-heading"><span id="profile-setup-title">${copy.title}</span><span data-setup-count aria-live="polite"></span></div>
      <div class="profile-setup-progress" role="progressbar" aria-valuemin="0" aria-valuemax="${questions.length}" aria-labelledby="profile-setup-title"><span></span></div>
      <div class="profile-setup-body">
        <h2 id="profile-setup-question" tabindex="-1"></h2>
        <p data-setup-intro>${copy.intro}</p>
        ${questions.map(([key,,control])=>`<div class="profile-setup-step" data-setup-question="${key}" hidden>${control}</div>`).join('')}
        <p class="profile-setup-error" role="alert" hidden></p>
      </div>
      <div class="tour-actions"><button type="submit" class="btn btn-primary"></button><button type="button" class="btn btn-outline" data-setup-back hidden>${t('tourBack')}</button><button type="button" class="tour-skip" data-setup-skip>${copy.skip}</button></div>
    </form>`;
  const steps=[...dialog.querySelectorAll('.profile-setup-step')];
  const question=dialog.querySelector('#profile-setup-question');
  const submit=dialog.querySelector('[type=submit]');
  const back=dialog.querySelector('[data-setup-back]');
  const alert=dialog.querySelector('[role=alert]');
  const progress=dialog.querySelector('.profile-setup-progress');
  const motion=window.matchMedia('(prefers-reduced-motion: reduce)');
  const setup={dialog,owner,saving:false,step:-1};
  let stepAnimations=[];
  function showStep(index){
    if(dialog.contains(tjMenuOwner)) closeTjMenu();
    const previous=setup.step;
    setup.step=index;
    steps.forEach((step,i)=>{step.hidden=i!==index;});
    question.textContent=questions[index][1];
    progress.setAttribute('aria-valuenow',String(index+1));
    progress.style.setProperty('--setup-progress',String((index+1)/steps.length));
    dialog.querySelector('[data-setup-count]').textContent=copy.step.replace('{current}',dig(index+1)).replace('{total}',dig(steps.length));
    dialog.querySelector('[data-setup-intro]').hidden=index!==0;
    back.hidden=index===0;
    submit.textContent=t(index===steps.length-1?'saveChanges':'tourNext');
    alert.hidden=true;
    question.focus({preventScroll:true});
    stepAnimations.forEach(animation=>animation.cancel());
    stepAnimations=[];
    if(!motion.matches && typeof question.animate==='function'){
      const direction=(index<previous?-1:1)*(dialog.dir==='rtl'?-1:1);
      const intro=dialog.querySelector('[data-setup-intro]');
      [question,...(intro.hidden?[]:[intro]),steps[index]].forEach((el,i)=>{
        stepAnimations.push(el.animate([
          {opacity:.25,transform:`translate(${direction*24}px, 9px)`},
          {opacity:1,transform:'none'},
        ],{duration:320,delay:i*55,easing:'cubic-bezier(.2,.8,.2,1)',fill:'backwards'}));
      });
    }
  }
  setup.showStep=showStep;
  profileSetup=setup;
  dialog.addEventListener('cancel',e=>{e.preventDefault();profileSetupBack();});
  const formEl=dialog.querySelector('form');
  setup.answers=()=>{
    const answers=new FormData(formEl);
    dialog.querySelectorAll('[data-setup-goal][aria-pressed=true]').forEach(button=>answers.append('goal',button.dataset.setupGoal));
    return answers;
  };
  dialog.querySelector('[data-setup-skip]').onclick=()=>saveProfileSetup(setup.answers(),true);
  back.onclick=()=>showStep(setup.step-1);
  const birthButton=dialog.querySelector('[data-setup-birth]');
  const birthInput=dialog.querySelector('[name=birthDate]');
  if(birthButton) birthButton.onclick=()=>openDatePicker({
    host:dialog, title:t('dateOfBirth'), value:birthInput.value, view:birthInput.value?'days':'years',
    min:dateYearsAgo(110), max:dateYearsAgo(9),
    onPick(value){
      birthInput.value=value;
      birthButton.innerHTML=dobLabel({dob:value});
      birthButton.focus({preventScroll:true});
    },
  });
  const genderButtons=dialog.querySelectorAll('[data-setup-gender]');
  const genderInput=dialog.querySelector('[name=gender]');
  genderButtons.forEach(button=>{
    button.onclick=()=>{
      const selected=button.dataset.setupGender;
      genderInput.value=genderInput.value===selected?'':selected;
      genderButtons.forEach(choice=>choice.setAttribute('aria-pressed',String(choice.dataset.setupGender===genderInput.value)));
    };
  });
  const goalButtons=dialog.querySelectorAll('[data-setup-goal]');
  goalButtons.forEach(button=>{
    button.onclick=()=>button.setAttribute('aria-pressed',String(button.getAttribute('aria-pressed')!=='true'));
  });
  formEl.onsubmit=e=>{
    e.preventDefault();
    if(setup.step<steps.length-1) showStep(setup.step+1);
    else saveProfileSetup(setup.answers());
  };
  document.getElementById('device').appendChild(dialog);
  dialog.showModal();
  trackEvent('setup_open');
  showStep(0);
  queueBackSync();
}
async function saveProfileSetup(form, skipped=!form){
  const setup=profileSetup;
  if(!setup || setup.saving || setup.owner!==tourOwner()) return;
  const {dialog}=setup, alert=dialog.querySelector('[role=alert]');
  setup.saving=true;
  if(dialog.contains(tjMenuOwner)) closeTjMenu();
  const buttons=[...dialog.querySelectorAll('button:not(:disabled)')];
  buttons.forEach(button=>button.disabled=true);
  const oldPrefs=state.settings.prefs, {gender,dob}=state.profile;
  const nextGender=form?.get('gender'), nextBirth=form?.get('birthDate');
  const profileAnswers={};
  if(!gender && ['female','male'].includes(nextGender)) profileAnswers.gender=nextGender;
  if(nextBirth && nextBirth!==dob) profileAnswers.dob=nextBirth;
  try {
    if(Object.keys(profileAnswers).length){
      if(!REAL_LOGIN_DISABLED) await Cloud.saveProfile({...state.profile,...profileAnswers});
      if(setup!==profileSetup || setup.owner!==tourOwner()) return;
      Object.assign(state.profile,profileAnswers);
    }
    const referral=form?.get('referral');
    const goals=[...new Set(form?.getAll('goal')||[])].filter(key=>Object.prototype.hasOwnProperty.call(SETUP_DESKS,key));
    const prefs={...state.settings.prefs,setupCompleted:true};
    if(SETUP_REFERRALS.includes(referral)) prefs.setupReferral=referral;
    if(nextBirth) delete prefs.setupAge;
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
    trackEvent(skipped?'setup_skip':'setup_complete');
    closeProfileSetup();
  }catch{
    if(setup!==profileSetup || setup.owner!==tourOwner()) return;
    state.settings.prefs=oldPrefs;
    if(REAL_LOGIN_DISABLED) Object.assign(state.profile,{gender,dob});
    setup.saving=false;
    if(!form){closeProfileSetup();return;}
    buttons.forEach(button=>button.disabled=false);
    alert.textContent=t('saveFailed');alert.hidden=false;
  }
}
function profileSetupBack(){
  const setup=profileSetup;
  if(!setup || setup.saving) return;
  if(setup.step>0){
    setup.showStep(setup.step-1);
    queueBackSync();
  }else saveProfileSetup(setup.answers(),true);
}
