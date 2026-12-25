// "Ask for payment", the provider's window (Ofek, 24.12.2026): lib/AskPaySheet and
// the line it sends (lib/sendChatLine), run as they are and pressed
// (test/drawn.mjs), on a stand-in database. And where the bookings open it, and
// what waits for what there (lib/useGone).
// The rules it stands on are test/settle.test.mjs; "end the cleaning", which opens
// it by itself, is test/bitCard.test.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import ts from 'typescript';
import { askOffered, SETTLE_FROM } from '../.tsbuild/jobBanner.mjs';
import * as firstName from '../.tsbuild/firstName.mjs';
import * as bookingSlot from '../.tsbuild/bookingSlot.mjs';
import * as payWays from '../.tsbuild/payWays.mjs';
import * as within from '../.tsbuild/within.mjs';
import { settleWords, SETTLE_LANGS } from '../.tsbuild/settleWords.mjs';
import { liveJob } from '../.tsbuild/liveJob.mjs';
import { todayYmd } from '../.tsbuild/workDiary.mjs';
import translations from '../.tsbuild/translations.mjs';
import { compileTsx, h, loadLib, mount, parts } from './drawn.mjs';
import { cut } from './miniReact.mjs';

const read = (f) => fs.readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const he = settleWords('he');
const NUMBER = '0521234567';
const NOON = Date.parse(`${SETTLE_FROM}T12:00:00Z`);
const job = (over = {}) => ({
  id: 'b1', clientUid: 'c1', cleanerId: 'p1', clientName: 'אבי', cleanerName: 'דנה', status: 'done', bookingDate: SETTLE_FROM,
  startTime: '10:00', hours: 3, total: 240, payment: 'bit', phone: '+972 52-123-4567', ...over,
});
const colors = new Proxy({}, { get: (_o, k) => String(k) });
const t = { clientWord: 'לקוח', chatBtn: 'צ׳אט', phoneLabel: 'טלפון' };
const buttons = loadLib('lib/buttonStyles.ts', {});

/** Something that is on its way until `go()`. */
const wait = () => { let go; const until = new Promise((yes) => { go = yes; }); return Object.assign(until, { go }); };

/**
 * The window, opened on `b`. The database keeps what is written in `docs`. `after`,
 * a wait(): what is written lands, and its answer comes with go(); `before`: the
 * request itself is late; `refuse`: nothing is taken.
 */
function ask(b = job(), { offered = ['bit', 'paybox', 'bank', 'cash'], mine = { bankAccount: '123456' }, phoneOf = async () => '', open = async () => {}, lang = 'he', docs = new Map(), block = 'none', server = null, ...props } = {}) {
  const log = { copied: [], opened: [], told: [], closed: 0, chat: [], details: 0, errors: [], threads: [], pushes: [], noted: [] };
  const net = { after: null, before: null, refuse: false, docs };
  const language = { __esModule: true, T: 'T', useAppColors: () => colors, useLanguage: () => ({ t, lang }) };
  let ids = docs.size;
  const store = {
    collection: (_db, ...p) => p.join('/'),
    doc: (_db, ...p) => (p.length ? p.join('/') : { id: `line${++ids}` }),
    arrayUnion: (x) => ({ add: x }),
    runTransaction: async (_db, fn) => {
      const { before, after, refuse } = net;
      await before;
      const writes = [];
      const out = await fn({ get: async (ref) => ({ exists: () => docs.has(ref), data: () => docs.get(ref) }), set: (ref, d, how) => writes.push([ref, d, how]) });
      if (refuse) throw new Error('refused');
      for (const [ref, d, how] of writes) {
        if (ref.includes('/messages/')) assert.ok(!docs.has(ref), 'a message is never written over');
        else log.threads.push([ref, d, how]);
        docs.set(ref, { ...(how?.merge ? docs.get(ref) : {}), ...d });
      }
      await after;
      return out;
    },
  };
  let rig = null;
  rig = mount((hooks) => {
    const react = { __esModule: true, default: {}, ...hooks };
    return loadLib('lib/AskPaySheet.tsx', {
      react, 'react-native': parts({ Clipboard: { setString: (x) => log.copied.push(x) }, Linking: { openURL: (x) => { log.opened.push(x); return open(x); } } }),
      './SettleSheet': { SettleSheet: 'SettleSheet' }, './LanguageContext': language, './bookingSlot': bookingSlot, './payWays': payWays,
      './firstName': firstName, './settleWords': { settleWords }, './within': within, './chatBlock': { blockWith: () => block }, './trNow': { trNow: (k) => k }, './logError': { logError: (where, err) => log.errors.push([where, String(err?.message)]) },
      './settleParts': loadLib('lib/settleParts.tsx', { react, 'react-native': parts(), './buttonStyles': buttons, './LanguageContext': language }),
      './sendChatLine': loadLib('lib/sendChatLine.ts', { 'firebase/firestore': store, './firebase': { db: {} }, './notify': { notify: async (e) => { log.pushes.push(e); } } }),
      // What the server is told of the request, and what the client had by then.
      './notify': { notify: (e) => { log.noted.push([e, rig?.lines().length ?? 0]); return server ?? new Promise(() => {}); } },
    }).AskPaySheet;
  }, {
    b, me: { uid: 'p1', name: 'דנה' }, offered, mine, phoneOf, onClose: () => { log.closed++; }, onTold: (m) => log.told.push(m),
    onChat: (x) => log.chat.push(x.id), onAddDetails: () => { log.details++; }, ...props,
  });
  return Object.assign(rig, {
    log, net, docs,
    /** The lines the client got. */
    lines: () => [...docs].filter(([k]) => k.includes('/messages/')).map(([, d]) => d.text),
    main: (way) => rig.button(he.askDone(way)),
    shut: () => { rig.all().find((e) => e.type === 'SettleSheet').props.onBack(); rig.draw(); },
  });
}

