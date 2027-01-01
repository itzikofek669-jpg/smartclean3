// A request she sent from her own Bit or PayBox, on the client's side (Ofek,
// 24.12.2026): the piece that draws it (lib/PayAsked), and the banner with it
// (lib/ClientJobBanner). When a request stands is test/settle.test.mjs; the payment
// sheet with it is test/settleWindows.test.mjs; hers is test/askPay.test.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { SETTLE_FROM } from '../.tsbuild/jobBanner.mjs';
import * as jobBanner from '../.tsbuild/jobBanner.mjs';
import * as bookingSlot from '../.tsbuild/bookingSlot.mjs';
import * as payWays from '../.tsbuild/payWays.mjs';
import { settleWords, SETTLE_LANGS } from '../.tsbuild/settleWords.mjs';
import { elements, loadLib, mount, parts } from './drawn.mjs';

const he = settleWords('he');
const NOW = new Date(`${SETTLE_FROM}T18:00:00Z`);
const job = (over = {}) => ({
  id: 'b1', clientUid: 'c1', cleanerId: 'p1', cleanerName: 'דנה', status: 'done', bookingDate: SETTLE_FROM,
  startTime: '10:00', hours: 3, total: 270, payment: 'bit', payAskedBy: 'p1', payAskedWith: 'bit', payAskedAt: NOW.toISOString(), payAskedAmount: 270, ...over,
});
const colors = new Proxy({}, { get: (_o, k) => String(k) });
const t = { types: {}, nextJobOpen: 'לפרטי ההזמנה' };
const language = (lang, textScale = 1) => ({ __esModule: true, T: 'T', useAppColors: () => colors, useLanguage: () => ({ t, lang, textScale, isRTL: lang === 'he' || lang === 'ar' }) });
const buttons = { BTN: {}, BTN_SM: {} };
/** What a style says, whether it is one or a list of them. */
const style = (e) => Object.assign({}, ...[e.props.style].flat(9).filter(Boolean));

/** lib/PayAsked on `hooks`, with what it opens and logs in `log`. */
const piece = (hooks, log, lang) => loadLib('lib/PayAsked.tsx', {
  react: { __esModule: true, default: {}, ...hooks }, 'react-native': parts({ Linking: { openURL: async (x) => { log.opened.push(x); if (log.fails) throw new Error(`No app for ${x}`); } } }),
  './LanguageContext': language(lang), './logError': { logError: (where, err) => log.errors.push([where, String(err?.message)]) }, './payWays': payWays,
  './settleParts': loadLib('lib/settleParts.tsx', { react: { __esModule: true, default: {} }, 'react-native': parts(), './buttonStyles': buttons, './LanguageContext': language(lang) }),
  './settleWords': { settleWords },
});

function banner(b, lang = 'he', others = [], textScale = 1) {
  const log = { opened: [], errors: [], pays: [], rates: [], opens: [] };
  // The card and the piece are drawn in place: of what they keep, nothing is needed here.
  const still = { useState: (x) => [typeof x === 'function' ? x() : x, () => {}], useRef: (x) => ({ current: x }), useMemo: (fn) => fn() };
  const { JobBanner } = loadLib('lib/ClientJobBanner.tsx', {
    react: { __esModule: true, default: {}, ...still }, 'react-native': parts({ StyleSheet: { create: (x) => x } }), './bookingSlot': bookingSlot, './jobBanner': jobBanner,
    './cityNames': { cityNamesFor: () => ({}) }, './jobUtils': { formatJobDate: String, stripEmoji: String }, './LanguageContext': language(lang, textScale),
    './logError': { logError: assert.fail }, './PayAsked': piece(still, log, lang), './payWays': payWays, './settleWords': { settleWords },
  });
  const rig = mount(() => JobBanner, {
    bookings: [b, ...others], now: NOW, lang, onPay: (x, at) => log.pays.push([x.id, at]), onRate: (x) => log.rates.push(x.id), onOpen: () => log.opens.push(1), onNoShow: async () => {},
  });
  return Object.assign(rig, { log });
}

