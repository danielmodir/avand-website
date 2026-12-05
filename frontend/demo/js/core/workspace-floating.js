/* Keep the active desk's create action reachable below an expanded calendar. */
function updateFloatingDeskAdd(){
  const device = document.getElementById('device');
  if(!device) return;
  const old = document.getElementById('workspace-floating-actions');
  const menu = document.querySelector('.finance-entry-options');
  if(menu && old?.contains(menu)) document.querySelector('.finance-entry-actions')?.appendChild(menu);
  old?.remove();
  device.classList.remove('has-floating-desk-add');
  if(innerWidth >= 960 || state.calDensity === 'compact' || state.menuPanelOpen || state.calFull || state.deskFull) return;
  const key = deskKeys()[state.activeDesktopIndex || 0];
  const type = {planning:'task',habitsDesktop:'habit',occasionsDesktop:'event'}[key];
  if(!type && key !== 'financeDesktop') return;
  const selector = type ? `.planning-add-task[data-type="${type}"]` : '[data-action="finance-new-entry"]';
  const source = document.querySelector('.desktop-pane ' + selector);
  if(!source) return;
  const wrap = document.createElement('div');
  wrap.id = 'workspace-floating-actions'; wrap.className = 'workspace-floating-actions';
  wrap.appendChild(source.cloneNode(true));
  if(key === 'financeDesktop' && menu) wrap.appendChild(menu);
  device.appendChild(wrap);
  const workspaceButton=document.getElementById('fab-add')?.getBoundingClientRect();
  if(workspaceButton){
    wrap.style.right=(innerWidth-workspaceButton.right)+'px';
    wrap.style.bottom=(innerHeight-workspaceButton.top+8)+'px';
  }
  device.classList.add('has-floating-desk-add');
}
window.addEventListener('resize',updateFloatingDeskAdd);
