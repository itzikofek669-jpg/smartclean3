// The profile, sign-up and messages of the app (24.12.2026): what was not saved
// never looks saved, and what was not read is never written over.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import ts from 'typescript';
import { settingSaver } from '../.tsbuild/settingSaver.mjs';
import * as firstName from '../.tsbuild/firstName.mjs';
import { addressLeft, addressTyped, doorOwner } from '../.tsbuild/addressLine.mjs';
import { clientAddressLine, clientHome, editFields, editPatch, emptied } from '../.tsbuild/profileEdit.mjs';
import { photoRoom, withPhoto, SIDE_PHOTOS_MAX, SIDE_PHOTO_CHARS, BOOKING_PHOTOS_CHARS } from '../.tsbuild/jobPhotoRoom.mjs';
import * as statusChange from '../.tsbuild/statusChange.mjs';
import * as heldReleased from '../.tsbuild/heldReleased.mjs';
import * as bookingAmount from '../.tsbuild/bookingAmount.mjs';
import * as bookingOrigin from '../.tsbuild/bookingOrigin.mjs';
import * as bookingSlot from '../.tsbuild/bookingSlot.mjs';
import * as cityFromAddress from '../.tsbuild/cityFromAddress.mjs';
import * as jobUtils from '../.tsbuild/jobUtils.mjs';
import * as payWays from '../.tsbuild/payWays.mjs';
import * as rooms from '../.tsbuild/rooms.mjs';
import { signUpPlace } from '../.tsbuild/townLookup.mjs';
import { within } from '../.tsbuild/within.mjs';
import { cut } from './miniReact.mjs';
import { elements, loadLib, parts, screenPart } from './drawn.mjs';
import { chatLine, chatNews } from '../.tsbuild/chatAria.mjs';
import { setTrLang } from '../.tsbuild/trNow.mjs';
import * as accessibilityStatement from '../.tsbuild/accessibilityStatement.mjs';
import * as textColors from '../.tsbuild/textColors.mjs';
import translations from '../.tsbuild/translations.mjs';

