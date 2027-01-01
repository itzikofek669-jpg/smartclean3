// The account itself (Ofek, 24.12.2026): the address that stays on the sign-in form,
// an address typed wrong at sign-up and put right, a new password by mail, and an
// account deleted on a line that fell. The app's own screens and files, drawn or run
// on stand-ins. Nothing goes out. The website's side is in test/accountForms.test.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { cut } from './miniReact.mjs';
import { elements, loadLib, mount, parts, screenPart, wordsOf } from './drawn.mjs';
import * as statusChange from '../.tsbuild/statusChange.mjs';
import * as validate from '../.tsbuild/validate.mjs';
import * as withinLib from '../.tsbuild/within.mjs';
import { mustVerifyEmail } from '../.tsbuild/verifyRule.mjs';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
/** Every text is its own name. */
const words = new Proxy({ types: {}, cities: {} }, { get: (o, k) => (k in o ? o[k] : String(k)) });
const COLORS = new Proxy({}, { get: (_o, k) => String(k) });
const no = (code) => Object.assign(new Error(`Firebase: Error (${code}).`), { code });

/** What the phone keeps. */
const keeps = (first = {}) => {
  const has = { ...first };
  return { has, getItemAsync: async (k) => has[k] ?? null, setItemAsync: async (k, v) => { has[k] = v; }, deleteItemAsync: async (k) => { delete has[k]; } };
};
const said = () => { const alerts = []; return { alerts, Alert: { alert: (...a) => { alerts.push(a); } } }; };
const native = (more = {}) => parts({ StyleSheet: { create: (x) => x, flatten: (x) => Object.assign({}, ...[x].flat(9).filter(Boolean)), absoluteFill: {} }, Platform: { OS: 'android' }, Keyboard: { addListener: () => ({ remove() {} }) }, ...more });
const reactOn = (hooks) => ({ __esModule: true, default: {}, ...hooks, useMemo: (f) => f(), useSyncExternalStore: (_s, get) => get() });
const LOOKS = { './topInset': { topInset: () => 0 }, './buttonStyles': loadLib('lib/buttonStyles.ts', {}) };
const up = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k.replace('./', '../lib/'), v]));
const field = (rig, label) => rig.all().find((e) => e.type === 'TextInput' && e.props.accessibilityLabel === label);
const type = (rig, label, text) => { const f = field(rig, label); assert.ok(f, `a field "${label}"`); f.props.onChangeText(text); return rig.draw(); };

// ── The sign-in form ────────────────────────────────────────────────────────
/** app/login on a phone that keeps `store`, and a server that answers as `says`. */
function signInForm(store, { signIn = async () => {}, reset = async () => {}, lang = 'he' } = {}) {
  const { alerts, Alert } = said();
  const auth = { currentUser: null };
  const rig = mount((hooks) => loadLib('app/login.tsx', {
    react: reactOn(hooks), 'react-native': native({ Alert }), 'expo-router': { useRouter: () => ({ canGoBack: () => false, replace() {}, push() {} }) },
    'firebase/auth': { signInWithEmailAndPassword: (_a, e, p) => signIn(e, p) },
    '../lib/resetMail': loadLib('lib/resetMail.ts', { 'firebase/auth': { sendPasswordResetEmail: (_a, e) => reset(e) }, './firebase': { auth } }),
    'firebase/firestore': {}, 'expo-secure-store': store, 'react-native-safe-area-context': { useSafeAreaInsets: () => ({ top: 0 }) },
    '../lib/trNow': { isRtlNow: () => true, trNow: (k) => k }, '../lib/DirTextInput': { __esModule: true, default: 'TextInput' }, '../lib/HeaderButton': { __esModule: true, default: 'HeaderButton' },
    '../lib/firebase': { auth, db: {} }, '../lib/logError': { logError: () => {} }, '../lib/translations': {}, '../assets/images/logo-ui.png': 1,
    '../lib/LanguageContext': { useLanguage: () => ({ t: words, lang, setLang() {}, isRTL: true }), T: 'T', useAppColors: () => COLORS, rtlRows: (x) => x }, ...up(LOOKS),
  }).default, {});
  return { rig, alerts, auth };
}

