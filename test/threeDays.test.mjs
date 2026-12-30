// What closes three days after a cleaning, as the app shows it (Ofek, 24.12.2026):
// the provider's phone, the client's address and phone, and the photos. The server's
// side of it, what is deleted and what stays: A-M-Clean/test/notify.test.mjs. The
// website's screens: test/settleWindows.test.mjs there.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as afterJob from '../.tsbuild/afterJob.mjs';
import * as chatPhoto from '../.tsbuild/chatPhoto.mjs';
import { shapeDetails } from '../.tsbuild/docShape.mjs';
import * as reportKinds from '../.tsbuild/reportKinds.mjs';
import * as statusChange from '../.tsbuild/statusChange.mjs';
import * as photoRoom from '../.tsbuild/jobPhotoRoom.mjs';
import translations from '../.tsbuild/translations.mjs';
import { loadLib, mount, parts, wordsOf } from './drawn.mjs';
import { phone, start } from './calendarPhone.mjs';

const read = (f) => fs.readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const LANGS = ['he', 'en', 'ru', 'ar', 'fr', 'hi', 'uk'];
const he = translations.he;
const C = new Proxy({}, { get: (_o, k) => String(k) });
const lang = (L = 'he') => ({ T: 'T', useAppColors: () => C, useLanguage: () => ({ t: { ...he, ...translations[L] }, lang: L, isRTL: ['he', 'ar'].includes(L) }) });
const react = (hooks) => ({ __esModule: true, default: {}, ...hooks });

// ── The provider's phone, on the client's booking ───────────────────────────
const contactLines = (hooks, { answer, opened = [], logged = [], L = 'he' } = {}) => loadLib('lib/ContactLines.tsx', {
  react: react(hooks), 'react-native': parts({ Linking: { openURL: async (u) => { opened.push(u); } } }), './LanguageContext': lang(L),
  './contact': { loadProviderPhone: answer }, './logError': { logError: (...a) => logged.push(a) },
});

test('the provider’s phone: asked of the server at the press and not before, then a number to call', async () => {
  const asked = [], opened = [];
  let give;
  const rig = mount((hooks) => contactLines(hooks, { opened, answer: (id) => { asked.push(id); return new Promise((ok, no) => { give = { ok, no }; }); } }).ProviderPhone, { bookingId: 'b7' });
  assert.deepEqual([rig.texts(), asked], [[he.phoneShow], []], 'the card is drawn with no number, and asks for none');
  rig.press(he.phoneShow);
  assert.deepEqual([rig.texts(), asked], [['…'], ['b7']]);
  assert.equal(rig.button('…').props.disabled, true, 'one press, one question');
  // No answer: said, and the way in stays.
  give.no(new Error('contact 503')); await rig.answered();
  assert.deepEqual(rig.texts(), [he.phoneShow, he.phoneShowFailed]);
  rig.press(he.phoneShow);
  give.ok('050-123 4567'); await rig.answered();
  assert.deepEqual([rig.texts(), asked], [['050-123 4567'], ['b7', 'b7']]);
  rig.press('050-123 4567');
  assert.deepEqual(opened, ['tel:0501234567']);
  // She saved none.
  const none = mount((hooks) => contactLines(hooks, { answer: async () => '' }).ProviderPhone, { bookingId: 'b8' });
  none.press(he.phoneShow); await none.answered();
  assert.deepEqual(none.texts(), [he.phoneNone]);
});

