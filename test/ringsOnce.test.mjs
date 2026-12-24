// One phone with the app and the website on it rings once (Ofek, 24.12.2026):
// what the app tells the notification server of itself (lib/pushTokenStore).
// The server keeps the phone's browser silent only with a token AND an `appSeen`
// of the last two weeks (the website's lib/phoneBrowser appRings).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';

const ts = createRequire(import.meta.url)('typescript');
const read = (p) => fs.readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const js = (code) => ts.transpileModule(code, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS } }).outputText;

const T1 = 'ExponentPushToken[one]', T2 = 'ExponentPushToken[two]';
const HOUR = 3600e3;
const ago = (h) => new Date(Date.now() - h * HOUR).toISOString();

/** A phone (its own store) over the account's document. */
function phone(cloud, { os = 'android', refuse = () => false, kept = {}, readFails = false } = {}) {
  const p = { kept, writes: [], errors: [], heard: true, hang: false };
  const GONE = {};
  const write = (d) => {
    if (refuse(d)) throw new Error('permission-denied');
    p.writes.push(d);
    cloud.doc = Object.fromEntries(Object.entries({ ...cloud.doc, ...d }).filter(([, v]) => v !== GONE));
  };
  const snap = () => { const d = cloud.doc; return { exists: () => !!d, data: () => d }; };
  const mod = { exports: {} };
  const deps = {
    'firebase/firestore': {
      doc: () => 'ref', deleteField: () => GONE,
      getDoc: async () => { if (readFails) throw new Error('unavailable'); return snap(); },
      setDoc: async (_r, d, how) => { assert.deepEqual(how, { merge: true }); if (p.hang) return new Promise(() => {}); write(d); },
      runTransaction: async (_db, f) => f({ get: async () => snap(), update: (_r, d) => write(d), delete: () => { cloud.doc = undefined; } }),
    },
    'expo-secure-store': {
      getItemAsync: async (k) => p.kept[k] ?? null,
      setItemAsync: async (k, v) => { assert.match(k, /^[\w.-]+$/); p.kept[k] = v; },
      deleteItemAsync: async (k) => { delete p.kept[k]; },
    },
    'react-native': { Platform: { OS: os } },
    './firebase': { db: {} },
    './logError': { logError: (w) => p.errors.push(w) },
    './notifChannels': { alertsAreHeard: async () => { if (p.heard === 'fails') throw new Error('x'); return p.heard; } },
    // The queue's ten seconds are a few here.
    './within': { within: (ms, w) => { assert.equal(ms, 10_000); let t; return Promise.race([w, new Promise((_, no) => { t = setTimeout(() => no(new Error('no answer')), 40); })]).finally(() => clearTimeout(t)); } },
  };
  new Function('exports', 'require', 'module', js(read('lib/pushTokenStore.ts')))(mod.exports, (n) => deps[n] ?? assert.fail(n), mod);
  p.lib = mod.exports;
  return p;
}
const off = async () => true;

test('the token, then that the app was open here, each a write of its own; again only after twelve hours', async () => {
  const cloud = { doc: { webToken: 'W', webKind: 'phone' } };
  const p = phone(cloud);
  await p.lib.keepPhoneToken('P', T1);
  assert.deepEqual(p.writes.map((w) => Object.keys(w).sort()), [['platform', 'token', 'updatedAt'], ['appSeen']]);
  assert.ok(Math.abs(Date.now() - Date.parse(cloud.doc.appSeen)) < 5000);
  assert.deepEqual([cloud.doc.webToken, cloud.doc.webKind], ['W', 'phone']);
  await p.lib.keepPhoneToken('P', T1);
  assert.equal(p.writes.length, 2, 'said a moment ago');
  // Half a day later; a clock that was wrong; and never said (an older build put the token there).
  for (const seen of [ago(12.1), ago(-30), 'x', undefined]) {
    cloud.doc = { ...cloud.doc, appSeen: seen }; p.writes.length = 0;
    await p.lib.keepPhoneToken('P', T1);
    assert.deepEqual(p.writes.map((w) => Object.keys(w)), [['appSeen']], String(seen));
  }
});

