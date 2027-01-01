// A visitor's first order, through the sign-up and the mail (30.12.2026): the ask
// leads straight to the sign-up, the order waits a day for the mail to be read —
// on the device too, for the app may be closed meanwhile — and opens by itself,
// once, for that account alone. The mail leads on to our own page, and goes out
// whatever Firebase thinks of that page. And what a new provider's card, an empty
// list and the visitor's blue card say.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import translations from '../.tsbuild/translations.mjs';
import * as retention from '../.tsbuild/retention.mjs';
import * as providerPrice from '../.tsbuild/providerPrice.mjs';
import * as traits from '../.tsbuild/cleanerTraits.mjs';
import { stripEmoji } from '../.tsbuild/jobUtils.mjs';
import { trNow } from '../.tsbuild/trNow.mjs';
import { contrast } from './contrast.mjs';
import { cut } from './miniReact.mjs';
import { loadLib, mount, screenPart, windowParts, wordsOf } from './drawn.mjs';

const read = (p) => fs.readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const home = read('app/home.tsx');
const LANGS = ['he', 'en', 'ru', 'ar', 'fr', 'hi', 'uk'];
const MIN = 60_000, HOUR = 60 * MIN;
const KEY = 'amclean.intent';
const WHEN = { urgent: true, ymd: '2027-01-03', h: 10, n: 3, picked: true };
const rest = (ms = 0) => new Promise((r) => setTimeout(r, ms));

/** The app started anew: a memory of its own (lib/guestIntent is this process's), on the phone it was. */
let starts = 0;
async function start(phone) {
  const it = await import(`../.tsbuild/guestIntent.mjs?start=${++starts}`);
  it.keepIntentsOn(phone);
  return it;
}
/** The device's store (expo-secure-store). `slow`: how long each answer takes. */
function device({ slow = 0, has = {} } = {}) {
  const d = {
    has, slow, did: [], dead: false, broken: false,
    async say(what, work) {
      d.did.push(what);
      if (d.dead) await new Promise(() => {});
      if (d.slow) await rest(d.slow);
      if (d.broken) throw new Error('keychain');
      return work();
    },
    getItemAsync: (k) => d.say('get', () => d.has[k] ?? null),
    setItemAsync: (k, v) => d.say('set', () => { d.has[k] = v; }),
    deleteItemAsync: (k) => d.say('delete', () => { delete d.has[k]; }),
  };
  return d;
}

test('the order waits for the mail with the app closed: opened again, it is there, once, for this account', async () => {
  for (const slow of [0, 40]) {
    const phone = device({ slow });
    const now = Date.now();
    const first = await start(phone);
    first.saveIntent({ kind: 'book', cleanerId: 'c1', when: WHEN, q: 'הרצל 5' }, first.memoryStore, now - 50 * MIN);
    assert.equal(first.takeIntent(first.INTENT_MAX_AGE_MS, first.memoryStore, now), null, 'half an hour with no sign-up');
    first.saveIntent({ kind: 'book', cleanerId: 'c1', when: WHEN, q: 'הרצל 5' }, first.memoryStore, now - 25 * MIN);
    first.signUpBegan(first.memoryStore, now);
    await rest(slow * 4);
    assert.deepEqual(phone.has, {}, 'on the device only once there is an account to wait for');
    first.keepIntent('u1');
    first.keepIntent('u1');
    await rest(slow * 2 + 5);
    assert.equal(phone.did.filter((x) => x === 'set').length, 1, 'written once, though the door asks again');
    assert.deepEqual(JSON.parse(phone.has[KEY]), { v: 1, kind: 'book', when: WHEN, at: now - 25 * MIN, cleanerId: 'c1', signUp: true, uid: 'u1' }, 'and not the search: it can be a street');
    // Closed, and opened again with the mail read.
    const next = await start(phone);
    assert.equal(next.hasIntent(), false);
    await next.recallIntent('u1');
    assert.equal(next.hasIntent(), true, 'before the home screen asks');
    const { at, ...it } = next.takeIntent();
    assert.deepEqual(it, { v: 1, kind: 'book', cleanerId: 'c1', when: WHEN, signUp: true });
    await rest(slow * 2 + 5);
    assert.deepEqual(phone.has, {}, 'read once');
    const third = await start(phone);
    await third.recallIntent('u1');
    assert.equal(third.takeIntent(), null);
  }
});

test('not closed: the order comes back from memory, search and all, and the copy on the device goes with it', async () => {
  const phone = device();
  const app = await start(phone);
  app.saveIntent({ kind: 'urgent', when: WHEN, q: 'חיפה' });
  app.signUpBegan();
  app.keepIntent('u1');
  await app.recallIntent('u1');
  assert.equal(app.takeIntent().q, 'חיפה');
  await rest(5);
  assert.deepEqual(phone.has, {});
});