test('no "remember me": the address of every sign-in is there the next time, and never the password', async () => {
  const store = keeps({ remember_pass: 'old' });
  const { rig, alerts } = signInForm(store);
  await rig.answered();
  assert.ok(!rig.texts().some((x) => /remember/i.test(x)), rig.texts().join(' | '));
  assert.equal(field(rig, 'emailLabel').props.value, '');
  type(rig, 'emailLabel', ' dana@x.co '); type(rig, 'passwordLabel', 'secret12');
  rig.press('loginBtn');
  await rig.answered();
  assert.deepEqual([store.has, alerts], [{ remember_email: 'dana@x.co' }, []], 'the address alone, trimmed');
  // The next time the form opens it is there.
  const next = signInForm(store);
  await next.rig.answered();
  assert.deepEqual([field(next.rig, 'emailLabel').props.value, field(next.rig, 'passwordLabel').props.value], ['dana@x.co', '']);
  // Refused: what is kept stays what it was. And storage that fails is not a sign-in that failed.
  const bad = signInForm(store, { signIn: async () => { throw no('auth/invalid-credential'); } });
  await bad.rig.answered();
  type(bad.rig, 'emailLabel', 'other@x.co'); type(bad.rig, 'passwordLabel', 'x');
  bad.rig.press('loginBtn'); await bad.rig.answered();
  assert.equal(store.has.remember_email, 'dana@x.co');
  const shut = signInForm({ getItemAsync: async () => { throw new Error('shut'); }, setItemAsync: async () => { throw new Error('shut'); }, deleteItemAsync: async () => { throw new Error('shut'); } });
  await shut.rig.answered();
  type(shut.rig, 'emailLabel', 'a@x.co'); type(shut.rig, 'passwordLabel', 'x');
  shut.rig.press('loginBtn'); await shut.rig.answered();
  assert.deepEqual(shut.alerts, []);
});

test('a password mail that was refused says why, and "not found" only for an address that is not there', async () => {
  let says = ''; const mails = [];
  const { rig, alerts, auth } = signInForm(keeps(), { lang: 'ru', reset: async (to) => { if (says) throw no(says); mails.push(to); } });
  await rig.answered();
  rig.press('forgotPasswordBtn');
  assert.deepEqual(alerts.at(-1), ['error', 'enterEmailFirst']);
  type(rig, 'emailLabel', ' a@b.co ');
  for (const [code, words] of [['auth/too-many-requests', 'loginErrTooMany'], ['auth/quota-exceeded', 'loginErrTooMany'], ['auth/network-request-failed', 'loginErrNetwork'], ['auth/user-not-found', 'emailNotFound'], ['auth/invalid-email', 'loginErrInvalidEmail'], ['auth/internal-error', 'resetNotSent']]) {
    says = code;
    rig.press('forgotPasswordBtn'); await rig.answered();
    assert.deepEqual(alerts.at(-1), ['error', words], code);
  }
  says = '';
  rig.press('forgotPasswordBtn'); await rig.answered();
  assert.deepEqual([alerts.at(-1), mails, auth.languageCode], [['resetSentTitle', 'resetSentMsg'], ['a@b.co'], 'ru']);
});

test('signing out leaves the address, by every way out; deleting the account takes it', async () => {
  const outs = {
    home: ['app/home.tsx', 'const leaveAccount = async () => {', '\n  };\n', 'leaveAccount'],
    admin: ['app/admin.tsx', 'const handleLogout = () => {', '\n  };\n', 'handleLogout'],
    gate: ['lib/EmailVerifyGate.tsx', 'const leave = async () => {', '\n  };\n', 'leave'],
    deleted: ['app/profile.tsx', 'const runDeleteAccount = async () => {', '\n  };\n', 'runDeleteAccount'],
  };
  for (const [name, [file, from, to, fn]] of Object.entries(outs)) {
    const SecureStore = keeps({ remember_email: 'dana@x.co', remember_pass: 'old' });
    let out = 0;
    const Alert = { alert: (_a, _b, buttons) => buttons?.find((b) => b.style === 'destructive')?.onPress() };
    await screenPart(cut(read(file), from, to, name), fn, {
      SecureStore, Alert, router: {}, t: words, signOutOfDevice: async () => { out += 1; }, toFront() {}, setSignedOutTo() {}, setDeletingAccount() {}, deleteMyAccount: async () => 'done', trNow: (k) => k,
    })();
    for (let n = 0; n < 12; n++) await null;
    assert.deepEqual([name, SecureStore.has, out], [name, name === 'deleted' ? {} : { remember_email: 'dana@x.co' }, 1]);
    if (name === 'deleted') continue;
    // And so a phone somebody signed out of is still one that was used here (its language is not guessed again).
    const used = screenPart(cut(read('lib/LanguageContext.tsx'), 'async function usedHereBefore(): Promise<boolean> {', '\n}\n', 'used here before'), 'usedHereBefore', {
      SecureStore, AsyncStorage: { multiGet: async (k) => k.map((x) => [x, null]) }, auth: { authStateReady: async () => {}, currentUser: null },
    });
    assert.equal(await used(), true, name);
  }
});

