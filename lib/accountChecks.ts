import { doc, getDoc, deleteDoc, runTransaction } from 'firebase/firestore';
import { db } from './firebase';

/**
 * Claim a phone number for this account.
 *
 * Not a search of the profiles: none of them holds a phone to find (24.12.2026).
 * `phoneIndex/{number}` is one
 * document per number holding the uid that owns it, under a rule that permits
 * `create` and forbids `update` — so the first writer keeps it and a second
 * account is refused by the database itself, atomically, with no listing and no
 * read of anyone else's profile.
 *
 * Returns true when the number is now ours (or already was), false when another
 * account holds it — the rules do not let its document be read, so that is a
 * refusal. No answer is neither, and throws: offline, "this number is already
 * registered, sign in to that account" was said of a free number (24.12.2026).
 *
 * Existing accounts are NOT backfilled — an index entry appears the first time
 * an account registers or edits its number. So this enforces uniqueness from
 * here on rather than retroactively, and a number registered before today can
 * still be claimed once by somebody else. A backfill is an admin job against
 * production and belongs in its own pass.
 */
export async function claimPhone(phone: string, uid: string): Promise<boolean> {
  const v = String(phone || '').trim();
  if (!v || !uid) return true;                 // nothing to claim
  // A transaction, not setDoc-then-getDoc. A plain write is queued when the
  // device is offline and its promise never settles — the save sat on
  // "saving" forever — and the fallback read saw OTHER pending local writes:
  // two taps queued two claims, the server refused the first, and the read
  // behind it still carried the second, unsent claim on top, answered "it's
  // mine", and the profile took a number another account already held. A
  // transaction reads from the server, never queues, and sees no local writes.
  try {
    return await runTransaction(db, async (tx) => {
      const ref = doc(db, 'phoneIndex', v);
      const snap = await tx.get(ref);
      if (snap.exists()) return snap.data()?.uid === uid;
      tx.set(ref, { uid, claimedAt: new Date().toISOString() });
      return true;
    });
  } catch (err) {
    if ((err as { code?: string })?.code === 'permission-denied') return false;
    throw err;
  }
}

/** Give a number back, so changing yours does not leave it held forever. */
export async function releasePhone(phone: string, uid: string): Promise<void> {
  const v = String(phone || '').trim();
  if (!v || !uid) return;
  try {
    const snap = await getDoc(doc(db, 'phoneIndex', v));
    if (snap.exists() && snap.data()?.uid === uid) {
      await deleteDoc(doc(db, 'phoneIndex', v));
    }
  } catch {
    // A number left held is a nuisance, not a hazard: it only ever blocks the
    // person who used to own it from re-taking it. Never fail an edit over it.
  }
}