test('a sign-up form left open: a day for the account made in it, half an hour for whoever only signs in from it', async () => {
  const now = Date.now();
  const left = async (phone, ago) => { const app = await start(phone); app.saveIntent({ kind: 'urgent', when: WHEN, q: 'הרצל 5' }, app.memoryStore, now - ago); app.signUpBegan(app.memoryStore, now - ago + 5 * MIN); return app; };
  // Walked away from, and hours later somebody else signs in (30.12.2026).
  let phone = device(); let app = await left(phone, 10 * HOUR);
  await app.recallIntent('u2');
  app.keepIntent('u2'); // the door of an unconfirmed account that was there before
  assert.equal(app.takeIntent(), null);
  await rest(5);
  assert.deepEqual(phone.has, {});
  app = await left(phone, 20 * MIN);
  await app.recallIntent('u2');
  assert.equal(app.takeIntent().q, 'הרצל 5', 'at once, it is as ever');
  // The account is made in it, that late.
  phone = device(); app = await left(phone, 10 * HOUR);
  app.signUpMade('u1');
  await rest(5);
  assert.equal(JSON.parse(phone.has[KEY]).uid, 'u1');
  assert.equal(app.takeIntent(app.INTENT_MAX_AGE_MS, app.memoryStore, now + 13 * HOUR).q, 'הרצל 5');
  // And what was left by another is not in the way of one's own, back from the device.
  phone = device({ has: { [KEY]: JSON.stringify({ v: 1, kind: 'post', when: null, at: now, signUp: true, uid: 'u1' }) } });
  app = await left(phone, 10 * HOUR);
  await app.recallIntent('u1');
  assert.equal(app.takeIntent()?.kind, 'post');
});

test('a day at the most, and never from the future', async () => {
  const kept = (at) => ({ [KEY]: JSON.stringify({ v: 1, kind: 'urgent', when: null, at, signUp: true, uid: 'u1' }) });
  const now = Date.now();
  for (const [at, there] of [[now - 23 * HOUR, true], [now - 25 * HOUR, false], [now + HOUR, false]]) {
    const phone = device({ has: kept(at) });
    const app = await start(phone);
    await app.recallIntent('u1');
    assert.equal(app.hasIntent(), there, String(at - now));
    if (!there) { await rest(5); assert.deepEqual(phone.has, {}, 'and it is not kept on'); }
  }
  // What is not one of ours is not read as one.
  for (const bad of ['{', '[]', 'null', JSON.stringify({ v: 1, kind: 'book', when: null, at: now, uid: 'u1' }), JSON.stringify({ v: 1, kind: 'urgent', when: null, at: now })]) {
    const app = await start(device({ has: { [KEY]: bad } }));
    await app.recallIntent('u1');
    assert.equal(app.hasIntent(), false, bad);
  }
});

test('another account on this phone never meets it: not closed, closed, and with the copy still on its way', async () => {
  const order = (app) => { app.saveIntent({ kind: 'urgent', when: WHEN }); app.signUpBegan(); app.keepIntent('u1'); };
  // The same run of the app.
  let phone = device(); let app = await start(phone);
  order(app);
  await app.recallIntent('u2');
  assert.equal(app.hasIntent(), false);
  await rest(5);
  assert.deepEqual(phone.has, {});
  // Another start.
  phone = device(); order(await start(phone)); await rest(5);
  app = await start(phone);
  await app.recallIntent('u2');
  assert.equal(app.hasIntent(), false);
  await rest(5);
  assert.deepEqual(phone.has, {}, 'nor is it left for the one it belongs to');
  // Signed out while the device was still writing: the wiping comes after the writing.
  phone = device({ slow: 20 }); app = await start(phone);
  order(app);
  app.clearIntent();
  await rest(80);
  assert.deepEqual([phone.did, phone.has, app.hasIntent()], [['get', 'set', 'delete'], {}, false]);
  // Signed out while it was being read back.
  phone = device({ slow: 20, has: { [KEY]: JSON.stringify({ v: 1, kind: 'urgent', when: null, at: Date.now(), signUp: true, uid: 'u1' }) } });
  app = await start(phone);
  const back = app.recallIntent('u1');
  app.clearIntent();
  await back; await rest(60);
  assert.deepEqual([app.hasIntent(), phone.has], [false, {}]);
  // A new account's own, written while the last one's was being looked at, is not wiped with it.
  phone = device({ slow: 20, has: { [KEY]: JSON.stringify({ v: 1, kind: 'urgent', when: null, at: Date.now(), signUp: true, uid: 'u1' }) } });
  app = await start(phone);
  app.saveIntent({ kind: 'post', when: null });
  const looked = app.recallIntent('u2');
  app.keepIntent('u2');
  await looked; await rest(80);
  assert.equal(JSON.parse(phone.has[KEY]).uid, 'u2');
});

