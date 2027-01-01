import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as linkAsk from '../.tsbuild/linkAsk.mjs';
import * as personalLinkLib from '../.tsbuild/personalLink.mjs';
import * as authRoute from '../.tsbuild/authRoute.mjs';
import * as providerPrice from '../.tsbuild/providerPrice.mjs';
import * as retention from '../.tsbuild/retention.mjs';
import { stripEmoji } from '../.tsbuild/jobUtils.mjs';
import translations from '../.tsbuild/translations.mjs';
import { cut } from './miniReact.mjs';
import { loadLib, mount, parts, screenPart, windowParts } from './drawn.mjs';

// A provider's personal link in the app (1.1.2027): from the press to her profile.
const { LINK_AGAIN_MS, LINK_ASK_MS, askLink, findPublic, leaveLink, linkHome, linkShows, onLinkAsk, takeLinkAsk } = linkAsk;
const read = (p) => fs.readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const UID = 'Zk3bT0aQx9cVhYw2LmNp4rSu6dE1';
const he = translations.he;
const T0 = 1_000_000;
/** An address of the management, as the file has it. */
const ADMIN = /ADMIN_EMAILS = \[\s*'([^']+)'/.exec(read('lib/authRoute.ts'))[1];
/** An Alert that remembers: what it says, and its buttons. */
const alerts = () => { const said = []; return { said, Alert: { alert: (title, body, keys) => said.push({ words: [title, body].filter(Boolean).join(' '), keys }) } }; };

test('the link that was pressed is handed over once, the last one, and not an old one', () => {
  assert.equal(takeLinkAsk(T0), null);
  askLink('a', T0); askLink(UID, T0 + 1000);
  assert.deepEqual(takeLinkAsk(T0 + 2000), { id: UID, at: T0 + 1000 });
  assert.equal(takeLinkAsk(T0 + 2000), null, 'once');
  // Long enough for a mail to be confirmed on the way; the next day it opens nothing.
  askLink(UID, T0); assert.ok(takeLinkAsk(T0 + LINK_ASK_MS - 1));
  askLink(UID, T0); assert.equal(takeLinkAsk(T0 + LINK_ASK_MS), null);
  // An address that names nobody is an answer too: it is said (`cleanerNotFound`).
  askLink('', T0); assert.deepEqual(takeLinkAsk(T0), { id: '', at: T0 });
  let heard = 0; const off = onLinkAsk(() => heard++);
  askLink(UID, T0); off(); askLink(UID, T0);
  assert.equal(heard, 1); takeLinkAsk(T0);
});

test('whose home it opens on, and nowhere while a new account is being made', () => {
  assert.equal(linkHome(false, false, false), '/');
  assert.equal(linkHome(true, false, false), '/home');
  assert.equal(linkHome(true, true, false), '/admin');
  assert.equal(linkHome(true, false, true), '', 'the sign-up form still writes her profile');
});

test('the route takes itself away: under it stays what was there, and what is typed there is asked about first', () => {
  const run = ({ under, home = '/home', unsaved = false }) => {
    const did = []; let leave = null;
    leaveLink({ canGoBack: () => under, back: () => did.push('back'), dismissTo: (h) => did.push(h) }, home, unsaved, (go) => { leave = go; });
    return { did, leave };
  };
  assert.deepEqual(run({ under: false }).did, ['/home'], 'the app was closed');
  assert.deepEqual(run({ under: true }).did, ['back', '/home']);
  assert.deepEqual(run({ under: true, home: '' }).did, ['back']);
  const typed = run({ under: true, unsaved: true });
  assert.deepEqual(typed.did, ['back'], 'he stays where he typed');
  typed.leave();
  assert.deepEqual(typed.did, ['back', '/home']);
});

test('a visitor: her place in the list, then one read with her id, then a second look before "not found"', async () => {
  const her = { id: UID }, other = { id: 'x' };
  const run = async ({ here = [other], anew = [[other], [other]], still = true }) => {
    const did = [];
    const got = await findPublic(UID, async () => { did.push('here'); return here; }, async () => { did.push('anew'); return anew.shift(); }, () => still, async () => { did.push('pause'); });
    return [got, did.join(' ')];
  };
  assert.deepEqual(await run({ here: [other, her] }), [her, 'here']);
  assert.deepEqual(await run({ anew: [[other, her]] }), [her, 'here anew']);
  assert.deepEqual(await run({ anew: [[other], [her]] }), [her, 'here anew pause anew'], 'she sent it a minute ago');
  assert.deepEqual(await run({}), [null, 'here anew pause anew']);
  assert.deepEqual(await run({ still: false }), [null, 'here anew pause'], 'he went back meanwhile');
  // No connection is not "not found".
  await assert.rejects(findPublic(UID, async () => { throw new Error('offline'); }, async () => [], () => true, async () => {}), /offline/);
  // The server looks past its own copy only once that is 20 seconds old.
  assert.ok(LINK_AGAIN_MS > 20_000 && LINK_AGAIN_MS < 30_000);
  const src = read('lib/publicProviders.ts');
  assert.match(src, /`\/public\/providers\?with=\$\{id\}`/);
});

