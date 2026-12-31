// The client's payment sheet and rating window (lib/PaySheet, lib/RateWindow),
// run as they are and pressed (test/drawn.mjs): what closes them by itself, what
// "I paid" writes, what is said, and what a screen reader is given. Faults found
// by the review of 24.12.2026. When they open is test/clientBanner.test.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { SETTLE_FROM } from '../.tsbuild/jobBanner.mjs';
import * as jobBanner from '../.tsbuild/jobBanner.mjs';
import * as bookingSlot from '../.tsbuild/bookingSlot.mjs';
import * as payWays from '../.tsbuild/payWays.mjs';
import * as bitLine from '../.tsbuild/bitLine.mjs';
import * as docShape from '../.tsbuild/docShape.mjs';
import * as within from '../.tsbuild/within.mjs';
import { settleWords } from '../.tsbuild/settleWords.mjs';
import { liveJob } from '../.tsbuild/liveJob.mjs';
import { loadLib, mount, parts } from './drawn.mjs';

const he = settleWords('he');
const job = (over = {}) => ({
  id: 'b1', clientUid: 'c1', cleanerId: 'p1', cleanerName: 'דנה', status: 'done', bookingDate: SETTLE_FROM,
  startTime: '10:00', hours: 3, total: 240, payment: 'bit', ...over,
});
const colors = new Proxy({}, { get: (_o, k) => String(k) });
const t = { cleanerLabel: 'נותן השירות', chatBtn: 'צ׳אט', closeBtn: 'סגור', phoneLabel: 'טלפון', starsOutOfAria: '{n} מתוך 5', errBoundaryTitle: 'משהו השתבש' };
const language = { __esModule: true, T: 'T', useAppColors: () => colors, useLanguage: () => ({ t, lang: 'he', highContrast: false }) };
const buttons = { BTN: {}, BTN_SM: {} };
const settleParts = loadLib('lib/settleParts.tsx', { react: { __esModule: true, default: {} }, 'react-native': parts(), './buttonStyles': buttons, './LanguageContext': language });

// ── Paying ──────────────────────────────────────────────────────────────────

const HER = { ways: ['bit', 'paybox', 'bank', 'cash'], bitLink: 'https://www.bitpay.co.il/app/me/ABC-123', payboxLink: '', phone: '0501234567', phoneFromProfile: false, bankName: 'דנה כהן', bankNum: '12', bankBranch: '600', bankAccount: '123456' };

// Its own piece, drawn in place: it holds nothing but "did not open" (test/payAsked.test.mjs).
const PayAsked = (open) => loadLib('lib/PayAsked.tsx', {
  react: { __esModule: true, default: {}, useState: (x) => [x, () => {}] }, 'react-native': parts({ Linking: { openURL: open } }), './LanguageContext': language,
  './logError': { logError: assert.fail }, './payWays': payWays, './settleParts': settleParts, './settleWords': { settleWords },
});

/**
 * The sheet, opened on `b`. `doc`: the booking as the server has it. `hold`:
 * no answer comes until `rig.go()`.
 */
