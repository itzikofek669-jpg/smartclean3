import { doc, getDoc, setDoc, updateDoc, deleteField, runTransaction } from 'firebase/firestore';
import { auth, db } from './firebase';
import { logError } from './logError';
import { CITY_COORDS } from './jobUtils';
import { cityFromAddress } from './cityFromAddress';
import { isBoardJobOfferable } from './bookingActions';
import { shapeDetails } from './docShape';
import { carriesDetails, detailsMove } from './detailsMove';
import { whyNotSaved } from './statusChange';

/**
 * The part of a booking that says where the client actually lives.
 *
 * It lives at `bookings/{id}/private/details` rather than on the booking, and
 * the reason is the open board. A job nobody has taken yet has to be readable
 * by cleaners who have not taken it — that is what a board is — and Firestore
 * rules cannot hide one FIELD of a document. So one ordinary client account
 * could list every open job and read a live feed of names, streets, floor and
 * flat numbers, and the window during which each of those homes would be
 * occupied by a stranger.
 *
 * The booking keeps what a cleaner needs in order to decide: city, service,
 * date, time, hours, price. This is everything else.
 */
export interface BookingDetails {
  address?: string;
  addrStreet?: string;
  addrFloor?: string;
  addrApt?: string;
  notes?: string;
  phone?: string;
  /** Closed to the provider, three days after the cleaning (worker/notify.js closeBookings): when. */
  closedAt?: string;
}

// One attempt per booking per app session, whatever the outcome.
const attempted = new Set<string>();

/** The fields a booking's private half adds to it (see withBookingDetails). */
export const DETAIL_KEYS: (keyof BookingDetails)[] =
  ['address', 'addrStreet', 'addrFloor', 'addrApt', 'notes', 'phone', 'closedAt'];


export async function writeBookingDetails(bookingId: string, details: BookingDetails): Promise<void> {
  const key = mine(bookingId);
  await setDoc(doc(db, 'bookings', bookingId, 'private', 'details'), details, { merge: true });
  cache.set(key, { at: Date.now(), d: { ...(cache.get(key)?.d ?? {}), ...details } });
}

// One read per booking is the cost of the split, so nothing is fetched twice in
// a page's lifetime. Cleared on reload, which is when a booking could have
// changed hands anyway.
//
// Kept for the account that read it, and for six hours. A client who signed out and
// a provider who signed in on the same phone, with the app still open, were shown
// one memory: she read the address and phone of a cleaning that had been closed to
// her. And an app left open for days showed what had closed meanwhile (25.12.2026).
const cache = new Map<string, { at: number; d: BookingDetails }>();
const KEEP_MS = 6 * 3600000;
const mine = (id: string): string => `${auth.currentUser?.uid ?? ''}/${id}`;
// When the last read of a booking's private half was refused. Since 9.11.2026
// the cleaner reads it only once the booking is confirmed — and her own
// approval shows on screen (the local copy) before the server has it, so the
// read made at that moment is refused and nothing asks again. A confirmed row
// whose read was refused is asked once more, a moment later.
const deniedAt = new Map<string, number>();
const LIVE_FOR_CLEANER = ['confirmed', 'onway', 'active', 'done'];
const copyWaited = new Set<string>();

/**
 * The private half as it is stored now. Three days after a cleaning the server
 * closes it to the provider (24.12.2026): what is left there is `closedAt`, and the
 * phone while something is to be paid. The details themselves are then in the
 * client's own copy, which only they and the management may read, so it is asked
 * for only by one of them. `owner`: the client's uid; '' asks for no copy. Throws
 * when either of the two did not come.
 */
export async function storedDetails(bookingId: string, owner: string | undefined = auth.currentUser?.uid): Promise<BookingDetails> {
  // Its six fields as text, and nothing else (lib/docShape): the client
  // writes it, also after the job is done, and a map in the notes threw the
  // provider's whole bookings screen (security review, 21.12.2026).
  const d: BookingDetails = shapeDetails((await getDoc(doc(db, 'bookings', bookingId, 'private', 'details'))).data());
  if (!d.closedAt || !owner) return d;
  return { ...d, ...shapeDetails((await getDoc(doc(db, 'users', owner, 'private', `place_${bookingId}`))).data()) };
}

/**
 * For what is about to be written from it, a copy of the job or its next visit:
 * with no connection it throws. "No address" was the answer then, and the next
 * visit of a regular cleaning was booked with none (24.12.2026).
 */
