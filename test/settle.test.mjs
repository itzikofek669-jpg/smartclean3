// The client's banner, payment, rating and remembered rooms (23.12.2026): the
// shared files behind them. This test is the same in both products too.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as slot from '../.tsbuild/bookingSlot.mjs';
import * as pay from '../.tsbuild/payWays.mjs';
import * as ban from '../.tsbuild/jobBanner.mjs';
import * as ask from '../.tsbuild/rateAsk.mjs';
import * as words from '../.tsbuild/settleWords.mjs';
import * as rooms from '../.tsbuild/rooms.mjs';
import * as shape from '../.tsbuild/docShape.mjs';
import * as live from '../.tsbuild/liveJob.mjs';
import * as bit from '../.tsbuild/bitLine.mjs';
import * as room from '../.tsbuild/jobPhotoRoom.mjs';

// A January of its own, a year on from any release day (SETTLE_FROM moves).
// 5.1.2028, Israel winter time (UTC+2).
const D = '2028-01-05';
const il = (hhmm, day = D) => new Date(`${day}T${hhmm}:00+02:00`);
const job = (o = {}) => ({ id: 'b1', cleanerId: 'c1', cleanerName: 'דנה', clientUid: 'u1', status: 'confirmed', bookingDate: D, startTime: '10:00', hours: 3, total: 240, payment: 'bit', ...o });

test('over: the booked end to the minute, or her own "end" on the day', () => {
  for (const status of ['confirmed', 'onway']) {
    assert.equal(slot.canRateNow(job({ status }), il('12:59')), false, status);
    assert.equal(slot.canRateNow(job({ status }), il('13:00')), true, status);
  }
  assert.equal(slot.canRateNow(job({ hours: 2.5 }), il('12:29')), false);
  assert.equal(slot.canRateNow(job({ hours: 2.5 }), il('12:30')), true);
  assert.equal(slot.canRateNow(job({ hours: null }), il('12:00')), true, 'two hours when missing');
  const done = job({ status: 'done', finishedAt: il('11:15').toISOString() });
  assert.equal(slot.canRateNow(done, il('11:16')), true, 'finished early on its day');
  const ahead = job({ status: 'done', finishedAt: il('11:00', '2028-01-01').toISOString() });
  assert.equal(slot.canRateNow(ahead, il('11:01', '2028-01-01')), false, 'closed four days ahead');
  assert.equal(slot.canRateNow(ahead, il('13:00')), true, '…until its own end');
  assert.equal(slot.canRateNow(job({ status: 'done' }), il('09:00', '2028-01-01')), false, 'forced to done by hand, no finishedAt');
  assert.equal(slot.canRateNow({ cleanerId: 'c', status: 'done' }, il('09:00')), true, 'an old record with no date');
});

test('over: midnight, a late start, a waiting request, and never past three hours', () => {
  const night = job({ startTime: '22:00' });
  assert.equal(slot.canRateNow(night, il('00:59', '2028-01-06')), false);
  assert.equal(slot.canRateNow(night, il('01:00', '2028-01-06')), true);
  const late = job({ status: 'active', startedAt: il('11:00').toISOString() });
  assert.equal(slot.canRateNow(late, il('13:30')), false);
  assert.equal(slot.canRateNow(late, il('14:00')), true);
  const asks = job({ status: 'active', startedAt: il('10:00').toISOString(), extRequest: { hours: 1, total: 320, at: 'x' } });
  assert.equal(slot.canRateNow(asks, il('13:30')), false);
  assert.equal(slot.canRateNow(asks, il('16:00')), true);
  const wrong = job({ status: 'active', startedAt: il('12:59').toISOString() });
  assert.equal(slot.canRateNow(wrong, il('15:58')), false);
  assert.equal(slot.canRateNow(wrong, il('15:59')), true, 'her own three hours are up');
});

test('never: pending, cancelled, expired, no provider, a deleted one, rated, "did not take place"', () => {
  const now = il('18:00');
  for (const status of ['pending', 'cancelled', 'expired', 'handled', '', undefined]) assert.equal(slot.canRateNow(job({ status }), now), false, String(status));
  assert.equal(slot.canRateNow(job({ cleanerId: '' }), now), false);
  assert.equal(slot.canRateNow(job({ cleanerName: '—' }), now), false);
  assert.equal(slot.canRateNow(job({ cleanerRating: 3 }), now), false);
  assert.equal(slot.canRateNow(job({ clientNoShowAt: 'x' }), now), false);
  assert.equal(slot.canRateNow(null, now), false);
});

test('Israel’s clock, whatever the device’s; both clock changes', () => {
  // 27.3.2026 02:00 -> 03:00; 25.10.2026 02:00 -> 01:00. The booked hour is a wall clock's.
  assert.equal(slot.minutesPastStart({ bookingDate: '2026-03-27', startTime: '10:00' }, new Date('2026-03-27T07:00:00Z')), 0);
  assert.equal(slot.minutesPastStart({ bookingDate: '2026-10-25', startTime: '10:00' }, new Date('2026-10-25T08:00:00Z')), 0);
  assert.equal(slot.daysFromToday({ bookingDate: '2028-01-06' }, new Date('2028-01-05T21:59:00Z')), 1);
  assert.equal(slot.daysFromToday({ bookingDate: '2028-01-06' }, new Date('2028-01-05T22:00:00Z')), 0);
});

test('what the screen allows, the rule allows: 8,760 slots across 2027', () => {
  const zone = (d) => (['11', '12', '01', '02'].includes(d.slice(5, 7)) ? 120 : 180);
  const ruleOpens = (d, t, h) => Date.parse(`${d}T00:00:00Z`) + (Number(t.slice(0, 2)) * 60 + Number(t.slice(3)) + Math.trunc(h * 60) - zone(d)) * 60000 - 600000;
  let n = 0;
  for (let day = Date.UTC(2027, 0, 1); day < Date.UTC(2028, 0, 1); day += 86400000) {
    const d = new Date(day).toISOString().slice(0, 10);
    for (const t of ['00:00', '06:30', '10:00', '15:30', '22:00', '23:30']) for (const h of [0.5, 2, 2.5, 5]) {
      // The rule's first moment: the screen must not have opened before it.
      const before = new Date(ruleOpens(d, t, h) - 1000);
      assert.equal(slot.canRateNow({ cleanerId: 'c', status: 'confirmed', bookingDate: d, startTime: t, hours: h }, before), false, `${d} ${t} ${h}`);
      n++;
    }
  }
  assert.equal(n, 365 * 24);
});

test('ways: hers only, the booked one first', () => {
  assert.deepEqual(pay.payWaysOf(['cash', 'bit', 'bank'], 'bank'), ['bank', 'bit', 'cash']);
  // As in the approved picture: Bit, PayBox, a transfer, cash.
  assert.deepEqual(pay.payWaysOf(['cash', 'bank', 'paybox', 'bit'], 'bit'), ['bit', 'paybox', 'bank', 'cash']);
  assert.deepEqual(pay.payWaysOf(['bit'], 'cash'), ['bit'], 'a board job is stored as cash');
  assert.deepEqual(pay.payWaysOf([], 'paybox'), ['paybox']);
  assert.deepEqual(pay.payWaysOf(undefined, 'card'), ['cash']);
  assert.deepEqual(pay.payWaysOf([{ a: 1 }, 'bit', 'bit'], null), ['bit']);
  assert.equal(pay.awaitingState('paybox'), 'awaiting_paybox');
  assert.equal(pay.awaitingState({}), 'awaiting_cash');
});

