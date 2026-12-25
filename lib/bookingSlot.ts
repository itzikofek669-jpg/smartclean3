/**
 * When a booking actually starts and ends.
 *
 * Pulled out of calendarSync so it can be tested. That module imports
 * expo-calendar, expo-secure-store, react-native and Firebase, so nothing
 * inside it can be exercised without a device — and this is the part with the
 * subtle arithmetic, the part that has already put an event on the wrong day
 * once. It has no imports at all, which is what makes it testable.
 *
 * See lib/resolveRole.ts and lib/verifyRule.ts: same reasoning, same shape.
 */

export interface BookingSlot {
  /** YYYY-MM-DD */
  bookingDate?: string;
  /** HH:mm */
  startTime?: string;
  hours?: number;
}

/** Hours to assume when a booking does not say how long it runs. */
export const DEFAULT_BOOKING_HOURS = 2;

let ilClock: Intl.DateTimeFormat | undefined;

/**
 * What Israel's clocks show at an instant: year, month (1-12), day, hour, minute.
 * The device's own where Intl cannot say. One formatter for good: building one
 * is the dear part, and a list asks this of every booking it draws.
 */
function israelFields(d: Date): number[] {
  try {
    ilClock ??= new Intl.DateTimeFormat('en-US', {
      timeZone: 'Asia/Jerusalem', hourCycle: 'h23',
      year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
    });
    const parts = ilClock.formatToParts(d);
    const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
    const il = [get('year'), get('month'), get('day'), get('hour') % 24, get('minute')];
    if (il.every(Number.isFinite)) return il;
  } catch {
    // The device's clock, as before.
  }
  return [d.getFullYear(), d.getMonth() + 1, d.getDate(), d.getHours(), d.getMinutes()];
}

const instants = new Map<number, number>();

/**
 * When Israel's clocks show a day and an hour (`wall`: the two as Date.UTC reads
 * them), in ms: three hours before in summer, two in winter.
 *
 * The hour they show twice, on the night they go back, is the first of the two,
 * and the one they skip, on the night they go forward, an hour later — as a
 * phone in Israel reads them. lib/urgentRequest has the same: neither may import
 * the other, for the server's tests run both under plain Node (25.12.2026).
 */
export function israelInstant(wall: number): number {
  const known = instants.get(wall);
  if (known !== undefined) return known;
  const summer = wall - 3 * 3600000;
  const [y, mo, d, h, mi] = israelFields(new Date(summer));
  const at = Date.UTC(y, mo - 1, d, h, mi) === wall ? summer : wall - 2 * 3600000;
  if (instants.size > 2000) instants.clear();
  instants.set(wall, at);
  return at;
}

/**
 * The stored date + time as Date.UTC reads them, or null if unusable.
 *
 * The regexes check shape, not range, and that distinction is the whole bug
 * this function exists to prevent: '24:30' matches `HH:mm` perfectly, and
 * `new Date(y, m, d, 24, 30)` is not an invalid date — it is 00:30 the NEXT
 * day. A booking saved that way produced a real calendar event on the wrong
 * date while every result code reported success, which reaches the user as
 * "the booking never got to my calendar" and cannot be told apart from a sync
 * that genuinely failed. Month 13 and day 32 roll over the same silent way.
 *
 * So every field is compared back after construction. If any of them moved,
 * the input was not a real instant and the caller gets null — which surfaces
 * as 'bad-slot' and gets logged, instead of landing quietly on another day.
 */
function wallOf(b: BookingSlot): number | null {
  const date = String(b?.bookingDate || '').trim();
  const time = String(b?.startTime || '').trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{1,2}:\d{2}$/.test(time)) return null;
  const [y, mo, d] = date.split('-').map(Number);
  const [h, mi] = time.split(':').map(Number);
  const dt = new Date(Date.UTC(y, mo - 1, d, h, mi));
  if (
    dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d
    || dt.getUTCHours() !== h || dt.getUTCMinutes() !== mi
  ) return null;
  return dt.getTime();
}

/**
 * When the booking starts, or null when its date and time cannot be read.
 *
 * They are Israel's, on any phone: read on the phone's own clock, a cleaning at
 * 10:00 went into the calendar of one set to New York seven hours late, and its
 * hours were published so (25.12.2026). An instant, so: its own getHours() is
 * the device's — for the hour in Israel, israelWall.
 */
