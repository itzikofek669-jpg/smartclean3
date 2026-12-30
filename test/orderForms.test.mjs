// The form for another date and the one of a single provider, as they open (30.12.2026,
// Ofek: "what he presses … will already be marked, to save him time and presses, unless
// he changes it"; "and in repeat orders too"). The forms themselves, cut whole out of
// app/home.tsx and drawn, over the phone's real memory (test/orderPhone.mjs): on what was
// remembered, on a booking that is ordered again, and on what comes late. The urgent
// form's own are in test/urgentEdit.test.mjs; the rules, in test/orderMemory.test.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import ts from 'typescript';
import translations from '../.tsbuild/translations.mjs';
import { miniReact } from './miniReact.mjs';
import { compileTsx, elements, h, wordsOf } from './drawn.mjs';
import { lines, phone, priv, tick } from './orderPhone.mjs';

const home = fs.readFileSync(new URL('../app/home.tsx', import.meta.url), 'utf8');
const he = translations.he;
/** Everything of lib/ that has no phone in it, by its own names. */
const lib = {};
for (const f of fs.readdirSync(new URL('../.tsbuild', import.meta.url))) if (/^(?!translations)\w+\.mjs$/.test(f)) Object.assign(lib, await import(`../.tsbuild/${f}`));

const to = (from, end) => { const a = home.indexOf(from); assert.ok(a > 0, from); return home.slice(a, home.indexOf(end, a) + end.length); };
/** A form, whole, with what it stands on told to the test each time it is drawn. */
const form = (name, before, told) => {
  const src = to(`function ${name}(`, '\n}\n');
  assert.equal(src.split(before).length, 2, before);
  return src.replace(before, () => `stands({ ${told} });\n${before}`);
};
const SRC = [
  to('const MAX_BOOKING_HOUR = ', '\n'), to('const BOARD_FIRST_HOUR = ', '\n'), to('const ymdOf = ', '\n'), to('const dateOfYmd = ', '\n'), to('const bookedTypes = ', ';\n'), to('const NO_ROWS', 'isPrivate: a.isPrivate || false });\n'),
  form('PostJobModal', '  const fieldLabel = {', 'types, rooms, hours, price: budget, address: city, house: isPrivate, day: dateStr, hour, notes, photos: photos.length, valid'),
  form('BookingModal', '  if (!cleaner) return null;', 'types: serviceTypes, rooms, hours, address: [addrStreet, addrCity, addrFloor, addrApt], house: addrPrivate, edit: addrEditMode, short: addrShort, payment, hour: startHour, day: ymd(bookingDate), gone: goneSince'),
  'return { PostJobModal, BookingModal };',
].join('\n');
const JS = compileTsx(SRC, ts.ModuleKind.ESNext);

const NOW = new Date(2027, 0, 5, 9, 10);   // a Tuesday morning
const REGULAR = 'ניקיון רגיל', GLASS = 'חלונות', CAR = 'שטיפת רכב';
const at = (id, street, city, over = {}) => ({
  id, street, city, floor: '', apt: '', isPrivate: false, isPrimary: false, lastUsed: '2026-01-01',
  address: [street, city, over.floor && `קומה ${over.floor}`, over.apt && `דירה ${over.apt}`].filter(Boolean).join(', '), ...over,
});
const HOME = at('a', 'הרצל 5', 'חיפה', { floor: '2', apt: '7', isPrimary: true });
const MOTHER = at('b', 'ביאליק 2', 'חולון', { floor: '1', apt: '3' });
/** A client with these remembered, and `saved` (his home, the primary, and his mother's). */
const client = (remembered = {}, saved = [HOME, MOTHER], own = {}) => ({ 'users/c1': { role: 'client', ...own }, [priv('c1')]: { savedAddresses: saved, addresses: [], ...remembered } });
const SARA = { id: 'p1', uid: 'p1', name: 'שרה', price: 80, types: [REGULAR, GLASS], payment: ['cash', 'bit'], availabilitySet: false };

