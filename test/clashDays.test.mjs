// A job that runs past midnight, against her approvals the next morning and the
// evening before (21.12.2026).
//
// A booking is stored under the day it starts. The approval, claim and extension
// checks read `bookingDate == date` alone, so a 20:00 job of twelve hours (a
// board post, an urgent request, or a provider with no hours set allows one) was
// never read when a 07:00 request the next morning was approved, and both stood
// confirmed. They now read the day either side too (lib/bookingsAround, over
// lib/workDiary daysAround) and compare on one line of minutes (windowsOverlap).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import url from 'node:url';
import { daysAround, addDays } from '../.tsbuild/workDiary.mjs';
import { bookingBusyWindow, windowsOverlap } from '../.tsbuild/jobUtils.mjs';
import { occupiesCleanerTime } from '../.tsbuild/bookingActions.mjs';
import { windowWithAskedHours, EXTENSION_MAX_HOURS } from '../.tsbuild/bookingAmount.mjs';

const APP = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), '..');
const SITE = process.env.SITE_REPO ?? path.resolve(APP, '..', 'A-M-Clean');
const crossRepo = { skip: fs.existsSync(path.join(SITE, 'package.json')) ? false : `website repo not found at ${SITE}` };
const read = (p) => fs.readFileSync(p, 'utf8');

test('daysAround: the day before, the day itself and the day after', () => {
  assert.deepEqual(daysAround('2026-12-21'), ['2026-12-20', '2026-12-21', '2026-12-22']);
  // Month, year and leap-day boundaries, on the calendar and not the clock.
  assert.deepEqual(daysAround('2026-12-31'), ['2026-12-30', '2026-12-31', '2027-01-01']);
  assert.deepEqual(daysAround('2027-01-01'), ['2026-12-31', '2027-01-01', '2027-01-02']);
  assert.deepEqual(daysAround('2026-03-01'), ['2026-02-28', '2026-03-01', '2026-03-02']);
  assert.deepEqual(daysAround('2028-03-01'), ['2028-02-29', '2028-03-01', '2028-03-02']);
  assert.deepEqual(daysAround('2026-01-31'), ['2026-01-30', '2026-01-31', '2026-02-01']);
  // The nights the clocks change in Israel are ordinary days here.
  assert.deepEqual(daysAround('2026-03-27'), ['2026-03-26', '2026-03-27', '2026-03-28']);
  assert.deepEqual(daysAround('2026-10-25'), ['2026-10-24', '2026-10-25', '2026-10-26']);
  // The same as addDays either side.
  for (const d of ['2026-12-21', '2026-12-31', '2028-02-29']) {
    assert.deepEqual(daysAround(d), [addDays(d, -1), d, addDays(d, 1)]);
  }
  // A date that cannot be read is asked for alone, exactly as before.
  for (const bad of ['', '2026-13-05', '2026-02-30', '21/12/2026', ' 2026-12-21']) {
    assert.deepEqual(daysAround(bad), [bad], bad);
  }
});

// The checks, as the screens run them, over a store of her bookings: the
// queries (`cleanerId ==`, `bookingDate ==`) and then the same predicate the
// call sites use — not itself, a booking that holds her time, and a window that
// overlaps. `around` is the new read; `sameDay` is the one it replaces.
const UID = 'cl1';
const sameDay = (store, date) => store.filter((b) => b.cleanerId === UID && b.bookingDate === date);
const around = (store, date) => daysAround(date).flatMap((d) => sameDay(store, d));
const holds = (docs, job) => {
  const win = bookingBusyWindow(job);
  if (!win || !job.bookingDate) return false;
  return docs.some((x) => {
    if (x.id === job.id || !occupiesCleanerTime(x)) return false;
    const w = bookingBusyWindow(x);
    // With the hours she has asked that job's client to add (23.12.2026).
    return !!w && windowsOverlap(win, windowWithAskedHours(w, x));
  });
};
/** The same check as it read before 23.12.2026: the other job at its agreed length. */
const heldAtAgreedLength = (docs, job) => {
  const win = bookingBusyWindow(job);
  if (!win || !job.bookingDate) return false;
  return docs.some((x) => {
    if (x.id === job.id || !occupiesCleanerTime(x)) return false;
    const w = bookingBusyWindow(x);
    return !!w && windowsOverlap(win, w);
  });
};
const job = (id, bookingDate, startTime, hours, status = 'confirmed') =>
  ({ id, cleanerId: UID, bookingDate, startTime, hours, status, origin: 'direct' });
