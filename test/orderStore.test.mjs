/**
 * Where the last order is kept and forgotten in the app (30.12.2026): the real
 * lib/homeRooms, lib/savedAddresses and lib/privateProfile over documents in memory.
 * The rules of it are in test/orderMemory.test.mjs; the website's own is its
 * test/orderStore.test.mjs.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadLib } from './drawn.mjs';
import * as orderMemory from '../.tsbuild/orderMemory.mjs';
import * as profileSplit from '../.tsbuild/profileSplit.mjs';
import * as rooms from '../.tsbuild/rooms.mjs';
import * as within from '../.tsbuild/within.mjs';

const GONE = { gone: true };
const priv = (uid) => `users/${uid}/private/profile`;

/** `offline`: nothing is read. The snapshots come when the test says (`tell`), as from a slow network. */
function phone(docs = {}, { uid = 'c1', offline = false } = {}) {
  const writes = [];
  const errors = [];
  const auth = { currentUser: uid ? { uid } : null };
  const follows = [];
  let signedIn = () => {};
  const put = (path, data) => {
    const was = { ...(docs[path] ?? {}) };
    for (const [k, v] of Object.entries(data)) { if (v === GONE) delete was[k]; else was[k] = v; }
    docs[path] = was;
    writes.push([path, data]);
  };
  const firestore = {
    doc: (_db, ...p) => p.join('/'), deleteField: () => GONE,
    getDoc: async (p) => { if (offline) throw new Error('unavailable'); return { exists: () => p in docs, data: () => docs[p], metadata: { fromCache: false } }; },
    setDoc: async (p, d) => { if (docs.refuses) throw new Error('refused'); put(p, d); },
    writeBatch: () => { const w = []; return { set: (p, d) => w.push([p, d]), update: (p, d) => w.push([p, d]), commit: async () => w.forEach(([p, d]) => put(p, d)) }; },
    onSnapshot: (path, ok) => { const f = { path, ok, live: true }; follows.push(f); return () => { f.live = false; }; },
  };
  const logError = { logError: (where) => errors.push(where) };
  const profileFields = { ...profileSplit, splitFields: (d, role) => profileSplit.splitWith({ city: (x) => x, name: (x) => x }, d, role) };
  const privateProfile = loadLib('lib/privateProfile.ts', { 'firebase/firestore': firestore, './firebase': { db: {} }, './logError': logError, './orderMemory': orderMemory, './profileFields': profileFields, './docShape': { shapeOwnProfile: (a, b) => ({ ...a, ...b }) } });
  const saved = loadLib('lib/savedAddresses.ts', {
    'firebase/firestore': firestore, 'expo-secure-store': { getItemAsync: async () => null, deleteItemAsync: async () => {} }, './firebase': { auth, db: {} }, './logError': logError,
    './orderMemory': orderMemory, './privateProfile': privateProfile, './profileFields': profileFields, './within': within, './statusChange': { SAVE_WAIT_MS: 50 },
  });
  let drawn = 0;
  const homeRooms = loadLib('lib/homeRooms.ts', {
    // A form on the screen: what it reads now, and how many times it was told of news.
    react: { useSyncExternalStore: (follow, read) => { follow(() => { drawn += 1; }); return read(); } },
    'firebase/auth': { onAuthStateChanged: (_a, f) => { signedIn = f; f(auth.currentUser); } },
    'firebase/firestore': firestore, './firebase': { auth }, './logError': logError, './orderMemory': orderMemory, './privateProfile': privateProfile, './rooms': rooms,
  });
  return {
    docs, writes, errors, auth, firestore, ...privateProfile, ...saved, ...homeRooms, drawn: () => drawn,
    tell: (path) => { for (const f of follows) if (f.live && f.path === path) f.ok({ data: () => docs[path] }); },
    signIn: (next) => { auth.currentUser = next ? { uid: next } : null; signedIn(auth.currentUser); },
  };
}
const row = (id, address, isPrimary = false, lastUsed = '2026-01-01') => ({ id, address, isPrimary, lastUsed, street: 'x', city: '', floor: '', apt: '', isPrivate: false });
const home = (over = {}) => ({
  'users/c1': { role: 'client' },
  [priv('c1')]: { savedAddresses: [row('a', 'הרצל 5, חיפה'), row('b', 'ביאליק 2, חולון', true), row('c', 'רקפת 27, חריש', false, '2026-12-01')], addresses: [], ...over },
});
const lines = (list) => list.map((a) => a.address);
const tick = () => new Promise((go) => setTimeout(go));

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

test('two people on one phone: nothing remembered passes from one to the other', async () => {
  const it = phone({ ...home({ orderAddress: 'הרצל 5, חיפה', orderPrice: 120, homeRooms: '4' }), [priv('c2')]: {} });
  it.useOrderPrice();
  it.tell(priv('c1'));
  assert.deepEqual([it.useOrderPrice(), it.useHomeRooms()], [120, '4']);
  const before = it.drawn();
  it.signIn('c2');
  assert.deepEqual([it.useOrderPrice(), it.useHomeRooms()], [null, null]);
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
  assert.equal(await it.setPrimaryAddress('c'), true);
  assert.equal('orderAddress' in it.docs[priv('c1')], false);
  assert.equal(it.docs[priv('c1')].orderPrice, 100, 'the price is not the address\'s');
  assert.equal(lines(await it.getOrderAddresses())[0], 'רקפת 27, חריש');
  const other = phone(home({ orderAddress: 'הרצל 5, חיפה' }));
  assert.equal(await other.deleteAddressById('a'), true);
  assert.equal(lines(await other.getOrderAddresses())[0], 'ביאליק 2, חולון');
});

test('a new home address in the profile forgets it; a new name does not', () => {
  const save = (data, role = 'client') => {
    const it = phone(home({ orderAddress: 'הרצל 5, חיפה' }));
    const batch = it.firestore.writeBatch();
    it.batchProfile(batch, 'c1', data, role, 'update');
    batch.commit();
    return it.docs[priv('c1')].orderAddress;
  };
  assert.equal(save({ street: 'סוקולוב 9', city: 'רמת גן', address: 'סוקולוב 9, רמת גן' }), undefined);
  assert.equal(save({ isPrivateHouse: true }), undefined);
  assert.equal(save({ name: 'יוסי כהן', phone: '0501234567' }), 'הרצל 5, חיפה');
  assert.equal(save({ city: 'רמת גן' }, 'cleaner'), 'הרצל 5, חיפה');
});