test('whoever is signed in: a provider that clients are shown, and no block between the two', () => {
  const HER = { role: 'cleaner', emailVerified: true };
  assert.ok(linkShows(HER, null));
  assert.ok(linkShows({ role: 'cleaner' }, { blockedBy: [] }), 'an old profile, from before the mail was asked about');
  for (const [her, pair, why] of [
    [undefined, null, 'deleted'], [{ role: 'client' }, null, 'a client'], [{ ...HER, emailVerified: false }, null, 'her mail is not confirmed'],
    [{ ...HER, blocked: true }, null, 'blocked by the management'], [HER, { blockedBy: [UID] }, 'a block of one of them'],
  ]) assert.ok(!linkShows(her, pair), why);
});

// ── The route ────────────────────────────────────────────────────────────────
test('the route: signed out, as a client, as the management; a broken address; over what is typed', () => {
  const open = ({ id = UID, user = null, under = false, unsaved = false }) => {
    const did = [], asked = []; const { said, Alert } = alerts();
    const ROUTER = { canGoBack: () => under, back: () => did.push('back'), dismissTo: (to) => did.push(to) };
    mount((hooks) => loadLib('app/n/[id].tsx', {
      react: { __esModule: true, default: {}, ...hooks }, 'react-native': parts({ Alert }),
      'expo-router': { useLocalSearchParams: () => ({ id }), useRouter: () => ROUTER },
      '../../lib/firebase': { auth: { currentUser: user } }, '../../lib/LanguageContext': { useAppColors: () => ({}) },
      '../../lib/authRoute': authRoute, '../../lib/linkAsk': { ...linkAsk, askLink: (x) => asked.push(x) }, '../../lib/personalLink': personalLinkLib,
      '../../lib/signUpHold': { signUpHeld: () => false }, '../../lib/trNow': { trNow: (k) => he[k] }, '../../lib/unsaved': { anyUnsaved: () => unsaved },
    }).default, {});
    return { did, asked, said };
  };
  const cases = [
    [{}, [UID], ['/']], [{ user: { email: 'c@x.co' } }, [UID], ['/home']], [{ user: { email: ADMIN } }, [UID], ['/admin']],
    [{ user: { email: 'c@x.co' }, under: true }, [UID], ['back', '/home']], [{ id: null }, [''], ['/']], [{ id: 'a b' }, [''], ['/']],
  ];
  for (const [how, asked, did] of cases) { const r = open(how); assert.deepEqual([JSON.stringify(how), r.asked, r.did, r.said], [JSON.stringify(how), asked, did, []]); }
  const typed = open({ user: { email: 'c@x.co' }, under: true, unsaved: true });
  assert.deepEqual([typed.asked, typed.did], [[UID], ['back']]);
  assert.equal(typed.said[0].words, he.leaveAsk);
  typed.said[0].keys.at(-1).onPress();
  assert.deepEqual(typed.did, ['back', '/home']);
  // It neither slides in nor out, and every other screen does as it did.
  const look = screenPart(cut(read('app/_layout.tsx'), 'const stackLook = ', ';\n', 'the look of the stack'), 'stackLook', {});
  assert.deepEqual(['n/[id]', 'n/index', 'home', 'login'].map((name) => look({ route: { name } })), [{ headerShown: false, animation: 'none' }, { headerShown: false, animation: 'none' }, { headerShown: false }, { headerShown: false }]);
  // Every address under /n/ comes here, and the gate of the layout leaves it alone.
  for (const f of ['index', '[...rest]']) assert.match(read(`app/n/${f}.tsx`), /export \{ default \} from '\.\/\[id\]';/);
  for (const signedIn of [false, true]) for (const admin of [false, true]) assert.equal(authRoute.authRedirect('n', signedIn, admin, T0), null);
});

