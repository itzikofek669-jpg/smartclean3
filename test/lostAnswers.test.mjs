// Saved on the server, and the answer lost on the way back (24.12.2026): Firestore
// runs the same transaction again, and it reads what this very press has written.
// Ending a job, taking one off the board, taking an urgent request and posting a
// cancelled one again each took that for somebody else's. The screens' own lines,
// cut out and run.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import ts from 'typescript';
import * as bookingAmount from '../.tsbuild/bookingAmount.mjs';
import * as firstName from '../.tsbuild/firstName.mjs';
import * as bookingOrigin from '../.tsbuild/bookingOrigin.mjs';
import * as bookingSlot from '../.tsbuild/bookingSlot.mjs';
import * as cleanerTraits from '../.tsbuild/cleanerTraits.mjs';
import * as crossing from '../.tsbuild/crossing.mjs';
import * as docShape from '../.tsbuild/docShape.mjs';
import * as rooms from '../.tsbuild/rooms.mjs';
import * as statusChange from '../.tsbuild/statusChange.mjs';
import { within } from '../.tsbuild/within.mjs';
import { busyFieldsOf, claimUpdate, isBoardJobOfferable, requestsItDeclines } from '../.tsbuild/bookingActions.mjs';
import { isUrgentRequestLive } from '../.tsbuild/urgentRequest.mjs';
import translations from '../.tsbuild/translations.mjs';
import { cut } from './miniReact.mjs';
import { clashLib, compileTsx, hoursLib, loadLib, parts } from './drawn.mjs';

const read = (p) => fs.readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const { jobPhotosOf } = loadLib('lib/JobPhotos.tsx', { react: {}, 'react-native': parts(), 'react-native-safe-area-context': {}, 'expo-image': {}, './trNow': {}, './logError': {}, 'expo-image-picker': {}, 'expo-image-manipulator': {}, './jobPhotoRoom': {}, './LanguageContext': {}, './afterJob': {} });
const run = (src, env) => new Function(...Object.keys(env), ts.transpileModule(src, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext } }).outputText)(...Object.values(env));
const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

const soon = (ms = 5) => new Promise((r) => setTimeout(r, ms));
const quick = { ...statusChange, SAVE_WAIT_MS: 25 };
/** lib/ownSave on this phone: its waits short; `looks` (ms) for when it looks again. */
function ownSave(looks = '[]') {
  const mod = { exports: {} };
  new Function('require', 'module', 'exports', compileTsx(read('lib/ownSave.ts').replace('[5_000, 30_000, 120_000]', looks), ts.ModuleKind.CommonJS))((m) => ({ './statusChange': quick, './within': { within } })[m], mod, mod.exports);
  return mod.exports;
}
const denied = () => Object.assign(new Error('x'), { code: 'permission-denied' });
const said = (p) => p.then((r) => r, (e) => statusChange.notSavedText(e) || e.name);

/**
 * Every transaction is saved, and run once more: `line.is` 'lost', the usual here.
 * 'ok': once. 'last': saved, and it gives up — no connection. 'late': saved after
 * the wait was over. 'again': saved, and the same commit, sent a second time, is
 * refused by the rules. 'refused': by the rules, nothing saved. 'down': nothing
 * goes, and nothing is read.
 */
function db_(docs, line = { is: 'lost' }) {
  const path = (...p) => ({ path: p.slice(1).join('/'), id: p.at(-1) });
  const snap = (p) => ({ exists: () => p in docs, data: () => (docs[p] ? { ...docs[p] } : undefined) });
  const wrote = [];
  const down = () => { if (line.is === 'down') throw Object.assign(new Error('x'), { code: 'unavailable' }); };
  return {
    docs, wrote, doc: path, deleteField: () => null, arrayRemove: () => [], updateDoc: async () => {},
    getDoc: async (r) => { down(); return snap(r.path); },
    getDocFromServer: async (r) => { down(); return snap(r.path); },
    collection: (...p) => path(...p).path, query: (c, ...w) => ({ c, w }), where: (f, _op, v) => [f, v],
    getDocsFromServer: async (q) => {
      down();
      const { c, w = [] } = q?.c ? q : { c: q };
      return { docs: Object.entries(docs).filter(([p, x]) => p.startsWith(`${c}/`) && !p.slice(c.length + 1).includes('/') && w.every(([f, v]) => x[f] === v)).map(([p]) => ({ id: p.slice(c.length + 1), data: snap(p).data })) };
    },
    runTransaction: async (_db, fn) => {
      const is = line.is;
      down();
      if (is === 'refused') throw denied();
      if (is === 'late') await soon(60);
      let out;
      for (let n = 0; n < (is === 'lost' ? 2 : 1); n++) {
        const writes = [];
        out = await fn({ get: async (r) => snap(r.path), update: (r, d) => writes.push([r.path, { ...docs[r.path], ...d }]), set: (r, d) => writes.push([r.path, d]) });
        for (const [p, d] of writes) { docs[p] = d; wrote.push(p); }
        if (is === 'again' && writes.length) throw denied();
      }
      if (is === 'last') throw Object.assign(new Error('x'), { code: 'unavailable' });
      return out;
    },
    writeBatch: () => { const w = []; return { set: (r, d) => w.push([r.path, d]), commit: async () => { for (const [p, d] of w) docs[p] = d; } }; },
  };
}

/** lib/bookingDetails on that database. */
const details = (d) => loadLib('lib/bookingDetails.ts', {
  'firebase/firestore': d, './firebase': { db: {}, auth: { currentUser: { uid: 'p' } } }, './logError': { logError: () => {} }, './jobUtils': {}, './cityFromAddress': {}, './bookingActions': {}, './detailsMove': {},
  './docShape': docShape, './statusChange': statusChange,
});
/** lib/endJob on that database. */
const ending = (d, told, looks) => {
  const mod = { exports: {} }, known = {
    'firebase/firestore': d, './firebase': { db: {} }, './notify': { notify: async (e) => { told.push(e.event); } }, './bookingDetails': details(d), './statusChange': statusChange,
    './cleanerTraits': cleanerTraits, './bookingAmount': bookingAmount, './rooms': rooms, './bookingSlot': bookingSlot, './bookingActions': { busyFieldsOf }, './logError': { logError: () => {} }, './ownSave': ownSave(looks),
  };
  new Function('require', 'module', 'exports', compileTsx(read('lib/endJob.ts').replace('[5_000, 30_000, 120_000]', '[5, 10]'), ts.ModuleKind.CommonJS))((m) => known[m], mod, mod.exports);
  return mod.exports.endJob;
};

test('"end": the client is told and the next visit is booked, once', async () => {
  const b = { id: 'j', status: 'active', cleanerId: 'p', clientUid: 'c', bookingDate: ymd(new Date()), startTime: '00:00', hours: 2, total: 200, payment: 'cash', recurring: 'weekly', address: 'x', phone: '1' };
  const d = db_({ 'bookings/j': { ...b } });
  const told = [];
  const endJob = ending(d, told);
  const me = { uid: 'p', name: 'דנה', availability: {}, availabilitySet: false };
  assert.equal((await endJob(b, me)).actualTotal, 200);
  await soon();
  assert.deepEqual(d.wrote, ['bookings/j'], 'closed once');
  assert.equal(d.docs['bookings/j-next'].recurring, 'weekly');
  assert.deepEqual(told, ['ended', 'recurring_created']);
  // Closed before, from another phone: nothing is said again.
  assert.equal(await endJob(b, me), null);
  assert.equal(told.length, 2);
});