const check = (store, want) => ({ before: holds(sameDay(store, want.bookingDate), want), now: holds(around(store, want.bookingDate), want) });

test('a job tonight that runs into tomorrow morning holds that morning', () => {
  // D 20:00 + 12h ends D+1 08:00: a 07:00 request the next morning clashes.
  const store = [job('night', '2026-12-21', '20:00', 12)];
  const r = check(store, job('morning', '2026-12-22', '07:00', 2, 'pending'));
  assert.equal(r.before, false, 'the old same-day read never saw it');
  assert.equal(r.now, true);
  // D 20:00 + 4h ends at midnight sharp: the morning is free.
  assert.deepEqual(check([job('night', '2026-12-21', '20:00', 4)], job('morning', '2026-12-22', '07:00', 2, 'pending')),
    { before: false, now: false });
  // Ends at 24:00 and the next one starts at 00:00: touching is not a clash.
  assert.equal(check([job('night', '2026-12-21', '20:00', 4)], job('late', '2026-12-22', '00:00', 2)).now, false);
  // A minute past midnight is.
  assert.equal(check([job('night', '2026-12-21', '21:00', 3.5)], job('late', '2026-12-22', '00:00', 2)).now, true);
});

test('a job tomorrow morning holds the night before, the other way round', () => {
  // Approving D 20:00 + 12h with D+1 07:00 already confirmed.
  const store = [job('morning', '2026-12-22', '07:00', 2)];
  const r = check(store, job('night', '2026-12-21', '20:00', 12, 'pending'));
  assert.equal(r.before, false, 'the old same-day read never saw it');
  assert.equal(r.now, true);
  assert.equal(check(store, job('night', '2026-12-21', '20:00', 4, 'pending')).now, false);
  // The longest job a screen can make: urgent 22:00, twelve hours and four more.
  assert.equal(check([job('noon', '2026-12-22', '13:00', 2)], job('urgent', '2026-12-21', '22:00', 16)).now, true);
  assert.equal(check([job('noon', '2026-12-22', '14:00', 2)], job('urgent', '2026-12-21', '22:00', 16)).now, false);
});

test('across the year: Dec 31 night against Jan 1 morning, both ways', () => {
  assert.deepEqual(check([job('nye', '2026-12-31', '20:00', 12)], job('ny', '2027-01-01', '07:00', 2, 'pending')),
    { before: false, now: true });
  assert.deepEqual(check([job('ny', '2027-01-01', '07:00', 2)], job('nye', '2026-12-31', '20:00', 12, 'pending')),
    { before: false, now: true });
  assert.equal(check([job('nye', '2026-12-31', '20:00', 4)], job('ny', '2027-01-01', '07:00', 2)).now, false);
  // And the end of a month.
  assert.equal(check([job('j31', '2026-01-31', '22:00', 10)], job('f1', '2026-02-01', '07:00', 1)).now, true);
});

