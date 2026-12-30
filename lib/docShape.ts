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
 *
 * The same goes for every other document one person writes and another reads:
 * a chat thread (either participant), a review (the client), a booking's
 * private half (the client), and the private half of a profile, which the
 * admin console folds over the public one. In the security review of
 * 21.12.2026 each of them, with a map where text belongs, took a screen down
 * for good: a thread a stranger planted emptied its victim's conversation list,
 * one review broke a provider's profile for every client, one client's notes
 * her whole bookings screen, and one account's phone the admin's user list.
 * Stored data is not cleaned by a rule written later, so the readers must cope.
 *
 * And the two documents any account writes for the admin alone (23.12.2026): a
 * report and an insurance claim, which the admin screens printed as stored.
 */

import { townNamed } from './cityNames';
import { pricesNow, serviceNow } from './cleanerTraits';
import { wholeName } from './firstName';

type Doc = Record<string, unknown>;

const isPlain = (v: unknown): v is Doc => !!v && typeof v === 'object' && !Array.isArray(v);
/** A moment stored as a Firestore Timestamp, or as milliseconds since 1970, as ISO text; '' when it is no real one. */
function isoOf(v: unknown): string {
  let at = NaN;
  if (typeof v === 'number') at = v;
  else if (isPlain(v) && typeof (v as { toDate?: unknown }).toDate === 'function') {
    try { at = Number((v as { toDate: () => unknown }).toDate()); } catch { /* a map with a field of that name */ }
  }
  // From 2015, before anything was stored here (a 5 is no moment), and up to a
  // year of four digits, as text sorts them.
  return at >= 1420070400000 && at < 253402300800000 ? new Date(at).toISOString() : '';
}

interface Shape {
  /**
   * Text, and only text. A Timestamp is an object too: printed, it throws as a
   * map does, and any account can store one where a name belongs.
   */
  strings?: readonly string[];
  /**
   * Times, always as ISO text. Some older documents hold one as a Timestamp or
   * as milliseconds, and every list sorts them as text: one booking stored so
   * left the other side's whole list loading for good (24.12.2026). One that
   * is no real moment is dropped.
   */
  times?: readonly string[];
  /** Names and free text, always as text: a number as its text, a yes/no is none. */
  texts?: readonly string[];
  /** Text where a number or a yes/no is printable as well; older builds wrote some that way. */
  loose?: readonly string[];
  /** The town, by its one Hebrew name when it is one of ours (lib/cityNames): saved as "Haifa", no dictionary named it. */
  towns?: readonly string[];
  /** Numbers, or a short numeric string (older builds wrote prices as text). */
  numbers?: readonly string[];
  booleans?: readonly string[];
  /** Lists of text: anything else in them is taken out. */
  stringLists?: readonly string[];
  /** Maps by design. */
  maps?: readonly string[];
}

function apply(raw: unknown, s: Shape): Doc {
  const d: Doc = isPlain(raw) ? { ...raw } : {};
  const drop = (k: string) => { delete d[k]; };
  for (const k of s.strings ?? []) {
    const v = d[k];
    if (v != null && typeof v !== 'string') drop(k);
  }
  for (const k of s.times ?? []) {
    const v = d[k];
    if (v == null || typeof v === 'string') continue;
    const at = isoOf(v);
    if (at) d[k] = at; else drop(k);
  }
  for (const k of s.texts ?? []) {
    const v = d[k];
    if (v == null || typeof v === 'string') continue;
    const text = asText(v);
    if (text === undefined) drop(k); else d[k] = text;
  }
  for (const k of s.towns ?? []) {
    const v = d[k];
    if (typeof v === 'string' && v) d[k] = townNamed(v) || v;
  }
  for (const k of s.loose ?? []) {
    const v = d[k];
    if (v != null && typeof v !== 'string' && typeof v !== 'number' && typeof v !== 'boolean') drop(k);
  }
  for (const k of s.numbers ?? []) {
    const v = d[k];
    if (v != null && !(typeof v === 'number' && Number.isFinite(v)) && !(typeof v === 'string' && v.length <= 20)) drop(k);
  }
  for (const k of s.booleans ?? []) {
    const v = d[k];
    if (v != null && typeof v !== 'boolean') drop(k);
  }
  for (const k of s.stringLists ?? []) {
    const v = d[k];
    if (v == null) continue;
    if (Array.isArray(v)) d[k] = v.filter((x) => typeof x === 'string');
    else drop(k);
  }
  for (const k of s.maps ?? []) {
    const v = d[k];
    if (v != null && !isPlain(v)) drop(k);
  }
  return d;
}