const read = (p) => fs.readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const code = (src) => ts.transpileModule(src, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
/** A lib file run as it is, with what it imports stood in for. */
function load(file, mods) {
  const out = {};
  new Function('require', 'exports', code(read(`lib/${file}`)))((n) => { assert.ok(n in mods, `${file} imports ${n}`); return mods[n]; }, out);
  return out;
}

/**
 * A database of one screen: documents by their path, transactions that read before they write.
 * `lost`: that many commits are saved and their answer never comes, so Firestore runs the
 * transaction again ('last': it gives up after it). `me`: the provider reading — the rules open
 * him no cancelled booking and none of another's, though his own list names a cancelled one.
 */
function database(docs = {}, { offline = false, lost = 0, me = '' } = {}) {
  let ids = 0;
  const log = [];
  const denied = () => Object.assign(new Error('Missing or insufficient permissions.'), { code: 'permission-denied' });
  const gone = () => Object.assign(new Error('client is offline'), { code: 'unavailable' });
  const snap = (p) => {
    const b = docs[p];
    if (me && /^bookings\/[^/]+$/.test(p) && !(b && ((b.cleanerId === me && b.status !== 'cancelled') || (b.open === true && b.status === 'pending')))) throw denied();
    return { exists: () => p in docs, data: () => (docs[p] ? { ...docs[p] } : undefined) };
  };
  const store = {
    query: (base, ...w) => [...(Array.isArray(base) ? base : []), ...w], where: (f, op, v) => [f, op, v], documentId: () => '__name__',
    // As the rules answer a list: with the one id named, a cancelled booking is refused to its provider (24.12.2026).
    getDocsFromServer: async (w) => {
      if (offline) throw gone();
      const mine = w.find(([f]) => f === 'cleanerId')[2];
      const at = Object.keys(docs).filter((p) => p.startsWith('bookings/') && docs[p].cleanerId === mine
        && w.every(([f, op, v]) => f !== '__name__' || { '==': p.slice(9) === v, '>=': p.slice(9) >= v, '<=': p.slice(9) <= v }[op]));
      if (w.some(([f, op]) => f === '__name__' && op === '==') && at.some((p) => docs[p].status === 'cancelled')) throw Object.assign(new Error('refused'), { code: 'permission-denied' });
      return { docs: at.map((p) => ({ id: p.slice(9), data: () => ({ ...docs[p] }) })) };
    },
    collection: (_db, name) => ({ under: name }),
    doc: (a, ...p) => { const path = a?.under ? `${a.under}/new${ids += 1}` : p.join('/'); return { path, id: path.split('/').pop() }; },
    runTransaction: async (_db, fn) => {
      if (offline === 'hangs') await new Promise(() => {});
      if (offline) throw Object.assign(new Error('client is offline'), { code: 'unavailable' });
      for (;;) {
        const writes = [];
        const r = await fn({ get: async (ref) => snap(ref.path), update: (ref, d) => writes.push(['update', ref.path, d]), set: (ref, d) => writes.push(['set', ref.path, d]) });
        for (const [how, path, d] of writes) { docs[path] = how === 'set' ? { ...d } : { ...docs[path], ...d }; log.push([how, path]); }
        if (!lost || !writes.length) return r;
        if (lost === 'last') { lost = 0; throw gone(); }
        lost -= 1;
      }
    },
    getDoc: async (ref) => snap(ref.path),
    getDocFromServer: async (ref) => { if (offline) throw Object.assign(new Error('client is offline'), { code: 'unavailable' }); return snap(ref.path); },
    setDoc: async (ref, d) => { log.push(['set', ref.path]); docs[ref.path] = d; },
  };
  return { store, docs, log };
}

// ── A setting that saves itself ─────────────────────────────────────────────
test('a switch that was not saved goes back, and it is said; saved, it stays', async () => {
  const said = [];
  const save = settingSaver((e) => said.push(e.message), 20);
  let shown = true;
  const show = (v) => { shown = v; };
  assert.equal(await save({ key: 'showPhone', prev: true, next: false, show, write: async () => {} }), true);
  assert.deepEqual([shown, said], [false, []]);
  assert.equal(await save({ key: 'showPhone', prev: false, next: true, show, write: async () => { throw new Error('refused'); } }), false);
  assert.deepEqual([shown, said], [false, ['refused']]);
  // No connection: the write never ends. It goes back all the same, and a late landing is shown.
  let land;
  assert.equal(await save({ key: 'showPhone', prev: false, next: true, show, write: () => new Promise((ok) => { land = ok; }) }), false);
  assert.deepEqual([shown, said.length], [false, 2]);
  land(); await null; await null; await null;
  assert.equal(shown, true, 'it did reach the server in the end');
});

test('a second press on the same switch waits its turn; on an hour the last one counts; another field is not touched', async () => {
  const save = settingSaver(() => {}, 50);
  const wrote = []; let open;
  const slow = (v) => { wrote.push(v); return new Promise((ok) => { open = ok; }); };
  const first = save({ key: 'day:fri', prev: true, next: false, show: () => {}, write: slow });
  assert.equal(await save({ key: 'day:fri', prev: false, next: true, show: () => {}, write: slow }), false);
  assert.equal(await save({ key: 'day:sun', prev: false, next: true, show: () => {}, write: async (v) => { wrote.push(v); } }), true);
  open(); await first;
  assert.deepEqual(wrote, [false, true]);
  let hour = 8;
  const show = (v) => { hour = v; };
  await Promise.all([
    save({ key: 'h', prev: 8, next: 9, show, again: true, write: async () => { throw new Error('x'); } }),
    save({ key: 'h', prev: 9, next: 10, show, again: true, write: async () => {} }),
  ]);
  assert.equal(hour, 10, 'the failure of the first does not undo the second');
});

// ── The edit form ───────────────────────────────────────────────────────────
const FORM = {
  name: 'דנה', phone: '050-1234567', city: 'חיפה', street: 'הרצל 5', floor: '2', apt: '3', isPrivate: false,
  bio: 'שלום', types: ['ניקיון רגיל'], payment: ['bit', 'cash'], workAreas: [], languages: ['he'], bringSupplies: true, isMobile: true,
  experience: '4', maxDistance: '20', cleanerAddress: 'הרצל 5, חיפה',
};
test('the form saves only what was changed in it, and nothing when nothing was loaded', () => {
  const opened = editFields(FORM, true);
  assert.deepEqual(editPatch(null, opened), {});
  assert.deepEqual(editPatch(opened, editFields(FORM, true)), {});
  assert.deepEqual(editPatch(opened, editFields({ ...FORM, phone: '0509999999' }, true)), { phone: editFields({ ...FORM, phone: '0509999999' }, true).phone });
  assert.deepEqual(editPatch(opened, editFields({ ...FORM, bio: '' }, true)), { bio: '' }, 'emptied on purpose');
  assert.deepEqual(editPatch(opened, editFields({ ...FORM, payment: ['cash', 'bit'] }, true)), {}, 'the same ways in another order');
  assert.deepEqual(editPatch(opened, editFields({ ...FORM, types: ['ניקיון רגיל', 'חלונות'] }, true)), { types: ['ניקיון רגיל', 'חלונות'] });
  // Never the days or the hours: they save themselves, from their own card.
  for (const role of [true, false]) for (const k of ['availability', 'availabilitySet', 'lat', 'lng', 'price', 'servicePricing', 'role']) assert.ok(!(k in editFields(FORM, role)), k);
  const client = editPatch(editFields(FORM, false), editFields({ ...FORM, floor: '7' }, false));
  assert.deepEqual(client, { floor: '7', address: clientAddressLine({ ...FORM, floor: '7' }) });
});

test('the form opens on the whole home of an old profile, and a new street keeps its floor and flat', () => {
  const F = (street, city, floor, apt, isPrivate) => ({ street, city, floor, apt, isPrivate });
  const open = (p) => clientHome(p, jobUtils.CITY_COORDS);
  // Old profiles: the floor and the flat are in the address line alone, with no mark of the house.
  assert.deepEqual(open({ city: 'חיפה', street: 'הרצל 5', address: 'הרצל 5, חיפה, קומה 2, דירה 5' }), F('הרצל 5', 'חיפה', '2', '5', false));
  assert.deepEqual(open({ city: 'חיפה', street: 'הרצל 5', address: 'הרצל 5, חיפה, קומה 2, דירה 5', isPrivateHouse: true }), F('הרצל 5', 'חיפה', '2', '5', false), 'marked by the form that opened on "private house"');
  assert.deepEqual(open({ city: 'חיפה', street: 'הרצל 5', address: 'הרצל 5, חיפה, בית פרטי' }), F('הרצל 5', 'חיפה', '', '', true));
  // The whole line kept as the town, as both sign-ups do.
  assert.deepEqual(open({ city: 'שדרות ירושלים 5, ירושלים', address: 'שדרות ירושלים 5, ירושלים, קומה 2, דירה 3', floor: '2', apartment: '3', isPrivateHouse: false }), F('שדרות ירושלים 5', 'ירושלים', '2', '3', false));
  assert.deepEqual(open({ city: 'רקפת 27 חריש', isPrivateHouse: true }), F('רקפת 27', 'חריש', '', '', true));
  assert.deepEqual(open({ city: 'הרצל 5, חיפה', street: 'ביאליק 3', address: 'ביאליק 3, חיפה, בית פרטי', isPrivateHouse: true }), F('ביאליק 3', 'חיפה', '', '', true), 'the street changed since');
  // Their own fields first, and a profile that says nothing is not called a house.
  assert.deepEqual(open({ city: 'חיפה', street: 'הרצל 5', address: 'הרצל 5, חיפה', floor: '4', apt: '9', isPrivate: false }), F('הרצל 5', 'חיפה', '4', '9', false));
  assert.deepEqual(open({ city: 'חיפה' }), F('', 'חיפה', '', '', false));
  assert.deepEqual(open({}), F('', '', '', '', false));
  // Opened as it is there is nothing to save; with another street, that and the whole line.
  const home = open({ city: 'חיפה', street: 'הרצל 5', address: 'הרצל 5, חיפה, קומה 2, דירה 5' });
  const opened = editFields({ ...FORM, ...home }, false);
  assert.deepEqual(editPatch(opened, editFields({ ...FORM, ...home }, false)), {});
  assert.deepEqual(editPatch(opened, editFields({ ...FORM, ...home, street: 'ביאליק 3' }, false)), { street: 'ביאליק 3', address: 'ביאליק 3, חיפה, קומה 2, דירה 5' });
  // The screen opens on it.
  assert.match(read('app/profile.tsx'), /const home = clientHome\(d, CITY_COORDS\);[\s\S]{0,900}\.\.\.home, city: town,/);
});

test('another address typed in the profile over the saved one is kept with the floor and the flat typed in it', () => {
  const p = read('app/profile.tsx');
  const js = ts.transpileModule(cut(p, 'const homeNow: AddressParts = ', '\n  const [editPhone', 'the address typed over').replace(/\n  const \[editPhone$/, ''), { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext } }).outputText;
  const typed = (...steps) => {
    const at = { editStreet: 'הרצל 5', editCity: 'חיפה', editFloor: '2', editApt: '7', editAddrPrivate: false };
    const homeOfRef = { current: { street: 'הרצל 5', city: 'חיפה', floor: '2', apt: '7', isPrivate: false } };
    for (const step of steps) {
      const sets = Object.keys(at).map((k) => [`set${k[0].toUpperCase()}${k.slice(1)}`, (v) => { at[k] = v; }]);
      new Function('addressLeft', 'addressTyped', 'doorOwner', 'homeOfRef', ...Object.keys(at), ...sets.map(([n]) => n), `${js}\nreturn { typeHome, fillHome, settleHome };`)(addressLeft, addressTyped, doorOwner, homeOfRef, ...Object.values(at), ...sets.map(([, f]) => f))[step === 'left' ? 'settleHome' : 'floor' in step || 'apt' in step ? 'fillHome' : 'typeHome'](step);
    }
    return editFields({ ...FORM, street: at.editStreet, city: at.editCity, floor: at.editFloor, apt: at.editApt, isPrivate: at.editAddrPrivate }, false).address;
  };
  assert.equal(typed({ street: 'ביאליק 20, קומה 3, דירה 8' }, { city: 'רמת גן' }), 'ביאליק 20, רמת גן, קומה 3, דירה 8');
  assert.equal(typed({ street: 'ביאליק 20' }), 'ביאליק 20, חיפה', 'the floor and the flat were of the old street: the two fields are empty, and asked for');
  assert.equal(typed({ street: 'הרצול 5' }), 'הרצול 5, חיפה, קומה 2, דירה 7', 'a letter put right');
  assert.match(p, /const home = clientHome\(d, CITY_COORDS\);[\s\S]{0,1800}homeOfRef\.current = home;/);
  assert.equal(typed({ city: '' }, { street: 'ביאליק 20 קומה 3 דירה 8 Ramat Gan' }), 'ביאליק 20, רמת גן, קומה 3, דירה 8', 'a town at the end of the street, stored in Hebrew');
  // Filled in for one street, and another written after it: asked for again, and not saved with it.
  assert.equal(typed({ street: 'ביאליק 20' }, { floor: '3' }, { apt: '8' }, { street: 'ויצמן 5' }), 'ויצמן 5, חיפה');
  assert.equal(typed({ street: 'ביאליק 20' }, { floor: '3' }, { apt: '8' }, { street: 'ביאליק 22' }), 'ביאליק 22, חיפה, קומה 3, דירה 8', 'its number put right');
  // Written in the street, and one of them put right in its field: the street keeps none of it once it is left.
  assert.equal(typed({ street: 'ביאליק 20 קומה 3 דירה 8' }, 'left', { floor: '4' }, { street: 'ביאליק 20 ' }), 'ביאליק 20, חיפה, קומה 4, דירה 8');
  // Another town, that is not on the list: asked for once its field is left (31.12.2026).
  assert.equal(typed({ city: 'נהלל' }, 'left'), 'הרצל 5, נהלל');
  assert.equal(typed({ city: 'נהלל' }, 'left', { floor: '2' }, { apt: '7' }, 'left'), 'הרצל 5, נהלל, קומה 2, דירה 7');
  assert.equal(typed({ city: 'Haifa' }, 'left'), 'הרצל 5, Haifa, קומה 2, דירה 7');
  for (const field of ['floor', 'apt']) assert.ok(p.includes(`onChangeText={v => fillHome({ ${field}: v })}`), field);
  for (const field of ['city', 'street']) assert.match(p, new RegExp(`onChangeText=\\{v => typeHome\\(\\{ ${field}: v \\}\\)\\}\\s*onBlur=\\{settleHome\\}`), field);
  for (const field of ['city', 'street']) assert.ok(p.includes(`onChangeText={v => typeHome({ ${field}: v })}`), field);
});

test('a list emptied in the form is told apart from one that opened empty', () => {
  assert.equal(emptied(['חלונות'], []), true);
  assert.equal(emptied(['חלונות'], ['חלונות']), false);
  assert.equal(emptied([], []), false, 'an old profile with none can still save its phone');
  assert.equal(emptied(undefined, []), false);
});

test('"card", from an old sign-up, is not in the form that opens, nor saved from it', () => {
  // The form's own line: what is stored, as the ways there are today.
  const line = cut(read('app/profile.tsx'), 'payment: PAY_WAYS.filter(', '),\n', 'the ways she takes');
  const opens = (payment) => new Function('PAY_WAYS', 'd', `return ({ ${line} }).payment;`)(payWays.PAY_WAYS, { payment });
  assert.deepEqual([opens(['card']), opens(['cash', 'card', 'bit']), opens(undefined)], [[], ['bit', 'cash'], []]);
  // And what clients are shown (app/home.tsx): never it, and cash when there is no other.
  assert.match(read('app/home.tsx'), /payment: +payWaysOf\(data\.payment, null\),/);
  assert.deepEqual([payWays.payWaysOf(['card'], null), payWays.payWaysOf(['card', 'bit'], null)], [['cash'], ['bit']]);
});

test('the profile opens its form from the server, and says so when it cannot', () => {
  const p = read('app/profile.tsx');
  const open = cut(p, 'const openEditProfile = async', '\n  };\n', 'the opening');
  assert.match(open, /const d = await ownProfileFromServer\(uid\);\s*if \(!d\) \{ Alert\.alert\(/);
  assert.match(open, /catch \(err\) \{[\s\S]*Alert\.alert\(t\.error[\s\S]*return;/);
  assert.match(p, /const saveEditProfile = async \(\) => \{\s*const opened = editOpenedRef\.current;\s*if \(!opened\) return Alert\.alert/);
  // The role is not shown before it is known.
  assert.match(p, /\{!!userRole && \(\s*<View style=\{s\.roleBadge\}>/);
});

// ── Photos on a booking ─────────────────────────────────────────────────────
test('before and after photos: three a side, small, and never more than the booking holds', () => {
  const photo = 'x'.repeat(SIDE_PHOTO_CHARS);
  assert.equal(photoRoom({}, 'beforePhotos', photo), 'ok');
  assert.equal(photoRoom({ beforePhotos: [1, 2, 'a', 'b', 'c'] }, 'beforePhotos', photo), 'many');
  assert.equal(photoRoom({ beforePhotos: ['a', 'b', 'c'] }, 'afterPhotos', photo), 'ok');
  assert.equal(photoRoom({ photos: ['y'.repeat(BOOKING_PHOTOS_CHARS - 10)] }, 'afterPhotos', photo), 'heavy');
  assert.ok(SIDE_PHOTO_CHARS * SIDE_PHOTOS_MAX * 2 < BOOKING_PHOTOS_CHARS, 'both sides full still fit, beside the client\'s own');
  assert.deepEqual(withPhoto({ beforePhotos: 'odd' }, 'beforePhotos', 'n'), ['n']);
  const up = cut(read('app/profile.tsx'), 'const uploadJobPhoto = (', '\n  };\n', 'the upload');
  assert.match(up, /pickJobPhoto\(t, source === 'gallery' \? 'library' : 'camera', SIDE_FIT\)/);
  assert.doesNotMatch(up, /err\??\.message/, 'never the database\'s own words');
});

test('the gallery of past work is never built on a read that failed', async () => {
  const mods = (d) => ({ 'firebase/firestore': d.store, './firebase': { db: {} }, './statusChange': { SAVE_WAIT_MS: 30 }, './within': { within } });
  const img = (n) => `data:image/jpeg;base64,${n}`;
  const off = load('portfolio.ts', mods(database({ 'userPortfolios/p': { images: [img(1)] } }, { offline: true })));
  await assert.rejects(() => off.readPortfolioForEdit('p'), /offline/);
  const on = load('portfolio.ts', mods(database({ 'userPortfolios/p': { images: [img(1), img(2)] } })));
  assert.deepEqual(await on.readPortfolioForEdit('p'), [img(1), img(2)]);
  const old = load('portfolio.ts', mods(database({ 'users/p': { portfolio: [img(9)] } })));
  assert.deepEqual(await old.readPortfolioForEdit('p'), [img(9)], 'an old profile\'s gallery is not lost with the first save');
});

// ── A press on a booking ────────────────────────────────────────────────────
const presses = (d, uid = 'p') => load('bookingChange.ts', { './bookingAmount': {}, 'firebase/firestore': d.store, './firebase': { db: {}, auth: { currentUser: { uid } } }, './heldReleased': heldReleased, './statusChange': { ...statusChange, SAVE_WAIT_MS: 30 }, './within': { within } });

test('a press is written once and told once; with no reception it fails, and nothing is told', async () => {
  const b = { id: 'b1', status: 'pending', cleanerId: 'p' };
  const d = database({ 'bookings/b1': { status: 'pending', cleanerId: 'p' } });
  const { changeBooking, toStatus } = presses(d);
  let told = 0;
  const approve = () => changeBooking('b1', toStatus(b, { status: 'confirmed' }), () => { told += 1; });
  assert.deepEqual(await Promise.all([approve(), approve()]), ['written', 'busy'], 'two quick presses are one');
  assert.equal(await approve(), 'already', 'it did land the first time: no error, and no second push');
  assert.deepEqual([told, d.docs['bookings/b1'].status], [1, 'confirmed']);
  for (const offline of [true, 'hangs']) {
    const o = presses(database({ 'bookings/b1': { status: 'pending', cleanerId: 'p' } }, { offline }));
    const err = await o.changeBooking('b1', o.toStatus(b, { status: 'confirmed' }), () => { told += 1; }).then(() => null, (e) => e);
    assert.equal(statusChange.notSavedText(err), 'stNoNet');
  }
  assert.equal(told, 1);
});

test('a card that is no longer true changes nothing: called off meanwhile, or another\'s by now', async () => {
  const { changeBooking, toStatus } = presses(database({
    'bookings/off': { status: 'cancelled', cleanerId: 'p' }, 'bookings/other': { status: 'pending', cleanerId: 'q' }, 'bookings/board': { status: 'pending', cleanerId: 'p', origin: 'open' },
  }));
  const b = { status: 'pending', cleanerId: 'p' };
  // The client said yes to the hour she had offered a moment before: not "approved" for the first one (24.12.2026).
  const hour = presses(database({ 'bookings/b1': { status: 'confirmed', cleanerId: 'p', bookingDate: '2026-12-31', startTime: '14:00' } }));
  const yes = (bookingDate, startTime) => hour.changeBooking('b1', hour.toStatus({ ...b, bookingDate, startTime }, { status: 'confirmed' })).catch((e) => statusChange.notSavedText(e));
  assert.deepEqual([await yes('2026-12-30', '10:00'), await yes('2026-12-31', '14:00')], ['stMovedOther', 'already']);
  for (const id of ['off', 'other', 'gone']) await assert.rejects(() => changeBooking(id, toStatus(b, { status: 'confirmed' })), (e) => e.name === 'BookingMovedError', id);
  // Given back by her own press: the list must not say the time to approve ran out.
  const back = { status: 'pending', open: true, cleanerId: '' };
  assert.equal(await changeBooking('board', toStatus(b, back)), 'written');
  assert.ok(heldReleased.handedBack.has('board'));
  assert.equal(await changeBooking('board', toStatus(b, back)), 'already');
});

test('saved and its answer lost: it is this press\'s own, and what follows it is done', async () => {
  const at = '2026-12-24T10:00:00.000Z';
  const board = { status: 'pending', cleanerId: 'p', origin: 'open' };
  const cases = [
    ['approved', { status: 'pending', cleanerId: 'p' }, { status: 'confirmed' }, 'p'],
    ['called off by the provider: the rules do not open it for him any more', { status: 'confirmed', cleanerId: 'p' }, { status: 'cancelled', cancelledBy: 'cleaner', cancelledAt: at }, 'p'],
    ['given back to the board', board, { status: 'pending', open: true, cleanerId: '', releasedAt: at }, 'p'],
    ['called off by the client', { status: 'confirmed', cleanerId: 'p', clientUid: 'c' }, { status: 'cancelled', cancelledBy: 'client', cancelledAt: at }, ''],
    ['a stamp taken back', { status: 'onway', cleanerId: 'p', onwayAt: at }, { status: 'confirmed', onwayAt: { del: true } }, 'p'],
  ];
  for (const [what, b, write, me] of cases) {
    const d = database({ 'bookings/b1': { ...b } }, { lost: 1, me });
    const { changeBooking, toStatus } = presses(d, me || 'c');
    let told = 0;
    assert.equal(await changeBooking('b1', toStatus(b, write), () => { told += 1; }), 'written', what);
    assert.equal(told, 1, what);
    assert.equal(d.log.length, 1, `${what}: written once`);
  }
  // Given back, and another took it before the second run: still given back by him.
  const taken = database({ 'bookings/b1': { ...board } }, { lost: 1, me: 'p' });
  const run = taken.store.runTransaction;
  taken.store.runTransaction = (db, fn) => run(db, async (tx) => { if (taken.log.length) Object.assign(taken.docs['bookings/b1'], { cleanerId: 'q', open: false }); return fn(tx); });
  const t = presses(taken);
  assert.equal(await t.changeBooking('b1', t.toStatus(board, cases[2][2])), 'written');
});

test('no answer at all: said as no connection, and he is told by the next press or by the look after it', async () => {
  const b = { status: 'confirmed', cleanerId: 'p' };
  const write = { status: 'cancelled', cancelledBy: 'cleaner', cancelledAt: '2026-12-24T10:00:00.000Z' };
  const d = database({ 'bookings/b1': { ...b } }, { lost: 'last', me: 'p' });
  const { changeBooking, toStatus } = presses(d);
  let told = 0;
  const press = (w) => changeBooking('b1', toStatus(b, w), () => { told += 1; });
  assert.equal(statusChange.notSavedText(await press(write).then(() => null, (e) => e)), 'stNoNet');
  assert.equal(told, 0);
  // Pressed again, with the hour of the second press: the booking is off by the first.
  assert.equal(await press({ ...write, cancelledAt: '2026-12-24T10:01:00.000Z' }), 'written');
  assert.equal(told, 1);
  const c = read('lib/bookingChange.ts').replace('[5_000, 30_000, 120_000]', '[5, 5]');
  const e = database({ 'bookings/b1': { ...b } }, { lost: 'last', me: 'p' });
  const out = {};
  new Function('require', 'exports', code(c))((n) => ({ 'firebase/firestore': e.store, './firebase': { db: {}, auth: { currentUser: { uid: 'p' } } }, './heldReleased': heldReleased, './statusChange': statusChange, './within': { within } })[n], out);
  await out.changeBooking('b1', out.toStatus(b, write), () => { told += 1; }).catch(() => {});
  await new Promise((r) => setTimeout(r, 40));
  assert.equal(told, 2, 'it was there: the client is told, with nothing pressed');
});

test('the management calls one off on a line that is down: the next press tells both sides and lets the urgent request go', async () => {
  const d = database({ 'bookings/b1': { status: 'confirmed', cleanerId: 'p', urgentRequestId: 'u1' } }, { lost: 'last' });
  const done = [], failed = [];
  const { changeBooking } = presses(d);
  const src = cut(read('app/admin.tsx'), 'const handleCancelBooking = (bookingId: string) => {', '\n  };\n', 'the cancel');
  const press = async () => {
    let yes;
    new Function('Alert', 'changeBooking', 'BookingMovedError', 'notify', 'releaseUrgentRequest', 'actionFailed', `${code(src)}; handleCancelBooking('b1');`)(
      { alert: (_t, _m, b) => { yes = b.at(-1).onPress; } }, changeBooking, statusChange.BookingMovedError, async (e) => { done.push(e.event); }, async (r) => { done.push(r.urgentRequestId); }, (e) => failed.push(statusChange.notSavedText(e)));
    await yes();
  };
  await press();
  assert.deepEqual([done, failed, d.docs['bookings/b1'].status], [[], ['stNoNet'], 'cancelled']);
  await press();
  assert.deepEqual([done, failed.length], [['booking_cancelled', 'u1'], 1]);
});

test('a booking the rules no longer open for him: called off, or not his — not a bare error', async () => {
  const b = { status: 'pending', cleanerId: 'p' };
  for (const [live, text] of [[{ status: 'cancelled', cleanerId: 'p', cancelledBy: 'client' }, 'stMovedCancelled'], [{ status: 'pending', cleanerId: 'q' }, 'stMovedOther']]) {
    const d = presses(database({ 'bookings/b1': live }, { me: 'p' }));
    for (const w of [{ status: 'confirmed' }, { status: 'onway' }, { status: 'active' }]) {
      const err = await d.changeBooking('b1', d.toStatus(b, w), () => assert.fail('nothing was written')).then(() => null, (e) => e);
      assert.equal(statusChange.notSavedText(err), text);
    }
  }
  // A refusal of the write itself, on a booking that stands: the screen's own words.
  const d = database({ 'bookings/b1': b }, { me: 'p' });
  d.store.runTransaction = async (_db, fn) => { await fn({ get: async () => ({ exists: () => true, data: () => b }), update: () => {} }); throw Object.assign(new Error('no'), { code: 'permission-denied' }); };
  const s = presses(d);
  assert.equal(statusChange.notSavedText(await s.changeBooking('b1', s.toStatus(b, { status: 'confirmed' })).then(() => null, (e) => e)), '');
});

test('every press in the profile and in the chat goes that way, and its push only after it', () => {
  const p = read('app/profile.tsx');
  const m = read('app/messages.tsx');
  assert.doesNotMatch(p, /updateDoc\(doc\(db, 'bookings', [^)]*\), \{[^}]*status:/);
  assert.doesNotMatch(m, /updateDoc\(doc\(db, 'bookings'/);
  const decide = cut(m, 'const decideNow = async', '\n  };\n', 'the decision in the chat');
  assert.equal(decide.match(/changeBooking\(b\.id, toStatus\(b, /g).length, 2);
  assert.match(decide, /const why = notSavedText\(err\);/);
  // "Got the money": a question with two buttons, everywhere.
  assert.equal(p.match(/handlePaymentReceived\(/g).length, 1, 'pressed only from the question');
});

// ── A request nobody answered ───────────────────────────────────────────────
const asked = (o = {}) => ({
  id: 'ask', status: 'pending', cleanerId: 'p', cleanerName: 'דנה', clientUid: 'c', clientName: 'אבי', origin: 'direct', bookingDate: '2026-12-30', startTime: '10:00',
  hours: 3, total: 240, pricePerHour: 80, payment: 'paybox', serviceTypes: ['ניקיון רגיל'], addrPrivate: true, rooms: 4, addrCity: 'חיפה', ...o,
});
const boardJob = load('boardJob.ts', {
  './bookingAmount': bookingAmount, './cityFromAddress': cityFromAddress, './JobPhotos': { jobPhotosOf: (x) => (Array.isArray(x) ? x : []) }, './jobUtils': jobUtils, './payWays': payWays, './rooms': rooms, './firstName': firstName,
});
const quick = { ...statusChange, SAVE_WAIT_MS: 30 };
/** lib/boardPlace, with the answer said by the address alone. */
const boardPlace = async (x) => ({ lat: 32.79, lng: String(x.address ?? '').length });
/** One phone: lib/ownSave remembers what was sent from it. `looks`: when it looks again. */
const replacing = (d, looks = '[]') => {
  const own = {};
  new Function('require', 'exports', code(read('lib/ownSave.ts').replace('[5_000, 30_000, 120_000]', looks)))((n) => ({ './statusChange': quick, './within': { within } })[n], own);
  return load('replaceRequest.ts', {
    'firebase/firestore': d.store, './firebase': { db: {}, auth: { currentUser: { uid: 'c' } } }, './boardJob': boardJob, './boardPlace': { boardPlace }, './bookingOrigin': bookingOrigin, './bookingSlot': bookingSlot,
    './ownSave': own, './privateProfile': { ownPhone: async () => '0501234567' }, './statusChange': quick,
  });
};

test('somebody else for the same hour: offered only for a request to one provider, unanswered, its hour ahead', () => {
  const { canReplace } = replacing(database());
  const now = new Date(2026, 11, 24, 12, 0);
  assert.equal(canReplace(asked(), now), true);
  assert.equal(canReplace(asked({ status: 'confirmed' }), now), false);
  assert.equal(canReplace(asked({ cleanerId: '' }), now), false);
  assert.equal(canReplace(asked({ origin: 'open' }), now), false, 'a board job goes back by itself');
  assert.equal(canReplace(asked({ bookingDate: '2026-12-24', startTime: '11:00' }), now), false);
  assert.equal(canReplace(asked({ bookingDate: '' }), now), false);
});

test('it is called off and posted together, with the town alone on the board', async () => {
  const d = database({ 'bookings/ask': asked(), 'bookings/ask/private/details': { address: 'הרצל 5, חיפה, קומה 2', addrStreet: 'הרצל 5', addrFloor: '2', notes: 'קוד 12' } });
  let told = 0;
  await replacing(d).replaceRequest(asked(), () => { told += 1; });
  assert.equal(told, 1);
  assert.deepEqual([d.docs['bookings/ask'].status, d.docs['bookings/ask'].cancelledBy], ['cancelled', 'client']);
  const job = d.docs['bookings/ask-r'];
  assert.deepEqual([job.open, job.cleanerId, job.status, job.addrCity, job.isPrivateHouse, job.addrPrivate, job.total, job.paymentStatus, job.repostedFrom], [true, '', 'pending', 'חיפה', true, true, 240, payWays.awaitingState('paybox'), 'ask']);
  assert.ok(!JSON.stringify(job).includes('הרצל') && !JSON.stringify(job).includes('קוד'), 'the street and the notes stay private');
  assert.equal(job.recurring, 'once');
  assert.deepEqual([job.lat, job.lng], [32.79, 'הרצל 5, חיפה, קומה 2'.length], 'measured from the address as it is saved (1.1.2027)');
  assert.deepEqual(d.docs['bookings/ask-r/private/details'], { address: 'הרצל 5, חיפה, קומה 2', addrStreet: 'הרצל 5', addrFloor: '2', addrApt: '', notes: 'קוד 12', phone: '0501234567' });
});

test('posted, and the answer lost, or pressed again: it is said to be posted, once on the board, and he is told', async () => {
  const d = database({ 'bookings/ask': asked({ recurring: 'weekly' }) }, { lost: 1 });
  let told = 0;
  const go = () => replacing(d).replaceRequest(asked({ recurring: 'weekly' }), () => { told += 1; });
  await go();
  assert.deepEqual([told, d.docs['bookings/ask'].status, Object.keys(d.docs).filter((p) => /^bookings\/[^/]+$/.test(p)).length], [1, 'cancelled', 2]);
  assert.equal(d.docs['bookings/ask-r'].recurring, 'weekly', 'a regular cleaning stays one');
  await go();
  assert.deepEqual([told, d.log.length], [2, 3], 'the second press writes nothing (the server drops a second word to him)');
  // Called off by the client the plain way, with nothing on the board: that is not it.
  const off = database({ 'bookings/ask': asked({ status: 'cancelled', cancelledBy: 'client' }) });
  await assert.rejects(() => replacing(off).replaceRequest(asked(), () => assert.fail('told')), (e) => e.name === 'BookingMovedError');
  // One visit of a series that goes on.
  const one = database({ 'bookings/ask': asked({ recurring: 'weekly', seriesId: 's' }) });
  await replacing(one).replaceRequest(asked(), () => {});
  assert.equal(one.docs['bookings/ask-r'].recurring, 'once');
});

test('called off and posted on a line that is down: no answer is said, and he is told all the same, once', async () => {
  // Nothing pressed after it: looked for, and he is told.
  const d = database({ 'bookings/ask': asked() }, { lost: 'last' });
  let told = 0;
  const go = () => replacing(d, '[5, 5]').replaceRequest(asked(), () => { told += 1; });
  assert.equal(statusChange.notSavedText(await go().then(() => null, (e) => e)), 'stNoNet');
  assert.deepEqual([told, d.docs['bookings/ask'].status, d.docs['bookings/ask-r'].open], [0, 'cancelled', true]);
  await new Promise((r) => setTimeout(r, 40));
  assert.equal(told, 1);
  // Pressed again before that: said as posted, and he is told by it, not twice.
  const e = database({ 'bookings/ask': asked() }, { lost: 'last' });
  const phone = replacing(e, '[20]');
  let heard = 0;
  const press = () => phone.replaceRequest(asked(), () => { heard += 1; });
  await assert.rejects(press);
  await press();
  await new Promise((r) => setTimeout(r, 40));
  assert.deepEqual([heard, e.log.length], [1, 3]);
});

test('he answered a moment before, or there is no reception: neither is done', async () => {
  for (const [live, offline] of [[{ status: 'confirmed' }, false], [{ status: 'cancelled' }, false], [{}, true], [{}, 'hangs']]) {
    const d = database({ 'bookings/ask': asked(live) }, { offline });
    let told = 0;
    await assert.rejects(() => replacing(d).replaceRequest(asked(), () => { told += 1; }));
    assert.deepEqual([d.log, told], [[], 0]);
  }
});

test('the card: "no answer in time" with "book again" and nothing else, "no answer yet" with a way out', () => {
  const c = cut(read('app/profile.tsx'), 'const renderBookingCard = ', '\n  };\n', 'the card');
  assert.match(c, /const unanswered = !!b\.cleanerId && \(b\.status === 'expired' \|\| overdue\);/);
  assert.equal(c.match(/unanswered \? trNow\('reqExpired'\) :/g).length, 2, 'on both cards');
  assert.match(c, /\{!forCleaner && !blocked && unanswered && canChatWithCleaner\(b\) && cardBtn\(trNow\('recurRebookBtn'\), \(\) => rebookFrom\(b\)/);
  assert.match(c, /\{toReplace && cardBtn\(replacing === b\.id \? '…' : trNow\('replaceBtn'\), \(\) => handleReplace\(b\)/);
  assert.match(c, /\{!unanswered && !noTaker && \(forCleaner/, 'no "cancel" on a request that is over');
  // Paid or not, on the finished ones of both sides (lib/payWays moneyState).
  assert.match(c, /const money = compact \? moneyState\(b\) : null;/);
  assert.match(c, /const undoGot = forCleaner && mayUndoGot\(b, now\) && \(/);
});

// ── Messages ────────────────────────────────────────────────────────────────
test('the chats say what is still waiting, keep a draft to its own person, and are read only when somebody wrote', () => {
  // What is read, and when: the one listener of them all (lib/useChatMessages, test/chats.test.mjs).
  for (const f of ['app/messages.tsx', 'app/profile.tsx']) assert.ok(read(f).includes('<ChatWaiting pending={'), f);
  const m = read('app/messages.tsx');
  assert.match(m, /const text\s+= draft\.to === shownId \? draft\.text : '';/);
  assert.match(m, /setDraft\(d => \(d\.to === chatId && d\.text\.trim\(\) \? d : \{ to: chatId, text: msg \}\)\);/, 'a failed one goes back to its own chat, and not over newer words');
  assert.equal(read('app/profile.tsx').match(/recordingAudio\} \{cleanerVoice\.clock\}/g).length, 2);
  assert.match(m, /recordingAudio\} \{voice\.clock\}/);
});

// Side and colour alone said who wrote; a screen reader read bare words, and a photo not at all (24.12.2026).
// The hour is under the message, in every chat (lib/ChatTime), and is not said twice.
test('a message to a screen reader: who wrote it and what it says, in seven languages', () => {
  const at = new Date(2026, 11, 28, 9, 5).toISOString();
  try {
    for (const L of ['he', 'en', 'ru', 'ar', 'fr', 'hi', 'uk']) {
      setTrLang(L);
      const you = translations[L].a11yYou;
      assert.ok(you, L);
      assert.equal(chatLine({ text: 'שלום', createdAt: at }, true, 'דנה'), `${you}: שלום`, L);
      assert.equal(chatLine({ text: 'שלום', createdAt: at }, false, 'דנה', 'hello'), 'דנה: hello', `${L}: as it is translated on screen`);
      for (const type of ['image', 'audio', 'bit_payment']) {
        const line = chatLine({ type }, false, 'דנה');
        assert.ok(line.length > 'דנה: '.length && !/undefined|📷|🎤/.test(line), `${L} ${type}: ${line}`);
      }
      assert.equal(new Set(['image', 'audio', 'bit_payment'].map((type) => chatLine({ type }, false, 'x'))).size, 3, L);
    }
  } finally { setTrLang('he'); }
  assert.equal(chatLine({}, false, 'דנה'), 'דנה: ');
  // What the other side wrote is drawn by lib/IncomingText: the words on screen are the words said.
  const incoming = (note) => loadLib('lib/IncomingText.tsx', {
    react: {}, 'react-native': parts(), './LanguageContext': { T: 'T', useLanguage: () => ({ t: translations.he, lang: 'he' }) }, './ChatText': { ChatText: 'ChatText' }, './translateMessage': { translator: {} },
    './chatTranslate': { wantsTranslation: () => true, useAutoTranslation: () => ({ shown: 'שלום', note, press: () => {} }) }, './translateConsent': { useTranslateConsent: () => true, setTranslateConsent: () => {} },
  }).IncomingText({ chatId: 'c', messageId: 'm', text: 'hello', recent: true, style: {}, spoken: (s) => `דנה: ${s}` });
  for (const note of ['', 'ask']) assert.ok([...elements(incoming(note))].some((e) => e.type === 'ChatText' && e.props.accessibilityLabel === 'דנה: שלום'), `note "${note}"`);
});

test('every bubble of every chat says who wrote it, and what can be opened in it is a button', () => {
  for (const [f, chats] of [['app/messages.tsx', 1], ['app/profile.tsx', 2], ['app/home.tsx', 2]]) {
    const src = read(f);
    assert.equal(src.match(/<IncomingText /g).length, chats, f);
    assert.equal(src.match(/<IncomingText [^\n]*spoken=\{\(shown\) => chatLine\(\w+, false, who, shown\)\} \/>/g)?.length, chats, `${f}: the other side's`);
    assert.equal(src.match(/<ChatText [^\n]*accessibilityLabel=\{chatLine\(\w+, true, who\)\} \/>/g)?.length, chats, `${f}: one's own`);
    // A photo and a recording open by a press: a button, with the same words.
    const plays = src.match(/onPress=\{\(\) => (play|playCleanerAudio)\([^\n]*\n\s*accessibilityRole="button" accessibilityLabel=\{chatLine\(/g)?.length ?? 0;
    const opens = src.match(/<TouchableOpacity onPress=\{\(\) => (uri && set\w*ViewerUri|\{ const u = chatImageUri)[^\n]*accessibilityRole="button" accessibilityLabel=\{chatLine\(/g)?.length ?? 0;
    assert.deepEqual([plays, opens], [chats, chats], f);
  }
});

test('a message that comes while the chat is open is said once; the thread as it stood is not', () => {
  const m = (id, fromUid, text, over) => ({ id, fromUid, text, ...over });
  const news = chatNews('me');
  const thread = [m('1', 'her', 'א'), m('2', 'me', 'ב')];
  assert.equal(news(thread, 'דנה'), '', 'as it opened');
  assert.equal(news(thread, 'דנה'), '', 'the same again, as when a write gets its answer');
  assert.equal(news([...thread, m('3', 'me', 'ג')], 'דנה'), '', "one's own");
  assert.equal(news([...thread, m('3', 'me', 'ג'), m('4', 'her', 'ד'), m('5', 'her', 'ה')], 'דנה'), 'דנה: ה', 'the newest of two');
  assert.equal(news([...thread, m('4', 'her', 'ד')], 'דנה'), '', 'one was deleted');
  const empty = chatNews('me');
  assert.equal(empty([], 'דנה'), '');
  assert.equal(empty([m('1', 'her', 'א')], 'דנה'), 'דנה: א', 'the first one ever');
  // The listener itself, one for all five chats: test/chats.test.mjs.
});

// ── Sign-up ─────────────────────────────────────────────────────────────────
test('sign-up: the address decides the place, the phone is asked only without it, and a refusal stops nobody', async () => {
  const reg = read('app/register.tsx');
  const place = cut(reg, "    let coords: Awaited<ReturnType<typeof signUpPlace>> = null;", '\n    }\n    // No map service answered', 'the place');
  const asks = place.slice(place.indexOf('device: async () => {'));
  assert.equal(place.split('requestForegroundPermissionsAsync').length, 2);
  assert.ok(asks.includes('requestForegroundPermissionsAsync') && asks.includes("return null;"));
  assert.match(place, /if \(!coords\) \{\s*setLoading\(false\);\s*return Alert\.alert\(t\.error, trNow\('regPlaceMissing'\)\);/);
  assert.doesNotMatch(reg, /locationRequiredTitle|locationFailedTitle/);
  // Run as it is: a town in the table needs neither the network nor the phone.
  const real = globalThis.fetch; let permission = 0;
  globalThis.fetch = async () => { throw new Error('offline'); };
  try {
    const at = await signUpPlace({ address: 'הרצל 5, חיפה', town: 'חיפה', listed: jobUtils.CITY_COORDS['חיפה'], device: async () => { permission += 1; return null; } });
    assert.deepEqual([at, permission], [{ lat: jobUtils.CITY_COORDS['חיפה'].lat, lng: jobUtils.CITY_COORDS['חיפה'].lng }, 0]);
    assert.equal(await signUpPlace({ address: 'xx', town: '', device: async () => { permission += 1; return null; } }), null, 'refused, and nothing found: it is said');
    assert.equal(permission, 1);
  } finally { globalThis.fetch = real; }
});

test('sign-up: a price only for what she offers, by name', () => {
  const reg = read('app/register.tsx');
  assert.match(reg, /const missing = unpricedService\(types, servicePricing\);\s*if \(missing\) return Alert\.alert\(t\.error, trNow\('priceMissingFor', \{ service: label\(missing\) \}\)\);/);
  assert.match(reg, /Object\.assign\(data, pricesToSave\(types, servicePricing\)\);/);
  assert.doesNotMatch(reg, /setPrice\(|Number\(price\)/);
});

// ── Labels on Android 15 ────────────────────────────────────────────────────
test('Android 15 breaks a line by the width React Native measured, in every language', async () => {
  const require = createRequire(import.meta.url);
  const plugin = require('../plugins/withSystemTypeface.js');
  const cfg = plugin({ name: 'x', slug: 'x' });
  const theme = { $: { name: 'AppTheme', parent: 'Theme.AppCompat.DayNight.NoActionBar' }, item: [{ $: { name: 'colorPrimary' }, _: '#fff' }] };
  const out = await cfg.mods.android.styles({ ...cfg, modResults: { resources: { style: [theme] } }, modRequest: { nextMod: async (c) => c } });
  const items = out.modResults.resources.style.find((x) => x.$.name === 'AppTheme').item.map((x) => [x.$.name, x._]);
  assert.deepEqual(items, [['colorPrimary', '#fff'], ['android:useBoundsForWidth', 'false']]);
});

// ── An approval ─────────────────────────────────────────────────────────────
// 24.12.2026: approved in the chat, the client got a push and nothing in the chat;
// approved on the card, a line. Both now, from everywhere, as on the website.
test('an approval: the push, and one line in the client\'s chat that rings nobody', async () => {
  const d = database();
  const told = [];
  const errors = [];
  let refuse = false;
  const store = { ...d.store, arrayUnion: (x) => [x], runTransaction: async (...a) => { if (refuse) throw new Error('refused'); return d.store.runTransaction(...a); } };
  const notify = async (e) => { told.push(e); };
  const me = { currentUser: { uid: 'p1' } };
  let block = 'none';
  const line = load('sendChatLine.ts', { 'firebase/firestore': store, './firebase': { db: {} }, './notify': { notify } });
  const { tellApproved } = load('tellApproved.ts', {
    './firebase': { auth: me }, './chatBlock': { blockWith: () => block }, './jobUtils': jobUtils, './logError': { logError: (w) => errors.push(w) }, './notify': { notify }, './sendChatLine': line, './trNow': { trNow: (k, v) => [k, v.date, v.time].join('|') },
  });
  const b = { id: 'b1', clientUid: 'c1', bookingDate: '2026-12-28', startTime: '10:00' };
  await tellApproved(b);
  const { docs } = d;
  const at = (p) => docs[p];
  const said = at('chats/c1_p1/messages/approved_b1');
  assert.deepEqual([said.text, said.fromUid], ['approvedMsg|28/12/2026|10:00', 'p1']);
  const thread = at('chats/c1_p1');
  assert.deepEqual([thread.lastMessage, thread.lastMessageAuto, thread.unreadBy, thread.participantNames], [said.text, said.createdAt, ['c1'], undefined]);
  assert.deepEqual(told, [{ event: 'booking_confirmed', bookingId: 'b1' }], 'and no "new message" beside it');
  // Told again (a press whose answer never came): the same line, not a second one.
  await tellApproved(b);
  assert.equal(Object.keys(docs).filter((p) => p.includes('/messages/')).length, 1);
  // Whatever becomes of it, she is not told that the approval failed.
  refuse = true;
  await tellApproved({ ...b, id: 'b2' });
  assert.deepEqual([errors, told.at(-1)], [['tellApproved'], { event: 'booking_confirmed', bookingId: 'b2' }]);
  refuse = false;
  await tellApproved({ id: 'b3' });
  await tellApproved(null);
  assert.equal(told.filter((e) => e.bookingId === 'b3').length, 1, 'no client on it: the push alone');
  // A block between the two of them (24.12.2026): the push alone too.
  block = 'other';
  await tellApproved({ ...b, id: 'b4' });
  assert.deepEqual([told.at(-1).bookingId, errors.length], ['b4', 1]);
  assert.equal(Object.keys(docs).filter((p) => p.includes('/messages/')).length, 1);
  // Every approval goes through it, and none sends its own.
  const [bookings, chat] = [read('app/profile.tsx'), read('app/messages.tsx')];
  for (const src of [bookings, chat]) {
    assert.match(src, /import \{ tellApproved \} from '\.\.\/lib\/tellApproved';/);
    assert.doesNotMatch(src, /booking_confirmed/);
  }
  assert.equal((chat.match(/tellApproved\(b\)/g) ?? []).length, 2, 'approved now, and approved by a press before');
  assert.ok((bookings.match(/tellApproved\(/g) ?? []).length >= 2);
});

test('the line an approval leaves in the chat: the date as people write it, not as it is stored', async () => {
  for (const lang of ['he', 'en', 'ru']) {
    const wrote = [];
    const { tellApproved } = load('tellApproved.ts', {
      './firebase': { auth: { currentUser: { uid: 'p' } } }, './chatBlock': { blockWith: () => 'none' }, './jobUtils': jobUtils, './logError': { logError: (at, err) => assert.fail(`${at}: ${err}`) },
      './notify': { notify() {} }, './sendChatLine': { sendChatLine: async (x) => { wrote.push(x); } },
      './trNow': { trNow: (k, put) => Object.entries(put).reduce((t, [n, v]) => t.replace(`{${n}}`, v), translations[lang][k]) },
    });
    await tellApproved({ id: 'b1', clientUid: 'c', bookingDate: '2026-12-29', startTime: '10:00' });
    assert.equal(wrote.length, 1);
    assert.match(wrote[0].text, /29\/12\/2026 10:00/, lang);
    assert.doesNotMatch(wrote[0].text, /\d{4}-\d{2}-\d{2}/, lang);
  }
});

test('an address with no house number is not saved from the profile, and a report opens no mail program', async () => {
  const src = read('app/profile.tsx');
  const add = async (typed) => {
    const log = [];
    const js = ts.transpileModule(cut(src, 'const handleAddAddr = async () => {', '\n  };\n', 'adding an address'), { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext } }).outputText;
    await new Function('newAddrInput', 'Alert', 't', 'savedAddrs', 'setNewAddrInput', 'upsertAddress', 'addrNotSaved', 'loadAddrs', `${js}\nreturn handleAddAddr();`)(
      typed, { alert: (_t, m) => { log.push(m); } }, translations.he, [], () => {}, async (a) => { log.push(['saved', a]); return true; }, () => {}, async () => {},
    );
    return log;
  };
  assert.deepEqual(await add('הרצל חיפה'), [translations.he.addressNoNumber]);
  assert.deepEqual(await add('הרצל 5, חיפה'), [['saved', 'הרצל 5, חיפה']]);
  const report = cut(src, 'const handleSendReport = async () => {', '\n  };\n', 'the report');
  assert.match(report, /report_filed/);
  assert.doesNotMatch(report, /mailto|openURL/);
});

test('the steppers of an hour: − and + say what they do, and the new value is said', () => {
  const seen = (tree) => {
    const all = [...elements(tree)];
    return [all.filter((e) => e.props.onPress).map((e) => [e.props.accessibilityRole, e.props.accessibilityLabel]), all.filter((e) => e.props.accessibilityLiveRegion === 'polite').length];
  };
  const env = { T: 'T', View: 'View', TouchableOpacity: 'TouchableOpacity', trNow: (k) => k, useAppColors: () => ({}) };
  const right = [[['button', 'a11yDecrease'], ['button', 'a11yIncrease']], 1];
  const inDiary = screenPart(cut(read('app/diary.tsx'), 'function Stepper(', '\n}\n', 'the stepper'), 'Stepper', env);
  assert.deepEqual(seen(inDiary({ C: {}, value: '08:00', onMinus() {}, onPlus() {} })), right);
  const atHome = screenPart(cut(read('app/home.tsx'), 'function SpinnerPicker(', '\n}\n', 'the picker'), 'SpinnerPicker', env);
  for (const compact of [true, false]) assert.deepEqual(seen(atHome({ value: 8, onChange() {}, values: [7, 8, 9], compact })), right, String(compact));
  const profile = read('app/profile.tsx');
  assert.equal(profile.split('<T accessibilityLiveRegion="polite" style={s.hourVal}>').length, 3, 'the hours of a working day');
});

test('the accessibility window: every switch and size has a name, it holds the reader and lets him out', () => {
  const set = [];
  const window_ = (o = {}) => loadLib('lib/AccessibilityModal.tsx', {
    react: { __esModule: true, default: {} }, 'react-native': parts({ StyleSheet: { create: (x) => x } }), 'react-native-safe-area-context': { useSafeAreaInsets: () => ({ bottom: 0 }) },
    './LanguageContext': { T: 'T', HC: {}, useLanguage: () => ({ t: translations.he, flipSide: false, setFlipSide: (v) => set.push(['flip', v]), textScale: 1, setTextScale: (v) => set.push(['size', v]), highContrast: false, setHighContrast: (v) => set.push(['contrast', v]), ...o }) },
    './buttonStyles': { BTN: {}, BTN_SM: {} }, './textColors': textColors, './accessibilityStatement': accessibilityStatement, './trNow': { trLang: () => 'he' },
  }).default({ visible: true, onClose: () => set.push(['closed']) });
  const all = [...elements(window_())];
  const said = (role) => all.filter((e) => e.props.accessibilityRole === role).map((e) => e.props.accessibilityLabel);
  assert.deepEqual(said('switch'), ['מצב שמאלי — הפוך צד', translations.he.highContrastLabel]);
  assert.deepEqual(said('radio'), [100, 115, 130].map((n) => `${translations.he.textSizeLabel} ${n}%`));
  assert.equal(said('button').length, 1, 'the way out');
  const pressable = all.filter((e) => e.props.onPress);
  assert.deepEqual(pressable.filter((e) => e.props.accessibilityRole === undefined).map((e) => e.props.accessible), [false], 'the dimmed screen is no nameless button');
  const sheet = all.find((e) => e.props.accessibilityViewIsModal);
  sheet.props.onAccessibilityEscape();
  all.find((e) => e.props.accessibilityLabel === translations.he.highContrastLabel).props.onPress();
  assert.deepEqual(set, [['closed'], ['contrast', true]]);
  // Its switches are lines of the window and not components of its own, which were new with every drawing.
  assert.ok(!all.some((e) => typeof e.type === 'function'));
});

test('large text: grown once and everywhere, by T alone', () => {
  for (const f of ['app/home.tsx', 'app/register.tsx', 'lib/AccessibilityModal.tsx']) {
    const src = read(f);
    assert.doesNotMatch(src, /fontSize: (fs\(|[^,}]*\* textScale)/, `${f}: T multiplies by itself`);
    assert.doesNotMatch(src, /<Text[ >]|PlainText as Text/, `${f}: a text that does not grow`);
  }
  // A line of a fixed height does not grow with T: it has to be told.
  const news = cut(read('app/home.tsx'), 'visible={shownWindow === \'confirmed\'}', 'RebookOffer', 'the two windows');
  assert.ok([...news.matchAll(/lineHeight: ([^,}]+)/g)].length >= 4);
  assert.doesNotMatch(news, /lineHeight: \d+\b(?! \* textScale)/);
  assert.equal(news.split('<ScrollView style={[NEWS_SHEET(C), ').length, 4, 'longer than the screen: they scroll');
});