test('Bit: the client\'s number is copied, her own Bit is opened with nothing in the address, and the steps say the rest', () => {
  const rig = ask();
  assert.ok(rig.says(he.askTitle('אבי')));
  assert.ok(rig.says('\u2066₪240\u2069'));
  assert.ok(!rig.button(he.way('cash')), 'cash is not asked for');
  assert.equal(rig.button(he.way('bit')).props.style.backgroundColor, 'blue', 'the way booked, first and filled');
  assert.equal(rig.button(he.way('paybox')).props.style.backgroundColor, 'white');
  assert.equal(rig.main('bit').props.disabled, true, 'not before a way was pressed');
  assert.ok(!rig.button(he.askWhatsapp));
  // Read before the press that takes her out to Bit.
  assert.ok(rig.says(he.askHow(['bit', 'paybox'], 240)));
  assert.ok(!ask(job({ payment: 'bank' }), { offered: ['bank'] }).says(he.askHow([], 240)));
  rig.press(he.way('bit'));
  assert.ok(!rig.says(he.askHow(['bit', 'paybox'], 240)));
  assert.deepEqual([rig.log.copied, rig.log.opened], [[NUMBER], [payWays.BIT_OPEN]]);
  // Whom it goes to is checked before what comes of it is said.
  const steps = [`${he.phoneCopied} ${he.askSteps('bit', 'אבי', 240)}`, he.askName('אבי'), he.askThen('אבי'), `\u2066${NUMBER}\u2069`];
  assert.deepEqual(rig.texts().filter((x) => steps.includes(x)), steps);
  assert.ok(!rig.button(he.way('paybox')), 'the way pressed alone stays');
  assert.ok(rig.button(`${he.copied} ${t.phoneLabel}`));
  // Another copy: the steps stay, and nothing says that the number is on the clipboard.
  rig.press(he.copyAmount);
  assert.equal(rig.log.copied.at(-1), '240');
  assert.ok(rig.says(`✓ ${he.copied}`));
  assert.ok(rig.says(he.askSteps('bit', 'אבי', 240)));
  assert.ok(rig.button(`${he.copy} ${t.phoneLabel}`));
  rig.press(he.openApp('bit'));
  assert.deepEqual([rig.log.copied.at(-1), rig.log.opened], [NUMBER, [payWays.BIT_OPEN, payWays.BIT_OPEN]]);
  // The others, and back.
  rig.press(he.otherWays).press(he.way('paybox'));
  assert.equal(rig.log.opened.at(-1), payWays.PAYBOX_OPEN);
  assert.ok(!ask(job(), { offered: ['bit'] }).press(he.way('bit')).button(he.otherWays), 'one way: there are no others');
});

test('one press tells the client: one line, as the messages screen sends it, and the window goes', async () => {
  const rig = ask();
  rig.press(he.way('bit'));
  const send = rig.main('bit').props.onPress;
  send(); send(); // two in one frame
  rig.draw();
  assert.equal(rig.button('…').props.disabled, true);
  rig.shut();
  assert.equal(rig.log.closed, 0, 'not while it is being sent');
  await rig.answered();
  assert.deepEqual(rig.lines(), [he.askLine('bit', 240)]);
  assert.deepEqual([rig.log.told, rig.log.closed, rig.log.threads.length, rig.log.errors], [[he.askTold], 0, 1, []]);
  const [[path, message]] = [...rig.docs];
  assert.equal(path, 'chats/c1_p1/messages/line1');
  assert.deepEqual(Object.keys(message).sort(), ['createdAt', 'fromUid', 'text']);
  assert.equal(message.fromUid, 'p1');
  const [[thread, d, how]] = rig.log.threads;
  assert.deepEqual([thread, how], ['chats/c1_p1', { merge: true }]);
  assert.deepEqual(d, {
    participants: ['c1', 'p1'], lastMessage: message.text, lastMessageAt: message.createdAt, lastSenderUid: 'p1',
    participantNames: { p1: 'דנה', c1: 'אבי' }, unreadBy: { add: 'c1' }, deletedFor: [],
  });
  assert.deepEqual(rig.log.pushes, [{ event: 'message', chatId: 'c1_p1' }]);
});

const noted = (way, lines) => [{ event: 'pay_asked', bookingId: 'b1', way }, lines];

