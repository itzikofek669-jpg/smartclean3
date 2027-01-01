import { occupiesCleanerTime } from './bookingActions';
import { windowWithAskedHours } from './bookingAmount';
import { boardForHer, type BoardJob } from './jobSearch';
import { bookingBusyWindow, getCoordsForCleaner, getDistanceKm, getJobCoords, windowsOverlap } from './jobUtils';
import { jobPoint } from './townPoints';
import { DEFAULT_MAX_KM } from './urgentReach';
import { everyDate } from './workDiary';

/** Her own document, as far as it is looked at here; her place is read out of it by getCoordsForCleaner. */
export interface HerPlaces { maxDistance?: unknown; busySlots?: unknown }

/**
 * The hours she has work at: the jobs that hold her time — approved, or claimed off
 * the board and not yet approved (lib/bookingActions) — with the hours she has asked
 * a client to add (23.12.2026), since a job inside them is refused; and the private
 * visits of her diary, which her own document publishes marked `p` (lib/workDiary).
 */
export function herBusyWindows(bookings: any[], busySlots: unknown): { date: string; s: number; e: number }[] {
  return [
    ...bookings
      .filter((b) => occupiesCleanerTime(b as never))
      .map((b) => { const w = bookingBusyWindow(b); return w && windowWithAskedHours(w, b); })
      .filter((w): w is NonNullable<typeof w> => !!w),
    ...everyDate(Array.isArray(busySlots) ? busySlots : [])
      .filter((x: any) => x && x.p && typeof x.date === 'string' && Number.isFinite(x.s) && Number.isFinite(x.e))
      .map((x: any) => ({ date: String(x.date), s: Number(x.s), e: Number(x.e) })),
  ];
}

/**
 * The open urgent requests that suit her, each with how far it is (`_distKm`), as
 * the board shows them (24.12.2026): her bookings page listed those of the whole
 * country, and of hours she has work at. `her` undefined, or `mine` undefined, have
 * not arrived: nothing yet, and no range is guessed. `her` null could not be read:
 * all of them, for one shown too many is better than one she never sees. A town the
 * table does not list is measured once it was found (lib/useTownsFound), as there.
 */
export function urgentForHer<T extends BoardJob & { bookingDate?: string; dateStr?: string; startTime?: string }>(
  requests: T[], her: HerPlaces | null | undefined, mine: any[] | undefined,
): T[] {
  if (her === undefined || !mine) return [];
  if (her === null) return requests;
  const from = getCoordsForCleaner(her as never);
  const busy = herBusyWindows(mine, her.busySlots);
  const placed = requests.map((r) => { const at = jobPoint(r as any, getJobCoords as any); return { ...r, _distKm: at ? getDistanceKm(from.lat, from.lng, at.lat, at.lng) : null }; });
  return boardForHer(placed, Number(her.maxDistance) > 0 ? Number(her.maxDistance) : DEFAULT_MAX_KM, (r) => {
    const w = bookingBusyWindow(r);
    return !!w && busy.some((b) => windowsOverlap(b, w));
  });
}