test('the same day reads exactly as before', () => {
  const store = [
    job('a', '2026-12-21', '10:00', 3),
    job('asked', '2026-12-21', '16:00', 2, 'pending'), // a client's request she has not answered: not hers yet
    job('gone', '2026-12-21', '18:00', 2, 'cancelled'),
    { ...job('other', '2026-12-21', '10:00', 3), cleanerId: 'someone-else' },
    job('far', '2026-12-19', '20:00', 12), // two days back is never read, and never reaches this day
  ];
  const cases = [
    [job('x', '2026-12-21', '12:00', 2, 'pending'), true],   // 12:00 inside 10:00–13:00
    [job('x', '2026-12-21', '13:00', 2, 'pending'), false],  // starts as it ends
    [job('x', '2026-12-21', '08:00', 2, 'pending'), false],  // ends as it starts
    [job('x', '2026-12-21', '09:00', 2, 'pending'), true],
    [job('x', '2026-12-21', '16:30', 1, 'pending'), false],  // over an unanswered request only
    [job('x', '2026-12-21', '18:00', 2, 'pending'), false],  // over a cancelled one only
    [job('a', '2026-12-21', '10:00', 3), false],             // itself
    [job('x', '2026-12-21', '11:00'), true],                 // no length: two hours, as bookingBusyWindow reads it
  ];
  for (const [want, expect] of cases) {
    const r = check(store, want);
    assert.equal(r.now, expect, `${want.id} ${want.startTime}`);
    assert.equal(r.now, r.before, `${want.id} ${want.startTime}: the same-day answer changed`);
  }
  // A claimed board job holds her time across midnight too.
  const claimed = { ...job('board', '2026-12-21', '20:00', 12, 'pending'), origin: 'open', open: false };
  assert.equal(check([claimed], job('m', '2026-12-22', '07:00', 2)).now, true);
});

// ── The hours she has asked a client to add (23.12.2026) ────────────────────
// A job under way whose provider asked its client for more time holds those
// hours until the client answers (lib/bookingAmount windowWithAskedHours). The
// check read the other job at its agreed length, so she could take or approve
// work inside the very hours she had asked for; the client then approved them,
// and she was due in two homes at once.

/** A job she has started, with a request for `hours` more waiting on its client. */
const asking = (id, bookingDate, startTime, hours, more, over = {}) =>
  ({ ...job(id, bookingDate, startTime, hours, 'active'), total: hours * 100, extRequest: { hours: more, total: (hours + more) * 100, at: '2026-12-23T10:30:00.000Z' }, ...over });

test('a job holds the hours she asked its client to add: a take or an approval inside them is refused', () => {
  // 10:00–13:00, and she has asked for an hour and a half more: held till 14:30.
  const store = [asking('now', '2026-12-23', '10:00', 3, 1.5)];
  const want = job('next', '2026-12-23', '13:30', 2, 'pending');
  assert.equal(heldAtAgreedLength(around(store, want.bookingDate), want), false, 'what the check answered before');
  assert.equal(check(store, want).now, true);
  // A board job, an urgent request (taken as a booking at its day and hour) and
  // a request from the chat are all the same question.
  assert.equal(check(store, { ...job('board', '2026-12-23', '14:00', 3, 'pending'), origin: 'open', open: true, cleanerId: '' }).now, true);
  assert.equal(check(store, { bookingDate: '2026-12-23', startTime: '14:00', hours: 2 }).now, true);
  // From where the asked hours end she is free.
  assert.equal(check(store, job('next', '2026-12-23', '14:30', 2, 'pending')).now, false);
  // Before the job, as ever.
  assert.equal(check(store, job('early', '2026-12-23', '08:00', 2, 'pending')).now, false);
  // An undone "start" keeps the request, and so the hold.
  for (const status of ['onway', 'confirmed']) {
    assert.equal(check([asking('now', '2026-12-23', '10:00', 3, 1.5, { status })], want).now, true, status);
  }
});

