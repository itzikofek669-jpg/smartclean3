// ✏️ on the urgent request that is out (Ofek, 24.12.2026: "צריך שסגירה תחזיר למסך
// הראשי"). It used to call the request off at once, and whoever closed the form was
// left with none and a message. Now the request stays out until the corrected one is
// sent in its place. The home screen's own lines — the form, its window, the listener,
// the send, the clash check — cut out of app/home.tsx and run on a small database that
// keeps what matters here: one of his that is not there is "denied", a transaction runs
// again when what it read has changed, and an answer may be lost.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import ts from 'typescript';
import * as statusChange from '../.tsbuild/statusChange.mjs';
import * as urgentRequest from '../.tsbuild/urgentRequest.mjs';
import { offersKinds } from '../.tsbuild/cleanerTraits.mjs';
import * as urgentWait from '../.tsbuild/urgentWait.mjs';
import * as rooms from '../.tsbuild/rooms.mjs';
import * as orderMemory from '../.tsbuild/orderMemory.mjs';
import { addressParts, postAddressGap } from '../.tsbuild/addressLine.mjs';
import { jobTotal } from '../.tsbuild/bookingAmount.mjs';
import { firstNameOf } from '../.tsbuild/firstName.mjs';
import { withSlowNotice } from '../.tsbuild/slowAnswer.mjs';
import { within } from '../.tsbuild/within.mjs';
import { cityFromAddress } from '../.tsbuild/cityFromAddress.mjs';
import { CITY_COORDS, countWords, limitWords, stripEmoji } from '../.tsbuild/jobUtils.mjs';
import { daysAround } from '../.tsbuild/workDiary.mjs';
import translations from '../.tsbuild/translations.mjs';
import { cut, miniReact } from './miniReact.mjs';
import { clashLib, compileTsx, elements, fits, h, keyboard, loadLib, windowParts } from './drawn.mjs';

const read = (p) => fs.readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const home = read('app/home.tsx');
const he = translations.he;
const WAIT = 40;   // the 15 seconds a save is waited for
const soon = (ms = 0) => new Promise((r) => setTimeout(r, ms));

const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const TOMORROW = ymd(new Date(new Date().getFullYear(), new Date().getMonth(), new Date().getDate() + 1));
const ADDRESS = 'הרצל 5, חיפה';
/** What he ordered with last: none of it is the request's. `address`: null while his list is not here. */
const LAST = { rooms: null, address: 'אלנבי 3, תל אביב', services: ['ניקיון רגיל', 'חלונות'], price: 120 };
const out = (more = {}) => ({
  clientUid: 'c', clientName: 'אבי', status: 'open', date: 'tomorrow', dateStr: TOMORROW, startTime: '10:00', hours: 3, rooms: '3', serviceType: 'ניקיון רגיל', paymentMethod: 'bit',
  maxPrice: 80, pricePerHour: 80, total: 240, addrCity: 'חיפה', photos: ['data:image/jpeg;base64,AAAA'], publicNotes: 'יש חתול', createdAt: '2026-12-24T06:00:00.000Z',
  expiresAt: new Date(`${TOMORROW}T10:00`).toISOString(), notifiedCleaners: ['p1', 'p2'], pushedCleaners: ['p1'], ...more,
});

const denied = () => Object.assign(new Error('denied'), { code: 'permission-denied' });
const noLine = () => Object.assign(new Error('x'), { code: 'unavailable' });

/** `line`: 'ok'; 'lost' saved, and run again; 'last' saved, and it gives up; 'late' lands when it is let to (`land`), and of 'slow' only the answer does; 'down' nothing goes; 'refused' nor is anything read. */
function server(docs) {
  // `before`: what happens between a transaction's reads and its write; `meanwhile`: while the address is looked up, for as long as it takes; `ringing`: while the providers are.
  const S = { docs, line: 'ok', wrote: [], deaf: false, before: null, meanwhile: null, ringing: null };
  const rev = {};
  const watching = new Set();
  const snap = (p) => ({ id: p.split('/').pop(), ref: { path: p }, exists: () => p in docs, data: () => (docs[p] ? structuredClone(docs[p]) : undefined) });
  const look = (p) => { if (!(p in docs) && p.startsWith('urgentRequests/') && !p.includes('/private/')) throw denied(); return snap(p); };
  const tell = (w) => { if (!w.off && !S.deaf) { try { w.ok(look(w.path)); } catch (err) { w.off = true; w.bad(err); } } };
  const save = (writes) => {
    for (const [p, d] of writes) { if (d === null) delete docs[p]; else docs[p] = structuredClone(d); rev[p] = (rev[p] ?? 0) + 1; S.wrote.push([p, d]); }
    for (const w of [...watching]) if (writes.some(([p]) => p === w.path)) queueMicrotask(() => tell(w));
  };
  /** From another phone, or a provider's. */
  S.put = (p, d) => save([[p, d === null ? null : { ...docs[p], ...d }]]);
  /** The line of the listeners is back. */
  S.hear = () => { S.deaf = false; for (const w of [...watching]) tell(w); };
  let ids = 0;
  const get = async (r) => { await null; if (S.line === 'down') throw noLine(); if (S.line === 'refused') throw denied(); return look(r.path); };
  const getDocs = async ({ c, w }) => { await null; if (c === 'users') { const go = S.ringing; S.ringing = null; go?.(); for (let n = 0; n < 12; n++) await null; } if (S.line === 'down') throw noLine(); return { docs: Object.keys(docs).filter((p) => p.startsWith(`${c}/`) && p.split('/').length === 2 && w.every(([f, op, v]) => fits(docs[p][f], op, v))).map(snap) }; };
  S.api = {
    collection: (_d, c) => c, where: (...w) => w, query: (c, ...w) => ({ c, w }),
    doc: (a, ...p) => (typeof a === 'string' ? { path: `${a}/n${ids += 1}`, id: `n${ids}` } : { path: p.join('/'), id: p.at(-1) }),
    getDoc: get, getDocFromServer: get,
    getDocs, getDocsFromServer: getDocs,
    updateDoc: async (r, d) => { await null; look(r.path); save([[r.path, { ...docs[r.path], ...d }]]); },
    onSnapshot: (r, ok, bad) => { const w = { path: r.path, ok, bad }; watching.add(w); queueMicrotask(() => tell(w)); return () => { w.off = true; watching.delete(w); }; },
    writeBatch: () => { const w = []; return { set: (r, d) => w.push([r.path, d]), commit: async () => { await null; save(w); } }; },
    runTransaction: async (_d, fn) => {
      const line = S.line;
      if (line === 'late') await new Promise((r) => { S.land = r; });
      for (let again = line === 'lost'; ;) {
        await null;
        if (line === 'down') throw noLine();
        const seen = {}, writes = [];
        const answer = await fn({
          get: async (r) => { await null; const s = look(r.path); seen[r.path] = rev[r.path] ?? 0; return s; },
          set: (r, d) => writes.push([r.path, d]), update: (r, d) => writes.push([r.path, { ...docs[r.path], ...d }]), delete: (r) => writes.push([r.path, null]),
        });
        const go = S.before; S.before = null; go?.();
        if (Object.entries(seen).some(([p, n]) => (rev[p] ?? 0) !== n)) continue;
        if (writes.length) save(writes);
        if (again && writes.length) { again = false; continue; }
        if (line === 'last' && writes.length) throw noLine();
        if (line === 'slow') await new Promise((r) => { S.land = r; });
        return answer;
      }
    },
  };
  return S;
}

/** lib/ownSave with its waits short: 15 seconds, and the looks after a lost answer (`looks`, in ms). */
function ownSaveLib(looks) {
  const mod = { exports: {} };
  new Function('require', 'module', 'exports', compileTsx(read('lib/ownSave.ts').replace('[5_000, 30_000, 120_000]', looks), ts.ModuleKind.CommonJS))(
    (m) => ({ './statusChange': { ...statusChange, SAVE_WAIT_MS: WAIT }, './within': { within } })[m], mod, mod.exports);
  return mod.exports;
}