test('"end" on a line that is down: no answer is said, and the client and the next visit are seen to once, whoever finds it', async () => {
  const b = { id: 'j', status: 'active', cleanerId: 'p', clientUid: 'c', bookingDate: ymd(new Date()), startTime: '00:00', hours: 2, total: 200, payment: 'cash', recurring: 'weekly', address: 'x', phone: '1' };
  const me = { uid: 'p', name: 'דנה', availability: {}, availabilitySet: false };
  const both = ['ended', 'recurring_created'];
  // Saved, and no answer. Pressed again when the line is back.
  let line = { is: 'last' }, d = db_({ 'bookings/j': { ...b } }, line), told = [];
  let endJob = ending(d, told);
  assert.equal(await said(endJob(b, me)), 'stNoNet');
  assert.deepEqual([d.docs['bookings/j'].status, told], ['done', []]);
  line.is = 'ok';
  const at = d.docs['bookings/j'].finishedAt;
  assert.deepEqual(await endJob(b, me), { actualHours: 2, actualTotal: 200, now: at }, 'ended, for the payment window; not "already closed"');
  await soon();
  assert.deepEqual([told, d.docs['bookings/j-next'].status, d.docs['bookings/j'].finishedAt], [both, 'pending', at]);
  // Not pressed again: looked for.
  line = { is: 'last' }; d = db_({ 'bookings/j': { ...b } }, line); told = [];
  endJob = ending(d, told, '[5, 20]');
  assert.equal(await said(endJob(b, me)), 'stNoNet');
  line.is = 'down'; await soon(12); line.is = 'ok'; await soon(30);
  assert.deepEqual([told, !!d.docs['bookings/j-next']], [both, true]);
  await endJob(b, me); await soon();
  assert.equal(told.length, 2, 'and once');
  // Connected, and the answer comes after the wait was over.
  line = { is: 'late' }; d = db_({ 'bookings/j': { ...b } }, line); told = [];
  endJob = ending(d, told, '[5, 5]');
  const first = said(endJob(b, me));
  assert.equal(await endJob(b, me), null, 'a second press while the first is on its way');
  assert.equal(await first, 'stNoNet');
  await soon(60);
  assert.deepEqual([told, d.wrote], [both, ['bookings/j']]);
  // Never left the phone: nothing is said to anybody.
  line = { is: 'down' }; d = db_({ 'bookings/j': { ...b } }, line); told = [];
  assert.equal(await said(ending(d, told, '[5, 5]')(b, me)), 'stNoNet');
  line.is = 'ok'; await soon(20);
  assert.deepEqual([told, d.docs['bookings/j'].status], [[], 'active']);
});

test('the next visit waits for its address and for her days: a line that falls right after the end does not book it with none', async () => {
  // As the home screen's window passes it: the row alone, its private half elsewhere.
  const b = { id: 'j', status: 'active', cleanerId: 'p', clientUid: 'c', bookingDate: ymd(new Date()), startTime: '08:00', hours: 2, total: 200, payment: 'cash', recurring: 'weekly' };
  const priv = { address: 'הרצל 5, חיפה', phone: '0501234567' };
  // She is off on this day of the week: the next visit is a day later.
  const days = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'], off = days[new Date(b.bookingDate).getUTCDay()];
  const user = { availability: Object.fromEntries(days.map((k) => [k, { active: k !== off, start: 6, end: 22 }])), availabilitySet: true };
  let line, d;
  // Her days in hand, as the app calls it; or read only when there is a visit to book, as the website does.
  for (const reads of [false, true]) {
    const told = [];
    line = { is: 'ok' }; d = db_({ 'bookings/j': { ...b }, 'bookings/j/private/details': priv, 'users/p': user }, line);
    const go = d.runTransaction;
    d.runTransaction = async (...a) => { const r = await go(...a); line.is = 'down'; return r; };
    let asked = 0;
    const me = async () => { asked++; return { uid: 'p', name: 'דנה', ...(await d.getDoc({ path: 'users/p' })).data() }; };
    assert.equal((await ending(d, told)(b, reads ? me : { uid: 'p', name: 'דנה', ...user })).actualTotal, 200);
    await soon(60);
    assert.deepEqual([d.docs['bookings/j-next'], told], [undefined, ['ended']], 'nothing is booked while it is not known');
    assert.ok(!reads || asked > 3, 'longer than all the waits, and still asked');
    line.is = 'ok'; await soon(40);
    assert.deepEqual(d.docs['bookings/j-next/private/details'], { address: priv.address, addrStreet: '', addrFloor: '', addrApt: '', phone: priv.phone });
    assert.equal(d.docs['bookings/j-next'].bookingDate, new Date(Date.parse(b.bookingDate) + 8 * 86400000).toISOString().slice(0, 10), 'not on her day off');
    assert.deepEqual(told, ['ended', 'recurring_created']);
  }
  // A screen that only shows the booking goes on with what it has.
  line.is = 'down';
  const x = details(d);
  assert.deepEqual(await x.fetchBookingDetails('j'), {});
  await assert.rejects(x.readBookingDetails('j'), (e) => e.code === 'unavailable');
  // Refused, or none at all: that is an answer.
  line.is = 'ok';
  assert.deepEqual(await x.readBookingDetails('none'), {});
  d.getDoc = async () => { throw denied(); };
  assert.deepEqual(await details(d).readBookingDetails('j'), {});
});

/** lib/jobExtension on that database. */
const more = (d, told, looks, his = async () => []) => loadLib('lib/jobExtension.ts', {
  './clientClash': { clashOfMoreTime: his, HoursHeldError: class extends Error { constructor(clash) { super('HOURS_HELD'); this.name = 'HoursHeldError'; this.clash = clash; } } },
  'firebase/firestore': d, './firebase': { db: {}, auth: { currentUser: { uid: 'p' } } }, './bookingsAround': { myBookingsAround: async () => [] }, './crossing': crossing,
  './bookingActions': { occupiesCleanerTime: () => true }, './bookingSlot': bookingSlot, './bookingAmount': bookingAmount, './notify': { notify: async (e) => { told.push(e.event); } },
  './ownSave': ownSave(looks), './statusChange': quick, './within': { within },
});
const working = (o = {}) => ({ id: 'j', status: 'active', cleanerId: 'p', clientUid: 'c', bookingDate: ymd(new Date()), startTime: '08:00', hours: 3, total: 240, pricePerHour: 80, ...o });

test('"more time" and its answer: saved and the answer lost is said as saved, and the other side is told once', async () => {
  for (const is of ['ok', 'lost', 'last', 'late']) {
    const line = { is }, told = [], d = db_({ 'bookings/j': working() }, line);
    const x = more(d, told);
    const gone = is === 'last' || is === 'late';
    assert.equal(await said(x.requestExtension('j', 1)), gone ? 'stNoNet' : true, is);
    if (is === 'late') await soon(60);
    line.is = 'ok';
    // Pressed again: it is the one that stands, and not "cannot be asked".
    if (gone) assert.equal(await x.requestExtension('j', 1), true, `${is}: pressed again`);
    assert.deepEqual([told, d.wrote.length, d.docs['bookings/j'].extRequest.hours], [['extension_requested'], 1, 1], is);

    const shown = bookingAmount.pendingExtension(d.docs['bookings/j']);
    line.is = is;
    assert.equal(await said(x.answerExtension('j', shown, true)), gone ? 'stNoNet' : undefined, is);
    if (is === 'late') await soon(60);
    line.is = 'ok';
    if (gone) await x.answerExtension('j', shown, true);
    assert.deepEqual([told, d.wrote.length, d.docs['bookings/j'].hours, d.docs['bookings/j'].extResult.status], [['extension_requested', 'extension_answered'], 2, 4, 'approved'], is);
  }
});

