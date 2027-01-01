// An order is made from the provider's document as it is at the press, held against what the
// form showed (1.1.2027, lib/orderFacts): a form left open ordered at yesterday's price, for a
// service she no longer does, at an hour she does not work. The same file on the website.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { changedSince, factsNow, offOn, refusedNow, switchedOn, takenThen } from '../.tsbuild/orderFacts.mjs';
import { diaryBusySlots, addDays } from '../.tsbuild/workDiary.mjs';
import { busySlotOf } from '../.tsbuild/bookingActions.mjs';

const REG = 'ניקיון רגיל', WIN = 'חלונות';
const day = (on, start = 8, end = 20) => ({ active: on, start, end });
const ALL = Object.fromEntries(['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'].map((d) => [d, day(true)]));
const HER = { role: 'cleaner', name: 'דנה', price: 80, types: [REG, WIN], servicePricing: { [REG]: 80, [WIN]: 90 }, payment: ['cash', 'bit'], available: true, availability: ALL, availabilitySet: true };
// 2027-03-10 is a Wednesday.
const ORDER = { services: [REG], payment: 'bit', bookingDate: '2027-03-10', startTime: '10:00', hours: 2 };
const now = (o = {}) => refusedNow(HER, { ...HER, ...o }, ORDER)?.why ?? null;

test('nothing changed, or not what he ordered: the order goes out', () => {
  for (const o of [{}, { bio: 'x' }, { servicePricing: { [REG]: 80, [WIN]: 120 } }, { types: [REG] }, { payment: ['bit'] }, { availability: { ...ALL, sun: day(false) } },
    { price: '80', servicePricing: { [REG]: '80' } }]) assert.equal(now(o), null, JSON.stringify(o));
  // The card of the app and of the website each keep her a little otherwise than her document.
  assert.equal(refusedNow({ ...HER, services: HER.types, types: undefined, available: false, availableFlag: true }, HER, ORDER), null, '"free this minute" is not her switch');
});

test('what he saw is no longer so: refused, and why', () => {
  for (const [o, why] of [
    [{ servicePricing: { [REG]: 120, [WIN]: 90 } }, 'changed'], [{ types: [WIN] }, 'changed'], [{ payment: ['cash'] }, 'changed'],
    [{ servicePricing: {}, price: 0 }, 'changed'],
    [{ blocked: true }, 'gone'], [{ emailVerified: false }, 'gone'], [{ role: 'client' }, 'gone'],
    [{ busySlots: [{ date: '2027-03-10', s: 660, e: 720 }] }, 'taken'], [{ pendingSlots: [{ date: '2027-03-10', s: 660, e: 720 }] }, 'taken'],
  ]) assert.equal(now(o), why, JSON.stringify(o));
  assert.equal(refusedNow(HER, undefined, ORDER).why, 'gone', 'an account that was deleted');
  assert.deepEqual(refusedNow(HER, { ...HER, availability: { ...ALL, wed: day(false) } }, ORDER), { why: 'hours', verdict: 'day-off', start: undefined, end: undefined });
  assert.deepEqual(refusedNow(HER, { ...HER, availability: { ...ALL, wed: day(true, 12, 22) } }, ORDER), { why: 'hours', verdict: 'outside-hours', start: 12, end: 22 });
  const free = { ...HER, price: 0, servicePricing: {} };
  assert.equal(refusedNow(free, free, ORDER).why, 'noPrice');
  // Two services go by the dearer of them: another price of the other one is no change of his.
  assert.equal(changedSince(HER, { ...HER, servicePricing: { [REG]: 85, [WIN]: 90 } }, [REG, WIN], 'bit'), null);
  assert.equal(changedSince(HER, { ...HER, servicePricing: { [REG]: 80, [WIN]: 95 } }, [REG, WIN], 'bit'), 'changed');
});