test('links: taken out of pasted text, lookalikes and old ones refused', () => {
  assert.equal(pay.bitLinkIn('אפשר לשלם לי בביט https://www.bitpay.co.il/app/me/AB12-cd_9 תודה'), 'https://www.bitpay.co.il/app/me/AB12-cd_9');
  assert.equal(pay.bitLinkIn('http://bitpay.co.il/app/me/ABCDE?amount=1'), 'https://www.bitpay.co.il/app/me/ABCDE');
  for (const bad of ['https://www.bitpay.co.il/', 'https://bitpay.co.il.evil.example/app/me/ABCDE', 'https://notbitpay.co.il/app/me/ABCDE', 'javascript:alert(1)', '0501234567', null, {}]) assert.equal(pay.bitLinkIn(bad), '', String(bad));
  assert.equal(pay.payboxLinkIn('https://links.payboxapp.com/aB3dE9'), 'https://links.payboxapp.com/aB3dE9');
  for (const bad of ['https://payboxapp.page.link/x1y2', 'https://links.payboxapp.com.evil.example/abcd', 'https://links.payboxapp.com/', 'https://payboxapp.com/pay/abcd']) assert.equal(pay.payboxLinkIn(bad), '', bad);
  assert.equal(pay.isOldPayboxLink('https://payboxapp.page.link/x1y2'), true);
});

test('a press: where it leads and what it copies; an address never carries an amount or a number', () => {
  const link = { bitLink: 'https://www.bitpay.co.il/app/me/ABCDE', payboxLink: '', phone: '0501234567' };
  assert.equal(pay.openAddress('bit', link), 'https://www.bitpay.co.il/app/me/ABCDE');
  assert.equal(pay.openAddress('paybox', link), pay.PAYBOX_OPEN);
  assert.equal(pay.openAddress('bit', null), pay.BIT_OPEN);
  assert.equal(pay.openAddress('bank', link), null);
  assert.deepEqual(pay.copyFor('bit', link, 240), { what: 'amount', text: '240' });
  assert.deepEqual(pay.copyFor('paybox', link, 240), { what: 'phone', text: '0501234567' });
  assert.deepEqual(pay.copyFor('paybox', {}, 247.5), { what: 'amount', text: '247.5' });
  assert.equal(pay.copyFor('paybox', {}, 0), null);
  assert.equal(pay.copyFor('cash', link, 240), null);
  for (const w of pay.PAY_WAYS) assert.doesNotMatch(String(pay.openAddress(w, link)), /amount|phone|240|050/);
  assert.equal(pay.detailsMissing('bank', { bankName: 'x' }), true);
  assert.equal(pay.detailsMissing('bit', { phone: '05' }), false);
});

test('paid: her word, or the client’s; more time approved after paying is still due', () => {
  assert.equal(pay.payDone(job({ paymentStatus: 'awaiting_bit' })), false);
  assert.equal(pay.payDone(job({ paymentStatus: 'paid' })), true);
  const mark = pay.paidMark(job(), 'bit', il('11:00'));
  assert.deepEqual(mark, { clientPaidAt: il('11:00').toISOString(), clientPaidWith: 'bit', clientPaidAmount: 240 });
  const paid = job(mark);
  assert.equal(pay.payDone(paid), true);
  assert.equal(pay.paidWith(paid), 'bit');
  const more = { ...paid, hours: 4, total: 320 };
  assert.equal(pay.amountDue(more), 80);
  assert.equal(pay.payDone(more), false);
  assert.equal(pay.amountDue({ ...more, paymentStatus: 'paid' }), 0);
  assert.equal(pay.payDone(job({ total: null, clientPaidAt: 'x', clientPaidWith: 'cash', clientPaidAmount: 0 })), true, 'no budget');
  assert.deepEqual([job(), paid, more, { ...more, clientPaidAmount: undefined }].map(pay.amountMarked), [0, 240, 240, 320]);
  // The rest, marked in its turn: all of it, and no hair of a shekel left.
  assert.equal(pay.paidMark(more, 'cash').clientPaidAmount, 320);
  const cents = job({ total: 247.7 });
  const twice = { ...cents, total: 330.2, ...pay.paidMark(cents, 'bit') };
  assert.equal(pay.amountDue(twice), 82.5);
  assert.equal(pay.payDone({ ...twice, ...pay.paidMark(twice, 'bit') }), true);
});

test('"yes, I paid" saves what was asked, on the booking as it is by then; a mark never goes down', () => {
  const at = il('11:00');
  const asked = pay.payQuestion(job(), 'bank');
  assert.deepEqual(asked, { way: 'bank', amount: 240, marked: 0 });
  assert.deepEqual(pay.paidAnswer(job(), asked, at), { clientPaidAt: at.toISOString(), clientPaidWith: 'bank', clientPaidAmount: 240 });
  // More time approved between the question and the answer: ₪80 of it was never asked about.
  const more = job({ hours: 4, total: 320 });
  const mark = pay.paidAnswer(more, asked, at);
  assert.equal(mark.clientPaidAmount, 240);
  assert.equal(pay.amountDue({ ...more, ...mark }), 80);
  // Marked in full on another device, or she has the money: nothing to write.
  assert.equal(pay.paidAnswer({ ...more, clientPaidAt: 'x', clientPaidWith: 'bit', clientPaidAmount: 320 }, asked, at), null);
  assert.equal(pay.paidAnswer({ ...more, clientPaidAt: 'x', clientPaidWith: 'bit', clientPaidAmount: 240 }, asked, at), null, 'this payment, marked already');
  assert.equal(pay.paidAnswer(job({ paymentStatus: 'paid' }), asked, at), null);
  // The rest, asked for as the rest.
  const rest = { ...more, clientPaidAt: 'x', clientPaidWith: 'bit', clientPaidAmount: 240 };
  assert.equal(pay.paidAnswer(rest, pay.payQuestion(rest, 'cash'), at).clientPaidAmount, 320);
});

test('a window open on a job closes when there is nothing to pay or rate on it any more', () => {
  for (const status of ['confirmed', 'onway', 'active', 'done']) assert.equal(slot.jobGone(job({ status })), false, status);
  for (const o of [{ status: 'cancelled' }, { status: 'expired' }, { status: 'pending' }, { status: undefined }, { cleanerId: '' }, { clientNoShowAt: 'x' }]) assert.equal(slot.jobGone(job(o)), true, JSON.stringify(o));
  assert.equal(slot.jobGone(null), true);
  const opened = job();
  assert.equal(live.liveJob(opened, null), opened, 'the list has not arrived: nothing is known');
  assert.equal(live.liveJob(opened, [job({ total: 320 })]).total, 320);
  assert.equal(slot.jobGone(live.liveJob(opened, [])), true, 'gone from the list');
  assert.equal(live.liveJob(null, []), null);
});

test('pay opens when she sets out, or at the booked hour', () => {
  assert.equal(pay.canPayNow(job(), il('09:59')), false);
  assert.equal(pay.canPayNow(job(), il('10:00')), true);
  assert.equal(pay.canPayNow(job({ status: 'onway' }), il('09:30')), true);
  for (const status of ['pending', 'cancelled', 'expired']) assert.equal(pay.canPayNow(job({ status }), il('12:00')), false, status);
});

