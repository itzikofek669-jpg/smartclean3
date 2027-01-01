// The visitor's home in the app (Ofek, 22.12.2026: "כן תבנה גם באפליקציה זה
// צריך להיראות אותו דבר"): someone signed out sees the client home with the
// providers the notification server hands out (lib/publicData,
// lib/publicProviders), an account is asked for only on an order, and what they
// were about to do comes back after signing in (lib/guestIntent). '/' is the
// visitor's home and the sign-in form is '/login' (lib/authRoute).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { visitorHeaderText } from '../.tsbuild/visitorHeader.mjs';
import {
  saveIntent, takeIntent, hasIntent, clearIntent, memoryStore, INTENT_KEY, INTENT_MAX_AGE_MS, resumeGate, resumeAction,
} from '../.tsbuild/guestIntent.mjs';
import {
  PROD_NOTIFY_URL, PublicError, hostOf, publicBase, toAppCleaner, parseProviders, parseFree,
  freeQuery, makeFreeCache, PUBLIC_CLEANER_KEYS, getPublicJson, FETCH_TIMEOUT_MS, freeView,
  visitorMapRegion, visitorMapStep, VISITOR_MAP_SPAN, VISITOR_MAP_MIN_SPAN,
} from '../.tsbuild/publicData.mjs';
import {
  authRedirect, frontView, toFront, isAuthSegment, setSignedOutTo, SIGNED_OUT_TO_MS,
} from '../.tsbuild/authRoute.mjs';
import { CITY_COORDS, REGION_CENTER } from '../.tsbuild/jobUtils.mjs';
import translations from '../.tsbuild/translations.mjs';
import { cityNameOf, stripEmoji } from '../.tsbuild/jobUtils.mjs';
import { townShown } from '../.tsbuild/townName.mjs';
import { addressText } from '../.tsbuild/addressText.mjs';
import * as retention from '../.tsbuild/retention.mjs';
import * as providerPrice from '../.tsbuild/providerPrice.mjs';
import * as traits from '../.tsbuild/cleanerTraits.mjs';
import { datePickStart } from '../.tsbuild/whenDatePick.mjs';
import { formHours } from '../.tsbuild/rooms.mjs';
import { formServices } from '../.tsbuild/orderMemory.mjs';
import { offOn } from '../.tsbuild/orderFacts.mjs';
import { trNow } from '../.tsbuild/trNow.mjs';
import { cut } from './miniReact.mjs';
import { loadLib, mount, parts, screenPart, windowParts, wordsOf } from './drawn.mjs';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const mkStore = () => {
  const m = new Map();
  return {
    m,
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => { m.set(k, String(v)); },
    removeItem: (k) => { m.delete(k); },
  };
};
const T0 = 1_766_400_000_000;
const WHEN = { urgent: true, ymd: '2026-12-23', h: 10, n: 2 };

// ── 1. What a visitor was about to do ───────────────────────────────────────

test('intent: saved, read once, and gone', () => {
  const st = mkStore();
  assert.equal(hasIntent(st), false);
  saveIntent({ kind: 'book', cleanerId: 'abc_1-Z', when: WHEN, q: '  חיפה  ' }, st, T0);
  assert.equal(hasIntent(st), true);
  assert.deepEqual(takeIntent(INTENT_MAX_AGE_MS, st, T0 + 1000),
    { v: 1, kind: 'book', cleanerId: 'abc_1-Z', when: WHEN, q: 'חיפה', at: T0 });
  assert.equal(hasIntent(st), false, 'taken is cleared');
  assert.equal(takeIntent(INTENT_MAX_AGE_MS, st, T0 + 2000), null, 'acted on once at most');
  // clearIntent forgets whatever is there.
  saveIntent({ kind: 'urgent', when: null }, st, T0);
  clearIntent(st);
  assert.equal(hasIntent(st), false);
});

test('intent: half an hour at most, and never from the future', () => {
  const st = mkStore();
  const at = (age) => { saveIntent({ kind: 'urgent', when: WHEN }, st, T0); return takeIntent(INTENT_MAX_AGE_MS, st, T0 + age); };
  assert.equal(INTENT_MAX_AGE_MS, 30 * 60_000);
  assert.ok(at(29 * 60_000 + 59_000), '29:59 is still what they are doing');
  assert.equal(at(30 * 60_000 + 1000), null, '30:01 is not');
  assert.equal(at(-1), null, 'a clock that went back');
  assert.equal(hasIntent(st), false, 'a stale one is cleared too');
});

test('intent: only what makes sense is kept', () => {
  const st = mkStore();
  // A booking or a chat with nobody named is nothing to carry on with.
  saveIntent({ kind: 'book', when: WHEN }, st, T0);
  assert.equal(hasIntent(st), false, 'book with no provider');
  saveIntent({ kind: 'chat', cleanerId: 'a/b', when: null }, st, T0);
  assert.equal(hasIntent(st), false, 'chat with a bad id');
  saveIntent({ kind: 'book', cleanerId: 'x'.repeat(129), when: null }, st, T0);
  assert.equal(hasIntent(st), false, 'an id longer than a document id');
  saveIntent({ kind: 'nothing', when: null }, st, T0);
  assert.equal(hasIntent(st), false, 'an unknown kind');
  // A bad id on an urgent request is just dropped.
  saveIntent({ kind: 'urgent', cleanerId: 'a/b', when: null }, st, T0);
  assert.deepEqual(takeIntent(INTENT_MAX_AGE_MS, st, T0), { v: 1, kind: 'urgent', when: null, at: T0 });
  // A "when" that does not read as one becomes none.
  for (const bad of [{ ...WHEN, h: 24 }, { ...WHEN, h: -1 }, { ...WHEN, h: 9.5 }, { ...WHEN, n: 0 }, { ...WHEN, n: 13 }, { ...WHEN, ymd: '2026-1-1' }, { ...WHEN, ymd: 7 }]) {
    saveIntent({ kind: 'post', when: bad }, st, T0);
    assert.equal(takeIntent(INTENT_MAX_AGE_MS, st, T0).when, null, JSON.stringify(bad));
  }
  saveIntent({ kind: 'post', when: { urgent: 'yes', ymd: '2026-12-30', h: 6, n: 12 } }, st, T0);
  assert.deepEqual(takeIntent(INTENT_MAX_AGE_MS, st, T0).when, { urgent: false, ymd: '2026-12-30', h: 6, n: 12 }, 'urgent only when true');
  // "He pressed the length": only said outright.
  for (const [picked, back] of [[true, { ...WHEN, picked: true }], [false, WHEN], ['yes', WHEN], [undefined, WHEN]]) {
    saveIntent({ kind: 'urgent', when: { ...WHEN, picked } }, st, T0);
    assert.deepEqual(takeIntent(INTENT_MAX_AGE_MS, st, T0).when, back, String(picked));
  }
  // The search, trimmed and cut to 120.
  saveIntent({ kind: 'urgent', when: null, q: `  ${'ש'.repeat(200)}  ` }, st, T0);
  assert.equal(takeIntent(INTENT_MAX_AGE_MS, st, T0).q, 'ש'.repeat(120));
  saveIntent({ kind: 'urgent', when: null, q: '   ' }, st, T0);
  assert.equal('q' in takeIntent(INTENT_MAX_AGE_MS, st, T0), false, 'blank search: none');
  // Whatever else is in the slot is read field by field.
  st.setItem(INTENT_KEY, JSON.stringify({ v: 1, kind: 'urgent', when: null, at: T0, phone: '0501234567' }));
  assert.equal('phone' in takeIntent(INTENT_MAX_AGE_MS, st, T0), false);
  st.setItem(INTENT_KEY, '{not json');
  assert.equal(takeIntent(INTENT_MAX_AGE_MS, st, T0), null);
  assert.equal(hasIntent(st), false);
});