export function startDateOf(b: BookingSlot): Date | null {
  const wall = wallOf(b);
  return wall === null ? null : new Date(israelInstant(wall));
}

/**
 * How long the booking runs, in hours.
 *
 * A missing, zero, negative or unparseable value falls back to the default
 * rather than producing an event that ends before it starts.
 */
export function bookingHours(b: BookingSlot): number {
  const n = Number(b?.hours);
  return Number.isFinite(n) && n > 0 ? n : DEFAULT_BOOKING_HOURS;
}

/** The end of the booking, or null when the start or the length could not be read. */
export function endDateOf(b: BookingSlot): Date | null {
  const start = wallOf(b);
  if (start === null) return null;
  // Wall-clock hours, not absolute milliseconds.
  //
  // A two-hour job starting 01:00 on the night the clocks go back was written
  // as 01:00–02:00 rather than 01:00–03:00, because that stretch of wall clock
  // really does contain three hours of elapsed time. The window came out one
  // hour short and the last hour was bookable by somebody else. One hour a
  // year, Israel included. So the hours are added to the clock's hour, and only
  // then is it asked when that is.
  //
  // In minutes: whole hours ended a 2.5-hour job at 12:00 rather than 12:30 and
  // gave a half-hour one no length at all — short calendar events and short busy
  // windows.
  const end = new Date(israelInstant(start + Math.round(bookingHours(b) * 60) * 60000));
  // 1e308 hours are a number, and no date (24.12.2026).
  return isNaN(end.getTime()) ? null : end;
}

/**
 * How long after its booked end a job she is on her way to, or cleaning, is
 * still hers to finish: the three hours the client's phone waits before it
 * closes one by itself (app/home.tsx pastEnd, `grace`).
 */
export const UNDER_WAY_GRACE_MS = 3 * 3600000;

/** A booking as far as "is it being cleaned right now" goes. */
export interface UnderWayFields extends BookingSlot {
  status?: string | null;
  /** When she pressed "start" (ISO). */
  startedAt?: unknown;
  /** Her request for more time, while it waits for the client's answer. */
  extRequest?: unknown;
}

/**
 * Is this job being cleaned right now — started, and not yet at its end?
 *
 * The two tabs, in both products, put a job whose day has gone by under
 * "היסטוריה" by the date alone. A job still being cleaned after midnight went
 * with it, and the history card has no "more time": she could not ask, her
 * waiting request lost its card, and the client lost the answer box on theirs.
 * Every kind of booking, and an urgent one for tonight most of all (Ofek,
 * 21.12.2026: more time from "start cleaning", "in every kind of booking …
 * in everything under active bookings"). Until its end it stays under "פעילות".
 *
 * Its end is the later of the booked one (endDateOf — with the hours an
 * approved extension has already raised) and her own start plus those hours,
 * for a job she began late. A start stamped ahead of `now` (another device's
 * clock) is not read. And while a request of hers waits for the client, the
 * job is under way whatever the hour: the question does not vanish from both
 * cards at the booked end. Closing the job clears it.
 *
 * Plus UNDER_WAY_GRACE_MS after that end. Without it the card went to history
 * at the very minute she runs over — the minute she needs more time — but
 * only past midnight: a job that ran over before 00:00 kept the button. And a
 * "no" that came after the end took the card, so she never saw it on hers
 * (review 21.12.2026).
 */
export function underWayNow(b: UnderWayFields | null | undefined, now: Date = new Date()): boolean {
  if (!b || b.status !== 'active') return false;
  if (b.extRequest && typeof b.extRequest === 'object') return true;
  const t = now.getTime();
  const end = endDateOf(b);
  if (end && end.getTime() + UNDER_WAY_GRACE_MS > t) return true;
  const started = typeof b.startedAt === 'string' ? Date.parse(b.startedAt) : NaN;
  return Number.isFinite(started) && started <= t
    && started + bookingHours(b) * 3600000 + UNDER_WAY_GRACE_MS > t;
}

