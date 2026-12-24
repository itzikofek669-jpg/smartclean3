/**
 * A new time for a visit of a regular cleaning (Ofek, 17.12.2026): the days and
 * hours either side may pick from — the provider's working days, and on each
 * one the starts that fit her day, those she is already busy at marked busy so
 * they cannot be chosen ("רק תוודא שהמנקה והלקוח לא יכולים לבחור שעות שכבר
 * המנקה תפוס בהם").
 *
 * The same lists in the app and on the website (scripts/shared-hash.mjs). The
 * notify server checks again before it writes anything (worker/notify.js
 * reschedule_ask / reschedule_answer): this only keeps a busy hour off the list.
 */
import { bookableStarts, busyWindowsOn, type DayWindow } from './cleanerTraits';
import { minutesOfTime } from './recurringSeries';

/** How far ahead a new time may be picked — the server takes up to 62 days. */
export const RESCHEDULE_DAYS = 60;
/** The latest start either product offers (MAX_BOOKING_HOUR). */
export const RESCHEDULE_LATEST_HOUR = 20;

export interface MovingVisit { bookingDate?: unknown; startTime?: unknown; busyFrom?: unknown }
export interface HourChoice { time: string; busy: boolean }
export interface DayChoice { date: string; weekday: number; works: boolean; hours: HourChoice[] }

const ISO_DAY = /^(\d{4})-(\d{2})-(\d{2})$/;

/** `date` plus `n` days, as YYYY-MM-DD. */
export function addDays(date: string, n: number): string {
  const m = ISO_DAY.exec(String(date ?? ''));
  if (!m) return '';
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]) + n));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
}

function weekdayOf(date: string): number {
  const m = ISO_DAY.exec(date);
  return m ? new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]))).getUTCDay() : -1;
}

const hhmm = (h: number) => `${String(Math.floor(h)).padStart(2, '0')}:${h % 1 ? '30' : '00'}`;

/**
 * Her stored busy slots with the visits being moved left out: a visit's own
 * hour is not a clash with its new one (10:00 → 11:00 the same day). A private
 * block of hers (`p`, from her diary) is never the visit's own, whatever minute
 * it starts at: it stays when the visit goes (23.12.2026).
 */
export function slotsExcept(slots: unknown, moving: MovingVisit[]): unknown[] {
  if (!Array.isArray(slots)) return [];
  return slots.filter((raw) => {
    const x = raw as { date?: unknown; s?: unknown; from?: unknown; p?: unknown } | null;
    if (!x) return false;
    return !!x.p || !moving.some((v) => (x.date === v.bookingDate && Number(x.s) === minutesOfTime(v.startTime))
      || (!!v.busyFrom && x.from === v.busyFrom));
  });
}

/**
 * The days from `today` on, each with the starts on offer.
 *
 *   works — she works that day and it can hold a job this long. A day she
 *           does not work is listed, marked, and has no hours.
 *   hours — every half hour from the start of her day to the last start that
 *           still ends by its close; `busy` when it overlaps anything she has.
 *
 * `nowMinutes`: the clock now, on `today` — today's starts begin an hour on,
 * and today is left out once none is left.
 */
export function rescheduleDays(opts: {
  availability: unknown; availabilitySet: boolean; hours: number;
  slots: unknown[]; today: string; nowMinutes: number; days?: number;
}): DayChoice[] {
  const len = Number(opts.hours) > 0 ? Number(opts.hours) : 2;
  const out: DayChoice[] = [];
  const n = Math.max(1, Math.min(RESCHEDULE_DAYS, opts.days ?? RESCHEDULE_DAYS));
  for (let i = 0; i < n; i++) {
    const date = addDays(opts.today, i);
    if (!date) break;
    const weekday = weekdayOf(date);
    const busy: DayWindow[] = busyWindowsOn(opts.slots, date);
    const earliest = i === 0 ? Math.ceil((opts.nowMinutes + 60) / 30) / 2 : 0;
    const range = bookableStarts(opts.availability, weekday, len, opts.availabilitySet === true, {
      earliest, fallback: { min: 7, max: RESCHEDULE_LATEST_HOUR, first: 9 }, busy, cap: RESCHEDULE_LATEST_HOUR,
    });
    if (!range) {
      // Today with no start left is not a day off: it is simply not offered.
      if (i > 0) out.push({ date, weekday, works: false, hours: [] });
      continue;
    }
    const hours: HourChoice[] = [];
    for (let h = range.min; h <= range.max + 1e-9; h += 0.5) {
      const s = h * 60;
      const e = s + len * 60;
      hours.push({ time: hhmm(h), busy: busy.some((b) => s < b.e && e > b.s) });
    }
    out.push({ date, weekday, works: hours.length > 0, hours });
  }
  return out;
}

