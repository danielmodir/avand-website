const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.join(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const snapshot = JSON.parse(read('frontend/assets/data/occasions.json'));
const monthRows = JSON.parse(read('frontend/assets/data/hijri-months.json')).months;
const local = day => new Date(day + 'T12:00:00');
const plain = value => JSON.parse(JSON.stringify(value));

function fixture(when = '2026-12-04') {
  const timestamp = local(when).getTime();
  class Clock extends Date {
    constructor(...args) { super(...(args.length ? args : [timestamp])); }
    static now() { return timestamp; }
  }
  const requests = [];
  const c = vm.createContext({
    Date: Clock,
    state: { settings: { prefs: { occasionCountdowns: {} } }, events: [] },
    Cloud: { isConfigured: () => false },
    render() {}, scheduleRender() {},
    pref: () => true,
    ASSET_VERSION: 'fixture',
    isItemPendingDeletion: (kind, id) => kind === 'event' && id === 'pending',
    fetch: async url => {
      requests.push(url);
      const match = url.match(/^\.\.\/assets\/data\/occasion-descriptions-(jalali|hijri|gregorian)\.json\?v=fixture$/);
      assert.ok(match, 'description requests must be self-hosted calendar chunks: ' + url);
      return { ok: true, json: async () => JSON.parse(read('frontend/assets/data/occasion-descriptions-' + match[1] + '.json')) };
    },
  });
  for (const file of ['dates.js', 'calendars.js'])
    vm.runInContext(read('frontend/demo/js/core/' + file), c);
  const parts = read('frontend/demo/js/core/state.js').match(/function calendarParts\(date, cal\)\{[\s\S]*?\n\}/);
  assert.ok(parts);
  vm.runInContext(parts[0], c);
  // Use the real event countdown implementation, rather than a synthetic days-left provider.
  const eventDays = read('frontend/demo/components/items/items.js').match(/function eventDaysLeft\(e, from\)\{[\s\S]*?\n\}/);
  assert.ok(eventDays);
  vm.runInContext(eventDays[0], c);
  vm.runInContext(read('frontend/demo/js/core/occasions.js'), c);
  vm.runInContext(read('frontend/demo/js/core/occasion-details.js'), c);
  c.snapshot = snapshot;
  c.monthRows = monthRows;
  vm.runInContext("OCCASIONS_DATA=snapshot.map(row=>({...row,calendar:({shamsi:'jalali',hijri:'hijri',gregorian:'gregorian'})[row.date.type]}));setHijriMonthStarts(monthRows);", c);
  c.requests = requests;
  return c;
}

function watch(c, title, day, display = title) {
  const item = c.occasionsForDate(local(day)).find(row => row.event_name === title);
  assert.ok(item, title + ' on ' + day);
  c.state.settings.prefs.occasionCountdowns[item.key] = display;
  return item.key;
}

test('occasion countdowns include today and day seven, excluding past and distant annual dates', () => {
  const c = fixture();
  watch(c, 'روز جهانی بانک‌ها', '2026-12-04', 'Today');
  watch(c, 'روز جهانی کوهستان', '2026-12-11', 'Day seven');
  watch(c, 'روز جهانی معلولان', '2026-12-03', 'Past');
  watch(c, 'روز جهانی بی‌طرفی', '2026-12-12', 'Day eight');
  c.state.settings.prefs.occasionCountdowns['gregorian:2:29:leap'] = 'Distant leap day';
  const requests = [];
  const original = c.occasionsForDate;
  c.occasionsForDate = day => { requests.push(day.getTime()); return original(day); };
  const rows = plain(c.occasionCountdownRows());
  assert.deepEqual(rows.map(row => [row.title, row.days, row.date]), [
    ['Today', 0, '2026-12-04'],
    ['Day seven', 7, '2026-12-11'],
  ]);
  assert.equal(requests.length, 8, 'search stops at the inclusive seven-day horizon');
  c.occasionCountdownRows();
  assert.equal(requests.length, 8, 'unchanged preferences reuse the same-day result');
  c.state.settings.prefs.occasionCountdowns = {};
  assert.equal(c.occasionCountdownRows().length, 0, 'disabling preferences clears visible results');
});

test('the seven-day countdown horizon crosses a year boundary without a distant-year search', () => {
  const c = fixture('2026-12-29');
  watch(c, 'جشن آغاز سال نو میلادی', '2027-01-01', 'New year');
  assert.deepEqual(plain(c.occasionCountdownRows()).map(row => [row.title, row.days]), [['New year', 3]]);
  c.state.events = [
    { id: 'edge', kind: 'countdown', title: 'Seven days', date: '2027-01-05' },
    { id: 'far', kind: 'countdown', title: 'Eight days', date: '2027-01-06' },
  ];
  assert.deepEqual(plain(c.visibleCountdownEntries()).map(row => [row.title, row.days]), [['New year', 3], ['Seven days', 7]]);
});

test('event and occasion countdowns share nearest sorting and default/one/seven limits', () => {
  const c = fixture();
  watch(c, 'روز جهانی بانک‌ها', '2026-12-04', 'O0');
  watch(c, 'روز بیمه', '2026-12-04', 'O0b');
  watch(c, 'روز جهانی خاک', '2026-12-05', 'O1');
  watch(c, 'روز جهانی داوطلب برای توسعه اقتصادی و اجتماعی', '2026-12-05', 'O1b');
  watch(c, 'روز جهانی هوانوردی غیرنظامی', '2026-12-07', 'O3');
  watch(c, 'روز جهانی مبارزه با فساد', '2026-12-09', 'O5');
  watch(c, 'روز جهانی حقوق بشر', '2026-12-10', 'O6');
  watch(c, 'روز جهانی کوهستان', '2026-12-11', 'O7');
  c.state.events = [
    { id: 'today', kind: 'countdown', title: 'A event today', date: '2026-12-04' },
    { id: 'tomorrow', kind: 'countdown', title: 'B event tomorrow', date: '2026-12-05' },
    { id: 'edge', kind: 'countdown', title: 'E event seven', date: '2026-12-11' },
    { id: 'distant', kind: 'countdown', title: 'Distant', date: '2026-12-12' },
    { id: 'past', kind: 'countdown', title: 'Past', date: '2026-12-03' },
    { id: 'plain', kind: '', title: 'Plain event', date: '2026-12-05' },
    { id: 'pending', kind: 'countdown', title: 'Pending deletion', date: '2026-12-04' },
  ];
  assert.equal(c.occasionCountdownLimit(), 5);
  const five = plain(c.visibleCountdownEntries());
  assert.equal(five.length, 5);
  assert.deepEqual(five.map(row => row.title), ['A event today', 'O0', 'O0b', 'B event tomorrow', 'O1']);
  assert.deepEqual(five.map(row => row.kind), ['event', 'occasion', 'occasion', 'event', 'occasion']);
  c.state.settings.prefs.occasionCountdownLimit = 1;
  assert.deepEqual(plain(c.visibleCountdownEntries()).map(row => row.title), ['A event today']);
  c.state.settings.prefs.occasionCountdownLimit = 7;
  const seven = plain(c.visibleCountdownEntries());
  assert.equal(seven.length, 7);
  assert.deepEqual(seven.map(row => row.days), [0, 0, 0, 1, 1, 1, 3]);
  assert.ok(seven.every(row => !['distant', 'past', 'plain', 'pending'].includes(row.id)));
  for (const invalid of [0, 8, -1, 2.5, 'not a number']) {
    c.state.settings.prefs.occasionCountdownLimit = invalid;
    assert.equal(c.occasionCountdownLimit(), 5);
  }
});

test('event filtering keeps the inclusive day-seven boundary and excludes negative/null/distant values', () => {
  const c = fixture();
  c.state.events = [
    { id: 'seven', kind: 'countdown', title: 'Day seven', date: '2026-12-11' },
    { id: 'past', kind: 'countdown', title: 'Past', date: '2026-12-03' },
    { id: 'eight', kind: 'countdown', title: 'Day eight', date: '2026-12-12' },
    { id: 'plain', kind: '', title: 'Plain', date: '2026-12-04' },
    { id: 'pending', kind: 'countdown', title: 'Pending', date: '2026-12-04' },
  ];
  assert.equal(c.eventDaysLeft(c.state.events[1]), null);
  assert.deepEqual(plain(c.visibleCountdownEntries()).map(row => [row.id, row.days]), [['seven', 7]]);
});

test('description loading fetches only requested calendars, shares requests and merges their union', async () => {
  const c = fixture();
  assert.equal(c.requests.length, 0, 'descriptions are not fetched at boot');
  const first = c.loadOccasionDescriptions('gregorian');
  assert.equal(first, c.loadOccasionDescriptions('gregorian'));
  await first;
  assert.equal(c.requests.length, 1);
  const gregorian = JSON.parse(read('frontend/assets/data/occasion-descriptions-gregorian.json'));
  assert.deepEqual(plain(vm.runInContext('occasionDescriptions', c)), gregorian.entries);
  await c.loadOccasionDescriptions('hijri');
  await c.loadOccasionDescriptions('jalali');
  await c.loadOccasionDescriptions('gregorian');
  c.loadOccasionDescriptions('unknown');
  assert.equal(c.requests.length, 3);
  const loaded = plain(vm.runInContext('occasionDescriptions', c));
  const union = Object.assign({}, ...['jalali', 'hijri', 'gregorian'].map(calendar =>
    JSON.parse(read('frontend/assets/data/occasion-descriptions-' + calendar + '.json')).entries));
  assert.deepEqual(loaded, union);
  for (const row of snapshot) {
    const entry = union[row.event_name];
    assert.ok(entry && entry.fa && entry.en, row.event_name);
    assert.ok(entry.sources.length && entry.sources.every(source => /^https:\/\//.test(source.url)));
  }
});
