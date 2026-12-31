// A sign-up cut in the middle, and the profile form of a provider (review of
// 24.12.2026): the screens' own lines, run on stand-ins. Nothing goes out.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';
import { cut } from './miniReact.mjs';
import { loadLib } from './drawn.mjs';
import * as town from '../.tsbuild/townLookup.mjs';
import * as townName from '../.tsbuild/townName.mjs';
import * as price from '../.tsbuild/providerPrice.mjs';
import * as validate from '../.tsbuild/validate.mjs';
import * as homeTownLib from '../.tsbuild/homeTown.mjs';
import * as edit from '../.tsbuild/profileEdit.mjs';
import * as line from '../.tsbuild/addressLine.mjs';
import * as payForm from '../.tsbuild/payForm.mjs';
import { cityFromAddress } from '../.tsbuild/cityFromAddress.mjs';
import { CITY_COORDS } from '../.tsbuild/jobUtils.mjs';
import { notSavedText } from '../.tsbuild/statusChange.mjs';
import { within } from '../.tsbuild/within.mjs';
import { shapeCleaner } from '../.tsbuild/docShape.mjs';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const DELETE = { deleted: true };
const NEVER = new Promise(() => {});

/** A screen's function, on `env`: a setter that is not there does nothing, any other missing name fails. */
function screenFn(src, name, env) {
  const js = ts.transpileModule(`${src}\nreturn ${name};`, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext } })
    .outputText.replace(/\bimport\(/g, 'imported(');
  const names = new Proxy(env, {
    has: (o, k) => typeof k === 'string' && (k in o || !(k in globalThis)),
    get: (o, k) => {
      if (typeof k !== 'string') return undefined;
      if (k in o) return o[k];
      if (/^set[A-Z]/.test(k)) return () => {};
      throw new Error(`the screen uses ${k}`);
    },
  });
  return new Function('names', `with (names) { ${js} }`)(names);
}
const said = () => { const alerts = []; return { alerts, Alert: { alert: (...a) => { alerts.push(a); } } }; };
const words = new Proxy({ types: {}, cities: {} }, { get: (o, k) => (k in o ? o[k] : `t.${String(k)}`) });

// ── The phone's own map ─────────────────────────────────────────────────────
/** lib/phonePlace on a phone whose map answers `hit`, and calls that point `there`. */
const phoneMap = (hit, there) => {
  const src = read('lib/phonePlace.ts');
  const js = ts.transpileModule(src, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS } }).outputText
    .replace(/Promise\.resolve\(\)\.then\(\(\) => __importStar\(require\('expo-location'\)\)\)/, 'require("expo-location")');
  const has = {
    'expo-location': { geocodeAsync: async () => (hit ? [{ latitude: hit.lat, longitude: hit.lng }] : []), reverseGeocodeAsync: async () => (there ? [there] : []) },
    'firebase/firestore': { deleteField: () => DELETE }, './jobUtils': { CITY_COORDS }, './townLookup': town, './townName': townName,
  };
  const mod = { exports: {} };
  new Function('require', 'module', 'exports', js)((m) => { assert.ok(m in has, m); return has[m]; }, mod, mod.exports);
  return mod.exports;
};
test('the phone\'s own map is taken only for a place in the town she wrote', async () => {
  const NES = { lat: 31.93, lng: 34.79 };
  // "הרצל 5, מושב כרמיה" was answered with a Herzl 5 in Ness Ziona, and saved.
  assert.equal(await phoneMap(NES, { city: 'נס ציונה' }).phonePlace('הרצל 5, מושב כרמיה', 'מושב כרמיה'), null);
  assert.equal(await phoneMap(NES, null).phonePlace('הרצל 5, מושב כרמיה', 'מושב כרמיה'), null, 'nothing says where that is');
  const K = { lat: 31.6, lng: 34.54 };
  assert.deepEqual(await phoneMap(K, { city: 'כרמיה' }).phonePlace('משק 14, מושב כרמיה', 'מושב כרמיה'), K);
  // A town of ours: by the distance.
  assert.equal(await phoneMap(NES, { city: 'חיפה' }).phonePlace('הרצל 5, חיפה', 'חיפה'), null);
  assert.deepEqual(await phoneMap({ lat: 32.8, lng: 34.99 }, null).phonePlace('הרצל 5, חיפה', 'חיפה'), { lat: 32.8, lng: 34.99 });
  assert.equal(await phoneMap(null).phonePlace('הרצל 5, חיפה', 'חיפה'), null);
  assert.equal(await phoneMap(K, { city: 'כרמיה' }).phonePlace('הרצל 5', ''), null, 'no town known: nothing to hold it against');
});

