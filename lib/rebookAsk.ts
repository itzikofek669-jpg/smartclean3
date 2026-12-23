/**
 * "Yes, book her again" — from the client's bookings (app/profile.tsx) to the
 * booking form, which lives on the home screen (24.12.2026). It waits here and
 * is not a route parameter, as lib/rateAsk and lib/urgentWait: the bookings are
 * closed over the home screen that is already there, and it takes the ask when it
 * comes to the front. The website's address carries it (`/home?rebook=<id>`).
 *
 * Pure: no Firebase, no React.
 */

/** Home comes to the front at once; one that was kept for longer is not what he is doing now. */
export const REBOOK_ASK_MS = 2 * 60000;

let asked: { id: string; at: number } | null = null;

export function askRebook(bookingId: string, nowMs: number): void {
  if (bookingId) asked = { id: bookingId, at: nowMs };
}

/** The booking to book again, handed over once; '' when there is none or it is too old. */
export function takeRebookAsk(nowMs: number): string {
  const a = asked;
  asked = null;
  return a && nowMs >= a.at && nowMs - a.at < REBOOK_ASK_MS ? a.id : '';
}
