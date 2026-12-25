// As many cleanings as a client wants, never two over the same hours (Ofek,
// 24.12.2026). What of his own holds hours, and what shares time with what
// (lib/bookingSlot heldByClient, clashesWith), asked by both products before
// they send (lib/clientClash) and by the server. The same file in both.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { bookingHoldsHours, clashesWith, heldByClient } from '../.tsbuild/bookingSlot.mjs';
import { isUrgentRequestLive } from '../.tsbuild/urgentRequest.mjs';

const NOW = new Date(2026, 11, 24, 12);
const holds = { booking: (b) => bookingHoldsHours(b, NOW), urgent: (r) => isUrgentRequestLive(r, NOW) };
const at = (date, time) => new Date(`${date}T${time}`).toISOString();
const booking = (o = {}) => ({ id: 'b', status: 'confirmed', cleanerId: 'p', bookingDate: '2026-12-27', startTime: '10:00', hours: 2, ...o });
const post = (o = {}) => booking({ id: 'j', status: 'pending', cleanerId: '', open: true, ...o });
const urgent = (o = {}) => { const r = { id: 'u', status: 'open', dateStr: '2026-12-25', startTime: '10:00', hours: 2, ...o }; return { expiresAt: at(r.dateStr, r.startTime), ...r }; };
/** Which of his are in the way of `hours` from `time` on `date`. */
const inTheWay = (date, startTime, hours, { bookings = [], urgents = [], except } = {}) =>
  clashesWith({ date, startTime, hours }, heldByClient(bookings, urgents, holds, except)).map((d) => `${d.kind} ${d.id}`);

test('there is no limit to how many: twenty-five jobs at twenty-five hours, and room for one more', () => {
  const bookings = Array.from({ length: 25 }, (_, n) => post({ id: `j${n}`, bookingDate: `2026-12-${26 + Math.floor(n / 6)}`, startTime: `${String(6 + (n % 6) * 2).padStart(2, '0')}:00` }));
  assert.deepEqual(inTheWay('2026-12-26', '18:00', 2, { bookings }), []);
  assert.deepEqual(inTheWay('2026-12-26', '17:30', 2, { bookings }), ['post j5']);
});

test('any shared time is a clash, whichever of the three it is, and it says which', () => {
  const all = { bookings: [booking(), post({ startTime: '14:00' })], urgents: [urgent({ dateStr: '2026-12-27', startTime: '18:00' })] };
  assert.deepEqual(inTheWay('2026-12-27', '11:30', 2, all), ['booking b']);
  assert.deepEqual(inTheWay('2026-12-27', '15:30', 2, all), ['post j']);
  assert.deepEqual(inTheWay('2026-12-27', '19:30', 2, all), ['urgent u']);
  // End to start is no clash, on either side.
  assert.deepEqual(inTheWay('2026-12-27', '12:00', 2, all), []);
  // The earliest first, whatever order they were read in.
  assert.deepEqual(inTheWay('2026-12-27', '09:00', 12, { ...all, bookings: [...all.bookings].reverse() }), ['booking b', 'post j', 'urgent u']);
  // A job an old build took and has not approved is hers, not a post of his any more.
  assert.deepEqual(inTheWay('2026-12-27', '14:00', 1, { bookings: [post({ startTime: '14:00', open: false, cleanerId: 'p' })] }), ['booking j']);
});

test('across midnight too, both ways', () => {
  assert.deepEqual(inTheWay('2026-12-28', '01:00', 2, { bookings: [booking({ startTime: '22:00', hours: 4 })] }), ['booking b']);
  assert.deepEqual(inTheWay('2026-12-27', '22:00', 4, { bookings: [booking({ bookingDate: '2026-12-28', startTime: '01:00' })] }), ['booking b']);
  assert.deepEqual(inTheWay('2026-12-28', '02:00', 2, { bookings: [booking({ startTime: '22:00', hours: 4 })] }), []);
});

test('what is over holds nothing: called off, done, lapsed, or not answered before its hour', () => {
  const day = '2026-12-24';
  for (const b of [...['cancelled', 'expired', 'done', 'handled'].map((status) => booking({ status })), post({ bookingDate: day, startTime: '11:00' })]) {
    assert.deepEqual(inTheWay(b.bookingDate, b.startTime, 2, { bookings: [b] }), [], b.status);
  }
  for (const r of [urgent({ status: 'expired' }), urgent({ status: 'cancelled' }), urgent({ status: 'taken' }), urgent({ expiresAt: at(day, '11:00') }), urgent({ dateStr: day, startTime: '11:00', expiresAt: at(day, '20:00') })]) {
    assert.deepEqual(inTheWay(r.dateStr, r.startTime, 2, { urgents: [r] }), [], r.status);
  }
});

test('what is being edited is not in its own way, nor what came of it', () => {
  const day = '2026-12-25';
  // The request itself, the one his other phone put in its place, and the booking a provider has just made of it.
  assert.deepEqual(inTheWay(day, '10:00', 2, { urgents: [urgent()], except: ['u'] }), []);
  assert.deepEqual(inTheWay(day, '10:00', 2, { urgents: [urgent({ id: 'u2', editChain: ['u'] })], except: ['u'] }), []);
  assert.deepEqual(inTheWay(day, '10:00', 2, { bookings: [booking({ id: 'u_p', urgentRequestId: 'u', bookingDate: day })], except: ['u'] }), []);
  // Another one of his still is.
  assert.deepEqual(inTheWay(day, '10:00', 2, { urgents: [urgent({ id: 'u3' }), urgent()], except: ['u'] }), ['urgent u3']);
  assert.deepEqual(inTheWay('2026-12-27', '10:00', 2, { bookings: [post(), booking()], except: ['j'] }), ['booking b']);
});

test('it is written once: neither product has a copy of its own any more', () => {
  const root = new URL('../', import.meta.url);
  const site = fs.existsSync(new URL('src/lib', root));
  const files = site ? ['src/lib/postJob.ts', 'src/lib/bookings.ts', 'src/lib/urgentActions.ts'] : ['app/home.tsx'];
  for (const f of files) {
    const src = fs.readFileSync(new URL(f, root), 'utf8');
    assert.doesNotMatch(src, /(?:function|const) (?:clientHeldOn|clientHeldAround|clashingRequests|hasClashingRequest|heldByClient)\b/, f);
    assert.match(src, /import \{[^}]*\bclashingRequests\b[^}]*\} from '(?:@|\.\.)\/lib\/clientClash'/, f);
  }
});