async function pay(b, { details = HER, doc = b, hold = false, open = async () => {}, ...props } = {}) {
  const log = { writes: [], copied: [], opened: [], marked: [], closed: 0, errors: [], chat: [], reads: 0 };
  const server = { doc };
  let go;
  const held = new Promise((yes) => { go = yes; });
  const rig = mount((hooks) => {
    const react = { __esModule: true, default: {}, ...hooks };
    return loadLib('lib/PaySheet.tsx', {
      react, 'react-native': parts({ Clipboard: { setString: (x) => log.copied.push(x) }, Linking: { openURL: (x) => { log.opened.push(x); return open(); } } }),
      'firebase/firestore': {
        doc: (_db, ...p) => p.join('/'),
        runTransaction: async (_db, fn) => {
          if (hold) await held;
          const writes = [];
          await fn({ get: async (ref) => ({ ref, exists: () => !!server.doc, data: () => server.doc }), update: (ref, d) => writes.push([ref, d]) });
          for (const [ref, d] of writes) { log.writes.push([ref, d]); server.doc = { ...server.doc, ...d }; }
        },
      },
      './SettleSheet': { SettleSheet: 'SettleSheet' }, './settleParts': settleParts, './firebase': { db: {} }, './LanguageContext': language,
      './logError': { logError: (where, err) => log.errors.push([where, String(err?.message)]) },
      './PayAsked': PayAsked(async (x) => { log.opened.push(x); }),
      './payDetails': { loadPayDetails: async () => { log.reads++; if (!details) throw new Error('offline'); return details; } },
      './payWays': payWays, './settleWords': { settleWords }, './bookingSlot': bookingSlot, './docShape': docShape, './within': within,
    }).PaySheet;
  }, { b, onClose: () => { log.closed++; }, onMarked: (m) => log.marked.push(m), onChat: (x) => log.chat.push(x.id), ...props });
  await rig.answered();
  return Object.assign(rig, { log, server, go });
}

test('settled elsewhere while it is open: she has the money, or he marked it on another phone', async () => {
  for (const now of [{ paymentStatus: 'paid' }, { clientPaidAt: 'x', clientPaidWith: 'bit', clientPaidAmount: 240 }]) {
    const rig = await pay(job());
    rig.press(he.way('bit')).press(he.iPaid);
    rig.set({ b: job(now) });
    assert.deepEqual([rig.log.marked, rig.log.closed], [[he.paid], 0], 'it goes, and says why');
    // Behind another window of the home screen: nobody was looking at it.
    const behind = await pay(job(), { visible: false });
    behind.set({ b: job(now) });
    assert.deepEqual([behind.log.marked, behind.log.closed], [[], 1]);
  }
});

test('called off, said never to have taken place, back on the board, or gone: the sheet goes', async () => {
  for (const b of [job({ status: 'cancelled' }), job({ clientNoShowAt: 'x' }), job({ status: 'pending', cleanerId: '' }), liveJob(job(), [])]) {
    const rig = await pay(job());
    assert.equal(rig.log.closed, 0);
    rig.set({ b });
    assert.deepEqual([rig.log.marked, rig.log.closed], [[], 1]);
  }
});

test('its own save: the mark comes back with the booking before the answer, and the sheet waits for the answer', async () => {
  const rig = await pay(job(), { hold: true });
  rig.press(he.iPaid).press(he.yesPaid);
  rig.set({ b: job({ clientPaidAt: 'x', clientPaidWith: 'bit', clientPaidAmount: 240 }) });
  assert.deepEqual([rig.log.marked, rig.log.closed], [[], 0]);
  assert.ok(rig.says('\u2066₪240\u2069'), 'the amount stands meanwhile');
  rig.go();
  await rig.answered();
  assert.equal(rig.log.marked[0], he.marked);
  assert.equal(rig.log.closed, 0);
});

test('the question names the way pressed last, and that is what is saved', async () => {
  const rig = await pay(job());
  rig.press(he.iPaid);
  assert.ok(rig.says(he.askPaid('bit', 240)));
  rig.press(he.way('bank'));
  assert.ok(!rig.says(he.askPaid('bit', 240)), 'the question went with the way it asked about');
  rig.press(he.iPaid).press(he.yesPaid);
  await rig.answered();
  const [ref, wrote] = rig.log.writes[0];
  assert.equal(ref, 'bookings/b1');
  assert.deepEqual([wrote.clientPaidWith, wrote.clientPaidAmount], ['bank', 240]);
  assert.deepEqual(rig.log.marked, [he.marked]);
});