// ── An address typed wrong at sign-up ───────────────────────────────────────
const TYPO = 'dana@gmial.com', RIGHT = 'dana@gmail.com';
/**
 * The verification screen of an account signed up with a wrong address. `server`:
 * what /fix-email does. The sign-in service knows the addresses of `accounts`; an
 * account whose address was changed has a session that is over, and asked again the
 * SDK signs it out.
 */
function atTheDoor(t, server = {}) {
  const told = [];
  const world = { server, line: '', confirmed: '', noMail: false, accounts: { [TYPO]: { uid: 'u1', password: 'abcdef12' } }, wrote: [] };
  const auth = { currentUser: null };
  const line = () => { if (world.line) throw no(world.line); };
  const session = (email) => {
    const me = { uid: 'u1', email, emailVerified: false, metadata: { creationTime: new Date().toISOString() }, getIdToken: async () => 'x',
      reload: async () => { told.push('reload'); line(); if (world.accounts[email]?.uid !== 'u1') { if (auth.currentUser === me) { told.push('out'); auth.currentUser = null; } throw no('auth/user-token-expired'); } me.emailVerified = world.confirmed === email; } };
    return me;
  };
  auth.currentUser = session(TYPO);
  const enter = (email, password) => { line(); if (world.accounts[email]?.password !== password) throw no('auth/invalid-credential'); };
  const sdk = {
    EmailAuthProvider: { credential: (email, password) => ({ email, password }) },
    reauthenticateWithCredential: async (_u, c) => enter(c.email, c.password),
    signInWithEmailAndPassword: async (_a, email, password) => { enter(email, password); told.push('in'); auth.currentUser = session(email); return { user: auth.currentUser }; },
    onAuthStateChanged: () => () => {},
  };
  const real = { fetch: globalThis.fetch, setInterval: globalThis.setInterval, clearInterval: globalThis.clearInterval };
  const turns = new Set();
  Object.assign(globalThis, {
    fetch: async (url, o) => {
      const now = world.server; const { email } = JSON.parse(o.body);
      told.push(`${url.split('/').pop()}: ${email}`);
      if (now.waits) await new Promise((go) => { world.answer = go; });
      if (!now.status) { const [old] = Object.entries(world.accounts).find(([, a]) => a.uid === 'u1'); const a = world.accounts[old]; delete world.accounts[old]; world.accounts[email] = a; }
      if (now.drops) world.line = 'auth/network-request-failed';
      if (now.lost) throw new TypeError('Network request failed');
      return { status: now.status ?? 200, json: async () => ({ error: now.error }) };
    },
    setInterval: (f) => { turns.add(f); return f; }, clearInterval: (f) => { turns.delete(f); },
  });
  t.after(() => Object.assign(globalThis, real));
  const store = keeps({ remember_email: TYPO });
  let back = () => {};
  const fixEmail = loadLib('lib/fixEmail.ts', { 'firebase/auth': sdk, './firebase': { auth }, './notify': { NOTIFY_URL: 'https://server.test' }, './validate': validate, './within': withinLib });
  const rig = mount((hooks) => loadLib('lib/EmailVerifyGate.tsx', {
    react: reactOn(hooks), 'react-native': native({ AppState: { addEventListener: (_e, f) => { back = f; return { remove() {} }; } }, Linking: {} }), 'firebase/auth': sdk, 'expo-secure-store': store,
    'firebase/firestore': { doc: (_db, ...p) => p.join('/'), updateDoc: async (p, d) => { world.wrote.push([p, d]); } }, './firebase': { auth, db: {} },
    './signOutDevice': { signOutOfDevice: async () => { told.push('out'); } }, './emailVerification': { mustVerifyEmail, sendVerificationEmail: async (u) => { if (world.noMail) throw no('auth/too-many-requests'); told.push(`mail: ${u.email}${u === auth.currentUser ? '' : ' (the old session)'}`); } },
    './LanguageContext': { useLanguage: () => ({ t: words, lang: 'he', isRTL: true }), T: 'T', useAppColors: () => COLORS }, './BackIcon': {}, './logError': { logError() {} }, './buttonStyles': LOOKS['./buttonStyles'],
    './screenCover': { useCoverScreen() {} }, './authRoute': { setSignedOutTo: (to) => told.push(`to ${to}`) }, './signUpHold': { useSignUpHeld: () => false }, './guestIntent': { keepIntent: (uid) => { world.keptFor = uid; } }, './fixEmail': fixEmail, './statusChange': statusChange, './DirTextInput': { __esModule: true, default: 'TextInput' },
  }).default, {});
  const settle = async () => { for (let n = 0; n < 40; n++) await new Promise((go) => setImmediate(go)); return rig.draw(); };
  return {
    rig, told, world, store, auth, settle,
    /** The app is come back to, and the clock turns. */
    comeBack: () => { back('active'); for (const f of turns) f(); return settle(); },
    async fixTo(email = RIGHT, password = 'abcdef12') {
      if (!field(rig, 'fixEmailLabel')) rig.press('fixEmailLink');
      type(rig, 'fixEmailLabel', email); type(rig, 'fixEmailPassLabel', password);
      rig.press('fixEmailBtn');
      return settle();
    },
  };
}

