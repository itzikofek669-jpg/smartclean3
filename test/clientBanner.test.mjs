// The client's banner on the home screen, paying and rating (Ofek, 23.12.2026),
// in the app: the push that leads to the rating, the one rating window and when
// it comes, the payment sheet's turn, and the one save of a rating. What the
// banner shows is decided in lib/jobBanner (test/settle.test.mjs). The website's
// own are in its test/flows.test.mjs.
import { bookingRoute, jobAskOf } from '../.tsbuild/pushRoute.mjs';
import { askJob, takeJobAsk } from '../.tsbuild/jobNewsAsk.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import url from 'node:url';
import ts from 'typescript';
import { closesByItself, ratePopupJob, SETTLE_FROM } from '../.tsbuild/jobBanner.mjs';
import { askRate, onRateAsk, rateAskOutcome, takeRateAsk, RATE_ASK_MS } from '../.tsbuild/rateAsk.mjs';
import { canRateNow } from '../.tsbuild/bookingSlot.mjs';
import * as bookingSlot from '../.tsbuild/bookingSlot.mjs';
import * as jobBanner from '../.tsbuild/jobBanner.mjs';
import * as payWays from '../.tsbuild/payWays.mjs';
import * as docShape from '../.tsbuild/docShape.mjs';
import * as within from '../.tsbuild/within.mjs';
import { tellUrgentNews, takeUrgentNews } from '../.tsbuild/urgentNews.mjs';
import { liveJob } from '../.tsbuild/liveJob.mjs';
import { settleWords } from '../.tsbuild/settleWords.mjs';
import { cut, miniReact } from './miniReact.mjs';
import { compileTsx, h, loadLib, mount, parts } from './drawn.mjs';

const APP = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), '..');
const SITE = process.env.SITE_REPO ?? path.resolve(APP, '..', 'A-M-Clean');
const crossRepo = { skip: fs.existsSync(path.join(SITE, 'package.json')) ? false : `website repo not found at ${SITE}` };
const read = (p) => fs.readFileSync(path.join(APP, p), 'utf8');
const home = read('app/home.tsx');
const layout = read('app/_layout.tsx');
const compile = (src, module) => ts.transpileModule(src, { compilerOptions: { target: ts.ScriptTarget.ES2022, module } }).outputText;
const run = (src, env) => new Function(...Object.keys(env), compile(src, ts.ModuleKind.ESNext))(...Object.values(env));
const { shapeJob } = docShape;
const { askRebook, takeRebookAsk, REBOOK_ASK_MS } = loadLib('lib/rebookAsk.ts', {});
const he = settleWords('he');

// The day the banner goes out, whatever it is set to, at eight in the evening in
// Israel (nine in summer): a job of that morning is over.
const T0 = Date.parse(`${SETTLE_FROM}T18:00:00Z`);
const HOUR = 3_600_000;
const job = (id, over = {}) => ({
  id, clientUid: 'c1', cleanerId: 'p1', cleanerName: 'שרה כהן', status: 'done', bookingDate: SETTLE_FROM,
  startTime: '10:00', hours: 3, total: 240, payment: 'cash', ...over,
});

// ── The push ────────────────────────────────────────────────────────────────

function nav({ user = { uid: 'c1' }, unsaved = false } = {}) {
  const went = [], said = [];
  const to = (how) => (where) => went.push([how, where]);
  const go = run(`${cut(layout, 'const navForNotification = ', '\n  };\n', 'where a push leads')} return navForNotification;`, {
    router: { push: to('push'), dismissTo: to('dismissTo'), navigate: to('navigate') }, auth: { currentUser: user }, askRate, tellUrgentNews, bookingRoute, jobAskOf, askJob,
    anyUnsaved: () => unsaved, Alert: { alert: (...a) => said.push(a) }, trNow: (k) => k,
  });
  return { go, went, said };
}

test('a tap on "the cleaning is over" asks for its rating and goes back to the home screen', () => {
  const { go, went } = nav();
  go({ type: 'booking_done', bookingId: 'b1' });
  assert.deepEqual(went, [['dismissTo', '/home']], 'the home screen that is there, and not the bookings');
  assert.equal(takeRateAsk(Date.now()), 'b1');
  assert.equal(takeRateAsk(Date.now()), '', 'once');
});

// 1.1.2027: the way home closed a half-filled form on the screen over it, and nothing was said.
test('a push that leads home asks first when something typed is not saved; whoever stays finds it waiting at home', () => {
  for (const [data, take] of [
    [{ type: 'booking_done', bookingId: 'b1' }, () => takeRateAsk(Date.now())],
    [{ type: 'urgent_wait' }, () => takeUrgentNews(Date.now())],
    [{ type: 'open_job_wait', bookingId: 'b2' }, () => takeJobAsk(Date.now())],
  ]) {
    const { go, went, said } = nav({ unsaved: true });
    go(data);
    assert.deepEqual([went, said.length, said[0]?.[0]], [[], 1, 'leaveAsk'], data.type);
    const [stay, leave] = said[0][2];
    assert.deepEqual([stay.text, stay.style, stay.onPress, leave.text], ['stayBtn', 'cancel', undefined, 'leaveBtn'], data.type);
    assert.ok(take(), `${data.type}: waits at home`);
    leave.onPress();
    assert.deepEqual(went, [['dismissTo', '/home']], data.type);
  }
  // Nothing is closed on the way to the bookings: they open over the screen that is there.
  const over = nav({ unsaved: true });
  over.go({ type: 'booking_confirmed', bookingId: 'b1' });
  assert.deepEqual([over.said, over.went[0][0]], [[], 'push']);
});
test('signed out: the sign-in form, with the ask kept until a client\'s home takes it', () => {
  const { go, went } = nav({ user: null });
  go({ type: 'booking_done', bookingId: 'b1' });
  assert.deepEqual(went, [['navigate', '/login']]);
  assert.equal(takeRateAsk(Date.now() + RATE_ASK_MS - 1000), 'b1');
});

