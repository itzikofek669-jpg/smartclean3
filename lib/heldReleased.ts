import { requestsOverlap } from './bookingSlot';

/**
 * A board job he took and did not approve in time goes back to the board, by the
 * server (24.12.2026). It left his list with no word; the screen says so once.
 *
 * SHARED: byte-identical in the app (lib/heldReleased.ts) and on the website
 * (src/lib/heldReleased.ts).
 *
 * Pure but for `handedBack`: the jobs this page gave back itself — he pressed it,
 * or their hour went by (hooks/useCleanerBookings) — of which there is nothing to say.
 */
export const handedBack = new Set<string>();

interface Held {
  id?: string; status?: unknown; origin?: unknown; open?: unknown;
  bookingDate?: unknown; startTime?: unknown; hours?: unknown;
}

/** A job waiting for his yes, with its hour: what heldGone needs of it once it has left the list. */
export interface HeldJob { id: string; date: string; startTime: unknown; hours: unknown }

/** He said yes to it, and is expected there. */
const APPROVED = ['confirmed', 'onway', 'active'];

/** The jobs of the board waiting for his yes, in a list of his bookings. */
export function heldIds(rows: readonly Held[]): string[] {
  return rows.filter((b) => !!b.id && b.status === 'pending' && b.origin === 'open').map((b) => String(b.id));
}

/** The same jobs, each with its hour. */
export function heldJobs(rows: readonly Held[]): HeldJob[] {
  const ids = new Set(heldIds(rows));
  return rows.filter((b) => ids.has(String(b.id ?? '')))
    .map((b) => ({ id: String(b.id), date: String(b.bookingDate ?? ''), startTime: b.startTime, hours: b.hours }));
}

/**
 * Those that are gone from the list since, and not by his own doing. Nor one that
 * went because he approved another for the same hour: the server puts it back at
 * once, and "the time to approve has passed" was untrue of it (24.12.2026). That
 * is told by the hour, so `before` is what heldJobs gave; bare ids are taken too.
 */
export function heldGone(before: readonly (string | HeldJob)[], rows: readonly Held[], mine: ReadonlySet<string> = handedBack): string[] {
  const there = new Set(rows.map((b) => String(b.id ?? '')));
  const approved = rows.filter((b) => APPROVED.includes(String(b.status)))
    .map((b) => ({ date: String(b.bookingDate ?? ''), startTime: b.startTime, hours: b.hours }));
  return before
    .filter((h) => typeof h === 'string' || !h.date || !approved.some((b) => requestsOverlap(h, b)))
    .map((h) => (typeof h === 'string' ? h : h.id))
    .filter((id) => !there.has(id) && !mine.has(id));
}

/** Read again: is it on the board now? Deleted, or taken by another since, says nothing. */
export function isBackOnBoard(b: { open?: unknown; status?: unknown; cleanerId?: unknown } | null | undefined): boolean {
  return !!b && b.open === true && b.status === 'pending' && !b.cleanerId;
}
