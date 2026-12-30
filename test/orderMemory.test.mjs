/**
 * What an order remembers of the one before it (lib/orderMemory), what is usual to
 * pay (lib/usualPrice), whether a request sent at night rings in the morning
 * (lib/urgentRequest urgentRingsInMorning), and the words they are said in
 * (30.12.2026). The same file in both products: the modules are the same too.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  FIRST_ORDER_PRICE, ORDER_PRICES, addressesForOrder, changesHome, formPrice, houseAt, orderAddressOf, orderPriceOf, orderToKeep, priceChips,
} from '../.tsbuild/orderMemory.mjs';
import { usualPrice, usualPriceFor, usualPriceLine } from '../.tsbuild/usualPrice.mjs';
import { urgentPushQuiet, urgentRingsInMorning } from '../.tsbuild/urgentRequest.mjs';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dictionary } from '../scripts/shared-texts.mjs';

// The website keeps lib/ under src/, the app does not.
const web = fileURLToPath(new URL('../src/lib', import.meta.url));
const words = await dictionary(existsSync(web) ? web : fileURLToPath(new URL('../lib', import.meta.url)));
const LANGS = ['he', 'en', 'ru', 'ar', 'fr', 'hi', 'uk'];

// ── The address ──────────────────────────────────────────────────────────────

test('the remembered address: only a line that can be one', () => {
  assert.equal(orderAddressOf({ orderAddress: ' הרצל 5, חיפה ' }), 'הרצל 5, חיפה');
  for (const bad of [null, undefined, {}, { orderAddress: 5 }, { orderAddress: null }, { orderAddress: { a: 1 } }, { orderAddress: ['א'] }, { orderAddress: '   ' }]) assert.equal(orderAddressOf(bad), '');
  assert.equal(orderAddressOf({ orderAddress: 'א'.repeat(300) }).length, 300);
  assert.equal(orderAddressOf({ orderAddress: 'א'.repeat(301) }), '');
});

test('an order form opens on the last address ordered to, while it is still saved', () => {
  // The website: lines, the primary first already.
  const lines = ['הרצל 5, חיפה', 'ביאליק 2, חולון', 'רקפת 27, חריש'];
  assert.deepEqual(addressesForOrder(lines, 'רקפת 27, חריש'), ['רקפת 27, חריש', 'הרצל 5, חיפה', 'ביאליק 2, חולון']);
  assert.deepEqual(addressesForOrder(lines, ''), lines);
  assert.deepEqual(addressesForOrder(lines, 'סוקולוב 9, רמת גן'), lines, 'one that was deleted is not brought back');
  // The app: rows, in the order they were saved.
  const row = (address, lastUsed, isPrimary = false) => ({ address, lastUsed, isPrimary });
  const rows = [row('א', '2026-01-01'), row('ב', '2026-05-01', true), row('ג', '2026-12-01')];
  const order = (remembered, list = rows) => addressesForOrder(list, remembered).map((a) => a.address);
  assert.deepEqual(order('א'), ['א', 'ב', 'ג']);
  assert.deepEqual(order(''), ['ב', 'ג', 'א'], 'the primary, then by last use');
  assert.deepEqual(order('ד'), ['ב', 'ג', 'א']);
  assert.deepEqual(rows.map((a) => a.address), ['א', 'ב', 'ג'], 'the list itself is not turned');
  // Whatever an account wrote there.
  assert.deepEqual(order('', [{ address: 7 }, { address: 'א', lastUsed: 5 }]).length, 2);
  assert.deepEqual(addressesForOrder([], 'א'), []);
});

test('a new home, or another primary one, takes the remembered address off; nothing else does', () => {
  for (const k of ['address', 'street', 'city', 'floor', 'apt', 'apartment', 'isPrivate', 'isPrivateHouse']) assert.ok(changesHome({ [k]: '' }, 'client'), k);
  assert.ok(changesHome({ name: 'x', city: 'חיפה' }, undefined));
  for (const data of [{}, { name: 'x' }, { phone: '050', bio: 'x' }, { addresses: ['a'], savedAddresses: [] }, { homeRooms: '4' }]) assert.equal(changesHome(data, 'client'), false);
  assert.equal(changesHome({ city: 'חיפה' }, 'cleaner'), false, 'a provider orders nothing');
});

test('private house or flat: what the address says, before what the profile says', () => {
  assert.equal(houseAt({ isPrivate: true }, false), true);
  assert.equal(houseAt({ isPrivate: false, floor: '2', apt: '' }, true), false, 'his mother\'s flat, and his own is a house');
  assert.equal(houseAt({ apt: '3' }), false);
  assert.equal(houseAt({ isPrivate: false, floor: '', apt: '' }, true), true);
  assert.equal(houseAt(null, false), false);
  for (const none of [null, undefined, {}]) assert.equal(houseAt(none, 'x'), undefined);
});

// ── The price ────────────────────────────────────────────────────────────────

test('the price he offered last is chosen again, and only one of the amounts', () => {
  for (const n of ORDER_PRICES) assert.equal(orderPriceOf({ orderPrice: n }), n);
  for (const bad of [null, undefined, {}, { orderPrice: 85 }, { orderPrice: '80' }, { orderPrice: NaN }, { orderPrice: 0 }, { orderPrice: -80 }]) assert.equal(orderPriceOf(bad), null);
  assert.equal(FIRST_ORDER_PRICE, 80);
  assert.equal(formPrice(undefined, null), 80, 'a first order');
  assert.equal(formPrice(undefined, 120), 120);
  assert.equal(formPrice(70, 120), 70, 'what he pressed now');
  assert.equal(formPrice(0, 120), 0, 'an edited job with no price');
});

test('the amounts to choose from: 60 to 150, and an older order\'s own beside them', () => {
  assert.deepEqual(priceChips(80), [60, 70, 80, 90, 100, 120, 150]);
  assert.deepEqual(priceChips(0), [60, 70, 80, 90, 100, 120, 150]);
  assert.deepEqual(priceChips(85).at(-1), 85);
  priceChips(80).push(1);
  assert.equal(ORDER_PRICES.length, 7, 'the list is nobody\'s to change');
});

test('what is kept of an order that was sent: only what is new, and only what can be read back', () => {
  assert.deepEqual(orderToKeep({ address: 'הרצל 5, חיפה', price: 90 }, {}), { orderAddress: 'הרצל 5, חיפה', orderPrice: 90 });
  assert.deepEqual(orderToKeep({ address: 'הרצל 5, חיפה' }, null), { orderAddress: 'הרצל 5, חיפה' }, 'a booking of one provider asks for no price');
  assert.deepEqual(orderToKeep({ address: 'הרצל 5, חיפה', price: 90 }, { orderAddress: 'הרצל 5, חיפה', orderPrice: 90 }), {});
  assert.deepEqual(orderToKeep({ address: 'הרצל 5, חיפה', price: 100 }, { orderAddress: 'הרצל 5, חיפה', orderPrice: 90 }), { orderPrice: 100 });
  assert.deepEqual(orderToKeep({ address: '', price: 85 }, { orderPrice: 90 }), {}, 'not a price of the list, and no address');
  assert.deepEqual(orderToKeep({ address: 'א'.repeat(301) }, {}), {});
  assert.deepEqual(orderToKeep({}, undefined), {});
});

// ── What is usual to pay ─────────────────────────────────────────────────────

test('the usual price: nothing under three, the ends of three or four, the middle half from five', () => {
  assert.equal(usualPrice([]), null);
  assert.equal(usualPrice([60, 80]), null);
  assert.equal(usualPrice([60, 80, null, undefined, 0, -5, NaN, Infinity, '70']), null, 'what is not a price is not counted');
  assert.deepEqual(usualPrice([80, 60, 75]), { lo: 60, hi: 80 });
  assert.deepEqual(usualPrice([100, 60, 75, 70]), { lo: 60, hi: 100 });
  assert.deepEqual(usualPrice([70, 70, 70]), { lo: 70, hi: 70 });
  // Five and more: one at 300 does not move it.
  assert.deepEqual(usualPrice([50, 60, 70, 80, 300]), { lo: 60, hi: 80 });
  assert.deepEqual(usualPrice([50, 61, 68, 74, 83, 90, 95, 200]), { lo: 65, hi: 90 });
  // Rounded to 5, and never to a price nobody asks.
  assert.deepEqual(usualPrice([37, 37, 37, 37, 37]), { lo: 37, hi: 37 });
  assert.deepEqual(usualPrice([62, 62, 62, 63, 63]), { lo: 62, hi: 63 });
  const given = [90, 60, 75];
  usualPrice(given);
  assert.deepEqual(given, [90, 60, 75], 'the list itself is not sorted');
});

const HOME = 'ניקיון בית רגיל';
const WINDOWS = 'ניקיון חלונות';
/** `far`: km from the address, null when her place is not known. */
const asks = (price, far = 5, over = {}) => ({ id: `u${price}-${far}`, price, types: [HOME], far, ...over });
const km = (p) => p.far;

