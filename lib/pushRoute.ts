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