test('the banner, a request stands: what was asked, open Bit and "I paid", and a small link to the other ways', () => {
  const rig = banner(job());
  assert.ok(rig.says(he.askedLine('bit', 270)));
  for (const x of [he.pay(270), he.leftBoth, he.leftPay]) assert.ok(!rig.says(x), `not "${x}" beside it`);
  // The app itself, bare, straight from the card.
  rig.press(he.openApp('bit'));
  assert.deepEqual([rig.log.opened, rig.log.pays], [[payWays.BIT_OPEN], []]);
  rig.press(he.iPaid).press(he.askedOther);
  assert.deepEqual(rig.log.pays, [['b1', 'paid'], ['b1', 'ways']]);
  rig.press(he.rate);
  assert.deepEqual([rig.log.rates, rig.log.opens], [['b1'], []]);
  const box = banner(job({ payAskedWith: 'paybox', cleanerRating: 5 }));
  assert.ok(box.says(he.askedLine('paybox', 270)));
  box.press(he.openApp('paybox'));
  assert.deepEqual(box.log.opened, [payWays.PAYBOX_OPEN]);
});

test('a press between the buttons stays there; on the line it opens the booking, as on the rest of the card', () => {
  const rig = banner(job());
  const stops = rig.all().filter((e) => e.props.onStartShouldSetResponder?.() === true);
  const inside = stops.flatMap((e) => [...elements(e)]).filter((e) => e.type === 'T').map((e) => e.props.children);
  for (const x of [he.openApp('bit'), he.iPaid, he.askedOther, he.rate]) assert.ok(inside.includes(x), x);
  assert.ok(!inside.includes(he.askedLine('bit', 270)));
});

test('no request, or none that stands: "pay" as ever, and the sheet opens as ever', () => {
  const rest = { clientPaidAt: 'x', clientPaidWith: 'bit', clientPaidAmount: 100 };
  for (const [b, label] of [
    [job({ payAskedWith: undefined }), he.pay(270)], [job({ payAskedWith: 'bank' }), he.pay(270)], [job({ payAskedAmount: '270' }), he.pay(270)],
    [job({ total: 360, hours: 4 }), he.pay(360)], [job(rest), he.payRest(170)],
    // From whoever had the job before it went back to the board.
    [job({ payAskedBy: 'p2' }), he.pay(270)],
  ]) {
    const rig = banner(b);
    assert.ok(!rig.button(he.askedOther) && !rig.button(he.iPaid) && !rig.button(he.openApp('bit')), label);
    assert.ok(rig.says(he.leftBoth));
    rig.press(label);
    assert.deepEqual(rig.log.pays, [['b1', undefined]]);
  }
  // Marked as paid: settled, whatever was asked.
  const paid = banner(job({ clientPaidAt: 'x', clientPaidWith: 'bit', clientPaidAmount: 270 }));
  assert.ok(paid.says(`\u200F✓ ${he.paid}`) && !paid.says(he.askedLine('bit', 270)));
});

test('the two buttons share a row in equal halves, and the rating has a row of its own', () => {
  for (const lang of SETTLE_LANGS) {
    const w = settleWords(lang);
    const rig = banner(job({ payAskedWith: 'paybox' }), lang);
    const rows = rig.all().filter((e) => e.type === 'View' && style(e).flexDirection === 'row-reverse' && style(e).gap === 8 && style(e).marginTop === 7);
    const in_ = (row) => [row.props.children].flat(9).filter((x) => x && typeof x === 'object');
    assert.deepEqual(rows.map((r) => in_(r).length), [2, 1], lang);
    assert.deepEqual(in_(rows[0]).map((e) => [style(e).flex, style(e).minHeight]), [[1, 44], [1, 44]]);
    // Whatever its length, a text goes on to a second line and is not cut.
    for (const words of [w.askedLine('paybox', 270), w.openApp('paybox'), w.iPaid, w.askedOther]) {
      const text = rig.all().find((e) => e.type === 'T' && e.props.children === words);
      assert.ok(text, `${lang}: ${words}`);
      assert.equal(text.props.numberOfLines, undefined, lang);
    }
  }
});

