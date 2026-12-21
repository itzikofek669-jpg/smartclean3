// What a screen reads of a document someone else wrote. In the security test of
// 20.12.2026 one provider account wrote a map where its name and its work areas
// belong, and the cleaner list threw on every client's home screen in both
// products; one client posted a board job with a map for `serviceTypes`, and
// every provider's home screen threw.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  shapeCleaner, shapeJob, shapeChat, shapeReview, shapeDetails, shapePrivateProfile, avatarUri,
} from '../.tsbuild/docShape.mjs';

const MAP = { x: { y: 1 } };

test('docShape: a provider profile keeps only the types the screens read', () => {
  const d = shapeCleaner({
    name: MAP, city: MAP, bio: ['x'], workAreas: MAP, types: [MAP, 'ניקיון רגיל'], languages: 'he',
    price: MAP, rating: 'x'.repeat(50), available: MAP, availability: 'sunday', servicePricing: { 'ניקיון רגיל': MAP, 'ניקיון משרדים': 90 },
    busySlots: [MAP, { from: '2026-12-21T10:00', until: '2026-12-21T12:00' }, { from: MAP }], pendingSlots: MAP, freeSlots: MAP,
    reviews: MAP, portfolio: [1, 'https://x/y.jpg'], phone: 501234567, role: 'cleaner', someNewField: MAP,
  });
  for (const k of ['name', 'city', 'bio', 'workAreas', 'languages', 'price', 'rating', 'available', 'availability', 'pendingSlots', 'freeSlots', 'reviews'])
    assert.equal(d[k], undefined, k);
  assert.deepEqual(d.types, ['ניקיון רגיל']);
  assert.deepEqual(d.servicePricing, { 'ניקיון משרדים': 90 });
  assert.deepEqual(d.busySlots, [{ from: '2026-12-21T10:00', until: '2026-12-21T12:00' }]);
  assert.deepEqual(d.portfolio, ['https://x/y.jpg']);
  assert.equal(d.phone, 501234567, 'a number is printable: kept');
  assert.equal(d.role, 'cleaner');
  assert.deepEqual(d.someNewField, MAP, 'a field this file does not know is left alone');
});

test('docShape: a well-formed profile comes back unchanged', () => {
  const good = {
    name: 'דנה', city: 'תל אביב', workAreas: ['center'], types: ['ניקיון רגיל'], languages: ['he', 'en'], price: '95',
    rating: 4.5, reviewCount: 4, reviews: [], available: true, availability: { sunday: { active: true, from: '08:00', to: '16:00' } },
    servicePricing: { 'ניקיון רגיל': 95 }, busySlots: [{ from: 'a', until: 'b', bookingId: 'x' }], freeSlots: [{ id: '1', date: '2026-12-21', s: 600, e: 720 }],
  };
  assert.deepEqual(shapeCleaner(good), good);
});

test('docShape: a board job keeps only the types the screens read', () => {
  const ts = { seconds: 1, nanoseconds: 0, toDate: () => new Date(1000) };
  const j = shapeJob({
    serviceTypes: MAP, hours: MAP, total: [1], bookingDate: MAP, startTime: 1000, open: 'yes', photos: [MAP, 'data:image/png;base64,AA'],
    recurring: true, addrFloor: 3, createdAt: ts, clientName: MAP, reschedule: 'x', extRequest: { hours: 1 }, seriesSkip: [1, 'x'], rooms: MAP, laterField: MAP,
  });
  for (const k of ['serviceTypes', 'hours', 'total', 'bookingDate', 'startTime', 'open', 'clientName', 'reschedule', 'rooms'])
    assert.equal(j[k], undefined, k);
  assert.deepEqual(j.photos, ['data:image/png;base64,AA']);
  assert.equal(j.recurring, true, 'older builds wrote recurring: true');
  assert.equal(j.addrFloor, 3);
  assert.equal(j.createdAt, ts, 'a Timestamp is kept');
  assert.deepEqual(j.extRequest, { hours: 1 });
  assert.deepEqual(j.seriesSkip, [1]);
  assert.deepEqual(j.laterField, MAP, 'a field this file does not know is left alone');
});