test('the server is told which way was asked: once, after the line, and the window does not wait for it', async () => {
  for (const way of ['bit', 'paybox', 'bank']) {
    const rig = ask();
    rig.press(he.way(way));
    assert.deepEqual(rig.log.noted, [], 'opening the app asks for nothing yet');
    rig.press(he.askDone(way));
    await rig.answered();
    // The stand-in server never answers.
    assert.deepEqual([rig.log.noted, rig.log.told], [[noted(way, 1)], [he.askTold]]);
  }
  // Refused: the client heard nothing, and neither does the server.
  const no = ask();
  no.net.refuse = true;
  no.press(he.way('bit')).press(he.askDone('bit'));
  await no.answered();
  assert.deepEqual(no.log.noted, []);
});

test('a line whose answer was late did reach the client: noted too; one that was never written is not', async (ctx) => {
  ctx.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: NOON });
  const late = ask();
  const after = late.net.after = wait();
  late.press(he.way('bit')).press(he.askDone('bit'));
  await late.answered();
  ctx.mock.timers.tick(12_000); await late.answered();
  assert.deepEqual([late.says(he.askUnsure), late.log.noted], [true, []]);
  after.go(); await late.answered();
  assert.deepEqual(late.log.noted, [noted('bit', 1)]);
  const never = ask(job({ id: 'b3' }));
  const before = never.net.before = wait();
  never.press(he.way('bit')).press(he.askDone('bit'));
  await never.answered();
  ctx.mock.timers.tick(12_000); await never.answered();
  before.go(); await never.answered();
  assert.deepEqual(never.log.noted, []);
});

test('WhatsApp in place of the chat: noted once it opened, and not when it did not', async () => {
  const rig = ask();
  rig.press(he.way('paybox')).press(he.askWhatsapp);
  await rig.answered();
  assert.deepEqual(rig.log.noted, [noted('paybox', 0)]);
  const shut = ask(job(), { open: async (x) => { if (x.includes('wa.me')) throw new Error('no WhatsApp'); } });
  shut.press(he.way('bit')).press(he.askWhatsapp);
  await shut.answered();
  assert.deepEqual([shut.log.noted, shut.says(he.openFailed)], [[], true]);
});

test('a request that still stands is said when she opens the window again, and she still can', async () => {
  const stands = { payAskedBy: 'p1', payAskedWith: 'bit', payAskedAt: '2026-12-24T12:00:00.000Z', payAskedAmount: 240 };
  const line = he.askedAgain('bit', 240);
  const rig = ask(job(stands));
  assert.ok(rig.says(line));
  rig.press(he.way('bit'));
  assert.ok(rig.says(line), 'and beside the steps');
  rig.press(he.askDone('bit'));
  await rig.answered();
  assert.deepEqual(rig.log.told, [he.askTold]);
  // Not asked, a reminder of a transfer, another amount by now: nothing is said.
  for (const b of [job(), job({ ...stands, payAskedWith: 'bank' }), job({ ...stands, total: 320, hours: 4 })]) {
    const none = ask(b);
    for (const way of ['bit', 'paybox']) for (const n of [240, 320]) assert.ok(!none.says(he.askedAgain(way, n)));
  }
});

test('the other app while a request stands: both would wait for the client, so she is told to cancel the first', () => {
  const stands = (way) => job({ payAskedBy: 'p1', payAskedWith: way, payAskedAt: '2026-12-24T12:00:00.000Z', payAskedAmount: 240 });
  const cancels = (rig) => ['bit', 'paybox'].filter((way) => rig.says(he.askedCancel(way)));
  for (const [first, other] of [['bit', 'paybox'], ['paybox', 'bit']]) {
    // Read before the press that takes her out to the other app, right under the line about the first.
    const rig = ask(stands(first));
    assert.deepEqual(cancels(rig), [first]);
    assert.equal(rig.texts()[rig.texts().indexOf(he.askedAgain(first, 240)) + 1], he.askedCancel(first));
    rig.press(he.way(other));
    assert.deepEqual([cancels(rig), rig.main(other).props.disabled], [[first], false], 'and she still can');
    // The same app again, or a reminder of a transfer: only that it was sent.
    for (const way of [first, 'bank']) {
      rig.press(he.otherWays).press(he.way(way));
      assert.deepEqual([cancels(rig), rig.says(he.askedAgain(first, 240))], [[], true], way);
    }
    // She does not ask in the other one at all.
    const one = ask({ ...stands(first), payment: first }, { offered: [first, 'bank'] });
    assert.deepEqual([cancels(one), one.says(he.askedAgain(first, 240))], [[], true]);
  }
  // None stands: there is nothing to cancel.
  for (const b of [job(), stands('bank'), { ...stands('bit'), total: 320, hours: 4 }]) {
    const rig = ask(b);
    assert.deepEqual(cancels(rig), []);
    assert.deepEqual(cancels(rig.press(he.way('paybox'))), []);
  }
});

test('the names of a thread: only real ones, never the word that stands for one, and never an empty map', async () => {
  const rig = ask(job({ clientName: '' }), { me: { uid: 'p1', name: '' } });
  assert.ok(rig.says(he.askTitle(t.clientWord)));
  rig.press(he.way('bit'));
  // No name on the booking: none to check that it is the one shown.
  assert.ok(rig.says(he.askThen(t.clientWord)));
  assert.ok(!rig.says(he.askName(t.clientWord)));
  rig.press(he.askDone('bit'));
  await rig.answered();
  assert.ok(!('participantNames' in rig.log.threads[0][1]));
});

