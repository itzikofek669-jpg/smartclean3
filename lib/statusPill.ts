import { didNotHappen } from './bookingAmount';
import { jobOver } from './bookingSlot';

/**
 * The state pill of a booking: its word and its two colours (drawn by StatePill.tsx).
 * One table for the booking card (app/profile.tsx) and for the list of past bookings on
 * the home screen, which had a word and a colour of its own for the same state. The
 * colours are the website's (global.css .status-pill, StatusPill.tsx), 24.12.2026:
 * easier to read than the app's were (6.4-7.2 against 2.9 for "on the way").
 */
const COLORS: Record<string, { bg: string; text: string }> = {
  pending:   { bg: '#FEF3C7', text: '#92400E' },
  confirmed: { bg: '#DBEAFE', text: '#1E40AF' },
  onway:     { bg: '#FFEDD5', text: '#9A3412' },
  active:    { bg: '#D1FAE5', text: '#065F46' },
  done:      { bg: '#DCFCE7', text: '#166534' },
  cancelled: { bg: '#FEE2E2', text: '#991B1B' },
  noshow:    { bg: '#E5E7EB', text: '#374151' },
};

export function statusColors(status: string): { bg: string; text: string } {
  return COLORS[status === 'expired' ? 'cancelled' : status] ?? COLORS.pending;
}

/** The reader's own texts are handed over: `t` of useLanguage. */
export function statusLabel(status: string, t: Record<string, any>): string {
  const key = ({
    pending: 'pendingStatus', confirmed: 'confirmedStatus', onway: 'onwayStatus', active: 'activeStatus',
    done: 'doneStatus', cancelled: 'cancelledStatus', expired: 'statusExpired',
  } as Record<string, string>)[status];
  return (key && t[key]) || status;
}

/**
 * Its booked hours have gone by and nobody pressed "done": the pill says so (lib/settleWords
 * `over`, the words of the home screen's band), and not "approved" or "in progress" for days
 * (24.12.2026). As on the website (src/lib/bookingCard.ts).
 */
export function hoursOver(b: any, now: Date = new Date()): boolean {
  return b?.status !== 'done' && jobOver(b, now);
}

/**
 * The client said it never took place, and nobody finished it (Ofek, 24.12.2026): the pill
 * says so (lib/settleWords `didNotHappen`), in grey. As on the website (src/lib/bookingCard.ts).
 */
export function saidNoShow(b: any): boolean {
  return b?.status !== 'cancelled' && didNotHappen(b);
}
