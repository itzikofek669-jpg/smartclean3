import test from 'node:test';
import assert from 'node:assert/strict';
import { underWayNow, notOverYet } from '../.tsbuild/bookingSlot.mjs';
import { bookingTabs } from '../.tsbuild/bookingTabs.mjs';
import { canAskForExtension } from '../.tsbuild/bookingAmount.mjs';

// "More time" from "start cleaning", in every kind of booking, in everything
// under active bookings (Ofek, 21.12.2026). A job still being cleaned after
// midnight went to "היסטוריה" by its date, where its card has no "more time".
// Times are on the device's own clock, as endDateOf reads them.
const job = (over = {}) => ({
  status: 'active', bookingDate: '2026-12-21', startTime: '22:00', hours: 3,
  total: 240, origin: 'urgent', ...over,
});
const at = (d, h, m) => new Date(2026, 11, d, h, m);

test('a job at 22:00 for three hours is under way to three hours past its end', () => {
  assert.equal(underWayNow(job(), at(22, 0, 30)), true);
  // Past its end at 01:00 she is running over: the minute she needs more
  // time. The card stays until the client's phone would close it (review 21.12.2026).
  assert.equal(underWayNow(job(), at(22, 1, 10)), true);
  assert.equal(underWayNow(job(), at(22, 3, 59)), true);
  // Exactly three hours past its end it is over.
  assert.equal(underWayNow(job(), at(22, 4, 0)), false);
  assert.equal(underWayNow(job(), at(22, 4, 10)), false);
});

test('an urgent 22:00 job of two hours, running over past midnight, can still ask', () => {
  // Started 22:05, still being cleaned at 00:10: as a same-day job that runs
  // over keeps its button, so does this one (review 21.12.2026).
  const b = job({ hours: 2, startedAt: at(21, 22, 5).toISOString() });
  assert.equal(underWayNow(b, at(22, 0, 10)), true);
  assert.equal(canAskForExtension(b), true);
});

test('only a job she has started', () => {
  for (const status of ['confirmed', 'onway', 'pending', 'done', 'cancelled', 'expired']) {
    assert.equal(underWayNow(job({ status }), at(22, 0, 30)), false, status);
  }
  assert.equal(underWayNow(null, at(22, 0, 30)), false);
  assert.equal(underWayNow(undefined, at(22, 0, 30)), false);
});

test('an approved extension moves the end with the hours', () => {
  // Extended from 3 to 4.5 hours: ends 02:30, on to 05:30.
  assert.equal(underWayNow(job({ hours: 4.5, origHours: 3 }), at(22, 5, 0)), true);
  assert.equal(underWayNow(job({ hours: 4.5, origHours: 3 }), at(22, 5, 30)), false);
  // Not extended, it was over at 04:00.
  assert.equal(underWayNow(job(), at(22, 5, 0)), false);
});

test('a job she began late runs to her start plus its hours', () => {
  // Booked 21:00–00:00 (on to 03:00), started at 21:45: still on at 03:30,
  // over at 03:50 — her start plus three hours, plus three.
  const late = job({ startTime: '21:00', startedAt: at(21, 21, 45).toISOString() });
  assert.equal(underWayNow(late, at(22, 3, 30)), true);
  assert.equal(underWayNow(late, at(22, 3, 50)), false);
  // A start stamped ahead of now (another device's clock) is not read.
  const ahead = job({ startTime: '21:00', startedAt: at(22, 4, 0).toISOString() });
  assert.equal(underWayNow(ahead, at(22, 3, 30)), false);
  // Nor one that is not a time.
  assert.equal(underWayNow(job({ startTime: '21:00', startedAt: 'soon' }), at(22, 3, 30)), false);
  assert.equal(underWayNow(job({ startTime: '21:00', startedAt: 12345 }), at(22, 3, 30)), false);
});