/** `name` on the screen of a phone with `docs`. `paid`: the last way he paid, on this phone. */
function open(name, docs, props = {}, { paid = null, busy = [], offline } = {}) {
  const R = miniReact();
  const it = phone(docs, { hooks: R.hooks, offline });
  const sent = [], said = [], store = { last_payment_method: paid };
  let form;
  const env = {
    h, ...lib, ...R.hooks, stands: (x) => { form = x; }, db: {}, auth: it.auth, ...it, ALL_CLEANERS: [], SAVE_WAIT_MS: 50, townTyped: (x) => ({ head: '', tail: x }), suggestTowns: () => [],
    useLanguage: () => ({ t: { ...he, types: {} }, lang: 'he', isRTL: true }), useAppColors: () => ({}), createS: () => ({}), useSafeAreaInsets: () => ({ top: 0, bottom: 0 }), Platform: { OS: 'ios' },
    trNow: (k) => he[k] ?? k, israelNow: () => new Date(NOW), Alert: { alert: (_t, m) => said.push(m) }, logError: () => {}, TYPE_ICONS: { [REGULAR]: 1, [GLASS]: 1, [CAR]: 1 },
    SecureStore: { getItemAsync: async (k) => store[k] ?? null, setItemAsync: async (k, v) => { store[k] = v; } }, useAvatar: () => null, BTN: {}, pendingBtn: () => ({}),
    useChatMessages: () => ({ messages: [], shownId: '' }), useVoice: () => ({}), jobPhotosOf: (x) => (Array.isArray(x) ? x : []), clientHeldAround: async () => [],
    getDoc: async (p) => ({ exists: () => true, data: () => (p === 'users/p1' ? { busySlots: busy } : it.docs[p]) }), clashingRequests: async () => [], ownPhone: async () => '050', keepUnsent: async () => {}, dropUnsent: async () => {},
    collection: (_d, c) => c, doc: (a, ...p) => (typeof a === 'string' ? { id: 'new', path: `${a}/new` } : p.join('/')), withSlowNotice: (_ms, p) => p,
    writeBatch: () => { const w = []; return { set: (r, d) => w.push(d), commit: async () => { sent.push(...w); } }; },
  };
  const names = new Proxy(env, {
    has: (o, k) => typeof k === 'string' && (k in o || !(k in globalThis)),
    // A part of the screen is its name; anything else that does not matter here does nothing.
    get: (o, k) => (typeof k !== 'string' ? undefined : k in o ? o[k] : /^[A-Z]/.test(k) ? k : () => undefined),
  });
  const forms = new Function('names', `with (names) { ${JS} }`)(names);
  let tree;
  let now = { visible: true, providers: [], onClose: () => { now = { ...now, visible: false }; }, onPosted: () => {}, ...(name === 'BookingModal' ? { cleaner: SARA } : {}), ...props };
  const Screen = () => { const addresses = env.useOrderAddresses(now.visible, true); return forms[name]({ ...now, addresses }); };
  const draw = () => { tree = R.flush(Screen); };
  const rig = {
    it, sent, said, store,
    get stands() { return form; },
    draw: () => { draw(); return rig; },
    async settle() { for (let n = 0; n < 12; n++) { await tick(); if (R.dirty) draw(); } return rig; },
    /** What the server has of him arrives. */
    async told() { it.tell(priv('c1')); return rig.settle(); },
    all: () => [...elements(tree)],
    async press(words) {
      const b = rig.all().find((e) => e.props.onPress && wordsOf(e.props.children) === words);
      assert.ok(b && !b.props.disabled, `"${words}" can be pressed`);
      b.props.onPress(); draw(); return rig.settle();
    },
    /** A kind of cleaning, on or off. */
    async kind(name) { rig.all().find((e) => e.props.accessibilityRole === 'checkbox' && wordsOf(e.props.children).startsWith(name)).props.onPress(); draw(); return rig.settle(); },
    async pick(tag, prop, value) { const e = rig.all().find((x) => x.type === tag); assert.ok(e, tag); e.props[prop](value); draw(); return rig.settle(); },
    async show(more) { now = { ...now, ...more }; draw(); return rig.settle(); },
    leave: R.leave,
  };
  draw();
  return rig;
}
/** Open, and everything on its way has come. */
const opened = async (...a) => { const rig = open(...a); await rig.settle(); return rig.told(); };
const LAST = { homeRooms: '4', orderAddress: MOTHER.address, orderHouse: false, orderPrice: 100, orderServices: [REGULAR, GLASS] };
const some = (rig, ...keys) => keys.map((k) => rig.stands[k]);