test('"later", the last button: it closes the window, which opened by itself; not while the line is on its way', async () => {
  for (const way of [null, 'bit', 'bank']) {
    const rig = ask();
    if (way) rig.press(he.way(way));
    const all = rig.all().filter((e) => e.props.onPress && e.type === 'TouchableOpacity');
    assert.equal(all.at(-1), rig.button(he.later), `the last one, ${way}`);
    rig.press(he.later);
    assert.deepEqual([rig.log.closed, rig.lines()], [1, []]);
  }
  const rig = ask().press(he.way('bit')).press(he.askDone('bit'));
  assert.equal(rig.button(he.later).props.disabled, true);
});

test('the line is in the provider\'s language', async () => {
  for (const lang of SETTLE_LANGS) {
    const w = settleWords(lang);
    const rig = ask(job(), { lang });
    rig.press(w.way('paybox')).press(w.askDone('paybox'));
    await rig.answered();
    assert.deepEqual(rig.lines(), [w.askLine('paybox', 240)], lang);
  }
});

test('no answer in time: said, the window can be closed, and another try is the same message', async (ctx) => {
  ctx.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: NOON });
  const rig = ask();
  rig.net.after = wait();
  rig.press(he.way('bit')).press(he.askDone('bit'));
  await rig.answered();
  ctx.mock.timers.tick(11_999); await rig.answered();
  assert.equal(rig.says(he.askUnsure), false);
  ctx.mock.timers.tick(1); await rig.answered();
  assert.deepEqual([rig.says(he.askUnsure), rig.log.told], [true, []]);
  // It did land, and she was told that it did not. The next press writes no second copy.
  rig.net.after = null;
  ctx.mock.timers.tick(4 * 60_000);
  rig.press(he.askDone('bit'));
  await rig.answered(); await rig.answered();
  assert.deepEqual([rig.lines(), rig.log.told], [[he.askLine('bit', 240)], [he.askTold]]);
  // The thread and the push are of the one message there is.
  const at = [...rig.docs.values()][0].createdAt;
  assert.deepEqual(rig.log.threads.map(([, d]) => d.lastMessageAt), [at]);
  assert.deepEqual(rig.log.pushes, [{ event: 'message', chatId: 'c1_p1' }]);
  // Said to have gone: a reminder after it is a line of its own.
  rig.press(he.askDone('bit'));
  await rig.answered();
  assert.equal(rig.lines().length, 2);
  rig.shut();
  assert.equal(rig.log.closed, 1);
});

test('asked again later with the same words: a new message, and never "sent" for one of another day', async (ctx) => {
  ctx.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: NOON });
  const rig = ask(job({ payment: 'bank' }));
  rig.net.after = wait();
  rig.press(he.way('bank')).press(he.askDone('bank'));
  await rig.answered();
  ctx.mock.timers.tick(12_000); await rig.answered();
  assert.ok(rig.says(he.askUnsure));
  rig.net.after = null;
  ctx.mock.timers.tick(3 * 24 * 3600_000);
  rig.press(he.askDone('bank'));
  await rig.answered();
  assert.deepEqual([rig.lines(), rig.log.told], [[he.askLine('bank', 240), he.askLine('bank', 240)], [he.askTold]]);
  assert.equal(rig.docs.get('chats/c1_p1').lastMessageAt, new Date().toISOString());
});

test('a line that is found where it landed does not take the thread back over what came after it', async (ctx) => {
  ctx.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: NOON });
  const rig = ask();
  rig.net.after = wait();
  rig.press(he.way('bit')).press(he.askDone('bit'));
  await rig.answered();
  ctx.mock.timers.tick(12_000); await rig.answered();
  // He answered it.
  const now = { ...rig.docs.get('chats/c1_p1'), lastMessage: 'שילמתי', lastMessageAt: new Date().toISOString(), lastSenderUid: 'c1', unreadBy: ['p1'] };
  rig.docs.set('chats/c1_p1', now);
  rig.net.after = null;
  rig.press(he.askDone('bit'));
  await rig.answered(); await rig.answered();
  assert.deepEqual([rig.lines().length, rig.log.told], [1, [he.askTold]]);
  assert.equal(rig.docs.get('chats/c1_p1'), now);
  assert.deepEqual([rig.log.threads.length, rig.log.pushes], [1, []], 'and nothing rings about his own line');
});