/** The client's home, as far as the urgent request goes, with `docs` on the server; or `on` the server of another phone of his. */
async function screen(docs, { looks = '[]', on, last = { ...LAST }, answer = null, reach = 'ring', night = false } = {}) {
  const S = on ?? server({ 'users/c': { name: 'אבי' }, 'users/p1': { role: 'cleaner' }, 'users/p2': { role: 'cleaner' }, 'users/p3': { role: 'cleaner' }, ...docs });
  const R = miniReact();
  // `asks`: "leave without saving?", as many times as it was asked; he leaves, unless `stays` (lib/leaveAsk).
  const log = { said: [], toasts: [], rung: [], errors: [], kept: [], asks: 0, stays: false };
  const back = { current: null }, preset = { current: null }, keys = keyboard(R.hooks);
  const nothing = () => {};
  const src = `
    ${cut(home, 'async function removeUrgentRequest(', '\n  return replaceUrgentRequest(edit, form, request, details, onOut);\n}\n', 'the guard and the saves')}
    function Home() {
      const homeRooms = useHomeRooms(), lastKinds = useOrderServices();
      ${cut(home, 'const urgentUnsubRef = useRef<null | (() => void)>(null);', '\n  }, []);', 'the listener of the request')}
      const [urgentOpen, setUrgentOpen] = useState(false);
      ${cut(home, 'const [urgentEditing, setUrgentEditing] = useState(false);', '\n  const handleCancelUrgent = async () => {', 'the form').replace(/const handleCancelUrgent = async \(\) => \{$/, '')}
      ${cut(home, 'const handleCancelUrgent = async () => {', '\n  };\n', 'the cancel')}
      ${cut(home, 'const urgentWaitShown = ', ';', 'the waiting line')}
      ${cut(home, 'const urgentWaitName = ', ';', 'its name')}
      return { again: urgentAgainRef, urgentOpen, setUrgentOpen, urgentWaitShown, urgentWaitSlot, urgentRequestId, urgentEnded, urgentEdit,
        window: urgentOpen ? (${cut(home, '<AppWindow visible={urgentOpen} onRequestClose={askCloseUrgent} color={C.bluePale}>', '\n      </AppWindow>', 'the window')}) : null };
    }
    return Home;`;
  const tags = ['QuietNote', 'AppWindow', 'View', 'HeaderButton', 'T', 'WindowKeys', 'ScrollView', 'TouchableOpacity', 'RoomsRow', 'TimeWheelPicker', 'HoursWheelPicker', 'AddressAutocomplete', 'JobPhotosField', 'JobPhotosNote', 'TextInput', 'ActivityIndicator'];
  const env = {
    h, ...Object.fromEntries(tags.map((x) => [x, x])), ...R.hooks, useFieldOnTop: keys.useFieldOnTop, ...loadLib('lib/leaveAsk.ts', { react: R.hooks, './trNow': { trNow: (k) => he[k] }, 'react-native': { Alert: { alert: (title, _m, buttons) => {
      assert.equal(title, he.leaveAsk); log.asks += 1; buttons.find((b) => b.text === (log.stays ? he.stayBtn : he.leaveBtn)).onPress?.();
    } } } }), useFocusEffect: (cb) => R.hooks.useEffect(cb, [cb]), React: { useMemo: (f) => f() },
    ...S.api, ...await clashLib(S.api, (w) => log.errors.push(w)), ...urgentRequest, ...rooms, quietNoteKey: () => (night ? 'quietNoteJob' : null), quietWaitKey: () => (night ? 'quietNoteJob' : null), quietNoteText: (k) => he[k], hhOf: String, ...ownSaveLib(looks), withSlowNotice, within, SAVE_WAIT_MS: WAIT, notSavedText: statusChange.notSavedText,
    db: {}, auth: { currentUser: { uid: 'c' } }, urgentDetailsRef: (id) => S.api.doc({}, 'urgentRequests', id, 'private', 'details'),
    daysAround, jobTotal, firstNameOf, ymdOf: ymd, cityFromAddress, CITY_COORDS, countWords, limitWords, stripEmoji,
    logError: (w) => log.errors.push(w), t: { ...he, types: {} }, trNow: (k) => he[k], trLang: () => 'he', Alert: { alert: (_t, m) => log.said.push(m) },
    setTimeout: (fn, ms) => { const id = setTimeout(fn, Math.min(ms, 2 ** 31 - 1)); id.unref?.(); return id; }, clearTimeout,
    visitor: false, myRole: 'client', nowMs: Date.now(), coordsAreHome: true, userCoords: null, insets: { top: 0, bottom: 0 }, Platform: { OS: 'android' }, modalTop: () => ({}),
    C: {}, TEXT: {}, s: {}, BTN: {}, PixelRatio: windowParts.PixelRatio, priceChipBox: windowParts.priceChipBox, textScale: 1, TYPE_ICONS: { 'ניקיון רגיל': 1, 'חלונות': 1 }, pendingBtn: () => ({}), JOB_NOTES_MAX_WORDS: 15, jobPhotosOf: (x) => (Array.isArray(x) ? x : []), addressText: (x) => x,
    rememberRooms: nothing, openClientChat: nothing, urgentScrollRef: { current: null }, urgentPresetRef: preset, cameForElse: { current: false }, flatListRef: { current: null },
    // What is remembered of his last order (lib/orderMemory), and what this one leaves.
    ...orderMemory, ...loadLib('lib/useShown.ts', { react: R.hooks }), postAddressGap, addressParts, NO_ROWS: [], UsualPriceLine: 'UsualPriceLine', ALL_CLEANERS: [], postJobOpen: false, useOrderServices: () => last.services, useOrderPrice: () => last.price, useHomeRooms: () => last.rooms, rememberOrder: (x) => log.kept.push(x),
    useOrderAddresses: () => ({ rows: last.address === null ? null : last.address ? [{ id: '1', address: last.address, isPrimary: true }] : [], reread: nothing }), upsertAddress: async () => {}, SecureStore: { getItemAsync: async () => 'cash', setItemAsync: async () => {} },
    BackHandler: { addEventListener: (_e, fn) => { back.current = fn; return { remove: nothing }; }, exitApp: nothing },
    ...Object.fromEntries(['guestAsk', 'showSearchSugg', 'drawer', 'profile', 'booking', 'chatWith', 'filterVisible', 'photoViewerOpen', 'reportOpen'].map((k) => [k, false])), search: '',
    lookUpTown: async () => null, lookUpStreet: async () => { const go = S.meanwhile; S.meanwhile = null; await go?.(); for (let n = 0; n < 12; n++) await null; return null; }, publicCoord: (x) => x, ownPhone: async () => '050', keepUnsent: async () => {}, dropUnsent: async () => {},
    getCoordsForCleaner: () => ({ lat: 32.8, lng: 35 }), hasKnownPlace: () => true, getDistanceKm: () => 1, urgentReach: () => reach, offersKinds, blockWith: () => 'none', shapeJob: (x) => x,
    ...urgentWait, takeUrgentWaitAsk: () => null, whenNow: new Date(), tw: he, takeUrgentNews: () => '', onUrgentNews: () => nothing, URGENT_WAIT_ASK_MS: 1000,
    notify: async (e) => { log.rung.push([e.requestId, ...e.recipients]); return answer ?? { sent: e.recipients.length, asked: e.recipients.length, skipped: 0, reached: e.recipients }; },
    showToast: (m) => log.toasts.push(m), setWhenPick: nothing, setWhenLen: nothing,
  };
  const Home = new Function(...Object.keys(env), compileTsx(src, ts.ModuleKind.ESNext))(...Object.values(env));
  let now;
  const all = () => [...elements(now.window)];
  const words = (n) => (Array.isArray(n) ? n.map(words).join('') : n && typeof n === 'object' ? words(n.props.children) : n === null || n === undefined || typeof n === 'boolean' ? '' : String(n));
  const rig = {
    S, log, env, back, last, preset, keys,
    /** Every answer on its way has come, and the screen is drawn. */
    async settle() { for (let n = 0; n < 200; n++) { await null; if (R.dirty) now = R.flush(Home); } return rig; },
    /** Until he has been told `n` things: a wait that is over is known by what it says, and not by the clock of a busy machine. */
    async told(n) { for (let turn = 0; turn < 1000 && log.said.length < n; turn++) { await soon(4); await rig.settle(); } return rig; },
    /** The same, with the short waits over. */
    async later(ms = WAIT * 3) { const end = Date.now() + ms; while (Date.now() < end) { await soon(4); await rig.settle(); } return rig; },
    leave: R.leave,
    /** 'home', or what the window shows. */
    get shows() {
      if (!now.urgentOpen) return 'home';
      const texts = all().filter((e) => e.type === 'T').map(words);
      return [[he.urgentPendingMsg, 'card'], [he.urgentFoundMsg, 'found'], [he.addressLabel, 'form']].filter(([w]) => texts.includes(w)).map(([, n]) => n).join('+');
    },
    /** The request the waiting line on the home screen stands for. */
    get line() { return now.urgentWaitShown ? now.urgentRequestId : ''; },
    get ended() { return now.urgentEnded; },
    /** The edit still in hand. */
    get edit() { return now.urgentEdit.current; },
    async open() { now.setUrgentOpen(true); return rig.settle(); },
    async press(label) {
      const b = all().find((e) => e.props.onPress && (words(e.props.children) === label || e.props.label === label));
      assert.ok(b && !b.props.disabled, `"${label}" can be pressed`);
      b.props.onPress();
      return rig.settle();
    },
    async pick(tag, prop, value) { all().find((e) => e.type === tag).props[prop](value); return rig.settle(); },
    hour: (x) => rig.pick('TimeWheelPicker', 'onChange', x),
    all,
    /** The kinds chosen, as the folded row names them; the price; and what else is marked. */
    get marked() {
      const kinds = words(all().find((e) => e.type === 'TouchableOpacity' && e.props.accessibilityState && 'expanded' in e.props.accessibilityState).props.children);
      const price = all().filter((e) => e.type === 'TouchableOpacity' && /^₪\d+$/.test(words(e.props.children)) && e.props.style.backgroundColor === '#7C3AED').map((e) => words(e.props.children));
      const [, hours, rooms, address] = rig.form;
      return { kinds, price: price.join(), hours, rooms, address };
    },
    /** "Another hour" was pressed under the note that nobody took it. */
    get again() { return now.again; },
    /** Drawn again as the minute turns. */
    tick: () => { now = R.flush(Home); return rig.settle(); },
    /** "Today" or "tomorrow". */
    chip: (label) => { const b = all().find((e) => e.type === 'TouchableOpacity' && words(e.props.children) === label); assert.ok(!b.props.disabled, label); b.props.onPress(); return rig.settle(); },
    get form() {
      const of = (tag) => all().find((e) => e.type === tag)?.props;
      return [of('TimeWheelPicker').value, of('HoursWheelPicker').value, of('RoomsRow').value, of('AddressAutocomplete').value, of('JobPhotosField').photos.length, of('TextInput').value];
    },
    get dismiss() { return now.window.props.onRequestClose; },
    /** The open requests on the server, by hour. */
    get boards() { return Object.entries(S.docs).filter(([p, d]) => /^urgentRequests\/[^/]+$/.test(p) && d.status === 'open').map(([p, d]) => `${p.split('/')[1]} ${d.startTime}`); },
  };
  now = R.flush(Home);
  return rig.settle();
}
/** "You already have a cleaning at these hours", tomorrow from `a` to `b`. */
const booked = (a, b, key = 'clashBooking') => he[key].replace('{when}', `\u2066${Number(TOMORROW.slice(8))}/${Number(TOMORROW.slice(5, 7))}\u2069 \u2066${a}\u2060–\u2060${b}\u2069`);
const EDIT = he.urgentEditBtn, CLOSE = he.closeBtn, SEND = he.urgentSendBtn, CANCEL = he.urgentCancelBtn;
const waiting = (more) => ({ 'urgentRequests/r': out(more), 'urgentRequests/r/private/details': { address: ADDRESS, phone: '050' } });
/** The app opened with a request out, and ✏️ pressed. */
async function editing(more, opts) {
  const rig = await screen(opts?.on ? {} : waiting(more), opts);
  assert.deepEqual([rig.shows, rig.line], ['home', 'r'], 'a request that waits comes back when the app is opened');
  await rig.open();
  assert.equal(rig.shows, 'card');
  await rig.press(EDIT);
  assert.equal(rig.shows, 'form');
  return rig;
}