test('the question itself: her token and the booking, nothing else; a refusal and an odd answer are no number', async () => {
  const sent = [];
  let res;
  const saved = globalThis.fetch;
  globalThis.fetch = async (url, o) => { sent.push([url, JSON.parse(o.body), o.headers.Authorization]); return res; };
  try {
    const lib = (user) => loadLib('lib/contact.ts', { './firebase': { auth: { currentUser: user } }, './notify': { NOTIFY_URL: 'https://server.test' } });
    const me = lib({ getIdToken: async () => 'tok' });
    res = { ok: true, json: async () => ({ phone: ' 0501234567 ' }) };
    assert.equal(await me.loadProviderPhone('b1'), '0501234567');
    assert.deepEqual(sent, [['https://server.test/contact', { bookingId: 'b1' }, 'Bearer tok']]);
    for (const bad of [{ ok: false, status: 403 }, { ok: true, json: async () => ({}) }, { ok: true, json: async () => { throw new Error('html'); } }]) {
      res = bad;
      await assert.rejects(me.loadProviderPhone('b1'), /^Error: contact/);
    }
    await assert.rejects(lib(null).loadProviderPhone('b1'), /signed out/);
  } finally { globalThis.fetch = saved; }
});

test('closed to the provider: she reads why, and the phone stays while the job is not paid', () => {
  for (const L of LANGS) {
    const t = translations[L];
    const says = (b, props) => mount((hooks) => contactLines(hooks, { L }).ClosedContacts, { b, ...props }).texts();
    const at = '2027-01-08T23:05:00.000Z';
    assert.deepEqual(says({ phone: '0501234567', address: 'x' }), [], 'still open: nothing is said');
    assert.deepEqual(says({ closedAt: at }), [t.contactsClosed]);
    assert.deepEqual(says({ closedAt: at, phone: '0501234567' }), [t.addressClosedPhoneKept]);
    // The history has no line of its own for the number.
    assert.deepEqual(says({ closedAt: at, phone: '0501234567' }, { phone: true }), [`${L === 'he' || L === 'ar' ? '' : '\u200E'}0501234567`, t.addressClosedPhoneKept]);
    assert.ok(t.contactsClosed && t.addressClosedPhoneKept && t.contactsClosed !== t.addressClosedPhoneKept, L);
  }
});

// ── What the app reads of a closed booking ──────────────────────────────────
const details = (docs, me) => {
  const reads = [];
  const lib = loadLib('lib/bookingDetails.ts', {
    'firebase/firestore': { doc: (_db, ...p) => p.join('/'), getDoc: async (p) => { reads.push(p); if (docs[p] === 'refused') throw Object.assign(new Error('x'), { code: 'permission-denied' }); return { exists: () => !!docs[p], data: () => docs[p] }; }, setDoc: async (p, d) => { reads.push(`write ${p} ${JSON.stringify(d)}`); } },
    './firebase': { db: {}, auth: { currentUser: { uid: me } } }, './logError': { logError() {} }, './docShape': { shapeDetails }, './statusChange': statusChange,
    './jobUtils': {}, './cityFromAddress': {}, './bookingActions': {}, './detailsMove': {},
  });
  return { ...lib, reads };
};
const CLOSED = { 'bookings/b1/private/details': { closedAt: '2027-01-08T23:05:00.000Z' }, 'users/c1/private/place_b1': { address: 'הרצל 5, חריש', addrFloor: '2', notes: 'קוד 12', phone: '0521111111' } };
// Never marked done: the case the list used to wait on.
const row = { id: 'b1', status: 'confirmed', clientUid: 'c1', cleanerId: 'p1', urgentRequestId: 'r1' };

test('a closed booking: the provider gets nothing back and waits for nothing; the client still has his own address', async () => {
  // Hers: one read, his copy is not even asked for, and no waiting on an urgent one's address.
  const hers = details(CLOSED, 'p1');
  const began = Date.now();
  assert.deepEqual(await hers.withBookingDetails([row]), [{ ...row, closedAt: CLOSED['bookings/b1/private/details'].closedAt }]);
  assert.deepEqual(hers.reads, ['bookings/b1/private/details']);
  assert.ok(Date.now() - began < 1000, 'her list of past jobs does not stand still for ten seconds');
  // …and while he owes, his phone.
  const owed = details({ 'bookings/b1/private/details': { closedAt: 'x', phone: '0521111111' } }, 'p1');
  assert.deepEqual((await owed.withBookingDetails([row]))[0].phone, '0521111111');
  // His own, from the copy that only he and the management may read.
  const his = details(CLOSED, 'c1');
  const [mine] = await his.withBookingDetails([row]);
  assert.deepEqual([mine.address, mine.addrFloor, mine.notes, mine.phone], ['הרצל 5, חריש', '2', 'קוד 12', '0521111111']);
  // The management names whose copy it wants.
  assert.equal((await details(CLOSED, 'boss').fetchBookingDetails('b1', 'c1')).address, 'הרצל 5, חריש');
  // An older booking whose phone was never copied: a closed one takes no phone back.
  const old = details({ 'bookings/b2/private/details': { closedAt: 'x' } }, 'c1');
  await old.backfillClientPhone([{ id: 'b2', status: 'confirmed' }], '0521111111');
  assert.ok(!old.reads.some((r) => r.startsWith('write')), old.reads.join());
});

