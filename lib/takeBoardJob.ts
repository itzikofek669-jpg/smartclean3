import { doc, getDoc, getDocFromServer, runTransaction } from 'firebase/firestore';
import { claimUpdate, isBoardJobOfferable } from './bookingActions';
import { auth, db } from './firebase';
import { takeHours } from './herHours';
import { markSent, ownSave } from './ownSave';
import { needOpenPair } from './pairBlock';
import { SAVE_WAIT_MS } from './statusChange';
import { tellApproved } from './tellApproved';
import { within } from './within';

/**
 * Take a job off the board: his, and approved, in one write (Ofek, 24.12.2026). The
 * approval window asked him first, with all there is to know about the job (app/profile.tsx).
 * His other work at that hour, and what he blocked, are looked at in the same write
 * (lib/herHours). As the website's claimOpenJob (lib/cleanerActions).
 *
 * 'taken': another provider got there first, or the client took it down. Throws
 * JOB_PAST when its hour has gone by, HoursTakenError when he is not free, PairBlockedError when one of the two has blocked
 * the other, and with no answer — when it may have been saved all the same: the next
 * press finds it his, and the client is told whenever it was (lib/ownSave).
 */
export async function takeBoardJob(job: any): Promise<'his' | 'taken'> {
  const uid = auth.currentUser?.uid ?? '';
  const ref = doc(db, 'bookings', job.id);
  const mark = `take|${job.id}|${uid}`;
  const mine = (d: any) => !!uid && d?.cleanerId === uid;
  const isHis = (d: any) => mine(d) && d.status === 'confirmed';
  const own = () => { markSent(mark); return { mark }; };
  // Not readable: another provider holds it by now. No answer is no answer, and stays one.
  const live = () => within(SAVE_WAIT_MS, getDocFromServer(ref)).then((x) => x.data() as any, (err: any) => {
    if (err?.code !== 'permission-denied') throw err;
    return null;
  });
  let name = auth.currentUser?.displayName || 'נותן שירות';   // stored so for no name; lib/docShape reads it as none
  try { name = (await within(SAVE_WAIT_MS, getDoc(doc(db, 'users', uid)))).data()?.name || name; } catch (_) {}

  // Atomic: exactly one provider wins, even if two press at the same moment.
  const work = runTransaction(db, async (tx) => {
    const d: any = (await tx.get(ref)).data();
    // His already: this very press was saved and its answer was lost, so the
    // transaction ran again — or a press before it was. Told again too: the server
    // drops a second word for the same approval.
    if (isHis(d)) return own();
    if (!d || d.status !== 'pending' || (d.cleanerId && !mine(d))) return null;
    // Its hour has passed: said as that, not as "somebody else took it" (24.12.2026).
    if (!isBoardJobOfferable(d)) throw new Error('JOB_PAST');
    await needOpenPair(tx, uid, String(d.clientUid ?? ''));
    (await takeHours(tx, uid, { ...d, id: job.id }))();
    // Held by a phone with a build up to 261, which takes first and approves after: his yes here approves it.
    tx.update(ref, (mine(d) ? { status: 'confirmed' } : claimUpdate(uid, name, d)) as any);
    return own();
  }).catch(async (err: any) => {
    // Refused. Once another provider holds the job the rules no longer let this one
    // read it, so the transaction's own read is denied before its check can run:
    // "taken", not an error — unless it is his, the same press sent twice on a bad
    // line. Still free: a real refusal.
    if (err?.code !== 'permission-denied') throw err;
    const now = await live();
    if (isHis(now)) return own();
    if (now?.status === 'pending' && (!now.cleanerId || mine(now))) throw err;
    return null;
  });
  const took = await ownSave(mark, work, () => { void tellApproved(job); }, async () => isHis(await live()));
  return took ? 'his' : 'taken';
}