test('✏️ reads the request into the form, and writes nothing', async () => {
  const rig = await editing();
  assert.deepEqual(rig.form, [10, 3, '3', ADDRESS, 1, 'יש חתול']);
  assert.deepEqual([rig.S.wrote, rig.boards, rig.log.said, rig.log.errors], [[], ['r 10:00'], [], []]);
  // Somebody was rung for it, and is not rung again: the note of the quiet hours has no place here (lib/QuietNote).
  const note = (it) => it.all().filter((e) => e.type === 'QuietNote').map((e) => e.props);
  assert.deepEqual(note(rig), []);
  await rig.press(CLOSE); await rig.open(); await rig.press(`+ ${he.urgentAnother}`);
  assert.deepEqual(note(rig).map((x) => Object.keys(x).filter((k) => x[k] !== undefined)), [['day']], 'a new request is another matter, and of no one provider');
  rig.leave();
  for (const [more, was] of [[{ pushedCleaners: [] }, 1], [{ pushedCleaners: [], alertedBefore: ['p1'] }, 0]]) {
    const other = await editing(more);
    assert.equal(note(other).length, was, JSON.stringify(more));
    other.leave();
  }
});

// 31.12.2026, seen on an iPhone: one drag down, and all he had filled in was gone.
test('the form closed by hand: asked before a change of his is lost, and only then', async () => {
  for (const [what, start] of [['a new one', async () => { const rig = await screen({}); await rig.open(); return rig; }], ['one being edited', () => editing()]]) {
    for (const [way, close] of [['swipe', (r) => { r.dismiss(); return r.settle(); }], ['button', (r) => r.press(CLOSE)]]) {
      const rig = await start(), at = `${what}, ${way}`, was = rig.form;
      // What the form opened on, by itself, is no change; nor one that was put back.
      await rig.hour(was[0] + 1); await rig.hour(was[0]);
      rig.log.stays = true;
      await close(rig);
      assert.deepEqual([rig.shows, rig.log.asks], ['home', 0], `${at}: nothing changed`);
      rig.leave();
      const his = await start();
      await his.pick('TextInput', 'onChangeText', 'הכלב נחמד');
      his.log.stays = true;
      await close(his);
      assert.deepEqual([his.shows, his.log.asks, his.form.at(-1)], ['form', 1, 'הכלב נחמד'], `${at}: he stays`);
      his.log.stays = false;
      await close(his);
      assert.deepEqual([his.shows, his.log.asks], ['home', 2], `${at}: he leaves`);
      his.leave();
    }
  }
  // Sent: the form closes itself, and the card of the one that waits has nothing to lose.
  const sent = await screen({});
  await sent.open(); await sent.pick('TextInput', 'onChangeText', 'הכלב נחמד'); await sent.press(SEND);
  await sent.open();
  assert.equal(sent.shows, 'card');
  await sent.press(CLOSE);
  assert.deepEqual([sent.shows, sent.log.asks], ['home', 0]);
  sent.leave();
});

test('closing the form in any way: the main screen, no message, and the request as it was, on its waiting line', async () => {
  for (const [way, close] of [['סגור', (r) => r.press(CLOSE)], ['a swipe, or back inside the window', (r) => { r.dismiss(); return r.settle(); }], ['the back button', (r) => { assert.equal(r.back.current(), true); return r.settle(); }]]) {
    const rig = await editing();
    await rig.hour(18);
    await rig.pick('TextInput', 'onChangeText', 'אחר');
    await close(rig);
    assert.deepEqual([rig.shows, rig.line, rig.boards, rig.S.wrote, rig.log.said, rig.log.toasts], ['home', 'r', ['r 10:00'], [], [], []], way);
    // Opened again: the waiting card, and ✏️ brings the request as it went out, not what was typed and left.
    await rig.open();
    assert.equal(rig.shows, 'card', way);
    await rig.press(EDIT);
    assert.deepEqual(rig.form, [10, 3, '3', ADDRESS, 1, 'יש חתול'], way);
    await rig.press(CLOSE);
    // Called off from the card: gone, and the next form carries neither its photos nor its notes.
    await rig.open(); await rig.press(CANCEL); await rig.open();
    assert.deepEqual([rig.boards, rig.shows, rig.line, rig.form.slice(4)], [[], 'form', '', [0, '']], way);
    rig.leave();
  }
});

test('the nearest are all at work and the others are asked soon: nothing is said, and nobody is counted as rung', async () => {
  const ALERTS = [he.urgentAlertOffHours, he.urgentAlertNoDevice, he.urgentAlertFailed, he.quietNoteJob];
  // [the server's answer, whether he hears of it, whom the request names as rung]
  for (const [what, answer, heard, rung] of [
    ['asking', { sent: 2, asked: 2, skipped: 0, reached: [], note: 'asking' }, false, undefined],
    ['nobody works then', { sent: 0, asked: 0, skipped: 0, reached: [], note: 'off_hours', offHours: true }, true, undefined],
    ['rung', { sent: 2, asked: 2, skipped: 0, reached: ['p2', 'p3'] }, false, ['p2', 'p3']],
  ]) {
    const rig = await editing({ pushedCleaners: [] }, { answer });
    await rig.hour(12);
    await rig.press(SEND);
    await rig.later(700);   // it is said once the form has gone
    const said = [...rig.log.said, ...rig.log.toasts];
    assert.deepEqual([rig.log.rung.length, ALERTS.some((a) => said.includes(a)), rig.log.errors], [1, heard, []], `${what}: ${said.join(' | ')}`);
    const id = rig.boards[0].split(' ')[0];
    const named = rig.S.docs[`urgentRequests/${id}`].pushedCleaners;
    assert.deepEqual(named?.length ? [...named].sort().slice(-2) : undefined, rung, what);
    // On the card that waits: how many phones rang, once some did.
    await rig.open();
    const card = rig.all().filter((e) => e.type === 'T').map((e) => String([e.props.children].flat().join('')));
    assert.equal(card.includes(he.urgentAlertSent.replace('{n}', '2')), what === 'rung', `${what}: ${card.join(' | ')}`);
    rig.leave();
  }
});

// Ofek, 2.1.2027: a provider who set that she works until 22:00 or 23:00 is rung at night too. Until then nobody was
// asked for, and he was told that no alerts go out whatever became of it.
test('at night: whoever set such hours is rung, and he is told what became of it; with none of them, the note', async () => {
  const none = { sent: 0, asked: 0, skipped: 0, reached: [] };
  for (const [what, reach, answer, asked, told, card] of [
    ['she set hours until 22:00', 'ring', null, 1, null, he.urgentAlertSent.replace('{n}', '3')],
    ['nobody set such hours', 'board', null, 0, he.quietNoteJob, he.quietNoteJob],
    ['her hours ended while it was sent', 'ring', { ...none, note: 'off_hours', offHours: true }, 1, he.quietNoteJob, he.quietNoteJob],
    ['a server that rings nobody at night', 'ring', { ...none, note: 'quiet-hours', quiet: true }, 1, he.quietNoteJob, he.quietNoteJob],
    ['her alerts are off', 'ring', { ...none, asked: 3, skipped: 3 }, 1, he.urgentAlertNoDevice, he.urgentAlertNoDevice],
    ['the server was not reached', 'ring', { ...none, asked: 3 }, 1, he.urgentAlertFailed, he.urgentAlertFailed],
    ['the others are asked within a quarter of an hour', 'ring', { ...none, sent: 2, asked: 2, note: 'asking' }, 1, null, null],
  ]) {
    const rig = await editing({ pushedCleaners: [] }, { night: true, reach, answer });
    await rig.hour(12);
    await rig.press(SEND);
    await rig.later(700);
    const ALL = [he.urgentAlertOffHours, he.urgentAlertNoDevice, he.urgentAlertFailed, he.quietNoteJob];
    assert.deepEqual([rig.log.rung.length, rig.log.said.filter((x) => ALL.includes(x)), rig.log.errors], [asked, told ? [told] : [], []], what);
    await rig.open();
    const seen = rig.all().filter((e) => e.type === 'T').map((e) => String([e.props.children].flat().join('')));
    assert.deepEqual(seen.filter((x) => [...ALL, he.urgentAlertSent.replace('{n}', '3')].includes(x)), card ? [card] : [], what);
    rig.leave();
  }
});

// "Whoever was alerted sees the change" is said only while somebody alerted still suits it (31.12.2026).
test('changed so that nobody alerted before offers it, and nobody new is rung: he is told why, and not that they see the change', async () => {
  for (const [types, text] of [[['חלונות'], he.urgentAlertOffHours], [['ניקיון רגיל'], he.urgentAlertEdited], [undefined, he.urgentAlertEdited]]) {
    const rig = await editing({}, { reach: 'board' });
    rig.S.docs['users/p1'].types = types;
    await rig.hour(12);
    await rig.press(SEND);
    await rig.later(700);
    await rig.open();
    const card = rig.all().filter((e) => e.type === 'T').map((e) => String([e.props.children].flat().join('')));
    assert.deepEqual([rig.log.rung, rig.log.errors, card.includes(text)], [[], [], true], `${types}: ${card.join(' | ')}`);
    assert.equal([...rig.log.said, ...rig.log.toasts].includes(he.urgentAlertOffHours), text === he.urgentAlertOffHours, String(types));
    rig.leave();
  }
});

