const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const meta=(html,key)=>new RegExp('<meta (?:name|property)="'+key+'" content="([^"]+)"').exec(html)?.[1];
test('primary public routes and noindex app have complete generic sharing metadata and a real 1200x630 image',()=>{
 const routes=['frontend/index.html','frontend/demo/index.html'];
 for(const language of ['fa','en'])for(const page of ['','about/','contact/','download/','guide/','privacy/','terms/'])routes.push('frontend/'+language+'/'+page+'index.html');
 for(const route of routes){const html=fs.readFileSync(route,'utf8');for(const key of ['og:title','og:description','og:image','og:image:alt','og:url','twitter:card','twitter:title','twitter:description','twitter:image','twitter:image:alt'])assert.ok(meta(html,key),route+' '+key);assert.match(meta(html,'og:image'),/^https:\/\/toojibee\.ir\/assets\/icons\/og-image\.png\?v=/);assert.equal(meta(html,'twitter:card'),'summary_large_image')}
 const app=fs.readFileSync(routes[1],'utf8');assert.equal(meta(app,'robots'),'noindex');assert.equal(meta(app,'og:url'),'https://toojibee.ir/demo/');
 const png=fs.readFileSync('frontend/assets/icons/og-image.png');assert.equal(png.readUInt32BE(16),1200);assert.equal(png.readUInt32BE(20),630);
});
test('shadow color follows the selected palette without changing its original primary colors',()=>{
 const c=vm.createContext({});c.window=c;vm.runInContext(fs.readFileSync('frontend/demo/js/core/themes.js','utf8'),c);const shadows=new Set();
 for(const p of c.AppThemes.palettes)for(const mode of ['light','dark']){const t=c.AppThemes.tokens(p.id,mode);assert.equal(t.primary,p[mode][3]);assert.match(t.shadow,/^#[0-9A-F]{6}$/);shadows.add(t.shadow);assert.ok(c.AppThemes.variables(p.id,mode)['--shadow'].includes(t.shadow))}
 assert.ok(shadows.size>6,'shadows must respond to palette and appearance');
});
