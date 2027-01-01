import { startDateOf, endDateOf, bookingHours, requestsOverlap } from './bookingSlot';
import { bookingOrigin } from './bookingOrigin';

/**
 * What claiming, approving and rejecting a booking actually write.
 *
 * Three ways a cleaner ends up with a job, and they used to end differently:
 *
 *   • A client picks a cleaner    -> booking is `pending`, the cleaner approves.
 *   • A client posts urgent work  -> the cleaner takes it, approved at once.
 *   • A client posts a job        -> the same (Ofek, 24.12.2026).
 *
 * Both that she takes herself are asked about first, with everything there is to
 * know about the job on that question; her yes is the approval. For a while a
 * job off the board stopped at `pending` and waited for a second yes: it held
 * her hour and the client's job while nobody had agreed to anything. Builds up
 * to 261 still take a board job that way, so what serves a job held like that
 * (rejectionReleasesToBoard, pendingSlotMissed, occupiesCleanerTime) stays.
 *
 * The decisions live here, with no I/O, because the callers are a 3,000-line
 * screen and a chat screen and neither can be tested. See lib/resolveRole.ts and
 * lib/verifyRule.ts — same reasoning.
 */

export interface ClaimableBooking {
  id?: string;
  status?: string;
  hours?: number;
  /** YYYY-MM-DD */
  bookingDate?: string;
  /** HH:mm */
  startTime?: string;
  open?: boolean;
  origin?: string;
  clientUid?: string;
  cleanerId?: string;
}

/**
 * The write that takes an open job off the board: hers, and approved.
 */
export interface ClaimWrite {
  cleanerId: string;
  cleanerName: string;
  open: boolean;
  status: string;
  busyFrom?: string;
  busyUntil?: string;
}

export function claimUpdate(cleanerId: string, cleanerName: string, b?: ClaimableBooking): ClaimWrite {
  const base: ClaimWrite = { cleanerId, cleanerName, open: false, status: 'confirmed' };
  // A job posted to the board is written with no busyFrom/busyUntil, and those
  // are the only fields toSlots publishes to `busySlots`. So a cleaner with a
  // board job still showed a green "available now" dot to every client in both
  // products, and isAvailableNow ranked them as free. The window is knowable at
  // claim time; write it then.
  Object.assign(base, busyFieldsOf(b));
  return base;
}

/**
 * The window a booking occupies, as the ISO strings `busySlots` stores.
 *
 * Delegates to lib/bookingSlot rather than parsing again. The first version
 * re-implemented the parse and re-introduced a bug that module had already
 * fixed and already tests: it compared back only the hour and the day, so
 * `2026-13-05` rolled into January 2027 and blocked an hour four months later,
 * and `0026-01-15` blocked one in 1926. startDateOf compares back all five
 * fields precisely because "month 13 and day 32 roll over the same silent way".
 *
 * Null when the instant cannot be read — a guessed window would block hours the
 * cleaner never agreed to.
 */
export function busyWindowOf(b: ClaimableBooking | null | undefined): { from: string; until: string } | null {
  if (!b) return null;
  const from = startDateOf(b);
  const until = endDateOf(b);
  // Either one unreadable: toISOString throws on it, and took the whole screen.
  if (!from || !until || isNaN(from.getTime()) || isNaN(until.getTime())) return null;
  return { from: from.toISOString(), until: until.toISOString() };
}

/**
 * The same window as busyWindowOf, under the field names a booking document
 * actually stores.
 *
 * busyWindowOf returns `{ from, until }` because that is the shape busySlots
 * holds. Spreading it straight into a booking write — which the website's
 * urgent claim did, under a comment describing this very bug as fixed — writes
 * `from` and `until`, which nothing reads: toSlots filters on
 * `busyFrom && busyUntil`, so the booking was dropped from busySlots exactly as
 * before. The cleaner kept her green "available now" dot through the whole job
 * and the order form let a second client book the same hour.
 *
 * Spread this into a booking write. Never spread busyWindowOf.
 */
