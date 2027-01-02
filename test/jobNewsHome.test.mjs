// The pushes about a job for another date, on the app's home screen (30.12.2026,
// worker/notify.js open_job, open_job_wait, open_job_end), and the words of an alert
// at night there. The home screen's own lines are cut out of app/home.tsx and run;
// where a tap leads is in clientBanner.test.mjs, what opens in jobNews.test.mjs. The
// website's are in its test/settleWindows.test.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { askJob, onJobAsk, takeJobAsk, JOB_ASK_MS } from '../.tsbuild/jobNewsAsk.mjs';
import * as jobNews from '../.tsbuild/jobNews.mjs';
import * as urgentNight from '../.tsbuild/urgentNight.mjs';
import * as urgentRequest from '../.tsbuild/urgentRequest.mjs';
import { ringsNow } from '../.tsbuild/quietHours.mjs';
import * as rooms from '../.tsbuild/rooms.mjs';
import * as orderMemory from '../.tsbuild/orderMemory.mjs';
import { addressParts, addressWhole } from '../.tsbuild/addressLine.mjs';
import * as bookingAmount from '../.tsbuild/bookingAmount.mjs';
import * as docShape from '../.tsbuild/docShape.mjs';
import * as retention from '../.tsbuild/retention.mjs';
import { datePickStart } from '../.tsbuild/whenDatePick.mjs';
import { cityFromAddress } from '../.tsbuild/cityFromAddress.mjs';
import { firstNameOf } from '../.tsbuild/firstName.mjs';
import { CITY_COORDS, countWords, limitWords, stripEmoji } from '../.tsbuild/jobUtils.mjs';
import translations from '../.tsbuild/translations.mjs';
import { cut, miniReact } from './miniReact.mjs';
import { elements, keyboard, loadLib, mount, parts, screenPart, windowParts, wordsOf } from './drawn.mjs';

const read = (p) => fs.readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const home = read('app/home.tsx');
const he = translations.he;
const settle = async () => { for (let n = 0; n < 40; n++) await null; };
const soon = (ms) => new Promise((r) => setTimeout(r, ms));
const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const day = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return ymd(d); };
const T = 1_800_000_000_000;

test('the ask waits for the home screen: once, not for ever, and only for a job that is named', () => {
  askJob('job', 'j1', T);
  assert.deepEqual(takeJobAsk(T + JOB_ASK_MS - 1), { kind: 'job', id: 'j1' }, 'through a sign-in');
  assert.equal(takeJobAsk(T), null, 'once');
  askJob('own', 'j1', T);
  assert.equal(takeJobAsk(T + JOB_ASK_MS), null);
  askJob('own', 'j1', T);
  assert.equal(takeJobAsk(T - 1), null, 'the clock was moved back');
  let heard = 0;
  const stop = onJobAsk(() => { heard += 1; });
  for (const bad of [undefined, '', 7, 'a/b', 'x'.repeat(129)]) { askJob('job', bad, T); assert.equal(takeJobAsk(T), null); }
  assert.equal(heard, 0);
  // The later tap is the one that counts.
  askJob('job', 'j1', T); askJob('own', 'j2', T);
  assert.deepEqual([heard, takeJobAsk(T)], [2, { kind: 'own', id: 'j2' }]);
  stop();
  askJob('job', 'j3', T); takeJobAsk(T);
  assert.equal(heard, 2);
});

// ── The home screen takes it ─────────────────────────────────────────────────
const denied = () => Object.assign(new Error('denied'), { code: 'permission-denied' });
const his = (o = {}) => ({ clientUid: 'c', cleanerId: '', open: true, status: 'pending', bookingDate: day(3), startTime: '10:00', hours: 4, serviceTypes: ['חלונות'], serviceType: 'חלונות', addrCity: 'חיפה', ...o });
const half = { address: 'הרצל 5, חיפה, קומה 2, דירה 7', notes: 'יש חתול' };

