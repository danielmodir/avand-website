const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const read = file => JSON.parse(fs.readFileSync(path.join(root, file), 'utf8'));
const rows = read('frontend/assets/data/occasions.json');
const chunks = Object.fromEntries(['jalali', 'hijri', 'gregorian'].map(name => [name, read('frontend/assets/data/occasion-descriptions-' + name + '.json')]));
const descriptions = Object.assign({}, ...Object.values(chunks).map(chunk => chunk.entries));
const legacy = read('deploy/occasion-legacy-source.json');
const audit = read('docs/occasion-calendar-audit.json');
const identity = row => JSON.stringify([row.event_name, row.date]);

test('expanded offline data covers every retained legacy reminder identity', () => {
  const keys = new Set(rows.map(identity));
  for (const row of legacy) assert.ok(keys.has(identity(row)), row.event_name);
  assert.equal(new Set(rows.map(row => JSON.stringify([row.event_name, row.date, row.recurrence || null]))).size, rows.length);
  assert.equal(rows.length, audit.final_rows);
  assert.equal(audit.legacy_rows, 238);
  assert.equal(audit.iran_annual_rule_rows, 444);
  assert.equal(audit.coverage.filter(row => row.source === 'iran1405').length, 444);
  assert.equal(audit.un_source_entries, 249);
  assert.equal(audit.unesco_source_entries, 71);
  assert.deepEqual(audit.unesco_unmapped, []);
  assert.equal(audit.who_coverage.length, 15);
  assert.equal(audit.iran1406_new_names, 23);
});

test('all rules have valid anchors, recurrence metadata and bilingual citations', () => {
  for (const [name, chunk] of Object.entries(chunks)) {
    assert.equal(chunk.version, 1);
    const file = path.join(root, 'frontend/assets/data/occasion-descriptions-' + name + '.json');
    assert.ok(fs.statSync(file).size < 300 * 1024, name);
  }
  assert.deepEqual(descriptions, read('deploy/occasion-descriptions-full.json').entries);
  for (const row of rows) {
    assert.ok(['shamsi', 'hijri', 'gregorian'].includes(row.date.type));
    assert.ok(+row.date.date[0] >= 1 && +row.date.date[0] <= 31);
    const text = descriptions[row.event_name];
    assert.ok(text && /[آ-ی]/.test(text.fa) && /[a-z]/i.test(text.en), row.event_name);
    assert.ok(text.sources.length && text.sources.every(source => /^https:\/\//.test(source.url)));
    if (!row.recurrence) continue;
    const r = row.recurrence;
    assert.ok(['nth-weekday', 'last-weekday', 'month-end', 'nth-day-of-year', 'year-specific'].includes(r.kind));
    if (r.kind.includes('weekday')) assert.ok(Number.isInteger(r.weekday) && r.weekday >= 0 && r.weekday <= 6);
    if (r.kind === 'nth-weekday') assert.ok(Number.isInteger(r.nth) && r.nth >= 1 && r.nth <= 5);
    if (r.kind === 'nth-day-of-year') assert.ok(Number.isInteger(r.nth) && r.nth >= 1 && r.nth <= 366);
    if (r.kind === 'year-specific') assert.ok(Object.keys(row.year_dates).length > 0);
    if ('offset' in r) assert.ok(Number.isInteger(r.offset));
  }
});

test('corrected movable legacy rules retain their original anchors', () => {
  const get = index => rows.find(row => identity(row) === identity(legacy[index]));
  assert.deepEqual(get(64).recurrence, { kind: 'nth-weekday', nth: 3, weekday: 0 });
  assert.deepEqual(get(115).recurrence, { kind: 'nth-day-of-year', nth: 256 });
  assert.deepEqual(get(128).recurrence, { kind: 'last-weekday', weekday: 0 });
  assert.deepEqual(get(164).recurrence, { kind: 'nth-weekday', nth: 3, weekday: 4 });
  assert.equal(get(57).recurrence.kind, 'month-end');
  assert.equal(get(109).recurrence.kind, 'month-end');
  assert.deepEqual(get(232).recurrence, { kind: 'last-weekday', weekday: 3, offset: -1 });
  assert.equal(get(236).is_holiday, false);
  assert.equal(get(236).recurrence.kind, 'month-end');
});

test('a one-off eclipse is excluded and unverified Vesak years are not invented', () => {
  assert.ok(audit.excluded.some(row => row.rule === 'single event' && row.year === 1401));
  const vesak = rows.find(row => row.event_name.startsWith('روز وساک'));
  assert.equal(vesak.recurrence.kind, 'year-specific');
  assert.deepEqual(vesak.year_dates, { 2026: { month: 5, day: 1 } });
  assert.equal(vesak.year_dates['2027'], undefined);
  const province = rows.find(row => row.event_name === 'روز چهارمحال و بختیاری');
  assert.deepEqual(province.date, { type: 'shamsi', date: ['20', 'بهمن'] });
});

test('new religious and provincial observances use their actual source calendar', () => {
  const expected = {
    'روز پسر': ['hijri', '10', 'رجب'],
    'روز قرآن': ['hijri', '1', 'رمضان'],
    'روز قم': ['hijri', '23', 'ربيع الاول'],
    'روز شعر و ادبیات آیینی': ['hijri', '1', 'محرم'],
    'روز بزرگداشت محتشم کاشانی': ['hijri', '1', 'محرم'],
    'روز نهج‌البلاغه': ['hijri', '1', 'رجب'],
    'روز ترویج زکات': ['shamsi', '9', 'آذر'],
  };
  for (const [title, [type, day, month]] of Object.entries(expected)) {
    const matches = rows.filter(row => row.event_name === title);
    assert.equal(matches.length, 1, title);
    assert.deepEqual(matches[0].date, { type, date: [day, month] }, title);
  }
});