test('a wrong address is put right on the same account: the new one is shown, mailed, and lets in by itself', async (t) => {
  const it = atTheDoor(t);
  assert.ok(it.rig.says(TYPO));
  it.rig.press('fixEmailLink');
  const box = field(it.rig, 'fixEmailLabel').props;
  assert.deepEqual([box.value, box.keyboardType, box.autoCapitalize, box.autoCorrect], [TYPO, 'email-address', 'none', false], 'a typo is one letter: the address is there to correct');
  assert.equal(field(it.rig, 'fixEmailPassLabel').props.secureTextEntry, true);
  // Over the keyboard, and pressed with it open.
  assert.ok(it.rig.all().some((e) => e.type === 'KeyboardAvoidingView') && it.rig.all().some((e) => e.type === 'ScrollView' && e.props.keyboardShouldPersistTaps === 'handled'));
  await it.fixTo('  Dana@Gmail.com ');
  assert.ok(it.rig.says(RIGHT) && it.rig.says('fixEmailDone') && !it.rig.says(TYPO), it.rig.texts().join(' | '));
  assert.deepEqual(it.told, [`fix-email: ${RIGHT}`, 'in', `mail: ${RIGHT}`]);
  assert.equal(it.store.has.remember_email, RIGHT, 'the sign-in form opens with it from now on');
  await it.comeBack();
  assert.ok(it.rig.says(RIGHT), 'let in before the mail was opened');
  it.world.confirmed = RIGHT;
  await it.comeBack();
  assert.deepEqual([it.rig.texts(), it.told.includes('out')], [[], false], 'in, with no sign-in form');
  assert.deepEqual(it.world.wrote[0], ['users/u1', { emailVerified: true }]);
});

test('fixing an address: a wrong password, and each answer of the server, say their own words', async (t) => {
  const it = atTheDoor(t, { status: 409, error: 'taken' });
  for (const [email, password, says] of [[RIGHT, 'nope1234', 'errWrongPassword'], [RIGHT, '', 'loginFillBoth'], ['dana@gmail', 'abcdef12', 'regErrInvalidEmail']]) {
    await it.fixTo(email, password);
    assert.ok(it.rig.says(says), `${says}: ${it.rig.texts().join(' | ')}`);
  }
  assert.deepEqual(it.told, [], 'the server is not asked, and nobody is signed out');
  for (const [status, error, says] of [[409, 'taken', 'fixEmailTaken'], [429, 'too many', 'fixEmailTooMany'], [502, 'server error', 'fixEmailFailed'], [403, 'account blocked', 'fixEmailFailed'], [400, 'email', 'regErrInvalidEmail']]) {
    it.world.server = { status, error };
    await it.fixTo();
    assert.ok(it.rig.says(says), `${status} ${says}: ${it.rig.texts().join(' | ')}`);
  }
  for (const [code, says] of [['auth/too-many-requests', 'loginErrTooMany'], ['auth/network-request-failed', 'stNoNet']]) {
    it.world.line = code;
    await it.fixTo();
    assert.ok(it.rig.says(says), says);
  }
  it.world.line = '';
  it.rig.press('cancel');
  assert.ok(it.rig.says(TYPO) && !it.told.includes('out'));
  // The same address: the mail again. Confirmed by now: in.
  await it.fixTo(TYPO);
  assert.ok(it.rig.says('verifyEmailResent') && it.told.at(-1) === `mail: ${TYPO}`);
  it.world.server = { status: 409, error: 'verified' }; it.world.confirmed = TYPO;
  await it.fixTo();
  assert.deepEqual(it.rig.texts(), []);
});