/** The home screen of `role`, as far as these pushes go: the ask, the read of his job and its form. */
function screen({ role = 'client', visitor = false, focused = true, docs = {}, fails = null } = {}) {
  takeJobAsk(Date.now());
  const R = miniReact();
  const P = { role, visitor, focused, turn: null, sheet: false };
  const log = { said: [], errors: [], shown: [], reads: [] };
  const refs = { cameForElse: { current: false }, rateAskSeen: { current: false } };
  const heard = new Set();
  const src = `
    function Home() {
      const visitor = P.visitor, myRole = P.role, homeFocused = P.focused, screenCovered = false, blocked = false, otherSheetUp = P.sheet, shownWindow = P.turn;
      const [hiddenJobIds, setHiddenJobIds] = useState(() => new Set(['b_j1', 'b_x']));
      const [selectedJobId, setSelectedJobId] = useState('b_older');
      const [editJob, setEditJob] = useState(null), [postJobKey, setPostJobKey] = useState('new'), [postPreset, setPostPreset] = useState('left'), [postJobOpen, setPostJobOpen] = useState(false);
      const closePostJob = () => setPostJobOpen(false), openInTurn = (open) => open();
      ${cut(home, 'const editJobLoading = useRef(false);', '\n  };\n  // הגעה מהפרופיל', 'reading his job').replace(/\n {2}\/\/ הגעה מהפרופיל$/, '')}
      ${cut(home, 'const [askedJob, setAskedJob] = ', '}, [ownJobAsk]);', 'the ask')}
      ${cut(home, "useEffect(() => {\n    if (shownWindow !== 'jobForm' || !jobForm) return;", 'screenCovered, blocked, windowShown]);', 'its turn')}
      return { askedJob, hiddenJobIds, selectedJobId, jobForm, editJob, postJobKey, postPreset, postJobOpen, openEditJob };
    }`;
  const windowShown = (n) => { log.shown.push(n); };
  const Home = screenPart(src, 'Home', {
    P, ...R.hooks, useFocusEffect: (cb) => R.hooks.useEffect(() => (P.focused ? cb() : undefined), [cb, P.focused]), ...refs, windowShown,
    takeJobAsk, onJobAsk: (fn) => { const stop = onJobAsk(fn); heard.add(stop); return stop; }, ...jobNews, shapeDetails: docShape.shapeDetails,
    auth: { currentUser: { uid: 'c' } }, db: {}, doc: (_d, ...p) => p.join('/'),
    // His own jobs, by equality alone.
    collection: (_d, c) => c, where: (k, op, v) => { assert.equal(op, '=='); return (d) => d[k] === v; }, query: (c, ...is) => ({ c, is }), putUpAgain: retention.putUpAgain, shapeJob: docShape.shapeJob,
    getDocs: async ({ c, is }) => ({ docs: Object.entries(docs).filter(([p, d]) => new RegExp(`^${c}/[^/]+$`).test(p) && is.every((f) => f(d))).map(([p, d]) => ({ id: p.split('/').pop(), data: () => d })) }),
    getDoc: async (p) => { log.reads.push(p); if (fails) throw fails; if (!(p in docs)) throw denied(); return { id: p.split('/').pop(), exists: () => true, data: () => docs[p] }; },
    t: he, trNow: (k) => he[k], Alert: { alert: (_h, m) => log.said.push(m) }, logError: (w) => log.errors.push(w),
  });
  let out = R.flush(Home);
  const rig = {
    log, refs, P,
    get out() { return out; },
    draw() { out = R.flush(Home); return rig; },
    async done() { await settle(); return rig.draw(); },
    async push(kind, id = 'j1') { askJob(kind, id, Date.now()); return rig.draw().done(); },
    /** Its turn among the windows has come. */
    async turn() { P.turn = 'jobForm'; rig.draw(); await soon(5); return rig.draw(); },
    leave() { heard.forEach((s) => s()); R.leave(); },
  };
  return rig;
}

test('his job, from a push: read, and its form opens when its turn comes', async () => {
  for (const [what, d, more, key] of [
    ['its hour is ahead: to change', his(), { id: 'j1', bookingDate: day(3), again: undefined }, /^edit:j1:/],
    ['its hour came: the same one, on a day to choose', his({ bookingDate: day(-1) }), { id: '', bookingDate: '', again: 'j1' }, /^again:j1:/],
    ['closed by the server', his({ status: 'expired', open: false }), { id: '', bookingDate: '', again: 'j1' }, /^again:j1:/],
  ]) {
    const s = screen({ docs: { 'bookings/j1': d, 'bookings/j1/private/details': half } });
    await s.push('own');
    assert.equal(s.out.postJobOpen, false, 'not before its turn');
    assert.ok(s.out.jobForm, what);
    await s.turn();
    assert.deepEqual([s.out.postJobOpen, s.out.jobForm, s.out.postPreset, s.log.said, s.log.shown.includes('jobForm')], [true, null, null, [], true], what);
    assert.match(s.out.postJobKey, key);
    const { id, bookingDate, again, address, notes, hours, serviceType } = s.out.editJob;
    assert.deepEqual({ id, bookingDate, again, address, notes, hours, serviceType }, { ...more, ...half, hours: 4, serviceType: 'חלונות' }, what);
    assert.deepEqual([s.refs.cameForElse.current, s.refs.rateAskSeen.current], [true, true], 'what opens by itself waits for the next visit');
    s.leave();
  }
});

