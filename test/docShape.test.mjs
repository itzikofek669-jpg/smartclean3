// What a screen reads of a document someone else wrote. In the security test of
// 20.12.2026 one provider account wrote a map where its name and its work areas
// belong, and the cleaner list threw on every client's home screen in both
// products; one client posted a board job with a map for `serviceTypes`, and
// every provider's home screen threw.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  shapeCleaner, shapeJob, shapeChat, shapeReview, shapeDetails, shapePrivateProfile, shapeOwnProfile,
  shapeReport, shapeClaim, avatarUri, newestReviews, reviewDate, reporterOf,
} from '../.tsbuild/docShape.mjs';
import { resolveRole } from '../.tsbuild/resolveRole.mjs';
import { getCoordsForCleaner, hasKnownPlace } from '../.tsbuild/jobUtils.mjs';
import { activeFreeSlots } from '../.tsbuild/freeSlots.mjs';
import { levelProgress } from '../.tsbuild/retention.mjs';

const MAP = { x: { y: 1 } };

/** A Firestore Timestamp, as the database hands one over. */
const stamp = (iso) => ({ seconds: Date.parse(iso) / 1000, nanoseconds: 0, toDate: () => new Date(iso) });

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
  assert.equal(d.phone, '501234567', 'a number is printable: kept, as its text');
  assert.equal(d.role, 'cleaner');
  assert.deepEqual(d.someNewField, MAP, 'a field this file does not know is left alone');
});

test('docShape: a well-formed profile comes back unchanged', () => {
  const good = {
    name: 'דנה', city: 'תל אביב', workAreas: ['center'], types: ['ניקיון רגיל'], languages: ['he', 'en'], price: '95',
    rating: 4.5, reviewCount: 4, reviews: 4, available: true, availability: { sunday: { active: true, from: '08:00', to: '16:00' } },
    servicePricing: { 'ניקיון רגיל': 95 }, busySlots: [{ from: 'a', until: 'b', bookingId: 'x' }], freeSlots: [{ id: '1', date: '2026-12-21', s: 600, e: 720 }],
  };
  assert.deepEqual(shapeCleaner(good), good);
});