/**
 * Is this job's booked time not over yet — agreed, and not finished?
 *
 * The tabs, and the "on my way" and "start cleaning" buttons, go by the day: a
 * job whose date has gone by is history, and has neither. A job booked across
 * midnight went with it at 00:00 while its hours were still running: an urgent
 * one at 22:00 for three hours, the provider there at 00:05, could no longer
 * be started — so it never reached "more time" either (review 21.12.2026).
 *
 * Until it would be closed for her by the client's phone (app/home.tsx
 * pastEnd): agreed and not started, until its booked end; on her way, three
 * hours past it; started, as long as underWayNow says.
 */
export function notOverYet(b: UnderWayFields | null | undefined, now: Date = new Date()): boolean {
  if (!b) return false;
  if (b.status === 'active') return underWayNow(b, now);
  if (b.status !== 'confirmed' && b.status !== 'onway') return false;
  const end = endDateOf(b);
  if (!end) return false;
  return end.getTime() + (b.status === 'onway' ? UNDER_WAY_GRACE_MS : 0) > now.getTime();
}

/**
 * A job that begins soon after midnight is set out for on the evening before:
 * "on my way" at 23:00 for a cleaning at 00:30 is not a day early.
 */
export const EARLY_START_MS = 3 * 3600000;

/**
 * Has the day of this job not come yet?
 *
 * Nothing asked: a provider could press "on my way", "start cleaning" and "end
 * cleaning" on the 23rd for a cleaning booked for the 27th (Ofek, 23.12.2026),
 * and the client was told that she was coming, or that it was done. The three
 * stay closed until the day itself, by the date, as `pastDay` is — or until
 * three hours before the start, for one just after midnight. A booking with no
 * readable date is not held back.
 *
 * On Israel's clock, as the server reads it (worker/notify.js dayNotYet): on a
 * phone set to another zone the job stayed shut at its own hour, or opened the
 * evening before and the client was not told (review 23.12.2026).
 */
