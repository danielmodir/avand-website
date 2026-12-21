/* Daily occasions (مناسبت‌ها) and Iran's official Hijri month starts.
   (PHP backend: the month starts come from GET /calendar/hijri-months.)

   With a backend (js/config.js apiBase): GET /calendar/occasions?year=…
   returns every occasion of the Jalali year already on its real date,
   plus the official Hijri month starts the server used.
   Without one (GitHub Pages): the same open dataset and month starts,
   self-hosted in assets/data/ (occasions.json, hijri-months.json),
   fetched once from this app's own origin. No third-party requests. */
let OCCASIONS_DATA = null;          // rule list (static dataset), or null
let OCCASIONS_BY_DATE = null;       // 'YYYY-MM-DD' -> [{title, is_holiday}] (from the API)

const OCC_SHAMSI_MONTH = { 'فروردین':1,'اردیبهشت':2,'خرداد':3,'تیر':4,'مرداد':5,'اَمرداد':5,'شهریور':6,'مهر':7,'آبان':8,'آذر':9,'دی':10,'بهمن':11,'اسفند':12 };

const OCC_GREGORIAN_MONTH = { January:1,February:2,March:3,April:4,May:5,June:6,July:7,August:8,September:9,October:10,November:11,December:12 };

/* The dataset writes the paired months as two words ("جمادي الثانيه").
   Reading only the first word used to put every Jumada II occasion in
   Jumada I (and Rabi' II in Rabi' I) — e.g. a wrong holiday mid-month. */
const OCC_HIJRI_MONTH = {
  'محرم':1, 'صفر':2, 'ربيع الاول':3, 'ربيع الثاني':4, 'جمادي الاولي':5, 'جمادي الثانيه':6,
  'رجب':7, 'شعبان':8, 'رمضان':9, 'شوال':10, 'ذوالقعده':11, 'ذوالحجه':12,
};

/* Identity comes from the calendar rule, never the Gregorian occurrence.
   Official Hijri month starts may move the occurrence without losing a
   person's reminder choices. URI encoding keeps notification slot IDs safe. */
function occasionRuleKey(calendar, month, day, title){
  return `${calendar}:${Number(month)}:${Number(day)}:${encodeURIComponent(String(title || '').trim())}`;
}

let occasionsLoading=null;
function loadOccasionsData(){
  if(OCCASIONS_DATA || OCCASIONS_BY_DATE) return Promise.resolve();
  if(occasionsLoading)return occasionsLoading;
  // The PHP backend has no calendar API: it uses the same static files.
  const fromApi = Cloud.isConfigured() && Cloud.supportsCalendar !== false;
  const loaded = fromApi ? loadOccasionsFromApi().catch(loadOccasionsFromFiles) : loadOccasionsFromFiles();
  occasionsLoading=loaded.then(()=>scheduleRender()).catch(() => {}).finally(()=>{occasionsLoading=null});
  return occasionsLoading;
}

async function loadOccasionsFromApi(){
  const jy = toJalali(today.getFullYear(), today.getMonth()+1, today.getDate()).jy;
  const years = await Promise.all([jy - 1, jy, jy + 1].map(y => Cloud.calendarYear(y)));
  const byDate = {}, months = [];
  if(years.some(year => !['jalali','gregorian','hijri'].every(calendar => year?.occasions?.some(row => row.calendar === calendar)))){
    throw new Error('Incomplete calendar');
  }
  years.forEach(y => {
    months.push(...y.hijri_months);
    y.occasions.forEach(o => { (byDate[o.date] = byDate[o.date] || []).push({ event_name: o.title_fa, is_holiday: o.is_holiday, calendar: o.calendar,
      aliases:o.title_en?[o.title_en]:[], key: occasionRuleKey(o.calendar, o.rule_month, o.rule_day, o.title_fa) }); });
  });
  setHijriMonthStarts(months);
  OCCASIONS_BY_DATE = byDate;
}

async function loadOccasionsFromFiles(){
  // Official Hijri month starts: from our own API on the live site (kept up
  // to date from the admin panel after each moon sighting), else the file.
  const hijriFile = () => publicCalendarFile('hijri-months.json').catch(() => ({ months: [] }));
  const [occasions, hijri] = await Promise.all([
    publicCalendarFile('occasions.json'),
    (Cloud.hijriMonths ? Cloud.hijriMonths().catch(()=>null).then(d => d?.months?.length ? d : hijriFile()) : hijriFile()).catch(()=>null),
  ]);
  if(hijri?.months?.length) setHijriMonthStarts(hijri.months);
  const CAL = { shamsi:'jalali', gregorian:'gregorian', hijri:'hijri' };
  OCCASIONS_DATA = occasions.map(o => Object.assign({ calendar: CAL[o.date.type] }, o));
}

/* occasionsForDate() filtered by the Occasions settings (which calendars'
   occasions, holidays only). null while the data is still loading. */