test('docShape: a well-formed booking comes back unchanged, and nothing is changed in place', () => {
  const good = {
    clientUid: 'a', cleanerId: 'c', status: 'confirmed', open: false, origin: 'direct', total: 300, hours: 2, pricePerHour: 150,
    bookingDate: '2027-01-10', startTime: '10:00', serviceType: 'ניקיון רגיל', serviceTypes: ['ניקיון רגיל'], payment: 'cash',
    reschedule: { by: 'client', date: '2027-01-11' }, recurringDates: ['2027-01-17'], seriesSkip: [2], extRequest: null,
  };
  const copy = structuredClone(good);
  assert.deepEqual(shapeJob(good), good);
  const bad = { serviceTypes: MAP };
  shapeJob(bad);
  assert.deepEqual(bad, { serviceTypes: MAP }, 'the stored object is not touched');
  assert.deepEqual(good, copy);
});

// ── 21.12.2026: every other document one person writes and another reads ──
const TS = { seconds: 1, nanoseconds: 0, toDate: () => new Date(1000) };
const read = (f) => fs.readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');

test('docShape: a Timestamp passes only where a time belongs, never where a screen prints text', () => {
  const j = shapeJob({ address: TS, cleanerReviewText: TS, serviceType: TS, createdAt: TS, finishedAt: TS, expiresAt: TS });
  for (const k of ['address', 'cleanerReviewText', 'serviceType']) assert.equal(j[k], undefined, k);
  for (const k of ['createdAt', 'finishedAt', 'expiresAt']) assert.equal(j[k], TS, k);
  const c = shapeCleaner({ name: TS, bio: TS, email: MAP, phone: 501234567 });
  for (const k of ['name', 'bio', 'email']) assert.equal(c[k], undefined, k);
  assert.equal(c.phone, 501234567);
});

test('shapeChat: a planted thread comes back with every field the lists read, at its type', () => {
  for (const bad of [
    { participants: ['v', 'b'], lastMessage: 'hi', lastMessageAt: { x: 1 } },
    { participants: ['v', 'b'], lastMessageAt: 12345 },
    { participants: ['v', 'b'], unreadBy: { x: 1 }, deletedFor: { a: 1 } },
    { participants: { v: true }, participantNames: ['x'], lastMessage: MAP, lastMessageAt: TS },
    null, undefined, 'x',
  ]) {
    const c = shapeChat(bad);
    assert.equal(typeof c.lastMessageAt, 'string');
    assert.equal(typeof c.lastMessage, 'string');
    for (const k of ['participants', 'unreadBy', 'deletedFor']) assert.ok(Array.isArray(c[k]) && c[k].every((x) => typeof x === 'string'), k);
    assert.ok(c.participantNames && typeof c.participantNames === 'object' && !Array.isArray(c.participantNames));
  }
  const c = shapeChat({ participants: ['v', 7, 'b'], unreadBy: ['v', MAP], deletedFor: [null, 'b'], participantNames: { v: 'Dana', b: MAP } });
  assert.deepEqual(c.participants, ['v', 'b']);
  assert.deepEqual(c.unreadBy, ['v']);
  assert.deepEqual(c.deletedFor, ['b']);
  assert.deepEqual(c.participantNames, { v: 'Dana' });
});