export function dayNotYet(b: BookingSlot | null | undefined, now: Date = new Date()): boolean {
  const date = String(b?.bookingDate || '').trim();
  if (!b || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  const il = israelWall(now);
  if (date <= il.date) return false;
  // Only a job of tomorrow can be within three hours.
  const [y, m, d] = il.date.split('-').map(Number);
  const tomorrow = new Date(Date.UTC(y, m - 1, d + 1)).toISOString().slice(0, 10);
  const at = /^([01]?\d|2[0-3]):([0-5]\d)$/.exec(String(b.startTime ?? '').trim());
  if (date !== tomorrow || !at) return true;
  return 1440 - il.min + Number(at[1]) * 60 + Number(at[2]) > EARLY_START_MS / 60000;
}

/**
 * Was this job marked "on the way" or "started" before its day had come? A
 * build from before the lock could, and one nobody took back is still marked on
 * the day itself: taking it back then goes to "confirmed" at once as well.
 */
export function pressedEarly(b: (BookingSlot & { onwayAt?: unknown; startedAt?: unknown }) | null | undefined, now: Date = new Date()): boolean {
  if (!b) return false;
  return dayNotYet(b, now) || stampEarly(b, b.onwayAt) || stampEarly(b, b.startedAt);
}

/**
 * Was this one press before the job's day? A "start" from days before says
 * nothing about how long the cleaning took: four days showed as 100 hours.
 */
export function stampEarly(b: BookingSlot | null | undefined, at: unknown): boolean {
  const t = typeof at === 'string' ? Date.parse(at) : NaN;
  return !!b && Number.isFinite(t) && dayNotYet(b, new Date(t));
}

/** Is its booked start still ahead? "Did you finish?" is not asked before it. */
export function startsLater(b: BookingSlot | null | undefined, now: Date = new Date()): boolean {
  if (!b) return false;
  const date = String(b.bookingDate || '').trim();
  const at = /^([01]?\d|2[0-3]):([0-5]\d)$/.exec(String(b.startTime ?? '').trim());
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  // On Israel's clock too, as dayNotYet.
  const il = israelWall(now);
  return date > il.date || (date === il.date && !!at && Number(at[1]) * 60 + Number(at[2]) > il.min);
}

/** What a client's own screens read of a booking to settle it: rate it, pay for it (23.12.2026). */
export interface SettleFields extends UnderWayFields {
  id?: string;
  cleanerId?: string | null;
  cleanerName?: unknown;
  /** When she pressed "end" (ISO). Only she can write it (firestore.rules). */
  finishedAt?: string | null;
  /** The client's stars, 1-5. Set once. */
  cleanerRating?: unknown;
  /** The client said it never took place (ISO). */
  clientNoShowAt?: unknown;
}

/** What a deleted account leaves in place of its name (worker/notify.js DELETED_NAME). */
export const GONE_NAME = '—';

/**
 * Minutes from the booked start until now, on Israel's clock: negative before
 * it, null when the day or the hour cannot be read.
 */
export function minutesPastStart(b: BookingSlot | null | undefined, now: Date = new Date()): number | null {
  const day = dayNumber(String(b?.bookingDate ?? '').trim());
  const at = /^([01]?\d|2[0-3]):([0-5]\d)$/.exec(String(b?.startTime ?? '').trim());
  if (!b || !at || !Number.isFinite(day)) return null;
  const il = israelWall(now);
  return (dayNumber(il.date) - day) * 1440 + il.min - (Number(at[1]) * 60 + Number(at[2]));
}

/** The same from the booked end, an approved extension included (it is part of `hours`). */
export function minutesPastEnd(b: BookingSlot | null | undefined, now: Date = new Date()): number | null {
  const past = minutesPastStart(b, now);
  return past === null || !b ? null : past - Math.round(bookingHours(b) * 60);
}

/** Days from today, on Israel's calendar: 0 today, 1 tomorrow, -1 yesterday; null when the date cannot be read. */
export function daysFromToday(b: BookingSlot | null | undefined, now: Date = new Date()): number | null {
  const day = dayNumber(String(b?.bookingDate ?? '').trim());
  return Number.isFinite(day) ? day - dayNumber(israelWall(now).date) : null;
}

/**
 * Is this job over, for its client?
 *
 * Ofek, 23.12.2026: "when the hour is over and/or the provider marks it
 * finished". So: she closed it herself, on its day; or its booked end has come,
 * whatever the status says. Not "is it `done`": a provider who forgets "end"
 * left the client with no way to rate, and a client could write `done` days
 * ahead (firestore.rules jobIsOver asks the same as this, and never later).
 *
 * A job being cleaned past its booked end is not over while she still has the
 * hours booked (she began late), or a request of hers for more time waits for
 * the client. Never for more than UNDER_WAY_GRACE_MS past the booked end: a
 * wrong stamp must not close the door for good.
 */
export function jobOver(b: SettleFields | null | undefined, now: Date = new Date()): boolean {
  if (!b) return false;
  const past = minutesPastEnd(b, now);
  if (b.status === 'done') {
    if (past === null || past >= 0) return true;
    return typeof b.finishedAt === 'string' && Number.isFinite(Date.parse(b.finishedAt)) && !stampEarly(b, b.finishedAt);
  }
  if (b.status !== 'confirmed' && b.status !== 'onway' && b.status !== 'active') return false;
  if (past === null || past < 0) return false;
  if (b.status !== 'active' || past * 60000 >= UNDER_WAY_GRACE_MS) return true;
  if (b.extRequest && typeof b.extRequest === 'object') return false;
  const started = typeof b.startedAt === 'string' ? Date.parse(b.startedAt) : NaN;
  const t = now.getTime();
  return !(Number.isFinite(started) && started <= t && started + bookingHours(b) * 3600000 > t);
}

/**
 * May the client rate this job now? The one question every way to a rating asks:
 * the banner, the history card, the popup and the push. Once per job, never
 * before it is over, and not about a provider whose account is gone.
 */
export function canRateNow(b: SettleFields | null | undefined, now: Date = new Date()): boolean {
  if (!b || !b.cleanerId || b.clientNoShowAt || b.cleanerName === GONE_NAME) return false;
  return !(Number(b.cleanerRating) > 0) && jobOver(b, now);
}

/**
 * Is there nothing to pay or to rate on this job any more: called off, expired,
 * back on the board, or said never to have taken place? A payment sheet or a
 * rating window open on it closes: it went on asking for money for a cancelled
 * job, and the send was refused with "try again" for good (review 24.12.2026).
 */
export function jobGone(b: SettleFields | null | undefined): boolean {
  return !b || !b.cleanerId || !!b.clientNoShowAt
    || (b.status !== 'confirmed' && b.status !== 'onway' && b.status !== 'active' && b.status !== 'done');
}

/**
 * Do two jobs on the same day share any time?
 *
 * A client could not ask for two cleanings that START at the same minute, and
 * that was the whole guard: an urgent request for 12:00–14:00 did not stop
 * another for 12:30, 13:00 or 11:00 — two cleaners sent to one home for the
 * same hours. Any shared time counts now; one that ends exactly as the other
 * starts does not.
 *
 * Times are "HH:mm" on one date, lengths in hours (bookingHours' default when
 * missing). A time that cannot be read falls back to the old rule: the same
 * text clashes.
 */
export function sameDayOverlap(aStart: unknown, aHours: unknown, bStart: unknown, bHours: unknown): boolean {
  const minutes = (t: unknown): number | null => {
    const m = /^(\d{1,2}):(\d{2})$/.exec(String(t ?? '').trim());
    if (!m) return null;
    const h = Number(m[1]);
    const mi = Number(m[2]);
    return h <= 24 && mi < 60 ? h * 60 + mi : null;
  };
  const a = minutes(aStart);
  const b = minutes(bStart);
  if (a === null || b === null) return String(aStart ?? '') !== '' && String(aStart) === String(bStart);
  const aEnd = a + bookingHours({ hours: aHours as number }) * 60;
  const bEnd = b + bookingHours({ hours: bHours as number }) * 60;
  return a < bEnd && b < aEnd;
}

/**
 * Does a stored booking still hold its hours against a new request from the
 * same client?
 *
 * Not once it is over or called off. And not a `pending` one whose start has
 * passed: nobody took it, or nobody answered, so nobody is coming — yet it
 * stays `pending` for good (only the cleaner's device ever expires one, and
 * never a job still open on the board). Counting it would stop its client
 * asking for the hours it was meant for, with nothing on screen to explain why.
 */
export function bookingHoldsHours(b: BookingSlot & { status?: string }, now: Date = new Date()): boolean {
  const status = String(b?.status ?? '');
  if (status === 'cancelled' || status === 'expired' || status === 'done' || status === 'handled') return false;
  if (status === 'pending') {
    const start = startDateOf(b);
    if (start && start.getTime() <= now.getTime()) return false;
  }
  return true;
}

/** The day of a YYYY-MM-DD date as a whole number, NaN when it cannot be read — as windowsOverlap reads it. */
function dayNumber(date: string): number {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  return m ? Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) / 86400000 : NaN;
}

