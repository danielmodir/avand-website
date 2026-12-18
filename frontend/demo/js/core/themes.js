/* Central app color source. Explicit art-directed light/dark palettes; no inversion.
   All component colors below are semantic tokens or compatibility aliases. */
(function(global){
'use strict';
// Each mode: canvas, card, text, muted text, action, action ink, divider.
var palettes = [
  {
    "id": "sustainable-tangerine",
    "name": "Sustainable Tangerine",
    "nameFa": "نارنجی پایدار",
    "description": "Warm, minimal and energetic",
    "descriptionFa": "گرم، مینیمال و پرانرژی",
    "original": ["#FAF3E1", "#F5E7C6", "#FF6D1F", "#222222"],
    "light": ["#FAF9F7", "#FFFFFF", "#221D19", "#665B52", "#9D3F14", "#FFFFFF", "#E4DDD7"],
    "dark": ["#10100F", "#1B1917", "#F2EFEC", "#B8ADA5", "#FFAD79", "#281208", "#34302C"]
  },
  {
    "id": "emerald-nature",
    "name": "Emerald Nature",
    "nameFa": "طبیعت زمردی",
    "description": "Natural, calm and balanced",
    "descriptionFa": "طبیعی، آرام و متعادل",
    "original": ["#F4F1EB", "#7AA05A", "#2D5A4A", "#0D4C3C"],
    "light": ["#F7F9F7", "#FFFFFF", "#19251E", "#506057", "#176348", "#FFFFFF", "#DBE4DE"],
    "dark": ["#0E1210", "#151E19", "#ECF4EF", "#ACBEB2", "#84D6AB", "#10251A", "#29382F"]
  },
  {
    "id": "ocean-contrast",
    "name": "Ocean Contrast",
    "nameFa": "کنتراست اقیانوسی",
    "description": "Clean, professional and dynamic",
    "descriptionFa": "شفاف، حرفه‌ای و پویا",
    "original": ["#F9F9F9", "#004E72", "#FF6E42", "#092634"],
    "light": ["#F7F9FB", "#FFFFFF", "#15222C", "#4D5D69", "#155D81", "#FFFFFF", "#DAE3EA"],
    "dark": ["#0D1217", "#161E26", "#ECF3F8", "#ACBBC8", "#89CCF2", "#101F2A", "#283743"]
  },
  {
    "id": "earthy-harmony",
    "name": "Earthy Harmony",
    "nameFa": "هماهنگی خاکی",
    "description": "Organic, mature and warm",
    "descriptionFa": "طبیعی، پخته و گرم",
    "original": ["#EFE9D7", "#7D2826", "#898861", "#343723"],
    "light": ["#FAF8F5", "#FFFFFF", "#28211C", "#64574B", "#8F382E", "#FFFFFF", "#E7DFD7"],
    "dark": ["#120F0E", "#1F1816", "#F4EEE8", "#BEB0A5", "#F2A598", "#301815", "#3A2D29"]
  },
  {
    "id": "organic-apricot",
    "name": "Organic Apricot",
    "nameFa": "زردآلوی طبیعی",
    "description": "Soft, welcoming and refined",
    "descriptionFa": "ملایم، صمیمی و ظریف",
    "original": ["#F5E6C5", "#D78B30", "#9F886F", "#3F422E"],
    "light": ["#FCF8F7", "#FFFFFF", "#271D24", "#64545E", "#904561", "#FFFFFF", "#E8DDE5"],
    "dark": ["#120F12", "#1E181D", "#F6EDF3", "#C3AFBC", "#F2A7C6", "#321822", "#392E36"]
  },
  {
    "id": "midnight-luxe",
    "name": "Midnight Luxe",
    "nameFa": "نیمه‌شب لوکس",
    "description": "Elegant, minimal and sophisticated",
    "descriptionFa": "شیک، مینیمال و سنجیده",
    "original": ["#171717", "#6B7280", "#D4AF37", "#F5E6C8"],
    "light": ["#F9F8F5", "#FFFFFF", "#25221C", "#60594E", "#795A23", "#FFFFFF", "#E5DFD5"],
    "dark": ["#111110", "#1C1B18", "#F4F0E7", "#BEB5A6", "#EAC581", "#291E0B", "#353128"]
  },
  {
    "id": "classic-1",
    "name": "Classic 1",
    "nameFa": "کلاسیک ۱",
    "description": "Original navy and orange",
    "descriptionFa": "سرمه‌ای و نارنجی قدیمی",
    "original": ["#14213D", "#FCA311", "#E5E5E5", "#FFFFFF"],
    "light": ["#F7F8FC", "#FFFFFF", "#171F33", "#525C71", "#8C4400", "#FFFFFF", "#DDE2ED"],
    "dark": ["#0D1018", "#161D2B", "#EEF2FA", "#AFBAD0", "#FFC575", "#30200A", "#2B3547"]
  },
  {
    "id": "classic-2",
    "name": "Classic 2",
    "nameFa": "کلاسیک ۲",
    "description": "Olive, cream and orange",
    "descriptionFa": "زیتونی، کرم و نارنجی",
    "original": ["#2E2910", "#2C5745", "#EBE3A7", "#EB7D00"],
    "light": ["#F9F9F3", "#FFFFFF", "#25251B", "#5C5D49", "#785318", "#FFFFFF", "#E2E2D6"],
    "dark": ["#11120E", "#1C1E16", "#F0F1E5", "#B9BBA8", "#F1C480", "#2A1D0A", "#33362A"]
  }
];
var defaultId = 'sustainable-tangerine';
function validId(id){ return palettes.some(function(p){ return p.id === id; }) ? id : defaultId; }
function validMode(mode){ return ['light','dark','system'].indexOf(mode) >= 0 ? mode : 'system'; }
function luminance(hex){ var c=hex.slice(1).match(/../g).map(function(v){var n=parseInt(v,16)/255;return n<=.04045?n/12.92:Math.pow((n+.055)/1.055,2.4);});return c[0]*.2126+c[1]*.7152+c[2]*.0722; }
function contrast(a,b){var x=luminance(a),y=luminance(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05);}
function ink(bg){return contrast('#FFFFFF',bg)>contrast('#141414',bg)?'#FFFFFF':'#141414';}
function mix(a,b,t){return '#'+a.slice(1).match(/../g).map(function(v,i){return Math.round(parseInt(v,16)*(1-t)+parseInt(b.slice(1+i*2,3+i*2),16)*t).toString(16).padStart(2,'0');}).join('').toUpperCase();}
function tokens(id,mode){
 var p=palettes.filter(function(p){return p.id===validId(id);})[0],v=p[mode==='light'?'light':'dark'],dark=mode!=='light';
 var bg=v[0],surface=v[1],text=v[2],muted=v[3],primary=v[4],on=v[5],divider=v[6];
 var variant=mix(surface,text,dark?.065:.04);
 var secondary=mix(primary,surface,.84),accent=primary;
 var away=on==='#FFFFFF'?'#141414':'#FFFFFF';
 var hover=mix(primary,away,.09),pressed=mix(primary,away,.17);
 var bases=[bg,surface,variant];
 var strength=.42,border=mix(surface,text,strength);
 while(strength<1&&bases.some(function(base){return contrast(border,base)<3;})){
   strength+=.02;
   border=mix(surface,text,Math.min(strength,1));
 }
 var focus=bases.every(function(base){return contrast(primary,base)>=3;})?primary:text;
 var success=dark?'#97D5AA':'#23603B',warning=dark?'#F2CF80':'#795006',error=dark?'#FFB4AB':'#A52626',info=dark?'#9CD1EC':'#185878';
 var t={background:bg,backgroundSecondary:surface,surface:surface,surfaceVariant:variant,surfaceElevated:surface,surfaceOverlay:dark?mix(surface,text,.09):surface,
 primary:primary,primaryHover:hover,primaryPressed:pressed,onPrimary:on,secondary:secondary,onSecondary:ink(secondary),accent:accent,onAccent:ink(accent),
 textPrimary:text,textSecondary:muted,textMuted:muted,textDisabled:mix(surface,text,.45),textInverse:ink(text),textOnPrimary:on,
 cardBackground:surface,inputBackground:surface,inputBorder:border,inputFocusBorder:focus,buttonBackground:primary,buttonText:on,iconPrimary:text,iconSecondary:muted,
 divider:divider,border:border,focusRing:focus,selectedBackground:primary,selectedText:on,hoverBackground:variant,disabledBackground:variant,
 success:success,onSuccess:ink(success),warning:warning,onWarning:ink(warning),error:error,onError:ink(error),info:info,onInfo:ink(info),
 shadow:'#000000',overlay:'#141414',scrim:'#141414'};
 return t;
}
function kebab(s){return s.replace(/[A-Z]/g,function(c){return '-'+c.toLowerCase();});}
function variables(id,mode){
 var t=tokens(id,mode),v={};Object.keys(t).forEach(function(k){v['--'+kebab(k)]=t[k];});
 var aliases={bg:'background','bg-soft':'backgroundSecondary',card:'cardBackground',text:'textPrimary','text-muted':'textSecondary','primary-text':'primary','nav-bg':'surface','nav-icon':'iconSecondary',danger:'error',pms:'warning',holiday:'error','range-mark':'primary','on-range-mark':'onPrimary','on-banner':'textPrimary','banner-bg':'surfaceVariant','banner-btn-bg':'surface','banner-btn-bg-hover':'surfaceVariant','banner-btn-border':'border','surface-1':'surface','surface-2':'surfaceVariant','surface-solid':'surfaceElevated','surface-panel':'surface','glass':'surface','edge':'divider','edge-strong':'border','period-ring-rest':'divider','select-ring':'primary','range-band':'surfaceVariant','primary-soft':'surfaceVariant','danger-soft':'surfaceVariant','pms-soft':'surfaceVariant','gradient-brand':'primary','banner-edge':'divider'};
 Object.keys(aliases).forEach(function(k){v['--'+k]=t[aliases[k]];});
 ['glow-orange','glow-navy'].forEach(function(k){v['--'+k]='transparent';});
 ['shadow-glow','glow-accent','glow-today','glow-switch','glow-mark','select-glow','edge-highlight'].forEach(function(k){v['--'+k]='0 0 0 transparent';});
 v['--period-flow']=mode==='light'?'#A52665':'#FFB4D0';v['--period-flow-ink']=v['--period-flow'];v['--period-pms']=t.warning;v['--period-pms-ink']=t.warning;v['--period-fertile']=t.info;v['--period-fertile-ink']=t.info;v['--period-blood']=t.error;
 v['--primary-text']=[t.background,t.surface,t.surfaceVariant].every(function(bg){return contrast(t.primary,bg)>=4.5;})?t.primary:t.textPrimary;
 v['--banner-bg']=t.background;
 v['--shadow']='0 3px 12px '+t.shadow+'12';v['--shadow-soft-sm']='0 1px 5px '+t.shadow+'0C';v['--shadow-soft-lg']='0 8px 24px '+t.shadow+(mode==='dark'?'48':'19');v['--select-lift']=v['--shadow'];v['--shadow-hover']=v['--shadow'];
 v['--overlay']=t.overlay+'99';v['--scrim']=t.scrim+'B3';
 return v;
}
var media=global.matchMedia?global.matchMedia('(prefers-color-scheme: dark)'):null;
function resolve(mode){return validMode(mode)==='system'?(media&&media.matches?'dark':'light'):validMode(mode);}
function read(){var id=defaultId,mode='system';try{id=localStorage.getItem('selectedThemeId')||localStorage.getItem('toojibee-palette');mode=localStorage.getItem('selectedAppearanceMode')||localStorage.getItem('toojibee-theme')||'system';}catch(e){}return {id:validId(id),appearance:validMode(mode)};}
function apply(id,appearance){
 id=validId(id);appearance=validMode(appearance);var mode=resolve(appearance),root=document.documentElement,v=variables(id,mode);
 Object.keys(v).forEach(function(k){root.style.setProperty(k,v[k]);});root.style.colorScheme=mode;
 root.setAttribute('data-palette',id);root.setAttribute('data-theme',mode);root.setAttribute('data-appearance',appearance);root.removeAttribute('data-accent');
 if(document.querySelectorAll)document.querySelectorAll('[data-theme-logo]').forEach(function(img){img.src=logoUrl(id,mode,img.dataset.themeLogo);});
 try{localStorage.setItem('selectedThemeId',id);localStorage.setItem('selectedAppearanceMode',appearance);localStorage.removeItem('toojibee-palette');localStorage.removeItem('toojibee-theme');localStorage.removeItem('toojibee-accents-v1');}catch(e){}
 var barColor=tokens(id,mode).background;
 var darkBarIcons=contrast(barColor,'#000000')>=contrast(barColor,'#FFFFFF');
 var meta=document.querySelector('meta[name="theme-color"]');if(meta)meta.setAttribute('content',barColor);
 var appleBar=document.querySelector('meta[name="apple-mobile-web-app-status-bar-style"]');if(appleBar)appleBar.setAttribute('content',darkBarIcons?'default':'black');
 var bridge=global.ToojibeeAndroid;
 if(bridge&&typeof bridge.setBars==='function')bridge.setBars(barColor,darkBarIcons);
 return {id:id,appearance:appearance,mode:mode,background:tokens(id,mode).background};
}
function logoUrl(id,mode,kind){var logoId=validId(id);if(logoId==='classic-1'||logoId==='classic-2')logoId=defaultId;return '../assets/icons/logo-'+logoId+'-'+(mode==='light'?'light':'dark')+(kind==='banner'?'-banner':'')+'.svg?v=tj9';}
var api={palettes:palettes,defaultId:defaultId,validId:validId,validMode:validMode,tokens:tokens,variables:variables,contrast:contrast,read:read,apply:apply,resolve:resolve,logoUrl:logoUrl};
global.AppThemes=api;
if(typeof document!=='undefined'){var saved=read();apply(saved.id,saved.appearance);if(document.addEventListener&&document.querySelectorAll)document.addEventListener('DOMContentLoaded',function(){var choice=read();document.querySelectorAll('[data-theme-logo]').forEach(function(img){img.src=logoUrl(choice.id,resolve(choice.appearance),img.dataset.themeLogo);});});var listener=function(){if(document.documentElement.getAttribute('data-appearance')==='system'){if(typeof global.applyAppearance==='function')global.applyAppearance();else apply(read().id,'system');}};if(media){if(media.addEventListener)media.addEventListener('change',listener);else if(media.addListener)media.addListener(listener);}}
})(typeof window!=='undefined'?window:globalThis);
