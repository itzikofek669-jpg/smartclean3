import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import ts from 'typescript';
import { isOneOff, oneOffMovable, oneOffStartMs, canAskOneOffMove, oneOffOpenRequest, requestMovable, hourMovable, canOfferHour } from '../.tsbuild/rescheduleOneOff.mjs';
import { bookingOrigin } from '../.tsbuild/bookingOrigin.mjs';
import { setTrLang, trNow } from '../.tsbuild/trNow.mjs';
import translations from '../.tsbuild/translations.mjs';

// "שינוי מועד" on a one-off booking (Ofek, 23.12.2026): which booking has the
// button, and when a request on it is shown in the button's place. The same
// cases in both repositories; the server's own use of it: worker/notify.js,
// test/notify.test.mjs on the website.
const NOW = new Date(2026, 11, 23, 12, 0).getTime();
const booking = (over = {}) => ({
  status: 'confirmed', cleanerId: 'cleaner1', clientUid: 'client1', recurring: 'once',
  bookingDate: '2026-12-30', startTime: '10:00', hours: 2, ...over,
});
const REQUEST = { key: 'q1', by: 'client', scope: 'one', date: '2026-12-31', time: '14:00', oldDate: '2026-12-30', oldTime: '10:00' };
const button = (over, now = NOW) => canAskOneOffMove(booking(over), now);
const box = (over, now = NOW) => oneOffOpenRequest(booking({ reschedule: REQUEST, ...over }), now);

test('a confirmed booking with a provider, its hour ahead: the button is offered', () => {
  assert.equal(button(), true);
  assert.equal(oneOffMovable(booking()), true);
  // However it says that it happens once, and wherever it came from.
  for (const recurring of [undefined, null, '', 'once']) assert.equal(button({ recurring }), true, String(recurring));
  for (const origin of ['direct', 'open', 'urgent']) assert.equal(button({ origin, urgent: origin === 'urgent' }), true, origin);
  // Later today counts, and an hour written with one digit.
  assert.equal(button({ bookingDate: '2026-12-23', startTime: '12:30' }), true);
  assert.equal(button({ startTime: '9:00' }), true);
  assert.equal(button({ startTime: ' 09:00 ' }), true);
  assert.equal(oneOffStartMs(booking()), new Date(2026, 11, 30, 10, 0).getTime());
});

test('pending, on the way, started, done, cancelled, expired: never', () => {
  for (const status of ['pending', 'onway', 'active', 'done', 'cancelled', 'expired', '', undefined, null]) {
    assert.equal(button({ status }), false, String(status));
    assert.equal(oneOffMovable(booking({ status })), false, String(status));
    // Another hour the provider offered for a request is shown (below).
    if (status !== 'pending') assert.equal(box({ status }), null, String(status));
  }
});

// Ofek, 24.12.2026: another hour for a request she has not answered.
test('another hour is offered for a request made to her alone, that nobody approved yet', () => {
  const asked = (over = {}) => booking({ status: 'pending', origin: 'direct', ...over });
  const start = new Date(2026, 11, 30, 10, 0).getTime();
  for (const over of [{}, { origin: undefined }, { recurring: 'weekly' }, { recurring: 'monthly' }, { open: false }]) {
    assert.equal(requestMovable(asked(over)), true, JSON.stringify(over));
    assert.equal(canOfferHour(asked(over), NOW), true, JSON.stringify(over));
    assert.equal(canAskOneOffMove(asked(over), NOW), false, 'the client has no button on it');
    assert.equal(oneOffOpenRequest(asked({ ...over, reschedule: REQUEST }), NOW).key, 'q1');
    assert.equal(canOfferHour(asked({ ...over, reschedule: REQUEST }), NOW), false, 'one offer at a time');
  }
  for (const over of [{ status: 'confirmed' }, { status: 'onway' }, { status: 'cancelled' }, { status: 'expired' }, { origin: 'open' }, { open: true }, { origin: 'urgent' },
    { origin: undefined, urgent: true }, { origin: undefined, repostedFrom: 'b0' }, { urgentRequestId: 'u1' }, { seriesId: 'h1' }, { cleanerId: '' }, { clientUid: '' },
    { startTime: '' }, { extRequest: { hours: 1 } }]) {
    assert.equal(requestMovable(asked(over)), false, JSON.stringify(over));
    assert.equal(canOfferHour(asked(over), NOW), false, JSON.stringify(over));
  }
  assert.equal(canOfferHour(asked(), start - 60000), true);
  assert.equal(canOfferHour(asked(), start), false, 'its hour has come');
  assert.equal(oneOffOpenRequest(asked({ reschedule: REQUEST }), start), null);
  assert.deepEqual([requestMovable(null), canOfferHour(undefined, NOW), hourMovable(null)], [false, false, false]);
  // Where it came from is read in the file itself, which may import nothing: as bookingOrigin reads it.
  for (const origin of [undefined, 'direct', 'open', 'urgent', 'odd']) for (const urgent of [undefined, true]) for (const open of [undefined, true]) for (const repostedFrom of [undefined, 'b0']) {
    const b = asked({ origin, urgent, open, repostedFrom });
    if (open !== true) assert.equal(requestMovable(b), bookingOrigin(b) === 'direct', JSON.stringify({ origin, urgent, repostedFrom }));
  }
});

