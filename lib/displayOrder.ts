/**
 * Display order for the two lists a person actually browses: the providers a
 * client sees, and the jobs a provider sees.
 *
 * PROVIDERS (decision 17, 24.12.2026): everyone changes place at every entry.
 * Whoever reaches the client's place comes first, shuffled among themselves, and
 * then whoever does not. Rating, level and distance are written on the card and
 * do not decide a place: by them the same people were at the top forever, and
 * one who joined yesterday at the bottom.
 *
 * An ENTRY is the page or the app being opened, or come back to after half an
 * hour away. Moving between screens, filtering, searching, live updates and the
 * minute clock are the same entry, and nothing moves under a finger in it: the
 * shuffle is a pure function of the id and of one seed, and what else decides a
 * place (her switch, whether she reaches him, where he is) stays as it was
 * first known.
 *
 * JOBS (compareJobs): urgent, today, near, and the same shuffle inside.
 *
 * Byte-identical to the other product's copy; the two products show
 * the same people the same way.
 */

/** Away this long (the tab hidden, the app in the background) is a new entry. */
export const ENTRY_AFTER_MS = 30 * 60_000;
/** How long the first list waits to know where the client is. */
export const PLACE_WAIT_MS = 2500;
/** A provider first seen this long after the entry's first list waits at the end of her group. */
const LATE_MS = 10_000;

/** Jobs within this many km of each other count as equally near. */
export const DISTANCE_BAND_KM = 5;

type OrderPlace = { lat: number; lng: number };

const newSeed = () => Math.random().toString(36).slice(2);
let seed = newSeed();
let entry = 1;
let place: OrderPlace | null | undefined;
let listedAt = 0;
const seen = new Map<string, { off: boolean; late: boolean }>();
const reached = new Map<string, boolean>();

/** A new entry: a new order, and everything it holds is known afresh. */
export function newEntry(): void {
  seed = newSeed();
  entry += 1;
  place = undefined;
  listedAt = 0;
  seen.clear();
  reached.clear();
}
/** Which entry this is: a list kept in a memo is made anew with it. */
export const entryId = (): number => entry;

/** Where the client is, for the order alone: undefined not known yet, null no place. */
export const orderPlace = (): OrderPlace | null | undefined => place;
/** The first answer stays for the entry; a more exact one later moves the map and the distances only. */
export function fixPlace(p: OrderPlace | null): void {
  if (place === undefined) place = p;
}
/** The client's own act: the location button. */
export function movePlace(p: OrderPlace): void {
  place = p;
}

/**
 * Her switch as it was when she was first seen in this entry: turned off or on
 * meanwhile, her dot and her button change at once and her place at the next
 * entry. `late`: she arrived when the list was already being read.
 */
export function holdOff(id: string, off: boolean, now: number = Date.now()): { off: boolean; late: boolean } {
  let x = seen.get(id);
  if (!x) {
    if (!listedAt) listedAt = now;
    x = { off, late: now - listedAt > LATE_MS };
    seen.set(id, x);
  }
  return x;
}

/** Whether she reaches that place, as first worked out: her street found a moment later does not move her. */
export function holdReach(id: string, at: OrderPlace, reaches: () => boolean): boolean {
  const key = `${id}|${at.lat},${at.lng}`;
  let x = reached.get(key);
  if (x === undefined) reached.set(key, x = reaches());
  return x;
}

/**
 * A stable pseudo-random rank in [0,1) for an id, fixed for this entry.
 *
 * FNV-1a with the seed first and a last mix (24.12.2026): with the id first and
 * no mix, some ids were first a third as often as others. Deliberately NOT
 * `sort(() => Math.random() - 0.5)`: that is both biased (it is not a uniform
 * shuffle) and unstable (it gives a different answer for the same pair on the
 * same pass, which no comparator may do).
 */
export function rotationRank(id: string): number {
  const s = `${seed}:${id}`;
  let h = 2166136261;
  for (let i = 0; i < s.length; i += 1) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

/** Which distance bucket a job falls in. No distance sorts last. */
export function distanceBand(km: number | null | undefined): number {
  if (km == null || !Number.isFinite(km)) return Number.MAX_SAFE_INTEGER;
  return Math.floor(km / DISTANCE_BAND_KM);
}

export interface OrderableCleaner {
  id: string;
  /** Free in the very hours another provider called off on this client, near him. */
  rescue?: boolean;
  /** The searched text is her own name or town, not only a place she travels to. */
  textHit?: boolean;
  /** A day is chosen, and she never set her hours. */
  noHours?: boolean;
  /** Her "available" switch is off (holdOff), and no other day is chosen: she is ordered for another day alone. */
  off?: boolean;
  /** She travels to where the client is. Absent, or no place known: she does. */
  reaches?: boolean;
  /** She came in while the list was being read (holdOff). */
  late?: boolean;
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

/** Whoever has it, first. */
const first = (a: boolean, b: boolean) => Number(b) - Number(a);

/**
 * The order of the providers, one function for both products. A provider in the
 * middle of a job keeps her place: she can be booked for later.
 */
export function compareCleaners(a: OrderableCleaner, b: OrderableCleaner): number {
  return first(!!a.rescue, !!b.rescue)
    || first(!!a.textHit, !!b.textHit)
    || first(!a.noHours, !b.noHours)
    || first(!a.off, !b.off)
    || first(a.reaches !== false, b.reaches !== false)
    // Paid top places go here (decision 17, later). Nothing is built.
    || first(!a.late, !b.late)
    || rotationRank(a.id) - rotationRank(b.id);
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
 * moment was "available" on the web and "busy" in the app.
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