/**
 * Is `time` on `date` a start inside her working day, for a visit of `hours`?
 * Her days and hours read exactly as the pickers read them (bookableStarts,
 * the same general range for one who never set hours). The server asks it of
 * every new time — a request not sent from the pickers is refused on a day or
 * at an hour she does not work — and of each later visit of a "from now on"
 * move, which stays where it was if its new day is not one she works.
 */
export function withinWorkingHours(
  availability: unknown, availabilitySet: unknown, date: string, time: string, hours: number,
): boolean {
  const start = minutesOfTime(time);
  if (start === null || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  const weekday = new Date(`${date}T12:00:00Z`).getUTCDay();
  const range = bookableStarts(availability, weekday, hours, availabilitySet === true, {
    earliest: 0, fallback: { min: 7, max: RESCHEDULE_LATEST_HOUR, first: 9 }, cap: RESCHEDULE_LATEST_HOUR,
  });
  if (!range) return false;
  const h = start / 60;
  return h >= range.min - 1e-9 && h <= range.max + 1e-9;
}

/** What is being moved, and what was picked for it so far. */
export interface MoveFrom {
  /** The visit's own day and hour, now. */
  ownDate: string;
  ownTime: string;
  /** The day and hour the other side asked for, when this window answers with another. */
  askedDate?: string;
  askedTime?: string;
  /**
   * The hour the person pressed in the list himself, '' until he has. In a
   * window that answers with another time: the hour it shows.
   */
  chosen?: string;
}

/** The hours of a day that may be asked for: free, not the visit's own time, not the one just asked for. */
export function hoursToMoveTo(day: DayChoice, m: MoveFrom): string[] {
  return day.hours
    .filter((h) => !h.busy && !(day.date === m.ownDate && h.time === m.ownTime) && !(day.date === m.askedDate && h.time === m.askedTime))
    .map((h) => h.time);
}

/**
 * The hour the window shows for a day (24.12.2026).
 *
 * It took the first free hour of the day, so a cleaning at 10:00 moved to
 * another day was sent as 07:00, an hour nobody chose. On another day: the hour
 * he picked himself, else the cleaning's own hour, else the free one nearest to
 * it (the earlier of two). On the cleaning's own day its hour is no change:
 * empty until he picks one, and "send" waits for it. Never a taken hour.
 *
 * An answer with another time keeps its own rule: the hour shown if it is free
 * that day, else the one nearest to the hour that was asked for.
 */
export function movedHour(day: DayChoice, m: MoveFrom): string {
  const free = hoursToMoveTo(day, m);
  if (m.chosen && free.includes(m.chosen)) return m.chosen;
  const nearest = (to: string) => {
    const at = minutesOfTime(to) ?? 0;
    const far = (t: string) => Math.abs((minutesOfTime(t) ?? 0) - at);
    return [...free].sort((a, z) => far(a) - far(z))[0] ?? '';
  };
  if (m.askedTime) return nearest(m.askedTime);
  if (day.date === m.ownDate) return '';
  return free.includes(m.ownTime) ? m.ownTime : nearest(m.ownTime);
}

/**
 * The day and hour the window opens on: the day that was asked for, else the
 * visit's own day, while they still have an hour to give, else the first day
 * that has. null when no day has.
 */
export function openingMove(days: DayChoice[], m: MoveFrom): { date: string; time: string } | null {
  const open = days.filter((d) => d.works && hoursToMoveTo(d, m).length > 0);
  const d = open.find((x) => x.date === m.askedDate) ?? open.find((x) => x.date === m.ownDate) ?? open[0];
  return d ? { date: d.date, time: movedHour(d, m) } : null;
}

/** The first day with a free hour, and that hour — where the pickers open. */
export function firstFree(days: DayChoice[]): { date: string; time: string } | null {
  for (const d of days) {
    const h = d.hours.find((x) => !x.busy);
    if (d.works && h) return { date: d.date, time: h.time };
  }
  return null;
}