/** Text as text, and a number as its text (a floor or a phone some older form stored as one); else nothing. */
function asText(v: unknown): string | undefined {
  if (typeof v === 'string') return v;
  if (typeof v === 'number' && Number.isFinite(v)) return String(v);
  return undefined;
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
    'bookingDate', 'startTime', 'seriesId', 'seriesCancel', 'cancelledBy',
    'repostedFrom', 'againOf', 'urgentRequestId', 'origin', 'cleanerReviewText',
    // How many rooms (lib/rooms.ts); shown only through roomsOf().
    'rooms',
    // How the client says they paid (lib/payWays).
    'clientPaidWith',
    // How the provider asked for the payment, and who she is (lib/payWays askedNow).
    'payAskedWith', 'payAskedBy',
    // urgent requests
    'date', 'dateStr', 'takenBy', 'takenByUid',
  ],
  times: [
    'createdAt', 'onwayAt', 'startedAt', 'finishedAt', 'busyFrom', 'busyUntil', 'reviewDeadline',
    'cancelledAt', 'takenAt', 'expiresAt', 'clientPaidAt', 'clientNoShowAt',
    'payAskedAt',
    // An admin took the review off (worker/notify.js admin_review_delete).
    'reviewRemovedAt',
  ],
  texts: [
    'cleanerName', 'clientName', 'notes', 'publicNotes', 'payment', 'addrStreet', 'addrFloor',
    'addrApt', 'phone', 'source', 'region', 'paymentMethod', 'takenByName',
  ],
  loose: ['recurring'],
  towns: ['addrCity'],
  numbers: [
    'hours', 'pricePerHour', 'total', 'seriesIndex', 'actualHours', 'actualTotal', 'origHours',
    'origTotal', 'cleanerRating', 'clientRating', 'price', 'maxPrice', 'clientPaidAmount',
    'payAskedAmount',
  ],
  booleans: [
    'open', 'isPrivateHouse', 'addrPrivate', 'seriesEnded', 'seriesCancelAll', 'rescheduleOne',
    'reviewRequired', 'hiddenFromRebook', 'autoReposted', 'urgent',
  ],
  stringLists: ['serviceTypes', 'photos', 'recurringDates', 'releasedBy', 'beforePhotos', 'afterPhotos'],
  maps: ['reschedule', 'extRequest', 'extResult'],
};

/**
 * What both products store in Hebrew where a name was missing or could not be
 * read. Read as no name, and each screen says its own word for one: a Russian
 * card said "לקוח" (24.12.2026). It is still stored so — installed builds print
 * the field as it is. '' and not a dropped field: some of these are written back.
 * '...' and '?' are what chat threads got for the same until 24.12.2026, and get
 * from installed builds still: the thread's name stayed "..." in the lists.
 */
const NO_NAME: readonly unknown[] = ['לקוח', 'נותן שירות', '...', '?'];
function unnamed(d: Doc, ...keys: string[]) {
  for (const k of keys) if (NO_NAME.includes(d[k])) d[k] = '';
}

/** A booking or an urgent request, as written by the other party. */
export function shapeJob<T extends object>(raw: T): T {
  const d = apply(raw, JOB);
  unnamed(d, 'clientName', 'cleanerName', 'takenByName');
  // seriesSkip: a list of numbers.
  if (d.seriesSkip != null) {
    if (Array.isArray(d.seriesSkip)) d.seriesSkip = d.seriesSkip.filter((x) => typeof x === 'number');
    else delete d.seriesSkip;
  }
  // A length no day holds: without it the booking runs the default hours
  // (lib/bookingSlot). 1e308 of them made its end no date at all, and whoever
  // opened the booking's screen lost it (24.12.2026).
  for (const k of ['hours', 'actualHours', 'origHours']) {
    if (d[k] != null && !(Number(d[k]) >= 0 && Number(d[k]) <= 24)) delete d[k];
  }
  return d as T;
}

