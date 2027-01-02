// What the home screen and the app's global parts do with an answer that is late,
// comes from the phone's own copy, or does not come at all (24.12.2026): the
// lists that announce something, the calendar, the saved addresses, the screen
// before the role is known, and the windows of a cancellation. The screens' own
// lines are cut out and run, as in test/urgentWait.test.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import url from 'node:url';
import ts from 'typescript';
import { listAnswer } from '../.tsbuild/listAnswer.mjs';
import { shapeJob } from '../.tsbuild/docShape.mjs';
import { withSlowNotice } from '../.tsbuild/slowAnswer.mjs';
import { noRoleState } from '../.tsbuild/noRole.mjs';
import { heldIds, heldJobs, heldGone, isBackOnBoard } from '../.tsbuild/heldReleased.mjs';
import { homeAsk } from '../.tsbuild/homePlace.mjs';
import * as missed from '../.tsbuild/missedCancels.mjs';
import { alertQueue } from '../.tsbuild/alertQueue.mjs';
import * as bookingSlot from '../.tsbuild/bookingSlot.mjs';
import { bookingOrigin, canRepost } from '../.tsbuild/bookingOrigin.mjs';
import { busyFieldsOf, declinedByCleaner } from '../.tsbuild/bookingActions.mjs';
import { isRecurring } from '../.tsbuild/recurringSeries.mjs';
import { jobTotal } from '../.tsbuild/bookingAmount.mjs';
import { stripEmoji } from '../.tsbuild/jobUtils.mjs';
import * as addressLine from '../.tsbuild/addressLine.mjs';
import * as jobUtils from '../.tsbuild/jobUtils.mjs';
import * as rebookList from '../.tsbuild/rebookList.mjs';
import * as profileFields from '../.tsbuild/profileFields.mjs';
import * as orderMemory from '../.tsbuild/orderMemory.mjs';
import * as within from '../.tsbuild/within.mjs';
import * as statusChange from '../.tsbuild/statusChange.mjs';
import translations from '../.tsbuild/translations.mjs';
import { bookingRoute } from '../.tsbuild/pushRoute.mjs';
import { cut, miniReact } from './miniReact.mjs';
import { onEveryClock } from './clocks.mjs';
import { clashLib, elements, loadLib, mount, parts, screenPart, wordsOf, fits } from './drawn.mjs';

const APP = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), '..');
const read = (p) => fs.readFileSync(path.join(APP, p), 'utf8');
const home = read('app/home.tsx');
const layout = read('app/_layout.tsx');
const run = (src, env) => new Function(...Object.keys(env), ts.transpileModule(src, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext } }).outputText)(...Object.values(env));
const later = async (n = 40) => { for (let i = 0; i < n; i++) await null; };
const he = translations.he;
const say = (k, v = {}) => Object.entries(v).reduce((s, [a, b]) => s.replaceAll(`{${a}}`, String(b)), he[k] ?? k);