export async function readBookingDetails(bookingId: string, owner?: string): Promise<BookingDetails> {
  const key = mine(bookingId);
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < KEEP_MS) return hit.d;
  try {
    const d = await storedDetails(bookingId, owner);
    // Nothing there is not cached. A client's own snapshot fires on the local
    // post before the details are written, and caching that miss hid the address
    // for as long as the page, or the app, stayed open.
    if (!Object.keys(d).length) return d;
    cache.set(key, { at: Date.now(), d });
    return d;
  } catch (err) {
    if ((err as { code?: string })?.code === 'permission-denied') deniedAt.set(bookingId, Date.now());
    // No connection: what was read before still says where to go.
    if (whyNotSaved(err) === 'offline') { if (hit) return hit.d; throw err; }
    // Not a party.
    logError('bookingDetails/fetch', err);
    return {};
  }
}

export async function fetchBookingDetails(bookingId: string, owner?: string): Promise<BookingDetails> {
  // Offline: the caller renders what it has rather than failing the screen — a
  // missing street is a worse day than a blank one, but a blank list is worse
  // than both.
  return readBookingDetails(bookingId, owner).catch((err) => { logError('bookingDetails/fetch', err); return {}; });
}

// Once per booking per app session.
const phoneBackfilled = new Set<string>();

/**
 * Put the client's phone on their live bookings' private half where it is
 * missing. Run from the CLIENT's own screen, because only the client may write
 * their details once a booking exists.
 *
 * The cleaner reads it from there ("on my way", the payment sheet) — the
 * client's profile no longer shows it to anyone. An urgent claim is written by
 * the cleaner, who has no phone to copy; a booking made by an older build
 * never carried one; and a repeat visit or repost copies what its parent had.
 */
/** Whether backfillClientPhone has anything left to look at — so the phone is only read when it does. */
export function needsPhoneBackfill(rows: { id: string; status?: string }[]): boolean {
  return rows.some((b) => !!b?.id && !phoneBackfilled.has(b.id)
    && !['done', 'cancelled', 'expired'].includes(String(b.status)));
}

export async function backfillClientPhone(
  rows: { id: string; status?: string }[],
  phone: string,
): Promise<void> {
  if (!phone) return;
  for (const b of rows) {
    if (!b?.id || phoneBackfilled.has(b.id)) continue;
    if (['done', 'cancelled', 'expired'].includes(String(b.status))) continue;
    phoneBackfilled.add(b.id);
    try {
      const d = await fetchBookingDetails(b.id);
      // A closed one takes nothing more.
      if (!d.phone && !d.closedAt) await writeBookingDetails(b.id, { phone });
    } catch (err) {
      phoneBackfilled.delete(b.id);
      logError('bookingDetails/backfillPhone', err);
    }
  }
}

/** The private half of an urgent request: its exact address and the client's phone. */
export const urgentDetailsRef = (reqId: string) => doc(db, 'urgentRequests', reqId, 'private', 'details');

const urgentCache = new Map<string, BookingDetails>();

/**
 * Read an urgent request's private half — the client, the cleaner holding the
 * request and an admin may. Empty when there is none (a request written by an
 * older build carries its address on the broadcast itself) or it is refused.
 */
export async function fetchUrgentDetails(reqId: string): Promise<BookingDetails> {
  const key = mine(reqId);
  const hit = urgentCache.get(key);
  if (hit) return hit;
  try {
    const snap = await getDoc(urgentDetailsRef(reqId));
    if (!snap.exists()) return {};
    const d: BookingDetails = shapeDetails(snap.data());
    urgentCache.set(key, d);
    return d;
  } catch (err) {
    logError('bookingDetails/fetchUrgent', err);
    return {};
  }
}

const urgentCopied = new Set<string>();

/**
 * Copy an urgent request's address and phone into the booking the claim made.
 *
 * The broadcast carries only the city now. The claim cannot copy the rest in
 * its own transaction — until that commits the cleaner does not hold the
 * request and may not read its private half — so she copies it right after,
 * word for word; the rules check it matches.
 */
export async function copyUrgentDetails(bookingId: string, reqId: string): Promise<boolean> {
  if (!bookingId || !reqId || urgentCopied.has(bookingId)) return false;
  urgentCopied.add(bookingId);
  try {
    const u = await fetchUrgentDetails(reqId);
    if (!u.address) { urgentCopied.delete(bookingId); return false; }
    const out: BookingDetails = { address: u.address };
    if (u.phone) out.phone = u.phone;
    await writeBookingDetails(bookingId, out);
    return true;
  } catch (err) {
    urgentCopied.delete(bookingId);
    logError('bookingDetails/copyUrgent', err);
    return false;
  }
}