export function busyFieldsOf(
  b: ClaimableBooking | null | undefined,
): { busyFrom: string; busyUntil: string } | Record<string, never> {
  const win = busyWindowOf(b);
  return win ? { busyFrom: win.from, busyUntil: win.until } : {};
}

// only for builds up to 261 (a claimed board job left waiting).
/**
 * A booking waiting on me whose start time has already gone by.
 *
 * Nothing else closes these. Every existing sweep filters on
 * ['confirmed','active','onway'], so a job claimed off the board and never
 * approved sat off the board, invisible to other cleaners, uncancelled and
 * unreviewed, for good. That was not a problem before, because claiming used to
 * write `confirmed` and the sweeps caught it.
 */
export function pendingSlotMissed(
  b: ClaimableBooking,
  myUid: string,
  now: Date = new Date(),
): boolean {
  // Only a job this cleaner actively TOOK, and only one that lapsed recently.
  //
  // The first version used awaitsMyApproval, which matches any pending booking
  // assigned to me — including a direct request from a client the cleaner never
  // opened. Opening the app then cancelled every such request going back
  // months, and each of those clients got the full-screen "your cleaner
  // cancelled your booking" dialog, months late, for something that had been
  // quietly dead the whole time. A request the client sent is theirs to
  // withdraw; only what the cleaner claimed is the cleaner's to abandon.
  //
  // The window keeps it from reaching back into history the first time a
  // long-absent cleaner opens the app.
  // `pending` explicitly. occupiesCleanerTime is also true for confirmed,
  // active and on-the-way jobs, so without this the sweep cancelled CONFIRMED
  // work whose slot had passed — jobs that very likely happened.
  if (b?.status !== 'pending') return false;
  if (!occupiesCleanerTime(b) || b.cleanerId !== myUid) return false;
  if (!slotHasPassed(b, now)) return false;
  const start = startDateOf(b);
  return start !== null && now.getTime() - start.getTime() <= MISSED_CLAIM_WINDOW_MS;
}

/** How far back the missed-claim sweep reaches. Older than this is history. */
export const MISSED_CLAIM_WINDOW_MS = 30 * 24 * 60 * 60 * 1000;

/**
 * The write that turns a rejection into the right outcome.
 *
 * A job the client posted to the board belongs to the client, not to whoever
 * happened to claim it — cancelling it because one cleaner changed their mind
 * would destroy the client's request and they would have to post it again.
 * It goes back on the board instead, exactly as it was.
 *
 * A booking addressed to this cleaner specifically has nowhere to go back to,
 * so a rejection is a cancellation.
 */
export function rejectionUpdate(b: ClaimableBooking, now: Date = new Date()) {
  if (rejectionReleasesToBoard(b, now)) {
    return {
      open: true,
      cleanerId: '',
      cleanerName: '',
      status: 'pending',
      releasedAt: now.toISOString(),
      // Cleared with the claim. A probe showed the released document keeping the
      // window the claim wrote, so a job back on the board still carried a busy
      // slot naming hours no one is working — and whoever next derives busySlots
      // from it publishes that.
      busyFrom: '',
      busyUntil: '',
    };
  }
  return {
    status: 'cancelled',
    cancelledBy: 'cleaner',
    cancelledAt: now.toISOString(),
    // What it was when she called it off. `pending` means she never said yes:
    // a rejection, and the client is told that — not that a cleaning they had
    // was cancelled (declinedByCleaner).
    cancelledFrom: String(b?.status ?? ''),
  };
}

/**
 * Did the cleaner turn this booking down without ever approving it?
 *
 * Both end as `cancelled` by the cleaner, and the client was told the same
 * thing for both: "your booking was cancelled". For a request nobody had
 * agreed to that is the wrong word — nothing was cancelled, it was declined.
 *
 * Only what the cancelling write recorded counts. A booking called off by a
 * build older than `cancelledFrom` has no such record, and reads as cancelled,
 * as it always did.
 */
export function declinedByCleaner(
  b: { status?: string; cancelledBy?: string; cancelledFrom?: string } | null | undefined,
): boolean {
  return b?.status === 'cancelled' && b?.cancelledBy === 'cleaner' && b?.cancelledFrom === 'pending';
}

