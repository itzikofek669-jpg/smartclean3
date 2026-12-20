import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CITY_NAMES, allCityNames, townInHebrew } from '../.tsbuild/cityNames.mjs';

// The profile form shows the town in the reader's language and stores it in
// Hebrew: from any other name, no other reader could be shown it in theirs.
test('a town typed in any of its names is stored in Hebrew', () => {
  assert.equal(townInHebrew('Haifa'), 'חיפה');
  assert.equal(townInHebrew('  haifa '), 'חיפה');
  assert.equal(townInHebrew('Хайфа'), 'חיפה');
  assert.equal(townInHebrew('חיפה'), 'חיפה');
  for (const c of Object.keys(CITY_NAMES)) for (const n of allCityNames(c)) assert.ok(CITY_NAMES[townInHebrew(n)], `${n} (${c})`);
});

test('a place that is not one of our towns stays as typed', () => {
  assert.equal(townInHebrew('Kibbutz Somewhere'), 'Kibbutz Somewhere');
  assert.equal(townInHebrew(''), '');
  assert.equal(townInHebrew('constructor'), 'constructor');
});