test('more time approved while it is open: from the start, on the new amount', async () => {
  const rig = await pay(job());
  rig.press(he.way('bit')).press(he.iPaid);
  assert.deepEqual(rig.log.copied, ['240']);
  rig.set({ b: job({ total: 320, hours: 4 }) });
  assert.ok(rig.says('\u2066₪320\u2069'));
  assert.ok(!rig.texts().some((x) => x.includes(he.amountCopied)), 'nothing says that 320 was copied');
  assert.ok(!rig.says(he.askPaid('bit', 320)), 'and nothing asks whether 320 was paid');
  assert.ok(rig.button(he.way('paybox')), 'her ways, again');
});

test('a mark from another phone is never taken back down, nor written twice', async () => {
  // The other phone: one more hour approved, and all of ₪320 marked. This one still holds ₪240.
  const rig = await pay(job(), { doc: job({ total: 320, clientPaidAt: 'x', clientPaidWith: 'bit', clientPaidAmount: 320 }) });
  rig.press(he.iPaid).press(he.yesPaid);
  await rig.answered();
  assert.deepEqual([rig.log.writes, rig.log.marked], [[], [he.marked]]);
  // One more hour that this sheet has not heard of: what it asked about is marked, and ₪80 stays due.
  const late = await pay(job(), { doc: job({ total: 320 }) });
  late.press(he.iPaid).press(he.yesPaid);
  await late.answered();
  assert.equal(late.log.writes[0][1].clientPaidAmount, 240);
  assert.equal(payWays.amountDue(late.server.doc), 80);
});

test('no answer in time: said, and the sheet can be closed again', async (ctx) => {
  ctx.mock.timers.enable({ apis: ['setTimeout'] });
  const rig = await pay(job(), { hold: true });
  rig.press(he.iPaid).press(he.yesPaid);
  const shut = () => rig.all().find((e) => e.type === 'SettleSheet').props.onBack();
  shut();
  ctx.mock.timers.tick(11_999); await rig.answered();
  assert.deepEqual([rig.says(he.markFailed), rig.log.closed], [false, 0]);
  ctx.mock.timers.tick(1); await rig.answered();
  assert.equal(rig.says(he.markFailed), true);
  shut();
  assert.equal(rig.log.closed, 1);
});

test('refused: said, the sheet stays, and "yes" can be pressed again', async () => {
  const rig = await pay(job(), { doc: null });
  rig.press(he.iPaid).press(he.yesPaid);
  await rig.answered();
  assert.ok(rig.says(he.markFailed));
  assert.deepEqual([rig.log.marked, rig.log.closed], [[], 0]);
  assert.deepEqual(rig.log.errors, [['paySheet:mark', 'paySheet: no such booking']]);
  rig.server.doc = job();
  rig.press(he.yesPaid);
  await rig.answered();
  assert.deepEqual(rig.log.marked, [he.marked]);
});

test('what to do in Bit stays when something else is copied; "copied" only while it is', async () => {
  const rig = await pay(job(), { details: { ...HER, bitLink: '' } });
  rig.press(he.way('bit'));
  assert.deepEqual(rig.log.copied, ['0501234567']);
  assert.ok(rig.says(`${he.phoneCopied} ${he.stepsPhone('bit', 240)}`));
  rig.press(he.copyAmount);
  assert.ok(rig.says(he.stepsPhone('bit', 240)));
  assert.ok(!rig.texts().some((x) => x.includes(he.phoneCopied)));
  // With her own link: the amount, by the press on Bit.
  const link = await pay(job());
  link.press(he.way('bit'));
  assert.ok(link.says(`${he.amountCopied} ${he.stepsLink('bit', 'דנה', 240)}`));
});

test('Bit did not open: said in those words, and logged without her link', async () => {
  const rig = await pay(job(), { open: async () => { throw new Error('No app for https://www.bitpay.co.il/app/me/ABC-123'); } });
  rig.press(he.way('bit'));
  await rig.answered();
  assert.ok(rig.says(he.openFailed));
  assert.ok(!rig.says(t.errBoundaryTitle));
  assert.ok(!JSON.stringify(rig.log.errors).includes('ABC-123'));
});

