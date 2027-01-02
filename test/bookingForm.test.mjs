// The booking form, the post form and the urgent one, run as they are written
// (24.12.2026): choosing a provider while an urgent request of one's own is out,
// a send that waits for a connection, a saved address with a part missing, and
// "another hour" with the request as it was sent.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import ts from 'typescript';
import * as statusChange from '../.tsbuild/statusChange.mjs';
import { withSlowNotice } from '../.tsbuild/slowAnswer.mjs';
import { within } from '../.tsbuild/within.mjs';
import { addressGap, addressTidy } from '../.tsbuild/addressLine.mjs';
import * as bookingSlot from '../.tsbuild/bookingSlot.mjs';
import { townNamed } from '../.tsbuild/cityNames.mjs';
import { CITY_COORDS } from '../.tsbuild/jobUtils.mjs';
import { rowParts } from '../.tsbuild/rebookList.mjs';
import { ROOMS, roomsOf } from '../.tsbuild/rooms.mjs';
import translations from '../.tsbuild/translations.mjs';
import { cut } from './miniReact.mjs';
import { clashLib, fits, loadLib } from './drawn.mjs';

const read = (p) => fs.readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const home = read('app/home.tsx');
const run = (src, env) => new Function(...Object.keys(env), ts.transpileModule(src, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext } }).outputText)(...Object.values(env));
const soon = (ms = 0) => new Promise((r) => setTimeout(r, ms));
const LANGS = ['he', 'en', 'ru', 'ar', 'fr', 'hi', 'uk'];

test('the texts are there in all seven languages, with what they name', () => {
  for (const [key, vars] of [['msgNotSent', []], ['urgentSwapAsk', ['name']], ['postSwapAsk', ['when', 'name']], ['postSwapBtn', []], ['postSwapTaken', []], ['bookStillSending', []], ['bookNeverSent', ['name', 'date', 'time']], ['postNeverSent', ['date', 'time']], ['placeByDevice', []], ['placeNotChecked', []], ['bookNoNet', []], ['stNoNet', []], ['noPriceYet', []]]) {
    const all = LANGS.map((l) => translations[l][key]);
    assert.ok(all.every((x) => typeof x === 'string' && x.length > 3), key);
    assert.equal(new Set(all).size, 7, `${key}: each in its own language`);
    for (const v of vars) assert.ok(all.every((x) => x.includes(`{${v}}`)), `${key} {${v}}`);
  }
  // The booking waits in the app's memory only: he is told to keep it open, never "do not send again".
  assert.match(translations.he.bookNoNet, /השאירו את האפליקציה פתוחה/);
  assert.doesNotMatch(translations.he.bookNoNet, /אל תשלחו שוב/);
});

// ── Its own urgent request is the only thing in the way ─────────────────────

const day = '2027-01-05';
/** Whatever day the tests run on, it is the day before: what holds his hours is asked by the clock itself (lib/clientClash). */
const dayBefore = (ctx) => ctx.mock.timers.enable({ apis: ['Date'], now: new Date(2027, 0, 4, 12, 0) });
const openReq = (more = {}) => ({ clientUid: 'c', status: 'open', dateStr: day, startTime: '10:00', hours: 2, expiresAt: new Date(Date.now() + 86400000).toISOString(), createdAt: new Date().toISOString(), ...more });

