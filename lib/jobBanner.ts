/**
 * The client's banner on the home screen (Ofek, 23.12.2026): the cleaning that
 * was booked, with "pay" and "rate" on it, which after the job stays until the
 * client did both. And which finished job the rating window opens on by itself.
 *
 * SHARED: byte-identical in the app (lib/jobBanner.ts) and on the website
 * (src/lib/jobBanner.ts). Pure: no Firebase, no React.
 */
import { contactOpen } from './afterJob';
import { didNotHappen } from './bookingAmount';
import { canRateNow, daysFromToday, GONE_NAME, jobOver, minutesPastEnd, minutesPastStart } from './bookingSlot';
import { amountDue, canPayNow, payDone, type PaidFields } from './payWays';

/**
 * THE DAY OF RELEASE (YYYY-MM-DD, Israel). Set it to the day this goes out to
 * clients, before the app and the site are pushed, the same in both products;
 * 24.12.2026 stands here until that day is known.
 *
 * Only jobs from this day on ask to be paid and rated: the clients who are here
 * already are not met with a queue of old ones.
 */
export const SETTLE_FROM = '2026-12-24';
/** …and for this many days after the job. Later it is in the history only, where both still work. */
export const SETTLE_DAYS = 30;
/** How long after the job her payment details are still given, from the history (worker/notify.js keeps the same number). */
export const PAY_DAYS = 90;

export interface BannerFields extends PaidFields {
  seriesId?: unknown;
  recurring?: unknown;
  clientName?: unknown;
}

/** booked: agreed, not begun. over: its hours are over, she closed nothing. finished: she (or the app) closed it. */
export type JobStage = 'booked' | 'onway' | 'active' | 'over' | 'finished';
/** later: greyed, a press says when. now: open. done: settled. */
export type StepState = 'later' | 'now' | 'done';

export interface BannerJob<B> {
  b: B;
  stage: JobStage;
  /** Waiting for the client: the amber card. */
  waits: boolean;
  pay: StepState;
  rate: StepState;
  /** Offer "it did not take place?": its hours are over and she never pressed anything. */
  mayBeNoShow: boolean;
}

function stageOf(b: BannerFields, now: Date): JobStage | null {
  if (b.status === 'done') return 'finished';
  if (b.status !== 'confirmed' && b.status !== 'onway' && b.status !== 'active') return null;
  if (jobOver(b, now)) return 'over';
  return b.status === 'confirmed' ? 'booked' : b.status;
}

/** Is this job still within what the client is asked about? */
export function inSettleWindow(b: BannerFields | null | undefined, now: Date = new Date()): boolean {
  const past = minutesPastEnd(b, now);
  return !!b && past !== null && String(b.bookingDate) >= SETTLE_FROM && past <= SETTLE_DAYS * 1440;
}

/**
 * The client's jobs for the banner, the one to show first at the head.
 *
 * First what is happening now, then what waits for the client (the latest
 * first), then what is booked (the soonest first, one visit of each regular
 * cleaning). Not here: a request nobody approved yet, a cancelled job, one the
 * client said never took place, one whose provider deleted her account. A
 * `replacedBy` on a live job is no reason: an edit cancels the old job in the
 * same write (lib/bookingOrigin), and any other mark hid a real cleaning.
 */
export function bannerJobs<B extends BannerFields>(bookings: readonly B[] | null | undefined, now: Date = new Date()): BannerJob<B>[] {
  const rows: { job: BannerJob<B>; group: 0 | 1 | 2; at: number }[] = [];
  for (const b of bookings ?? []) {
    if (!b || !b.cleanerId || b.clientNoShowAt || b.cleanerName === GONE_NAME) continue;
    const stage = stageOf(b, now);
    const past = minutesPastEnd(b, now);
    if (!stage || past === null) continue;
    const waits = stage === 'over' || stage === 'finished';
    const pay: StepState = payDone(b) ? 'done' : canPayNow(b, now) ? 'now' : 'later';
    const rate: StepState = Number(b.cleanerRating) > 0 ? 'done' : canRateNow(b, now) ? 'now' : 'later';
    if (waits && ((pay === 'done' && rate === 'done') || !inSettleWindow(b, now))) continue;
    const begun = stage !== 'booked' || (minutesPastStart(b, now) ?? -1) >= 0;
    rows.push({
      job: { b, stage, waits, pay, rate, mayBeNoShow: waits && jobOver(b, now) && !b.startedAt && !b.finishedAt && pay !== 'done' && rate !== 'done' },
      group: waits ? 1 : begun ? 0 : 2,
      at: waits ? past : -past,
    });
  }
  rows.sort((x, y) => x.group - y.group || x.at - y.at || String(x.job.b.id ?? '').localeCompare(String(y.job.b.id ?? '')));
  const series = new Set<string>();
  return rows.filter(({ job, group }) => {
    const s = typeof job.b.seriesId === 'string' ? job.b.seriesId : '';
    if (group !== 2 || !s) return true;
    if (series.has(s)) return false;
    series.add(s);
    return true;
  }).map((r) => r.job);
}

