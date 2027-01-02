/**
 * Has this client another cleaning at these hours? Asked before anything is
 * sent: a booking, a job for the board, one posted again, an urgent request.
 *
 * There is no limit to how many a client may have, only never two over the same
 * hours (Ofek, 24.12.2026): two providers would be sent to one home. Both
 * collections are read on purpose, bookings and urgent requests alike. Which of
 * them hold their hours, and what shares time with what, is lib/bookingSlot
 * (heldByClient, clashesWith), which the server asks by too.
 *
 * It was two copies until 24.12.2026, in lib/postJob here and in app/home.tsx,
 * and they had drifted. The same file in the app (lib/) and on the website
 * (src/lib/).
 */
import { collection, getDocs, getDocsFromServer, query, where } from 'firebase/firestore';
import { db } from './firebase';
import { logError } from './logError';
import { bookingHoldsHours, bookingHours, clashesWith, heldByClient, type HeldRequest } from './bookingSlot';
import { trNow } from './trNow';
import { isUrgentRequestLive } from './urgentRequest';
import { daysAround } from './workDiary';

export type { HeldRequest };

/**
 * The client's own that hold hours on `date`, the day before it or the day
 * after: a request is stored under the day it starts, so one that runs past
 * midnight belongs to the day before. Throws when a read fails.
 */
export async function clientHeldAround(uid: string, date: string, except: readonly string[] = [], read: typeof getDocs = getDocs): Promise<HeldRequest[]> {
  if (!uid || !date) return [];
  const mine = async (coll: string, day: string) =>
    (await read(query(collection(db, coll), where('clientUid', '==', uid), where(day, 'in', daysAround(date)))))
      .docs.map((d) => ({ ...d.data(), id: d.id }));
  const [bookings, urgents] = await Promise.all([mine('bookings', 'bookingDate'), mine('urgentRequests', 'dateStr')]);
  const now = new Date();
  return heldByClient(bookings, urgents, { booking: (b) => bookingHoldsHours(b, now), urgent: (r) => isUrgentRequestLive(r, now) }, except);
}

/**
 * The client's own that share time with these hours, the earliest first.
 *
 * None when the read fails, deliberately: this guard keeps a client from
 * ordering twice, and a flaky connection must not keep them from ordering at
 * all. Not silently, or it could be off for everyone and nothing would say so.
 * (Whether the provider is free fails the other way: that is somebody else's hour.)
 */
export async function clashingRequests(uid: string, date: string, startTime: string, hours: number, except?: readonly string[]): Promise<HeldRequest[]> {
  if (!uid || !date || !startTime) return [];
  try {
    return clashesWith({ date, startTime, hours }, await clientHeldAround(uid, date, except));
  } catch (err) {
    logError('clientClash', err);
    return [];
  }
}

/** Nothing but the client's own urgent request, which nobody has taken: a booking may take its place, when he says so. */
export function urgentOnly(clash: readonly HeldRequest[]): boolean {
  return clash.length > 0 && clash.every((d) => d.kind === 'urgent');
}

/**
 * Nothing but one job of his own on the board, which nobody has taken: a booking may
 * take its place too, when he says so (31.12.2026). The server tells him to choose a
 * provider from the list, and the form refused him there because of that very job.
 */
export function postOnly(clash: readonly HeldRequest[]): boolean {
  return clash.length === 1 && clash[0].kind === 'post';
}

/** That job did not make way for the booking: neither was touched. `text` says why. */
export class PostStaysError extends Error {
  readonly text: 'postSwapTaken' | 'stMovedOther';
  constructor(text: 'postSwapTaken' | 'stMovedOther') { super('POST_STAYS'); this.name = 'PostStaysError'; this.text = text; }
}

/**
 * Read in the transaction that sends the booking: is there still a job to take off the
 * board? No when it is off already: by this very press, its answer lost on the way, or
 * elsewhere (sendInPlaceOf). Throws when a provider took it a moment before, or it was
 * edited and the new one holds the hour.
 */