test('intent: a store of its own leaves the process memory alone; with none, memory', () => {
  clearIntent();
  const st = mkStore();
  saveIntent({ kind: 'urgent', when: null }, st, T0);
  assert.equal(hasIntent(), false, 'the memory store is untouched');
  assert.equal(hasIntent(st), true);
  saveIntent({ kind: 'chat', cleanerId: 'c1', when: null });
  assert.equal(hasIntent(), true, 'saved in memory by default');
  assert.equal(takeIntent().cleanerId, 'c1');
  assert.equal(hasIntent(), false);
  assert.equal(hasIntent(st), true, 'and the other store is untouched by it');
});

// ── 1b. Carrying on after sign-in (app/home's resume) ───────────────────────

test('resume: read only by a client, with the providers in and no gate up; anyone else forgets it', () => {
  for (const role of [null, undefined, '']) {
    assert.equal(resumeGate({ role, cleanersLoaded: true, screenCovered: false }), 'wait', `role ${role}: not known yet`);
  }
  for (const role of ['cleaner', 'admin']) {
    for (const cleanersLoaded of [true, false]) {
      for (const screenCovered of [true, false]) {
        assert.equal(resumeGate({ role, cleanersLoaded, screenCovered }), 'drop', `${role}: an order a visitor started is a client's`);
      }
    }
  }
  assert.equal(resumeGate({ role: 'client', cleanersLoaded: false, screenCovered: false }), 'wait', 'an empty list is no answer');
  assert.equal(resumeGate({ role: 'client', cleanersLoaded: true, screenCovered: true }), 'wait', 'a new account under "verify your email"');
  assert.equal(resumeGate({ role: 'client', cleanersLoaded: false, screenCovered: true }), 'wait');
  assert.equal(resumeGate({ role: 'client', cleanersLoaded: true, screenCovered: false }), 'take');
});

const BOOK = { v: 1, kind: 'book', cleanerId: 'c1', when: { urgent: true, ymd: '2026-12-23', h: 10, n: 2 }, at: T0 };
const view = (o = {}) => ({
  bookable: true, urgentCard: true, inList: () => false, freeThen: () => false, boardRange: () => ({ lo: 6, hi: 20 }), ...o,
});

test('resume: a booking — at the card\'s time while she is free then, else say she is not; with no time, the form', () => {
  const asked = [];
  const spy = (name, ans) => (id) => { asked.push(`${name} ${id}`); return ans; };
  assert.deepEqual(resumeAction(BOOK, view({ inList: spy('inList', true) })), { act: 'bookAt', cleanerId: 'c1' });
  assert.deepEqual(asked, ['inList c1'], 'asked about her, by her id');
  assert.deepEqual(resumeAction(BOOK, view({ freeThen: spy('freeThen', true) })), { act: 'bookAt', cleanerId: 'c1' },
    'off the list (her reach) but free then with her bookings counted: still booked');
  assert.deepEqual(resumeAction(BOOK, view()), { act: 'taken' }, 'not free then any more');
  assert.deepEqual(resumeAction(BOOK, view({ bookable: false, inList: () => true })), { act: 'book', cleanerId: 'c1' },
    'the time has gone (or is past the last start): the form with no time');
  assert.deepEqual(resumeAction({ ...BOOK, when: null }, view({ inList: () => true })), { act: 'book', cleanerId: 'c1' },
    'no time was chosen: the form with none');
  assert.deepEqual(resumeAction({ ...BOOK, when: null }, view({ bookable: false })), { act: 'book', cleanerId: 'c1' });
});

test('resume: a calendar day\'s post form on its hour while open, else the day\'s usual start; a day gone, a blank form', () => {
  const POST = { v: 1, kind: 'post', when: { urgent: false, ymd: '2026-12-30', h: 13, n: 3 }, at: T0 };
  const days = [];
  assert.deepEqual(resumeAction(POST, view({ boardRange: (ymd) => { days.push(ymd); return { lo: 6, hi: 20 }; } })),
    { act: 'post', ymd: '2026-12-30', h: 13, n: 3 });
  assert.deepEqual(days, ['2026-12-30']);
  assert.deepEqual(resumeAction(POST, view({ boardRange: () => ({ lo: 15, hi: 20 }) })), { act: 'post', ymd: '2026-12-30', h: 15, n: 2 },
    'its hour has passed today: lib/whenDatePick\'s start');
  assert.deepEqual(resumeAction(POST, view({ boardRange: () => ({ lo: 6, hi: 12 }) })), { act: 'post', ymd: '2026-12-30', h: 10, n: 2 });
  assert.deepEqual(resumeAction(POST, view({ boardRange: () => null })), { act: 'postNew' }, 'the day has gone');
  assert.deepEqual(resumeAction({ ...POST, when: null }, view()), { act: 'postNew' });
  assert.deepEqual(resumeAction({ ...POST, when: { ...POST.when, urgent: true } }, view({ boardRange: () => { throw new Error('not asked'); } })),
    { act: 'postNew' }, 'today / tomorrow is no calendar day');
});

test('resume: the urgent form on the card\'s day when the order was for it; the chat', () => {
  const URG = { v: 1, kind: 'urgent', when: { urgent: true, ymd: '2026-12-23', h: 18, n: 3 }, at: T0 };
  assert.deepEqual(resumeAction(URG, view()), { act: 'urgent', preset: true });
  assert.deepEqual(resumeAction(URG, view({ urgentCard: false })), { act: 'urgent', preset: false }, 'the card\'s day has gone');
  assert.deepEqual(resumeAction({ ...URG, when: null }, view()), { act: 'urgent', preset: false });
  assert.deepEqual(resumeAction({ ...URG, when: { ...URG.when, urgent: false } }, view()), { act: 'urgent', preset: false });
  assert.deepEqual(resumeAction({ v: 1, kind: 'chat', cleanerId: 'c9', when: null, at: T0 }, view({ bookable: false })), { act: 'chat', cleanerId: 'c9' });
});

test('resume: the length a visitor saw on the card and did not press is not his; one he pressed is', () => {
  // A client of four rooms who came as a visitor. The card stood on two hours by itself, and they
  // came back from the sign-in as if he had pressed them: four rooms, two hours (30.12.2026).
  const REGULAR = 'ניקיון רגיל', home = read('app/home.tsx');
  const src = [
    cut(home, 'const toAccount = (', '\n  };\n', 'the way to the sign-in'), `const comesBack = () => {\n${cut(home, '    const it = takeIntent();\n', '    setResume(it);\n', 'what comes back')}};`,
    cut(home, '  const whenFreeVerdict = (', '\n  };\n', 'free then'), cut(home, '  const bookAtChosen = (', '\n  };\n', 'the booking form'), cut(home, '  const actOnIntent = (', '\n  };\n', 'the order itself'),
  ].join('\n');
  /** `length`: pressed on the card. `old`: the order was kept by the build before this one. `busy`: hers, on that day. */
  const order = (kind, { length = null, old = false, busy = [] } = {}) => {
    clearIntent();
    const card = { pick: { urgent: true, ymd: '2027-01-05' }, hour: 10, length };
    const out = { urgent: { current: null } };
    const her = { id: 'c1', available: true, availabilitySet: false, types: [REGULAR], busySlots: busy.map(([s, e]) => ({ date: '2027-01-05', s: s * 60, e: e * 60 })) };
    /** The home screen's own lines, on the card as it stands. */
    const screen = (visitor) => {
      const homeRooms = visitor ? null : '4', whenLen = formHours(card.length, homeRooms, visitor ? [] : [REGULAR]);
      const env = {
        ...traits, offOn, saveIntent, takeIntent, resumeAction, datePickStart, formHours, formServices, visitor, homeRooms, lastKinds: [REGULAR], ALL_CLEANERS: [her], router: {}, search: '', t: {}, SHEET_EXIT_MS: 0, Alert: {},
        guestAsk: { kind, cleanerId: kind === 'book' ? 'c1' : undefined }, setGuestAsk() {}, setProfile() {}, pushAfterSheet() {}, setSearch() {}, setShowSearchSugg() {}, whenOn: true, whenLate: false, whenTodayYmd: '2027-01-04', whenRangeOf: () => null,
        whenPick: card.pick, whenHour: card.hour, whenLenPicked: card.length, whenLen, whenDay: new Date(2027, 0, 5), whenS0: card.hour * 60, setWhenPick: (x) => { card.pick = x; }, setWhenHour: (x) => { card.hour = x; }, setWhenLen: (x) => { card.length = x; }, setResume: (x) => { out.it = x; },
        setPrebookData() {}, setBooking: (x) => { out.booking = x.id; }, setBookingPreset: (x) => { out.hours = (x.e - x.s) / 60; }, showToast: (m) => { out.said = m; }, urgentPresetRef: out.urgent,
        // The hours of the urgent form, as its opening sets them.
        setUrgentOpen: () => { out.hours = formHours(out.urgent.current.n, '4', [REGULAR]); },
      };
      env.filtered = [];
      const own = screenPart(src, '{ toAccount, comesBack, whenFreeVerdict, actOnIntent }', env);
      if (!visitor && own.whenFreeVerdict(her)) env.filtered = [her];
      return own;
    };
    screen(true).toAccount('/login');
    if (old) { const o = JSON.parse(memoryStore.getItem(INTENT_KEY)); o.when = { urgent: o.when.urgent, ymd: o.when.ymd, h: o.when.h, n: o.when.n }; memoryStore.setItem(INTENT_KEY, JSON.stringify(o)); }
    card.length = null;   // the signed-in home is a screen of its own
    screen(false).comesBack();
    screen(false).actOnIntent(out.it);
    return out.said ?? out.hours;
  };
  for (const kind of ['urgent', 'book']) {
    assert.equal(order(kind), 4, `${kind}: not pressed, his own four rooms`);
    assert.equal(order(kind, { length: 3 }), 3, `${kind}: pressed`);
    assert.equal(order(kind, { length: 3, old: true }), 4, `${kind}: kept with no word of it, not pressed`);
  }
  // Free for what the card said and not for all of his home's: her form, for as long as he was shown her.
  assert.equal(order('book', { busy: [[12.5, 16]] }), 2);
  assert.match(String(order('book', { busy: [[11, 16]] })), /כבר לא פנוי/);
});