// only for builds up to 261: nobody holds a board job unapproved any more.
/**
 * Does rejecting this booking put it back on the board rather than end it?
 *
 * A board job, still awaiting this decision. Both halves matter: releasing a
 * job that is done, cancelled or under way would turn a settled record back
 * into a live advert, and the Firestore rules refuse that outright.
 *
 * The slot having passed used to end it instead, on the reasoning that
 * yesterday's cleaning would sit on every cleaner's board forever because
 * nothing filtered it out. Two things make that wrong now. isBoardJobOfferable
 * does filter it, in both products, and has a test saying so. And the rules
 * never permitted the alternative: cleanerIsNotDestroyingABoardJob refuses a
 * cancellation of a claimed board job by anyone but the client, so every write
 * this branch produced was permission-denied — swallowed by the sweep's catch,
 * and shown as a bare "insufficient permissions" everywhere else. The job stayed
 * claimed, off the board, holding the cleaner's hour, exactly as before.
 *
 * So it goes back to the client either way. The client owns the request; a
 * cleaner walking away, late or not, does not get to end it.
 */
export function rejectionReleasesToBoard(b: ClaimableBooking | null | undefined, _now: Date = new Date()): boolean {
  if (bookingOrigin(b) !== 'open') return false;
  return b?.status === 'pending';
}

/**
 * Has the booked start time already gone by? Unreadable times count as not passed.
 *
 * Same parser as busyWindowOf, deliberately. These two used to read the same
 * date differently — `Date.parse` accepts `2026-02-30` as 2 March and `24:00`
 * as the next midnight, while the other rejected both — so one function called
 * a booking unreadable and the other gave it a real instant. A job whose date
 * was nonsense then wrote no busy window AND refused to go back on the board.
 */
function slotHasPassed(b: ClaimableBooking, now: Date): boolean {
  const start = startDateOf(b);
  return start !== null && start.getTime() <= now.getTime();
}

/**
 * Is this booking waiting for THIS cleaner to say yes or no?
 *
 * What the approve/reject bar keys off. Deliberately strict: assigned to me,
 * still pending, and no longer on the board — a job still open is one anybody
 * can claim, and showing an approve button for it would be a lie.
 */
export function awaitsMyApproval(
  b: ClaimableBooking,
  myUid: string,
  now: Date = new Date(),
): boolean {
  if (!b || !myUid) return false;
  if (b.status !== 'pending') return false;
  if (b.open === true) return false;
  if (b.cleanerId !== myUid) return false;
  // Not once the hour has gone. Every screen offered to approve a booking days
  // after its slot, and approving it did real harm: the client's app closes a
  // confirmed job whose end has passed as done, and sends the client to a
  // mandatory review of a cleaning that never happened.
  return !slotHasPassed(b, now);
}

/**
 * A booking sent to this cleaner that she never answered, whose hour has gone.
 *
 * The other half of pendingSlotMissed, which covers only what a cleaner took —
 * a board or urgent claim. A booking a client addressed to her directly, or the
 * next visit of a recurring job, stayed pending for ever: offered for approval
 * on every screen, and counted by the client's clash check as a live booking at
 * that hour. It ends as `expired`, quietly — nobody cancelled it, so nobody is
 * told they were cancelled on.
 */
export function pendingSlotExpired(
  b: ClaimableBooking,
  myUid: string,
  now: Date = new Date(),
): boolean {
  if (!b || !myUid) return false;
  if (b.status !== 'pending' || b.open === true || b.cleanerId !== myUid) return false;
  // What she claimed has its own sweep, which releases or cancels it.
  if (occupiesCleanerTime(b)) return false;
  return slotHasPassed(b, now);
}

/** The write that retires such a booking. */
export function expiryUpdate(now: Date = new Date()) {
  return { status: 'expired', expiredAt: now.toISOString() };
}

/** Statuses where the cleaner has said yes and is expected somewhere. */
const COMMITTED = ['confirmed', 'active', 'onway'];

