/**
 * "Open the rating of this booking": from the push, the banner or the history
 * card to the one rating window, on the home screen (23.12.2026).
 *
 * The push used to lead to the profile, on the active bookings, where a finished
 * job is not even listed. Website: the address carries the booking
 * (`/home?rate=<id>`) and only rateAskOutcome is used. App: the ask waits here
 * for the home screen to take it, as lib/urgentWait does, and `onRateAsk` tells
 * a home screen that is already in front, which gets no focus event.
 *
 * SHARED: byte-identical in both products. Pure: no Firebase, no React.
 */
import { canRateNow, type SettleFields } from './bookingSlot';

/** Long enough for a sign-in on the way. */
export const RATE_ASK_MS = 30 * 60000;

let asked: { id: string; at: number } | null = null;
const listeners = new Set<() => void>();

export function askRate(bookingId: string, nowMs: number): void {
  if (!bookingId) return;
  asked = { id: bookingId, at: nowMs };
  listeners.forEach((fn) => fn());
}

/** The booking asked for, handed over once; '' when there is none or it is too old. */
export function takeRateAsk(nowMs: number): string {
  const a = asked;
  asked = null;
  return a && nowMs >= a.at && nowMs - a.at < RATE_ASK_MS ? a.id : '';
}

/** Hear of an ask while already in front. Returns the way to stop. */
export function onRateAsk(fn: () => void): () => void {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}

/**
 * open: show the window. rated: say it is already rated. none: open nothing — no
 * such booking, another account's, cancelled, or not over yet.
 */
export function rateAskOutcome(b: (SettleFields & { clientUid?: unknown }) | null | undefined, uid: string, now: Date = new Date()): 'open' | 'rated' | 'none' {
  if (!b || !uid || b.clientUid !== uid) return 'none';
  if (Number(b.cleanerRating) > 0) return 'rated';
  return canRateNow(b, now) ? 'open' : 'none';
}
