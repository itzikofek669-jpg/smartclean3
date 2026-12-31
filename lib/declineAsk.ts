import { rejectionReleasesToBoard } from './bookingActions';
import { bookingOrigin } from './bookingOrigin';
import { startDateOf } from './bookingSlot';
import { oneOffOpenRequest } from './rescheduleOneOff';

/** A day and an hour in words (lib/SeriesUI visitLabel). */
type When = (date: string, time: string) => string;
interface Ask { title: string; text: string; keep: string; yes: string }

/**
 * What is asked before a booking is called off or turned down: on the card, in the
 * approval window and in the chat, in one place.
 *
 * A provider who has not approved yet turns a request down, she does not cancel a
 * booking: "reject" opened "are you sure you want to cancel?", with "cancel booking"
 * for a yes (24.12.2026). A job she took off the board goes back to it: one an old
 * build only holds (releaseToBoardMsg), and one she has approved, which counts as a
 * cancellation and is said so (cancelToBoardMsg). Any other agreed one is called off:
 * of a regular cleaning, that visit alone, and both sides are told when others stay
 * (31.12.2026). `mine`: the bookings of whoever asks, for those others.
 * As on the website (components/CleanerDashboard confirmReject).
 */
export function declineAsk(b: any, t: Record<string, any>, forCleaner = true, mine: any[] = [], when: When = (d, h) => `${d} ${h}`): Ask {
  const board = forCleaner && rejectionReleasesToBoard(b);
  if (forCleaner && !board && b?.status === 'pending') {
    return { title: t.rejectBtn, text: t.declineAskMsg, keep: t.wordBack, yes: t.rejectBtn };
  }
  const approved = forCleaner && !board && bookingOrigin(b) === 'open';
  // The others that "cancel visits" can still call off (lib/SeriesUI cancellable).
  const oneOfMany = !!b?.seriesId && mine.some((v) => v.id !== b.id && v.seriesId === b.seriesId
    && (v.status === 'pending' || v.status === 'confirmed') && (startDateOf(v)?.getTime() ?? Infinity) > Date.now());
  const text = board ? t.releaseToBoardMsg : approved ? t.cancelToBoardMsg
    : oneOfMany ? String(t.cancelOneVisit).replace('{when}', () => when(String(b.bookingDate || ''), String(b.startTime || '')))
    : t.cancelConfirmMsg;
  return { title: t.cancelConfirmTitle, text, keep: t.cancelKeepBooking, yes: t.cancelConfirmBtn };
}

/**
 * What is asked before a request is approved at its first hour while the client offers
 * another: the offer has a "yes" of its own, and the big green button dropped it without a
 * word (31.12.2026). null: nothing to ask. In the approval window and in the chat, and on
 * the website. `nowMs`: israelNow().getTime(), as lib/rescheduleOneOff counts.
 */
export function approveAsk(b: any, t: Record<string, any>, nowMs: number, when: When): Ask | null {
  const offer = oneOffOpenRequest(b, nowMs);
  if (offer?.by !== 'client') return null;
  const text = String(t.approveOldTime)
    .replace('{new}', () => when(String(offer.date || ''), String(offer.time || '')))
    .replace('{old}', () => when(String(b.bookingDate || ''), String(b.startTime || '')));
  return { title: '', text, keep: t.wordBack, yes: t.approveBookingBtn };
}
