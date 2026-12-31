// The client's side of four checks (21.12.2026):
//  1. "post again" after a provider cancelled: written at the id the notify
//     Worker gives its own copy, in a transaction (lib/repostCopy), so the job
//     is never on the board twice — what the transaction decides
//     (lib/bookingOrigin repostSlot).
//  2. The client's own double-booking guard, across midnight
//     (lib/bookingSlot requestsOverlap): the same day exactly as before.
//  3. More time on a job: only the hours it adds, only jobs from this one on
//     (lib/bookingSlot extensionRunsInto).
//  4. The same at the client's approval, from the hours she publishes
//     (lib/bookingSlot extensionBlockedAt).
//  5. Your own profile, both halves, as text where text is shown
//     (lib/docShape shapeOwnProfile).
//  6. The addresses offered while one is typed (lib/addressSuggest, 24.12.2026).
//  7. Addresses an old build kept on the phone (lib/savedAddresses).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { repostCopyId, repostSlot } from '../.tsbuild/bookingOrigin.mjs';
import {
  sameDayOverlap, requestsOverlap, extensionRunsInto, approvedWindows, extensionBlockedAt,
} from '../.tsbuild/bookingSlot.mjs';
import { bookingBusyWindow, windowsOverlap } from '../.tsbuild/jobUtils.mjs';
import { shapeOwnProfile } from '../.tsbuild/docShape.mjs';
import { NOMINATIM_REST_MS, SUGGEST_LIMIT_MS, offerText, suggestAddresses } from '../.tsbuild/addressSuggest.mjs';
import * as addressLine from '../.tsbuild/addressLine.mjs';
import * as jobUtils from '../.tsbuild/jobUtils.mjs';
import * as rebookList from '../.tsbuild/rebookList.mjs';
import * as orderMemory from '../.tsbuild/orderMemory.mjs';
import { reconcile } from '../.tsbuild/profileFields.mjs';
import { loadLib } from './drawn.mjs';

// ── 1. post again ────────────────────────────────────────────────────────────

const ME = 'client1';
const serverCopy = (o = {}) => ({ clientUid: ME, status: 'pending', open: true, autoReposted: true, repostedFrom: 'b1', ...o });
const myCopy = (o = {}) => ({ clientUid: ME, status: 'pending', open: true, repostedFrom: 'b1', ...o });

test('repostCopyId: the id the Worker writes its copy at', () => {
  assert.equal(repostCopyId('b1'), 'b1-r');
  // A copy cancelled and posted again: its own copy, one more -r.
  assert.equal(repostCopyId('b1-r'), 'b1-r-r');
});

test('repostSlot: nothing there — the client writes its copy there', () => {
  assert.equal(repostSlot('b1', null, ME), 'write');
  assert.equal(repostSlot('b1', undefined, ME), 'write');
});

test('repostSlot: the server\'s copy, live — "posted again", nothing written', () => {
  for (const status of ['pending', 'confirmed', 'onway', 'active']) {
    assert.equal(repostSlot('b1', serverCopy({ status }), ME), 'server', status);
  }
  // Taken by a provider meanwhile: still the server's, still up.
  assert.equal(repostSlot('b1', serverCopy({ open: false, cleanerId: 'p2' }), ME), 'server');
});

test('repostSlot: another live copy of the client\'s own — "already posted"', () => {
  assert.equal(repostSlot('b1', myCopy(), ME), 'duplicate');
  // autoReposted for another booking is not the server's copy of this one.
  assert.equal(repostSlot('b1', serverCopy({ repostedFrom: 'other' }), ME), 'duplicate');
  // autoReposted must be exactly true, as the Worker writes it.
  assert.equal(repostSlot('b1', serverCopy({ autoReposted: 'yes' }), ME), 'duplicate');
});

