import { bookingWallWindow, busyWindowOf } from './bookingActions';
import { busyWindowsOn, workingHoursVerdict } from './cleanerTraits';
import { shapeCleaner } from './docShape';
import { payWaysOf } from './payWays';
import { bookingRate, type PricedProvider } from './providerPrice';
import { todayYmd } from './workDiary';

/**
 * What an order goes by is her profile as it is at the press (1.1.2027).
 *
 * The form held her as she was when the list was read: she raised her price, took
 * a day off or a service down, or switched herself off for today, and a form left open
 * still ordered at the old price, for an hour she does not work. Her document was read
 * at the press already, for her taken hours alone; now all of it is taken from
 * that one read, and what he saw is held against it.
 *
 * SHARED: byte-identical in the app (lib/) and on the website (src/lib/). Pure.
 */
export interface Facts extends PricedProvider {
  types?: unknown;
  services?: unknown;
  payment?: unknown;
  /** Her switch. On a card `available` is "free this minute", and this is the switch. */
  availableFlag?: unknown;
  available?: unknown;
  availability?: unknown;
  availabilitySet?: unknown;
  busySlots?: unknown;
  pendingSlots?: unknown;
}

/** Her document, or null for one who takes no orders: gone, blocked by the management, or her email not confirmed. As the lists have it. */
export function factsNow(raw: unknown): Facts | null {
  const d = raw as { role?: unknown; emailVerified?: unknown; blocked?: unknown } | null | undefined;
  return d?.role === 'cleaner' && d.emailVerified !== false && d.blocked !== true ? shapeCleaner(raw as never) as Facts : null;
}

const kindsOf = (p: Facts): unknown[] => [p.types, p.services].find(Array.isArray) ?? [];
/** Her own switch: on, unless she turned it off. */
export const switchedOn = (p: Facts): boolean => ('availableFlag' in p && p.availableFlag !== undefined ? p.availableFlag : p.available) !== false;
/**
 * Off on that day? Her switch says whether she is available now, so it counts for today
 * alone, Israel's day; on any other she is ordered by her hours, her bookings and her
 * blocks (the owner, 24.12.2026). Off, it took her off every day until 1.1.2027.
 */
export const offOn = (p: Facts, ymd: string, today: string = todayYmd()): boolean => ymd === today && !switchedOn(p);

/**
 * `seen`: her as the form shows her.
 * 'changed': the price of what he chose is another, or she no longer does a service
 * of it or takes his way of paying. null: as he saw it. Her days and hours are not
 * asked here: they are in the way only when the hour he chose is outside them.
 */
export function changedSince(seen: Facts, now: Facts, services: readonly string[], payment: string): 'changed' | null {
  if (bookingRate(seen, services) !== bookingRate(now, services)) return 'changed';
  const gone = (had: readonly unknown[], has: readonly unknown[], x: string) => had.includes(x) && !has.includes(x);
  return services.some((s) => gone(kindsOf(seen), kindsOf(now), s)) || gone(payWaysOf(seen.payment, null), payWaysOf(now.payment, null), payment) ? 'changed' : null;
}

/** Does she hold these hours: by work, by a request that waits for her answer, or blocked by herself? */
export function takenThen(her: Facts, job: { bookingDate: string; startTime: string; hours: number }): boolean {
  const want = bookingWallWindow(job);
  const at = busyWindowOf(job);
  if (!want || !at) return false;
  return [her.busySlots, her.pendingSlots].flatMap((x) => (Array.isArray(x) ? x : [])).some((x) => {
    // The timezone-free shape when the writer had it. Minutes against minutes: the
    // instants were built from the WRITER's clock and compared here against the
    // READER's, so a cleaner in Israel and a client abroad got windows that never
    // overlapped, and an hour already taken read as free.
    if (typeof x?.date === 'string' && typeof x?.s === 'number' && typeof x?.e === 'number') {
      return busyWindowsOn([x], want.date).some((w) => want.s < w.e && want.e > w.s);
    }
    // Written before that shape: instants, against these hours' own. Refusing to
    // read it would report every such cleaner as free.
    return Date.parse(x?.from) < Date.parse(at.until) && Date.parse(x?.until) > Date.parse(at.from);
  });
}

export type Refused =
  | { why: 'gone' | 'off' | 'changed' | 'noPrice' | 'taken' }
  | { why: 'hours'; verdict: 'day-off' | 'outside-hours'; start?: number; end?: number };

/** Why this order cannot go out, by her document as just read (`raw`) against her as the form shows her (`seen`); null when it can. */
export function refusedNow(seen: Facts, raw: unknown, order: {
  services: readonly string[]; payment: string; bookingDate: string; startTime: string; hours: number;
}, today: string = todayYmd()): Refused | null {
  const her = factsNow(raw);
  if (!her) return { why: 'gone' };
  if (offOn(her, order.bookingDate, today)) return { why: 'off' };
  const since = changedSince(seen, her, order.services, order.payment);
  if (since) return { why: since };
  if (bookingRate(her, order.services) === null) return { why: 'noPrice' };
  const [y, mo, d] = order.bookingDate.split('-').map(Number);
  const [h, mi] = order.startTime.split(':').map(Number);
  const v = workingHoursVerdict(her.availability as never, new Date(y, mo - 1, d).getDay(), h + (mi || 0) / 60, order.hours, her.availabilitySet === true);
  if (v.verdict === 'day-off' || v.verdict === 'outside-hours') return { why: 'hours', verdict: v.verdict, start: v.start, end: v.end };
  // The lists as they are stored: what a screen cannot draw holds its hour all the same.
  return takenThen(raw as Facts, order) ? { why: 'taken' } : null;
}
