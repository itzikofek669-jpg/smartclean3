/**
 * Where the last order is kept and forgotten in the app (30.12.2026): the real
 * lib/homeRooms, lib/savedAddresses and lib/privateProfile over documents in memory.
 * The rules of it are in test/orderMemory.test.mjs; the website's own is its
 * test/orderStore.test.mjs.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { home, lines, phone, priv, row, tick } from './orderPhone.mjs';

test('an order that was sent is what the next form opens on', async () => {
  const it = phone(home());
  assert.deepEqual(lines(await it.getOrderAddresses()), ['ביאליק 2, חולון', 'רקפת 27, חריש', 'הרצל 5, חיפה'], 'before any order: the primary, then by last use');
  assert.equal(it.useOrderPrice(), null);
  it.tell(priv('c1'));
  it.rememberOrder({ address: 'הרצל 5, חיפה', price: 100 });
  await tick();
  assert.deepEqual(it.writes, [[priv('c1'), { orderAddress: 'הרצל 5, חיפה', orderPrice: 100 }]], 'one write, in the private half');
  it.tell(priv('c1'));
  assert.equal(it.useOrderPrice(), 100);
  assert.deepEqual(lines(await it.getOrderAddresses()), ['הרצל 5, חיפה', 'ביאליק 2, חולון', 'רקפת 27, חריש']);
  assert.deepEqual(lines(await it.getSavedAddresses()), ['הרצל 5, חיפה', 'ביאליק 2, חולון', 'רקפת 27, חריש'], 'the profile\'s own list keeps its order');
  // The same again, and nothing to keep: no write.
  it.rememberOrder({ address: 'הרצל 5, חיפה', price: 100 });
  it.rememberOrder({});
  await tick();
  assert.equal(it.writes.length, 1);
});

test('the kinds of cleaning, and house or flat, are kept with it', async () => {
  const it = phone(home());
  assert.deepEqual(it.useOrderServices(), []);
  it.tell(priv('c1'));
  it.rememberOrder({ address: 'הרצל 5, חיפה', house: true, services: ['חלונות', 'ניקיון רגיל'] });
  await tick();
  assert.deepEqual(it.writes, [[priv('c1'), { orderAddress: 'הרצל 5, חיפה', orderHouse: true, orderServices: ['ניקיון רגיל', 'חלונות'] }]]);
  it.tell(priv('c1'));
  assert.deepEqual(it.useOrderServices(), ['ניקיון רגיל', 'חלונות']);
  // A form on the screen is not drawn again for the same kinds.
  const before = it.drawn(), list = it.useOrderServices();
  it.tell(priv('c1'));
  assert.deepEqual([it.drawn(), it.useOrderServices() === list], [before, true]);
  // The row it opens on says "house", in both of the ways the forms ask: its line does not.
  const first = (await it.getOrderAddresses())[0];
  assert.deepEqual([first.address, first.house, first.isPrivate], ['הרצל 5, חיפה', true, true]);
  assert.deepEqual((await it.getOrderAddresses()).slice(1).map((a) => [a.house, a.isPrivate]), [[undefined, false], [undefined, false]]);
  assert.equal((await it.getSavedAddresses())[0].isPrivate, false, 'the saved row itself is as it was');
  // The next order goes elsewhere and does not say: the answer is not carried over.
  it.rememberOrder({ address: 'ביאליק 2, חולון', services: ['ניקיון רגיל', 'חלונות'] });
  await tick();
  assert.deepEqual(it.writes.at(-1)[1], { orderAddress: 'ביאליק 2, חולון', orderHouse: null });
  assert.equal((await it.getOrderAddresses())[0].house, undefined);
});

test('a saved row that says which flat is a flat, whatever was said of it', async () => {
  const docs = home({ orderAddress: 'הרצל 5, חיפה', orderHouse: true });
  docs[priv('c1')].savedAddresses[0] = { ...row('a', 'הרצל 5, חיפה'), street: 'הרצל 5', city: 'חיפה', floor: '2', apt: '7' };
  assert.equal((await phone(docs).getOrderAddresses())[0].isPrivate, false);
});

test('none saved yet: the forms open on his home from the profile, as on the website', async () => {
  // House or flat is on the half that everybody reads; the address is on his own (lib/profileFields).
  const of = ({ isPrivate, isPrivateHouse, ...own }, saved = []) => phone({ 'users/c1': { role: 'client', ...(isPrivate === undefined ? {} : { isPrivate }), ...(isPrivateHouse === undefined ? {} : { isPrivateHouse }) }, [priv('c1')]: { savedAddresses: saved, ...own } }).getOrderAddresses();
  const [a, ...more] = await of({ address: 'סוקולוב 9, רמת גן, קומה 2, דירה 5', isPrivate: false });
  assert.deepEqual([a.address, a.street, a.house, more.length], ['סוקולוב 9, רמת גן, קומה 2, דירה 5', 'סוקולוב 9, רמת גן, קומה 2, דירה 5', undefined, 0]);
  assert.deepEqual((await of({ address: 'סוקולוב 9, רמת גן', isPrivateHouse: true })).map((x) => [x.house, x.isPrivate]), [[true, true]]);
  assert.deepEqual([...await of({ address: 'רמת גן' }), ...await of({ city: 'רמת גן' })].map((x) => x.address), ['רמת גן', 'רמת גן'], 'a town alone too: the street is left to type');
  assert.deepEqual(await of({}), []);
  assert.deepEqual(lines(await of({ address: 'סוקולוב 9, רמת גן' }, [row('b', 'ביאליק 2, חולון')])), ['ביאליק 2, חולון']);
  // In every field a profile keeps it in: the older sign-ups wrote the whole line as the city, or its parts.
  assert.deepEqual(lines(await of({ city: 'סוקולוב 9, רמת גן' })), ['סוקולוב 9, רמת גן']);
  assert.deepEqual(lines(await of({ city: 'רמת גן', street: 'סוקולוב 9', floor: 2, apt: '5' })), ['סוקולוב 9, רמת גן, קומה 2, דירה 5']);
  assert.deepEqual((await of({ city: 'רמת גן', street: 'סוקולוב 9', floor: '2', isPrivate: true })).map((x) => [x.address, x.house]), [['סוקולוב 9, רמת גן', true]]);
  // His home among the saved ones is a house where the profile says so, and only that one.
  assert.deepEqual((await of({ address: 'סוקולוב 9, רמת גן', isPrivate: true }, [row('a', 'סוקולוב 9, רמת גן', true), row('b', 'ביאליק 2, חולון')])).map((x) => x.house), [true, undefined]);
  // It is not written for the asking.
  const it = phone({ 'users/c1': {}, [priv('c1')]: { address: 'סוקולוב 9, רמת גן' } });
  await it.getOrderAddresses();
  assert.deepEqual([it.writes, await it.getSavedAddresses()], [[], []]);
});

test('two people on one phone: nothing remembered passes from one to the other', async () => {
  const it = phone({ ...home({ orderAddress: 'הרצל 5, חיפה', orderPrice: 120, homeRooms: '4', orderServices: ['חלונות'] }), [priv('c2')]: {} });
  it.useOrderPrice();
  it.tell(priv('c1'));
  assert.deepEqual([it.useOrderPrice(), it.useHomeRooms(), it.useOrderServices()], [120, '4', ['חלונות']]);
  const before = it.drawn();
  it.signIn('c2');
  assert.deepEqual([it.useOrderPrice(), it.useHomeRooms(), it.useOrderServices()], [null, null, []]);
  assert.ok(it.drawn() > before, 'a form on the screen is told');
  // The one before had this very address and price: it is still written for the one who is here.
  it.rememberOrder({ address: 'הרצל 5, חיפה', price: 120 });
  await tick();
  assert.deepEqual(it.writes, [[priv('c2'), { orderAddress: 'הרצל 5, חיפה', orderPrice: 120 }]]);
  it.tell(priv('c1'));
  it.signIn(null);
  it.rememberOrder({ address: 'א 1, חיפה' });
  await tick();
  assert.deepEqual([it.useOrderPrice(), it.writes.length], [null, 1]);
});

test('signed in as another, before the app was told of it: what the first one had is not taken for his', async () => {
  const it = phone(home({ orderAddress: 'הרצל 5, חיפה', orderPrice: 120 }));
  it.useOrderPrice();
  it.tell(priv('c1'));
  it.rememberOrder({ address: 'הרצל 5, חיפה', price: 120 });
  await tick();
  assert.equal(it.writes.length, 0, 'his own, the same again');
  it.auth.currentUser = { uid: 'c2' };
  it.rememberOrder({ address: 'הרצל 5, חיפה', price: 120 });
  await tick();
  assert.deepEqual(it.writes, [[priv('c2'), { orderAddress: 'הרצל 5, חיפה', orderPrice: 120 }]]);
});

test('a refused save is logged, and the order goes on; with no network the addresses still show', async () => {
  const it = phone({ ...home(), refuses: true });
  assert.doesNotThrow(() => it.rememberOrder({ address: 'הרצל 5, חיפה' }));
  await tick();
  assert.deepEqual(it.errors, ['homeRooms:order']);
  assert.deepEqual(await phone(home(), { offline: true }).getOrderAddresses(), []);
  assert.deepEqual(await phone({}, { uid: null }).getOrderAddresses(), []);
});

test('another primary address, and a deleted one: the form opens on the primary', async () => {
  const it = phone(home({ orderAddress: 'הרצל 5, חיפה', orderPrice: 100 }));
  it.docs[priv('c1')].orderHouse = true;
  assert.equal(await it.setPrimaryAddress('c'), true);
  assert.deepEqual(['orderAddress', 'orderHouse'].filter((k) => k in it.docs[priv('c1')]), []);
  assert.equal(it.docs[priv('c1')].orderPrice, 100, 'the price is not the address\'s');
  assert.equal(lines(await it.getOrderAddresses())[0], 'רקפת 27, חריש');
  const other = phone(home({ orderAddress: 'הרצל 5, חיפה' }));
  assert.equal(await other.deleteAddressById('a'), true);
  assert.equal(lines(await other.getOrderAddresses())[0], 'ביאליק 2, חולון');
});

test('a new home address in the profile takes its place; a new name does not', () => {
  const save = (data, role = 'client') => {
    const it = phone(home({ orderAddress: 'הרצל 5, חיפה' }));
    const batch = it.firestore.writeBatch();
    it.batchProfile(batch, 'c1', data, role, 'update');
    batch.commit();
    return it.docs[priv('c1')].orderAddress;
  };
  assert.equal(save({ street: 'סוקולוב 9', city: 'רמת גן', address: 'סוקולוב 9, רמת גן' }), 'סוקולוב 9, רמת גן');
  assert.equal(save({ city: 'רמת גן', address: 'רמת גן' }), undefined, 'a town with no street is not an address');
  assert.equal(save({ isPrivateHouse: true }), undefined);
  assert.equal(save({ name: 'יוסי כהן', phone: '0501234567' }), 'הרצל 5, חיפה');
  assert.equal(save({ city: 'רמת גן' }, 'cleaner'), 'הרצל 5, חיפה');
});

test('moved home, saved in the profile: the next order opens on the new one, before the old primary', async () => {
  const it = phone(home({ orderAddress: 'הרצל 5, חיפה', orderHouse: true }));
  const batch = it.firestore.writeBatch();
  it.batchProfile(batch, 'c1', { street: 'סוקולוב 9', city: 'רמת גן', address: 'סוקולוב 9, רמת גן' }, 'client', 'update');
  await batch.commit();
  await it.upsertAddress('סוקולוב 9, רמת גן');   // as the profile does after it
  assert.equal('orderHouse' in it.docs[priv('c1')], false);
  assert.equal(lines(await it.getOrderAddresses())[0], 'סוקולוב 9, רמת גן');
});

test('five of his own saved, and the last order at a sixth address: the form opens on it, as on the website', async () => {
  const five = ['א 1, חיפה', 'ב 2, חיפה', 'ג 3, חיפה', 'ד 4, חיפה', 'ה 5, חיפה'].map((a, i) => row(`r${i}`, a, i === 0));
  const it = phone(home({ savedAddresses: five, addresses: ['סוקולוב 9, רמת גן', ...five.map((r) => r.address)], orderAddress: 'סוקולוב 9, רמת גן' }));
  const got = lines(await it.getOrderAddresses());
  assert.deepEqual([got[0], got.length], ['סוקולוב 9, רמת גן', 5]);
  // His own list, which every change of it writes back whole: that one is not the one left out.
  const mine = [...five.slice(0, 4).map((r) => r.address), 'סוקולוב 9, רמת גן'];
  assert.deepEqual(lines(await it.getSavedAddresses()), mine);
  assert.equal(await it.placeSavedAddresses([{ address: five[1].address, lat: 32.8, lng: 35 }]), true);
  assert.deepEqual(lines(it.docs[priv('c1')].savedAddresses), mine);
});

test('five saved and a new one: the primary and the one ordered to last are never the one that goes', async () => {
  // The last on the list went, whichever it was (30.12.2026).
  const streets = ['א 1, חיפה', 'ב 2, חיפה', 'ג 3, חיפה', 'ד 4, חיפה', 'ה 5, חיפה'];
  const NEW = 'סוקולוב 9, רמת גן';
  /** `primary`: which of the five; `last`: where he ordered last. What is left, and which of it is the primary. */
  const after = async (primary, last, add = (it) => it.upsertStructuredAddress({ address: NEW, city: 'רמת גן', street: 'סוקולוב 9', floor: '2', apt: '7', isPrivate: false }), addresses = []) => {
    const it = phone(home({ savedAddresses: streets.map((a, i) => row(`r${i}`, a, i === primary)), addresses, ...(last ? { orderAddress: last } : {}) }));
    assert.equal(await add(it), true);
    const left = it.docs[priv('c1')].savedAddresses;
    assert.deepEqual(it.docs[priv('c1')].addresses, lines(left), 'and the website\'s list with it');
    return [lines(left).map((a) => a[0]).join(''), left.filter((a) => a.isPrimary).map((a) => a.address[0]).join('')];
  };
  assert.deepEqual(await after(0, ''), ['סאבגד', 'א'], 'as before: the last of the list');
  assert.deepEqual(await after(4, ''), ['סאבגה', 'ה']);
  assert.deepEqual(await after(0, streets[4]), ['סאבגה', 'א']);
  assert.deepEqual(await after(4, streets[3]), ['סאבדה', 'ה']);
  assert.deepEqual(await after(4, NEW), ['סאבגה', 'ה'], 'the order that it was typed in is known already');
  // From the one line of the other forms and of the profile, too.
  assert.deepEqual(await after(4, streets[3], (it) => it.upsertAddress(NEW)), ['סאבדה', 'ה']);
  // A sixth from the website, where he ordered last.
  assert.deepEqual(await after(4, 'ו 6, חיפה', undefined, ['ו 6, חיפה', ...streets]), ['סאבהו', 'ה']);
  // …and that very one again, from here: it is he who says it now, whatever was ordered to since.
  assert.deepEqual(await after(4, streets[3], (it) => it.upsertAddress('ו 6, חיפה'), ['ו 6, חיפה', ...streets]), ['אבדהו', 'ה']);
  // One that has no place on the list is saved all the same: ordered to again, it keeps its floor and its flat.
  const flat = { ...row('r4', streets[4]), street: 'ה 5', city: 'חיפה', floor: '3', apt: '8' };
  const it = phone(home({ savedAddresses: [...streets.slice(0, 4).map((a, i) => row(`r${i}`, a, i === 0)), flat], addresses: ['ו 6, חיפה'], orderAddress: 'ו 6, חיפה' }));
  assert.ok(!lines(await it.getSavedAddresses()).includes(streets[4]));
  assert.equal(await it.upsertAddress(streets[4]), true);
  const { lastUsed: _l, ...again } = it.docs[priv('c1')].savedAddresses.find((a) => a.address === streets[4]);
  const { lastUsed: _w, ...was } = flat;
  assert.deepEqual(again, was);
});
