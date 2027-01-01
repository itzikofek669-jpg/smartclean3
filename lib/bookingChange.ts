import { collection, deleteField, doc, documentId, getDocFromServer, getDocsFromServer, query, runTransaction, where, type Transaction } from 'firebase/firestore';
import { noShowToCheck } from './bookingAmount';
import { auth, db } from './firebase';
import { handedBack } from './heldReleased';
import { BookingMovedError, SAVE_WAIT_MS, changeStep, whyNotSaved } from './statusChange';
import { within } from './within';

/**
 * A press that changes a booking, written so that it never looks done when it
 * is not (24.12.2026; the rule and the words are in lib/statusChange).
 *
 * A plain write made with no reception showed on this phone at once, waited in
 * its memory, and was gone when the app was closed. A transaction reads the
 * booking first, fails with no connection, and nothing is drawn before it is
 * saved — so the button is still there to press again. The rules see the same
 * write as before.
 *
 * And the other way round: saved, and the answer lost on the way back.
 * Firestore runs the function again, and it reads a booking that is "already
 * cancelled" — by this very press. It was taken for somebody else's, nobody was
 * told, and the job she gave up was not put back out. So what was sent is
 * remembered, and found there it counts as this press's own.
 */
type Row = Record<string, any>;

/** What the press writes on the booking as it is now; null: already so, nothing to write. Throws when it cannot be done any more. */
export type Decide = (live: Row | null) => Row | null;

/** A second press on the same booking while the first is on its way does nothing. */
const under = new Set<string>();

/** Sent, and no answer came at all: it may stand there. Looked at by the next press, and by itself after these. */
const unsure = new Map<string, { sent: Row; tell?: () => void }>();
const LOOK_AGAIN_MS = [5_000, 30_000, 120_000];

/**
 * Is what this press wrote what stands there? By every plain value of it: the
 * times are to the millisecond, so what the other side did meanwhile, or this
 * one on another phone, is not taken for it.
 */
export function landed(live: Row | null | undefined, sent: Row | null | undefined): boolean {
  return !!live && !!sent && Object.entries(sent).every(([k, v]) => (v !== null && typeof v === 'object') || live[k] === v);
}

const refused = (err: unknown) => (err as { code?: unknown } | null)?.code === 'permission-denied';

/**
 * The booking as the server has it. The rules do not open a cancelled one for its
 * provider, nor one that is not his any more; his own list still names a cancelled
 * one. null: it is not his. Throws when there is no answer.
 *
 * Asked for by a range of one id and not by `==`: with the id known the rules look
 * at that booking itself, and refuse it as they refuse the read (seen on the
 * emulator, 24.12.2026). The whole list is the way his screens read it.
 */
async function asItStands(id: string): Promise<Row | null> {
  try {
    const snap = await getDocFromServer(doc(db, 'bookings', id));
    return snap.exists() ? snap.data() as Row : null;
  } catch (err) {
    if (!refused(err)) throw err;
    const his = query(collection(db, 'bookings'), where('cleanerId', '==', auth.currentUser?.uid ?? ''));
    const rows = await getDocsFromServer(query(his, where(documentId(), '>=', id), where(documentId(), '<=', id)))
      .catch((e) => { if (!refused(e)) throw e; return getDocsFromServer(his); });
    const row = rows.docs.find((d) => d.id === id);
    return row ? row.data() as Row : null;
  }
}

/**
 * `onWritten` runs once, when this very press was saved — late too, after "no
 * reception" was said: the push to the other side goes from there, so it is
 * never sent for nothing, and never missed.
 *
 * `beside`: what else this press reads and writes, in the same transaction: an
 * approval takes her hours with it (lib/herHours, 1.1.2027). Not asked when there
 * is nothing to write; what it throws stops the press.
 */
