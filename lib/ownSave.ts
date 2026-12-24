import { SAVE_WAIT_MS, whyNotSaved } from './statusChange';
import { within } from './within';

/**
 * A save whose answer never came (24.12.2026). The connection fell for longer
 * than the tries lasted: whoever pressed reads "press again", and what he wrote
 * may stand there all the same. The next press took it for somebody else's, and
 * what had to follow — the other side told, the next visit booked — never ran.
 *
 * So a save carries a mark of its own, the time it was pressed, to the
 * millisecond, and what was sent is remembered here. Whoever meets it first
 * knows it for this phone's own: the same transaction run again, the next press,
 * or the look below once the connection is back. What follows runs then, and
 * once. As lib/bookingChange does for a press that moves a booking's status.
 */
const marks = new Map<string, 'sent' | 'followed'>();
const LOOK_AGAIN_MS = [5_000, 30_000, 120_000];

/** On its way with this mark on it: said inside the transaction, as it is written. */
export function markSent(mark: string): void {
  if (!marks.has(mark)) marks.set(mark, 'sent');
}

/** Written from here, and whoever pressed has not been told that it is saved. */
export const isOwnMark = (mark: string): boolean => marks.has(mark);

function follow(mark: string, next: () => void): void {
  if (marks.get(mark) !== 'sent') return;
  marks.set(mark, 'followed');
  next();
}

/**
 * Wait for the save, no longer than SAVE_WAIT_MS, and see to what follows it.
 *
 *   `mark`   this press's.
 *   `work`   the transaction. It answers with the mark that stands there: this
 *            press's, or that of one before it (isOwnMark). null: neither.
 *   `next`   what follows the save. Late too, after "no reception" was said.
 *   `stands` is `mark` there now? From the server; throws with no connection.
 */
export async function ownSave<T extends { mark: string } | null>(mark: string, work: Promise<T>, next: () => void, stands: () => Promise<boolean>): Promise<T> {
  const saved = work.then(
    (r) => { if (r) follow(r.mark, next); return r; },
    (err) => { if (marks.has(mark) && whyNotSaved(err) === 'offline') void lookAgain(mark, next, stands); throw err; },
  );
  const r = await within(SAVE_WAIT_MS, saved);
  // Said to be saved: another press on it is on something already done.
  if (r) marks.delete(r.mark);
  return r;
}

async function lookAgain(mark: string, next: () => void, stands: () => Promise<boolean>): Promise<void> {
  for (const ms of LOOK_AGAIN_MS) {
    await new Promise((r) => setTimeout(r, ms));
    if (marks.get(mark) !== 'sent') return;   // the next press met it
    const there = await stands().catch(() => undefined);
    if (there === undefined) continue;
    if (there) follow(mark, next);
    return;
  }
}
