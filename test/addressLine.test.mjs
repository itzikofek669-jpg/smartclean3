import test from 'node:test';
import assert from 'node:assert/strict';
import { splitAddressLine, joinAddressLine } from '../.tsbuild/addressLine.mjs';

const KNOWN = { 'רמת גן': 1, 'תל אביב': 1, 'ראשון לציון': 1 };

test('one address line comes apart as street and town', () => {
  assert.deepEqual(splitAddressLine('הרצל 5, רמת גן', KNOWN), { street: 'הרצל 5', city: 'רמת גן' });
  // What the suggestions write: "road number, town".
  assert.deepEqual(splitAddressLine('ז\'בוטינסקי 120, ראשון לציון', KNOWN), { street: 'ז\'בוטינסקי 120', city: 'ראשון לציון' });
  // A misspelt town is still the town, as the old town field kept it.
  assert.deepEqual(splitAddressLine('הרצל 5, רמתגן', KNOWN), { street: 'הרצל 5', city: 'רמתגן' });
});

test('only a known town counts as one, and the country is not the town', () => {
  // The country after the town: the town is still the town.
  assert.deepEqual(splitAddressLine('הרצל 5, רמת גן, ישראל', KNOWN), { street: 'הרצל 5', city: 'רמת גן' });
  // A neighbourhood before a known town (a suggestion with no town field).
  assert.deepEqual(splitAddressLine('רוטשילד 10, נווה צדק, תל אביב', KNOWN), { street: 'רוטשילד 10, נווה צדק', city: 'תל אביב' });
  assert.deepEqual(splitAddressLine('הרצל 5, ישראל', KNOWN), { street: 'הרצל 5', city: '' });
});

test('a line with no town part leaves the town empty and the street whole', () => {
  assert.deepEqual(splitAddressLine('הרצל 5', KNOWN), { street: 'הרצל 5', city: '' });
  assert.deepEqual(splitAddressLine('הרצל 5 רמת גן', KNOWN), { street: 'הרצל 5 רמת גן', city: '' });
  // Town first, number last: nothing to split off safely.
  assert.deepEqual(splitAddressLine('רמת גן, הרצל 5', KNOWN), { street: 'רמת גן, הרצל 5', city: '' });
  assert.deepEqual(splitAddressLine('', KNOWN), { street: '', city: '' });
  assert.deepEqual(splitAddressLine(undefined, KNOWN), { street: '', city: '' });
});

test('the street and town go back into the same line', () => {
  for (const line of ['הרצל 5, רמת גן', 'הרצל 5', 'הרצל 5, רמתגן']) {
    const { street, city } = splitAddressLine(line, KNOWN);
    assert.equal(joinAddressLine(street, city), line);
  }
  assert.equal(joinAddressLine('', 'רמת גן'), 'רמת גן');
  assert.equal(joinAddressLine(' הרצל 5 ', undefined), 'הרצל 5');
});