/**
 * Does this booking hold the cleaner's time?
 *
 * Not the same question as "is it confirmed". A job a build up to 261 claimed off
 * the board is `pending` until they approve it — but they claimed it, it is off the
 * board, and nobody else can take it, so it holds their hour just as firmly as
 * a confirmed one. Leaving it out is what let the board keep offering them
 * overlapping work, and what would have let them approve a second job at the
 * same time without a word of warning.
 *
 * A booking a CLIENT sent that this cleaner has not accepted is deliberately
 * not counted: they may still reject it, and blocking their calendar on
 * somebody else's request would let anyone freeze a cleaner's day by sending
 * bookings they never answer.
 */
export function occupiesCleanerTime(b: ClaimableBooking | null | undefined): boolean {
  if (!b) return false;
  if (COMMITTED.includes(String(b.status))) return true;
  // A claimed board job OR a claimed urgent job. Both are off the board with
  // this cleaner's name on them and nobody else can take either — the argument
  // is identical, and leaving urgent out left that route double-bookable.
  // `open === true` means still on the board — anybody's to take, nobody's
  // commitment.
  //
  // `bookingOrigin`, not `b.origin`. Read as a raw field, a document with no
  // origin at all answered `undefined !== 'direct'` — "the cleaner claimed
  // this" — while bookingOrigin, in the same repo, answers 'direct' for the
  // same document. The two disagreed, and the app's recurring writer produces
  // exactly that document.
  //
  // Both halves of the rule inverted on it: an unanswered request a client sent
  // was published into busySlots, freezing an hour the cleaner never agreed to,
  // and the missed-claim sweep cancelled it and told the client their cleaner
  // had cancelled — which is the regression pendingSlotMissed was written to
  // stop. Meanwhile the board jobs the sweep exists for are refused by the
  // rules. One question, one answer.
  //
  // The cost: a booking written before `origin` existed, claimed off the board,
  // now reads as 'direct' and stops holding its hour. Those are historical
  // documents whose slots are long past, and the alternative — the raw field —
  // freezes live calendars and cancels live requests today.
  return b.status === 'pending'
    && bookingOrigin(b) !== 'direct'
    && b.open !== true
    && !!b.cleanerId;
}

/**
 * The requests of other clients that `job`, once it is hers, turns down: sent to
 * her, not answered, over the same hours. They do not stop her from taking it
 * (Ofek, 24.12.2026) — she is told of them before she does, and the notification
 * server answers them after (worker/notify.js declineClashing). One of the same
 * client's is answered quietly, so nothing is said of it.
 */
export function requestsItDeclines<T extends ClaimableBooking>(job: ClaimableBooking & { dateStr?: string }, hers: T[], now: Date = new Date()): T[] {
  const at = (b: ClaimableBooking & { dateStr?: string }) => ({ date: String(b.bookingDate || b.dateStr || ''), startTime: b.startTime, hours: b.hours });
  const want = at(job);
  if (!want.date) return [];
  return hers.filter((b) => b?.status === 'pending' && b.open !== true && b.id !== job.id && !!b.clientUid && b.clientUid !== job.clientUid
    && !occupiesCleanerTime(b) && !slotHasPassed(b, now) && requestsOverlap(want, at(b)));
}

/**
 * Is this board job still worth offering?
 *
 * Neither board filtered on time, which was survivable while claiming a job
 * confirmed it outright. It stopped being survivable when claiming started
 * leaving the job pending and a sweep started closing lapsed claims: a cleaner
 * tapped yesterday's 09:00 job, was told "you took it — approve at the bottom
 * of the chat", and the sweep cancelled it on the very next snapshot. The
 * approve bar vanished in front of them and the client was told their cleaner
 * had cancelled, for a job that was never live.
 */
export function isBoardJobOfferable(
  b: ClaimableBooking | null | undefined,
  now: Date = new Date(),
): boolean {
  if (!b) return false;
  // An unreadable date is not a reason to hide work from the board; it is our
  // bug, and the claim simply writes no busy window for it.
  const start = startDateOf(b);
  return start === null || start.getTime() > now.getTime();
}

