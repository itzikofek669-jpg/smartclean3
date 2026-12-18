// Which booking the booking flow is already announcing on screen.
//
// Two different components watch for the same transition to `confirmed`, and
// each announced it: the booking flow swapped itself to its success screen,
// and the home screen opened a "booking confirmed" dialog on top of that. One
// event, two confirmations stacked, plus a "new message" alert for the
// automatic chat line the cleaner's confirmation sends — three interruptions
// for one thing happening.
//
// Same shape as lib/chatPresence: the component that is already showing the
// news claims it, and the global listener stands down for that booking.

let announcedBookingId: string | null = null;
// Every booking the form has announced, kept after the form lets go of it.
// The form clears `announcedBookingId` as it closes, and the home screen's
// listener can have queued its own dialog before the form claimed the booking;
// asked after the close, the current id said "nobody is showing it" and the
// dialog came up a second time (review, 16.12.2026).
const announcedEver = new Set<string>();

export function setAnnouncedBooking(id: string | null) {
  announcedBookingId = id || null;
  if (id) announcedEver.add(id);
}

/** Whether the booking form has ever announced this booking's confirmation. */
export function wasAnnounced(id: string | null | undefined): boolean {
  return !!id && announcedEver.has(id);
}

export function getAnnouncedBooking(): string | null {
  return announcedBookingId;
}