test('sent with nothing changed: as closing it', async () => {
  const rig = await editing();
  // Changed and put back is not changed.
  await rig.hour(12); await rig.hour(10);
  await rig.press(SEND);
  assert.deepEqual([rig.shows, rig.line, rig.boards, rig.S.wrote, rig.log.rung, rig.log.said, rig.log.toasts], ['home', 'r', ['r 10:00'], [], [], [], []]);
  rig.leave();
});

test('another hour, sent: one request out, in one write; whoever was alerted is not rung again', async () => {
  for (const line of ['ok', 'lost']) {
    const rig = await editing();
    rig.S.line = line;
    // Overlapping its own hours: the request being edited is not in the way.
    await rig.hour(11);
    await rig.press(SEND);
    const [id] = rig.boards[0].split(' ');
    assert.deepEqual([rig.boards, rig.shows, rig.line, rig.log.said, rig.log.toasts], [[`${id} 11:00`], 'home', id, [], [he.requestSentToast]], line);
    const now = rig.S.docs[`urgentRequests/${id}`];
    assert.deepEqual([now.editOf, now.editChain, now.alertedBefore, now.pushedCleaners], ['r', ['r'], ['p1'], ['p1', 'p2', 'p3']], line);
    assert.deepEqual(rig.S.docs[`urgentRequests/${id}/private/details`], { address: ADDRESS, phone: '050' });
    assert.deepEqual(rig.log.rung, [[id, 'p2', 'p3']], line);
    // Off before it is deleted, together with the new one; then it goes, its address first.
    assert.deepEqual(rig.S.wrote.slice(0, 3).map(([p, d]) => [p, d?.status]), [['urgentRequests/r', 'cancelled'], [`urgentRequests/${id}`, 'open'], [`urgentRequests/${id}/private/details`, undefined]], line);
    assert.ok(!('urgentRequests/r' in rig.S.docs) && !('urgentRequests/r/private/details' in rig.S.docs), line);
    // And edited again: the ids it has had, and everyone who was alerted.
    await rig.open(); assert.equal(rig.shows, 'card'); await rig.press(EDIT); await rig.hour(12); await rig.press(SEND);
    const [id2] = rig.boards[0].split(' ');
    assert.equal(rig.boards.length, 1);
    assert.deepEqual([rig.S.docs[`urgentRequests/${id2}`].editChain, rig.log.rung.length], [['r', id], 1], line);
    // (Removing what a lost answer has already removed is only written in the log.)
    assert.deepEqual(rig.log.errors.filter((x) => line === 'ok' || x !== 'home:urgentRemove'), [], line);
    rig.leave();
  }
});

test('no answer: it is said and the form stays; the next press finds its own write, and one request is out', async () => {
  // Saved, and the answer lost for good. The listener is cut off as well.
  for (const [what, second] of [['the same', null], ['another hour', 14], ['as it was at first', 10]]) {
    const rig = await editing();
    rig.S.line = 'last'; rig.S.deaf = true;
    await rig.hour(12);
    await rig.press(SEND);
    assert.deepEqual([rig.log.said, rig.shows, rig.log.rung], [[he.stNoNet], 'form', []], what);
    rig.S.line = 'ok';
    await soon(2);   // a press is known by its time
    if (second) await rig.hour(second);
    await rig.press(SEND);
    const [id] = rig.boards[0].split(' ');
    assert.deepEqual([rig.boards, rig.shows, rig.line], [[`${id} ${second ?? 12}:00`], 'home', id], what);
    assert.deepEqual([rig.log.rung, rig.log.toasts, rig.log.said.length], [[[id, 'p2', 'p3']], [he.requestSentToast], 1], what);
    rig.S.hear(); await rig.settle();
    assert.deepEqual([rig.boards.length, rig.line], [1, id], what);
    rig.leave();
  }
  // Nothing went: the request is as it was, and the press after it sends.
  const rig = await editing();
  await rig.hour(12);
  rig.S.line = 'down';
  await rig.press(SEND);
  assert.deepEqual([rig.log.said, rig.shows, rig.boards], [[he.stNoNet], 'form', ['r 10:00']]);
  rig.S.line = 'ok';
  await rig.press(SEND);
  assert.deepEqual([rig.boards.map((x) => x.split(' ')[1]), rig.shows, rig.log.rung.length], [['12:00'], 'home', 1]);
  rig.leave();
  // Nothing went, and it was put back as it was: as closing it, once it is known that nothing did.
  for (const end of ['sent', 'closed']) {
    const back = await editing();
    back.S.line = 'down';
    await back.hour(12); await back.press(SEND);
    back.S.line = 'ok';
    if (end === 'sent') {
      await back.hour(10); await back.press(SEND);
      assert.deepEqual([back.shows, back.line, back.boards, back.S.wrote, back.log.said.length, back.edit], ['home', 'r', ['r 10:00'], [], 1, null]);
    } else {
      // Closed, and then called off on another phone: the next form is a fresh one.
      await back.press(CLOSE);
      back.S.put('urgentRequests/r', { status: 'cancelled' }); await back.settle(); await back.open();
      assert.deepEqual([back.shows, back.line, back.form[2], back.edit], ['form', '', null, null]);
    }
    back.leave();
  }
});

test('no answer, and not pressed again: it is found, whoever has to be is rung, once', async () => {
  // It lands after the wait was over, or its answer does.
  let rig, id;
  for (const line of ['late', 'slow']) {
    rig = await editing();
    rig.S.line = line; rig.S.deaf = true;
    await rig.hour(12); await rig.press(SEND); await rig.told(1);
    assert.deepEqual([rig.log.said, rig.shows, rig.boards.map((x) => x.split(' ')[1])], [[he.stNoNet], 'form', [line === 'late' ? '10:00' : '12:00']], line);
    rig.S.land(); await rig.settle();
    [id] = rig.boards[0].split(' ');
    assert.deepEqual([rig.boards, rig.shows, rig.line, rig.log.rung], [[`${id} 12:00`], 'home', id, [[id, 'p2', 'p3']]], line);
    rig.leave();
  }
  // The listener heard of it while the send was still trying: looked for once that has given up.
  rig = await editing();
  rig.S.line = 'last';
  await rig.hour(12); await rig.press(SEND);
  [id] = rig.boards[0].split(' ');
  assert.deepEqual([rig.boards, rig.shows, rig.line, rig.log.rung], [[`${id} 12:00`], 'home', id, [[id, 'p2', 'p3']]]);
  rig.leave();
  // Its answer was lost, the form was closed, and the listener hears that the old one is off.
  rig = await editing();
  rig.S.line = 'last'; rig.S.deaf = true;
  await rig.hour(12); await rig.press(SEND); await rig.press(CLOSE);
  assert.deepEqual([rig.shows, rig.line], ['home', 'r']);
  rig.S.line = 'down'; rig.S.hear(); await rig.settle();
  assert.equal(rig.line, 'r', 'nothing is known yet, and nothing is said to be off');
  rig.S.line = 'ok'; await rig.later();
  [id] = rig.boards[0].split(' ');
  assert.deepEqual([rig.boards, rig.line, rig.log.rung, rig.log.said], [[`${id} 12:00`], id, [[id, 'p2', 'p3']], [he.stNoNet]]);
  rig.leave();
  // Or by the look of lib/ownSave, with no listener to say so; and by both, a moment apart.
  for (const deaf of [true, false]) {
    rig = await editing({}, { looks: '[30, 5]' });
    rig.S.line = 'last'; rig.S.deaf = deaf;
    await rig.hour(12); await rig.press(SEND); rig.S.line = 'ok'; await rig.later();
    assert.deepEqual([rig.boards.length, rig.shows, rig.log.rung.length, rig.log.toasts.length], [1, 'home', 1, 1], String(deaf));
    rig.leave();
  }
  // Heard of only while the providers are rung: the end of the old one is no news then.
  rig = await editing();
  rig.S.deaf = true; rig.S.ringing = () => rig.S.hear();
  await rig.hour(12); await rig.press(SEND);
  [id] = rig.boards[0].split(' ');
  assert.deepEqual([rig.boards, rig.shows, rig.line], [[`${id} 12:00`], 'home', id]);
  await rig.open();
  assert.equal(rig.shows, 'card');
  rig.leave();
});

test('two presses with other details, the first of them late: the last one stands', async () => {
  for (const line of ['late', 'slow']) {
    for (const when of ['before', 'after']) {
      const rig = await editing();
      rig.S.line = line;
      rig.S.deaf = true;
      await rig.hour(12); await rig.press(SEND); await rig.told(1);
      assert.deepEqual(rig.log.said, [he.stNoNet]);
      rig.S.line = 'ok';
      await rig.hour(14);
      // The first lands in the middle of the second, or once that one is out.
      if (when === 'before') rig.S.meanwhile = rig.S.land;
      await rig.press(SEND);
      if (when === 'after') rig.S.land();
      rig.S.hear(); await rig.later();
      const [id] = rig.boards[0].split(' ');
      assert.deepEqual([rig.boards, rig.shows, rig.line, rig.log.rung.at(-1)], [[`${id} 14:00`], 'home', id, [id, 'p2', 'p3']], `${line} ${when}`);
      assert.deepEqual([rig.log.rung.length, rig.log.toasts.length], [1, 1], `${line} ${when}`);
      rig.leave();
    }
  }
});