// They opened the top of the profile, and the booking had to be looked for (24.12.2026).
test('every other booking push leads to its booking, in the list it is in, and asks for nothing', () => {
  for (const [type, section] of [
    ['booking_cancelled', 'history'], ['booking_onway', 'active'], ['booking_active', 'active'], ['booking_confirmed', 'active'],
    ['booking_claimed', 'active'], ['booking_released', 'active'],
  ]) {
    const { go, went } = nav();
    go({ type, bookingId: 'b1' });
    assert.deepEqual(went, [['push', { pathname: '/profile', params: { section, openBookingId: 'b1' } }]], type);
    assert.equal(takeRateAsk(Date.now()), '', type);
  }
  // With no booking in it: an urgent request that found somebody names its request alone.
  for (const data of [{ type: 'booking_confirmed', requestId: 'r1' }, { type: 'booking_done' }]) {
    const { go, went } = nav();
    go(data);
    assert.deepEqual(went, [['push', { pathname: '/profile', params: { section: 'active', openBookingId: '' } }]], data.type);
  }
  // The provider's ID was looked at: that one is no booking's, and opens the profile itself.
  assert.doesNotMatch(cut(layout, 'const navForNotification = ', '\n  };\n', 'where a push leads').replace(/else if \(data\.type === 'id_reviewed'\) \{[^}]*\}/, ''), /push\('\/profile'\)/);
});

test('a request nobody answered leads to that booking, and an urgent one nobody took to the home screen (24.12.2026)', () => {
  for (const [type, section] of [['booking_no_answer', 'active'], ['booking_expired', 'history']]) {
    const { go, went } = nav();
    go({ type, bookingId: 'b7' });
    assert.deepEqual(went, [['push', { pathname: '/profile', params: { section, openBookingId: 'b7' } }]], type);
  }
  for (const [type, kind] of [['urgent_wait', 'wait'], ['urgent_end', 'end']]) {
    const { go, went } = nav();
    // `urgent: true` is the provider's push: this one is the client's, whatever else it carries.
    go({ type, requestId: 'r1', urgent: true });
    assert.deepEqual(went, [['dismissTo', '/home']], type);
    assert.equal(takeUrgentNews(Date.now()), kind);
  }
  const out = nav({ user: null });
  out.go({ type: 'urgent_end' });
  assert.deepEqual(out.went, [['navigate', '/login']]);
  assert.equal(takeUrgentNews(Date.now()), 'end', 'kept through the sign-in');
  const admin = nav();
  admin.go({ type: 'admin_report', reportId: 'x' });
  assert.deepEqual(admin.went, [['push', '/admin']]);
});

test('a push about a job for another date asks the home screen for that job (30.12.2026)', () => {
  for (const [type, kind] of [['open_job', 'job'], ['open_job_wait', 'own'], ['open_job_end', 'own']]) {
    const { go, went } = nav();
    go({ type, bookingId: 'b7' });
    assert.deepEqual(went, [['dismissTo', '/home']], type);
    assert.deepEqual(takeJobAsk(Date.now()), { kind, id: 'b7' });
    // Signed out: the sign-in form, and the ask waits for the home of whoever comes in.
    const out = nav({ user: null });
    out.go({ type, bookingId: 'b7' });
    assert.deepEqual(out.went, [['navigate', '/login']], type);
    assert.deepEqual(takeJobAsk(Date.now()), { kind, id: 'b7' });
    // With no job in it: the home screen itself.
    const bare = nav();
    bare.go({ type });
    assert.deepEqual([bare.went, takeJobAsk(Date.now())], [[['dismissTo', '/home']], null], type);
  }
});

test('a kind of push this build does not know leaves the app where it opens', () => {
  const { go, went } = nav();
  go({ type: 'something_new', bookingId: 'b7' });
  go({});
  assert.deepEqual(went, []);
});

