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
import { elements, loadLib, mount, screenPart, windowParts, wordsOf } from './drawn.mjs';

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
    AvailabilityUnknownError, bookingLock: { current: false }, sendRun: { current: 0 }, unsentRef: { current: '' }, unsubBookingRef: { current: null }, onClose() {}, israelNow: () => new Date(2027, 0, 5, passes ? 11 : 9), ymd: () => '2027-01-05', setAnnouncedBooking() {},
    ...quietSets, setSaving: (v) => { s.saving = v; }, setDayRead() {}, selectedDateTime: new Date(2027, 0, 5, 10), localDateStr: '2027-01-05', startHour: 10, hours: 2, cleaner: { uid: 'p', name: 'שרה' }, auth: { currentUser: { uid: 'c' } },
    clashingRequests: async () => clash, postOnly: (c) => c.length === 1 && c[0].kind === 'post', urgentOnly: (c) => c.length > 0 && c.every((x) => x.kind === 'urgent'), clashText: () => 'clash', postSwapText: () => 'post?',
    // What the server says of her at the press (lib/orderFacts; its own rules: test/orderFacts.test.mjs).
    herNow: async () => { const b = await busy; if (b === 'unknown') throw new AvailabilityUnknownError(); if (b === 'broken') throw new Error('x'); return b; },
    refusedNow: (_seen, now) => (now ? (now === true ? { why: 'taken' } : now.why ? now : { why: now }) : null), setHerRead: (f) => { s.read = f(s.read ?? 0); }, serviceTypes: [], payment: 'cash', offHours: (no) => s.said.push(`hours ${no.start}`),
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
    ['her price, or what he ordered, is otherwise now', { busy: 'changed' }, [he.stMovedOther]],
    ['she turned herself off', { busy: 'off' }, [he.notAvailBtn]],
    ['her account is not there any more', { busy: 'gone' }, [he.cleanerNotFound]],
    ['she has no price', { busy: 'noPrice' }, [he.noPriceCantBook]],
    ['she does not work then', { busy: { why: 'hours', start: 12 } }, ['hours 12']],
    ['her hours were not read', { busy: 'unknown' }, [he.availabilityUnknownMsg]],
    ['or something broke', { busy: 'broken' }, [he.availabilityUnknownMsg]],
  ]) {
    const p = press(o);
    await p.done;
    assert.deepEqual([p.state(), p.s.sent, p.s.said], [[false, false], false, says], what);
    // …and the form reads her again, so that what it shows is what was answered (1.1.2027).
    assert.equal(p.s.read ?? 0, o.busy && o.busy !== 'unknown' && o.busy !== 'broken' ? 1 : 0, what);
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
  const s = { alerts: [], cancelled: 0, closed: 0, went: [], kb };
  const names = Object.fromEntries(['T', 'View', 'ScrollView', 'TouchableOpacity', 'ActivityIndicator', 'KeyboardAvoidingView', 'InlineBookingChat'].map((k) => [k, k]));
  s.rig = mount(() => () => screenPart(`const drawn = () => { ${cut(home, '  const noSentButtons =', ';\n', 'the buttons')} ${cut(home, `  ${from}`, '\n  }\n', 'the window')} };`, 'drawn', {
    ...windowParts, ...names, Platform: { OS }, C: {}, BTN: {}, TEXT, t: he, lang: 'he', trNow, trLang: () => 'he', isRtlNow: () => true, addressText: (x) => x, settleWords: () => ({ hours: (n) => `${n}` }), insets: { bottom: 0 }, visible: true, sending: '',
    showWaiting: true, showSuccess: true, bookedDetails: { name: 'שרה', hours: 2, total: 160, cleanerUid: 'p', startTime: '10:00', dateStr: '5.1', address: 'x' }, cancellingBooking: false, bookingKeys: { up: s.kb }, sentScroll: {}, sentLine: { onScroll: 'the hook' },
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
    // Where the line stands is lib/useLineInSight's (below).
    for (const w of [down, up, iphone]) assert.equal(w.rig.all().find((e) => e.type === 'ScrollView').props.onScroll, 'the hook');
  }
  assert.ok(home.includes("const sentLine = useLineInSight(sentScroll, !bookedDetails ? '' : showWaiting ? 'wait' : showSuccess ? 'done' : '', bookingKeys.up, inlineChat.load !== 'wait');"));
  // Nothing of it inside a scroll that lifts nothing.
  assert.doesNotMatch(cut(home, 'function InlineBookingChat({', '\n}\n', 'the chat'), /<KeyboardAvoidingView/);
});

/** That window's scroll as the phone keeps it: `room` high, its content `tall`, with the iPhone's keyboard as an inset. */
async function sentScrolled(props, { room, tall }) {
  const s = { y: 0, room, tall, inset: 0, went: [], dismissed: 0 };
  const end = () => Math.max(0, s.tall + s.inset - s.room);
  const moved = (y) => { s.y = y; s.rig.all()[0].props.onScroll({ nativeEvent: { contentSize: { height: s.tall }, contentOffset: { y }, contentInset: { bottom: s.inset }, layoutMeasurement: { height: s.room } } }); };
  const ref = { current: { scrollToEnd: () => { s.went.push('end'); moved(end()); }, scrollTo: ({ y }) => { s.went.push(y); moved(y); } } };
  s.rig = mount((hooks) => {
    const { useLineInSight } = loadLib('lib/useLineInSight.ts', { react: hooks, 'react-native': { Keyboard: { dismiss: () => { s.dismissed += 1; s.went.push('keyboard'); } } } });
    return (p) => ({ type: 'ScrollView', props: useLineInSight(ref, p.win, p.up, p.loaded) });
  }, { win: 'wait', up: false, loaded: false, ...props });
  const on = () => s.rig.all()[0].props;
  return Object.assign(s, {
    moved,
    size: (t) => { s.tall = t; on().onContentSizeChange(390, t); },
    resize: (r) => { s.room = r; on().onLayout({ nativeEvent: { layout: { height: r } } }); },
    wait: (ms) => new Promise((ok) => { setTimeout(ok, ms); }),
  });
}
const opened = async (o) => { const s = await sentScrolled({}, o); s.resize(o.room); s.size(o.tall); s.rig.set({ loaded: true }); await s.wait(330); return s; };

test('the line of that window stays in sight as the chat grows, with the keyboard down too', async () => {
  // All of it on screen: an answer, then a photo.
  const s = await opened({ room: 700, tall: 700 });
  s.size(740);
  assert.deepEqual(s.went, ['end'], 'the line slid half behind the button');
  s.size(880);
  assert.deepEqual(s.went, ['end', 'end']);
  assert.equal(s.y, 180);
  // He went up to read: nothing moves him, and back at the end it is as before.
  s.moved(60); s.size(960); s.size(1000);
  assert.deepEqual([s.went.length, s.y], [2, 60]);
  s.moved(290); s.size(1040);
  assert.deepEqual([s.went.length, s.y], [3, 340]);
  // A small phone, where it is longer than the screen from the start: its headline stays.
  const small = await opened({ room: 500, tall: 640 });
  small.size(700);
  assert.deepEqual(small.went, []);
  // What fills the window as it opens (the chat's strip, once it was sent) moves nothing.
  const fills = await sentScrolled({}, { room: 600, tall: 600 });
  fills.resize(600); fills.size(600); fills.size(650); fills.rig.set({ loaded: true }); fills.size(660);
  assert.deepEqual(fills.went, []);
  for (const x of [s, small, fills]) x.rig.leave();
});

test('while he writes there: to the line, and further up the first answers do not pull him down', async () => {
  for (const ios of [true, false]) {
    const s = await opened({ room: 700, tall: 700 });
    const keyboard = () => { if (ios) s.inset = 300; else s.resize(460); };
    keyboard(); s.rig.set({ up: true });
    await s.wait(150);
    assert.deepEqual(s.went, ['end'], 'the keyboard came up');
    s.size(760);
    assert.deepEqual(s.went, ['end', 'end'], 'an answer, and the line slid under the keyboard');
    s.moved(20);
    s.size(820); s.size(900);
    assert.deepEqual([s.went.length, s.y], [2, 20], ios ? 'iPhone' : 'Android');
    s.rig.leave();
  }
});

test('approved while he was writing: the confirmed window opens at its top, with the keyboard away', async () => {
  const s = await opened({ room: 700, tall: 700 });
  s.inset = 300; s.rig.set({ up: true }); await s.wait(150);
  s.size(1000);
  assert.equal(s.y, 600);
  s.went.length = 0;
  s.rig.set({ win: 'done' });
  assert.deepEqual(s.went, ['keyboard', 0], 'it kept the scroll of the other window, and its headline was cut');
  s.size(1060);                                            // it is the longer of the two
  s.inset = 0; s.rig.set({ up: false });
  await s.wait(330);
  assert.deepEqual([s.went, s.y], [['keyboard', 0], 0]);
  // Approved in the very moment the keyboard comes up: what was about to go to the end does not.
  const now = await opened({ room: 700, tall: 900 });
  now.inset = 300; now.rig.set({ up: true }); now.rig.set({ win: 'done' });
  await now.wait(150);
  assert.deepEqual(now.went, ['keyboard', 0]);
  for (const x of [s, now]) x.rig.leave();
});

test('a chat\'s list under what comes back with the keyboard gone stays on its last message', () => {
  const went = [];
  const ref = { current: { scrollToEnd: () => went.push('end') } };
  const rig = mount((hooks) => {
    const { useStickToEnd } = loadLib('lib/useStickToEnd.ts', { react: hooks });
    return (p) => ({ type: 'List', props: useStickToEnd(ref, p.key) });
  }, { key: 'c:5' });
  const on = () => rig.all()[0].props;
  const room = (height) => on().onLayout({ nativeEvent: { layout: { height } } });
  const at = (y, height) => on().onScroll({ nativeEvent: { contentSize: { height: 600 }, contentOffset: { y }, layoutMeasurement: { height } } });
  room(700); on().onContentSizeChange();
  assert.deepEqual(went, ['end']);
  // The keyboard goes, the booking's details are back above the list: it showed the first messages.
  room(300);
  assert.deepEqual(went, ['end', 'end']);
  room(700);
  assert.equal(went.length, 2, 'a longer one shows its end by itself');
  // Further up, reading: left there.
  room(300); at(300, 300); at(100, 300);
  const before = went.length;
  room(200);
  assert.equal(went.length, before);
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