test('no answer, and the request is called off: both are, and nothing goes out after it', async () => {
  for (const line of ['last', 'late', 'down']) {
    const rig = await editing();
    rig.S.line = line; rig.S.deaf = true;
    await rig.hour(12); await rig.press(SEND);
    if (line === 'late') await rig.told(1);
    assert.deepEqual(rig.log.said, [he.stNoNet], line);
    const { land } = rig.S;
    rig.S.line = 'ok';
    await rig.press(CLOSE); await rig.open();
    assert.equal(rig.shows, 'card', line);
    await rig.press(CANCEL);
    land?.(); rig.S.hear(); await rig.later();
    assert.deepEqual([rig.boards, rig.shows, rig.line, rig.log.rung], [[], 'home', '', []], line);
    rig.leave();
  }
  // While the answer to the send is still waited for.
  let rig = await editing();
  rig.S.line = 'slow'; rig.S.deaf = true;
  await rig.hour(12); await rig.press(SEND); await rig.press(CLOSE); await rig.open();
  rig.S.line = 'ok';
  await rig.press(CANCEL);
  rig.S.land(); rig.S.hear(); await rig.later();
  assert.deepEqual([rig.boards, rig.shows, rig.line, rig.log.rung, rig.log.toasts], [[], 'home', '', [], []]);
  rig.leave();
  // Sent twice, with other details: the first one is out, and the second did not get there.
  rig = await editing();
  rig.S.line = 'last'; rig.S.deaf = true;
  await rig.hour(12); await rig.press(SEND);
  rig.S.line = 'ok'; rig.S.before = () => { rig.S.line = 'down'; };
  await soon(2);
  await rig.hour(14); await rig.press(SEND);
  assert.deepEqual([rig.boards.map((x) => x.split(' ')[1]), rig.log.said], [['12:00'], [he.stNoNet, he.stNoNet]]);
  rig.S.line = 'ok';
  await rig.press(CLOSE); await rig.open(); await rig.press(CANCEL);
  rig.S.hear(); await rig.later();
  assert.deepEqual([rig.boards, rig.shows, rig.line, rig.log.rung], [[], 'home', '', []]);
  rig.leave();
  // The listener heard of the end while the cancel was trying, and that one gave up.
  rig = await editing();
  rig.S.line = 'last'; rig.S.deaf = true;
  await rig.hour(12); await rig.press(SEND); await rig.press(CLOSE); await rig.open();
  rig.S.line = 'late';
  await rig.press(CANCEL); rig.S.hear(); await rig.told(2);
  assert.deepEqual([rig.boards.map((x) => x.split(' ')[1]), rig.line, rig.log.rung.length, rig.log.said], [['12:00'], rig.boards[0].split(' ')[0], 1, [he.stNoNet, he.stNoNet]]);
  rig.leave();
  // The cancel had no answer either: the one that is out is found, and can be called off.
  rig = await editing();
  rig.S.line = 'last'; rig.S.deaf = true;
  await rig.hour(12); await rig.press(SEND); await rig.press(CLOSE); await rig.open();
  rig.S.line = 'down';
  await rig.press(CANCEL);
  assert.deepEqual([rig.shows, rig.log.said], ['card', [he.stNoNet, he.stNoNet]]);
  rig.S.line = 'ok'; rig.S.hear(); await rig.settle();
  const [id] = rig.boards[0].split(' ');
  assert.deepEqual([rig.boards, rig.line, rig.log.rung.length], [[`${id} 12:00`], id, 1]);
  await rig.open(); await rig.press(CANCEL);
  assert.deepEqual([rig.boards, rig.shows, rig.line], [[], 'home', '']);
  rig.leave();
});

test('sent, closed, and called off while the address is still looked up: nothing goes out after it', async () => {
  /** On its way: the address is being looked up, and the waiting card is up. */
  const onItsWay = async () => {
    const rig = await editing();
    await rig.hour(12);
    rig.S.meanwhile = () => new Promise((r) => { rig.found = r; });
    await rig.press(SEND); await rig.press(CLOSE); await rig.open();
    assert.deepEqual([rig.shows, rig.line, typeof rig.found], ['card', 'r', 'function']);
    return rig;
  };
  // And the next form, opened meanwhile, is left as it is.
  for (const next of [false, true]) {
    const rig = await onItsWay();
    await rig.press(CANCEL);
    assert.deepEqual([rig.boards, rig.shows, rig.line], [[], 'home', '']);
    if (next) { await rig.open(); await rig.hour(15); await rig.pick('TextInput', 'onChangeText', 'אחר'); }
    rig.found(); await rig.later();
    assert.deepEqual([rig.boards, rig.shows, rig.line, rig.log.rung, rig.log.toasts, rig.log.said], [[], next ? 'form' : 'home', '', [], [], []], String(next));
    if (next) {
      assert.deepEqual([rig.form[0], rig.form[5]], [15, 'אחר']);
    }
    rig.leave();
  }
  // Nor is it said that those hours are taken, of a send that is off.
  let rig = await onItsWay();
  rig.S.docs['bookings/b'] = { clientUid: 'c', status: 'confirmed', cleanerId: 'p1', bookingDate: TOMORROW, startTime: '13:00', hours: 2 };
  await rig.press(CANCEL); rig.found(); await rig.later();
  assert.deepEqual([rig.boards, rig.shows, rig.log.said], [[], 'home', []]);
  rig.leave();
  // The cancel did not go: he was told so, and the send stands.
  rig = await onItsWay();
  rig.S.line = 'down'; await rig.press(CANCEL);
  assert.deepEqual([rig.shows, rig.log.said], ['card', [he.stNoNet]]);
  rig.S.line = 'ok'; rig.found(); await rig.later();
  assert.deepEqual([rig.boards.map((x) => x.split(' ')[1]), rig.shows, rig.log.rung.length, rig.log.said.length], [['12:00'], 'home', 1, 1]);
  rig.leave();
  // The send gives way to a cancel that is itself given up: the request is as it was, and can be called off.
  rig = await onItsWay();
  rig.S.line = 'late'; await rig.press(CANCEL);
  rig.S.line = 'ok'; rig.found(); await rig.told(1); await rig.later(WAIT / 2);
  assert.deepEqual([rig.boards, rig.shows, rig.line, rig.log.said, rig.log.rung], [['r 10:00'], 'card', 'r', [he.stNoNet], []]);
  await rig.press(CANCEL); await rig.later();
  assert.deepEqual([rig.boards, rig.shows, rig.line, rig.log.rung], [[], 'home', '', []]);
  rig.leave();
});

test('two phones, the form up on both: one request is out, and nobody is rung twice', async () => {
  // The second form is sent once the first is out — heard of, or not yet — and in the middle of it.
  for (const when of ['heard', 'not heard', 'in the middle']) {
    const a = await editing(), b = await editing({}, { on: a.S });
    await a.hour(11); await b.hour(12);   // each other's hours: no clash with the one it takes the place of
    if (when === 'in the middle') {
      // Both have read that it is out; the first write wins, and the second runs again.
      a.S.before = () => { void a.press(SEND); };
      await b.press(SEND); await a.settle(); await b.settle();
    } else {
      a.S.deaf = when === 'not heard';
      await a.press(SEND); await b.settle();
      const [id] = a.boards[0].split(' ');
      assert.deepEqual([b.shows, b.form[0], b.log.said], ['form', 12, []], when);
      assert.equal(b.edit.id, when === 'heard' ? id : 'r', 'what the form corrects');
      await b.press(SEND); a.S.hear(); await b.settle();
    }
    assert.equal(b.boards.length, 1, when);
    const [last, hour] = b.boards[0].split(' ');
    const { editOf, editChain } = b.S.docs[`urgentRequests/${last}`];
    assert.deepEqual([editChain[0], editChain.length, editChain[1]], ['r', 2, editOf], when);
    if (when !== 'in the middle') {
      assert.deepEqual([hour, b.shows, b.line, b.log.said], ['12:00', 'home', last, []], when);
      assert.deepEqual([a.log.rung.flat().slice(1), b.log.rung], [['p2', 'p3'], []], when);
      assert.ok(!b.S.docs[`urgentRequests/${editOf}/private/details`], 'the address of the one before it goes too');
    }
    a.leave(); b.leave();
  }
});

