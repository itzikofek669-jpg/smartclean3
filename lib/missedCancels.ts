/**
 * Cancellations the provider was never told about (24.12.2026).
 *
 * SHARED: byte-identical in the app (lib/missedCancels.ts) and on the website
 * (src/lib/missedCancels.ts). Pure.
 *
 * A client called off tomorrow's cleaning while the provider's app was closed,
 * and the push did not arrive. On opening, the first list was taken as "already
 * known": no window, the job had moved to the history, and she could set out
 * for it. The client's side has kept a list of what was told on that device
 * since 16.12.2026; this is the provider's.
 */
import { replacedByEdit } from './bookingOrigin';
import { minutesPastStart } from './bookingSlot';

export interface CancelledRow {
  id?: string;
  status?: string;
  cancelledBy?: unknown;
  cancelledAt?: unknown;
  bookingDate?: string;
  startTime?: string;
  clientUid?: string;
  cleanerId?: string;
  /** Visits of a regular cleaning called off together carry one key. */
  seriesCancel?: unknown;
  /** The client changed a posted job nobody had taken, and this one was replaced by it (lib/bookingOrigin replacedByEdit). */
  replacedBy?: unknown;
}

/** Where the list is kept on the device, by account. Letters, digits and _ only: the phone's store takes no other. */
export const cancelSeenKey = (uid: string): string => `seen_cancelled_prov_${uid}`;
/** How many ids of bookings no longer ahead are kept beside those that are. */
const KEEP = 200;
/** How many windows one opening brings up; the rest are one line with their number (`more`). */
export const MISSED_WINDOWS = 3;

/** The stored list, or null when this device has none yet, or it cannot be read. */
export function readCancelSeen(raw: unknown): string[] | null {
  if (typeof raw !== 'string' || !raw) return null;
  try {
    const v = JSON.parse(raw);
    return Array.isArray(v) ? v.map(String) : null;
  } catch { return null; }
}

/**
 * The list with these added, newest last, as it is stored. Nothing is dropped
 * here: which of them are still ahead is known only where the bookings are
 * (missedCancels, at the next opening).
 */
export function addCancelSeen(seen: readonly string[] | null, ids: readonly string[]): string[] {
  return [...new Set([...(seen ?? []), ...ids])];
}

/** Open this long before him, and it was seen: not by who passed through. */
export const CANCEL_SEEN_MS = 1000;
/** The most visits one report names, and the server marks. */
const READ_AT_ONCE = 30;

/**
 * What the server is told once the window of a cancellation was open before whoever it was
 * for (Ofek, 2.1.2027: who came in at night or on a Saturday and saw it needs no push about
 * it in the morning, and there is no button to press for that). Of either side, and by day
 * too: what a provider is told only as her next shift starts — a request withdrawn before
 * she answered it — waits by day as well. Said again as it is closed, and when the window
 * says more than it did: the job went out again.
 */
export function cancelReadReport(ids: readonly unknown[]): { event: 'cancel_seen'; bookingId: string; ids: string[] } | null {
  const read = [...new Set(ids.filter((x): x is string => typeof x === 'string' && !!x))].slice(0, READ_AT_ONCE);
  return read.length ? { event: 'cancel_seen', bookingId: read[0], ids: read } : null;
}

/** Called off by the client or the management, with its hour still ahead. */
export function cancelledAhead(b: CancelledRow, now: Date = new Date()): boolean {
  return !!b?.id && b.status === 'cancelled' && b.cancelledBy !== 'cleaner' && !replacedByEdit(b)
    && (minutesPastStart(b, now) ?? 0) < 0;
}

/**
 * On the first list the SERVER answers with (never the phone's own copy of it,
 * which is empty or old with no reception): what to tell now, and the list to
 * store.
 *
 * `tell`: one entry for one window, MISSED_WINDOWS at most, the soonest cleaning
 * first; visits called off together are one entry, in the order of their dates.
 * One client's second comes after every other client's first: any account may
 * send requests and call them off, and sixty of them were sixty windows over the
 * one that mattered (review 24.12.2026). `more`: how many cancelled bookings
 * are in none of these windows — one line says it (text cancelledMoreToo), and
 * they are not told again.
 *
 * A device with no list yet (`seen` null, the first run after the update) says
 * nothing: it would bring up every cancellation still ahead, told or not.
 */
export function missedCancels<B extends CancelledRow>(
  rows: readonly B[], seen: readonly string[] | null, now: Date = new Date(),
): { tell: B[][]; more: number; seen: string[] } {
  const ahead = rows.filter((b) => cancelledAhead(b, now));
  // Every id still ahead is kept, however many: one that was forgotten would be told again at every opening.
  const ids = new Set(ahead.map((b) => String(b.id)));
  const stored = [...(seen ?? []).filter((x) => !ids.has(x)).slice(-KEEP), ...ids];
  if (seen === null) return { tell: [], more: 0, seen: stored };
  const known = new Set(seen);
  const at = (b: B) => `${b.bookingDate ?? ''} ${b.startTime ?? ''}`;
  const groups = new Map<string, B[]>();
  for (const b of ahead.filter((x) => !known.has(String(x.id))).sort((a, b) => at(a).localeCompare(at(b)))) {
    const key = typeof b.seriesCancel === 'string' && b.seriesCancel ? `s:${b.seriesCancel}` : `b:${b.id}`;
    groups.set(key, [...(groups.get(key) ?? []), b]);
  }
  const turns = new Map<string, number>();
  const all = [...groups.values()].map((g) => {
    const who = String(g[0].clientUid ?? '');
    const turn = turns.get(who) ?? 0;
    turns.set(who, turn + 1);
    return { g, turn };
  }).sort((a, b) => a.turn - b.turn).map((x) => x.g);
  return {
    tell: all.slice(0, MISSED_WINDOWS),
    more: all.slice(MISSED_WINDOWS).reduce((n, g) => n + g.length, 0),
    seen: stored,
  };
}
