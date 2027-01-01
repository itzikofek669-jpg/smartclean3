// 31.12.2026: presses of the provider that did less, or other, than she meant (the first
// hour approved over the one the client offers; one visit of a regular cleaning called off),
// her numbers at the top of the profile, and the approval window's buttons in reach.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as bookingSlot from '../.tsbuild/bookingSlot.mjs';
import * as bookingActions from '../.tsbuild/bookingActions.mjs';
import * as bookingOrigin from '../.tsbuild/bookingOrigin.mjs';
import * as rescheduleOneOff from '../.tsbuild/rescheduleOneOff.mjs';
import { bookingTabs, unansweredPast } from '../.tsbuild/bookingTabs.mjs';
import translations from '../.tsbuild/translations.mjs';
import { cut } from './miniReact.mjs';
import { elements, loadLib, screenPart, wordsOf } from './drawn.mjs';

const read = (p) => fs.readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const LANGS = ['he', 'en', 'ru', 'ar', 'fr', 'hi', 'uk'];
const he = translations.he;
const profile = read('app/profile.tsx');
const messages = read('app/messages.tsx');
const { declineAsk, approveAsk } = loadLib('lib/declineAsk.ts', {
  './bookingActions': bookingActions, './bookingOrigin': bookingOrigin, './bookingSlot': bookingSlot, './rescheduleOneOff': rescheduleOneOff,
});
const when = (d, h) => `${d} · ${h}`;
const day = (n) => new Date(Date.now() + n * 86400000).toLocaleDateString('sv-SE', { timeZone: 'Asia/Jerusalem' });
/** israelNow().getTime(): the wall clock of Israel, as lib/rescheduleOneOff counts. The tests run on Israel's time. */
const nowMs = Date.now();

// ── "Cancel" on a visit of a regular cleaning ───────────────────────────────
const visit = (i, more) => ({ id: `s${i}`, seriesId: 'ser', seriesIndex: i, status: 'confirmed', origin: 'direct', cleanerId: 'p', clientUid: 'c', bookingDate: day(3 + 7 * i), startTime: '09:00', hours: 3, ...more });

test('one visit of a regular cleaning: the question names the visit and says that the others stay', () => {
  const all = [visit(0), visit(1), visit(2)];
  const text = (b, hers, forCleaner = true) => declineAsk(b, he, forCleaner, hers, when).text;
  assert.equal(text(all[0], all), he.cancelOneVisit.replace('{when}', `${day(3)} · 09:00`));
  assert.doesNotMatch(text(all[0], all), /[{}]/);
  assert.equal(text(all[0], [all[0], visit(1, { status: 'pending' })]), text(all[0], all), 'one that waits stays too');
  // The last one, or the others called off, done, gone by or of another series: the question of any booking.
  for (const [why, hers] of [['alone', [all[0]]], ['the list has not come', []], ['called off', [all[0], visit(1, { status: 'cancelled' })]], ['done', [all[0], visit(1, { status: 'done' })]],
    ['gone by', [all[0], visit(1, { bookingDate: day(-4) })]], ['another series', [all[0], visit(1, { seriesId: 'other' })]]]) assert.equal(text(all[0], hers), he.cancelConfirmMsg, why);
  assert.equal(text({ ...all[0], seriesId: undefined }, all), he.cancelConfirmMsg, 'not of a series');
  // Off the board it goes back there, and that is what she is told.
  assert.equal(text({ ...all[0], origin: 'open' }, all), he.cancelToBoardMsg);
  // The client is asked the same: he too could take it for the end of all of them.
  assert.equal(text(all[0], all, false), text(all[0], all));
  assert.equal(text({ ...all[0], origin: 'open' }, all, false), text(all[0], all));
  assert.equal(text(all[0], [all[0]], false), he.cancelConfirmMsg);
  // The title and the two answers do not change.
  const { text: _a, ...one } = declineAsk(all[0], he, true, all, when);
  const { text: _b, ...any } = declineAsk(all[0], he, true, [], when);
  assert.deepEqual(one, any);
});

test('…on the card, with the bookings of whoever presses', () => {
  const all = [visit(0), visit(1)];
  for (const userRole of ['cleaner', 'client']) {
    let seen;
    screenPart(cut(profile, 'const handleCancelBooking = (b: any) => {', '\n  };\n', 'the cancel'), 'handleCancelBooking', {
      Alert: { alert: (_title, text) => { seen = text; } }, t: he, userRole, declineAsk, visitLabel: when,
      incomingBks: userRole === 'cleaner' ? all : [], bookings: userRole === 'client' ? all : [],
    })(all[0]);
    assert.equal(seen, he.cancelOneVisit.replace('{when}', `${day(3)} · 09:00`), userRole);
  }
});