test('corrected on another phone while the form is up: closed, or sent with nothing changed, that one waits', async () => {
  /** As the website and the app write it: the old one off and the corrected one out, and then the old one goes. */
  const corrected = (rig, more = {}) => {
    rig.S.put('urgentRequests/o/private/details', { address: 'הנביאים 9, חיפה', phone: '050' });
    rig.S.put('urgentRequests/o', { ...out({ startTime: '11:00', editOf: 'q', editChain: ['r', 'q'], alertedBefore: ['p1'], pushedCleaners: ['p1', 'p2', 'p3'] }), ...more });
    rig.S.put('urgentRequests/r', { status: 'expired' });
    rig.S.put('urgentRequests/r', null);
  };
  for (const [what, end] of [[CLOSE, (r) => r.press(CLOSE)], ['sent with nothing changed', (r) => r.press(SEND)]]) {
    const rig = await editing();
    corrected(rig); await rig.settle();
    assert.deepEqual([rig.shows, rig.form], ['form', [10, 3, '3', ADDRESS, 1, 'יש חתול']], 'the form is as he left it');
    await end(rig);
    assert.deepEqual([rig.shows, rig.line, rig.boards, rig.log.said, rig.log.rung, rig.edit, rig.ended], ['home', 'o', ['o 11:00'], [], [], null, false], what);
    await rig.open(); assert.equal(rig.shows, 'card'); await rig.press(EDIT);
    assert.deepEqual([rig.form[0], rig.form[3]], [11, 'הנביאים 9, חיפה'], what);
    await rig.press(CLOSE); await rig.open(); await rig.press(CANCEL);
    assert.deepEqual([rig.boards, rig.shows, rig.line], [[], 'home', ''], what);
    rig.leave();
  }
  // A provider has that one by now: told, and no second cleaning.
  const taken = { status: 'taken', takenByUid: 'p1', takenBy: 'p1', takenByName: 'דנה' };
  for (const heard of [true, false]) {
    const rig = await editing();
    rig.S.deaf = !heard;
    corrected(rig, taken); await rig.settle();
    if (!heard) {
      await rig.hour(18); await rig.press(SEND);
      assert.deepEqual([rig.log.said, rig.shows], [[he.urgentEditTakenMsg], 'form']);
      rig.S.hear(); await rig.settle();
    }
    assert.deepEqual([rig.shows, rig.boards, rig.log.rung, rig.log.said.length], ['found', [], [], heard ? 0 : 1], String(heard));
    rig.leave();
  }
  // Taken after it was heard of: at once, as for the one the form was opened on.
  let rig = await editing();
  corrected(rig); await rig.settle();
  rig.S.put('urgentRequests/o', taken); await rig.settle();
  assert.deepEqual([rig.shows, rig.log.said], ['found', []]);
  rig.leave();
  // No answer to the question what took its place, and the form is closed, or left and opened again: asked again.
  for (const again of [false, true]) {
    for (const there of [true, false]) {
      rig = await editing();
      rig.S.deaf = true;
      if (there) corrected(rig); else rig.S.put('urgentRequests/r', { status: 'cancelled' });
      rig.S.line = 'down'; rig.S.hear(); await rig.settle();
      assert.equal(rig.shows, 'form');
      await rig.press(CLOSE);
      if (again) { await rig.open(); await rig.press(EDIT); assert.equal(rig.shows, 'form'); }
      rig.S.line = 'ok'; await rig.later();
      if (again) { assert.equal(rig.shows, 'form'); await rig.press(CLOSE); }
      assert.deepEqual([rig.shows, rig.line, rig.edit, rig.log.said], ['home', there ? 'o' : '', null, []], `${again} ${there}`);
      rig.leave();
    }
  }
  // Another request of his, that is not this one corrected, is not touched.
  rig = await editing();
  corrected(rig, { editChain: ['x'], dateStr: TOMORROW, startTime: '20:00', hours: 1 }); await rig.settle();
  await rig.hour(12); await rig.press(SEND);
  assert.deepEqual([rig.boards.length, rig.boards[0], rig.log.rung[0].slice(1)], [2, 'o 20:00', ['p1', 'p2', 'p3']]);
  rig.leave();
});

test('taken while the form is up: told at once; a send never makes a second cleaning', async () => {
  const taken = { status: 'taken', takenByUid: 'p1', takenBy: 'p1', takenByName: 'דנה' };
  const booking = { clientUid: 'c', cleanerId: 'p1', status: 'confirmed', bookingDate: TOMORROW, startTime: '10:00', hours: 3, urgentRequestId: 'r' };
  let rig = await editing();
  await rig.hour(16);
  rig.S.put('urgentRequests/r', taken); await rig.settle();
  assert.deepEqual([rig.shows, rig.line], ['found', '']);
  rig.leave();
  // A provider with no name on the claim: told all the same, and not an empty form.
  rig = await editing();
  rig.S.put('urgentRequests/r', { ...taken, takenByName: '' }); await rig.settle();
  assert.equal(rig.shows, 'found');
  rig.leave();
  // Not heard of yet, at the same hours as the booking made of it and at others; and in the middle of the send itself.
  for (const hour of [11, 18]) {
    for (const when of ['before', 'during']) {
      rig = await editing();
      await rig.hour(hour);
      const claim = () => { rig.S.put('urgentRequests/r', taken); rig.S.put('bookings/r_p1', booking); };
      rig.S.deaf = true;
      if (when === 'before') claim(); else rig.S.before = claim;
      await rig.press(SEND);
      assert.deepEqual([rig.boards, rig.log.said, rig.log.rung, rig.log.toasts], [[], [he.urgentEditTakenMsg], [], []], `${hour} ${when}`);
      await rig.press(SEND);
      assert.deepEqual([rig.boards, rig.log.said.length], [[], 2], 'pressed again');
      rig.S.hear(); await rig.settle();
      assert.equal(rig.shows, 'found', `${hour} ${when}`);
      rig.leave();
    }
  }
  // While his send looks the address up: found, and that is all that is said when the send is refused.
  rig = await editing();
  await rig.hour(18);
  rig.S.meanwhile = () => rig.S.put('urgentRequests/r', taken);
  await rig.press(SEND);
  assert.deepEqual([rig.shows, rig.boards, rig.log.said], ['found', [], []]);
  await rig.press(CLOSE); await rig.open();
  assert.deepEqual([rig.shows, rig.form.slice(4), rig.edit], ['form', [0, ''], null]);
  rig.leave();
  // The same with the form closed: there is no found card, so it is said.
  rig = await editing();
  await rig.hour(18);
  rig.S.meanwhile = async () => { rig.dismiss(); await soon(2); rig.S.put('urgentRequests/r', taken); };
  await rig.press(SEND); await rig.later();
  assert.deepEqual([rig.shows, rig.line, rig.boards, rig.log.said], ['home', '', [], [he.urgentEditTakenMsg]]);
  rig.leave();
  // The corrected one was saved, its answer lost, and a provider took that one.
  rig = await editing();
  rig.S.line = 'last'; rig.S.deaf = true;
  await rig.hour(12); await rig.press(SEND);
  rig.S.line = 'ok';
  rig.S.put(`urgentRequests/${rig.boards[0].split(' ')[0]}`, taken);
  await rig.hour(18); await rig.press(SEND);
  assert.deepEqual([rig.boards, rig.log.said], [[], [he.stNoNet, he.urgentEditTakenMsg]]);
  rig.S.hear(); await rig.settle();
  assert.equal(rig.shows, 'found');
  rig.leave();
});

test('over while the form is up — its hour, or another phone: the form stays, and is a new request', async () => {
  for (const [what, end, note] of [
    ['its hour came', (r) => r.later(1500), true],
    ['called off on the website', async (r) => r.S.put('urgentRequests/r', { status: 'expired' }), false],
    ['called off on another phone', async (r) => r.S.put('urgentRequests/r', { status: 'cancelled' }), false],
  ]) {
    const rig = await editing(note ? { expiresAt: new Date(Date.now() + 300).toISOString() } : {});
    await rig.hour(14);
    await end(rig); await rig.settle();
    assert.deepEqual([rig.shows, rig.form[0], rig.form[3], rig.log.said], ['form', 14, ADDRESS, []], what);
    // "Nobody came" waits on the home screen, under the form.
    assert.deepEqual([rig.line, rig.ended], ['', note], what);
    await rig.press(SEND);
    const [id] = rig.boards[0].split(' ');
    assert.deepEqual([rig.boards, rig.shows, rig.line, rig.ended, rig.log.rung], [[`${id} 14:00`], 'home', id, false, [[id, 'p1', 'p2', 'p3']]], what);
    assert.equal(rig.S.docs[`urgentRequests/${id}`].editOf, undefined, what);
    rig.leave();
  }
  // While his send is on its way, and the answer to it is lost: it is found, and rings everyone.
  {
    const rig = await editing();
    await rig.hour(14);
    rig.S.meanwhile = () => rig.S.put('urgentRequests/r', { status: 'cancelled' });
    rig.S.line = 'last';
    await rig.press(SEND);
    assert.deepEqual([rig.boards.length, rig.log.said, rig.shows, rig.log.rung.map((x) => x.slice(1))], [1, [he.stNoNet], 'home', [['p1', 'p2', 'p3']]]);
    rig.leave();
  }
  // The same, and nothing went: the form stays, a new request from here on.
  {
    const rig = await editing();
    await rig.hour(14);
    rig.S.meanwhile = () => { rig.S.put('urgentRequests/r', { status: 'cancelled' }); rig.S.docs['bookings/b'] = { clientUid: 'c', status: 'confirmed', cleanerId: 'p1', bookingDate: TOMORROW, startTime: '15:00', hours: 2 }; };
    await rig.press(SEND);
    assert.deepEqual([rig.log.said, rig.shows, rig.form[0], rig.line, rig.edit, rig.boards], [[booked('15:00', '17:00')], 'form', 14, '', null, []]);
    await rig.hour(11); await rig.press(SEND);
    assert.deepEqual([rig.boards.map((x) => x.split(' ')[1]), rig.shows, rig.log.rung.map((x) => x.slice(1))], [['11:00'], 'home', [['p1', 'p2', 'p3']]]);
    rig.leave();
  }
  // A send that did not go, the form closed, and the waiting card is up when its hour comes: as with no edit at all.
  {
    const rig = await editing({ expiresAt: new Date(Date.now() + 300).toISOString() });
    rig.S.line = 'down';
    await rig.hour(14); await rig.press(SEND); await rig.press(CLOSE); await rig.open();
    assert.equal(rig.shows, 'card');
    rig.S.line = 'ok'; await rig.later(1500);
    assert.deepEqual([rig.shows, rig.line, rig.ended, rig.edit], ['home', '', true, null]);
    rig.leave();
  }
  // Its hour is past and nobody has said so yet: a new request too.
  {
    const rig = await editing();
    rig.S.deaf = true;
    rig.S.put('urgentRequests/r', { expiresAt: new Date(Date.now() - 1000).toISOString() });
    await rig.hour(14); await rig.press(SEND);
    const [id] = rig.boards[0].split(' ');
    assert.deepEqual([rig.boards, rig.log.rung, rig.S.docs[`urgentRequests/${id}`].editOf], [[`${id} 14:00`], [[id, 'p1', 'p2', 'p3']], undefined]);
    rig.leave();
  }
  // Not heard of when it is sent: the same.
  const rig = await editing();
  rig.S.deaf = true;
  rig.S.put('urgentRequests/r', { status: 'cancelled' });
  await rig.hour(14); await rig.press(SEND);
  assert.deepEqual([rig.boards.length, rig.log.said, rig.log.rung[0].slice(1), rig.shows], [1, [], ['p1', 'p2', 'p3'], 'home']);
  rig.leave();
});