// ── 2. The providers, public fields only ────────────────────────────────────

const RAW = {
  id: 'uid_123', name: 'דנה ל.', town: 'חיפה', region: 'north', areas: ['north', 'חיפה', 4],
  services: ['ניקיון רגיל', 5, ''], price: 90, prices: { 'ניקיון רגיל': 95, 'ניקוי עמוק': 0, x: 'a', y: Infinity },
  rating: 7, reviews: 3.7, level: 'gold', verified: true, on: true, onShift: true,
  days: [0, 1, 7, 'x', 3, 2.5], mobile: false, maxKm: 15, langs: ['he', 'en', 1], supplies: true, pay: ['cash', 'bit', null],
  // Never anything of this, whatever the server or a man in the middle adds.
  phone: '0501234567', email: 'a@b.c', address: 'רחוב הרצל 5', bio: 'secret', photo: 'x',
  lat: 32.1, lng: 34.8, bookings: [{ id: 'booking-1' }], availability: { sun: { active: true, start: 8, end: 16 } },
  availabilitySet: true, isReal: true, uid: 'someone-else', hasPhoto: true, showPhone: true,
};

test('a provider: every key built here, and only these', () => {
  const out = toAppCleaner(RAW);
  assert.deepEqual(Object.keys(out).sort(), [...PUBLIC_CLEANER_KEYS].sort());
  const text = JSON.stringify(out);
  for (const secret of ['0501234567', 'a@b.c', 'הרצל', 'secret', 'booking-1', 'someone-else', '"start"']) {
    assert.ok(!text.includes(secret), secret);
  }
  assert.equal(out.phone, '');
  assert.equal(out.bio, '');
  assert.equal(out.cleanerAddress, '');
  assert.equal(out.hasPhoto, false, 'no photo read (lib/useAvatar)');
  assert.equal(out.photoB64, null);
  assert.equal(out.showPhone, false);
  assert.deepEqual(out.availability, {});
  assert.equal(out.availabilitySet, false);
  assert.equal(out.isReal, false);
  assert.equal(out.isPublic, true);
  assert.deepEqual([out.portfolio, out.reviewsList, out.freeActive, out.freeSlots, out.busySlots, out.pendingSlots], [[], [], [], [], [], []]);
  assert.equal(out.busyNow, false);
  assert.equal(out.busyUntil, null);
});

// Ofek, 24.12.2026: whoever did not sign up sees a provider's name and her town.
// No photo, though one is saved, and no address, though the server were to send one.
test('on the screen: her name and her town, with no photo and no address: card, profile and pin', async () => {
  const home = read('app/home.tsx');
  const SECRET = 'data:image/png;base64,SECRET';
  const she = toAppCleaner({ ...RAW, photo: SECRET, photoB64: SECRET, photoUrl: SECRET, cleanerAddress: RAW.address, street: 'הרצל 5', portfolio: [SECRET] });
  // The one signed in sees them of the same provider: what is looked for below is there to be found.
  const signedIn = { ...she, hasPhoto: true, isPublic: undefined, isReal: true, cleanerAddress: RAW.address, phone: RAW.phone, showPhone: true, bio: RAW.bio };
  const asked = [];
  const style = new Proxy({}, { get: () => ({}) });
  const draw = (name, props) => mount((hooks) => {
    const { useAvatar } = loadLib('lib/useAvatar.ts', { react: hooks, './photos': { fetchAvatar: async (uid) => { asked.push(uid); return SECRET; }, resolvePhoto: (d) => d?.photoUrl || d?.photo || d?.photoB64 || '' } });
    const env = {
      ...windowParts, ...retention, ...providerPrice, ...traits, ...hooks, React: { ...hooks, memo: (x) => x }, useAvatar, cityNameOf, stripEmoji, addressText, trNow, trLang: () => 'he',
      cityOf: (t, x) => townShown(x), shownRating: (c) => String(c.rating), servicesAsked: () => [], shapeReview: (x) => x, newestReviews: (x) => x, reviewDate: () => null,
      useLanguage: () => ({ t: translations.he, lang: 'he', isRTL: true, flipSide: true, highContrast: false, textScale: 1 }),
      useAppColors: () => style, createS: () => style, rtlRows: (s) => s, modalTop: () => ({}), useSafeAreaInsets: () => ({ top: 0, bottom: 0 }),
      TEXT: style, HC: style, FREE_TEAL: '', FREE_TEAL_BG: '', FREE_TEAL_TEXT: '', NO_TYPES: [], db: {}, collection: () => ({}), getDocs: async () => ({ empty: true, docs: [], metadata: {} }), fetchPortfolio: async () => [SECRET],
      ...Object.fromEntries(['View', 'T', 'TouchableOpacity', 'LinearGradient', 'Image', 'ServiceInfoBtn', 'Modal', 'SafeAreaView', 'ScrollView', 'HeaderButton', 'Stars', 'Marker', 'ReviewsModal'].map((x) => [x, x])),
    };
    env.CleanerTraitsSection = screenPart(cut(home, 'function CleanerTraitsSection(', '\n}\n', 'the details'), 'CleanerTraitsSection', env);
    return screenPart(cut(home, `function ${name}(`, '\n}\n', name), name, env);
  }, props);
  const seen = async (name, props) => {
    const it = draw(name, props);
    await it.answered();
    const all = it.all();
    const out = { words: it.texts().join(' | '), pictures: all.filter((e) => e.type === 'Image').length, all: all.map((e) => JSON.stringify(Object.entries(e.props).filter(([k, v]) => k !== 'children' && typeof v !== 'function' && !['cleaner', 't', 's'].includes(k)), (k, v) => (k === 'cleaner' ? undefined : v))).join(' ') };
    it.leave();
    return out;
  };
  const none = (out, what) => {
    assert.equal(out.pictures, 0, `${what}: no picture`);
    for (const x of ['SECRET', 'הרצל', RAW.phone, 'secret']) assert.ok(!(out.words + out.all).includes(x), `${what}: ${x}`);
  };
  const nothing = () => {};
  for (const isSel of [false, true]) {
    const card = await seen('CleanerCardInner', { cleaner: she, isSel, onSelect: nothing, onReviews: nothing });
    assert.match(card.words, /דנה ל\..*חיפה/);
    none(card, 'the card');
  }
  const profile = { cleaner: she, visible: true, visitor: true, onClose: nothing, onBook: nothing, onChat: nothing };
  const hers = await seen('CleanerProfile', profile);
  assert.match(hers.words, /דנה ל\. \| חיפה/);
  none(hers, 'the profile');
  assert.deepEqual(asked, [], 'and no photo is asked for');
  // The pin says nothing at all: where the town is.
  assert.deepEqual([she.lat, she.lng], [CITY_COORDS['חיפה'].lat, CITY_COORDS['חיפה'].lng]);
  assert.doesNotMatch(cut(home, 'function CleanerMapMarker(', '\n}\n', 'the pin'), /<T\b|title=|Image|name/);
  // And the same screens show all of it once signed in.
  assert.equal((await seen('CleanerCardInner', { cleaner: signedIn, isSel: false, onSelect: nothing })).pictures, 1);
  const full = await seen('CleanerProfile', { ...profile, cleaner: signedIn, visitor: false });
  assert.ok(full.pictures > 0 && full.words.includes('הרצל'), full.words);
  // …all but her number, though an old record still holds one: it is on an approved booking alone (24.12.2026).
  assert.ok(!(full.words + full.all).includes(RAW.phone) && full.words.includes(translations.he.phoneInBooking), full.words);
  assert.ok(!hers.words.includes(translations.he.phoneInBooking), 'a visitor is told nothing of it');
  assert.match(home, /if \(visitor\) return pub\.cleaners;/, 'a visitor\'s list is the server\'s alone');
  // 25.12.2026: we look at a photo of an ID and at nothing more. The mark says that
  // on her card, and what it means stands on her page. Without one, neither.
  const shown = { ...she, identityVerified: true };
  const marked = await seen('CleanerCardInner', { cleaner: shown, isSel: false, onSelect: nothing });
  assert.ok(marked.words.includes('הוצגה תעודה') && !marked.words.includes('מאומת'), marked.words);
  // Longer than most names in French: it comes after the name, and goes under it where there is no room.
  assert.ok(marked.words.indexOf('הוצגה תעודה') > marked.words.indexOf('דנה'), marked.words);
  assert.match(marked.all, /"flexDirection":"row-reverse","flexWrap":"wrap","maxWidth":"100%"/);
  assert.ok(!(await seen('CleanerCardInner', { cleaner: { ...she, identityVerified: false }, isSel: false, onSelect: nothing })).words.includes('תעודה'));
  const page = await seen('CleanerProfile', { ...profile, cleaner: shown });
  assert.ok(page.words.includes('הוצגה תעודה') && page.words.includes('ראינו צילום של תעודה מזהה. זו לא המלצה.') && !page.words.includes('מאומת'), page.words);
  assert.ok(!(await seen('CleanerProfile', { ...profile, cleaner: { ...she, identityVerified: false } })).words.includes('תעודה'));
});