/** A list's answer: from the phone's copy, or with these documents changed. */
const snap = (rows, { cache = false, changed = rows.length || 1 } = {}) => ({
  empty: rows.length === 0, size: rows.length, metadata: { fromCache: cache },
  docs: rows.map((r) => ({ id: r.id, data: () => r })), docChanges: () => Array(changed).fill(0),
});
/** A phone's small store. */
function store(start = {}) {
  const kept = { ...start };
  return { kept, getItemAsync: async (k) => kept[k] ?? null, setItemAsync: async (k, v) => { kept[k] = v; }, deleteItemAsync: async (k) => { delete kept[k]; } };
}
const day = (n) => { const d = new Date(Date.now() + n * 86400000); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

// ── The rules by themselves ─────────────────────────────────────────────────

test('the history is the server\'s first answer, never the phone\'s own copy', () => {
  assert.equal(listAnswer(false, snap([], { cache: true })), 'cache');
  assert.equal(listAnswer(false, snap([{ id: 'a' }], { cache: true })), 'cache');
  assert.equal(listAnswer(false, snap([])), 'first');
  assert.equal(listAnswer(true, snap([{ id: 'a' }])), 'news');
  // A later answer that only says where the list came from, or that a write was received.
  assert.equal(listAnswer(true, snap([{ id: 'a' }], { changed: 0 })), 'same');
  assert.equal(listAnswer(true, snap([{ id: 'a' }], { cache: true })), 'news', 'his own write, before it is received');
  // Every list that announces something asks for the answers that change nothing, or the first may never come.
  for (const [src, what] of [[home, 'home'], [layout, 'layout']]) {
    for (const m of src.matchAll(/listAnswer\((\w|\.)+, snap\)/g)) {
      assert.match(src.slice(Math.max(0, m.index - 500), m.index), /\{ includeMetadataChanges: true \},\s*(?:async )?snap => \{/, what);
    }
  }
});

test('a save with no answer: said once, and the answer still arrives', async () => {
  let said = 0, yes;
  const work = new Promise((ok) => { yes = ok; });
  const out = withSlowNotice(5, work, () => { said++; });
  await new Promise((r) => setTimeout(r, 25));
  assert.equal(said, 1);
  yes('saved');
  assert.equal(await out, 'saved');
  assert.equal(await withSlowNotice(5, Promise.resolve(1), () => { said++; }), 1);
  await assert.rejects(withSlowNotice(5, Promise.reject(new Error('refused')), () => { said++; }), /refused/);
  await new Promise((r) => setTimeout(r, 25));
  assert.equal(said, 1, 'in time: nothing is said');
});

test('home before the role is known: a circle for a while, then which of the two it is — never a guessed role', () => {
  assert.equal(noRoleState(false, null), 'wait');
  assert.equal(noRoleState(false, { exists: false, fromCache: false }), 'wait');
  assert.equal(noRoleState(true, null), 'noNet');
  assert.equal(noRoleState(true, { exists: false, fromCache: true }), 'noNet', 'the phone has no copy: that is no answer');
  assert.equal(noRoleState(true, { exists: false, fromCache: false }), 'noProfile');
  assert.equal(noRoleState(true, { exists: true, fromCache: false }), 'noNet', 'a profile with no role: not "no profile"');
  // Closed by the management: only once the server said that a ban is there.
  assert.equal(noRoleState(true, { exists: false, fromCache: false, banned: true }), 'closed');
  assert.equal(noRoleState(true, { exists: false, fromCache: false, banned: false }), 'noProfile');
  assert.equal(noRoleState(true, { exists: true, fromCache: false, banned: true }), 'noNet');
  assert.equal(noRoleState(false, { exists: false, fromCache: false, banned: true }), 'wait');
  const home = fs.readFileSync(new URL('../app/home.tsx', import.meta.url), 'utf8');
  assert.match(home, /if \(answer\.exists \|\| answer\.fromCache\) setRoleAnswer\(answer\);\s*(?:\/\/[^\n]*\s*)?else void getDocFromServer\(doc\(db, 'bans', uid\)\)\.then\(b => b\.exists\(\), \(\) => false\)/);
  assert.match(home, /why === 'closed' \? 'loginErrDisabled'/);
  for (const k of ['profileMissing', 'noProfile', 'bookNoNet']) for (const [L, w] of Object.entries(translations)) assert.ok(w[k], `${k} in ${L}`);
});

test('a board job the server took back is said once, and not one she gave back herself', () => {
  const rows = [{ id: 'a', status: 'pending', origin: 'open' }, { id: 'b', status: 'confirmed', origin: 'open' }, { id: 'c', status: 'pending', origin: 'direct' }];
  assert.deepEqual(heldIds(rows), ['a']);
  assert.deepEqual(heldGone(['a'], []), ['a']);
  assert.deepEqual(heldGone(['a'], [{ id: 'a', status: 'confirmed' }]), [], 'approved');
  assert.deepEqual(heldGone(['a'], [], new Set(['a'])), []);
  // It went back because he approved another for the same hour: no "the time to approve has passed" (24.12.2026).
  const at = (id, status, startTime) => ({ id, status, origin: 'open', bookingDate: '2026-12-28', startTime, hours: 3 });
  const before = heldJobs([at('a', 'pending', '10:00'), at('b', 'pending', '10:00')]);
  assert.deepEqual(heldGone(before, [at('b', 'confirmed', '10:00')]), []);
  assert.deepEqual(heldGone(before, [at('b', 'confirmed', '15:00')]), ['a'], 'another hour: it is said');
  for (const [f, keeps] of [['app/home.tsx', 'held = heldJobs(all);'], ['app/profile.tsx', 'heldRef.current = heldJobs(incomingBks);']]) assert.ok(read(f).includes(keeps), f);
  assert.equal(isBackOnBoard({ open: true, status: 'pending', cleanerId: '' }), true);
  assert.equal(isBackOnBoard({ open: true, status: 'pending', cleanerId: 'p2' }), false);
  assert.equal(isBackOnBoard(null), false);
});

test('the place of the home is asked for in the address\'s own town', () => {
  const known = { 'חריש': { lat: 32.46, lng: 35.05 }, 'רמת גן': { lat: 32.07, lng: 34.82 } };
  assert.deepEqual(homeAsk({ cleanerAddress: 'הרצל 5, קומה 2, רמת גן', city: 'חריש' }, known), { address: 'הרצל 5, רמת גן', town: 'רמת גן', listed: known['רמת גן'], saved: { lat: undefined, lng: undefined } });
  assert.equal(homeAsk({}, known), null);
  assert.match(home, /const ask = homeAsk\(me, CITY_COORDS\);\s*const at = ask && await ownPlace\(\{ \.\.\.ask,/);
});

// ── The bookings the whole app listens to (app/_layout.tsx) ─────────────────

/** `hold`: a window stays on screen until the test presses its button (log.win); else it is pressed at once. */
function global_({ kept = {}, hold = false, unsent = [], now, beat = 0, looks } = {}) {
  const log = { said: [], dropped: [], alerts: [], added: [], removed: [], errors: [], cleanings: [] };
  const phone = store(kept);
  const lists = {};
  let signed;
  const auth = { currentUser: { uid: 'p1' } };
  const timers = [];
  const leave = run(cut(layout, 'let unsubClient: (() => void) | undefined;', 'return () => { offGranted(); backInFront.remove(); unsubAuth(); unsubClient?.(); unsubCleaner?.(); };', 'the bookings'), {
    auth, db: {}, SecureStore: phone, logError: (w, e) => log.errors.push([w, String(e?.message ?? e)]), trNow: say, listAnswer, shapeJob, ...missed,
    cancelReadReport: (ids) => missed.cancelReadReport(ids, now ? new Date(now) : undefined), notify: async (e) => { log.said.push(e); },
    Alert: { alert: (title, body, buttons, options) => { log.alerts.push([title, body]); log.win = { press: buttons[0].onPress, lost: options.onDismiss }; if (!hold) buttons[0].onPress(); } }, formatCancelDate: (x) => x,
    // `looks`: when the app has been in front of her for a second with a window open (lib/inFront); not at all, without it.
    alertQueue: (show, _back, _beat, watch) => alertQueue(show, 5, beat, watch), whenInFront: (fn, ms) => { assert.equal(ms, missed.CANCEL_SEEN_MS); return looks ? looks(fn) : () => {}; },
    AppState: { addEventListener: () => ({ remove: () => {} }) }, neverSent: async () => unsent, dropUnsent: async (id) => { log.dropped.push(id); },
    setTimeout: (fn) => { timers.push(fn); return timers.length; }, clearTimeout: () => {},
    onAuthStateChanged: (_a, fn) => { signed = fn; return () => {}; }, onCalendarGranted: () => () => {},
    collection: () => 'bookings', where: (f) => f, query: (_c, f) => f, onSnapshot: (field, opts, ok) => { assert.deepEqual(opts, { includeMetadataChanges: true }); lists[field] = ok; return () => {}; },
    addBookingToCalendar: async (b) => { log.added.push(b.id); return 'added'; }, removeBookingFromCalendar: async (id, b, o) => { log.removed.push([id, o.sweep, b.cancelledFrom]); },
    fetchDetailsWhenReadable: async () => ({}), followDayBefore: async () => {}, dropDayBefore: async () => {}, calendarSyncMessage: () => '', hasWarnedCalendar: async () => false, markCalendarWarned: async () => {}, tidyCalendar: async () => {}, tellBlocks() {}, tellCleanings: (uid, rows) => { log.cleanings.push([uid, rows.map((b) => b.id)]); },
  });
  signed(auth.currentUser);
  return { log, phone, auth, leave, signed, her: async (s) => { lists.cleanerId(s); await later(); }, client: async (s) => { lists.clientUid(s); await later(); }, tick: () => { timers.splice(0).forEach((fn) => fn()); } };
}
const off = (id, over = {}) => ({ id, status: 'cancelled', cancelledBy: 'client', clientUid: 'c1', clientName: 'דנה', cleanerId: 'p1', bookingDate: day(2), startTime: '10:00', hours: 2, cancelledAt: '2026-12-20', address: 'x', ...over });

test('a client\'s bookings go to the note of his chats: on the word of the server alone, and his own (lib/useCleaningsWith)', async () => {
  const g = global_();
  const mine = [{ id: 'a', clientUid: 'p1', cleanerId: 'x', status: 'confirmed', bookingDate: '2027-01-09' }];
  await g.client(snap(mine, { cache: true }));
  assert.deepEqual(g.log.cleanings, [], 'the phone\'s own copy is no answer');
  await g.client(snap(mine));
  await g.her(snap([{ id: 'b', clientUid: 'y', cleanerId: 'p1', status: 'confirmed', bookingDate: '2027-01-09' }]));
  assert.deepEqual(g.log.cleanings, [['p1', ['a']]], 'not those she has to do');
  g.leave();
});

test('opened with no reception: nothing is announced or swept from the phone\'s copy, nor when the connection is back', async () => {
  const g = global_({ kept: { [missed.cancelSeenKey('p1')]: JSON.stringify(['old1', 'old2']) } });
  await g.her(snap([], { cache: true }));
  assert.deepEqual([g.log.alerts, g.log.removed], [[], []]);
  await g.her(snap([off('old1', { bookingDate: '2026-01-05' }), off('old2')]));
  assert.deepEqual(g.log.alerts, [], 'months of old cancellations, told already or long past');
  assert.deepEqual(g.log.removed.map((r) => r[1]), [false, false], 'no slot is swept for history');
  // Called off while the app is open: told, swept, once.
  await g.her(snap([off('old1'), off('old2'), off('new', { cancelledFrom: 'confirmed' })]));
  assert.equal(g.log.alerts.length, 1);
  assert.equal(g.log.alerts[0][0], he.clientCancelledTitle);
  assert.deepEqual(g.log.removed.at(-1), ['new', true, 'confirmed']);
  await g.her(snap([off('old1'), off('old2'), off('new')], { changed: 0 }));
  await g.her(snap([off('old1'), off('old2'), off('new')]));
  assert.equal(g.log.alerts.length, 1);
  assert.ok(JSON.parse(g.phone.kept[missed.cancelSeenKey('p1')]).includes('new'), 'and is not told again at the next opening');
  assert.deepEqual(g.log.errors, []);
});

test('called off while her app was closed, its hour still ahead: told on opening, once on this phone', async () => {
  const key = missed.cancelSeenKey('p1');
  const rows = [off('m1'), off('past', { bookingDate: day(-3) }), off('mine', { cancelledBy: 'cleaner' })];
  const g = global_({ kept: { [key]: '[]' } });
  await g.her(snap(rows));
  assert.equal(g.log.alerts.length, 1);
  assert.match(g.log.alerts[0][1], new RegExp(`דנה[\\s\\S]*${day(2)} 10:00`));
  const again = global_({ kept: g.phone.kept });
  await again.her(snap(rows));
  assert.deepEqual(again.log.alerts, []);
  // The first run after the update: nothing is known of what was told, and nothing is.
  const fresh = global_();
  await fresh.her(snap(rows));
  assert.deepEqual(fresh.log.alerts, []);
  assert.ok(fresh.phone.kept[key]);
});

test('a cancellation read at night: the server is told once its window was closed, of what it named alone, and by day as well', async () => {
  // "If one side came in at night or on a Saturday and saw it was called off, there is no need to send the push."
  // By day too: what waits for her next shift waits by day as well.
  const kept = { [missed.cancelSeenKey('p1')]: '[]' };
  const rows = [1, 2, 3, 4, 5].map((n) => off(`m${n}`, { bookingDate: day(n), clientUid: `c${n}` }));
  const one = (...ids) => ({ event: 'cancel_seen', bookingId: ids[0], ids });
  for (const now of ['2027-01-05T20:30:00Z', '2027-01-09T10:00:00Z', '2027-01-05T10:00:00Z']) {
    const g = global_({ kept: { ...kept }, hold: true, now });
    await g.her(snap(rows));
    assert.deepEqual(g.log.said, [], 'on the screen, not yet read');
    g.log.win.press(); await later();
    assert.deepEqual(g.log.said, [one('m1')], now);
    g.log.win.lost(); await later();
    assert.equal(g.log.said.length, 1, 'taken off the screen by another window');
    // The line that says how many more there are names none of them.
    const all = global_({ kept: { ...kept }, now });
    await all.her(snap(rows));
    assert.equal(all.log.alerts.at(-1)[1], say('cancelledMoreToo', { n: 2 }));
    assert.deepEqual(all.log.said, [one('m1'), one('m2'), one('m3')], now);
    const series = global_({ kept: { ...kept }, now });
    await series.her(snap([off('v1', { seriesCancel: 'k' }), off('v2', { seriesCancel: 'k', bookingDate: day(9) })]));
    assert.deepEqual(series.log.said, [one('v1', 'v2')], now);
  }
});

test('the window of a cancellation is open before her: the server is told, though she presses nothing; of the one on screen alone, and not once it is gone', async () => {
  // Ofek, 2.1.2027: no button "I saw it" — "just notice that he came in and opened the message".
  const rows = [1, 2, 3, 4, 5].map((n) => off(`m${n}`, { bookingDate: day(n), clientUid: `c${n}` }));
  const watch = [];
  const looks = (fn) => { const w = { fn, on: true }; watch.push(w); return () => { w.on = false; }; };
  const g = global_({ kept: { [missed.cancelSeenKey('p1')]: '[]' }, hold: true, looks });
  await g.her(snap(rows));
  const ids = () => g.log.said.map((e) => e.ids.join());
  assert.deepEqual([g.log.alerts.length, watch.length, ids()], [1, 1, []], 'open, and not for a second yet');
  watch[0].fn();
  assert.deepEqual([ids(), JSON.parse(g.phone.kept[missed.cancelSeenKey('p1')])], [['m1'], []], 'on this phone it comes back until she closes it');
  g.log.win.press(); await later();
  assert.deepEqual([ids(), watch.map((w) => w.on)], [['m1', 'm1'], [false, true]], 'said as it is closed as well; the next one is watched');
  // Another window took it off the screen: it is not before her, and when it is back it is watched anew.
  g.log.win.lost();
  assert.equal(watch[1].on, false);
  await new Promise((r) => setTimeout(r, 15));
  assert.deepEqual([watch.length, watch[2].on], [3, true]);
  watch[2].fn();
  assert.deepEqual(ids(), ['m1', 'm1', 'm2']);
  for (let n = 0; n < 2; n++) { g.log.win.press(); await later(); }
  // "…and two more" names none of them.
  assert.equal(g.log.alerts.at(-1)[1], say('cancelledMoreToo', { n: 2 }));
  watch.at(-1).fn?.();
  assert.deepEqual([...new Set(ids())], ['m1', 'm2', 'm3']);
  // Another account came in meanwhile: nothing is said in its name.
  const other = global_({ kept: { [missed.cancelSeenKey('p1')]: '[]' }, hold: true, looks });
  await other.her(snap([rows[0]]));
  other.auth.currentUser = { uid: 'p2' };
  watch.at(-1).fn();
  assert.deepEqual(other.log.said, []);
});

test('the app in front for a second, and not less: in the background it is before nobody', async () => {
  const phone = { currentState: 'active', heard: new Set(), addEventListener: (_e, fn) => { phone.heard.add(fn); return { remove: () => phone.heard.delete(fn) }; } };
  const go = (s) => { phone.currentState = s; [...phone.heard].forEach((f) => f(s)); };
  const { whenInFront } = loadLib('lib/inFront.ts', { 'react-native': { AppState: phone } });
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  let n = 0;
  const count = () => { n += 1; };
  whenInFront(count, 30);
  assert.equal(n, 0);
  await wait(50);
  assert.deepEqual([n, phone.heard.size], [1, 0], 'once, and it listens no more');
  go('background');
  whenInFront(count, 30);
  await wait(50);
  assert.equal(n, 1, 'behind');
  go('active'); await wait(10); go('inactive'); await wait(40);
  assert.equal(n, 1, 'passed by');
  go('active'); await wait(50);
  assert.deepEqual([n, phone.heard.size], [2, 0]);
  const stop = whenInFront(count, 30);
  stop(); await wait(50);
  assert.deepEqual([n, phone.heard.size], [2, 0], 'its window was closed');
});

test('a client has the window of a cancellation before him: the server is told of it, of each visit, and anew when it says that the job went out again', () => {
  const src = cut(home, "  const cancelledUp = windowUp === 'cancelled'", '}, [cancelledUp, cancelledSaysBack]);', 'the window of a cancellation');
  const R = miniReact();
  const said = [], watch = [];
  const draw = (o) => R.flush(() => run(src, { ...R.hooks, useEffect: R.hooks.useEffect, windowUp: null, cancelledPopup: null, cancelledBack: false, seriesBack: false, cancelReadReport: missed.cancelReadReport, CANCEL_SEEN_MS: missed.CANCEL_SEEN_MS,
    notify: async (e) => { said.push(e.ids.join()); }, whenInFront: (fn, ms) => { assert.equal(ms, 1000); const w = { fn, on: true }; watch.push(w); return () => { w.on = false; }; }, ...o }));
  const one = { id: 'b1' };
  draw({ cancelledPopup: one });
  draw({ cancelledPopup: one, windowUp: 'review' });
  assert.equal(watch.length, 0, 'it waits for its turn: not on screen');
  draw({ cancelledPopup: one, windowUp: 'cancelled' });
  draw({ cancelledPopup: { ...one }, windowUp: 'cancelled' });
  assert.equal(watch.length, 1);
  watch[0].fn();
  assert.deepEqual(said, ['b1']);
  draw({ cancelledPopup: one, windowUp: 'cancelled', cancelledBack: true });
  assert.deepEqual(watch.map((w) => w.on), [false, true]);
  watch[1].fn();
  assert.deepEqual(said, ['b1', 'b1'], 'it says more now');
  draw({ cancelledPopup: null, windowUp: null });
  assert.equal(watch[1].on, false);
  draw({ cancelledPopup: { id: 'series:k', seriesGroup: [{ id: 'v1' }, { id: 'v2' }] }, windowUp: 'cancelled' });
  watch[2].fn();
  assert.deepEqual(said, ['b1', 'b1', 'v1,v2']);
  // Its turn is not enough: the phone says it is on the screen (useWindowQueue).
  assert.match(home, /up: shown !== null && onScreen === shown \? shown : null/);
});

test('a client read of a cancellation: the server is told by whichever button closed the window, of a regular cleaning each visit', async () => {
  const src = [cut(home, 'const readCancelled = (ids: any[]) => {', '\n  };\n', 'read'), cut(home, 'const closeCancelledPopup = () => {', '\n  };\n', 'closing it'),
    cut(home, 'const repostSeriesGroup = async (g: any) => {', '\n  };\n', 'the visits again'), cut(home, 'const repostCancelledBooking = async (b: any) => {', '\n  };\n', 'the cleaning again')].join('\n');
  const one = { id: 'b1' };
  const many = { id: 'series:k', seriesGroup: [{ id: 'v1', bookingDate: day(2), startTime: '10:00' }, { id: 'v2', bookingDate: day(9), startTime: '10:00' }] };
  for (const [cancelledPopup, ids, press, got] of [
    [one, ['b1'], 'closeCancelledPopup()'], [many, ['v1', 'v2'], 'closeCancelledPopup()'],
    [one, ['b1'], 'repostCancelledBooking(cancelledPopup)', 'posted'], [one, ['b1'], 'repostCancelledBooking(cancelledPopup)', 'passed'], [many, ['v1', 'v2'], 'repostSeriesGroup(cancelledPopup)', 'posted'],
    // The window stays open: it was not closed by him.
    [one, null, 'repostCancelledBooking(cancelledPopup)', 'server'], [many, null, 'repostSeriesGroup(cancelledPopup)', 'refused'],
  ]) {
    const log = { seen: [], dropped: [], said: [] };
    await run(`${src} return ${press};`, { cancelledPopup, markCancelledSeen: (x) => log.seen.push(x), dropCancelled: (x) => log.dropped.push(x), notify: async (e) => { log.said.push(e); }, cancelReadReport: missed.cancelReadReport,
      reposting: false, setReposting: () => {}, auth: { currentUser: { uid: 'c1' } }, repostJob: async () => got, writeRepost: async () => { if (got === 'refused') throw new Error('no'); return got; }, startDateOf: (v) => new Date(`${v.bookingDate}T10:00:00`), clashingRequests: async () => [], repostCopyId: (x) => x,
      readBookingDetails: async () => ({}), openSameJob: async () => {}, Alert: { alert: () => {} }, clashText: (x) => x, bookingOrigin: () => 'direct', t: {}, logError: (w, e) => { if (got !== 'refused') throw e; }, notSavedText: () => '', trNow: say });
    assert.deepEqual(log, ids ? { seen: [ids], dropped: [cancelledPopup.id], said: [{ event: 'cancel_seen', bookingId: ids[0], ids }] } : { seen: [], dropped: [], said: [] }, `${press} ${got ?? ''}`);
  }
});

test('a double tap on "OK" closes one window and not the next; that one opens a moment later', async () => {
  const g = global_({ kept: { [missed.cancelSeenKey('p1')]: '[]' }, hold: true, beat: 30 });
  await g.her(snap([off('m1', { bookingDate: day(1), clientUid: 'c1' }), off('m2', { bookingDate: day(2), clientUid: 'c2' })]));
  g.log.win.press(); g.log.win.press(); await later();
  assert.deepEqual([g.log.alerts.length, g.log.said.map((x) => x.bookingId)], [1, ['m1']]);
  await new Promise((r) => setTimeout(r, 50));
  assert.equal(g.log.alerts.length, 2);
  assert.deepEqual(g.log.said.map((x) => x.bookingId), ['m1']);
  g.log.win.press(); await later();
  assert.deepEqual(g.log.said.map((x) => x.bookingId), ['m1', 'm2']);
});

test('several called off: one window after the other, and each is told only once its own was closed (Android shows one at a time)', async () => {
  const key = missed.cancelSeenKey('p1');
  const told = (g) => JSON.parse(g.phone.kept[key]);
  const rows = [1, 2, 3, 4].map((n) => off(`m${n}`, { bookingDate: day(n), clientUid: `c${n}` }));
  const g = global_({ kept: { [key]: '["old"]' }, hold: true });
  await g.her(snap(rows));
  assert.equal(g.log.alerts.length, 1, 'the others wait: a second one took the first off the screen');
  assert.match(g.log.alerts[0][1], new RegExp(day(1)), 'the soonest first');
  assert.deepEqual(told(g), ['old']);
  g.log.win.press(); await later();
  assert.deepEqual([g.log.alerts.length, told(g)], [2, ['old', 'm1']]);
  // Another window took it away before it was read: it comes back.
  g.log.win.lost(); await later();
  assert.deepEqual([g.log.alerts.length, told(g)], [2, ['old', 'm1']]);
  await new Promise((r) => setTimeout(r, 15));
  assert.match(g.log.alerts[2][1], new RegExp(day(2)));
  g.log.win.press(); await later();
  // The app is closed under the third: it is the first thing said next time.
  const again = global_({ kept: g.phone.kept });
  await again.her(snap(rows));
  assert.deepEqual(again.log.alerts.map((a) => a[1]).map((b) => b.includes(day(3)) ? 3 : b.includes(day(4)) ? 4 : 0), [3, 4]);
  assert.deepEqual(told(again).filter((x) => x !== 'old').sort(), ['m1', 'm2', 'm3', 'm4']);
  // The line with how many more there are is the last.
  const five = global_({ kept: { [key]: '[]' } });
  await five.her(snap([...rows, off('m5', { bookingDate: day(5), clientUid: 'c5' })]));
  assert.equal(five.log.alerts.at(-1)[1], say('cancelledMoreToo', { n: 2 }));
  assert.deepEqual(told(five).sort(), ['m1', 'm2', 'm3', 'm4', 'm5']);
});

test('a booking that never left the phone is told at the next opening, and dropped once read', async () => {
  const g = global_({ hold: true, unsent: [{ id: 'b1', path: 'bookings', name: 'שרה', date: '2027-01-05', time: '10:00' }, { id: 'j1', path: 'bookings', name: '', date: '2027-01-06', time: '08:00' }] });
  await later();
  assert.deepEqual(g.log.alerts, [['', say('bookNeverSent', { name: 'שרה', date: '2027-01-05', time: '10:00' })]]);
  assert.deepEqual(g.log.dropped, []);
  g.log.win.press(); await later();
  assert.deepEqual(g.log.alerts[1], ['', say('postNeverSent', { date: '2027-01-06', time: '08:00' })]);
  assert.deepEqual(g.log.dropped, ['b1']);
});

test('a push about one booking opens the profile with the name the profile reads', () => {
  const sent = Object.keys(bookingRoute({ type: 'booking_no_answer', bookingId: 'b1' }).params);
  assert.deepEqual(sent.sort(), ['openBookingId', 'section']);
  const reads = read('app/profile.tsx').match(/const \{([^}]*)\} = useLocalSearchParams/)[1].split(',').map((x) => x.trim());
  for (const name of sent) assert.ok(reads.includes(name), name);
});

test('visits of a regular cleaning called off together are one window; by the management, it says so', async () => {
  const visits = [1, 2, 3].map((n) => off(`v${n}`, { bookingDate: day(n + 1), seriesCancel: 'k1', seriesCancelAll: true }));
  const g = global_({ kept: { [missed.cancelSeenKey('p1')]: '[]' } });
  await g.her(snap(visits));
  assert.equal(g.log.alerts.length, 1);
  assert.equal(g.log.alerts[0][0], say('serNGone', { n: 3 }));
  const live = global_({ kept: { [missed.cancelSeenKey('p1')]: '[]' } });
  await live.her(snap([]));
  await live.her(snap(visits.map((v) => ({ ...v, cancelledBy: 'admin' }))));
  live.tick();
  assert.equal(live.log.alerts.length, 1);
  assert.ok(live.log.alerts[0][1].startsWith(say('cancelledByMgmt', { name: ' — דנה' })));
  await live.her(snap([off('a1', { cancelledBy: 'admin' })]));
  assert.ok(live.log.alerts[1][1].startsWith(say('cancelledByMgmt', { name: ' — דנה' })));
  assert.ok(!live.log.alerts[1][1].includes('הלקוח ביטל'));
});

// ── The client's own list, on the home screen ───────────────────────────────

function clientHome({ kept = {}, held = [] } = {}) {
  const log = { raised: [], confirmed: [], seen: [], open: [] };
  // What each window of his is given: the documents as they reach it.
  const given = { held };
  let answer;
  const ref = (v) => ({ current: v });
  const nothing = () => {};
  const popup = (list) => (x) => { const v = typeof x === 'function' ? x(null) : x; if (v) { list.push(v.id); given.confirmed = v; } };
  run(`${cut(home, 'const SEEN_CANCELLED_KEY = `seen_cancelled_${uid}`;', "logError('home:clientBookings', err);\n    });", 'the client\'s bookings')}`, {
    uid: 'c1', SecureStore: store(kept), db: {}, collection: () => 'b', where: () => 'w', query: () => 'q', listAnswer, logError: assert.fail,
    onSnapshot: (_q, opts, ok) => { assert.deepEqual(opts, { includeMetadataChanges: true }); answer = ok; return nothing; },
    clientDocsRef: given.ref = ref([]), seenConfirmedRef: ref(new Set()), seenCancelledRef: ref(new Set()), confirmedQueueRef: ref([]), cancelledStillNewsRef: ref(null),
    setCancelledWins: nothing, cancelledOnClient: () => [], setClientDocs: (l) => { given.docs = l; }, shapeJob, startDateOf: bookingSlot.startDateOf, setMyOpenJobs: (l) => log.open.push(l.length), setExtensionAsks: (l) => { given.asks = l; }, pendingExtension: (b) => b.extRequest ?? null,
    setMyBookings: (f) => { given.held = f(given.held); }, detailsOf: () => ({}), setBoardBack: nothing, wasAnnounced: () => false, setConfirmedPopup: popup(log.confirmed), raiseCancelled: (b) => { log.raised.push(b.id); given.raised = b; }, markCancelledSeen: (ids) => log.seen.push(...ids),
  });
  return { log, given, async hears(s) { answer(s); await later(); } };
}
const gone = (id, over = {}) => off(id, { cancelledBy: 'cleaner', clientUid: 'c1', ...over });

test('the client, opened with no reception: his old approvals and cancellations are not announced when it is back', async () => {
  const kept = { seen_cancelled_c1: JSON.stringify(['told']) };
  const rows = [gone('told'), gone('long', { bookingDate: '2026-01-05' }), { id: 'ok', status: 'confirmed', bookingDate: day(3), startTime: '09:00' }];
  const c = clientHome({ kept });
  await c.hears(snap([], { cache: true }));
  await c.hears(snap(rows));
  assert.deepEqual([c.log.raised, c.log.confirmed], [[], []]);
  await c.hears(snap(rows, { changed: 0 }));
  // …while what does happen from then on is.
  await c.hears(snap([...rows, gone('now', { startTime: '15:00' }), { id: 'yes', status: 'confirmed', bookingDate: day(4), startTime: '09:00' }]));
  assert.deepEqual([c.log.raised, c.log.confirmed], [['now'], ['yes']]);
  // The phone's own copy, not empty: drawn, and nothing said of it.
  const d = clientHome({ kept });
  await d.hears(snap([gone('x', { startTime: '15:00' }), { id: 'o', open: true, status: 'pending', bookingDate: day(2), startTime: '08:00' }], { cache: true }));
  assert.deepEqual([d.log.open, d.log.raised], [[1], []]);
});

test('a provider with no name: the Hebrew word stored for it reaches no window of the client\'s, and does not come back over his list', async () => {
  const none = { cleanerId: 'p1', cleanerName: 'נותן שירות', clientUid: 'c1' };
  const c = clientHome({ held: [{ id: 'yes', cleanerName: '' }] });
  await c.hears(snap([]));
  await c.hears(snap([
    { id: 'yes', ...none, status: 'confirmed', bookingDate: day(4), startTime: '09:00', extRequest: { hours: 1 } },
    gone('now', { ...none, startTime: '15:00' }),
  ]));
  const { confirmed, raised, docs, asks, held, ref } = c.given;
  assert.deepEqual([confirmed.id, raised.id, docs.length, asks.length, held.length, ref.current.length], ['yes', 'now', 2, 1, 1, 2]);
  for (const b of [confirmed, raised, ...docs, ...asks, ...held, ...ref.current]) assert.equal(b.cleanerName, '', b.id);
  // Missed while the app was closed: the same window, from the first answer.
  const d = clientHome({ kept: { seen_cancelled_c1: '[]' } });
  await d.hears(snap([gone('m', none)]));
  assert.equal(d.given.raised.cleanerName, '');
});

test('a cancellation by the management is told to the client as well: live, or missed while the app was closed', async () => {
  const c = clientHome();
  await c.hears(snap([gone('m', { cancelledBy: 'admin' }), gone('own', { cancelledBy: 'client', startTime: '12:00' })]));
  assert.deepEqual(c.log.raised, ['m']);
  await c.hears(snap([gone('m', { cancelledBy: 'admin' }), gone('n', { cancelledBy: 'admin', startTime: '17:00' })]));
  assert.deepEqual(c.log.raised, ['m', 'n']);
});

test('the window of a cancellation: whose it was, and what can still be done', () => {
  const words = (b, kind, { back = false, blocked = false } = {}) => run(`${cut(home, 'const cancelledByAdmin = cancelledPopup?.cancelledBy', '\n  })();', 'the window\'s words')}
    return { admin: cancelledByAdmin, title: cancelledAdminTitle, sub: cancelledSub, bookOther };`, {
    cancelledPopup: b, cancelledKind: kind, cancelledBack: back, blocked, canRepost, declinedByCleaner, t: he, trNow: say,
  });
  const direct = gone('d', { origin: 'direct', cleanerName: 'שרה', cancelledBy: 'admin' });
  const a = words(direct, 'replace');
  assert.deepEqual([a.admin, a.title, a.sub, a.bookOther], [true, say('cancelledByMgmt', { name: ' — שרה' }), he.replaceExplain, false]);
  const urgent = gone('u', { origin: 'urgent', urgentRequestId: 'r', cancelledBy: 'admin' });
  assert.equal(bookingOrigin(urgent), 'urgent');
  assert.deepEqual([words(urgent, 'plain').sub, words(urgent, 'plain').bookOther], ['', true]);
  assert.equal(words(urgent, 'reposted', { back: true }).bookOther, false, 'it is out again');
  // To an account that is blocked: nothing to post or to book (24.12.2026).
  assert.deepEqual([words(direct, 'replace', { blocked: true }).sub, words(urgent, 'plain', { blocked: true }).bookOther], ['', false]);
  const hers = words({ ...direct, cancelledBy: 'cleaner' }, 'replace');
  assert.deepEqual([hers.admin, hers.sub, hers.bookOther], [false, he.bookingCancelledPopupReplace, false]);
  // An urgent request out again: said as that, and its waiting card is a press away.
  assert.match(home, /\{cancelledUrgentOut \? trNow\('urgentBackOut'\) : /);
  assert.match(home, /onPress=\{\(\) => \{ closeCancelledPopup\(\); setUrgentAsk\(\{ at: Date\.now\(\), id: cancelledReqId, read: false \}\); \}\}>\s*<T [^\n]*\{trNow\('urgentMyRequest'\)\}/);
});

// ── The phone's calendar ────────────────────────────────────────────────────

function calendar(kept = {}) {
  const events = new Map();
  let n = 0;
  const phone = store(kept);
  const lib = loadLib('lib/calendarSync.ts', {
    'expo-calendar/legacy': {
      EntityTypes: { EVENT: 'event' }, getCalendarPermissionsAsync: async () => ({ status: 'granted' }), getCalendarsAsync: async () => [{ id: 'c', allowsModifications: true, isPrimary: true }],
      getDefaultCalendarAsync: async () => ({ id: 'c' }), createEventAsync: async (_c, e) => { const id = `e${++n}`; events.set(id, { id, ...e }); return id; },
      getEventAsync: async (id) => { if (!events.has(id)) throw new Error(`Event with id ${id} could not be found`); return events.get(id); },
      deleteEventAsync: async (id) => { if (!events.delete(id)) throw new Error('none'); }, updateEventAsync: async (id, e) => { events.set(id, { ...events.get(id), ...e }); },
      getEventsAsync: async (_ids, s, e) => [...events.values()].filter((x) => +x.startDate < +e && +x.endDate > +s),
    },
    'expo-secure-store': phone, 'react-native': { Alert: {}, AppState: {}, Linking: {}, Platform: { OS: 'android' } }, react: { useEffect() {}, useState: () => [] },
    './logError': { logError: () => {} }, './firebase': { auth: { currentUser: { uid: 'p1' } } }, './bookingSlot': bookingSlot, './bookingDetails': { fetchDetailsWhenReadable: async () => ({}) },
    './trNow': { trNow: say, trLang: () => 'he' }, './translations': { __esModule: true, default: translations }, './jobUtils': { stripEmoji: (x) => x },
  });
  return { events, phone, lib };
}
const agreed = (id, over = {}) => ({ id, status: 'confirmed', bookingDate: day(2), startTime: '10:00', hours: 2, clientName: id, address: 'x', ...over });

test('two asked for the same hour: turning the second down leaves the approved one\'s event in the calendar', async () => {
  const c = calendar();
  assert.equal(await c.lib.addBookingToCalendar(agreed('b1'), { role: 'cleaner' }), 'added');
  assert.equal(c.events.size, 1);
  await c.lib.removeBookingFromCalendar('b2', agreed('b2', { status: 'cancelled', cancelledFrom: 'pending' }), { sweep: true });
  assert.equal(c.events.size, 1, 'a request nobody approved had no event to sweep');
  // An older build wrote no cancelledFrom: the event is still known as another booking's.
  await c.lib.removeBookingFromCalendar('b2', agreed('b2', { status: 'cancelled' }), { sweep: true });
  assert.equal(c.events.size, 1);
  // What the sweep is for: a second copy of the same booking's event.
  c.events.set('dup', { id: 'dup', notes: 'A&M Clean', startDate: bookingSlot.startDateOf(agreed('b1')), endDate: bookingSlot.endDateOf(agreed('b1')) });
  await c.lib.removeBookingFromCalendar('b1', agreed('b1', { status: 'cancelled', cancelledFrom: 'confirmed' }), { sweep: true });
  assert.equal(c.events.size, 0);
});

test('an event that was swept away is written again, once; one deleted by hand after that stays deleted', async () => {
  const first = calendar();
  await first.lib.addBookingToCalendar(agreed('b1'), { role: 'cleaner' });
  first.events.clear();
  const next = calendar(first.phone.kept);
  assert.equal(await next.lib.addBookingToCalendar(agreed('b1'), { role: 'cleaner' }), 'added');
  assert.equal(next.events.size, 1);
  assert.equal(await next.lib.addBookingToCalendar(agreed('b1'), { role: 'cleaner' }), 'already-synced');
  const last = calendar(next.phone.kept);
  assert.equal(await last.lib.addBookingToCalendar(agreed('b1'), { role: 'cleaner' }), 'already-synced');
  assert.equal(last.events.size, 0);
});

// ── The saved addresses ─────────────────────────────────────────────────────

function addresses({ priv, pub = {}, cache = false, commit = async () => {} } = {}) {
  const writes = [];
  const file = (d) => ({ exists: () => !!d, data: () => d, metadata: { fromCache: cache } });
  const lib = loadLib('lib/savedAddresses.ts', {
    'firebase/firestore': {
      deleteField: () => 'gone', doc: () => 'users/c1', getDoc: async (r) => { if (cache === 'fails') throw new Error('offline'); return file(r === 'priv' ? priv : pub); },
      writeBatch: () => { const w = []; return { set: (r, d) => w.push([r, d]), update: (r, d) => w.push([r, d]), commit: () => { writes.push(w); return commit(); } }; },
    },
    'expo-secure-store': store(), './firebase': { auth: { currentUser: { uid: 'c1' } }, db: {} }, './logError': { logError: () => {} }, './privateProfile': { privateProfileRef: () => 'priv', forgetOrderAddress: () => ({ orderAddress: 'gone' }) }, './orderMemory': orderMemory,
    './addressLine': addressLine, './jobUtils': jobUtils, './rebookList': rebookList, './profileFields': profileFields, './within': within, './statusChange': { SAVE_WAIT_MS: 20 },
  });
  return { lib, writes, saved: () => writes.at(-1)?.find(([r]) => r === 'priv')?.[1].savedAddresses.map((a) => a.address) };
}
const five = [1, 2, 3, 4, 5].map((n) => ({ id: `a${n}`, address: `הרצל ${n}, חריש`, city: 'חריש', street: `הרצל ${n}`, floor: '', apt: '', isPrivate: true, isPrimary: n === 1, lastUsed: '2026-01-01' }));

test('the saved list could not be read: nothing is written over it, and it is said', async () => {
  for (const cache of [true, 'fails']) {
    const a = addresses({ priv: undefined, pub: undefined, cache });
    assert.equal(await a.lib.upsertAddress('סוקולוב 9, רמת גן'), false);
    assert.equal(await a.lib.upsertStructuredAddress({ ...five[0], address: 'חדש' }), false);
    assert.equal(await a.lib.setPrimaryAddress('a2'), false);
    assert.equal(await a.lib.deleteAddressById('a2'), false);
    assert.deepEqual(a.writes, []);
  }
});

test('read: one more is added to the list that is there; a save with no answer says so', async () => {
  const a = addresses({ priv: { savedAddresses: five.slice(0, 3) } });
  assert.equal(await a.lib.upsertAddress('סוקולוב 9, רמת גן'), true);
  assert.deepEqual(a.saved(), ['סוקולוב 9, רמת גן', ...five.slice(0, 3).map((x) => x.address)]);
  assert.equal(await a.lib.deleteAddressById('a2'), true);
  assert.deepEqual(a.saved(), [five[0].address, five[2].address]);
  const slow = addresses({ priv: { savedAddresses: five }, commit: () => new Promise(() => {}) });
  assert.equal(await slow.lib.deleteAddressById('a1'), false);
});

// ── The booking form and the chat, as they are written ──────────────────────

test('nobody is written to who is not there: a sample provider answers with the sentence, and no reply is made up', async () => {
  const messages = read('app/messages.tsx');
  const { isDemoId } = await import('../.tsbuild/chatName.mjs');
  assert.deepEqual(['bot_0', 'bot-12', '7', 'aB3dEfGhIjKlMnOpQrStUvWxYz12', '', undefined].map(isDemoId), [true, true, true, false, false, false]);
  // Home: every way into a chat goes through one function.
  const log = { said: [], opened: [] };
  const openChat = run(`${cut(home, '  const openChat = ', '\n  };\n', 'the way into a chat')} return openChat;`, { isDemoId, t: he, Alert: { alert: (_t, m) => log.said.push(m) }, setChatWith: (c) => log.opened.push(c.id) });
  openChat({ id: 'bot_3' }); openChat({ id: 'aB3dEfGhIjKlMnOpQrStUvWxYz12' });
  assert.deepEqual(log, { said: [he.errBotChat], opened: ['aB3dEfGhIjKlMnOpQrStUvWxYz12'] });
  const opens = [...home.matchAll(/setChatWith\(?(\w*)/g)].map((m) => m[1]);
  assert.deepEqual(opens.filter((x) => x !== 'null').sort(), ['', 'c'], 'the state itself, and inside openChat');
  assert.doesNotMatch(home, /isAutoReply: true/);
  // The conversations screen, over an old thread with one: all three ways to send ask first.
  assert.match(messages, /if \(!text\.trim\(\) \|\| !chatId \|\| isSample\(\)\) return;/);
  assert.match(messages, /const sendImage = async \(\) => \{\n    if \(isSample\(\)\) return;/);
  assert.match(messages, /const sendVoice = async \(audioBase64: string\) => \{\n    if \(!chatId \|\| isSample\(\)\) return;/);
  const sample = (otherUid) => { const said = []; return [run(`${cut(messages, '  const isSample = ', '\n  };\n', 'is it a sample')} return isSample();`, { isDemoId, otherUid, t: he, Alert: { alert: (_t, m) => said.push(m) } }), said]; };
  assert.deepEqual([sample('bot_3'), sample('aB3dEfGhIjKlMnOpQrStUvWxYz12')], [[true, [he.errBotChat]], [false, []]]);
});

test('a booking that has not left the phone does not say "sent"', () => {
  const book = home.slice(home.indexOf('const handleBook = async () => {'), home.indexOf('const handleBook = async () => {') + 30000);
  // Closed while it goes out and another provider's form opened: the button answers from the first second.
  const lock = cut(book, 'if (bookingLock.current || saving) {', '\n    }\n', 'the lock');
  const pressed = (state) => { const said = []; run(lock, { bookingLock: { current: true }, saving: false, unsentRef: { current: state }, trNow: (k) => k, Alert: { alert: (_t, m) => said.push(m) } }); return said; };
  assert.deepEqual([pressed(''), pressed('going'), pressed('slow')], [[], ['bookStillSending'], ['bookNoNet']]);
  assert.match(book, /withSlowNotice\(SAVE_WAIT_MS, /);
  // No price, or no service at all (24.12.2026): said, and said before "choose a service".
  const cant = cut(book, 'if (noServices || noPrice)', ';\n', 'nothing to book');
  assert.ok(book.indexOf(cant) < book.indexOf('selectServiceTypeMulti'));
  const why = (noServices, noPrice) => { const said = []; run(cant, { noServices, noPrice, trNow: (k) => k, Alert: { alert: (_t, m) => said.push(m) } }); return said; };
  assert.deepEqual([why(true, false), why(true, true), why(false, true), why(false, false)], [['noServiceCantBook'], ['noServiceCantBook'], ['noPriceCantBook'], []]);
  assert.match(home, /const noServices = !!cleaner && !\(cleaner\.types\?\.length > 0\);/);
  assert.match(home, /\{\(noServices \|\| \(noPrice && !noService\)\) && \(\s*<T [^>]+>\s*\{trNow\(noServices \? 'noServiceCantBook' : 'noPriceCantBook'\)\}/);
  assert.match(home, /trNow\('urgentSending'\)/);
});

/** What the server has of his at these hours, when it is asked again. */
const SERVER = { bookings: [], urgentRequests: [], says: null, asked: 0 };
const clashOwn = await clashLib({
  collection: (_d, c) => c, where: (...w) => w, query: (c, ...w) => ({ c, w }), getDocs: async () => assert.fail('not from the phone\'s own memory'),
  getDocsFromServer: async ({ c, w }) => {
    SERVER.asked += 1;
    if (SERVER.says) throw Object.assign(new Error('x'), { code: SERVER.says });
    return { docs: SERVER[c].filter((r) => w.every(([f, op, v]) => fits(r[f], op, v))).map((r) => ({ id: r.id, data: () => r })) };
  },
});
const { clashText, HoursHeldError, OffElsewhereError, postComesOff, PostStaysError, sendInPlaceOf } = clashOwn;
/** The send itself, run as it is: `go` answers for the server. */
function sending({ wait = 15, insteadOf = [], insteadOfPost = '', reqs = {}, line = () => {}, startsIn = 86400000 } = {}) {
  const log = { kept: [], docs: { ...reqs }, tries: 0, removed: [], screen: [], alerts: [], created: [], notified: [], listening: 0 };
  let ok, bad;
  const server = new Promise((a, b) => { ok = a; bad = b; });
  const set = (k) => (v) => { log[k] = v; log.screen.push(`${k}:${typeof v === 'object' ? !!v : v}`); };
  const ref = (v) => ({ current: v });
  const env = {
    cleaner: { id: 'p1', name: 'שרה' }, startHour: 10, bookingDate: new Date(2027, 0, 5), LOCALE_MAP: {}, lang: 'he', hours: 3, total: 240, address: 'הרצל 5, חריש', placeForCleaner: 'חריש',
    busyFieldsOf, payment: 'cash', addrPrivate: true, addrStreet: 'הרצל 5', addrFloor: '', addrApt: '', addrCity: 'חריש', recurring: 'none', serviceTypes: ['a'], rooms: 3, effectivePrice: 80, t: he, isRecurring,
    insteadOf, insteadOfPost, clashText, HoursHeldError, OffElsewhereError, postComesOff, PostStaysError, sendInPlaceOf, trNow: (k) => k, localDateStr: '2027-01-05', selectedDateTime: new Date(Date.now() + startsIn), whyNotSaved: statusChange.whyNotSaved, notSavedText: statusChange.notSavedText,
    goneIfRefused: run(`${cut(home, 'function goneIfRefused(', '\n}\n', 'not there')} return goneIfRefused;`, {}), removeUrgentRequest: async (id) => { log.removed.push(id); },
    setTimeout: (fn, ms) => setTimeout(fn, ms === 5000 ? 5 : ms),
    // The rules answer "denied" for a document that is not there. `line(n)`: what becomes of try `n` once it is saved, or before it ('no' — it never left).
    runTransaction: async (_d, fn) => {
      const is = line(log.tries += 1);
      const off = () => Object.assign(new Error('x'), { code: 'unavailable' });
      if (is === 'no') throw off();
      if (is === 'refused') throw Object.assign(new Error('x'), { code: 'permission-denied' });
      const w = [];
      await fn({ get: async (r) => { if (!log.docs[r.path]) throw Object.assign(new Error('x'), { code: 'permission-denied' }); return { ref: r, exists: () => true, data: () => log.docs[r.path] }; }, set: (r, x) => w.push([r.path, x]), update: (r, x) => w.push([r.path, { ...log.docs[r.path], ...x }]) });
      for (const [p, x] of w) { log.docs[p] = x; log.wrote = [...(log.wrote ?? []), p]; }
      if (is === 'lost') throw off();
    },
    keepUnsent: async (x) => { log.kept.push(x); }, dropUnsent: async (id) => { log.kept = log.kept.filter((x) => x.id !== id); },
    sendRun: ref(0), unsentRef: ref(''), bookingLock: ref(true), unsubBookingRef: ref(null), SAVE_WAIT_MS: wait, withSlowNotice,
    setBookedDetails: set('details'), setSending: set('sending'), setShowWaiting: set('waiting'), setSaving: set('saving'), setPendingBookingId: set('id'), setShowSuccess: set('success'),
    auth: { currentUser: { uid: 'c1' } }, db: {}, getDoc: async () => ({ data: () => ({ name: 'דנה' }) }), doc: (_d, ...p) => (p.length ? { path: p.join('/'), id: p[1] } : { path: 'bookings/b1', id: 'b1' }), collection: () => 'c', addDoc: async () => {}, setDoc: async () => {},
    writeBatch: () => ({ set: (_r, x) => { log.set = [...(log.set ?? []), x]; }, commit: () => server }), awaitingState: () => 'pending', roomsField: () => ({}), ownPhone: async () => '', markHasBooked: () => {}, setAnnouncedBooking: () => {},
    rememberOrder: (o) => { log.remembered = [...(log.remembered ?? []), o]; }, onBookingCreated: (id, b) => { if (b) log.created.push(b.id); }, onSnapshot: () => { log.listening++; return () => {}; }, notify: async (e) => { log.notified.push(e.event); }, askToRemind: async () => {},
    setDayRead: () => { log.readAgain = true; },
    logError: () => {}, Alert: { alert: (_t, m) => log.alerts.push(m) },
  };
  const done = run(`return (async () => { ${cut(home, 'const cleanerUid = cleaner.uid || cleaner.id;\n    const stH', "t.bookingCreateError ?? 'שגיאה ביצירת ההזמנה — נסה שוב');\n    }", 'the send')} })();`, env);
  return { log, env, ok, bad, done };
}

test('run: no reception — "sending", then that it has not left; "sent" only once it did', async () => {
  const s = sending();
  await later();
  assert.deepEqual([s.log.waiting, s.log.sending, s.log.id], [true, 'sending', undefined]);
  await new Promise((r) => setTimeout(r, 40));
  assert.deepEqual([s.log.sending, s.env.unsentRef.current, s.env.bookingLock.current], ['slow', 'slow', true], 'and the form stays shut: a second press is a second booking');
  assert.deepEqual([s.log.notified, s.log.created, s.log.remembered], [[], [], undefined], 'nor is it what the next order opens on');
  // Kept on the phone while it waits: the app closed now, he is told at the next opening.
  assert.deepEqual(s.log.kept, [{ uid: 'c1', path: 'bookings', id: 'b1', name: 'שרה', date: '2027-01-05', time: '10:00' }]);
  s.ok();
  await s.done;
  assert.deepEqual(s.log.kept, []);
  assert.deepEqual([s.log.sending, s.log.id, s.log.saving, s.env.unsentRef.current, s.env.bookingLock.current], ['', 'b1', false, '', false]);
  assert.deepEqual([s.log.created, s.log.notified, s.log.listening], [['b1'], ['new_booking'], 1]);
  assert.deepEqual(s.log.remembered, [{ address: 'הרצל 5, חריש', house: true, services: ['a'] }]);
  assert.deepEqual(s.log.alerts, []);
});

// 25.12.2026: `busyFrom` was 10:00 on the phone's own clock, so a client in New York
// held the provider's hours of 17:00–20:00 in Israel.
test('run: the booking holds the hours it is for in Israel, sent from a phone set to any clock', () => onEveryClock(async (tz) => {
  const s = sending();
  await later();
  s.ok();
  await s.done;
  const b = s.log.set.find((x) => x.bookingDate);
  assert.deepEqual([b.bookingDate, b.startTime, b.hours, b.busyFrom, b.busyUntil], ['2027-01-05', '10:00', 3, '2027-01-05T08:00:00.000Z', '2027-01-05T11:00:00.000Z'], tz);
}));

test('run: refused — back to the form with what was filled; and an answer that comes after the window was closed sets no screens', async () => {
  const s = sending();
  await later();
  s.bad(new Error('refused'));
  await s.done;
  assert.deepEqual([s.log.waiting, s.log.sending, s.log.details, s.env.bookingLock.current], [false, '', null, false]);
  assert.equal(s.log.alerts.length, 1);
  assert.deepEqual([s.log.kept, s.log.remembered], [[], undefined], 'he is in front of it and was told');
  const closed = sending();
  await later();
  closed.env.sendRun.current++;   // the window was closed (handleClose)
  const before = closed.log.screen.length;
  closed.ok();
  await closed.done;
  assert.equal(closed.log.screen.length, before);
  assert.deepEqual([closed.log.created, closed.log.notified, closed.log.listening], [['b1'], ['new_booking'], 0]);
});

test('run: a booking in place of his urgent request — both or neither, and the form is shut until it is known', async () => {
  const open = { 'urgentRequests/u1': { status: 'open' } };
  const book = async (o, wait = 60) => { const s = sending({ insteadOf: ['u1'], reqs: open, ...o }); await s.done; await new Promise((r) => setTimeout(r, wait)); return s.log; };
  const ends = (l) => [l.docs['urgentRequests/u1']?.status, l.docs['bookings/b1']?.status, l.alerts.length, l.notified, l.removed];
  const well = ['cancelled', 'pending', 0, ['new_booking'], ['u1']];
  const clean = await book();
  assert.deepEqual(ends(clean), well);
  assert.equal(clean.docs['bookings/b1/private/details'].address, 'הרצל 5, חריש');
  // Saved, and the answer lost: found by the next try, written once. Not on the line at first: tried again.
  const lost = await book({ line: (n) => (n === 1 ? 'lost' : '') });
  assert.deepEqual([ends(lost), lost.wrote.length, lost.tries], [well, 3, 2]);
  assert.deepEqual(ends(await book({ line: (n) => (n < 8 ? 'no' : '') })), well);
  // The line is down for long: the form stays shut and says that it has not left, and nothing is called off.
  let up = false;
  const s = sending({ insteadOf: ['u1'], reqs: open, line: () => (up ? '' : 'no') });
  await new Promise((r) => setTimeout(r, 60));
  assert.deepEqual([s.log.sending, s.env.unsentRef.current, s.env.bookingLock.current, s.log.docs], ['slow', 'slow', true, open]);
  up = true; await s.done;
  assert.deepEqual(ends(s.log), well);
  // Refused, or a provider took the request that moment: the request is as it was.
  assert.deepEqual(ends(await book({ line: () => 'refused' })), ['open', undefined, 1, [], []]);
  const taken = await book({ reqs: { 'urgentRequests/u1': { status: 'taken' } } });
  assert.deepEqual([ends(taken), taken.alerts], [['taken', undefined, 1, [], []], ['urgentCancelTakenMsg']]);
  // Gone, or off already: booked. Its hour came while there was no line: said, and kept to be looked for.
  assert.equal((await book({ reqs: {} })).docs['bookings/b1'].status, 'pending');
  assert.equal((await book({ reqs: { 'urgentRequests/u1': { status: 'cancelled' } } })).docs['bookings/b1'].status, 'pending');
  const late = await book({ line: () => 'no', startsIn: 20 });
  assert.deepEqual([late.alerts, late.kept.length, late.docs], [['stNoNet'], 1, open]);
});

// 31.12.2026: the job on the board that stood in the way makes way as the request does.
test('run: a booking in place of his own job on the board — off as he takes it down himself, or left as it was', async () => {
  const post = { status: 'pending', open: true, cleanerId: '' };
  const book = async (o) => { const s = sending({ insteadOfPost: 'p1', reqs: { 'bookings/p1': post }, wait: 60, ...o }); await s.done; return s.log; };
  const ends = (l) => { const { cancelledAt, ...p } = l.docs['bookings/p1'] ?? {}; return [p, typeof cancelledAt, l.docs['bookings/b1']?.status, l.alerts, l.notified, l.removed]; };
  const off = [{ ...post, status: 'cancelled', cancelledBy: 'client' }, 'string', 'pending', [], ['new_booking'], []];
  assert.deepEqual(ends(await book()), off);
  // Saved, and the answer lost: his own doing, and written once.
  const lost = await book({ line: (n) => (n === 1 ? 'lost' : '') });
  assert.deepEqual([ends(lost), lost.wrote.length, lost.tries], [off, 3, 2]);
  // Taken or edited a moment before, or the whole refused: as it was, and nothing sent.
  for (const [now, says] of [[{ ...post, status: 'confirmed', cleanerId: 'q', open: false }, 'postSwapTaken'], [{ ...post, status: 'cancelled', cancelledBy: 'client', replacedBy: 'p2' }, 'stMovedOther']]) {
    const l = await book({ reqs: { 'bookings/p1': now } });
    assert.deepEqual([...ends(l), l.readAgain], [now, 'undefined', undefined, [says], [], [], true]);
  }
  assert.deepEqual(ends(await book({ line: () => 'refused' })).slice(0, 3), [post, 'undefined', undefined]);
  // Off the board already, by its hour: booked.
  assert.equal((await book({ reqs: { 'bookings/p1': { ...post, status: 'expired' } } })).docs['bookings/b1'].status, 'pending');
});

// 31.12.2026, found in review: the question stood open on his phone, and he made the swap with
// another provider on his computer. "Off already" was read as this press's own doing, and two
// providers were booked for the same hours.
test('run: what the booking takes the place of went off elsewhere — his hours are asked again, and no second provider is booked', async (t) => {
  t.after(() => Object.assign(SERVER, { bookings: [], urgentRequests: [], says: null, asked: 0 }));
  const other = { id: 'w9', clientUid: 'c1', cleanerId: 'p2', status: 'confirmed', bookingDate: '2027-01-05', startTime: '11:00', hours: 2 };
  const off = [
    { insteadOfPost: 'p1', reqs: { 'bookings/p1': { status: 'cancelled', cancelledBy: 'client', open: true, cleanerId: '' } } },
    { insteadOf: ['u1'], reqs: { 'urgentRequests/u1': { status: 'expired' } } },
    { insteadOf: ['u1'], reqs: {} },
  ];
  for (const o of off) {
    const book = async (more = {}) => { const s = sending({ ...o, wait: 60, ...more }); await s.done; return s; };
    Object.assign(SERVER, { bookings: [other], says: null, asked: 0 });
    const two = await book();
    assert.deepEqual([two.log.docs, two.log.notified, two.log.alerts, two.log.kept, two.env.bookingLock.current], [o.reqs, [], [clashText([{ ...other, kind: 'booking', date: '2027-01-05' }])], [], false]);
    assert.match(two.log.alerts[0], /^כבר יש לך ניקיון בשעות האלה/);
    // A provider had taken the request, and the cleaning it became is all that is left of it.
    SERVER.bookings = [{ ...other, urgentRequestId: 'u1' }];
    assert.deepEqual((await book()).log.docs, o.reqs);
    // He only took it down there: the hours are free, and this one is booked.
    SERVER.bookings = [{ ...other, startTime: '15:00' }];
    const free = await book();
    assert.deepEqual([free.log.docs['bookings/b1']?.cleanerId, free.log.alerts, free.log.notified], ['p1', [], ['new_booking']]);
    // The line fell as it was asked: no answer is not "free".
    Object.assign(SERVER, { bookings: [other], says: 'unavailable' });
    const s = sending({ ...o, wait: 60 });
    await new Promise((r) => setTimeout(r, 40));
    assert.deepEqual([s.log.docs, s.env.bookingLock.current], [o.reqs, true]);
    SERVER.says = null;
    await s.done;
    assert.deepEqual([s.log.docs, s.log.alerts.length], [o.reqs, 1]);
  }
  // This press's own doing, its answer lost on the way: found, and nothing is asked again.
  Object.assign(SERVER, { bookings: [other], asked: 0 });
  const own = sending({ insteadOfPost: 'p1', reqs: { 'bookings/p1': { status: 'pending', open: true, cleanerId: '' } }, wait: 60, line: (n) => (n === 1 ? 'lost' : '') });
  await own.done;
  assert.deepEqual([own.log.alerts, own.log.notified, own.log.wrote.length, SERVER.asked], [[], ['new_booking'], 3, 0]);
});

test('both chats of the home screen say which message is still waiting', () => {
  assert.equal(home.split('<ChatWaiting pending=').length - 1 >= 2, true);
  // The rows come from the one listener (lib/useChatMessages, test/chats.test.mjs).
  assert.equal((home.match(/ = useChatMessages\(/g) ?? []).length, 2);
});

// ── What the forms say (24.12.2026) ─────────────────────────────────────────
const tHe = translations.he;
const heNow = (k, v = {}) => Object.entries(v).reduce((x, [n, y]) => x.replaceAll(`{${n}}`, String(y)), tHe[k] ?? k);
/** One piece of a window: `{<condition> && (…)}` in the source, drawn on `env`. */
const piece = (from, to, env) => {
  const src = cut(home, from, to, from);
  const tree = screenPart(`const it = (${src});`, 'it', { View: 'View', T: 'T', C: {}, s: {}, t: tHe, trNow: heNow, stripEmoji, jobTotal, isRecurring, ...env });
  return [...elements(tree)].filter((e) => e.type === 'T').map(wordsOf);
};

test('the form of a job for the board says what it comes to, and that a regular one is by the visit', () => {
  const foot = (env) => piece('budget > 0 && !formKeys.up && (\n            <View', '\n            </View>\n          )', { jobRecurring: 'once', formKeys: {}, ...env });
  assert.deepEqual(foot({ budget: 80, hours: 3 }), [tHe.estimatedTotal, '₪240']);
  assert.equal(foot({ budget: 79.9, hours: 3 })[1], '₪240', 'whole shekels');
  assert.equal(foot({ budget: 80, hours: 3, jobRecurring: 'weekly' })[1], `₪240 ${tHe.serPerVisit}`);
  assert.deepEqual(foot({ budget: 0, hours: 3 }), [], 'no price chosen yet');
  assert.deepEqual(foot({ budget: 80, hours: 3, formKeys: { up: true } }), [], 'nor while he writes: the room is the form\'s');
  // Above the button that publishes, and what is written is the same number.
  const form = home.slice(home.indexOf('function PostJobModal('));
  assert.ok(form.indexOf('t.estimatedTotal') < form.indexOf('onPress={pressPublish}'));
  assert.match(form, /total: jobTotal\(budget, hours\),/);
  assert.doesNotMatch(home, /total: (?:budget|urgentHours) \*|= effectivePrice \* hours|urgentHours \* urgentMaxPrice/);
});

test('booking again a service she no longer offers: it is named, another is chosen, and no price is blamed on her', () => {
  const bookedTypes = run(`${cut(home, 'const bookedTypes = (', ';\n', 'the kinds of a booking')} return bookedTypes;`, {});
  assert.deepEqual(bookedTypes({ serviceTypes: ['חלונות'], serviceType: 'x' }), ['חלונות']);
  assert.deepEqual(bookedTypes({ serviceType: 'חלונות + ניקיון רגיל' }), ['חלונות', 'ניקיון רגיל'], 'an older one has the line alone');
  assert.deepEqual([bookedTypes({}), bookedTypes(null)], [[], []]);
  // What the form opens with is in test/orderForms.test.mjs.
  assert.match(home, /const goneSince = prebookData && Array\.isArray\(cleaner\?\.types\) \? bookedTypes\(prebookData\)\.filter\(tp => !cleaner\.types\.includes\(serviceNow\(tp\)\)\) : \[\];/);
  assert.deepEqual(piece('goneSince.length > 0 && (', '\n                )', { goneSince: ['חלונות', 'ספות'] }), [heNow('rebookServiceChanged', { svc: ['חלונות', 'ספות'].map((x) => stripEmoji(tHe.types[x] || x)).join(' + ') })]);
  assert.deepEqual(piece('goneSince.length > 0 && (', '\n                )', { goneSince: [] }), []);
  assert.deepEqual(piece("noService && <T style={{ fontSize: 13", '</T>', { noService: true }), [tHe.pickServiceHint]);
  // A press with none chosen says that, and one with no price says that.
  const says = (noService, noPrice) => {
    const said = [];
    run(cut(home, "if (noService) return Alert.alert(", "'noPriceCantBook'));", 'the two refusals'), { noService, noServices: false, noPrice, Alert: { alert: (_t, m) => said.push(m) }, trNow: (k) => k });
    return said[0];
  };
  assert.deepEqual([says(true, true), says(false, true), says(false, false)], ['pickServiceHint', 'noPriceCantBook', undefined]);
  assert.match(home, /\(noPrice && !noService\)\) && \(/);
});

test('"did you finish?" names every service of the job, and not the first alone', () => {
  const named = (b) => run(`${cut(home, 'const bookedTypes = (', ".filter(Boolean));\n", 'the services')} ${cut(home, 'const svcShown = bookedTypes(b)', ".join(' + ');", 'the words')} return svcShown;`, { b, tt: { types: { 'חלונות': '🪟 Windows' } } });
  assert.equal(named({ serviceTypes: ['חלונות', 'ספות'], serviceType: 'חלונות + ספות' }), 'Windows + ספות');
  assert.equal(named({ serviceType: 'חלונות + ספות' }), 'Windows + ספות');
  assert.equal(named({}), '');
});

test('the sum of a regular cleaning is one visit\'s: in the form, and in what is said once it was sent', () => {
  const sum = (env) => screenPart(`const it = ${cut(home, "noPrice ? '—' : `₪${total}${isRecurring", "`}</T>", 'the sum').slice(0, -5)};`, 'it', { noPrice: false, total: 240, recurring: 'once', trNow: heNow, isRecurring, ...env });
  assert.deepEqual([sum({}), sum({ recurring: 'weekly' }), sum({ noPrice: true, total: 0, recurring: 'weekly' })], ['₪240', `₪240 ${tHe.serPerVisit}`, '—']);
  assert.equal(home.split("₪{bookedDetails.total}{bookedDetails.perVisit ? ` ${trNow('serPerVisit')}` : ''}</T>").length, 3, 'both windows after the send');
  assert.match(home, /setBookedDetails\(\{[^}]*perVisit: isRecurring\(recurring\) \}\);/);
  for (const L of Object.keys(translations)) assert.ok(translations[L].serPerVisit, L);
});

test('her average and the number of her reviews, as the website shows them', () => {
  const shown = run(`${cut(home, 'const shownRating = (', ';\n', 'the average')} return shownRating;`, {});
  assert.deepEqual([4.666666666666667, 5, 4.95, 0, null, undefined, '4.5'].map((rating) => shown({ rating })), ['4.7', '5', '5', '—', '—', '—', '4.5']);
  assert.doesNotMatch(home, />\{cleaner\.rating\}</);
  assert.equal(home.split('{shownRating(cleaner)}</T>').length, 3, 'the profile and the window of reviews');
  // The count is the profile's own: those loaded are the last ones only, and those with no words are not among them.
  assert.equal(home.split('{cleaner.reviews || loadedReviews.length}').length, 3);
  assert.doesNotMatch(home, /loadedReviews\.length > 0 \? loadedReviews\.length : cleaner\.reviews/);
});

// ── The provider's board with nothing on it ─────────────────────────────────
test('an empty board says why, and its button does something about it', () => {
  const buttons = loadLib('lib/buttonStyles.ts', {});
  const board = (props, lang = 'he') => {
    const { EmptyBoard } = loadLib('lib/EmptyBoard.tsx', { react: {}, 'react-native': parts(), './buttonStyles': buttons, './jobSearch': {}, './LanguageContext': { T: 'T', useAppColors: () => ({}), useLanguage: () => ({ t: translations[lang] }) } });
    const did = [];
    const it = mount(() => EmptyBoard, { far: 0, km: 10, onClear: () => did.push('clear'), onRange: () => did.push('range'), ...props });
    return { it, did };
  };
  const none = board({ why: 'none' });
  assert.deepEqual(none.it.texts(), [he.noJobsTitle, he.noJobsSub]);
  const lost = board({ why: 'search', far: 4 });
  assert.deepEqual(lost.it.texts(), ['אין עבודות שמתאימות לחיפוש', 'ניקוי החיפוש']);
  lost.it.press('ניקוי החיפוש');
  assert.deepEqual(lost.did, ['clear']);
  const far = board({ why: 'far', far: 2 });
  assert.deepEqual(far.it.texts(), ['עבודות מעבר לטווח ההגעה שלך (10\u00a0ק"מ): 2', 'שינוי טווח ההגעה']);
  far.it.press('שינוי טווח ההגעה');
  assert.deepEqual(far.did, ['range']);
  for (const lang of Object.keys(translations)) {
    const line = board({ why: 'far', far: 7, km: 25 }, lang).it.texts()[0];
    assert.ok(line.includes('25') && line.endsWith('7'), `${lang}: ${line}`);
  }
  assert.match(home, /onRange=\{\(\) => router\.push\(\{ pathname: '\/profile', params: \{ edit: 'range' \} \}\)\}/);
});

test('…and the edit form opens on the range once, after the window that is on the screen', () => {
  const effect = cut(read('app/profile.tsx'), '  const editToRangeRef = useRef(false);', '}, [edit, askGone]);', 'the opening from the board');
  const R = miniReact();
  const opened = [];
  const draw = (edit, askGone) => R.flush(() => run(`${effect}\nreturn editToRangeRef.current;`, { ...R.hooks, edit, askGone, openEditProfile: async (...a) => { opened.push(a); } }));
  draw(undefined, true);
  draw('range', false);
  assert.deepEqual(opened, []);
  draw('range', true);
  draw('range', false);
  draw('range', true);
  assert.deepEqual(opened, [[]], 'once, and not on the payment buttons');
});

test('her bookings page: the urgent requests by her own document as it is now, and a length in hours', () => {
  const src = read('app/profile.tsx');
  const block = cut(src, '  const [myPlaces, setMyPlaces] = useState', '\n  );\n', 'the urgent requests that suit her');
  const R = miniReact();
  const seen = { heard: null, off: 0, asked: [] };
  const draw = (o = {}) => R.flush(() => run(`${block}\nreturn urgentForMe;`, {
    ...R.hooks, React: { useMemo: (f) => f() }, db: {}, doc: (_db, ...p) => p.join('/'), logError() {}, uid: 'u1', userRole: 'cleaner', urgentRequests: ['r'], cleanerBksState: 'ready', incomingBks: ['b'],
    onSnapshot: (at, ok, no) => { seen.heard = { at, ok, no }; return () => { seen.off += 1; }; },
    useTownsFound: () => 0, urgentForHer: (...a) => { seen.asked.push(a); return a; }, ...o,
  }));
  const last = () => seen.asked.at(-1);
  draw();
  assert.equal(seen.heard.at, 'users/u1');
  assert.deepEqual(last(), [['r'], undefined, ['b']], 'not arrived');
  seen.heard.ok({ exists: () => true, data: () => ({ maxDistance: 5 }) }); draw();
  assert.deepEqual(last()[1], { maxDistance: 5 });
  seen.heard.ok({ exists: () => true, data: () => ({ maxDistance: 50 }) }); draw();
  assert.deepEqual(last()[1], { maxDistance: 50 }, 'as edited here just now');
  draw({ cleanerBksState: 'wait' });
  assert.equal(last()[2], undefined, 'her hours are not known');
  seen.heard.no(new Error('denied')); draw();
  assert.equal(last()[1], null);
  // A client's list is his own, and nobody asks for his document.
  seen.heard = null;
  draw({ userRole: 'client' });
  assert.deepEqual([seen.heard, seen.off], [null, 1]);
  assert.match(src, /bookingsTab === 'active' && urgentForMe\.length > 0 &&/);
  assert.match(src, /urgentTabLabel\} \(\{urgentForMe\.length\}\)<\/T>\s*\{urgentForMe\.map\(/);
  assert.match(src, /\{durationText\(expiresIn\)\}/);
  const say = run(`${cut(src, 'function durationText(', '\n}\n', 'the length')}\nreturn durationText;`.replace(/: (number|string)/g, ''), { trNow: (k, v) => JSON.stringify([k, v]) });
  assert.deepEqual([45, 60, 203].map(say).map((x) => JSON.parse(x)), [['durMin', { m: 45 }], ['durHour', { h: 1 }], ['durHourMin', { h: 3, mm: '23' }]]);
});