test('what is typed on a screen under it: known for as long as that screen is there', () => {
  const has = { typed: false };
  const two = mount((hooks) => { const lib = loadLib('lib/unsaved.ts', { react: hooks }); const C = () => { lib.useUnsaved(() => has.typed); return null; }; C.any = lib.anyUnsaved; has.any = lib.anyUnsaved; return C; }, {});
  assert.equal(has.any(), false);
  has.typed = true; assert.equal(has.any(), true, 'as it is now, not as it was drawn');
  two.leave(); assert.equal(has.any(), false, 'closed with its screen');
  // A chat's line, his own form, a private job in her diary, the line to the support.
  for (const [f, what] of [['app/messages.tsx', 'text.trim()'], ['app/profile.tsx', '(editOpen && editUnsaved()) || (chatOpen && !!chatInput.trim())'], ['app/diary.tsx', '!!form'], ['app/support.tsx', '!!input.trim()']])
    assert.ok(read(f).split('\n').some((l) => l.includes('useUnsaved(() => ') && l.includes(what)), f);
});

// ── Her profile's window, until she is read ──────────────────────────────────
test('the window of her profile: she is read in it, "not found" goes home, and no connection is tried again', async () => {
  const answers = [() => Promise.reject(new Error('offline'))]; const closed = [], here = []; const { said, Alert } = alerts();
  const it = mount((hooks) => loadLib('lib/LinkOpening.tsx', {
    react: { __esModule: true, default: {}, ...hooks }, 'react-native': parts({ Alert }), 'expo-router': { useFocusEffect: () => {} }, 'firebase/firestore': {}, './firebase': {},
    './ListNotLoaded': { ListNotLoaded: 'ListNotLoaded' }, './chatBlock': {}, './linkAsk': linkAsk, './logError': { logError: () => {} }, './trNow': { trNow: (k) => he[k] }, './within': {},
  }).default, { id: UID, find: () => answers.shift()(), onHere: (x) => here.push(x), onClose: () => closed.push(1) });
  const again = () => it.all().find((e) => e.type === 'ListNotLoaded');
  await it.answered();
  assert.ok(again(), 'said in the window, with its button'); assert.deepEqual([said, closed, here], [[], [], []]);
  answers.push(async () => ({ id: UID, name: 'דנה' }));
  again().props.onAgain(); it.draw(); assert.ok(!again() && it.all().some((e) => e.type === 'ActivityIndicator'));
  await it.answered(); assert.deepEqual(here, [{ id: UID, name: 'דנה' }]);
  answers.push(async () => null); it.set({ id: 'x2' }); await it.answered();
  assert.equal(said.at(-1).words, he.cleanerNotFound); assert.deepEqual(closed, []);
  said.at(-1).keys[0].onPress(); assert.deepEqual(closed, [1]);
  // An address that names nobody asks nobody.
  it.set({ id: '' }); await it.answered(); assert.equal(said.length, 2);
});

/** Her profile as the screen draws it. */
const profile = (props) => {
  const style = new Proxy({}, { get: () => ({}) }), home = read('app/home.tsx');
  return mount((hooks) => {
    const env = {
      ...windowParts, ...retention, ...providerPrice, ...hooks, React: { ...hooks, memo: (x) => x }, stripEmoji, LinkOpening: 'LinkOpening', linkedPublic: 'public', linkedCleaner: 'signed in',
      useAvatar: () => '', cityOf: () => '', shownRating: () => '', trNow: (k) => he[k], trLang: () => 'he', newestReviews: (x) => x, shapeReview: (x) => x, useLanguage: () => ({ t: he, lang: 'he', isRTL: true }),
      useAppColors: () => style, createS: () => style, rtlRows: (s) => s, useSafeAreaInsets: () => ({ top: 0, bottom: 0 }), TEXT: style, HC: style, NO_TYPES: [], db: {}, collection: () => ({}),
      getDocs: async () => { props.reads.push('reviews'); return { empty: true, docs: [], metadata: {} }; }, fetchPortfolio: async () => { props.reads.push('gallery'); return []; },
      ...Object.fromEntries(['View', 'T', 'TouchableOpacity', 'LinearGradient', 'Image', 'ServiceInfoBtn', 'Modal', 'ScrollView', 'HeaderButton', 'Stars', 'ReviewsModal', 'CleanerTraitsSection'].map((x) => [x, x])),
    };
    return screenPart(cut(home, 'function CleanerProfile(', '\n}\n', 'the profile'), 'CleanerProfile', env);
  }, { visible: true, onClose() {}, onBook() {}, onChat() {}, ...props });
};
const DANA = { id: 'p1', uid: 'p1', name: 'דנה', types: [], payment: [], reviews: 0, available: true };