test('a provider with an address and no position is moved on the map only within her own town, and saved only there', async () => {
  const lines = cut(read('app/home.tsx'), '      snap.docs.forEach(async d => {', '\n      });\n', 'the look for her street');
  const js = ts.transpile(lines, { target: ts.ScriptTarget.ES2022 });
  const run = async (hit, doc, there = null) => {
    const saved = [], moved = [], went = [];
    const docs = [{ id: 'me', data: () => doc }];
    const has = { snap: { docs }, shapeCleaner, _geocodedCleaners: new Set(), Location: { geocodeAsync: async () => [{ latitude: hit.lat, longitude: hit.lng }] }, phonePlace: phoneMap(hit, there).phonePlace, cityFromAddress, CITY_COORDS,
      setRealCleaners: (f) => moved.push(f([{ id: 'me' }, { id: 'other' }])[0]), myUid: 'me', updateDoc: async (_, d) => saved.push(d), doc: () => null, db: null, publicCoord: (x) => Math.round(x * 100) / 100, logError: (...a) => went.push(a) };
    new Function(...Object.keys(has), js)(...Object.values(has));
    await new Promise((r) => setTimeout(r, 5));
    assert.deepEqual(went, []);
    return [moved.map((c) => [c.lat, c.lng]), saved];
  };
  const NES = { lat: 31.9293, lng: 34.7987 }, HARISH = CITY_COORDS['חריש'];
  // The phone gives the first "הרצל 5" there is, and that is in Ness Ziona.
  assert.deepEqual(await run(NES, { cleanerAddress: 'הרצל 5, חריש' }), [[], []]);
  assert.deepEqual(await run(NES, { cleanerAddress: 'הרצל 5', city: 'חריש' }), [[], []]);
  assert.deepEqual(await run(NES, { cleanerAddress: 'הרצל 5' }), [[], []], 'no town known: nothing to hold it against');
  assert.deepEqual(await run(NES, { cleanerAddress: 'הרצל 5', city: { a: 1 } }), [[], []], 'nor a planted one');
  const near = { lat: HARISH.lat + 0.01, lng: HARISH.lng };
  assert.deepEqual(await run(near, { cleanerAddress: 'הרצל 5, חריש' }), [[[near.lat, near.lng]], [{ lat: Math.round(near.lat * 100) / 100, lng: Math.round(near.lng * 100) / 100 }]]);
});

// ── The profile form of a provider ──────────────────────────────────────────
const p = read('app/profile.tsx');
const SAVE = `${cut(p, 'const editNow = (cleanerAddress: string): EditForm => ({', '\n  });\n', 'the form as it is')}
${cut(p, 'const saveEditProfile = async () => {', '\n  };\n', 'saving the form')}`;
const CLOSE = `${cut(p, 'const editNow = (cleanerAddress: string): EditForm => ({', '\n  });\n', 'the form as it is')}
${cut(p, 'const editUnsaved = (): boolean => {', '\n  };\n', 'is there something to lose')}
${cut(p, 'const closeEdit = () => {', '\n  };\n', 'the way out')}`;
const REG = 'ניקיון רגיל'; const WIN = 'חלונות'; const WASH = 'שטיפת רכב';

/** The form opened on the profile `d` and changed by `now`: what the screen's lines stand on. */
function formOn(d, now = {}, { claim = async () => true, phone = null } = {}) {
  const base = { name: 'דנה', phone: '0501234567', city: 'חיפה', street: '', floor: '', apt: '', isPrivate: false, bio: 'שלום', types: [REG], payment: ['cash'], workAreas: [], languages: [], bringSupplies: false, isMobile: true, experience: '', maxDistance: '20', cleanerAddress: 'הרצל 5, חיפה' };
  const form = { ...base, ...Object.fromEntries(Object.entries(d).filter(([k]) => k in base)) };
  const prices = price.openedPrices(d, form.types);
  const f = { ...form, prices, ...now };
  const { alerts, Alert } = said();
  const wrote = [];
  const env = {
    Alert, t: words, trNow: (k, v) => `${k}${v ? JSON.stringify(v) : ''}`, lang: 'he', uid: 'k1', db: {}, isCleaner: true,
    editOpenedRef: { current: { fields: edit.editFields(form, true), phone: form.phone, city: form.city, types: form.types, prices, at: { lat: d.lat, lng: d.lng }, unsure: d.placeUnsure } },
    loadedAddressRef: { current: form.cleanerAddress.trim() }, homeTownField: '', payForm: {}, payOpened: {}, payDraft: {},
    editName: f.name, editPhone: f.phone, editCity: f.city, editStreet: f.street, editFloor: f.floor, editApt: f.apt, editAddrPrivate: f.isPrivate, editBio: f.bio,
    editTypes: f.types, editPayment: f.payment, editWorkAreas: [], editLanguages: [], editBringSupplies: f.bringSupplies, editIsMobile: f.isMobile,
    editExperience: '', editMaxDistance: f.maxDistance, editCleanerAddress: f.cleanerAddress, editServicePricing: f.prices, townToSave: () => f.city,
    normalizeLanguages: (x) => x, normalizePhone: (x) => x, SAVE_WAIT_MS: 60, within, CITY_COORDS, cityFromAddress, ...homeTownLib, ...edit, ...price, changedPayFields: () => [], ...townName,
    ...phoneMap(phone?.hit, phone?.there), claimPhone: claim, releasePhone: async () => {}, logError: () => {}, firstError: (...x) => x.find(Boolean) || null,
    writeBatch: () => ({ commit: async () => {} }), batchProfile: (_b, _u, data) => wrote.push(data), showEditPay: () => {},
    sayNotSaved: (err, other) => Alert.alert('', notSavedText(err) || other),
  };
  return { env, alerts, wrote };
}
/** …and saved. `maps`: what the two services answer. */
async function saveForm(d, now = {}, { maps = null, real: checks = {}, ...more } = {}) {
  const { env, alerts, wrote } = formOn(d, now, more);
  for (const v of ['validateName', 'validatePhone', 'validateDistance', 'validateExperience', 'validatePrice', 'validateBio', 'validateCity']) env[v] = () => null;
  Object.assign(env, checks);
  const real = globalThis.fetch;
  globalThis.fetch = async () => { if (!maps) throw new Error('down'); return { ok: true, json: async () => maps }; };
  try { await screenFn(SAVE, 'saveEditProfile', env)(); } finally { globalThis.fetch = real; }
  return { wrote: wrote[0] ?? null, alerts };
}
const HERS = { price: 80, servicePricing: { [REG]: 80 }, types: [WIN], lat: 32.81, lng: 34.99 };

