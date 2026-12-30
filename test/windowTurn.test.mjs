// "Order again" from the bookings met the window of a cancellation: the form opened on a
// timer of its own while the window queue was showing that one. An iPhone refuses a second
// Modal and React Native never asks again, so it stayed set with nothing on screen, and
// once the window was closed not one button on the home screen answered until the app was
// started again (seen on an iPhone, and made to happen twice in the simulator, 31.12.2026).
// Every sheet of home that opens after something else now waits for its turn in the queue.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { cut, miniReact } from './miniReact.mjs';
import { loadLib, mount, parts, screenPart, wide, windowParts } from './drawn.mjs';

const home = fs.readFileSync(new URL('../app/home.tsx', import.meta.url), 'utf8');
/** iOS: how long a window takes to slide away. */
const MODAL_EXIT_MS = 400;

/** Home's own queue, the ask for a sheet and its turn, on a clock of the test's own and on iOS's rule for windows. */
function rig({ cancelled = null, booking = null, focused = true, waits = [] } = {}) {
  const clock = { now: 1_000_000, seq: 0, timers: [] };
  const P = { focused, waits };
  const R = miniReact();
  const src = `
    ${cut(home, 'const WINDOW_RETRY_MS = 1500;', '\n  return { shown, onShow };\n}', 'the window queue')}
    function Home() {
      const homeFocused = P.focused, screenCovered = false, blocked = false;
      const [cancelledPopup, setCancelledPopup] = useState(P.cancelled), [booking, setBooking] = useState(P.booking), [drawer, setDrawer] = useState(false);
      const urgentAsk = null, jobForm = null, rateAsked = false, pendingReviewBooking = null, payFor = null, urgentPopupReq = null, newBookingModal = null, confirmedPopup = null, boardHelpOpen = P.help, showMandatoryReview = false, rebookOffer = null;
      const profile = null, chatWith = null, a11yOpen = false, filterVisible = false, freeSheetOpen = false, quickRebookOpen = false, urgentOpen = false, reportOpen = false, postJobOpen = false;
      ${cut(home, 'const [nextSheet, setNextSheet] = ', 'setNextSheet({ at: Date.now(), open });', 'the ask')}
      const [extensionWaits, setExtensionWaits] = useState(false);
      ${cut(home, 'const otherSheetUp = ', ';', 'home\'s other sheets')}
      ${cut(home, 'const { shown: shownWindow, onShow: windowShown } = useWindowQueue([', 'soft: otherSheetUp });', 'the queue')}
      ${cut(home, "useEffect(() => {\n    if (shownWindow !== 'sheet' || !nextSheet) return;", 'homeFocused, screenCovered, windowShown]);', 'its turn')}
      const more = ExtensionAskSheet({ bookings: P.waits, onWaits: setExtensionWaits, shown: shownWindow === 'extension', onShow: () => windowShown('extension') });
      return { shownWindow, windowShown, openInTurn, setBooking, setCancelledPopup, setDrawer, more, up: { booking: !!booking, drawer, extension: more.props.visible } };
    }`;
  const timers = {
    setTimeout: (fn, ms = 0) => { const id = ++clock.seq; clock.timers.push({ id, at: clock.now + Math.max(0, ms), fn }); return id; },
    clearTimeout: (id) => { clock.timers = clock.timers.filter((t) => t.id !== id); },
  };
  const { ExtensionAskSheet } = loadLib('lib/JobExtensionUI.tsx', new Proxy({
    react: { __esModule: true, default: {}, ...R.hooks }, 'react-native': parts(),
    './bookingAmount': { pendingExtension: (b) => b.ask }, './LanguageContext': { useAppColors: () => ({}) }, './wide': wide,
  }, { has: () => true, get: (o, k) => o[k] ?? parts() }));
  const Home = screenPart(src, 'Home', { P: Object.assign(P, { cancelled, booking, help: false }), ...R.hooks, ...timers, Date: { now: () => clock.now }, wasAnnounced: () => false, ExtensionAskSheet, SHEET_EXIT_MS: Number(home.match(/\nconst SHEET_EXIT_MS = (\d+);/)[1]) });
  const up = new Set(), refused = new Set(), events = [];
  let gone = -Infinity, out;
  const present = () => {
    const want = new Set(Object.keys(out.up).filter((k) => out.up[k]));
    if (out.shownWindow && !['sheet', 'extension'].includes(out.shownWindow)) want.add(out.shownWindow);
    for (const n of [...up]) if (!want.has(n)) { up.delete(n); gone = clock.now; events.push(`gone ${n}`); }
    for (const n of [...refused]) if (!want.has(n)) refused.delete(n);
    let told = false;
    for (const n of want) {
      if (up.has(n) || refused.has(n)) continue;
      if (up.size || clock.now - gone < MODAL_EXIT_MS) { refused.add(n); events.push(`refused ${n}`); continue; }
      up.add(n); events.push(`up ${n}`);
      if (n === 'extension') { out.more.props.onShow(); told = true; } else if (n === out.shownWindow) { out.windowShown(n); told = true; }
    }
    return told;
  };
  const settle = () => { for (let n = 0; ; n++) { assert.ok(n < 50); out = R.flush(Home); if (!present()) return; } };
  const it = {
    events,
    /** What stays set with nothing on screen: the state in which home no longer answered. */
    get stuck() { return [...refused]; },
    get up() { return [...up]; },
    act(fn) { fn(out); settle(); return it; },
    set(more) { Object.assign(P, more); settle(); return it; },
    wait(ms) {
      const end = clock.now + ms;
      for (;;) {
        const due = clock.timers.filter((t) => t.at <= end).sort((a, b) => a.at - b.at || a.id - b.id)[0];
        if (!due) break;
        clock.now = Math.max(clock.now, due.at);
        timers.clearTimeout(due.id); due.fn(); settle();
      }
      clock.now = end;
      return it;
    },
  };
  settle();
  return it;
}
const orderAgain = (o) => o.openInTurn(() => o.setBooking({ id: 'p1' }));
const CALLED_OFF = { id: 'b1' };