test('"more time" that runs into another cleaning of his own: not approved, told to nobody, and "no" is free to him (Ofek, 2.1.2027)', async () => {
  const line = { is: 'ok' }, told = [], asked = { hours: 1, at: '2026-12-24T08:00:00.000Z', total: 320 };
  const d = db_({ 'bookings/j': working({ extRequest: asked }) }, line);
  const seen = [];
  const x = more(d, told, undefined, async (b, n) => { seen.push([b.id, b.clientUid, b.hours, n]); return [{ id: 'z' }]; });
  const shown = bookingAmount.pendingExtension(d.docs['bookings/j']);
  assert.equal(await said(x.answerExtension('j', shown, true)), 'HoursHeldError');
  assert.deepEqual([seen, told, d.docs['bookings/j'].hours, !!d.docs['bookings/j'].extRequest], [[['j', 'c', 3, 1]], [], 3, true]);
  await x.answerExtension('j', shown, false);
  assert.deepEqual([seen.length, told, d.docs['bookings/j'].extResult.status], [1, ['extension_answered'], 'declined'], 'of a "no" nothing is asked');

  // Which cleaning it is, in every language, by the file both products have.
  const rows = { bookings: [], urgentRequests: [] };
  const api = { collection: (_db, name) => name, where: (...w) => w, query: (name) => name, getDocs: async (name) => ({ docs: rows[name].map((r) => ({ id: r.id, data: () => r })) }) };
  const c = await clashLib(api);
  const b = { id: 'j', clientUid: 'c', bookingDate: '2030-01-09', startTime: '10:00', hours: 3 };
  const other = (o) => ({ id: 'z', clientUid: 'c', cleanerId: 'q', status: 'confirmed', bookingDate: '2030-01-09', startTime: '13:30', hours: 2, ...o });
  for (const [why, list, n] of [['runs into it', [other()], 1], ['ends as it begins', [other({ startTime: '14:00' })], 0], ['called off', [other({ status: 'cancelled' })], 0], ['itself', [other({ id: 'j', startTime: '10:00' })], 0],
    ['over it already, as it is', [other({ startTime: '12:00' })], 0], ['one over it already, and another one', [other({ startTime: '12:00', hours: 1 }), other({ id: 'y' })], 1]]) {
    rows.bookings = list;
    assert.equal((await c.clashOfMoreTime(b, 1)).length, n, why);
  }
  const line_ = c.moreTimeClashText(await c.clashOfMoreTime(b, 1));
  assert.match(line_.replace(/[\u2066-\u2069\u200e\u200f]/g, ''), /^יש לך ניקיון אחר: .*13:30.*אי אפשר לאשר את הזמן הנוסף\.$/);
  for (const [lang, t] of Object.entries(translations)) assert.ok(t.extOwnJob.includes('{when}'), lang);
  // And the card says it: the phone's own alert, in its place among the other refusals.
  const card = read('lib/JobExtensionUI.tsx');
  assert.match(card, /err instanceof HoursHeldError\) \{\s*(?:\/\/[^\n]*\n\s*)*Alert\.alert\([^;]*moreTimeClashText\(err\.clash\)/);
});

test('"more time" on a line that is down: other hours, a client who has answered, and another answer than the one that landed', async () => {
  // One hour landed; two are asked for now: the one stands, the client hears of it, and "failed" is said of the two.
  let line = { is: 'last' }, told = [], d = db_({ 'bookings/j': working() }, line), x = more(d, told);
  await said(x.requestExtension('j', 1));
  line.is = 'ok';
  assert.equal(await x.requestExtension('j', 2), false);
  assert.deepEqual([told, d.docs['bookings/j'].extRequest.hours], [['extension_requested'], 1]);
  // The client has declined it by the time she presses again: not asked a second time.
  line = { is: 'last' }; told = []; d = db_({ 'bookings/j': working() }, line); x = more(d, told);
  await said(x.requestExtension('j', 1));
  line.is = 'ok';
  await more(d, []).answerExtension('j', bookingAmount.pendingExtension(d.docs['bookings/j']), false);
  assert.equal(await x.requestExtension('j', 1), true);
  assert.deepEqual([!!d.docs['bookings/j'].extRequest, d.docs['bookings/j'].extResult.status], [false, 'declined']);
  assert.equal(await x.requestExtension('j', 1), true, 'and after that it is a new question');
  assert.ok(d.docs['bookings/j'].extRequest);
  // Approved, no answer; then "no": the approval stands, and that is what is said.
  const shown = bookingAmount.pendingExtension(d.docs['bookings/j']);
  line.is = 'last'; await said(x.answerExtension('j', shown, true));
  line.is = 'ok'; assert.equal(await said(x.answerExtension('j', shown, false)), 'ExtensionChangedError');
  assert.equal(d.docs['bookings/j'].hours, 4);
  // Not pressed again: looked for, and the provider hears.
  line = { is: 'last' }; told = []; d = db_({ 'bookings/j': working({ extRequest: { hours: 1, at: '2026-12-24T08:00:00.000Z', total: 320 } }) }, line);
  await said(more(d, told, '[5, 5]').answerExtension('j', bookingAmount.pendingExtension(d.docs['bookings/j']), false));
  line.is = 'ok'; await soon(20);
  assert.deepEqual(told, ['extension_answered']);
  // Answered from another phone: not this one's own.
  d = db_({ 'bookings/j': working({ extResult: { status: 'approved', hours: 1, at: '2026-12-24T08:00:00.000Z' } }) }, { is: 'ok' });
  assert.equal(await said(more(d, []).answerExtension('j', { hours: 1, at: '2026-12-24T07:00:00.000Z', total: 320 }, true)), 'ExtensionChangedError');
  // What did not go through for want of a line is said as that.
  assert.equal(read('lib/JobExtensionUI.tsx').match(/trNow\(notSavedText\(err\) \|\| 'ext(AnswerFailed|Failed)'\)/g).length, 3);
});

test('his own cancel, its answer lost or pressed again, is not "a provider took it"', async () => {
  const home = read('app/home.tsx');
  const src = `${cut(home, 'async function removeOwnOpenJob(', '\n}\n', 'the job')} return removeOwnOpenJob('b');`;
  const off = async (job, is) => {
    const line = { is }, d = db_({ 'bookings/b': job }, line);
    const press = () => said(run(src, { db: {}, within, SAVE_WAIT_MS: 25, doc: d.doc, runTransaction: d.runTransaction }));
    const first = await press();
    if (is === 'late') await soon(60);
    line.is = 'ok';
    return [first, await press(), d.docs['bookings/b'].status, d.wrote.length];
  };
  const job = { status: 'pending', open: true, cleanerId: '' };
  assert.deepEqual(await off(job, 'ok'), [undefined, undefined, 'cancelled', 1]);
  assert.deepEqual(await off(job, 'lost'), [undefined, undefined, 'cancelled', 1]);
  assert.deepEqual(await off(job, 'last'), ['stNoNet', undefined, 'cancelled', 1]);
  assert.deepEqual(await off(job, 'late'), ['stNoNet', undefined, 'cancelled', 1]);
  assert.deepEqual(await off(job, 'down'), ['stNoNet', undefined, 'cancelled', 1]);
  // Taken, let go by a provider, or replaced by an edit: that is not it.
  for (const live of [{ ...job, open: false, cleanerId: 'q' }, { ...job, status: 'cancelled', cancelledBy: 'cleaner' }, { ...job, status: 'cancelled', cancelledBy: 'client', replacedBy: 'n' }]) {
    assert.deepEqual((await off(live, 'ok')).slice(0, 2), ['Error', 'Error']);
  }
  // Both cancels of the home screen, and the third way out of the board card.
  assert.equal(home.match(/await removeOwnOpenJob\(/g).length, 2);
  assert.equal(home.match(/throw new Error\('JOB_TAKEN'\)/g).length, 2, 'that one place, and the edit');
  assert.equal(home.match(/Alert\.alert\(why \? '' : t\.error, why \? trNow\(why\) : \(t as any\)\.errGeneric/g).length, 3);
});

// (✏️ on the urgent request that is out: test/urgentEdit.test.mjs.)

/** A handler of a screen, cut out of it. */
const handler = (file, name) => cut(read(file), `const ${name} = async`, '\n  };\n', name);
/** The check of a block between the two (lib/pairBlock), on this database. */
const { PairBlockedError, pairId } = await import('../.tsbuild/chatBlock.mjs');
const openPair = (d) => async (tx, a, b) => { if ((await tx.get(d.doc({}, 'chats', pairId(a, b)))).data()?.blockedBy?.length) throw new PairBlockedError(); };
/** What a press said, in the order it said it. */
const sayTo = (log) => ({ alert: (_t, m) => log.push(m) });

test('a job taken off the board is his and approved, and the client hears of it once, also when the answer never came', async () => {
  const job = { id: 'b', status: 'pending', open: true, cleanerId: '', clientUid: 'c', clientName: 'אבי', bookingDate: ymd(new Date(Date.now() + 2 * 86400000)), startTime: '10:00', hours: 2 };
  const taking = async (live, is, looks, thread = {}, more = {}) => {
    const line = { is }, d = db_({ 'bookings/b': live, 'users/p': { name: 'דנה' }, 'chats/c_p': thread, ...more }, line), log = [], told = [];
    const herHours = await hoursLib(d);
    // Another provider's job is not his to read.
    const mine = (r, x) => { if (r.path === 'bookings/b' && x.data()?.cleanerId && x.data().cleanerId !== 'p') throw denied(); return x; };
    const { takeBoardJob } = loadLib('lib/takeBoardJob.ts', {
      'firebase/firestore': { ...d, getDocFromServer: async (r) => mine(r, await d.getDocFromServer(r)), runTransaction: (db, fn) => d.runTransaction(db, (tx) => fn({ ...tx, get: async (r) => mine(r, await tx.get(r)) })) },
      './firebase': { db: {}, auth: { currentUser: { uid: 'p' } } }, './bookingActions': { claimUpdate, isBoardJobOfferable }, './herHours': herHours, './ownSave': ownSave(looks), './statusChange': quick, './within': { within }, './pairBlock': { needOpenPair: openPair(d) },
      './tellApproved': { tellApproved: async (b) => { told.push(b.id); } },
    });
    return { d, line, log, told, press: async () => { log.push(await takeBoardJob(job).catch((e) => statusChange.notSavedText(e) || e.message)); } };
  };
  const hour = busyFieldsOf(job), slot = { date: job.bookingDate, s: 600, e: 720, from: hour.busyFrom, until: hour.busyUntil };
  const now = (x) => { const b = x.d.docs['bookings/b']; return [b.cleanerId, b.status, b.open]; };
  const his = ['p', 'confirmed', false];
  for (const is of ['ok', 'lost', 'again']) {
    const x = await taking({ ...job }, is);
    await x.press();
    // The job and its hours on her own document, in one write (1.1.2027).
    assert.deepEqual([x.log, x.d.wrote, now(x), x.told, x.d.docs['users/p'].busySlots], [['his'], ['users/p', 'bookings/b'], his, ['b'], [slot]], is);
    assert.equal(x.d.docs['bookings/b'].cleanerName, 'דנה');
  }
  // No answer is said as that; pressed again it is his, and the client is told.
  for (const is of ['last', 'late']) {
    const x = await taking({ ...job }, is);
    await x.press();
    assert.deepEqual([x.log, x.told], [['stNoNet'], []], is);
    if (is === 'late') { await soon(60); assert.deepEqual(x.told, ['b'], 'it landed: the client is told by itself'); }
    x.line.is = 'ok';
    await x.press();
    assert.deepEqual([x.log, x.d.wrote.length, now(x)], [['stNoNet', 'his'], 2, his], is);
    assert.ok(x.told.length >= 1);
  }
  // Not pressed again: it is looked for when the line is back.
  let x = await taking({ ...job }, 'last', '[20]');
  await x.press();
  x.line.is = 'ok'; await soon(50);
  assert.deepEqual(x.told, ['b']);
  // It never left the phone, and another took it meanwhile; or it is free, and he takes it.
  for (const other of [true, false]) {
    x = await taking({ ...job }, 'down');
    await x.press(); await x.press();
    assert.deepEqual(x.log, ['stNoNet', 'stNoNet']);
    x.line.is = 'ok';
    if (other) x.d.docs['bookings/b'] = { ...job, open: false, cleanerId: 'q', status: 'confirmed' };
    await x.press();
    assert.deepEqual([x.log[2], x.told], other ? ['taken', []] : ['his', ['b']]);
  }
  // Another provider's, or one its client took down.
  for (const gone of [{ open: false, cleanerId: 'q' }, { status: 'cancelled' }]) {
    x = await taking({ ...job, ...gone }, 'ok');
    await x.press();
    assert.deepEqual([x.log, x.d.wrote, x.told], [['taken'], [], []], JSON.stringify(gone));
  }
  // Held by a phone with an old build, which takes first and approves after: his yes here approves it.
  x = await taking({ ...job, open: false, cleanerId: 'p' }, 'ok');
  await x.press();
  assert.deepEqual([x.log, x.d.docs['bookings/b'].status, x.told], [['his'], 'confirmed', ['b']]);
  // Its hour passed while the window was open: that, and not "somebody else took it".
  x = await taking({ ...job, bookingDate: ymd(new Date(Date.now() - 86400000)) }, 'ok');
  await x.press();
  assert.deepEqual([x.log, x.d.wrote, x.told], [['JOB_PAST'], [], []]);
  // She has work then, or closed those hours: said, and neither document is touched.
  for (const [more, why] of [[{ 'bookings/m': { ...job, cleanerId: 'p', open: false, status: 'confirmed', startTime: '11:00' } }, 'booked'], [{ 'users/p/diary/e': { date: job.bookingDate, startTime: '11:00', hours: 1, repeat: 'once' } }, 'blocked']]) {
    x = await taking({ ...job }, 'ok', undefined, {}, more);
    await x.press();
    assert.deepEqual([x.log, x.d.wrote, x.told, now(x)], [[`hours ${why}`], [], [], ['', 'pending', true]]);
  }
  // A request she has not answered is not in the way: taking the job turns it down.
  x = await taking({ ...job }, 'ok', undefined, {}, { 'bookings/m': { ...job, cleanerId: 'p', open: false, origin: 'direct', startTime: '11:00' } });
  await x.press();
  assert.deepEqual([x.log, now(x)], [['his'], his]);
  // A client with a block between the two (24.12.2026): said, and nothing is written.
  x = await taking({ ...job }, 'ok', undefined, { blockedBy: ['c'] });
  await x.press();
  assert.deepEqual([x.log, x.d.wrote, x.told], [['PAIR_BLOCKED'], [], []]);
  // Refused with the job still free: not "taken", and not the line either.
  x = await taking({ ...job }, 'refused');
  await x.press();
  assert.deepEqual([x.log, x.d.wrote], [['x'], []]);
});

test('"take the job" on the board: asked on the approval window first, and one yes there takes and approves it', async () => {
  const day = ymd(new Date(Date.now() + 2 * 86400000));
  const job = { status: 'pending', open: true, cleanerId: '', clientUid: 'c', clientName: 'אבי', bookingDate: day, startTime: '10:00', hours: 2, origin: 'open', addrCity: 'חיפה' };
  // From the board: the profile, with the job's number, and one window for two presses in a row.
  const went = [];
  const claimJob = run(`${cut(read('app/home.tsx'), 'const claimJob = (job: any) => {', '\n  };\n', 'the press')} return claimJob;`, { claimingRef: { current: false }, router: { push: (x) => went.push(x) }, setTimeout: () => {} });
  claimJob({ id: 'b' }); claimJob({ id: 'b' });
  assert.deepEqual(went, [{ pathname: '/profile', params: { takeJobId: 'b' } }]);
  // There: read as it is now, and nothing written.
  const src = read('app/profile.tsx');
  const opening = async (docs, line = { is: 'ok' }) => {
    const d = db_(docs, line), log = [];
    run(cut(src, 'useEffect(() => {\n    if (!askGone || !takeJobId', '}, [takeJobId, askGone]);', 'the window'), {
      useEffect: (f) => f(), askGone: true, takeJobId: 'b', autoAcceptedRef: { current: '' }, within, SAVE_WAIT_MS: 25, uid: 'p', db: {}, doc: d.doc,
      getDoc: async (r) => { const x = await d.getDoc(r); if (x.data()?.cleanerId && x.data().cleanerId !== 'p') throw denied(); return x; }, shapeJob: docShape.shapeJob, isBoardJobOfferable, logError: () => {},
      setAcceptOverlay: () => {}, setActiveTab: (x) => log.push(`tab ${x}`), setPendingConfirmBooking: (b) => log.push([b.id, b.boardUnclaimed, b.addrCity]), trNow: (k) => k, Alert: sayTo(log), sayNotSaved: (e, other) => log.push(statusChange.notSavedText(e) || other),
    });
    await soon();
    assert.deepEqual(d.wrote, []);
    return log;
  };
  assert.deepEqual(await opening({ 'bookings/b': job }), [['b', true, 'חיפה']]);
  assert.deepEqual(await opening({ 'bookings/b': { ...job, open: false, cleanerId: 'q' } }), ['openJobGone'], 'taken by another');
  assert.deepEqual(await opening({ 'bookings/b': { ...job, status: 'cancelled' } }), ['openJobGone']);
  assert.deepEqual(await opening({}), ['openJobGone']);
  assert.deepEqual(await opening({ 'bookings/b': { ...job, bookingDate: ymd(new Date(Date.now() - 86400000)) } }), ['urgentPastMsg']);
  assert.deepEqual(await opening({ 'bookings/b': { ...job, open: false, cleanerId: 'p', status: 'confirmed' } }), ['tab bookings']);
  assert.deepEqual(await opening({ 'bookings/b': job }, { is: 'down' }), ['stNoNet']);
  // The window says what the press does, and whom it turns down — only when there is somebody.
  const say = (b, bookings) => {
    return run(compileTsx(`const out = (${cut(src, 'notTakenYet(pendingConfirmBooking) && (() => {', '\n                })()', 'what it says')}); return out;`, ts.ModuleKind.ESNext), {
      h: (_t, props, ...kids) => kids.join(''), T: 'T', C: {}, notTakenYet: (x) => !!(x.boardUnclaimed || x.urgentUnclaimed), pendingConfirmBooking: b, incomingBks: bookings, requestsItDeclines, trNow: (k, p) => (p ? `${k}: ${p.who}` : k), formatJobDate: (x) => x, t: { clientWord: 'לקוח' },
    });
  };
  const ask = { id: 'a', status: 'pending', open: false, cleanerId: 'p', clientUid: 'z', clientName: 'רותי', bookingDate: day, startTime: '11:00', hours: 2, origin: 'direct' };
  assert.deepEqual(say({ ...job, id: 'b', boardUnclaimed: true }, []), ['takeJobNote']);
  assert.deepEqual(say({ ...job, id: 'b', boardUnclaimed: true }, [ask, { ...ask, id: 'a2', startTime: '15:00' }]), ['takeJobNote', `takeDeclines: רותי, ${day} 11:00`]);
  assert.deepEqual(say({ ...job, id: 'urgent_b', urgentUnclaimed: true }, [ask]), ['takeJobNote', `takeDeclines: רותי, ${day} 11:00`]);
  assert.deepEqual(say({ ...job, id: 'urgent_b', urgentUnclaimed: true }, []), ['takeJobNote']);
  // Her yes. What stops it — work of hers, or hours she closed — is lib/takeBoardJob's to find, above.
  const lines = cut(src, 'const notTakenYet =', ';\n', 'not taken yet') + handler('app/profile.tsx', 'approveBooking') + handler('app/profile.tsx', 'claimAndConfirmBoard');
  const { HoursTakenError } = await hoursLib(db_({}));
  const { sayTaken } = loadLib('lib/sayTaken.ts', { 'react-native': { Alert: { alert: (_t, m) => alerts.push(m) } }, './trNow': { trNow: (k) => k } }), alerts = [];
  const yes = async (answer) => {
    alerts.length = 0;
    const log = [], CONFIRM_SENT = new Set();
    await run(`${lines} return approveBooking;`, {
      uid: 'p', slotIsPast: () => false, incomingBks: [], CONFIRM_SENT, SHOWN_PENDING: new Set(),
      takeBoardJob: async () => { if (answer instanceof Error) throw answer; return answer; }, fetchBookingDetails: async () => ({ address: 'הרצל 5, חיפה' }), approvedToCalendar: (b) => log.push(['calendar', b.status, b.address]),
      logError: () => {}, trNow: (k) => k, Alert: sayTo(log), sayNotSaved: (e, other) => { if (e instanceof HoursTakenError) { sayTaken(e); log.push(alerts.at(-1)); } else log.push(statusChange.notSavedText(e) || other); }, t: {},
      setActiveTab: (x) => log.push(`tab ${x}`), setPendingConfirmBooking: () => log.push('closed'), setUrgentTakenByOther: (x) => log.push(`taken ${x}`),
    })({ ...job, id: 'b', boardUnclaimed: true });
    await soon();
    return [log, CONFIRM_SENT.has('b')];
  };
  const taken = [['tab bookings', 'closed', ['calendar', 'confirmed', 'הרצל 5, חיפה']], true];
  assert.deepEqual(await yes('his'), taken);
  for (const [why, says] of [['booked', 'overlapConfirmMsg'], ['blocked', 'hoursBlockedMsg'], ['unknown', 'overlapCheckFailed']]) assert.deepEqual(await yes(new HoursTakenError(why)), [[says], false]);
  assert.match(src, /const sayNotSaved = [^\n]*\n    if \(err instanceof HoursTakenError\) \{ sayTaken\(err\); return; \}/);
  // Somebody was quicker: the window says so itself, and stays. No answer: it stays, to press again.
  assert.deepEqual(await yes('taken'), [['taken true'], false]);
  assert.deepEqual(await yes(Object.assign(new Error('x'), { code: 'unavailable' })), [['stNoNet'], false]);
  assert.deepEqual(await yes(new Error('JOB_PAST')), [['urgentPastMsg', 'closed'], false]);
  assert.deepEqual(await yes(new PairBlockedError()), [['boardBlockedPair', 'closed'], false]);
});

test('an urgent request he took is his and the client hears of it once, also when the answer never came', async () => {
  const src = handler('app/profile.tsx', 'claimAndConfirmUrgent');
  const req = { id: 'r', status: 'open', clientUid: 'c', clientName: 'אבי', total: 200, hours: 2, dateStr: ymd(new Date(Date.now() + 86400000)), startTime: '10:00', paymentMethod: 'cash', expiresAt: new Date(Date.now() + 3600000).toISOString() };
  let next = async () => null;
  const asked = [];
  const claiming = async (live, is, looks, thread = {}, more = {}) => {
    const line = { is }, d = db_({ 'urgentRequests/r': live, 'users/p': { name: 'דנה' }, 'chats/c_p': thread, ...more }, line), told = [], log = [], nothing = () => {};
    const { takeHours, HoursTakenError } = await hoursLib(d);
    // A request another provider holds is not hers to read.
    const mine = (r, x) => { if (r.path === 'urgentRequests/r' && x.data()?.status === 'taken' && x.data().takenByUid !== 'p') throw denied(); return x; };
    const press = run(`${src}\n return claimAndConfirmUrgent;`, {
      CONFIRM_SENT: new Set(), SHOWN_PENDING: new Set(), setPendingConfirmBooking: () => log.push('closed'), db: {}, uid: 'p', doc: d.doc, getDoc: d.getDoc,
      getDocFromServer: async (r) => mine(r, await d.getDocFromServer(r)), runTransaction: (db, fn) => d.runTransaction(db, (tx) => fn({ ...tx, get: async (r) => mine(r, await tx.get(r)) })),
      urgentBookingId: (r, u) => `${r}_${u}`, urgentHoursOf: () => 2, cityFromAddress: () => '', CITY_COORDS: {}, ...ownSave(looks), logError: nothing,
      takeHours, sayNotSaved: (e, other) => log.push(e instanceof HoursTakenError ? e.why : statusChange.notSavedText(e) || other), within, trNow: (k) => k,
      editedInto: async (...a) => { asked.push(a); if (!next) throw new Error('no line'); return next(...a); }, handleAcceptUrgent: async (x) => { log.push(`opened ${x.id} ${x.startTime}`); },
      roomsField: rooms.roomsField, roomsOf: rooms.roomsOf, serviceListOf: () => [], busyFieldsOf, jobPhotosOf, notify: async (e) => { told.push(e.event); },
      Alert: sayTo(log), isUrgentRequestLive, needOpenPair: openPair(d), t: { urgentAlreadyTaken: 'taken', urgentPastMsg: 'past', boardBlockedPair: 'blocked', acceptRequestError: 'error' }, incomingBks: [], setActiveTab: nothing,
    });
    return { d, line, log, told, press: () => press(req) };
  };
  const hers = (x) => [x.told, x.d.docs['bookings/r_p']?.status, x.d.wrote.length];
  const once = [['urgent_claimed'], 'confirmed', 3];   // the request, the booking, and the hours on her own document
  // Her work at that hour, or hours she closed (1.1.2027): said, the request stays open and nothing is written.
  for (const [more, why] of [[{ 'bookings/m': { cleanerId: 'p', status: 'confirmed', bookingDate: req.dateStr, startTime: '11:00', hours: 2 } }, 'booked'], [{ 'users/p/diary/e': { date: req.dateStr, startTime: '11:00', hours: 1, repeat: 'once' } }, 'blocked']]) {
    const x = await claiming({ ...req }, 'ok', undefined, {}, more);
    await x.press();
    assert.deepEqual([x.log[0], x.told, x.d.wrote, x.d.docs['urgentRequests/r'].status], [why, [], [], 'open']);
  }
  // A client with a block between the two (24.12.2026): said, the screen closes, and the request stays open.
  const kept = await claiming({ ...req }, 'ok', undefined, { blockedBy: ['p'] });
  await kept.press();
  assert.deepEqual([kept.log, kept.told, kept.d.wrote, kept.d.docs['urgentRequests/r'].status], [['blocked', 'closed'], [], [], 'open']);
  // The photos stay on the request, up to 1.2 MB of them: her booking says how many (lib/BookingPhotos).
  for (const [photos, n] of [[['data:image/jpeg;base64,AA', 'data:image/jpeg;base64,BB'], 2], [undefined, 0]]) {
    const x = await claiming({ ...req, photos }, 'ok');
    await x.press();
    assert.deepEqual([x.d.docs['bookings/r_p'].photoCount, x.d.docs['bookings/r_p'].photos], [n, undefined]);
  }
  for (const is of ['ok', 'lost', 'again']) {
    const x = await claiming({ ...req }, is);
    await x.press();
    assert.deepEqual([x.log, hers(x)], [['closed'], once], is);
    await x.press();
    assert.deepEqual(hers(x), once, `${is}: pressed again`);
  }
  // No answer is said as that; pressed again it is hers, and the client is told then.
  for (const is of ['last', 'late']) {
    const x = await claiming({ ...req }, is);
    await x.press();
    assert.deepEqual([x.log, x.told], [['stNoNet'], []], is);
    if (is === 'late') { await soon(60); assert.deepEqual(hers(x), once, 'it landed: the client is told by itself'); }
    x.line.is = 'ok';
    await x.press();
    assert.deepEqual([x.log[1], x.d.docs['urgentRequests/r'].takenByUid, x.d.wrote.length], ['closed', 'p', 3], is);
    assert.ok(x.told.length >= 1 && x.told.every((e) => e === 'urgent_claimed'), is);
  }
  // Not pressed again: it is looked for when the line is back.
  let x = await claiming({ ...req }, 'last', '[20]');
  await x.press();
  x.line.is = 'ok'; await soon(50);
  assert.deepEqual(hers(x), once);
  // It never left the phone, and another took it: hers is not said, and nobody is told.
  x = await claiming({ ...req }, 'down', '[20]');
  await x.press();
  assert.deepEqual(x.log, ['stNoNet']);
  x.line.is = 'ok'; x.d.docs['urgentRequests/r'] = { ...req, status: 'taken', takenByUid: 'q' };
  await soon(50); await x.press();
  assert.deepEqual([x.log, hers(x)], [['stNoNet', 'taken', 'closed'], [[], undefined, 0]]);
  // Its hour passed while the window was open: said, the window closes, and a press after it is a press.
  x = await claiming({ ...req, dateStr: ymd(new Date(Date.now() - 86400000)) }, 'ok');
  await x.press(); await x.press();
  assert.deepEqual([x.log, hers(x)], [['past', 'closed', 'past', 'closed'], [[], undefined, 0]]);
  // Its client has just edited it: the same sheet, on the one that took its place, and said to be so.
  const edited = { ...req, status: 'cancelled' };
  asked.length = 0;
  next = async () => ({ id: 'r2', data: () => ({ ...req, startTime: '13:00', editChain: ['r'] }) });
  x = await claiming({ ...edited }, 'ok');
  await x.press();
  assert.deepEqual([x.log, asked, hers(x)], [['opened r2 13:00', 'urgentChangedNow'], [['r', 'c']], [[], undefined, 0]]);
  // None in its place, or no answer to that: as before.
  for (const none of [async () => null, undefined]) {
    next = none;
    x = await claiming({ ...edited }, 'ok');
    await x.press();
    assert.deepEqual(x.log, ['taken', 'closed']);
  }
  next = async () => null;
  // Refused while it is still open: a real refusal, and not "taken".
  x = await claiming({ ...req }, 'refused');
  await x.press();
  assert.deepEqual([x.log, hers(x)], [['error'], [[], undefined, 0]]);
});

test('what took the place of an edited request: of the same client only, wherever theirs is known', async () => {
  const find = (docs, ...a) => run(`${handler('app/profile.tsx', 'editedInto')}\n return editedInto;`, {
    db: {}, collection: (_d, c) => c, where: (...w) => w, query: (c, w) => [c, w],
    getDocs: async (q) => { assert.deepEqual(q, ['urgentRequests', ['status', '==', 'open']]); return { docs: docs.map(([id, d]) => ({ id, data: () => d })) }; },
  })(...a).then((d) => d?.id ?? null);
  const all = [['a', { clientUid: 'x', editChain: ['r'] }], ['b', { clientUid: 'c' }], ['c', { clientUid: 'c', editChain: 'r' }], ['d', { clientUid: 'c', editChain: ['q', 'r'] }]];
  assert.equal(await find(all, 'r', 'c'), 'd', 'any account can name his request in its own');
  assert.equal(await find(all.slice(0, 3), 'r', 'c'), null);
  // From an alert, on a request that cannot be read any more: whose it was is not known.
  assert.equal(await find(all, 'r'), 'a');
  assert.match(read('app/profile.tsx'), /const next = await editedInto\(acceptReqId as string\);/);
});

// 24.12.2026: "the client was told" stood there with the client's alerts off, or the server silent.
test('"on my way": the client was told only when it is known; else that it is marked, and the save is not held up', async () => {
  const src = handler('app/profile.tsx', 'confirmOnWay');
  const go = async (answer, refused = false) => {
    const log = [], live = { status: 'confirmed', cleanerId: 'p' };
    // As lib/bookingChange does (its own tests are elsewhere): told of only once it is saved.
    const changeBooking = async (_id, step, tell) => { const w = step(live); if (refused) throw denied(); Object.assign(live, w); tell(); return 'written'; };
    const work = run(`${src}\n return confirmOnWay;`, {
      onWayBusyRef: { current: false }, toStatus: (_b, w) => () => w, changeBooking, dayNotYet: () => false, within: (ms, w) => { assert.equal(ms, 4000); return within(30, w); },
      notify: (e) => { log.push(`${e.event}, ${live.status}`); return answer; }, setIncomingBks: () => log.push('card'),
      tellDayNotYet: () => {}, logError: () => {}, sayNotSaved: () => log.push('not saved'), getDoc: async () => ({ data: () => ({}) }), doc: () => ({}), db: {}, clientPhoneOf: async () => '501234567',
      trNow: (k) => k, t: { onWayBtn: '' }, Alert: { alert: (_h, text) => log.push(text) }, Linking: {},
    })({ id: 'b', clientUid: 'c', address: 'הרצל 5, חיפה', status: 'confirmed' });
    await Promise.race([work, soon(500)]);
    return log;
  };
  for (const [answer, says] of [
    [{ ok: true, sent: 1 }, 'onWaySentMsg'], [{ ok: true, sent: 0, duplicate: true }, 'onWaySentMsg'],
    [{ ok: true, sent: 0, skipped: 1 }, 'onWayMarkedMsg'], [{ ok: false, sent: 0 }, 'onWayMarkedMsg'],
  ]) assert.deepEqual(await go(Promise.resolve(answer)), ['onway, onway', 'card', says], JSON.stringify(answer));
  assert.deepEqual(await go(new Promise(() => {})), ['onway, onway', 'card', 'onWayMarkedMsg'], 'no answer: marked, and not for ever');
  assert.deepEqual(await go(Promise.resolve({ sent: 1 }), true), ['not saved']);
});

test('her own booking of the urgent request she is approving is not another job at that hour', async () => {
  const day = ymd(new Date(Date.now() + 2 * 86400000)), job = { id: 'r_p', bookingDate: day, startTime: '10:00', hours: 2, status: 'confirmed', cleanerId: 'p' };
  const { whyTaken } = await hoursLib(db_({}));
  // Saved, and its answer lost: her booking is there.
  assert.equal(whyTaken(job, [job], []), null);
  assert.equal(whyTaken(job, [job, { ...job, id: 'other' }], []), 'booked');
});

test('a cancelled cleaning posted again is on the board once, and is said to be, also when the answer never came', async () => {
  const src = cut(read('app/home.tsx'), 'const repostSeriesGroup = async', "\n  // ── The client's own cleanings", 'post again');
  const b = (id = 'b', o = {}) => ({ id, status: 'cancelled', cancelledBy: 'cleaner', clientUid: 'c', cleanerId: 'p', bookingDate: ymd(new Date(Date.now() + 5 * 86400000)), startTime: '10:00', hours: 3, total: 240, payment: 'cash', ...o });
  const posting = (is, docs = {}) => {
    const line = { is }, log = [], told = [];
    const d = db_({ 'bookings/b/private/details': { address: 'הרצל 5, חיפה', phone: '0501234567' }, 'bookings/b2/private/details': { address: 'הרצל 5, חיפה' }, ...docs }, line);
    const { writeRepostCopy } = loadLib('lib/repostCopy.ts', { 'firebase/firestore': d, './firebase': { db: {} }, './bookingOrigin': bookingOrigin });
    const readBookingDetails = details(d).readBookingDetails, notify = async (e) => { told.push(e); };
    // The check itself is of another test: here, any live job of his but the ones left out.
    const clashingRequests = async (_u, date, _s, _h, except = []) => Object.entries(d.docs).filter(([p, x]) => /^bookings\/[^/]+$/.test(p) && x.status === 'pending' && x.bookingDate === date && !except.includes(p.slice(9)));
    // The writing, one for the home screen's window and for the card in the profile (31.12.2026).
    const { repostJob, writeRepost } = loadLib('lib/repostJob.ts', {
      'firebase/firestore': d, './firebase': { db: {}, auth: { currentUser: { uid: 'c' } } }, 'react-native': { Alert: sayTo(log) }, './bookingDetails': { readBookingDetails }, './bookingOrigin': { ...bookingOrigin, serverRepostWait: () => 0 },
      './boardPlace': { boardPlace: async (x, from) => (from.lat ? { lat: from.lat, lng: from.lng } : { lat: 32.79, lng: 34.99, of: x.address }) },
      './boardJob': loadLib('lib/boardJob.ts', { './bookingAmount': bookingAmount, './cityFromAddress': { cityFromAddress: () => 'חיפה' }, './firstName': firstName, './JobPhotos': { jobPhotosOf: () => [] }, './jobUtils': { CITY_COORDS: {} }, './payWays': { awaitingState: () => '' }, './rooms': rooms }),
      './bookingSlot': bookingSlot, './clientClash': { clashingRequests }, './notify': { notify }, './privateProfile': { ownPhone: async () => '' }, './repostCopy': { writeRepostCopy }, './slowAnswer': { withSlowNotice: (_ms, p) => p },
      './statusChange': quick, './trNow': { trNow: (k) => k }, './unsentBooking': { keepUnsent: async () => {}, dropUnsent: async () => {} }, './within': { within },
    });
    const env = {
      reposting: false, setReposting: () => {}, auth: { currentUser: { uid: 'c' } }, bookingOrigin: bookingOrigin.bookingOrigin, repostCopyId: bookingOrigin.repostCopyId, startDateOf: bookingSlot.startDateOf, repostJob, writeRepost,
      readBookingDetails, clashingRequests, clashText: () => 'dup', openSameJob: (x) => log.push(`form ${x.id}`), logError: () => {}, notSavedText: statusChange.notSavedText, trNow: (k) => k,
      readCancelled: () => {}, dropCancelled: () => log.push('closed'), Alert: sayTo(log), t: { error: 'error', repostErrMsg: 'failed', repostOkMsg: 'posted', replaceOkMsg: 'posted' },
    };
    return { d, line, log, told, ...run(`${src}\n return { repostCancelledBooking, repostSeriesGroup };`, env) };
  };
  const up = (x) => Object.keys(x.d.docs).filter((p) => x.d.docs[p].status === 'pending');
  for (const is of ['ok', 'lost', 'again']) {
    const x = posting(is);
    await x.repostCancelledBooking(b());
    assert.deepEqual([x.log, up(x)], [['closed', 'posted'], ['bookings/b-r']], is);
    assert.deepEqual(x.told, [{ event: 'open_job', bookingId: 'b-r' }], 'the providers are rung about it');
    assert.equal(x.d.docs['bookings/b-r/private/details'].address, 'הרצל 5, חיפה');
  }
  // House or flat goes with the copy, and "a house" as said only when it was (30.12.2026).
  for (const [said, stands] of [[{ addrPrivate: true }, [true, true]], [{ isPrivateHouse: true }, [true, undefined]], [{ addrPrivate: false }, [false, undefined]]]) {
    const x = posting('ok');
    await x.repostCancelledBooking(b('b', said));
    assert.deepEqual([x.d.docs['bookings/b-r'].isPrivateHouse, x.d.docs['bookings/b-r'].addrPrivate], stands);
  }
  // Where it is measured from goes up with it: the point it had, else its street's (lib/boardPlace, 1.1.2027).
  for (const [had, stands] of [[{ lat: 32.05, lng: 34.76 }, [32.05, 34.76, undefined]], [{}, [32.79, 34.99, 'הרצל 5, חיפה']]]) {
    const x = posting('ok');
    await x.repostCancelledBooking(b('b', had));
    const up_ = x.d.docs['bookings/b-r'];
    assert.deepEqual([up_.lat, up_.lng, up_.of], stands);
  }
  // No answer is said as that, no later than the wait; pressed again it is found, and said to be up.
  for (const is of ['last', 'late']) {
    const x = posting(is);
    await x.repostCancelledBooking(b());
    assert.deepEqual(x.log, ['stNoNet'], is);
    if (is === 'late') await soon(60);
    x.line.is = 'ok';
    await x.repostCancelledBooking(b());
    assert.deepEqual([x.log, up(x), x.d.wrote.length], [['stNoNet', 'closed', 'posted'], ['bookings/b-r'], 2], is);
  }
  // Its address could not be read: nothing goes up without one.
  let x = posting('down');
  await x.repostCancelledBooking(b());
  assert.deepEqual([x.log, up(x)], [['stNoNet'], []]);
  // Another job of his at that hour still stops it; the server's own copy is the window's to say.
  x = posting('ok', { 'bookings/z': b('z', { status: 'pending' }) });
  await x.repostCancelledBooking(b());
  assert.deepEqual([x.log, up(x)], [['dup'], ['bookings/z']]);
  x = posting('ok', { 'bookings/b-r': b('b-r', { status: 'pending', autoReposted: true, repostedFrom: 'b' }) });
  await x.repostCancelledBooking(b());
  assert.deepEqual([x.log, x.d.wrote], [[], []]);
  x = posting('refused');
  await x.repostCancelledBooking(b());
  assert.deepEqual([x.log, up(x)], [['failed'], []]);
  // Its hour is behind him: nothing is read or written, and the form for another one opens.
  x = posting('down');
  await x.repostCancelledBooking(b('b', { bookingDate: ymd(new Date(Date.now() - 86400000)) }));
  assert.deepEqual([x.log, up(x)], [['closed', 'form b'], []]);
  // Visits called off together: the window stays, and the next press goes on from there.
  x = posting('last');
  const group = { id: 'g', seriesGroup: [b(), b('b2', { bookingDate: ymd(new Date(Date.now() + 12 * 86400000)) })] };
  await x.repostSeriesGroup(group);
  assert.deepEqual([x.log, up(x)], [['stNoNet'], ['bookings/b-r']]);
  x.line.is = 'ok';
  await x.repostSeriesGroup(group);
  assert.deepEqual([x.log, up(x)], [['stNoNet', 'closed', 'posted'], ['bookings/b-r', 'bookings/b2-r']]);
});

test('what the server did not hear of is kept on the phone and sent again, and dropped on any answer', async () => {
  const kept = {};
  const store = { getItem: async (k) => kept[k] ?? null, setItem: async (k, v) => { kept[k] = v; }, removeItem: async (k) => { delete kept[k]; } };
  const waits = [], sent = [], limits = [];
  let answer = () => { throw new TypeError('Network request failed'); };
  const auth = { currentUser: { uid: 'p', getIdToken: async () => 'token' } };
  const real = [globalThis.fetch, globalThis.setTimeout];
  // The app is closed and opened again: the same phone, the lines loaded afresh.
  const open = () => loadLib('lib/notify.ts', { '@react-native-async-storage/async-storage': store, './firebase': { auth }, './logError': { logError: () => {} }, './within': { within } });
  const list = () => JSON.parse(kept.untold_approvals ?? '[]').map((x) => [x.uid, x.id]);
  const later = async () => { for (let i = 0; i < 60; i++) await null; };
  globalThis.fetch = async (_u, o) => { const e = JSON.parse(o.body); sent.push(e.bookingId ?? e.requestId); return answer(); };
  globalThis.setTimeout = (fn, ms) => { if (ms === 2500) fn(); else if (ms === 25000 || ms === 10000) limits.push(fn); else waits.push([ms, fn]); return 1; };
  const ok = (status) => () => ({ ok: status < 400, status, json: async () => ({ sent: 1 }) });
  try {
    let n = open();
    // While it is on its way it is kept already: closed now, it is sent at the next start.
    let go; answer = () => new Promise((r) => { go = r; });
    const first = n.notify({ event: 'booking_confirmed', bookingId: 'b1' });
    await later();
    assert.deepEqual(list(), [['p', 'b1']]);
    go(ok(200)()); await first; await later();
    assert.deepEqual([list(), waits.length], [[], 0], 'it got there: nothing is kept');
    // No connection, then a server that is down: kept, and tried after a while.
    answer = () => { throw new TypeError('Network request failed'); };
    await n.notify({ event: 'booking_confirmed', bookingId: 'b2' }); await later();
    assert.deepEqual([list(), waits.map((w) => w[0])], [[['p', 'b2']], [15000]]);
    answer = ok(503);
    waits[0][1](); await later(); await later();
    assert.deepEqual([list(), waits.map((w) => w[0])], [[['p', 'b2']], [15000, 60000]]);
    // Another account on this phone does not send it.
    auth.currentUser = { uid: 'q', getIdToken: async () => 'token' };
    n = open(); sent.length = 0;
    await n.tellUntold(true);
    assert.deepEqual(sent, []);
    // His own, at the next start; a refusal is an answer as well.
    auth.currentUser = { uid: 'p', getIdToken: async () => 'token' };
    answer = ok(403);
    n = open();
    await n.tellUntold(true); await later();
    assert.deepEqual([sent, list()], [['b2'], []]);
    // Another kind of report is not kept.
    answer = () => { throw new TypeError('Network request failed'); };
    await n.notify({ event: 'onway', bookingId: 'b3' }); await later();
    assert.deepEqual(list(), []);
    // A cleaning called off, an urgent request taken and a new booking are (24.12.2026),
    // each by itself, and each goes again as what it was.
    const reports = [{ event: 'new_booking', bookingId: 'b4' }, { event: 'booking_cancelled', bookingId: 'b4' }, { event: 'urgent_claimed', requestId: 'r4' }];
    for (const e of [...reports, reports[1]]) await n.notify(e);
    await later();
    const both = () => JSON.parse(kept.untold_approvals ?? '[]').map((x) => [x.event, x.id]);
    assert.deepEqual(both(), [['new_booking', 'b4'], ['booking_cancelled', 'b4'], ['urgent_claimed', 'r4']]);
    // One kept by an older build is an approval.
    kept.untold_approvals = JSON.stringify([{ uid: 'p', id: 'old', at: Date.now() }, ...JSON.parse(kept.untold_approvals)]);
    const bodies = [];
    globalThis.fetch = async (_u, o) => { bodies.push(JSON.parse(o.body)); return ok(200)(); };
    n = open(); await n.tellUntold(true); await later();
    assert.deepEqual([bodies, both()], [[{ event: 'booking_confirmed', bookingId: 'old' }, ...reports], []]);
    // A connection that hangs: given up after 25 seconds, not sent a second time, and kept.
    bodies.length = 0; limits.length = 0;
    globalThis.fetch = (_u, o) => { bodies.push(JSON.parse(o.body)); return new Promise(() => {}); };
    const hung = n.notify(reports[1]); await later();
    limits.at(-1)();
    assert.deepEqual([(await hung).ok, bodies.length], [false, 1]);
    await later();
    assert.deepEqual(both(), [['booking_cancelled', 'b4']]);
    // An answer whose words never come: its number said it was done, and that is what is told.
    bodies.length = 0;
    const silent = (status) => async (_u, o) => { bodies.push(JSON.parse(o.body)); return { ok: status < 400, status, json: () => new Promise(() => {}) }; };
    for (const [status, said] of [[200, true], [409, false]]) {
      globalThis.fetch = silent(status);
      let got;
      void n.notify({ event: 'reschedule_ask', bookingId: 'b5' }).then((r) => { got = r; }); await later();
      limits.at(-1)(); await later();
      assert.equal(got?.ok, said, String(status));
    }
    assert.equal(bodies.length, 2, 'and not asked a second time');
    // An admin's words: whom one request had no room for get them in the next, and are counted once.
    const rounds = [];
    const room = (n) => async (_u, o) => {
      const to = JSON.parse(o.body).recipients; rounds.push(to);
      const left = to.slice(n);
      return { ok: true, status: 200, json: async () => ({ sent: Math.min(n, to.length) - (rounds.length === 1 ? 1 : 0), skipped: left.length + (rounds.length === 1 ? 1 : 0), ...(left.length ? { left } : {}) }) };
    };
    globalThis.fetch = room(2);
    assert.deepEqual(await n.broadcast('t', 'b', ['a', 'b', 'c', 'd', 'e']), { sent: 4, skipped: 1 });
    assert.deepEqual(rounds, [['a', 'b', 'c', 'd', 'e'], ['c', 'd', 'e'], ['e']]);
    // The next one was not answered: they were not told, and are said to be skipped. A server that names the same ones for ever is asked once.
    rounds.length = 0;
    globalThis.fetch = async (u, o) => { if (rounds.length) throw new TypeError('Network request failed'); return room(2)(u, o); };
    assert.deepEqual(await n.broadcast('t', 'b', ['a', 'b', 'c']), { sent: 1, skipped: 2 });
    rounds.length = 0;
    globalThis.fetch = room(0);
    assert.equal((await n.broadcast('t', 'b', ['a', 'b'])).skipped >= 2, true);
    assert.equal(rounds.length, 1);
    // One the server was told of before says so.
    globalThis.fetch = async () => ({ ok: true, status: 200, json: async () => ({ sent: 0, duplicate: true }) });
    assert.equal((await n.notify({ event: 'onway', bookingId: 'b6' })).duplicate, true);
  } finally { [globalThis.fetch, globalThis.setTimeout] = real; }
  const layout = read('app/_layout.tsx');
  assert.equal(layout.match(/void tellUntold\(true\)/g).length, 2, 'on coming back to the app, and on sign-in or start');
});
