/**
 * What closes after a cleaning, and when (Ofek, 24.12.2026): the client's address
 * and phone, the provider's phone, and the photos, "up to three days after".
 *
 * SHARED: byte-identical in the app (lib/afterJob.ts) and on the website
 * (src/lib/afterJob.ts), and loaded by the notification server under plain Node
 * (worker/notify.js afterJobRun does the closing). Pure, and with no imports.
 *
 * Counted in whole days of Israel's calendar: a cleaning on Monday is open
 * through Thursday, and is closed that night.
 */
export const OPEN_DAYS = 3;

/**
 * THE FIRST DAY WHOSE PHOTOS ARE DELETED (YYYY-MM-DD, Israel): photos of a cleaning
 * on this day or later, and chat pictures sent on it or later. Nothing older is
 * touched, and no screen says of it that it will be: deleting the old photos was
 * not approved. Set it to a day after both products are out; if the release is
 * later than this, move it, here in both products. The server starts from this day
 * or from its own first run, whichever is later.
 */
export const PHOTOS_FROM = '2027-01-01';

/** Agreed, and it took place or will: only then does either side see how to reach the other. */
const APPROVED: readonly unknown[] = ['confirmed', 'onway', 'active', 'done'];

/** `days`: the cleaning's day from today, -1 yesterday (lib/bookingSlot daysFromToday). A date that cannot be read is no open day. */
export function openDay(days: number | null): boolean {
  return days !== null && days >= -OPEN_DAYS;
}

/** May the two sides of this booking still have each other's phone? `owed`: something is still to be paid on it (stillOwed). */
export function contactOpen(status: unknown, days: number | null, owed: boolean): boolean {
  return APPROVED.includes(status) && (openDay(days) || owed);
}

/** Are the photos of a cleaning on this date, or a picture sent on it, deleted three days later? */
export function photosGo(date: unknown, from: string = PHOTOS_FROM): boolean {
  return typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date) && date >= from;
}