// ── Another date ─────────────────────────────────────────────────────────────

test('another date, a first order: a regular cleaning, ₪80, his home, a flat; the second is the first over again', async () => {
  const rig = await opened('PostJobModal', client());
  assert.deepEqual(some(rig, 'types', 'rooms', 'hours', 'price', 'address', 'house', 'valid'), [[REGULAR], null, 2, 80, HOME.address, false, true]);
  await rig.kind(GLASS); await rig.press('₪100');
  await rig.pick('RoomsRow', 'onPick', '4');
  const field = rig.all().filter((e) => e.type === 'TextInput')[0];
  field.props.onChangeText(MOTHER.address); rig.draw();
  await rig.press(he.postJobBtn);
  assert.deepEqual([rig.sent[0].serviceTypes, rig.sent[0].rooms, rig.sent[0].pricePerHour, rig.sent[1].address], [[REGULAR, GLASS], '4', 100, MOTHER.address]);
  assert.deepEqual(rig.it.writes.filter(([, d]) => 'orderAddress' in d).map(([, d]) => d), [{ orderAddress: MOTHER.address, orderHouse: false, orderPrice: 100, orderServices: [REGULAR, GLASS] }]);
  await rig.told();
  // Opened again: only the day is left to choose, and the send.
  await rig.show({ visible: true });
  assert.deepEqual(some(rig, 'types', 'rooms', 'hours', 'price', 'address', 'house', 'valid'), [[REGULAR, GLASS], '4', lib.ROOM_HOURS['4'], 100, MOTHER.address, false, true]);
  rig.leave();
});

test('another date: what comes after the form has opened lights then, and never over what he has done', async () => {
  const docs = client({ ...LAST });
  docs.hold = true;
  const rig = open('PostJobModal', docs);
  await rig.settle();
  assert.deepEqual(some(rig, 'types', 'rooms', 'price', 'address', 'house'), [[REGULAR], null, 80, '', true]);
  await rig.press('₪90'); await rig.kind(REGULAR);   // the one press that takes it off
  assert.deepEqual(rig.stands.types, []);
  docs.hold = false;
  await rig.told();
  assert.deepEqual(some(rig, 'types', 'rooms', 'price', 'address', 'house'), [[], '4', 90, MOTHER.address, false]);
  rig.leave();
  const typed = open('PostJobModal', Object.assign(docs, { hold: true }));
  typed.all().filter((e) => e.type === 'TextInput')[0].props.onChangeText('סוקולוב 9, רמת גן'); typed.draw();
  docs.hold = false;
  await typed.settle(); await typed.told();
  assert.deepEqual(some(typed, 'types', 'address', 'house'), [[REGULAR, GLASS], 'סוקולוב 9, רמת גן', true], 'his mother\'s flat says nothing of another address');
  typed.leave();
});