test('the device is read as the app loads: whoever is signed in waits for what is left of it, and not for all of it (30.12.2026)', async () => {
  const was = { [KEY]: JSON.stringify({ v: 1, kind: 'urgent', when: null, at: Date.now(), signUp: true, uid: 'u1' }) };
  // Said once, where the module loads, and before the layout is drawn.
  const layoutSrc = read('app/_layout.tsx');
  assert.equal(layoutSrc.split('\nkeepIntentsOn(SecureStore);\n').length, 2);
  assert.ok(layoutSrc.indexOf('\nkeepIntentsOn(SecureStore);\n') < layoutSrc.indexOf('export default function'));
  const phone = device({ slow: 300, has: was });
  let app = await start(phone);
  await rest(350); // the fonts, the settings, and the account
  const from = Date.now();
  await app.recallIntent('u1');
  assert.ok(Date.now() - from < 100, `${Date.now() - from} ms`);
  assert.ok(app.takeIntent());
  assert.deepEqual(phone.did.filter((x) => x === 'get'), ['get'], 'read once');
  // Changed since: what was read then is not put back, and the device is asked again.
  const other = device({ has: was });
  app = await start(other);
  await rest(5);
  app.clearIntent();
  await app.recallIntent('u1');
  assert.equal(app.takeIntent(), null);
  // Signed out and in again in the same run: the first answer is not used twice.
  app.saveIntent({ kind: 'post', when: null }); app.keepIntent('u1');
  await rest(5);
  app.memoryStore.removeItem(KEY);
  await app.recallIntent('u1');
  assert.equal(app.takeIntent()?.kind, 'post');
});

test('a device that does not answer holds nobody up, and one that refuses changes nothing', async (t) => {
  const was = JSON.stringify({ v: 1, kind: 'urgent', when: null, at: Date.now(), signUp: true, uid: 'u1' });
  const phone = device({ has: { [KEY]: was } });
  phone.dead = true;
  const app = await start(phone);
  const from = Date.now();
  await app.recallIntent('u1');
  const took = Date.now() - from;
  assert.ok(took >= app.DEVICE_WAIT_MS - 20 && took < app.DEVICE_WAIT_MS + 500, `${took} ms`);
  assert.equal(app.takeIntent(), null);
  phone.dead = false;
  await rest(5);
  assert.equal(phone.has[KEY], was, 'left for the next start of the app');
  const next = await start(phone);
  await next.recallIntent('u1');
  assert.ok(next.takeIntent());
  // Refused (a locked phone): the memory goes on alone.
  const shut = device(); shut.broken = true;
  const alone = await start(shut);
  alone.saveIntent({ kind: 'urgent', when: null });
  alone.keepIntent('u1');
  await alone.recallIntent('u1');
  assert.ok(alone.takeIntent());
  // And a phone without one at all.
  const none = await start(null);
  none.saveIntent({ kind: 'urgent', when: null }); none.keepIntent('u1'); await none.recallIntent('u1');
  assert.ok(none.takeIntent());
});

// ── Where it is kept, brought back and ended ────────────────────────────────

/** app/_layout's own lines: what happens as Auth answers. */
async function layout(phone) {
  const app = await start(phone);
  const told = [];
  const env = {
    ...app, SecureStore: phone, auth: {}, readyRef: { current: false }, setReady: () => told.push(`ready, order: ${app.hasIntent()}`), setAuthUser: (u) => told.push(u?.uid ?? 'nobody'),
    translateAccount() {}, tellUntold() {}, unlinkPhone() {}, registerPushToken() {}, pushRegisteredFor: { current: null }, signUpHeld: () => false,
    onAuthStateChanged: (_a, f) => { env.say = f; return () => {}; },
  };
  screenPart(`${cut(read('app/_layout.tsx'), 'const open = () => { readyRef', '\n    });\n', 'the answer of Auth')}\nconst it = 1;`, 'it', env);
  return { app, told, env, say: (u) => env.say(u && { uid: u }) };
}