// ── "Approve" while the client offers another hour ──────────────────────────
const offered = (more, b) => ({
  id: 'b1', status: 'pending', origin: 'direct', cleanerId: 'p', clientUid: 'c', bookingDate: day(4), startTime: '09:00', hours: 3,
  reschedule: { key: 'k1', by: 'client', scope: 'one', date: day(4), time: '15:00', oldDate: day(4), oldTime: '09:00', counter: true, offer: true, at: new Date(nowMs).toISOString(), ...more }, ...b,
});
const QUESTION = he.approveOldTime.replace('{new}', `${day(4)} · 15:00`).replace('{old}', `${day(4)} · 09:00`);

test('the client offered another hour: asked, with both; her own offer, none, or one that is over: not asked', () => {
  assert.deepEqual(approveAsk(offered(), he, nowMs, when), { title: '', text: QUESTION, keep: he.wordBack, yes: he.approveBookingBtn });
  for (const [why, b] of [['her own offer', offered({ by: 'cleaner' })], ['no offer', offered(null, { reschedule: null })], ['none ever', offered(null, { reschedule: undefined })], ['its own hour has come', offered(null, { ...offered(), bookingDate: day(-1) })]]) {
    assert.equal(approveAsk(b, he, nowMs, when), null, why);
  }
});

const PRESSES = {
  // The full-screen window, also when it was opened from the home screen or from the diary: they send her to it.
  'the approval window': (b, env) => {
    const press = screenPart(cut(profile, 'const handleConfirmBooking = (b: any) => {', '\n  };\n', 'the press'), 'handleConfirmBooking', {
      ...env, setApprovingId() {}, takeTurn: (f) => f(), approveBooking: () => env.done.push('approved'), incomingBks: env.live ?? [b], israelNow: () => new Date(nowMs),
    });
    return () => press(b);
  },
  'the chat': (b, env) => {
    const src = cut(messages, "backgroundColor: deciding ? '#9CA3AF' : TEXT.green }}\n                  onPress={() => {", '\n                  }}\n', 'the press');
    return screenPart(`const press = ${src.slice(src.indexOf('() => {')).trimEnd().slice(0, -1)};`, 'press', { ...env, decide: (yes) => env.done.push(yes ? 'approved' : 'declined'), pendingBooking: b, israelNow: () => new Date(nowMs) });
  },
};
for (const [where, open] of Object.entries(PRESSES)) test(`${where}: "approve" asks first, and only a yes approves`, () => {
  const press = (b, more = {}) => {
    const env = { done: [], said: [], t: he, approveAsk, visitLabel: when, Alert: { alert: (...a) => env.said.push(a) }, ...more };
    open(b, env)();
    return env;
  };
  const asked = press(offered());
  assert.deepEqual([asked.done, asked.said.map((a) => a[1])], [[], [QUESTION]], 'nothing is approved before her answer');
  const [no, yes] = asked.said[0][2];
  assert.deepEqual([no.text, no.style, no.onPress, yes.text], [he.wordBack, 'cancel', undefined, he.approveBookingBtn]);
  yes.onPress();
  assert.deepEqual(asked.done, ['approved']);
  const plain = press(offered(null, { reschedule: null }));
  assert.deepEqual([plain.done, plain.said], [['approved'], []], 'no offer: at once, as ever');
});

test('…and by the offer as it stands: one that came while the window was open is asked about', () => {
  const env = { done: [], said: [], t: he, approveAsk, visitLabel: when, Alert: { alert: (...a) => env.said.push(a) }, live: [offered()] };
  PRESSES['the approval window'](offered(null, { reschedule: null }), env)();
  assert.deepEqual([env.done, env.said.length], [[], 1]);
});