test('her profile by the link: in its own window from the first moment, and nothing of her is read before she is', async () => {
  const reads = []; const it = profile({ cleaner: { id: 'p1', opening: true }, reads, onHere: 'here' });
  await it.answered();
  const opening = it.all().find((e) => e.type === 'LinkOpening');
  assert.equal(it.all()[0].type, 'AppWindow');
  assert.deepEqual([opening.props.id, opening.props.find, opening.props.onHere, reads], ['p1', 'signed in', 'here', []]);
  it.set({ cleaner: DANA }); await it.answered();
  assert.equal(it.all()[0].type, 'AppWindow', 'the same window');
  assert.ok(!it.all().some((e) => e.type === 'LinkOpening')); assert.deepEqual(reads.sort(), ['gallery', 'reviews']);
  const visitor = profile({ cleaner: { id: 'p1', opening: true }, reads: [], visitor: true });
  assert.equal(visitor.all().find((e) => e.type === 'LinkOpening').props.find, 'public', 'nobody signed in reads the server\'s list alone');
});

test('a provider and the management see her profile with no order and no chat', async () => {
  const words = async (props) => { const it = profile({ cleaner: DANA, reads: [], ...props }); await it.answered(); return it.texts().join(' | '); };
  const client = await words({}), look = await words({ viewOnly: true });
  for (const w of [he.bookNowBtn, he.chatBtn]) { assert.ok(w && client.includes(w), `${w} in ${client}`); assert.ok(!look.includes(w), w); }
  assert.ok(look.includes('דנה'));
  assert.match(read('app/home.tsx'), /viewOnly=\{myRole === 'cleaner'\}/);
  assert.match(read('app/admin.tsx'), /<CleanerProfile cleaner=\{linked\} visible=\{!!linked\} viewOnly /);
});

// ── Her own row ──────────────────────────────────────────────────────────────
const row = (profile, { share = async () => ({ action: 'dismissedAction' }) } = {}) => {
  const shared = [], sent = [], edits = [], logged = [];
  const it = mount((hooks) => loadLib('lib/MyLink.tsx', {
    react: { __esModule: true, default: {}, ...hooks }, 'react-native': parts({ StyleSheet: { create: (s) => s }, Share: { share: (x) => { shared.push(x); return share(); } } }),
    './LanguageContext': { T: 'T', useAppColors: () => ({}), useLanguage: () => ({ t: he }) }, './buttonStyles': { BTN_SM: {}, BTN_SM_TEXT: {} },
    './logError': { logError: (w) => logged.push(w) }, './notify': { notify: async (e) => { sent.push(e); } }, './personalLink': personalLinkLib, './providerPrice': providerPrice,
  }).MyLink, { uid: UID, profile, onEdit: () => edits.push(1) });
  return { it, shared, sent, edits, logged };
};
const WHOLE = { name: 'דנה', types: ['ניקיון רגיל'], price: 80 };

test('her row: the message and the link go to the share sheet alone, and closing that says nothing', async () => {
  const r = row(WHOLE);
  assert.deepEqual(r.it.texts(), [he.myLinkTitle, he.myLinkSub, he.myLinkSend]);
  r.it.press(he.myLinkSend); await r.it.answered();
  assert.deepEqual(r.shared, [{ message: `${he.myLinkMsg}\n${personalLinkLib.personalLink(UID)}` }]);
  assert.deepEqual([r.sent, r.logged, r.edits], [[{ event: 'my_link' }], [], []]);
  const broken = row(WHOLE, { share: async () => { throw new Error('no sheet'); } });
  broken.it.press(he.myLinkSend); await broken.it.answered(); assert.deepEqual(broken.logged, ['myLink:share']);
});

test('her row promises nothing that clients would not find: what is missing is said, and opens the form', () => {
  for (const [profile, says] of [
    [{ ...WHOLE, name: ' ' }, he.vErrNameRequired], [{ ...WHOLE, types: [] }, he.regErrTypes], [{ ...WHOLE, price: 0 }, he.priceNeededSub],
  ]) {
    const r = row(profile);
    assert.deepEqual(r.it.texts(), [he.myLinkTitle, says]);
    r.it.all().find((e) => e.props.onPress).props.onPress();
    assert.deepEqual([r.edits, r.shared], [[1], []], says);
  }
  assert.ok(row({ name: 'דנה', services: ['חלונות'], servicePricing: { 'חלונות': 90 } }).it.texts().includes(he.myLinkSend), 'an old profile\'s services');
  // Not for a client, and not while the account is blocked.
  assert.match(read('app/profile.tsx'), /\{isCleaner && !!myOffer && !blocked && !!uid && <MyLink /);
});

test('Android opens the link of every address of the site, and of its /n/ alone, in the app', () => {
  // Only this field is read: the file holds keys.
  const { intentFilters } = JSON.parse(read('app.json')).expo.android;
  assert.deepEqual(intentFilters, [{
    action: 'VIEW', autoVerify: true, category: ['BROWSABLE', 'DEFAULT'],
    data: personalLinkLib.LINK_HOSTS.map((host) => ({ scheme: 'https', host, pathPrefix: personalLinkLib.LINK_PATH })),
  }]);
});
