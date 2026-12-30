// What the pushes about a job for another date open, and what is said of an alert
// at night (30.12.2026): lib/jobNews and lib/urgentNight. The same file in both
// products, as the two it tests are.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { jobAgainForm, jobNewsOf, jobNotes, jobNotesSaved, jobNow, jobStanding, JOB_EDITS_MAX } from '../.tsbuild/jobNews.mjs';
import { nightFormKey, nightRowKey, nightSentKey, nightWaitKey } from '../.tsbuild/urgentNight.mjs';

const NOW = new Date(2027, 0, 5, 12, 0);
const job = (o = {}) => ({ clientUid: 'u1', cleanerId: '', open: true, status: 'pending', bookingDate: '2027-01-07', startTime: '10:00', ...o });

test('a push about his job opens what the job is by now, whichever of the two it was', () => {
  const is = (o) => jobNewsOf(job(o), 'u1', NOW);
  assert.equal(is(), 'edit');
  assert.equal(is({ bookingDate: '2027-01-05', startTime: '12:30' }), 'edit');
  assert.equal(is({ bookingDate: '2027-01-05', startTime: '12:00' }), 'again', 'its hour came with nobody on it');
  assert.equal(is({ status: 'expired', open: false }), 'again', 'closed by the server meanwhile');
  for (const status of ['confirmed', 'onway', 'active']) assert.equal(is({ cleanerId: 'p1', open: false, status }), 'taken', status);
  assert.equal(is({ cleanerId: 'p1', open: false, status: 'pending' }), 'taken', 'taken, and waiting for his word');
  for (const status of ['done', 'cancelled', 'expired']) assert.equal(is({ cleanerId: 'p1', open: false, status }), 'none', `${status}, with a provider`);
  assert.equal(is({ status: 'cancelled' }), 'none', 'called off');
  assert.equal(is({ open: false }), 'none');
  // Another account is signed in on this device, or nobody is.
  assert.equal(jobNewsOf(job(), 'u2', NOW), 'none');
  assert.equal(jobNewsOf(job({ clientUid: '' }), '', NOW), 'none');
  assert.equal(jobNewsOf(null, 'u1', NOW), 'none');
  assert.equal(jobNewsOf({}, 'u1', NOW), 'none');
});

test('edited since the push went out: the job that took its place, however many times', async () => {
  const docs = {
    a: job({ status: 'cancelled', replacedBy: 'b' }), b: job({ status: 'cancelled', replacedBy: 'c' }), c: job({ startTime: '15:00' }),
    off: job({ status: 'cancelled' }), loop: job({ status: 'cancelled', replacedBy: 'loop' }), lost: job({ status: 'cancelled', replacedBy: 'gone' }),
  };
  const read = async (id) => docs[id] ?? null;
  assert.equal((await jobStanding('a', 'u1', read)).id, 'c');
  assert.deepEqual(await jobStanding('c', 'u1', read), { id: 'c', job: docs.c });
  assert.equal((await jobStanding('off', 'u1', read)).id, 'off', 'called off, and not replaced');
  assert.equal(await jobStanding('loop', 'u1', read), null);
  assert.equal(await jobStanding('lost', 'u1', read), null);
  assert.equal(await jobStanding('nothing', 'u1', read), null);
  // Not of another's: nothing of his is followed.
  assert.equal(jobNow(docs.a, 'u2'), '');
  assert.equal((await jobStanding('a', 'u2', read)).id, 'a');
  // And not without end.
  let reads = 0;
  assert.equal(await jobStanding('0', 'u1', async (id) => { reads += 1; return job({ status: 'cancelled', replacedBy: String(Number(id) + 1) }); }), null);
  assert.equal(reads, JOB_EDITS_MAX + 1);
  // A read that failed is the caller's to say.
  await assert.rejects(jobStanding('a', 'u1', async () => { throw new Error('offline'); }), /offline/);
});