test('a cleaning that is over stays low: the way to it beside "still to pay", and the two small links on one line', () => {
  // Ofek, 30.12.2026: room for more providers under it. This is how it stands most:
  // over by the clock, and nobody pressed "finished".
  const over = { status: 'confirmed', finishedAt: undefined, startTime: '08:00', payAskedWith: undefined };
  const older = job({ ...over, id: 'b2', startTime: '07:00' });
  for (const lang of SETTLE_LANGS) {
    const w = settleWords(lang);
    const rig = banner(job(over), lang, [older]);
    /** The words of the innermost row these stand in. */
    const together = (wraps, ...words) => rig.all().some((e) => e.type === 'View' && style(e).flexDirection === 'row-reverse' && style(e).flexWrap === wraps
      && words.every((x) => [...elements(e)].some((i) => i.type === 'T' && i.props.children === x)));
    assert.ok(together('wrap', w.leftBoth, t.nextJobOpen), `${lang}: the link is on the short line`);
    // …and these two do in the longer languages as well (1.1.2027).
    assert.ok(together(undefined, w.noShow, w.more(1)), `${lang}: the two small links share a line`);
  }
  // A request that stands has no short line: the link is beside the names.
  const asked = banner(job());
  assert.equal(asked.all().filter((e) => e.type === 'T' && e.props.children === t.nextJobOpen).length, 1);
});

// 1.1.2027: in large text the link stood beside the names as ever, and half of a long one was cut. The website's 170px grow with its zoom.
test('the line of who, what and where keeps its share of the row at every text size, and then the link goes under it', () => {
  const ahead = job({ status: 'confirmed', finishedAt: undefined, payAskedWith: undefined, bookingDate: '2027-02-02' });
  for (const scale of [1, 1.15, 1.3]) {
    const line = banner(ahead, 'he', [], scale).all().find((e) => e.type === 'T' && e.props.numberOfLines === 2);
    assert.ok(Math.abs(style(line).flexBasis / (14 * scale) - 170 / 14) < 0.01, `${scale}: ${style(line).flexBasis}`);
  }
});

test('Bit did not open: said where it was pressed, and logged without an address', async () => {
  for (const props of [{}, { banner: { look: new Proxy({}, { get: () => ({}) }), text: '#000' } }]) {
    const log = { opened: [], errors: [], fails: true };
    const rig = mount((hooks) => piece(hooks, log, 'he').PayAsked, { asked: { way: 'bit', amount: 270 }, onPaid: () => {}, onOther: () => {}, ...props });
    rig.press(he.openApp('bit'));
    await rig.answered();
    assert.ok(rig.says(he.openFailed));
    assert.deepEqual(log.errors, [['payAsked:open', 'did not open: bit']]);
    log.fails = false;
    rig.press(he.openApp('bit'));
    assert.ok(!rig.says(he.openFailed));
  }
});

test('home hands the sheet where the banner led; from the bookings and the chat it opens on the request', () => {
  const read = (f) => fs.readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
  const home = read('app/home.tsx');
  assert.ok(home.includes('onPay={(b, at) => { setPayAt(at); setPayFor(b); }}'));
  assert.match(home, /<PaySheet\n[^>]*b=\{liveJob\(payFor, clientDocs\)\}\n\s*at=\{payAt\}/);
  for (const f of ['app/profile.tsx', 'lib/BitCard.tsx']) {
    const sheet = /<PaySheet\n[\s\S]*?\/>/.exec(read(f))[0];
    assert.doesNotMatch(sheet, /\bat=/, f);
  }
});