const one = (o, at) => ban.bannerJob([job(o)], at);
test('the banner through a job’s life', () => {
  const pick = (r) => r && [r.stage, r.pay, r.rate];
  assert.deepEqual(pick(one({}, il('09:00', '2028-01-02'))), ['booked', 'later', 'later']);
  assert.deepEqual(pick(one({}, il('10:05'))), ['booked', 'now', 'later']);
  assert.deepEqual(pick(one({ status: 'onway' }, il('09:40'))), ['onway', 'now', 'later']);
  assert.deepEqual(pick(one({ status: 'active' }, il('11:00'))), ['active', 'now', 'later']);
  assert.deepEqual(pick(one({ status: 'active' }, il('13:00'))), ['over', 'now', 'now']);
  assert.deepEqual(pick(one({ status: 'done', finishedAt: il('12:00').toISOString() }, il('12:01'))), ['finished', 'now', 'now']);
  assert.deepEqual(pick(one({ status: 'done', cleanerRating: 5 }, il('14:00'))), ['finished', 'now', 'done']);
  assert.deepEqual(pick(one({ status: 'done', paymentStatus: 'paid' }, il('14:00'))), ['finished', 'done', 'now']);
  assert.equal(one({ status: 'done', paymentStatus: 'paid', cleanerRating: 5 }, il('14:00')), null);
  assert.equal(one({ status: 'active', clientPaidAt: 'x', clientPaidAmount: 240, cleanerRating: 5 }, il('14:00')), null, 'both done, she never pressed "end"');
  for (const o of [{ status: 'pending' }, { status: 'cancelled' }, { clientNoShowAt: 'x' }, { cleanerName: '—' }, { cleanerId: '' }, { startTime: '' }]) assert.equal(one(o, il('14:00')), null, JSON.stringify(o));
  // An edit cancels the job it replaces, in one write. A live one with a mark on it is a
  // cleaning that takes place, and was on no screen (24.12.2026).
  assert.deepEqual(pick(one({ replacedBy: 'b2' }, il('09:00', '2028-01-02'))), ['booked', 'later', 'later']);
  assert.equal(one({ replacedBy: 'b2', status: 'cancelled' }, il('14:00')), null);
});

// Ofek, 1.1.2027: a cleaning of 27.12 was still on his home screen on 1.1. And on 2.1.2027: "do not hide
// the banner as the cleaning ends; the first time he comes in after it he can still pay and rate, and then
// move to the next" — "the day after as well". When he has come in, and for how long: lib/bannerTurn, below.
test('the banner: a cleaning that is over stays for his first time in, whatever the day, and never after it', () => {
  const next = '2028-01-06';
  const shown = (o, at, had = false) => ban.bannerJob([job(o)], at, () => had)?.stage ?? null;
  const ends = (hhmm, day) => il(hhmm, day).toISOString();
  for (const o of [{}, { status: 'active' }, { status: 'done' }, { status: 'done', finishedAt: ends('12:40') }, { status: 'done', finishedAt: ends('14:30'), cleanerRating: 5 }, { payAskedBy: 'c1', payAskedWith: 'bit', payAskedAt: ends('13:10'), payAskedAmount: 240 }]) {
    for (const [at, day] of [['13:30'], ['23:59'], ['00:00', next], ['09:00', next], ['12:00', '2028-01-10'], ['13:00', '2028-02-04']]) {
      assert.ok(shown(o, il(at, day)), `${at} ${day}: ${JSON.stringify(o)}`);
      assert.equal(shown(o, il(at, day), true), null, `had its turn, ${at} ${day}: ${JSON.stringify(o)}`);
    }
    assert.equal(shown(o, il('13:01', '2028-02-04')), null, 'thirty days, as all that asks by itself');
  }
  // Begun yesterday and ended after midnight: it says so.
  const night = { startTime: '22:00' };
  assert.deepEqual([shown(night, il('00:30', next)), shown(night, il('01:00', next))], ['booked', 'over']);
  assert.equal(ban.bannerDay(job(night), il('09:00', next)), 'yesterday');
  // Closed days ahead, by a build of hers from before the lock: nothing ended yet; from its own end, as any.
  const ahead = { status: 'done', finishedAt: ends('11:00', '2028-01-01') };
  assert.equal(shown(ahead, il('13:00')), 'finished');
  // Its turn is its own: nothing of one that has not ended is hidden by it.
  for (const o of [{ bookingDate: next }, { status: 'active', startTime: '14:00' }]) assert.ok(shown(o, il('14:30'), true), JSON.stringify(o));
});

test('the banner: one from before this rule goes at the end of its own day, as it did', () => {
  const before = new Date(Date.parse(`${ban.ONCE_FROM}T00:00:00Z`) - 864e5).toISOString().slice(0, 10);
  const shown = (day, at) => ban.bannerJob([job({ bookingDate: day, status: 'done' })], il(...at))?.stage ?? null;
  assert.match(ban.ONCE_FROM, /^2027-\d\d-\d\d$/);
  assert.deepEqual([shown(before, ['23:59', before]), shown(before, ['00:00', ban.ONCE_FROM]), shown(ban.ONCE_FROM, ['23:59', ban.ONCE_FROM])], ['finished', null, 'finished']);
  const later = new Date(Date.parse(`${ban.ONCE_FROM}T00:00:00Z`) + 2 * 864e5).toISOString().slice(0, 10);
  assert.deepEqual([shown(before, ['12:00', later]), shown(ban.ONCE_FROM, ['12:00', later])], [null, 'finished']);
});

// 24.12.2026: a request paid with Bit left "₪240" in the chat the moment it was sent,
// and it stood there whether she turned it down or an hour was added.
test('the Bit line of a chat: by its booking as it is now, or no line', () => {
  const m = (o = {}) => ({ id: 'm1', type: 'bit_payment', amount: 240, bookingId: 'b1', fromUid: 'u1', ...o });
  const says = (over, line) => bit.bitLineAmount(m(line), over && job(over));
  assert.equal(says({ status: 'pending' }), null, 'nobody approved it');
  for (const status of ['cancelled', 'expired']) assert.equal(says({ status }), null, status);
  assert.equal(says(null), null, 'its booking is not here');
  for (const status of ['confirmed', 'onway', 'active', 'done']) assert.equal(says({ status }), 240, status);
  assert.equal(says({ total: 320 }), 320, 'as agreed since, not as written');
  assert.equal(says({ status: 'done', paymentStatus: 'paid' }), 240, 'paid: what it came to');
  assert.equal(says({}, { fromUid: 'c1' }), null, 'not written by the client of that booking');
  assert.equal(says({ clientUid: '' }, { fromUid: '' }), null);
  for (const id of ['', 'a/b', '../x', 7, undefined]) assert.equal(bit.bitJobOf(m({ bookingId: id })), '', String(id));
  assert.equal(bit.bitJobOf(m({ type: 'text' })), '');
  const rows = [{ id: 't', text: 'hi' }, m(), m({ id: 'm2', bookingId: 'b2' }), m({ id: 'm3', bookingId: undefined })];
  const jobs = new Map([['b1', job()], ['b2', job({ id: 'b2', status: 'pending' })]]);
  assert.deepEqual(bit.chatRows(rows, jobs).map((x) => x.id), ['t', 'm1']);
  assert.deepEqual(bit.chatRows(rows, new Map()).map((x) => x.id), ['t'], 'not read yet: no empty bubble');
  const many = Array.from({ length: 14 }, (_, i) => m({ bookingId: `j${i % 13}` }));
  assert.deepEqual(bit.bitJobIds(many), Array.from({ length: 10 }, (_, i) => `j${i + 3}`), 'the last ten bookings, each once');
});

test('photos of a job: only pictures kept on it, of the side asked for', () => {
  const img = 'data:image/jpeg;base64,AA';
  assert.deepEqual(room.sidePhotosOf({ beforePhotos: [img, 'https://x.example/a.jpg', 'http://x', 7, 'javascript:1'], afterPhotos: [] }, 'beforePhotos'), [img]);
  assert.deepEqual([room.sidePhotosOf({ afterPhotos: img }, 'afterPhotos'), room.sidePhotosOf(null, 'afterPhotos'), room.sidePhotosOf({}, 'beforePhotos')], [[], [], []]);
});