test('other words while the last line has no answer: after it, and never both by surprise', async (ctx) => {
  ctx.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: NOON });
  const rig = ask();
  const bit = rig.net.after = wait();
  rig.press(he.way('bit')).press(he.askDone('bit'));
  await rig.answered();
  ctx.mock.timers.tick(12_000); await rig.answered();
  rig.net.after = null;
  // "I asked in PayBox", while "I asked in Bit" may still be on its way: it waits, and says that it was not sent.
  rig.press(he.otherWays).press(he.way('paybox')).press(he.askDone('paybox'));
  await rig.answered();
  assert.deepEqual([rig.lines(), rig.log.told], [[he.askLine('bit', 240)], []]);
  ctx.mock.timers.tick(12_000); await rig.answered();
  assert.ok(rig.says(he.askUnsure));
  // The answer comes at last: what she was told was not sent does not go out by itself.
  bit.go(); await rig.answered(); await rig.answered();
  assert.deepEqual([rig.lines(), rig.log.told], [[he.askLine('bit', 240)], []]);
  // Pressed again, it goes.
  rig.press(he.askDone('paybox'));
  await rig.answered();
  assert.deepEqual([rig.lines(), rig.log.told], [[he.askLine('bit', 240), he.askLine('paybox', 240)], [he.askTold]]);
  // Another job's line does not wait for this one.
  const slow = ask();
  slow.net.after = wait();
  slow.press(he.way('bit')).press(he.askDone('bit'));
  await slow.answered();
  ctx.mock.timers.tick(12_000); await slow.answered();
  slow.net.after = null;
  slow.set({ b: job({ id: 'b2', payment: 'paybox' }) }).press(he.otherWays).press(he.way('paybox')).press(he.askDone('paybox'));
  await slow.answered();
  assert.deepEqual(slow.log.told, [he.askTold]);
});

test('a request that was only slow: once "not sent" was said it is not written', async (ctx) => {
  ctx.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: NOON });
  const rig = ask();
  const slow = rig.net.before = wait();
  rig.press(he.way('bit')).press(he.askDone('bit'));
  await rig.answered();
  ctx.mock.timers.tick(12_000); await rig.answered();
  assert.ok(rig.says(he.askUnsure));
  slow.go(); await rig.answered();
  assert.deepEqual([rig.lines(), rig.log.threads, rig.log.pushes, rig.log.told], [[], [], [], []]);
});

test('refused: said in the window, which stays, and the press can be repeated', async () => {
  const rig = ask();
  rig.net.refuse = true;
  rig.press(he.way('bit')).press(he.askDone('bit'));
  await rig.answered();
  assert.ok(rig.says(he.askFailed));
  assert.deepEqual([rig.lines(), rig.log.told, rig.log.closed, rig.log.pushes], [[], [], 0, []]);
  rig.net.refuse = false;
  rig.press(he.askDone('bit'));
  await rig.answered();
  assert.deepEqual([rig.lines(), rig.log.told], [[he.askLine('bit', 240)], [he.askTold]]);
});

test('the number is read when the window opens: until then no way is offered, and no answer is "no number"', async (ctx) => {
  let found;
  const rig = ask(job({ phone: '' }), { phoneOf: () => new Promise((yes) => { found = yes; }) });
  assert.ok(rig.says(he.loading));
  assert.ok(!rig.button(he.way('bit')));
  assert.equal(rig.main('bit').props.disabled, true);
  found('521234567'); // as clientPhoneOf hands it: without the leading 0
  await rig.answered();
  assert.ok(!rig.says(he.loading));
  rig.press(he.way('bit'));
  assert.deepEqual(rig.log.copied, [NUMBER]);

  ctx.mock.timers.enable({ apis: ['setTimeout'] });
  const hung = ask(job({ phone: '' }), { phoneOf: () => new Promise(() => {}) });
  const failed = ask(job({ phone: '' }), { phoneOf: async () => { throw new Error('offline'); } });
  await failed.answered();
  ctx.mock.timers.tick(10_000); await hung.answered();
  for (const none of [hung, failed, ask(job({ phone: '03-1234567' }))]) {
    await none.answered();
    // The app is still opened, with the amount on the clipboard.
    none.press(he.way('bit'));
    assert.deepEqual([none.log.copied, none.log.opened], [['240'], [payWays.BIT_OPEN]]);
    assert.ok(none.says(he.askNoPhone));
    assert.ok(none.says(`${he.amountCopied} ${he.askSteps('bit', 'אבי', 240, true)}`));
    // Copied by its own link, it is on the clipboard all the same.
    none.press(he.copyAmount);
    assert.ok(none.says(`${he.amountCopied} ${he.askSteps('bit', 'אבי', 240, true)}`));
    assert.ok(!none.button(he.askWhatsapp));
    assert.equal(none.main('bit').props.disabled, false);
    none.press(t.chatBtn);
    assert.deepEqual(none.log.chat, ['b1']);
  }
});

test('a transfer: a reminder, and nothing is opened or copied; without her account, the form in its place', async () => {
  const rig = ask(job({ payment: 'bank' }));
  rig.press(he.way('bank'));
  assert.deepEqual([rig.log.copied, rig.log.opened], [[], []]);
  assert.ok(rig.says(he.askBank));
  rig.press(he.askDone('bank'));
  await rig.answered();
  assert.deepEqual(rig.lines(), [he.askLine('bank', 240)]);

  const none = ask(job({ payment: 'bank' }), { mine: { bankAccount: '' } });
  none.press(he.way('bank'));
  assert.ok(!none.says(he.askBank));
  assert.ok(none.says(he.addDetails('bank')));
  assert.equal(none.main('bank').props.disabled, true, 'the reminder says that her account is on the booking');
  assert.ok(!none.button(he.askWhatsapp));
  none.press(he.addDetailsBtn);
  assert.equal(none.log.details, 1);
  // Her details not read yet: nothing is said to be missing.
  assert.ok(ask(job({ payment: 'bank' }), { mine: null }).press(he.way('bank')).says(he.askBank));
});

