# Occasion description sources

Initial description review: 2026-12-04. Calendar expansion review: 2026-12-05. Cultural extension: 2026-12-11.

## Coverage and format

The three published `occasion-descriptions-jalali.json`,
`occasion-descriptions-hijri.json` and `occasion-descriptions-gregorian.json`
files have version 1 and together contain 797 exact `event_name` keys,
covering every one of the 803 rules in `occasions.json`.
The full tooling source is `deploy/occasion-descriptions-full.json` version 2;
the original published monolith has been removed.
Repeated names reuse the same description. The 231 original names and their
reminder anchors remain available; four exact duplicate rows were removed.
Movable-date corrections and the expanded source scope are documented in
[occasion-calendar-coverage.md](occasion-calendar-coverage.md).

The original descriptions explain their individual topics. New descriptions
are deliberately brief bilingual explanations of what the source calendar
commemorates. They do not invent historical narratives where a source supplies
only an observance name and date. Iranian calendar titles can contain the
issuer's political or religious wording; the descriptions attribute those
observances to Iran's calendar and use neutral English summaries.

Each record contains original, short Persian and English prose and a
`sources: [{title, url}]` array. The prose is a paraphrase; it is not an extract
or a translation copied from the source. It generally explains the meaning of
the observance rather than restating an annual date. English and Persian carry
the same intended meaning.

## Research and evidence

Research used web searches for the individual occasion labels, with
authoritative organizers preferred for international observances: UN, WHO,
UNESCO, WMO, ICOM, ICN, IFRC, UPU, ISO, the International Council of Design and
the World Crafts Council. Iranian institutions, universities, professional
bodies, cultural reporting, Encyclopaedia Iranica, Britannica and religious
reference works supply other records.

Much of the initial evidence was retrieved as search-result excerpts, rather
than full page reads. Full-page checks were additionally made for WMO's
Meteorological Day, Visit Iran's Tiregan account, Manchester's Shams manuscript
record, the World Crafts Council's Iranian handicraft celebrations and the
insurance-industry background article. An attempted full-page retrieval of the
Insurance Research Center page did not succeed; its description was available
in search results. The registry below records the actual linked source for
each topic; a link is not a claim that every paragraph on the page was audited.

The prose deliberately avoids casualty totals, contested precise ancient
birthdays, unverified founding dates and unverified claims that an observance
is internationally or officially recognized. Secondary cultural-calendar pages
are weaker evidence than institutional sources and should be upgraded when
better primary documentation is available.

## Limits and editorial choices

- **روز امید، روز شادباش نویسی**, **آذر جشن** and **روز بزرگداشت دوستی**:
  included as labels found in cultural calendars. Their descriptions explicitly
  say that the reviewed sources do not establish their historical origins.
  These entries do not certify official calendar status. The friendship label
  is not presented as the UN International Day of Friendship.
- Cyrus's exact birthday is not established by the biographical source.
  Babak's description identifies him without endorsing an exact birthday.
  Zoroaster's birth and death observances are presented as religious tradition.
- Zoroastrian festivals can have different dates in different calendar systems
  and regional practices. Descriptions do not choose a new date or change
  recurrence calculations. The Visit Iran Tiregan source itself notes this
  variation and presents Arash as a legendary figure.
- Religious entries describe the relevant community's tradition. Shi'a and
  Sunni Mawlid observances remain distinct. Night of Power descriptions do not
  declare one universally agreed date.
- Composite names sometimes join a modern observance and a folk festival
  (for example Persian Gulf Day/fortieth day of Nowruz and Shiraz Day/mid-spring).
  The description focuses on the part supported by the linked evidence.
  It does not invent a shared historical origin for the combined label.
- Programmer's Day and other movable observances now carry explicit recurrence
  metadata. Original title/month/day anchors remain unchanged for reminder
  identity, and must not be interpreted as fixed dates for these records.
- Insurance Day explains the Iranian insurance occasion without treating it
  as a worldwide UN observance or repeating conflicting origin dates.
- The year-end description makes no numerical leap-year claim.
- The raw-food label is described without a health-benefit claim.

## Delivery and network behavior

This is a self-hosted static dataset. Citations are stored URL strings for
optional user navigation; they do not require fetching a third-party website
at runtime. Loading descriptions must use the app's own origin. No image,
remote font, embed or tracking resource is included.

## Source registry