test('shapeChat: the lists\' own code runs over a poisoned thread, in any position', () => {
  const good = { participants: ['v', 'a'], participantNames: { a: 'Avi' }, lastMessage: 'שלום', lastMessageAt: '2026-12-21T10:00:00.000Z', unreadBy: ['v'] };
  const bombs = [{ lastMessageAt: { x: 1 } }, { lastMessageAt: 12345 }, { unreadBy: { x: 1 } }, { deletedFor: { x: 1 } }]
    .map((b) => ({ participants: ['b', 'v'], lastMessage: 'x', ...b }));
  for (const order of [[good, ...bombs], [...bombs, good], [bombs[0], good, bombs[1], bombs[2], bombs[3]]]) {
    // site src/hooks/useConversations.ts and app/messages.tsx
    const rows = order.map((d) => shapeChat(d)).filter((d) => !d.deletedFor.includes('v'))
      .map((d) => ({ otherUid: d.participants.find((p) => p !== 'v') || '', lastMessageAt: d.lastMessageAt, unread: d.unreadBy.includes('v') }))
      .sort((a, b) => b.lastMessageAt.localeCompare(a.lastMessageAt));
    assert.equal(rows.length, 5);
    assert.deepEqual(rows[0], { otherUid: 'a', lastMessageAt: good.lastMessageAt, unread: true }, 'the real thread is first');
    // app/home.tsx unread badge
    assert.equal(order.map((d) => shapeChat(d)).filter((x) => x.unreadBy.includes('v') && !x.deletedFor.includes('v')).length, 1);
  }
});

test('shapeChat: a well-formed thread keeps all it had', () => {
  const good = { participants: ['a', 'b'], participantNames: { a: 'A', b: 'B' }, lastMessage: 'hi', lastMessageAt: '2026-12-21T10:00:00.000Z', lastSenderUid: 'a', unreadBy: ['b'], deletedFor: [], lastMessageAuto: '2026-12-21T10:00:00.000Z' };
  assert.deepEqual(shapeChat(good), good);
  assert.deepEqual(shapeChat({ participants: ['a', 'b'] }), { participants: ['a', 'b'], participantNames: {}, lastMessage: '', lastMessageAt: '', unreadBy: [], deletedFor: [] });
});

test('shapeReview: text as text, and one score from 1 to 5', () => {
  const r = shapeReview({ authorId: 'c', authorName: { a: 1 }, name: MAP, clientName: ['x'], text: { a: 'x' }, createdAt: TS, date: 5, stars: 5, rating: 1 });
  for (const k of ['authorName', 'name', 'clientName', 'text', 'createdAt', 'date']) assert.equal(r[k], undefined, k);
  assert.equal(r.stars, 5, 'stars is what the rules require and the server counts');
  assert.equal(r.rating, 5, 'rating no longer disagrees with stars');
  assert.deepEqual([shapeReview({ rating: 4 }).stars, shapeReview({ rating: 4 }).rating], [4, 4], 'an old review with only rating');
  assert.equal(shapeReview({ stars: '3' }).stars, 3, 'a numeric string');
  for (const bad of [1e308, 0, 6, -1, NaN, MAP, 'x', null]) {
    const s = shapeReview({ stars: bad, rating: bad });
    assert.equal(s.stars, undefined, String(bad)); assert.equal(s.rating, undefined, String(bad));
  }
  assert.equal(shapeReview({ stars: MAP, rating: 2 }).stars, 2, 'a broken stars falls back to rating');
  const good = { authorId: 'u', authorName: 'דנה', clientName: 'דנה', stars: 4, rating: 4, text: 'מצוין', createdAt: '2026-12-01T10:00:00.000Z' };
  assert.deepEqual(shapeReview(good), good);
});

test('shapeDetails: the six fields as text, nothing else', () => {
  const d = shapeDetails({ notes: { a: 'x' }, phone: { a: 'x' }, address: ['x', 'y'], addrStreet: TS, addrFloor: 3, addrApt: '4', status: 'done', total: MAP, cleanerId: 'x' });
  assert.deepEqual(d, { addrFloor: '3', addrApt: '4' });
  const good = { address: 'הרצל 5, חריש', addrStreet: 'הרצל 5', addrFloor: '2', addrApt: '3', notes: 'קוד 1234', phone: '0501234567' };
  assert.deepEqual(shapeDetails(good), good);
  assert.deepEqual(shapeDetails(undefined), {});
  assert.deepEqual(shapeDetails({ phone: '' }), { phone: '' }, 'an empty phone stays empty, as written');
});