test('one phone, two accounts: what the client read is not shown to the provider who signs in after him, nor a closed address to an app left open', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2027-01-08T10:00:00Z') });
  const who = { uid: 'c1' }, docs = { ...CLOSED, 'urgentRequests/r1/private/details': { address: 'הרצל 5, חריש' } };
  let line = true;
  const lib = loadLib('lib/bookingDetails.ts', {
    'firebase/firestore': { doc: (_db, ...p) => p.join('/'), getDoc: async (p) => { if (!line) throw Object.assign(new Error('x'), { code: 'unavailable' }); return { exists: () => !!docs[p], data: () => docs[p] }; } },
    './firebase': { db: {}, auth: { get currentUser() { return who; } } }, './logError': { logError() {} }, './docShape': { shapeDetails }, './statusChange': statusChange,
    './jobUtils': {}, './cityFromAddress': {}, './bookingActions': {}, './detailsMove': {},
  });
  // His own address, then her sign-in with the app still open.
  assert.equal((await lib.withBookingDetails([row]))[0].address, 'הרצל 5, חריש');
  assert.equal((await lib.fetchUrgentDetails('r1')).address, 'הרצל 5, חריש');
  who.uid = 'p1'; docs['urgentRequests/r1/private/details'] = undefined;
  assert.deepEqual(await lib.withBookingDetails([row]), [{ ...row, closedAt: CLOSED['bookings/b1/private/details'].closedAt }], 'nothing of his');
  assert.deepEqual(await lib.fetchUrgentDetails('r1'), {});
  // Read while it was open, and closed that night.
  const b9 = { id: 'b9', status: 'done', clientUid: 'c1', cleanerId: 'p1' };
  docs['bookings/b9/private/details'] = { address: 'ביאליק 2, חיפה' };
  assert.equal((await lib.withBookingDetails([b9]))[0].address, 'ביאליק 2, חיפה');
  docs['bookings/b9/private/details'] = { closedAt: 'x' };
  t.mock.timers.setTime(Date.parse('2027-01-08T17:00:00Z'));
  line = false;
  assert.equal((await lib.withBookingDetails([b9]))[0].address, 'ביאליק 2, חיפה', 'no connection: on her way, she still has where to go');
  line = true;
  assert.deepEqual(await lib.withBookingDetails([b9]), [{ ...b9, closedAt: 'x' }]);
});

