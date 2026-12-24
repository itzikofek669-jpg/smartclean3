// "On my way", "start", "end" and "got the money" wait for the day of the
// cleaning (Ofek, 23.12.2026): on the 23rd a provider could mark a job of the
// 27th started and done. The rule is lib/bookingSlot dayNotYet; the cards draw
// the grey buttons and the small line. The same cases in both repositories;
// the server's own part: worker/notify.js, test/notify.test.mjs on the website.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
import { dayNotYet, pressedEarly, stampEarly, startsLater } from '../.tsbuild/bookingSlot.mjs';

// An hour in Israel (winter: UTC+2), whatever zone this computer is on.
const at = (d, h = 12, m = 0) => new Date(Date.UTC(2026, 11, d, h - 2, m));
const job = (over = {}) => ({ bookingDate: '2026-12-27', startTime: '09:00', hours: 4, ...over });
const read = (p) => fs.readFileSync(new URL(p, import.meta.url), 'utf8');

test('before its day the job is held back; from midnight of the day it is not', () => {
  assert.equal(dayNotYet(job(), at(23)), true);
  assert.equal(dayNotYet(job(), at(26, 23, 59)), true);
  assert.equal(dayNotYet(job(), at(27, 0, 0)), false);
  assert.equal(dayNotYet(job(), at(27, 6)), false);
  assert.equal(dayNotYet(job(), at(27, 23)), false);
  // A day gone by is not "not yet": the card has its own rule for it (pastDay).
  assert.equal(dayNotYet(job(), at(28)), false);
  // Across a month and a year.
  assert.equal(dayNotYet(job({ bookingDate: '2027-01-02' }), at(31, 20)), true);
  assert.equal(dayNotYet(job({ bookingDate: '2027-01-02' }), new Date(Date.UTC(2027, 0, 1, 22, 1))), false);
});

test('just after midnight: open three hours before the start, on the evening before', () => {
  const night = job({ startTime: '00:30' });
  assert.equal(dayNotYet(night, at(26, 21, 29)), true);
  assert.equal(dayNotYet(night, at(26, 21, 30)), false);
  assert.equal(dayNotYet(job({ startTime: '02:59' }), at(26, 23, 59)), false);
  assert.equal(dayNotYet(job({ startTime: '03:00' }), at(26, 23, 59)), true);
});

test('a booking with no readable date is not held back; one with no hour goes by its day', () => {
  for (const bookingDate of [undefined, null, '', 'מחר', '27/12/2026', 20261227]) assert.equal(dayNotYet(job({ bookingDate }), at(23)), false, String(bookingDate));
  assert.equal(dayNotYet(null, at(23)), false);
  assert.equal(dayNotYet(undefined, at(23)), false);
  for (const startTime of [undefined, null, '', 'בבוקר']) {
    assert.equal(dayNotYet(job({ startTime }), at(26, 23, 59)), true, String(startTime));
    assert.equal(dayNotYet(job({ startTime }), at(27, 0, 1)), false, String(startTime));
  }
});

test('it is Israel\'s day and hour, on a phone set to any zone', () => {
  const src = fs.readFileSync(new URL('../.tsbuild/bookingSlot.mjs', import.meta.url), 'utf8');
  const body = src.slice(src.indexOf('export function dayNotYet('), src.indexOf('export function pressedEarly('));
  assert.match(body, /israelWall\(now\)/);
  assert.doesNotMatch(body, /getFullYear|getHours|getDate\(\)|startDateOf/);
});

test('marked early and never taken back: known as such on the day too', () => {
  const early = job({ status: 'active', onwayAt: at(23, 12).toISOString(), startedAt: at(23, 12, 5).toISOString() });
  assert.equal(pressedEarly(early, at(23, 13)), true);
  assert.equal(pressedEarly(early, at(27, 7)), true);
  assert.equal(pressedEarly(job({ status: 'active', onwayAt: at(27, 8).toISOString(), startedAt: at(27, 9).toISOString() }), at(27, 10)), false);
  for (const odd of [undefined, null, 5, {}, 'אתמול']) assert.equal(pressedEarly(job({ onwayAt: odd, startedAt: odd }), at(27, 10)), false);
  assert.equal(pressedEarly(null, at(27)), false);
});

test('"did you finish?" waits for the booked start', () => {
  assert.equal(startsLater(job(), at(23, 12)), true);
  assert.equal(startsLater(job(), at(27, 7)), true);
  assert.equal(startsLater(job(), at(27, 10)), false);
  assert.equal(startsLater(job(), at(28, 7)), false);
  assert.equal(startsLater(job({ bookingDate: undefined }), at(23, 12)), false);
});