test('docShape: a board job keeps only the types the screens read', () => {
  const ts = stamp('2026-12-20T08:00:00.000Z');
  const j = shapeJob({
    serviceTypes: MAP, hours: MAP, total: [1], bookingDate: MAP, startTime: 1000, open: 'yes', photos: [MAP, 'data:image/png;base64,AA'],
    recurring: true, addrFloor: 3, createdAt: ts, clientName: MAP, reschedule: 'x', extRequest: { hours: 1 }, seriesSkip: [1, 'x'], rooms: MAP, laterField: MAP,
  });
  for (const k of ['serviceTypes', 'hours', 'total', 'bookingDate', 'startTime', 'open', 'clientName', 'reschedule', 'rooms'])
    assert.equal(j[k], undefined, k);
  assert.deepEqual(j.photos, ['data:image/png;base64,AA']);
  assert.equal(j.recurring, true, 'older builds wrote recurring: true');
  assert.equal(j.addrFloor, '3');
  assert.equal(j.createdAt, '2026-12-20T08:00:00.000Z', 'a Timestamp is kept, as the text every list sorts by');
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
const TS = stamp('2026-12-20T09:30:00.000Z');
const read = (f) => fs.readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');

test('docShape: a Timestamp passes only where a time belongs, never where a screen prints text', () => {
  const j = shapeJob({ address: TS, cleanerReviewText: TS, serviceType: TS, createdAt: TS, finishedAt: TS, expiresAt: TS });
  for (const k of ['address', 'cleanerReviewText', 'serviceType']) assert.equal(j[k], undefined, k);
  for (const k of ['createdAt', 'finishedAt', 'expiresAt']) assert.equal(j[k], '2026-12-20T09:30:00.000Z', k);
  const c = shapeCleaner({ name: TS, bio: TS, email: MAP, phone: 501234567 });
  for (const k of ['name', 'bio', 'email']) assert.equal(c[k], undefined, k);
  assert.equal(c.phone, '501234567');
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
  // What stood for a name that was not there: the lists look the real one up (24.12.2026).
  assert.deepEqual(shapeChat({ participantNames: { a: '...', b: '?', c: 'לקוח', d: 'נותן שירות', e: 'Avi' } }).participantNames, { e: 'Avi' });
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
  assert.deepEqual(shapeChat(good), { ...good, blockedBy: [] });
  assert.deepEqual(shapeChat({ ...good, blockedBy: ['a', 7, MAP] }).blockedBy, ['a']);
  assert.deepEqual(shapeChat({ participants: ['a', 'b'] }), { participants: ['a', 'b'], participantNames: {}, lastMessage: '', lastMessageAt: '', unreadBy: [], deletedFor: [], blockedBy: [] });
});

// Either side can write any text there: a date in 2099 held the top of the other's
// list for good, and so did a word (24.12.2026).
test('shapeChat: a time that is none, or days ahead, does not hold the top of the list', () => {
  const now = Date.parse('2026-12-24T10:00:00.000Z');
  const at = (v) => shapeChat({ participants: ['a', 'b'], lastMessageAt: v }, now).lastMessageAt;
  for (const v of ['2099-01-01T00:00:00.000Z', '2026-12-26T10:00:00.000Z', 'zzzz', 'Wed, 23 Dec 2026 10:00:00 GMT', '2026-99-99T10:00:00.000Z']) assert.equal(at(v), '', v);
  // A phone whose clock is some hours ahead is an honest one.
  for (const v of ['2026-12-24T09:59:00.000Z', '2026-12-24T22:00:00.000Z', '2026-05-01']) assert.equal(at(v), v, v);
});

test('shapeReview: text as text, and one score from 1 to 5', () => {
  const r = shapeReview({ authorId: 'c', authorName: { a: 1 }, name: MAP, clientName: ['x'], text: { a: 'x' }, createdAt: MAP, date: 5, stars: 5, rating: 1 });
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
  const good = { email: 'a@b.co', phone: '0501234567', cleanerAddress: 'הרצל 5', bankName: 'לאומי', bankNum: '10', payboxLink: 'https://payboxapp.page.link/x', bitLink: 'https://www.bitpay.co.il/app/me/ABCDE' };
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
  assert.equal((read('app/home.tsx').match(/snap\.docs\.map\(d => \(\{ \.\.\.\(shapeReview\(d\.data\(\)\) as any\), id: d\.id \}\)\)/g) ?? []).length, 2, 'both review lists');
  // Both halves of a closed one: what is left on the booking, and the client's own copy.
  assert.match(read('lib/bookingDetails.ts'), /const d: BookingDetails = shapeDetails\(\(await getDoc\(doc\(db, 'bookings', bookingId, 'private', 'details'\)\)\)\.data\(\)\);\n {2}if [^\n]+\n {2}return \{ \.\.\.d, \.\.\.shapeDetails\(/);
  assert.match(read('lib/bookingDetails.ts'), /const d: BookingDetails = shapeDetails\(snap\.data\(\)\);\n    urgentCache\.set/);
  assert.match(read('app/admin.tsx'), /shapeAdminUser\(u, privateByUid\.get\(u\.uid\)\)/);
  assert.match(read('lib/photos.ts'), /return avatarUri\(d\?\.photoUrl\) \|\| avatarUri\(d\?\.photo\) \|\| avatarUri\(d\?\.photoB64\);/);
  // No list reads a chat thread raw any more.
  for (const f of ['app/messages.tsx', 'app/home.tsx', 'app/_layout.tsx']) {
    assert.doesNotMatch(read(f), /\(x\.unreadBy \|\| \[\]\)\.includes|d\.data\(\)\?\.deletedFor/, f);
  }
});

// Reports and insurance claims (23.12.2026): any account writes them, and only
// the admin screens print them. The same cases as the website's
// test/docShape.test.mjs, over the same shared file.
const BAD = [MAP, ['x'], true, () => 1];

test('a report prints as text: every printed field is text or gone', () => {
  for (const bad of BAD) {
    const r = shapeReport({ type: bad, target: bad, description: bad, reportedBy: bad, createdAt: bad, resolved: bad === true ? MAP : bad });
    for (const k of ['type', 'target', 'description', 'reportedBy', 'createdAt']) assert.equal(r[k], undefined, `${k} <- ${String(bad)}`);
    // A map for `resolved` does not pass a new report off as handled.
    assert.equal(r.resolved, undefined);
  }
  // A number is text once it is its text.
  const n = shapeReport({ description: 12345, target: 7, createdAt: 1766500000000 });
  assert.deepEqual([n.description, n.target, n.createdAt], ['12345', '7', '2025-12-23T14:26:40.000Z']);
  assert.equal(shapeReport({ description: NaN }).description, undefined);
});

test('a well-formed report comes back as it is, and nothing is changed in place', () => {
  // As the app's two forms (app/profile.tsx, app/home.tsx) and the website's ReportModal write it.
  const good = { type: 'cleaner', target: 'דנה כהן', description: 'לא הגיעה', reportedBy: 'uid1', createdAt: '2026-12-23T09:00:00.000Z', resolved: false };
  assert.deepEqual(shapeReport(good), good);
  assert.deepEqual(shapeReport({ type: 'bug', target: '', description: 'x', reportedBy: '', createdAt: 'x' }),
    { type: 'bug', target: '', description: 'x', reportedBy: '', createdAt: 'x' });
  const poisoned = { description: MAP, somethingElse: MAP, target: null };
  const out = shapeReport(poisoned);
  assert.deepEqual(poisoned.description, MAP, 'the stored object is not edited');
  assert.deepEqual(out, { somethingElse: MAP, target: null }, 'a field this file does not know is left alone');
  for (const junk of [null, undefined, 'text', 5, ['x']]) assert.deepEqual(shapeReport(junk), {});
});

test('an insurance claim prints as text, the phone a number included', () => {
  for (const bad of BAD) {
    const c = shapeClaim({
      clientUid: bad, clientName: bad, clientPhone: bad, message: bad, bookingId: bad, bookingDate: bad,
      cleanerName: bad, status: bad, createdAt: bad, handledAt: bad,
    });
    assert.deepEqual(c, {}, String(bad));
  }
  // As the app's profile screen writes it.
  const good = {
    clientUid: 'uid1', clientName: 'דנה', clientPhone: '0501234567', message: 'נשבר אגרטל', bookingId: 'b1',
    bookingDate: '2026-12-20', cleanerName: 'קרן', createdAt: '2026-12-23T09:00:00.000Z', status: 'pending',
  };
  assert.deepEqual(shapeClaim(good), good);
  // An older profile's phone, a number: the admin dials it from a `tel:` link.
  assert.equal(shapeClaim({ ...good, clientPhone: 501234567 }).clientPhone, '501234567');
  // A status that is not text reads as still waiting, never as handled.
  assert.notEqual(shapeClaim({ ...good, status: { handled: true } }).status, 'handled');
  for (const junk of [null, undefined, 'text', 5, ['x']]) assert.deepEqual(shapeClaim(junk), {});
});

test('the admin screen\'s own code runs over a poisoned report, wherever it sorts', () => {
  const report = { type: 'bug', description: 'המסך נתקע', reportedBy: 'u', createdAt: '2026-12-23T09:00:00.000Z' };
  const bombs = [{ description: MAP }, { description: 12345 }, { target: MAP }, { type: MAP }, { type: '__proto__' }, { createdAt: MAP }, { reportedBy: ['x'] }, { resolved: MAP }, { id: 'someone-else' }, { id: MAP }];
  // What a React Native text node takes: text, a number, or nothing.
  const printable = (v) => v == null || typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean';
  // The screen's own list of kinds, as app/admin.tsx builds it.
  const decl = read('lib/reportKinds.ts').match(/const REPORT_LABEL: Record<string, string> = (Object\.assign\(Object\.create\(null\), \{[^}]*\}\));/);
  assert.ok(decl, 'REPORT_LABEL is built on Object.create(null)');
  const LABEL = new Function(`return ${decl[1]};`)();
  for (const order of [[report, ...bombs.map((b) => ({ ...report, ...b }))], [...bombs.map((b) => ({ ...report, ...b })), report]]) {
    // As app/admin.tsx reads them.
    const rows = order.map((d, i) => ({ ...shapeReport(d), id: `r${i}` }));
    assert.deepEqual(rows.map((r) => r.id), order.map((_, i) => `r${i}`), 'the document\'s own id, never a stored one');
    assert.equal(rows.filter((r) => !r.resolved).length, rows.length, 'none of them reads as handled');
    for (const r of rows) {
      // The card, line by line (app/admin.tsx, the "דיווחים" tab).
      assert.equal(typeof (LABEL[r.type || ''] || r.type || 'דיווח'), 'string');
      assert.equal(typeof (r.createdAt ? new Date(r.createdAt).toLocaleDateString('he-IL', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : ''), 'string');
      assert.ok(printable(r.target) && printable(r.description) && printable(r.reportedBy));
    }
  }
});

test('a report\'s kind is looked up in a list with no prototype', () => {
  // The kind is whatever the reporter wrote. On a plain object "__proto__"
  // finds Object.prototype: an object where a label is printed, which throws.
  const src = read('app/admin.tsx');
  const decl = read('lib/reportKinds.ts').match(/const REPORT_LABEL: Record<string, string> = (Object\.assign\(Object\.create\(null\), \{[^}]*\}\));/);
  assert.ok(decl, 'REPORT_LABEL is built on Object.create(null)');
  const labels = new Function(`return ${decl[1]};`)();
  assert.equal(labels.bug, 'באג');
  assert.equal(labels.cleaner, 'דיווח על נותן שירות');
  assert.equal(labels.client, 'דיווח על לקוח');
  for (const kind of ['__proto__', 'constructor', 'toString', 'hasOwnProperty', 'valueOf']) {
    assert.equal(labels[kind], undefined, kind);
    // As the card prints it: the label, else the kind itself — text either way.
    assert.equal(typeof (labels[kind] || kind || 'דיווח'), 'string');
  }
  // On a plain object the same lookup hands back an object: what the screen printed.
  assert.equal(typeof ({ bug: 'באג' })['__proto__'], 'object');
  assert.match(src, /\{REPORT_LABEL\[r\.type \|\| ''\] \|\| r\.type \|\| 'דיווח'\}/);
});

test('the admin screen reads reports through the shape, and the app has no insurance form', () => {
  const adm = read('app/admin.tsx');
  // Shaped, and under the document's own id.
  assert.match(adm, /snap => setReports\(snap\.docs\.map\(d => \(\{ \.\.\.shapeReport\(d\.data\(\)\), id: d\.id \}\)\)\)/);
  assert.doesNotMatch(adm, /setReports\(snap\.docs\.map\(d => \(\{ id: d\.id, \.\.\.d\.data\(\) \}\)\)\)/);
  // The insurance form that no button opened is gone (24.12.2026). What was sent
  // through it before is read on the website (its admin's insurance tab).
  for (const f of ['app/admin.tsx', 'app/home.tsx', 'app/profile.tsx', 'app/messages.tsx']) {
    assert.doesNotMatch(read(f), /insurance/i, f);
  }
  // Both report forms: text the user typed, and an ISO time.
  for (const f of ['app/profile.tsx', 'app/home.tsx']) {
    const src = read(f);
    const at = src.indexOf("await sendOrSay(addDoc(collection(db, 'reports'), {");
    assert.ok(at > 0, f);
    const report = src.slice(at, src.indexOf('});', at));
    assert.match(report, /type: reportType,\s*target: reportTarget\.trim\(\),\s*description: reportDesc\.trim\(\),/, f);
    assert.match(report, /createdAt: new Date\(\)\.toISOString\(\),/, f);
  }
});

test('the rules take a report or a claim only with text where the admin screens print text', () => {
  const rules = read('firestore.rules');
  const block = (name) => {
    const from = rules.indexOf(`match /${name}/{`);
    assert.ok(from > 0, name);
    return rules.slice(from, rules.indexOf('allow update, delete: if isAdmin();', from));
  };
  const reports = block('reports');
  for (const k of ['type', 'target', 'description', 'createdAt']) {
    assert.ok(reports.includes(`request.resource.data.get('${k}', '') is string`), `reports.${k}`);
  }
  // What was there before stays: the reporter is the caller, and the two lengths.
  assert.ok(reports.includes("request.resource.data.get('reportedBy', '') == uid()"));
  assert.ok(reports.includes("request.resource.data.get('description', '').size() <= 4000"));
  assert.ok(reports.includes("request.resource.data.get('target', '').size() <= 200"));
  const claims = block('insuranceRequests');
  for (const k of ['clientName', 'message', 'cleanerName', 'bookingDate', 'createdAt']) {
    assert.ok(claims.includes(`request.resource.data.get('${k}', '') is string`), `insuranceRequests.${k}`);
  }
  assert.ok(claims.includes("request.resource.data.get('clientUid', '') == uid()"));
  // The phone as text or as a number: builds already on phones copy an older
  // profile's number as it is.
  assert.match(claims, /\(request\.resource\.data\.get\('clientPhone', ''\) is string\s*\|\| request\.resource\.data\.get\('clientPhone', ''\) is number\)/);
});

// The home screen's listener on your own profile (23.12.2026): it read the
// stored document as it was — the one place left that did. Everything it keeps
// goes through shapeOwnProfile now, as your own profile is read everywhere else.
test('the home screen reads your own profile through the shape; only the move to the private half sees it raw', () => {
  const home = read('app/home.tsx');
  const from = home.indexOf("const unsubUserDoc = onSnapshot(doc(db, 'users', uid), snap => {");
  assert.ok(from > 0);
  const listener = home.slice(from, home.indexOf("}, err => logError('home:userDoc', err));", from));
  assert.match(listener, /const raw = snap\.data\(\);/);
  assert.match(listener, /void migrateProfile\(uid, raw\);/);
  assert.match(listener, /const data = shapeOwnProfile\(raw, \{\}\) as Record<string, any>;/);
  // The stored document is named three times in all — read, handed to the
  // move, shaped — up to where the role's own listeners are set up (which
  // read other documents).
  const reads = listener.slice(0, listener.indexOf('if (roleSetupRef.current === role) return;'));
  assert.ok(reads.length > 1000 && reads.length < listener.length);
  assert.equal((reads.match(/\braw\b/g) ?? []).length, 3, 'raw: declared, moved, shaped — and read nowhere else');
  assert.equal((reads.match(/snap\.data\(\)/g) ?? []).length, 1);
  // Everything the screen keeps is read off the shaped copy.
  for (const k of ['name', 'maxDistance', 'availability', 'availabilitySet', 'busySlots', 'pendingSlots', 'freeSlots', 'blocked', 'pushOptOut', 'hasBooked']) {
    assert.match(reads, new RegExp(`\\bdata\\.${k}\\b`), k);
  }
  // Her price as clients see it, off the same copy (lib/providerPrice).
  assert.match(reads, /const myPrice = shownPrice\(data\);/);
  // The shape comes before anything is read off it.
  assert.ok(listener.indexOf('const data = shapeOwnProfile(raw, {})') < listener.indexOf('data?.emailVerified'));
  assert.ok(listener.indexOf('const data = shapeOwnProfile(raw, {})') < listener.indexOf('resolveRole({ exists: snap.exists(), data })'));
});

test('what the home screen keeps of a poisoned own profile is of the type its readers expect', () => {
  // Her own document, with a map or a word wherever the listener reads.
  const raw = {
    role: 'cleaner', name: MAP, maxDistance: MAP, price: MAP, city: MAP, cleanerAddress: ['x'], region: MAP, workAreas: MAP,
    lat: MAP, lng: 'x'.repeat(50), busySlots: 'busy', pendingSlots: MAP, freeSlots: MAP,
    availability: 'sunday', availabilitySet: 'yes', emailVerified: 'no', blocked: 'yes',
    hasBooked: true, pushOptOut: true, pushOffHours: true, pushToken: 'ExponentPushToken[x]', blockedUntilReview: true,
  };
  const data = shapeOwnProfile(raw, {});
  // As app/home.tsx reads it, line by line.
  assert.equal(resolveRole({ exists: true, data }), 'cleaner');
  assert.notEqual(data.emailVerified, false, 'a word is not "unverified": no reload and no write is started for it');
  assert.equal(data.name || '', '', 'her name, as written on the jobs she takes: text or nothing');
  assert.equal(Number(data.maxDistance) > 0 ? Number(data.maxDistance) : 30, 30);
  assert.equal(Number(data.price || 0), 0);
  for (const k of ['busySlots', 'pendingSlots', 'freeSlots', 'availability', 'availabilitySet']) assert.equal(data[k], undefined, k);
  assert.equal(data.blocked === true, false);
  // Placed by nothing: the middle of the country, which counts as no place.
  assert.doesNotThrow(() => getCoordsForCleaner(data));
  assert.equal(hasKnownPlace(data), false);
  // What the shape does not know is the owner's own switch, read only as a yes/no.
  assert.equal(data.hasBooked === true, true);
  assert.equal(data.pushOptOut === true, true);
  assert.equal(data.pushOffHours === true, true);
  assert.equal(!!data.pushToken, true);
  assert.equal(!!data.blockedUntilReview, true);
  // The stored document is not edited: the move to the private half sees it as it is.
  assert.deepEqual(raw.name, MAP);
  assert.equal(raw.busySlots, 'busy');
});

test('a well-formed own profile reads on the home screen exactly as before', () => {
  const slot = { date: '2026-12-23', s: 600, e: 780, from: '2026-12-23T08:00:00.000Z', until: '2026-12-23T11:00:00.000Z' };
  const raw = {
    role: 'cleaner', name: 'קרן', city: 'חריש', region: 'north', workAreas: ['חריש', 'חדרה'], maxDistance: 25, price: 80,
    lat: 32.46, lng: 35.04, busySlots: [slot, { ...slot, p: 1 }], pendingSlots: [slot], freeSlots: [{ date: '2026-12-24', s: 600, e: 720 }],
    availability: { sun: { active: true, start: 8, end: 16 } }, availabilitySet: true, emailVerified: true, blocked: false,
    hasBooked: false, pushOptOut: false, pushOffHours: true, identityVerified: true, rating: 4.8, reviewCount: 12,
  };
  const data = shapeOwnProfile(raw, {});
  assert.deepEqual(data, raw);
  assert.deepEqual(getCoordsForCleaner(data), { lat: 32.46, lng: 35.04 });
  assert.equal(hasKnownPlace(data), true);
  // A client's, with the older fields still on the public half: read as they are.
  const client = { role: 'client', name: 'דנה', phone: 501234567, hasBooked: true, emailVerified: false };
  assert.deepEqual(shapeOwnProfile(client, {}), { ...client, phone: '501234567' });
  assert.equal(resolveRole({ exists: true, data: shapeOwnProfile(client, {}) }), 'client');
  // A document that is there but empty is still an answer, and still a client.
  assert.equal(resolveRole({ exists: true, data: shapeOwnProfile({}, {}) }), 'client');
});

test('reviews: newest first, and one with no readable date, or a date ahead, goes last', () => {
  const list = [
    { id: 'odd', createdAt: 'zzz' }, { id: 'old', createdAt: '2026-01-05T10:00:00.000Z' }, { id: 'ahead', createdAt: '9999-01-01' },
    { id: 'older-field', date: '2026-03-01T10:00:00.000Z' }, { id: 'new', createdAt: '2026-06-01T10:00:00.000Z' }, { id: 'none' }, { id: 'map', createdAt: { x: 1 } },
  ];
  assert.deepEqual(newestReviews(list).map((r) => r.id), ['new', 'older-field', 'old', 'odd', 'ahead', 'none', 'map']);
  assert.equal(list[0].id, 'odd');   // the list it was given is left as it was
  for (const r of [{ createdAt: 'zzz' }, { createdAt: '9999-01-01' }, { createdAt: 5 }, {}, null, undefined]) assert.equal(reviewDate(r), null);
  assert.equal(reviewDate({ createdAt: '2026-06-01T10:00:00.000Z' }).toISOString(), '2026-06-01T10:00:00.000Z');
});

// The work diary listens to her own document too (app/diary.tsx), and was the
// last listener on it that kept the stored document as it was (23.12.2026).
// It reads it through the same shape as the home screen now.
test('the work diary reads her own profile through the shape, as the home screen does', () => {
  const diary = read('app/diary.tsx');
  assert.match(diary, /import \{ shapeJob, shapeOwnProfile \} from '\.\.\/lib\/docShape';/);
  const from = diary.indexOf("onSnapshot(doc(db, 'users', uid), snap => {");
  assert.ok(from > 0);
  const end = diary.indexOf("}, err => { logError('diary:me', err); setMeIn(true); }),", from);
  assert.ok(end > from);
  const listener = diary.slice(from, end);
  // The public half, as any other profile; nothing of the private half is needed here.
  assert.match(listener, /^onSnapshot\(doc\(db, 'users', uid\), snap => \{\s*setMe\(snap\.exists\(\) \? shapeOwnProfile\(snap\.data\(\), \{\}\) as Record<string, any> : null\);\s*setMeIn\(true\);\s*$/);
  // The stored document is named once, inside the shape, and kept nowhere as it was.
  assert.equal((listener.match(/snap\.data\(\)/g) ?? []).length, 1);
  assert.equal(diary.split("doc(db, 'users', uid)").length - 1, 1, 'one listener on her document');
  assert.equal(diary.split('setMe(').length - 1, 1, 'and one place that keeps it');
  assert.doesNotMatch(diary, /setMe\(snap\.data\(\)/);
  // What the screen reads off it: her free windows against her held hours, and her level.
  assert.match(diary, /activeFreeSlots\(me\?\.freeSlots, me\?\.busySlots, me\?\.pendingSlots, israelNow\(new Date\(nowMs\)\)\)/);
  assert.match(diary, /const progress = levelProgress\(me\);/);
  const fields = [...diary.matchAll(/\bme\?\.(\w+)/g)].map((m) => m[1]);
  assert.deepEqual([...new Set(fields)].sort(), ['availability', 'busySlots', 'freeSlots', 'pendingSlots'], 'no other field is read off it directly');
  // Her hours, for how long the day is drawn (31.12.2026): whatever is stored, through the one reader of them.
  assert.equal(diary.split('me?.availability').length, diary.split('normalizeAvailability(me?.availability)').length);
  assert.doesNotMatch(diary, /\bme\.\w/);
});

test('what the diary keeps of a poisoned own profile is of the type its readers expect', () => {
  const now = new Date(2026, 11, 23, 9, 0);
  // A word where a list belongs, a map for the level and the counts.
  const raw = {
    role: 'cleaner', freeSlots: 'free', busySlots: 'busy', pendingSlots: MAP,
    level: MAP, rating: MAP, reviewCount: 'x'.repeat(50), reviewsCount: MAP, reviews: MAP,
  };
  const data = shapeOwnProfile(raw, {});
  for (const k of ['freeSlots', 'busySlots', 'pendingSlots', 'level', 'rating', 'reviewCount', 'reviewsCount', 'reviews']) assert.equal(data[k], undefined, k);
  // As app/diary.tsx reads it.
  assert.deepEqual(activeFreeSlots(data.freeSlots, data.busySlots, data.pendingSlots, now), []);
  const progress = levelProgress(data);
  assert.equal(progress.level, null);
  assert.equal(progress.counted, false);
  assert.deepEqual(progress.stats, { good: 0, reviews: 0, rating: 0, reviews90: 0, rating90: null, jobs: 0, cancels: 0, months: null });
  // Lists with entries that are not hours: only the readable ones are kept.
  const held = { date: '2026-12-24', s: 600, e: 720, from: '2026-12-24T08:00:00.000Z', until: '2026-12-24T10:00:00.000Z' };
  const mixed = shapeOwnProfile({ busySlots: [null, 'x', 7, MAP, { from: MAP }, held], pendingSlots: [MAP, { ...held, until: 5 }], freeSlots: [MAP, 'x'] }, {});
  assert.deepEqual(mixed.busySlots, [held]);
  assert.deepEqual(mixed.pendingSlots, []);
  assert.deepEqual(activeFreeSlots(mixed.freeSlots, mixed.busySlots, mixed.pendingSlots, now), []);
  // No document at all (deleted while the screen is open) is still "nothing", not an empty profile.
  assert.equal(levelProgress(null).level, null);
  // The stored document is not edited.
  assert.equal(raw.busySlots, 'busy');
  assert.deepEqual(raw.level, MAP);
});

test('a well-formed own profile reads in the diary exactly as before', () => {
  const now = new Date(2026, 11, 23, 9, 0);
  // Her hours as the app publishes them (home.tsx PubSlot): a booking, a
  // private visit from her diary (p: 1), and a booking still waiting for her.
  const slot = (date, s, e, more = {}) => ({ date, s, e, from: `${date}T00:00:00.000Z`, until: `${date}T01:00:00.000Z`, ...more });
  const raw = {
    role: 'cleaner', name: 'קרן', level: 'silver', rating: 4.8, reviewCount: 80,
    levelStats: { good: 74, reviews: 80, rating: 4.8, reviews90: 9, rating90: 4.9, jobs: 90, cancels: 1, months: 5 },
    busySlots: [slot('2026-12-24', 600, 720), slot('2026-12-25', 480, 600, { p: 1 })],
    pendingSlots: [slot('2026-12-26', 900, 1020)],
    freeSlots: [
      { id: 'a', date: '2026-12-24', s: 780, e: 900 },   // on offer
      { id: 'b', date: '2026-12-24', s: 660, e: 780 },   // into a booking
      { id: 'c', date: '2026-12-25', s: 540, e: 660 },   // into a private visit
      { id: 'd', date: '2026-12-26', s: 840, e: 960 },   // into a booking that waits for her
      { id: 'e', date: '2026-12-22', s: 600, e: 720 },   // over
    ],
  };
  const data = shapeOwnProfile(raw, {});
  assert.deepEqual(data, raw);
  const free = activeFreeSlots(data.freeSlots, data.busySlots, data.pendingSlots, now);
  assert.deepEqual(free, activeFreeSlots(raw.freeSlots, raw.busySlots, raw.pendingSlots, now));
  assert.deepEqual(free.map((f) => f.id), ['a']);
  assert.deepEqual(levelProgress(data), levelProgress(raw));
  assert.equal(levelProgress(data).level, 'silver');
  assert.equal(levelProgress(data).counted, true);
});

// ── 24.12.2026: a date saved another way, and a value of the wrong type ──
test('every list sorts rows whose date was saved another way, newest first', () => {
  const rows = [
    { id: 'text', createdAt: '2026-12-20T10:00:00.000Z' },
    { id: 'stamp', createdAt: stamp('2026-12-20T12:00:00.000Z') },
    { id: 'ms', createdAt: Date.parse('2026-12-20T11:00:00.000Z') },
    { id: 'none' }, { id: 'map', createdAt: { x: 1 } }, { id: 'five', createdAt: 5 }, { id: 'huge', createdAt: 1e308 }, { id: 'yes', createdAt: true },
    { id: 'broken', createdAt: { toDate: () => { throw new Error('x'); } } }, { id: 'fake', createdAt: { toDate: () => new Date(NaN) } },
  ];
  // The very sort that stood unwrapped in the bookings lists of both products.
  const sort = (list) => list.map((r) => shapeJob(r)).sort((a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? '')).map((r) => r.id);
  assert.deepEqual(sort(rows).slice(0, 3), ['stamp', 'ms', 'text']);
  assert.deepEqual(sort([...rows].reverse()).slice(0, 3), ['stamp', 'ms', 'text']);
  assert.equal(sort(rows).length, rows.length, 'no booking is dropped with its date');
  for (const k of ['takenAt', 'expiresAt', 'cancelledAt', 'finishedAt', 'clientPaidAt'])
    assert.equal(shapeJob({ [k]: stamp('2026-12-20T12:00:00.000Z') })[k], '2026-12-20T12:00:00.000Z', k);
  // A chat, a review and a report too.
  assert.equal(shapeChat({ participants: ['a', 'b'], lastMessageAt: TS }).lastMessageAt, '2026-12-20T09:30:00.000Z');
  assert.equal(reviewDate(shapeReview({ stars: 5, createdAt: TS }))?.toISOString(), '2026-12-20T09:30:00.000Z');
  assert.equal(shapeReport({ createdAt: TS }).createdAt, '2026-12-20T09:30:00.000Z');
  assert.equal(shapeClaim({ handledAt: TS }).handledAt, '2026-12-20T09:30:00.000Z');
});

test('a name saved as a number is read as text, and a length no day holds is no length', () => {
  const j = shapeJob({ clientName: 5, cleanerName: 7.5, notes: 12, recurring: true, phone: 501234567 });
  assert.deepEqual(j, { clientName: '5', cleanerName: '7.5', notes: '12', recurring: true, phone: '501234567' });
  assert.equal(j.clientName.charAt(0), '5');
  assert.deepEqual(shapeJob({ clientName: true, cleanerName: false, total: 200 }), { total: 200 }, 'a yes/no is no name; the rest of the booking stays');
  for (const bad of [1e308, -5, 25, '1e308', MAP]) for (const k of ['hours', 'actualHours', 'origHours'])
    assert.equal(shapeJob({ [k]: bad })[k], undefined, `${k} ${bad}`);
  for (const ok of [0, 0.5, 3, '3', 24]) assert.equal(shapeJob({ hours: ok }).hours, ok);
});

test('a town saved in any language comes back by its one name; the address itself is not touched', () => {
  assert.equal(shapeJob({ addrCity: 'Haifa' }).addrCity, 'חיפה');
  assert.equal(shapeJob({ addrCity: 'Хайфа', address: 'Герцля 5, Хайфа' }).addrCity, 'חיפה');
  assert.equal(shapeJob({ addrCity: 'Хайфа', address: 'Герцля 5, Хайфа' }).address, 'Герцля 5, Хайфа');
  assert.equal(shapeCleaner({ city: 'تل أبيب' }).city, 'תל אביב');
  assert.equal(shapeCleaner({ city: 'מקום שאיננו ברשימה' }).city, 'מקום שאיננו ברשימה');
  assert.equal(shapeCleaner({ city: '' }).city, '');
});

test('her age and citizenship come from the private half, whichever half holds them', () => {
  const own = shapeOwnProfile({ role: 'cleaner', name: 'קרן' }, { age: 34, citizenship: 'ישראלית' });
  assert.equal(own.age, 34); assert.equal(own.citizenship, 'ישראלית');
  // Not moved yet: still on the public half, and still hers to read.
  const before = shapeOwnProfile({ role: 'cleaner', age: '34', citizenship: 'ישראלית' }, {});
  assert.equal(before.age, '34'); assert.equal(before.citizenship, 'ישראלית');
  assert.deepEqual(shapePrivateProfile({ age: MAP, citizenship: MAP }), {});
});

test('a report shows who filed it, and "deleted" is never a guess', () => {
  const users = [{ uid: 'u1', name: 'דנה כהן', phone: 501234567, email: 'd@x.co' }, { id: 'u2', name: MAP }];
  assert.deepEqual(reporterOf({ reportedBy: 'u1' }, users), { name: 'דנה כהן', phone: '501234567', email: 'd@x.co', gone: false, code: 'u1' });
  assert.deepEqual(reporterOf({ reportedBy: 'u2' }, users), { name: '', phone: '', email: '', gone: false, code: 'u2' });
  assert.deepEqual(reporterOf({ reportedBy: 'u9' }, users), { name: '', phone: '', email: '', gone: true, code: 'u9' });
  for (const none of [undefined, null, []]) assert.equal(reporterOf({ reportedBy: 'u1' }, none), null, 'the users are not here yet');
  assert.equal(reporterOf({}, users), null); assert.equal(reporterOf({ reportedBy: MAP }, users), null);
});

test('a service saved under an old name is read under today\'s, once, with its price', () => {
  // The first builds stored the ordinary cleaning under two other names, and she was in no search for it (24.12.2026).
  const d = shapeCleaner({ types: ['ניקוי כללי', 'חלונות', 'ניקיון רגיל', 'ניקוי רגיל'], services: ['ניקוי רגיל'], servicePricing: { 'ניקוי כללי': 70, 'חלונות': '80' } });
  assert.deepEqual(d.types, ['ניקיון רגיל', 'חלונות']);
  assert.deepEqual(d.services, ['ניקיון רגיל']);
  assert.deepEqual(d.servicePricing, { 'ניקיון רגיל': 70, 'חלונות': '80' });
  // A price already under today's name is the newer one, whichever is written first.
  assert.deepEqual(shapeCleaner({ servicePricing: { 'ניקוי רגיל': 70, 'ניקיון רגיל': 90 } }).servicePricing, { 'ניקיון רגיל': 90 });
  assert.deepEqual(shapeCleaner({ servicePricing: { 'ניקיון רגיל': 90, 'ניקוי רגיל': 70 } }).servicePricing, { 'ניקיון רגיל': 90 });
  // Words that are no service of ours stay as they are, those of an object's own among them.
  assert.deepEqual(shapeCleaner({ types: ['constructor', 'פוליש'] }).types, ['constructor', 'פוליש']);
  // Her own form reads her profile the same way.
  assert.deepEqual(shapeOwnProfile({ types: ['ניקוי רגיל'], servicePricing: { 'ניקוי רגיל': 60 } }, {}).types, ['ניקיון רגיל']);
});

test('her stars and their count kept as text are numbers, and what is no number is none', () => {
  // Written by hand in the console: `.toFixed` of a text threw the admin's screen, and her page.
  const c = shapeCleaner({ rating: '4.8', reviewCount: '12', reviewsCount: ' 3 ', price: '120' });
  assert.deepEqual(c, { rating: 4.8, reviewCount: 12, reviewsCount: 3, price: '120' }, 'a price kept as text stays as it is');
  for (const bad of ['abc', '', '  ', 'Infinity', MAP]) assert.deepEqual(shapeCleaner({ rating: bad, reviewCount: bad, reviewsCount: bad }), {}, JSON.stringify(bad));
  assert.deepEqual(shapeCleaner({ rating: 5, reviewCount: 0 }), { rating: 5, reviewCount: 0 });
});

test('an old profile\'s list of reviews is how many are in it: she is not "new" with a rating (30.12.2026)', () => {
  assert.deepEqual(shapeCleaner({ rating: 4.5, reviews: [{ stars: 5 }, { stars: 4 }] }), { rating: 4.5, reviews: 2 });
  assert.deepEqual([shapeCleaner({ reviews: [] }).reviews, shapeCleaner({ reviews: 7 }).reviews, shapeCleaner({ reviews: '7' }).reviews], [0, 7, undefined]);
});