// ── The place on the event in her calendar ──────────────────────────────────
test('her calendar: the place goes out of the event, and the event, her own note and every other one stay', async () => {
  for (const os of ['android', 'ios']) {
    const p = phone({ os });
    const at = new Date(2026, 11, 20, 10, 0).getTime();
    const put = (id, over) => { const e = p.put({ title: 'ניקיון — אבי', location: 'הרצל 5, חריש', notes: `A&M Clean\n#${id}`, start: at, end: at + 7200e3, ...over }); p.kept[`cal_evt_P_${id}`] = e; return e; };
    const [closed, open, his] = [put('b1', { notes: 'A&M Clean\n#b1\nלהביא סולם' }), put('b2'), put('b3')];
    const doctor = p.put({ title: 'רופא', location: 'הרצל 9', start: at, end: at + 1800e3 });
    const { lib } = start(p, 'P');
    const rows = [
      { id: 'b1', cleanerId: 'P', clientUid: 'C', closedAt: 'x' },
      { id: 'b2', cleanerId: 'P', clientUid: 'C' },
      { id: 'b3', cleanerId: 'Q', clientUid: 'P', closedAt: 'x' },
    ];
    await lib.closeCalendarPlaces(rows);
    const e = p.events.get(closed);
    assert.deepEqual([e.location, e.title, e.notes, e.start, e.alarms.map((a) => a.relativeOffset)], ['', 'ניקיון — אבי', 'A&M Clean\n#b1\nלהביא סולם', at, [-60]], os);
    assert.deepEqual([open, his, doctor].map((id) => p.events.get(id).location), ['הרצל 5, חריש', 'הרצל 5, חריש', 'הרצל 9'], `${os}: a job still open, his own home, and what is not ours`);
    assert.equal(p.events.size, 4);
    // Once: a place she writes there by hand later is hers.
    e.location = 'בית קפה';
    await start(p, 'P').lib.closeCalendarPlaces(rows);
    assert.equal(p.events.get(closed).location, 'בית קפה');
  }
});

// ── Photos ──────────────────────────────────────────────────────────────────
const FROM = afterJob.PHOTOS_FROM;
const eve = new Date(`${FROM}T12:00:00Z`); eve.setUTCDate(eve.getUTCDate() - 1);
const DAY_BEFORE = eve.toISOString().slice(0, 10);

test('under a picture in a chat: told that it goes, in seven languages, and never of one sent before it was so', () => {
  const note = (at, L) => mount(() => loadLib('lib/PhotoNote.tsx', { react: react({}), './LanguageContext': lang(L), './chatPhoto': chatPhoto }).PhotoNote, { at }).texts();
  for (const L of LANGS) assert.deepEqual(note(`${FROM}T09:00:00.000Z`, L), [translations[L].chatPhotoNote], L);
  for (const at of [`${DAY_BEFORE}T09:00:00.000Z`, '', undefined, 5, 'x']) assert.deepEqual(note(at), [], String(at));
  // Midnight is Israel's: 22:30 of the last evening in Greenwich is already that day.
  assert.deepEqual(note(`${DAY_BEFORE}T22:30:00.000Z`), [he.chatPhotoNote]);
  // Whoever draws a picture of a chat draws the line under it, on both sides of the screen.
  for (const [file, n] of [['app/messages.tsx', 1], ['app/home.tsx', 2], ['app/profile.tsx', 2]]) {
    assert.equal(read(file).match(/<PhotoNote at=\{(?:m|item)\.createdAt\} \/>/g)?.length, n, file);
  }
});

test('under the photos of a job: who sees them, and that they go; the second is not said of a day before it is so', () => {
  const pics = (L) => loadLib('lib/JobPhotos.tsx', {
    react: { __esModule: true, default: {} }, 'react-native': parts(), 'react-native-safe-area-context': {}, 'expo-image': {}, './trNow': {}, './logError': {}, 'expo-image-picker': {}, 'expo-image-manipulator': {},
    './jobPhotoRoom': photoRoom, './LanguageContext': lang(L), './afterJob': afterJob,
  });
  for (const L of LANGS) {
    const t = translations[L];
    const says = (date) => wordsOf(pics(L).JobPhotosNote({ date }));
    assert.equal(says(FROM), `${t.jobPhotosNote} ${t.jobPhotosDeleteNote}`, L);
    assert.equal(says(DAY_BEFORE), t.jobPhotosNote, L);
    // Nothing is promised of the photos that are there already.
    for (const key of ['jobPhotosDeleteNote', 'chatPhotoNote']) assert.match(t[key], /3/, `${L}.${key}`);
  }
});