test('repostSlot: the id taken by a cancelled copy, or by someone else — under a new id, as before', () => {
  assert.equal(repostSlot('b1', serverCopy({ status: 'cancelled' }), ME), 'elsewhere');
  assert.equal(repostSlot('b1', myCopy({ status: 'cancelled', cancelledBy: 'client' }), ME), 'elsewhere');
  // A booking some other account created at that id: never "posted again" off it.
  assert.equal(repostSlot('b1', serverCopy({ clientUid: 'intruder' }), ME), 'elsewhere');
  assert.equal(repostSlot('b1', myCopy(), ''), 'elsewhere');
});

// The two writers on one id: the Worker creates only if nothing is there (a
// precondition; 409 = already there); the client's transaction reads and then
// writes, and a write by the Worker in between makes it run again. Every order
// leaves exactly one live copy.
test('the Worker and the client on one id: one live copy whichever comes first', () => {
  const id = repostCopyId('b1');
  const worker = (store) => { if (!store.has(id)) store.set(id, serverCopy()); };
  const client = (store) => {
    const slot = repostSlot('b1', store.get(id) ?? null, ME);
    if (slot === 'write') store.set(id, myCopy());
    return slot;
  };
  // The client's transaction: read, (maybe the Worker), commit only if what it
  // read is still so — else it runs again from the read.
  const clientTx = (store, between) => {
    for (let attempt = 0; attempt < 5; attempt++) {
      const seen = store.get(id) ?? null;
      const slot = repostSlot('b1', seen, ME);
      if (attempt === 0) between(store);
      if ((store.get(id) ?? null) !== seen) continue;
      if (slot === 'write') store.set(id, myCopy());
      return slot;
    }
    throw new Error('never settled');
  };
  const live = (store) => [...store.values()].filter((x) => x.status !== 'cancelled').length;

  let s = new Map(); worker(s); assert.equal(client(s), 'server'); assert.equal(live(s), 1);
  s = new Map(); assert.equal(client(s), 'write'); worker(s); assert.equal(live(s), 1);
  assert.equal(s.get(id).autoReposted, undefined, 'the client\'s copy stands');
  // The race of the 5k simulation: the Worker writes between the client's read and its write.
  s = new Map(); assert.equal(clientTx(s, worker), 'server'); assert.equal(live(s), 1);
  assert.equal(s.get(id).autoReposted, true, 'the server\'s copy stands');
});

// ── 2. the client's own guard, across midnight ───────────────────────────────

const TIMES = ['', 'abc', '7:00', '07:00', '09:30', '12:00', '13:00', '22:00', '23:30', '24:00', '25:00', '00:00'];
const HOURS = [undefined, null, 0, -1, 1, 1.5, 2, 3, 6, 12, 'x'];

test('requestsOverlap on the same date is sameDayOverlap, exactly as before', () => {
  for (const a of TIMES) for (const b of TIMES) for (const ha of HOURS) for (const hb of [2, undefined, 6]) {
    assert.equal(
      requestsOverlap({ date: '2026-12-21', startTime: a, hours: ha }, { date: '2026-12-21', startTime: b, hours: hb }),
      sameDayOverlap(a, ha, b, hb),
      `${a}/${ha} vs ${b}/${hb}`,
    );
  }
  // Even a date that cannot be read: the same text, the same day, as before.
  assert.equal(requestsOverlap({ date: 'x', startTime: '10:00', hours: 2 }, { date: 'x', startTime: '11:00', hours: 2 }), true);
});