// ── The day and the hour (24.12.2026) ───────────────────────────────────────
/** The phone's clock, set to an hour of a day in January, and moved. */
function clock(t) {
  const Real = globalThis.Date;
  let by = 0;
  globalThis.Date = class extends Real { constructor(...a) { if (a.length) super(...a); else super(Real.now() + by); } static now() { return Real.now() + by; } };
  t.after(() => { globalThis.Date = Real; });
  return (day, h, m = 0) => { by = new Real(2027, 0, day, h, m).getTime() - Real.now(); };
}
const TODAY = he.urgentToday, NEXT = he.urgentTomorrow;
/** The day that is lit, and whether today can be pressed. */
const days = (rig) => {
  const chip = (label) => { const [b] = rig.all().filter((e) => e.type === 'TouchableOpacity' && [e.props.children].flat().some((c) => c?.props?.children === label)); return b.props; };
  return [chip(TODAY).style.backgroundColor === '#7C3AED' ? 'today' : 'tomorrow', !chip(TODAY).disabled];
};
const first = (rig) => rig.all().find((e) => e.type === 'TimeWheelPicker').props.minHour;
const saved = (rig) => Object.entries(rig.S.docs).filter(([p]) => /^urgentRequests\/[^/]+$/.test(p)).map(([, d]) => `${d.date} ${d.dateStr} ${d.startTime}`);
/** The form opened with no request out, whole but for the day and the hour. */
async function blank() {
  const rig = await screen({});
  await rig.open();
  await rig.pick('AddressAutocomplete', 'onChange', ADDRESS);
  return rig;
}

test('half an hour ahead, as on the website: at 21:45 today is closed, and the hour of the request being edited is still its own', async (t) => {
  const at = clock(t);
  at(5, 21, 25);
  let rig = await blank();
  assert.deepEqual([days(rig), rig.form[0], first(rig)], [['today', true], 22, 22]);
  rig.leave();
  at(5, 21, 45);
  rig = await blank();
  assert.deepEqual([days(rig), rig.form[0]], [['tomorrow', false], 8]);
  rig.leave();
  at(5, 13, 45);
  rig = await blank();
  assert.deepEqual([rig.form[0], first(rig)], [14.5, 14.5]);
  rig.leave();
  // Out for 22:00 tonight: the hour is there, and with it a correction goes out; another day's request does not open today.
  at(5, 21, 45);
  const tonight = { date: 'today', dateStr: '2027-01-05', startTime: '22:00', createdAt: new Date().toISOString(), expiresAt: new Date(2027, 0, 5, 22).toISOString() };
  rig = await editing(tonight);
  assert.deepEqual([days(rig), rig.form[0], first(rig)], [['today', true], 22, 22]);
  await rig.pick('HoursWheelPicker', 'onChange', 2);
  await rig.press(SEND);
  assert.deepEqual([rig.log.said, rig.shows, saved(rig)], [[], 'home', ['today 2027-01-05 22:00']]);
  rig.leave();
  rig = await editing({ dateStr: '2027-01-06', createdAt: new Date().toISOString(), expiresAt: new Date(2027, 0, 6, 10).toISOString() });
  assert.deepEqual(days(rig), ['tomorrow', false]);
  rig.leave();
});

test('open over midnight: "tomorrow" stays the day that was picked, "today" is the new one, and a slot that has begun is never written', async (t) => {
  const at = clock(t);
  const cases = [
    // [opened, picked then, moved to, picked then, what is written]
    [[5, 22, 30], NEXT, 8, [6, 0, 10], null, ['today 2027-01-06 08:00']],   // over an hour: it was the day after it
    [[5, 23, 50], NEXT, 8, [6, 0, 10], null, ['today 2027-01-06 08:00']],
    [[5, 23, 50], NEXT, 8, [6, 0, 10], TODAY, ['today 2027-01-06 08:00']],  // it was yesterday, which nobody sees
    [[5, 23, 50], NEXT, 8, [6, 0, 10], NEXT, ['tomorrow 2027-01-07 08:00']],
    [[5, 20, 50], TODAY, 21.5, [6, 0, 10], null, ['today 2027-01-06 21:30']],
    [[5, 12, 0], NEXT, 8, [5, 12, 5], null, ['tomorrow 2027-01-06 08:00']],
  ];
  for (const [opened, day, hour, later, again, want] of cases) {
    at(...opened);
    const rig = await blank();
    if (day === NEXT || days(rig)[1]) await rig.chip(day);
    await rig.hour(hour);
    at(...later);
    if (again) { await rig.tick(); await rig.chip(again); }
    await rig.press(SEND);
    assert.deepEqual([rig.log.said, saved(rig)], [[], want], JSON.stringify([opened, later, again]));
    rig.leave();
  }
  // The day that is lit follows the date.
  at(5, 23, 50);
  const lit = await blank();
  assert.deepEqual(days(lit), ['tomorrow', false]);
  at(6, 0, 10); await lit.tick();
  assert.deepEqual(days(lit), ['today', true]);
  lit.leave();
  // Left open till the hour itself has gone: said, nothing goes out, and the button is alive.
  at(5, 23, 50);
  const rig = await blank();
  await rig.chip(NEXT); await rig.hour(8);
  at(6, 9, 0);
  await rig.press(SEND);
  assert.deepEqual([rig.log.said, saved(rig), rig.shows], [[he.urgentPastTime], [], 'form']);
  await rig.hour(12);
  await rig.press(SEND);
  assert.deepEqual([rig.log.said.length, saved(rig), rig.shows], [1, ['today 2027-01-06 12:00'], 'home']);
  rig.leave();
});

test('an app left open overnight: the urgent form opens on the new day, and its hour is ahead', async (t) => {
  const at = clock(t);
  at(5, 12, 0);
  const rig = await screen({});
  at(6, 8, 5);
  await rig.open();
  assert.deepEqual([days(rig), rig.form[0]], [['today', true], 9]);
  await rig.pick('AddressAutocomplete', 'onChange', ADDRESS);
  await rig.press(SEND);
  assert.deepEqual(saved(rig), ['today 2027-01-06 09:00']);
  rig.leave();
});

test('the address of an urgent request: with saved ones over it, the field itself goes to the top, and the foot keeps to its button', async () => {
  const rig = await screen({});
  await rig.open();
  const went = [];
  rig.env.urgentScrollRef.current = { scrollTo: ({ y }) => went.push(y) };
  const field = () => rig.all().find((e) => e.type === 'AddressAutocomplete').props;
  const section = rig.all().filter((e) => e.type === 'View' && e.props.onLayout && [...elements(e)].some((x) => x.type === 'AddressAutocomplete')).at(-1);
  // As on a phone 360 wide: three saved addresses, each a line of its own, stand between the title and the field.
  section.props.onLayout({ nativeEvent: { layout: { y: 640 } } });
  field().onLayout({ nativeEvent: { layout: { y: 175 } } });
  const total = () => rig.all().some((e) => e.type === 'T' && e.props.children === he.estimatedTotal);
  assert.ok(total());
  field().onFocus();
  rig.keys.comes(); await rig.settle();
  assert.ok(!total() && rig.all().some((e) => e.type === 'T' && e.props.children === SEND), 'the button alone');
  await soon(350);
  assert.deepEqual(went, [807, 807]);
  rig.keys.goes(); await rig.settle();
  assert.ok(total());
  rig.leave();
});

test('the clash check passes over the request being edited, and nothing else', async () => {
  const rig = await editing();
  rig.S.docs['bookings/b'] = { clientUid: 'c', status: 'confirmed', cleanerId: 'p1', bookingDate: TOMORROW, startTime: '15:00', hours: 2 };
  await rig.hour(14);
  await rig.press(SEND);
  assert.deepEqual([rig.log.said, rig.shows, rig.boards], [[booked('15:00', '17:00')], 'form', ['r 10:00']]);
  // That was no send: put back as it was it is closed, with no connection too.
  rig.S.line = 'down';
  await rig.hour(10); await rig.press(SEND);
  assert.deepEqual([rig.log.said.length, rig.shows, rig.edit], [1, 'home', null]);
  rig.S.line = 'ok';
  await rig.open(); await rig.press(EDIT);
  await rig.hour(11);
  await rig.press(SEND);
  assert.deepEqual([rig.boards.map((x) => x.split(' ')[1]), rig.shows], [['11:00'], 'home']);
  rig.leave();
});

test('✏️ with no connection and an address never read, or on a window closed meanwhile, opens nothing', async () => {
  // A form on another address would be sent to that one.
  const rig = await screen({ ...waiting(), 'urgentRequests/r/private/details': { address: '' } });
  await rig.open(); rig.S.line = 'down'; await rig.press(EDIT);
  assert.deepEqual([rig.shows, rig.log.said, rig.boards], ['card', [he.stNoNet], ['r 10:00']]);
  rig.S.line = 'ok';
  rig.dismiss(); await rig.settle(); await rig.open();
  void rig.press(EDIT); rig.dismiss(); await rig.settle(); await rig.open();
  assert.equal(rig.shows, 'card');
  // Refused for another reason than the connection: the website's words.
  rig.S.line = 'refused'; await rig.press(EDIT);
  assert.deepEqual([rig.shows, rig.log.said.slice(1), /נסה שוב/.test(he.errGeneric)], ['card', [he.errGeneric], true]);
  rig.leave();
});