/**
 * A busy slot as published on the cleaner's user document.
 *
 * Carries BOTH shapes on purpose, for one release.
 *
 * `from`/`until` are ISO instants built from whoever wrote them, in THEIR local
 * timezone, and compared by whoever reads them, in THEIRS. Same offset on both
 * sides — every Israeli client and every Israeli cleaner — and the taint
 * cancels out. Different offsets and the two windows drift apart by exactly the
 * difference, so once it reaches the length of the job they stop overlapping at
 * all and the order form reports a busy cleaner as free. Two clients, one hour,
 * no warning to either.
 *
 * `date`/`s`/`e` — a wall-clock date and minutes from midnight — carry no
 * timezone to get wrong, and are the same fields bookingBusyWindow and
 * windowsOverlap already speak. Readers prefer them and fall back to the
 * instants, so a document written by an older client is still understood. The
 * instants stop being written once app adoption is high enough; until then
 * dropping them would make an old client see a busy cleaner as free, which is
 * the very failure being fixed.
 */
export function busySlotOf(b: ClaimableBooking | null | undefined):
  { date: string; s: number; e: number; from: string; until: string } | null {
  const win = busyWindowOf(b);
  const wall = bookingWallWindow(b);
  if (!win || !wall) return null;
  return { ...wall, from: win.from, until: win.until };
}

/** How many unanswered requests of one client hold hours in a provider's calendar at a time. */
export const HELD_PER_CLIENT = 3;

/**
 * The requests waiting for a provider whose hours are published as taken
 * (`pendingSlots`), in the order given.
 *
 * All of them were, and one client could send dozens, each on another day: the
 * provider read as busy for weeks to everybody else (24.12.2026). Now the first
 * HELD_PER_CLIENT of each client hold their hours, by when they were sent; the
 * rest are in her list as before, and her answer to one lets the next one in.
 * The visits of one regular cleaning count as one. What is not the client's
 * asking is not counted: a job she took herself, the next visit her own
 * finished job opened (`-next`), and an hour that has gone by.
 *
 * Only for what is published — never for the list she sees. The notification
 * server counts the same way when a request arrives (worker/notify.js
 * requestHolds), with the same number.
 */
export function heldRequests<T extends ClaimableBooking & { createdAt?: unknown; seriesId?: unknown }>(
  pending: T[],
  now: Date = new Date(),
): T[] {
  const asked = new Map<string, Set<unknown>>();
  const held = new Set<T>();
  for (const b of [...pending].sort((x, y) => String(x.createdAt ?? '').localeCompare(String(y.createdAt ?? '')))) {
    if (b.clientUid && !occupiesCleanerTime(b) && !String(b.id ?? '').endsWith('-next') && !slotHasPassed(b, now)) {
      const his = asked.get(b.clientUid) ?? new Set();
      asked.set(b.clientUid, his.add(b.seriesId || b));
      if (his.size > HELD_PER_CLIENT) { his.delete(b.seriesId || b); continue; }
    }
    held.add(b);
  }
  return pending.filter((b) => held.has(b));
}

/**
 * The window a booking occupies as wall-clock minutes, with no timezone in it.
 *
 * The same derivation both products already had locally under two different
 * names and two different defaults for a missing length.
 */
export function bookingWallWindow(b: ClaimableBooking | null | undefined):
  { date: string; s: number; e: number } | null {
  const date = String(b?.bookingDate || (b as any)?.dateStr || '').trim();
  const time = String(b?.startTime || '').trim();
  if (!date || !/^\d{1,2}:\d{2}$/.test(time)) return null;
  // startDateOf refuses a date that only looks valid (2026-13-05, 2026-02-30),
  // and this must refuse exactly the same ones or the two disagree about which
  // bookings have a window at all.
  if (!b || !startDateOf(b)) return null;
  const [h, m] = time.split(':').map(Number);
  const s = h * 60 + m;
  return { date, s, e: s + bookingHours(b) * 60 };
}