/**
 * Fold the private half back into bookings the reader is a party to.
 *
 * Done where bookings are LOADED rather than where they are displayed: every
 * screen already reads `b.address`, and rewiring a dozen of those is how a
 * cleaner ends up standing outside with no street name.
 *
 * Only fetches for rows that actually need it — a booking written before the
 * split still carries its own address, and asking again would double the reads
 * for no answer.
 */
/**
 * The private half, asked again while the rules still refuse it for a booking
 * that is already confirmed: the approve shows locally before the server has
 * it, so the first read is refused, and no new snapshot follows the server's
 * acknowledgement. Three more tries over ~10s, then whatever there is.
 */
export async function fetchDetailsWhenReadable(b: { id: string; status?: string; urgentRequestId?: string; cleanerId?: string; clientUid?: string }): Promise<BookingDetails> {
  // The rules give the provider the private half only once she has confirmed
  // (LIVE_FOR_CLEANER). Asked earlier, it is refused every time — a read on
  // every snapshot of her dashboard for each request still waiting for her
  // answer (load test, 14.11.2026). Nothing to show until then anyway.
  const me = auth.currentUser?.uid;
  if (me && me === b.cleanerId && me !== b.clientUid && !LIVE_FOR_CLEANER.includes(String(b.status))) return {};
  // The client's own copy of a closed one is not hers to read.
  const owner = me && me === b.cleanerId && me !== b.clientUid ? '' : b.clientUid;
  deniedAt.delete(b.id);
  let d = await fetchBookingDetails(b.id, owner);
  // An urgent booking's address reaches its cleaner a moment after she
  // confirms: the notification server copies it in (copyUrgentAddress). Waited
  // for once per booking per session, and only while the job is ahead — an old
  // one whose copy never came must not hold the whole list up on every load.
  const awaitingCopy = !!b.urgentRequestId && auth.currentUser?.uid === b.cleanerId
    && ['confirmed', 'onway', 'active'].includes(String(b.status)) && !copyWaited.has(b.id);
  if (awaitingCopy) copyWaited.add(b.id);
  for (const wait of [1500, 3000, 6000]) {
    // Closed: there is nothing to wait for.
    if (d.address || d.closedAt || !(deniedAt.has(b.id) || awaitingCopy) || !LIVE_FOR_CLEANER.includes(String(b.status))) break;
    await new Promise((r) => setTimeout(r, wait));
    deniedAt.delete(b.id);
    d = await fetchBookingDetails(b.id, owner);
  }
  return d;
}

export async function withBookingDetails<T extends { id: string; address?: string }>(
  rows: T[],
): Promise<T[]> {
  return Promise.all(rows.map(async (b) => {
    if (b.address) return b;
    const d = await fetchDetailsWhenReadable(b);
    const rid = (b as { urgentRequestId?: string }).urgentRequestId;
    if (d.address || d.closedAt || !rid) return { ...b, ...d };
    // The request's private half is the client's alone (11.11.2026): its
    // cleaner gets the address on the booking, copied in once she confirms.
    const st = String((b as { status?: string }).status);
    if (auth.currentUser?.uid === (b as { cleanerId?: string }).cleanerId) {
      return { ...b, ...d };
    }
    // An urgent booking whose address has not been copied in yet — the copy
    // right after the claim failed, or has not run. Shown from the request's
    // private half, and copied in when the reader is the cleaner.
    const u = await fetchUrgentDetails(rid);
    // The client hands it across once the cleaner has confirmed — a second
    // path beside the notification server's copy, for a push that never came.
    if (u.address && auth.currentUser?.uid === (b as { clientUid?: string }).clientUid && LIVE_FOR_CLEANER.includes(st)) {
      void copyUrgentDetails(b.id, rid);
    }
    return { ...b, ...u, ...Object.fromEntries(Object.entries(d).filter(([, v]) => v)) };
  }));
}

// One attempt per job per session, like the migration above.
const townTried = new Set<string>();