test('requestsOverlap across midnight (review 21.12.2026)', () => {
  const D = '2026-12-21'; const N = '2026-12-22';
  // Urgent at 22:00 for six hours runs to 04:00: a board job at 01:00 the next morning clashes — both ways round.
  assert.equal(requestsOverlap({ date: N, startTime: '01:00', hours: 2 }, { date: D, startTime: '22:00', hours: 6 }), true);
  assert.equal(requestsOverlap({ date: D, startTime: '22:00', hours: 6 }, { date: N, startTime: '01:00', hours: 2 }), true);
  // Ends at midnight sharp: the next morning is free; touching is no clash.
  assert.equal(requestsOverlap({ date: D, startTime: '20:00', hours: 4 }, { date: N, startTime: '00:00', hours: 2 }), false);
  assert.equal(requestsOverlap({ date: D, startTime: '21:00', hours: 3.5 }, { date: N, startTime: '00:00', hours: 2 }), true);
  // An ordinary evening and an ordinary morning: no clash.
  assert.equal(requestsOverlap({ date: D, startTime: '18:00', hours: 3 }, { date: N, startTime: '07:00', hours: 3 }), false);
  // Over the year's end, and a missing length counts as two hours.
  assert.equal(requestsOverlap({ date: '2026-12-31', startTime: '23:00' }, { date: '2027-01-01', startTime: '00:30', hours: 1 }), true);
  assert.equal(requestsOverlap({ date: '2026-12-31', startTime: '23:00', hours: 1 }, { date: '2027-01-01', startTime: '00:30', hours: 1 }), false);
  // One that cannot be read clashes with nothing on another day.
  assert.equal(requestsOverlap({ date: D, startTime: 'abc', hours: 30 }, { date: N, startTime: '01:00' }), false);
  assert.equal(requestsOverlap({ date: 'x', startTime: '22:00', hours: 6 }, { date: N, startTime: '01:00' }), false);
});

test('requestsOverlap on other days agrees with windowsOverlap(bookingBusyWindow)', () => {
  const days = ['2026-12-20', '2026-12-21', '2026-12-22'];
  const times = ['00:00', '01:00', '06:30', '07:00', '12:00', '20:00', '22:00', '23:30'];
  for (const da of days) for (const db of days) {
    if (da === db) continue;
    for (const ta of times) for (const tb of times) for (const ha of [1, 2, 6, 12]) for (const hb of [2, 10]) {
      const a = { bookingDate: da, startTime: ta, hours: ha }; const b = { bookingDate: db, startTime: tb, hours: hb };
      assert.equal(
        requestsOverlap({ date: da, startTime: ta, hours: ha }, { date: db, startTime: tb, hours: hb }),
        windowsOverlap(bookingBusyWindow(a), bookingBusyWindow(b)),
        `${da} ${ta}+${ha} vs ${db} ${tb}+${hb}`,
      );
    }
  }
});

// ── 3. more time: only the hours it adds ─────────────────────────────────────

const win = (date, startTime, hours) => ({ ...bookingBusyWindow({ bookingDate: date, startTime, hours }), at: startTime });

test('extensionRunsInto: a job from the evening before no longer blocks it (review 21.12.2026)', () => {
  // Y on D-1 20:00 for 12h ends D 08:00; X on D 07:00 for 2h asks one more hour, to 10:00.
  const X = win('2026-12-21', '07:00', 2);
  const Y = win('2026-12-20', '20:00', 12);
  assert.equal(extensionRunsInto(X, 1, [Y]), null);
  // The whole-window check it replaces named Y's 20:00 as "the next job".
  assert.equal(windowsOverlap(win('2026-12-21', '07:00', 3), Y), true);
  // An earlier job on the same day, still running at the start: not in the way either.
  assert.equal(extensionRunsInto(X, 1, [win('2026-12-21', '06:00', 2)]), null);
});

test('extensionRunsInto: the next job in the added hours', () => {
  const X = win('2026-12-21', '07:00', 2); // to 09:00
  const next = win('2026-12-21', '10:00', 2);
  assert.equal(extensionRunsInto(X, 1, [next]), null, 'to 10:00 exactly: touching');
  assert.equal(extensionRunsInto(X, 2, [next])?.at, '10:00');
  assert.equal(extensionRunsInto(X, 1.5, [next])?.at, '10:00');
  // One that starts with it is in the way too (a double booking made worse).
  assert.equal(extensionRunsInto(X, 1, [win('2026-12-21', '07:00', 3)])?.at, '07:00');
  // Its own window, as her published hours carry it, never.
  assert.equal(extensionRunsInto(X, 3, [win('2026-12-21', '07:00', 2)]), null);
  assert.equal(extensionRunsInto(X, 0, [next]), null);
  assert.equal(extensionRunsInto(null, 2, [next]), null);
});