test('another service is added: the price of the one she does already stays (review 24.12.2026)', async () => {
  const opened = price.openedPrices(HERS, [WIN]);
  const { wrote, alerts } = await saveForm(HERS, { types: [WIN, WASH], prices: { ...opened, [WASH]: '200' } });
  assert.deepEqual([wrote.price, wrote.servicePricing], [80, { [WIN]: 80, [WASH]: 200 }]);
  assert.match(alerts.at(-1)[1], /profileUpdateSuccess/);
  // The form really opens on them, and nobody touched it: nothing is written.
  assert.match(cut(p, 'const openEditProfile = async', '\n  };\n', 'the opening'), /const spStr = openedPrices\(d, form\.types\);/);
  assert.equal((await saveForm(HERS)).wrote, null);
  // Emptied, and the service left on: said by its name, and nothing is saved.
  const both = { price: 80, servicePricing: { [REG]: 80, [WIN]: 120 }, types: [REG, WIN], lat: 32.81, lng: 34.99 };
  const empty = await saveForm(both, { prices: { [REG]: '', [WIN]: '120' } });
  assert.equal(empty.wrote, null);
  assert.deepEqual(empty.alerts, [['t.error', `priceMissingFor${JSON.stringify({ service: REG })}`]]);
});

// The lowest price an hour is ₪36 since 25.12.2026; before it was ₪30.
test('a price below ₪36 stays as it is stored, and is asked for again, by its name, when the prices are saved', async () => {
  const old = { price: 80, servicePricing: { [REG]: 80, [WIN]: 30 }, types: [REG, WIN], lat: 32.81, lng: 34.99 };
  const real = { validatePrice: validate.validatePrice };
  // Another field: nothing is asked, and no price is written.
  assert.deepEqual((await saveForm(old, { bio: 'חדש' }, { real })).wrote, { bio: 'חדש' });
  // A price, of that service or of another: 36 or more, and nothing is written until then.
  for (const prices of [{ [REG]: '90', [WIN]: '30' }, { [REG]: '80', [WIN]: '35' }]) {
    const r = await saveForm(old, { prices }, { real });
    assert.deepEqual(r, { wrote: null, alerts: [['t.error', `${WIN}: מחיר לשעה חייב להיות בין ₪36 ל-₪500`]] });
  }
  const { wrote } = await saveForm(old, { prices: { [REG]: '90', [WIN]: '36' } }, { real });
  assert.deepEqual([wrote.price, wrote.servicePricing], [90, { [REG]: 90, [WIN]: 36 }]);
  // One from before there was an upper limit is no bar to another, as it was.
  const high = await saveForm({ ...old, servicePricing: { [REG]: 80, [WIN]: 600 } }, { prices: { [REG]: '90', [WIN]: '600' } }, { real });
  assert.deepEqual(high.wrote.servicePricing, { [REG]: 90, [WIN]: 600 });
  // And at sign-up.
  assert.equal(validate.validatePrice('35'), 'מחיר לשעה חייב להיות בין ₪36 ל-₪500'); assert.equal(validate.validatePrice('36'), null);
});

// Not asked any more (25.12.2026). What was given before stays where it is kept.
test('age and citizenship are in no form, and a save writes neither', async () => {
  const kept = { ...HERS, age: 34, citizenship: 'ישראלית' };
  assert.deepEqual((await saveForm(kept, { bio: 'חדש' })).wrote, { bio: 'חדש' });
  const all = edit.editFields({ name: 'דנה', phone: '0501234567', city: 'חיפה', street: '', floor: '', apt: '', isPrivate: false, bio: '', types: [], payment: [], workAreas: [], languages: [], bringSupplies: false, isMobile: true, experience: '', maxDistance: '', cleanerAddress: '' }, true);
  for (const k of ['age', 'citizenship']) assert.ok(!(k in all), k);
  // Nor is there a field of either on the two screens, and the box "above 18" stays.
  for (const f of ['app/register.tsx', 'app/profile.tsx']) assert.doesNotMatch(read(f), /citizenship|t\.age(Label|Placeholder)|cleanerAge|editAge|אזרחות/i, f);
  assert.match(read('app/register.tsx'), /const canRegister = termsOk && ageOk && privacyOk/);
});

test('the form is not saved with every service, or every way to be paid, taken off', async () => {
  assert.deepEqual(await saveForm(HERS, { types: [] }), { wrote: null, alerts: [['t.error', 't.regErrTypes']] });
  assert.deepEqual(await saveForm(HERS, { payment: [] }), { wrote: null, alerts: [['t.error', 't.regErrPayment']] });
  // One that opened with neither still saves another field.
  const none = await saveForm({ ...HERS, types: [], payment: [], servicePricing: {} }, { bio: 'חדש' });
  assert.deepEqual(none.wrote, { bio: 'חדש' });
});