test('each "copy" says what it copies, her phone too', async () => {
  const phone = await pay(job(), { details: { ...HER, bitLink: '' } });
  phone.press(he.way('bit'));
  assert.ok(phone.button(`${he.copied} ${t.phoneLabel}`));
  const bank = await pay(job({ payment: 'bank' }));
  bank.press(he.way('bank'));
  for (const field of [he.bankHolder, he.bankNum, he.bankBranch, he.bankAccount]) assert.ok(bank.button(`${he.copy} ${field}`), field);
});

// ── A request she sent from her own Bit or PayBox (Ofek, 24.12.2026) ────────

const asked = (over = {}) => job({ payAskedBy: 'p1', payAskedWith: 'bit', payAskedAt: '2026-12-24T12:00:00.000Z', payAskedAmount: 240, ...over });
const line = he.askedLine('bit', 240);

test('a request stands: the sheet opens on it, and nothing on it pays a second time', async () => {
  const rig = await pay(asked());
  assert.ok(rig.says(line));
  assert.ok(rig.says('\u2066₪240\u2069'));
  // Not her ways, nor what is typed for them; her details are not asked for.
  for (const x of [...HER.ways.map(he.way), he.copyAmount, he.loading, he.askedOnce('bit')]) assert.ok(!rig.says(x), x);
  assert.equal(rig.log.reads, 0);
  assert.equal(rig.texts().filter((x) => x === he.iPaid).length, 1);
  // The app itself, bare: not her own link, and nothing on the clipboard.
  rig.press(he.openApp('bit'));
  assert.deepEqual([rig.log.opened, rig.log.copied], [[payWays.BIT_OPEN], []]);
  const box = await pay(asked({ payAskedWith: 'paybox' }));
  box.press(he.openApp('paybox'));
  assert.deepEqual([box.log.opened, box.log.copied], [[payWays.PAYBOX_OPEN], []]);
});

test('"I paid" on it: the same question and the same save, with the way that was asked', async () => {
  // Booked with cash, asked for in PayBox.
  const rig = await pay(asked({ payment: 'cash', payAskedWith: 'paybox' }), { hold: true });
  rig.press(he.iPaid);
  assert.ok(rig.says(he.askPaid('paybox', 240)));
  assert.ok(rig.button(he.openApp('paybox')), 'the app can still be opened');
  assert.ok(!rig.button(he.iPaid) && !rig.button(he.askedOther));
  rig.press(he.notYet).press(he.iPaid).press(he.yesPaid);
  // The mark comes back before the answer, and the request is over: the sheet stands as it was.
  rig.set({ b: asked({ payment: 'cash', payAskedWith: 'paybox', clientPaidAt: 'x', clientPaidWith: 'paybox', clientPaidAmount: 240 }) });
  assert.ok(rig.says(he.askedLine('paybox', 240)));
  assert.deepEqual([rig.log.reads, rig.log.marked, rig.log.closed], [0, [], 0]);
  rig.go();
  await rig.answered();
  const [ref, wrote] = rig.log.writes[0];
  assert.deepEqual([ref, wrote.clientPaidWith, wrote.clientPaidAmount], ['bookings/b1', 'paybox', 240]);
  assert.equal(rig.log.marked[0], he.marked);
});

test('from the banner: on the question, or on all the ways', async () => {
  const paid = await pay(asked(), { at: 'paid' });
  assert.ok(paid.says(line) && paid.says(he.askPaid('bit', 240)));
  assert.equal(paid.log.reads, 0);
  paid.press(he.notYet);
  assert.ok(paid.button(he.iPaid) && paid.button(he.askedOther), 'back on the request');
  const ways = await pay(asked(), { at: 'ways' });
  assert.ok(!ways.says(line));
  assert.ok(ways.says(he.askedOnce('bit')));
  for (const x of HER.ways) assert.ok(ways.button(he.way(x)), x);
  assert.equal(ways.log.reads, 1);
  // No request stands any more: as ever, and nothing is asked before anything was pressed.
  const late = await pay(job(), { at: 'paid' });
  assert.ok(late.button(he.way('bit')) && !late.says(he.askPaid('bit', 240)));
});

