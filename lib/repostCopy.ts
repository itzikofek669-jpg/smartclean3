import { doc, getDoc, runTransaction, type DocumentSnapshot } from 'firebase/firestore';
import { db } from './firebase';
import { repostCopyId, repostSlot, type RepostSlot } from './bookingOrigin';

/**
 * The client's own "post again" of the cancelled booking `origId`: the new
 * job and its private half at repostCopyId(origId), the id the notify Worker
 * writes its own copy at (21.12.2026).
 *
 * The client looked for the Worker's copy and then wrote under a new id, and
 * the Worker looked for the client's and then wrote its own: when the
 * provider's push reached the Worker between the client's look and the
 * client's write, both stood, and two providers could take the same home
 * (simulation, 21.12.2026). Now both write the one id, each only if nothing is
 * there: the Worker with a precondition, the client in a transaction that
 * reads the id first — a copy the Worker writes in between makes the commit
 * fail, and the transaction runs again and finds it.
 *
 * Returns what lib/bookingOrigin repostSlot decided: 'write' once both
 * documents are written at that id; 'server' or 'duplicate' when a copy was
 * there; 'elsewhere' when the caller writes under a new id, as before — the id
 * is taken by a copy that was cancelled since, or the read was refused, which
 * rules from before 21.12.2026 do for an id with nothing there (so this is the
 * old way until those rules are deployed). Throws when the write itself fails.
 *
 * The same file in the app (lib/) and on the website (src/lib/).
 */
export async function writeRepostCopy(
  origId: string,
  uid: string,
  job: Record<string, unknown>,
  details: Record<string, unknown>,
): Promise<RepostSlot> {
  if (!origId || !uid) return 'elsewhere';
  const ref = doc(db, 'bookings', repostCopyId(origId));
  const decide = (snap: DocumentSnapshot) => repostSlot(origId, snap.exists() ? snap.data() : null, uid);
  let sent = false;
  try {
    return await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      // Written by this very press, and the answer lost on the way: it is up, and
      // not "you already posted for this hour" (24.12.2026).
      if (sent && snap.exists() && !!job.createdAt && snap.data()?.createdAt === job.createdAt) return 'write';
      const slot = decide(snap);
      if (slot !== 'write') return slot;
      // Together or not at all: the rule for the private half reads the job
      // through getAfter, which sees this same commit.
      tx.set(ref, job);
      tx.set(doc(db, 'bookings', ref.id, 'private', 'details'), details);
      sent = true;
      return slot;
    });
  } catch (err) {
    if ((err as { code?: string } | null)?.code !== 'permission-denied') throw err;
    // Refused. The read, with nothing there under the old rules or a booking
    // there that is not this client's: the old way. A copy of theirs, seen
    // now, still answers — never a second one beside it. Readable and empty:
    // the write itself was refused, and a new id would be refused the same. No
    // connection is no answer: his copy may be there (24.12.2026).
    const now = await getDoc(ref).then(decide, (e) => { if (e?.code !== 'permission-denied') throw e; return null; });
    if (now === null) return 'elsewhere';
    if (now === 'write') throw err;
    return now;
  }
}