// 31.12.2026: with another street the old floor and flat are emptied, and it was saved without them and nothing said.
test('a client who changed his address in the profile is asked for what is missing of it; an old one he did not touch, or emptied, stops no save', async () => {
  const save = async (d, now) => {
    const { env, alerts, wrote } = formOn({ cleanerAddress: '', ...d }, now);
    const form = { ...edit.editFields({ name: 'דנה', phone: '0501234567', city: 'חיפה', street: '', floor: '', apt: '', isPrivate: false, ...d }, false) };
    const at = { street: env.editStreet, city: env.editCity, floor: env.editFloor, apt: env.editApt, isPrivate: env.editAddrPrivate };
    for (const v of ['validateName', 'validatePhone', 'validateDistance']) env[v] = () => null;
    await screenFn(SAVE, 'saveEditProfile', { ...env, ...line, isCleaner: false, editOpenedRef: { current: { ...env.editOpenedRef.current, fields: form } }, settleHome: () => line.addressLeft(at, { ...at, ...d }).at, upsertAddress: async () => {}, loadAddrs: async () => {} })();
    return [wrote[0] ?? null, alerts.map(([, m]) => m)];
  };
  const flat = { city: 'חיפה', street: 'הרצל 5', floor: '2', apt: '3' };
  for (const [now, says] of [[{ street: 'ביאליק 3', floor: '', apt: '' }, 'fillFloorRequired'], [{ street: 'ביאליק 3', floor: '4', apt: '' }, 'fillAptRequired'], [{ street: 'ביאליק' }, 'addressNoNumber'], [{ city: '' }, 'addressNeedsCity'], [{ street: '' }, 'fillStreetRequired'], [{ city: 'נהלל' }, 'fillFloorRequired']]) {
    assert.deepEqual(await save(flat, now), [null, [says]], says);
  }
  assert.equal((await save(flat, { street: 'ביאליק 3', floor: '4', apt: '9' }))[0].address, 'ביאליק 3, חיפה, קומה 4, דירה 9');
  assert.equal((await save(flat, { street: 'ביאליק 3', floor: '', apt: '', isPrivate: true }))[0].address, 'ביאליק 3, חיפה, בית פרטי');
  // Not whole, and from before: his name is saved.
  assert.deepEqual((await save({ street: 'הרצל' }, { name: 'דני' }))[0], { name: 'דני' });
  assert.equal((await save({ street: 'הרצל' }, { street: '', city: '' }))[0].city, '');
});

// Closing lost all of it without a word (24.12.2026).
test('leaving the profile\'s form with something not saved asks first; with nothing changed it just closes', () => {
  const leave = (now = {}, over = {}, press = null) => {
    const { env, alerts } = formOn(HERS, now);
    let shut = 0;
    screenFn(CLOSE, 'closeEdit', { ...env, ...payForm, payForm: payForm.payFormOf({}), payOpened: payForm.payFormOf({}), editSaving: false, setEditOpen: (v) => { assert.equal(v, false); shut += 1; }, ...over })();
    if (press) alerts[0][2].find((b) => b.text === press).onPress?.();
    return [shut, alerts.length];
  };
  assert.deepEqual(leave(), [1, 0], 'nothing was touched');
  assert.deepEqual(leave({ name: ' דנה ' }), [1, 0], 'a space is not a change');
  const prices = price.openedPrices(HERS, [WIN]);
  for (const now of [{ name: 'דנה לוי' }, { phone: '0509999999' }, { bio: '' }, { cleanerAddress: 'הרצל 7, חיפה' }, { maxDistance: '40' }, { bringSupplies: true }, { payment: ['cash', 'bit'] }, { types: [WIN, WASH], prices: { ...prices, [WASH]: '200' } }, { prices: { ...prices, [WIN]: '95' } }]) {
    assert.deepEqual(leave(now), [0, 1], JSON.stringify(now));
  }
  assert.deepEqual(leave({ payment: ['bit'] }, { payOpened: { ...payForm.payFormOf({}) }, payForm: { ...payForm.payFormOf({}), bitPhone: '0501234567' } }), [0, 1], 'where the money goes');
  assert.deepEqual(leave({ name: 'x' }, {}, 'stayBtn'), [0, 1]);
  assert.deepEqual(leave({ name: 'x' }, {}, 'leaveBtn'), [1, 1]);
  assert.deepEqual(leave({ name: 'x' }, { editSaving: true }), [0, 0], 'while it is being saved');
  // Its button, Android's Back and the pull down on an iPhone: one way out.
  const modal = p.slice(p.indexOf('<AppWindow visible={editOpen}')).split('\n').slice(0, 9).join('\n');
  assert.match(modal, /^<AppWindow visible=\{editOpen\} onRequestClose=\{closeEdit\} /);
  assert.match(modal, /<HeaderButton label=\{trNow\('closeBtn'\)\} onPress=\{closeEdit\} \/>/);
});