test('nothing more is held once the client answered, she withdrew it, or the job is over', () => {
  const want = job('next', '2026-12-23', '13:30', 2, 'pending');
  const base = asking('now', '2026-12-23', '10:00', 3, 1.5);
  // Withdrawn: the field is gone.
  const { extRequest: _gone, ...withdrawn } = base;
  assert.equal(check([withdrawn], want).now, false);
  // Declined: the job stays at what was agreed.
  assert.equal(check([{ ...withdrawn, extResult: { status: 'declined', hours: 1.5, total: 450, at: 'b' } }], want).now, false);
  // Approved: the hours are the job's own by then (hours 4.5), counted once — till 14:30, not 16:00.
  const approved = { ...withdrawn, hours: 4.5, origHours: 3, extResult: { status: 'approved', hours: 1.5, total: 450, at: 'b' } };
  assert.equal(check([approved], want).now, true);
  assert.equal(check([approved], job('next', '2026-12-23', '14:30', 2, 'pending')).now, false);
  // Finished or cancelled with the request still on it: it holds nothing.
  for (const status of ['done', 'cancelled']) {
    assert.equal(check([{ ...base, status }], want).now, false, status);
  }
  // A request that cannot be read is no request.
  for (const junk of [null, 'x', 5, [], {}, { hours: '1', total: 400, at: 'a' }, { hours: 0, total: 400, at: 'a' }]) {
    assert.equal(check([{ ...base, extRequest: junk }], want).now, false, JSON.stringify(junk));
  }
});

test('the asked hours run past midnight with the job, and never further than a job may grow', () => {
  // 21:00–23:00 tonight and two more hours asked: till 01:00 tomorrow.
  const late = [asking('late', '2026-12-23', '21:00', 2, 2)];
  assert.equal(heldAtAgreedLength(around(late, '2026-12-24'), job('m', '2026-12-24', '00:00', 1, 'pending')), false);
  assert.equal(check(late, job('m', '2026-12-24', '00:00', 1, 'pending')).now, true);
  assert.equal(check(late, job('m', '2026-12-24', '01:00', 1, 'pending')).now, false);
  // A number no form sends holds four hours, not forty.
  const huge = [asking('now', '2026-12-23', '10:00', 3, 40)];
  assert.equal(check(huge, job('x', '2026-12-23', `${13 + EXTENSION_MAX_HOURS - 1}:30`, 1, 'pending')).now, true);
  assert.equal(check(huge, job('x', '2026-12-23', `${13 + EXTENSION_MAX_HOURS}:00`, 1, 'pending')).now, false);
});

// ── The call sites read through it ──────────────────────────────────────────