test('WhatsApp carries the line; no other address carries anything, and nothing of it is logged', async () => {
  const rig = ask(job(), { open: async (x) => { throw new Error(`No app for ${x}`); } });
  rig.press(he.way('bit')).press(he.askWhatsapp);
  await rig.answered();
  assert.deepEqual(rig.log.opened, [payWays.BIT_OPEN, `https://wa.me/972521234567?text=${encodeURIComponent(he.askLine('bit', 240))}`]);
  assert.ok(rig.says(he.openFailed));
  rig.net.refuse = true;
  rig.press(he.askDone('bit'));
  await rig.answered();
  assert.deepEqual(rig.log.errors.map(([where]) => where), ['askPay:open', 'askPay:open', 'askPay:send']);
  assert.doesNotMatch(JSON.stringify(rig.log.errors), /521234567|240|wa\.me|bitpay/);
});

test('followed live: paid, called off or gone, it goes by itself; another amount starts it again', async () => {
  for (const now of [job({ paymentStatus: 'paid' }), job({ clientPaidAt: 'x', clientPaidWith: 'bit', clientPaidAmount: 240 }), job({ status: 'cancelled' }), job({ clientNoShowAt: 'x' }), liveJob(job(), [])]) {
    const rig = ask();
    assert.equal(rig.log.closed, 0);
    rig.set({ b: now });
    assert.deepEqual([rig.log.closed, rig.log.told], [1, []]);
  }
  const rig = ask();
  rig.press(he.way('bit'));
  rig.set({ b: job({ total: 320, hours: 4 }) });
  assert.ok(rig.says('\u2066₪320\u2069'));
  assert.ok(rig.button(he.way('paybox')), 'her ways, again');
  assert.equal(rig.main('bit').props.disabled, true);
  // A part was paid: the rest of it is asked for.
  rig.set({ b: job({ total: 320, hours: 4, clientPaidAt: 'x', clientPaidWith: 'bit', clientPaidAmount: 240 }) });
  rig.press(he.way('bit')).press(he.askDone('bit'));
  await rig.answered();
  assert.deepEqual(rig.lines(), [he.askLine('bit', 80)]);
});

test('what is pressed is 44 points high at least, with what is around it', () => {
  const rig = ask(job(), { mine: { bankAccount: '' } });
  const small = () => rig.all().filter((e) => e.type === 'TouchableOpacity').filter((e) => {
    const { minHeight, paddingVertical } = e.props.style;
    const slop = e.props.hitSlop ?? { top: 0, bottom: 0 };
    return (minHeight ?? 2 * paddingVertical + 17) + slop.top + slop.bottom < 44; // 17: a line of the 14-point text
  });
  assert.deepEqual(small(), []);
  rig.press(he.way('bit'));
  assert.deepEqual(small(), []);
});

// ── The bookings ────────────────────────────────────────────────────────────

test('on her card, before "got the money": once the job is over, while something is left, and in a way she takes', () => {
  const src = read('app/profile.tsx');
  const line = cut(src, 'const canAsk = ', ';\n', 'when it is offered');
  const can = (b, { forCleaner = true, myWays = ['bit', 'cash'], now = new Date(`${SETTLE_FROM}T18:00:00Z`) } = {}) =>
    new Function('forCleaner', 'myWays', 'askOffered', 'askWaysOf', 'b', 'now', compileTsx(`${line} return canAsk;`, ts.ModuleKind.ESNext))(forCleaner, myWays, askOffered, payWays.askWaysOf, b, now);
  assert.equal(can(job()), true);
  assert.equal(can(job({ status: 'active' })), true, 'its hours are over, and she closed nothing');
  assert.equal(can(job(), { now: new Date(`${SETTLE_FROM}T08:30:00Z`), forCleaner: false }), false);
  assert.equal(can(job({ status: 'active' }), { now: new Date(`${SETTLE_FROM}T08:30:00Z`) }), false, 'in the middle of it');
  assert.equal(can(job({ paymentStatus: 'paid' })), false);
  assert.equal(can(job(), { forCleaner: false }), false, 'not on the client\'s');
  assert.equal(can(job({ clientUid: '' })), false, 'nobody to ask');
  assert.equal(can(job(), { myWays: ['cash'] }), false);
  assert.equal(can(job(), { myWays: null }), false, 'her ways were not read yet');
  const card = src.slice(src.indexOf('const renderBookingCard ='), src.indexOf('<StatusBar barStyle="light-content"'));
  const asks = card.indexOf('{canAsk && cardBtn(w.askBtn, () => overSheet(() => setAskTarget(b)), ');
  assert.ok(asks > 0);
  assert.ok(card.indexOf('gotMoneyLabel(b),', asks) - asks < 500, 'and "got the money" right after it');
});

test('the window has the live booking, and what opens after it waits until it has gone', () => {
  const src = read('app/profile.tsx');
  const sheet = cut(src, '{askTarget && (', '\n      )}\n', 'the window');
  assert.match(sheet, /b=\{liveJob\(askTarget, incomingBks\)\}/);
  assert.match(sheet, /mine=\{myPay\}/);
  // An iPhone shows one Modal at a time.
  assert.match(sheet, /onChat=\{\(b\) => \{ setAskTarget\(null\); setTimeout\(\(\) => openCleanerChat\(b\), 400\); \}\}/);
  assert.match(sheet, /onTold=\{\(msg\) => \{ setAskTarget\(null\); setNote\(msg\); \}\}/);
});