test('the app opens only with the order back in memory, and at once when nobody is signed in', async () => {
  const has = { [KEY]: JSON.stringify({ v: 1, kind: 'urgent', when: null, at: Date.now(), signUp: true, uid: 'u1' }) };
  const mine = await layout(device({ slow: 30, has: { ...has } }));
  mine.say('u1');
  assert.deepEqual([mine.told, mine.env.readyRef.current], [['u1'], false]);
  await rest(60);
  assert.deepEqual([mine.told, mine.env.readyRef.current], [['u1', 'ready, order: true'], true]);
  const other = await layout(device({ slow: 5, has: { ...has } }));
  other.say('u2'); await rest(30);
  assert.deepEqual(other.told, ['u2', 'ready, order: false']);
  const out = await layout(device({ slow: 30, has: { ...has } }));
  out.say(null);
  assert.deepEqual(out.told, ['ready, order: false', 'nobody']);
  // Signed in later on, over a sign-out in between: ready once, and nobody's order in the other's hands.
  mine.say(null); mine.app.clearIntent(); mine.say('u2'); await rest(200);
  assert.equal(mine.app.hasIntent(), false);
});

test('signing out ends it, before anything it waits for; and so do the management and browsing again', async () => {
  const phone = device();
  const app = await start(phone);
  app.saveIntent({ kind: 'urgent', when: null }); app.keepIntent('u1'); await rest(5);
  const never = new Promise(() => {});
  const mod = loadLib('lib/signOutDevice.ts', {
    'firebase/auth': { signOut: async () => {} }, 'firebase/firestore': { doc: () => '', runTransaction: () => never }, 'expo-notifications': { getPermissionsAsync: () => never }, 'expo-constants': { __esModule: true, default: {} },
    './firebase': { auth: { currentUser: { uid: 'u1' } }, db: {} }, './pushTokenStore': {}, './phoneUnlink': {}, './logError': { logError() {} }, './translateMessage': {}, './dayBeforeReminder': {}, './iconBadge': {}, 'react-native': {}, './guestIntent': app,
  });
  void mod.signOutOfDevice(); // no connection: it waits, and the order is gone already
  await rest(5);
  assert.deepEqual([app.hasIntent(), phone.has], [false, {}]);
  assert.match(read('app/_layout.tsx'), /if \(to === '\/admin'\) clearIntent\(\);/);
  assert.match(home, /if \(!visitor\) return;\n\s+if \(!auth\.currentUser\) clearIntent\(\);/);
});

test('the door of the unconfirmed keeps the order for whoever stands at it', () => {
  const src = cut(read('lib/EmailVerifyGate.tsx'), 'const heldUid = ', '[heldUid]);', 'the keeping');
  const run = (blocked, user) => { const kept = []; const rig = mount((hooks) => screenPart(`function Gate() { ${src} return null; }`, 'Gate', { ...hooks, blocked, user, keepIntent: (u) => kept.push(u) }), {}); rig.draw(); return kept; };
  assert.deepEqual([run(true, { uid: 'u1' }), run(false, { uid: 'u1' }), run(true, null)], [['u1'], [], []]);
  assert.match(read('app/register.tsx'), /useEffect\(\(\) => \{ signUpBegan\(\); \}, \[\]\);/);
});

// ── The home screen, signed in ──────────────────────────────────────────────

/** The home screen's own lines that carry on with the order. */
function resuming(app, props) {
  const opened = [];
  const src = `function Home({ visitor, myRole, cleanersLoaded, screenCovered }) {
    ${cut(home, 'const resumeVisit = useRef(', 'const actOnIntentRef = useRef<(it: GuestIntent) => void>(() => {});', 'what it keeps')}
    actOnIntentRef.current = (it) => opened.push(it);
    ${cut(home, 'useEffect(() => {\n    if (visitor || resumeRead.current) return;', '}, [resume, homeKnown]);', 'the carrying on')}
    return null; }`;
  const card = {}, home_ = { known: true };
  const rig = mount((hooks) => screenPart(src, 'Home', {
    ...hooks, ...app, opened, setSearch: (q) => { card.q = q; }, setShowSearchSugg() {}, setWhenPick: (p) => { card.pick = p; }, setWhenHour: (h) => { card.h = h; }, setWhenLen: (n) => { card.n = n; },
    // Its turn among the windows is test/windowTurn's.
    openInTurn: (open) => open(), useHomeKnown: () => home_.known, RESUME_HOME_MS: 40,
  }), props);
  return { rig, opened, card, home: home_ };
}