// 1.1.2027: with no reception the button looked dead for 15 seconds, and then came the error.
test('"approve" says at once that it is at work, on the request it was pressed for alone, until the answer', async () => {
  const at = [];
  let end;
  const press = screenPart(cut(profile, 'const handleConfirmBooking = (b: any) => {', '\n  };\n', 'the press'), 'handleConfirmBooking', {
    t: he, approveAsk, visitLabel: when, israelNow: () => new Date(nowMs), incomingBks: [], setApprovingId: (x) => at.push(x), takeTurn: (f) => f(), approveBooking: () => new Promise((go) => { end = go; }),
  });
  press({ id: 'b1' });
  assert.deepEqual(at, ['b1']);
  end(); await null; await null; await null;
  assert.deepEqual(at, ['b1', '']);
  const src = cut(profile, '{!blocked && <TouchableOpacity\n                    disabled={approvingId', '</TouchableOpacity>}', 'the button');
  const button = (approvingId) => screenPart(`const it = <>${src}</>;`, 'it', {
    blocked: false, approvingId, pendingConfirmBooking: { id: 'b1', bookingDate: day(3), startTime: '09:00' }, TouchableOpacity: 'TouchableOpacity', T: 'T', BTN: {}, C: {}, t: he,
    handleConfirmBooking() {}, approveWords: he.approveBookingBtn, trNow: (k) => he[k], formatJobDate: (x) => x,
  }).props.children;
  const says = (id) => { const { disabled, accessibilityState, style } = button(id).props; return [wordsOf(button(id)).includes(he.approveBookingBtn), wordsOf(button(id)).includes('…'), disabled, accessibilityState.busy, style.opacity]; };
  assert.deepEqual(says(''), [true, false, false, false, 1]);
  assert.deepEqual(says('b1'), [false, true, true, true, 0.6]);
  assert.deepEqual(says('b2'), [true, false, false, false, 1], 'another request, opened meanwhile');
  // A name of its own, at work or not: with none Android calls it "busy" from the first press on (1.1.2027).
  for (const id of ['', 'b1']) assert.deepEqual([button(id).props.accessibilityRole, button(id).props.accessibilityLabel], ['button', `${he.approveBookingBtn}, ${day(3)} 09:00`]);
});

