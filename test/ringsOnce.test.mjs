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
      'expo-notifications': { getPermissionsAsync: async () => ({ status }), getExpoPushTokenAsync: async () => { if (!fetched) throw new Error('offline'); return { data: fetched }; }, dismissAllNotificationsAsync: async () => {} },
      'expo-constants': { __esModule: true, default: { expoConfig: { slug: 'x' } } },
      './firebase': { auth: { currentUser: { uid: 'P' } }, db: {} },
      './pushTokenStore': p.lib, './logError': { logError: (w, e) => assert.fail(`${w} ${e}`) },
      './phoneUnlink': { leftOn: async () => assert.fail('taken off, so nothing is left'), unlinkPhone: async () => {} },
      './translateMessage': { translator: { forget: async () => {} } }, './dayBeforeReminder': { forgetDayBefore: async () => {} },
      './iconBadge': { iconBadge: async () => {} }, 'react-native': { Platform: { OS: 'android' } }, './guestIntent': { clearIntent() {} },
    };
    const mod = { exports: {} };
    new Function('exports', 'require', 'module', js(read('lib/signOutDevice.ts')))(mod.exports, (n) => deps[n] ?? assert.fail(n), mod);
    await mod.exports.signOutOfDevice();
    return cloud.doc;
  };
  const doc = () => ({ doc: { token: T1, platform: 'android', appSeen: ago(1), webToken: 'W' } });
  assert.deepEqual(await run(doc(), {}, 'granted', T1), { webToken: 'W' });
  // …and all the browsers of the account, should that one be missing there.
  const all = doc(); delete all.doc.webToken; all.doc.webTokens = ['computer:W'];
  assert.deepEqual(await run(all, {}, 'granted', T1), { webTokens: ['computer:W'] });
  assert.deepEqual(await run(doc(), { push_tok_P: T1 }, 'granted', null), { webToken: 'W' });
  assert.equal((await run(doc(), { push_tok_P: T2 }, 'granted', null)).token, T1);
  assert.equal((await run(doc(), {}, 'granted', null)).token, T1, 'not known whose: left');
  assert.deepEqual(await run(doc(), {}, 'denied', null), { webToken: 'W' });
  // Alerts off here, and another phone of the account rings (review 24.12.2026).
  assert.equal((await run(doc(), { push_tok_P: 'none' }, 'denied', null)).token, T1);
  assert.equal((await run(doc(), { push_tok_P: 'unsure' }, 'denied', T2)).token, T1);
  assert.deepEqual(await run(doc(), { push_tok_P: 'unsure' }, 'denied', T1), { webToken: 'W' });
});

// ── Signed out with no connection (24.12.2026) ──────────────────────────────
/** lib/phoneUnlink and lib/signOutDevice on a phone: `p.did` is what was done to it, in order. */
function unlinking(kept = {}) {
  const p = { kept, did: [], errors: [], told: [], online: false, slow: null, answer: { ok: true } };
  const timer = globalThis.setTimeout;
  const deps = {
    'expo-secure-store': { getItemAsync: async (k) => p.kept[k] ?? null, setItemAsync: async (k, v) => { p.kept[k] = v; }, deleteItemAsync: async (k) => { delete p.kept[k]; } },
    'expo-notifications': {
      getPermissionsAsync: async () => ({ status: 'granted' }),
      getExpoPushTokenAsync: async () => { throw new Error('offline'); },
      setAutoServerRegistrationEnabledAsync: async (on) => { p.did.push(`auto ${on}`); },
      dismissAllNotificationsAsync: () => { p.did.push('off the screen'); if (p.noDismiss) throw new Error('not on this phone'); return p.stuck ?? Promise.resolve(); },
      unregisterForNotificationsAsync: async () => { p.did.push('unregister'); await p.slow; if (p.refuses) throw new Error('SERVICE_NOT_AVAILABLE'); },
    },
    './logError': { logError: (w) => p.errors.push(w) },
    './notify': { notify: async (e) => { p.told.push(e); return p.answer; } },
    './within': { within: async (ms, w) => { assert.equal(ms, 20_000); return w; } },
    'firebase/auth': { signOut: async () => { p.did.push(`signed out, kept: ${p.kept.push_unlink ?? ''}`); } },
    'firebase/firestore': { doc: () => 'ref', runTransaction: async () => {} },
    'expo-constants': { __esModule: true, default: { expoConfig: { slug: 'x' } } },
    './firebase': { auth: { currentUser: { uid: 'P' } }, db: {} },
    './pushTokenStore': { tokenPutHere: async () => p.mine ?? T1, clearPhoneToken: () => (p.online ? Promise.resolve() : new Promise(() => {})) },
    './translateMessage': { translator: { forget: async () => {} } }, './dayBeforeReminder': { forgetDayBefore: async () => {} },
    './iconBadge': { iconBadge: async (n) => { p.did.push(`icon ${n}`); } }, 'react-native': { Platform: { OS: 'android' } }, './guestIntent': { clearIntent() {} },
  };
  const at = (f) => { const mod = { exports: {} }; new Function('exports', 'require', 'module', 'setTimeout', js(read(f)))(mod.exports, (n) => deps[n] ?? assert.fail(n), mod, (g, ms) => timer(g, ms >= 4000 ? 20 : ms)); return mod.exports; };
  deps['./phoneUnlink'] = p.lib = at('lib/phoneUnlink.ts');
  p.signOut = () => at('lib/signOutDevice.ts').signOutOfDevice();
  p.mark = () => JSON.parse(p.kept.push_unlink ?? 'null');
  return p;
}