test('a provider: the server\'s names as the home screen reads them', () => {
  const out = toAppCleaner(RAW);
  assert.equal(out.id, 'uid_123');
  assert.equal(out.uid, 'uid_123', 'her id, not anything sent as uid');
  assert.equal(out.name, 'דנה ל.');
  assert.equal(out.initials, 'דל');
  assert.equal(out.city, 'חיפה');
  assert.equal(out.region, 'north');
  assert.deepEqual(out.workAreas, ['north', 'חיפה']);
  assert.deepEqual(out.types, ['ניקיון רגיל']);
  assert.equal(out.price, 90);
  assert.deepEqual(out.servicePricing, { 'ניקיון רגיל': 95 });
  assert.equal(out.rating, 5, 'clamped');
  assert.equal(out.reviews, 3);
  assert.equal(out.level, 'gold');
  assert.equal(out.identityVerified, true);
  assert.equal(out.available, true);
  assert.equal(out.availableFlag, true);
  assert.equal(out.onShift, true);
  assert.deepEqual(out.workDays, [0, 1, 3]);
  assert.equal(out.isMobile, false);
  assert.equal(out.maxDistance, 15);
  assert.deepEqual(out.languages, ['he', 'en']);
  assert.equal(out.bringSupplies, true);
  // In the order they are shown everywhere; a way there is no more is not one (24.12.2026).
  assert.deepEqual(out.payment, ['bit', 'cash']);
  assert.deepEqual([toAppCleaner({ ...RAW, pay: ['card'] }).payment, toAppCleaner({ ...RAW, pay: ['card', 'bit'] }).payment], [['cash'], ['bit']]);
  // Switched off: not available, and no green dot whatever the server said.
  const off = toAppCleaner({ ...RAW, on: false, onShift: true });
  assert.equal(off.available, false);
  assert.equal(off.availableFlag, false);
  assert.equal(off.onShift, false);
  assert.equal(toAppCleaner({ ...RAW, onShift: 'yes' }).onShift, false);
  // What is missing or odd falls back as the cleaners listener does.
  const bare = toAppCleaner({ id: 'b1', name: ' נועה ' });
  assert.equal(bare.name, 'נועה');
  assert.equal(bare.region, 'center');
  assert.equal(bare.price, 0);
  assert.equal(bare.rating, 0);
  assert.equal(bare.reviews, 0);
  assert.equal(bare.level, undefined);
  assert.equal(bare.maxDistance, undefined);
  assert.equal(bare.bringSupplies, null);
  assert.equal(bare.isMobile, true, 'absent means she travels');
  assert.equal(bare.available, true, 'absent switch means on');
  assert.equal(toAppCleaner({ ...RAW, level: 'diamond' }).level, undefined);
  assert.equal(toAppCleaner({ ...RAW, rating: -2 }).rating, 0);
  assert.equal(toAppCleaner({ ...RAW, reviews: -4 }).reviews, 0);
  assert.equal(toAppCleaner({ ...RAW, supplies: 'yes' }).bringSupplies, null);
});

test('a provider on the map: her town, else where she is to 5 km, else her areas\' or region\'s middle', () => {
  assert.deepEqual(
    (({ lat, lng }) => ({ lat, lng }))(toAppCleaner(RAW)), CITY_COORDS['חיפה'], 'the town, never the raw lat/lng');
  const near = toAppCleaner({ ...RAW, town: null, near: { lat: 32.05, lng: 34.8 } });
  assert.deepEqual([near.lat, near.lng], [32.05, 34.8]);
  const areas = toAppCleaner({ ...RAW, town: '', near: null, areas: ['נתניה'] });
  assert.deepEqual([areas.lat, areas.lng], [CITY_COORDS['נתניה'].lat, CITY_COORDS['נתניה'].lng]);
  const region = toAppCleaner({ ...RAW, town: '', near: { lat: 'x' }, areas: [], region: 'south' });
  assert.deepEqual([region.lat, region.lng], [REGION_CENTER.south.lat, REGION_CENTER.south.lng]);
  const none = toAppCleaner({ id: 'z', name: 'ז' });
  assert.deepEqual([none.lat, none.lng], [REGION_CENTER.center.lat, REGION_CENTER.center.lng]);
});

test('a provider with no usable id or name is left out', () => {
  for (const bad of [{ ...RAW, id: 'a/b' }, { ...RAW, id: '' }, { ...RAW, id: 'x'.repeat(129) }, { ...RAW, id: 12 },
    { ...RAW, name: '   ' }, { ...RAW, name: { he: 'x' } }, null, 'x', [RAW]]) {
    assert.equal(toAppCleaner(bad), null, JSON.stringify(bad)?.slice(0, 60));
  }
});