test('a visit of a series, a weekly / monthly / any other regular booking: not a one-off', () => {
  for (const over of [{ seriesId: 'h1' }, { seriesId: 'h1', recurring: 'weekly' }, { recurring: 'weekly' }, { recurring: 'monthly' }, { recurring: 'biweekly' }, { recurring: true }, { recurring: {} }]) {
    assert.equal(isOneOff(booking(over)), false, JSON.stringify(over));
    assert.equal(button(over), false, JSON.stringify(over));
    assert.equal(oneOffMovable(booking(over)), false, JSON.stringify(over));
    assert.equal(box(over), null, JSON.stringify(over));
  }
  assert.equal(isOneOff(booking()), true);
  assert.equal(isOneOff(booking({ seriesId: '' })), true, 'an empty one names no series');
  assert.equal(isOneOff(booking({ status: 'pending' })), true, 'whether it may be moved is another question');
});

test('a board job nobody took, or one with no client: never', () => {
  for (const over of [{ cleanerId: '' }, { cleanerId: undefined }, { cleanerId: null }, { clientUid: '' }, { clientUid: undefined }, { cleanerId: 7 }]) {
    assert.equal(button(over), false, JSON.stringify(over));
    assert.equal(box(over), null, JSON.stringify(over));
  }
  for (const nothing of [null, undefined]) {
    assert.equal(isOneOff(nothing), false);
    assert.equal(oneOffMovable(nothing), false);
    assert.equal(oneOffStartMs(nothing), null);
    assert.equal(canAskOneOffMove(nothing, NOW), false);
    assert.equal(oneOffOpenRequest(nothing, NOW), null);
  }
});

test('its hour has come: no button, and a request still on it is no longer shown', () => {
  const start = new Date(2026, 11, 30, 10, 0).getTime();
  assert.equal(button({}, start - 60000), true);
  assert.equal(box({}, start - 60000).key, 'q1');
  for (const now of [start, start + 60000, start + 86400000]) {
    assert.equal(button({}, now), false);
    assert.equal(box({}, now), null);
  }
  // The rule the server shares does not ask the clock: it has its own, Israel's.
  assert.equal(oneOffMovable(booking({ bookingDate: '2020-01-01' })), true);
});

test('more time being asked on it: no button and no box', () => {
  const extRequest = { hours: 1, total: 360, at: '2026-12-23T08:00:00.000Z' };
  assert.equal(button({ extRequest }), false);
  assert.equal(oneOffMovable(booking({ extRequest })), false);
  assert.equal(box({ extRequest }), null);
  // Answered: the field is gone, or null.
  assert.equal(button({ extRequest: null }), true);
  assert.equal(button({ extResult: { ok: true } }), true);
});