/** A request of a client's: the date it starts, its start time, its length in hours. */
export interface DatedRequest {
  date: string;
  startTime?: unknown;
  hours?: unknown;
}

/**
 * Do two of one client's requests share any time — across midnight too?
 *
 * The client's own guard (hasClashingRequest, in both products) read that one
 * day and compared within it, so an urgent request at 22:00 for six hours did
 * not stop a board job at 01:00 the next morning, nor the other way round: two
 * providers sent to one home (review 21.12.2026). On the same date this is
 * sameDayOverlap, exactly as before. On different dates both go on one line of
 * minutes, as the products' windowsOverlap reads two bookingBusyWindows: the
 * date as YYYY-MM-DD, the start as H:MM or HH:MM, the end the start plus
 * bookingHours. One that cannot be read clashes with nothing on another day.
 */
export function requestsOverlap(a: DatedRequest, b: DatedRequest): boolean {
  if (a.date === b.date) return sameDayOverlap(a.startTime, a.hours, b.startTime, b.hours);
  const at = (r: DatedRequest): number | null => {
    const t = /^(\d{1,2}):(\d{2})$/.exec(String(r.startTime ?? '').trim());
    const d = dayNumber(String(r.date ?? '').trim());
    return t && Number.isFinite(d) ? d * 1440 + Number(t[1]) * 60 + Number(t[2]) : null;
  };
  const as = at(a);
  const bs = at(b);
  if (as === null || bs === null) return false;
  return as < bs + bookingHours({ hours: b.hours as number }) * 60
    && bs < as + bookingHours({ hours: a.hours as number }) * 60;
}

