const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

test('Django preference mapping retains occasion countdown titles and clearing', () => {
  const source = fs.readFileSync(path.join(__dirname, '../frontend/demo/js/services/api.js'), 'utf8');
  const mapping = source.slice(source.indexOf('  function prefsFromApi('), source.indexOf('  function saveSettings('));
  const ctx = vm.createContext({});
  vm.runInContext(mapping, ctx);
  for (const value of [{ 'jalali:1:1:Nowruz': 'نوروز' }, {}]) {
    const sent = ctx.prefsToApi({ occasionCountdowns: value });
    assert.deepEqual(JSON.parse(JSON.stringify(sent.occasion_countdowns)), value);
    assert.deepEqual(JSON.parse(JSON.stringify(ctx.prefsFromApi(sent).occasionCountdowns)), value);
  }
});
test('Django preference mapping preserves countdown limit as a number', () => {
  const source = fs.readFileSync(path.join(__dirname, '../frontend/demo/js/services/api.js'), 'utf8');
  const mapping = source.slice(source.indexOf('  function prefsFromApi('), source.indexOf('  function saveSettings('));
  const ctx = vm.createContext({});
  vm.runInContext(mapping, ctx);
  for (const limit of [1, 5, 7]) {
    const sent = ctx.prefsToApi({ occasionCountdownLimit: limit });
    assert.equal(sent.occasion_countdown_limit, limit);
    assert.equal(ctx.prefsFromApi(sent).occasionCountdownLimit, limit);
  }
});
