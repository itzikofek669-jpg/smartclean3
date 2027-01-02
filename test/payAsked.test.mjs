// A request she sent from her own Bit or PayBox, on the client's side (Ofek,
// 24.12.2026): the piece that draws it (lib/PayAsked); and the banner, which leads to
// it (lib/ClientJobBanner), with "did it not take place?" that was on it until 1.1.2027
// (lib/NoShowAsk). When a request stands and which job is on the banner is
// test/settle.test.mjs; the payment sheet with it is test/settleWindows.test.mjs; hers
// is test/askPay.test.mjs; the booking's own card is test/bookingCard.test.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { SETTLE_FROM } from '../.tsbuild/jobBanner.mjs';
import * as jobBanner from '../.tsbuild/jobBanner.mjs';
import * as bookingSlot from '../.tsbuild/bookingSlot.mjs';
import * as payWays from '../.tsbuild/payWays.mjs';
import { settleWords, SETTLE_LANGS } from '../.tsbuild/settleWords.mjs';
import { elements, loadLib, mount, parts, wordsOf } from './drawn.mjs';

const he = settleWords('he');
const NOW = new Date(`${SETTLE_FROM}T18:00:00Z`);
const job = (over = {}) => ({
  id: 'b1', clientUid: 'c1', cleanerId: 'p1', cleanerName: 'דנה', status: 'done', bookingDate: SETTLE_FROM,
  startTime: '10:00', hours: 3, total: 270, payment: 'bit', payAskedBy: 'p1', payAskedWith: 'bit', payAskedAt: NOW.toISOString(), payAskedAmount: 270, ...over,
});
const colors = new Proxy({}, { get: (_o, k) => String(k) });
const t = { types: {}, nextJobOpen: 'לפרטי ההזמנה' };
const language = (lang) => ({ __esModule: true, T: 'T', useAppColors: () => colors, useLanguage: () => ({ t, lang, isRTL: lang === 'he' || lang === 'ar' }) });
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

/** The banner's own styles too (lib/NoShowAsk draws with them). `over`: the text and the phone it is drawn on. */
const bannerLib = (lang, over = {}) => loadLib('lib/ClientJobBanner.tsx', {
  // The card is drawn in place: of what it keeps, a press is asked about below, on real hooks.
  react: { __esModule: true, default: {}, useState: (x) => [typeof x === 'function' ? x() : x, () => {}], useMemo: (fn) => fn(), ...over.hooks },
  'react-native': parts({ StyleSheet: { create: (x) => x }, useWindowDimensions: () => ({ width: 390, fontScale: 1, ...over.phone }) }), './bookingSlot': bookingSlot, './jobBanner': jobBanner,
  // How long it stays is asked about in test/bannerTurn.test.mjs; here each is drawn as he comes in.
  '@react-native-async-storage/async-storage': { __esModule: true, default: {} }, './useAppShown': { useAppShown: () => true }, './bannerTurn': { useBannerTurn: ({ bookings, now }) => jobBanner.bannerJob(bookings, now) },
  './cityNames': { cityNamesFor: () => ({}) }, './jobUtils': { formatJobDate: String, stripEmoji: String }, './LanguageContext': { ...language(lang), useLanguage: () => ({ ...language(lang).useLanguage(), textScale: over.textScale ?? 1 }) },
  './payWays': payWays, './settleWords': { settleWords },
});
function banner(b, lang = 'he', { others = [], now = NOW, ...over } = {}) {
  const log = { pays: [], rates: [], opens: [] };
  const rig = mount(() => bannerLib(lang, over).JobBanner, {
    bookings: [b, ...others], now, lang, onPay: (...x) => log.pays.push(x), onRate: (x) => log.rates.push(x.id), onOpen: (x, section) => log.opens.push(section),
  });
  return Object.assign(rig, { log });
}
/** The row of the two buttons, and its buttons. */
const steps = (rig, a, b) => {
  const kids = (e) => [e.props.children].flat(9).filter((x) => x && typeof x === 'object');
  const row = rig.all().find((e) => e.type === 'View' && kids(e).length === 2 && [a, b].every((x, i) => [...elements(kids(e)[i])].some((t_) => t_.type === 'T' && t_.props.children === x)));
  assert.ok(row, `${a} | ${b} among: ${rig.texts().join(' | ')}`);
  return { row: style(row), each: kids(row) };
};

test('the banner, a request stands: no row of its own, and "pay" leads to it', () => {
  // Ofek, 1.1.2027: the card is half its size. The payment sheet opens on her request.
  const rig = banner(job());
  for (const x of [he.askedLine('bit', 270), he.openApp('bit'), he.iPaid, he.askedOther, he.title, he.noShow]) assert.ok(!rig.says(x), `not "${x}"`);
  assert.deepEqual(rig.texts(), banner(job({ payAskedWith: undefined })).texts(), 'as without one');
  rig.press(he.pay(270)).press(he.rate);
  assert.deepEqual([rig.log.pays.map(([x, ...more]) => [x.id, more.length]), rig.log.rates, rig.log.opens], [[['b1', 0]], ['b1'], []]);
});

