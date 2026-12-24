import { auth } from './firebase';
import { NOTIFY_URL } from './notify';

/**
 * Deleting one's own account (Ofek, 2.12.2026; the App Store requires it).
 *
 * The notify server does it (worker/notify.js deleteAccount): most of what it
 * touches is not the person's to write — the name on the other side's
 * bookings, the reviews they wrote, the sign-in account itself. Mirrors the
 * website's src/lib/deleteAccount.ts.
 *
 *  'done'    — deleted; sign out on this device.
 *  'active'  — refused: a booking of theirs has not taken place yet.
 *  'offline' — no connection; pressed again when it is back, it says what became of it.
 *  'failed'  — nothing to show but "try again".
 */
export type DeleteAccountResult = 'done' | 'active' | 'offline' | 'failed';

/** Whose deletion went out from here with no answer that says how it ended. */
let sentFor = '';
const codeOf = (err: unknown) => String((err as { code?: unknown } | null)?.code ?? '');

export async function deleteMyAccount(): Promise<DeleteAccountResult> {
  const user = auth.currentUser;
  if (!NOTIFY_URL || !user) return 'failed';
  let was = '';
  try {
    const idToken = await user.getIdToken(true);
    sentFor = user.uid;
    const res = await fetch(`${NOTIFY_URL}/delete-account`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${idToken}`, 'Content-Type': 'application/json' },
      body: '{}',
    });
    if (res.ok) return 'done';
    if (res.status < 500) sentFor = '';
    return res.status === 409 ? 'active' : 'failed';
  } catch (err) { was = codeOf(err); }
  // The line fell after it went out, and "it was not deleted" was said of an account
  // that was (24.12.2026): the account itself is asked. One that is gone has no new
  // token to give. Never "deleted" when nothing was sent, nor of a disabled account.
  if (sentFor === user.uid) was = await user.getIdToken(true).then(() => '', codeOf);
  if (was === 'auth/network-request-failed') return 'offline';
  return sentFor === user.uid && /^auth\/(user-token-expired|user-not-found)$/.test(was) ? 'done' : 'failed';
}