test('his job by the time he pressed: moved, taken, called off, gone, another\'s, or no line', async () => {
  const go = async (docs, more) => { const s = screen({ docs, ...more }); await s.push('own'); s.leave(); return s; };
  const priv = { 'bookings/j1/private/details': half, 'bookings/j2/private/details': half };
  const moved = await go({ 'bookings/j1': his({ status: 'cancelled', replacedBy: 'j2' }), 'bookings/j2': his({ startTime: '15:00' }), ...priv });
  assert.deepEqual([moved.out.jobForm.form.id, moved.out.jobForm.form.startTime], ['j2', '15:00']);
  const taken = await go({ 'bookings/j1': his({ status: 'confirmed', open: false, cleanerId: 'p' }), ...priv });
  assert.deepEqual([taken.out.jobForm, taken.log.said], [null, [he.jobEditTakenMsg]]);
  for (const docs of [{ 'bookings/j1': his({ status: 'cancelled' }), ...priv }, {}, { 'bookings/j1': his({ clientUid: 'other' }), ...priv }]) {
    const s = await go(docs);
    assert.deepEqual([s.out.jobForm, s.log.said, s.log.errors], [null, [], []]);
  }
  // Nobody took it and he put it up again for another day: a second press on the same alert is about
  // the one that is up, and not a second job (31.12.2026).
  const old = { 'bookings/j1': his({ status: 'expired', open: false, bookingDate: day(-1) }), ...priv };
  const again = await go({ ...old, 'bookings/j2': his({ againOf: 'j1', startTime: '15:00' }) });
  assert.deepEqual([again.out.jobForm.form.id, again.out.jobForm.form.startTime, again.out.jobForm.form.again], ['j2', '15:00', undefined]);
  // That one was taken: said, and no form. He called it off himself: the first is offered as before.
  assert.deepEqual((await go({ ...old, 'bookings/j2': his({ againOf: 'j1', status: 'confirmed', open: false, cleanerId: 'p' }) })).log.said, [he.jobEditTakenMsg]);
  assert.equal((await go({ ...old, 'bookings/j2': his({ againOf: 'j1', status: 'cancelled', cancelledBy: 'client' }) })).out.jobForm.form.again, 'j1');
  const off = await go({}, { fails: Object.assign(new Error('x'), { code: 'unavailable' }) });
  assert.deepEqual([off.out.jobForm, off.log.said, off.log.errors], [null, [he.jobEditLoadError], ['home:jobNews']]);
});

test('a form already on screen keeps it, and the push\'s own is let go', async () => {
  const s = screen({ docs: { 'bookings/j1': his(), 'bookings/j1/private/details': half } });
  await s.push('own');
  s.P.sheet = true;
  await s.turn();
  assert.deepEqual([s.out.postJobOpen, s.out.editJob, s.out.jobForm], [false, null, null]);
  s.leave();
});

test('✏️ pressed on one that is no longer open is still answered', async () => {
  for (const d of [his({ status: 'cancelled' }), his({ status: 'done', cleanerId: 'p', open: false })]) {
    const s = screen({ docs: { 'bookings/j1': d, 'bookings/j1/private/details': half } });
    await s.out.openEditJob('j1');
    assert.deepEqual(s.log.said, [he.jobEditTakenMsg]);
    s.leave();
  }
  const late = screen({ docs: { 'bookings/j1': his({ bookingDate: day(-1) }), 'bookings/j1/private/details': half } });
  await late.out.openEditJob('j1');
  late.draw();
  assert.deepEqual([late.out.postJobOpen, late.out.editJob.again, late.log.said], [true, 'j1', []]);
  late.leave();
});

test('a provider\'s push: the board on that job; for the other role, a visitor or a role not known yet nothing opens', async () => {
  const she = screen({ role: 'cleaner' });
  await she.push('job');
  assert.equal(she.out.askedJob.id, 'b_j1');
  assert.deepEqual([...she.out.hiddenJobIds], ['b_x'], 'one she had put aside comes back');
  assert.equal(she.out.selectedJobId, null, 'the job of the push before it stayed marked beside this one (31.12.2026)');
  assert.deepEqual(she.log.reads, []);
  await she.push('own');
  assert.deepEqual([she.log.reads, takeJobAsk(Date.now())], [[], null], 'a client\'s push, on her phone');
  she.leave();
  const he_ = screen();
  await he_.push('job');
  assert.deepEqual([he_.out.askedJob, he_.log.reads, takeJobAsk(Date.now())], [null, [], null]);
  he_.leave();
  // Kept for the home of whoever signs in.
  for (const o of [{ visitor: true }, { role: null }, { role: 'cleaner', focused: false }]) {
    const s = screen(o);
    await s.push('job');
    assert.equal(s.out.askedJob, null);
    Object.assign(s.P, { visitor: false, role: 'cleaner', focused: true });
    s.draw();
    assert.equal(s.out.askedJob?.id, 'b_j1', JSON.stringify(o));
    s.leave();
  }
});

