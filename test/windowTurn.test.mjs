// "Order again" from the bookings met the window of a cancellation: the form opened on a
// timer of its own while the window queue was showing that one. An iPhone refuses a second
// Modal and React Native never asks again, so it stayed set with nothing on screen, and
// once the window was closed not one button on the home screen answered until the app was
// started again (seen on an iPhone, and made to happen twice in the simulator, 31.12.2026).
// Every sheet of home that opens after something else now waits for its turn in the queue.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as retention from '../.tsbuild/retention.mjs';
import * as providerPrice from '../.tsbuild/providerPrice.mjs';
import * as traits from '../.tsbuild/cleanerTraits.mjs';
import * as serviceDescriptions from '../.tsbuild/serviceDescriptions.mjs';
import * as serviceLines from '../.tsbuild/serviceLines.mjs';
import { stripEmoji } from '../.tsbuild/jobUtils.mjs';
import translations from '../.tsbuild/translations.mjs';
import { cut, miniReact } from './miniReact.mjs';
import { loadLib, mount, parts, screenPart, wide, windowParts } from './drawn.mjs';

const home = fs.readFileSync(new URL('../app/home.tsx', import.meta.url), 'utf8');
/** iOS: how long a window takes to slide away. */
const MODAL_EXIT_MS = 400;