test('leaving the sign-up with something filled in asks first, by every way out, and never after it went through', () => {
  const src = read('app/register.tsx');
  const lines = cut(src, 'const navigation = useNavigation();', '\n  });\n', 'the way out of the sign-up');
  const empty = { name: '', email: '', password: '', phone: '', city: '', clientFloor: '', clientApt: '', bio: '', cleanerAddress: '', homeTownField: '', servicePricing: {}, photoB64: '', types: [], payment: [], availability: { sun: { active: false }, mon: { active: false } } };
  const screen = (now = {}, { held = false, user = null } = {}) => {
    const { alerts, Alert } = said();
    const got = { alerts, went: [] };
    screenFn(`const run = () => {\n${lines}\n};`, 'run', {
      ...empty, ...now, DAY_KEYS: ['sun', 'mon'], Alert, trNow: (k) => k, auth: { currentUser: user }, useSignUpHeld: () => held,
      useNavigation: () => ({ dispatch: (a) => got.went.push(a) }), usePreventRemove: (on, ask) => { got.on = on; got.ask = ask; },
    })();
    return got;
  };
  assert.equal(screen().on, false, 'nothing was filled in');
  assert.equal(screen({ name: '  ' }).on, false);
  for (const now of [{ name: 'דנה' }, { password: 'x' }, { city: 'חיפה' }, { photoB64: 'data:' }, { types: [REG] }, { payment: ['bit'] }, { servicePricing: { [REG]: '80' } }, { availability: { sun: { active: true }, mon: { active: false } } }]) assert.equal(screen(now).on, true, JSON.stringify(now));
  assert.equal(screen({ name: 'דנה' }, { user: {}, held: true }).on, true, 'the account is made, its profile is not yet');
  assert.equal(screen({ name: 'דנה' }, { user: {} }).on, false, 'signed up: the form goes away by itself');
  const s = screen({ name: 'דנה' });
  s.ask({ data: { action: 'BACK' } });
  assert.deepEqual([s.alerts[0][0], s.alerts[0][2].map((b) => b.text), s.went], ['leaveAsk', ['stayBtn', 'leaveBtn'], []]);
  s.alerts[0][2][0].onPress?.(); assert.deepEqual(s.went, []);
  s.alerts[0][2][1].onPress(); assert.deepEqual(s.went, ['BACK']);
  // The router's own hook: it holds the iPhone's swipe as well, which a press on Back alone would not.
  assert.match(src, /import \{ usePreventRemove \} from 'expo-router\/react-navigation';/);
});

const VILLAGE = { city: 'מושב כרמיה', cleanerAddress: 'משק 12, מושב כרמיה', lat: 31.6, lng: 34.54, price: 80, servicePricing: { [REG]: 80 } };
test('a house number put right in a village the maps do not know keeps her place', async () => {
  const { wrote, alerts } = await saveForm(VILLAGE, { cleanerAddress: 'משק 14, מושב כרמיה' }, { maps: { features: [] } });
  assert.equal(wrote.cleanerAddress, 'משק 14, מושב כרמיה');
  assert.ok(!('lat' in wrote) && !('lng' in wrote), 'the place was taken away, and the account locked');
  assert.match(alerts.at(-1)[1], /placeNotFound/);
  // Another town the maps do not know either: the old place is not hers.
  const moved = await saveForm(VILLAGE, { cleanerAddress: 'משק 3, מושב נהלל' }, { maps: { features: [] } });
  assert.deepEqual([moved.wrote.lat, moved.wrote.lng], [DELETE, DELETE]);
});

test('she moved while no map answered: said, marked, and looked for again', async () => {
  const HAIFA = { price: 80, servicePricing: { [REG]: 80 }, lat: 32.81, lng: 34.99 };
  const { wrote, alerts } = await saveForm(HAIFA, { cleanerAddress: 'משק 14, מושב כרמיה' });
  assert.equal(wrote.city, 'מושב כרמיה'); assert.equal(wrote.placeUnsure, 'moved'); assert.ok(!('lat' in wrote));
  assert.match(alerts.at(-1)[1], /placeNotChecked/);
  // The next save, of the text about her alone: the maps answer now.
  const there = { features: [{ properties: { countrycode: 'IL', osm_key: 'place', osm_value: 'village' }, geometry: { coordinates: [34.54, 31.6] } }] };
  const next = await saveForm({ ...HAIFA, city: 'מושב כרמיה', cleanerAddress: 'משק 14, מושב כרמיה', placeUnsure: 'moved' }, { bio: 'חדש' }, { maps: there });
  assert.deepEqual([next.wrote.lat, next.wrote.lng, next.wrote.placeUnsure], [31.6, 34.54, DELETE]);
  // It is her own alone, beside her address.
  assert.match(read('lib/profileSplit.ts'), /const ALWAYS_PRIVATE = \[[\s\S]*?'placeUnsure',[\s\S]*?\];/);
});

test('and when her profile is opened', async () => {
  const AGAIN = cut(p, 'const checkPlaceAgain = async', '\n  };\n', 'looking again');
  const run = async (d, now, answer) => {
    const wrote = []; const { alerts, Alert } = said();
    const env = {
      uid: 'k1', PLACE_LOOKED: new Set(), homeTown: homeTownLib.homeTown, CITY_COORDS, db: {}, Alert, t: words, trNow: (k) => k, logError: assert.fail, within, SAVE_WAIT_MS: 60,
      providerPlace: async (q) => { assert.equal(q.moved, false); return answer; }, PLACE_SAY: { '': '', none: 'placeNotFound' }, townShown: (x) => x,
      ownProfileFromServer: async () => now, writeBatch: () => ({ commit: async () => {} }), batchProfile: (_b, u, data, role, how) => wrote.push([u, data, role, how]),
    };
    await screenFn(AGAIN, 'checkPlaceAgain', env)(d);
    return { wrote, alerts, looked: env.PLACE_LOOKED.size };
  };
  const d = { cleanerAddress: 'משק 14, מושב כרמיה', city: 'מושב כרמיה', placeUnsure: 'device' };
  const found = { fields: { lat: 31.6, lng: 34.54, placeUnsure: DELETE }, say: '' };
  assert.deepEqual((await run(d, d, found)).wrote, [['k1', found.fields, 'cleaner', 'update']]);
  assert.deepEqual(await run({ ...d, placeUnsure: undefined }, d, found), { wrote: [], alerts: [], looked: 0 }, 'no mark: nothing is looked for');
  assert.deepEqual((await run(d, { ...d, cleanerAddress: 'הרצל 5, חיפה' }, found)).wrote, [], 'she saved another address meanwhile');
  assert.deepEqual(await run(d, d, { fields: {}, say: '' }), { wrote: [], alerts: [], looked: 0 }, 'still no answer: the next opening asks again');
  assert.match(p, /if \(bothHalves && d\.role === 'cleaner'\) void checkPlaceAgain\(d\);/);
});

