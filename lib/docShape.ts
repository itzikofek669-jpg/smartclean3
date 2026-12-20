/**
 * Documents as the screens expect them, whatever is stored. Shared,
 * byte-identical, by the app (lib/docShape.ts) and the website
 * (src/lib/docShape.ts).
 *
 * A provider's profile is written by the provider, and a booking or an urgent
 * request by the client; every other screen only reads them. The rules type
 * only some of their fields (the bookings rule is near Firestore's per-request
 * expression limit, so it cannot type them all). In the security test of
 * 20.12.2026 one provider account wrote a map where its name belongs, and the
 * cleaner list threw on every client's home screen in both products; one client
 * account posted a board job with a map for `serviceTypes`, and every
 * provider's home screen threw. One account took a whole side of the market
 * down. Every field a screen reads is kept here only at the type it expects; a
 * field at the wrong type is dropped, which every screen already handles,
 * since all of them are optional. Fields not named are left alone: dropping
 * one a screen reads by a shape this file does not know would trade a crash on
 * bad data for a crash on good data.
 */

type Doc = Record<string, unknown>;

const isPlain = (v: unknown): v is Doc => !!v && typeof v === 'object' && !Array.isArray(v);
/** A Firestore Timestamp: some older documents store their times as one. */
const isTimestamp = (v: unknown): boolean => isPlain(v) && typeof (v as { toDate?: unknown }).toDate === 'function';

interface Shape {
  /** Text. A Timestamp passes too, for the older documents that hold times as one. */
  strings: readonly string[];
  /** Text where a number or a yes/no is printable as well; older builds wrote some that way. */
  loose: readonly string[];
  /** Numbers, or a short numeric string (older builds wrote prices as text). */
  numbers: readonly string[];
  booleans: readonly string[];
  /** Lists of text: anything else in them is taken out. */
  stringLists: readonly string[];
  /** Maps by design. */
  maps: readonly string[];
}

function apply(raw: unknown, s: Shape): Doc {
  const d: Doc = isPlain(raw) ? { ...raw } : {};
  const drop = (k: string) => { delete d[k]; };
  for (const k of s.strings) {
    const v = d[k];
    if (v != null && typeof v !== 'string' && !isTimestamp(v)) drop(k);
  }
  for (const k of s.loose) {
    const v = d[k];
    if (v != null && typeof v !== 'string' && typeof v !== 'number' && typeof v !== 'boolean') drop(k);
  }
  for (const k of s.numbers) {
    const v = d[k];
    if (v != null && !(typeof v === 'number' && Number.isFinite(v)) && !(typeof v === 'string' && v.length <= 20)) drop(k);
  }
  for (const k of s.booleans) {
    const v = d[k];
    if (v != null && typeof v !== 'boolean') drop(k);
  }
  for (const k of s.stringLists) {
    const v = d[k];
    if (v == null) continue;
    if (Array.isArray(v)) d[k] = v.filter((x) => typeof x === 'string');
    else drop(k);
  }
  for (const k of s.maps) {
    const v = d[k];
    if (v != null && !isPlain(v)) drop(k);
  }
  return d;
}

/** Busy and pending windows: maps with a `from` in text, and an `until` in text if any. */
function windows(v: unknown): Doc[] | undefined {
  if (!Array.isArray(v)) return undefined;
  return v.filter((w): w is Doc => isPlain(w)
    && typeof w.from === 'string'
    && (w.until == null || typeof w.until === 'string'));
}

const JOB: Shape = {
  strings: [
    'cleanerId', 'clientUid', 'serviceType', 'paymentStatus', 'address', 'addrCity', 'status',
    'bookingDate', 'startTime', 'seriesId', 'seriesCancel', 'createdAt', 'onwayAt', 'startedAt',
    'finishedAt', 'busyFrom', 'busyUntil', 'reviewDeadline', 'cancelledBy', 'cancelledAt',
    'repostedFrom', 'urgentRequestId', 'origin', 'cleanerReviewText',
    // urgent requests
    'date', 'dateStr', 'takenBy', 'takenByUid', 'takenAt', 'expiresAt',
  ],
  loose: [
    'cleanerName', 'clientName', 'notes', 'publicNotes', 'payment', 'addrStreet', 'addrFloor',
    'addrApt', 'phone', 'recurring', 'source', 'region', 'paymentMethod', 'takenByName',
  ],
  numbers: [
    'hours', 'pricePerHour', 'total', 'seriesIndex', 'actualHours', 'actualTotal', 'origHours',
    'origTotal', 'cleanerRating', 'clientRating', 'price', 'maxPrice',
  ],
  booleans: [
    'open', 'isPrivateHouse', 'addrPrivate', 'seriesEnded', 'seriesCancelAll', 'rescheduleOne',
    'reviewRequired', 'hiddenFromRebook', 'autoReposted', 'urgent',
  ],
  stringLists: ['serviceTypes', 'photos', 'recurringDates', 'releasedBy', 'beforePhotos', 'afterPhotos'],
  maps: ['reschedule', 'extRequest', 'extResult'],
};

/** A booking or an urgent request, as written by the other party. */
export function shapeJob<T extends object>(raw: T): T {
  const d = apply(raw, JOB);
  // seriesSkip: a list of numbers.
  if (d.seriesSkip != null) {
    if (Array.isArray(d.seriesSkip)) d.seriesSkip = d.seriesSkip.filter((x) => typeof x === 'number');
    else delete d.seriesSkip;
  }
  return d as T;
}

const CLEANER: Shape = {
  strings: ['name', 'city', 'cleanerAddress', 'region', 'bio', 'photoUrl', 'photo', 'photoB64', 'level', 'role'],
  loose: ['phone', 'gender', 'experience'],
  numbers: ['rating', 'reviewCount', 'reviewsCount', 'price', 'maxDistance', 'lat', 'lng'],
  booleans: [
    'available', 'isMobile', 'hasPhoto', 'bringSupplies', 'showPhone', 'identityVerified',
    'availabilitySet', 'emailVerified', 'blocked',
  ],
  stringLists: ['workAreas', 'types', 'services', 'languages', 'payment', 'portfolio'],
  maps: ['availability', 'servicePricing'],
};

/** A provider's profile, as written by the provider. */
export function shapeCleaner<T extends object>(raw: T): T {
  const d = apply(raw, CLEANER);
  // `reviews` is a count on most documents and a list on some old ones.
  if (d.reviews != null && typeof d.reviews !== 'number' && !Array.isArray(d.reviews)) delete d.reviews;
  // Prices per service: numbers, or the short numeric strings older builds wrote.
  if (isPlain(d.servicePricing)) {
    d.servicePricing = Object.fromEntries(Object.entries(d.servicePricing)
      .filter(([, x]) => (typeof x === 'number' && Number.isFinite(x)) || (typeof x === 'string' && x.length <= 20)));
  }
  for (const k of ['busySlots', 'pendingSlots']) {
    if (d[k] == null) continue;
    const w = windows(d[k]);
    if (w) d[k] = w; else delete d[k];
  }
  // Her free windows: a list; each entry is checked where it is read (isFreeSlot).
  if (d.freeSlots != null && !Array.isArray(d.freeSlots)) delete d.freeSlots;
  return d as T;
}
