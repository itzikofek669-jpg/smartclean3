// The account itself (Ofek, 24.12.2026): the address that stays on the sign-in form,
// an address typed wrong at sign-up and put right, a new password by mail, and an
// account deleted on a line that fell. The app's own screens and files, drawn or run
// on stand-ins. Nothing goes out. The website's side is in test/accountForms.test.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { cut } from './miniReact.mjs';
import { loadLib, mount, parts, screenPart } from './drawn.mjs';
import * as authRoute from '../.tsbuild/authRoute.mjs';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
/** Every text is its own name. */
const words = new Proxy({ types: {}, cities: {} }, { get: (o, k) => (k in o ? o[k] : String(k)) });
const COLORS = new Proxy({}, { get: (_o, k) => String(k) });
const no = (code) => Object.assign(new Error(code), { code });

/** What the phone keeps. */
const keeps = (first = {}) => {
  const has = { ...first };
  return { has, getItemAsync: async (k) => has[k] ?? null, setItemAsync: async (k, v) => { has[k] = v; }, deleteItemAsync: async (k) => { delete has[k]; } };
};
const said = () => { const alerts = []; return { alerts, Alert: { alert: (...a) => { alerts.push(a); } } }; };
const native = (more = {}) => parts({ StyleSheet: { create: (x) => x, flatten: (x) => Object.assign({}, ...[x].flat(9).filter(Boolean)), absoluteFill: {} }, Platform: { OS: 'android' }, ...more });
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
    'firebase/auth': { signInWithEmailAndPassword: (_a, e, p) => signIn(e, p), sendPasswordResetEmail: (_a, e) => reset(e) },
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