function visibleOccasionsForDate(d){
  const items = occasionsForDate(d);
  if(items === null) return null;
  const allowed = { jalali: pref('occasionsJalali'), hijri: pref('occasionsHijri'), gregorian: pref('occasionsGregorian') };
  return items.filter(o => allowed[o.calendar] !== false && pref('occasions'+occasionCategory(o))!==false && (!pref('occasionsHolidaysOnly') || o.is_holiday));
}
function occasionCategory(item){
  if(['Iranian','International','Ancient','Religious'].includes(item.category))return item.category;
  if(/نوروز|تیرگان|مهرگان|آبانگان|بهمنگان|سپندارمذگان|اسفندگان|چهارشنبه[ ‌]سوری|یلدا|جشن سده|خرم روز|دیگان|فروردینگان|اردیبهشتگان|خردادگان|امردادگان|شهریورگان|آذرگان|اسبندی/.test(item.event_name))return 'Ancient';
  if(item.calendar==='gregorian'||(item.source_ids||[]).some(s=>['un','unesco','who'].includes(s)))return 'International';
  return item.calendar==='hijri'?'Religious':'Iranian';
}

function isHolidayOn(d){
  if(!pref('occasionsEnabled') || !pref('occasionsMarkHolidays')) return false;
  return (visibleOccasionsForDate(d) || []).some(o => o.is_holiday);
}

/* The dataset indexed once by "type|month|day", and each day's answer kept
   (per date key): every calendar cell asks for its holiday and occasions
   on every render, and scanning all 238 entries per cell was most of a
   month change's time on a phone. Both are rebuilt when the data or the
   Hijri month starts change. */
let occIndex = null, occIndexOf = null, occDayCache = {}, occHijriSig = null, occDynamic = [], occRuleDates = new Map();
function occasionAnchor(item){
  const [day,...words]=item.date.date;
  const maps={shamsi:OCC_SHAMSI_MONTH,gregorian:OCC_GREGORIAN_MONTH,hijri:OCC_HIJRI_MONTH};
  return {month:(maps[item.date.type]||{})[words.join(' ')],day:Number(day)};
}
function occasionCalendarDate(system,year,month,day){
  if(system==='gregorian') return new Date(year,month-1,day);
  const g=system==='hijri'?hijriToGregorian(year,month,day):toGregorian(year,month,day);
  return new Date(g.gy,g.gm-1,g.gd);
}
function occasionRuleMatches(item,date){
  const r=item.recurrence,anchor=occasionAnchor(item),system=item.calendar || ({shamsi:'jalali',gregorian:'gregorian',hijri:'hijri'})[item.date.type];
  const shifted=addDays(date,-Number(r?.offset || 0)),p=calendarParts(shifted,system);
  if(!r) return p.m===anchor.month && p.d===anchor.day;
  const cacheKey=(item.key || occasionRuleKey(system,anchor.month,anchor.day,item.event_name))+'|'+p.y;
  let candidate=occRuleDates.get(cacheKey);
  if(candidate===undefined){
    const first=occasionCalendarDate(system,p.y,anchor.month,1);
    const next=occasionCalendarDate(system,anchor.month===12?p.y+1:p.y,anchor.month===12?1:anchor.month+1,1);
    if(r.kind==='nth-weekday') candidate=addDays(first,(r.weekday-first.getDay()+7)%7+(r.nth-1)*7);
    else if(r.kind==='last-weekday'){const last=addDays(next,-1);candidate=addDays(last,-((last.getDay()-r.weekday+7)%7));}
    else if(r.kind==='month-end') candidate=addDays(next,-1);
    else if(r.kind==='nth-day-of-year') candidate=addDays(occasionCalendarDate(system,p.y,1,1),r.nth-1);
    else if(r.kind==='year-specific'){const value=item.year_dates?.[String(p.y)];candidate=value?occasionCalendarDate(system,p.y,value.month,value.day):null;}
    else candidate=null;
    if(candidate && r.kind==='nth-weekday' && calendarParts(candidate,system).m!==anchor.month) candidate=null;
    occRuleDates.set(cacheKey,candidate);
  }
  return !!candidate && dateKey(candidate)===dateKey(shifted);
}
function occasionsIndex(){
  if(occIndexOf !== OCCASIONS_DATA){
    occIndex = {}; occIndexOf = OCCASIONS_DATA; occDayCache = {};occDynamic=[];occRuleDates.clear();
    const MONTHS = { shamsi: OCC_SHAMSI_MONTH, gregorian: OCC_GREGORIAN_MONTH, hijri: OCC_HIJRI_MONTH };
    OCCASIONS_DATA.forEach(item => {
      const [dayStr, ...monthWords] = item.date.date;
      const month = (MONTHS[item.date.type] || {})[monthWords.join(' ')];
      if(!month) return;
      item.key = occasionRuleKey(item.calendar, month, dayStr, item.event_name);
      if(item.recurrence){occDynamic.push(item);return;}
      const k = `${item.date.type}|${month}|${Number(dayStr)}`;
      (occIndex[k] = occIndex[k] || []).push(item);
    });
  }
  // The Hijri dates of every day move when the official month starts do.
  // (setHijriMonthStarts() always assigns a new array.)
  if(HIJRI_MONTH_STARTS !== occHijriSig){ occHijriSig = HIJRI_MONTH_STARTS; occDayCache = {};occRuleDates.clear(); }
  return occIndex;
}