test('the usual price near the address, and the whole list when too few are near', () => {
  const list = [asks(60), asks(70), asks(80), asks(150, 200), asks(160, 200)];
  assert.deepEqual(usualPriceFor(list, [HOME], km), { lo: 60, hi: 80, near: true });
  assert.deepEqual(usualPriceFor(list.slice(1), [HOME], km), { lo: 70, hi: 160, near: false }, 'two near: the whole list, said as such');
  assert.deepEqual(usualPriceFor(list.slice(0, 3), [HOME], null), { lo: 60, hi: 80, near: false }, 'an address with no place');
  assert.equal(usualPriceFor(list.slice(3), [HOME], km), null);
  // Her own range, and 30 km for one who set none.
  assert.deepEqual(usualPriceFor([asks(60, 45, { maxDistance: 50 }), asks(70, 30), asks(80, 29)], [HOME], km).near, true);
  assert.deepEqual(usualPriceFor([asks(60, 45, { maxDistance: 40 }), asks(70, 31), asks(80, 29)], [HOME], km).near, false);
  assert.deepEqual(usualPriceFor([asks(60, null), asks(70, null), asks(80, 1)], [HOME], km).near, false, 'a place that is not known is not near');
});

test('the usual price is of those who do every service chosen, each at her price for it', () => {
  const both = (home, windows, far) => asks(home, far, { types: [HOME, WINDOWS], servicePricing: { [HOME]: home, [WINDOWS]: windows } });
  const list = [both(60, 110, 1), both(70, 120, 2), both(80, 130, 3), asks(40, 1), asks(41, 1)];
  assert.deepEqual(usualPriceFor(list, [WINDOWS], km), { lo: 110, hi: 130, near: true }, 'her price for windows, and not the two who do not do them');
  assert.deepEqual(usualPriceFor(list, [HOME, WINDOWS], km), { lo: 110, hi: 130, near: true }, 'the dearer of the two, as the booking costs');
  assert.deepEqual(usualPriceFor(list.slice(2), [HOME], km), { lo: 40, hi: 80, near: true });
  // The website's name for the same list, and a profile with none.
  assert.deepEqual(usualPriceFor([60, 70, 80].map((n) => ({ id: `s${n}`, price: n, services: [HOME], far: 1 })), [HOME], km), { lo: 60, hi: 80, near: true });
  assert.equal(usualPriceFor([60, 70, 80].map((n) => ({ id: `s${n}`, price: n, services: [WINDOWS], far: 1 })), [HOME], km), null);
  assert.deepEqual(usualPriceFor([60, 70, 80].map((n) => ({ id: `s${n}`, price: n, far: 1 })), [HOME], km), { lo: 60, hi: 80, near: true });
});

