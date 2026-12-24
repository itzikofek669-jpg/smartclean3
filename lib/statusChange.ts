/**
 * A press that changes a booking — approve, turn down, cancel, on my way,
 * start, end, paid — and what is said when it did not go through (24.12.2026).
 *
 * SHARED: byte-identical in the app (lib/statusChange.ts) and on the website
 * (src/lib/statusChange.ts). Pure: the caller passes what the database said.
 *
 * With no reception the write waited in the phone's memory while the card
 * already showed "approved"; the app was closed, the write was gone, and the
 * other side never knew. So approve, turn down and cancel are transactions,
 * which fail with no connection instead of waiting, and the others are waited
 * for (lib/within). What failed is said, and the button comes back.
 */

/** How long a plain write is waited for before "no reception" is said. */
export const SAVE_WAIT_MS = 15000;

/** Thrown inside the transaction when the booking is no longer as the screen showed it. */
export class BookingMovedError extends Error {
  readonly status: string;
  constructor(status: unknown) {
    super('booking moved');
    this.name = 'BookingMovedError';
    this.status = String(status ?? '');
  }
}

/**
 * Inside the transaction: `live` is the booking as it is there, `shown` its
 * status on the screen that was pressed, `to` what the press makes it.
 *
 *   'write'  as it was: write.
 *   'done'   already so. The first press did land, after "no reception" was
 *            said, or it was pressed on another device: nothing to write, and
 *            no error.
 *   'moved'  something else happened to it: throw BookingMovedError(live.status).
 */
export function changeStep(live: { status?: unknown } | null | undefined, shown: unknown, to: string): 'write' | 'done' | 'moved' {
  if (!live) return 'moved';
  if (live.status === to) return 'done';
  return live.status === shown ? 'write' : 'moved';
}

export type NotSaved = 'offline' | 'moved' | 'failed';

/** Why a change was not saved. `online`: what the browser says of the connection, where there is one to ask. */
export function whyNotSaved(err: unknown, online: boolean = true): NotSaved {
  const e = (err && typeof err === 'object' ? err : {}) as { name?: unknown; code?: unknown; message?: unknown };
  if (e.name === 'BookingMovedError') return 'moved';
  if (!online) return 'offline';
  const code = String(e.code ?? '').replace(/^firestore\//, '');
  const said = String(e.message ?? '');
  return ['unavailable', 'deadline-exceeded', 'cancelled'].includes(code) || /no answer|offline|network/i.test(said) ? 'offline' : 'failed';
}

/**
 * The text for it (lib/translations, both products), or '' when the screen's
 * own text for a failed save is the one to show.
 */
export function notSavedText(err: unknown, online: boolean = true): string {
  const why = whyNotSaved(err, online);
  if (why === 'offline') return 'stNoNet';
  if (why === 'failed') return '';
  const status = (err as BookingMovedError).status;
  return status === 'cancelled' ? 'stMovedCancelled' : status === 'confirmed' ? 'stMovedApproved' : 'stMovedOther';
}
