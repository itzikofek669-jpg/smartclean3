import test from 'node:test';
import assert from 'node:assert/strict';
import { takeTurn, whenCrossed } from '../.tsbuild/crossing.mjs';

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

test('two approvals in a row: the second looks only after the first has written', async () => {
  const taken = new Set();
  const approve = (hour) => takeTurn(async () => {
    const busy = taken.has(hour); // the look…
    await wait(30);               // …on a slow line…
    if (busy) return 'overlap';
    taken.add(hour);              // …and the write
    return 'confirmed';
  });
  assert.deepEqual(await Promise.all([approve('10:00'), approve('10:00'), approve('14:00')]), ['confirmed', 'overlap', 'confirmed']);
});

test('an approval that failed does not hold the next one', async () => {
  const bad = takeTurn(async () => { throw new Error('offline'); });
  const good = takeTurn(async () => 'confirmed');
  await assert.rejects(bad, /offline/);
  assert.equal(await good, 'confirmed');
});

test('a rating refused because another landed first is counted on the next try', async () => {
  let count = 5; let tries = 0;
  const rate = () => whenCrossed(async () => {
    const read = count; tries += 1;
    if (tries === 1) count += 1; // the other client's, in between
    if (read !== count) throw Object.assign(new Error('refused'), { code: 'permission-denied' });
    count = read + 1;
  });
  await rate();
  assert.equal(count, 7);
  assert.equal(tries, 2);
});

test('a real refusal is still a refusal, and an outage is not retried', async () => {
  let n = 0;
  await assert.rejects(whenCrossed(async () => { n += 1; throw Object.assign(new Error('no'), { code: 'permission-denied' }); }, 2), /no/);
  assert.equal(n, 2);
  n = 0;
  await assert.rejects(whenCrossed(async () => { n += 1; throw Object.assign(new Error('gone'), { code: 'unavailable' }); }), /gone/);
  assert.equal(n, 1);
});