test('rules that do not know the field, or a read that failed: the token is there all the same', async () => {
  const cloud = {};
  const p = phone(cloud, { refuse: (d) => 'appSeen' in d });
  await p.lib.keepPhoneToken('P', T1);
  assert.equal(cloud.doc.token, T1); assert.equal(cloud.doc.appSeen, undefined);
  assert.deepEqual(p.errors, ['pushTokenStore:seen']);
  const blind = {};
  await phone(blind, { readFails: true }).lib.keepPhoneToken('P', T1);
  assert.equal(blind.doc.token, T1);
  // The token itself refused: said to the caller, and "open here" is not claimed.
  const none = {};
  await assert.rejects(phone(none, { refuse: (d) => 'token' in d }).lib.keepPhoneToken('P', T1));
  assert.equal(none.doc, undefined);
});

test('alerts off in the phone\'s own settings: only the word that the app rings goes, so the browser there rings; the token stays', async () => {
  const cloud = { doc: { webToken: 'W', webKind: 'phone', calendar: true } };
  const p = phone(cloud);
  await p.lib.keepPhoneToken('P', T1);
  p.heard = false;
  await p.lib.cannotRing('P', off);
  // Allowed again in the settings, the app not opened: with the token gone nothing rang (review 24.12.2026).
  assert.deepEqual([cloud.doc.token, cloud.doc.appSeen, cloud.doc.webToken, cloud.doc.calendar], [T1, undefined, 'W', true]);
  p.writes.length = 0;
  await p.lib.cannotRing('P', off);
  assert.deepEqual(p.writes, [], 'once');
  p.heard = true;
  await p.lib.keepPhoneToken('P', T1);
  assert.ok(cloud.doc.appSeen);
});

test('another phone of the account keeps its token, and its word', async () => {
  const cloud = {};
  const a = phone(cloud), b = phone(cloud);
  await b.lib.keepPhoneToken('P', T2);
  await a.lib.keepPhoneToken('P', T1);
  b.heard = false;
  await b.lib.cannotRing('P', off);
  assert.equal(cloud.doc.token, T1); assert.ok(cloud.doc.appSeen);
  // A second phone where the app was just installed, and its alerts declined:
  // nothing is kept there, and the token may be the phone's that rings (review
  // 24.12.2026: it was deleted). Only the word that the app rings goes, once,
  // and the phone that rings says it again when it is opened.
  const y = phone(cloud);
  await y.lib.keepPhoneToken('P', T2);
  const x = phone(cloud);
  await x.lib.cannotRing('P', off);
  assert.deepEqual([cloud.doc.token, cloud.doc.appSeen], [T2, undefined]);
  await y.lib.keepPhoneToken('P', T2);
  await x.lib.cannotRing('P', off);
  assert.ok(cloud.doc.appSeen, 'once');
  // Another kind of phone's word is left alone.
  const ios = { doc: { token: T1, platform: 'ios', appSeen: ago(1) } };
  await phone(ios).lib.cannotRing('P', off);
  assert.deepEqual([ios.doc.token, !!ios.doc.appSeen], [T1, true]);
});

test('one kind of alert off or silent on the phone, the app allowed: the token stays, the browser rings', async () => {
  const cloud = { doc: { webToken: 'W', webKind: 'phone' } };
  const p = phone(cloud);
  for (const heard of [false, 'fails']) {
    p.heard = heard;
    await p.lib.keepPhoneToken('P', T1);
    assert.deepEqual([cloud.doc.token, cloud.doc.appSeen], [T1, undefined], String(heard));
  }
  p.heard = true;
  await p.lib.keepPhoneToken('P', T1);
  assert.ok(cloud.doc.appSeen, 'on again');
  // Switched off after that: taken back on the way into the app, and at the next registration.
  const allowed = async () => false;
  p.heard = false;
  await p.lib.cannotRing('P', allowed);
  assert.deepEqual([cloud.doc.token, cloud.doc.appSeen], [T1, undefined]);
  cloud.doc.appSeen = ago(1);
  await p.lib.keepPhoneToken('P', T1);
  assert.equal(cloud.doc.appSeen, undefined);
  // Never of another phone's token; and nothing at all while all is heard.
  cloud.doc = { token: T2, platform: 'android', appSeen: ago(1) };
  await p.lib.cannotRing('P', allowed);
  assert.ok(cloud.doc.appSeen);
  p.heard = true; p.writes.length = 0; cloud.doc = { token: T1, platform: 'android', appSeen: ago(1) };
  await p.lib.cannotRing('P', allowed);
  assert.deepEqual(p.writes, []);
});