export async function changeBooking(id: string, decide: Decide, onWritten?: () => void, beside?: (tx: Transaction, live: Row & { id: string }) => Promise<() => void>): Promise<'written' | 'already' | 'busy'> {
  if (under.has(id)) return 'busy';
  under.add(id);
  const ref = doc(db, 'bookings', id);
  let sent: Row | null = null;
  // By this press, or by the one before it that no answer came to.
  const mine = (live: Row | null) => [sent, unsure.get(id)?.sent].some((w) => !!w && (landed(live, w) || (!live && w.open === true)));
  const work = runTransaction(db, async (tx) => {
    const snap = await tx.get(ref);
    const live = snap.exists() ? (snap.data() as Row) : null;
    const write = decide(live);
    if (!write) return mine(live) ? 'written' as const : 'already' as const;
    const also = await beside?.(tx, { ...live, id });
    // Given back to the board by this press, and not by the server: the list
    // hears of it first, and would say the time to approve ran out.
    if (write.open === true) handedBack.add(id);
    tx.update(ref, write);
    also?.();
    sent = write;
    return 'written' as const;
  }).catch(async (err) => {
    // Refused: the booking is one he may not open any more — by this press, or
    // because it was called off, or taken from him, a moment before. "The booking
    // was cancelled meanwhile", and not a bare error he would press again on.
    if (!refused(err)) throw err;
    const live = await asItStands(id).catch(() => undefined);
    if (live === undefined) throw err;
    if (mine(live)) return 'written' as const;
    if (!live || live.status === 'cancelled') throw new BookingMovedError(live?.status);
    throw err;
  }).then(
    (r) => { unsure.delete(id); if (r === 'written') onWritten?.(); return r; },
    (err) => {
      if (sent && whyNotSaved(err) === 'offline') { unsure.set(id, { sent, tell: onWritten }); void lookAgain(id); } else handedBack.delete(id);
      throw err;
    },
  );
  try {
    return await within(SAVE_WAIT_MS, work);
  } finally {
    under.delete(id);
  }
}

/**
 * The management's answer on a cleaning the client says never took place and the
 * provider says she finished (lib/bookingAmount noShowToCheck; Ofek, 24.12.2026):
 * the mark of the one who was wrong is taken off, and every screen and the server
 * count it by what is left. Nothing when one of the two has gone already — but for
 * a cleaning she never finished, which closed by itself: it did take place, so his
 * mark goes (31.12.2026: her card sends her to the support, which had nothing to press).
 */
export function settleNoShow(id: string, happened: boolean) {
  return changeBooking(id, (live) => ((happened ? !!live?.clientNoShowAt : noShowToCheck(live)) ? { [happened ? 'clientNoShowAt' : 'finishedAt']: deleteField() } : null));
}

/** The connection fell for longer than the tries lasted: is it there after all? Then the other side is told now. */
async function lookAgain(id: string): Promise<void> {
  const it = unsure.get(id);
  for (const ms of LOOK_AGAIN_MS) {
    await new Promise((r) => setTimeout(r, ms));
    if (!it || unsure.get(id) !== it) return;   // pressed again, and answered
    const live = await asItStands(id).catch(() => undefined);
    if (live === undefined) continue;
    if (unsure.get(id) !== it) return;
    unsure.delete(id);
    if (landed(live, it.sent) || (!live && it.sent.open === true)) it.tell?.();
    else handedBack.delete(id);
    return;
  }
}

/**
 * For a press that moves the status: `b` is the card it was pressed on. The
 * booking must still be as that card shows it, and still this provider's.
 */
export function toStatus(b: Row, write: Row): Decide {
  return (live) => {
    // Handed back to the board: "pending" before and after, so it is told apart by whose it is.
    if (write.open === true) {
      if (live?.open === true && !live.cleanerId) return null;
      if (live?.status !== b.status || (live?.cleanerId ?? '') !== (b.cleanerId ?? '')) throw new BookingMovedError(live?.status);
      return write;
    }
    const step = changeStep(live, b.status, String(write.status));
    // Approved, but for another hour: the client said yes to the one she offered a
    // moment before (24.12.2026). Not to be told of as approved at the first one.
    if (step === 'done' && write.status === 'confirmed' && b.bookingDate
      && (live?.bookingDate !== b.bookingDate || live?.startTime !== b.startTime)) throw new BookingMovedError('moved');
    if (step === 'done') return null;
    if (step === 'moved' || (live?.cleanerId ?? '') !== (b.cleanerId ?? '')) throw new BookingMovedError(live?.status);
    return write;
  };
}