test('fixing an address: the server\'s answer lost on the way is asked of the sign-in, and nothing signs her out meanwhile', async (t) => {
  const it = atTheDoor(t, { lost: true });
  await it.fixTo();
  assert.ok(it.rig.says('fixEmailDone') && it.rig.says(RIGHT));
  // The line gone for the sign-in too: said, and coming back to the app does not end the session.
  const two = atTheDoor(t, { lost: true, drops: true });
  await two.fixTo();
  assert.ok(two.rig.says('stNoNet'));
  two.world.line = '';
  await two.comeBack();
  assert.deepEqual(two.told, [`fix-email: ${RIGHT}`]);
  // Pressed again: the old address is nobody's by now, and it is not "wrong password".
  await two.fixTo();
  assert.ok(two.rig.says('fixEmailDone'), two.rig.texts().join(' | '));
  assert.deepEqual(two.told, [`fix-email: ${RIGHT}`, 'in', `mail: ${RIGHT}`]);
  // While it runs nothing is asked of the account either.
  const three = atTheDoor(t, { waits: true });
  await three.fixTo();
  await three.comeBack();
  assert.equal(three.rig.button('…').props.disabled, true);
  three.world.answer();
  await three.settle();
  assert.deepEqual([three.told, three.rig.says('fixEmailDone')], [[`fix-email: ${RIGHT}`, 'in', `mail: ${RIGHT}`], true]);
});

test('fixing an address: a mail that did not go is said, and a sign-in that did not go through ends at the form with the new address', async (t) => {
  const it = atTheDoor(t);
  it.world.noMail = true;
  await it.fixTo();
  assert.ok(it.rig.says('fixEmailNotSent') && it.rig.says(RIGHT));
  const two = atTheDoor(t, { drops: true });
  await two.fixTo();
  assert.ok(two.rig.says('fixEmailSignIn') && two.rig.says(RIGHT) && !two.rig.says('verifyEmailResend'), two.rig.texts().join(' | '));
  two.world.line = '';
  await two.comeBack();
  assert.deepEqual(two.told, [`fix-email: ${RIGHT}`], 'asked again, the session that is over would only sign her out');
  two.rig.press('backToLogin');
  await two.settle();
  assert.deepEqual([two.told.slice(1), two.store.has.remember_email], [['to /login', 'out'], RIGHT]);
});

test('"I have verified" answers: "not yet", or that there is no connection; the clock says nothing', async (t) => {
  const it = atTheDoor(t);
  await it.comeBack();
  assert.ok(!it.rig.says('verifyEmailNotYet'));
  it.rig.press('verifyEmailContinue');
  assert.equal(it.rig.button('verifyEmailContinue').props.disabled, true, 'busy');
  await it.settle();
  assert.ok(it.rig.says('verifyEmailNotYet'));
  it.world.line = 'auth/network-request-failed';
  it.rig.press('verifyEmailContinue');
  await it.settle();
  assert.ok(it.rig.says('stNoNet') && !it.rig.says('verifyEmailNotYet'));
  it.world.line = ''; it.world.confirmed = TYPO;
  it.rig.press('verifyEmailContinue');
  await it.settle();
  assert.deepEqual(it.rig.texts(), []);
});