test('alerts never allowed, the calendar kept: the website hears that the app keeps it, and its browser rings', async () => {
  const cloud = { doc: { webToken: 'W', webKind: 'phone' } };
  const p = phone(cloud);
  await p.lib.cannotRing('P', off);
  await p.lib.tellCalendar('P', true);
  assert.deepEqual([cloud.doc.token, cloud.doc.calendar, !!cloud.doc.appSeen], [undefined, true, true]);
  cloud.doc.appSeen = ago(13); p.writes.length = 0;
  await p.lib.tellCalendar('P', true);
  await p.lib.tellCalendar('P', true);
  assert.deepEqual(p.writes.map((w) => Object.keys(w)), [['calendar', 'appSeen']], 'said again after twelve hours, once');
  // Never beside a token: whether that one rings is not known from here.
  cloud.doc = { token: T2, platform: 'android', calendar: true };
  await p.lib.tellCalendar('P', true);
  assert.equal(cloud.doc.appSeen, undefined);
});

test('a save that never ends does not keep the next account waiting', async () => {
  const cloud = {};
  const p = phone(cloud);
  p.hang = true;
  void p.lib.keepPhoneToken('A', T1);
  await new Promise((r) => setTimeout(r, 5));
  p.hang = false;
  await p.lib.keepPhoneToken('B', T1);
  assert.equal(cloud.doc.token, T1);
});

test('a launch and a return at the same moment: allowed meanwhile, the token stays', async () => {
  const cloud = { doc: { token: T1, platform: 'android' } };
  const p = phone(cloud);
  let allowed = false;
  const quiet = p.lib.cannotRing('P', async () => !allowed);
  allowed = true;
  await Promise.all([quiet, p.lib.keepPhoneToken('P', T1)]);
  assert.equal(cloud.doc.token, T1); assert.ok(cloud.doc.appSeen);
  // A registration that took more than its turn put its token there meanwhile: "unsure" is not written over it.
  const late = phone({ doc: { token: T1, platform: 'android' } });
  await late.lib.cannotRing('P', async () => { late.kept.push_tok_P = T1; return true; });
  assert.equal(late.kept.push_tok_P, T1);
});

test('sign-out takes this phone\'s token off also when it could not be fetched, never another\'s', async () => {
  const run = async (cloud, kept, status, fetched) => {
    const p = phone(cloud, { kept });
    const deps = {
      'firebase/auth': { signOut: async () => {} },
      'firebase/firestore': { doc: () => 'ref', runTransaction: async (_d, f) => f({ get: async () => ({ exists: () => false }), update: () => {} }) },
      'expo-notifications': { getPermissionsAsync: async () => ({ status }), getExpoPushTokenAsync: async () => { if (!fetched) throw new Error('offline'); return { data: fetched }; } },
      'expo-constants': { __esModule: true, default: { expoConfig: { slug: 'x' } } },
      './firebase': { auth: { currentUser: { uid: 'P' } }, db: {} },
      './pushTokenStore': p.lib, './logError': { logError: (w, e) => assert.fail(`${w} ${e}`) },
      './translateMessage': { translator: { forget: async () => {} } }, './dayBeforeReminder': { forgetDayBefore: async () => {} },
      'react-native': { Platform: { OS: 'android' } },
    };
    const mod = { exports: {} };
    new Function('exports', 'require', 'module', js(read('lib/signOutDevice.ts')))(mod.exports, (n) => deps[n] ?? assert.fail(n), mod);
    await mod.exports.signOutOfDevice();
    return cloud.doc;
  };
  const doc = () => ({ doc: { token: T1, platform: 'android', appSeen: ago(1), webToken: 'W' } });
  assert.deepEqual(await run(doc(), {}, 'granted', T1), { webToken: 'W' });
  assert.deepEqual(await run(doc(), { push_tok_P: T1 }, 'granted', null), { webToken: 'W' });
  assert.equal((await run(doc(), { push_tok_P: T2 }, 'granted', null)).token, T1);
  assert.equal((await run(doc(), {}, 'granted', null)).token, T1, 'not known whose: left');
  assert.deepEqual(await run(doc(), {}, 'denied', null), { webToken: 'W' });
  // Alerts off here, and another phone of the account rings (review 24.12.2026).
  assert.equal((await run(doc(), { push_tok_P: 'none' }, 'denied', null)).token, T1);
  assert.equal((await run(doc(), { push_tok_P: 'unsure' }, 'denied', T2)).token, T1);
  assert.deepEqual(await run(doc(), { push_tok_P: 'unsure' }, 'denied', T1), { webToken: 'W' });
});