test('the list: each provider once, in the listener\'s base order; a bad answer throws', () => {
  const r = parseProviders({ v: 1, stale: true, providers: [
    { id: 'a', name: 'ג' }, { id: 'a', name: 'ב' }, { id: 'b', name: 'א' }, { id: 'c/d', name: 'ד' }, null,
  ] });
  assert.deepEqual(r.cleaners.map((c) => c.id), ['b', 'a']);
  assert.equal(r.cleaners[1].name, 'ג', 'the first of a repeated id');
  assert.equal(r.stale, true);
  assert.equal(parseProviders({ v: 1, providers: [] }).stale, false);
  for (const bad of [{ v: 2, providers: [] }, { v: 1 }, { v: 1, providers: {} }, null, []]) {
    assert.throws(() => parseProviders(bad), (e) => e instanceof PublicError && e.status === 200, JSON.stringify(bad));
  }
});

// ── 3. Who is free then ─────────────────────────────────────────────────────

test('free: ids only, "no hours" among them, the server\'s flags with nobody', () => {
  const f = parseFree({ v: 1, free: ['a', 'b', 3], noHours: ['b', 'c'] });
  assert.deepEqual([...f.free], ['a', 'b']);
  assert.deepEqual([...f.noHours], ['b'], 'only who is free');
  assert.equal(f.flag, undefined);
  for (const flag of ['past', 'late', 'beyond']) {
    const x = parseFree({ v: 1, [flag]: true, free: ['a'], noHours: ['a'] });
    assert.equal(x.flag, flag);
    assert.equal(x.free.size, 0, `${flag}: nobody`);
    assert.equal(x.noHours.size, 0);
  }
  for (const bad of [{ v: 2, free: [] }, { v: 1 }, { v: 1, free: 'a' }, null]) {
    assert.throws(() => parseFree(bad), PublicError, JSON.stringify(bad));
  }
  assert.equal(freeQuery('2026-12-23', 10, 2), '/public/free?date=2026-12-23&hour=10&hours=2');
});

test('free: an answer is kept a minute, and never more than 200 of them', () => {
  const c = makeFreeCache();
  const v = { free: new Set(['a']), noHours: new Set() };
  c.set('2026-12-23', 10, 2, v, T0);
  assert.equal(c.get('2026-12-23', 10, 2, T0 + 59_000), v, 'at 59 s');
  assert.equal(c.get('2026-12-23', 10, 2, T0 + 60_000), null, 'at 60 s');
  assert.equal(c.get('2026-12-23', 10, 3, T0), null, 'another length');
  const capped = makeFreeCache(60_000, 200);
  for (let i = 0; i < 200; i++) capped.set('2026-12-23', 6 + (i % 15), 1 + Math.floor(i / 15), v, T0);
  assert.equal(capped.get('2026-12-23', 6, 1, T0), v, '200 kept');
  capped.set('2026-12-24', 10, 2, v, T0);
  assert.equal(capped.get('2026-12-23', 6, 1, T0), null, 'the 201st starts again from empty');
  assert.equal(capped.get('2026-12-24', 10, 2, T0), v);
});

test('free: what the card shows — "nobody" only from a real answer, the last one dimmed while the next comes', () => {
  const A = { free: new Set(['a']), noHours: new Set() };
  const B = { free: new Set(['b']), noHours: new Set() };
  const NOBODY = { free: new Set(), noHours: new Set() };
  const is = (got, want, msg) => {
    assert.equal(got.value, want.value, `${msg}: value`);
    assert.equal(got.failed, want.failed, `${msg}: failed`);
    assert.equal(got.pending, want.pending, `${msg}: pending`);
  };
  is(freeView('', { key: '', value: A }, A, A), { value: null, failed: false, pending: false }, 'no question');
  is(freeView('k1', null, null, null), { value: null, failed: false, pending: true }, 'the first question, on its way');
  is(freeView('k2', { key: 'k1', value: A }, A, null), { value: A, failed: false, pending: true }, 'the next on its way: the last one stays');
  is(freeView('k2', { key: 'k2', value: B }, B, null), { value: B, failed: false, pending: false }, 'answered');
  is(freeView('k2', { key: 'k2', value: NOBODY }, NOBODY, null), { value: NOBODY, failed: false, pending: false }, 'nobody: a real answer');
  is(freeView('k2', { key: 'k2', failed: true }, A, null), { value: null, failed: true, pending: false },
    'failed: never "nobody", and not the last answer as if it were this one');
  is(freeView('k1', { key: 'k2', value: B }, B, A), { value: A, failed: false, pending: false },
    'back to a question answered in the last minute: at once, never "checking"');
  is(freeView('k1', { key: 'k1', value: A }, A, B), { value: A, failed: false, pending: false }, 'its own answer first');
  is(freeView('k1', null, A, null), { value: A, failed: false, pending: true }, 'after "try again": on its way');
});

const URL1 = 'https://notify.test/public/providers';
const answer = (status, body, { notJson = false } = {}) => ({
  ok: status >= 200 && status < 300,
  status,
  json: async () => { if (notJson) throw new SyntaxError('Unexpected token <'); return body; },
});
const abortError = () => Object.assign(new Error('Aborted'), { name: 'AbortError' });
// Like fetch: stops when its signal does, at once when it already has.
const hangs = (url, init) => new Promise((_, reject) => {
  if (init.signal.aborted) { reject(abortError()); return; }
  init.signal.addEventListener('abort', () => reject(abortError()));
});
const isPub = (message, status) => (e) => e instanceof PublicError && e.message === message && e.status === status;

test('fetch: the app names itself — no Origin, no cookies — and an answer is an object', async () => {
  const calls = [];
  const body = await getPublicJson(URL1, { fetchImpl: async (url, init) => { calls.push({ url, init }); return answer(200, { v: 1, providers: [] }); } });
  assert.deepEqual(body, { v: 1, providers: [] });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, URL1);
  assert.equal(calls[0].init.method, 'GET');
  assert.deepEqual(calls[0].init.headers, { 'X-AM-Client': 'app', Accept: 'application/json' });
  assert.ok(!Object.keys(calls[0].init.headers).some((k) => k.toLowerCase() === 'origin'), 'never the website\'s Origin');
  assert.equal(calls[0].init.credentials, 'omit');
  assert.ok(calls[0].init.signal instanceof AbortSignal);
});

test('fetch: no answer is never an empty list — 403 (an old server), 429, 503, 404, not JSON, no network', async () => {
  for (const status of [403, 404, 429, 500, 503]) {
    await assert.rejects(getPublicJson(URL1, { fetchImpl: async () => answer(status, { v: 1, providers: [] }) }), isPub(`HTTP ${status}`, status), `${status}`);
  }
  await assert.rejects(getPublicJson(URL1, { fetchImpl: async () => answer(200, null, { notJson: true }) }), isPub('bad answer', 200), 'not JSON');
  for (const bad of [null, [], 'x', 3, true]) {
    await assert.rejects(getPublicJson(URL1, { fetchImpl: async () => answer(200, bad) }), isPub('bad answer', 200), JSON.stringify(bad));
  }
  await assert.rejects(getPublicJson(URL1, { fetchImpl: async () => { throw new TypeError('Network request failed'); } }), isPub('network', 0));
});

test('fetch: ten seconds at most, before the answer or while its body comes', async () => {
  assert.equal(FETCH_TIMEOUT_MS, 10_000);
  for (const where of ['answer', 'body']) {
    let fire = null;
    let waited = 0;
    const cleared = [];
    const fetchImpl = where === 'answer' ? hangs : async (url, init) => ({ ok: true, status: 200, json: () => hangs(url, init) });
    const p = getPublicJson(URL1, {
      fetchImpl,
      setTimer: (fn, ms) => { fire = fn; waited = ms; return 'timer-1'; },
      clearTimer: (id) => { cleared.push(id); },
    });
    await new Promise((r) => setImmediate(r));
    assert.equal(waited, 10_000, `${where}: the default wait`);
    fire();
    await assert.rejects(p, isPub('timeout', 0), where);
    assert.deepEqual(cleared, ['timer-1'], `${where}: the clock is stopped`);
  }
  // And with a real clock.
  await assert.rejects(getPublicJson(URL1, { fetchImpl: hangs, timeoutMs: 15 }), isPub('timeout', 0));
});