/** A query of her bookings on one date — the read this replaced. */
const ONE_DAY_READ = /where\('cleanerId',\s*'==',\s*[^)]*\),\s*where\('bookingDate',\s*'==',/;

test('bookingsAround runs the same query once per day, with no `in`', () => {
  const src = read(path.join(APP, 'lib/bookingsAround.ts'));
  // Two equality filters: no composite index. Production enforces indexes and
  // the emulator does not, so a new query shape would fail only when live.
  assert.match(src, /daysAround\(date\)\.map\(/);
  assert.match(src, /where\('cleanerId', '==', uid\),\s*where\('bookingDate', '==', day\),/);
  assert.doesNotMatch(src, /'in'|'array-contains-any'|orderBy|'>=?'|'<=?'/);
});

test("every check of her own hours in the app reads the day either side", () => {
  for (const rel of ['app/messages.tsx', 'app/profile.tsx', 'app/home.tsx', 'lib/jobExtension.ts']) {
    const src = read(path.join(APP, rel));
    assert.doesNotMatch(src, ONE_DAY_READ, `${rel} still reads her bookings on one date alone`);
    assert.match(src, /myBookingsAround\(/, `${rel} does not read through myBookingsAround`);
  }
  const home = read(path.join(APP, 'app/home.tsx'));
  const holdsFn = home.slice(home.indexOf('async function holdsThatHour('), home.indexOf('async function holdsThatHour(') + 900);
  assert.match(holdsFn, /myBookingsAround\(uid, job\.bookingDate\)/);
  // The urgent full-screen window: a job of another day is placed on its own date.
  assert.match(home, /myBookingsAround\(uid, req\.dateStr\)/);
  assert.match(home, /if \(b\.bookingDate !== req\.dateStr\) \{[\s\S]{0,200}bs\.setFullYear\(by, bmo - 1, bd\);/);
  assert.match(read(path.join(APP, 'app/messages.tsx')), /myBookingsAround\(myUid, b\.bookingDate\)/);
  assert.match(read(path.join(APP, 'app/profile.tsx')), /myBookingsAround\(uid, tDate\)/);
  // The job in the way of more time: the earliest on one line of minutes,
  // within the hours the extension adds (lib/bookingSlot extensionRunsInto,
  // test/clientChecks.test.mjs; 21.12.2026).
  const ext = read(path.join(APP, 'lib/jobExtension.ts'));
  assert.match(ext, /myBookingsAround\(uid, b\.bookingDate\)/);
  assert.match(ext, /return extensionRunsInto\(job, extra, others\)\?\.at \?\? null;/);
});

test('every take and every approval in the app counts the hours she asked for (23.12.2026)', () => {
  // The board ("קח עבודה"), the approval screen — which an urgent request is
  // taken through as well — and the approval from the chat.
  const home = read(path.join(APP, 'app/home.tsx'));
  const holdsFn = home.slice(home.indexOf('async function holdsThatHour('), home.indexOf('async function holdsThatHour(') + 900);
  assert.match(holdsFn, /return !!otherWin && windowsOverlap\(win, windowWithAskedHours\(otherWin, other\)\);/);
  assert.match(home, /\|\| await within\(SAVE_WAIT_MS, holdsThatHour\(uid, job\)\)\)/);
  assert.match(read(path.join(APP, 'app/profile.tsx')), /return !!xw && windowsOverlap\(win, windowWithAskedHours\(xw, x\)\);/);
  assert.match(read(path.join(APP, 'app/messages.tsx')), /return !!xw && windowsOverlap\(win, windowWithAskedHours\(xw, x\)\);/);
  // None of the three compares against the other job's bare window any more.
  for (const rel of ['app/home.tsx', 'app/profile.tsx', 'app/messages.tsx']) {
    const src = read(path.join(APP, rel));
    assert.doesNotMatch(src, /windowsOverlap\(win, (otherWin|xw)\)/, rel);
    assert.match(src, /import \{[^}]*\bwindowWithAskedHours\b[^}]*\} from '\.\.\/lib\/bookingAmount';/, rel);
  }
});

test('the website counts them in the same check, from the same file', crossRepo, () => {
  assert.equal(read(path.join(SITE, 'src/lib/bookingAmount.ts')), read(path.join(APP, 'lib/bookingAmount.ts')),
    'lib/bookingAmount.ts differs between the app and the website');
  const site = read(path.join(SITE, 'src/lib/cleanerActions.ts'));
  assert.match(site, /return !!otherWin && windowsOverlap\(win, windowWithAskedHours\(otherWin, other\)\);/);
  // Its three takers all ask it: an approval, an urgent request, a board job.
  assert.equal((site.match(/await holdsThatHour\(/g) ?? []).length, 3);
});

test('the website reads the day either side too, through the same file', crossRepo, () => {
  assert.equal(read(path.join(SITE, 'src/lib/bookingsAround.ts')), read(path.join(APP, 'lib/bookingsAround.ts')),
    'lib/bookingsAround.ts differs between the app and the website');
  for (const rel of ['src/lib/cleanerActions.ts', 'src/lib/jobExtension.ts']) {
    const src = read(path.join(SITE, rel));
    assert.doesNotMatch(src, ONE_DAY_READ, `${rel} still reads her bookings on one date alone`);
    assert.match(src, /myBookingsAround\(uid, b\.bookingDate\)/, `${rel} does not read through myBookingsAround`);
  }
  const ext = read(path.join(SITE, 'src/lib/jobExtension.ts'));
  assert.match(ext, /return extensionRunsInto\(job, extra, others\)\?\.at \?\? null;/);
});
