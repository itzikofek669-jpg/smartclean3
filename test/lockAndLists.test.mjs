// The lock of a provider nothing places, an old job's private half, and what the
// lists count (review of 24.12.2026). The app's own files, run on stand-ins.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadLib, mount, parts } from './drawn.mjs';
import { cut } from './miniReact.mjs';
import { cityFromAddress } from '../.tsbuild/cityFromAddress.mjs';
import { CITY_COORDS } from '../.tsbuild/jobUtils.mjs';
import { shapeDetails } from '../.tsbuild/docShape.mjs';
import * as detailsMove from '../.tsbuild/detailsMove.mjs';
import * as bookingActions from '../.tsbuild/bookingActions.mjs';
import * as statusChange from '../.tsbuild/statusChange.mjs';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

test('the lock leaves the profile open, and opens itself once an address gave her a place', async () => {
  let at = '/home'; const went = []; const covers = [];
  let user; let doc;                                   // what the account and its document answer
  const make = (hooks) => loadLib('lib/LocationGate.tsx', {
    react: { __esModule: true, default: {}, ...hooks }, './screenCover': { useCoverScreen: (_n, on) => covers.push(on) },
    'react-native': parts({ AppState: { addEventListener: () => ({ remove() {} }) }, Linking: { openSettings: async () => {} }, StyleSheet: { create: (x) => x, absoluteFillObject: {} } }),
    'expo-location': { getForegroundPermissionsAsync: async () => ({ status: 'denied' }), requestForegroundPermissionsAsync: async () => ({ status: 'denied', canAskAgain: true }) },
    'firebase/auth': { onAuthStateChanged: (_a, f) => { user = f; return () => {}; } },
    'firebase/firestore': { doc: () => 'me', onSnapshot: (_r, ok) => { doc = (d) => ok({ data: () => d }); return () => {}; } },
    'expo-router': { usePathname: () => at, useRouter: () => ({ push: (x) => went.push(x) }) },
    './firebase': { auth: {}, db: {} }, './LanguageContext': { useLanguage: () => ({ t: { drawerProfile: 'הפרופיל שלי', locationLockTitle: 'נעול' } }), T: 'T', useAppColors: () => ({}) },
    './logError': { logError: assert.fail }, './signOutDevice': { signOutOfDevice: async () => {} }, './buttonStyles': { BTN: {} }, './authRoute': { setSignedOutTo: () => {} },
  }).default;
  const rig = mount(make, {});
  user({ uid: 'k1' }); rig.draw();
  doc({ role: 'cleaner' }); await rig.answered(); await rig.answered();
  assert.ok(rig.says('נעול')); assert.equal(covers.at(-1), true);
  rig.press('הפרופיל שלי');
  assert.deepEqual(went, ['/profile']);
  at = '/profile'; rig.draw();
  assert.deepEqual(rig.texts(), [], 'the profile and its form are open');
  assert.equal(covers.at(-1), false);
  at = '/home'; rig.draw();
  assert.ok(rig.says('נעול'), 'and nothing else is');
  // She saved an address there: the account opens at once.
  doc({ role: 'cleaner', lat: 31.6, lng: 34.54 }); await rig.answered(); await rig.answered();
  assert.deepEqual(rig.texts(), []);
});

