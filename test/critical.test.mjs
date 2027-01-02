import { test } from 'node:test';
import assert from 'node:assert/strict';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { execFileSync, spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import ts from 'typescript';
import { cut, miniReact } from './miniReact.mjs';
import { loadLib, screenPart } from './drawn.mjs';
import { atMoment, inIsrael, onEveryClock, wallText } from './clocks.mjs';
import { israelInstant } from '../.tsbuild/bookingSlot.mjs';
import { israelInstant as urgentInstant, slotOf } from '../.tsbuild/urgentRequest.mjs';
import { dayWord, jobSpan, nextJob } from '../.tsbuild/nextJob.mjs';
import { blocksAhead, todayYmd } from '../.tsbuild/workDiary.mjs';
const bookingActionsUrl = new URL('../.tsbuild/bookingActions.mjs', import.meta.url).href;
const bookingSlotUrl = new URL('../.tsbuild/bookingSlot.mjs', import.meta.url).href;
import { resolveRole } from '../.tsbuild/resolveRole.mjs';
import { mustVerifyEmail, VERIFY_REQUIRED_FROM } from '../.tsbuild/verifyRule.mjs';
import * as displayOrder from '../.tsbuild/displayOrder.mjs';
const { isAvailableNow, busyUntilNow, compareCleaners, compareJobs, holdOff, holdReach, newEntry } = displayOrder;
import { takenThen } from '../.tsbuild/orderFacts.mjs';
import { rescheduleDays, slotsExcept, firstFree, addDays, withinWorkingHours } from '../.tsbuild/reschedulePick.mjs';
import { forwardKeeps, seriesClashes } from '../.tsbuild/recurringSeries.mjs';
import { trNow, setTrLang, pinDirection } from '../.tsbuild/trNow.mjs';
import { cityFromAddress } from '../.tsbuild/cityFromAddress.mjs';
import { canRepost, replacedByEdit, cancelledNotice, serverRepostWait, SERVER_REPOST_GRACE_MS } from '../.tsbuild/bookingOrigin.mjs';
import { urgentBackOut } from '../.tsbuild/urgentRequest.mjs';
import { startDateOf, endDateOf, bookingHours, DEFAULT_BOOKING_HOURS, sameDayOverlap, bookingHoldsHours } from '../.tsbuild/bookingSlot.mjs';
import { readCalendarRemoval, readCalendarRemovals, extractPushData } from '../.tsbuild/calendarPush.mjs';
import { delivered } from './calendarPhone.mjs';
import { isUrgentRequestLive, isUrgentRequestExpired, expiryOf, URGENT_FIRST_START_HOUR, URGENT_LAST_START_HOUR, hourOfTime, urgentStartAllowed, urgentTodayClosed, urgentFirstSlot, urgentEditContext, urgentPushPlan, urgentAlertedAfter, urgentAlertOutcome, urgentPushQuiet, israelNow, URGENT_PUSH_FIRST_HOUR, URGENT_PUSH_LAST_HOUR, urgentExpiresAt, URGENT_TTL_MS } from '../.tsbuild/urgentRequest.mjs';
import { splitFields, reconcile, pendingMove, profileMove, publicCoord, privateKeysFor } from '../.tsbuild/profileFields.mjs';
import { firstNameOf, wholeName } from '../.tsbuild/firstName.mjs';
import { bookingBusyWindow, windowsOverlap, CITY_COORDS, getCoordsForCleaner, getDistanceKm, isRegionGuess, mapGoesTo, spreadStacked } from '../.tsbuild/jobUtils.mjs';
import { pushSilence } from '../.tsbuild/pushState.mjs';
import { hadACleaning, hasBookedACleaner, rebookableBookings, prefillFromBooking, repeatPlace, rowParts } from '../.tsbuild/rebookList.mjs';
import { matchJob, jobOnBoard, jobCityOf, nearestCity, filterBoard, emptyBoardReason, boardForHer } from '../.tsbuild/jobSearch.mjs';
import { urgentForHer } from '../.tsbuild/urgentForHer.mjs';
import { normText, resolvePlace, searchHints, textMatches, servesPlace, searchCleaners, servicesAsked } from '../.tsbuild/search.mjs';
import { CITY_NAMES, cityNamesFor } from '../.tsbuild/cityNames.mjs';
import { workingHoursVerdict, workDaysFromAvailability, normalizeAvailability, worksAt, bookableStarts, freeStretches, busyWindowsOn, isOnShiftNow, quietHours, ringsNow } from '../.tsbuild/cleanerTraits.mjs';
import { declinedByCleaner, claimUpdate, rejectionUpdate, rejectionReleasesToBoard, awaitsMyApproval, occupiesCleanerTime, busyWindowOf, busyFieldsOf, pendingSlotMissed, isBoardJobOfferable, pendingSlotExpired, expiryUpdate } from '../.tsbuild/bookingActions.mjs';

// Every case here is a bug that reached a real user. They are regression tests,
// not coverage: each one failed in production before it was written.

test('a profile document that has not been written yet is not a client', () => {
  // The bug: home mounts the moment the auth account exists, before registration
  // has written the profile. Concluding "client" gave a brand-new cleaner the
  // client home screen, permanently.
  assert.equal(resolveRole({ exists: false }), null);
});

test('role is read from the document once it exists', () => {
  assert.equal(resolveRole({ exists: true, data: { role: 'cleaner' } }), 'cleaner');
  assert.equal(resolveRole({ exists: true, data: { role: 'client' } }), 'client');
});

test('a document with no role field is a client', () => {
  assert.equal(resolveRole({ exists: true, data: {} }), 'client');
  assert.equal(resolveRole({ exists: true, data: null }), 'client');
});

const user = (verified, created) => ({ emailVerified: verified, metadata: { creationTime: created } });
const AFTER  = new Date(VERIFY_REQUIRED_FROM + 86400000).toUTCString();
const BEFORE = new Date(VERIFY_REQUIRED_FROM - 86400000).toUTCString();

test('a verified address is never asked to verify again', () => {
  assert.equal(mustVerifyEmail(user(true, AFTER)), false);
});

test('an account created before the cutoff is grandfathered', () => {
  // The bug this guards: demanding verification from every existing user would
  // lock out every client and cleaner already on the platform.
  assert.equal(mustVerifyEmail(user(false, BEFORE)), false);
});

test('an account created after the cutoff must verify', () => {
  assert.equal(mustVerifyEmail(user(false, AFTER)), true);
});

test('an unreadable creation time fails open, never closed', () => {
  // Locking a paying user out over a missing metadata field is worse than
  // leaving one address unverified.
  assert.equal(mustVerifyEmail(user(false, undefined)), false);
  assert.equal(mustVerifyEmail(user(false, 'not a date')), false);
});

// ── Availability ───────────────────────────────────────────────────────────
// The bug: this was computed in two places. The app subtracted the cleaner's
// busySlots; the website read the `available` flag alone. The same cleaner at
// the same moment was busy in one product and available in the other.

const AT = t => new Date(t);
const slot = (from, until) => ({ from, until });

test('a cleaner with no flag and no bookings is available', () => {
  assert.equal(isAvailableNow({}, AT('2026-09-06T10:00:00Z')), true);
});

test('switching yourself off wins over an empty calendar', () => {
  assert.equal(isAvailableNow({ available: false }, AT('2026-09-06T10:00:00Z')), false);
});

test('a cleaner inside an accepted booking is busy', () => {
  const doc = { busySlots: [slot('2026-09-06T09:00:00Z', '2026-09-06T12:00:00Z')] };
  assert.equal(isAvailableNow(doc, AT('2026-09-06T10:00:00Z')), false);
});

test('the end of a slot frees the cleaner, the start takes them', () => {
  const doc = { busySlots: [slot('2026-09-06T09:00:00Z', '2026-09-06T12:00:00Z')] };
  assert.equal(isAvailableNow(doc, AT('2026-09-06T09:00:00Z')), false, 'start is inside');
  assert.equal(isAvailableNow(doc, AT('2026-09-06T12:00:00Z')), true, 'end is not');
});

test('busy until: the end of the job under way, back-to-back jobs as one, in Israel time', () => {
  const doc = { busySlots: [
    { from: '2026-12-17T10:00:00Z', until: '2026-12-17T12:00:00Z' },
    { from: '2026-12-17T12:00:00Z', until: '2026-12-17T13:30:00Z' },
    { from: '2026-12-17T15:00:00Z', until: '2026-12-17T16:00:00Z' },
  ] };
  // 11:00Z is inside the first; the second starts as it ends; the third is apart. 13:30Z = 15:30 in Israel (winter).
  assert.equal(busyUntilNow(doc, AT('2026-12-17T11:00:00Z')), '15:30');
  assert.equal(busyUntilNow(doc, AT('2026-12-17T14:00:00Z')), null, 'between jobs she is not busy');
  assert.equal(busyUntilNow({}, AT('2026-12-17T11:00:00Z')), null);
  assert.equal(busyUntilNow({ busySlots: [{ from: 'x', until: 'y' }] }, AT('2026-12-17T11:00:00Z')), null);
});

test('a booking that is over does not keep the cleaner busy', () => {
  const doc = { busySlots: [slot('2026-09-06T06:00:00Z', '2026-09-06T08:00:00Z')] };
  assert.equal(isAvailableNow(doc, AT('2026-09-06T10:00:00Z')), true);
});

test('a malformed slot never takes a working cleaner off the market', () => {
  // A bad timestamp is our bug. Failing closed would hide a real cleaner from
  // every client until someone noticed.
  const doc = { busySlots: [slot('not a date', ''), null, undefined] };
  assert.equal(isAvailableNow(doc, AT('2026-09-06T10:00:00Z')), true);
});

test('busySlots that is not an array is ignored, not thrown on', () => {
  assert.equal(isAvailableNow({ busySlots: null }, AT('2026-09-06T10:00:00Z')), true);
  assert.equal(isAvailableNow({ busySlots: 'nonsense' }, AT('2026-09-06T10:00:00Z')), true);
});

// ── Booking slots ──────────────────────────────────────────────────────────
// The bug: the shape regexes accept times that are not real times. '24:30'
// matches HH:mm, and new Date(y, m, d, 24, 30) is 00:30 the NEXT day — a real
// calendar event, on the wrong date, with every result code reporting success.
// Indistinguishable from "it never synced" to the person looking at their
// calendar.

const slotAt = (bookingDate, startTime, hours) => ({ bookingDate, startTime, hours });

test('a normal slot parses to exactly what was stored', () => {
  const d = startDateOf(slotAt('2026-09-06', '14:30'));
  assert.equal(d.getFullYear(), 2026);
  assert.equal(d.getMonth(), 8);      // September
  assert.equal(d.getDate(), 6);
  assert.equal(d.getHours(), 14);
  assert.equal(d.getMinutes(), 30);
});

test('an hour that rolls into the next day is rejected, not silently moved', () => {
  assert.equal(startDateOf(slotAt('2026-09-06', '24:30')), null);
  assert.equal(startDateOf(slotAt('2026-09-06', '99:00')), null);
});

test('a month or day that rolls over is rejected the same way', () => {
  assert.equal(startDateOf(slotAt('2026-13-06', '10:00')), null, 'month 13');
  assert.equal(startDateOf(slotAt('2026-09-32', '10:00')), null, 'day 32');
  assert.equal(startDateOf(slotAt('2026-02-30', '10:00')), null, '30 February');
});

test('a real leap day is accepted', () => {
  // The rollover check must not be so eager that it rejects valid dates.
  const d = startDateOf(slotAt('2028-02-29', '09:00'));
  assert.notEqual(d, null);
  assert.equal(d.getDate(), 29);
});

test('midnight is a valid start time', () => {
  const d = startDateOf(slotAt('2026-09-06', '00:00'));
  assert.notEqual(d, null);
  assert.equal(d.getHours(), 0);
});

test('a malformed or missing slot yields null, never a guess', () => {
  for (const bad of [
    slotAt('', ''), slotAt('2026-09-06', ''), slotAt('', '10:00'),
    slotAt('06/09/2026', '10:00'), slotAt('2026-9-6', '10:00'),
    slotAt('2026-09-06', '1030'), {}, null, undefined,
  ]) {
    assert.equal(startDateOf(bad), null, `${JSON.stringify(bad)} should not parse`);
  }
});

test('a booking with no stated length falls back to the default', () => {
  assert.equal(bookingHours(slotAt('2026-09-06', '10:00')), DEFAULT_BOOKING_HOURS);
  assert.equal(bookingHours(slotAt('2026-09-06', '10:00', 0)), DEFAULT_BOOKING_HOURS);
  assert.equal(bookingHours(slotAt('2026-09-06', '10:00', -3)), DEFAULT_BOOKING_HOURS);
  assert.equal(bookingHours(slotAt('2026-09-06', '10:00', 'abc')), DEFAULT_BOOKING_HOURS);
});

test('an event never ends before it starts', () => {
  // A negative or zero duration would produce exactly that, and the calendar
  // API accepts it without complaint.
  for (const h of [undefined, 0, -3, 'abc', NaN]) {
    const b = slotAt('2026-09-06', '10:00', h);
    assert.ok(endDateOf(b).getTime() > startDateOf(b).getTime(), `hours=${h}`);
  }
});

test('a stated length is honoured', () => {
  const b = slotAt('2026-09-06', '10:00', 3);
  assert.equal(endDateOf(b).getTime() - startDateOf(b).getTime(), 3 * 3600000);
});

test('an unreadable slot has no end either', () => {
  assert.equal(endDateOf(slotAt('2026-09-06', '24:30', 2)), null);
});

// ── Silent calendar push ───────────────────────────────────────────────────
// The payload arrives from the network. The only thing it may cause is the
// removal of an event this device created, for the user it names.

test('a cancellation push is read into a removal', () => {
  assert.deepEqual(
    readCalendarRemoval({ type: 'booking-cancelled', bookingId: 'bk1', uid: 'u1' }),
    { bookingId: 'bk1', uid: 'u1' },
  );
});

test('the spelling the apps already send is accepted too', () => {
  // The visible cancellation notification has carried `booking_cancelled`
  // since long before this task existed; reusing it is what lets the removal
  // work with no Cloud Function, which this project cannot deploy.
  assert.deepEqual(
    readCalendarRemoval({ type: 'booking_cancelled', bookingId: 'bk1', uid: 'u1' }),
    { bookingId: 'bk1', uid: 'u1' },
  );
});

test('a push of any other type removes nothing', () => {
  assert.equal(readCalendarRemoval({ type: 'message', bookingId: 'bk1', uid: 'u1' }), null);
  assert.equal(readCalendarRemoval({ bookingId: 'bk1', uid: 'u1' }), null, 'no type at all');
});

test('a payload missing either id removes nothing', () => {
  const base = { type: 'booking-cancelled', bookingId: 'bk1', uid: 'u1' };
  assert.equal(readCalendarRemoval({ ...base, bookingId: '' }), null);
  assert.equal(readCalendarRemoval({ ...base, uid: '' }), null);
  assert.equal(readCalendarRemoval({ ...base, bookingId: '   ' }), null, 'whitespace is empty');
  assert.equal(readCalendarRemoval({ ...base, bookingId: undefined }), null);
});

test('a non-string id is not coerced into one', () => {
  // `String(42)` would be a plausible id and a wrong one.
  const base = { type: 'booking-cancelled', bookingId: 'bk1', uid: 'u1' };
  assert.equal(readCalendarRemoval({ ...base, bookingId: 42 }), null);
  assert.equal(readCalendarRemoval({ ...base, uid: { toString: () => 'u1' } }), null);
});

test('visits of a regular cleaning called off together all come out of the calendar', () => {
  assert.deepEqual(
    readCalendarRemovals({ type: 'booking_cancelled', bookingId: 'h1-s2', bookingIds: 'h1-s2,h1-s3, h1-s4', uid: 'u1' }).map(r => r.bookingId),
    ['h1-s2', 'h1-s3', 'h1-s4'],
  );
  // A bad id in the list is dropped, not the whole list; a bad push removes nothing.
  assert.deepEqual(
    readCalendarRemovals({ type: 'booking_cancelled', bookingId: 'h1-s2', bookingIds: 'h1-s3,../x,', uid: 'u1' }).map(r => r.bookingId),
    ['h1-s2', 'h1-s3'],
  );
  assert.deepEqual(readCalendarRemovals({ type: 'message', bookingId: 'h1', bookingIds: 'a,b', uid: 'u1' }), []);
});

test('a malformed payload is ignored, never guessed at', () => {
  for (const bad of [null, undefined, 'booking-cancelled', 42, []]) {
    assert.equal(readCalendarRemoval(bad), null, `${JSON.stringify(bad)}`);
  }
});

test('the notification payload is found in every shape the platforms send', () => {
  const payload = { type: 'booking-cancelled', bookingId: 'bk1', uid: 'u1' };
  const shapes = {
    'android headless (raw data)':   { data: payload },
    'ios notification object':       { request: { content: { data: payload } } },
    'wrapped notification':          { notification: { request: { content: { data: payload } } } },
    'android notification.data':     { notification: { data: payload } },
    'content.data':                  { content: { data: payload } },
    'already unwrapped':             payload,
    // What the installed library makes of a push (test/calendarPhone.mjs delivered).
    'android, as it came':           delivered('android', payload, { words: true }),
    'android, data only':            delivered('android', payload),
    'iphone, as it came':            delivered('ios', payload, { words: true }),
    'iphone, data only':             delivered('ios', payload),
  };
  for (const [name, shape] of Object.entries(shapes)) {
    assert.deepEqual(readCalendarRemoval(extractPushData(shape)),
      { bookingId: 'bk1', uid: 'u1' }, name);
  }
});

test('an unrecognised shape yields nothing rather than a guess', () => {
  for (const bad of [null, undefined, 42, 'x', {}, { data: {} }, { nope: { deep: 1 } }]) {
    assert.equal(readCalendarRemoval(extractPushData(bad)), null, JSON.stringify(bad));
  }
});

test('a self-referential payload does not hang the task', () => {
  const loop = {};
  loop.data = loop;
  assert.equal(extractPushData(loop), null);
});

// ── Urgent request expiry ──────────────────────────────────────────────────
// One question was being answered five times, three different ways. A legacy
// request with no `expiresAt` showed on both job boards, was invisible in the
// app's urgent popup, and was deleted out from under all of them the moment its
// owner opened their dashboard. An unparseable timestamp inverted every one of
// those at once, because `NaN > now` and `NaN <= now` are both false.

const AT2 = t => new Date(t);
const req = expiresAt => ({ expiresAt });

test('a request that has not yet lapsed is live and not deletable', () => {
  const r = req('2026-09-07T18:00:00Z');
  assert.equal(isUrgentRequestLive(r, AT2('2026-09-07T12:00:00Z')), true);
  assert.equal(isUrgentRequestExpired(r, AT2('2026-09-07T12:00:00Z')), false);
});

test('a request past its expiry is neither live nor kept', () => {
  const r = req('2026-09-07T10:00:00Z');
  assert.equal(isUrgentRequestLive(r, AT2('2026-09-07T12:00:00Z')), false);
  assert.equal(isUrgentRequestExpired(r, AT2('2026-09-07T12:00:00Z')), true);
});

test('the exact moment of expiry is over, not still running', () => {
  const r = req('2026-09-07T12:00:00Z');
  assert.equal(isUrgentRequestLive(r, AT2('2026-09-07T12:00:00Z')), false);
  assert.equal(isUrgentRequestExpired(r, AT2('2026-09-07T12:00:00Z')), true);
});

test('a request nobody can date is hidden, and its owner can clear it', () => {
  // Hidden from every board, because showing an unbounded request would rush a
  // cleaner to a job that may have lapsed weeks ago.
  //
  // But sweepable, which is the correction to the first version of this. Not
  // sweeping it left the request invisible AND undeletable while still open —
  // and lib/clientClash, which filters by client and date and not by status,
  // then blocked its own owner from posting anything at that time, forever,
  // with nothing on screen to explain it. Only the owner ever sweeps, in both
  // products and in the rules, so this clears a person's own broken request.
  for (const bad of [req(undefined), req(null), req(''), req('   '), req('not a date'), {}, null]) {
    assert.equal(isUrgentRequestLive(bad, AT2('2026-09-07T12:00:00Z')), false,
      `live: ${JSON.stringify(bad)}`);
    assert.equal(isUrgentRequestExpired(bad, AT2('2026-09-07T12:00:00Z')), true,
      `sweepable: ${JSON.stringify(bad)}`);
  }
});

test('expiryOf returns null rather than NaN', () => {
  // NaN was the bug: every comparison against it is false, so it read as
  // "not expired" to one call site and "not live" to another.
  assert.equal(expiryOf(req('not a date')), null);
  assert.equal(expiryOf(req(undefined)), null);
  assert.equal(expiryOf(req('2026-09-07T12:00:00Z')), Date.parse('2026-09-07T12:00:00Z'));
});

// ── Claiming, approving, rejecting ─────────────────────────────────────────
// A job off the board is asked about on the approval screen first, and her yes there
// takes it and approves it in one write (Ofek, 24.12.2026). Builds up to 261 take it
// first, and it waits for a yes: what serves such a job stays.

const posted   = (x = {}) => ({ origin: 'open', status: 'pending', open: true, clientUid: 'c1', cleanerId: '', ...x });
const directed = (x = {}) => ({ origin: undefined, status: 'pending', open: false, clientUid: 'c1', cleanerId: 'k1', ...x });

test('taking an open job approves it, in the same write', () => {
  const u = claimUpdate('k1', 'Cleaner');
  assert.equal(u.status, 'confirmed', 'nobody holds a job without having agreed to it');
  assert.equal(u.open, false, 'and off the board so nobody else claims it');
  assert.equal(u.cleanerId, 'k1');
});

test('rejecting a posted job puts it back on the board, it does not kill it', () => {
  // The job belongs to the client. Cancelling it because one cleaner changed
  // their mind would make them post it again.
  const u = rejectionUpdate(posted({ open: false, cleanerId: 'k1' }));
  assert.equal(u.open, true);
  assert.equal(u.status, 'pending');
  assert.equal(u.cleanerId, '', 'cleared so another cleaner can take it');
  assert.equal(u.cleanerName, '');
  assert.equal(u.status === 'cancelled', false);
});

test('rejecting a booking addressed to me cancels it', () => {
  // Nowhere to go back to: the client chose this cleaner.
  const u = rejectionUpdate(directed());
  assert.equal(u.status, 'cancelled');
  assert.equal(u.cancelledBy, 'cleaner');
  assert.ok(u.cancelledAt);
});

test('turning a booking down is told apart from cancelling one that was approved', () => {
  // The bug: both end as cancelled by the cleaner, and the client was told
  // "your booking was cancelled" for a request nobody had ever agreed to.
  const declined = { ...directed(), ...rejectionUpdate(directed()) };
  assert.equal(declined.cancelledFrom, 'pending');
  assert.equal(declinedByCleaner(declined), true);
  // Approved first, then called off: that is a cancellation.
  for (const status of ['confirmed', 'onway']) {
    const was = { ...directed(), status };
    const off = { ...was, ...rejectionUpdate(was) };
    assert.equal(off.cancelledFrom, status);
    assert.equal(declinedByCleaner(off), false);
  }
  // Called off by a build that recorded nothing: cancelled, as it always read.
  assert.equal(declinedByCleaner({ status: 'cancelled', cancelledBy: 'cleaner' }), false);
  // The client's own cancellation is never "declined", whatever it carries.
  assert.equal(declinedByCleaner({ status: 'cancelled', cancelledBy: 'client', cancelledFrom: 'pending' }), false);
  assert.equal(declinedByCleaner({ status: 'pending', cancelledBy: 'cleaner', cancelledFrom: 'pending' }), false);
  assert.equal(declinedByCleaner(null), false);
  // A job put back on the board is not cancelled at all, and carries no such mark.
  assert.equal('cancelledFrom' in rejectionUpdate(posted({ open: false, cleanerId: 'k1' })), false);

  // The popup's title and sentence follow it, in every language.
  const home = readFileSync(new URL('../app/home.tsx', import.meta.url), 'utf8');
  assert.match(home, /\{cancelledByAdmin \? cancelledAdminTitle : declinedByCleaner\(cancelledPopup\)\s+\? \(\(t as any\)\.bookingRejectedPopupTitle \?\?/);
  // Back out by itself: the grey line says only what happened; the news is in
  // its own box (Ofek, 16.12.2026).
  assert.match(home, /if \(declinedByCleaner\(cancelledPopup\)\) \{\s+if \(notice === 'reposted'\) return tt\.bookingRejectedPopupBase \?\?/);
  const dict = readFileSync(new URL('../lib/translations.ts', import.meta.url), 'utf8');
  const popup = dict.slice(dict.indexOf('const CANCELLED_POPUP'), dict.indexOf('for (const L of Object.keys(CANCELLED_POPUP))'));
  for (const field of ['rejTitle', 'rejBase', 'rejReposted', 'rejPlain']) {
    assert.equal(popup.split(`\n    ${field}: `).length - 1, 7, `${field} in seven languages`);
    assert.ok(dict.includes(`.bookingRejectedPopup${field.slice(3)} = c.${field};`), `${field} is wired`);
  }
});

test('the two rejections are told apart by origin, not by guesswork', () => {
  assert.equal(rejectionReleasesToBoard(posted()), true);
  assert.equal(rejectionReleasesToBoard(directed()), false);
  assert.equal(rejectionReleasesToBoard({ origin: 'urgent' }), false);
  assert.equal(rejectionReleasesToBoard({}), false);
  assert.equal(rejectionReleasesToBoard(null), false);
});

test('the approve bar shows only for a booking that is really mine and really waiting', () => {
  assert.equal(awaitsMyApproval(directed({ cleanerId: 'k1' }), 'k1'), true);
});

test('it never shows for a job still open to everyone', () => {
  // Claimable by anyone — an approve button here would be a lie.
  assert.equal(awaitsMyApproval(posted({ open: true, cleanerId: 'k1' }), 'k1'), false);
});

test('it never shows for somebody else booking, or once decided', () => {
  assert.equal(awaitsMyApproval(directed({ cleanerId: 'k2' }), 'k1'), false, 'another cleaner');
  assert.equal(awaitsMyApproval(directed({ status: 'confirmed' }), 'k1'), false, 'already approved');
  assert.equal(awaitsMyApproval(directed({ status: 'cancelled' }), 'k1'), false, 'already cancelled');
  assert.equal(awaitsMyApproval(directed({ status: 'done' }), 'k1'), false, 'finished');
});

test('a missing uid or booking shows nothing rather than throwing', () => {
  assert.equal(awaitsMyApproval(directed(), ''), false);
  assert.equal(awaitsMyApproval(null, 'k1'), false);
  assert.equal(awaitsMyApproval(undefined, 'k1'), false);
});

test('a job the cleaner claimed holds their time even before they approve it', () => {
  // It is off the board and nobody else can take it. Leaving it out let the
  // board keep offering overlapping work and let a second job be approved for
  // the same hour with no warning.
  assert.equal(occupiesCleanerTime({ status: 'pending', origin: 'open', open: false, cleanerId: 'k1' }), true);
});

test('a confirmed, active or on-the-way job holds their time', () => {
  for (const status of ['confirmed', 'active', 'onway']) {
    assert.equal(occupiesCleanerTime({ status, cleanerId: 'k1' }), true, status);
  }
});

test('a request the client sent and the cleaner has not accepted does not', () => {
  // Otherwise anyone could freeze a cleaner's calendar by sending bookings
  // they never answer. A DIRECT booking is the client's request, not the
  // cleaner's commitment.
  assert.equal(occupiesCleanerTime({ status: 'pending', origin: 'direct', open: false, cleanerId: 'k1' }), false);
});

test('an urgent job the cleaner claimed holds their time too', () => {
  // Same argument as a board job: it is off the board, it carries this
  // cleaner's name, and nobody else can take it. Leaving urgent out left that
  // whole route double-bookable.
  assert.equal(occupiesCleanerTime({ status: 'pending', origin: 'urgent', open: false, cleanerId: 'k1' }), true);
});

test('the busy window lands on the booking, not merely at the right length', () => {
  // A mutant that pinned every window to 1 January 2000 — ignoring the date and
  // time entirely — passed the whole suite, because nothing asserted WHERE the
  // window sits. That blind spot is what let a re-implemented parser roll
  // `2026-13-05` into January 2027 and block an hour four months away.
  const w = busyWindowOf({ bookingDate: '2026-09-20', startTime: '14:30', hours: 2 });
  const from = new Date(w.from);
  assert.equal(from.getFullYear(), 2026);
  assert.equal(from.getMonth(), 8, 'September');
  assert.equal(from.getDate(), 20);
  assert.equal(from.getHours(), 14);
  assert.equal(from.getMinutes(), 30);
});

test('a date that only looks valid is refused, not rolled over', () => {
  // Every one of these matches the shape regex. new Date() rolls them silently.
  for (const bookingDate of ['2026-13-05', '2026-00-15', '0026-01-15', '2026-02-30']) {
    assert.equal(busyWindowOf({ bookingDate, startTime: '10:00' }), null, bookingDate);
  }
  assert.equal(busyWindowOf({ bookingDate: '2026-09-20', startTime: '24:00' }), null, '24:00');
});

test('the two date readers agree about what is unreadable', () => {
  // They used to disagree: Date.parse took `2026-02-30` as 2 March and `24:00`
  // as next midnight, so one function saw a real instant where the other saw
  // nonsense — and a job with a bad date wrote no window AND refused to go back
  // on the board.
  const at = new Date('2026-09-20T12:00:00Z');
  for (const bookingDate of ['2026-02-30', '2026-13-05', '0026-01-15']) {
    const b = { origin: 'open', status: 'pending', bookingDate, startTime: '10:00' };
    assert.equal(busyWindowOf(b), null, `window: ${bookingDate}`);
    // Unreadable means "not passed", so the job can still be put back.
    assert.equal(rejectionReleasesToBoard(b, at), true, `release: ${bookingDate}`);
  }
});

test('a job still on the board holds nobody time', () => {
  assert.equal(occupiesCleanerTime({ status: 'pending', origin: 'open', open: true, cleanerId: '' }), false);
});

test('a finished or cancelled job holds no time', () => {
  assert.equal(occupiesCleanerTime({ status: 'done', cleanerId: 'k1' }), false);
  assert.equal(occupiesCleanerTime({ status: 'cancelled', origin: 'open', open: false, cleanerId: 'k1' }), false);
  assert.equal(occupiesCleanerTime(null), false);
});

test('a job whose time has passed still goes back to the client', () => {
  // It used to cancel, on the reasoning that yesterday's cleaning would sit on
  // the board for good. isBoardJobOfferable filters it now (see below), and the
  // rules never allowed the cancel anyway: cleanerIsNotDestroyingABoardJob
  // refuses a claimed board job being cancelled by anyone but the client, so
  // every write this produced was permission-denied and swallowed. The job
  // stayed claimed, off the board, holding the hour.
  const past = { origin: 'open', status: 'pending', bookingDate: '2026-09-01', startTime: '10:00' };
  const at = new Date('2026-09-08T12:00:00Z');
  assert.equal(rejectionReleasesToBoard(past, at), true);
  assert.equal(rejectionUpdate(past, at).open, true);
  assert.equal(rejectionUpdate(past, at).cleanerId, '');
  // And it carries no busy window back with it.
  assert.equal(rejectionUpdate(past, at).busyFrom, '');
});

test('a job still ahead of us goes back on the board', () => {
  const ahead = { origin: 'open', status: 'pending', bookingDate: '2026-09-20', startTime: '10:00' };
  const at = new Date('2026-09-08T12:00:00Z');
  assert.equal(rejectionReleasesToBoard(ahead, at), true);
  assert.equal(rejectionUpdate(ahead, at).open, true);
});

test('a settled job is never released, whatever its origin', () => {
  // The rules refuse this outright; the client must not even try.
  for (const status of ['done', 'cancelled', 'active', 'onway', 'confirmed']) {
    assert.equal(rejectionReleasesToBoard({ origin: 'open', status }), false, status);
  }
});

test('a job with no readable time is still releasable', () => {
  // Failing closed here would strand it; the date is our bug, not the client's.
  assert.equal(rejectionReleasesToBoard({ origin: 'open', status: 'pending' }), true);
});

test('a claim writes the window it occupies, so clients see the cleaner as busy', () => {
  // Board jobs carry no busyFrom/busyUntil, and those are the only fields
  // published to busySlots — so a cleaner holding one still showed a green
  // "available now" dot to every client.
  const u = claimUpdate('k1', 'Cleaner', { bookingDate: '2026-09-20', startTime: '10:00', hours: 3 });
  assert.ok(u.busyFrom && u.busyUntil, 'a window was written');
  assert.equal(new Date(u.until ?? u.busyUntil).getTime() - new Date(u.busyFrom).getTime(), 3 * 3600000);
});

test('a claim on an undateable booking writes no window rather than a guessed one', () => {
  // A guessed window would block hours the cleaner never agreed to.
  const u = claimUpdate('k1', 'Cleaner', { bookingDate: '', startTime: '' });
  assert.equal(u.busyFrom, undefined);
  assert.equal(u.status, 'confirmed', 'the rest of the claim still happens');
});

test('a booking with no stated length is assumed to run two hours', () => {
  const w = busyWindowOf({ bookingDate: '2026-09-20', startTime: '09:00' });
  assert.equal(new Date(w.until).getTime() - new Date(w.from).getTime(), 2 * 3600000);
});

test('a job I claimed and never answered, whose time has gone, is closable', () => {
  const at = new Date('2026-09-20T15:00:00Z');
  const missed = { status: 'pending', open: false, origin: 'open', cleanerId: 'k1', bookingDate: '2026-09-20', startTime: '09:00' };
  assert.equal(pendingSlotMissed(missed, 'k1', at), true);
  // Released, not cancelled — the rules refuse the cancel, so the sweep's write
  // was denied on exactly the documents the sweep exists for, and the failure
  // was hidden by its catch. Released, it leaves the cleaner's calendar and
  // isBoardJobOfferable keeps it off every board.
  const write = rejectionUpdate(missed, at);
  assert.equal(write.open, true, 'back to the client, not destroyed');
  assert.equal(write.status, 'pending');
  // And it cannot come straight back round the sweep: released, it no longer
  // occupies anyone's time, which is what pendingSlotMissed requires.
  assert.equal(pendingSlotMissed({ ...missed, ...write }, 'k1', at), false);
});

test('a job still ahead, or somebody else, is left alone by the sweep', () => {
  const at = new Date('2026-09-20T15:00:00Z');
  const claimed = (x = {}) => ({ status: 'pending', origin: 'open', open: false, cleanerId: 'k1', bookingDate: '2026-09-20', startTime: '09:00', ...x });
  assert.equal(pendingSlotMissed(claimed({ bookingDate: '2026-09-25' }), 'k1', at), false, 'still ahead');
  assert.equal(pendingSlotMissed(claimed({ cleanerId: 'k2' }), 'k1', at), false, 'somebody else holds it');
  assert.equal(pendingSlotMissed(claimed({ status: 'confirmed' }), 'k1', at), false, 'already approved');
});

test('the sweep never touches a request the client sent and I ignored', () => {
  // It used to. Opening the app cancelled every ignored direct request going
  // back months, and each of those clients got a full-screen "your cleaner
  // cancelled" dialog, months late.
  const at = new Date('2026-09-20T15:00:00Z');
  const ignored = { status: 'pending', origin: 'direct', open: false, cleanerId: 'k1', bookingDate: '2026-09-19', startTime: '09:00' };
  assert.equal(pendingSlotMissed(ignored, 'k1', at), false);
});

test('the sweep does not reach back into history', () => {
  const at = new Date('2026-09-20T15:00:00Z');
  const ancient = { status: 'pending', origin: 'open', open: false, cleanerId: 'k1', bookingDate: '2026-01-05', startTime: '09:00' };
  const recent  = { status: 'pending', origin: 'open', open: false, cleanerId: 'k1', bookingDate: '2026-09-19', startTime: '09:00' };
  assert.equal(pendingSlotMissed(ancient, 'k1', at), false, 'eight months ago is history');
  assert.equal(pendingSlotMissed(recent, 'k1', at), true, 'yesterday is a missed job');
});

test('a booking with no origin is the client\'s request, not the cleaner\'s claim', () => {
  // This used to assert the opposite, and locked in a contradiction:
  // occupiesCleanerTime read the raw field, so no origin meant "claimed", while
  // bookingOrigin in the same repo answers 'direct' for the same document.
  //
  // The live writer of such documents is the app's recurring booking. Reading
  // it as a claim published an unanswered client request into busySlots —
  // freezing an hour the cleaner never agreed to — and let the sweep cancel it
  // with cancelledBy: 'cleaner', which is the "your cleaner cancelled, months
  // late" dialog pendingSlotMissed was written to stop.
  const at = new Date('2026-09-20T15:00:00Z');
  const noOrigin = { status: 'pending', open: false, cleanerId: 'k1', bookingDate: '2026-09-20', startTime: '09:00' };
  assert.equal(occupiesCleanerTime(noOrigin), false);
  assert.equal(pendingSlotMissed(noOrigin, 'k1', at), false, 'the sweep leaves the client their request');
  // A claim off the board still holds its hour, and so does an urgent one.
  assert.equal(occupiesCleanerTime({ ...noOrigin, origin: 'open' }), true);
  assert.equal(occupiesCleanerTime({ ...noOrigin, origin: 'urgent' }), true);
  assert.equal(occupiesCleanerTime({ ...noOrigin, origin: 'direct' }), false);
  // A legacy document still on the board reads as an advert, as it always did.
  assert.equal(occupiesCleanerTime({ status: 'pending', open: true, cleanerId: '' }), false);
});

test('the sweep never cancels work that was already approved', () => {
  // occupiesCleanerTime is true for confirmed/active/onway too, so without an
  // explicit pending check the sweep cancelled jobs that had very likely
  // happened — days after the fact.
  const at = new Date('2026-09-20T15:00:00Z');
  for (const status of ['confirmed', 'active', 'onway', 'done']) {
    assert.equal(pendingSlotMissed(
      { status, origin: 'open', open: false, cleanerId: 'k1', bookingDate: '2026-09-20', startTime: '09:00' },
      'k1', at,
    ), false, status);
  }
});

test('a job whose time has passed is not offered on the board', () => {
  // Claiming one is cancelled straight back by the sweep, so the cleaner sees
  // the approve bar vanish with no explanation and the client is told their
  // cleaner cancelled — for a job that was never live.
  const at = new Date('2026-09-20T15:00:00Z');
  assert.equal(isBoardJobOfferable({ bookingDate: '2026-09-19', startTime: '09:00' }, at), false);
  assert.equal(isBoardJobOfferable({ bookingDate: '2026-09-25', startTime: '09:00' }, at), true);
});

test('a job with an unreadable date is still offered', () => {
  // Hiding it would punish the client for our bad field; the claim just writes
  // no busy window for it.
  const at = new Date('2026-09-20T15:00:00Z');
  assert.equal(isBoardJobOfferable({ bookingDate: 'nonsense', startTime: '09:00' }, at), true);
  assert.equal(isBoardJobOfferable({}, at), true);
  assert.equal(isBoardJobOfferable(null, at), false, 'but nothing is not a job');
});

test('demo cleaners are opt-in, not on by default', () => {
  // The bug: DEMO_DEFAULT_ON was flipped on for a testing round and left on,
  // shipping 200 invented cleaners with invented ratings to real customers on
  // both products. It is a source assertion because the flag is a module
  // constant read at startup — nothing else can observe it having been flipped.
  const src = readFileSync(new URL('../lib/demoMode.ts', import.meta.url), 'utf8');
  assert.match(src, /const DEMO_DEFAULT_ON = false;/);
});

test('a registration payload carries no reputation fields', () => {
  // The bug: the cleaner branch wrote rating: 0 and reviews: 0, and the users
  // create rule refuses any document whose keys include them. Every cleaner
  // signup was permission-denied, the catch deleted the auth account, and the
  // person saw a generic "try again" that never stopped being wrong.
  const src = readFileSync(new URL('../app/register.tsx', import.meta.url), 'utf8');
  for (const field of ['rating', 'reviews', 'reviewCount', 'reviewsCount',
                       'blocked', 'blockedUntilReview', 'identityVerified', 'adminNote']) {
    assert.doesNotMatch(src, new RegExp(`data\\.${field}\\s*=`),
      `register.tsx writes ${field}, which the users create rule forbids`);
  }
});

test('the busy window is written under the names a booking actually stores', () => {
  // The bug: the website spread busyWindowOf() straight into the urgent claim,
  // which writes `from`/`until`. toSlots filters on busyFrom && busyUntil, so
  // the booking never reached busySlots — the cleaner kept a green "available
  // now" dot through the whole job and a second client could book the hour.
  // The app's urgent claim wrote no window at all. One helper now, both spread.
  const b = { bookingDate: '2026-09-20', startTime: '14:30', hours: 2 };
  const fields = busyFieldsOf(b);
  assert.deepEqual(Object.keys(fields).sort(), ['busyFrom', 'busyUntil']);
  assert.equal(fields.busyFrom, busyWindowOf(b).from);
  assert.equal(fields.busyUntil, busyWindowOf(b).until);
});

test('an unreadable booking yields no busy fields rather than a guessed window', () => {
  assert.deepEqual(busyFieldsOf(null), {});
  assert.deepEqual(busyFieldsOf({ bookingDate: 'nonsense', startTime: '09:00' }), {});
  // And a claim of one carries no window rather than blocking an invented hour.
  assert.equal(claimUpdate('c1', 'Dana', { bookingDate: 'nonsense', startTime: '09:00' }).busyFrom, undefined);
});

test('a busy window written in one timezone is read the same in another', () => {
  // The blind spot: every existing window check derives and reads in ONE
  // process, so the writer's timezone always equals the reader's and the
  // tainted instant cancels out. It passes under any TZ.
  //
  // The real shape is a cleaner in Israel and a client abroad. busyWindowOf
  // builds the instant from the WRITER's local clock and the order form compares
  // it against a window built from the READER's — so once the offsets differ by
  // as much as the job is long, the two windows stop overlapping entirely and
  // the check reports the cleaner free. Two clients, one hour, no warning.
  //
  // Child processes because TZ is read once, at process start.
  const derive = (tz) => JSON.parse(execFileSync(process.execPath, [
    '-e',
    `import('${bookingActionsUrl}').then(m => {
       process.stdout.write(JSON.stringify(
         m.busySlotOf({ bookingDate: '2026-09-20', startTime: '14:30', hours: 2 })));
     })`,
  ], { env: { ...process.env, TZ: tz } }).toString());

  const israel = derive('Asia/Jerusalem');
  const london = derive('Europe/London');

  // The instants too, since 25.12.2026: both are Israel's hours, whatever clock
  // the writer's phone is on. Older documents in production carry the writer's.
  assert.deepEqual([israel.from, israel.until], ['2026-09-20T11:30:00.000Z', '2026-09-20T13:30:00.000Z']);
  assert.deepEqual([london.from, london.until], [israel.from, israel.until]);

  // The published shape is what matters, and it does not move.
  assert.deepEqual(
    { date: israel.date, s: israel.s, e: israel.e },
    { date: london.date, s: london.s, e: london.e },
    'a busy window must name the same hours whoever writes it and whoever reads it',
  );
  assert.deepEqual(
    { date: israel.date, s: israel.s, e: israel.e },
    { date: '2026-09-20', s: 14 * 60 + 30, e: 16 * 60 + 30 },
  );
});

test('a job spanning the clock change keeps its wall-clock length', () => {
  // Israel's clocks go back on the night of 24–25 October 2026. A two-hour job
  // starting 01:00 that night covers three hours of elapsed time, so adding
  // absolute milliseconds ended it at 02:00 instead of 03:00 — the window was
  // one wall-clock hour short and the last hour was bookable by somebody else.
  // One hour a year, Israel included.
  //
  // A child process because TZ is read once, at process start, and CI runs UTC.
  const end = execFileSync(process.execPath, [
    '-e',
    `import('${bookingSlotUrl}').then(m => {
       const d = m.endDateOf({ bookingDate: '2026-10-25', startTime: '01:00', hours: 2 });
       process.stdout.write(JSON.stringify({ h: d.getHours(), day: d.getDate() }));
     })`,
  ], { env: { ...process.env, TZ: 'Asia/Jerusalem' } }).toString();

  assert.deepEqual(JSON.parse(end), { h: 3, day: 25 },
    'two hours from 01:00 is 03:00 on the clock, whatever the offset did in between');
});

// 25.12.2026: a day and an hour of a job are Israel's. They were read on the
// phone's own clock, so a phone set to New York put a cleaning of 10:00 at
// 17:00 in Israel: in its calendar, in "her hour has passed", in the hours it
// published. test/clocks.mjs sets this process to each of the four clocks.
const DAY_JOB = { bookingDate: '2026-12-30', startTime: '10:00', hours: 3 };   // 08:00–11:00 UTC

test('a job of 10:00 is at 10:00 in Israel, on a phone set to any clock', () => onEveryClock(async (tz) => {
  const iso = (d) => d && new Date(d).toISOString();
  assert.equal(iso(startDateOf(DAY_JOB)), '2026-12-30T08:00:00.000Z', tz);
  assert.equal(iso(endDateOf(DAY_JOB)), '2026-12-30T11:00:00.000Z', tz);
  assert.equal(iso(startDateOf({ bookingDate: '2026-09-20', startTime: '14:30' })), '2026-09-20T11:30:00.000Z', `${tz}, summer`);
  assert.deepEqual(busyFieldsOf(DAY_JOB), { busyFrom: '2026-12-30T08:00:00.000Z', busyUntil: '2026-12-30T11:00:00.000Z' }, tz);
  assert.deepEqual(jobSpan(DAY_JOB), { start: Date.UTC(2026, 11, 30, 8), end: Date.UTC(2026, 11, 30, 11) }, tz);
  // It leaves the board, and a request for it lapses, at its hour: not before, not after.
  const posted = { ...DAY_JOB, status: 'pending', open: true, cleanerId: '' };
  const urgent = { status: 'open', dateStr: '2026-12-30', startTime: '10:00', expiresAt: '2026-12-31T00:00:00.000Z' };
  for (const [now, ahead] of [['2026-12-30T07:59:00Z', true], ['2026-12-30T08:01:00Z', false]]) {
    assert.equal(isBoardJobOfferable(posted, new Date(now)), ahead, `${tz} ${now}`);
    assert.equal(isUrgentRequestLive(urgent, new Date(now)), ahead, `${tz} ${now}`);
  }
  assert.equal(nextJob([{ ...DAY_JOB, id: 'a', status: 'confirmed' }], Date.parse('2026-12-30T10:59:00Z'))?.id, 'a', tz);
  assert.equal(nextJob([{ ...DAY_JOB, id: 'a', status: 'confirmed' }], Date.parse('2026-12-30T11:01:00Z')), null, tz);
  // "Today" and "tomorrow", at 00:30 in Israel: still the 29th in New York and by UTC.
  const night = new Date('2026-12-29T22:30:00Z');
  assert.equal(dayWord(DAY_JOB, night.getTime()), 'today', tz);
  await atMoment(night.getTime(), () => {
    assert.equal(todayYmd(), '2026-12-30', tz);
    assert.deepEqual([israelNow().getHours(), israelNow().getMinutes()], [0, 30], tz);
    assert.equal(urgentPushQuiet(), true, tz);
    assert.equal(blocksAhead([{ id: 'x', date: '2026-12-29', from: '22:00', to: '23:30' }]), null, `${tz}: yesterday's block is over`);
  });
}));

test('the nights the clock changes: a job ends at the hour written on it', () => onEveryClock((tz) => {
  // Friday 26.3.2027, 02:00 → 03:00. Four hours from 23:00 end at 03:00: three have passed.
  const march = { bookingDate: '2027-03-25', startTime: '23:00', hours: 4 };
  assert.deepEqual(busyFieldsOf(march), { busyFrom: '2027-03-25T21:00:00.000Z', busyUntil: '2027-03-26T00:00:00.000Z' }, tz);
  assert.deepEqual([inIsrael(startDateOf(march)), inIsrael(endDateOf(march))], ['2027-03-25 23:00', '2027-03-26 03:00'], tz);
  // Sunday 31.10.2027, 02:00 → 01:00. The same four hours take five.
  const october = { ...march, bookingDate: '2027-10-30' };
  assert.deepEqual(busyFieldsOf(october), { busyFrom: '2027-10-30T20:00:00.000Z', busyUntil: '2027-10-31T01:00:00.000Z' }, tz);
  assert.deepEqual([inIsrael(startDateOf(october)), inIsrael(endDateOf(october))], ['2027-10-30 23:00', '2027-10-31 03:00'], tz);
  // 02:30 is not on the clock in March: an hour on. 01:30 is there twice in October: the first.
  assert.equal(startDateOf({ bookingDate: '2027-03-26', startTime: '02:30' }).toISOString(), '2027-03-26T00:30:00.000Z', tz);
  assert.equal(startDateOf({ bookingDate: '2027-10-31', startTime: '01:30' }).toISOString(), '2027-10-30T22:30:00.000Z', tz);
  // The mornings after: a whole day apart by the clock, whatever has passed.
  assert.equal(startDateOf({ bookingDate: '2027-03-26', startTime: '10:00' }).toISOString(), '2027-03-26T07:00:00.000Z', tz);
  assert.equal(startDateOf({ bookingDate: '2027-10-31', startTime: '10:00' }).toISOString(), '2027-10-31T08:00:00.000Z', tz);
}));

test('Israel\'s clock is read alike by the two shared files, and on a phone in Israel nothing has moved', () => onEveryClock((tz) => {
  // Every half hour of the two weeks around each change of 2026 and 2027, and one of each day between.
  const walls = [];
  for (let day = Date.UTC(2026, 0, 1); day < Date.UTC(2028, 0, 1); day += 86400000) {
    const near = [Date.UTC(2026, 2, 27), Date.UTC(2026, 9, 25), Date.UTC(2027, 2, 26), Date.UTC(2027, 9, 31)].some((c) => Math.abs(day - c) <= 7 * 86400000);
    for (let m = near ? 0 : 600; m < (near ? 1440 : 601); m += 30) walls.push(day + m * 60000);
  }
  for (const wall of walls) {
    const [bookingDate, startTime] = wallText(wall);
    const at = israelInstant(wall);
    assert.equal(urgentInstant(wall), at, `${tz} ${bookingDate} ${startTime}`);
    assert.equal(slotOf({ dateStr: bookingDate, startTime }), at, `${tz} ${bookingDate} ${startTime}`);
    const skipped = startTime.startsWith('02:') && (bookingDate === '2026-03-27' || bookingDate === '2027-03-26');
    assert.equal(inIsrael(at), wallText(skipped ? wall + 3600000 : wall).join(' '), `${tz} ${bookingDate} ${startTime}`);
    // As the phone's own clock had it, where that is Israel's.
    if (tz === 'Asia/Jerusalem') assert.equal(at, new Date(...bookingDate.split('-').map((x, i) => Number(x) - (i === 1 ? 1 : 0)), ...startTime.split(':').map(Number)).getTime(), `${bookingDate} ${startTime}`);
  }
}));

test('the forms and the lists of the app go by Israel\'s day and hour', () => {
  const src = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
  const home = src('app/home.tsx');
  const profile = src('app/profile.tsx');
  const past = cut(home, 'const jobInPast = () => {', '\n  };\n', 'has the hour passed');
  const first = cut(home, 'const defaultSlot = (() => {', '\n  })();\n', 'where the post form opens');
  const days = `${cut(profile, 'function dateOnly(', '\n}\n', 'a day')} ${cut(profile, 'const dayOfBooking =', ';\n', 'the day of a booking')}`;
  const week = `${days} ${cut(profile, 'const weekStart = (', '\n  const weekBookings = ', 'the week').replace(/\n {2}const weekBookings = $/, '')} ${cut(profile, 'const weekBookings = ', '});\n', 'the jobs of the week')}`;
  // Her hours as an older version stored them, as two instants only: 10:00–12:00 in Israel.
  const taken = (startTime) => takenThen({ busySlots: [{ from: '2026-12-24T08:00:00.000Z', until: '2026-12-24T10:00:00.000Z' }] }, { bookingDate: '2026-12-24', startTime, hours: 2 });
  const urgent = cut(home, 'const urgentTimeDefaults = () => {', '\n  };\n', 'where the urgent form opens');
  return onEveryClock((tz) => atMoment(Date.parse('2026-12-24T08:30:00Z'), async () => {   // 10:30 in Israel, Thursday
    assert.deepEqual([taken('08:00'), taken('09:00'), taken('11:30'), taken('12:00')], [false, true, true, false], tz);
    const opens = [];
    screenPart(urgent, 'urgentTimeDefaults', { israelNow, urgentFirstSlot, urgentTodayClosed, URGENT_LAST_START_HOUR, setUrgentDate: (d) => opens.push(d), setUrgentHour: (h) => opens.push(h), setUrgentHours() {}, setUrgentRooms() {} })();
    assert.deepEqual(opens, ['today', 11], tz);
    const passed = (hour) => screenPart(past, 'jobInPast', { date: new Date(2026, 11, 24), hour, israelNow })();
    assert.deepEqual([10, 10.5, 11].map(passed), [true, true, false], tz);
    const at = screenPart(first, 'defaultSlot', { POST_LAST_HOUR: 20, israelNow });
    assert.deepEqual([todayYmd(at.d), at.h], ['2026-12-24', 11], tz);
    // The provider's week, and each job under its own day: in New York all of it stood a day early.
    const b = (id, bookingDate) => ({ id, bookingDate, status: 'confirmed' });
    const list = [b('sat', '2026-12-19'), b('sun', '2026-12-20'), b('thu', '2026-12-24'), b('last', '2026-12-26'), b('next', '2026-12-27')];
    assert.deepEqual(screenPart(week, 'weekBookings', { incomingBks: list, nowDate: israelNow() }).map((x) => x.id), ['sun', 'thu', 'last'], tz);
    assert.equal(screenPart(days, 'dayOfBooking', {})(list[2]).getDate(), 24, tz);
  }));
});

test('no screen of the app reads a job\'s day or hour on the phone\'s own clock', () => {
  const dir = (d) => readdirSync(new URL(`../${d}`, import.meta.url)).filter((f) => /\.tsx?$/.test(f)).map((f) => `${d}/${f}`);
  const files = [...dir('app'), ...dir('lib')];
  assert.ok(files.length > 100, String(files.length));
  for (const f of files) {
    const text = readFileSync(new URL(`../${f}`, import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
    // new Date(`${date}T${time}`): an instant on this phone's clock. lib/bookingSlot startDateOf is Israel's.
    assert.doesNotMatch(text, /new Date\(`\$\{[^`]*\}T\$\{/, f);
    // new Date('2026-12-24') is midnight of London: the 23rd in America.
    if (f !== 'lib/endJob.ts') assert.doesNotMatch(text, /new Date\(\w+\??\.bookingDate\b/, f);
    // What asks for Israel's clock is not given the phone's.
    assert.doesNotMatch(text, /(urgentFirstSlot|urgentTodayClosed|urgentPushQuiet|todayYmd|defaultDraft|freeSlotDays)\([^()]*new Date\((\)|\w*[nN]ow)/, f);
    assert.doesNotMatch(text, /ymdOf\(new Date\(\)\)/, f);
    // Nor through a name: `const now = new Date()`, then freeSlotDays(now) further down.
    for (const m of text.matchAll(/const (\w+) = new Date\((?:\)|\w*[nN]ow)/g)) {
      assert.doesNotMatch(text.slice(m.index, m.index + 6000), new RegExp(`(urgentFirstSlot|urgentTodayClosed|urgentPushQuiet|todayYmd|defaultDraft|freeSlotDays)\\(${m[1]}\\b`), f);
    }
  }
});

test('the light map is Google\'s own map, not a restyle of it', async () => {
  // The bug: a grey "silver" style washed the roads and labels out until the
  // home-screen map showed no streets and no city names. The style still has to
  // exist (it keeps the phone's night mode off), but it may change nothing.
  const { MAP_STYLE_LIGHT } = await import(new URL('../.tsbuild/mapStyle.mjs', import.meta.url).href);
  assert.ok(MAP_STYLE_LIGHT.length > 0, 'an empty style would let the dark style stick after leaving dark mode');
  for (const rule of MAP_STYLE_LIGHT) {
    for (const styler of rule.stylers) {
      assert.deepEqual(Object.keys(styler), ['visibility'], `${JSON.stringify(rule)} restyles the map`);
      assert.equal(styler.visibility, 'on', `${JSON.stringify(rule)} hides part of the map`);
    }
  }
});

test('a real job is never ranked below a demo card', () => {
  // The bug: both boards pad a quiet area with invented jobs, 26 on the web and
  // 6 in the app even with demo mode off, and ranked them against real posts on
  // distance and rotation alone. A job a client had just reposted landed among
  // them, and the cleaner looking for it scrolled past cards that do not exist.
  const demos = Array.from({ length: 26 }, (_, i) => ({ id: `bot_${i}`, distKm: i % 5, demo: true }));
  const far = { id: 'b_far', distKm: 29 };
  const near = { id: 'b_near', distKm: 2 };
  const sorted = [...demos, far, near].sort(compareJobs);
  assert.deepEqual(sorted.slice(0, 2).map((j) => j.id), ['b_near', 'b_far'],
    'real jobs first, and nearer before farther among them');
  assert.ok(sorted.slice(2).every((j) => j.demo), 'every demo card after the real work');
});

test('urgent work tops the board, then today, then the rest by distance', () => {
  // The finding (9.12.2026): an urgent request posted an hour ago, the one
  // card that expires if nobody acts, sat in the middle of the board under
  // next week's work, because only distance and rotation ordered real jobs.
  const later = Array.from({ length: 12 }, (_, i) => ({ id: `b_later_${i}`, distKm: i * 3 }));
  const today = { id: 'b_today', distKm: 25, today: true };
  const urgentFar = { id: 'u_far', distKm: 28, urgent: true, today: true };
  const demoUrgent = { id: 'bot_u_0', distKm: 1, urgent: true, today: true, demo: true };
  const sorted = [...later, demoUrgent, today, urgentFar].sort(compareJobs);
  assert.deepEqual(sorted.slice(0, 2).map((j) => j.id), ['u_far', 'b_today'],
    'urgent first even when far, then today\'s job, before nearer work for later');
  assert.equal(sorted.at(-1).id, 'bot_u_0', 'a demo card stays below real work, urgent or not');
  const rest = sorted.slice(2, -1).map((j) => Math.floor(j.distKm / 5));
  assert.deepEqual(rest, [...rest].sort((x, y) => x - y), 'the rest still nearest first by band');
});

test('a board job is placed in its own city, not one its street is named after', () => {
  // The bug: the longest city name anywhere in a saved address won, so a job on
  // שדרות ירושלים in חריש was posted in ירושלים, 77 km off — out of range for
  // every cleaner in חריש and missing from a search for it. With no known city
  // the public field got the flat number (the app) or the street (the web).
  const known = { 'חריש': {}, 'ירושלים': {}, 'תל אביב': {}, 'נתניה': {} };
  const cases = [
    ['שדרות ירושלים 5, חריש, קומה 2, דירה 3', 'חריש'],
    ['רחוב תל אביב 12, נתניה', 'נתניה'],
    ['הרצל 10, חריש', 'חריש'],
    ['חריש', 'חריש'],
    ['העיר חריש', 'חריש'],
    ['הגפן 3, מושב גן יאשיה, בית פרטי', 'מושב גן יאשיה'],
    ['הגפן 3, קומה 1, דירה 4', ''],
    ['', ''],
  ];
  for (const [address, city] of cases) assert.equal(cityFromAddress(address, known), city, address);
});

test('a booking whose hour has passed is no longer offered for approval', () => {
  // A real screen on 16.9 offered to approve a booking for 14.9 22:00, and
  // approving it would have closed a cleaning that never happened as done.
  const at = new Date('2026-09-16T12:00:00');
  assert.equal(awaitsMyApproval(directed({ bookingDate: '2026-09-14', startTime: '22:00' }), 'k1', at), false);
  assert.equal(awaitsMyApproval(directed({ bookingDate: '2026-09-20', startTime: '10:00' }), 'k1', at), true);
  assert.equal(awaitsMyApproval(directed(), 'k1', at), true, 'an unreadable slot is not a reason to hide it');
});

test('an unanswered direct booking whose hour passed expires; a claim is left to its own sweep', () => {
  const at = new Date('2026-09-16T12:00:00');
  const past = directed({ origin: 'direct', bookingDate: '2026-09-14', startTime: '22:00' });
  assert.equal(pendingSlotExpired(past, 'k1', at), true);
  assert.equal(pendingSlotExpired({ ...past, cleanerId: 'k2' }, 'k1', at), false, 'somebody else');
  assert.equal(pendingSlotExpired({ ...past, status: 'confirmed' }, 'k1', at), false, 'answered');
  assert.equal(pendingSlotExpired({ ...past, bookingDate: '2026-09-20' }, 'k1', at), false, 'still ahead');
  const claim = posted({ open: false, cleanerId: 'k1', bookingDate: '2026-09-14', startTime: '22:00' });
  assert.equal(pendingSlotExpired(claim, 'k1', at), false, 'a board claim belongs to pendingSlotMissed');
  assert.equal(expiryUpdate(at).status, 'expired');
});

test('a two-and-a-half-hour job lasts two and a half hours', () => {
  const b = { bookingDate: '2026-10-01', startTime: '10:00', hours: 2.5 };
  assert.equal(endDateOf(b).getTime() - startDateOf(b).getTime(), 150 * 60000);
});

test('an urgent request whose slot has passed is not live, whatever its expiry says', () => {
  // Handed back after its slot, it got a fresh hour and was claimable on both boards.
  const r = { expiresAt: '2099-01-01T00:00:00Z', dateStr: '2026-09-16', startTime: '06:00' };
  assert.equal(isUrgentRequestLive(r, new Date('2026-09-16T09:40:00')), false);
  assert.equal(isUrgentRequestLive({ ...r, startTime: '23:00' }, new Date('2026-09-16T09:40:00')), true);
});

test('repost is offered for a board job and a direct booking, not for an urgent one that went back out by itself', () => {
  assert.equal(canRepost({ origin: 'open' }), true);
  assert.equal(canRepost({ origin: 'urgent' }), false);
  // Since 18.11.2026: a client whose chosen cleaner pulled out may put the hour
  // on the board (at their own press — the popup says only the town shows).
  assert.equal(canRepost({ origin: 'direct' }), true);
  assert.equal(canRepost({}), true);   // unclassified legacy = direct
});

test('a city is not read out of a street name, a floor, or the wrong end of an address', () => {
  const known = { 'חריש': {}, 'ירושלים': {}, 'חיפה': {}, 'תל אביב': {}, 'ת"א': {}, 'קריית שמונה': {} };
  const cases = [
    ['שדרות ירושלים 5 חריש', 'חריש'],
    ['חריש שדרות ירושלים 5', 'חריש'],
    ['רחוב חיפה 10 חריש', 'חריש'],
    ['הגפן 3, קומה קרקע, דירה 2', ''],
    ['כפר חב"ד, שדרות ירושלים', ''],
    ['ת״א', 'ת"א'],
    ['תל-אביב', 'תל אביב'],
    ['קרית שמונה', 'קריית שמונה'],
  ];
  for (const [address, city] of cases) assert.equal(cityFromAddress(address, known), city, address);
});

// ── The private half of a profile (lib/profileFields) ────────────────────────
// `users/{uid}` is readable by any signed-in account, and a client's uid is on
// every job they post. These decide what such an account gets to see.

test("a client's position is private and a cleaner's is how she is found; nobody's phone is public", () => {
  // A provider's too since 24.12.2026: the server gives it to the client of an approved booking.
  for (const role of ['client', 'cleaner', null]) assert.equal(privateKeysFor(role).includes('phone'), true, String(role));
  // No role yet (a document mid-registration) is treated as a client: the cautious half.
  assert.deepEqual(['client', 'cleaner', null].map((role) => privateKeysFor(role).includes('lat')), [true, false, true]);
  // Nobody's bank details, home address or ID photo are public, either way.
  for (const role of ['client', 'cleaner']) {
    for (const key of ['email', 'bankAccount', 'idPhotoB64', 'savedAddresses', 'cleanerAddress']) {
      assert.equal(privateKeysFor(role).includes(key), true, `${role}/${key}`);
    }
  }
});

test('a profile write is split, and a cleaner is placed to about a kilometre', () => {
  const { pub, priv } = splitFields({
    name: 'דנה', role: 'cleaner', city: 'חריש', price: 90,
    lat: 32.461234, lng: 35.048765, cleanerAddress: 'הגפן 3, חריש', bankAccount: '12345',
  }, 'cleaner');
  assert.deepEqual(pub, { name: 'דנה', role: 'cleaner', city: 'חריש', price: 90, lat: 32.46, lng: 35.05 });
  assert.deepEqual(priv, { cleanerAddress: 'הגפן 3, חריש', bankAccount: '12345' });
});

test('her age and her citizenship are written to the private half alone, and leave the public one', () => {
  const { pub, priv } = splitFields({ name: 'קרן', age: 34, citizenship: 'ישראלית' }, 'cleaner');
  assert.deepEqual(pub, { name: 'קרן' });
  assert.deepEqual(priv, { age: 34, citizenship: 'ישראלית' });
  // The save removes from the public half every key named private (lib/privateProfile batchProfile)…
  for (const k of ['age', 'citizenship']) assert.ok(privateKeysFor('cleaner').includes(k), k);
  // …and a profile saved before is moved at the next sign-in, or by the admin's sweep.
  const move = pendingMove({ role: 'cleaner', name: 'קרן', age: 34, citizenship: 'ישראלית' });
  assert.deepEqual([move.any, move.keys], [true, ['age', 'citizenship']]);
});

test("a client's full home address does not stay in the public `city` field", () => {
  // Registration asks for the whole address and stored it under `city`.
  const { pub, priv } = splitFields({ city: 'שדרות ירושלים 5, חריש', phone: '0501234567' }, 'client');
  assert.equal(pub.city, 'חריש');
  assert.equal(priv.city, 'שדרות ירושלים 5, חריש');
  assert.equal(priv.phone, '0501234567');
  assert.equal(pub.phone, undefined);
});

test("only a client's first name is public; the whole one is in the private half (24.12.2026)", () => {
  const { pub, priv, clearPrivate } = splitFields({ name: 'רון כהן', role: 'client' }, 'client');
  assert.deepEqual([pub.name, priv.name, clearPrivate], ['רון', 'רון כהן', []]);
  // Nothing more to say: no private copy, and one from before goes.
  const short = splitFields({ name: 'רון', role: 'client' }, 'client');
  assert.deepEqual([short.pub.name, short.priv.name, short.clearPrivate], ['רון', undefined, ['name']]);
  // A provider's name is on her card, and a role that was not read is not guessed.
  for (const role of ['cleaner', null]) {
    const x = splitFields({ name: 'דנה לוי' }, role);
    assert.deepEqual([x.pub.name, x.priv.name], ['דנה לוי', undefined], String(role));
  }
  // What an older build still writes whole is moved.
  assert.equal(pendingMove({ role: 'client', name: 'רון כהן' }).any, true);
  assert.deepEqual(profileMove({ role: 'client', name: 'רון כהן' }, {}), { priv: { name: 'רון כהן' }, pub: { name: 'רון' }, off: [] });
  assert.equal(profileMove({ role: 'client', name: 'רון' }, { name: 'רון כהן' }), null);
  assert.equal(profileMove({ role: 'cleaner', name: 'דנה לוי' }, {}), null);
});

test("a provider's phone leaves the public half, and never over a newer private one (24.12.2026)", () => {
  assert.deepEqual(profileMove({ role: 'cleaner', name: 'דנה לוי', phone: '0501111111' }, {}), { priv: { phone: '0501111111' }, pub: {}, off: ['phone'] });
  // The blank an older build's form put there is the form's, not hers.
  assert.deepEqual(profileMove({ role: 'cleaner', phone: '' }, { phone: '0502222222' }), { priv: {}, pub: {}, off: ['phone'] });
  assert.deepEqual(splitFields({ phone: '0501111111', price: 60 }, 'cleaner'), { pub: { price: 60 }, priv: { phone: '0501111111' }, clearPrivate: [] });
});

test('the first name of a name, as others see it before a job is approved (lib/firstName)', () => {
  for (const [name, first] of [
    ['רון כהן', 'רון'], ['  רון   כהן ', 'רון'], ['רון', 'רון'], ['Anna-Maria Rossi', 'Anna-Maria'], ['ד״ר דנה לוי', 'דנה'], ['Mr. John Smith', 'John'],
    ['א. כהן', 'א.'], ['J. Robert Smith', 'Robert'], ['عبد الله حسن', 'عبد الله'], ['Абрам Коган', 'Абрам'], ['', ''], [null, ''], [{ a: 1 }, ''],
  ]) assert.equal(firstNameOf(name), first, String(name));
  assert.ok([...firstNameOf('א'.repeat(60))].length <= 21);
  // The whole name is shown to its owner and to the management while it is the same person's.
  assert.equal(wholeName('רון', 'רון כהן'), 'רון כהן');
  assert.equal(wholeName('דן', 'רון כהן'), 'דן');
  assert.equal(wholeName('רון', undefined), 'רון');
});

test('a city that is only a city leaves no private copy behind', () => {
  // Without the clear, an old full address in the private half would keep
  // winning the merge after the person fixed the field.
  const { pub, priv, clearPrivate } = splitFields({ city: 'חריש' }, 'client');
  assert.equal(pub.city, 'חריש');
  assert.equal(priv.city, undefined);
  assert.deepEqual(clearPrivate, ['city']);
});

test('what still has to move off the public document', () => {
  assert.equal(pendingMove({ role: 'client', name: 'דנה' }).any, false);
  assert.equal(pendingMove({ role: 'client', phone: '050' }).any, true);
  assert.equal(pendingMove({ role: 'cleaner', phone: '050' }).any, true);
  assert.equal(pendingMove({ role: 'cleaner', bankNum: '12' }).any, true);
  assert.equal(pendingMove({ role: 'cleaner', lat: 32.461234 }).any, true);
  assert.equal(pendingMove({ role: 'cleaner', lat: publicCoord(32.461234) }).any, false);
});

test('a stale copy left by an older build does not overwrite the real one', () => {
  // An old build fills its edit form from the public document, where the field
  // is now gone, and saves the blank back. That blank is the form's, not the
  // person's.
  assert.equal(reconcile('', '0501234567'), '0501234567');
  assert.equal(reconcile('0507654321', '0501234567'), '0507654321');   // actually typed: it wins
  assert.equal(reconcile(undefined, 'הגפן 3'), 'הגפן 3');
  assert.equal(reconcile('הגפן 3', undefined), 'הגפן 3');
  // Address lists are merged, not replaced — the old web client re-saved the
  // list as the one address it had just used.
  assert.deepEqual(reconcile(['ב'], ['א', 'ב']), ['ב', 'א']);
});

test('jobs in the same town get a pin each, not one pin on top of the others', () => {
  // Jobs are placed by city, so three jobs in one town were one tappable pin.
  const town = { lat: 32.46, lng: 35.05 };
  const jobs = [{ id: 'a' }, { id: 'b' }, { id: 'c' }, { id: 'nowhere' }];
  const pts = spreadStacked(jobs, (j) => (j.id === 'nowhere' ? null : town));
  assert.deepEqual(pts.map((p) => p.item.id), ['a', 'b', 'c']);   // no place, no pin
  assert.deepEqual([pts[0].lat, pts[0].lng], [town.lat, town.lng]); // the first stays put
  const keys = new Set(pts.map((p) => `${p.lat.toFixed(6)},${p.lng.toFixed(6)}`));
  assert.equal(keys.size, 3);
  for (const p of pts.slice(1)) {
    // Close enough to still read as that town: well under a kilometre.
    assert.ok(Math.abs(p.lat - town.lat) < 0.01 && Math.abs(p.lng - town.lng) < 0.01);
  }
});

test("a cleaner cannot be booked on a day off or outside her hours", () => {
  // Nothing checked this: a day she had switched off could be booked.
  // Sun–Thu, 09:00–17:00; Friday off; Saturday never touched.
  const week = {
    sun: { active: true, start: 9, end: 17 }, mon: { active: true, start: 9, end: 17 },
    tue: { active: true, start: 9, end: 17 }, wed: { active: true, start: 9, end: 17 },
    thu: { active: true, start: 9, end: 17 }, fri: { active: false, start: 9, end: 17 },
  };
  const SUN = 0, FRI = 5, SAT = 6;
  assert.equal(workingHoursVerdict(week, SUN, 9, 3).verdict, 'ok');
  assert.equal(workingHoursVerdict(week, SUN, 14, 3).verdict, 'ok');            // ends exactly at 17:00
  assert.equal(workingHoursVerdict(week, FRI, 10, 2).verdict, 'day-off');
  assert.equal(workingHoursVerdict(week, SAT, 10, 2).verdict, 'day-off');       // a day never set is not a working day
  const early = workingHoursVerdict(week, SUN, 7, 2);
  assert.deepEqual(early, { verdict: 'outside-hours', start: 9, end: 17 });     // the message can name her hours
  assert.equal(workingHoursVerdict(week, SUN, 15.5, 2).verdict, 'outside-hours'); // 15:30 for two hours runs past 17:00
});

test('an urgent push skips a cleaner who does not work then', () => {
  // The urgent broadcast filtered on distance, price and an overlapping job,
  // but never on the hours the cleaner herself published — so a cleaner who
  // does not work Fridays was woken by a 🚨 push for a Friday job, on the one
  // channel the app is allowed to interrupt her on, for work she cannot take.
  const week = {
    sun: { active: true, start: 9, end: 17 }, mon: { active: true, start: 9, end: 17 },
    tue: { active: true, start: 9, end: 17 }, wed: { active: true, start: 9, end: 17 },
    thu: { active: true, start: 9, end: 17 }, fri: { active: false, start: 9, end: 17 },
  };
  const SUN = 0, FRI = 5, SAT = 6;
  assert.equal(worksAt(week, SUN, 10, 2), true);
  assert.equal(worksAt(week, SUN, 15, 2), true);          // ends exactly at 17:00
  assert.equal(worksAt(week, FRI, 10, 2), false);         // a day she switched off
  assert.equal(worksAt(week, SAT, 10, 2), false);         // a day she never set
  assert.equal(worksAt(week, SUN, 7, 2), false);          // starts before she does
  assert.equal(worksAt(week, SUN, 8.5, 2), false);        // …even by half an hour
  // A job that starts inside her day rings her although it would run past the
  // end of it. It had to fit whole, and with every profile ending at 18:00 and
  // an urgent job two hours long by default, a request sent after 16:00 rang
  // nobody — under a list showing those providers available that minute.
  assert.equal(worksAt(week, SUN, 16, 2), true);
  assert.equal(worksAt(week, SUN, 16.5, 3), true);
  // From the first minute of her day, however long the job.
  assert.equal(worksAt(week, SUN, 9, 2), true);
  assert.equal(worksAt(week, SUN, 9, 9), true);
  // Her day is over when the job starts: not rung.
  assert.equal(worksAt(week, SUN, 17, 2), false);
  assert.equal(worksAt(week, SUN, 19, 2), false);
  // A direct booking must still fit her hours whole.
  assert.equal(workingHoursVerdict(week, SUN, 16, 2).verdict, 'outside-hours');
});

test('an urgent push skips a cleaner who switched every day off', () => {
  // With every day off, "never set" and "chose to work no days" look the same
  // to the verdict. The profile's availabilitySet flag tells them apart, and
  // worksAt used to drop it — so a cleaner who turned all her days off was
  // still woken for every urgent job in range.
  const allOff = { sun: { active: false, start: 9, end: 17 }, mon: { active: false, start: 9, end: 17 } };
  assert.equal(worksAt(allOff, 0, 10, 2, true), false);   // she chose this
  assert.equal(worksAt(allOff, 0, 10, 2, false), true);   // never touched it
});

test('an urgent cleaning cannot start after 22:00', () => {
  // Both pickers ran to 23:30, so a 🚨 push could go out for a cleaning at
  // half past eleven at night.
  assert.equal(URGENT_LAST_START_HOUR, 22);
  assert.equal(urgentStartAllowed(22), true);
  assert.equal(urgentStartAllowed(21.5), true);
  assert.equal(urgentStartAllowed(22.5), false);
  assert.equal(urgentStartAllowed(23.5), false);
  assert.equal(urgentStartAllowed(NaN), false);            // an unparseable time is not allowed
  assert.equal(hourOfTime('21:30'), 21.5);
  assert.equal(hourOfTime('22:00'), 22);
  assert.equal(urgentStartAllowed(hourOfTime('22:30')), false);
  assert.ok(Number.isNaN(hourOfTime('')));
  assert.ok(Number.isNaN(hourOfTime('late')));
});

test('after the last start the form moves to tomorrow instead of offering nothing', () => {
  const at = (h, m) => new Date(2026, 8, 27, h, m);
  // The app rounds up to the next half hour.
  assert.equal(urgentTodayClosed(at(21, 30)), false);      // 21:30 is still a slot
  assert.equal(urgentTodayClosed(at(21, 45)), false);      // rounds up to 22:00 — still allowed
  assert.equal(urgentTodayClosed(at(22, 0)), false);       // 22:00 exactly
  assert.equal(urgentTodayClosed(at(22, 1)), true);        // next slot is 22:30
  assert.equal(urgentTodayClosed(at(23, 50)), true);
  // The website adds 30 minutes of lead time, so it closes half an hour sooner.
  assert.equal(urgentTodayClosed(at(21, 30), 30), false);  // first slot 22:00
  assert.equal(urgentTodayClosed(at(21, 31), 30), true);   // first slot 22:30
  // Morning is untouched.
  assert.equal(urgentTodayClosed(at(8, 0)), false);
});

test('an urgent push still reaches a cleaner who never set her hours', () => {
  // `unset` must stay alertable. Reading "no hours published" as "never works"
  // would cut every cleaner who skipped that step in registration out of the
  // urgent market without anyone choosing that.
  assert.equal(worksAt(undefined, 3, 10, 2), true);
  assert.equal(worksAt({}, 3, 10, 2), true);
  assert.equal(worksAt({ sun: { active: false } }, 0, 10, 2), true);
});

test('a profile that never set its hours stays bookable', () => {
  // Older profiles have no availability; reading that as "never works" would
  // make every one of them unbookable.
  assert.equal(workingHoursVerdict(undefined, 2, 10, 2).verdict, 'unset');
  assert.equal(workingHoursVerdict({}, 2, 10, 2).verdict, 'unset');
  assert.equal(workingHoursVerdict({ sun: { active: false } }, 0, 10, 2).verdict, 'unset');
  // The oldest shape, a bare `true`, is 9–18 — as the profile screen reads it.
  assert.equal(workingHoursVerdict({ mon: true }, 1, 10, 2).verdict, 'ok');
  assert.equal(workingHoursVerdict({ mon: true }, 1, 17, 2).verdict, 'outside-hours');
});

test('a cleaner who switched every day off is not bookable, once she chose that herself', () => {
  const allOff = { sun: { active: false, start: 9, end: 17 }, mon: { active: false, start: 9, end: 17 } };
  // Chose her days (availabilitySet): a week with none on means she is not working.
  assert.equal(workingHoursVerdict(allOff, 0, 10, 2, true).verdict, 'day-off');
  // Never touched them: the website's editor saves a full week of "off" for
  // her anyway, so that cannot be read as "never works".
  assert.equal(workingHoursVerdict(allOff, 0, 10, 2, false).verdict, 'unset');
});

test("a day stored as a bare `true` is a working day everywhere, not just in the booking check", () => {
  // It was: working to the check, not working on her card, and "off" in the
  // website's editor — which then saved it that way.
  assert.deepEqual(workDaysFromAvailability({ mon: true, tue: { active: true } }), [1, 2]);
  assert.deepEqual(normalizeAvailability({ mon: true }).mon, { active: true, start: 9, end: 18 });
});

test("an older build's rebuilt address does not overwrite the real one", () => {
  // Build 200 rebuilds `address` from what the public document still holds —
  // by then only the city — and saves it.
  assert.equal(reconcile('תל אביב', 'הרצל 5, תל אביב, קומה 3, דירה 7', 'address'), 'הרצל 5, תל אביב, קומה 3, דירה 7');
  assert.equal(reconcile('תל אביב', 'הרצל 5, תל אביב', 'city'), 'הרצל 5, תל אביב');
  // Its one-entry list goes after the real ones, not in front of them.
  const real = [{ address: 'הרצל 5', isPrimary: true }, { address: 'ביאליק 2' }];
  const old = [{ address: 'תל אביב', isPrimary: true }];
  assert.deepEqual(reconcile(old, real, 'savedAddresses').map((a) => a.address), ['הרצל 5', 'ביאליק 2', 'תל אביב']);
  // A phone or bank account someone actually typed still wins.
  assert.equal(reconcile('0507654321', '0501234567', 'phone'), '0507654321');
});


// ── The cleaner's job search ────────────────────────────────────────────────
// Reported as "searching as a cleaner finds nothing, not by name and not by
// city". Reproduced on a seeded board: a client's name found 0 jobs, "תל אביב"
// found two of three, and "חיפה" found nothing because the job sat outside the
// cleaner's radius and the radius ran before the search.

const TABLE = {
  'תל אביב': { lat: 32.0853, lng: 34.7818 },
  'רמת גן':  { lat: 32.0684, lng: 34.8248 },
  'חיפה':    { lat: 32.794,  lng: 34.9896 },
};

test("a cleaner can find a job by the client's name", () => {
  // The name is printed on every card and was never searched.
  const job = { clientName: 'רותם לוי', addrCity: 'תל אביב', serviceType: 'ניקיון רגיל' };
  assert.equal(matchJob(job, 'רותם'), 'client');
  assert.equal(matchJob(job, 'רותם לוי'), 'client');
  assert.equal(matchJob(job, 'לוי'), 'client');
});

test('a job whose document names no town is still found by town', () => {
  // Jobs from before addrCity carry coordinates only; the address itself is in
  // the private half now. The nearest town stands in.
  const legacy = { clientName: 'נועה', serviceType: 'ניקיון רגיל' };
  const town = nearestCity({ lat: 32.08, lng: 34.78 }, TABLE);
  assert.equal(town, 'תל אביב');
  assert.equal(jobCityOf(legacy, town), 'תל אביב');
  assert.equal(matchJob(legacy, 'תל אביב', { fallbackCity: town }), 'place');
  // Without the fallback it cannot be found — the bug.
  assert.equal(matchJob(legacy, 'תל אביב'), 'none');
});

test('a point in open country is not placed in the least-far town', () => {
  assert.equal(nearestCity({ lat: 30.5, lng: 34.9 }, TABLE), null);   // the Negev
  assert.equal(nearestCity(null, TABLE), null);
  assert.equal(nearestCity({ lat: NaN, lng: 34 }, TABLE), null);
});

test('a town or a client reaches past the radius; browsing and services do not', () => {
  // The radius is the cleaner's own answer to how far she goes — right for
  // browsing. But a cleaner who types "חיפה" is asking about Haifa.
  assert.equal(jobOnBoard('place', 80, 30), true);
  assert.equal(jobOnBoard('client', 80, 30), true);
  assert.equal(jobOnBoard('service', 80, 30), false);   // "משרדים" is still browsing
  assert.equal(jobOnBoard('service', 10, 30), true);
  assert.equal(jobOnBoard('service', null, 30), true);  // unknown distance never hides
  assert.equal(jobOnBoard('none', 1, 30), false);
});

test('an empty search is browsing, and keeps the radius', () => {
  const job = { clientName: 'x', addrCity: 'חיפה' };
  assert.equal(matchJob(job, ''), 'service');
  assert.equal(matchJob(job, '   '), 'service');
  assert.equal(jobOnBoard(matchJob(job, ''), 80, 30), false);
});

test('town and service match in the viewer\'s language as well as Hebrew', () => {
  const job = { addrCity: 'חיפה', serviceTypes: ['ניקיון משרדים'] };
  const lookups = {
    cityName: (c) => ({ 'חיפה': 'Haifa' })[c] || '',
    serviceName: (k) => ({ 'ניקיון משרדים': 'Office cleaning' })[k] || '',
  };
  assert.equal(matchJob(job, 'haifa', lookups), 'place');
  assert.equal(matchJob(job, 'office', lookups), 'service');
  // An urgent request of two services carries them as one line.
  const two = { addrCity: 'חיפה', serviceType: 'ניקיון רגיל + ניקיון משרדים' };
  assert.equal(matchJob(two, 'office', lookups), 'service');
  assert.equal(matchJob(two, 'משרדים'), 'service');
  // And its card on the board names them one by one, each in the screen's language.
  const keys = new Function('j', `return ${/const svcKeys: string\[\] = (j\.serviceTypes[^;]+);/.exec(readFileSync(new URL('../app/home.tsx', import.meta.url), 'utf8'))[1]}`);
  assert.deepEqual([keys(two), keys(job), keys({ ...two, serviceTypes: [] }), keys({})], [['ניקיון רגיל', 'ניקיון משרדים'], ['ניקיון משרדים'], ['ניקיון רגיל', 'ניקיון משרדים'], []]);
  assert.equal(matchJob(job, 'משרדים', lookups), 'service');
  assert.equal(matchJob(job, 'ירושלים', lookups), 'none');
});


// ── Second review round: what five reviewers found in the first fixes ────────

test('an urgent cleaning cannot start before 07:00 either', () => {
  // Capping the evening left the night open: at 00:10 the form pre-filled
  // 01:00, sent it, and woke every cleaner who never set her hours.
  assert.equal(URGENT_FIRST_START_HOUR, 7);
  assert.equal(urgentStartAllowed(1), false);
  assert.equal(urgentStartAllowed(6.5), false);
  assert.equal(urgentStartAllowed(7), true);
  const at = (h, m) => new Date(2026, 8, 27, h, m);
  assert.equal(urgentFirstSlot(at(0, 10)), 7);          // never before 07:00
  assert.equal(urgentFirstSlot(at(3, 0), 30), 7);
  assert.equal(urgentFirstSlot(at(9, 10)), 9.5);
  assert.equal(urgentFirstSlot(at(21, 10), 30), 22);
  assert.equal(urgentTodayClosed(at(0, 10)), false);    // the morning is still open
  assert.equal(hourOfTime('9:30'), 9.5);
  assert.ok(Number.isNaN(hourOfTime('22:00:00')));
  // The oldest availability shape, a bare `true`, is 09:00–18:00.
  assert.equal(worksAt({ sun: true }, 0, 18, 2), false);
  assert.equal(worksAt({ sun: true }, 0, 8.5, 2), false);
  assert.equal(worksAt({ sun: true }, 0, 17, 2), true);   // starts inside 09:00–18:00
  assert.equal(worksAt({ sun: true }, 0, 10, 2), true);
});

test('a town is recognised however it is typed', () => {
  // The app took only an exact Hebrew key, so these all found nobody.
  const T = { 'תל אביב': { lat: 32.08, lng: 34.78 }, 'חדרה': { lat: 32.43, lng: 34.92 },
              'קרית שמונה': { lat: 33.2, lng: 35.57 }, 'חדרה מערב': { lat: 32.4, lng: 34.9 } };
  const en = (c) => ({ 'חדרה': 'Hadera', 'תל אביב': 'Tel Aviv' })[c] || '';
  assert.equal(resolvePlace('תל-אביב', T)?.city, 'תל אביב');
  assert.equal(resolvePlace('קריית שמונה', T)?.city, 'קרית שמונה');
  assert.equal(resolvePlace('Hadera', T, en)?.city, 'חדרה');
  assert.equal(resolvePlace('hadera', T, en)?.city, 'חדרה');
  assert.equal(resolvePlace('חדר', T)?.city, 'חדרה');                 // shortest partial wins
  assert.equal(resolvePlace('חדר', T, undefined, false), null);       // …unless partials are off
  assert.equal(resolvePlace('ח', T), null);                           // one letter is not a town
  assert.equal(resolvePlace('', T), null);
  assert.equal(normText('  תל-אביב  '), 'תל אביב');
});

test("a cleaner's own reach decides a town search", () => {
  // S4/S10 in the mutation run: every existing case sat inside the 30 km default.
  const dist = (a, b) => Math.hypot(a.lat - b.lat, a.lng - b.lng) * 111;
  const HERE = { lat: 32, lng: 35 };
  const near = { lat: 32.135, lng: 35 };                              // ~15 km
  const far = { lat: 32.72, lng: 35 };                                // ~80 km
  assert.equal(servesPlace({ ...near, maxDistance: 5 }, HERE, dist), false);
  assert.equal(servesPlace({ ...far, maxDistance: 100 }, HERE, dist), true);
  // Exactly at her limit still counts.
  assert.equal(servesPlace({ lat: 32.09, lng: 35, maxDistance: 10 }, HERE, (a, b) => 10), true);
});

test('text matching folds hyphens, קרית and case', () => {
  assert.equal(textMatches({ city: 'תל אביב' }, 'תל-אביב'), true);
  assert.equal(textMatches({ city: 'קרית אונו' }, 'קריית אונו'), true);
  assert.equal(textMatches({ city: 'Haifa' }, 'HAIFA'), true);
});

test('searchCleaners keeps the right cleaners and says which named the text', () => {
  const dist = (a, b) => Math.hypot(a.lat - b.lat, a.lng - b.lng) * 111;
  const PLACE = { lat: 32, lng: 35 };
  const cs = [
    { id: 'lives', name: 'דנה', city: 'חדרה', lat: 32, lng: 35 },
    { id: 'travels', name: 'רון', city: 'חריש', lat: 32.09, lng: 35 },   // ~10 km
    { id: 'far', name: 'גל', city: 'אילת', lat: 29.5, lng: 35 },
    { id: 'unplaced', name: 'ליאור', city: 'עיר לא ידועה' },
  ];
  const kept = searchCleaners(cs, 'חדרה', PLACE, (c) => c, dist);
  assert.deepEqual(kept.map((k) => k.item.id), ['lives', 'travels', 'unplaced']);
  assert.deepEqual(kept.filter((k) => k.textHit).map((k) => k.item.id), ['lives']);
  assert.equal(searchCleaners(cs, '', PLACE, (c) => c, dist).length, 4);
  assert.deepEqual(searchCleaners(cs, 'רון', null, (c) => c, dist).map((k) => k.item.id), ['travels']);
});

test('one or two letters do not reach past the radius on the board', () => {
  // "ר" matched 143 of 208 towns and flooded a cleaner's board on the first keystroke.
  const job = { clientName: 'רותם', addrCity: 'רמת גן' };
  assert.equal(matchJob(job, 'ר'), 'service');                 // narrows, inside the radius
  assert.equal(matchJob(job, 'רו'), 'client');                 // a name, two letters in
  assert.equal(matchJob(job, 'גן'), 'place');                  // start of a word in the town
  assert.equal(matchJob(job, 'ותם'), 'service');               // mid-word: still inside the radius
  assert.equal(matchJob({ addrCity: 'Haifa' }, 'HAIFA'), 'place');
  assert.equal(matchJob({ addrCity: 'תל אביב' }, 'תל-אביב'), 'place');
  assert.equal(jobOnBoard('service', 30, 30), true);           // exactly at the radius
  assert.equal(jobOnBoard('service', 30.01, 30), false);
});

test('a job keeps its own town over the derived one', () => {
  assert.equal(jobCityOf({ addrCity: 'חיפה' }, 'תל אביב'), 'חיפה');
  assert.equal(jobCityOf({ city: 'עכו' }, 'חיפה'), 'עכו');          // the older `city` field counts
  const T = { 'תל אביב': { lat: 32.0853, lng: 34.7818 } };
  assert.equal(nearestCity({ lat: 32.0853, lng: 34.8768 }, T), null); // ~8.9 km: over the 5 km limit
  assert.equal(nearestCity({ lat: 32.0853, lng: 34.8118 }, T), 'תל אביב'); // ~2.8 km
});

test('filterBoard searches first and applies the radius after', () => {
  const jobs = [
    { _id: 'near', clientName: 'אורן', addrCity: 'רמת גן', _distKm: 5 },
    { _id: 'far', clientName: 'שגיא', addrCity: 'חיפה', _distKm: 80 },
    { _id: 'legacy', clientName: 'נועה', _city: 'תל אביב', _distKm: 2 },
    { _id: 'bot', clientName: 'בוט', addrCity: 'אילת', _distKm: 300, _bot: true },
  ];
  const ids = (q) => filterBoard(jobs, q, 30).map((j) => j._id);
  assert.deepEqual(ids(''), ['near', 'legacy', 'bot']);        // browsing: radius, demo exempt
  assert.deepEqual(ids('חיפה'), ['far']);                      // a town reaches past it
  assert.deepEqual(ids('שגיא'), ['far']);                      // so does a client
  assert.deepEqual(ids('תל אביב'), ['legacy']);                // found by its derived town
  assert.deepEqual(ids('זזזז'), []);
  // Why there is nothing on it, from the same list; a demo card is not work.
  assert.deepEqual(emptyBoardReason(jobs, ' זזזז '), { why: 'search', far: 3 });
  assert.deepEqual(emptyBoardReason([jobs[1], jobs[3]], ' '), { why: 'far', far: 1 });
  assert.deepEqual(emptyBoardReason([jobs[3]], ''), { why: 'none', far: 0 });
  assert.deepEqual(boardForHer(jobs, 30, (j) => j._id === 'legacy').map((j) => j._id), ['near', 'bot']);
});

// Her bookings page listed every open urgent request in the country (24.12.2026).
test('the urgent requests on her bookings page: those the board would offer her', () => {
  const at = { dateStr: '2026-12-30', startTime: '10:00', hours: 3 };
  const reqs = [
    { id: 'near', ...at, startTime: '16:00', lat: 32.08, lng: 34.8 },
    { id: 'far', ...at, startTime: '16:00', lat: 32.79, lng: 34.99 },
    { id: 'clash', ...at, lat: 32.08, lng: 34.8 },
    { id: 'diary', ...at, startTime: '20:00', lat: 32.08, lng: 34.8 },
    { id: 'nowhere', ...at, startTime: '16:00' },
  ];
  const her = { lat: 32.08, lng: 34.78, busySlots: [{ p: 1, date: '2026-12-30', s: 1260, e: 1320 }, { date: '2026-12-30', s: 960, e: 1080 }] };
  const mine = [
    { id: 'b1', status: 'confirmed', bookingDate: '2026-12-30', startTime: '08:00', hours: 3 },
    // A request that waits for her answer does not hide work from her.
    { id: 'b2', status: 'pending', origin: 'direct', bookingDate: '2026-12-30', startTime: '16:00', hours: 3 },
  ];
  const shown = (h, m = mine) => urgentForHer(reqs, h, m).map((r) => r.id);
  assert.deepEqual(shown(her), ['near', 'nowhere']);
  assert.equal(Math.round(urgentForHer(reqs, her, mine)[0]._distKm), 2);
  assert.equal(urgentForHer(reqs, her, mine)[1]._distKm, null);
  assert.deepEqual(shown({ ...her, maxDistance: 120 }), ['near', 'far', 'nowhere']);
  assert.deepEqual(shown({ ...her, maxDistance: '1' }), ['nowhere']);
  assert.deepEqual(shown(her, []), ['near', 'clash', 'nowhere']);
  // Not known yet: nothing, and no range is guessed. Not readable: all, as before.
  assert.deepEqual([shown(undefined), urgentForHer(reqs, her, undefined)], [[], []]);
  assert.deepEqual(shown(null), reqs.map((r) => r.id));
});

// ── The clock in a direct booking ────────────────────────────────────────────
// It offered 07:00–20:00 and 09:00 to everyone, whatever hours the cleaner
// keeps: a cleaner who starts at 10 was offered 09:00 first, and one who stops
// at 14 was offered starts until 20:00 — each refused only once "book" was hit.

test('the clock starts at her first free hour and ends at her last', () => {
  const week = { sun: { active: true, start: 10, end: 16 }, mon: { active: true, start: 8, end: 14 } };
  const opts = { earliest: 0, fallback: { min: 7, max: 20 } };
  // Sunday 10–16, a 2-hour job: 10:00 first, 14:00 the last start that ends by 16.
  assert.deepEqual(bookableStarts(week, 0, 2, true, opts), { min: 10, max: 14, first: 10, allBusy: false, fromProfile: true });
  // A longer job ends earlier on the clock.
  assert.equal(bookableStarts(week, 0, 4, true, opts).max, 12);
  // Her day off, or a job longer than her day: nothing to offer.
  assert.equal(bookableStarts(week, 5, 2, true, opts), null);
  assert.equal(bookableStarts(week, 1, 7, true, opts), null);
  // Today, later than her start: from the next slot, rounded to the half hour.
  assert.deepEqual(bookableStarts(week, 0, 2, true, { ...opts, earliest: 11.2 }), { min: 11.5, max: 14, first: 11.5, allBusy: false, fromProfile: true });
  // No hours ever set: the old general range, still honouring today's next slot.
  assert.deepEqual(bookableStarts({}, 3, 2, false, { ...opts, earliest: 9 }), { min: 9, max: 20, first: 9, allBusy: false, fromProfile: false });
  // Every day switched off on purpose is not "unset".
  assert.equal(bookableStarts({}, 3, 2, true, opts), null);
});

test('the clock skips hours she is already booked', () => {
  const week = { sun: { active: true, start: 9, end: 18 } };
  const opts = { earliest: 0, fallback: { min: 7, max: 20 } };
  // Busy 09:00–11:00: a 2-hour job is first free at 11:00.
  assert.equal(bookableStarts(week, 0, 2, true, { ...opts, busy: [{ s: 540, e: 660 }] }).first, 11);
  // Busy 10:00–12:00: 09:00 would run into it, so 12:00.
  assert.equal(bookableStarts(week, 0, 2, true, { ...opts, busy: [{ s: 600, e: 720 }] }).first, 12);
  // A gap exactly as long as the job is used.
  assert.equal(bookableStarts(week, 0, 2, true, { ...opts, busy: [{ s: 540, e: 600 }, { s: 720, e: 1080 }] }).first, 10);
  // Nothing free: the range stays, and it says so.
  const full = bookableStarts(week, 0, 2, true, { ...opts, busy: [{ s: 540, e: 1080 }] });
  assert.equal(full.allBusy, true);
  assert.equal(full.first, 9);
});

test('a day with no room for the length asked is not a full day', () => {
  // Ofek, 20.12.2026: one job at 13:30 and hours blocked at 10:00 — the form
  // said "all her hours are taken" for a two-hour cleaning, with 8:30 on the clock.
  const week = { sun: { active: true, start: 8.5, end: 17 } };
  const opts = { earliest: 0, fallback: { min: 7, max: 20, first: 9 }, cap: 20 };
  const busy = [{ s: 600, e: 720 }, { s: 810, e: 930 }];
  assert.equal(bookableStarts(week, 0, 2, true, { ...opts, busy }).allBusy, true);
  assert.deepEqual(freeStretches(week, 0, true, { ...opts, busy }), [{ s: 510, e: 600 }, { s: 720, e: 810 }, { s: 930, e: 1020 }]);
  // Only the job at 13:30: there is room, and the clock opens on it.
  assert.equal(bookableStarts(week, 0, 2, true, { ...opts, busy: [{ s: 810, e: 930 }] }).allBusy, false);
  // Half an hour is no cleaning: that day is full.
  assert.deepEqual(freeStretches(week, 0, true, { ...opts, busy: [{ s: 540, e: 1020 }] }), []);
  // Today only from now on; a day off has nothing.
  assert.deepEqual(freeStretches(week, 0, true, { ...opts, busy, earliest: 12.5 }), [{ s: 750, e: 810 }, { s: 930, e: 1020 }]);
  assert.deepEqual(freeStretches(week, 5, true, { ...opts, busy }), []);
  // To the end of her day, and not an hour after the latest start; or to what comes before it (1.1.2027).
  const late = { sun: { active: true, start: 7, end: 22 } };
  assert.deepEqual(freeStretches(late, 0, true, { ...opts, busy: [{ s: 420, e: 1140 }] }), [{ s: 1140, e: 1320 }]);
  assert.deepEqual(freeStretches(late, 0, true, { ...opts, busy: [{ s: 420, e: 1140 }, { s: 1290, e: 1320 }] }), [{ s: 1140, e: 1290 }]);
  assert.deepEqual(freeStretches(late, 0, true, { ...opts, busy: [{ s: 420, e: 1080 }, { s: 1200, e: 1320 }] }), [{ s: 1080, e: 1200 }]);
  // Hours never set: the general range.
  assert.deepEqual(freeStretches(undefined, 3, false, { ...opts, busy: [{ s: 480, e: 1200 }] }), [{ s: 420, e: 480 }, { s: 1200, e: 1260 }]);
  // Said in every language.
  const dict = readFileSync(new URL('../lib/translations.ts', import.meta.url), 'utf8');
  for (const key of ['cleanerNoStretchMsg', 'cleanerFreeOnDay']) {
    const entry = new RegExp(`\\n  ${key}: \\{[\\s\\S]*?\\},\\n`).exec(dict)?.[0] ?? '';
    for (const lang of ['he', 'en', 'ru', 'ar', 'fr', 'hi', 'uk']) assert.match(entry, new RegExp(`\\b${lang}: '`), `${key} ${lang}`);
  }
});

test('busy slots land on the right day, in both stored shapes', () => {
  assert.deepEqual(busyWindowsOn([{ date: '2026-10-04', s: 600, e: 720 }], '2026-10-04'), [{ s: 600, e: 720 }]);
  // The next day is kept, shifted by a day: a late job that runs past midnight
  // can still collide with it.
  assert.deepEqual(busyWindowsOn([{ date: '2026-10-05', s: 600, e: 720 }], '2026-10-04'), [{ s: 2040, e: 2160 }]);
  assert.deepEqual(busyWindowsOn([{ date: '2026-10-07', s: 600, e: 720 }], '2026-10-04'), []);
  // 23:00–01:00 the night before covers the first hour of this day.
  assert.deepEqual(busyWindowsOn([{ date: '2026-10-03', s: 1380, e: 1500 }], '2026-10-04'), [{ s: -60, e: 60 }]);
  // The older ISO shape, on the reader's clock.
  const from = new Date(2026, 9, 4, 13, 0).toISOString();
  const until = new Date(2026, 9, 4, 15, 30).toISOString();
  assert.deepEqual(busyWindowsOn([{ from, until }], '2026-10-04'), [{ s: 780, e: 930 }]);
  assert.deepEqual(busyWindowsOn([null, 'x', { from: 'bad', until: 'bad' }], '2026-10-04'), []);
  assert.deepEqual(busyWindowsOn(undefined, '2026-10-04'), []);
});

test('an old-shape busy slot keeps its hour on the day the clocks change', () => {
  // Israel leaves summer time on 2026-10-25. Built from local fields, so the
  // expectation holds in any timezone the tests run in.
  const from = new Date(2026, 9, 25, 10, 0).toISOString();
  const until = new Date(2026, 9, 25, 12, 0).toISOString();
  assert.deepEqual(busyWindowsOn([{ from, until }], '2026-10-25'), [{ s: 600, e: 720 }]);
  const spring = new Date(2026, 2, 27, 10, 0).toISOString();
  const springEnd = new Date(2026, 2, 27, 12, 0).toISOString();
  assert.deepEqual(busyWindowsOn([{ from: spring, until: springEnd }], '2026-03-27'), [{ s: 600, e: 720 }]);
});

// ── Town names in every language ─────────────────────────────────────────────
// The dictionaries named barely 80 of about 200 towns: in English, Afula showed
// as עפולה and "Afula" found nothing. lib/cityNames names every town.

test('every town has a name in every language', () => {
  const langs = ['en', 'ru', 'ar', 'fr', 'hi', 'uk'];
  const gaps = Object.entries(CITY_NAMES).filter(([, n]) => langs.some((l) => !n[l])).map(([c]) => c);
  assert.deepEqual(gaps, []);
  assert.ok(Object.keys(CITY_NAMES).length >= 200);
  assert.equal(cityNamesFor('en')['עפולה'], 'Afula');
  assert.equal(cityNamesFor('ru')['חיפה'], 'Хайфа');
});

test('a town is found by its name in any language, on any screen', () => {
  const table = { 'עפולה': { lat: 32.6, lng: 35.29 }, 'חיפה': { lat: 32.8, lng: 34.99 }, 'עראבה': { lat: 32.85, lng: 35.34 } };
  const heScreen = (c) => c;   // a Hebrew screen names towns in Hebrew
  assert.equal(resolvePlace('Afula', table, heScreen)?.city, 'עפולה');
  assert.equal(resolvePlace('Хайфа', table, heScreen)?.city, 'חיפה');
  assert.equal(resolvePlace('عرابة', table, heScreen)?.city, 'עראבה');
  assert.equal(resolvePlace('afu', table, heScreen)?.city, 'עפולה');        // started, any case
  assert.equal(resolvePlace('Хай', table, heScreen, false), null);            // partial only when allowed
  assert.equal(resolvePlace('עפולה', table, heScreen)?.city, 'עפולה');       // Hebrew as before
});

test('the job board finds a job by its town in another language', () => {
  const job = { clientName: 'דנה', addrCity: 'חיפה', serviceType: 'ניקיון רגיל' };
  assert.equal(matchJob(job, 'Haifa'), 'place');
  assert.equal(matchJob(job, 'Хайф'), 'place');
  assert.equal(matchJob(job, 'Tel Aviv'), 'none');
});

test('every town in the town table has its row of names', () => {
  // Read off the source: jobUtils is not in the test build. The table's keys
  // keep their quotes (ת"א, ג'לג'וליה); a row keyed without them names nothing.
  const src = readFileSync(new URL('../lib/jobUtils.ts', import.meta.url), 'utf8');
  const body = src.slice(src.indexOf('export const CITY_COORDS'), src.indexOf('};', src.indexOf('export const CITY_COORDS')));
  // Several towns share a line: every `'name': {` is one.
  const keys = [...body.matchAll(/(['"])((?:\\.|(?!\1).)+)\1\s*:\s*\{/g)].map((m) => m[2].replace(/\\(.)/g, '$1'));
  assert.ok(keys.length >= 200, `parsed ${keys.length} towns`);
  const missing = keys.filter((k) => !CITY_NAMES[k] || Object.keys(CITY_NAMES[k]).length < 6);
  assert.deepEqual(missing, []);
  assert.equal(CITY_NAMES['ת"א'].en, 'Tel Aviv');
  assert.equal(CITY_NAMES["ג'לג'וליה"].en, 'Jaljulia');
  assert.equal(CITY_NAMES['מודיעין'].en, "Modi'in");
});

test('another language does not hijack a name, and needs three letters to start a town', () => {
  const table = { 'עומר': { lat: 31.26, lng: 34.84 }, 'חיפה': { lat: 32.8, lng: 34.99 } };
  const heScreen = (c) => c;
  // "Omer" is a town in English — but not when it is the name a cleaner goes by.
  assert.equal(resolvePlace('Omer', table, heScreen, true, true)?.city, 'עומר');
  assert.equal(resolvePlace('Omer', table, heScreen, false, false), null);
  // Two letters of another language start nothing; three do.
  assert.equal(resolvePlace('ha', table, heScreen), null);
  assert.equal(resolvePlace('hai', table, heScreen)?.city, 'חיפה');
  const job = { clientName: 'דנה', addrCity: 'חיפה', serviceType: 'ניקיון רגיל' };
  assert.notEqual(matchJob(job, 'ha'), 'place');
  assert.equal(matchJob(job, 'hai'), 'place');
});

test('spellings that differ only in marks find the same town', () => {
  const table = { 'באר שבע': { lat: 31.25, lng: 34.79 }, 'אום אל-פחם': { lat: 32.52, lng: 35.15 }, 'ת"א': { lat: 32.08, lng: 34.78 } };
  const heScreen = (c) => c;
  assert.equal(resolvePlace("Be'er Sheva", table, heScreen)?.city, 'באר שבע');
  assert.equal(resolvePlace('Beer Sheva', table, heScreen)?.city, 'באר שבע');
  // The abbreviation in any of its quote marks — and not its bare letters,
  // which also sit inside "קריית אתא" and start "תאיר".
  assert.equal(resolvePlace('ת"א', table, heScreen)?.city, 'ת"א');
  assert.equal(resolvePlace('ת״א', table, heScreen)?.city, 'ת"א');
  assert.equal(resolvePlace('ת”א', table, heScreen)?.city, 'ת"א');
  assert.equal(resolvePlace('תא', table, heScreen), null);
  assert.equal(resolvePlace("ת''א", table, heScreen)?.city, 'ת"א');      // two apostrophes for the mark
  // A longer abbreviation without its mark is still itself; two letters are not.
  assert.equal(resolvePlace('ראשלצ', { 'ראשל"צ': { lat: 31.97, lng: 34.79 } }, heScreen)?.city, 'ראשל"צ');
  assert.equal(resolvePlace('כס', { 'כ"ס': { lat: 32.17, lng: 34.9 } }, heScreen), null);
  assert.equal(textMatches({ city: 'קריית אתא' }, 'ת"א'), false);
  assert.equal(textMatches({ city: 'ת״א' }, 'ת"א'), true);
  assert.equal(normText('"הרצל"'), 'הרצל');                              // quoting a word is not an abbreviation
  assert.equal(normText('أم الفحم'), normText('ام الفحم'));
  assert.equal(normText('Césarée'), 'cesaree');
  assert.equal(normText("Кірʼят"), normText("Кір'ят"));
});

test('a provider with no working hours is offered from 07:00 and suggested 09:00', () => {
  // The clock used to open at 09:00 for everyone. Reading it from her working
  // hours moved it to the start of the general range — 07:00 — for every
  // provider who never set hours, which is most of them.
  const opts = { earliest: 0, fallback: { min: 7, max: 20, first: 9 } };
  assert.deepEqual(bookableStarts(undefined, 3, 2, false, opts), { min: 7, max: 20, first: 9, allBusy: false, fromProfile: false });
  // Today, later than nine: the next slot.
  assert.equal(bookableStarts(undefined, 3, 2, false, { ...opts, earliest: 13.5 }).first, 13.5);
  // Nine onwards taken: the free hours before it, rather than "fully booked".
  assert.equal(bookableStarts(undefined, 3, 2, false, { ...opts, busy: [{ s: 540, e: 1320 }] }).first, 7);
  // Her own hours are not touched by the general opening hour.
  const week = { sun: { active: true, start: 7, end: 15 } };
  assert.equal(bookableStarts(week, 0, 2, true, opts).first, 7);
});

test('only a job its client edited is hidden as "replaced"', () => {
  assert.equal(replacedByEdit({ replacedBy: 'new1', status: 'cancelled', cleanerId: '' }), true);
  // A provider can write the field on a job she holds; that must not make a
  // live booking, or one she cancelled, vanish from the client's list.
  assert.equal(replacedByEdit({ replacedBy: 'x', status: 'confirmed', cleanerId: 'c1' }), false);
  assert.equal(replacedByEdit({ replacedBy: 'x', status: 'pending', cleanerId: '' }), false);
  assert.equal(replacedByEdit({ replacedBy: 'x', status: 'cancelled', cleanerId: 'c1' }), false);
  assert.equal(replacedByEdit({ status: 'cancelled', cleanerId: '' }), false);
  assert.equal(replacedByEdit(null), false);
});

test('an edited urgent request does not ring the cleaners it already rang', () => {
  // The first send: everyone who would be rung is rung.
  const first = urgentPushPlan(['a', 'b', 'c'], null);
  assert.deepEqual(first, { push: ['a', 'b', 'c'], alerted: ['a', 'b', 'c'] });
  // ✏️ — the corrected request reaches a, b and a newcomer d. Only d is rung.
  const edit = urgentEditContext('req1', { pushedCleaners: first.alerted, notifiedCleaners: ['a', 'b', 'c', 'z'] });
  assert.deepEqual(edit, { alerted: ['a', 'b', 'c'], chain: ['req1'] });
  const second = urgentPushPlan(['a', 'b', 'd'], edit);
  assert.deepEqual(second.push, ['d']);
  assert.deepEqual(second.alerted, ['a', 'b', 'c', 'd']);
  // Edited again: the chain grows, and still nobody is rung twice.
  const edit2 = urgentEditContext('req2', { pushedCleaners: second.alerted, editChain: ['req1'] });
  assert.deepEqual(edit2.chain, ['req1', 'req2']);
  assert.deepEqual(urgentPushPlan(['a', 'c', 'd'], edit2).push, []);
  // The write that records who was rung never landed: who was alerted before still counts.
  assert.deepEqual(urgentEditContext('req2', { notifiedCleaners: [], alertedBefore: ['a', 'b'], editChain: ['req1'] }).alerted, ['a', 'b']);
  // A request sent by a build that did not record who was rung: everyone it reached stands in.
  assert.deepEqual(urgentEditContext('old', { notifiedCleaners: ['a', 'b'] }).alerted, ['a', 'b']);
  assert.deepEqual(urgentEditContext('old', null), { alerted: [], chain: ['old'] });
  // One call carries a limited number, and a duplicate in the list is one cleaner.
  assert.deepEqual(urgentPushPlan(['a', 'a', 'b', 'c'], null, 2), { push: ['a', 'b'], alerted: ['a', 'b'] });
});

test('only an ✏️ holds a push back; a push that failed alerted nobody', () => {
  const edit = urgentEditContext('req1', { pushedCleaners: ['a'] });
  // No ✏️, no holding back: a new request rings everyone, whoever was rung before.
  assert.deepEqual(urgentPushPlan(['a', 'b'], null).push, ['a', 'b']);
  // Recorded as alerted only when the server rang somebody.
  const plan = urgentPushPlan(['a', 'b'], edit);
  assert.deepEqual(urgentAlertedAfter(plan, edit, 1), ['a', 'b']);
  assert.deepEqual(urgentAlertedAfter(plan, edit, 0), ['a']);
  assert.deepEqual(urgentAlertedAfter(urgentPushPlan(['x'], null), null, 0), []);
  // When the server says who it rang, only they count — one it left out as off
  // duty is still to be alerted when the request is corrected later.
  const plan3 = urgentPushPlan(['b', 'c', 'd'], edit);
  assert.deepEqual(urgentAlertedAfter(plan3, edit, 1, ['c']), ['a', 'c']);
  assert.deepEqual(urgentAlertedAfter(plan3, edit, 0, ['c']), ['a']);              // nothing sent: as before
  assert.deepEqual(urgentAlertedAfter(plan3, null, 2, ['b', 'd', 'stranger']), ['b', 'd']);
});

test('a second cleaning on hours already asked for is a clash, not only the same starting minute', () => {
  // The bug: an urgent request for 12:00–14:00 stopped another at 12:00 and
  // nothing else — 12:30, 13:00 and 11:00 all went through.
  assert.equal(sameDayOverlap('12:00', 2, '12:00', 2), true);
  assert.equal(sameDayOverlap('12:30', 2, '12:00', 2), true);
  assert.equal(sameDayOverlap('13:30', 1, '12:00', 2), true);
  assert.equal(sameDayOverlap('11:00', 2, '12:00', 2), true);      // runs into it
  assert.equal(sameDayOverlap('10:00', 6, '12:00', 1), true);      // swallows it
  // Back to back is fine, either way round.
  assert.equal(sameDayOverlap('14:00', 2, '12:00', 2), false);
  assert.equal(sameDayOverlap('10:00', 2, '12:00', 2), false);
  // A stored job that does not say how long it runs counts as two hours.
  assert.equal(sameDayOverlap('13:00', 2, '12:00', undefined), true);
  assert.equal(sameDayOverlap('14:00', 2, '12:00', undefined), false);
  // A time that cannot be read: the old rule, the same text.
  assert.equal(sameDayOverlap('noon', 2, 'noon', 2), true);
  assert.equal(sameDayOverlap('12:00', 2, '', 2), false);
  assert.equal(sameDayOverlap('', 2, '', 2), false);
});

test('night, for the row of the card: 20:00 to 08:00; and what is said when nobody is rung because of the hour', () => {
  assert.equal(URGENT_PUSH_FIRST_HOUR, 8);
  assert.equal(URGENT_PUSH_LAST_HOUR, 20);
  const at = (h, m = 0) => new Date(2026, 10, 5, h, m);   // local time, as on the phone
  assert.equal(urgentPushQuiet(at(7, 59)), true);
  assert.equal(urgentPushQuiet(at(8, 0)), false);
  assert.equal(urgentPushQuiet(at(12, 0)), false);
  assert.equal(urgentPushQuiet(at(19, 59)), false);
  assert.equal(urgentPushQuiet(at(20, 0)), true);    // 20:00 itself is quiet
  assert.equal(urgentPushQuiet(at(23, 30)), true);
  assert.equal(urgentPushQuiet(at(0, 0)), true);
  assert.equal(urgentPushQuiet(at(3, 15)), true);
  // What the client is told: on the boards, no phone rung — not "failed".
  assert.equal(urgentAlertOutcome(3, null, 0, 0, true), 'quiet-hours');
  assert.equal(urgentAlertOutcome(3, 0, 0, 0, true), 'quiet-hours');   // the server said so
  assert.equal(urgentAlertOutcome(0, null, 0, 0, true), 'quiet-hours');
  // A corrected request at night: those alerted by day see the change.
  assert.equal(urgentAlertOutcome(1, null, 2, 0, true), 'edited');
  // By day nothing changes.
  assert.equal(urgentAlertOutcome(3, 2, 0, 0, false), 'sent');
  assert.equal(urgentAlertOutcome(3, 0, 0), 'failed');
});

test('an urgent request waits on the board until the hour asked for, by day and at night', () => {
  const at = (d, h, m = 0) => new Date(2026, 10, d, h, m);   // local time, as on the phone
  const ms = (iso) => Date.parse(iso);
  // By day: 10:00 for 18:00 — on the boards until 18:00, not gone at noon.
  assert.equal(ms(urgentExpiresAt(at(5, 10), '2026-11-05', '18:00')), at(5, 18).getTime());
  // By day for tomorrow.
  assert.equal(ms(urgentExpiresAt(at(5, 12), '2026-11-06', '09:00')), at(6, 9).getTime());
  // At night: 22:00 for 09:00 tomorrow — until 09:00, not gone at midnight.
  assert.equal(ms(urgentExpiresAt(at(5, 22), '2026-11-06', '09:00')), at(6, 9).getTime());
  // Soon: 10:00 for 10:30 — until 10:30.
  assert.equal(ms(urgentExpiresAt(at(5, 10), '2026-11-05', '10:30')), at(5, 10, 30).getTime());
  // An hour that cannot be read, or one already past: the old two hours.
  assert.equal(ms(urgentExpiresAt(at(5, 23), '', '')), at(5, 23).getTime() + URGENT_TTL_MS);
  assert.equal(ms(urgentExpiresAt(at(5, 12), '2026-11-05', '09:00')), at(5, 12).getTime() + URGENT_TTL_MS);
  // Live until its hour, gone at it.
  const r = { expiresAt: urgentExpiresAt(at(5, 22), '2026-11-06', '09:00'), dateStr: '2026-11-06', startTime: '09:00' };
  assert.equal(isUrgentRequestLive(r, at(6, 7, 30)), true);
  assert.equal(isUrgentRequestLive(r, at(6, 9)), false);
});

test('the client is told what became of the alert', () => {
  assert.equal(urgentAlertOutcome(3, null, 0), null);          // asked, no answer yet
  assert.equal(urgentAlertOutcome(3, 2, 0), 'sent');
  assert.equal(urgentAlertOutcome(3, 0, 0), 'failed');         // should have rung, and did not
  assert.equal(urgentAlertOutcome(0, null, 0), 'off-hours');   // on their boards, nobody works then
  assert.equal(urgentAlertOutcome(0, null, 2), 'edited');      // corrected, nobody new to ring
  assert.equal(urgentAlertOutcome(1, 1, 2), 'sent');           // corrected, and a newcomer was rung
  // Corrected, but nobody was rung the first time either: not "those alerted see the change".
  assert.equal(urgentAlertOutcome(0, null, 0), 'off-hours');
  // None of those asked has a phone registered for alerts — not the same as a failed send.
  assert.equal(urgentAlertOutcome(2, 0, 0, 2), 'no-device');
  assert.equal(urgentAlertOutcome(2, 0, 0, 1), 'failed');
  assert.equal(urgentAlertOutcome(2, 1, 0, 1), 'sent');
  // Corrected, the one newcomer could not be rung: those alerted before still see the change.
  assert.equal(urgentAlertOutcome(1, 0, 3, 1), 'edited');
  assert.equal(urgentAlertOutcome(1, 0, 3, 0), 'edited');
});

test('a job that is over, or that nobody took before its time came, does not hold its hours', () => {
  const now = new Date(2026, 9, 6, 10, 20);                    // 6 Oct 2026, 10:20
  const at = (startTime, status) => ({ bookingDate: '2026-10-06', startTime, hours: 3, status });
  // Posted for 10:00, nobody took it: at 10:20 it must not stop an urgent request for 11:00.
  assert.equal(bookingHoldsHours(at('10:00', 'pending'), now), false);
  // Still ahead: it holds.
  assert.equal(bookingHoldsHours(at('12:00', 'pending'), now), true);
  // Under way or agreed: it holds, started or not.
  assert.equal(bookingHoldsHours(at('10:00', 'confirmed'), now), true);
  assert.equal(bookingHoldsHours(at('10:00', 'active'), now), true);
  // Over or called off: it does not.
  for (const st of ['done', 'cancelled', 'expired', 'handled']) assert.equal(bookingHoldsHours(at('12:00', st), now), false);
  // A pending booking whose time cannot be read is not assumed gone.
  assert.equal(bookingHoldsHours({ bookingDate: '2026-10-06', startTime: '', status: 'pending' }, now), true);
});

test('alerts are not switched off by one tap, and a provider is told while they are off', () => {
  // The bug: one tap on the profile's red button wrote pushOptOut. The
  // notification server skips such an account, so urgent jobs still popped up
  // while the app was open and no phone rang once it was closed — with nothing
  // on any screen to say why. The owner's own test accounts sat like that.
  assert.equal(pushSilence(true, true), 'opted-out');
  assert.equal(pushSilence(true, null), 'opted-out');
  assert.equal(pushSilence(false, false), 'blocked');          // refused in the phone's settings
  assert.equal(pushSilence(undefined, false), 'blocked');
  // The system has not answered yet: that is not a warning.
  assert.equal(pushSilence(undefined, null), null);
  assert.equal(pushSilence(false, true), null);
  // Only the flag itself switches alerts off, as the server reads it.
  assert.equal(pushSilence('true', true), null);
  // Allowed, but registering this phone just failed: still silent, still said.
  assert.equal(pushSilence(false, true, true), 'unregistered');
  assert.equal(pushSilence(true, true, true), 'opted-out');
  assert.equal(pushSilence(false, false, true), 'blocked');

  const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
  const profile = read('app/profile.tsx');
  const tap = profile.slice(profile.indexOf('const handleTogglePush'), profile.indexOf('const switchPushOff'));
  // The switch-off happens in one place only: behind the question's own button.
  assert.match(tap, /style: 'destructive', onPress: \(\) => \{ void switchPushOff\(\); \}/, 'switching off asks first');
  assert.equal(tap.split('switchPushOff(').length - 1, 1, 'nothing else on the tap switches off');
  assert.ok(!tap.includes('pushOptOut: true'), 'the tap itself does not write the opt-out');
  // …and nowhere else in the app writes the opt-out at all.
  const sources = execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard', 'app', 'lib'], { encoding: 'utf8' })
    .split('\n').filter((f) => /\.tsx?$/.test(f));
  const writers = sources.filter((f) => /pushOptOut:\s*true/.test(read(f).replace(/^\s*(\/\/|\*).*$/gm, '')));
  assert.deepEqual(writers, ['app/profile.tsx']);
  const home = read('app/home.tsx');
  assert.ok(home.includes('setPushOptedOut(data.pushOptOut === true);'), 'the home screen reads the switch off the profile');
  // …for a client as well as a provider: a client with alerts off was not told
  // that a booking was approved or called off, and had no banner saying why.
  assert.match(home, /\{!!myRole && pushSilence\(pushOptedOut, pushPermitted, pushUnregistered\) && \(/, 'and warns whoever is signed in while alerts are off');
  assert.ok(home.includes('(t as any).pushOffBannerSubClient ??'), 'with the client\'s own wording');
  // The switch is read off the profile for either role — before the block that
  // is the provider's alone. Inside it, a client with alerts off got no banner.
  assert.match(
    home,
    // (phase D, 11.11.2026: the private-copy check sits between them)
    /setPushOptedOut\(data\.pushOptOut === true\);\n\s+if \(data\.pushToken\) setPushUnregistered\(false\);[\s\S]{0,500}?\n\s+if \(role === 'cleaner'\) \{/,
    'read for both roles, ahead of the provider-only block',
  );
  const dictAll = readFileSync(new URL('../lib/translations.ts', import.meta.url), 'utf8');
  const clientSub = dictAll.slice(dictAll.indexOf('  pushOffBannerSubClient: {'), dictAll.indexOf('  pushBlockedMsg: {'));
  for (const lang of ['he', 'en', 'ru', 'ar', 'fr', 'hi', 'uk']) {
    assert.match(clientSub, new RegExp(`\\n    ${lang}: '`), `the client's banner text in ${lang}`);
  }
  assert.ok(!/if \(myRole !== 'cleaner'\) return;\s+let live = true;\s+const check = \(\) => \{\s+pushPermission\(\)/.test(home), 'the permission is watched for both roles');
});

test('the client is told a cancelled booking was posted again only when it was', () => {
  // The bug: the "your provider cancelled" popup always read "you can post it
  // again" — also under an urgent booking, which has no such button because its
  // request had already gone back out by itself, and under a direct booking,
  // which has nothing to post.
  const now = new Date(2026, 9, 7, 14, 39);                    // 7 Oct 2026, 14:39
  const req = (status, extra = {}) => ({ status, dateStr: '2026-10-07', startTime: '17:00', expiresAt: new Date(2026, 9, 7, 17, 0).toISOString(), ...extra });
  // Back on the boards: open, inside its window, its hour still ahead.
  assert.equal(urgentBackOut(req('open'), now), true);
  // Still held — the release has not landed yet, or someone else has it: nothing to announce.
  assert.equal(urgentBackOut(req('taken'), now), null);
  // Over, whichever way.
  assert.equal(urgentBackOut(req('cancelled'), now), false);
  assert.equal(urgentBackOut(req('expired'), now), false);
  assert.equal(urgentBackOut(null, now), false);               // deleted
  assert.equal(urgentBackOut(req('open', { expiresAt: new Date(2026, 9, 7, 14, 0).toISOString() }), now), false);
  assert.equal(urgentBackOut(req('open', { startTime: '14:00' }), now), false);   // its hour has gone

  const urgent = { origin: 'urgent', status: 'cancelled', cancelledBy: 'cleaner' };
  assert.equal(cancelledNotice(urgent, true), 'reposted');
  assert.equal(cancelledNotice(urgent, null), 'pending');      // say only that it was cancelled
  assert.equal(cancelledNotice(urgent, undefined), 'pending'); // not read yet
  assert.equal(cancelledNotice(urgent, false), 'plain');
  // A board job is offered the button; nothing about its request can change that.
  assert.equal(cancelledNotice({ origin: 'open' }, true), 'repost');
  assert.equal(cancelledNotice({ origin: 'open' }), 'repost');
  // Put back by the server (Ofek, 16.12.2026): told so, no button. Only a board job.
  assert.equal(cancelledNotice({ origin: 'open' }, undefined, true), 'reposted');
  // Pressed in the first seconds, the client's own repost waits for the
  // server's copy, so the job is not on the board twice (review, 16.12.2026).
  const cAt = Date.parse('2030-01-01T10:00:00Z');
  const gaveUp = { origin: 'open', cancelledBy: 'cleaner', cancelledFrom: 'confirmed', cancelledAt: new Date(cAt).toISOString() };
  assert.equal(serverRepostWait(gaveUp, cAt + 3000), SERVER_REPOST_GRACE_MS - 3000);
  assert.equal(serverRepostWait(gaveUp, cAt + SERVER_REPOST_GRACE_MS + 1), 0, 'long after: no wait');
  assert.equal(serverRepostWait({ ...gaveUp, cancelledFrom: 'pending' }, cAt + 1000), 0, 'given back unapproved: the board has it already');
  assert.equal(serverRepostWait({ ...gaveUp, origin: 'direct' }, cAt + 1000), 0, 'a direct booking is never put back by the server');
  assert.equal(serverRepostWait({ ...gaveUp, cancelledBy: 'client' }, cAt + 1000), 0);
  assert.equal(serverRepostWait({ ...gaveUp, cancelledAt: 'junk' }, cAt + 1000), 0);
  assert.equal(serverRepostWait({ ...gaveUp, cancelledAt: new Date(cAt + 60000).toISOString() }, cAt), SERVER_REPOST_GRACE_MS, 'a clock ahead waits no longer than the window');
  assert.equal(cancelledNotice({ origin: 'direct' }, undefined, true), 'replace');
  // A direct booking is offered the board with its own sentence, whatever is passed.
  assert.equal(cancelledNotice({ origin: 'direct' }, true), 'replace');
  assert.equal(cancelledNotice({}, undefined), 'replace');
  // The offer and the button always go together.
  for (const b of [urgent, { origin: 'open' }, { origin: 'direct' }, {}]) {
    assert.equal(['repost', 'replace'].includes(cancelledNotice(b, true)), canRepost(b));
  }

  // The popup takes its sentence from the rule, not from one fixed text — and
  // each answer has its own sentence.
  const home = readFileSync(new URL('../app/home.tsx', import.meta.url), 'utf8');
  assert.ok(home.includes('const cancelledKind = cancelledNotice(cancelledPopup, cancelledOut, !!(cancelledPopup && boardBack[cancelledPopup.id]));'));
  assert.ok(home.includes('const notice = cancelledKind;'));
  // A board job the server put back (16.12.2026): announced even so — only a
  // repost the client made by hand keeps it quiet — and "remove" replaces "repost".
  // …and counts once it is cancelled: a copy the client took down settles the
  // old booking on every device (review, 16.12.2026).
  assert.ok(home.includes(".filter(x => !(x?.autoReposted && x?.status !== 'cancelled')).map(x => x?.repostedFrom)"));
  assert.ok(home.includes("{!blocked && canRepost(cancelledPopup) && !(cancelledPopup && boardBack[cancelledPopup.id]) && ("));
  // Posted again: a box of its own, "OK" leads, "cancel posting" is the quiet
  // second choice — for a board copy still open or an urgent request out again —
  // and nothing in the window is red (Ofek, 16.12.2026).
  assert.ok(home.includes("const cancelledBack = cancelledKind === 'reposted';"));
  assert.ok(home.includes("const canCancelPosting = cancelledBack && (!!cancelledBackEntry?.open || cancelledUrgentOut);"));
  assert.ok(home.includes('{cancelledBack && (') && home.includes('{canCancelPosting && ('));
  assert.ok(home.includes("(t as any).repostedTitle ??") && home.includes("(t as any).repostedTakenSub ??"));
  const cancelledWin = home.slice(home.indexOf("<Modal visible={shownWindow === 'cancelled'}"), home.indexOf('</Modal>', home.indexOf("<Modal visible={shownWindow === 'cancelled'}")));
  assert.ok(cancelledWin.length > 0);
  for (const red of ['#DC2626', '#991B1B', '#FEF2F2', '#FECACA']) assert.ok(!cancelledWin.includes(red), red);
  assert.ok(home.includes("if (d?.status === 'taken') throw new Error('URGENT_TAKEN');"));
  // Two cancelled together: each gets its window in turn, none dropped till the
  // next launch; and an "approved" overtaken by a cancellation is not shown.
  assert.ok(home.includes('const cancelledQueueRef = useRef<any[]>([]);'));
  assert.ok(home.includes('else raiseCancelled({ ...data, id: d.id });') && home.includes('next.forEach(raiseCancelled);'));
  assert.ok(!/setCancelledPopup\(\(cur: any\) => cur \?\? \{/.test(home));
  assert.ok(home.includes("confirmedQueueRef.current = confirmedQueueRef.current.filter(x => x.id !== d.id);")
    && home.includes("setConfirmedPopup((cur: any) => (cur && cur.id === d.id ? null : cur));"));
  // Two approved together: the second waits its turn instead of being dropped;
  // and a visit the server adds to a regular cleaning raises no "approved".
  assert.ok(home.includes('const confirmedQueueRef = useRef<any[]>([]);'));
  assert.ok(!/setConfirmedPopup\(\(cur: any\) => cur \?\? \{/.test(home));
  assert.ok(home.includes('if (!data.seriesIndex && !wasAnnounced(d.id)) {'));
  assert.ok(home.includes('{cancelledSub}'));
  assert.match(home, /if \(notice === 'repost'\) return tt\.bookingCancelledPopupSub \?\?/);
  assert.match(home, /if \(notice === 'reposted'\) return tt\.bookingCancelledPopupBase \?\?/);
  assert.match(home, /if \(notice === 'plain'\) return tt\.bookingCancelledPopupPlain \?\?/);
  assert.match(home, /if \(notice === 'replace'\) return declinedByCleaner\(cancelledPopup\)/);
  assert.ok(home.includes('tt.bookingCancelledPopupReplace ??') && home.includes('tt.bookingRejectedPopupReplace ??'));
  assert.match(home, /return tt\.bookingCancelledPopupBase \?\?/);
  assert.equal(home.split('bookingCancelledPopupSub').length - 1, 1, 'the repost sentence appears once, under the rule');
  // …in every language: a missing one falls back to Hebrew without a word.
  const dict = readFileSync(new URL('../lib/translations.ts', import.meta.url), 'utf8');
  const popup = dict.slice(dict.indexOf('const CANCELLED_POPUP'), dict.indexOf('for (const L of Object.keys(CANCELLED_POPUP))'));
  for (const field of ['title', 'base', 'sub', 'reposted', 'plain', 'repost']) {
    assert.equal(popup.split(`\n    ${field}: `).length - 1, 7, `${field} in seven languages`);
  }
  for (const key of ['Base', 'Reposted', 'Plain']) {
    assert.ok(dict.includes(`.bookingCancelledPopup${key} = c.${key.toLowerCase()};`), `${key} is wired`);
  }
});

test('the past-bookings banner shows only with a booking to repeat', () => {
  // A client who had only posted a job counted as having booked. The flag on
  // the profile cannot stop being true, and is still written (markHasBooked).
  assert.equal(hasBookedACleaner(undefined, []), false, 'a new client sees nothing');
  assert.equal(hasBookedACleaner(false, [{ status: 'pending', cleanerId: '' }]), false, 'a posted job with nobody on it is not a booking');
  assert.equal(hasBookedACleaner(undefined, [{ status: 'done', cleanerId: 'c1' }]), true, 'booked before the flag existed');
  assert.equal(hasBookedACleaner(true, []), true, 'the flag stays once written');
  assert.equal(hasBookedACleaner('true', []), false, 'only the real flag counts');
  assert.equal(hasBookedACleaner(undefined, [{ status: 'pending', cleanerId: 'c1', origin: 'open' }]), false,
    'a board job a cleaner claimed and has not approved: she can still turn it down');
  assert.equal(hasBookedACleaner(undefined, [{ status: 'confirmed', cleanerId: 'c1', origin: 'open' }]), true, 'approved, it counts');
  assert.equal(hasBookedACleaner(undefined, [{ status: 'pending', cleanerId: 'c1', origin: 'direct' }]), true, 'a client who picked a cleaner has booked');

  // Since 22.12.2026 (Ofek) the banner hangs on the list the rebook window
  // opens on, not on the flag: a client whose only requests were turned down
  // or cancelled had a banner that opened on nothing. Not before the bookings
  // have arrived. See test/whenDatePick.test.mjs.
  const home = readFileSync(new URL('../app/home.tsx', import.meta.url), 'utf8');
  assert.match(home, /myRole === 'client' && hasRebookable \?/, 'the banner hangs on the list');
  assert.match(home, /bookingsState !== 'loading' && hadACleaning\(againBookings\) && rebookableBookings\(againBookings, new Set\(\)\)\.length > 0/, 'the rebook window\'s own list, once loaded');
  // A request the cleaner turned down is not `status: 'declined'` — no booking
  // has that status — but `cancelled` with cancelledFrom 'pending' (declinedByCleaner).
  const declined = { id: 'z', status: 'cancelled', cancelledBy: 'cleaner', cancelledFrom: 'pending', cleanerId: 'c1' };
  assert.equal(declinedByCleaner(declined), true, 'the fixture is what the app calls declined');
  assert.equal(rebookableBookings([
    declined,
    { id: 'x', status: 'cancelled', cleanerId: 'c1' },
    { id: 'y', status: 'pending', cleanerId: '' },
  ], new Set()).length, 0, 'declined, cancelled, or still on the board: no banner');
  // A board job a cleaner claimed and has not approved (22.12.2026): nobody has
  // been booked yet, so no banner and no card — as on the website (its
  // lib/rebookList rebookable, the seed's seedclaimed0). Approved, it counts.
  const claimed = { id: 'k1', status: 'pending', cleanerId: 'c1', origin: 'open', open: false };
  assert.deepEqual(rebookableBookings([claimed], new Set()), [], 'claimed, not yet approved: not listed');
  assert.deepEqual(rebookableBookings([{ ...claimed, status: 'confirmed' }], new Set()).map((b) => b.id), ['k1'], 'approved: listed');
  assert.deepEqual(rebookableBookings([{ ...claimed, origin: 'direct' }], new Set()).map((b) => b.id), ['k1'],
    'a direct request she has not answered yet is listed, as before');
  assert.ok(!home.includes('זמין לאחר הזמנה ראשונה'), 'and nothing stands in for it before the first booking');
  assert.ok(!home.includes('myBookings.length > 0 ?'), 'not the bare length of the list');
  assert.match(home, /await bookingBatch\.commit\(\);\n\s+\}\n\s+void dropUnsent\(unsentId\);\n\s+void markHasBooked\(clientUid\);/, 'written by the first booking');
});

test('past bookings offer only what can be booked again', () => {
  const list = [
    { id: 'a', status: 'done', cleanerId: 'c1' },
    { id: 'b', status: 'pending', cleanerId: '' },                       // on the board, nobody took it
    { id: 'c', status: 'cancelled', cleanerId: 'c1' },
    { id: 'd', status: 'confirmed', cleanerId: 'c2', hiddenFromRebook: true },
    { id: 'e', status: 'active', cleanerId: 'c3' },
    { id: 'f', status: 'pending', cleanerId: 'c4' },
  ];
  assert.deepEqual(rebookableBookings(list, new Set()).map((b) => b.id), ['a', 'e', 'f']);
  assert.deepEqual(rebookableBookings(list, new Set(['e'])).map((b) => b.id), ['a', 'f'], 'removed a moment ago');
  const many = Array.from({ length: 12 }, (_, i) => ({ id: String(i), status: 'done', cleanerId: 'c' }));
  assert.equal(rebookableBookings(many, new Set()).length, 10, 'the ten newest');
  // A weekly cleaning is one card, not one a visit.
  const visit = (id, bookingDate, extra = {}) => ({ id, bookingDate, status: 'confirmed', cleanerId: 'k', recurring: 'weekly', seriesId: 'w', ...extra });
  const weekly = [visit('w-s2', '2026-12-28'), visit('w-s1', '2026-12-21'), visit('w', '2026-12-14', { seriesId: undefined, status: 'done' }), { id: 'one', status: 'done', cleanerId: 'k' }];
  assert.deepEqual(rebookableBookings(weekly, new Set(), '2026-12-22').map((b) => b.id), ['w-s1', 'one'], 'the latest visit that has been');
  assert.deepEqual(rebookableBookings(weekly, new Set(), '2026-12-01').map((b) => b.id), ['w', 'one'], 'or the first one ahead');
  assert.deepEqual(rebookableBookings(weekly, new Set(['w-s1']), '2026-12-22').map((b) => b.id), ['one'], 'removed: the whole series is');
});

test('a repeated booking opens on its own address and nothing else', () => {
  // A website booking carries a city and one line of free text. The form took the
  // city and lost the street; a later fix kept the street and left the client's
  // primary address in the floor and flat, which made a place that does not exist.
  assert.deepEqual(prefillFromBooking({ address: 'הרצל 10, תל אביב', addrCity: 'תל אביב', addrStreet: '' }),
    { city: 'תל אביב', street: 'הרצל 10', floor: '', apt: '', isPrivate: false }, 'ends in its city');
  assert.deepEqual(prefillFromBooking({ address: 'רקפת 27 חריש, קומה 5, דירה 20', addrCity: 'חיפה' }),
    { city: '', street: 'רקפת 27 חריש, קומה 5, דירה 20', floor: '', apt: '', isPrivate: false },
    'the cleaner\'s town is not appended, and "דירה 20" is not a city');
  assert.deepEqual(prefillFromBooking({ address: 'חריש', addrCity: 'חריש' }),
    { city: '', street: 'חריש', floor: '', apt: '', isPrivate: false }, 'a city alone is not doubled');
  assert.deepEqual(prefillFromBooking({ addrCity: 'חריש', addrStreet: 'רקפת 27', addrFloor: '5', addrApt: '20' }),
    { city: 'חריש', street: 'רקפת 27', floor: '5', apt: '20', isPrivate: false }, 'structured fields stand');
  assert.deepEqual(prefillFromBooking({ addrCity: 'תל אביב', addrStreet: 'הרצל 5, תל אביב' }),
    { city: '', street: 'הרצל 5, תל אביב', floor: '', apt: '', isPrivate: false },
    'a one-line street that already holds its town: the town once (16.12.2026)');
  assert.deepEqual(prefillFromBooking({ addrCity: 'ירושלים', addrStreet: 'ירושלים 5' }),
    { city: 'ירושלים', street: 'ירושלים 5', floor: '', apt: '', isPrivate: false },
    'a street named after a town is a street');
  // The town written in another language than the one it is kept in (24.12.2026).
  assert.deepEqual(prefillFromBooking({ address: 'Герцля 5, Хайфа', addrCity: 'חיפה' }),
    { city: 'חיפה', street: 'Герцля 5', floor: '', apt: '', isPrivate: false });
  assert.deepEqual(prefillFromBooking({ addrCity: 'חיפה', addrStreet: 'Herzl 5, Haifa' }),
    { city: '', street: 'Herzl 5, Haifa', floor: '', apt: '', isPrivate: false });
  assert.deepEqual(prefillFromBooking({ addrCity: 'חריש' }),
    { city: 'חריש', street: '', floor: '', apt: '', isPrivate: false }, 'no street known: nothing borrowed');

  // "A house" of a job from the board may be nobody's answer; said there, it is in addrPrivate (30.12.2026).
  assert.equal(prefillFromBooking({ address: 'הדקל 3, חריש', addrCity: 'חריש', isPrivateHouse: true }).isPrivate, false);
  assert.equal(prefillFromBooking({ address: 'הדקל 3, חריש', addrCity: 'חריש', isPrivateHouse: true, addrPrivate: true }).isPrivate, true);
});

test('a repeated booking with a part missing is completed only by the same door (30.12.2026)', () => {
  const row = (street, city, floor, apt, isPrivate = false) => ({ address: [street, city, `קומה ${floor}`, `דירה ${apt}`].join(', '), street, city, floor, apt, isPrivate });
  const home = row('הרצל 5', 'חיפה', '2', '7'), mother = row('ביאליק 2', 'חולון', '1', '3');
  const of = (b, saved = [home, mother]) => { const p = repeatPlace(b, saved, CITY_COORDS); return [p.street, p.city, p.floor, p.apt, p.isPrivate]; };
  assert.deepEqual(of({ address: 'ביאליק 2, חולון', addrCity: 'חולון' }), ['ביאליק 2', 'חולון', '1', '3', false], 'from the board: the same door, saved whole');
  assert.deepEqual(of({ address: 'סוקולוב 9, רמת גן, קומה 4, דירה 12', addrCity: 'רמת גן' }), ['סוקולוב 9, רמת גן', '', '4', '12', false], 'whole: its own, the floor and the flat in their fields (31.12.2026)');
  assert.deepEqual(of({ address: 'סוקולוב 9, רמת גן', addrCity: 'רמת גן' }), ['סוקולוב 9', 'רמת גן', '', '', false], 'not his home in its place');
  assert.deepEqual(of({ addrCity: 'חריש' }), ['הרצל 5', 'חיפה', '2', '7', false], 'only a town, and it may be the provider\'s: the one he ordered to last');
  assert.deepEqual(of({}, []), ['', '', '', '', false]);
  // A saved row that is one line, from the website.
  const line = { address: 'ביאליק 2, חולון, קומה 1, דירה 3', street: 'ביאליק 2, חולון, קומה 1, דירה 3', city: '', floor: '', apt: '', isPrivate: false };
  assert.deepEqual(rowParts(line, CITY_COORDS), { street: 'ביאליק 2', city: 'חולון', floor: '1', apt: '3', isPrivate: false });
  assert.deepEqual(of({ address: 'ביאליק 2, חולון', addrCity: 'חולון' }, [line]), ['ביאליק 2', 'חולון', '1', '3', false]);
});

test('past bookings never say "not found" or "none" before the answer has arrived', () => {
  const home = readFileSync(new URL('../app/home.tsx', import.meta.url), 'utf8');
  assert.match(home, /Alert\.alert\('', cleanersReady \? t\.cleanerNotFound : t\.rebookLoadError\)/);
  assert.match(home, /pastBookings\.length === 0 && bookingsState !== 'ready'/);
  assert.match(home, /setBookingsState\(snap\.metadata\.fromCache \? 'failed' : 'ready'\)/, 'an empty answer from the cache is no answer');
  assert.match(home, /const details = await storedDetails\(b\.id\);\n\s+if \(!stillOpen\.current\) return;\n\s+onClose\(\);/,
    'the street is read before the form opens, and not for a screen already closed');
});

test('deleting asks nothing: not a message, not a chat, not a past booking', () => {
  // Ofek's call. Only the single ✕ went straight through; selecting several, and
  // the ✕ on a past booking, each stopped to ask.
  const chat = readFileSync(new URL('../app/messages.tsx', import.meta.url), 'utf8');
  const home = readFileSync(new URL('../app/home.tsx', import.meta.url), 'utf8');
  const body = (src, name, end) => { const a = src.indexOf(name); assert.ok(a >= 0, name); return src.slice(a, src.indexOf(end, a)); };
  assert.ok(!body(chat, 'const deleteSelected = async', 'useEffect(').includes('Alert.alert'), 'several messages');
  assert.ok(!body(chat, 'const deleteSelectedConvs = async', 'const fmtTime').includes('Alert.alert'), 'several chats');
  assert.ok(!body(home, 'const handleDelete = async', '<AppWindow visible={visible}').includes('Alert.alert'), 'a past booking');
  assert.ok(!home.includes("'הסרת הזמנה'"), 'the question itself is gone');
});

test('the password hint states the rule the form enforces', () => {
  // The form required 8 characters with a letter and a digit, and the field said
  // "at least 6": a client typed 6 and was refused with no idea why.
  const dict = readFileSync(new URL('../lib/translations.ts', import.meta.url), 'utf8');
  const uk = readFileSync(new URL('../lib/ukData.ts', import.meta.url), 'utf8');
  const hints = [...dict.matchAll(/\b(?:passwordHint|regErrFillFields):\s*'((?:[^'\\]|\\.)*)'/g)].map((m) => m[1]);
  assert.equal(hints.length, 12, 'both strings in six languages');
  for (const h of hints) assert.ok(h.includes('8') && !h.includes('6'), h);
  for (const key of ['passwordHint', 'regErrFillFields']) {
    const v = uk.match(new RegExp(`"${key}": "([^"]*)"`))?.[1] ?? '';
    assert.ok(v.includes('8') && !v.includes('6'), `uk ${key}: ${v}`);
  }
  const reg = readFileSync(new URL('../app/register.tsx', import.meta.url), 'utf8');
  assert.ok(!/password\.length < 6/.test(reg), 'and the screen does not stop at 6 itself');
});


// Chrome's WAV fallback was saved as .m4a, and an iPhone goes by the extension.
test('a voice note from the website plays on an iPhone', async () => {
  const { voiceFileName } = await import('../.tsbuild/voiceFile.mjs');
  assert.equal(voiceFileName('data:audio/wav;base64,UklGRg', 'm1'), 'voice_m1.wav');
  assert.equal(voiceFileName('data:audio/mp4;base64,AAAA', 'm2'), 'voice_m2.m4a');
  assert.equal(voiceFileName('data:audio/m4a;base64,AAAA', 'm3'), 'voice_m3.m4a');
  assert.equal(voiceFileName('https://example.com/a.m4a', 'm4'), 'voice_m4.m4a');
});

test('every booking, a client\'s or a cleaner\'s, is in exactly one of the two tabs', async () => {
  const { bookingTabs } = await import('../.tsbuild/bookingTabs.mjs');
  const today = '2026-11-02';
  const isPast = (b) => b.date < today;
  const list = ['pending', 'confirmed', 'onway', 'active', 'done', 'cancelled', 'expired', 'handled']
    .flatMap((status) => [{ status, date: '2026-11-10' }, { status, date: '2026-10-01' }]);
  const { active, history } = bookingTabs(list, isPast);
  assert.equal(active.length + history.length, list.length);
  assert.ok(active.every((b) => !history.includes(b)));
  assert.deepEqual(active.map((b) => b.status), ['pending', 'confirmed', 'onway', 'active']);
});

test('a job whose day passed is history, even if it was never closed', async () => {
  const { bookingTabs } = await import('../.tsbuild/bookingTabs.mjs');
  const late = { status: 'confirmed', date: '2026-10-01' };
  const { active, history } = bookingTabs([late], (b) => b.date < '2026-11-02');
  assert.deepEqual(active, []);
  assert.deepEqual(history, [late]);
});

// "הזמנות שקיבלתי" is gone (Ofek, 9.12.2026): it was a third list of the same
// bookings, and the only place an unanswered request could be approved from.
test('a cleaner\'s unanswered booking is active until its hour, then history', async () => {
  const { bookingTabs, unansweredPast } = await import('../.tsbuild/bookingTabs.mjs');
  const now = new Date(2026, 11, 9, 10, 25);
  const waiting = { status: 'pending', bookingDate: '2026-12-09', startTime: '14:00', hours: 2 };
  const missed = { status: 'pending', bookingDate: '2026-12-09', startTime: '08:00', hours: 2 };
  const isPast = (b) => b.bookingDate < '2026-12-09' || unansweredPast(b, now);
  const { active, history } = bookingTabs([waiting, missed], isPast);
  assert.deepEqual(active, [waiting]);
  assert.deepEqual(history, [missed]);
});

test('the cleaner\'s profile has no "incoming bookings" list beside the two tabs', () => {
  const src = readFileSync(new URL('../app/profile.tsx', import.meta.url), 'utf8');
  assert.ok(!src.includes('t.incomingBookings'), 'the folded list is back');
  assert.ok(!src.includes('setIncomingOpen'), 'the folded list is back');
});

test('the send button says so in every language', () => {
  const src = readFileSync(new URL('../lib/translations.ts', import.meta.url), 'utf8');
  for (const key of ['sendBtn', 'activeTabLabel', 'historyTabLabel']) {
    const line = src.split('\n').find((l) => l.trim().startsWith(`${key}: {`)) || '';
    for (const lang of ['he', 'en', 'ru', 'ar', 'fr', 'hi', 'uk']) {
      assert.match(line, new RegExp(`\\b${lang}: ['"][^'"]+['"]`), `${key} ${lang}`);
    }
  }
});

test('a job nobody took before its hour is over for the client, not active and not editable', async () => {
  const { bookingTabs, unansweredPast } = await import('../.tsbuild/bookingTabs.mjs');
  const now = new Date(2026, 10, 3, 11, 6);                    // 3 Nov 2026, 11:06 — the screenshot
  const job = (startTime, status, extra = {}) => ({ bookingDate: '2026-11-03', startTime, hours: 2, status, ...extra });
  // The screenshot: posted for 08:30 today, nobody took it.
  assert.equal(unansweredPast(job('08:30', 'pending', { open: true }), now), true);
  // Still ahead today, or agreed with a cleaner: not over.
  assert.equal(unansweredPast(job('13:00', 'pending'), now), false);
  assert.equal(unansweredPast(job('08:30', 'confirmed'), now), false);
  // A time that cannot be read is not assumed gone.
  assert.equal(unansweredPast({ bookingDate: '2026-11-03', startTime: '', status: 'pending' }, now), false);
  // The client's tabs: it leaves "active" for "history" now, not at midnight.
  const list = [job('08:30', 'pending', { id: 'gone' }), job('13:00', 'pending', { id: 'ahead' }), job('08:30', 'confirmed', { id: 'agreed' })];
  const dayPassed = () => false;
  const { active, history } = bookingTabs(list, (b) => dayPassed(b) || unansweredPast(b, now));
  assert.deepEqual(active.map((b) => b.id).sort(), ['agreed', 'ahead']);
  assert.deepEqual(history.map((b) => b.id), ['gone']);
});

test('the dot beside a cleaner turns red when her day is over, and green when the next begins', () => {
  // 1 Nov 2026 is a Sunday. She works Sundays 9–18 and not on Mondays.
  const week = { sun: { active: true, start: 9, end: 18 }, mon: { active: false, start: 9, end: 18 } };
  const at = (d, h, m = 0) => new Date(2026, 10, d, h, m);
  assert.equal(isOnShiftNow(true, week, true, at(1, 10)), true, 'inside her hours');
  assert.equal(isOnShiftNow(true, week, true, at(1, 17, 59)), true, 'the last minute of her day');
  assert.equal(isOnShiftNow(true, week, true, at(1, 18)), false, 'her day is over at 18:00');
  assert.equal(isOnShiftNow(true, week, true, at(1, 8, 59)), false, 'before her day starts');
  assert.equal(isOnShiftNow(true, week, true, at(2, 10)), false, 'a day she does not work');
  assert.equal(isOnShiftNow(false, week, true, at(1, 10)), false, 'switched herself off');
  // Never set her hours: inside them, as every other check treats her.
  assert.equal(isOnShiftNow(true, {}, false, at(1, 3)), true);
  // Set them, to no days at all: never at work.
  assert.equal(isOnShiftNow(true, {}, true, at(1, 10)), false);
});

test('a push rings her inside her hours — or at any hour if she allowed it (Ofek, 29.11.2026)', () => {
  const week = { sun: { active: true, start: 9, end: 18 }, mon: { active: false, start: 9, end: 18 } };
  const at = (d, h, m = 0) => new Date(2026, 10, d, h, m);
  const her = (o = {}) => ({ availability: week, availabilitySet: true, ...o });
  assert.equal(ringsNow(her(), at(1, 10)), true, 'inside her hours');
  assert.equal(ringsNow(her(), at(1, 19)), false, 'after her day');
  assert.equal(ringsNow(her(), at(2, 10)), false, 'a day she does not work');
  assert.equal(ringsNow(her({ pushOffHours: true }), at(1, 19)), true, 'allowed: after her day');
  assert.equal(ringsNow(her({ pushOffHours: true }), at(2, 12)), true, 'allowed: a day off');
  assert.equal(ringsNow(her({ pushOffHours: true }), at(2, 3)), false, 'nor is that at night (2.1.2027)');
  // Only `true` allows it — not a string a broken write left, nor a missing field.
  assert.equal(ringsNow(her({ pushOffHours: 'true' }), at(1, 19)), false);
  assert.equal(ringsNow(null, at(1, 10)), true, 'no profile read: as never having set hours');
  // Who never set her hours (Ofek, 2.1.2027): not at night, and not on Shabbat; with the switch until 21:00 on a weekday
  // evening, and on Shabbat not either, for she did not set Saturday. [weekday, hour, rung, rung with the switch]; the 1st is a Sunday.
  for (const [day, hour, rung, allowed] of [
    [1, 3, false, false], [1, 7, false, false], [1, 8, true, true], [1, 19, true, true], [1, 20, false, true], [1, 21, false, false], [1, 22, false, false],
    [5, 7, false, false], [5, 14, true, true], [5, 15, true, true], [5, 16, false, false], [5, 20, false, false], [5, 23, false, false],
    [6, 8, false, false], [6, 12, false, false], [6, 20, false, false], [6, 21, false, false], [6, 22, false, false], [0, 7, false, false], [0, 8, true, true],
  ]) {
    for (const hers of [{}, { availability: {} }, { availability: { sun: { active: false, start: 9, end: 18 } } }]) assert.equal(ringsNow(hers, at(day + 1, hour)), rung, `${day} ${hour} ${JSON.stringify(hers)}`);
    assert.equal(ringsNow({ pushOffHours: true }, at(day + 1, hour)), allowed, `${day} ${hour}, with the switch`);
    assert.equal(ringsNow({ availability: {}, availabilitySet: true }, at(day + 1, hour)), false, 'every day switched off');
  }
});

// Ofek, 2.1.2027: "no pushes on Friday from 16 until Sunday at 8 in the morning… none from 20 in the evening to 8 in the
// morning"; "if a provider set that she works until 22, 23 at night, I have no problem that she gets a push… only if she set it
// beforehand. All the others get no push after 20".
const DAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
/** One who set these hours on these days, and no other day. */
const sets = (days, start, end, more = {}) => ({ availabilitySet: true, availability: Object.fromEntries(days.map((d) => [d, { active: true, start, end }])), ...more });
/** A weekday of November 2026, `sun` the 1st, at an hour and a minute; and its date, `week` weeks later. */
const on = (day, h, m = 0) => new Date(2026, 10, 1 + DAYS.indexOf(day), h, m);
const dateOf = (day, week = 0) => `2026-11-${String(1 + DAYS.indexOf(day) + 7 * week).padStart(2, '0')}`;
const SUNDAY = dateOf('sun', 1);   // the one after that Saturday

test('the quiet hours: 20:00 to 08:00, and Friday 16:00 to Sunday 08:00; whoever set no such hours is not rung in them', () => {
  const day = sets(DAYS, 8, 18), none = {};
  for (const [d, h, m, quiet] of [
    ['sun', 0, 0, true], ['sun', 7, 59, true], ['sun', 8, 0, false], ['sun', 19, 59, false], ['sun', 20, 0, true], ['sun', 23, 59, true],
    ['mon', 7, 59, true], ['mon', 8, 0, false], ['thu', 19, 59, false], ['thu', 20, 0, true],
    ['fri', 7, 59, true], ['fri', 8, 0, false], ['fri', 15, 59, false], ['fri', 16, 0, true], ['fri', 19, 0, true], ['fri', 23, 0, true],
    ['sat', 0, 0, true], ['sat', 8, 0, true], ['sat', 12, 0, true], ['sat', 19, 59, true], ['sat', 20, 0, true], ['sat', 21, 0, true], ['sat', 23, 59, true],
  ]) {
    const what = `${d} ${h}:${m}`;
    assert.equal(quietHours(on(d, h, m)), quiet, what);
    assert.equal(ringsNow(none, on(d, h, m)), !quiet, what);
    if (h >= 18 || h < 8) assert.equal(ringsNow(day, on(d, h, m)), false, `${what}, past her day`);
  }
});

test('hours she set herself let work through in the quiet hours: until they end, and from when they begin', () => {
  const week = DAYS.slice(0, 5);
  const [until22, until23, from6] = [sets(week, 9, 22), sets(week, 9, 23), sets(week, 6, 14)];
  // "Ordered at 21:00 for 07:00, she set until 22:00 → at once, else nobody."
  for (const [her, d, h, m, rung] of [
    [until22, 'mon', 21, 0, true], [until22, 'mon', 21, 59, true], [until22, 'mon', 22, 0, false], [until23, 'mon', 22, 59, true], [until23, 'mon', 23, 0, false],
    [until22, 'mon', 7, 59, false], [from6, 'mon', 5, 59, false], [from6, 'mon', 6, 0, true], [from6, 'mon', 7, 30, true], [from6, 'mon', 20, 30, false],
    [sets(week, 9, 18), 'mon', 21, 0, false], [{}, 'mon', 21, 0, false],
    // A day she did not switch on has none.
    [sets(['sun'], 9, 23), 'mon', 21, 0, false], [{ availabilitySet: true, availability: { mon: { active: false, start: 9, end: 23 } } }, 'mon', 21, 0, false],
  ]) for (const job of [undefined, dateOf('tue')]) assert.equal(ringsNow(her, on(d, h, m), job), rung, `${d} ${h}:${m} ${JSON.stringify(her.availability)}`);
  // "Asked on Friday 16:30 for 19:00, she set Friday until 20:00 → at once."
  const friday = sets(['fri'], 9, 20);
  for (const [h, m, rung] of [[15, 59, true], [16, 0, true], [16, 30, true], [19, 59, true], [20, 0, false]]) assert.equal(ringsNow(friday, on('fri', h, m), dateOf('fri')), rung, `Friday ${h}:${m}`);
  assert.equal(ringsNow(sets(['fri'], 9, 14), on('fri', 16, 30), dateOf('fri')), false);
});

test('from Friday at 16:00 to Sunday, of that Saturday\'s work and that evening\'s alone: "only if the work is on Saturday!"', async () => {
  const hers = sets(['fri', 'sat'], 6, 23), allowed = sets(['sat'], 9, 14, { pushOffHours: true });
  for (const [d, h] of [['fri', 17], ['fri', 22], ['sat', 7], ['sat', 12], ['sat', 20], ['sat', 22]]) {
    assert.equal(ringsNow(hers, on(d, h), dateOf('sat')), true, `${d} ${h}`);
    for (const other of [SUNDAY, dateOf('mon', 1), dateOf('fri', 1), dateOf('sat', 1)]) assert.equal(ringsNow(hers, on(d, h), other), false, `${d} ${h}, of ${other}`);
  }
  assert.equal(ringsNow(hers, on('fri', 15, 59), SUNDAY), true, 'until four it is a day as any other');
  for (const [d, h] of [['fri', 17], ['sat', 12]]) assert.equal(ringsNow(allowed, on(d, h), SUNDAY), false, `the switch, ${d} ${h}`);
  // "A new order for a Sunday before 09:00 goes to her on Saturday at 20:00 if she set Saturday as a working day."
  for (const [d, h, m, start, job, rung] of [
    ['sat', 19, 59, '08:30', SUNDAY, false], ['sat', 20, 0, '08:30', SUNDAY, true], ['sat', 22, 59, '07:00', SUNDAY, true], ['sat', 23, 0, '07:00', SUNDAY, false],
    ['sat', 20, 30, '09:00', SUNDAY, false], ['sat', 20, 30, undefined, SUNDAY, false], ['sat', 20, 30, '08:00', dateOf('mon', 1), false], ['fri', 20, 30, '08:00', SUNDAY, false],
  ]) assert.equal(ringsNow(hers, on(d, h, m), job, start), rung, `${d} ${h}:${m}, of ${job} ${start}`);
  assert.deepEqual([20, 21].map((h) => ringsNow(allowed, on('sat', h), SUNDAY, '08:00')), [true, false], 'the switch, of one who set Saturday');
  assert.equal(ringsNow(sets(DAYS.slice(0, 6), 6, 23, { pushOffHours: true }), on('sat', 20, 30), SUNDAY, '08:00'), false, 'who did not set Saturday');
  // Held in one constant, for it is the reading of his words that may change.
  const js = readFileSync(new URL('../.tsbuild/cleanerTraits.mjs', import.meta.url), 'utf8');
  const open = js.replace('const SATURDAY_OTHER_DAYS = false;', 'const SATURDAY_OTHER_DAYS = true;');
  assert.notEqual(open, js);
  const other = await import(`data:text/javascript;base64,${Buffer.from(open).toString('base64')}`);
  for (const [d, h] of [['fri', 17], ['sat', 12]]) assert.equal(other.ringsNow(hers, on(d, h), SUNDAY), true, `${d} ${h}`);
});

test('a job on a Saturday rings only one who set Saturday, and her from the hour she begins', () => {
  const SAT = dateOf('sat');
  // Who did not: at no hour of the week, allowed or not.
  for (const other of [sets(DAYS.slice(0, 6), 6, 23), {}, null, { availability: {} }, { availability: {}, availabilitySet: true }]) {
    for (const d of DAYS) for (const h of [9, 12, 17, 21]) for (const pushOffHours of [false, true]) {
      assert.equal(ringsNow(other && { ...other, pushOffHours }, on(d, h), SAT), false, `${d} ${h} ${JSON.stringify(other)}`);
    }
  }
  // "She set Saturday from 09:00 → 09:00", and on a Friday she is off not at all.
  const mornings = sets(['sat'], 9, 14);
  for (const [d, h, m, rung] of [['fri', 10, 0, false], ['fri', 17, 0, false], ['sat', 8, 0, false], ['sat', 8, 59, false], ['sat', 9, 0, true], ['sat', 13, 59, true], ['sat', 14, 0, false]]) {
    assert.equal(ringsNow(mornings, on(d, h, m), SAT), rung, `${d} ${h}:${m}`);
  }
  // "Ordered on Friday 21:00 for Saturday 11:00: she set Friday until 22:00 → at once."
  const both = { availabilitySet: true, availability: { fri: { active: true, start: 9, end: 22 }, sat: { active: true, start: 9, end: 14 } } };
  assert.deepEqual([21, 22].map((h) => ringsNow(both, on('fri', h), SAT)), [true, false]);
  assert.equal(ringsNow({ availability: { fri: true, sat: true } }, on('fri', 10), SAT), true, 'the oldest way a day is stored');
});

test('the switch "alerts outside my hours": by day at any hour, a weekday evening until 21:00, and Shabbat only for one who set Saturday', () => {
  const off = sets([], 0, 0, { pushOffHours: true }), works = sets(['sat'], 9, 14, { pushOffHours: true });
  for (const [d, h, m, without, withSaturday] of [
    ['mon', 7, 59, false, false], ['mon', 8, 0, true, true], ['mon', 19, 59, true, true], ['mon', 20, 0, true, true], ['mon', 20, 59, true, true], ['mon', 21, 0, false, false], ['mon', 23, 0, false, false],
    ['thu', 20, 30, true, true], ['fri', 7, 30, false, false], ['fri', 15, 59, true, true],
    ['fri', 16, 0, false, true], ['fri', 20, 59, false, true], ['fri', 21, 0, false, false],
    ['sat', 0, 30, false, false], ['sat', 7, 59, false, false], ['sat', 8, 0, false, true], ['sat', 20, 59, false, true], ['sat', 21, 0, false, false], ['sun', 7, 59, false, false],
  ]) {
    assert.equal(ringsNow(off, on(d, h, m)), without, `${d} ${h}:${m}`);
    assert.equal(ringsNow(works, on(d, h, m)), withSaturday, `${d} ${h}:${m}, who set Saturday`);
    if (d === 'sat' || d === 'fri') assert.equal(ringsNow(works, on(d, h, m), dateOf('sat')), withSaturday, `${d} ${h}:${m}, of that Saturday`);
  }
});

test('the phone never wipes the website\'s browser token from the shared private document', () => {
  // The bug: pushTokens/{uid} holds the phone's `token` and the website's
  // `webToken`. The app wrote its token with a plain setDoc (replacing the
  // document) on every launch, and deleted the whole document on sign-out and
  // on "notifications off" — each time cutting that account's browser off.
  const src = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
  for (const p of ['lib/pushTokenStore.ts', 'app/_layout.tsx', 'lib/pushSwitch.ts', 'app/profile.tsx', 'app/home.tsx', 'lib/signOutDevice.ts']) {
    const s = src(p);
    for (const m of s.matchAll(/setDoc\((?:pushTokenRef\([^)]*\)|ref),[^;]*;/g)) {
      assert.match(m[0], /\{ merge: true \}/, `${p}: the phone's token is merged in, never replaces the document`);
    }
    assert.doesNotMatch(s, /deleteDoc\((pushTokenRef|priv)\b/, `${p}: the private document is not deleted whole`);
  }
  const store = src('lib/pushTokenStore.ts');
  assert.match(store, /runTransaction\(db, async \(tx\) => \{[\s\S]*if \(d\?\.webToken \|\|[^\n]*\{\s*tx\.update\(ref, \{ \.\.\.\(mine \? \{ token: deleteField\(\), platform: deleteField\(\), [^\n]*appSeen: deleteField\(\)[^\n]*\s*\} else tx\.delete\(ref\);/, 'only the phone\'s fields go, atomically');
  assert.match(src('lib/signOutDevice.ts'), /const mine = token \|\| await tokenPutHere\(uid\);[\s\S]*: clearPhoneToken\(uid, mine \?\? ''\);/, 'sign-out removes only this phone\'s token');
  // Switching off keeps the phone's token and marks the account (Ofek,
  // 30.11.2026): the notification server lets a cancelled booking through and
  // nothing else — with no token, not even that could arrive.
  const profile = src('app/profile.tsx');
  assert.doesNotMatch(profile, /clearPhoneToken\(/, 'switching off keeps the phone\'s token');
  assert.match(profile, /pushOptOut: true/, 'and marks the account as switched off');
  // While off, the token is kept current — quietly, never a permission prompt.
  const layout = src('app/_layout.tsx');
  const offBranch = layout.slice(layout.indexOf("meSnap.data()?.pushOptOut === true) {"), layout.indexOf('const { status: existing }'));
  assert.match(offBranch, /getPermissionsAsync\(\)/);
  assert.doesNotMatch(offBranch, /requestPermissionsAsync/);
  assert.match(offBranch, /keepPhoneToken\(uid, offToken\)/);
});

test('an outdated build is asked to update; anything unreadable never locks anyone out', async () => {
  const { outdatedBuild, updateLinkFor } = await import('../.tsbuild/versionRule.mjs');
  const cfg = { minAndroidBuild: 1236, minIosBuild: 40, updateUrl: 'https://example.com/a.apk', updateUrlIos: 'https://example.com/ios' };
  // Android versionCode is 1000 + the CI run number: build 206 is 1206.
  assert.equal(outdatedBuild(cfg, 'android', '1206'), true);
  assert.equal(outdatedBuild(cfg, 'android', '1236'), false, 'the minimum itself is fine');
  assert.equal(outdatedBuild(cfg, 'android', '1240'), false);
  // iPhone: CFBundleVersion was "1" on every build until 24.12.2026 (scripts/ios-plist.sh),
  // so no iPhone minimum is read yet.
  assert.equal(outdatedBuild(cfg, 'ios', '1'), false);
  assert.equal(outdatedBuild(cfg, 'ios', '39'), false);
  // A typo far ahead of any real build (12360 for 1236) locks nobody out.
  assert.equal(outdatedBuild({ minAndroidBuild: 12360 }, 'android', '1236'), false);
  assert.equal(outdatedBuild({ minAndroidBuild: 1300 }, 'android', '1236'), true, 'a real step ahead still counts');
  // Fail open.
  assert.equal(outdatedBuild(null, 'android', '1'), false, 'no document');
  assert.equal(outdatedBuild({ minAndroidBuild: '1236' }, 'android', '1'), false, 'not a number');
  assert.equal(outdatedBuild(cfg, 'android', null), false, 'build unknown');
  assert.equal(outdatedBuild(cfg, 'android', 'abc'), false);
  assert.equal(outdatedBuild(cfg, 'web', '1'), false);
  // Only an https link becomes a button.
  assert.equal(updateLinkFor(cfg, 'android'), 'https://example.com/a.apk');
  assert.equal(updateLinkFor(cfg, 'ios'), 'https://example.com/ios');
  assert.equal(updateLinkFor({ updateUrl: 'javascript:alert(1)' }, 'android'), '');
  assert.equal(updateLinkFor({ updateUrl: 'http://example.com' }, 'android'), '');
  assert.equal(updateLinkFor({ updateUrl: 'https://example.com/x.apk' }, 'ios'), 'https://example.com/x.apk', 'falls back to the shared link');
});

// ── What goes out, 24.12.2026 ──────────────────────────────────────────────
const appFile = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
/** The commands of one step of a workflow, as bash is given them. */
const stepOf = (yml, name) => {
  const step = appFile(`.github/workflows/${yml}`).split(/^ {6}- /m).find((s) => s.startsWith(`name: ${name}\n`));
  assert.ok(step, `${yml}: ${name}`);
  return step.split(/^ {8}run: \|\n/m)[1].split(/^ {0,8}\S/m)[0].replace(/^ {10}/gm, '');
};
/** Runs it as GitHub does, in a folder of its own. */
const bash = (script, cwd, env) => {
  const r = spawnSync('bash', ['-e', '-c', script], { cwd, encoding: 'utf8', env: { ...process.env, ...env } });
  return { status: r.status, said: r.stdout + r.stderr };
};
/** A made-up program, first on the path. */
const program = (dir, name, lines) => { mkdirSync(dir, { recursive: true }); writeFileSync(join(dir, name), `#!/bin/sh\n${lines}\n`, { mode: 0o755 }); };

test('an APK is built only from a commit whose tests passed', () => {
  const at = mkdtempSync(join(tmpdir(), 'passed-'));
  // One answer of GitHub to a line; the last one goes on answering.
  program(at, 'gh', `echo "$@" >> "${at}/asked"
line=$(head -1 "${at}/says")
[ $(wc -l < "${at}/says") -gt 1 ] && tail -n +2 "${at}/says" > "${at}/rest" && mv "${at}/rest" "${at}/says"
[ "$line" = "no answer" ] && exit 1
echo "$line"`);
  const build = (...says) => {
    writeFileSync(join(at, 'says'), `${says.join('\n')}\n`);
    const r = spawnSync(process.execPath, [new URL('../scripts/tests-passed.mjs', import.meta.url).pathname], { encoding: 'utf8', env: { ...process.env, PATH: `${at}:${process.env.PATH}`, GITHUB_SHA: 'abcdef1234', GITHUB_REPOSITORY: 'a/b', TESTS_PASSED_EVERY_MS: '5' } });
    return [r.status, r.stdout + r.stderr];
  };
  const run = (status, conclusion = '') => JSON.stringify([{ status, conclusion, url: 'https://x.test/1' }]);
  const is = (got, status, said, name) => { assert.equal(got[0], status, `${name}: ${got[1]}`); assert.match(got[1], said, name); };
  is(build(run('completed', 'success')), 0, /passed/, 'green');
  assert.match(readFileSync(join(at, 'asked'), 'utf8'), /--repo a\/b --workflow test\.yml --commit abcdef1234 /, 'this commit\'s own');
  is(build(run('completed', 'failure')), 1, /::error::.*ended in "failure"/, 'failed');
  is(build(run('completed', 'cancelled')), 1, /::error::.*"cancelled"/, 'cancelled');
  is(build('[]', run('queued'), run('in_progress'), run('completed', 'success')), 0, /still running[^]*passed/, 'waited for');
  is(build(run('in_progress'), run('completed', 'failure')), 1, /::error::/, 'waited for, and failed');
  is(build('[]'), 1, /::error::No tests ran/, 'never started');
  is(build('no answer'), 1, /::error::GitHub did not say/, 'no answer');
  rmSync(at, { recursive: true });
  // Asked before anything is installed, with the right to ask: one named takes the others away.
  const yml = appFile('.github/workflows/build-android.yml');
  const ask = yml.indexOf('run: node scripts/tests-passed.mjs\n        env:\n          GH_TOKEN: ${{ github.token }}');
  assert.ok(ask > 0 && ask < yml.indexOf('run: npm ci'));
  assert.match(yml, /^permissions:\n  contents: read\n  actions: read\n\n/m);
});

test('without the push key no APK is built from main: it looked whole and never rang', () => {
  const step = stepOf('build-android.yml', 'Wire FCM when the credential is available');
  const at = mkdtempSync(join(tmpdir(), 'fcm-'));
  writeFileSync(join(at, 'app.json'), '{"expo":{}}');
  const main = bash(step, at, { GOOGLE_SERVICES_JSON: '', GITHUB_REF: 'refs/heads/main' });
  assert.equal(main.status, 1);
  assert.match(main.said, /::error::GOOGLE_SERVICES_JSON/);
  const branch = bash(step, at, { GOOGLE_SERVICES_JSON: '', GITHUB_REF: 'refs/heads/try' });
  assert.equal(branch.status, 0);
  assert.match(branch.said, /::warning::GOOGLE_SERVICES_JSON/);
  assert.equal(readFileSync(join(at, 'app.json'), 'utf8'), '{"expo":{}}');
  assert.equal(bash(step, at, { GOOGLE_SERVICES_JSON: '{"made":"up"}', GITHUB_REF: 'refs/heads/main' }).status, 0);
  assert.equal(JSON.parse(readFileSync(join(at, 'app.json'), 'utf8')).expo.android.googleServicesFile, './google-services.json');
  rmSync(at, { recursive: true });
});

test('the app declares nothing it does not do: playing in the background, drawing over others, fingerprints', () => {
  const { expo } = JSON.parse(appFile('app.json'));
  const options = (name) => expo.plugins.find((p) => Array.isArray(p) && p[0] === name)?.[1] ?? {};
  // The library's own default is to declare it, and Apple refuses an app that says it plays there and does not.
  assert.equal(options('expo-audio').enableBackgroundPlayback, false);
  for (const f of ['app/profile.tsx', 'app/messages.tsx', 'app/home.tsx', 'lib/useHoldToRecord.ts']) assert.doesNotMatch(appFile(f), /shouldPlayInBackground: true|staysActiveInBackground: true/, f);
  const three = ['SYSTEM_ALERT_WINDOW', 'USE_BIOMETRIC', 'USE_FINGERPRINT'];
  for (const p of three) assert.ok(expo.android.blockedPermissions?.includes(`android.permission.${p}`), p);
  assert.equal(JSON.parse(appFile('package.json')).dependencies['expo-local-authentication'], undefined, 'used nowhere');
  assert.ok(!('node_modules/expo-local-authentication' in JSON.parse(appFile('package-lock.json')).packages));
  // Asked by nobody today, but the code that could ask is in the libraries: our words, in both languages of the default.
  for (const [plugin, key] of [['expo-secure-store', 'faceIDPermission'], ['expo-location', 'motionUsagePermission'], ['expo-calendar', 'remindersPermission']]) {
    assert.match(options(plugin)[key] ?? '', /^[\u0590-\u05FF][^\n]+\n(?!Allow )[A-Z][^\n]+$/, key);
  }
  assert.equal(expo.ios.config.usesNonExemptEncryption, false);

  // And the APK is asked, not only the file it is made from.
  const step = stepOf('build-android.yml', 'Fail on a permission the app has no use for');
  const at = mkdtempSync(join(tmpdir(), 'aapt-'));
  const apk = (...names) => {
    program(join(at, 'build-tools/36.0.0'), 'aapt2', names.map((n) => `echo "uses-permission: name='android.permission.${n}'"`).join('\n') || 'exit 0');
    return bash(step, at, { ANDROID_SDK_ROOT: at });
  };
  assert.equal(apk('INTERNET', 'RECORD_AUDIO', 'POST_NOTIFICATIONS').status, 0);
  for (const p of [...three, 'FOREGROUND_SERVICE_MEDIA_PLAYBACK']) {
    const r = apk('INTERNET', p);
    assert.equal(r.status, 1, p);
    assert.match(r.said, /::error::The APK asks/, p);
  }
  assert.match(apk().said, /::error::The APK's permissions could not be read/, 'nothing read is not "nothing asked"');
  rmSync(at, { recursive: true });
});

test('git takes in no key and no settings file with one, wherever it is put', () => {
  const names = ['.env', '.env.local', '.env.production', '.env.production.local', 'am.keystore', 'am.jks', 'AuthKey_X.p8', 'push.p12', 'server.key', 'server.pem', 'keystore.properties', 'google-services.json', 'GoogleService-Info.plist', 'smartclean1-db1fb-firebase-adminsdk-x1.json', '.dev.vars', '.dev.vars.production'];
  const paths = names.flatMap((n) => [n, `worker/${n}`, `scripts/deep/${n}`]);
  const git = (...a) => spawnSync('git', a, { cwd: new URL('..', import.meta.url).pathname, encoding: 'utf8' });
  // --no-index: by the lists alone, whatever is tracked already.
  assert.deepEqual(git('check-ignore', '--no-index', ...paths).stdout.trim().split('\n'), paths);
  // The two with no key in them are the site's own, and stay.
  assert.equal(git('check-ignore', '--no-index', '.env.example', '.env.emulator', 'app.json', 'package.json').stdout, '');
  // And nothing that is in the repository today is on the list.
  assert.equal(git('ls-files', '-ci', '--exclude-standard').stdout, '');
});

test('a pattern of files with braces: each library has the version it asks for', async (t) => {
  // One version was forced on all of them, for a fault since repaired: "a.{ts,tsx}" threw (24.12.2026).
  assert.equal(JSON.parse(appFile('package.json')).overrides, undefined);
  const { packages } = JSON.parse(appFile('package-lock.json'));
  // As node looks for it: in its own folder first, and then in each one above.
  const found = (from, name) => {
    for (let at = from; ; at = at.slice(0, Math.max(0, at.lastIndexOf('node_modules/') - 1))) {
      const p = packages[`${at ? `${at}/` : ''}node_modules/${name}`];
      if (p || !at) return p;
    }
  };
  const asks = Object.entries(packages).filter(([, p]) => p.dependencies?.['brace-expansion']);
  assert.ok(asks.length >= 2, `${asks.length} of them`);
  for (const [name, p] of asks) {
    const asked = /^\^(\d+)\.(\d+)\.(\d+)$/.exec(p.dependencies['brace-expansion']);
    const got = found(name, 'brace-expansion').version.split('.').map(Number);
    assert.ok(asked && got[0] === +asked[1] && (got[1] > +asked[2] || (got[1] === +asked[2] && got[2] >= +asked[3])), `${name} asks for ${p.dependencies['brace-expansion']} and gets ${got.join('.')}`);
  }
  // And as installed: only when it was, since the lock file changed.
  const here = new URL('../node_modules/glob/', import.meta.url);
  const { createRequire } = await import('node:module');
  const its = createRequire(new URL('package.json', here));
  const minimatch = its('minimatch');
  const at = its.resolve('minimatch');
  const installed = JSON.parse(readFileSync(createRequire(at).resolve('brace-expansion').replace(/(node_modules\/brace-expansion\/).*$/, '$1package.json'), 'utf8')).version;
  if (installed !== found('node_modules/glob/node_modules/minimatch', 'brace-expansion').version) return t.skip(`brace-expansion ${installed} is still installed: npm ci`);
  assert.equal(minimatch.minimatch('a.ts', 'a.{ts,tsx}'), true);
});

test('an iPhone build carries its own number, and nothing of the developer tool', (t) => {
  const ios = appFile('.github/workflows/build-ios.yml');
  const mac = appFile('scripts/ios-device-build.sh');
  // Every commit is fetched, or the count is 1; stamped after prebuild, which writes the file anew; and each .app is asked.
  assert.match(ios, /uses: actions\/checkout@v4\n        with:\n(?: +#.*\n)*          fetch-depth: 0\n/);
  assert.match(ios, /expo prebuild --platform ios[^]*ios-plist\.sh stamp[^]*pod install[^]*ios-plist\.sh check "\$APP"[^]*ios-plist\.sh check "\$PWD\/\$APP"/);
  assert.match(mac, /expo prebuild --platform ios[^\n]*\n(?:#.*\n)*bash scripts\/ios-plist\.sh stamp\n[^]*pod install[^]*\nbash scripts\/ios-plist\.sh check "\$APP"\n/);
  if (!existsSync('/usr/libexec/PlistBuddy')) return t.skip('PlistBuddy is on a Mac only');

  const at = mkdtempSync(join(tmpdir(), 'plist-'));
  const plist = join(at, 'ios/AMClean/Info.plist');
  mkdirSync(join(at, 'scripts'));
  mkdirSync(join(at, 'ios/AMClean'), { recursive: true });
  copyFileSync(new URL('../scripts/ios-plist.sh', import.meta.url), join(at, 'scripts/ios-plist.sh'));
  const commits = (n) => {
    rmSync(join(at, '.git'), { recursive: true, force: true });
    const git = (args, input) => assert.equal(spawnSync('git', args, { cwd: at, input }).status, 0, args[0]);
    git(['init', '-q', '-b', 'main']);
    git(['fast-import', '--quiet'], Array.from({ length: n }, (_, i) => `commit refs/heads/main\ncommitter t <t@t.test> ${1700000000 + i} +0000\ndata 1\nx\n`).join(''));
  };
  const made = (keys) => writeFileSync(plist, `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict><key>CFBundleVersion</key><string>1</string>${keys}</dict></plist>`);
  const sh = (...a) => { const r = spawnSync('bash', ['scripts/ios-plist.sh', ...a], { cwd: at, encoding: 'utf8' }); return [r.status, r.stdout + r.stderr]; };
  const is = (got, status, said, name) => { assert.equal(got[0], status, `${name}: ${got[1]}`); assert.match(got[1], said, name); };
  const modes = (...m) => `<key>UIBackgroundModes</key><array>${m.map((x) => `<string>${x}</string>`).join('')}</array>`;
  const tool = '<key>NSLocalNetworkUsageDescription</key><string>Expo Dev Launcher uses the local network</string><key>NSBonjourServices</key><array><string>_expo._tcp</string></array>';

  commits(437);
  made(tool + modes('remote-notification', 'fetch'));
  is(sh('check', 'ios/AMClean'), 1, /build number is 1 and not 1437/, 'as every build was');
  is(sh('stamp'), 0, /build number 1437/, 'stamped');
  is(sh('check', 'ios/AMClean'), 0, /build number 1437/, 'what was built');
  assert.doesNotMatch(readFileSync(plist, 'utf8'), /Expo Dev|_expo/);
  assert.match(readFileSync(plist, 'utf8'), /remote-notification/);
  made(modes('remote-notification', 'audio'));
  is(sh('stamp'), 1, /UIBackgroundModes has 'audio'/, 'plays in the background');
  made('<key>NSFaceIDUsageDescription</key><string>Allow $(PRODUCT_NAME) to use Face ID</string>');
  is(sh('stamp'), 1, /own English/, 'a library\'s own text');
  commits(1);
  made('');
  is(sh('stamp'), 1, /does not have the whole history/, 'only the last commit fetched');
  rmSync(at, { recursive: true });
});

// A card with a free slot folds her services to two (Ofek, 21.11.2026). What
// the search box or the filter asked for comes first, or a search for חלונות
// listed her with windows out of sight.
test('the services a search or the filter asked for, in her order', () => {
  const svc = ['ניקיון רגיל', 'ניקיון משרדים', 'חלונות', 'לאחר שיפוץ'];
  const en = { 'ניקיון רגיל': 'General Cleaning', 'ניקיון משרדים': 'Office Cleaning', 'חלונות': 'Windows', 'לאחר שיפוץ': 'Post-Renovation' };
  assert.deepEqual(servicesAsked(svc, 'חלונות', []), ['חלונות']);
  assert.deepEqual(servicesAsked(svc, 'windows', [], (s) => en[s]), ['חלונות'], 'by its name in the screen language');
  assert.deepEqual(servicesAsked(svc, '', ['לאחר שיפוץ']), ['לאחר שיפוץ'], 'the filter type');
  assert.deepEqual(servicesAsked(svc, 'ניקיון', ['חלונות']), ['חלונות', 'ניקיון רגיל', 'ניקיון משרדים'], 'the filter first, then the text — a broad word does not fold the chosen one away');
  assert.deepEqual(servicesAsked(svc, 'חיפה', []), [], 'a town asks for no service');
  assert.deepEqual(servicesAsked(svc, '  ', []), [], 'nothing typed');
});

// Audit 22.11.2026: quiet hours by Israel's clock, whatever the device's zone.
test('israelNow reads the wall clock in Israel', () => {
  const winter = israelNow(new Date('2026-11-25T06:30:00Z'));   // UTC+2
  assert.equal(winter.getHours(), 8);
  assert.equal(winter.getMinutes(), 30);
  const summer = israelNow(new Date('2026-07-01T04:59:00Z'));   // UTC+3
  assert.equal(summer.getHours(), 7);
  assert.equal(urgentPushQuiet(summer), true);
  assert.equal(urgentPushQuiet(winter), false);
});

// A booking sent to a provider names the client's town, so she can decide
// before she approves (Ofek, 2.12.2026). An older saved address is one line,
// in the street field, with the city field empty: the town is read from the
// whole address, and a place nobody listed still comes through.
test('the provider sees the town of a booking before she approves it', () => {
  const home = readFileSync(new URL('../app/home.tsx', import.meta.url), 'utf8');
  assert.match(home, /const placeForCleaner = cityFromAddress\(address, CITY_COORDS\);/);
  assert.match(home, /addrCity: placeForCleaner, addrPrivate,/);
  const known = { 'תל אביב': 1, 'חיפה': 1 };
  assert.equal(cityFromAddress('הרצל 5, תל אביב, קומה 2, דירה 3', known), 'תל אביב');
  assert.equal(cityFromAddress('הרצל 5, כפר תבור, בית פרטי', known), 'כפר תבור');
  assert.equal(cityFromAddress('הרצל 5, קומה 2, דירה 3', known), '');
  const profile = readFileSync(new URL('../app/profile.tsx', import.meta.url), 'utf8');
  assert.match(profile, /\) : forCleaner && \(b\.addrCity \|\| b\.status === 'pending'\) \? \(/, 'her booking card shows the town while the street is hidden');
});

// "Street and number" with no town was accepted, and the booking reached her
// with a blank line where the town goes (Ofek, 12.12.2026). No town, no
// booking — and none for an urgent request, whose town is all she sees either.
test('an address with no town is turned back, and her card has no blank line', () => {
  const known = { 'תל אביב': 1, 'רמת גן': 1 };
  // What the booking form builds from one line, a floor and a flat.
  assert.equal(cityFromAddress('הרצל 5, קומה 2, דירה 3', known), '');
  assert.equal(cityFromAddress('הרצל 5, בית פרטי', known), '');
  assert.equal(cityFromAddress('הרצל 5', known), '');
  // A town after the street, with or without a comma, and one nobody listed.
  assert.equal(cityFromAddress('הרצל 5 רמת גן, קומה 2, דירה 3', known), 'רמת גן');
  assert.equal(cityFromAddress('הרצל 5, קציר, בית פרטי', known), 'קציר');
  // Review, 12.12.2026. Spelt otherwise or not listed, after the number: still the town.
  assert.equal(cityFromAddress('הרצל 5 פתח תקווה', known), 'פתח תקווה');
  assert.equal(cityFromAddress('Herzl 5 Ramat Gan', known), 'Ramat Gan');
  assert.equal(cityFromAddress('רמת גן הרצל 5', known), 'רמת גן');
  // A street named after a town, an entrance, a corner, the country: no town.
  const withSderot = { ...known, 'שדרות': 1, 'ירושלים': 1, 'חריש': 1, 'מגדל': 1 };
  for (const a of ['שדרות רוטשילד 5', 'ירושלים 5', 'הרצל 5, כניסה ב', 'הרצל 5 כניסה ב', 'הרצל 5א', 'הרצל 5 פינת ביאליק', 'הרצל 5, ישראל']) {
    assert.equal(cityFromAddress(a, withSderot), '', a);
  }
  assert.equal(cityFromAddress('חריש שדרות ירושלים 5', withSderot), 'חריש');
  assert.equal(cityFromAddress('הרצל 5 שדרות', withSderot), 'שדרות');
  // A town in a later part still wins over a word in the first.
  assert.equal(cityFromAddress('הרצל 5 מגדל ב, קציר', withSderot), 'קציר');
  assert.equal(cityFromAddress('הרצל 5, רמת גן, ישראל', withSderot), 'רמת גן');
  const home = readFileSync(new URL('../app/home.tsx', import.meta.url), 'utf8');
  const at = home.indexOf('const placeForCleaner = ');
  assert.ok(at > 0);
  // One check of the whole address, typed or saved (lib/addressLine addressGap, 24.12.2026): the town is part of it.
  const gap = home.indexOf('const gap = addressGap({ street: addrStreet, city: addrCity, floor: addrFloor, apt: addrApt, isPrivate: addrPrivate }, CITY_COORDS);');
  assert.ok(gap > 0 && gap < at);
  assert.match(home.slice(gap, at), /if \(gap\) \{[\s\S]*setAddrEditMode\(true\);\s*return Alert\.alert\(t\.error, trNow\(ADDRESS_GAP_TEXT\[gap\]\)\);\s*\}/);
  assert.ok(at < home.indexOf('bookingBatch.set(bookingRef, booking)') && at < home.indexOf('tx.set(bookingRef, booking)'), 'refused before anything is written');
  assert.match(home, /const urgentAddrOk = urgentAddrFull && !!cityFromAddress\(urgentAddress, CITY_COORDS\);/);
  assert.match(home, /if \(!cityFromAddress\(urgentAddress, CITY_COORDS\)\)\n\s+return Alert\.alert\(t\.error, \(t as any\)\.addressNeedsCity\);/);
  // A board job too: the town is all it shows of the address.
  assert.match(home, /const postGap = postAddressGap\(city, CITY_COORDS\);\n\s+const valid = types\.length > 0 && !postGap &&/);
  const profile = readFileSync(new URL('../app/profile.tsx', import.meta.url), 'utf8');
  assert.doesNotMatch(profile, /\{cityOf\(t, [\w.]+addrCity\)\}\{'\\n'\}/, 'no town, no empty line above the note');
  const tr = readFileSync(new URL('../lib/translations.ts', import.meta.url), 'utf8');
  const block = tr.slice(tr.indexOf('const ADDRESS_CITY_EXTRA'), tr.indexOf('for (const L of Object.keys(ADDRESS_CITY_EXTRA))'));
  for (const L of ['he', 'en', 'ru', 'ar', 'fr', 'hi', 'uk']) assert.match(block, new RegExp(`\\n  ${L}: \\{ addressNeedsCity: '[^']+', homeTownLabel: '[^']+', homeTownAsk: '[^']+' \\},`), L);
});

// 20:00 is the latest start in both products (Ofek, 2.12.2026), whatever her
// own day runs to: a day ending at 23:00 offered 21:00 for a two-hour job.
test('no booking starts after 20:00, even when her day runs later', async () => {
  const { bookableStarts } = await import('../.tsbuild/cleanerTraits.mjs');
  const late = { sun: { active: true, start: 8, end: 23 } };
  const w = bookableStarts(late, 0, 2, true, { earliest: 0, fallback: { min: 7, max: 20, first: 9 }, cap: 20 });
  assert.equal(w.max, 20);
  const early = { sun: { active: true, start: 8, end: 16 } };
  assert.equal(bookableStarts(early, 0, 2, true, { earliest: 0, fallback: { min: 7, max: 20, first: 9 }, cap: 20 }).max, 14);
  const home = readFileSync(new URL('../app/home.tsx', import.meta.url), 'utf8');
  assert.match(home, /busy: busyWindowsOn\(cleanerSlots \?\? \[\], ymd\(d\)\),\n\s*cap: MAX_BOOKING_HOUR,/);
  assert.match(home, /const POST_LAST_HOUR = 20;/);
});

test('"after you approve" only on a booking still waiting, and no bare "?" for a name', () => {
  const profile = readFileSync(new URL('../app/profile.tsx', import.meta.url), 'utf8');
  // The town-only card: the note is for a pending booking. A confirmed one whose
  // address had not loaded said "the full address appears after you approve".
  assert.match(profile, /\{b\.status === 'pending' && <T style=\{\{ fontSize: 12, color: C\.textMid \}\}>\{t\.addressAfterApproval\}<\/T>\}/);
  const messages = readFileSync(new URL('../app/messages.tsx', import.meta.url), 'utf8');
  // An unknown name reads "משתמש" (defaultUserName), as on the website.
  assert.match(messages, /const shownName = \(n\?: string \| null\) => \(n === undefined \? ' ' : n \|\| \(t as any\)\.defaultUserName \|\| 'משתמש'\)/);
  assert.match(messages, /<T style=\{s\.convName\}>\{shownName\(item\.otherName\)\}<\/T>/);
  assert.doesNotMatch(messages, /<T style=\{s\.convName\}>\{item\.otherName\}<\/T>/);
  const tr = readFileSync(new URL('../lib/translations.ts', import.meta.url), 'utf8');
  const block = tr.slice(tr.indexOf('const DEFAULT_USER_EXTRA'), tr.indexOf('for (const L of Object.keys(DEFAULT_USER_EXTRA))'));
  for (const L of ['he', 'en', 'ru', 'ar', 'fr', 'hi', 'uk']) assert.match(block, new RegExp(`\\b${L}: \\{ defaultUserName: '`));
});

test('the confirm sheet closes once its booking stops waiting', () => {
  // The client cancelled while the provider had "הזמנה חדשה ממתינה לאישורך" open:
  // the sheet stayed, offering "אשר הזמנה" on a cancelled booking (12.12.2026).
  const profile = readFileSync(new URL('../app/profile.tsx', import.meta.url), 'utf8');
  assert.match(profile, /setPendingConfirmBooking\(\(cur: any\) => \{\s*if \(!cur \|\| notTakenYet\(cur\)\) return cur;\s*const live = incomingBks\.find\(\(b: any\) => b\.id === cur\.id\);\s*if \(live && live\.status && live\.status !== 'pending'\) return null;/);
  // And it takes the town the client's screen fills in while it is open
  // (lib/bookingDetails healJobTown) — the rest of the sheet's booking kept.
  assert.match(profile, /if \(live\?\.addrCity && live\.addrCity !== cur\.addrCity\) return \{ \.\.\.cur, addrCity: live\.addrCity \};\s*return cur;\s*\}\);\s*\}, \[incomingBks, cleanerBksState\]\);/);
  // Gone from her list (handed back on another device): closed as well.
  assert.match(profile, /if \(!live && cleanerBksState === 'ready'\) return null;/);
  // The home screen's popup does the same.
  const home = readFileSync(new URL('../app/home.tsx', import.meta.url), 'utf8');
  assert.match(home, /setNewBookingModal\(\(cur: any\) => \(cur && !pendingDocs\.some\(b => b\.id === cur\.id\) \? null : cur\)\)/);
});

test('a waiting job with no town gets it from its own address, on the client screen', () => {
  // Ofek 12.12.2026: a "ניקיון בזמן שלך" card showed no town while the urgent one
  // beside it did — the job was posted before a town was required. And the same
  // job, taken or booked directly, waited for the provider's yes with "—" in the
  // chat where the town goes.
  const lib = readFileSync(new URL('../lib/bookingDetails.ts', import.meta.url), 'utf8');
  const heal = lib.slice(lib.indexOf('export async function healJobTown'), lib.indexOf('export async function migrateOpenJobDetails'));
  // Any job still waiting (on the board or with a provider), only its own client,
  // only when a town is found.
  assert.match(heal, /if \(b\.status !== 'pending'\) return false;/);
  assert.doesNotMatch(heal, /b\.open !== true/);
  assert.match(heal, /if \(!b\.clientUid \|\| b\.clientUid !== auth\.currentUser\?\.uid\) return false;/);
  assert.match(heal, /const town = cityFromAddress\(String\(d\.address \|\| d\.addrStreet \|\| ''\), CITY_COORDS\);/);
  // A listed town only — "משפחת כהן" from an old address is not one (review 12.12.2026).
  assert.match(heal, /if \(!town \|\| !CITY_COORDS\[town\]\) return false;\s*await updateDoc\(doc\(db, 'bookings', b\.id\), \{ addrCity: town \}\);/);
  // And not for a job whose hour has passed.
  assert.match(heal, /if \(!isBoardJobOfferable\(b\)\) return false;/);
  const profile = readFileSync(new URL('../app/profile.tsx', import.meta.url), 'utf8');
  assert.match(profile, /docs\.forEach\(\(b: any\) => \{ void healJobTown\(b\); \}\);/);
  const home = readFileSync(new URL('../app/home.tsx', import.meta.url), 'utf8');
  assert.match(home, /bks\.forEach\(\(b: any\) => \{ void healJobTown\(b\); \}\);/);
});

test('the chat\'s pending bar shows the town and that the address comes after the yes', () => {
  // Ofek 12.12.2026: the approval screen said "the full address and phone appear
  // after you approve"; the same booking's bar in the chat said "—".
  const msgs = readFileSync(new URL('../app/messages.tsx', import.meta.url), 'utf8');
  const bar = msgs.slice(msgs.indexOf("pendingApprovalBar"), msgs.indexOf('onPress={() => decide(true)}'));
  assert.match(bar, /\(t as any\)\.addressAfterApproval \?\? 'הכתובת המלאה והטלפון יופיעו אחרי שתאשר\/י את ההזמנה'/);
  assert.match(bar, /!!b\.addrCity && \(/);
  assert.doesNotMatch(bar, /addressText\(b\.address, trLang\(\)\) : ''\) \|\| b\.addrCity \|\| '—'/);
});

test('the board and the new-booking popup are judged against the clock, not the last snapshot', () => {
  // 12.12.2026: an app left in the background since 10.12 still offered an
  // urgent request from 10.12 16:00 — nothing in Firestore changed to re-judge it.
  const home = readFileSync(new URL('../app/home.tsx', import.meta.url), 'utf8');
  assert.match(home, /\.\.\.openUrgent\.filter\(r => isUrgentRequestLive\(r, at\)\)/);
  assert.match(home, /\.\.\.openBookings\.filter\(b => isBoardJobOfferable\(b, at\)\)/);
  assert.match(home, /return start && start\.getTime\(\) <= nowMs \? null : cur;/);
  const useNow = readFileSync(new URL('../lib/useNow.ts', import.meta.url), 'utf8');
  assert.match(useNow, /AppState\.addEventListener\('change'/);
});

test('"on my way" asks first, and only the yes moves the job and tells the client', () => {
  // Ofek 12.12.2026: the status changed and the push went out on the tap
  // itself; "לא עכשיו" in the dialog after it took nothing back.
  const profile = readFileSync(new URL('../app/profile.tsx', import.meta.url), 'utf8');
  const ask = profile.slice(profile.indexOf('const handleOnWay = '), profile.indexOf('const confirmOnWay = '));
  assert.doesNotMatch(ask, /updateDoc|notify\(/);
  assert.match(ask, /\{ text: trNow\('notNowBtn'\), style: 'cancel' \},\s*\{ text: trNow\('yesOnMyWayBtn'\), onPress: \(\) => \{ void confirmOnWay\(b\); \} \},/);
  const yes = profile.slice(profile.indexOf('const confirmOnWay = '), profile.indexOf('// ─── Cleaner: open chat with client'));
  // Only from "confirmed", read now; one yes at a time (review 12.12.2026).
  assert.match(yes, /if \(onWayBusyRef\.current\) return;\s*onWayBusyRef\.current = true;/);
  // Read and written together, so with no reception nothing looks done (24.12.2026).
  assert.match(yes, /const step = toStatus\(b, \{ status: 'onway', onwayAt: now \}\);\s*const r = await changeBooking\(b\.id, \(live\) => \{/);
  assert.match(yes, /\}, \(\) => \{ told = notify\(\{ event: 'onway', bookingId: b\.id \}\)\.then\([^\n]*\); \}\);\s*if \(r !== 'written'\) return;/);
  assert.doesNotMatch(yes, /updateDoc\(doc\(db, 'bookings'/);
  // Maps and WhatsApp stay, after the yes.
  assert.match(yes, /trNow\('openMapsBtn'\)/);
  assert.match(yes, /trNow\('sendWhatsappBtn'\)/);
  const tr = readFileSync(new URL('../lib/translations.ts', import.meta.url), 'utf8');
  const block = tr.slice(tr.indexOf('const ON_WAY_EXTRA'), tr.indexOf('for (const L of Object.keys(ON_WAY_EXTRA))'));
  for (const L of ['he', 'en', 'ru', 'ar', 'fr', 'hi', 'uk']) assert.match(block, new RegExp(`\\b${L}: \\{ yesOnMyWayBtn: `));
});

test('a town between the house number and a floor or a zip is found, a floor is never a town', () => {
  // Review 12.12.2026: one-line text with a number looked for a town only after
  // the last digit, so "הרצל 5 רמת גן קומה 2" came out with none and the forms
  // refused it; and any text after the number passed for a town nobody listed.
  const known = { 'תל אביב': 1, 'רמת גן': 1, 'חולון': 1, 'חיפה': 1 };
  const cases = [
    ['הרצל 5 רמת גן קומה 2', 'רמת גן'],
    ['הרצל 5 רמת גן דירה 3', 'רמת גן'],
    ['הרצל 5 רמת גן 3', 'רמת גן'],
    ['הרצל 5 תל אביב 6473925', 'תל אביב'],
    ['הרצל 5, תל אביב 6473925', 'תל אביב'],
    ['הרצל 5 רמת גן קומה 2, קומה 2, דירה 3', 'רמת גן'],
    ['הרצל 5 רמת גן, בניין ב', 'רמת גן'],
    ['הרצל 5 קרקע', ''],
    ['הרצל 5 בניין ב', ''],
    ['הרצל 5 בית', ''],
    ['הרצל 5 אב', ''],
    ['הרצל 5 ק"ג', ''],
    ['5 Herzl St', ''],
    ['12 Rothschild Blvd Tel Aviv', ''],
    ['רחוב 5 הרצל', ''],
    // A town the table does not list, after a street, still counts.
    ['הרצל 5 גן נר', 'גן נר'],
    ['Herzl 5 Ramat Gan', 'Ramat Gan'],
    ['הרצל 5 בית שמש', 'בית שמש'],
    // Who or which door is not a town (third review, 12.12.2026).
    ['הרצל 5 משפחת כהן', ''],
    ['הרצל 5 קומה 2 דלת שמאל', ''],
    ['הרצל 5 קומה 2 דירה 3 אצל כהן', ''],
    ['הרצל 5 דירה 3 שכונת הדר', ''],
    // ...but a listed town after those words is still found.
    ['הרצל 5, שכונת הדר חיפה', 'חיפה'],
    ['הרצל 5, אצל משפחת כהן חיפה', 'חיפה'],
    // What a zip code leaves behind is not a town; a zip after the town is not
    // a house number (second review, 12.12.2026).
    ['הרצל 5, מיקוד 5252000', ''],
    ['הרצל 5, ת.ד. 12345', ''],
    ['רמת גן 52520', 'רמת גן'],
    ['הרצל 5, בית א\'', ''],
    ['Rothschild 12 floor', ''],
    ['Rothschild 12 apt 3', ''],
  ];
  for (const [text, want] of cases) assert.equal(cityFromAddress(text, known), want, text);
});

test('home holds its own windows while a gate covers the screen (13.12.2026)', () => {
  // The gates are drawn over the Stack, so home is mounted under them and a
  // Modal opens above them: a new cleaner met the help before "verify your
  // email", and it was marked read. Home now holds it until no gate is up.
  const home = readFileSync(new URL('../app/home.tsx', import.meta.url), 'utf8');
  assert.ok(home.includes("import { useScreenCovered } from '../lib/screenCover';"));
  assert.ok(home.includes('const screenCovered = useScreenCovered();'));
  // The help, and the calendar offer that waits for it.
  assert.ok(home.includes('if (!myRole || screenCovered) return;'));
  assert.ok(home.includes('}, [myRole, screenCovered]);'));
  assert.match(home, /if \(calendarOffered\.current \|\| !helpChecked \|\| boardHelpOpen \|\| showMandatoryReview \|\| screenCovered/);
  // An urgent request waits under the gate and shows once it lets go.
  // The help waits behind a popup already on screen, instead of being marked read unseen.
  // One window at a time, through one queue (iOS drops a Modal presented while
  // another is up or dismissing, and the state left set blocked the rest).
  assert.ok(home.includes('function useWindowQueue('));
  for (const [name, want] of [
    ['urgent', '!!urgentPopupReq && !screenCovered'], ['newBooking', '!!newBookingModal'],
    ['confirmed', '!!confirmedPopup && !wasAnnounced(confirmedPopup.id)'], ['cancelled', '!!cancelledPopup'],
    ['help', 'boardHelpOpen && homeFocused && !screenCovered'], ['review', 'showMandatoryReview && !confirmedPopup && !cancelledPopup'],
    ['rebook', '!!rebookOffer && !booking'],
  ]) {
    assert.ok(home.includes(`['${name}', ${want}],`), name);
    assert.equal(home.split(`visible={shownWindow === '${name}'}`).length - 1, 1, `${name} shows only through the queue`);
    assert.ok(home.includes(`windowShown('${name}')`), `${name} reports when it is on screen`);
  }
  // A confirmation the booking form already showed is not shown again when the
  // form closes, whichever listener heard it first (16.12.2026).
  assert.ok(home.includes('if (confirmedPopup && wasAnnounced(confirmedPopup.id)) setConfirmedPopup(null);'));
  assert.ok(home.includes('}, [confirmedPopup, booking]);'));
  // …waits for home's other sheets, and retries a window iOS refused.
  assert.ok(home.includes('], { hard: !homeFocused || screenCovered, soft: otherSheetUp });'));
  assert.ok(!/otherSheetUp =[^;]*photoViewerOpen/.test(home), 'a photo viewer opened over the profile is no hold');
  assert.ok(home.includes('const held = hold.hard || (hold.soft && !softExpired);'));
  assert.ok(home.includes("['extension', extensionWaits],"));
  assert.ok(home.includes('setTimeout(() => { setActive(null); setSettled(false); }, WINDOW_RETRY_MS);'));
  // The review steps aside for news (Ofek, 7.11.2026).
  assert.ok(home.includes("['review', showMandatoryReview && !confirmedPopup && !cancelledPopup],"));
  // A button closing a window opens the next sheet only once the window has gone (test/windowTurn).
  assert.equal(home.split(/openInTurn\(\(\) => \{[^;]*?setPrebookData\([^;]*; setBookingPreset\(null\); setBooking\(cleaner\);/).length, 3, 'from the offer, and from the past bookings');
  assert.ok(home.includes('openInTurn(openNewPostJob);'));
  // …and is marked read when it shows, not when it is asked for.
  assert.ok(home.includes("onShow={() => { if (myRole) AsyncStorage.setItem(`am-help-seen-${myRole}`, '1')"));
  assert.equal(home.split('am-help-seen-').length - 1, 2, 'the key is read once and written once');
  // An urgent request is not popped under a gate, and one that left the open set is dropped.
  assert.ok(home.includes('if (screenCoveredRef.current) return;'));
  assert.ok(home.includes('setUrgentPopupReq((cur: any) => (cur && !liveUrgentIdsRef.current.has(cur.id) ? null : cur));'));
  // …and checked again after the bookings read, before the window opens.
  assert.equal(home.split('if (!liveUrgentIdsRef.current.has(req.id) || screenCoveredRef.current) continue;').length - 1, 2, 'before and after the read');
  // The system location prompt on arrival, asked once, after the gate.
  assert.ok(home.includes('if (screenCovered || locationAsked.current) return;'));
  // Each gate says when it is up, before its early return.
  for (const [file, name, early] of [
    ['EmailVerifyGate.tsx', "useCoverScreen('email', blocked && !!user);", 'if (!blocked || !user) return null;'],
    ['LocationGate.tsx', "useCoverScreen('location', isCleaner && !granted);", 'if (!isCleaner || granted) return null;'],
    ['VersionGate.tsx', "useCoverScreen('version', outdated);", 'if (!outdated) return null;'],
  ]) {
    const src = readFileSync(new URL(`../lib/${file}`, import.meta.url), 'utf8');
    assert.ok(src.includes("import { useCoverScreen } from './screenCover';"), file);
    assert.ok(src.includes(name), file);
    assert.ok(src.indexOf(name) < src.indexOf(early), `${file}: published before the early return`);
  }
});

test('reschedule: only her working days, only hours that fit her day, the busy ones marked — her own visit not counted', () => {
  // Sunday to Thursday 08:00–16:00. Thursday 31/12/2026.
  const day = { active: true, start: 8, end: 16 };
  const off = { active: false, start: 8, end: 16 };
  const availability = { sun: day, mon: day, tue: day, wed: day, thu: day, fri: off, sat: off };
  const visit = { bookingDate: '2026-12-30', startTime: '10:00', busyFrom: '2026-12-30T08:00:00.000Z' };
  const slots = [
    { date: '2026-12-30', s: 600, e: 780, from: '2026-12-30T08:00:00.000Z' }, // the visit itself
    { date: '2026-12-31', s: 780, e: 900 },                                   // another job 13:00–15:00
  ];
  const days = rescheduleDays({ availability, availabilitySet: true, hours: 3, slots: slotsExcept(slots, [visit]), today: '2026-12-29', nowMinutes: 9 * 60, days: 5 });
  assert.deepEqual(days.map((d) => d.date), ['2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02']);
  // Friday and Saturday: listed, not working, no hours.
  assert.equal(days[3].works, false); assert.deepEqual(days[3].hours, []);
  // Wednesday: 08:00 to 13:00 (3 hours end by 16:00), none busy — her own visit left out.
  const wed = days[1];
  assert.equal(wed.hours[0].time, '08:00'); assert.equal(wed.hours.at(-1).time, '13:00');
  assert.ok(wed.hours.every((h) => !h.busy));
  // Thursday: 11:00–14:00 overlaps 13:00–15:00, 10:00–13:00 does not.
  const thu = Object.fromEntries(days[2].hours.map((h) => [h.time, h.busy]));
  assert.equal(thu['10:00'], false); assert.equal(thu['10:30'], true); assert.equal(thu['13:00'], true);
  // Today: from an hour after now on (09:00 → 10:00).
  assert.equal(days[0].hours[0].time, '10:00');
  assert.deepEqual(firstFree(days), { date: '2026-12-29', time: '10:00' });
  // A private block of hers from the visit's own minute stays when the visit
  // goes: its other hours read as free, and a cleaning landed inside it (23.12.2026).
  const block = { date: '2026-12-30', s: 600, e: 960, p: 1 };
  assert.deepEqual(slotsExcept([...slots, block], [visit]), [slots[1], block]);
  const held = rescheduleDays({ availability, availabilitySet: true, hours: 3, slots: slotsExcept([...slots, block], [visit]), today: '2026-12-29', nowMinutes: 9 * 60, days: 5 })[1];
  assert.ok(held.hours.every((h) => h.busy), JSON.stringify(held.hours));
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
});

test('reschedule: a later visit of a "from now on" move on a day or an hour she does not work stays where it was', () => {
  const day = { active: true, start: 8, end: 16 };
  const off = { active: false, start: 8, end: 16 };
  const availability = { sun: day, mon: day, tue: day, wed: day, thu: day, fri: off, sat: off };
  assert.equal(withinWorkingHours(availability, true, '2026-12-31', '09:00', 3), true);   // Thursday, inside
  assert.equal(withinWorkingHours(availability, true, '2026-12-31', '13:00', 3), true);   // ends 16:00 exactly
  assert.equal(withinWorkingHours(availability, true, '2026-12-31', '13:30', 3), false);  // ends after 16:00
  assert.equal(withinWorkingHours(availability, true, '2026-12-31', '07:30', 3), false);  // before her day
  assert.equal(withinWorkingHours(availability, true, '2027-01-01', '09:00', 3), false);  // Friday: off
  // Never set her hours: the general range, 07:00 to 20:00.
  assert.equal(withinWorkingHours({}, false, '2027-01-01', '07:00', 2), true);
  assert.equal(withinWorkingHours({}, false, '2027-01-01', '20:30', 2), false);
  // Set every day off on purpose: nothing.
  assert.equal(withinWorkingHours({ sun: off }, true, '2027-01-03', '10:00', 2), false);
  assert.equal(withinWorkingHours(availability, true, 'bad', '10:00', 2), false);
});

test('reschedule: "from now on" — a visit that stays keeps its old hour, and another one is not moved onto it', () => {
  // Weekly, 10:00 for 3 hours. Visit 1 (30/12) to 6/1 at 11:00; visit 2 (6/1) would go to 13/1,
  // where she is busy from 13:30 — so visit 2 stays on 6/1 10:00–13:00, and visit 1 cannot land at 11:00 there.
  const moving = [
    { id: 's1', date: '2027-01-06', oldDate: '2026-12-30', oldTime: '10:00' },
    { id: 's2', date: '2027-01-13', oldDate: '2027-01-06', oldTime: '10:00' },
    { id: 's3', date: '2027-01-20', oldDate: '2027-01-13', oldTime: '10:00' },
  ];
  const busy = [{ date: '2027-01-13', s: 13 * 60 + 30, e: 15 * 60 + 30 }];
  assert.deepEqual([...forwardKeeps(moving, '11:00', 3, busy)].sort(), ['s1', 's2']);
  // One week on at the same hour with nothing in the way: everything moves.
  assert.deepEqual([...forwardKeeps(moving, '10:00', 3, [])], []);
  // A chain: visit 3 stays (busy 20/1), its old hour 13/1 10:00 blocks visit 2's new one, and so on back.
  const chain = forwardKeeps(moving, '10:00', 3, [{ date: '2027-01-20', s: 0, e: 1440 }]);
  assert.deepEqual([...chain].sort(), ['s1', 's2', 's3']);
});

test('a series visit and a job past midnight: one line of minutes across the days, not the date alone', () => {
  // Her job on 5/1 from 20:00 for twelve hours, stored under 5/1 with its end past 1440 (busySlotOf).
  const night = [{ date: '2027-01-05', s: 20 * 60, e: 32 * 60 }];
  // A visit on 6/1 at 07:00 is inside it (until 08:00); at 08:00 it is not.
  assert.deepEqual([...seriesClashes(['2027-01-06'], '07:00', 2, night)], ['2027-01-06']);
  assert.deepEqual([...seriesClashes(['2027-01-06'], '08:00', 2, night)], []);
  // A visit that itself runs past midnight meets her job the next morning.
  assert.deepEqual([...seriesClashes(['2027-01-12'], '20:00', 12, [{ date: '2027-01-13', s: 7 * 60, e: 9 * 60 }])], ['2027-01-12']);
  // Across the turn of the year, and only the date it touches.
  assert.deepEqual([...seriesClashes(['2026-12-31', '2027-01-01', '2027-01-02'], '06:00', 3, [{ date: '2026-12-31', s: 22 * 60, e: 31 * 60 }])], ['2027-01-01']);
  // Within one day, as before; a date that cannot be read is matched with its own alone.
  assert.deepEqual([...seriesClashes(['2027-01-06'], '10:00', 3, [{ date: '2027-01-06', s: 12 * 60, e: 14 * 60 }])], ['2027-01-06']);
  assert.deepEqual([...seriesClashes(['2027-01-06'], '10:00', 3, [{ date: '2027-01-07', s: 0, e: 600 }])], []);
  assert.deepEqual([...seriesClashes(['bad'], '10:00', 3, [{ date: 'bad', s: 600, e: 700 }, { date: '2027-01-06', s: 600, e: 700 }])], ['bad']);
});

test('reschedule: a provider who never set her hours gets the general range, and a day with nothing free offers nothing', () => {
  const days = rescheduleDays({ availability: {}, availabilitySet: false, hours: 2, slots: [{ date: '2027-01-04', s: 0, e: 1440 }], today: '2027-01-03', nowMinutes: 23 * 60, days: 2 });
  // Late tonight: nothing left today, so today is not listed at all.
  assert.deepEqual(days.map((d) => d.date), ['2027-01-04']);
  // The booking form's general range: starts 07:00 to 20:00.
  assert.equal(days[0].hours[0].time, '07:00'); assert.equal(days[0].hours.at(-1).time, '20:00');
  assert.ok(days[0].hours.every((h) => h.busy));
  assert.equal(firstFree(days), null);
});

// Seen in Russian, 20.12.2026: a warning that opened with the cleaner's Hebrew
// name was laid out right to left, its words in the wrong order.
test('a sentence opening with a name in the other script keeps the screen\'s direction', () => {
  try {
    setTrLang('ru');
    assert.equal(pinDirection('13/1: מנקה занят(а)'), '\u200E13/1: מנקה занят(а)');
    assert.equal(pinDirection('Отправить · מנקה'), 'Отправить · מנקה');
    assert.equal(pinDirection('10:00–13:00'), '10:00–13:00');
    assert.ok(trNow('rsSkip', { dates: '13/1', name: 'מנקה' }).startsWith('\u200E'));
    assert.equal(trNow('rsSkip', { dates: '13/1', name: 'Анна' })[0], '1');
    setTrLang('he');
    assert.equal(pinDirection('John כבר תפוס'), '\u200FJohn כבר תפוס');
    assert.equal(pinDirection('דנה כבר תפוסה'), 'דנה כבר תפוסה');
  } finally { setTrLang('he'); }
});

// The one-page reschedule sheet (Ofek, 20.12.2026): its words in every language.
test('the reschedule sheet has its words in all seven languages', () => {
  try {
    for (const L of ['he', 'en', 'ru', 'ar', 'fr', 'hi', 'uk']) {
      setTrLang(L);
      for (const k of ['rsBtn', 'rsWhichVisit', 'rsThisVisit', 'rsFwdWeekly', 'rsFwdMonthly', 'rsNewDay', 'rsNewHour', 'rsSameTime', 'rsNoFree', 'rsTaken', 'rsCounter']) {
        const said = trNow(k);
        assert.notEqual(said, k, `${L} ${k}`);
        if (L !== 'he') assert.doesNotMatch(said, /[\u0590-\u05FF]/, `${L} ${k} is in Hebrew`);
      }
      // An offer of another time (20.12.2026): who it is from and what was asked for.
      for (const k of ['rsSendFor', 'rsTheyAsked', 'rsOffers', 'rsYouAsked', 'rsSameAsked']) {
        const said = trNow(k, { name: 'Dana', when: '24/12' });
        assert.ok(said.includes(k === 'rsYouAsked' ? '24/12' : 'Dana'), `${L} ${k}`);
        if (L !== 'he') assert.doesNotMatch(said, /[\u0590-\u05FF]/, `${L} ${k} is in Hebrew`);
      }
      assert.ok(trNow('rsTheyAsked', { name: 'Dana', when: '24/12' }).includes('24/12'), L);
    }
  } finally { setTrLang('he'); }
});

// ── A client's list and map, the screen's own lines (24.12.2026) ─────────────
const HOME_SRC = readFileSync(new URL('../app/home.tsx', import.meta.url), 'utf8');
const EILAT = { lat: 29.5577, lng: 34.9519 };
const HAIFA_AT = { lat: 32.794, lng: 34.9896 };
/** The part that puts a list in order, as the screen has it; `o` replaces what it reads. */
function inOrder(o) {
  const lines = cut(HOME_SRC, '    const nearHim = ', '    filtered = [...filtered].sort(', 'the order of the list');
  const has = { searchPlace: null, filterQ: '', userCoords: null, orderFrom: null, whenNoHours: new Set(), whenOn: false, whenPick: null, whenTodayYmd: '2027-01-01', myRole: 'client', cancelledWins: [], searchTextHit: new Set(),
    ALL_CLEANERS: o.filtered, NEARBY_KM: 30, isRegionGuess, getDistanceKm, compareCleaners, holdOff, holdReach, servesPlace, asSearchable: (c) => c,
    distKm: (a, b) => getDistanceKm(a.lat, a.lng, b.lat, b.lng), freeMeetsCancelled: (free) => !!free, ...o };
  return new Function(...Object.keys(has), `${ts.transpile(lines, { target: ts.ScriptTarget.ES2022 })}\nreturn [...filtered].sort((x, y) => compareCleaners(key.get(x), key.get(y)));`)(...Object.values(has)).map((c) => c.id);
}
/** Whether every one of `a` stands before every one of `b`, in a hundred entries. */
const always = (o, a, b) => { for (let i = 0; i < 100; i += 1) { newEntry(); const got = inOrder(o); if (Math.max(...a.map((id) => got.indexOf(id))) > Math.min(...b.map((id) => got.indexOf(id)))) return false; } return true; };

test('a client\'s list: whoever reaches him first, and the nearest is not first for being near', () => {
  const filtered = [
    { id: 'haifa', lat: 32.8, lng: 34.99, maxDistance: 10, available: true, rating: 5, reviewCount: 90, level: 'gold' },
    { id: 'hadera', lat: 32.434, lng: 34.9197, maxDistance: 50, available: true },   // 40 km from Haifa, and travels to it
    { id: 'eilat', lat: 29.7, lng: 34.95, maxDistance: 30, available: true },
  ];
  const haifa = { filtered, orderFrom: HAIFA_AT };
  assert.ok(always(haifa, ['haifa', 'hadera'], ['eilat']));
  assert.ok(!always(haifa, ['haifa'], ['hadera']), 'the gold one next to him is not always the first');
  assert.ok(!always({ filtered }, ['haifa'], ['eilat']) && !always({ filtered }, ['eilat'], ['haifa']), 'no place: one group');
  // A place that was searched, or a town in the filter: the list holds only who reaches it.
  assert.ok(!always({ ...haifa, searchPlace: EILAT }, ['haifa'], ['eilat']));
  assert.ok(!always({ ...haifa, filterQ: 'אילת' }, ['haifa'], ['eilat']));
  // Switched off: after all who can be booked, reaching him or not.
  assert.ok(always({ ...haifa, filtered: [{ ...filtered[0], availableFlag: false, available: false }, filtered[2]] }, ['eilat'], ['haifa']));
  // …but for another day that is chosen: her switch says nothing of it (1.1.2027).
  const offThere = { ...haifa, filtered: [{ ...filtered[0], availableFlag: false, available: false }, filtered[2]], whenOn: true };
  assert.ok(always({ ...offThere, whenPick: { ymd: '2027-01-01' } }, ['eilat'], ['haifa']));
  assert.ok(always({ ...offThere, whenPick: { ymd: '2027-01-02' } }, ['haifa'], ['eilat']));
  // In the middle of a job: she keeps her place, she can be booked for later.
  assert.ok(!always({ filtered: [{ ...filtered[0], availableFlag: true, available: false }, filtered[1]] }, ['hadera'], ['haifa']));
  // A name that was typed first; with a day chosen, whoever set no hours last.
  assert.ok(always({ ...haifa, searchTextHit: new Set([filtered[2]]) }, ['eilat'], ['haifa', 'hadera']));
  assert.ok(always({ filtered, whenNoHours: new Set([filtered[0]]) }, ['hadera', 'eilat'], ['haifa']));
});

test('an entry of the app: its start, and coming back after half an hour; the first list waits a moment for where he is', (ctx) => {
  ctx.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1_000_000_000 });
  const min = (n) => ctx.mock.timers.tick(n * 60_000);
  const { hooks, flush } = miniReact();
  let app;
  const { useEntry } = loadLib('lib/useEntry.ts', { react: hooks, 'react-native': { AppState: { addEventListener: (_, f) => { app = f; } } }, './displayOrder': displayOrder });
  const lines = ts.transpile(cut(HOME_SRC, '  const coordsNow = useRef<', '[userCoords, visitor]);\n', 'the entry')
    + cut(HOME_SRC, '  const orderFrom = visitor ?', '  }, [orderWaits, screenCovered, orderFound]);\n', 'the wait for the place'), { target: ts.ScriptTarget.ES2022 });
  const tops = [];
  const has = { visitor: false, myRole: 'client', screenCovered: false, userCoords: null };
  const draw = () => flush(() => new Function(...Object.keys(has), 'useRef', 'useCallback', 'useEffect', 'useEntry', 'fixPlace', 'PLACE_WAIT_MS', 'flatListRef', `${lines}\nreturn { orderFrom, orderWaits, orderFound, orderMoved };`)(
    ...Object.values(has), hooks.useRef, hooks.useCallback, hooks.useEffect, useEntry, displayOrder.fixPlace, displayOrder.PLACE_WAIT_MS, { current: { scrollToOffset: (o) => tops.push(o.offset) } }));
  newEntry();
  const entry = displayOrder.entryId();
  assert.equal(draw().orderWaits, true, 'not the wrong order first');
  ctx.mock.timers.tick(2400);
  assert.equal(draw().orderWaits, true);
  ctx.mock.timers.tick(200);
  assert.deepEqual([draw().orderWaits, draw().orderFrom], [false, null], 'no answer: one group');
  has.userCoords = HAIFA_AT;
  draw().orderFound(HAIFA_AT);
  assert.equal(draw().orderFrom, null, 'an answer after that moves nobody');
  draw().orderMoved(HAIFA_AT);
  assert.deepEqual(draw().orderFrom, HAIFA_AT, 'the location button does');
  // A permission window, a call of ten minutes, and the clock running with the app in front: the same entry.
  app('inactive'); min(40); app('active');
  app('background'); min(29); app('inactive'); app('active');
  min(300); app('inactive'); app('active');
  draw();
  assert.deepEqual([displayOrder.entryId(), tops], [entry, []]);
  has.userCoords = EILAT;
  draw();
  app('background'); min(31); app('active');
  assert.deepEqual(draw().orderFrom, EILAT, 'where he is is known: no wait');
  assert.deepEqual([displayOrder.entryId(), tops], [entry + 1, [0]], 'and the list starts from its top');
  // A visitor, and a provider, never wait.
  newEntry();
  for (const o of [{ visitor: true }, { visitor: false, myRole: 'cleaner' }]) assert.equal((Object.assign(has, o), draw()).orderWaits, false);
  // While it waits, the circle stands in the place of the list.
  assert.match(HOME_SRC, /data=\{myRole === 'cleaner' \? jobBoard : orderWaits \? \[\] : filtered\}/);
  assert.match(HOME_SRC, /: orderWaits \|\| \(visitor && pub\.loading && pub\.cleaners\.length === 0\)\n\s+\? <ActivityIndicator/);
});

test('room for the cleaning that was called off: near his own home, whatever he looks at now', () => {
  const filtered = [
    { id: 'haifa', lat: 32.8, lng: 34.99, available: true, freeActive: [1] },
    { id: 'north of him', lat: 29.7, lng: 34.95, available: true, freeActive: [1] },
    { id: 'beside him', lat: 29.56, lng: 34.95, available: false, freeActive: [1] },
    { id: 'hadera', lat: 32.434, lng: 34.9197, available: true },
  ];
  const o = { filtered, userCoords: EILAT, cancelledWins: [1] };
  assert.ok(always(o, ['beside him', 'north of him'], ['haifa', 'hadera']));
  assert.ok(always({ ...o, searchPlace: HAIFA_AT }, ['beside him', 'north of him'], ['haifa', 'hadera']));
  assert.ok(!always({ ...o, whenOn: true }, ['north of him'], ['haifa']), 'another day was chosen');
  // Placed only by the middle of her region: that is no place, and no rescue.
  const guess = { id: 'somewhere', ...getCoordsForCleaner({ region: 'haifa' }), available: true, freeActive: [1] };
  assert.ok(isRegionGuess(guess));
  assert.ok(!always({ filtered: [guess, filtered[3]], userCoords: { lat: guess.lat, lng: guess.lng }, cancelledWins: [1] }, ['somewhere'], ['hadera']));
  assert.ok(always({ filtered: [{ ...guess, lat: guess.lat + 0.05 }, filtered[3]], userCoords: { lat: guess.lat, lng: guess.lng }, cancelledWins: [1] }, ['somewhere'], ['hadera']));
});

test('a town the table does not list is asked for when the list came out empty, once, after a pause', async () => {
  const lines = ts.transpile(cut(HOME_SRC, '  const townsAsked = ', '  }, [townsAsked]);\n', 'the look for a town'), { target: ts.ScriptTarget.ES2022 });
  const run = (o) => {
    const { hooks, flush } = miniReact();
    const asked = [], waits = [], moved = [];
    const has = { myRole: 'client', whenLate: false, filtered: [], ALL_CLEANERS: [{}], searchPlace: null, nameHit: false, notPlace: '', searchQ: '', filterPlace: null, filterQ: '', MAP_HEADERS: { 'User-Agent': 'x' }, ...o };
    const screen = () => new Function(...Object.keys(has), 'useEffect', 'findTownPoint', 'setTownsIn', 'mapRef', 'setTimeout', 'clearTimeout', lines)(
      ...Object.values(has), hooks.useEffect, async (name, headers) => { asked.push([name, headers]); return o.found ?? null; }, (f) => { has.townsIn = f(0); },
      { current: { animateToRegion: (r) => moved.push(r.latitude) } }, (f, ms) => { waits.push([f, ms]); return waits.length - 1; }, (i) => { waits[i] = null; });
    return { has, asked, moved, waits, draw: () => flush(screen), pause: async () => { for (const w of waits.splice(0)) w?.[0](); await new Promise((r) => setImmediate(r)); } };
  };
  const it = run({ searchQ: 'מושב כרמיה', found: { lat: 31.6, lng: 34.54 } });
  it.draw();
  assert.deepEqual(it.asked, [], 'not on the keystroke');
  await it.pause();
  assert.deepEqual(it.asked, [['מושב כרמיה', { 'User-Agent': 'x' }]]);
  assert.deepEqual([it.has.townsIn, it.moved], [1, [31.6]], 'the list is made anew, and the map goes there');
  // Typed on before the pause was over: the first is not asked for.
  const on = run({ searchQ: 'מושב כר' });
  on.draw(); on.has.searchQ = 'מושב כרמיה'; on.draw();
  await on.pause();
  assert.deepEqual(on.asked.map((x) => x[0]), ['מושב כרמיה']);
  assert.deepEqual([on.has.townsIn, on.moved], [undefined, []], 'not found: the empty list and its reasons stay');
  for (const [why, o] of [['somebody is on the list', { filtered: [{}] }], ['a town that is known', { searchPlace: HAIFA_AT }], ['a provider by that name', { nameHit: true }], ['a service that was picked', { notPlace: 'כרמיה' }],
    ['the providers are not here yet', { ALL_CLEANERS: [] }], ['her own board', { myRole: 'cleaner' }]]) {
    const no = run({ searchQ: 'כרמיה', ...o });
    no.draw(); await no.pause();
    assert.deepEqual(no.asked, [], why);
  }
  // Used where the table's town is, in the search and in the filter; never over a provider's name.
  assert.match(HOME_SRC, /const searchPlace = searchQ === notPlace \? null : searchPlaceOf\(searchQ, lang, cityNameOf, !nameHit\) \?\? \(nameHit \? null : townPoint\(searchQ\)\);/);
  assert.match(HOME_SRC, /const filterPlace = filterQ \? resolvePlace\(filterQ, CITY_COORDS, cityNameOf, true\) \?\? townPoint\(filterQ\) : null;\s+if \(filterQ\) filtered = searchCleaners\(filtered, filterQ, filterPlace,/);
});

test('the job board is measured, and its pins stand, by the town that was found', () => {
  const board = cut(HOME_SRC, '  const boardJobs = ', '  const pickJob = ', 'the board');
  assert.match(board, /const placeOf = React\.useMemo\(\(\) => \{ void townsIn; void townsFound; return \(j: any\) => jobPoint\(j, getJobCoords\); \}, \[townsIn, townsFound\]\);/);
  assert.match(board, /const c = placeOf\(j\);[^\n]*\n\s+if \(!c\) return \{ \.\.\.j, _distKm: null, _city \};/);
  assert.match(board, /boardDay, nowMs, placeOf, askedJob\]\);/, 'made anew when a town is found');
  assert.equal(HOME_SRC.match(/spreadStacked\(jobBoard(?:Ref\.current)?, placeOf\)/g)?.length, 2, 'the pins, and the way to one');
});

test('the towns of the jobs on a board are asked for once, by the app\'s name, and it is made anew as one is found', async () => {
  const { hooks, flush } = miniReact();
  const asked = [];
  let answer = null;
  const { useTownsFound, MAP_HEADERS } = loadLib('lib/useTownsFound.ts', {
    react: { ...hooks, useMemo: (f) => f() }, './jobUtils': { getJobCoords: 'listed' },
    './townPoints': { townsToFind: (jobs, listed) => { assert.equal(listed, 'listed'); return jobs.join('\n'); }, findTownPoint: async (town, headers) => { asked.push([town, headers]); return answer; } },
  });
  let jobs = [];
  const draw = () => flush(() => useTownsFound(jobs));
  const settle = () => new Promise((r) => setImmediate(r));
  assert.deepEqual([draw(), asked], [0, []], 'an empty board asks nothing');
  jobs = ['כרמיה', 'שדה חדש']; draw(); await settle();
  assert.deepEqual(asked, [['כרמיה', MAP_HEADERS], ['שדה חדש', MAP_HEADERS]]);
  assert.match(MAP_HEADERS['User-Agent'], /A&M/);
  assert.equal(draw(), 0, 'not found: as before');
  assert.equal(asked.length, 2, 'the same towns are not asked for again');
  answer = { lat: 31.6, lng: 34.54 };
  jobs = ['כרמיה']; draw(); await settle();
  assert.equal(draw(), 1);
  // The board, and the urgent requests of her bookings page, which are the board's.
  assert.match(HOME_SRC, /const townsFound = useTownsFound\(boardJobs\);/);
  const page = readFileSync(new URL('../app/profile.tsx', import.meta.url), 'utf8');
  assert.match(page, /const townsFound = useTownsFound\(urgentRequests\);/);
  assert.match(page, /\[urgentRequests, myPlaces, cleanerBksState, incomingBks, townsFound\],/);
});

test('providers of one town get a pin each, for everybody, and the map goes to the pin', () => {
  const lines = ts.transpile(cut(HOME_SRC, '  const pins: any[] = ', '  }, [selected, realCleaners, visitor, pub.cleaners]);\n', 'the pins'), { target: ts.ScriptTarget.ES2022 });
  const town = ['a', 'b', 'c'].map((id) => ({ id, ...HAIFA_AT }));
  for (const [visitor, myRole] of [[false, 'client'], [true, null]]) {
    const { hooks, flush } = miniReact();
    const went = [];
    const has = { mapFiltered: [...town, { id: 'nowhere' }], myRole, visitor, selected: 'b', spreadStacked, useRef: hooks.useRef, useEffect: hooks.useEffect,
      mapRef: { current: { animateToRegion: (r) => went.push([r.latitude, r.longitude]) } }, pub: { cleaners: visitor ? town : [] }, CLEANERS: [], realCleaners: visitor ? [] : town };
    const pins = flush(() => new Function(...Object.keys(has), `${lines}\nreturn pins;`)(...Object.values(has)));
    assert.deepEqual(pins.map((p) => p.id), ['a', 'b', 'c']);
    assert.equal(new Set(pins.map((p) => `${p.lat},${p.lng}`)).size, 3, visitor ? 'a visitor' : 'signed in');
    assert.deepEqual(went, [[pins[1].lat, pins[1].lng]], 'to her pin, not to the middle of the town');
    assert.deepEqual([town[1].lat, town[1].lng], [HAIFA_AT.lat, HAIFA_AT.lng], 'and she stays where she is');
  }
  assert.match(HOME_SRC, /return pins\.filter\(\(c: any\) =>/, 'the map draws these');
});

// ── Screen readers, the keyboard and Android's Back (24.12.2026) ─────────────
/** Every opening tag `<name …>` in the app's screens and windows, with where it is. */
const openings = (name) => ['app', 'lib'].flatMap((dir) => readdirSync(new URL(`../${dir}/`, import.meta.url)).filter((f) => f.endsWith('.tsx')).flatMap((f) => {
  const src = readFileSync(new URL(`../${dir}/${f}`, import.meta.url), 'utf8');
  return [...src.matchAll(new RegExp(`<${name}\\b`, 'g'))].map((m) => {
    let i = m.index; let d = 0;
    for (; ; i += 1) { if (src[i] === '{') d += 1; else if (src[i] === '}') d -= 1; else if (src[i] === '>' && d === 0 && src[i - 1] !== '=') break; }
    return { tag: src.slice(m.index, i), at: `${dir}/${f}:${src.slice(0, m.index).split('\n').length}` };
  });
}));

test('every field says its name to a screen reader, also once something is typed in it', () => {
  const fields = openings('TextInput');
  assert.ok(fields.length > 40, String(fields.length));
  assert.deepEqual(fields.filter((x) => !/accessibilityLabel=/.test(x.tag)).map((x) => x.at), []);
  // The name is not one more example: "3" and "05X" say nothing. (The management's screens are in Hebrew alone.)
  assert.deepEqual(fields.filter((x) => /accessibilityLabel="/.test(x.tag) && !/admin/i.test(x.at)).map((x) => x.at), []);
});

test("Android's Back closes every window: one without it held whoever opened it", () => {
  const windows = openings('Modal');
  assert.ok(windows.length > 20, String(windows.length));
  assert.deepEqual(windows.filter((x) => !/onRequestClose=/.test(x.tag)).map((x) => x.at), []);
});

test('iPhone: the long forms bring the field being written above the keyboard, by one way and never by two', () => {
  const read = (f) => readFileSync(new URL(`../app/${f}`, import.meta.url), 'utf8');
  const scrolls = openings('ScrollView').filter((x) => /automaticallyAdjustKeyboardInsets/.test(x.tag));
  assert.deepEqual(scrolls.map((x) => x.at.split(':')[0]).sort(), ['app/home.tsx', 'app/home.tsx', 'app/home.tsx', 'app/home.tsx', 'app/profile.tsx', 'app/profile.tsx', 'app/register.tsx'], 'the booking, its two windows with a chat, the profile, the sign-up and the two reports');
  for (const x of scrolls) assert.match(x.tag, /keyboardShouldPersistTaps="handled"/, x.at);
  // The view around such a scroll leaves an iPhone alone; Android's is as it was.
  for (const f of ['home.tsx', 'profile.tsx', 'register.tsx']) {
    const src = read(f);
    for (const m of src.matchAll(/automaticallyAdjustKeyboardInsets/g)) {
      const before = src.slice(0, m.index);
      const around = [...before.matchAll(/<\/?KeyboardAvoidingView[^\n]*/g)].at(-1)?.[0] ?? '';
      if (around.startsWith('<K')) assert.match(around, /behavior=\{Platform\.OS === 'ios' \? undefined : 'padding'\}/, f);
    }
  }
  assert.doesNotMatch(read('register.tsx'), /<KeyboardAvoidingView/);
  // The urgent form keeps the view, for the button under it: its notes are scrolled to their place.
  const home = read('home.tsx');
  assert.match(home, /onLayout=\{e => \{ urgentNotesYRef\.current = e\.nativeEvent\.layout\.y; \}\}/);
  assert.match(home, /setUrgentNotes\(limitWords\([^\n]*\n[^\n]*\n\s*onFocus=\{\(\) => setTimeout\(\(\) => urgentScrollRef\.current\?\.scrollTo\(\{ y: Math\.max\(0, urgentNotesYRef\.current - 8\)/);
});

// One moment without a connection, and her initials stood for her photo until the app was closed.
test('a photo that was not reached is asked for again; one that is not there is not', async () => {
  let answer; let asked = 0;
  const { fetchAvatar } = loadLib('lib/photos.ts', new Proxy({
    'firebase/firestore': { doc: (_db, _c, id) => id, getDoc: async () => { asked += 1; return answer(); }, setDoc: async () => {}, deleteDoc: async () => {} },
  }, { has: () => true, get: (o, k) => o[k] ?? {} }));
  answer = () => { throw new Error('offline'); };
  assert.equal(await fetchAvatar('k1'), '');
  answer = () => ({ exists: () => true, data: () => ({ dataUrl: 'data:image/jpeg;base64,AA' }) });
  assert.equal(await fetchAvatar('k1'), 'data:image/jpeg;base64,AA');
  assert.equal(await fetchAvatar('k1'), 'data:image/jpeg;base64,AA');
  assert.equal(asked, 2, 'and the answer is kept');
  answer = () => ({ exists: () => false });
  assert.deepEqual([await fetchAvatar('k2'), await fetchAvatar('k2'), asked], ['', '', 3]);
});

test('the lines under the search box: towns, providers and services, each kind with its place kept', () => {
  const known = Object.fromEntries(['חיפה', 'חולון', 'חדרה', 'חריש', 'חצור', 'חורפיש', 'חספין', 'עומר'].map((c) => [c, HAIFA_AT]));
  const has = (text, o) => searchHints(text, { known, ...o }).map((h) => `${h.kind} ${h.label}`);
  const names = ['נחמה', 'חנה', 'רחל', 'חיים', 'חגית'], services = ['ניקיון רגיל', 'חלונות', 'ניקוי חלונות', 'חדר מדרגות', 'מחסן'];
  // One letter and seven towns: there is still room for a person and for a service.
  const all = has('ח', { names, services });
  assert.deepEqual(all.slice(2), ['name חנה', 'name חיים', 'name חגית', 'service חלונות', 'service ניקוי חלונות', 'service חדר מדרגות'], 'who starts with it first, in the order they were given');
  assert.equal(all.length, 8);
  assert.ok(all.slice(0, 2).every((x) => x.startsWith('town ')));
  assert.equal(has('ח', {}).length, 6, 'towns alone: six');
  assert.deepEqual(has('ח', { services }).filter((x) => x.startsWith('name')), [], 'nobody is named unless names were given');
  // The names come as they were given, whoever that puts first.
  assert.deepEqual(has('חגית', { names: ['חגית ב', 'חגית א'] }), ['name חגית ב', 'name חגית א']);
  // In the screen's language, found by either name.
  const en = { known, services, serviceName: (x) => ({ חלונות: 'Windows' })[x] ?? '', townName: (c) => ({ חיפה: 'Haifa' })[c] ?? c };
  assert.deepEqual(searchHints('wind', en), [{ kind: 'service', key: 'חלונות', label: 'Windows' }]);
  assert.deepEqual(searchHints('haif', en), [{ kind: 'town', key: 'חיפה', label: 'Haifa' }]);
  // A town of a provider that the table does not hold; the same label once.
  assert.deepEqual(has('כרמ', { unlisted: ['כרמיה', 'כרמיה'] }), ['town כרמיה']);
  // The very text typed, alone, is not offered; a name that is also a town is asked which.
  assert.deepEqual(has('חגית', { names }), []);
  assert.deepEqual(has('עומר', { names: ['עומר'] }), ['town עומר', 'name עומר']);
  // A person called איילת is not every town spelled nearly so.
  assert.deepEqual(has('איילת', { names: ['אילת כהן', 'איילת לוי'] }), ['name איילת לוי']);
  assert.deepEqual(has('  ', { names, services }), []);
});

test('the map goes to the town that was typed, whoever stands first on the list, and nowhere for a person\'s name', () => {
  const RAMAT_YISHAI = { city: 'רמת ישי', lat: 32.7, lng: 35.17 }, PARDES = { city: 'פרדס חנה-כרכור', lat: 32.471, lng: 34.968 };
  const ramat = resolvePlace('רמת', CITY_COORDS);
  assert.equal(ramat.city, 'רמת גן');
  const at = { lat: ramat.lat, lng: ramat.lng };
  for (const list of [[], [RAMAT_YISHAI], [PARDES, RAMAT_YISHAI]]) assert.deepEqual(mapGoesTo('רמת', ramat, false, list), at);
  assert.deepEqual(mapGoesTo('עומר', ramat, true, []), at, 'a name that is a town\'s in full: the town the list shows as well');
  assert.equal(mapGoesTo('חנה', null, true, [PARDES]), null, 'חנה is on the list: the map stays');
  // A town the table does not hold: whoever lives there says where it is.
  const village = { city: 'מושב כרמיה', lat: 31.6, lng: 34.54 };
  assert.deepEqual(mapGoesTo('כרמיה', null, false, [PARDES, village]), { lat: 31.6, lng: 34.54 });
  assert.deepEqual(mapGoesTo('karm', null, false, [village], () => 'Karmia'), { lat: 31.6, lng: 34.54 });
  assert.equal(mapGoesTo('כ', null, false, [village]), null);
  assert.equal(mapGoesTo('כרמיה', null, false, [{ city: 'כרמיה' }]), null);
  assert.match(HOME_SRC, /const at = mapGoesTo\(search, searchPlace, nameHit \|\| searchQ === notPlace, filtered, c => cityOf\(t, c\)\);/);
});

test('the search box: a client is offered providers in the shuffled order of the entry, a provider nobody; what was picked as a person is no town', () => {
  const lines = ts.transpile(cut(HOME_SRC, '    const shuffled = myRole', '    setSearchSugg(combined);\n', 'the lines under the box'), { target: ts.ScriptTarget.ES2022 });
  const people = Array.from({ length: 9 }, (_, i) => ({ id: `p${i}`, name: `חן ${i}`, city: i ? 'חיפה' : 'מושב חן', types: ['חלונות'] }));
  const offered = (text, o = {}) => {
    let got;
    const has = { text, myRole: 'client', ALL_CLEANERS: people, rotationRank: displayOrder.rotationRank, searchHints, CITY_COORDS: { חיפה: HAIFA_AT, חדרה: EILAT }, townShown: (c) => c, ALL_SERVICE_TYPES: [{ key: 'חלונות' }, { key: 'ניקיון רגיל' }],
      cityOf: (_, c) => c, t: { types: { 'ניקיון רגיל': 'Regular' } }, setSearchSugg: (x) => { got = x; }, ...o };
    new Function(...Object.keys(has), lines)(...Object.values(has));
    return got.map((x) => `${x.kind} ${x.label}`);
  };
  const firsts = new Set();
  for (let i = 0; i < 60; i += 1) { newEntry(); const got = offered('חן'); assert.equal(got.length, 4); assert.equal(got[0], 'town מושב חן'); firsts.add(got[1]); }
  assert.ok(firsts.size >= 7, `only ${firsts.size} of nine were ever first`);
  assert.deepEqual(offered('חן', { myRole: 'cleaner', ALL_CLEANERS: [{ id: 'me', name: 'חן', city: 'חיפה' }] }), [], 'nor herself');
  assert.deepEqual(offered('regu', { myRole: 'cleaner', ALL_CLEANERS: [] }), ['service Regular']);
  assert.deepEqual(offered('ח').map((x) => x.split(' ')[0]), ['town', 'town', 'town', 'name', 'name', 'name', 'service']);
  assert.match(HOME_SRC, /setSearch\(item\.label\); setNotPlace\(item\.kind === 'town' \? '' : item\.label\);/);
});

test('an address typed whole is its town, and a street alone is no place', () => {
  const at = { חיפה: HAIFA_AT, 'תל אביב': HAIFA_AT };
  assert.equal(resolvePlace('הרצל 5, חיפה', at)?.city, 'חיפה');
  assert.equal(resolvePlace('דיזנגוף 100 תל אביב', at)?.city, 'תל אביב');
  assert.equal(resolvePlace('הרצל 5', at), null);
  assert.equal(resolvePlace('הרצל חיפה', at), null, 'neither a comma nor a number: it may be a person');
  assert.equal(resolvePlace('הרצל 5, חיפה', at, undefined, false), null, 'when it is a provider\'s name');
  // The text only somewhere inside a town's name names no town: חנה is a person (24.12.2026).
  assert.equal(resolvePlace('חנה', { 'פרדס חנה-כרכור': HAIFA_AT }), null);
});

// Ofek, 2.1.2027: "it should not appear until the client has had one cleaning. As long as he has not
// ordered and the cleaning took place, the button is not needed on the home screen".
test('"past orders" waits for the first cleaning that took place', () => {
  const now = new Date('2027-01-05T12:00:00+02:00');
  const one = (o) => ({ id: 'x', cleanerId: 'c1', origin: 'direct', bookingDate: '2027-01-05', startTime: '08:00', hours: 3, ...o });
  for (const [why, b, seen] of [
    ['asked, no answer yet', one({ status: 'pending', bookingDate: '2027-01-08' }), false],
    ['approved, for another day', one({ status: 'confirmed', bookingDate: '2027-01-08' }), false],
    ['on her way', one({ status: 'onway', startTime: '12:30' }), false],
    ['in the middle of it', one({ status: 'active', startTime: '11:00', startedAt: '2027-01-05T09:00:00.000Z' }), false],
    ['turned down', one({ status: 'declined' }), false],
    ['called off', one({ status: 'cancelled' }), false],
    ['asked, and its hour passed with no answer', one({ status: 'pending' }), false],
    ['he said it never took place', one({ status: 'done', clientNoShowAt: 'x' }), false],
    ['she closed it', one({ status: 'done', finishedAt: '2027-01-05T09:10:00.000Z' }), true],
    ['its hours are over, and nobody pressed anything', one({ status: 'confirmed' }), true],
    ['weeks ago', one({ status: 'done', bookingDate: '2026-12-10' }), true],
  ]) {
    assert.equal(hadACleaning([b], now), seen, why);
    // The next one he has ordered neither brings it nor takes it away.
    assert.equal(hadACleaning([b, one({ id: 'y', status: 'confirmed', bookingDate: '2027-01-20' })], now), seen, `${why}, and one ahead`);
  }
});