test('"another way": all of them, as ever, under a line that only one of the two is paid', async () => {
  const rig = await pay(asked());
  rig.press(he.askedOther);
  assert.ok(rig.says(he.loading));
  await rig.answered();
  assert.equal(rig.log.reads, 1);
  const order = [he.copyAmount, he.askedOnce('bit'), he.way('bit'), he.way('bank'), he.iPaid];
  assert.deepEqual(rig.texts().filter((x) => order.includes(x)), order);
  rig.press(he.way('bank'));
  assert.ok(rig.says(he.askedOnce('bit')), 'beside her account too');
  rig.press(he.iPaid).press(he.yesPaid);
  await rig.answered();
  assert.equal(rig.log.writes[0][1].clientPaidWith, 'bank');
});

test('a request that comes, or lapses, while the sheet is open', async () => {
  // In the middle of paying her: only the line is added, and the way pressed stays.
  const rig = await pay(job());
  rig.press(he.way('bit'));
  rig.set({ b: asked() });
  assert.ok(rig.says(he.askedOnce('bit')) && rig.button(he.openApp('bit')) && rig.button(he.otherWays));
  assert.ok(!rig.says(line));
  // More time was approved: the request is of another amount, and all of it is paid as ever.
  const late = await pay(asked(), { at: 'paid' });
  late.set({ b: asked({ total: 320, hours: 4 }) });
  await late.answered();
  assert.ok(!late.says(line) && !late.says(he.askPaid('bit', 240)) && !late.says(he.askedOnce('bit')));
  assert.ok(late.says('\u2066₪320\u2069') && late.button(he.way('bit')));
  assert.equal(late.log.reads, 1);
  // She has the money, or it was called off: the sheet goes, and her details are not asked for on the way.
  for (const [over, said] of [[{ paymentStatus: 'paid' }, [he.paid]], [{ status: 'cancelled' }, []]]) {
    const gone = await pay(asked());
    gone.set({ b: asked(over) });
    assert.deepEqual([gone.log.marked, gone.log.reads], [said, 0]);
  }
});

// ── Rating ──────────────────────────────────────────────────────────────────

class AlreadyRatedError extends Error {}
function rate(b, props = {}) {
  const log = { sent: [], done: [], already: 0, closed: 0, later: 0, errors: [] };
  let yes, no;
  const rig = mount((hooks) => loadLib('lib/RateWindow.tsx', {
    react: { __esModule: true, default: {}, ...hooks },
    'react-native': parts({ Animated: { Text: 'Animated.Text', sequence: () => ({ start() {} }), timing: () => 0, spring: () => 0 } }),
    './DirTextInput': { __esModule: true, default: 'TextInput' }, './SettleSheet': { SettleSheet: 'SettleSheet' }, './buttonStyles': buttons,
    './jobBanner': jobBanner, './ClientJobBanner': { shortDay: (d) => String(d) }, './LanguageContext': language, './bookingSlot': bookingSlot,
    './logError': { logError: (where) => log.errors.push(where) }, './PlainText': { TEXT_FACE: {} }, './settleWords': { settleWords },
    './useAnimatedValue': { useAnimatedValues: (n) => Array(n).fill(0) },
    './reviews': { AlreadyRatedError, submitReview: (x) => { log.sent.push(x); return new Promise((a, c) => { yes = a; no = c; }); } },
  }).RateWindow, { b, onClose: () => { log.closed++; }, onLater: () => { log.later++; }, onDone: (n) => log.done.push(n), onAlready: () => { log.already++; }, ...props });
  return Object.assign(rig, { log, yes: async () => { yes(); return rig.answered(); }, no: async (e) => { no(e); return rig.answered(); } });
}

