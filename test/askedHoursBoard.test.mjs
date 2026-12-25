/**
 * The board and the urgent window do not offer her a job inside the hours she
 * has asked a client to add (23.12.2026).
 *
 * In the middle of a cleaning she asks for more time, and until the client
 * answers those hours are held: taking or approving work inside them is refused
 * (lib/bookingAmount windowWithAskedHours, app/home.tsx holdsThatHour; see
 * test/clashDays.test.mjs). The board still hid only what overlaps the hours
 * agreed on, and the full-screen urgent window looked at those alone too, so
 * she was shown the job, pressed, and was refused. They count them now, exactly
 * where they already counted her booked hours. The website's board does the
 * same: its own test/askedHoursBoard.test.mjs, with the same cases.
 *
 * What runs here is the screen's own code (app/home.tsx), taken out of the
 * file: the busy hours it works out, the filter that reads them, and the
 * window's look at her bookings.
 *
 * The urgent requests listed with her bookings (app/profile.tsx) go by the same
 * hours since 24.12.2026: lib/urgentForHer, checked in test/critical.test.mjs.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import url from 'node:url';
import ts from 'typescript';
import { bookingBusyWindow, windowsOverlap } from '../.tsbuild/jobUtils.mjs';
import { occupiesCleanerTime, busySlotOf } from '../.tsbuild/bookingActions.mjs';
import { windowWithAskedHours, EXTENSION_MAX_HOURS } from '../.tsbuild/bookingAmount.mjs';

const APP = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), '..');
const HOME = 'app/home.tsx';
const home = fs.readFileSync(path.join(APP, HOME), 'utf8');
const tree = ts.createSourceFile(HOME, home, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
/** The first node of the screen's file that `is`. */
function find(is, what) {
  let hit = null;
  const v = (n) => { if (!hit) { if (is(n)) hit = n; else ts.forEachChild(n, v); } };
  v(tree);
  assert.ok(hit, `${what} not found in ${HOME}`);
  return hit;
}
const js = (text) => ts.transpile(text, { target: ts.ScriptTarget.ES2022 });
const compiled = (n, ...names) => new Function(...names, `${js(`const it = ${n.getText()};`)}\nreturn it;`);

// The hours she holds: `const busy = live.map(...).filter(...)`.
const busyExpr = find((n) => ts.isVariableDeclaration(n) && n.name.getText() === 'busy'
  && /^live\s/.test(n.initializer?.getText() ?? ''), 'the busy hours').initializer;
const busyOf = compiled(busyExpr, 'live', 'bookingBusyWindow', 'windowWithAskedHours');
// The filter: the arrow that asks `cleanerBusy.some(...)`.
const keep = find((n) => ts.isArrowFunction(n) && ts.isBlock(n.body)
  && n.body.statements.some((s) => ts.isReturnStatement(s) && s.getText().includes('cleanerBusy.some(')), 'the filter');
const keepOf = compiled(keep, 'cleanerBusy', 'bookingBusyWindow', 'windowsOverlap');
const shown = (mine, job, diary = []) => keepOf(
  [...busyOf(mine.filter((b) => occupiesCleanerTime(b)), bookingBusyWindow, windowWithAskedHours), ...diary],
  bookingBusyWindow, windowsOverlap)(job);