test('another date: the address it opens on — no longer saved, with no number, none saved, no network', async () => {
  const on = async (docs, o) => { const rig = await opened('PostJobModal', docs, {}, o); const out = some(rig, 'address', 'house', 'valid'); rig.leave(); return out; };
  assert.deepEqual(await on(client(LAST)), [MOTHER.address, false, true]);
  assert.deepEqual(await on(client(LAST, [HOME])), [HOME.address, false, true], 'he deleted it: the primary');
  const street = at('c', 'סוקולוב', 'רמת גן');
  assert.deepEqual(await on(client({ orderAddress: street.address }, [HOME, street])), [street.address, true, false], 'as it was; what is missing is asked at the send, as before');
  assert.deepEqual(await on(client({}, [], { address: 'סוקולוב 9, רמת גן', isPrivate: true })), ['סוקולוב 9, רמת גן', true, true], 'none saved: his home');
  assert.deepEqual(await on(client({}, [], { city: 'רמת גן' })), ['רמת גן', true, false], 'the town he signed up with');
  assert.deepEqual(await on(client(LAST), { offline: true }), ['', true, false]);
  // His own is a house, and the job is at his mother's flat; and the other way round, as he said it.
  assert.deepEqual((await on(client({ orderAddress: MOTHER.address }, undefined, { isPrivate: true })))[1], false);
  const yard = at('d', 'הדקל 3', 'חריש');
  assert.deepEqual((await on(client({ orderAddress: yard.address, orderHouse: true }, [HOME, yard], { isPrivate: false })))[1], true);
});

// ── The same job to all of them again ────────────────────────────────────────

const JOB = {
  id: 'old', clientUid: 'c1', serviceTypes: [GLASS, REGULAR], serviceType: `${GLASS} + ${REGULAR}`, rooms: '3', hours: 5, startTime: '15:30', bookingDate: '2027-01-04', address: 'סוקולוב 9, רמת גן, קומה 4, דירה 12',
  isPrivateHouse: false, pricePerHour: 90, payment: 'bit', publicNotes: 'יש חתול', notes: 'הקוד 1234', photos: ['p'],
};

test('the same job again, for another day: all it had, at its own hour; its private notes stay private', async () => {
  const rig = await opened('PostJobModal', client(LAST), { sameAs: JOB, openJobs: [{ id: 'x' }] });
  const { valid, ...all } = rig.stands;
  assert.deepEqual(all, { types: [GLASS, REGULAR], rooms: '3', hours: 5, price: 90, address: JOB.address, house: false, day: '2027-01-05', hour: 15.5, notes: 'יש חתול', photos: 1 });
  assert.ok(valid, 'the form itself, whole, and not the list of those that wait');
  await rig.press(he.postJobBtn);
  assert.deepEqual([rig.sent[0].payment, rig.sent[0].startTime, rig.sent[1].notes], ['bit', '15:30', 'יש חתול']);
  rig.leave();
});

test('the same job again: what it did not have comes from the last order, and only then from a first one', async () => {
  const bare = { id: 'old', clientUid: 'c1', serviceType: 'סוג שאין', startTime: '08:00' };
  const rig = await opened('PostJobModal', client(LAST), { sameAs: bare });
  assert.deepEqual(some(rig, 'types', 'rooms', 'hours', 'price', 'address', 'house', 'day', 'hour'),
    [[REGULAR, GLASS], '4', lib.ROOM_HOURS['4'], 100, MOTHER.address, false, '2027-01-06', 8], 'its hour has passed today: tomorrow');
  rig.leave();
  const first = await opened('PostJobModal', client(), { sameAs: bare });
  assert.deepEqual(some(first, 'types', 'rooms', 'hours', 'price', 'address'), [[REGULAR], null, 2, 80, HOME.address]);
  first.leave();
});

