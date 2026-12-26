/* ============ HTML PARTIALS ============ */
/* Static components (banner, toolbar, day sheet, popups...) live in their
   own components/<name>/<name>.html file. Each <div data-include="...">
   placeholder in index.html is swapped for that file's markup before
   app.js wires any event listeners, so the rest of the code can keep
   using getElementById as if the markup were inline. Same-origin fetch,
   no build step. */
/* Same version as the ?v= on every <link>/<script> in index.html: GitHub
   Pages lets browsers cache files for 10 minutes, so after a deploy a
   phone kept the old CSS/JS. Bump both (one find-and-replace) on every
   frontend change to /demo/. */
const ASSET_VERSION = '2026-12-21.29';

async function loadComponents(){
  const slots = [...document.querySelectorAll('[data-include]')];
  const load = async (slot, retry = false) => {
    const path = slot.dataset.include;
    try{
      const response = await fetch(path + '?v=' + ASSET_VERSION, {cache:retry?'reload':'default'});
      if(!response.ok) throw new Error('Component failed to load: ' + path);
      const html = await response.text();
      if(!html.trim()) throw new Error('Empty component: ' + path);
      return html;
    }catch(error){
      if(retry || !navigator.onLine) throw error;
      return load(slot,true);
    }
  };
  const htmls = await Promise.all(slots.map(slot=>load(slot)));
  slots.forEach((el, i) => { el.outerHTML = htmls[i]; });
  document.querySelectorAll('template[data-ui-icon]').forEach(slot => {
    slot.outerHTML = ICONS[slot.dataset.uiIcon];
  });
  document.querySelectorAll('[data-theme-logo]').forEach(img => {
    img.src = AppThemes.logoUrl(document.documentElement.dataset.palette, document.documentElement.dataset.theme, img.dataset.themeLogo);
  });
}