const CLEANER: Shape = {
  strings: [
    'name', 'city', 'cleanerAddress', 'region', 'bio', 'photoUrl', 'photo', 'photoB64', 'level', 'role',
    // Still on the public half of older profiles; the admin console prints it and searches it.
    'email',
  ],
  texts: ['phone', 'gender'],
  loose: ['experience'],
  towns: ['city'],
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
  // Her stars and their count, which every screen prints as numbers: kept as text
  // ("4.8", written by hand in the console), `.toFixed` threw the whole screen
  // (24.12.2026). Only these: a price kept as text is read as it is.
  for (const k of ['rating', 'reviewCount', 'reviewsCount']) {
    if (typeof d[k] !== 'string') continue;
    const n = d[k].trim() ? Number(d[k]) : NaN;
    if (Number.isFinite(n)) d[k] = n; else delete d[k];
  }
  // `reviews` is a count on most documents and a list on some old ones: how many are in
  // it, as the visitors' list counts it (worker/notify.js publicProvider). Read as a
  // number it was none, and she had "new" for her stars once signed in (30.12.2026).
  if (Array.isArray(d.reviews)) d.reviews = d.reviews.length;
  else if (d.reviews != null && typeof d.reviews !== 'number') delete d.reviews;
  // Prices per service: numbers, or the short numeric strings older builds wrote.
  if (isPlain(d.servicePricing)) {
    d.servicePricing = pricesNow(Object.fromEntries(Object.entries(d.servicePricing)
      .filter(([, x]) => (typeof x === 'number' && Number.isFinite(x)) || (typeof x === 'string' && x.length <= 20))));
  }
  // Each service once, by today's name for it.
  for (const k of ['types', 'services']) if (Array.isArray(d[k])) d[k] = [...new Set((d[k] as string[]).map(serviceNow))];
  for (const k of ['busySlots', 'pendingSlots']) {
    if (d[k] == null) continue;
    const w = windows(d[k]);
    if (w) d[k] = w; else delete d[k];
  }
  // Her free windows: a list; each entry is checked where it is read (isFreeSlot).
  if (d.freeSlots != null && !Array.isArray(d.freeSlots)) delete d.freeSlots;
  return d as T;
}

/** A chat thread as the conversation lists read it: always these, at these types. */
export interface ChatThread {
  participants: string[];
  participantNames: Record<string, string>;
  lastMessage: string;
  /** The last message's ISO time, which the lists sort by; '' when it is no such time (chatTimeOf). */
  lastMessageAt: string;
  unreadBy: string[];
  deletedFor: string[];
  /** Who of the two has blocked the other (lib/chatBlock). */
  blockedBy: string[];
}

const CHAT: Shape = {
  strings: ['lastMessage', 'lastSenderUid'],
  times: ['lastMessageAt'],
  stringLists: ['participants', 'unreadBy', 'deletedFor', 'blockedBy'],
  maps: ['participantNames'],
};

/**
 * The time a thread is sorted by. Either side can write any text there: a date
 * in 2099, or a word, held the top of the other's list for good (24.12.2026).
 * A day ahead is let through: a phone's clock may be wrong.
 */
function chatTimeOf(v: unknown, nowMs: number): string {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}/.test(v)) return '';
  return Date.parse(v) <= nowMs + 86400000 ? v : '';
}

/**
 * A chat thread, as either participant wrote it.
 *
 * Any account may open a thread with any other (that is how a conversation
 * starts), so this is the one document a stranger can put in someone's list,
 * and only an admin can delete one. In the security review of 21.12.2026 a
 * thread with a number for `lastMessageAt`, or a map for `unreadBy` or
 * `deletedFor`, left its victim's conversation list loading forever on the
 * website, and threw in the app's lists and in the unread badge on its home
 * screen. The fields the lists read always come back, at their types.
 */
export function shapeChat(raw: unknown, nowMs: number = Date.now()): Doc & ChatThread {
  const d = apply(raw, CHAT);
  const list = (v: unknown): string[] => (Array.isArray(v) ? v : []);
  const names = isPlain(d.participantNames) ? d.participantNames : {};
  return {
    ...d,
    participants: list(d.participants),
    participantNames: Object.fromEntries(Object.entries(names).filter(([, v]) => typeof v === 'string' && !NO_NAME.includes(v))) as Record<string, string>,
    lastMessage: typeof d.lastMessage === 'string' ? d.lastMessage : '',
    lastMessageAt: chatTimeOf(d.lastMessageAt, nowMs),
    unreadBy: list(d.unreadBy),
    deletedFor: list(d.deletedFor),
    blockedBy: list(d.blockedBy),
  };
}

