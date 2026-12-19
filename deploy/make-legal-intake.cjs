/* Blank owner intake only. Never commit returned, completed forms. */
const fs=require('node:fs'),path=require('node:path');
const{chromium}=require(process.env.APPDATA+'/npm/node_modules/@playwright/cli/node_modules/playwright');
const root=path.resolve(__dirname,'..'),out=path.join(root,'output/pdf'),temp=path.join(root,'tmp/pdfs/legal-intake');fs.mkdirSync(out,{recursive:true});fs.mkdirSync(temp,{recursive:true});
const pages=[
 {title:'مشخصات واقعی و راه‌های ارتباط',intro:'اطلاعاتی را بنویس که اکنون معتبر است. موارد نامشخص را «هنوز مشخص نیست» بنویس. نام، ایمیل و نشانی قبلی پیش‌فرض نشده‌اند.',fields:[
 ['brand_fa','نام فارسی محصول',1],['brand_en','نام انگلیسی محصول',1],
 ['operator_type','نوع فعالیت: شخص حقیقی، شرکت ثبت‌شده یا مورد دیگر',2],
 ['operator_name','نام واقعی مالک یا نام حقوقی شرکت',1],['country','کشور محل فعالیت و مسئولیت کسب‌وکار',1],
 ['city','شهر محل فعالیت (اگر قابل اعلام است)',1],['public_phone','تلفن عمومی پشتیبانی (اختیاری)',1],
 ['support_email','ایمیل جدید و تأییدشدهٔ پشتیبانی',2],
 ['privacy_contact','مسئول یا کانال پاسخ‌گویی به حریم خصوصی و حذف داده',2],
 ['public_address','نشانی عمومی یا محل دریافت مکاتبات (فقط اگر قابل انتشار است)',2,62],
 ['publish_permission','دقیقاً کدام اطلاعات بالا اجازهٔ انتشار عمومی دارند؟',2,62],
 ]},
 {title:'مخاطبان، اطلاعات و حذف داده',intro:'عدد ۹ قبلاً بر اساس توانایی نوشتن انتخاب شده بود؛ مبنای قانونی یا رضایت والد محسوب نمی‌شود. در این فرم سیاست تازه‌ای از طرف تو انتخاب نشده است.',fields:[
 ['audience','مخاطب واقعی: بزرگسال، نوجوان، کودک یا ترکیبی از آن‌ها',2],
 ['age_policy','حداقل سن پیشنهادی و کشورهایی که می‌خواهی سرویس در آن‌ها ارائه شود',2,58],
 ['guardian_plan','برای کاربران کم‌سن چه می‌خواهی؟ توقف ثبت‌نام تا آماده‌شدن رضایت سرپرست، یا راهکار دیگر؟',2,64],
 ['data_need','ایمیل، جنسیت و تاریخ تولد: کدام در ثبت‌نام لازم‌اند و چرا؟ چه مواردی می‌توانند اختیاری یا فقط در بخش مربوط پرسیده شوند؟',2,76],
 ['hosting','نام شرکت میزبان یا سرویس نگهداری داده (اگر می‌دانی)',1],['hosting_country','کشور سرورها و نسخه‌های پشتیبان (اگر می‌دانی)',1],
 ['retention','مدت واقعی نگهداری حساب غیرفعال، لاگ و نسخهٔ پشتیبان؛ اگر نامعلوم است بنویس «نیاز به بررسی دارد»',2,68],
 ['deletion','سیاست دلخواه حذف: فوری یا مهلت بازگشت؟ روش پاسخ‌گویی به درخواست حذف خارج از حساب چیست؟',2,68],
 ]},
 {title:'پرداخت، ارتباطات و تأیید اطلاعات',intro:'منظور از پرداخت، خرید سرویس از توجیبی است؛ ثبت خرج یا دنگ در میزکار مالی به‌تنهایی پرداخت به کسب‌وکار نیست.',fields:[
 ['payment','الان فروش، اشتراک یا دریافت وجه از کاربر وجود دارد؟ چه چیزی، با چه قیمت و از چه مسیری؟',2,58],
 ['refund','اگر فروش وجود دارد: شرایط مدنظر برای لغو و بازگشت وجه، مسئول رسیدگی و روش درخواست را بنویس. اگر ندارد بنویس «فعلاً ندارد».',2,70],
 ['emails','چه ایمیل‌هایی ارسال می‌شود؟ فقط تأیید/بازیابی/پشتیبانی یا خبرنامه و تبلیغات هم هست؟',2,58],
 ['processors','سرویس‌های بیرونی فعال: ارسال ایمیل، ورود با گوگل، هاست، آمار، پرداخت یا هر سرویس دیگر؛ موارد نامعلوم را مشخص کن.',2,70],
 ['asset_rights','برای عکس، فونت، لوگو یا محتوای غیرتولیدی خودت، منبع/مجوزی داری؟ فقط نام و لینک عمومی بده.',2,64],
 ['prepared_by','نام تکمیل‌کننده و نقش او در پروژه',1],['prepared_date','تاریخ تکمیل',1],
 ['notes','توضیح تکمیلی یا محدودیت انتشار اطلاعات',2,62],
 ]}
];
const esc=s=>s.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const font=new URL('file:///'+path.join(root,'frontend/assets/fonts/baloo-bhaijaan-2/BalooBhaijaan2-Arabic-VF.woff2').replace(/\\/g,'/')).href;
const html=`<!doctype html><html lang="fa" dir="rtl"><meta charset="utf-8"><title>فرم اطلاعات کسب‌وکار و حریم خصوصی توجیبی</title><style>
@font-face{font-family:Intake;src:url('${font}');font-weight:400 800}*{box-sizing:border-box}body{margin:0;font:15px Intake,Arial,sans-serif;color:#29271f;background:white;-webkit-print-color-adjust:exact;print-color-adjust:exact}@page{size:A4;margin:0}.page{width:210mm;height:297mm;padding:15mm 16mm 13mm;position:relative;break-after:page;overflow:hidden}.page:last-child{break-after:auto}.eyebrow{font-size:12px;font-weight:700;color:#9c4a0b;border-bottom:2px solid #e87524;padding-bottom:8px}.top{display:flex;justify-content:space-between;align-items:center}h1{font-size:24px;line-height:1.5;margin:12px 0 4px}p{margin:0 0 12px;line-height:1.7}.guide{font-size:12px;background:#f7f4ed;padding:9px 12px;border-radius:10px}.grid{display:grid;grid-template-columns:1fr 1fr;gap:10px 14px}.field.full{grid-column:1/-1}.label{font-size:13px;font-weight:600;line-height:1.65;margin-bottom:4px}.entry{height:42px;border:1px solid #b1aa9b;border-radius:7px;background:white}.footer{position:absolute;bottom:10mm;right:16mm;left:16mm;font-size:11px;color:#625b4d;border-top:1px solid #d5cdbc;padding-top:6px;display:flex;justify-content:space-between}.warning{font-size:12px;line-height:1.7;margin-top:12px;color:#625b4d}
</style>${pages.map((p,i)=>`<section class="page" data-page="${i}"><div class="eyebrow top"><span>توجیبی | فرم تکمیل اطلاعات</span><span>نسخهٔ ۱۵ دسامبر ۲۰۲۶</span></div><h1>${p.title}</h1><p>${p.intro}</p><p class="guide">می‌توانی فیلدهای PDF را پر کنی یا فرم را چاپ و دستی تکمیل کنی. «فعلاً نداریم» و «نمی‌دانم» پاسخ‌های معتبرند.</p><div class="grid">${p.fields.map(([name,label,span,height])=>`<div class="field ${span===2?'full':''}"><div class="label">${esc(label)}</div><div class="entry" data-name="${name}" data-label="${esc(label)}" style="height:${height||42}px"></div></div>`).join('')}</div>${i===0?'<p class="warning">رمز عبور، کد ورود، تصویر مدرک هویتی، مشخصات بانکی و اطلاعات محرمانهٔ هاست را در این فرم ننویس.</p>':''}${i===2?'<p class="warning">این فرم برای جمع‌آوری واقعیت‌ها و تصمیم‌های محصول است؛ پذیرش شرایط توسط کاربر، رضایت سرپرست یا تأیید حقوقی محسوب نمی‌شود.</p>':''}<div class="footer"><span>فرم تکمیل‌شده فقط برای ادامهٔ همین بررسی ارسال شود؛ خودکار منتشر نمی‌شود.</span><span dir="ltr">${["۱","۲","۳"][i]} / ۳</span></div></section>`).join('')}</html>`;
fs.writeFileSync(path.join(out,'toojibee-business-privacy-intake.html'),html);
(async()=>{const browser=await chromium.launch({channel:'chrome',headless:true}),page=await browser.newPage();await page.goto(new URL('file:///'+path.join(out,'toojibee-business-privacy-intake.html').replace(/\\/g,'/')).href);await page.evaluate(()=>document.fonts.ready);await page.emulateMedia({media:'print'});
const fields=await page.evaluate(()=>[...document.querySelectorAll('.entry')].map(el=>{const box=el.getBoundingClientRect(),sheet=el.closest('.page'),p=sheet.getBoundingClientRect(),footer=sheet.querySelector('.footer').getBoundingClientRect();if(box.bottom>footer.top-5)throw Error('Field overlaps footer: '+el.dataset.name);return{name:el.dataset.name,label:el.dataset.label,page:Number(sheet.dataset.page),x:box.x-p.x,y:box.y-p.y,width:box.width,height:box.height,pageWidth:p.width,pageHeight:p.height}}));fs.writeFileSync(path.join(temp,'fields.json'),JSON.stringify(fields,null,2));await page.pdf({path:path.join(temp,'base.pdf'),printBackground:true,preferCSSPageSize:true});await browser.close();console.log(JSON.stringify({pages:pages.length,fields:fields.length,base:path.join(temp,'base.pdf')}));})().catch(e=>{console.error(e);process.exit(1)});