/**
 * Give a waiting job with no town its town, from the address in its private half.
 *
 * Jobs posted before 12.12.2026 from an address the town reader missed — "הרצל
 * 5 חריש, קומה 2, דירה 3" — went on the board with an empty addrCity, so the
 * card showed cleaners neither a town nor a distance, while an urgent request
 * beside it showed both (Ofek, 12.12.2026). The same gap followed the job into
 * the provider's hands: taken off the board, or booked with her directly, it
 * waited for her yes with "—" where the town goes — and the town is all she
 * may see before that yes (Ofek, 12.12.2026). Only the client may write the
 * job, so the client's own screen fills it in, quietly, once. Only a job still
 * waiting (pending, its hour ahead), and only when its address names a town.
 */
export async function healJobTown(b: {
  id: string;
  open?: boolean;
  status?: string;
  addrCity?: string;
  clientUid?: string;
  bookingDate?: string;
  startTime?: string;
}): Promise<boolean> {
  // On the board or in a provider's hands, before her yes. After it she reads
  // the whole address, and a settled job is the client's history.
  if (b.status !== 'pending') return false;
  // A job whose hour has passed is decided by nobody: a read for nothing.
  if (!isBoardJobOfferable(b)) return false;
  if (cityFromAddress(String(b.addrCity || ''), CITY_COORDS)) return false;
  if (!b.clientUid || b.clientUid !== auth.currentUser?.uid) return false;
  if (townTried.has(b.id)) return false;
  townTried.add(b.id);
  try {
    const d = await fetchBookingDetails(b.id);
    const town = cityFromAddress(String(d.address || d.addrStreet || ''), CITY_COORDS);
    // A town from the list only. The reader also accepts a town it does not
    // list, after a house number — and on these old addresses that was "משפחת
    // כהן" or "דלת שמאל", published to every account on a board document
    // (review 12.12.2026). A listed town is also the only one with a distance.
    if (!town || !CITY_COORDS[town]) return false;
    await updateDoc(doc(db, 'bookings', b.id), { addrCity: town });
    return true;
  } catch (err) {
    logError('bookingDetails/healTown', err);
    return false;
  }
}

/**
 * Move a job's private half off the booking, where it should never have been.
 *
 * Bookings posted before the split still carry the street, floor, flat and
 * notes on the parent — which is exactly the exposure — and only the client who
 * owns one (or an admin) may write it. So it heals in two ways: a client's own
 * screen migrates their open jobs when it loads them, and an admin can sweep
 * whatever is left in one go.
 *
 * Idempotent, and it only touches jobs that are actually still on the board:
 * a booking already claimed is readable to its parties alone, so moving it
 * would spend a write to change nothing.
 */
export async function migrateOpenJobDetails(b: {
  id: string;
  open?: boolean;
  address?: string;
  addrStreet?: string;
  addrFloor?: string;
  addrApt?: string;
  notes?: string;
  phone?: string;
  status?: string;
  addrCity?: string;
}): Promise<boolean> {
  // Still on the board: open AND pending. A cancelled unclaimed board job keeps
  // open: true and is settled, so the parent update is refused there — every
  // snapshot wrote the private copy and then failed, forever.
  if (b.open !== true || b.status !== 'pending') return false;
  if (attempted.has(b.id)) return false;
  attempted.add(b.id);
  if (!carriesDetails(b as unknown as Record<string, unknown>)) return false;
  try {
    // Both documents as they are now, written together (24.12.2026, as on the
    // website): the list on screen can be old, and what the private half already
    // holds decides what is moved (lib/detailsMove).
    const ref = doc(db, 'bookings', b.id);
    const privRef = doc(db, 'bookings', b.id, 'private', 'details');
    const moved = await runTransaction(db, async (tx) => {
      const pub = (await tx.get(ref)).data() as Record<string, unknown> | undefined;
      if (!pub || pub.open !== true || pub.status !== 'pending') return false;
      const priv = (await tx.get(privRef)).data() as Record<string, unknown> | undefined;
      const plan = detailsMove(pub, priv);
      if (!plan) return false;
      if (Object.keys(plan.move).length) tx.set(privRef, plan.move, { merge: true });
      // addrCity held a full saved address on jobs posted from a pre-filled form.
      const was = typeof pub.addrCity === 'string' ? pub.addrCity : '';
      const town = cityFromAddress(was, CITY_COORDS) || cityFromAddress(plan.address, CITY_COORDS);
      tx.update(ref, {
        ...(town !== was && (town || plan.address) ? { addrCity: town } : {}),
        ...Object.fromEntries(plan.off.map((k) => [k, deleteField()])),
      });
      return true;
    });
    if (moved) cache.delete(mine(b.id));
    return moved;
  } catch (err) {
    logError('bookingDetails/migrate', err);
    return false;
  }
}