test('a demonstration provider says nothing of what people ask', () => {
  const shown = [asks(60), asks(70)];
  assert.equal(usualPriceFor([...shown, asks(80, 1, { isBot: true })], [HOME], km), null);
  assert.equal(usualPriceFor([...shown, asks(80, 1, { id: 'bot-3' }), asks(80, 1, { id: '7' })], [HOME], km), null);
  assert.ok(usualPriceFor([...shown, asks(80)], [HOME], km));
});

test('the line of the usual price: right in every language, its amounts held left to right', () => {
  const he = (said) => usualPriceLine(words.he, said);
  assert.equal(he({ lo: 60, hi: 80, near: true }), 'באזור שלך מבקשים בדרך כלל \u2066₪60–₪80\u2069 לשעה');
  assert.equal(he({ lo: 70, hi: 70, near: true }), 'באזור שלך מבקשים בדרך כלל \u2066₪70\u2069 לשעה');
  assert.equal(he({ lo: 60, hi: 80, near: false }), 'נותני השירות כאן מבקשים \u2066₪60–₪80\u2069 לשעה');
  assert.equal(he({ lo: 70, hi: 70, near: false }), 'נותני השירות כאן מבקשים \u2066₪70\u2069 לשעה');
  for (const l of LANGS) for (const near of [true, false]) {
    assert.match(usualPriceLine(words[l], { lo: 60, hi: 80, near }), /\u2066₪60–₪80\u2069/, l);
    assert.match(usualPriceLine(words[l], { lo: 70, hi: 70, near }), /\u2066₪70\u2069/, l);
    assert.doesNotMatch(usualPriceLine(words[l], { lo: 60, hi: 80, near }) + usualPriceLine(words[l], { lo: 70, hi: 70, near }), /[{}]/, l);
  }
  // With no words at all it is said in Hebrew, and the Hebrew is the dictionary's.
  for (const said of [{ lo: 60, hi: 80, near: true }, { lo: 7, hi: 7, near: true }, { lo: 60, hi: 80, near: false }, { lo: 7, hi: 7, near: false }]) assert.equal(usualPriceLine({}, said), he(said));
});

