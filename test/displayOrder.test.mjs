/**
 * The order of the providers (decision 17, 24.12.2026): everyone changes place at
 * every entry, equally, and nothing moves inside one.
 *
 * Byte-identical to the other product's copy.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  compareCleaners, entryId, fixPlace, holdOff, holdReach, movePlace, newEntry, orderPlace, rotationRank,
} from '../.tsbuild/displayOrder.mjs';

/** The same numbers in every run (mulberry32): a test of chance that is not left to it. */
const numbers = (k) => { let a = k; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
/** Accounts as Firebase names them: 28 letters and digits. */
const accounts = (n, next) => Array.from({ length: n }, () => Array.from({ length: 28 }, () => LETTERS[Math.floor(next() * 62)]).join(''));
/** Runs `f` with entries that draw from those numbers. */
const drawing = (next, f) => { const real = Math.random; Math.random = next; try { return f(); } finally { Math.random = real; } };
const order = (list) => [...list].sort(compareCleaners).map((c) => c.id);
const HAIFA = { lat: 32.794, lng: 34.9896 };

test('every one of twenty is first as often as any other, and of sixty', () => {
  // 20,000 entries. These are accounts whose places the old way of drawing dealt out
  // unevenly: one of the twenty was first in 1.6% of the entries, and not in 5%.
  for (const [n, k, low, high] of [[20, 28, 0.042, 0.058], [60, 47, 0.0135, 0.02]]) {
    const next = numbers(k), ids = accounts(n, next), entries = 20_000, first = new Map(ids.map((id) => [id, 0]));
    drawing(next, () => {
      for (let i = 0; i < entries; i += 1) {
        newEntry();
        let best = null, least = Infinity;
        for (const id of ids) { const r = rotationRank(id); if (r < least) { least = r; best = id; } }
        first.set(best, first.get(best) + 1);
      }
    });
    for (const [id, times] of first) assert.ok(times / entries > low && times / entries < high, `${n}: ${id} was first in ${(100 * times / entries).toFixed(2)}%`);
  }
});

test('rating, level and distance decide no place', () => {
  const list = Array.from({ length: 20 }, (_, i) => ({ id: `provider ${i}`, rating: i ? 0 : 5, reviewCount: i ? 0 : 90, level: i ? null : 'gold', distKm: i }));
  const firsts = new Set();
  let best = 0;
  drawing(numbers(1), () => { for (let i = 0; i < 200; i += 1) { newEntry(); const got = order(list)[0]; firsts.add(got); if (got === 'provider 0') best += 1; } });
  assert.ok(firsts.size >= 15, `only ${firsts.size} were ever first`);
  assert.ok(best < 25, `the gold one nearby was first ${best} times of 200`);
});

test('nothing moves within an entry, and the next one is another order', () => {
  newEntry();
  const list = Array.from({ length: 30 }, (_, i) => ({ id: `p${i}` }));
  const before = order(list);
  assert.deepEqual(order([...list].reverse()), before, 'however the list came in');
  const some = list.filter((_, i) => i % 3 === 0);
  assert.deepEqual(order(some), before.filter((id) => some.some((c) => c.id === id)), 'a filter takes out and does not move');
  assert.deepEqual(order(list.map((c) => ({ ...c, rating: 5, busyNow: true, level: 'gold' }))), before);
  const was = entryId();
  newEntry();
  assert.equal(entryId(), was + 1);
  assert.notDeepEqual(order(list), before);
});

test('what comes before the shuffle, each step above those after it', () => {
  const steps = [
    ['has room in the hours that were called off', { rescue: true, textHit: false, noHours: true, off: true, reaches: false, late: true }, { textHit: true }],
    ['it is the name that was searched', { textHit: true, noHours: true, off: true, reaches: false, late: true }, {}],
    ['set hours, with a day chosen', { off: true, reaches: false, late: true }, { noHours: true }],
    ['switched on', { reaches: false, late: true }, { off: true }],
    ['reaches him', { late: true }, { reaches: false }],
    ['was here when the list came', {}, { late: true }],
  ];
  for (const [why, over, under] of steps) {
    for (let i = 0; i < 30; i += 1) assert.deepEqual(order([{ id: `b${i}`, ...under }, { id: `a${i}`, ...over }]), [`a${i}`, `b${i}`], why);
  }
  // No place known: everyone is in one group.
  assert.deepEqual(order([{ id: 'x' }, { id: 'y', reaches: true }]), order([{ id: 'x', reaches: true }, { id: 'y' }]));
});

test('her switch, and whether she reaches him, stay as first known in the entry', () => {
  newEntry();
  const at = 1_000_000;
  assert.deepEqual(holdOff('dana', false, at), { off: false, late: false });
  assert.equal(holdOff('dana', true, at + 60_000).off, false, 'switched off meanwhile: her place at the next entry');
  assert.equal(holdOff('noa', false, at + 9_000).late, false, 'the rest of the first list');
  assert.equal(holdOff('maya', false, at + 11_000).late, true, 'she joined while he was reading');
  assert.equal(holdReach('dana', HAIFA, () => true), true);
  assert.equal(holdReach('dana', HAIFA, () => false), true, 'her street found a moment later');
  assert.equal(holdReach('dana', { lat: 31, lng: 34 }, () => false), false, 'another place is another question');
  newEntry();
  assert.deepEqual(holdOff('dana', true, at + 120_000), { off: true, late: false });
  assert.equal(holdReach('dana', HAIFA, () => false), false);
});

test('where he is, for the order: the first answer of the entry, or his own press', () => {
  newEntry();
  assert.equal(orderPlace(), undefined, 'not known yet, which is not "no place"');
  fixPlace(HAIFA);
  fixPlace({ lat: 32.8, lng: 35 });
  assert.deepEqual(orderPlace(), HAIFA, 'a more exact one moves nobody');
  movePlace({ lat: 31, lng: 34 });
  assert.deepEqual(orderPlace(), { lat: 31, lng: 34 });
  newEntry();
  fixPlace(null);
  fixPlace(HAIFA);
  assert.equal(orderPlace(), null, 'the list stands already');
});

test('the same numbers give the same order on the website and in the app', () => {
  drawing(numbers(7), newEntry);
  assert.deepEqual(order(['dana', 'noa', 'maya', 'yael', 'lior', 'tamar'].map((id) => ({ id }))), ['lior', 'tamar', 'dana', 'noa', 'yael', 'maya']);
});