function occasionsForDate(d){
  if(OCCASIONS_BY_DATE) return OCCASIONS_BY_DATE[dateKey(d)] || [];
  if(!OCCASIONS_DATA) return null;
  const idx = occasionsIndex();
  const key = dateKey(d);
  if(occDayCache[key]) return occDayCache[key];
  const j = toJalali(d.getFullYear(), d.getMonth()+1, d.getDate());
  const h = toHijri(d.getFullYear(), d.getMonth()+1, d.getDate());
  return occDayCache[key] = [].concat(
    idx[`shamsi|${j.jm}|${j.jd}`] || [],
    idx[`gregorian|${d.getMonth()+1}|${d.getDate()}`] || [],
    idx[`hijri|${h.hm}|${h.hd}`] || [],occDynamic.filter(item=>occasionRuleMatches(item,d)));
}

const OCCASION_BOOKMARK_ICON = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M6 3a1 1 0 0 0-1 1v17l7-4.5 7 4.5V4a1 1 0 0 0-1-1z"/></svg>';

function calendarOccasionBookmark(day){
  const marks = state.settings.prefs?.occasionStars || {};
  const eventOptions = state.settings.prefs?.eventOccasionOptions || {};
  const marked = (Object.keys(marks).length && (occasionsForDate(day) || []).some(item => Object.prototype.hasOwnProperty.call(marks,item.key))) ||
    (Object.keys(eventOptions).length && (state.events||[]).some(event=>eventOptions[event.id]?.bookmark && occursOnDate(event,day)));
  return marked ? `<span class="calendar-occasion-bookmark" role="img" aria-label="${escapeAttr(t('occasionBookmarked'))}">${OCCASION_BOOKMARK_ICON}</span>` : '';
}

function validOccasionReminder(plan){
  return plan && Number.isInteger(plan.daysBefore) && plan.daysBefore >= 0 && plan.daysBefore <= 56 &&
    /^([01]\d|2[0-3]):[0-5]\d$/.test(plan.time);
}

function activeOccasionReminder(key){
  const plans = state.settings.prefs?.occasionReminders?.[key];
  return Array.isArray(plans) ? plans.find(plan => plan?.enabled && validOccasionReminder(plan)) : undefined;
}

/* Optional per-occasion plans share the task/event notification pipeline.
   Each plan has its own ID, lead in days and wall-clock time. Nothing is
   scheduled by default, and an updated official date shifts future slots. */
function occasionReminderSlots(day){
  const plans = state.settings.prefs?.occasionReminders || {};
  if(!plans || typeof plans !== 'object' || Array.isArray(plans)) return [];
  const leads = new Set();
  Object.keys(plans).forEach(key => {
    const plan = activeOccasionReminder(key);
    if(plan) leads.add(plan.daysBefore);
  });
  const out = [];
  leads.forEach(ahead => {
    const occurrence = addDays(day, ahead);
    (occasionsForDate(occurrence) || []).forEach(o => {
      const plan = activeOccasionReminder(o.key);
      if(!plan || plan.daysBefore !== ahead) return;
      const at = atTimeOn(day, plan.time), date = dateKey(occurrence);
      out.push({ slot: `occasion|occasion|${o.key}|${date}|${plan.id}|${at}`, kind: 'occasion', id: o.key,
        date, title: o.event_name, body: ahead ? `${ahead} ${t('occasionDaysAhead')}` : t('occasionToday'), at,
        delivery: plan.delivery === 'alarm' ? 'alarm' : 'notification',
        item: { id: o.key, title: o.event_name } });
    });
  });
  return out;
}

function saveOccasionReminderList(key, list){
  if(!key || !Array.isArray(list) || list.length > 1 || list.some(plan =>
    !validOccasionReminder(plan) || !plan.id || typeof plan.enabled !== 'boolean' ||
    (plan.delivery !== undefined && !['notification','alarm'].includes(plan.delivery)))) return false;
  const old = state.settings.prefs?.occasionReminders || {};
  const next = Object.assign({}, old);
  if(list.length) next[key] = list;
  else delete next[key];
  setPref('occasionReminders', next);
  forgetItemReminders('occasion', key);
  return true;
}

function publicCalendarFile(name){
  const url='../assets/data/'+name+'?v='+ASSET_VERSION;
  const load=()=>fetch(url).then(r=>{if(!r.ok)throw Error('calendar reference');return r.json()});
  return typeof RequestPolicy==='undefined'?load():RequestPolicy.reference(new URL(url,location.href).href,load);
}
