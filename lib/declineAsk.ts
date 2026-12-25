import { rejectionReleasesToBoard } from './bookingActions';
import { bookingOrigin } from './bookingOrigin';

/**
 * What is asked before a booking is called off or turned down: on the card, in the
 * approval window and in the chat, in one place.
 *
 * A provider who has not approved yet turns a request down, she does not cancel a
 * booking: "reject" opened "are you sure you want to cancel?", with "cancel booking"
 * for a yes (24.12.2026). A job she took off the board goes back to it: one an old
 * build only holds (releaseToBoardMsg), and one she has approved, which counts as a
 * cancellation and is said so (cancelToBoardMsg). Any other agreed one is called off.
 * As on the website (components/CleanerDashboard confirmReject).
 */
export function declineAsk(b: any, t: Record<string, any>, forCleaner = true): { title: string; text: string; keep: string; yes: string } {
  const board = forCleaner && rejectionReleasesToBoard(b);
  if (forCleaner && !board && b?.status === 'pending') {
    return { title: t.rejectBtn, text: t.declineAskMsg, keep: t.wordBack, yes: t.rejectBtn };
  }
  const approved = forCleaner && !board && bookingOrigin(b) === 'open';
  return { title: t.cancelConfirmTitle, text: board ? t.releaseToBoardMsg : approved ? t.cancelToBoardMsg : t.cancelConfirmMsg, keep: t.cancelKeepBooking, yes: t.cancelConfirmBtn };
}
