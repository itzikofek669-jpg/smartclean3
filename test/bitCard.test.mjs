import { Buffer } from 'node:buffer';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import ts from 'typescript';
import * as payWays from '../.tsbuild/payWays.mjs';
import { askOffered, payOffered, SETTLE_FROM } from '../.tsbuild/jobBanner.mjs';
import { liveJob } from '../.tsbuild/liveJob.mjs';
import { shouldOfferRebook } from '../.tsbuild/retention.mjs';
import { settleWords } from '../.tsbuild/settleWords.mjs';
import { cut } from './miniReact.mjs';
import { compileTsx, h } from './drawn.mjs';
const read = (f) => fs.readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
test('a Bit payment line has no text: every chat that draws m.text draws the card first', () => {
  for (const f of ['app/home.tsx', 'app/profile.tsx', 'app/messages.tsx']) {
    const src = read(f);
    const bubbles = (src.match(/<T[^\n]*>\{(m|item)\.text\}<\/T>|<ChatText text=\{(m|item)\.text\}/g) ?? []).length;
    // The booking's own chat, on the waiting screen, leaves the card out.
    const cards = (src.match(/<BitCard |if \(m\.type === 'bit_payment'\) return null;/g) ?? []).length;
    assert.ok(bubbles > 0, f); assert.ok(cards >= bubbles, `${f}: ${bubbles} text bubbles, ${cards} Bit cards`);
  }
});
// 24.12.2026: a request paid with Bit put "₪240" in the chat the moment it was sent,
// approved or not. Nothing writes the line any more, and the ones already there are
// drawn by their booking (lib/bitLine: test/settle.test.mjs; the card itself, run and
// pressed: test/settleWindows.test.mjs).
test('nothing writes a Bit line; each chat draws the rows its bookings leave, with the sheet in its own window', () => {
  const all = ['app', 'lib'].flatMap((d) => fs.readdirSync(new URL(`../${d}`, import.meta.url)).filter((f) => /\.tsx?$/.test(f)).map((f) => `${d}/${f}`));
  for (const f of all) assert.doesNotMatch(read(f), /type: 'bit_payment'/, f);
  // An older app writes them still, and either side can write one: nothing on it is opened.
  assert.doesNotMatch(read('lib/BitCard.tsx'), /Linking|openURL|m\.bitLink|m\.amount/);
  for (const f of ['app/home.tsx', 'app/profile.tsx', 'app/messages.tsx', 'lib/BitCard.tsx']) assert.doesNotMatch(read(f), /bitpay\.co\.il\/\?/, f);
  const chat = read('app/messages.tsx');
  assert.match(chat, /const bits = useBitCards\(messages, visible \? chatId : '', setNote\);/);
  assert.match(chat, /bits\.rows\.map\(/);
  // In the chat it is a button of its own for a screen reader, and a pick while messages are picked.
  assert.match(chat, /accessible=\{isMe && m\.type !== 'bit_payment'\}/);
  assert.match(chat, /<BitCard m=\{m\} job=\{bits\.jobOf\(m\)\} selecting=\{msgSelecting\} onPay=\{isMe \? bits\.pay : undefined\} \/>/);
  const home = read('app/home.tsx');
  assert.match(home, /const bits = useBitCards\(messages, visible \? chatId : '', setNote\);/);
  assert.match(home, /\{bits\.rows\.map\(/);
  assert.match(home, /<BitCard m=\{m\} job=\{bits\.jobOf\(m\)\} onPay=\{m\.fromUid === clientUid \? bits\.pay : undefined\} \/>/);
  // Inside the chat's window: beside it, iOS would not open the sheet over it.
  for (const f of ['app/home.tsx', 'app/messages.tsx']) assert.match(read(f), /\{bits\.sheet\}\s*<NoteToast text=\{note\} onGone=\{\(\) => setNote\(''\)\} \/>/, f);
  // Hers has the amount and no button.
  const hers = [...read('app/profile.tsx').matchAll(/<BitCard [^>]*>/g)].map((x) => x[0]);
  assert.ok(hers.length > 0 && hers.every((x) => /job=\{/.test(x) && !/onPay/.test(x)), hers.join());
});

test('no address of the bookings screen carries an amount', () => {
  // PayBox takes none in a link, and Bit answers one with an error page (lib/payWays).
  assert.doesNotMatch(read('app/profile.tsx'), /[?&]amount=\$\{/);
});

const card = () => {
  const src = read('app/profile.tsx');
  return src.slice(src.indexOf('const renderBookingCard ='), src.indexOf('<StatusBar barStyle="light-content"'));
};

test('the client\'s card: pay and rate by the shared rules, and no cancel once its hours are over', () => {
  const c = card();
  assert.match(c, /const now = new Date\(nowMs\);/);
  // Nor for a request he never answered: there was no cleaning (24.12.2026).
  assert.match(c, /const canPay = !forCleaner && !unanswered && payOffered\(b, now\);/);
  assert.match(c, /const canRate = !blocked && !forCleaner && !unanswered && canRateNow\(b, now\);/);
  assert.match(c, /\{canPay && cardBtn\(b\.clientPaidAt \? w\.payRest\(amountDue\(b\)\) : w\.pay\(amountDue\(b\)\), \(\) => overSheet\(\(\) => setPayTarget\(b\)\)/);
  assert.match(c, /\{canRate && cardBtn\(`\$\{t\.rateTitle\}`, \(\) => overSheet\(\(\) => setRateTarget\(b\)\)/);
  assert.match(c, /\{!unanswered && !noTaker && \(forCleaner \? [^:\n]+ : b\.status === 'pending' \|\| \(b\.status === 'confirmed' && !pastDay && !overForClient\)\)/);
  assert.match(read('app/profile.tsx'), /const canCancel = \['pending','confirmed'\]\.includes\(b\.status\) && !jobOver\(b, new Date\(nowMs\)\) && !unansweredPast\(b, new Date\(nowMs\)\);/);
  // The stars he gave show on any rated job; the "days left to review" countdown is gone.
  assert.match(c, /\{!forCleaner && !b\.reviewRemovedAt && Number\(b\.cleanerRating\) > 0 && \(/);
  assert.doesNotMatch(c, /reviewDeadline|reviewRequired/);
});

test('one rating window and one save: the bookings screen writes no score by itself', () => {
  const src = read('app/profile.tsx');
  assert.match(src, /\{rateTarget && \(\s*<RateWindow\s*b=\{liveJob\(rateTarget, bookings\)\}/);
  assert.match(src, /\{payTarget && \(\s*<PaySheet\s*b=\{liveJob\(payTarget, bookings\)\}/);
  // The second try saved the score alone, and the average was lost for good.
  assert.doesNotMatch(src, /cleanerRating: stars \}\)|'reviews'|ratedBooking|submitRating|clientRating/);
});

test('her card: who said it was paid, the button in the words of that way, and what is missing', () => {
  const src = read('app/profile.tsx');
  const c = card();
  assert.match(c, /<T style=\{s\.saidPaidText\}>\{saidPaid\}<\/T>/);
  assert.match(src, /const gotMoneyLabel = \(b: any\): string => \{\s*const way = paidWith\(b\) \?\? b\.payment;\s*if \(way === 'paybox'\) return settleWords\(lang\)\.gotPaybox;\s*if \(way === 'bank'\) return settleWords\(lang\)\.gotBank;/);
  // Asked for only once her own details were read, both halves of them.
  assert.match(c, /if \(!forCleaner \|\| !myPay \|\|/);
  assert.match(src, /const \[myPay, setMyPay\] = useState<PayForm \| null>\(null\);/);
  assert.match(src, /if \(bothHalves\) setMyPay\(payFormOf\(d\)\);/);
});

const he = settleWords('he');
const run = (src, env) => new Function(...Object.keys(env), compileTsx(src, ts.ModuleKind.ESNext))(...Object.values(env));
const job = (over = {}) => ({
  id: 'b1', clientUid: 'c1', cleanerId: 'p1', clientName: 'אבי', cleanerName: 'דנה', status: 'active', bookingDate: SETTLE_FROM,
  startTime: '10:00', hours: 3, total: 240, payment: 'bit', ...over,
});
// ₪240 marked, and an hour more approved after it.
const PART = { clientPaidAt: 'x', clientPaidWith: 'bit', clientPaidAmount: 240, total: 320, hours: 4 };

test('what the card says about paying: both sides, all of it, a part of it, and once she has it', () => {
  const said = (b, forCleaner, myPay = null) => run(`${cut(read('app/profile.tsx'), "const saidWay = b.paymentStatus !== 'paid'", '\n    })();\n', 'the client\'s word')} return [saidPaid, payGap];`, {
    b, forCleaner, w: he, ...payWays, payOffered, myPay, myWays: ['bit', 'paybox', 'cash'], compact: false, now: new Date(`${SETTLE_FROM}T18:00:00Z`),
  });
  const all = job({ clientPaidAt: 'x', clientPaidWith: 'paybox', clientPaidAmount: 240 });
  assert.equal(said(all, true)[0], he.clientPaid('paybox'));
  assert.equal(said(all, false)[0], he.youPaid('paybox'));
  assert.equal(said(job(PART), true)[0], he.clientPaidPart('bit', 240, 80), 'she hears of the part, and of what is left');
  assert.equal(said(job(PART), false)[0], '', 'his own button asks for the rest');
  assert.equal(said({ ...all, paymentStatus: 'paid' }, true)[0], '');
  assert.equal(said(job(), true)[0], '');
  // Booked with Bit, for which she left nothing: asked for, unless he pays another way.
  const none = { bitLink: '', payboxLink: '', bitPhone: '', bankAccount: '' };
  assert.equal(said(job(), true, none)[1], 'bit');
  assert.equal(said(job(PART), true, none)[1], 'bit');
  assert.equal(said(job({ ...PART, clientPaidWith: 'paybox' }), true, none)[1], null);
});

test('"end" asks the client only for what is still to be paid, and for nothing when it is', async () => {
  // `news`: the job as the list has it once the end was saved.
  const end = async (b, myWays = ['bit', 'cash'], { news = b, actualTotal = news.total } = {}) => {
    const log = { sheet: null, asked: [], errors: [], list: [news] };
    const now = `${SETTLE_FROM}T18:00:00.000Z`;
    await run(`${cut(read('app/profile.tsx'), 'const askGotMoney = (b: any, ', '\n  };\n', 'the question')} ${cut(read('app/profile.tsx'), 'const handleEndCleaning = async (b: any) => {', '\n  };\n', '"end"')} return handleEndCleaning;`, {
      settleWords, lang: 'he', sayNotSaved: (err) => { throw err; },
      ...payWays, dayNotYet: () => false, tellDayNotYet: assert.fail, t: { cashPaymentTitle: 'cash', updateStatusError: 'failed' }, uid: 'p1', userName: '', availability: {}, availabilitySet: false,
      endJob: async () => ({ actualHours: news.hours, actualTotal, now }), setIncomingBks: (fn) => { log.list = fn(log.list); }, jobsNow: { current: [news] }, askOffered, MODAL_GONE_MS: 400, setTimeout: (fn, ms) => { assert.equal(ms, 400); fn(); }, Alert: { alert: (title, text, buttons) => { log.asked.push([title, text]); log.buttons = buttons.map((x) => [x.text, x.style]); } },
      myWays, setAskTarget: (x) => { log.sheet = x; }, handlePaymentReceived: () => {},
    })(b);
    // Two clear buttons: closing the question is "not yet" (24.12.2026).
    if (log.asked.length) assert.deepEqual(log.buttons, [[he.notYet, 'cancel'], [he.yesGot, undefined]]);
    // The window that opens is on the job as it is once closed (lib/AskPaySheet).
    if (log.sheet) assert.deepEqual([log.sheet.id, log.sheet.status, log.sheet.finishedAt], ['b1', 'done', now]);
    // …and the list, which it follows, has the same amount.
    if (log.sheet) assert.equal(payWays.amountDue(log.list[0]), payWays.amountDue(log.sheet));
    return [log.sheet && payWays.amountDue(log.sheet), log.asked];
  };
  assert.deepEqual(await end(job()), [240, []]);
  assert.deepEqual(await end(job({ clientPaidAt: 'x', clientPaidWith: 'bit', clientPaidAmount: 240 })), [null, []], 'he paid all of it');
  assert.deepEqual(await end(job(PART)), [80, []], 'what was added since');
  assert.deepEqual(await end(job({ ...PART, payment: 'cash', clientPaidWith: 'cash' })), [null, [['cash', he.askGot(80, 'אבי')]]]);
  assert.deepEqual(await end(job({ payment: 'cash', clientPaidAt: 'x', clientPaidWith: 'cash', clientPaidAmount: 240 })), [null, [['cash', he.askGot(240, 'אבי')]]], 'did it reach her?');
  // She pressed "got the money" before "end".
  assert.deepEqual(await end(job({ paymentStatus: 'paid' })), [null, []]);
  assert.deepEqual(await end(job({ paymentStatus: 'paid', payment: 'cash' })), [null, []]);
  // Booked with Bit by a client of somebody who takes only cash: he is shown cash, and so is she.
  assert.deepEqual(await end(job(), ['cash']), [null, [['cash', he.askGot(240, 'אבי')]]]);
  // Her ways not read yet: by the one booked. And nothing to pay: nothing to ask for.
  assert.deepEqual(await end(job(), null), [240, []]);
  assert.deepEqual(await end(job({ total: 0 })), [null, []]);
  // Off the board it is stored as cash. She takes only Bit and PayBox, and that is what he is shown.
  assert.deepEqual(await end(job({ payment: 'cash' }), ['bit', 'paybox']), [240, []]);
  assert.deepEqual(await end(job({ payment: 'cash' }), ['bit', 'cash']), [null, [['cash', he.askGot(240, 'אבי')]]]);
  assert.deepEqual(await end(job({ payment: 'cash' }), null), [null, [['cash', he.askGot(240, 'אבי')]]], 'her ways not read yet');
  // From before SETTLE_FROM, closed late: her card does not offer it, and he has no "pay" button.
  assert.deepEqual(await end(job({ bookingDate: '2026-12-23', payment: 'bank' }), ['bank']), [null, []]);

  // By the job as it is once the end was saved, not as it was at the press.
  const paid = { clientPaidAt: 'x', clientPaidWith: 'bit', clientPaidAmount: 240 };
  assert.deepEqual(await end(job(), undefined, { news: job(paid) }), [null, []], 'marked as paid by Bit meanwhile');
  assert.deepEqual(await end(job(), undefined, { news: job({ ...paid, clientPaidWith: 'cash' }) }), [null, [['cash', he.askGot(240, 'אבי')]]]);
  assert.deepEqual(await end(job({ payment: 'cash' }), undefined, { news: job({ ...paid, payment: 'cash' }) }), [null, []]);
  assert.deepEqual(await end(job({ payment: 'cash' }), undefined, { news: job({ payment: 'cash', total: 320, hours: 4 }) }), [null, [['cash', he.askGot(320, 'אבי')]]]);
  assert.deepEqual(await end(job({ payment: 'cash' }), undefined, { news: job({ payment: 'cash', paymentStatus: 'paid' }) }), [null, []]);
  assert.deepEqual(await end(job(), undefined, { news: job({ total: 320, hours: 4 }) }), [320, []]);
  // More time the list has not heard of: by what it was closed at.
  assert.deepEqual(await end(job(), undefined, { actualTotal: 320 }), [320, []]);
  assert.deepEqual(await end(job({ payment: 'cash' }), undefined, { actualTotal: 320 }), [null, [['cash', he.askGot(320, 'אבי')]]]);
});

test('four or five stars from the bookings: "book her again?", once the window has gone, and "yes" goes to the form', () => {
  const src = read('app/profile.tsx');
  const jsx = cut(src, '{rateTarget && (', "router.dismissTo('/home'), 400);\n          }}\n        />\n      )}", 'rating, and the offer');
  const rated = job({ status: 'done' });
  const log = { offer: null, notes: [], went: [], asked: [] };
  const timers = [];
  let block = 'none';
  const draw = (rateTarget, rebookOffer, bookings = [rated]) => run(`return [<>${jsx}</>].flatMap((x) => x.props.children).filter(Boolean);`, {
    h, rateTarget, rebookOffer, bookings, liveJob, shouldOfferRebook, blockWith: () => block, settleWords, lang: 'he', RateWindow: 'RateWindow', RebookOffer: 'RebookOffer',
    setRateTarget: () => {}, setBookings: () => {}, setNote: (x) => log.notes.push(x), setRebookOffer: (b) => { log.offer = b; },
    askRebook: (id) => log.asked.push(id), router: { dismissTo: (p) => log.went.push(p) }, setTimeout: (fn, ms) => timers.push([ms, fn]),
  });
  const go = () => { for (const [ms, fn] of timers.splice(0)) { assert.ok(ms >= 400, 'iPhone shows one window at a time'); fn(); } };
  const [win] = draw(rated, null);
  win.props.onDone(3); go();
  assert.equal(log.offer, null);
  win.props.onDone(5);
  assert.equal(log.offer, null, 'not while the window slides away');
  go();
  assert.equal(log.offer, rated);
  assert.deepEqual(log.notes, [he.rateSent, he.rateSent]);
  const [offer] = draw(null, rated);
  offer.props.onYes();
  assert.deepEqual([log.asked, log.offer], [['b1'], null]);
  go();
  assert.deepEqual(log.went, ['/home']);
  // Booked with her already: not asked.
  const booked = job({ id: 'b2', status: 'confirmed', bookingDate: '2099-01-01' });
  draw(rated, null, [rated, booked])[0].props.onDone(5);
  assert.equal(timers.length, 0);
  // Nor with a block between the two (24.12.2026).
  block = 'mine';
  draw(rated, null)[0].props.onDone(5);
  assert.equal(timers.length, 0);
});

// lib/payForm, built here from its source with the compiled payWays beside it.
const js = ts.transpileModule(read('lib/payForm.ts'), { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext } }).outputText
  .replace(/from '\.\/payWays'/, `from '${new URL('../.tsbuild/payWays.mjs', import.meta.url).href}'`);
const form = await import(`data:text/javascript;base64,${Buffer.from(js).toString('base64')}`);
const ME = 'https://www.bitpay.co.il/app/me/ABCD-1234';

test('her payment details: the fields of the ways she ticked, and only the link of what was pasted', () => {
  assert.deepEqual(form.payFieldsFor(['cash']), []);
  assert.deepEqual(form.payFieldsFor(['bit']), ['bitLink', 'bitPhone']);
  assert.deepEqual(form.payFieldsFor(['paybox']), ['bitPhone', 'payboxLink']);
  assert.deepEqual(form.payFieldsFor(['bank', 'bit', 'paybox', 'cash']), ['bitLink', 'bitPhone', 'payboxLink', 'bankName', 'bankNum', 'bankBranch', 'bankAccount']);
  assert.equal(form.storedPayField('bitLink', `היי, זה הקישור שלי ${ME} תודה`), ME);
  assert.equal(form.storedPayField('payboxLink', 'https://links.payboxapp.com/aB3dE9 '), 'https://links.payboxapp.com/aB3dE9');
  assert.equal(form.storedPayField('bankAccount', ' 123456 '), '123456');
  assert.equal(form.linkProblem('bitLink', ''), null);
  assert.equal(form.linkProblem('bitLink', '   '), null, 'empty never blocks');
  assert.equal(form.linkProblem('bitLink', ME), null);
  assert.equal(form.linkProblem('bitLink', 'https://evil.example/app/me/ABCD'), 'bitLinkBad');
  assert.equal(form.linkProblem('payboxLink', 'https://payboxapp.page.link/x1y2'), 'payboxLinkOld');
  assert.equal(form.linkProblem('payboxLink', 'שלום'), 'payboxLinkBad');
});

test('her payment details: only what she changed is checked and saved', () => {
  const opened = form.payFormOf({ payboxLink: 'https://payboxapp.page.link/x1y2', bitPhone: '0501234567', bankAccount: { a: 1 } });
  assert.equal(opened.bankAccount, '', 'anything but text reads as empty');
  assert.deepEqual(form.changedPayFields(['bit', 'paybox', 'bank'], opened, opened), [], 'an old link kept there does not stop the save');
  assert.deepEqual(form.changedPayFields(['bit'], { ...opened, bitLink: ME }, opened), ['bitLink']);
  assert.deepEqual(form.changedPayFields(['cash'], { ...opened, bitLink: ME }, opened), [], 'a way she took off keeps its details');
  assert.deepEqual(form.changedPayFields(['bit'], { ...opened, bitPhone: '' }, opened), ['bitPhone'], 'emptied on purpose');
  const save = read('app/profile.tsx');
  const fn = save.slice(save.indexOf('const saveEditProfile ='), save.indexOf('const toggleEdit ='));
  assert.match(fn, /const payChanged = isCleaner \? changedPayFields\(editPayment, payForm, payOpened\) : \[\];/);
  assert.match(fn, /storedPayField\(k, payForm\[k\]\)/);
  assert.doesNotMatch(fn, /(bitPhone|bitLink|payboxLink|bankName|bankNum|bankBranch|bankAccount):\s/, 'no field of hers is written beside it');
  assert.ok(fn.indexOf('return Alert.alert(t.error, bad);') < fn.indexOf('setEditSaving(true);'), 'said before anything is written');
});
