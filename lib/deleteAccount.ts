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
 *  'failed'  — nothing to show but "try again" (offline, server error).
 */
export type DeleteAccountResult = 'done' | 'active' | 'failed';

export async function deleteMyAccount(): Promise<DeleteAccountResult> {
  try {
    const idToken = await auth.currentUser?.getIdToken(true);
    if (!idToken) return 'failed';
    const res = await fetch(`${NOTIFY_URL}/delete-account`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${idToken}`, 'Content-Type': 'application/json' },
      body: '{}',
    });
    if (res.status === 409) return 'active';
    return res.ok ? 'done' : 'failed';
  } catch {
    return 'failed';
  }
}