test('signed in: the order waits for the door, the role and the list, and opens once', async () => {
  const app = await start(device());
  app.saveIntent({ kind: 'book', cleanerId: 'c1', when: WHEN, q: 'חיפה' });
  const it = resuming(app, { visitor: false, myRole: null, cleanersLoaded: false, screenCovered: true });
  for (const more of [{ myRole: 'client' }, { cleanersLoaded: true }]) { it.rig.set(more); await rest(5); assert.deepEqual(it.opened, []); }
  it.rig.set({ screenCovered: false }); it.rig.draw(); await rest(5); it.rig.draw();
  assert.equal(it.opened.length, 1);
  assert.deepEqual(it.card, { q: 'חיפה', pick: { urgent: true, ymd: WHEN.ymd }, h: 10, n: 3 });
  it.rig.set({ screenCovered: true }); it.rig.set({ screenCovered: false }); await rest(5); it.rig.draw();
  assert.equal(it.opened.length, 1);
  it.rig.leave();
  // The home screen drawn again (another visit): nothing more.
  const again = resuming(app, { visitor: false, myRole: 'client', cleanersLoaded: true, screenCovered: false });
  await rest(5); again.rig.draw();
  assert.deepEqual(again.opened, []);
});

// The hours of an order for a day are counted by the rooms of his home: carried on with
// before those had come, a client of four rooms was asked for two hours (31.12.2026).
test('signed in: the order waits for his home to be read, and not for ever; a chat does not wait', async () => {
  const app = await start(device());
  const inside = { visitor: false, myRole: 'client', cleanersLoaded: true, screenCovered: false };
  const run = async (kind, known) => {
    app.saveIntent({ kind, cleanerId: 'c1', when: WHEN });
    const it = resuming(app, { ...inside, myRole: null });
    it.home.known = known;
    it.rig.set(inside); it.rig.draw(); await rest(5); it.rig.draw();
    return it;
  };
  const late = await run('book', false);
  assert.deepEqual(late.opened, [], 'his home is still on its way');
  late.home.known = true; late.rig.draw(); await rest(5); late.rig.draw();
  assert.equal(late.opened.length, 1);
  await rest(60); late.rig.draw();
  assert.equal(late.opened.length, 1, 'once');
  late.rig.leave();
  const never = await run('book', false);
  await rest(60); never.rig.draw();
  assert.equal(never.opened.length, 1, 'a bad line: without it');
  never.rig.leave();
  const chat = await run('chat', false);
  assert.equal(chat.opened.length, 1);
  chat.rig.leave();
});

test('a provider signed in has nothing of it, though it was kept at the door', async () => {
  const phone = device();
  const app = await start(phone);
  app.saveIntent({ kind: 'urgent', when: WHEN }); app.keepIntent('p1');
  const it = resuming(app, { visitor: false, myRole: null, cleanersLoaded: false, screenCovered: true });
  it.rig.set({ myRole: 'cleaner' });
  await rest(5);
  assert.deepEqual([app.hasIntent(), phone.has, it.opened], [false, {}, []]);
});

test('a day that passed while the mail waited: the form opens with no day of the past', async () => {
  const { resumeAction } = await start(null);
  const gone = { bookable: false, urgentCard: false, inList: () => true, freeThen: () => true, boardRange: () => null };
  assert.deepEqual(resumeAction({ kind: 'book', cleanerId: 'c1', when: WHEN }, gone), { act: 'book', cleanerId: 'c1' });
  assert.deepEqual(resumeAction({ kind: 'urgent', when: WHEN }, gone), { act: 'urgent', preset: false });
  assert.deepEqual(resumeAction({ kind: 'post', when: { ...WHEN, urgent: false } }, gone), { act: 'postNew' });
  // The card itself lets go of such a day as it is drawn.
  const rangeOf = (today, first) => screenPart(cut(home, 'const whenRangeOf = (', '\n  };\n', 'the hours of a day'), 'whenRangeOf', {
    whenTodayYmd: today, whenTomorrowYmd: '2027-01-05', whenFirstToday: first, URGENT_FIRST_START_HOUR: 7, URGENT_LAST_START_HOUR: 20, BOARD_FIRST_HOUR: 7, MAX_BOOKING_HOUR: 20,
  });
  assert.equal(rangeOf('2027-01-04', 9)({ urgent: true, ymd: WHEN.ymd }), null);
  assert.equal(rangeOf('2027-01-04', 9)({ urgent: false, ymd: WHEN.ymd }), null);
  assert.equal(rangeOf(WHEN.ymd, 21)({ urgent: true, ymd: WHEN.ymd }), null, 'today, with no hour left');
  assert.match(home, /if \(whenPick && !whenRange\) setWhenPick\(null\);/);
});

// ── The mail ────────────────────────────────────────────────────────────────