test('fetch: stopped by the caller (another day picked) is thrown as it came — no failure to show', async () => {
  const outer = new AbortController();
  const p = getPublicJson(URL1, { fetchImpl: hangs }, outer.signal);
  outer.abort();
  await assert.rejects(p, (e) => !(e instanceof PublicError) && e.name === 'AbortError');
  const done = new AbortController();
  done.abort();
  await assert.rejects(getPublicJson(URL1, { fetchImpl: hangs }, done.signal), (e) => !(e instanceof PublicError) && e.name === 'AbortError', 'already stopped');
  const mid = new AbortController();
  const p2 = getPublicJson(URL1, { fetchImpl: async (url, init) => ({ ok: true, status: 200, json: () => hangs(url, init) }) }, mid.signal);
  await new Promise((r) => setImmediate(r));
  mid.abort();
  await assert.rejects(p2, (e) => !(e instanceof PublicError) && e.name === 'AbortError', 'while the body came');
  // Its listener is taken off again, answered or not.
  const seen = { add: 0, remove: 0 };
  const fake = { aborted: false, addEventListener: () => { seen.add++; }, removeEventListener: () => { seen.remove++; } };
  await getPublicJson(URL1, { fetchImpl: async () => answer(200, { v: 1 }) }, fake);
  await assert.rejects(getPublicJson(URL1, { fetchImpl: async () => answer(503, {}) }, fake), isPub('HTTP 503', 503));
  assert.deepEqual(seen, { add: 2, remove: 2 });
});

// ── 4. The server's address ─────────────────────────────────────────────────

test('address: a store build asks the live server; an emulator build only a local one', () => {
  assert.equal(PROD_NOTIFY_URL, 'https://am-clean-notify.amclean.workers.dev');
  assert.equal(PROD_NOTIFY_URL, read('lib/notify.ts').match(/'(https:\/\/am-clean-notify[^']+)'/)[1], 'the same as lib/notify');
  assert.equal(publicBase({}), PROD_NOTIFY_URL);
  // …and a build for the emulator never calls it, whatever address it was given (24.12.2026).
  const src = read('lib/notify.ts'), from = src.indexOf('const LOCAL_NOTIFY_URL'), to = src.indexOf(";\n", src.indexOf('export const NOTIFY_URL')) + 1;
  const urlOf = (env) => new Function('process', `${src.slice(from, to).replace('export const NOTIFY_URL =', 'const url =')} return url;`)({ env });
  assert.equal(urlOf({}), PROD_NOTIFY_URL);
  assert.equal(urlOf({ EXPO_PUBLIC_NOTIFY_URL: 'http://127.0.0.1:8816' }), PROD_NOTIFY_URL, 'a store build ignores a local address');
  assert.equal(urlOf({ EXPO_PUBLIC_USE_EMULATOR: '1', EXPO_PUBLIC_NOTIFY_URL: 'http://127.0.0.1:8816' }), 'http://127.0.0.1:8816');
  for (const given of [undefined, '', PROD_NOTIFY_URL, 'https://example.com', 'http://127.0.0.1:8816.evil.com']) {
    assert.equal(urlOf({ EXPO_PUBLIC_USE_EMULATOR: '1', EXPO_PUBLIC_NOTIFY_URL: given }), 'http://127.0.0.1:8790', String(given));
  }
  assert.equal(publicBase({ notifyUrl: 'http://127.0.0.1:8790' }), PROD_NOTIFY_URL, 'not in emulator mode: the address is ignored');
  assert.equal(publicBase({ useEmulator: '0', notifyUrl: 'http://127.0.0.1:8790' }), PROD_NOTIFY_URL);
  const refused = (env) => assert.throws(() => publicBase(env), (e) => e instanceof PublicError && e.status === 0 && /^config:/.test(e.message), JSON.stringify(env));
  refused({ useEmulator: '1' });
  refused({ useEmulator: '1', notifyUrl: '   ' });
  refused({ useEmulator: '1', notifyUrl: 'https://am-clean-notify.amclean.workers.dev' }); // the fallback lib/notify makes
  refused({ useEmulator: '1', notifyUrl: 'https://smartclean1-db1fb.web.app' });
  refused({ useEmulator: '1', notifyUrl: 'http://192.168.1.5:8790' });
  refused({ useEmulator: '1', notifyUrl: 'ftp://127.0.0.1' });
  refused({ useEmulator: '1', notifyUrl: '127.0.0.1:8790' });
  refused({ useEmulator: '1', notifyUrl: 'http://127.0.0.1:1@am-clean-notify.amclean.workers.dev' });
  refused({ useEmulator: '1', notifyUrl: 'http://localhost.evil.example' });
  refused({ useEmulator: '1', notifyUrl: 'http://x.workers.dev', emulatorHost: 'x.workers.dev' });
  assert.equal(publicBase({ useEmulator: '1', notifyUrl: 'http://127.0.0.1:8790/' }), 'http://127.0.0.1:8790', 'trailing slash trimmed');
  assert.equal(publicBase({ useEmulator: '1', notifyUrl: ' http://localhost:8790 ' }), 'http://localhost:8790');
  assert.equal(publicBase({ useEmulator: '1', notifyUrl: 'http://10.0.2.2:8790' }), 'http://10.0.2.2:8790', 'the Android emulator\'s host');
  assert.equal(publicBase({ useEmulator: '1', notifyUrl: 'http://[::1]:8790' }), 'http://[::1]:8790');
  assert.equal(publicBase({ useEmulator: '1', notifyUrl: 'http://192.168.1.5:8790', emulatorHost: ' 192.168.1.5 ' }), 'http://192.168.1.5:8790', 'the emulator host it was given');
  assert.equal(hostOf('http://[::1]:8790/x'), '[::1]');
  assert.equal(hostOf('HTTP://LocalHost:1/'), 'localhost');
  assert.equal(hostOf('ftp://127.0.0.1'), '');
  assert.equal(hostOf(''), '');
});

// ── 5. Where each one stands ────────────────────────────────────────────────

test('routing: \'/\' is the visitor\'s home; signed in, never a sign-in screen', () => {
  const cases = [
    [[undefined, false, false], null],
    [['index', false, false], null],
    [['home', false, false], '/'],
    [['profile', false, false], '/'],
    [['messages', false, false], '/'],
    [['admin', false, false], '/'],
    [['login', false, false], null],
    [['register', false, false], null],
    [['providers', false, false], null],
    [[undefined, true, false], '/home'],
    [['index', true, false], '/home'],
    [['login', true, true], '/admin'],
    [['register', true, false], '/home'],
    [['providers', true, false], '/home'],
    [['home', true, false], null],
    [['admin', true, true], null],
    // A personal link's route goes home by itself, with whose link it is (1.1.2027, app/n).
    [['n', false, false], null],
    [['n', true, false], null],
  ];
  for (const [args, want] of cases) assert.equal(authRedirect(...args), want, JSON.stringify(args));
  assert.equal(isAuthSegment('onboarding'), false);
  assert.equal(frontView(true), 'wait', 'signed in: never the visitor\'s home, not for a frame');
  assert.equal(frontView(false), 'visitor');
  for (const can of [true, false]) {
    const calls = [];
    toFront({ canDismiss: () => can, dismissAll: () => calls.push('dismissAll'), replace: (h) => calls.push(`replace ${h}`) });
    assert.deepEqual(calls, can ? ['dismissAll', 'replace /'] : ['replace /']);
  }
});