test('extensionRunsInto: across midnight, and the first by when it starts', () => {
  // X on D 20:00 for 10h ends D+1 06:00; the next is D+1 07:00.
  const X = win('2026-12-21', '20:00', 10);
  const morning = win('2026-12-22', '07:00', 2);
  assert.equal(extensionRunsInto(X, 1, [morning]), null, 'to 07:00 exactly');
  assert.equal(extensionRunsInto(X, 2, [morning])?.at, '07:00');
  // Two in the way: the earlier on the line, not the earlier text ("23:00" > "01:00").
  const late = win('2026-12-21', '23:00', 1);
  const after = win('2026-12-22', '01:00', 1);
  const Y = win('2026-12-21', '20:00', 2); // to 22:00
  assert.equal(extensionRunsInto(Y, 4, [after, late])?.at, '23:00');
  // A date that cannot be read counts on the job's own date only.
  assert.equal(extensionRunsInto(win('2026-12-21', '07:00', 2), 2, [{ date: '2026-12-21x', s: 600, e: 700, at: 'bad' }]), null);
});

// ── 4. at the client's approval: her published hours ─────────────────────────

test('approvedWindows: her approved work, not her diary blocks', () => {
  const slots = [
    { date: '2026-12-21', s: 600, e: 720, from: 'x', until: 'y' },
    { date: '2026-12-21', s: 780, e: 840, from: 'x', until: 'y', p: 1 },
    null, 'junk', { date: '2026-12-21', s: 'a', e: 3 },
  ];
  assert.deepEqual(approvedWindows(slots), [{ date: '2026-12-21', s: 600, e: 720 }]);
  assert.deepEqual(approvedWindows(undefined), []);
  assert.deepEqual(approvedWindows({ a: 1 }), []);
  // A build that published instants only: read on Israel's clock, whatever
  // this device's is (review 21.12.2026). 10:00–12:30 in Israel's winter is
  // 08:00–10:30 UTC; in summer 07:00 UTC is 10:00; 22:30 UTC in December is
  // 00:30 the next day in Israel.
  assert.deepEqual(approvedWindows([{ from: '2026-12-21T08:00:00.000Z', until: '2026-12-21T10:30:00.000Z' }]), [{ date: '2026-12-21', s: 600, e: 750 }]);
  assert.deepEqual(approvedWindows([{ from: '2026-07-01T07:00:00.000Z', until: '2026-07-01T09:00:00.000Z' }]), [{ date: '2026-07-01', s: 600, e: 720 }]);
  assert.deepEqual(approvedWindows([{ from: '2026-12-21T22:30:00.000Z', until: '2026-12-22T00:30:00.000Z' }]), [{ date: '2026-12-22', s: 30, e: 150 }]);
});

test('extensionBlockedAt: a job she approved while the request waited is in the way', () => {
  const X = bookingBusyWindow({ bookingDate: '2026-12-21', startTime: '07:00', hours: 2 });
  const hers = [
    // X itself, as she publishes it.
    { date: '2026-12-21', s: 420, e: 540, from: 'a', until: 'b' },
    // Approved since she asked: 10:00–12:00.
    { date: '2026-12-21', s: 600, e: 720, from: 'c', until: 'd' },
    // Her own block at 09:00: hers to give up, as when she asks.
    { date: '2026-12-21', s: 540, e: 600, from: 'e', until: 'f', p: 1 },
  ];
  assert.equal(extensionBlockedAt(X, 1, hers), null);
  assert.equal(extensionBlockedAt(X, 2, hers), '10:00');
  // Past midnight: X on D 20:00 for 10h, her D+1 07:00 job.
  const night = bookingBusyWindow({ bookingDate: '2026-12-21', startTime: '20:00', hours: 10 });
  const morning = [{ date: '2026-12-22', s: 420, e: 540, from: 'g', until: 'h' }];
  assert.equal(extensionBlockedAt(night, 1, morning), null);
  assert.equal(extensionBlockedAt(night, 2, morning), '07:00');
  // Nothing published: nothing to refuse on (as before).
  assert.equal(extensionBlockedAt(X, 4, undefined), null);
  // The job itself, published as instants only by an old build: never in the
  // way, on a phone east of Israel too — it was refused as "a job at 12:00"
  // (review 21.12.2026). A job of hers at 12:30 Israel time still is.
  const own = bookingBusyWindow({ bookingDate: '2026-12-22', startTime: '10:00', hours: 2 });
  assert.equal(extensionBlockedAt(own, 1, [{ from: '2026-12-22T08:00:00.000Z', until: '2026-12-22T10:00:00.000Z' }]), null);
  assert.equal(extensionBlockedAt(own, 1, [{ from: '2026-12-22T10:30:00.000Z', until: '2026-12-22T11:30:00.000Z' }]), '12:30');
});