test('a phone number alone never changes the town, and "taken" is said only when it is', async () => {
  const at = { lat: 32.81, lng: 34.99, price: 80, servicePricing: { [REG]: 80 } };
  for (const cleanerAddress of ['רקפת', 'נווה שאנן', 'הדר הכרמל']) {
    const { wrote } = await saveForm({ ...at, city: 'חיפה', cleanerAddress }, { phone: '0509999999' });
    assert.deepEqual(wrote, { phone: '0509999999' }, cleanerAddress);
  }
  // One that names its town for certain still puts a wrong one right.
  assert.equal((await saveForm({ ...at, city: 'רקפת', cleanerAddress: 'רקפת 27, חיפה' }, { phone: '0509999999' })).wrote.city, 'חיפה');
  const other = { phone: '0509999999' };
  assert.deepEqual((await saveForm(at, other, { claim: async () => false })).alerts, [['t.error', 't.vErrPhoneTaken']]);
  const lost = Object.assign(new Error('x'), { code: 'unavailable' });
  for (const claim of [async () => { throw lost; }, () => NEVER]) {
    const { wrote, alerts } = await saveForm(at, other, { claim });
    assert.equal(wrote, null);
    assert.deepEqual(alerts, [['', 'stNoNet']], 'not "registered to somebody else"');
  }
});

test('holding a number: a refusal is another\'s, no answer is neither', async () => {
  const { claimPhone } = loadLib('lib/accountChecks.ts', {
    'firebase/firestore': { doc: () => ({}), runTransaction: async (_db, fn) => fn(tx), getDoc: async () => tx.get(), setDoc: async () => tx.set(), deleteDoc: async () => {}, getDocs: async () => ({ docs: [] }), query: () => {}, collection: () => {}, where: () => {}, limit: () => {} },
    './firebase': { db: {} }, './validate': { normalizePhone: (x) => x }, './logger': { logError: () => {} },
  });
  let tx = { get: async () => { throw Object.assign(new Error('no'), { code: 'permission-denied' }); }, set: () => {} };
  assert.equal(await claimPhone('0501234567', 'k1'), false);
  tx = { get: async () => { throw Object.assign(new Error('off'), { code: 'unavailable' }); }, set: () => {} };
  await assert.rejects(claimPhone('0501234567', 'k1'), /off/);
});

// ── A sign-up cut in the middle ─────────────────────────────────────────────
const reg = read('app/register.tsx');
const SIGN_UP = cut(reg, 'const handleRegister = async () => {', '\n  };\n', 'the sign-up');

/** The form, on a server that has `accounts` (email → password) and `profiles`. */
function form(server, over = {}) {
  const { alerts, Alert } = said();
  const auth = { currentUser: null };
  const steps = [];
  const held = [];
  const kept = {};
  const orders = [];
  const env = {
    Alert, auth, db: {}, t: words, trNow: (k) => k, lang: 'he', role: 'client', name: 'דנה', email: 'D@x.co', password: '12345678', phone: '0501234567', termsOk: true, ageOk: true, privacyOk: true,
    city: 'הרצל 5, חיפה', isPrivateHouse: true, clientFloor: '', clientApt: '', prefLang: 'he', addrGap: '', photoB64: '', types: [], servicePricing: {}, home: { address: '', town: '', gap: '' },
    signUpPlace: async () => ({ lat: 32.8, lng: 35 }), phonePlace: async () => null, devicePosition: async () => null, normalizePhone: (x) => x, console: { error: () => {} }, logError: () => {},
    CITY_COORDS, cityFromAddress, unpricedService: price.unpricedService, pricesToSave: price.pricesToSave, validatePrice: () => null, DAY_KEYS: [], availability: {}, clearIntent: () => { orders.push('gone'); }, signUpMade: (uid) => { orders.push(`${uid}, ${steps.includes('mail') ? 'after' : 'before'} the mail`); },
    firstError: () => null, validateName: () => null, validateEmail: () => null, validatePassword: () => null, validatePhone: () => null, validateDistance: () => null,
    madeHere: { current: null }, holdForSignUp: (on) => held.push(on), SAVE_WAIT_MS: 40, within, notSavedText,
    createUserWithEmailAndPassword: async (a, email, password) => {
      const e = email.toLowerCase();
      if (server.accounts[e]) throw Object.assign(new Error('used'), { code: 'auth/email-already-in-use' });
      server.accounts[e] = password; steps.push('create');
      a.currentUser = { uid: e, email: e };
      return { user: a.currentUser };
    },
    signInWithEmailAndPassword: async (a, email, password) => {
      const e = email.toLowerCase();
      if (server.offline) throw Object.assign(new Error('net'), { code: 'auth/network-request-failed' });
      if (server.accounts[e] !== password) throw Object.assign(new Error('bad'), { code: 'auth/invalid-credential' });
      steps.push('signIn'); a.currentUser = { uid: e, email: e };
      return { user: a.currentUser };
    },
    signOut: async (a) => { steps.push('signOut'); a.currentUser = null; },
    doc: (_db, _c, id) => id, getDocFromServer: async (id) => { if (server.silent) return NEVER; return { exists: () => id in server.profiles }; },
    writeBatch: () => { const w = {}; return { w, commit: () => server.commit(w) }; },
    batchProfile: (b, id, data) => { b.w.id = id; b.w.data = data; }, batchAvatar: () => {}, claimPhone: async () => true,
    imported: async (m) => (m === 'firebase/auth' ? { deleteUser: async (u) => { steps.push('delete'); delete server.accounts[u.email]; auth.currentUser = null; } } : {}),
    SecureStore: { setItemAsync: async (k, v) => { kept[k] = v; } },
    upsertStructuredAddress: async () => {}, mustVerifyEmail: () => true, sendVerificationEmail: async () => { steps.push('mail'); }, router: { replace: assert.fail }, ...over,
  };
  return { press: screenFn(SIGN_UP, 'handleRegister', env), alerts, steps, held, auth, env, kept, orders };
}
const newServer = () => {
  const s = { accounts: {}, profiles: {} };
  s.commit = async (w) => { s.profiles[w.id] = w.data; };
  return s;
};