const REVIEW: Shape = {
  // `name` and `clientName` are the app's older spellings of `authorName`;
  // `date` is an older `createdAt`.
  strings: ['authorId', 'authorName', 'name', 'clientName', 'text'],
  times: ['createdAt', 'date'],
};

/** A score of one to five stars, or undefined. */
function starsOf(v: unknown): number | undefined {
  const n = typeof v === 'number' ? v : (typeof v === 'string' && v.trim() !== '' && v.length <= 20 ? Number(v) : NaN);
  return Number.isFinite(n) && n >= 1 && n <= 5 ? n : undefined;
}

/**
 * A review, as the client who wrote it left it. Reviews cannot be changed or
 * deleted except by an admin, and every client who opens the provider's profile
 * reads them.
 *
 * `stars` and `rating` come back as one score: `stars`, which the rules require
 * and the notification server counts, else `rating`, from reviews written
 * before the two were kept together. A review with 5 in one and 1 in the
 * other showed one score on the website while the average counted the other.
 */
export function shapeReview<T extends object>(raw: T): T {
  const d = apply(raw, REVIEW);
  unnamed(d, 'authorName', 'name', 'clientName');
  const score = starsOf(d.stars) ?? starsOf(d.rating);
  if (score === undefined) {
    delete d.stars;
    delete d.rating;
  } else {
    d.stars = score;
    d.rating = score;
  }
  return d as T;
}

/**
 * When a review was written, or null. The rules take any text of up to 40
 * characters as its date: one that cannot be read, or that lies ahead, is no
 * date. It is not shown, and its review goes last — sorted as text it stood
 * first for good, whatever was written after it (review 23.12.2026).
 */
export function reviewDate(r: { createdAt?: unknown; date?: unknown } | null | undefined, now: number = Date.now()): Date | null {
  const v = r?.createdAt || r?.date;
  const at = typeof v === 'string' ? Date.parse(v) : NaN;
  return Number.isFinite(at) && at > 0 && at <= now + 86400000 ? new Date(at) : null;
}

/** Reviews, newest first — the same order on every screen of both products. */
export function newestReviews<T extends object>(list: T[]): T[] {
  const now = Date.now();
  return list.map((r) => ({ r, at: reviewDate(r, now)?.getTime() ?? 0 })).sort((a, b) => b.at - a.at).map((x) => x.r);
}

/** The private half of a booking or an urgent request (lib/bookingDetails). */
export interface BookingDetailsText {
  address?: string;
  addrStreet?: string;
  addrFloor?: string;
  addrApt?: string;
  notes?: string;
  phone?: string;
  /** Closed to the provider, three days after the cleaning: when (worker/notify.js closeBookings). */
  closedAt?: string;
}

const DETAIL_FIELDS = ['address', 'addrStreet', 'addrFloor', 'addrApt', 'notes', 'phone', 'closedAt'] as const;

/**
 * A booking's or an urgent request's private half: its six fields and the time
 * it was closed, as text, and nothing else.
 *
 * Written by the client (or by the provider, copying the client's words), and
 * folded over the booking on both sides' screens (withBookingDetails). A map
 * in the notes threw the provider's whole bookings screen, and the client can
 * write one after the job is done, which keeps it in her history for good. Any
 * other key is dropped too: folded over the booking, it would replace the
 * booking's own status, price or times on her screen.
 */
export function shapeDetails(raw: unknown): BookingDetailsText {
  const out: BookingDetailsText = {};
  if (!isPlain(raw)) return out;
  for (const k of DETAIL_FIELDS) {
    const v = asText(raw[k]);
    if (v !== undefined) out[k] = v;
  }
  return out;
}

/** What the private half of a profile holds (lib/profileFields), as text. */
const PRIVATE_TEXT = [
  'email', 'phone', 'city', 'address', 'street', 'floor', 'apt', 'apartment',
  'cleanerAddress', 'cleanerFloor', 'cleanerApt',
  'bitPhone', 'bitLink', 'payboxLink', 'bankName', 'bankNum', 'bankBranch', 'bankAccount',
  'citizenship',
] as const;

/**
 * The private half of a profile, for the admin console, which folds it over the
 * public half.
 *
 * Its owner writes it, so any account can put anything in its own: a map for
 * the phone or the email threw the console's user list, for every admin, in
 * both products. Only the keys that belong to the private half come back, so
 * nothing else in it can stand in for the public half's own (a `blocked` or a
 * `role`, say) on the admin's screen.
 */