/** What of a client's own holds hours: a cleaning ordered, a job of theirs waiting on the board, an urgent request nobody has taken. */
export type HeldKind = 'booking' | 'post' | 'urgent';

/** One of them: which, and its day, start and length. */
export interface HeldRequest extends DatedRequest { id: string; kind: HeldKind }

/** Which stored ones still hold their hours, by the clock of whoever asks: a phone or a page its own, the server Israel's. */
export interface HoldsHours { booking: (b: any) => boolean; urgent: (r: any) => boolean }

/**
 * A client's own bookings and urgent requests that hold hours, for the one
 * question "has this client another cleaning then?" (Ofek, 24.12.2026: as many
 * as he wants, never two over the same hours). Asked by both products before
 * they send (lib/clientClash) and by the server before it books, moves or puts
 * back (worker/notify.js): one list, where there were three that had drifted.
 *
 * `except`: what is being edited or moved, which would clash with itself. With
 * it go the booking a provider has just made of an urgent request being edited
 * ("taken" is said of it when it is sent) and the request his other phone has
 * put in its place (`editChain`).
 */
export function heldByClient(
  bookings: readonly any[], urgents: readonly any[], holds: HoldsHours, except: readonly string[] = [],
): HeldRequest[] {
  const out = (x: any) => except.includes(x.id);
  return [
    ...bookings.filter((b) => !out(b) && !except.includes(String(b.urgentRequestId ?? '')) && holds.booking(b))
      .map((b): HeldRequest => ({ id: b.id, kind: b.open === true && !b.cleanerId ? 'post' : 'booking', date: String(b.bookingDate ?? ''), startTime: b.startTime, hours: b.hours })),
    ...urgents.filter((r) => !out(r) && !(Array.isArray(r.editChain) && r.editChain.some((x: string) => except.includes(x))) && r.status === 'open' && holds.urgent(r))
      .map((r): HeldRequest => ({ id: r.id, kind: 'urgent', date: String(r.dateStr ?? ''), startTime: r.startTime, hours: r.hours })),
  ];
}

/** Those of them that share time with the hours wanted, the earliest first. */
export function clashesWith(want: DatedRequest, held: readonly HeldRequest[]): HeldRequest[] {
  const at = (d: HeldRequest) => `${d.date} ${String(d.startTime ?? '').trim().padStart(5, '0')}`;
  return held.filter((d) => requestsOverlap(want, d)).sort((a, b) => (at(a) < at(b) ? -1 : at(a) > at(b) ? 1 : 0));
}

/** Hours on a day: minutes from that day's midnight, the end past 1440 when it runs past midnight. */
export interface DayWindow {
  date: string;
  s: number;
  e: number;
}

/**
 * A booking or an urgent job as hours on its day, or null when it has no usable
 * date and time. The one both products ask by, for every "is she free then".
 *
 * bookingHours, not a local `|| 1`. The claim path writes the busy window with a
 * default of two hours, and every overlap check defaulted to one: a booking with
 * no stated length was written as 10:00–12:00 and read as 10:00–11:00, so a second
 * booking at 11:00 was approved with no warning and genuinely collided.
 */
export function bookingBusyWindow(j: any): DayWindow | null {
  const date = String(j?.bookingDate || j?.dateStr || '').trim();
  const time = String(j?.startTime || '').trim();
  if (!date || !/^\d{1,2}:\d{2}$/.test(time)) return null;
  const [h, m] = time.split(':').map(Number);
  const s = h * 60 + m;
  return { date, s, e: s + bookingHours(j) * 60 };
}

/**
 * The first of `others` that `extra` more hours on `job` would run into, or null.
 *
 * Only the stretch the extension adds, from where the job ends now to `extra`
 * hours later, and only jobs that start no earlier than this one. Measured over
 * the job's whole length, a job from the evening before that still ran into
 * this one's first hour — read since the checks look at the day either side
 * (21.12.2026) — refused every extension and was named as "your job at 20:00",
 * with nothing booked after this one (review 21.12.2026).
 *
 * The first by when it starts, on one line of minutes across days. Windows as
 * bookingBusyWindow gives them; one whose date cannot be read counts only on
 * the job's own date, as windowsOverlap does.
 */
