import { busyWindowsOn, offersKinds, worksAt } from './cleanerTraits';
import { ringsNow } from './quietHours';
import { hourOfTime } from './urgentRequest';

/**
 * Whom does an urgent request reach? One answer for the push and for the app's
 * full-screen window (Ofek, 22.12.2026): "only those within the range they set,
 * and not already at work at that hour".
 *
 * The same file in the app and on the website, and the notify server holds the
 * same line again (worker/notify.js, `urgent`) for the builds already on phones.
 */
export interface UrgentSlot {
  /** YYYY-MM-DD */
  dateStr: string;
  /** HH:MM */
  startTime: string;
  hours: number;
  maxPrice: number;
  /** The kinds of cleaning asked for: a list, or as the request is stored ("א + ב"). */
  services: unknown;
}

/** What is read off her public profile. */
export interface ReachProfile {
  blocked?: unknown;
  maxDistance?: unknown;
  price?: unknown;
  types?: unknown;
  services?: unknown;
  busySlots?: unknown;
  availability?: unknown;
  availabilitySet?: unknown;
  pushOffHours?: unknown;
}

/** How far a provider who never said travels, in km: what the forms and both boards take. */
export const DEFAULT_MAX_KM = 30;

/** As every reader of a booking takes one with no length (lib/bookingSlot). */
const hoursOf = (h: unknown): number => (Number(h) > 0 ? Number(h) : 2);

/**
 * Is she already at work for any part of the slot? From the hours she publishes
 * (`busySlots`): the jobs she holds, and the hours she blocked in her diary. A
 * job from the evening before that runs past midnight counts, and so does one
 * the next morning when the slot itself runs past it (busyWindowsOn).
 */
export function busyAt(busySlots: unknown, slot: Pick<UrgentSlot, 'dateStr' | 'startTime' | 'hours'>): boolean {
  const start = hourOfTime(slot.startTime);
  if (!Number.isFinite(start)) return false;
  const s0 = Math.round(start * 60);
  const e0 = s0 + hoursOf(slot.hours) * 60;
  return busyWindowsOn(busySlots, slot.dateStr).some((w) => s0 < w.e && e0 > w.s);
}

/**
 *   'ring'  — alert her.
 *   'board' — it suits her, but not her working hours, then or now, or she did
 *             not mark a kind of cleaning it asks for (Ofek, 31.12.2026): it
 *             waits on her board and her phone stays quiet.
 *   'no'    — out of her range, above the client's price, at work at that hour,
 *             or blocked by the admin.
 *
 * `km` is how far the job is from her. Null when either place is not known.
 * The job's: then nobody can be said to be in range of it, and nobody is rung
 * (it used to ring everyone in the country). Or hers: nothing on her profile
 * places her — no saved position, no town the table lists — and the middle of
 * her region, where the map puts her, is a guess; she is not rung by it, and
 * her home screen asks her for her address (Ofek, 22.12.2026).
 */
export function urgentReach(
  her: ReachProfile | null | undefined,
  km: number | null,
  slot: UrgentSlot,
  now: Date = new Date(),
): 'ring' | 'board' | 'no' {
  if (!her || her.blocked === true) return 'no';
  const maxKm = Number(her.maxDistance) > 0 ? Number(her.maxDistance) : DEFAULT_MAX_KM;
  if (km === null || !(km <= maxKm)) return 'no';
  const price = Number(her.price) || 0;
  if (price > 0 && slot.maxPrice > 0 && price > slot.maxPrice) return 'no';
  if (busyAt(her.busySlots, slot)) return 'no';
  if (!offersKinds(her, slot.services)) return 'board';
  const [y, m, d] = slot.dateStr.split('-').map(Number);
  const day = new Date(y, (m || 1) - 1, d || 1).getDay();
  // A day or an hour she does not work, and while her phone is to be quiet: off duty
  // right now, unless she allowed alerts then, and at night and on Shabbat but in hours
  // she set herself (5.11 and 29.11.2026, 2.1.2027).
  if (!worksAt(her.availability, day, hourOfTime(slot.startTime), hoursOf(slot.hours), her.availabilitySet === true)) return 'board';
  if (!ringsNow(her, now, slot.dateStr)) return 'board';
  return 'ring';
}