/** What the bookings screen says about its windows, on hooks: `at` is every other thing it names. */
function bookings(at = {}) {
  const src = read('app/profile.tsx');
  const gate = cut(src, 'const askMay = useGone(', ');\n', 'what the window waits for');
  const lines = `${cut(src, 'const [askTarget,', 'const askGone = useGone(!!askTarget);\n', 'its state')}
    const [editOpen, setEditOpen] = useState(false);
    const [chatOpen, setChatOpen] = useState(false);
    const [pendingConfirmBooking, setPendingConfirmBooking] = useState(null);
    ${gate}
    Object.assign(on, { setAskTarget, setEditOpen, setChatOpen, setPendingConfirmBooking, askGone });
    return <>${cut(src, '{askTarget && (', '\n      )}\n', 'the window')}</>;`;
  const on = {};
  const log = { chat: [], forms: 0, notes: [] };
  const env = {
    on, h, liveJob, AskPaySheet: 'AskPaySheet', incomingBks: [job()], uid: 'p1', userName: 'דנה', myWays: ['bank'], myPay: { bankAccount: '' }, setNote: (x) => log.notes.push(x),
    clientPhoneOf: async () => '', openCleanerChat: (b) => { log.chat.push(b.id); on.setChatOpen(true); },
    openEditProfile: async (toPay) => { assert.equal(toPay, true); log.forms++; on.setEditOpen(true); },
    isFocused: true, ...Object.fromEntries(['editOpening', 'a11yOpen', 'photoViewerOpen', 'reportOpen', 'chatViewerUri', 'activeBookingDetail', 'payTarget', 'rateTarget', 'rebookOffer'].map((k) => [k, false])), ...at,
  };
  const rig = mount((hooks) => {
    const { useGone, MODAL_GONE_MS } = loadLib('lib/useGone.ts', { react: { __esModule: true, ...hooks } });
    const all = { ...hooks, ...env, useGone, MODAL_GONE_MS };
    return new Function(...Object.keys(all), compileTsx(lines, ts.ModuleKind.ESNext)).bind(null, ...Object.values(all));
  }, {});
  const sheet = () => rig.all().find((e) => e.type === 'AskPaySheet');
  return Object.assign(rig, { on, log, gate, sheet, up: () => !!sheet()?.props.visible, does: (fn) => { fn(); return rig.draw(); } });
}

test('"add details": her form in the window\'s place, and she is back in it once that has closed, saved or not', async (ctx) => {
  ctx.mock.timers.enable({ apis: ['setTimeout'] });
  const later = async (rig, ms) => { ctx.mock.timers.tick(ms); await rig.answered(); };
  const rig = bookings();
  rig.does(() => rig.on.setAskTarget(job({ payment: 'bank' })));
  assert.equal(rig.up(), true);
  rig.does(() => rig.sheet().props.onAddDetails());
  assert.deepEqual([rig.up(), rig.log.forms], [false, 0], 'an iPhone shows one Modal at a time');
  await later(rig, 400);
  assert.deepEqual([rig.up(), rig.log.forms], [false, 1]);
  await later(rig, 60_000);
  assert.equal(rig.up(), false, 'not over her form');
  assert.ok(rig.sheet(), 'kept as she left it: the way she pressed is still pressed');
  rig.does(() => rig.on.setEditOpen(false));
  assert.equal(rig.up(), false, 'not while the form slides away');
  await later(rig, 400);
  assert.equal(rig.up(), true);
  // The form did not open (no reception): back in the window all the same.
  const none = bookings({ openEditProfile: async () => {} });
  none.does(() => none.on.setAskTarget(job()));
  none.does(() => none.sheet().props.onAddDetails());
  await later(none, 400);
  await later(none, 400);
  assert.equal(none.up(), true);
});