export function shapePrivateProfile(raw: unknown): Doc {
  const out: Doc = {};
  if (!isPlain(raw)) return out;
  for (const k of PRIVATE_TEXT) {
    const v = asText(raw[k]);
    if (v !== undefined) out[k] = v;
  }
  for (const k of ['lat', 'lng']) {
    const v = raw[k];
    if (typeof v === 'number' && Number.isFinite(v)) out[k] = v;
  }
  // Her age, a number as both forms store it (24.12.2026), or its text.
  if ((typeof raw.age === 'number' && Number.isFinite(raw.age)) || (typeof raw.age === 'string' && raw.age.length <= 20)) out.age = raw.age;
  for (const k of ['addresses', 'savedAddresses']) {
    if (Array.isArray(raw[k])) out[k] = raw[k];
  }
  // The ID photo from before it moved to a document of its own: inline only.
  // An address on another host would tell it who opened the console, and when.
  if (typeof raw.idPhotoB64 === 'string' && raw.idPhotoB64.startsWith('data:image/')) out.idPhotoB64 = raw.idPhotoB64;
  return out;
}

/**
 * Your own profile, both halves, as your own screens read it: the private half
 * wins where both hold a key, as it always did.
 *
 * Its owner writes both, but a map for the email or the phone in either took
 * the owner's own profile page down for good, in both products ("Objects are
 * not valid as a React child"; verify, 21.12.2026). The public half as every
 * other profile is read (shapeCleaner); the private half's own keys as
 * shapePrivateProfile gives them; any other key of the private half (the
 * translation switch, say) only as plain text, a number or a yes/no. And the kinds
 * of cleaning of a client's last order (lib/orderMemory, 30.12.2026), a list: left
 * out as any other list was, no form of the website could open on them.
 */
export function shapeOwnProfile(pub: unknown, priv: unknown): Doc {
  const own: readonly string[] = [...PRIVATE_TEXT, 'name', 'lat', 'lng', 'age', 'addresses', 'savedAddresses', 'idPhotoB64'];
  const rest: Doc = {};
  if (isPlain(priv)) {
    for (const [k, v] of Object.entries(priv)) {
      if (own.includes(k)) continue;
      if (typeof v === 'string' || typeof v === 'boolean' || (typeof v === 'number' && Number.isFinite(v))) rest[k] = v;
      else if (k === 'orderServices' && Array.isArray(v)) rest[k] = v.filter((x) => typeof x === 'string');
    }
  }
  return { ...withWholeName(shapeCleaner(isPlain(pub) ? pub : {}), priv), ...rest, ...shapePrivateProfile(priv) };
}

/** Its whole name, where the public half holds the first one alone (lib/firstName, 24.12.2026). */
function withWholeName<T extends object>(d: T, priv: unknown): T {
  const { name } = d as Doc;
  return typeof name === 'string' && isPlain(priv) ? { ...d, name: wholeName(name, priv.name) } : d;
}

/** Somebody's profile for the admin console: the public half with the private one folded over it. */
export function shapeAdminUser<T extends object>(pub: T, priv: unknown): T {
  return { ...((pub as Doc).role === 'client' ? withWholeName(pub, priv) : pub), ...shapePrivateProfile(priv) };
}

/** The named fields as text (asText): a field that is neither text nor a number is dropped. */
function textFields(d: Doc, keys: readonly string[]): void {
  for (const k of keys) {
    if (d[k] == null) continue;
    // A date saved as a Timestamp or as milliseconds is read as the date it is (24.12.2026).
    const v = (/At$/.test(k) && isoOf(d[k])) || asText(d[k]);
    if (v === undefined) delete d[k]; else d[k] = v;
  }
}

/** What the admin screens print of a report (collection `reports`), all of it text. */
const REPORT_TEXT = [
  'type', 'target', 'description', 'reportedBy', 'createdAt',
  // A review or a chat (lib/reportKinds): whom it is about, and which.
  'targetUid', 'cleanerId', 'reviewId', 'chatId', 'bookingId',
] as const;

/** One of the last messages of a chat, as the server copied it onto a report. */
export interface ReportLine { by: string; at: string; text: string }
/** A review an admin took off, as the server kept it on the report. */
export interface RemovedReview { stars: number; text: string; authorName: string; at: string }