// ── 5. your own profile ──────────────────────────────────────────────────────

test('shapeOwnProfile: a map for the email or the phone is not shown (verify 21.12.2026)', () => {
  const pub = { name: 'דנה', role: 'client', phone: '0501111111', referralCode: 'AB12', pushOptOut: true, city: 'נתניה' };
  const priv = { email: { x: 1 }, phone: { y: 2 }, autoTranslate: true, junk: { z: 3 }, list: [1] };
  const d = shapeOwnProfile(pub, priv);
  assert.equal(d.email, undefined);
  assert.equal(d.phone, '0501111111', 'the public half\'s, when the private one is not text');
  assert.equal(d.autoTranslate, true);
  assert.equal(d.junk, undefined);
  assert.equal(d.list, undefined);
  assert.equal(d.referralCode, 'AB12');
  assert.equal(d.pushOptOut, true);
  assert.equal(d.name, 'דנה');
  // The public half's phone as a map (the rules still let its owner store one).
  assert.equal(shapeOwnProfile({ name: 'x', phone: { a: 1 } }, {}).phone, undefined);
  assert.equal(shapeOwnProfile({ name: { a: 1 } }, {}).name, undefined);
});

test('shapeOwnProfile: the kinds of the last order come through as a list of words, and no other list does (30.12.2026)', () => {
  const d = shapeOwnProfile({}, { orderServices: ['חלונות', 7, null, { a: 1 }], orderAddress: 'הרצל 5, חיפה', orderHouse: false, orderPrice: 90, anything: ['x'] });
  assert.deepEqual([d.orderServices, d.orderAddress, d.orderHouse, d.orderPrice, 'anything' in d], [['חלונות'], 'הרצל 5, חיפה', false, 90, false]);
  assert.equal('orderServices' in shapeOwnProfile({}, { orderServices: { 0: 'חלונות' } }), false);
});

test('shapeOwnProfile: the private half wins where both hold a key, as before', () => {
  const d = shapeOwnProfile(
    { email: 'old@x.com', phone: '050', city: 'תל אביב', lat: 32.1, addresses: ['a'] },
    { email: 'me@x.com', phone: 523334444, city: 'תל אביב, הרצל 5', lat: 32.0853, addresses: ['b', 'c'], street: 'הרצל' },
  );
  assert.equal(d.email, 'me@x.com');
  assert.equal(d.phone, '523334444', 'a number some older form stored, as text');
  assert.equal(d.city, 'תל אביב, הרצל 5');
  assert.equal(d.lat, 32.0853);
  assert.deepEqual(d.addresses, ['b', 'c']);
  assert.equal(d.street, 'הרצל');
  assert.deepEqual(shapeOwnProfile(null, null), {});
  assert.deepEqual(shapeOwnProfile('x', 3), {});
});

// ── 6. the addresses offered while one is typed ─────────────────────────────