// The urgent window: `mine.forEach(d => { ... skip = true ... })`, over the
// bookings read for the request's day and the days beside it.
const look = find((n) => ts.isExpressionStatement(n) && /^mine\.forEach\(/.test(n.getText())
  && n.getText().includes('skip = true'), "the urgent window's look at her bookings");
const wantsOf = compiled(find((n) => ts.isVariableDeclaration(n) && n.name.getText() === 'wants', 'the hours the request wants').initializer, 'req', 'bookingBusyWindow');
const skips = new Function('mine', 'req', 'wants', 'occupiesCleanerTime', 'bookingBusyWindow', 'windowsOverlap', 'windowWithAskedHours',
  `let skip = false;\n${js(look.getText())}\nreturn skip;`);
const popsUp = (mine, req) => !skips(mine.map((b) => ({ id: b.id, data: () => b })), req, wantsOf(req, bookingBusyWindow),
  occupiesCleanerTime, bookingBusyWindow, windowsOverlap, windowWithAskedHours);

const D = '2026-12-23';
/** Her job, 10:00–13:00, under way. */
const mine = (over = {}) => ({ id: 'now', bookingDate: D, startTime: '10:00', hours: 3, total: 300, status: 'active', cleanerId: 'c1', origin: 'direct', ...over });
const ask = (hours) => ({ hours, total: 300 + hours * 100, at: '2026-12-23T10:30:00.000Z' });
/** A job on the board, and an urgent request on it. */
const posted = (startTime, hours = 2, bookingDate = D) => ({ id: 'j', _id: 'b_j', _kind: 'booking', bookingDate, startTime, hours });
const urgent = (startTime, hours = 2, dateStr = D) => ({ id: 'u', _id: 'u_u', _kind: 'urgent', dateStr, startTime, hours });

test('a job inside the hours she asked for is off the board, an urgent one too', () => {
  const asking = [mine({ extRequest: ask(1.5) })];   // held till 14:30
  for (const job of [posted('13:30'), urgent('13:30'), posted('14:00', 1), urgent('12:00', 4)]) {
    assert.equal(shown(asking, job), false, `${job._kind} ${job.startTime}`);
  }
  // From where they end, and before the job, she is offered work as ever.
  for (const job of [posted('14:30'), urgent('14:30'), posted('08:00'), urgent('07:00', 3)]) {
    assert.equal(shown(asking, job), true, `${job._kind} ${job.startTime}`);
  }
  // An undone "start" keeps the request, and so the hold.
  for (const status of ['onway', 'confirmed']) assert.equal(shown([mine({ status, extRequest: ask(1.5) })], posted('13:30')), false, status);
});

test('without a request waiting the board hides what it always hid', () => {
  for (const [why, b] of [
    ['none asked', mine()],
    ['declined', mine({ extResult: { status: 'declined', hours: 1.5, total: 300, at: 'b' } })],
    ['unreadable', mine({ extRequest: { hours: '1.5', total: 450, at: 'a' } })],
  ]) {
    assert.equal(shown([b], posted('13:30')), true, why);
    assert.equal(shown([b], posted('12:30')), false, why);
    assert.equal(shown([b], urgent('12:30')), false, why);
  }
  // Approved: the hours are the job's own by then, counted once — till 14:30.
  const approved = mine({ hours: 4.5, extResult: { status: 'approved', hours: 1.5, total: 450, at: 'b' } });
  assert.equal(shown([approved], posted('14:00')), false);
  assert.equal(shown([approved], posted('14:30')), true);
  // Over or called off with the request still on it: it holds nothing.
  for (const status of ['done', 'cancelled']) assert.equal(shown([mine({ status, extRequest: ask(1.5) })], posted('10:30')), true, status);
});

test('past midnight, never further than a job may grow, and beside her diary', () => {
  const late = [mine({ startTime: '21:00', hours: 2, extRequest: ask(2) })];   // till 01:00
  assert.equal(shown(late, posted('00:00', 1, '2026-12-24')), false);
  assert.equal(shown(late, posted('01:00', 1, '2026-12-24')), true);
  const huge = [mine({ extRequest: ask(40) })];
  assert.equal(shown(huge, posted(`${13 + EXTENSION_MAX_HOURS - 1}:30`, 1)), false);
  assert.equal(shown(huge, posted(`${13 + EXTENSION_MAX_HOURS}:00`, 1)), true);
  // The hours she blocked herself go on hiding as they did.
  const diary = [{ date: D, s: 960, e: 1080 }];
  assert.equal(shown([mine({ extRequest: ask(1) })], posted('16:30', 1), diary), false);
  assert.equal(shown([mine({ extRequest: ask(1) })], posted('14:00'), diary), true);
  // A job with no hour, and the demo cards, are never hidden by it.
  assert.equal(shown([mine({ extRequest: ask(1.5) })], { ...posted(''), startTime: '' }), true);
  assert.equal(shown([mine({ extRequest: ask(1.5) })], { ...posted('13:30'), _bot: true }), true);
});

test('the full-screen urgent window stays shut for a request inside them', () => {
  const asking = [mine({ extRequest: ask(1.5) })];
  assert.equal(popsUp(asking, urgent('13:30')), false);
  assert.equal(popsUp(asking, urgent('14:00', 1)), false);
  assert.equal(popsUp(asking, urgent('14:30')), true);
  assert.equal(popsUp(asking, urgent('07:00', 3)), true);
  // As before with nothing asked, or nothing waiting any more.
  assert.equal(popsUp([mine()], urgent('13:30')), true);
  assert.equal(popsUp([mine()], urgent('12:30')), false);
  assert.equal(popsUp([mine({ extResult: { status: 'declined', hours: 1.5, total: 300, at: 'b' } })], urgent('13:30')), true);
  assert.equal(popsUp([mine({ status: 'done', extRequest: ask(1.5) })], urgent('13:30')), true);
  // Tonight's job and the hours asked for it, against a request after midnight.
  const late = [mine({ startTime: '21:00', hours: 2, extRequest: ask(2) })];
  assert.equal(popsUp(late, urgent('00:00', 1, '2026-12-24')), false);
  assert.equal(popsUp(late, urgent('01:00', 1, '2026-12-24')), true);
  // The request she has already taken stays shut whatever its hours.
  assert.equal(popsUp([mine({ urgentRequestId: 'u' })], urgent('18:00')), false);
});

test('the board reads those hours, and what she publishes to clients is still the agreed ones', () => {
  assert.match(home, /bookingSlotsRef\.current = \{ uid, busy: toSlots\(live\), pending: toSlots\(heldRequests\(pendingDocs\)\), windows: busy \};/);
  assert.match(home, /setCleanerBusy\(\[\.\.\.own\.windows, /);
  // A request is not an agreement: a client booking her reads busySlots.
  assert.equal(busySlotOf(mine({ extRequest: ask(1.5) })).e, 780);
});