test('old jobs never greet anyone; thirty days, then history only', () => {
  // The release day itself, whichever it is set to: that day's job is asked about, the day before's is not.
  assert.match(ban.SETTLE_FROM, /^20\d\d-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/);
  const release = Date.parse(`${ban.SETTLE_FROM}T00:00:00Z`);
  const now = new Date(release + 10 * 86400000);
  const dayBefore = new Date(release - 86400000).toISOString().slice(0, 10);
  assert.equal(ban.ratePopupJob([job({ status: 'done', bookingDate: dayBefore })], new Set(), now), null);
  assert.equal(ban.payOffered(job({ status: 'done', bookingDate: dayBefore }), now), false);
  assert.equal(ban.ratePopupJob([job({ status: 'done', bookingDate: ban.SETTLE_FROM })], new Set(), now)?.id, 'b1');
  assert.equal(ban.ratePopupJob([job({ status: 'done' })], new Set(), il('13:00', '2028-02-04'))?.id, 'b1');
  assert.equal(ban.ratePopupJob([job({ status: 'done' })], new Set(), il('13:01', '2028-02-04')), null);
  assert.equal(ban.payOffered(job({ status: 'done' }), il('14:00', '2028-03-01')), true, 'its own card still takes the payment');
});

test('several jobs: the one going on, then the last that is over, then the nearest booked', () => {
  const now = il('15:00');
  const list = [
    job({ id: 'far', bookingDate: '2028-01-09' }),
    job({ id: 's2', bookingDate: '2028-01-14', seriesId: 'S' }),
    job({ id: 's1', bookingDate: '2028-01-07', seriesId: 'S' }),
    job({ id: 'yday', status: 'done', bookingDate: '2028-01-04' }),
    job({ id: 'morning', status: 'done', startTime: '07:00', hours: 2 }),
    job({ id: 'noon', status: 'done' }),
    job({ id: 'now', status: 'active', startTime: '14:00' }),
  ];
  const order = [];
  for (let left = list, j; (j = ban.bannerJob(left, now)); left = left.filter((b) => b.id !== j.b.id)) order.push(j.b.id);
  assert.deepEqual(order, ['now', 'noon', 'morning', 'yday', 's1', 'far', 's2']);
  // The last of them paid and rated, or its turn over: at once the next one booked, and none of those before it.
  const quiet = list.filter((b) => b.id !== 'now');
  assert.equal(ban.bannerJob(quiet.map((b) => (b.id === 'noon' ? { ...b, paymentStatus: 'paid', cleanerRating: 5 } : b)), now).b.id, 's1');
  assert.equal(ban.bannerJob(quiet, now, (b) => b.id === 'noon').b.id, 's1');
  // Those before it had theirs: that says nothing of the last.
  assert.equal(ban.bannerJob(quiet, now, (b) => b.id !== 'noon').b.id, 'noon');
  assert.equal(ban.bannerJob([], now), null);
  assert.equal(ban.bannerJob(null, now), null);
});

// Ofek, 1.1.2027: what he did not pay or rate stays on its card in the history.
test('once it had its turn both are on its own card: a day, five and 29 days later, closed by her or not, asked for or not', () => {
  const asks = { payAskedBy: 'c1', payAskedWith: 'bit', payAskedAt: il('13:10').toISOString(), payAskedAmount: 240 };
  for (const day of ['2028-01-06', '2028-01-10', '2028-02-03']) for (const closed of [{ status: 'done', finishedAt: il('13:00').toISOString() }, { status: 'done' }, { status: 'confirmed' }, { status: 'onway' }, { status: 'active' }]) for (const asked of [{}, asks]) {
    const b = job({ ...closed, ...asked });
    const at = il('09:00', day), say = `${day} ${JSON.stringify(closed)} ${Object.keys(asked).length}`;
    assert.equal(ban.bannerJob([b], at, () => true), null, say);
    assert.deepEqual([ban.payOffered(b, at), slot.canRateNow(b, at)], [true, true], say);
    assert.equal(!!pay.askedNow(b), !!asked.payAskedBy, say);
  }
});

test('three hundred bookings on one clock: the hour in Israel is worked out once, and never kept for another instant', () => {
  const list = Array.from({ length: 300 }, (_, i) => job({ id: `b${i}`, status: i % 5 ? 'done' : 'confirmed', bookingDate: new Date(Date.UTC(2028, 0, 5 - i)).toISOString().slice(0, 10) }));
  const Real = Intl.DateTimeFormat;
  let built = 0;
  Intl.DateTimeFormat = new Proxy(Real, { construct(target, args) { built++; return new target(...args); } });
  try {
    ban.bannerJob(list, il('14:07'));
    ban.ratePopupJob(list, new Set(), il('14:07'));
  } finally {
    Intl.DateTimeFormat = Real;
  }
  assert.ok(built <= 2, `${built} formatters`);
  assert.equal(slot.minutesPastStart(job(), il('10:01')), 1);
  assert.equal(slot.minutesPastStart(job(), il('10:02')), 2);
  assert.equal(slot.minutesPastStart(job(), il('10:01')), 1);
});

test('"did it not take place?" on its card: only where nobody pressed anything, and for thirty days', () => {
  const may = (o, at) => ban.mayBeNoShow(job(o), at);
  assert.equal(may({}, il('13:00')), true);
  assert.equal(may({ status: 'done' }, il('13:00')), true, 'closed by the client’s own phone');
  assert.equal(may({}, il('12:00')), false);
  assert.equal(may({ status: 'active', startedAt: il('10:00').toISOString() }, il('13:00')), false);
  assert.equal(may({ status: 'done', finishedAt: il('12:00').toISOString() }, il('13:00')), false);
  for (const o of [{ cleanerRating: 4 }, { paymentStatus: 'paid' }, { clientPaidAt: 'x', clientPaidAmount: 240 }, { clientNoShowAt: 'x' }, { cleanerName: '—' }, { cleanerId: '' }, { status: 'pending' }, { status: 'cancelled' }, { status: 'expired' }]) assert.equal(may(o, il('14:00')), false, JSON.stringify(o));
  assert.deepEqual([may({}, il('09:00', '2028-01-06')), may({}, il('13:00', '2028-02-04')), may({}, il('13:01', '2028-02-04'))], [true, true, false]);
});