test('it waits for every other window of the screen, and is not lost', async (ctx) => {
  ctx.mock.timers.enable({ apis: ['setTimeout'] });
  const later = async (rig, ms) => { ctx.mock.timers.tick(ms); await rig.answered(); };
  // "End" was slow to be saved, and she is in the chat; or a new booking has come up.
  for (const set of ['setChatOpen', 'setPendingConfirmBooking', 'setEditOpen']) {
    const rig = bookings();
    rig.does(() => rig.on[set](true));
    rig.does(() => rig.on.setAskTarget(job()));
    await later(rig, 5000);
    assert.equal(rig.up(), false, set);
    rig.does(() => rig.on[set](false));
    await later(rig, 399);
    assert.equal(rig.up(), false, set);
    await later(rig, 1);
    assert.equal(rig.up(), true, set);
  }
  // Every Modal the screen draws is among what it waits for, and so is another screen over it.
  const src = read('app/profile.tsx');
  const { gate } = bookings();
  const modals = [...src.matchAll(/<(?:(?:Accessibility)?Modal|AppWindow(?:\s+kind=\"fullScreen\")?)\s+visible=\{!*(\w+)\}/g)].map((m) => m[1]);
  assert.ok(modals.length >= 7, String(modals));
  const parts = [...src.matchAll(/\{(\w+) && \(\s*<(?:PaySheet|RateWindow|RebookOffer)\s/g)].map((m) => m[1]);
  assert.equal(parts.length, 3);
  for (const x of [...modals, ...parts, 'askAside', 'editOpening', '!isFocused']) assert.ok(gate.includes(x), x);
});

test('a new booking\'s window, which opens by itself, waits until this one has gone', async (ctx) => {
  ctx.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: NOON });
  const src = read('app/profile.tsx');
  const code = compileTsx(`const [askTarget, setAskTarget] = useState(null); const askGone = useGone(!!askTarget); on.ask = setAskTarget;
    ${cut(src, 'const heldNewRef = useRef', '}, [incomingBks, userRole, askGone]);\n', 'by itself')}
    ${cut(src, 'const confirmFromPushRef = useRef', '}, [confirmBookingId, incomingBks, askGone]);\n', 'from a push')}`, ts.ModuleKind.ESNext);
  const on = {};
  const opened = [];
  const shown = new Set();
  const rig = mount((hooks) => {
    const { useGone } = loadLib('lib/useGone.ts', { react: { __esModule: true, ...hooks } });
    return ({ incomingBks, confirmBookingId }) => new Function('useState', 'useRef', 'useEffect', 'useGone', 'on', 'userRole', 'incomingBks', 'confirmBookingId', 'SHOWN_PENDING', 'setPendingConfirmBooking', 'setActiveTab', 'fetchBookingDetails', 'logError', 'todayYmd', code)(
      hooks.useState, hooks.useRef, hooks.useEffect, useGone, on, 'cleaner', incomingBks, confirmBookingId, shown, (b) => { if (typeof b === 'object') opened.push(b.id); }, () => {}, assert.fail, assert.fail, todayYmd,
    );
  }, { incomingBks: [], confirmBookingId: undefined });
  const asked = (id) => ({ id, status: 'pending', address: 'x', createdAt: new Date().toISOString() });
  rig.set({ incomingBks: [asked('n1')] });
  assert.deepEqual(opened, ['n1'], 'nothing is up: at once');
  on.ask(job()); rig.draw();
  rig.set({ incomingBks: [asked('n1'), asked('n2')] });
  // She is in Bit for longer than a booking is new.
  ctx.mock.timers.tick(6 * 60_000); rig.draw();
  assert.deepEqual(opened, ['n1'], 'not over the window');
  on.ask(null); rig.draw();
  assert.deepEqual(opened, ['n1'], 'nor while it slides away');
  ctx.mock.timers.tick(400); rig.draw();
  assert.deepEqual(opened, ['n1', 'n2']);
  // The one a push was about.
  on.ask(job()); rig.draw();
  rig.set({ confirmBookingId: 'n1' });
  assert.deepEqual(opened, ['n1', 'n2']);
  on.ask(null); rig.draw(); ctx.mock.timers.tick(400); rig.draw();
  assert.deepEqual(opened, ['n1', 'n2', 'n1']);
  assert.match(src, /if \(!askGone \|\| !acceptReqId \|\| autoAcceptedRef\.current === acceptReqId\) return;/, 'and an urgent request');
});

test('the client\'s number is the booking\'s, as on the website', async () => {
  const src = read('app/profile.tsx');
  assert.match(cut(src, '{askTarget && (', '\n      )}\n', 'the window'), /phoneOf=\{\(b\) => clientPhoneOf\(b, null\)\}/);
  const run = (booked) => new Function('fetchBookingDetails', compileTsx(`${cut(src, 'const clientPhoneOf = async', '\n  };\n', 'the number')} return clientPhoneOf;`, ts.ModuleKind.ESNext))(
    async () => ({ phone: booked }))({ id: 'b1', clientUid: 'c1' }, null).then(payWays.askPhone);
  assert.equal(await run('052-1234567'), NUMBER);
  assert.equal(await run(''), '');
});

test('the old payment sheet is gone, and its words in every language', () => {
  assert.doesNotMatch(read('app/profile.tsx'), /[pP]aySheet(Open|Amount|Client|Tab)|FromPaySheet|payReq|Clipboard/);
  for (const [lang, words] of Object.entries(translations)) {
    assert.deepEqual(Object.keys(words).filter((k) => /^(paySheet|payReq)[A-Z]/.test(k)), [], lang);
  }
});

test('a block between the two: nothing is written in the chat, the request is noted on the booking, and that is what is said', async () => {
  const send = async (block, ok) => {
    const x = ask(job(), { block, server: Promise.resolve({ ok }) });
    x.press(he.way('bit'));
    x.main('bit').props.onPress();
    await x.answered();
    return x;
  };
  const x = await send('other', true);
  assert.deepEqual([x.log.noted.map(([e]) => [e.event, e.way]), x.lines(), x.log.threads, x.log.told], [[['pay_asked', 'bit']], [], [], ['payAskNoted']]);
  // Not noted: said, and she can press again.
  const no = await send('mine', false);
  assert.deepEqual([no.lines(), no.log.told, no.log.errors.map(([w]) => w)], [[], [], ['askPay:send']]);
  assert.ok(!no.main('bit').props.disabled);
});
