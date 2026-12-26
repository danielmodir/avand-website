function attachSwipeToComplete(container){
  if(!container) return;
  container.querySelectorAll('.swipe-wrap').forEach(wrap => {
    const fg = wrap.querySelector('.item-card');
    if(!fg?.querySelector('.checkbox[data-action]') || fg.dataset.swipeBound) return;
    fg.dataset.swipeBound = '1';
    let startX=null, startY=null, dx=0, dragging=false, decided=false, isHorizontal=false, suppressClickUntil=0, resetTimer=0;
    fg.addEventListener('click', e => {
      if(Date.now() < suppressClickUntil){ e.preventDefault(); e.stopImmediatePropagation(); }
    }, true);
    fg.addEventListener('pointerdown', e => {
      if(e.button !== 0 || e.isPrimary === false || e.target.closest('button, input, .habit-tracker')) return;
      startX = e.clientX; startY = e.clientY; dx = 0; dragging = true; decided = false; isHorizontal = false;
      /* No stopPropagation() here (unconditional, like before) — that
         swallowed every pointerdown starting on a card, including the
         ones meant for #page-home's own pull-to-expand-calendar gesture
         (initHomeScrollExpand), which listens on the page itself and
         never saw them. Only stop it once a drag is confirmed
         horizontal, below. */
    });
    const bg = wrap.querySelector('.swipe-delete-bg');
    fg.addEventListener('pointermove', e => {
      if(!dragging || fg.classList.contains('workspace-dragging')) return;
      const ddx = e.clientX - startX;
      const ddy = e.clientY - startY;
      if(!decided && (Math.abs(ddx) > 6 || Math.abs(ddy) > 6)){
        decided = true;
        isHorizontal = ddx < -Math.abs(ddy);
        // The colored layer exists only during a real sideways swipe — a tap
        // or long press (which shrinks the card a little) never shows it.
        if(isHorizontal){
          clearTimeout(resetTimer);
          fg.style.transition='none';
          wrap.classList.add('swiping');
          fg.setPointerCapture?.(e.pointerId);
        }
      }
      if(!isHorizontal) return;
      e.stopPropagation();
      dx = Math.min(0, ddx);
      fg.style.transform = `translateX(${dx}px)`;
      if(bg){
        bg.innerHTML = `<span class="swipe-bg-icon">${ICONS.check}</span>`;
        bg.style.setProperty('--swipe-p', Math.min(1, -dx / 60).toFixed(2));
      }
    });
    const end = e => {
      if(!dragging) return;
      dragging = false;
      if(!isHorizontal)return;
      suppressClickUntil = Date.now() + 450;
      fg.style.transition = 'transform .22s ease';
      fg.style.transform = 'translateX(0)';
      if(e.type === 'pointerup' && isHorizontal && dx < -60){
        const cb = fg.querySelector('.checkbox[data-action]');
        if(cb) applyQuicksetState(cb, !cb.classList.contains('checked'));
      }
      // The layer hides again once the card is back in place.
      resetTimer=setTimeout(() => {
        fg.style.removeProperty('transition');
        fg.style.removeProperty('transform');
        wrap.classList.remove('swiping');
        if(bg){ bg.innerHTML = ''; bg.style.removeProperty('--swipe-p'); }
      }, 230);
    };
    fg.addEventListener('pointerup', end);
    fg.addEventListener('pointercancel', end);
  });
  container.querySelectorAll('.events-scroll').forEach(el => {
    el.addEventListener('pointerdown', e => e.stopPropagation());
  });
}