// Turned off since he opened the form, she was refused for every day. The owner, 24.12.2026: her
// switch says whether she is available now, so it counts for today alone (1.1.2027).
test('her switch is off: an order for today is refused, and for any other day it goes out', () => {
  const off = { ...HER, available: false }, { bookingDate } = ORDER;
  for (const seen of [HER, off]) {
    assert.deepEqual(refusedNow(seen, off, ORDER, bookingDate), { why: 'off' });
    assert.deepEqual([refusedNow(seen, off, ORDER, '2027-03-09'), refusedNow(seen, off, ORDER)], [null, null], 'another day');
    assert.equal(refusedNow(seen, HER, ORDER, bookingDate), null, 'on again since');
  }
  // On another day what stands in the way is what stands in anybody's.
  assert.equal(refusedNow(HER, { ...off, busySlots: [{ date: bookingDate, s: 660, e: 720 }] }, ORDER, '2027-03-09').why, 'taken');
  assert.equal(refusedNow(HER, { ...off, price: 90, servicePricing: {} }, ORDER, '2027-03-09').why, 'changed');
  assert.deepEqual([offOn(off, bookingDate, bookingDate), offOn(off, bookingDate, '2027-03-09'), offOn(HER, bookingDate, bookingDate)], [true, false, false]);
  assert.deepEqual([switchedOn(HER), switchedOn(off), switchedOn({}), switchedOn({ available: false, availableFlag: true })], [true, false, true, true]);
  assert.equal(factsNow(off).available, false);
});

test('hours she holds are taken: written with the day, in the old shape, past midnight, and blocked however far', () => {
  const at = (bookingDate, startTime, hours = 2) => ({ bookingDate, startTime, hours });
  const held = { busySlots: [busySlotOf({ bookingDate: '2027-03-10', startTime: '23:00', hours: 3 })] };
  assert.deepEqual([takenThen(held, at('2027-03-11', '01:00')), takenThen(held, at('2027-03-11', '02:00')), takenThen(held, at('2027-03-10', '21:00')), takenThen(held, at('2027-03-10', '21:30'))], [true, false, false, true]);
  const { from, until } = held.busySlots[0];
  assert.deepEqual([takenThen({ busySlots: [{ from, until }] }, at('2027-03-11', '01:00')), takenThen({ busySlots: [{ from, until }] }, at('2027-03-11', '02:00'))], [true, false]);
  // Hers every week, and one far ahead: published so that both are found, a year on too.
  const today = '2027-01-01';
  const busySlots = diaryBusySlots([
    { date: '2027-01-06', startTime: '10:00', hours: 2, repeat: 'weekly' }, { date: '2027-01-07', startTime: '01:00', hours: 2, repeat: 'biweekly' }, { date: '2027-09-09', startTime: '14:00', hours: 3, repeat: 'once' },
  ], today);
  for (const n of [0, 1, 8, 9, 30, 52, 70]) assert.equal(takenThen({ busySlots }, at(addDays('2027-01-06', 7 * n), '11:00', 1)), true, `week ${n}`);
  for (const n of [0, 4, 5, 30]) {
    assert.equal(takenThen({ busySlots }, at(addDays('2027-01-07', 14 * n), '02:00', 1)), true, `on the day, ${n}`);
    assert.equal(takenThen({ busySlots }, at(addDays('2027-01-06', 14 * n), '23:00', 3)), true, `from the evening before, ${n}`);
    assert.equal(takenThen({ busySlots }, at(addDays('2027-01-13', 14 * n), '23:00', 3)), false, `the week between, ${n}`);
  }
  assert.deepEqual([takenThen({ busySlots }, at('2027-09-09', '16:00', 1)), takenThen({ busySlots }, at('2027-09-10', '16:00', 1)), takenThen({ busySlots }, at('2027-09-08', '12:00', 1))], [true, false, false]);
  for (const bad of [null, [null, 5, 'x', {}], 'x', { 0: 1 }]) assert.equal(takenThen({ busySlots: bad, pendingSlots: bad }, at('2027-03-10', '10:00')), false);
});