/** lib/emailVerification on a sign-in service that answers each send with the next of `says` (a code, or nothing). */
function mail(...says) {
  const sent = [];
  const auth = {};
  const lib = loadLib('lib/emailVerification.ts', {
    'firebase/auth': { sendEmailVerification: async (u, on) => { sent.push(on ? on.url : 'plain'); const code = says.shift(); if (code) throw Object.assign(new Error(code), { code }); } },
    './firebase': { auth }, './verifyRule': { VERIFY_REQUIRED_FROM: 0, mustVerifyEmail: () => true },
  });
  return { sent, auth, lib, send: () => lib.sendVerificationEmail({ uid: 'u1', email: 'dana@x.co' }, 'he').then(() => 'sent', (e) => e.code) };
}

test('the mail leads on to our own page, and goes out as before when Firebase will not have that page', async () => {
  const ours = 'https://smartclean1-db1fb.web.app/confirmed';
  const ok = mail();
  assert.deepEqual([await ok.send(), ok.sent, ok.auth.languageCode], ['sent', [ours], 'he']);
  assert.equal(new URL(ok.lib.CONFIRMED_URL).search + new URL(ok.lib.CONFIRMED_URL).hash, '', 'and says nothing about anybody');
  for (const code of ['auth/unauthorized-continue-uri', 'auth/invalid-continue-uri', 'auth/missing-continue-uri', 'auth/internal-error']) {
    const it = mail(code);
    assert.deepEqual([await it.send(), it.sent], ['sent', [ours, 'plain']], code);
  }
  // What a second try would only repeat is said once, as it was.
  for (const code of ['auth/too-many-requests', 'auth/network-request-failed', 'auth/user-token-expired']) {
    const it = mail(code);
    assert.deepEqual([await it.send(), it.sent], [code, [ours]], code);
  }
  const both = mail('auth/unauthorized-continue-uri', 'auth/too-many-requests');
  assert.deepEqual([await both.send(), both.sent], ['auth/too-many-requests', [ours, 'plain']], 'the last word is the plain mail\'s');
});

// ── What is on the screen ───────────────────────────────────────────────────

const language = (lang, more = {}) => ({ t: translations[lang], lang, isRTL: lang === 'he' || lang === 'ar', flipSide: true, highContrast: false, textScale: 1, ...more });
const flat = (s) => Object.assign({}, ...[s].flat(9).filter(Boolean));

test('the window that asks for an account: the sign-up is the button, the sign-in and "not now" are under it', async () => {
  for (const lang of LANGS) {
    const did = [];
    const rig = mount(() => screenPart(cut(home, 'function GuestAskOverlay(', '\n}\n', 'the window'), 'GuestAskOverlay', {
      View: 'View', T: 'T', TouchableOpacity: 'TouchableOpacity', StyleSheet: { absoluteFill: {} }, BTN: {}, useLanguage: () => language(lang),
    }), { onSignUp: () => did.push('up'), onLogin: () => did.push('in'), onClose: () => did.push('later') });
    const t = translations[lang];
    assert.deepEqual(rig.texts(), [t.guestAskTitle, t.guestSignUpBtn, t.guestAskHave, t.notNowBtn], lang);
    for (const k of ['guestSignUpBtn', 'guestAskHave']) rig.press(t[k]);
    const later = rig.all().filter((e) => e.props.onPress && (wordsOf(e.props.children) === t.notNowBtn || e.props.accessibilityLabel === t.notNowBtn));
    later.forEach((e) => e.props.onPress());
    assert.deepEqual(did, ['up', 'in', 'later', 'later'], 'and beside the window, as before');
    for (const e of rig.all().filter((x) => x.type === 'T')) {
      const under = e.props.style.color === '#fff' ? '#185FA5' : '#FFFFFF';
      assert.ok(contrast(e.props.style.color, under) >= 4.5, `${wordsOf(e)}: ${e.props.style.color}`);
    }
  }
});

test('either way the order is kept first, and the window and the profile are out of the way', () => {
  for (const [path, words] of [['/register', 'onSignUp'], ['/login', 'onLogin']]) {
    const did = [];
    const env = {
      guestAsk: { kind: 'book', cleanerId: 'c1' }, whenOn: true, whenPick: { urgent: true, ymd: WHEN.ymd }, whenHour: 10, whenLen: 3, whenLenPicked: 3, search: ' חיפה ', router: {}, GuestAskOverlay: 'GuestAskOverlay',
      saveIntent: (x) => did.push(x), setGuestAsk: (x) => did.push(['ask', x]), setProfile: (x) => did.push(['profile', x]), pushAfterSheet: (_r, p) => did.push(p),
    };
    const win = screenPart(cut(home, 'const toAccount = (path', 'onClose={() => setGuestAsk(null)} />;', 'the two ways'), 'guestAskWindow', env);
    win.props[words]();
    assert.deepEqual(did, [{ kind: 'book', cleanerId: 'c1', when: WHEN, q: 'חיפה' }, ['ask', null], ['profile', null], path]);
  }
  assert.equal(home.split('guestAskWindow').length, 4, 'over the profile and over the home screen, the same window');
  assert.match(read('app/register.tsx'), /useState<'client' \| 'cleaner'>\(roleParam === 'cleaner' \? 'cleaner' : 'client'\)/, 'as a client');
});