/** Asks with these answers: null — down; 'never' — takes the connection and says nothing. */
async function offers(t, typed, { photon, nominatim }, during = () => {}) {
  t.mock.timers.reset(); t.mock.timers.enable({ apis: ['setTimeout'] });
  const real = globalThis.fetch; const asked = []; const stop = new AbortController();
  globalThis.fetch = (url, { signal }) => {
    const u = new URL(url); asked.push(u);
    const a = u.hostname === 'photon.komoot.io' ? photon : nominatim;
    if (signal.aborted) return Promise.reject(new Error('aborted'));
    if (a === 'never') return new Promise((_ok, bad) => signal.addEventListener('abort', () => bad(new Error('aborted'))));
    return a === null ? Promise.reject(new Error('down')) : Promise.resolve({ ok: true, json: async () => a });
  };
  try {
    let got; suggestAddresses(typed, stop.signal).then((x) => { got = x; });
    let waited = 0;
    for (; got === undefined && waited < 20000; waited += 100) {
      for (let i = 0; i < 20; i++) await null;
      during({ waited, asked, stop });
      if (got === undefined) t.mock.timers.tick(100);
    }
    return { got: got.map(offerText), hosts: asked.map((u) => u.hostname), asked, waited };
  } finally { globalThis.fetch = real; }
}
const street = (o) => ({ properties: { countrycode: 'IL', street: 'הרצל', city: 'חיפה', ...o }, geometry: { coordinates: [35, 32] } });

test('a street typed asks Photon; Nominatim only when it failed or found nothing, and the typing has rested', async (t) => {
  const both = { photon: { features: [street({ housenumber: '10' }), street({ housenumber: '10' }), street({ countrycode: 'FR', city: 'Paris' }), { properties: { countrycode: 'IL', name: 'חיפה', city: 'חיפה' } }] }, nominatim: [{ address: { road: 'לא נשאל', city: 'x' }, display_name: 'x' }] };
  const a = await offers(t, ' הרצל 10 ', both);
  assert.deepEqual([a.got, a.hosts, a.waited], [['הרצל 10, חיפה', 'חיפה'], ['photon.komoot.io'], 100], 'once each, nothing abroad, and at once');
  assert.equal(a.asked[0].searchParams.get('q'), 'הרצל 10');
  const nominatim = [
    { address: { road: 'רקפת', house_number: '27', town: 'חריש' }, display_name: 'x' }, { address: { road: 'רקפת', house_number: '27', town: 'חריש' }, display_name: 'y' },
    { address: {}, display_name: 'מצפה, הגליל, ישראל' },
  ];
  for (const photon of [{ features: [] }, null, {}, { features: [street({ countrycode: 'FR' })] }]) {
    const b = await offers(t, 'רקפת 27', { photon, nominatim }, ({ waited, asked }) => { if (waited < NOMINATIM_REST_MS) assert.equal(asked.length, 1, `not yet, after ${waited}`); });
    assert.deepEqual([b.got, b.hosts], [['רקפת 27, חריש', 'מצפה, הגליל'], ['photon.komoot.io', 'nominatim.openstreetmap.org']]);
    assert.equal(b.asked[1].searchParams.get('countrycodes'), 'il');
  }
  // The same town with a longer dash, or with none (31.12.2026: "דיזנגוף 50" stood in the list twice).
  const dash = await offers(t, 'דיזנגוף 50', { photon: { features: ['תל אביב-יפו', 'תל אביב–יפו', 'תל־אביב – יפו', 'רמת גן'].map((city) => street({ street: 'דיזנגוף', housenumber: '50', city })) } });
  assert.deepEqual(dash.got, ['דיזנגוף 50, תל אביב-יפו', 'דיזנגוף 50, רמת גן']);
  // A Photon that never answers is given up on, and the other is asked.
  const slow = await offers(t, 'רקפת 27', { photon: 'never', nominatim });
  assert.deepEqual([slow.got.length, slow.hosts.length], [2, 2]); assert.ok(slow.waited >= SUGGEST_LIMIT_MS + NOMINATIM_REST_MS);
  // Something else typed meanwhile: Nominatim is never asked about this one.
  const moved = await offers(t, 'רקפ', { photon: { features: [] }, nominatim }, ({ waited, stop }) => { if (waited === 500) stop.abort(); });
  assert.deepEqual([moved.got, moved.hosts], [[], ['photon.komoot.io']]);
  // Too short, junk, a pasted paragraph.
  assert.deepEqual((await offers(t, 'ר', both)).hosts, []);
  assert.equal((await offers(t, `${'א'.repeat(99)}😀 ועוד`, both)).asked[0].searchParams.get('q').length, 99);
  assert.deepEqual((await offers(t, 'הרצל', { photon: 'x', nominatim: { a: 1 } })).got, []);
});