test('one that went on past midnight, from before the rule of one turn: it does not go, to come back with her "finished"', () => {
  const [day, next, after] = ['2026-12-30', '2026-12-31', '2027-01-01']; // (until ONCE_FROM)
  const at = (hhmm) => il(hhmm, next).toISOString();
  const hour = (d) => `${d.toLocaleDateString('en-GB', { day: '2-digit', timeZone: 'Asia/Jerusalem' })} ${d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jerusalem' })}`;
  // Booked 20:00 to 23:00. What is on the banner, minute by minute, until the day after.
  const walk = (start, ...news) => {
    const seen = [];
    for (let t = il('19:00', day).getTime(); t <= il('12:00', after).getTime(); t += 60000) {
      const now = new Date(t);
      const b = Object.assign({ bookingDate: day, startTime: '20:00' }, start, ...news.filter(([from]) => il(...from) <= now).map(([, o]) => o));
      const stage = one(b, now)?.stage ?? '-';
      if (stage !== seen.at(-1)?.[1]) seen.push([hour(now), stage]);
    }
    return seen.map((x) => x.join(' ')).slice(1);
  };
  const late = [['22:30', day], { status: 'active', startedAt: il('22:30', day).toISOString() }];
  const onTime = [['20:00', day], { status: 'active', startedAt: il('20:00', day).toISOString() }];
  const byItself = [['02:00', next], { status: 'done', autoClosed: true }]; // the client's phone (closesByItself)
  // Begun late: until 01:30. Closed by her, by the phone, or by nobody.
  for (const end of [[['01:40', next], { status: 'done', finishedAt: at('01:40') }], byItself, [['02:20', next], { status: 'done', finishedAt: at('02:20') }]]) {
    const shut = `31 ${end[0][0]} finished`;
    assert.deepEqual(walk({}, late, end), ['30 22:30 active', '31 01:30 over', shut, '01 00:00 -'], shut);
  }
  assert.deepEqual(walk({}, late), ['30 22:30 active', '31 01:30 over', '01 00:00 -']);
  // More time, asked for and never answered: it waits for three hours after the end.
  const more = [['22:50', day], { extRequest: { hours: 1 } }];
  assert.deepEqual(walk({}, onTime, more), ['30 20:00 active', '31 02:00 over', '01 00:00 -']);
  assert.deepEqual(walk({}, onTime, more, byItself), ['30 20:00 active', '31 02:00 finished', '01 00:00 -']);
  // On time, or "started" pressed on it the next morning: over at 23:00, and gone at midnight.
  assert.deepEqual(walk({}, onTime), ['30 20:00 active', '30 23:00 over', '31 00:00 -']);
  assert.deepEqual(walk({}, [['09:00', next], { status: 'active', startedAt: at('09:00') }]), ['30 23:00 over', '31 00:00 -']);
});
test('the popup: the latest one over, once put off not again, never one rated in the banner', () => {
  const now = il('17:00');
  const a = job({ id: 'a', status: 'done', bookingDate: '2028-01-03' });
  const b = job({ id: 'b', status: 'done' });
  assert.equal(ban.ratePopupJob([a, b], new Set(), now).id, 'b');
  assert.equal(ban.ratePopupJob([a, b], new Set(['b']), now).id, 'a');
  assert.equal(ban.ratePopupJob([a, { ...b, cleanerRating: 4 }], new Set(['a']), now), null);
  assert.equal(ban.ratePopupJob([job({ status: 'active' })], new Set(), il('13:30')), null, 'she may still be there');
  assert.equal(ban.ratePopupJob([job({ status: 'active' })], new Set(), il('16:00')).id, 'b1');
  assert.equal(ban.ratePopupJob([job()], new Set(), il('13:30')), null, 'approved and not closed yet: the same three hours');
  assert.equal(ban.ratePopupJob([job()], new Set(), il('16:00')).id, 'b1');
  assert.equal(ban.ratePopupJob([job({ status: 'done', bookingDate: '2026-12-01' })], new Set(), now), null);
});

test('closes by itself: as the app did, on Israel’s clock and in half hours', () => {
  // Three hours after the end in every state (24.12.2026): an approved job was
  // closed a minute after it, before she had pressed anything.
  assert.equal(ban.closesByItself(job({ hours: 2.5 }), il('12:31')), false, 'approved, just over');
  assert.equal(ban.closesByItself(job({ hours: 2.5 }), il('15:29')), false);
  assert.equal(ban.closesByItself(job({ hours: 2.5 }), il('15:30')), true);
  assert.equal(ban.closesByItself(job({ status: 'onway' }), il('15:59')), false);
  assert.equal(ban.closesByItself(job({ status: 'active' }), il('16:00')), true);
  assert.equal(ban.closesByItself(job({ recurring: 'weekly' }), il('16:00')), false);
  assert.equal(ban.closesByItself(job({ recurring: 'once' }), il('16:00')), true);
  assert.equal(ban.closesByItself(job(), il('13:00', '2028-01-08')), false, 'three days');
  assert.equal(ban.closesByItself(job({ status: 'done' }), il('16:00')), false);
});

test('the ask: handed over once, stands half an hour, heard by a screen already in front', () => {
  let heard = 0;
  const stop = ask.onRateAsk(() => { heard++; });
  ask.askRate('x', 1000);
  assert.equal(heard, 1);
  assert.equal(ask.takeRateAsk(2000), 'x');
  assert.equal(ask.takeRateAsk(2000), '');
  ask.askRate('y', 1000);
  assert.equal(ask.takeRateAsk(1000 + ask.RATE_ASK_MS), '');
  stop();
  ask.askRate('z', 1); ask.takeRateAsk(2);
  assert.equal(heard, 2);
  const now = il('14:00');
  assert.equal(ask.rateAskOutcome(job({ status: 'done' }), 'u1', now), 'open');
  assert.equal(ask.rateAskOutcome(job({ status: 'done', cleanerRating: 5 }), 'u1', now), 'rated');
  assert.equal(ask.rateAskOutcome(job({ status: 'done' }), 'other', now), 'none');
  assert.equal(ask.rateAskOutcome(job({ status: 'cancelled' }), 'u1', now), 'none');
  assert.equal(ask.rateAskOutcome(null, 'u1', now), 'none');
  assert.equal(ask.rateAskOutcome(job(), 'u1', il('11:00')), 'none');
});

