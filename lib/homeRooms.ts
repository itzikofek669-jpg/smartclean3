/**
 * The number of rooms the client pressed last, in any of the three request
 * forms: lit, with its hours, the next time in all three (Ofek, 23.12.2026: "the
 * first press on the number of rooms is kept as the default").
 *
 * Kept with the private half of the profile (users/{uid}/private/profile,
 * homeRooms), so both products and every device have it, and nobody else reads
 * it. No copy on the phone: two people may share one. Followed live, as
 * lib/translateConsent.ts is, and dropped when the account changes.
 *
 * And what his last order was sent with (30.12.2026, lib/orderMemory), kept and
 * followed in the same way: the address, and what he offered for an hour. A form
 * takes the address from lib/savedAddresses getOrderAddresses, with the list it
 * stands in.
 */
import { useSyncExternalStore } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { onSnapshot, setDoc } from 'firebase/firestore';
import { auth } from './firebase';
import { logError } from './logError';
import { orderAddressOf, orderPriceOf, orderToKeep, type OrderSent } from './orderMemory';
import { privateProfileRef } from './privateProfile';
import { homeRoomsOf, type Rooms } from './rooms';

let account: string | null = null;
interface Kept { rooms: Rooms | null; orderAddress: string; orderPrice: number | null }
const NOTHING: Kept = { rooms: null, orderAddress: '', orderPrice: null };
let kept = NOTHING;
let stop: (() => void) | null = null;
let retry: ReturnType<typeof setTimeout> | null = null;
let watching = false;

const listeners = new Set<() => void>();
const put = (v: Kept) => {
  if (v.rooms === kept.rooms && v.orderAddress === kept.orderAddress && v.orderPrice === kept.orderPrice) return;
  kept = v;
  listeners.forEach((f) => f());
};

function follow(): void {
  if (retry) { clearTimeout(retry); retry = null; }
  const uid = account;
  if (!uid || stop) return;
  stop = onSnapshot(
    privateProfileRef(uid),
    // The phone's own press is seen here before the server has it.
    (snap) => {
      const d = snap.data();
      put({ rooms: homeRoomsOf(d), orderAddress: orderAddressOf(d), orderPrice: orderPriceOf(d) });
    },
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
    put(NOTHING); // the one before must not see, or save over, another's home
    follow();
  });
}

const subscribe = (f: () => void) => { watch(); listeners.add(f); return () => { listeners.delete(f); }; };

/** The remembered answer; null while it is not known, or there is none. */
export function useHomeRooms(): Rooms | null {
  return useSyncExternalStore(subscribe, () => kept.rooms);
}

/** What he offered for an hour in his last order; null while it is not known, or there is none (lib/orderMemory formPrice). */
export function useOrderPrice(): number | null {
  return useSyncExternalStore(subscribe, () => kept.orderPrice);
}

/**
 * Keep the press, whether or not the form is sent. Not awaited: the form goes
 * on, and offline the write waits for the network. A refused one is logged; the
 * listener then goes back to what was.
 */
export function rememberRooms(pressed: Rooms): void {
  const uid = auth.currentUser?.uid;
  if (!uid || pressed === kept.rooms) return;
  setDoc(privateProfileRef(uid), { homeRooms: pressed }, { merge: true })
    .catch((err) => logError('homeRooms:save', err));
}

/**
 * Keep the address an order went to, and the price an hour offered in the two forms
 * that ask for one, for the next order in any of the forms. Called once it was sent,
 * and only then. The same again writes nothing.
 */
export function rememberOrder(sent: OrderSent): void {
  const uid = auth.currentUser?.uid;
  // Of whom `kept` is: for a moment after another signed in, it is not yet known.
  const keep = orderToKeep(sent, uid === account ? kept : null);
  if (!uid || Object.keys(keep).length === 0) return;
  setDoc(privateProfileRef(uid), keep, { merge: true })
    .catch((err) => logError('homeRooms:order', err));
}