// ── A request sent at night ──────────────────────────────────────────────────

test('a request sent at night rings in the morning only for a start at 09:00 or later', () => {
  const at = (day, h, m = 0) => new Date(2026, 11, day, h, m);
  const rings = (day, startTime, now) => urgentRingsInMorning({ dateStr: `2026-12-${day}`, startTime }, now);
  // Sent in the evening, for the morning after.
  assert.equal(rings(31, '09:00', at(30, 22)), true);
  assert.equal(rings(31, '20:00', at(30, 20)), true);
  assert.equal(rings(31, '08:00', at(30, 22)), false);
  assert.equal(rings(31, '08:30', at(30, 22)), false);
  assert.equal(rings(30, '22:00', at(30, 20, 30)), false, 'later the same evening');
  // After midnight the morning that comes is of the same day.
  assert.equal(rings(30, '09:00', at(30, 0, 10)), true);
  assert.equal(rings(30, '08:00', at(30, 7, 59)), false);
  assert.equal(rings(31, '08:00', at(30, 3)), true, 'the day after: 08:00 comes long before');
  // By day it rings as it is sent.
  for (const now of [at(30, 8), at(30, 12), at(30, 19, 59)]) { assert.equal(urgentPushQuiet(now), false); assert.equal(rings(31, '10:00', now), false); }
  // The turn of a year, and what cannot be read.
  assert.equal(urgentRingsInMorning({ dateStr: '2027-01-01', startTime: '09:00' }, at(31, 23)), true);
  for (const bad of [{}, { dateStr: '2026-12-31' }, { dateStr: 'מחר', startTime: '10:00' }, { dateStr: '2026-12-31', startTime: 'x' }, { startTime: '10:00' }]) assert.equal(urgentRingsInMorning(bad, at(30, 22)), false);
});

// ── The words ────────────────────────────────────────────────────────────────

test('every new word is there in the seven languages, with the slots it is filled by', () => {
  const slots = {
    guestAskTitle: '', guestAskHave: '', emailConfirmedTitle: '', emailConfirmedSub: '', newTag: '', noReviewsYet: '', emptyListTitle: '', emptyListSub: '', freeLine: '',
    whenUrgentRowQuiet: '{to}', whenUrgentRowQuietEarly: '{from}{to}', urgentAlertQuietHours: '', urgentAlertQuietEarly: '',
    usualPriceNear: '{hi}{lo}', usualPriceNearOne: '{p}', usualPriceAll: '{hi}{lo}', usualPriceAllOne: '{p}',
  };
  for (const l of LANGS) for (const [key, has] of Object.entries(slots)) {
    const said = words[l][key];
    assert.ok(typeof said === 'string' && said.trim(), `${l}.${key}`);
    assert.equal((said.match(/\{\w+\}/g) ?? []).sort().join(''), has, `${l}.${key}`);
    if (l !== 'he') assert.doesNotMatch(said, /[\u0590-\u05FF]/, `${l}.${key} is in Hebrew`);
  }
  // What rings in the morning says when; what does not promises nothing.
  for (const l of LANGS) assert.notEqual(words[l].urgentAlertQuietHours, words[l].urgentAlertQuietEarly, l);
  assert.equal(words.he.confirmedTitle, 'הוזמן בהצלחה!', 'the booking\'s own title is not the email\'s');
});
