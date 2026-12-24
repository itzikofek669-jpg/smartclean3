import { rejectionReleasesToBoard } from './bookingActions';

/**
 * What is asked before a booking is called off or turned down: on the card, in the
 * approval window and in the chat, in one place.
 *
 * A provider who has not approved yet turns a request down, she does not cancel a
 * booking: "reject" opened "are you sure you want to cancel?", with "cancel booking"
 * for a yes (24.12.2026). A job she took off the board goes back to it, and an
 * agreed one is called off: those say so as before, and so does the client's.
 * As on the website (components/CleanerDashboard confirmReject).
 */
export function declineAsk(b: any, t: Record<string, any>, forCleaner = true): { title: string; text: string; keep: string; yes: string } {
  const board = forCleaner && rejectionReleasesToBoard(b);
  if (forCleaner && !board && b?.status === 'pending') {
    return { title: t.rejectBtn, text: t.declineAskMsg, keep: t.wordBack, yes: t.rejectBtn };
  }
  return { title: t.cancelConfirmTitle, text: board ? t.releaseToBoardMsg : t.cancelConfirmMsg, keep: t.cancelKeepBooking, yes: t.cancelConfirmBtn };
}
