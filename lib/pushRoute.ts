/**
 * Where an alert about a booking leads (24.12.2026): to that booking, marked in its
 * list, as the website's does (worker/notify.js BOOKING_LISTS). "Confirmed", "on the
 * way" and the rest opened the top of the profile, and the booking had to be looked
 * for. The screen corrects the list by itself once the booking is loaded
 * (app/profile.tsx `wanted`). An alert that names no booking opens the active ones.
 */
export interface BookingPush { type?: unknown; bookingId?: unknown }

/** Of these the booking is in the history already. */
const PAST = ['booking_cancelled', 'booking_expired'];

export function bookingRoute(data: BookingPush): { pathname: '/profile'; params: { section: 'active' | 'history'; openBookingId: string } } {
  return { pathname: '/profile', params: {
    section: PAST.includes(String(data.type)) ? 'history' : 'active',
    openBookingId: typeof data.bookingId === 'string' ? data.bookingId : '',
  } };
}

/** The pushes about a job for another date (30.12.2026), each shown by the home screen (lib/jobNewsAsk); null for any other. */
export function jobAskOf(type: unknown): 'job' | 'own' | null {
  return type === 'open_job' ? 'job' : type === 'open_job_wait' || type === 'open_job_end' ? 'own' : null;
}
