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
import { busyWindowsOn } from '../.tsbuild/cleanerTraits.mjs';
import { cut, miniReact } from './miniReact.mjs';
import { clashLib, compileTsx, elements, h, keyboard, loadLib, screenPart, wordsOf, windowParts } from './drawn.mjs';
import { lines, phone, priv, tick } from './orderPhone.mjs';

const home = fs.readFileSync(new URL('../app/home.tsx', import.meta.url), 'utf8');
const he = translations.he;
/** Everything of lib/ that has no phone in it, by its own names. */
const lib = {};
const clashes = await clashLib({});
for (const f of fs.readdirSync(new URL('../.tsbuild', import.meta.url))) if (/^(?!translations)\w+\.mjs$/.test(f)) Object.assign(lib, await import(`../.tsbuild/${f}`));

const to = (from, end) => { const a = home.indexOf(from); assert.ok(a > 0, from); return home.slice(a, home.indexOf(end, a) + end.length); };
/** A form, whole, with what it stands on told to the test each time it is drawn. */
const form = (name, before, told) => {
  const src = to(`function ${name}(`, '\n}\n');
  assert.equal(src.split(before).length, 2, before);
  return src.replace(before, () => `stands({ ${told} });\n${before}`);
};
const SRC = [
  to('const MAX_BOOKING_HOUR = ', '\n'), to('const BOARD_FIRST_HOUR = ', '\n'), to('const ymdOf = ', '\n'), to('const dateOfYmd = ', '\n'), to('const bookedTypes = ', ';\n'), to('const NO_ROWS', '\n};\n'), to('function toCleaner(', '\n}\n'),
  form('PostJobModal', '  const fieldLabel = {', 'types, rooms, hours, price: budget, address: city, house: isPrivate, day: dateStr, hour, notes, photos: photos.length, valid'),
  form('BookingModal', '  if (!cleaner) return null;', 'types: serviceTypes, rooms, hours, address: [addrStreet, addrCity, addrFloor, addrApt], house: addrPrivate, edit: addrEditMode, short: addrShort, payment, hour: startHour, day: ymd(bookingDate), gone: goneSince'),
  'return { PostJobModal, BookingModal };',
].join('\n');
const JS = compileTsx(SRC, ts.ModuleKind.ESNext);

const NOW = new Date(2027, 0, 5, 9, 10);   // a Tuesday morning
let clock = NOW;   // moved by a test for its own time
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

/** The real lib/leaveAsk on a screen's hooks; what it asks goes to `asked`. */
const leaveLib = (hooks, asked) => loadLib('lib/leaveAsk.ts', { react: hooks, 'react-native': { Alert: { alert: (title, _m, buttons) => asked.push({ title, buttons }) } }, './trNow': { trNow: (k) => he[k] } });

