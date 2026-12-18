/* Owner-approved display choices. Source records remain in their original desks. */
const ITEM_STICKERS = ['cake','book','star','heart','gift','work','music','leaf'];
const STICKER_PATHS = {
 cake:'M4 13h16v8H4zM6 9h12v4H6zM8 5h2v4H8zM14 5h2v4h-2zM9 1l2 3H7zm6 0 2 3h-4z',
 heart:'M12 21 3 12C-3 5 6-1 12 6c6-7 15-1 9 6z',
 gift:'M3 10h18v4H3zm2 5h6v7H5zm8 0h6v7h-6zM12 9C-1 9 4-4 12 5c8-9 13 4 0 4zm-2-2C7 2 4 6 10 7zm4 0c6-1 3-5 0 0z',
 work:'M8 3h8v4h5v14H3V7h5zm2 2v2h4V5zM5 9v4h14V9zm0 6v4h14v-4z',
 music:'M10 3v13a4 4 0 1 1-2-3V5l13-3v12a4 4 0 1 1-2-3V5z',
 leaf:'M21 2C5 1-2 12 8 19l9-10-7 12C20 22 24 11 21 2z'
};
function itemStickerHtml(item){
 const id=item?.sticker;if(!ITEM_STICKERS.includes(id))return '';
 const svg=ICONS[id]||`<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="${STICKER_PATHS[id]}"/></svg>`;
 return `<span class="item-sticker" aria-hidden="true">${svg}</span>`;
}
function itemPriorityColor(item,kind='task'){
 if(!pref('itemPriorityColors'))return `var(--${kind}-color)`;
 return ['var(--error)','var(--warning)','var(--info)','var(--text-muted)'][Math.max(1,Math.min(4,Number(item?.priority)||4))-1];
}
function itemPriorityCss(item,kind){
 if(!pref('itemPriorityColors'))return '';
 const index=Math.max(1,Math.min(4,Number(item?.priority)||4))-1;
 return `--${kind}-color:${itemPriorityColor(item,kind)};--${kind}-on:${['var(--on-error)','var(--on-warning)','var(--on-info)','var(--text-inverse)'][index]}`;
}
const ITEM_STICKER_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="M14 3H6a3 3 0 0 0-3 3v12a3 3 0 0 0 3 3h7l8-8V6a3 3 0 0 0-3-3z"/><path d="M13 21v-5a3 3 0 0 1 3-3h5"/><path d="M8 8h.01M14 8h.01M8 12q2 2 4 0" stroke-linecap="round"/></svg>';
function itemStickerOptionsHtml(){
  return `<div class="item-sticker-options" role="group" aria-label="${t('itemSticker')}"><button type="button" data-item-sticker="" aria-pressed="${!formDraft.sticker}">${t('itemNoSticker')}</button>${ITEM_STICKERS.map(id=>`<button type="button" data-item-sticker="${id}" aria-label="${t('sticker_'+id)}" aria-pressed="${formDraft.sticker===id}">${itemStickerHtml({sticker:id})}</button>`).join('')}</div>`;
}
function itemCustomizationHtml(type){
 return `<details class="item-customization" ${formDraft.customizationOpen?'open':''}><summary>${t('itemCustomize')}${ICONS.chevronDown}</summary><div class="item-customization-body">${type==='event'?eventColorRow():`<label class="item-priority-label" for="f-priority">${t('itemPriority')}</label><select class="pop-field" id="f-priority">${[1,2,3,4].map(n=>`<option value="${n}" ${formDraft.priority===n?'selected':''}>${t('itemPriority'+n)}</option>`).join('')}</select>`}</div></details>`;
}
function calendarItemRings(tasks,events){
 const rows=tasks.map(item=>({item,color:itemPriorityColor(item)})).concat(events.map(item=>({item,color:eventColor(item)||'var(--event-color)'})));
 if(!rows.length)return '';
 // Every record has its own ring, including on crowded days. Scale stroke/spacing together.
 const step=Math.min(3,19/rows.length),stroke=Math.min(1.6,step*.65);
 return `<svg class="calendar-item-rings" viewBox="0 0 48 48" aria-hidden="true">${rows.map((row,i)=>`<circle cx="24" cy="24" r="${22-i*step}" fill="none" stroke="${row.color}" stroke-width="${stroke}"/>`).join('')}</svg>`;
}
const PERSONALIZATION_PREFS = [
 ['calendarItemRings','prefCalendarRings'],['calendarSecondaryDates','prefSecondaryDates'],
 ['itemPriorityColors','prefPriorityColors'],['eventRightBorder','prefEventBorder'],
 ['profileAsDesk','prefProfileDesk'],['collapsibleSections','prefCollapsible'],
 ['installmentRing','prefInstallmentRing'],['widgetSourceTitles','prefWidgetTitles']
];
function personalizationSettingsHtml(){
 return `<div class="settings-section"><h3>${t('itemCustomize')}</h3>${PERSONALIZATION_PREFS.map(([key,label])=>`<div class="settings-row"><span class="lbl">${t(label)}</span><button type="button" class="switch ${pref(key)?'on':''}" data-action="toggle-pref" data-key="${key}" role="switch" aria-checked="${!!pref(key)}" aria-label="${t(label)}"><span class="knob"></span></button></div>`).join('')}</div>`;
}
function applyPersonalization(){
 const dev=document.getElementById('device');if(!dev)return;
 dev.classList.toggle('use-calendar-rings',!!pref('calendarItemRings'));
 dev.classList.toggle('use-event-right-border',!!pref('eventRightBorder'));
 dev.classList.toggle('use-installment-ring',!!pref('installmentRing'));
 decorateMoneyUnits(dev);
 if(!pref('collapsibleSections')){
  dev.querySelectorAll('[data-owner-section-hidden]').forEach(el=>{el.hidden=false;delete el.dataset.ownerSectionHidden;});
  dev.querySelectorAll('[data-owner-disclosure]').forEach(el=>el.remove());return;
 }
 // Existing interactive disclosure headings keep their own state and behavior.
 dev.querySelectorAll('.section-title').forEach((heading,index)=>{
  if(heading.querySelector('button,.section-toggle')||heading.closest('.popup,.dashboard-library'))return;
  const section=heading.parentElement;
  const content=[];let next=heading.nextElementSibling;
  while(next&&!next.matches('.section-title')){content.push(next);next=next.nextElementSibling;}
  if(!content.length)return;
  const key=(section.dataset.desk||section.className)+'|'+heading.textContent.trim().replace(/[0-9۰-۹]/g,'')+'|'+index;
  const button=document.createElement('button');button.type='button';button.className='section-toggle';button.dataset.ownerDisclosure='1';
  button.innerHTML=ICONS.chevronDown;button.setAttribute('aria-label',heading.textContent.trim());
  const closed=!!state.personalizationCollapsed?.[key];
  button.setAttribute('aria-expanded',String(!closed));button.classList.toggle('open',!closed);
  const hide=el=>{if(!el.hidden){el.dataset.ownerSectionHidden='1';el.hidden=true;}};
  const show=el=>{if(el.dataset.ownerSectionHidden){el.hidden=false;delete el.dataset.ownerSectionHidden;}};
  content.forEach(el=>{if(closed)hide(el);else show(el);});
  button.onclick=()=>{const collapse=button.getAttribute('aria-expanded')==='true';state.personalizationCollapsed=state.personalizationCollapsed||{};state.personalizationCollapsed[key]=collapse;button.setAttribute('aria-expanded',String(!collapse));button.classList.toggle('open',!collapse);content.forEach(el=>{if(collapse){if(el.animate&&!matchMedia('(prefers-reduced-motion: reduce)').matches){el.animate([{opacity:1,transform:'translateY(0)'},{opacity:0,transform:'translateY(-6px)'}],{duration:140}).finished.then(()=>{if(button.getAttribute('aria-expanded')==='false')hide(el);}).catch(()=>{});}else hide(el);}else{show(el);if(el.animate&&!matchMedia('(prefers-reduced-motion: reduce)').matches)el.animate([{opacity:0,transform:'translateY(-6px)'},{opacity:1,transform:'translateY(0)'}],{duration:180});}});};
  heading.appendChild(button);
 });
}
function decorateMoneyUnits(root){
 const unit=t(pref('financeInRial')?'financeRial':'financeToman');
 root.querySelectorAll('.finance-balance-line strong,.finance-debt-capsule summary strong,.finance-account b,.dashboard-wallet-accounts b,.finance-debt-people b').forEach(el=>{
  if(el.querySelector('.finance-money-unit'))return;
  const value=el.textContent;if(!value.endsWith(' '+unit))return;
  el.textContent=value.slice(0,-unit.length);const label=document.createElement('small');label.className='finance-money-unit';label.textContent=unit;el.appendChild(label);
 });
}
function toggleItemSectionWithMotion(key,button){
 const heading=button.closest('.section-title'),nodes=[];
 for(let el=heading?.nextElementSibling;el&&!el.matches('.section-title');el=el.nextElementSibling)if(!el.hidden)nodes.push(el);
 const closed=!state.sectionCollapsed[key];state.sectionCollapsed[key]=closed;
 const motion=!matchMedia('(prefers-reduced-motion: reduce)').matches;
 if(closed&&motion&&nodes.some(el=>el.animate)){
  button.disabled=true;
  Promise.all(nodes.map(el=>el.animate?el.animate([{height:el.getBoundingClientRect().height+'px',opacity:1,overflow:'hidden'},{height:'0px',opacity:0,overflow:'hidden'}],{duration:160,easing:'ease-in',fill:'forwards'}).finished.catch(()=>{}):Promise.resolve())).then(()=>render());
 }else{
  render();
  if(motion&&!closed)document.querySelectorAll(`[data-action="toggle-section"][data-section="${key}"]`).forEach(toggle=>{
   for(let el=toggle.closest('.section-title')?.nextElementSibling;el&&!el.matches('.section-title');el=el.nextElementSibling)if(!el.hidden&&el.animate)el.animate([{opacity:0,transform:'translateY(-6px)'},{opacity:1,transform:'translateY(0)'}],{duration:180});
  });
 }
}
