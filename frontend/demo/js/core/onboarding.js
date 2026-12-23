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