// ── The board ────────────────────────────────────────────────────────────────
test('the board: her job is marked and in view once it is there; gone, that is said, and not before the server has answered', () => {
  const R = miniReact();
  const log = [];
  let timers = [];
  const P = { asked: { id: 'b_j1', at: 1 }, board: [], bookings: [], load: 'wait' };
  const Board = screenPart(`function Board() {
    const askedJob = P.asked, jobBoard = P.board, openBookings = P.bookings, boardLoad = P.load, nowMs = 1;
    const jobBoardRef = useRef([]); jobBoardRef.current = jobBoard;
    ${cut(home, 'const askedDone = useRef(0);', '}, [askedJob, askedHere, askedAway, askedUp, focusJob, pickJob]);', 'the push\'s job')}
  }`, 'Board', {
    P, ...R.hooks, isBoardJobOfferable: (b) => !b.old, showToast: (m) => log.push(m), trNow: (k) => he[k], focusJob: (j) => log.push(`map ${j._id}`), pickJob: (id) => log.push(`list ${id}`),
    SHEET_EXIT_MS: 500, ASKED_WAIT_MS: Number(home.match(/\nconst ASKED_WAIT_MS = (\d+);/)[1]),
    setTimeout: (fn, ms) => { const x = { fn, ms }; timers.push(x); return x; }, clearTimeout: (x) => { timers = timers.filter((y) => y !== x); },
  });
  const draw = (o = {}) => { Object.assign(P, o); R.flush(Board); return timers.map((x) => x.ms); };
  const pass = () => { const go = timers; timers = []; go.forEach((x) => x.fn()); R.flush(Board); };
  assert.deepEqual(draw(), [], 'the board is still on its way');
  assert.deepEqual(draw({ load: 'ready' }), [4000], 'the phone\'s own copy is older than the push');
  assert.deepEqual(draw({ bookings: [{ id: 'j1' }], board: [{ _id: 'b_j1' }] }), [500]);
  pass();
  assert.deepEqual([log, timers], [['map b_j1', 'list b_j1'], []]);
  // Later it is taken: nothing more is said of it.
  assert.deepEqual(draw({ bookings: [], board: [] }), []);
  // Another push, of one that has gone, or whose hour has passed.
  for (const bookings of [[], [{ id: 'j2', old: true }]]) {
    log.length = 0;
    assert.deepEqual(draw({ asked: { id: 'b_j2', at: P.asked.at + 1 }, bookings }), [4000]);
    pass();
    assert.deepEqual([log, draw()], [[he.openJobGone], []]);
  }
  // On the board and not shown to her: she has work at that hour. The board opened on that
  // without a word, on a job that had just rung her phone (31.12.2026).
  log.length = 0;
  assert.deepEqual(draw({ asked: { id: 'b_j3', at: 99 }, bookings: [{ id: 'j3' }], board: [] }), [4000], 'her own jobs may still be on their way');
  pass();
  assert.deepEqual([log, draw()], [[he.alreadyBookedThenMsg], []]);
  // It is on the board whatever is typed in the search and though it is out of her range.
  const memo = cut(home, 'const { jobBoard, emptyBoard } = React.useMemo(', 'placeOf, askedJob]);', 'the board');
  assert.match(memo, /if \(askedJob && !searched\.some\(\(j: any\) => j\._id === askedJob\.id\)\) searched\.push\(\.\.\.jobs\.filter\(j => j\._id === askedJob\.id\)\);/);
  assert.ok(memo.indexOf('searched.push(') > memo.indexOf('const searched = '), 'after the search and the range');
});

