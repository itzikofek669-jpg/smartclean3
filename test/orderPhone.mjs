// The phone's side of what an order remembers (test/orderStore.test.mjs, test/orderForms.test.mjs):
// the real lib/homeRooms, lib/savedAddresses, lib/privateProfile and lib/useOrderAddresses
// over documents in memory.
import { loadLib } from './drawn.mjs';
import * as addressLine from '../.tsbuild/addressLine.mjs';
import * as jobUtils from '../.tsbuild/jobUtils.mjs';
import * as rebookList from '../.tsbuild/rebookList.mjs';
import * as orderMemory from '../.tsbuild/orderMemory.mjs';
import * as profileSplit from '../.tsbuild/profileSplit.mjs';
import * as rooms from '../.tsbuild/rooms.mjs';
import * as serviceDescriptions from '../.tsbuild/serviceDescriptions.mjs';
import * as within from '../.tsbuild/within.mjs';

const GONE = { gone: true };
export const priv = (uid) => `users/${uid}/private/profile`;

/** useSyncExternalStore on the hooks of a screen. */
const onScreen = (hooks) => (follow, read) => {
  const [, again] = hooks.useState(0);
  hooks.useEffect(() => follow(() => again((n) => n + 1)), []);
  return read();
};

/** `offline`: nothing is read. `hooks`: a screen's own (test/miniReact), for the forms drawn on it. `hold`: reads wait until the test lets them. The snapshots come when the test says (`tell`), as from a slow network. */
export function phone(docs = {}, { uid = 'c1', offline = false, hooks } = {}) {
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
    getDoc: async (p) => { while (docs.hold) await new Promise((go) => { setTimeout(go, 1).unref(); }); if (offline) throw new Error('unavailable'); return { exists: () => p in docs, data: () => docs[p], metadata: { fromCache: false } }; },
    setDoc: async (p, d) => { if (docs.refuses) throw new Error('refused'); put(p, d); },
    writeBatch: () => { const w = []; return { set: (p, d) => w.push([p, d]), update: (p, d) => w.push([p, d]), commit: async () => w.forEach(([p, d]) => put(p, d)) }; },
    onSnapshot: (path, ok) => { const f = { path, ok, live: true }; follows.push(f); return () => { f.live = false; }; },
  };
  const logError = { logError: (where) => errors.push(where) };
  const profileFields = { ...profileSplit, splitFields: (d, role) => profileSplit.splitWith({ city: (x) => x, name: (x) => x }, d, role) };
  const privateProfile = loadLib('lib/privateProfile.ts', { 'firebase/firestore': firestore, './firebase': { db: {} }, './logError': logError, './orderMemory': orderMemory, './profileFields': profileFields, './docShape': { shapeOwnProfile: (a, b) => ({ ...a, ...b }) } });
  const saved = loadLib('lib/savedAddresses.ts', {
    'firebase/firestore': firestore, 'expo-secure-store': { getItemAsync: async () => null, deleteItemAsync: async () => {} }, './firebase': { auth, db: {} }, './logError': logError,
    './addressLine': addressLine, './jobUtils': jobUtils, './rebookList': rebookList, './orderMemory': orderMemory, './privateProfile': privateProfile, './profileFields': profileFields, './within': within, './statusChange': { SAVE_WAIT_MS: 50 },
  });
  let drawn = 0;
  const useShown = loadLib('lib/useShown.ts', { react: hooks ?? { useState: (x) => [x, () => {}] } });
  const homeRooms = loadLib('lib/homeRooms.ts', {
    // A form on the screen: what it reads now, and how many times it was told of news.
    react: hooks ? { useSyncExternalStore: onScreen(hooks) } : { useSyncExternalStore: (follow, read) => { follow(() => { drawn += 1; }); return read(); } }, './useShown': useShown,
    'firebase/auth': { onAuthStateChanged: (_a, f) => { signedIn = f; f(auth.currentUser); } },
    'firebase/firestore': firestore, './firebase': { auth }, './logError': logError, './orderMemory': orderMemory, './privateProfile': privateProfile, './rooms': rooms, './serviceDescriptions': serviceDescriptions,
  });
  const useOrderAddresses = hooks && loadLib('lib/useOrderAddresses.ts', { react: hooks, './firebase': { auth }, './homeRooms': homeRooms, './savedAddresses': saved }).useOrderAddresses;
  return {
    docs, writes, useOrderAddresses, ...useShown, errors, auth, firestore, ...privateProfile, ...saved, ...homeRooms,
    /** What an order form is given, as it was read. */
    getOrderAddresses: async () => saved.orderRows(await saved.readAddresses()), drawn: () => drawn,
    tell: (path) => { for (const f of follows) if (f.live && f.path === path) f.ok({ exists: () => path in docs, data: () => docs[path], metadata: { fromCache: false } }); },
    signIn: (next) => { auth.currentUser = next ? { uid: next } : null; signedIn(auth.currentUser); },
  };
}
export const row = (id, address, isPrimary = false, lastUsed = '2026-01-01') => ({ id, address, isPrimary, lastUsed, street: 'x', city: '', floor: '', apt: '', isPrivate: false });
export const home = (over = {}) => ({
  'users/c1': { role: 'client' },
  [priv('c1')]: { savedAddresses: [row('a', 'הרצל 5, חיפה'), row('b', 'ביאליק 2, חולון', true), row('c', 'רקפת 27, חריש', false, '2026-12-01')], addresses: [], ...over },
});
export const lines = (list) => list.map((a) => a.address);
export const tick = () => new Promise((go) => setTimeout(go));