test('rated elsewhere while it is open: it goes, and says so; behind another window, without a word', () => {
  const rig = rate(job());
  rig.press('4 מתוך 5');
  rig.set({ b: job({ cleanerRating: 5 }) });
  assert.deepEqual([rig.log.already, rig.log.closed], [1, 0]);
  const behind = rate(job(), { visible: false });
  behind.set({ b: job({ cleanerRating: 5 }) });
  assert.deepEqual([behind.log.already, behind.log.closed], [0, 1]);
  for (const b of [job({ status: 'cancelled' }), job({ clientNoShowAt: 'x' }), liveJob(job(), [])]) {
    const gone = rate(job());
    gone.set({ b });
    assert.deepEqual([gone.log.already, gone.log.closed], [0, 1]);
  }
});

test('its own score, back with the booking before the answer, does not close it', async () => {
  const rig = rate(job());
  rig.press('5 מתוך 5').press(he.rateSend);
  assert.deepEqual(rig.log.sent, [{ cleanerId: 'p1', bookingId: 'b1', rating: 5, text: '' }]);
  rig.set({ b: job({ cleanerRating: 5 }) });
  assert.deepEqual([rig.log.already, rig.log.closed, rig.log.done], [0, 0, []]);
  await rig.yes();
  assert.deepEqual(rig.log.done, [5]);
});

test('the send found a score there already: said in the window, which stays until it is closed', async () => {
  const rig = rate(job());
  rig.press('5 מתוך 5').press(he.rateSend);
  await rig.no(new AlreadyRatedError());
  rig.set({ b: job({ cleanerRating: 2 }) });
  assert.ok(rig.says(he.rateAlready));
  assert.deepEqual([rig.log.already, rig.log.closed], [0, 0]);
  rig.press(t.closeBtn);
  assert.equal(rig.log.closed, 1);
});

test('the stars: a rating of one to five to a screen reader, and all five on the phone with the largest text', () => {
  const rig = rate(job());
  const group = rig.all().find((e) => e.props.accessibilityRole === 'radiogroup');
  assert.equal(group.props.accessibilityLabel, he.rateTitle);
  rig.press('3 מתוך 5');
  const stars = rig.all().filter((e) => e.props.accessibilityRole === 'radio');
  assert.deepEqual(stars.map((e) => e.props.accessibilityLabel), [1, 2, 3, 4, 5].map((n) => `${n} מתוך 5`));
  assert.deepEqual(stars.map((e) => e.props.accessibilityState.checked), [false, false, true, false, false]);
  const drawn = rig.all().filter((e) => e.type === 'Animated.Text');
  assert.equal(drawn.length, 5);
  // The star is about 1.02 of its size wide; four gaps of 6; a phone of 320 less the sheet's 20 a side.
  for (const e of drawn) assert.ok(5 * 1.02 * e.props.style.fontSize * e.props.maxFontSizeMultiplier + 4 * 6 <= 320 - 40);
});

test('a star says its number in every language of the app', () => {
  const src = fs.readFileSync(new URL('../lib/translations.ts', import.meta.url), 'utf8');
  const at = src.indexOf('const STAR_TEXT');
  assert.ok(at > 0);
  for (const l of ['he', 'en', 'ru', 'ar', 'fr', 'hi', 'uk']) assert.match(src.slice(at), new RegExp(`\\b${l}: '[^']*\\{n\\}[^']*'`), l);
});

// ── Their frame ─────────────────────────────────────────────────────────────

/** The frame, with nothing in it. `at`: how far down it stands; a spring has already come back. */
const frame = (props, at = { y: 0 }) => mount((hooks) => loadLib('lib/SettleSheet.tsx', {
  react: { __esModule: true, default: {}, ...hooks }, 'react-native': parts({
    useWindowDimensions: () => ({ height: 800 }), StyleSheet: { absoluteFill: {} }, PanResponder: { create: (o) => ({ panHandlers: o }) },
    Animated: { View: 'Animated.View', spring: (v, to) => ({ start: () => v.setValue(to.toValue) }) },
  }),
  'react-native-safe-area-context': { useSafeAreaInsets: () => ({ bottom: 0 }) }, './LanguageContext': language, './useAnimatedValue': { useAnimatedValue: () => ({ setValue: (y) => { at.y = y; } }) },
}).SettleSheet, { children: null, ...props });

