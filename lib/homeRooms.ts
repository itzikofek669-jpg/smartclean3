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
 * followed in the same way: the address and house or flat, the kinds of cleaning,
 * and what he offered for an hour. A form takes the address from lib/savedAddresses
 * orderRows, with the list it stands in.
 */
import { useSyncExternalStore } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { onSnapshot, setDoc } from 'firebase/firestore';
import { auth } from './firebase';
import { logError } from './logError';
import { orderAddressOf, orderPriceOf, orderServicesOf, orderToKeep, type OrderSent } from './orderMemory';
import { privateProfileRef } from './privateProfile';
import { homeRoomsOf, type Rooms } from './rooms';
import { ALL_SERVICE_TYPES } from './serviceDescriptions';
import { useShown } from './useShown';

/** Every kind of cleaning there is. */
export const SERVICE_KEYS: readonly string[] = ALL_SERVICE_TYPES.map((s) => s.key);

let account: string | null = null;
/** `uid`: whose it is; '' while nothing is known. */
interface Kept { uid: string; rooms: Rooms | null; orderAddress: string; orderHouse: boolean | null; orderPrice: number | null; orderServices: readonly string[] }
const NOTHING: Kept = { uid: '', rooms: null, orderAddress: '', orderHouse: null, orderPrice: null, orderServices: [] };
let kept = NOTHING;
let stop: (() => void) | null = null;
let retry: ReturnType<typeof setTimeout> | null = null;
let watching = false;

const listeners = new Set<() => void>();
const put = (v: Kept) => {
  // The same kinds stay the same list: a new one each time is news to every form.
  const same = v.orderServices.join() === kept.orderServices.join();
  if (same && v.uid === kept.uid && v.rooms === kept.rooms && v.orderAddress === kept.orderAddress && v.orderHouse === kept.orderHouse && v.orderPrice === kept.orderPrice) return;
  kept = same ? { ...v, orderServices: kept.orderServices } : v;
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
      // The phone's own copy, with nothing in it: no answer yet.
      if (!snap.exists() && snap.metadata.fromCache) return;
      const d = snap.data();
      put({
        uid, rooms: homeRoomsOf(d), orderAddress: orderAddressOf(d), orderHouse: typeof d?.orderHouse === 'boolean' ? d.orderHouse : null,
        orderPrice: orderPriceOf(d), orderServices: orderServicesOf(d, SERVICE_KEYS),
      });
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

/** What is remembered, as it is now. With `open`, for a form that is open: as that opening first knew it (lib/useShown). */
export function useKept(open = false): Kept {
  const live = useSyncExternalStore(subscribe, () => kept);
  return useShown(open ? live.uid : '', live, true);
}

/** The remembered answer; null while it is not known, or there is none. */
export function useHomeRooms(open = false): Rooms | null {
  return useKept(open).rooms;
}

/** Whether his profile has been read: until then, an answer of none is no answer. */
export function useHomeKnown(): boolean {
  return useKept().uid !== '';
}

/** What he offered for an hour in his last order; null while it is not known, or there is none (lib/orderMemory formPrice). */
export function useOrderPrice(open = false): number | null {
  return useKept(open).orderPrice;
}

/** The kinds of cleaning he sent last, one or several; [] while they are not known, or there are none (lib/orderMemory formServices). */
export function useOrderServices(open = false): readonly string[] {
  return useKept(open).orderServices;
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
 * Keep what an order was sent with, for the next one in any of the forms: the address
 * and house or flat, the kinds of cleaning, and from the two forms that ask for one,
 * the price an hour. Called once it was sent, and only then. The same again writes
 * nothing.
 */
export function rememberOrder(sent: OrderSent): void {
  const uid = auth.currentUser?.uid;
  // Of whom `kept` is: for a moment after another signed in, it is not yet known.
  const keep = orderToKeep(sent, uid === account ? kept : null, SERVICE_KEYS);
  if (!uid || Object.keys(keep).length === 0) return;
  setDoc(privateProfileRef(uid), keep, { merge: true })
    .catch((err) => logError('homeRooms:order', err));
}