test('a sign-up whose profile got no answer says so, keeps the form, and the next press finishes it', async () => {
  const s = newServer();
  const save = s.commit; s.commit = () => NEVER;
  const f = form(s);
  await f.press();
  assert.deepEqual(f.alerts, [['t.error', 'stNoNet']]);
  assert.deepEqual(f.steps, ['create'], 'nothing is taken back: it may still get there');
  assert.deepEqual(f.held, [true], 'and the form stays');
  assert.deepEqual(f.kept, {}, 'not signed up yet');
  assert.deepEqual(f.orders, [], 'and the order is nobody\'s yet');
  s.commit = save;
  await f.press();
  assert.deepEqual(f.steps, ['create', 'mail']);
  assert.equal(s.profiles['d@x.co'].name, 'דנה');
  assert.equal(f.held.at(-1), false, 'the layout goes home from here');
  assert.deepEqual(f.kept, { remember_email: 'D@x.co' }, 'the address is filled in on the sign-in form from now on');
  assert.deepEqual(f.orders, ['d@x.co, before the mail'], 'the order waits for this account: the app may be closed while the mail is read (lib/guestIntent)');
  assert.equal(f.alerts.length, 1);
});

test('the first one did get there, late: the second is refused, and that is no failure', async () => {
  const s = newServer(); const f = form(s);
  s.commit = (w) => { s.profiles[w.id] = w.data; return NEVER; };
  await f.press();
  s.commit = async () => { throw Object.assign(new Error('no'), { code: 'permission-denied' }); };
  await f.press();
  assert.equal(f.alerts.length, 1); assert.deepEqual(f.steps, ['create', 'mail']); assert.equal(f.held.at(-1), false);
});

test('come back to after "already registered", and no answer again: the press after it goes on from there', async () => {
  const s = newServer(); s.accounts['d@x.co'] = '12345678';
  const save = s.commit; s.commit = () => NEVER;
  const f = form(s);
  await f.press();
  assert.deepEqual([f.alerts, f.steps], [[['t.error', 'stNoNet']], ['signIn']]);
  // Its profile landed meanwhile: it was "already registered", and he was signed out.
  s.profiles['d@x.co'] = { name: 'דנה' };
  s.commit = async () => { throw Object.assign(new Error('no'), { code: 'permission-denied' }); };
  await f.press();
  assert.deepEqual([f.alerts.length, f.steps, f.auth.currentUser?.uid, f.held.at(-1)], [1, ['signIn', 'mail'], 'd@x.co', false]);
  // Refused, and there is no profile: not made here, so it is not deleted.
  const r = newServer(); r.accounts['d@x.co'] = '12345678'; r.commit = () => NEVER;
  const g = form(r);
  await g.press();
  r.commit = async () => { throw Object.assign(new Error('no'), { code: 'permission-denied' }); };
  await g.press();
  assert.ok(r.accounts['d@x.co']); assert.ok(!g.steps.includes('delete')); assert.equal(g.alerts[1][1], 't.regErrProfileSave');
  s.commit = save;
});

test('closed in the middle: signing up again with the same email and password finishes it', async () => {
  const s = newServer(); s.accounts['d@x.co'] = '12345678';
  const f = form(s);
  await f.press();
  assert.deepEqual(f.steps, ['signIn', 'mail']); assert.ok(s.profiles['d@x.co']); assert.deepEqual(f.alerts, []); assert.equal(f.held.at(-1), false);
  // Refused: an account this form did not make is not deleted.
  const r = newServer(); r.accounts['d@x.co'] = '12345678';
  r.commit = async () => { throw Object.assign(new Error('no'), { code: 'permission-denied' }); };
  const g = form(r);
  await g.press();
  assert.deepEqual(g.steps, ['signIn']); assert.ok(r.accounts['d@x.co']); assert.equal(g.alerts[0][1], 't.regErrProfileSave');
});