test('routing: a gate\'s "back to sign-in" lands on the sign-in form, once (as the website\'s gates)', () => {
  setSignedOutTo('/login', T0);
  assert.equal(authRedirect('home', true, false, T0 + 5000), null, 'still signed in: nothing yet');
  assert.equal(authRedirect('home', false, false, T0 + 12_000), '/login', 'signed out: the form, not the visitor\'s home');
  assert.equal(authRedirect('home', false, false, T0 + 12_001), '/', 'once: the next sign-out is the visitor\'s home again');
  setSignedOutTo('/login', T0);
  assert.equal(authRedirect('register', false, false, T0), '/login', 'a new account\'s gate over /register');
  setSignedOutTo('/login', T0);
  assert.equal(authRedirect('login', false, false, T0), null, 'already there');
  assert.equal(authRedirect('profile', false, false, T0), '/', 'read once there too');
  // A sign-out that failed (the gate forgets it), or one that never came.
  setSignedOutTo('/login', T0);
  setSignedOutTo(null);
  assert.equal(authRedirect('home', false, false, T0), '/');
  setSignedOutTo('/login', T0);
  assert.equal(authRedirect('home', false, false, T0 + SIGNED_OUT_TO_MS), '/', 'a minute on: not that sign-out');
  setSignedOutTo('/login', T0);
  assert.equal(authRedirect('home', false, false, T0 - 1), '/', 'a clock that went back');
  // Signed in it is never used: home or admin, as always.
  setSignedOutTo('/login', T0);
  assert.equal(authRedirect('login', true, false, T0), '/home');
  assert.equal(authRedirect('index', true, true, T0), '/admin');
  setSignedOutTo(null);
  // Both gates set it just before their sign-out, and forget it if that fails.
  for (const f of ['lib/EmailVerifyGate.tsx', 'lib/LocationGate.tsx']) {
    const src = read(f);
    const at = src.indexOf("setSignedOutTo('/login');");
    assert.ok(at > 0, f);
    assert.match(src.slice(at), /^setSignedOutTo\('\/login'\);\n\s+(await )?signOutOfDevice\(\)\.catch\(\(\) => \{ setSignedOutTo\(null\); \}\);/, f);
  }
  assert.ok(read('app/login.tsx').includes(": router.replace('/'))"), 'its "חזרה" with nothing under it: the visitor\'s home');
});

// ── 6. Texts, in every language ─────────────────────────────────────────────

const NEW_KEYS = [
  'guestLoginBtn', 'guestSignUpBtn', 'guestProviderBtn', 'guestAskTitle', 'guestMoreAfterLogin', 'guestResumeTaken', 'guestListFailed',
  'whenLoading', 'whenCheckFailed', 'locationBlockedGuest', 'provPreviewBadge', 'provJoinTitle', 'provJoinSub',
  'provWhy1Title', 'provWhy1Sub', 'provWhy2Title', 'provWhy2Sub', 'provWhy3Title', 'provWhy3Sub',
  'provWhy4Title', 'provWhy4Sub', 'provFreeLine', 'provContinueBtn', 'provSampleNames',
];
// The app's own words the visitor's screens show beside them.
const REUSED_KEYS = [
  'tryAgainBtn', 'notNowBtn', 'wordBack', 'wordMenu', 'a11yOpenMenu', 'loginBtn', 'registerLink', 'drawerLanguage',
  'privacyLink', 'termsLink', 'boardHelpBtn', 'searchPlaceholder', 'nextJobLabel', 'nextJobOpen', 'jobBoardTitle',
  'claimJobBtn', 'chatBeforeBtn', 'urgentBadge', 'totalShort', 'aptBuildingLabel', 'privateHouseLabel',
  'kmUnit', 'cleanerNotFound', 'activeStatus', 'accessibilityTitle', 'perHourShort', 'urgentToday', 'filterBtn',
];
const LANGS = ['he', 'en', 'ru', 'ar', 'fr', 'hi', 'uk'];

test('texts: the 24 new ones, in all 7 languages, copied from the website', () => {
  assert.equal(NEW_KEYS.length, 24);
  const src = read('lib/translations.ts');
  for (const k of NEW_KEYS) {
    assert.equal(src.match(new RegExp(`\\b${k}: '`, 'g'))?.length ?? 0, 7, `${k}: once per language`);
  }
  for (const L of LANGS) {
    for (const k of [...NEW_KEYS, ...REUSED_KEYS]) {
      const v = translations[L]?.[k];
      assert.ok(typeof v === 'string' && v.trim(), `${L}.${k}`);
    }
    assert.equal(translations[L].provSampleNames.split('|').filter((x) => x.trim()).length, 4, `${L}: four sample names`);
  }
});

// ── 7. The screens, read off their source ───────────────────────────────────

test('screens: \'/\' draws the visitor\'s home only signed out; sign-in is /login', () => {
  const front = read('app/index.tsx');
  assert.ok(front.includes('<HomeScreen visitor />'));
  assert.ok(front.includes('frontView('));
  assert.ok(!front.includes('signInWithEmailAndPassword'), 'the sign-in form moved');
  assert.ok(read('app/login.tsx').includes('signInWithEmailAndPassword'));
  const layout = read('app/_layout.tsx');
  assert.ok(layout.includes('authRedirect('));
  assert.ok(layout.includes('router.dismissAll()'), 'nothing left under the next screen');
  assert.ok(layout.includes("if (to === '/admin') clearIntent();"));
  for (const f of ['app/home.tsx', 'app/profile.tsx', 'app/admin.tsx']) {
    const src = read(f);
    assert.ok(src.includes('toFront(router);'), `${f}: signed out to the visitor's home with nothing under it`);
    assert.ok(!src.includes("router.replace('/');"), f);
  }
  // Android draws under the status bar (React Native's SafeAreaView pads iOS only).
  assert.ok(read('app/login.tsx').includes("const backTop = Platform.OS === 'android' ? insets.top + 16 : 16;"));
  const reg = read('app/register.tsx');
  assert.ok(reg.includes("useState<'client' | 'cleaner'>(roleParam === 'cleaner' ? 'cleaner' : 'client')"), 'the provider\'s role from the preview');
  assert.ok(reg.includes("if (role === 'cleaner') clearIntent();"), 'a visitor\'s order is a client\'s');
});

