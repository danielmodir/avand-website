# تنظیم Google Cloud برای توجیبی

وضعیت ۲۰۲۶/۱۲/۱۵: بستهٔ هاست آماده است؛ صاحب پروژه دسترسی و انتشار روی هاست
را به بعد موکول کرد. ساخت پروژه و کلیدهای گوگل هنوز انجام نشده است.

۱. وارد [Google Cloud Console](https://console.cloud.google.com/) شوید. از
انتخاب‌گر پروژه، پروژهٔ متعلق به توجیبی را انتخاب کنید؛ اگر ندارید، با
`New Project` پروژه‌ای با نام `Toojibee` بسازید.

۲. در `APIs & Services → Library`، عبارت `Google Calendar API` را جست‌وجو و
روی `Enable` بزنید. برای ورود و خواندن تقویم نیازی به ساخت API key نداریم؛
در مرحلهٔ بعد OAuth client می‌سازیم.

۳. به `Google Auth platform → Branding` بروید. اگر اولین بار است،
`Get Started` را بزنید. نام برنامه را `Toojibee` و ایمیل پشتیبانی و تماس را
یک ایمیل واقعی تحت کنترل صاحب برنامه قرار دهید. برای برنامهٔ عمومی،
`Audience` را `External` انتخاب کنید. تنظیمات را ذخیره کنید.

۴. در Branding، اطلاعات دامنه را کامل کنید:

| فیلد | مقدار |
|---|---|
| Application home page | `https://toojibee.ir/` |
| Privacy policy | `https://toojibee.ir/fa/privacy/` |
| Terms of service | `https://toojibee.ir/fa/terms/` |
| Authorized domains | `toojibee.ir` |

دامنهٔ مجاز فقط نام دامنه است. اگر کنسول تأیید مالکیت خواست، مالکیت دامنه را
با حساب مرتبط در Search Console تأیید کنید. متن نهاییِ سیاست‌های پروژه هنوز
در انتظار تصمیم‌های صاحب پروژه است؛ قبل از درخواست انتشار عمومی باید تکمیل شود.

۵. در `Audience`، برنامه را فعلاً در وضعیت `Testing` نگه دارید. در
`Test users → Add users` ایمیل حساب گوگل خودتان و حساب‌های مجازِ تست را اضافه
و ذخیره کنید.

۶. در `Data Access → Add or Remove Scopes` این موارد را انتخاب و ذخیره کنید:

```text
openid
https://www.googleapis.com/auth/userinfo.email
https://www.googleapis.com/auth/userinfo.profile
https://www.googleapis.com/auth/calendar.events.readonly
```

سه مورد اول برای هویت کاربرند؛ کد ورود از نام‌های معادل `openid email profile`
استفاده می‌کند. مجوز تقویم جداگانه و فقط هنگام درخواست اتصال تقویم گرفته می‌شود.
مرجع: [تنظیم صفحهٔ رضایت](https://developers.google.com/workspace/guides/configure-oauth-consent)
و [مجوزهای Calendar](https://developers.google.com/workspace/calendar/api/auth).

۷. در `Clients → Create client`:

- Application type: `Web application`.
- Name: `Toojibee Web`.
- در این روشِ redirect سرور، `Authorized JavaScript origins` لازم نیست.
- در `Authorized redirect URIs` هر دو مورد زیر را دقیقاً اضافه کنید:

```text
https://toojibee.ir/api/v1/auth/google/callback
https://toojibee.ir/api/v1/integrations/google-calendar/callback
```

سپس `Create` را بزنید. آدرس‌ها با HTTPS و بدون اسلش اضافه در انتها هستند.

۸. فایل JSON مربوط به OAuth client را دانلود و خصوصی نگهداری کنید؛ `Client ID`
و `Client secret` بعداً در فایل موجودِ `~/toojibee-config.php`، خارج از
`public_html`، قرار می‌گیرند. تنظیمات دیتابیس آن فایل باید حفظ شوند.
کلید محرمانه را در JS، گیت یا گفت‌وگو قرار ندهید.
مرجع: [OAuth برای برنامهٔ سرور](https://developers.google.com/identity/protocols/oauth2/web-server).

۹. فعلاً روی `Publish app` یا ارسال برای تأیید عمومی اقدام نکنید. ابتدا روی
هاست با کاربران تست، ورود و تقویم را بررسی می‌کنیم. دسترسی خواندن تقویم حساس
است؛ برای انتشار عمومی باید الزامات تأیید گوگل بررسی و تکمیل شوند.
مرجع: [تأیید دسترسی حساس](https://developers.google.com/identity/protocols/oauth2/production-readiness/sensitive-scope-verification).

پس از آماده‌شدن دسترسی هاست، بستهٔ `dist/toojibee-site.zip` را با حفظ داده‌ها و
تنظیمات فعلی منتشر، کلیدها را در تنظیمات خصوصی اضافه و job تقویم را هر ۱۵ دقیقه
تنظیم می‌کنیم. راهنمای فنی و محدودیت‌ها در `docs/GOOGLE-INTEGRATION.md` است.