export function postComesOff(b: { status?: unknown; cleanerId?: unknown; open?: unknown; replacedBy?: unknown } | undefined): boolean {
  if (b?.replacedBy) throw new PostStaysError('stMovedOther');
  if (!b || b.status === 'cancelled' || b.status === 'expired') return false;
  if (b.cleanerId || b.open !== true || b.status !== 'pending') throw new PostStaysError('postSwapTaken');
  return true;
}

/** What the booking was to take the place of is off already, and not by this press. */
export class OffElsewhereError extends Error {
  constructor() { super('OFF_ELSEWHERE'); this.name = 'OffElsewhereError'; }
}

/** Another cleaning of his holds these hours by now: `clash` says which (clashText). */
export class HoursHeldError extends Error {
  readonly clash: readonly HeldRequest[];
  constructor(clash: readonly HeldRequest[]) { super('HOURS_HELD'); this.name = 'HoursHeldError'; this.clash = clash; }
}

/**
 * One try at a booking that takes the place of his own job on the board, or of his urgent
 * request (`insteadOf`). `send` is its transaction. Finding that one off already, not by
 * this press, it throws OffElsewhereError and writes nothing: he may have swapped it for
 * another provider on his computer while the question stood open on his phone, and two were
 * booked for the same hours (31.12.2026). His hours are asked again then, of the server
 * alone and with no "none" for a read that failed, and only free ones are sent (`asked`).
 */
export async function sendInPlaceOf(
  send: (asked: boolean) => Promise<void>, uid: string, at: { date: string; startTime: string; hours: number }, insteadOf: readonly string[],
): Promise<void> {
  try {
    return await send(false);
  } catch (err) {
    if (!(err instanceof OffElsewhereError)) throw err;
  }
  // Not as `except`: that leaves out the cleaning his urgent request became, too.
  const clash = clashesWith(at, await clientHeldAround(uid, at.date, [], getDocsFromServer)).filter((d) => !insteadOf.includes(d.id));
  if (clash.length) throw new HoursHeldError(clash);
  await send(true);
}

const TEXT = { booking: 'clashBooking', post: 'clashPost', urgent: 'clashUrgent' };

/** Its day and its hours. */
function whenOf(d: HeldRequest): string {
  const [h, m] = String(d.startTime ?? '').split(':').map(Number);
  const from = h * 60 + (m || 0);
  const hhmm = (x: number) => `${String(Math.floor(x / 60) % 24).padStart(2, '0')}:${String(Math.round(x % 60)).padStart(2, '0')}`;
  const [, mo, day] = d.date.split('-').map(Number);
  // Kept left to right and in one piece, or a right-to-left line shows it backwards.
  return `\u2066${day}/${mo}\u2069 \u2066${hhmm(from)}\u2060–\u2060${hhmm(from + bookingHours({ hours: d.hours as number }) * 60)}\u2069`;
}

/** What is said of a clash: which of his own it is, and when. '' of none. */
export function clashText(clash: readonly HeldRequest[]): string {
  // An urgent request is the one he can take back: the others are named first.
  const d = clash.find((x) => x.kind !== 'urgent') ?? clash[0];
  return d ? trNow(TEXT[d.kind], { when: whenOf(d) }) : '';
}

/**
 * Another cleaning of his that more time in this one would run into (Ofek, 2.1.2027); what
 * they shared before is not asked about. None when the read fails, as in clashingRequests.
 */
export async function clashOfMoreTime(b: { id: string; clientUid?: unknown; bookingDate?: unknown; startTime?: unknown; hours?: unknown }, more: number): Promise<HeldRequest[]> {
  const date = String(b.bookingDate ?? ''), startTime = String(b.startTime ?? ''), hours = bookingHours({ hours: b.hours as number });
  const clash = await clashingRequests(String(b.clientUid ?? ''), date, startTime, hours + more, [b.id]);
  const had = clashesWith({ date, startTime, hours }, clash).map((d) => d.id);
  return clash.filter((d) => !had.includes(d.id));
}

/** …and what is said of it. */
export const moreTimeClashText = (clash: readonly HeldRequest[]): string => trNow('extOwnJob', { when: whenOf(clash[0]) });

/** The same of the one job a booking may take the place of (postOnly), with that way out in it. */
export function postSwapText(clash: readonly HeldRequest[], name: string): string {
  return trNow('postSwapAsk', { when: whenOf(clash[0]), name });
}