test('an account that is whole, another\'s, or not reached: said as it is, and nobody is left signed in', async () => {
  const used = 't.regErrEmailInUse\n\nt.regErrEmailInUseHint';
  const whole = newServer(); whole.accounts['d@x.co'] = '12345678'; whole.profiles['d@x.co'] = { name: 'old' };
  let f = form(whole); await f.press();
  assert.deepEqual(f.alerts, [['t.error', used]]); assert.equal(f.auth.currentUser, null); assert.equal(whole.profiles['d@x.co'].name, 'old'); assert.equal(f.held.at(-1), false);
  const other = newServer(); other.accounts['d@x.co'] = 'another-one';
  f = form(other); await f.press();
  assert.deepEqual(f.alerts, [['t.error', used]]); assert.deepEqual(f.steps, []);
  const off = newServer(); off.accounts['d@x.co'] = '12345678'; off.offline = true;
  f = form(off); await f.press();
  assert.deepEqual(f.alerts, [['t.error', 't.errNoInternet']]);
  // Signed in, and the server does not say whether there is a profile: not guessed.
  const mute = newServer(); mute.accounts['d@x.co'] = '12345678'; mute.silent = true;
  f = form(mute); await f.press();
  assert.deepEqual(f.alerts, [['t.error', 'stNoNet']]); assert.deepEqual(f.steps, ['signIn', 'signOut']); assert.deepEqual(mute.profiles, {});
});

test('a profile that is refused is taken back whole, as before', async () => {
  const s = newServer(); s.commit = async () => { throw Object.assign(new Error('no'), { code: 'permission-denied' }); };
  const f = form(s); await f.press();
  assert.deepEqual(f.steps, ['create', 'delete']); assert.deepEqual(f.alerts, [['t.error', 't.regErrDefault']]); assert.equal(f.held.at(-1), false); assert.deepEqual(s.accounts, {});
});

test('a provider placed by where her phone is, for want of an answer, is told and marked', async () => {
  const her = { role: 'cleaner', photoB64: 'x', types: [REG], payment: ['cash'], servicePricing: { [REG]: '80' }, home: { address: 'משק 14, מושב כרמיה', town: 'מושב כרמיה', gap: '' }, bio: '', maxDistance: 20, isMobile: true, bringSupplies: false };
  const Location = { getForegroundPermissionsAsync: async () => ({ status: 'granted' }) };
  const go = async (over, answered = false) => {
    const s = newServer();
    const f = form(s, { ...her, ...over,
      signUpPlace: async (q) => { const at = await q.device(); return at && { ...at, ...(answered ? {} : { unsure: true }) }; } });
    const was = f.env.imported; f.env.imported = async (m) => (m === 'expo-location' ? Location : was(m));
    await f.press();
    assert.deepEqual(f.orders, ['gone'], 'a visitor\'s order is a client\'s');
    return { saved: s.profiles['d@x.co'], first: f.alerts[0][1] };
  };
  const phoneAt = { devicePosition: async () => ({ lat: 32.08, lng: 34.78 }) };
  let r = await go(phoneAt);
  assert.equal(r.saved.placeUnsure, 'device'); assert.equal(r.first, 'placeByDevice');
  r = await go(phoneAt, true);
  assert.ok(!('placeUnsure' in r.saved)); assert.equal(r.first, 't.cleanerPermBody', 'the maps answered, and do not know it: as before');
  r = await go({ ...phoneAt, phonePlace: async () => ({ lat: 31.6, lng: 34.54 }) });
  assert.ok(!('placeUnsure' in r.saved)); assert.equal(r.saved.lat, 31.6);
});

test('while a sign-up is on its way the layout, the pushes and the email window wait for it', () => {
  const layout = read('app/_layout.tsx');
  assert.match(layout, /if \(!shown \|\| signingUp\) return;/);
  assert.match(layout, /\}, \[shown, signingUp, authUser, segments\]\);/);
  assert.match(layout, /pushRegisteredFor\.current !== user\.uid && !signUpHeld\(\)/);
  assert.match(layout, /if \(signingUp \|\| !authUser \|\| pushRegisteredFor\.current === authUser\.uid\) return;/);
  assert.match(read('lib/EmailVerifyGate.tsx'), /const blocked = !useSignUpHeld\(\) && unverified;/);
  assert.match(reg, /useEffect\(\(\) => \(\) => holdForSignUp\(false\), \[\]\);/, 'left in the middle, nothing stays held');
  const hold = loadLib('lib/signUpHold.ts', { react: { useSyncExternalStore: (_s, get) => get() } });
  let heard = 0; const off = hold.onSignUpHold(() => { heard++; });
  hold.holdForSignUp(true); hold.holdForSignUp(true); assert.deepEqual([hold.useSignUpHeld(), heard], [true, 1]);
  off(); hold.holdForSignUp(false); assert.deepEqual([hold.signUpHeld(), heard], [false, 1]);
  // Where he comes back to: what to do is said there.
  assert.match(read('app/home.tsx'), /why === 'noProfile' \? `\\n\\n\$\{trNow\('noProfileFinish'\)\}` : ''/);
  // The verified flag alone never makes a profile.
  assert.doesNotMatch(read('lib/EmailVerifyGate.tsx') + read('app/home.tsx'), /setDoc\(doc\(db, 'users', [a-z.]+\), \{ emailVerified: true \}/);
});