test('shapePrivateProfile: its own keys only, text as text', () => {
  const p = shapePrivateProfile({
    phone: { a: 1 }, email: { a: 1 }, city: 'חריש, הרצל 5', address: 'x'.repeat(10), bitPhone: 501234567, floor: 2,
    lat: 32.1, lng: MAP, savedAddresses: [{ label: 'בית' }], addresses: 'x',
    idPhotoB64: 'https://attacker.invalid/x.png', name: MAP, role: 'admin', blocked: false, autoTranslate: true,
  });
  assert.deepEqual(p, { city: 'חריש, הרצל 5', address: 'xxxxxxxxxx', bitPhone: '501234567', floor: '2', lat: 32.1, savedAddresses: [{ label: 'בית' }] });
  assert.equal(shapePrivateProfile({ idPhotoB64: 'data:image/jpeg;base64,AA' }).idPhotoB64, 'data:image/jpeg;base64,AA');
  assert.deepEqual(shapePrivateProfile(undefined), {});
  const good = { email: 'a@b.co', phone: '0501234567', cleanerAddress: 'הרצל 5', bankName: 'לאומי', bankNum: '10', payboxLink: 'https://payboxapp.page.link/x' };
  assert.deepEqual(shapePrivateProfile(good), good);
});

test('avatarUri: an inline image, the project\'s own bucket or a Google picture; nothing else', () => {
  for (const ok of [
    'data:image/jpeg;base64,/9j/4AAQ',
    'https://firebasestorage.googleapis.com/v0/b/smartclean1-db1fb.appspot.com/o/avatars%2Fu.jpg?alt=media&token=t',
    'https://firebasestorage.googleapis.com/v0/b/smartclean1-db1fb.firebasestorage.app/o/avatars%2Fu.jpg?alt=media',
    'https://lh3.googleusercontent.com/a/ACg8ocK=s96-c',
  ]) assert.equal(avatarUri(ok), ok, ok);
  for (const bad of [
    'https://attacker.invalid/track.png?who=cleaner-list',
    'http://firebasestorage.googleapis.com/v0/b/smartclean1-db1fb.appspot.com/o/x',
    'https://firebasestorage.googleapis.com/v0/b/attacker-bucket.appspot.com/o/x',
    'https://firebasestorage.googleapis.com/v0/b/smartclean1-db1fb.attacker.com/o/x',
    'https://lh3.googleusercontent.com.attacker.invalid/x',
    'data:text/html,<script>1</script>', 'javascript:alert(1)', '//attacker.invalid/x', '',
    MAP, ['data:image/png;base64,AA'], 7, null, undefined,
  ]) assert.equal(avatarUri(bad), '', String(bad));
});

test('the readers go through the shapes, in both products where this repo can see them', () => {
  assert.match(read('app/messages.tsx'), /snap\.docs\.map\(d => \(\{ id: d\.id, data: shapeChat\(d\.data\(\)\) \}\)\)/);
  assert.match(read('app/home.tsx'), /const x = shapeChat\(d\.data\(\)\);/);
  assert.match(read('app/_layout.tsx'), /\.\.\.shapeChat\(d\.data\(\)\), id: d\.id/);
  assert.equal((read('app/home.tsx').match(/snap\.docs\.map\(d => shapeReview\(d\.data\(\)\) as any\)/g) ?? []).length, 2, 'both review lists');
  assert.match(read('lib/bookingDetails.ts'), /const d: BookingDetails = shapeDetails\(snap\.data\(\)\);\n    cache\.set/);
  assert.match(read('lib/bookingDetails.ts'), /const d: BookingDetails = shapeDetails\(snap\.data\(\)\);\n    urgentCache\.set/);
  assert.match(read('app/admin.tsx'), /\.\.\.shapePrivateProfile\(privateByUid\.get\(u\.uid\)\)/);
  assert.match(read('lib/photos.ts'), /return avatarUri\(d\?\.photoUrl\) \|\| avatarUri\(d\?\.photo\) \|\| avatarUri\(d\?\.photoB64\);/);
  // No list reads a chat thread raw any more.
  for (const f of ['app/messages.tsx', 'app/home.tsx', 'app/_layout.tsx']) {
    assert.doesNotMatch(read(f), /\(x\.unreadBy \|\| \[\]\)\.includes|d\.data\(\)\?\.deletedFor/, f);
  }
});