test('one tap acts once, whether it comes to the listener, as the last response, or both', () => {
  let cleared = 0;
  const isNewTap = run(`${cut(layout, 'const isNewTap = ', '\n  };\n', 'one tap')} return isNewTap;`, {
    handledTapRef: { current: '' }, logError: assert.fail, Notifications: { clearLastNotificationResponse: () => { cleared++; } },
  });
  const tap = (identifier, date) => ({ notification: { date, request: { identifier } } });
  assert.equal(isNewTap(tap('n1', 1)), true);
  assert.equal(isNewTap(tap('n1', 1)), false);
  assert.equal(isNewTap(tap('n2', 1)), true);
  // The phone's own reminder, delivered again under the same identifier.
  assert.equal(isNewTap(tap('n2', 2)), true);
  assert.equal(cleared, 3, 'and is not handed out again as the last one');
  // Both ways in ask first.
  assert.match(layout, /addNotificationResponseReceivedListener\(response => \{\s*try \{\s*if \(!isNewTap\(response\)\) return;/);
  assert.match(layout, /getLastNotificationResponseAsync\(\)\.then\(\(resp: any\) => \{\s*if \(!resp \|\| !isNewTap\(resp\)\) return;/);
});

test('a tap that comes once the sign-in is known, before the screens are drawn, is kept for them', async () => {
  const went = [];
  let heard, last = null, drawn = false;
  const timers = [];
  const rig = run(`
    ${cut(layout, 'const isNewTap = ', '\n  };\n', 'one tap')}
    ${cut(layout, 'const responseSub = ', '} catch (_) {}\n    });', 'the listener')}
    return { onShown: (shown) => { ${cut(layout, 'if (!shown) return;\n    shownRef.current = true;', '}).catch(() => {});\n    }', 'once the screens are there')} } };`, {
    handledTapRef: { current: '' }, readyRef: { current: true }, shownRef: { current: false }, pendingNavRef: { current: null }, launchHandledRef: { current: false },
    logError: assert.fail, setTimeout: (fn) => timers.push(fn),
    Notifications: {
      addNotificationResponseReceivedListener: (fn) => { heard = fn; return {}; },
      clearLastNotificationResponse: () => { last = null; }, getLastNotificationResponseAsync: async () => last,
    },
    navForNotification: (data) => { if (!drawn) throw new Error('Attempted to navigate before mounting the Root Layout component'); went.push(data.type); },
  });
  const tap = (type, date) => ({ notification: { date, request: { identifier: 'n1', content: { title: 'דנה', data: { type } } } } });
  last = tap('message', 1);
  heard(last);
  drawn = true;
  rig.onShown(true);
  await null; await null;
  for (const fn of timers) fn();
  assert.deepEqual(went, ['message']);
  // With the screens up it leads there at once.
  heard(tap('booking_onway', 2));
  assert.deepEqual(went, ['message', 'booking_onway']);
});

// ── The rating window: when it comes, and when it goes ──────────────────────

/** lib/reviews.ts as it is, with what it imports stood in for. */
function loadReviews(stubs = {}) {
  const mod = { exports: {} };
  const has = {
    'firebase/firestore': stubs.firestore ?? {}, './crossing': { whenCrossed: (f) => f() }, './notify': { notify: stubs.notify ?? (() => {}) },
    './firebase': { auth: stubs.auth ?? { currentUser: { uid: 'c1' } }, db: {} }, './logError': { logError: stubs.logError ?? (() => {}) },
    './jobBanner': { ratePopupJob },
  };
  new Function('require', 'module', 'exports', compile(read('lib/reviews.ts'), ts.ModuleKind.CommonJS))((m) => { assert.ok(has[m], m); return has[m]; }, mod, mod.exports);
  return mod.exports;
}

/**
 * The home screen's own lines about rating and paying — its state, its window
 * queue and the effects under it — run as they are, on a clock of the test's own.
 * A window is on screen as soon as its turn comes (iOS's own rule for windows is
 * test/urgentWait's rig). The two windows are the real ones, as home draws them.
 */
let leaveLast = () => {};
function homeRig({ role = 'client', visitor = false, docs = null, form = false, sheet = false, cameFor = false, block = false, typing = false } = {}) {
  leaveLast(); // the home screen of the test before: still listening, it would take this one's ask
  const heard = new Set();
  leaveLast = () => heard.forEach((stop) => stop());
  const P = { role, visitor, form, sheet, focused: true, reads: [], toasts: [], alerts: [], errors: [], offers: [], sends: [], typing, booked: [], loaded: true };
  const clock = { now: T0, seq: 0, timers: [] };
  const setTimeout_ = (fn, ms = 0) => { const id = ++clock.seq; clock.timers.push({ id, at: clock.now + Math.max(0, Number(ms) || 0), fn }); return id; };
  const clearTimeout_ = (id) => { clock.timers = clock.timers.filter((t) => t.id !== id); };
  class Clock extends Date { constructor(...a) { if (a.length) super(...a); else super(clock.now); } static now() { return clock.now; } }
  const R = miniReact();
  const src = `
    ${cut(home, 'const WINDOW_RETRY_MS = 1500;', '\n  return { shown, up: shown !== null && onScreen === shown ? shown : null, onShow };\n}', 'the window queue')}
    function Home() {
      const visitor = P.visitor, myRole = P.role, screenCovered = false, homeFocused = P.focused, cleanersLoaded = P.loaded, nowMs = P.minute();
      const [booking, setBooking] = useState(P.form ? { id: 'p9' } : null), [profile, setProfile] = useState(P.sheet ? { id: 'p9' } : null);
      const setDrawer = () => {}, setFilterVisible = () => {}, setA11yOpen = () => {}, setFreeSheetOpen = () => {}, setQuickRebookOpen = () => {};
      ${cut(home, 'const [isBlocked, ', 'const minute = React.useMemo(() => new Date(nowMs), [nowMs]);', 'the state')}
      const urgentAsk = null, jobForm = null, nextSheet = null, extensionWaits = false, urgentPopupReq = null, newBookingModal = null, confirmedPopup = null, cancelledPopup = null, rebookOffer = null, boardHelpOpen = false;
      const otherSheetUp = !!booking || !!profile;
      ${cut(home, 'const { shown: shownWindow, up: windowUp, onShow: windowShown } = useWindowQueue([', 'soft: otherSheetUp });', 'the queue')}
      useEffect(() => { if (shownWindow) windowShown(shownWindow); }, [shownWindow, windowShown]);
      ${cut(home, 'const closeRating = () =>', '\n    else setIsBlocked(false);\n  };\n', 'the rating window and the sheet')}
      ${cut(home, 'const [rebookAskId, setRebookAskId] = ', '}, [rebookAskId, cleanersLoaded, screenCovered]);', 'booking her again')}
      const windows = (<>${cut(home, '{pendingReviewBooking && (\n        <RateWindow', '          onChat={chatFromPay}\n        />\n      )}', 'the two windows')}</>);
      return { shownWindow, isBlocked, setIsBlocked, pendingReviewBooking, showMandatoryReview, rateAsked, rateAskId, payFor, setPayFor, clientDocs, setClientDocs,
        booking, setBooking, profile, openRating, closeRating, onRated, rateToUnblock, rateAskSeen, cameForElse, windows };
    }
    return Home;`;
  const colors = new Proxy({}, { get: (_o, k) => String(k) });
  const t = { rebookLoadError: 'not loaded', loadBookingsError: 'no bookings yet', starsOutOfAria: '{n}/5', closeBtn: 'close', cleanerLabel: 'her', phoneLabel: 'phone' };
  const language = { __esModule: true, T: 'T', useAppColors: () => colors, useLanguage: () => ({ t, lang: 'he' }) };
  const settleParts = loadLib('lib/settleParts.tsx', { react: { __esModule: true, default: {} }, 'react-native': parts(), './buttonStyles': { BTN: {}, BTN_SM: {} }, './LanguageContext': language });
  const has = (hooks) => ({
    react: { __esModule: true, default: {}, ...hooks },
    'react-native': parts({ Animated: { Text: 'Animated.Text', sequence: () => ({ start() {} }), timing: () => 0, spring: () => 0 } }),
    'firebase/firestore': {}, './firebase': { db: {} }, './buttonStyles': { BTN: {}, BTN_SM: {} }, './SettleSheet': { SettleSheet: 'SettleSheet' }, './PlainText': {},
    './DirTextInput': { __esModule: true, default: 'TextInput' }, './LanguageContext': language, './settleParts': settleParts,
    './useAnimatedValue': { useAnimatedValues: () => [] }, './ClientJobBanner': { shortDay: String }, './logError': { logError: (w) => P.errors.push(w) },
    './PayAsked': { PayAsked: 'PayAsked' },
    './payDetails': { loadPayDetails: () => new Promise(() => {}) }, './settleWords': { settleWords }, './bookingSlot': bookingSlot, './jobBanner': jobBanner, './payWays': payWays, './docShape': docShape, './within': within,
    './reviews': { AlreadyRatedError: class extends Error {}, submitReview: () => new Promise((yes) => P.sends.push(yes)) },
  });
  const env = {
    P: Object.assign(P, { minute: () => Math.floor(clock.now / 60000) * 60000 }), React: { useMemo: R.hooks.useCallback && ((fn, deps) => { const [v, set] = R.hooks.useState(fn); const last = R.hooks.useRef(deps); if (deps.some((d, i) => d !== last.current[i])) { last.current = deps; const n = fn(); set(n); return n; } return v; }) },
    ...R.hooks, useFocusEffect: (cb) => R.hooks.useEffect(() => (P.focused ? cb() : undefined), [cb, P.focused]),
    setTimeout: setTimeout_, clearTimeout: clearTimeout_, Date: Clock,
    auth: { currentUser: { uid: 'c1' } }, db: {}, doc: (_db, ...p) => p.join('/'), wasAnnounced: () => false,
    getDoc: (ref) => { const r = { ref }; P.reads.push(r); return { then(ok) { r.ok = ok; return { catch(bad) { r.bad = bad; } }; } }; },
    takeRateAsk, onRateAsk: (fn) => { const stop = onRateAsk(fn); heard.add(stop); return stop; }, rateAskOutcome, ratePopupJob, canRateNow, settleWords, shapeJob, takeRatingAsk: loadReviews().takeRatingAsk,
    cameForElse: { current: cameFor }, lang: 'he', t, h, liveJob, RateWindow: 'RateWindow', PaySheet: 'PaySheet', chatFromPay: () => {}, Keyboard: { isVisible: () => P.typing },
    takeRebookAsk, bookAgain: async (b, wanted) => { if (wanted()) P.booked.push(b.id); },
    showToast: (m) => P.toasts.push(m), Alert: { alert: (_t, m) => P.alerts.push(m) }, logError: (where) => P.errors.push(where),
    blockWith: () => 'none', shouldOfferRebook: (b, stars) => stars >= 4 && b.status === 'done', clientDocsRef: { current: [] }, myBookings: [], setRebookOffer: (b) => P.offers.push(b.id),
  };
  const Home = new Function(...Object.keys(env), compileTsx(src, ts.ModuleKind.ESNext))(...Object.values(env));
  let out;
  // Home, then the windows it draws, each on hooks of its own; again when one of them told home something.
  const open = new Map();
  const settle = () => {
    do {
      out = R.flush(Home);
      const drawn = [out.windows.props.children].flat().filter(Boolean);
      for (const [key, w] of open) if (!drawn.some((e) => e.key === key)) { w.leave(); open.delete(key); }
      for (const e of drawn) {
        if (open.has(e.key)) open.get(e.key).set(e.props);
        else open.set(e.key, mount((hooks) => loadLib(`lib/${e.type}.tsx`, has(hooks))[e.type], e.props));
      }
    } while (R.dirty);
  };
  const rig = {
    P, get out() { return out; },
    get up() { return out.shownWindow; },
    get about() { return out.pendingReviewBooking?.id ?? null; },
    act(fn) { fn(out); settle(); },
    /** The window that is up, to press in. */
    get window() { return [...open.values()].find((w) => w.props.visible); },
    async answered() { for (let n = 0; n < 12; n++) await null; settle(); },
    set(props) { Object.assign(P, props); settle(); },
    /** A snapshot of the client's bookings. */
    docs(list) { rig.act((o) => o.setClientDocs(list)); },
    wait(ms) {
      const end = clock.now + ms;
      for (let n = 0; ; n++) {
        assert.ok(n < 5000, 'the timers settle');
        const due = clock.timers.filter((x) => x.at <= end).sort((a, b) => a.at - b.at || a.id - b.id)[0];
        if (!due) break;
        clock.now = Math.max(clock.now, due.at);
        clearTimeout_(due.id);
        due.fn();
        settle();
      }
      clock.now = end;
      settle();
    },
    push(id) { askRate(id, clock.now); settle(); },
    /** The read of the booking asked for answers: its document, or null. */
    answer(b, i = P.reads.length - 1) { P.reads[i].ok({ exists: () => !!b, data: () => b, id: b?.id }); settle(); },
    fail(err, i = P.reads.length - 1) { P.reads[i].bad(err); settle(); },
  };
  takeRateAsk(T0); // none left by another test
  settle();
  if (block) rig.act((o) => o.setIsBlocked(true));
  if (docs) rig.docs(docs);
  rig.wait(700); // the queue's gap from the mount
  return rig;
}

test('a push while the home screen is in front opens the rating of that booking', () => {
  const rig = homeRig();
  rig.push('b1');
  assert.deepEqual(rig.P.reads.map((r) => r.ref), ['bookings/b1'], 'the booking is read fresh');
  assert.equal(rig.up, null, 'nothing before the answer');
  rig.answer(job('b1'));
  rig.wait(600);
  assert.equal(rig.up, 'review');
  assert.equal(rig.about, 'b1');
  assert.equal(rig.out.rateAskSeen.current, true, 'the first visit\'s help leaves it alone');
});

test('a push while another screen is in front: taken when home comes back', () => {
  const rig = homeRig();
  rig.set({ focused: false });
  rig.push('b1');
  assert.equal(rig.P.reads.length, 0);
  rig.set({ focused: true });
  assert.equal(rig.P.reads.length, 1);
});

test('the visitor\'s home, a provider\'s, or one whose role is not known yet does not use the ask up', () => {
  for (const props of [{ visitor: true, role: null }, { role: null }, { role: 'cleaner' }]) {
    const rig = homeRig(props);
    rig.push('b1');
    rig.wait(5000);
    assert.equal(rig.P.reads.length, 0, JSON.stringify(props));
    assert.equal(takeRateAsk(T0 + 60_000), 'b1', 'still there for the client\'s own home');
  }
  // The role arrives: the ask is taken then.
  const rig = homeRig({ role: null });
  rig.push('b1');
  rig.set({ role: 'client' });
  assert.equal(rig.P.reads.length, 1);
});

test('already rated: said, and nothing opens; gone, not his, cancelled, not over yet: nothing', () => {
  const open = (b) => { const rig = homeRig(); rig.push('b1'); rig.answer(b); rig.wait(3000); return rig; };
  const rated = open(job('b1', { cleanerRating: 5 }));
  assert.deepEqual([rated.up, rated.P.toasts], [null, [he.rateAlready]]);
  for (const b of [null, job('b1', { clientUid: 'other' }), job('b1', { status: 'cancelled' }), job('b1', { status: 'confirmed', startTime: '20:00' })]) {
    const rig = open(b);
    assert.deepEqual([rig.up, rig.about, rig.P.toasts, rig.P.alerts, rig.out.rateAskId], [null, null, [], [], '']);
  }
  // Refused by the rules: it is not his. No connection: said, and logged.
  const refused = homeRig(); refused.push('b1'); refused.fail({ code: 'permission-denied' });
  assert.deepEqual([refused.P.alerts, refused.P.errors], [[], []]);
  const offline = homeRig(); offline.push('b1'); offline.fail({ code: 'unavailable' });
  assert.deepEqual([offline.P.alerts, offline.P.errors], [['not loaded'], ['home:rateAsk']]);
});

test('in the middle of a form: it is kept, and the window opens when it closes; a sheet with nothing typed makes room', () => {
  const rig = homeRig({ form: true, sheet: true });
  rig.push('b1');
  rig.answer(job('b1'));
  rig.wait(5000);
  assert.equal(rig.up, null);
  assert.ok(rig.out.booking, 'the booking form stands');
  assert.equal(rig.out.profile, null);
  rig.act((o) => o.setBooking(null));
  rig.wait(1200);
  assert.equal(rig.up, 'review');
});

test('by itself: once on entry, on the latest job; "later" holds; one that ends later is asked about', () => {
  const now = [job('b1', { startTime: '08:00' }), job('b2', { startTime: '12:00' }), job('b3', { cleanerRating: 5, startTime: '14:00' })];
  const rig = homeRig({ docs: now });
  assert.deepEqual([rig.up, rig.about], ['review', 'b2']);
  rig.act((o) => o.closeRating());
  rig.wait(1200);
  // Another booking changes, a minute passes: it stays away, and so does the older one.
  rig.docs([...now, job('b9', { status: 'confirmed', bookingDate: SETTLE_FROM, startTime: '20:00', hours: 1 })]);
  rig.wait(5 * 60_000);
  assert.deepEqual([rig.up, rig.about], [null, null]);
  // b9 ends while he is on the home screen: no snapshot comes, only the minute clock.
  rig.wait(4 * HOUR);
  assert.deepEqual([rig.up, rig.about], ['review', 'b9']);
});

test('rated anywhere: no window. A score that arrives closes the one that is up, and drops one still waiting', async () => {
  assert.equal(homeRig({ docs: [job('b1', { cleanerRating: 4 })] }).up, null);
  const up = homeRig({ docs: [job('b1')] });
  assert.equal(up.up, 'review');
  up.docs([job('b1', { cleanerRating: 4 })]);
  assert.deepEqual([up.up, up.about, up.out.showMandatoryReview, up.P.toasts], [null, null, false, [he.rateAlready]]);
  // Behind a form: it goes without a word.
  const behind = homeRig({ docs: [job('b1')], form: true });
  assert.deepEqual([behind.up, behind.about], [null, 'b1']);
  behind.docs([job('b1', { cleanerRating: 4 })]);
  behind.act((o) => o.setBooking(null));
  behind.wait(3000);
  assert.deepEqual([behind.up, behind.about, behind.P.toasts], [null, null, []]);
  // Cancelled, or gone.
  for (const list of [[job('b1', { status: 'cancelled' })], []]) {
    const rig = homeRig({ docs: [job('b1')] });
    rig.docs(list);
    assert.deepEqual([rig.up, rig.about, rig.P.toasts], [null, null, []]);
  }
  // Its own send: the score comes back with the bookings before the answer does.
  const own = homeRig({ docs: [job('b1')] });
  own.window.press('5/5').press(he.rateSend);
  own.docs([job('b1', { cleanerRating: 5 })]);
  assert.deepEqual([own.up, own.about, own.P.toasts], ['review', 'b1', []]);
  own.P.sends[0]();
  await own.answered();
  assert.deepEqual([own.up, own.about, own.P.toasts, own.P.offers], [null, null, [he.rateSent], ['b1']]);
});

test('asked for by the push or the banner: it does not come by itself as well', () => {
  const rig = homeRig();
  rig.push('b1');
  rig.docs([job('b1'), job('b2', { startTime: '12:00' })]);
  assert.equal(rig.about, null, 'the ask is on its way: nothing opens in between');
  rig.answer(job('b1'));
  rig.wait(1200);
  assert.deepEqual([rig.up, rig.about], ['review', 'b1']);
  rig.act((o) => o.closeRating());
  rig.wait(5 * 60_000);
  assert.deepEqual([rig.up, rig.about], [null, null]);
  // From the banner, over one that waits its turn.
  const banner = homeRig({ docs: [job('b1'), job('b2', { startTime: '12:00' })], form: true });
  assert.equal(banner.about, 'b2');
  banner.act((o) => { o.setBooking(null); o.openRating(job('b1')); });
  banner.wait(1200);
  assert.deepEqual([banner.up, banner.about, banner.out.showMandatoryReview], ['review', 'b1', false]);
});

test('a push while another job is being rated: what is typed there is kept, and that one is next', () => {
  const rig = homeRig({ docs: [job('b2', { startTime: '12:00' }), job('b1')] });
  assert.deepEqual([rig.up, rig.about], ['review', 'b2']);
  rig.push('b1');
  rig.wait(3000);
  assert.deepEqual([rig.up, rig.about, rig.P.reads.length], ['review', 'b2', 0]);
  rig.act((o) => o.closeRating());
  assert.equal(rig.P.reads.length, 1);
  rig.answer(job('b1'));
  rig.wait(1200);
  assert.deepEqual([rig.up, rig.about], ['review', 'b1']);
});

test('here for an order the sign-in was for: what waits is left to the banner on this visit', () => {
  const rig = homeRig({ docs: [job('b1')], cameFor: true });
  rig.wait(5 * 60_000);
  assert.deepEqual([rig.up, rig.about], [null, null]);
});

test('a push of a job that cannot be rated never opens the rating of another one', () => {
  const other = job('b2', { startTime: '12:00', cleanerName: 'רות לוי' });
  const late = homeRig({ docs: [job('b1'), other] });
  assert.equal(late.about, 'b2', 'with no push, it is the one that comes by itself');
  for (const b of [null, job('b1', { cleanerRating: 5 }), job('b1', { clientUid: 'x' }), job('b1', { status: 'cancelled' }), job('b1', { status: 'confirmed', startTime: '20:00' })]) {
    const rig = homeRig();
    rig.push('b1');
    rig.docs([...(b ? [b] : []), other]);
    rig.answer(b);
    rig.wait(5 * 60_000);
    assert.deepEqual([rig.up, rig.about], [null, null], JSON.stringify(b));
    // The one it was asked about later, on the same visit, still comes.
    rig.docs([other, job('b3', { startTime: '18:00', hours: 1 })]);
    rig.wait(HOUR);
    assert.equal(rig.about, 'b3');
  }
  // One that waited its turn behind a form makes way: it is not the one he tapped.
  const behind = homeRig({ docs: [other, job('b1', { cleanerRating: 5 })], form: true });
  assert.deepEqual([behind.up, behind.about], [null, 'b2']);
  behind.push('b1');
  behind.answer(job('b1', { cleanerRating: 5 }));
  behind.act((o) => o.setBooking(null));
  behind.wait(3000);
  assert.deepEqual([behind.up, behind.about, behind.P.toasts], [null, null, [he.rateAlready]]);
});

test('it does not come up over somebody who is typing: the minute after he is done', () => {
  const rig = homeRig({ docs: [job('b1')], typing: true });
  rig.wait(3 * 60_000);
  assert.deepEqual([rig.up, rig.about], [null, null]);
  rig.P.typing = false;
  rig.wait(60_000 + 1200);
  assert.deepEqual([rig.up, rig.about], ['review', 'b1']);
});

test('"book her again", from the bookings: read once home is in front and the providers are here, and nothing else comes up', () => {
  const rig = homeRig();
  rig.set({ focused: false, loaded: false });
  askRebook('b1', T0);
  rig.docs([job('b1', { cleanerRating: 5 }), job('b2', { startTime: '12:00' })]);
  rig.act((o) => o.closeRating());
  rig.set({ focused: true });
  assert.equal(rig.P.reads.length, 0, 'the providers first: her card opens from their list');
  rig.set({ loaded: true });
  rig.answer(job('b1', { cleanerRating: 5 }));
  assert.deepEqual([rig.P.reads.map((r) => r.ref), rig.P.booked], [['bookings/b1'], ['b1']]);
  assert.equal(takeRebookAsk(T0), '', 'once');
  // Another account's, or gone: nothing. Not loaded: said, and logged.
  const ask = () => { const r = homeRig(); r.set({ focused: false }); askRebook('b1', T0); r.set({ focused: true }); return r; };
  for (const b of [null, job('b1', { clientUid: 'x' })]) { const r = ask(); r.answer(b); assert.deepEqual([r.P.booked, r.P.alerts], [[], []]); }
  const off = ask(); off.fail(new Error('offline'));
  assert.deepEqual([off.P.booked, off.P.alerts, off.P.errors], [[], ['not loaded'], ['home:rebookAsk']]);
  // The visitor's home and a provider's leave it.
  askRebook('b1', T0);
  homeRig({ role: 'cleaner' }); homeRig({ visitor: true, role: null });
  assert.equal(takeRebookAsk(T0 + REBOOK_ASK_MS - 1), 'b1');
  askRebook('b1', T0);
  assert.equal(takeRebookAsk(T0 + REBOOK_ASK_MS), '', 'too old');
});

test('the payment sheet has its turn among home\'s windows, and goes when the job is settled elsewhere', () => {
  const rig = homeRig({ docs: [job('b1', { cleanerRating: 5 })] });
  rig.act((o) => o.setPayFor(o.clientDocs[0]));
  rig.wait(100);
  assert.equal(rig.up, 'pay');
  // More time was approved meanwhile: still to pay.
  rig.docs([job('b1', { cleanerRating: 5, total: 320 })]);
  assert.equal(rig.up, 'pay');
  assert.ok(rig.window.says('\u2066₪320\u2069'), 'and it says how much now');
  // She pressed "received".
  rig.docs([job('b1', { cleanerRating: 5, paymentStatus: 'paid' })]);
  assert.deepEqual([rig.up, rig.out.payFor, rig.P.toasts], [null, null, [he.paid]]);
  // Called off: nothing is said about paying.
  rig.docs([job('b1', { cleanerRating: 5 })]);
  rig.act((o) => o.setPayFor(o.clientDocs[0]));
  rig.wait(1200);
  assert.equal(rig.up, 'pay');
  rig.docs([job('b1', { cleanerRating: 5, status: 'cancelled' })]);
  assert.deepEqual([rig.up, rig.out.payFor, rig.P.toasts], [null, null, [he.paid]]);
  assert.match(home, /<PaySheet\n[^>]*visible=\{shownWindow === 'pay'\}/);
  assert.ok(home.includes("onShow={() => windowShown('pay')}"));
});

test('the admin\'s block stays, and its button leads to the rating; an overdue rating blocks nobody any more', () => {
  assert.ok(home.includes('if (data?.blockedUntilReview) setIsBlocked(true);'));
  assert.equal(home.split('setIsBlocked(true)').length - 1, 1, 'the admin alone');
  assert.ok(home.includes('{isBlocked && !showMandatoryReview && !rateAsked && ('));
  assert.ok(home.includes('onPress={rateToUnblock}'));
  assert.doesNotMatch(home, /reviewDeadlineDays|new Date\(b\.reviewDeadline\)/, 'no countdown, no deadline');
  // Older than the banner's own days: still the one to rate.
  const rig = homeRig({ block: true });
  rig.act((o) => o.rateToUnblock());
  assert.deepEqual([rig.out.isBlocked, rig.P.alerts], [true, ['no bookings yet']], 'not known yet is not "nothing to rate"');
  rig.docs([job('old', { bookingDate: '2026-11-02' })]);
  assert.equal(rig.about, null, 'it does not come by itself');
  rig.act((o) => o.rateToUnblock());
  assert.equal(rig.about, 'old');
  rig.act((o) => o.onRated(4));
  assert.equal(rig.out.isBlocked, false);
  // One more waits: the block stands until it is rated too.
  const two = homeRig({ block: true, docs: [job('b1'), job('b2', { startTime: '12:00' })] });
  two.act((o) => o.onRated(3));
  assert.deepEqual([two.out.isBlocked, two.P.offers], [true, []]);
});

// ── A job the provider forgot to close ──────────────────────────────────────

test('a forgotten job is closed once, not again and again when it is refused', () => {
  const R = miniReact();
  const writes = [];
  const P = { docs: [], now: T0, errors: [] };
  class Clock extends Date { constructor(...a) { if (a.length) super(...a); else super(P.now); } }
  const Home = run(`function Home() { const myRole = 'client', clientDocs = P.docs; ${cut(home, 'const closeTried = useRef(', '}, [myRole, clientDocs]);', 'closing')} } return Home;`, {
    P, ...R.hooks, Date: Clock, closesByItself, db: {}, doc: (_db, ...p) => p.join('/'), logError: (w) => P.errors.push(w),
    updateDoc: (ref, data) => { writes.push([ref, data]); return { catch() {} }; },
  });
  const snap = (...list) => { P.docs = list; R.flush(Home); };
  snap(job('b1', { status: 'confirmed' }), job('b2', { status: 'active', startTime: '16:00', hours: 4 }), job('b3', { status: 'confirmed', recurring: 'weekly' }), job('b4', { status: 'confirmed', cleanerRating: 5 }));
  assert.deepEqual(writes.map((w) => w[0]), ['bookings/b1', 'bookings/b4']);
  assert.deepEqual(writes[0][1], { status: 'done', reviewRequired: true, reviewDeadline: new Date(T0 + 7 * 86_400_000).toISOString(), autoClosed: true });
  assert.equal(writes[1][1].reviewRequired, false, 'rated before it was closed');
  // Refused: the write is undone here, and that is a snapshot of its own.
  snap(job('b1', { status: 'confirmed' }));
  snap(job('b1', { status: 'confirmed' }));
  assert.equal(writes.length, 2);
  P.now += 11 * 60_000;
  snap(job('b1', { status: 'confirmed' }));
  assert.equal(writes.length, 3);
});

// ── The one save ────────────────────────────────────────────────────────────

function reviewsWith(booking, cleaner = { rating: 5, reviewCount: 1 }) {
  const store = { 'bookings/b1': booking, 'users/p1': cleaner, 'users/c1': { name: 'דנה' } };
  const log = [];
  const snap = (ref) => ({ exists: () => !!store[ref], data: () => store[ref] });
  const firestore = {
    doc: (_db, ...p) => p.join('/'), getDoc: async (ref) => snap(ref),
    runTransaction: async (_db, fn) => {
      const writes = [];
      await fn({ get: async (ref) => { log.push(['read', ref]); return snap(ref); }, update: (ref, d) => writes.push(['update', ref, d]), set: (ref, d) => writes.push(['set', ref, d]) });
      log.push(...writes);
    },
  };
  const R = loadReviews({ firestore, notify: (e) => log.push(['notify', e]) });
  return { R, log };
}

test('the save reads the job first: a second score writes nothing', async () => {
  const { R, log } = reviewsWith(job('b1', { cleanerRating: 3 }));
  await assert.rejects(R.submitReview({ cleanerId: 'p1', bookingId: 'b1', rating: 5 }), R.AlreadyRatedError);
  assert.deepEqual(log, [['read', 'bookings/b1']]);
  await assert.rejects(R.submitReview({ cleanerId: 'p1', bookingId: 'b1', rating: 0 }), R.InvalidRatingError);
});

test('score, review and average land together; a job still open keeps the provider\'s own "end"', async () => {
  for (const [status, waved] of [['done', true], ['confirmed', false], ['active', false]]) {
    const { R, log } = reviewsWith(job('b1', { status }));
    await R.submitReview({ cleanerId: 'p1', bookingId: 'b1', rating: 4, text: ' טוב ' });
    const at = (kind, ref) => log.find((x) => x[0] === kind && x[1] === ref)?.[2];
    assert.equal(at('update', 'bookings/b1').cleanerRating, 4);
    assert.equal(at('update', 'bookings/b1').cleanerReviewText, 'טוב');
    assert.equal('reviewRequired' in at('update', 'bookings/b1'), waved, status);
    assert.equal(at('set', 'users/p1/reviews/b1').stars, 4);
    assert.deepEqual(at('update', 'users/p1'), { ratedBooking: 'b1', rating: 4.5, reviewCount: 2, reviews: 2, reviewsCount: 2 });
    assert.deepEqual(log.at(-1), ['notify', { event: 'review_posted', cleanerId: 'p1', bookingId: 'b1' }]);
  }
});

test('nothing else in the app writes a score, and no half of one is ever written', () => {
  for (const f of ['app/home.tsx', 'app/profile.tsx', 'app/messages.tsx']) assert.doesNotMatch(read(f), /cleanerReviewText:|ratedBooking:/, f);
});

// ── The two products, side by side ──────────────────────────────────────────

test('the banner, the sheet and the rating window say the same words as on the website', crossRepo, () => {
  const words = (src) => [...new Set([...src.replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, '').matchAll(/\bw\.([a-zA-Z]+)/g)].map((m) => m[1]))].sort();
  // A computer's own: the code to scan, and what a browser refused to copy. The
  // phone's own: Bit, or PayBox, did not open — a browser never says so.
  const siteOnly = new Set(['onPhoneOnly', 'scan', 'copyFailed']);
  const appOnly = new Set(['openFailed']);
  for (const [app, web] of [['lib/ClientJobBanner.tsx', 'JobBanner'], ['lib/NoShowAsk.tsx', 'NoShowAsk'], ['lib/PaySheet.tsx', 'PaySheet'], ['lib/PayAsked.tsx', 'PayAsked'], ['lib/AskPaySheet.tsx', 'AskPaySheet'], ['lib/RateWindow.tsx', 'RateWindow']]) {
    const site = words(fs.readFileSync(path.join(SITE, `src/components/${web}.tsx`), 'utf8')).filter((x) => !siteOnly.has(x));
    assert.deepEqual(words(read(app)).filter((x) => !appOnly.has(x)), site, web);
  }
});

test('…and in the same colours and sizes', crossRepo, () => {
  const css = fs.readFileSync(path.join(SITE, 'src/styles/settle.css'), 'utf8');
  const banner = read('lib/ClientJobBanner.tsx');
  for (const c of ['#E6F1FB', '#185FA5', '#0C447C', '#E2E8F0', '#475569', '#D1FAE5', '#065F46']) {
    assert.ok(css.includes(c) && banner.includes(c), c);
  }
  // One colour in every state (Ofek, 1.1.2027): the amber of a job that waits is gone.
  const rules = css.match(/\.(?:job-banner|jb-)[^}]*\}/g).join('\n');
  for (const c of ['#FFF8E6', '#F59E0B']) assert.ok(!rules.includes(c) && !banner.includes(c), c);
  for (const [web, app] of [[/\.jb-when \{ font-size: 17px; font-weight: 900;/, /when: +\{[^}]*fontSize: 17, fontWeight: '900'/], [/\.jb-what \{[^}]*font-size: 13\.5px; font-weight: 600;/, /what: +\{[^}]*fontSize: 13\.5, fontWeight: '600'/], [/\.jb-btn \{[^}]*min-height: 36px;/, /step: +\{[^}]*minHeight: 36,/]]) {
    assert.match(css, web);
    assert.match(banner, app);
  }
});

test('a line made only of isolated names carries the screen\'s own side', () => {
  // Isolates have none of their own: with nothing before them the phone laid the
  // line out left to right, and the banner read "town · service · name" in Hebrew.
  const mark = "isRTL ? '\\u200F' : '\\u200E'";
  const banner = read('lib/ClientJobBanner.tsx');
  assert.ok(banner.includes(`const side = ${mark};`));
  for (const line of ['when', 'what']) assert.ok(banner.includes(`{side}{${line}}</T>`), line);
  assert.ok(read('lib/RateWindow.tsx').includes(`{${mark}}{[b?.cleanerName`));
});

// The hour of a cleaning that is over stands still while he pays or rates (lib/bannerTurn), and the
// rating window comes in two ways: by itself, and by the banner's own button, which was left out at first.
test('the banner waits behind every window of paying and rating, whichever way it came', () => {
  const busy = /<ClientJobBanner[\s\S]*?busy=\{([^}]*)\}/.exec(home) ?? /<JobBanner[\s\S]*?busy=\{([^}]*)\}/.exec(home);
  assert.ok(busy);
  for (const state of ['payFor', 'showMandatoryReview', 'rateAsked']) assert.match(busy[1], new RegExp(`\\b${state}\\b`), state);
  // The website's too, where it is at hand: on GitHub the app is tested alone.
  const site = path.join(SITE, 'src/pages/Home.tsx');
  if (fs.existsSync(site)) assert.match(fs.readFileSync(site, 'utf8'), /busy=\{!!paying \|\| !!rating\}/);
});
