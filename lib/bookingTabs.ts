import { startDateOf } from './bookingSlot';

/**
 * The two tabs at the top of the profile: what is still going on, and what is
 * over. A booking whose day has passed is history whatever its status says,
 * even when the payment was never approved.
 *
 * The same for both sides. A cleaner's unanswered booking used to be in
 * neither, waiting in a folded "incoming bookings" list until they answered —
 * a third list of the same bookings, history and expired ones included. That
 * list is gone (Ofek, 9.12.2026): a request waiting for their answer is under
 * "active", with its approve button, until it is answered or its hour passes.
 */
const LIVE = ['pending', 'confirmed', 'onway', 'active'];

export function bookingTabs<B extends { status: string }>(
  bookings: B[],
  isPast: (b: B) => boolean,
): { active: B[]; history: B[] } {
  return {
    active: bookings.filter((b) => LIVE.includes(b.status) && !isPast(b)),
    history: bookings.filter((b) => !LIVE.includes(b.status) || isPast(b)),
  };
}

/**
 * Nobody took or approved it before it was due to start: for the client, and
 * for the cleaner who never answered, the booking is over, not waiting. Such a
 * job stayed under "active" until midnight, still offering ✏️ — and cleaners no
 * longer see a job whose hour has passed, so it could never be taken. Mirrored
 * in the website's ClientBookings.
 */
export function unansweredPast(b: { status?: string; bookingDate?: string; startTime?: string }, now: Date = new Date()): boolean {
  if (b?.status !== 'pending') return false;
  const start = startDateOf(b);
  return !!start && start.getTime() <= now.getTime();
}