test('signed out with no connection: the phone lets go of its address, Expo\'s own registration first, and it is remembered', async () => {
  const p = unlinking();
  await p.signOut();
  assert.deepEqual(p.did, ['auto false', 'unregister', 'icon 0', 'off the screen', 'signed out, kept: {"who":["P"],"off":true}']);
  // With a connection, or with no address of this phone there: as it always was.
  for (const more of [{ online: true }, { mine: '' }]) {
    const q = Object.assign(unlinking(), more);
    await q.signOut();
    assert.deepEqual([q.did, q.mark()], [['icon 0', 'off the screen', 'signed out, kept: '], null], JSON.stringify(more));
  }
});

// 24.12.2026: a chat's words and a client's name stayed on the screen of the phone.
test('what rang for the account goes off the screen before it signs out, and nothing about that keeps it from signing out', async () => {
  for (const [more, errors] of [[{}, []], [{ noDismiss: true }, ['signOutOfDevice:shown']], [{ stuck: new Promise(() => {}) }, ['signOutOfDevice:shown']]]) {
    const p = Object.assign(unlinking(), { online: true }, more);
    await p.signOut();
    assert.deepEqual([p.did, p.errors], [['icon 0', 'off the screen', 'signed out, kept: '], errors]);
  }
});

// ── The number on an iPhone's icon (24.12.2026) ─────────────────────────────
// The builds before this one write `appSeen` as well, and never take the number off:
// the server sends one only where it ends in "+00:00" (worker/notify.js tokensOf).
test('an iPhone says in what form it writes when it was open that it takes the number off its icon', async () => {
  for (const [os, end] of [['ios', /T[\d:.]+\+00:00$/], ['android', /T[\d:.]+Z$/]]) {
    const cloud = {};
    const p = phone(cloud, { os });
    await p.lib.keepPhoneToken('P', T1);
    assert.match(cloud.doc.appSeen, end, os);
    assert.ok(cloud.doc.appSeen.length <= 40 && Math.abs(Date.now() - Date.parse(cloud.doc.appSeen)) < 5000);
    p.writes.length = 0;
    await p.lib.keepPhoneToken('P', T1);
    assert.deepEqual(p.writes, [], 'said lately');
  }
  const cal = {};
  await phone(cal, { os: 'ios' }).lib.tellCalendar('P', true);
  assert.match(cal.doc.appSeen, /\+00:00$/);
});