test('wired: every way into registration keeps the token through keepPhoneToken, and a refusal is told', () => {
  const layout = read('app/_layout.tsx');
  const body = layout.slice(layout.indexOf('async function registerPushToken'), layout.indexOf('export default function'));
  assert.equal(body.match(/await keepPhoneToken\(uid, (offToken|token)\)/g)?.length, 2);
  assert.equal(body.match(/await phoneIsSilent\(uid\)/g)?.length, 2);
  assert.doesNotMatch(body, /pushTokenDoc|pushTokenRef/);
  // "Not asked yet" is not "off": nothing is taken out while the question is open.
  assert.match(layout, /const phoneIsSilent = [^;]*status === 'denied'/);
  // On every return to the app, before the ten minutes are looked at.
  assert.match(layout, /pushRegisteredFor\.current !== uid\) return;\n\s*void phoneIsSilent\(uid\);[^\n]*\n\s*if \(Date\.now\(\) - pushRefreshedAt/);
  assert.match(read('lib/pushSwitch.ts'), /await keepPhoneToken\(uid, token\)/);
});

test('heard: every channel at DEFAULT or above on Android, sound and alerts on an iPhone', async () => {
  const run = async (os, { levels = [], ios, status = 'granted' } = {}) => {
    const mod = { exports: {} };
    let i = 0;
    const deps = { 'react-native': { Platform: { OS: os } }, 'expo-notifications': { AndroidImportance: { NONE: 2, LOW: 4, DEFAULT: 5, HIGH: 6, MAX: 7 }, getNotificationChannelAsync: async () => { const l = levels[i++]; return l === null ? null : { importance: l }; }, getPermissionsAsync: async () => ({ status, ios }) } };
    new Function('exports', 'require', 'module', js(read('lib/notifChannels.ts')))(mod.exports, (n) => deps[n] ?? assert.fail(n), mod);
    return mod.exports.alertsAreHeard();
  };
  assert.equal(await run('android', { levels: [6, 7, 7] }), true);
  assert.equal(await run('android', { levels: [6, null, 7] }), true, 'not made yet');
  for (const bad of [2, 3, 4, 0]) assert.equal(await run('android', { levels: [6, bad, 7] }), false, String(bad));
  assert.equal(await run('ios', { ios: { allowsSound: true, allowsAlert: true } }), true);
  assert.equal(await run('ios', {}), true);
  // Android's channels say HIGH also while the app as a whole may not alert.
  for (const status of ['denied', 'undetermined']) { assert.equal(await run('android', { levels: [6, 7, 7], status }), false); assert.equal(await run('ios', { status }), false); }
  assert.equal(await run('ios', { ios: { allowsSound: false, allowsAlert: true } }), false);
  assert.equal(await run('ios', { ios: { allowsSound: true, allowsAlert: false } }), false);
});