test('nothing else in the app approves a booking: the home screen and the diary open that window', () => {
  assert.equal(profile.match(/approveBooking\(/g).length, 1);
  assert.equal(messages.match(/decide\(true\)/g).length, 2);
  for (const f of ['app/home.tsx', 'app/diary.tsx']) {
    assert.match(read(f), /confirmBookingId/, f);
    assert.doesNotMatch(read(f), /approveBooking\(|status: 'confirmed',\s*confirmedAt/, f);
  }
});

// 1.1.2027: the card of a request whose hour went by has no "cancel", and its window went on offering it.
test('the details window offers "cancel" while there is something to call off: not for a request whose hour went by, nor for a job that is over', () => {
  const line = cut(profile, "const canCancel = ['pending','confirmed']", ';\n', 'who may cancel in the window');
  const may = (b) => screenPart(line, 'canCancel', { b: { hours: 2, ...b }, nowMs: Date.now(), jobOver: bookingSlot.jobOver, unansweredPast });
  for (const [why, b, yes] of [
    ['a request still ahead', { status: 'pending', bookingDate: day(2), startTime: '09:00' }, true],
    ['one whose hour went by', { status: 'pending', bookingDate: day(-1), startTime: '09:00' }, false],
    ['approved, ahead', { status: 'confirmed', bookingDate: day(2), startTime: '09:00' }, true],
    ['approved, over', { status: 'confirmed', bookingDate: day(-1), startTime: '09:00' }, false],
    ['called off', { status: 'cancelled', bookingDate: day(2), startTime: '09:00' }, false],
  ]) assert.equal(may(b), yes, why);
});

// ── Her numbers ─────────────────────────────────────────────────────────────
test('"returning clients": those whose homes she cleaned twice, not those who booked twice', () => {
  const src = cut(profile, 'const clientFreq: Record<string, number> = {};', '.length;\n', 'the clients who came back');
  const count = (done, asked) => screenPart(src, 'repeatClients', { completedBks: done, incomingBks: [...done, ...asked] });
  const of = (clientUid, n) => Array.from({ length: n }, () => ({ clientUid }));
  assert.equal(count([], of('a', 3)), 0, 'three that were called off, or are ahead');
  assert.equal(count(of('a', 1), of('a', 3)), 0);
  assert.equal(count([...of('a', 2), ...of('b', 1), ...of('', 2)], of('b', 1)), 1);
});

test('"active" at the top is the count of the tab under it', () => {
  const src = cut(profile, '{isCleaner\n                  ? collapseSeries(', '\n              </T>', 'the number').replace(/^\{/, '').replace(/\}\s*<\/T>$/, '');
  const collapseSeries = (list) => ({ shown: list.filter((b) => !(b.seriesIndex > 1)) });
  const top = (isCleaner, bks) => screenPart(`const n = ${src};`, 'n', { isCleaner, incomingBks: bks, bookings: bks, bookingTabs, collapseSeries, pastAndOver: () => false, unansweredPast: () => false, isPastBooking: () => false });
  const bks = [visit(0), visit(1), visit(2), { id: 'x', status: 'pending', bookingDate: day(2) }, { id: 'y', status: 'cancelled', bookingDate: day(2) }, { id: 'z', status: 'done', bookingDate: day(-2) }];
  assert.equal(top(true, bks), 3, 'two cards of the series and the one that waits');
  assert.equal(top(true, []), 0);
  assert.equal(top(false, bks), 1, 'the client\'s: what waits for an answer');
  // The tab counts the same list the same way.
  assert.match(profile, /bookingTabs\(isCleaner \? incomingBks : bookings, \(b: any\) => pastAndOver\(b\) \|\| unansweredPast\(b\)\)/);
  assert.match(profile, /bookingTabs\(incomingBks, \(b: any\) => pastAndOver\(b\) \|\| unansweredPast\(b\)\)/);
});

// ── The approval window ─────────────────────────────────────────────────────
const WINDOW = cut(profile, '<AppWindow\n        kind="fullScreen"\n        visible={!!pendingConfirmBooking}', '</AppWindow>', 'the approval window');
test('its details scroll and give way; the chat, "approve" and "turn down" are outside them', () => {
  const details = cut(WINDOW, '{!keyboardOpen && (<ScrollView', '</ScrollView>)}', 'the details');
  assert.match(details, /^\{!keyboardOpen && \(<ScrollView persistentScrollbar key=\{pendingConfirmBooking\.id\} style=\{\{ flexGrow: 0, flexShrink: 1 \}\}>/);
  assert.match(details, /SeriesApproveBox[\s\S]*OneOffMove/);
  assert.doesNotMatch(details, /handleConfirmBooking|rejectBtn|ChatField/);
  // Under the keyboard the chat asks for no room of its own, or it would push the buttons down.
  assert.match(WINDOW, /style=\{\{ flex: 1, minHeight: keyboardOpen \? 0 : 64 \}\}/);
});

test('a job nobody took yet, off the board or urgent: "take it?", what a yes does, and "close"; a request to her: approve or turn down', () => {
  const words = (b) => {
    const env = { notTakenYet: screenPart(cut(profile, 'const notTakenYet =', ';\n', 'not taken yet'), 'notTakenYet', {}), approvingId: '', pendingConfirmBooking: b, trNow: (k) => k, t: { closeBtn: 'close', rejectBtn: 'reject', approveBookingBtn: 'approve' }, isRecurring: () => false, C: {} };
    const part = (from, to) => screenPart(`const x = ${cut(WINDOW, from, to, from).slice(1, -1)};`, 'x', env);
    return [
      part("{trNow(notTakenYet(pendingConfirmBooking) ? 'takeJobTitle'", '}'),
      screenPart(cut(profile, 'const approveWords = ', ';\n', 'what the button says'), 'approveWords', env),
      part('{notTakenYet(pendingConfirmBooking) ? t.closeBtn', '}'),
    ];
  };
  assert.deepEqual(words({ urgentUnclaimed: true }), ['takeJobTitle', 'claimJobBtn', 'close']);
  assert.deepEqual(words({ boardUnclaimed: true }), ['takeJobTitle', 'claimJobBtn', 'close']);
  assert.deepEqual(words({ id: 'b' }), ['newBookingAwaiting', 'approve', 'reject']);
});

test('a button of the card is a button to a screen reader, held or not', () => {
  const cardBtn = screenPart(cut(profile, 'const cardBtn = (', '\n  );\n', 'the button'), 'cardBtn', { TouchableOpacity: 'TouchableOpacity', T: 'T', s: {}, trNow: (k) => k });
  for (const off of [false, true]) {
    const [b] = [...elements(cardBtn('x', () => {}, undefined, undefined, off))];
    assert.deepEqual([b.props.accessibilityRole, b.props.accessibilityHint, wordsOf(b)], ['button', off ? 'dnyTitle' : undefined, 'x']);
  }
});

test('the two questions, in seven languages: each with its hours, and "cancel visits" by the button\'s own name', () => {
  for (const L of LANGS) {
    const t = translations[L];
    assert.deepEqual(t.approveOldTime.match(/\{\w+\}/g), ['{new}', '{old}'], L);
    assert.deepEqual(t.cancelOneVisit.match(/\{\w+\}/g), ['{when}'], L);
    assert.ok(t.cancelOneVisit.includes(t.serCancelBtn), `${L}: ${t.serCancelBtn}`);
  }
  assert.equal(new Set(LANGS.map((L) => translations[L].approveOldTime)).size, 7);
});