test('the number on the icon: unread chats, an iPhone only, and written only when it says something else', async () => {
  const did = [];
  let on = 0, down = false;
  const icon = (OS) => {
    const mod = { exports: {} };
    const deps = { 'react-native': { Platform: { OS } }, './logError': { logError: (w) => did.push(w) }, 'expo-notifications': {
      getBadgeCountAsync: async () => { if (down) throw new Error('x'); return on; }, setBadgeCountAsync: async (n) => { did.push(n); on = n; return true; } } };
    new Function('exports', 'require', 'module', js(read('lib/iconBadge.ts')))(mod.exports, (n) => deps[n] ?? assert.fail(n), mod);
    return mod.exports;
  };
  const p = icon('ios');
  const c = (unreadBy, deletedFor = []) => ({ unreadBy, deletedFor });
  assert.equal(p.unreadChats([c(['me']), c(['me', 'x']), c(['x']), c([]), c(['me'], ['me']), c(['me'], ['x'])], 'me'), 3);
  // Nothing known yet: what the last alert put there stays.
  on = 4; await p.iconBadgeAgain(); assert.deepEqual(did, []);
  await p.iconBadge(2); await p.iconBadge(2); await p.iconBadgeAgain();
  assert.deepEqual(did, [2]);
  // An alert that came in between, and what it told of was read elsewhere.
  on = 3; await p.iconBadgeAgain(); await p.iconBadge(0); await p.iconBadge(0);
  assert.deepEqual(did, [2, 2, 0]);
  down = true; await p.iconBadge(1); down = false;
  assert.deepEqual(did, [2, 2, 0, 'iconBadge'], 'nothing thrown at whoever asked');
  // On Android a 0 takes every alert of the app off the screen.
  did.length = 0; on = 5;
  const a = icon('android');
  await a.iconBadge(0); await a.iconBadge(3); await a.iconBadgeAgain();
  assert.deepEqual(did, []);
  // No other place sets it; the chats' listener tells it on every answer of the server, the first one too.
  for (const f of ['app/_layout.tsx', 'app/home.tsx', 'app/profile.tsx', 'app/messages.tsx', 'app/admin.tsx', 'lib/signOutDevice.ts']) assert.doesNotMatch(read(f), /BadgeCountAsync/, f);
  const layout = read('app/_layout.tsx');
  const heard = layout.slice(layout.indexOf("if (kind === 'same' || kind === 'cache') return;"));
  assert.ok(heard.indexOf('void iconBadge(unreadChats(docs, uid));') > 0 && heard.indexOf('void iconBadge(unreadChats(docs, uid));') < heard.indexOf('if (!inited)'));
});

test('…tried again at the next start until it has, and never when nothing was left', async () => {
  const p = Object.assign(unlinking(), { refuses: true });
  await p.signOut();
  assert.deepEqual(p.mark(), { who: ['P'], off: false });
  p.did.length = 0;
  await p.lib.unlinkPhone();
  p.refuses = false;
  await Promise.all([p.lib.unlinkPhone(), p.lib.unlinkPhone()]);
  await p.lib.unlinkPhone();
  assert.deepEqual(p.did, ['auto false', 'unregister', 'auto false', 'unregister'], 'one at a time, and once it is done no more');
  const none = unlinking();
  await none.lib.unlinkPhone();
  assert.deepEqual(none.did, []);
});

test('a sign-in waits for one that is still under way, and tells the server whose the phone was', async () => {
  let done;
  const p = unlinking({ push_unlink: JSON.stringify({ who: ['A', 'B'], off: false }) });
  p.slow = new Promise((r) => { done = r; });
  const work = p.lib.unlinkPhone();
  let over = false;
  const wait = p.lib.unlinkOver().then(() => { over = true; });
  await new Promise((r) => setTimeout(r, 5));
  assert.equal(over, false);
  done(); await work; await wait;
  // Not heard: said again at the next start. Heard: over.
  p.answer = { ok: false };
  await p.lib.phoneIsMine('B');
  assert.deepEqual([p.told, p.mark().who], [[{ event: 'phone_moved', from: ['A'] }], ['A', 'B']]);
  p.answer = { ok: true };
  await p.lib.phoneIsMine('B');
  await p.lib.phoneIsMine('B');
  assert.deepEqual([p.told.length, p.mark()], [2, null]);
  // The same account again: nothing to tell.
  const own = unlinking({ push_unlink: JSON.stringify({ who: ['P'], off: true }) });
  await own.lib.phoneIsMine('P');
  assert.deepEqual([own.told, own.mark()], [[], null]);
  const layout = read('app/_layout.tsx');
  assert.match(layout, /=== 'android'\) return;\n {2}await unlinkOver\(\);\n {2}try \{/);
  assert.equal(layout.match(/\.then\(\(\) => \{ void phoneIsMine\(uid\); \}\)/g).length, 2);
  assert.match(layout, /pushRegisteredFor\.current = null;\n\s*void unlinkPhone\(\);/);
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
