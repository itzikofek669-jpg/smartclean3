/**
 * Display order for the two lists a person actually browses: the cleaners a
 * client sees, and the jobs a cleaner sees.
 *
 * Both used to be fully deterministic, and that is a problem the sort itself
 * creates. The nearest cleaner was #1 for a given client on every visit forever,
 * and a cleaner who joined yesterday with no ratings sat at the bottom with no
 * way to ever climb — the order decided who got work, and it never moved.
 *
 * So the ranking keeps every distinction a person can actually perceive —
 * available before unavailable, near before far, well-rated before poorly rated
 * — and rotates only *within* a group where those are equal. A client still gets
 * a sensible list; nobody is pinned to the bottom of it.
 *
 * The rotation is stable for the whole visit. It is a pure function of the id
 * and one seed drawn at startup, not a shuffle, so re-renders, filtering,
 * searching and live Firestore updates all leave the order exactly where it
 * was — cards never move under a finger mid-scroll. Reopening the app or
 * reloading the page draws a new seed and a new order.
 *
 * Byte-identical to the other product's copy; the two products show
 * the same people the same way.
 */

import { cleanerLevel, levelRank } from './retention';

/** Drawn once when the product starts — an app launch, or a page load. */
const SESSION_SEED = Math.random().toString(36).slice(2);

/** Cleaners within this many km of each other count as equally near. */
export const DISTANCE_BAND_KM = 5;

/** Ratings within this much of each other count as equally good. */
export const RATING_BAND = 0.5;

/**
 * A stable pseudo-random rank in [0,1) for an id, fixed for this visit.
 *
 * FNV-1a: cheap, no dependency, and well spread for short strings — which
 * matters, because a weak hash would leave the same ids adjacent every time and
 * defeat the whole point. Deliberately NOT `sort(() => Math.random() - 0.5)`:
 * that is both biased (it is not a uniform shuffle) and unstable (it gives a
 * different answer for the same pair on the same pass, which no comparator may
 * do).
 */
export function rotationRank(id: string): number {
  const s = `${id}:${SESSION_SEED}`;
  let h = 2166136261;
  for (let i = 0; i < s.length; i += 1) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 4294967296;
}

/** Which distance bucket a job/cleaner falls in. No distance sorts last. */
export function distanceBand(km: number | null | undefined): number {
  if (km == null || !Number.isFinite(km)) return Number.MAX_SAFE_INTEGER;
  return Math.floor(km / DISTANCE_BAND_KM);
}

/** Which rating bucket. Higher is better, so callers compare b - a. */
export function ratingBand(rating: number | null | undefined): number {
  return Math.floor((Number(rating) || 0) / RATING_BAND);
}

export interface OrderableCleaner {
  id: string;
  /** Absent counts as available — every profile predating the flag travelled. */
  available?: boolean;
  rating?: number;
  /** Reviews from jobs done through the app. */
  reviewCount?: number;
  /** Her level, as the notify server wrote it (lib/retention cleanerLevel). */
  level?: unknown;
  distKm?: number | null;
}

export interface OrderableJob {
  id: string;
  distKm?: number | null;
  /** An invented job the board adds in demo mode, for testing coverage. */
  demo?: boolean;
  /** An urgent broadcast: it expires within the hour if nobody takes it. */
  urgent?: boolean;
  /** Starts today, by the device's calendar. */
  today?: boolean;
}

/**
 * Availability, then distance band, then rating band, then level, then rotation.
 *
 * Level (18.11.2026): among cleaners equally near and equally rated, gold
 * before silver before none — the level is earned only by jobs done through
 * the app (lib/retention cleanerLevel), and this is what it is worth to her.
 * It comes after rating, so it never lifts anyone over a better-rated cleaner,
 * and a newcomer still rotates with everyone else of her band.
 *
 * This exact order is what the web and the app now share. They used to disagree
 * outright — the web sorted on distance alone and the app on rating alone, so
 * the same client saw two different lists depending on which one they opened.
 */
export function compareCleaners(a: OrderableCleaner, b: OrderableCleaner): number {
  const byAvailable = Number(b.available !== false) - Number(a.available !== false);
  if (byAvailable) return byAvailable;
  const byDistance = distanceBand(a.distKm) - distanceBand(b.distKm);
  if (byDistance) return byDistance;
  const byRating = ratingBand(b.rating) - ratingBand(a.rating);
  if (byRating) return byRating;
  const byLevel = levelRank(cleanerLevel(b)) - levelRank(cleanerLevel(a));
  if (byLevel) return byLevel;
  return rotationRank(a.id) - rotationRank(b.id);
}