// The push that nobody took it (lib/jobNews jobAgainForm): its day is blank, for him to choose.
test('a job nobody took, on another day: its own, and what it did not have from the last order; sent, it is a new order', async () => {
  const again = (job, details) => lib.jobAgainForm('old', { clientUid: 'c1', ...job }, details);
  const rig = await opened('PostJobModal', client(LAST), { editJob: again(JOB, { address: JOB.address, notes: 'יש חתול' }) });
  assert.deepEqual(some(rig, 'types', 'rooms', 'hours', 'price', 'address', 'house', 'hour', 'notes', 'photos', 'valid'),
    [[GLASS, REGULAR], '3', 5, 90, JOB.address, false, 15.5, 'יש חתול', 1, false], 'all but the day');
  rig.leave();
  const bare = again({ serviceType: 'סוג שאין', startTime: '08:00' }, {});
  const docs = client(LAST);
  const it = await opened('PostJobModal', docs, { editJob: bare });
  assert.deepEqual(some(it, 'types', 'rooms', 'hours', 'price', 'address', 'house', 'hour', 'valid'),
    [[REGULAR, GLASS], '4', lib.ROOM_HOURS['4'], 100, MOTHER.address, false, 8, false]);
  await it.pick('CalendarPicker', 'onChange', new Date(2027, 0, 8));
  assert.deepEqual(some(it, 'day', 'valid'), ['2027-01-08', true]);
  await it.press('₪120');
  await it.press(he.postJobBtn);
  assert.deepEqual([it.sent[0].bookingDate, it.sent[0].startTime, docs[priv('c1')].orderPrice], ['2027-01-08', '08:00', 120], 'and the next one opens on it');
  it.leave();
  const first = await opened('PostJobModal', client(), { editJob: bare });
  assert.deepEqual(some(first, 'types', 'rooms', 'hours', 'price', 'address'), [[REGULAR], null, 2, 80, HOME.address]);
  first.leave();
});

test('its way there: read whole from its private half, once the window before it has gone; not for another account', async () => {
  const run = async (stored, { leaves } = {}) => {
    const log = [], auth = { currentUser: { uid: 'c1' } };
    const set = (k) => (v) => log.push([k, typeof v === 'string' ? v.split(':')[0] : v]);
    const openSameJob = new Function('env', `with (env) { ${ts.transpileModule(to('const openSameJob = async (b: any) => {', '\n  };\n'), { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText} return openSameJob; }`)({
      auth, SHEET_EXIT_MS: 5, SAVE_WAIT_MS: 20, within: lib.within, storedDetails: stored, logError: (w) => log.push(w), openNewPostJob: () => log.push('plain'),
      setEditJob: set('edit'), setPostPreset: set('preset'), setPostSameAs: set('same'), setPostJobKey: set('key'), setPostJobOpen: set('open'),
    });
    const going = openSameJob({ id: 'old', address: '', hours: 5 });
    if (leaves) auth.currentUser = { uid: 'c2' };
    await going;
    return log;
  };
  const open_ = (same) => [['edit', null], ['preset', null], ['same', same], ['key', 'again'], ['open', true]];
  assert.deepEqual(await run(async () => ({ address: JOB.address })), open_({ id: 'old', address: JOB.address, hours: 5 }));
  assert.deepEqual(await run(async () => { throw new Error('x'); }), ['home:sameJob', ...open_({ id: 'old', address: '', hours: 5 })], 'no network: on all the rest, and the address of the last order');
  assert.deepEqual((await run(() => new Promise(() => {}))).slice(1), open_({ id: 'old', address: '', hours: 5 }), 'nor does it wait for ever');
  assert.deepEqual(await run(async () => ({ address: 'א 1, חיפה' }), { leaves: true }), []);
  // Both ways to it: the hour had passed, and the management called it off.
  assert.equal([...home.matchAll(/void openSameJob\(b\);/g)].length, 2);
});

test('a job being edited keeps its own, whatever is remembered', async () => {
  const rig = await opened('PostJobModal', client(LAST), { editJob: { ...JOB, rooms: undefined, pricePerHour: 0 } });
  assert.deepEqual(some(rig, 'types', 'rooms', 'hours', 'price', 'address', 'house', 'day', 'hour', 'notes'),
    [[GLASS, REGULAR], null, 5, 0, JOB.address, false, '2027-01-04', 15.5, 'הקוד 1234']);
  rig.leave();
});

// ── One provider ─────────────────────────────────────────────────────────────