test('"order again" meets a cancellation: the form opens once its window was closed, and nothing is left behind', () => {
  // As it was measured: back on home, her details read 45 ms after the window came up.
  const it = rig({ cancelled: CALLED_OFF, focused: false });
  it.set({ focused: true }).wait(545);
  assert.deepEqual(it.up, ['cancelled']);
  it.act(orderAgain).wait(20_000);
  assert.deepEqual([it.up, it.stuck], [['cancelled'], []], 'he reads it for as long as he likes');
  it.act((o) => o.setCancelledPopup(null)).wait(1500);
  assert.deepEqual([it.up, it.stuck, it.events], [['booking'], [], ['up cancelled', 'gone cancelled', 'up booking']]);
});

test('both asked for in the same moment: the cancellation, and then the form', () => {
  const it = rig({ cancelled: CALLED_OFF, focused: false });
  it.act(orderAgain).set({ focused: true }).wait(3000);
  assert.deepEqual([it.up, it.stuck], [['cancelled'], []]);
  it.act((o) => o.setCancelledPopup(null)).wait(1500);
  assert.deepEqual([it.up, it.stuck], [['booking'], []]);
  // With no other window it opens once the screen before it has slid away.
  const alone = rig();
  alone.act(orderAgain).wait(499);
  assert.deepEqual(alone.up, []);
  alone.wait(200);
  assert.deepEqual(alone.events, ['up booking']);
});

test('a sheet he opened meanwhile is kept, and what waited is let go; what opens by itself comes after it', () => {
  const it = rig();
  it.act(orderAgain).act((o) => o.setDrawer(true)).wait(60_000);
  assert.deepEqual([it.up, it.stuck], [['drawer'], []]);
  it.act((o) => o.setDrawer(false)).wait(3000);
  assert.deepEqual([it.stuck, it.events.filter((e) => e.startsWith('refused'))], [[], []]);
  const help = rig({ focused: false });
  help.act(orderAgain).set({ focused: true, help: true }).wait(5000);
  assert.deepEqual([help.up, help.stuck], [['booking'], []]);
});