test('put up again for another day since: the alert is about that one, and not the filled form once more', async () => {
  const docs = {
    none: job({ status: 'expired', open: false }), up: job({ againOf: 'none' }), twice: job({ status: 'expired', open: false }), late: job({ status: 'expired', againOf: 'twice' }), last: job({ againOf: 'late' }),
    only: job({ status: 'expired' }), on: job(), taken: job({ cleanerId: 'p1', open: false, status: 'confirmed' }),
  };
  const read = async (id) => docs[id] ?? null, asked = [];
  const again = async (id) => { asked.push(id); return Object.keys(docs).find((k) => docs[k].againOf === id) ?? ''; };
  assert.equal((await jobStanding('none', 'u1', read, again)).id, 'up');
  assert.equal((await jobStanding('twice', 'u1', read, again)).id, 'last', 'and again after that');
  assert.equal((await jobStanding('only', 'u1', read, again)).id, 'only', 'never put up again');
  asked.length = 0;
  for (const id of ['on', 'taken']) assert.equal((await jobStanding(id, 'u1', read, again)).id, id);
  assert.deepEqual(asked, [], 'asked only of one that nobody took');
});

test('the same job again: everything as it was, with no id and no day', () => {
  const was = job({ serviceTypes: ['חלונות'], rooms: '4', hours: 5, pricePerHour: 90, isPrivateHouse: false, recurring: 'weekly', photos: ['p'], addrCity: 'חיפה', publicNotes: 'חתול' });
  const form = jobAgainForm('j1', was, { address: 'הרצל 5, חיפה', notes: 'חתול, קומה 2' });
  assert.deepEqual(form, { ...was, id: '', again: 'j1', bookingDate: '', address: 'הרצל 5, חיפה', notes: 'חתול', privateNotes: 'חתול, קומה 2' });
  // One from before the private half: what the job itself has.
  assert.deepEqual([jobAgainForm('j1', was, null).address, jobAgainForm('j1', was, {}).notes], ['חיפה', 'חתול']);
  assert.equal(jobAgainForm('j1', { ...was, address: 'אלנבי 3, תל אביב', notes: '' }, undefined).address, 'אלנבי 3, תל אביב');
});

// 30.12.2026: an edit opened on the private notes over those of the board, and any
// save put them on the board, for every provider.
test('the notes of a job of his: the form shows the board\'s, and a save publishes nothing he was not shown', () => {
  const save = (job_, details, typed) => { const form = { ...job_, ...jobNotes(job_, details) }; return jobNotesSaved(typed ?? form.notes, form); };
  const B = { publicNotes: 'חתול' }, P = { notes: 'הקוד 1234' };
  // [what, the job, its private half, what the form shows, saved as it is, saved with "כלב" typed]
  for (const [what, j, d, shows, same, typed] of [
    ['different ones', B, P, 'חתול', { notes: 'הקוד 1234', publicNotes: 'חתול' }, { notes: 'הקוד 1234', publicNotes: 'כלב' }],
    ['the same on both, as the form writes them', B, { notes: 'חתול' }, 'חתול', { notes: 'חתול', publicNotes: 'חתול' }, { notes: 'כלב', publicNotes: 'כלב' }],
    ['private alone', {}, P, 'הקוד 1234', { notes: 'הקוד 1234', publicNotes: '' }, { notes: 'כלב', publicNotes: 'כלב' }],
    ['on the board alone', B, { notes: '' }, 'חתול', { notes: 'חתול', publicNotes: 'חתול' }, { notes: 'כלב', publicNotes: 'כלב' }],
    ['no private half', B, null, 'חתול', { notes: 'חתול', publicNotes: 'חתול' }, { notes: 'כלב', publicNotes: 'כלב' }],
    ['of the old kind, on the job itself', { notes: 'הקוד 1234' }, null, 'הקוד 1234', { notes: 'הקוד 1234', publicNotes: '' }, { notes: 'כלב', publicNotes: 'כלב' }],
    ['none at all', {}, {}, '', { notes: '', publicNotes: '' }, { notes: 'כלב', publicNotes: 'כלב' }],
  ]) {
    assert.deepEqual([jobNotes(j, d).notes, save(j, d), save(j, d, ' כלב ')], [shows, same, typed], what);
  }
  // Wiped by him: gone from the board, and what is private stays his.
  assert.deepEqual([save(B, P, ''), save(B, { notes: 'חתול' }, '')], [{ notes: 'הקוד 1234', publicNotes: '' }, { notes: '', publicNotes: '' }]);
  // A new job: on both, as ever.
  for (const none of [null, undefined]) assert.deepEqual(jobNotesSaved(' חתול ', none), { notes: 'חתול', publicNotes: 'חתול' });
});