const COLORS = new Proxy({}, { get: (_t, k) => `c.${String(k)}` });
const blank = new Proxy({}, { get: (_t, k) => ({ of: String(k) }) });
const SHE = { id: 'c1', uid: 'c1', name: 'דנה לוי', initials: 'דל', city: 'חיפה', types: ['ניקיון רגיל'], price: 90, rating: 0, reviews: 0, available: true, languages: [], payment: [] };
function drawn(name, props, lang = 'he') {
  return mount((hooks) => screenPart(cut(home, `function ${name}(`, '\n}\n', name), name, {
    ...windowParts, ...retention, ...providerPrice, ...traits, ...hooks, React: { ...hooks, memo: (x) => x }, useAvatar: () => null, cityNameOf: (x) => x.city, stripEmoji, addressText: (x) => x, trNow, trLang: () => lang,
    cityOf: (_t, x) => x || '', shownRating: (c) => String(c.rating), servicesAsked: () => [], shapeReview: (x) => x, newestReviews: (x) => x, reviewDate: () => null,
    useLanguage: () => language(lang), useAppColors: () => COLORS, createS: () => blank, rtlRows: (s) => s, modalTop: () => ({}), useSafeAreaInsets: () => ({ top: 0, bottom: 0 }), CleanerTraitsSection: 'Traits',
    TEXT: blank, HC: blank, FREE_TEAL: '', FREE_TEAL_BG: '', FREE_TEAL_TEXT: '', NO_TYPES: [], db: {}, collection: () => ({}), getDocs: async () => ({ empty: true, docs: [], metadata: {} }), fetchPortfolio: async () => [],
    ...Object.fromEntries(['View', 'T', 'TouchableOpacity', 'LinearGradient', 'Image', 'ServiceInfoBtn', 'Modal', 'ScrollView', 'HeaderButton', 'Stars', 'ReviewsModal'].map((x) => [x, x])),
  }), props);
}

test('a provider nobody rated yet: "חדש" where the stars would be, which opens nothing; no town, nothing in its place', () => {
  const card = (cleaner, lang) => drawn('CleanerCardInner', { cleaner: { ...SHE, ...cleaner }, isSel: false, onSelect() {}, onReviews() {} }, lang);
  for (const lang of LANGS) {
    const t = translations[lang];
    const it = card({}, lang);
    const tag = it.all().filter((e) => e.type === 'T' && wordsOf(e) === t.newTag);
    assert.equal(tag.length, 1, lang);
    assert.equal(tag[0].props.onPress, undefined);
    assert.ok(!it.all().some((e) => e.type === 'TouchableOpacity' && e !== it.all()[0] && wordsOf(e) === t.newTag), 'nor is it a button');
    assert.ok(contrast(tag[0].props.style.color, tag[0].props.style.backgroundColor) >= 4.5);
    assert.ok(it.all()[0].props.accessibilityLabel.includes(`, ${t.newTag}, `), 'and it is said aloud: the closed card is one element');
  }
  const line = (it) => it.all().find((e) => e.type === 'View' && flat(e.props.style).flexWrap === 'wrap' && flat(e.props.style).justifyContent === 'flex-start').props.children.flat(3).filter(Boolean).map(wordsOf);
  assert.deepEqual(line(card({})), ['חיפה', 'חדש']);
  assert.deepEqual(line(card({ city: '' })), ['חדש'], 'no town: no empty place of one either');
  assert.deepEqual(line(card({ rating: 4.5, reviews: 3 })), ['חיפה', '\u200E★ 4.5 (3)']);
  assert.ok(!card({ rating: 4.5, reviews: 3 }).all()[0].props.accessibilityLabel.includes('חדש'));
});

