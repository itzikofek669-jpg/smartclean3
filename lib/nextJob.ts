import { bookingHours } from './bookingSlot';

/**
 * The service provider's next job, for the top of her home screen (9.12.2026).
 *
 * Her board showed work she could take and nothing of the work she had: to see
 * where she had to be tomorrow at 8 she opened the menu, then "הזמנות פעילות",
 * and found it among the rest. The one booking that decides her day now opens
 * the screen.
 */

/** Committed and still ahead of her — or under way now. Never a request she
 *  has not answered: that is the incoming-booking popup's, and not her day. */
const UPCOMING = ['confirmed', 'onway', 'active'];

/** How long past its booked end a started job still counts. Started and never
 *  closed is a job she forgot to close, not her day: one from last week must
 *  not hide tomorrow's (review 9.12.2026). */
const ACTIVE_GRACE_MS = 12 * 3600000;

export interface NextJobInput {
  id?: string;
  status?: string;
  bookingDate?: string;
  startTime?: string;
  hours?: unknown;
}

/** Local midnight of a YYYY-MM-DD plus minutes, as a timestamp; NaN if not a date. */
function at(date: string, minutes: number): number {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!m) return NaN;
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 0, minutes).getTime();
}

/** When it starts and ends, or null without a usable date and time. */
export function jobSpan(b: NextJobInput): { start: number; end: number } | null {
  const date = String(b?.bookingDate || '').trim();
  const time = /^(\d{1,2}):(\d{2})$/.exec(String(b?.startTime || '').trim());
  if (!time) return null;
  const start = at(date, Number(time[1]) * 60 + Number(time[2]));
  if (Number.isNaN(start)) return null;
  return { start, end: start + bookingHours(b as any) * 3600000 };
}

/**
 * The earliest job she is committed to that has not ended yet, or null.
 *
 * One under way ("active") counts past its booked hours, while she is still
 * in it — up to ACTIVE_GRACE_MS after its end. Anything else counts until its
 * booked end, so a job running late still shows while she is at it.
 */
export function nextJob<T extends NextJobInput>(bookings: readonly T[], now: number = Date.now()): T | null {
  let best: T | null = null;
  let bestStart = Infinity;
  for (const b of bookings || []) {
    if (!b || !UPCOMING.includes(String(b.status))) continue;
    const span = jobSpan(b);
    if (!span) continue;
    const until = b.status === 'active' ? span.end + ACTIVE_GRACE_MS : span.end;
    if (until <= now) continue;
    if (span.start < bestStart) { best = b; bestStart = span.start; }
  }
  return best;
}

/** "today", "tomorrow" or neither, by the device's calendar. */
export function dayWord(b: NextJobInput, now: number = Date.now()): 'today' | 'tomorrow' | null {
  const span = jobSpan(b);
  if (!span) return null;
  const d = new Date(now);
  const today = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const tomorrow = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1).getTime();
  const dayAfter = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 2).getTime();
  if (span.start >= today && span.start < tomorrow) return 'today';
  if (span.start >= tomorrow && span.start < dayAfter) return 'tomorrow';
  return null;
}