export function extensionRunsInto<W extends DayWindow>(
  job: DayWindow | null | undefined,
  extra: number,
  others: readonly (W | null | undefined)[],
): W | null {
  if (!job || !Number.isFinite(job.s) || !Number.isFinite(job.e) || !(extra > 0)) return null;
  const jobDay = dayNumber(job.date);
  const shift = (date: string): number | null => {
    const d = dayNumber(date);
    if (Number.isFinite(jobDay) && Number.isFinite(d)) return (d - jobDay) * 1440;
    return date === job.date ? 0 : null;
  };
  const from = job.e;
  const to = job.e + extra * 60;
  let first: W | null = null;
  let firstStart = Infinity;
  for (const w of others) {
    if (!w || !Number.isFinite(w.s) || !Number.isFinite(w.e)) continue;
    const off = shift(String(w.date ?? ''));
    if (off === null) continue;
    const s = off + w.s;
    const e = off + w.e;
    if (s < job.s || !(s < to && e > from)) continue;
    if (s < firstStart) { first = w; firstStart = s; }
  }
  return first;
}

let lastWall: { t: number; at: Readonly<{ date: string; min: number }> } | null = null;

/**
 * An instant on Israel's wall clock — the clock bookings' dates and hours are
 * kept on: its date and its minutes from that midnight. The device's own clock
 * only where Intl cannot say (as lib/urgentRequest israelNow).
 *
 * The last instant's answer is kept: a screen asks about one `now` for every
 * booking it holds, several times each — 1,414 for the banner over 300 bookings,
 * every minute (23.12.2026).
 */
export function israelWall(d: Date): Readonly<{ date: string; min: number }> {
  const t = d.getTime();
  if (lastWall && lastWall.t === t) return lastWall.at;
  lastWall = { t, at: readWall(d) };
  return lastWall.at;
}

function readWall(d: Date): { date: string; min: number } {
  const v = israelFields(d);
  const pad = (n: number) => String(n).padStart(2, '0');
  return { date: `${v[0]}-${pad(v[1])}-${pad(v[2])}`, min: v[3] * 60 + v[4] };
}

/**
 * Her approved work, as she publishes it on her profile (`busySlots`), as
 * windows: not the hours she blocked herself in her diary (`p`), which an
 * extension may run into as it may when she asks (21.12.2026). A slot from a
 * build that published instants only is read on Israel's clock, as the date
 * and hours beside it are: on this device's clock, a phone east of Israel
 * moved the job's own slot past its end, and every extension was refused as
 * running into "a job at 12:00" — the job itself (review 21.12.2026).
 */
export function approvedWindows(busySlots: unknown): DayWindow[] {
  const out: DayWindow[] = [];
  for (const x of Array.isArray(busySlots) ? busySlots : []) {
    if (!x || typeof x !== 'object' || x.p) continue;
    if (typeof x.date === 'string' && Number.isFinite(x.s) && Number.isFinite(x.e)) {
      out.push({ date: x.date, s: x.s, e: x.e });
      continue;
    }
    const from = new Date(String(x.from ?? ''));
    const until = new Date(String(x.until ?? ''));
    if (isNaN(from.getTime()) || isNaN(until.getTime())) continue;
    const at = israelWall(from);
    out.push({ date: at.date, s: at.min, e: at.min + (until.getTime() - from.getTime()) / 60000 });
  }
  return out;
}

/**
 * When the client approves `extra` more hours on `job`: the hour (HH:MM) of
 * her first approved job those hours would run into, from what she publishes
 * (approvedWindows, extensionRunsInto), or null (21.12.2026). A job she
 * approved while the request waited ran into the hours the client then
 * approved, and nothing looked again (verify, 21.12.2026); the client cannot
 * read her bookings, only her profile.
 */
export function extensionBlockedAt(job: DayWindow | null | undefined, extra: number, busySlots: unknown): string | null {
  const hit = extensionRunsInto(job, extra, approvedWindows(busySlots));
  if (!hit) return null;
  const m = ((Math.round(hit.s) % 1440) + 1440) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
}