// ── A new password by mail, and deleting the account ────────────────────────
/** The end of the profile: "change password" over "delete account". */
function endOfProfile(t, { reset = async () => {}, remove = async () => 'done' } = {}) {
  const src = read('app/profile.tsx');
  const { alerts, Alert } = said();
  const out = [];
  const store = keeps({ remember_email: 'a@b.co' });
  const later = [];
  const auth = { currentUser: { uid: 'u1', email: 'a@b.co' } };
  const { sendResetMail } = loadLib('lib/resetMail.ts', { 'firebase/auth': { sendPasswordResetEmail: (_a, to) => reset(to) }, './firebase': { auth } });
  const body = [
    'function End() {',
    cut(src, '  const [deletingAccount, setDeletingAccount]', '\n  };\n  const confirmDeleteAccount', 'deleting').replace(/const confirmDeleteAccount$/, ''),
    cut(src, '  const confirmDeleteAccount = () => {', '\n  };\n', 'the question'),
    cut(src, "  const [passMail, setPassMail]", '\n  const { tab, requestId', 'the mail').replace(/\n {2}const \{ tab, requestId$/, ''),
    `return (<>${cut(src, "            <TouchableOpacity\n              accessibilityRole=\"button\"\n              disabled={!!passMail}", '\n          </View>', 'the two links').replace(/\n {10}<\/View>$/, '')}</>); }`,
  ].join('\n');
  const rig = mount((hooks) => screenPart(body, 'End', {
    ...hooks, Alert, SecureStore: store, router: {}, t: words, lang: 'ru', auth, sendResetMail, trNow: (k, v) => (v ? `${k} ${v.email}` : k), C: COLORS, TEXT: {}, BTN_SM: {}, T: 'T', TouchableOpacity: 'TouchableOpacity',
    deleteMyAccount: remove, signOutOfDevice: async () => { out.push('out'); }, toFront: () => { out.push('front'); }, setTimeout: (f, ms) => { later.push([f, ms]); },
  }), {});
  const answer = (words) => { const b = alerts.at(-1)[2].find((x) => x.text === words); assert.ok(b, `"${words}" in ${JSON.stringify(alerts.at(-1))}`); b.onPress?.(); return rig.draw(); };
  return { rig, alerts, out, store, auth, later, answer };
}

test('a new password by mail, from the profile: to the address one signs in with, and once a minute', async (t) => {
  let says = ''; const mails = [];
  const it = endOfProfile(t, { reset: async (to) => { if (says) throw no(says); mails.push(to); } });
  assert.deepEqual(it.rig.texts(), ['changePassBtn', 'deleteAccountBtn'], 'the one above the other');
  it.rig.press('changePassBtn');
  assert.deepEqual(it.alerts.at(-1).slice(0, 2), ['changePassBtn', 'changePassAsk a@b.co']);
  it.answer('cancel');
  await it.rig.answered();
  assert.deepEqual(mails, []);
  for (const [code, words] of [['auth/too-many-requests', 'changePassTooMany'], ['auth/quota-exceeded', 'changePassTooMany'], ['auth/network-request-failed', 'stNoNet'], ['auth/internal-error', 'changePassFailed']]) {
    says = code;
    it.rig.press('changePassBtn'); it.answer('changePassSend');
    await it.rig.answered();
    assert.equal(it.alerts.at(-1)[1], words, code);
  }
  says = '';
  it.rig.press('changePassBtn'); it.answer('changePassSend');
  await it.rig.answered();
  assert.deepEqual([it.alerts.at(-1)[1], mails, it.auth.languageCode], ['changePassSent a@b.co', ['a@b.co'], 'ru']);
  assert.equal(it.rig.button('changePassBtn').props.disabled, true, 'not again at once');
  assert.deepEqual(it.later.map(([, ms]) => ms), [60000]);
  it.later[0][0]();
  assert.equal(it.rig.draw().button('changePassBtn').props.disabled, false);
});

test('an account deleted on a line that fell: what became of it is asked, and only what went out is "deleted"', async (t) => {
  const GONE = 'auth/user-token-expired', DOWN = 'auth/network-request-failed';
  const real = globalThis.fetch;
  t.after(() => { globalThis.fetch = real; });
  let line = 'lost'; let sent = 0;
  globalThis.fetch = async () => { sent += 1; if (line === 'lost') throw new TypeError('Network request failed'); return { ok: line === 200, status: line }; };
  /** The account's token, one ask after another. */
  const tokens = (now) => { const left = [...now]; return async () => { const code = left.shift(); if (code) throw no(code); return 'x'; }; };
  const load = (getIdToken) => { const auth = { currentUser: { uid: 'u1', getIdToken } }; return { auth, ...loadLib('lib/deleteAccount.ts', { './firebase': { auth }, './notify': { NOTIFY_URL: 'https://server.test' } }) }; };
  for (const [now, went, is] of [[['', GONE], 1, 'done'], [['', 'auth/user-not-found'], 1, 'done'], [['', ''], 1, 'failed'], [['', DOWN], 1, 'offline'], [['', 'auth/user-disabled'], 1, 'failed'], [[GONE, GONE], 0, 'failed'], [[DOWN], 0, 'offline']]) {
    sent = 0;
    const it = load(tokens(now));
    assert.deepEqual([await it.deleteMyAccount(), sent], [is, went], JSON.stringify(now));
    if (now[1] !== DOWN) continue;
    // Pressed again with the line back: gone, and said so.
    it.auth.currentUser.getIdToken = tokens([GONE, GONE]);
    assert.equal(await it.deleteMyAccount(), 'done');
  }
  // Refused for a booking ahead, and the session over some other day: that is no deletion.
  line = 409;
  const kept = load(tokens(['', GONE, GONE]));
  assert.deepEqual([await kept.deleteMyAccount(), await kept.deleteMyAccount()], ['active', 'failed']);
  line = 200;
  assert.equal(await load(tokens([''])).deleteMyAccount(), 'done');
  // What the profile does with each.
  for (const [is, words, out] of [['done', 'deleteAccountDone', ['out', 'front']], ['offline', 'stNoNet', []], ['failed', 'deleteAccountFailed', []], ['active', 'deleteAccountActive', []]]) {
    const it = endOfProfile(t, { remove: async () => is });
    it.rig.press('deleteAccountBtn'); it.answer('deleteAccountBtn'); it.answer('deleteAccountYes');
    for (let n = 0; n < 3; n++) await it.rig.answered();
    assert.deepEqual([it.alerts.at(-1)[1], it.out, it.store.has.remember_email], [words, out, is === 'done' ? undefined : 'a@b.co'], is);
  }
});

// ── A client's address at sign-up ───────────────────────────────────────────
test('the sign-up form marks a client\'s address that is missing, as it marks the floor and the flat', () => {
  const jsx = cut(read('app/register.tsx'), '            <View style={s.clientBlock}', '              <SectionTitle>', 'his fields').replace(/\s*<SectionTitle>$/, '\n</View>');
  const form = (env) => [...elements(screenPart(`const Fields = () => (${jsx});`, 'Fields', {
    t: words, isRTL: true, C: COLORS, textScale: 1, s: new Proxy({}, { get: (_o, k) => String(k) }), T: 'T', Text: 'Text', View: 'View', TextInput: 'TextInput', TouchableOpacity: 'TouchableOpacity', TogglePill: 'TogglePill',
    city: '', clientFloor: '', clientApt: '', isPrivateHouse: false, submitAttempted: false, addrSuggestions: [], handleCityChange() {}, leaveAddr() {}, setClientFloor() {}, setClientApt() {}, setIsPrivateHouse() {}, ...env,
  })())];
  const red = (env) => form(env).filter((e) => e.type === 'TextInput' && [e.props.style].flat(9).includes('inputError')).map((e) => e.props.accessibilityLabel);
  assert.deepEqual(red({}), [], 'nothing before a press');
  assert.deepEqual(red({ submitAttempted: true }), ['clientAddressLabel', 'floorLabel', 'aptLabel']);
  assert.deepEqual(red({ submitAttempted: true, city: 'חיפה' }), ['clientAddressLabel', 'floorLabel', 'aptLabel'], 'four letters: what the press refuses');
  assert.deepEqual(red({ submitAttempted: true, city: 'הרצל 5, חיפה', clientFloor: '2' }), ['aptLabel']);
  assert.deepEqual(red({ submitAttempted: true, city: 'הרצל 5, חיפה', isPrivateHouse: true }), []);
  // No longer than the whole address may be with the floor and the flat (300 in the rules), as on the website.
  assert.deepEqual(form({}).filter((e) => e.type === 'TextInput').map((e) => e.props.maxLength), [200, 10, 10]);
  assert.ok(form({}).some((e) => e.type === 'T' && wordsOf(e) === 'addressPrivateNote'));
});