test('an old job on the board: what is only on it moves to the private half, and nothing is written over', async () => {
  const DELETE = { deleted: true };
  const run = async (pub, priv, shown = pub) => {
    const writes = [];
    const lib = loadLib('lib/bookingDetails.ts', {
      'firebase/firestore': {
        doc: (_db, ...path) => path.join('/'), deleteField: () => DELETE, getDoc: assert.fail, setDoc: assert.fail, updateDoc: assert.fail,
        runTransaction: async (_db, fn) => fn({ get: async (r) => ({ data: () => (r.endsWith('/details') ? priv : pub) }), set: (r, d, o) => writes.push(['set', r, d, o]), update: (r, d) => writes.push(['update', r, d]) }),
      },
      './firebase': { db: {} }, './logError': { logError: assert.fail }, './docShape': { shapeDetails }, './detailsMove': detailsMove, './bookingActions': bookingActions, './cityFromAddress': { cityFromAddress }, './jobUtils': { CITY_COORDS }, './statusChange': statusChange,
    });
    return [await lib.migrateOpenJobDetails({ id: 'b1', ...shown }), writes];
  };
  const job = { open: true, status: 'pending', address: 'הרצל 5, חיפה, קומה 2', addrFloor: 2, phone: 501234567, addrCity: 'הרצל 5, חיפה' };
  let [done, writes] = await run(job, undefined);
  assert.equal(done, true);
  assert.deepEqual(writes, [
    ['set', 'bookings/b1/private/details', { address: 'הרצל 5, חיפה, קומה 2', addrFloor: '2', phone: '501234567' }, { merge: true }],
    ['update', 'bookings/b1', { addrCity: 'חיפה', address: DELETE, addrFloor: DELETE, phone: DELETE }],
  ], 'a floor and a phone kept as numbers were deleted from both');
  // The private half holds a newer address: it stays, and the old floor is not put beside it.
  [done, writes] = await run(job, { address: 'בן גוריון 3, חיפה', phone: '0521111111' });
  assert.deepEqual(writes, [['update', 'bookings/b1', { addrCity: 'חיפה', address: DELETE, addrFloor: DELETE, phone: DELETE }]]);
  // Taken off the board since the list was drawn: not touched.
  assert.deepEqual(await run({ ...job, status: 'cancelled' }, undefined, job), [false, []]);
  assert.deepEqual(await run({ ...job, status: 'cancelled' }, undefined), [false, []]);
});

test('the lists: an expired request is no booking, and the percentage is of what she called off herself', () => {
  const p = read('app/profile.tsx');
  const rows = [{ status: 'done' }, { status: 'expired' }, { status: 'cancelled', cancelledBy: 'client' }, { status: 'cancelled', cancelledBy: 'admin' }, { status: 'cancelled', cancelledBy: 'cleaner' }];
  const count = /<T style=\{s\.statVal\}>\{(\(isCleaner \? incomingBks : bookings\)[^\n]*?)\}<\/T>/.exec(p)[1];
  assert.equal(new Function('isCleaner', 'incomingBks', 'bookings', `return ${count};`)(true, rows, []), 1);
  const rate = cut(p, '  const cancelRate      = ', ';\n', 'the percentage').replace(/\(b: any\)/, 'b');
  assert.equal(new Function('incomingBks', 'cancelledBks', `${rate} return cancelRate;`)(rows, rows.slice(2)), 20);
});

test('the admin\'s list: an expired request has its word, its colour and its filter, and no cancel button', () => {
  const a = read('app/admin.tsx');
  const table = (name) => new Function(`return ${cut(a, `const ${name}`, '\n};\n', name).replace(/^const[^=]*= /, '')}`)();
  assert.equal(table('STATUS_LABELS').expired, 'פג');
  assert.deepEqual(Object.keys(table('STATUS_COLORS')).sort(), Object.keys(table('STATUS_LABELS')).sort());
  assert.match(a, /\{Object\.entries\(STATUS_LABELS\)\.map\(\(\[key, label\]\) => \{/, 'the filters are those words');
  assert.match(a, /\{b\.status !== 'cancelled' && b\.status !== 'done' && b\.status !== 'expired' && \(/);
});

test('small ones a person can see: no price, unread messages in the menu, and an ending that was not saved', () => {
  const home = read('app/home.tsx');
  assert.match(home, /shownPrice\(cleaner\) !== null \? t\.perHour : trNow\('noPriceYet'\)/);
  const menu = cut(home, 'function DrawerMenu(', '\n}\n', 'the menu');
  assert.match(menu, /\{unread > 0 && \([\s\S]{0,300}unread > 99 \? '99\+' : unread/);
  assert.match(home, /<DrawerMenu[\s\S]{0,900}unread=\{/);
  assert.match(home, /Alert\.alert\('', trNow\(notSavedText\(err\) \|\| 'saveFailedMsg'\)\);/);
});
