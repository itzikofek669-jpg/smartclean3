/**
 * The number of rooms the client pressed last, in any of the three request
 * forms: lit, with its hours, the next time in all three (Ofek, 23.12.2026: "the
 * first press on the number of rooms is kept as the default").
 *
 * Kept with the private half of the profile (users/{uid}/private/profile,
 * homeRooms), so both products and every device have it, and nobody else reads
 * it. No copy on the phone: two people may share one. Followed live, as
 * lib/translateConsent.ts is, and dropped when the account changes.
 */
import { useSyncExternalStore } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { onSnapshot, setDoc } from 'firebase/firestore';
import { auth } from './firebase';
import { logError } from './logError';
import { privateProfileRef } from './privateProfile';
import { homeRoomsOf, type Rooms } from './rooms';

let account: string | null = null;
let rooms: Rooms | null = null;
let stop: (() => void) | null = null;
let retry: ReturnType<typeof setTimeout> | null = null;
let watching = false;

const listeners = new Set<() => void>();
const put = (v: Rooms | null) => {
  if (v === rooms) return;
  rooms = v;
  listeners.forEach((f) => f());
};

function follow(): void {
  if (retry) { clearTimeout(retry); retry = null; }
  const uid = account;
  if (!uid || stop) return;
  stop = onSnapshot(
    privateProfileRef(uid),
    // The phone's own press is seen here before the server has it.
    (snap) => put(homeRoomsOf(snap.data())),
    (err) => {
      logError('homeRooms:follow', err);
      stop = null;
      retry = setTimeout(follow, 30_000);
    },
  );
}

/** Once, with the first form on screen; it goes on to the end of the session, whoever signs in. */
function watch(): void {
  if (watching) return;
  watching = true;
  onAuthStateChanged(auth, (user) => {
    const uid = user?.uid ?? null;
    if (uid === account) return;
    account = uid;
    stop?.();
    stop = null;
    put(null); // the one before must not see, or save over, another's home
    follow();
  });
}

const subscribe = (f: () => void) => { watch(); listeners.add(f); return () => { listeners.delete(f); }; };

/** The remembered answer; null while it is not known, or there is none. */
export function useHomeRooms(): Rooms | null {
  return useSyncExternalStore(subscribe, () => rooms);
}

/**
 * Keep the press, whether or not the form is sent. Not awaited: the form goes
 * on, and offline the write waits for the network. A refused one is logged; the
 * listener then goes back to what was.
 */
export function rememberRooms(pressed: Rooms): void {
  const uid = auth.currentUser?.uid;
  if (!uid || pressed === rooms) return;
  setDoc(privateProfileRef(uid), { homeRooms: pressed }, { merge: true })
    .catch((err) => logError('homeRooms:save', err));
}
