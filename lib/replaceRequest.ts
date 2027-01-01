import { doc, getDocFromServer, runTransaction } from 'firebase/firestore';
import { auth, db } from './firebase';
import { boardJobOf } from './boardJob';
import { boardPlace } from './boardPlace';
import { bookingOrigin, repostCopyId } from './bookingOrigin';
import { startDateOf } from './bookingSlot';
import { markSent, ownSave } from './ownSave';
import { ownPhone } from './privateProfile';
import { BookingMovedError } from './statusChange';

type Row = Record<string, any>;

/**
 * "Find me somebody else for the same hour", on a request to one provider that
 * he has not answered (24.12.2026). Until now the client could only cancel it.
 * The same file in both products; each has its own lib/boardJob.
 */
export function canReplace(b: Row | null | undefined, now: Date): boolean {
  if (!b || b.status !== 'pending' || !b.cleanerId || bookingOrigin(b) !== 'direct') return false;
  const start = startDateOf(b);
  return !!start && start.getTime() > now.getTime();
}

/**
 * The request is called off and the job goes up on the board, both or neither:
 * a client is never left with no request and no job. Throws BookingMovedError
 * when he answered a moment before, and when there is no connection.
 *
 * The job has a fixed id, so the same press run again after a lost answer, or a
 * second press, finds what the first one saved and says so: it told the client
 * that the request "was already cancelled", with the job up on the board.
 *
 * `onWritten`: once it was saved, late too, and after a line that stayed down
 * (lib/ownSave) — he is told from there.
 */
export async function replaceRequest(b: Row, onWritten: () => void): Promise<void> {
  const uid = auth.currentUser?.uid ?? '';
  const phone = b.phone || await ownPhone(uid);
  // Where the job will stand (1.1.2027): asked before anything is held up by it. Below
  // it is the same answer, or another when the list did not have the address yet.
  await boardPlace(b);
  const ref = doc(db, 'bookings', b.id);
  const job = doc(db, 'bookings', repostCopyId(b.id));
  const now = new Date().toISOString();
  const mark = (at: unknown) => `replace|${b.id}|${at}`;
  const work = runTransaction(db, async (tx) => {
    // The street is read here and not taken from the list, which may not have
    // it yet: whoever takes the job would have been given none.
    const [snap, priv] = await Promise.all([tx.get(ref), tx.get(doc(db, 'bookings', b.id, 'private', 'details'))]);
    const live = snap.exists() ? snap.data() as Row : null;
    if (live?.status === 'cancelled' && live.cancelledBy === 'client') {
      const up = await tx.get(job).then((s) => (s.exists() ? s.data() as Row : null), () => null);
      // By an earlier run of the app too: he is told again, and the server drops a second word.
      if (up && up.clientUid === uid && up.status !== 'cancelled') { markSent(mark(live.cancelledAt)); return { mark: mark(live.cancelledAt) }; }
    }
    if (!live || live.status !== 'pending' || live.cleanerId !== b.cleanerId || live.open === true) throw new BookingMovedError(live?.status);
    const own: Row = priv.exists() ? priv.data() as Row : {};
    const from = (k: string) => own[k] || live[k] || '';
    const at = await boardPlace({ address: from('address'), addrCity: live.addrCity });
    tx.update(ref, { status: 'cancelled', cancelledBy: 'client', cancelledAt: now });
    tx.set(job, { ...boardJobOf({ ...live, id: b.id }, own, uid), ...at });
    tx.set(doc(db, 'bookings', job.id, 'private', 'details'), {
      address: from('address'), addrStreet: from('addrStreet'), addrFloor: from('addrFloor'), addrApt: from('addrApt'),
      notes: from('notes'), phone: own.phone || phone,
    });
    markSent(mark(now));
    return { mark: mark(now) };
  });
  await ownSave(mark(now), work, onWritten, async () => (await getDocFromServer(ref)).data()?.cancelledAt === now);
}