/** Home's own queue, the ask for a sheet and its turn, on a clock of the test's own and on iOS's rule for windows. */
function rig({ cancelled = null, booking = null, focused = true, waits = [], details = async () => ({}), intent = false } = {}) {
  const clock = { now: 1_000_000, seq: 0, timers: [] };
  const P = { focused, waits, details, intent };
  const R = miniReact();
  const src = `
    ${cut(home, 'const WINDOW_RETRY_MS = 1500;', '\n  return { shown, up: shown !== null && onScreen === shown ? shown : null, onShow };\n}', 'the window queue')}
    function Home() {
      const homeFocused = P.focused, screenCovered = false, blocked = false;
      const [cancelledPopup, setCancelledPopup] = useState(P.cancelled), [booking, setBooking] = useState(P.booking), [drawer, setDrawer] = useState(false);
      const [prebookData, setPrebookData] = useState(null), [bookingPreset, setBookingPreset] = useState(null), [whenCalOpen, setWhenCalOpen] = useState(false), [enlargedPhoto, setEnlargedPhoto] = useState(null), [guestAsk, setGuestAsk] = useState(null), [quickRebookOpen, setQuickRebookOpen] = useState(false);
      const rebookOfferBusy = useRef(false), realCleaners = [DANA, RUTH], setRebookOffer = () => {}, blockWith = () => 'none', t = {}, trNow = (k) => k, storedDetails = P.details, logError = (_w, err) => { throw err; };
      const urgentAsk = null, jobForm = null, rateAsked = false, pendingReviewBooking = null, payFor = null, urgentPopupReq = null, newBookingModal = null, confirmedPopup = null, boardHelpOpen = P.help, showMandatoryReview = false, rebookOffer = null;
      const [profile, setProfile] = useState(null), [link, setLink] = useState(null), linkDone = useCallback(() => setLink(null), []), [resume, setResume] = useState(P.resume ?? null), resumeVisit = { current: !!P.intent }, resumeRead = useRef(!P.intent), cleanersLoaded = true, cameForElse = {}, rateAskSeen = {};
      if (resume) resumeRead.current = true;
      const setFilterVisible = () => {}, setA11yOpen = () => {}, setFreeSheetOpen = () => {}, setProfileReviews = () => {}, setReportOpen = (x) => { P.report = x; };
      const chatWith = null, a11yOpen = false, filterVisible = false, freeSheetOpen = false, urgentOpen = false, reportOpen = !!P.report, [postJobOpen, setPostJobOpen] = useState(false);
      ${cut(home, 'const [nextSheet, setNextSheet] = ', 'setNextSheet({ at: Date.now(), open });', 'the ask')}
      const [extensionWaits, setExtensionWaits] = useState(false), [partWindowUp, setPartWindowUp] = useState(false);
      ${cut(home, 'const otherSheetUp = ', ';', 'home\'s other sheets')}
      ${cut(home, 'const { shown: shownWindow, up: windowUp, onShow: windowShown } = useWindowQueue([', 'soft: otherSheetUp });', 'the queue')}
      ${cut(home, "useEffect(() => {\n    if (shownWindow !== 'sheet' || !nextSheet) return;", 'homeFocused, screenCovered, windowShown]);', 'its turn')}
      ${cut(home, "useEffect(() => {\n    if (!link) return;", 'booking, cleanersLoaded]);', "a personal link's")}
      ${cut(home, 'const bookAgain = async (', '\n  };\n', '"order again"')}
      const fromList = ${cut(home, '(cleaner, prevB) => {', '}}\n', '"order again" from the past bookings').slice(0, -2)};
      const shut = ${cut(home, '() => { setBooking(null); setPrebookData(null);', '}}\n', 'the form closed').slice(0, -2)};
      const cal = ${cut(home, "        onChange={d => {\n          const ymd = ymdOf(d);", '\n        }}\n', 'a day of the calendar').replace('onChange={', '').trimEnd().slice(0, -1)};
      const visitor = false, ymdOf = (d) => d, whenRangeOf = () => ({}), datePickStart = () => ({ h: 10 }), setWhenPick = () => {}, openPostJobAt = (p) => setPostJobOpen(p), openNewPostJob = () => {}, requireAccount = () => {};
      const more = ExtensionAskSheet({ bookings: P.waits, onWaits: setExtensionWaits, shown: shownWindow === 'extension', onShow: () => windowShown('extension') });
      return { shownWindow, windowShown, openInTurn, setBooking, setCancelledPopup, setDrawer, setWhenCalOpen, setEnlargedPhoto, setQuickRebookOpen, setPartWindowUp, setLink, setResume, setProfile, profile, bookAgain, fromList, shut, cal, more, form: { of: booking?.id, prebookData, bookingPreset }, up: { booking: !!booking, profile: !!profile, report: !!P.report, post: !!postJobOpen, drawer, calendar: whenCalOpen, photo: !!enlargedPhoto, list: quickRebookOpen, part: !!P.part?.(), extension: more.props.visible } };
    }`;
  const timers = {
    setTimeout: (fn, ms = 0) => { const id = ++clock.seq; clock.timers.push({ id, at: clock.now + Math.max(0, ms), fn }); return id; },
    clearTimeout: (id) => { clock.timers = clock.timers.filter((t) => t.id !== id); },
  };
  const { ExtensionAskSheet } = loadLib('lib/JobExtensionUI.tsx', new Proxy({
    react: { __esModule: true, default: {}, ...R.hooks }, 'react-native': parts(),
    './bookingAmount': { pendingExtension: (b) => b.ask }, './LanguageContext': { useAppColors: () => ({}) }, './wide': wide,
  }, { has: () => true, get: (o, k) => o[k] ?? parts() }));
  const Home = screenPart(src, 'Home', { P: Object.assign(P, { cancelled, booking, help: false }), ...R.hooks, ...timers, Date: { now: () => clock.now }, wasAnnounced: () => false, ExtensionAskSheet, DANA, RUTH, SHEET_EXIT_MS: Number(home.match(/\nconst SHEET_EXIT_MS = (\d+);/)[1]), SHEET_ASK_MS: eval(home.match(/\nconst SHEET_ASK_MS = ([\d* ]+);/)[1]) });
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
    /** What home gives a part of it to tell of a window of its own (`part`: whether that one is drawn). */
    get tell() { return out.setPartWindowUp; },
    /** Whose booking form is set, and what it opens on. */
    get form() { return out.form; },
    get profile() { return out.profile; },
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
const DANA = { id: 'p1' }, RUTH = { id: 'p2' };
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

// 31.12.2026, found in review: what "order again" would have opened on was set before its turn.
test('"order again" that never opened leaves nothing behind for the next form, and does not change one that is open', async () => {
  const b = { id: 'b7', cleanerId: 'p1', serviceTypes: ['חלונות'], hours: 6 }, address = 'סוקולוב 9, רמת גן';
  const ways = [async (it) => { await it.act((o) => { it.asked = o.bookAgain(b, () => true); }).asked; }, async (it) => { it.act((o) => o.fromList(DANA, { ...b, address })); }];
  for (const ask of ways) {
    const it = rig({ details: async () => ({ address }) });
    await ask(it);
    it.wait(0).act((o) => o.setDrawer(true)).wait(60_000).act((o) => o.setDrawer(false)).wait(2000);
    assert.deepEqual([it.up, it.form], [[], { of: undefined, prebookData: null, bookingPreset: null }]);
    // Ruth's form, opened from her card meanwhile.
    const open = rig({ booking: RUTH, details: async () => ({ address }) });
    await ask(open);
    open.wait(60_000);
    assert.deepEqual([open.up, open.form], [['booking'], { of: 'p2', prebookData: null, bookingPreset: null }]);
    // And in its turn it opens with all of it, on no other day; closed, it lets go of it.
    const own = rig({ details: async () => ({ address }) });
    await ask(own);
    own.wait(2000);
    assert.deepEqual([own.up, own.form], [['booking'], { of: 'p1', prebookData: { ...b, address }, bookingPreset: null }]);
    own.act((o) => o.shut());
    assert.equal(own.form.prebookData, null);
  }
});

test('the calendar of the "when" card, or a large photo, is up when a form\'s turn comes: nothing is refused, and home answers', () => {
  for (const [on, off] of [[(o) => o.setWhenCalOpen(true), (o) => o.setWhenCalOpen(false)], [(o) => o.setEnlargedPhoto('x'), (o) => o.setEnlargedPhoto(null)]]) {
    const it = rig();
    it.act(orderAgain).act(on).wait(3000).act(off).wait(3000);
    assert.deepEqual([it.stuck, it.events.filter((e) => e.startsWith('refused'))], [[], []]);
    it.act((o) => o.setBooking(RUTH)).wait(1000);
    assert.deepEqual([it.up, it.stuck], [['booking'], []], 'the next "book" opens');
  }
  // A day pressed in that calendar: its own form still opens, once it has faded.
  const day = rig();
  day.act((o) => o.setWhenCalOpen(true)).wait(5000).act((o) => { o.cal('2027-01-06'); o.setWhenCalOpen(false); }).wait(1200);
  assert.deepEqual([day.up, day.stuck, day.events], [['post'], [], ['up calendar', 'gone calendar', 'up post']]);
});

// Found in review the same day: two windows keep their own state, and the queue knew of neither.
const he = translations.he;
const hebrew = () => ({ t: he, lang: 'he', isRTL: true, flipSide: true, textScale: 1, setLang() {} });
const part = (w) => ({
  up: () => w.all().some((e) => e.type === 'Modal' && e.props.visible),
  open() { w.all().find((e) => e.type === 'TouchableOpacity').props.onPress(); w.draw(); },
  close() { w.press(he.closeBtn); },
  leave: w.leave,
});
/** The details of a service, from the open card of a provider as home lists her. */
function serviceDetails(tell, types = ['חלונות']) {
  const nothing = Object.fromEntries(['visitorBook', 'onBookCard', 'visitorChat', 'openChat', 'openProfileReviews', 'handleSelectCleaner', 'handleShowOnMap', 'setEnlargedPhoto', 'setDrawerH', 'setProfile', 'setProfileReviews', 'setPrebookData', 'setBookingPreset', 'setBooking'].map((x) => [x, () => {}]));
  const listed = screenPart(`const it = ${cut(home, '<CleanerCard\n', '\n            />', 'a card of the list')};`, 'it', {
    ...nothing, CleanerCard: 'CleanerCard', setPartWindowUp: tell, c: { id: 'p1', uid: 'p1', name: 'דנה', city: 'חיפה', types, payment: [], price: 90, available: true }, selected: 'p1', visitor: false, whenOn: false, pendingCleanerIds: new Set(), searchQ: '', filterTypes: [], cols: 1,
  });
  const blank = new Proxy({}, { get: () => ({}) });
  const card = mount((hooks) => screenPart(cut(home, 'function CleanerCardInner(', '\n}\n', 'the card'), 'CleanerCardInner', {
    ...retention, ...providerPrice, ...traits, ...hooks, useAvatar: () => null, cityNameOf: (x) => x.city, cityOf: (_t, x) => x, stripEmoji, trNow: (k) => he[k], trLang: () => 'he', servicesAsked: () => [], NO_TYPES: [],
    useLanguage: hebrew, useAppColors: () => blank, createS: () => blank, TEXT: blank, HC: blank, FREE_TEAL: '', FREE_TEAL_BG: '', FREE_TEAL_TEXT: '',
    ...Object.fromEntries(['View', 'T', 'TouchableOpacity', 'LinearGradient', 'Image', 'ServiceInfoBtn', 'HeaderButton', 'Stars'].map((x) => [x, x])),
  }), listed.props);
  return part(mount((hooks) => loadLib('lib/ServiceInfoBtn.tsx', {
    react: { __esModule: true, default: {}, ...hooks }, 'react-native': parts({ StyleSheet: { create: (x) => x } }), 'react-native-safe-area-context': { useSafeAreaInsets: () => ({ top: 0, bottom: 0 }) },
    './trNow': { trNow: (k) => he[k] }, './LanguageContext': { T: 'T', useAppColors: () => ({}), useLanguage: hebrew }, './serviceDescriptions': serviceDescriptions, './serviceLines': serviceLines, './buttonStyles': { BTN: {} },
  }).default, card.all().find((e) => e.type === 'ServiceInfoBtn').props));
}
/** The visitor's window of languages, from its button as home draws it. */
const languages = (tell) => part(mount((hooks) => screenPart(cut(home, 'function LangFab(', '\n}\n', 'the button'), 'LangFab', {
  ...hooks, View: 'View', T: 'T', TouchableOpacity: 'TouchableOpacity', Modal: 'Modal', MaterialIcons: 'MaterialIcons', StyleSheet: {}, useAppColors: () => ({}), useSafeAreaInsets: () => ({ bottom: 0 }), rtlRows: (x) => x, createLangSheetS: () => ({}),
  LANGS: [{ code: 'he', nativeName: 'עברית', flag: '' }], useLanguage: hebrew, trNow: (k) => he[k],
}), screenPart(`const it = ${cut(home, '<LangFab', '/>', 'the button on home')};`, 'it', { LangFab: 'LangFab', setPartWindowUp: tell }).props));

for (const [what, make] of [['the details of a service', serviceDetails], ['the languages', languages]]) {
  test(`${what}, up when a form's turn comes: nothing is refused, and home answers`, () => {
    const it = rig(), own = make(it.tell);
    it.act(orderAgain).set({ part: own.up });
    it.act(own.open).wait(3000);
    assert.deepEqual([it.up, it.stuck], [['part'], []]);
    it.act(own.close).wait(3000);
    assert.deepEqual([it.up, it.stuck, it.events], [[], [], ['up part', 'gone part']]);
    it.act((o) => o.setBooking(RUTH)).wait(1000);
    assert.deepEqual([it.up, it.stuck], [['booking'], []], 'the next "book" opens');
    it.act((o) => o.setBooking(null)).wait(1000);
    // News comes once it is closed.
    it.act(own.open).act((o) => o.setCancelledPopup(CALLED_OFF)).wait(5000);
    assert.deepEqual(it.up, ['part']);
    it.act(own.close).wait(1500);
    assert.deepEqual([it.up, it.events.filter((e) => e.startsWith('refused'))], [['cancelled'], []]);
    it.act((o) => o.setCancelledPopup(null)).wait(1000);
    // Its button left the screen with it open: home is not left waiting for it.
    it.act(own.open).wait(100).act(own.leave).set({ part: () => false }).wait(1000).act(orderAgain).wait(1500);
    assert.deepEqual([it.up, it.stuck], [['booking'], []]);
  });
}
test('a service with no details to show: a press on it opens nothing, and holds nothing', () => {
  const it = rig(), own = serviceDetails(it.tell, ['אחר']);
  it.set({ part: own.up }).act(own.open).act(orderAgain).wait(1500);
  assert.deepEqual(it.events, ['up booking']);
});

test('back on home long after, nothing he asked for then opens by itself', () => {
  const it = rig({ cancelled: CALLED_OFF });
  it.wait(1000).act(orderAgain).wait(1000).set({ focused: false }).wait(10 * 60_000).set({ focused: true }).wait(1000);
  it.act((o) => o.setCancelledPopup(null)).wait(5000);
  assert.deepEqual([it.up, it.stuck, it.form.of], [[], [], undefined]);
  const soon = rig({ cancelled: CALLED_OFF });
  soon.wait(1000).act(orderAgain).wait(60_000).act((o) => o.setCancelledPopup(null)).wait(1500);
  assert.deepEqual(soon.up, ['booking'], 'a minute of reading it first is not long');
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

// A provider's personal link (lib/linkAsk, 1.1.2027).
const pressed = (id) => (o) => o.setLink({ id, at: 1 });
test('a personal link: what holds nothing typed makes room, a form is kept, and her profile opens in its turn', () => {
  const HERS = { id: 'p7', opening: true };
  const alone = rig().act(pressed('p7')).wait(2000);
  assert.deepEqual([alone.up, alone.stuck, alone.profile], [['profile'], [], HERS]);
  // Another one's profile, and the menu: they slide away first.
  const over = rig().act((o) => o.setProfile({ id: 'p1' })).wait(1000).act((o) => o.setDrawer(true)).act((o) => o.setDrawer(false)).wait(1000).act(pressed('p7')).wait(3000);
  assert.deepEqual([over.up, over.stuck, over.profile], [['profile'], [], HERS]);
  assert.deepEqual(over.events.filter((e) => e.includes('profile')), ['up profile', 'gone profile', 'up profile']);
  const menu = rig().act((o) => o.setDrawer(true)).wait(1000).act(pressed('p7')).wait(3000);
  assert.deepEqual([menu.up, menu.stuck], [['profile'], []]);
  // A half-filled report: kept, for as long as it takes, and she comes after it.
  const form = rig().set({ report: true }).wait(1000).act(pressed('p7')).wait(120_000);
  assert.deepEqual([form.up, form.stuck], [['report'], []]);
  form.set({ report: false }).wait(3000);
  assert.deepEqual([form.up, form.stuck, form.profile], [['profile'], [], HERS]);
  // A cancellation is read first.
  const news = rig({ cancelled: CALLED_OFF }).wait(1000).act(pressed('p7')).wait(5000);
  assert.deepEqual([news.up, news.stuck], [['cancelled'], []]);
  news.act((o) => o.setCancelledPopup(null)).wait(2000);
  assert.deepEqual([news.up, news.stuck], [['profile'], []]);
});

test('a personal link of whom he looks at already opens nothing more; the last one pressed is the one', () => {
  const twice = rig().act(pressed('p7')).wait(2000).act((o) => o.setProfile({ id: 'p7', name: 'דנה' })).act(pressed('p7')).wait(3000);
  assert.deepEqual([twice.profile, twice.events], [{ id: 'p7', name: 'דנה' }, ['up profile']]);
  // Closed, it does not come back.
  twice.act((o) => o.setProfile(null)).wait(60_000);
  assert.deepEqual([twice.up, twice.stuck], [[], []]);
  // Her order form is up: that is where he is.
  const ordering = rig({ booking: { id: 'p7' } }).act(pressed('p7')).wait(3000).act((o) => o.setBooking(null)).wait(3000);
  assert.deepEqual([ordering.up, ordering.stuck], [[], []]);
  const two = rig().act(pressed('p7')).act(pressed('p8')).wait(3000);
  assert.equal(two.profile.id, 'p8');
});

test('an order kept from before the sign-in goes before a personal link, and is enough when it is hers', () => {
  const hers = rig({ intent: true }).act(pressed('p1')).wait(1000);
  assert.deepEqual(hers.up, [], 'not before that order was read');
  hers.act((o) => o.setResume({ kind: 'book', cleanerId: 'p1' })).wait(100).act((o) => { o.setResume(null); o.openInTurn(() => o.setBooking({ id: 'p1' })); }).wait(3000);
  assert.deepEqual([hers.up, hers.stuck], [['booking'], []]);
  hers.act((o) => o.setBooking(null)).wait(5000);
  assert.deepEqual(hers.up, [], 'and no profile after it');
  const other = rig({ intent: true }).act(pressed('p7')).act((o) => o.setResume({ kind: 'book', cleanerId: 'p1' })).wait(100).act((o) => { o.setResume(null); o.openInTurn(() => o.setBooking({ id: 'p1' })); }).wait(3000);
  assert.deepEqual([other.up, other.stuck], [['booking'], []]);
  other.act((o) => o.setBooking(null)).wait(3000);
  assert.deepEqual([other.up, other.stuck, other.profile.id], [['profile'], [], 'p7']);
});

test('no sheet of home opens on a timer of its own', () => {
  const late = /setTimeout\(\s*(?:\(\) => \{?\s*)?(?:set(?:Booking|PostJobOpen|UrgentOpen|ReportOpen|A11yOpen|ChatWith|Profile|FreeSheetOpen|QuickRebookOpen)\((?!null|false)|openNewPostJob|openPostJobAt|openChat\()/g;
  assert.deepEqual([...home.matchAll(late)].map((m) => home.slice(m.index, m.index + 80)), []);
  for (const asks of ['openInTurn(() => setReportOpen(true)); }}', 'openInTurn(() => setA11yOpen(true)); }}', 'openInTurn(() => actOnIntentRef.current(it));', 'openInTurn(openNewPostJob);'])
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