/**
 * Real work first, then urgent, then today, then distance band, then rotation.
 *
 * Real before demo, whatever the distance. The boards used to pad a quiet area
 * with invented jobs even with demo mode off, and ranked them against real
 * posts on distance and rotation alone. A job a client had just posted landed
 * somewhere among them, and a cleaner looking for it scrolled past cards that
 * do not exist without ever reaching it. They appear only in demo mode now,
 * and still always below the real work.
 *
 * Urgent, then today, before the rest (9.12.2026). An urgent request is gone
 * within the hour if nobody takes it, and a job for today has to be seen this
 * morning, not after a scroll past next week's. A job for later is not
 * harmed by waiting one more glance. Distance and rotation still order each
 * of those groups, so the top of the board is not the same card all day.
 *
 * Newest-first used to break the tie, which meant a job that went unclaimed for
 * a day sank under every later post and stayed there. Every job in the band is
 * live (open and pending; urgent ones expire on their own), so there is nothing
 * to gain by ranking them against each other on age.
 */
export function compareJobs(a: OrderableJob, b: OrderableJob): number {
  const byReal = Number(!!a.demo) - Number(!!b.demo);
  if (byReal) return byReal;
  const byUrgent = Number(!!b.urgent) - Number(!!a.urgent);
  if (byUrgent) return byUrgent;
  const byToday = Number(!!b.today) - Number(!!a.today);
  if (byToday) return byToday;
  const byDistance = distanceBand(a.distKm) - distanceBand(b.distKm);
  if (byDistance) return byDistance;
  return rotationRank(a.id) - rotationRank(b.id);
}

/** A window a cleaner is already booked for, as published on their user doc. */
export interface BusySlot {
  from?: string;
  until?: string;
}

/** What deciding availability needs about a cleaner document, and nothing more. */
export interface AvailabilityInput {
  /** Absent counts as available — every profile predating the flag was listed. */
  available?: boolean;
  /** Accepted work the cleaner publishes on their own document. */
  busySlots?: BusySlot[] | null;
}

/**
 * Is this cleaner bookable right now?
 *
 * This existed twice and the two copies disagreed. The app subtracted the
 * cleaner's `busySlots` — a cleaner in the middle of a job showed as busy — and
 * the website read the `available` flag alone, so the same cleaner at the same
 * moment was "available" on the web and "busy" in the app. Worse, the flag also
 * feeds `compareCleaners`, whose whole contract is that both products rank the
 * same people the same way; the ordering silently diverged with it.
 *
 * It is the recurring shape of every bug in this codebase: a decision taken in
 * two places instead of one. So it is a pure function, shared, and tested.
 *
 * The manual flag wins when it says no — a cleaner who switched themselves off
 * is off, whatever their calendar says. Otherwise an overlapping accepted
 * booking makes them busy. Unparseable slots are skipped rather than treated as
 * busy: a malformed timestamp is our bug, and it must not take a working
 * cleaner off the market.
 */
export function isAvailableNow(cleaner: AvailabilityInput, now: Date = new Date()): boolean {
  if (cleaner?.available === false) return false;
  const slots = Array.isArray(cleaner?.busySlots) ? cleaner.busySlots : [];
  const t = now.getTime();
  for (const s of slots) {
    const from = Date.parse(String(s?.from ?? ''));
    const until = Date.parse(String(s?.until ?? ''));
    if (Number.isNaN(from) || Number.isNaN(until)) continue;
    if (from <= t && t < until) return false;
  }
  return true;
}

/**
 * When the job she is in the middle of ends — back-to-back jobs as one — for
 * "busy until" on her card (Ofek, 17.12.2026). Israel wall-clock "HH:MM", or
 * null when she is not in the middle of one.
 */
export function busyUntilNow(cleaner: AvailabilityInput, now: Date = new Date()): string | null {
  const slots = (Array.isArray(cleaner?.busySlots) ? cleaner.busySlots : [])
    .map((x) => ({ from: Date.parse(String(x?.from ?? '')), until: Date.parse(String(x?.until ?? '')) }))
    .filter((x) => !Number.isNaN(x.from) && !Number.isNaN(x.until) && x.until > x.from);
  const t = now.getTime();
  let end = -1;
  for (const x of slots) if (x.from <= t && t < x.until) end = Math.max(end, x.until);
  if (end < 0) return null;
  for (let grew = true; grew;) {
    grew = false;
    for (const x of slots) if (x.from <= end && x.until > end) { end = x.until; grew = true; }
  }
  try {
    return new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Jerusalem', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(end));
  } catch {
    return null;
  }
}