test('photos of a report: of the cleaning it names, or of those between the two, for the management alone', async () => {
  const pic = (x) => `data:image/jpeg;base64,${x}`;
  const bookings = {
    b1: { clientUid: 'c1', cleanerId: 'p1', photos: [pic('A'), 'https://elsewhere.test/x.jpg'], beforePhotos: [pic('B')], afterPhotos: [pic('C')] },
    b2: { clientUid: 'p1', cleanerId: 'c1', urgentRequestId: 'r1' },
    b3: { clientUid: 'c1', cleanerId: 'p9', photos: [pic('Z')] },
    b4: { clientUid: 'c2', cleanerId: 'p2', urgentRequestId: 'r1', beforePhotos: [pic('D')], afterPhotos: [pic('E')] },
    b5: { clientUid: 'c2', cleanerId: 'p2', urgentRequestId: 'r1', photos: [pic('F')] },
  };
  const requests = { r1: { photos: [pic('U')] } };
  const { reportPhotos } = loadLib('lib/reportPhotos.ts', {
    './firebase': { db: {} }, './reportKinds': reportKinds, './jobPhotoRoom': photoRoom,
    './JobPhotos': { jobPhotosOf: (x) => (Array.isArray(x) ? x.filter((p) => p.startsWith('data:')) : []) },
    'firebase/firestore': {
      collection: () => null, doc: (_db, c, id) => [c, id], where: (f, _op, v) => [f, v], query: (_c, ...w) => w,
      getDoc: async ([c, id]) => ({ data: () => (c === 'bookings' ? bookings : requests)[id] }),
      getDocs: async (w) => ({ docs: Object.values(bookings).filter((b) => w.every(([f, v]) => b[f] === v)).map((b) => ({ data: () => b })) }),
    },
  });
  assert.deepEqual(await reportPhotos({ reportedBy: 'c1', targetUid: 'p1' }), [pic('A'), pic('B'), pic('C'), pic('U')], 'not of another provider’s job');
  assert.deepEqual(await reportPhotos({ bookingId: 'b3' }), [pic('Z')]);
  // An urgent job the provider added photos to: the client's own, on the request, are shown too (30.12.2026).
  assert.deepEqual(await reportPhotos({ bookingId: 'b4' }), [pic('D'), pic('E'), pic('U')], 'the provider’s photos hide nothing');
  assert.deepEqual(await reportPhotos({ bookingId: 'b5' }), [pic('F')], 'the client’s own are on the booking: no second look');
  assert.deepEqual(await reportPhotos({ reportedBy: 'c1' }), [], 'one that names nobody');
  // The kinds that keep photos are the server's, and the server's own report has a name.
  assert.deepEqual(['cleaner', 'client', 'chat', 'review', 'bug', 'unpaid', undefined].map((type) => reportKinds.reportKeeps({ type })), [true, true, true, true, false, false, false]);
  assert.equal(reportKinds.reportKeeps({ type: 'chat', resolved: true }), false);
  assert.equal(reportKinds.REPORT_LABEL.unpaid, 'תשלום פתוח');
  assert.match(read('app/admin.tsx'), /<AdminReportPhotos /);
});

// ── What is said before it is so ────────────────────────────────────────────
test('the words of it, in seven languages: signing up, the address, the account that is deleted', () => {
  for (const key of ['phoneInBooking', 'phoneShow', 'phoneNone', 'phoneShowFailed', 'phoneWhoSees', 'nameFirstOnlyNote', 'addressPrivateNote', 'deleteAccountMsg', 'photoGone']) {
    const all = LANGS.map((L) => translations[L][key]);
    assert.ok(all.every((x) => typeof x === 'string' && x), key);
    assert.equal(new Set(all).size, LANGS.length, `${key}: each its own`);
  }
  // The address: until when, in every language.
  for (const L of LANGS) assert.match(translations[L].addressPrivateNote, /3/, L);
  // Sign-up: what becomes of the name and the phone, and the policy beside the box to tick.
  const register = read('app/register.tsx');
  for (const key of ['nameFirstOnlyNote', 'phoneWhoSees']) assert.match(register, new RegExp(`\\.${key}\\b`), key);
  assert.match(register, /privacyLink/);
  assert.match(register, /\/privacy\?lang=/);
});