// ── The form ─────────────────────────────────────────────────────────────────
/** The form of a job for another date, drawn from its own lines. */
function form(editJob, { clash = [], openJobs = [his({ id: 'other' })], ...given } = {}) {
  const log = { said: [], wrote: [], told: [], posted: [], kept: [], closed: 0, placed: [] };
  const names = parts();
  const tags = Object.fromEntries(['View', 'ScrollView', 'TouchableOpacity', 'TextInput', 'T', 'HeaderButton', 'TimeWheelPicker', 'HoursWheelPicker', 'RoomsRow', 'RecurBox', 'SeriesPreview', 'JobPhotosField', 'JobPhotosNote', 'QuietNote', 'CalendarPicker', 'ActivityIndicator', 'AddressAutocomplete', 'WaitingJobs', 'UsualPriceLine'].map((x) => [x, x]));
  const src = cut(home, 'function PostJobModal({', '\n}\n', 'the form');
  const rig = mount((hooks) => screenPart(src, 'PostJobModal', {
    ...names, ...tags, ...hooks, useLayoutEffect: hooks.useEffect, useFieldOnTop: keyboard(hooks).useFieldOnTop, useLeaveAsk: () => ({ by: (f) => f, leave: (f) => f() }), ...windowParts, ...rooms, ...jobNews, ...urgentRequest, ...bookingAmount, datePickStart, cityFromAddress, firstNameOf, CITY_COORDS, countWords, limitWords, stripEmoji,
    useLanguage: () => ({ t: he, lang: 'he' }), useAppColors: () => new Proxy({}, { get: (_o, k) => String(k) }), useSafeAreaInsets: () => ({ top: 0, bottom: 0 }), Platform: { OS: 'android' }, BTN: {}, s: {},
    trNow: (k) => he[k], trLang: () => 'he', t: he, CAL_LOCALES: { he: 'he-IL' }, JOB_NOTES_MAX_WORDS: 15, SAVE_WAIT_MS: 50, SERVICE_DESCRIPTIONS: { 'ניקיון רגיל': 1, 'חלונות': 1 },
    useHomeRooms: () => null, useShown: (_opening, now) => now, rememberRooms: () => {}, ...orderMemory, useOrderServices: () => [], useOrderPrice: () => null, rememberOrder: (x) => log.kept.push(x), SERVICE_KEYS: ['ניקיון רגיל', 'חלונות'], bookedTypes: (b) => b.serviceTypes, addressParts, addressWhole, rowParts: (a) => a, jobPhotosOf: (x) => (Array.isArray(x) ? x : []), awaitingState: () => '', postAddressGap: () => null, ADDRESS_GAP_TEXT: {}, townTyped: (x) => ({ head: '', tail: x }), suggestTowns: () => [],
    isRecurring: (x) => x !== 'once', ymdOf: (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`, dateOfYmd: (x) => new Date(`${x}T00:00`), dayPhrase: () => '', cityShown: (x) => x, formatJobDate: (x) => x, roomsWords: () => ({}), fetchOwnProfile: async () => ({}), upsertAddress: async () => {},
    auth: { currentUser: { uid: 'c', displayName: 'אבי' } }, db: {}, collection: () => 'bookings', doc: (a, ...p) => (a === 'bookings' ? { id: 'new' } : { id: p.at(-1), path: p.join('/') }), getDoc: async () => ({ data: () => ({ name: 'אבי' }) }),
    writeBatch: () => ({ set: (r, d) => log.wrote.push([r.id, d]), commit: async () => {} }), runTransaction: async () => assert.fail('not an edit'), within: (_ms, w) => w, withSlowNotice: (_ms, w) => w, keepUnsent: async () => {}, dropUnsent: async () => {},
    clashingRequests: async (...a) => { log.clash = a; return clash; }, clashText: () => 'clash', ownPhone: async () => '050', notify: async (e) => { log.told.push(e); }, notSavedText: () => '', logError: (w, e) => assert.fail(`${w}: ${e.message}`), Alert: { alert: (_h, m) => log.said.push(m) }, removeOwnOpenJob: () => {},
    boardPlace: async (...a) => { log.placed.push(a); return { lat: 32.05, lng: 34.76 }; }, ...given,
  }), { visible: true, editJob, onClose: () => { log.closed += 1; }, onPosted: (edited) => log.posted.push(edited), openJobs, providers: [], addresses: { rows: [{ address: 'ביאליק 2, חולון' }], reread: async () => {} } });
  const of = (tag) => rig.all().find((e) => e.type === tag)?.props;
  return Object.assign(rig, { log, of });
}

test('the same job again: its form is filled in, says why, and goes out as a new job once a day is chosen', async () => {
  const was = his({ bookingDate: day(-1), startTime: '09:30', isPrivateHouse: false, pricePerHour: 100, recurring: 'weekly', photos: ['p1'], publicNotes: half.notes });
  const f = form(jobNews.jobAgainForm('j1', was, half));
  await f.answered();
  assert.deepEqual(f.log.said, [], 'its own address, and not the one that is saved');
  assert.ok(f.says(he.jobNobodyTook) && !f.says(he.urgentNobody), 'why it is here: the day is what is missing');
  assert.ok(f.says(he.postJobTitle) && f.button(he.postJobBtn), 'a new job, and not an edit');
  assert.ok(f.says(he.selectDate));
  assert.deepEqual([f.of('TimeWheelPicker').value, f.of('HoursWheelPicker').value, f.of('RecurBox').value, f.of('SeriesPreview').date, f.of('JobPhotosField').photos], [9.5, 4, 'weekly', '', ['p1']]);
  assert.ok(f.all().some((e) => e.type === 'TextInput' && e.props.value === half.address) && f.all().some((e) => e.type === 'TextInput' && e.props.value === half.notes));
  // Sent with no day: said, and nothing goes out.
  f.press(he.postJobBtn);
  await f.answered();
  assert.deepEqual([f.log.wrote, f.log.told, f.log.closed], [[], [], 0]);
  assert.equal(f.texts().filter((x) => x === he.selectDate).length, 2, 'in the field, and by the button');
  const on = new Date(); on.setDate(on.getDate() + 2);
  f.of('CalendarPicker').onChange(on);
  f.draw();
  assert.equal(f.of('SeriesPreview').date, day(2));
  assert.ok(!f.says(he.selectDate));
  f.press(he.postJobBtn);
  for (let n = 0; n < 6; n++) await f.answered();
  const [[id, sent], [, priv]] = f.log.wrote;
  assert.deepEqual([id, sent.bookingDate, sent.startTime, sent.hours, sent.serviceType, sent.pricePerHour, sent.isPrivateHouse, sent.recurring, sent.addrCity, sent.status, sent.open, sent.origin, 'again' in sent],
    ['new', day(2), '09:30', 4, 'חלונות', 100, false, 'weekly', 'חיפה', 'pending', true, 'open', false]);
  assert.equal(sent.againOf, 'j1', 'of which job it is the second time');
  // Measured from its street, as an urgent request (1.1.2027): the job it is made of is handed over, for its point.
  assert.deepEqual([sent.lat, sent.lng, f.log.placed.map(([to, from]) => [to.address, from.address])], [32.05, 34.76, [[half.address, half.address]]]);
  assert.deepEqual(priv, { ...half, phone: '050' });
  assert.deepEqual(f.log.clash.at(-1), [], 'nothing of his is passed over');
  assert.deepEqual([f.log.told, f.log.posted, f.log.closed], [[{ event: 'open_job', bookingId: 'new' }], [false], 1]);
  // An order like any other: the next one opens on it.
  assert.deepEqual(f.log.kept, [{ address: half.address, house: false, price: 100, services: ['חלונות'] }]);
});

test('its notes: the form shows those of the board, and what is private does not go up with a new price', async () => {
  const PRIVATE = 'הקוד 1234';
  // Read for its form as the screen reads it.
  const s = screen({ docs: { 'bookings/j1': his({ publicNotes: half.notes }), 'bookings/j1/private/details': { ...half, notes: PRIVATE } } });
  await s.push('own');
  const read_ = s.out.jobForm.form;
  s.leave();
  assert.deepEqual([read_.notes, read_.privateNotes, read_.publicNotes], [half.notes, PRIVATE, half.notes]);
  // Sent again on another day, with what the form shows.
  const f = form(jobNews.jobAgainForm('j1', his({ bookingDate: day(-1), publicNotes: half.notes }), { ...half, notes: PRIVATE }));
  await f.answered();
  assert.ok(f.all().some((e) => e.type === 'TextInput' && e.props.value === half.notes));
  assert.ok(!f.all().some((e) => e.type === 'TextInput' && e.props.value === PRIVATE));
  const on = new Date(); on.setDate(on.getDate() + 2);
  f.of('CalendarPicker').onChange(on);
  f.draw();
  f.press(he.postJobBtn);
  for (let n = 0; n < 6; n++) await f.answered();
  const [[, sent], [, priv]] = f.log.wrote;
  assert.deepEqual([sent.publicNotes, priv.notes, JSON.stringify(sent).includes(PRIVATE)], [half.notes, PRIVATE, false]);
});

test('an edit goes up with the point of its address, and a job with no place goes up all the same', async () => {
  const docs = { j1: his({ pricePerHour: 100, lat: 32.05, lng: 34.76 }) };
  const save = async (place) => {
    const wrote = [];
    const f = form({ ...docs.j1, id: 'j1', ...half }, { boardPlace: place, runTransaction: async (_db, fn) => fn({ get: async (r) => ({ data: () => docs[r.id] }), set: (r, d) => wrote.push([r.id, d]), update: (r, d) => wrote.push([r.id, d]) }) });
    await f.answered();
    f.press(he.saveChangesBtn);
    for (let n = 0; n < 8; n++) await f.answered();
    assert.deepEqual([f.log.said, wrote.at(-1)?.[1].replacedBy], [[], 'new']);
    return wrote[0][1];
  };
  const asked = [];
  const sent = await save(async (to, from) => { asked.push([to.address, from.lat, from.lng, from.address]); return { lat: 32.8, lng: 35 }; });
  assert.deepEqual([sent.lat, sent.lng, asked], [32.8, 35, [[half.address, 32.05, 34.76, half.address]]]);
  const none = await save(async () => null);
  assert.ok(!('lat' in none) && !('lng' in none), 'the boards look for its town, as before');
});

test('the app names itself to the map, and a town the table has is not asked for', async (t) => {
  const asked = [];
  t.mock.method(globalThis, 'fetch', async (url, o) => { asked.push([new URL(url).searchParams.get('q'), o.headers]); return { ok: true, json: async () => ({ features: [{ properties: { countrycode: 'IL', osm_key: 'highway', city: 'חיפה' }, geometry: { coordinates: [34.98765, 32.81234] } }] }) }; });
  const MAP_HEADERS = { 'User-Agent': 'x' };
  const { boardPlace } = loadLib('lib/boardPlace.ts', { './cityFromAddress': { cityFromAddress }, './jobUtils': { CITY_COORDS }, './townPoints': await import('../.tsbuild/townPoints.mjs'), './useTownsFound': { MAP_HEADERS } });
  assert.deepEqual(await boardPlace({ address: half.address }), { lat: 32.81, lng: 34.99 });
  assert.deepEqual(asked, [['הרצל 5, חיפה', MAP_HEADERS]], 'without the door');
  // A booking with its town alone: the town's own point, and nobody is asked.
  assert.deepEqual([await boardPlace({ addrCity: 'חיפה' }, {}), asked.length], [{ lat: 32.79, lng: 34.99 }, 1]);
});

test('an edit and a new job open as they did', async () => {
  const edit = form({ ...his(), id: 'j1', ...half });
  assert.ok(edit.says(he.editJobTitle) && !edit.says(he.jobNobodyTook) && !edit.says(he.selectDate));
  assert.equal(edit.of('RoomsRow'), undefined, 'windows alone: no rooms are asked');
  const fresh = form(null, { openJobs: [] });
  assert.ok(fresh.says(he.postJobTitle) && !fresh.says(he.jobNobodyTook) && !fresh.says(he.selectDate));
});

test('every way a job goes up on the board tells the server', () => {
  // The form: bookingForm.test.mjs and above. Posted again: lostAnswers.test.mjs.
  assert.match(read('lib/repostJob.ts'), /\.finally\(\(\) => dropUnsent\(ref\.id\)\);\n {2}void notify\(\{ event: 'open_job', bookingId: ref\.id \}\);\n {2}return 'write';/);
  // "Find me somebody else": the request is called off, and its copy goes up.
  const replace = cut(read('app/profile.tsx'), 'const handleReplace = (b: any) => {', '\n  };\n', 'somebody else');
  assert.match(replace, /await replaceRequest\(b, \(\) => \{\s*void notify\(\{ event: 'booking_cancelled', bookingId: b\.id \}\);\s*(?:\/\/[^\n]*\n\s*)*void notify\(\{ event: 'open_job', bookingId: repostCopyId\(String\(b\.id\)\) \}\);\s*\}\);/);
});

// ── At night ─────────────────────────────────────────────────────────────────
const NIGHT = new Date(2027, 0, 5, 21, 0), MORNING = new Date(2027, 0, 6, 8, 5);
const at = (startTime) => ({ dateStr: '2027-01-06', startTime });
// Passover, on a Thursday; and what is said on it (2.1.2027).
const HOLIDAY = new Date(2027, 3, 22, 12, 0);
const FEAST = { order: 'חג, אין התראות עד מחר ב-08:00. הבקשה תחכה ברשימה', board: 'חג, אין התראות עד מחר ב-08:00. הבקשה מופיעה בלוח' };

test('the row of the card: by the hour chosen', () => {
  const row = (h, now = NIGHT) => screenPart(cut(home, 'const whenNight = ', ';\n', 'the row'), 'whenNight', {
    ...urgentNight, whenUrgent: true, whenPick: { ymd: '2027-01-06' }, whenHour: h, hhOf: (x) => `${String(Math.floor(x)).padStart(2, '0')}:${x % 1 ? '30' : '00'}`, israelNow: () => now, nowMs: 0,
  });
  assert.deepEqual([row(9), row(8.5), row(10, new Date(2027, 0, 5, 12, 0))], ['whenUrgentRowQuiet', 'whenUrgentRowQuietEarly', null]);
  assert.match(home, /\{whenNight \? String\(tw\[whenNight\] \?\? '[^']+'\)\s*\.replace\('\{from\}', hhOf\(URGENT_PUSH_LAST_HOUR\)\)\.replace\('\{to\}', hhOf\(URGENT_PUSH_FIRST_HOUR\)\)/);
});

test('the note of the quiet hours, in the three forms: under the day and hour, of the day that is chosen, and to one provider by her hours', () => {
  const seen = (props, now) => mount((hooks) => loadLib('lib/QuietNote.tsx', {
    react: hooks, 'react-native': { View: 'View' }, './LanguageContext': { T: 'T', useLanguage: () => ({ t: he, textScale: 1 }) },
    './urgentNight': urgentNight, './urgentRequest': { israelNow: () => now }, './useNow': { useNow: () => 0 },
  }).QuietNote, props).draw().texts().join('');
  const NOON = new Date(2027, 0, 5, 12, 0), late = { availabilitySet: true, availability: { tue: { active: true, start: 9, end: 22 } } };
  assert.deepEqual([seen({ day: '2027-01-06' }, NIGHT), seen({ day: '2027-01-06' }, NOON), seen({ day: '' }, NIGHT)], [he.quietNoteJob, '', he.quietNoteJob]);
  assert.deepEqual([seen({ day: '2027-01-06', her: {} }, NIGHT), seen({ day: '2027-01-06', her: late }, NIGHT), seen({ day: '2027-01-06', her: {} }, NOON)], [he.quietNoteOrder, '', '']);
  // On a holiday: that it is one, and until when; of one provider, by her own hours.
  assert.deepEqual([seen({ day: '2027-04-25' }, HOLIDAY), seen({ day: '' }, HOLIDAY), seen({ day: '2027-04-25', her: {} }, HOLIDAY), seen({ day: '2027-04-22', her: late }, HOLIDAY)], [FEAST.board, FEAST.board, FEAST.order, FEAST.order.replace('מחר ב-08:00', 'יום שלישי ב-09:00')]);
  // Where it stands: once in each form, right after the row of the day and the hour.
  for (const [name, from, to, tag] of [
    ['another date', 'function PostJobModal(', '\n}\n', "<QuietNote day={dayMissing ? '' : dateStr} />"],
    ['one provider', 'function BookingModal(', '\n}\n', '<QuietNote day={pickedDay} at={`${Math.floor(startHour)}:00`} her={cleaner} />'],
  ]) {
    const form = cut(home, from, to, name), note = form.indexOf(tag);
    assert.ok(note > 0 && form.split('<QuietNote ').length === 2, name);
    assert.match(form.slice(0, note), /<(HoursWheelPicker|TimeWheelPicker) [^\n]+\/>\n\s+<\/View>\n\s+<\/View>\n\s+$/, name);
    assert.ok(note < form.indexOf('<RoomsRow'), name);
  }
  // Her card carries the switch: without it an order at 20:30 was said to ring nobody, and rang her.
  const { toCleaner } = screenPart(cut(home, 'function toCleaner(', '\n}\n', 'her card'), '{ toCleaner }', { shapeCleaner: docShape.shapeCleaner, getCoordsForCleaner: () => ({}), trNow: (k) => he[k], isAvailableNow: () => true, payWaysOf: () => [], normalizeLanguages: (x) => x, resolvePhoto: () => '' });
  const card = (data) => toCleaner({ id: 'p1', data: () => data });
  assert.deepEqual([card({ pushOffHours: true }), card({}), card({ pushOffHours: 'true' })].map((x) => ringsNow(x, new Date(2027, 0, 5, 20, 30))), [true, false, false]);
});

test('one its provider gave up at night: the window says that it is out again, and that no alerts are sent now', () => {
  const src = `${cut(home, 'const cancelledNight = ', ' : null;\n', 'the rule')}\nconst Lines = () => (<View>${cut(home, '{!!cancelledNight && <T', '</T>}', 'the line')}</View>);`;
  const says = (startTime, now, out = true) => wordsOf([...elements(screenPart(src, 'Lines', {
    ...urgentNight, View: 'View', T: 'T', C: {}, textScale: 1, t: he, nowMs: 0, israelNow: () => now, cancelledUrgentOut: out, cancelledPopup: { bookingDate: '2027-01-06', startTime },
  })())].filter((e) => e.type === 'T'));
  assert.deepEqual([says('10:00', NIGHT), says('08:30', NIGHT), says('10:00', MORNING), says('10:00', NIGHT, false), says('10:00', HOLIDAY)], [he.quietNoteJob, he.quietNoteJob, '', '', FEAST.board]);
});

test('what is said once it is sent, and on the card that waits', () => {
  const say = (outcome, now) => screenPart(cut(home, 'const urgentAlertText = (', '\n  };\n', 'the words'), 'urgentAlertText', {
    t: he, tt: he, quietNoteText: (key, t) => urgentNight.quietNoteText(key, t, now),
  })(outcome, 0);
  assert.deepEqual([say('quiet-hours', NIGHT), say('off-hours', NIGHT), say('quiet-hours', HOLIDAY)], [he.quietNoteJob, he.urgentAlertOffHours, FEAST.board]);
  // The card, from its own lines.
  const jsx = cut(home, '{/* What became of the alert: how many phones rang, or why none did. */}\n', '})()}', 'the line of the card');
  const card = (startTime, now, { info = null, still = false, more = {} } = {}) => {
    const r = { id: 'r1', ...at(startTime), createdAt: NIGHT.toISOString(), alertedBefore: [], ...more };
    const out = screenPart(`const Line = () => (<View>${jsx}</View>);`, 'Line', {
      View: 'View', T: 'T', urgentAlertInfo: info && { id: 'r1', asked: 1, sent: 0, skipped: 0, before: 0, quiet: false, ...info }, urgentRequestId: 'r1', urgentWaitSlot: r, urgentStill: still,
      urgentAlertOutcome: urgentRequest.urgentAlertOutcome, ...urgentNight, nowMs: now.getTime(), israelNow: (d) => d, urgentAlertText: (o) => `text of ${o}`, t: he,
    });
    return wordsOf([...elements(out())].filter((e) => e.type === 'T'));
  };
  const quiet = { info: { quiet: true } };
  // Just sent, and after the app was closed and opened again.
  for (const o of [quiet, {}]) {
    for (const start of ['10:00', '08:30']) assert.deepEqual([card(start, NIGHT, o), card(start, MORNING, o)], [he.quietNoteJob, ''], `${start}: until the quiet hours are over`);
  }
  for (const o of [quiet, {}]) assert.equal(card('10:00', HOLIDAY, { ...o, more: { dateStr: '2027-04-25', createdAt: new Date(2027, 3, 21, 17, 0).toISOString() } }), FEAST.board, 'sent on the eve of a holiday');
  assert.equal(card('10:00', NIGHT, { ...quiet, still: true }), '', 'opened by "nobody has taken it yet"');
  assert.equal(card('10:00', NIGHT, { more: { createdAt: new Date(2027, 0, 5, 12, 0).toISOString() } }), '', 'sent by day');
  assert.equal(card('10:00', NIGHT, { info: { sent: 2 }, more: { createdAt: new Date(2027, 0, 5, 12, 0).toISOString() } }), 'text of sent');
});