test('three rows in every state and language: when and the state, who and the way in, the two buttons', () => {
  const at = new Date(NOW.getTime());
  const states = { booked: { status: 'confirmed', startTime: '21:00' }, onway: { status: 'onway', startTime: '21:00' }, active: { status: 'active', startTime: '18:00' }, over: { status: 'active', startTime: '10:00' }, finished: {} };
  const cards = new Set();
  for (const lang of SETTLE_LANGS) for (const [stage, over] of Object.entries(states)) {
    const w = settleWords(lang);
    const rig = banner(job({ serviceType: 'חלונות', addrCity: 'נתניה', finishedAt: undefined, ...over }), lang, { now: at });
    const side = lang === 'he' || lang === 'ar' ? '\u200F' : '\u200E';
    const says = rig.texts();
    assert.equal(says.length, 8, `${lang} ${stage}: ${says.join(' | ')}`);
    assert.deepEqual([says[0].startsWith(`${side}${w.today} · `), says[1]], [true, w[stage]], `${lang} ${stage}`);
    // The name bare, with no mark of the line's side before it: in its own direction a long one
    // ends in "…", and does not lose its first letters (1.1.2027). Nothing else is cut.
    assert.deepEqual(says.slice(2, 6), ['דנה', '·', `${side}${['חלונות', 'נתניה'].map((x) => `\u2068${x}\u2069`).join(' · ')}`, t.nextJobOpen]);
    assert.deepEqual(says.slice(6), [w.pay(270), w.rate]);
    assert.deepEqual(rig.all().filter((e) => e.type === 'T' && e.props.numberOfLines).map((e) => [wordsOf(e), e.props.numberOfLines]), [['דנה', 1]]);
    // Each in its own width on a row that wraps: what does not fit goes under, whole.
    const row = rig.all().find((e) => e.type === 'View' && style(e).flexWrap === 'wrap' && [...elements(e)].some((x) => x.type === 'T' && wordsOf(x) === 'דנה'));
    assert.deepEqual([...elements(row)].filter((e) => style(e).flexBasis !== undefined || style(e).width !== undefined), []);
    const card = rig.all().find((e) => e.type === 'Pressable');
    cards.add(`${style(card).backgroundColor} ${style(card).borderColor}`);
  }
  assert.deepEqual([...cards], ['#E6F1FB #185FA5'], 'one colour, in every state');
});

test('the two buttons share a row in equal halves, 36 high and 44 to the finger; one under the other only where half does not hold a word', () => {
  for (const lang of SETTLE_LANGS) {
    const w = settleWords(lang);
    const { row, each } = steps(banner(job(), lang), w.pay(270), w.rate);
    assert.deepEqual(each.map((e) => [style(e).flexGrow, style(e).flexBasis, style(e).minHeight, e.props.hitSlop]), Array(2).fill([1, 0, 36, { top: 4, bottom: 4 }]), lang);
    assert.ok(row.paddingVertical >= 4, 'Android gives a button nothing outside its parent');
  }
  const basis = (over) => style(steps(banner(job(), 'he', over), he.pay(270), he.rate).each[0]).flexBasis;
  assert.deepEqual([[320, 1, 1], [320, 1, 1.3], [390, 1.3, 1.15], [320, 1.3, 1.3], [390, 1.3, 1.3]].map(([width, fontScale, textScale]) => basis({ phone: { width, fontScale }, textScale })), [0, 0, 0, '100%', '100%']);
});

test('before their time both are grey, and a press says when', () => {
  const states = [];
  const hooks = { useState: () => [states.at(-1) ?? null, (x) => states.push(x)] };
  const rig = banner(job({ status: 'confirmed', startTime: '21:00', finishedAt: undefined }), 'he', { hooks });
  const { each } = steps(rig, he.pay(270), he.rate);
  assert.deepEqual(each.map((e) => style(e).backgroundColor), ['#E2E8F0', '#E2E8F0']);
  assert.ok(!rig.says(he.payLater) && !rig.says(he.rateLater));
  assert.ok(rig.press(he.pay(270)).says(he.payLater));
  assert.ok(rig.press(he.rate).says(he.rateLater));
  assert.deepEqual([rig.log.pays, rig.log.rates, rig.log.opens], [[], [], []]);
});

test('a press between the buttons stays there; the rest of the card opens the booking', () => {
  const rig = banner(job());
  const stops = rig.all().filter((e) => e.props.onStartShouldSetResponder?.() === true);
  const inside = stops.flatMap((e) => [...elements(e)]).filter((e) => e.type === 'T').map((e) => e.props.children);
  assert.deepEqual(inside, [he.pay(270), he.rate]);
  rig.press(t.nextJobOpen);
  rig.all().find((e) => e.type === 'Pressable').props.onPress();
  assert.deepEqual(rig.log.opens, ['history', 'history']);
});