test('a request waiting is shown instead of the button; junk in `reschedule` (a string, an array, no key) is neither', () => {
  assert.deepEqual(box(), REQUEST);
  assert.equal(button({ reschedule: REQUEST }), false);
  // Never shown as a request…
  for (const reschedule of ['q1', 7, true, [], [REQUEST], {}, { by: 'client' }, { key: '' }, { key: 7 }]) {
    assert.equal(box({ reschedule }), null, JSON.stringify(reschedule));
  }
  // …and no button over a map or a list: the server takes either for a request that is open, and would refuse.
  for (const reschedule of [[], [REQUEST], {}, { key: '' }]) assert.equal(button({ reschedule }), false, JSON.stringify(reschedule));
  // Taken off once answered.
  assert.equal(button({ reschedule: null, rescheduleLast: 'q1' }), true);
  assert.equal(button({ rescheduleLast: 'q1' }), true);
});

test('a day or an hour that cannot be read: never', () => {
  const unread = [
    { bookingDate: '' }, { bookingDate: undefined }, { bookingDate: '30/12/2026' }, { bookingDate: '2026-12-3' }, { bookingDate: '2026-12-30T10:00' },
    { startTime: '' }, { startTime: undefined }, { startTime: '10' }, { startTime: '10:0' }, { startTime: 'בוקר' }, { startTime: '25:00' }, { startTime: '10:75' },
  ];
  for (const over of unread) {
    assert.equal(oneOffStartMs(booking(over)), null, JSON.stringify(over));
    assert.equal(button(over), false, JSON.stringify(over));
    assert.equal(oneOffMovable(booking(over)), false, JSON.stringify(over));
    assert.equal(box(over), null, JSON.stringify(over));
  }
});

// The two texts of a series visit that do not fit one booking ("הביקור", "במועד
// הרגיל"), said about the booking instead.
test('the two one-off texts exist in all seven languages, none in Hebrew outside he', () => {
  try {
    for (const L of ['he', 'en', 'ru', 'ar', 'fr', 'hi', 'uk']) {
      setTrLang(L);
      for (const [k, series] of [['rsChangedOne', 'rsChanged'], ['rsGoneOne', 'rsGone']]) {
        // Its own words in its own language: trNow would fall back to another's.
        assert.equal(typeof translations[L][k], 'string', `${L} ${k}`);
        const said = trNow(k);
        assert.ok(said.includes(translations[L][k]), `${L} ${k}`);
        assert.notEqual(said, k, `${L} ${k}`);
        assert.notEqual(said, trNow(series), `${L} ${k} still speaks of a visit`);
        if (L !== 'he') assert.doesNotMatch(said, /[\u0590-\u05FF]/, `${L} ${k} is in Hebrew`);
        else assert.doesNotMatch(said, /ביקור/, k);
      }
    }
  } finally { setTrLang('he'); }
});

// The assistant sent a client with an agreed one-off to cancel it and book
// again, on the same screens that now move it (review 23.12.2026).
test('support, in Hebrew: an agreed booking is moved with the button, not cancelled and booked again', () => {
  // The assistant's own part of the screen: from its first helper to the first component.
  const src = fs.readFileSync(new URL('../app/support.tsx', import.meta.url), 'utf8');
  const engine = src.slice(src.indexOf('const HEB_FINALS'), src.indexOf('function TypingDots('));
  const js = ts.transpile(engine, { target: ts.ScriptTarget.ES2022 });
  const reply = new Function('bookingAmount', 'botDate', 'A11Y_WORDS', 'DANGER_HE', 'DUES_HE', `${js}\nreturn getBotResponse;`)(() => 0, (d) => d, [], [], { words: [] });
  const ask = (q) => reply(q, { userName: 'נועה', role: 'client', activeBooking: null, allBookings: [] });
  for (const q of ['אני רוצה לשנות תאריך', 'שינוי מועד', 'אפשר לשנות מועד?', 'לשנות שעה']) {
    const r = ask(q);
    assert.match(r.text, /הזמנה שאושרה \(גם ניקיון קבוע\) — כנס לפרופיל ולחץ "שינוי מועד" בהזמנה/, q);
    assert.match(r.text, /הזמנה שעוד לא אושרה — בטל אותה והזמן מחדש/, q);
    assert.doesNotMatch(r.text, /חד-פעמית|סכם עם נותן השירות/, q);
    assert.deepEqual(r.quickReplies, ['הזמנות שלי', 'רוצה לבטל', 'חזור לתפריט'], q);
  }
  // Calling off is still its own question.
  assert.doesNotMatch(ask('אני רוצה לבטל הזמנה').text, /הזמנה שאושרה \(גם/);
});