test('her profile: "חדש" and "no reviews yet" for a dash and a zero, and with a rating as it was', () => {
  const stats = (cleaner, lang) => {
    const rig = drawn('CleanerProfile', { cleaner: { ...SHE, ...cleaner }, visible: true, visitor: true, onClose() {}, onBook() {}, onChat() {} }, lang);
    const row = rig.all().find((e) => e.type === 'View' && e.props.style?.of === 'statsRow');
    const boxes = [...rig.all()].filter((e) => e.type === 'View' && flat(e.props.style).of === 'statBox');
    assert.ok(row);
    return { boxes: boxes.map((b) => [b.props.children].flat(3).filter(Boolean).map(wordsOf)), city: rig.all().filter((e) => e.type === 'T' && e.props.style?.of === 'profileCity').map(wordsOf) };
  };
  assert.deepEqual(stats({}), { boxes: [['חדש', 'דירוג'], ['אין ביקורות עדיין'], ['₪90', '/שעה']], city: ['חיפה'] });
  assert.deepEqual(stats({ city: '' }).city, []);
  assert.deepEqual(stats({ rating: 4.5, reviews: 12 }).boxes.slice(0, 2), [['4.5', 'דירוג'], ['12', 'ביקורות']]);
  for (const lang of LANGS) assert.deepEqual(stats({}, lang).boxes.slice(0, 2), [[translations[lang].newTag, translations[lang].ratingLabel], [translations[lang].noReviewsYet]], lang);
});

test('nobody on the list: with nothing chosen it says that and what can be done, with a search or a filter why', () => {
  const src = cut(home, ') : emptyReasons().length === 0 ? (', '{emptyReasonsBox(emptyReasons())}\n            </View>\n          )}', 'the empty list').replace(/^\) : /, 'const it = ').replace(/\}$/, ';');
  const draw = (reasons, t, urgentWaitShown = false) => screenPart(src, 'it', { urgentWaitShown, emptyReasons: () => reasons, emptyReasonsBox: (r) => r.join(), t, C: COLORS, s: {}, View: 'View', T: 'T' });
  for (const lang of LANGS) {
    const t = translations[lang];
    assert.equal(wordsOf(draw([], t)), t.emptyListTitle + t.emptyListSub, lang);
    // His own request is out: the card has no row to send another one from (31.12.2026).
    assert.equal(wordsOf(draw([], t, true)), t.emptyListTitle, lang);
    assert.equal(wordsOf(draw(['why'], t)), `${t.noCleaners}why`);
  }
  // Every filter that can empty the list is one of the reasons.
  const why = (over) => screenPart(cut(home, 'const emptyReasons = (', '\n  };\n', 'the reasons'), 'emptyReasons', { search: ' ', filterCity: '', filterMaxPrice: 999, filterMinRating: 0, filterAvailOnly: false, filterTypes: [], freeOnly: false, whenOn: false, t: {}, trNow: (k) => k, ...over })();
  assert.deepEqual(why({}), []);
  for (const over of [{ search: 'א' }, { filterCity: 'חיפה' }, { filterMaxPrice: 80 }, { filterMinRating: 4 }, { filterAvailOnly: true }, { filterTypes: ['x'] }, { freeOnly: true }]) assert.equal(why(over).length, 1, JSON.stringify(over));
});

test('"no commission, no subscription" stands under the blue card\'s line, for a visitor alone', () => {
  const src = `const it = ${cut(home, '<View style={{ gap: 3 }}>\n          {/* On a dark strip', '</T>}\n        </View>', 'the two lines')};`;
  for (const lang of LANGS) {
    const t = translations[lang];
    const part = (visitor, scale = 1) => screenPart(src, 'it', { visitor, tw: t, lang, textScale: 1, PixelRatio: { getFontScale: () => scale }, View: 'View', T: 'T' }).props.children.filter(Boolean);
    const draw = (visitor) => part(visitor).map(wordsOf);
    assert.deepEqual([draw(true), draw(false)], [[t.whenToAll, t.freeLine], [t.whenToAll]], lang);
    // One line where it nearly is one, and never with a word cut off: not in a long language, nor in larger text.
    const lines = (scale) => [part(false, scale)[0].props.children].flat().filter((e) => e?.props)[0]?.props.numberOfLines;
    assert.deepEqual([lines(1), lines(1.3)], [['he', 'ar'].includes(lang) ? 1 : undefined, undefined], lang);
  }
});

test('the new words are in all seven languages, once each', () => {
  const src = read('lib/translations.ts');
  for (const k of ['guestAskHave', 'newTag', 'emptyListTitle', 'emptyListSub', 'freeLine']) {
    assert.equal((src.match(new RegExp(`\\b${k}: '`, 'g')) ?? []).length, 7, k);
    for (const L of LANGS) assert.ok(translations[L][k]?.trim(), `${L}.${k}`);
  }
});