test('one provider: on the last kinds of those she offers, the rooms, the last address whole, the last way he paid', async () => {
  const rig = await opened('BookingModal', client(LAST), {}, { paid: 'bit' });
  const { day, hour, ...all } = rig.stands;
  assert.deepEqual(all, { types: [REGULAR, GLASS], rooms: '4', hours: lib.ROOM_HOURS['4'], address: ['ביאליק 2', 'חולון', '1', '3'], house: false, edit: false, short: false, payment: 'bit', gone: [] });
  assert.ok(day && hour);
  // Closed and opened on another one, in the same visit to the app: it opened on no address.
  rig.all().find((e) => e.type === 'AppWindow').props.onRequestClose(); rig.draw();
  await rig.show({ visible: true, cleaner: { ...SARA, id: 'p2', uid: 'p2', types: [CAR] } });
  assert.deepEqual(some(rig, 'types', 'address', 'edit'), [[CAR], ['ביאליק 2', 'חולון', '1', '3'], false]);
  rig.leave();
  const first = await opened('BookingModal', client());
  assert.deepEqual(some(first, 'types', 'rooms', 'hours', 'address', 'payment'), [[REGULAR], null, 2, ['הרצל 5', 'חיפה', '2', '7'], 'cash']);
  first.leave();
});

test('one provider: an address with a part missing opens its fields and the note; a late list never goes over what he typed', async () => {
  const half = at('c', 'סוקולוב 9', 'רמת גן');
  const rig = await opened('BookingModal', client({ orderAddress: half.address }, [HOME, half]));
  assert.deepEqual(some(rig, 'address', 'edit', 'short'), [['סוקולוב 9', 'רמת גן', '', ''], true, true]);
  rig.leave();
  // The form for another date was told it is a house: nothing is missing here.
  const house = await opened('BookingModal', client({ orderAddress: half.address, orderHouse: true }, [HOME, half]));
  assert.deepEqual(some(house, 'address', 'house', 'edit', 'short'), [['סוקולוב 9', 'רמת גן', '', ''], true, false, false]);
  house.leave();
  const docs = client(LAST);
  docs.hold = true;
  const slow = open('BookingModal', docs);
  await slow.settle();
  assert.deepEqual(some(slow, 'address', 'edit', 'short'), [['', '', '', ''], true, false]);
  await slow.pick('AddressAutocomplete', 'onChange', 'הדקל 3, חריש');
  docs.hold = false;
  await slow.told();
  assert.deepEqual(some(slow, 'address', 'types', 'edit'), [['הדקל 3', 'חריש', '', ''], [REGULAR, GLASS], true]);
  slow.leave();
  const none = await opened('BookingModal', client({}, []));
  assert.deepEqual(some(none, 'address', 'edit', 'short'), [['', '', '', ''], true, false]);
  none.leave();
});

// ── Book again ───────────────────────────────────────────────────────────────

const PAST = {
  id: 'b', cleanerId: 'p1', serviceTypes: [GLASS, REGULAR], rooms: '3', hours: 6, origHours: 5, startTime: '14:00', addrStreet: 'סוקולוב 9', addrCity: 'רמת גן', addrFloor: '4', addrApt: '12', addrPrivate: false,
  address: 'סוקולוב 9, רמת גן, קומה 4, דירה 12', payment: 'cash',
};

test('book again: that booking\'s own, whole, and its hour when she is free at it', async () => {
  const rig = await opened('BookingModal', client(LAST), { prebookData: PAST }, { paid: 'bit' });
  const { day, ...all } = rig.stands;
  assert.deepEqual(all, { types: [GLASS, REGULAR], rooms: '3', hours: 5, address: ['סוקולוב 9', 'רמת גן', '4', '12'], house: false, edit: false, short: false, payment: 'cash', hour: 14, gone: [] });
  rig.leave();
  // She has a cleaning then: her first free hour, as in any booking.
  const busy = await opened('BookingModal', client(LAST), { prebookData: PAST }, { busy: [{ date: day, s: 13 * 60, e: 16 * 60 }] });
  assert.equal(busy.stands.day, day);
  assert.equal(busy.stands.hour, 16);
  busy.leave();
});