test('a request waiting for the client keeps it under way past its end', () => {
  const waiting = job({ extRequest: { hours: 1, total: 320, at: at(22, 0, 50).toISOString() } });
  assert.equal(underWayNow(waiting, at(22, 4, 30)), true);
  // Answered or taken back: over three hours past its end, as before.
  assert.equal(underWayNow(job({ extRequest: null }), at(22, 4, 30)), false);
});

test('a "no" after the booked end is still on her card', () => {
  // 22:00 for three hours; she asks at 00:55, the client declines at 01:05.
  const declined = job({
    extResult: { status: 'declined', hours: 1, total: 240, at: at(22, 1, 5).toISOString() },
  });
  assert.equal(underWayNow(declined, at(22, 1, 6)), true);
});

test('a booking whose time cannot be read is not kept under way by it', () => {
  assert.equal(underWayNow(job({ startTime: '' }), at(22, 0, 30)), false);
  assert.equal(underWayNow(job({ bookingDate: 'tomorrow' }), at(22, 0, 30)), false);
});

test('a job booked across midnight can still be started while its hours run', () => {
  // Urgent, tonight at 22:00 for three hours; her earlier job ran over and she
  // is there at 00:05. At 00:00 it went to history, with no "start" (review 21.12.2026).
  const agreed = job({ status: 'confirmed' });
  assert.equal(notOverYet(agreed, at(22, 0, 5)), true);
  assert.equal(notOverYet(agreed, at(22, 0, 59)), true);
  // Agreed and not started: over at its booked end, when the client's phone closes it.
  assert.equal(notOverYet(agreed, at(22, 1, 0)), false);
  // On her way: three hours more, as the client's phone gives.
  const onWay = job({ status: 'onway' });
  assert.equal(notOverYet(onWay, at(22, 3, 59)), true);
  assert.equal(notOverYet(onWay, at(22, 4, 0)), false);
  // Started: as underWayNow.
  assert.equal(notOverYet(job(), at(22, 3, 59)), true);
  assert.equal(notOverYet(job(), at(22, 4, 0)), false);
  // Nothing else.
  for (const status of ['pending', 'done', 'cancelled', 'expired', 'handled']) {
    assert.equal(notOverYet(job({ status }), at(22, 0, 5)), false, status);
  }
  assert.equal(notOverYet(null, at(22, 0, 5)), false);
  assert.equal(notOverYet(job({ status: 'confirmed', startTime: '' }), at(22, 0, 5)), false);
});

test('the tabs keep it under "פעילות" until its end, every kind of booking', () => {
  const now = at(22, 0, 30);
  const isPastDay = (b) => b.bookingDate < '2026-12-22';
  const isPast = (b) => isPastDay(b) && !notOverYet(b, now);
  const kinds = [
    job({ id: 'urgentToday' }),
    job({ id: 'board', origin: 'open', open: false, pricePerHour: 80 }),
    job({ id: 'direct', origin: 'direct' }),
    job({ id: 'series', origin: 'direct', seriesId: 'h1', seriesIndex: 2, recurring: 'weekly' }),
    job({ id: 'next', origin: 'direct', parentBookingId: 'p1', source: 'auto_recurring' }),
  ];
  // Agreed, and on the way, across midnight: still here, to be started.
  const notStarted = [job({ id: 'agreed', status: 'confirmed' }), job({ id: 'onway', status: 'onway' })];
  const forgotten = job({ id: 'forgotten', bookingDate: '2026-12-20', startTime: '10:00' });
  const forgottenAgreed = job({ id: 'forgottenAgreed', status: 'confirmed', bookingDate: '2026-12-20', startTime: '10:00' });
  const finished = job({ id: 'finished', status: 'done' });
  const { active, history } = bookingTabs([...kinds, ...notStarted, forgotten, forgottenAgreed, finished], isPast);
  assert.deepEqual(active.map((b) => b.id), [...kinds, ...notStarted].map((b) => b.id));
  assert.deepEqual(history.map((b) => b.id), ['forgotten', 'forgottenAgreed', 'finished']);
  // And on each started one she may ask for more time.
  for (const b of kinds) assert.equal(canAskForExtension(b), true, b.id);
});