test('"did you finish?" goes by Israel\'s clock on a device set to another zone', () => {
  // 09:10 in Israel: the job of 09:00 has begun, whatever the device's hour is.
  const { stdout, status, stderr } = spawnSync(process.execPath, ['--input-type=module', '-e', `
    import { startsLater } from ${JSON.stringify(new URL('../.tsbuild/bookingSlot.mjs', import.meta.url).href)};
    const b = { bookingDate: '2026-12-27', startTime: '09:00', hours: 4 };
    console.log(startsLater(b, new Date('2026-12-27T07:10:00Z')), startsLater(b, new Date('2026-12-27T06:50:00Z')), startsLater(b, new Date('2026-12-28T06:50:00Z')));
  `], { env: { ...process.env, TZ: 'America/New_York' }, encoding: 'utf8' });
  assert.equal(status, 0, stderr);
  assert.equal(stdout.trim(), 'false true false');
});

test('a "start" from before the day says nothing about how long it took', () => {
  assert.equal(stampEarly(job(), at(23, 12).toISOString()), true);
  assert.equal(stampEarly(job(), at(27, 9).toISOString()), false);
  for (const odd of [undefined, null, 5, {}, 'אתמול']) assert.equal(stampEarly(job(), odd), false);
  assert.equal(stampEarly(null, at(23).toISOString()), false);
});

test('the texts are there in all seven languages, each with its date and its step', () => {
  const src = read('../lib/translations.ts');
  const block = src.slice(src.indexOf('const DAY_NOT_YET_TEXT'), src.indexOf('for (const L of Object.keys(DAY_NOT_YET_TEXT))'));
  for (const L of ['he', 'en', 'ru', 'ar', 'fr', 'hi', 'uk']) {
    const row = block.split('\n').find((l) => l.startsWith(`  ${L}: {`)) ?? '';
    for (const re of [/dnyTitle: '[^']+'/, /dnyLine: '[^']*\{date\}[^']*'/, /dnyMsg: '[^']*\{when\}[^']*\{step\}[^']*'/, /dnyUndo: '[^']+'/]) assert.match(row, re, `${L} ${re}`);
  }
});

test('the card: the four steps are grey, answer with the reason, and nothing else is held', () => {
  const src = read('../app/profile.tsx');
  const card = src.slice(src.indexOf('const renderBookingCard'));
  assert.match(card, /const notYet = forCleaner && !compact && \['confirmed', 'onway', 'active'\]\.includes\(b\.status\) && dayNotYet\(b, new Date\(nowMs\)\);/);
  // Four buttons go grey; the chat, the undo and "cancel" do not.
  assert.equal(card.split('notYet ? s.cardBtnNotYet :').length - 1, 4);
  for (const name of ['openCleanerChat', 'handleUndoProgress', 'handleCancelBooking']) {
    for (const l of card.split('\n').filter((x) => x.includes(name) && x.includes('cardBtn('))) assert.doesNotMatch(l, /notYet/, name);
  }
  // Every handler says no by itself too, before it writes anything.
  for (const [fn, step] of [['handleOnWay', 'onWayBtn'], ['handleStartCleaning', 'startCleaningBtn'], ['handleEndCleaning', 'endCleaningBtn']]) {
    const body = src.slice(src.indexOf(`const ${fn} = `));
    assert.match(body.split('\n')[1], new RegExp(`if \\(dayNotYet\\(b\\)\\) return tellDayNotYet\\(b, t\\.${step}\\);`), fn);
  }
  // Moved to a later day while the question "on my way?" was open.
  const yes = src.slice(src.indexOf('const confirmOnWay ='));
  assert.match(yes, /if \(write && dayNotYet\(cur\)\) \{ later = cur; throw new Error\('DAY_NOT_YET'\); \}\s*return write;/);
  assert.match(yes, /if \(later\) return tellDayNotYet\(later, t\.onWayBtn\);/);
  assert.match(src, /const early = pressedEarly\(b\);/);
  // "Got the money" in the words of the way it is paid (gotMoneyLabel, 23.12.2026), and held all the same.
  assert.match(card, /gotMoneyLabel\(b\),\s*\(\) => \(notYet \? tellDayNotYet\(b, gotMoneyLabel\(b\)\) : askGotMoney\(b\)\),\s*notYet \? s\.cardBtnNotYet : s\.cardBtnOutline/);
  // The disabled state would swallow the tap, and with it the reason.
  assert.doesNotMatch(src.slice(src.indexOf('const cardBtn ='), src.indexOf('const renderBookingCard')), /accessibilityState=|accessibilityState:/);
  // No new request for more time on it either.
  assert.match(card, /allowAsk=\{!pastDay && !notYet\}/);
});

test('the home screen does not ask "did you finish?" about it, and closing it is refused', () => {
  const home = read('../app/home.tsx');
  assert.match(home.slice(home.indexOf('const askable ='), home.indexOf('const promptEndJob =')), /&& !startsLater\(x\)\);/);
  const end = read('../lib/endJob.ts');
  assert.ok(end.indexOf("if (dayNotYet(cur)) throw new Error('day_not_yet');") > 0);
  assert.ok(end.indexOf('dayNotYet(cur)') < end.indexOf('tx.update(ref'));
});