test('words: seven languages, the same keys, nothing empty, no leftover braces', () => {
  assert.deepEqual([...words.SETTLE_LANGS].sort(), ['ar', 'en', 'fr', 'he', 'hi', 'ru', 'uk']);
  const flat = (w) => {
    const out = {};
    const args = { hours: [[1], [2], [2.5], [5]], minutes: [[0], [1], [2], [5]], pay: [[240], [0]], payRest: [[80]], rated: [[4]], clientPaidPart: pay.PAY_WAYS.map((x) => [x, 240, 80]), more: [[1], [2], [5]], payTo: [['Dana']], askTitle: [['Dana']], askThen: [['Dana']], askName: [['Dana']],
      askHow: [[['bit', 'paybox', 'bank'], 240], [['bit'], 240, true]], askSteps: [['bit', 'Dana', 240], ['paybox', 'Dana', 240, true]], askLine: ['bit', 'paybox', 'bank'].map((x) => [x, 240]), askDone: [['bit'], ['bank']], checkName: [['Dana']],
      ...Object.fromEntries(['askedLine', 'askedOnce', 'askedAgain', 'askedCancel'].map((k) => [k, [['bit', 270], ['paybox', 270]]])) };
    for (const [k, v] of Object.entries(w)) {
      if (typeof v === 'string') { out[k] = v; continue; }
      const each = args[k] ?? (k === 'stepsLink' ? [['bit', 'Dana', 240], ['paybox', 'Dana', 240]] : ['stepsPhone', 'askPaid'].includes(k) ? pay.PAY_WAYS.filter((x) => k === 'askPaid' || x === 'bit' || x === 'paybox').map((x) => [x, 240]) : pay.PAY_WAYS.filter((x) => !['openApp', 'profilePhone', 'onPhoneOnly'].includes(k) || x === 'bit' || x === 'paybox').filter((x) => !['noDetails', 'addDetails'].includes(k) || x !== 'cash').map((x) => [x]));
      each.forEach((a) => { out[`${k}(${a.join(',')})`] = v(...a); });
    }
    return out;
  };
  const he = flat(words.settleWords('he'));
  for (const lang of words.SETTLE_LANGS) {
    const w = flat(words.settleWords(lang));
    assert.deepEqual(Object.keys(w), Object.keys(he), lang);
    for (const [k, v] of Object.entries(w)) {
      assert.ok(v.trim().length > 0, `${lang} ${k}`);
      assert.doesNotMatch(v, /undefined|NaN|\{|\}|\$\{/, `${lang} ${k}`);
      assert.doesNotMatch(v, /« | »/, `${lang} ${k}: a mark could stand alone at the end of a line`);
      if (k === 'rated(4)') assert.deepEqual([v.split(' ').filter((x) => /\d/.test(x)).length, v.includes(' :')], [1, false], `${lang}: a digit, or the colon, could stand alone on a line of the button`);
      // Hebrew quoted in a left-to-right line, with "QR" in it: whole, or its two halves change places.
      if (lang !== 'he' && /קוד ה-QR/.test(v)) assert.match(v, /\u2068[^\u2069]*קוד ה-QR הקבוע שלי לקבלת כסף[^\u2069]*\u2069/, `${lang} ${k}`);
      if (lang !== 'he') assert.doesNotMatch(v.replace(/עוד|\u2068בקשה\u2069|קוד ה-QR הקבוע שלי לקבלת כסף/g, ''), /[\u0590-\u05FF]/, `Hebrew left in ${lang} ${k}`);
    }
    if (process.env.SHOW) console.log(`== ${lang}\n${Object.entries(w).map(([k, v]) => `${k}: ${v}`).join('\n')}`);
  }
  assert.equal(words.settleWords('xx'), words.settleWords('he'));
  // "Did it not take place?": what a yes does, in one sentence, with no question in it. It asked whether
  // the cleaning should leave the screen, and on the booking's card it stays (1.1.2027).
  for (const lang of words.SETTLE_LANGS) assert.doesNotMatch(words.settleWords(lang).noShowAsk, /[?\u061F]|[.\u0964].*\S.*[.\u0964]/, lang);
  assert.equal(words.settleWords('he').noShowAsk, 'לא נבקש עליו תשלום או דירוג.');
  // "{m} ago": less than a minute is one, and the word follows the number (24.12.2026).
  const ago = {
    he: ['דקה', 'דקה', '2 דקות', '5 דקות', '11 דקות', '21 דקות'], en: ['1 minute', '1 minute', '2 minutes', '5 minutes', '11 minutes', '21 minutes'],
    ru: ['1 минуту', '1 минуту', '2 минуты', '5 минут', '11 минут', '21 минуту'], ar: ['دقيقة', 'دقيقة', 'دقيقتين', '5 دقائق', '11 دقيقة', '21 دقيقة'],
    fr: ['1 minute', '1 minute', '2 minutes', '5 minutes', '11 minutes', '21 minutes'], hi: ['1 मिनट', '1 मिनट', '2 मिनट', '5 मिनट', '11 मिनट', '21 मिनट'],
    uk: ['1 хвилину', '1 хвилину', '2 хвилини', '5 хвилин', '11 хвилин', '21 хвилину'],
  };
  for (const [lang, said] of Object.entries(ago)) assert.deepEqual([0, 1, 2, 5, 11, 21].map((n) => words.settleWords(lang).minutes(n)), said, lang);
  // One, two and more: every card that says how long goes by these (24.12.2026).
  const lengths = {
    he: ['שעה', 'שעתיים', '3 שעות'], en: ['1 hour', '2 hours', '3 hours'], ru: ['1 час', '2 часа', '3 часа', '5 часов'], uk: ['1 година', '2 години', '3 години', '5 годин'],
    ar: ['ساعة', 'ساعتان', '3 ساعات', '5 ساعات', '11 ساعة'], fr: ['1 heure', '2 heures', '3 heures'], hi: ['1 घंटा', '2 घंटे', '3 घंटे'],
  };
  for (const [lang, said] of Object.entries(lengths)) said.forEach((x, i) => assert.equal(words.settleWords(lang).hours([1, 2, 3, 5, 11][i]).replace(/\u00a0/g, ' '), x, lang));
  // What was copied, and what to do in the app, are said apart: the second stays when the first is no longer true.
  for (const lang of words.SETTLE_LANGS) {
    const w = words.settleWords(lang);
    for (const x of ['bit', 'paybox']) {
      assert.ok(!w.stepsLink(x, 'Dana', 240).includes(w.amountCopied), lang);
      assert.ok(!w.stepsPhone(x, 240).includes(w.phoneCopied), lang);
      assert.match(w.stepsLink(x, 'Dana', 240) + w.stepsPhone(x, 240), /240.*240/s, lang);
    }
  }
});

test('rooms: the last press is the default, an edited job keeps its own', () => {
  assert.equal(rooms.homeRoomsOf({ homeRooms: '4' }), '4');
  for (const bad of [null, {}, { homeRooms: 4 }, { homeRooms: { a: 1 } }, { homeRooms: '7' }]) assert.equal(rooms.homeRoomsOf(bad), null);
  assert.equal(rooms.formRooms(undefined, '4'), '4');
  assert.equal(rooms.formRooms('3', '4'), '3');
  assert.equal(rooms.formRooms(null, '4'), null);
  assert.equal(rooms.formHours(undefined, '4', []), 4);
  assert.equal(rooms.formHours(2, '4', []), 2);
  assert.equal(rooms.formHours(undefined, '5+', ['ניקיון ספות']), 2);
  assert.equal(rooms.formHours(undefined, null, []), 2);
});

test('documents: a map where the new fields belong is dropped', () => {
  const j = shape.shapeJob({ clientPaidAt: { a: 1 }, clientPaidWith: { a: 1 }, clientPaidAmount: { a: 1 }, clientNoShowAt: { a: 1 }, payAskedBy: { a: 1 }, payAskedWith: { a: 1 }, payAskedAt: { a: 1 }, payAskedAmount: { a: 1 }, status: 'done' });
  assert.deepEqual(j, { status: 'done' });
  assert.deepEqual(shape.shapePrivateProfile({ bitLink: { a: 1 }, bitPhone: '050' }), { bitPhone: '050' });
  const kept = { clientPaidAt: 'x', clientPaidWith: 'bit', clientPaidAmount: 240, clientNoShowAt: 'x', payAskedBy: 'c1', payAskedWith: 'bit', payAskedAt: 'x', payAskedAmount: 240 };
  assert.deepEqual(shape.shapeJob({ ...kept }), kept);
  // Her own form reads both back, and so does a client's remembered rooms.
  assert.equal(shape.shapeOwnProfile({ name: 'x' }, { bitLink: 'https://www.bitpay.co.il/app/me/ABCDE' }).bitLink, 'https://www.bitpay.co.il/app/me/ABCDE');
  assert.equal(shape.shapePrivateProfile({ bitLink: 'https://www.bitpay.co.il/app/me/ABCDE' }).bitLink, 'https://www.bitpay.co.il/app/me/ABCDE');
  assert.equal(rooms.homeRoomsOf(shape.shapeOwnProfile({}, { homeRooms: '4' })), '4');
});

// ── "I got the money", asked, taken back and shown (24.12.2026) ──
test('got the money: asked with what is left, marked, and taken back to the state it waited in', () => {
  const b = job({ status: 'active', payment: 'cash', paymentStatus: 'awaiting_cash' });
  assert.equal(pay.gotAmount(b), 240);
  const marked = { ...b, ...pay.gotMark(il('12:00')) };
  assert.deepEqual([marked.paymentStatus, marked.paidAt], ['paid', il('12:00').toISOString()]);
  assert.equal(pay.payDone(marked), true);
  const { paidAt: _gone, ...back } = { ...marked, ...pay.gotUndone(marked) };
  assert.deepEqual(back, b, 'exactly as before the press');
  assert.equal(pay.payDone(back), false, 'and the client can pay again');
  for (const [way, state] of [['bit', 'awaiting_bit'], ['paybox', 'awaiting_paybox'], ['bank', 'awaiting_bank'], ['cash', 'awaiting_cash']])
    assert.equal(pay.gotUndone(job({ payment: way })).paymentStatus, state);
  // The client had marked it as paid: his mark stays, and the question still names a sum.
  const said = job({ status: 'done', clientPaidAt: il('13:00').toISOString(), clientPaidWith: 'bit', clientPaidAmount: 240 });
  assert.equal(pay.amountDue(said), 0);
  assert.equal(pay.gotAmount(said), 240);
  assert.equal(pay.gotAmount(null), 0);
});

test('taking the mark back: hers, only on a marked job, up to seven days after it', () => {
  const b = (o) => job({ status: 'done', paymentStatus: 'paid', paidAt: 'x', ...o });
  for (const status of ['confirmed', 'onway', 'active', 'done']) assert.equal(pay.mayUndoGot(b({ status }), il('14:00')), true, status);
  assert.equal(pay.mayUndoGot(b({ status: 'cancelled' }), il('14:00')), false);
  assert.equal(pay.mayUndoGot(b({ paymentStatus: 'awaiting_bit' }), il('14:00')), false);
  assert.equal(pay.mayUndoGot(b(), il('13:00', '2028-01-12')), true, 'the seventh day');
  assert.equal(pay.mayUndoGot(b(), il('13:01', '2028-01-12')), false);
  assert.equal(pay.mayUndoGot(b({ bookingDate: undefined }), il('14:00')), false);
  assert.equal(pay.mayUndoGot(null), false);
});

test('a finished job says whether it was paid; one that was not finished says nothing', () => {
  const b = (o) => pay.moneyState(job({ status: 'done', ...o }));
  assert.equal(b({ paymentStatus: 'paid' }), 'paid');
  assert.equal(b({ paymentStatus: 'awaiting_bit' }), 'open');
  assert.equal(b({ clientPaidAt: 'x', clientPaidWith: 'bit', clientPaidAmount: 240 }), 'said');
  for (const none of [{ status: 'active', paymentStatus: 'paid' }, { status: 'cancelled' }, { clientNoShowAt: 'x' }, { total: 0 }, { cleanerId: '' }]) assert.equal(b(none), null, JSON.stringify(none));
  assert.equal(pay.moneyState(null), null);
});

test('the question and the marks in all seven languages', () => {
  const heOnly = /[\u0590-\u05FF]/;
  for (const L of ['he', 'en', 'ru', 'uk', 'ar', 'fr', 'hi']) {
    const w = words.settleWords(L);
    const q = w.askGot(250, 'Dana');
    assert.match(q, /250/, L); assert.match(q, /Dana/, L);
    for (const t of [q, w.askGot(0, ''), w.yesGot, w.gotUndo, w.notMarkedPaid]) {
      assert.ok(t && !/undefined|null|\b0\b/.test(t), `${L}: ${t}`);
      assert.equal(heOnly.test(t), L === 'he', `${L}: ${t}`);
    }
  }
});

// ── the provider asks for the payment (Ofek, 24.12.2026) ─────────────────────

test('asking for the payment: once the job is over, while the client can still pay, and something is left', () => {
  const ask = (o, at = il('14:00')) => ban.askOffered(job({ status: 'done', ...o }), at);
  assert.equal(ask({}), true);
  assert.equal(ask({ status: 'active' }, il('11:00')), false, 'still cleaning');
  for (const status of ['confirmed', 'onway', 'active']) assert.equal(ask({ status }), true, `${status}, its hours gone by`);
  assert.equal(ask({ status: 'confirmed' }, il('09:00')), false, 'not begun');
  for (const no of [{ status: 'pending' }, { status: 'cancelled' }, { paymentStatus: 'paid' }, { total: 0 }, { clientNoShowAt: 'x' }, { cleanerId: '' }, { clientName: '—' }, { cleanerName: '—' },
    { clientPaidAt: 'x', clientPaidWith: 'bit', clientPaidAmount: 240 }]) assert.equal(ask(no), false, JSON.stringify(no));
  assert.equal(ask({ clientPaidAt: 'x', clientPaidWith: 'bit', clientPaidAmount: 200 }), true, 'a part is left');
  assert.equal(ban.askOffered(null), false);
});

test('asking: in her own ways and never in cash; her app is opened with nobody’s number in the address', () => {
  assert.deepEqual(pay.askWaysOf(['cash', 'bit', 'bank'], 'cash'), ['bit', 'bank'], 'a board job is stored as cash');
  assert.deepEqual(pay.askWaysOf(['bit', 'paybox'], 'paybox'), ['paybox', 'bit']);
  assert.deepEqual(pay.askWaysOf(['cash'], 'cash'), []);
  assert.deepEqual(pay.askWaysOf(undefined, 'cash'), []);
  assert.deepEqual(['bit', 'paybox', 'bank', 'cash'].map(pay.askAddress), [pay.BIT_OPEN, pay.PAYBOX_OPEN, null, null]);
});

test('the client’s number as her app looks for it', () => {
  for (const raw of ['0521234567', '052-123-4567', '+972521234567', '972 52 123 4567', '00972521234567', '521234567', '+972 052 1234567']) assert.equal(pay.askPhone(raw), '0521234567', raw);
  for (const raw of ['', null, undefined, '031234567', '12345', '05212345678', {}, 'אין']) assert.equal(pay.askPhone(raw), '', String(raw));
});

test('the words of asking, in all seven languages', () => {
  const heOnly = /[\u0590-\u05FF]/;
  const menu = '\u2068בקשה\u2069';
  for (const L of words.SETTLE_LANGS) {
    const w = words.settleWords(L);
    for (const way of ['bit', 'paybox']) {
      const steps = w.askSteps(way, 'Dana', 247.5);
      for (const x of [way === 'bit' ? 'Bit' : 'PayBox', 'Dana', '247.5', menu]) assert.ok(steps.includes(x), `${L}: ${steps}`);
      const line = w.askLine(way, 247.5);
      assert.ok(line.includes('247.5') && line.includes(way === 'bit' ? 'Bit' : 'PayBox'), `${L}: ${line}`);
    }
    assert.ok(w.askLine('bank', 240).includes('240'), L);
    for (const x of [w.askTitle('Dana'), w.askThen('Dana'), w.askName('Dana')]) assert.match(x, /Dana/, L);
    const all = [w.askTitle('Dana'), w.askBtn, w.askSteps('bit', 'Dana', 240).replace(menu, ''), w.askSteps('bit', 'Dana', 240, true).replace(menu, ''), w.askHow(['bit'], 240).replace(menu, ''), w.askHow(['bit'], 240, true).replace(menu, ''), w.askThen('Dana'), w.askName('Dana'), w.askNoPhone, w.askBank,
      w.askDone('bit'), w.askDone('bank'), w.askTold, w.askFailed, w.askUnsure, w.askLine('bit', 240), w.askLine('bank', 240), w.askWhatsapp];
    for (const x of all) {
      assert.ok(x && !/undefined|null/.test(x), `${L}: ${x}`);
      assert.equal(heOnly.test(x), L === 'he', `${L}: ${x}`);
    }
    assert.notEqual(w.askDone('bit'), w.askDone('bank'), L);
    assert.notEqual(w.askUnsure, w.askFailed, L);
    // Bit and PayBox alone: a transfer opens nothing.
    assert.equal(w.askHow(['bit', 'paybox', 'bank'], 240), w.askHow(['bit', 'paybox'], 240), L);
    assert.ok(w.askHow(['paybox', 'bit'], 247.5).includes('PayBox / Bit') && w.askHow(['paybox', 'bit'], 247.5).includes('247.5'), L);
    // No number: nothing says to paste one, or that one was copied.
    assert.notEqual(w.askSteps('bit', 'Dana', 240, true), w.askSteps('bit', 'Dana', 240), L);
    assert.notEqual(w.askHow(['bit'], 240, true), w.askHow(['bit'], 240), L);
  }
});

// ── a request of hers that still stands (Ofek, 24.12.2026) ───────────────────

const asked = (o = {}) => job({ status: 'done', total: 270, payAskedBy: 'c1', payAskedWith: 'bit', payAskedAt: il('13:05').toISOString(), payAskedAmount: 270, ...o });

test('asked for in Bit or PayBox: the client is led there, for the amount she asked', () => {
  assert.deepEqual(pay.askedNow(asked()), { way: 'bit', amount: 270 });
  assert.deepEqual(pay.askedNow(asked({ payAskedWith: 'paybox' })), { way: 'paybox', amount: 270 });
  assert.equal(pay.askedNow(asked({ payAskedWith: 'bank' })), null, 'a transfer is only reminded of: paid as ever');
  for (const none of [job({ status: 'done' }), null, undefined]) assert.equal(pay.askedNow(none), null, 'nothing was sent');
});

test('…until it is paid, or another amount is due', () => {
  assert.equal(pay.askedNow(asked({ paymentStatus: 'paid' })), null, 'she has the money');
  assert.equal(pay.askedNow(asked({ clientPaidAt: 'x', clientPaidWith: 'cash', clientPaidAmount: 270 })), null, 'marked as paid');
  assert.equal(pay.askedNow(asked({ clientPaidAt: 'x', clientPaidWith: 'cash' })), null, 'marked, with no amount');
  assert.equal(pay.askedNow(asked({ hours: 4, total: 360 })), null, 'more time approved since');
  assert.equal(pay.askedNow(asked({ clientPaidAt: 'x', clientPaidWith: 'cash', clientPaidAmount: 100 })), null, 'a part paid since');
  // The rest, asked for as the rest; and she takes her own mark back: it stands again.
  const rest = { total: 360, clientPaidAt: 'x', clientPaidWith: 'cash', clientPaidAmount: 270.3 };
  assert.deepEqual(pay.askedNow(asked({ ...rest, payAskedAmount: 89.7 })), { way: 'bit', amount: 89.7 });
  assert.deepEqual(pay.askedNow({ ...asked({ paymentStatus: 'paid' }), ...pay.gotUndone(asked()) }), { way: 'bit', amount: 270 });
  // "I paid", answered on it: the way that was asked, and it is over.
  const mark = pay.paidAnswer(asked(), pay.payQuestion(asked(), 'bit'), il('14:00'));
  assert.deepEqual([mark.clientPaidWith, mark.clientPaidAmount, pay.askedNow(asked(mark))], ['bit', 270, null]);
});

test('…and a mark that is none is no request, as stored or as the screens read it', () => {
  for (const junk of [{ payAskedWith: 'cash' }, { payAskedWith: 'Bit' }, { payAskedWith: '' }, { payAskedWith: null }, { payAskedWith: ['bit'] }, { payAskedWith: { a: 1 } }, { payAskedWith: undefined },
    { payAskedAt: '' }, { payAskedAt: 'x' }, { payAskedAt: null }, { payAskedAt: { a: 1 } }, { payAskedAt: true }, { payAskedAt: undefined },
    { payAskedAmount: '270' }, { payAskedAmount: 0 }, { payAskedAmount: -270 }, { payAskedAmount: NaN }, { payAskedAmount: null }, { payAskedAmount: { a: 1 } }, { payAskedAmount: undefined },
    { total: null, payAskedAmount: 0 },
    // Another provider's, from before the job was given back to the board; and nobody's.
    { payAskedBy: 'c2' }, { payAskedBy: '' }, { payAskedBy: { a: 1 } }, { payAskedBy: undefined }, { cleanerId: undefined, payAskedBy: undefined }, { cleanerId: '', payAskedBy: '' }]) {
    const b = asked(junk);
    assert.equal(pay.askedNow(b), null, JSON.stringify(junk));
    assert.equal(pay.askedNow(shape.shapeJob(b)), null, JSON.stringify(junk));
  }
  assert.deepEqual(pay.askedNow(shape.shapeJob(asked())), { way: 'bit', amount: 270 });
});

test('the words of a request that stands, in all seven languages', () => {
  const he = words.settleWords('he');
  const plain = (x) => x.replace(/[\u2066-\u2069]/g, '');
  assert.equal(plain(he.askedLine('bit', 270)), 'נשלחה אליך בקשת תשלום ב-Bit על\u00a0₪270');
  assert.equal(he.askedOnce('bit'), 'כבר נשלחה אליך בקשה ב-Bit. אם משלמים כאן, לא מאשרים אותה שם.');
  assert.equal(he.askedCancel('bit'), 'לפני בקשה ב-PayBox, כדאי לבטל את הבקשה ב-Bit.');
  assert.equal(plain(he.askedAgain('bit', 270)), 'כבר נשלחה בקשה ב-Bit על ₪270');
  assert.deepEqual([he.openApp('bit'), he.iPaid, he.askedOther], ['לפתוח את Bit', 'שילמתי', 'לשלם בדרך אחרת']);
  for (const L of words.SETTLE_LANGS) {
    const w = words.settleWords(L);
    for (const [way, app] of [['bit', 'Bit'], ['paybox', 'PayBox']]) {
      for (const x of [w.askedLine(way, 247.5), w.askedAgain(way, 247.5)]) assert.ok(x.includes(app) && x.includes('\u2066₪247.5\u2069'), `${L}: ${x}`);
      assert.ok(w.askedOnce(way).includes(app), L);
      // First the other app, then the one to cancel in.
      const [other, cancel] = [way === 'bit' ? 'PayBox' : 'Bit', w.askedCancel(way)];
      assert.ok(cancel.indexOf(other) >= 0 && cancel.lastIndexOf(app) > cancel.indexOf(other), `${L}: ${cancel}`);
      // The amount, where it ends the line (in French the app), is not left alone on a second one: no plain space before it.
      if (L === 'hi') assert.match(w.askedLine(way, 270), /\u00a0है$/, 'the last word alone on a line');
      if (L !== 'hi') assert.doesNotMatch(plain(w.askedLine(way, 270)), / (₪|dans|Bit$|PayBox$)/, `${L}: ${w.askedLine(way, 270)}`);
    }
    for (const x of [w.askedLine('bit', 270), w.askedOther, w.askedOnce('bit'), w.askedAgain('bit', 270), w.askedCancel('bit'), w.iPaid, w.iPaidCash]) assert.equal(/[\u0590-\u05FF]/.test(x), L === 'he', `${L}: ${x}`);
    // One short line each, at 320px too.
    for (const x of [w.askedLine('paybox', 1247.5), w.askedAgain('paybox', 1247.5)]) assert.ok(plain(x).length <= 65, `${L}: ${x}`);
    assert.ok(w.askedOther.length <= 30, L);
    for (const x of [w.askedOnce('paybox'), w.askedCancel('paybox')]) assert.ok(x.length <= 95, `${L}: ${x}`);
    // "I paid" is a button of the home page now: a word, and no form to fill in.
    assert.doesNotMatch(w.iPaid + w.iPaidCash, /[()]/, L);
  }
});
