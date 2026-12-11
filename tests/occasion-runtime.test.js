const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.join(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const data = JSON.parse(read('frontend/assets/data/occasions.json'));
const months = JSON.parse(read('frontend/assets/data/hijri-months.json')).months;
const legacy = JSON.parse(read('deploy/occasion-legacy-source.json'));
const local = value => new Date(value + 'T12:00:00');
const plain = value => JSON.parse(JSON.stringify(value));

function fixture(when = '2026-12-04') {
  const timestamp = local(when).getTime();
  class Clock extends Date {
    constructor(...args) { super(...(args.length ? args : [timestamp])); }
    static now() { return timestamp; }
  }
  const c = vm.createContext({
    Date: Clock,
    state: { settings: { prefs: {} }, events: [] },
    Cloud: { isConfigured: () => false },
    render() {},
    pref: () => true,
  });
  for (const file of ['dates.js', 'calendars.js'])
    vm.runInContext(read('frontend/demo/js/core/' + file), c);
  const parts = read('frontend/demo/js/core/state.js').match(/function calendarParts\(date, cal\)\{[\s\S]*?\n\}/);
  assert.ok(parts, 'use the actual calendarParts implementation');
  vm.runInContext(parts[0], c);
  vm.runInContext(read('frontend/demo/js/core/occasions.js'), c);
  c.snapshot = data;
  c.monthRows = months;
  vm.runInContext("OCCASIONS_DATA=snapshot.map(row=>({...row,calendar:({shamsi:'jalali',hijri:'hijri',gregorian:'gregorian'})[row.date.type]}));setHijriMonthStarts(monthRows);", c);
  c.occasionsIndex();
  return c;
}

function titles(c, date) {
  return Array.from(c.occasionsForDate(local(date)), row => row.event_name);
}
function item(c, name, date) {
  const row = c.occasionsForDate(local(date)).find(row => row.event_name === name);
  assert.ok(row, name + ' on ' + date);
  return row;
}

test('Quds follows the last Friday of Ramadan using the bundled official month starts', () => {
  const c = fixture();
  const title = data.find(row => row.event_name.startsWith('روز جهانی قدس')).event_name;
  assert.deepEqual(plain(c.calendarParts(local('2027-03-05'), 'hijri')), { y: 1448, m: 9, d: 26 });
  assert.ok(titles(c, '2027-03-05').includes(title));
  assert.ok(!titles(c, '2027-02-26').includes(title));
  assert.ok(!titles(c, '2027-02-08').includes(title), 'the anchor is not an extra fixed occurrence');
  assert.ok(!titles(c, '2027-03-12').includes(title));
});

test('1402 Chaharshanbe Suri is the eve of the last Wednesday, not the final Tuesday', () => {
  const c = fixture();
  const title = legacy[232].event_name;
  // Contemporaneous IRNA coverage dates the celebration to 22 Esfand 1402.
  assert.deepEqual(plain(c.calendarParts(local('2024-03-12'), 'jalali')), { y: 1402, m: 12, d: 22 });
  assert.ok(titles(c, '2024-03-12').includes(title));
  assert.ok(!titles(c, '2024-03-19').includes(title), '29 Esfand is the final Tuesday but follows the last Wednesday');
  const neighbors = data.find(row => row.event_name.startsWith('روز تکریم همسایگان')).event_name;
  assert.ok(titles(c, '2024-03-12').includes(neighbors));
  assert.ok(!titles(c, '2024-03-19').includes(neighbors));
});

test('Programmer and Philosophy dates move while their reminder anchors stay stable', () => {
  const c = fixture();
  const programmer = legacy[115].event_name;
  const leap = item(c, programmer, '2024-09-12');
  const common = item(c, programmer, '2025-09-13');
  assert.equal(leap.key, common.key);
  assert.equal(common.key, c.occasionRuleKey('gregorian', 9, 12, programmer));
  assert.ok(!titles(c, '2025-09-12').includes(programmer));
  const philosophy = legacy[164].event_name;
  assert.ok(titles(c, '2026-11-19').includes(philosophy));
  assert.ok(!titles(c, '2026-11-21').includes(philosophy));
});

test('Vesak uses only supplied year-specific dates', () => {
  const c = fixture();
  const title = data.find(row => row.event_name.startsWith('روز وساک')).event_name;
  assert.ok(titles(c, '2026-05-01').includes(title));
  assert.ok(!titles(c, '2027-05-01').includes(title));
  assert.ok(!titles(c, '2027-05-20').includes(title), 'an unsupplied future full moon must not be inferred');
});

test('month-end follows short and long calendar months and reacts to a revised official start', () => {
  const c = fixture();
  const reza = legacy[109].event_name;
  const initial = item(c, reza, '2026-08-13');
  assert.deepEqual(plain(c.calendarParts(local('2026-08-13'), 'hijri')), { y: 1448, m: 2, d: 29 });
  assert.ok(!titles(c, '2026-08-14').includes(reza));
  assert.equal(initial.key, c.occasionRuleKey('hijri', 2, 30, reza));
  const revised = months.map(row => row.hijri_year === 1448 && row.hijri_month === 3 ? { ...row, starts_on: '2026-08-15' } : row);
  c.setHijriMonthStarts(revised);
  assert.ok(!titles(c, '2026-08-13').includes(reza), 'cached old month-end must be invalidated');
  assert.equal(item(c, reza, '2026-08-14').key, initial.key);
  const end = legacy[236].event_name;
  assert.ok(titles(c, '2024-03-19').includes(end), '29 Esfand in a common year');
  assert.ok(titles(c, '2025-03-20').includes(end), '30 Esfand in a leap year');
  assert.ok(!titles(c, '2025-03-19').includes(end));
});

test('all original reminder identities survive the expanded data and split lunar month names', () => {
  const c = fixture();
  const indexed = vm.runInContext('OCCASIONS_DATA', c);
  for (const old of legacy) {
    const current = indexed.find(row => row.event_name === old.event_name && JSON.stringify(row.date) === JSON.stringify(old.date));
    assert.ok(current, old.event_name);
    const a = c.occasionAnchor(current);
    assert.ok(a.month >= 1 && a.month <= 12, old.event_name);
    assert.equal(current.key, c.occasionRuleKey(current.calendar, a.month, a.day, old.event_name));
  }
});

test('a nonexistent fifth weekday does not spill into the next month', () => {
  const c = fixture();
  const synthetic = {
    event_name: 'Fifth Sunday regression',
    calendar: 'gregorian',
    date: { type: 'gregorian', date: ['1', 'February'] },
    recurrence: { kind: 'nth-weekday', nth: 5, weekday: 0 },
  };
  assert.equal(c.occasionRuleMatches(synthetic, local('2026-03-01')), false);
  assert.equal(c.occasionRuleMatches(synthetic, local('2026-02-22')), false);
});

test('US and Canadian Thanksgiving follow independent weekday rules across years',()=>{
 const c=fixture();
 for(const [date,title] of [['2026-11-26','روز شکرگزاری (آمریکا)'],['2027-11-25','روز شکرگزاری (آمریکا)'],['2026-10-12','روز شکرگزاری (کانادا)'],['2027-10-11','روز شکرگزاری (کانادا)'],['2026-10-31','هالووین']])assert.ok(titles(c,date).includes(title),date+' '+title);
 assert.equal(titles(c,'2026-11-27').includes('روز شکرگزاری (آمریکا)'),false);
});
test('content categories are independent from date systems and never turn foreign festivals into Iranian holidays',()=>{
 const c=fixture();c.pref=key=>!['occasionsInternational','occasionsHolidaysOnly'].includes(key);
 assert.ok(!c.visibleOccasionsForDate(local('2026-10-31')).some(r=>r.event_name==='هالووین'));
 c.pref=key=>!['occasionsAncient','occasionsHolidaysOnly'].includes(key);
 const g=c.toGregorian(1405,1,19);assert.ok(!c.visibleOccasionsForDate(new Date(g.gy,g.gm-1,g.gd)).some(r=>r.event_name.includes('فروردینگان')));
 c.pref=key=>key!=='occasionsHolidaysOnly';assert.ok(c.visibleOccasionsForDate(new Date(g.gy,g.gm-1,g.gd)).some(r=>r.event_name.includes('فروردینگان')));
 for(const row of data.filter(r=>r.source_ids?.includes('cultural2026')))assert.equal(row.is_holiday,false);
});