test('screens: the app names itself and never fakes the website\'s Origin', () => {
  const src = read('lib/publicProviders.ts');
  assert.ok(src.includes('getPublicJson(base + path,'), 'every read goes through lib/publicData (tested above)');
  for (const f of ['lib/publicProviders.ts', 'lib/publicData.ts']) {
    const src2 = read(f);
    assert.ok(!/['"]Origin['"]\s*:/.test(src2) && !/\bOrigin\s*:\s*[A-Za-z'"`]/.test(src2.replace(/\/\/.*|\/\*[\s\S]*?\*\//g, '')), `${f}: no Origin header`);
  }
  assert.ok(src.includes('return { ...freeView(key, got, last, hit), retry };'), 'the card\'s state is freeView\'s');
  // The preview reads nothing at all.
  const prev = read('app/providers.tsx');
  assert.ok(!/firebase|publicProviders|fetch\(/.test(prev), 'app/providers reads nothing');
});

test('screens: the visitor\'s home reads nothing that needs an account', () => {
  const home = read('app/home.tsx');
  assert.ok(home.includes('if (visitor) return pub.cleaners;'), 'the server\'s list as it is, read straight from the hook');
  // The header's button says "הרשמה" and opens the sign-up form, where signing
  // in is a link (Ofek, 22.12.2026).
  assert.match(home, /onPress=\{\(\) => router\.push\('\/register'\)\}\n[^\n]*\n[^\n]*\n\s*>\n[^\n]*guestSignUpBtn/, 'the header: sign-up');
  assert.ok(read('app/register.tsx').includes("router.dismissTo('/login' as any)"), 'and from there to sign-in');
  assert.ok(!home.includes('setRealCleaners(pub.cleaners)'), 'never copied a frame late ("no providers" for a frame)');
  assert.ok(home.includes("((visitor ? pub.loaded : cleanersLoad === 'ready') || ALL_CLEANERS.length > 0)"));
  assert.match(home, /router\.setParams\(\{ editJobId: undefined \}\);\n(\s*\/\/.*\n)*\s*if \(visitor\) return;\n/,
    'a deep link to edit a job reads no booking for a visitor');
  assert.ok(home.includes('resumeGate({ role: myRole, cleanersLoaded, screenCovered })'), 'the resume waits as tested above');
  assert.ok(home.includes('const step = resumeAction(it, {'), 'and goes where tested above');
  assert.ok(home.includes('if (!visible || !cleaner?.id || visitor)'), 'no reviews read');
  assert.ok(home.includes('if (!visible || !uid || visitor)'), 'no gallery read');
  assert.match(home, /if \(visitor\) return;\n\s+if \(screenCovered \|\| locationAsked\.current\) return;/, 'no location prompt on arrival');
  assert.ok(home.includes('if (resumeVisit.current) return;'), 'no help over a resumed order');
  assert.ok(home.includes('if (myRole === null && !visitor) {'), 'a visitor has no role and gets no spinner');
  // The windows only a signed-in user can use are never mounted for a visitor.
  for (const sheet of ['<PostJobModal\n', '<BookingModal\n', '<QuickRebookModal\n', '<AppWindow visible={urgentOpen}']) {
    const at = home.indexOf(sheet);
    assert.ok(at > 0, sheet);
    assert.equal(home.indexOf(sheet, at + 1), -1, `${sheet.trim()} is drawn in one place`);
    assert.match(home.slice(at - 40, at), /\{!visitor && \(\n\s*$/, `${sheet.trim()} is never mounted for a visitor`);
  }
  assert.ok(home.includes('{!visitor && <ChatModal'));
});

test('map: a visitor\'s map opens on the providers, as on the website (never the whole region)', () => {
  assert.equal(visitorMapRegion([]), null, 'no pin: the map stays');
  assert.equal(visitorMapRegion([{ lat: NaN, lng: 34.8 }, { lat: 200, lng: 1 }]), null, 'no usable pin');
  // One pin: on it, close in.
  assert.deepEqual(visitorMapRegion([{ lat: 32.08, lng: 34.78 }]),
    { latitude: 32.08, longitude: 34.78, latitudeDelta: VISITOR_MAP_MIN_SPAN, longitudeDelta: VISITOR_MAP_MIN_SPAN });
  // Pins inside one city region: all of them, centered.
  const tlv = [{ lat: 32.05, lng: 34.76 }, { lat: 32.10, lng: 34.80 }, { lat: 32.15, lng: 34.85 }];
  const r1 = visitorMapRegion(tlv);
  assert.ok(Math.abs(r1.latitude - 32.10) < 1e-9 && Math.abs(r1.longitude - 34.805) < 1e-9);
  assert.ok(r1.latitudeDelta >= 0.1 * 1.3 - 1e-9 && r1.latitudeDelta <= VISITOR_MAP_SPAN);
  // Haifa to Be'er Sheva: never the whole country — a real pin near the
  // middle, at city-region level.
  const wide = [{ lat: 32.79, lng: 34.99 }, { lat: 32.08, lng: 34.78 }, { lat: 32.18, lng: 34.87 }, { lat: 31.25, lng: 34.79 }, { lat: 32.33, lng: 34.86 }];
  const r2 = visitorMapRegion(wide);
  assert.equal(r2.latitudeDelta, VISITOR_MAP_SPAN);
  assert.ok(wide.some(p => p.lat === r2.latitude && p.lng === r2.longitude), 'centered on a real pin');
  assert.deepEqual([r2.latitude, r2.longitude], [32.18, 34.87], 'the pin nearest the median');
  // The nearest pin is measured in distance, not in raw degrees: here a
  // degree of longitude is 0.85 of a degree of latitude (cos 32°), so 0.11°
  // east is nearer than 0.10° north.
  const cos = [{ lat: 32.0, lng: 35.01 }, { lat: 32.1, lng: 34.9 }, { lat: 31.2, lng: 34.5 }, { lat: 32.9, lng: 35.3 }, { lat: 31.5, lng: 34.6 }];
  const r3 = visitorMapRegion(cos);
  assert.deepEqual([r3.latitude, r3.longitude], [32.0, 35.01], 'nearest by distance, not by degrees');
  // Two far groups (Haifa, Tel Aviv): on the larger one's middle pin, not on
  // the empty ground between them.
  const two = [{ lat: 32.80, lng: 35.00 }, { lat: 32.81, lng: 35.01 }, { lat: 32.07, lng: 34.78 }, { lat: 32.08, lng: 34.79 }, { lat: 32.09, lng: 34.80 }];
  const r4 = visitorMapRegion(two);
  assert.deepEqual([r4.latitude, r4.longitude], [32.09, 34.80]);
});

test('map: the visitor\'s map moves once, and never after they put it somewhere', () => {
  const pins = [{ lat: 32.05, lng: 34.76 }, { lat: 32.10, lng: 34.80 }];
  const base = { visitor: true, fitted: false, ready: true, moved: false, pins };
  const go = visitorMapStep(base);
  assert.equal(go.latch, true);
  assert.ok(go.region && Math.abs(go.region.latitude - 32.075) < 1e-9);
  // Signed in, already done, or the map not ready yet: nothing, and nothing settled.
  for (const s of [{ visitor: false }, { fitted: true }, { ready: false }]) {
    assert.deepEqual(visitorMapStep({ ...base, ...s }), { latch: false, region: null }, JSON.stringify(s));
  }
  // The visitor moved the map first (search, city filter, near me, a card, a pan):
  // settled for this visit without moving — a late list never pulls it away.
  assert.deepEqual(visitorMapStep({ ...base, moved: true }), { latch: true, region: null });
  // No pins yet: wait, unsettled, so the list that comes still opens the map on them.
  assert.deepEqual(visitorMapStep({ ...base, pins: [] }), { latch: false, region: null });
  // The screen: every way of putting the map somewhere counts, a gesture latches, the step decides.
  const home = read('app/home.tsx');
  assert.ok(home.includes("moved: nearbyMode || !!search.trim() || !!filterCity.trim() || !!selected,"));
  // A place that came before the map was drawn moves it once the map is there (an iPhone, 25.12.2026).
  assert.ok(home.includes('}, [nearbyMode, userCoords, mapReady]);'));
  assert.ok(home.includes('if (step.latch) visitorMapFitted.current = true;'));
  assert.ok(home.includes('if (step.region) mapRef.current?.animateToRegion(step.region, 0);'));
  assert.ok(home.includes('if (d?.isGesture) visitorMapFitted.current = true;'));
  assert.ok(home.includes('onMapReady={() => setMapReady(true)}'));
});

test('the visitor header: labels shrink only where the row is too narrow for them', () => {
  const size = (lang, w, scale = 1, filter = false) => {
    const h = visitorHeaderText(lang, w, scale, filter);
    return { app: Math.round(h.fontSize * scale * 100) / 100, phone: Math.round(h.fontSize * scale * h.maxFontSizeMultiplier * 100) / 100, gap: h.gap };
  };
  // Hebrew: the ordinary size everywhere, and it still grows with both settings.
  for (const w of [320, 360, 384, 411, 800]) assert.equal(size('he', w).app, 13, `he ${w}`);
  assert.equal(size('he', 384, 1.3).app, 16.9);
  assert.equal(size('he', 384).phone, 15.6);
  // Russian: 11 at 360 (seen on the emulator), its full size on a wide screen.
  assert.equal(size('ru', 360).app, 11);
  assert.equal(size('ru', 360, 1.3).phone, 11, 'neither setting may push the word out');
  assert.equal(size('ru', 800, 1.3).app, 16.9, 'a tablet has the room');
  assert.equal(size('fr', 393).app, 13, 'French fits at the ordinary size');
  // The smallest screens: 10 points, closer together.
  assert.deepEqual(size('ru', 320), { app: 10, phone: 10, gap: 4 });
  // A filter's count takes room of its own.
  assert.ok(size('en', 320, 1.3, true).app < size('en', 320, 1.3).app);
  // Never above what the row was drawn for, never below 10.
  for (const lang of ['he', 'en', 'ru', 'ar', 'fr', 'hi', 'uk']) for (let w = 300; w <= 1000; w += 20) for (const sc of [1, 1.15, 1.3]) {
    const h = size(lang, w, sc, w % 40 === 0);
    assert.ok(h.app >= 10 && h.phone <= 16.91, `${lang} ${w} ${sc} ${h.app} ${h.phone}`);
  }
});