async function clash({ bookings = [], urgent = [], press = 1, stands = 0 } = {}) {
  const log = { asked: [], said: [] };
  let now = new Date(2027, 0, 5, 9, 0);
  let saving = null;
  const env = {
    ...await clashLib({
      collection: (_d, c) => c, where: (...w) => w, query: (c, ...w) => ({ c, w }),
      getDocs: async ({ c, w }) => ({ docs: (c === 'bookings' ? bookings : urgent).filter((r) => w.every(([f, op, v]) => fits(r[f], op, v))).map((r) => ({ id: r.id, data: () => r })) }),
    }),
    auth: { currentUser: { uid: 'c' } }, localDateStr: day, selectedDateTime: new Date(2027, 0, 5, 10, 30), hours: 2, cleaner: { name: 'שרה' }, israelNow: () => now,
    setDayRead: () => { log.readAgain = true; },
    bookingLock: { current: true }, sendRun: { current: 0 }, setSaving: (v) => { saving = v; }, t: { ...translations.he }, trNow: (k, v) => String(translations.he[k]).replace('{name}', v?.name),
    Alert: { alert: (title, m, buttons) => { if (buttons) { log.asked.push(m); now = new Date(now.getTime() + stands * 60000); if (press === 'read') { log.on = buttons.map((b) => b.text); buttons[0].onPress(); } else buttons[press].onPress(); } else log.said.push(m); } },
  };
  const block = cut(home, '    // The urgent requests this booking takes the place of', '\n    // ── ולידציה: נותן השירות כפי שהוא עכשיו', 'the check');
  const got = await run(`return (async () => { ${block}\n return { insteadOf, insteadOfPost }; })();`, env);
  assert.equal(saving, env.bookingLock.current, 'the button says "saving" as long as it is locked, and no longer');
  return { insteadOf: got?.insteadOf ?? null, locked: env.bookingLock.current, ...log, ...(got?.insteadOfPost && { post: got.insteadOfPost }) };
}

