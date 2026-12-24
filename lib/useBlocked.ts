import { useEffect, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { doc, onSnapshot } from 'firebase/firestore';
import { auth, db } from './firebase';
import { logError } from './logError';

/**
 * Did the management block this account (decision 33, 24.12.2026)? False until its
 * profile says so. What the rules then refuse — booking, taking or approving a job,
 * a message, a rating — is not offered, and BlockedStrip says why. What still works
 * is left: finishing or cancelling what was approved, paying, support. As on the
 * website (src/hooks/useBlocked.ts).
 */
export function useBlocked(): boolean {
  const [blocked, setBlocked] = useState(false);
  useEffect(() => {
    let off: (() => void) | undefined;
    const stop = onAuthStateChanged(auth, (user) => {
      off?.(); off = undefined;
      setBlocked(false);
      if (!user) return;
      off = onSnapshot(doc(db, 'users', user.uid), (snap) => {
        const d = snap.data();
        setBlocked(d?.blocked === true && d?.role !== 'admin');
      }, (err) => logError('useBlocked', err));
    });
    return () => { stop(); off?.(); };
  }, []);
  return blocked;
}