/** `name` on the screen of a phone with `docs`. `paid`: the last way he paid, on this phone. */
function open(name, docs, props = {}, { paid = null, busy = [], hers = {}, offline, held = async () => [], clash = async () => [] } = {}) {
  const R = miniReact();
  const it = phone(docs, { hooks: R.hooks, offline }), keys = keyboard(R.hooks);
  const sent = [], said = [], asked = [], store = { last_payment_method: paid };
  let form;
  // Her document, as the server has it: what the list showed, until a test changes it (1.1.2027).
  let her = { role: 'cleaner', ...SARA, busySlots: busy, ...hers };
  const readOne = async (p) => { const d = p === 'users/p1' ? her : it.docs[p]; return { id: p.split('/').pop(), exists: () => !!d, data: () => d }; };
  const env = {
    h, ...lib, ...R.hooks, useFieldOnTop: keys.useFieldOnTop, ...leaveLib(R.hooks, asked), stands: (x) => { form = x; }, db: {}, auth: it.auth, ...it, ALL_CLEANERS: [], SAVE_WAIT_MS: 50, townTyped: (x) => ({ head: '', tail: x }), suggestTowns: () => [],
    useLanguage: () => ({ t: { ...he, types: {} }, lang: 'he', isRTL: true }), useAppColors: () => ({}), createS: () => ({}), useSafeAreaInsets: () => ({ top: 0, bottom: 0 }), Platform: { OS: 'ios' },
    trNow: (k) => he[k] ?? k, israelNow: () => new Date(clock), Alert: { alert: (_t, m) => said.push(m) }, logError: () => {}, TYPE_ICONS: { [REGULAR]: 1, [GLASS]: 1, [CAR]: 1 },
    SecureStore: { getItemAsync: async (k) => store[k] ?? null, setItemAsync: async (k, v) => { store[k] = v; } }, useAvatar: () => null, BTN: {}, PixelRatio: windowParts.PixelRatio, priceChipBox: windowParts.priceChipBox, pendingBtn: () => ({}),
    useChatMessages: () => ({ messages: [], shownId: '' }), useHoldToRecord: () => ({}), useVoice: () => ({}), jobPhotosOf: (x) => (Array.isArray(x) ? x : []), ...clashes, clientHeldAround: held,
    getDoc: readOne, herNow: async () => (await readOne('users/p1')).data(), clashingRequests: clash, ownPhone: async () => '050', keepUnsent: async () => {}, dropUnsent: async () => {},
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
    it, sent, said, asked, store, keys,
    get up() { return now.visible; },
    /** The form closed by hand: a swipe or Android's Back; its close button; and, in the form of one provider, "cancel" under it. */
    async shut(way = 'swipe') {
      const at = rig.all();
      if (way === 'swipe') at.find((e) => e.type === 'AppWindow').props.onRequestClose();
      else at.find((e) => (way === 'button' ? e.type === 'HeaderButton' : e.type === 'TouchableOpacity' && wordsOf(e.props.children) === he.cancel)).props.onPress();
      draw(); return rig.settle();
    },
    /** What he answers when he is asked. */
    async answer(words) { asked.at(-1).buttons.find((b) => b.text === words).onPress?.(); draw(); return rig.settle(); },
    get stands() { return form; },
    /** She changed something, and this form has not heard. null: her account is gone. */
    changes(more) { her = more && { ...her, ...more }; },
    /** Every word on the screen. */
    words: () => rig.all().map((e) => wordsOf(e.props?.children)).join(' | '),
    draw: () => { draw(); return rig; },
    async settle() { for (let n = 0; n < 12; n++) { await tick(); if (R.dirty) draw(); } return rig; },
    /** What the server has of him arrives. */
    async told() { it.tell(priv('c1')); return rig.settle(); },
    all: () => [...elements(tree)],
    async press(words) {
      // The chosen address stands twice, on its button and on the row under them (1.1.2027): the row is the one that opens the fields.
      const those = rig.all().filter((e) => e.props.onPress && wordsOf(e.props.children) === words), b = those.find((e) => e.props.accessibilityHint) ?? those[0];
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

// 31.12.2026, seen on an iPhone: a flat was lit, he typed another address over it, and the job went up as a private house.
test('another date: what is lit stays as he writes another address over it, whether a flat or a house', async () => {
  const over = async (docs, lines) => {
    const rig = await opened('PostJobModal', docs);
    const lit = [rig.stands.house];
    for (const line of lines) { rig.all().filter((e) => e.type === 'TextInput')[0].props.onChangeText(line); rig.draw(); lit.push(rig.stands.house); }
    await rig.press(he.postJobBtn);
    const out = [lit, rig.sent[0].isPrivateHouse, rig.sent[0].addrPrivate, docs[priv('c1')].orderHouse];
    await rig.told(); await rig.show({ visible: true });
    out.push(rig.stands.house);
    rig.leave();
    return out;
  };
  const typed = ['סוקולוב', 'סוקולוב 7, רמת גן'];
  // Kept as he saw it; and the next form opens on that.
  assert.deepEqual(await over(client(), typed), [[false, false, false], false, undefined, false, false]);
  const yard = at('d', 'הדקל 3', 'חריש', { isPrivate: true });
  // A house nobody said of the new address: on the job as it is lit, and passed on to nobody.
  assert.deepEqual((await over(client({}, [yard]), typed)).slice(0, 3), [[true, true, true], true, undefined]);
  // What is known of the address he wrote comes first.
  assert.deepEqual((await over(client({}, [HOME, yard]), [yard.address])).slice(0, 2), [[false, true], true]);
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

test('its way there: the form opens at once on the booking in hand, and its address comes into it; not for another account', async () => {
  const run = async (stored, { leaves, b = { id: 'old', address: '', hours: 5 }, first = false } = {}) => {
    const log = [], auth = { currentUser: { uid: 'c1' } };
    let same = null, turn = null;
    const set = (k) => (v) => log.push([k, typeof v === 'string' ? v.split(':')[0] : v]);
    const openSameJob = new Function('env', `with (env) { ${ts.transpileModule(to('const openSameJob = (b: any) => {', '\n  };\n'), { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText} return openSameJob; }`)({
      auth, openInTurn: (open) => { turn = new Promise((go) => setTimeout(() => { open(); go(); }, 5)); }, SAVE_WAIT_MS: 30, within: lib.within, storedDetails: stored, logError: (w) => log.push(w), openNewPostJob: () => log.push('plain'),
      setPostSameAs: (v) => { const was = same; same = typeof v === 'function' ? v(same) : v; if (same !== was) log.push(['same', same]); },
      setEditJob: set('edit'), setPostPreset: set('preset'), setPostJobKey: set('key'), setPostJobOpen: set('open'),
    });
    openSameJob(b);
    if (leaves) auth.currentUser = { uid: 'c2' };
    await turn;
    if (!first) await new Promise((go) => setTimeout(go, 50));
    return log;
  };
  const open_ = (same) => [['edit', null], ['preset', null], ['same', same], ['key', 'again'], ['open', true]];
  const bare = { id: 'old', address: '', hours: 5 };
  // Its address in hand: nothing is read at all.
  assert.deepEqual(await run(() => assert.fail('read'), { b: { ...bare, address: JOB.address } }), open_({ ...bare, address: JOB.address }));
  assert.deepEqual(await run(async () => ({ address: JOB.address })), open_({ ...bare, address: JOB.address }), 'here before the window has gone');
  // A bad line: the form is up all the same, and says where the address is.
  assert.deepEqual(await run(() => new Promise(() => {}), { first: true }), open_({ ...bare, place: 'wait' }));
  assert.deepEqual(await run(() => new Promise((go) => setTimeout(() => go({ address: JOB.address }), 15))), [...open_({ ...bare, place: 'wait' }), ['same', { ...bare, address: JOB.address }]]);
  assert.deepEqual(await run(() => new Promise(() => {})), [...open_({ ...bare, place: 'wait' }), 'home:sameJob', ['same', { ...bare, place: 'unread' }]], 'nor does it wait for ever');
  assert.deepEqual(await run(async () => ({ address: 'א 1, חיפה' }), { leaves: true }), []);
  // Both ways to it: the hour had passed, and the management called it off.
  assert.equal([...home.matchAll(/void openSameJob\(b\);/g)].length, 2);
  // …and the hour is looked at before anything is read.
  const again = fs.readFileSync(new URL('../lib/repostJob.ts', import.meta.url), 'utf8');
  assert.ok(again.indexOf("return 'passed'") > 0 && again.indexOf("return 'passed'") < again.indexOf('await readBookingDetails(id)'));
});

test('the same job again, its address on the way or not to be read: said, and no other address in its place', async () => {
  const { address, addrStreet: _s, ...bare } = JOB;
  const rig = await opened('PostJobModal', client(LAST), { sameAs: { ...bare, address: '', place: 'wait' } });
  const says = (k) => rig.all().some((e) => wordsOf(e.props.children) === he[k]);
  assert.deepEqual(some(rig, 'types', 'hours', 'price', 'address', 'house', 'valid'), [[GLASS, REGULAR], 5, 90, '', false, false], 'his mother\'s is another door');
  assert.ok(says('sameJobPlaceWait') && !says('sameJobPlaceUnread'));
  await rig.kind(GLASS);
  // It is here: it stands in the form, and what he did meanwhile stays.
  await rig.show({ sameAs: { ...bare, address } });
  assert.deepEqual(some(rig, 'types', 'address', 'house', 'valid'), [[REGULAR], address, false, true]);
  assert.ok(!says('sameJobPlaceWait'));
  rig.leave();
  const lost = await opened('PostJobModal', client(LAST), { sameAs: { ...bare, address: '', place: 'unread' } });
  assert.deepEqual(some(lost, 'address', 'valid'), ['', false]);
  assert.ok(lost.all().some((e) => wordsOf(e.props.children) === he.sameJobPlaceUnread));
  await lost.press(he.postJobBtn);
  assert.deepEqual(lost.sent, []);
  lost.all().filter((e) => e.type === 'TextInput')[0].props.onChangeText('סוקולוב 9, רמת גן'); lost.draw();
  assert.deepEqual(some(lost, 'address', 'house', 'valid'), ['סוקולוב 9, רמת גן', false, true], 'a flat, as that booking was');
  // Its address comes after he has written one: his stays.
  await lost.show({ sameAs: { ...bare, address } });
  assert.equal(lost.stands.address, 'סוקולוב 9, רמת גן');
  lost.leave();
});

// ── House or flat ────────────────────────────────────────────────────────────

test('"private house" that nobody pressed is not kept and not passed on; pressed, it is not asked again', async () => {
  const block = at('c', 'ז\'בוטינסקי 100', 'רמת גן');
  const send = async (press) => {
    const docs = client({}, [block]);   // his profile says nothing of house or flat
    const rig = await opened('PostJobModal', docs);
    assert.equal(rig.stands.house, true, 'lit, as ever');
    if (press) await rig.press(press);
    await rig.press(he.postJobBtn);
    const [job] = rig.sent;
    rig.leave();
    const next = await opened('BookingModal', docs);
    const again = await opened('BookingModal', client({}, [block]), { prebookData: { id: 'b', cleanerId: 'p1', ...job, address: block.address } });
    const out = [[job.isPrivateHouse, job.addrPrivate, docs[priv('c1')].orderHouse], some(next, 'house', 'edit', 'short'), some(again, 'house', 'edit', 'short')];
    next.leave(); again.leave();
    return out;
  };
  const asked = [false, true, true], known = [true, false, false];
  assert.deepEqual(await send(), [[true, undefined, undefined], asked, asked], 'her form asks the floor and the flat');
  assert.deepEqual(await send(he.privateHouseLabel), [[true, true, true], known, known]);
  assert.deepEqual(await send(he.aptBuildingLabel), [[false, undefined, false], asked, asked]);
});

test('who lives in a house, and his profile says so: he is never asked, and of another address nothing is taken for said', async () => {
  const line = 'הדקל 3, חריש';
  const own = () => client({}, [], { address: line, isPrivate: true });
  const docs = own();
  const rig = await opened('PostJobModal', docs);
  assert.deepEqual(some(rig, 'address', 'house'), [line, true]);
  await rig.press(he.postJobBtn);
  assert.deepEqual([rig.sent[0].addrPrivate, docs[priv('c1')].orderHouse], [true, true]);
  rig.leave();
  const book = await opened('BookingModal', own());
  assert.deepEqual(some(book, 'address', 'house', 'edit', 'short'), [['הדקל 3', 'חריש', '', ''], true, false, false]);
  book.leave();
  const other = await opened('PostJobModal', Object.assign(docs, own()));
  other.all().filter((e) => e.type === 'TextInput')[0].props.onChangeText('סוקולוב 9, רמת גן'); other.draw();
  await other.press(he.postJobBtn);
  assert.deepEqual([other.sent[0].isPrivateHouse, other.sent[0].addrPrivate, docs[priv('c1')].orderAddress, docs[priv('c1')].orderHouse ?? null], [true, undefined, 'סוקולוב 9, רמת גן', null]);
  other.leave();
});

test('a saved line that says "private house" goes out with it once, and "flat" pressed on it asks which', async () => {
  const line = 'הדקל 3, חריש, בית פרטי';
  // As the website and the profile save it: the line alone, with nothing marked beside it.
  const docs = () => client({}, [{ id: 'd', address: line, isPrimary: true }]);
  const rig = await opened('BookingModal', docs());
  assert.deepEqual(some(rig, 'house', 'edit', 'short'), [true, false, false]);
  assert.ok(rig.all().some((e) => wordsOf(e.props.children) === line), 'on the screen, once');
  await rig.press(line);
  await rig.press(he.apartmentLabel);
  assert.deepEqual(some(rig, 'address', 'house', 'edit'), [['הדקל 3', 'חריש', '', ''], false, true]);
  assert.ok(rig.all().some((e) => e.props.accessibilityLabel === he.floorLabel));
  await rig.press(he.privateHouseLabel);
  assert.equal(rig.stands.house, true);
  rig.leave();
  // The one remembered, and marked a house beside its line.
  const marked = await opened('BookingModal', client({ orderAddress: line, orderHouse: true }, [{ id: 'd', address: line, isPrimary: true }]));
  assert.ok(marked.all().some((e) => wordsOf(e.props.children) === line));
  marked.leave();
  assert.equal(lib.buildFullAddress('', line, '', '', true), line);
  assert.equal(lib.buildFullAddress('חריש', 'הדקל 3', '', '', true), line);
});

// 31.12.2026, on a phone: "ביאליק 20, רמת גן, קומה 3, דירה 8, קומה 3, דירה 8" was sent, and kept as a third address.
test('one provider: the floor and the flat go out once, wherever they were written, and the list has no second row of that door', async () => {
  const whole = 'ביאליק 20, רמת גן, קומה 3, דירה 8', twice = `${whole}, קומה 3, דירה 8`;
  const row = (id, address, over) => ({ id, address, street: address, city: '', floor: '', apt: '', isPrivate: false, isPrimary: true, lastUsed: '2026-01-01', ...over });
  const field = (rig, label) => rig.all().find((e) => e.type === 'TextInput' && e.props.accessibilityLabel === label);
  const fill = async (rig, label, x) => { field(rig, label).props.onChangeText(x); rig.draw(); await rig.settle(); };
  const send = async (rig, docs) => {
    await rig.press(he.confirmBtnText);
    const [booking, details] = rig.sent;
    assert.ok(booking, `sent: ${rig.said}`);
    assert.deepEqual([details.address, details.addrStreet, details.addrFloor, details.addrApt, booking.addrPrivate, booking.addrCity], [whole, 'ביאליק 20', '3', '8', false, 'רמת גן']);
    assert.deepEqual([docs[priv('c1')].orderAddress, lines(docs[priv('c1')].savedAddresses)], [whole, [whole]]);
    rig.leave();
  };
  // Kept as one line; with the town apart and the rest in the street; at the app's sign-up; said twice; in another language.
  for (const r of [row('a', whole), row('b', 'ביאליק 20, קומה 3, דירה 8, רמת גן', { street: 'ביאליק 20, קומה 3, דירה 8', city: 'רמת גן' }),
    row('c', twice, { street: 'ביאליק 20, רמת גן, קומה 3', city: 'דירה 8', floor: '3', apt: '8' }), row('d', twice, { floor: '3', apt: '8' }), row('e', twice),
    row('f', 'ביאליק 20, רמת גן, floor 3, apt 8'), row('g', 'ביאליק 20, רמת גן, étage 3, appt 8'), row('h', 'ביאליק 20, רמת גן, этаж 3, кв. 8')]) {
    const docs = client({}, [r]);
    const rig = await opened('BookingModal', docs);
    const [street, city, floor, apt] = rig.stands.address;
    assert.deepEqual([[street, city].filter(Boolean).join(', '), floor, apt, rig.stands.short], ['ביאליק 20, רמת גן', '3', '8', false], r.address);
    if (r.id !== 'c') { await send(rig, docs); continue; }
    rig.leave();
  }
  // Typed on one line: the fields under it fill as he leaves it, and what he types there stands.
  for (const line of [whole, 'ביאליק 20, קומה 3, דירה 8, רמת גן', 'ביאליק 20, רמת גן, קומה 3 דירה 8']) {
    const docs = client({}, []);
    const rig = await opened('BookingModal', docs);
    await rig.pick('AddressAutocomplete', 'onChange', line);
    rig.all().find((e) => e.type === 'AddressAutocomplete').props.onBlur(); rig.draw();
    assert.deepEqual([rig.stands.address, field(rig, he.floorLabel).props.value, field(rig, he.aptLabel).props.value], [['ביאליק 20', 'רמת גן', '3', '8'], '3', '8'], line);
    await fill(rig, he.floorLabel, '3'); await fill(rig, he.aptLabel, '8');
    await send(rig, docs);
  }
  // Sent with the line still open; and with both filled in under it all the same.
  for (const also of [false, true]) {
    const docs = client({}, [row('a', whole)]);
    const rig = await opened('BookingModal', docs);
    await rig.press(whole);
    await rig.pick('AddressAutocomplete', 'onChange', whole);
    if (also) { await fill(rig, he.floorLabel, '3'); await fill(rig, he.aptLabel, '8'); }
    await send(rig, docs);
  }
  // Another flat of that building, said in the fields: that is the one.
  const docs = client({}, [row('a', whole)]);
  const other = await opened('BookingModal', docs);
  await other.press(whole);
  await other.pick('AddressAutocomplete', 'onChange', whole);
  await fill(other, he.floorLabel, '4'); await fill(other, he.aptLabel, '11');
  await other.press(he.confirmBtnText);
  assert.equal(other.sent[1].address, 'ביאליק 20, רמת גן, קומה 4, דירה 11');
  assert.deepEqual(lines(docs[priv('c1')].savedAddresses).sort(), ['ביאליק 20, רמת גן, קומה 4, דירה 11', whole].sort());
  other.leave();
});

// 31.12.2026, found in review: "קומה 3, דירה 8" typed over a saved floor 2 and flat 7 went out as 2 and 7.
test('one provider: another address typed over the saved one goes out with its own floor and flat', async () => {
  const asked = async (docs, line, { left = true, then } = {}) => {
    const rig = await opened('BookingModal', docs);
    await rig.press('הרצל 5, חיפה, קומה 2, דירה 7');
    for (let n = 0; n <= line.length; n++) await rig.pick('AddressAutocomplete', 'onChange', line.slice(0, n));
    if (left) { rig.all().find((e) => e.type === 'AddressAutocomplete').props.onBlur(); rig.draw(); await rig.settle(); }
    if (then) { rig.all().find((e) => e.type === 'TextInput' && e.props.accessibilityLabel === he.floorLabel).props.onChangeText(then); rig.draw(); await rig.settle(); }
    await rig.press(he.confirmBtnText);
    const [booking, details] = rig.sent;
    assert.ok(booking, `sent: ${rig.said}`);
    rig.leave();
    return [details.address, details.addrFloor, details.addrApt, booking.addrPrivate, docs[priv('c1')].orderAddress];
  };
  const whole = 'ביאליק 20, רמת גן, קומה 3, דירה 8';
  for (const left of [true, false]) assert.deepEqual(await asked(client(), whole, { left }), [whole, '3', '8', false, whole], `left: ${left}`);
  assert.deepEqual(await asked(client(), 'ביאליק 20 קומה 3 דירה 8 רמת גן'), [whole, '3', '8', false, whole], 'the town last, and no comma');
  assert.equal((await asked(client(), whole, { then: '4' }))[0], 'ביאליק 20, רמת גן, קומה 4, דירה 8', 'a field changed after it');
});

// 31.12.2026: "ביאליק 20, נהלל", a town that is not on the list, went out to the floor and the flat of the saved address.
test('one provider: another town that is not on the list, written over the saved one, asks for the floor and the flat', async () => {
  for (const way of ['left', 'sent', 'offered']) {
    const docs = client();
    const rig = await opened('BookingModal', docs);
    await rig.press('הרצל 5, חיפה, קומה 2, דירה 7');
    const line = 'הרצל 5, נהלל', field = () => rig.all().find((e) => e.type === 'AddressAutocomplete').props;
    if (way === 'offered') { field().onChange(line, true); rig.draw(); await rig.settle(); }
    else for (let n = 0; n <= line.length; n++) await rig.pick('AddressAutocomplete', 'onChange', line.slice(0, n));
    if (way === 'left') { field().onBlur(); rig.draw(); await rig.settle(); }
    if (way !== 'sent') assert.deepEqual(rig.stands.address, ['הרצל 5', 'נהלל', '', ''], way);
    await rig.press(he.confirmBtnText);
    assert.deepEqual([rig.sent, rig.said.at(-1), rig.stands.address], [[], he.fillFloorRequired, ['הרצל 5', 'נהלל', '', '']], way);
    // The very same door there: his own now.
    for (const [label, x] of [[he.floorLabel, '2'], [he.aptLabel, '7']]) { rig.all().find((e) => e.type === 'TextInput' && e.props.accessibilityLabel === label).props.onChangeText(x); rig.draw(); await rig.settle(); }
    field().onBlur(); rig.draw(); await rig.settle();
    await rig.press(he.confirmBtnText);
    assert.equal(rig.sent[1]?.address, 'הרצל 5, נהלל, קומה 2, דירה 7', way);
    rig.leave();
  }
});

// 31.12.2026, found before the release: "ויצמן 5, חולון" written after ביאליק 20 went out to its floor 3 and flat 8.
test('one provider: a floor and a flat filled in for one address are asked again for the next one he writes', async () => {
  const field = (rig, label) => rig.all().find((e) => e.type === 'TextInput' && e.props.accessibilityLabel === label);
  const fill = async (rig, label, x) => { field(rig, label).props.onChangeText(x); rig.draw(); await rig.settle(); };
  const write = async (rig, line) => {
    for (let n = 0; n <= line.length; n++) await rig.pick('AddressAutocomplete', 'onChange', line.slice(0, n));
    rig.all().find((e) => e.type === 'AddressAutocomplete').props.onBlur(); rig.draw(); await rig.settle();
  };
  for (const first of [['ביאליק 20, רמת גן', '3', '8'], ['ביאליק 20, רמת גן, קומה 3, דירה 8']]) {
    for (const docs of [client(), client({}, [])]) {
      const rig = await opened('BookingModal', docs);
      if (docs[priv('c1')].savedAddresses?.length) await rig.press('הרצל 5, חיפה, קומה 2, דירה 7');
      await write(rig, first[0]);
      if (first[1]) { await fill(rig, he.floorLabel, first[1]); await fill(rig, he.aptLabel, first[2]); }
      assert.deepEqual(rig.stands.address, ['ביאליק 20', 'רמת גן', '3', '8']);
      for (const line of ['ביאליק 2, רמת גן', 'ביאליק 22, רמת גן']) await rig.pick('AddressAutocomplete', 'onChange', line);
      assert.deepEqual(rig.stands.address, ['ביאליק 22', 'רמת גן', '3', '8'], 'its number put right');
      for (const next of ['ויצמן 5, חולון', 'הרצל 5, חיפה']) {
        await write(rig, next);
        assert.deepEqual(rig.stands.address.slice(2), ['', ''], next);
        await rig.press(he.confirmBtnText);
        assert.deepEqual([rig.sent.length, rig.said.includes(he.fillFloorRequired)], [0, true], next);
        await fill(rig, he.floorLabel, '3'); await fill(rig, he.aptLabel, '8');
      }
      rig.leave();
    }
  }
  // Chosen from the list, which does not leave the line: and another street in it.
  const rig = await opened('BookingModal', client({}, []));
  const line = (...x) => { rig.all().find((e) => e.type === 'AddressAutocomplete').props.onChange(...x); rig.draw(); return rig.settle(); };
  const at = 'ביאליק 20 קומה 3 דירה 8';
  for (let n = 1; n <= at.length; n++) await line(at.slice(0, n));
  await line('ביאליק 20, רמת גן', true);
  assert.deepEqual(rig.stands.address, ['ביאליק 20', 'רמת גן', '3', '8']);
  await write(rig, 'ויצמן 5, חולון');
  assert.deepEqual(rig.stands.address, ['ויצמן 5', 'חולון', '', '']);
  rig.leave();
});

// 31.12.2026, seen on an Android phone: "ויצמן 5, חולון" over a saved floor 4 and flat 11 went out with them.
test('one provider: another street over the saved address asks its floor and flat; a letter put right does not', async () => {
  const HOLON = at('s', 'סוקולוב 7', 'חולון', { floor: '4', apt: '11' });
  const typing = async (docs) => {
    const rig = await opened('BookingModal', docs);
    await rig.press(HOME.address);
    const box = () => rig.all().find((e) => e.type === 'AddressAutocomplete');
    return Object.assign(rig, {
      async over(line) { for (let on = box().props.value; on !== line;) { on = line.startsWith(on) ? line.slice(0, on.length + 1) : on.slice(0, -1); box().props.onChange(on); rig.draw(); } return rig.settle(); },
    });
  };
  const rig = await typing(client({}, [HOME, HOLON]));
  await rig.over('הרצל 7, חיפה');
  assert.deepEqual(rig.stands.address, ['הרצל 7', 'חיפה', '', '']);
  await rig.press(he.confirmBtnText);
  assert.deepEqual([rig.sent, rig.said], [[], [he.fillFloorRequired]], 'asked, and nothing is sent');
  await rig.over('הרצל 5, חיפה');
  assert.deepEqual(rig.stands.address, ['הרצל 5', 'חיפה', '2', '7'], 'back on it, its own are back');
  await rig.over('הרצול 5, חיפה');
  assert.deepEqual(rig.stands.address, ['הרצול 5', 'חיפה', '2', '7']);
  // The other saved one chosen, and written over in its turn.
  await rig.press(HOLON.address);
  assert.deepEqual(rig.stands.address, ['סוקולוב 7', 'חולון', '4', '11']);
  await rig.press(HOLON.address);   // and its row, which opens the fields
  await rig.over('ויצמן 5, חולון');
  assert.deepEqual(rig.stands.address, ['ויצמן 5', 'חולון', '', '']);
  await rig.press(he.confirmBtnText);
  assert.deepEqual(rig.sent, []);
  rig.leave();
});

// The website showed them from the start, the app only after a press on the row (1.1.2027).
test('one provider: the saved addresses are in sight as the form opens, and one press chooses', async () => {
  const PART = at('d', 'רקפת 27', 'חריש');
  const rig = await opened('BookingModal', client({}, [HOME, MOTHER, PART]));
  const shown = () => [HOME, MOTHER, PART].map((a) => rig.all().filter((e) => e.type === 'TouchableOpacity' && !e.props.accessibilityHint && wordsOf(e.props.children) === a.address).length);
  assert.deepEqual([shown(), rig.stands.edit], [[1, 1, 1], false]);
  await rig.press(MOTHER.address);
  assert.deepEqual([rig.stands.address, rig.stands.edit, rig.stands.short], [['ביאליק 2', 'חולון', '1', '3'], false, false]);
  // One that lacks its floor and flat opens the fields, as on the website; a whole one closes them.
  await rig.press(PART.address);
  assert.deepEqual([rig.stands.address, rig.stands.edit, rig.stands.short], [['רקפת 27', 'חריש', '', ''], true, true]);
  await rig.press(HOME.address);
  assert.deepEqual([rig.stands.address, rig.stands.edit, rig.stands.short], [['הרצל 5', 'חיפה', '2', '7'], false, false]);
  rig.leave();
});

// 31.12.2026: a provider took his job while the question was open, and the line under the hour still offered to call it off.
test('one provider: his job on the board was taken meanwhile — the line under the hour says so', async () => {
  const post = { id: 'j1', kind: 'post', date: '2027-01-05', startTime: '11:00', hours: 2 }, taken = { ...post, kind: 'booking' };
  let now = [post];
  const rig = await opened('BookingModal', client(), {}, { held: async () => now, clash: async () => now });
  const line = () => rig.all().filter((e) => typeof e.type === 'string').map((e) => wordsOf(e.props.children)).filter((x) => [clashes.postSwapText([post], SARA.name), clashes.clashText([taken])].includes(x));
  assert.ok(line().includes(clashes.postSwapText([post], SARA.name)));
  now = [taken];
  await rig.press(he.confirmBtnText);
  assert.deepEqual([rig.said, rig.sent], [[clashes.clashText([taken])], []]);
  assert.deepEqual([...new Set(line())], [clashes.clashText([taken])]);
  rig.leave();
});

// ── The day and the hour (31.12.2026) ────────────────────────────────────────

/** Another day, from the calendar. */
const onDay = async (rig, y, m, d) => { rig.all().find((e) => e.type === 'CalendarPicker').props.onChange(new Date(y, m, d)); rig.draw(); return rig.settle(); };
const wheel = async (rig, h) => { rig.all().find((e) => e.type === 'TimeWheelPicker').props.onChange(h); rig.draw(); return rig.settle(); };
const busyOn = (date, s, e) => ({ date, s: s * 60, e: e * 60 });

// 1.1.2027: a form left open ordered at yesterday's price, for a service she no longer does. The website: test/accountForms.
test('one provider: another one\'s personal link comes over the form — untouched it makes room, and else he is asked, once', async () => {
  // It stood there with the first one's name on it, and the order went to her (1.1.2027).
  const plain = await opened('BookingModal', client());
  await plain.show({ linkTo: 'p2' });
  assert.deepEqual([plain.up, plain.asked.length, plain.sent.length], [false, 0, 0]);
  const touched = await opened('BookingModal', client());
  await touched.kind(GLASS);
  const chosen = [...touched.stands.types];
  await touched.show({ linkTo: 'p2' });
  assert.deepEqual([touched.up, touched.asked.map((a) => a.title)], [true, [he.leaveAsk]]);
  await touched.answer(he.stayBtn); await touched.draw().settle();
  assert.deepEqual([touched.up, touched.asked.length, [...touched.stands.types]], [true, 1, chosen], 'he stays: all he chose, and not asked again');
  // Another link: another question, and "leave" makes room for it.
  await touched.show({ linkTo: 'p3' });
  assert.equal(touched.asked.length, 2);
  await touched.answer(he.leaveBtn);
  assert.equal(touched.up, false);
  // No link, or hers: nothing happens to the form.
  const quiet = await opened('BookingModal', client(), { linkTo: '' });
  assert.deepEqual([quiet.up, quiet.asked.length], [true, 0]);
  assert.match(home, /linkTo=\{link && booking && link\.id !== booking\.id \? link\.id : ''\}/);
});

test('one provider: an order on what is no longer so is refused, and the form shows her as she is now', async () => {
  const ordered = (rig) => rig.sent.length > 0, nine = Object.fromEntries(['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'].map((d) => [d, { active: true, start: 12, end: 20 }]));
  for (const [what, change, says, after] of [
    ['her price', { price: 120, servicePricing: { [REGULAR]: 120, [GLASS]: 90 } }, he.stMovedOther, (rig) => assert.match(rig.words(), /120/)],
    ['a service he chose', { types: [GLASS] }, he.stMovedOther, (rig) => assert.ok(!rig.stands.types.includes(REGULAR))],
    ['her hours', { availability: nine, availabilitySet: true }, he.notWorkingHoursMsg.replace('{start}', '12:00').replace('{end}', '20:00'), (rig) => assert.equal(rig.stands.hour, 12)],
    ['the hour was taken a moment ago', { busySlots: [busyOn('2027-01-05', 10, 12)] }, he.cleanerBusyMsg, (rig) => assert.ok(rig.stands.hour >= 12 || rig.words().includes(he.cleanerBusyMsg))],
    ['she turned herself off, and today is what he orders', { available: false }, he.notAvailBtn, (rig) => assert.ok(rig.words().includes(he.notAvailBtn))],
    ['her account is gone', null, he.cleanerNotFound, () => {}],
  ]) {
    const rig = await opened('BookingModal', client());
    await rig.kind(REGULAR); if (!rig.stands.types.includes(REGULAR)) await rig.kind(REGULAR);
    await wheel(rig, 10);
    rig.changes(change);
    await rig.press(he.confirmBtnText);
    assert.deepEqual([rig.said, ordered(rig)], [[says], false], what);
    after(rig);
    rig.leave();
  }
  // Nothing of what he ordered: it goes out as he saw it.
  const same = await opened('BookingModal', client());
  same.changes({ bio: 'x', available: true });
  await same.press(he.confirmBtnText);
  assert.deepEqual([same.said, ordered(same)], [[], true]);
  same.leave();
});

// 1.1.2027: her switch took her off every day, and an order for any day was refused when she turned it
// off. The owner, 24.12.2026: it says whether she is available now. The website: test/accountForms.
test('one provider: her switch is off: no order for today, and one for any other day, also when she turned it off with the form open', async () => {
  const from = he.bookableFromNote.split('{time}')[0], says = (rig) => [he.confirmBtnText, he.notAvailBtn, he.notWorkingDayMsg, from].map((x) => rig.words().includes(x));
  const TODAY = [false, true, true, false], OTHER = [true, false, false, false], OPEN = [true, false, false, true];
  const went = async (rig, day) => { await rig.press(he.confirmBtnText); assert.deepEqual([rig.said, rig.sent[0]?.bookingDate], [[], day]); rig.leave(); };
  const opens = (more = {}) => opened('BookingModal', client(), { cleaner: { ...SARA, available: false, availableFlag: false, ...more } }, { hers: { available: false, ...more } });
  // Opened with it off already: the first day after today that suits her, and today only says why not.
  const rig = await opens();
  assert.deepEqual([some(rig, 'day', 'hour'), says(rig)], [['2027-01-06', 9], OTHER]);
  await onDay(rig, 2027, 0, 5);
  assert.deepEqual([rig.stands.day, says(rig)], ['2027-01-05', TODAY]);
  await rig.press(he.notAvailBtn);
  assert.deepEqual([rig.said.splice(0), rig.sent], [[he.notAvailBtn], []]);
  await onDay(rig, 2027, 0, 7);
  assert.deepEqual(says(rig), OTHER);
  await went(rig, '2027-01-07');
  // By her hours and what she holds: Wednesday is full, and on Thursday she does not work.
  const week = Object.fromEntries(['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'].map((d) => [d, { active: d !== 'thu', start: 8, end: 16 }]));
  const next = await opens({ availability: week, availabilitySet: true, busySlots: [busyOn('2027-01-06', 8, 16)] });
  assert.equal(next.stands.day, '2027-01-08');
  next.leave();
  // Turned off with the form open. Tomorrow: it goes out. Today: refused at the press, and another day is open.
  const other = await opened('BookingModal', client());
  await onDay(other, 2027, 0, 6);
  other.changes({ available: false });
  await went(other, '2027-01-06');
  const same = await opened('BookingModal', client());
  assert.deepEqual([same.stands.day, says(same)], ['2027-01-05', OPEN]);
  same.changes({ available: false });
  await same.press(he.confirmBtnText);
  assert.deepEqual([same.said.splice(0), same.sent, same.stands.day, says(same)], [[he.notAvailBtn], [], '2027-01-05', TODAY]);
  await onDay(same, 2027, 0, 7);
  assert.deepEqual(says(same), OTHER);
  await went(same, '2027-01-07');
});

// An old profile has no switch saved, which is on; in a job now her card says she is not free this minute.
test('one provider: an old profile with no switch saved, in the middle of a job: today is still open to order', async () => {
  const rig = await opened('BookingModal', client(), {}, { busy: [{ from: new Date(Date.now() - 6e4).toISOString(), until: new Date(Date.now() + 6e4).toISOString() }] });
  assert.equal(rig.stands.day, '2027-01-05');
  await rig.press(he.confirmBtnText);
  assert.deepEqual([rig.said, rig.sent[0]?.bookingDate], [[], '2027-01-05']);
  rig.leave();
});

test('one provider: a form opened from a list that is old shows her as she is', async () => {
  const rig = open('BookingModal', client());
  rig.changes({ price: 120, servicePricing: { [REGULAR]: 120 }, payment: ['bit'] });
  await rig.settle(); await rig.told();
  await rig.show({ visible: false }); await rig.show({ visible: true });
  assert.match(rig.words(), /120/);
  assert.equal(rig.stands.payment, 'bit');
  rig.leave();
});

test('one provider: another day keeps the hour he chose, and the length, when she is free for all of it', async () => {
  const rig = await opened('BookingModal', client(), {}, { busy: [busyOn('2027-01-07', 15, 17), busyOn('2027-01-10', 9, 11)] });
  const slot = () => some(rig, 'day', 'hour', 'hours');
  assert.deepEqual(slot(), ['2027-01-05', 10, 2]);
  await onDay(rig, 2027, 0, 6);
  assert.deepEqual(slot(), ['2027-01-06', 9, 2], 'he chose no hour: her first free one, as ever');
  await wheel(rig, 14);
  await rig.pick('HoursWheelPicker', 'onChange', 3);
  await onDay(rig, 2027, 0, 8);
  assert.deepEqual(slot(), ['2027-01-08', 14, 3]);
  await onDay(rig, 2027, 0, 7);
  assert.deepEqual(slot(), ['2027-01-07', 9, 3], '14:00 for three hours runs into her job: her first free one');
  await onDay(rig, 2027, 0, 9);
  assert.deepEqual(slot(), ['2027-01-09', 14, 3], 'and his again on a day it is free');
  rig.leave();
  // Come with from the card on the home screen; and of a repeat, over that booking's own.
  const from = await opened('BookingModal', client(), { presetSlot: { date: '2027-01-06', s: 13 * 60, e: 16 * 60, exact: true } });
  await onDay(from, 2027, 0, 8);
  assert.deepEqual(some(from, 'day', 'hour', 'hours'), ['2027-01-08', 13, 3]);
  from.leave();
  const again = await opened('BookingModal', client(), { prebookData: PAST });
  await wheel(again, 16);
  await onDay(again, 2027, 0, 6);
  assert.equal(again.stands.hour, 16);
  await again.shut(); await again.answer(he.leaveBtn);
  await again.show({ visible: true });
  assert.equal(again.stands.hour, 14, 'the next opening is that booking\'s own again');
  again.leave();
});

test('an app left open overnight: no form opens on a day that has passed, nor stands on one', async (t) => {
  t.after(() => { clock = NOW; });
  const morning = new Date(2027, 0, 6, 8, 5);
  // One provider: the form lives with the home screen, closed since yesterday.
  const rig = await opened('BookingModal', client(), { visible: false });
  assert.equal(rig.stands.day, '2027-01-05');
  clock = morning;
  await rig.show({ visible: true });
  assert.deepEqual(some(rig, 'day', 'hour'), ['2027-01-06', 9]);
  // …and open over the night, on an hour he chose for that day.
  await wheel(rig, 15);
  clock = new Date(2027, 0, 7, 8, 5);
  await rig.show({});
  assert.deepEqual(some(rig, 'day', 'hour'), ['2027-01-07', 15]);
  await onDay(rig, 2027, 0, 9);
  assert.equal(rig.stands.day, '2027-01-09', 'a day ahead is left alone');
  rig.leave();
  // Nothing left today: her next free day, as in any opening. And a day and an hour come with, over all of it.
  clock = NOW;
  const late = await opened('BookingModal', client(), { visible: false });
  clock = new Date(2027, 0, 6, 21, 40);
  await late.show({ visible: true });
  assert.equal(late.stands.day, '2027-01-07');
  late.leave();
  clock = NOW;
  const preset = await opened('BookingModal', client(), { visible: false });
  clock = morning;
  await preset.show({ visible: true, presetSlot: { date: '2027-01-08', s: 13 * 60, e: 15 * 60, exact: true } });
  assert.deepEqual(some(preset, 'day', 'hour'), ['2027-01-08', 13]);
  preset.leave();

  // Another date: closed since yesterday, or since an hour that has passed.
  clock = NOW;
  const post = await opened('PostJobModal', client(), { visible: false });
  assert.deepEqual(some(post, 'day', 'hour'), ['2027-01-05', 10]);
  clock = new Date(2027, 0, 5, 14, 20);
  await post.show({ visible: true });
  assert.deepEqual(some(post, 'day', 'hour', 'valid'), ['2027-01-05', 15, true]);
  await post.show({ visible: false });
  clock = morning;
  await post.show({ visible: true });
  assert.deepEqual(some(post, 'day', 'hour', 'valid'), ['2027-01-06', 9, true]);
  // Open over the night; a draft for a day ahead stays; the card's own day comes before it.
  clock = new Date(2027, 0, 7, 8, 5);
  await post.show({});
  assert.deepEqual(some(post, 'day', 'hour'), ['2027-01-07', 9]);
  await onDay(post, 2027, 0, 9); await wheel(post, 12);
  await post.show({ visible: false }); await post.show({ visible: true });
  assert.deepEqual(some(post, 'day', 'hour'), ['2027-01-09', 12]);
  await post.show({ visible: false });
  clock = new Date(2027, 0, 10, 8, 5);
  await post.show({ visible: true, startAt: { ymd: '2027-01-12', h: 11, seq: 1 } });
  assert.deepEqual(some(post, 'day', 'hour'), ['2027-01-12', 11]);
  post.leave();
  // A job being edited whose hour has passed keeps it, and says so.
  const edit = await opened('PostJobModal', client(LAST), { editJob: JOB });
  assert.equal(edit.stands.day, JOB.bookingDate);
  edit.leave();
});

test('the address being written stands at the top of the form over the keyboard, and the foot keeps to its button', async () => {
  const soon = (ms) => new Promise((go) => { setTimeout(go, ms); });
  const at = (y) => ({ nativeEvent: { layout: { y } } });
  for (const [name, tag, foot] of [['PostJobModal', 'TextInput', true], ['BookingModal', 'AddressAutocomplete', false]]) {
    const rig = await opened(name, client({}, name === 'BookingModal' ? [] : [HOME]));
    const went = [];
    rig.all().find((e) => e.type === 'ScrollView' && e.props.ref).props.ref.current = { scrollTo: ({ y }) => went.push(y) };
    // The part of the form the field is the first line of.
    const parts = rig.all().filter((e) => e.type === 'View' && e.props.onLayout && [...elements(e)].some((x) => x.type === tag));
    parts.at(-1).props.onLayout(at(700));
    rig.all().filter((e) => e.type === tag)[0].props.onFocus();
    rig.keys.comes(); rig.draw();
    const total = () => rig.all().some((e) => wordsOf(e.props.children) === he.estimatedTotal);
    if (foot) assert.ok(!total() && rig.all().some((e) => e.props.onPress && wordsOf(e.props.children) === he.postJobBtn), 'the button alone');
    await soon(140);
    assert.deepEqual(went, [692], `${name}: as the keyboard has come, and the form has the room`);
    await soon(220);
    assert.deepEqual(went, [692, 692], name);
    // Another height of it, or one that comes for another field: the form stays where he is.
    rig.keys.comes(); await soon(140);
    rig.keys.goes(); rig.draw();
    if (foot) assert.ok(total());
    rig.keys.comes(); await soon(140);
    assert.deepEqual(went, [692, 692], name);
    // From another field, with the keyboard up.
    rig.all().filter((e) => e.type === tag)[0].props.onFocus();
    await soon(320);
    assert.deepEqual(went, [692, 692, 692], name);
    rig.leave();
  }
});

test('the calendar opens on the month of the day in the form, each time', () => {
  const R = miniReact();
  const src = to('function CalendarPicker(', '\n}\n');
  const js = compileTsx(`${to('const CAL_LOCALES', '\n')}${src}\nreturn CalendarPicker;`, ts.ModuleKind.ESNext);
  const env = { h, ...lib, ...R.hooks, israelNow: () => new Date(2027, 0, 1, 8, 5), useLanguage: () => ({ t: he, lang: 'he', textScale: 1 }), ...windowParts, trNow: (k) => he[k], monthTitle: (y, m) => `${y}-${m + 1}`, BTN: {}, TEXT: {} };
  const Calendar = new Function('names', `with (names) { ${js} }`)(new Proxy(env, { has: (o, k) => typeof k === 'string' && (k in o || !(k in globalThis)), get: (o, k) => (typeof k !== 'string' ? undefined : k in o ? o[k] : k) }));
  let now = { visible: false, value: new Date(2026, 11, 31), onChange() {}, onClose() {} };
  const month = () => wordsOf(R.flush(() => Calendar(now)).props.children).match(/\d{4}-\d+/)[0];
  assert.equal(month(), '2026-12');
  now = { ...now, visible: true, value: new Date(2027, 0, 1) };
  assert.equal(month(), '2027-1');
  R.leave();
});

// ── What he has been shown ───────────────────────────────────────────────────

test('what an open form has shown stays for that opening, whatever comes from another device; the next one opens on it', async () => {
  for (const [name, extra] of [['PostJobModal', ['price']], ['BookingModal', []]]) {
    const docs = client(LAST), keys = ['types', 'rooms', 'hours', 'address', 'house', ...extra];
    const rig = await opened(name, docs);
    const was = some(rig, ...keys);
    Object.assign(docs[priv('c1')], { homeRooms: '3', orderAddress: HOME.address, orderHouse: null, orderPrice: 60, orderServices: [CAR] });
    await rig.told();
    assert.deepEqual(some(rig, ...keys), was, name);
    await rig.show({ visible: false });
    await rig.show({ visible: true });
    assert.deepEqual([rig.stands.rooms, rig.stands.address], ['3', name === 'PostJobModal' ? HOME.address : ['הרצל 5', 'חיפה', '2', '7']], name);
    rig.leave();
  }
});

test('the next form opens on the order just sent, before anything is read again', async () => {
  const docs = client(LAST);
  const rig = await opened('PostJobModal', docs);
  await rig.show({ visible: false });
  rig.it.rememberOrder({ address: HOME.address, house: false });
  await tick();
  docs.hold = true;   // a slow line: the list is the one that was read before the order
  rig.it.tell(priv('c1'));
  await rig.show({ visible: true });
  assert.equal(rig.stands.address, HOME.address);
  docs.hold = false;
  rig.leave();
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
  assert.deepEqual(some(first, 'types', 'rooms', 'hours', 'address', 'payment'), [[REGULAR], null, 2, ['הרצל 5', 'חיפה', '2', '7'], lib.payWaysOf(SARA.payment, null)[0]]);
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

test('one provider: none saved, and a profile with only a town: the town stands in its own field, and the form says what is missing, as on the website', async () => {
  // It opened on nothing at all, and the town was typed again at every order (30.12.2026).
  // "Private house" is said of a home, and a town alone is none yet.
  for (const own of [{ city: 'רמת גן' }, { address: 'רמת גן' }, { city: 'רמת גן', isPrivateHouse: true }]) {
    const rig = await opened('BookingModal', client({}, [], own));
    assert.deepEqual(some(rig, 'address', 'house', 'edit', 'short'), [['', 'רמת גן', '', ''], false, true, true], JSON.stringify(own));
    // The street alone is left to type.
    await rig.pick('AddressAutocomplete', 'onChange', 'הדקל 3, רמת גן');
    assert.deepEqual(rig.stands.address, ['הדקל 3', 'רמת גן', '', '']);
    rig.leave();
  }
  // Booked again with no address of its own: nothing better is known than the town, and it is no street.
  const again = await opened('BookingModal', client({}, [], { city: 'רמת גן' }), { prebookData: { id: 'b', cleanerId: 'p1', serviceTypes: [REGULAR], address: '' } });
  assert.deepEqual(some(again, 'address', 'short'), [['', 'רמת גן', '', ''], true]);
  again.leave();
  // One that is saved comes before it.
  const saved = await opened('BookingModal', client({}, [HOME], { city: 'רמת גן' }));
  assert.deepEqual(saved.stands.address, ['הרצל 5', 'חיפה', '2', '7']);
  saved.leave();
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
  // On the board as a house: lit by that form for everybody (30.12.2026), so it is asked. Said there, it is not.
  const board = { ...bare, address: 'הדקל 3, חריש', addrCity: 'חריש', isPrivateHouse: true };
  for (const [said, stands] of [[{}, [false, true]], [{ addrPrivate: true }, [true, false]]]) {
    const yard = await opened('BookingModal', client(LAST), { prebookData: { ...board, ...said } });
    assert.deepEqual(some(yard, 'address', 'house', 'short'), [['הדקל 3', 'חריש', '', ''], ...stands]);
    yard.leave();
  }
});

test('book again, and then a new booking of another: nothing of the repeat stays', async () => {
  const rig = await opened('BookingModal', client(LAST), { prebookData: PAST }, { paid: 'bit' });
  await rig.kind(GLASS);
  assert.deepEqual(rig.stands.types, [REGULAR]);
  await rig.shut(); await rig.answer(he.leaveBtn);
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

// ── Closed by hand (31.12.2026) ──────────────────────────────────────────────

/** Each form, a change of his in it, the same one put back, and what it opens on: the post form on one of his again, which is not kept. */
const FORMS = [
  ['PostJobModal', ['swipe', 'button'], (rig) => rig.press('₪100'), (rig) => rig.press('₪80'), { sameAs: { id: 'old', clientUid: 'c1', startTime: '08:00' } }],
  ['BookingModal', ['swipe', 'button', 'cancel'], (rig) => rig.kind(GLASS), (rig) => rig.kind(GLASS)],
];

// "Leave without saving?" was asked of a new job too, and the draft stood there as he had left it (1.1.2027).
test('a new job for another date closes with no question: it is kept, all of it, for the next opening', async () => {
  for (const way of ['swipe', 'button']) {
    const rig = await opened('PostJobModal', client());
    await rig.press('₪100'); await rig.kind(GLASS); await rig.pick('RoomsRow', 'onPick', '4');
    const now = JSON.stringify(rig.stands);
    await rig.shut(way);
    assert.deepEqual([rig.up, rig.asked.length], [false, 0], way);
    await rig.show({ visible: true });
    assert.equal(JSON.stringify(rig.stands), now, `${way}: as he left it`);
    rig.leave();
  }
  // An edit is another form each time: what was changed in it is lost, and it is asked about.
  const edit = await opened('PostJobModal', client(), { editJob: JOB });
  await edit.press('₪100'); await edit.shut();
  assert.deepEqual([edit.up, edit.asked.length], [true, 1]);
  edit.leave();
  const home = fs.readFileSync(new URL('../app/home.tsx', import.meta.url), 'utf8');
  assert.match(home, /const openNewPostJob = \(\) => \{[^}]*setPostJobKey\('new'\)/, 'one key for every new job: the form is not made anew');
});

test('a form closed by hand: asked before what he changed in it is lost, by every way out', async () => {
  for (const [name, ways, change, back, on] of FORMS) for (const way of ways) {
    // As it opened, with what is remembered lit in it: nothing of his to lose.
    const rig = await opened(name, client(), on);
    await rig.shut(way);
    assert.deepEqual([rig.up, rig.asked.length], [false, 0], `${name} ${way}: untouched`);
    await rig.show({ visible: true });
    await change(rig);
    const now = JSON.stringify(rig.stands);
    await rig.shut(way);
    assert.deepEqual([rig.up, rig.asked.length, rig.asked[0]?.title, rig.asked[0]?.buttons.map((b) => b.text)], [true, 1, he.leaveAsk, [he.stayBtn, he.leaveBtn]], `${name} ${way}`);
    await rig.answer(he.stayBtn);
    assert.deepEqual([rig.up, JSON.stringify(rig.stands)], [true, now], 'he stays, and it is as he left it');
    // Put back as it was, there is nothing to lose again.
    await back(rig); await rig.shut(way);
    assert.deepEqual([rig.up, rig.asked.length], [false, 1], `${name} ${way}: put back`);
    await rig.show({ visible: true });
    await change(rig); await rig.shut(way); await rig.answer(he.leaveBtn);
    assert.deepEqual([rig.up, rig.asked.length], [false, 2], `${name} ${way}: he leaves`);
    // The next opening starts over: what was changed in the last one is not asked about.
    await rig.show({ visible: true }); await rig.shut(way);
    assert.deepEqual([rig.up, rig.asked.length], [false, 2], `${name} ${way}: the next opening`);
    rig.leave();
  }
});

test('a form closed by hand: what came into it by itself is no change of his, and what he wrote is', async () => {
  for (const [name, , , , on] of FORMS) {
    const docs = client({ ...LAST });
    docs.hold = true;
    const rig = open(name, docs, on);
    await rig.settle();
    docs.hold = false;
    await rig.told();
    assert.deepEqual(rig.stands.types, [REGULAR, GLASS], 'what he ordered last came late');
    await rig.shut();
    assert.deepEqual([rig.up, rig.asked.length], [false, 0], name);
    await rig.show({ visible: true });
    await rig.pick('RecurBox', 'onChange', 'weekly'); await rig.shut();
    assert.deepEqual([rig.up, rig.asked.length], [true, 1], name);
    rig.leave();
  }
});

test('a form the app closes itself asks nothing: the job was sent', async () => {
  const rig = await opened('PostJobModal', client());
  await rig.press('₪100'); await rig.press(he.postJobBtn);
  assert.deepEqual([rig.sent.length > 0, rig.up, rig.asked.length], [true, false, 0]);
  rig.leave();
});

// 1.1.2027: an older hold that still waited, over hours that a job had taken, was a second chip of the same hours.
test('her taken hours: each is said once, though an older hold still waits over it', () => {
  const home = fs.readFileSync(new URL('../app/home.tsx', import.meta.url), 'utf8');
  const jsx = cut(home, '{(() => {\n              const open = openStretches.length > 0;', '\n            })()}', 'her taken hours');
  const on = '2027-01-07', w = (s, e) => ({ date: on, s: s * 60, e: e * 60 });
  const chips = (busySlots, pendingSlots) => [...elements(screenPart(`const x = <>${jsx}</>;`, 'x', {
    openStretches: [], busyWindowsOn, cleanerSlots: [...busySlots, ...pendingSlots], pickedDay: on, t: he, C: {}, T: 'T', View: 'View',
  }))].filter((e) => e.type === 'T').slice(1).map((e) => wordsOf(e).replace('\u200E', ''));
  assert.deepEqual(chips([w(10, 13)], [w(10, 13)]), ['10:00–13:00']);
  assert.deepEqual(chips([w(10, 12), w(15, 17)], [w(11, 13), w(15, 16)]), ['10:00–13:00', '15:00–17:00']);
  // One straight after the other stays two, as it was.
  assert.deepEqual(chips([w(10, 12)], [w(12, 14)]), ['10:00–12:00', '12:00–14:00']);
});