test('both address boxes of the app ask through it, and let go of an answer nobody waits for', () => {
  const read = (p) => readFileSync(new URL(`../app/${p}`, import.meta.url), 'utf8');
  for (const [src, wait] of [[read('register.tsx'), 350], [read('home.tsx'), 500]]) {
    assert.doesNotMatch(src, /https:\/\/(nominatim|photon)/);
    assert.match(src, new RegExp(`Ref\\.current\\?\\.abort\\(\\);|addrAsk\\.current\\?\\.abort\\(\\);`));
    assert.match(src, new RegExp(`await suggestAddresses\\(text, ask\\.signal\\);[\\s\\S]{0,260}\\}, ${wait}\\);`));
  }
});

// ── 7. addresses an old build kept on the phone (24.12.2026) ─────────────────
const savedOn = (phone, docs = {}) => {
  const log = { gone: [], sent: [] };
  const lib = loadLib('lib/savedAddresses.ts', {
    'firebase/firestore': {
      doc: (_db, ...p) => p.join('/'), deleteField: () => 'gone',
      getDoc: async (p) => { if (docs === 'offline') throw new Error('unavailable'); return { exists: () => p in docs, data: () => docs[p], metadata: { fromCache: false } }; },
      writeBatch: () => ({ set: (p, d) => log.sent.push([p, d]), update: (p, d) => log.sent.push([p, d]), commit: async () => {} }),
    },
    'expo-secure-store': { getItemAsync: async (k) => phone[k] ?? null, deleteItemAsync: async (k) => { log.gone.push(k); delete phone[k]; } },
    './firebase': { auth: { currentUser: { uid: 'new1' } }, db: {} }, './logError': { logError() {} },
    './privateProfile': { privateProfileRef: (uid) => `users/${uid}/private/profile` }, './orderMemory': orderMemory,
    './addressLine': addressLine, './jobUtils': jobUtils, './rebookList': rebookList, './profileFields': { reconcile }, './within': { within: (_ms, p) => p }, './statusChange': { SAVE_WAIT_MS: 1 },
  });
  return { ...lib, log, phone };
};
const lines = (list) => list.map((a) => a.address);

test('addresses kept on a phone with no name of whose they are pass to nobody', async () => {
  const theirs = JSON.stringify([{ address: 'הרצל 5, חיפה, קומה 2, דירה 3' }]);
  const it = savedOn({ saved_addresses: theirs }, { 'users/new1': { role: 'client' } });
  assert.deepEqual(lines(await it.getSavedAddresses()), []);
  assert.deepEqual(it.log.sent, [], 'nothing is written onto the account');
  assert.deepEqual(it.log.gone, ['saved_addresses'], 'and they are taken off the phone');
  // With no connection the phone is all there is: not theirs either.
  assert.deepEqual(lines(await savedOn({ saved_addresses: theirs }, 'offline').getSavedAddresses()), []);
  // His own, under his own name, still move to the account and still show with no connection.
  const his = { saved_addresses_new1: JSON.stringify([{ address: 'ביאליק 1, חולון' }]), saved_addresses_other: theirs };
  const mine = savedOn({ ...his }, { 'users/new1': { role: 'client' } });
  assert.deepEqual(lines(await mine.getSavedAddresses()), ['ביאליק 1, חולון']);
  assert.deepEqual([mine.log.sent[0][0], mine.log.sent[0][1].addresses], ['users/new1/private/profile', ['ביאליק 1, חולון']]);
  assert.deepEqual(lines(await savedOn({ ...his }, 'offline').getSavedAddresses()), ['ביאליק 1, חולון']);
});
