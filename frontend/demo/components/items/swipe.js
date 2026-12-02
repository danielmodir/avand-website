function attachSwipeToDelete(container){
  if(!container) return;
  container.querySelectorAll('.swipe-wrap').forEach(wrap => {
    const fg = wrap.querySelector('.item-card');
    if(!fg || fg.dataset.swipeBound) return;
    fg.dataset.swipeBound = '1';
    let startX=null, startY=null, dx=0, dragging=false, decided=false, isHorizontal=false;
    fg.addEventListener('pointerdown', e => {
      startX = e.clientX; startY = e.clientY; dx = 0; dragging = true; decided = false; isHorizontal = false;
      fg.style.transition = 'none';
      /* No stopPropagation() here (unconditional, like before) — that
         swallowed every pointerdown starting on a card, including the
         ones meant for #page-home's own pull-to-expand-calendar gesture
         (initHomeScrollExpand), which listens on the page itself and
         never saw them. Only stop it once a drag is confirmed
         horizontal, below. */
    });
    const bg = wrap.querySelector('.swipe-delete-bg');
    fg.addEventListener('pointermove', e => {
      if(!dragging) return;
      const ddx = e.clientX - startX;
      const ddy = e.clientY - startY;
      if(!decided && (Math.abs(ddx) > 6 || Math.abs(ddy) > 6)){
        decided = true;
        isHorizontal = Math.abs(ddx) > Math.abs(ddy);
        // The colored layer exists only during a real sideways swipe — a tap
        // or long press (which shrinks the card a little) never shows it.
        if(isHorizontal) wrap.classList.add('swiping');
      }
      if(!isHorizontal) return;
      e.stopPropagation();
      dx = ddx;
      fg.style.transform = `translateX(${dx}px)`;
      /* Swiping toward screen-left previews "mark done" (green check);
         toward screen-right previews delete (red trash) — only swaps
         once the drag has a real direction, so a tiny jitter at
         pointerdown doesn't flash the wrong one. */
      if(bg && Math.abs(dx) > 4){
        // The icon sits on the side the card uncovers, and grows to full
        // size as the swipe reaches the point where it will act.
        bg.classList.toggle('swipe-bg-done', dx < 0);
        bg.innerHTML = `<span class="swipe-bg-icon">${dx < 0 ? ICONS.check : ICONS.trash}</span>`;
        bg.style.setProperty('--swipe-p', Math.min(1, Math.abs(dx) / 60).toFixed(2));
      }
    });
    const end = e => {
      if(!dragging) return;
      dragging = false;
      fg.style.transition = 'transform .22s ease';
      const type = wrap.dataset.swipeType, id = wrap.dataset.swipeId;
      if(e.type === 'pointerup' && isHorizontal && Math.abs(dx) > 60){
        if(dx < 0){
          /* Swipe left: toggle done in place, same as tapping the
             checkbox — the row snaps back, it doesn't disappear. */
          fg.style.transform = 'translateX(0)';
          const cb = wrap.querySelector('.checkbox[data-action]');
          if(cb) applyQuicksetState(cb, !cb.classList.contains('checked'));
        } else {
          fg.style.transform = 'translateX(0)';
          const item = findItem(type, id);
          if(item && groupItemEditable(item)){
            const button = document.createElement('button');
            button.type = 'button';
            button.className = 'swipe-delete-action';
            button.textContent = t('deleteBtn');
            button.addEventListener('click', () => {
              button.remove();
              confirmItemDeletion(type, id);
            });
            wrap.querySelector('.swipe-delete-action')?.remove();
            wrap.appendChild(button);
            button.focus();
            button.addEventListener('keydown', ev => { if(ev.key === 'Escape') button.remove(); });
          }
        }
      } else {
        fg.style.transform = 'translateX(0)';
      }
      // The layer hides again once the card is back in place.
      setTimeout(() => {
        wrap.classList.remove('swiping');
        if(bg){ bg.classList.remove('swipe-bg-done'); bg.innerHTML = ''; bg.style.removeProperty('--swipe-p'); }
      }, 230);
    };
    fg.addEventListener('pointerup', end);
    fg.addEventListener('pointercancel', end);
  });
  container.querySelectorAll('.events-scroll').forEach(el => {
    el.addEventListener('pointerdown', e => e.stopPropagation());
  });
}
