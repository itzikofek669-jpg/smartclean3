/**
 * What an order remembers of the one before it (lib/orderMemory), what is usual to
 * pay (lib/usualPrice), whether a request sent at night rings in the morning
 * (lib/urgentRequest urgentRingsInMorning), and the words they are said in
 * (30.12.2026). The same file in both products: the modules are the same too.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  FIRST_ORDER_PRICE, FIRST_ORDER_SERVICE, ORDER_PRICES, addressesForOrder, addressesToKeep, changedInEdit, changesHome, formPrice, formServices, homeForOrder, houseAt,
  orderAddressOf, orderHouseAt, orderPriceOf, orderServicesOf, orderToKeep, priceChips, repeatAddress, repeatServices, repeatStart, sameHourNext, homeIsHouse, homeLineOf, houseSaidIn,
} from '../.tsbuild/orderMemory.mjs';
import { ROOMS_SERVICE } from '../.tsbuild/rooms.mjs';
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

test('more addresses than places: the last of the list goes, never the primary, the one ordered to last or the one being saved', () => {
  const rows = (primary) => ['א', 'ב', 'ג', 'ד', 'ה', 'ו'].map((address) => ({ address, isPrimary: address === primary }));
  const left = (primary, keep = [], places = 5) => addressesToKeep(rows(primary), keep, places).map((a) => a.address).join('');
  assert.equal(left('א'), 'אבגדה');
  assert.equal(left('ו'), 'אבגדו');
  assert.equal(left('א', ['ו']), 'אבגדו');
  assert.equal(left('ו', ['ה', 'ד']), 'אבדהו');
  assert.equal(left('ו', ['ה', 'ד'], 3), 'דהו');
  assert.equal(left('א', ['', 'מקום אחר']), 'אבגדה', 'nothing remembered, or of an address that is not here');
  // There is room: as it is, and a list of its own.
  const five = rows('ה').slice(0, 5);
  assert.deepEqual(addressesToKeep(five, [], 5), five);
  assert.notEqual(addressesToKeep(five, [], 5), five);
  assert.deepEqual(addressesToKeep([], ['א'], 5), []);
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

test('house or flat is remembered with the address it was said of, and with no other', () => {
  const p = { orderAddress: 'הרצל 5, חיפה', orderHouse: false };
  assert.equal(orderHouseAt('הרצל 5, חיפה', p), false);
  assert.equal(orderHouseAt(' הרצל 5, חיפה ', { ...p, orderHouse: true }), true);
  assert.equal(orderHouseAt('ביאליק 2, חולון', p), undefined);
  for (const bad of [null, undefined, {}, { orderHouse: true }, { orderAddress: 'הרצל 5, חיפה' }, { ...p, orderHouse: null }, { ...p, orderHouse: 'yes' }]) assert.equal(orderHouseAt('הרצל 5, חיפה', bad), undefined);
  assert.equal(orderHouseAt('', { orderHouse: true }), undefined, 'no address is no address\'s answer');
});

test('a new home is what the next order opens on; a town with no number is not an address', () => {
  assert.equal(homeForOrder({ address: ' סוקולוב 9, רמת גן, קומה 2 ' }), 'סוקולוב 9, רמת גן, קומה 2');
  for (const none of [{}, { address: 'רמת גן' }, { address: '' }, { address: 7 }, { address: `${'א'.repeat(300)}1` }, { city: 'חיפה', floor: '3' }]) assert.equal(homeForOrder(none), '');
});

// ── The kinds of cleaning ────────────────────────────────────────────────────

const REGULAR = 'ניקיון רגיל', GLASS = 'חלונות', CAR = 'שטיפת רכב', PASSOVER = 'ניקוי לפסח';
const KINDS = [REGULAR, PASSOVER, GLASS, CAR];

test('the kinds he sent last: one or several, and only kinds there are', () => {
  assert.deepEqual(orderServicesOf({ orderServices: [GLASS] }, KINDS), [GLASS]);
  assert.deepEqual(orderServicesOf({ orderServices: [CAR, REGULAR, CAR] }, KINDS), [REGULAR, CAR], 'each once, in the list\'s order');
  assert.deepEqual(orderServicesOf({ orderServices: ['שטיחים ישנים', 7, null, GLASS] }, KINDS), [GLASS], 'one that was taken off the list is left out');
  for (const bad of [null, undefined, {}, { orderServices: GLASS }, { orderServices: {} }, { orderServices: [] }]) assert.deepEqual(orderServicesOf(bad, KINDS), []);
});

test('an order opens on the kinds of the last one; the first, on a regular cleaning', () => {
  assert.equal(FIRST_ORDER_SERVICE, REGULAR);
  assert.equal(FIRST_ORDER_SERVICE, ROOMS_SERVICE, 'with it the number of rooms is asked');
  assert.deepEqual(formServices(undefined, []), [REGULAR]);
  assert.deepEqual(formServices(undefined, [GLASS, CAR]), [GLASS, CAR]);
  assert.deepEqual(formServices([PASSOVER], [GLASS]), [PASSOVER], 'what he pressed now');
  assert.deepEqual(formServices([], [GLASS]), [], 'he took the last one off: it does not come back by itself');
  // One provider.
  assert.deepEqual(formServices(undefined, [GLASS, CAR], [CAR, REGULAR]), [CAR], 'those of them she does');
  assert.deepEqual(formServices(undefined, [GLASS], [CAR, REGULAR]), [REGULAR]);
  assert.deepEqual(formServices(undefined, [GLASS], [CAR, PASSOVER]), [CAR], 'no regular cleaning: her first');
  assert.deepEqual(formServices(undefined, [], [CAR, REGULAR]), [REGULAR]);
  assert.deepEqual(formServices(undefined, [GLASS], []), [], 'she offers nothing');
  const kept = [GLASS];
  formServices(undefined, kept).push(CAR);
  assert.deepEqual(kept, [GLASS], 'what is remembered is not the form\'s to change');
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
  const keep = (sent, was) => orderToKeep(sent, was, KINDS);
  assert.deepEqual(keep({ address: 'הרצל 5, חיפה', price: 90 }, {}), { orderAddress: 'הרצל 5, חיפה', orderPrice: 90 });
  assert.deepEqual(keep({ address: 'הרצל 5, חיפה' }, null), { orderAddress: 'הרצל 5, חיפה' }, 'a booking of one provider asks for no price');
  assert.deepEqual(keep({ address: 'הרצל 5, חיפה', price: 90 }, { orderAddress: 'הרצל 5, חיפה', orderPrice: 90 }), {});
  assert.deepEqual(keep({ address: 'הרצל 5, חיפה', price: 100 }, { orderAddress: 'הרצל 5, חיפה', orderPrice: 90 }), { orderPrice: 100 });
  assert.deepEqual(keep({ address: '', price: 85 }, { orderPrice: 90 }), {}, 'not a price of the list, and no address');
  assert.deepEqual(keep({ address: 'א'.repeat(301) }, {}), {});
  assert.deepEqual(keep({}, undefined), {});
  // The kinds, in the list's order: the same ones pressed the other way round are the same.
  assert.deepEqual(keep({ services: [CAR, GLASS] }, {}), { orderServices: [GLASS, CAR] });
  assert.deepEqual(keep({ services: [CAR, GLASS] }, { orderServices: [GLASS, CAR] }), {});
  assert.deepEqual(keep({ services: [GLASS] }, { orderServices: [GLASS, CAR] }), { orderServices: [GLASS] });
  assert.deepEqual(keep({ services: [] }, { orderServices: [GLASS] }), {}, 'an order with none is not sent; nothing is forgotten');
  assert.deepEqual(keep({ services: ['משהו אחר'] }, {}), {});
});

test('house or flat is kept with the address, and never left over from another one', () => {
  const keep = (sent, was) => orderToKeep(sent, was, KINDS);
  const A = 'הרצל 5, חיפה', B = 'ביאליק 2, חולון';
  assert.deepEqual(keep({ address: A, house: false }, {}), { orderAddress: A, orderHouse: false });
  assert.deepEqual(keep({ address: A, house: false }, { orderAddress: A, orderHouse: false }), {});
  assert.deepEqual(keep({ address: A, house: true }, { orderAddress: A, orderHouse: false }), { orderHouse: true });
  assert.deepEqual(keep({ address: A }, { orderAddress: A, orderHouse: false }), {}, 'a form that does not ask takes nothing back');
  assert.deepEqual(keep({ address: B }, { orderAddress: A, orderHouse: false }), { orderAddress: B, orderHouse: null });
  assert.deepEqual(keep({ address: B, house: true }, { orderAddress: A, orderHouse: true }), { orderAddress: B });
  assert.deepEqual(keep({ house: true }, { orderAddress: A }), {}, 'of no address');
});

test('of an order that was corrected, only what the correction changed is kept', () => {
  const was = { address: 'הרצל 5, חיפה', house: false, price: 80, services: [REGULAR, GLASS] };
  assert.deepEqual(changedInEdit({ ...was, services: [GLASS, REGULAR] }, was), {}, 'another hour, say: nothing of what is remembered');
  assert.deepEqual(changedInEdit({ ...was, price: 100 }, was), { price: 100 });
  assert.deepEqual(changedInEdit({ ...was, services: [GLASS] }, was), { services: [GLASS] });
  assert.deepEqual(changedInEdit({ ...was, address: 'ביאליק 2, חולון' }, was), { address: 'ביאליק 2, חולון', house: false });
  assert.deepEqual(changedInEdit({ ...was, house: true }, was), { address: 'הרצל 5, חיפה', house: true });
});

// ── Ordering again ───────────────────────────────────────────────────────────

test('a repeat opens on the kinds of that booking, those that can still be ordered', () => {
  assert.deepEqual(repeatServices([GLASS, REGULAR], [CAR], KINDS), [GLASS, REGULAR]);
  assert.deepEqual(repeatServices([GLASS, REGULAR], [CAR], KINDS, [REGULAR, CAR]), [REGULAR], 'she stopped doing windows');
  assert.deepEqual(repeatServices([GLASS], [CAR], KINDS, [REGULAR, CAR]), [CAR], 'none of them any more: as he ordered last');
  assert.deepEqual(repeatServices([GLASS], [], KINDS, [REGULAR, CAR]), [REGULAR]);
  assert.deepEqual(repeatServices(['ניקוי כללי'], [GLASS], KINDS), [REGULAR], 'by the name it was kept under once');
  assert.deepEqual(repeatServices([], [GLASS], KINDS), [GLASS], 'the booking does not say');
});

test('a repeat opens on that booking\'s address, completed only by the same door', () => {
  const at = (street, city, floor = '', apt = '', isPrivate = false) => ({ street, city, floor, apt, isPrivate });
  // A booking of one provider asks for the floor and the flat too; the board does not.
  const booking = (a) => /\d/.test(a.street) && !!a.city && (a.isPrivate || (!!a.floor && !!a.apt));
  const board = (a) => /\d/.test(a.street) && !!a.city;
  const home = at('הרצל 5', 'חיפה', '2', '7'), mother = at('ביאליק 2', 'חולון', '1', '3');
  const own = at('סוקולוב 9', 'רמת גן', '4', '12');
  assert.equal(repeatAddress(own, [home, mother], booking), own, 'whole: that one and nothing else');
  assert.equal(repeatAddress(at('ביאליק 2', 'חולון'), [home, mother], booking), mother, 'from the board, with no floor: the same door, saved whole');
  const short = at('סוקולוב 9', 'רמת גן');
  assert.equal(repeatAddress(short, [home, mother], booking), short, 'never another door in place of one it names');
  assert.equal(repeatAddress(short, [home, mother], board), short);
  // Two flats of one building are two doors.
  const above = at('ביאליק 2', 'חולון', '4', '14');
  const building = at('ביאליק 2', 'חולון');
  assert.equal(repeatAddress(building, [mother, above], booking), building, 'it is for him to say which');
  assert.equal(repeatAddress(at('ביאליק 2', 'חולון', '4'), [mother, above], booking), above, 'the floor says which');
  assert.equal(repeatAddress(building, [mother, { ...mother }], booking), mother, 'the same flat twice is one');
  assert.equal(repeatAddress(at('ביאליק 2', 'בת ים'), [mother], booking).city, 'בת ים', 'the same street of another town is not it');
  // No street known.
  assert.equal(repeatAddress(at('', 'חולון'), [home, mother], booking), mother, 'of the same town first');
  assert.equal(repeatAddress(at('', ''), [home, mother], booking), home, 'he ordered there last');
  assert.equal(repeatAddress(at('חולון', ''), [home, mother], booking), mother, 'the town written as the street');
  const town = at('', 'אילת');
  assert.equal(repeatAddress(town, [home], booking), town, 'none saved there: the town stays, and the form asks');
  // Nothing whole is saved.
  const part = at('הרצל 5', 'חיפה');
  assert.equal(repeatAddress(at('', ''), [part], booking), part);
  assert.deepEqual(repeatAddress(at('', ''), [], booking), at('', ''));
});

test('a repeat opens on its own hour, while she works then and is free for all of it', () => {
  const day = { min: 8, max: 17 };
  const busy = [{ s: 12 * 60, e: 14 * 60 }];
  assert.equal(repeatStart('10:00', day, busy, 2), 10);
  assert.equal(repeatStart('10:30', day, busy, 2), null, 'its end runs into another cleaning');
  assert.equal(repeatStart('10:30', day, busy, 1), 10.5);
  assert.equal(repeatStart('14:00', day, busy, 2), 14, 'the moment the other one ends');
  assert.equal(repeatStart('07:00', day, [], 2), null);
  assert.equal(repeatStart('18:00', day, [], 2), null);
  assert.equal(repeatStart('10:00', { ...day, allBusy: true }, [], 2), null);
  for (const none of [undefined, null, '', 'בבוקר', 10]) assert.equal(repeatStart(none, day, [], 2), null);
  assert.equal(repeatStart('10:00', null, [], 2), null, 'she does not work that day');
});

test('the same job again: at its own hour, today while it is half an hour ahead, else tomorrow', () => {
  const at = (h, m = 0, d = 30) => new Date(2026, 11, d, h, m);
  assert.deepEqual(sameHourNext('15:00', at(10), 7, 20), { ymd: '2026-12-30', h: 15 });
  assert.deepEqual(sameHourNext('15:00', at(14, 30), 7, 20), { ymd: '2026-12-30', h: 15 });
  assert.deepEqual(sameHourNext('15:00', at(14, 31), 7, 20), { ymd: '2026-12-31', h: 15 });
  assert.deepEqual(sameHourNext('09:30', at(10, 0, 31), 7, 20), { ymd: '2027-01-01', h: 9.5 }, 'over the end of a year');
  assert.equal(sameHourNext('21:00', at(10), 7, 20), null, 'an hour the board does not have');
  assert.equal(sameHourNext('06:00', at(1), 7, 20), null);
  assert.equal(sameHourNext(undefined, at(10), 7, 20), null);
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
  assert.equal(he({ lo: 60, hi: 80, near: false }), 'נותני השירות כאן מבקשים בדרך כלל \u2066₪60–₪80\u2069 לשעה');
  assert.equal(he({ lo: 70, hi: 70, near: false }), 'נותני השירות כאן מבקשים בדרך כלל \u2066₪70\u2069 לשעה');
  // The middle half of the prices, and never what all of them ask: with 50 and 150 on the list too.
  for (const [l, usual] of Object.entries({ he: 'בדרך כלל', en: 'usually', ru: 'обычно', ar: 'عادةً', fr: 'en général', hi: 'आम', uk: 'зазвичай' })) {
    for (const said of [{ lo: 60, hi: 80, near: true }, { lo: 7, hi: 7, near: true }, { lo: 60, hi: 80, near: false }, { lo: 7, hi: 7, near: false }]) assert.ok(usualPriceLine(words[l], said).includes(usual), usualPriceLine(words[l], said));
  }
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
    whenUrgentRowQuiet: '{to}', whenUrgentRowQuietEarly: '{from}{to}', urgentAlertQuietHours: '', urgentAlertQuietEarly: '', jobNobodyTook: '',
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
  // Read before the request is sent and after it (30.12.2026): it is not "on the board already", and the alert is still to come.
  for (const [l, already] of Object.entries({ he: 'כבר', en: 'already', ru: 'уже', ar: 'بالفعل', fr: 'déjà', hi: 'चुक', uk: 'вже' })) {
    assert.ok(!words[l].urgentAlertQuietHours.includes(already), `${l}: ${words[l].urgentAlertQuietHours}`);
    assert.equal(words[l].urgentAlertQuietHours.match(/08(:|h)00/g).length, 2, `${l}: until when, and when it rings`);
  }
  // Nobody promises that all are rung, or at eight: whoever is free and suits it, in her own hours (30.12.2026).
  for (const [l, free, hours] of [['he', 'פנוי', 'בשעות העבודה שלו'], ['en', 'free', 'their working hours'], ['ru', 'свободные', 'рабочие часы'], ['ar', 'المتاحين', 'ساعات عملهم'], ['fr', 'disponibles', 'leurs heures de travail'], ['hi', 'खाली', 'काम के घंटों'], ['uk', 'вільні', 'робочий час']]) {
    assert.ok(words[l].urgentAlertQuietHours.includes(free) && words[l].urgentAlertQuietHours.includes(hours), words[l].urgentAlertQuietHours);
    // Busy is one of the reasons that no phone rang, and the other two stand by it.
    assert.ok(words[l].urgentAlertOffHours.includes({ he: 'תפוסים', en: 'busy', ru: 'заняты', ar: 'مشغولون', fr: 'pris', hi: 'व्यस्त', uk: 'зайняті' }[l]), words[l].urgentAlertOffHours);
    // So is a price below what they ask (31.12.2026): he was not told that a higher one would ring them.
    assert.ok(words[l].urgentAlertOffHours.includes({ he: 'מחיר גבוה יותר', en: 'a higher price', ru: 'более высокую цену', ar: 'سعرًا أعلى', fr: 'un prix plus élevé', hi: 'ज़्यादा कीमत', uk: 'вищу ціну' }[l]), words[l].urgentAlertOffHours);
    // The provider's setting: jobs on the board follow her hours as well, and are not rung at night either.
    assert.equal(words[l].offHoursHint.split({ he: 'בלוח', en: 'on the board', ru: 'на доске', ar: 'على اللوحة', fr: 'sur le tableau', hi: 'बोर्ड', uk: 'на дошці' }[l]).length, 3, words[l].offHoursHint);
    // An edited job is another one: hers has changed, or is gone.
    assert.ok(words[l].openJobGone.includes({ he: 'השתנתה או', en: 'changed or', ru: 'изменился, или', ar: 'تغيّر العمل أو', fr: 'changé ou', hi: 'बदल गया है या', uk: 'змінилося, або' }[l]), words[l].openJobGone);
  }
  // A job nobody took lacks a day, an urgent request an hour.
  for (const l of LANGS) assert.notEqual(words[l].jobNobodyTook, words[l].urgentNobody, l);
  assert.equal(words.he.confirmedTitle, 'הוזמן בהצלחה!', 'the booking\'s own title is not the email\'s');
});

test('house or flat of a booking counts only when somebody said it; "a house" of a job from the board may be what the form lit by itself', () => {
  assert.equal(houseSaidIn({ isPrivateHouse: true }), undefined);
  assert.equal(houseSaidIn({ isPrivateHouse: false }), false, 'a flat is lit only when it was said');
  assert.equal(houseSaidIn({ isPrivateHouse: true, addrPrivate: true }), true);
  assert.equal(houseSaidIn({ addrPrivate: false }), false, 'of one provider, whose form asks it');
  assert.equal(houseSaidIn({ addrPrivate: 'כן' }), undefined);
  for (const x of [null, undefined, {}]) assert.equal(houseSaidIn(x), undefined);
});

test('his home as the profile holds it, in every field it was ever kept in, both halves together', () => {
  const line = 'סוקולוב 9, רמת גן';
  assert.equal(homeLineOf({ address: ` ${line} `, city: 'חיפה' }), line);
  assert.equal(homeLineOf({ city: line }), line, 'an older sign-up: the whole of it as the city');
  assert.equal(homeLineOf({ street: 'סוקולוב 9', city: 'רמת גן', floor: 0, apt: '5' }), `${line}, קומה 0, דירה 5`);
  assert.equal(homeLineOf({ street: 'סוקולוב 9', city: 'רמת גן', floor: '2', apartment: '5', isPrivate: true }), line, 'a house has no floor');
  for (const x of [null, undefined, {}]) assert.equal(homeLineOf(x), '');
  assert.deepEqual([{ isPrivate: true }, { isPrivateHouse: true }, { isPrivate: false, isPrivateHouse: true }, {}, null].map(homeIsHouse), [true, true, false, false, false]);
});
