/**
 * The line a booking paid with Bit left in the chat (type 'bit_payment').
 *
 * It was written the moment the request was sent, with the amount of that
 * moment, and stood there whatever became of it: "₪240" under a request the
 * provider turned down, or one that had become ₪320 (24.12.2026). Nothing
 * writes it any more — paying has its own button on the booking, on the band of
 * the home screen, and in "ask for payment". The ones already there, and those
 * of an app that was not updated, are drawn by the booking and not by what is
 * written on them.
 *
 * Shared with the other product byte for byte (scripts/shared-hash.mjs).
 */
import { bookingAmount } from './bookingAmount';
import { amountDue, type PaidFields } from './payWays';

/** Each booking followed is a read; an older one is paid from "my bookings". */
export const BIT_CARDS_FOLLOWED = 10;

interface ChatLine { type?: unknown; bookingId?: unknown; fromUid?: unknown }

/** The booking the line is about: a document id, nothing else. '' for any other message. */
export function bitJobOf(m: ChatLine | null | undefined): string {
  const id = m?.bookingId;
  return m?.type === 'bit_payment' && typeof id === 'string' && /^[\w-]{1,200}$/.test(id) ? id : '';
}

/** The bookings to follow: of the last ten lines, each once. */
export function bitJobIds(messages: readonly ChatLine[]): string[] {
  return [...new Set(messages.map(bitJobOf).filter(Boolean))].slice(-BIT_CARDS_FOLLOWED);
}

/**
 * What the line says: what is still to pay, or what the job came to once nothing
 * is. null: no line at all — the request was not approved, it was called off, or
 * its booking is not here (not read yet, not this reader's, an old one).
 *
 * Only the client writes one, about a booking of his own: either side can write
 * a message of any type, with any id.
 */
export function bitLineAmount(m: ChatLine | null | undefined, job: (PaidFields & { clientUid?: unknown }) | null | undefined): number | null {
  if (!job || !bitJobOf(m) || !job.clientUid || job.clientUid !== m?.fromUid) return null;
  if (!['confirmed', 'onway', 'active', 'done'].includes(String(job.status))) return null;
  return amountDue(job) || bookingAmount(job) || null;
}

/** The messages as they are drawn: a line with nothing to say takes no row, not an empty one. */
export function chatRows<M extends ChatLine>(messages: M[], jobs: ReadonlyMap<string, PaidFields & { clientUid?: unknown }>): M[] {
  return messages.filter((m) => m.type !== 'bit_payment' || bitLineAmount(m, jobs.get(bitJobOf(m))) !== null);
}
