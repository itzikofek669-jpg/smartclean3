// What the pushes about a job for another date open, and what is said of an alert
// at night (30.12.2026): lib/jobNews and lib/urgentNight. The same file in both
// products, as the two it tests are.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { jobAgainForm, jobNewsOf, jobNotes, jobNotesSaved, jobNow, jobStanding, JOB_EDITS_MAX } from '../.tsbuild/jobNews.mjs';
import { nightRowKey, quietNoteKey, quietWaitKey } from '../.tsbuild/urgentNight.mjs';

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

test('put up again for another day since: the alert is about that one, and not the filled form once more', async (ctx) => {
  ctx.mock.timers.enable({ apis: ['Date'], now: NOW });   // jobStanding reads the clock itself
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

test('the row of the card at night, by the hour chosen: rings at 08:00, or nobody', () => {
  for (const [what, s, now, rings] of [
    ['tomorrow at nine', slot(6, '09:00'), at(5, 21), true],
    ['tomorrow, half an hour before', slot(6, '08:30'), at(5, 21), false],
    ['tomorrow at eight', slot(6, '08:00'), at(5, 21), false],
    ['tonight', slot(5, '22:00'), at(5, 20), false],
    ['after midnight, today at ten', slot(6, '10:00'), at(6, 1), true],
    ['after midnight, today at seven', slot(6, '07:00'), at(6, 1), false],
    ['a minute to eight, today at nine', slot(6, '09:00'), at(6, 7, 59), true],
  ]) assert.equal(nightRowKey(s, now), rings ? 'whenUrgentRowQuiet' : 'whenUrgentRowQuietEarly', what);
  for (const now of [at(5, 8), at(5, 19, 59), at(5, 13)]) assert.equal(nightRowKey(slot(6, '10:00'), now), null);
});

// ── "No alerts are sent now" (Ofek, 2.1.2027) ────────────────────────────────
// January 2027: the 5th is a Tuesday, the 8th a Friday, the 9th that Saturday, the 10th Sunday.
const on = (d) => ({ dateStr: `2027-01-${String(d).padStart(2, '0')}`, startTime: '11:00' });
const [FRI, SAT, SUN] = [8, 9, 10];

test('the note is there from 20:00 to 08:00 and from Friday 16:00 to Sunday 08:00, and at no other minute', () => {
  for (const [d, h, m, shown] of [
    [5, 7, 59, true], [5, 8, 0, false], [5, 13, 0, false], [5, 19, 59, false], [5, 20, 0, true], [5, 23, 59, true], [6, 0, 0, true],
    [FRI, 7, 59, true], [FRI, 8, 0, false], [FRI, 15, 59, false], [FRI, 16, 0, true], [FRI, 20, 0, true],
    [SAT, 0, 30, true], [SAT, 8, 0, true], [SAT, 12, 0, true], [SAT, 19, 59, true], [SAT, 20, 0, true],
    [SUN, 7, 59, true], [SUN, 8, 0, false], [SUN, 19, 59, false], [SUN, 20, 0, true],
  ]) {
    // For the week after, whatever the day and the hour that are asked for.
    for (const day of [18, 20]) assert.equal(quietNoteKey(on(day), at(d, h, m)), shown ? 'quietNoteJob' : null, `${d}.1 ${h}:${m}, for ${day}.1`);
    assert.equal(quietNoteKey(on(18), at(d, h, m), {}), shown ? 'quietNoteOrder' : null, `${d}.1 ${h}:${m}, to one provider`);
  }
  // No day chosen yet, or none that can be read.
  for (const none of [{}, null, { dateStr: '' }, { dateStr: 'מחר' }]) assert.deepEqual([quietNoteKey(none, at(5, 21)), quietNoteKey(none, at(5, 12))], ['quietNoteJob', null]);
});

test('not of a Saturday\'s job while alerts about it go out: that Friday until 20:00, and that Saturday from 08:00 to 20:00', () => {
  for (const [d, h, m, shown] of [
    [7, 21, 0, true], [FRI, 7, 59, true], [FRI, 15, 59, false], [FRI, 16, 0, false], [FRI, 19, 59, false], [FRI, 20, 0, true], [FRI, 21, 0, true],
    [SAT, 0, 30, true], [SAT, 7, 59, true], [SAT, 8, 0, false], [SAT, 12, 0, false], [SAT, 19, 59, false], [SAT, 20, 0, true],
  ]) assert.equal(quietNoteKey(on(SAT), at(d, h, m)), shown ? 'quietNoteJob' : null, `${d}.1 ${h}:${m}`);
  // Of that Saturday alone: not of Friday evening's job, of Sunday's, nor of the Saturday after.
  for (const day of [FRI, SUN, SAT + 7]) for (const now of [at(FRI, 17), at(SAT, 12)]) assert.equal(quietNoteKey(on(day), now), 'quietNoteJob', `${day}.1`);
});

test('an order to one provider: only when she would not be rung at this moment', () => {
  const sets = (days, start, end, more = {}) => ({ availabilitySet: true, availability: Object.fromEntries(days.map((d) => [d, { active: true, start, end }])), ...more });
  const late = sets(['sun', 'mon', 'tue', 'wed', 'thu'], 9, 22), says = (day, now, her) => quietNoteKey(on(day), now, her) !== null;
  // Until 22:00, by what she set; with the switch, until 21:00; who set nothing, from 20:00.
  for (const [her, h, m, shown] of [[late, 20, 0, false], [late, 21, 59, false], [late, 22, 0, true], [{ pushOffHours: true }, 20, 59, false], [{ pushOffHours: true }, 21, 0, true], [sets(['tue'], 9, 18), 20, 0, true], [{}, 20, 0, true], [null, 20, 0, true]]) {
    assert.equal(says(6, at(5, h, m), her), shown, `${h}:${m} ${JSON.stringify(her)}`);
  }
  // "Asked on Friday 16:30 for 19:00, she set Friday until 20:00": rung, and nothing is said. Of Sunday's she is not.
  const friday = sets(['fri'], 9, 20);
  assert.deepEqual([says(FRI, at(FRI, 16, 30), friday), says(SUN, at(FRI, 16, 30), friday)], [false, true]);
  // A Saturday's, to one who set Saturday from nine: nothing is said from 08:00, for she is rung at nine. To one who did not,
  // no alert about it goes out.
  const saturday = sets(['sat'], 9, 14), week = sets(['sun', 'mon'], 9, 14);
  for (const [d, h, hers, others] of [[FRI, 17, false, true], [FRI, 21, true, true], [SAT, 7, true, true], [SAT, 8, false, true], [SAT, 12, false, true]]) {
    assert.deepEqual([says(SAT, at(d, h), saturday), says(SAT, at(d, h), week), says(SAT, at(d, h), {})], [hers, others, others], `${d}.1 ${h}:00`);
  }
  // Any Sunday's, to one who set Saturday until 22:00: in those hours she is rung; of a Monday's she is not.
  const sunday = (startTime, h) => quietNoteKey({ dateStr: '2027-01-10', startTime }, at(SAT, h), sets(['sat'], 9, 22)) !== null;
  assert.deepEqual([sunday('08:00', 8), sunday('08:00', 19), sunday('13:30', 12), sunday('09:00', 21), sunday('08:00', 22)], [true, false, false, false, true]);
  assert.equal(quietNoteKey({ dateStr: '2027-01-11', startTime: '10:00' }, at(SAT, 12), sets(['sat'], 9, 22)), 'quietNoteOrder');
});

test('the card that waits: of a request sent in the quiet hours, until they are over', () => {
  // 21:00 in Israel, in winter, on a Tuesday.
  const sent = { ...slot(6, '10:00'), createdAt: '2027-01-05T19:00:00.000Z' };
  const on = (r, iso) => quietWaitKey(r, new Date(iso));
  assert.equal(on(sent, '2027-01-05T19:00:05.000Z'), 'quietNoteJob');
  assert.equal(on(sent, '2027-01-05T18:59:40.000Z'), 'quietNoteJob', 'a clock a little behind');
  assert.equal(on(sent, '2027-01-06T05:59:00.000Z'), 'quietNoteJob', '07:59');
  assert.equal(on(sent, '2027-01-06T06:00:00.000Z'), null, '08:00: whoever it suits is rung');
  assert.equal(on({ ...sent, dateStr: '2027-01-07' }, '2027-01-06T20:00:00.000Z'), null, 'nor the night after');
  assert.equal(on({ ...sent, startTime: '08:30' }, '2027-01-06T06:20:00.000Z'), null, 'nor by day of one that starts early');
  // Friday at 17:00 for Saturday night is not said, for alerts about it go out; for Sunday, until Sunday at 08:00.
  const friday = { createdAt: '2027-01-08T15:00:00.000Z', startTime: '10:00' };
  for (const [dateStr, iso, said] of [
    ['2027-01-10', '2027-01-08T15:00:05.000Z', true], ['2027-01-10', '2027-01-09T10:00:00.000Z', true], ['2027-01-10', '2027-01-10T05:59:00.000Z', true], ['2027-01-10', '2027-01-10T06:00:00.000Z', false],
    ['2027-01-09', '2027-01-08T15:00:05.000Z', false], ['2027-01-09', '2027-01-08T19:00:00.000Z', false],
  ]) assert.equal(on({ ...friday, dateStr }, iso), said ? 'quietNoteJob' : null, `${dateStr} at ${iso}`);
  // Friday at 21:00 for Saturday at 22:00: until Saturday at 08:00, and not again that evening.
  const late = { createdAt: '2027-01-08T19:00:00.000Z', dateStr: '2027-01-09', startTime: '22:00' };
  assert.deepEqual(['2027-01-09T05:59:00.000Z', '2027-01-09T06:00:00.000Z', '2027-01-09T18:30:00.000Z'].map((iso) => on(late, iso)), ['quietNoteJob', null, null]);
  // Sent by day, or somebody was rung for it before it was corrected at night.
  assert.equal(on({ ...sent, createdAt: '2027-01-05T10:00:00.000Z' }, '2027-01-05T19:00:00.000Z'), null);
  assert.equal(on({ ...sent, alertedBefore: ['p1'] }, '2027-01-05T19:00:05.000Z'), null);
  assert.equal(on({ ...sent, alertedBefore: [] }, '2027-01-05T19:00:05.000Z'), 'quietNoteJob');
  for (const bad of [null, undefined, {}, { ...sent, createdAt: 'x' }]) assert.equal(on(bad, '2027-01-05T19:00:05.000Z'), null);
});
