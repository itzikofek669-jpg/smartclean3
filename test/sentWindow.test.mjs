// From the press on "confirm booking" to the end of the window that waits for the
// provider (31.12.2026), run from app/home.tsx's own lines: the button that says it was
// pressed and comes free on every way out, a provider who declines while the window is
// up, a cancel that is asked first, the chat of that window over the keyboard, and
// "my bookings" that opens on them. With it: the card of an urgent request that rang
// somebody later, the provider's own words on her profile, and the support chat that
// stays on its answer.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { TEXT } from '../.tsbuild/textColors.mjs';
import * as urgentRequest from '../.tsbuild/urgentRequest.mjs';
import { botReplyI18n, BOT_LANGS } from '../.tsbuild/supportBotI18n.mjs';
import translations from '../.tsbuild/translations.mjs';
import { cut } from './miniReact.mjs';
import { elements, mount, screenPart, windowParts, wordsOf } from './drawn.mjs';

const read = (p) => fs.readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const home = read('app/home.tsx');
const he = translations.he;
const trNow = (k) => he[k] ?? k;
const settle = async () => { for (let i = 0; i < 20; i++) await null; };

// ── The press ───────────────────────────────────────────────────────────────

const CLOSE = cut(home, '  const handleClose = () => {\n    // One still going out', '\n  };\n', 'the close');
const quietSets = Object.fromEntries([...CLOSE.matchAll(/\b(set[A-Z]\w+|reset[A-Z]\w+)\(/g)].map((m) => [m[1], () => {}]));

/** The checks between the press and the sending. `clash`, `busy`: answers, or promises of them; `yes`: what he says when asked. */
function press({ clash = [], busy = false, yes = true, passes = false } = {}) {
  const s = { saving: false, said: [], asked: 0, sent: false };
  class AvailabilityUnknownError extends Error {}
  const env = {
    AvailabilityUnknownError, bookingLock: { current: false }, sendRun: { current: 0 }, unsentRef: { current: '' }, unsubBookingRef: { current: null }, onClose() {}, israelNow: () => new Date(2027, 0, 5, passes ? 11 : 9), setAnnouncedBooking() {},
    ...quietSets, setSaving: (v) => { s.saving = v; }, setDayRead() {}, selectedDateTime: new Date(2027, 0, 5, 10), localDateStr: '2027-01-05', startHour: 10, hours: 2, cleaner: { uid: 'p', name: 'שרה' }, auth: { currentUser: { uid: 'c' } },
    clashingRequests: async () => clash, postOnly: (c) => c.length === 1 && c[0].kind === 'post', urgentOnly: (c) => c.length > 0 && c.every((x) => x.kind === 'urgent'), clashText: () => 'clash', postSwapText: () => 'post?',
    isCleanerBusy: async () => { const b = await busy; if (b === 'unknown') throw new AvailabilityUnknownError(); if (b === 'broken') throw new Error('x'); return b; },
    logError() {}, t: he, trNow, Alert: { alert: (_t, m, buttons) => { if (!buttons) { s.said.push(m); return; } s.asked += 1; buttons[yes ? 1 : 0].onPress(); } },
    sent: () => { s.sent = true; },
  };
  const src = `const go = async () => { ${cut(home, '    let insteadOf: string[] = [];\n', '    // ── שמור כתובת ותשלום אחרונים', 'the checks')}\n sent(); };\n${CLOSE}`;
  const parts = screenPart(src, '{ go, close: handleClose }', env);
  return { s, env, done: parts.go(), close: parts.close, again: parts.go, state: () => [s.saving, env.bookingLock.current] };
}

test('the press is seen at once, and the button comes free on every way out of the checks', async () => {
  let answer;
  const slow = press({ clash: new Promise((yes) => { answer = yes; }) });
  assert.deepEqual(slow.state(), [true, true], 'with no reception this stood for seconds as if nothing was pressed');
  answer([]); await slow.done;
  assert.deepEqual([slow.state(), slow.s.sent], [[true, true], true], 'and it stays so while the booking is sent');
  const post = [{ id: 'p1', kind: 'post' }], urgent = [{ id: 'u1', kind: 'urgent' }], booked = [{ id: 'b1', kind: 'booking' }];
  for (const [what, o, says] of [
    ['a cleaning of his own', { clash: booked }, ['clash']],
    ['his job on the board, kept', { clash: post, yes: false }, []],
    ['his urgent request, kept', { clash: urgent, yes: false }, []],
    ['the hour came while he was asked', { clash: post, passes: true }, [he.pastTimeError]],
    ['she is taken', { busy: true }, [he.cleanerBusyMsg]],
    ['her hours were not read', { busy: 'unknown' }, [he.availabilityUnknownMsg]],
    ['or something broke', { busy: 'broken' }, [he.availabilityUnknownMsg]],
  ]) {
    const p = press(o);
    await p.done;
    assert.deepEqual([p.state(), p.s.sent, p.s.said], [[false, false], false, says], what);
  }
});

test('closed while it is checked: nothing goes out, nothing is said, and the next press is free', async () => {
  for (const at of ['clash', 'busy', 'unknown']) {
    let answer;
    const waits = new Promise((yes) => { answer = yes; });
    const p = press(at === 'clash' ? { clash: waits } : { busy: waits });
    await settle();
    p.close();
    assert.deepEqual(p.state(), [false, false], at);
    // Another one is under way by the time the first gets its answer: it is not that one's to free.
    p.env.bookingLock.current = true; p.s.saving = true;
    answer(at === 'clash' ? [{ id: 'b1', kind: 'booking' }] : at === 'busy' ? true : 'unknown');
    await p.done;
    assert.deepEqual([p.state(), p.s.sent, p.s.said], [[true, true], false, []], at);
  }
  // On its way out already: the form stays shut, as it did.
  const p = press();
  await p.done;
  p.env.unsentRef.current = 'going';
  p.close();
  assert.equal(p.env.bookingLock.current, true);
});

// ── The window that waits ───────────────────────────────────────────────────

test('declined, or its time ran out, while he looks at the window: it closes, and the filled form is not under it', () => {
  const src = cut(home, 'if (here) unsubBookingRef.current = onSnapshot(', '\n      });\n', 'the listener');
  for (const status of ['cancelled', 'expired', 'confirmed']) {
    const s = { visible: true, waiting: true, success: false, details: { name: 'שרה' }, stopped: 0 };
    let heard;
    const env = {
      ...quietSets, here: true, db: {}, doc: () => 'b1', bookingRef: { id: 'b1' }, unsubBookingRef: { current: null }, bookingLock: { current: false }, sendRun: { current: 1 }, unsentRef: { current: '' }, israelNow: () => new Date(),
      onSnapshot: (_r, fn) => { heard = fn; return () => { s.stopped += 1; }; }, setAnnouncedBooking() {},
      setShowWaiting: (v) => { s.waiting = v; }, setShowSuccess: (v) => { s.success = v; }, setBookedDetails: (v) => { s.details = v; }, onClose: () => { s.visible = false; },
    };
    screenPart(`${CLOSE}\nconst listen = () => { ${src} };`, 'listen', env)();
    heard({ data: () => ({ status: 'pending' }) });
    assert.deepEqual([s.visible, s.waiting, s.stopped], [true, true, 0]);
    heard({ data: () => ({ status }) });
    const form = s.visible && !(s.waiting && s.details) && !(s.success && s.details);
    assert.deepEqual([form, s.visible, s.stopped], [false, status === 'confirmed', 1], status);
  }
});

/** The waiting (`which` 0) or the confirmed window, drawn. */
function sentWindow(which, { kb = false, OS = 'android' } = {}) {
  const from = ['if (showWaiting && bookedDetails) {', 'if (showSuccess && bookedDetails) {'][which];
  const s = { alerts: [], cancelled: 0, closed: 0, went: [], ends: 0, kb };
  const names = Object.fromEntries(['T', 'View', 'ScrollView', 'TouchableOpacity', 'ActivityIndicator', 'KeyboardAvoidingView', 'InlineBookingChat'].map((k) => [k, k]));
  s.rig = mount(() => () => screenPart(`const drawn = () => { ${cut(home, '  const noSentButtons =', ';\n', 'the buttons')} ${cut(home, '  const sentGrew =', '\n', 'the chat grew')} ${cut(home, `  ${from}`, '\n  }\n', 'the window')} };`, 'drawn', {
    ...windowParts, ...names, Platform: { OS }, C: {}, BTN: {}, TEXT, t: he, lang: 'he', trNow, trLang: () => 'he', isRtlNow: () => true, addressText: (x) => x, settleWords: () => ({ hours: (n) => `${n}` }), insets: { bottom: 0 }, visible: true, sending: '',
    showWaiting: true, showSuccess: true, bookedDetails: { name: 'שרה', hours: 2, total: 160, cleanerUid: 'p', startTime: '10:00', dateStr: '5.1', address: 'x' }, cancellingBooking: false, bookingKeys: { up: s.kb }, sentScroll: { current: { scrollToEnd: () => { s.ends += 1; } } },
    inlineChatOpen: true, setInlineChatOpen() {}, inlineChatId: 'c_p', inlineChatMsgs: [], inlineChat: {}, inlineChatText: '', setInlineChatText() {}, sendInlineChat() {}, sendInlineImage() {}, inlineVoice: {}, inlineChatScroll: {}, auth: { currentUser: { uid: 'c' } },
    handleClose: () => { s.closed += 1; }, handleCancelPending: async () => { s.cancelled += 1; }, router: 'router', pushAfterSheet: (_r, to) => s.went.push(to), Alert: { alert: (...a) => s.alerts.push(a) },
  })());
  return s;
}

test('"cancel booking" there is asked first, in the words of his list of bookings', () => {
  const s = sentWindow(0);
  s.rig.press(he.cancelBookingBtn);
  assert.equal(s.cancelled, 0, 'one tap called it off');
  const [[title, text, [keep, yes]]] = s.alerts;
  assert.deepEqual([title, text, keep.text, yes.text], [he.cancelConfirmTitle, he.cancelConfirmMsg, he.cancelKeepBooking, he.cancelConfirmBtn]);
  keep.onPress?.();
  assert.equal(s.cancelled, 0);
  yes.onPress();
  assert.equal(s.cancelled, 1);
});

test('"my bookings" after booking opens on the bookings alone, from all three places', () => {
  for (const which of [0, 1]) {
    const s = sentWindow(which);
    s.rig.press(he.viewMyBookings);
    assert.deepEqual([s.closed, s.went], [1, ['/profile?section=active']]);
  }
  assert.deepEqual([...home.matchAll(/pushAfterSheet\(router, '([^']+)'\)/g)].map((m) => m[1]), Array(3).fill('/profile?section=active'));
});

test('the chat of both windows stands over the keyboard, with the buttons out of its way', () => {
  for (const which of [0, 1]) {
    const [down, up, iphone] = [sentWindow(which), sentWindow(which, { kb: true }), sentWindow(which, { kb: true, OS: 'ios' })];
    const lifts = up.rig.all().find((e) => e.type === 'KeyboardAvoidingView');
    assert.ok([...elements(lifts.props.children)].some((e) => e.type === 'InlineBookingChat'), 'the scroll is inside what the keyboard lifts');
    assert.equal(up.rig.all().find((e) => e.type === 'ScrollView').props.keyboardShouldPersistTaps, 'handled', 'the first tap on "send" sends');
    assert.equal(lifts.props.behavior, 'padding');
    assert.deepEqual([!!down.rig.button(he.viewMyBookings), !!up.rig.button(he.viewMyBookings)], [true, false]);
    // The iPhone's scroll measured its room with the buttons under it: they stay.
    assert.ok(iphone.rig.button(he.viewMyBookings));
    assert.equal(iphone.rig.all().find((e) => e.type === 'ScrollView').props.automaticallyAdjustKeyboardInsets, true);
    // An answer came while he wrote: the line slid under the keyboard (iPhone 17, 31.12.2026).
    for (const s of [down, up, iphone]) s.rig.all().find((e) => e.type === 'ScrollView').props.onContentSizeChange();
    assert.deepEqual([down.ends, up.ends, iphone.ends], [0, 1, 1], 'to the line while the keyboard is up, and only then');
  }
  // Approved in the middle of a word: the new window opens whole, with the keyboard away.
  assert.match(home, /\n  useEffect\(\(\) => \{ if \(showSuccess\) Keyboard\.dismiss\(\); \}, \[showSuccess\]\);/);
  // Nothing of it inside a scroll that lifts nothing.
  assert.doesNotMatch(cut(home, 'function InlineBookingChat({', '\n}\n', 'the chat'), /<KeyboardAvoidingView/);
});

// ── The card of an urgent request ───────────────────────────────────────────

test('nobody could be rung when it was sent, and the server rang two later: the card says so', () => {
  const heard = (d) => { let slot; screenPart(`const listen = () => { ${cut(home, '        const rangBefore: string[]', '\n', 'before')} ${cut(home, "        if (d?.status === 'open') setUrgentWaitSlot({", '\n', 'the slot')} };`, 'listen', { d, id: 'r1', setUrgentWaitSlot: (x) => { slot = x; } })(); return slot; };
  const jsx = cut(home, '{/* What became of the alert: how many phones rang, or why none did. */}\n', '})()}', 'the line of the card');
  const says = (d, info) => wordsOf([...elements(screenPart(`const Line = () => (<View>${jsx}</View>);`, 'Line', {
    View: 'View', T: 'T', urgentAlertInfo: { id: 'r1', asked: 3, sent: 0, skipped: 3, before: 0, quiet: false, ...info }, urgentRequestId: 'r1', urgentWaitSlot: heard({ status: 'open', ...d }), urgentStill: false,
    urgentAlertOutcome: urgentRequest.urgentAlertOutcome, urgentPushQuiet: () => false, israelNow: () => new Date(), nightWaitKey: () => null, nightSentKey: () => null, trNow, urgentAlertText: (o, n) => `${o} ${n}`,
  })())].filter((e) => e.type === 'T'));
  const atFirst = says({});
  assert.doesNotMatch(atFirst, /^sent/);
  assert.equal(says({ pushedCleaners: ['a', 'b'] }), 'sent 2');
  // Those an earlier request of his rang are written there with the new one: nobody was rung for this.
  assert.equal(says({ pushedCleaners: ['a', 'b'], alertedBefore: ['a', 'b'] }), atFirst);
  assert.equal(says({ pushedCleaners: ['a', 'b', 'c'], alertedBefore: ['a', 'b'] }), 'sent 1');
  // What was said at the sending is not taken down by a list that is behind it.
  assert.equal(says({ pushedCleaners: ['a'] }, { sent: 2 }), 'sent 2');
});

// ── The provider's profile, and the support chat ────────────────────────────

test('the provider\'s own words are whole, thirty of them, and with none there is no empty card', () => {
  const jsx = cut(home, "!!String(cleaner.bio || '').trim() && (", '\n          )}', 'about her').slice(0, -1);
  const drawn = (bio) => screenPart(`const About = () => (${jsx});`, 'About', { View: 'View', T: 'T', s: {}, t: he, cleaner: { bio } })();
  for (const none of [undefined, '', '  \n']) assert.ok(!drawn(none), JSON.stringify(none));
  const words = (n) => Array.from({ length: n }, (_, i) => `מילה${i}`).join(' ');
  const text = (bio) => [...elements(drawn(bio))].filter((e) => e.type === 'T').at(-1);
  assert.deepEqual([wordsOf(text(words(30))), text(words(30)).props.numberOfLines], [words(30), undefined]);
  assert.equal(wordsOf(text(words(31))), `${words(30)}...`);
});

test('the support chat stays on its answer in every language', () => {
  const src = cut(read('app/support.tsx'), "if (resp.navigateTo && resp.text.endsWith('…')) {", '\n        }', 'the leaving');
  const leaves = (resp) => { let to = null; screenPart(`const go = () => { ${src} };`, 'go', { resp, setTimeout: (fn) => fn(), router: { push: (x) => { to = x; } } })(); return to; };
  const soon = { id: 'b1', status: 'confirmed', bookingDate: '2099-01-05', startTime: '10:00', hours: 2, cleanerName: 'P', clientName: 'C' };
  const ask = { en: ['How do I book?', 'My bookings', 'Update my availability'], ru: ['Как заказать?', 'Мои заказы', 'Обновить доступность'], ar: ['كيف أحجز؟', 'حجوزاتي', 'تحديث أوقات التوفر'], fr: ['Comment réserver ?', 'Mes réservations', 'Mettre à jour mes disponibilités'], hi: ['बुकिंग कैसे करें?', 'मेरी बुकिंग', 'उपलब्धता अपडेट करें'], uk: ['Як замовити?', 'Мої замовлення', 'Оновити доступність'] };
  for (const lang of BOT_LANGS) {
    const say = (text, role) => botReplyI18n(text, { userName: 'C', role, activeBooking: soon, allBookings: [soon], product: 'app' }, lang);
    const [book, mine, hours] = ask[lang];
    const answers = [say(book, 'client'), say(mine, 'client'), say(mine, 'cleaner')];
    assert.deepEqual(answers.map((r) => !!r.navigateTo), [true, true, true], `${lang}: the answers that used to run away`);
    assert.deepEqual(answers.map(leaves), [null, null, null], lang);
    // It said "taking you to your profile…" and went, as in no Hebrew answer.
    assert.equal(say(hours, 'cleaner').navigateTo, '/profile', lang);
    assert.equal(leaves(say(hours, 'cleaner')), null, lang);
  }
});