// ── At night ─────────────────────────────────────────────────────────────────
const at = (d, h, m = 0) => new Date(2027, 0, d, h, m);   // Israel's wall clock
const slot = (d, startTime) => ({ dateStr: `2027-01-0${d}`, startTime });

test('at night the words go by the hour chosen: rings at 08:00, or nobody', () => {
  for (const [what, s, now, rings] of [
    ['tomorrow at nine', slot(6, '09:00'), at(5, 21), true],
    ['tomorrow, half an hour before', slot(6, '08:30'), at(5, 21), false],
    ['tomorrow at eight', slot(6, '08:00'), at(5, 21), false],
    ['tonight', slot(5, '22:00'), at(5, 20), false],
    ['after midnight, today at ten', slot(6, '10:00'), at(6, 1), true],
    ['after midnight, today at seven', slot(6, '07:00'), at(6, 1), false],
    ['a minute to eight, today at nine', slot(6, '09:00'), at(6, 7, 59), true],
  ]) {
    assert.deepEqual([nightRowKey(s, now), nightFormKey(s, now), nightSentKey(s, now)],
      rings ? ['whenUrgentRowQuiet', 'urgentAlertQuietHours', 'urgentAlertQuietHours'] : ['whenUrgentRowQuietEarly', 'urgentAlertQuietEarly', 'urgentAlertQuietEarly'], what);
  }
  for (const now of [at(5, 8), at(5, 19, 59), at(5, 13)]) assert.deepEqual([nightRowKey(slot(6, '10:00'), now), nightFormKey(slot(6, '10:00'), now)], [null, null]);
  // Over the correction of a request that somebody was rung for: they are not rung again, as its card says.
  for (const s of [slot(6, '10:00'), slot(6, '08:00')]) assert.equal(nightFormKey(s, at(5, 21), true), null);
});

test('the server said "at night" with this device\'s clock still by day: by the end of the day it is nearer to', () => {
  assert.equal(nightSentKey(slot(6, '10:00'), at(5, 19, 58)), 'urgentAlertQuietHours');
  assert.equal(nightSentKey(slot(6, '08:00'), at(5, 19, 58)), 'urgentAlertQuietEarly');
  assert.equal(nightSentKey(slot(6, '10:00'), at(6, 8, 1)), 'urgentAlertQuietHours');
  assert.equal(nightSentKey(slot(6, '08:30'), at(6, 8, 1)), 'urgentAlertQuietEarly');
});

test('the card that waits: by the moment the request was sent, and "at 08:00" only until then', () => {
  // 21:00 in Israel, in winter.
  const sent = { ...slot(6, '10:00'), createdAt: '2027-01-05T19:00:00.000Z' };
  const on = (r, iso) => nightWaitKey(r, new Date(iso));
  assert.equal(on(sent, '2027-01-05T19:00:05.000Z'), 'urgentAlertQuietHours');
  assert.equal(on(sent, '2027-01-06T05:59:00.000Z'), 'urgentAlertQuietHours', '07:59');
  assert.equal(on(sent, '2027-01-06T06:00:00.000Z'), null, '08:00: it has gone out');
  assert.equal(on({ ...sent, dateStr: '2027-01-07' }, '2027-01-06T20:00:00.000Z'), null, 'nor the night after');
  // Nobody is rung for this one, and it is said for as long as it waits.
  const early = { ...slot(6, '08:30'), createdAt: sent.createdAt };
  for (const iso of ['2027-01-05T19:00:05.000Z', '2027-01-06T06:20:00.000Z']) assert.equal(on(early, iso), 'urgentAlertQuietEarly');
  // Sent by day, or somebody was rung for it before it was corrected at night.
  assert.equal(on({ ...sent, createdAt: '2027-01-05T10:00:00.000Z' }, '2027-01-05T19:00:00.000Z'), null);
  assert.equal(on({ ...sent, alertedBefore: ['p1'] }, '2027-01-05T19:00:05.000Z'), null);
  assert.equal(on({ ...sent, alertedBefore: [] }, '2027-01-05T19:00:05.000Z'), 'urgentAlertQuietHours');
  for (const bad of [null, undefined, {}, { ...sent, createdAt: 'x' }]) assert.equal(on(bad, '2027-01-05T19:00:05.000Z'), null);
});