/** May "pay" be offered on this booking's own card in the client's bookings? As in the banner, up to PAY_DAYS after it. */
export function payOffered(b: BannerFields | null | undefined, now: Date = new Date()): boolean {
  const day = daysFromToday(b, now);
  return !!b && day !== null && day >= -PAY_DAYS && String(b.bookingDate).trim() >= SETTLE_FROM && b.cleanerName !== GONE_NAME && canPayNow(b, now) && !payDone(b);
}

/**
 * May the provider ask for the payment of this job? Once it is over — closed, or
 * its hours gone by — for as long as the client can still pay it, and while
 * something is left to pay (Ofek, 24.12.2026). Not of a client who deleted the
 * account: the job stays, and nobody is there to read it.
 */
export function askOffered(b: BannerFields | null | undefined, now: Date = new Date()): boolean {
  return payOffered(b, now) && b!.clientName !== GONE_NAME && (b!.status === 'done' || jobOver(b, now)) && amountDue(b) > 0;
}

/**
 * Is something still to be paid on it, so that the two keep each other's phone
 * past the third day (lib/afterJob, 24.12.2026)? The server's stillOwed says the
 * same (test/notify.test.mjs). Not of a cleaning from before SETTLE_FROM: nobody
 * was asked to mark those as paid.
 */
export function stillOwed(b: BannerFields | null | undefined, now: Date = new Date()): boolean {
  const day = daysFromToday(b, now);
  return !!b && day !== null && day >= -PAY_DAYS && String(b.bookingDate).trim() >= SETTLE_FROM && !didNotHappen(b)
    && b.clientName !== GONE_NAME && b.cleanerName !== GONE_NAME && amountDue(b) > 0;
}

/** Is the provider's phone offered to the client on this booking's card? The server gives it on the same terms (worker/notify.js handleContact). */
export function phoneOffered(b: BannerFields | null | undefined, now: Date = new Date()): boolean {
  return !!b && !!b.cleanerId && b.cleanerName !== GONE_NAME && contactOpen(b.status, daysFromToday(b, now), stillOwed(b, now));
}

/**
 * The job the rating window opens on by itself, or null: the latest one over
 * and not rated, from the banner's own window, and not one put off since the
 * app or the page was opened (`later`). Rated from the banner, the history or
 * another device: `cleanerRating` is set, and it is never asked about again.
 */
export function ratePopupJob<B extends BannerFields>(bookings: readonly B[] | null | undefined, later: ReadonlySet<string>, now: Date = new Date()): B | null {
  let best: B | null = null;
  let bestPast = Infinity;
  for (const b of bookings ?? []) {
    if (!b || later.has(String(b.id ?? '')) || !canRateNow(b, now) || !inSettleWindow(b, now)) continue;
    const past = minutesPastEnd(b, now) ?? Infinity;
    // Not in the client's face while she may still be there: three hours after
    // the booked end of a job she has not closed, whatever she pressed. One she
    // forgot to start is still "confirmed" while she cleans, and its rating
    // opened in the middle of it (24.12.2026). The banner offers the rating
    // from the end itself.
    if (b.status !== 'done' && past < 180) continue;
    if (past < bestPast) { best = b; bestPast = past; }
  }
  return best;
}

/**
 * A job the client's phone closes when the provider forgot to (the app, since
 * November 2026). Moved here so it reads Israel's clock and half hours: three
 * hours after its end, within three days, and never a regular cleaning, whose
 * next visit only her own "end" books.
 *
 * Three hours in every state (24.12.2026). One she had not marked as started
 * was closed the minute its hour passed, with her still there: she could no
 * longer finish it herself or ask for more time.
 */
export function closesByItself(b: BannerFields | null | undefined, now: Date = new Date()): boolean {
  if (!b || !b.cleanerId || b.clientNoShowAt || b.seriesId || (b.recurring && b.recurring !== 'once')) return false;
  const past = minutesPastEnd(b, now);
  if (past === null || past >= 3 * 1440) return false;
  return (b.status === 'confirmed' || b.status === 'onway' || b.status === 'active') && past >= 180;
}

/** "today" / "tomorrow" / "yesterday" on Israel's calendar, or null: the date itself is written. */
export function bannerDay(b: BannerFields, now: Date = new Date()): 'today' | 'tomorrow' | 'yesterday' | null {
  const n = daysFromToday(b, now);
  return n === 0 ? 'today' : n === 1 ? 'tomorrow' : n === -1 ? 'yesterday' : null;
}