test('the frame: a screen reader has a way out, by the escape gesture and by a named button', () => {
  const log = [];
  const sheet = (props) => frame({ onBack: () => log.push('back'), ...props });
  const rig = sheet({ onBackdrop: () => log.push('beside') });
  rig.all().find((e) => e.props.accessibilityViewIsModal).props.onAccessibilityEscape();
  const out = rig.button(t.closeBtn);
  assert.equal(out.props.accessible, true);
  out.props.onPress();
  assert.deepEqual(log, ['back', 'beside']);
  // A line is typed: beside it nothing closes, and neither does the handle.
  assert.equal(sheet({}).all().find((e) => e.props.accessibilityLabel === t.closeBtn).props.accessible, false);
});

// 31.12.2026, seen on an iPhone: the line over the sheet looks like a handle, and did not come with the finger.
test('the frame: its handle is one: it comes down with the finger, closes far enough or fast enough, and goes back', () => {
  const log = [], at = { y: 0 };
  const drag = (rig, dy, vy = 0.1) => {
    const hand = rig.all().find((e) => e.props.onMoveShouldSetPanResponder)?.props;
    assert.ok(hand, 'the handle answers to a drag');
    if (!hand.onMoveShouldSetPanResponder(null, { dy })) return null;
    hand.onPanResponderMove(null, { dy });
    const was = at.y;
    hand.onPanResponderRelease(null, { dy, vy });
    return [was, at.y, log.splice(0).join()];
  };
  const rig = frame({ onBack: () => log.push('back'), onBackdrop: () => log.push('old') }, at);
  rig.set({ onBackdrop: () => log.push('beside') });
  assert.equal(drag(rig, 3), null, 'a press is a press');
  assert.equal(drag(rig, -60), null, 'and it does not go up');
  assert.deepEqual(drag(rig, 60), [60, 0, ''], 'let go too soon: back in its place');
  assert.deepEqual(drag(rig, 120), [120, 0, 'beside'], 'as a press outside, by what is on the screen now');
  assert.deepEqual(drag(rig, 30, 1.5), [30, 0, 'beside'], 'a flick');
  // A line is typed: beside it nothing closes, and the handle stays too.
  rig.set({ onBackdrop: undefined });
  assert.equal(drag(rig, 200), null);
});

// ── The Bit card in the chat ────────────────────────────────────────────────

/** One chat's Bit lines, as a screen draws them. `rig.news(id, b)`: what the server says of a booking; `b` an error: refused. */
function bitChat(messages, { uid = 'c1', payer = true } = {}) {
  const notes = []; const errors = []; const on = {}; let rows = 0;
  const rig = mount((hooks) => {
    const { BitCard, useBitCards } = loadLib('lib/BitCard.tsx', {
      react: { __esModule: true, default: {}, useMemo: (f) => f(), ...hooks }, 'react-native': parts({ StyleSheet: { create: (x) => x } }),
      'firebase/firestore': { doc: (_db, ...p) => p.join('/'), onSnapshot: (ref, ok, no) => { on[ref] = { ok, no }; return () => { delete on[ref]; }; } },
      './LanguageContext': language, './PaySheet': { PaySheet: 'PaySheet' }, './bitLine': bitLine, './buttonStyles': buttons, './docShape': docShape,
      './firebase': { auth: { currentUser: { uid } }, db: {} }, './jobBanner': jobBanner, './logError': { logError: (w) => errors.push(w) },
      './payWays': payWays, './settleWords': { settleWords }, './trNow': { trLang: () => 'he', trNow: (k) => k }, './useNow': { useNow: () => Date.parse(`${SETTLE_FROM}T18:00:00Z`) },
    });
    return ({ messages: list, chat }) => {
      const bits = useBitCards(list, chat, (x) => notes.push(x));
      rows = bits.rows.length;
      return [bits.rows.map((m) => (m.type === 'bit_payment' ? BitCard({ m, job: bits.jobOf(m), onPay: payer ? bits.pay : undefined }) : { type: 'T', props: { children: m.text }, key: m.id })), bits.sheet];
    };
  }, { messages, chat: 'c1_p1' });
  const news = (id, b) => {
    const { ok, no } = on[`bookings/${id}`];
    if (b instanceof Error) no(b); else ok({ exists: () => !!b, data: () => b, id });
    return rig.draw();
  };
  return Object.assign(rig, { notes, errors, on, news, rows: () => rows, sheet: () => rig.all().find((e) => e.type === 'PaySheet') });
}
const bitMsg = (over = {}) => ({ id: 'm1', type: 'bit_payment', amount: 240, bookingId: 'b1', fromUid: 'c1', ...over });