test('more time asked while a form is open: the question comes after the form, and home answers', () => {
  const it = rig({ booking: { id: 'p1' } });
  it.set({ waits: [{ id: 'b2', ask: { at: 't1' } }] }).wait(10_000);
  assert.deepEqual([it.up, it.stuck], [['booking'], []]);
  it.act((o) => o.setBooking(null)).wait(2000);
  assert.deepEqual([it.up, it.stuck, it.events], [['extension'], [], ['up booking', 'gone booking', 'up extension']]);
  // Answered: gone, and the turn with it.
  it.set({ waits: [] }).wait(2000);
  assert.deepEqual([it.up, it.stuck], [[], []]);
});

test('no sheet of home opens on a timer of its own', () => {
  const late = /setTimeout\(\s*(?:\(\) => \{?\s*)?(?:set(?:Booking|PostJobOpen|UrgentOpen|ReportOpen|A11yOpen|ChatWith|Profile|FreeSheetOpen|QuickRebookOpen)\((?!null|false)|openNewPostJob|openPostJobAt|openChat\()/g;
  assert.deepEqual([...home.matchAll(late)].map((m) => home.slice(m.index, m.index + 80)), []);
  for (const asks of ['openInTurn(() => setBooking(cleaner)); }}', 'openInTurn(() => setReportOpen(true)); }}', 'openInTurn(() => setA11yOpen(true)); }}', 'openInTurn(() => actOnIntentRef.current(it));', 'openInTurn(openNewPostJob);'])
    assert.ok(home.includes(asks), asks);
});

test('a photo of her work opens inside her profile: beside it an iPhone refused it, and home was dead after', async () => {
  const PHOTOS = ['data:image/png;base64,A', 'data:image/png;base64,B'];
  const style = new Proxy({}, { get: () => ({}) });
  const names = Object.fromEntries(['View', 'T', 'TouchableOpacity', 'LinearGradient', 'Image', 'ServiceInfoBtn', 'Modal', 'ScrollView', 'HeaderButton', 'Stars', 'ReviewsModal', 'CleanerTraitsSection'].map((x) => [x, x]));
  const it = mount((hooks) => {
    return screenPart(cut(home, 'function CleanerProfile(', '\n}\n', 'the profile'), 'CleanerProfile', {
      ...windowParts, ...names, ...hooks, React: hooks, fetchPortfolio: async () => PHOTOS, useAvatar: () => '', trNow: (k) => k, stripEmoji: (x) => x, newestReviews: (x) => x, shapeReview: (x) => x, NO_TYPES: [],
      useLanguage: () => ({ t: new Proxy({}, { get: (_o, k) => String(k) }), lang: 'he', isRTL: true }), useAppColors: () => style, createS: () => style, rtlRows: (s) => s, useSafeAreaInsets: () => ({ top: 0, bottom: 0 }),
      collection: () => ({}), getDocs: async () => ({ empty: true, docs: [], metadata: {} }), db: {}, TEXT: style, HC: style,
      ...Object.fromEntries(['cityOf', 'shownRating', 'trLang', 'shownPrice', 'cleanerLevel'].map((x) => [x, () => ''])),
    });
  }, { cleaner: { id: 'p1', uid: 'p1', name: 'דנה', types: [], payment: [], reviews: 0 }, visible: true, onClose() {}, onBook() {}, onChat() {} });
  await it.answered();
  const over = () => [it.all()[0].props.over].flat(9).flatMap((n) => [n, n?.props?.children].flat(9)).filter((n) => n?.type === 'Modal');
  assert.equal(it.all()[0].type, 'AppWindow');
  assert.equal(over().length, 1);
  assert.equal(over()[0].props.visible, false);
  it.all().find((e) => e.props.accessibilityRole === 'imagebutton' && e.props.accessibilityLabel.endsWith('2/2')).props.onPress();
  it.draw();
  assert.equal(over()[0].props.visible, true);
  over()[0].props.onRequestClose(); it.draw();
  assert.equal(over()[0].props.visible, false);
  assert.ok(!/photoViewerOpen/.test(home), 'home has none of its own');
});