test('book again: what it did not have, or what cannot be used any more, is filled from the last order', async () => {
  // From the board: no floor and no flat, a kind she stopped doing, a way she no longer takes, no rooms and no length.
  const bare = { id: 'b', cleanerId: 'p1', serviceType: CAR, address: 'ביאליק 2, חולון', payment: 'paybox', startTime: '10:00' };
  const rig = await opened('BookingModal', client(LAST), { prebookData: bare }, { paid: 'bit' });
  const { day, ...all } = rig.stands;
  assert.deepEqual(all, { types: [REGULAR, GLASS], rooms: '4', hours: lib.ROOM_HOURS['4'], address: ['ביאליק 2', 'חולון', '1', '3'], house: false, edit: false, short: false, payment: 'bit', hour: 10, gone: [CAR] });
  rig.leave();
  // An address that is nobody's saved door: as it was, with its fields open. Never his own home in its place.
  const far = await opened('BookingModal', client(LAST), { prebookData: { ...bare, address: 'הדקל 3, חריש', addrCity: 'חריש' } });
  assert.deepEqual(some(far, 'address', 'edit', 'short'), [['הדקל 3', 'חריש', '', ''], true, true]);
  far.leave();
  // No address at all: the one he ordered to last.
  const lost = await opened('BookingModal', client(LAST), { prebookData: { ...bare, address: '' } });
  assert.deepEqual(some(lost, 'address', 'edit'), [['ביאליק 2', 'חולון', '1', '3'], false]);
  lost.leave();
  // A house on the board, booked again of her.
  const yard = await opened('BookingModal', client(LAST), { prebookData: { ...bare, address: 'הדקל 3, חריש', addrCity: 'חריש', isPrivateHouse: true } });
  assert.deepEqual(some(yard, 'address', 'house', 'short'), [['הדקל 3', 'חריש', '', ''], true, false]);
  yard.leave();
});

test('book again, and then a new booking of another: nothing of the repeat stays', async () => {
  const rig = await opened('BookingModal', client(LAST), { prebookData: PAST }, { paid: 'bit' });
  await rig.kind(GLASS);
  assert.deepEqual(rig.stands.types, [REGULAR]);
  rig.all().find((e) => e.type === 'AppWindow').props.onRequestClose(); rig.draw();
  await rig.show({ visible: true, prebookData: null });
  assert.deepEqual(some(rig, 'types', 'rooms', 'hours', 'address', 'payment'), [[REGULAR, GLASS], '4', lib.ROOM_HOURS['4'], ['ביאליק 2', 'חולון', '1', '3'], 'bit']);
  rig.leave();
});

test('another account on the same phone: the open form lets go of all of the first one\'s', async () => {
  const docs = { ...client(LAST), 'users/c2': { role: 'client' }, [priv('c2')]: {} };
  const rig = await opened('PostJobModal', docs);
  assert.equal(rig.stands.address, MOTHER.address);
  rig.it.signIn('c2'); rig.draw(); await rig.settle();
  assert.deepEqual(some(rig, 'types', 'rooms', 'price', 'address', 'house'), [[REGULAR], null, 80, '', true]);
  rig.leave();
});

test('the one list of the three forms: ahead for a client, the last read stands, and nobody else\'s', async () => {
  const R = miniReact(), docs = client(LAST);
  const it = phone(docs, { hooks: R.hooks });
  let on = { open: false, client: false }, got;
  const draw = () => { got = R.flush(() => it.useOrderAddresses(on.open, on.client)); };
  const settle = async () => { for (let n = 0; n < 6; n++) { await tick(); if (R.dirty) draw(); } };
  draw(); await settle();
  assert.equal(got.rows, null, 'a visitor, or a provider: nothing is read');
  on = { open: false, client: true }; draw(); await settle();
  assert.deepEqual(lines(got.rows), [MOTHER.address, HOME.address], 'before any form has opened');
  // He ordered elsewhere on the website meanwhile: the form he opens now knows.
  docs[priv('c1')].orderAddress = HOME.address;
  on = { open: true, client: true }; draw(); await settle();
  assert.equal(got.rows[0].address, HOME.address);
  const same = got;
  draw();
  assert.equal(got, same, 'the same list while nothing changed: no form is drawn for it');
  it.auth.currentUser = { uid: 'c2' }; draw();
  assert.equal(got.rows, null);
  R.leave();
});