/**
 * A report, as the account that filed it wrote it, for the admin screens.
 *
 * Any signed-in account may file one, and only an admin reads it: the one
 * document a stranger can put on the admin's screen. Its rule measured the
 * description and the target by size() alone, which a map or a list passes
 * too, and nothing typed the rest. Printed, a map throws ("Objects are not
 * valid as a React child") and takes the admin console down for every admin,
 * and the console's inbox cuts the description with slice(), which a number
 * does not have (review 23.12.2026). Every field the screens print comes back
 * as text or not at all; `resolved` only as a yes/no, so a map there cannot
 * pass a new report off as one already handled. Fields not named are left
 * alone, as in a booking.
 */
export function shapeReport<T extends object>(raw: T): T {
  const d: Doc = isPlain(raw) ? { ...raw } : {};
  textFields(d, REPORT_TEXT);
  if (d.resolved != null && typeof d.resolved !== 'boolean') delete d.resolved;
  // Both are the server's alone (firestore.rules), and printed all the same.
  const word = (v: unknown) => (typeof v === 'string' ? v : '');
  if (Array.isArray(d.lines)) {
    d.lines = d.lines.filter(isPlain).map((l): ReportLine => ({ by: word(l.by), at: word(l.at), text: word(l.text) }));
  } else delete d.lines;
  if (isPlain(d.removedReview)) {
    const r = d.removedReview;
    d.removedReview = { stars: starsOf(r.stars) ?? 0, text: word(r.text), authorName: word(r.authorName), at: word(r.at) } satisfies RemovedReview;
  } else delete d.removedReview;
  return d as T;
}

/** Who filed a report, as the admin answers them. */
export interface Reporter {
  name: string;
  phone: string;
  email: string;
  /** The account is not among the users any more. */
  gone: boolean;
  /** The account's code, kept small beside the name. */
  code: string;
}

/**
 * The account behind a report's `reportedBy`, looked up in the users the admin
 * screen has loaded (24.12.2026): it printed the code alone, which the user
 * search does not take. null while the users are still loading, or when the
 * report names nobody: "deleted user" is not said on a guess.
 */
export function reporterOf(report: { reportedBy?: unknown } | null | undefined, users: readonly object[] | null | undefined): Reporter | null {
  const code = asText(report?.reportedBy) ?? '';
  if (!code || !users || users.length === 0) return null;
  const u = users.find((x) => (x as Doc).uid === code || (x as Doc).id === code) as Doc | undefined;
  const text = (v: unknown) => (asText(v) ?? '').trim();
  return { name: text(u?.name), phone: text(u?.phone), email: text(u?.email), gone: !u, code };
}

/** What the admin screens print of an insurance claim (collection `insuranceRequests`), all of it text. */
const CLAIM_TEXT = [
  'clientUid', 'clientName', 'clientPhone', 'message', 'bookingId', 'bookingDate', 'cleanerName',
  'status', 'createdAt', 'handledAt',
] as const;

/**
 * An insurance claim, as the client who filed it wrote it, for the admin
 * screens: the same danger as a report (shapeReport). The phone as text even
 * where an older profile held it as a number — the admin calls it back, and
 * dials it from a `tel:` link. `status` as text too: it is compared with
 * 'handled', and anything else reads as a claim still waiting.
 */
export function shapeClaim<T extends object>(raw: T): T {
  const d: Doc = isPlain(raw) ? { ...raw } : {};
  textFields(d, CLAIM_TEXT);
  return d as T;
}

/**
 * Where an avatar from a user document's older inline fields may come from:
 * the project's own Storage bucket, where `photoUrl` pointed before photos moved
 * to `userPhotos/{uid}`, and Google's account pictures. The bucket is named in
 * full: a download URL can name anyone's bucket.
 */
const AVATAR_HOSTS = [
  /^https:\/\/firebasestorage\.googleapis\.com\/v0\/b\/smartclean1-db1fb\.(appspot\.com|firebasestorage\.app)\/o\//,
  /^https:\/\/lh3\.googleusercontent\.com\//,
];

/**
 * An avatar a screen may load, or ''.
 *
 * An inline image, or a file on one of the hosts above. A profile's photo
 * fields took any address, and the cleaner list loaded each one for every
 * client who opened it: a provider who set hers to a server of her own learned
 * the address and the hour of every client browsing (security review,
 * 21.12.2026). It works the other way too, from a client's avatar.
 */
export function avatarUri(v: unknown): string {
  if (typeof v !== 'string') return '';
  if (v.startsWith('data:image/')) return v;
  return AVATAR_HOSTS.some((re) => re.test(v)) ? v : '';
}