test('only his own urgent request is in the way: asked, and it makes way for the booking', async (ctx) => {
  dayBefore(ctx);
  const one = { id: 'u1', ...openReq() };
  const yes = await clash({ urgent: [one] });
  assert.deepEqual(yes, { insteadOf: ['u1'], locked: true, asked: ['הבקשה הדחופה תבוטל והניקיון יוזמן אצל שרה.'], said: [] });
  const no = await clash({ urgent: [one], press: 0 });
  assert.deepEqual([no.insteadOf, no.locked, no.said], [null, false, []], 'left as it is, and the form can be pressed again');
  // A cleaning that is booked stands in the way as before, with or without a request beside it.
  const booked = { id: 'b1', clientUid: 'c', bookingDate: day, startTime: '11:00', hours: 2, status: 'confirmed', cleanerId: 'q' };
  for (const urgent of [[], [one]]) {
    const r = await clash({ bookings: [booked], urgent });
    // Which one, its day and its hours.
    assert.deepEqual([r.insteadOf, r.locked, r.asked, r.said], [null, false, [], ['כבר יש לך ניקיון בשעות האלה: \u20665/1\u2069 \u206611:00\u2060–\u206013:00\u2069. אפשר לבחור שעה אחרת.']]);
  }
  assert.deepEqual((await clash({ urgent: [{ ...one, startTime: '14:00' }] })).insteadOf, []);
  // The post form, the urgent one and the reposts refuse the hour as they did.
  assert.equal([...home.matchAll(/await clashingRequests\(/g)].length, 4);
  assert.equal([...read('lib/repostJob.ts').matchAll(/await clashingRequests\(/g)].length, 1);
  assert.equal([...home.matchAll(/clashText\((?:clash|got)\)/g)].length, 5, 'and each says which');
});

// 31.12.2026: the server told him to take the job off the board and choose a provider from the
// list, and the form refused him there because of that very job. The website: test/providerSide.
test('only his own job on the board is in the way: the way out is offered, by its name', async (ctx) => {
  dayBefore(ctx);
  const post = { id: 'p1', clientUid: 'c', bookingDate: day, startTime: '11:00', hours: 2, status: 'pending', open: true, cleanerId: '' };
  const said = 'יש לך מודעה בלוח לשעות האלה: \u20665/1\u2069 \u206611:00\u2060–\u206013:00\u2069. אפשר לבטל אותה ולהזמין את שרה, לערוך אותה או לבחור שעה אחרת.';
  assert.deepEqual(await clash({ bookings: [post] }), { insteadOf: [], locked: true, asked: [said], said: [], post: 'p1' });
  assert.deepEqual(await clash({ bookings: [post], press: 'read' }), { insteadOf: null, locked: false, asked: [said], said: [], on: ['סגור', 'לבטל את המודעה ולהזמין'] });
  // Two of his, or one a provider has: refused as before, each by its name.
  for (const [bookings, urgent, says] of [[[post, { ...post, id: 'p2', startTime: '09:00' }], [], /^כבר יש לך מודעה בלוח/], [[post], [{ id: 'u1', ...openReq() }], /^כבר יש לך מודעה בלוח/], [[{ ...post, cleanerId: 'q', open: false }], [], /^כבר יש לך ניקיון/]]) {
    const r = await clash({ bookings, urgent });
    assert.deepEqual([r.insteadOf, r.post, r.locked, r.asked, r.said.length, r.readAgain], [null, undefined, false, [], 1, true]);
    assert.match(r.said[0], says);
  }
  // The line under the clock says the same before he presses, and not in red.
  assert.match(home, /color: swap \? '#92400E' : '#DC2626'[^>]+>\s*\{post \? postSwapText\(clash, cleaner\?\.name \?\? ''\) : swap \?/);
});

// 31.12.2026: a "yes" after the hour had come called the job off, and booked an hour that was gone.
test('the hour came while the question stood open: said, and nothing is called off or booked', async (ctx) => {
  dayBefore(ctx);
  const post = { id: 'p1', clientUid: 'c', bookingDate: day, startTime: '11:00', hours: 2, status: 'pending', open: true, cleanerId: '' };
  for (const what of [{ bookings: [post] }, { urgent: [{ id: 'u1', ...openReq() }] }]) {
    const late = await clash({ ...what, stands: 91 });
    assert.deepEqual([late.insteadOf, late.post, late.locked, late.asked.length, late.said], [null, undefined, false, 1, [translations.he.pastTimeError]]);
    const inTime = await clash({ ...what, stands: 89 });
    assert.deepEqual([inTime.locked, inTime.said, inTime.post ?? inTime.insteadOf[0]], [true, [], what.urgent ? 'u1' : 'p1']);
  }
});

test('his own cancel of the request is a transaction, and not of one a provider took', async () => {
  const cancel = (status, gone = false) => {
    const log = [];
    const src = `${cut(home, 'async function removeUrgentRequest(', '\n}\n', 'the removal')} ${cut(home, 'function goneIfRefused(', '\n}\n', 'not there')} ${cut(home, 'async function cancelOwnUrgentRequest(', '\n}\n', 'the cancel')} return cancelOwnUrgentRequest('u1');`;
    const p = run(src, {
      db: {}, within, SAVE_WAIT_MS: 30, doc: (_d, c, id) => `${c}/${id}`, urgentDetailsRef: (id) => `urgentRequests/${id}/private`, logError: () => {},
      runTransaction: async (_d, fn) => { const w = []; await fn({ get: async () => { if (gone) throw Object.assign(new Error('no'), { code: gone }); return { exists: () => true, data: () => ({ status }) }; }, update: (r, d) => { w.push([r, d.status]); status = d.status; }, delete: (r) => w.push([r, 'deleted']) }); log.push(...w); },
    });
    return p.then(() => soon()).then(() => log, (e) => e.message);
  };
  assert.deepEqual(await cancel('open'), [['urgentRequests/u1', 'cancelled'], ['urgentRequests/u1/private', 'deleted'], ['urgentRequests/u1', 'deleted']]);
  assert.equal(await cancel('taken'), 'URGENT_TAKEN');
  // Not there any more (the rules answer "denied"): off already. No connection is not that.
  assert.deepEqual(await cancel('open', 'permission-denied'), []);
  assert.equal(await cancel('open', 'unavailable'), 'no');
  const send = home.slice(home.indexOf("setSending('sending');\n    setShowWaiting(true);"), home.indexOf('// ── Subscribe inline chat'));
  assert.match(send, /err\?\.message === 'URGENT_TAKEN'\) \{ setDayRead\(n => n \+ 1\); Alert\.alert\('', trNow\('urgentCancelTakenMsg'\)\); return; \}/);
});

// ── A send that waits ───────────────────────────────────────────────────────

/** lib/unsentBooking on a phone that is closed and opened again; `there`: what the server answers. */
function phone() {
  const kept = {};
  const store = { getItem: async (k) => kept[k] ?? null, setItem: async (k, v) => { kept[k] = v; }, removeItem: async (k) => { delete kept[k]; } };
  const server = { docs: new Set(), says: null };
  const open = () => loadLib('lib/unsentBooking.ts', {
    '@react-native-async-storage/async-storage': store, './firebase': { db: {} }, './logError': { logError: () => {} }, './bookingSlot': bookingSlot,
    'firebase/firestore': { doc: (_d, c, id) => `${c}/${id}`, getDocFromServer: async (p) => { if (server.says) throw Object.assign(new Error('x'), { code: server.says }); return { exists: () => server.docs.has(p) }; } },
  });
  return { open, server, list: () => JSON.parse(kept.unsent_bookings ?? '[]').map((x) => x.id) };
}
const one = (id, more = {}) => ({ uid: 'c', path: 'bookings', id, name: 'שרה', date: '2027-01-05', time: '10:00', ...more });

test('what may not have left the phone is looked for at the next opening, and told only when it is not there', async () => {
  const p = phone();
  let app = p.open();
  await Promise.all([app.keepUnsent(one('b1')), app.keepUnsent(one('b2')), app.keepUnsent(one('b3', { uid: 'other' }))]);
  assert.deepEqual(p.list(), ['b1', 'b2', 'b3']);
  assert.deepEqual(await app.neverSent('c'), [], 'still on its way in this run');
  await app.dropUnsent('b2');
  assert.deepEqual(p.list(), ['b1', 'b3']);
  // Opened again with no reception: nothing is said, and nothing is forgotten.
  app = p.open();
  p.server.says = 'unavailable';
  assert.deepEqual(await app.neverSent('c'), []);
  // The connection is back: the rules answer "denied" for one that is not there.
  p.server.says = 'permission-denied';
  assert.deepEqual((await app.neverSent('c')).map((x) => x.id), ['b1']);
  assert.deepEqual(await app.neverSent('c'), [], 'once');
  assert.deepEqual(p.list(), ['b1', 'b3'], 'kept until it was read');
  // One that did arrive is dropped with no word; and an urgent request past its hour is deleted by the server.
  app = p.open(); p.server.says = null; p.server.docs.add('bookings/b1');
  assert.deepEqual(await app.neverSent('c'), []);
  await app.keepUnsent(one('u1', { path: 'urgentRequests', name: '' }));
  app = p.open();
  assert.deepEqual(await app.neverSent('c', new Date(2027, 0, 5, 10, 1)), []);
  assert.deepEqual(p.list(), ['b3']);
});

test('posting to the board and an urgent request: with no connection it is said, and the form stays shut', async () => {
  for (const [what, name, from, to, env] of [
    ['post', 'jobBatch', "await keepUnsent({ uid, path: 'bookings'", 'dropUnsent(jobRef.id));', { jobRef: { id: 'x' }, dateStr: day, startStr: '10:00' }],
    ['urgent', 'reqBatch', "await keepUnsent({ uid, path: 'urgentRequests'", 'dropUnsent(reqRef.id));', { reqRef: { id: 'x' }, dateStr: day, hh: '10', mm: '00' }],
  ]) {
    const said = [], kept = [];
    let ok;
    let done = false;
    const work = run(`return (async () => { ${cut(home, from, to, what)} })();`, {
      ...env, uid: 'c', [name]: { commit: () => new Promise((r) => { ok = r; }) }, SAVE_WAIT_MS: 10, withSlowNotice, trNow: (k) => k,
      keepUnsent: async (x) => { kept.push(x.id); }, dropUnsent: async () => { kept.pop(); }, Alert: { alert: (_t, m) => said.push(m) },
    }).then(() => { done = true; });
    await soon(30);
    assert.deepEqual([said, kept, done], [['bookNoNet'], ['x'], false], what);
    ok(); await work;
    assert.deepEqual([said.length, kept], [1, []], what);
  }
});

/** The save of an edited job as it is, on a server with `docs`; every press of one form. `line`: 'ok', 'lost' (saved, run again), 'late' (saved after the wait was over). */
function editing(docs) {
  const src = cut(home, 'const sent = editsSent.current;', '\n        }));', 'the edit');
  const refused = () => Object.assign(new Error('no'), { code: 'permission-denied' });
  const editsSent = { current: [] };
  const up = [];   // the job the server is told of (open_job)
  let ids = 0;
  const land = [];
  const press = (startTime, line = 'ok') => {
    const id = `new${ids += 1}`;
    const saving = async (_d, fn) => {
      for (let again = line === 'lost'; ; again = false) {
        const w = [];
        // Held on the way: what it read is old by the time it lands, and it is run again.
        if (line === 'late') { line = 'ok'; await new Promise((r) => land.push(r)); }
        const out = await fn({ get: async (r) => { if (!docs[r]) throw refused(); return { data: () => ({ ...docs[r] }) }; }, set: (r, d) => w.push([r, d]), update: (r, d) => w.push([r, { ...docs[r], ...d }]) });
        for (const [r, d] of w) docs[r] = d;
        if (!again) return out;
      }
    };
    return run(`let postedId = jobRef.id; return (async () => { ${src} })().then(() => { up.push(postedId); });`, {
      up, within, SAVE_WAIT_MS: 15, db: {}, doc: (_d, _c, x) => x, editsSent, editJob: { id: 'old' }, jobRef: Object.assign(new String(id), { id }), detailsRef: `${id}/private`,
      // Each press a moment later, and the map with another answer (lib/boardPlace, 1.1.2027): the same job.
      jobDoc: { open: true, status: 'pending', cleanerId: '', startTime, createdAt: String(ids), lat: 32 + ids / 100, lng: 34.8 }, details: { address: 'x' }, runTransaction: saving,
    }).then(() => 'saved', (e) => statusChange.notSavedText(e) || e.message);
  };
  const board = () => Object.entries(docs).filter(([, d]) => d.status === 'pending').map(([id, d]) => `${id} ${d.startTime}`);
  return { press, board, up, landAll: async () => { for (const go of land.splice(0)) go(); await soon(5); } };
}
const posted = (more = {}) => ({ old: { open: true, status: 'pending', cleanerId: '', startTime: '10:00', ...more } });

test('an edited job whose answer was lost is saved, not "a provider took it"', async () => {
  const e = editing(posted());
  assert.equal(await e.press('12:00', 'lost'), 'saved');
  assert.deepEqual(e.board(), ['new1 12:00']);
  assert.equal(await editing(posted({ open: false, cleanerId: 'p' })).press('12:00'), 'JOB_TAKEN');
});

test('an edit that was saved after "no connection": pressed again it is saved, and with another hour that hour is written', async () => {
  const e = editing(posted());
  assert.equal(await e.press('12:00', 'late'), 'stNoNet');
  await e.landAll();
  assert.deepEqual(e.board(), ['new1 12:00']);
  assert.equal(await e.press('12:00'), 'saved');
  assert.deepEqual(e.board(), ['new1 12:00'], 'the same job, once');
  assert.equal(await e.press('15:00'), 'saved');
  assert.deepEqual(e.board(), ['new3 15:00'], 'it closed as saved with the job left at 12:00');
  // The providers are rung about the job that stands, and not about one never written (30.12.2026).
  assert.deepEqual(e.up, ['new1', 'new3']);
  assert.match(home, /\n {6}void notify\(\{ event: 'open_job', bookingId: postedId \}\);\n/);
  // Still on its way when the next one is saved: the later hour stands, whichever lands last.
  const late = editing(posted());
  await late.press('12:00', 'late');
  assert.equal(await late.press('15:00'), 'saved');
  await late.landAll();
  assert.deepEqual(late.board(), ['new2 15:00']);
  // A provider took the one that landed.
  const docs = posted();
  const taken = editing(docs);
  await taken.press('12:00', 'late'); await taken.landAll();
  Object.assign(docs.new1, { cleanerId: 'p', open: false });
  assert.equal(await taken.press('15:00'), 'JOB_TAKEN');
  // His own new job is not "a cleaning at this hour already".
  assert.match(home, /clashingRequests\(uid, dateStr, startStr, hours, editJob\?\.id \? \[editJob\.id, \.\.\.editsSent\.current\.map\(x => x\.id\)\] : \[\]\)/);
});

// ── The saved address, and the recording's seconds ──────────────────────────

test('a saved address with no floor opens its fields and the note as it is chosen', () => {
  const fill = (a) => {
    const set = {};
    const env = { addressGap, addressTidy, rowParts, townNamed, CITY_COORDS };
    for (const k of ['AddrShort', 'SelectedAddrId', 'AddrLine', 'TypedAddr', 'PickedAddr']) env[`set${k}`] = (v) => { set[k] = v; };
    const src = `${cut(home, 'const fieldsOf = (', '\n};\n', 'its fields')} ${cut(home, 'const fillFromSaved = (a: OrderAddress) => {', '\n  };\n', 'the fill')} fillFromSaved(a);`;
    run(src, { ...env, a });
    assert.equal(set.PickedAddr, set.TypedAddr, 'the floor and the flat are of this one from now on');
    return [set.AddrShort, set.TypedAddr.street, set.SelectedAddrId, ...(a.city ? [] : [set.TypedAddr.city, set.TypedAddr.floor, set.TypedAddr.apt])];
  };
  assert.deepEqual(fill({ id: 'a', city: 'חיפה', street: 'הרצל 5' }), [true, 'הרצל 5', 'a']);
  assert.deepEqual(fill({ id: 'a', city: 'חיפה', street: 'הרצל 5', floor: '2', apt: 'ב' }), [false, 'הרצל 5', 'a']);
  assert.deepEqual(fill({ id: 'a', city: 'חיפה', street: 'הרצל 5', isPrivate: true }), [false, 'הרצל 5', 'a']);
  // One kept as a single line, as the urgent form and the profile keep it: its floor and flat stand in
  // their fields, which were empty and asked to be filled (31.12.2026).
  assert.deepEqual(fill({ id: 'a', address: 'ביאליק 20, רמת גן, קומה 3, דירה 8', street: 'ביאליק 20, רמת גן, קומה 3, דירה 8', city: '', floor: '', apt: '' }), [false, 'ביאליק 20', 'a', 'רמת גן', '3', '8']);
  assert.deepEqual(fill({ id: 'a', address: 'ביאליק 20, רמת גן', street: 'ביאליק 20, רמת גן', city: '', floor: '', apt: '' }), [true, 'ביאליק 20', 'a', 'רמת גן', '', '']);
  // A town alone is a town, however it was kept; a street that is called as one is a street.
  const parts = (a) => { let p; run(`${cut(home, 'const fieldsOf = (', '\n};\n', 'its fields')} got(fieldsOf(a));`, { addressTidy, rowParts, townNamed, CITY_COORDS, a: { address: '', street: '', city: '', isPrivate: false, ...a }, got: (x) => { p = x; } }); return [p.street, p.city, p.isPrivate]; };
  for (const a of [{ address: 'רמת גן', street: 'רמת גן' }, { address: 'רמת גן', city: 'רמת גן' }, { address: 'רמת גן', street: 'רמת גן', isPrivate: true }]) assert.deepEqual(parts(a), ['', 'רמת גן', false]);
  assert.deepEqual(parts({ address: 'ירושלים, תל אביב', street: 'ירושלים', city: 'תל אביב' }), ['ירושלים', 'תל אביב', false]);
  // "ב" can be typed as a flat.
  const fields = home.slice(home.indexOf('placeholder={t.floorPh}'), home.indexOf('placeholder={t.floorPh}') + 900);
  assert.doesNotMatch(fields, /keyboardType/);
});

test('the chat after a booking shows how long it records, on both of its screens', () => {
  const chat = home.slice(home.indexOf('function InlineBookingChat('), home.indexOf('// ─── Address management helpers'));
  assert.match(chat, /\{isRecording && \([\s\S]{0,400}\{t\.recordingAudio\} \{recordingClock\}/);
  assert.equal([...home.matchAll(/recordingClock=\{inlineVoice\.clock\}/g)].length, 2);
});

test('a message that failed says that, and "no connection" only when there is none', () => {
  for (const [file, n] of [['app/home.tsx', 2], ['app/messages.tsx', 1], ['app/profile.tsx', 2]]) {
    assert.ok([...read(file).matchAll(/Alert\.alert\('', trNow\(notSavedText\(err\) \|\| 'msgNotSent'\)\);/g)].length >= n, file);
    assert.doesNotMatch(read(file), /logError\('[^']*(?:send|image|chat|write)[^']*', err\);[^}]*errNoInternet/i, file);
  }
  assert.equal(statusChange.notSavedText(Object.assign(new Error('no'), { code: 'permission-denied' })) || 'msgNotSent', 'msgNotSent');
});

// ── "Another hour" ──────────────────────────────────────────────────────────

test('nobody took it, and another hour is chosen: the form is as it was sent', async () => {
  const sent = { hours: 4, serviceType: 'חלונות + שטיפת רכב', rooms: ROOMS[1], paymentMethod: 'bit', maxPrice: 120, photos: ['p'], publicNotes: 'כלב', dateStr: day, startTime: '09:00' };
  const openForm = async ({ again, last, preset = { date: 'tomorrow', h: 15, n: 4 } }) => {
    const form = {};
    const env = {
      urgentOpen: true, urgentWaiting: false, urgentFoundName: '', urgentAgainRef: { current: again }, lastUrgentRef: { current: last }, urgentPresetRef: { current: preset },
      SecureStore: { getItemAsync: async () => 'cash' },
      setUrgentFoundName: () => {}, FORM_HOURS: 2, roomsOf, jobPhotosOf: (x) => x ?? [],
      urgentTimeDefaults: () => { form.Hours = undefined; form.Rooms = undefined; form.Hour = 8; }, resetUrgentChoices: () => {}, useEffect: (fn) => fn(),
    };
    for (const k of ['Hours', 'ServiceTypes', 'Rooms', 'Payment', 'MaxPrice', 'Address', 'Photos', 'Notes', 'Date', 'Hour']) env[`setUrgent${k}`] = (v) => { form[k] = v; };
    const src = `${cut(home, 'const fillUrgentForm = (sent: any, address: string, edit = false) => {', '\n  };\n', 'the fill')}\n${cut(home, 'useEffect(() => {\n    if (!urgentOpen) return;\n    // נלקחה', '\n  }, [urgentOpen]);', 'the opening')}`;
    run(src, env);
    await soon();
    return { form, again: env.urgentAgainRef.current };
  };
  const { form, again } = await openForm({ again: true, last: { id: 'u1', sent, address: 'הרצל 5, חיפה' } });
  assert.deepEqual(form, { Hours: 4, Rooms: ROOMS[1], Hour: 15, Date: 'tomorrow', ServiceTypes: ['חלונות', 'שטיפת רכב'], Payment: 'bit', MaxPrice: 120, Address: 'הרצל 5, חיפה', Photos: ['p'], Notes: 'כלב' });
  assert.equal(again, false, 'once');
  // Any other opening has nothing said in it: it stands on what is remembered (test/urgentEdit.test.mjs).
  const plain = (await openForm({ again: false, last: { id: 'u1', sent, address: 'הרצל 5, חיפה' } })).form;
  assert.deepEqual([plain.Address, plain.Payment, plain.ServiceTypes], [undefined, 'cash', undefined]);
  // The button of the note asks for it.
  const note = home.slice(home.indexOf("trNow('urgentNobody')"), home.indexOf("trNow('urgentPickHour')"));
  assert.match(note, /urgentAgainRef\.current = true;/);
});

test('the form opens on the last way he paid only if this provider takes it, and a repeat on its own', async () => {
  const opens = async (takes, last, prebookData = null, said = undefined) => {
    let read = null;
    run(cut(home, "  useEffect(() => {\n    if (!visible) return;\n    let on = true;\n    SecureStore.getItemAsync('last_payment_method')", '}, [visible, cleanerKey]);', 'the last way he paid'),
      { visible: true, cleanerKey: 'c1', useEffect: (fn) => fn(), SecureStore: { getItemAsync: async () => last }, setLastPay: (w) => { read = w; } });
    await soon();
    return run(`${cut(home, '  const takes: string[] =', "?? 'cash';\n", 'the way to pay it opens on')} return payment;`, { cleaner: { id: 'c1', payment: takes }, prebookData, lastPay: read, saidPay: said });
  };
  assert.equal(await opens(['cash', 'bit'], 'bit'), 'bit');
  // One she does not take lit no button, and "book" was refused.
  assert.equal(await opens(['bank', 'cash'], 'bit'), 'bank');
  assert.equal(await opens(['bit'], null), 'bit');
  assert.equal(await opens(undefined, 'bit'), 'cash');
  assert.equal(await opens(['cash', 'bit'], 'bit', { payment: 'cash' }), 'cash');
  assert.equal(await opens(['cash', 'bit'], 'bit', { payment: 'bank' }), 'bit');
  // What he chose himself stays as he chose it, though she takes it no longer: no button is lit, and "book" asks (1.1.2027).
  assert.equal(await opens(['cash'], 'cash', null, 'bit'), 'bit');
  assert.match(home, /if \(offered\.length > 0 && !offered\.includes\(payment\)\) \{\s*return Alert\.alert\(t\.error, \(t as any\)\.selectPaymentMethod/);
});