Insurance Day also cites [Bimeh.com’s industry background article](https://bimeh.com/mag/%D8%B1%D9%88%D8%B2-%D8%A8%DB%8C%D9%85%D9%87-%DA%86%D9%87-%D8%B1%D9%88%D8%B2%DB%8C-%D8%A7%D8%B3%D8%AA/)
for context about insurance. This commercial secondary source is used only
for the general industry context, not its conflicting historical claims.

The complete current per-record citation mapping is in the JSON file.
[The expansion audit](occasion-calendar-audit.json) maps every imported source
title to its displayed record. The registry below records the original
description research; it is retained as provenance for those 231 names.
Titles are source labels, not quotations used in the descriptions.

- [Nawrouz, Novruz, Nowrouz, Nowrouz, Nawrouz, Nauryz, Nooruz, Nowruz ...](https://ich.unesco.org/en/RL/nawrouz-novruz-nowrouz-nowrouz-nawrouz-nauryz-nooruz-nowruz-navruz-nevruz-nowruz-navruz-02097): جشن نوروز/جشن سال نو؛ عیدنوروز؛ آخرین روز سال.
- [International Day of Happiness](https://www.un.org/en/observances/happiness-day): روز جهانی شادی.
- [International Nowruz Day | United Nations](https://www.un.org/en/observances/international-nowruz-day): روز جهانی نوروز.
- [World Meteorological Organization — World Meteorological Day](https://wmo.int/events-and-meetings/world-met-day): روز جهانی هواشناسی.
- [ZOROASTER vii. AS PERCEIVED BY LATER ZOROASTRIANS](https://www.iranicaonline.org/articles/zoroaster-vi-as-perceived-by-later-zoroastrians/): زادروز اَشو زرتشت، اَبَراِنسان بزرگ تاریخ.
- [میلاد امام حسن (علیه‌السلام)](https://fa.wikifeqh.ir/%D9%85%DB%8C%D9%84%D8%A7%D8%AF_%D8%A7%D9%85%D8%A7%D9%85_%D8%AD%D8%B3%D9%86): ولادت امام حسن مجتبی علیه السلام.
- [World Theatre Day - International Theatre Institute ITI](https://www.world-theatre-day.org/): روز جهانی تئاتر.
- [جشن آبانگاه](https://www.beytoote.com/art/decorum/april2-jashnaban.html): جشن آبانگاه.
- [Laylat al-Qadr | Night of Power, Meaning, & Significance](https://www.britannica.com/topic/Laylat-al-Qadr): شب قدر.
- [شب ضربت‌خوردن امام علی(ع) - ویکی شیعه](https://fa.wikishia.net/view/%D8%B4%D8%A8_%D8%B6%D8%B1%D8%A8%D8%AA%E2%80%8C%D8%AE%D9%88%D8%B1%D8%AF%D9%86_%D8%A7%D9%85%D8%A7%D9%85_%D8%B9%D9%84%DB%8C(%D8%B9)): ضربت خوردن حضرت علی علیه السلام.
- [علت نامگذاری روز ۱۲ فروردین به عنوان روز جمهوری اسلامی چیست؟](https://www.yjc.ir/fa/news/8100206/%D8%B9%D9%84%D8%AA-%D9%86%D8%A7%D9%85%DA%AF%D8%B0%D8%A7%D8%B1%DB%8C-%D8%B1%D9%88%D8%B2-%DB%B1%DB%B2-%D9%81%D8%B1%D9%88%D8%B1%D8%AF%DB%8C%D9%86-%D8%A8%D9%87-%D8%B9%D9%86%D9%88%D8%A7%D9%86-%D8%B1%D9%88%D8%B2-%D8%AC%D9%85%D9%87%D9%88%D8%B1%DB%8C-%D8%A7%D8%B3%D9%84%D8%A7%D9%85%DB%8C-%DA%86%DB%8C%D8%B3%D8%AA): روز جمهوری اسلامی.
- [سیزده‌بدر - ویکی‌پدیا، دانشنامهٔ آزاد](https://fa.wikipedia.org/wiki/%D8%B3%DB%8C%D8%B2%D8%AF%D9%87%E2%80%8C%D8%A8%D8%AF%D8%B1): جشن سیزده به در.
- [شهادت امام علی(ع) - ویکی شیعه](https://fa.wikishia.net/view/%D8%B4%D9%87%D8%A7%D8%AF%D8%AA_%D8%A7%D9%85%D8%A7%D9%85_%D8%B9%D9%84%DB%8C(%D8%B9)): شهادت حضرت علی علیه السلام.
- [۱۷ فروردین سروش روز،جشن سروشگان](https://www.gharaaresabz.com/news/97): سروش روز،جشن سروشگان.
- [World Health Day](https://www.who.int/campaigns/world-health-day): روز جهانی بهداشت.
- [جشن فروردینگان - ویکی‌پدیا، دانشنامهٔ آزاد](https://fa.wikipedia.org/wiki/%D8%AC%D8%B4%D9%86_%D9%81%D8%B1%D9%88%D8%B1%D8%AF%DB%8C%D9%86%DA%AF%D8%A7%D9%86): فروردین روز،جشن فروردینگان.
- [Eid al-Fitr | Definition, Meaning, Celebration, Timing, & Facts](https://www.britannica.com/topic/Eid-al-Fitr): عید سعید فطر؛ تعطیل به مناسبت عید سعید فطر.
- [روز ملی دندان پزشک](https://www.sid.ir/blog/post/71226/%D8%B1%D9%88%D8%B2-%D9%85%D9%84%DB%8C-%D8%AF%D9%86%D8%AF%D8%A7%D9%86-%D9%BE%D8%B2%D8%B4%DA%A9): روز دندانپزشک.
- [The Conference of the Birds | work by ʿAṭṭār](https://www.britannica.com/topic/The-Conference-of-the-Birds): روز بزرگداشت عطار نیشابوری.
- [روز ارتش جمهوري اسلامي ايران](https://www.imna.ir/news/10801/%D8%B1%D9%88%D8%B2-%D8%A7%D8%B1%D8%AA%D8%B4-%D8%AC%D9%85%D9%87%D9%88%D8%B1%D9%8A-%D8%A7%D8%B3%D9%84%D8%A7%D9%85%D9%8A-%D8%A7%D9%8A%D8%B1%D8%A7%D9%86): روز ارتش جمهوری اسلامی ایران.
- [روز علوم آزمایشگاهی، زاد روز حکیم سید اسماعیل جرجانی - شبکه بهداشت و درمان خنداب](https://arakmu.ac.ir/khondabdh/fa/calendar/10314/%D8%B1%D9%88%D8%B2-%D8%B9%D9%84%D9%88%D9%85-%D8%A2%D8%B2%D9%85%D8%A7%DB%8C%D8%B4%DA%AF%D8%A7%D9%87%DB%8C-%D8%B2%D8%A7%D8%AF-%D8%B1%D9%88%D8%B2-%D8%AD%DA%A9%DB%8C%D9%85-%D8%B3%DB%8C%D8%AF-%D8%A7%D8%B3%D9%85%D8%A7%D8%B9%DB%8C%D9%84-%D8%AC%D8%B1%D8%AC%D8%A7%D9%86%DB%8C): روز علوم آزمایشگاهی، زاد روز حکیم سید اسماعیل جرجانی.
- [Saʿdī | Persian Poet & Sufi Master](https://www.britannica.com/biography/Sadi): روز بزرگداشت سعدی.
- [International Mother Earth Day](https://www.un.org/en/observances/earth-day): جشن گیاه آوری؛ روز زمین.
- [ʿĀMELĪ, BAHĀʾ-AL-DĪN](https://www.iranicaonline.org/articles/%CA%BFameli-baha%CA%BE-al-din/): روزبزرگداشت شیخ بهایی؛ روزملی کارآفرینی؛ روز معماری.
- [International Design Day](https://www.theicod.org/activities/international-design-day): روز جهانی طراحی و گرافیک.
- [مراسم بزرگداشت روز روان‌شناس و مشاور در استان اصفهان](https://pcoiran.ir/news/post/1131/): روز ملی روانشناس و مشاور.
- [روز ملی خلیج فارس؛ یادگار تمدن ایرانی و محور معادلات امنیت و اقتصاد](https://www.irna.ir/news/86139618/%D8%B1%D9%88%D8%B2-%D9%85%D9%84%DB%8C-%D8%AE%D9%84%DB%8C%D8%AC-%D9%81%D8%A7%D8%B1%D8%B3-%DB%8C%D8%A7%D8%AF%DA%AF%D8%A7%D8%B1-%D8%AA%D9%85%D8%AF%D9%86-%D8%A7%DB%8C%D8%B1%D8%A7%D9%86%DB%8C-%D9%88-%D9%85%D8%AD%D9%88%D8%B1-%D9%85%D8%B9%D8%A7%D8%AF%D9%84%D8%A7%D8%AA-%D8%A7%D9%85%D9%86%DB%8C%D8%AA-%D9%88): جشن چهلم نوروز؛ روز ملی خلیج فارس.
- [روز معلم - ویکی‌پدیا، دانشنامهٔ آزاد](https://fa.wikipedia.org/wiki/%D8%B1%D9%88%D8%B2_%D9%85%D8%B9%D9%84%D9%85): روز معلم.
- [روز جهانی کارگر چگونه به وجود آمد؟](https://www.entekhab.ir/fa/news/108904/%D8%B1%D9%88%D8%B2-%D8%AC%D9%87%D8%A7%D9%86%DB%8C-%DA%A9%D8%A7%D8%B1%DA%AF%D8%B1-%DA%86%DA%AF%D9%88%D9%86%D9%87-%D8%A8%D9%87-%D9%88%D8%AC%D9%88%D8%AF-%D8%A2%D9%85%D8%AF): روزجهانی  کارگر.
- [پانزده اردیبهشت روز شیراز](https://photo.irna.ir/media/171113273): جشن میانه بهار/جشن بهاربد؛ روز شیراز.
- [سالروز شهادت حضرت امام جعفر صادق علیه السلام (148 ق)](https://hawzah.net/fa/Magazine/View/3872/7993/104739/%D8%B3%D8%A7%D9%84%D8%B1%D9%88%D8%B2_%D8%B4%D9%87%D8%A7%D8%AF%D8%AA_%D8%AD%D8%B6%D8%B1%D8%AA_%D8%A7%D9%85%D8%A7%D9%85_%D8%AC%D8%B9%D9%81%D8%B1_%D8%B5%D8%A7%D8%AF%D9%82_%D8%B9%D9%84%DB%8C%D9%87_%D8%A7%D9%84%D8%B3%D9%84%D8%A7%D9%85__148_%D9%82): شهادت امام جعفر صادق علیه السلام.
- [The Theme for International Day of the Midwife 2026: One Million More ...](https://internationalmidwives.org/theme-idm-2026-one-million-more-midwives/): روز جهانی ماما.
- [World Red Cross and Red Crescent Day](https://www.ifrc.org/world-red-cross-and-red-crescent-day): روز جهانی صلیب سرخ و هلال احمر.
- [ولادت با سعادت حضرت معصومه(س) و روز دختر گرامی باد - اتاق تعاون ایران](https://iccnews.ir/%D9%88%D9%84%D8%A7%D8%AF%D8%AA-%D8%A8%D8%A7-%D8%B3%D8%B9%D8%A7%D8%AF%D8%AA-%D8%AD%D8%B6%D8%B1%D8%AA-%D9%85%D8%B9%D8%B5%D9%88%D9%85%D9%87%D8%B3-%D9%88-%D8%B1%D9%88%D8%B2-%D8%AF%D8%AE%D8%AA%D8%B1/): ولادت حضرت معصومه سلام الله علیها و روز دختران.
- [May 12th, 1977, is the birthdate of Maryam Mirzakhani.](https://may12.womeninmaths.org/why): زادروز مریم میرزاخانی ریاضیدان ایرانی، روز جهانی زن در ریاضیات.
- [International Nurses Day | ICN](https://www.icn.ch/how-we-do-it/campaigns/international-nurses-day): روز جهانی پرستار.
- [روز بزرگداشت حکیم ابوالقاسم فردوسی - سفارت جمهوری اسلامی ایران - بروکسل](https://belgium.mfa.ir/portal/newsview/766473): روز بزرگداشت فردوسی.
- [تاریخچه نام‌گذاری روز ملی ارتباطات و روابط‌ عمومی در ایران | از دفتر مطبوعات تا نهاد حرفه‌ای](https://kpri.ir/%D8%B1%D9%88%D8%B2-%D9%85%D9%84%DB%8C-%D8%A7%D8%B1%D8%AA%D8%A8%D8%A7%D8%B7%D8%A7%D8%AA-%D9%88-%D8%B1%D9%88%D8%A7%D8%A8%D8%B7%D8%B9%D9%85%D9%88%D9%85%DB%8C-%D8%A7%D8%B2-%D8%A2%D8%BA%D8%A7/): روز ارتباطات و روابط عمومی.
- [روز بزرگداشت حکیم عمر خیام](https://serbia.mfa.gov.ir/portal/GeneralCategoryServices/15151): روز بزرگداشت حکیم عمر خیام.
- [International Museum Day](https://icom.museum/en/international-museum-day-2/): روز جهانی موزه و میراث فرهنگی.
- [ویژه نامه «ولادت امام رضا (ع)» - خیریه ...](https://babalhavaej-charity.ir/%D9%88%DB%8C%DA%98%D9%87-%D9%86%D8%A7%D9%85%D9%87-%D9%88%D9%84%D8%A7%D8%AF%D8%AA-%D8%A7%D9%85%D8%A7%D9%85-%D8%B1%D8%B6%D8%A7-%D8%B9/): ولادت امام  رضا علیه السلام.
- [1 خرداد ؛ روز بهره‌ وري و بهينه سازي مصرف](https://www.beytoote.com/art/decorum/efficiency3-conservation.html): روز بهره وری و بهینه سازی مصرف.
- [Mullā Ṣadrā | Mysticism, Transcendent Theosophy ...](https://www.britannica.com/biography/Mulla-Sadra): روز بزرگداشت ملاصدرا.
- [فروریختن ساختمان متروپل - ویکی‌پدیا، دانشنامهٔ آزاد](https://fa.wikipedia.org/wiki/%D9%81%D8%B1%D9%88%D8%B1%DB%8C%D8%AE%D8%AA%D9%86_%D8%B3%D8%A7%D8%AE%D8%AA%D9%85%D8%A7%D9%86_%D9%85%D8%AA%D8%B1%D9%88%D9%BE%D9%84): فروریختن ساختمان متروپل در آبادان.
- [۳ خردادفتح خرمشهر در عملیات بیت المقدس و روز مقاومت، ایثار و پیروزی - فراز انرژی](https://farazeenergy.ir/33018/%DB%B3-%D8%AE%D8%B1%D8%AF%D8%A7%D8%AF%D9%81%D8%AA%D8%AD-%D8%AE%D8%B1%D9%85%D8%B4%D9%87%D8%B1-%D8%AF%D8%B1-%D8%B9%D9%85%D9%84%DB%8C%D8%A7%D8%AA-%D8%A8%DB%8C%D8%AA-%D8%A7%D9%84%D9%85%D9%82%D8%AF%D8%B3/): فتح خرمشهر در عملیات بیت المقدس و روز مقاومت، ایثار و پیروزی.
- [چهارم خرداد ؛ « روز دزفول، روز ملی مقاومت و پایداری » - دانشگاه بوعلی سینا همدان](https://www.basu.ac.ir/w/%DA%86%D9%87%D8%A7%D8%B1%D9%85-%D8%AE%D8%B1%D8%AF%D8%A7%D8%AF-%D8%9B-%C2%AB-%D8%B1%D9%88%D8%B2-%D8%AF%D8%B2%D9%81%D9%88%D9%84%D8%8C-%D8%B1%D9%88%D8%B2-%D9%85%D9%84%DB%8C-%D9%85%D9%82%D8%A7%D9%88%D9%85%D8%AA-%D9%88-%D9%BE%D8%A7%DB%8C%D8%AF%D8%A7%D8%B1): روز دزفول، روز مقاومت و پایداری.
- [HORDĀD - Encyclopaedia Iranica](https://www.iranicaonline.org/articles/hordad/): خرداد روز،جشن خردادگان.
- [World No Tobacco Day](https://www.who.int/campaigns/world-no-tobacco-day): روز جهانی بدون دخانیات.
- [مرگ و تشییع سید روح‌الله خمینی](https://fa.wikipedia.org/wiki/%D9%85%D8%B1%DA%AF_%D9%88_%D8%AA%D8%B4%DB%8C%DB%8C%D8%B9_%D8%B3%DB%8C%D8%AF_%D8%B1%D9%88%D8%AD%E2%80%8C%D8%A7%D9%84%D9%84%D9%87_%D8%AE%D9%85%DB%8C%D9%86%DB%8C): رحلت حضرت امام خمینی.
- [قیام ۱۵ خرداد - ویکی‌پدیا، دانشنامهٔ آزاد](https://fa.wikipedia.org/wiki/%D9%82%DB%8C%D8%A7%D9%85_%DB%B1%DB%B5_%D8%AE%D8%B1%D8%AF%D8%A7%D8%AF): قیام 15 خرداد.
- [World Environment Day | United Nations](https://www.un.org/en/observances/environment-day): روز جهانی محیط زیست.
- [امام جواد علیه‌السلام - ویکی شیعه](https://fa.wikishia.net/view/%D8%A7%D9%85%D8%A7%D9%85_%D8%AC%D9%88%D8%A7%D8%AF_%D8%B9%D9%84%DB%8C%D9%87%E2%80%8C%D8%A7%D9%84%D8%B3%D9%84%D8%A7%D9%85): شهادت امام محمد تقی علیه السلام؛ ولادت امام محمد تقی علیه السلام.
- [World Crafts Council — Iran World Handicraft Week celebrations](https://www.wccinternational.org/post/iran-world-handicraft-week-celebrations-june-9-10-2024): روز جهانی صنایع دستی.
- [World Day Against Child Labour](https://www.un.org/en/observances/world-day-against-child-labour): روز جهانی مبارزه با کار کودکان.
- [25 خرداد، روز ملی گل و گیاه | فرصتی برای آشتی‌کردن با گل‌ها](https://www.golbazar.com/blog/25-khordad-roze-meli-gol-va-giah): روز ملی گل وگیاه.
- [امام محمد باقر علیه‌السلام - ویکی شیعه](https://fa.wikishia.net/view/%D8%A7%D9%85%D8%A7%D9%85_%D9%85%D8%AD%D9%85%D8%AF_%D8%A8%D8%A7%D9%82%D8%B1_%D8%B9%D9%84%DB%8C%D9%87%E2%80%8C%D8%A7%D9%84%D8%B3%D9%84%D8%A7%D9%85): شهادت امام محمد باقر علیه السلام.
- [World Blood Donor Day](https://www.who.int/campaigns/world-blood-donor-day): روز جهانی اهدای خون.
- [روز عرفه و دعا و نیایش به درگاه خداوند سبحان؛ اعمال وارده در این روز را بدانید](https://watan24.com/%D8%B1%D9%88%D8%B2-%D8%B9%D8%B1%D9%81%D9%87-%D9%88-%D8%AF%D8%B9%D8%A7-%D9%88-%D9%86%DB%8C%D8%A7%DB%8C%D8%B4-%D8%A8%D9%87-%D8%AF%D8%B1%DA%AF%D8%A7%D9%87-%D8%AE%D8%AF%D8%A7%D9%88%D9%86%D8%AF-%D8%B3/): روز عرفه.
- [Father's Day | 2026, Definition, History, Traditions, Celebration, & Facts](https://www.britannica.com/topic/Fathers-Day): روز جهانی پدر.
- [World Day to Combat Desertification and Drought](https://www.un.org/en/observances/desertification-day): روز جهانی بیابان زدایی.
- [عید قربان - ویکی‌پدیا، دانشنامهٔ آزاد](https://fa.wikipedia.org/wiki/%D8%B9%DB%8C%D8%AF_%D9%82%D8%B1%D8%A8%D8%A7%D9%86): عید سعید قربان.
- [زمین‌لرزه ۱۳۶۹ رودبار و منجیل](https://fa.wikipedia.org/wiki/%D8%B2%D9%85%DB%8C%D9%86%E2%80%8C%D9%84%D8%B1%D8%B2%D9%87_%DB%B1%DB%B3%DB%B6%DB%B9_%D8%B1%D9%88%D8%AF%D8%A8%D8%A7%D8%B1_%D9%88_%D9%85%D9%86%D8%AC%DB%8C%D9%84): سالروز زلزله رودبار و منجیل [1369خورشیدی].
- [ĀBRĪZAGĀN - Encyclopaedia Iranica](https://www.iranicaonline.org/articles/abrizagan/): جشن آب پاشونک، جشن آغاز تابستان.
- [علی النقی - ویکی‌پدیا، دانشنامهٔ آزاد](https://fa.wikipedia.org/wiki/%D8%B9%D9%84%DB%8C_%D8%A7%D9%84%D9%86%D9%82%DB%8C): ولادت امام علی النقی الهادی علیه السلام.
- [عید غدیر - ویکی شیعه](https://fa.wikishia.net/view/%D8%B9%DB%8C%D8%AF_%D8%BA%D8%AF%DB%8C%D8%B1): عید سعید غدیر خم.
- [Resources - World Drug Day](https://www.un.org/en/observances/end-drug-abuse-day/resources): روز جهانی مبارزه با مواد مخدر.
- [بمب‌گذاری در دفتر مرکزی حزب جمهوری اسلامی](https://fa.wikipedia.org/wiki/%D8%A8%D9%85%D8%A8%E2%80%8C%DA%AF%D8%B0%D8%A7%D8%B1%DB%8C_%D8%AF%D8%B1_%D8%AF%D9%81%D8%AA%D8%B1_%D9%85%D8%B1%DA%A9%D8%B2%DB%8C_%D8%AD%D8%B2%D8%A8_%D8%AC%D9%85%D9%87%D9%88%D8%B1%DB%8C_%D8%A7%D8%B3%D9%84%D8%A7%D9%85%DB%8C): انفجار دفتر حزب جمهوری اسلامی و شهادت دکتر بهشتی و 72 نفر از اعضای حزب؛ روز قوه قضاییه.
- [امام موسی کاظم علیه‌السلام - ویکی شیعه](https://fa.wikishia.net/view/%D8%A7%D9%85%D8%A7%D9%85_%D9%85%D9%88%D8%B3%DB%8C_%DA%A9%D8%A7%D8%B8%D9%85_%D8%B9%D9%84%DB%8C%D9%87%E2%80%8C%D8%A7%D9%84%D8%B3%D9%84%D8%A7%D9%85): ولادت امام موسی کاظم علیه السلام؛ شهادت امام موسی کاظم علیه السلام.
- [چند نکته درباره «روز مبارزه با سلاح‌های شیمیایی و میکروبی»](https://www.isna.ir/news/1404040804615/%DA%86%D9%86%D8%AF-%D9%86%DA%A9%D8%AA%D9%87-%D8%AF%D8%B1%D8%A8%D8%A7%D8%B1%D9%87-%D8%B1%D9%88%D8%B2-%D9%85%D8%A8%D8%A7%D8%B1%D8%B2%D9%87-%D8%A8%D8%A7-%D8%B3%D9%84%D8%A7%D8%AD-%D9%87%D8%A7%DB%8C-%D8%B4%DB%8C%D9%85%DB%8C%D8%A7%DB%8C%DB%8C-%D9%88-%D9%85%DB%8C%DA%A9%D8%B1%D9%88%D8%A8%DB%8C): روز مبارزه با سلاح های شیمیایی و میکروبی.
- [روز صنعت و معدن در تقویم سال ۱۴۰۵ چه روزی است؟](https://www.ilna.ir/%D8%A8%D8%AE%D8%B4-%D8%B3%D8%A7%DB%8C%D8%B1-%D8%B1%D8%B3%D8%A7%D9%86%D9%87-%D9%87%D8%A7-10/1805820-%D8%B1%D9%88%D8%B2-%D8%B5%D9%86%D8%B9%D8%AA-%D9%85%D8%B9%D8%AF%D9%86-%D8%AF%D8%B1-%D8%AA%D9%82%D9%88%DB%8C%D9%85-%D8%B3%D8%A7%D9%84-%DA%86%D9%87-%D8%B1%D9%88%D8%B2%DB%8C-%D8%A7%D8%B3%D8%AA): روز صنعت و معدن.
- [Bābak | Persian Revolution, Khorramdin, Zoroastrianism](https://www.britannica.com/biography/Babak-Iranian-religious-leader): زادروز بابک خرمدین، سپه‌سالار دلاور ایران.
- [ṢĀʾEB TABRIZI](https://www.iranicaonline.org/articles/saeb-tabrizi/): روز بزرگداشت صائب تبریزی.
- [پرواز شماره ۶۵۵ ایران ایر - ویکی‌پدیا، دانشنامهٔ آزاد](https://fa.wikipedia.org/wiki/%D9%BE%D8%B1%D9%88%D8%A7%D8%B2_%D8%B4%D9%85%D8%A7%D8%B1%D9%87_%DB%B6%DB%B5%DB%B5_%D8%A7%DB%8C%D8%B1%D8%A7%D9%86_%D8%A7%DB%8C%D8%B1): شلیک به پرواز 655 ایران ایر توسط ناو وینسنس [ 1367 خورشیدی ].
- [Visit Iran — Tiregan](https://visitiran.ir/en/festivals-ceremonies/tiregan): جشن تیرگان، بزرگداشت کمان کشیدن جان‌فدای ایران، آرش کمانگیر بر فراز البرز.
- [روز قلم - ویکی‌پدیا، دانشنامهٔ آزاد](https://fa.wikipedia.org/wiki/%D8%B1%D9%88%D8%B2_%D9%82%D9%84%D9%85): روز قلم.
- [روز جهانی جشن خام خوار چه روزی است ؟ | معرفی رژیم غذایی](https://lahzeakhar.com/event-full-Information/10-%D8%AC%D8%B4%D9%86-%D8%AE%D8%A7%D9%85-%D8%AE%D9%88%D8%A7%D8%B1): جشن خام خواری.
- [از خوارزمی تا هوش مصنوعی؛ روز ملی فناوری اطلاعات یادآور میراث دانش ایرانی](https://www.yjc.ir/fa/news/9107485/%D8%A7%D8%B2-%D8%AE%D9%88%D8%A7%D8%B1%D8%B2%D9%85%DB%8C-%D8%AA%D8%A7-%D9%87%D9%88%D8%B4-%D9%85%D8%B5%D9%86%D9%88%D8%B9%DB%8C-%D8%B1%D9%88%D8%B2-%D9%85%D9%84%DB%8C-%D9%81%D9%86%D8%A7%D9%88%D8%B1%DB%8C-%D8%A7%D8%B7%D9%84%D8%A7%D8%B9%D8%A7%D8%AA-%DB%8C%D8%A7%D8%AF%D8%A2%D9%88%D8%B1-%D9%85%DB%8C%D8%B1%D8%A7%D8%AB-%D8%AF%D8%A7%D9%86%D8%B4-%D8%A7%DB%8C%D8%B1%D8%A7%D9%86%DB%8C): زادروز محمد خوارزمی، ریاضیدان و فیلسوف ایرانی و روز ملی فناوری اطلاعات.
- [25 تیر ماه روز بهزیستی و تامین اجتماعی](https://www.beytoote.com/art/decorum/persian3-date2-welfare.html): روز بهزیستی و تامین اجتماعی.
- [تاسوعا - ویکی‌پدیا، دانشنامهٔ آزاد](https://fa.wikipedia.org/wiki/%D8%AA%D8%A7%D8%B3%D9%88%D8%B9%D8%A7): تاسوعای حسینی.
- [Ashura | Islam, Muharram, Shi'i and Sunni, Martyrdom of Husayn ...](https://www.britannica.com/topic/Ashura-Islamic-holy-day): عاشورای حسینی.
- [قطعنامه ۵۹۸ شورای امنیت - ویکی‌پدیا، دانشنامهٔ آزاد](https://fa.wikipedia.org/wiki/%D9%82%D8%B7%D8%B9%D9%86%D8%A7%D9%85%D9%87_%DB%B5%DB%B9%DB%B8_%D8%B4%D9%88%D8%B1%D8%A7%DB%8C_%D8%A7%D9%85%D9%86%DB%8C%D8%AA): اعلام پذیرش قطعنامه 598 شورای امنیت از سوی ایران [ 1367 خورشیدی ].
- [شهادت امام سجاد](https://fa.wikifeqh.ir/%D8%B4%D9%87%D8%A7%D8%AF%D8%AA_%D8%A7%D9%85%D8%A7%D9%85_%D8%B3%D8%AC%D8%A7%D8%AF): شهادت  امام زین العابدین علیه السلام.
- [AMURDĀD - Encyclopaedia Iranica](https://www.iranicaonline.org/articles/amurdad-pahl/): اَمرداد روز،جشن  اَمردادگان.
- [As-Suhrawardī | Islamic philosopher, Sufi master, poet](https://www.britannica.com/biography/as-Suhrawardi): روز بزرگداشت شیخ شهاب الدین سهروردی.
- [چله تموز - ویکی‌پدیا، دانشنامهٔ آزاد](https://fa.wikipedia.org/wiki/%DA%86%D9%84%D9%87_%D8%AA%D9%85%D9%88%D8%B2): جشن چله تابستان.
- [World Breastfeeding Week](https://www.who.int/campaigns/world-breastfeeding-week): آغاز هفته جهانی شیردهی.
- [فرمان مشروطیت - ویکی‌پدیا، دانشنامهٔ آزاد](https://fa.wikipedia.org/wiki/%D9%81%D8%B1%D9%85%D8%A7%D9%86_%D9%85%D8%B4%D8%B1%D9%88%D8%B7%DB%8C%D8%AA): سالروز صدور فرمان مشروطیت.
- [روز خبرنگار - ویکی‌پدیا، دانشنامهٔ آزاد](https://fa.wikipedia.org/wiki/%D8%B1%D9%88%D8%B2_%D8%AE%D8%A8%D8%B1%D9%86%DA%AF%D8%A7%D8%B1): روز خبرنگار.
- [About - Left Handers Day](https://lefthandersday.com/about): روز جهانی چپ دست ها.
- [کودتای ۲۸ مرداد - ویکی‌پدیا، دانشنامهٔ آزاد](https://fa.wikipedia.org/wiki/%DA%A9%D9%88%D8%AF%D8%AA%D8%A7%DB%8C_%DB%B2%DB%B8_%D9%85%D8%B1%D8%AF%D8%A7%D8%AF): سالروز وقایع 28 مرداد پس از برکناری محمد مصدق‌السلطنه.
- [آتش‌سوزی سینما رکس آبادان - ویکی‌پدیا، دانشنامهٔ آزاد](https://fa.wikipedia.org/wiki/%D8%A2%D8%AA%D8%B4%E2%80%8C%D8%B3%D9%88%D8%B2%DB%8C_%D8%B3%DB%8C%D9%86%D9%85%D8%A7_%D8%B1%DA%A9%D8%B3_%D8%A2%D8%A8%D8%A7%D8%AF%D8%A7%D9%86): سالروز فاجعه آتش زدن سینما رکس آبادان.
- [About World Photography Day](https://www.worldphotographyday.com/about.html): روز جهانی عکاسی.
- [اول شهریور ماه، بزرگداشت ابوعلی سینا و روز پزشک مبارک](https://basu.ac.ir/en/w/%D8%A7%D9%88%D9%84-%D8%B4%D9%87%D8%B1%DB%8C%D9%88%D8%B1-%D9%85%D8%A7%D9%87%D8%8C-%D8%A8%D8%B2%D8%B1%DA%AF%D8%AF%D8%A7%D8%B4%D8%AA-%D8%A7%D8%A8%D9%88%D8%B9%D9%84%DB%8C-%D8%B3%DB%8C%D9%86%D8%A7-%D9%88-%D8%B1%D9%88%D8%B2-%D9%BE%D8%B2%D8%B4%DA%A9-%D9%85%D8%A8): روز بزرگداشت ابوعلی سینا و روز پزشک.
- [2 شهریور؛ آغاز هفته دولت](https://www.beytoote.com/art/decorum/september3-beginning2-week.html): آغاز هفته دولت.
- [Cyrus the Great | Bible, Alexander the Great, Empire, Death, Biography, & ...](https://www.britannica.com/biography/Cyrus-the-Great): زادروز کوروش بزرگ.
- [شهریورگان - ویکی‌پدیا، دانشنامهٔ آزاد](https://fa.wikipedia.org/wiki/%D8%B4%D9%87%D8%B1%DB%8C%D9%88%D8%B1%DA%AF%D8%A7%D9%86): شهریور روز،جشن شهریورگان.
- [اربعین حسینی - ویکی شیعه](https://fa.wikishia.net/view/%D8%A7%D8%B1%D8%A8%D8%B9%DB%8C%D9%86_%D8%AD%D8%B3%DB%8C%D9%86%DB%8C): اربعین حسینی.
- [روز داروساز گرامی باد - دانشکده داروسازی و علوم دارویی](https://pharm.mui.ac.ir/fa/%D8%B1%D9%88%D8%B2-%D8%AF%D8%A7%D8%B1%D9%88%D8%B3%D8%A7%D8%B2-%DA%AF%D8%B1%D8%A7%D9%85%DB%8C-%D8%A8%D8%A7%D8%AF): روز بزرگداشت محمدبن زکریای رازی و روز داروساز.
- [انفجار در ساختمان نخست‌وزیری جمهوری اسلامی ایران](https://fa.wikipedia.org/wiki/%D8%A7%D9%86%D9%81%D8%AC%D8%A7%D8%B1_%D8%AF%D8%B1_%D8%AF%D9%81%D8%AA%D8%B1_%D9%86%D8%AE%D8%B3%D8%AA%E2%80%8C%D9%88%D8%B2%DB%8C%D8%B1%DB%8C_%D8%AC%D9%85%D9%87%D9%88%D8%B1%DB%8C_%D8%A7%D8%B3%D9%84%D8%A7%D9%85%DB%8C_%D8%A7%DB%8C%D8%B1%D8%A7%D9%86): انفجار در دفتر نخست‌وزیری جمهوری اسلامی ایران، روز مبارزه با تروریسم.
- [11 شهریور؛ روز ملی صنعت چاپ](https://www.beytoote.com/art/decorum/persian3-date2-printing.html): روزصنعت چاپ.
- [رحلت پیامبر(ص) - ویکی شیعه](https://fa.wikishia.net/view/%D8%B1%D8%AD%D9%84%D8%AA_%D9%BE%DB%8C%D8%A7%D9%85%D8%A8%D8%B1(%D8%B5)): رحلت  رسول اکرم؛شهادت امام حسن مجتبی علیه السلام.
- [رئیسعلی دلواری - ویکی‌پدیا، دانشنامهٔ آزاد](https://fa.wikipedia.org/wiki/%D8%B1%D8%A6%DB%8C%D8%B3%D8%B9%D9%84%DB%8C_%D8%AF%D9%84%D9%88%D8%A7%D8%B1%DB%8C): سالروز شهادت رئیسعلی دلواری، سردار بزرگ میهن و فرمانده قیام جنوب علیه اشغالگران انگلیسی.
- [Al-Bīrūnī | Persian Scholar, Astronomer, Mathematician & ...](https://www.britannica.com/biography/al-Biruni): روز بزرگداشت ابوریحان بیرونی.
- [شهادت امام رضا علیه السلام - دانشنامه اسلامی](https://wiki.ahlolbait.com/%D8%B4%D9%87%D8%A7%D8%AF%D8%AA_%D8%A7%D9%85%D8%A7%D9%85_%D8%B1%D8%B6%D8%A7_%D8%B9%D9%84%DB%8C%D9%87_%D8%A7%D9%84%D8%B3%D9%84%D8%A7%D9%85): شهادت امام رضا علیه السلام.
- [هجرت به مدینه - ویکی شیعه](https://fa.wikishia.net/view/%D9%87%D8%AC%D8%B1%D8%AA_%D8%A8%D9%87_%D9%85%D8%AF%DB%8C%D9%86%D9%87): هجرت پیامبر اکرم از مکه به مدینه.
- [World Suicide Prevention Day](https://www.who.int/campaigns/world-suicide-prevention-day): روز جهانی پیشگیری از خودکشی.
- [جشن سینمای ایران - ویکی‌پدیا، دانشنامهٔ آزاد](https://fa.wikipedia.org/wiki/%D8%AC%D8%B4%D9%86_%D8%B3%DB%8C%D9%86%D9%85%D8%A7%DB%8C_%D8%A7%DB%8C%D8%B1%D8%A7%D9%86): روز سینما.
- [حملات ۱۱ سپتامبر - ویکی‌پدیا، دانشنامهٔ آزاد](https://fa.wikipedia.org/wiki/%D8%AD%D9%85%D9%84%D8%A7%D8%AA_%DB%B1%DB%B1_%D8%B3%D9%BE%D8%AA%D8%A7%D9%85%D8%A8%D8%B1): حمله به برج‌های دوقلوی مرکز تجارت جهانی.
- [امام حسن عسکری علیه‌السلام - ویکی شیعه](https://fa.wikishia.net/view/%D8%A7%D9%85%D8%A7%D9%85_%D8%AD%D8%B3%D9%86_%D8%B9%D8%B3%DA%A9%D8%B1%DB%8C_%D8%B9%D9%84%DB%8C%D9%87%E2%80%8C%D8%A7%D9%84%D8%B3%D9%84%D8%A7%D9%85): شهادت امام حسن عسکری علیه السلام؛ ولادت امام حسن عسکری علیه السلام.
- [Programmer's Day](https://en.wikipedia.org/wiki/Programmer%27s_Day): روز گرامیداشت برنامه نویسان.
- [Mawlid | Meaning, Importance, Celebration, & Facts](https://www.britannica.com/topic/mawlid): میلاد رسول اکرم به روایت اهل سنت.
- [27 شهریور؛ روز شعر و ادب پارسی و روز بزرگداشت استاد شهریار](https://www.beytoote.com/art/decorum/persian3-literature2-master.html): روز شعر و ادب پارسی و  روز بزرگداشت استاد شهریار.
- [هفته دفاع مقدس - ویکی‌پدیا، دانشنامهٔ آزاد](https://fa.wikipedia.org/wiki/%D9%87%D9%81%D8%AA%D9%87_%D8%AF%D9%81%D8%A7%D8%B9_%D9%85%D9%82%D8%AF%D8%B3): آغاز هفته دفاع مقدس.
- [۱۷ ربیع‌الاول - ویکی شیعه](https://fa.wikishia.net/view/%DB%B1%DB%B7_%D8%B1%D8%A8%DB%8C%D8%B9%E2%80%8C%D8%A7%D9%84%D8%A7%D9%88%D9%84): میلاد رسول اکرم و امام جعفر صادق علیه السلام.
- [International Day of Peace | United Nations](https://www.un.org/en/observances/international-day-peace): روز جهانی صلح.
- [حمله مغول به ایران](https://fa.wikipedia.org/wiki/%D8%AD%D9%85%D9%84%D9%87_%D9%85%D8%BA%D9%88%D9%84_%D8%A8%D9%87_%D8%A7%DB%8C%D8%B1%D8%A7%D9%86): آغاز حمله مغول به ایران در پاییز 598 خورشیدی.
- [گرامیداشت روز سرباز 1405 و تجلیل از زحمات سربازان وطن](https://www.ghatreh.com/news/nn14050756537292726272/%DA%AF%D8%B1%D8%A7%D9%85%DB%8C%D8%AF%D8%A7%D8%B4%D8%AA-%D8%B1%D9%88%D8%B2-%D8%B3%D8%B1%D8%A8%D8%A7%D8%B2-%D8%AA%D8%AC%D9%84%DB%8C%D9%84-%D8%B2%D8%AD%D9%85%D8%A7%D8%AA-%D8%B3%D8%B1%D8%A8%D8%A7%D8%B2%D8%A7%D9%86-%D9%88%D8%B7%D9%86): روز گرامیداشت سربازان وطن.
- [World Tourism Day 2026](https://www.untourism.int/world-tourism-day-2026): روز جهانی جهانگردی.
- [تاریخ دقیق روز آتش نشانی و ایمنی در تقویم سال ۱۴۰۵ چه روزی است؟](https://www.ilna.ir/%D8%A8%D8%AE%D8%B4-%D8%B3%D8%A7%DB%8C%D8%B1-%D8%B1%D8%B3%D8%A7%D9%86%D9%87-%D9%87%D8%A7-10/1845523-%D8%AA%D8%A7%D8%B1%DB%8C%D8%AE-%D8%AF%D9%82%DB%8C%D9%82-%D8%B1%D9%88%D8%B2-%D8%A2%D8%AA%D8%B4-%D9%86%D8%B4%D8%A7%D9%86%DB%8C-%D8%A7%DB%8C%D9%85%D9%86%DB%8C-%D8%AF%D8%B1-%D8%AA%D9%82%D9%88%DB%8C%D9%85-%D8%B3%D8%A7%D9%84-%DA%86%D9%87-%D8%B1%D9%88%D8%B2%DB%8C-%D8%A7%D8%B3%D8%AA): روز آتش نشانی و ایمنی.
- [سقوط هواپیمای سی-۱۳۰ (۱۳۶۰)](https://fa.wikipedia.org/wiki/%D8%B3%D9%82%D9%88%D8%B7_%D9%87%D9%88%D8%A7%D9%BE%DB%8C%D9%85%D8%A7%DB%8C_%D8%B3%DB%8C-%DB%B1%DB%B3%DB%B0_(%DB%B1%DB%B3%DB%B6%DB%B0)): سقوط هواپیمای حامل جمعی از فرماندهان جنگ (کلاهدوز، نامجو، فلاحی، فکوری، جهان آرا) در سال 1360.
- [University of Manchester — Divan-i Shams-i Tabrizi](https://www.digitalcollections.manchester.ac.uk/view/MS-PERSIAN-00539/6): روز بزرگداشت شمس تبریزی.
- [Rumi | Biography, Poems, & Facts](https://www.britannica.com/biography/Rumi): روزبزرگداشت مولوی.
- [International Week of Deaf People 2026](https://wfdeaf.org/international-week-of-deaf-people-2026/): روز جهانی ناشنوایان.
- [International Translation Day | United Nations](https://www.un.org/en/observances/international-translation-day): روز جهانی ترجمه و مترجم.
- [Encyclopaedia Iranica — Mehragan](https://www.iranicaonline.org/articles/mehragan/): مهر روز،جشن مهرگان.
- [International Day of Older Persons](https://www.un.org/en/observances/older-persons-day): روز جهانی سالمندان.
- [World Space Week | United Nations](https://www.un.org/en/observances/world-space-week): آغاز هفته جهانی فضا.
- [روز دامپزشکی](https://www.irna.ir/tag/%D8%B1%D9%88%D8%B2+%D8%AF%D8%A7%D9%85%D9%BE%D8%B2%D8%B4%DA%A9%DB%8C): روز دامپزشکی.
- [World Teachers' Day](https://www.unesco.org/en/days/teachers): روز جهانی معلم.
- [روز کودک - ویکی‌پدیا، دانشنامهٔ آزاد](https://fa.wikipedia.org/wiki/%D8%B1%D9%88%D8%B2_%DA%A9%D9%88%D8%AF%DA%A9): روز ملی کودک.
- [World Post Day](https://www.upu.int/en/universal-postal-union/outreach-campaigns/world-post-day): روز جهانی پست.
- [بیستمین سالگرد روز جهانی مبارزه با مجازات اعدام مجازات اعدام: جاده ای سنگ فرش شده با شکنجه](https://worldcoalition.org/fa/campagne/%D8%A8%DB%8C%D8%B3%D8%AA%D9%85%DB%8C%D9%86-%D8%B3%D8%A7%D9%84%DA%AF%D8%B1%D8%AF-%D8%B1%D9%88%D8%B2-%D8%AC%D9%87%D8%A7%D9%86%DB%8C-%D9%85%D8%A8%D8%A7%D8%B1%D8%B2%D9%87-%D8%A8%D8%A7-%D9%85%D8%AC%D8%A7/): روز جهانی مبارزه با حکم اعدام.
- [Hafez | Biography, History, Books, & Poems](https://www.britannica.com/biography/Hafez): روز بزرگداشت حافظ.
- [International Day of the Girl Child](https://www.un.org/en/observances/girl-child-day): روز جهانی دختر.
- [21 مهرماه؛ جشن پیروزی کاوه و فریدون](https://www.beytoote.com/art/decorum/october3-celebrates2-kaveh.html): روز پیروزی کاوه و فریدون بر ضحاک.
- [World Standards Day](https://www.iso.org/world-standards-day.html): روز جهانی استاندارد.
- [وفات حضرت معصومه](https://fa.wikifeqh.ir/%D9%88%D9%81%D8%A7%D8%AA_%D8%AD%D8%B6%D8%B1%D8%AA_%D9%85%D8%B9%D8%B5%D9%88%D9%85%D9%87): وفات حضرت معصومه سلام الله علیها.
- [White Cane Awareness Day](https://nfb.org/programs-services/blind-equality-achievement-month/white-cane-awareness-day): روز جهانی عصای سفید.
- [Home | World Food Day](https://www.fao.org/world-food-day/en): روز جهانی غذا.
- [26 مهرماه؛ روز تربیت بدنی و ورزش](https://www.beytoote.com/art/decorum/october3-day2-sport.html): روز تربیت بدنی و ورزش.
- [International Day for the Eradication of Poverty](https://www.un.org/en/observances/day-for-eradicating-poverty): روز جهانی ریشه کنی فقر.
- [SATTĀR KHAN - Encyclopaedia Iranica](https://www.iranicaonline.org/articles/sattar-khan-one-of-the-most-popular-heroes-from-tabriz-who-defended-the-town-during-the-lesser-autocracy-in-1908-09/): زادروز ستارخان ملقب به سردار ملی و از سرداران جنبش مشروطه ایران.
- [روز ملی کوهنورد ۱۴۰۴ چه روزی است؟ چند شنبه و چندمه؟](https://www.alamto.com/calendar/national-mountaineer-day): روز ملی کوهنورد.
- [اول آبان ماه روز آمار و برنامه ریزی گرامی باد](https://favanaco.com/%D8%A7%D9%88%D9%84-%D8%A2%D8%A8%D8%A7%D9%86-%D9%85%D8%A7%D9%87-%D8%B1%D9%88%D8%B2-%D8%A2%D9%85%D8%A7%D8%B1-%D9%88-%D8%A8%D8%B1%D9%86%D8%A7%D9%85%D9%87-%D8%B1%DB%8C%D8%B2%DB%8C-%DA%AF%D8%B1%D8%A7%D9%85/): روز آمار و برنامه ریزی.
- [BAYHAQĪ, ABU'L-FAŻL](https://www.iranicaonline.org/articles/bayhaqi-abul-fazl-mohammad-b/): روز بزرگداشت ابوالفضل بیهقی، تاریخ‌نگار و نویسنده ایرانی.
- [روز کوروش بزرگ - ویکی‌پدیا، دانشنامهٔ آزاد](https://fa.wikipedia.org/wiki/%D8%B1%D9%88%D8%B2_%DA%A9%D9%88%D8%B1%D9%88%D8%B4_%D8%A8%D8%B2%D8%B1%DA%AF): سالروز ورود کوروش بزرگ به بابل در سال 539 پیش از میلاد.
- [آب را چون نیاکانمان پاس بداریم](https://www.cgie.org.ir/popup/fa/system/contentprint/217132): آبان روز، جشن آبانگان.
- [روز دانش‌آموز - ویکی‌پدیا، دانشنامهٔ آزاد](https://fa.wikipedia.org/wiki/%D8%B1%D9%88%D8%B2_%D8%AF%D8%A7%D9%86%D8%B4%E2%80%8C%D8%A2%D9%85%D9%88%D8%B2): روز دانش آموز.
- [چرا 14 آبان روز ملّی مازندران شد؟](https://www.isna.ir/news/95081309193/%DA%86%D8%B1%D8%A7-14-%D8%A2%D8%A8%D8%A7%D9%86-%D8%B1%D9%88%D8%B2-%D9%85%D9%84%DB%8C-%D9%85%D8%A7%D8%B2%D9%86%D8%AF%D8%B1%D8%A7%D9%86-%D8%B4%D8%AF): روز ملّی مازندران.
- [جشن میانه پاییز و پیشینه آن در ایران باستان](https://www.kojaro.com/history-art-culture/196846-mid-autumn-festival/): جشن میانه پاییز.
- [ولادت حضرت زینب (س) و روز پرستار گرامی باد](https://elernpars.org/article/happy-the-birth-of-zainab-peace-be-upon-her-and-the-nurse-day): ولادت حضرت زینب سلام الله علیها و روز پرستار و بهورز.
- [18 آبان روز ملی کیفیت + جایزه ملی کیفیت ایران](https://www.ski.ir/blog/%D8%A7%D8%B9%D9%84%D8%A7%D9%86%D8%A7%D8%AA/85-18-%D8%A2%D8%A8%D8%A7%D9%86-%D8%B1%D9%88%D8%B2-%D9%85%D9%84%DB%8C-%DA%A9%DB%8C%D9%81%DB%8C%D8%AA-+-%D8%AC%D8%A7%DB%8C%D8%B2%D9%87-%D9%85%D9%84%DB%8C-%DA%A9%DB%8C%D9%81%DB%8C%D8%AA-%D8%A7%DB%8C%D8%B1%D8%A7%D9%86.html): روز ملی کیفیت.
- [روز کتاب و کتاب‌خوانی؛ اهمیت، فواید و راه‌های ترویج مطالعه](https://jangal.com/blog/travel-to-the-world-of-books/): روز کتاب و کتابخوانی.
- [World Diabetes Day](https://www.who.int/campaigns/world-diabetes-day): روز جهانی دیابت.
- [روز جهانی مرد](https://fa.wikipedia.org/wiki/%D8%B1%D9%88%D8%B2_%D8%AC%D9%87%D8%A7%D9%86%DB%8C_%D9%85%D8%B1%D8%AF): روز جهانی آقایان.
- [World Children's Day | United Nations](https://www.un.org/en/observances/world-childrens-day): روز جهانی کودک.
- [روز آذر جشن](https://www.fardayetaze.ir/calendar/persian-calender/%D8%A2%D8%B0%D8%B1-%D8%AC%D8%B4%D9%86): آذر جشن.
- [World Philosophy Day](https://www.unesco.org/en/days/philosophy): روز جهانی فلسفه.
- [5 آذر سالروز تشکیل بسیج مستضعفین به فرمان امام خمینی (ره) و روز بسیج](https://www.ilam.ac.ir/news/show/?ihwfszshy-5-%D8%A2%D8%B0%D8%B1-%D8%B3%D8%A7%D9%84%D8%B1%D9%88%D8%B2-%D8%AA%D8%B4%DA%A9%D9%8A%D9%84-%D8%A8%D8%B3%D9%8A%D8%AC-%D9%85%D8%B3%D8%AA%D8%B6%D8%B9%D9%81%D9%8A%D9%86-%D8%A8%D9%87-%D9%81%D8%B1%D9%85%D8%A7%D9%86-%D8%A7%D9%85%D8%A7%D9%85-%D8%AE%D9%85%D9%8A%D9%86%D9%8A-%D8%B1%D9%87-%D9%88-%D8%B1%D9%88%D8%B2-%D8%A8%D8%B3%D9%8A%D8%AC): روز بسیج مستضعفان.
- [International Day for the Elimination of Violence against Women](https://www.un.org/en/observances/ending-violence-against-women-day): روز جهانی مبارزه با خشونت علیه زنان.
- [عملیات مروارید - ویکی‌پدیا، دانشنامهٔ آزاد](https://fa.wikipedia.org/wiki/%D8%B9%D9%85%D9%84%DB%8C%D8%A7%D8%AA_%D9%85%D8%B1%D9%88%D8%A7%D8%B1%DB%8C%D8%AF): سالروز عملیات مروارید و روز نیروی دریایی.
- [جشن آذرگان؛ جشن آتش، روشنایی و پاکی در فرهنگ ایران باستان](https://www.cgie.org.ir/fa/news/287402/%D8%AC%D8%B4%D9%86-%D8%A2%D8%B0%D8%B1%DA%AF%D8%A7%D9%86%D8%9B-%D8%AC%D8%B4%D9%86-%D8%A2%D8%AA%D8%B4%D8%8C-%D8%B1%D9%88%D8%B4%D9%86%D8%A7%DB%8C%DB%8C-%D9%88-%D9%BE%D8%A7%DA%A9%DB%8C-%D8%AF%D8%B1-%D9%81%D8%B1%D9%87%D9%86%DA%AF-%D8%A7%DB%8C%D8%B1%D8%A7%D9%86-%D8%A8%D8%A7%D8%B3%D8%AA%D8%A7%D9%86): جشن آذرگان ،آذر روز.
- [World AIDS Day 2026](https://www.who.int/campaigns/world-aids-day/2026): روز جهانی ایدز.
- [درباره پژوهشکده بیمه](https://www.irc.ac.ir/fa-IR/Irc/6293/page/%D8%AF%D8%B1%D8%A8%D8%A7%D8%B1%D9%87-%D9%BE%DA%98%D9%88%D9%87%D8%B4%DA%A9%D8%AF%D9%87-%D8%A8%DB%8C%D9%85%D9%87): روز بیمه.
- [International Day of Persons with Disabilities](https://www.un.org/en/observances/day-of-persons-with-disabilities): روز جهانی معلولان.
- [شهادت حضرت فاطمه(س) - ویکی شیعه](https://fa.wikishia.net/view/%D8%B4%D9%87%D8%A7%D8%AF%D8%AA_%D8%AD%D8%B6%D8%B1%D8%AA_%D9%81%D8%A7%D8%B7%D9%85%D9%87(%D8%B3)): شهادت حضرت فاطمه زهرا سلام الله علیها.
- [روز حسابدار - ویکی‌پدیا، دانشنامهٔ آزاد](https://fa.wikipedia.org/wiki/%D8%B1%D9%88%D8%B2_%D8%AD%D8%B3%D8%A7%D8%A8%D8%AF%D8%A7%D8%B1): روز حسابدار.
- [روز دانشجو - ویکی‌پدیا، دانشنامهٔ آزاد](https://fa.wikipedia.org/wiki/%D8%B1%D9%88%D8%B2_%D8%AF%D8%A7%D9%86%D8%B4%D8%AC%D9%88): روز دانشجو.
- [Human Rights Day](https://www.un.org/en/observances/human-rights-day): روز جهانی حقوق بشر.
- [International Mountain Day l 11 December](https://www.un.org/en/observances/mountain-day): روز جهانی کوهستان.
- [غائله آذربایجان - ویکی‌پدیا، دانشنامهٔ آزاد](https://fa.wikipedia.org/wiki/%D8%BA%D8%A7%D8%A6%D9%84%D9%87_%D8%A2%D8%B0%D8%B1%D8%A8%D8%A7%DB%8C%D8%AC%D8%A7%D9%86): سالروز نجات آذربایجان.
- [عناوین روزهای هفته پژوهش - دانشگاه علم و صنعت ایران - معاونت پژوهش و فناوری](https://cmi.iust.ac.ir/content/22664/): روز پژوهش و فنآوری.
- [Yaldā/Chella](https://ich.unesco.org/en/RL/yald-chella-01877): جشن شب یلدا، شب چلّه.
- [خرم‌روز - ویکی‌پدیا، دانشنامهٔ آزاد](https://fa.wikipedia.org/wiki/%D8%AE%D8%B1%D9%85%E2%80%8C%D8%B1%D9%88%D8%B2): روز میلاد خورشید؛ جشن خرم روز، نخستین جشن دیگان.
- [چرا تولد حضرت زهرا(س) را روز مادر و زن اعلام کردند؟ - نمناک](https://namnak.com/mothers-day-in-iran.p80064): ولادت حضرت فاطمه زهرا سلام الله علیها و روز مادر.
- [M 6.6 - 13 km SSW of Bam, Iran - Earthquake Hazards Program](https://earthquake.usgs.gov/earthquakes/eventpage/usp000cg2d/executive): زمین لرزه ی بم [1382 خورشیدی].
- [کریسمس - ویکی‌پدیا، دانشنامهٔ آزاد](https://fa.wikipedia.org/wiki/%DA%A9%D8%B1%DB%8C%D8%B3%D9%85%D8%B3): جشن کریسمس.
- [مرگ زرتشت - ویکی‌پدیا، دانشنامهٔ آزاد](https://fa.wikipedia.org/wiki/%D9%85%D8%B1%DA%AF_%D8%B2%D8%B1%D8%AA%D8%B4%D8%AA): سالروز شهادت اَشو زرتشت، اَبَراِنسان بزرگ تاریخ.
- [عملیات کربلای ۴ - ویکی‌پدیا، دانشنامهٔ آزاد](https://fa.wikipedia.org/wiki/%D8%B9%D9%85%D9%84%DB%8C%D8%A7%D8%AA_%DA%A9%D8%B1%D8%A8%D9%84%D8%A7%DB%8C_%DB%B4): سالروز عملیات کربلای 4 [1365 خورشیدی].
- [روزشمار: ۲۳ دی؛ دی به دین روز، چهارمین جشن دیگان](https://www.kojaro.com/var/124387-calendar-dey-23-dey-day-religion-fourth-deygan-celebration/): دی به آذر روز، دومین جشن دیگان؛ دی به دین روز، چهارمین جشن دیگان.
- [یعقوب لیث - ویکی‌پدیا، دانشنامهٔ آزاد](https://fa.wikipedia.org/wiki/%DB%8C%D8%B9%D9%82%D9%88%D8%A8_%D9%84%DB%8C%D8%AB): روز بزرگداشت یعقوب لیث صفاری (رادمان پورماهک) نخستین پادشاه ایرانی پس از اسلام.
- [اشغال تبریز توسط روس‌ها (۱۹۱۱)](https://fa.wikipedia.org/wiki/%D8%A7%D8%B4%D8%BA%D8%A7%D9%84_%D8%AA%D8%A8%D8%B1%DB%8C%D8%B2_%D8%AA%D9%88%D8%B3%D8%B7_%D8%B1%D9%88%D8%B3%E2%80%8C%D9%87%D8%A7_(%DB%B1%DB%B9%DB%B1%DB%B1)): اعدام میهن‌پرستان آذری در تبریز توسط قوای اشغالگر روس [1290 خورشیدی].
- [New Year festival | Definition, History, Traditions, & Facts](https://www.britannica.com/topic/New-Year-festival): جشن آغاز سال نو میلادی.
- [ولادت امام محمدباقر](https://fa.wikifeqh.ir/%D9%85%DB%8C%D9%84%D8%A7%D8%AF_%D8%A7%D9%85%D8%A7%D9%85_%D9%85%D8%AD%D9%85%D8%AF%D8%A8%D8%A7%D9%82%D8%B1): ولادت  امام محمد باقر علیه السلام.
- [شهادت سردار حاج قاسم سلیمانی  ۱۳۹۸ خورشیدی ](https://shmu.ac.ir/fa/calendar/1320/%D8%B4%D9%87%D8%A7%D8%AF%D8%AA-%D8%B3%D8%B1%D8%AF%D8%A7%D8%B1-%D8%AD%D8%A7%D8%AC-%D9%82%D8%A7%D8%B3%D9%85-%D8%B3%D9%84%DB%8C%D9%85%D8%A7%D9%86%DB%8C-%DB%B1%DB%B3%DB%B9%DB%B8-%D8%AE%D9%88%D8%B1%D8%B4%DB%8C%D8%AF%DB%8C-): شهادت سردار حاج قاسم سلیمانی [1398 خورشیدی].
- [روزشمار: ۱۵ دی؛ دی به مهر روز، سومین جشن دیگان](https://www.kojaro.com/var/124242-calendar-dey-15-dey-mehr-dey-third-deygan-celebration/): دی به مهر روز، سومین جشن دیگان.
- [امام هادی علیه‌السلام - ویکی شیعه](https://fa.wikishia.net/view/%D8%A7%D9%85%D8%A7%D9%85_%D9%87%D8%A7%D8%AF%DB%8C_%D8%B9%D9%84%DB%8C%D9%87%E2%80%8C%D8%A7%D9%84%D8%B3%D9%84%D8%A7%D9%85): شهادت امام علی النقی الهادی علیه السلام.
- [حادثه نفت‌کش سانچی - ویکی‌پدیا، دانشنامهٔ آزاد](https://fa.wikipedia.org/wiki/%D8%AD%D8%A7%D8%AF%D8%AB%D9%87_%D9%86%D9%81%D8%AA%E2%80%8C%DA%A9%D8%B4_%D8%B3%D8%A7%D9%86%DA%86%DB%8C): غرق شدن کشتی سانچی [1396 خورشیدی].
- [پرواز ۷۵۲ هواپیمایی بین‌المللی اوکراین](https://fa.wikipedia.org/wiki/%D9%BE%D8%B1%D9%88%D8%A7%D8%B2_%DB%B7%DB%B5%DB%B2_%D9%87%D9%88%D8%A7%D9%BE%DB%8C%D9%85%D8%A7%DB%8C%DB%8C_%D8%A8%DB%8C%D9%86%E2%80%8C%D8%A7%D9%84%D9%85%D9%84%D9%84%DB%8C_%D8%A7%D9%88%DA%A9%D8%B1%D8%A7%DB%8C%D9%86): شلیک به پرواز 752 هواپیمایی اوکراین [1398 خورشیدی].
- [مرگ و تشییع اکبر هاشمی رفسنجانی](https://fa.wikipedia.org/wiki/%D9%85%D8%B1%DA%AF_%D9%88_%D8%AA%D8%B4%DB%8C%DB%8C%D8%B9_%D8%A7%DA%A9%D8%A8%D8%B1_%D9%87%D8%A7%D8%B4%D9%85%DB%8C_%D8%B1%D9%81%D8%B3%D9%86%D8%AC%D8%A7%D9%86%DB%8C): درگذشت اکبر هاشمی رفسنجانی [1395 خورشیدی].
- [سالروز قتل امیرکبیر به دستور ناصرالدین شاه قاجار - مدیریت امور آموزشی و تحصیلات تکمیلی](https://education.velayat.ac.ir/fa/calendar/2930/%D8%B3%D8%A7%D9%84%D8%B1%D9%88%D8%B2-%D9%82%D8%AA%D9%84-%D8%A7%D9%85%DB%8C%D8%B1%DA%A9%D8%A8%DB%8C%D8%B1-%D8%A8%D9%87-%D8%AF%D8%B3%D8%AA%D9%88%D8%B1-%D9%86%D8%A7%D8%B5%D8%B1%D8%A7%D9%84%D8%AF%DB%8C%D9%86-%D8%B4%D8%A7%D9%87-%D9%82%D8%A7%D8%AC%D8%A7%D8%B1): قتل امیرکبیر به دستور ناصرالدین شاه قاجار [1230 خورشیدی].
- [میلاد حضرت علی (ع) و روز پدر مبارک - دانشکده پزشکی](https://fmd.iums.ac.ir/%D8%A7%D8%AE%D8%A8%D8%A7%D8%B1-%D9%85%D8%B9%D8%A7%D9%88%D9%86%D8%AA-%D8%AF%D8%A7%D9%86%D8%B4%D8%AC%D9%88%DB%8C%DB%8C-%D9%88-%D9%81%D8%B1%D9%87%D9%86%DA%AF%DB%8C/%D9%85%DB%8C%D9%84%D8%A7%D8%AF-%D8%AD%D8%B6%D8%B1%D8%AA-%D8%B9%D9%84%DB%8C-(%D8%B9)-%D9%88-%D8%B1%D9%88%D8%B2-%D9%BE%D8%AF%D8%B1-%D9%85%D8%A8%D8%A7%D8%B1%DA%A9): ولادت امام علی علیه السلام و روز پدر.
- [وفات حضرت زینب(سلام الله علیها)](https://hawzah.net/fa/Magazine/View/3282/7792/99112/%D9%88%D9%81%D8%A7%D8%AA_%D8%AD%D8%B6%D8%B1%D8%AA_%D8%B2%DB%8C%D9%86%D8%A8_%D8%B3%D9%84%D8%A7%D9%85_%D8%A7%D9%84%D9%84%D9%87_%D8%B9%D9%84%DB%8C%D9%87%D8%A7): وفات حضرت زینب سلام الله علیها.
- [آتش‌سوزی و ریزش ساختمان پلاسکو - ویکی‌پدیا، دانشنامهٔ آزاد](https://fa.wikipedia.org/wiki/%D8%A2%D8%AA%D8%B4%E2%80%8C%D8%B3%D9%88%D8%B2%DB%8C_%D9%88_%D8%B1%DB%8C%D8%B2%D8%B4_%D8%B3%D8%A7%D8%AE%D8%AA%D9%85%D8%A7%D9%86_%D9%BE%D9%84%D8%A7%D8%B3%DA%A9%D9%88): آتش‌سوزی و فروریختن ساختمان پلاسکو [1395 خورشیدی].
- [روز بزرگداشت حکیم ابوالقاسم فردوسی و پاسداشت زبان فارسی گرامی باد](https://qeshmcity.ir/%D8%B1%D9%88%D8%B2-%D8%A8%D8%B2%D8%B1%DA%AF%D8%AF%D8%A7%D8%B4%D8%AA-%D8%AD%DA%A9%DB%8C%D9%85-%D8%A7%D8%A8%D9%88%D8%A7%D9%84%D9%82%D8%A7%D8%B3%D9%85-%D9%81%D8%B1%D8%AF%D9%88%D8%B3%DB%8C-%D9%88-%D9%BE/): زادروز فردوسی.
- [بهمنگان - ویکی‌پدیا، دانشنامهٔ آزاد](https://fa.wikipedia.org/wiki/%D8%A8%D9%87%D9%85%D9%86%DA%AF%D8%A7%D9%86): بهمن روز، جشن بهمنگان.
- [جشن نوسره - ویکی‌پدیا، دانشنامهٔ آزاد](https://fa.wikipedia.org/wiki/%D8%AC%D8%B4%D9%86_%D9%86%D9%88%D8%B3%D8%B1%D9%87): جشن نوسره.
- [مبعث - ویکی‌پدیا، دانشنامهٔ آزاد](https://fa.wikipedia.org/wiki/%D9%85%D8%A8%D8%B9%D8%AB): مبعث رسول اکرم (ص).
- [Sadeh/Sada celebration](https://ich.unesco.org/en/RL/sadeh-sada-celebration-01713): جشن سده، گرامیداشتِ کشف آتش به دستِ هوشنگ شاه.
- [روایت آیت الله از روز بازگشت امام به کشور/ماجرای گم شدن امام در روز ورودشان چه بود؟](https://www.jamaran.news/%D8%A8%D8%AE%D8%B4-%D8%AC%DB%8C-%D9%BE%D9%84%D8%A7%D8%B3-70/1095574-%D8%B1%D9%88%D8%A7%DB%8C%D8%AA-%D8%A2%DB%8C%D8%AA-%D8%A7%D9%84%D9%84%D9%87-%D8%A7%D8%B2-%D8%B1%D9%88%D8%B2-%D8%A8%D8%A7%D8%B2%DA%AF%D8%B4%D8%AA-%D8%A7%D9%85%D8%A7%D9%85-%D8%A8%D9%87-%DA%A9%D8%B4%D9%88%D8%B1-%D9%85%D8%A7%D8%AC%D8%B1%D8%A7%DB%8C-%DA%AF%D9%85-%D8%B4%D8%AF%D9%86-%D8%A7%D9%85%D8%A7%D9%85-%D8%AF%D8%B1-%D8%B1%D9%88%D8%B2-%D9%88%D8%B1%D9%88%D8%AF%D8%B4%D8%A7%D9%86-%DA%86%D9%87-%D8%A8%D9%88%D8%AF): بازگشت امام خمینی (ره) به ایران.
- [سوم شعبان، میلاد با سعادت سرور و سالار شهیدان حضرت ابا عبدالله الحسین (ع) اسن که به نام](https://schealth.sums.ac.ir/%D8%A2%D8%B1%D8%B4%DB%8C%D9%88-%D8%A7%D8%B7%D9%84%D8%A7%D8%B9%DB%8C%D9%87-%D9%87%D8%A7/%D8%B3%D9%88%D9%85-%D8%B4%D8%B9%D8%A8%D8%A7%D9%86%D8%8C-%D9%85%DB%8C%D9%84%D8%A7%D8%AF-%D8%A8%D8%A7-%D8%B3%D8%B9%D8%A7%D8%AF%D8%AA-%D8%B3%D8%B1%D9%88%D8%B1-%D9%88-%D8%B3%D8%A7%D9%84%D8%A7%D8%B1-%D8%B4%D9%87%DB%8C%D8%AF%D8%A7%D9%86-%D8%AD%D8%B6%D8%B1%D8%AA-%D8%A7%D8%A8%D8%A7-%D8%B9%D8%A8%D8%AF%D8%A7%D9%84%D9%84%D9%87-%D8%A7%D9%84%D8%AD%D8%B3%DB%8C%D9%86-(%D8%B9)-%D8%A7%D8%B3%D9%86-%DA%A9%D9%87-%D8%A8%D9%87-%D9%86%D8%A7%D9%85-%C2%AB%D8%B1%D9%88%D8%B2-%D9%BE%D8%A7%D8%B3%D8%AF%D8%A7%D8%B1%C2%BB-%DA%AF%D8%B1%D8%A7%D9%85%DB%8C-%D8%A8%D8%A7%D8%AF): ولادت سالار شهیدان، امام حسین علیه السلام و روز پاسدار.
- [جشن میانه ی زمستان، جشنی فراموش شده از ایران باستان!](https://www.eligasht.com/Blog/travelguide/%D8%AC%D8%B4%D9%86-%D9%85%DB%8C%D8%A7%D9%86%D9%87-%DB%8C-%D8%B2%D9%85%D8%B3%D8%AA%D8%A7%D9%86/): جشن میانه زمستان.
- [ولادت حضرت ابوالفضل(ع) و روز جانباز مبارک](https://sistanbaloochestan.isaar.ir/%D8%A7%D8%AE%D8%A8%D8%A7%D8%B1-%D8%A7%D8%B3%D8%AA%D8%A7%D9%86-%D8%B3%DB%8C%D8%B3%D8%AA%D8%A7%D9%86-%D9%88-%D8%A8%D9%84%D9%88%DA%86%D8%B3%D8%AA%D8%A7%D9%86/%D9%88%D9%84%D8%A7%D8%AF%D8%AA-%D8%AD%D8%B6%D8%B1%D8%AA-%D8%A7%D8%A8%D9%88%D8%A7%D9%84%D9%81%D8%B6%D9%84(%D8%B9)-%D9%88%C2%A0%D8%B1%D9%88%D8%B2-%D8%AC%D8%A7%D9%86%D8%A8%D8%A7%D8%B2-%D9%85%D8%A8%D8%A7%D8%B1%DA%A9): ولادت ابوالفضل العباس علیه السلام و روز جانباز.
- [امام سجاد علیه‌السلام - ویکی شیعه](https://fa.wikishia.net/view/%D8%A7%D9%85%D8%A7%D9%85_%D8%B3%D8%AC%D8%A7%D8%AF_%D8%B9%D9%84%DB%8C%D9%87%E2%80%8C%D8%A7%D9%84%D8%B3%D9%84%D8%A7%D9%85): ولادت امام زین العابدین علیه السلام.
- [بیعت نیروی هوایی با امام (ره) آخرین میخ بر تابوت رژیم پهلوی بود](https://www.irna.ir/amp/84221202/): روز نیروی هوایی.
- [انقلاب ۱۳۵۷ - ویکی‌پدیا، دانشنامهٔ آزاد](https://fa.wikipedia.org/wiki/%D8%A7%D9%86%D9%82%D9%84%D8%A7%D8%A8_%DB%B1%DB%B3%DB%B5%DB%B7): پیروزی انقلاب اسلامی.
- [ولادت علی اکبر (ع) درخشش نور دیگر در شعبان](https://www.irna.ir/news/7231897/%D9%88%D9%84%D8%A7%D8%AF%D8%AA-%D8%B9%D9%84%DB%8C-%D8%A7%DA%A9%D8%A8%D8%B1-%D8%B9-%D8%AF%D8%B1%D8%AE%D8%B4%D8%B4-%D9%86%D9%88%D8%B1-%D8%AF%DB%8C%DA%AF%D8%B1-%D8%AF%D8%B1-%D8%B4%D8%B9%D8%A8%D8%A7%D9%86): ولادت علی اکبر علیه السلام و روز جوان.
- [حمله به سفارت روسیه در تهران](https://fa.wikipedia.org/wiki/%D8%AD%D9%85%D9%84%D9%87_%D8%A8%D9%87_%D8%B3%D9%81%D8%A7%D8%B1%D8%AA_%D8%B1%D9%88%D8%B3%DB%8C%D9%87_%D8%AF%D8%B1_%D8%AA%D9%87%D8%B1%D8%A7%D9%86): حمله به سفارت روسیه و قتل گریبایدوف سفیر روسیه تزاری در ایران.
- [ولادت امام مهدی(عج) - ویکی شیعه](https://fa.wikishia.net/view/%D9%88%D9%84%D8%A7%D8%AF%D8%AA_%D8%A7%D9%85%D8%A7%D9%85_%D9%85%D9%87%D8%AF%DB%8C(%D8%B9%D8%AC)): ولادت حضرت قائم عجل الله تعالی فرجه و جشن نیمه شعبان.
- [روز ولنتاین - ویکی‌پدیا، دانشنامهٔ آزاد](https://fa.wikipedia.org/wiki/%D8%B1%D9%88%D8%B2_%D9%88%D9%84%D9%86%D8%AA%D8%A7%DB%8C%D9%86): جشن ولنتاین.
- [سپندارمذگان - ویکی‌پدیا، دانشنامهٔ آزاد](https://fa.wikipedia.org/wiki/%D8%B3%D9%BE%D9%86%D8%AF%D8%A7%D8%B1%D9%85%D8%B0%DA%AF%D8%A7%D9%86): جشن سپندارمذگان و روز عشق؛ روز بزرگداشت زن و زمین.
- [انفجار قطار نیشابور - ویکی‌پدیا، دانشنامهٔ آزاد](https://fa.wikipedia.org/wiki/%D8%A7%D9%86%D9%81%D8%AC%D8%A7%D8%B1_%D9%82%D8%B7%D8%A7%D8%B1_%D9%86%DB%8C%D8%B4%D8%A7%D8%A8%D9%88%D8%B1): فاجعه انفجار قطار نیشابور [1382 خورشیدی].
- [5 اسفند، روز بزرگداشت خواجه نصیر الدین طوسی و روز مهندس](https://tuyserkan.basu.ac.ir/en/w/5-%D8%A7%D8%B3%D9%81%D9%86%D8%AF%D8%8C-%D8%B1%D9%88%D8%B2-%D8%A8%D8%B2%D8%B1%DA%AF%D8%AF%D8%A7%D8%B4%D8%AA-%D8%AE%D9%88%D8%A7%D8%AC%D9%87-%D9%86%D8%B5%DB%8C%D8%B1-%D8%A7%D9%84%D8%AF%DB%8C%D9%86-%D8%B7%D9%88%D8%B3%DB%8C-%D9%88-%D8%B1%D9%88%D8%B2-%D9%85): روز بزرگداشت خواجه نصیر الدین طوسی و روز مهندس.
- [اخبار کانون وکلا : گزارش سخنرانی دکتر حبیب زاده مؤمن در مراسم ...](https://icbar.org/News/7993): سالروز استقلال کانون وکلای دادگستری و روز وکیل مدافع.
- [روز درخت‌کاری - ویکی‌پدیا، دانشنامهٔ آزاد](https://fa.wikipedia.org/wiki/%D8%B1%D9%88%D8%B2_%D8%AF%D8%B1%D8%AE%D8%AA%E2%80%8C%DA%A9%D8%A7%D8%B1%DB%8C): روز درختکاری.
- [روز جهانی زنان - ویکی‌پدیا، دانشنامهٔ آزاد](https://fa.wikipedia.org/wiki/%D8%B1%D9%88%D8%B2_%D8%AC%D9%87%D8%A7%D9%86%DB%8C_%D8%B2%D9%86%D8%A7%D9%86): روزجهانی زنان.
- [Mathematics for a Better World, UNESCO marks International Day of](https://www.unesco.org/en/articles/mathematics-better-world-unesco-marks-international-day-mathematics-14-march): روز جهانی عدد پی  π.
- [تاریخ روز پایان نظم شاهنامه / جلال خالقی مطلق](https://www.cgie.org.ir/fa/news/263647/%D8%AA%D8%A7%D8%B1%DB%8C%D8%AE-%D8%B1%D9%88%D8%B2-%D9%BE%D8%A7%DB%8C%D8%A7%D9%86-%D9%86%D8%B8%D9%85-%D8%B4%D8%A7%D9%87%D9%86%D8%A7%D9%85%D9%87-%D8%AC%D9%84%D8%A7%D9%84-%D8%AE%D8%A7%D9%84%D9%82%DB%8C-%D9%85%D8%B7%D9%84%D9%82): پایان سرایش شاهنامه.
- [25 اسفند روز بزرگداشت پروین اعتصامی](https://www.beytoote.com/art/decorum/parvin3-day2-etessami.html): روز بزرگداشت اختر چرخ ادب، پروین اعتصامی.
- [چهارشنبه‌سوری - ویکی‌پدیا، دانشنامهٔ آزاد](https://fa.wikipedia.org/wiki/%DA%86%D9%87%D8%A7%D8%B1%D8%B4%D9%86%D8%A8%D9%87%E2%80%8C%D8%B3%D9%88%D8%B1%DB%8C): جشن چهارشنبه سوری.
- [نهضت ملی‌شدن صنعت نفت ایران](https://fa.wikipedia.org/wiki/%D9%86%D9%87%D8%B6%D8%AA_%D9%85%D9%84%DB%8C%E2%80%8C%D8%B4%D8%AF%D9%86_%D8%B5%D9%86%D8%B9%D8%AA_%D9%86%D9%81%D8%AA_%D8%A7%DB%8C%D8%B1%D8%A7%D9%86): روز ملی شدن صنعت نفت ایران.
- [روز امید، روز شادباش نویسی در تقویم 1406](https://digipostal.ir/calendar/1406/hope-and-greetings-day): روز امید، روز شادباش نویسی.
- [Tabdil — calendar label for friendship remembrance](https://tabdil.app/time/calendar/dey/4-%D8%AF%DB%8C/): روز بزرگداشت دوستی.