test('nobody is told any more that the request was called off by an edit', () => {
  for (const L of ['he', 'en', 'ru', 'ar', 'fr', 'hi', 'uk']) assert.equal(translations[L].urgentEditAbandoned, undefined, L);
  assert.doesNotMatch(home, /urgentEditAbandoned|urgentWithdrawn|backToUrgentForm|liveUrgentEdit/);
  // Three places of the window go by it: the card, the form and the button under it.
  assert.equal(home.match(/\{urgentWaiting && !urgentEditing && \(/g).length, 1);
  assert.equal(home.match(/\{\(!urgentWaiting \|\| urgentEditing\) && urgentFoundName === '' && \(/g).length, 2);
});

// ── As many as he wants, for hours that do not clash (Ofek, 24.12.2026) ──────

test('another urgent request goes out while the first waits; the home screen shows the nearest of them', async () => {
  const ANOTHER = `+ ${he.urgentAnother}`;
  const rig = await screen(waiting({ startTime: '12:00', expiresAt: new Date(`${TOMORROW}T12:00`).toISOString() }));
  const another = async (hour) => {
    await rig.open(); await rig.press(ANOTHER);
    assert.equal(rig.shows, 'form');
    // On what he ordered with last: nothing of the one that waits. The day and the hour are all there is to choose.
    assert.deepEqual(rig.form.slice(3), ['אלנבי 3, תל אביב', 0, '']);
    await rig.press(he.urgentTomorrow); await rig.hour(hour);
  };
  // Closed without sending: nothing was written, and the first is on its line as it was.
  await another(16);
  await rig.press(CLOSE);
  assert.deepEqual([rig.shows, rig.line, rig.boards, rig.S.wrote], ['home', 'r', ['r 12:00'], []]);
  // Over the hours of the first: which one, and when, and the form stays.
  await another(14);
  await rig.press(SEND);
  assert.deepEqual([rig.log.said, rig.shows, rig.boards], [[booked('12:00', '15:00', 'clashUrgent')], 'form', ['r 12:00']]);
  // At other hours it goes out, and the first is not touched.
  await rig.hour(18); await rig.press(SEND);
  const late = rig.boards[1].split(' ')[0];
  assert.deepEqual([rig.boards, rig.shows, rig.line], [['r 12:00', `${late} 18:00`], 'home', 'r'], 'the nearest hour, not the newest');
  assert.ok(rig.S.wrote.every(([p]) => !p.startsWith('urgentRequests/r')));
  assert.equal(rig.S.docs[`urgentRequests/${late}`].editOf, undefined);
  // A third, before both: that one is the nearest.
  await another(7); await rig.press(SEND);
  const early = rig.boards[2].split(' ')[0];
  assert.deepEqual([rig.boards.length, rig.line], [3, early]);
  // Called off: that one alone, and the next in line takes its place, down to none.
  await rig.open(); await rig.press(CANCEL);
  assert.deepEqual([rig.boards, rig.line], [['r 12:00', `${late} 18:00`], 'r']);
  // Edited: that one alone.
  await rig.open(); await rig.press(EDIT); await rig.hour(11); await rig.press(SEND);
  assert.deepEqual([rig.boards.map((x) => x.split(' ')[1]), rig.shows], [['18:00', '11:00'], 'home']);
  assert.deepEqual(rig.line, rig.boards[1].split(' ')[0]);
  // A provider takes the one that is shown: the other is on the line, and waits.
  rig.S.put(`urgentRequests/${rig.line}`, { status: 'taken', takenByUid: 'p1', takenByName: 'דנה' });
  await rig.settle();
  assert.deepEqual([rig.line, rig.shows, rig.ended], [late, 'home', false]);
  await rig.open(); await rig.press(CANCEL);
  assert.deepEqual([rig.boards, rig.line, rig.log.errors], [[], '', []]);
  rig.leave();
});

// ── What it opens on (30.12.2026, lib/orderMemory) ──────────────────────────

test('a first request: a regular cleaning, so the rooms are asked; the second: all of the first, and only a send is left', async () => {
  const first = await screen({}, { last: { rooms: null, services: [], price: null, address: '' } });
  await first.open();
  assert.deepEqual(first.marked, { kinds: 'ניקיון רגיל', price: '₪80', hours: 2, rooms: null, address: '' });
  first.leave();
  const rig = await screen({}, { last: { rooms: '4', services: ['ניקיון רגיל', 'חלונות'], price: 100, address: ADDRESS } });
  rig.preset.current = { date: 'tomorrow', h: 10, n: undefined };
  await rig.open();
  assert.deepEqual(rig.marked, { kinds: 'ניקיון רגיל, חלונות', price: '₪100', hours: rooms.ROOM_HOURS['4'], rooms: '4', address: ADDRESS });
  await rig.press(SEND);
  const [req] = Object.entries(rig.S.docs).filter(([p, d]) => /^urgentRequests\/[^/]+$/.test(p) && d.status === 'open').map(([, d]) => d);
  assert.deepEqual([req.serviceType, req.rooms, req.maxPrice, req.startTime, rig.log.said], ['ניקיון רגיל + חלונות', '4', 100, '10:00', []]);
  assert.deepEqual(rig.log.kept, [{ address: ADDRESS, house: undefined, price: 100, services: ['ניקיון רגיל', 'חלונות'] }]);
  rig.leave();
});

test('what is remembered comes after the form has opened: it lights then, and never over what he has done', async () => {
  const last = { rooms: null, services: [], price: null, address: null };
  const rig = await screen({}, { last });
  await rig.open();
  assert.deepEqual(rig.marked, { kinds: 'ניקיון רגיל', price: '₪80', hours: 2, rooms: null, address: '' });
  Object.assign(last, { rooms: '4', services: ['חלונות', 'ניקיון רגיל'], price: 120, address: ADDRESS });
  await rig.tick();
  assert.deepEqual(rig.marked, { kinds: 'חלונות, ניקיון רגיל', price: '₪120', hours: rooms.ROOM_HOURS['4'], rooms: '4', address: ADDRESS });
  rig.leave();
  // Typed and pressed meanwhile: his, all of it, and an address he emptied stays empty.
  const slow = { rooms: null, services: [], price: null, address: null };
  const busy = await screen({}, { last: slow });
  await busy.open();
  await busy.pick('AddressAutocomplete', 'onChange', 'סוקולוב 9, רמת גן');
  await busy.press('₪90');
  await busy.pick('RoomsRow', 'onPick', '3');
  Object.assign(slow, { rooms: '5+', services: ['חלונות', 'ניקיון רגיל'], price: 120, address: ADDRESS });
  await busy.tick();
  assert.deepEqual(busy.marked, { kinds: 'חלונות, ניקיון רגיל', price: '₪90', hours: rooms.ROOM_HOURS['3'], rooms: '3', address: 'סוקולוב 9, רמת גן' });
  await busy.pick('AddressAutocomplete', 'onChange', '');
  assert.equal(busy.marked.address, '');
  // Closed and opened again: the address he had only typed is let go.
  await busy.press(CLOSE); await busy.open();
  assert.equal(busy.marked.address, ADDRESS);
  busy.leave();
});

test('the address an open form has shown stays for that opening; the next one opens on what is remembered by then', async () => {
  const last = { ...LAST };
  const rig = await screen({}, { last });
  await rig.open();
  assert.equal(rig.marked.address, LAST.address);
  last.address = ADDRESS;   // ordered from another device meanwhile
  await rig.tick();
  assert.equal(rig.marked.address, LAST.address);
  await rig.press(CLOSE); await rig.open();
  assert.equal(rig.marked.address, ADDRESS);
  rig.leave();
  // One that no request can be sent with is not held: the whole one comes in its place.
  const half = { ...LAST, address: 'חולון' };
  const slow = await screen({}, { last: half });
  await slow.open();
  half.address = ADDRESS;
  await slow.tick();
  assert.equal(slow.marked.address, ADDRESS);
  slow.leave();
});

test('a correction leaves what is remembered alone, but for what it changed', async () => {
  const rig = await editing();
  await rig.hour(12); await rig.press(SEND);
  assert.deepEqual(rig.log.kept, [{}], 'another hour: nothing of it');
  await rig.open(); await rig.press(EDIT);
  await rig.press('₪100'); await rig.pick('AddressAutocomplete', 'onChange', 'סוקולוב 9, רמת גן, קומה 2, דירה 4'); await rig.press(SEND);
  assert.deepEqual(rig.log.kept.at(-1), { address: 'סוקולוב 9, רמת גן, קומה 2, דירה 4', house: false, price: 100 });
  // The next new one is on what is remembered, not on what the edit showed.
  await rig.open(); await rig.press(`+ ${he.urgentAnother}`);
  assert.deepEqual(rig.marked, { kinds: 'ניקיון רגיל, חלונות', price: '₪120', hours: 2, rooms: null, address: LAST.address });
  rig.leave();
});

test('the same request for another hour, once nobody took it: as it was sent, and what it did not have from the last order', async () => {
  const ends = async (more, details = { address: ADDRESS, phone: '050' }) => {
    const rig = await screen({ 'urgentRequests/r': out(more), 'urgentRequests/r/private/details': details }, { last: { ...LAST, rooms: '4' } });
    rig.S.put('urgentRequests/r', { status: 'expired' }); await rig.settle();
    rig.again.current = true;
    rig.preset.current = { date: 'tomorrow', h: 15, n: 3 };
    await rig.open();
    const { marked, form } = rig;
    rig.leave();
    return [marked, form[0], form[4]];
  };
  assert.deepEqual(await ends(), [{ kinds: 'ניקיון רגיל', price: '₪80', hours: 3, rooms: '3', address: ADDRESS }, 15, 1]);
  assert.deepEqual(await ends({ rooms: undefined, maxPrice: 0 }, {}), [{ kinds: 'ניקיון רגיל', price: '₪120', hours: 3, rooms: '4', address: LAST.address }, 15, 1]);
});