test('the Bit card: the sheet has the live booking, "marked" is the chat\'s own line, and the card looks as on the website', () => {
  const rig = bitChat([bitMsg()]);
  rig.news('b1', job());
  assert.ok(rig.says('payBit'));
  assert.equal(rig.button(he.pay(240)).props.style.backgroundColor, '#185FA5');
  rig.press(he.pay(240));
  assert.equal(rig.sheet().props.b.total, 240);
  rig.news('b1', job({ total: 300 }));
  assert.equal(rig.sheet().props.b.total, 300);
  rig.sheet().props.onMarked(he.marked); rig.draw();
  assert.deepEqual([rig.notes, rig.sheet()], [[he.marked], undefined]);
  assert.ok(!rig.says(he.marked));
  // A push of another chat turns the window into it, or closes it (lib/openChat).
  for (const chat of ['c1_p2', '']) {
    rig.set({ chat: 'c1_p1' }).press(he.pay(300));
    assert.ok(rig.sheet());
    assert.equal(rig.set({ chat }).sheet(), undefined, 'the sheet goes with its chat');
  }
});

test('…and only what its booking says: nothing before it is read or approved, nor once it is called off', () => {
  const rig = bitChat([{ id: 't', text: 'שלום' }, bitMsg()]);
  assert.deepEqual([rig.texts(), rig.rows()], [['שלום'], 1], 'not read yet, and no empty bubble');
  assert.deepEqual(rig.news('b1', job({ status: 'pending' })).texts(), ['שלום'], 'waits for her');
  assert.deepEqual(rig.news('b1', job({ status: 'confirmed', bookingDate: '2099-01-01', total: 320 })).texts(), ['שלום', 'payBit', '₪320'], 'approved: what was agreed, and no button before the day');
  rig.news('b1', job());
  rig.press(he.pay(240));
  rig.news('b1', job({ status: 'cancelled' }));
  assert.deepEqual([rig.texts(), rig.sheet().props.b.status], [['שלום'], 'cancelled'], 'the card goes; an open sheet is told');
  // Hers: the amount and no button. A booking the rules close to her is no fault.
  const hers = bitChat([bitMsg()], { uid: 'p1', payer: false });
  assert.deepEqual(hers.news('b1', job()).texts(), ['payBit', '₪240']);
  hers.news('b1', Object.assign(new Error('x'), { code: 'permission-denied' }));
  assert.deepEqual([hers.texts(), hers.errors], [[], []]);
  hers.news('b1', Object.assign(new Error('x'), { code: 'unavailable' }));
  assert.deepEqual(hers.errors, ['bitCard:booking']);
  assert.deepEqual(Object.keys(bitChat([bitMsg(), bitMsg({ id: 'm2' }), bitMsg({ id: 'm3', bookingId: 'b/2' })]).on), ['bookings/b1'], 'one read a booking');
});
