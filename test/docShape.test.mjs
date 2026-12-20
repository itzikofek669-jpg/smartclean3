// What a screen reads of a document someone else wrote. In the security test of
// 20.12.2026 one provider account wrote a map where its name and its work areas
// belong, and the cleaner list threw on every client's home screen in both
// products; one client posted a board job with a map for `serviceTypes`, and
// every provider's home screen threw.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { shapeCleaner, shapeJob } from '../.tsbuild/docShape.mjs';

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
    recurring: true, addrFloor: 3, createdAt: ts, clientName: MAP, reschedule: 'x', extRequest: { hours: 1 }, seriesSkip: [1, 'x'], rooms: MAP,
  });
  for (const k of ['serviceTypes', 'hours', 'total', 'bookingDate', 'startTime', 'open', 'clientName', 'reschedule'])
    assert.equal(j[k], undefined, k);
  assert.deepEqual(j.photos, ['data:image/png;base64,AA']);
  assert.equal(j.recurring, true, 'older builds wrote recurring: true');
  assert.equal(j.addrFloor, 3);
  assert.equal(j.createdAt, ts, 'a Timestamp is kept');
  assert.deepEqual(j.extRequest, { hours: 1 });
  assert.deepEqual(j.seriesSkip, [1]);
  assert.deepEqual(j.rooms, MAP, 'a field this file does not know is left alone');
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