test('what is left to pay, and what is done', () => {
  const rest = { clientPaidAt: 'x', clientPaidWith: 'bit', clientPaidAmount: 100 };
  for (const [b, label] of [[job({ total: 360, hours: 4 }), he.pay(360)], [job(rest), he.payRest(170)]]) {
    const rig = banner(b).press(label);
    assert.deepEqual(rig.log.pays.map(([x]) => x.id), ['b1']);
  }
  const paid = banner(job({ clientPaidAt: 'x', clientPaidWith: 'bit', clientPaidAmount: 270 }));
  assert.deepEqual(steps(paid, `\u200F✓ ${he.paid}`, he.rate).each.map((e) => style(e).backgroundColor), ['#D1FAE5', '#185FA5']);
  const rated = banner(job({ cleanerRating: 5 }));
  assert.ok(steps(rated, he.pay(270), `\u200F✓ ${he.rated(5)}`));
});

test('one card or none, and not a word about the others', () => {
  const tomorrow = new Date(NOW.getTime() + 864e5).toISOString().slice(0, 10);
  const others = [job({ id: 'b2', startTime: '07:00' }), job({ id: 'b3', status: 'confirmed', bookingDate: tomorrow, cleanerName: 'רותי' })];
  const cardsOf = (rig) => rig.all().filter((e) => e.type === 'Pressable').length;
  assert.equal(cardsOf(banner(job(), 'he', { others })), 1);
  // Midnight: today's are gone, and the coming one is on it.
  const next = banner(job(), 'he', { others, now: new Date(`${tomorrow}T00:00:00+02:00`) });
  assert.deepEqual([cardsOf(next), next.texts().some((x) => x.includes('רותי')), next.says(he.booked)], [1, true, true]);
  assert.equal(banner(job(), 'he', { now: new Date(`${tomorrow}T00:00:00+02:00`) }).all().length, 0);
});

test('"did it not take place?": asked first, saved on the booking, and a save that did not go through is said', async () => {
  const log = { writes: [], errors: [], fails: true };
  const rig = mount((hooks) => loadLib('lib/NoShowAsk.tsx', {
    react: { __esModule: true, default: {}, ...hooks }, 'react-native': parts(), './ClientJobBanner': bannerLib('he'), './firebase': { db: {} }, './LanguageContext': language('he'),
    './logError': { logError: (where) => log.errors.push(where) }, './settleWords': { settleWords },
    'firebase/firestore': { doc: (_db, ...p) => p.join('/'), runTransaction: async (_db, fn) => { if (log.fails) throw new Error('offline'); await fn({ update: (...w) => log.writes.push(w) }); } },
  }).NoShowAsk, { b: job(), lang: 'he' });
  assert.deepEqual(rig.texts(), [he.noShow]);
  rig.press(he.noShow);
  assert.ok(rig.says(he.noShowAsk));
  rig.press(he.back);
  assert.deepEqual([rig.texts(), log.writes], [[he.noShow], []]);
  rig.press(he.noShow).press(he.noShowYes);
  await rig.answered();
  assert.ok(rig.says(he.markFailed) && rig.button(he.noShowYes));
  assert.deepEqual(log.errors, ['noShowAsk:mark']);
  log.fails = false;
  rig.press(he.noShowYes);
  await rig.answered();
  assert.deepEqual(log.writes.map(([ref, x]) => [ref, Object.keys(x), Number.isFinite(Date.parse(x.clientNoShowAt))]), [['bookings/b1', ['clientNoShowAt'], true]]);
  assert.deepEqual(rig.texts(), [he.noShow]);
});

test('Bit did not open: said where it was pressed, and logged without an address', async () => {
  const log = { opened: [], errors: [], fails: true };
  const rig = mount((hooks) => piece(hooks, log, 'he').PayAsked, { asked: { way: 'bit', amount: 270 }, onPaid: () => {}, onOther: () => {} });
  rig.press(he.openApp('bit'));
  await rig.answered();
  assert.ok(rig.says(he.openFailed));
  assert.deepEqual(log.errors, [['payAsked:open', 'did not open: bit']]);
  log.fails = false;
  rig.press(he.openApp('bit'));
  assert.ok(!rig.says(he.openFailed));
});

test('the payment sheet opens on her request from everywhere: the banner, the bookings and the chat', () => {
  const read = (f) => fs.readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
  const home = read('app/home.tsx');
  assert.ok(home.includes('onPay={setPayFor}'));
  assert.match(home, /<PaySheet\n[^>]*b=\{liveJob\(payFor, clientDocs\)\}/);
  for (const f of ['app/home.tsx', 'app/profile.tsx', 'lib/BitCard.tsx']) assert.doesNotMatch(/<PaySheet\n[\s\S]*?\/>/.exec(read(f))[0], /\bat=/, f);
});
