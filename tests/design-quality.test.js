const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const meta=(html,key)=>new RegExp('<meta (?:name|property)="'+key+'" content="([^"]+)"').exec(html)?.[1];
test('primary public routes and noindex app have complete generic sharing metadata and a real 1200x630 image',()=>{
 const routes=['frontend/index.html','frontend/demo/index.html'];
 for(const language of ['fa','en'])for(const page of ['','about/','contact/','download/','guide/','privacy/','terms/'])routes.push('frontend/'+language+'/'+page+'index.html');
 for(const route of routes){const html=fs.readFileSync(route,'utf8');for(const key of ['og:title','og:description','og:image','og:image:alt','og:url','twitter:card','twitter:title','twitter:description','twitter:image','twitter:image:alt'])assert.ok(meta(html,key),route+' '+key);assert.match(meta(html,'og:image'),/^https:\/\/toojibee\.ir\/assets\/icons\/og-image\.png\?v=/);assert.equal(meta(html,'twitter:card'),'summary_large_image')}
 const app=fs.readFileSync(routes[1],'utf8');assert.equal(meta(app,'robots'),'noindex');assert.equal(meta(app,'og:url'),'https://toojibee.ir/demo/');
 const png=fs.readFileSync('frontend/assets/icons/og-image.png');assert.equal(png.readUInt32BE(16),1200);assert.equal(png.readUInt32BE(20),630);
});
test('all palettes have clearly light and dark canvases with readable accent actions',()=>{
 const c=vm.createContext({});c.window=c;vm.runInContext(fs.readFileSync('frontend/demo/js/core/themes.js','utf8'),c);
 const {palettes,tokens,contrast}=c.AppThemes;
 for(const {id} of palettes){
  const light=tokens(id,'light'),dark=tokens(id,'dark');
  assert.ok(contrast(light.background,'#000000')>=18,id);
  assert.ok(contrast(dark.background,'#FFFFFF')>=17,id);
  for(const theme of [light,dark])assert.ok(contrast(theme.primary,theme.onPrimary)>=4.5,id);
 }
});
